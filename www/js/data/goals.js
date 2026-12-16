// 목표: 한 번에 하나만 보여 주는 "다음에 할 일". 반자동 경영 루프(수익 지켜보기 → 꾸미기 → 관리 → 교감 → 성장)를
// 한 바퀴 돌게 하고, 그다음부터는 성장 목표로 다음 바퀴의 동기를 준다.
//   now(S) / goal : 진행도,  at : 씬에서 가리킬 곳,  reward : 완료 보상
import { BREADS } from './breads.js';
import { DECOR } from './decor.js';

const decorN = (S) => DECOR.filter((d) => S.decor[d.id]).length;

export const GOALS = [
  // 보상 40: 첫 수입 3번(약 3골드) + 40 ≥ 다음 목표의 화분 40골드. 30이면 화분 앞에서 8초당 1골드를 55초 기다렸다(12-17 QA 첫 실행 페이싱).
  { id: 'watch',   text: '계산대에 코인이 들어와요 (3번)', goal: 3,  now: (S) => S.stats.ticks, reward: { gold: 40 } },
  { id: 'decor1',  text: '가게를 꾸며요: 화분 놓기',        goal: 1,  now: (S) => decorN(S), reward: { gold: 30 } },
  { id: 'clean',   text: '바닥 먼지를 치워요',             goal: 1,  now: (S) => S.stats.cleans, reward: { gold: 20 } },
  { id: 'pet',     text: '손님이 준 하트로 고양이를 쓰다듬어요', goal: 3, now: (S) => S.stats.pets, reward: { gold: 40 } },
  { id: 'upgrade', text: '계산대를 업그레이드해요',         goal: 2,  now: (S) => S.stations.counter, reward: { gold: 40 } },
  { id: 'rush',    text: '오븐을 톡! 오븐 러시 한 판',      goal: 1,  now: (S) => S.stats.rush, reward: { gold: 60, energy: 5 } },
  { id: 'crois',   text: '크루아상 메뉴를 배워요',          goal: 1,  now: (S) => +S.breads.croissant.unlocked, reward: { gold: 60 } },
  { id: 'decor3',  text: '가구 3개로 꾸며요',               goal: 3,  now: (S) => decorN(S), reward: { gold: 100, gems: 5 } },
  { id: 'love2',   text: '고양이와 호감도 Lv.2 되기',       goal: 2,  now: (S) => S.cat.level, reward: { gold: 100, gems: 5 } },
  { id: 'milk',    text: '게시판에서 밀크를 고용해요',       goal: 1,  now: (S) => +S.staff.milk, reward: { gold: 120 } },
  { id: 'visit20', text: '손님 20마리를 맞이해요',          goal: 20, now: (S) => S.stats.visits, reward: { gold: 150 } },
  { id: 'melon',   text: '멜론빵 메뉴를 배워요',            goal: 1,  now: (S) => +S.breads.melon_pan.unlocked, reward: { gold: 200 } },
  { id: 'calico',  text: '삼색이를 고용해요',               goal: 1,  now: (S) => +S.staff.calico, reward: { gold: 250 } },
  { id: 'tower',   text: '고양이에게 캣타워를 선물해요',     goal: 1,  now: (S) => +S.tower, reward: { gems: 10 } },
  { id: 'love3',   text: '고양이와 호감도 Lv.3 되기',       goal: 3,  now: (S) => S.cat.level, reward: { gold: 300, gems: 10 } },
  { id: 'expand',  text: '가게를 넓혀요 (오른쪽 위 확장)',goal: 2,  now: (S) => S.shopLv, reward: { gold: 400, gems: 10 } },
  { id: 'choco',   text: '초코를 고용해요',                 goal: 1,  now: (S) => +S.staff.choco, reward: { gold: 500 } },
  { id: 'decor6',  text: '가구 6개로 꾸며요',               goal: 6,  now: (S) => decorN(S), reward: { gold: 800, gems: 10 } },
  { id: 'bagu',    text: '바게트 메뉴를 배워요',            goal: 1,  now: (S) => +S.breads.baguette.unlocked, reward: { gold: 800, gems: 10 } },
];

/** 준비된 목표를 다 끝낸 뒤: 손님 맞이 목표가 조금씩 커지며 반복된다 */
export function currentGoal(S) {
  if (S.goal.i < GOALS.length) return GOALS[S.goal.i];
  const n = S.goal.i - GOALS.length, need = 30 + n * 15;
  const top = Math.max(...BREADS.filter((b) => S.breads[b.id].unlocked).map((b) => b.unlock), 100);
  return { id: 'loop' + n, text: `손님 ${need}마리를 맞이해요`, goal: need, now: (S) => S.stats.visits - S.goal.base, reward: { gold: Math.round(top * 0.3 + need * 10), gems: 3 } };
}

// 메뉴가 열리는 시점 (목표 번호). 처음에는 화면을 비워 두고, 루프를 익히면 하나씩 연다.
export const UNLOCK_AT = { shop: 5, events: 6, mini: 8, social: 8, expand: 8, helpers: 8 };
