#!/usr/bin/env node
// 플레이 검증 봇 (반자동 경영): 처음 보는 사람처럼 '할 일' · 안내 · 눈에 보이는 것만 눌러 보며
// 수익 지켜보기 → 꾸미기 → 관리(먼지 · 업그레이드) → 교감 → 오븐 러시 → 성장 루프가 설명 없이 도는지 잰다.
//   node tools/playtest.mjs [초=180] [배속=4] [스크린샷 폴더]
// 배속: 게임 시간을 실제보다 빠르게 돌린다 (방치 경영이라 1배속이면 3분에 할 수 있는 게 적다).
// 출력: 목표별 달성 시각(게임 시간), 첫 꾸미기 · 첫 쓰다듬기, 가장 길게 '할 게 없던' 구간, 수익 변화.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const SEC = Number(process.argv[2] || 180), SPEED = Number(process.argv[3] || 4), OUT = process.argv[4];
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
const game = () => p.evaluate(() => __game.G.world.time);
const marks = {}, rates = [];
let lastAct = 0, maxIdle = 0, idleAt = 0, shots = 0, goalLog = [];
await shot('00_start');

// 지금 눈에 보이는 할 일 하나 (사람이 누를 만한 것만)
const pick = () => p.evaluate(() => {
  const { S, G, Meta } = __game, w = G.world, c = w.cat;
  if (document.querySelector('.card-get .btn')) return { sel: '.card-get .btn', why: '포토카드' };
  if (Meta.goalState().done) return { sel: '#goal', why: '목표 보상' };
  if (w.dust.length) return { x: w.dust[0].x, y: w.dust[0].y - 6, why: '먼지' };
  if (c.state !== 'nap' && (c.gift > 0)) return { x: c.x, y: c.y - 120, why: '선물' };
  if (w.hint) return { hint: true, why: '안내: ' + w.hint.text };
  return null;
});
const t0 = Date.now(), now = () => (Date.now() - t0) / 1000;
while (now() < SEC) {
  await p.evaluate((n) => { for (let i = 0; i < n; i++) __game.G.update(0.05); }, Math.round((SPEED - 1) * 10)); // 0.5초마다 (배속-1)×0.5초 더
  const gt = await game();
  const a = await pick();
  let acted = false;
  if (a?.sel) { await tap(a.sel); acted = true; }
  else if (a?.x) { await p.mouse.click(a.x, a.y); acted = true; }
  else {
    // 안내가 없으면: 살 수 있는 것 중 가장 싼 것 (꾸미기 · 관리 업그레이드 · 메뉴 · 직원 · 캣타워), 하트가 있으면 쓰다듬기, 행동력이 넉넉하면 오븐 러시
    acted = await p.evaluate(async () => {
      const { S, G, UI } = __game, w = G.world, I = await import('./js/core/idle.js'), { DECOR } = await import('./js/data/decor.js'), { BREADS } = await import('./js/data/breads.js'), { STAFF } = await import('./js/data/staff.js');
      if (S.cat.petEnergy >= 3) { for (let i = 0; i < 3; i++) G.petCat(); return 'pet'; }
      // '할 일'이 가리키는 것을 먼저 산다 (사람은 목표를 따라간다)
      const goal = __game.Meta.goalState().def.id;
      const want = { decor1: () => ['plant1', 40, () => G.buyDecor('plant1'), 'decor'], upgrade: () => ['counter', I.upgradeCost(S, 'counter'), () => G.upgradeStation('counter'), 'upgrade'],
        crois: () => ['croissant', 60, () => G.unlockBread('croissant'), 'menu'], melon: () => ['melon', 300, () => G.unlockBread('melon_pan'), 'menu'],
        milk: () => ['milk', 150, () => G.hireStaff('milk'), 'staff'], calico: () => ['calico', 400, () => G.hireStaff('calico'), 'staff'], tower: () => ['tower', 250, () => G.buyTower(), 'tower'] }[goal]?.();
      if (want) { if (S.gold >= want[1]) { want[2](); return want[3]; } return false; }
      const opts = [
        ...DECOR.filter((d) => !d.gems && !S.decor[d.id] && !G.decorLocked(d)).map((d) => [d.cost * 0.8, () => G.buyDecor(d.id), 'decor']), // 꾸미기를 조금 더 좋아한다
        ...['pantry', 'oven', 'shelf', 'counter'].filter((st) => S.stations[st] < 6 + 3 * (S.shopLv - 1)).map((st) => [I.upgradeCost(S, st), () => G.upgradeStation(st), 'upgrade']),
        ...BREADS.filter((b) => !S.breads[b.id].unlocked).slice(0, 1).map((b) => [b.unlock, () => G.unlockBread(b.id), 'menu']),
        ...STAFF.filter((s) => !S.staff[s.id]).map((s) => [s.cost, () => G.hireStaff(s.id), 'staff']),
        ...(!S.tower ? [[250, () => G.buyTower(), 'tower']] : []),
      ].sort((x, y) => x[0] - y[0]);
      if (opts[0] && opts[0][0] <= S.gold * 0.8) { opts[0][1](); return opts[0][2]; }
      return false;
    });
  }
  if (!acted) { const tip = await p.evaluate(() => __game.G.world.hint && __game.G.world.hint.text); if (tip?.includes('오븐')) { await p.mouse.click(370, 420); await tap('#rush-start'); await p.waitForTimeout(400); await p.evaluate(() => import('./js/ui/ovenrush.js').then((m) => m.debugRush(90))); await tap('#rush-done'); acted = 'rush'; } }
  if (acted) { maxIdle = Math.max(maxIdle, gt - idleAt); idleAt = gt; if (typeof acted === 'string') marks[acted] ??= gt; }
  const st = await p.evaluate(() => ({ i: __game.S.goal.i, r: __game.G.world && 0 }));
  if (st.i > goalLog.length) goalLog.push(gt);
  if (Math.floor(gt / 60) > rates.length) rates.push((await p.evaluate(() => import('./js/core/idle.js').then((m) => m.coinsPerTick(__game.S, { live: false })))).toFixed(1));
  if (OUT && Math.floor(now() / 30) > shots) { shots++; await shot(String(shots).padStart(2, '0')); }
  await p.waitForTimeout(500);
}
const S = await p.evaluate(() => JSON.parse(JSON.stringify(__game.S)));
const m = (t) => (t === undefined ? '-' : `${Math.round(t)}초`);
console.log(`게임 시간 ${Math.round(await game())}초 (배속 ${SPEED}) · 목표 ${S.goal.i}개 완료`);
console.log('목표 달성 시각:', goalLog.map((t, i) => `#${i + 1} ${Math.round(t)}초`).join(' · '));
console.log(`첫 꾸미기 ${m(marks.decor)} · 첫 업그레이드 ${m(marks.upgrade)} · 첫 쓰다듬기 ${m(marks.pet)} · 첫 오븐 러시 ${m(marks.rush)} · 첫 직원 ${m(marks.staff)}`);
console.log(`가장 길게 할 게 없던 구간 ${Math.round(maxIdle)}초 · 손님 ${S.stats.visits}마리 · 먼지 ${S.stats.cleans}번 · 가구 ${Object.keys(S.decor).length}개`);
console.log('분당 틱 수익:', rates.join(' → '));
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : '오류 없음');
await browser.close(); server.close();
