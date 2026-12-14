import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { revision } from './snapshot.mjs';
import { curves, guardedCurves, tutorial, replay } from './observed.mjs';
import { results, boundaries } from './cases.mjs';
import { server, signals } from './server.mjs';

console.log('PR #14', revision);
tutorial(process.argv.includes('--goals'));
curves();
guardedCurves();
await replay();
await server();
signals();
const report = results();
console.table(report);
assert.deepEqual(report, JSON.parse(readFileSync(new URL('expected.json', import.meta.url))));
for (const key of ['calendar','calendarSix','bestSix','bestAd','bestLight','bestMix','bestRush','allRush','allMix','bestTheme']) {
  assert.equal(report[key].newCat, 51);
  assert.equal(report[key].pass, '25/25');
}
assert.equal(report.bestSix.star, report.bestAd.star);
assert.equal(report.six.star, report.base.star - 12);
assert.equal(report.bestSix.star, report.calendar.star - 3);
assert.equal(report.bestSix.gameGems, 59 * 3);
assert.ok(report.bestRush.star < report.allRush.star);
let days = 0;
for (const [lo, hi] of boundaries()) {
  for (const id of ['milk','calico','choco','latte','mocha','berry','mint','star']) {
    assert.ok(hi.times[id] <= lo.times[id], id);
  }
  for (const [i, r] of hi.ledger.entries()) {
    const other = lo.ledger[i];
    assert.ok(r.playGold >= other.playGold && r.playGems >= other.playGems);
    assert.ok(r.auto >= other.auto);
    days++;
  }
}
assert.equal(days, 472);
console.log('PASS 8 threshold pairs x 59 days, 64 character comparisons');
console.log('PASS', Object.keys(report).length, 'x 59 days. Risks reproduced, no live changes.');
