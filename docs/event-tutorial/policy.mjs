// #42 rush schedule. Proposal for the three other games: share the six positions,
// not a mutable pool. Mini score is normalized to 0..1, rush uses 1..500.
export function quote(game, score, tick, brunch, auto, index) {
  const rush = game === 'rush';
  if (!['rush','catch','match','timing'].includes(game) ||
      !Number.isFinite(score) || score <= 0 || score > (rush ? 500 : 1) ||
      (rush && !Number.isInteger(score)) || !Number.isInteger(index) || index < 0 || index >= 6)
    return { gold: 0, gems: 0, xp: 0 };
  const w = [100,85,65,45,30,20][index];
  const x = rush ? 100 * Math.min(score,120) + 50 * Math.max(0, Math.min(score,220) - 120)
    + 10 * Math.max(0, score - 220) : Math.round(900 + 2100 * score);
  const unit = rush ? Math.max(1, tick) * (brunch ? 1.3 : 1) : Math.max(2/3, tick);
  const budget = Math.floor(auto / 4);
  const ceiling = Number(index < budget) + Math.floor(Math.max(0, budget - 6) * w * x / (345 * 19800));
  const gold = Math.min(Math.max(1, Math.floor(unit * w * x / 10000)), ceiling);
  const gems = rush ? (score >= 220 ? 3 : score >= 120 ? 1 : 0) : (score >= 0.85 ? 3 : score >= 0.5 ? 1 : 0);
  return { gold, gems, xp: rush ? 20 : 15 };
}

// #42 event calendars. Full participation. February 2029 has exactly four Saturdays.
export function album(month, day, weekday) {
  if (month === 1) return ({4:20,9:25,15:30,21:35})[day] ?? 0;
  return (({7:10,14:10,21:15,28:15})[day] ?? 0)
    + (day <= 28 && day % 7 === 0 ? 10 : 0) + (weekday === 6 && day <= 28 ? 5 : 0);
}
