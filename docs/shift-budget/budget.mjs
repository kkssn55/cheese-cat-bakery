import assert from 'node:assert/strict';
import { reset, visitor, at, state, M, G, D, idle, social, emit, on, oven, rush, PRODUCTS } from './snapshot.mjs';
import { visitGold } from './visits.mjs';

const journals = new WeakMap();
on('grant', (r, source) => {
  const j = journals.get(state.S);
  if (!j) return;
  if (r.gems && source !== 'pack') j.freeGems += r.gems;
  if (r.energy && source !== 'ad') j.giftEnergy += r.energy;
  if (r.gold && !['rush','like','visit'].includes(source)) j.bonus += r.gold;
});
on('dex', (_, gems) => { const j = journals.get(state.S); if (j) j.freeGems += gems; });

// D0 is a common post-tutorial fixture. Cash is net of the first five purchases.
function open() {
  const s = reset();
  s.goal.i = 8;
  s.stations.counter = 2;
  s.breads.croissant.unlocked = true;
  s.decor = { plant1:true, rug1:true, frame1:true };
  s.gold = 60;
  s.gems = 5;
  return s;
}

export const cases = {
  quiet: {},
  local5: { visits:'local' },
  visit3: { visits:'verified' },
  one: { visits:'verified', attempts:1 },
  solo: { attempts:12 },
  natural: { visits:'verified', attempts:12 },
  ad1: { visits:'verified', attempts:12, ads:1 },
  ad3: { visits:'verified', attempts:12, ads:3 },
  refill: { visits:'verified', attempts:12, gems:true },
  reserve: { visits:'verified', attempts:12, gems:true, reserve:true },
  rest: { visits:'verified', attempts:12, rest:true },
  six: { visits:'verified', attempts:6 },
  both: { visits:'verified', attempts:18, ads:3, gems:true },
  short: { visits:'verified', hours:1 },
  shortLocal: { visits:'local', hours:1 },
};

export async function run(name, small) {
  const { visits, attempts = 0, ads = 0, gems = false, reserve = false,
    rest = false, hours = 8 } = cases[name];
  assert.ok(ads <= D.AD_LIMIT.energy);
  const s = open();
  const j = { auto:0, bonus:0, visitGold:0, rushGold:0, staffShop:0, hireGold:0,
    freeGems:0, pack:0, refillCost:0, hireGems:0, regen:0, giftEnergy:0,
    adEnergy:0, gemEnergy:0, spent:0, plays:0, missed:0 };
  journals.set(s,j);
  const queue = ['milk','calico','choco','shop2','latte','mocha','shop3','berry','shop4','mint'];
  const hired = {};
  const rows = [];
  const pack = PRODUCTS.find(p => p.id === 'gems_s');
  assert.deepEqual([pack.priceLabel,pack.grant.gems],['₩1,200',100]);
  for (let day = 0; day <= 90; day++) {
    const start = day * 86400;
    const autoBefore = j.auto;
    function clock(t) {
      at(start+t);
      const prior = s.energy;
      M.tickMeta();
      j.regen += s.energy - prior;
    }
    clock(0);
    if (day === 1 && small) {
      j.pack = pack.grant.gems;
      M.grant({ gems:j.pack }, 'pack'); // hypothetical credit only
    }
    s.lastSeen = Date.now() - (day ? hours * 3600000 : 0);
    const off = G.applyOffline().gold;
    s.gold += off;
    s.stats.earned += off;
    j.auto += off;
    state.saveState();
    for (let t = 1; t <= 600; t++) {
      clock(t);
      if (t % 30 === 0) visitor();
      const before = s.gold;
      G.update(1);
      j.auto += s.gold - before;
      if (t % 30 === 0 && t <= 300) assert.ok(G.petCat());
    }
    M.claimAttend();
    for (const id of ['visit','pet']) assert.ok(M.claimMission(id));
    let time = 600, dailyVisit = 0;
    if (day && visits) {
      for (let i = 0; i < (visits === 'local' ? 5 : 3); i++) {
        time += i ? 90 : 15;
        clock(time);
        if (visits === 'local') {
          dailyVisit += await social.likeShop({id:'npc' + (i+1)});
        } else {
          const amount = visitGold(idle.coinsPerTick(s,{live:false}), j.auto-autoBefore, dailyVisit);
          M.grant({ gold:amount },'visit');
          dailyVisit += amount;
        }
      }
      if (visits === 'verified') assert.ok(dailyVisit <= Math.floor((j.auto-autoBefore)/100));
    }
    j.visitGold += dailyVisit;
    let watched = 0, played = 0;
    for (let i = 0; i < attempts; i++) {
      if (rest && i === 6) time += 5400;
      clock(time);
      if (s.energy < D.MINI_COST && day && watched < ads) {
        // Successful completion fixture. Never request an actual ad.
        time += 30;
        clock(time);
        M.grant({ energy:D.AD_ENERGY },'ad');
        j.adEnergy += D.AD_ENERGY;
        watched++;
      }
      if (s.energy < D.MINI_COST && gems) {
        const floor = reserve && !s.helpers.star ? 900 : 0;
        if (s.gems >= floor + D.ENERGY_GEM_COST) {
          const before = s.energy;
          assert.ok(M.refillEnergyWithGems());
          j.refillCost += D.ENERGY_GEM_COST;
          j.gemEnergy += s.energy - before;
        }
      }
      if (!M.useEnergy(D.MINI_COST)) break;
      j.spent += D.MINI_COST;
      time += rush.RUSH_SEC;
      clock(time);
      const gold = oven.rushCoins(120);
      j.rushGold += gold;
      s.stats.rush++;
      s.mini.plays++;
      emit('progress','rush',1);
      emit('progress','mini',1);
      M.addPassXp(20);
      M.grant({ gold, gems:rush.rushGems(120) },'rush');
      time += 10;
      played++;
    }
    assert.ok(watched <= ads);
    j.plays += played;
    j.missed += attempts - played;
    if (played) assert.ok(M.claimMission('rush'));
    for (let k = 0; k < M.passLevel(); k++) M.claimPass(k,'free');

    while (queue.length) {
      const id = queue[0], h = D.HELPER_BY_ID[id], before = s.gold;
      const ok = h ? M.hireHelper(id,'gold') : id.startsWith('shop') ? M.expandShop() : G.hireStaff(id);
      if (!ok) break;
      if (h) {
        assert.equal(before-s.gold,h.gold);
        j.hireGold += h.gold;
        hired[id] = day;
      } else j.staffShop += before-s.gold;
      queue.shift();
    }
    if (s.shopLv >= 3 && s.gems >= 900 && !s.helpers.star) {
      assert.ok(M.hireHelper('star','gems'));
      j.hireGems += 900;
      hired.star = day;
    }
    assert.equal(s.gold,60+j.auto+j.bonus+j.visitGold+j.rushGold-j.staffShop-j.hireGold);
    assert.equal(s.gems,5+j.freeGems+j.pack-j.refillCost-j.hireGems);
    assert.equal(s.energy,30+j.regen+j.giftEnergy+j.adEnergy+j.gemEnergy-j.spent);
    assert.ok(s.energy >= 0 && s.gold >= 0 && s.gems >= 0);
    if ([7,30,90].includes(day)) rows.push({ name, small:Number(small), day, ...j,
      gold:s.gold, gems:s.gems, energy:s.energy, helpers:Object.keys(s.helpers).length,
      star:hired.star ?? '-' });
  }
  assert.equal(j.hireGold,34500);
  assert.equal(j.staffShop,33650);
  return { rows, hired, name, small:Number(small) };
}
