import assert from 'node:assert/strict';
import {
  revision, start, at, state, idle, world, online, logs, rush, RUSH_MAX, DECOR, HELPERS,
  detect, DEFAULTS, key, fresh, loadLocal, open, tap, settle,
} from './source.mjs';
import { migrate, snapshot, clock, prepare, claim, commit, pack, recover, review } from './model.mjs';

const hour = 3600, day = 86400;
const income = idle.offlineIncome;
const strict = process.argv.includes('--strict');
let passed = 0, gaps = 0;
function pass(label) { console.log('PASS', label); passed++; }
function gap(label, observed, baseline) {
  assert.deepEqual(observed, baseline, label + ' — pinned observation changed');
  console.log('GAP ', label, JSON.stringify(observed));
  gaps++;
}
console.log('PR #14', revision);
assert.deepEqual([idle.TICK_SEC, idle.OFFLINE_MIN_SEC, idle.OFFLINE_MAX_SEC, rush.RUSH_SEC], [8, 60, 28800, 60]);

// Fixed examples + an independent area calculation (trapezoid until clean reaches zero).
const examples = [[-1, 0], [0, 0], [59.999, 0], [60, 6], [63, 6], [64, 7], [300, 36],
  [3600, 431], [10800, 1181], [28799, 2867], [28800, 2868], [28801, 2868], [30 * day, 2868]];
for (const [seconds, coins] of examples) assert.equal(income(fresh(), seconds).coins, coins);
pass('PR14 13 boundaries, 1h=431, 8h=30d=2868');
const initial = fresh();
const max = fresh();
max.shopLv = 5;
max.cat.level = 10;
max.cat.mood = 100;
for (const k of Object.keys(max.stations)) max.stations[k] = 15;
for (const b of Object.values(max.breads)) b.unlocked = true;
for (const d of DECOR) max.decor[d.id] = true;
for (const h of HELPERS) max.helpers[h.id] = true;
for (const k of Object.keys(max.staff)) { max.staff[k] = true; max.staffLv[k] = 10; }
const tower = { ...max, tower: true };
const furnished = { ...fresh(), decor: { plant1: true, plant2: true, rug1: true }, helpers: { berry: true } };
let cases = 0;
for (const [profile, mult] of [[initial, 1], [furnished, 1.18 * 1.1],
  [max, 40.53 * 1.96 * 1.45 * 4.4875], [tower, 40.53 * 1.96 * 1.595 * 4.4875]]) {
  for (const c of [0, 35, 100]) {
    for (const sec of [60, 64, 600, 3600, 10800, 21600, 28799, 28800, 10 * hour, day, 7 * day, 30 * day]) {
      const s = structuredClone(profile);
      s.care.clean = c;
      s.boostUntil = start + 31 * day * 1000;
      const t = Math.min(28800, sec), drain = s.helpers.berry ? 21600 : 10800;
      const end = Math.max(0, c - t * 100 / drain);
      const avg = (c + end) / 2 * Math.min(t, drain * c / 100) / t;
      const expected = Math.floor(Math.floor(t / 8) * mult * (0.75 + avg / 400));
      const r = income(s, sec);
      assert.deepEqual([r.sec, r.ticks, r.coins], [t, Math.floor(t / 8), expected]);
      assert.ok(Math.abs(r.clean - avg) < 1e-8 && Math.abs(r.endClean - end) < 1e-8);
      const pending = prepare(snapshot(s), start + sec * 1000, income);
      for (const n of [1, 2]) {
        const paid = claim(pending, pending.pending.id, n === 2);
        assert.equal(paid.save.gold - s.gold, expected * n);
        assert.equal(paid.save.stats.earned - s.stats.earned, expected * n);
        assert.equal(paid.through, start + sec * 1000);
        assert.equal(prepare(paid, paid.through, income), paid);
        cases++;
      }
    }
  }
}
pass('PR14 ↔ model normal return payout parity ×' + cases);
const base = { gold: 0, gems: 0, earned: 0, sold: 0, paid: 0, shopLv: 5, catLv: 10 };
const check = (delta, dt, limits) => detect(base, { ...base, ...delta }, dt, limits).map(h => h.rule);
const without = income(max, 28800).coins * 2, withTower = income(tower, 28800).coins * 2;
const rushCap = rush.rushCoins(RUSH_MAX, tower);
assert.deepEqual([without, withTower, rushCap], [3140156, 3454172, 369582]);
const total = withTower + rushCap;
assert.deepEqual(check({ earned: total, gold: total, sold: 720 }, 28800), []);
assert.deepEqual(check({ earned: total, gold: total }, 1), []);
pass('PR14 tower ×2 + 60s brunch rush upper bound = ' + total + ', burst margin ' + (DEFAULTS.goldBurst - total));
gap('PR14 tower retains high mood despite DESIGN §offline', income({ ...fresh(), tower: true,
  cat: { ...fresh().cat, mood: 100 } }, 28800).coins, 3155);
const threshold = DEFAULTS.goldBurst + DEFAULTS.goldPerSec;
assert.deepEqual(check({ earned: threshold }, 0), []);
assert.deepEqual(check({ earned: threshold + 1 }, 1), ['gold_rate']);
assert.deepEqual(check({ earned: 101 }, 1, { goldBurst: 100, goldPerSec: 0 }), ['gold_rate']);
assert.deepEqual(check({ sold: 56 }, 1), []);
assert.deepEqual(check({ gems: 400 }, day), []);
assert.deepEqual(check({ gems: 401 }, day), ['gems_free']);
assert.deepEqual(check({ gems: 401, paid: 1 }, 1), []);
assert.deepEqual(check({ gold: -1 }, 60), ['out_of_range']);
assert.deepEqual(detect({ ...base, sold: 4 }, base, 60).map(x => x.rule), ['stat_rollback']);
assert.deepEqual(detect({ ...base, shopLv: 2 }, base, 59).map(x => x.rule), ['level_jump']);
pass('PR14 detector limits, override, rollback, level jump, range, paid');
gap('PR14 delayed upload: 720 legitimate visits / 1 server second', check({ earned: withTower, sold: 720 }, 1), ['sold_rate']);
for (const seconds of [60, 3600, 28800, 30 * day]) {
  const sold = Math.floor(Math.min(seconds, 28800) / 40);
  const back = { ...base, sold, earned: income(tower, seconds).coins * 2 };
  assert.deepEqual(review(detect, base, back, 1, seconds), []);
  assert.deepEqual(review(detect, base, { ...back, sold: sold + 57 }, 1, seconds), ['sold_rate']);
  assert.deepEqual(review(detect, base, { ...back, earned: threshold + 1 }, 1, seconds), ['gold_rate']);
}
pass('model separately explains verified visits, excess sales and gold still flagged');
gap('PR14 balance-only jump with unchanged earned', check({ gold: 99999999 }, 1), []);

// v1 with a real missing v2 subtree, rounding boundary, unrelated progress and local-only media.
const old = fresh();
old.v = 1;
delete old.care; delete old.idle; delete old.decor;
old.gold = 2010; old.gems = 74; old.stats.earned = 9000; old.stats.sold = 13;
old.themes.strawberry = true; old.cards.open = start; old.dex.bunny = 2; old.account.rewarded = true;
old.iap.removeAds = true; old.cat.level = 3; old.staff.milk = true;
old.ovenSlots = [{ remain: 4 }]; old.breads.cheese_bread.stock = 7;
old.photos = [{ t: 1, d: 'fixture' }];
const migrated = loadLocal(old);
assert.deepEqual(migrated, migrate(old));
assert.equal(migrated.gold, 101);
assert.equal(migrated.lastSeen, start);
const v2 = structuredClone(migrated);
state.saveState();
assert.deepEqual(state.loadState(), v2);
assert.deepEqual(migrate(v2), v2);
assert.deepEqual(JSON.parse(state.exportSave()).photos, []);
assert.deepEqual(state.importSave(JSON.stringify({ ...old, photos: [] })), v2);
assert.equal(loadLocal({ ...old, gold: 2009 }).gold, 100);
const legacy = loadLocal({ ...old, ingredients: 11 });
assert.deepEqual(migrate({ ...old, ingredients: 11 }), legacy);
assert.deepEqual(legacy.ing, { flour: 3, milk: 3, egg: 3 });
pass('PR14 v1→v2 once, 2009→100 / 2010→101, legacy ingredients, local photos, cloud');
at(hour);
const restored = state.importSave(JSON.stringify(old));
gap('PR14 cloud import advances lastSeen before payout', [restored.lastSeen - start, open().gold], [3600000, 0]);
assert.equal(prepare(snapshot(old), Date.now(), income).pending.coins, income(v2, hour).coins);
pass('model preserves pre-import interval and uses migrated economy');
at(0);
for (const [choice, factor] of [['claim', 1], ['double', 2]]) {
  const s = loadLocal({ ...initial, iap: { removeAds: true } });
  at(8 * hour);
  assert.equal(open().gold, 2868);
  tap(choice); await settle();
  assert.deepEqual([s.gold, s.stats.earned, s.stats.sold, s.stats.visits], [2868 * factor, 2868 * factor, 720, 720]);
  state.loadState();
  assert.equal(open().gold, 0);
  assert.equal(state.S.stats.sold, 720);
  at(0);
}
pass('PR14 real claim handlers 1× / 2×, reopen after payment');
at(hour);
loadLocal(initial);
assert.equal(open().gold, 431);
state.loadState();
gap('PR14 close before claim, reopen: [gold, offer, sold]', [state.S.gold, open().gold, state.S.stats.sold], [0, 0, 90]);
window.Capacitor = { isNativePlatform: () => true };
loadLocal(initial); open(); tap('double'); await settle();
gap('PR14 SDK absent, native double paid', state.S.gold, 862);
loadLocal(initial); open(); tap('double'); tap('claim'); await settle();
gap('PR14 overlapping handlers (synthetic), 1× + 2×', state.S.gold, 1293);
delete window.Capacitor;
at(0);
loadLocal(initial);
at(-600); online.checkClock(); await settle();
assert.deepEqual(logs, []);
at(-601); online.checkClock(); await settle();
assert.deepEqual(logs, [['logs', 'clock_back', { ahead: 601 }]]);
assert.equal(open().gold, 0);
pass('PR14 clock_back threshold 600 / 601s, no immediate negative-time payout');
at(0);
gap('PR14 time restored after rollback, same interval offered', open().gold, 74);
loadLocal(initial);
at(30 * day);
gap('PR14 untrusted forward jump indistinguishable from long absence', open().gold, 2868);

at(0);
const truncated = '{"v":2,';
const warn = console.warn;
try {
  console.warn = () => {};
  const blank = loadLocal(truncated);
  gap('PR14 truncated JSON falls back to empty game', [blank.gold, blank.cat.name], [0, '']);
} finally { console.warn = warn; }
loadLocal(v2);
assert.throws(() => state.importSave(truncated), SyntaxError);
assert.deepEqual(state.S, v2);
gap('PR14 future schema relabelled, invalid nested state retained',
  [loadLocal({ ...v2, v: 99 }).v, loadLocal({ ...v2, care: null }).care], [2, null]);

// Recovery and idempotence, including a second window and replay of the first callback.
const row = snapshot(initial);
const end = start + hour * 1000;
for (const wall of [start - day * 1000, start, start + 30 * day * 1000]) {
  for (const basis of [{ serverElapsed: 3600000, monotonicElapsed: 8000 }, { monotonicElapsed: 3600000 }]) {
    const resolved = clock(row, { wall, ...basis });
    assert.ok(resolved.verified);
    assert.equal(prepare(row, resolved.end, income).pending.coins, 431);
  }
}
assert.deepEqual(clock(row, { wall: start - 601000 }), { end: start, verified: false, back: true });
const long = clock(row, { wall: start + 30 * day * 1000 });
assert.equal(long.verified, false);
assert.equal(prepare(row, long.end, income).pending.coins, 2868);
pass('model trusted elapsed over clock jumps, offline guest keeps 8h');
const pending = prepare(row, end, income);
const id = pending.pending.id;
assert.equal(prepare(pending, end, income), pending);
assert.equal(prepare(row, start - day * 1000, income), row);
assert.equal(prepare(row, start + 59999, income), row);
for (const first of [true, false]) {
  const paid = commit(pending, pending.rev, claim(pending, id, first));
  const rival = claim(structuredClone(pending), id, !first);
  assert.equal(commit(paid, pending.rev, rival), paid);
  for (const again of [true, false]) assert.equal(claim(paid, id, again), paid);
  assert.equal(paid.save.gold, first ? 862 : 431);
  assert.equal(paid.save.stats.sold, 90);
  for (const t of [start, end - 601000, end, end + 59000]) assert.equal(prepare(paid, t, income), paid);
  const later = prepare(paid, end + 60000, income);
  assert.equal(claim(later, id, true), later);
  assert.equal(later.pending.coins, income(paid.save, 60).coins);
}
pass('model retry / 1× vs 2× race / stale callback / clock recovery / next minute');
const owner = 'fixture';
const backup = pack(owner, pending);
const after = claim(pending, id);
for (const bad of [truncated, backup.replace('431', '999'), pack('other', pending),
  pack(owner, { ...pending, pending: { id: id + 1, coins: 431 } }),
  ...[{ gold: -1 }, { care: null }, { stations: {} }, { cat: null }, { lastSeen: 'today' }]
    .map(patch => pack(owner, { ...pending, save: { ...pending.save, ...patch } })),
  pack(owner, { ...pending, save: { ...pending.save, v: 3 } })]) {
  assert.equal(recover(owner, pending.rev, [bad]), null);
  const copy = recover(owner, pending.rev, [bad, backup]);
  assert.deepEqual(claim(copy, id), after);
}
assert.equal(recover(owner, after.rev, [backup]), null);
assert.equal(recover(owner, after.rev, [truncated, truncated]), null);
assert.throws(() => claim({ ...pending, save: { ...pending.save, gold: Number.MAX_SAFE_INTEGER } }, id), /overflow/);
const safe = recover(owner, after.rev, [truncated, backup, pack(owner, after)]);
assert.equal(claim(safe, id, true), safe);
assert.equal(safe.save.gold, 431);
pass('model corrupt primary, same-revision backup, wrong owner, schema, stale backup, quarantine');

// The existing smoke test expects an integer coin on tick one. Isolate its event sensitivity.
const firstTicks = [];
for (const time of [day, 0]) {
  at(time);
  const s = loadLocal(fresh());
  world.initWorld();
  world.update(0.1);
  s.idle.t = 7.95;
  world.update(0.1);
  assert.equal(s.stats.ticks, 1);
  firstTicks.push(s.gold);
}
gap('PR14 smoke first tick weekday vs weekend', firstTicks, [0, 1]);

console.log('PASS=' + passed + ' GAP=' + gaps + ' parity=' + cases + ' strict=' + strict);
if (strict && gaps) process.exitCode = 1;
