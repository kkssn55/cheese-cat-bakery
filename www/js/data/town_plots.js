// 마을 섬 설계(12-15 아이소메트릭 · 땅 넓히기): 마을은 하늘색 배경 위에 떠 있는 잔디 섬(PLATEAU) 하나.
// 섬은 땅 조각(PLOTS) 9개로 나뉘고(곡선 큰길 · 남쪽 길은 늘 보인다), 내 땅만 구역이 서고 나머지는 구름 안개.
//
// 합격 기준(사용자 12-15 · 검사는 tools/town_layout.test.mjs):
// - 거대한 각진 녹색 구체 나무 없음: 나무는 스티커 판 · 구름 모양 GLB 나무만, 높이는 가까운 건물의 0.8 ~ 1.2 배
// - 소품 흩뿌리기 없음: 땅마다 중심 1개 + 군집(data/town_design.js DESIGN). 자리는 손으로 찍지 않고 군집 기준점 둘레에 촘촘히 채운다(pack)
//   → node tools/town_layout_build.mjs 가 town_layout_gen.js 로 굳힌다(화면은 계산 없이 읽기만)
// - 직사각형 색 판 없음: 바닥 · 밭 · 꽃밭은 모두 물결 둥근 모양(blobShape)
// - 곡선 길 · 광장: 큰길은 data/town.js 곡선, 구역 샛길은 한 번 굽고, 광장 · 연못 둘레 길은 둥글다
// - 크기 위계 건물 > 나무 > 소품 > 꽃(땅 그림)
// - 같은 에셋은 마을 전체에서 3번까지(어느 줌의 한 화면에서도 3번을 넘지 않는다)
// - 빈 땅(아무것도 없는 잔디 · 흙)은 땅 조각마다 15% 이하: 남는 자리는 꽃밭 · 클로버 · 허브 밭(PAINT.meadows)으로 채운다
// 순수 데이터 · 계산(three · DOM 없음).
import { TOWN_PROPS } from './town_content.js';
import { PROP_SUPERSEDED_BY } from './town_supersede.js';
import { SHOP_BUILDINGS, SHOP_OF_GLB } from './town_hyper3d.js';
import { NODES, ROADS, MAIN_NODES } from './town.js';
import { LAYOUT_ITEMS, MEADOWS } from './town_layout_gen.js';

/** 잔디 섬: 위 평면 y = 0, 옆면 흙 높이 h */
export const PLATEAU = { x0: -35, z0: -18, x1: 35, z1: 24, h: 2.4 };

/** 땅 조각: 구역 id → [x0, z0, x1, z1] (곡선 큰길 띠 z 0 ~ 6 · 남쪽 길 띠 x 0 ~ 6 은 어느 땅에도 안 든다 — 늘 보임) */
export const PLOTS = {
  farm: [-35, -18, -16.5, 0],
  bakery: [-16.5, -18, -3.5, -5], front: [-16.5, -5, -3.5, 0],
  lot: [-3.5, -18, 6, 0],
  plaza: [6, -18, 19, 0],
  shops: [19, -18, 35, 0],
  station: [-35, 6, -20, 24],
  park: [-20, 6, 0, 24],
  homes: [6, 6, 35, 24],
};

/** 땅 조각 사이 큰길 띠(누구 땅도 아니지만 늘 보인다). 꽃밭으로 채우는 자리 — 12-16 검수 '길가 넓은 빈 잔디' */
export const ROADSIDE = { side_n: [-35, 0, 35, 6], side_c: [0, 6, 6, 24] };
export const isRoadside = (zone) => zone in ROADSIDE;

/** 해 방향(그림자가 지는 쪽, 땅 위 단위 벡터): 마을 해(ui/town.js sun (-18, 30, 14)) 반대 → 동북동 */
export const SHADOW_DIR = (() => { const x = 18, z = -14, d = Math.hypot(x, z); return [x / d, z / d]; })();

/** 나무로 쓰는 그림: 스티커(2D 판) · GLB(구름 모양 잎). 녹색 공 모양 GLB(hamlet_round_tree · hamlet_flower_tree)는 쓰지 않는다 */
export const TREE_STICKERS = ['apple_tree', 'cherry_blossom_tree', 'twin_trees', 'bamboo'];
export const TREE_GLBS = ['ground_maple_tree', 'ground_cherry_tree', 'ground_pine_trees', 'ground_blossom_tree', 'ground_bamboo_grove'];
export const BANNED_TREES = ['hamlet_round_tree', 'hamlet_flower_tree', 'ground_apple_tree', 'ground_shade_tree', 'hamlet_fruit_tree'];
/** 건물(크기 위계 맨 위): 땅 설계 GLB 중 집 · 가게 · 역 · 풍차 · 등대 + 바닥 교체 건물 */
export const BUILDING_IDS = new Set(['bakery_building', 'shops_milk_shop', 'hamlet_jam_cottage', 'hamlet_tiny_cottage', 'hamlet_green_roof_bakery', 'hamlet_cupcake_lighthouse',
  'hamlet_cat_lighthouse', 'hamlet_strawberry_windmill', 'hamlet_bakery_market', 'hamlet_milk_kiosk', 'hamlet_waffle_bookshop', 'hamlet_muffin_station', 'hamlet_cream_windmill',
  ...Object.values(SHOP_BUILDINGS).map((b) => b.glb)]); // 12-16 가게 해금 건물 6(Hyper3D)

/** 땅 그림(game/town_paint.js): 구역 바닥 모양 · 곡선 길 · 연못 · 밀밭. 꽃밭(meadows)은 빈 땅을 재서 채운다(아래). 좌표는 땅 단위 */
export const PAINT = {
  /** 구역 바닥(물결 둥근 모양 + 가장자리 꽃): [구역, 재질, 가운데 x, z, 반폭, 반깊이] */
  floors: [
    ['front', 'deck', -9.8, -2.5, 5.6, 2.15],
    ['plaza', 'paving', 12.5, -7.7, 4.7, 4.6],
    ['shops', 'stone', 25.6, -4.0, 6.4, 2.9], // 12-16 검수: 분홍 벽돌 판이 직사각형 색 패치로 보임 → 큰길과 같은 크림 돌 · 덜 각진 모양(stone 2.2)
    ['lot', 'paving', 1.0, -8.0, 4.0, 4.6],
    ['station', 'slate', -27.0, 10.4, 4.4, 3.2],
  ],
  /** 곡선 길(흙 · 돌): [구역, 재질, 폭, [[x, z] …], 닫힘] — 점을 매끈하게 잇는다 */
  paths: [
    ['park', 'dirt', 1.4, [[-11.6, 10.8], [-7.6, 11.6], [-5.6, 15.3], [-7.6, 19.0], [-11.6, 19.8], [-15.8, 19.0], [-17.4, 15.3], [-15.8, 11.6]], true],
    ['park', 'dirt', 1.4, [[-2.6, 13.5], [-4.2, 14.0], [-5.6, 14.9]]],
    ['homes', 'stone', 1.3, [[8.7, 13.5], [12.5, 14.6], [16.5, 14.0], [20.5, 15.1], [24.5, 14.3], [28.5, 15.1], [33.4, 14.5]]],
    ['farm', 'dirt', 1.2, [[-22, -2.2], [-21.4, -4.6], [-22.2, -7.2], [-22.8, -8.4]]],
    ['station', 'stone', 1.3, [[-26, 8.6], [-26.6, 10.2], [-27.4, 11.0]]],
  ],
  /** 연못 [구역, x, z, 반지름 x, 반지름 z] */
  ponds: [['park', -11.6, 15.3, 3.3, 2.3]],
  /** 밀밭 [구역, 가운데 x, z, 반폭, 반깊이] — 물결 둥근 밭 안에 줄 무늬 */
  wheat: [['farm', -30.0, -10.0, 3.6, 4.4]],
  /** 꽃밭 · 클로버 · 허브(빈 땅 채움): [구역, 종류, x, z, 반폭, 반깊이, 씨앗] — data/town_design.js 가 재서 만든 값(town_layout_gen.js) */
  meadows: MEADOWS,
};

// ───────── 모양 · 거리 ─────────
export function rng(seed) { let h = seed >>> 0 || 1; return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; }; }
/**
 * 물결 둥근 모양(초타원 + 잔물결)의 꼭짓점: 가운데 (cx, cz), 반폭 rx · 반깊이 rz (같은 단위로 돌려준다).
 * sharp 2 = 타원, 클수록 네모에 가깝다 — 합격 기준상 2.6 을 넘기지 않는다(tools/town_layout.test.mjs 가 넓이/상자 비율로 잰다)
 */
export function blobShape(seed, cx, cz, rx, rz, wob = 0.07, n = 28, sharp = 2) {
  const r = rng(seed), ph = [r() * 6, r() * 6, r() * 6], e = 2 / sharp;
  return [...Array(n)].map((_, i) => {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const k = 1 + wob * (Math.sin(a * 3 + ph[0]) * 0.6 + Math.sin(a * 5 + ph[1]) * 0.3 + Math.sin(a * 7 + ph[2]) * 0.2);
    return [cx + Math.sign(c) * Math.abs(c) ** e * rx * k, cz + Math.sign(s) * Math.abs(s) ** e * rz * k];
  });
}
export const FLOOR_SHARP = { paving: 2, deck: 2.4, brick: 2.4, slate: 2.4, dirt: 2.2, stone: 2.2 };
export const inPoly = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
export const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); return Math.hypot(x - ax - dx * k, z - az - dz * k); };
export const lineDist = (pts, x, z, closed = false) => { let d = Infinity; const n = pts.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n]; d = Math.min(d, segDist(x, z, ax, az, bx, bz)); } return d; };
/** 구역 샛길(큰길 노드끼리가 아닌 길) 선분 */
export const SPUR_SEGS = ROADS.filter(([a, c]) => !(MAIN_NODES.has(a) && MAIN_NODES.has(c))).map(([a, c]) => [...NODES[a], ...NODES[c]]);
export const SPUR_W = 1.6;
export const floorShape = ([zone, kind, cx, cz, rx, rz]) => blobShape(Math.round(cx * 7 + cz * 13) + 101, cx, cz, rx, rz, 0.06, 36, FLOOR_SHARP[kind] || 2);
export const fieldShape = ([, cx, cz, rx, rz]) => blobShape(Math.round(cx * 5 + cz * 11) + 77, cx, cz, rx, rz, 0.08, 32, 2.4);
export const pondShape = ([, cx, cz, rx, rz]) => blobShape(Math.round(cx * 3 + cz * 17) + 55, cx, cz, rx, rz, 0.08, 30, 2);

/** [구역, 종류, x, z, 반폭, 반깊이, 씨앗] */
export const meadowShape = ([, , x, z, rx, rz, seed]) => blobShape(seed, x, z, rx, rz, 0.16, 22, 2);

/** 설계를 채운 결과: 그려지는 모든 것(가장 붐비는 상태 기준 — 단계 소품이 덜 섰으면 그만큼 빈다) */
export const LAYOUT = LAYOUT_ITEMS;
/** 구역 단계 소품 자리: id → [x, z, rot] (data/town_content.js TOWN_PROPS.at 대신, game/town_layer.js 가 덮어쓴다) */
export const PROP_AT = Object.fromEntries(LAYOUT.filter((i) => i.kind === 'prop').map((i) => [i.id, [i.x, i.z, i.rot || 0]]));
// 갈아 끼우는 소품(data/town_content.js PROP_SUPERSEDED_BY — 마당 벤치 → 빵 모양 벤치 · 우유병 가로등 → 잼 병 가로등)은 앞 단계 소품 자리에 선다
for (const [old, nu] of Object.entries(PROP_SUPERSEDED_BY)) if (!PROP_AT[nu] && PROP_AT[old]) PROP_AT[nu] = PROP_AT[old];
export const propAt = (id) => PROP_AT[id] || TOWN_PROPS[id]?.at;

/** 땅 설계 GLB: [구역, id, x, z, 회전, 크기 배율, cond] — 건물 · 큰 소품 · GLB 나무 */
export const PLOT_GLB = LAYOUT.filter((i) => i.s && (i.kind !== 'tree' || !TREE_STICKERS.includes(i.id)) && i.kind !== 'prop').map((i) => [i.zone, i.id, i.x, i.z, i.rot || 0, +i.s.toFixed(3), i.cond]);
/** 나무(2D 스티커 판): [구역, 스티커, x, z, 높이] */
export const PLOT_TREES = LAYOUT.filter((i) => i.kind === 'tree' && TREE_STICKERS.includes(i.id)).map((i) => [i.zone, i.id, i.x, i.z, i.h]);
/** 작은 2D 소품(스티커 판): [구역, 스티커, x, z, 높이, cond] */
export const PLOT_BB = LAYOUT.filter((i) => i.kind === 'bb').map((i) => [i.zone, i.id, i.x, i.z, i.h, i.cond]);

// ───────── 지금 상태에서 그릴 것 ─────────
/** cond 판정: shopLv 가게 단계 · plazaStage · shopsStage 구역 단계(data/town_content.js zoneStage)
 *  milkShop · fountain: 그 바닥 교체 건물이 실제로 서 있는가(GLB 가 준비됐는가 — game/town_layer.js plotState).
 *  안 주면 단계만 본다. 건물 GLB 가 아직 없는데 단계만 보고 대체 건물을 치우면 땅 중심이 빈 바닥만 남는다 */
const condOK = (cond, { shopLv = 1, plazaStage = -1, shopsStage = -1, milkShop = shopsStage >= 1, fountain = plazaStage >= 1, stages = {}, rival = false } = {}, zone) => !cond
  // 'rival': 옆 가게 라이벌 오픈 이벤트 기간(+여운)에만 서는 마롱의 마카롱 살롱 가판(data/rival_event.js)
  || (cond === 'rival' && rival)
  || (cond === 'annex' && shopLv > 1) || (cond === 'emptyLot' && shopLv <= 1) || (cond === 'noMilkShop' && !milkShop) || (cond === 'noFountain' && !fountain)
  // 'before:N': 그 땅 구역 단계가 N 보다 낮을 때만(구역 단계 소품이 군집을 채우기 전의 자리 지킴이). 단계를 모르면 선다
  || (cond.startsWith('before:') && !((stages[zone] ?? -1) >= +cond.slice(7)));
/** 별관 크기: 가게 단계마다 조금씩 커진다(높이 4.2 → 5.1 — 둘레 나무 4.5 의 0.9 ~ 1.1 배) */
export const annexScale = (shopLv) => Math.min(2.3, 1.9 + 0.1 * Math.max(0, shopLv - 2));
/** 지금 그릴 땅 설계 GLB(내 땅 · 조건) */
export function plotGLBState(owned, st = {}) {
  const open = st.openShops; // 상점가 가게 여섯은 마을 레벨로 열린다(data/town_deco.js TOWN_SHOPS). 안 열린 가게 자리는 노점(closed) 또는 '공사 예정' 팻말(#104 규칙)
  return plotItems(PLOT_GLB, owned).filter((e) => condOK(e[6], st, e[0])).map((e) => {
    if (e[6] === 'annex') return [e[0], e[1], e[2], e[3], e[4], annexScale(st.shopLv || 1), e[6]];
    const shop = SHOP_OF_GLB[e[1]];
    if (shop && open && !open.includes(shop)) {
      const closed = SHOP_BUILDINGS[shop].closed;
      return closed ? [e[0], closed[0], e[2], e[3], e[4], closed[1], e[6]] : [e[0], 'hamlet_wood_signpost', e[2], e[3] + 0.6, 0.3, 1.3, e[6]];
    }
    return e;
  });
}
/**
 * 상점가 가게 자리(12-16 가게 해금 건물 6 — Hyper3D): 땅 설계(data/town_design.js)에 가게 건물 GLB 가 놓인 자리 → 가게(data/town_deco.js TOWN_SHOPS id).
 * 땅 중심(우유 가게 · 우유 노점)은 가게와 상관없이 늘 선다 — 상점가 땅을 산 순간부터 중심이 비지 않는다.
 * 꽃집(Lv.3 — 상점가 땅과 함께) · 서점(Lv.9) · 우체국(Lv.11)은 앞줄 노점 자리라 열리기 전엔 예전 노점 · 수레가, 잡화점(Lv.5) · 카페(Lv.7) · 약국(Lv.13)은 팻말이 선다
 */
export const SHOP_SLOTS = SHOP_OF_GLB;
/** 가게 이름표 자리(ui/town.js): 가게 → [x, z] — 땅 설계(LAYOUT)에서 읽는다 */
export const SHOP_TAG_AT = Object.fromEntries(Object.entries(SHOP_SLOTS).map(([id, shop]) => [shop, LAYOUT.find((i) => i.id === id)]).filter(([, i]) => i).map(([shop, i]) => [shop, [i.x, i.z]]));
/** 라이벌 가판 이름표 자리(ui/town.js) — 땅 설계에서 cond 'rival' 인 것 */
export const RIVAL_STALL_AT = (() => { const i = LAYOUT.find((q) => q.cond === 'rival'); return i ? [i.x, i.z] : null; })();
/** 2D 소품: 확장 예정지 공사 상자 · 팻말은 빈터(가게 1단계)일 때만 */
export const plotBBState = (owned, st = {}) => plotItems(PLOT_BB, owned).filter((e) => condOK(e[5], st, e[0]));

/** 잠긴 땅: 아직 안 산 땅 조각(빵집 자리는 문 앞 마당을 가지면 내 땅) */
export const lockedPlots = (owned) => Object.keys(PLOTS).filter((id) => !owned.includes(id) && !(id === 'bakery' && owned.includes('front')));
/**
 * 잠긴 땅 미리보기(12-17 검수 '잠긴 땅이 넓은 빈 잔디'): 잠긴 땅마다 그 땅을 지금 샀을 때(stageOf(땅) = 그때 구역 단계, 기본 0) 서는 건물 · 나무 · 소품.
 * 화면(game/town_scene.js)은 이것을 안개 너머로 흐리게 세운다 — 잠긴 땅도 빈 덤불 판이 아니라 앞으로 열릴 마을이 비쳐 보인다.
 * st = game/town_layer.js plotState 값(가게가 안 열린 자리는 '공사 예정' 팻말 그대로 — 사고 나서 바뀌는 것이 없게)
 * @returns {{ glb: Array, bb: Array<[zone, name, x, z, h]> }} glb = plotGLBState 꼴, bb = 2D 나무 + 소품
 */
export function plotPreview(locked, st = {}, stageOf = () => 0) {
  const stages = { ...st.stages, ...Object.fromEntries(locked.map((z) => [z, Math.max(0, stageOf(z))])) }, pst = { ...st, stages };
  const inL = ([zone]) => zone && locked.includes(zone);
  return { glb: plotGLBState(locked, pst).filter(inL), bb: [...PLOT_TREES.filter(inL), ...plotBBState(locked, pst).filter(inL)].map(([z, n, x, zz, h]) => [z, n, x, zz, h]) };
}

/** 지금 그릴 것만: 내 땅(owned) 구역 것 + 구역 없는 것 */
export const plotItems = (list, owned) => list.filter(([zone]) => !zone || owned.includes(zone));

/** 내 땅 상자(카메라 패닝 범위): 가진 땅 조각들의 합 + 큰길 */
export function ownedBox(owned) {
  const rs = owned.map((id) => PLOTS[id]).filter(Boolean);
  const x0 = Math.min(...rs.map((r) => r[0])), z0 = Math.min(...rs.map((r) => r[1])), x1 = Math.max(...rs.map((r) => r[2])), z1 = Math.max(...rs.map((r) => r[3]));
  return { x0, z0, x1, z1: Math.max(z1, 6) };
}
