// 인앱 상품 카탈로그. storeId 는 스토어 콘솔에 등록할 상품 ID (플랫폼 공통으로 맞춤).
export const PRODUCTS = [
  { id: 'removeAds',   storeId: 'cheesecat_remove_ads',   type: 'non_consumable',
    name: '광고 제거', desc: '광고 없이 보상을 바로 받아요', priceLabel: '₩3,300' },
  { id: 'starterPack', storeId: 'cheesecat_starter_pack', type: 'non_consumable',
    name: '스타터 팩', desc: '5,000 골드 + 왕관 + 한정 포토카드', priceLabel: '₩5,500',
    grant: { gold: 5000 } },
];
