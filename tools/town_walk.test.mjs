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

test('마을을 걷는 스티커는 얼굴이 화면에서 가는 쪽을 본다 — 그림이 원래 보는 쪽(face)까지 곱한다', async () => {
  const { walkerFlip, screenSide, project } = await import('../www/js/data/town.js');
  const cam = { cx: 3, cz: -2, zoom: 1.2 };
  for (let deg = 0; deg < 360; deg += 5) {
    const dir = (deg * Math.PI) / 180, ux = Math.sin(dir), uz = Math.cos(dir);
    const a = project(0, 0, 0, cam, 1280, 720), b = project(ux, 0, uz, cam, 1280, 720);
    const dx = b.x - a.x; // 실제 화면에서 가는 가로 거리(px)
    assert.ok(Math.sign(screenSide(dir)) === Math.sign(dx) || Math.abs(dx) < 1e-6, `${deg}°: 화면 가로 방향`);
    if (Math.abs(screenSide(dir)) <= 0.2) continue; // 거의 세로: 보던 쪽 유지(아래)
    for (const face of [1, -1]) {
      const { sx } = walkerFlip(screenSide(dir), face, dx < 0); // 보던 쪽을 일부러 반대로 줘도
      // 좌우 배율 sx 를 곱한 뒤 그림이 보는 쪽 = face × sx (1 = 오른쪽) — 가는 쪽과 같아야 한다
      assert.equal(face * sx, Math.sign(dx), `${deg}° face ${face}: 보는 쪽 = 가는 쪽`);
    }
  }
  // 거의 세로로 갈 때는 깜빡이지 않게 보던 쪽 그대로
  const up = Math.atan2(-Math.SQRT1_2, -Math.SQRT1_2); // 화면 위쪽(북서) — 가로 성분 0
  assert.ok(Math.abs(screenSide(up)) < 1e-9);
  assert.equal(walkerFlip(screenSide(up), 1, true).right, true);
  assert.equal(walkerFlip(screenSide(up), 1, false).right, false);
  assert.equal(walkerFlip(0.05, -1, false).right, false, '거의 서 있으면 보던 쪽 그대로');
});

test('마을 3D 고양이(game/town_cat3d.js): 털색 5종 · 머리가 모델 앞(+Z) · 걸을 때만 다리가 움직이고 · 가볍다', async () => {
  const THREE = await import('../www/vendor/three/three.module.js');
  const { buildTownCat } = await import('../www/js/game/town_cat3d.js');
  const { COATS } = await import('../www/js/data/coats.js');
  for (const { id } of COATS) {
    const cat = buildTownCat(THREE, id);
    cat.root.updateMatrixWorld(true);
    const head = new THREE.Vector3(), tail = new THREE.Vector3();
    cat.head.getWorldPosition(head); cat.tail.at(-1).getWorldPosition(tail);
    assert.ok(head.z > 0.25 && tail.z < -0.2, `${id}: 머리는 앞(+Z ${head.z.toFixed(2)}) · 꼬리는 뒤(${tail.z.toFixed(2)}) — 마을이 rotation.y = atan2(vx, vz) 로 돌리면 가는 쪽을 본다`);
    assert.equal(cat.legs.length, 4);
    assert.ok(cat.tris < 6000, `${id}: 삼각형 ${cat.tris}`);
    const box = new THREE.Box3().setFromObject(cat.root);
    assert.ok(box.min.y > -0.05 && box.min.y < 0.08 && box.max.y > 1 && box.max.y < 1.5, `${id}: 발이 땅에 닿고 키 ${box.max.y.toFixed(2)}`);
    cat.animate(0.5, 0);
    const still = cat.legs.map((l) => l.rotation.x);
    cat.animate(0.12, 0);
    assert.ok(cat.legs.every((l, i) => Math.abs(l.rotation.x - still[i]) < 0.02), `${id}: 서 있으면 다리가 거의 안 움직인다`);
    const seen = [];
    for (let k = 0; k < 30; k++) { cat.animate(1 / 30, 1.4); seen.push(cat.legs[0].rotation.x - cat.legs[1].rotation.x); }
    assert.ok(Math.max(...seen) > 0.4 && Math.min(...seen) < -0.4, `${id}: 걸으면 대각선 짝 다리가 번갈아 앞뒤로`);
    cat.dispose();
  }
});
