import { season } from './season.mjs';

const mini = { game: 'match', count: 6 };
const capped = { guarded: true, event: true };
const best = { ...capped, bestOnly: 'mini' };
export const cases = {
  base: {},
  happy: { hour: 19 },
  one: { game: 'match', count: 1 },
  six: mini,
  rush: { game: 'rush', score: 120, count: 6 },
  brunch: { game: 'rush', score: 120, count: 6, hour: 11 },
  rawMix: { game: 'mix', count: 10 },
  xpOnly: { guarded: true },
  calendar: capped,
  calendarSix: { ...capped, ...mini },
  bestSix: { ...best, ...mini },
  bestAd: { ...best, ...mini, ads: true },
  bestLight: { ...best, ...mini, hours: 2 },
  bestMix: { ...best, game: 'mix', count: 10 },
  bestRush: { ...best, game: 'rush', score: 500, count: 6, hour: 11 },
  allRush: { ...best, bestOnly: 'all', game: 'rush', score: 500, count: 6, hour: 11 },
  allMix: { ...best, bestOnly: 'all', game: 'mix', count: 10 },
  bestTheme: { ...best, ...mini, theme: true },
};
export function results() {
  return Object.fromEntries(Object.entries(cases).map(([key, options]) => {
    const r = season(options);
    const { times: t, ledger } = r;
    return [key, {
      shop3: t.shop3, mint: t.mint, star: t.star, newCat: t.newCat ?? null,
      pass: r.pass.join('/'), bonus: r.bonus.join('/'), plays: r.plays,
      gameGold: r.playGold, gameGems: r.playGems, auto: r.auto, ad: r.adGold,
      gold: ledger.at(-1).gold, gems: ledger.at(-1).gems,
    }];
  }));
}

// Compare only matched policies, game, time, play count and progression strategy.
export function boundaries() {
  const pairs = [];
  for (const guarded of [false,true]) {
    for (const [game, thresholds] of [['match',[49,84]], ['rush',[119,219]]]) {
      for (const n of thresholds) {
        const pair = [n,n+1].map(score => season({ guarded, event: guarded, bestOnly: 'all',
          count: 6, game, score: game === 'match' ? score / 100 : score }));
        pairs.push(pair);
      }
    }
  }
  return pairs;
}
