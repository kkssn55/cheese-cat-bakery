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
import * as Rush from '../www/js/core/rush.js';
import { MINI_COST, ENERGY_REGEN_SEC } from '../www/js/data/meta.js';
import fs from 'node:fs';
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
  assert.equal(I.cleanMult(100), 1); assert.equal(I.cleanMult(0), 0.75); assert.equal(I.cleanMult(45), 0.875);
  // 먼지가 안 보이는 동안(청결도 90 이상)은 ×1.00 — 오픈하자마자 청결도가 99.9 로 줄어도 첫 틱은 1코인
  assert.equal(I.CLEAN_FULL, 90); assert.equal(I.cleanMult(90), 1); assert.equal(I.cleanMult(99.9), 1); assert.ok(I.cleanMult(89.9) < 1);
  assert.equal(I.dustCount(100), 0); assert.equal(I.dustCount(90), 0); assert.equal(I.dustCount(89.9), 1); assert.equal(I.dustCount(80), 1); assert.equal(I.dustCount(0), 5);
  { const S = fresh(); S.care.clean = 99.9; assert.equal(I.coinsPerTick(S, { now: Date.UTC(2026, 11, 14, 3), live: true }), 1, '평일 · 이벤트 없음 · 청결도 99.9: 새 게임 첫 틱 1코인'); }
  const S = fresh(); S.helpers.berry = true;
  assert.equal(I.cleanDecayPerSec(S), 100 / I.CLEAN_DECAY_SEC / 2, '베리(청소 알바)는 먼지를 절반 속도로');
  ok('관리 배율 (먼지 안 보이는 청결 90+ ×1.00 · 0 ×0.75) · 먼지 0~5개');
}

// 4) 오프라인 정산: 8시간 상한, 온전한 8초부터 자동 정산, 평균 청결도 반영, 이벤트·부스트 제외
{
  const S = fresh();
  assert.equal(I.offlineIncome(S, 7.999).coins, 0, '한 틱 미만');
  assert.equal(I.offlineIncome(S, 8).coins, 1, '첫 틱');
  assert.equal(I.offlineIncome(S, 30).coins, 3, '완료한 3틱을 조용히 정산한다');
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

let rushStat, growthRate; // 7.5) 보상 곡선 표가 5.5 · 6 의 결과를 쓴다
// 5.5) 오븐 러시 1분 밸런스: 플레이어 모델(톡 간격 · 반응 시간 · 탄 빵 실수)로 실제 규칙을 돌려 점수 분포를 본다
//      기준: 보통 플레이어 한 판 ≈ RUSH_TYPICAL(120)점 = 틱 수익 120번 ≈ 15분 방치 수익(112틱). 젤리 문턱 · 상한과도 맞아야 한다.
{
  let seed = 20261213; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const PLAYERS = { 느긋: { gap: 0.62, react: 0.45, slip: 0.10 }, 보통: { gap: 0.45, react: 0.33, slip: 0.05 }, 숙련: { gap: 0.3, react: 0.24, slip: 0.02 }, 완벽: { gap: 0.12, react: 0.1, slip: 0 } };
  const play = (pl) => {
    const st = Rush.newRush(['a', 'b', 'c'], ['g'], rnd); let cd = 0, sec = 0;
    while (st.t > 0) {
      Rush.stepRush(st, 0.05, rnd); cd -= 0.05; sec += 0.05;
      if (cd > 0) continue;
      const seen = st.cells.map((c, i) => ({ c, i })).filter((q) => q.c && q.c.age >= pl.react);
      const want = seen.find((q) => q.c.type === 'bread' && q.c.id === st.order.bread) || seen.find((q) => q.c.type === 'ing') || seen.find((q) => q.c.type === 'bread') || (rnd() < pl.slip ? seen.find((q) => q.c.type === 'burnt') : null);
      if (want) { cd = pl.gap; Rush.tapCell(st, want.i, rnd); }
    }
    return { ...st, sec };
  };
  const stat = {};
  for (const [name, pl] of Object.entries(PLAYERS)) {
    const rs = Array.from({ length: 800 }, () => play(pl)), pts = rs.map((r) => r.points).sort((a, b) => a - b);
    stat[name] = { med: pts[400], p10: pts[80], p90: pts[720], max: pts.at(-1), stage: rs.map((r) => r.stage).sort((a, b) => a - b)[400], sec: rs[0].sec };
  }
  assert.equal(Rush.RUSH_SEC, 60, '한 판 = 1분');
  assert.ok(Math.abs(stat.보통.sec - 60) < 0.2, '타이머가 60초에 끝난다');
  assert.ok(Math.abs(stat.보통.med - Rush.RUSH_TYPICAL) <= Rush.RUSH_TYPICAL * 0.15, `보통 플레이어 중앙값 ${stat.보통.med}점 ≈ 기준 ${Rush.RUSH_TYPICAL}점 (±15%)`);
  assert.ok(stat.느긋.med >= Rush.RUSH_TYPICAL * 0.6 && stat.느긋.med < stat.보통.med, `느긋한 플레이어도 기준의 60% 이상 (${stat.느긋.med}점)`);
  assert.ok(stat.숙련.med > stat.보통.med && stat.숙련.med <= Rush.RUSH_TYPICAL * 1.8, `숙련 플레이어 ${stat.숙련.med}점 (기준의 1.8배 이하)`);
  assert.ok(stat.완벽.max < Rush.RUSH_MAX, `이론상 최고 ${stat.완벽.max}점 < 상한 ${Rush.RUSH_MAX}점`);
  assert.equal(Rush.rushGems(119), 0); assert.equal(Rush.rushGems(120), 1); assert.equal(Rush.rushGems(220), 3);
  assert.ok(stat.보통.p10 < 120 && stat.보통.p90 > 120 && stat.숙련.p90 < 220 && stat.완벽.med >= 220, '젤리 1개는 보통 플레이어가 반쯤, 3개는 아주 잘해야');
  assert.ok(stat.보통.stage >= 5, `1분 안에 스테이지가 충분히 오른다 (보통 ${stat.보통.stage})`);
  rushStat = stat;
  ok('오븐 러시 1분 밸런스', Object.entries(stat).map(([n, v]) => `${n} ${v.med}점(${v.p10}~${v.p90})`).join(' · ') + ` · 최고 ${stat.완벽.max}`);
}

// 6) 성장 속도: 가장 싼 것부터 사는 플레이어 (방치 수익 + 15분마다 오븐 러시 한 판(보통 플레이어 점수), 먼지는 20분마다 치움)
//    grow(): 8 · 성장 곡선 검증도 같은 모델을 쓴다. rushEvery 0 = 러시 안 함, pts = 한 판 점수, cleanEvery = 먼지 치우는 간격(초)
function grow({ hours = 6, rushEvery = 900, pts = Rush.RUSH_TYPICAL, cleanEvery = 1200 } = {}) {
  const S = fresh();
  const buyables = () => [
    ...DECOR.filter((d) => !d.gems && !S.decor[d.id] && (d.tier === 1 || DECOR.some((o) => o.slot === d.slot && o.tier === d.tier - 1 && S.decor[o.id])))
      .map((d) => ({ k: 'decor:' + d.id, cost: d.cost, buy: () => { S.decor[d.id] = true; } })),
    ...Object.keys(S.stations).filter((st) => S.stations[st] < SHOP_LEVELS[S.shopLv - 1].stationCap)
      .map((st) => ({ k: 'st:' + st, cost: I.upgradeCost(S, st), buy: () => { S.stations[st]++; } })),
    ...BREADS.filter((b) => !S.breads[b.id].unlocked).slice(0, 1).map((b) => ({ k: 'bread:' + b.id, cost: b.unlock, buy: () => { S.breads[b.id].unlocked = true; } })),
    ...STAFF.filter((s) => !S.staff[s.id]).map((s) => ({ k: 'staff:' + s.id, cost: s.cost, buy: () => { S.staff[s.id] = true; } })),
    ...(SHOP_LEVELS[S.shopLv] ? [{ k: 'shop' + (S.shopLv + 1), cost: SHOP_LEVELS[S.shopLv].cost, buy: () => { S.shopLv++; } }] : []),
    ...HELPERS.filter((h) => h.gold && !S.helpers[h.id] && S.shopLv >= h.needShop).map((h) => ({ k: 'helper:' + h.id, cost: h.gold, buy: () => { S.helpers[h.id] = true; } })),
  ];
  const baseTick = () => { const c = S.care.clean; S.care.clean = 100; const v = I.coinsPerTick(S, { now: NOON, live: false }); S.care.clean = c; return v; };
  let gold = 0, acc = 0, idleG = 0, rushG = 0, buys = 0, firstHour = 0, last = 0, maxGap6 = 0, maxJump = 1, prevTick = baseTick();
  const at = {}, rate = {};
  for (let t = 0; t <= hours * 3600; t += I.TICK_SEC) {
    S.care.clean = t % cleanEvery < I.TICK_SEC ? 100 : Math.max(0, S.care.clean - I.cleanDecayPerSec(S) * I.TICK_SEC);
    acc += I.coinsPerTick(S, { now: NOON }); const pay = Math.floor(acc); acc -= pay; gold += pay; idleG += pay;
    if (rushEvery && t > 0 && t % rushEvery < I.TICK_SEC) { const r = Math.round(pts * Math.max(1, I.coinsPerTick(S, { now: NOON, live: false }))); gold += r; rushG += r; }
    for (let n = 0; n < 5; n++) {
      const b = buyables().sort((x, y) => x.cost - y.cost)[0];
      if (!b || b.cost > gold) break;
      gold -= b.cost; b.buy(); at[b.k] ??= t; buys++; if (t <= 3600) firstHour++;
      if (t <= 6 * 3600) { maxGap6 = Math.max(maxGap6, t - last); last = t; }
      const nt = baseTick(); maxJump = Math.max(maxJump, nt / prevTick); prevTick = nt;
    }
    for (const m of [600, 1800, 3600, 3 * 3600, 6 * 3600]) if (t === m) rate[m] = I.coinsPerTick(S, { now: NOON });
  }
  const decorAll = DECOR.filter((d) => !d.gems).map((d) => at['decor:' + d.id]);
  return { at, rate, buys, firstHour, maxGap6, maxJump, rushShare: rushG / (idleG + rushG), decorAll: decorAll.includes(undefined) ? Infinity : Math.max(...decorAll) };
}
const mins = (s) => (s === undefined || s === Infinity ? '-' : (s / 60).toFixed(1) + '분');
{
  const { at, rate } = grow();
  const first = Math.min(...Object.values(at));
  assert.ok(first <= 6 * 60, `첫 구매까지 ${mins(first)} (6분 이내)`);
  assert.ok(at.shop2 !== undefined && at.shop2 >= 30 * 60 && at.shop2 <= 3 * 3600, `가게 2단계 확장 ${mins(at.shop2)} (30분~3시간)`);
  assert.ok(rate[3600] > 2 && rate[6 * 3600] > rate[3600], '시간이 지날수록 틱 수익이 커진다');
  ok('성장 속도', `첫 구매 ${mins(first)} · 화분 ${mins(at['decor:plant1'])} · 밀크 ${mins(at['staff:milk'])} · 크루아상 ${mins(at['bread:croissant'])} · 가게 2단계 ${mins(at.shop2)}`);
  growthRate = { 0: 1, ...rate };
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
  const rushMax = Rush.RUSH_MAX * I.coinsPerTick(S, { live: false }) * 1.3; // 한 판 상한 점수 × 틱 수익 × 브런치 이벤트
  assert.ok(LIMITS.goldPerSec >= (peakTick / I.TICK_SEC) * 1.5, `goldPerSec ${LIMITS.goldPerSec} ≥ 최고 순간 수익 ${Math.round(peakTick / I.TICK_SEC)}/초 × 1.5`);
  assert.ok(LIMITS.goldBurst >= offline8 + rushMax, `goldBurst ${LIMITS.goldBurst} ≥ 오프라인 8시간×2 ${offline8} + 러시 ${Math.round(rushMax)}`);
  ok('최대 수익 vs 이상 감지 한도', `틱 최대 ${Math.round(peakTick)} · 오프라인 8h×2 ${offline8.toLocaleString()}`);
}
// 7.5) 오븐 러시 1분 보상 곡선: 반자동 기본 수입(8초당 1코인부터) 대비 60초 한 판 보상.
//      1점 = 틱 수익 1번이라 보상이 성장과 같이 커진다. 기준: 보통 플레이어 한 판 ≈ 행동력 5(= 15분 회복)를 기다리는 동안의 방치 수익.
//      --table 로 실행하면 docs/DESIGN.md 의 표(마크다운)를 출력한다. 문서의 표가 이 계산과 다르면 실패한다(코드가 기준).
{
  const ENERGY_SEC = MINI_COST * ENERGY_REGEN_SEC;                 // 한 판에 드는 행동력이 다시 차는 시간 (5 × 180초 = 15분)
  const perMin = 60 / I.TICK_SEC, perRegen = ENERGY_SEC / I.TICK_SEC;
  const pts = { 느긋: rushStat.느긋.med, 보통: rushStat.보통.med, 숙련: rushStat.숙련.med };
  const label = (m) => (+m === 0 ? '시작' : m < 60 ? `${m}분` : `${m / 60}시간`);
  const n1 = (v) => (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US'));
  const rows = Object.entries(growthRate).map(([sec, tick]) => {
    const unit = Math.max(1, tick); // ui/ovenrush.js rushUnit: 지금 틱 수익(이벤트 · 부스트 제외), 최소 1
    return { at: label(sec / 60), tick, idleMin: tick * perMin, idleRegen: tick * perRegen, rush: Object.fromEntries(Object.entries(pts).map(([k, p]) => [k, Math.round(p * unit)])) };
  });
  const table = [
    `| 플레이 시점 | 틱 수익 (8초마다) | 방치 1분 | 방치 15분 (행동력 5 회복) | 러시 60초 · 느긋 ${pts.느긋}점 | 보통 ${pts.보통}점 | 숙련 ${pts.숙련}점 |`,
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...rows.map((r) => `| ${r.at} | ${n1(r.tick)} | ${n1(r.idleMin)} | ${n1(r.idleRegen)} | ${n1(r.rush.느긋)} | ${n1(r.rush.보통)} | ${n1(r.rush.숙련)} |`),
  ].join('\n');
  if (process.argv.includes('--table')) console.log('\n' + table + '\n');
  // 시작: 8초당 1코인, 보통 한 판 = 그 점수만큼 코인
  assert.equal(rows[0].tick, 1); assert.equal(rows[0].rush.보통, pts.보통);
  for (const r of rows) {
    const vsRegen = r.rush.보통 / r.idleRegen, vsMin = r.rush.보통 / r.idleMin;
    assert.ok(vsRegen >= 0.8 && vsRegen <= 1.4, `${r.at}: 보통 한 판 ÷ 방치 15분 = ${vsRegen.toFixed(2)} (0.8~1.4: 할 만하지만 방치를 압도하지 않음)`);
    assert.ok(r.rush.숙련 / r.idleRegen <= 1.9, `${r.at}: 숙련 한 판도 방치 15분의 1.9배 이하`);
    assert.ok(vsMin >= 10 && vsMin <= 25, `${r.at}: 1분 플레이가 방치 1분의 10~25배 (${vsMin.toFixed(1)}배)`);
  }
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].rush.보통 >= rows[i - 1].rush.보통, '보상은 성장과 함께 커진다');
  const doc = fs.readFileSync(new URL('../docs/DESIGN.md', import.meta.url), 'utf8');
  assert.ok(doc.includes(table), 'docs/DESIGN.md 의 "오븐 러시 1분 보상 곡선" 표가 계산과 같다 (node tools/idle_sim.mjs --table 로 다시 뽑아 붙인다)');
  ok('오븐 러시 1분 보상 곡선', `보통 한 판 = 방치 ${(pts.보통 * I.TICK_SEC / 60).toFixed(1)}분어치 · 행동력 회복 15분 대비 ×${(pts.보통 / perRegen).toFixed(2)} (모든 성장 단계 같은 비율)`);
}

// 8) 반자동 수입 곡선 = 차분한 꾸미기 · 경영 시뮬 (오븐 러시는 1분 선택형 미니게임).
//    방치만 해도 작은 목표가 끊이지 않고, 러시는 행동력(15분에 한 판)이 허락하는 만큼만 빠르게 해 준다.
//    --table 로 실행하면 docs/DESIGN.md 의 표를 출력한다. 문서의 표가 이 계산과 다르면 실패한다(코드가 기준).
{
  const PLAY = [
    ['방치만 (러시 0판, 먼지 20분마다)', { rushEvery: 0 }],
    [`보통 러시 15분마다 (${rushStat.보통.med}점)`, { pts: rushStat.보통.med }],
    [`숙련 러시 15분마다 (${rushStat.숙련.med}점)`, { pts: rushStat.숙련.med }],
    ['방치만 · 먼지 1시간마다', { rushEvery: 0, cleanEvery: 3600 }],
  ].map(([name, o]) => [name, grow({ hours: 12, ...o })]);
  const [idle, normal, skilled, lazy] = PLAY.map((p) => p[1]);
  const hm = (s) => (s === undefined || s === Infinity ? '-' : s < 3600 ? `${Math.round(s / 60)}분` : `${Math.floor(s / 3600)}시간 ${Math.round((s % 3600) / 60)}분`);
  const table = [
    '| 플레이 | 첫 1시간 구매 | 6시간 안 최대 구매 간격 | 가게 2단계 | 가게 3단계 | 꾸미기 전부 | 러시 수입 비중 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...PLAY.map(([n, r]) => `| ${n} | ${r.firstHour}번 | ${hm(r.maxGap6)} | ${hm(r.at.shop2)} | ${hm(r.at.shop3)} | ${hm(r.decorAll)} | ${Math.round(r.rushShare * 100)}% |`),
  ].join('\n');
  if (process.argv.includes('--table')) console.log('\n' + table + '\n');
  // 방치만 해도 완결: 작은 목표가 자주, 오래 막히지 않는다
  assert.ok(idle.firstHour >= 10, `방치만: 첫 1시간에 ${idle.firstHour}번 산다 (10번 이상)`);
  assert.ok(idle.maxGap6 <= 30 * 60, `방치만: 6시간 안 구매 간격 최대 ${hm(idle.maxGap6)} (30분 이하)`);
  assert.ok(idle.at.shop2 <= 4 * 3600 && idle.decorAll <= 6 * 3600, `방치만: 가게 2단계 ${hm(idle.at.shop2)} (4시간 이내) · 꾸미기 전부 ${hm(idle.decorAll)} (6시간 이내)`);
  // 러시는 도움이지 의무가 아니다: 쉬지 않고 해도 보통은 2배 남짓, 숙련도 2.6배 이하
  for (const [who, r, maxSpeed, maxShare] of [['보통', normal, 2.1, 0.55], ['숙련', skilled, 2.6, 0.66]]) {
    const speed = Math.min(idle.at.shop2 / r.at.shop2, idle.decorAll / r.decorAll);
    const speedMax = Math.max(idle.at.shop2 / r.at.shop2, idle.decorAll / r.decorAll);
    assert.ok(speed >= 1.3 && speedMax <= maxSpeed, `${who} 러시 15분마다: 방치만보다 ${speed.toFixed(2)}~${speedMax.toFixed(2)}배 빠름 (1.3~${maxSpeed}배)`);
    assert.ok(r.rushShare <= maxShare, `${who} 러시 15분마다: 러시 수입 ${Math.round(r.rushShare * 100)}% (${maxShare * 100}% 이하, 나머지는 반자동 수입)`);
  }
  // 관리는 부드럽다: 먼지를 1시간마다만 치워도 10% 이상 늦어지지 않는다
  assert.ok(lazy.decorAll <= idle.decorAll * 1.1, `먼지 1시간마다: 꾸미기 전부 ${hm(lazy.decorAll)} (방치만의 1.1배 이하)`);
  // 수입 곡선이 매끈하다: 한 번 사서 틱 수익이 1.6배 넘게 뛰지 않는다
  for (const [n, r] of PLAY) assert.ok(r.maxJump <= 1.6, `${n}: 한 번 구매로 틱 수익 ×${r.maxJump.toFixed(2)} (1.6배 이하)`);
  const doc = fs.readFileSync(new URL('../docs/DESIGN.md', import.meta.url), 'utf8');
  assert.ok(doc.includes(table), 'docs/DESIGN.md 의 "반자동 수입 곡선 · 차분한 경영 검증" 표가 계산과 같다 (node tools/idle_sim.mjs --table 로 다시 뽑아 붙인다)');
  ok('반자동 수입 곡선 · 차분한 경영', `방치만 첫 1시간 ${idle.firstHour}번 · 간격 최대 ${hm(idle.maxGap6)} · 보통 러시 ×${(idle.decorAll / normal.decorAll).toFixed(2)} (러시 ${Math.round(normal.rushShare * 100)}%) · 먼지 1시간 +${Math.round((lazy.decorAll / idle.decorAll - 1) * 100)}%`);
}
// 가게 확장 → 반자동 수입 증가(12-15 정기 체크 "가게 확장 시 n초당 수입 증가 · 화면에서 읽히게"): 화면에 보이는 값이 실제 틱 수입과 같다
{
  const S = fresh(); S.care.clean = 100; S.cat.mood = 50;
  const SHOP_LEVELS = (await import('../www/js/data/meta.js')).SHOP_LEVELS;
  assert.deepEqual(SHOP_LEVELS.map((l) => I.shopMult(l.lv)), [1, 1.5, 2, 2.5, 3], '단계별 확장 배율 ×1.0 ~ ×3.0 (+50%씩)');
  const snap = JSON.stringify(S);
  const ladder = SHOP_LEVELS.map((l) => I.tickAtShop(S, l.lv));
  assert.equal(JSON.stringify(S), snap, 'tickAtShop 은 세이브 상태를 바꾸지 않는다');
  for (const l of SHOP_LEVELS) { const T = fresh(); T.care.clean = 100; T.cat.mood = 50; T.shopLv = l.lv; assert.equal(I.coinsPerTick(T, { live: false }), ladder[l.lv - 1], `${l.lv}단계 표시값 = 실제 틱 수입`); }
  for (let i = 1; i < ladder.length; i++) assert.ok(ladder[i] > ladder[i - 1], '확장할수록 틱 수입이 늘어난다');
  S.idle.t = 0; assert.equal(I.tickProgress(S), 0); S.idle.t = 4; assert.equal(I.tickProgress(S), 0.5); S.idle.t = 9; assert.equal(I.tickProgress(S), 1);
  ok('가게 확장 → 반자동 수입', `8초마다 ${ladder.map((v) => v.toFixed(1)).join(' → ')}`);
}
console.log('PASS');
