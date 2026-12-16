// 마을 꾸미기 코어(www/js/core/deco.js) · 상점 카탈로그(www/js/data/deco_shop.js)
import { test } from 'node:test';
// 라이벌 오픈 이벤트 · 공유 카드 · 유입 검사도 npm test 에 함께 돈다(package.json 은 #104 와 겹치는 핫스팟이라 목록을 늘리지 않음)
import './rival_share_growth.test.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import {
  DECO, DECO_BY_ID, DECO_CATS, DECO_SETS, setItems, decoPrice, dailyDeals, decoRadius, decoSlot, DEAL_OFF,
  BEAUTY_MAX, BEAUTY_PER_STAR, DECO_MAX_EACH, DECO_MAX_PLACED, SELL_RATE,
} from '../www/js/data/deco_shop.js';
import {
  decoState, buyDeco, buyProblem, sellDeco, sellPrice, invCount, ownedCount, townBeauty, beautyBonus, setProgress,
  placeProblem, zoneLand, beginEdit, editPlace, editMove, editStore, editStoreAll, editUndo, commitEdit, cancelEdit,
  findPlaced, decoRenderList, decoGLBs, turn, snap,
} from '../www/js/core/deco.js';
import { defaultState } from '../www/js/core/state.js';
import { ZONES } from '../www/js/data/town.js';
import { SHOP_LEVELS } from '../www/js/data/meta.js';
const { DEFAULTS } = createRequire(import.meta.url)('../firebase/functions/detect.js');

const fresh = (o = {}) => Object.assign(defaultState(), { gold: 1e6, gems: 1e4, shopLv: 5 }, o);
const pay = (S) => (k, n) => { const key = k === 'gems' ? 'gems' : 'gold'; if (S[key] < n) return false; S[key] -= n; return true; };
const LAND = { rects: [[0, 0, 20, 20]], blockers: [[15, 15, 1]], road: (x, z, m) => Math.abs(z - 10) < 1 + m };

test('카탈로그: id · 분류 · 세트가 맞고, 값이 하나는 있고, GLB 슬롯 · 파일이 있다', () => {
  assert.equal(new Set(DECO.map((d) => d.id)).size, DECO.length, 'id 겹침 없음');
  const cats = new Set(DECO_CATS.map(([c]) => c));
  for (const d of DECO) {
    assert.match(d.id, /^d_[a-z0-9_]+$/, `${d.id} 소문자 snake_case`);
    assert.ok(cats.has(d.cat), `${d.id} 분류`);
    assert.ok(d.gold > 0 || d.gems > 0, `${d.id} 값`);
    assert.ok(d.star > 0 && d.s > 0, `${d.id} ★ · 크기`);
    assert.ok(decoSlot(d), `${d.id} → 슬롯 ${d.glb}`);
    assert.ok(fs.existsSync(new URL(`../www/assets/models/town_${d.glb}.glb`, import.meta.url)), `${d.glb} GLB 파일`);
    assert.ok(fs.existsSync(new URL(`../www/assets/img/deco_shop/${d.id}.webp`, import.meta.url)), `${d.id} 아이콘(node tools/deco_shop_thumbs.mjs)`);
    assert.ok(decoRadius(d) > 0.15 && decoRadius(d) < 1.6, `${d.id} 반지름 ${decoRadius(d)}`);
    if (d.lv) assert.ok(d.lv >= 1 && d.lv <= SHOP_LEVELS.length, `${d.id} 해금 단계`);
  }
  for (const s of DECO_SETS) assert.ok(setItems(s.id).length >= 3, `${s.id} 세트는 셋 이상`);
  for (const d of DECO) if (d.set) assert.ok(DECO_SETS.some((s) => s.id === d.set), `${d.id} 세트 이름`);
  for (const [c] of DECO_CATS) assert.ok(DECO.filter((d) => d.cat === c).length >= 4, `${c} 분류에 넷 이상`);
});

test('가게 단계마다 새 코인 장식이 열리고, 값은 그 단계 확장 값을 넘지 않는다', () => {
  for (const L of SHOP_LEVELS) {
    const at = DECO.filter((d) => d.gold && (d.lv || 1) === L.lv);
    assert.ok(at.length >= 2, `${L.lv}단계 새 장식 ${at.length}`);
    const next = SHOP_LEVELS[L.lv]?.cost ?? Infinity;
    for (const d of at) assert.ok(d.gold < next, `${d.id} ${d.gold} < 다음 확장 ${next}`);
  }
  assert.ok(DECO.filter((d) => d.gold && (d.lv || 1) === 1).every((d) => d.gold <= 600), '처음 장식은 싸다');
});

test('오늘의 추천: 같은 날 같은 3개(코인 2 · 젤리 1), 날마다 바뀌고, 값이 내려간다', () => {
  assert.deepEqual(dailyDeals(20000), dailyDeals(20000));
  const days = Array.from({ length: 30 }, (_, i) => dailyDeals(20000 + i));
  assert.ok(new Set(days.map((d) => d.join())).size >= 25);
  for (const d of days) {
    assert.equal(new Set(d).size, 3);
    assert.equal(d.filter((id) => DECO_BY_ID[id].gold).length, 2);
    assert.ok(DECO_BY_ID[d[0]].gems && !DECO_BY_ID[d[0]].gold);
  }
  const [gemId, goldId] = dailyDeals(20000);
  assert.equal(decoPrice(goldId, 20000).gold, Math.round(DECO_BY_ID[goldId].gold * (1 - DEAL_OFF.gold)));
  assert.equal(decoPrice(gemId, 20000).gems, Math.round(DECO_BY_ID[gemId].gems * (1 - DEAL_OFF.gems)));
  assert.ok(decoPrice(gemId, 20000).deal);
  const other = DECO.find((d) => d.gold && !dailyDeals(20000).includes(d.id));
  assert.equal(decoPrice(other.id, 20000).gold, other.gold);
});

test('사기: 코인 · 젤리 · 가게 단계 잠금 · 개수 상한 · 돈이 모자라면 아무 일도 없다', () => {
  const S = fresh({ shopLv: 1, gold: 1000, gems: 50 });
  const day = 20000, notDeal = (id) => !dailyDeals(day).includes(id);
  const cheap = DECO.find((d) => d.gold && !d.gems && (d.lv || 1) === 1 && notDeal(d.id));
  assert.ok(buyDeco(S, cheap.id, 'gold', pay(S), { day }).ok);
  assert.equal(S.gold, 1000 - cheap.gold);
  assert.equal(invCount(S, cheap.id), 1);

  const lv3 = DECO.find((d) => d.gold && !d.gems && d.lv === 3);
  assert.match(buyProblem(S, lv3.id, 'gold', day), /3단계/);
  assert.equal(buyDeco(S, lv3.id, 'gold', pay(S), { day }).ok, false);

  const both = DECO.find((d) => d.gold && d.gems && (d.lv || 1) > 1);
  assert.match(buyProblem(S, both.id, 'gold', day), /단계/, '코인은 잠겼어도');
  assert.equal(buyProblem(S, both.id, 'gems', day), null, '젤리로는 산다');

  const gemOnly = DECO.find((d) => d.gems && !d.gold);
  assert.match(buyProblem(S, gemOnly.id, 'gold', day), /코인으로는/);

  const before = JSON.stringify(S);
  const pricey = DECO.find((d) => d.gems > 50 && !d.gold);
  const r = buyDeco(S, pricey.id, 'gems', pay(S), { day });
  assert.equal(r.ok, false);
  assert.equal(JSON.stringify(S), before, '돈이 모자라면 그대로');

  const R = fresh();
  for (let i = 0; i < DECO_MAX_EACH; i++) assert.ok(buyDeco(R, cheap.id, 'gold', pay(R), { day }).ok);
  assert.match(buyProblem(R, cheap.id, 'gold', day), /까지/);
  assert.equal(ownedCount(R, cheap.id), DECO_MAX_EACH);
});

test('팔기: 코인 장식만, 코인 값의 일부 · 젤리 장식은 못 판다', () => {
  const S = fresh();
  const g = DECO.find((d) => d.gold && !d.gems), j = DECO.find((d) => d.gems && !d.gold);
  buyDeco(S, g.id, 'gold', pay(S)); buyDeco(S, j.id, 'gems', pay(S));
  assert.equal(sellPrice(g.id), Math.floor(g.gold * SELL_RATE));
  assert.ok(sellPrice(g.id) < decoPrice(g.id).gold, '사고팔아 돈을 벌 수 없다(추천 할인가보다 싸게)');
  assert.equal(sellDeco(S, g.id), sellPrice(g.id));
  assert.equal(invCount(S, g.id), 0);
  assert.equal(sellDeco(S, g.id), 0, '없으면 0');
  assert.equal(sellDeco(S, j.id), 0);
  assert.equal(invCount(S, j.id), 1);
});

test('놓을 자리: 땅 안 · 길 밖 · 서 있는 것 · 다른 장식과 안 겹침', () => {
  const id = 'd_mailbox', r = decoRadius(DECO_BY_ID[id]);
  assert.equal(placeProblem(LAND, [], id, 5, 5), null);
  assert.match(placeProblem(LAND, [], id, 30, 5), /내 땅이 아니/);
  assert.match(placeProblem(LAND, [], id, r / 2, 5), /땅 끝/);
  assert.match(placeProblem(LAND, [], id, 5, 10), /길/);
  assert.match(placeProblem(LAND, [], id, 15, 15.5), /건물/);
  const placed = [{ uid: 1, id, x: 5, z: 5 }];
  assert.match(placeProblem(LAND, placed, id, 5.2, 5), /다른 장식/);
  assert.equal(placeProblem(LAND, placed, id, 5.2, 5, 1), null, '옮기는 자기 자신은 빼고');
  assert.equal(placeProblem(LAND, placed, id, 5 + 2 * r + 0.05, 5), null);
});

test('기본 땅(zoneLand): 열린 구역만 · 가게 건물 · 확장지 · 농장은 빼고 · 큰길 위는 안 됨', () => {
  const S = defaultState();
  const land = zoneLand(S);
  assert.ok(land.rects.length >= 1, '처음부터 문 앞 마당에는 놓는다');
  assert.equal(placeProblem(land, [], 'd_mailbox', -9.5, -2), null, '문 앞 마당');
  assert.match(placeProblem(land, [], 'd_mailbox', -9.5, -9), /내 땅/, '가게 건물 자리');
  assert.match(placeProblem(land, [], 'd_mailbox', 12.5, -7), /내 땅/, '아직 안 열린 광장');
  // 구역이 열리는 규칙: main 은 할 일 진행(goal.i), 비주얼 재작업 브랜치는 땅 사기(S.land.owned). 둘 다 열어 둔다
  S.goal.i = 99; S.land = { ...(S.land || {}), owned: ZONES.map((z) => z.id) };
  assert.equal(placeProblem(zoneLand(S), [], 'd_mailbox', 12.5, -7), null, '열리면 광장에도');
  assert.match(placeProblem(zoneLand(S), [], 'd_mailbox', 3, 3), /길|내 땅/);
});

test('편집 세션: 놓기 · 옮기기 · 돌리기 · 보관 · 되돌리기는 확정 전까지 S 를 바꾸지 않는다', () => {
  const S = fresh();
  buyDeco(S, 'd_mailbox', 'gold', pay(S)); buyDeco(S, 'd_mailbox', 'gold', pay(S));
  const E = beginEdit(S, LAND);
  const u1 = editPlace(E, 'd_mailbox', 5.2, 4.9, Math.PI / 4);
  assert.ok(u1);
  assert.deepEqual([findPlaced(E, u1).x, findPlaced(E, u1).z], [5, 5], '0.5 칸에 맞춘다');
  assert.equal(editPlace(E, 'd_mailbox', 5, 5), 0, '같은 자리 겹침');
  const u2 = editPlace(E, 'd_mailbox', 8, 5);
  assert.ok(u2 && u2 !== u1);
  assert.equal(editPlace(E, 'd_mailbox', 3, 3), 0, '보관함이 비었다');
  assert.ok(editMove(E, u1, 2, 2, turn(Math.PI / 4)));
  assert.equal(findPlaced(E, u1).rot, Math.PI / 2);
  assert.equal(editMove(E, u1, 8, 5), false, '다른 장식 위로는 못 옮김');
  assert.ok(editStore(E, u2));
  assert.equal(E.draft.inv.d_mailbox, 1);
  assert.equal(decoState(S).placed.length, 0, '아직 S 는 그대로');
  assert.equal(invCount(S, 'd_mailbox'), 2);
  assert.ok(editUndo(E));
  assert.ok(findPlaced(E, u2), '보관을 되돌리면 다시 놓여 있다');
  const fresh1 = commitEdit(E);
  assert.deepEqual(fresh1, []);
  assert.equal(decoState(S).placed.length, 2);
  assert.equal(invCount(S, 'd_mailbox'), 0);
  assert.equal(editPlace(E, 'd_mailbox', 1, 1), 0, '닫힌 세션은 못 고친다');

  const C = beginEdit(S, LAND);
  editStoreAll(C);
  cancelEdit(C);
  assert.equal(decoState(S).placed.length, 2, '취소하면 그대로');
});

test('편집 중에 산 장식: 취소 · 되돌리기를 해도 보관함에 남는다', () => {
  const S = fresh();
  buyDeco(S, 'd_shrubs', 'gold', pay(S));
  const E = beginEdit(S, LAND);
  editPlace(E, 'd_shrubs', 4, 4);
  assert.ok(buyDeco(S, 'd_birdhouse', 'gold', pay(S), { edit: E }).ok);
  assert.equal(E.draft.inv.d_birdhouse, 1);
  editUndo(E); // 덤불 놓기를 되돌려도
  assert.equal(E.draft.inv.d_birdhouse, 1, '산 새집은 남는다');
  assert.equal(E.draft.inv.d_shrubs, 1);
  const u = editPlace(E, 'd_birdhouse', 6, 4);
  assert.ok(u);
  editUndo(E);
  assert.equal(E.draft.inv.d_birdhouse, 1);
  cancelEdit(E);
  assert.equal(invCount(S, 'd_birdhouse'), 1, '취소해도 S 보관함에');
  assert.equal(invCount(S, 'd_shrubs'), 1);
});

test('세트 보상은 확정할 때 한 번만 · 아름다움은 놓인 것만 · 상한', () => {
  const S = fresh();
  const items = setItems('flower_road');
  for (const id of items) buyDeco(S, id, 'gold', pay(S));
  assert.equal(townBeauty(S), 0, '보관함은 치지 않는다');
  const E = beginEdit(S, LAND);
  items.forEach((id, i) => assert.ok(editPlace(E, id, 2 + i * 3, 3), id));
  const done = commitEdit(E);
  assert.deepEqual(done.map((s) => s.id), ['flower_road']);
  assert.ok(setProgress(S).find((p) => p.id === 'flower_road').done);
  const star = items.reduce((a, id) => a + DECO_BY_ID[id].star, 0) + DECO_SETS.find((s) => s.id === 'flower_road').star;
  assert.equal(townBeauty(S), star);
  assert.equal(beautyBonus(S), star * BEAUTY_PER_STAR);

  const E2 = beginEdit(S, LAND);
  editStore(E2, decoState(S).placed[0].uid);
  commitEdit(E2);
  const E3 = beginEdit(S, LAND);
  editPlace(E3, items[0], 2, 16);
  assert.deepEqual(commitEdit(E3), [], '빼고 다시 놓아도 두 번 주지 않는다');

  const all = { deco: { placed: DECO.map((d, i) => ({ uid: i + 1, id: d.id, x: 0, z: 0 })) } };
  assert.equal(beautyBonus(all), BEAUTY_MAX, '상한');
  assert.ok(townBeauty(all) * BEAUTY_PER_STAR > BEAUTY_MAX, '다 모으면 상한을 넘는다(절반쯤에서 닿게)');
  assert.ok(townBeauty(all) * BEAUTY_PER_STAR < BEAUTY_MAX * 2.5, '너무 일찍 닿지는 않게');
});

test('세트 보상은 이상 감지 한도 안 · 놓는 수 상한', () => {
  const gems = DECO_SETS.reduce((a, s) => a + (s.reward.gems || 0), 0);
  assert.ok(gems < DEFAULTS.gemsFreePerDay, '세트 젤리를 하루에 다 받아도 한도 아래');
  const S = fresh();
  decoState(S).inv.d_mailbox = DECO_MAX_PLACED + 5;
  const E = beginEdit(S, { rects: [[0, 0, 100, 100]] });
  let n = 0;
  for (let i = 0; i < 12 && n < DECO_MAX_PLACED + 5; i++) for (let j = 0; j < 12; j++) if (editPlace(E, 'd_mailbox', 2 + i * 2, 2 + j * 2)) n++;
  assert.equal(n, DECO_MAX_PLACED);
});

test('세이브: 예전 초안(uid 없음) · 빈 세이브도 읽고, 그릴 목록 · GLB 목록을 낸다', () => {
  const S = defaultState();
  assert.deepEqual(decoRenderList(S), []);
  S.deco = { inv: { d_mailbox: 1 }, placed: [{ id: 'd_tulip_bed', x: 1, z: 2, rot: 0 }, { id: 'd_gone', x: 0, z: 0 }], sets: {} };
  const list = decoRenderList(S);
  assert.equal(list.length, 1, '모르는 장식은 건너뛴다');
  assert.ok(list[0].uid > 0 && list[0].glb === 'hamlet_tulip_bed');
  assert.ok(JSON.parse(JSON.stringify(S)).deco.seq >= 1, '세이브에 남는다');
  assert.ok(decoGLBs().length >= 40);
  assert.equal(snap(1.26), 1.5);
  assert.equal(turn(Math.PI * 7 / 4), 0);
  assert.equal(turn(0, -1), Math.PI * 7 / 4);
});

test('꾸미기 중에는 팔 수 없다(초안 · 세이브 보관함이 달라 복제되지 않게)', async () => {
  const { sellProblem, editOpen } = await import('../www/js/core/deco.js');
  const S = fresh();
  buyDeco(S, 'd_mailbox', 'gold', pay(S));
  const E = beginEdit(S, LAND);
  assert.equal(editOpen(), E);
  assert.ok(editPlace(E, 'd_mailbox', 5, 5));
  assert.match(sellProblem(S, 'd_mailbox'), /꾸미기/);
  assert.equal(sellDeco(S, 'd_mailbox'), 0, '팔리지 않는다');
  commitEdit(E);
  assert.equal(editOpen(), null);
  const st = decoState(S);
  assert.equal(st.placed.length + (st.inv.d_mailbox || 0), 1, '하나 그대로');
  buyDeco(S, 'd_mailbox', 'gold', pay(S));
  assert.equal(sellDeco(S, 'd_mailbox'), sellPrice('d_mailbox'), '끝나면 다시 팔 수 있다');
  const C = beginEdit(S, LAND); cancelEdit(C);
  assert.equal(editOpen(), null, '취소해도 닫힌다');
});

test('마을 어댑터(ui/deco_town.js): 화면 ↔ 땅 왕복 · 끌기 · 확대 · uid 로 물체 찾기 · 땅 조각 → 땅', async () => {
  const { townDecoHost, landFromPlots, decoTownGLBs } = await import('../www/js/ui/deco_town.js');
  const objs = [{ userData: { decoUid: 7 } }, { userData: {} }];
  const t = { root: {}, scene: { traverse: (f) => objs.forEach(f) }, cam: { cx: -8, cz: -2, zoom: 1.5 }, goal: { cx: 0 }, vel: { x: 1, z: 1 }, zoomTo: 1.5 };
  const H = townDecoHost(t, { glbObj: (id, s) => ({ id, s }), groundY: 0 });
  for (const [x, z] of [[-9.5, -2], [-12, 0], [-5, -4]]) {
    const s = H.toScreen(x, 0, z), g = H.toGround(s.x, s.y);
    assert.ok(Math.abs(g.x - x) < 1e-9 && Math.abs(g.z - z) < 1e-9, '왕복');
  }
  const before = H.toGround(640, 360);
  H.panBy(60, 0);
  assert.equal(t.goal, null); assert.deepEqual(t.vel, { x: 0, z: 0 }, '끌면 진행 중인 카메라 이동을 멈춘다');
  assert.ok(Math.abs(H.toGround(700, 360).x - before.x) < 1e-6, '끈 만큼 땅이 손가락을 따라온다');
  const anchor = H.toGround(400, 300);
  H.zoomBy(1.2, 400, 300);
  assert.ok(Math.abs(t.cam.zoom - 1.8) < 1e-9 && t.zoomTo === t.cam.zoom);
  const a2 = H.toGround(400, 300);
  assert.ok(Math.hypot(a2.x - anchor.x, a2.z - anchor.z) < 0.05, '확대 고정점');
  let clamped = 0; const H2 = townDecoHost(t, { clamp: (c) => { clamped++; c.cx = Math.max(-10, c.cx); } }); H2.panBy(2000, 0); H2.zoomBy(1.1);
  assert.equal(clamped, 2, '마을의 범위 제한을 부른다'); assert.ok(t.cam.cx >= -10 && Number.isFinite(t.cam.cz));
  assert.equal(H.objOf(7), objs[0]); assert.equal(H.objOf(8), null);
  assert.deepEqual(H.makeObj('hamlet_mailbox', 1.1), { id: 'hamlet_mailbox', s: 1.1 });
  const L = landFromPlots({ a: [0, 0, 10, 10], b: [10, 0, 20, 10] }, ['a'], { glbs: [['a', 'x', 2, 2, 0, 2], ['b', 'y', 12, 2, 0, 1], [null, 'z', 5, 5, 0, 1]], trees: [['a', 't', 8, 8]] });
  assert.deepEqual(L.rects, [[0, 0, 10, 10]]);
  assert.deepEqual(L.blockers, [[2, 2, 1.8], [5, 5, 0.9], [8, 8, 0.8]]);
  assert.match(placeProblem(L, [], 'd_mailbox', 2, 2.5), /건물/);
  assert.equal(placeProblem(L, [], 'd_mailbox', 5, 8), null);
  assert.ok(decoTownGLBs().includes('hamlet_tulip_bed'));
});
