// 창 위 알림 겹침 검사(#158): 알림이 보이는 동안 창의 리본 띠 · 제목 · 닫기 · 버튼 · 패널 본문과 겹치지 않고,
// 안전 영역 안에 있고, 보류된 알림은 창이 닫힌 뒤 빠짐없이 뜨는지 본다.
// 640·667·852·915·932·1280 가로, 알림 먼저 / 창 먼저 / 골드 부족 / 냥젤리 부족 / 포토카드 / 연속 알림 / 큰 대화상자 / 창 닫기.
// SHOTS=디렉터리 를 주면 각 경우를 찍는다(수정 전후 비교용). 실패해도 끝까지 재고 표를 찍은 뒤 exit 1.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { serve, newGame } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = process.env.SHOTS ? path.resolve(process.env.SHOTS) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = process.argv[2] || '';

const SIZES = [
  [640, 360, null], [667, 375, null],
  [852, 393, { l: 59, r: 59, t: 0, b: 21 }], [915, 412, { l: 48, r: 0, t: 0, b: 22 }],
  [932, 430, { l: 59, r: 59, t: 0, b: 21 }], [1280, 720, null],
].filter(([w]) => !ONLY || ONLY.split(',').includes(String(w)));
const HINT = '메뉴 → 꾸미기에서 작은 화분을 놓아요.';
const CARD = "포토카드 '첫 손님' 획득! 앨범에서 볼 수 있어요";

const fails = [];
const rows = [];

// 페이지 안에서: 지금 보이는 알림과 맨 위 창의 겹침을 잰다.
function measure() {
  const R = (el) => el.getBoundingClientRect();
  const area = (a, b) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), hh = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0.5 && hh > 0.5 ? [Math.round(w), Math.round(hh)] : null;
  };
  const t = document.querySelector('#toasts .toast');
  const modals = document.querySelectorAll('#layer-modal .modal');
  const card = modals.length ? modals[modals.length - 1] : document.querySelector('#layer-pop .panel');
  const stage = document.getElementById('stage');
  const sr = R(stage), k = sr.height / stage.offsetHeight;
  const v = (n) => (parseFloat(getComputedStyle(stage).getPropertyValue(n)) || 0) * k;
  const safe = { left: sr.left + v('--sl'), top: sr.top + v('--st'), right: sr.right - v('--sr'), bottom: sr.bottom - v('--sb') };
  const out = { toast: null, held: false, hits: [], safe: [], minTouch: null, text: t?.textContent || '' };
  if (!t) return out;
  const cs = getComputedStyle(t);
  out.held = cs.visibility === 'hidden';
  const tr = R(t);
  out.toast = [tr.left, tr.top, tr.right, tr.bottom].map(Math.round);
  out.toastH = Math.round(tr.height);
  if (out.held || !card) return out;
  // 안전 영역 침범
  for (const [side, bad] of [['왼', safe.left - tr.left], ['위', safe.top - tr.top], ['오른', tr.right - safe.right], ['아래', tr.bottom - safe.bottom]]) if (bad > 0.5) out.safe.push(`${side} ${Math.round(bad)}px`);
  const c = R(card);
  const h2 = card.querySelector('.panel-head h2, h2'), x = card.querySelector('.x'), body = card.querySelector('.panel-body');
  const bandBottom = Math.max(...[h2, x].filter(Boolean).map((e) => R(e).bottom), c.top + 40);
  const guards = [['리본 띠', { left: c.left, top: c.top, right: c.right, bottom: bandBottom }]];
  if (h2) guards.push(['제목', R(h2)]);
  if (x) guards.push(['닫기', R(x)]);
  if (!body) guards.push(['창', c]);
  // 본문을 줄였으면: 줄이기 전에 통째로 보이던 버튼 · 카드가 줄인 뒤에도 통째로 보여야 한다(버튼 잘림 0).
  if (body) {
    const pick = () => { const b = R(body); return [...body.querySelectorAll('button, .btn, [class*="card"]')].filter((e) => e.matches('button, .btn') || !e.querySelector('[class*="card"]'))
      .map((e) => [e, R(e)]).filter(([, r]) => r.width && r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5).map(([e]) => e); };
    const mh = body.style.maxHeight;
    body.style.maxHeight = '';
    const was = pick();
    body.style.maxHeight = mh;
    const now = new Set(pick());
    const cut = was.filter((e) => !now.has(e));
    if (cut.length) out.hits.push(`본문 줄임으로 잘린 버튼·카드 ${cut.length}개`);
    out.dock = mh ? 'dock' : '';
    // 버튼 밖의 배율·청결도 안내와 카드 그림도 알림에 가리면 실패한다.
    const bb = R(body), inBody = (r) => ({ left: Math.max(r.left, bb.left), top: Math.max(r.top, bb.top), right: Math.min(r.right, bb.right), bottom: Math.min(r.bottom, bb.bottom) });
    const txt = [...body.querySelectorAll('p, small, span, b')].filter((e) => !e.closest('button, .btn, [class*="card"]') && area(tr, inBody(R(e)))).length;
    const cards = [...body.querySelectorAll('[class*="card"]')].filter((e) => !e.matches('button, .btn') && !e.querySelector('[class*="card"]') && area(tr, inBody(R(e)))).length;
    out.covered = txt || cards ? `글 ${txt} · 카드 ${cards}` : '0';
  }
  const br = body && R(body);
  let minTouch = Infinity;
  for (const b of card.querySelectorAll('button, .btn, input, select, [role=button]')) {
    let r = R(b);
    if (body && body.contains(b)) r = { left: Math.max(r.left, br.left), top: Math.max(r.top, br.top), right: Math.min(r.right, br.right), bottom: Math.min(r.bottom, br.bottom) };
    if (r.right - r.left < 1 || r.bottom - r.top < 1) continue;
    guards.push(['버튼 ' + (b.getAttribute('aria-label') || b.textContent.trim().slice(0, 8)), r]);
  }
  for (const b of [x, ...card.querySelectorAll('.btn')].filter(Boolean)) {
    const r = R(b);
    if (r.width && r.height && (!body || !body.contains(b) || (r.top >= br.top && r.bottom <= br.bottom))) minTouch = Math.min(minTouch, Math.round(Math.min(r.width, r.height)));
  }
  out.minTouch = minTouch === Infinity ? null : minTouch;
  for (const [name, r] of guards) { const a = area(tr, r); if (a) out.hits.push(`${name} ${a[0]}×${a[1]}`); }
  return out;
}

const server = serve();
const browser = await chromium.launch();
const wait = (p, ms) => p.waitForTimeout(ms);

async function fresh(W, H, inset) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => fails.push(`${W}: 페이지 오류 ${e.message}`));
  await newGame(p, server.url);
  await p.setViewportSize({ width: W, height: H });
  if (inset) await p.evaluate((v) => { for (const [k, n] of Object.entries(v)) document.documentElement.style.setProperty('--sa' + k, n + 'px'); dispatchEvent(new Event('resize')); }, inset);
  // 손님 도감 알림 등이 사이에 끼지 않게 가게 시간을 멈추고, 새 게임 직후의 포토카드 알림이 다 지나가길 기다린다.
  await p.evaluate(() => { __game.G.world.paused = true; });
  await p.waitForFunction(() => { const s = __game.UI.toastState(); return !s.shown && !s.queued; }, null, { timeout: 15000 });
  return p;
}

async function check(p, W, H, name, { expectShown = true } = {}) {
  const m = await p.evaluate(measure);
  const label = `${W}×${H} ${name}`;
  const row = { label, covered: m.covered, dock: m.dock, text: m.text, toast: m.toast, held: m.held, hits: m.hits, safe: m.safe, minTouch: m.minTouch, toastH: m.toastH };
  rows.push(row);
  if (!m.toast) { fails.push(`${label}: 알림이 없다`); return m; }
  if (expectShown && m.held) fails.push(`${label}: 알림이 보류됐다(창이 열린 동안 보여야 한다)`);
  if (m.hits.length) fails.push(`${label}: 겹침 ${m.hits.join(', ')}`);
  if (m.covered && m.covered !== '0') fails.push(`${label}: 알림이 본문을 덮음 (${m.covered})`);
  if (m.safe.length) fails.push(`${label}: 안전 영역 침범 ${m.safe.join(', ')}`);
  if (!m.held && m.toastH < 44) fails.push(`${label}: 알림 높이 ${m.toastH} < 44 CSS px`);
  if (m.minTouch != null && m.minTouch < 44) fails.push(`${label}: 닫기·주요 버튼 최소 ${m.minTouch} < 44 CSS px`);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${W}_${name}.jpg`), type: 'jpeg', quality: 82 });
  return m;
}

const closeAll = (p) => p.evaluate(() => { document.querySelectorAll('#layer-modal .modal-wrap').forEach((e) => e.remove()); document.querySelector('#layer-pop .panel-wrap .x')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
const clearToasts = (p) => p.waitForFunction(() => { const s = __game.UI.toastState(); return !s.shown && !s.queued; }, null, { timeout: 20000 });

for (const [W, H, inset] of SIZES) {
  const p = await fresh(W, H, inset);

  // 1) 알림이 먼저 뜨고 그 사이 꾸미기 창을 연다(첫 화분 안내 그대로).
  await p.evaluate((m) => __game.UI.toast(m), HINT);
  await wait(p, 300);
  await p.evaluate(() => __game.UI.openDecor());
  await wait(p, 350);
  await check(p, W, H, 'hint_first');
  // 창을 닫으면 본문 높이가 돌아오고 알림은 남는다(안내 유실 없음).
  await closeAll(p);
  await wait(p, 120);
  const after = await p.evaluate(() => ({ t: document.querySelector('#toasts .toast')?.textContent || '', room: document.querySelectorAll('[data-toast-room]').length }));
  if (after.t !== '메뉴 → 꾸미기에서 작은 화분을 놓아요.') fails.push(`${W}×${H} 창 닫기: 안내가 사라졌다(${after.t || '없음'})`);
  if (after.room) fails.push(`${W}×${H} 창 닫기: 본문 높이 제한이 남았다`);
  await clearToasts(p);

  // 2) 창이 먼저 열려 있고 알림이 나중에 온다.
  await p.evaluate(() => __game.UI.openDecor());
  await wait(p, 300);
  await p.evaluate((m) => __game.UI.toast(m), HINT);
  await wait(p, 400);
  await check(p, W, H, 'panel_first');
  await closeAll(p);

  // 3) 포토카드 알림이 먼저 보이는 채로 꾸미기 창.
  await p.evaluate((m) => __game.UI.toast(m), CARD);
  await wait(p, 250);
  await p.evaluate(() => __game.UI.openDecor());
  await wait(p, 350);
  await check(p, W, H, 'card_first');
  await closeAll(p);
  await clearToasts(p);

  // 3-1) 장식을 여럿 가진 가게: 카드에 '바꾸기'가 붙어 첫 줄이 본문 바닥까지 찬다. 버튼 · 카드를 자르지 않아야 한다.
  const keepDecor = await p.evaluate(() => { const k = __game.S.decor; __game.S.decor = { plant1: true, plant2: true, rug1: true, menu1: true, cushion1: true }; __game.UI.openDecor(); return k; });
  await wait(p, 300);
  // 오버레이 전후로 화면 안의 가구 구매 버튼이 손가락 밑에서 이동하면 안 된다.
  const buttons = () => p.evaluate(() => {
    const box = document.querySelector('.panel-body').getBoundingClientRect();
    return [...document.querySelectorAll('.decor-card [data-decor]')].flatMap(el => {
      const r = el.getBoundingClientRect();
      return r.top >= box.top - .5 && r.bottom <= box.bottom + .5
        ? [[el.dataset.decor, r.left, r.top, r.width, r.height]] : [];
    });
  });
  const before = await buttons();
  await p.evaluate(() => __game.UI.toast('첫 꾸미기 완성! 메뉴에서 내 고양이 카드를 볼 수 있어요.'));
  await wait(p, 400);
  const owned = await check(p, W, H, 'owned');
  const during = await buttons();
  if (owned.covered == null || !before.length || during.length !== before.length || before.some(([id, ...box], i) =>
    during[i][0] !== id || box.some((n, k) => Math.abs(n - during[i][k + 1]) > .5))) {
    fails.push(`${W}×${H} 가구 버튼 누락 또는 이동: ${JSON.stringify({ before, during })}`);
  }
  await closeAll(p);
  await p.evaluate((k) => { __game.S.decor = k; }, keepDecor);
  await clearToasts(p);

  // 4) 꾸미기 상점에서 잔액보다 비싼 골드 상품.
  const gold = await p.evaluate(async () => {
    const { openDecoShop } = await import('./js/ui/town_edit.js');
    __game.S.gold = 3;
    for (const tab of ['build', 'today', 'shop', 'garden', 'deco', 'props', 'furniture']) {
      openDecoShop(tab);
      await new Promise((ok) => setTimeout(ok, 120));
      const b = [...document.querySelectorAll('#layer-pop [data-buy-gold]')].find((e) => !e.disabled);
      if (b) { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return tab; }
    }
    for (const chip of document.querySelectorAll('#layer-pop [data-shop-tab]')) {
      chip.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      await new Promise((ok) => setTimeout(ok, 120));
      const b = [...document.querySelectorAll('#layer-pop [data-buy-gold]')].find((e) => !e.disabled);
      if (b) { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return chip.dataset.shopTab; }
    }
    return null;
  });
  if (!gold) fails.push(`${W}×${H}: 골드 상품을 찾지 못했다`);
  await wait(p, 400);
  const gm = await check(p, W, H, 'gold_short');
  if (gm.text !== '골드가 조금 모자라요') fails.push(`${W}×${H} 골드 부족: 알림 글이 다르다(${gm.text})`);

  await clearToasts(p);
  // 5) 냥젤리 부족: 젤리 상품을 누르면 알림과 함께 젤리 상점이 열린다.
  const gems = await p.evaluate(async () => {
    __game.S.gems = 0;
    for (const chip of document.querySelectorAll('#layer-pop [data-shop-tab]')) {
      chip.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      await new Promise((ok) => setTimeout(ok, 120));
      const b = [...document.querySelectorAll('#layer-pop [data-buy-gems]')].find((e) => !e.disabled);
      if (b) { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return chip.dataset.shopTab; }
    }
    // 이 레벨에 열린 젤리 상품이 없으면 같은 지불 경로(spendFor → spendGems → needGems)를 직접 부른다.
    const { spendFor } = await import('./js/ui/town_edit.js');
    spendFor('gems', 30, 'test');
    return 'spendFor';
  });
  if (!gems) fails.push(`${W}×${H}: 냥젤리 상품을 찾지 못했다`);
  await wait(p, 450);
  const jm = await check(p, W, H, 'gems_short');
  if (!/젤리가 \d+개 부족해요/.test(jm.text)) fails.push(`${W}×${H} 냥젤리 부족: 알림 글이 다르다(${jm.text})`);
  await closeAll(p);
  await clearToasts(p);

  // 6) 연속 알림: 창이 열린 채 세 개가 줄을 서서 차례로, 같은 말은 한 번만.
  if (W === 640 || W === 852 || W === 1280) {
    await p.evaluate(() => __game.UI.openDecor());
    await wait(p, 300);
    await p.evaluate(() => { const T = __game.UI.toast; T('첫 번째 알림이에요'); T('두 번째 알림이에요'); T('두 번째 알림이에요'); T('세 번째 알림이에요'); });
    // 게임 알림(새 손님 등)이 사이에 끼어도 된다: 우리 세 알림이 이 순서로 한 번씩 뜨고, 뜬 알림마다 겹침 0.
    const seen = [];
    for (let i = 0, t0 = Date.now(); Date.now() - t0 < 14000 && seen.filter((x) => x.endsWith('알림이에요')).length < 3; i++) {
      await wait(p, 250);
      const cur = await p.evaluate(() => document.querySelector('#toasts .toast')?.textContent || '');
      if (!cur || cur === seen[seen.length - 1]) continue;
      await wait(p, 250);
      const m = await check(p, W, H, 'queue_' + (seen.length + 1));
      seen.push(m.text);
    }
    const ours = seen.filter((x) => x.endsWith('번째 알림이에요'));
    if (ours.join('|') !== '첫 번째 알림이에요|두 번째 알림이에요|세 번째 알림이에요') fails.push(`${W}×${H} 연속 알림 순서: ${seen.join(' / ')}`);
    await closeAll(p);
    await wait(p, 150);
  }

  // 7) 화면을 거의 채운 대화상자(세트 혜택) 위의 알림: 둘 곳이 없으면 보류했다가 닫으면 뜬다.
  if (W === 852 || W === 1280) {
    await clearToasts(p);
    await p.evaluate(async () => {
      const { openDecoShop } = await import('./js/ui/town_edit.js');
      openDecoShop('today');
      await new Promise((ok) => setTimeout(ok, 150));
      document.querySelector('#deco-benefits').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    });
    await wait(p, 300);
    await p.evaluate(() => __game.UI.toast('대화상자 위 알림이에요'));
    await wait(p, 400);
    const m = await check(p, W, H, 'modal', { expectShown: false });
    await wait(p, 2600); // 보류 중이면 시간이 흘러도 사라지지 않는다
    const still = await p.evaluate(() => document.querySelector('#toasts .toast')?.textContent || '');
    if (m.held && still !== '대화상자 위 알림이에요') fails.push(`${W}×${H} 대화상자: 보류한 알림이 시간이 지나 사라졌다(${still || '없음'})`);
    await p.evaluate(() => document.querySelector('.deco-details .btn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await wait(p, 400);
    if (m.held) {
      const back = await check(p, W, H, 'modal_closed');
      if (back.text !== '대화상자 위 알림이에요' || back.held) fails.push(`${W}×${H} 대화상자 닫은 뒤: 알림이 뜨지 않았다(${back.text || '없음'}${back.held ? ', 보류' : ''})`);
    }
    await closeAll(p);
  }
  await p.close();
}

await browser.close();
server.server.close();

const pad = (s, n) => String(s).padEnd(n);
console.log('\n' + pad('경우', 26) + pad('알림 [좌,위,우,아래]', 26) + pad('높이', 6) + pad('최소 버튼', 10) + pad('덮인 안내 글', 12) + '겹침 · 안전 영역');
for (const r of rows) console.log(pad(r.label, 26) + pad(r.held ? '보류' : JSON.stringify(r.toast), 26) + pad(r.toastH ?? '', 6) + pad(r.minTouch ?? '', 10) + pad(r.covered ?? '', 12) + ([...r.hits, ...r.safe].join(', ') || '0'));
if (fails.length) { console.error('\n실패 ' + fails.length + '건\n- ' + fails.join('\n- ')); process.exit(1); }
console.log(`\ntoast_ribbon_e2e 통과: ${rows.length}개 측정, 겹침 0 · 안전 영역 침범 0`);
