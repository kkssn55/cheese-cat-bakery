// 마을 산책 선물(www/js/data/town_walk.js): 자리는 날짜로 정해지고 길 위(비어 있는 곳)에 놓이며, 보상은 이상 감지 한도와 멀다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { TOWN_WALK, walkSpots, walkReward, WALK_TOWN_SPOTS, WALK_BAND_SPOTS } from '../www/js/data/town_walk.js';
import { GROUND_HAMLET, hamletBox } from '../www/js/data/town_ground.js';
import { TOWN_BILLBOARD_FILL } from '../www/js/data/town_billboard_fill.js';
import { defaultState } from '../www/js/core/state.js';
const { DEFAULTS } = createRequire(import.meta.url)('../firebase/functions/detect.js');

test('같은 날은 같은 자리, 다른 날은 대개 다른 자리 · 마을 1 + 동 1 + 서 1', () => {
  assert.deepEqual(walkSpots('2026-12-15'), walkSpots('2026-12-15'));
  const days = Array.from({ length: 30 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
  assert.ok(new Set(days.map((d) => JSON.stringify(walkSpots(d)))).size >= 25, '한 달 동안 자리가 바뀐다');
  for (const d of days) {
    const s = walkSpots(d);
    assert.equal(s.length, TOWN_WALK.perDay);
    assert.equal(new Set(s.map((g) => g.id)).size, s.length, 'id 겹침 없음');
    const [t, e, w] = s;
    assert.ok(Math.abs(t.x) < 31 && Math.abs(t.z) < 21, '첫 상자는 마을 안');
    assert.ok(e.x > 31 && w.x < -31, '동 · 서 이웃 동네에 하나씩');
  }
});

test('이웃 동네 상자는 집 모형 · 빌보드를 가리지 않는다(오솔길 위)', () => {
  const boxes = GROUND_HAMLET.map(hamletBox);
  for (const [x, z] of WALK_BAND_SPOTS) {
    assert.ok(!boxes.some(([x0, z0, x1, z1]) => x > x0 - 0.6 && x < x1 + 0.6 && z > z0 - 0.6 && z < z1 + 0.6), `집 모형 위 ${x},${z}`);
    assert.ok(!TOWN_BILLBOARD_FILL.some(([, bx, bz]) => Math.hypot(bx - x, bz - z) < 0.7), `빌보드 위 ${x},${z}`);
  }
  assert.ok(WALK_TOWN_SPOTS.length >= 10 && WALK_BAND_SPOTS.length >= 20);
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
