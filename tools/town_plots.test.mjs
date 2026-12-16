// 마을 섬 설계 검사(data/town_plots.js) — 사용자 합격 기준(12-15)을 숫자로 지킨다.
// - 모든 GLB · 나무 · 2D 소품은 섬 안, 자기 땅 조각 안, 큰길 · 남쪽 길 밖
// - 같은 그림은 한 화면(줌 1, 가로 폰 화면)에 3번까지 — 카메라를 섬 위로 훑으며 센다
// - 크기 위계: 나무 높이 = 같은 땅 가장 가까운 건물의 0.8 ~ 1.2배(사용자 합격 기준 — 예전 고정값 3.0 ~ 3.6 은 빵집 건물 옆 나무를 건물의 0.6배로 만들었다), 2D 소품 0.8 ~ 2.4
// - 소품 단독 배치 금지: 모든 나무 · 2D 소품은 4 단위 안에 다른 것(나무 · 건물 · 소품)이 있다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATEAU, PLOTS, LAYOUT, PLOT_GLB, PLOT_TREES, PLOT_BB, plotGLBState, plotBBState, ownedBox } from '../www/js/data/town_plots.js';
import { NODES, ROADS, MAIN_NODES, onMainRoad, toView, viewSpan, ZOOM_MIN, ZOOM_MAX, ZONES, zoneFraming, clampPan, project } from '../www/js/data/town.js';
import { segDist } from '../www/js/data/town_plots.js';
import { LAND_ORDER, LAND_START } from '../www/js/data/town_land.js';

const ALL = [...LAND_START, ...LAND_ORDER];
const inRect = (x, z, r, m = 0) => x >= r[0] + m && x <= r[2] - m && z >= r[1] + m && z <= r[3] - m;
// 그린 큰길(곡선, data/town.js onMainRoad) · 손님 걷는 큰길 줄(큰길 노드끼리 잇는 선 — #104 검사에서 가져옴)
const onRoad = (x, z, m) => onMainRoad(x, z, m);
const WALK = ROADS.filter(([a, b]) => MAIN_NODES.has(a) && MAIN_NODES.has(b)).map(([a, b]) => [...NODES[a], ...NODES[b]]);
const onWalk = (x, z, m) => WALK.some(([ax, az, bx, bz]) => segDist(x, z, ax, az, bx, bz) < m);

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

test('같은 그림은 한 화면(줌 1 · 가장 멀리 ZOOM_MIN)에 3번까지 — 화면 끝에 걸친 것도 센다', () => {
  const items = [...plotGLBState(ALL, { shopLv: 5, plazaStage: 0 }), ...PLOT_TREES, ...plotBBState(ALL)];
  for (const [w, h, zm] of [[2340, 1080, 1], [1280, 720, 1], [2048, 1536, 1], [2340, 1080, ZOOM_MIN], [1280, 720, ZOOM_MIN], [2048, 1536, ZOOM_MIN]]) {
    const { vw, vd } = viewSpan(w, h, zm);
    const box = ownedBox(ALL);
    let worst = { n: 0 };
    for (let cx = box.x0; cx <= box.x1; cx += 1) for (let cz = box.z0; cz <= box.z1; cz += 1) {
      const n = new Map();
      for (const [, id, x, z] of items) {
        const v = toView(x - cx, z - cz);
        // 좌우 끝에 반쯤 걸친 것(폭 여유 1.2), 아래 끝 밖에 서서 위로 솟아 보이는 나무 · 건물(+5)도 센다(#104 검사 기준)
        if (Math.abs(v.a) < vw / 2 + 1.2 && v.b > -vd / 2 && v.b < vd / 2 + 5) n.set(id, (n.get(id) || 0) + 1);
      }
      for (const [id, k] of n) if (k > worst.n) worst = { n: k, id, cx, cz };
    }
    assert.ok(worst.n <= 3, `${w}x${h} 줌 ${zm}: ${worst.id} 가 화면(${worst.cx}, ${worst.cz})에 ${worst.n}번`);
  }
});

test('크기 위계 · 홀로 선 소품 없음', () => {
  const bld = LAYOUT.filter((i) => i.kind === 'building' && !i.alt), med = bld.map((b) => b.h).sort((a, b) => a - b)[bld.length >> 1];
  for (const t of LAYOUT.filter((i) => i.kind === 'tree')) {
    const nb = bld.filter((b) => b.zone === t.zone).sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0];
    const k = t.h / (nb ? nb.h : med);
    assert.ok(k >= 0.8 - 1e-6 && k <= 1.2 + 1e-6, `나무 ${t.zone}/${t.id} 높이 ${t.h} = ${nb ? nb.id : '건물 중앙값'} 의 ${k.toFixed(2)}배`);
  }
  for (const [, id, , , hgt] of PLOT_BB) assert.ok(hgt >= 0.8 && hgt <= 2.4, `소품 ${id} 높이 ${hgt}`);
  const all = [...PLOT_GLB, ...PLOT_TREES, ...PLOT_BB];
  for (const it of [...PLOT_TREES, ...PLOT_BB]) {
    const near = all.some((o) => o !== it && Math.hypot(o[2] - it[2], o[3] - it[3]) < 4.5);
    assert.ok(near, `${it[1]} (${it[2]}, ${it[3]}) 가 홀로 서 있다`);
  }
});

test('정류장과 구역 카드가 초점을 가리지 않는다 · 가로 안전선과 확대/축소 양끝', () => {
  const screens = [
    [1280, 720, 0, 0, 0], [1561, 720, 108, 108, 39], [1280, 960, 0, 0, 25],
    [1599, 720, 84, 0, 42], [1280, 720, 0, 82, 35],
  ];
  for (const [w, h, sl, sr, sb] of screens) for (const zoom of [ZOOM_MIN, 1, 1.35, 1.9, ZOOM_MAX]) {
    const width = Math.round(Math.min(515, (w - sl - sr) * .43));
    for (const owned of [LAND_START, ALL]) {
      const box = ownedBox(owned);
      for (const zone of ZONES.filter(z => owned.includes(z.id) || z.id === 'station')) {
        const { side, goal } = zoneFraming(zone.at, zoom, { w, h, sl, sr, sb }, width, box);
        const p = project(zone.at[0], 0, zone.at[1], goal, w, h);
        const min = sl + 18 + (side === 'left' ? width : 0), max = w - sr - 18 - (side === 'right' ? width : 0);
        const label = `${zone.id} ${w}×${h} zoom=${zoom} ${side} → ${p.x.toFixed(0)},${p.y.toFixed(0)}`;
        assert.ok(p.x > min + 12 && p.x < max - 12 && p.y > 55 && p.y < h - sb - 24, label);
        assert.ok(goal.zoom >= ZOOM_MIN && goal.zoom <= zoom, label);
        assert.deepEqual(clampPan(goal.cx, goal.cz, w, h, goal.zoom, box), { cx: goal.cx, cz: goal.cz }, label);
      }
    }
  }
});
