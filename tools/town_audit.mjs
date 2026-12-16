// 마을 합격 기준 독립 실측 — 땅 설계(data/town_design.js)의 반지름 · coverage() 를 쓰지 않고, 실제로 그리는 자료로만 다시 잰다.
//   ① 같은 에셋 화면당 최대 3회: 마을 카메라(data/town.js project · PITCH 35° · YAW 45°)로 화면비 4 × 줌 6 단계를 내 땅 끝까지 1 단위 간격으로 훑어
//      화면 안에 든 물체를 에셋(GLB · 2D 나무 · 소품 · 바닥 교체 건물)별로 센다.
//   ② 맨땅 땅 조각마다 15% 이하: 0.25 단위 칸마다 길(ui/town.js 가 그리는 큰길 · 샛길 폭) · 바닥 · 밭 · 연못 · 꽃밭(town_paint 와 같은 모양 함수) ·
//      물체 실제 바닥(GLB foot × 크기, 소품 foot, 바닥 교체 foot — 돌린 사각형)으로 덮였는지 본다.
// 후반 상태(땅 모두 · 모든 구역 최대 단계 · 가게 5단계)가 가장 붐비는 마을이다.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tools/town_audit.mjs
import { readFileSync } from 'node:fs';
import { ROADSIDE, PLOTS, PAINT, PLOT_TREES, PLOT_BB, PROP_AT, plotGLBState, plotPreview, lockedPlots, ownedBox, floorShape, fieldShape, pondShape, meadowShape, inPoly, lineDist, segDist } from '../www/js/data/town_plots.js';
import { TOWN_PROPS, TOWN_BASE, TOWN_HAMLET_GLB, TOWN_GROUND_GLB, TOWN_ZONE_IDS, ZONE_STAGES, zoneProps, shownProps, PROP_SUPERSEDED_BY, zoneBase, zoneStage, zoneStageIfOpen } from '../www/js/data/town_content.js';
import { NODES, SPURS, ROAD_W, ROAD_Z, PAN_MARGIN, ZOOM_MIN, ZOOM_MAX, mainRoadLine, southRoadLine, project, viewSpan, clampPan } from '../www/js/data/town.js';

/** 받을 수 있는 GLB(assets/models/town.json ready) — 화면은 GLB 없는 소품 · 건물을 그리지 않는다(12-15 재설계) */
import { rivalNeighbor } from '../www/js/core/rival_event.js';
export const READY = new Set(JSON.parse(readFileSync(new URL('../www/assets/models/town.json', import.meta.url), 'utf8')).ready);

export const lateState = () => ({
  goal: { i: 99 }, shopLv: 5, decor: Object.fromEntries([...Array(12)].map((_, i) => [`d${i}`, true])), cards: Object.fromEntries([...Array(12)].map((_, i) => [`c${i}`, 1])),
  stats: { visits: 5000, pets: 999 }, stations: { pantry: 15 }, helpers: { a: 1, b: 1, c: 1, d: 1, e: 1 }, mini: { plays: 99 }, land: { owned: TOWN_ZONE_IDS.slice() },
});

/** 땅은 다 샀지만 구역 단계는 0(막 연 직후 — 가장 오래 보는 마을): 단계 소품 없이도 군집이 군집이어야 한다 */
export const openedState = () => ({ ...lateState(), cards: {}, decor: {}, stats: { visits: 0, pets: 0 }, stations: {}, helpers: {}, mini: { plays: 0 } });
/** 라이벌 엔딩 뒤: 마롱이 이웃 → 확장 예정지에 마카롱 살롱 가판이 늘 선다(땅 전부 단계 0 · 후반) */
export const neighborStates = () => [['이웃 · 단계 0', { ...openedState(), events: { neighbors: ['marong'] } }], ['이웃 · 후반', { ...lateState(), events: { neighbors: ['marong'] } }]];
export const startState = () => ({ ...lateState(), goal: { i: 0 }, shopLv: 1, decor: {}, cards: {}, stats: {}, stations: {}, helpers: {}, mini: {}, land: { owned: ['bakery', 'front'] } });

/** 지금 그리는 물체 전부: { asset, kind, x, z, w, d, rot, h } (w · d = 바닥 크기) */
/** force: { 땅: 단계 } — 그 땅만 그 구역 단계로 본다(단계마다 검사할 때)
 *  preview: 잠긴 땅 미리보기(안개 너머로 흐리게 서는 첫 단계 건물 · 나무 · 소품, data/town_plots.js plotPreview)도 넣는다 — 화면에 보이므로 '같은 에셋 화면당' 셈에 든다 */
export function townObjects(S = lateState(), ready = READY, force = {}, { preview = false } = {}) {
  const owned = TOWN_ZONE_IDS.filter((id) => S.land.owned.includes(id));
  const stages = Object.fromEntries(TOWN_ZONE_IDS.map((z) => [z, force[z] ?? zoneStage(S, z)]));
  const plazaStage = stages.plaza, shopsStage = stages.shops;
  // game/town_layer.js plotState 와 같이: 바닥 교체 건물이 GLB 로 설 때만 대체 건물을 치운다
  const st = { shopLv: S.shopLv, plazaStage, shopsStage, stages, milkShop: shopsStage >= 1 && ready.has('shops_milk_shop'), fountain: plazaStage >= 1 && ready.has('plaza_fountain'), rival: rivalNeighbor(S) }; // 이벤트 기간은 시계에 달려 감사에서 빼고, 이웃(엔딩 뒤)만 본다
  const propsOf = (zone) => shownProps(zone in force ? ZONE_STAGES[zone].stages.slice(1, force[zone] + 1).flatMap((x) => x.props || []) : zoneProps(S, zone)); // 마을에 서는 것만(갈아 끼운 앞 단계 소품 뺌)
  const baseOf = (zone) => (zone in force ? Object.keys(TOWN_BASE).filter((k) => TOWN_BASE[k].zone === zone && force[zone] >= TOWN_BASE[k].stage) : zoneBase(S, zone));
  const out = [];
  for (const [, id, x, z, rot, s] of plotGLBState(owned, st)) {
    if (!ready.has(id)) continue;
    const def = TOWN_HAMLET_GLB[id] || TOWN_GROUND_GLB[id];
    out.push({ asset: id, kind: 'glb', x, z, w: def.foot[0] * s, d: def.foot[1] * s, rot, h: def.h * s });
  }
  for (const [zone, id, x, z, h] of PLOT_TREES) if (owned.includes(zone)) out.push({ asset: id, kind: 'tree', x, z, w: h * 0.48, d: h * 0.48, rot: 0, h });
  for (const [zone, id, x, z, h, cond] of PLOT_BB) if (owned.includes(zone) && (!cond || (cond === 'emptyLot' && S.shopLv <= 1))) out.push({ asset: id, kind: 'bb', x, z, w: h * 0.6, d: h * 0.6, rot: 0, h });
  for (const zone of TOWN_ZONE_IDS) {
    for (const id of propsOf(zone)) {
      const p = TOWN_PROPS[id]; if (p.mount === 'wall' || !ready.has(id)) continue; // 벽 소품은 건물의 일부
      const [x, z, rot] = PROP_AT[id] || [...p.at, p.rot || 0], [w, d] = p.foot || p.fit || [0.6, 0.6];
      out.push({ asset: id, kind: 'prop', x, z, w, d, rot, h: p.h || 1 });
    }
    for (const id of baseOf(zone).filter((k) => ready.has(k))) { const b = TOWN_BASE[id]; out.push({ asset: id, kind: 'base', x: b.at[0], z: b.at[1], w: b.foot[0], d: b.foot[1], rot: b.rot || 0, h: b.h }); }
  }
  if (preview) {
    const pv = plotPreview(lockedPlots(owned), st, (z) => zoneStageIfOpen(S, z));
    for (const [, id, x, z, rot, s] of pv.glb) {
      if (!ready.has(id)) continue;
      const def = TOWN_HAMLET_GLB[id] || TOWN_GROUND_GLB[id];
      out.push({ asset: id, kind: 'glb', x, z, w: def.foot[0] * s, d: def.foot[1] * s, rot, h: def.h * s, preview: true });
    }
    const treeNames = new Set(PLOT_TREES.map((e) => e[1]));
    for (const [, id, x, z, h] of pv.bb) out.push({ asset: id, kind: treeNames.has(id) ? 'tree' : 'bb', x, z, w: h * (treeNames.has(id) ? 0.48 : 0.6), d: h * (treeNames.has(id) ? 0.48 : 0.6), rot: 0, h, preview: true });
  }
  return out;
}

/** ui/town.js 가 그리는 길(큰길 · 남쪽 길 · 샛길 사슬)과 같은 폭 */
export function townRoads(owned = TOWN_ZONE_IDS) {
  const zoneOf = (x, z) => Object.entries(PLOTS).find(([, [x0, z0, x1, z1]]) => x >= x0 && x < x1 && z >= z0 && z < z1)?.[0];
  const roads = [{ pts: mainRoadLine(), w: ROAD_W }, { pts: southRoadLine(ROAD_Z + 1), w: ROAD_W }];
  for (const [g, n] of SPURS) {
    const zone = zoneOf(...NODES[n]);
    if (zone && !owned.includes(zone)) continue;
    if (zone === 'front' || zone === 'bakery') continue;
    roads.push({ pts: [NODES[g], NODES[`${n}_bend`], NODES[n]].filter(Boolean), w: ['plaza', 'shops', 'station'].includes(zone) ? 1.8 : 1.6 });
  }
  return roads;
}

const inRot = (o, x, z, m = 0) => { const c = Math.cos(-o.rot || 0), s = Math.sin(-o.rot || 0), dx = x - o.x, dz = z - o.z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) <= o.w / 2 + m && Math.abs(v) <= o.d / 2 + m; };

/** 땅 조각별 맨땅 비율(0.25 단위 칸, 큰길 칸은 땅 넓이에서 뺀다)
 *  locked: 잠긴 땅도 잰다 — 안개 너머 미리보기(d50ed9d)로 잠긴 땅도 화면에 보이므로, 미리보기 물체 · 잠긴 땅 샛길(ui/town.js 가 그린다)까지 덮개로 센다 */
export function bareByPlot(S = lateState(), cell = 0.25, force = {}, { locked = false } = {}) {
  const objs = townObjects(S, READY, force, { preview: locked }), roads = townRoads(locked ? TOWN_ZONE_IDS : S.land.owned);
  const shapes = [...PAINT.floors.map(floorShape), ...PAINT.wheat.map(fieldShape), ...PAINT.ponds.map(pondShape), ...PAINT.meadows.map(meadowShape)];
  const main = roads.slice(0, 2), side = roads.slice(2);
  const out = {};
  for (const [zone, [x0, z0, x1, z1]] of Object.entries(PLOTS)) {
    if (!locked && !S.land.owned.includes(zone)) continue; // locked 가 아니면 내 땅만
    let land = 0, bare = 0;
    for (let z = z0 + cell / 2; z < z1; z += cell) for (let x = x0 + cell / 2; x < x1; x += cell) {
      if (main.some((r) => lineDist(r.pts, x, z) < r.w / 2)) continue;
      land++;
      const covered = side.some((r) => lineDist(r.pts, x, z) < r.w / 2)
        || PAINT.paths.some(([, , w, pts, closed]) => lineDist(pts, x, z, closed) < w / 2)
        || shapes.some((p) => inPoly(p, x, z))
        || objs.some((o) => inRot(o, x, z));
      if (!covered) bare++;
    }
    out[zone] = { land, bare, pct: (100 * bare) / land, locked: !S.land.owned.includes(zone) };
  }
  return out;
}

/** 길가 띠(땅 조각 사이, 늘 보인다)의 맨땅 비율 — bareByPlot 과 같은 셈 */
export function bareRoadside(S = lateState(), cell = 0.25) {
  const objs = townObjects(S), roads = townRoads(S.land.owned);
  const shapes = [...PAINT.floors.map(floorShape), ...PAINT.wheat.map(fieldShape), ...PAINT.ponds.map(pondShape), ...PAINT.meadows.map(meadowShape)];
  const main = roads.slice(0, 2), side = roads.slice(2);
  let land = 0, bare = 0;
  for (const [x0, z0, x1, z1] of Object.values(ROADSIDE)) for (let z = z0 + cell / 2; z < z1; z += cell) for (let x = x0 + cell / 2; x < x1; x += cell) {
    if (main.some((r) => lineDist(r.pts, x, z) < r.w / 2)) continue;
    land++;
    if (!(side.some((r) => lineDist(r.pts, x, z) < r.w / 2) || PAINT.paths.some(([, , w, pts, closed]) => lineDist(pts, x, z, closed) < w / 2)
      || shapes.some((p) => inPoly(p, x, z)) || objs.some((o) => inRot(o, x, z)))) bare++;
  }
  return { land, bare, pct: (100 * bare) / land };
}

/** 넓은 빈 잔디: 물체에서 r 넘게 떨어지고 길 · 바닥 · 밭 · 연못 · 꽃밭 밖인 0.5 칸 비율(땅 조각 + 길가 띠). 맨땅(물체 바닥만 셈)보다 눈에 가깝다 */
export function openLawn(S = lateState(), r = 1.5, cell = 0.5, { locked = false, meadow = true } = {}) {
  // meadow: false — 꽃밭 그림도 덮개로 안 센다(12-16 검수: 섬 전체에 꽃 점이 깔려 꽃밭만 있는 곳은 화면에서 빈 잔디로 읽힌다 → 물체 · 길 · 바닥 · 밭 · 연못만)
  const objs = townObjects(S, READY, {}, { preview: locked }), roads = townRoads(locked ? TOWN_ZONE_IDS : S.land.owned);
  const shapes = [...PAINT.floors.map(floorShape), ...PAINT.wheat.map(fieldShape), ...PAINT.ponds.map(pondShape), ...(meadow ? PAINT.meadows.map(meadowShape) : [])];
  const regions = [...Object.entries(PLOTS).filter(([id]) => locked || S.land.owned.includes(id)), ['길가', null]];
  const out = {};
  for (const [id, rc] of regions) {
    let land = 0, open = 0;
    for (const [x0, z0, x1, z1] of rc ? [rc] : Object.values(ROADSIDE)) for (let z = z0 + cell / 2; z < z1; z += cell) for (let x = x0 + cell / 2; x < x1; x += cell) {
      if (roads.slice(0, 2).some((q) => lineDist(q.pts, x, z) < q.w / 2)) continue;
      land++;
      const covered = roads.some((q) => lineDist(q.pts, x, z) < q.w / 2) || PAINT.paths.some(([, , w, pts, cl]) => lineDist(pts, x, z, cl) < w / 2) || shapes.some((p) => inPoly(p, x, z));
      if (!covered && !objs.some((o) => Math.hypot(x - o.x, z - o.z) - Math.max(o.w, o.d) / 2 < r)) open++;
    }
    out[id] = { land, open, pct: (100 * open) / land };
  }
  return out;
}

/** 단독 소품(흩뿌리기): 건물 · 큰 구조물(키 2.2 이상)이 아닌 물체 중, 가장 가까운 물체 · 연못 · 바닥 · 밭 가장자리와 gap 넘게 떨어진 것 */
export function loneProps(S = lateState(), gap = 1.0) {
  const o = townObjects(S), rad = (q) => Math.max(q.w, q.d) / 2;
  const anchors = [...PAINT.ponds.map(pondShape), ...PAINT.floors.map(floorShape), ...PAINT.wheat.map(fieldShape)];
  const out = [];
  for (const a of o) {
    if (a.kind === 'base' || a.h >= 2.2) continue;
    const g = Math.min(...o.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.z - b.z) - rad(a) - rad(b)), ...anchors.map((p) => (inPoly(p, a.x, a.z) ? 0 : lineDist(p, a.x, a.z, true) - rad(a))));
    if (g > gap) out.push({ asset: a.asset, x: a.x, z: a.z, gap: g });
  }
  return out;
}

/** 화면마다 같은 에셋 수(최대) — 물체 바닥 가운데가 화면 안이면 센다 */
/** 한 에셋에 나무가 여러 그루 든 것(12-16 검수 '소나무 3그루 초과로 보임'): 화면 개수는 그루 수로 센다 — 소나무 셋 GLB 1개 = 3회 */
export const TREES_IN = { ground_pine_trees: 3, twin_trees: 2 };

/** 눈에 보이는 종류(12-16 검수 ③ — 사람은 에셋 id 가 아니라 '분홍 나무 · 벤치 · 가로등 …' 처럼 종류로 센다): 에셋 id → 종류, 없으면 null(종류로 안 묶음) */
export const VISUAL_CLASS = (a) => /cherry|blossom|sakura/.test(a) ? 'pink_tree' : /bench/.test(a) ? 'bench' : /lamp|lantern/.test(a) && !/lighthouse/.test(a) ? 'lamp'
  : /donut/.test(a) ? 'donut' : /windmill/.test(a) ? 'windmill' : /lighthouse/.test(a) ? 'lighthouse' : /fountain/.test(a) ? 'fountain' : /mailbox/.test(a) ? 'mailbox'
  : /gazebo/.test(a) ? 'gazebo' : /carousel/.test(a) ? 'carousel' : /bamboo/.test(a) ? 'bamboo' : /gift/.test(a) ? 'gift' : null;

/** by: 물체 → 센 이름(기본 에셋 id). 종류로 세려면 by = (o) => VISUAL_CLASS(o.asset) */
export function perScreenMax(S = lateState(), { ratios = [4 / 3, 16 / 9, 19.5 / 9, 21 / 9], zooms = [ZOOM_MIN, 0.8, 1, 1.4, 1.9, ZOOM_MAX], step = 0.5, preview = false, by = (o) => o.asset } = {}) {
  const objs = townObjects(S, READY, {}, { preview }), box = ownedBox(S.land.owned), h = 720;
  let views = 0; const worst = {};
  for (const ar of ratios) for (const zoom of zooms) {
    const w = Math.round(h * ar);
    // 패닝 범위: ui/town.js clampCam(clampPan + 내 땅 상자) — 그 범위를 촘촘히
    for (let cx = box.x0 - PAN_MARGIN; cx <= box.x1 + PAN_MARGIN + 1e-9; cx += step) for (let cz = box.z0 - PAN_MARGIN; cz <= box.z1 + PAN_MARGIN + 1e-9; cz += step) {
      const c = clampPan(cx, cz, w, h, zoom, box); if (Math.abs(c.cx - cx) > 1e-9 || Math.abs(c.cz - cz) > 1e-9) continue;
      const cam = { cx, cz, zoom }; views++;
      const n = {};
      for (const o of objs) { const k = by(o); if (!k) continue; const p = project(o.x, 0, o.z, cam, w, h); if (p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h) n[k] = (n[k] || 0) + (TREES_IN[o.asset] || 1); }
      for (const [a, k] of Object.entries(n)) if (!worst[a] || k > worst[a].n) worst[a] = { n: k, view: `${w}×${h} 줌 ${zoom} (${cx}, ${cz})` };
    }
  }
  return { views, worst, max: Math.max(...Object.values(worst).map((v) => v.n)) };
}

/** 땅 설계 군집 · 중심이 화면에 정말 보이는가: 군집마다 그리는 멤버 수, 땅마다 그리는 중심 수 (설계 LAYOUT 항목을 townObjects 와 자리로 맞춘다) */
export function visibleClusters(S = lateState(), layout, ready = READY, force = {}) {
  const objs = townObjects(S, ready, force), owned = S.land.owned;
  // 갈아 끼운 소품(마당 벤치 → 빵 모양 벤치 …)은 앞 단계 소품 자리에 서므로 그 자리 멤버로 센다
  const seen = (i) => objs.some((o) => (o.asset === i.id || o.asset === PROP_SUPERSEDED_BY[i.id]) && Math.hypot(o.x - i.x, o.z - i.z) < 0.05);
  const cl = {}, center = {};
  for (const i of layout) {
    if (!owned.includes(i.zone)) continue;
    if (i.cluster !== undefined) { const k = `${i.zone}#${i.cluster}`; (cl[k] ||= { shown: [], hidden: [], at: [] })[seen(i) ? 'shown' : 'hidden'].push(i.id); if (seen(i)) cl[k].at.push(i); }
    if (i.center) center[i.zone] = (center[i.zone] || 0) + (seen(i) ? 1 : 0);
  }
  // 군집 틈: 보이는 멤버마다 가장 가까운 보이는 멤버까지 바닥 가장자리 거리 — 가장 먼 것(크면 흩어져 보인다)
  for (const c of Object.values(cl)) {
    c.gap = Math.max(0, ...c.at.map((a) => Math.min(...c.at.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.z - b.z) - (a.r || 0) - (b.r || 0)))));
    delete c.at;
  }
  // 바닥 교체 건물(우유 가게 · 분수 · 빵집)은 LAYOUT 에 자리만 있고 TOWN_BASE 자리에 선다
  for (const o of objs) if (o.kind === 'base') { const z = TOWN_BASE[o.asset].zone; if (z in center) center[z]++; }
  return { clusters: cl, center };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const S = lateState();
  const bare = bareByPlot(S);
  console.log('맨땅(땅 조각별, 0.25 칸, 실제 그리는 자료):');
  for (const [z, v] of Object.entries(bare)) console.log(`  ${z.padEnd(8)} ${v.pct.toFixed(1).padStart(5)}%  (${v.bare}/${v.land} 칸)`);
  const rs = bareRoadside(S);
  console.log(`  길가 띠 ${rs.pct.toFixed(1).padStart(5)}%  (${rs.bare}/${rs.land} 칸)`);
  const ol = openLawn(S);
  console.log('넓은 빈 잔디(물체에서 1.5 넘게 · 길/바닥/밭/연못/꽃밭 밖, 0.5 칸): ' + Object.entries(ol).map(([z, v]) => `${z} ${v.pct.toFixed(1)}%`).join(' · '));
  for (const [name, St] of [['새 게임', startState()], ['땅 전부 · 단계 0', openedState()], ['후반', S]]) {
    const lp = loneProps(St);
    console.log(`단독 소품(${name}, 가장 가까운 물체 · 연못 · 바닥 · 밭과 틈 1.0 넘음): ${lp.length}개` + lp.map((q) => ` ${q.asset}(${q.x}, ${q.z}) 틈 ${q.gap.toFixed(2)}`).join(''));
  }
  const ps = perScreenMax(S);
  const top = Object.entries(ps.worst).sort((a, b) => b[1].n - a[1].n).slice(0, 8);
  console.log(`화면당 같은 에셋(훑은 화면 ${ps.views}개): 최대 ${ps.max}회`);
  for (const [a, v] of top) console.log(`  ${a.padEnd(28)} ${v.n}회  ${v.view}`);
  const pc = perScreenMax(S, { by: (o) => VISUAL_CLASS(o.asset) });
  console.log(`화면당 같은 종류(분홍 나무 · 벤치 · 가로등 …, 훑은 화면 ${pc.views}개): 최대 ${pc.max}회 — ` + Object.entries(pc.worst).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `${k} ${v.n}`).join(' · '));
  const { LAYOUT } = await import('../www/js/data/town_plots.js');
  for (const [name, St] of [['새 게임', startState()], ['땅 전부 · 단계 0', openedState()], ['후반', S]]) {
    const v = visibleClusters(St, LAYOUT);
    const lone = Object.entries(v.clusters).filter(([, c]) => c.shown.length < 2);
    const noCenter = Object.entries(v.center).filter(([, n]) => n < 1);
    console.log(`${name}: 보이는 멤버 2 미만 군집 ${lone.length}개, 중심 없는 땅 ${noCenter.length}개`);
    for (const [k, c] of lone) console.log(`  ${k}: 보임 [${c.shown}] 안 보임 [${c.hidden}]`);
    for (const [z] of noCenter) console.log(`  ${z}: 중심 없음`);
  }
}
