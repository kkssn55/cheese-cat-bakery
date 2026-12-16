#!/usr/bin/env node
// 실제 마을 꾸미기 모드(ui/town_edit.js, #104) 회귀 e2e — 헤드리스 브라우저, 실제 3D 마을. (tools/deco_e2e.mjs 는 시험 장면 편집기)
//  ① 사고 놓기 → 놓인 장식이 세이브(S.deco.placed)와 장면에 같은 자리로 선다 · 완료 → ◀ 가게로 → 문으로 다시 → 그대로 · 새로 읽어도 그대로
//  ② 꾸미다가 마을 레벨이 올라 마을을 다시 세워도 놓을 자리 격자(초록/빨강)가 남는다 — 다음 장식을 고르면 격자가 보인다
//  ③ 고스트를 고른 채로 다시 세워져도(매초 hud 의 레벨 업) 고스트 · 격자가 남고, 그대로 놓을 수 있다
//  ④ 놓인 것을 옮기는 중에 다시 세워져도 그 물체를 계속 쥔다 → 놓으면 옮긴 자리 · 방향이 저장된다
//  ⑤ 토스트: '사고 놓기' = "사서 마을에 놓았어요"(보관함 문구 없음) · 상점에서만 사기 = "보관함에 들어갔어요"
//   node tools/town_edit_e2e.mjs        (TOWN_EDIT_SHOTS=폴더 → 스크린샷 6장)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, newGame } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
const tap = (sel) => p.dispatchEvent(sel, 'pointerdown');
let checks = 0;
const SHOTS = process.env.TOWN_EDIT_SHOTS;
const shot = (name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
const step = (name, n = 1) => { checks += n; console.log('  ✓', name); };
const edit = () => p.evaluate(async () => (await import('./js/ui/town.js')).townEditInfo());
const objs = () => p.evaluate(async () => (await import('./js/ui/town.js')).townDecoObjs());
const placed = () => p.evaluate(() => __game.S.deco.placed.map((q) => ({ id: q.id, x: q.x, z: q.z, rot: +(q.rot || 0).toFixed(3) })));
const lv = () => p.evaluate(async () => (await import('./js/data/town_deco.js')).townLevel(__game.S).lv);
const ready = () => p.waitForFunction(() => { const s = window.__T.townState(); return s && !s.loading && !document.querySelector('#town.loading'); }, null, { timeout: 20000 });
const rebuiltPast = (n) => p.waitForFunction((k) => { const e = window.__T.townEditInfo(); return e && e.rebuilt > k && !e.busy && !document.querySelector('#town.loading'); }, n, { timeout: 20000 }).then(() => p.waitForTimeout(1200)).then(() => p.waitForFunction(() => !window.__T.townEditInfo()?.busy, null, { timeout: 20000 })); // 레벨 업이 잇따르면 다시 세우기가 두 번 돌 수 있다: 다 끝날 때까지
const same = async (what) => {
  const [a, b] = [await placed(), await objs()];
  assert.deepEqual(b.map((o) => [o.i, o.x, o.z]), a.map((q, i) => [i, q.x, q.z]), `${what}: 장면의 놓인 장식 = 세이브 ${JSON.stringify(a)} / ${JSON.stringify(b)}`);
  return a;
};
const pick = async (id) => {
  await tap(`#town-edit [data-card="${id}"]`);
  await p.waitForFunction((k) => window.__T.townEditInfo()?.sel === k, id, { timeout: 10000 });
  await p.waitForFunction(() => window.__T.townEditInfo()?.selInScene, null, { timeout: 10000 });
};

try {
  await newGame(p, url);
  await p.evaluate(async () => { window.__T = await import('./js/ui/town.js'); }); // waitForFunction 은 async 판정을 기다리지 않는다(Promise 는 늘 참) → 판정은 동기로
  // 뜬 토스트를 모두 적어 둔다(줄 서서 하나씩 뜬다)
  const watchToasts = () => p.evaluate(() => { window.__toasts = []; new MutationObserver(() => { const t = document.querySelector('#toasts .toast')?.textContent; if (t && window.__toasts.at(-1) !== t) window.__toasts.push(t); }).observe(document.querySelector('#toasts'), { childList: true, subtree: true }); });
  await watchToasts();
  const toastSeen = (re) => p.waitForFunction((src) => window.__toasts.some((t) => new RegExp(src).test(t)), re.source, { timeout: 15000 });
  await p.evaluate(() => { __game.S.gold = 50000; __game.S.gems = 500; __game.S.goal.i = 0; });
  await p.evaluate(() => __game.Town.openTown('door')); await ready();
  await tap('#town-deco'); await p.waitForSelector('#town-edit');
  await tap('[data-deco-tab="decor"]'); await p.waitForTimeout(200);

  // ② 놓으면서 마을 레벨이 오른다(할 일 6개 끝낸 셈 → 놓은 뒤 hud 가 레벨 업을 보고 마을을 다시 세운다)
  await pick('d_mailbox');
  const e0 = await edit();
  assert.ok(e0.grid && e0.gridShown, '처음 고르면 격자');
  const lv0 = await lv();
  await p.evaluate(() => { __game.S.goal.i = 6; });
  await tap('#tdeco-ok');
  await toastSeen(/^'나무 우체통'을\(를\) 사서 마을에 놓았어요!$/);
  await shot('deco_toast_1_placed');
  await rebuiltPast(e0.rebuilt);
  assert.ok((await lv()) > lv0, `마을 레벨 ${lv0} → ${await lv()}`);
  assert.equal((await edit()).grid, true, '다시 세운 뒤에도 격자가 장면에 붙어 있다');
  await pick('d_birdhouse');
  const e1 = await edit();
  assert.ok(e1.grid && e1.gridShown, '레벨 업 뒤 다음 장식을 고르면 격자가 보인다 ' + JSON.stringify(e1));
  await shot('town_edit_1_levelup_grid');
  await tap('#tdeco-ok'); await p.waitForFunction(() => !window.__T.townEditInfo()?.sel);
  await toastSeen(/^'새집'을\(를\) 사서 마을에 놓았어요!$/);
  assert.deepEqual(await p.evaluate(() => window.__toasts.filter((t) => t.includes('보관함에 들어갔어요'))), [], "'사고 놓기'에는 보관함 문구가 없다");
  step("'사고 놓기' 토스트 = '사서 마을에 놓았어요'(보관함 문구 0)", 2);
  step(`꾸미다가 마을 레벨 업(Lv.${lv0} → ${await lv()})으로 다시 세워져도 격자가 남고, 다음 장식에서 보인다`, 4);

  // ③ 고스트를 고른 채로 다시 세워진다(매초 hud 가 레벨 업을 본다)
  await pick('d_white_fence');
  const before = await edit();
  await p.evaluate(() => { __game.S.goal.i = 20; });
  await rebuiltPast(before.rebuilt);
  await p.waitForFunction(() => window.__T.townEditInfo()?.selInScene, null, { timeout: 10000 });
  const mid = await edit();
  assert.deepEqual([mid.sel, mid.selInScene, mid.grid, mid.gridShown], ['d_white_fence', true, true, true], '고스트 · 격자가 다시 붙는다 ' + JSON.stringify(mid));
  await shot('town_edit_2_ghost_kept');
  const n0 = (await placed()).length;
  assert.equal(await p.$eval('#tdeco-ok', (b) => b.disabled), false, '그대로 놓을 수 있다');
  await tap('#tdeco-ok'); await p.waitForFunction(() => !window.__T.townEditInfo()?.sel);
  assert.equal((await placed()).length, n0 + 1);
  await same('고스트를 놓은 뒤');
  step('고스트를 고른 채 다시 세워져도 고스트 · 격자가 남고 그대로 놓인다(세이브 = 장면)', 4);

  // ④ 놓인 것을 옮기는 중에 다시 세워진다 → 그 물체를 계속 쥐고, 돌린 방향 · 자리가 저장된다
  const d = (await p.evaluate(async () => (await import('./js/ui/town.js')).townState().decos))[0];
  await p.mouse.click(d.x, d.y);
  await p.waitForFunction(() => window.__T.townEditInfo()?.sel === 'd_mailbox', null, { timeout: 5000 });
  await tap('#tdeco-rot');
  const b4 = await edit();
  await p.evaluate(() => { __game.S.goal.i = 40; });
  await rebuiltPast(b4.rebuilt);
  const m4 = await edit();
  assert.deepEqual([m4.sel, m4.selInScene, m4.grid], ['d_mailbox', true, true], '옮기던 것을 계속 쥔다 ' + JSON.stringify(m4));
  await tap('#tdeco-ok'); await p.waitForFunction(() => !window.__T.townEditInfo()?.sel);
  assert.ok(Math.abs((await placed())[0].rot - Math.PI / 4) < 1e-3, '돌린 방향 저장');
  const keep = await same('옮긴 뒤');
  step('놓인 것을 옮기는 중 다시 세워져도 그 물체를 쥐고 → 돌린 방향 저장 · 세이브 = 장면', 3);

  // ① 완료 → ◀ → 문으로 다시 → 새로 읽기
  await tap('#tdeco-done'); await p.waitForFunction(() => !document.querySelector('#town-edit')); await ready();
  await same('완료 뒤');
  await tap('#town-back');
  await p.waitForFunction(() => !document.querySelector('#town'), null, { timeout: 5000 });
  await p.evaluate(() => __game.Town.openTown('door')); await ready(); await p.waitForTimeout(1500);
  assert.deepEqual(await same('◀ 뒤 문으로 다시'), keep);
  await shot('town_edit_3_reentry');
  await p.reload(); await p.waitForSelector('#title:not([hidden])', { timeout: 15000 }); // 새로 읽은 앱이 다 떴다(첫 화면)
  await p.mouse.click(900, 400); await p.waitForFunction(() => !document.querySelector('#title'), null, { timeout: 10000 }); await p.waitForTimeout(800); // 첫 화면을 눌러 들어간다
  while (await p.$('.card-get .btn')) { await p.dispatchEvent('.card-get .btn', 'pointerdown'); await p.waitForTimeout(150); }
  await p.evaluate(async () => { window.__T = await import('./js/ui/town.js'); });
  await watchToasts();
  await p.evaluate(() => __game.Town.openTown('menu')); await ready();
  assert.deepEqual(await same('새로 읽은 뒤'), keep);
  step('완료 → ◀ 가게로 → 문으로 다시 · 새로 읽기: 놓은 장식 3개가 같은 자리 · 방향(세이브 = 장면)', 3);

  // ⑤ 상점에서만 사기(놓지 않음) → 보관함 문구 그대로
  await tap('#town-shop'); await p.waitForSelector('[data-shop-tab="decor"]'); await tap('[data-shop-tab="decor"]'); await p.waitForSelector('[data-buy-gold="d_fence"]');
  const inv0 = await p.evaluate(() => __game.S.deco.inv?.d_fence || 0);
  await tap('[data-buy-gold="d_fence"]');
  await toastSeen(/^'나무 울타리'을\(를\) 샀어요! 보관함에 들어갔어요$/);
  assert.equal(await p.evaluate(() => __game.S.deco.inv?.d_fence || 0), inv0 + 1, '보관함 +1');
  assert.equal((await placed()).length, keep.length, '마을에는 놓이지 않는다');
  await shot('deco_toast_2_shop');
  await p.evaluate(() => __game.UI.closeLive());
  await p.evaluate(() => window.__T.townLook(-3, 0, 0.8)); await p.waitForTimeout(800);
  await shot('deco_toast_3_village');
  step("상점에서만 사기: '보관함에 들어갔어요' · 보관함 +1 · 마을엔 안 놓임", 3);

  assert.deepEqual(errors, [], errors.join('\n'));
  step('페이지 오류 0');
  console.log(`town_edit_e2e: ${checks} checks OK`);
} finally {
  await browser.close();
  server.close();
}
