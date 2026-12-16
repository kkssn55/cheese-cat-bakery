// 재접속과 앱 복귀가 같은 보상 경로를 쓴다. 수입·청결도·호감도 계산은 기존 공식을 유지한다.
import { OFFLINE_POPUP_SEC } from './idle.js';

export function cleanLabel(clean) {
  if (!Number.isFinite(clean)) return '청결도 확인 중';
  if (clean <= 0) return '청소가 필요해요';
  if (clean < 1) return '평균 청결도 1% 미만';
  return '평균 청결도 ' + Number(Math.min(100, clean).toFixed(1)) + '%';
}

function credit(s, gold) {
  s.gold += gold;
  s.stats.earned += gold;
}

// 클릭 두 번이나 늦게 돌아온 광고 콜백이 같은 보상을 다시 지급할 수 없다.
export function claimAway(s, reward, mult = 1) {
  if (!reward || reward !== s.pendingAway || (mult !== 1 && mult !== 2)) return 0;
  s.pendingAway = null;
  const gold = reward.gold * mult;
  credit(s, gold);
  return gold;
}

export function routeAway(s, reward, now, dialogOpen = false) {
  s.lastSeen = now;
  // 이전 세션에 30분 이상 보상이 떠 있을 때 강제 종료한 경우, 기존 기본 보상은 한 번만 자동 정산한다.
  if (!dialogOpen) claimAway(s, s.pendingAway);
  if (!reward?.gold) return null;
  if (reward.sec < OFFLINE_POPUP_SEC || dialogOpen) {
    credit(s, reward.gold);
    return null;
  }
  s.pendingAway = reward;
  return reward;
}
