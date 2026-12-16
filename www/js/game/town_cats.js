// 검수 통과한 원본 GLB만 쓴다. 위치는 네 모델 공통으로 머리끝 +1, 발바닥 −1, 얼굴 +Z.
// 귀가 붙은 위치와 꼬리의 축이 서로 달라 모델별 관절 중심을 사용한다.
// 원본 메시와 LOD는 소품으로도 쓰인다. 본과 가중치는 걷는 복제본에만 붙인다.
import { skinLevels } from './town_lod.js';

const rigs = {
  hamlet_cat_white_kitten: {
    ear: [.49, .76, -.015], neck: -.21, hip: -.70, paw: [.36, -.38, -.04],
    tail: [[.10, -.68, -.32], [.29, -.70, -.45], [.50, -.68, -.47]], side: true,
  },
  hamlet_cat_calico: {
    ear: [.43, .78, .22], neck: -.015, hip: -.72, paw: [.51, -.12, .05],
    tail: [[0, -.555, -.39], [0, -.435, -.62], [.035, -.26, -.65]], up: true,
  },
  hamlet_cat_white: {
    ear: [.47, .76, .035], neck: -.27, hip: -.78, paw: [.47, -.38, .05],
    tail: [[0, -.64, -.38], [-.02, -.69, -.52]],
  },
  hamlet_cat_calico_round: {
    ear: [.49, .79, .04], neck: -.29, hip: -.78, paw: [.515, -.34, .04],
    tail: [[0, -.58, -.36], [0, -.57, -.51]],
  },
};
export const WALK_CATS = Object.keys(rigs);
const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function joints(T, r) {
  const bones = [], points = [];
  function joint(name, p, parent) {
    const b = new T.Bone();
    b.name = name;
    b.position.fromArray(p);
    if (parent) {
      b.position.sub(points[parent.userData.slot]);
      parent.add(b);
    }
    b.userData.slot = bones.length;
    bones.push(b); points.push(new T.Vector3().fromArray(p));
    return b;
  }
  const root = joint('pelvis', [0, r.hip, 0]);
  const head = joint('head', [0, r.neck, 0], root);
  const pair = (prefix, [x, y, z], par) => [-1, 1].map(s =>
    joint(prefix + (s < 0 ? '.R' : '.L'), [s * x, y, z], par));
  const ears = pair('ear', r.ear, head);
  const legs = pair('leg', [.18, r.hip, .025], root);
  const arms = pair('arm', r.paw, root);
  const tail = [];
  for (const p of r.tail) tail.push(joint('tail.' + tail.length, p, tail.at(-1) || root));
  return { bones, root, head, ears, arms, legs, tail };
}

// 가중치가 UV 경계 양쪽에서 같아야 귀·꼬리 솔기가 벌어지지 않는다.
// 골반-꼬리 또는 인접한 두 관절 사이는 부드럽게 크로스페이드한다.
function weights(T, pos, r, j) {
  const index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
  const { root, head, ears, arms, legs, tail } = j;
  const blend = (i, a, b, s) => {
    index[4 * i] = a.userData.slot; index[4 * i + 1] = b.userData.slot;
    weight[4 * i] = 1 - s; weight[4 * i + 1] = s;
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ax = Math.abs(x), side = x > 0 ? 1 : 0;
    const ear = smooth(r.ear[1] - .07, .95, y) * smooth(.22, .43, ax) *
      smooth(.37, .13, Math.abs(z - r.ear[2]));
    if (ear > 0) { blend(i, head, ears[side], ear); continue; }
    const back = -z;
    const stem = r.side
      ? smooth(.29, .45, back) * smooth(.015, .21, x) * smooth(-.39, -.54, y)
      : smooth(.395, .54, back) * smooth(.28, .14, ax) * (r.up ? smooth(-.01, -.13, y) : smooth(-.36, -.56, y));
    if (stem > 0) {
      const reach = r.side ? (x - .095) / .21 : r.up ? (y + .53) / .15 : (back - .385) / .15;
      const u = Math.max(0, Math.min(tail.length - 1, reach)) * stem;
      const a = Math.floor(u), b = Math.min(tail.length - 1, a + 1);
      index[4 * i] = root.userData.slot;
      index[4 * i + 1] = tail[a].userData.slot;
      index[4 * i + 2] = tail[b].userData.slot;
      weight[4 * i] = 1 - stem;
      weight[4 * i + 1] = stem * (1 - (u - a)); weight[4 * i + 2] = stem * (u - a);
      continue;
    }

    const headWeight = smooth(r.neck - .065, r.neck + .07, y);
    if (headWeight > 0) { blend(i, root, head, headWeight); continue; }
    const arm = smooth(r.paw[0] - .065, r.paw[0] + .065, ax) *
      smooth(r.paw[1] + .07, r.paw[1] - .13, y) * smooth(r.hip - .07, r.hip + .11, y);
    if (arm > 0) { blend(i, root, arms[side], arm); continue; }
    const leg = smooth(r.hip + .075, -.93, y) * smooth(0, .085, ax);
    blend(i, root, legs[side], leg);
  }
  return [new T.Uint16BufferAttribute(index, 4), new T.Float32BufferAttribute(weight, 4)];
}

// 한 종류에 한 번만 준비한다. 스킨·인덱스·텍스처는 공유해도 각 개체의 본은 공유하지 않는다.
export function walkSkin(T, source, id) {
  const profile = rigs[id];
  let original;
  source?.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) original = o; });
  if (!original || !profile) return null;
  const g = original.geometry;
  const p = g.attributes.position;
  if (!g.index || !p || !g.attributes.uv) return null;
  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  if (min.y > -.95 || max.y < .95 || min.y < -1.05 || max.y > 1.05) return null;
  const [si, sw] = weights(T, p, profile, joints(T, profile));
  const levels = skinLevels(g).map(level => {
    const geo = new T.BufferGeometry();
    for (const [key, attr] of Object.entries(g.attributes)) geo.setAttribute(key, attr);
    geo.setIndex(level.index);
    geo.setAttribute('skinIndex', si);
    geo.setAttribute('skinWeight', sw);
    return geo;
  });
  return {
    id, profile, levels, material: original.material,
    dispose() { for (const geo of levels) geo.dispose(); },
  };
}

export function walkRig(T, skin, height, phase) {
  const { profile, material, levels } = skin;
  const j = joints(T, profile);
  const mesh = new T.SkinnedMesh(levels[0], material);
  mesh.name = skin.id;
  // 경로 이동은 메시의 부모가 맡는다. 본을 모델 공간에 분리해 둬야 자세를 쉬는 프레임에
  // three가 전체 골격을 순회하거나 같은 본 텍스처를 GPU에 다시 올리지 않는다.
  class WalkSkeleton extends T.Skeleton {
    dirty = true;
    update() {
      if (!this.dirty) return;
      super.update();
      this.dirty = false;
    }
  }
  j.root.updateMatrixWorld(true);
  const skeleton = new WalkSkeleton(j.bones);
  mesh.bindMode = T.DetachedBindMode;
  mesh.bind(skeleton, new T.Matrix4());
  const grip = new T.Group();
  grip.matrixAutoUpdate = false;
  grip.matrix.copy(j.arms[1].matrixWorld);
  mesh.add(grip);
  mesh.scale.setScalar(height / 2);
  mesh.position.y = height / 2;
  // 컬링은 투영점으로 먼저 한다. SkinnedMesh의 매 관절 자세에 대해 수천 개의 정점을 다시 읽지 않는다.
  mesh.boundingSphere = new T.Sphere(new T.Vector3(), 1.65);
  return {
    j, skeleton, mesh, grip, skin, phase, height, level: -1, next: 0, updates: 0, skipped: 0, culled: 0,
    dispose() { skeleton.dispose(); },
  };
}

// 산책은 팔을 번갈아 흔들고 배달은 빵 든 앞발을 들고 균형을 잡는다.
// 2~3개 꼬리 관절에 뒤로 퍼지는 위상 차, 양쪽 귀에 서로 다른 쫑긋 주기.
export function poseWalk(rig, time, stride, pace, carrying, reduced = false) {
  const { j, phase, skin, level } = rig;
  const t = time + phase, sin = Math.sin;
  const move = reduced ? 0 : pace, wave = sin(stride) * move, alive = reduced ? 0 : 1;
  const step = Math.cos(stride) * move;
  const lift = Math.abs(step) * .052;
  const small = level > 1;
  j.root.rotation.y = .078 * wave;
  j.root.position.y = skin.profile.hip + lift * .14;
  j.legs[0].rotation.x = .49 * wave;
  j.legs[1].rotation.x = -.49 * wave;
  j.legs[0].position.y = Math.max(step, 0) * .069;
  j.legs[1].position.y = Math.max(-step, 0) * .069;
  j.arms[0].rotation.x = -.39 * wave;
  j.arms[1].rotation.x = carrying ? -.34 - .05 * wave : .39 * wave;
  j.head.rotation.set(.049 * step + .022 * sin(2.25 * t) * alive,
    -.049 * wave + .10 * sin(1.34 * t) * (alive - move), .045 * wave);
  j.head.position.y = skin.profile.neck - skin.profile.hip + .018 * sin(2.25 * t) * alive;
  for (let i = 0; i < j.tail.length; i++) {
    const drift = alive * sin(t * 2.6 - .56 * i) + .35 * move * sin(stride - i * .52);
    const b = j.tail[i], angle = (.16 + .048 * i) * drift;
    // 작은 판에서는 밑동과 끝만 갱신하고 보조 뼈를 중립으로 둔다.
    if (small && i > 0 && i < j.tail.length - 1) b.rotation.set(0, 0, 0);
    else if (skin.profile.side) b.rotation.set(0, angle * .56, .092 * alive + angle * .75);
    else if (skin.profile.up) b.rotation.set(angle * .35, angle, -angle * .85);
    else b.rotation.set(angle * .36, angle, 0);
  }
  for (let i = 0; i < 2; i++) {
    const dt = (t + i * 1.15) % (3.2 + i * .67);
    const twitch = small || dt > .36 ? 0 : Math.sin(dt * Math.PI / .36) ** 2 * alive;
    j.ears[i].rotation.set(-.24 * twitch, 0, (i ? -1 : 1) * (.29 * twitch + step * .035));
  }
  j.root.updateMatrixWorld(true);
  rig.grip.matrix.copy(j.arms[1].matrixWorld);
  rig.grip.matrixWorldNeedsUpdate = true;
  rig.skeleton.dirty = true;
}

// 직교 카메라. 화면 중심부터의 거리와 발~귀 투영 크기를 함께 본다.
// 위치·충돌·동선은 매 프레임 유지한다. 저사양에서도 먼 고양이의 본만 10Hz로 낮춘다.
export function updateWalk(rig, w, time, edge, pixels, reduced) {
  const level = edge > .80 || pixels < 32 ? 2 : edge > .48 || pixels < 78 ? 1 : 0;
  const { mesh, skin } = rig;
  const lod = Math.min(level, skin.levels.length - 1);
  mesh.geometry = skin.levels[lod];
  if (level !== rig.level || !!w.bread !== rig.carrying || reduced !== rig.reduced || (!reduced && time + 1e-6 >= rig.next)) {
    rig.level = level; rig.carrying = !!w.bread; rig.reduced = reduced;
    poseWalk(rig, time, w.stride ?? 0, w.pace ?? 0, rig.carrying, reduced);
    rig.updates++;
    rig.next = time + (level === 2 ? .1 : level === 1 ? 1 / 24 : 0);
  } else rig.skipped++;
  return mesh.geometry.index.count / 3;
}
