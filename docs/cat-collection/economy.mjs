// Controlled marginal revenue from hiring. Exclude other gold sources and sinks.
import { BREAD_BY_ID, DECOR_BY_ID, STAFF, data, idle, state } from './source.mjs';

const star = data.HELPER_BY_ID.star;
const order = [...STAFF, ...data.HELPERS.filter(d => d.gold)];
export function curve() {
  const s = state.defaultState();
  let spend = 0;
  return order.map(d => {
    while (s.shopLv < (d.needShop ?? 1)) {
      spend += data.SHOP_LEVELS[s.shopLv].cost;
      s.shopLv++;
    }
    const cost = d.cost ?? d.gold;
    spend += cost;
    const before = idle.offlineIncome(s, 28800).coins;
    const rate = idle.coinsPerTick(s, { live: false });
    (d.needShop ? s.helpers : s.staff)[d.id] = true;
    const delta = idle.offlineIncome(s, 28800).coins - before;
    return { id: d.id, cost, spend, rate: +rate.toFixed(3), delta, intervals: +(cost / delta).toFixed(2) };
  });
}

// One 10-minute session per day. The only simulation of time is in this loop.
// Attendance and mission gems are a separate budget, not a claim that HUD access exists.
export function run({ hours = 8, ads = 'none', events = true,
  dexDay = 0, completion = 0, helperGems = false, decorate = false, days = 90 } = {}) {
  const s = state.defaultState();
  const timeline = {}, ledger = [];
  const items = order.slice();
  const build = decorate ? ['plant1', 'croissant', 'melon_pan', 'plant2'] : [];
  let goldSpent = 0, gemsSpent = 0, auto = 0, adGold = 0, adGems = 0, free = 0;
  for (let day = 1; day <= days; day++) {
    const off = idle.offlineIncome(s, day === 1 ? 0 : hours * 3600);
    s.care.clean = off.endClean ?? s.care.clean;
    while (idle.dustCount(s.care.clean)) s.care.clean = Math.min(100, s.care.clean + idle.CLEAN_PER_DUST);
    const legacy = ads === 'full' && day > 1;
    const light = ads === 'light' && day > 1 && day % 2 === 0;
    let live = 0;
    for (let sec = 0; sec < 600; sec += idle.TICK_SEC) {
      s.care.clean = Math.max(0, s.care.clean - idle.cleanDecayPerSec(s) * idle.TICK_SEC);
      s.idle.acc += idle.coinsPerTick(s, { live: false });
      const pay = Math.floor(s.idle.acc);
      live += pay;
      s.idle.acc -= pay;
    }
    const bonus = legacy ? off.coins : light && off.sec >= 3600 ? Math.floor(off.coins * 0.05) : 0;
    auto += live + off.coins;
    adGold += bonus;
    s.gold += live + off.coins + bonus;
    const ad = legacy ? data.AD_GEMS * data.AD_LIMIT.gems : light ? 2 : 0;
    const attendance = data.ATTEND[(day - 1) % 7].gems ?? 0;
    const missions = data.MISSIONS.filter(m => ['visit', 'pet'].includes(m.id)).reduce((a, m) => a + m.gems, 0);
    const earned = (events ? attendance + missions : 0) + (day === dexDay ? 40 + completion : 0);
    free += earned;
    adGems += ad;
    s.gems += earned + ad;

    while (build.length) {
      const id = build[0];
      const price = DECOR_BY_ID[id]?.cost ?? BREAD_BY_ID[id].unlock;
      if (s.gold < price) break;
      s.gold -= price; goldSpent += price;
      if (DECOR_BY_ID[id]) s.decor[id] = true;
      else s.breads[id].unlocked = true;
      timeline[build.shift()] = day;
    }
    while (!build.length && items.length) {
      const d = items[0];
      if (s.shopLv < (d.needShop ?? 1)) {
        const cost = data.SHOP_LEVELS[s.shopLv].cost;
        if (s.gold < cost) break;
        s.gold -= cost; goldSpent += cost;
        s.shopLv++;
        timeline['shop' + s.shopLv] = day;
        continue;
      }
      if (helperGems && d.needShop) {
        if (s.gems < d.gems) break;
        s.gems -= d.gems; gemsSpent += d.gems;
      } else {
        const cost = d.cost ?? d.gold;
        if (s.gold < cost) break;
        s.gold -= cost; goldSpent += cost;
      }
      (d.needShop ? s.helpers : s.staff)[d.id] = true;
      timeline[d.id] = day;
      items.shift();
    }
    if (!s.helpers.star && s.shopLv >= star.needShop && s.gems >= star.gems) {
      s.gems -= star.gems; gemsSpent += star.gems;
      s.helpers.star = true;
      timeline.star = day;
    }
    ledger.push({ day, gold: s.gold, gems: s.gems, auto, adGold, adGems, free, goldSpent, gemsSpent });
  }
  return { timeline, ledger };
}
