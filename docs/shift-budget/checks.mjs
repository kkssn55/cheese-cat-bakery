import assert from 'node:assert/strict';
import { reset, at, D, M, state, social, rush, idle, detect } from './snapshot.mjs';
import { book, screen, visitGold } from './visits.mjs';

export async function energy() {
  assert.deepEqual([rush.RUSH_SEC,idle.TICK_SEC,D.MINI_COST,D.ENERGY_REGEN_SEC,D.ENERGY_MAX,
    D.AD_LIMIT.energy,D.AD_ENERGY,D.ENERGY_GEM_COST],[60,8,5,180,30,3,10,30]);
  const s = reset();
  assert.equal(idle.coinsPerTick(s),1);
  for (let i = 0; i < 6; i++) assert.ok(M.useEnergy(5));
  assert.equal(M.useEnergy(5),false);
  for (const [sec,expected] of [[179,0],[180,1],[899,4],[900,5],[5399,29],[5400,30],[7200,30]]) {
    at(sec);
    M.tickMeta();
    assert.equal(s.energy,expected);
  }
  at(0);
  M.tickMeta();
  assert.equal(s.energy,30); // local clock restored, regenerated units persist
  for (let level = 0; level <= 30; level++) {
    const u = reset();
    u.energy = level;
    u.gems = 29;
    assert.equal(M.refillEnergyWithGems(),false);
    u.gems = 30;
    assert.equal(M.refillEnergyWithGems(),level < 30);
    assert.deepEqual([u.energy,u.gems],[30,level === 30 ? 30 : 0]);
  }
  const high = reset();
  high.gems = 120;
  for (let n = 0; n < 4; n++) {
    assert.ok(M.useEnergy(30));
    assert.ok(M.refillEnergyWithGems());
  }
  assert.equal(high.gems,0);
  globalThis.Capacitor = { isNativePlatform: () => true };
  try {
    const a = reset();
    // Offline adapter fixture. No provider or ad SDK is connected.
    for (let i = 0; i < 3; i++) assert.ok(await M.adReward('energy'));
    assert.equal(await M.adReward('energy'),false);
    assert.equal(a.energy,60);
    at(86400);
    M.tickMeta();
    assert.equal(a.energy,60);
    at(0);
    M.tickMeta();
    assert.equal(M.adLeft('energy'),3);
    const b = reset();
    b.daily.ads.energy = 2;
    assert.deepEqual(await Promise.all([M.adReward('energy'), M.adReward('energy')]),[true,true]);
    assert.deepEqual([b.energy,b.daily.ads.energy],[50,4]);
  } finally { delete globalThis.Capacitor; }
}

// One shared balance: the last 900 gems cannot fund both a refill and Star.
export async function wallet() {
  for (const first of ['refill','star']) {
    let row = { rev:0, gems:900, energy:0, star:false, adCount:2 };
    async function commit(kind) {
      const next = { ...row };
      if (kind === 'star') {
        if (next.star || next.gems < 900) return false;
        next.gems -= 900;
        next.star = true;
      } else if (kind === 'refill') {
        if (next.energy >= 5 || next.gems < 30) return false;
        next.gems -= 30;
        next.energy = 30;
      } else {
        if (next.adCount >= 3) return false;
        next.adCount++;
        next.energy += 10;
      }
      await Promise.resolve();
      if (next.rev !== row.rev) return commit(kind);
      row = { ...next, rev:next.rev+1 };
      return true;
    }
    const second = first === 'star' ? 'refill' : 'star';
    assert.deepEqual(await Promise.all([commit(first),commit(second)]),[true,false]);
    assert.equal(row.gems,first === 'star' ? 0 : 870);
    assert.equal((await Promise.all(Array.from({length:16},()=>commit('ad')))).filter(Boolean).length,1);
    assert.equal(row.adCount,3);
  }
}

export async function likes() {
  const s = reset();
  const like = i => social.likeShop({ id:'npc'+i });
  const save = state.exportSave();
  assert.deepEqual(await Promise.all([like(1),like(1)]),[30,0]);
  for (let i = 2; i <= 5; i++) assert.equal(await like(i),30);
  assert.equal(await like(6),0);
  assert.equal(s.gold,150);
  at(86400);
  assert.equal(social.likesLeft(),5);
  at(0);
  assert.equal(await like(1),30);
  assert.equal(s.gold,180);
  for (let n = 0; n < 2; n++) {
    state.importSave(save);
    assert.equal(await like(1),30);
  }
  assert.deepEqual(detect({gold:0,earned:0},{gold:180,earned:180},1),[]);
}

export async function abuse() {
  const base = { uid:'a', owner:'b', id:'one', day:1, time:86500, seconds:15, tick:60, auto:45000 };
  const db = book();
  const req = x => db.finish({ ...base,...x });
  for (const x of [{owner:'a'},{owner:'npc1'},{eligible:false},{seconds:14},{revoked:true},{day:0}])
    assert.equal(await req(x),'invalid');
  assert.equal(await req({auto:99}),'empty');
  const replies = await Promise.all(Array.from({length:16},(_,i)=>req({id:'alias'+i})));
  assert.equal(replies.filter(r => r === 'paid').length,1);
  assert.equal(replies.filter(r => r === 'duplicate').length,15);
  assert.equal(await req({id:'two',owner:'c',time:86589}),'limit');
  assert.equal(await req({id:'two',owner:'c',time:86590}),'paid');
  assert.equal(await req({id:'three',owner:'d',time:86680}),'empty');
  assert.equal(db.read('a').gold,450);
  assert.equal(await req({id:'three',owner:'d',time:86680,auto:90000}),'paid');
  assert.equal(await req({id:'four',owner:'e',time:86770,auto:90000}),'limit');
  assert.equal(db.read('a').gold,750);
  const midnight = book();
  assert.equal(await midnight.finish({...base,time:172799}),'paid');
  assert.equal(await midnight.finish({...base,day:2,time:172800,id:'new'}),'limit');
  assert.equal(await midnight.finish({...base,day:2,time:172889,id:'new'}),'paid');
  assert.equal(await midnight.finish({...base,id:'old'}),'invalid');
  assert.equal(screen({cohort:true,narrow:true}),'ok');
  assert.equal(screen({cohort:true}),'watch');
  assert.equal(screen({cohort:true,repeated:true,restored:true}),'watch');
  assert.equal(screen({mismatches:3}),'hold');
  for (const auto of [0,99,100,45000,90000,1e7]) {
    let used = 0;
    for (let n = 0; n < 3; n++) used += visitGold(100,auto,used);
    assert.equal(used,Math.min(Math.floor(auto/100),900));
  }
}

// Exposure at a fixed authoritative income per UID. Separate wallets never pool.
export async function exposure() {
  const rows = [];
  for (const accounts of [1,4,8]) for (const pattern of ['sameTargets','plusRepeat']) {
    const db = book();
    let paid = 0, held = 0;
    for (let u = 0; u < accounts; u++) {
      const uid = 'guest'+u;
      const signals = { cohort:accounts>=4, repeated:pattern==='plusRepeat' };
      for (let k = 0; k < 4; k++) {
        const res = await db.finish({uid,owner:'shop'+k,id:'ticket'+k,day:1,time:86500+90*k,
          auto:90000,tick:60,seconds:15,signals});
        if (k === 3) assert.equal(res,'limit');
        if (res === 'paid') paid += 300;
        if (res === 'held') held += 300;
      }
      assert.equal(db.read(uid).used,900);
    }
    assert.equal(held,accounts >= 4 && pattern === 'plusRepeat' ? 900*accounts : 0);
    assert.equal(paid+held,900*accounts);
    if (held) {
      assert.equal(db.review('guest0','ticket0',90000,true),300);
      assert.equal(db.review('guest0','ticket0',90000,true),0);
      assert.equal(db.review('guest0','ticket1',90000,false),0);
      assert.equal(db.review('guest0','ticket2',180000,true),0);
      assert.equal(db.read('guest0').gold,300);
    }
    const ownerIncome = [0,1,2,3].reduce((sum,k)=>sum+db.read('shop'+k).gold,0);
    assert.equal(ownerIncome,0);
    rows.push({accounts,pattern,paidBeforeReview:paid,heldBeforeReview:held,ownerIncome});
  }
  return rows;
}
