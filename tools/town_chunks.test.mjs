// 실제 GLB를 받는 중 사용자가 다른 장식이나 같은 장식을 골라도 입력이 뒤로 밀리지 않아야 한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { townChunks, zoneQueue } from '../www/js/game/town_chunks.js';

const later = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let done; const wait = new Promise(resolve => { done = resolve; }); return { wait, done }; };

test('미리보기는 세 개씩 읽고 이미 고른 장식이 끝나야 다음 묶음을 요청한다', async () => {
  const first = deferred(), selection = deferred(), calls = [], have = new Set(['old']);
  const chunks = townChunks({
    has: id => have.has(id), disposed: () => false, pause: later,
    load: async ids => {
      calls.push(ids.slice());
      if (ids[0] === 'a') await first.wait;
      if (ids[0] === 'pick') await selection.wait;
      ids.forEach(id => have.add(id));
    },
  });
  const preview = chunks.preview(['old', 'a', 'b', 'a', 'c', 'd', 'e', 'pick'], () => true, () => 1);
  await later();
  const a = chunks.pick(['pick']), b = chunks.pick(['a', 'pick']);
  await later();
  assert.deepEqual(calls, [['a', 'b', 'c'], ['pick']]);
  first.done();
  await later(); await later();
  assert.equal(calls.length, 2);
  selection.done();
  assert.deepEqual(await a, ['pick']);
  assert.deepEqual(await b, ['a', 'pick']);
  assert.equal(await preview, 2);
  assert.deepEqual(calls, [['a', 'b', 'c'], ['pick'], ['d', 'e']]);
});

test('지면 교체·마을 닫힘은 남은 묶음과 늦게 도착한 고스트를 폐기한다', async () => {
  let closed = false, current = true, count = 0;
  const chunks = townChunks({ has: () => false, disposed: () => closed, pause: later,
    load: async () => { count++; current = false; } });
  assert.equal(await chunks.preview([1, 2, 3, 4], () => current, () => assert.fail('옛 장면')), 0);
  assert.equal(count, 1);
  const pick = chunks.pick([1]); closed = true;
  assert.deepEqual(await pick, []);
  assert.deepEqual(await chunks.pick([2]), []);
  assert.equal(count, 1);
});

test('누락과 디코드 오류 뒤 다시 고를 수 있고 완료된 파일은 재요청하지 않는다', async () => {
  let attempts = 0;
  const chunks = townChunks({ has: id => id === 'tray' && attempts === 3, disposed: () => false,
    load: async () => { if (++attempts === 1) throw Error('decode'); } });
  await assert.rejects(chunks.pick(['tray']), /decode/);
  assert.deepEqual(await chunks.pick(['tray']), []);
  assert.deepEqual(await chunks.pick(['tray']), ['tray']);
  assert.deepEqual(await chunks.pick(['tray']), ['tray']);
  assert.equal(attempts, 3);
});

test('마을 기본 장식은 가격순 첫 네 개만 준비하고 울타리·우체통·새집을 바로 고른다', async () => {
  const { starterDecorGLB } = await import('../www/js/game/town_layer.js');
  assert.deepEqual(starterDecorGLB(), ['ground_wooden_fence', 'hamlet_white_fence', 'hamlet_mailbox', 'hamlet_birdhouse']);
});

test('카메라가 이동하면 다음 구역부터 새 순서로 읽고 중복 모형은 한 번만 받는다', async () => {
  const camera = { cx: 0, cz: 0 };
  const home = [['front', 'sign', 1, 1], ['front', 'box', 1, -1], ['front', 'lamp', 0, 2], ['front', 'grass', 1, 3]];
  const lots = [['park', 'bench', -29, 2], ['park', 'bench', -30, 1], ['park', 'grass', -31, 0], ['farm', 'cart', 7, 3]];
  const calls = [], have = new Set();
  const stream = townChunks({
    has: id => have.has(id), disposed: () => false, pause: later,
    load: async ids => { calls.push(ids); ids.forEach(id => have.add(id)); camera.cx = -30; },
  });
  const count = await stream.preview([...home, ...lots].map(row => row[1]), () => true, () => 1, zoneQueue(home, lots, () => camera));
  assert.deepEqual(calls, [['sign', 'box', 'lamp'], ['bench', 'grass'], ['cart']]);
  assert.equal(count, 3);
});

test('문 앞과 마지막 시야를 함께 준비하고 먼 구역만 늦춘다. 직접 둔 장식은 편집을 위해 남긴다', async () => {
  const { entryModels, inEntryView, plotGLBList } = await import('../www/js/game/town_layer.js');
  const { TOWN_ZONE_IDS } = await import('../www/js/data/town_content.js');
  const { townView } = await import('../www/js/game/town_lod.js');
  const S = { shopLv: 5, land: { owned: TOWN_ZONE_IDS }, dex: {} };
  const view = cx => townView({ cx, cz: -5, zoom: 2 }, 1560, 720);
  const home = view(-9.5), market = view(25.5);
  const all = entryModels(S), near = entryModels(S, [home]), both = entryModels(S, [home, market]);
  assert.ok(near.size < both.size && both.size < all.size);
  for (const id of near) assert.ok(both.has(id));
  for (const row of plotGLBList(S, new Set())) {
    if (inEntryView(row, [home, market])) assert.ok(both.has(row[1]));
    assert.ok(inEntryView([null, ...row.slice(1)], [home]));
  }
});

test('도착 시 주요 건물과 움직이는 고양이는 상세본, 나머지는 캐시에 상관없이 경량본으로 시작한다', async () => {
  const { entryModels, entryDetail, DETAIL_LIMIT, WALKER_GLB } = await import('../www/js/game/town_layer.js');
  const { TOWN_ZONE_IDS } = await import('../www/js/data/town_content.js');
  const { WALK_CATS } = await import('../www/js/game/town_cats.js');
  const { townView } = await import('../www/js/game/town_lod.js');
  const S = { shopLv: 5, land: { owned: TOWN_ZONE_IDS }, dex: {} };
  const views = cx => [townView({ cx, cz: -5, zoom: 1 }, 852, 393)];
  const byDoor = entryDetail(S, views(-9.5)), byShop = entryDetail(S, views(25.5));
  for (const [cx, detail] of [[-9.5, byDoor], [25.5, byShop]]) {
    const models = entryModels(S, views(cx));
    assert.ok(detail.size <= DETAIL_LIMIT && DETAIL_LIMIT === 10);
    assert.ok(models.size > detail.size);
    for (const id of detail) assert.ok(models.has(id), id);
    for (const id of [...WALK_CATS, WALKER_GLB.cart, 'bakery_building']) assert.ok(detail.has(id), id);
  }
  assert.notDeepEqual(byDoor, byShop);
});

test('고밀도 화면은 안정된 프레임에서만 해상도를 올리고 지연이 누적되면 원래 밀도로 돌아간다', async () => {
  const { townDensity } = await import('../www/js/data/town.js');
  const s = {};
  const sample = (n, dt, dpr = 3) => {
    for (let i = 0; i < n; i++) s.density = townDensity(s, dt, dpr);
    return s.density;
  };
  assert.equal(sample(29, 16), 1);
  assert.equal(sample(1, 16), 1.25);
  assert.equal(sample(60, 16), 1.5);
  assert.equal(sample(7, 60), 1.5);
  assert.equal(sample(60, 32), 1.5);
  assert.equal(sample(8, 60), 1.25);
  assert.equal(sample(24, 60), 1);
  assert.equal(sample(60, 16, 1), 1);
});
