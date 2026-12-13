// 손님 도감. 조건(cond)을 채우면 그 손님이 가게에 찾아오기 시작하고, 처음 계산하면 도감에 등록된다.
// 동물 손님은 캔버스로 그리는 임시 아트(game/art.js makeCritter), 비밀 고양이는 고양이 그림에 색을 입힌다.
// secret: 도감에 '???' 로 보이고 귀띔(hint)만 준다. 빵값을 pay 배로 내고, 처음 만나면 젤리를 더 준다.
const has = (S, id) => !!S.breads[id]?.unlocked;
const kindsInStock = (S) => Object.values(S.breads).filter((b) => b.unlocked && b.stock > 0).length;

export const CUSTOMERS = [
  { id: 'bunny', name: '토끼',     body: '#fffaf3', accent: '#f9b8b8', hint: '처음부터 찾아와요' },
  { id: 'bear',  name: '곰',       body: '#cfa074', accent: '#f3dcc0', hint: '처음부터 찾아와요' },
  { id: 'puppy', name: '강아지',   body: '#f8e3bd', accent: '#b9835c', hint: '크루아상을 팔기 시작하면', cond: (S) => has(S, 'croissant') },
  { id: 'chick', name: '병아리',   body: '#ffe88f', accent: '#f6a44c', hint: '손님 30명을 맞이하면',     cond: (S) => S.stats.served >= 30 },
  { id: 'pig',   name: '아기돼지', body: '#ffd0d4', accent: '#f59aa6', hint: '멜론빵을 팔기 시작하면',   cond: (S) => has(S, 'melon_pan') },
  // ── 비밀 고양이 ──
  { id: 'moon',    name: '달냥',   secret: true, base: 'milk',   tint: { h: 215, s: 0.5, l: -0.04 }, pay: 3, hint: '달이 뜨는 시간에…',
    cond: (S, env) => env.night && S.stats.served >= 10 },
  { id: 'purr',    name: '골골냥', secret: true, base: 'calico', tint: { h: 285, s: -0.35, l: 0.05 },  pay: 3, hint: '우리 고양이가 아주 행복할 때…',
    cond: (S) => S.cat.mood >= 85 && S.cat.level >= 2 },
  { id: 'gourmet', name: '미식냥', secret: true, base: 'choco',  tint: { h: 195, s: -0.7, l: 0.14 },  pay: 4, hint: '진열대에 빵이 세 가지 넘게 놓이면…',
    cond: (S) => kindsInStock(S) >= 3 },
];
export const CUSTOMER_BY_ID = Object.fromEntries(CUSTOMERS.map((c) => [c.id, c]));
export const DEX_GEMS = { normal: 2, secret: 10 }; // 도감 첫 등록 보상(젤리)
export const SECRET_CHANCE = 0.1;                  // 조건이 맞을 때 비밀 고양이가 올 확률
