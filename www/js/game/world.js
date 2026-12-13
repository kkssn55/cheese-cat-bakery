// 베이커리 시뮬레이션: 손님/직원/내 고양이의 움직임과 코어 루프(재료→굽기→판매) 로직.
// 렌더링은 render.js, 입력은 input.js 가 담당하고 여기는 상태만 바꾼다.
import { S, saveState } from '../core/state.js';
import { emit } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import * as R from '../core/rules.js';
import { BREADS, BREAD_BY_ID, INGREDIENTS } from '../data/breads.js';
import { currentGoal } from '../data/goals.js';
import { STAFF, STAFF_BY_ID } from '../data/staff.js';
import { CUSTOMERS, CUSTOMER_BY_ID, DEX_GEMS, SECRET_CHANCE } from '../data/customers.js';
import { UNLOCK_AT } from '../data/goals.js';
import { MINI_COST, AD_LIMIT, FLYER_GOAL, FLYER_SHOW_SEC } from '../data/meta.js';
import { CARDS, ACCESSORIES } from '../data/cat.js';
import { HELPERS, HELPER_BY_ID } from '../data/meta.js';
import { advanceDay, dayState } from './daynight.js';
import { spinProp, propPerch } from './props3d.js';
import { ST, BADGE, slotPos, ovenSlotPos, queuePos, BROWSE_SPOTS, WALK_Y, ENTER_Y, LEAVE_Y, CUST_H, CAT_ZONE, binPos, OVEN_DOOR, doorX, HUD_GOLD, catFloorMax } from './layout.js';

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
  pulse: { pantry: 0, oven: 0, shelf: 0, counter: 0, board: 0, flour: 0, milk: 0, egg: 0 }, // 탭 시 통통 튀는 연출 타이머
  need: {},       // 모자란 재료 { flour: 남은 표시 시간 } (재료 창고 칸이 깜빡인다)
  spawnT: 2,
  combo: { n: 0, t: 0 }, // 연속 계산 콤보: 단계 / 남은 시간
  rush: false,    // 붐비는 시간대인지 (알림용)
  giftT: 45,
  flyer: 0, flyerT: 150, // 희귀 손님 초대 전단지(선택형 보상 광고): 남은 표시 시간 / 다음 등장까지
  playT: 70,      // 내 고양이가 다음에 놀자고 조를 때까지      // 내 고양이가 다음 선물을 가져올 때까지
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
  world.combo = { n: 0, t: 0 };
  world.fx.length = 0;
  world.staff = {};
  STAFF.forEach((s) => { if (S.staff[s.id]) addStaffActor(s.id); });
  world.helpers = {};
  HELPERS.forEach((d) => { if (S.helpers[d.id]) addHelperActor(d.id); });
  const cy = Math.min(665, catFloorMax());
  world.cat = actor(400, cy, { state: 'idle', t: 1, tx: 400, ty: cy });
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
export function fxText(x, y, text, color = '#8a5a3c', size = 26) {
  world.fx.push({ type: 'text', x, y, text, color, size, t: 0, life: 1.1 });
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
/** 재료 창고의 한 칸을 탭: 그 재료를 모은다 */
export function tapPantry(kind = 'flour') {
  const cap = R.pantryCap(S.stations.pantry), p = binPos(INGREDIENTS.findIndex((g) => g.id === kind));
  world.pulse[kind] = 0.25;
  if (S.ing[kind] >= cap) { fxText(p.x + 40, p.y - 50, '가득!', '#d9776a', 20); return; }
  const gain = Math.min(R.tapGain(S.stations.pantry), cap - S.ing[kind]);
  S.ing[kind] += gain;
  delete world.need[kind];
  fxText(p.x + 56 + rand(-8, 8), p.y - 50, `+${gain}`, '#c98a3c', 22);
  sfx.tap();
}

/** 굽기 시작 가능 여부. 불가하면 사유 문자열, 가능하면 null */
export function bakeBlock(bread) {
  if (S.ovenSlots.every((s) => s) && S.bakeQueue.length >= R.BAKE_QUEUE_MAX) return '오븐 예약이 꽉 찼어요';
  if (R.lacking(S, bread).length) return '재료가 부족해요';
  if (S.breads[bread.id].stock + pendingOf(bread.id) >= R.shelfCap(S.stations.shelf)) return '진열대가 가득해요';
  return null;
}

/** 굽는 중 + 예약된 빵 개수 */
export const pendingOf = (id) => S.ovenSlots.reduce((a, s) => a + (s && s.breadId === id ? s.count : 0), 0)
  + S.bakeQueue.reduce((a, q) => a + (q.breadId === id ? q.count : 0), 0);
/** 그 빵을 사려고 기다리는 손님이 원하는 개수 (아직 빵을 못 집은 손님) */
export const demandOf = (id) => world.customers.reduce((a, c) => a + (!c.has && c.state !== 'leave' && c.want === id ? c.qty : 0), 0);
/** 지금 구워야 하는 빵인가: 기다리는 손님이 있는데 진열된 빵 + 굽는 빵으로는 모자란다 */
export const needsBake = (id) => demandOf(id) > S.breads[id].stock + pendingOf(id);

function putInOven(i, breadId, count) {
  const total = R.bakeTime(S, BREAD_BY_ID[breadId]);
  S.ovenSlots[i] = { breadId, count, remain: total, total, doneT: 0 };
  world.pulse.oven = 0.25;
}

/** 모자란 재료 칸을 잠깐 깜빡여 알려 준다 */
export function flagLacking(bread) {
  R.lacking(S, bread).forEach((k) => { world.need[k] = 3; world.pulse[k] = 0.25; });
  sfx.no();
}

export function startBake(breadId) {
  const bread = BREAD_BY_ID[breadId];
  if (bakeBlock(bread)) return false;
  const i = S.ovenSlots.findIndex((s) => !s);
  // 재료가 창고에서 오븐으로 날아 들어간다
  let k = 0;
  for (const [kind, n] of Object.entries(R.bakeNeeds(S, bread))) {
    S.ing[kind] -= n;
    const from = binPos(INGREDIENTS.findIndex((g) => g.id === kind));
    for (let j = 0; j < Math.min(n, 3); j++) fxFly('ing_' + kind, { x: from.x, y: from.y - 28 }, OVEN_DOOR, 46, 0.09 * k++);
  }
  // 빈 칸이 있으면 바로 굽고, 없으면 예약해 두었다가 칸이 비는 대로 들어간다
  if (i >= 0) putInOven(i, breadId, R.ovenBatch(S.stations.oven));
  else S.bakeQueue.push({ breadId, count: R.ovenBatch(S.stations.oven) });
  S.stats.baked++;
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

/** 진열대의 빵을 탭: 메뉴를 열지 않고 그 빵을 바로 굽는다(오븐이 차 있으면 예약). 안 되면 이유를 그 자리에 알려 준다 */
export function quickBake(breadId) {
  const bread = BREAD_BY_ID[breadId], p = slotPos(BREADS.indexOf(bread));
  const block = bakeBlock(bread);
  world.pulse.shelf = 0.2;
  if (block) {
    if (R.lacking(S, bread).length) flagLacking(bread); else sfx.no();
    fxText(p.x, p.y - 96, block, '#d9776a', 22);
    return false;
  }
  const queued = S.ovenSlots.every((s) => s);
  startBake(breadId);
  S.tips.quick = true;
  fxText(p.x, p.y - 96, queued ? '굽기 예약!' : '굽기 시작!', '#c98a3c', 22);
  return true;
}

/** 다 구워진 빵을 진열대로. fresh = 플레이어가 갓 구웠을 때 직접 꺼냄 → 덤 +1 */
function shelveDone(done, byPlayer) {
  const n = S.ovenSlots.length;
  done.forEach((d) => {
    const from = ovenSlotPos(d.i, n);
    const idx = BREADS.findIndex((b) => b.id === d.breadId);
    const to = slotPos(idx);
    const room = R.shelfCap(S.stations.shelf) - S.breads[d.breadId].stock - d.count;
    if (byPlayer && (d.doneT || 0) < R.FRESH_SEC && room > 0) { // 갓 구운 덤
      d.count++;
      fxText(from.x, from.y - 46, '갓 구운 덤 +1', '#e09a1f', 24);
      fxSparkle(from.x, from.y, 6);
    }
    for (let k = 0; k < d.count; k++) {
      fxFly(d.breadId, from, { x: to.x, y: to.y - 30 }, 60, k * 0.07, () => { S.breads[d.breadId].stock++; if (!S.stats.shelved++) world.spawnT = 0.6; world.pulse.shelf = 0.15; }); // 첫 진열 직후 첫 손님이 온다
    }
  });
  world.pulse.oven = 0.25;
}

/** 플레이어가 오븐을 탭: 다 구워진 빵을 꺼내 진열한다 */
export function collectOven() {
  const done = takeDoneSlots();
  if (!done.length) return false;
  shelveDone(done, true);
  sfx.ding();
  return true;
}

/** 오븐 진행: 굽기 → 다 되면 잠깐 기다렸다가(갓 구운 덤 기회) 알아서 진열 → 빈 칸에는 예약한 빵이 들어간다 */
function updateOven(dt) {
  S.ovenSlots.forEach((s, i) => {
    if (!s) return;
    if (s.remain > 0) {
      s.remain -= dt;
      if (s.remain <= 0) { s.remain = 0; s.doneT = 0; sfx.ding(); }
    } else {
      s.doneT = (s.doneT || 0) + dt;
      // 초코가 있으면 초코가 날라 준다. 없으면 빵이 알아서 진열대로 간다 (오븐 칸이 막히지 않게)
      if (s.doneT >= R.FRESH_SEC && !S.staff.choco) { S.ovenSlots[i] = null; shelveDone([{ ...s, i }], false); }
    }
  });
  while (S.bakeQueue.length && S.ovenSlots.some((s) => !s)) {
    const q = S.bakeQueue.shift();
    putInOven(S.ovenSlots.findIndex((s) => !s), q.breadId, q.count);
  }
}
/** 꺼낼 때가 지난 빵이 있는가 (초코가 나르러 간다. 그 전까지는 플레이어가 덤을 받을 기회) */
const ovenHasStale = () => S.ovenSlots.some((s) => s && s.remain <= 0 && (s.doneT || 0) >= R.FRESH_SEC);

export function checkoutFront() {
  const c = world.queue[0];
  if (!c || !c.ready) return false;
  doCheckout(c, true);
  return true;
}

/** byPlayer: 플레이어가 직접 계산 → 연달아 하면 콤보가 쌓여 값을 더 받는다 (삼색이가 계산하면 콤보는 그대로) */
function doCheckout(c, byPlayer = false) {
  const bread = BREAD_BY_ID[c.want];
  let pay = R.priceOf(S, bread) * c.has;
  let combo = 0;
  if (byPlayer) {
    const k = world.combo;
    k.n = k.t > 0 ? k.n + 1 : 1;
    k.t = R.COMBO_SEC;
    combo = k.n;
    pay = Math.round(pay * (1 + R.comboBonus(k.n)));
  }
  if (c.big) pay = Math.round(pay * R.BIG_ORDER.pay); // 큰 주문을 다 채워 줬다
  const who = CUSTOMER_BY_ID[c.kind];
  const tip = !who.pay && Math.random() < R.tipChance(S) + (c.greeted ? R.GREET.tip : 0);
  if (tip) pay = Math.round(pay * 1.2);
  if (who.pay) pay *= who.pay; // 비밀 고양이는 통 크게 낸다
  if (!S.dex[c.kind]) { // 도감 첫 등록
    const gems = who.secret ? DEX_GEMS.secret : DEX_GEMS.normal;
    S.gems += gems;
    emit('dex', who, gems);
    fxSparkle(c.x, c.y - 90, 12);
  }
  S.dex[c.kind] = (S.dex[c.kind] || 0) + 1;
  S.gold += pay;
  S.stats.earned += pay;
  S.stats.sold += c.has;
  S.stats.served++;
  emit('progress', 'sell', c.has);
  world.queue.shift();
  c.state = 'leave';
  c.mood = 'happy';
  world.pulse.counter = 0.25;
  fxText(c.x, c.y - 150, `+${pay}${who.pay ? ` ×${who.pay}!` : c.big ? ' 큰 주문!' : tip ? ' 팁!' : ''}`, '#e09a1f', 34);
  if (combo >= 2) { fxText(c.x, c.y - 190, `콤보 ×${Math.min(combo, R.COMBO_MAX)}`, '#e0806c', 26 + Math.min(combo, R.COMBO_MAX) * 2); fxSparkle(c.x, c.y - 120, 3 + combo); }
  if (c.big) fxSparkle(c.x, c.y - 100, 10);
  giveHeart(c);
  for (let k = 0; k < Math.min(5, 1 + Math.floor(pay / 25)); k++) {
    fxFly('coin', { x: c.x + rand(-20, 20), y: c.y - 110 }, HUD_GOLD, 30, k * 0.06);
  }
  fxHearts(c.x, c.y - 130, 1);
  sfx.coin();
}

/** 손님이 행복해하면 하트 하나가 내 고양이에게 날아가 쌓인다 (쓰다듬기에 쓴다) */
function giveHeart(c) {
  const cat = world.cat;
  fxFly('heart', { x: c.x, y: c.y - 130 }, { x: cat.x, y: cat.y - 110 }, 46, 0.25, () => {
    if (S.cat.petEnergy < R.PET_ENERGY_MAX) S.cat.petEnergy++;
    cat.hop = 0.3;
    if (S.cat.petEnergy >= R.PET_ENERGY_MAX && cat.state !== 'nap') say(cat, '쓰다듬어 줘 ♥', 3);
  });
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

/** 하트는 시간으로 차지 않는다 (손님이 준다). 예전 호출부 호환용 */
export function regenPetEnergy() {}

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
    if (acc) c.accessory = acc.id; // 새로 받은 꾸미기를 바로 달아 준다 (성장이 눈에 보이게)
    emit('catLevel', c.level, acc);
  }
  return leveled;
}

export function petCat() {
  if (S.cat.petEnergy <= 0) return false;
  S.cat.petEnergy--;
  S.stats.pets++;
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

/** 지금 조건이 맞는 손님 중에서 고른다. 비밀 고양이는 조건이 맞아도 가끔만 온다 (한 번에 한 마리) */
function pickCustomer() {
  const env = { night: dayState().isNight };
  const ok = CUSTOMERS.filter((c) => !c.cond || c.cond(S, env));
  const secrets = ok.filter((c) => c.secret && !world.customers.some((o) => o.kind === c.id));
  if (secrets.length && Math.random() < SECRET_CHANCE) return pick(secrets).id;
  return pick(ok.filter((c) => !c.secret)).id;
}

// ── 손님 간격 유지 ──
// 서 있는 자리(진열대 앞 칸 · 계산 줄 칸)는 손님마다 하나씩 배정하고,
// 걸어가는 동안에는 가까운 손님을 옆으로 살짝 비켜 간다(separation).
const SEP_RX = 70, SEP_RY = 24, SEP_SPEED = 70; // 발밑 타원 반경(가로·세로), 비켜 가는 최대 속도
let customerSeq = 0;

/** 원하는 빵 앞에서 가장 가까운 빈 칸. 모두 찼으면 null (문 쪽 줄 끝에서 기다린다) */
function freeBrowseSpot(x) {
  const used = new Set(world.customers.map((c) => c.spot));
  let best = null, bestCost = Infinity;
  BROWSE_SPOTS.forEach((sp, i) => {
    const cost = Math.abs(sp.x - x) + sp.row * 70;
    if (!used.has(i) && cost < bestCost) { best = i; bestCost = cost; }
  });
  return best;
}

/** 걸어가는 손님 c 를 주변 손님에게서 밀어낸다. 목표 쪽 전진은 막지 않고(뒤로 미는 힘은 옆으로 돌린다),
 *  목표에 가까워지면 힘을 줄여 떨림 없이 제자리에 도착하게 한다. 서 있는 손님은 밀리지 않는다. */
function separate(c, tx, ty, dt) {
  const gx = tx - c.x, gy = ty - c.y, d = Math.hypot(gx, gy);
  let px = 0, py = 0;
  if (d >= 2) {
    for (const o of world.customers) {
      if (o === c || o.gone) continue;
      const ex = (c.x - o.x) / SEP_RX, ey = (c.y - o.y) / SEP_RY, e = Math.hypot(ex, ey);
      if (e >= 1) continue;
      const side = c.id < o.id ? -1 : 1; // 정면으로 마주치면 서로 반대쪽으로 비킨다
      const nx = e < 0.05 ? 0 : ex / e, ny = Math.abs(ey) < 0.1 ? side * 0.7 : ey / e;
      px += nx * (1 - e); py += ny * (1 - e);
    }
    const ux = gx / d, uy = gy / d, along = px * ux + py * uy;
    if (along < 0) { // 뒤로 밀리는 만큼은 옆으로 돌려서 돌아 지나간다
      px -= along * ux; py -= along * uy;
      const s = (px * -uy + py * ux) >= 0 ? 1 : -1;
      px += -uy * s * -along; py += ux * s * -along;
    }
    const m = Math.hypot(px, py), fade = Math.max(0, Math.min(1, (d - 6) / 48));
    const k = (m > 1 ? 1 / m : 1) * SEP_SPEED * fade;
    px *= k; py *= k;
  }
  const a = Math.min(1, dt * 10); // 부드럽게 따라가 떨림을 없앤다
  c.sx += (px - c.sx) * a; c.sy += (py - c.sy) * a;
  if (d < 2) { c.sx = c.sy = 0; return; }
  c.x += c.sx * dt;
  c.y = Math.max(WALK_Y[0], Math.min(WALK_Y[1], c.y + c.sy * dt));
}

/** 손님끼리 비켜 가며 걷기 */
function walkTo(c, tx, ty, speed, dt) {
  separate(c, tx, ty, dt);
  return moveTo(c, tx, ty, speed, dt);
}

export function spawnCustomer(forceKind) { // forceKind: 테스트용
  const un = R.unlockedBreads(S);
  const stocked = un.filter((b) => S.breads[b.id].stock > 0);
  const want = (stocked.length && Math.random() < 0.7 ? pick(stocked) : pick(un)).id;
  const idx = BREADS.findIndex((b) => b.id === want);
  const spot = freeBrowseSpot(slotPos(idx).x);
  // 큰 주문 손님: 같은 빵을 여러 개 한꺼번에 사 간다. 다 채워 주면 값을 더 쳐 준다 (한 번에 한 명만)
  const big = !forceKind && S.stats.served >= R.BIG_ORDER.after && !world.customers.some((c) => c.big) && Math.random() < R.BIG_ORDER.chance;
  if (spot == null && !forceKind) return false; // 설 자리가 없으면 다음에 온다
  const p = spot == null ? { x: BROWSE_SPOTS[0].x - 92, y: BROWSE_SPOTS[0].y } : BROWSE_SPOTS[spot];
  // 문밖 스폰 지점에 다른 손님이 있으면 그 뒤에서 들어온다
  let x = doorX();
  const y = rand(ENTER_Y[0], ENTER_Y[1]);
  while (world.customers.some((o) => Math.abs(o.x - x) < 90 && Math.abs(o.y - y) < 40)) x += 90;
  world.customers.push(actor(x, y, {
    id: ++customerSeq, kind: forceKind || pickCustomer(), state: 'toShelf', want, qty: big ? R.bigOrderQty(S) : Math.random() < 0.35 ? 2 : 1, has: 0, big,
    patience: big ? rand(...R.BIG_ORDER.patience) : rand(14, 20), spot, tx: p.x, ty: p.y, dir: -1, mood: null, ready: false, payT: 0, t: 0, sx: 0, sy: 0,
  }));
  return true;
}

function updateCustomer(c, dt) {
  switch (c.state) {
    case 'toShelf':
      if (walkTo(c, c.tx, c.ty, 120, dt)) { c.state = 'browse'; c.t = 0.5; }
      break;
    case 'browse': {
      c.t -= dt;
      if (c.t > 0) break;
      const b = S.breads[c.want];
      if (!c.has && b.stock >= (c.big ? c.qty : 1)) { // 큰 주문은 한꺼번에 다 있어야 집는다
        c.has = Math.min(c.qty, b.stock);
        b.stock -= c.has;
        const sp = slotPos(BREADS.findIndex((x) => x.id === c.want));
        fxFly(c.want, { x: sp.x, y: sp.y - 30 }, { x: c.x, y: c.y - 50 }, 52);
        c.hop = 0.3;
        sfx.pop();
      }
      if (c.has) {
        if (world.queue.length < R.QUEUE_MAX) { world.queue.push(c); c.state = 'queue'; c.spot = null; } // 줄이 차 있으면 제자리에서 기다린다
      } else {
        c.patience -= dt;
        if (c.patience <= 0) { c.state = 'leave'; c.mood = 'sad'; c.spot = null; S.stats.lost++; }
        c.patience0 ??= c.patience + dt; // 말풍선의 인내심 막대 기준
      }
      break;
    }
    case 'queue': {
      const i = world.queue.indexOf(c), p = queuePos(i);
      const arrived = walkTo(c, p.x, p.y, 130, dt);
      c.ready = arrived && i === 0;
      if (arrived) c.dir = 1;
      if (c.ready && S.staff.calico) {
        c.payT += dt;
        if (c.payT >= R.cashierTime(S)) doCheckout(c, false);
      }
      break;
    }
    case 'leave':
      // 나가는 길은 들어오는 길과 계산 줄 사이 높이로 따로 둔다
      if (walkTo(c, doorX() + 20, LEAVE_Y, 150, dt)) c.gone = true;
      break;
  }
}

// 초코: 다 구워진 빵을 진열대로 나르고, 빈 오븐에 부족한 빵을 굽는다
function updateChoco(a, dt) {
  const ovenAt = { x: ST.oven.x + 40, y: 550 };
  switch (a.state) {
    case 'idle': {
      a.t -= dt;
      if (ovenHasStale()) { a.state = 'toOvenCollect'; break; }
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
  if (S.ovenSlots.every((s) => s)) return null; // 초코는 빈 칸에만 굽는다 (예약은 플레이어 몫)
  const cands = R.unlockedBreads(S).filter((b) => !bakeBlock(b));
  if (!cands.length) return null;
  const fill = (b) => (S.breads[b.id].stock + pendingOf(b.id)) / cap;
  return cands.sort((x, y) => needsBake(y.id) - needsBake(x.id) || fill(x) - fill(y) || y.price - x.price)[0]; // 손님이 기다리는 빵부터
}

function updateMilk(a, dt) {
  a.t -= dt;
  if (a.state === 'idle' && a.t <= 0) { a.state = 'walk'; a.tx = rand(70, 240); }
  if (a.state === 'walk' && moveTo(a, a.tx, a.home[1], 70, dt)) {
    a.state = 'idle';
    a.t = rand(1.5, 3);
    if (INGREDIENTS.some((g) => S.ing[g.id] < R.pantryCap(S.stations.pantry))) { a.hop = 0.3; world.pulse.pantry = 0.2; }
  }
}

function updateMyCat(a, dt) {
  a.t -= dt;
  const mood = S.cat.mood;
  // 선물: 기분이 괜찮으면 가끔 골드를 물어 온다 (탭해서 받기)
  if (a.gift > 0) a.gift = Math.max(0, a.gift - dt);
  // 말풍선 미니게임: 놀이가 열린 뒤, 행동력이 있으면 가끔 "놀자!" 말풍선을 띄운다
  if (a.play > 0) a.play = Math.max(0, a.play - dt);
  if ((world.playT -= dt) <= 0) {
    world.playT = rand(80, 130);
    if (S.goal.i >= UNLOCK_AT.mini && S.energy >= MINI_COST && !a.gift && !a.play && a.state !== 'nap') { a.play = 40; say(a, '같이 놀자!', 2.5); }
  }
  if ((world.giftT -= dt) <= 0) {
    world.giftT = rand(75, 120);
    if (mood >= 40 && !a.gift && a.state !== 'nap') { a.gift = 60; say(a, '선물 가져왔어!', 2.5); }
  }
  if (a.state === 'idle' && a.t <= 0) {
    if (S.tower && !a.gift && Math.random() < 0.25) { a.state = 'toTower'; return; }
    a.state = 'walk';
    a.tx = rand(CAT_ZONE[0], CAT_ZONE[1]); // 손님과 계산 줄을 가리지 않게 가게 왼쪽에서 논다
    const yMax = catFloorMax(); // 이름표가 화면 아래(홈 인디케이터)로 잘리지 않는 범위에서만 돌아다닌다
    a.ty = rand(yMax - 35, yMax);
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

// 안내: 지금 목표에 맞춰 "여기를 톡" 한 곳만 가리킨다. 루프를 익힌 뒤(목표 6개 이후)에는 띄우지 않는다.
function updateHint() {
  world.hint = null;
  if (S.goal.i < 6) goalHint();
  if (world.hint || S.goal.i < 3) return;
  // 한 번 해 보면 사라지는 안내: 빵을 톡 해서 바로 굽기 / 손님에게 인사하기
  if (!S.tips.quick) {
    const b = R.unlockedBreads(S).find((x) => needsBake(x.id) && !bakeBlock(x));
    if (b) { const p = slotPos(BREADS.indexOf(b)); world.hint = { x: p.x, y: p.y - 96, text: '빵을 톡! 바로 구워요', tx: p.x, ty: p.y - 40 }; return; }
  }
  if (!S.tips.greet && S.stats.served >= 3) {
    const c = world.customers.find((o) => !o.greeted && !o.moving && o.state === 'browse');
    if (c) world.hint = { x: c.x, y: c.y - CUST_H - 70, text: '손님을 톡! 인사해요', tx: c.x, ty: c.y - 50 };
  }
}

function goalHint() {
  const g = currentGoal(S);
  const at = (st, text) => ({ x: ST[st].x, y: ST[st].y - ST[st].h - 50, text, tx: ST[st].x, ty: ST[st].y - ST[st].h / 2 });
  const bin = (kind) => { const i = INGREDIENTS.findIndex((x) => x.id === kind), p = binPos(i); return { x: p.x - 30, y: p.y - 62, text: `${INGREDIENTS[i].name} 톡톡!`, tx: p.x - 20, ty: p.y - 28 }; };
  const front = world.queue[0];
  const sell = () => {
    if (front?.ready && !S.staff.calico) return { x: front.x, y: front.y - CUST_H - 70, text: '손님을 톡! 계산해요', tx: front.x, ty: front.y - 60 };
    if (ovenHasDone()) return at('oven', '다 구워졌어요! 톡');
    const cheese = BREADS[0];
    if (S.ovenSlots.some((s) => s) || S.breads[cheese.id].stock > 0) return null; // 굽는 중이거나 팔 빵이 있다 → 기다림
    const lack = R.lacking(S, cheese);
    return lack.length ? bin(lack[0]) : at('oven', '오븐을 톡! 빵을 구워요');
  };
  if (g.id === 'gather') world.hint = bin(S.ing.flour < 2 ? 'flour' : 'milk');
  else if (g.id === 'bake' || g.id === 'shelf' || g.id === 'sell3') world.hint = sell();
  else if (g.id === 'pet') world.hint = S.cat.petEnergy > 0 && world.cat.state !== 'nap' ? { x: world.cat.x, y: world.cat.y - 236, text: `${S.cat.name}를 톡! 쓰다듬어요`, tx: world.cat.x, ty: world.cat.y - 60 } : sell();
  else if (g.id === 'oven2') world.hint = S.gold >= R.upgradeCost(S, 'oven') ? { x: BADGE.oven.x, y: BADGE.oven.y - 40, text: '업그레이드!', tx: BADGE.oven.x, ty: BADGE.oven.y } : sell();
}

let cardT = 0;
/** 굽는 중인 빵을 모두 바로 완성 (보상 광고: 시간 단축) */
export function finishBaking() {
  let n = 0;
  while (S.bakeQueue.length && S.ovenSlots.some((s) => !s)) { const q = S.bakeQueue.shift(); putInOven(S.ovenSlots.findIndex((s) => !s), q.breadId, q.count); }
  S.ovenSlots.forEach((s) => { if (s && s.remain > 0) { s.remain = 0; n++; } });
  if (n) { fxSparkle(ST.oven.x, ST.oven.y - 120, 12); sfx.ding(); }
  return n;
}
export const bakingLeft = () => Math.max(0, ...S.ovenSlots.map((s) => (s ? s.remain : 0)));

/** 희귀 손님 초대 (보상 광고): 아직 못 만난 비밀 고양이부터 부른다 */
export function inviteSecret() {
  const secrets = CUSTOMERS.filter((c) => c.secret);
  const who = pick(secrets.filter((c) => !S.dex[c.id]).length ? secrets.filter((c) => !S.dex[c.id]) : secrets);
  world.flyer = 0;
  spawnCustomer(who.id);
  return who;
}
function updateFlyer(dt) {
  if (world.flyer > 0) { world.flyer = Math.max(0, world.flyer - dt); return; }
  if ((world.flyerT -= dt) > 0) return;
  world.flyerT = rand(210, 330);
  // 가게가 한가할 때만, 하루 횟수가 남았을 때만 조용히 띄운다
  if (S.goal.i >= FLYER_GOAL && (S.daily.ads.guest || 0) < AD_LIMIT.guest && world.customers.length <= 3) world.flyer = FLYER_SHOW_SEC;
}

/** 놀자 말풍선을 탭했으면 true (UI 가 미니게임을 연다) */
export function takePlay() {
  const c = world.cat;
  if (!c.play) return false;
  c.play = 0;
  return true;
}

/** 캣타워 자리는 살 만해졌을 때(또는 지금 목표일 때)만 보여 준다: 손님 동선을 가리지 않게 */
export const towerSpot = () => S.tower || S.gold >= R.TOWER_COST * 0.6 || currentGoal(S).id === 'tower';

export function update(dt) {
  world.time += dt;
  advanceDay(dt);
  updateFlyer(dt);
  for (const k in world.pulse) world.pulse[k] = Math.max(0, world.pulse[k] - dt);

  // 재료 자동 생산
  const used = R.usedIngredients(S), cap = R.pantryCap(S.stations.pantry), each = R.autoRate(S) * dt / used.length;
  for (const k of used) if (S.ing[k] < cap) S.ing[k] = Math.min(cap, S.ing[k] + each);
  for (const k in world.need) if ((world.need[k] -= dt) <= 0) delete world.need[k];

  // 오븐
  updateOven(dt);
  if (world.combo.t > 0 && (world.combo.t -= dt) <= 0) world.combo.n = 0;

  // 손님
  world.spawnT -= dt;
  if (world.spawnT <= 0) {
    if (S.stats.shelved > 0 && world.customers.length < R.maxCustomers(S)) spawnCustomer(); // 첫 빵을 진열하기 전에는 손님이 오지 않는다
    // 다음 손님: 가게가 한가하면 빨리, 품절로 기다리는 손님이나 줄이 길면 천천히. 점심·저녁 무렵엔 조금 더 붐빈다
    const inShop = world.customers.filter((c) => c.state !== 'leave');
    const rush = R.rushFactor(dayState().hour);
    world.spawnT = R.spawnInterval(S) * rand(0.7, 1.3) * rush
      * R.flowFactor({ starved: inShop.filter((c) => c.state === 'browse' && !c.has).length, queue: world.queue.length, inShop: inShop.length });
    if (rush < 0.86 && !world.rush && S.stats.served >= 5) { fxText(ST.door.x - 30, ST.door.y - 130, '붐비는 시간!', '#e0806c', 26); sfx.ding(); }
    world.rush = rush < 0.86;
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
  for (const k of R.usedIngredients(S)) S.ing[k] = Math.min(R.pantryCap(S.stations.pantry), S.ing[k] + R.autoRate(S) * sec / R.usedIngredients(S).length);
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

/** 손님을 톡: 인사한다(손님마다 한 번). 조금 더 기다려 주고, 기분이 좋아져 팁을 잘 준다. 누구부터 달랠지는 플레이어 몫 */
export function greetCustomer(c) {
  tapActor(c);
  if (c.greeted || c.state === 'leave') { fxHearts(c.x, c.y - CUST_H + 10, 1); return false; }
  c.greeted = true;
  c.patience = c.patience0 ? Math.min(c.patience0, c.patience + R.GREET.patience) : c.patience + R.GREET.patience;
  S.tips.greet = true;
  fxHearts(c.x, c.y - CUST_H + 10, 3);
  fxText(c.x, c.y - CUST_H - 70, pick(['어서 오세요!', '반가워요!', '천천히 골라요!']), '#e0806c', 22);
  return true;
}

export function tapActor(a) {
  a.hop = 0.3;
  sfx.tap();
}
export { say };

// 계측 봇(tools/loop_sim.mjs)이 쓰는 조작 손잡이
export const sim = {
  canQueue: () => S.ovenSlots.some((s) => !s) || S.bakeQueue.length < R.BAKE_QUEUE_MAX,
  canBake: (bread) => !bakeBlock(bread),
  bake: (id) => quickBake(id),
  greet: (c) => greetCustomer(c),
};
