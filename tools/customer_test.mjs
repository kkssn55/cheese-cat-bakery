#!/usr/bin/env node
// 손님 동선 테스트: 여러 손님이 한꺼번에 들어와 고르고, 줄 서고, 계산하고, 나가는 동안
// 서로 겹쳐 서지 않는지 · 줄 순서가 지켜지는지 · 아무도 길에 갇히지 않는지 시뮬레이션으로 확인한다.
//   node tools/customer_test.mjs [스크린샷 폴더]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2];
const www = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const shot = async (name) => { if (OUT) { await p.waitForTimeout(120); await p.screenshot({ path: path.join(OUT, name + '.png') }); } };
const step = (name) => console.log('  ✓', name);

// 브라우저 안에서 sec 초 동안 시뮬레이션을 돌리며 매 프레임 불변식을 잰다.
// opt: { stock: 진열 재고 유지 여부, checkout: 계산해 주는지, spawn: 손님을 계속 들이는지 }
const run = (sec, opt) => p.evaluate(({ sec, opt }) => {
  const { S, G } = __game, w = G.world, dt = 1 / 60, RX = 70, RY = 24;
  const r = { frames: 0, standOverlap: 0, deepOverlap: 0, pairFrames: 0, dupSpot: 0, queueDisorder: 0, outOfFloor: 0, fifoBreak: 0,
    maxCustomers: 0, served: 0, lost: 0, maxLife: 0, maxQueue: 0, jitter: 0 };
  const born = new Map(), joined = w.queue.map((c) => c.id), lastY = new Map();
  const s0 = S.stats.served, l0 = S.stats.lost;
  for (let f = 0; f < sec * 60; f++) {
    for (const b of Object.values(S.breads)) if (b.unlocked) b.stock = opt.stock ? 9 : 0;
    if (opt.spawn && w.customers.length < opt.spawn && f % 20 === 0) G.spawnCustomer();
    w.spawnT = 99; // 스폰은 이 테스트가 직접 한다
    const front = w.queue[0];
    if (opt.checkout && front?.ready) {
      if (joined[0] !== front.id) r.fifoBreak++;
      joined.shift();
      G.checkoutFront();
    }
    G.update(dt);
    r.frames++;
    const cs = w.customers;
    r.maxCustomers = Math.max(r.maxCustomers, cs.length);
    r.maxQueue = Math.max(r.maxQueue, w.queue.length);
    for (const c of cs) {
      if (!born.has(c.id)) born.set(c.id, f);
      r.maxLife = Math.max(r.maxLife, (f - born.get(c.id)) / 60);
      if (c.state === 'queue' && !joined.includes(c.id)) joined.push(c.id);
      if (c.y < 589.9 || c.y > 684.1) r.outOfFloor++;
      // 떨림: 세로 이동 방향이 프레임마다 뒤집히는 횟수
      const ly = lastY.get(c.id);
      if (ly) { const dy = c.y - ly.y; if (Math.abs(dy) > 0.2 && Math.abs(ly.dy) > 0.2 && Math.sign(dy) !== Math.sign(ly.dy)) r.jitter++; lastY.set(c.id, { y: c.y, dy }); }
      else lastY.set(c.id, { y: c.y, dy: 0 });
    }
    const spots = cs.map((c) => c.spot).filter((s) => s != null);
    if (new Set(spots).size !== spots.length) r.dupSpot++;
    for (let i = 1; i < w.queue.length; i++) { // 줄에 도착한 손님끼리는 앞사람이 항상 카운터 쪽
      const a = w.queue[i - 1], b = w.queue[i];
      if (!a.moving && !b.moving && Math.abs(a.y - 672) < 1 && Math.abs(b.y - 672) < 1 && a.x <= b.x) r.queueDisorder++;
    }
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      if (a.x > 1290 || b.x > 1290) continue; // 화면 밖(문밖)은 보지 않는다
      const e = Math.hypot((a.x - b.x) / RX, (a.y - b.y) / RY);
      r.pairFrames++;
      if (!a.moving && !b.moving && e < 0.999) r.standOverlap++;
      if (e < 0.45) r.deepOverlap++;
    }
  }
  r.served = S.stats.served - s0; r.lost = S.stats.lost - l0; r.left = w.customers.length;
  return r;
}, { sec, opt });

try {
  await p.goto(`http://localhost:${server.address().port}/`);
  await p.waitForSelector('#title:not([hidden])'); await p.mouse.click(900, 400);
  await p.fill('#name-input', '모찌'); await p.dispatchEvent('#name-ok', 'pointerdown');
  await p.waitForFunction(() => !document.querySelector('#hud').hidden);
  // 빵 종류를 모두 열어 진열대 6칸 앞에 손님이 고루 서게 한다. 실제 게임 루프는 멈추고 직접 돌린다.
  await p.evaluate(() => { const { S, G } = __game; for (const b of Object.values(S.breads)) b.unlocked = true; S.stats.shelved = 1; G.world.paused = true; });
  await p.addStyleTag({ content: '#toasts, #layer-modal { display: none !important; }' }); // 스크린샷을 가리는 알림은 숨긴다

  // 1) 12명이 몰려와서 사고, 줄 서고, 계산하고 나간다
  let r = await run(90, { stock: true, checkout: true, spawn: 12 });
  console.log('   ', JSON.stringify(r));
  assert.ok(r.maxCustomers >= 10 && r.served >= 40, '손님이 막힘 없이 계속 계산하고 나간다');
  assert.equal(r.standOverlap, 0, '서 있는 손님끼리 겹치지 않는다');
  assert.equal(r.dupSpot, 0, '대기 자리는 손님마다 하나');
  assert.equal(r.queueDisorder, 0, '줄 순서가 뒤바뀌지 않는다');
  assert.equal(r.fifoBreak, 0, '먼저 줄 선 손님이 먼저 계산한다');
  assert.equal(r.outOfFloor, 0, '바닥 범위를 벗어나지 않는다 (설비를 뚫지 않는다)');
  assert.ok(r.maxLife < 45, `길에 갇힌 손님이 없다 (가장 오래 머문 시간 ${r.maxLife.toFixed(1)}s)`);
  assert.ok(r.deepOverlap / r.pairFrames < 0.004, `걷는 중에도 거의 겹치지 않는다 (${(100 * r.deepOverlap / r.pairFrames).toFixed(2)}%)`);
  assert.ok(r.jitter / r.frames < 0.05, `떨림이 없다 (${r.jitter})`);
  step('동시 입장 → 고르기 → 줄서기 → 계산 → 퇴장');

  // 2) 계산을 안 해 주면: 줄은 4명까지, 나머지는 제자리에서 기다린다
  r = await run(25, { stock: true, checkout: false, spawn: 12 });
  console.log('   ', JSON.stringify(r));
  await p.evaluate(() => { const c = __game.G.world.cat; c.x = 400; c.y = 670; c.state = 'idle'; c.t = 999; });
  await shot('queue_full');
  assert.equal(r.maxQueue, 4); assert.equal(r.standOverlap, 0); assert.equal(r.dupSpot, 0); assert.equal(r.queueDisorder, 0);
  const q = await p.evaluate(() => __game.G.world.queue.map((c) => [Math.round(c.x), Math.round(c.y)]));
  assert.deepEqual(q, [[1050, 672], [974, 672], [898, 672], [822, 672]], '줄 자리에 한 명씩');
  step('줄이 꽉 찼을 때 대기');

  // 3) 다시 계산을 시작하면 한 칸씩 전진해서 모두 빠진다
  r = await run(60, { stock: true, checkout: true, spawn: 0 });
  console.log('   ', JSON.stringify(r));
  assert.equal(r.left, 0, '모두 계산하고 나간다'); assert.equal(r.standOverlap, 0); assert.equal(r.queueDisorder, 0); assert.equal(r.fifoBreak, 0);
  step('줄 전진 → 모두 퇴장');

  // 4) 빵이 없으면: 주문 말풍선을 띄운 채 기다리다 빈손으로 나가고, 그 사이로 새 손님이 들어온다
  r = await run(8, { stock: false, checkout: true, spawn: 12 });
  await shot('order_bubbles');
  await run(1.5, { stock: false, checkout: true, spawn: 12 });
  await shot('order_bubbles_2');
  const r2 = await run(50, { stock: false, checkout: true, spawn: 12 });
  console.log('   ', JSON.stringify(r2));
  assert.ok(r2.lost >= 10); assert.equal(r2.standOverlap, 0); assert.equal(r2.dupSpot, 0); assert.equal(r2.outOfFloor, 0);
  assert.ok(r2.maxLife < 45); assert.ok(r2.deepOverlap / r2.pairFrames < 0.004, `(${(100 * r2.deepOverlap / r2.pairFrames).toFixed(2)}%)`);
  step('품절 → 빈손 퇴장과 새 손님 입장이 엇갈림');

  assert.deepEqual(errors, [], '콘솔 오류 없음');
  console.log('customer test passed');
} catch (e) {
  console.error(e.message || e); if (errors.length) console.error(errors);
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
