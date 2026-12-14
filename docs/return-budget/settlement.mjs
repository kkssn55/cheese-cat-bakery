// Single authenticated account, trusted departure and game snapshot, server seconds.
// This models conditional commits, not a live database or a receipt verifier.
import assert from 'node:assert/strict';
import { at, reset, idle, state, G, M, detect } from './game.mjs';
import { zones, reserve } from './costs.mjs';
import { offers } from './offers.mjs';

function account(initial = {}) {
  const game = reset();
  let row = { rev:0, through:0, away:true, gold:0, shop:1, spaces:0, builtDay:-1, ...initial };
  async function submit(action, now, receipt) {
    const s = { ...row };
    if (now < s.through) return 'clock';
    if (action === 'return') {
      if (!s.away) return 'duplicate';
      const duration = now - s.through;
      const base = idle.offlineIncome(game, duration).coins;
      s.gold += base;
      s.away = false;
      s.through = now; // consume the whole window even above 8h
      s.offer = duration >= 3600 ? { id: 'home-' + s.rev, amount:Math.floor(base/20) } : null;
    } else if (action === 'bonus') {
      if (!s.offer) return 'duplicate';
      // Receipt is a fixture supplied by the trusted verifier, bound to UID + placement + offer.
      if (receipt !== s.offer.id) return 'unverified';
      s.gold += s.offer.amount;
      s.offer = null;
    } else if (action === 'shop2') {
      if (s.shop !== 1) return 'duplicate';
      if (s.gold < 1200) return 'funds';
      s.gold -= 1200;
      s.shop = 2;
    } else if (action === 'lot') {
      const [, day, cost] = zones[0];
      const today = Math.floor(now / 86400);
      if (s.spaces) return 'duplicate';
      if (!s.ready || today < day || s.builtDay === today) return 'locked';
      if (s.gold < cost + reserve) return 'funds';
      s.gold -= cost;
      s.spaces++;
      s.builtDay = today;
    } else return 'invalid';
    await Promise.resolve(); // contenders have all read the old revision
    if (row.rev !== s.rev) return submit(action, now, receipt);
    row = { ...s, rev:s.rev+1 };
    return 'ok';
  }
  return { submit, read:() => structuredClone(row) };
}

async function race(db, ...args) {
  const replies = await Promise.all(Array.from({ length:16 }, () => db.submit(...args)));
  assert.equal(replies.filter(r => r === 'ok').length, 1);
  assert.equal(replies.filter(r => r === 'duplicate').length, 15);
}

export async function settlement() {
  const db = account();
  await race(db, 'return', 86400);
  assert.equal(db.read().gold,2868);
  const restored = account(db.read());
  assert.equal(await restored.submit('return', 86401),'duplicate');
  assert.equal(await restored.submit('return', 86000),'clock');
  assert.equal(await restored.submit('bonus', 86401,'other-user'),'unverified');
  assert.deepEqual(restored.read(), db.read());
  await race(restored, 'bonus', 86402, 'home-0');
  assert.equal(restored.read().gold,3011);
  await race(restored, 'shop2', 86403);
  assert.equal(restored.read().gold,1811);
  const town = account({ gold:110000, ready:true, away:false });
  assert.equal(await town.submit('lot', 7*86400-1),'locked');
  assert.equal(await account({ gold:109999, ready:true }).submit('lot', 7*86400),'funds');
  await race(town, 'lot', 7*86400);
  assert.equal(town.read().gold,50000);
  assert.equal(await town.submit('lot', 8*86400),'duplicate');

  const s = reset();
  at(3600);
  assert.equal(G.applyOffline().gold,431);
  state.saveState();
  assert.equal(G.applyOffline().gold,0);
  at(0);
  assert.equal(G.applyOffline().gold,0);
  state.saveState();
  at(3600);
  assert.ok(G.applyOffline().gold > 0);
  const normal = { gold:2868, earned:2868, sold:720 };
  assert.deepEqual(detect({},normal,28800),[]);
  assert.ok(detect({},normal,1).some(f => f.rule === 'sold_rate'));
  assert.deepEqual(detect(normal,{ ...normal, gold:5736, earned:5736 },1),[]);
  assert.ok(detect({}, { earned:5000000 },1).some(f => f.rule === 'gold_rate'));
  // Current adapter reports success without a linked SDK. No external calls.
  globalThis.Capacitor = { isNativePlatform: () => true };
  try {
    s.daily.ads.gems = 2;
    assert.deepEqual(await Promise.all([M.adReward('gems'), M.adReward('gems')]), [true,true]);
    assert.deepEqual([s.gems,s.daily.ads.gems],[20,4]);
  } finally {
    delete globalThis.Capacitor;
  }
}

export function eligibility() {
  const day = 86400;
  const a = offers();
  assert.equal(a.tryOffer('home',0,'verified',3600,431),undefined);
  assert.equal(a.tryOffer('home',day,'verified',3599,431),undefined);
  assert.deepEqual(a.tryOffer('home',day,'verified',3600,431),{ gold:21 });
  assert.equal(a.tryOffer('shop',day+299,'verified'),undefined);
  assert.deepEqual(a.tryOffer('shop',day+300,'verified'),{ gems:2 });
  assert.equal(a.tryOffer('shop',3*day+299,'verified'),undefined);
  assert.deepEqual(a.tryOffer('shop',3*day+300,'verified'),{ gems:2 });
  const b = offers();
  b.tryOffer('home',day,'declined',3600,431);
  b.tryOffer('shop',2*day-1,'verified');
  assert.equal(b.history.length,1);
  b.tryOffer('home',2*day,'failed',3600,431);
  b.tryOffer('shop',9*day-1,'verified');
  assert.equal(b.history.length,2);
  assert.deepEqual(b.tryOffer('shop',9*day,'verified'),{ gems:2 });
}
