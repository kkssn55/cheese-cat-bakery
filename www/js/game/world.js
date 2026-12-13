// 베이커리 시뮬레이션: 손님/직원/내 고양이의 움직임과 코어 루프(재료→굽기→판매) 로직.
// 렌더링은 render.js, 입력은 input.js 가 담당하고 여기는 상태만 바꾼다.
import { S, saveState } from '../core/state.js';
import { emit } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import * as R from '../core/rules.js';
import { BREADS, BREAD_BY_ID } from '../data/breads.js';
import { STAFF, STAFF_BY_ID } from '../data/staff.js';
import { CUSTOMERS } from '../data/customers.js';
import { CARDS, ACCESSORIES } from '../data/cat.js';
import { HELPERS, HELPER_BY_ID } from '../data/meta.js';
import { advanceDay } from './daynight.js';
import { spinProp, propPerch } from './props3d.js';
import { ST, slotPos, ovenSlotPos, queuePos, DOOR_X, HUD_GOLD } from './layout.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const world = {
  time: 0,
  customers: [],
  queue: [],      // 계산 줄 (customers 의 부분집합)
  staff: {},      // id → actor
  helpers: {},    // 아르바이트생 id → actor
  cat: null,      // 내 고양이 actor
  fx: [],
  pulse: { pantry: 0, oven: 0, shelf: 0, counter: 0, board: 0 }, // 탭 시 통통 튀는 연출 타이머
  spawnT: 2,
  giftT: 45,      // 내 고양이가 다음 선물을 가져올 때까지
  paused: false,  // 사진 모드의 '멈춤'
  photo: null,    // 사진 모드 상태 (ui/photo.js)
  hint: null,     // 튜토리얼 안내 { x, y, text }
};

function actor(x, y, extra = {}) {
  return { x, y, dir: 1, walkT: rand(0, 6), moving: false, hop: 0, bubble: null, bubbleT: 0, ...extra };
}

export function initWorld() {
  world.customers.length = 0;
  world.queue.length = 0;
  world.fx.length = 0;
  world.staff = {};
  STAFF.forEach((s) => { if (S.staff[s.id]) addStaffActor(s.id); });
  world.helpers = {};
  HELPERS.forEach((d) => { if (S.helpers[d.id]) addHelperActor(d.id); });
  world.cat = actor(520, 665, { state: 'idle', t: 1, tx: 520, ty: 665 });
  const n = R.ovenSlots(S.stations.oven);
  while (S.ovenSlots.length < n) S.ovenSlots.push(null);
}

function addStaffActor(id) {
  const home = { milk: [150, 545], calico: [1062, 492], choco: [455, 550] }[id];
  world.staff[id] = actor(home[0], home[1], { id, state: 'idle', t: 0, carry: null, home });
}

export function addHelperActor(id) {
  const d = HELPER_BY_ID[id];
  world.helpers[id] = actor(d.pos[0], d.pos[1], { id, helper: true, dir: d.pos[0] > 640 ? -1 : 1 });
  return world.helpers[id];
}

// ───────── 연출(fx) ─────────
export function fxText(x, y, text, color = '#8a5a3c') {
  world.fx.push({ type: 'text', x, y, text, color, t: 0, life: 1.1 });
}
export function fxHearts(x, y, n = 3) {
  for (let i = 0; i < n; i++) {
    world.fx.push({ type: 'heart', x: x + rand(-30, 30), y: y + rand(-10, 10), vx: rand(-20, 20), vy: rand(-70, -40), t: -i * 0.08, life: 1 });
  }
}
export function fxSparkle(x, y, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), sp = rand(40, 110);
    world.fx.push({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, t: 0, life: 0.6 });
  }
}
function fxFly(img, from, to, size, delay = 0, onDone) {
  world.fx.push({ type: 'fly', img, x0: from.x, y0: from.y, x1: to.x, y1: to.y, size, t: -delay, life: 0.55, onDone });
}
function say(a, text, sec = 1.6) { a.bubble = text; a.bubbleT = sec; }

// ───────── 플레이어 액션 ─────────
export function tapPantry() {
  const cap = R.pantryCap(S.stations.pantry);
  world.pulse.pantry = 0.25;
  if (S.ingredients >= cap) {
    fxText(ST.pantry.x, ST.pantry.y - 270, '가득 찼어요!', '#d9776a');
    return;
  }
  const gain = Math.min(R.tapGain(S.stations.pantry), cap - S.ingredients);
  S.ingredients += gain;
  fxText(ST.pantry.x + rand(-40, 40), ST.pantry.y - 250, `+${gain}`, '#c98a3c');
  sfx.tap();
}

/** 굽기 시작 가능 여부. 불가하면 사유 문자열, 가능하면 null */
export function bakeBlock(bread) {
  if (S.ovenSlots.every((s) => s)) return '오븐이 꽉 찼어요';
  if (S.ingredients < R.bakeCost(S, bread)) return '재료가 부족해요';
  const pending = S.ovenSlots.reduce((a, s) => a + (s && s.breadId === bread.id ? s.count : 0), 0);
  if (S.breads[bread.id].stock + pending >= R.shelfCap(S.stations.shelf)) return '진열대가 가득해요';
  return null;
}

export function startBake(breadId) {
  const bread = BREAD_BY_ID[breadId];
  if (bakeBlock(bread)) return false;
  const i = S.ovenSlots.findIndex((s) => !s);
  const total = R.bakeTime(S, bread);
  S.ingredients -= R.bakeCost(S, bread);
  S.ovenSlots[i] = { breadId, count: R.ovenBatch(S.stations.oven), remain: total, total };
  world.pulse.oven = 0.25;
  emit('progress', 'bake', 1);
  sfx.pop();
  return true;
}

export const ovenHasDone = () => S.ovenSlots.some((s) => s && s.remain <= 0);

function takeDoneSlots() {
  const done = [];
  S.ovenSlots.forEach((s, i) => {
    if (s && s.remain <= 0) { done.push({ ...s, i }); S.ovenSlots[i] = null; }
  });
  return done;
}

/** 다 구워진 빵을 진열대로 (플레이어가 오븐을 탭) */
export function collectOven() {
  const done = takeDoneSlots();
  if (!done.length) return false;
  const n = S.ovenSlots.length;
  done.forEach((d) => {
    const from = ovenSlotPos(d.i, n);
    const idx = BREADS.findIndex((b) => b.id === d.breadId);
    const to = slotPos(idx);
    for (let k = 0; k < d.count; k++) {
      fxFly(d.breadId, from, { x: to.x, y: to.y - 30 }, 60, k * 0.07, () => { S.breads[d.breadId].stock++; world.pulse.shelf = 0.15; });
    }
  });
  world.pulse.oven = 0.25;
  sfx.ding();
  return true;
}

export function checkoutFront() {
  const c = world.queue[0];
  if (!c || !c.ready) return false;
  doCheckout(c);
  return true;
}

function doCheckout(c) {
  const bread = BREAD_BY_ID[c.want];
  let pay = R.priceOf(S, bread) * c.has;
  const tip = Math.random() < R.tipChance(S);
  if (tip) pay = Math.round(pay * 1.2);
  S.gold += pay;
  S.stats.earned += pay;
  S.stats.sold += c.has;
  S.stats.served++;
  emit('progress', 'sell', c.has);
  world.queue.shift();
  c.state = 'leave';
  c.mood = 'happy';
  world.pulse.counter = 0.25;
  fxText(c.x, c.y - 150, `+${pay}${tip ? ' 팁!' : ''}`, '#e09a1f');
  for (let k = 0; k < Math.min(5, 1 + Math.floor(pay / 25)); k++) {
    fxFly('coin', { x: c.x + rand(-20, 20), y: c.y - 110 }, HUD_GOLD, 30, k * 0.06);
  }
  fxHearts(c.x, c.y - 130, 1);
  sfx.coin();
}

export function upgradeStation(st) {
  const cost = R.upgradeCost(S, st);
  if (S.stations[st] >= R.stationCap(S) || S.gold < cost) { sfx.no(); return false; }
  S.gold -= cost;
  S.stations[st]++;
  while (S.ovenSlots.length < R.ovenSlots(S.stations.oven)) S.ovenSlots.push(null);
  world.pulse[st] = 0.4;
  const p = ST[st];
  fxSparkle(p.x, p.y - p.h / 2, 10);
  fxText(p.x, p.y - p.h - 20, 'LEVEL UP!', '#e0803c');
  sfx.ding();
  saveState();
  return true;
}

export function unlockBread(id) {
  const bread = BREAD_BY_ID[id];
  if (S.breads[id].unlocked || S.gold < bread.unlock) { sfx.no(); return false; }
  S.gold -= bread.unlock;
  S.breads[id].unlocked = true;
  const p = slotPos(BREADS.indexOf(bread));
  fxSparkle(p.x, p.y - 30, 10);
  sfx.ding();
  saveState();
  return true;
}

export function hireStaff(id) {
  const def = STAFF_BY_ID[id];
  if (S.staff[id] || S.gold < def.cost) { sfx.no(); return false; }
  S.gold -= def.cost;
  S.staff[id] = true;
  addStaffActor(id);
  const a = world.staff[id];
  fxSparkle(a.x, a.y - 60, 12);
  say(a, '잘 부탁해요!', 2.5);
  sfx.meow();
  saveState();
  return true;
}

export function levelUpStaff(id) {
  const def = STAFF_BY_ID[id], cost = R.staffLvCost(S, def);
  if (!S.staff[id] || S.staffLv[id] >= R.STAFF_MAX_LV || S.gold < cost) { sfx.no(); return false; }
  S.gold -= cost;
  S.staffLv[id]++;
  const a = world.staff[id];
  a.hop = 0.3;
  fxSparkle(a.x, a.y - 70, 10);
  fxText(a.x, a.y - 160, 'LEVEL UP!', '#e0803c');
  sfx.ding();
  saveState();
  return true;
}

// ───────── 캣타워 ─────────
export function buyTower() {
  if (S.tower || S.gold < R.TOWER_COST) { sfx.no(); return false; }
  S.gold -= R.TOWER_COST;
  S.tower = true;
  fxSparkle(ST.tower.x, ST.tower.y - 110, 14);
  spinProp('cattower');
  sfx.ding();
  saveState();
  return true;
}

export const perchPos = () => {
  const p = propPerch('cattower') || { dx: -22, dy: -196 };
  return { x: ST.tower.x + p.dx, y: ST.tower.y + p.dy };
};

export function tapTower() {
  spinProp('cattower');
  sfx.tap();
  const c = world.cat;
  if (c.state === 'nap') { wakeCat(); say(c, '으냥?!', 1.5); }
  else if (c.state !== 'toTower') { c.state = 'toTower'; say(c, '올라가 볼까~', 1.5); }
}

function wakeCat() {
  const c = world.cat;
  c.state = 'idle'; c.t = 0.6; c.sortY = null; c.hop = 0.3;
  c.x = ST.tower.x - 100; c.y = 672;
}

// ───────── 내 고양이 육성 ─────────
export function regenMood() {
  const c = S.cat, now = Date.now();
  const lost = Math.floor((now - c.moodAt) / (R.MOOD_DECAY_SEC * 1000));
  if (lost > 0) { c.mood = Math.max(0, c.mood - lost); c.moodAt += lost * R.MOOD_DECAY_SEC * 1000; }
}
export function addMood(n) { regenMood(); S.cat.mood = Math.max(0, Math.min(100, S.cat.mood + n)); }

/** 내 고양이가 물어 온 선물 받기 */
export function collectGift() {
  const c = world.cat;
  if (!c.gift) return false;
  c.gift = 0;
  const gold = R.giftGold(S);
  S.gold += gold; S.stats.earned += gold;
  addLove(3);
  c.hop = 0.3;
  fxText(c.x, c.y - 190, `선물! +${gold}`, '#e09a1f');
  for (let k = 0; k < 5; k++) fxFly('coin', { x: c.x + rand(-25, 25), y: c.y - 150 }, HUD_GOLD, 30, k * 0.06);
  fxHearts(c.x, c.y - 150, 3);
  sfx.coin();
  return true;
}

export function regenPetEnergy() {
  const c = S.cat, now = Date.now();
  if (c.petEnergy >= R.PET_ENERGY_MAX) { c.petEnergyAt = now; return; }
  const gained = Math.floor((now - c.petEnergyAt) / (R.PET_ENERGY_REGEN_SEC * 1000));
  if (gained > 0) {
    c.petEnergy = Math.min(R.PET_ENERGY_MAX, c.petEnergy + gained);
    c.petEnergyAt += gained * R.PET_ENERGY_REGEN_SEC * 1000;
  }
}

export function addLove(n) {
  const c = S.cat;
  if (c.level >= R.CAT_MAX_LV) return false;
  const before = c.level;
  c.love += Math.round(n * R.moodLoveMult(S));
  let leveled = false;
  while (c.level < R.CAT_MAX_LV && c.love >= R.loveNeed(c.level)) {
    c.love -= R.loveNeed(c.level);
    c.level++;
    leveled = true;
  }
  if (c.level >= R.CAT_MAX_LV) c.love = 0;
  if (leveled) {
    sfx.ding();
    const acc = ACCESSORIES.filter((a) => a.needLv > before && a.needLv <= c.level).pop();
    emit('catLevel', c.level, acc);
  }
  return leveled;
}

export function petCat() {
  regenPetEnergy();
  if (S.cat.petEnergy <= 0) return false;
  if (S.cat.petEnergy >= R.PET_ENERGY_MAX) S.cat.petEnergyAt = Date.now();
  S.cat.petEnergy--;
  emit('progress', 'pet', 1);
  addMood(2);
  addLove(R.PET_LOVE);
  return true;
}

export function giveTreat(treat) {
  if (S.gold < treat.cost) { sfx.no(); return false; }
  S.gold -= treat.cost;
  addMood(treat.mood);
  addLove(treat.love);
  sfx.meow();
  return true;
}

export const accessoryUnlocked = (a) => (a.iap ? !!S.iap[a.iap] : S.cat.level >= a.needLv);

function checkCards() {
  for (const card of CARDS) {
    if (!S.cards[card.id] && card.cond(S)) {
      S.cards[card.id] = Date.now();
      emit('card', card);
    }
  }
}

// ───────── 업데이트 ─────────
function moveTo(a, tx, ty, speed, dt) {
  const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
  if (d < 2) { a.x = tx; a.y = ty; a.moving = false; return true; }
  const step = Math.min(d, speed * dt);
  a.x += (dx / d) * step;
  a.y += (dy / d) * step;
  if (Math.abs(dx) > 1) a.dir = dx > 0 ? 1 : -1;
  a.moving = true;
  a.walkT += dt;
  return false;
}

function spawnCustomer() {
  const un = R.unlockedBreads(S);
  const stocked = un.filter((b) => S.breads[b.id].stock > 0);
  const want = (stocked.length && Math.random() < 0.7 ? pick(stocked) : pick(un)).id;
  const idx = BREADS.findIndex((b) => b.id === want);
  const p = slotPos(idx);
  world.customers.push(actor(DOOR_X, rand(590, 615), {
    kind: pick(CUSTOMERS).id, state: 'toShelf', want, qty: Math.random() < 0.35 ? 2 : 1, has: 0,
    patience: rand(14, 20), tx: p.x + rand(-34, 34), ty: rand(578, 600), dir: -1, mood: null, ready: false, payT: 0, t: 0,
  }));
}

function updateCustomer(c, dt) {
  switch (c.state) {
    case 'toShelf':
      if (moveTo(c, c.tx, c.ty, 120, dt)) { c.state = 'browse'; c.t = 0.5; }
      break;
    case 'browse': {
      c.t -= dt;
      if (c.t > 0) break;
      const b = S.breads[c.want];
      if (!c.has && b.stock > 0) {
        c.has = Math.min(c.qty, b.stock);
        b.stock -= c.has;
        c.hop = 0.3;
        sfx.pop();
      }
      if (c.has) {
        if (world.queue.length < R.QUEUE_MAX) { world.queue.push(c); c.state = 'queue'; }
      } else {
        c.patience -= dt;
        if (c.patience <= 0) { c.state = 'leave'; c.mood = 'sad'; S.stats.lost++; }
      }
      break;
    }
    case 'queue': {
      const i = world.queue.indexOf(c), p = queuePos(i);
      const arrived = moveTo(c, p.x, p.y, 130, dt);
      c.ready = arrived && i === 0;
      if (arrived) c.dir = 1;
      if (c.ready && S.staff.calico) {
        c.payT += dt;
        if (c.payT >= R.cashierTime(S)) doCheckout(c);
      }
      break;
    }
    case 'leave':
      if (moveTo(c, DOOR_X + 20, c.y < 600 ? 600 : c.y, 150, dt)) c.gone = true;
      break;
  }
}

// 초코: 다 구워진 빵을 진열대로 나르고, 빈 오븐에 부족한 빵을 굽는다
function updateChoco(a, dt) {
  const ovenAt = { x: ST.oven.x + 40, y: 550 };
  switch (a.state) {
    case 'idle': {
      a.t -= dt;
      if (ovenHasDone()) { a.state = 'toOvenCollect'; break; }
      if (a.t <= 0 && pickBakeTarget()) { a.state = 'toOvenBake'; break; }
      moveTo(a, a.home[0], a.home[1], 110, dt);
      break;
    }
    case 'toOvenCollect':
      if (moveTo(a, ovenAt.x, ovenAt.y, R.chocoSpeed(S), dt)) {
        const done = takeDoneSlots();
        if (!done.length) { a.state = 'idle'; break; }
        a.carry = done;
        world.pulse.oven = 0.2;
        a.state = 'toShelf';
      }
      break;
    case 'toShelf': {
      const d = a.carry[0];
      const p = slotPos(BREADS.findIndex((b) => b.id === d.breadId));
      if (moveTo(a, p.x, 548, R.chocoSpeed(S), dt)) {
        if (Math.random() < R.chocoBonus(S)) { d.count++; say(a, '덤이야!', 1.2); }
        S.breads[d.breadId].stock += d.count;
        world.pulse.shelf = 0.15;
        fxText(p.x, p.y - 70, `+${d.count}`, '#c98a3c');
        a.carry.shift();
        if (!a.carry.length) { a.carry = null; a.state = 'idle'; a.t = 0.3; }
      }
      break;
    }
    case 'toOvenBake':
      if (moveTo(a, ovenAt.x, ovenAt.y, R.chocoSpeed(S), dt)) {
        const b = pickBakeTarget();
        if (b) startBake(b.id);
        a.state = 'idle';
        a.t = 0.8;
      }
      break;
  }
}

// 진열대가 가장 비어 있는 빵부터
function pickBakeTarget() {
  const cap = R.shelfCap(S.stations.shelf);
  const cands = R.unlockedBreads(S).filter((b) => !bakeBlock(b));
  if (!cands.length) return null;
  const fill = (b) => (S.breads[b.id].stock + S.ovenSlots.reduce((n, s) => n + (s && s.breadId === b.id ? s.count : 0), 0)) / cap;
  return cands.sort((x, y) => fill(x) - fill(y) || y.price - x.price)[0];
}

function updateMilk(a, dt) {
  a.t -= dt;
  if (a.state === 'idle' && a.t <= 0) { a.state = 'walk'; a.tx = rand(70, 240); }
  if (a.state === 'walk' && moveTo(a, a.tx, a.home[1], 70, dt)) {
    a.state = 'idle';
    a.t = rand(1.5, 3);
    if (S.ingredients < R.pantryCap(S.stations.pantry)) { a.hop = 0.3; world.pulse.pantry = 0.2; }
  }
}

function updateMyCat(a, dt) {
  a.t -= dt;
  const mood = S.cat.mood;
  // 선물: 기분이 괜찮으면 가끔 골드를 물어 온다 (탭해서 받기)
  if (a.gift > 0) a.gift = Math.max(0, a.gift - dt);
  if ((world.giftT -= dt) <= 0) {
    world.giftT = rand(75, 120);
    if (mood >= 40 && !a.gift && a.state !== 'nap') { a.gift = 60; say(a, '선물 가져왔어!', 2.5); }
  }
  if (a.state === 'idle' && a.t <= 0) {
    if (S.tower && !a.gift && Math.random() < 0.25) { a.state = 'toTower'; return; }
    a.state = 'walk';
    a.tx = rand(170, 1080);
    a.ty = rand(655, 690);
  } else if (a.state === 'walk' && moveTo(a, a.tx, a.ty, mood < 30 ? 50 : 80, dt)) {
    a.state = 'idle';
    a.t = rand(2, 5);
    if (Math.random() < 0.4) {
      say(a, mood < 30 ? pick(['심심해…', '놀아줘…']) : pick(['야옹~', '빵 냄새 좋아!', '쓰담쓰담 해줘', '오늘도 화이팅!']), 2);
    }
  } else if (a.state === 'toTower' && moveTo(a, ST.tower.x - 100, 672, 95, dt)) {
    const p = perchPos();
    a.state = 'nap'; a.t = rand(14, 22); a.napT = 0;
    a.x = p.x; a.y = p.y; a.sortY = ST.tower.y + 1; a.hop = 0.3; a.dir = 1;
  } else if (a.state === 'nap') {
    if ((a.napT += dt) >= 2) { a.napT = 0; addMood(1); } // 낮잠은 기분을 회복시킨다
    if (a.t <= 0) wakeCat();
  }
}

function updateHint() {
  const t = S.tutorial;
  if (t === 0 && S.ingredients >= R.bakeCost(S, BREADS[0])) S.tutorial = 1;
  if (S.tutorial === 1 && S.ovenSlots.some((s) => s)) S.tutorial = 2;
  if (S.tutorial === 2 && (S.breads.cheese_bread.stock > 0 || S.stats.sold > 0)) S.tutorial = 3;
  if (S.tutorial === 3 && S.stats.served > 0) { S.tutorial = 4; emit('toast', '게시판에서 고양이 직원을 모집해 보세요!'); }
  const at = (st, text) => ({ x: ST[st].x, y: ST[st].y - ST[st].h - 50, text });
  world.hint = [
    at('pantry', '재료 창고를 톡톡!'),
    at('oven', '오븐을 눌러 빵을 구워요'),
    ovenHasDone() ? at('oven', '다 구워졌어요! 오븐을 톡!') : null,
    world.queue[0]?.ready ? { x: world.queue[0].x, y: world.queue[0].y - 215, text: '손님을 톡! 계산해요' } : null,
  ][S.tutorial] || null;
}

let cardT = 0;
export function update(dt) {
  world.time += dt;
  advanceDay(dt);
  for (const k in world.pulse) world.pulse[k] = Math.max(0, world.pulse[k] - dt);

  // 재료 자동 생산
  const cap = R.pantryCap(S.stations.pantry);
  if (S.ingredients < cap) S.ingredients = Math.min(cap, S.ingredients + R.autoRate(S) * dt);

  // 오븐
  for (const s of S.ovenSlots) {
    if (s && s.remain > 0) {
      s.remain -= dt;
      if (s.remain <= 0) { s.remain = 0; sfx.ding(); }
    }
  }

  // 손님
  world.spawnT -= dt;
  if (world.spawnT <= 0) {
    if (world.customers.length < R.maxCustomers(S)) spawnCustomer();
    world.spawnT = R.spawnInterval(S) * rand(0.7, 1.3);
  }
  world.customers.forEach((c) => updateCustomer(c, dt));
  world.customers = world.customers.filter((c) => !c.gone);

  // 직원 / 내 고양이
  if (world.staff.choco) updateChoco(world.staff.choco, dt);
  if (world.staff.milk) updateMilk(world.staff.milk, dt);
  updateMyCat(world.cat, dt);
  for (const a of [...world.customers, ...Object.values(world.staff), ...Object.values(world.helpers), world.cat]) {
    a.hop = Math.max(0, a.hop - dt);
    if (a.bubbleT > 0 && (a.bubbleT -= dt) <= 0) a.bubble = null;
    if (!a.moving) a.walkT += dt * 0.4;
  }

  // fx
  for (const f of world.fx) {
    f.t += dt;
    if (f.t >= f.life && f.onDone) { f.onDone(); f.onDone = null; }
  }
  world.fx = world.fx.filter((f) => f.t < f.life);

  updateHint();
  if ((cardT -= dt) <= 0) { cardT = 1; regenPetEnergy(); regenMood(); checkCards(); }
}

/** 오프라인 진행 처리. 받을 골드(0 이면 팝업 없음)와 경과 초를 반환 */
export function applyOffline() {
  const sec = Math.min(R.OFFLINE_MAX_SEC, Math.max(0, (Date.now() - S.lastSeen) / 1000));
  // 자리를 비운 동안 오븐은 다 구워지고 재료는 찬다
  S.ovenSlots.forEach((s) => { if (s) s.remain = Math.max(0, s.remain - sec); });
  S.ingredients = Math.min(R.pantryCap(S.stations.pantry), S.ingredients + R.autoRate(S) * sec);
  regenMood();
  if (sec < R.OFFLINE_MIN_SEC || !S.cat.name) return { gold: 0, sec };
  const gold = Math.floor(R.offlineRate(S) * sec);
  const un = R.unlockedBreads(S);
  const avg = un.reduce((a, b) => a + R.priceOf(S, b), 0) / un.length;
  const sold = Math.floor(gold / avg);
  S.stats.sold += sold;
  // 캣타워가 있으면 낮잠 자며 기분을 유지하고 호감도도 조금 오른다
  let love = 0;
  if (S.tower) {
    love = Math.min(60, Math.floor(sec / 600) * 2);
    S.cat.mood = Math.max(S.cat.mood, 50);
    if (love) addLove(love);
  }
  return { gold, sec, sold, love, staff: R.staffCount(S) };
}

export function tapActor(a) {
  a.hop = 0.3;
  sfx.tap();
}
export { say };
