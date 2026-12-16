// 밸런스 공식 모음. 숫자 조정은 여기 · core/idle.js · data/ 만 건드리면 된다.
// 돈벌이는 반자동이다: 8초마다 코인이 들어오고(core/idle.js), 꾸미기 · 관리 · 직원 · 고양이가 그 배율을 올린다.
import { BREADS } from '../data/breads.js';
import { STAFF } from '../data/staff.js';
import { SHOP_LEVELS } from '../data/meta.js';
import * as I from './idle.js';

export { OFFLINE_MAX_SEC, OFFLINE_MIN_SEC, upgradeCost } from './idle.js';
export const STATION_MAX_LV = 15;
export const CAT_MAX_LV = 10;
export const PET_ENERGY_MAX = 10;  // 하트: 손님이 다녀갈 때마다 1개씩 쌓이고, 쓰다듬을 때 쓴다
export const PET_LOVE = 4;
export const STAFF_MAX_LV = 10;
export const TOWER_COST = 250;
export const MOOD_DECAY_SEC = 60;   // 기분 1 감소에 걸리는 시간
export const PHOTO_MAX = 12;
export const MAX_GUESTS = 3;        // 매장 안 손님 수 (진열대 앞 자리 수와 같다: 겹치지 않게)

export const STATION_NAMES = { pantry: '재료 창고', oven: '오븐', shelf: '진열대', counter: '계산대' };
/** 관리 시설의 역할(업그레이드 말풍선에 쓰는 한 줄) */
export const STATION_ROLE = { pantry: '재료를 넉넉히', oven: '빵을 더 맛있게', shelf: '진열을 보기 좋게', counter: '손님을 기분 좋게' };

// 가게 확장 · 부스트
export const shopDef = (S) => SHOP_LEVELS[S.shopLv - 1];
export const stationCap = (S) => Math.min(STATION_MAX_LV, shopDef(S).stationCap);
export const nextShop = (S) => SHOP_LEVELS[S.shopLv] || null;
export const boosted = (S) => S.boostUntil > Date.now();
export const passActive = (S) => S.pass.premium;

export const unlockedBreads = (S) => BREADS.filter((b) => S.breads[b.id].unlocked);
export const staffCount = (S) => STAFF.filter((s) => S.staff[s.id]).length;

// 직원 레벨
export const staffLvCost = (S, def) => Math.round(def.cost * 0.6 * 1.6 ** (S.staffLv[def.id] - 1));
// 크림(perk 'love'): 쓰다듬을 때 호감도 +25%, 레벨당 +25%씩(직원 수익 배율과 같은 곡선). 골드와 무관 → 서버 이상 감지 한도와 무관
export const CREAM_LOVE = 0.25;
export const loveBonusAt = (lv) => CREAM_LOVE * (1 + 0.25 * (lv - 1));
export const loveBonus = (S) => (S.staff.cream ? loveBonusAt(S.staffLv.cream || 1) : 0);
export const staffEffect = (S, id, lv = S.staffLv[id]) => (STAFF.find((s) => s.id === id)?.perk === 'love'
  ? `쓰다듬기 호감도 +${Math.round(loveBonusAt(lv) * 100)}%` : `수익 +${Math.round(I.staffBonus(id, lv) * 100)}%`);

/** 접속 중 초당 코인 (팝업 · 미니게임 보상 기준) */
export const offlineRate = (S) => I.coinsPerSec(S, { live: false });

// 기분: 70 이상이면 호감도 획득 1.5배, 수익 +10%
export const moodLoveMult = (S) => (S.cat.mood >= 70 ? 1.5 : 1);
export const moodLabel = (m) => (m >= 70 ? '행복해요' : m >= 40 ? '보통이에요' : '심심해요');
/** 고양이가 물어 오는 선물: 지금 수익 약 1분어치 */
export const giftGold = (S) => Math.max(5, Math.round(offlineRate(S) * 60 * (0.6 + S.cat.mood / 100)));

// 호감도
export const loveNeed = (lv) => Math.round(40 + 30 * (lv - 1) ** 1.5);
