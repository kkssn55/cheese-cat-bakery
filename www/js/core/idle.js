// 반자동 수익(방치 경영)의 모든 공식. 브라우저 없이 node 에서도 돈다 (tools/idle_sim.mjs 가 수치를 검증한다).
//   틱마다 받는 코인 = 기본 1 × 레벨 배율 × 꾸미기 배율 × 관리 배율 × 고양이 배율 × 직원 배율 × 이벤트/부스트
//   TICK_SEC(8초)마다 한 번. 소수점은 S.idle.acc 에 쌓였다가 1코인이 되면 나간다.
import { DECOR, DECOR_BY_ID } from '../data/decor.js';
import { BREADS } from '../data/breads.js';
import { activeEvents, BOOST_MULT } from '../data/meta.js';
import { beautyBonus } from '../data/town_deco.js';

export const TICK_SEC = 8;           // 수익 틱 간격
export const TICK_BASE = 1;          // 초기: 8초당 1코인
export const OFFLINE_MAX_SEC = 8 * 60 * 60;
export const OFFLINE_MIN_SEC = 60;
/** 이보다 짧게 비웠으면 '다녀오셨어요!' 창 없이 바로 받는다(12-16 QA: 잠깐 나갔다 와도 매번 창이 떠 흐름이 끊겼다).
 *  광고 2배는 이 시간 이상일 때만 권한다 — 몇십 코인을 위해 광고를 권하지 않는다 */
export const OFFLINE_POPUP_SEC = 30 * 60;
export const CLEAN_DECAY_SEC = 3 * 60 * 60; // 청결도 100 → 0 걸리는 시간 (베리가 있으면 2배 느리게)
export const CLEAN_PER_DUST = 15;    // 먼지 하나 치우면 오르는 청결도
export const MOOD_HAPPY = 70;

// ── 배율 ──
/** 레벨 배율: 가게 확장 단계 + 관리 시설(재료 창고·오븐·진열대·계산대) 레벨 + 배운 메뉴 수 */
export const stationSum = (S) => S.stations.pantry + S.stations.oven + S.stations.shelf + S.stations.counter;
export const menuCount = (S) => BREADS.filter((b) => S.breads[b.id].unlocked).length;
/** 가게 확장 배율: 단계마다 +50% (1단계 ×1.0 → 5단계 ×3.0). 확장 창 · 수익 창 · 밸런스 표가 모두 이 값을 쓴다 */
export const SHOP_STEP = 0.5;
export const shopMult = (lv) => 1 + SHOP_STEP * (lv - 1);
export const levelMult = (S) => shopMult(S.shopLv) * (1 + 0.12 * (stationSum(S) - 4)) * (1 + 0.15 * (menuCount(S) - 1));

/** 꾸미기 배율: 자리마다 가장 높은 단계 하나만 친다 */
export function decorBest(S) {
  const best = {};
  for (const d of DECOR) if (S.decor?.[d.id] && (!best[d.slot] || best[d.slot].tier < d.tier)) best[d.slot] = d;
  return best;
}
/** 가게 가구 + 마을 꾸미기 아름다움(data/town_deco.js beautyBonus, 최대 +15%) */
export const decorBonus = (S) => Object.values(decorBest(S)).reduce((a, d) => a + d.bonus, 0) + beautyBonus(S);
export const decorMult = (S) => 1 + decorBonus(S);

/** 관리 배율: 먼지가 안 보이는 동안(청결도 CLEAN_FULL 이상) ×1.00, 그 아래로 0 → ×0.75 까지 줄어든다 (먼지를 방치하면 수익이 줄어든다).
 *  바닥에 먼지가 보일 때부터만 깎아서, 새 게임 첫 틱이 HUD 그대로 8초당 1코인이다(청결도는 오픈하자마자 조금씩 줄기 시작한다). */
export const CLEAN_FULL = 90;
export const cleanMult = (clean) => 0.75 + 0.25 * Math.max(0, Math.min(CLEAN_FULL, clean)) / CLEAN_FULL;
/** 고양이 배율: 호감도 Lv 당 +5%, 기분이 좋으면(70+) +10% */
export const catMult = (S, mood = S.cat.mood) => (1 + 0.05 * (S.cat.level - 1)) * (mood >= MOOD_HAPPY ? 1.1 : 1);

const STAFF_BONUS = { milk: 0.2, calico: 0.25, choco: 0.3 }; // 크림은 수익이 아니라 호감도(core/rules.js loveBonus)
const HELPER_BONUS = { latte: 0.15, mocha: 0.2, berry: 0.1, mint: 0.25, star: 0.35 };
export const staffBonus = (id, lv) => STAFF_BONUS[id] * (1 + 0.25 * (lv - 1));
export const helperBonus = (id) => HELPER_BONUS[id] || 0;
/** 직원 배율: 정직원(레벨이 오르면 커진다) + 아르바이트생 */
export const crewMult = (S) => 1
  + Object.keys(STAFF_BONUS).reduce((a, id) => a + (S.staff[id] ? staffBonus(id, S.staffLv[id]) : 0), 0)
  + Object.keys(HELPER_BONUS).reduce((a, id) => a + (S.helpers[id] ? HELPER_BONUS[id] : 0), 0);

const evMult = (now) => activeEvents(new Date(now)).reduce((a, e) => a * (e.price || 1), 1);
export const boostMult = (S, now = Date.now()) => (S.boostUntil > now ? BOOST_MULT : 1);

/** 틱 하나에 받는 코인(소수). opt.clean / opt.mood 로 바꿔 계산할 수 있다 (오프라인 평균용) */
export function coinsPerTick(S, { now = Date.now(), clean = S.care.clean, mood = S.cat.mood, live = true } = {}) {
  const base = TICK_BASE * levelMult(S) * decorMult(S) * cleanMult(clean) * catMult(S, mood) * crewMult(S);
  return live ? base * evMult(now) * boostMult(S, now) : base;
}
export const coinsPerSec = (S, opt) => coinsPerTick(S, opt) / TICK_SEC;
/** 가게 단계만 바꿨을 때 틱당 코인(이벤트 · 부스트 제외 — 화면에 "확장하면 얼마" 로 보여 주는 값). 저장 상태는 건드리지 않는다 */
export const tickAtShop = (S, lv) => coinsPerTick({ ...S, shopLv: lv }, { live: false });
/** 다음 틱까지 남은 비율 0~1 (HUD 진행 막대) */
export const tickProgress = (S) => Math.max(0, Math.min(1, (S.idle?.t || 0) / TICK_SEC));

/** 지금 배율 내역 (UI 표시 · 테스트용) */
export const breakdown = (S) => ({
  level: levelMult(S), decor: decorMult(S), clean: cleanMult(S.care.clean), cat: catMult(S), crew: crewMult(S),
});

// ── 청결도 ──
export const cleanDecayPerSec = (S) => 100 / CLEAN_DECAY_SEC / (S.helpers.berry ? 2 : 1);
/** sec 동안의 평균 청결도 (일정한 속도로 줄다가 0 에서 멈춘다) */
export function avgClean(c0, rate, sec) {
  if (sec <= 0) return c0;
  const t0 = c0 / rate, t = Math.min(sec, t0);
  return (c0 * t - (rate * t * t) / 2) / sec;
}
/** 먼지 개수: 청결도가 떨어질수록 바닥에 보인다 (최대 5개) */
export const dustCount = (clean) => Math.min(5, Math.max(0, Math.ceil((CLEAN_FULL - clean) / CLEAN_PER_DUST)));

// ── 오프라인 정산 ──
/** 자리를 비운 시간(초)에 대한 정산. 최대 8시간. 이벤트·부스트는 빼고, 청결도는 그동안의 평균으로 친다. */
export function offlineIncome(S, awaySec) {
  const sec = Math.max(0, Math.min(OFFLINE_MAX_SEC, awaySec));
  if (sec < OFFLINE_MIN_SEC) return { coins: 0, sec, ticks: 0, clean: S.care.clean };
  const rate = cleanDecayPerSec(S);
  const clean = avgClean(S.care.clean, rate, sec);
  const mood = S.tower ? Math.max(S.cat.mood, 50) : Math.min(S.cat.mood, MOOD_HAPPY - 1); // 기분 보너스는 접속 중에만
  const ticks = Math.floor(sec / TICK_SEC);
  const coins = Math.floor(ticks * coinsPerTick(S, { clean, mood, live: false }));
  return { coins, sec, ticks, clean, endClean: Math.max(0, S.care.clean - rate * sec) };
}

// ── 비용 ──
const UPGRADE = { pantry: { base: 15, growth: 1.55 }, oven: { base: 20, growth: 1.6 }, shelf: { base: 25, growth: 1.55 }, counter: { base: 30, growth: 1.6 } };
export const upgradeCost = (S, st) => Math.round(UPGRADE[st].base * UPGRADE[st].growth ** (S.stations[st] - 1));
export const decorPrice = (id) => DECOR_BY_ID[id];
