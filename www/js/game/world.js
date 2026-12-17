// 베이커리 시뮬레이션: 반자동 경영. 렌더링은 render.js, 입력은 input.js 가 담당하고 여기는 상태만 바꾼다.
//   돈: 8초마다 계산대에서 코인이 저절로 들어온다 (core/idle.js). 꾸미기 · 관리(청결) · 직원 · 고양이가 배율을 올린다.
//   손님: 분위기 연출. 진열대 앞 자리에 잠깐 머물다 간다(주문 말풍선 · 기다림 압박 없음). 자리와 통로가 정해져 있어 겹치지 않는다.
//   주문 처리는 오븐을 톡하면 여는 선택형 1분 미니게임(ui/ovenrush.js)에만 있다.
import { S, saveState } from '../core/state.js';
import { emit } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import * as R from '../core/rules.js';
import * as I from '../core/idle.js';
import { BREADS, BREAD_BY_ID } from '../data/breads.js';
import { currentGoal, UNLOCK_AT } from '../data/goals.js';
import { STAFF, STAFF_BY_ID } from '../data/staff.js';
import { CUSTOMERS, CUSTOMER_BY_ID, DEX_GEMS, SECRET_CHANCE } from '../data/customers.js';
import { SIDE_SNACKS, SIDE_CHANCE } from '../data/stickers.js';
import { MINI_COST, AD_LIMIT, FLYER_GOAL, FLYER_SHOW_SEC, HELPERS, HELPER_BY_ID } from '../data/meta.js';
import { CARDS, ACCESSORIES } from '../data/cat.js';
import { DECOR_BY_ID } from '../data/decor.js';
import { advanceDay, dayState } from './daynight.js';
import { spinProp, propPerch } from './props3d.js';
import { W, FLYER, ST, BADGE, slotPos, doorX, HUD_GOLD, catFloorMax, VIEW, CAT_LABEL_H, GUEST_SPOTS, LANE_Y, CAT_ZONE, DUST_SPOTS, COIN_FROM, DECOR_POS } from './layout.js';
import { bubbleRect, wideWidth, rectsHit } from './bubbles.js';
import { checkStory } from '../data/story.js';
import { kstDayNo } from '../core/rival_event.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const world = {
  time: 0,
  customers: [],
  staff: {},      // id → actor
  helpers: {},    // 아르바이트생 id → actor
  cat: null,      // 내 고양이 actor
  fx: [],
  dust: [],       // 바닥 먼지 [{ x, y, t }] (탭해서 치우면 청결도 UP)
  pulse: { pantry: 0, oven: 0, shelf: 0, counter: 0, board: 0 }, // 탭 시 통통 튀는 연출 타이머
  guestT: 1.5,    // 다음 손님까지
  giftT: 45,
  flyer: 0, flyerT: 150, // 희귀 손님 초대 전단지(선택형 보상 광고): 남은 표시 시간 / 다음 등장까지
  playT: 70,      // 내 고양이가 다음에 놀자고 조를 때까지
  lastTick: 0,    // 마지막 수익 틱 코인 (HUD 표시용)
  paused: false,  // 사진 모드의 '멈춤'
  photo: null,    // 사진 모드 상태 (ui/photo.js)
  hint: null,     // 튜토리얼 안내 { x, y, text }
};

function actor(x, y, extra = {}) {
  return { x, y, dir: 1, walkT: rand(0, 6), moving: false, hop: 0, bubble: null, bubbleT: 0, ...extra };
}

export function initWorld() {
  world.customers.length = 0;
  world.fx.length = 0;
  world.dust.length = 0;
  world.staff = {};
  STAFF.forEach((s) => { if (S.staff[s.id]) addStaffActor(s.id); });
  world.helpers = {};
  HELPERS.filter((d) => S.helpers[d.id]).sort(() => Math.random() - 0.5).slice(0, HELPER_SLOTS.length).forEach((d) => addHelperActor(d.id));
  world.shiftT = rand(60, 90);
  const cy = Math.min(665, catFloorMax());
  const cx = (CAT_ZONE.l + CAT_ZONE.r) / 2;
  world.cat = actor(cx, cy, { state: 'idle', t: 1, tx: cx, ty: cy });
  syncDust();
}

function addStaffActor(id) {
  const home = { milk: [145, 539], calico: [1112, 545], choco: [391, 405], cream: CREAM_HOME }[id];
  world.staff[id] = actor(home[0], home[1], { id, state: 'idle', t: rand(1, 3), home });
}

// 알바생은 두 자리에서 교대로 일한다: 다섯 마리가 한 화면에 서 있으면 직원 · 손님 · 내 고양이와 겹쳐 붐빈다.
// 화면에 없는 알바생도 수익 보너스는 그대로다 (core/idle.js 는 S.helpers 만 본다).
export const HELPER_SLOTS = [[70, 705], [460, 705]]; // 손님 자리 590 · 통로와 고양이 구역 사이
export function addHelperActor(id) {
  if (world.helpers[id]) return world.helpers[id];
  const on = Object.values(world.helpers);
  let slot = HELPER_SLOTS.findIndex((_, i) => !on.some((a) => a.slot === i));
  if (slot < 0) { // 자리가 다 찼으면 가장 오래 일한 알바생과 교대
    const old = on.reduce((a, b) => (a.since <= b.since ? a : b));
    slot = old.slot; delete world.helpers[old.id];
  }
  const [x, y] = HELPER_SLOTS[slot];
  world.helpers[id] = actor(x, y, { id, helper: true, slot, since: world.time, dir: 1 });
  return world.helpers[id];
}

function rotateHelpers() {
  const off = HELPERS.filter((d) => S.helpers[d.id] && !world.helpers[d.id]);
  if (!off.length) return;
  const a = addHelperActor(pick(off).id);
  fxSparkle(a.x, a.y - 60, 6);
  say(a, pick(['교대할게요~', '제 차례예요!', '다녀왔어요~']), 1.8);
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
// 말풍선: 기기 글꼴이 넓어도 안 겹치게 넉넉한 폭(글자마다 18px)으로 미리 비켜 준다 (render.js 가 실제 폭으로 한 번 더 본다)
// p 1 = 중요한 말(인사 · 교대 · 고양이 부탁): 겹치는 잡담을 지우고 뜬다. p 0 = 잡담: 다른 말풍선과 겹치면 이번엔 참는다
const headH = (a) => (a === world.cat ? (a.state === 'nap' ? 108 : 170) : a.helper ? 138 : world.staff[a.id] === a ? 150 : 138); // render.js 키 (고양이 말풍선은 머리 +20)
const talkers = () => [...world.customers, ...Object.values(world.staff), ...Object.values(world.helpers), world.cat];
function wideRect(a, s) {
  const r = bubbleRect(a.x, a.y - headH(a), wideWidth(s), W);
  return { ...r, t: r.t - 24, b: r.b + 24 }; // 위아래는 키 차이(파츠 시트 손님은 더 낮다) · 깡충만큼 넉넉하게
}
// 탭하는 말풍선(고양이 선물 · 놀자, 희귀 손님 전단지) 자리: 잡담은 여기를 덮지 않는다 (render.js bubbleBlockers 와 같은 자리 + 여유)
function fixedRects() {
  const c = world.cat, out = [];
  if (c.gift > 0 || c.play > 0) { const gy = c.y - headH(c) - 14; out.push({ l: c.x - 40, r: c.x + 40, t: gy - 61 - 24, b: gy + 10 + 24 }); }
  if (world.flyer > 0) out.push({ l: FLYER.x - 60, r: FLYER.x + 60, t: FLYER.y - 61 - 24, b: FLYER.y + 13 + 24 });
  return out;
}
function say(a, text, sec = 1.6, p = 1) {
  const r = wideRect(a, text);
  if (!p && fixedRects().some((q) => rectsHit(r, q))) return false;
  for (const b of talkers()) {
    if (b === a || !b.bubble || !rectsHit(r, wideRect(b, b.bubble))) continue;
    if (p > (b.bubbleP || 0)) { b.bubble = null; b.bubbleT = 0; } else if (!p) return false;
  }
  a.bubble = text; a.bubbleT = sec; a.bubbleP = p; a.bubbleAt = world.time;
  return true;
}

// ───────── 반자동 수익 ─────────
/** 수익 틱 하나: 계산대에서 코인이 튀어나와 HUD 로 날아간다 */
function payTick() {
  S.idle.acc += I.coinsPerTick(S);
  const pay = Math.floor(S.idle.acc);
  S.stats.ticks++;
  if (pay <= 0) return 0;
  S.idle.acc -= pay;
  S.gold += pay;
  S.stats.earned += pay;
  world.lastTick = pay;
  world.pulse.counter = 0.2;
  fxText(COIN_FROM.x, COIN_FROM.y - 20, `+${pay}`, '#e09a1f', 26);
  for (let k = 0; k < Math.min(4, 1 + Math.floor(Math.log10(pay + 1))); k++) fxFly('coin', COIN_FROM, HUD_GOLD, 28, k * 0.08);
  sfx.coin();
  return pay;
}

// ───────── 관리: 먼지 ─────────
function syncDust() {
  const want = I.dustCount(S.care.clean);
  while (world.dust.length > want) world.dust.pop();
  while (world.dust.length < want) {
    const free = DUST_SPOTS.filter(([x, y]) => !world.dust.some((d) => d.x === x && d.y === y));
    if (!free.length) break;
    const [x, y] = pick(free);
    world.dust.push({ x, y, t: 0 });
  }
}
/** 먼지 하나 치우기 → 청결도 +15 */
// 업그레이드(⬆) 배지는 한 번에 하나만: 지금 살 수 있는 것 중 가장 싼 관리 업그레이드 (배지가 여럿 떠 있으면 재촉하는 화면이 된다)
export function upgradeBadge() {
  let best = null, cost = Infinity;
  for (const st of Object.keys(BADGE)) {
    const c = R.upgradeCost(S, st);
    if (S.stations[st] < R.stationCap(S) && S.gold >= c && c < cost) { best = st; cost = c; }
  }
  return best;
}

export function cleanDust(d) {
  const i = world.dust.indexOf(d);
  if (i < 0) return false;
  world.dust.splice(i, 1);
  S.care.clean = Math.min(100, S.care.clean + I.CLEAN_PER_DUST);
  S.stats.cleans++;
  emit('progress', 'clean', 1);
  fxSparkle(d.x, d.y - 10, 7);
  fxText(d.x, d.y - 40, '반짝!', '#6fa7d9', 20);
  sfx.pop();
  syncDust();
  return true;
}

// ───────── 꾸미기 ─────────
export const decorOwned = (id) => !!S.decor[id];
/** 같은 자리의 아래 단계를 먼저 사야 위 단계를 살 수 있다 */
export function decorLocked(d) {
  return d.tier > 1 && !Object.values(DECOR_BY_ID).some((o) => o.slot === d.slot && o.tier === d.tier - 1 && S.decor[o.id]);
}
export function buyDecor(id, spendGems) {
  const d = DECOR_BY_ID[id];
  if (!d || S.decor[id] || decorLocked(d)) { sfx.no(); return false; }
  if (d.gems) { if (!spendGems || !spendGems(d.gems, 'decor:' + id)) return false; }
  else if (S.gold < d.cost) { sfx.no(); return false; }
  else S.gold -= d.cost;
  S.decor[id] = true;
  const p = DECOR_POS[d.slot];
  fxSparkle(p.x, p.y - 30, 14);
  fxText(p.x, p.y - 70, d.bonus ? `수익 +${Math.round(d.bonus * 100)}%` : '반짝!', '#e0803c', 24);
  emit('progress', 'decor', 1);
  sfx.ding();
  saveState();
  return true;
}

// ───────── 성장 ─────────
export function upgradeStation(st) {
  const cost = R.upgradeCost(S, st);
  if (S.stations[st] >= R.stationCap(S) || S.gold < cost) { sfx.no(); return false; }
  S.gold -= cost;
  S.stations[st]++;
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
  fxText(p.x, p.y - 60, '새 메뉴! 수익 UP', '#e0803c', 22);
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
  creamFace(a, 'joy', 3);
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
  creamFace(a, 'love', 2.5);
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
  c.x = CAT_ZONE.r; c.y = Math.min(665, catFloorMax());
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
  addLove(Math.round(R.PET_LOVE * (1 + R.loveBonus(S)))); // 크림을 데려오면 더 많이(4 → 5, Lv.10 은 7)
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
  checkStory(S); // 이야기 앨범: 달 카드는 그 달에 게임을 해야 열리니 여기서 1초마다 기록
}

// ───────── 손님 (분위기 연출) ─────────
export const JOY = 0.9; // 기쁜 눈(⌒) 시간: 톡 · 인사 · 일 마침 (render.js joyEyes)
// 걸어가기: a.dir 은 가로로 움직이는 쪽(1 = 오른쪽). 대각선도 가로 성분으로 정한다 — 그림은 render.js actorScaleX 가 이쪽을 보게 뒤집는다
export function moveTo(a, tx, ty, speed, dt) {
  let dx = tx - a.x;
  // 가로로 1px 안 남았으면 세로로만 걷고 그 몫은 멈출 때(아래 d < 2) 맞춘다 — 보던 쪽은 그대로인데 반대쪽으로 0.4px 씩 미끄러지던 것(이동 방향 ≠ 바라보는 쪽) 없앰
  if (Math.abs(dx) <= 1) dx = 0;
  const dy = ty - a.y, d = Math.hypot(dx, dy);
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
  const here = (c) => world.customers.some((o) => o.kind === c.id);
  const ok = CUSTOMERS.filter((c) => (!c.cond || c.cond(S, env)) && !(c.solo && here(c)));
  const secrets = ok.filter((c) => c.secret && !here(c));
  if (secrets.length && Math.random() < SECRET_CHANCE) return pick(secrets).id;
  return pick(ok.filter((c) => !c.secret)).id;
}

const LANE_STATES = ['in', 'up', 'down', 'out'];
/** 통로를 쓰는 손님이 있으면 다른 손님은 기다린다 (드나드는 손님끼리 겹치지 않게) */
export const laneBusy = (except) => world.customers.some((c) => c !== except && LANE_STATES.includes(c.state));
const freeSpots = () => GUEST_SPOTS.map((p, i) => i).filter((i) => !world.customers.some((c) => c.spot === i));

/** 손님 입장. 자리가 없거나 통로가 바쁘면 null. forceKind: 희귀 손님 초대 · 테스트용 */
export function spawnCustomer(forceKind) {
  const free = freeSpots();
  if (!free.length || laneBusy() || world.cat?.state === 'toTower') return null;
  const spot = pick(free);
  const un = R.unlockedBreads(S);
  const kind = CUSTOMER_BY_ID[forceKind]?.to || forceKind || pickCustomer(); // 도감에서 뺀 손님(곰)을 부르면 대신 오는 손님
  const c = actor(doorX(), LANE_Y, { kind, state: 'in', spot, want: pick(un).id, has: false, t: 0, dir: -1, greeted: false });
  world.customers.push(c);
  if (c.kind === 'marong') marongVisit(c);
  return c;
}

/** 이웃 마롱이 손님으로 왔다: 그날(KST) 첫 방문이면 알림 한 번 + 인사 */
const MARONG_HI = ['이웃끼리 빵 사러 왔어!', '오늘 빵도 반짝반짝하네~', '마카롱이랑 바꿔 먹을래?', '라이벌 말고 단골이야!'];
function marongVisit(c) {
  say(c, pick(MARONG_HI), 2.2);
  const day = kstDayNo(Date.now());
  if (S.events.marongDay === day) return;
  S.events.marongDay = day;
  sfx.ding(); emit('toast', '🥐 이웃 마롱이 빵 사러 왔어요!');
}

/** 손님이 빵을 하나 골라 들고 나간다: 하트 하나가 내 고양이에게, 첫 방문이면 도감 등록 */
function guestLeaves(c) {
  const who = CUSTOMER_BY_ID[c.kind];
  const sp = slotPos(BREADS.findIndex((b) => b.id === c.want));
  fxFly(c.want, { x: sp.x, y: sp.y - 30 }, { x: c.x, y: c.y - 50 }, 48);
  c.has = true;
  if (Math.random() < SIDE_CHANCE) c.side = pick(SIDE_SNACKS); // 파스텔 스티커 곁들임(디저트 · 과일 · 음료)을 같이 들고 간다 — 그림만
  if (!S.dex[c.kind]) { // 도감 첫 등록
    const gems = who.secret ? DEX_GEMS.secret : DEX_GEMS.normal;
    S.gems += gems;
    emit('dex', who, gems);
    fxSparkle(c.x, c.y - 90, 12);
  }
  S.dex[c.kind] = (S.dex[c.kind] || 0) + 1;
  S.stats.visits++; S.stats.served++; S.stats.sold++; // 손님 한 마리 = 빵 하나 (도감 · 포토카드 · 주간 랭킹 기준)
  emit('progress', 'visit', 1);
  emit('progress', 'sell', 1);
  if (who.pay) { // 비밀 고양이는 선물을 두고 간다
    const gift = Math.max(10, Math.round(I.coinsPerTick(S) * 15 * who.pay));
    S.gold += gift; S.stats.earned += gift;
    fxText(c.x, c.y - 170, `+${gift} 선물!`, '#e09a1f', 30);
    for (let k = 0; k < 4; k++) fxFly('coin', { x: c.x, y: c.y - 110 }, HUD_GOLD, 30, k * 0.07);
    sfx.coin();
  }
  giveHeart(c);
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

const CHAT = ['음~ 좋은 냄새', '오늘은 뭘 먹지?', '가게 예쁘다!', '♪', '냥!', '여기 단골이에요'];
function updateCustomer(c, dt) {
  const spot = GUEST_SPOTS[c.spot];
  switch (c.state) {
    case 'in':   // 통로로 걸어 들어와 자리 아래까지
      if (moveTo(c, spot.x, LANE_Y, 125, dt)) c.state = 'up';
      break;
    case 'up':   // 자리로 올라선다
      if (moveTo(c, spot.x, spot.y, 110, dt)) { c.state = 'browse'; c.t = rand(7, 12); c.dir = Math.random() < 0.5 ? -1 : 1; }
      break;
    case 'browse':
      c.t -= dt;
      if (Math.random() < dt * 0.12 && !c.bubble) say(c, pick(CHAT), 1.8, 0);
      if (Math.random() < dt * 0.25) c.dir = -c.dir; // 빵을 이것저것 둘러본다
      if (c.t <= 0) { guestLeaves(c); c.state = 'wait'; c.t = 0.6; }
      break;
    case 'wait': // 통로가 비면 내려간다
      c.t -= dt;
      if (c.t <= 0 && !laneBusy(c)) c.state = 'down';
      break;
    case 'down':
      if (moveTo(c, spot.x, LANE_Y, 110, dt)) c.state = 'out';
      break;
    case 'out':
      if (moveTo(c, doorX() + 20, LANE_Y, 140, dt)) c.gone = true;
      break;
  }
}

/** 손님을 톡: 인사 (손님마다 한 번 하트 +1) */
export function greetCustomer(c) {
  c.hop = 0.3; c.joy = JOY;
  fxHearts(c.x, c.y - 120, 1);
  if (!c.greeted) { c.greeted = true; say(c, pick(c.kind === 'marong' ? MARONG_HI : ['안녕하세요!', '냥냥~', '또 올게요!']), 1.5); giveHeart(c); }
  sfx.tap();
}

// ───────── 직원 / 내 고양이 ─────────
// 직원은 자기 자리 근처에서 일하는 시늉만 한다 (수익은 배율로 들어온다)
// 크림은 표정 그림 9종을 갈아 낀다(render.js drawStaff): 쉴 때는 평소 얼굴을 번갈아, 일이 생기면 그 표정을 잠깐
export const CREAM_HOME = [1012, 466]; // 계산대 뒤 왼쪽(삼색이 옆). 손님 셋째 자리(840) 몸 상자와 닿지 않는 x
const CREAM_IDLE = ['happy', 'calm', 'joy', 'wink', 'tongue'];
export function creamFace(a, face, sec = 2.4) { if (a && a.id === 'cream') { a.face = face; a.faceT = sec; } }
function updateStaff(a, dt) {
  a.t -= dt;
  if (a.id === 'cream' && (a.faceT = (a.faceT || 0) - dt) <= -(a.faceGap ||= rand(3, 6))) { // 표정 사이 3~6초는 기본 얼굴
    a.faceGap = rand(3, 6);
    creamFace(a, dayState().isNight ? 'sleepy' : CREAM_IDLE[(Math.random() * CREAM_IDLE.length) | 0], rand(2, 4));
  }
  if (a.state === 'idle' && a.t <= 0) { a.state = 'walk'; a.tx = a.home[0] + (a.id === 'cream' ? rand(-8, 8) : rand(-24, 6)); } // 손님 자리 쪽으로는 거의 가지 않는다(크림은 손님 자리 왼쪽이라 오른쪽으로만)
  if (a.state === 'walk' && moveTo(a, a.tx, a.home[1], 60, dt)) {
    a.state = 'idle'; a.t = rand(2.5, 5); a.hop = 0.25;
    if (Math.random() < 0.3) a.joy = JOY * 0.8; // 일을 마치면 가끔 뿌듯한 웃는 눈
    if (a.id === 'choco') world.pulse.oven = 0.15;
    if (a.id === 'milk') world.pulse.pantry = 0.15;
  }
}

function updateMyCat(a, dt) {
  a.t -= dt;
  const mood = S.cat.mood;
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
    a.tx = rand(CAT_ZONE.l, CAT_ZONE.r); // 고양이 구역 안에서만 (손님 자리 · 통로와 겹치지 않게)
    let yMax = catFloorMax(); // 이름표가 화면 아래(홈 인디케이터)로 잘리지 않는 범위에서만 돌아다닌다
    if (VIEW.goal && a.tx < VIEW.goal.r + 90) yMax = Math.min(yMax, VIEW.goal.t - CAT_LABEL_H - 8); // '할 일' 바 뒤로 숨지 않게
    a.ty = rand(yMax - 35, yMax);
  } else if (a.state === 'walk' && moveTo(a, a.tx, a.ty, mood < 30 ? 50 : 80, dt)) {
    a.state = 'idle';
    a.t = rand(2, 5);
    if (Math.random() < 0.4) {
      say(a, mood < 30 ? pick(['심심해…', '놀아줘…']) : pick(['야옹~', '빵 냄새 좋아!', '쓰담쓰담 해줘', '오늘도 화이팅!']), 2, 0);
    }
  } else if (a.state === 'toTower') {
    // 캣타워까지는 손님 자리 앞을 지나간다: 손님이 없을 때만 건너간다 (그동안 손님은 들어오지 않는다)
    if (world.customers.length) { // 손님이 나갈 때까지 제자리에서 기다린다 (새 손님은 그동안 들어오지 않는다)
      a.moving = false;
      if (!a.waitSaid) { a.waitSaid = true; say(a, '손님 가면 올라갈래~', 2); }
      return;
    }
    a.waitSaid = false;
    if (moveTo(a, ST.tower.x - 100, 672, 95, dt)) {
      const p = perchPos();
      a.state = 'nap'; a.t = rand(14, 22); a.napT = 0;
      a.x = p.x; a.y = p.y; a.sortY = ST.tower.y + 1; a.hop = 0.3; a.dir = -1; // 캣타워(오른쪽 끝)에서는 가게 안쪽(왼쪽)을 본다
    }
  } else if (a.state === 'nap') {
    if ((a.napT += dt) >= 2) { a.napT = 0; addMood(1); } // 낮잠은 기분을 회복시킨다
    if (a.t <= 0) wakeCat();
  }
}

// 안내: 처음 몇 개 목표에만 "여기를 톡" 한 곳을 가리킨다.
function updateHint() {
  world.hint = null;
  if (S.goal.i >= 6) return;
  const g = currentGoal(S);
  if (g.now(S) >= g.goal) return; // 이미 끝낸 목표는 '할 일' 바에서 보상만 받으면 된다
  const at = (st, text) => ({ x: ST[st].x, y: ST[st].y - ST[st].h - 50, text });
  if (g.id === 'decor1' && S.gold >= 40) world.hint = { x: DECOR_POS.plant.x, y: DECOR_POS.plant.y - 120, text: '꾸미기 자리를 톡!' };
  if (g.id === 'clean' && !world.dust.length) { S.care.clean = Math.min(S.care.clean, 84); syncDust(); } // 처음 배우는 때: 먼지 하나가 바로 보이게
  if (world.hint) return;
  if (g.id === 'clean' && world.dust[0]) world.hint = { x: world.dust[0].x, y: world.dust[0].y - 40, text: '먼지를 톡! 치워요' };
  else if (g.id === 'pet' && S.cat.petEnergy > 0 && world.cat.state !== 'nap') world.hint = { x: world.cat.x, y: world.cat.y - 190, text: `${S.cat.name}를 톡! 쓰다듬어요` };
  else if (g.id === 'upgrade' && S.gold >= R.upgradeCost(S, 'counter')) world.hint = { x: BADGE.counter.x, y: BADGE.counter.y - 40, text: '업그레이드!' };
  else if (g.id === 'rush') world.hint = at('oven', '오븐을 톡! 미니게임');
}

/** 희귀 손님 초대 (보상 광고): 아직 못 만난 비밀 고양이부터 부른다. 자리가 없으면 다음 빈자리에 온다 */
export function inviteSecret() {
  const secrets = CUSTOMERS.filter((c) => c.secret);
  const who = pick(secrets.filter((c) => !S.dex[c.id]).length ? secrets.filter((c) => !S.dex[c.id]) : secrets);
  world.flyer = 0;
  world.invite = who.id;
  world.guestT = Math.min(world.guestT, 0.5); // 광고를 본 보람이 바로 보이게: 빈자리가 나면 곧장 들어온다
  return who;
}
function updateFlyer(dt) {
  if (world.flyer > 0) { world.flyer = Math.max(0, world.flyer - dt); return; }
  if ((world.flyerT -= dt) > 0) return;
  world.flyerT = rand(210, 330);
  // 하루 횟수가 남았을 때만 조용히 띄운다
  if (S.goal.i >= FLYER_GOAL && (S.daily.ads.guest || 0) < AD_LIMIT.guest) world.flyer = FLYER_SHOW_SEC;
}

/** 놀자 말풍선을 탭했으면 true (UI 가 미니게임을 연다) */
export function takePlay() {
  const c = world.cat;
  if (!c.play) return false;
  c.play = 0;
  return true;
}

/** 캣타워 자리는 살 만해졌을 때(또는 지금 목표일 때)만 보여 준다 */
export const towerSpot = () => S.tower || S.gold >= R.TOWER_COST * 0.6 || currentGoal(S).id === 'tower';

let cardT = 0;
export function update(dt) {
  world.time += dt;
  advanceDay(dt);
  updateFlyer(dt);
  for (const k in world.pulse) world.pulse[k] = Math.max(0, world.pulse[k] - dt);

  // 반자동 수익 틱
  S.idle.t += dt;
  while (S.idle.t >= I.TICK_SEC) { S.idle.t -= I.TICK_SEC; payTick(); }

  // 관리: 청결도가 서서히 떨어지고 먼지가 보인다
  S.care.clean = Math.max(0, S.care.clean - I.cleanDecayPerSec(S) * dt);
  syncDust();
  for (const d of world.dust) d.t += dt;

  // 손님 (분위기): 빈자리가 있고 통로가 비었을 때만 들어온다
  if ((world.guestT -= dt) <= 0) {
    const c = spawnCustomer(world.invite);
    if (c && world.invite) world.invite = null;
    world.guestT = c ? rand(5, 9) / (S.helpers.latte ? 1.25 : 1) : 1;
  }
  world.customers.forEach((c) => updateCustomer(c, dt));
  world.customers = world.customers.filter((c) => !c.gone);

  // 직원 / 내 고양이
  Object.values(world.staff).forEach((a) => updateStaff(a, dt));
  if ((world.shiftT -= dt) <= 0) { world.shiftT = rand(60, 90); rotateHelpers(); }
  updateMyCat(world.cat, dt);
  for (const a of [...world.customers, ...Object.values(world.staff), ...Object.values(world.helpers), world.cat]) {
    a.hop = Math.max(0, a.hop - dt);
    if (a.joy > 0) a.joy = Math.max(0, a.joy - dt);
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
  if ((cardT -= dt) <= 0) { cardT = 1; regenMood(); checkCards(); }
}

/** 오프라인 정산(최대 8시간). 받을 골드(0 이면 팝업 없음)와 경과 초를 반환. 골드는 팝업에서 받는다. */
export function applyOffline() {
  const away = Math.max(0, (Date.now() - S.lastSeen) / 1000);
  const r = I.offlineIncome(S, away);
  regenMood();
  if (r.endClean !== undefined) S.care.clean = r.endClean;
  syncDust();
  if (!r.coins || !S.cat.name) return { gold: 0, sec: r.sec };
  // 캣타워가 있으면 낮잠 자며 기분을 유지하고 호감도도 조금 오른다
  let love = 0;
  if (S.tower) {
    love = Math.min(60, Math.floor(r.sec / 600) * 2);
    S.cat.mood = Math.max(S.cat.mood, 50);
    if (love) addLove(love);
  }
  const visits = Math.floor(r.sec / 40);
  S.stats.visits += visits; S.stats.served += visits; S.stats.sold += visits;
  return { gold: r.coins, sec: r.sec, visits, love, clean: r.clean, ratePerTick: r.ratePerTick, staff: R.staffCount(S) };
}

export function tapActor(a) {
  a.hop = 0.3; a.joy = JOY;
  sfx.tap();
}
export { say };
