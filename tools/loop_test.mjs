#!/usr/bin/env node
// 코어 루프 장치 테스트: 바로 굽기 · 예약 굽기 · 갓 구운 덤 · 자동 진열 · 연속 계산 콤보 · 인사 · 큰 주문 · 손님 흐름 조절 · 예전 세이브 호환
//   node tools/loop_test.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const www = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
// 예전 버전 세이브(예약 굽기 · 안내 필드가 없고, 오븐 칸이 하나, 다 구워진 빵이 오븐에 남아 있음)로 시작한다
await ctx.addInitScript(() => {
  if (localStorage.getItem('cheesecat.save.v1')) return;
  localStorage.setItem('cheesecat.save.v1', JSON.stringify({
    v: 1, gold: 77, goal: { i: 8, base: 0 }, cat: { name: '모찌' }, stats: { sold: 30, served: 20, earned: 300, lost: 0, baked: 9, shelved: 9, pets: 3 },
    ing: { flour: 30, milk: 30, egg: 30 }, stations: { pantry: 1, oven: 1, shelf: 1, counter: 1 },
    ovenSlots: [{ breadId: 'cheese_bread', count: 2, remain: 0, total: 6 }], lastSeen: Date.now(),
  }));
});
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const step = (name) => console.log('  ✓', name);
const ev = (fn, arg) => p.evaluate(fn, arg);
// 시뮬레이션을 직접 돌린다 (실제 루프는 멈춤)
const run = (sec) => ev((sec) => { for (let i = 0; i < sec * 30; i++) __game.G.update(1 / 30); }, sec);

try {
  await p.goto(url);
  await p.waitForSelector('#title:not([hidden])'); await p.mouse.click(900, 400);
  await p.waitForFunction(() => !document.querySelector('#hud').hidden);
  await ev(() => { __game.G.world.paused = true; __game.G.world.spawnT = 999; });
  let s = await ev(() => ({ slots: __game.S.ovenSlots.length, q: __game.S.bakeQueue, tips: __game.S.tips, gold: __game.S.gold }));
  assert.equal(s.slots, 2, '오븐 칸이 2개로 늘어난다'); assert.deepEqual(s.q, []); assert.deepEqual(s.tips, {}); assert.equal(s.gold, 77);
  await run(4); // 예전 세이브의 다 구워진 빵은 알아서 진열된다 (오븐이 막히지 않는다)
  await run(1);
  s = await ev(() => ({ stock: __game.S.breads.cheese_bread.stock, slot: __game.S.ovenSlots[0] }));
  assert.equal(s.stock, 2); assert.equal(s.slot, null);
  step('예전 세이브 호환 + 다 구운 빵 자동 진열');

  // 진열대의 빵을 톡 → 바로 굽기. 오븐이 차면 예약, 예약도 차면 거절
  await ev(() => { __game.S.breads.cheese_bread.stock = 0; __game.S.stations.shelf = 5; });
  const flour0 = await ev(() => __game.S.ing.flour);
  for (let i = 0; i < 6; i++) { await p.mouse.click(568, 290); await p.waitForTimeout(30); }
  s = await ev(() => ({ slots: __game.S.ovenSlots.map((o) => o?.breadId), q: __game.S.bakeQueue.length, flour: __game.S.ing.flour, tip: __game.S.tips.quick }));
  assert.deepEqual(s.slots, ['cheese_bread', 'cheese_bread']); assert.equal(s.q, 3, '예약은 3개까지'); assert.equal(s.flour, flour0 - 5 * 2, '거절된 굽기는 재료를 쓰지 않는다'); assert.equal(s.tip, true);
  step('진열대 톡 = 바로 굽기 · 예약 굽기 (최대 3)');

  // 갓 구운 빵을 직접 꺼내면 덤 +1, 예약한 빵이 빈 칸으로 들어간다
  await run(6.1);
  assert.ok(await ev(() => __game.G.ovenHasDone()));
  await p.mouse.click(370, 420); await run(1.5);
  s = await ev(() => ({ stock: __game.S.breads.cheese_bread.stock, slots: __game.S.ovenSlots.filter((o) => o && o.remain > 0).length, q: __game.S.bakeQueue.length }));
  assert.equal(s.stock, 6, '2판 × (2 + 덤 1)'); assert.equal(s.slots, 2, '예약이 오븐으로 들어갔다'); assert.equal(s.q, 1);
  await run(6); await run(4.5); // 이번에는 내버려 둔다: 덤 없이 자동 진열 (3.5초 뒤)
  s = await ev(() => ({ stock: __game.S.breads.cheese_bread.stock, q: __game.S.bakeQueue.length }));
  assert.equal(s.stock, 10, '자동 진열에는 덤이 없다'); assert.equal(s.q, 0);
  step('갓 구운 덤 +1 · 자동 진열 · 예약 차례');

  // 인사: 손님마다 한 번, 인내심이 늘어난다
  await ev(() => { const { S, G } = __game; for (const b of Object.values(S.breads)) b.stock = 0; S.ovenSlots.fill(null); G.spawnCustomer('bunny'); });
  await run(9);
  let c = await ev(() => { const c = __game.G.world.customers[0]; return { x: c.x, y: c.y, state: c.state, patience: c.patience, greeted: !!c.greeted }; });
  assert.equal(c.state, 'browse'); assert.equal(c.greeted, false);
  await p.mouse.click(c.x, c.y - 50); await p.mouse.click(c.x, c.y - 50);
  const c2 = await ev(() => { const c = __game.G.world.customers[0]; return { patience: c.patience, greeted: c.greeted }; });
  assert.equal(c2.greeted, true); assert.ok(c2.patience > c.patience + 1 && c2.patience <= c.patience + 8.01, '인사는 한 번만 인내심을 늘린다');
  step('손님 인사');

  // 콤보: 연달아 직접 계산하면 값이 오르고, 시간이 지나면 끊긴다
  await ev(() => { Math.random = () => 0.99; }); // 팁 · 큰 주문 같은 무작위 요소를 끈다
  await ev(() => { const { S, G } = __game; G.world.customers.length = 0; G.world.queue.length = 0; S.breads.cheese_bread.stock = 20; S.stats.served = 0; for (let i = 0; i < 3; i++) G.spawnCustomer('bear'); G.world.customers.forEach((c) => { c.want = 'cheese_bread'; c.qty = 1; }); });
  const pays = [];
  for (let i = 0; i < 3; i++) {
    for (let t = 0; t < 40 && !(await ev(() => __game.G.world.queue[0]?.ready)); t++) await run(0.5);
    const g0 = await ev(() => __game.S.gold);
    await ev(() => __game.G.checkoutFront());
    pays.push(await ev((g0) => ({ pay: __game.S.gold - g0, n: __game.G.world.combo.n }), g0));
  }
  assert.deepEqual(pays.map((o) => o.n), [1, 2, 3]);
  assert.ok(pays[2].pay > pays[0].pay && pays[1].pay >= pays[0].pay, `콤보가 쌓이면 값이 오른다 (${pays.map((o) => o.pay)})`);
  await run(7);
  assert.equal(await ev(() => __game.G.world.combo.n), 0, '콤보는 6초 뒤 끊긴다');
  step('연속 계산 콤보');

  // 큰 주문: 빵이 다 모여야 집어 가고 값을 더 낸다
  await ev(() => { const { S, G } = __game; G.world.customers.length = 0; G.world.queue.length = 0; S.breads.cheese_bread.stock = 2; G.spawnCustomer('bunny'); const c = G.world.customers[0]; c.want = 'cheese_bread'; c.qty = 3; c.big = true; c.patience = 30; });
  await run(9);
  assert.equal(await ev(() => __game.G.world.customers[0].has), 0, '2개로는 큰 주문(3개)을 못 채운다');
  await ev(() => { __game.S.breads.cheese_bread.stock = 3; });
  await run(8);
  const g0 = await ev(() => __game.S.gold);
  await run(7); // 콤보가 끊긴 뒤 계산
  await ev(() => __game.G.checkoutFront());
  const paid = await ev((g0) => __game.S.gold - g0, g0);
  const base = await ev(async () => { const R = await import('./js/core/rules.js'); const { BREAD_BY_ID } = await import('./js/data/breads.js'); return R.priceOf(__game.S, BREAD_BY_ID.cheese_bread) * 3; });
  assert.ok(paid >= Math.round(base * 1.3), `큰 주문은 값 1.3배 (${paid} / ${base})`);
  step('큰 주문');

  // 손님 흐름 조절 공식
  const f = await ev(async () => { const R = await import('./js/core/rules.js'); return {
    empty: R.flowFactor({ starved: 0, queue: 0, inShop: 0 }), calm: R.flowFactor({ starved: 0, queue: 1, inShop: 2 }), jam: R.flowFactor({ starved: 3, queue: 4, inShop: 8 }),
    noon: R.rushFactor(12.3), morning: R.rushFactor(8), night: R.rushFactor(1), slots: [1, 3, 6].map(R.ovenSlots) }; });
  assert.ok(f.empty < f.calm && f.calm < 1 && f.jam > 2, '한가하면 빨리, 밀리면 천천히');
  assert.ok(f.noon < f.morning && f.morning < f.night && f.noon >= 0.79 && f.night <= 1.16, '시간대 변화는 완만하다');
  assert.deepEqual(f.slots, [2, 3, 4]);
  step('손님 흐름 조절 · 시간대 · 오븐 칸 수');

  assert.deepEqual(errors, [], '콘솔 오류 없음');
  console.log('loop test passed');
} catch (e) {
  console.error(e.message || e); if (errors.length) console.error(errors);
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
