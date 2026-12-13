// 마을 탑뷰 손님 · 내 고양이 · 수레가 걷는 길과 쉬는 자리 (마을 브랜치 claude/fervent-pascal-5302mc e8c4f24 사본).
//   data/town.js 의 NODES · ROADS · LEISURE, ui/town.js 의 makeWalkers · advance · rest 규칙에서 옮겼다.
//   통합 뒤에는 이 사본 대신 www/js/data/town.js 를 import 한다 (docs/merge-checklist-v07.md 6.3).
const ROAD_Z = 3, ROAD_X = 3;
export const NODES = {
  west: [-32.5, ROAD_Z], stationG: [-26, ROAD_Z], station: [-26, 8], farmG: [-22, ROAD_Z], farm: [-22, -2.6],
  yardG: [-9.5, ROAD_Z], yard: [-9.5, -1.2], door: [-9.5, -4.4],
  lotG: [1, ROAD_Z], lot: [1, -2.6], cross: [ROAD_X, ROAD_Z],
  plazaG: [12.5, ROAD_Z], plaza: [12.5, -3], shopsG: [25.5, ROAD_Z], shops: [25.5, -2.4], east: [32.5, ROAD_Z],
  south: [ROAD_X, 13.5], park: [-2.5, 13.5], homes: [8.5, 13.5], southEnd: [ROAD_X, 22.5],
};
export const ROADS = [
  ['west', 'stationG'], ['stationG', 'station'], ['stationG', 'farmG'], ['farmG', 'farm'], ['farmG', 'yardG'],
  ['yardG', 'yard'], ['yard', 'door'], ['yardG', 'lotG'], ['lotG', 'lot'], ['lotG', 'cross'],
  ['cross', 'plazaG'], ['plazaG', 'plaza'], ['plazaG', 'shopsG'], ['shopsG', 'shops'], ['shopsG', 'east'],
  ['cross', 'south'], ['south', 'park'], ['south', 'homes'], ['south', 'southEnd'],
];
/** 걷는 중: 길 중심선에서 진행 방향 오른쪽으로 lane 만큼 (손님 |lane| 0.35~0.95, 고양이 0.4, 수레 0.9).
 *  출발 · 도착 1.5 안에서는 0 으로 줄어든다 → 막다른 노드(문 · 구역 안쪽 끝)에서는 길 방향으로 몸만큼만 나간다.
 *  꺾이는 갈림길에서는 차선이 부드럽게 돌아서 길 방향으로도 차선만큼 나갈 수 있다. */
export const LANE_MAX = 0.95;
/** 쉬는 곳: 노드에서 흩어지는 폭 [x, z] (rest: 문 0, 수레가 쉬는 농장 0.3, 나머지 1.3 · 0.78) */
export const REST = { plaza: [1.3, 0.78], park: [1.3, 0.78], homes: [1.3, 0.78], station: [1.3, 0.78], east: [1.3, 0.78], yard: [1.3, 0.78], door: [0, 0], farm: [0.3, 0.18] };
/** 마을 캐릭터 몸 반지름 (손님 · 고양이 메시 둘레, 넉넉히) */
export const BODY_R = 0.4;

// ───────── 걷기 규칙 사본 (e8c4f24 data/town.js ORIGINS · LEISURE · route, ui/town.js makeWalkers · spawn · rest · advance · step) ─────────
// 무작위는 rnd(0~1) 를 받아서 시드를 고정한다(테스트가 매번 같은 길을 걷는다). 몸: 손님 반지름 0.4 · 고양이 0.5(1.25배) ·
// 수레 = 몸 상자 1.4 × 1.0 + 바퀴 → 반폭 [0.82(진행 방향에 수직), 0.6(진행 방향)] 인 직사각형이 dir 로 돈다.
export const ORIGINS = ['west', 'east', 'southEnd', 'station', 'homes', 'homes', 'shops'];
export const LEISURE = ['plaza', 'plaza', 'park', 'park', 'homes', 'station', 'east', 'yard'];
export const EXITS = ['west', 'east', 'southEnd', 'station', 'homes'];
export const CAT = { r: 0.5, lane: -0.4, speed: 1.4, loop: ['yard', 'plaza', 'yard', 'door'] };
export const CART = { half: [0.82, 0.6], lane: 0.9, speed: 1.8, loop: ['yard', 'farm'] };
/** 알바생: e8c4f24 는 마을에 그리지 않는다. data/town.js 정류장 설명("먼 동네 손님과 알바생이 버스에서 내려요 · 정류장 → 큰길 → 베이커리")대로
 *  통합 때 그린다면 쓸 동선 — 손님과 같은 몸 · 차선, 정류장 ↔ 가게 문을 오간다(문에서는 가게 안으로 들어가 안 보임) */
export const HELPER = { r: BODY_R, speed: 1.6, loop: ['station', 'door'], max: 5 };
const ADJ = Object.fromEntries(Object.keys(NODES).map((k) => [k, []]));
for (const [a, b] of ROADS) { ADJ[a].push(b); ADJ[b].push(a); }
export function route(a, b) {
  const prev = { [a]: null }, q = [a];
  while (q.length) { const n = q.shift(); if (n === b) break; for (const m of ADJ[n]) if (!(m in prev)) { prev[m] = n; q.push(m); } }
  if (!(b in prev)) return [];
  const out = [];
  for (let n = b; n != null; n = prev[n]) out.unshift(n);
  return out;
}
/** 시드 고정 0~1 난수 (mulberry32) */
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 마을을 열 때 만드는 걷는 것들: 손님 min(16, 6 + 2 × 가게 단계) + 내 고양이 + 재료 수레 (+ helpers 명의 알바생, 기본 0 = e8c4f24 그대로) */
export function makeWalkers(shopLv, rnd, { helpers = 0 } = {}) {
  const R = (a, b) => a + rnd() * (b - a), pick = (a) => a[(rnd() * a.length) | 0];
  const base = (o) => ({ x: 0, z: 0, bx: 0, bz: 0, ox: 0, oz: 0, tox: 0, toz: 0, dir: 0, tdir: 0, vis: true, ...o });
  const W = { rnd, R, pick, list: [] };
  for (let i = 0; i < Math.min(16, 6 + 2 * shopLv); i++) {
    const w = base({ kind: 'guest', r: BODY_R, speed: R(1.5, 2.3), lane: R(0.35, 0.95) * (rnd() < 0.5 ? -1 : 1) });
    spawn(W, w);
    if (rnd() < 0.3) { rest(W, w, pick(LEISURE), R(0, 5)); w.state = 'rest'; } else advance(w, R(0, 0.9) * w.total);
    settle(w); W.list.push(w);
  }
  const cat = base({ kind: 'cat', r: CAT.r, speed: CAT.speed, lane: CAT.lane, loop: CAT.loop }); rest(W, cat, 'yard', 1.5);
  const cart = base({ kind: 'cart', speed: CART.speed, lane: CART.lane, loop: CART.loop }); rest(W, cart, 'farm', 0.5);
  for (const w of [cat, cart]) { settle(w); W.list.push(w); }
  for (let i = 0; i < Math.min(HELPER.max, helpers); i++) {
    const h = base({ kind: 'helper', r: HELPER.r, speed: HELPER.speed, lane: R(0.35, 0.95) * (rnd() < 0.5 ? -1 : 1), loop: HELPER.loop });
    rest(W, h, pick(HELPER.loop), R(0, 6)); settle(h); W.list.push(h);
  }
  return W;
}
function spawn(W, w) { w.state = 'go'; w.vis = true; setPath(w, route(W.pick(ORIGINS), 'door')); }
function setPath(w, names) {
  w.path = names.map((n) => NODES[n]); w.seg = 0; w.s = 0; w.walked = 0; w.to = names.at(-1);
  w.total = w.path.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - w.path[i][0], q[1] - w.path[i][1]), 0);
  [w.bx, w.bz] = w.path[0];
}
function rest(W, w, L, sec) {
  w.state = 'rest'; w.timer = sec; w.at = L; w.path = null;
  [w.bx, w.bz] = NODES[L];
  const spread = L === 'door' ? 0 : w.kind === 'cart' ? 0.3 : 1.3;
  w.tox = W.R(-spread, spread); w.toz = W.R(-spread, spread) * 0.6; w.tdir = W.R(-0.8, 0.8);
}
function settle(w) { w.ox = w.tox; w.oz = w.toz; w.dir = w.tdir; w.x = w.bx + w.ox; w.z = w.bz + w.oz; }
function advance(w, d) {
  w.walked += d;
  while (w.seg < w.path.length - 1) {
    const a = w.path[w.seg], b = w.path[w.seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
    if (w.s + d >= L) { d -= L - w.s; w.s = 0; w.seg++; continue; }
    w.s += d;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    w.bx = a[0] + ux * w.s; w.bz = a[1] + uz * w.s;
    const off = w.lane * Math.max(0, Math.min(1, w.walked / 1.5, (w.total - w.walked) / 1.5));
    w.tox = -uz * off; w.toz = ux * off; w.tdir = Math.atan2(ux, uz);
    return false;
  }
  [w.bx, w.bz] = w.path.at(-1);
  return true;
}
function step(W, w, dt) {
  if (w.state === 'in' || w.state === 'rest') {
    if ((w.timer -= dt) > 0) return;
    w.vis = true;
    if (w.kind !== 'guest') { const next = w.loop[(w.loop.indexOf(w.at) + 1) % w.loop.length]; setPath(w, route(w.at, next)); w.state = 'walk'; return; }
    if (w.state === 'in') { w.state = 'out'; setPath(w, route('door', W.pick(LEISURE))); } else { w.state = 'leave'; setPath(w, route(w.at, W.pick(EXITS.filter((e) => e !== w.at)))); }
    return;
  }
  if (!advance(w, w.speed * dt)) return;
  const at = w.to;
  if (w.kind !== 'guest') {
    rest(W, w, at, w.kind === 'cart' ? 2.5 : W.R(2, 5));
    if ((w.kind === 'cat' || w.kind === 'helper') && at === 'door') { w.vis = false; w.state = 'in'; w.timer = w.kind === 'cat' ? 3 : W.R(4, 8); }
    return;
  }
  if (w.state === 'go') { rest(W, w, 'door', W.R(2, 4.5)); w.state = 'in'; w.vis = false; } else if (w.state === 'out') rest(W, w, at, W.R(3, 7)); else { spawn(W, w); settle(w); }
}
/** 한 번 걷기 (ui/town.js stepWalker: 꺾일 때 위치 · 방향을 부드럽게 따라간다) */
export function stepWalkers(W, dt) {
  const k = 1 - Math.exp(-dt * 6), kd = 1 - Math.exp(-dt * 10);
  for (const w of W.list) {
    step(W, w, dt);
    w.ox += (w.tox - w.ox) * k; w.oz += (w.toz - w.oz) * k;
    w.dir += Math.atan2(Math.sin(w.tdir - w.dir), Math.cos(w.tdir - w.dir)) * kd;
    w.x = w.bx + w.ox; w.z = w.bz + w.oz;
  }
}
/** 걷는 몸이 땅의 상자 [x0, z0, x1, z1] 에 닿는가 (손님 · 고양이 = 원, 수레 = 돈 직사각형 SAT) */
export function bodyHits(w, b) {
  if (w.kind !== 'cart') { const cx = Math.max(b[0], Math.min(w.x, b[2])), cz = Math.max(b[1], Math.min(w.z, b[3])); return (w.x - cx) ** 2 + (w.z - cz) ** 2 < w.r * w.r; }
  const ax = [[Math.cos(w.dir), -Math.sin(w.dir)], [Math.sin(w.dir), Math.cos(w.dir)]], he = CART.half;
  const d = [w.x - (b[0] + b[2]) / 2, w.z - (b[1] + b[3]) / 2], bh = [(b[2] - b[0]) / 2, (b[3] - b[1]) / 2];
  for (const n of [[1, 0], [0, 1], ...ax]) {
    const r = he[0] * Math.abs(ax[0][0] * n[0] + ax[0][1] * n[1]) + he[1] * Math.abs(ax[1][0] * n[0] + ax[1][1] * n[1]) + bh[0] * Math.abs(n[0]) + bh[1] * Math.abs(n[1]);
    if (Math.abs(d[0] * n[0] + d[1] * n[1]) >= r) return false;
  }
  return true;
}

// ───────── 이름표 (e8c4f24 data/town.js ZONES 의 name · at, PITCH · VIEW_UNITS · project, ui/town.js LABEL_Y · placeLabels) ─────────
export const ZONE_TAGS = {
  bakery: ['치즈냥 베이커리', [-9.5, -8.5]], front: ['문 앞 마당', [-9.5, -2]], lot: ['확장 예정지', [1, -6.5]], plaza: ['분수 광장', [12.5, -7]],
  shops: ['상점가', [25.5, -6.5]], farm: ['재료 농장', [-24, -8]], station: ['정류장', [-26, 9.5]], park: ['냥냥 공원', [-9.5, 13.5]], homes: ['이웃 마을', [18.5, 13.5]],
};
export const PITCH = (55 * Math.PI) / 180, VIEW_UNITS = 22, LABEL_Y = 3.2, CAT_LABEL_Y = 2.0;
/** 월드 (X, Y, Z) → 화면 px (직교, 남쪽 위에서 PITCH 로 내려다봄) */
export function project(X, Y, Z, cam, w, h) {
  const ppu = (h / VIEW_UNITS) * cam.zoom;
  return { x: w / 2 + (X - cam.cx) * ppu, y: h / 2 + ((Z - cam.cz) * Math.sin(PITCH) - Y * Math.cos(PITCH)) * ppu };
}
