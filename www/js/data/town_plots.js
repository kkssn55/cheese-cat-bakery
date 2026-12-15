// 마을 섬 설계(12-15 아이소메트릭 · 땅 넓히기): 마을은 하늘색 배경 위에 떠 있는 잔디 섬(PLATEAU) 하나.
// 섬은 땅 조각(PLOTS) 9개로 나뉘고(큰길 · 남쪽 길은 늘 보인다), 내 땅만 구역이 서고 나머지는 덤불숲 + 안개.
// 땅마다 "설계": 중심 건물 1(3D GLB) + 나무 군집(2D 스티커 판) + 소품 군집. 흩뿌리지 않는다.
//
// 규칙(사용자 합격 기준 12-15):
// - 크기 위계: 건물(높이 3.6 ~ 6.6) > 나무(3.0 ~ 3.6, 가까운 건물 높이의 0.8 ~ 1.0 배) > 소품(0.8 ~ 2.4) > 꽃(땅 그림)
// - 같은 그림(나무 스티커 · GLB)은 한 화면(줌 1)에 3번까지 — tools/town_plots.test.mjs 가 화면을 훑으며 센다
// - 바닥은 직사각형 색 판 없이 잔디 그림 위에 불규칙한 모양(game/town_paint.js)
// - 그림자는 해(서쪽 위 · 남쪽) 반대인 동쪽으로 한 방향
// 순수 데이터(three · DOM 없음).

/** 잔디 섬: 위 평면 y = 0, 옆면 흙 높이 h */
import { roadEdgeZ } from './town.js';
/** 큰길 남쪽 가로등 자리: 물결 길 가장자리에서 0.8 바깥 */
const lampZ = (x) => +(roadEdgeZ(x) + 0.8).toFixed(2);

export const PLATEAU = { x0: -35, z0: -18, x1: 35, z1: 24, h: 2.4 };

/** 땅 조각: 구역 id → [x0, z0, x1, z1] (큰길 z 1 ~ 5 · 남쪽 길 x 1 ~ 5 는 어느 땅에도 안 든다 — 늘 보임) */
export const PLOTS = {
  farm: [-35, -18, -16.5, 1],
  bakery: [-16.5, -18, -3.5, -5], front: [-16.5, -5, -3.5, 1],
  lot: [-3.5, -18, 6, 1],
  plaza: [6, -18, 19, 1],
  shops: [19, -18, 35, 1],
  station: [-35, 5, -20, 24],
  park: [-20, 5, 1, 24],
  homes: [5, 5, 35, 24],
};

/** 해 방향(그림자가 지는 쪽, 땅 위 단위 벡터): 마을 해(ui/town.js sun (-18, 30, 14)) 반대 → 동북동 */
export const SHADOW_DIR = (() => { const x = 18, z = -14, d = Math.hypot(x, z); return [x / d, z / d]; })();

/**
 * 중심 건물 · 큰 소품(GLB, data/town_content.js TOWN_HAMLET_GLB 슬롯): [구역, id, x, z, 회전, 크기 배율]
 * 건물은 높이 3.3 ~ 4.6 이 되게 배율을 준다(베이커리 6.6 이 가장 큼).
 */
export const PLOT_GLB = [
  // 문 앞 마당: 파라솔 테라스 둘 · 입간판 · 화분 둘(베이커리 정면 양옆)
  ['front', 'hamlet_picnic_umbrella', -12.9, -3.1, 0, 1.45],
  ['front', 'hamlet_picnic_umbrella', -6.1, -3.1, 0.4, 1.35],
  ['front', 'hamlet_bakery_sign', -7.7, -0.7, -0.3, 1.1],
  ['front', 'hamlet_topiary_pots', -14.9, -4.6, 0, 1.25],
  ['front', 'hamlet_topiary_pots', -4.1, -4.6, 0, 1.2],
  // 재료 농장: 닭장 헛간(중심) + 짚단 · 텃밭 · 물 펌프 군집, 밀밭은 땅 그림
  ['farm', 'hamlet_cream_windmill', -20.0, -10.4, -0.3, 1.6],
  ['farm', 'hamlet_hay_bale', -18.4, -12.9, 0.5, 1.3],
  ['farm', 'hamlet_veg_garden', -32.2, -4.6, 0, 1.5],
  ['farm', 'hamlet_water_pump', -19.0, -7.3, 0.2, 1.25],
  // 확장 예정지(가게 1단계 = 빈터): 짚단 · 손수레 군집 — 별관은 ui/town.js 가 가게 단계에 맞춰 세운다
  ['lot', 'hamlet_flower_wheelbarrow', 3.4, -10.6, 0.6, 1.3],
  // 분수 광장: 정원 분수(중심, 1단계 고양이 발바닥 분수가 오면 그쪽) — 벤치 · 가로등 셋은 서로 다른 모양
  ['plaza', 'hamlet_cheese_block_bench', 12.5, -12.0, 0, 1.4],
  ['plaza', 'hamlet_croissant_lamp', 16.9, -6.6, 0, 1.25],
  ['plaza', 'hamlet_baguette_lamp', 7.9, -5.6, 0, 1.3],
  // 상점가: 가게 셋(줄무늬 꽃 노점 · 우유 가판 · 와플 책방)
  ['shops', 'hamlet_bread_stall', 21.5, -8.8, 0, 2.0], // 꽃집: 빵 장터 노점 소형본은 지붕이 깨져 보여(QA) 줄무늬 노점 + 꽃 수레
  ['shops', 'hamlet_flower_cart', 19.6, -7.0, 0.5, 1.2],
  ['shops', 'hamlet_milk_kiosk', 25.6, -8.8, 0, 1.8],
  ['shops', 'hamlet_waffle_bookshop', 29.7, -8.8, 0, 1.68],
  // 정류장: 머핀 역사(중심)
  ['station', 'hamlet_muffin_station', -25.0, 12.0, 0, 2.0],
  // 냥냥 공원: 버터 다리(연못 위) — 놀이기구는 구역 단계 소품
  ['park', 'hamlet_butter_bridge', -13.5, 18.3, Math.PI / 2, 1.4],
  // 이웃 마을: 집 여섯 채(모두 다른 집)
  ['homes', 'hamlet_jam_cottage', 10.5, 10.0, 0, 1.95],
  ['homes', 'hamlet_tiny_cottage', 18.0, 10.0, 0, 2.05],
  ['homes', 'hamlet_green_roof_bakery', 25.5, 10.0, 0, 1.75],
  ['homes', 'hamlet_cupcake_lighthouse', 10.5, 16.8, 0, 1.85],
  ['homes', 'hamlet_honeycomb_cottage', 18.0, 16.8, 0, 2.35], // 고양이 귀 등대는 무텍스처(QA 불합격) → 꿀벌집 오두막
  ['homes', 'hamlet_strawberry_windmill', 25.5, 16.8, 0, 1.65],
  // 큰길 남쪽 가로등: 땅마다 하나씩, 모양 번갈아(같은 모양 한 화면 3개 이하) — 물결 길 가장자리 바로 바깥(lampZ)
  ['station', 'hamlet_street_lamp', -29.5, lampZ(-29.5), 0, 1.25],
  ['park', 'hamlet_pot_lamp', -16.0, lampZ(-16.0), 0, 1.15],
  ['homes', 'hamlet_jam_jar_lamp', 11.0, lampZ(11.0), 0, 1.15],
  ['homes', 'hamlet_street_lamp', 25.0, lampZ(25.0), 0, 1.25],
];

/**
 * 땅 설계 건물의 실제 높이(실빌드 Box3 실측, ui/town.js townSizes — 12-15): [구역, x, z, 높이]. 나무 높이 검사(가까운 건물의 0.8 ~ 1.2 배)에 쓴다.
 * 확장 예정지 별관(가게 단계마다 자람, 최대 5.68)은 단계에 따라 없을 수 있어 가장 큰 단계로 본다.
 */
export const PLOT_BUILDING_H = [
  ['bakery', -9.5, -8.95, 6.6], ['farm', -20.0, -10.4, 4.16], ['lot', 1.0, -7.8, 5.68],
  ['shops', 21.5, -8.8, 3.69], ['shops', 25.6, -8.8, 3.59], ['shops', 29.7, -8.8, 4.02], ['station', -25.0, 12.0, 3.99],
  ['homes', 10.5, 10.0, 4.26], ['homes', 18.0, 10.0, 4.1], ['homes', 25.5, 10.0, 4.19], ['homes', 10.5, 16.8, 4.41], ['homes', 18.0, 16.8, 4.16], ['homes', 25.5, 16.8, 4.29],
];

/** 나무(2D 스티커 판): [구역(null = 늘 보임), 스티커, x, z, 높이]. 군집 = 서로 다른 나무 2 ~ 3그루. 높이 = 같은 땅(없으면 10 단위 안) 가까운 건물의 0.8 ~ 1.2 배 */
export const PLOT_TREES = [
  // 시작 땅: 베이커리 서쪽 · 동쪽 어깨
  ['bakery', 'cherry_blossom_tree', -15.6, -13.6, 5.6], // 서쪽 어깨 나무 하나(둘이면 넓은 화면에서 같은 나무가 넘침)
  ['bakery', 'twin_trees', -3.9, -13.9, 5.5],
  // 농장: 나무 대신 밀밭 · 풍차 · 텃밭(한 화면 같은 나무 3번 규칙 — 가장 멀리 본 넓은 폰 화면에서 서쪽 나무가 넘쳤다)
  // 확장 예정지 뒤
  ['lot', 'apple_tree', -1.6, -15.6, 5.3],
  // 광장 뒤
  ['plaza', 'ground_pine_trees', 10.0, -15.4, 3.21], ['plaza', 'cherry_blossom_tree', 17.4, -16.4, 3.27],
  // 상점가 뒤
  ['shops', 'ground_pine_trees', 20.6, -15.6, 3.39], ['shops', 'twin_trees', 24.2, -16.0, 3.3], ['shops', 'apple_tree', 28.2, -15.4, 3.5],
  // 정류장: 대나무 숲 + 남쪽 군집
  ['station', 'bamboo', -33.4, 7.6, 3.4], ['station', 'bamboo', -33.0, 10.4, 3.3],
  ['station', 'apple_tree', -30.6, 19.8, 3.4], ['station', 'bamboo', -27.4, 21.0, 3.5], ['station', 'twin_trees', -24.0, 19.6, 3.6],
  // 공원 남쪽 가장자리
  ['park', 'ground_pine_trees', -11.6, 21.8, 3.5], ['park', 'cherry_blossom_tree', -8.0, 22.2, 3.16],
  // 이웃 마을 집 사이 · 남쪽
  ['homes', 'apple_tree', 20.4, 20.0, 3.5], ['homes', 'cherry_blossom_tree', 28.0, 19.8, 3.6],
];

/** 3D 나무 GLB 의 원래 높이(data/town_content.js TOWN_GROUND_GLB.h — 순환 import 를 피해 사본). 2D 나무 스티커가 3종뿐이라 한 화면 3번 규칙을 지키려고 원뿔 소나무만 섞는다 */
export const TREE_GLB_H = { ground_pine_trees: 1.63 }; // 둥근 3D 나무(벚나무 · 단풍 · 사과)는 큰 덩어리 구체로 보여 안 쓴다(12-15 합격 기준 a)
/** 2D 판으로 그리는 나무만 */
export const treeSprites = (list) => list.filter(([, id]) => !TREE_GLB_H[id]);

/** 작은 2D 소품(스티커 판): [구역, 스티커, x, z, 높이] — 군집 곁 장식 */
export const PLOT_BB = [
  ['lot', 'storage_boxes', -0.8, -9.6, 1.3], ['lot', 'wood_sign', 1.8, -9.2, 1.4],
  ['park', 'park_bench', -9.4, 18.6, 1.1],
  ['station', 'signpost', -22.2, 9.4, 1.6],
];

/** 땅 그림(game/town_paint.js): 구역 바닥 모양 · 곡선 길 · 연못 · 밀밭 · 꽃밭. 좌표는 땅 단위 */
export const PAINT = {
  /** 구역 바닥(불규칙 둥근 모양 + 가장자리 꽃): [구역, 재질, 가운데 x, z, 반폭, 반깊이] */
  floors: [
    ['front', 'deck', -9.5, -2.2, 5.2, 2.6],
    ['plaza', 'paving', 12.5, -7.5, 5.6, 5.4],
    ['shops', 'brick', 25.5, -4.6, 5.6, 2.6],
    ['lot', 'stone', 1.0, -7.2, 3.6, 4.4], // 자갈 마당(맨흙 아님)
    ['station', 'slate', -26.0, 9.6, 4.6, 3.4],
  ],
  /** 곡선 길(흙 · 돌): [구역, 재질, 폭, [[x, z] …]] — 점을 매끈하게 잇는다 */
  paths: [
    ['park', 'dirt', 1.5, [[-2.5, 13.5], [-6.5, 11.2], [-11.5, 11.0], [-16.8, 13.2], [-17.6, 16.8], [-14.8, 20.2], [-10.2, 20.4], [-7.0, 18.0], [-5.2, 15.2], [-2.5, 13.5]]],
    ['homes', 'stone', 1.4, [[8.5, 13.5], [12.0, 13.3], [15.0, 13.9], [18.5, 13.4], [22.0, 13.8], [25.5, 13.3], [29.5, 13.6]]],
    ['farm', 'dirt', 1.3, [[-22, -2.6], [-22.4, -5.0], [-21.0, -7.6], [-20.2, -8.4]]],
    ['station', 'stone', 1.4, [[-26, 8], [-25.4, 9.4], [-25.0, 10.0]]],
  ],
  /** 연못 [구역, x, z, 반지름 x, 반지름 z] */
  ponds: [['park', -13.5, 15.6, 3.6, 2.5]],
  /** 밀밭 [구역, x0, z0, x1, z1] — 줄 무늬 밭(가장자리는 물결) */
  wheat: [['farm', -31.0, -13.2, -24.0, -5.8]],
};

/**
 * 지금 상태에 따라 더하는 GLB: 확장 예정지 별관(가게 단계 2 부터, 단계마다 커진다) · 분수 광장 0단계 가운데 정원 분수(1단계부터는 고양이 발바닥 분수).
 * @param owned 내 땅 · shopLv 가게 단계 · plazaStage 광장 단계(data/town_content.js zoneStage)
 */
export function plotGLBState(owned, { shopLv = 1, plazaStage = -1, openShops = null } = {}) {
  // 상점가 가게 셋은 마을 레벨로 열린다(꽃집 → 잡화점 → 카페, data/town_deco.js TOWN_SHOPS). 안 열린 자리는 '공사 예정' 팻말
  const out = plotItems(PLOT_GLB, owned).flatMap((it) => {
    const slot = SHOP_SLOTS[it[1]];
    if (!slot || !openShops || openShops.includes(slot)) return [it];
    return [[it[0], 'hamlet_wood_signpost', it[2], it[3] + 0.6, 0.3, 1.3]];
  });
  // 3D 나무(PLOT_TREES 중 ground_*): 높이 h 가 되게 배율, 같은 나무가 나란히 같은 쪽을 보지 않게 자리마다 돌린다
  for (const [zone, id, x, z, h] of plotItems(PLOT_TREES, owned)) if (TREE_GLB_H[id]) out.push([zone, id, x, z, (x * 1.7 + z) % (Math.PI * 2), +(h / TREE_GLB_H[id]).toFixed(3)]);
  if (owned.includes('lot') && shopLv > 1) out.push(['lot', 'hamlet_jam_cottage', 1.0, -7.8, 0, Math.min(2.6, 1.6 + 0.25 * (shopLv - 1))]);
  if (owned.includes('plaza') && plazaStage < 1) out.push(['plaza', 'hamlet_garden_fountain', 12.5, -7.5, 0, 2.0]);
  return out;
}
/** 상점가 가게 자리 GLB → 가게(data/town_deco.js TOWN_SHOPS id) */
export const SHOP_SLOTS = { hamlet_bread_stall: 'flower', hamlet_milk_kiosk: 'general', hamlet_waffle_bookshop: 'cafe' };
/** 2D 소품: 확장 예정지 공사 상자 · 팻말은 빈터(가게 1단계)일 때만 */
export const plotBBState = (owned, { shopLv = 1 } = {}) => plotItems(PLOT_BB, owned).filter(([z]) => z !== 'lot' || shopLv <= 1);

/** 지금 그릴 것만: 내 땅(owned) 구역 것 + 구역 없는 것 */
export const plotItems = (list, owned) => list.filter(([zone]) => !zone || owned.includes(zone));

/** 내 땅 상자(카메라 패닝 범위): 가진 땅 조각들의 합 + 큰길 */
export function ownedBox(owned) {
  const rs = owned.map((id) => PLOTS[id]).filter(Boolean);
  const x0 = Math.min(...rs.map((r) => r[0])), z0 = Math.min(...rs.map((r) => r[1])), x1 = Math.max(...rs.map((r) => r[2])), z1 = Math.max(...rs.map((r) => r[3]));
  return { x0, z0, x1, z1: Math.max(z1, 5) };
}
