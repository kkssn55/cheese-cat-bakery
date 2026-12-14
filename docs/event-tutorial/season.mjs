import assert from 'node:assert/strict';
import { reset, visitor, at, G, M, D, state, goals, idle, rush, oven, emit } from './snapshot.mjs';
import { album, quote } from './policy.mjs';

// Reproduce ovenrush.end accounting, without driving the rendering loop.
export function finishRush(s, points) {
  s.mini.best.rush = Math.max(s.mini.best.rush || 0, points);
  s.mini.plays++;
  s.stats.rush++;
  emit('progress', 'rush', 1);
  emit('progress', 'mini', 1);
  M.addPassXp(20);
  M.grant({ gold: oven.rushCoins(points), gems: rush.rushGems(points) }, 'rush');
}

export function season({ route = 'move', game = 'none', score = 1, count = 0, hour = 15,
  guarded = false, bestOnly = 'none', event = false, ads = false, hours = 8, days = 59, theme = false } = {}) {
  const s = reset();
  const times = {}, timeline = [], pass = [], ledger = [], bonus = [0,0];
  let goalGold = 0, goalGems = 0, spend = 0, gemSpend = 0, auto = 0, other = 0;
  let playGold = 0, playGems = 0, adGold = 0, freeGems = 0, plays = 0;
  let rushEnd = null, day = 0, sec = 0, moveDone = false;
  const items = ['latte','mocha','shop3','berry','shop4','mint'];
  const buy = (id, fn) => {
    const before = s.gold;
    if (!fn()) return false;
    spend += before - s.gold;
    times[id] = day;
    return true;
  };
  const decor = id => buy(id, () => G.buyDecor(id, M.spendGems));
  const hire = id => buy(id, () => G.hireStaff(id));
  const bread = id => buy(id, () => G.unlockBread(id));
  function guide() {
    const i = s.goal.i;
    const id = goals.GOALS[i]?.id;
    if (!id) return;
    switch (id) {
      case 'decor1': decor('plant1'); break;
      case 'clean': G.cleanDust(G.world.dust[0]); break;
      case 'upgrade': buy('counter', () => G.upgradeStation('counter')); break;
      case 'rush':
        if (route === 'rush' && rushEnd === null) {
          assert.ok(M.useEnergy(5));
          rushEnd = sec + rush.RUSH_SEC;
        }
        if (sec === rushEnd) {
          const gold = s.gold, gems = s.gems;
          finishRush(s, 120);
          playGold += s.gold - gold;
          playGems += s.gems - gems;
        }
        break;
      case 'crois': bread('croissant'); break;
      case 'decor3': decor(s.decor.rug1 ? 'frame1' : 'rug1'); break;
      case 'milk': hire('milk'); break;
      case 'melon': bread('melon_pan'); break;
      case 'calico': hire('calico'); break;
      case 'tower': buy('tower', G.buyTower); break;
      case 'expand': buy('shop2', M.expandShop); break;
      case 'choco': hire('choco'); break;
      case 'decor6': decor(['plant2','rug2','frame2'].find(k => !s.decor[k])); break;
      case 'bagu': bread('baguette'); break;
    }
    let r;
    if (id === 'rush' && route === 'move') {
      // Assumed completed rearrangement. No energy refund or rush mission.
      assert.ok(s.decor.plant1 && !moveDone);
      moveDone = true;
      s.goal.i++;
      s.goal.base = s.stats.visits;
      r = { gold: 60 };
      M.grant(r, 'model:move');
    } else r = M.claimGoal();
    if (!r) return;
    goalGold += r.gold || 0;
    goalGems += r.gems || 0;
    timeline.push({ id, day, sec, gold: s.gold, goalGold, goalGems });
  }
  for (day = 0; day < days; day++) {
    const start = day * 86400 + (hour - 15) * 3600;
    at(start);
    if (!day) s.energyAt = s.createdAt = s.cat.moodAt = Date.now();
    M.tickMeta();
    const xp = s.pass.xp, before = auto;
    const date = new Date(), month = date.getMonth() + 1, dom = date.getDate();
    s.lastSeen = Date.now() - (day ? hours * 3600000 : 0);
    const off = G.applyOffline().gold;
    s.gold += off;
    s.stats.earned += off;
    auto += off;
    state.saveState();
    // Optional, synthetic verified return ad once every other day. No SDK.
    if (ads && day % 2 === 1 && hours >= 1) {
      const gold = Math.floor(off / 20);
      M.grant({ gold });
      adGold += gold;
    }
    for (sec = 1; sec <= 600; sec++) {
      at(start + sec);
      if (sec % 30 === 0) visitor();
      const coins = s.gold, gems = s.gems;
      G.update(1);
      auto += s.gold - coins;
      freeGems += s.gems - gems;
      if (sec % 30 === 0 && sec <= 300) assert.ok(G.petCat());
      guide();
    }
    if (s.goal.i >= goals.UNLOCK_AT.events) {
      const gold = s.gold, gems = s.gems;
      M.claimAttend();
      for (const id of ['visit','pet','rush']) M.claimMission(id);
      other += s.gold - gold;
      freeGems += s.gems - gems;
    }
    if (s.goal.i >= goals.UNLOCK_AT.mini) {
      let best = 0;
      for (let i = 0; i < count; i++) {
        at(start + 600 + i * 70);
        if (guarded && i >= 6) break;
        if (!M.useEnergy(5)) break;
        const kind = game === 'mix' ? ['rush','catch','match','timing'][i % 4] : game;
        const p = game === 'mix' && kind === 'rush' ? 220 : score;
        const gold = s.gold, gems = s.gems;
        const q = quote(kind, p, idle.coinsPerTick(s, { live: false }),
          D.activeEvents().some(e => e.id === 'brunch'), auto - before, i);
        at(start + 660 + i * 70);
        if (guarded) {
          if (bestOnly === 'all' || (bestOnly === 'mini' && kind !== 'rush')) {
            const next = Math.max(best, q.gems);
            q.gems = next - best;
            best = next;
          }
          M.grant(q, 'model:game');
          M.addPassXp(q.xp);
          if (kind === 'rush') emit('progress','rush',1);
        } else if (kind === 'rush') finishRush(s, p);
        else M.miniReward(kind, p, Math.round(100 * p));
        playGold += s.gold - gold;
        playGems += s.gems - gems;
        plays++;
      }
    }
    if (s.goal.i >= goals.UNLOCK_AT.events) {
      let gold = s.gold, gems = s.gems;
      M.claimMission('rush');
      if (guarded) s.pass.xp = Math.min(s.pass.xp, xp + 40);
      for (let i = 0; i < M.passLevel(); i++) M.claimPass(i, 'free');
      if (M.passLevel() === 10) pass[month - 1] ??= dom;
      other += s.gold - gold;
      freeGems += s.gems - gems;
      if (event) {
        const reward = album(month, dom, date.getDay());
        bonus[month - 1] += reward;
        M.grant({ gems: reward }, 'model:album');
      }
    }
    while (items.length && s.goal.i === goals.GOALS.length) {
      const id = items[0];
      if (!buy(id, id.startsWith('shop') ? M.expandShop : () => M.hireHelper(id, 'gold'))) break;
      items.shift();
    }
    if (guarded) {
      const prior = ledger.at(-1);
      assert.ok(playGold - (prior?.playGold ?? 0) <= Math.floor((auto - before) / 4));
      assert.ok(playGems - (prior?.playGems ?? 0) <= (bestOnly === 'all' ? 3 : 18));
      assert.ok(s.pass.xp - xp <= 40);
    }
    if (theme && !s.themes.strawberry && s.gems >= 300 && s.goal.i >= 5) {
      assert.ok(M.buyTheme('strawberry'));
      gemSpend += 300;
    }
    if (!s.helpers.star && s.shopLv >= 3 && s.gems >= 900) {
      assert.ok(M.hireHelper('star','gems'));
      assert.equal(M.hireHelper('star','gems'), false);
      times.star = day;
      gemSpend += 900;
    }
    if (event && month === 2 && dom >= 21 && !times.newCat && s.gems >= 400) {
      assert.ok(M.spendGems(400, 'model:cosmetic'));
      times.newCat = day;
      gemSpend += 400;
    }
    assert.equal(s.gold, auto + other + goalGold + playGold + adGold - spend);
    assert.equal(s.gems, freeGems + goalGems + playGems + bonus[0] + bonus[1] - gemSpend);
    assert.ok(s.gold >= 0 && s.gems >= 0);
    ledger.push({ day, goal: s.goal.i, gold: s.gold, gems: s.gems, auto, playGold, playGems, xp: s.pass.xp });
  }
  if (days === 59) {
    assert.equal(new Set(timeline.map(t => t.id)).size, goals.GOALS.length);
    assert.equal(goalGold, 4000);
    assert.equal(goalGems, 60);
    assert.ok(s.helpers.star && s.shopLv >= 3);
    if (event) assert.deepEqual(bonus, [110,110]);
  }
  return { times, timeline, pass, bonus, ledger, plays, playGold, playGems, auto, adGold };
}
