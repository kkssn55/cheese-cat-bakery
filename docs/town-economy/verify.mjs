import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { revision, reset, at, state, idle, G, M, D, town, oven, rush, UNLOCK_AT,
  CUSTOMERS, GUEST_SHEETS, ready, SECRET_CHANCE } from './snapshot.mjs';
import { claim } from './simulate.mjs';

const tables = {};
function csv(name, rows) {
  const keys = Object.keys(rows[0]);
  const encode = v => /[",\n]/.test(v) ? '"' + String(v).replaceAll('"', '""') + '"' : v;
  const body = [keys, ...rows.map(row => keys.map(k => row[k] ?? ''))];
  tables[name] = body.map(r => r.map(encode).join(',')).join('\n') + '\n';
}

const zones = town.TOWN_ZONE_IDS.map(id => {
  const key = town.ZONE_UNLOCK[id];
  const gate = key ? UNLOCK_AT[key] : 0;
  const { metric, stages } = town.ZONE_STAGES[id];
  for (const i of [0, Math.max(0, gate - 1), gate, 8]) {
    for (const gold of [0, 112200]) {
      const s = { ...state.defaultState(), goal: { i }, gold };
      assert.equal(town.zoneOpen(s, id), i >= gate);
      assert.equal(town.zoneStage(s, id), i >= gate ? 0 : -1);
      assert.equal(s.gold, gold);
    }
  }
  return { id, key, gate, metric, thresholds: stages.map(v => v.need).join('|') };
});
assert.deepEqual(zones.map(z => z.gate), [0, 0, 8, 6, 5, 0, 8, 8, 8]);
csv('zones', zones);

const s = reset();
let cumulative = 0;
csv('shop', D.SHOP_LEVELS.map(({ lv, name, cost, stationCap }) => {
  if (lv > 1) {
    s.gold = cost - 1;
    assert.equal(M.expandShop(), false);
    s.gold++;
    assert.ok(M.expandShop());
    assert.equal(s.gold, 0);
    assert.equal(town.zoneOpen(s, 'lot'), false);
  }
  assert.equal(s.shopLv, lv);
  cumulative += cost;
  const tick = idle.coinsPerTick(s);
  assert.equal(tick, 1 + (lv - 1) / 2);
  return { lv, name, cost, cumulative, stationCap, tick, perHour: idle.coinsPerSec(s) * 3600,
    offline8h: idle.offlineIncome(s, 28800).coins, rush120: oven.rushCoins(120) };
}));
assert.equal(cumulative, 112200);
assert.deepEqual([idle.TICK_SEC, idle.CLEAN_FULL, D.MINI_COST, rush.RUSH_SEC,
  rush.RUSH_ORDER_PTS, rush.RUSH_STAGE_ORDERS, rush.RUSH_TYPICAL, rush.RUSH_MAX],
  [8, 90, 5, 60, 2, 2, 120, 500]);
reset();
csv('rush', [0, 119, 120, 220, 500].map(points => {
  at(-3 * 3600);
  const brunch = oven.rushCoins(points);
  at(0);
  assert.equal(brunch, Math.round(points * 1.3));
  assert.equal(oven.rushCoins(points), points);
  assert.equal(rush.rushGems(points), points >= 220 ? 3 : points >= 120 ? 1 : 0);
  return { points, natural: oven.rushCoins(points), brunch, jelly: rush.rushGems(points) };
}));

assert.deepEqual([CUSTOMERS.length, SECRET_CHANCE, GUEST_SHEETS.length, ready], [8, 0.1, 49, []]);
csv('guests', [...CUSTOMERS, ...GUEST_SHEETS].map(c => ({
  id: c.id, name: c.name, sheet: c.sheet, status: c.replaces ? 'replacement' : c.sheet ? 'pending' : 'active',
  condition: c.cond ? String(c.cond) : c.replaces || 'initial', pay: c.pay, hint: c.hint
})));
const park = reset();
const platypus = GUEST_SHEETS.find(c => c.sheet === 94);
park.mini.plays = 15;
assert.equal(platypus.cond(park), false);
park.goal.i = 8;
for (const n of [14, 15]) {
  park.mini.plays = n;
  assert.equal(platypus.cond(park), n === 15);
}

// Bakery, lot, park and homes. Add shops at stage two and then its final stage.
const pudu = GUEST_SHEETS.find(c => c.sheet === 99);
const binturong = GUEST_SHEETS.find(c => c.sheet === 103);
park.shopLv = 5;
park.stats.pets = 150;
for (const n of [599, 600, 1499, 1500]) {
  park.stats.visits = n;
  assert.equal(pudu.cond(park), n >= 600);
  assert.equal(binturong.cond(park), n >= 1500);
}

// A pre-owned second item cannot double the reward or manufacture a play.
for (const played of [0, 1]) {
  const p = reset();
  p.goal.i = 5;
  p.decor.plant1 = true;
  assert.equal(claim(true), null);
  p.decor.rug1 = true;
  assert.equal(claim(false), null);
  p.stats.rush = p.mini.plays = played;
  p.energy -= played * D.MINI_COST;
  assert.ok(claim(true));
  assert.equal(claim(true), null);
  assert.deepEqual([p.goal.i, p.gold, p.energy, p.stats.rush, p.mini.plays, p.pass.xp],
    [6, 60, 30, played, played, 0]);
}
const runs = [[], ['--repeat-probe']].flatMap(args =>
  JSON.parse(execFileSync(process.execPath, [join(import.meta.dirname, 'sample.mjs'), ...args])));
const rows = runs.flatMap(r => r.rows);
assert.equal(rows.length, 360);
csv('ledger', rows);
const milestones = ['plant', 'plaza', 'lot', 'shop2', 'shop3'];
csv('timing', runs.map(({ rows: [{ route, repeat, seed }], first, eligible, seen }) => ({
  route, repeat, seed, ...Object.fromEntries(milestones.map(k => [k, first[k]])),
  ...Object.fromEntries(CUSTOMERS.flatMap(({ id }) => [[id + '_eligible', eligible[id]], [id + '_dex', seen[id]]]))
})));
const median = values => values.sort((a, b) => a - b)[7];
for (const repeat of [15, 3]) {
  for (const route of ['skip', 'rush', 'decor']) {
    const group = runs.filter(r => r.rows[0].repeat === repeat && r.rows[0].route === route);
    assert.equal(group.length, 15);
    for (const { rows, first, seen, eligible } of group) {
      const [early, hour, longReturn, shortReturn] = rows;
      for (const back of [longReturn, shortReturn]) {
        assert.ok(back.gold >= D.SHOP_LEVELS[back.shop].cost);
        assert.equal(back.shops, 2);
      }
      assert.equal(hour.eligible, 8);
      assert.equal(hour.dex, seen.moon ? 8 : 7);
      assert.equal(first.plant, 80);
      assert.equal(early.bonus, route === 'rush' ? 141 : 0);
      for (const row of rows) {
        assert.equal(row.open, route === 'skip' ? 4 : 9);
        assert.equal(row.park, route === 'skip' ? -1 : Number(route === 'rush'));
        assert.ok(row.dex <= row.eligible && row.eligible <= 8);
      }
      for (const id of Object.keys(seen)) assert.ok(eligible[id] <= seen[id]);
      if (repeat === 15) assert.ok(hour.repeatGift > hour.ticks);
      else assert.ok(hour.repeatGift < hour.ticks);
      if (route === 'skip') {
        assert.equal(hour.cleared, 5);
        assert.equal(hour.shop, repeat === 15 ? 2 : 1);
      } else {
        assert.ok(first.lot <= 600 && first.shop2 <= 3600);
        assert.ok(hour.purchases >= 10);
      }
    }
    const mid = key => median(group.map(r => r.rows[1][key]));
    const shop2 = median(group.map(r => r.first.shop2 ?? Infinity));
    console.log({ repeat, route, ticks: mid('ticks'), repeatGift: mid('repeatGift'),
      shop2: Number.isFinite(shop2) ? shop2 : '>3600', hourGold: mid('gold') });
  }
}
for (const [name, text] of Object.entries(tables)) {
  const path = join(import.meta.dirname, name + '.csv');
  if (process.argv.includes('--write')) writeFileSync(path, text);
  else assert.equal(readFileSync(path, 'utf8'), text, name + ' differs');
}
console.log('PASS', revision, runs.length * 2, 'sessions,', rows.length, 'checkpoints,', Object.keys(tables).length, 'CSVs');
