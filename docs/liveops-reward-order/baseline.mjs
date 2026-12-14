import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const head = '079d21192d84b78a91e167e6559b48580904e02e';
export const previous = 'ccca88cb1bdd127822ff15372fdc2ce4380cda2e';
const cwd = join(import.meta.dirname, '../..');
const dir = mkdtempSync(join(tmpdir(), 'liveops-'));
process.on('exit', () => rmSync(dir, { recursive:true, force:true }));
const git = (...args) => execFileSync('git', args, { cwd, maxBuffer:8*1024**2 });
const prior = JSON.parse(git('show', previous + ':docs/economy-crosscheck/season.json'));
execFileSync('tar', ['-xf','-','-C',dir], { input:git('archive',head,'www/js') });

process.env.TZ = 'Asia/Seoul';
const Clock = Date;
const monday = Clock.parse('2029-01-01T15:00:00+09:00');
let now = monday;
globalThis.Date = class extends Clock {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.fetch = () => { throw Error('Network disabled'); };
const saves = new Map();
globalThis.localStorage = {
  getItem: k => saves.get(k) ?? null,
  setItem: (k,v) => saves.set(k,v),
  removeItem: k => saves.delete(k)
};
let seed = 1;
Math.random = () => (seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 2**32;
const load = file => import(pathToFileURL(join(dir,'www/js',file + '.js')));
export const state = await load('core/state');
export const idle = await load('core/idle');
export const data = await load('data/meta');
export const { GOALS } = await load('data/goals');
export const { CUSTOMERS } = await load('data/customers');
const town = await load('data/town_content');
const { CARDS } = await load('data/cat');
const { PRODUCTS } = await load('data/products');
const G = await load('game/world');
const M = await load('game/meta');
const rush = await load('core/rush');
const oven = await load('ui/ovenrush');

function reset() {
  now = monday;
  saves.clear();
  const s = state.loadState();
  s.settings.sound = false;
  s.cat.name = '모찌';
  M.tickMeta();
  G.initWorld();
  G.world.time = 0;
  G.world.guestT = Infinity;
  return s;
}

export function observe() {
  const initial = reset();
  assert.deepEqual([idle.TICK_BASE,idle.TICK_SEC,rush.RUSH_SEC,data.MINI_COST,data.ENERGY_REGEN_SEC],
    [1,8,60,5,180]);
  while (initial.stats.ticks === 0 && G.world.time < 8) G.update(1/16);
  assert.deepEqual([initial.stats.ticks, initial.gold],[1,1]);
  const product = PRODUCTS.find(p => p.id === 'nyanPass');
  assert.match(product.desc, /20%/);
  assert.equal(product.priceLabel, prior.passLabel);
  const current = [false,true].map(premium => {
    const s = reset();
    s.pass.premium = premium;
    now += 28800000;
    M.tickMeta();
    const off = G.applyOffline();
    assert.equal(off.visits,720);
    assert.equal(s.gold,0); // showOffline pays separately
    return off.gold;
  });
  assert.deepEqual(current, prior.offlinePass);
  for (const sample of prior.rollover) {
    const s = reset();
    now = Clock.parse(sample.monthEnd + 'T23:59:59+09:00');
    M.tickMeta();
    M.addPassXp(1000);
    s.pass.premium = true;
    now += 1000;
    if (sample.tickFirst) M.tickMeta();
    M.claimPass(9,'paid');
    M.tickMeta();
    assert.deepEqual([s.gems, !!s.themes.starnight], [sample.gems,sample.theme]);
  }
  const weekend = reset();
  now = Clock.parse('2029-09-01T19:00:00+09:00');
  assert.equal(idle.coinsPerTick(weekend),1.56);
  assert.equal(oven.rushCoins(120),120);
  assert.equal(idle.offlineIncome(weekend,28800).coins,2887);
  now = Clock.parse('2029-09-01T12:59:00+09:00');
  const start = oven.rushCoins(120);
  now += 1000 * rush.RUSH_SEC;
  assert.deepEqual([start,oven.rushCoins(120)],[156,120]);

  const s = reset();
  s.goal.i = 5;
  s.decor = { plant1:true, rug1:true };
  assert.equal(M.claimGoal(), null);
  assert.equal(town.TOWN_ZONE_IDS.filter(id => town.zoneOpen(s,id)).length,4);
  const guests = {};
  for (const c of CUSTOMERS.filter(c => c.secret)) {
    const p = reset();
    guests[c.id] = [1,2].map(() => {
      G.world.customers.length = 0;
      const actor = G.spawnCustomer(c.id);
      actor.state = 'browse';
      actor.t = 0;
      const before = [p.gold,p.gems];
      G.update(1/16);
      return [p.gold-before[0],p.gems-before[1]];
    });
    assert.deepEqual(guests[c.id],[[15*c.pay,10],[15*c.pay,0]]);
  }
  const cards = reset();
  cards.goal.i = 8;
  cards.stats.sold = cards.stats.served = 100;
  cards.cat.level = 6;
  cards.staff.milk = cards.staff.calico = true;
  function plazaState() {
    cards.cards = Object.fromEntries(CARDS.filter(c => c.cond(cards)).map(c => [c.id,1]));
    return [Object.keys(cards.cards).length,town.zoneStage(cards,'plaza'),idle.coinsPerTick(cards)];
  }
  const normal = plazaState();
  cards.iap.starterPack = true; // fixture ownership, no billing calls
  const starter = plazaState();
  delete cards.iap.starterPack;
  cards.tower = true;
  const plaza = { normal,starter,tower:plazaState() };
  assert.deepEqual(plaza,prior.plaza);
  return { current, rolloverCases:prior.rollover.length, guests, plaza };
}
