// 밸런스 공식 모음. 숫자 조정은 여기와 data/ 만 건드리면 된다.
import { BREADS } from '../data/breads.js';
import { STAFF } from '../data/staff.js';
import { SHOP_LEVELS, activeEvents, BOOST_MULT } from '../data/meta.js';

export const OFFLINE_MAX_SEC = 8 * 60 * 60;
export const OFFLINE_MIN_SEC = 60;
export const STATION_MAX_LV = 15;
export const CAT_MAX_LV = 10;
export const PET_ENERGY_MAX = 10;  // 하트: 손님이 빵을 사 갈 때마다 1개씩 쌓이고, 쓰다듬을 때 쓴다
export const PET_LOVE = 4;
export const QUEUE_MAX = 4;
export const BAKE_QUEUE_MAX = 3;   // 오븐이 꽉 찼을 때 미리 예약해 둘 수 있는 굽기 수
export const FRESH_SEC = 3.5;      // 다 구워진 뒤 이 시간 안에 직접 꺼내면 '갓 구운 덤' +1. 지나면 알아서 진열된다
export const COMBO_SEC = 6;        // 직접 계산한 뒤 이 시간 안에 또 계산하면 콤보가 이어진다
export const COMBO_STEP = 0.05, COMBO_MAX = 5; // 콤보 1단계마다 판매가 +5% (최대 ×5 = +20%)
export const GREET = { patience: 8, tip: 0.25 }; // 손님을 톡 해서 인사: 기다려 주는 시간 +8초, 팁 확률 +25%p (손님마다 한 번)
export const BIG_ORDER = { after: 12, chance: 0.08, pay: 1.3, patience: [26, 32] }; // 큰 주문 손님: 손님 12명 이후, 값 1.3배
export const STAFF_MAX_LV = 10;
export const TOWER_COST = 500;
export const MOOD_DECAY_SEC = 60;   // 기분 1 감소에 걸리는 시간
export const PHOTO_MAX = 12;

const UPGRADE = {
  pantry:  { base: 60,  growth: 1.6 },
  oven:    { base: 80,  growth: 1.7 },
  shelf:   { base: 90,  growth: 1.6 },
  counter: { base: 120, growth: 1.7 },
};
export const STATION_NAMES = { pantry: '재료 창고', oven: '오븐', shelf: '진열대', counter: '계산대' };

// 가게 확장 · 알바생 · 이벤트 · 부스트
export const shopDef = (S) => SHOP_LEVELS[S.shopLv - 1];
export const stationCap = (S) => Math.min(STATION_MAX_LV, shopDef(S).stationCap);
export const nextShop = (S) => SHOP_LEVELS[S.shopLv] || null;
const ev = (key, base) => activeEvents().reduce((a, e) => (e[key] ? (base === 1 ? a * e[key] : a + e[key]) : a), base);
export const boosted = (S) => S.boostUntil > Date.now();
export const incomeMult = (S) => (1 + 0.05 * (S.shopLv - 1)) * (S.helpers.mocha ? 1.1 : 1) * (S.helpers.star ? 1.15 : 1)
  * ev('price', 1) * (boosted(S) ? BOOST_MULT : 1);
export const passActive = (S) => S.pass.premium;

export const upgradeCost = (S, st) => Math.round(UPGRADE[st].base * UPGRADE[st].growth ** (S.stations[st] - 1));

// 재료 창고
export const pantryCap = (lv) => 10 + 6 * (lv - 1); // 재료 종류마다
export const tapGain = (lv) => lv;
export const autoRate = (S) => (0.3 + 0.2 * S.stations.pantry) * (S.staff.milk ? 3.4 + 0.6 * S.staffLv.milk : 1); // 재료/초

// 오븐
export const ovenSlots = (lv) => 2 + (lv >= 3 ? 1 : 0) + (lv >= 6 ? 1 : 0); // 처음부터 두 판을 동시에 굽는다
export const ovenBatch = (lv) => 2 + Math.floor((lv - 1) / 2);
export const bakeTime = (S, bread) => bread.time / (1 + 0.15 * (S.stations.oven - 1));
export const bakeCost = (S, bread) => bread.cost * ovenBatch(S.stations.oven);
/** 한 번 굽는 데 드는 재료 { flour, milk, egg } */
export const bakeNeeds = (S, bread) => Object.fromEntries(Object.entries(bread.recipe).map(([k, n]) => [k, n * ovenBatch(S.stations.oven)]));
/** 지금 배운 빵에 쓰이는 재료만 창고에 나온다 */
export const usedIngredients = (S) => [...new Set(unlockedBreads(S).flatMap((b) => Object.keys(b.recipe)))];
export const lacking = (S, bread) => Object.entries(bakeNeeds(S, bread)).filter(([k, n]) => S.ing[k] < n).map(([k]) => k);

// 진열대
export const shelfCap = (lv) => 6 + 3 * (lv - 1);

// 판매가: 계산대 레벨 +5%/Lv, 내 고양이 호감도 +3%/Lv
export const LOVE_PRICE = 0.05; // 호감도 레벨당 판매가
export const priceBonus = (S) => (1 + 0.05 * (S.stations.counter - 1) + LOVE_PRICE * (S.cat.level - 1)) * incomeMult(S);
export const priceOf = (S, bread) => Math.round(bread.price * priceBonus(S));
export const cashierTime = (S) => 1.6 / (1 + 0.1 * (S.stations.counter - 1)) / (1 + 0.15 * (S.staffLv.calico - 1));
export const tipChance = (S) => 0.15 + (S.staff.calico ? 0.03 * (S.staffLv.calico - 1) : 0) + (S.helpers.berry ? 0.1 : 0) + (S.cat.mood >= 70 ? 0.2 : 0) + ev('tip', 0); // 고양이가 행복하면 팁이 잘 나온다

// 직원 레벨
export const staffLvCost = (S, def) => Math.round(def.cost * 0.6 * 1.6 ** (S.staffLv[def.id] - 1));
export const chocoSpeed = (S) => 130 * (1 + 0.08 * (S.staffLv.choco - 1));
export const chocoBonus = (S) => 0.06 * (S.staffLv.choco - 1); // 진열할 때 빵 +1 확률
export const staffEffect = (S, id, lv = S.staffLv[id]) => ({
  milk: `재료 생산 ${(3.4 + 0.6 * lv).toFixed(1)}배`,
  calico: `계산 속도 +${15 * (lv - 1)}% · 팁 확률 ${15 + 3 * (lv - 1)}%`,
  choco: `이동 속도 +${8 * (lv - 1)}% · 덤 확률 ${6 * (lv - 1)}%`,
}[id]);

// 손님
export const unlockedBreads = (S) => BREADS.filter((b) => S.breads[b.id].unlocked);
export const baseSpawn = (S) => 5.5 / (1 + 0.18 * (unlockedBreads(S).length - 1) + 0.04 * (S.stations.shelf - 1)) / (S.helpers.latte ? 1.2 : 1);
export const spawnInterval = (S) => baseSpawn(S) / ev('visit', 1);
export const maxCustomers = (S) => 2 + S.shopLv + unlockedBreads(S).length;
export const comboBonus = (n) => COMBO_STEP * (Math.min(COMBO_MAX, Math.max(1, n)) - 1);
export const bigOrderQty = (S) => (ovenBatch(S.stations.oven) >= 4 ? 4 : 3);
/** 손님 흐름 조절: 가게가 한가하면 다음 손님이 빨리 오고, 빵을 못 사고 기다리는 손님이나 줄이 길면 늦게 온다.
 *  starved = 품절로 기다리는 손님 수, queue = 계산 줄 길이, inShop = 가게 안 손님 수 */
export const flowFactor = ({ starved, queue, inShop }) =>
  (inShop === 0 ? 0.35 : Math.max(0.9, Math.min(2.2, 0.9 + 0.35 * starved + 0.25 * Math.max(0, queue - 2))));
/** 시간대: 점심(12시)과 저녁(18시) 무렵에는 손님이 완만하게 늘고, 한밤에는 조금 뜸하다 */
export const rushFactor = (hour) => {
  const bump = Math.exp(-((hour - 12.3) ** 2) / 2) + Math.exp(-((hour - 18) ** 2) / 2);
  const night = hour >= 22 || hour < 5 ? 1 : 0;
  return 1 / (1 + 0.25 * Math.min(1, bump)) * (1 + 0.15 * night);
};

// 오프라인 수익(골드/초): 직원이 많을수록 효율 증가
export const staffCount = (S) => STAFF.filter((s) => S.staff[s.id]).length;
export const offlineEff = (S) => 0.1 + 0.15 * staffCount(S) + (S.helpers.mint ? 0.15 : 0) + (passActive(S) ? 0.2 : 0); // 직원 0마리 10% → 3마리 55%
export function offlineRate(S) {
  const un = unlockedBreads(S);
  const avg = (f) => un.reduce((a, b) => a + f(b), 0) / un.length;
  const steady = (1 + 0.05 * (S.shopLv - 1)) * (S.helpers.mocha ? 1.1 : 1) * (S.helpers.star ? 1.15 : 1) / incomeMult(S); // 이벤트·부스트 제외
  const demand = avg((b) => priceOf(S, b)) * 1.35 / baseSpawn(S);     // 손님 수요 기준
  const supply = autoRate(S) * avg((b) => priceOf(S, b) / b.cost);    // 재료 공급 기준
  return Math.min(demand, supply) * steady * offlineEff(S);
}

// 기분: 70 이상이면 호감도 획득 1.5배, 선물도 커진다
export const moodLoveMult = (S) => (S.cat.mood >= 70 ? 1.5 : 1);
export const moodLabel = (m) => (m >= 70 ? '행복해요' : m >= 40 ? '보통이에요' : '심심해요');
export const giftGold = (S) => Math.max(20, Math.round(offlineRate(S) * 45 * (0.6 + S.cat.mood / 100)));

// 호감도
export const loveNeed = (lv) => Math.round(40 + 30 * (lv - 1) ** 1.5);
