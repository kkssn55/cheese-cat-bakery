// 밸런스 공식 모음. 숫자 조정은 여기와 data/ 만 건드리면 된다.
import { BREADS } from '../data/breads.js';
import { STAFF } from '../data/staff.js';

export const OFFLINE_MAX_SEC = 4 * 60 * 60;
export const OFFLINE_MIN_SEC = 60;
export const STATION_MAX_LV = 15;
export const CAT_MAX_LV = 10;
export const PET_ENERGY_MAX = 15;
export const PET_ENERGY_REGEN_SEC = 20;
export const PET_LOVE = 2;
export const QUEUE_MAX = 4;

const UPGRADE = {
  pantry:  { base: 40,  growth: 1.6 },
  oven:    { base: 80,  growth: 1.7 },
  shelf:   { base: 60,  growth: 1.6 },
  counter: { base: 100, growth: 1.7 },
};
export const STATION_NAMES = { pantry: '재료 창고', oven: '오븐', shelf: '진열대', counter: '계산대' };

export const upgradeCost = (S, st) => Math.round(UPGRADE[st].base * UPGRADE[st].growth ** (S.stations[st] - 1));

// 재료 창고
export const pantryCap = (lv) => 20 + 15 * (lv - 1);
export const tapGain = (lv) => lv;
export const autoRate = (S) => (0.3 + 0.2 * S.stations.pantry) * (S.staff.milk ? 4 : 1); // 재료/초

// 오븐
export const ovenSlots = (lv) => 1 + (lv >= 3 ? 1 : 0) + (lv >= 6 ? 1 : 0);
export const ovenBatch = (lv) => 2 + Math.floor((lv - 1) / 2);
export const bakeTime = (S, bread) => bread.time / (1 + 0.15 * (S.stations.oven - 1));
export const bakeCost = (S, bread) => bread.cost * ovenBatch(S.stations.oven);

// 진열대
export const shelfCap = (lv) => 6 + 3 * (lv - 1);

// 판매가: 계산대 레벨 +5%/Lv, 내 고양이 호감도 +3%/Lv
export const priceBonus = (S) => 1 + 0.05 * (S.stations.counter - 1) + 0.03 * (S.cat.level - 1);
export const priceOf = (S, bread) => Math.round(bread.price * priceBonus(S));
export const cashierTime = (S) => 1.6 / (1 + 0.1 * (S.stations.counter - 1));

// 손님
export const unlockedBreads = (S) => BREADS.filter((b) => S.breads[b.id].unlocked);
export const spawnInterval = (S) => 5.5 / (1 + 0.18 * (unlockedBreads(S).length - 1) + 0.04 * (S.stations.shelf - 1));
export const maxCustomers = (S) => 3 + unlockedBreads(S).length;

// 오프라인 수익(골드/초): 직원이 많을수록 효율 증가
export const staffCount = (S) => STAFF.filter((s) => S.staff[s.id]).length;
export function offlineRate(S) {
  const un = unlockedBreads(S);
  const avg = (f) => un.reduce((a, b) => a + f(b), 0) / un.length;
  const demand = avg((b) => priceOf(S, b)) * 1.35 / spawnInterval(S); // 손님 수요 기준
  const supply = autoRate(S) * avg((b) => priceOf(S, b) / b.cost);    // 재료 공급 기준
  const eff = 0.2 + 0.2 * staffCount(S);
  return Math.min(demand, supply) * eff;
}

// 호감도
export const loveNeed = (lv) => Math.round(40 + 30 * (lv - 1) ** 1.5);
