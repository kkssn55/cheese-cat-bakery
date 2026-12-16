// Chromium 개발판 반복 측정. 실기기나 네이티브 프로세스 준비 시간과 구별한다.
// node tools/perf_entry.mjs [횟수] [결과 JSON]   PERF_DPR=2로 고밀도, PERF_ALL_ZONES=1로 전 구역 보유 재현
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { serve } from './deco_harness.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const rounds = Number(process.argv[2] || 3), dpr = Number(process.env.PERF_DPR || 1);
assert(Number.isInteger(rounds) && rounds > 0 && dpr > 0);
const allZones = process.env.PERF_ALL_ZONES === '1';
const rows = [], { server, url } = serve();
try {
  for (let i = 0; i < rounds; i++) {
    const browser = await chromium.launch();
    try {
      const p = await browser.newPage({ viewport: { width: 852, height: 393 }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
      const errors = [];
      p.on('pageerror', err => errors.push(err.message));
      await p.addInitScript(() => {
        performance.setResourceTimingBufferSize(3000);
        const m = window.__entry = {};
        addEventListener('DOMContentLoaded', () => {
          for (const [k, v] of Object.entries({ l: 59, r: 59, t: 0, b: 21 })) document.documentElement.style.setProperty('--sa' + k, v + 'px');
          dispatchEvent(new Event('resize'));
          const title = document.querySelector('#title');
          const check = () => {
            if (title.hidden || m.first) return;
            m.first = performance.now();
            const imgs = [...title.querySelectorAll('img')].filter(im => im.getClientRects().length && im.src);
            for (const selector of ['.title-bg', '.title-start']) {
              const art = new Image();
              art.src = getComputedStyle(document.querySelector(selector)).backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
              imgs.push(art);
            }
            Promise.all(imgs.map(im => im.decode())).then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
              m.ready = performance.now();
              const res = performance.getEntriesByType('resource');
              m.bytes = res.reduce((sum, x) => sum + x.encodedBodySize, 0);
              m.models = res.filter(x => x.name.includes('.glb')).length;
            })));
          };
          new MutationObserver(check).observe(title, { attributes: true });
          check();
        });
      });
      await p.goto(url, { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => window.__entry.ready > 0);
      await p.tap('.title-start');
      await p.fill('#name-input', '치즈');
      await p.tap('#name-ok');
      await p.waitForSelector('#hud:not([hidden])');
      await p.waitForTimeout(1300);
      while (await p.isVisible('.card-get .btn')) await p.tap('.card-get .btn');
      if (allZones) await p.evaluate(async () => {
        const { TOWN_ZONE_IDS } = await import('./js/data/town_content.js');
        __game.S.land.owned = TOWN_ZONE_IDS.slice();
        __game.S.shopLv = 5;
      });
      await p.evaluate(() => { window.__entry.open = performance.now(); __game.Town.openTown('menu'); });
      await p.waitForFunction(() => __game.Town.townState()?.loading === false && !document.querySelector('#town.loading') &&
        !document.querySelector('.town-loading')?.getClientRects().length);
      const row = await p.evaluate(async () => {
        await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const at = performance.now(), m = window.__entry, s = __game.Town.townState();
        const frames = [];
        let last = at;
        for (let i = 0; i < 18; i++) {
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          frames.push(Math.round(now - last)); last = now;
        }
        return { ...m, town: at - m.open, mode: s.mode, timings: s.timings, pack: s.pack, glbs: s.glbs, frames };
      });
      // 첫 화면 시각은 먼저 확정한다. 뒤 구역이 끝까지 세워졌는지는 별개로 확인한다.
      if (allZones) {
        await p.waitForFunction(() => __game.Town.townState()?.previewReady);
        row.complete = await p.evaluate(() => {
          const { models, calls, walkTris, tris, gifts } = __game.Town.townState();
          const longEdge = Math.max(...__game.Town.texList().split('\n').flatMap(s => s.split(' ')[0].split('x').map(Number)));
          return { models, calls, walkTris, tris, gifts: gifts.length, longEdge };
        });
      }
      rows.push({ ...row, dpr, errors, allZones });
      console.log(i + 1, Math.round(row.ready), Math.round(row.town), row.bytes, row.pack?.downloaded, row.glbs, JSON.stringify(row.timings));
      if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(rows, null, 2));
    } finally { await browser.close(); }
  }
} finally { server.close(); }
for (const row of rows) {
  assert.deepEqual(row.errors, []);
  assert.equal(row.mode, 'webgl');
  assert.equal(row.models, 0);
  assert(row.pack && row.pack.downloaded <= 24 && row.glbs > 0);
  assert(row.pack.downloaded <= 10);
  if (allZones) {
    assert.ok(row.glbs >= 60 && row.complete.models >= 100, '전 구역이 켜진 상태에서 모형 누락');
    assert.ok(row.complete.longEdge > 0 && row.complete.longEdge <= 1024);
    assert.ok(row.complete.tris > 0 && row.complete.tris <= 120000);
  }
  assert(row.ready <= 3000 && row.town <= 5000, '첫 화면 3초 · 마을 5초 초과');
}
