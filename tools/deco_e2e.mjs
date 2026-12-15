#!/usr/bin/env node
// 마을 꾸미기 e2e(헤드리스 브라우저, 실제 앱 상점 UI + 시험 장면 편집기). tools/deco_smoke.mjs 보다 넓게 — 카탈로그 51종 전부를 실제 UI 로 산다.
//  ① 상점 카드 51종: 아이콘 로드 · 표시 값 = decoPrice(오늘의 추천 할인 포함) · 가게 단계 잠금 · 젤리 판매 항목에 젤리 버튼
//  ② 오늘의 추천: 코인 30% · 젤리 20% 할인, 원래 값 취소선
//  ③ 젤리 구매: 확인창 취소 → 그대로 · 젤리 모자람 → 차감 없음 + 젤리 상점 안내 · 확인 → 표시 값만큼 차감
//  ④ 51종 모두 실제 버튼으로 구매(코인 · 젤리 차감 = 표시 값, 보관함 +1)
//  ⑤ 판매: 코인 장식 = 코인 값 30%(내림) · 젤리로만 사는 장식은 팔기 버튼 없음
//  ⑥ 편집기: 세트 보상 1회 · 완료 저장 · 취소 복원 · 되돌리기
//  ⑦ S.deco 저장 → 새로 읽기(재로드) 후 같다 · 다시 그린 장식 수
//   node tools/deco_e2e.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, newGame, mountHarness } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
const tap = (sel) => p.dispatchEvent(sel, 'pointerdown');
const S = () => p.evaluate(() => JSON.parse(JSON.stringify(__game.S)));
let checks = 0;
const step = (name, n = 1) => { checks += n; console.log('  ✓', name); };
const modal = async (ok) => { await p.waitForSelector('.modal .btn'); await tap(ok ? '.modal .btn:not(.ghost)' : '.modal .btn.ghost'); await p.waitForFunction(() => !document.querySelector('.modal-wrap')); };
const openShop = async () => {
  await p.evaluate(() => import('./js/ui/deco_shop.js').then((m) => m.openDecoShop('shop', 'all')));
  await p.waitForSelector('.deco-panel .deco-card');
};
/** 버튼을 누르고 같은 동기 구간에서 재화 차이를 잰다(8초 수익 틱이 끼어들지 않게) */
const pressDelta = (sel) => p.evaluate((sel) => {
  const g0 = __game.S.gold, j0 = __game.S.gems;
  document.querySelector(sel).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  return { gold: g0 - __game.S.gold, gems: j0 - __game.S.gems };
}, sel);

try {
  await newGame(p, url);
  await p.evaluate(() => { Object.assign(__game.S, { gold: 5e6, gems: 2e4, shopLv: 1 }); __game.S.goal.i = 99; });

  // ① · ② 카드 51종(가게 1단계)
  await openShop();
  const info = await p.evaluate(async () => {
    const m = await import('./js/data/deco_shop.js');
    await Promise.all([...document.querySelectorAll('.deco-panel img')].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })));
    const num = (el) => el ? +[...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/[^0-9]/g, '') : 0;
    const grid = document.querySelectorAll('.deco-panel .deco-shop > .deco-grid > .deco-card');
    const rows = [...grid].map((el) => {
      const id = el.dataset.deco, img = el.querySelector('img');
      return { id, img: img.complete && img.naturalWidth > 0 && img.getAttribute('src') === `assets/img/deco_shop/${id}.webp`, locked: el.classList.contains('locked'),
        gold: num(el.querySelector('[data-buy-gold]')), gems: num(el.querySelector('[data-buy-gems]')), lockText: el.querySelector('.deco-lock, .deco-lv')?.textContent || '' };
    });
    const deals = [...document.querySelectorAll('.deco-deals .deco-card')].map((el) => ({ id: el.dataset.deco, gold: num(el.querySelector('[data-buy-gold]')), gems: num(el.querySelector('[data-buy-gems]')), strike: [...el.querySelectorAll('s')].map((s) => +s.textContent.replace(/[^0-9]/g, '')) }));
    const exp = Object.fromEntries(m.DECO.map((d) => [d.id, { ...m.decoPrice(d.id), base: { gold: d.gold || 0, gems: d.gems || 0 }, lv: d.lv || 1, onlyGold: !d.gems, gemSale: !!d.gems }]));
    return { rows, deals, exp, todays: m.dailyDeals(), off: m.DEAL_OFF };
  });
  assert.equal(info.rows.length, 51, `카드 ${info.rows.length}`);
  assert.equal(new Set(info.rows.map((r) => r.id)).size, 51);
  let locked = 0, gemSale = 0;
  for (const r of info.rows) {
    const e = info.exp[r.id];
    assert.ok(r.img, `${r.id} 아이콘`);
    const lock = e.onlyGold && e.lv > 1;
    assert.equal(r.locked, lock, `${r.id} 잠금`);
    if (lock) { locked++; assert.match(r.lockText, new RegExp(`${e.lv}단계`)); assert.equal(r.gold, 0, `${r.id} 잠기면 코인 버튼 없음`); }
    else if (e.gold && e.lv > 1) assert.match(r.lockText, new RegExp(`코인은 ${e.lv}단계`), `${r.id} 코인만 잠김`);
    else if (e.gold) assert.equal(r.gold, e.gold, `${r.id} 코인 값`);
    if (e.gemSale) { gemSale++; assert.equal(r.gems, e.gems, `${r.id} 젤리 값`); }
  }
  step(`상점 카드 51종: 아이콘 51/51 · 표시 값 = 가격표 · 1단계 잠김 ${locked}종 · 냥젤리 판매 ${gemSale}종에 젤리 버튼`, 51);

  assert.equal(info.deals.length, 3);
  assert.deepEqual(info.deals.map((d) => d.id).sort(), [...info.todays].sort());
  for (const d of info.deals) {
    const e = info.exp[d.id];
    if (d.gems) { assert.equal(d.gems, Math.round(e.base.gems * (1 - info.off.gems))); assert.ok(d.strike.includes(e.base.gems)); assert.ok(Math.abs(d.gems / e.base.gems - 0.8) < 0.02 + 1 / e.base.gems, `${d.id} 젤리 20%`); }
    if (d.gold) { assert.equal(d.gold, Math.round(e.base.gold * (1 - info.off.gold))); assert.ok(d.strike.includes(e.base.gold)); assert.ok(Math.abs(d.gold / e.base.gold - 0.7) < 0.005, `${d.id} 코인 30%`); }
  }
  assert.deepEqual([info.off.gold, info.off.gems], [0.3, 0.2]);
  step(`오늘의 추천 3종(${info.deals.map((d) => d.id).join(', ')}): 코인 30% · 젤리 20% 할인, 원래 값 취소선`);

  // ③ 젤리 구매: 취소 · 모자람 · 확인
  const gemId = 'd_gazebo';
  const gemPrice = info.exp[gemId].gems;
  const s0 = await S();
  await tap(`.deco-shop > .deco-grid > [data-deco="${gemId}"] [data-buy-gems]`);
  assert.match(await p.textContent('.modal-msg'), new RegExp(`젤리 ${gemPrice}개`));
  await modal(false);
  let s1 = await S();
  assert.equal(s1.gems, s0.gems); assert.equal(s1.deco?.inv?.[gemId] || 0, 0);
  await p.evaluate(() => { __game.S.gems = 5; });
  await tap(`.deco-shop > .deco-grid > [data-deco="${gemId}"] [data-buy-gems]`);
  await modal(true);
  await p.waitForTimeout(200);
  s1 = await S();
  assert.equal(s1.gems, 5, '모자라면 차감 없음'); assert.equal(s1.deco?.inv?.[gemId] || 0, 0);
  assert.ok(await p.$('.panel h2'), '젤리 상점 창이 열린다');
  assert.ok(!(await p.$('.deco-panel')), '꾸미기 상점 대신 젤리 상점');
  await p.evaluate(() => { __game.S.gems = 2e4; });
  await openShop();
  await tap(`.deco-shop > .deco-grid > [data-deco="${gemId}"] [data-buy-gems]`);
  await modal(true);
  await p.waitForFunction((id) => __game.S.deco.inv[id] === 1, gemId);
  assert.equal((await S()).gems, 2e4 - gemPrice);
  step(`젤리 구매(${gemId} ${gemPrice}): 확인창 취소 → 그대로 · 모자람 → 차감 0 + 젤리 상점 · 확인 → -${gemPrice}`, 3);

  // ④ 51종 전부 실제 버튼으로(가게 5단계)
  await p.evaluate(() => { __game.S.shopLv = 5; __game.S.gems = 2e4; __game.S.gold = 5e6; });
  await openShop();
  let boughtGold = 0, boughtGems = 0;
  for (const id of Object.keys(info.exp)) {
    if (id === gemId) continue;
    const e = info.exp[id], card = `.deco-shop > .deco-grid > [data-deco="${id}"]`;
    const inv0 = (await S()).deco.inv[id] || 0;
    if (e.gold) {
      const want = await p.$eval(`${card} [data-buy-gold]`, (el) => +[...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/[^0-9]/g, ''));
      const d = await pressDelta(`${card} [data-buy-gold]`);
      assert.equal(d.gold, want, `${id} 코인 차감 = 표시 ${want}`); assert.equal(d.gold, e.gold); assert.equal(d.gems, 0);
      boughtGold++;
    } else {
      const want = await p.$eval(`${card} [data-buy-gems]`, (el) => +[...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/[^0-9]/g, ''));
      const j0 = (await S()).gems;
      await tap(`${card} [data-buy-gems]`); await modal(true);
      await p.waitForFunction(([id, n]) => (__game.S.deco.inv[id] || 0) === n, [id, inv0 + 1]);
      assert.equal(j0 - (await S()).gems, want, `${id} 젤리 차감 = 표시 ${want}`); assert.equal(want, e.gems);
      boughtGems++;
    }
    assert.equal((await S()).deco.inv[id], inv0 + 1, `${id} 보관함 +1`);
  }
  const inv = (await S()).deco.inv;
  assert.equal(Object.keys(inv).length, 51, '51종 모두 보관함에');
  step(`51종 전부 상점 UI 로 구매: 코인 ${boughtGold}종 · 젤리 ${boughtGems + 1}종, 차감 = 표시 값`, 51);

  // ⑤ 판매
  await tap('[data-deco-tab="inv"]');
  await p.waitForSelector('[data-inv]');
  const sell = await p.evaluate(async () => {
    const m = await import('./js/data/deco_shop.js');
    return m.DECO.map((d) => { const el = document.querySelector(`[data-inv="${d.id}"]`); const b = el?.querySelector('[data-sell]');
      return { id: d.id, gold: d.gold || 0, btn: b ? +b.textContent.replace(/[^0-9]/g, '') : null, no: !!el?.querySelector('.deco-nosell') }; });
  });
  for (const r of sell) {
    if (r.gold) assert.equal(r.btn, Math.floor(r.gold * 0.3), `${r.id} 판 값 30%`);
    else { assert.equal(r.btn, null, `${r.id} 팔기 버튼 없음`); assert.ok(r.no); }
  }
  const sellId = 'd_picnic', sellWant = Math.floor(3000 * 0.3);
  await tap(`[data-sell="${sellId}"]`);
  assert.match(await p.textContent('.modal-msg'), /900/);
  const got = await p.evaluate(() => { const g0 = __game.S.gold; document.querySelector('.modal .btn:not(.ghost)').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return new Promise((r) => queueMicrotask(() => queueMicrotask(() => r(__game.S.gold - g0)))); });
  assert.equal(got, sellWant, `판매 +${sellWant}`);
  await p.waitForFunction((id) => !__game.S.deco.inv[id], sellId);
  const sellable = sell.filter((r) => r.gold).length;
  step(`판매: 코인 장식 ${sellable}종 = 코인 값 30%(${sellId} +${sellWant}) · 젤리 전용 ${51 - sellable}종 팔기 없음`, 51);
  await tap('.deco-panel .x');

  // ⑥ 편집기: 세트 보상 1회 · 완료 · 취소 · 되돌리기
  await mountHarness(p);
  const st = () => p.evaluate(() => __decoTest.ED.decoEditState());
  const scr = (x, z) => p.evaluate(([x, z]) => __decoTest.toScreen(x, 0, z), [x, z]);
  const click = async (x, z) => { const s = await scr(x, z); await p.mouse.click(s.x, s.y); await p.waitForTimeout(50); };
  const put = async (id, x, z) => {
    await tap(`#deco-drawer [data-inv="${id}"]`);
    await click(x, z);
    const s = await st(); assert.equal(s.sel.bad, null, `${id} @${x},${z}: ${s.sel.bad}`);
    await tap('#deco-ok');
    assert.equal((await st()).sel, null);
  };
  const flower = await p.evaluate(() => import('./js/data/deco_shop.js').then((m) => m.setItems('flower_road')));
  await p.evaluate(() => { const b = document.createElement('button'); b.id = 'host-btn'; b.style.cssText = 'position:absolute;left:20px;top:20px;z-index:7'; b.textContent = '가게로'; b.addEventListener('pointerdown', () => { window.__hostTaps = (window.__hostTaps || 0) + 1; }); document.querySelector('#deco-test').append(b); });
  await p.evaluate(() => __decoTest.enter());
  await p.waitForSelector('#deco-drawer [data-inv]');
  await p.mouse.click(30, 30);
  assert.equal(await p.evaluate(() => window.__hostTaps), 1, '꾸미기 중에도 마을의 다른 버튼(가게로 등)은 눌린다');
  step('꾸미기 중에도 마을 버튼(가게로)은 눌린다 — 편집기는 땅을 누른 것만 가로챈다');
  const spots = [[-13.5, -3.5], [-11, -3.5], [-8.5, -3.5], [-5.5, -3]];
  for (let i = 0; i < flower.length; i++) await put(flower[i], ...spots[i]);
  assert.equal((await st()).placed, 4);
  assert.match(await p.textContent('[data-set="flower_road"]'), /4\/4/);
  assert.equal(await p.evaluate(() => __decoTest.grants.filter(([s]) => s.startsWith('decoSet')).length), 0, '완료 전에는 보상 없음');
  await tap('#deco-done');
  await p.waitForFunction(() => !__decoTest.ED.decoEditing());
  let grants = await p.evaluate(() => __decoTest.grants.filter(([s]) => s.startsWith('decoSet')));
  assert.deepEqual(grants, [['decoSet:flower_road', { gold: 1500 }]]);
  assert.equal((await S()).deco.sets.flower_road, true);

  await p.evaluate(() => __decoTest.enter());
  await p.waitForSelector('#deco-drawer');
  const [tx, tz] = spots[1];
  await click(tx, tz);
  assert.ok((await st()).sel?.uid > 0);
  await tap('#deco-store');
  await put(flower[1], -11, -1.5);
  await tap('#deco-done');
  await p.waitForFunction(() => !__decoTest.ED.decoEditing());
  grants = await p.evaluate(() => __decoTest.grants.filter(([s]) => s.startsWith('decoSet')));
  assert.equal(grants.length, 1, '보관했다 다시 놓아 세트를 또 채워도 보상은 한 번');
  step('세트 보상: 꽃길 4/4 완료 때 +1500 한 번 · 빼고 다시 놓아도 다시 주지 않음', 2);

  const before = (await S()).deco.placed.map((q) => `${q.uid}:${q.x},${q.z},${q.rot}`).sort();
  await p.evaluate(() => __decoTest.enter());
  await p.waitForSelector('#deco-drawer');
  await click(-13.5, -3.5);
  const u = (await st()).sel.uid;
  await tap('#deco-rot');
  await click(-13.5, -1);
  await tap('#deco-ok');
  let q = await p.evaluate((u) => __decoTest.ED.decoEditing().E.draft.placed.find((x) => x.uid === u), u);
  assert.deepEqual([q.x, q.z, q.rot], [-13.5, -1, Math.PI / 4]);
  await tap('#deco-undo');
  q = await p.evaluate((u) => __decoTest.ED.decoEditing().E.draft.placed.find((x) => x.uid === u), u);
  assert.deepEqual([q.x, q.z, q.rot], [-13.5, -3.5, 0], '되돌리기 → 원래 자리 · 방향');
  await put('d_cat_tower', -6, -1);
  await tap('#deco-clear'); await modal(true);
  assert.equal((await st()).placed, 0);
  assert.equal((await S()).deco.placed.length, 4, '편집 중에는 세이브 그대로');
  await tap('#deco-cancel-all'); await modal(true);
  await p.waitForFunction(() => !__decoTest.ED.decoEditing());
  const after = (await S()).deco.placed.map((q) => `${q.uid}:${q.x},${q.z},${q.rot}`).sort();
  assert.deepEqual(after, before, '취소 → 그대로');
  assert.equal(await p.evaluate(() => __decoTest.visible()), 4, '취소 뒤 마을 장식 4개가 제자리에 보인다');
  assert.equal((await S()).deco.inv.d_cat_tower, 1, '취소하면 놓았던 캣타워는 보관함으로');
  step('되돌리기(자리 · 방향 복원) · 모두 보관 → 취소 = 세이브 · 장면 그대로', 3);

  await p.evaluate(() => __decoTest.enter());
  await p.waitForSelector('#deco-drawer');
  await put('d_cat_tower', -6, -1);
  await tap('#deco-done');
  await p.waitForFunction(() => !__decoTest.ED.decoEditing());
  assert.equal((await S()).deco.placed.length, 5);
  assert.equal(await p.evaluate(() => __decoTest.visible()), 5, '완료 → 다시 세운 장식 5');
  step('완료 → 세이브 5개 · 장면 다시 세움');

  // 꾸미기 중 팔기로 복제되지 않는다: 보관함 1개를 놓은 뒤 서랍 상점 → 보관함 탭에서 팔 수 없어야 한다
  await p.evaluate(() => { __game.S.deco.inv.d_mailbox = 1; });
  await p.evaluate(() => __decoTest.enter());
  await p.waitForSelector('#deco-drawer [data-inv="d_mailbox"]');
  await put('d_mailbox', -9, -1);
  await tap('#deco-drawer [data-deco-tab="shop"]');
  await p.waitForSelector('#deco-drawer [data-deco-tab="inv"]');
  await tap('#deco-drawer [data-deco-tab="inv"]');
  await p.waitForTimeout(100);
  assert.equal(await p.$('#deco-drawer [data-sell]'), null, '꾸미기 중에는 팔기 버튼이 없다');
  const g0 = (await S()).gold;
  await p.evaluate(() => import('./js/core/deco.js').then((m) => m.sellDeco(__game.S, 'd_mailbox', { edit: __decoTest.ED.decoEditing().E })));
  assert.ok((await S()).gold - g0 < 105, '코어도 꾸미기 중 팔기를 막는다');
  assert.equal((await S()).deco.inv.d_mailbox, 1);
  await tap('#deco-done');
  await p.waitForFunction(() => !__decoTest.ED.decoEditing());
  const mb = (await S()).deco;
  assert.equal(mb.placed.filter((x) => x.id === 'd_mailbox').length + (mb.inv.d_mailbox || 0), 1, '우체통은 여전히 하나');
  step('꾸미기 중에는 팔기 막음(UI · 코어) → 완료 뒤에도 우체통 1개(복제 없음)', 2);

  // ⑦ 저장 → 재로드
  const savedDeco = await p.evaluate(() => JSON.parse(localStorage.getItem('cheesecat.save.v1')).deco);
  assert.deepEqual(savedDeco, (await S()).deco, 'localStorage = 메모리');
  await p.reload();
  await p.waitForSelector('#title:not([hidden])'); await p.mouse.click(900, 400);
  await p.waitForFunction(() => __game.S?.deco);
  const reloaded = (await S()).deco;
  assert.deepEqual(reloaded, savedDeco, '재로드 뒤 S.deco 같다');
  await mountHarness(p);
  assert.equal(await p.evaluate(() => __decoTest.visible()), 6, '재로드 뒤 다시 그린 장식 6');
  await p.evaluate(() => __game.S.goal.i = 99);
  await openShop();
  const star = await p.evaluate(() => import('./js/core/deco.js').then((m) => m.townBeauty(__game.S)));
  assert.match(await p.textContent('.deco-star'), new RegExp(`★ ${star}`));
  const live = await p.evaluate(() => import('./js/core/deco.js').then((m) => m.BEAUTY_INCOME_LIVE));
  if (live) assert.ok(await p.$('.deco-bonus'), '수익 연결 뒤에는 수익 % 를 보인다');
  else assert.ok(!(await p.$('.deco-bonus')), '수익 연결 전에는 수익 % 를 보이지 않는다');
  step(`S.deco 저장 → 재로드: 놓인 6 · 보관함 ${Object.keys(reloaded.inv).length}종 · 세트 기록 같음 · 아름다움 ★${star}`, 3);

  assert.deepEqual(errors, [], '콘솔 오류 없음');
  console.log(`마을 꾸미기 e2e 통과 — 검사 ${checks}건`);
} catch (e) {
  console.error('실패:', e.message);
  console.error(errors.join('\n'));
  await p.screenshot({ path: '/tmp/deco_e2e_fail.png' }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
