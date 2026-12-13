// 목표: 한 번에 하나만 보여 주는 "다음에 할 일". 핵심 루프(재료 → 굽기 → 진열 → 손님 → 판매 → 성장 → 교감)를
// 순서대로 한 바퀴 돌게 하고, 그다음부터는 성장 목표로 다음 바퀴의 동기를 준다.
//   now(S) / goal : 진행도,  at : 씬에서 가리킬 곳(설비 id | 'cat' | 'customer' | 'board' | 'door'),  reward : 완료 보상
import { BREADS } from './breads.js';

export const GOALS = [
  { id: 'gather',  text: '밀가루와 우유를 모아요',       at: 'pantry',   goal: 4,  now: (S) => Math.min(2, S.ing.flour) + Math.min(2, S.ing.milk) + (S.stats.baked ? 4 : 0), reward: { gold: 10 } },
  { id: 'bake',    text: '오븐에서 치즈빵을 구워요',     at: 'oven',     goal: 1,  now: (S) => S.stats.baked, reward: { gold: 10 } },
  { id: 'shelf',   text: '다 구운 빵을 진열대에 올려요', at: 'oven',     goal: 1,  now: (S) => S.stats.shelved, reward: { gold: 10 } },
  { id: 'sell3',   text: '손님 3명에게 빵을 팔아요',     at: 'customer', goal: 3,  now: (S) => S.stats.served, reward: { gold: 30 } },
  { id: 'pet',     text: '손님이 준 하트로 고양이를 쓰다듬어요', at: 'cat', goal: 3, now: (S) => S.stats.pets, reward: { gold: 30 } },
  { id: 'oven2',   text: '오븐을 업그레이드해요',         at: 'oven',     goal: 2,  now: (S) => S.stations.oven, reward: { gold: 40 } },
  { id: 'crois',   text: '크루아상 레시피를 배워요',     at: 'shelf',    goal: 1,  now: (S) => +S.breads.croissant.unlocked, reward: { gold: 60 } },
  { id: 'love2',   text: '고양이와 호감도 Lv.2 되기',     at: 'cat',      goal: 2,  now: (S) => S.cat.level, reward: { gold: 100, gems: 5 } },
  { id: 'sell20',  text: '손님 20명에게 빵을 팔아요',    at: 'customer', goal: 20, now: (S) => S.stats.served, reward: { gold: 120 } },
  { id: 'milk',    text: '게시판에서 밀크를 고용해요',   at: 'board',    goal: 1,  now: (S) => +S.staff.milk, reward: { gold: 150 } },
  { id: 'pantry2', text: '재료 창고를 업그레이드해요',   at: 'pantry',   goal: 2,  now: (S) => S.stations.pantry, reward: { gold: 100 } },
  { id: 'melon',   text: '멜론빵 레시피를 배워요',       at: 'shelf',    goal: 1,  now: (S) => +S.breads.melon_pan.unlocked, reward: { gold: 200 } },
  { id: 'calico',  text: '삼색이를 고용해요',             at: 'board',    goal: 1,  now: (S) => +S.staff.calico, reward: { gold: 300 } },
  { id: 'love3',   text: '고양이와 호감도 Lv.3 되기',     at: 'cat',      goal: 3,  now: (S) => S.cat.level, reward: { gold: 300, gems: 10 } },
  { id: 'expand',  text: '가게를 넓혀요 (문을 톡)',       at: 'door',     goal: 2,  now: (S) => S.shopLv, reward: { gold: 500, gems: 10 } },
  { id: 'choco',   text: '초코를 고용해요',               at: 'board',    goal: 1,  now: (S) => +S.staff.choco, reward: { gold: 600 } },
  { id: 'tower',   text: '고양이에게 캣타워를 선물해요', at: 'tower',    goal: 1,  now: (S) => +S.tower, reward: { gems: 10 } },
  { id: 'bagu',    text: '바게트 레시피를 배워요',       at: 'shelf',    goal: 1,  now: (S) => +S.breads.baguette.unlocked, reward: { gold: 800, gems: 10 } },
];

/** 준비된 목표를 다 끝낸 뒤: 판매 목표가 조금씩 커지며 반복된다 */
export function currentGoal(S) {
  if (S.goal.i < GOALS.length) return GOALS[S.goal.i];
  const n = S.goal.i - GOALS.length, need = 40 + n * 20;
  const price = Math.max(...BREADS.filter((b) => S.breads[b.id].unlocked).map((b) => b.price));
  return { id: 'loop' + n, text: `빵 ${need}개를 팔아요`, at: 'customer', goal: need, now: (S) => S.stats.sold - S.goal.base, reward: { gold: Math.round(price * need * 0.4), gems: 3 } };
}

// 메뉴가 열리는 시점 (목표 번호). 처음에는 화면을 비워 두고, 루프를 익히면 하나씩 연다.
export const UNLOCK_AT = { shop: 5, events: 7, mini: 9, social: 9, expand: 9, helpers: 9 };
