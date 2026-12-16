// 인앱 상품 카탈로그. 상품 ID(id · storeId)와 가격은 따로 둔다:
//  - PRODUCTS: 게임 안 상품 ID · 스토어 상품 ID(storeId, 플랫폼 공통) · 종류 · 지급 내용
//  - PRICE_KRW: 가격(원). 정본은 docs/DESIGN.md · docs/monetization-auth-integration-spec.md 1.1 표(12-16 결정, 이슈 #103) — 값 · storeId · 지급량은 문서를 따른다.
//    실제 결제 금액은 스토어 콘솔이 정하고, 연동 뒤에는 스토어가 준 현지화 가격 문자열을 쓴다(platform/billing.js)
// type: non_consumable(한 번 사면 계속) | consumable(여러 번) | season(냥패스: 시즌마다) | monthly(월간 냥젤리: 30일)
// 상품은 표시된 구성을 그대로 지급한다. 광고는 보상형(선택)만 쓴다.
export const PRODUCTS = [
  // 문서: 골드 5,000 + 젤리 300 + 왕관 + 한정 포토카드(왕관 · 포토카드는 S.iap.starterPack 으로 열린다 — data/cat.js). 마을 장식 '치즈 고양이 아치'는 문서 밖 덤
  { id: 'starterPack', storeId: 'cheesecat_starter_pack', type: 'non_consumable', tab: 'pack', badge: '첫 구매 1회',
    name: '스타터 팩', desc: '골드 5,000 + 냥젤리 300 + 왕관 + 한정 포토카드 + 마을 장식 \'치즈 고양이 아치\'',
    grant: { gold: 5000, gems: 300, deco: ['k_starter_arch'] } },
  { id: 'monthlyJelly', storeId: 'cheesecat_monthly_jelly', type: 'monthly', tab: 'pack', badge: '30일',
    name: '월간 패스', desc: '바로 300개 · 매일 30개 자동 수거 · 프로필 프레임', days: 30, daily: 30,
    grant: { gems: 300 } },
  { id: 'nyanPass', storeId: 'cheesecat_nyan_pass', type: 'season', tab: 'pack', badge: '시즌 패스',
    name: '시즌 패스', desc: '이번 시즌 유료 트랙 보상 전부 + 최종 보상 시즌 랜드마크 장식' },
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
  { id: 'gems_60', storeId: 'cheesecat_gems_60', type: 'consumable', tab: 'gems', name: '냥젤리 60개', desc: '냥젤리 60개 지급', grant: { gems: 60 } },
  { id: 'gems_165', storeId: 'cheesecat_gems_165', type: 'consumable', tab: 'gems', name: '냥젤리 165개', desc: '냥젤리 165개 지급', grant: { gems: 165 } },
  { id: 'gems_420', storeId: 'cheesecat_gems_420', type: 'consumable', tab: 'gems', name: '냥젤리 420개', desc: '냥젤리 420개 지급', grant: { gems: 420 } },
  { id: 'gems_780', storeId: 'cheesecat_gems_780', type: 'consumable', tab: 'gems', name: '냥젤리 780개', desc: '냥젤리 780개 지급', grant: { gems: 780 } },
  { id: 'gems_2800', storeId: 'cheesecat_gems_2800', type: 'consumable', tab: 'gems', name: '냥젤리 2,800개', desc: '냥젤리 2,800개 지급', grant: { gems: 2800 } },
  { id: 'gems_6000', storeId: 'cheesecat_gems_6000', type: 'consumable', tab: 'gems', name: '냥젤리 6,000개', desc: '냥젤리 6,000개 지급', grant: { gems: 6000 } },
];
export const PRODUCT_BY_ID = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

// M1 국내 표시가. 기존 소모성 ID를 다른 수량으로 재사용하지 않는다.
export const PRICE_KRW = {
  starterPack: 2200, monthlyJelly: 4900, nyanPass: 10900, removeAds: 3300, costumeBerry: 3300, themePack: 4400,
  gems_60: 1100, gems_165: 2900, gems_420: 6900, gems_780: 12000, gems_2800: 39000, gems_6000: 79000, rivalSet: 3300,
};
export const monthlyActive = (s, now = Date.now()) => Number(s.monthly?.until) > now;
/** 화면에 쓰는 가격 문자열: 스토어가 준 현지화 가격(연동 뒤) 또는 초안 */
export const storePrices = {};
export const priceLabel = (id) => storePrices[id] || `₩${(PRICE_KRW[id] || 0).toLocaleString('ko-KR')}`;
