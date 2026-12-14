import assert from 'node:assert/strict';
import { reset, visitor, at, G, M, D, idle, state, town, goals, on } from './game.mjs';
import { basket, zones, reserve } from './costs.mjs';

import { offers } from './offers.mjs';

// Listen once. Keep grants separate from the observed balance and ad receipts.
const books = new WeakMap();
on('grant', (r, source) => {
  const book = books.get(state.S);
  if (book && source !== 'synthetic ad') book.freeGems += r.gems || 0;
});
on('dex', (_, gems) => {
  const book = books.get(state.S);
  if (book) book.freeGems += gems;
});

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


// Increment due ONLY to the next shop tier. Freeze all other holdings at purchase.
// Replay two stationary shops from that state, with identical session lengths and
// hygiene decay. Ignore events, mood spikes, further purchases and ad subsidies.
function payback(s, cost, cap, minutes) {
  function stable(level) {
    const copy = structuredClone(s);
    copy.shopLv = level;
    copy.cat.mood = 50;
    copy.care.clean = 0;
    return {
      off: idle.offlineIncome(copy, cap * 3600).coins,
      rate: idle.coinsPerTick(copy, { live: false }),
    };
  }
  const a = stable(s.shopLv - 1), b = stable(s.shopLv);
  const offlineDelta = b.off - a.off;
  let cycles = 0, recovered = 0;
  while (recovered < cost) {
    const ticks = Math.floor(++cycles * minutes * 60 / idle.TICK_SEC);
    recovered = cycles * offlineDelta + Math.floor(ticks * b.rate) - Math.floor(ticks * a.rate);
    assert.ok(cycles < 1000);
  }
  return { level: s.shopLv, cost, offlineDelta, cycles };
}

export function run({ minutes = 10, cap = 8, mode = 'none', split = false,
  build = true, status = 'verified', move = true, days = 90, fixedTime = false } = {}) {
  const s = reset();
  const { history, tryOffer } = offers();
  const log = [], shops = [], spaces = [], roi = [];
  const cash = { online: 0, offline: 0, free: 0, adGold: 0, shopCost: 0, otherCost: 0,
    spaceCost: 0, freeGems: 0, adGems: 0, gemCost: 0 };
  books.set(s, cash);
  let core = 0, star = null, last = 0, day = 0, ads = 0;
  const sessions = split ? [0, 8 * 3600] : [0];
  const duration = minutes * 60 / sessions.length;
  function purchase() {
    const item = basket[core];
    if (!buy(s, item)) return false;
    if (item[2] === 'shop') {
      cash.shopCost += item[1];
      shops.push(day);
      if (!split) roi.push(payback(s, item[1], cap, minutes));
    } else cash.otherCost += item[1];
    core++;
    return true;
  }
  function tutorial() {
    const i = s.goal.i;
    if (i >= 8) return;
    if (i === 2 && !s.stats.cleans) assert.ok(G.cleanDust(G.world.dust[0]));
    if ((i === 1 && core === 0) || (i === 4 && core === 1) ||
        (i === 6 && core === 2) || (i === 7 && core < 5)) purchase();
    if (i === 5 && move) {
      assert.ok(s.decor.plant1);
      s.goal.i++;
      s.goal.base = s.stats.visits;
      M.grant({ gold: 60 }, 'hypothetical move');
      cash.free += 60;
    } else cash.free += M.claimGoal()?.gold ?? 0;
  }
  function reward(r) {
    if (!r) return;
    M.grant(r, 'synthetic ad');
    cash.adGold += r.gold ?? 0;
    cash.adGems += r.gems ?? 0;
    ads++;
  }
  for (day = 0; day <= days; day++) {
    const prior = { ...cash };
    let pets = 0;
    for (const offset of sessions) {
      const start = day * 86400 + offset;
      at(start);
      M.tickMeta();
      const elapsed = start - last;
      const credit = Math.min(cap * 3600, elapsed);
      // Lower caps are a sensitivity test. Wall time for mood and energy stays real.
      s.lastSeen = Date.now() - credit * 1000;
      const expected = idle.offlineIncome(s, credit).coins;
      const off = G.applyOffline();
      assert.equal(off.gold, expected);
      cash.offline += off.gold;
      s.gold += off.gold;
      s.stats.earned += off.gold;
      state.saveState();
      const adsAtStart = ads;
      if (mode === 'active' || (['light','quiet'].includes(mode) && day % 2 === 1 && !offset)) {
        reward(tryOffer('home', start, status, credit, off.gold));
      } else if (day && mode === 'double' && off.gold) {
        reward({ gold: off.gold });
      }
      let pausedUntil = fixedTime && ads > adsAtStart ? 30 : 0;
      for (let t = 1; t <= duration; t++) {
        at(start + t);
        if (t <= pausedUntil) continue;
        if (t % 30 === 0) visitor();
        const before = s.gold;
        G.update(1);
        cash.online += s.gold - before;
        if (t % 30 === 0 && pets < 10) {
          assert.ok(G.petCat());
          pets++;
        }
        tutorial();
        if ((mode === 'active' || (mode === 'quiet' && day % 2 === 0)) && t === 360 && s.goal.i >= 5) {
          const prev = ads;
          reward(tryOffer('shop', start + t, status));
          if (fixedTime && ads > prev) pausedUntil = t + 30;
        }
      }
      last = start + duration;
      state.saveState();
    }
    if (s.goal.i >= 6) {
      const before = s.gold;
      M.claimAttend();
      M.claimMission('pet');
      M.claimMission('visit');
      for (let i = 0; i < M.passLevel(); i++) M.claimPass(i, 'free');
      cash.free += s.gold - before;
    }
    if (s.goal.i >= 8) {
      while (core < basket.length && purchase()) { /* preserve order */ }
      while (s.goal.i < goals.GOALS.length) {
        const r = M.claimGoal();
        if (!r) break;
        cash.free += r.gold ?? 0;
      }
    }
    if (s.shopLv >= 3 && star === null && s.gems >= 900) {
      assert.ok(M.hireHelper('star', 'gems'));
      star = day;
      cash.gemCost += 900;
    }
    const next = zones[spaces.length];
    if (build && next && core === basket.length && day >= next[1] && s.gold >= next[2] + reserve) {
      assert.ok(town.zoneOpen(s,next[0]));
      const rate = idle.coinsPerTick(s);
      s.gold -= next[2];
      cash.spaceCost += next[2];
      spaces.push(day);
      assert.equal(idle.coinsPerTick(s), rate);
      assert.ok(s.gold >= reserve);
    }
    const gross = cash.online + cash.offline + cash.free + cash.adGold;
    const gemsIn = cash.freeGems + cash.adGems;
    assert.equal(s.stats.earned, gross);
    assert.equal(s.gold, gross - cash.shopCost - cash.otherCost - cash.spaceCost);
    assert.equal(s.gems, gemsIn - cash.gemCost);
    assert.ok(s.gold >= 0 && s.gems >= 0);
    if (mode !== 'double') assert.ok(cash.adGold - prior.adGold <= (cash.offline - prior.offline) * 0.05);
    log.push({ minutes, cap, mode, day, ...cash, gross, gold: s.gold, gemsIn, gems: s.gems,
      ads, level: s.shopLv, star, spaces: spaces.length, goal: s.goal.i });
  }
  return { log, history, shops, spaces, star, roi };
}
