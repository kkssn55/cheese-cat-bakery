// 첫 가게 진행표. 기존 '할 일'과 보상을 그대로 쓰고 각 지점까지 걸린 초만 이 기기에 기록한다.
import { GOALS } from '../data/goals.js';
import { DECO_BY_ID, giveDeco } from '../data/town_deco.js';
import { parseInbound, parseCardCode, recordInbound, claimWelcome, suggestedCoat, WELCOME_DECO } from '../data/growth.js';

const watch = GOALS.find((g) => g.id === 'watch');
const decorate = GOALS.find((g) => g.id === 'decor1');
const reached = (S, goal) => S.goal.i > GOALS.indexOf(goal) || goal.now(S) >= goal.goal;

/** 최초 카드만 적용한다. 이름을 정한 뒤에는 이미 선택한 고양이를 바꾸지 않는다. */
export function receiveCard(S, input, now = Date.now()) {
  const inbound = parseCardCode(input, now) || parseInbound(input, now);
  if (!inbound || !DECO_BY_ID[WELCOME_DECO[inbound.coat]] || !recordInbound(S, inbound, now)) return null;
  const gift = claimWelcome(S, now);
  if (!S.cat.name && S.onboarding.name == null) S.cat.coat = suggestedCoat(S);
  giveDeco(S, gift.deco);
  return gift;
}

/** 이름 → 수입 3회 → 첫 보상 수령 → 첫 꾸미기. 카드 미리보기는 먼저 열어도 인정하며 공유를 요구하지 않는다. */
export function advanceOnboarding(S, now = Date.now(), profileReady = false) {
  const o = S.onboarding;
  if (!o || o.done != null || !S.cat.name) return;
  const sec = Math.max(0, Math.floor((now - S.createdAt) / 1000));
  o.name ??= sec;
  if (profileReady) o.card ??= sec;
  if (reached(S, watch)) o.ticks3 ??= sec;
  if (S.goal.i > GOALS.indexOf(watch)) o.firstGoal ??= sec;
  if (o.firstGoal != null && reached(S, decorate)) o.decor1 ??= sec;
  if (o.decor1 != null && o.card != null) o.done = sec;
}

export function onboardingStep(S) {
  const o = S.onboarding;
  if (!o || o.done != null) return null;
  return ['name', 'ticks3', 'firstGoal', 'decor1', 'card'].find((key) => o[key] == null) || null;
}
