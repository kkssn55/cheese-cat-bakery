// Trusted server snapshots only. No client amounts, local dates or client-selected season.
import assert from 'node:assert/strict';
import { data, GOALS, idle } from './baseline.mjs';

export const kst = local => Date.parse(local + '+09:00');
const dayOf = ms => new Date(ms + 9 * 3600000).toISOString().slice(0,10);
const entry = (key, reward, extra = {}) => ({ key, reward, ...extra });

export function passDue({ month, xp, premium }, now, manual) {
  assert.match(month,/^\d{4}-(0[1-9]|1[0-2])$/);
  assert.ok(Number.isInteger(xp) && xp >= 0 && typeof premium === 'boolean');
  if (month > dayOf(now).slice(0,7)) return [];
  if (!manual && month === dayOf(now).slice(0,7)) return []; // close only past months
  const rows = [];
  data.PASS.forEach((level,i) => {
    if ((i+1)*data.PASS_XP > xp) return;
    for (const track of premium ? ['free','paid'] : ['free']) {
      if (manual && (manual.level !== i+1 || manual.track !== track)) continue;
      rows.push(entry('pass/' + month + '/' + track + '/' + (i+1),level[track]));
    }
  });
  return rows;
}

// Process a season's verified activity history. Replaying it also recovers missed grants.
// A login by itself does not manufacture an album day, a task or a village walk.
export function eventsDue({ month, schedule, activity }, now) {
  assert.ok(['album','village'].includes(schedule));
  const active = new Set(), tasks = new Set(), walks = new Set();
  for (const e of activity) {
    if (!Number.isSafeInteger(e.at) || e.at > now) continue;
    const day = dayOf(e.at);
    if (day.slice(0,7) !== month) continue;
    const n = Number(day.slice(-2)), block = Math.ceil(n/7);
    if (e.photo) active.add(day);
    if (block <= 4 && e.task) tasks.add(block);
    if (block <= 4 && e.walk && new Date(day).getUTCDay() === 6) walks.add(block);
  }
  const rows = [];
  const milestones = schedule === 'album' ? [[4,20],[9,25],[15,30],[21,35]] : [[7,10],[14,10],[21,15],[28,15]];
  const add = (kind,i,gems) => rows.push(entry('event/' + month + '/' + kind + '/' + i,{gems},{schedule}));
  for (const [need,gems] of milestones) if (active.size >= need) add('photo',need,gems);
  if (schedule === 'village') {
    for (const i of [...tasks].sort()) add('weekly',i,10);
    for (const i of [...walks].sort()) add('saturday',i,5);
  }
  return rows;
}

// Departure snapshot. Allocate the already rounded base over complete 8-second ticks.
// The paid periods are verified half-open intervals, possibly across a renewal.
export function returnDue({ from, to, saved, periods = [] }, now) {
  assert.ok(Number.isSafeInteger(from) && Number.isSafeInteger(to) && from < to && to <= now);
  const { coins, ticks, sec } = idle.offlineIncome(saved,(to-from)/1000);
  if (!ticks || !coins || !saved.cat.name) return [];
  const key = 'return/' + from + '/' + to;
  const rows = [entry(key,{ gold:coins, visits:Math.floor(sec/40) },{ from,to })];
  let covered = 0;
  for (let i=0; i<ticks; ++i) {
    const start = from + i*idle.TICK_SEC*1000;
    if (periods.some(([a,b]) => a <= start && start < b)) covered++;
  }
  const bonus = Math.floor(coins*covered/(ticks*5));
  if (bonus) rows.push(entry(key + '/premium',{gold:bonus},{requires:key}));
  return rows;
}

// One optional, verified 5% offer on the free base only. No ad SDK.
export function offerDue(base, proof) {
  if (!base || !proof?.verified || !proof.uid || proof.interval !== base.key ||
      !Number.isSafeInteger(base.from) || base.to-base.from < 3600000 || base.reward.gold < 20) return [];
  return [entry(base.key + '/offer',{gold:Math.floor(base.reward.gold/20)},
    {requires:base.key, owner:proof.uid, offerAt:base.to, day:dayOf(base.to)})];
}

export function attendanceDue({ at, priorStreak }, now) {
  if (at > now || !Number.isInteger(priorStreak) || priorStreak < 0) return [];
  return [entry('attend/' + dayOf(at), data.ATTEND[priorStreak % data.ATTEND.length])];
}

export function goalSix(s) {
  if (s.goal.i !== 5) return [];
  const played = GOALS[5].now(s) >= GOALS[5].goal;
  if (!played && GOALS[7].now(s) < 2) return [];
  const r = GOALS[5].reward;
  return [entry('goal/6',played ? r : {gold:r.gold})];
}

export const secretGift = (tick,pay,priorVisits) =>
  Math.max(10,Math.round(tick * (priorVisits ? 3 : 15) * pay));
