// 첫 실행 페이싱(12-17 QA): 첫 목표 '코인 3번' 보상을 받으면 바로 다음 목표의 화분을 살 수 있어야 한다.
// 30골드였을 때 3틱 뒤 골드 32~33 → 화분 40골드까지 8초당 1골드로 약 55초 동안 할 일이 없었다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../www/js/core/state.js';
import * as I from '../www/js/core/idle.js';
import { GOALS } from '../www/js/data/goals.js';
import { DECOR } from '../www/js/data/decor.js';

const watch = GOALS.find((g) => g.id === 'watch');
const decor1 = GOALS.find((g) => g.id === 'decor1');
const plant = DECOR.find((d) => d.id === 'plant1');

/** 새 게임에서 첫 목표가 끝날 때까지 수익 틱을 돌린다(game/world.js payTick 과 같은 셈, 이벤트 · 부스트 없음 = 가장 느린 경우) */
function firstGoal() {
  const S = defaultState(); S.cat.name = '테스트';
  let acc = 0, ticks = 0;
  while (watch.now(S) < watch.goal) {
    acc += I.coinsPerTick(S, { live: false }); const pay = Math.floor(acc); acc -= pay;
    S.gold += pay; S.stats.ticks++; ticks++;
  }
  return { S, ticks, sec: ticks * I.TICK_SEC };
}

test('목표 순서: 코인 3번 → 화분 놓기(화분 40골드)', () => {
  assert.equal(GOALS.indexOf(decor1), GOALS.indexOf(watch) + 1);
  assert.equal(plant.slot, 'plant'); assert.ok(!plant.gems);
  assert.equal(Math.min(...DECOR.filter((d) => !d.gems).map((d) => d.cost)), plant.cost, '화분이 가장 싼 가구');
});

test('첫 보상을 받으면 바로 화분을 산다 — 화분 앞 정체 0초', () => {
  const { S, sec } = firstGoal();
  assert.ok(sec <= 30, `첫 목표 ${sec}초`);
  const before = S.gold, after = before + watch.reward.gold;
  assert.ok(after >= plant.cost, `보상 뒤 ${after}골드 ≥ 화분 ${plant.cost}골드 (보상 전 ${before})`);
  const wait = Math.max(0, Math.ceil((plant.cost - after) / I.coinsPerTick(S, { live: false }))) * I.TICK_SEC;
  assert.equal(wait, 0);
});

test('보상은 필요한 만큼만 — 화분을 사고 남는 돈 10골드 이하(경제 곡선 유지)', () => {
  const { S } = firstGoal();
  const left = S.gold + watch.reward.gold - plant.cost;
  assert.ok(left >= 0 && left <= 10, `화분 뒤 남는 골드 ${left}`);
  assert.equal(watch.reward.gems ?? 0, 0, '첫 보상에 보석 없음');
});
