import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../www/js/core/state.js';
import { offlineIncome } from '../www/js/core/idle.js';
import { routeAway, claimAway, cleanLabel } from '../www/js/core/offline_reward.js';

function settle(s, sec, open = false) {
  const r = offlineIncome(s, sec);
  return routeAway(s, { gold: r.coins, sec: r.sec, clean: r.clean }, s.lastSeen + sec * 1000, open);
}

for (const sec of [0, 7.999, 8, 30, 59.999, 60, 1799.999, 1800, 1800.001, 28800, 36000]) {
  test('복귀 ' + sec + '초 · 자동 지급과 수령창 경계', () => {
    const s = defaultState();
    const start = s.lastSeen;
    const reward = offlineIncome(s, sec);
    const off = settle(s, sec);
    assert.equal(!!off, sec >= 1800);
    assert.equal(s.gold, off ? 0 : reward.coins);
    assert.equal(s.lastSeen, start + sec * 1000);
    assert.equal(s.stats.earned, s.gold);
    assert.equal(reward.sec, Math.min(28800, sec));
    if (off) {
      assert.equal(claimAway(s, off, 2), reward.coins * 2);
      assert.equal(claimAway(s, off), 0);
      assert.equal(s.stats.earned, reward.coins * 2);
    }
  });
}

test('복귀 중 광고 콜백, 보상 대기 중 강제 종료, 이전 버튼 재호출', () => {
  const s = defaultState();
  const r = settle(s, 1800);
  assert.equal(settle(s, 120, true), null);
  assert.equal(s.pendingAway, r);
  const copy = JSON.parse(JSON.stringify(s));
  const before = copy.gold;
  assert.equal(settle(copy, 0), null);
  assert.equal(copy.gold, r.gold + before);
  assert.equal(claimAway(copy, r, 2), 0);
  assert.equal(settle(copy, 0), null);
  assert.equal(copy.gold, r.gold + before);
  assert.equal(claimAway(s, r, 1), r.gold);
  assert.equal(claimAway(s, r, 2), 0);
});

test('시작 청결도로부터 평균·종료값을 독립적으로 계산해 0으로 반올림하지 않는다', () => {
  const s = defaultState();
  const long = offlineIncome(s, 8 * 3600);
  assert.equal(long.endClean, 0);
  assert.equal(long.clean, 18.75);
  assert.equal(cleanLabel(long.clean), '평균 청결도 18.8%');
  s.care.clean = 1;
  const low = offlineIncome(s, 1800);
  assert.ok(low.clean > 0 && low.clean < 0.5);
  assert.equal(cleanLabel(low.clean), '평균 청결도 1% 미만');
  assert.equal(cleanLabel(0), '청소가 필요해요');
  assert.equal(cleanLabel(NaN), '청결도 확인 중');
});
