import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { reports, head } from './sources.mjs';

const [dir, mode, number] = process.argv.slice(2);
const [pr, name, , base, mod] = reports.find(([id]) => id === Number(number));
const load = file => import(pathToFileURL(join(dir, 'docs', name, file + '.mjs')));
const src = await load(mod);
assert.equal(src.revision, mode === 'latest' ? head : base);
const result = [];
function row(caseId, day, gold, gems, star = null, detail = '') {
  result.push({ pr, caseId, day, gold, gems, star, detail });
}
if (pr === 48) {
  const { run } = await load('economy');
  for (const ads of ['none', 'light', 'full']) {
    const { timeline, ledger } = run({ ads });
    if (ads === 'none') row(ads, 31, ledger[30].gold, ledger[30].gems, timeline.star - 1);
    const d = ledger[29];
    row(ads, 30, d.gold, d.gems, timeline.star - 1, 'auto=' + d.auto);
  }
}
if (pr === 49) {
  const { compare } = await load('progress');
  for (const route of ['current', 'move']) {
    const r = compare({ route });
    row(route, 30, r.gold, null, null, 'zones=' + r.last.free + ' spaces=' + r.opened.join('/'));
  }
}
if (pr === 52) {
  const { results, cases } = await load('cases');
  const { season } = await load('season');
  const jan = season({ ...cases.base, days:31 });
  const day = jan.ledger[30];
  row('base',30,day.gold,day.gems,jan.times.star,'goal=' + day.goal);
  for (const [key, r] of Object.entries(results()))
    row(key, 58, r.gold, r.gems, r.star, 'plays=' + r.plays + ' pass=' + r.pass);
}
if (pr === 53) {
  const s = src.state.defaultState();
  const payout = [59,60,600,3600,7200,14400,28800,86400].map(t => src.idle.offlineIncome(s,t).coins);
  assert.deepEqual(payout,mode === 'latest'
    ? [0,7,75,441,841,1537,2887,2887] : [0,6,74,431,825,1518,2868,2868]);
  const { run } = await load('simulate');
  for (const mode of ['none', 'light', 'active', 'double']) {
    const r = run({ mode });
    for (const day of [30, 90]) {
      const d = r.log[day];
      row(mode, day, d.gold, d.gems, r.star, 'gross=' + d.gross + ' spaces=' + r.spaces.join('/'));
    }
  }
}
if (pr === 54) {
  const { run, cases } = await load('budget');
  for (const id of Object.keys(cases)) {
    const { rows, hired } = await run(id, false);
    if (id === 'quiet') row(id,30,rows[1].gold,rows[1].gems,hired.star);
    row(id, 90, rows.at(-1).gold, rows.at(-1).gems, hired.star, 'free=' + rows.at(-1).freeGems);
  }
}
if (pr === 55) {
  const { run } = await load('simulate');
  for (const route of ['skip', 'rush', 'decor']) {
    const sessions = Array.from({ length: 15 }, (_, i) => run(route, i + 1));
    const med = f => sessions.map(f).sort((a, b) => a - b)[7];
    row(route, 0, med(r => r.rows[1].gold), null, null,
      'shop2sec=' + med(r => r.first.shop2) + ' repeat=' + med(r => r.rows[1].repeatGift));
  }
}
process.stdout.write(JSON.stringify(result));
