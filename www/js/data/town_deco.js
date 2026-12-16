// 마을 꾸미기(12-15 브리프): 3D 장식(GLB)을 사서 내 땅에 직접 놓는다. 순수 데이터 · 규칙(three · DOM 없음).
//
// 장르(마을 꾸미기 게임) 관례를 따른 진행 · BM — 그림 · UI 는 우리 것:
//  - 재화는 셋까지만: 골드(기본 장식 · 땅) · 냥젤리(고급 3D 장식 · 편의, 무과금으로도 모인다) · 시즌 토큰(이벤트 전용).
//    배치 · 이동 · 회전 · 뒤집기 · 보관은 언제나 공짜. 살 장식과 가격을 언제나 미리 볼 수 있다.
//  - 상점 카탈로그(지금 파는 것): 약 70% 골드 / 20% 냥젤리 / 10% 시즌 한정. 매일 추천 3종(할인) · 주간 한정 1종.
//  - 값 티어: 골드 100 ~ 2,000 · 냥젤리 일반 15 ~ 30 · 고급 · 랜드마크 60 ~ 120 · 시즌 한정은 냥젤리 또는 토큰(종료일까지, 사면 영구 소장).
//  - 세트를 모두 놓으면 한 번 보상 + 마을 수입 +1 ~ 3%(전체 상한 SET_BONUS_MAX). 꾸미기 점수 = 세트 완성 + 구역 완성.
//  - 마을 레벨 = 할 일(가게 목표) 경험치 + 꾸미기 점수. 레벨이 오르면 땅을 넓히고(data/town_land.js) 가게(꽃집 → 잡화점 → 카페)가 열리며,
//    가게마다 새 장식 줄(line)이 상점에 들어온다.
//  - 검수(QA): 상품은 3D 렌더 썸네일을 눈으로 본 뒤 합격만 판다(QA_FAIL 은 판매 금지 — 흰 무텍스처 도자기 고양이 등).
// 값 조정은 여기서만(AGENTS.md 3.3: 가격표는 코드가 기준).
import { PLOTS, PLOT_GLB, PLOT_TREES, PLOT_BB, LAYOUT, PAINT, pondShape, fieldShape, inPoly, lineDist } from './town_plots.js';
import { onMainRoad } from './town.js';
import { TOWN_GROUND_GLB, TOWN_HAMLET_GLB } from './town_content.js';
import { H3D_CATALOG, H3D_SEASON_PER_WEEK } from './town_hyper3d.js';

// ───────── 분류 · 가게 줄 ─────────
/** 상점 탭 [id, 이름] */
export const DECO_CATS = [['building', '건물'], ['decor', '장식'], ['nature', '자연'], ['ground', '바닥 · 길'], ['season', '시즌 한정']];
export const SHOP_TABS = [['today', '오늘의 추천'], ...DECO_CATS, ['inv', '보관함']];

/** 마을 레벨에 필요한 누적 경험치(1레벨 = 0) */
export const LEVEL_XP = [0, 60, 150, 280, 450, 650, 900, 1200, 1550, 2000, 2500, 3100, 3800, 4600, 5500];
/** 가게 해금 순서표: 열리면 그 줄(line)의 장식이 상점에 들어온다. 처음부터 열린 줄은 base */
//  가게 해금 건물 6(12-16, Hyper3D): 열리면 상점가에 그 가게 건물이 선다(data/town_hyper3d.js SHOP_BUILDINGS · data/town_plots.js plotGLBState).
//  앞 셋은 장식 줄(line)도 연다. 뒤 셋(서점 · 우체국 · 약국)은 건물만 — 장식 줄은 없다(line null)
export const TOWN_SHOPS = [
  { id: 'flower', name: '꽃집', lv: 3, line: 'flower', desc: '꽃 · 정원 장식이 들어와요' },
  { id: 'general', name: '잡화점', lv: 5, line: 'general', desc: '가로등 · 벤치 · 생활 소품이 들어와요' },
  { id: 'cafe', name: '카페', lv: 7, line: 'cafe', desc: '빵 노점 · 카페 소품이 들어와요' },
  { id: 'bookstore', name: '서점', lv: 9, line: null, desc: '상점가에 고양이 귀 서점이 문을 열어요' },
  { id: 'post', name: '우체국', lv: 11, line: null, desc: '상점가에 고양이 귀 우체국이 문을 열어요' },
  { id: 'pharmacy', name: '약국', lv: 13, line: null, desc: '상점가에 고양이 귀 약국이 문을 열어요' },
];
export const LINE_LV = { base: 1, ...Object.fromEntries(TOWN_SHOPS.filter((s) => s.line).map((s) => [s.line, s.lv])) };
export const LINE_SHOP = Object.fromEntries(TOWN_SHOPS.filter((s) => s.line).map((s) => [s.line, s]));

// ───────── 장식 카탈로그 ─────────
// [id, glb 슬롯, 이름, 분류, 줄, 값, 크기, 세트?]
//  값: 숫자 = 골드 · 'g30' = 냥젤리 30 · 't400' = 시즌 토큰 400 · 'g100|t1500' = 둘 중 하나
//  크기: 양수 = 서 있는 높이(마을 단위) · 음수 = 납작한 바닥 장식의 폭. 크기 위계: 건물 2.2 ~ 3.4 > 나무 3 ~ 3.2 > 소품 0.8 ~ 2.2 > 꽃 · 바닥
const RAW = [
  // 자연 (골드)
  ['n_shrubs', 'ground_shrub_cluster', '동글 관목 셋', 'nature', 'base', 150, 0.9],
  ['n_grass_tuft', 'ground_grass_tuft', '풀 덤불', 'nature', 'base', 100, -1.5],
  ['n_clover', 'ground_clover', '클로버 풀밭', 'nature', 'base', 120, -1.6],
  ['n_round_tree', 'hamlet_round_tree', '동그란 정원수', 'nature', 'base', 1200, 3.2],
  ['n_tulip_bed', 'hamlet_tulip_bed', '튤립 돌 화단', 'nature', 'flower', 400, 0.9, 'flower_road'],
  ['n_flower_bed', 'ground_flower_bed', '둥근 꽃밭', 'nature', 'flower', 350, -1.8, 'flower_road'],
  ['n_rose_bush', 'ground_rose_bush', '장미 덤불', 'nature', 'flower', 450, 0.9, 'flower_road'],
  ['n_sunflowers', 'hamlet_sunflowers', '해바라기 무리', 'nature', 'flower', 500, 1.3],
  ['n_lavender', 'ground_lavender_round', '둥근 라벤더 밭', 'nature', 'flower', 550, 0.8, 'flower_road'],
  ['n_hydrangea', 'hamlet_hydrangea_pink', '분홍 수국', 'nature', 'flower', 600, 0.9],
  ['n_topiary', 'hamlet_topiary_pots', '화분 토피어리', 'nature', 'flower', 800, 1.3],
  ['n_blossom_tree', 'ground_blossom_tree', '어린 벚꽃나무', 'nature', 'flower', 1500, 3.0],
  ['n_veg_garden', 'ground_vegetable_garden', '채소 텃밭', 'nature', 'general', 700, -2.0, 'farm_corner'],
  // 바닥 · 길 (골드)
  ['g_cobble', 'ground_cobble_square', '돌 포장 조각', 'ground', 'base', 100, -1.8],
  ['g_flat_stones', 'ground_flat_stones', '넓적 징검돌', 'ground', 'base', 120, -1.8],
  ['g_stepping', 'ground_stepping_stone', '징검돌 판', 'ground', 'base', 100, -1.8],
  ['g_mossy_path', 'ground_mossy_path', '이끼 돌길 굽이', 'ground', 'base', 180, -1.8],
  ['g_curved_path', 'hamlet_curved_path', '굽은 조약돌 길', 'ground', 'base', 250, -2.0],
  ['g_flower_lane', 'ground_flower_lane', '꽃길 조각', 'ground', 'flower', 300, -1.8, 'flower_road'],
  ['g_picnic_blanket', 'hamlet_picnic_blanket', '체크 피크닉 담요', 'ground', 'cafe', 450, -1.8],
  // 장식 (골드)
  ['d_fence', 'ground_wooden_fence', '나무 울타리', 'decor', 'base', 150, 0.8, 'farm_corner'],
  ['d_white_fence', 'hamlet_white_fence', '흰 울타리', 'decor', 'base', 250, 0.8],
  ['d_mailbox', 'hamlet_mailbox', '나무 우체통', 'decor', 'base', 300, 1.3],
  ['d_birdhouse', 'hamlet_birdhouse', '새집', 'decor', 'base', 350, 1.6],
  ['d_log_bench', 'ground_log_bench', '통나무 벤치', 'decor', 'base', 400, 0.9, 'evening_walk'],
  ['d_wheelbarrow', 'hamlet_flower_wheelbarrow', '꽃 수레', 'decor', 'flower', 700, 1.1, 'farm_corner'],
  ['d_street_lamp', 'hamlet_street_lamp', '마을 가로등', 'decor', 'general', 600, 2.2, 'evening_walk'],
  ['d_pot_lamp', 'hamlet_pot_lamp', '화분 걸이 가로등', 'decor', 'general', 900, 2.1, 'evening_walk'],
  ['d_croissant_bench', 'hamlet_croissant_bench', '크루아상 벤치', 'decor', 'general', 800, 1.0, 'evening_walk'],
  ['d_milk_crate', 'ground_milk_crate', '우유병 나무 상자', 'decor', 'cafe', 300, 0.8, 'bakery_street'],
  // 건물 (골드)
  ['b_chicken_coop', 'hamlet_chicken_coop', '닭장', 'building', 'general', 1800, 2.2, 'farm_corner'],
  ['b_market_stall', 'ground_market_stall', '줄무늬 차양 노점', 'building', 'general', 1600, 2.4],
  ['b_bread_stall', 'hamlet_bread_stall', '빵 노점', 'building', 'cafe', 2000, 3.0, 'bakery_street'],
  ['b_stone_oven', 'hamlet_stone_oven', '돌 빵 화덕', 'building', 'cafe', 1900, 1.8, 'bakery_street'],
  ['b_beehive', 'hamlet_beehive', '꿀벌 통', 'building', 'general', 1100, 1.4],
  // 냥젤리: 일반 15 ~ 30
  ['p_baguette_lamp', 'hamlet_baguette_lamp', '바게트 가로등', 'decor', 'general', 'g15', 2.2, 'bakery_street'],
  ['p_cat_calico', 'hamlet_cat_calico', '삼색 이웃 고양이', 'decor', 'base', 'g20', 0.85, 'cat_garden'],
  ['p_cat_black', 'hamlet_cat_black', '검은 이웃 고양이', 'decor', 'base', 'g20', 0.85, 'cat_garden'],
  ['p_cat_baker', 'hamlet_cat_orange_baker', '꼬마 치즈 제빵사', 'decor', 'cafe', 'g25', 0.9, 'bakery_street'],
  ['p_cat_statue', 'hamlet_cat_statue', '돌 고양이 석상', 'decor', 'flower', 'g30', 1.3, 'cat_garden'],
  // 냥젤리: 고급 · 랜드마크 60 ~ 120
  ['p_flower_arbor', 'hamlet_flower_arbor', '등나무 꽃 아치', 'building', 'flower', 'g60', 2.6, 'cat_garden'],
  ['p_donut_fountain', 'hamlet_donut_fountain', '도넛 분수', 'building', 'general', 'g80', 2.0],
  ['p_gazebo', 'hamlet_garden_gazebo', '정원 정자', 'building', 'flower', 'g90', 3.2],
  ['p_jam_cottage', 'hamlet_jam_cottage', '딸기잼 병 오두막', 'building', 'base', 'g120', 3.4],
  // Hyper3D 건물(12-16): 필수 10종 중 가게 해금 · 시즌 랜드마크에 안 쓴 둘 — 상점에서 늘 파는 고급 건물
  ['p_h3d_hair_salon', 'h3d_hair_salon', '고양이 미용실', 'building', 'base', 'g110', 3.4],
  ['p_h3d_toy_shop', 'h3d_toy_shop', '장난감 가게', 'building', 'base', 'g110', 3.4],
];

/** 주간 한정(주마다 1종, 냥젤리) — 그 주에만 판다. 산 것은 영구 소장 */
const WEEKLY_RAW = [
  ['w_cat_glasses', 'hamlet_cat_calico_glasses', '안경 삼색 고양이', 'decor', 'base', 'g25', 0.85],
  ['w_cat_bow', 'hamlet_cat_black_bow', '리본 검은 고양이', 'decor', 'base', 'g25', 0.8],
  ['w_cat_apron', 'hamlet_cat_white_apron', '앞치마 흰 고양이', 'decor', 'base', 'g25', 0.85],
  ['w_cat_calico_kitten', 'hamlet_cat_calico_kitten', '삼색 아기 고양이', 'decor', 'base', 'g25', 0.8],
];

/**
 * 시즌(분기): 이벤트 토큰 · 한정 장식 5종(상점) + 달마다 냥패스 최종 보상 랜드마크(상점에서 팔지 않음).
 * months: 이 시즌의 달(1 ~ 12). 랜드마크는 그 시즌의 달 순서대로 — 12-16 부터 Hyper3D 건물 12종(data/town_hyper3d.js · docs/HYPER3D_ASSETS.md)
 */
export const SEASONS = [
  { id: 'winter', name: '진저브레드 겨울 축제', token: '눈송이 쿠키', months: [12, 1, 2], items: [
    ['s_gingerbread_stop', 'hamlet_gingerbread_stop', '진저브레드 정류장', 'building', 't900', 2.4],
    ['s_carousel', 'hamlet_cinnamon_carousel', '시나몬 롤 회전목마', 'building', 'g100|t1500', 3.2],
    ['s_cat_scarf', 'hamlet_cat_orange_scarf', '스카프 치즈 고양이', 'decor', 't400', 0.9],
    ['s_croissant_lamp', 'hamlet_croissant_lamp', '크루아상 가로등', 'decor', 't500', 2.2],
    ['s_cat_fluffy', 'hamlet_cat_white_fluffy', '복슬 흰 아기 고양이', 'decor', 't300', 0.85],
  ], landmarks: [['l_h3d_christmas_kiosk', 'h3d_christmas_kiosk', '크리스마스 고양이 빵 노점', 3.4], ['l_h3d_winter_salon', 'h3d_winter_hair_salon', '눈꽃 고양이 미용실', 3.4], ['l_h3d_poinsettia', 'h3d_poinsettia_cottage', '포인세티아 눈 지붕 오두막', 3.4]] },
  { id: 'spring', name: '벚꽃 봄 소풍', token: '벚꽃잎', months: [3, 4, 5], items: [
    ['s_cherry_tree', 'ground_cherry_tree', '벚나무', 'nature', 't700', 3.2],
    ['s_rose_gate', 'hamlet_rose_gate', '장미 정원 문', 'building', 't600', 2.2],
    ['s_blossom_topiary', 'hamlet_blossom_topiary', '꽃 토피어리 나무', 'nature', 't500', 2.6],
    ['s_rose_cat_arch', 'hamlet_rose_cat_arch', '꽃 고양이 아치', 'building', 'g60|t1200', 2.6],
    ['s_tulip_meadow', 'ground_tulip_meadow', '튤립 들판', 'nature', 't300', 0.9],
  ], landmarks: [['l_h3d_blossom_bakery', 'h3d_cherry_blossom_bakery', '벚꽃 빵집', 3.2], ['l_h3d_blossom_kiosk', 'h3d_blossom_kiosk', '벚꽃 고양이 빵 노점', 3.2], ['l_h3d_lavender_bakery', 'h3d_lavender_blossom_bakery', '라벤더 벚꽃 빵집', 3.2]] },
  { id: 'summer', name: '여름 놀이터', token: '조개 사탕', months: [6, 7, 8], items: [
    ['s_cheese_slide', 'hamlet_cheese_slide', '치즈 미끄럼틀', 'building', 't700', 2.0],
    ['s_lily_pond', 'ground_lily_pond', '연잎 작은 연못', 'nature', 't400', -2.2],
    ['s_swing', 'ground_wooden_swing', '나무 그네', 'decor', 't400', 1.6],
    ['s_picnic_umbrella', 'hamlet_picnic_umbrella', '여름 파라솔', 'decor', 't500', 1.35],
    ['s_sunflower_tall', 'hamlet_sunflower_tall', '키 큰 해바라기', 'nature', 'g40|t800', 1.4],
  ], landmarks: [['l_h3d_beach_kiosk', 'h3d_beach_kiosk', '바닷가 고양이 빵 노점', 3.2], ['l_h3d_matcha', 'h3d_matcha_ice_cream', '말차 아이스크림 가게', 3.4], ['l_h3d_orange_cafe', 'h3d_orange_mint_cafe', '오렌지 민트 지붕 카페', 3.4]] },
  { id: 'autumn', name: '단풍 수확제', token: '도토리', months: [9, 10, 11], items: [
    ['s_maple_tree', 'ground_maple_tree', '단풍나무', 'nature', 't700', 3.2],
    ['s_hay_bale', 'hamlet_hay_bale', '건초 더미', 'decor', 't400', 1.1],
    ['s_wheat_plot', 'hamlet_wheat_plot', '밀밭 한 뙈기', 'ground', 't400', -2.0],
    ['s_fruit_tree', 'hamlet_fruit_tree', '열매 마을 나무', 'nature', 'g50|t1000', 3.4],
    ['s_mushroom_ring', 'ground_mushroom_ring', '버섯 고리', 'nature', 't300', -1.8],
  ], landmarks: [['l_h3d_maple_books', 'h3d_maple_book_cottage', '단풍 책 오두막', 3.4], ['l_h3d_halloween', 'h3d_halloween_pumpkin_bakery', '할로윈 호박 빵집', 3.4], ['l_h3d_maple_pumpkin', 'h3d_maple_pumpkin_bakery', '단풍 호박 고양이 빵집', 3.4]] },
];

/**
 * 옛 시즌 랜드마크(12-16 Hyper3D 랜드마크로 바뀌기 전 12종): 이미 받은 세이브의 보관함 · 마을에 그대로 남도록 장식 목록에만 둔다.
 * 냥패스 보상(landmark)도 상점 상품도 아니다(값 'pack' — 상점 목록 catalog 에 안 나온다)
 */
const OLD_LANDMARKS = [
  ['winter', 'l_cookie_clock', 'hamlet_cookie_clock_tower', '쿠키 시계탑', 4.2], ['winter', 'l_cat_tower', 'hamlet_cat_tower', '고양이 캣타워', 3.6], ['winter', 'l_honeycomb', 'hamlet_honeycomb_cottage', '벌집 오두막', 3.4],
  ['spring', 'l_ferris', 'hamlet_macaron_ferris_wheel', '마카롱 관람차', 4.4], ['spring', 'l_greenhouse', 'hamlet_egg_carton_greenhouse', '달걀판 온실', 3.2], ['spring', 'l_flower_tree', 'hamlet_flower_tree', '꽃 정원수', 3.6],
  ['summer', 'l_pancake', 'hamlet_pancake_terrace', '팬케이크 테라스', 3.4], ['summer', 'l_lighthouse', 'hamlet_cupcake_lighthouse', '컵케이크 등대', 4.2], ['summer', 'l_gazebo_red', 'ground_gazebo', '빨간 지붕 정자', 3.2],
  ['autumn', 'l_windmill', 'ground_windmill', '작은 풍차', 3.6], ['autumn', 'l_fruit_stall', 'hamlet_fruit_stall', '과일 노점', 3.0], ['autumn', 'l_jam_stall', 'hamlet_jam_stall', '잼 가게 노점', 3.0],
];

/** 팩 전용(돈으로만, 한 번): 첫 구매 팩 장식 */
const PACK_RAW = [['k_starter_arch', 'hamlet_cheese_cat_arch', '치즈 고양이 아치', 'building', 'base', 'pack', 2.4]];
/**
 * 이벤트 한정 장식(data/rival_event.js — 옆 가게 라이벌 오픈 이벤트): 도장 상점 4종(무료) · 기념 세트 3종(유료, 외형만).
 * 상점 목록(catalog)에 나오지 않고 되팔 수 없다(sellPrice 0). GLB 는 마을 설계 · 상시 상품에 안 쓰는 것만 골랐다(같은 그림 반복 방지)
 */
const EVENT_RAW = [
  ['rv_pastry_counter', 'hamlet_pastry_counter', '마카롱 살롱 진열대', 'decor', 'base', 'event', 1.0],
  ['rv_cookie_baker', 'hamlet_cat_cookie_baker', '쿠키 든 아기 제빵사', 'decor', 'base', 'event', 0.7],
  ['rv_pretzel_arch', 'hamlet_pretzel_arch', '프레첼 아치', 'building', 'base', 'event', 1.8],
  ['rv_water_bowl', 'hamlet_cat_water_bowl', '고양이 돌 물그릇', 'decor', 'base', 'event', 0.5],
  ['rv_marong_clay', 'hamlet_cat_cream_clay', '마롱 점토 인형', 'decor', 'base', 'event', 0.9],
  ['rv_bakery_corner', 'hamlet_bakery_corner', '살롱 모퉁이 진열', 'building', 'base', 'event', 1.4],
  ['rv_cat_lamp_sign', 'hamlet_cat_lamp_sign', '고양이 가로등 이정표', 'decor', 'base', 'event', 1.8],
];

/** 3D 렌더 썸네일 검수에서 떨어진 GLB: 상품으로 팔지 않는다 */
export const QA_FAIL = {
  hamlet_ceramic_cat_basket: '텍스처 없이 흰 덩어리로 렌더', hamlet_ceramic_cat_baker: '텍스처 없이 흰 덩어리로 렌더',
  hamlet_ceramic_cat_scarf: '텍스처 없이 흰 덩어리로 렌더', hamlet_ceramic_cat_sit: '텍스처 없이 흰 덩어리로 렌더',
  hamlet_ceramic_cat_bag: '텍스처 없이 흰 덩어리로 렌더', hamlet_ceramic_cat_arch: '텍스처 없이 흰 덩어리로 렌더',
  hamlet_crescent_bed: '흙 테두리만 보이고 꽃이 텍스처 없이 흰색',
  hamlet_cat_lighthouse: '텍스처 없이 흰 등대로 렌더', hamlet_cat_grey_chibi: '털 텍스처가 검고 거칠게 깨져 보임',
  ground_dirt_path: '썸네일에서 비탈 쐐기 덩어리로 보임(마을 땅에 묻는 판이라 상품 그림이 안 맞음)',
};

const parsePrice = (p) => {
  if (p === 'pack') return { pack: true };
  if (p === 'event') return { event: true }; // 이벤트 보상(라이벌 도장 상점 · 기념 세트) — 상점에서 팔지 않고 되팔 수 없다
  if (typeof p === 'number') return { gold: p };
  const out = {};
  for (const part of String(p).split('|')) out[{ g: 'gems', t: 'token' }[part[0]]] = +part.slice(1);
  return out;
};
/** 처음 놓을 때 회전(얼굴이 카메라 쪽) — 썸네일 검수에서 등을 보인 모델 */
export const ROT0 = { hamlet_cat_calico: Math.PI / 4, hamlet_cat_black: Math.PI / 4, hamlet_cat_calico_kitten: Math.PI / 4 };
const meta = (glb) => TOWN_HAMLET_GLB[glb] || TOWN_GROUND_GLB[glb];
function mk([id, glb, name, cat, line, price, size, set], extra = {}) {
  const o = { id, glb, name, cat, line, ...parsePrice(price), set: set || null, rot0: ROT0[glb] || 0, ...extra };
  // 크기 · 자리는 GLB 슬롯 표(town_content.js)를 처음 쓸 때 계산한다 — town_land.js ↔ 이 파일 ↔ town_content.js 가 서로 부르므로 읽는 순간에는 표를 보지 않는다
  let c = null;
  const calc = () => {
    if (c) return c;
    const m = meta(glb);
    const s = m ? +(size > 0 ? size / m.h : -size / Math.max(...m.foot)).toFixed(3) : 1;
    const r = m ? +(Math.max(...m.foot) * s / 2 * 0.85).toFixed(2) : 0.8;
    const cells = Math.max(1, Math.round(r * 2));
    return (c = { s, r, cells, size: `${cells}×${cells}` });
  };
  for (const k of ['s', 'r', 'cells', 'size']) Object.defineProperty(o, k, { get: () => calc()[k], enumerable: true });
  return o;
}
export const DECO = [
  ...RAW.map((x) => mk(x)),
  ...WEEKLY_RAW.map((x) => mk(x, { weekly: true })),
  ...SEASONS.flatMap((se) => se.items.map(([id, glb, name, kind, price, size]) => mk([id, glb, name, 'season', 'base', price, size, 'season_' + se.id], { season: se.id, kind }))),
  ...SEASONS.flatMap((se) => se.landmarks.map(([id, glb, name, size], i) => mk([id, glb, name, 'season', 'base', 'pack', size], { season: se.id, kind: 'building', landmark: true, month: se.months[i] }))),
  ...OLD_LANDMARKS.map(([season, id, glb, name, size]) => mk([id, glb, name, 'season', 'base', 'pack', size], { season, kind: 'building', oldLandmark: true })),
  // Hyper3D 카탈로그 26종(data/town_hyper3d.js): 계절 것은 시즌 한정 탭(그 시즌에만), 상시 것은 건물 · 장식 탭
  ...H3D_CATALOG.map(([id, glb, name, kind, season, price, size]) => season === 'all'
    ? mk([id, glb, name, kind, 'base', price, size], { hyper3d: true })
    : mk([id, glb, name, 'season', 'base', price, size], { season, kind, hyper3d: true, rotate: true })),
  ...PACK_RAW.map((x) => mk(x)),
  ...EVENT_RAW.map((x) => mk(x, { event: 'rival' })),
];
export const DECO_BY_ID = Object.fromEntries(DECO.map((d) => [d.id, d]));
/** 검수 합격(슬롯이 있고 탈락 목록에 없음) */
export const qaPass = (d) => !QA_FAIL[d.glb] && !!meta(d.glb);

// ───────── 세트 ─────────
/** 세트: 모두 놓으면 한 번 보상 + 마을 수입 bonus(1 ~ 3%) + 꾸미기 점수 score */
export const DECO_SETS = [
  { id: 'flower_road', name: '꽃길 세트', bonus: 0.01, score: 40, reward: { gold: 1500 } },
  { id: 'evening_walk', name: '저녁 산책길 세트', bonus: 0.02, score: 50, reward: { gold: 2500 } },
  { id: 'farm_corner', name: '텃밭 마당 세트', bonus: 0.01, score: 40, reward: { gold: 2000 } },
  { id: 'cat_garden', name: '고양이 정원 세트', bonus: 0.02, score: 60, reward: { gems: 30 } },
  { id: 'bakery_street', name: '빵집 골목 세트', bonus: 0.03, score: 80, reward: { gems: 40 } },
  ...SEASONS.map((se) => ({ id: 'season_' + se.id, name: `${se.name} 세트`, bonus: 0.02, score: 60, reward: { gems: 20 }, season: se.id })),
];
export const DECO_SET_BY_ID = Object.fromEntries(DECO_SETS.map((s) => [s.id, s]));
export const setItems = (id) => DECO.filter((d) => d.set === id).map((d) => d.id);
export const SET_BONUS_MAX = 0.1;

/** 저장 칸(state.js defaultState.deco 와 같은 모양) */
export const decoDefault = () => ({ inv: {}, placed: [], sets: {}, zones: {}, presets: [null, null, null], token: { season: '', n: 0 } });
const D = (S) => {
  const d = (S.deco ||= decoDefault());
  d.inv ||= {}; d.placed ||= []; d.sets ||= {}; d.zones ||= {}; d.presets ||= [null, null, null]; d.token ||= { season: '', n: 0 };
  if ('seq' in d || 'sold' in d || d.placed.some((p) => p && 'uid' in p)) migrateFrom100(S, d);
  return d;
};

// ───────── 예전 꾸미기(#100, main 12-15) 세이브 옮기기 ─────────
// 꾸미기는 이 파일(#104 · ui/town_edit.js) 하나다(12-16 결정). main 의 #100 꾸미기(core/deco.js)도 같은 S.deco 키를 썼다:
//   { inv: { d_*: n }, placed: [{ uid, id, x, z, rot }], sets, seq, sold } — seq · sold · uid 가 있으면 #100 세이브다.
// 한 번 옮긴다: 같은 GLB 의 '늘 파는' 장식(시즌 · 냥패스 · 패키지 · 이벤트 장식은 빼고)으로 바꾸고, 없으면 산 값을 그대로 돌려준다.
// 놓여 있던 장식은 보관함으로 — 마을 배치(#101)가 바뀌어 예전 자리가 길 · 건물 위일 수 있다. 세트 기록은 비운다(같은 세트 이름 · 다른 구성).
export const FROM_100 = {
  d_shrubs: 'n_shrubs', d_rose_bush: 'n_rose_bush', d_tulip_bed: 'n_tulip_bed', d_sunflowers: 'n_sunflowers', d_flower_bed: 'n_flower_bed', d_topiary: 'n_topiary',
  d_flower_cart: 'd_wheelbarrow', d_round_tree: 'n_round_tree', d_blossom_tree: 'n_blossom_tree', d_flower_arbor: 'p_flower_arbor', d_croissant_bench: 'd_croissant_bench',
  d_gazebo: 'p_gazebo', d_street_lamp: 'd_street_lamp', d_pot_lamp: 'd_pot_lamp', d_baguette_lamp: 'p_baguette_lamp', d_mailbox: 'd_mailbox', d_birdhouse: 'd_birdhouse',
  d_milk_crate: 'd_milk_crate', d_beehive: 'b_beehive', d_stone_oven: 'b_stone_oven', d_bread_stall: 'b_bread_stall', d_donut_fountain: 'p_donut_fountain',
  d_cat_calico: 'p_cat_calico', d_cat_black: 'p_cat_black', d_cat_statue: 'p_cat_statue', d_cat_baker: 'p_cat_baker',
};
/** 이 카탈로그에 늘 파는 같은 장식이 없는 #100 장식: #100 에서 산 값(코인, 코인 값이 없으면 젤리) */
export const REFUND_100 = {
  d_teacup_planter: { gold: 700 }, d_veg_garden: { gold: 1800 }, d_crescent_bed: { gold: 2000 }, d_blossom_topiary: { gems: 40 }, d_cheese_bench: { gold: 1200 },
  d_water_pump: { gold: 1400 }, d_wooden_swing: { gold: 2600 }, d_picnic: { gold: 3000 }, d_honey_well: { gold: 5000 }, d_plaza_fountain: { gold: 12000 },
  d_lantern_rocks: { gold: 450 }, d_bakery_sign: { gold: 900 }, d_clay_oven: { gold: 2500 }, d_bread_bike: { gold: 3200 }, d_pastry_counter: { gold: 9000 },
  d_tiny_cottage: { gold: 24000 }, d_pretzel_stand: { gems: 50 }, d_milk_kiosk: { gems: 110 }, d_carousel: { gems: 120 }, d_ceramic_cat: { gold: 1000 },
  d_cat_signpost: { gold: 1600 }, d_cat_tower: { gold: 18000 }, d_cat_roof_well: { gems: 55 }, d_cat_arch: { gems: 70 }, d_rose_cat_arch: { gems: 75 },
};
/** #100 세이브 d 를 이 형식으로 옮긴다(D 가 한 번 부른다). 돌려준 값 · 옮긴 수는 d.moved100 에 적어 두고 마을 화면이 한 번 알린다 */
export function migrateFrom100(S, d) {
  const note = { items: 0, gold: 0, gems: 0 }, inv = {};
  const take = (id, n) => {
    const to = FROM_100[id] || (DECO_BY_ID[id] ? id : null), r = REFUND_100[id];
    if (to) { inv[to] = (inv[to] || 0) + n; note.items += n; } else if (r) { note.gold += (r.gold || 0) * n; note.gems += (r.gems || 0) * n; }
  };
  for (const [id, n] of Object.entries(d.inv || {})) if (n > 0) take(id, n);
  for (const p of d.placed || []) if (p?.id) take(p.id, 1);
  d.inv = inv; d.placed = []; d.sets = {};
  delete d.seq; delete d.sold;
  S.gold = (S.gold || 0) + note.gold; S.gems = (S.gems || 0) + note.gems; // 코인은 번 돈(earned)이 아니라 돌려준 돈 — 이상 감지 gold_rate 와 무관
  if (note.items || note.gold || note.gems) d.moved100 = note;
  return note;
}
/** 마을 화면이 열릴 때 한 번: 옮긴 내용 알림 문구(없으면 null) */
export function takeMoved100Note(S) {
  const d = D(S), n = d.moved100;
  if (!n) return null;
  delete d.moved100;
  const back = [n.gold && `코인 ${n.gold.toLocaleString()}`, n.gems && `젤리 ${n.gems}`].filter(Boolean).join(' · ');
  return `꾸미기가 하나로 합쳐졌어요. 예전 장식${n.items ? ` ${n.items}개는 보관함에 넣어 뒀어요` : ''}${back ? `${n.items ? ', ' : '은 '}새 꾸미기에 없는 장식 값 ${back}을 돌려드렸어요` : ''}.`;
}
export const PRESET_MAX = 6, PRESET_SLOT_GEMS = 30;

// ───────── 날짜 · 시즌 ─────────
const KST = 9 * 3600e3;
export const dayNumber = (now = Date.now()) => Math.floor((now + KST) / 86400e3); // 한국 날짜 기준
export const weekNumber = (now = Date.now()) => Math.floor((dayNumber(now) + 3) / 7); // 월요일에 바뀐다(1970-01-01 은 목요일)
const kstDate = (now) => new Date(now + KST);
/** 지금 시즌 { ...SEASONS[i], key, end(종료 시각 ms), endLabel } */
export function seasonNow(now = Date.now()) {
  const d = kstDate(now), m = d.getUTCMonth() + 1, y = d.getUTCFullYear();
  const se = SEASONS.find((s) => s.months.includes(m));
  const startY = m < se.months[0] ? y - 1 : y; // 겨울(12 · 1 · 2): 1 · 2월은 지난해 12월에 시작
  const last = se.months[2], endY = last < se.months[0] ? startY + 1 : startY;
  const end = Date.UTC(endY, last, 1) - KST; // 마지막 달 다음 달 1일 0시(한국)
  const ed = kstDate(end - 1);
  return { ...se, key: `${se.id}-${startY}`, end, endLabel: `${ed.getUTCMonth() + 1}월 ${ed.getUTCDate()}일까지` };
}
/** 이번 달 냥패스 최종 보상 랜드마크 */
export function passLandmark(now = Date.now()) {
  const m = kstDate(now).getUTCMonth() + 1;
  return DECO.find((d) => d.landmark && d.month === m)?.id || null;
}

// ───────── 세트 · 수입 ─────────
export function setDone(S, id) {
  const on = new Set(D(S).placed.map((p) => p.id));
  const items = setItems(id);
  return items.length > 0 && items.every((i) => on.has(i));
}
/** 마을 수입 보너스(가게 수익 배율에 더하는 몫, core/idle.js decorBonus): 완성한 세트 합, 상한 SET_BONUS_MAX */
export const setBonus = (S) => Math.min(SET_BONUS_MAX, DECO_SETS.filter((s) => D(S).sets[s.id] || setDone(S, s.id)).reduce((a, s) => a + s.bonus, 0));
export const beautyBonus = setBonus; // 예전 이름(core/idle.js)

// ───────── 마을 레벨 · 꾸미기 점수 ─────────
/** 구역 완성: 그 구역 땅에 장식 4개 이상 · 두 분류 이상 */
export const ZONE_DONE = { n: 4, cats: 2, score: 30 };
export function zoneDeco(S, zone) {
  const r = PLOTS[zone];
  if (!r) return [];
  return D(S).placed.filter((p) => p.x >= r[0] && p.x <= r[2] && p.z >= r[1] && p.z <= r[3]);
}
export function zoneDone(S, zone) {
  const list = zoneDeco(S, zone), cats = new Set(list.map((p) => { const d = DECO_BY_ID[p.id]; return d?.kind || d?.cat; }));
  return list.length >= ZONE_DONE.n && cats.size >= ZONE_DONE.cats;
}
/** 꾸미기 점수: 세트 완성 + 구역 완성(한 번 끝난 것은 기록 — 나중에 치워도 점수는 남는다) */
export function decoScore(S) {
  const st = D(S);
  return DECO_SETS.filter((s) => st.sets[s.id] || setDone(S, s.id)).reduce((a, s) => a + s.score, 0)
    + Object.keys(PLOTS).filter((z) => st.zones[z] || zoneDone(S, z)).length * ZONE_DONE.score;
}
export const GOAL_XP = 30;
export const townXp = (S) => (S.goal?.i || 0) * GOAL_XP + decoScore(S);
export function townLevel(S) {
  const xp = townXp(S);
  let lv = 1;
  while (lv < LEVEL_XP.length && xp >= LEVEL_XP[lv]) lv++;
  const lo = LEVEL_XP[lv - 1], hi = LEVEL_XP[lv] ?? lo;
  return { lv, xp, lo, hi, frac: hi > lo ? (xp - lo) / (hi - lo) : 1, max: lv >= LEVEL_XP.length };
}
export const lineOpen = (S, line) => townLevel(S).lv >= (LINE_LV[line] || 1);
export const shopOpen = (S, id) => townLevel(S).lv >= (TOWN_SHOPS.find((s) => s.id === id)?.lv || 99);
/** 다음 해금 예고: 레벨 순서로 [{ lv, kind: 'shop' | 'land', id, name }] — landTable = data/town_land.js LAND */
export function nextUnlocks(S, landTable = {}, names = {}) {
  const lv = townLevel(S).lv, out = [];
  for (const s of TOWN_SHOPS) if (s.lv > lv) out.push({ lv: s.lv, kind: 'shop', id: s.id, name: s.name, desc: s.desc });
  for (const [id, L] of Object.entries(landTable)) if ((L.lv || 1) > lv) out.push({ lv: L.lv, kind: 'land', id, name: names[id] || id });
  return out.sort((a, b) => a.lv - b.lv || (a.kind === 'shop' ? -1 : 1));
}

// ───────── 상점: 지금 파는 것 · 추천 · 주간 한정 · 값 ─────────
const hash = (n) => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
/** 지금 상점 카탈로그: 상시(골드 · 냥젤리) + 이번 주 한정 1 + 이번 시즌 한정 5. 랜드마크 · 팩 전용 · 검수 탈락은 없다 */
export function catalog(now = Date.now()) {
  const wk = weekNumber(now), se = seasonNow(now).id;
  const weekly = DECO.filter((d) => d.weekly);
  const w = weekly[wk % weekly.length];
  const rot = rotating(se, wk);
  return DECO.filter((d) => qaPass(d) && !d.pack && !d.event && !d.landmark && (d.weekly ? d === w : d.rotate ? rot.includes(d) : d.season ? d.season === se : true));
}
/** 이번 주 시즌 한정 탭의 계절 Hyper3D(그 시즌 것 중 주마다 H3D_SEASON_PER_WEEK 종씩 차례로) */
export function rotating(se, wk) {
  const all = DECO.filter((d) => d.rotate && d.season === se && qaPass(d));
  if (!all.length) return [];
  const n = Math.min(H3D_SEASON_PER_WEEK, all.length);
  return Array.from({ length: n }, (_, i) => all[(wk * n + i) % all.length]);
}
export const weeklyItem = (now = Date.now()) => catalog(now).find((d) => d.weekly) || null;
/** 그 날 정오(한국)의 시각 */
const dayNoon = (day) => day * 86400e3 - KST + 12 * 3600e3;
/** 오늘의 추천: 날마다 3종(내 레벨에서 열린 상시 장식 중 — 날짜와 레벨이 같으면 같다) */
export function dailyDeals(day = dayNumber(), lv = 99) {
  const pool = catalog(dayNoon(day)).filter((d) => !d.weekly && !d.season && (LINE_LV[d.line] || 1) <= lv), out = [];
  for (let k = 0; out.length < 3 && pool.length; k++) out.push(pool.splice(Math.floor(hash(day * 7 + k) * pool.length), 1)[0].id);
  return out;
}
export const DEAL_OFF = { gold: 0.3, gems: 0.2 };
/** 값: { gold, gems, token, deal } — 오늘의 추천이면 할인(토큰은 할인 없음) */
export function decoPrice(id, day = dayNumber(), lv = 99) {
  const d = DECO_BY_ID[id], deal = dailyDeals(day, lv).includes(id);
  return {
    gold: d.gold ? Math.round(d.gold * (deal ? 1 - DEAL_OFF.gold : 1)) : 0,
    gems: d.gems ? Math.round(d.gems * (deal ? 1 - DEAL_OFF.gems : 1)) : 0,
    token: d.token || 0,
    deal,
  };
}
/** 살 수 없는 이유(null = 살 수 있다): 가게 줄 잠김 · 이번에 안 파는 것 */
export function buyBlock(S, id, now = Date.now()) {
  const d = DECO_BY_ID[id];
  if (!d) return '모르는 장식';
  if (!catalog(now).includes(d)) return d.landmark ? '냥패스 보상이에요' : d.pack ? '팩 전용이에요' : d.event ? '이벤트 보상이에요' : '지금은 팔지 않아요';
  if (!lineOpen(S, d.line)) { const sh = LINE_SHOP[d.line]; return `마을 Lv.${sh.lv} ${sh.name}이 열리면 살 수 있어요`; }
  return null;
}

// ───────── 시즌 토큰(세 번째 재화) ─────────
/** 토큰 지갑: 시즌이 바뀌면 0 으로(산 장식은 남는다) */
export function tokenWallet(S, now = Date.now()) {
  const t = D(S).token, key = seasonNow(now).key;
  if (t.season !== key) { t.season = key; t.n = 0; }
  return t;
}
export const addToken = (S, n, now = Date.now()) => { tokenWallet(S, now).n += n; };

// ───────── 사기 · 놓기 · 옮기기 · 보관 · 팔기 ─────────
/** via: 'gold' | 'gems' | 'token'. 골드 · 냥젤리 지불은 부르는 쪽(spend)이 한다: spend(kind, n) → true 면 산 것 */
export function buyDeco(S, id, via, spend, day = dayNumber(), now = Date.now()) {
  if (buyBlock(S, id, now)) return false;
  const pr = decoPrice(id, day, townLevel(S).lv), n = pr[via];
  if (!n) return false;
  if (via === 'token') { const t = tokenWallet(S, now); if (t.n < n) return false; t.n -= n; }
  else if (!spend(via, n)) return false;
  giveDeco(S, id);
  return true;
}
/** 보상 · 팩으로 장식을 받는다 */
export const giveDeco = (S, id, n = 1) => { const inv = D(S).inv; inv[id] = (inv[id] || 0) + n; };
export const invCount = (S, id) => D(S).inv[id] || 0;
export const ownedCount = (S, id) => invCount(S, id) + D(S).placed.filter((p) => p.id === id).length;

/** 막힌 자리(원): 설계 GLB · 나무 + 놓인 장식(skip 번째는 빼고) */
// 마을 설계 물체(건물 · 나무 · GLB · 3D 소품 · 분수)의 실제 바닥 반지름(설계 r 의 85% — 이웃은 바짝 붙일 수 있게).
//   12-16 전에는 0.9 × 크기만 막아 큰 장식(Hyper3D 집)이 풍차 · 다리 위에 겹쳐 놓였다. 2D 군집 · 조건부 빈터 소품(bb)은 막지 않는다
//   (town_plots ↔ 이 파일이 서로 부르므로 처음 쓸 때 만든다)
let LAYOUT_BLOCK = null;
const layoutBlock = () => (LAYOUT_BLOCK ||= LAYOUT.filter((i) => i.kind !== 'bb' && i.r).map((i) => [i.x, i.z, 0.85 * i.r]));
// 연못 · 밀밭: 그 위에는 못 놓는다(물 위 다리 · 오리배는 설계가 따로 놓는다)
let WET = null;
const wet = () => (WET ||= { ponds: PAINT.ponds.map(pondShape), fields: PAINT.wheat.map(fieldShape) });
// 장식끼리는 아치의 폭 전체를 비우고, 보행자는 기둥 사이를 통과한다.
export function blockers(S, skip = -1, walking = false) {
  // 2D 세움 그림(정자 · 회전목마 · 벤치 · 미끄럼틀 · 해바라기 밭 …, data/town_plots.js PLOT_BB): 그린 폭(높이 × 0.6)의 반.
  //   12-16 전에는 빠져 있어 그 위에 장식을 겹쳐 놓을 수 있었다. 빈터 소품(emptyLot)은 화면처럼 가게 1단계일 때만 막는다
  const bb = PLOT_BB.filter(([, , , , , cond]) => !cond || (cond === 'emptyLot' && (S.shopLv || 1) <= 1)).map(([, , x, z, h]) => [x, z, 0.3 * h]);
  const out = PLOT_GLB.map(([, , x, z, , s]) => [x, z, 0.9 * s]).concat(PLOT_TREES.map(([, , x, z]) => [x, z, 0.8]), walking ? LAYOUT.filter(i => i.kind !== 'bb' && i.r && i.id !== 'front_arch')
    .map(i => [i.x, i.z, i.r * .85]) : layoutBlock(), bb);
  D(S).placed.forEach((p, i) => { if (i !== skip) out.push([p.x, p.z, DECO_BY_ID[p.id]?.r || 0.8]); });
  return out;
}
export const onRoad = onMainRoad; // 그린 물결 큰길 그대로(data/town.js)
/** 놓을 수 있는가: 내 땅 조각 안(가장자리 r 만큼 안쪽) · 길 밖 · 다른 것과 안 겹침. 이유를 돌려준다(null = 됨) */
export function placeProblem(S, owned, id, x, z, skip = -1) {
  const d = DECO_BY_ID[id];
  if (!d) return '모르는 장식';
  const plot = owned.map((o) => PLOTS[o]).find((r) => r && x >= r[0] + d.r && x <= r[2] - d.r && z >= r[1] + d.r && z <= r[3] - d.r);
  if (!plot) return owned.some((o) => { const r = PLOTS[o]; return r && x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]; }) ? '땅 끝이라 놓을 수 없어요' : '내 땅이 아니에요';
  if (onRoad(x, z, d.r * 0.6)) return '길 위에는 놓을 수 없어요';
  const w = wet(), inside = (p) => inPoly(p, x, z) || lineDist(p, x, z, true) < d.r; // 바닥 전체가 물 · 밭 밖
  if (w.ponds.some(inside)) return '연못 위에는 놓을 수 없어요';
  if (w.fields.some(inside)) return '밭 위에는 놓을 수 없어요';
  if (blockers(S, skip).some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br + d.r)) return '다른 것과 겹쳐요';
  return null;
}
export const snap = (v) => Math.round(v * 2) / 2; // 0.5 칸
/** 새로 끝난 세트 기록 · 구역 완성 기록(보상은 부르는 쪽이 준다) */
function freshDone(S, beforeSets) {
  const st = D(S);
  const fresh = DECO_SETS.filter((s) => !beforeSets.has(s.id) && setDone(S, s.id)).map((s) => s.id);
  for (const s of fresh) st.sets[s] = true; // 보상은 세트마다 한 번
  for (const z of Object.keys(PLOTS)) if (zoneDone(S, z)) st.zones[z] = true;
  return fresh;
}
/** 보관함 → 땅. 새로 끝난 세트 id 목록을 돌려준다(실패하면 null) */
export function placeDeco(S, owned, id, x, z, rot = 0, flip = false) {
  if (!invCount(S, id) || placeProblem(S, owned, id, x, z)) return null;
  const st = D(S), before = new Set(Object.keys(st.sets));
  st.inv[id]--; if (!st.inv[id]) delete st.inv[id];
  st.placed.push({ id, x, z, rot, ...(flip ? { flip: true } : {}) });
  return freshDone(S, before);
}
/** 놓인 i 번째를 옮긴다 · 돌린다 · 뒤집는다. 새로 끝난 세트 id 목록(실패하면 null) */
export function moveDeco(S, owned, i, x, z, rot, flip) {
  const p = D(S).placed[i];
  if (!p || placeProblem(S, owned, p.id, x, z, i)) return null;
  Object.assign(p, { x, z, rot: rot ?? p.rot });
  if (flip !== undefined) { if (flip) p.flip = true; else delete p.flip; }
  return freshDone(S, new Set(Object.keys(D(S).sets)));
}
/** 놓인 i 번째를 보관함으로 */
export function storeDeco(S, i) {
  const st = D(S), p = st.placed[i];
  if (!p) return false;
  st.placed.splice(i, 1);
  st.inv[p.id] = (st.inv[p.id] || 0) + 1;
  return true;
}
/** 되팔기: 골드 장식만, 원래 값의 30%. 냥젤리 · 시즌 · 팩 장식은 보관만(실수로 잃지 않게) */
export const SELL_RATE = 0.3;
export const sellPrice = (id) => { const d = DECO_BY_ID[id]; return d && d.gold && !d.gems && !d.token ? Math.max(10, Math.round(d.gold * SELL_RATE)) : 0; };
/** 놓인 placedIdx 번째(또는 -1 이면 보관함 하나)를 판다. 받을 골드(0 = 못 팜) — 골드 더하기는 부르는 쪽 */
export function sellDeco(S, id, placedIdx = -1) {
  const n = sellPrice(id), st = D(S);
  if (!n) return 0;
  if (placedIdx >= 0) { if (st.placed[placedIdx]?.id !== id) return 0; st.placed.splice(placedIdx, 1); }
  else { if (!st.inv[id]) return 0; st.inv[id]--; if (!st.inv[id]) delete st.inv[id]; }
  return n;
}

// ───────── 되돌리기 · 프리셋 ─────────
/** 꾸미기 한 걸음 전 모습(되돌리기용). soldGold: 그 걸음에서 판 골드(부르는 쪽이 채운다) */
export const decoSnapshot = (S) => ({ placed: D(S).placed.map((p) => ({ ...p })), inv: { ...D(S).inv }, soldGold: 0 });
/** 되돌리기: 놓기 · 옮기기 · 보관 · 팔기를 되돌린다(산 것은 되돌리지 않는다 — 그 뒤에 산 장식은 보관함에 남는다) */
export function decoRestore(S, snap) {
  const st = D(S);
  const total = (o) => o.placed.reduce((a, p) => ((a[p.id] = (a[p.id] || 0) + 1), a), { ...o.inv });
  const now = total(st), then = total(snap), inv = { ...snap.inv };
  for (const [id, n] of Object.entries(now)) if (n > (then[id] || 0)) inv[id] = (inv[id] || 0) + n - (then[id] || 0);
  st.placed = snap.placed.map((p) => ({ ...p })); st.inv = inv;
  if (snap.soldGold) S.gold = Math.max(0, (S.gold || 0) - snap.soldGold); // 판 골드는 돌려 낸다
}
export const presetSlots = (S) => D(S).presets.length;
export function savePreset(S, i) {
  const st = D(S);
  if (i < 0 || i >= st.presets.length) return false;
  st.presets[i] = { placed: st.placed.map((p) => ({ ...p })), at: Date.now() };
  return true;
}
/** 프리셋 불러오기: 지금 놓인 것은 모두 보관함으로, 프리셋 자리에 가진 것만 놓는다. { placed, missing } */
export function loadPreset(S, owned, i) {
  const st = D(S), pr = st.presets[i];
  if (!pr) return null;
  while (st.placed.length) storeDeco(S, st.placed.length - 1);
  let placed = 0, missing = 0;
  for (const p of pr.placed) {
    if (invCount(S, p.id) && placeDeco(S, owned, p.id, p.x, p.z, p.rot, p.flip)) placed++;
    else missing++;
  }
  return { placed, missing };
}
/** 프리셋 칸 늘리기(냥젤리 편의 — 기본 3칸, 최대 PRESET_MAX) */
export function addPresetSlot(S, spend) {
  const st = D(S);
  if (st.presets.length >= PRESET_MAX || !spend('gems', PRESET_SLOT_GEMS)) return false;
  st.presets.push(null);
  return true;
}

/** 지금 그릴 장식: [구역 없음, glb, x, z, rot, s, flip] (data/town_plots.js PLOT_GLB 모양 + 뒤집기) */
export const decoGLBList = (S) => D(S).placed.filter((p) => DECO_BY_ID[p.id]).map((p) => [null, DECO_BY_ID[p.id].glb, p.x, p.z, p.rot || 0, DECO_BY_ID[p.id].s, !!p.flip]);
