// Standalone process. Reuse #52's synthetic clock and actual #14 modules from the temporary archive.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { appendFileSync } from 'node:fs';
const folder = join(process.argv[2], 'docs/event-tutorial');
const moduleAt = file => pathToFileURL(join(folder, file));
appendFileSync(join(folder, 'snapshot.mjs'), '\nexport { load };\n');
const { load, M, G, D, state, rush, idle, oven, reset, at, start, emit, goals } = await import(moduleAt('snapshot.mjs'));
const { album } = await import(moduleAt('policy.mjs'));
const { season } = await import(moduleAt('season.mjs'));
const { PRODUCTS } = await load('data/products');
const { CARDS } = await load('data/cat');
const town = await load('data/town_content');
const set = time => at((Date.parse(time + '+09:00') - start) / 1000);
const out = {};
const total = (rewards, key) => rewards.reduce((a, r) => a + (r[key] || 0), 0);

// Same inputs for all reports. 180 seconds is energy recovery, never the stage length.
assert.deepEqual([rush.RUSH_SEC, rush.RUSH_TYPICAL, D.MINI_COST, D.ENERGY_REGEN_SEC,
  D.ENERGY_MAX, idle.TICK_SEC, idle.CLEAN_FULL], [60,120,5,180,30,8,90]);
assert.equal(D.HELPER_BY_ID.star.gems, 900);
assert.equal(D.HELPER_BY_ID.star.needShop, 3);
const later = goals.GOALS.slice(8).map(g => g.reward);
out.laterGoals = [total(later, 'gold'), total(later, 'gems')];
assert.deepEqual(out.laterGoals, [3620,55]);
const clean = reset();
out.offline = [59,60,600,3600,7200,14400,28800,86400].map(n => idle.offlineIncome(clean,n).coins);
clean.tower = true;
clean.cat.mood = 70;
out.happyTower = idle.offlineIncome(clean,28800).coins;
reset();
set('2029-01-01T12:59:00');
const locked = oven.rushCoins(120);
at((Date.now() - start) / 1000 + rush.RUSH_SEC);
assert.deepEqual([locked, oven.rushCoins(120)], [156,120]);

// Use only fixture ownership. No billing, receipts, network, ads or store methods.
const pass = PRODUCTS.find(p => p.id === 'nyanPass');
assert.match(pass.desc, /20%/);
out.passLabel = pass.priceLabel;
// Compare the first assigned guest interval for identical seeds on the same weekday.
out.happy = [15,19].map(hour => {
  const s = reset();
  set('2029-01-01T' + hour + ':00:00');
  G.world.guestT = 0;
  G.update(1/16);
  assert.equal(G.world.customers.length, 1);
  return { hour, tick:idle.coinsPerTick(s), delay:G.world.guestT };
});
assert.deepEqual(out.happy.map(a => a.tick), [1,1.2]);
assert.equal(out.happy[0].delay, out.happy[1].delay);
assert.equal(D.EVENTS.find(e => e.id === 'happy').visit, 1.5);
out.offlinePass = [false, true].map(premium => {
  const s = reset();
  s.pass.premium = premium;
  at(28800);
  M.tickMeta();
  return G.applyOffline().gold;
});
assert.deepEqual(out.offlinePass, [2887,2887]);
const tracks = ['free','paid'];
const p = reset();
const grantAll = () => {
  const before = [p.gold,p.gems,p.energy];
  for (let i = 0; i < D.PASS.length; ++i) {
    for (const track of tracks) {
      assert.equal(M.claimPass(i,track), true);
      assert.equal(M.claimPass(i,track), false);
    }
  }
  return [p.gold,p.gems,p.energy].map((x,i) => x - before[i]);
};
M.addPassXp(1000);
assert.equal(M.claimPass(9,'paid'), false);
p.pass.premium = true;
out.bothTracks = grantAll();
assert.deepEqual(out.bothTracks, [74000,575,60]);
assert.equal(p.themes.starnight, true);
set('2029-02-01T00:00:00');
M.tickMeta();
assert.deepEqual([p.pass.premium,p.pass.xp,p.themes.starnight], [false,0,true]);
p.pass.premium = true;
M.addPassXp(1000);
assert.deepEqual(grantAll(), out.bothTracks);
assert.deepEqual(Object.keys(p.themes).sort(), ['classic','starnight']);
out.themeCopies = 1;

// An identical state one second before the boundary, with different order of calls.
out.rollover = [];
for (const monthEnd of ['2029-02-28','2032-02-29','2029-04-30','2029-12-31']) {
  for (const tickFirst of [true,false]) {
    const s = reset();
    set(monthEnd + 'T23:59:59');
    M.tickMeta();
    M.addPassXp(1000);
    s.pass.premium = true;
    const season = s.pass.season;
    at((Date.now() - start) / 1000 + 1);
    if (tickFirst) M.tickMeta();
    const claimed = M.claimPass(9,'paid');
    M.tickMeta();
    assert.notEqual(s.pass.season, season);
    assert.equal(s.pass.xp, 0);
    assert.equal(claimed, !tickFirst);
    assert.equal(s.gems, tickFirst ? 0 : 150);
    out.rollover.push({ monthEnd, tickFirst, gems:s.gems, theme:!!s.themes.starnight });
  }
}

// Proposed closeout, one account. Derive entitlements from the archived season,
// including its own premium flag. Never reuse the current month's flag for arrears.
function closeout(archive, order) {
  const { season, xp, premium } = archive;
  const receipts = new Set(archive.receipts);
  let gems = 0, gold = 0, energy = 0;
  const themes = new Set();
  for (const [track, i] of order) {
    const key = [season,track,i].join('/');
    if (receipts.has(key) || !tracks.includes(track) || (track === 'paid' && !premium) ||
        !Number.isInteger(i) || i < 0 || i >= D.PASS.length || (i+1)*D.PASS_XP > xp) continue;
    receipts.add(key);
    const r = D.PASS[i][track];
    gems += r.gems || 0;
    gold += r.gold || 0;
    energy += r.energy || 0;
    if (r.theme) themes.add(r.theme);
  }
  return { gems,gold,energy,themes:[...themes] };
}
const archive = { season:'2029-01', xp:1000, premium:true, receipts:['2029-01/free/0'] };
const close = D.PASS.flatMap((_,i) => tracks.map(track => [track,i]));
const manual = ['paid',9];
const settled = closeout(archive,[manual,...close,...close]);
assert.deepEqual(settled,closeout(archive,[...close,manual]));
assert.deepEqual(settled,{gems:575,gold:73500,energy:60,themes:['starnight']});
assert.equal(closeout({...archive,premium:false},close).gems,45);
assert.equal(closeout({...archive,xp:999},[manual]).gems,0);
out.closeout = settled;

// With only seven eligible free cards the starter card can change the plaza appearance.
const cardState = reset();
cardState.goal.i = 8;
cardState.stats.sold = cardState.stats.served = 100;
cardState.cat.level = 6;
cardState.staff.milk = cardState.staff.calico = true;
const cardResult = () => {
  cardState.cards = Object.fromEntries(CARDS.filter(c => c.cond(cardState)).map(c => [c.id,1]));
  return [Object.keys(cardState.cards).length, town.zoneStage(cardState,'plaza'), idle.coinsPerTick(cardState)];
};
const normal = cardResult();
cardState.iap.starterPack = true;
const starter = cardResult();
delete cardState.iap.starterPack;
cardState.tower = true;
const tower = cardResult();
assert.deepEqual([normal[0],normal[1],starter[0],starter[1]], [7,2,8,3]);
assert.deepEqual(starter, tower);
assert.equal(normal[2], starter[2]);
out.plaza = { normal, starter, tower };

// January's zero-rush #52 calendar route supplies an actual closing balance after hiring Star.
const january = season({ guarded:true, event:true, days:31 });
assert.equal(january.times.star,27);
const carry = january.ledger.at(-1).gems;
out.opening = carry;
const plans = {
  full: () => true, late8: d => d >= 8, late21: d => d >= 21,
  skip7: d => d !== 7, weekends: (_, day) => day === 6 || day === 0,
};
const rows = [];
for (const month of ['2029-02','2032-02','2029-04','2029-03']) {
  for (const [plan, active] of Object.entries(plans)) {
    const s = reset();
    set(month + '-01T15:00:00');
    const days = M.seasonDaysLeft();
    const t0 = (Date.now() - start) / 1000;
    // Normalize the prior season to the same 31-day streak and wallet, even for leap-year probes.
    at(t0 - 86400);
    M.tickMeta();
    s.daily.attended = true;
    s.daily.streak = 31;
    s.goal.i = 19;
    s.gems = carry;
    let visits = 0, naive = 0, passDay = null;
    const rewards = new Map(), afford = {};
    function award(kind, index, amount) {
      const key = [month,kind,index].join('/');
      if (rewards.has(key)) return false;
      rewards.set(key, amount);
      M.grant({gems:amount}, 'model:album');
      return true;
    }
    for (let d = 1; d <= days; d++) {
      at(t0 + (d - 1) * 86400);
      const weekday = new Date().getDay();
      if (!active(d, weekday)) continue;
      visits++;
      M.tickMeta();
      const xp = s.pass.xp;
      M.claimAttend();
      emit('progress','visit',20);
      emit('progress','sell',20);
      emit('progress','pet',10);
      assert.ok(M.claimMission('visit') && M.claimMission('pet'));
      s.pass.xp = Math.min(s.pass.xp, xp + 40); // #52 policy, not a live cap
      for (let i = 0; i < M.passLevel(); i++) M.claimPass(i,'free');
      if (M.passLevel() === 10) passDay ??= d;
      // #52's full-attendance date table is a comparison, never a second deposit.
      naive += album(2,d,weekday);
      const events = [];
      if (visits % 7 === 0 && visits <= 28) events.push(['photo',visits/7,visits <= 14 ? 10 : 15]);
      if (d % 7 === 0 && d <= 28) events.push(['weekly',d/7,10]);
      if (weekday === 6 && d <= 28) events.push(['walk',Math.ceil(d/7),5]);
      for (const event of events) {
        assert.ok(award(...event));
        assert.equal(award(...event),false);
      }
      // Independent affordability checks. No spending or new character is simulated.
      if (d >= 21) for (const price of [400,475]) if (s.gems >= price) afford[price] ??= d;
    }
    const bonus = [...rewards.values()].reduce((a,b) => a+b,0);
    assert.ok(bonus <= 110 && rewards.size <= 12);
    if (plan === 'full') assert.deepEqual([bonus,naive,passDay], [110,110,25]);
    if (plan === 'late21') assert.equal(passDay,null);
    rows.push({month,days,plan,visits,passDay,bonus,naive,wallet:s.gems,
      day400:afford[400] ?? null,day475:afford[475] ?? null});
  }
}
assert.equal(rows.length,20);
const feb = rows.find(r => r.month === '2029-02' && r.plan === 'full');
assert.equal(feb.wallet - 400, season({ guarded:true, event:true }).ledger.at(-1).gems);
assert.equal(rows.find(r => r.month === '2029-02' && r.plan === 'late21').bonus,35);
assert.ok(rows.some(r => r.day400 && !r.day475));
assert.ok(rows.some(r => r.naive < r.bonus) && rows.some(r => r.naive > r.bonus));
out.calendar = rows;
process.stdout.write(JSON.stringify(out));
