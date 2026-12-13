// 온라인 기능: 클라우드 세이브, 이웃 가게(놀러가기 · 자랑 · 좋아요), 랭킹, 운영 로그, 원격 설정.
// 서버에는 꼭 필요한 것만 올린다:
//   users/{uid}   세이브 본문(복구용) + 이상 감지에 쓰는 요약 숫자
//   shops/{uid}   이웃에게 보이는 프로필(고양이 이름, 가게 단계, 테마, 대표 사진, 주간 판매량, 좋아요)
//   logs          오류 · 결제 · 이상 징후만 (플레이 내용 전체를 보내지 않는다)
// Firebase 설정이 없으면 샘플 이웃으로 동작한다.
import { S, saveState, exportSave, importSave } from '../core/state.js';
import { emit, on } from '../core/bus.js';
import * as R from '../core/rules.js';
import * as C from '../platform/cloud.js';
import { isNative, platform } from '../platform/native.js';
import { grant } from './meta.js';

export const APP_VERSION = '0.6.0';
export const LINK_REWARD = { gems: 50 };
export const LIKE_DAILY = 5, LIKE_GOLD_SEC = 60;
export let remote = { minVersion: '0', notice: '', maintenance: false };
let lastSync = 0, dirtyShop = true;

const pad = (n) => String(n).padStart(2, '0');
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** 주간 랭킹 키: 그 주 월요일 날짜 */
export function weekKey(d = new Date()) {
  const m = new Date(d); m.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return today(m);
}
const roll = () => {
  if (S.social.week.key !== weekKey()) S.social.week = { key: weekKey(), sold: 0 };
  if (S.social.liked.day !== today()) S.social.liked = { day: today(), ids: [] };
};
on('progress', (id, n) => { if (S && id === 'sell') { roll(); S.social.week.sold += n; dirtyShop = true; } });

// ── 운영 로그 ──
const queue = [];
/** type: 'error' | 'purchase' | 'anomaly' | 'account'. 꼭 필요한 사건만 남긴다. */
export function log(type, msg, data = {}) {
  queue.push({ type, msg: String(msg).slice(0, 300), data: JSON.stringify(data).slice(0, 800), v: APP_VERSION, os: platform(), t: Date.now() });
  if (queue.length > 20) queue.shift();
  flushLogs();
}
let flushing = false;
async function flushLogs() {
  if (!C.enabled() || flushing) return;
  flushing = true;
  try {
    while (queue.length) { const e = queue[0]; await C.fs.add('logs', { uid: C.uid() || '', ...e }); queue.shift(); }
  } catch { /* 다음 기회에 다시 */ }
  flushing = false;
}
let errCount = 0;
addEventListener('error', (e) => { if (errCount++ < 5) log('error', e.message, { src: (e.filename || '').split('/').pop(), line: e.lineno }); });
addEventListener('unhandledrejection', (e) => { if (errCount++ < 5) log('error', e.reason?.message || String(e.reason)); });
on('purchased', (p) => log('purchase', p.id, { store: p.storeId }));

// 기기에서 바로 알 수 있는 이상 징후: 시계를 과거로 돌림
export function checkClock() {
  if (S.lastSeen - Date.now() > 10 * 60 * 1000) log('anomaly', 'clock_back', { ahead: Math.round((S.lastSeen - Date.now()) / 1000) });
}

// ── 시작 ──
export async function initOnline() {
  if (!(await C.initCloud())) return false;
  try {
    await C.ensureAuth();
    const live = await C.fs.get('config/live');
    if (live) { remote = { ...remote, ...live }; emit('remote', remote); }
    checkClock();
    flushLogs();
  } catch (e) { console.warn('[online] 연결 실패 (오프라인으로 진행)', e.message); }
  return true;
}
export const isOnline = () => C.enabled();
export const isLinked = () => S.account.provider !== 'guest';

// ── 클라우드 세이브 ──
const summary = () => ({
  gold: Math.floor(S.gold), gems: S.gems, earned: Math.floor(S.stats.earned), sold: S.stats.sold,
  shopLv: S.shopLv, catLv: S.cat.level, paid: Object.keys(S.iap).filter((k) => S.iap[k]).length + (S.pass.premium ? 1 : 0),
});
export async function syncNow(force = false) {
  if (!C.enabled() || !S?.cat.name) return false;
  if (!force && Date.now() - lastSync < 120000) return false;
  lastSync = Date.now();
  try {
    await C.fs.set(`users/${C.uid()}`, { save: exportSave(), saveAt: Date.now(), v: APP_VERSION, os: platform(), provider: S.account.provider, sum: summary() });
    if (dirtyShop) { await publishShop(); dirtyShop = false; }
    return true;
  } catch (e) { console.warn('[online] 저장 실패', e.message); return false; }
}

// ── 계정 연결 (게스트 → Google/Apple) ──
/** 반환: 'linked' | 'restored' | 'cancel' | 'unavailable' */
export async function linkAccount(prov, { confirmFn }) {
  let existing = false;
  if (C.enabled()) {
    const tk = await C.nativeIdToken(prov);
    if (!tk) return 'unavailable';
    ({ existing } = await C.linkWith(prov, tk.idToken, tk.nonce));
  } else if (isNative() || !(await confirmFn(`[테스트] ${prov === 'apple' ? 'Apple' : 'Google'} 계정을 연결한 것으로 처리할까요?`))) {
    return isNative() ? 'unavailable' : 'cancel';
  }
  if (existing) {
    // 다른 기기에서 쓰던 계정: 서버 세이브가 있으면 불러올지 묻는다
    const doc = await C.fs.get(`users/${C.uid()}`);
    if (doc?.save && await confirmFn(`이 계정에 저장된 가게가 있어요.\n(가게 ${doc.sum?.shopLv || 1}단계 · 호감도 Lv.${doc.sum?.catLv || 1})\n불러올까요? 지금 기기의 진행은 덮어써져요.`)) {
      importSave(doc.save);
      S.account = { ...S.account, provider: prov, linkedAt: Date.now(), rewarded: true };
      saveState();
      log('account', 'restore', { prov });
      return 'restored';
    }
  }
  const first = !S.account.rewarded;
  S.account = { ...S.account, provider: prov, linkedAt: Date.now(), rewarded: true };
  if (first) grant(LINK_REWARD, 'link');
  saveState();
  log('account', 'link', { prov });
  dirtyShop = true;
  syncNow(true);
  return 'linked';
}

/** 지금 로그인 유도를 띄워도 좋은지: 게스트이고, 어느 정도 정이 들었고, 하루에 한 번만 */
export function shouldNudge() {
  // 연결할 서버가 없거나, 아직 가게에 정이 들기 전이면 권하지 않는다
  if (!C.enabled() || isLinked() || S.account.nudgeDay === today()) return false;
  if ((S.goal?.i || 0) < 12) return false;
  return S.shopLv >= 2 || S.stats.sold >= 150 || Object.values(S.iap).some(Boolean);
}
export const markNudged = () => { S.account.nudgeDay = today(); saveState(); };

// ── 이웃 가게 ──
export function myShop() {
  roll();
  return {
    name: S.cat.name, shopLv: S.shopLv, theme: S.theme, catLv: S.cat.level, accessory: S.cat.accessory,
    staff: Object.keys(S.staff).filter((k) => S.staff[k]), helpers: Object.keys(S.helpers),
    sold: S.stats.sold, weekKey: S.social.week.key, weekSold: S.social.week.sold,
    photo: S.social.photo || '', msg: S.social.msg || '', linked: isLinked(), updatedAt: Date.now(),
  };
}
async function publishShop() { await C.fs.set(`shops/${C.uid()}`, myShop()); }
export function setShowcase(photo, msg) {
  if (photo !== undefined) S.social.photo = photo && photo.length < 120000 ? photo : '';
  if (msg !== undefined) S.social.msg = String(msg).slice(0, 30);
  dirtyShop = true;
  saveState();
  syncNow(true);
}

// 서버가 없을 때 보여 줄 샘플 이웃
const NPC = [
  { id: 'npc1', name: '모찌', shopLv: 3, theme: 'strawberry', catLv: 6, accessory: 'ribbon', staff: ['milk', 'calico'], helpers: ['latte'], weekSold: 1840, likes: 128, msg: '딸기 케이크 맛집이에요' },
  { id: 'npc2', name: '보리', shopLv: 2, theme: 'classic', catLv: 4, accessory: 'glasses', staff: ['milk'], helpers: [], weekSold: 920, likes: 54, msg: '놀러 와 주셔서 고마워요' },
  { id: 'npc3', name: '구름', shopLv: 4, theme: 'mintchoco', catLv: 8, accessory: 'star', staff: ['milk', 'calico', 'choco'], helpers: ['latte', 'mocha', 'berry'], weekSold: 5210, likes: 301, msg: '민초단 모여라' },
  { id: 'npc4', name: '호두', shopLv: 1, theme: 'classic', catLv: 2, accessory: 'flower', staff: [], helpers: [], weekSold: 210, likes: 12, msg: '이제 막 열었어요!' },
  { id: 'npc5', name: '라온', shopLv: 5, theme: 'starnight', catLv: 10, accessory: 'crown', staff: ['milk', 'calico', 'choco'], helpers: ['latte', 'mocha', 'berry', 'mint', 'star'], weekSold: 12400, likes: 742, msg: '별밤 베이커리' },
];

export async function fetchNeighbors() {
  if (!C.enabled()) return NPC;
  try {
    const rows = await C.fs.query('shops', { orderBy: ['updatedAt', 'desc'], limit: 40 });
    const list = rows.filter((r) => r.id !== C.uid() && !r.hidden && r.name);
    return list.length ? list.sort(() => Math.random() - 0.5).slice(0, 12) : NPC;
  } catch (e) { console.warn('[online] 이웃 불러오기 실패', e.message); return NPC; }
}

/** kind: 'week'(이번 주 판매왕) | 'likes'(인기 가게). 내 순위는 목록에 내 가게를 끼워 계산한다. */
export async function fetchRanking(kind) {
  const key = kind === 'week' ? 'weekSold' : 'likes';
  let rows = NPC;
  if (C.enabled()) {
    try {
      rows = await C.fs.query('shops', kind === 'week'
        ? { where: [['weekKey', 'EQUAL', weekKey()]], orderBy: ['weekSold', 'desc'], limit: 50 }
        : { orderBy: ['likes', 'desc'], limit: 50 });
    } catch (e) { console.warn('[online] 랭킹 불러오기 실패', e.message); }
  }
  const me = { id: C.uid() || 'me', ...myShop(), likes: S.social.likes || 0, me: true };
  const list = rows.filter((r) => !r.hidden && r.id !== me.id);
  if (isLinked()) list.push(me); // 랭킹 참가는 계정 연결 후
  return list.sort((a, b) => (b[key] || 0) - (a[key] || 0)).map((r, i) => ({ ...r, rank: i + 1, score: r[key] || 0 }));
}

export const likesLeft = () => { roll(); return LIKE_DAILY - S.social.liked.ids.length; };
export const likedToday = (id) => { roll(); return S.social.liked.ids.includes(id); };
/** 좋아요: 하루 5곳까지, 누르면 방문 선물로 골드를 조금 받는다 */
export async function likeShop(shop) {
  if (likedToday(shop.id) || likesLeft() <= 0) return 0;
  S.social.liked.ids.push(shop.id);
  const gold = Math.max(30, Math.round(R.offlineRate(S) / Math.max(0.1, R.offlineEff(S)) * LIKE_GOLD_SEC));
  grant({ gold }, 'like');
  if (C.enabled() && !shop.id.startsWith('npc')) {
    C.fs.set(`shops/${shop.id}/likes/${C.uid()}_${today()}`, { from: C.uid(), day: today(), t: Date.now() }, false).catch(() => {});
  }
  return gold;
}

/** 내 가게가 받은 좋아요 (서버 집계) */
export async function refreshMyLikes() {
  if (!C.enabled()) return S.social.likes || 0;
  try { const d = await C.fs.get(`shops/${C.uid()}`); if (d) S.social.likes = d.likes || 0; } catch { /* 무시 */ }
  return S.social.likes || 0;
}
