#!/usr/bin/env node
// 반자동 경영 수치 검증 (브라우저 없이): 수익 틱 · 오프라인 정산(8시간 상한) · 배율 · 성장 속도 · 이상 감지 한도.
// 사용법: node tools/idle_sim.mjs   (npm test 에 포함)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as I from '../www/js/core/idle.js';
import { defaultState } from '../www/js/core/state.js';
import { DECOR } from '../www/js/data/decor.js';
import { BREADS } from '../www/js/data/breads.js';
import { STAFF } from '../www/js/data/staff.js';
import { SHOP_LEVELS, HELPERS, BOOST_MULT } from '../www/js/data/meta.js';
const { DEFAULTS: LIMITS } = createRequire(import.meta.url)('../firebase/functions/detect.js');

const NOON = new Date('2026-12-14T12:00:00+09:00').getTime(); // 월요일 낮: 상시 이벤트 없음
const fresh = () => { const s = defaultState(); s.cat.name = '테스트'; return s; };
const ok = (name, extra = '') => console.log('  ✓', name, extra);
const r2 = (n) => Math.round(n * 100) / 100;

// 1) 초기 수익: 8초당 1코인
{
  const S = fresh();
  assert.equal(I.TICK_SEC, 8);
  assert.equal(I.coinsPerTick(S, { now: NOON }), 1, '새 게임은 8초당 정확히 1코인');
  ok('초기 수익 8초당 1코인');
}

// 2) 접속 중 틱 시뮬레이션: 1시간 (청결도는 줄어들고 아무것도 치우지 않는다)
let hourCoins;
{
  const S = fresh();
  let acc = 0, gold = 0, ticks = 0;
  for (let t = 0; t < 3600; t += I.TICK_SEC) {
    S.care.clean = Math.max(0, S.care.clean - I.cleanDecayPerSec(S) * I.TICK_SEC);
    acc += I.coinsPerTick(S, { now: NOON }); const pay = Math.floor(acc); acc -= pay; gold += pay; ticks++;
  }
  assert.equal(ticks, 450);
  assert.ok(gold >= 400 && gold <= 450, `1시간 방치 수익 ${gold} (청결도 감소 반영)`);
  assert.ok(r2(S.care.clean) === r2(100 - 3600 / I.CLEAN_DECAY_SEC * 100), '청결도는 3시간에 100 → 0');
  hourCoins = gold;
  ok('1시간 틱 450회', `→ ${gold}코인 · 청결도 ${Math.round(S.care.clean)}`);
}

// 3) 청결도 → 관리 배율, 먼지 개수
{
  assert.equal(I.cleanMult(100), 1); assert.equal(I.cleanMult(0), 0.75); assert.equal(I.cleanMult(50), 0.875);
  assert.equal(I.dustCount(100), 0); assert.equal(I.dustCount(80), 1); assert.equal(I.dustCount(0), 5);
  const S = fresh(); S.helpers.berry = true;
  assert.equal(I.cleanDecayPerSec(S), 100 / I.CLEAN_DECAY_SEC / 2, '베리(청소 알바)는 먼지를 절반 속도로');
  ok('관리 배율 (청결 100 ×1.00 · 0 ×0.75) · 먼지 0~5개');
}

// 4) 오프라인 정산: 8시간 상한, 1분 미만은 없음, 평균 청결도 반영, 이벤트·부스트 제외
{
  const S = fresh();
  assert.equal(I.offlineIncome(S, 30).coins, 0, '1분 미만은 정산하지 않는다');
  const h1 = I.offlineIncome(S, 3600), h8 = I.offlineIncome(S, 8 * 3600), h20 = I.offlineIncome(S, 20 * 3600);
  assert.equal(h8.coins, h20.coins, '8시간이 넘어도 8시간까지만'); assert.equal(h20.sec, I.OFFLINE_MAX_SEC); assert.equal(h8.ticks, 3600);
  assert.ok(Math.abs(h1.coins - hourCoins) <= 10, `오프라인 1시간(${h1.coins}) ≈ 접속 1시간(${hourCoins})`);
  assert.ok(r2(I.avgClean(100, 100 / I.CLEAN_DECAY_SEC, 8 * 3600)) === r2(100 * (3 / 8) / 2), '8시간 평균 청결도: 3시간 동안 0까지 줄고 이후 0');
  S.boostUntil = NOON + 3600e3;
  assert.equal(I.offlineIncome(S, 3600).coins, h1.coins, '광고 부스트는 오프라인에 적용되지 않는다');
  ok('오프라인 8시간 상한', `1시간 ${h1.coins} · 8시간 ${h8.coins} · 20시간 ${h20.coins}`);
}

// 5) 배율: 레벨 · 꾸미기(자리당 최고 단계만) · 직원 · 고양이 · 부스트
{
  const S = fresh();
  S.shopLv = 3; assert.equal(I.levelMult(S), 2, '가게 3단계 ×2');
  S.shopLv = 1; S.stations.counter = 6; assert.equal(r2(I.levelMult(S)), 1.6, '시설 레벨 +5 → ×1.6');
  S.stations.counter = 1; S.breads.croissant.unlocked = true; assert.equal(I.levelMult(S), 1.15, '메뉴 하나 더 → ×1.15');
  S.breads.croissant.unlocked = false;
  S.decor = { plant1: true, plant2: true, rug1: true };
  assert.equal(r2(I.decorMult(S)), r2(1 + 0.12 + 0.06), '같은 자리는 위 단계 하나만 친다');
  S.decor = {}; S.staff.milk = true; S.staffLv.milk = 3; assert.equal(r2(I.crewMult(S)), r2(1 + 0.2 * 1.5));
  S.staff.milk = false; S.cat.level = 3; S.cat.mood = 80; assert.equal(r2(I.catMult(S)), r2(1.1 * 1.1));
  S.cat.level = 1; S.cat.mood = 60; S.boostUntil = NOON + 1000;
  assert.equal(I.coinsPerTick(S, { now: NOON }), BOOST_MULT, '광고 부스트 ×2 (접속 중)');
  ok('배율 공식 (레벨 · 꾸미기 · 직원 · 고양이 · 부스트)');
}

// 6) 성장 속도: 가장 싼 것부터 사는 플레이어 (방치 수익 + 15분마다 오븐 러시 120점, 먼지는 20분마다 치움)
{
  const S = fresh(); const RUSH_PTS = 120;
  const buyables = () => [
    ...DECOR.filter((d) => !d.gems && !S.decor[d.id] && (d.tier === 1 || DECOR.some((o) => o.slot === d.slot && o.tier === d.tier - 1 && S.decor[o.id])))
      .map((d) => ({ k: 'decor:' + d.id, cost: d.cost, buy: () => { S.decor[d.id] = true; } })),
    ...Object.keys(S.stations).filter((st) => S.stations[st] < SHOP_LEVELS[S.shopLv - 1].stationCap)
      .map((st) => ({ k: 'st:' + st, cost: I.upgradeCost(S, st), buy: () => { S.stations[st]++; } })),
    ...BREADS.filter((b) => !S.breads[b.id].unlocked).slice(0, 1).map((b) => ({ k: 'bread:' + b.id, cost: b.unlock, buy: () => { S.breads[b.id].unlocked = true; } })),
    ...STAFF.filter((s) => !S.staff[s.id]).map((s) => ({ k: 'staff:' + s.id, cost: s.cost, buy: () => { S.staff[s.id] = true; } })),
    ...(SHOP_LEVELS[S.shopLv] ? [{ k: 'shop', cost: SHOP_LEVELS[S.shopLv].cost, buy: () => { S.shopLv++; } }] : []),
    ...HELPERS.filter((h) => h.gold && !S.helpers[h.id] && S.shopLv >= h.needShop).map((h) => ({ k: 'helper:' + h.id, cost: h.gold, buy: () => { S.helpers[h.id] = true; } })),
  ];
  let gold = 0, acc = 0; const at = {}; const rate = {};
  for (let t = 0; t <= 6 * 3600; t += I.TICK_SEC) {
    S.care.clean = t % 1200 < I.TICK_SEC ? 100 : Math.max(0, S.care.clean - I.cleanDecayPerSec(S) * I.TICK_SEC);
    acc += I.coinsPerTick(S, { now: NOON }); const pay = Math.floor(acc); acc -= pay; gold += pay;
    if (t > 0 && t % 900 < I.TICK_SEC) gold += Math.round(RUSH_PTS * Math.max(1, I.coinsPerTick(S, { now: NOON, live: false })));
    for (let n = 0; n < 5; n++) {
      const b = buyables().sort((x, y) => x.cost - y.cost)[0];
      if (!b || b.cost > gold) break;
      gold -= b.cost; b.buy(); at[b.k] ??= t;
    }
    for (const m of [600, 1800, 3600, 3 * 3600, 6 * 3600]) if (t === m) rate[m] = I.coinsPerTick(S, { now: NOON });
  }
  const first = Math.min(...Object.values(at));
  const mins = (s) => (s === undefined ? '-' : (s / 60).toFixed(1) + '분');
  assert.ok(first <= 6 * 60, `첫 구매까지 ${mins(first)} (6분 이내)`);
  assert.ok(at.shop !== undefined && at.shop >= 30 * 60 && at.shop <= 3 * 3600, `가게 2단계 확장 ${mins(at.shop)} (30분~3시간)`);
  assert.ok(rate[3600] > 2 && rate[6 * 3600] > rate[3600], '시간이 지날수록 틱 수익이 커진다');
  ok('성장 속도', `첫 구매 ${mins(first)} · 화분 ${mins(at['decor:plant1'])} · 밀크 ${mins(at['staff:milk'])} · 크루아상 ${mins(at['bread:croissant'])} · 가게 2단계 ${mins(at.shop)}`);
  ok('틱 수익 변화', Object.entries(rate).map(([t, v]) => `${t / 60}분 ${v.toFixed(1)}`).join(' · '));
}

// 7) 최대치 vs 이상 감지 한도: 정상 플레이가 걸리지 않아야 한다
{
  const S = fresh();
  S.shopLv = 5; for (const st of Object.keys(S.stations)) S.stations[st] = 15;
  for (const b of BREADS) S.breads[b.id].unlocked = true;
  for (const d of DECOR) S.decor[d.id] = true;
  for (const s of STAFF) { S.staff[s.id] = true; S.staffLv[s.id] = 10; }
  for (const h of HELPERS) S.helpers[h.id] = true;
  S.cat.level = 10; S.cat.mood = 100;
  const peakTick = I.coinsPerTick(S, { live: false }) * 1.3 * 1.2 * BOOST_MULT; // 주말 · 해피아워 · 부스트 겹침
  const offline8 = I.offlineIncome(S, 8 * 3600).coins * 2;                     // 광고 2배
  const rushMax = 500 * I.coinsPerTick(S, { live: false }) * 1.3;
  assert.ok(LIMITS.goldPerSec >= (peakTick / I.TICK_SEC) * 1.5, `goldPerSec ${LIMITS.goldPerSec} ≥ 최고 순간 수익 ${Math.round(peakTick / I.TICK_SEC)}/초 × 1.5`);
  assert.ok(LIMITS.goldBurst >= offline8 + rushMax, `goldBurst ${LIMITS.goldBurst} ≥ 오프라인 8시간×2 ${offline8} + 러시 ${Math.round(rushMax)}`);
  ok('최대 수익 vs 이상 감지 한도', `틱 최대 ${Math.round(peakTick)} · 오프라인 8h×2 ${offline8.toLocaleString()}`);
}
console.log('PASS');
