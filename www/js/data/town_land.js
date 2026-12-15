// 마을 땅 넓히기: 처음엔 베이커리 + 문 앞 마당 한 덩어리만 내 땅. 나머지 구역은 안개 덮인 '넓힐 수 있는 땅'.
// 땅 하나 = 구역 하나. 사려면 ① 그 구역의 원래 열림 조건(data/town_content.js ZONE_UNLOCK → goals.js UNLOCK_AT)을 채우고
// ② 코인을 낸다(구역은 모두 큰길에 닿아 있어 길 따라 넓힌다 — 맞닿음 조건은 두지 않는다: 상점가(할 일 5)가 확장 예정지(할 일 8) 뒤에 막히지 않게). 사면 그 구역(가게 · 광장 · 정류장 …)이 마을에 서고 구역 창이 열린다.
// 순수 데이터 · 계산만(DOM · three 없음). 세이브: S.land = { owned: [구역 id …] }.
import { UNLOCK_AT } from './goals.js';

export const LAND_START = ['bakery', 'front'];
/** 땅을 넓힐 수 있게 되는 할 일 조건: data/goals.js 의 UNLOCK_AT 키(목표 진행). 없는 땅(농장)은 코인만 */
export const ZONE_UNLOCK = { lot: 'expand', plaza: 'events', shops: 'shop', station: 'helpers', park: 'mini', homes: 'social' };

/** 넓힐 땅 값(코인). 그 무렵 목표 보상(60 ~ 800 코인)에 맞춘다 */
export const LAND = {
  bakery: { cost: 0 }, front: { cost: 0 },
  farm: { cost: 60 }, shops: { cost: 120 }, plaza: { cost: 180 }, lot: { cost: 300 }, park: { cost: 450 }, station: { cost: 650 }, homes: { cost: 900 },
};
/** 사는 순서 안내(구역 카드 · 테스트) */
export const LAND_ORDER = ['farm', 'lot', 'plaza', 'shops', 'park', 'station', 'homes'];

/** 땅 기록이 없는 세이브(= 땅 이전 버전)는 옮겨 올 때와 같은 규칙(landFromOldSave): 원래 조건으로 열려 있던 구역은 내 땅 */
export const landOwned = (S, id) => (S.land?.owned || landFromOldSave(S).owned).includes(id);

/**
 * 땅 상태: owned | buy(살 수 있음) | goal(할 일 조건이 남음) | gold(코인 모자람)
 * @returns {{ state: string, cost: number, goalLeft?: number }}
 */
export function landState(S, id) {
  const L = LAND[id];
  if (!L || landOwned(S, id)) return { state: 'owned', cost: 0 };
  const key = ZONE_UNLOCK[id];
  if (key && (S.goal?.i || 0) < UNLOCK_AT[key]) return { state: 'goal', cost: L.cost, goalLeft: UNLOCK_AT[key] - (S.goal?.i || 0) };
  if ((S.gold || 0) < L.cost) return { state: 'gold', cost: L.cost };
  return { state: 'buy', cost: L.cost };
}

/** 땅을 산다(세이브를 바꾼다). 성공하면 true */
export function buyLand(S, id) {
  const st = landState(S, id);
  if (st.state !== 'buy') return false;
  S.gold -= st.cost;
  S.land ||= { owned: [...LAND_START] };
  S.land.owned.push(id);
  return true;
}

/**
 * 예전 세이브(땅이 없던 버전): 원래 조건으로 이미 열려 있던 구역은 모두 내 땅으로 — 하던 마을이 사라지지 않게.
 * raw = 저장돼 있던 그대로의 객체(기본값을 섞기 전). 새 게임(raw 없음)은 시작 땅만.
 */
export function landFromOldSave(raw) {
  const gi = raw?.goal?.i || 0;
  const owned = [...LAND_START];
  if (!raw) return { owned };
  for (const id of Object.keys(LAND)) {
    if (owned.includes(id)) continue;
    const key = ZONE_UNLOCK[id];
    // 열림 조건이 없던 땅(농장)은 땅 이전 버전에서 처음부터 열려 있었다 → 옛 세이브면 할 일 진행과 상관없이 내 땅
    if (!key || (gi > 0 && gi >= UNLOCK_AT[key])) owned.push(id);
  }
  return { owned };
}
