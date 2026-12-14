import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { prepare, objects, reports, head } from './sources.mjs';

if (process.argv.includes('--objects')) {
  console.log(objects.join(' '));
  process.exit(0);
}
function output(file, data) {
  const path = join(import.meta.dirname, file);
  if (process.argv.includes('--write')) writeFileSync(path, data);
  else assert.equal(readFileSync(path, 'utf8'), data, file + ' differs');
}
function child({ dir, gitDir }, script, ...args) {
  return JSON.parse(execFileSync(process.execPath, [join(import.meta.dirname, script), dir, ...args],
    { env: { ...process.env, GIT_DIR: gitDir }, encoding: 'utf8' }));
}
const original = prepare(false), latest = prepare(true);
const pairs = [];
for (const [id] of reports) {
  const a = child(original, 'replay.mjs', 'pinned', id);
  const b = child(latest, 'replay.mjs', 'latest', id);
  assert.equal(a.length, b.length);
  a.forEach((r, i) => {
    const t = b[i];
    assert.deepEqual([r.pr,r.caseId,r.day], [t.pr,t.caseId,t.day]);
    assert.ok(Number.isInteger(t.gold) && Number.isInteger(r.gold));
    pairs.push([id,r.caseId,r.day,r.gold,t.gold,t.gold-r.gold,r.gems,t.gems,r.star,t.star,r.detail,t.detail]);
  });
  console.log('PASS', id, a.length, 'paired checkpoints');
}
const header = 'pr,scenario,sourceDay,goldBefore,goldLatest,deltaG,gemsBefore,gemsLatest,starD0Before,starD0Latest,detailBefore,detailLatest';
output('replay.csv', header + '\n' + pairs.map(r => r.join(',')).join('\n') + '\n');
console.log('PASS', head, pairs.length, 'rows');
const season = child(latest, 'season.mjs');
function lookup(pr, scenario, day) {
  const match = pairs.filter(r => r[0] === pr && r[1] === scenario && r[2] === day);
  assert.equal(match.length, 1);
  return { gold:match[0][4], gems:match[0][7], star:match[0][9] };
}
const bond = lookup(49,'move',30), events = lookup(52,'base',30);
const returns = lookup(53,'none',30), shift = lookup(54,'quiet',30);
assert.equal(returns.gold - bond.gold, season.laterGoals[0]);
assert.equal(returns.gems + 900 - shift.gems, season.laterGoals[1]);
assert.equal(events.gems, returns.gems);
assert.deepEqual([lookup(48,'none',31).gems, shift.gems, returns.gems + 900], [795,847,902]);
assert.equal(pairs.length,52);
for (const r of pairs) {
  assert.equal(r[6],r[7], 'jelly drift');
  assert.equal(r[8],r[9], 'hire day drift');
}
output('season.json', JSON.stringify(season,null,2) + '\n');
console.log('PASS', season.calendar.length, 'calendar cases,', season.rollover.length, 'rollover sequences');
