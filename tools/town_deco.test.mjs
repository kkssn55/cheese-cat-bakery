// 마을 꾸미기 · 냥젤리 상점(www/js/data/town_deco.js) 단위 테스트 — 12-15 꾸미기 · BM/UI 브리프의 숫자 규칙을 지킨다.
//   node --test tools/town_deco.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DECO, DECO_BY_ID, DECO_SETS, SHOP_TABS, DECO_CATS, TOWN_SHOPS, LEVEL_XP, QA_FAIL, SEASONS, SET_BONUS_MAX, PRESET_MAX, PRESET_SLOT_GEMS,
  catalog, weeklyItem, dailyDeals, decoPrice, buyBlock, buyDeco, giveDeco, invCount, ownedCount, placeProblem, placeDeco, moveDeco, storeDeco,
  sellDeco, sellPrice, decoSnapshot, decoRestore, savePreset, loadPreset, addPresetSlot, presetSlots, setItems, setBonus, townLevel, seasonNow,
  tokenWallet, addToken, qaPass, dayNumber, weekNumber, nextUnlocks, lineOpen, decoGLBList, decoDefault, GOAL_XP,
} from '../www/js/data/town_deco.js';
import { PLOTS, LAYOUT, PAINT, pondShape, PLOT_BB } from '../www/js/data/town_plots.js';
import { lateState, openedState, startState, townObjects } from './town_audit.mjs';
import { LAND, landState, buyLand } from '../www/js/data/town_land.js';
import { PRODUCTS, PRICE_KRW } from '../www/js/data/products.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const T0 = Date.UTC(2026, 11, 15, 3); // 2026-12-15 12:00 KST(겨울 시즌)
const ALL = ['bakery', 'front', 'farm', 'shops', 'plaza', 'lot', 'park', 'station', 'homes'];
/** 마을 레벨 lv 가 되는 새 세이브 */
const save = (lv = 1, extra = {}) => ({ gold: 0, gems: 0, goal: { i: Math.ceil(LEVEL_XP[lv - 1] / GOAL_XP) }, land: { owned: ['bakery', 'front'] }, deco: decoDefault(), ...extra });
const pay = (S) => (kind, n) => { if ((S[kind] || 0) < n) return false; S[kind] -= n; return true; };
/** 내 땅(owned)에서 장식 id 를 놓을 수 있는 첫 자리 */
function spot(S, owned, id) {
  for (const o of owned) { const [x0, z0, x1, z1] = PLOTS[o]; for (let z = z0; z <= z1; z += 0.5) for (let x = x0; x <= x1; x += 0.5) if (!placeProblem(S, owned, id, x, z)) return [x, z]; }
  return null;
}

test('카탈로그 비율: 골드 약 70% · 냥젤리 약 20% · 시즌 한정 약 10% (전부 냥젤리로 팔지 않는다)', () => {
  for (const month of [0, 3, 6, 9, 11]) {
    const now = Date.UTC(2026, month, 10, 3), cat = catalog(now);
    const season = cat.filter((d) => d.season), gems = cat.filter((d) => !d.season && d.gems && !d.gold), gold = cat.filter((d) => !d.season && d.gold);
    assert.equal(season.length + gems.length + gold.length, cat.length, '분류 밖 상품 없음');
    const r = (a) => a.length / cat.length;
    assert.ok(Math.abs(r(gold) - 0.7) <= 0.05 && Math.abs(r(gems) - 0.2) <= 0.05 && Math.abs(r(season) - 0.1) <= 0.05, `${month + 1}월: 골드 ${gold.length} · 냥젤리 ${gems.length} · 시즌 ${season.length} / ${cat.length}`);
    assert.equal(cat.filter((d) => d.weekly).length, 1, '주간 한정 1종');
    assert.ok(season.every((d) => d.season === seasonNow(now).id), '이번 시즌 것만');
  }
});

test('Hyper3D 카탈로그 26종(12-16 2차): 계절 20종은 그 시즌에 주마다 2종씩 돌아가며 · 상시 6종은 늘 · 한 시즌 안에 모두 한 번은 나온다', () => {
  const h = DECO.filter((d) => d.hyper3d);
  assert.equal(h.length, 26);
  assert.equal(h.filter((d) => d.rotate).length, 20, '계절 20종');
  for (const d of h) assert.ok(qaPass(d), `${d.id}: 슬롯 있음`);
  for (const month of [0, 3, 6, 9]) {
    const se = seasonNow(Date.UTC(2026, month, 10, 3)).id, seen = new Set();
    // 시즌 첫 달 ~ 셋째 달(약 13주) 동안 주마다
    for (let day = 0; day < 13 * 7; day += 7) {
      const now = Date.UTC(2026, month, 1 + day, 3), cat = catalog(now), rot = cat.filter((d) => d.rotate);
      if (seasonNow(now).id !== se) continue;
      assert.equal(rot.length, 2, `${se} ${day}일: 이번 주 계절 Hyper3D 2종`);
      assert.ok(rot.every((d) => d.season === se), '이번 시즌 것만');
      rot.forEach((d) => seen.add(d.id));
      assert.equal(cat.filter((d) => d.hyper3d && !d.rotate).length, 6, '상시 6종은 늘');
    }
    const all = h.filter((d) => d.rotate && d.season === se).map((d) => d.id);
    assert.deepEqual([...seen].sort(), all.sort(), `${se}: 시즌 동안 계절 Hyper3D ${all.length}종이 모두 한 번은 나온다`);
  }
});

test('놓기 막기(12-16 2차): 큰 장식은 마을 설계 물체의 실제 바닥 · 연못 · 밀밭 위에 못 놓는다', () => {
  const owned = Object.keys(PLOTS), S = { deco: decoDefault() };
  const mill = LAYOUT.find((i) => i.id === 'hamlet_strawberry_windmill');
  assert.equal(placeProblem(S, owned, 'c_lemon_cottage', mill.x + mill.r * 0.9, mill.z), '다른 것과 겹쳐요', '풍차 바닥 가장자리에 Hyper3D 집');
  const [, cx, cz] = PAINT.ponds.find((p) => p[0] === 'park');
  assert.equal(placeProblem(S, owned, 'c_blue_cat_statue', cx, cz), '연못 위에는 놓을 수 없어요');
  const pond = pondShape(PAINT.ponds.find((p) => p[0] === 'park'));
  assert.ok(pond.length > 8);
  if (PAINT.wheat.length) { const [, fx, fz] = PAINT.wheat[0]; assert.equal(placeProblem(S, owned, 'c_blue_cat_statue', fx, fz), '밭 위에는 놓을 수 없어요'); }
});

test('놓기 막기(12-16 3차): 마을이 그린 물체(3D · 2D 세움 그림 정자 · 회전목마 · 벤치 …) 어느 것 위에도 장식을 못 놓는다', () => {
  // 가장 작은 카탈로그 장식(눈고양이 · r 0.36)도 화면에 보이는 물체 한가운데에는 안 된다 — 후반(가장 붐빔) · 땅 전부 연 0단계 둘 다
  const small = DECO.filter((d) => d.r).sort((a, b) => a.r - b.r)[0];
  // 시작(가게 1단계 — 빈터 소품이 보인다) 은 땅을 모두 연 상태로 본다
  for (const [name, st] of [['후반', lateState()], ['0단계', openedState()], ['가게 1단계', { ...startState(), land: lateState().land }]]) {
    const S = { deco: decoDefault(), shopLv: st.shopLv }, owned = st.land.owned, over = [];
    for (const o of townObjects(st)) if (!placeProblem(S, owned, small.id, o.x, o.z)) over.push(`${o.kind}:${o.asset} (${o.x}, ${o.z})`);
    assert.deepEqual(over, [], `${name}: ${small.id} 를 겹쳐 놓을 수 있는 물체`);
  }
  // 빈터 소품(가게 1단계에만 보임)은 가게 1단계 그림에 들어 있다 — 위 고리에서 막힘을 확인
  assert.ok(townObjects({ ...startState(), land: lateState().land }).some((o) => PLOT_BB.some((e) => e[5] === 'emptyLot' && e[1] === o.asset)), '가게 1단계: 빈터 소품이 보인다');
});

test('가격 티어: 골드 100 ~ 2,000 · 냥젤리 일반 15 ~ 30 / 고급 · 랜드마크 60 ~ 120 · 시즌은 냥젤리/토큰 + 종료일 + 영구 소장', () => {
  for (const d of DECO.filter((d) => !d.pack && !d.landmark)) {
    if (d.gold) assert.ok(d.gold >= 100 && d.gold <= 2000, `${d.id} 골드 ${d.gold}`);
    if (d.gems && !d.season) assert.ok((d.gems >= 15 && d.gems <= 30) || (d.gems >= 60 && d.gems <= 120), `${d.id} 냥젤리 ${d.gems}`);
    if (d.season) assert.ok(d.token > 0 || d.gems > 0, `${d.id}: 시즌은 토큰 또는 냥젤리`);
  }
  const se = seasonNow(T0);
  assert.equal(se.id, 'winter'); assert.ok(se.end > T0 && /까지$/.test(se.endLabel), '종료일 표시: ' + se.endLabel);
  for (const s of SEASONS) assert.ok(s.items.length === 5 && s.landmarks.length === 3, `${s.id}: 상품 5 · 월간 패스 랜드마크 3`);
  // 재화는 셋까지: 장식 값에 쓰는 키는 gold · gems · token 뿐
  for (const d of DECO) for (const k of Object.keys(d)) assert.ok(!/coin|ticket|star|heart|diamond/i.test(k), `${d.id}: 네 번째 재화 키 ${k}`);
});

test('검수 합격 3D 에셋만 상품 등록: QA 불합격 · 슬롯 없는 GLB 는 카탈로그 · 추천 · 주간에 없다', () => {
  assert.ok(Object.keys(QA_FAIL).length >= 5);
  for (let w = 0; w < 8; w++) {
    const now = T0 + w * 7 * 86400e3;
    for (const d of catalog(now)) { assert.ok(qaPass(d), `${d.id} (${d.glb}) 불합격인데 판다`); assert.ok(!QA_FAIL[d.glb]); }
    for (let k = 0; k < 7; k++) for (const id of dailyDeals(dayNumber(now) + k)) assert.ok(qaPass(DECO_BY_ID[id]), id);
  }
  // 썸네일(3D 렌더)이 모든 상품에 있다
  for (const d of DECO) assert.ok(fs.existsSync(path.join(ROOT, 'www/assets/img/deco', d.id + '.webp')), `${d.id}.webp 썸네일`);
});

test('오늘의 추천 3종(날마다 바뀜 · 레벨 안 것만 · 할인) · 주간 한정 1종(월요일에 바뀜)', () => {
  const day = dayNumber(T0), seen = new Set();
  for (let k = 0; k < 14; k++) {
    const deals = dailyDeals(day + k, 3);
    assert.equal(deals.length, 3); assert.equal(new Set(deals).size, 3);
    for (const id of deals) { const d = DECO_BY_ID[id]; assert.ok(!d.weekly && !d.season); const pr = decoPrice(id, day + k, 3); assert.ok(pr.deal && (pr.gold ? pr.gold < d.gold : pr.gems < d.gems), `${id} 할인`); }
    deals.forEach((id) => seen.add(id));
  }
  assert.ok(seen.size >= 10, '2주 동안 여러 상품이 돈다: ' + seen.size);
  assert.deepEqual(dailyDeals(day, 3), dailyDeals(day, 3), '같은 날 같은 추천');
  const w0 = weeklyItem(T0), w1 = weeklyItem(T0 + 7 * 86400e3);
  assert.ok(w0 && w1 && w0.id !== w1.id, '주간 한정이 바뀐다');
  assert.equal(weekNumber(Date.UTC(2026, 11, 13, 16)), weekNumber(Date.UTC(2026, 11, 20, 14)), '월요일 0시(한국) ~ 일요일 같은 주');
});

test('시즌 토큰: 미션으로 모아 시즌 장식을 산다 · 시즌이 바뀌면 0 · 산 장식은 영구 소장', () => {
  const S = save(1);
  addToken(S, 400, T0);
  const item = catalog(T0).find((d) => d.season && d.token && d.token <= 400);
  assert.ok(buyDeco(S, item.id, 'token', pay(S), dayNumber(T0), T0));
  assert.equal(tokenWallet(S, T0).n, 400 - item.token); assert.equal(invCount(S, item.id), 1);
  const spring = Date.UTC(2027, 2, 5, 3);
  assert.equal(tokenWallet(S, spring).n, 0, '봄이 되면 겨울 토큰은 0');
  assert.equal(invCount(S, item.id), 1, '산 장식은 남는다');
  assert.ok(buyBlock(S, item.id, spring), '지난 시즌 장식은 더 안 판다');
});

test('사기 → 놓기 → 옮기기 · 돌리기 · 뒤집기 → 보관 → 팔기 · 되돌리기 (놓기 · 옮기기 · 돌리기 · 보관은 공짜)', () => {
  const S = save(5, { gold: 5000, gems: 100 }), owned = ['bakery', 'front'], day = dayNumber(T0);
  const deals = dailyDeals(day, 5);
  const g = catalog(T0).find((d) => d.gold && !d.gems && !d.season && lineOpen(S, d.line) && d.cells === 1 && !deals.includes(d.id));
  const j = catalog(T0).find((d) => d.gems && !d.gold && !d.season && lineOpen(S, d.line) && !deals.includes(d.id));
  assert.ok(buyDeco(S, g.id, 'gold', pay(S), day, T0)); assert.equal(S.gold, 5000 - g.gold);
  assert.ok(buyDeco(S, j.id, 'gems', pay(S), day, T0)); assert.equal(S.gems, 100 - j.gems);
  const poor = save(5);
  assert.equal(buyDeco(poor, g.id, 'gold', pay(poor), day, T0), false, '돈이 모자라면 못 산다');
  const gold0 = S.gold, gems0 = S.gems;
  const [x, z] = spot(S, owned, g.id);
  assert.deepEqual(placeDeco(S, owned, g.id, x, z, Math.PI / 4, true), []);
  assert.deepEqual(S.deco.placed[0], { id: g.id, x, z, rot: Math.PI / 4, flip: true });
  assert.equal(placeProblem(S, owned, g.id, 30, 15), '내 땅이 아니에요');
  assert.ok(placeProblem(S, owned, g.id, x, z), '같은 자리 겹침');
  const snap = decoSnapshot(S);
  const [x2, z2] = spot(S, owned, g.id);
  assert.ok(moveDeco(S, owned, 0, x2, z2, 0, false)); assert.equal(S.deco.placed[0].flip, undefined);
  assert.ok(storeDeco(S, 0)); assert.equal(invCount(S, g.id), 1); assert.equal(S.deco.placed.length, 0);
  assert.equal(S.gold, gold0, '놓기 · 옮기기 · 보관은 돈을 안 쓴다'); assert.equal(S.gems, gems0);
  decoRestore(S, snap); assert.equal(S.deco.placed.length, 1, '되돌리기'); assert.equal(invCount(S, g.id), 0);
  assert.equal(ownedCount(S, g.id), 1);
  // 팔기: 골드 장식만 30%, 냥젤리 장식은 못 판다(보관만)
  assert.equal(sellPrice(g.id), Math.max(10, Math.round(g.gold * 0.3))); assert.equal(sellPrice(j.id), 0);
  assert.equal(sellDeco(S, g.id, 0), sellPrice(g.id)); assert.equal(ownedCount(S, g.id), 0);
  assert.deepEqual(decoGLBList({ deco: { placed: [{ id: j.id, x: 1, z: 2, rot: 0.5, flip: true }] } })[0], [null, j.glb, 1, 2, 0.5, j.s, true]);
});

test('세트: 다 놓으면 한 번 보상 · 마을 수입 +1 ~ 3% · 합계 상한 10%', () => {
  for (const s of DECO_SETS) { assert.ok(s.bonus >= 0.01 && s.bonus <= 0.03, s.id); assert.ok(setItems(s.id).length >= 3, `${s.id}: 3개 이상`); }
  const S = save(15, { deco: { ...decoDefault(), sets: Object.fromEntries(DECO_SETS.map((s) => [s.id, true])) } });
  assert.equal(setBonus(S), SET_BONUS_MAX, '상한');
  const S2 = save(15, { land: { owned: ALL } });
  const set = DECO_SETS.find((s) => s.id === 'flower_road');
  let done = null;
  for (const id of setItems(set.id)) { giveDeco(S2, id); const p = spot(S2, ALL, id); done = placeDeco(S2, ALL, id, p[0], p[1]); }
  assert.deepEqual(done, ['flower_road'], '마지막 하나를 놓을 때 세트 완성'); assert.ok(Math.abs(setBonus(S2) - set.bonus) < 1e-9);
});

test('프리셋: 기본 3칸 · 냥젤리로 늘림(최대 6) · 저장 → 불러오기', () => {
  const S = save(5, { gems: 100 }), owned = ['bakery', 'front'];
  assert.equal(presetSlots(S), 3);
  const id = DECO.find((d) => d.gold && d.cells === 1).id; giveDeco(S, id, 2);
  const a = spot(S, owned, id); placeDeco(S, owned, id, ...a);
  assert.ok(savePreset(S, 0));
  storeDeco(S, 0);
  assert.deepEqual(loadPreset(S, owned, 0), { placed: 1, missing: 0 }); assert.equal(S.deco.placed.length, 1);
  assert.ok(addPresetSlot(S, pay(S))); assert.equal(S.gems, 100 - PRESET_SLOT_GEMS); assert.equal(presetSlots(S), 4);
  while (presetSlots(S) < PRESET_MAX) { S.gems += PRESET_SLOT_GEMS; addPresetSlot(S, pay(S)); }
  S.gems = 999; assert.equal(addPresetSlot(S, pay(S)), false, '최대 6칸');
});

test('진행: 마을 레벨 → 땅 넓히기 · 가게 해금(꽃집 → 잡화점 → 카페 → 서점 → 우체국 → 약국, 12-16 Hyper3D 건물) · 해금 예고 · 상점 탭', () => {
  assert.deepEqual(TOWN_SHOPS.map((s) => [s.id, s.lv]), [['flower', 3], ['general', 5], ['cafe', 7], ['bookstore', 9], ['post', 11], ['pharmacy', 13]]);
  // 장식 줄(line)은 처음 세 가게만 — 나머지 셋은 건물만 연다
  assert.deepEqual(TOWN_SHOPS.filter((s) => s.line).map((s) => s.id), ['flower', 'general', 'cafe']);
  assert.equal(townLevel(save(1)).lv, 1); assert.equal(townLevel(save(5)).lv, 5);
  // 가게가 열려야 그 줄 장식을 산다
  const flower = DECO.find((d) => d.line === 'flower' && catalog(T0).includes(d));
  assert.match(buyBlock(save(2), flower.id, T0), /Lv\.3/); assert.equal(buyBlock(save(3), flower.id, T0), null);
  // 땅: 레벨 → 골드 → 넓힘
  const S = save(1, { gold: 1e5 });
  assert.equal(landState(S, 'farm').state, 'level');
  S.goal.i = Math.ceil(LEVEL_XP[LAND.farm.lv - 1] / GOAL_XP);
  assert.equal(landState(S, 'farm').state, 'buy'); assert.ok(buyLand(S, 'farm')); assert.equal(landState(S, 'farm').state, 'owned');
  const next = nextUnlocks(save(1), LAND, {});
  assert.ok(next.length >= 3 && next[0].lv === 2, '다음 해금 예고(레벨순)');
  assert.ok(next.some((n) => n.kind === 'shop'), '가게 해금도 예고');
  assert.deepEqual(SHOP_TABS.map((t) => t[0]), ['today', 'building', 'decor', 'nature', 'ground', 'season', 'inv'], '상점 탭: 오늘의 추천 / 건물 / 장식 / 자연 / 바닥·길 / 시즌 한정 / 보관함');
  assert.equal(DECO_CATS.length, 5);
});

test('BM 상품: 상품 ID 와 가격(원) 분리 · 초안 가격 · 확률 상자 없음', () => {
  assert.deepEqual(PRICE_KRW, { starterPack: 2200, monthlyJelly: 4900, nyanPass: 10900, removeAds: 3300, costumeBerry: 3300, themePack: 4400,
    gems_60: 1100, gems_165: 2900, gems_420: 6900, gems_780: 12000, gems_2800: 39000, gems_6000: 79000, rivalSet: 3300 });
  assert.equal(PRODUCTS.filter(p => p.tab === 'pack')[0].id, 'starterPack');
  assert.deepEqual(PRODUCTS.filter(p => p.tab === 'gems').map(p => [p.grant.gems, PRICE_KRW[p.id]]), [[60,1100],[165,2900],[420,6900],[780,12000],[2800,39000],[6000,79000]]);
  assert.equal(new Set(PRODUCTS.map(p => p.storeId)).size, PRODUCTS.length);
  const spec = fs.readFileSync(path.join(ROOT, 'docs/monetization-auth-integration-spec.md'), 'utf8');
  for (const p of PRODUCTS) {
    const row = spec.split('\n').find((l) => l.startsWith(`| \`${p.id}\``));
    if (!row) { assert.ok(p.id === 'rivalSet', `${p.id}: 결제 스펙 표에 없다`); continue; }
    assert.ok(row.includes(`\`${p.storeId}\``), `${p.id}: storeId = 문서 (${p.storeId})`);
    assert.ok(row.includes(`₩${PRICE_KRW[p.id].toLocaleString('en-US')}`), `${p.id}: 가격 = 문서`);
    if (p.id.startsWith('gems_')) assert.ok(row.includes(`젤리 ${p.grant.gems.toLocaleString('en-US')}`), `${p.id}: 젤리 수 = 문서`);
  }
  const gl = PRODUCTS.filter(p => p.tab === 'gems').map(p => p.grant.gems / PRICE_KRW[p.id]);
  assert.ok(gl.every((v, i) => !i || v > gl[i - 1]), '젤리 여섯 묶음의 원당 수량은 증가한다');
  for (const p of PRODUCTS) assert.ok(PRICE_KRW[p.id], `${p.id}: 가격은 PRICE_KRW 한곳`);
  assert.equal(PRODUCTS.find((p) => p.id === 'monthlyJelly').days, 30);
  assert.ok(!PRODUCTS.some((p) => /random|gacha|box/i.test(p.id + (p.type || ''))), '확률 상자 상품 없음');
});

test('예전 꾸미기(#100, main) 세이브를 한 번 옮긴다: 같은 GLB 의 늘 파는 장식으로 · 없으면 산 값을 돌려주고 · 놓인 것은 보관함으로 · 세트 기록은 비운다', async () => {
  const { FROM_100, REFUND_100, migrateFrom100, takeMoved100Note } = await import('../www/js/data/town_deco.js');
  // #100 카탈로그 51종(www/js/data/deco_shop.js, 12-16 에 지움)이 빠짐없이 한쪽에 있다
  assert.equal(Object.keys(FROM_100).length + Object.keys(REFUND_100).length, 51);
  assert.ok(!Object.keys(FROM_100).some((id) => REFUND_100[id]), '둘 다에 있지 않다');
  for (const [from, to] of Object.entries(FROM_100)) {
    const d = DECO_BY_ID[to];
    assert.ok(d && qaPass(d), `${from} → ${to} 는 검수 합격 장식`);
    assert.ok(!d.season && !d.landmark && !d.pack && !d.event && !d.token, `${from} → ${to} 는 늘 파는 장식(시즌 · 패스 · 패키지 · 이벤트 보상을 공짜로 주지 않는다)`);
  }
  for (const [id, r] of Object.entries(REFUND_100)) assert.ok((r.gold > 0) !== (r.gems > 0), `${id} 돌려줄 값 하나`);

  const S = { gold: 100, gems: 5, deco: {
    inv: { d_shrubs: 2, d_tiny_cottage: 1, d_cat_arch: 1 },
    placed: [{ uid: 1, id: 'd_mailbox', x: 3, z: 4, rot: 0.8 }, { uid: 2, id: 'd_honey_well', x: 1, z: 1, rot: 0 }],
    sets: { flower_road: true }, seq: 2, sold: 1,
    zones: {}, presets: [null, null, null], token: { season: '', n: 0 }, // 새 기본값(state.js merge 가 채운 칸)은 그대로
  } };
  assert.equal(invCount(S, 'n_shrubs'), 2, '처음 읽을 때 옮긴다');
  const d = S.deco;
  assert.deepEqual(d.inv, { n_shrubs: 2, d_mailbox: 1 });
  assert.deepEqual(d.placed, [], '놓여 있던 것은 보관함으로');
  assert.deepEqual(d.sets, {}, '세트 기록은 비운다(같은 이름 다른 구성)');
  assert.ok(!('seq' in d) && !('sold' in d));
  assert.equal(S.gold, 100 + 24000 + 5000, '없는 코인 장식은 코인으로');
  assert.equal(S.gems, 5 + 70, '없는 젤리 장식은 젤리로');
  assert.match(takeMoved100Note(S), /보관함에 넣어 뒀어요.*코인 29,000 · 젤리 70/);
  assert.equal(takeMoved100Note(S), null, '알림은 한 번');
  invCount(S, 'n_shrubs'); ownedCount(S, 'd_mailbox');
  assert.equal(S.gold, 29100, '두 번 옮기지 않는다');
  assert.equal(migrateFrom100({ gold: 0, gems: 0 }, { inv: {}, placed: [], sets: {}, seq: 0, sold: 0 }).items, 0, '빈 #100 세이브');
  const fresh = { gold: 0, gems: 0, deco: decoDefault() };
  invCount(fresh, 'x');
  assert.equal(fresh.deco.moved100, undefined, '새 세이브는 건드리지 않는다');
});
