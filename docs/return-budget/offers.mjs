// #38 candidate. Times in seconds, epoch at D0 09:00 KST. Track displays, even failures.
export function offers() {
  const last = { home: -Infinity, shop: -Infinity };
  const history = [];
  let success = -Infinity, hiddenUntil = -Infinity, failures = 0;
  function tryOffer(kind, time, status, away = 0, base = 0) {
    const day = Math.floor((time + 9 * 3600) / 86400);
    const home = kind === 'home';
    if (day < 1 || !(kind === 'shop' || home) || status === 'off' ||
        time < hiddenUntil || time - success < 180 ||
        (home && (away < 3600 || base < 20))) return;
    const today = history.filter(h => h.day === day);
    if (today.length >= 2 || today.some(h => h.kind === kind) ||
        time - last[kind] < (home ? 12 : 48) * 3600 ||
        time - (history.at(-1)?.time ?? -Infinity) < 300 ||
        history.filter(h => time - h.time < 168 * 3600).length >= 8) return;
    last[kind] = time;
    history.push({ kind, day, time, status });
    if (status !== 'verified') {
      if (status === 'declined') hiddenUntil = time + 86400;
      if (++failures === 2) {
        hiddenUntil = time + 7 * 86400;
        failures = 0;
      }
      return;
    }
    success = time;
    failures = 0;
    return home ? { gold: Math.floor(base / 20) } : { gems: 2 };
  }
  return { tryOffer, history };
}
