import assert from 'node:assert/strict';
import { run } from './simulate.mjs';

const csv = rows => [Object.keys(rows[0]).join(','), ...rows.map(row =>
  Object.values(row).map(value => value ?? '').join(','))].join('\n') + '\n';
const pct = (x,y) => +(100 * x / y).toFixed(3);

export function matrix() {
  const balances = [], milestones = [], costs = [], stress = [], quiet = [];
  const modes = ['none','light','active'];
  for (const minutes of [5,10,30]) {
    for (const cap of [2,4,8]) {
      const baseline = run({ minutes, cap });
      const alternate = run({ minutes, cap, mode:'quiet' });
      assert.ok(alternate.log.at(-1).ads * 0.5 <= minutes * 91 * 0.06);
      for (const mode of modes) {
        const r = mode === 'none' ? baseline : run({ minutes, cap, mode });
        const end = r.log[90];
        assert.equal(r.shops.length,4);
        assert.equal(end.shopCost,112200);
        assert.equal(end.otherCost,69080);
        assert.equal(end.goal,19);
        assert.equal(end.gemCost,900);
        assert.ok(end.ads === r.history.length);
        for (const h of r.history) {
          assert.ok(h.day >= 1);
          assert.ok(r.history.filter(k => k.time <= h.time && k.time > h.time - 604800).length <= 8);
        }
        for (const day of [7,30,90]) {
          const d = r.log[day], b = baseline.log[day];
          balances.push({ ...d, goldLiftPct: pct(d.gross - b.gross,b.gross),
            gemsLiftPct: pct(d.gemsIn - b.gemsIn,b.gemsIn),
            indirectGold: d.gross - b.gross - d.adGold });
        }
        if (mode === 'light') {
          for (const day of [7,30,90]) {
            const q = alternate.log[day];
            assert.ok(q.gross >= r.log[day].gross && q.gemsIn >= r.log[day].gemsIn);
            quiet.push({ minutes, cap, day, gross:q.gross, gemsIn:q.gemsIn, ads:q.ads,
              goldVsLight:q.gross-r.log[day].gross, gemsVsLight:q.gemsIn-r.log[day].gemsIn });
          }
        }
        const home = r.history.filter(h => h.kind === 'home').length;
        milestones.push({ minutes, cap, mode, shop2:r.shops[0], shop3:r.shops[1], shop4:r.shops[2],
          shop5:r.shops[3], star:r.star, lot:r.spaces[0], plaza:r.spaces[1], station:r.spaces[2],
          park:r.spaces[3], homes:r.spaces[4], homeAds:home, shopAds:end.ads-home,
          adTimePct:pct(end.ads * 0.5, 91 * minutes) });
        if (mode === 'none') for (const c of r.roi) costs.push({ minutes, cap, ...c });
      }
      function record(label, r) {
        const end = r.log[90];
        stress.push({ minutes, cap, label, gross:end.gross, gold:end.gold, gemsIn:end.gemsIn,
          gems:end.gems, ads:end.ads, shop5:r.shops[3], star:r.star, homes:r.spaces[4],
          liftPct:pct(end.gross-baseline.log[90].gross,baseline.log[90].gross) });
      }
      if (cap === 8) {
        for (const mode of modes.slice(1))
          record('fixed-' + mode, run({ minutes, cap, mode, fixedTime:true }));
        if (minutes === 10) {
          const split = run({ split:true });
          record('split', split);
          assert.ok(split.log[90].gross > baseline.log[90].gross * 1.9);
          for (const status of ['off','declined','failed']) {
            const r = run({ mode:'active', status });
            r.log.forEach((row,i) => assert.deepEqual({ ...row, mode:'none' }, baseline.log[i]));
          }
          const free = run({ build:false });
          for (const [i,d] of free.log.entries()) {
            const b = baseline.log[i];
            assert.deepEqual([d.gross, d.gold, d.gems, d.level], [b.gross, b.gold+b.spaceCost, b.gems, b.level]);
          }
        }
      }
      if (minutes === 10) record('double', run({ minutes, cap, mode:'double' }));
    }
  }
  assert.equal(run({ move:false,days:7 }).log[7].goal,5);
  assert.deepEqual([balances.length,milestones.length,costs.length,stress.length],[81,27,36,10]);
  return { 'balances.csv':csv(balances), 'milestones.csv':csv(milestones),
    'payback.csv':csv(costs), 'stress.csv':csv(stress), 'alternate.csv':csv(quiet) };
}
