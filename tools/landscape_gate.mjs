// 실제 메뉴를 터치한 뒤 배율·노치를 바꾼다. 고정 메뉴 항목을 감추거나 빈 지도를 반환해도 실패한다.
// LANDSCAPE_SHOTS=폴더 node tools/landscape_gate.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { serve } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const profiles = [
  [640, 360], [667, 375], [800, 450, 44, 0, 0, 20], [800, 450, 0, 44, 0, 20],
  [852, 393, 59, 59, 0, 21], [915, 412, 48, 0, 0, 24], [956, 440, 62, 62, 0, 21],
  [1024, 768, 0, 0, 24, 20], [1280, 720],
  [375, 667, 0, 0, 20, 0], [393, 852, 0, 0, 59, 34], [412, 915, 0, 0, 48, 24],
  [768, 1024, 0, 0, 24, 20],
];
const required = [
  'btn-menu', 'btn-expand-quick', 'hud-gems-pill', 'hud-gold-pill', 'goal',
  'btn-town', 'btn-decor', 'btn-photo', 'btn-cards', 'btn-shop', 'btn-deco-shop',
  'btn-events', 'btn-mini', 'btn-social', 'btn-expand', 'btn-helpers', 'btn-settings',
];
const frames = {
  title: '#title .title-start,#title h1,#title .title-art',
  name: '#name-input,#name-ok',
  menu: '#hud button',
  photo: '.photo-ui button,.photo-tip',
  town: '.town-top button,.town-actions button,.town-tag,.town-wallet',
  station: '.town-top button,.town-wallet,.town-card button,.town-card h3,.town-card .use,.town-card .move,.town-card .zone-status',
};
const out = process.env.LANDSCAPE_SHOTS;
if (out) mkdirSync(out, { recursive: true });
const { server, url } = serve();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const audit = async key => {
  const results = [];
  for (const [width, height, l = 0, r = 0, t = 0, b = 0] of profiles) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async sides => {
      for (const [k, v] of Object.entries(sides)) document.documentElement.style.setProperty('--sa' + k, v + 'px');
      window.dispatchEvent(new Event('resize'));
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    }, { l, r, t, b });
    const boxes = await page.evaluate(selector => [...document.querySelectorAll(selector)].flatMap(el => {
      if (!el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') return [];
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      const touch = el.matches('button,input,.town-tag:not(.cat),.title-start');
      return [{ id: el.id || el.getAttribute('aria-label') || el.dataset.zone || el.textContent.trim().slice(0, 15) || el.className, left, top, right, bottom,
        width, height, touch, hit: !touch || el.contains(hit) || el.classList.contains('title-start') && !!hit?.closest('#title'),
        zone: !!el.dataset.zone, overflow: el.scrollWidth - el.clientWidth }];
    }), frames[key]);
    const at = key + ' ' + width + 'x' + height + ' (' + l + ',' + r + ')';
    const ids = key === 'station' ? ['town-back', 'town-lv', '닫기', '정류장', 'town-buy']
      : key === 'menu' ? required : key === 'town' ? ['town-back', 'town-lv', 'town-deco', 'town-shop', 'town-quest']
      : key === 'name' ? ['name-input', 'name-ok'] : key === 'photo' ? ['photo-shutter', 'photo-exit', 'photo-zoom-in'] : [];
    for (const id of ids) if (!boxes.some(a => a.id === id)) errors.push(at + ' missing ' + id);
    if (key === 'town' && !boxes.some(a => a.zone)) errors.push(at + ' 지도 이름표 누락');
    if (key === 'title' && boxes.length < 2) errors.push(at + ' 제목 또는 시작 누락');
    for (const [i, a] of boxes.entries()) {
      const ref = at + ' ' + a.id + ' ';
      if (a.left < l - 0.5 || a.right > width - r + 0.5 || a.top < t - 0.5 || a.bottom > height - b + 0.5)
        errors.push(ref + '안전선 ' + JSON.stringify(a));
      if (a.touch && Math.min(a.width, a.height) < 43.99) errors.push(ref + '크기 ' + a.width + '×' + a.height);
      if (!a.hit || a.overflow > 2) errors.push(ref + (!a.hit ? '중앙 터치' : '가로 넘침 ' + a.overflow));
      for (const z of boxes.slice(0, i)) {
        if (Math.min(a.right, z.right) - Math.max(a.left, z.left) > 0.5 &&
            Math.min(a.bottom, z.bottom) - Math.max(a.top, z.top) > 0.5) errors.push(ref + '겹침 ' + z.id);
      }
    }
    if (key === 'station') {
      // 회전하면 화면의 세로축이 바뀌므로 원화와 같은 무대 좌표로 잰다.
      const panel = await page.evaluate(() => {
        const card = document.querySelector('.town-card');
        const ribbon = parseFloat(getComputedStyle(card, '::before').borderTopWidth);
        const title = card.querySelector('h3'), cta = card.querySelector('#town-buy');
        return { ribbon, gap: title.offsetTop - ribbon,
          room: card.offsetHeight - cta.offsetTop - cta.offsetHeight,
          spill: Math.max(card.scrollHeight - card.clientHeight, card.scrollWidth - card.clientWidth) };
      });
      if (!(panel.ribbon > 0 && panel.gap >= 4 && panel.room >= 38 && panel.spill <= 1))
        errors.push(at + ' 리본·제목·행동 영역 ' + JSON.stringify(panel));
    }
    results.push({ count: boxes.length, min: Math.min(...boxes.filter(a => a.touch).map(a => Math.min(a.width, a.height))) });
    if (out && [640, 852, 1280, 393].includes(width)) await page.screenshot({ path: out + '/' + key + '-' + width + '.png' });
  }
  console.log(key, results.length, 'profiles', results.reduce((s, r) => s + r.count, 0), 'rects', Math.min(...results.map(r => r.min)).toFixed(2), 'px');
};
try {
  await page.goto(url);
  await page.waitForSelector('#title:not([hidden])');
  await page.waitForTimeout(600);
  await audit('title');
  await page.tap('.title-start');
  await page.fill('#name-input', '치즈');
  await page.waitForTimeout(400);
  await audit('name');
  await page.tap('#name-ok');
  await page.waitForFunction(() => __game.S.cards?.open);
  await page.waitForTimeout(1200);
  while (await page.isVisible('.card-get .btn')) await page.tap('.card-get .btn');
  await page.evaluate(() => {
    const { S, UI } = __game;
    S.gold = 987654321;
    S.gems = 1500;
    S.goal.i = 10;
    UI.updateHud();
  });
  await page.tap('#btn-menu');
  await page.waitForTimeout(450);
  await audit('menu');
  await page.tap('#btn-photo');
  await page.waitForSelector('#photo-exit');
  await audit('photo');
  await page.tap('#photo-exit');
  await page.tap('#btn-menu');
  await page.tap('#btn-town');
  await page.waitForFunction(() => __game.Town.townState()?.loading === false);
  await page.waitForTimeout(1500);
  await audit('town');
  // 남서쪽 한계에서 상단 레벨 표시와 겹쳤던 잠긴 정류장. 실제 탭 후 회전까지 확인.
  await page.setViewportSize({ width: 640, height: 360 });
  await page.evaluate(() => {
    for (const k of 'lrtb') document.documentElement.style.setProperty('--sa' + k, '0px');
    window.dispatchEvent(new Event('resize'));
    __game.Town.townLook(-26, 9.5, 1.35);
  });
  await page.tap('.town-tag[data-zone="station"]', { timeout: 5000 });
  await page.waitForSelector('#town-buy');
  await audit('station');
  const locked = page.locator('#town-buy');
  assert.ok(await locked.isDisabled());
  const { x, y, width, height } = await locked.boundingBox();
  await page.touchscreen.tap(x + width / 2, y + height / 2);
  assert.equal(await page.locator('.town-card h3').textContent(), '정류장');
  assert.ok(await locked.isDisabled());
  await page.tap('.town-card .x');
  await page.waitForSelector('.town-card', { state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('landscape_gate PASS');
} finally {
  await browser.close();
  server.close();
}
