// 세이브 데이터(localStorage). S 는 게임 전체가 공유하는 단일 상태 객체.
import { BREADS } from '../data/breads.js';
import { newRecipeBook, restoreRecipeBook } from './recipes.js';
import { landFromOldSave } from '../data/town_land.js';
import { updateRival } from './rival_event.js';
import { OFFLINE_MAX_SEC, OFFLINE_POPUP_SEC } from './idle.js';
import { advanceOnboarding } from './onboarding.js';

const KEY = 'cheesecat.save.v1';
export const SAVE_VERSION = 2; // 2: 반자동 경영으로 전환 (주문 처리 코어 폐기)
export let S = null;

export function defaultState() {
  const now = Date.now();
  return {
    v: SAVE_VERSION,
    createdAt: now,
    onboarding: { open: 0 }, // 이 기기에서 새로 시작한 가게의 단계별 경과 초
    lastSeen: now,
    pendingAway: null,
    gold: 0,
    gems: 0,            // 유료 재화(젤리)
    energy: 30, energyAt: now, // 행동력 (미니게임)
    shopLv: 1,          // 가게 확장 단계
    helpers: {},        // 아르바이트생 { id: true }
    themes: { classic: true }, theme: 'classic',
    pass: { season: '', xp: 0, premium: false, free: {}, paid: {} },
    daily: { day: '', streak: 0, attended: false, prog: {}, claimed: {}, ads: {} },
    land: { owned: ['bakery', 'front'] }, // 마을 내 땅(data/town_land.js): 처음엔 가게 + 문 앞 마당
    deco: { inv: {}, placed: [], sets: {}, zones: {}, presets: [null, null, null], token: { season: '', n: 0 } }, // 마을 꾸미기(data/town_deco.js): 보관함 · 놓인 장식 · 세트 · 구역 완성 · 프리셋 · 시즌 토큰
    monthly: { until: 0, daily: 0, last: '' }, // 월간 냥젤리(data/products.js monthlyJelly): 끝나는 시각 · 하루 몫 · 마지막으로 받은 날
    walk: { day: '', got: [] },  // 마을 산책 선물: 그날 연 상자 id (구역 성장과 무관한 하루 보상 — daily 와 같은 종류)
    account: { provider: 'guest', linkedAt: 0, rewarded: false, nudgeDay: '' }, // guest | google | apple
    social: { photo: '', msg: '', likes: 0, week: { key: '', sold: 0 }, liked: { day: '', ids: [] } },
    boostUntil: 0,      // 광고 부스트 종료 시각
    mini: { best: {}, plays: 0 },
    ing: { flour: 0, milk: 0, egg: 0 }, // 재료 3종
    goal: { i: 0, base: 0 },            // 현재 목표 번호 (data/goals.js)
    idle: { acc: 0, t: 0 },             // 반자동 수익: 쌓인 소수 코인 / 다음 틱까지 지난 초 (core/idle.js)
    care: { clean: 100 },               // 관리: 청결도 0~100 (먼지를 치우면 오른다)
    decor: {},                          // 꾸미기 가구 { decorId: true } (data/decor.js)
    dayT: 90,           // 게임 속 하루 진행(초). daynight.js
    stats: { sold: 0, served: 0, earned: 0, lost: 0, baked: 0, shelved: 0, pets: 0, visits: 0, cleans: 0, ticks: 0, rush: 0 },
    stations: { pantry: 1, oven: 1, shelf: 1, counter: 1 },
    breads: Object.fromEntries(BREADS.map((b) => [b.id, { unlocked: b.unlock === 0, stock: 0 }])),
    recipes: newRecipeBook(), // 시식 반죽 · 발견한 조합 · 진행 중인 오븐 한 칸
    ovenSlots: [], // [{ breadId, count, remain, total } | null]
    staff: { milk: false, calico: false, choco: false, cream: false },
    staffLv: { milk: 1, calico: 1, choco: 1, cream: 1 },
    tower: false,       // 캣타워 보유
    cat: { name: '', level: 1, love: 0, petEnergy: 0, petEnergyAt: now, accessory: 'none', coat: 'cheese', mood: 60, moodAt: now }, // coat: 털색 (data/coats.js)
    cards: {}, // { cardId: 획득 시각 }
    dex: {},   // 손님 도감 { customerId: 맞이한 횟수 }
    photos: [], // 사진 모드로 찍은 사진 [{ t, d(썸네일 dataURL) }]
    iap: { removeAds: false, starterPack: false, themePack: false },
    settings: { sound: true, clock: 'game' }, // clock: 'game' | 'real'
    tutorial: 0,
  };
}

// 저장본에 없는 필드는 기본값으로 채운다 (버전 업 시 필드 추가 대응)
function merge(base, saved) {
  for (const k of Object.keys(saved)) {
    const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    if (isObj(base[k]) && isObj(saved[k])) merge(base[k], saved[k]);
    else base[k] = saved[k];
  }
  return base;
}

export function loadState(openedAt) {
  S = defaultState();
  let fresh = false;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw);
      merge(S, o);
      if (!o.land) S.land = landFromOldSave(o);
      if (!o.onboarding) delete S.onboarding; // 기존 이용자를 신규로 편입하지 않는다
    } else fresh = true;
  } catch (e) {
    console.warn('세이브 로드 실패, 새 게임으로 시작', e);
    S = defaultState();
  }
  // 동적 모듈보다 먼저 도착한 시작 링크도 실제 수신 시각으로 검증한다.
  // 기존 세이브의 생성 시각과 오프라인 수입 시각은 건드리지 않는다.
  if (fresh && Number.isSafeInteger(openedAt) && openedAt > 0 && openedAt <= S.createdAt) S.createdAt = openedAt;
  // 타이틀에서 곧바로 종료해도 복구한 카드를 다시 지급하지 않는다.
  // 오프라인 수입 계산 전이므로 이때는 lastSeen을 갱신하지 않는다.
  const rivalSave = () => S.events && JSON.stringify([S.events, S.cards]);
  const before = rivalSave();
  migrate(S);
  S.v = SAVE_VERSION;
  if (fresh || before !== rivalSave()) writeLocal();
  return S;
}

// 예전 세이브 보정
function migrate(s) {
  if (!Number.isFinite(s.care?.clean)) s.care = { clean: 100 };
  s.care.clean = Math.max(0, Math.min(100, s.care.clean));
  const pending = s.pendingAway;
  if (!Number.isSafeInteger(pending?.gold) || pending.gold <= 0 || !Number.isFinite(pending.sec) || pending.sec < OFFLINE_POPUP_SEC || pending.sec > OFFLINE_MAX_SEC) s.pendingAway = null;
  s.dex ||= {};
  restoreRecipeBook(s);
  if ((s.v || 1) < 2) { // 주문 처리 시절 세이브: 가격표가 새 경제(8초당 1코인)에 맞게 줄었으니 골드도 같은 비율로 줄인다
    s.gold = Math.round(s.gold / 20);
    s.ovenSlots = [];
    for (const b of Object.values(s.breads)) b.stock = 0;
  }
  if (typeof s.ingredients === 'number') { // 재료가 한 종류였던 버전
    const each = Math.floor(s.ingredients / 3);
    s.ing = { flour: each, milk: each, egg: each };
    delete s.ingredients;
    if (s.stats.served > 0) { s.goal.i = 3; s.stats.baked ||= 1; s.stats.shelved ||= 1; }
  }
  // 로컬 복구 · 클라우드 가져오기 모두 첫 화면 전에 밀린 정산과 누락된 엔딩 카드를 반영한다.
  if (s.events) updateRival(s);
}

// 타이틀 · 딥링크에서도 마지막 플레이 시각을 보전해야 한다.
export function writeLocal() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn('세이브 실패', e); }
}

export function saveState() {
  if (!S) return;
  S.lastSeen = Date.now();
  advanceOnboarding(S, S.lastSeen);
  writeLocal();
}

/** 첫 유입 · 단계별 경과 시간은 기기 안에만 남긴다. */
export const exportSave = () => JSON.stringify({ ...S, photos: [], growth: undefined, onboarding: undefined });
/** 클라우드에서 받은 세이브로 교체 */
export function importSave(json) {
  const photos = S?.photos || [], growth = S?.growth;
  const o = JSON.parse(json);
  const onboarding = S && S.createdAt === o.createdAt ? S.onboarding : undefined;
  delete o.growth;
  delete o.onboarding;
  S = merge(defaultState(), o);
  if (onboarding) S.onboarding = onboarding;
  else delete S.onboarding; // 다른 가게를 복원한 기존 이용자
  if (!o.land) S.land = landFromOldSave(o);
  migrate(S);
  S.photos = photos;
  if (growth) S.growth = growth; // 기기 안 기록은 클라우드 세이브로 덮지 않는다
  S.v = SAVE_VERSION;
  saveState();
  return S;
}

export function resetState() {
  try { localStorage.removeItem(KEY); } catch { /* 저장소를 못 쓰는 환경 */ }
  S = null; // 리로드 직전 pagehide 저장으로 되살아나지 않게
}
