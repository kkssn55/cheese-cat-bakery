import assert from 'node:assert/strict';
import { cases, run } from './budget.mjs';
import { exposure } from './checks.mjs';
import { labor } from './labor.mjs';

function csv(rows) {
  return [Object.keys(rows[0]).join(','),...rows.map(r => Object.values(r).join(','))].join('\n')+'\n';
}
export async function report() {
  const balances = [], hires = [];
  for (const small of [false,true]) {
    for (const name of Object.keys(cases)) {
      const r = await run(name,small);
      balances.push(...r.rows);
      const { latte,mocha,berry,mint,star } = r.hired;
      const end = r.rows.at(-1);
      hires.push({ name, small:r.small, latte, mocha, berry, mint, star:star ?? '-',
        ads:end.adEnergy/10, refills:end.refillCost/30, plays:end.plays,
        playMinutes:end.plays, waitMinutes:name === 'rest' ? 91*90 : 0,
        adMinutes:end.adEnergy/20 });
    }
  }
  assert.equal(balances.length,6*Object.keys(cases).length);
  for (const small of [0,1]) {
    const group = name => hires.find(h => h.small === small && h.name === name);
    assert.equal(group('natural').star,group('reserve').star);
    assert.ok(group('refill').star > group('natural').star);
    assert.equal(group('refill').plays,group('ad3').plays);
    assert.equal(group('rest').plays,12*91);
    assert.equal(group('quiet').star,group('visit3').star);
    assert.equal(group('six').refills + group('six').ads,0);
  }
  return { 'balances.csv':csv(balances), 'hires.csv':csv(hires), 'labor.csv':csv(labor()),
    'exposure.csv':csv(await exposure()) };
}
