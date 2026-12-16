// 보행 방향(12-17 QA 게이트): 방향이 꺾인 직후에도 3D 몸(walkYaw)이 진행 방향과 45° 넘게 어긋나지 않아야 한다.
// 예전에는 발자취 9개의 현만 보아 모퉁이 4프레임 · U턴 5프레임 · 지그재그 16프레임 동안 옛 방향(최대 180° 뒷걸음)에 남았다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faceMotion } from '../www/js/game/town_paths.js';

const ang = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI;

/** points 를 일정 속도로 걷는다. bump(i, w) 로 i 번째 프레임에 위치를 비틀 수 있다(비켜서기 반동 흉내) */
function walk(points, fps, { speed = 1.1, bump } = {}) {
  const dt = 1 / fps, w = { vis: true, x: points[0][0], z: points[0][1], bob: 0, state: 'walk' };
  w.dir = w.tdir = Math.atan2(points[1][0] - points[0][0], points[1][1] - points[0][1]);
  const out = []; let seg = 0, s = 0;
  for (let i = 0; i < fps * 60 && seg < points.length - 1; i++) {
    w.prevX = w.x; w.prevZ = w.z;
    let d = speed * dt;
    while (seg < points.length - 1) {
      const a = points[seg], b = points[seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (s + d >= L) { d -= L - s; s = 0; seg++; continue; }
      s += d;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      w.x = a[0] + ux * s; w.z = a[1] + uz * s; w.dir = w.tdir = Math.atan2(ux, uz);
      break;
    }
    bump?.(i, w);
    faceMotion(w, dt);
    out.push({ x: w.x, z: w.z, yaw: w.walkYaw, tdir: w.tdir });
  }
  return out;
}

/** QA 원장 판정: 앞뒤 걸음이 45° 이내로 같은 쪽인 프레임에서 들어온 걸음 방향과 몸 방향 차 */
function offFrames(out) {
  let n = 0, bad = 0, max = 0;
  for (let i = 1; i < out.length - 1; i++) {
    const a = out[i - 1], m = out[i], c = out[i + 1];
    const h1 = Math.atan2(m.x - a.x, m.z - a.z), h2 = Math.atan2(c.x - m.x, c.z - m.z);
    if (ang(h1 - h2) > 45) continue;
    n++; const off = ang(m.yaw - h1); if (off > 45) bad++; max = Math.max(max, off);
  }
  return { n, bad, max };
}

const PATHS = {
  corner: [[0, 0], [0, 4], [4, 4]],
  uturn: [[0, 0], [0, 4], [0.05, 0]],
  zigzag: [[0, 0], [1, 1], [0, 2], [1, 3], [0, 4], [1, 5]],
};

for (const fps of [60, 30, 15]) {
  for (const [name, pts] of Object.entries(PATHS)) {
    test(`${name} ${fps}fps: 꺾인 직후에도 몸이 진행 방향과 45° 안`, () => {
      const r = offFrames(walk(pts, fps));
      assert.ok(r.n > 50, `판정 프레임이 너무 적다 (${r.n})`);
      assert.equal(r.bad, 0, `45° 초과 ${r.bad}/${r.n} · 최대 ${r.max.toFixed(1)}°`);
    });
  }
}

test('한 프레임 옆 · 뒤 반동(비켜서기)에는 몸이 돌아서지 않는다', () => {
  // 곧은 길 중간 프레임마다 가끔 0.03 만큼 뒤 · 옆으로 밀린다
  const out = walk([[0, 0], [0, 8]], 60, { bump: (i, w) => { if (i % 40 === 20) { w.z -= 0.05; w.x += 0.03; } } });
  const worst = Math.max(...out.slice(10).map((o) => ang(o.yaw - o.tdir)));
  assert.ok(worst < 45, `반동 때 몸이 ${worst.toFixed(1)}° 돌았다`);
});

test('쉬는 자리로 미끄러져 갈 때는 가는 쪽, 멈추면 쉬는 방향을 본다', () => {
  const w = { vis: true, x: 0, z: 0, bob: 0, state: 'walk', dir: 0, tdir: 0 };
  const dt = 1 / 60;
  for (let i = 0; i < 30; i++) { w.prevX = w.x; w.prevZ = w.z; w.z += 1.1 * dt; faceMotion(w, dt); }
  // rest(): 흩어진 자리(오른쪽 1.2)로 지수 보간해 옮겨 가고, 쉬는 방향은 왼쪽 앞(-0.6)
  w.state = 'rest'; w.tdir = -0.6;
  let ox = 0, slideOff = 0;
  for (let i = 0; i < 240; i++) {
    w.prevX = w.x; w.prevZ = w.z;
    const k = 1 - Math.exp(-dt * 6), nx = ox + (1.2 - ox) * k; w.x += nx - ox; ox = nx;
    w.dir += Math.atan2(Math.sin(w.tdir - w.dir), Math.cos(w.tdir - w.dir)) * (1 - Math.exp(-dt * 10));
    faceMotion(w, dt);
    if (i > 2 && (w.x - w.prevX) > 0.01) slideOff = Math.max(slideOff, ang(w.walkYaw - Math.PI / 2));
  }
  assert.ok(slideOff < 45, `미끄러지는 동안 몸이 가는 쪽과 ${slideOff.toFixed(1)}° 어긋났다`);
  assert.ok(ang(w.walkYaw - w.dir) < 10, `멈춘 뒤 쉬는 방향과 ${ang(w.walkYaw - w.dir).toFixed(1)}° 어긋났다`);
});
