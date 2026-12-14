// Optional integration check of main.js with real DOM and lifecycle, no server or network.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { checkout, revision } from './checkout.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = checkout('www/index.html', 'www/assets/img', 'www/assets/fonts', 'www/css');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, timezoneId: 'UTC' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== 'http://offline.test') return route.abort();
    if (pathname === '/firebase-config.json' || pathname.endsWith('/props.json')) return route.fulfill({ json: {} });
    const path = join(root, 'www', pathname);
    return existsSync(path) ? route.fulfill({ path }) : route.fulfill({ status: 404 });
  });
  await page.addInitScript(() => {
    window.baseTime = Date.parse('2026-12-13T11:00:00Z');
    window.now = window.baseTime;
    Date.now = () => window.now;
    window.Capacitor = { isNativePlatform: () => true };
    // Seed after the previous document's pagehide save.
    if (sessionStorage.seed) {
      localStorage.setItem('cheesecat.save.v1', sessionStorage.seed);
      delete sessionStorage.seed;
    }
  });
  await page.goto('http://offline.test/index.html');
  await page.waitForSelector('#title:not([hidden])');
  async function start(away) {
    if (away !== undefined) await page.evaluate(async sec => {
      const s = (await import('./js/core/state.js')).defaultState();
      s.cat.name = '모찌';
      s.lastSeen = window.baseTime - sec * 1000;
      sessionStorage.seed = JSON.stringify(s);
    }, away);
    await page.reload();
    await page.waitForSelector('#title:not([hidden])');
    await page.evaluate(() => {
      __game.G.world.paused = true; // isolate payout from live income
      document.querySelector('#title').dispatchEvent(new PointerEvent('pointerdown'));
    });
  }
  console.log('PR #14', revision);
  await start(3600);
  assert.equal(await page.locator('.offline-gold').textContent(), '431');
  await start();
  assert.equal(await page.locator('#offline-claim').count(), 0);
  assert.deepEqual(await page.evaluate(() => [__game.S.gold, __game.S.stats.sold]), [0, 90]);
  console.log('GAP reload before claim: 431 → 0');
  await start(-601);
  assert.equal(await page.locator('#offline-claim').count(), 0);
  await page.evaluate(() => { window.now += 601000; document.dispatchEvent(new Event('visibilitychange')); });
  await page.dispatchEvent('#offline-claim', 'pointerdown');
  assert.equal(await page.evaluate(() => __game.S.gold), 74);
  console.log('GAP rollback then restore: +74');
  await start(3600);
  await page.evaluate(() => {
    for (const id of ['double', 'claim']) document.querySelector('#offline-' + id).dispatchEvent(new PointerEvent('pointerdown'));
  });
  assert.equal(await page.evaluate(() => __game.S.gold), 1293);
  assert.deepEqual(errors, []);
  console.log('GAP synthetic same-task dispatch: +1293');
} finally {
  await browser.close();
}
