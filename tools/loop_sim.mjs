#!/usr/bin/env node
// 코어 루프 계측: 사람 속도로 누르는 봇이 진행 단계별로 가게를 운영하게 하고,
// 손님 흐름 · 플레이어 행동/유휴 · 오븐 가동률을 숫자로 뽑는다. 밸런스를 바꿀 때 전후 비교에 쓴다.
//   node tools/loop_sim.mjs [www 폴더=../www] [초=300] [--json]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), JSON_OUT = process.argv.includes('--json');
const www = path.resolve(args[0] || path.join(path.dirname(new URL(import.meta.url).pathname), '../www'));
const SEC = Number(args[1] || 300);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);

// 진행 단계: 실제 플레이에서 그 무렵 갖추고 있을 설비/빵/직원
export const STAGES = [
  { id: '1 시작',        st: { pantry: 1, oven: 1, shelf: 1, counter: 1 }, breads: 1, staff: [], shop: 1 },
  { id: '2 크루아상',    st: { pantry: 1, oven: 2, shelf: 1, counter: 1 }, breads: 2, staff: [], shop: 1 },
  { id: '3 밀크 고용',   st: { pantry: 2, oven: 3, shelf: 2, counter: 2 }, breads: 3, staff: ['milk'], shop: 1 },
  { id: '4 삼색이 고용', st: { pantry: 3, oven: 4, shelf: 3, counter: 3 }, breads: 4, staff: ['milk', 'calico'], shop: 2 },
  { id: '5 직원 셋',     st: { pantry: 5, oven: 6, shelf: 5, counter: 5 }, breads: 6, staff: ['milk', 'calico', 'choco'], shop: 3 },
];

const simulate = ({ stage, sec, seed }) => (async () => {
  const { S, G } = __game, w = G.world;
  const R = await import('./js/core/rules.js'), { BREADS, INGREDIENTS } = await import('./js/data/breads.js');
  // 재현 가능한 난수
  let s = seed >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // 단계 세팅
  Object.assign(S.stations, stage.st); S.shopLv = stage.shop; S.gold = 0; S.goal.i = 30; S.dayT = 90;
  BREADS.forEach((b, i) => { S.breads[b.id].unlocked = i < stage.breads; S.breads[b.id].stock = 0; });
  for (const k of ['milk', 'calico', 'choco']) S.staff[k] = stage.staff.includes(k);
  for (const k in S.ing) S.ing[k] = 4;
  S.ovenSlots.length = 0; S.stats.shelved = 1; S.cat.petEnergy = 0;
  if (S.bakeQueue) S.bakeQueue.length = 0;
  G.initWorld(); w.paused = true; w.spawnT = 1;
  const NEW = !!G.sim; // 재설계 이후 빌드: 봇이 새 조작(예약 굽기 · 바로 굽기)을 쓴다

  const dt = 1 / 30, m = {
    served: 0, lost: 0, spawned: 0, waitSum: 0, waitMax: 0, qSum: 0, qMax: 0, inShop: 0, noStockWait: 0,
    act: { checkout: 0, collect: 0, bake: 0, menu: 0, pantry: 0, greet: 0 }, idleTicks: 0, ticks: 0, idleRun: 0, idleRunMax: 0, decisions: 0,
    choices: 0, stare: 0, ovenBusy: 0, ovenDone: 0, ovenEmpty: 0, slotTime: 0, stockoutTime: 0, gold: 0, frames: 0, starved: 0,
  };
  const born = new Map(); let seen = new Set();
  const s0 = { served: S.stats.served, lost: S.stats.lost, earned: S.stats.earned };
  const pending = (id) => S.ovenSlots.reduce((n, o) => n + (o && o.breadId === id ? o.count : 0), 0) + (S.bakeQueue || []).reduce((n, o) => n + (o.breadId === id ? o.count : 0), 0);
  const demand = (id) => w.customers.filter((c) => !c.has && c.state !== 'leave' && c.want === id).reduce((n, c) => n + c.qty, 0);

  // 봇: 화면에 보이는 것만 보고 한 번에 한 가지를 누른다. 반환값 = 그 행동에 걸리는 시간(초)
  let menuOpen = false;
  // 지금 누를 수 있는 일의 가짓수 (2가지 이상이면 '무엇부터 할지' 고르는 순간)
  const greetable = () => w.customers.filter((c) => !c.greeted && c.state !== 'leave' && c.x < 1240).sort((a, b) => a.patience - b.patience);
  function options() {
    const un = R.unlockedBreads(S), room = NEW ? G.sim.canQueue() : S.ovenSlots.some((o) => !o);
    const bakeable = un.filter((b) => demand(b.id) - S.breads[b.id].stock - pending(b.id) > 0 || (S.breads[b.id].stock + pending(b.id) < 4 && !S.staff.choco));
    return [
      w.queue[0]?.ready && (!S.staff.calico || NEW),
      G.ovenHasDone() && (NEW || !S.staff.choco),
      (!S.staff.choco || NEW) && room && bakeable.some((b) => !R.lacking(S, b).length),
      (!S.staff.choco || NEW) && room && bakeable.some((b) => R.lacking(S, b).length),
      bakeable.filter((b) => !R.lacking(S, b).length).length > 1,
      NEW && greetable().length > 0, NEW && greetable().length > 1,
    ].filter(Boolean).length;
  }
  function act() {
    const front = w.queue[0];
    if (front?.ready) { // 계산: 삼색이가 있어도 직접 눌러 주면 더 빠르다
      if (!S.staff.calico || NEW) { G.checkoutFront(); m.act.checkout++; return 0.42; }
    }
    if (G.ovenHasDone() && (NEW || !S.staff.choco)) { G.collectOven(); m.act.collect++; return 0.42; } // 재설계 후: 초코가 있어도 갓 구운 빵은 직접 꺼낸다(덤)
    if (!S.staff.choco || NEW) {
      // 무엇을 구울까: 기다리는 손님이 원하는 빵 → 재고가 적은 빵
      const un = R.unlockedBreads(S);
      const canQueue = NEW ? G.sim.canQueue() : S.ovenSlots.some((o) => !o);
      const want = un.map((b) => ({ b, need: demand(b.id) - S.breads[b.id].stock - pending(b.id), have: S.breads[b.id].stock + pending(b.id) }))
        .filter((o) => o.need > 0 || (o.have < 4 && !S.staff.choco)).sort((p, q) => q.need - p.need || p.have - q.have);
      if (canQueue && want.length) {
        const ok = want.find((o) => !R.lacking(S, o.b).length && (NEW ? G.sim.canBake(o.b) : !G.bakeBlock(o.b)));
        if (ok) {
          if (want.filter((o) => !R.lacking(S, o.b).length).length > 1) m.decisions++;
          if (!NEW && !menuOpen) { menuOpen = true; m.act.menu++; return 0.42; } // 오븐을 눌러 메뉴 열기
          menuOpen = false;
          (NEW ? G.sim.bake(ok.b.id) : G.startBake(ok.b.id)); m.act.bake++;
          return 0.42;
        }
        const lack = R.lacking(S, want[0].b)[0];
        if (lack) { G.tapPantry(lack); m.act.pantry++; return 0.26; }
      }
    }
    if (NEW) { // 인사: 인내심이 가장 적게 남은 손님부터
      const c = greetable()[0];
      if (c) { G.sim.greet(c); m.act.greet++; return 0.36; }
    }
    return 0;
  }

  let cool = 0;
  for (let f = 0; f < sec / dt; f++) {
    cool -= dt;
    if (cool <= 0) {
      if (options() >= 2) m.choices++;
      const used = act();
      m.ticks++;
      if (used) { cool = used; m.idleRun = 0; } else { cool = 0.25; m.idleTicks++; m.idleRun += 0.25; if (m.idleRun > 3) m.stare += 0.25; m.idleRunMax = Math.max(m.idleRunMax, m.idleRun); }
    }
    G.update(dt);
    m.frames++;
    const now = new Set();
    for (const c of w.customers) { now.add(c.id); if (!born.has(c.id)) { born.set(c.id, f); m.spawned++; } }
    for (const c of w.customers) if (c.state === 'leave' && c.mood === 'happy' && !c._counted) { c._counted = 1; const t = (f - born.get(c.id)) * dt; m.waitSum += t; m.waitMax = Math.max(m.waitMax, t); }
    m.qSum += w.queue.length; m.qMax = Math.max(m.qMax, w.queue.length); m.inShop += w.customers.length;
    const starving = w.customers.filter((c) => c.state === 'browse' && !c.has).length;
    m.noStockWait += starving; if (starving) m.stockoutTime++;
    for (const o of S.ovenSlots) { m.slotTime++; if (!o) m.ovenEmpty++; else if (o.remain > 0) m.ovenBusy++; else m.ovenDone++; }
  }
  const min = sec / 60, fr = m.frames;
  m.served = S.stats.served - s0.served; m.lost = S.stats.lost - s0.lost; m.gold = S.stats.earned - s0.earned;
  const actions = Object.values(m.act).reduce((a, b) => a + b, 0);
  return {
    '손님 등장/분': +(m.spawned / min).toFixed(1), '판매 손님/분': +(m.served / min).toFixed(1), '놓친 손님 %': +(100 * m.lost / Math.max(1, m.served + m.lost)).toFixed(1),
    '평균 체류(초)': +(m.waitSum / Math.max(1, m.served)).toFixed(1), '최대 체류(초)': +m.waitMax.toFixed(1),
    '평균 줄': +(m.qSum / fr).toFixed(2), '최대 줄': m.qMax, '품절 대기 손님(평균)': +(m.noStockWait / fr).toFixed(2), '품절 대기 시간 %': +(100 * m.stockoutTime / fr).toFixed(1),
    '행동/분': +(actions / min).toFixed(1), '계산': +(m.act.checkout / min).toFixed(1), '꺼내기': +(m.act.collect / min).toFixed(1), '굽기': +((m.act.bake + m.act.menu) / min).toFixed(1), '재료': +(m.act.pantry / min).toFixed(1), '인사': +(m.act.greet / min).toFixed(1),
    '고를 일이 있는 순간/분': +(m.choices / min).toFixed(1),
    '3초 넘게 할 일 없이 기다린 시간 %': +(100 * m.stare / sec).toFixed(1), '최장 무조작(초)': +m.idleRunMax.toFixed(1),
    '오븐 가동 %': +(100 * m.ovenBusy / m.slotTime).toFixed(1), '오븐 꺼내기 대기 %': +(100 * m.ovenDone / m.slotTime).toFixed(1), '오븐 빈 %': +(100 * m.ovenEmpty / m.slotTime).toFixed(1),
    '골드/분': Math.round(m.gold / min),
  };
})();

const browser = await chromium.launch();
const out = {};
try {
  for (const stage of STAGES) {
    const runs = [];
    for (const seed of [11, 23, 37]) {
      const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await p.goto(`http://localhost:${server.address().port}/`);
      await p.waitForSelector('#title:not([hidden])'); await p.mouse.click(900, 400);
      await p.fill('#name-input', '모찌'); await p.dispatchEvent('#name-ok', 'pointerdown');
      await p.waitForFunction(() => !document.querySelector('#hud').hidden);
      runs.push(await p.evaluate(`(${simulate})(${JSON.stringify({ stage, sec: SEC, seed })})`));
      await p.close();
    }
    out[stage.id] = Object.fromEntries(Object.keys(runs[0]).map((k) => [k, +(runs.reduce((a, r) => a + r[k], 0) / runs.length).toFixed(k.includes('최대') || k.includes('최장') ? 1 : 2)]));
  }
} finally { await browser.close(); server.close(); }

if (JSON_OUT) console.log(JSON.stringify(out));
else {
  const keys = Object.keys(Object.values(out)[0]);
  console.log(['지표', ...Object.keys(out)].join(' | '));
  for (const k of keys) console.log([k, ...Object.values(out).map((o) => o[k])].join(' | '));
}
