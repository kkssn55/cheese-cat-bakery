import assert from 'node:assert/strict';
import { probe, reset, at, state, idle, town, dayState, CUSTOMERS, GOALS, G, M, D, rush, oven, emit } from './snapshot.mjs';

// Probe only the sixth goal. Existing saves, reward handling and the rush path stay intact.
export function claim(choice) {
  const s = state.S;
  const original = GOALS[5];
  if (!choice || s.goal.i !== 5 || original.now(s) >= original.goal) return M.claimGoal();
  try {
    GOALS[5] = { ...original, now: s => Number(GOALS[7].now(s) >= 2), reward: { gold: original.reward.gold } };
    return M.claimGoal();
  } finally {
    GOALS[5] = original;
  }
}

function finishRush(s) {
  const p = rush.RUSH_TYPICAL;
  const gold = oven.rushCoins(p);
  s.mini.best.rush = p;
  s.mini.plays++;
  s.stats.rush++;
  emit('progress', 'rush', 1);
  emit('progress', 'mini', 1);
  M.addPassXp(20);
  M.grant({ gold, gems: rush.rushGems(p) }, 'rush');
  return gold;
}

// Fixed spending order. The physical door opens the expansion panel even before HUD unlock.
const buy = [
  ['rug', () => G.buyDecor('rug1', M.spendGems)],
  ['croissant', () => G.unlockBread('croissant')],
  ['frame', () => G.buyDecor('frame1', M.spendGems)],
  ['milk', () => G.hireStaff('milk')],
  ['melon', () => G.unlockBread('melon_pan')],
  ['calico', () => G.hireStaff('calico')],
  ['tower', () => G.buyTower()],
  ['shop2', () => M.expandShop()],
  ['choco', () => G.hireStaff('choco')],
  ['menu', () => G.buyDecor('menu1', M.spendGems)],
  ['cushion', () => G.buyDecor('cushion1', M.spendGems)],
  ['plant2', () => G.buyDecor('plant2', M.spendGems)],
  ['baguette', () => G.unlockBread('baguette')],
  ['shop3', () => M.expandShop()],
];

export function run(route, seed, online = 3600) {
  const s = reset(seed);
  const rows = [], first = {}, eligible = {}, seen = {};
  let spent = 0, ticks = 0, gifts = 0, goals = 0, bonus = 0, offline = 0;
  let pos = 0, end = 0, firstGift = 0, purchases = 0;
  function act(t) {
    if (t < end) return;
    if (t === end) bonus = finishRush(s);
    if (t % 30 === 0) G.petCat();
    if (G.world.dust.length && (s.goal.i === 2 || t % 60 === 0)) G.cleanDust(G.world.dust[0]);
    const before = s.gold;
    if (s.goal.i === 1 && G.buyDecor('plant1', M.spendGems)) first.plant = t;
    if (s.goal.i === 4 && s.stations.counter === 1) G.upgradeStation('counter');
    if (s.goal.i === 5 && route === 'rush' && !end) {
      assert.ok(M.useEnergy(D.MINI_COST));
      end = t + rush.RUSH_SEC;
      return;
    }
    if (s.goal.i >= 5 && pos < buy.length && buy[pos][1]()) first[buy[pos++][0]] = t;
    if (before > s.gold) purchases++;
    spent += before - s.gold;
    if (s.goal.i < GOALS.length) goals += claim(route === 'decor')?.gold ?? 0;
    if (s.goal.i >= 6) first.plaza ??= t;
    if (s.goal.i >= 8) first.lot ??= t;
  }
  function observe(t) {
    const env = { night: dayState().isNight };
    for (const c of CUSTOMERS) {
      if (!c.cond || c.cond(s, env)) eligible[c.id] ??= t;
      if (s.dex[c.id]) seen[c.id] ??= t;
    }
  }
  function record(t) {
    const stages = town.townStages(s);
    const open = Object.values(stages).filter(n => n >= 0).length;
    assert.equal(s.stats.earned, ticks + gifts + goals + bonus + offline);
    assert.equal(s.gold, s.stats.earned - spent);
    rows.push({ repeat: probe ? 3 : 15, route, seed, online, t, ticks, firstGift, repeatGift: gifts - firstGift,
      goals, bonus, offline, spent, purchases, gold: s.gold,
      rate: +idle.coinsPerTick(s).toFixed(4), cleared: s.goal.i, shop: s.shopLv, open,
      visits: s.stats.visits, eligible: Object.keys(eligible).length, dex: Object.keys(seen).length,
      ...stages });
  }
  const counts = {};
  observe(0);
  for (let frame = 1; frame <= 16 * online; frame++) {
    const t = frame / 16;
    at(t);
    const before = s.gold;
    const pay = s.idle.t + 1 / 16 >= idle.TICK_SEC ? Math.floor(s.idle.acc + idle.coinsPerTick(s)) : 0;
    const visits = s.stats.visits;
    G.update(1 / 16);
    ticks += pay;
    const gift = s.gold - before - pay;
    if (gift) {
      assert.equal(s.stats.visits, visits + 1);
      const c = CUSTOMERS.find(c => c.pay && s.dex[c.id] > (counts[c.id] || 0));
      assert.ok(c);
      counts[c.id] = s.dex[c.id];
      if (counts[c.id] === 1) firstGift += gift;
      const factor = probe && counts[c.id] > 1 ? 3 : 15;
      assert.equal(gift, Math.max(10, Math.round(idle.coinsPerTick(s) * factor * c.pay)));
      gifts += gift;
    }
    if (frame % 16) continue;
    M.tickMeta();
    act(t);
    observe(t);
    if (t === 600 || t === online) record(t);
  }
  state.saveState();
  at(86400);
  const off = G.applyOffline();
  assert.equal(off.sec, idle.OFFLINE_MAX_SEC);
  offline = off.gold;
  M.grant({ gold: offline }, 'offline');
  observe(86400);
  record(86400);
  assert.equal(rows.at(-1).visits - rows.at(-2).visits, 720);
  assert.equal(rows.at(-1).dex, rows.at(-2).dex);
  assert.equal(G.applyOffline().gold, 0);
  return { rows, first, eligible, seen };
}
