// 마을 산책 선물(www/js/data/town_walk.js): 자리는 날짜로 정해지고 내 땅 길 위(비어 있는 곳)에 놓이며, 보상은 이상 감지 한도와 멀다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { TOWN_WALK, walkSpots, walkSpotsFor, walkReward, WALK_TOWN_SPOTS } from '../www/js/data/town_walk.js';
import { PLOTS, PLOT_TREES, PLOT_BB, plotGLBState, ownedBox } from '../www/js/data/town_plots.js';
import { LAND_START, LAND_ORDER } from '../www/js/data/town_land.js';
import { defaultState } from '../www/js/core/state.js';
const ALL = [...LAND_START, ...LAND_ORDER];
const days = Array.from({ length: 30 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
const { DEFAULTS } = createRequire(import.meta.url)('../firebase/functions/detect.js');

test('같은 날은 같은 자리, 다른 날은 대개 다른 자리 · 내 땅 길 위 서로 다른 세 곳', () => {
  assert.deepEqual(walkSpots('2026-12-15'), walkSpots('2026-12-15'));
  assert.ok(new Set(days.map((d) => JSON.stringify(walkSpots(d)))).size >= 25, '한 달 동안 자리가 바뀐다');
  for (const owned of [ALL, LAND_START, [...LAND_START, 'farm', 'plaza']]) {
    const box = ownedBox(owned), locked = Object.entries(PLOTS).filter(([id]) => !owned.includes(id)).map(([, r]) => r);
    for (const d of days) {
      const s = walkSpots(d, owned);
      assert.equal(s.length, TOWN_WALK.perDay, `${owned}: 세 상자`);
      assert.equal(new Set(s.map((g) => g.id)).size, s.length, 'id 겹침 없음');
      for (const g of s) {
        assert.ok(g.x >= box.x0 && g.x <= box.x1 && g.z >= box.z0 && g.z <= box.z1, `${g.id}: 카메라가 갈 수 있는 내 땅 상자 안`);
        assert.ok(!locked.some(([x0, z0, x1, z1]) => g.x >= x0 && g.x <= x1 && g.z >= z0 && g.z <= z1), `${g.id}: 잠긴 땅(구름) 밖`);
      }
    }
  }
});

test('선물 상자는 길 위 — 건물 · 나무 · 소품을 가리지 않는다', () => {
  const items = [...plotGLBState(ALL, { shopLv: 5, plazaStage: 0 }).map(([, id, x, z, , sc]) => [id, x, z, 0.9 * sc]), ...PLOT_TREES.map(([, id, x, z]) => [id, x, z, 1]), ...PLOT_BB.map(([, id, x, z]) => [id, x, z, 0.7])];
  for (const [x, z] of WALK_TOWN_SPOTS) {
    const hit = items.find(([, ix, iz, r]) => Math.hypot(ix - x, iz - z) < r + 0.5);
    assert.ok(!hit, `${x},${z} 가 ${hit?.[0]} 위`);
  }
  assert.ok(walkSpotsFor(ALL).length >= 10 && walkSpotsFor(LAND_START).length >= TOWN_WALK.perDay, '시작 땅에서도 세 상자 자리');
});

test('보상은 작다: 하루 세 상자 다 열어도 이상 감지 한도의 일부', () => {
  assert.deepEqual(walkReward(0.2, 0), { gold: TOWN_WALK.minCoins });
  assert.deepEqual(walkReward(10, 1), { gold: 300 });
  assert.deepEqual(walkReward(10, 2), { gold: 300, gems: TOWN_WALK.lastGems });
  const maxCpt = DEFAULTS.goldPerSec * 8; // 틱 8초 — 한도 끝까지 버는 가게
  const day = [0, 1, 2].map((i) => walkReward(maxCpt, i));
  assert.ok(day.reduce((a, r) => a + r.gold, 0) < DEFAULTS.goldBurst, 'goldBurst 아래');
  assert.ok(day.reduce((a, r) => a + (r.gems || 0), 0) <= DEFAULTS.gemsFreePerDay / 100, '젤리는 하루 무료 한도의 1% 이하');
});

test('세이브 기본값', () => {
  assert.deepEqual(defaultState().walk, { day: '', got: [] });
});
