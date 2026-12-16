import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walkGrid, resolveWalkers, faceMotion } from '../www/js/game/town_paths.js';
import { blockers } from '../www/js/data/town_deco.js';
import { NODES, ROADS, toView, PITCH } from '../www/js/data/town.js';

const guest = (x, z, dir = 0) => ({ x, z, dir, vis: true, kind: 'guest', path: [] });
const dist = (w, x, z) => Math.hypot(w.x - x, w.z - z);
function go(w, x, z) { w.prevX = w.x; w.prevZ = w.z; w.x = x; w.z = z; }

test('출입구 아치는 열고, 양옆 장식은 막는다. 실제 모든 길 가운데를 통과한다', () => {
  const state = { shopLv: 1 };
  assert.ok(blockers(state).some(([x, z]) => x === -9.5 && z === -3.75));
  const grid = walkGrid(blockers(state, -1, true));
  for (const [a,b] of ROADS) {
    const [ax,az] = NODES[a], [bx,bz] = NODES[b];
    for (let part = 0; part <= 10; part++) {
      const x = ax + (bx-ax)*part/10, z = az + (bz-az)*part/10;
      const w = guest(x,z);
      resolveWalkers([w], grid, 1/30);
      assert.ok(dist(w, x, z) < 1e-5, a+' → '+b);
    }
  }
});

test('서로 겹친 손님, 재료 수레, 건물 안 손님을 구별한다', () => {
  const a = guest(0, 0), b = guest(0,0), inside = { ...guest(0,0), vis: false };
  b.kind = 'cart';
  const grid = walkGrid([]);
  resolveWalkers([a,b,inside], grid, 0);
  assert.ok(dist(a,b.x,b.z) >= .909);
  assert.equal(dist(inside,0,0),0);
  const x = a.x;
  for (let i = 0; i < 60; i++) {
    go(a,0,0); go(b,0,0);
    resolveWalkers([a,b], grid, 1/30);
    assert.ok(Math.abs(a.x-x) < .001);
  }
});

test('꾸미기 후 추가된 장애물 정면에서 통과 · 관통 · 순간이동 없이 우회', () => {
  const grid = walkGrid([[3, -3, .62]]), a = guest(3, -5);
  let maxStep = 0;
  for (let i = 1; i <= 120; i++) {
    go(a,3,-5+i/30);
    resolveWalkers([a], grid, 1/60);
    maxStep = Math.max(maxStep,dist(a,a.prevX,a.prevZ));
    assert.ok(dist(a,3,-3) >= .979);
  }
  assert.ok(maxStep < .18, '한 프레임 변위 '+maxStep);
  assert.ok(dist(a,3,-1) < .07);
});

test('반대편에서 오는 손님과 비켜 지나가고, 다시 나타날 때 이전 위치로 끌려가지 않는다', () => {
  const a = guest(-1.5,.03,Math.PI/2), b = guest(1.5,-.03,-Math.PI/2), grid = walkGrid([]);
  for (let i = 0; i <= 90; i++) {
    go(a,-1.5+i/30,.03); go(b,1.5-i/30,-.03); resolveWalkers([a,b],grid,1/60);
    assert.ok(dist(a,b.x,b.z) >= .719);
    assert.ok(dist(a,a.prevX,a.prevZ) < .16);
  }
  assert.ok(a.x > 1.45 && b.x < -1.45);
  go(a,20,0); resolveWalkers([a,b],grid,1/60);
  assert.equal(a.x,20); assert.equal(a.z,0);
});

test('나란히 부딪친 뒤 복귀하는 첫 걸음은 옆으로 튀지 않고 다음 걸음부터 제 길로 모인다', () => {
  const grid = walkGrid([]);
  for (const hz of [20, 30, 60]) {
    const a = { ...guest(0, 0), speed: 1.8 }, b = { ...guest(.02, 0), speed: 1.8 };
    resolveWalkers([a, b], grid, 0);
    const before = Math.hypot(a.x, a.z);
    assert.ok(before > .4, '처음에 서로 비켜섬');
    b.vis = false;
    const step = a.speed / hz;
    go(a, 0, step);
    resolveWalkers([a, b], grid, 1 / hz);
    const first = dist(a, 0, step);
    assert.ok(first < before && before - first <= step / 2, hz + 'fps 첫 걸음이 복귀량보다 커야 함');
    for (let i = 2; i <= hz; i++) {
      go(a, 0, i * step);
      resolveWalkers([a, b], grid, 1 / hz);
    }
    assert.ok(dist(a, 0, a.speed) < .01, '옆으로 밀린 채 남지 않는다');
  }
});

test('서로 비킬 때만 잠깐 뒤로 밀려도 역주행하지 않는다. 진짜 모퉁이는 돌아본다', () => {
  for (const hz of [20,24,30,45,60]) {
    const a = guest(0,0);
    let x = 0;
    const run = (dx, shift = 0) => {
      x += dx / hz;
      go(a, x + shift, 0);
      a.shiftX = shift; a.shiftZ = 0;
      faceMotion(a, 1/hz);
    };
    for (let i=0; i<hz; i++) run(1.4);
    assert.ok(a.right);
    for (let i=1; i<=hz; i++) {
      const move = i / hz;
      run(1.4, move <= .20 ? -Math.sin(move * Math.PI * 5) * .18 : 0);
      assert.ok(a.right, hz + 'fps · 마주 보고 비켜가기 ' + move);
    }
    for (let i=0; i<hz*.35; i++) run(-1.4);
    assert.equal(a.right, false);
  }
});

test('산책 선물을 한 바퀴 돌아갈 때 1.8m 상자와 발이 겹치거나 건너뛰지 않는다', () => {
  const grid = walkGrid([[0, 0, 1.8]]);
  for (const fps of [20, 24, 30, 45, 60]) {
    const a = { ...guest(0, -4), kind: 'delivery' };
    let leap = 0;
    for (let i = 0; i <= fps * 5; i++) {
      go(a, 0, -4 + 1.6*i/fps);
      resolveWalkers([a], grid, 1/fps);
      faceMotion(a, 1/fps);
      assert.ok(dist(a, 0, 0) >= 2.159);
      assert.equal(a.arrived, i === 0);
      leap = Math.max(leap, dist(a, a.prevX, a.prevZ));
      assert.ok(Number.isFinite(a.walkYaw) && Number.isFinite(a.stride));
    }
    assert.ok(leap < .27, fps + 'fps · 최대 한 걸음 ' + leap);
    assert.ok(dist(a, 0, 4) < .05);
  }
});

test('카메라 대각선에서도 손님과 산책 고양이의 몸을 비켜 준다', () => {
  const grid = walkGrid([]);
  const a = { ...guest(.5, .5), kind: 'stroll' }, b = guest(-.5, -.5);
  resolveWalkers([a, b], grid, 1/60);
  const { a: u, b: v } = toView(a.x - b.x, a.z - b.z);
  assert.ok(Math.hypot(u, v * Math.sin(PITCH)) >= .63 + .54 - .001);
  assert.ok(Math.abs(a.x + b.x) < 1e-5 && Math.abs(a.z + b.z) < 1e-5);
});
