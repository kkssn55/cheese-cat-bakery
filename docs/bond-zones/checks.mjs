import assert from 'node:assert/strict';
import { reset, at, G, M, D, RUSH_SEC, visitor, state, town, rules, idle, detect,
  TREATS, ACCESSORIES, CARDS } from './source.mjs';

export function levels() {
  const s = reset();
  const need = [40, 70, 125, 196, 280, 375, 481, 596, 719];
  const acc = ['none', 'flower', 'glasses', 'ribbon', 'star'];
  assert.equal(idle.TICK_SEC, 8);
  assert.equal(idle.coinsPerTick(s), 1);
  for (let lv = 1; lv <= 10; lv++) {
    assert.equal(s.cat.level, lv);
    assert.equal(s.cat.love, 0);
    assert.equal(idle.catMult(s, 69), 1 + (lv - 1) * 0.05);
    assert.equal(idle.catMult(s, 70), idle.catMult(s, 69) * 1.1);
    assert.deepEqual(ACCESSORIES.filter(G.accessoryUnlocked).map(a => a.id), acc.slice(0, 1 + Math.floor(Math.min(lv, 8) / 2)));
    assert.equal(s.cat.accessory, acc[Math.min(4, Math.floor(lv / 2))]);
    for (const card of CARDS.filter(c => c.id.startsWith('love'))) {
      assert.equal(card.cond(s), lv >= Number(card.id.slice(4)));
    }
    at(lv);
    G.update(1);
    assert.deepEqual([!!s.cards.love3, !!s.cards.love6], [lv >= 3, lv >= 6]);
    if (lv === 10) break;
    assert.equal(rules.loveNeed(lv), need[lv - 1]);
    const wallet = [s.gold, s.gems];
    assert.equal(G.addLove(need[lv - 1] - 1), false);
    assert.equal(G.addLove(1), true);
    assert.deepEqual([s.gold, s.gems], wallet);
  }
  assert.equal(need.reduce((a, b) => a + b), 2882);
  s.cat.petEnergy = 1;
  assert.ok(G.petCat());
  assert.deepEqual([s.cat.level, s.cat.love, s.cat.petEnergy, s.stats.pets], [10, 0, 0, 1]);
  assert.equal(s.cards.love3, Date.now() - 7000);
  reset();
  G.addLove(111);
  assert.deepEqual([state.S.cat.level, state.S.cat.love], [3, 1]);
  assert.deepEqual(TREATS.map(t => [t.id, t.cost, t.love, t.mood]),
    [['churu',15,12,10], ['tuna',80,45,25], ['cake',400,160,50]]);
  const burst = TREATS.map(t => {
    const s = reset();
    s.cat.level = 2;
    s.cat.mood = 50;
    s.gold = t.cost - 1;
    assert.equal(G.giveTreat(t), false);
    s.gold = 5000;
    let count = 0;
    while (s.cat.level < 10) {
      assert.ok(G.giveTreat(t));
      count++;
    }
    assert.equal(s.stats.pets, 0);
    return [count, 5000 - s.gold];
  });
  assert.deepEqual(burst, [[159,2385], [42,3360], [12,4800]]);
}

export function actions() {
  const s = reset();
  assert.equal(G.petCat(), false);
  const guest = visitor();
  G.greetCustomer(guest);
  G.greetCustomer(guest);
  G.update(1);
  assert.equal(s.cat.petEnergy, 2);
  assert.ok(G.petCat());
  assert.deepEqual([s.cat.petEnergy, s.cat.mood, s.cat.love, s.energy], [1, 62, 4, 30]);
  s.cat.mood = 68;
  assert.ok(G.petCat());
  assert.deepEqual([s.cat.mood, s.cat.love], [70, 10]);
  G.world.cat.gift = 15;
  const gold = rules.giftGold(s);
  assert.ok(G.collectGift());
  assert.equal(G.collectGift(), false);
  assert.deepEqual([s.gold, s.cat.love], [gold, 15]);
  assert.deepEqual([D.MINI_COST, D.ENERGY_MAX, D.ENERGY_REGEN_SEC, RUSH_SEC], [5, 30, 180, 60]);
  for (let i = 0; i < 6; i++) assert.ok(M.useEnergy(5));
  assert.equal(M.useEnergy(5), false);
  for (const [sec, value] of [[179,0],[180,1],[899,4],[900,5],[5400,30],[7200,30]]) {
    at(sec);
    M.tickMeta();
    G.regenPetEnergy();
    assert.deepEqual([s.energy, s.cat.petEnergy], [value, 0]);
  }
  M.grant({ energy: 5 });
  assert.equal(s.energy, 35);
  for (let n = 0; n < 11; n++) { visitor(); G.update(1); }
  assert.equal(s.cat.petEnergy, 10);
  assert.equal(s.daily.prog.pet, 2);
}

export function gates() {
  const s = reset();
  for (let i = 0; i <= 8; i++) {
    s.goal.i = i;
    const free = ['bakery', 'front', 'farm'];
    if (i >= 5) free.push('shops');
    if (i >= 6) free.push('plaza');
    if (i >= 8) free.push('lot', 'station', 'park', 'homes');
    assert.deepEqual(town.TOWN_ZONE_IDS.filter(id => town.zoneOpen(s, id)).sort(), free.sort());
  }
  for (const [n, stage] of [[9,0],[10,1],[49,1],[50,2],[149,2],[150,3]]) {
    s.stats.pets = n;
    assert.equal(town.zoneStage(s, 'homes'), stage);
  }
  s.goal.i = 5;
  assert.equal(M.goalState().def.id, 'rush');
  assert.equal(M.claimGoal(), null);
  assert.ok(M.useEnergy(5));
  at(60);
  s.stats.rush++; // ovenrush.end completion fixture; exclude score payout
  assert.deepEqual(M.claimGoal(), { gold: 60, energy: 5 });
  assert.equal(M.claimGoal(), null);
  assert.deepEqual([s.gold, s.energy, s.goal.i], [60,30,6]);
}

function away(seconds, mood = 60, tower = true) {
  const s = reset();
  s.tower = tower;
  s.cat.mood = mood;
  at(seconds);
  const r = G.applyOffline();
  assert.equal(s.cat.petEnergy, 0);
  return r;
}

export function clock() {
  assert.equal(away(3600, 60, false).love, 0);
  for (const [sec, value] of [[599,0],[600,2],[17999,58],[18000,60],[28800,60],[86400,60]]) {
    assert.equal(away(sec).love, value);
  }
  assert.equal(away(86400).visits, 720);
  assert.equal(away(28800, 70).gold, 3155);
  assert.equal(away(28800, 69).gold, 2868);
  assert.equal(away(600, 80).love, 2);
  assert.equal(state.S.cat.love, 3); // returned base vs applied happy amount
  away(600);
  assert.equal(G.applyOffline().love, 2);
  assert.equal(state.S.cat.love, 4); // two calls before checkpoint
  state.saveState();
  assert.equal(G.applyOffline().gold, 0);
  at(0);
  assert.equal(G.applyOffline().gold, 0);
  state.saveState(); // device clock moved backwards and overwrote lastSeen
  at(600);
  assert.ok(G.applyOffline().gold > 0);
  assert.equal(state.S.cat.love, 6);
  const s = reset();
  assert.ok(M.useEnergy(5));
  at(900); M.tickMeta();
  at(0); M.tickMeta();
  assert.equal(s.energy, 30);
}

export async function claims() {
  const s = reset();
  function petTen() {
    for (let i = 0; i < 10; i++) { visitor(); G.update(1); assert.ok(G.petCat()); }
  }
  petTen();
  const snapshot = state.exportSave();
  const { gems, pass: { xp } } = s;
  const claim = () => M.claimMission('pet');
  assert.deepEqual(await Promise.all([0,1].map(() => Promise.resolve().then(claim))), [true,false]);
  assert.deepEqual([s.gems - gems, s.pass.xp - xp], [5,30]);
  at(86400); M.tickMeta();
  at(0); M.tickMeta();
  petTen();
  assert.ok(claim());
  assert.equal(s.gems - gems, 10);
  // Two independent loads from the same save each accept. This does not add two wallets.
  for (let i = 0; i < 2; i++) {
    const copy = state.importSave(snapshot);
    assert.ok(claim());
    assert.equal(copy.gems, gems + 5);
  }
  const prev = { gold: 500, catLv: 1, gems: 0 };
  assert.deepEqual(detect(prev, { ...prev, catLv: 10, gems: 10 }, 1), []);
  assert.ok(detect(prev, { ...prev, catLv: 11 }, 1).some(x => x.rule === 'out_of_range'));
}
