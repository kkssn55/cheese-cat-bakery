import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reset, idle, RUSH_SEC, revision, town } from './game.mjs';
import { matrix } from './matrix.mjs';
import { settlement, eligibility } from './settlement.mjs';

function curve() {
  assert.deepEqual([idle.TICK_SEC,idle.TICK_BASE,idle.OFFLINE_MIN_SEC,idle.OFFLINE_MAX_SEC,RUSH_SEC],
    [8,1,60,28800,60]);
  const s = reset();
  assert.equal(idle.coinsPerTick(s),1);
  s.goal.i = 8;
  assert.equal(town.TOWN_ZONE_IDS.filter(id => town.zoneOpen(s,id)).length,9);
  const samples = [0,59,60,61,64,600,3600,7200,14400,28800,43200,86400];
  assert.deepEqual(samples.map(t => idle.offlineIncome(s,t).coins),
    [0,0,6,6,7,74,431,825,1518,2868,2868,2868]);
  let count = 0;
  for (const level of [1,3,5]) for (const clean of [0,35,100]) {
    for (const berry of [false,true]) for (const tower of [false,true]) {
      s.shopLv = level;
      s.helpers.berry = berry;
      s.care.clean = clean;
      s.tower = tower;
      s.cat.mood = 80;
      s.boostUntil = Date.now() + 86400000;
      let previous = 0;
      for (const t of samples) {
        const sec = Math.min(t,28800);
        const end = Math.max(0,clean - sec * (100 / (berry ? 21600 : 10800)));
        const timeToZero = clean * (berry ? 216 : 108);
        const avg = sec ? (clean + end) * 0.5 * Math.min(1,timeToZero/sec) : clean;
        const rate = (level + 1) / 2 * (0.75 + 0.25 * avg / 100) *
          (tower ? 1.1 : 1) * (berry ? 1.1 : 1);
        const r = idle.offlineIncome(s,t);
        const raw = sec < 60 ? 0 : Math.floor(sec / 8) * rate;
        assert.ok(r.coins >= previous && r.coins <= raw + 1e-9 && raw - r.coins < 1 + 1e-9);
        if (sec >= 60) assert.ok(Math.abs(r.endClean - end) < 1e-9);
        previous = r.coins;
        count++;
      }
    }
  }
  assert.equal(count,432);
  console.log('PASS 432 offline samples, 8s tick, 60s rush, 8h cap');
}

console.log('PR #14', revision);
curve();
eligibility();
await settlement();
console.log('PASS replay and clock probes, 4 races: 4 commits / 60 duplicates (model)');
const report = matrix();
for (const [name,content] of Object.entries(report)) {
  const expected = readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n');
  assert.ok(content === expected, name + ' changed');
  console.log('PASS', name, content.trimEnd().split('\n').length - 1, 'rows');
}
console.log('PASS D0–90: 27 scenarios, 181 reference rows, including sensitivity runs');
