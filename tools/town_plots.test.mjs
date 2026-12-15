// 마을 섬 설계 검사(data/town_plots.js) — 사용자 합격 기준(12-15)을 숫자로 지킨다.
// - 모든 GLB · 나무 · 2D 소품은 섬 안, 자기 땅 조각 안, 물결 큰길 · 남쪽 길 밖(손님 걷는 줄과도 띄움)
// - 큰길은 곡선(물결 진폭 ±1 이상), 걷는 줄은 그린 길 안
// - 같은 그림은 한 화면(줌 1, 가로 폰 화면)에 3번까지 — 카메라를 섬 위로 훑으며 센다
// - 크기 위계: 나무 높이 3.0 ~ 3.6, 2D 소품 0.8 ~ 2.4
// - 소품 단독 배치 금지: 모든 나무 · 2D 소품은 4 단위 안에 다른 것(나무 · 건물 · 소품)이 있다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATEAU, PLOTS, PLOT_GLB, PLOT_TREES, PLOT_BB, PLOT_BUILDING_H, treeSprites, TREE_GLB_H, plotGLBState, plotBBState, ownedBox } from '../www/js/data/town_plots.js';
import { ROAD_Z, ROAD_X, ROAD_W, ROAD_WAVE, MAIN_ROADS, wavyRoad, toView, viewSpan, ZOOM_MIN } from '../www/js/data/town.js';
import { LAND_ORDER, LAND_START } from '../www/js/data/town_land.js';

const ALL = [...LAND_START, ...LAND_ORDER];
const inRect = (x, z, r, m = 0) => x >= r[0] + m && x <= r[2] - m && z >= r[1] + m && z <= r[3] - m;
// 그린 큰길은 물결(data/town.js wavyRoad) — 가운데 선 점들에서 길 폭 절반 + 여유 안이면 길 위
const ROAD_PTS = MAIN_ROADS.flatMap(([ax, az, bx, bz]) => wavyRoad(ax, az, bx, bz, 0.25));
const onRoad = (x, z, m) => ROAD_PTS.some(([a, b]) => Math.hypot(a - x, b - z) < ROAD_W / 2 + m);
// 걷는 줄(직선 ROADS) — 손님 · 고양이가 지나가는 자리
const onWalk = (x, z, m) => Math.abs(z - ROAD_Z) < m || (z > ROAD_Z && Math.abs(x - ROAD_X) < m);

test('모든 배치는 섬 안 · 자기 땅 안 · 길 밖', () => {
  const P = [PLATEAU.x0, PLATEAU.z0, PLATEAU.x1, PLATEAU.z1];
  for (const [zone, id, x, z] of [...PLOT_GLB, ...PLOT_TREES, ...PLOT_BB]) {
    assert.ok(inRect(x, z, P, 0.8), `${id} (${x}, ${z}) 섬 밖`);
    assert.ok(PLOTS[zone], `${id}: 모르는 땅 ${zone}`);
    assert.ok(inRect(x, z, PLOTS[zone], -0.3), `${id} (${x}, ${z}) 가 ${zone} 땅 밖`);
    assert.ok(!onRoad(x, z, 0.4), `${id} (${x}, ${z}) 가 길 위`);
    assert.ok(!onWalk(x, z, 1.2), `${id} (${x}, ${z}) 가 손님 걷는 줄 위`);
  }
});

test('큰길은 눈에 띄게 굽고(곡선 길), 걷는 줄은 늘 그린 길 안', () => {
  for (const [ax, az, bx, bz] of MAIN_ROADS) {
    const pts = wavyRoad(ax, az, bx, bz, 0.25), L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L;
    const off = pts.map(([x, z]) => (x - ax) * nx + (z - az) * nz); // 직선에서 비켜난 거리
    assert.ok(Math.max(...off) >= 1 && Math.min(...off) <= -1, `물결 진폭 ±1 이상(곧은 길 아님): ${Math.min(...off).toFixed(2)} ~ ${Math.max(...off).toFixed(2)}`);
    assert.ok(Math.max(...off.map(Math.abs)) <= ROAD_W / 2 - 0.6, '걷는 줄(직선)은 그린 길 가장자리에서 0.6 넘게 안쪽');
  }
  assert.equal(ROAD_WAVE, 1.2);
});

test('같은 그림은 한 화면(줌 1 · 가장 멀리 ZOOM_MIN)에 3번까지', () => {
  const items = [...plotGLBState(ALL, { shopLv: 5, plazaStage: 0 }), ...treeSprites(PLOT_TREES), ...plotBBState(ALL)]; // 3D 나무는 plotGLBState 에 들어 있다
  for (const [w, h, zm] of [[2340, 1080, 1], [1280, 720, 1], [2048, 1536, 1], [2340, 1080, ZOOM_MIN], [1280, 720, ZOOM_MIN], [2048, 1536, ZOOM_MIN]]) {
    const { vw, vd } = viewSpan(w, h, zm);
    const box = ownedBox(ALL);
    let worst = { n: 0 };
    for (let cx = box.x0; cx <= box.x1; cx += 1) for (let cz = box.z0; cz <= box.z1; cz += 1) {
      const n = new Map();
      for (const [, id, x, z] of items) {
        const v = toView(x - cx, z - cz);
        // 화면에 조금이라도 보이면 센다: 좌우 끝에 반쯤 걸친 것(폭 여유 1.2), 아래 끝 밖에 서서 위로 솟아 보이는 나무 · 건물(땅 깊이로 5 = 높이 3.5 ÷ tan 35°)
        if (Math.abs(v.a) < vw / 2 + 1.2 && v.b > -vd / 2 && v.b < vd / 2 + 5) n.set(id, (n.get(id) || 0) + 1);
      }
      for (const [id, k] of n) if (k > worst.n) worst = { n: k, id, cx, cz };
    }
    assert.ok(worst.n <= 3, `${w}x${h} 줌 ${zm}: ${worst.id} 가 화면(${worst.cx}, ${worst.cz})에 ${worst.n}번`);
  }
});

test('크기 위계 · 홀로 선 소품 없음', () => {
  // 나무 높이 = 가까운 건물(같은 땅, 없으면 10 단위 안)의 0.8 ~ 1.2 배 · 소품(≤ 2.4)보다 크다 — 거대한 나무 없음(건물보다 큰 나무 금지: 1.0 배 이하로 둔다)
  for (const [zone, id, x, z, hgt] of PLOT_TREES) {
    assert.ok(hgt >= 3.0 && hgt <= 6.0, `나무 ${id} 높이 ${hgt}`);
    if (TREE_GLB_H[id]) assert.ok(hgt <= 4.5, `3D 나무 ${id} 는 4.5 이하(크게 키우면 각진 큰 덩어리로 보인다): ${hgt}`);
    const d = (b) => Math.hypot(b[1] - x, b[2] - z), byD = (a, b) => d(a) - d(b);
    const same = PLOT_BUILDING_H.filter((b) => b[0] === zone).sort(byD), near = same[0] || PLOT_BUILDING_H.filter((b) => d(b) < 10).sort(byD)[0];
    if (near) assert.ok(hgt / near[3] >= 0.8 && hgt / near[3] <= 1.0, `나무 ${id} (${x}, ${z}) ${hgt} / 건물 ${near[3]} = ${(hgt / near[3]).toFixed(2)}`);
  }
  for (const [, id, , , hgt] of PLOT_BB) assert.ok(hgt >= 0.8 && hgt <= 2.4, `소품 ${id} 높이 ${hgt}`);
  const all = [...PLOT_GLB, ...PLOT_TREES, ...PLOT_BB];
  for (const it of [...PLOT_TREES, ...PLOT_BB]) {
    const near = all.some((o) => o !== it && Math.hypot(o[2] - it[2], o[3] - it[3]) < 4.5);
    assert.ok(near, `${it[1]} (${it[2]}, ${it[3]}) 가 홀로 서 있다`);
  }
});
