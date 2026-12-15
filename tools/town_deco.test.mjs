// 마을 꾸미기(data/town_deco.js): 상점 값 · 오늘의 추천 · 놓기 규칙 · 세트 · 아름다움 배율
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DECO, DECO_BY_ID, DECO_SETS, setItems, decoDefault, buyDeco, placeDeco, moveDeco, storeDeco, placeProblem, townBeauty, beautyBonus,
  BEAUTY_MAX, dailyDeals, decoPrice, decoGLBList, invCount } from '../www/js/data/town_deco.js';
import { TOWN_HAMLET_GLB, TOWN_GROUND_GLB } from '../www/js/data/town_content.js';
import { PLOTS } from '../www/js/data/town_plots.js';

const ALL = ['bakery', 'front', 'farm', 'lot', 'plaza', 'shops', 'park', 'station', 'homes'];
const wallet = (gold, gems) => { const w = { gold, gems }; w.spend = (k, n) => (w[k] >= n ? ((w[k] -= n), true) : false); return w; };
/** 놓을 수 있는 자리를 찾는다(테스트용) */
function freeSpot(S, owned, id) {
  for (const o of owned) { const [x0, z0, x1, z1] = PLOTS[o]; for (let x = x0; x <= x1; x += 0.5) for (let z = z0; z <= z1; z += 0.5) if (!placeProblem(S, owned, id, x, z)) return [x, z]; }
  return null;
}

test('상품 목록: GLB 슬롯이 있고 값 · 별 · 분류가 맞다, 세트는 2개 이상', () => {
  for (const d of DECO) {
    assert.ok(TOWN_HAMLET_GLB[d.glb] || TOWN_GROUND_GLB[d.glb], `${d.id}: GLB 슬롯 ${d.glb}`);
    assert.ok(d.gold > 0 || d.gems > 0, `${d.id}: 값`);
    assert.ok(d.star > 0 && d.r > 0 && d.s > 0);
  }
  assert.ok(DECO.filter((d) => d.gems).length >= 10, '젤리로 파는 3D 장식이 충분하다');
  for (const s of DECO_SETS) assert.ok(setItems(s.id).length >= 3, s.id);
});

test('오늘의 추천: 하루 3개 · 날짜가 같으면 같고 · 할인된다', () => {
  const a = dailyDeals(20000), b = dailyDeals(20000), c = dailyDeals(20001);
  assert.deepEqual(a, b); assert.equal(new Set(a).size, 3); assert.notDeepEqual(a, c);
  for (const id of a) { const p = decoPrice(id, 20000), d = DECO_BY_ID[id]; assert.ok(p.deal); if (d.gold) assert.ok(p.gold < d.gold); if (d.gems) assert.ok(p.gems < d.gems); }
});

test('사기 → 놓기 → 옮기기 · 보관, 잘못된 자리는 막힌다', () => {
  const S = { deco: decoDefault() }, w = wallet(1e6, 0), day = 1;
  assert.equal(buyDeco(S, 'd_gazebo', 'gems', w.spend, day), false, '젤리가 없으면 못 산다');
  assert.ok(buyDeco(S, 'd_tulip_bed', 'gold', w.spend, day)); assert.equal(invCount(S, 'd_tulip_bed'), 1);
  const owned = ['bakery', 'front'];
  assert.equal(placeProblem(S, owned, 'd_tulip_bed', 20, -10), '내 땅이 아니에요');
  assert.equal(placeProblem(S, owned, 'd_tulip_bed', -10, 3), '내 땅이 아니에요', '큰길은 땅 조각이 아니다');
  const at = freeSpot(S, owned, 'd_tulip_bed'); assert.ok(at, '시작 땅에도 놓을 자리가 있다');
  assert.deepEqual(placeDeco(S, owned, 'd_tulip_bed', ...at), []);
  assert.equal(invCount(S, 'd_tulip_bed'), 0); assert.equal(S.deco.placed.length, 1);
  assert.ok(buyDeco(S, 'd_tulip_bed', 'gold', w.spend, day));
  assert.equal(placeDeco(S, owned, 'd_tulip_bed', ...at), null, '같은 자리에 겹쳐 놓을 수 없다');
  assert.ok(moveDeco(S, owned, 0, at[0], at[1], 1.57), '제자리에서 돌리기는 된다(자기 자신과는 안 겹친다)');
  assert.ok(storeDeco(S, 0)); assert.equal(invCount(S, 'd_tulip_bed'), 2); assert.equal(S.deco.placed.length, 0);
});

test('세트를 다 놓으면 한 번만 보상 · 아름다움 배율은 상한', () => {
  const S = { deco: decoDefault() }, w = wallet(1e9, 1e6);
  let fresh = [];
  for (const id of setItems('cat_garden')) {
    assert.ok(buyDeco(S, id, DECO_BY_ID[id].gems ? 'gems' : 'gold', w.spend));
    fresh = placeDeco(S, ALL, id, ...freeSpot(S, ALL, id));
  }
  assert.deepEqual(fresh, ['cat_garden']);
  const b = townBeauty(S);
  assert.equal(b, setItems('cat_garden').reduce((a, id) => a + DECO_BY_ID[id].star, 0) + 25);
  storeDeco(S, 0); const again = setItems('cat_garden')[0];
  assert.deepEqual(placeDeco(S, ALL, again, ...freeSpot(S, ALL, again)), [], '다시 맞춰도 보상은 한 번');
  S.deco.placed = Array.from({ length: 400 }, () => ({ id: 'd_carousel', x: 0, z: 0 }));
  assert.equal(beautyBonus(S), BEAUTY_MAX);
  assert.equal(decoGLBList({ deco: { placed: [{ id: 'd_gazebo', x: 1, z: 2, rot: 0 }] } })[0][1], 'hamlet_garden_gazebo');
});
