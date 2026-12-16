// 경로 진행량과 문 출입 시각은 원래 길을 따른다. 실제 접지점만 길가 물체와 다른 손님의 바깥으로 보정한다.
// 셀을 만들 때 장애물 반경과 가장 큰 수레의 반경을 포함한다. 지도 변경마다 한 번만 만든다.
import { screenDX, walkerFlip } from '../data/town.js';

const CELL = 3, CART = .55, PAW = .36, EPS = 1e-6;
const key = (i, j) => i * 1024 + j;
const radius = w => w.kind === 'cart' ? CART : PAW;

export function walkGrid(circles) {
  const grid = new Map();
  for (const circle of circles) {
    const [x, z, r] = circle, reach = r + CART;
    for (let i = Math.floor((x - reach) / CELL); i <= (x + reach) / CELL; i++)
      for (let j = Math.floor((z - reach) / CELL); j <= (z + reach) / CELL; j++) {
        const k = key(i, j);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(circle);
      }
  }
  return grid;
}

function avoidScenery(w, grid) {
  const nearby = grid.get(key(Math.floor(w.x / CELL), Math.floor(w.z / CELL)));
  if (!nearby) return false;
  let changed = false;
  for (const [x, z, r] of nearby) {
    const dx = w.x - x, dz = w.z - z, reach = radius(w) + r;
    if (dx * dx + dz * dz >= reach * reach - EPS) continue;
    const d = Math.hypot(dx, dz);
    // 정면일 때는 진행축에 붙어 있다 반대편으로 튀지 않게 먼저 우측으로 선회한다.
    const co = Math.cos(w.dir), si = Math.sin(w.dir);
    const forward = dx * si + dz * co, right = dx * co - dz * si;
    const steer = forward < 0 && Math.abs(right) < .24 * reach && w.path
      ? (right < 0 ? -1 : 1) * .08 * reach : 0;
    const ux = d < EPS ? co : dx + steer * co, uz = d < EPS ? -si : dz - steer * si;
    const scale = reach / Math.hypot(ux, uz);
    w.x = x + ux * scale; w.z = z + uz * scale;
    changed = true;
  }
  return changed;
}

function avoidPair(a, b) {
  let dx = a.x - b.x, dz = a.z - b.z;
  const reach = radius(a) + radius(b);
  if (dx * dx + dz * dz >= reach * reach - EPS) return false;
  const d = Math.hypot(dx, dz);
  if (d < EPS) { dx = Math.cos(a.dir); dz = -Math.sin(a.dir); }
  else { dx /= d; dz /= d; }
  // 같은 중심선에서 정면으로 만나는 경우에만 우측 성분을 준다. 양쪽이 서로를 계속 밀어내는 것을 막는다.
  const facing = Math.cos(a.dir - b.dir) < -.75 && a.path && b.path;
  if (facing && Math.abs(dx * Math.cos(a.dir) - dz * Math.sin(a.dir)) < .12) {
    dx += Math.cos(a.dir) * .16; dz -= Math.sin(a.dir) * .16;
    const length = Math.hypot(dx, dz); dx /= length; dz /= length;
  }
  const shiftX = (reach * dx - (a.x - b.x)) / 2;
  const shiftZ = (reach * dz - (a.z - b.z)) / 2;
  a.x += shiftX; a.z += shiftZ; b.x -= shiftX; b.z -= shiftZ;
  return true;
}

export function resolveWalkers(walkers, grid, dt) {
  // 이전 프레임의 비켜선 양만 서서히 없앤다. 서로 지나치는 동안 같은 쪽으로 비켜 걷는다.
  const keep = Math.exp(-5 * dt);
  for (const w of walkers) {
    if (!w.vis || !w.wasVisible || Math.hypot(w.x - w.prevX, w.z - w.prevZ) > 2) w.shiftX = w.shiftZ = 0;
    w.aimX = w.x; w.aimZ = w.z;
    w.x += (w.shiftX || 0) * keep; w.z += (w.shiftZ || 0) * keep;
  }
  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i]; if (!w.vis) continue;
      for (let j = i + 1; j < walkers.length; j++) {
        const other = walkers[j];
        if (other.vis && avoidPair(w, other)) changed = true;
      }
    }
    for (const w of walkers) if (w.vis && avoidScenery(w, grid)) changed = true;
    if (!changed) break;
  }
  for (const w of walkers) {
    w.shiftX = w.x - w.aimX; w.shiftZ = w.z - w.aimZ;
    w.wasVisible = w.vis;
  }
}

export function faceMotion(w, dt) {
  // 한 걸음의 이동량으로 몸 방향을 정한다. 다른 손님과 비켜설 때의
  // 옆걸음은 절반 반영해 부딪힌 직후 잠깐 뒤를 보는 것을 막는다.
  if (!w.vis || !w.motion || Math.hypot(w.x - w.prevX, w.z - w.prevZ) > 1) {
    w.motion = [];
    w.vx = w.vz = w.turnT = w.travelTime = 0;
    w.right = undefined;
  }
  w.travelTime += dt;
  const steps = w.motion;
  // 목표를 향하는 쪽이 잠깐 어긋나더라도 실제 걸음이 계속되면 그 방향을 따른다.
  // 평소 한 발(120ms), 저프레임에서는 최대 300ms의 움직임을 보고
  // 거친 프레임에서 더 큰 충돌 보정량이 속도에 모두 더해지는 것을 피한다.
  const spanSec = Math.max(.12, Math.min(.30, 6 * dt));
  const avoid = Math.min(.5, Math.max(0, (dt - .025) * 20));
  const next = steps.length > 1 && w.travelTime - steps[1].t >= spanSec ? steps.shift() : {};
  while (steps.length > 1 && w.travelTime - steps[1].t >= spanSec) steps.shift();
  const prev = steps[0];
  if (prev && dt > 0) {
    const span = w.travelTime - prev.t;
    w.vx = (w.x - prev.x - (w.shiftX - prev.sx) * avoid) / span;
    w.vz = (w.z - prev.z - (w.shiftZ - prev.sz) * avoid) / span;
  }
  if (dt > 0 || !prev) {
    next.x = w.x; next.z = w.z; next.sx = w.shiftX; next.sz = w.shiftZ; next.t = w.travelTime;
    steps.push(next);
  }
  const want = walkerFlip(screenDX(w.vx, w.vz), 1, w.right ?? screenDX(Math.sin(w.dir), Math.cos(w.dir)) > 0, TURN_MIN).right;
  if (w.right == null) w.right = want;
  else if (want === w.right) w.turnT = 0;
  else if ((w.turnT += dt) >= TURN_HOLD) { w.right = want; w.turnT = 0; }
}
const TURN_MIN = .16, TURN_HOLD = .05;
