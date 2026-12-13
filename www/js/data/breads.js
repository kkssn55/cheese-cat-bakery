// 빵 데이터. 진열대 슬롯 순서 = 배열 순서 (3열 x 2단).
// unlock: 레시피 해금 골드 / cost: 빵 1개당 재료 / time: 굽는 시간(초) / price: 기본 판매가
export const BREADS = [
  { id: 'cheese_bread',    name: '치즈빵',     unlock: 0,     cost: 2,  time: 6,  price: 10 },
  { id: 'croissant',       name: '크루아상',   unlock: 150,   cost: 3,  time: 9,  price: 18 },
  { id: 'melon_pan',       name: '멜론빵',     unlock: 600,   cost: 4,  time: 12, price: 30 },
  { id: 'baguette',        name: '바게트',     unlock: 2000,  cost: 5,  time: 16, price: 48 },
  { id: 'choco_donut',     name: '초코 도넛',  unlock: 6000,  cost: 7,  time: 20, price: 75 },
  { id: 'strawberry_cake', name: '딸기 케이크', unlock: 18000, cost: 10, time: 28, price: 120 },
];
export const BREAD_BY_ID = Object.fromEntries(BREADS.map((b) => [b.id, b]));
