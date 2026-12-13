// 인앱 상품 카탈로그. storeId 는 스토어 콘솔에 등록할 상품 ID (플랫폼 공통으로 맞춤).
// type: non_consumable(한 번 사면 계속) | consumable(여러 번) | season(냥패스: 시즌마다)
// 전면 광고와 뽑기는 없다. 광고는 보상형만 쓴다.
export const PRODUCTS = [
  { id: 'starterPack', storeId: 'cheesecat_starter_pack', type: 'non_consumable', tab: 'pack', badge: '첫 구매 추천',
    name: '스타터 팩', desc: '5,000 골드 + 젤리 300 + 왕관 + 한정 포토카드', priceLabel: '₩5,500',
    grant: { gold: 5000, gems: 300 } },
  { id: 'nyanPass',    storeId: 'cheesecat_nyan_pass',    type: 'season', tab: 'pack', badge: '가장 알뜰',
    name: '냥패스', desc: '이번 시즌 프리미엄 보상 전부 + 오프라인 수익 +20%', priceLabel: '₩4,400' },
  { id: 'costumeBerry', storeId: 'cheesecat_costume_berry', type: 'non_consumable', tab: 'pack', badge: '새 의상',
    name: '딸기 베레모 의상', desc: '우리 고양이에게 딸기 베레모를 씌워 줘요 (2D · 3D 교감 화면 모두)', priceLabel: '₩3,300' },
  { id: 'removeAds',   storeId: 'cheesecat_remove_ads',   type: 'non_consumable', tab: 'pack',
    name: '광고 제거', desc: '광고를 보지 않고 보상을 바로 받아요', priceLabel: '₩3,300' },
  { id: 'themePack',   storeId: 'cheesecat_theme_pack',   type: 'non_consumable', tab: 'pack',
    name: '테마 팩', desc: '딸기 우유 · 민트 초코 · 벚꽃 봄날 테마 3종', priceLabel: '₩4,400',
    grant: { themes: ['strawberry', 'mintchoco', 'sakura'] } },
  { id: 'gems_s', storeId: 'cheesecat_gems_100',  type: 'consumable', tab: 'gems', name: '젤리 한 줌',   desc: '젤리 100',          priceLabel: '₩1,200',  grant: { gems: 100 } },
  { id: 'gems_m', storeId: 'cheesecat_gems_550',  type: 'consumable', tab: 'gems', name: '젤리 한 병',   desc: '젤리 500 + 덤 50',  priceLabel: '₩5,900',  grant: { gems: 550 }, badge: '+10%' },
  { id: 'gems_l', storeId: 'cheesecat_gems_1200', type: 'consumable', tab: 'gems', name: '젤리 한 상자', desc: '젤리 1,000 + 덤 200', priceLabel: '₩12,000', grant: { gems: 1200 }, badge: '+20%' },
];
