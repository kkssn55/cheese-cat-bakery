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
