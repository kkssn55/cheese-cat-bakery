// 마을 꾸미기 상점 카탈로그(12-15): 마을에 놓는 3D 장식 목록 · 분류 · 세트 · 값 · 해금 · 오늘의 추천. 순수 데이터(three · DOM 없음).
// 규칙(사기 · 놓기 · 세트 보상 · 아름다움)은 core/deco.js, 화면은 ui/deco_shop.js · ui/deco_edit.js.
// 값 조정은 여기서만(AGENTS.md 3.3: 가격표는 코드가 기준, 문서가 따라간다).
//
// 장르 관례(마을 꾸미기)에서 따온 진행 · BM — 그림 · UI 는 우리 것:
//  - 코인 장식은 가게 단계(shopLv)를 올릴수록 열린다: 단계마다 그 무렵 수입에 맞는 값(가게 확장 값 1,200 · 6,000 · 25,000 · 80,000 사이).
//  - 젤리 장식(3D 렌더 프리미엄)은 처음부터 열려 있다. 뽑기 없음, 값은 늘 미리 보인다. 일부는 코인 · 젤리 어느 쪽으로나 산다.
//  - 오늘의 추천: 날마다 3개(코인 2 · 젤리 1), 코인은 30% · 젤리는 20% 싸다. 날짜로 정해져 누구에게나 같다(서버 없이도 공정).
//  - 세트: 같은 세트를 모두 놓으면 한 번 보상 + 세트 ★. 아름다움 ★ 합 → 가게 수익 보너스(상한 있음).
import { TOWN_GROUND_GLB, TOWN_HAMLET_GLB } from './town_content.js';

/** 분류 [id, 이름] — 상점 · 보관함 탭 순서 */
export const DECO_CATS = [['green', '꽃 · 정원'], ['rest', '쉼터'], ['light', '조명'], ['stall', '노점 · 건물'], ['cat', '고양이']];

/**
 * 장식: { id, glb(TOWN_HAMLET_GLB · TOWN_GROUND_GLB 슬롯), name, cat, lv(코인 해금 가게 단계, 기본 1), gold?, gems?, star(아름다움), s(놓을 때 크기), set?, rot0?(처음 회전) }
 * gold 와 gems 가 둘 다 있으면 어느 쪽으로나 산다. 젤리 장식의 lv 는 무시(늘 열림).
 */
export const DECO = [
  // 꽃 · 정원
  { id: 'd_shrubs', glb: 'ground_shrub_cluster', name: '동글 관목', cat: 'green', gold: 200, star: 1, s: 1.2 },
  { id: 'd_rose_bush', glb: 'ground_rose_bush', name: '장미 덤불', cat: 'green', gold: 250, star: 2, s: 1.2, set: 'flower_road' },
  { id: 'd_tulip_bed', glb: 'hamlet_tulip_bed', name: '튤립 돌 화단', cat: 'green', gold: 300, star: 2, s: 1.2, set: 'flower_road' },
  { id: 'd_sunflowers', glb: 'hamlet_sunflowers', name: '해바라기 무리', cat: 'green', gold: 400, star: 3, s: 1.3, set: 'flower_road' },
  { id: 'd_flower_bed', glb: 'ground_flower_bed', name: '둥근 꽃밭', cat: 'green', lv: 2, gold: 600, star: 3, s: 1.2, set: 'flower_road' },
  { id: 'd_teacup_planter', glb: 'hamlet_teacup_planter', name: '찻잔 화분', cat: 'green', lv: 2, gold: 700, star: 3, s: 1.3 },
  { id: 'd_topiary', glb: 'hamlet_topiary_pots', name: '화분 토피어리', cat: 'green', lv: 2, gold: 900, star: 4, s: 1.25 },
  { id: 'd_veg_garden', glb: 'hamlet_veg_garden', name: '작은 텃밭', cat: 'green', lv: 3, gold: 1800, star: 5, s: 1.2 },
  { id: 'd_crescent_bed', glb: 'hamlet_crescent_bed', name: '초승달 돌 화단', cat: 'green', lv: 3, gold: 2000, star: 5, s: 1.1 },
  { id: 'd_flower_cart', glb: 'hamlet_flower_wheelbarrow', name: '꽃 수레', cat: 'green', lv: 3, gold: 2400, star: 6, s: 1.2 },
  { id: 'd_round_tree', glb: 'hamlet_round_tree', name: '동그란 정원수', cat: 'green', lv: 4, gold: 4500, star: 8, s: 1.1 },
  { id: 'd_blossom_tree', glb: 'ground_blossom_tree', name: '어린 벚꽃나무', cat: 'green', lv: 4, gold: 6000, star: 10, s: 1.2 },
  { id: 'd_blossom_topiary', glb: 'hamlet_blossom_topiary', name: '꽃 토피어리 나무', cat: 'green', gems: 40, star: 10, s: 1.1 },
  { id: 'd_flower_arbor', glb: 'hamlet_flower_arbor', name: '등나무 꽃 아치', cat: 'green', gems: 45, star: 11, s: 1.1, set: 'cat_garden' },
  // 쉼터
  { id: 'd_croissant_bench', glb: 'hamlet_croissant_bench', name: '크루아상 벤치', cat: 'rest', gold: 500, star: 2, s: 1.4 },
  { id: 'd_cheese_bench', glb: 'hamlet_cheese_block_bench', name: '치즈 덩어리 벤치', cat: 'rest', lv: 2, gold: 1200, star: 4, s: 1.2 },
  { id: 'd_water_pump', glb: 'hamlet_water_pump', name: '손 펌프', cat: 'rest', lv: 2, gold: 1400, star: 4, s: 1.1 },
  { id: 'd_wooden_swing', glb: 'ground_wooden_swing', name: '나무 그네', cat: 'rest', lv: 3, gold: 2600, star: 6, s: 1.3 },
  { id: 'd_picnic', glb: 'hamlet_picnic_umbrella', name: '파라솔 피크닉 탁자', cat: 'rest', lv: 3, gold: 3000, star: 7, s: 1.2 },
  { id: 'd_honey_well', glb: 'hamlet_honey_well', name: '꿀 막대 우물', cat: 'rest', lv: 3, gold: 5000, gems: 30, star: 9, s: 1.1 },
  { id: 'd_plaza_fountain', glb: 'hamlet_plaza_fountain', name: '옛 광장 분수', cat: 'rest', lv: 4, gold: 12000, gems: 80, star: 16, s: 1.0 },
  { id: 'd_gazebo', glb: 'hamlet_garden_gazebo', name: '정원 정자', cat: 'rest', gems: 90, star: 20, s: 1.0 },
  // 조명
  { id: 'd_lantern_rocks', glb: 'ground_lantern_rocks', name: '돌 두른 석등', cat: 'light', gold: 450, star: 2, s: 1.1 },
  { id: 'd_street_lamp', glb: 'hamlet_street_lamp', name: '마을 가로등', cat: 'light', lv: 2, gold: 800, star: 3, s: 1.0 },
  { id: 'd_pot_lamp', glb: 'hamlet_pot_lamp', name: '화분 걸이 가로등', cat: 'light', lv: 2, gold: 1600, star: 4, s: 0.9 },
  { id: 'd_baguette_lamp', glb: 'hamlet_baguette_lamp', name: '바게트 가로등', cat: 'light', gems: 25, star: 6, s: 0.9, set: 'bakery_street' },
  // 노점 · 건물
  { id: 'd_mailbox', glb: 'hamlet_mailbox', name: '나무 우체통', cat: 'stall', gold: 350, star: 1, s: 1.1 },
  { id: 'd_birdhouse', glb: 'hamlet_birdhouse', name: '새집', cat: 'stall', gold: 550, star: 2, s: 1.0 },
  { id: 'd_milk_crate', glb: 'ground_milk_crate', name: '우유병 나무 상자', cat: 'stall', gold: 600, star: 2, s: 1.1 },
  { id: 'd_bakery_sign', glb: 'hamlet_bakery_sign', name: '빵집 안내판', cat: 'stall', lv: 2, gold: 900, star: 3, s: 1.1, set: 'bakery_street' },
  { id: 'd_beehive', glb: 'hamlet_beehive', name: '꿀벌 통', cat: 'stall', lv: 2, gold: 1800, star: 5, s: 1.0 },
  { id: 'd_clay_oven', glb: 'ground_clay_oven', name: '흙 빵 화덕', cat: 'stall', lv: 3, gold: 2500, star: 6, s: 1.2 },
  { id: 'd_bread_bike', glb: 'hamlet_bread_bicycle', name: '빵 배달 자전거', cat: 'stall', lv: 3, gold: 3200, star: 7, s: 1.1 },
  { id: 'd_stone_oven', glb: 'hamlet_stone_oven', name: '돌 빵 화덕', cat: 'stall', lv: 4, gold: 7000, gems: 40, star: 11, s: 1.0, set: 'bakery_street' },
  { id: 'd_pastry_counter', glb: 'hamlet_pastry_counter', name: '빵 진열대', cat: 'stall', lv: 4, gold: 9000, star: 13, s: 1.1 },
  { id: 'd_tiny_cottage', glb: 'hamlet_tiny_cottage', name: '빨간 지붕 오두막', cat: 'stall', lv: 5, gold: 24000, star: 22, s: 0.9 },
  { id: 'd_pretzel_stand', glb: 'hamlet_pretzel_stand', name: '프레첼 노점', cat: 'stall', gems: 50, star: 12, s: 1.2 },
  { id: 'd_bread_stall', glb: 'hamlet_bread_stall', name: '빵 노점', cat: 'stall', gems: 60, star: 14, s: 1.0, set: 'bakery_street' },
  { id: 'd_donut_fountain', glb: 'hamlet_donut_fountain', name: '도넛 분수', cat: 'stall', gems: 80, star: 18, s: 1.0 },
  { id: 'd_milk_kiosk', glb: 'hamlet_milk_kiosk', name: '우유 가게', cat: 'stall', gems: 110, star: 24, s: 0.9 },
  { id: 'd_carousel', glb: 'hamlet_cinnamon_carousel', name: '시나몬 롤 회전목마', cat: 'stall', gems: 120, star: 26, s: 1.0 },
  // 고양이
  { id: 'd_ceramic_cat', glb: 'hamlet_ceramic_cat_sit', name: '도자기 앉은 고양이', cat: 'cat', lv: 2, gold: 1000, star: 4, s: 1.3 },
  { id: 'd_cat_signpost', glb: 'hamlet_cat_signpost', name: '고양이 이정표', cat: 'cat', lv: 2, gold: 1600, star: 5, s: 1.0 },
  { id: 'd_cat_tower', glb: 'hamlet_cat_tower', name: '고양이 캣타워', cat: 'cat', lv: 5, gold: 18000, star: 18, s: 1.0 },
  { id: 'd_cat_calico', glb: 'hamlet_cat_calico', name: '삼색 이웃 고양이', cat: 'cat', gems: 30, star: 8, s: 1.4, rot0: Math.PI / 4, set: 'cat_garden' },
  { id: 'd_cat_black', glb: 'hamlet_cat_black', name: '검은 이웃 고양이', cat: 'cat', gems: 30, star: 8, s: 1.4, rot0: Math.PI / 4 },
  { id: 'd_cat_statue', glb: 'hamlet_cat_statue', name: '돌 고양이 석상', cat: 'cat', gems: 35, star: 9, s: 1.1, set: 'cat_garden' },
  { id: 'd_cat_baker', glb: 'hamlet_cat_orange_baker', name: '꼬마 치즈 제빵사', cat: 'cat', gems: 35, star: 9, s: 1.4, set: 'bakery_street' },
  { id: 'd_cat_roof_well', glb: 'hamlet_cat_roof_well', name: '고양이 지붕 우물', cat: 'cat', gems: 55, star: 13, s: 1.0 },
  { id: 'd_cat_arch', glb: 'hamlet_cheese_cat_arch', name: '치즈 고양이 아치', cat: 'cat', gems: 70, star: 16, s: 1.0 },
  { id: 'd_rose_cat_arch', glb: 'hamlet_rose_cat_arch', name: '꽃 고양이 아치', cat: 'cat', gems: 75, star: 17, s: 1.0, set: 'cat_garden' },
];
export const DECO_BY_ID = Object.fromEntries(DECO.map((d) => [d.id, d]));

/** 장식이 쓰는 GLB 슬롯 정의(크기 1) */
export const decoSlot = (d) => TOWN_HAMLET_GLB[d.glb] || TOWN_GROUND_GLB[d.glb] || null;
/** 차지하는 반지름(땅 단위): 슬롯 바닥 크기 × s 의 긴 변 절반에 조금 여유를 뺀 값 — 겹침 검사 · 놓을 자리 원 */
export function decoRadius(d) {
  const f = decoSlot(d)?.foot || [1, 1];
  return Math.round(Math.max(f[0], f[1]) * d.s * 0.45 * 100) / 100;
}
/** 놓았을 때 높이(확인 버튼을 띄울 자리) */
export const decoHeight = (d) => (decoSlot(d)?.h || 1) * d.s;

/** 세트: 모두 놓으면 한 번 보상 + 세트 ★ */
export const DECO_SETS = [
  { id: 'flower_road', name: '꽃길 세트', star: 8, reward: { gold: 1500 } },
  { id: 'cat_garden', name: '고양이 정원 세트', star: 20, reward: { gems: 30 } },
  { id: 'bakery_street', name: '빵집 골목 세트', star: 30, reward: { gems: 50 } },
];
export const DECO_SET_BY_ID = Object.fromEntries(DECO_SETS.map((s) => [s.id, s]));
export const setItems = (id) => DECO.filter((d) => d.set === id).map((d) => d.id);

/** 아름다움 → 가게 수익: ★ 하나에 +0.05%, 최대 +15%(★ 300 — 카탈로그 절반쯤 놓으면 닿는다) */
export const BEAUTY_PER_STAR = 0.0005, BEAUTY_MAX = 0.15;
/** 팔기: 코인 값의 30% 를 돌려준다(젤리로만 사는 장식은 팔 수 없다 — 유료 재화 환전 통로를 만들지 않는다) */
export const SELL_RATE = 0.3;
/** 한 장식을 몇 개까지 가질 수 있나(보관함 + 놓인 것) */
export const DECO_MAX_EACH = 9;
/** 마을에 한 번에 놓을 수 있는 수(그리기 부담 — 장식 하나 = GLB 복제본 하나) */
export const DECO_MAX_PLACED = 60;

// ───────── 오늘의 추천 ─────────
const hash = (n) => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
/** 한국 날짜 기준 날 번호(자정에 바뀐다) */
export const dayNumber = (now = Date.now()) => Math.floor((now + 9 * 3600e3) / 86400e3);
/** 날마다 3개: 코인 장식 2 · 젤리 장식 1. 같은 날이면 늘 같다. 가게 단계와 상관없이 고른다(아직 잠긴 것은 '곧 열림' 으로 보인다) */
export function dailyDeals(day = dayNumber()) {
  const goldPool = DECO.filter((d) => d.gold), gemPool = DECO.filter((d) => d.gems && !d.gold), out = [];
  const take = (pool, k) => { const i = Math.floor(hash(day * 7 + k) * pool.length); out.push(pool.splice(i, 1)[0].id); };
  take([...gemPool], 0);
  const g = [...goldPool];
  take(g, 1); take(g, 2);
  return out;
}
export const DEAL_OFF = { gold: 0.3, gems: 0.2 };
/** 값: { gold, gems, deal } — 오늘의 추천이면 할인. 0 = 그 재화로는 못 산다 */
export function decoPrice(id, day = dayNumber()) {
  const d = DECO_BY_ID[id];
  if (!d) return { gold: 0, gems: 0, deal: false };
  const deal = dailyDeals(day).includes(id);
  return {
    gold: d.gold ? Math.round(d.gold * (deal ? 1 - DEAL_OFF.gold : 1)) : 0,
    gems: d.gems ? Math.round(d.gems * (deal ? 1 - DEAL_OFF.gems : 1)) : 0,
    deal,
  };
}
/** 코인으로 사려면 필요한 가게 단계(젤리로 살 수 있으면 0) */
export const decoLockLv = (d) => (d.gems ? 0 : d.lv || 1);
