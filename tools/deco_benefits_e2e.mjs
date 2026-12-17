// 마을 상점 '세트 혜택' 창(12-17 QA): 작은 가로 화면에서도 안내 · 세트 줄이 스크롤 경계에 걸려 잘리거나 아래에 숨지 않는다.
// 마을 → 상점 → 탭 → '세트 혜택' 을 실제로 눌러 연다. 줄 단위(글자 범위 사각형)로 상자 아래 경계에 걸친 줄 · 상자 밖 줄 · 확인 버튼 위치를 잰다.
//   node tools/deco_benefits_e2e.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, newGame } from './deco_harness.mjs';
import { checkDecoWallet } from './deco_wallet_check.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const VIEWS = [[640, 360, null], [852, 393, { l: 59, r: 59, t: 0, b: 21 }], [1280, 720, null]];
const TABS = ['today', 'season', 'inv']; // 안내 문구 세 갈래(오늘의 추천 · 시즌 · 그 밖의 탭)
const { server, url } = serve();
const browser = await chromium.launch();
const fails = [];
try {
  // 첫 방문 지급과 300ms 지갑 갱신이 같은 구간에 들어온 본점. 마을 검사는 별도 새 게임이다.
  const home = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  home.on('pageerror', e => fails.push('본점 ' + e.message));
  await newGame(home, url);
  await home.evaluate(() => {
    const { S, G } = __game;
    G.world.customers.length = 0;
    G.world.guestT = 60;
    delete S.dex.bunny;
    S.gems = 120;
    S.goal.i = 10;
    __game.UI.updateHud();
  });
  await home.tap('#hud-shop');
  await home.tap('.shop-panel [data-tab="deco"]');
  await home.setViewportSize({ width: 640, height: 360 });
  await home.waitForSelector('.tdeco-wallet');
  await checkDecoWallet(home, { firstVisit: true });
  assert.deepEqual(await home.evaluate(() => [__game.S.dex.bunny, __game.S.gems]), [1, 122], '첫 손님 1회 보상 보존');
  console.log('  ✓ 본점 640×360 · 731 + 첫 방문 2 = 733 · 차액 회수 후 122 · 탭·포커스·상품 유지');
  await home.close();

  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await newGame(p, url);
  await p.evaluate(() => { const S = __game.S; S.goal.i = 6; S.gold = 5000; S.gems = 50; });
  await p.evaluate(() => __game.Town.openTown('menu'));
  await p.waitForFunction(() => { const s = __game.Town.townState(); return s && !s.loading && s.frames > 2; }, null, { timeout: 60000 });
  for (const [w, h, inset] of VIEWS) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate((s) => { for (const [k, v] of Object.entries(s || { l: 0, r: 0, t: 0, b: 0 })) document.documentElement.style.setProperty('--sa' + k, v + 'px'); dispatchEvent(new Event('resize')); }, inset);
    await p.waitForTimeout(300);
    for (const tab of TABS) {
      await p.evaluate(() => document.querySelectorAll('.panel-wrap,.modal-wrap').forEach((e) => e.remove()));
      await p.dispatchEvent('#town-shop', 'pointerdown'); await p.waitForSelector('[data-shop-tab]');
      if (tab === 'today') await checkDecoWallet(p);
      await p.dispatchEvent(`[data-shop-tab="${tab}"]`, 'pointerdown'); await p.waitForTimeout(150);
      // 상품이 바뀐 뒤에도 같은 상점에서 세트 혜택 버튼을 직접 누른다.
      await p.locator('#deco-benefits').click({ timeout: 10000 });
      await p.waitForSelector('.deco-benefits'); await p.waitForTimeout(250);
      const m = await p.evaluate(() => {
        const box = document.querySelector('.deco-benefits'), br = box.getBoundingClientRect(), lines = [];
        const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode());) { if (!n.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) lines.push(q); }
        const btn = document.querySelector('.deco-details .btn').getBoundingClientRect(), md = document.querySelector('.deco-details .modal').getBoundingClientRect();
        return { lines: lines.length, sets: box.querySelectorAll('.tdeco-set').length,
          cut: lines.filter((q) => q.top < br.bottom - 0.5 && q.bottom > br.bottom + 0.5).length,
          hidden: lines.filter((q) => q.top >= br.bottom - 0.5 || q.bottom <= br.top + 0.5).length,
          over: box.scrollHeight - box.clientHeight, btn: btn.top >= md.top && btn.bottom <= md.bottom && btn.bottom <= innerHeight };
      });
      const tag = `${w}×${h} ${tab}`;
      if (!(m.sets > 0 && m.cut === 0 && m.hidden === 0 && m.over <= 1 && m.btn)) fails.push(`${tag} ${JSON.stringify(m)}`);
      else console.log(`  ✓ ${tag}: 줄 ${m.lines} · 세트 ${m.sets} · 경계 잘림 0 · 숨은 줄 0 · 확인 버튼 창 안`);
      await p.dispatchEvent('.deco-details .btn', 'pointerdown').catch(() => {});
    }
  }
  assert.deepEqual(errors, [], '페이지 오류');
} finally { await browser.close(); server.close(); }
assert.deepEqual(fails, [], '세트 혜택 창 잘림/숨은 줄:\n' + fails.join('\n'));
console.log('PASS');
