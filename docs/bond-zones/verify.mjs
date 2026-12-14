import assert from 'node:assert/strict';
import { revision, proposal } from './source.mjs';
import { ref35, ref42, zones, basket } from './plan.mjs';
import { actions, claims, clock, gates, levels } from './checks.mjs';
import { atomic } from './atomic.mjs';
import { compare } from './progress.mjs';

console.log('PR #14', revision);
if (process.argv.includes('--sources')) {
  for (const [ref, path] of [[ref35, 'village-affection'], [ref42, 'integration-numeric-final']]) {
    const model = proposal(ref, path);
    assert.deepEqual(model.zones, zones);
    assert.deepEqual(model.baseline.purchases.map(([, id, cost, kind]) => [id, cost, kind]), basket);
    console.log('PASS prices and order', ref);
  }
}
for (const test of [levels, actions, gates, clock, claims, atomic]) {
  await test();
  console.log('PASS', test.name);
}
console.log('Observed risks reproduced: local date replay, stale saves, offline replay, summary blind spot.');
console.log('Model only: 16 contenders each for pet, mission, space and tower -> 1 commit each.');

const blocked = compare({ route: 'current' });
assert.deepEqual([blocked.last.goal, blocked.last.free, blocked.opened], [5,4,[]]);
assert.equal(compare({ pets: 0 }).last.goal, 3);
console.log('Current, no rush: goal 6 blocked, 4/9 zones open at D30.');

const print = (label, a) => console.log(label, 'core', a.coreDay, 'Lv', a.last.lv, 'opened',
  a.opened.join('/') || '-', 'balance', a.gold);
const grid = [];
for (let hours = 0; hours <= 8; hours++) {
  const row = [];
  for (const pets of [3,10,20]) {
    const a = compare({ hours, pets }, process.argv.includes('--daily') && hours === 8 && pets === 10);
    assert.equal(a.last.free, 9);
    if (hours) assert.equal(a.last.spent, 181280);
    for (const other of [row.at(-1), grid.at(-1)?.[row.length]]) {
      if (!other) continue;
      assert.ok(a.opened.length >= other.opened.length);
      other.opened.forEach((d, i) => assert.ok(a.opened[i] <= d));
      assert.ok(a.last.lv >= other.last.lv);
    }
    row.push(a);
    print(hours + 'h/' + pets, a);
  }
  grid.push(row);
}
const standard = grid[8][1];
assert.deepEqual(standard.levels, [0,0,2,3,5,8,11,16,22,29]);
assert.deepEqual(standard.opened, [8,11,16,21,27]);
assert.deepEqual([standard.coreDay, standard.extra, standard.gold], [6,1870000,390333]);
assert.deepEqual(grid[2][0].opened, [23,30]);
assert.equal(grid[0][1].coreDay, null);
assert.equal(grid.flat().filter(a => a.opened.length === 5).length, 5);
for (const opts of [{ snack: true }, { skip: 5 }]) {
  const a = compare(opts);
  print(JSON.stringify(opts), a);
  assert.deepEqual(a.opened, opts.snack ? [7,11,16,21,26] : [9,12,16,23]);
}
console.log('PASS D0–30: 27 pairs + 4 controls, all ledgers balanced. 5/27 complete all optional spaces.');
