import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import {
  revision, ready, idle, meta, state, data, goals, world as G, reset, shift, detect,
  STAFF, CARDS, COATS, CUSTOMERS, DEX_GEMS, SECRET_CHANCE, RUSH_SEC,
} from './source.mjs';
import { curve, run } from './economy.mjs';
import { account, apply, creditAd, crew, guests } from './policy.mjs';

const ids = list => list.map(d => d.id);
const actual = {};
const pass = msg => console.log('PASS', msg);
console.log('PR #14', revision);
assert.deepEqual([idle.TICK_SEC, idle.TICK_BASE, idle.OFFLINE_MAX_SEC, RUSH_SEC], [8, 1, 28800, 60]);
assert.deepEqual([...ids(STAFF), ...ids(data.HELPERS)], crew);
assert.deepEqual(ids(CUSTOMERS), guests);
assert.deepEqual(ready, []);
assert.deepEqual([COATS.length, CARDS.length, CARDS.filter(c => c.id !== 'starter').length], [5, 12, 11]);
assert.deepEqual([goals.GOALS[5].id, goals.UNLOCK_AT.events, data.FLYER_GOAL], ['rush', 6, 8]);
assert.deepEqual([data.AD_GEMS, data.AD_LIMIT.gems, data.AD_LIMIT.guest], [10, 3, 3]);
assert.deepEqual(DEX_GEMS, { normal: 2, secret: 10 });
assert.deepEqual([idle.offlineIncome(reset(), 3600).coins, idle.offlineIncome(reset(), 28800).coins], [431, 2868]);
pass('roster, free coats distinct from crew, cards, active dex, gates, 8s income');

// Execute actual hire functions at the affordability and shop boundaries.
let routes = 0;
for (const d of [...STAFF, ...data.HELPERS]) {
  for (const currency of ['gold', 'gems']) {
    const cost = currency === 'gold' ? (d.cost ?? d.gold) : d.gems;
    if (!cost) continue;
    const s = reset();
    const hire = () => d.needShop ? meta.hireHelper(d.id, currency) : G.hireStaff(d.id);
    s[currency] = cost;
    if (d.needShop) {
      s.shopLv = d.needShop - 1;
      assert.equal(hire(), false);
      assert.equal(s[currency], cost);
      s.shopLv++;
    }
    s[currency]--;
    assert.equal(hire(), false);
    assert.equal(s[currency], cost - 1);
    s[currency]++;
    assert.equal(hire(), true);
    assert.equal(s[currency], 0);
    s.gems = s.gold = 50000;
    state.saveState();
    state.loadState();
    assert.equal(hire(), false);
    if (d.needShop) assert.equal(meta.hireHelper(d.id, currency === 'gold' ? 'gems' : 'gold'), false);
    assert.deepEqual([state.S.gold, state.S.gems], [50000, 50000]);
    routes++;
  }
}
assert.equal(routes, 12);
const locked = reset();
locked.shopLv = 5;
locked.gold = 999999;
assert.equal(meta.hireHelper('star', 'gold'), false);
assert.equal(locked.gold, 999999);
pass('12 purchase paths, insufficient funds, shop locks, repeat and cross-currency after reload');

const s = reset();
s.gold = 68150;
for (const d of STAFF) assert.ok(G.hireStaff(d.id));
for (const d of data.HELPERS.filter(h => h.gold)) {
  while (s.shopLv < d.needShop) assert.ok(meta.expandShop());
  assert.ok(meta.hireHelper(d.id, 'gold'));
}
assert.equal(s.gold, 0);
assert.equal(idle.crewMult(s).toFixed(2), '2.45');
const beforeStar = idle.offlineIncome(s, 28800).coins;
s.gems = 900;
assert.ok(meta.hireHelper('star', 'gems'));
assert.equal(idle.crewMult(s).toFixed(2), '2.80');
actual.starDelta8h = idle.offlineIncome(s, 28800).coins - beforeStar;
assert.equal(s.gems, 0);
G.update(0.01);
assert.ok(STAFF.every(d => s.cards[d.id]));
pass('gold route including shop 4, staff cards, star at 900, additive crew multiplier');

const secrets = CUSTOMERS.filter(c => c.secret);
const [moon, purr, gourmet] = secrets;
const q = reset();
q.stats.visits = 9;
assert.ok(!moon.cond(q, { night: true }));
q.stats.visits++;
assert.ok(!moon.cond(q, { night: false }) && moon.cond(q, { night: true }));
q.cat.level = 2; q.cat.mood = 84;
assert.ok(!purr.cond(q)); q.cat.mood++;
assert.ok(purr.cond(q)); q.cat.level--;
assert.ok(!purr.cond(q));
q.breads.croissant.unlocked = true;
assert.ok(!gourmet.cond(q)); q.breads.melon_pan.unlocked = true;
assert.ok(gourmet.cond(q));

// Fast-forward only the browsing animation. Registration & rewards run through guestLeaves.
function leave(id) {
  G.world.customers.length = 0;
  const actor = G.spawnCustomer(id);
  actor.state = 'browse'; actor.t = 0;
  G.update(0.01);
  assert.equal(actor.state, 'wait');
}
const guest = reset();
state.saveState();
const stale = state.exportSave();
for (const d of CUSTOMERS) {
  const gems = guest.gems;
  leave(d.id);
  assert.equal(guest.gems - gems, d.secret ? 10 : 2);
}
assert.deepEqual([guest.gems, guest.gold], [40, 150]);
state.saveState();
state.loadState();
for (const d of CUSTOMERS) leave(d.id);
assert.deepEqual([state.S.gems, state.S.gold], [40, 300]);
assert.ok(guests.every(id => state.S.dex[id] === 2));
state.importSave(stale);
leave('moon');
actual.staleReissued = state.S.gems;
assert.equal(actual.staleReissued, 10); // stale balance was also restored
const offline = reset();
offline.lastSeen -= 28800000;
assert.equal(G.applyOffline().visits, 720);
assert.deepEqual([offline.dex, offline.gems], [{}, 0]);
pass('natural secret gates, first 40 gems, repeats +150G only, stale import, no offline dex');

const invited = reset();
invited.goal.i = data.FLYER_GOAL;
invited.iap.removeAds = true;
for (let i = 0; i < 3; i++) {
  assert.ok(await meta.adReward('guest'));
  const who = G.inviteSecret();
  assert.ok(!invited.dex[who.id] && !who.cond(invited, { night: false }));
  leave(who.id);
}
assert.equal(await meta.adReward('guest'), false);
assert.deepEqual([invited.gems, invited.gold], [30, 150]);
assert.equal(SECRET_CHANCE, 0.1);
// Exact inclusion-exclusion with all three always eligible, no overlap in the shop.
function percentile(p) {
  const miss = (n, k) => (1 - k * SECRET_CHANCE / 3) ** n;
  for (let n = 1; n <= 1000; n++) if (1 - 3 * miss(n, 1) + 3 * miss(n, 2) - miss(n, 3) >= p) return n;
  throw Error('unreachable percentile');
}
actual.naturalVisits = [0.5, 0.9, 0.95].map(percentile);
assert.deepEqual(actual.naturalVisits, [47, 100, 121]);
// Bound the value of 3 daily invitations after the dex is complete.
// 90 confirmed visits, no ordinary guests or duplicate currency assumed.
const repeated = reset();
for (let n = 0; n < 90; n++) leave(secrets[n % 3].id);
assert.deepEqual([repeated.gold, repeated.gems], [4500, 30]);
actual.repeat90 = { gold: repeated.gold, gems: repeated.gems, duplicateVisits: 87 };
pass('three distinct invitation settlements and natural visit distribution');

// Keep the server clock out of this negative control. Observe the device-day reset.
const native = reset();
window.Capacitor = { isNativePlatform: () => true };
assert.ok(await meta.adReward('gems'));
delete window.Capacitor;
actual.unverifiedNative = native.gems;
assert.equal(native.gems, 10);
const ad = reset();
ad.iap.removeAds = true;
for (let i = 0; i < 3; i++) assert.ok(await meta.adReward('gems'));
assert.equal(await meta.adReward('gems'), false);
shift(1); assert.ok(await meta.adReward('gems'));
shift(-1); assert.ok(await meta.adReward('gems'));
actual.dayReplay = ad.gems;
assert.equal(ad.daily.ads.gems, 1);
assert.equal(ad.gems, 50);
assert.ok(await meta.adReward('gems'));
await Promise.all([meta.adReward('gems'), meta.adReward('gems')]);
actual.concurrentCount = ad.daily.ads.gems;
assert.equal(actual.concurrentCount, 4);
const base = { gold: 0, earned: 0, gems: 0, paid: 0, sold: 0, shopLv: 3, catLv: 1 };
const flags = gems => detect(base, { ...base, gems }, 1).map(h => h.rule);
assert.deepEqual(flags(ad.gems), []);
assert.deepEqual(flags(401), ['gems_free']);
pass('negative controls: local day replay, concurrent 4/3, detector blind spot');

// Reference transaction tests. No network calls or actual purchases.
const uid = 'demo';
const hire = { kind: 'hire', id: 'latte', currency: 'gold', clientPrice: 1 };
// Compare both payment paths with each catalog price in the proposed policy.
for (const d of [...STAFF, ...data.HELPERS]) {
  for (const currency of ['gold', 'gems']) {
    const price = currency === 'gold' ? (d.cost ?? d.gold) : d.gems;
    const wallet = { ...account(uid), shop: d.needShop ?? 1, [currency]: price || 10000 };
    const request = { kind: 'hire', id: d.id, currency };
    const accepted = apply(wallet, uid, 0, request);
    if (!price) { assert.equal(accepted, wallet); continue; }
    assert.equal(accepted[currency], 0);
    assert.deepEqual(accepted.owned, [d.id]);
    if (d.needShop) {
      const early = { ...wallet, shop: d.needShop - 1 };
      assert.equal(apply(early, uid, 0, request), early);
    }
  }
}
const start = { ...account(uid), shop: 2, gold: 1500, gems: 500 };
const hired = apply(start, uid, 0, hire);
assert.deepEqual([hired.gold, hired.gems, hired.owned], [0, 500, ['latte']]);
for (const rev of [0, 1]) assert.equal(apply(hired, uid, rev, { ...hire, currency: 'gems' }), hired);
assert.equal(apply(start, 'other', 0, hire), start);
assert.equal(apply(start, uid, 0, { ...hire, id: 'star', currency: 'gems' }), start);
assert.equal(apply(start, uid, 0, { ...hire, currency: 'free' }), start);
const claim = id => ({ kind: 'claim', id });
for (let mask = 0; mask < 256; mask++) {
  const collect = list => list.filter((_, i) => mask & (1 << i));
  const candidate = { ...account(uid), owned: collect(crew), seen: collect(guests) };
  for (const id of ['team', 'family', 'album']) {
    const next = apply(candidate, uid, 0, claim(id));
    assert.equal(next.badges.includes(id), id === 'team' ? (mask & 127) === 127 : mask === 255);
    assert.equal(apply(next, uid, next.rev, claim(id)), next);
    assert.equal(next.gold + next.gems, 0);
  }
}
let row = hired;
for (const id of guests) {
  const req = { kind: 'discover', id };
  const evidence = { uid, kind: 'discover', guest: id };
  assert.equal(apply(row, uid, row.rev, req), row);
  row = apply(row, uid, row.rev, req, evidence);
  assert.equal(apply(row, uid, row.rev, req, evidence), row);
}
assert.equal(row.gems, 540);
row = apply(row, uid, row.rev, claim('album'));
assert.deepEqual(row.badges, ['album']);
const duplicate = { kind: 'duplicate', id: 'latte' };
const gift = n => ({ uid, kind: 'duplicate', cat: 'latte', slot: 'gift-' + n });
for (const invalid of [null, gift(4), { ...gift(1), uid: 'other' }, { ...gift(1), cat: 'mint' }]) {
  assert.equal(apply(row, uid, row.rev, duplicate, invalid), row);
}
for (const n of [2, 1, 3]) {
  const prior = row.rev;
  row = apply(row, uid, prior, duplicate, gift(n));
  assert.equal(apply(row, uid, prior, duplicate, gift(n)), row);
  row = JSON.parse(JSON.stringify(row));
  assert.equal(apply(row, uid, row.rev, { ...duplicate, season: 2 }, gift(n)), row);
}
assert.equal(apply(row, uid, row.rev, claim('album')), row);
assert.deepEqual([row.stamps.length, row.badges, row.gold, row.gems, row.owned],
  [3, ['album', 'paw-frame'], 0, 540, ['latte']]);
const collision = { ...account(uid), owned: [...crew.slice(0, -1), 'milk', 'grey'], seen: [...guests.slice(0, -1), 'unknown'] };
assert.equal(apply(collision, uid, 0, claim('family')), collision);
assert.equal(apply(collision, uid, 0, claim('album')), collision);
pass('proposal: 768 completion checks, verified first visits, stamps, stale writes, season replay');

const midnight = Date.parse('2026-12-15T00:00:00+09:00');
const day = Math.floor((midnight + 9 * 3600000) / 86400000);
const receipt = { uid, kind: 'gems', day: day - 1, slot: 0 };
let paid = account(uid);
for (const slot of [1, 2, 0, 1, 3, -1]) paid = creditAd(paid, midnight - 1, { ...receipt, slot });
assert.equal(paid.gems, 30);
assert.equal(creditAd(paid, midnight, receipt), paid);
paid = creditAd(paid, midnight, { ...receipt, day });
assert.equal(paid.gems, 40);
assert.equal(creditAd(paid, midnight - 1, receipt), paid);
assert.equal(creditAd(paid, midnight, { ...receipt, day, uid: 'other', slot: 1 }), paid);
assert.equal(creditAd(paid, midnight, null), paid);
pass('proposal: KST midnight, receipt replay, account mismatch, rollback');

const plans = {
  liveOnly: { hours: 0 }, short: { hours: 1 }, normal: {}, long: { hours: 24 },
  decor: { decorate: true }, light: { ads: 'light' }, full: { ads: 'full' }, noEvents: { events: false },
  gemFirst: { helperGems: true }, dex: { dexDay: 10 }, bonus: { dexDay: 10, completion: 40 },
};
const results = {};
for (const [name, plan] of Object.entries(plans)) {
  const { timeline, ledger } = run({ ...plan, days: 90 });
  for (const r of ledger) {
    assert.equal(r.gold + r.goldSpent, r.auto + r.adGold);
    assert.equal(r.gems + r.gemsSpent, r.free + r.adGems);
    assert.ok(r.gold >= 0 && r.gems >= 0);
  }
  results[name] = { plan, timeline, d30: ledger[29], d60: ledger[59], d90: ledger[89] };
}
const { normal, short, long, full, light, gemFirst, dex, bonus, noEvents } = results;
assert.deepEqual(long.timeline, normal.timeline);
assert.deepEqual(long.d90, normal.d90);
assert.deepEqual([short.timeline.mint, normal.timeline.mint, full.timeline.mint], [36, 8, 5]);
assert.deepEqual([normal, light, full, gemFirst, dex, bonus].map(r => r.timeline.star), [35, 35, 17, 76, 34, 33]);
assert.equal(noEvents.timeline.star, undefined);
assert.equal(normal.d30.goldSpent, 68150);
assert.equal(results.decor.d30.goldSpent, 69150);
assert.equal(gemFirst.d90.gemsSpent, 1970);
assert.equal(normal.d30.free, 780);
assert.ok(light.d30.adGold < light.d30.auto * 0.06);
assert.equal(full.d30.adGems, 870);
const costs = curve();
assert.deepEqual(costs.map(r => r.delta), [574, 717, 861, 645, 861, 1317, 1898]);
pass('11 scenarios × 90 days, two-currency conservation, 8h cap, no-ad path');
const report = JSON.stringify({ revision, actual, costs, results }, null, 2) + '\n';
const path = new URL('./results.json', import.meta.url);
if (process.argv.includes('--write')) writeFileSync(path, report);
else assert.equal(readFileSync(path, 'utf8'), report, 'results.json differs, review the changed inputs');
console.log('OBSERVED', actual);
console.table(Object.entries(results).map(([name, r]) => ({
  name, mint: r.timeline.mint ?? '-', star: r.timeline.star ?? '-',
  auto30: r.d30.auto, adGold30: r.d30.adGold, gems30: r.d30.free + r.d30.adGems, balance60: r.d60.gems,
})));
