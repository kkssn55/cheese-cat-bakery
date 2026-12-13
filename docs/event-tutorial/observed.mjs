import assert from 'node:assert/strict';
import { reset, state, M, D, idle, rush, oven, at, MINIGAMES, detect } from './snapshot.mjs';
import { finishRush, season } from './season.mjs';
import { quote } from './policy.mjs';

export function tutorial(verbose) {
  const blocked = season({ route: 'skip', days: 1 });
  const move = season({ days: 1 });
  const play = season({ route: 'rush', days: 1 });
  assert.equal(blocked.timeline.length, 5);
  for (const r of [move, play]) {
    assert.deepEqual(r.timeline.map(t => t.goalGold), [30,60,80,120,160,220,280,380,480,600,750]);
    assert.equal(r.timeline[7].goalGems, 5);
    assert.equal(r.timeline[0].sec, 24);
    assert.equal(r.timeline[1].sec, 88);
  }
  assert.deepEqual([move.timeline[7].sec, play.timeline[7].sec, play.playGold], [248,155,141]);
  if (verbose) console.table(season({ days: 3 }).timeline);
  const s = reset();
  s.goal.i = 5;
  assert.equal(M.claimGoal(), null);
  assert.ok(M.useEnergy(5));
  finishRush(s, 0);
  assert.deepEqual(M.claimGoal(), { gold: 60, energy: 5 });
  assert.equal(M.claimGoal(), null);
  assert.ok(M.claimMission('rush'));
  assert.deepEqual([s.energy,s.gems,s.pass.xp], [30,5,50]);
  s.goal.i = 19;
  s.stats.visits = 30;
  assert.deepEqual(M.claimGoal(), { gold: 330, gems: 3 });
  assert.equal(M.claimGoal(), null);
  assert.equal(M.goalState().def.goal, 45);
}

export function curves() {
  assert.deepEqual([idle.TICK_SEC, idle.TICK_BASE, rush.RUSH_SEC, rush.RUSH_MAX, D.MINI_COST], [8,1,60,500,5]);
  assert.deepEqual(MINIGAMES.map(m => m.id), ['catch','match','timing']);
  let comparisons = 0;
  for (const shopLv of [1,3,5]) {
    const s = reset();
    s.shopLv = shopLv;
    const rate = idle.coinsPerTick(s);
    assert.equal(rate, (shopLv + 1) / 2);
    for (const { id } of MINIGAMES) {
      let prev = { gold: 0, gems: 0 };
      for (let n = 0; n <= 100; n++) {
        // Function domain probe, independent of UI score reachability or energy.
        const p = M.miniReward(id, n / 100, n);
        assert.equal(p.gold, Math.round(30 * rate * (0.3 + 0.7 * (n / 100))));
        assert.equal(p.gems, n >= 85 ? 3 : n >= 50 ? 1 : 0);
        assert.ok(p.gold >= prev.gold && p.gems >= prev.gems);
        if (n) comparisons++;
        prev = p;
      }
    }
    for (const hour of [11,15]) {
      at((hour - 15) * 3600);
      let prior = 0;
      for (let score = 0; score <= 500; score++) {
        const gold = oven.rushCoins(score);
        assert.equal(gold, Math.round(score * (rate * (hour === 11 ? 1.3 : 1))));
        assert.equal(rush.rushGems(score), score >= 220 ? 3 : score >= 120 ? 1 : 0);
        assert.ok(gold >= prior);
        if (score) comparisons++;
        prior = gold;
      }
    }
  }
  assert.equal(comparisons, 3900);
  const s = reset();
  for (const [offset, ids] of [[-14401,[]],[-14400,['brunch']],[-7201,['brunch']],[-7200,[]],
    [14399,[]],[14400,['happy']],[21599,['happy']],[21600,[]]]) {
    at(offset);
    assert.deepEqual(D.activeEvents().map(e => e.id), ids);
  }
  at(5 * 86400 + 14400);
  assert.equal(idle.coinsPerTick(s), 1.56);
  assert.equal(oven.rushCoins(120), 120);
  assert.equal(M.miniReward('match', 1, 100).gold, 30);
  assert.equal(M.miniReward('match', 0.5, 50).gold, 19); // JS rounds just below 19.5
  assert.equal(idle.offlineIncome(s, 28800).coins, 2868);
  at(-7201);
  assert.equal(oven.rushCoins(120), 156);
  assert.equal(oven.rushCoins(119), 155); // lower score, richer closing time
  at(-7200);
  assert.equal(oven.rushCoins(120), 120);
  // Identical start snapshots remove the closing-time inversion.
  assert.ok(quote('rush',119,1,true,5000,0).gold <= quote('rush',120,1,true,5000,0).gold);
  console.log('PASS #14 adjacent comparisons', comparisons);
}

export function guardedCurves() {
  let comparisons = 0;
  for (const auto of [0,3,4,20,24,25,1000,2000000]) {
    for (const tick of [1,12.5,568.5882]) {
      let total = 0;
      for (let slot = 0; slot < 6; slot++) {
        let peak = 0;
        for (const game of ['rush','catch','match','timing']) {
          const isRush = game === 'rush';
          let prev = { gold: 0, gems: 0 };
          for (let n = 1; n <= (isRush ? 500 : 100); n++) {
            const q = quote(game, isRush ? n : n/100, tick, true, auto, slot);
            assert.ok(q.gold >= prev.gold && q.gems >= prev.gems);
            comparisons++;
            prev = q;
          }
          peak = Math.max(peak, prev.gold);
        }
        total += peak;
      }
      assert.ok(total <= Math.floor(auto / 4));
    }
  }
  assert.equal(comparisons, 115200);
  assert.equal(quote('rush',500,568.5882,true,2e7,0).gold, 146354);
  assert.equal(quote('rush',500,1,true,100,6).gold, 0);
  console.log('PASS candidate adjacent comparisons', comparisons);
}

export async function replay() {
  let s = reset();
  assert.ok(M.useEnergy(5));
  M.miniReward('match', 1, 100);
  M.miniReward('match', 1, 100);
  assert.deepEqual([s.gold,s.gems,s.pass.xp,s.energy], [60,6,30,25]);
  assert.deepEqual(detect({ gold: 0, earned: 0 }, { gold: 60, earned: 60, gems: 6 }, 1), []);
  assert.ok(detect({}, { earned: 5000000 }, 1).some(e => e.rule === 'gold_rate'));
  s = reset();
  M.addPassXp(100);
  const before = state.exportSave();
  assert.ok(M.claimPass(0,'free'));
  assert.equal(M.claimPass(0,'free'), false);
  assert.equal(M.claimPass(0,'paid'), false);
  at(31 * 86400);
  M.tickMeta();
  assert.equal(s.pass.xp, 0);
  at(0);
  M.tickMeta();
  M.addPassXp(100);
  assert.ok(M.claimPass(0,'free'));
  assert.equal(s.gold, 1000);
  for (let i = 0; i < 2; i++) {
    const copy = state.importSave(before);
    assert.ok(M.claimPass(0,'free'));
    assert.equal(copy.gold, 500);
  }
  s = reset();
  s.daily.ads.gems = 2;
  globalThis.Capacitor = { isNativePlatform: () => true };
  try {
    // Observe the unconnected adapter only. No SDK or ad network.
    assert.deepEqual(await Promise.all([M.adReward('gems'), M.adReward('gems')]), [true,true]);
    assert.deepEqual([s.daily.ads.gems,s.gems], [4,20]);
  } finally {
    delete globalThis.Capacitor;
  }
}
