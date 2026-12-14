// Proposed contract only. Each returned snapshot represents one atomic commit
// conditional on the prior revision. No device or server writes.
import { createHash } from 'node:crypto';

const uint = n => Number.isSafeInteger(n) && n >= 0;
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const level = (n, max) => uint(n) && n >= 1 && n <= max;
export function migrate(raw) {
  const s = structuredClone(raw);
  if (![1, 2].includes(s?.v) || ![s.lastSeen, s.gold, s.gems, s.stats?.earned, s.stats?.sold].every(uint)
      || typeof s.cat?.name !== 'string' || !level(s.shopLv, 5) || !level(s.cat.level, 10)
      || ![s.breads, s.iap, s.stations, s.staff, s.staffLv, s.helpers].every(record)
      || !['pantry', 'oven', 'shelf', 'counter'].every(k => level(s.stations[k], 15))
      || !['milk', 'calico', 'choco'].every(k => level(s.staffLv[k], 10))
      || !s.breads.cheese_bread?.unlocked) throw Error('invalid save');
  if (s.v === 1) {
    s.gold = Math.round(s.gold / 20);
    s.ovenSlots = [];
    for (const bread of Object.values(s.breads)) bread.stock = 0;
    s.care ??= { clean: 100 };
    s.idle ??= { t: 0, acc: 0 };
    s.decor ??= {};
    s.v = 2;
  }
  if (!record(s.decor) || !record(s.idle)) throw Error('missing progress');
  if (!(Number.isFinite(s.care?.clean) && s.care.clean >= 0 && s.care.clean <= 100))
    throw Error('invalid clean');
  if (typeof s.ingredients === 'number') {
    const each = Math.floor(s.ingredients / 3);
    s.ing = { flour: each, milk: each, egg: each };
    delete s.ingredients;
    if (s.stats.served > 0) { s.goal.i = 3; s.stats.baked ||= 1; s.stats.shelved ||= 1; }
  }
  return s;
}

export function snapshot(s) {
  return { save: migrate(s), through: s.lastSeen, rev: 0, pending: null };
}

// Prefer the elapsed interval between paired trusted timestamps, then a
// continuous clock covering suspend in the same boot. Wall time is a fallback
// for an offline guest, never evidence of deliberate clock abuse on its own.
export function clock(row, { wall, serverElapsed, monotonicElapsed }) {
  const elapsed = [serverElapsed, monotonicElapsed].find(uint);
  const verified = elapsed !== undefined;
  const end = verified ? row.through + elapsed : wall;
  if (!uint(end) || !uint(wall)) throw Error('invalid clock');
  return { end: Math.max(row.through, end), verified, back: row.through - wall > 600000 };
}

// 'end' is validated elapsed time mapped onto the same timeline as 'through'.
// Keep the largest covered time even on a device clock rollback.
export function prepare(row, end, income) {
  if (!uint(end) || row.pending || end <= row.through) return row;
  const reward = income(row.save, (end - row.through) / 1000);
  if (!uint(reward.coins)) throw Error('invalid income');
  if (!reward.coins) return row;
  const next = structuredClone(row);
  next.rev++;
  next.pending = { id: next.rev, coins: reward.coins };
  next.save.care.clean = reward.endClean;
  next.save.lastSeen = end;
  for (const k of ['sold', 'visits', 'served']) {
    next.save.stats[k] = (next.save.stats[k] ?? 0) + Math.floor(reward.sec / 40);
  }
  next.through = end; // consume the entire absence, including time beyond the cap
  return next;
}

export function claim(row, id, verifiedDouble = false) {
  if (!row.pending || row.pending.id !== id) return row;
  const next = structuredClone(row);
  const gold = next.pending.coins * (verifiedDouble === true ? 2 : 1);
  if (!uint(next.save.gold + gold) || !uint(next.save.stats.earned + gold)) throw Error('overflow');
  next.save.gold += gold;
  next.save.stats.earned += gold;
  next.pending = null;
  next.rev++;
  return next;
}

// A checksum detects accidental corruption, not forgery. The owner and the
// committed revision come from outside the candidate copies.
const checksum = text => createHash('sha256').update(text).digest('hex');
export function pack(owner, row) {
  const text = JSON.stringify({ owner, row });
  return JSON.stringify({ text, digest: checksum(text) });
}
export function recover(owner, committed, copies) {
  for (const raw of copies) {
    try {
      const { text, digest } = JSON.parse(raw);
      if (checksum(text) !== digest) continue;
      const { owner: who, row } = JSON.parse(text);
      if (who !== owner || row.rev !== committed || !uint(row.rev) || !uint(row.through)) continue;
      if (row.save?.lastSeen !== row.through) continue;
      if (row.pending !== null && (row.pending.id !== row.rev || !uint(row.pending.coins) || !row.pending.coins)) continue;
      row.save = migrate(row.save);
      return row;
    } catch { /* try the next intact copy */ }
  }
  return null; // quarantine, never silently persist a fresh save
}

// Re-read on conflict. A stale writer must never replace the winner.
export function commit(current, expectedRev, next) {
  return current.rev === expectedRev && next.rev === expectedRev + 1 ? next : current;
}

// Use only an independently accepted interval, never a client-supplied sold
// allowance. Keep the original detector results available for diagnostics.
export function review(detect, prev, next, dt, acceptedSeconds = 0) {
  const visits = Math.floor(Math.min(28800, Math.max(0, acceptedSeconds)) / 40);
  const adjusted = { ...next, sold: next.sold - Math.min(visits, Math.max(0, next.sold - prev.sold)) };
  return detect(prev, adjusted, dt).map(h => h.rule);
}
