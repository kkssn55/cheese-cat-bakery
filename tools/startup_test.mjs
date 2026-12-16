import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync } from 'node:fs';
import { serve } from './deco_harness.mjs';

const manifest = JSON.parse(readFileSync(new URL('../www/assets/models/props.json', import.meta.url)));
const shopModels = Object.values(manifest.props).map(p => p.file)
  .filter(f => /^(?:cattower|decor_.+)\.glb$/.test(f)).map(f => '/assets/models/' + f).sort();
const { server, url } = serve();
const browser = await chromium.launch();
try {
  for (const idle of [false, true]) {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 852, height: 393 } });
    const errors = [], files = [];
    page.on('pageerror', err => errors.push(String(err)));
    page.on('request', req => files.push(new URL(req.url()).pathname));
    // 유휴 콜백이 오래 밀리는 기기에서도 버튼은 즉시 한 번만 반응해야 한다.
    await page.addInitScript(() => {
      const tasks = [];
      window.requestIdleCallback = cb => tasks.push(cb);
      window.runIdle = () => tasks.splice(0).forEach(cb => cb({ timeRemaining: () => 20 }));
    });
    let release;
    const hold = new Promise(resolve => { release = resolve; });
    await page.route('**/interface/bakery.webp', async r => { await hold; await r.continue(); });
    try {
      await page.goto(url);
      await page.waitForFunction(() => performance.getEntriesByName('bakery-title').length);
      const payload = await page.evaluate(() => performance.getEntriesByType('resource').reduce((total, x) => total + x.encodedBodySize, 0));
      assert.ok(payload > 0 && payload < 1_250_000, '타이틀 바이트 ' + payload);
      assert.deepEqual(files.filter(x => /main\.js|game\/(?!layout\.js)|core\/|\/story\/|\/models\/|Jua-Regular|\.glb|bakery\.webp|\/cats\/|\.mp3|\.ogg/.test(x)), []);
      assert.equal(files.filter(x => /\/ui\/title_.+webp$/.test(x)).length, 1);
      assert.equal(await page.locator('.title-start:visible').count(), 1);
      if (idle) await page.evaluate(() => runIdle());
      await page.tap('.title-start');
      await page.evaluate(() => {
        document.querySelector('#title').dispatchEvent(new PointerEvent('pointerdown'));
        runIdle();
      });
      await page.waitForSelector('#name-input');
      assert.equal(await page.locator('.name-dialog').count(), 1);
      assert.equal(await page.locator('.title-start:visible').count(), 0);
      await page.fill('#name-input', '마루');
      await page.tap('#name-ok');
      assert.equal(await page.isVisible('#hud'), false);
      assert.equal(await page.isDisabled('#name-ok'), true);
      release();
      await page.waitForSelector('#hud:not([hidden])');
      assert.equal(await page.evaluate(() => __game.S.cat.name), '마루');
      assert.equal(files.filter(x => x.endsWith('/js/main.js')).length, 1);
      assert.deepEqual(files.filter(x => /\/story\/|\/models\/pack\//.test(x)), []);
      assert.deepEqual(files.filter(x => /\.glb$/.test(x)).sort(), shopModels, '첫 진입에는 가게 소품만 준비한다');
      assert.deepEqual(errors, []);
      console.log((idle ? '유휴 로드' : '즉시 탭'), payload, 'bytes · 이름 입력 → 본점 PASS');
    } finally { release(); await page.close(); }
  }
} finally {
  await browser.close();
  server.close();
}
