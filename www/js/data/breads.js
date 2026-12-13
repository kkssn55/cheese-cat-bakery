// 빵 데이터. 진열대 슬롯 순서 = 배열 순서 (3열 x 2단).
// 메뉴를 하나 배울 때마다 반자동 수익 +15% (core/idle.js levelMult). 오븐 미니게임에도 나온다.
// unlock: 레시피 해금 골드 / cost: 빵 1개당 재료 합계 / recipe: 재료별 개수 / time: 굽는 시간(초) / price: 기본 판매가
export const BREADS = [
  { id: 'cheese_bread',    name: '치즈빵',     unlock: 0,     cost: 2,  time: 6,  price: 10, recipe: { flour: 1, milk: 1 } },
  { id: 'croissant',       name: '크루아상',   unlock: 60,    cost: 3,  time: 9,  price: 18, recipe: { flour: 2, milk: 1 } },
  { id: 'melon_pan',       name: '멜론빵',     unlock: 300,   cost: 4,  time: 12, price: 30, recipe: { flour: 2, milk: 1, egg: 1 } },
  { id: 'baguette',        name: '바게트',     unlock: 1200,  cost: 5,  time: 16, price: 48, recipe: { flour: 4, egg: 1 } },
  { id: 'choco_donut',     name: '초코 도넛',  unlock: 4000,  cost: 7,  time: 20, price: 75, recipe: { flour: 3, milk: 2, egg: 2 } },
  { id: 'strawberry_cake', name: '딸기 케이크', unlock: 12000, cost: 10, time: 28, price: 120, recipe: { flour: 4, milk: 3, egg: 3 } },
];
export const BREAD_BY_ID = Object.fromEntries(BREADS.map((b) => [b.id, b]));

// 재료 3종. 재료 창고의 칸 순서 = 배열 순서.
export const INGREDIENTS = [
  { id: 'flour', name: '밀가루' },
  { id: 'milk',  name: '우유' },
  { id: 'egg',   name: '달걀' },
];
