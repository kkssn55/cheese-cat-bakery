// Contract tests for one authenticated UID. All persisted facts below are assumed
// server-owned. Not an emulator and not a claim that the device proves gameplay.
import assert from 'node:assert/strict';
import { quote } from './policy.mjs';

function ledger() {
  // Pre-issued ticket: energy 5 already debited, trusted session snapshot.
  const ticket = { id: 't', start: 1000, slot: 0, game: 'rush', tick: 1, brunch: true, auto: 5000 };
  let row = { revision: 0, ticket, season: '2029-01', day: 30, gold: 0, gems: 0,
    xp: 90, todayXp: 30, claimed: 0, goal: 5, moved: true, energy: 25, adId: 'a', adUsed: false };
  async function submit(req, now = 1060) {
    const s = { ...row };
    if (req.day !== s.day || req.season !== s.season) return 'stale';
    switch (req.kind) {
      case 'finish': {
        const t = s.ticket;
        if (!t || t.id !== req.id) return 'duplicate';
        if (now - t.start < 60 || now - t.start > 180) return 'window';
        if (req.game !== t.game || !Number.isInteger(req.points) || req.points < 1 || req.points > 500)
          return 'score';
        const q = quote(t.game, req.points, t.tick, t.brunch, t.auto, t.slot);
        const xp = Math.min(40 - s.todayXp, q.xp);
        s.gold += q.gold;
        s.gems += q.gems;
        s.todayXp += xp;
        s.xp += xp;
        s.ticket = null;
        s.rush = true;
        break;
      }
      case 'goal6':
        if (s.goal !== 5) return 'duplicate';
        if (!(req.path === 'move' && s.moved || req.path === 'rush' && s.rush)) return 'ineligible';
        s.goal++;
        s.gold += 60;
        if (req.path === 'rush') s.energy += 5;
        break;
      case 'pass1':
        if (s.xp < 100) return 'ineligible';
        if (s.claimed & 1) return 'duplicate';
        s.claimed |= 1;
        s.gold += 500;
        break;
      case 'returnAd':
        if (s.adUsed) return 'duplicate';
        // Trusted receipt fixture after signature, UID, placement and amount checks.
        if (req.receipt !== s.adId) return 'unverified';
        s.adUsed = true;
        s.gold += Math.floor(2000 * 0.05);
        break;
      default: return 'invalid';
    }
    await Promise.resolve(); // competing submissions read the same version
    if (s.revision !== row.revision) return submit(req, now);
    row = { ...s, revision: s.revision + 1 };
    return 'ok';
  }
  return { submit, read: () => structuredClone(row) };
}

export async function server() {
  const db = ledger();
  const common = { day: 30, season: '2029-01' };
  const req = { ...common, kind: 'finish', game: 'rush', points: 120, id: 't', gold: 9999999 };
  const initial = db.read();
  for (const time of [999,1059,1181]) assert.equal(await db.submit(req,time), 'window');
  for (const points of [0,-1,1.5,501,NaN,Infinity]) assert.equal(await db.submit({ ...req, points }), 'score');
  assert.equal(await db.submit({ ...req, game: 'match' }), 'score');
  assert.equal(await db.submit({ ...req, day: 29 }), 'stale');
  assert.equal(await db.submit({ ...req, season: '2029-02' }), 'stale');
  assert.equal(await db.submit({ ...common, kind: 'pass1' }), 'ineligible');
  assert.equal(await db.submit({ ...common, kind: 'returnAd' }), 'unverified');
  assert.equal(await db.submit({ ...common, kind: 'goal6', path: 'rush' }), 'ineligible');
  assert.deepEqual(db.read(), initial);
  for (const kind of ['finish','goal6','pass1','returnAd']) {
    const results = await Promise.all(Array.from({ length: 16 }, (_, i) => db.submit({
      ...req, kind, path: i % 2 ? 'move' : 'rush', source: i % 2 ? 'manual' : 'close', receipt: 'a' })));
    assert.equal(results.filter(x => x === 'ok').length, 1);
    assert.equal(results.filter(x => x === 'duplicate').length, 15);
  }
  const { gold, gems, todayXp, xp, energy, revision } = db.read();
  assert.deepEqual([gold,gems,todayXp,xp,energy,revision], [156+60+500+100,1,40,100,30,4]);
  const alt = ledger();
  assert.equal(await alt.submit({ ...common, kind: 'goal6', path: 'move' }), 'ok');
  assert.equal(alt.read().energy, 25);
  assert.equal(await alt.submit(req,1180), 'ok');
  assert.equal(await alt.submit({ ...common, kind: 'goal6', path: 'rush' }), 'duplicate');
  console.log('PASS 4 races: 64 requests, 4 commits, 60 duplicates');
}

// Plausibility only. A client-reported count is not proof of skill.
const timingScores = Array.from({ length: 5 }).reduce(scores =>
  new Set([...scores].flatMap(s => [0,4,12,20].map(p => p + s))), new Set([0]));

function inspect(id, raw, denominator, recent = []) {
  if (!Number.isInteger(raw) || raw < 0) return 'reject';
  if (id === 'catch') return Number.isInteger(denominator) && denominator > 0 && raw <= denominator
    ? raw / denominator : 'reject';
  if (id === 'timing') return timingScores.has(raw) ? raw / 100 : 'reject';
  if (id === 'match') return raw >= 10 && raw <= 100 ? raw / 100 : 'reject';
  if (id !== 'rush' || raw > 500) return 'reject';
  if ([...recent.slice(-5), raw].filter(x => x >= 320).length >= 3) return 'review';
  return 'ok';
}

export function signals() {
  assert.equal(inspect('catch',17,20),0.85);
  assert.equal(inspect('catch',21,20),'reject');
  assert.equal(inspect('catch',0,0),'reject');
  assert.equal(inspect('timing',84),0.84);
  assert.equal(inspect('timing',85),'reject');
  assert.equal(inspect('match',10),0.1);
  assert.equal(inspect('match',9),'reject');
  assert.equal(inspect('rush',320,null,[320,120,200,500,119]),'review');
  assert.equal(inspect('rush',500,null,[320,120,200,120,119]),'ok');
  assert.equal(inspect('rush',501),'reject');
  assert.equal(inspect('other',100),'reject');
  console.log('PASS 11 plausibility and review fixtures');
}
