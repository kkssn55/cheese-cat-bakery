// 경로 진행량과 문 출입 시각은 원래 길을 따른다. 실제 접지점만 길가 물체와 다른 손님의 바깥으로 보정한다.
// 셀을 만들 때 장애물 반경과 가장 큰 수레의 반경을 포함한다. 지도 변경마다 한 번만 만든다.
import { screenDX, walkerFlip, PITCH, toView } from '../data/town.js';

const CELL = 3, CART = .55, PAW = .36, EPS = 1e-6;
// 몸 한 폭 안에서 상대에게 다가가는 중에는 한 발의 방향만으로 몸을 꺾지 않는다.
// 이 여유는 방향 판단에만 쓴다. 실제 충돌 반경과 보행 속도는 그대로다.
const TURN_ROOM = 2 * PAW;
const key = (i, j) => i * 1024 + j;
const radius = w => w.kind === 'cart' ? CART : PAW;

export function walkGrid(circles) {
  const grid = new Map();
  for (const circle of circles) {
    const [x, z, r] = circle, reach = r + CART + TURN_ROOM;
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
    const d2 = dx * dx + dz * dz;
    if (d2 < (reach + TURN_ROOM) ** 2 && dx * (w.x - w.prevX) + dz * (w.z - w.prevZ) < 0) w.turnBlocked = true;
    if (d2 >= reach * reach - EPS) continue;
    const d = Math.hypot(dx, dz);
    // 정면일 때는 진행축에 붙어 있다 반대편으로 튀지 않게 먼저 우측으로 선회한다.
    const co = Math.cos(w.dir), si = Math.sin(w.dir);
    const forward = dx * si + dz * co, right = dx * co - dz * si;
    const steer = forward < 0 && Math.abs(right) < .24 * reach && w.path
      ? (right < 0 ? -1 : 1) * Math.min(.08, .08 * reach) : 0;
    const ux = d < EPS ? co : dx + steer * co, uz = d < EPS ? -si : dz - steer * si;
    const scale = reach / Math.hypot(ux, uz);
    w.x = x + ux * scale; w.z = z + uz * scale;
    changed = true;
  }
  return changed;
}

// 땅의 발바닥 간격과 카메라가 보는 얼굴 간격을 구분한다. 특히 같은 대각선 위에
// 서면 원근 방향으로 눌리므로 그만큼 길을 내준다. 수레 폭도 함께 반영한다.
const front = Math.sin(PITCH);
const body = w => w.kind === 'cart' ? .91 : w.kind === 'cat' || w.kind === 'neighbor' ? .73 : w.kind === 'guest' ? .54 : .63;
function avoidPair(a, b) {
  let dx = a.x - b.x, dz = a.z - b.z;
  const d2 = dx * dx + dz * dz, size = body(a) + body(b);
  if (d2 * front * front >= (size + TURN_ROOM) ** 2) return false;
  const v = toView(dx, dz);
  const width = Math.hypot(v.a, v.b * front);
  // 투영한 몸의 간격이 줄 때만 미리 비킨다. 서로 멀어지는 모퉁이에서는 바로 돌아본다.
  if (width < size + TURN_ROOM) {
    const last = toView(a.prevX - b.prevX, a.prevZ - b.prevZ);
    if (v.a * (v.a - last.a) + v.b * (v.b - last.b) * front * front < 0) a.turnBlocked = b.turnBlocked = true;
  }
  if (width >= size - EPS) return false;
  // 두 타원이 맞닿는 최단 방향으로 나눠 밀어낸다. 매 반복마다 진행축에
  // 추가 변위를 넣으면 카메라 대각선에서 한 프레임 만에 크게 튈 수 있다.
  const a1 = v.a, b1 = v.b * front * front;
  let nx = (a1 + b1) * Math.SQRT1_2, nz = (b1 - a1) * Math.SQRT1_2;
  if (width < EPS) { nx = Math.SQRT1_2; nz = -nx; }
  const f = width < EPS ? size
    : (size - width) * width / (nx * nx + nz * nz);
  const shiftX = nx * f / 2, shiftZ = nz * f / 2;
  a.x += shiftX; a.z += shiftZ; b.x -= shiftX; b.z -= shiftZ;
  return true;
}

export function resolveWalkers(walkers, grid, dt) {
  // 이전 프레임의 비켜선 양만 서서히 없앤다. 서로 지나치는 동안 같은 쪽으로 비켜 걷는다.
  const keep = Math.exp(-5 * dt);
  for (const w of walkers) {
    // 경로 점프는 충돌을 피하기 전 목표끼리 비교한다. 큰 상자를 돌아간 거리 자체를
    // 순간이동으로 오인하면 이전 보정이 사라져 맞은편으로 튄다.
    w.arrived = !w.vis || !w.wasVisible || Math.hypot(w.x - w.aimX, w.z - w.aimZ) > 2;
    if (w.arrived) w.shiftX = w.shiftZ = 0;
    w.aimX = w.x; w.aimZ = w.z;
    // 큰 상자를 비켜선 거리가 멀수록 지수 감쇠만으로는 제자리로 잡아끄는 힘도 커진다.
    // 목표선으로 복귀하는 프레임당 보정량에 상한을 둬서 저프레임에서도 반대편으로 뛰지 않는다.
    const shift = Math.hypot(w.shiftX || 0, w.shiftZ || 0);
    // 옆에서 맞닿은 둘이 바로 길 한가운데로 당겨지면 다음 프레임에 다시 부딪친다.
    // 한 몸 폭 정도까지는 보행 속도에 맞춰 복귀하고, 멀어지면 거리만큼 빠르게 따라잡는다.
    const limit = w.crowded ? Math.min(.205, dt * (.4 * (w.speed || 1.6) + 2 * Math.max(0, shift - 1.5))) : .205;
    const decay = shift > EPS ? Math.max(keep, 1 - limit / shift) : keep;
    w.crowded = false;
    w.turnBlocked = false;
    w.x += (w.shiftX || 0) * decay; w.z += (w.shiftZ || 0) * decay;
  }
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i]; if (!w.vis) continue;
      for (let j = i + 1; j < walkers.length; j++) {
        const other = walkers[j];
        if (other.vis && avoidPair(w, other)) {
          changed = true;
          // 마주 지나가는 둘은 서로 지나친 직후 바로 제 길로 돌아간다.
          if (Math.cos(w.dir - other.dir) > -.8) w.crowded = other.crowded = true;
        }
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
  // 한 걸음의 이동량으로 몸 방향을 정한다. 보정한 발자취를 써서 큰 상자를 돌아갈 때도 보는 쪽을 맞춘다.
  if (!w.vis || !w.motion || w.arrived) {
    w.motion = [];
    w.vx = w.vz = w.travelTime = 0;
    w.right = undefined;
    w.walkYaw = w.dir;
    w.trail = [];
    w.lastStepYaw = null;
    w.stride = w.bob || 0; w.pace = 0;
  }
  w.travelTime += dt;
  const steps = w.motion;
  // 목표를 향하는 쪽이 잠깐 어긋나더라도 실제 걸음이 계속되면 그 방향을 따른다.
  // 평소 한 발(120ms), 저프레임에서는 최대 300ms의 움직임을 보고
  // 거친 프레임에서 더 큰 충돌 보정량이 속도에 모두 더해지는 것을 피한다.
  const spanSec = Math.max(.12, Math.min(.30, 6 * dt));
  const next = steps.length > 1 && w.travelTime - steps[1].t >= spanSec ? steps.shift() : {};
  while (steps.length > 1 && w.travelTime - steps[1].t >= spanSec) steps.shift();
  const prev = steps[0];
  if (prev && dt > 0) {
    const span = w.travelTime - prev.t;
    w.vx = (w.x - prev.x) / span;
    w.vz = (w.z - prev.z) / span;
  }
  if (dt > 0 || !prev) {
    next.x = w.x; next.z = w.z; next.t = w.travelTime;
    steps.push(next);
  }
  // 큰 우회나 재등장에는 발걸음을 건너뛰지 않는다. 관절은 시계 대신 실제 이동 거리로 진행한다.
  const moved = Math.hypot(w.x - w.prevX, w.z - w.prevZ);
  const speed = Math.hypot(w.vx, w.vz);
  if (prev && moved < 1) w.stride += 5.7 * Math.min(moved, 3 * dt);
  w.pace += (Math.min(1, speed / 1.1) - w.pace) * (1 - Math.exp(-dt * 14));
  // 3D 몸은 좌우 반전과 달리 옆걸음도 포함한다. 최근 발자취로 진행 축을 잰다.
  // 60 Hz 약 150ms, 느린 기기에서도 반 초 이내. 선회 중 생기는 1~2프레임의 떨림을 걸러낸다.
  const trail = w.trail;
  const foot = trail.length >= 9 ? trail.shift() : {};
  const anchor = foot.x == null ? trail[0] : foot;
  const dx = anchor ? w.x - anchor.x : 0, dz = anchor ? w.z - anchor.z : 0;
  foot.x = w.x; foot.z = w.z; trail.push(foot);
  // 12-17 QA: 발자취 9개의 현(약 150ms, 저프레임이면 더 길다)만 보면 모퉁이 · 되돌아서기 직후 몸이 옛 방향에 남아
  // 걸어가는 쪽과 45° 넘게 어긋났다(60fps 모퉁이 4프레임 · U턴 5프레임 뒷걸음). 평소에는 그대로 현을 따르되(작은 비켜서기 · 흔들림은 걸러진다),
  // 걷는 중 이번 걸음이 길 방향(tdir)과 맞는데 현이 그 걸음과 43° 넘게 벌어지면 걸음과 43° 안으로 바로 돌린다.
  // 충돌 보정 중 한 발만 잠깐 길을 향해도 몸 전체가 돌아가는 것을 막는다.
  // 발자취가 발 너비의 1/4에 못 미칠 때만 앞선 걸음이나 단기 속도로 방향을 확인한다.
  const sx = w.x - w.prevX, sz = w.z - w.prevZ, stepYaw = sx * sx + sz * sz > STEP_MIN2 ? Math.atan2(sx, sz) : null;
  const near = (a, b, lim) => a != null && b != null && Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) <= lim;
  const displaced = (w.shiftX || 0) ** 2 + (w.shiftZ || 0) ** 2 > STEP_MIN2;
  // 첫 접촉의 보정량은 0.004보다 작을 수 있다. 옆을 지나갈 때까지는 실제 발자취를 따른다.
  const sure = displaced || w.turnBlocked
    ? dx * dx + dz * dz < (PAW / 4) ** 2 && moved > .01 &&
      (near(stepYaw, w.lastStepYaw, PATH_AGREE) || speed > EPS && near(stepYaw, Math.atan2(w.vx, w.vz), PATH_AGREE))
    : w.state !== 'rest' && near(stepYaw, w.tdir, PATH_AGREE);
  w.lastStepYaw = stepYaw;
  const chord = dx * dx + dz * dz > .0016 ? Math.atan2(dx, dz) : null;
  const base = chord ?? w.walkYaw, lag = Math.atan2(Math.sin(base - stepYaw), Math.cos(base - stepYaw));
  if (sure && Math.abs(lag) > LAG_MAX) w.walkYaw = stepYaw + Math.sign(lag) * LAG_MAX; // 현 쪽에 가장 가깝게, 걸음과 43° 안으로만
  else if (chord != null) w.walkYaw = chord;
  else if (w.state === 'rest') w.walkYaw += Math.atan2(Math.sin(w.dir - w.walkYaw), Math.cos(w.dir - w.walkYaw)) * (1 - Math.exp(-dt * 4));
  // 마지막 두세 프레임은 다른 고양이와 비키는 작은 반동이 크다.
  // 한 번 디딘 발부터 다음 발까지의 가로 거리로 판단하고 그보다 작은 움직임에는 기존 방향을 지킨다.
  const planted = trail.length === 9 ? trail[5] : foot;
  const side = screenDX(dx + planted.x - w.x, dz + planted.z - w.z);
  const fallback = screenDX(Math.sin(w.dir), Math.cos(w.dir)) > 0;
  w.right = walkerFlip(side, 1, w.right ?? fallback, TURN_MIN).right;
}
const TURN_MIN = .07;
/** 평소 길과의 일치 또는 비켜서기 중 걸음 사이의 일치 45°. 몸이 그보다 늦으면 43° 안으로 당긴다. */
const STEP_MIN2 = .004 ** 2, PATH_AGREE = Math.PI / 4, LAG_MAX = 43 * Math.PI / 180;
