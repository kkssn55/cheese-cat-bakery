// Visitor-only supplement in the #42/#46 proposal. No owner gift or like payment.
export const visitGold = (tick, auto, used) =>
  Math.max(0, Math.min(300, Math.floor(5 * tick), Math.floor(auto / 100) - used));

// Synthetic server aggregates. A single pattern is not grounds for a hold.
export function screen({ cohort = false, narrow = false, repeated = false,
  restored = false, ring = false, mismatches = 0 } = {}) {
  const flags = [cohort && !narrow, repeated && !restored, ring].filter(Boolean).length;
  return mismatches >= 3 || flags >= 2 ? 'hold' : flags ? 'watch' : 'ok';
}

// In-memory contract, not a Firebase deployment. Identity, activity and amounts
// are trusted server fixtures. Each account has one optimistic revision.
export function book() {
  const accounts = new Map();
  const empty = () => ({ rev:0, day:0, last:-Infinity, used:0, targets:[], gold:0, receipts:{} });
  const read = uid => structuredClone(accounts.get(uid) ?? empty());
  async function finish({ uid, owner, id, day, time, seconds, tick, auto, signals,
    eligible = true, revoked = false }) {
    const a = read(uid);
    if (!eligible || revoked || uid === owner || owner.startsWith('npc') || day < 1 ||
        day < a.day || time < day * 86400 || time >= (day+1) * 86400 || seconds < 15) return 'invalid';
    if (Object.hasOwn(a.receipts,id)) return 'duplicate';
    if (day > a.day) Object.assign(a, { day, used:0, targets:[] });
    if (a.targets.includes(owner)) return 'duplicate';
    if (a.targets.length >= 3 || time - a.last < 90) return 'limit';
    const amount = visitGold(tick,auto,a.used);
    if (!amount) return 'empty';
    const status = screen(signals) === 'hold' ? 'held' : 'paid';
    a.used += amount;
    a.targets.push(owner);
    a.last = time;
    a.receipts[id] = { status, day, amount, time };
    if (status === 'paid') a.gold += amount;
    await Promise.resolve();
    if (a.rev !== read(uid).rev) return finish({ uid,owner,id,day,time,seconds,tick,auto,signals,eligible,revoked });
    a.rev++;
    accounts.set(uid,a);
    return status;
  }
  function review(uid,id,now,allowed) {
    const a = read(uid), r = a.receipts[id];
    if (r?.status !== 'held' || now < r.time) return 0;
    r.status = allowed && now - r.time <= 86400 ? 'paid' : 'closed';
    const amount = r.status === 'paid' ? r.amount : 0;
    a.gold += amount;
    a.rev++;
    accounts.set(uid,a);
    return amount;
  }
  return { read, finish, review };
}
