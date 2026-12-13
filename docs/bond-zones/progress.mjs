import assert from 'node:assert/strict';
import { reset, visitor, at, G, M, D, state, town, TREATS } from './source.mjs';
import { basket, zones, reserve } from './plan.mjs';

function buy(s, [id, price, kind]) {
  if (s.gold < price) return false;
  const before = s.gold;
  const bought = {
    decor: () => G.buyDecor(id, M.spendGems),
    menu: () => G.unlockBread(id),
    station: () => G.upgradeStation('counter'),
    crew: () => D.HELPER_BY_ID[id] ? M.hireHelper(id, 'gold') : G.hireStaff(id),
    neutral: () => G.buyTower(),
    shop: () => M.expandShop(),
  }[kind]();
  assert.ok(bought, id);
  assert.equal(before - s.gold, price, id);
  return true;
}

export function run({ hours = 8, pets = 10, route = 'move', build = true, snack = false, skip = 0 } = {}) {
  const s = reset();
  const levels = [0], opened = [], rows = [];
  let core = 0, coreDay = null, spent = 0, extra = 0, food = 0;
  let ticks = 0, offline = 0, grants = 0;
  function purchase() {
    if (!buy(s, basket[core])) return false;
    spent += basket[core++][1];
    return true;
  }
  function tutorial() {
    const i = s.goal.i;
    if (i >= 8) return;
    if (i === 2 && !s.stats.cleans) assert.ok(G.cleanDust(G.world.dust[0]));
    if ((i === 1 && core === 0) || (i === 4 && core === 1) ||
        (i === 6 && core === 2) || (i === 7 && core < 5)) purchase();
    const before = s.gold;
    if (i === 5 && route === 'move') {
      // #42 counterfactual: assume a confirmed move after buying the plant.
      assert.ok(s.decor.plant1);
      s.goal.i++;
      s.goal.base = s.stats.visits;
      M.grant({ gold: 60 }, 'model:move');
    } else {
      M.claimGoal();
    }
    grants += s.gold - before;
  }

  for (let day = 0; day <= 30; day++) {
    if (skip && day && day % skip === 0) continue;
    at(day * 86400);
    M.tickMeta();
    // Controlled credit window. No extra sessions or earnings for skipped days.
    s.lastSeen = Date.now() - (day ? hours * 3600000 : 0);
    const off = G.applyOffline();
    offline += off.gold;
    s.gold += off.gold;
    s.stats.earned += off.gold;
    state.saveState();
    const beforePets = s.stats.pets;
    for (let t = 1; t <= 600; t++) {
      at(day * 86400 + t);
      if (t % 30 === 0) visitor();
      const before = s.gold;
      G.update(1);
      ticks += s.gold - before;
      if (t % 30 === 0 && t <= pets * 30) assert.ok(G.petCat());
      tutorial();
    }
    assert.equal(s.stats.pets - beforePets, pets);
    assert.equal(s.daily.prog.visit, 20);
    if (s.goal.i >= 6) {
      const before = s.gold;
      M.claimAttend();
      assert.equal(M.claimMission('pet'), pets >= 10);
      assert.ok(M.claimMission('visit'));
      for (let i = 0; i < M.passLevel(); i++) M.claimPass(i, 'free');
      grants += s.gold - before;
    }
    if (s.goal.i >= 8) {
      while (core < basket.length && purchase()) { /* in order */ }
    }
    if (core === basket.length) coreDay ??= day;
    if (snack && s.cat.level >= 2 && s.cat.level < 10 && G.giveTreat(TREATS[0])) food += TREATS[0].cost;
    const next = zones[opened.length];
    if (build && next && coreDay !== null && day >= next[1] && s.gold >= next[2] + reserve) {
      assert.ok(town.zoneOpen(s, next[0]));
      s.gold -= next[2];
      extra += next[2];
      assert.ok(s.gold >= reserve);
      opened.push(day);
    }
    while (levels.length < s.cat.level) levels.push(day);
    assert.equal(s.stats.earned, ticks + offline + grants);
    if (day === 0 && pets >= 3 && route === 'move') assert.equal(s.goal.i, 8);
    assert.equal(s.gold, ticks + offline + grants - spent - extra - food, 'ledger D' + day);
    assert.ok(s.gold >= 0);
    rows.push({ day, core, shop: s.shopLv, goal: s.goal.i, free: town.TOWN_ZONE_IDS.filter(id => town.zoneOpen(s, id)).length,
      lv: s.cat.level, love: s.cat.love, homes: town.zoneStage(s, 'homes'), ticks, offline, grants, spent, food,
      balance: s.gold + extra });
  }
  return { rows, levels, coreDay, opened, gold: s.gold, extra };
}

export function compare(options, verbose = false) {
  const a = run(options);
  const b = run({ ...options, build: false });
  assert.deepEqual(a.rows, b.rows, 'extra spaces changed core progression or income');
  assert.equal(a.gold + a.extra, b.gold);
  if (verbose) console.table(a.rows.map(r => {
    const cost = zones.slice(0, a.opened.filter(day => day <= r.day).length).reduce((n, z) => n + z[2], 0);
    return { ...r, extra: cost, gold: r.balance - cost };
  }));
  const { rows, ...rest } = a;
  return { ...rest, last: rows.at(-1) };
}
