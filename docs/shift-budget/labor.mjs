// Paired stationary comparison: the only difference between the two shops is one
// helper. Include Berry's slower decay. No exchange rate between gold and gems.
import assert from 'node:assert/strict';
import { reset, M, D, G, idle } from './snapshot.mjs';

function daily(s, hours, clean) {
  s.care.clean = clean;
  const off = idle.offlineIncome(s,hours*3600);
  s.care.clean = off.endClean;
  let online = 0;
  for (let t = 1; t <= 600; t++) {
    if (t % idle.TICK_SEC === 0) online += idle.coinsPerTick(s,{ live:false });
    s.care.clean = Math.max(0,s.care.clean-idle.cleanDecayPerSec(s));
  }
  return { off:off.coins, online };
}

export function labor() {
  const rows = [];
  for (const hours of [1,8]) for (const clean of [0,100]) {
    const s = reset();
    s.gold = 100000;
    s.gems = 900;
    for (const id of ['milk','calico','choco']) assert.ok(G.hireStaff(id));
    for (const d of D.HELPERS) {
      while (s.shopLv < d.needShop) assert.ok(M.expandShop());
      const a = daily(structuredClone(s),hours,clean);
      const crew = idle.crewMult(s);
      const cur = d.gold ? 'gold' : 'gems';
      const wallet = s[cur];
      assert.ok(M.hireHelper(d.id,cur));
      assert.equal(M.hireHelper(d.id,cur),false);
      assert.equal(wallet-s[cur], d[cur]);
      const b = daily(structuredClone(s),hours,clean);
      const added = b.off-a.off + b.online-a.online;
      const uplift = 100*(idle.crewMult(s)/crew - 1);
      assert.ok(added > 0);
      // Sensitivity only. 5% of gold hiring cost per day, never applied to game.
      const wage = d.gold ? d.gold/20 : 0;
      function days(fee) {
        if (!d.gold) return 'n/a';
        if (added <= fee) return 'never';
        for (let n = 1; n <= 10000; n++) {
          const net = (b.off-a.off-fee)*n + Math.floor(b.online*n) - Math.floor(a.online*n);
          if (net >= d.gold) return n;
        }
        throw Error('unexpected payback horizon');
      }
      rows.push({ hours, clean, id:d.id, required:d.needShop, shop:s.shopLv, gold:d.gold, gems:d.gems,
        crewPoints:Math.round(100*idle.helperBonus(d.id)), relativePct:+uplift.toFixed(3),
        offlineGain:b.off-a.off, onlineGain:+(b.online-a.online).toFixed(2),
        dailyGain:+added.toFixed(2), currentWage:0, payback:days(0),
        trialWage:wage, trialPayback:days(wage) });
    }
    assert.equal(Object.keys(G.world.helpers).length,2);
    assert.equal(Object.keys(s.helpers).length,5);
    assert.ok(Math.abs(idle.crewMult(s)-2.8)<1e-9);
  }
  return rows;
}
