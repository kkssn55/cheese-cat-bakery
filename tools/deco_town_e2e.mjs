#!/usr/bin/env node
// 마을 화면 + 꾸미기 편집기 e2e(헤드리스 브라우저, 진짜 마을 3D): 🛠 꾸미기 → 보관함 장식을 내 땅에 놓기 → 완료 → 마을이 다시 세운 장식(userData.decoUid)
// → 다시 열어 놓인 장식 톡 → 옮기기 → 완료 → 마을을 꾸미기 중에 닫으면 편집은 버린다 · 상점 '마을 꾸미기' 탭 · 아름다움 수익 보너스.
//   node tools/deco_town_e2e.mjs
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
const S = () => p.evaluate(() => JSON.parse(JSON.stringify(__game.S)));
const step = (s) => console.log('  ✓', s);
const townWait = () => p.waitForFunction(() => { const t = __game.Town.townState(); return t && !t.loading && t.frames > 5 && t.mode === 'webgl'; }, null, { timeout: 240000 });
/** 완료 뒤 마을이 다시 세워질 때까지(#town.loading 이 붙었다 떨어진다) */
const rebuilt = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !document.querySelector('#town.loading'), null, { timeout: 240000 }); await townWait(); };
const st = () => p.evaluate(() => import('./js/ui/deco_edit.js').then((m) => m.decoEditState()));
/** 내 땅에서 놓을 수 있는 자리 하나(화면 안 · 서랍 위) → 땅 · 화면 좌표 */
const freeSpot = (id, skip = []) => p.evaluate(async ([id, skip]) => {
  const ED = await import('./js/ui/deco_edit.js'), C = await import('./js/core/deco.js'), T = await import('./js/data/town.js');
  const c = ED.decoEditing(), cam = __game.Town.townState().cam;
  for (let x = -16; x <= 30; x += 0.5) for (let z = -17; z <= 20; z += 0.5) {
    if (skip.some(([a, b]) => Math.hypot(a - x, b - z) < 3)) continue;
    if (C.placeProblem(c.land, c.E.draft.placed, id, x, z)) continue;
    const s = T.project(x, 0, z, cam, 1280, 720);
    if (s.x > 120 && s.x < 1160 && s.y > 140 && s.y < 440) return { x, z, sx: s.x, sy: s.y };
  }
  return null;
}, [id, skip]);
const screenOf = (x, z) => p.evaluate(async ([x, z]) => { const T = await import('./js/data/town.js'); return T.project(x, 0, z, __game.Town.townState().cam, 1280, 720); }, [x, z]);
try {
  await newGame(p, url);
  await p.evaluate(() => { Object.assign(__game.S, { gold: 1e6, gems: 1e4, shopLv: 3 }); __game.S.goal.i = 99; __game.S.deco = { inv: { d_tulip_bed: 1, d_cat_calico: 1 }, placed: [], sets: {} }; });
  const base = await p.evaluate(() => import('./js/core/idle.js').then((m) => m.decorBonus(__game.S)));

  await p.evaluate(() => __game.Town.openTown('menu'));
  await townWait();
  assert.ok(await p.$('#town-deco'), '꾸미기 버튼');
  await tap('#town-deco');
  await p.waitForSelector('#deco-drawer [data-inv="d_tulip_bed"]');
  assert.ok(await p.$eval('#town', (el) => el.classList.contains('deco-editing')));
  assert.equal(await p.$eval('#town-deco', (el) => getComputedStyle(el).display), 'none', '편집 중에는 꾸미기 버튼을 감춘다');
  step('마을 → 🛠 꾸미기: 서랍(보관함) · 마을 이름표 · 카드 감춤');

  await tap('#deco-drawer [data-inv="d_tulip_bed"]');
  const a = await freeSpot('d_tulip_bed');
  assert.ok(a, '내 땅에 빈자리');
  await p.mouse.click(a.sx, a.sy); await p.waitForTimeout(80);
  let s = await st();
  assert.equal(s.sel.bad, null, `초록 (${s.sel.x},${s.sel.z}) ${s.sel.bad}`);
  assert.ok(Math.hypot(s.sel.x - a.x, s.sel.z - a.z) <= 0.75, '톡한 자리로');
  await tap('#deco-ok');
  assert.equal((await st()).placed, 1);
  // 길 위 · 남의 땅은 빨강
  await tap('#deco-drawer [data-inv="d_cat_calico"]');
  if (process.env.DECO_SHOT) { await p.waitForTimeout(300); const g = await st(); const q = await screenOf(g.sel.x, g.sel.z); await p.mouse.click(q.x + 1, q.y); await p.waitForTimeout(400); await p.screenshot({ path: process.env.DECO_SHOT }); }
  const road = await screenOf(-10, 3);
  await p.mouse.click(road.x, road.y); await p.waitForTimeout(80);
  assert.match((await st()).sel.bad || '', /길|내 땅|겹/, '큰길 위는 빨강');
  const b = await freeSpot('d_cat_calico', [[a.x, a.z]]);
  await p.mouse.click(b.sx, b.sy); await p.waitForTimeout(80);
  assert.equal((await st()).sel.bad, null);
  await tap('#deco-ok');
  await tap('#deco-done');
  await p.waitForFunction(() => !document.querySelector('#deco-drawer'));
  await rebuilt();
  let sv = await S();
  assert.equal(sv.deco.placed.length, 2);
  assert.ok(sv.deco.placed.every((q) => q.uid > 0));
  step(`놓기 2개(${a.x},${a.z} · ${b.x},${b.z}) · 큰길은 빨강 → 완료 → 세이브 · 마을 다시 세움`);

  // 다시 열면 마을이 세운 장식을 uid 로 찾아 고른다
  await tap('#town-deco');
  await p.waitForSelector('#deco-drawer');
  const hasObj = await p.evaluate(async (uids) => {
    const ED = await import('./js/ui/deco_edit.js'); const c = ED.decoEditing();
    return uids.map((u) => !!c.objs.get(u) && c.objs.get(u).parent != null);
  }, sv.deco.placed.map((q) => q.uid));
  assert.deepEqual(hasObj, [true, true], '마을 장면의 장식 물체(userData.decoUid)를 편집기가 받는다');
  const t1 = sv.deco.placed[0], ts = await screenOf(t1.x, t1.z);
  await p.mouse.click(ts.x, ts.y); await p.waitForTimeout(80);
  s = await st();
  assert.equal(s.sel?.uid, t1.uid, '놓인 장식 톡 → 고르기');
  const c2 = await freeSpot(t1.id, [[a.x, a.z], [b.x, b.z]]);
  await p.mouse.click(c2.sx, c2.sy); await p.waitForTimeout(80);
  await tap('#deco-rot');
  await tap('#deco-ok');
  await tap('#deco-done');
  await p.waitForFunction(() => !document.querySelector('#deco-drawer'));
  await rebuilt();
  sv = await S();
  const moved = sv.deco.placed.find((q) => q.uid === t1.uid);
  assert.ok(Math.hypot(moved.x - c2.x, moved.z - c2.z) <= 0.75 && moved.rot === Math.PI / 4, '옮기고 돌린 자리 저장');
  step('다시 꾸미기: 마을 물체를 uid 로 고르기 → 옮기기 · 돌리기 → 완료');

  // 꾸미기 중에 마을을 닫으면 편집은 버린다
  await tap('#town-deco');
  await p.waitForSelector('#deco-clear');
  await tap('#deco-clear'); await p.waitForSelector('.modal .btn:not(.ghost)'); await tap('.modal .btn:not(.ghost)');
  await p.waitForFunction(() => import('./js/ui/deco_edit.js').then((m) => m.decoEditState()?.placed === 0));
  await tap('#town-back');
  await p.waitForFunction(() => !__game.Town.townState() && !document.querySelector('#town'), null, { timeout: 5000 });
  assert.equal(await p.evaluate(() => import('./js/ui/deco_edit.js').then((m) => !!m.decoEditing())), false);
  assert.equal((await S()).deco.placed.length, 2, '닫으면 편집은 버리고 세이브 그대로');
  step('꾸미기 중 마을 닫기 → 편집 버림 · 세이브 그대로');

  // 상점 '마을 꾸미기' 탭 · 수익 보너스
  await p.evaluate(() => import('./js/ui/meta_ui.js').then((m) => m.openShop('deco')));
  await p.waitForSelector('.panel .deco-shop .deco-grid [data-deco]');
  assert.ok((await p.$$('.panel .deco-shop .deco-grid > [data-deco]')).length >= 51);
  assert.ok(await p.$('.deco-bonus'), '수익 보너스 표시(연결 뒤)');
  const star = await p.evaluate(() => import('./js/core/deco.js').then((m) => m.townBeauty(__game.S)));
  assert.ok((await p.textContent('.deco-bonus')).includes(`+${(Math.min(0.15, star * 0.0005) * 100).toFixed(1)}%`), '★ 와 수익 % 가 맞는다');
  const after = await p.evaluate(() => import('./js/core/idle.js').then((m) => m.decorBonus(__game.S)));
  const beauty = await p.evaluate(() => import('./js/core/deco.js').then((m) => m.beautyBonus(__game.S)));
  assert.ok(beauty > 0 && Math.abs(after - base - beauty) < 1e-9, `수익 배율 +${(beauty * 100).toFixed(2)}%`);
  step(`상점 '마을 꾸미기' 탭(51종) · 아름다움 수익 +${(beauty * 100).toFixed(2)}% 가 가게 수익에 더해진다`);

  assert.deepEqual(errors, [], '콘솔 오류 없음');
  console.log('마을 화면 꾸미기 e2e 통과');
} catch (e) {
  console.error('실패:', e.message);
  console.error(errors.join('\n'));
  await p.screenshot({ path: '/tmp/deco_town_fail.png' }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
