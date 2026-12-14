// Firebase 최소 서버 스키마 · 상한(오프라인 8시간, 행동력, 3분 미니게임, 재화 델타, 시간 조작, 중복 보상) 오프라인 검증 테스트.
// 실제 Firebase 프로젝트 값·네트워크 없이 node --test 또는 node 로 실행 가능하다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { detect: serverDetect } = require('../firebase/functions/detect.js');

// ── docs/firebase-minimal-server-spec.md 기준 상수 ──
export const LIMITS = Object.freeze({
  SAVE_MAX_BYTES: 400_000,
  PHOTO_MAX_BYTES: 120_000,
  NAME_MIN: 1,
  NAME_MAX: 8,
  MSG_MAX: 30,
  REPORT_MSG_MAX: 300,
  REPORT_DATA_MAX: 800,
  STAFF_MAX: 3,
  HELPERS_MAX: 5,
  DECOR_MAX: 64,
  SHOP_LV_MIN: 1,
  SHOP_LV_MAX: 5,
  CAT_LV_MIN: 1,
  CAT_LV_MAX: 10,
  ENERGY_MIN: 0,
  ENERGY_MAX: 30,
  ENERGY_REGEN_SEC: 180,
  MINI_COST: 5,
  TICK_SEC: 8,
  TICK_BASE: 1,
  OFFLINE_MIN_SEC: 60,
  OFFLINE_MAX_SEC: 8 * 60 * 60, // 28,800s (8시간 상한)
  CLOCK_BACK_MAX_SEC: 600,
  CLOCK_FORWARD_MAX_SEC: 300,
  OFFLINE_AWAY_GRACE_SEC: 120,
  GOLD_MAX: 999_999_999,
  GEMS_MAX: 5_000_000,
  GOLD_PER_SEC: 4_000,
  GOLD_BURST: 4_000_000, // 8시간 오프라인 정산 x2 + 오븐 러시 상한
  GEMS_FREE_PER_DAY: 400,
  WEEK_SOLD_MAX: 2_000_000,
  VISIT_DAILY_MAX: 5,
  VISIT_REWARD_GOLD_MAX: 50_000,
  EVENT_CLAIMED_MAX: 32,
  RUSH_DURATION_SEC: 180,
  RUSH_SCORE_MAX: 20_000,
  RUSH_GOLD_MAX: 500_000,
  RUSH_RUNS_PER_HOUR_MAX: 12,
  TTL_DAYS: 30,
});

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const PROVIDERS = new Set(['guest', 'google', 'apple']);
const OS_LIST = new Set(['ios', 'android', 'web']);
const REPORT_TYPES = new Set(['error', 'purchase', 'anomaly', 'account']);
const VISIT_KINDS = new Set(['visit', 'like']);

const isIntIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

export function validateUserDoc(doc) {
  const errs = [];
  if (!doc || typeof doc !== 'object') return ['user doc must be object'];
  if (!PROVIDERS.has(doc.provider)) errs.push('invalid provider');
  if (!OS_LIST.has(doc.os)) errs.push('invalid os');
  if (typeof doc.v !== 'string' || doc.v.length < 1 || doc.v.length > 16) errs.push('invalid version');
  if (typeof doc.save !== 'string' || doc.save.length >= LIMITS.SAVE_MAX_BYTES) errs.push('save exceeds limit');
  if (!Number.isInteger(doc.saveAt) || doc.saveAt <= 0) errs.push('invalid saveAt');
  const s = doc.sum;
  if (!s || typeof s !== 'object') {
    errs.push('sum must be object');
  } else {
    if (!isIntIn(s.gold, 0, LIMITS.GOLD_MAX)) errs.push('sum.gold out of range');
    if (!isIntIn(s.gems, 0, LIMITS.GEMS_MAX)) errs.push('sum.gems out of range');
    if (!isIntIn(s.earned, 0, Number.MAX_SAFE_INTEGER)) errs.push('sum.earned out of range');
    if (!isIntIn(s.sold, 0, Number.MAX_SAFE_INTEGER)) errs.push('sum.sold out of range');
    if (!isIntIn(s.shopLv, LIMITS.SHOP_LV_MIN, LIMITS.SHOP_LV_MAX)) errs.push('sum.shopLv out of range');
    if (!isIntIn(s.catLv, LIMITS.CAT_LV_MIN, LIMITS.CAT_LV_MAX)) errs.push('sum.catLv out of range');
    if (!isIntIn(s.energy, LIMITS.ENERGY_MIN, LIMITS.ENERGY_MAX)) errs.push('sum.energy out of range');
    if (!isIntIn(s.paid, 0, 20)) errs.push('sum.paid out of range');
    if (!isIntIn(s.paidGemsCount, 0, 10_000)) errs.push('sum.paidGemsCount out of range');
    if (!isIntIn(s.rushBest, 0, LIMITS.RUSH_SCORE_MAX)) errs.push('sum.rushBest out of range');
  }
  return errs;
}

export function validateSaveSummaryDoc(slot, doc) {
  const errs = [];
  if (!['latest', 'backup'].includes(slot)) errs.push('invalid save slot');
  if (!doc || typeof doc !== 'object') return ['save summary must be object'];
  if (!isIntIn(doc.schemaVersion, 1, 99)) errs.push('invalid schemaVersion');
  if (!isIntIn(doc.energy, LIMITS.ENERGY_MIN, LIMITS.ENERGY_MAX)) errs.push('energy out of range');
  if (!isIntIn(doc.decorCount, 0, LIMITS.DECOR_MAX)) errs.push('decorCount out of range');
  if (!isIntIn(doc.shopLv, LIMITS.SHOP_LV_MIN, LIMITS.SHOP_LV_MAX)) errs.push('shopLv out of range');
  if (!isIntIn(doc.catLv, LIMITS.CAT_LV_MIN, LIMITS.CAT_LV_MAX)) errs.push('catLv out of range');
  if (!isIntIn(doc.rushBest, 0, LIMITS.RUSH_SCORE_MAX)) errs.push('rushBest out of range');
  if ('entitlements' in doc) errs.push('client cannot write server-only entitlements');
  return errs;
}

export function validateShopDoc(doc, prev = null) {
  const errs = [];
  if (!doc || typeof doc !== 'object') return ['shop must be object'];
  if (typeof doc.name !== 'string' || doc.name.length < LIMITS.NAME_MIN || doc.name.length > LIMITS.NAME_MAX) errs.push('invalid shop name');
  if (typeof doc.msg !== 'string' || doc.msg.length > LIMITS.MSG_MAX) errs.push('shop msg too long');
  if (typeof doc.photo !== 'string' || doc.photo.length >= LIMITS.PHOTO_MAX_BYTES) errs.push('shop photo too large');
  if (!isIntIn(doc.shopLv, LIMITS.SHOP_LV_MIN, LIMITS.SHOP_LV_MAX)) errs.push('shopLv out of range');
  if (!isIntIn(doc.catLv, LIMITS.CAT_LV_MIN, LIMITS.CAT_LV_MAX)) errs.push('catLv out of range');
  if (!isIntIn(doc.weekSold, 0, LIMITS.WEEK_SOLD_MAX - 1)) errs.push('weekSold out of range');
  if (!Array.isArray(doc.staff) || doc.staff.length > LIMITS.STAFF_MAX) errs.push('staff limit exceeded');
  if (!Array.isArray(doc.helpers) || doc.helpers.length > LIMITS.HELPERS_MAX) errs.push('helpers limit exceeded');
  if (!prev) {
    if ('likes' in doc) errs.push('client cannot set likes on create');
    if ('hidden' in doc) errs.push('client cannot set hidden on create');
  } else {
    if ((doc.likes ?? 0) !== (prev.likes ?? 0)) errs.push('client cannot mutate server-only likes');
    if ((doc.hidden ?? false) !== (prev.hidden ?? false)) errs.push('client cannot mutate server-only hidden');
  }
  return errs;
}

export function validateSocialVisit(visitId, doc, dailyCountSoFar = 0) {
  const errs = [];
  if (!doc || typeof doc !== 'object') return ['visit must be object'];
  if (!doc.fromUid || !doc.toUid) errs.push('missing uid');
  if (doc.fromUid === doc.toUid) errs.push('cannot visit/like own shop');
  if (!DAY_RE.test(doc.day || '')) errs.push('invalid day format');
  if (!VISIT_KINDS.has(doc.kind)) errs.push('invalid visit kind');
  if (visitId !== `${doc.fromUid}_${doc.toUid}_${doc.day}`) errs.push('non-idempotent visitId');
  if (!isIntIn(doc.rewardGold, 0, LIMITS.VISIT_REWARD_GOLD_MAX)) errs.push('rewardGold out of range');
  if (dailyCountSoFar >= LIMITS.VISIT_DAILY_MAX) errs.push('daily visit/like cap exceeded');
  return errs;
}

export function validateEventParticipation(doc, prev = null) {
  const errs = [];
  if (!doc || typeof doc !== 'object') return ['event doc must be object'];
  if (typeof doc.uid !== 'string' || !doc.uid) errs.push('missing uid');
  if (typeof doc.eventId !== 'string' || doc.eventId.length < 1 || doc.eventId.length > 32) errs.push('invalid eventId');
  if (!isIntIn(doc.progress, 0, 100_000)) errs.push('progress out of range');
  if (!Array.isArray(doc.claimedSteps) || doc.claimedSteps.length > LIMITS.EVENT_CLAIMED_MAX) errs.push('claimedSteps out of range');
  if (Array.isArray(doc.claimedSteps) && new Set(doc.claimedSteps).size !== doc.claimedSteps.length) {
    errs.push('duplicate_reward_claim');
  }
  if (!prev) {
    if ('serverVerifiedRewards' in doc) errs.push('client cannot set serverVerifiedRewards');
  } else {
    if (doc.progress < prev.progress) errs.push('progress rollback');
    if (JSON.stringify(doc.serverVerifiedRewards || []) !== JSON.stringify(prev.serverVerifiedRewards || [])) {
      errs.push('client cannot mutate serverVerifiedRewards');
    }
  }
  return errs;
}

export function validateReportDoc(doc) {
  const errs = [];
  if (!doc || typeof doc !== 'object') return ['report must be object'];
  if (typeof doc.uid !== 'string' || !doc.uid) errs.push('missing uid');
  if (!REPORT_TYPES.has(doc.type)) errs.push('invalid report type');
  if (typeof doc.msg !== 'string' || doc.msg.length > LIMITS.REPORT_MSG_MAX) errs.push('msg exceeds 300 chars');
  if (typeof doc.data !== 'string' || doc.data.length > LIMITS.REPORT_DATA_MAX) errs.push('data exceeds 800 chars');
  if (!OS_LIST.has(doc.os)) errs.push('invalid os');
  if (typeof doc.v !== 'string' || doc.v.length > 16) errs.push('invalid version');
  if (/\b\d{3}-\d{4}-\d{4}\b/.test(`${doc.msg} ${doc.data}`)) errs.push('PII phone pattern forbidden in report');
  return errs;
}

/** 신코어 오프라인 정산 클램프 & 시간 조작 검증 */
export function evaluateOfflineClaim({ awaySec, serverDeltaSec, clientNowSec, serverNowSec, lastSeenSec, lastOfflineClaimSec = 0, coinsPerTick, adDouble = false }) {
  const flags = [];
  if (lastSeenSec - clientNowSec > LIMITS.CLOCK_BACK_MAX_SEC) flags.push('clock_back');
  if (clientNowSec - serverNowSec > LIMITS.CLOCK_FORWARD_MAX_SEC) flags.push('clock_forward');
  if (awaySec > serverDeltaSec + LIMITS.OFFLINE_AWAY_GRACE_SEC) flags.push('clock_forward');
  if (lastOfflineClaimSec > 0 && serverNowSec - lastOfflineClaimSec < LIMITS.OFFLINE_MIN_SEC && awaySec >= LIMITS.OFFLINE_MIN_SEC) {
    flags.push('offline_replay');
  }
  const clampedSec = Math.max(0, Math.min(LIMITS.OFFLINE_MAX_SEC, awaySec));
  if (clampedSec < LIMITS.OFFLINE_MIN_SEC) {
    return { clampedSec, ticks: 0, coins: 0, flags };
  }
  const ticks = Math.floor(clampedSec / LIMITS.TICK_SEC);
  const coins = Math.floor(ticks * coinsPerTick) * (adDouble ? 2 : 1);
  if (coins > LIMITS.GOLD_BURST) flags.push('gold_rate');
  return { clampedSec, ticks, coins, flags };
}

/** 신코어 델타 + 3분 오븐 러시 + 소모성 젤리 보정 이상 감지 */
export function evaluateEconomyDelta(prev, next, dtSec, { rushRun = null, claimId = null, claimedSet = new Set() } = {}) {
  const hits = [];
  const dt = Math.max(1, dtSec);
  const dEarned = (next.earned || 0) - (prev.earned || 0);
  const dGems = (next.gems || 0) - (prev.gems || 0);
  const paidMore = (next.paid || 0) > (prev.paid || 0) || (next.paidGemsCount || 0) > (prev.paidGemsCount || 0);

  if (dEarned > LIMITS.GOLD_BURST + LIMITS.GOLD_PER_SEC * dt) hits.push('gold_rate');
  if (dGems > 0 && !paidMore && dGems > LIMITS.GEMS_FREE_PER_DAY * Math.max(1, dt / 86400)) hits.push('gems_free');
  if (next.energy < LIMITS.ENERGY_MIN || next.energy > LIMITS.ENERGY_MAX) hits.push('rush_freq_abuse');
  if (rushRun) {
    if (rushRun.durationSec > LIMITS.RUSH_DURATION_SEC + 5 || rushRun.score > LIMITS.RUSH_SCORE_MAX || rushRun.gold > LIMITS.RUSH_GOLD_MAX) {
      hits.push('rush_score_overflow');
    }
    if ((rushRun.runsInLastHour || 0) > LIMITS.RUSH_RUNS_PER_HOUR_MAX) {
      hits.push('rush_freq_abuse');
    }
  }
  if (claimId && claimedSet.has(claimId)) hits.push('duplicate_reward_claim');
  return hits;
}

// ── 테스트 케이스 ──

test('users / saves / shops 최소 스키마 정상 통과 및 상한 위반 차단', () => {
  const validUser = {
    provider: 'google',
    os: 'ios',
    v: '0.7.0',
    save: JSON.stringify({ gold: 120, shopLv: 1 }),
    saveAt: 1_765_000_000_000,
    sum: { gold: 120, gems: 50, earned: 300, sold: 12, shopLv: 1, catLv: 2, energy: 25, paid: 0, paidGemsCount: 0, rushBest: 420 },
  };
  assert.deepEqual(validateUserDoc(validUser), []);

  const badUser = {
    ...validUser,
    provider: 'facebook',
    save: 'x'.repeat(LIMITS.SAVE_MAX_BYTES),
    sum: { ...validUser.sum, shopLv: 6, catLv: 11, energy: 35, rushBest: 99_999 },
  };
  const userErrs = validateUserDoc(badUser);
  assert.ok(userErrs.includes('invalid provider'));
  assert.ok(userErrs.includes('save exceeds limit'));
  assert.ok(userErrs.includes('sum.shopLv out of range'));
  assert.ok(userErrs.includes('sum.catLv out of range'));
  assert.ok(userErrs.includes('sum.energy out of range'));
  assert.ok(userErrs.includes('sum.rushBest out of range'));

  assert.deepEqual(validateSaveSummaryDoc('latest', { schemaVersion: 2, energy: 30, decorCount: 12, shopLv: 3, catLv: 5, rushBest: 1500 }), []);
  assert.ok(validateSaveSummaryDoc('latest', { schemaVersion: 2, energy: 31, decorCount: 12, shopLv: 3, catLv: 5, rushBest: 0, entitlements: { removeAds: true } }).includes('client cannot write server-only entitlements'));

  const validShop = { name: '모찌', msg: '놀러 오세요', photo: '', shopLv: 2, catLv: 4, weekSold: 120, staff: ['milk'], helpers: ['latte'] };
  assert.deepEqual(validateShopDoc(validShop), []);
  assert.ok(validateShopDoc({ ...validShop, likes: 999 }).includes('client cannot set likes on create'));
  assert.ok(validateShopDoc({ ...validShop, hidden: false }, { ...validShop, likes: 5, hidden: true }).includes('client cannot mutate server-only hidden'));
});

test('social_visits · events · reports 멱등성, 중복 보상 차단, PII/크기 상한 검증', () => {
  const visit = { fromUid: 'u1', toUid: 'u2', day: '2026-12-13', kind: 'like', rewardGold: 180 };
  assert.deepEqual(validateSocialVisit('u1_u2_2026-12-13', visit, 4), []);
  assert.ok(validateSocialVisit('u1_u1_2026-12-13', { ...visit, toUid: 'u1' }, 0).includes('cannot visit/like own shop'));
  assert.ok(validateSocialVisit('u1_u2_2026-12-13', visit, 5).includes('daily visit/like cap exceeded'));
  assert.ok(validateSocialVisit('random-id', visit, 0).includes('non-idempotent visitId'));

  const ev = { uid: 'u1', eventId: 'winter_2026', progress: 10, claimedSteps: ['step_1', 'step_2'] };
  assert.deepEqual(validateEventParticipation(ev), []);
  assert.ok(validateEventParticipation({ ...ev, claimedSteps: ['step_1', 'step_1'] }).includes('duplicate_reward_claim'));
  assert.ok(validateEventParticipation({ ...ev, progress: 5 }, ev).includes('progress rollback'));
  assert.ok(validateEventParticipation({ ...ev, serverVerifiedRewards: ['vip'] }, ev).includes('client cannot mutate serverVerifiedRewards'));

  const rep = { uid: 'u1', type: 'error', msg: 'webgl context lost', data: '{"scene":"cat3d"}', os: 'android', v: '0.7.0' };
  assert.deepEqual(validateReportDoc(rep), []);
  assert.ok(validateReportDoc({ ...rep, msg: 'a'.repeat(301) }).includes('msg exceeds 300 chars'));
  assert.ok(validateReportDoc({ ...rep, data: '010-1234-5678' }).includes('PII phone pattern forbidden in report'));
});

test('오프라인 8시간(28,800초) 상한 클램프 및 시계 조작·중복 수령 감지', () => {
  // 초기 8초당 1코인, 10시간 비워도 8시간(3600틱)으로 상한 클램프
  const normal = evaluateOfflineClaim({
    awaySec: 10 * 3600,
    serverDeltaSec: 10 * 3600,
    clientNowSec: 100_000,
    serverNowSec: 100_000,
    lastSeenSec: 100_000 - 10 * 3600,
    coinsPerTick: 1,
    adDouble: true,
  });
  assert.equal(normal.clampedSec, LIMITS.OFFLINE_MAX_SEC);
  assert.equal(normal.ticks, 3600);
  assert.equal(normal.coins, 7200);
  assert.deepEqual(normal.flags, []);

  // 60초 미만은 보상 0
  const tooShort = evaluateOfflineClaim({
    awaySec: 45,
    serverDeltaSec: 45,
    clientNowSec: 10_000,
    serverNowSec: 10_000,
    lastSeenSec: 9_955,
    coinsPerTick: 10,
  });
  assert.equal(tooShort.coins, 0);
  assert.deepEqual(tooShort.flags, []);

  // 기기 시계를 앞으로 돌려 8시간 청구했지만 서버 경과는 10초뿐
  const tamperedForward = evaluateOfflineClaim({
    awaySec: 8 * 3600,
    serverDeltaSec: 10,
    clientNowSec: 200_000,
    serverNowSec: 171_210,
    lastSeenSec: 171_200,
    coinsPerTick: 5,
  });
  assert.ok(tamperedForward.flags.includes('clock_forward'));

  // 기기 시계 후퇴 + 오프라인 연속 재청구
  const tamperedBackReplay = evaluateOfflineClaim({
    awaySec: 120,
    serverDeltaSec: 120,
    clientNowSec: 50_000,
    serverNowSec: 50_000,
    lastSeenSec: 51_000,
    lastOfflineClaimSec: 49_980,
    coinsPerTick: 2,
  });
  assert.ok(tamperedBackReplay.flags.includes('clock_back'));
  assert.ok(tamperedBackReplay.flags.includes('offline_replay'));
});

test('재화 델타 · 3분 오븐 러시 상한 · 소모성 젤리 오탐 방지 · 기존 detect.js 호환', () => {
  const prev = { gold: 1000, gems: 100, earned: 5000, sold: 20, shopLv: 3, catLv: 5, energy: 25, paid: 0, paidGemsCount: 0 };

  // 소모성 젤리(gems_l +1200) 결제 시 paidGemsCount 증가 → gems_free 오탐 없음
  const paidGemNext = { ...prev, gems: 1300, earned: 12_000, energy: 20, paidGemsCount: 1 };
  assert.deepEqual(evaluateEconomyDelta(prev, paidGemNext, 120), []);

  // 결제 없이 젤리 급증 + 골드 급증 + 3분 러시 점수 초과 + 중복 보상
  const cheatNext = { ...prev, gems: 5000, earned: 50_000_000, energy: 35 };
  const hits = evaluateEconomyDelta(prev, cheatNext, 60, {
    rushRun: { durationSec: 180, score: 25_000, gold: 900_000, runsInLastHour: 15 },
    claimId: 'attend:2026-12-13',
    claimedSet: new Set(['attend:2026-12-13']),
  });
  assert.ok(hits.includes('gold_rate'));
  assert.ok(hits.includes('gems_free'));
  assert.ok(hits.includes('rush_score_overflow'));
  assert.ok(hits.includes('rush_freq_abuse'));
  assert.ok(hits.includes('duplicate_reward_claim'));

  // 기존 firebase/functions/detect.js 에 신코어 limits 주입 시 정상/치트 판별 호환 확인
  const newLimits = { goldBurst: LIMITS.GOLD_BURST, goldPerSec: LIMITS.GOLD_PER_SEC, gemsFreePerDay: LIMITS.GEMS_FREE_PER_DAY };
  assert.deepEqual(serverDetect(prev, { ...prev, earned: prev.earned + 3_140_000 }, 30, newLimits), []);
  assert.ok(serverDetect(prev, { ...prev, earned: prev.earned + 9_000_000 }, 30, newLimits).some((h) => h.rule === 'gold_rate'));
});
