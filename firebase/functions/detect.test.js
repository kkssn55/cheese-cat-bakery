const test = require('node:test');
const assert = require('node:assert/strict');
const { detect } = require('./detect');

const base = { gold: 1000, gems: 50, earned: 5000, sold: 300, shopLv: 2, catLv: 3, paid: 0 };
const rules = (hits) => hits.map((h) => h.rule);

test('정상 플레이는 걸리지 않는다', () => {
  assert.deepEqual(detect(base, { ...base, gold: 3000, earned: 9000, sold: 380, gems: 65 }, 120), []);
  assert.deepEqual(detect(base, { ...base, earned: 5000 + 400000, sold: 2000 }, 4 * 3600), [], '오프라인 4시간 보상');
  assert.deepEqual(detect(base, { ...base, gems: 1250, paid: 1 }, 30), [], '젤리 구매');
});
test('골드 · 젤리 조작을 잡는다', () => {
  assert.ok(rules(detect(base, { ...base, earned: 99999999 }, 120)).includes('gold_rate'));
  assert.ok(rules(detect(base, { ...base, gems: 9999 }, 120)).includes('gems_free'));
  assert.ok(rules(detect(base, { ...base, shopLv: 9 }, 120)).includes('out_of_range'));
  assert.ok(rules(detect(base, { ...base, shopLv: 5 }, 10)).includes('level_jump'));
  assert.ok(rules(detect(base, { ...base, earned: 10 }, 120)).includes('stat_rollback'));
});
