// 마을 빈 잔디 채우기 자리 고르기 (12-14 사용자 피드백 "마을이 너무 초라함 — 잔디 · 바닥 · 길 · 꽃밭 · 나무 · 소품을 풍성하게").
// node tools/gen_ground_fill.mjs → data/town_ground.js 에 붙여 넣을 GROUND_FILL_* 목록을 찍는다(시드 고정 → 늘 같은 결과).
// 규칙은 tools/town_content.test.mjs 의 지면 장식 검사와 같다: 마을 안 · 길 · 걷는 띠(차선 + 몸) · 쉬는 자리 · 포장 구역 · 소품(전 단계 · 예약 자리 ·
// GLB 건물 자리) · 마을 건물/나무(가게 1~5단계) · 연못 · 기존 장식과 안 겹침, 0.1 m 넘는 것은 화면에서 숨지 않고 소품도 가리지 않음.
import fs from 'node:fs';
import path from 'node:path';
import { ZONE_RECT, TOWN_PROPS, TOWN_BASE, TOWN_PROP_RESERVED } from '../www/js/data/town_content.js';
import * as G from '../www/js/data/town_ground.js';
import { NODES, ROADS, LANE_MAX, REST, BODY_R, CART, route } from './fixtures/town_walk.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const VILLAGE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/fixtures/town_village.json'), 'utf8'));
const ROAD_Z = 3, ROAD_X = 3;
const G_MAP = { nodes: NODES, roads: ROADS, roadW: 4, roadX: ROAD_X, roadZ: ROAD_Z, zones: ZONE_RECT };
const G_POND = { x: -13.5, z: 15.5, rx: 3.9, rz: 2.9 };
const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const grow = (b, p) => [b[0] - p, b[1] - p, b[2] + p, b[3] + p];
function footBox(p, pad = 0) {
  const [w, d] = p.foot, c = Math.abs(Math.cos(p.rot || 0)), s = Math.abs(Math.sin(p.rot || 0));
  const hw = (w * c + d * s) / 2 + pad, hd = (w * s + d * c) / 2 + pad;
  return [p.at[0] - hw, p.at[1] - hd, p.at[0] + hw, p.at[1] + hd];
}
const propBox3 = (p) => [...footBox({ ...p, foot: p.foot || p.fit }), p.y || 0, (p.y || 0) + p.h];

// ── 화면 가림(테스트와 같은 식) ──
const VIEW_GREENS = ['#7cc463', '#6fbf5a', '#86cf68', '#94d36d', '#8fd06e'];
function viewShape(v) {
  const [x0, z0, x1, z1, y0, y1, c] = v, W = x1 - x0, sq = Math.abs(W - (z1 - z0)) < 0.05, col = String(c).slice(0, 7), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (sq && y0 > 0.2 && VIEW_GREENS.includes(col)) return { box: v, hit: (x, y, z) => ((x - cx) / (W / 2)) ** 2 + ((y - (y0 + y1) / 2) / ((y1 - y0) / 2)) ** 2 + ((z - cz) / (W / 2)) ** 2 < 1 };
  if (sq && (col === '#f59a8a' || (col === '#de6b52' && y0 >= 2))) return { box: v, hit: (x, y, z) => { const f = (y - y0) / (y1 - y0); return f > 0 && f < 1 && Math.hypot(x - cx, z - cz) < (W / 2) * (1 - f); } };
  if (sq && y0 >= 2 && W > 3) { const h = W / 4; return { box: [cx - h, cz - h, cx + h, cz + h, y0, y1], hit: (x, y, z) => { const f = (y - y0) / (y1 - y0); return f > 0 && f < 1 && Math.abs(x - cx) < h * (1 - f) && Math.abs(z - cz) < h * (1 - f); } }; }
  return { box: v, hit: (x, y, z) => x > x0 && x < x1 && z > z0 && z < z1 && y > y0 && y < y1 };
}
const EDGE_FOREST = (() => {
  const T = { x0: -32, x1: 32, z0: -22, z1: 22 }, e = [];
  for (let x = T.x0 - 4; x <= T.x1 + 4; x += 3.2) { e.push([x, T.z0 - 2.5 + Math.sin(x) * 0.8]); e.push([x + 1.5, T.z1 + 2.5 + Math.cos(x) * 0.8]); }
  for (let z = T.z0; z <= T.z1; z += 3.2) if (Math.abs(z - ROAD_Z) > 3) { e.push([T.x0 - 2.5, z]); e.push([T.x1 + 2.5, z + 1]); }
  return e.map(([x, z], i) => { const k = 1.1 + ((i * 37) % 10) / 14, r = 1.3 * k, ry = 1.2 * k, cy = 1.7 * k; return { box: [x - r, z - r, x + r, z + r, cy - ry, cy + ry], hit: (X, Y, Z) => ((X - x) / r) ** 2 + ((Y - cy) / ry) ** 2 + ((Z - z) / r) ** 2 < 1 }; });
})();
function viewHidden(b, shapes) {
  const [x0, z0, x1, z1, y0, y1] = b, DY = Math.tan((55 * Math.PI) / 180);
  const near = shapes.filter(({ box: s }) => s[0] < x1 && s[2] > x0 && s[3] > z0 && s[1] < z1 + 14 && s[5] > y0);
  if (!near.length) return 0;
  const pts = [];
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const x = x0 + (x1 - x0) * (0.05 + 0.15 * i), v = j / 6;
    pts.push([x, y1 - 0.01, z0 + (z1 - z0) * (0.05 + 0.9 * v)], [x, y0 + 0.02 + (y1 - y0 - 0.03) * v, z1 - 0.01]);
  }
  let hid = 0;
  for (const [x, y, z] of pts) for (let t = 0.03; t < 14 && y + t * DY < 12; t += 0.03) if (near.some((s) => s.hit(x, y + t * DY, z + t))) { hid++; break; }
  return hid / pts.length;
}

// ── 막힌 자리 ──
const P = G.groundPaths(G_MAP);
// 걷는 띠: 테스트와 같이 재료 수레 길(문 앞 마당 ↔ 농장)은 수레 차선 + 수레 반폭, 나머지는 차선 + 몸 (+ 여유 0.1)
const cartRoads = new Set(route('yard', 'farm').slice(1).map((n, i, a) => [i ? a[i - 1] : 'yard', n].sort().join('-')));
const walk = ROADS.map(([a, b]) => {
  const band = (cartRoads.has([a, b].sort().join('-')) ? CART.lane + CART.half[0] : LANE_MAX + BODY_R) + 0.1, A = NODES[a], B = NODES[b];
  return [Math.min(A[0], B[0]) - band, Math.min(A[1], B[1]) - band, Math.max(A[0], B[0]) + band, Math.max(A[1], B[1]) + band];
});
for (const [n, [rx, rz]] of Object.entries(REST)) { const [x, z] = NODES[n]; walk.push([x - rx - BODY_R, z - rz - BODY_R, x + rx + BODY_R, z + rz + BODY_R]); }
const RESERVED_AT = Object.fromEntries(Object.entries(TOWN_PROP_RESERVED).filter(([, r]) => r.at));
const props = [...Object.entries(TOWN_PROPS), ...Object.entries(RESERVED_AT), ...Object.entries(TOWN_BASE).filter(([, b]) => b.at)].map(([, p]) => footBox({ ...p, foot: p.foot || p.fit }, 0.3));
for (const b of Object.values(TOWN_BASE)) for (const [id, o] of Object.entries(b.glbProps || {})) if (o.at) props.push(footBox({ ...TOWN_PROPS[id], at: o.at, foot: TOWN_PROPS[id].foot || TOWN_PROPS[id].fit }, 0.3));
// 마을 건물/장식은 높이까지(12-15 3차, 테스트와 같음): 장식 꼭대기보다 높이 뜬 상자(지붕 등)는 부딪히지 않는다 — 가림은 visibleOk 가 본다
const solids = ['1', '2', '3', '4', '5'].flatMap((l) => [...VILLAGE.all, ...VILLAGE.shopLv[l]]).map((v) => Object.assign(grow(v, 0.3), { y0: v[4] }));
const blocks = [...[...P.main, ...P.side].map((s) => grow(s.rect, 0.2)), ...Object.keys(G.GROUND_SURFACE).map((id) => grow(ZONE_RECT[id], 0.2)), ...walk, ...props, ...solids];
const decor = [
  ...G.GROUND_BEDS.map(([x, z, w, d]) => [x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, G.GROUND_Y.bed]),
  ...G.GROUND_BUSHES.map(([x, z, r]) => [x - r, z - r, x + r, z + r, 0, r * 1.35]),
  ...G.GROUND_TUFTS.map(([x, z, k]) => [x - 0.2 * k, z - 0.2 * k, x + 0.2 * k, z + 0.2 * k, 0, 0.42 * k]),
  ...G.GROUND_ACCENTS.map((a) => G.groundAccentBox(a)),
  // MORE=1(12-15 2차 채움): 1차 채움 · 채움 나무도 이미 깔린 장식으로 본다
  ...(process.env.MORE ? [...G.GROUND_FILL_BUSHES.map(([x, z, r]) => [x - r, z - r, x + r, z + r, 0, r * 1.35]), ...G.GROUND_FILL_TUFTS.map(([x, z, k]) => [x - 0.2 * k, z - 0.2 * k, x + 0.2 * k, z + 0.2 * k, 0, 0.42 * k]),
    ...(G.GROUND_FILL_TREES || []).map((t) => G.fillTreeBox(t)), ...(G.GROUND_FILL_FLOWERS || []).map((f) => G.fillFlowerBox(f)), ...(G.GROUND_FILL_PATCHES || []).map(([x, z, w, d]) => [x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, G.GROUND_Y.bed])] : []),
];
const scene = [...['1', '2', '3', '4', '5'].flatMap((l) => VILLAGE.shopLv[l]), ...VILLAGE.all].map(viewShape).concat(EDGE_FOREST)
  .concat(Object.values(TOWN_PROPS).map((p) => viewShape([...propBox3(p), '#prop'])));
// 키 큰 지면 장식(나무 · 해바라기 등): 4차 ~ 8차 검사처럼 꽉 찬 상자로 보고 그 뒤에 숨지 않게
const accentViews = G.GROUND_ACCENTS.map((a) => G.groundAccentBox(a)).filter((b) => b[5] > 0.65).map((b) => viewShape([...b, '#tree']));
const propViews = Object.values(TOWN_PROPS).filter((p) => p.mount !== 'air').map(propBox3);

const free = (b, gap) => {
  if (b[0] < -32 || b[2] > 32 || b[1] < -22 || b[3] > 22) return false;
  if (blocks.some((r) => overlap(b, r) && !(r.y0 >= b[5]))) return false;
  const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, ex = (b[2] - b[0]) / 2 + 0.3, ez = (b[3] - b[1]) / 2 + 0.3;
  if (((cx - G_POND.x) / (G_POND.rx + ex)) ** 2 + ((cz - G_POND.z) / (G_POND.rz + ez)) ** 2 < 1) return false;
  const g = grow(b, gap);
  return !decor.some((d) => overlap(g, d));
};
const visibleOk = (b) => {
  if (b[5] <= 0.1) return true;
  if (viewHidden(b, scene) > 0 || viewHidden(b, accentViews) > 0) return false;
  const sh = [viewShape([...b, '#decor'])];
  return !propViews.some((p) => p[0] < b[2] && p[2] > b[0] && b[3] > p[1] && b[1] < p[3] + 14 && viewHidden(p, sh) > 0);
};

// 채움 나무(MORE=1): 키 큰 장식이라 소품 · 다른 장식(0.1 m 넘는 것)을 가리지 않아야 한다
const decorViews = () => decor.filter((d) => d[5] > 0.1);
const treeOk = (b) => {
  if (viewHidden(b, scene) > 0 || viewHidden(b, accentViews) > 0 || viewHidden(b, treeViews) > 0) return false;
  const sh = [viewShape([...b, '#tree'])];
  if (propViews.some((p) => p[0] < b[2] && p[2] > b[0] && b[3] > p[1] && b[1] < p[3] + 14 && viewHidden(p, sh) > 0)) return false;
  return !decorViews().some((d) => d[0] < b[2] && d[2] > b[0] && b[3] > d[1] && b[1] < d[3] + 14 && viewHidden(d, sh) > 0);
};
const treeViews = (G.GROUND_FILL_TREES || []).map((t) => viewShape([...G.fillTreeBox(t), '#tree']));

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r = rng(process.env.MORE ? 1215 : 1214);
const round = (n) => Math.round(n * 100) / 100;
const out = { bushes: [], tufts: [], patches: [] };
const tryPlace = (n, tries, make) => { for (let i = 0; i < tries && n > 0; i++) { const it = make(r() * 64 - 32, r() * 44 - 22); if (it) n--; } };

const out2 = { trees: [] };
// 0) 채움 나무(MORE=1 일 때만): 작은 동그란 나무(G.fillTreeBox) — 서로 2.6 m 이상, 다른 장식과 0.4 m 띄움
if (process.env.MORE) tryPlace(+(process.env.TREES || 30), 60000, (x, z) => {
  const k = round(0.6 + r() * 0.35), it = [round(x), round(z), k], b = G.fillTreeBox(it);
  if (!free(b, 0.3) || [...out2.trees, ...(G.GROUND_FILL_TREES || [])].some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 2.0) || !treeOk(b)) return null;
  out2.trees.push(it); decor.push(b); treeViews.push(viewShape([...b, '#tree'])); return it;
});
const visibleOk0 = visibleOk;
// 1) 풀숲(꽃 핀 것 반) — 서로 2.2 m 이상 (MORE=1: 1.6 m)
tryPlace(+(process.env.BUSHES || 30), 40000, (x, z) => {
  const rad = round(0.3 + r() * 0.16), b = [x - rad, z - rad, x + rad, z + rad, 0, rad * 1.35];
  if (!free(b, 0.35) || out.bushes.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < (process.env.MORE ? 1.2 : 2.2)) || !visibleOk0(b) || viewHidden(b, treeViews) > 0) return null;
  const it = [round(x), round(z), rad, out.bushes.length % 2 ? 0 : 1]; out.bushes.push(it); decor.push([it[0] - rad, it[1] - rad, it[0] + rad, it[1] + rad, 0, rad * 1.35]); return it;
});
// 2) 풀포기 — 서로 1.4 m 이상
tryPlace(+(process.env.TUFTS || 30), 40000, (x, z) => {
  const k = round(0.75 + r() * 0.4), h = 0.2 * k, b = [x - h, z - h, x + h, z + h, 0, 0.42 * k];
  if (!free(b, 0.25) || out.tufts.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < (process.env.MORE ? 1.0 : 1.4)) || !visibleOk0(b) || viewHidden(b, treeViews) > 0) return null;
  const it = [round(x), round(z), k]; out.tufts.push(it); decor.push([it[0] - h, it[1] - h, it[0] + h, it[1] + h, 0, 0.42 * k]); return it;
});
// 2-1) 꽃무더기(MORE=1, FLOWERS 개) — 풀포기 + 꽃송이 셋(G.fillFlowerBox), 서로 1.0 m 이상
const flowersOut = [];
if (process.env.MORE) tryPlace(+(process.env.FLOWERS || 0), 60000, (x, z) => {
  const k = round(0.8 + r() * 0.35), it = [round(x), round(z), k], b = G.fillFlowerBox(it);
  if (!free(b, 0.25) || flowersOut.some(([fx, fz]) => Math.hypot(fx - x, fz - z) < 1.0) || !visibleOk0(b) || viewHidden(b, treeViews) > 0) return null;
  flowersOut.push(it); decor.push(b); return it;
});
// 3) 땅에 붙은 꽃 · 풀 무늬 판 — 서로 0.3 m 띄움, 무늬 16가지
tryPlace(+(process.env.PATCHES || 0), 200000, (x, z) => {
  const w = round(1.1 + r() * 1.0), d = round(w * (0.6 + r() * 0.3)), b = [x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, G.GROUND_Y.bed];
  if (!free(b, 0.3)) return null;
  if (process.env.MORE) { const v = [...b.slice(0, 5), 0.12]; if (viewHidden(v, scene) > 0 || viewHidden(v, accentViews) > 0 || viewHidden(v, treeViews) > 0) return null; } // 2차: 땅 판도 화면에서 안 가려지는 자리만
  const it = [round(x), round(z), w, d, Math.floor(r() * 16)]; out.patches.push(it); decor.push([it[0] - w / 2, it[1] - d / 2, it[0] + w / 2, it[1] + d / 2, 0, G.GROUND_Y.bed]); return it;
});
const fmt = (a) => a.map((it) => `[${it.join(', ')}]`).reduce((acc, s) => { const last = acc[acc.length - 1]; if (last && last.length + s.length < 150) acc[acc.length - 1] = last + ', ' + s; else acc.push(s); return acc; }, []).map((l) => '  ' + l + ',').join('\n');
console.log(`// bushes ${out.bushes.length} · tufts ${out.tufts.length} · patches ${out.patches.length} (area ${out.patches.reduce((s, p) => s + p[2] * p[3], 0).toFixed(0)} m²)`);
if (process.env.MORE) console.log(`// trees ${out2.trees.length}\nexport const GROUND_FILL_TREES = [\n${fmt(out2.trees)}\n];`);
if (process.env.MORE) console.log(`// flowers ${flowersOut.length}\nexport const GROUND_FILL_FLOWERS = [\n${fmt(flowersOut)}\n];`);
console.log(`export const GROUND_FILL_BUSHES = [\n${fmt(out.bushes)}\n];`);
console.log(`export const GROUND_FILL_TUFTS = [\n${fmt(out.tufts)}\n];`);
console.log(`export const GROUND_FILL_PATCHES = [\n${fmt(out.patches)}\n];`);
