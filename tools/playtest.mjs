#!/usr/bin/env node
// 플레이 검증 봇: 처음 보는 사람처럼 "안내가 가리키는 곳"과 "눈에 보이는 것"만 따라 눌러 보며
// 핵심 루프(재료 → 굽기 → 진열 → 손님 → 판매 → 성장 → 교감)가 설명 없이 도는지, 어디서 막히거나 늘어지는지 잰다.
//   node tools/playtest.mjs [초=180] [스크린샷 폴더]
// 출력: 목표별 달성 시각, 첫 판매까지 걸린 시간, 가장 길게 "할 게 없던" 구간, 손님을 놓친 수.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const SEC = Number(process.argv[2] || 180), OUT = process.argv[3];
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
const tap = (sel) => p.dispatchEvent(sel, 'pointerdown', {}, { timeout: 2500 }).catch(() => {}); // 창이 그새 닫혔으면 넘어간다
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const shot = async (name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png') }); };

await p.goto(`http://localhost:${server.address().port}/`);
await p.waitForSelector('#title:not([hidden])'); await p.mouse.click(900, 400);
await p.fill('#name-input', '모찌'); await tap('#name-ok');
await p.waitForFunction(() => !document.querySelector('#hud').hidden);
const t0 = Date.now(), now = () => (Date.now() - t0) / 1000;
const log = [], marks = {};
let lastGoal = 0, lastAct = 0, maxIdle = 0, idleAt = 0, shots = 0, firstSale = null, firstPet = null, firstLv2 = null;
await shot('00_start');

// 화면에서 지금 할 수 있는 일 하나를 고른다 (사람이 눈으로 보고 누를 만한 것만)
const pick = () => p.evaluate(() => {
  const { S, G, Meta } = __game, w = G.world, R = null;
  if (document.querySelector('#layer-modal').children.length) return { sel: '#layer-modal .btn:not(.ghost), #layer-modal .mini', why: 'modal' };
  if (document.querySelector('.cat-room')) return { cat: true, hearts: S.cat.petEnergy, why: 'pet' };
  if (document.querySelector('.popover .btn:not([disabled])')) return { sel: '.popover .btn:not([disabled])', why: 'popover-btn' };
  if (document.querySelector('.popover .bake-item')) return { bake: true, why: 'bake-menu' };
  if (document.querySelector('.panel .btn[data-hire]:not([disabled])')) return { sel: '.panel .btn[data-hire]:not([disabled])', why: 'hire' };
  if (document.querySelector('.panel-wrap, .popover')) return { close: true, why: 'close' };
  if (Meta.goalState().done) return { sel: '#goal', why: 'claim-goal' };
  if (w.hint?.tx) return { x: w.hint.tx, y: w.hint.ty, why: 'hint:' + w.hint.text };
  const front = w.queue[0];
  if (front?.ready && !S.staff.calico) return { x: front.x, y: front.y - 60, why: 'checkout' };
  if (w.cat.gift > 0) return { x: w.cat.x, y: w.cat.y - 60, why: 'gift' };
  if (G.ovenHasDone() && !S.staff.choco) return { x: 370, y: 420, why: 'collect' };
  if (S.cat.petEnergy >= 6 && w.cat.state !== 'nap') return { x: w.cat.x, y: w.cat.y - 60, why: 'go-pet' };
  return { ask: true };
});

while (now() < SEC) {
  let a = await pick();
  if (a.ask) {
    // 보이는 신호로 판단: 떠오른 업그레이드 배지/가격표 → 빈 진열대면 굽기 → 재료 모으기
    a = await p.evaluate(async () => {
      const { S, G } = __game;
      const R = await import('./js/core/rules.js'), { BREADS, INGREDIENTS } = await import('./js/data/breads.js');
      const L = await import('./js/game/layout.js'), { STAFF } = await import('./js/data/staff.js');
      // 목표가 "무언가를 사는 것"이면 그 돈을 먼저 모은다 (목표를 따라가는 플레이어)
      const { currentGoal } = await import('./js/data/goals.js'); const goal = currentGoal(S);
      const nextB = BREADS.find((b) => !S.breads[b.id].unlocked);
      const saving = { crois: 100, melon: 500, bagu: 2000, milk: 300, calico: 800, choco: 1500, expand: 3000, tower: 500 }[goal.id] || 0;
      for (const st of Object.keys(L.BADGE)) if (S.gold >= R.upgradeCost(S, st) + (goal.at === st ? 0 : saving) && S.stations[st] < R.stationCap(S)) return { x: L.BADGE[st].x, y: L.BADGE[st].y, why: 'upgrade:' + st };
      const next = BREADS.find((b) => !S.breads[b.id].unlocked);
      if (next && S.gold >= next.unlock) { const sp = L.slotPos(BREADS.indexOf(next)); return { x: sp.x, y: sp.y - 30, why: 'unlock:' + next.id }; }
      if (STAFF.some((s) => !S.staff[s.id] && S.gold >= s.cost)) return { x: L.ST.board.x, y: L.ST.board.y, why: 'board' };
      if (!S.staff.choco && S.ovenSlots.some((s) => !s)) {
        const un = R.unlockedBreads(S).filter((b) => S.breads[b.id].stock + S.ovenSlots.reduce((n, s) => n + (s && s.breadId === b.id ? s.count : 0), 0) < 4);
        const can = un.find((b) => !G.bakeBlock(b));
        if (can) return { x: 370, y: 420, why: 'open-bake', want: can.id };
        const lackOf = un[0] && R.lacking(S, un[0])[0];
        if (lackOf) { const i = INGREDIENTS.findIndex((g) => g.id === lackOf), bp = L.binPos(i); return { x: bp.x - 20, y: bp.y - 28, why: 'gather:' + lackOf }; }
      }
      return { idle: true };
    });
  }
  const t = now();
  if (a.idle) { await p.waitForTimeout(250); continue; }
  if (t - lastAct > maxIdle) { maxIdle = t - lastAct; idleAt = lastAct; }
  lastAct = t;
  if (a.sel) await tap(a.sel);
  else if (a.close) await p.evaluate(() => __game.UI.closeLive());
  else if (a.bake) {
    const id = await p.evaluate(async () => { const { S, G } = __game; const R = await import('./js/core/rules.js'); const b = R.unlockedBreads(S).filter((x) => !G.bakeBlock(x)).sort((x, y) => S.breads[x.id].stock - S.breads[y.id].stock)[0] || R.unlockedBreads(S)[0]; return b.id; });
    await tap(`[data-bread=${id}]`);
  } else if (a.cat) {
    if (a.hearts > 0) { // 쓰다듬기: 고양이 머리 위에서 문지른다
      const box = await p.locator('.cat-stage').boundingBox();
      await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.36); await p.mouse.down();
      for (let i = 0; i < 6; i++) { await p.mouse.move(box.x + box.width * (0.42 + 0.03 * i), box.y + box.height * 0.36); await p.waitForTimeout(90); }
      await p.mouse.up();
      if (!firstPet) { firstPet = now(); await p.waitForTimeout(300); await shot('pet'); }
    } else await p.evaluate(() => __game.UI.closeLive());
  } else await p.mouse.click(a.x, a.y);
  await p.waitForTimeout(a.why?.startsWith('gather') || a.why?.startsWith('hint') ? 260 : 420); // 사람 손 속도
  const st = await p.evaluate(() => ({ g: __game.S.goal.i, served: __game.S.stats.served, lv: __game.S.cat.level }));
  if (st.g !== lastGoal) { log.push(`${now().toFixed(0).padStart(4)}s  목표 ${st.g} 완료`); lastGoal = st.g; await shot(`goal_${String(st.g).padStart(2, '0')}`); }
  if (!firstSale && st.served > 0) { firstSale = now(); await shot('first_sale'); }
  if (!firstLv2 && st.lv >= 2) firstLv2 = now();
  for (const m of [15, 30, 45, 60, 90, 120, 180, 240, 300]) if (!marks[m] && now() >= m) { marks[m] = 1; await shot(`t${String(m).padStart(3, '0')}`); }
}
const S = await p.evaluate(() => JSON.parse(JSON.stringify(__game.S)));
console.log(log.join('\n'));
console.log(`첫 판매 ${firstSale?.toFixed(0)}초 · 첫 쓰다듬기 ${firstPet?.toFixed(0)}초 · 호감도 Lv.2 ${firstLv2?.toFixed(0)}초`);
console.log(`가장 길게 할 일이 없던 구간 ${maxIdle.toFixed(1)}초 (${idleAt.toFixed(0)}초 시점)`);
console.log(`${SEC}초 결과: 골드 ${Math.floor(S.gold)} · 번 골드 ${Math.floor(S.stats.earned)} · 손님 ${S.stats.served} · 놓친 손님 ${S.stats.lost} · 구운 횟수 ${S.stats.baked} · 쓰다듬기 ${S.stats.pets} · 호감도 Lv.${S.cat.level}`);
console.log(`설비 ${JSON.stringify(S.stations)} · 빵 ${Object.keys(S.breads).filter((k) => S.breads[k].unlocked).length}종 · 직원 ${Object.keys(S.staff).filter((k) => S.staff[k]).join(',') || '없음'}`);
if (errors.length) { console.log('오류:', errors); process.exitCode = 1; }
await browser.close();
server.close();
