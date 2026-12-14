import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';
import { head, previous, observe, state, CUSTOMERS } from './baseline.mjs';
import { kst, passDue, eventsDue, returnDue, offerDue, attendanceDue, goalSix, secretGift } from './rules.mjs';
import { open, wallet, apply } from './ledger.mjs';

const report = { head, previous, observed:observe() };
const dir = mkdtempSync(join(tmpdir(),'liveops-ledger-'));
process.on('exit', () => rmSync(dir,{recursive:true,force:true}));
const path = join(dir,'audit.sqlite');
let db = open(path);
const sum = (rows,key) => rows.reduce((n,r) => n + (r.reward[key] ?? 0),0);
const totals = w => [w.gold,w.gems,w.energy,w.visits,w.themes];
const hour = 3600000, day = 24*hour;
const saved = state.defaultState();
saved.cat.name = '모찌';
const now = kst('2029-09-01T04:00:00'); // first Saturday; pass expires at midnight
const midnight = now - 4*hour;
const season = { month:'2029-08', xp:1000, premium:true };
const premium = [[kst('2029-08-01T00:00:00'),midnight]];
const closing = passDue(season,now);
const manual = (level,track) => passDue(season,now,{level,track});
assert.deepEqual([closing.length,sum(closing,'gold'),sum(closing,'gems'),sum(closing,'energy')],[20,74000,575,60]);
assert.equal(passDue({...season,premium:false},now).length,10);
assert.equal(passDue({...season,xp:999},now).length,18);
assert.equal(passDue({...season,month:'2029-09'},now).length,0);
assert.equal(passDue({...season,month:'2029-10'},now,{track:'paid',level:10}).length,0);
assert.equal(manual(11,'paid').length,0);
assert.equal(manual(1,'unknown').length,0);

function activity(month,n) {
  const start = kst(month + '-01T00:00:00');
  return Array.from({length:n},(_,i) => ({at:start+i*day,photo:true,task:true,walk:true}));
}
const oldAlbum = eventsDue({month:'2029-08',schedule:'album',activity:activity('2029-08',31)},now);
const walk = eventsDue({month:'2029-09',schedule:'village',activity:[{at:now,walk:true}]},now);
const login = attendanceDue({at:now,priorStreak:6},now);
assert.deepEqual([sum(oldAlbum,'gems'),sum(walk,'gems'),sum(login,'gems')],[110,5,50]);
const period = {from:now-8*hour,to:now,saved,periods:premium};
const away = returnDue(period,now);
const uid = 'returning';
const verified = (base,owner=uid) => offerDue(base,{verified:true,interval:base.key,uid:owner});
const offer = verified(away[0]);
assert.deepEqual([away[0].reward.gold,away[1].reward.gold,offer[0].reward.gold],[2887,288,144]);
assert.equal(offerDue(away[0],{verified:false,interval:away[0].key,uid}).length,0);
assert.equal(offerDue(away[0],{verified:true,interval:'unrelated',uid}).length,0);

// One response can be retried in full. A user may have collected some of it manually.
const bundle = [...closing,...oldAlbum,...away,...login,...walk];
const expected = [77319,740,60,720,['starnight']];
apply(db,uid,manual(1,'free'));
assert.throws(() => apply(db,uid,offer), /base pending/);
assert.throws(() => apply(db,uid,bundle,true), /interrupted/);
db.close();
db = open(path);
assert.deepEqual(totals(wallet(db,uid)),[500,0,0,0,[]]);
assert.equal(apply(db,uid,bundle).length,bundle.length-1);
assert.deepEqual(totals(wallet(db,uid)),[77175,740,60,720,['starnight']]);
assert.equal(apply(db,uid,offer).length,1);
db.close();
db = open(path);
assert.equal(apply(db,uid,[...bundle,...offer]).length,0);
assert.deepEqual(totals(wallet(db,uid)),expected);
assert.throws(() => apply(db,uid,attendanceDue({at:now,priorStreak:0},now)),/conflicting snapshot/);
assert.throws(() => apply(db,uid,returnDue({...period,from:period.from+8000},now)),/overlapping/);
assert.throws(() => returnDue(period,now-1));
assert.throws(() => returnDue({...period,to:period.from-1},now));
assert.deepEqual(totals(wallet(db,uid)),expected);
report.boundary = { order:[...bundle,...offer].map(r => r.key), base:2887, passBonus:288,
  optional:144, wallet:totals(wallet(db,uid)) };

// Test arrival order independently from the order of postings inside a settlement.
function* permutations(groups) {
  if (!groups.length) yield [];
  for (let i=0;i<groups.length;i++) {
    const rest = groups.filter((_,j) => i !== j);
    for (const tail of permutations(rest)) yield [groups[i],...tail];
  }
}
const memory = open(':memory:');
let count = 0;
for (const order of permutations([closing,manual(10,'paid'),oldAlbum,away,login,walk])) {
  const id = 'order-' + count++;
  for (const group of order) apply(memory,id,group);
  apply(memory,id,verified(away[0],id));
  assert.deepEqual(totals(wallet(memory,id)),expected);
  assert.equal(apply(memory,id,bundle).length,0);
}
assert.equal(count,720);
memory.close();
report.permutations = count;

// Dedicated connections start together. Full retries race manual claims and old-season closeout.
const contenders = [bundle,closing,manual(10,'paid'),oldAlbum,away,login,walk,bundle];
const gate = new SharedArrayBuffer(4);
const workers = contenders.map(rows => new Worker(new URL('contender.mjs',import.meta.url),{
  workerData:{path,uid:'concurrent',rows,gate}
}));
const settled = workers.map(async worker => {
  const [ready] = await once(worker,'message');
  assert.equal(ready,'ready');
  return worker;
});
await Promise.all(settled);
const completed = workers.map(worker => Promise.all([once(worker,'message'),once(worker,'exit')]));
const latch = new Int32Array(gate);
Atomics.store(latch,0,1);
Atomics.notify(latch,0);
const winners = (await Promise.all(completed)).flatMap(([[keys],[code]]) => {
  assert.equal(code,0);
  return keys;
});
assert.deepEqual(winners.sort(),bundle.map(r => r.key).sort());
assert.deepEqual(totals(wallet(db,'concurrent')),[77175,740,60,720,['starnight']]);
report.race = { workers:workers.length, attempts:contenders.flat().length, unique:winners.length,
  duplicates:contenders.flat().length-winners.length };

// Real clock boundaries. No season, daily or weekend multipliers in the free base.
report.windows = [];
for (const seconds of [59,60,3599,3600,28800,28801,86400]) {
  const input = {...period,from:now-seconds*1000};
  const empty = returnDue({...input,periods:[]},now);
  const full = returnDue({...input,periods:[[input.from,now],[input.from,now]]},now);
  const partial = returnDue(input,now);
  const base = sum(empty,'gold');
  assert.equal(sum(full,'gold'),base + Math.floor(base/5));
  assert.equal(sum(verifiedIfPresent(full),'gold'),seconds>=3600 ? Math.floor(base/20) : 0);
  assert.equal(sum(partial,'visits'),sum(empty,'visits'));
  report.windows.push({seconds,base,full:sum(full,'gold'),untilMidnight:sum(partial,'gold')});
}
function verifiedIfPresent(rows) { return rows.length ? verified(rows[0]) : []; }
assert.deepEqual(report.windows.map(r=>r.base),[0,7,440,441,2887,2887,2887]);
const renewed = returnDue({...period,periods:[...premium,[midnight,now]]},now);
assert.equal(sum(renewed,'gold'),3464);
// A late entitlement can add the missing bonus without reissuing base or visits.
const baseOnly = returnDue({...period,periods:[]},now);
apply(db,'delayed',baseOnly);
assert.equal(apply(db,'delayed',away).length,1);
assert.deepEqual(totals(wallet(db,'delayed')),[3175,0,0,720,[]]);
const later = returnDue({...period,from:now,to:now+hour},now+hour);
assert.equal(apply(db,uid,later).length,1);
assert.equal(apply(db,uid,verified(later[0])).length,0); // offer cooldown leaves base untouched
assert.throws(() => apply(db,'concurrent',offer),/wrong offer owner/);
const sameDay = returnDue({...period,from:now+11*hour,to:now+12*hour},now+12*hour);
assert.equal(apply(db,uid,[...sameDay,...verified(sameDay[0])]).length,1);
const after = returnDue({...period,from:now+23*hour,to:now+24*hour},now+24*hour);
assert.equal(apply(db,uid,[...after,...verified(after[0])]).length,2);
assert.equal(wallet(db,uid).gold,expected[0]+441*3+22);

// Different KST dates are not sufficient when the prior offer is under 12 hours old.
const previousEvening = returnDue({...period,from:midnight-6*hour,to:midnight-5*hour},now);
apply(db,'cooldown',[...previousEvening,...verified(previousEvening[0],'cooldown')]);
apply(db,'cooldown',away);
assert.equal(apply(db,'cooldown',verified(away[0],'cooldown')).length,0);

// Another month repeats the currency but not the permanent theme. A new entitlement
// cannot retroactively add the paid track to an archived free season.
const next = {...season,month:'2029-09'};
const october = kst('2029-10-01T00:00:00');
assert.equal(apply(db,'repeat',closing).length,20);
assert.equal(apply(db,'repeat',passDue(next,october)).length,20);
assert.deepEqual(totals(wallet(db,'repeat')),[148000,1150,120,0,['starnight']]);
apply(db,'new-pass',passDue({...season,premium:false},october));
apply(db,'new-pass',passDue(next,october));
assert.deepEqual(totals(wallet(db,'new-pass')),[90000,620,90,0,['starnight']]);

// Day seven can earn a photo milestone, weekly task and Saturday walk at once.
const april = activity('2029-04',30);
const events = entries => eventsDue({month:'2029-04',schedule:'village',activity:entries},now);
const firstWeek = april.slice(0,7).map((e,i) => ({...e,task:i===6}));
const before = events(firstWeek.slice(0,6));
apply(db,'triple',before);
const triple = events(firstWeek);
const newKeys = apply(db,'triple',triple);
assert.equal(newKeys.length,3);
report.simultaneous = newKeys;
assert.equal(sum(triple,'gems'),25);
assert.equal(apply(db,'triple',triple).length,0);
assert.equal(apply(db,'triple',events([...april,...april].reverse())).length,9);
assert.equal(wallet(db,'triple').gems,110);
assert.throws(() => apply(db,'triple',eventsDue({month:'2029-04',schedule:'album',activity:april},now)), /calendar conflict/);
assert.equal(wallet(db,'triple').gems,110);
assert.equal(events(Array(7).fill({at:april[0].at,photo:true})).length,0);
assert.equal(events([{at:april[0].at,walk:true}]).length,0); // Sunday
assert.equal(events([{at:now,walk:true}]).length,0);
assert.equal(eventsDue({month:'2029-09',schedule:'village',activity:[{at:now+1,walk:true}]},now).length,0);

report.calendar = [];
for (const [month,days] of [['2029-02',28],['2032-02',29],['2029-04',30],['2029-03',31]]) {
  const history = activity(month,days);
  const end = history.at(-1).at+day;
  const rows = eventsDue({month,schedule:'village',activity:history},end);
  assert.deepEqual([rows.length,sum(rows,'gems')],[12,110]);
  const walks = history.filter(e=>new Date(e.at+9*hour).getUTCDay()===6);
  if (walks.length===5) assert.equal(eventsDue({month,schedule:'village',
    activity:[{at:walks[4].at,walk:true}]},end).length,0);
  const late = eventsDue({month,schedule:'village',activity:history.slice(20)},end);
  report.calendar.push({month,days,saturdays:walks.length,full:sum(rows,'gems'),late21:sum(late,'gems')});
}

const goal = state.defaultState();
goal.goal.i = 5;
goal.decor.plant1 = true;
assert.equal(goalSix(goal).length,0);
goal.decor.rug1 = true;
apply(db,'decor',goalSix(goal));
assert.deepEqual(totals(wallet(db,'decor')),[60,0,0,0,[]]);
goal.stats.rush = 1;
assert.deepEqual(goalSix(goal)[0].reward,{gold:60,energy:5});
apply(db,'both',goalSix(goal));
assert.deepEqual(totals(wallet(db,'both')),[60,0,5,0,[]]);
assert.throws(() => apply(db,'decor',goalSix(goal)), /conflicting snapshot/);
assert.equal(wallet(db,'decor').gold,60);
goal.goal.i = 6;
assert.equal(goalSix(goal).length,0);
report.secretGuests = {};
for (const c of CUSTOMERS.filter(c => c.secret)) {
  const pair = [0,1].map(n => secretGift(1,c.pay,n));
  assert.deepEqual(pair,[report.observed.guests[c.id][0][0],c.pay===3 ? 10 : 12]);
  report.secretGuests[c.id] = pair;
}
db.close();
const file = join(import.meta.dirname,'expected.json');
const text = JSON.stringify(report,null,2)+'\n';
if (process.argv.includes('--write')) writeFileSync(file,text);
else assert.equal(readFileSync(file,'utf8'),text);
console.log('PASS',head,'8s/1G, 60s rush,',report.observed.rolloverCases,'rollovers');
console.log('PASS',count,'orders,',report.windows.length,'windows,',report.calendar.length,'months');
console.log('PASS SQLite',report.race);
console.log('PASS rollback, reopen, premium, attendance, calendar, goal and secret gifts');
