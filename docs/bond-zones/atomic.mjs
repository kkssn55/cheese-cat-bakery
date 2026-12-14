// Specification test only. No Firebase SDK, credentials, client save or live endpoint.
import assert from 'node:assert/strict';
import { zones, reserve } from './plan.mjs';

// One UID. Trusted day index and elapsed seconds supplied by the test server.
// A version conflict restarts the read, like an optimistic transaction.
function ledger(seed = {}) {
  let row = { rev: 0, day: 7, gold: 110000, gems: 0, xp: 0, ready: true, spaces: 0, built: -1,
    hearts: 1, pets: 9, claimed: false, love: 0, mood: 68, settled: 0, ...seed };
  async function submit(req, day = 7, now = 600) {
    const s = { ...row };
    if (day < s.day || now < s.settled) return 'clock';
    if (day !== req.day || req.rev !== s.rev) return 'stale';
    if (day > s.day) Object.assign(s, { day, pets: 0, claimed: false });
    switch (req.type) {
      case 'pet':
        if (s.hearts < 1) return 'empty';
        s.hearts--;
        s.pets++;
        s.mood = Math.min(100, s.mood + 2);
        s.love += s.mood >= 70 ? 6 : 4;
        break;
      case 'mission':
        if (s.pets < 10 || s.claimed) return 'ineligible';
        s.claimed = true;
        s.gems += 5;
        s.xp += 30;
        break;
      case 'build': {
        const next = zones[s.spaces];
        if (!s.ready || !next || next[0] !== req.id || day < next[1] || day === s.built) return 'locked';
        if (s.gold < next[2] + reserve) return 'funds';
        s.gold -= next[2];
        s.built = day;
        s.spaces++;
        break;
      }
      case 'tower': { // isolated fixture with a tower, neutral mood and eligible income
        const sec = Math.min(now - s.settled, 28800);
        if (sec < 60) return 'early';
        s.love += Math.min(60, Math.floor(sec / 600) * 2);
        s.settled = now;
        break;
      }
      default: return 'invalid';
    }
    await Promise.resolve(); // force all contenders to read the same pre-image
    if (row.rev !== s.rev) return submit(req, day, now);
    row = { ...s, rev: s.rev + 1 };
    return 'committed';
  }
  return { submit, read: () => ({ ...row }) };
}

export async function atomic() {
  const db = ledger();
  async function race(type, rev, fields = {}) {
    const req = { type, day: 7, rev, ...fields };
    const results = await Promise.all(Array.from({ length: 16 }, () => db.submit(req)));
    assert.equal(results.filter(x => x === 'committed').length, 1);
    assert.equal(results.filter(x => x === 'stale').length, 15);
  }
  await race('pet', 0);
  assert.equal(await db.submit({ type: 'pet', rev: 1, day: 7 }), 'empty');
  await race('mission', 1);
  assert.equal(await db.submit({ type: 'mission', rev: 2, day: 7 }), 'ineligible');
  await race('build', 2, { id: 'lot', price: 0 });
  await race('tower', 3, { clientSeconds: 86400 });
  const { hearts, pets, love, gems, xp, spaces, gold, settled } = db.read();
  assert.deepEqual([hearts, pets, love, gems, xp, spaces, gold, settled], [0,10,8,5,30,1,50000,600]);
  const snapshot = db.read();
  const req = { rev: 4, day: 7, type: 'tower' };
  assert.equal(await db.submit(req), 'early');
  assert.equal(await db.submit(req, 7, 599), 'clock');
  assert.equal(await db.submit(req, 6), 'clock');
  assert.equal(await db.submit({ ...req, day: 8 }), 'stale');
  assert.equal(await db.submit({ ...req, day: 8, type: 'mission' }, 8), 'ineligible');
  assert.equal(await db.submit({ ...req, day: 8, type: 'build', id: 'lot' }, 8), 'locked');
  assert.deepEqual(db.read(), snapshot);

  for (const [i, [id, day, price]] of zones.entries()) {
    const order = { id, day, type: 'build', rev: 0 };
    const base = { day, spaces: i, gold: price + reserve };
    const check = (overrides, when = day) => ledger({ ...base, ...overrides })
      .submit({ ...order, day: when }, when);
    assert.equal(await check({}), 'committed');
    assert.equal(await check({ gold: base.gold - 1 }), 'funds');
    assert.equal(await check({ ready: false }), 'locked');
    assert.equal(await check({ day: day - 1 }, day - 1), 'locked');
    assert.equal(await check({ built: day }), 'locked');
    if (i) assert.equal(await check({ spaces: i - 1 }), 'locked');
  }
}
