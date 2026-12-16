// 옆 가게 라이벌 오픈 이벤트 데이터 (기획: docs/rival-share-growth/README.md)
// 7일 동안 라이벌 고양이 빵집이 옆에 문을 연다. 날마다 맛 대결 과제 3개 중 2개를 하면 그날은 이긴다.
// 원칙: 돈으로 진행 · 승리 · 도장을 살 수 없다. 져도 아무것도 잃지 않는다. 보상은 꾸미기 · 컬렉션 외형뿐이다.

export const RIVAL_EVENT = {
  id: 'rival_macaron_1',
  name: '옆 가게 라이벌 오픈',
  days: 7,
  // 개최 시작일(KST 'YYYY-MM-DD'). 일정은 사람이 정한다(needs:human) — null 이면 열리지 않는다
  start: null,
  winsForEnding: 4,
  rival: {
    id: 'marong', name: '마롱', breed: '페르시안', shop: '마카롱 살롱',
    // 날마다 마롱이 하는 말(판정 뒤 결과 화면). 놀리거나 겁주지 않는다 — 다음 날 기대만
    lines: [
      '옆집이 이렇게 맛있는 냄새가 나다니… 내일은 지지 않을 거야!',
      '흥, 우리 마카롱도 오늘 줄이 길었다구.',
      '너희 빵, 솔직히 조금 궁금해.',
      '오늘은 내가 졌어. 비결이 뭐야?',
      '같이 재료 시장 가 볼래? 아, 아니 그냥 물어본 거야.',
      '이번 주 정말 즐거웠어. 마지막까지 잘 부탁해!',
      '라이벌이라서 다행이야. 아니, 친구라서.',
    ],
  },
};

// 맛 대결 과제 6종. metric(S) 은 줄지 않는 누적값이고, 진행은 그날 시작값에서 늘어난 만큼이다.
// target: 가게 단계 1 기준. 단계마다 50% 씩 커진다(5단계 = 3배). cap: 그 이상은 하루에 무리라 올리지 않는다
export const RIVAL_CHALLENGES = [
  { id: 'sell',  name: '빵 팔기',       metric: (S) => S.stats?.sold || 0,   target: 30, cap: 90 },
  { id: 'serve', name: '손님 맞이',     metric: (S) => S.stats?.served || 0, target: 20, cap: 60 },
  { id: 'bake',  name: '오븐에서 굽기', metric: (S) => S.stats?.baked || 0,  target: 30, cap: 90 },
  { id: 'pet',   name: '고양이 쓰다듬기', metric: (S) => S.stats?.pets || 0, target: 5,  cap: 8 },
  { id: 'clean', name: '매장 청소',     metric: (S) => S.stats?.cleans || 0, target: 3,  cap: 6 },
  { id: 'play',  name: '미니게임 한 판', metric: (S) => S.mini?.plays || 0,  target: 1,  cap: 2 },
];
export const RIVAL_CHALLENGE_BY_ID = Object.fromEntries(RIVAL_CHALLENGES.map((c) => [c.id, c]));
export const CHALLENGES_PER_DAY = 3;

/** 그날 이기려면 끝낸 과제 수: 2 이상 승 · 1 무승부 · 0 마롱 승 */
export const WIN_AT = 2, DRAW_AT = 1;
/** 도장: 과제 하나마다 · 승 · 무승부 · 엔딩 */
export const STAMPS = { challenge: 1, win: 3, draw: 1, lose: 0, ending: 5 };

// 무료 이벤트 상점(도장으로 교환). 모두 마을에 놓는 장식(data/town_deco.js EVENT_RAW, 받으면 보관함) — 능력치 · 재화 없음.
// 4승(과제 2개씩) + 3무승부 + 엔딩 = 31 도장이면 전부 받을 수 있다(합계 30, tools/rival_share_growth.test.mjs)
export const RIVAL_SHOP = [
  { id: 'rv_pastry_counter', kind: 'deco', name: '마카롱 살롱 진열대', cost: 8 },
  { id: 'rv_cookie_baker',   kind: 'deco', name: '쿠키 든 아기 제빵사', cost: 8 },
  { id: 'rv_pretzel_arch',   kind: 'deco', name: '프레첼 아치',        cost: 8 },
  { id: 'rv_water_bowl',     kind: 'deco', name: '고양이 돌 물그릇',    cost: 6 },
];
export const RIVAL_SHOP_BY_ID = Object.fromEntries(RIVAL_SHOP.map((i) => [i.id, i]));

// 엔딩(4승) 보상: 포토카드 · 마을 이웃 마롱(core/rival_event.js rivalNeighbor → 마을에 가판이 늘 서고 마롱이 산책한다, ui/town.js)
export const RIVAL_ENDING = { card: 'rival_friend', title: '라이벌은 친구', neighbor: 'marong' };

// 유료 기념 세트(1회 구매, 내용물 고정 · 미리 전부 공개 · 외형만 — 마을 장식 셋).
// 스토어 상품 rivalSet(data/products.js, grant.deco 로 보관함에 들어간다)은 콘솔 등록 전이라 registered: false — 이벤트 화면이 세트를 보이지 않는다(needs:human)
export const RIVAL_BUNDLE = {
  productId: 'rivalSet', registered: false, // 가격은 data/products.js PRICE_KRW 한곳
  name: '라이벌 기념 세트',
  items: [
    { id: 'rv_marong_clay',   kind: 'deco', name: '마롱 점토 인형' },
    { id: 'rv_bakery_corner', kind: 'deco', name: '살롱 모퉁이 진열' },
    { id: 'rv_cat_lamp_sign', kind: 'deco', name: '고양이 가로등 이정표' },
  ],
  // 세트는 도장 · 골드 · 젤리 · 진행을 주지 않는다(돈으로 대결을 살 수 없다)
  grants: {},
};
