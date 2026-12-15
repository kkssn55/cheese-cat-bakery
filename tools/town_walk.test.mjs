// 마을 산책 선물(www/js/data/town_walk.js): 자리는 날짜로 정해지고 내 땅 길 위(비어 있는 곳)에 놓이며, 보상은 이상 감지 한도와 멀다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { TOWN_WALK, walkSpots, walkSpotsFor, walkReward, WALK_TOWN_SPOTS } from '../www/js/data/town_walk.js';
import { PLOTS, PLOT_BUILDING_H, ownedBox } from '../www/js/data/town_plots.js';
import { LAND_START } from '../www/js/data/town_land.js';
import { ROADS, NODES } from '../www/js/data/town.js';
import { defaultState } from '../www/js/core/state.js';
const { DEFAULTS } = createRequire(import.meta.url)('../firebase/functions/detect.js');

const ALL = Object.keys(PLOTS);
const days = Array.from({ length: 30 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
const inPlot = ([x0, z0, x1, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

// 12-15 땅 넓히기: 이웃 동네 띠가 없어지고 카메라는 내 땅 안에서만 움직인다 → 선물은 내 땅 길 위 서로 다른 세 곳
test('같은 날은 같은 자리, 다른 날은 대개 다른 자리 · 내 땅 길 위 서로 다른 세 곳', () => {
  assert.deepEqual(walkSpots('2026-12-15'), walkSpots('2026-12-15'));
  assert.ok(new Set(days.map((d) => JSON.stringify(walkSpots(d)))).size >= 25, '한 달 동안 자리가 바뀐다');
  for (const owned of [ALL, LAND_START, [...LAND_START, 'farm'], [...LAND_START, 'farm', 'shops', 'plaza']]) {
    const box = ownedBox(owned), locked = ALL.filter((id) => !owned.includes(id)).map((id) => PLOTS[id]);
    for (const d of days) {
      const s = walkSpots(d, owned);
      assert.equal(s.length, TOWN_WALK.perDay, `땅 ${owned.join(',')}: 하루 ${TOWN_WALK.perDay}개`);
      assert.equal(new Set(s.map((g) => g.id)).size, s.length, 'id 겹침 없음');
      for (const g of s) {
        assert.ok(g.x >= box.x0 && g.x <= box.x1 && g.z >= box.z0 && g.z <= box.z1, `카메라가 가는 곳(내 땅 상자) 안: ${g.id}`);
        assert.ok(!locked.some((r) => inPlot(r, g.x, g.z)), `잠긴 땅 위가 아니다: ${g.id}`);
      }
    }
  }
});

test('선물은 길 위(비어 있는 곳)에 놓이고 건물을 가리지 않는다', () => {
  const onRoad = (x, z) => ROADS.some(([a, b]) => {
    const [ax, az] = NODES[a], [bx, bz] = NODES[b], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(ax + dx * t - x, az + dz * t - z) < 0.05;
  });
  for (const [x, z] of WALK_TOWN_SPOTS) {
    assert.ok(onRoad(x, z), `길 가운데 선 위 ${x},${z}`);
    assert.ok(PLOT_BUILDING_H.every(([, bx, bz]) => Math.hypot(bx - x, bz - z) > 2), `건물 위가 아니다 ${x},${z}`);
  }
  assert.ok(WALK_TOWN_SPOTS.length >= 20 && walkSpotsFor(LAND_START).length >= TOWN_WALK.perDay, '새 게임 땅에서도 하루치 자리가 있다');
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
