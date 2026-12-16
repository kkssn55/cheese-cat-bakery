/**
 * Hyper3D 마을 건물(12-16 반입 — Drive 'cheese-cat tripo' 폴더의 hyper3d_*.zip 83개 중 게임에 쓰는 것).
 *
 * 원본: zip 안 base_basic_pbr.glb(삼각형 100만 · 2048 텍스처 3장, zip 64 ~ 134 MB) → tools/hyper3d_import.mjs 로
 *   모양만 8,000 삼각형으로 줄이고 새 UV 에 원래 색을 구워(1024 JPEG · 무광) www/assets/models/town_<id>.glb(앱 번들 밖) →
 *   tools/build_town_pack.mjs 가 받는 팩(8,000 · 512 WebP · meshopt, 첫 마을 진입 때 받아 기기 IndexedDB 에 캐시)과
 *   앱 소형본(2,500 · 256, 오프라인 · 받기 실패 폴백)을 만든다.
 * 분류 · 이름 · 제외 이유(변형 55종 포함): docs/HYPER3D_ASSETS.md · tools/hyper3d_manifest.json
 *
 * 슬롯 꼴은 TOWN_HAMLET_GLB 와 같다(data/town_content.js 가 펼쳐 넣는다): foot = 크기 1 일 때 바닥 [폭, 깊이], h = 크기 1 일 때 높이.
 * 건물은 모두 h 2.0 기준(상점가 다른 건물과 같은 꼴 — 빵 장터 노점 2.0 · 우유 가게 2.0). src = Drive 파일 이름, 비율 = 폭 : 높이 : 깊이
 */
const B = (name, src, [w, h, d], extra = {}) => ({ name, foot: [+(2 * w / h).toFixed(2), +(2 * d / h).toFixed(2)], h: 2.0, minLevel: 1, src, hyper3d: true, ...extra });

export const HYPER3D_GLB = {
  // 필수 10종 — 가게 해금 건물 6 · 시즌 랜드마크 2 · 상점 건물 2
  h3d_flower_shop:        B('꽃집', 'hyper3d_flower_shop.zip', [0.901, 1, 0.89]),
  h3d_general_store:      B('잡화점', 'hyper3d_general_store.zip', [0.965, 1, 0.97]),
  h3d_cafe:               B('고양이 카페', 'hyper3d_cafe.zip', [1, 0.979, 1]),
  h3d_bookstore:          B('서점', 'hyper3d_bookstore.zip', [1, 0.993, 0.846]),
  h3d_post_office:        B('우체국', 'hyper3d_post_office.zip', [0.923, 1, 0.791]),
  h3d_pharmacy:           B('약국', 'hyper3d_pharmacy.zip', [0.929, 1, 0.84]),
  h3d_hair_salon:         B('고양이 미용실', 'hyper3d_hair_salon.zip', [0.979, 1, 0.985]),
  h3d_toy_shop:           B('장난감 가게', 'hyper3d_toy_shop.zip', [0.951, 0.997, 1]),
  h3d_cherry_blossom_bakery:    B('벚꽃 빵집', 'hyper3d_cherry_blossom_bakery.zip', [1, 0.808, 0.936]),
  h3d_halloween_pumpkin_bakery: B('할로윈 호박 빵집', 'hyper3d_halloween_pumpkin_bakery.zip', [1, 0.98, 0.995]),
  // 시즌 랜드마크(냥패스 달마다 최종 보상, data/town_deco.js SEASONS[].landmarks) — 변형 55종 중 글자 없는 것에서 골랐다
  h3d_christmas_kiosk:          B('크리스마스 고양이 빵 노점', 'hyper3d_winter_christmas_cat_bakery_kiosk.zip', [0.771, 1, 0.777]),
  h3d_winter_hair_salon:        B('눈꽃 고양이 미용실', 'hyper3d_winter_hair_salon.zip', [1, 0.973, 0.958]),
  h3d_poinsettia_cottage:       B('포인세티아 눈 지붕 오두막', 'hyper3d_variant_d3594da6.zip', [0.907, 1, 0.843]),
  h3d_blossom_kiosk:            B('벚꽃 고양이 빵 노점', 'hyper3d_spring_cherry_blossom_cat_bakery_kiosk.zip', [0.951, 1, 0.563]),
  h3d_lavender_blossom_bakery:  B('라벤더 벚꽃 빵집', 'hyper3d_cherry_blossom_bakery_lavender.zip', [0.983, 0.862, 1]),
  h3d_beach_kiosk:              B('바닷가 고양이 빵 노점', 'hyper3d_summer_beach_cat_bakery_kiosk.zip', [0.913, 1, 0.934]),
  h3d_matcha_ice_cream:         B('말차 아이스크림 가게', 'hyper3d_matcha_ice_cream_shop.zip', [0.88, 1, 0.88]),
  h3d_orange_mint_cafe:         B('오렌지 민트 지붕 카페', 'hyper3d_variant_89665cac.zip', [0.962, 1, 0.929]),
  h3d_maple_book_cottage:       B('단풍 책 오두막', 'hyper3d_variant_c3581a41.zip', [0.918, 1, 0.92]),
  h3d_maple_pumpkin_bakery:     B('단풍 호박 고양이 빵집', 'hyper3d_variant_3f76b4f1.zip', [0.938, 1, 0.746]),
  // 상점 카탈로그 26종(12-16 2차) — 변형 55종의 카탈로그 후보 29종 중 확대 렌더로 글자 · 로고가 없는 것(3종은 글자가 있어 제외)
  h3d_lemon_cottage:                B('레몬 지붕 고양이 오두막', 'hyper3d_variant_033e280c.zip', [0.96, 1.0, 0.91]),
  h3d_blue_cat_statue:              B('치즈 든 파란 고양이 조각', 'hyper3d_variant_06fc7547.zip', [0.78, 0.95, 1.0]),
  h3d_rainbow_toy_shop:             B('무지개 지붕 장난감 가게', 'hyper3d_variant_0ab3f6a7.zip', [1.0, 0.89, 0.81]),
  h3d_lilac_cottage:                B('라일락 꽃지붕 오두막', 'hyper3d_variant_11412cc4.zip', [0.99, 1.0, 0.81]),
  h3d_coral_mushroom_house:         B('산호색 고양이 버섯집·파라솔', 'hyper3d_variant_178ae57d.zip', [1.0, 0.79, 0.71]),
  h3d_purple_clock_lamp:            B('보라 고양이 시계 가로등', 'hyper3d_variant_185359ef.zip', [0.46, 1.0, 0.5]),
  h3d_strawberry_ice_cream_house:   B('딸기 고양이 아이스크림 집', 'hyper3d_variant_1aed5ab3.zip', [0.83, 1.0, 0.8]),
  h3d_earmuff_snow_cat:             B('귀마개 눈고양이', 'hyper3d_variant_22f85a1a.zip', [0.74, 1.0, 0.66]),
  h3d_strawberry_cake_house:        B('딸기 케이크 고양이 집', 'hyper3d_variant_2374403f.zip', [1.0, 0.88, 0.99]),
  h3d_mint_snow_cottage:            B('눈 덮인 민트 지붕 치즈 오두막', 'hyper3d_variant_2514e87f.zip', [0.95, 1.0, 0.94]),
  h3d_sunflower_salon:              B('해바라기 고양이 미용실', 'hyper3d_variant_2bc0b075.zip', [0.99, 1.0, 0.98]),
  h3d_scarf_snow_cat:               B('분홍 목도리 눈고양이', 'hyper3d_variant_2e5a3fd7.zip', [0.65, 1.0, 0.71]),
  h3d_lavender_tulip_cottage:       B('라벤더 지붕 튤립 오두막', 'hyper3d_variant_81e051ad.zip', [1.0, 0.9, 0.89]),
  h3d_maple_leaf_cottage:           B('단풍잎 지붕 고양이 오두막', 'hyper3d_variant_8dd9dad5.zip', [0.92, 1.0, 0.79]),
  h3d_cat_scarecrow:                B('고양이 허수아비', 'hyper3d_variant_9532e7d8.zip', [0.64, 1.0, 0.59]),
  h3d_purple_pumpkin_house:         B('보라 호박 고양이 집', 'hyper3d_variant_aa686e83.zip', [1.0, 0.99, 0.99]),
  h3d_blue_tree_cottage:            B('파란 트리 고양이 오두막', 'hyper3d_variant_aec88ec3.zip', [0.67, 1.0, 0.54]),
  h3d_teal_sunflower_cottage:       B('청록 지붕 해바라기 치즈 오두막', 'hyper3d_variant_bb202cc8.zip', [0.97, 1.0, 0.77]),
  h3d_cat_beach_parasol:            B('고양이 귀 비치 파라솔·의자', 'hyper3d_variant_c1ff5575.zip', [0.88, 1.0, 0.87]),
  h3d_pumpkin_cat_statue:           B('호박 안은 흰 고양이 조각', 'hyper3d_variant_c51a8cd3.zip', [0.67, 1.0, 0.92]),
  h3d_blossom_tulip_cottage:        B('벚꽃 지붕 튤립 오두막', 'hyper3d_variant_cebda4b0.zip', [1.0, 0.94, 0.89]),
  h3d_jam_shed:                     B('노란 지붕 잼 창고', 'hyper3d_variant_d18c89de.zip', [0.97, 0.94, 1.0]),
  h3d_pink_garden_cottage:          B('분홍 꽃지붕 정원 오두막', 'hyper3d_variant_f06fee5b.zip', [0.86, 1.0, 0.85]),
  h3d_herb_pharmacy:                B('허브 화분 약국', 'hyper3d_variant_f1c217f4.zip', [0.95, 1.0, 0.86]),
  h3d_snow_post_office:             B('눈 지붕 우체국', 'hyper3d_variant_f2936a8a.zip', [1.0, 0.96, 0.77]),
  h3d_orange_watermelon_parasol:    B('오렌지 수박 파라솔', 'hyper3d_watermelon_parasol_orange.zip', [1.0, 0.92, 0.99]),
};

/**
 * 가게 해금 건물 6: 상점가 가게(data/town_deco.js TOWN_SHOPS id) → 그 가게가 열리면 서는 Hyper3D 건물.
 * 열리기 전 자리(data/town_plots.js plotGLBState): closed 가 있으면 그 노점 · 수레(예전 상점가 모습 그대로), 없으면 '공사 예정' 팻말(#104 규칙)
 */
export const SHOP_BUILDINGS = {
  flower:   { glb: 'h3d_flower_shop', closed: ['hamlet_fruit_stall', 1.0] },
  general:  { glb: 'h3d_general_store' },
  cafe:     { glb: 'h3d_cafe' },
  bookstore: { glb: 'h3d_bookstore', closed: ['hamlet_jam_stall', 1.0] },
  post:     { glb: 'h3d_post_office', closed: ['hamlet_flower_cart', 1.2] },
  pharmacy: { glb: 'h3d_pharmacy' },
};
/** 건물 GLB → 가게 id */
export const SHOP_OF_GLB = Object.fromEntries(Object.entries(SHOP_BUILDINGS).map(([shop, b]) => [b.glb, shop]));

/**
 * 상점 카탈로그 Hyper3D 26종: [상품 id, GLB, 이름, 종류(building · decor), 계절(spring · summer · autumn · winter · all), 값, 크기(높이)].
 * 계절이 있는 20종은 그 시즌의 '시즌 한정' 탭에 **주마다 2종씩 돌아가며**(H3D_SEASON_PER_WEEK) 나온다 — 한꺼번에 다 팔면
 *   카탈로그 비율(골드 약 70 · 냥젤리 약 20 · 시즌 약 10%, tools/town_deco.test.mjs)이 깨진다. 산 것은 영구 소장.
 * all 인 6종은 늘 건물 · 장식 탭. 값은 기존 층을 따른다: 계절 오두막 · 집 냥젤리 100 · 계절 장식 30,
 *   상시 건물은 골드(골드 건물 1,100 ~ 2,000 층) · 가로등 골드 900(화분 걸이 가로등과 같음) · 무지개 장난감 가게만 고급 냥젤리 100.
 * data/town_deco.js 가 DECO 로 만든다
 */
/** 시즌 한정 탭에 한 주에 나오는 계절 Hyper3D 수 */
export const H3D_SEASON_PER_WEEK = 2;
export const H3D_CATALOG = [
  ['c_lemon_cottage', 'h3d_lemon_cottage', '레몬 지붕 고양이 오두막', 'building', 'summer', 'g100', 3.2],
  ['c_blue_cat_statue', 'h3d_blue_cat_statue', '치즈 든 파란 고양이 조각', 'decor', 'all', 'g30', 1.3],
  ['c_rainbow_toy_shop', 'h3d_rainbow_toy_shop', '무지개 지붕 장난감 가게', 'building', 'all', 'g100', 3.2],
  ['c_lilac_cottage', 'h3d_lilac_cottage', '라일락 꽃지붕 오두막', 'building', 'spring', 'g100', 3.2],
  ['c_coral_mushroom_house', 'h3d_coral_mushroom_house', '산호색 고양이 버섯집·파라솔', 'building', 'summer', 'g100', 3.2],
  ['c_purple_clock_lamp', 'h3d_purple_clock_lamp', '보라 고양이 시계 가로등', 'decor', 'all', 900, 2.2],
  ['c_strawberry_ice_cream_house', 'h3d_strawberry_ice_cream_house', '딸기 고양이 아이스크림 집', 'building', 'summer', 'g100', 3.2],
  ['c_earmuff_snow_cat', 'h3d_earmuff_snow_cat', '귀마개 눈고양이', 'decor', 'winter', 'g30', 1.2],
  ['c_strawberry_cake_house', 'h3d_strawberry_cake_house', '딸기 케이크 고양이 집', 'building', 'all', 1900, 3.2],
  ['c_mint_snow_cottage', 'h3d_mint_snow_cottage', '눈 덮인 민트 지붕 치즈 오두막', 'building', 'winter', 'g100', 3.2],
  ['c_sunflower_salon', 'h3d_sunflower_salon', '해바라기 고양이 미용실', 'building', 'summer', 'g100', 3.2],
  ['c_scarf_snow_cat', 'h3d_scarf_snow_cat', '분홍 목도리 눈고양이', 'decor', 'winter', 'g30', 1.2],
  ['c_lavender_tulip_cottage', 'h3d_lavender_tulip_cottage', '라벤더 지붕 튤립 오두막', 'building', 'spring', 'g100', 3.2],
  ['c_maple_leaf_cottage', 'h3d_maple_leaf_cottage', '단풍잎 지붕 고양이 오두막', 'building', 'autumn', 'g100', 3.2],
  ['c_cat_scarecrow', 'h3d_cat_scarecrow', '고양이 허수아비', 'decor', 'autumn', 'g30', 1.8],
  ['c_purple_pumpkin_house', 'h3d_purple_pumpkin_house', '보라 호박 고양이 집', 'building', 'autumn', 'g100', 3.2],
  ['c_blue_tree_cottage', 'h3d_blue_tree_cottage', '파란 트리 고양이 오두막', 'building', 'winter', 'g100', 3.2],
  ['c_teal_sunflower_cottage', 'h3d_teal_sunflower_cottage', '청록 지붕 해바라기 치즈 오두막', 'building', 'summer', 'g100', 3.2],
  ['c_cat_beach_parasol', 'h3d_cat_beach_parasol', '고양이 귀 비치 파라솔·의자', 'decor', 'summer', 'g30', 2.0],
  ['c_pumpkin_cat_statue', 'h3d_pumpkin_cat_statue', '호박 안은 흰 고양이 조각', 'decor', 'autumn', 'g30', 1.3],
  ['c_blossom_tulip_cottage', 'h3d_blossom_tulip_cottage', '벚꽃 지붕 튤립 오두막', 'building', 'spring', 'g100', 3.2],
  ['c_jam_shed', 'h3d_jam_shed', '노란 지붕 잼 창고', 'building', 'all', 1700, 3.2],
  ['c_pink_garden_cottage', 'h3d_pink_garden_cottage', '분홍 꽃지붕 정원 오두막', 'building', 'spring', 'g100', 3.2],
  ['c_herb_pharmacy', 'h3d_herb_pharmacy', '허브 화분 약국', 'building', 'all', 1800, 3.2],
  ['c_snow_post_office', 'h3d_snow_post_office', '눈 지붕 우체국', 'building', 'winter', 'g100', 3.2],
  ['c_orange_watermelon_parasol', 'h3d_orange_watermelon_parasol', '오렌지 수박 파라솔', 'decor', 'summer', 'g30', 1.8],
];
