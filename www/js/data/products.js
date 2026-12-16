// 인앱 상품 카탈로그. 상품 ID(id · storeId)와 가격은 따로 둔다:
//  - PRODUCTS: 게임 안 상품 ID · 스토어 상품 ID(storeId, 플랫폼 공통) · 종류 · 지급 내용
//  - PRICE_KRW: 가격(원). 정본은 docs/DESIGN.md · docs/monetization-auth-integration-spec.md 1.1 표(12-16 결정, 이슈 #103) — 값 · storeId · 지급량은 문서를 따른다.
//    실제 결제 금액은 스토어 콘솔이 정하고, 연동 뒤에는 스토어가 준 현지화 가격 문자열을 쓴다(platform/billing.js)
// type: non_consumable(한 번 사면 계속) | consumable(여러 번) | season(냥패스: 시즌마다) | monthly(월간 냥젤리: 30일)
// 뽑기(확률형 상품)와 전면 광고는 없다. 광고는 보상형(선택)만 쓴다.
export const PRODUCTS = [
  // 문서: 골드 5,000 + 젤리 300 + 왕관 + 한정 포토카드(왕관 · 포토카드는 S.iap.starterPack 으로 열린다 — data/cat.js). 마을 장식 '치즈 고양이 아치'는 문서 밖 덤
  { id: 'starterPack', storeId: 'cheesecat_starter_pack', type: 'non_consumable', tab: 'pack', badge: '첫 구매 1회',
    name: '스타터 팩', desc: '골드 5,000 + 냥젤리 300 + 왕관 + 한정 포토카드 + 마을 장식 \'치즈 고양이 아치\'',
    grant: { gold: 5000, gems: 300, deco: ['k_starter_arch'] } },
  { id: 'monthlyJelly', storeId: 'cheesecat_monthly_jelly', type: 'monthly', tab: 'pack', badge: '가장 알뜰',
    name: '월간 냥젤리', desc: '바로 냥젤리 300 + 30일 동안 매일 냥젤리 30 (모두 1,200)', days: 30, daily: 30,
    grant: { gems: 300 } },
  { id: 'nyanPass', storeId: 'cheesecat_nyan_pass', type: 'season', tab: 'pack', badge: '시즌 패스',
    name: '냥패스(시즌 패스)', desc: '이번 시즌 유료 트랙 보상 전부 + 최종 보상 시즌 랜드마크 장식 + 오프라인 수익 +20%' },
  { id: 'removeAds', storeId: 'cheesecat_remove_ads', type: 'non_consumable', tab: 'pack',
    name: '광고 제거', desc: '보상형 광고를 보지 않고 보상을 바로 받아요 (강제 광고는 원래 없어요)' },
  { id: 'costumeBerry', storeId: 'cheesecat_costume_berry', type: 'non_consumable', tab: 'pack', badge: '새 의상',
    name: '딸기 베레모 의상', desc: '우리 고양이에게 딸기 베레모를 씌워 줘요' },
  { id: 'themePack', storeId: 'cheesecat_theme_pack', type: 'non_consumable', tab: 'pack',
    name: '테마 팩', desc: '딸기 우유 · 민트 초코 · 벚꽃 봄날 테마 3종',
    grant: { themes: ['strawberry', 'mintchoco', 'sakura'] } },
  // 옆 가게 라이벌 오픈 이벤트 기념 세트(외형만 · 내용물 미리 공개 · 1회). 상점 탭이 아니라 이벤트 화면에서만 보인다(tab: 'event').
  // 스토어 콘솔 등록 전이라 data/rival_event.js RIVAL_BUNDLE.registered = false 동안 화면에 나오지 않는다(needs:human)
  { id: 'rivalSet', storeId: 'cheesecat_rival_set', type: 'non_consumable', tab: 'event',
    name: '라이벌 기념 세트', desc: '마을 장식 3종: 마롱 점토 인형 · 살롱 모퉁이 진열 · 고양이 가로등 이정표 (능력치 · 재화 없음)',
    grant: { deco: ['rv_marong_clay', 'rv_bakery_corner', 'rv_cat_lamp_sign'] } },
  { id: 'gems_s', storeId: 'cheesecat_gems_100', type: 'consumable', tab: 'gems', name: '냥젤리 한 줌', desc: '냥젤리 100', grant: { gems: 100 } },
  { id: 'gems_m', storeId: 'cheesecat_gems_550', type: 'consumable', tab: 'gems', name: '냥젤리 한 병', desc: '냥젤리 500 + 덤 50', grant: { gems: 550 }, badge: '+10%' },
  { id: 'gems_l', storeId: 'cheesecat_gems_1200', type: 'consumable', tab: 'gems', name: '냥젤리 한 상자', desc: '냥젤리 1,000 + 덤 200', grant: { gems: 1200 }, badge: '+20%' },
];
export const PRODUCT_BY_ID = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

/**
 * 가격(원). 문서(DESIGN.md 170행 · 결제 스펙 1.1 표)와 같다: 스타터 5,500 · 냥패스 4,400 · 광고 제거 3,300 · 의상 3,300 · 테마 4,400 · 젤리 1,200 / 5,900 / 12,000.
 * (DESIGN.md 142행의 냥패스 9,900 은 v0.2 때 값 — 170행 · 결제 스펙의 4,400 을 따른다)
 * 문서에 아직 없는 상품: 월간 냥젤리 4,500(12-15 BM 브리프) · 라이벌 기념 세트 3,300(스토어 미등록, 화면에 안 나옴) — 문서 담당이 표에 더한다.
 */
export const PRICE_KRW = {
  starterPack: 5500, monthlyJelly: 4500, nyanPass: 4400, removeAds: 3300, costumeBerry: 3300, themePack: 4400,
  gems_s: 1200, gems_m: 5900, gems_l: 12000, rivalSet: 3300,
};
/** 화면에 쓰는 가격 문자열: 스토어가 준 현지화 가격(연동 뒤) 또는 초안 */
export const storePrices = {};
export const priceLabel = (id) => storePrices[id] || `₩${(PRICE_KRW[id] || 0).toLocaleString('ko-KR')}`;
