// 마을을 걷는 내 고양이 3D(12-17 결정 5): 2D 스티커 판(chef_cat_orange) 대신 내 고양이 털색(data/coats.js COAT_COLORS)으로 칠한 작은 네발 고양이.
// 교감 화면 코드 고양이(ui/cat3d.js)와 같은 아기 비율 · 손그림 외곽선(뒷면을 법선 쪽으로 부풀린 짙은 갈색). 재질은 마을과 같은 Lambert(같은 해 · 하늘빛).
// GLB 없이 코드로 만든다 — 내려받기 0, 삼각형 약 5천(외곽선 포함), draw call 은 메시 수(three 는 메시마다 하나 — 약 50).
// 모델 앞 = +Z(머리 쪽). 마을(ui/town.js)이 매 프레임 root 를 실제 이동 방향 atan2(vx, vz) 로 돌리고, animate(dt, speed) 로 걸음을 움직인다:
//   네 다리는 대각선 짝(앞왼 · 뒤오른 / 앞오른 · 뒤왼)이 번갈아 앞뒤로, 몸은 걸음마다 살짝 통통, 꼬리는 세워서 살랑. 멈추면 다리가 모이고 꼬리만 천천히.
import { COAT_COLORS } from '../data/coats.js';

const LINE = 0x5a3a2a;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * @param THREE three.js 모듈
 * @param coatId 털색 id(data/coats.js — cheese · milk · calico · choco · grey)
 * @returns {{ root, legs, tail, head, animate(dt: number, speed: number): void, dispose(): void, tris: number }}
 */
export function buildTownCat(THREE, coatId = 'cheese') {
  const C = COAT_COLORS[coatId] || COAT_COLORS.cheese;
  const mats = [], geos = [];
  const lam = (color, extra = {}) => { const m = new THREE.MeshLambertMaterial({ color, ...extra }); mats.push(m); return m; };
  const flat = (color, extra = {}) => { const m = new THREE.MeshBasicMaterial({ color, ...extra }); mats.push(m); return m; };
  // 외곽선 두께는 도형 자기 좌표 기준: 단위 구(배율로 키움)는 0.07 × 배율, 제 크기로 만든 도형(다리 캡슐 · 귀 원뿔)은 0.02 — 화면에서 둘이 비슷하게
  const outlines = new Map();
  const outline = (thick) => {
    if (!outlines.has(thick)) {
      const m = new THREE.MeshBasicMaterial({ color: LINE, side: THREE.BackSide });
      m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${thick.toFixed(3)};`); };
      m.customProgramCacheKey = () => `townCatOutline${thick}`;
      mats.push(m); outlines.set(thick, m);
    }
    return outlines.get(thick);
  };
  const geo = (g) => (geos.push(g), g);
  const sphere = geo(new THREE.SphereGeometry(1, 16, 10));
  const ball = geo(new THREE.SphereGeometry(1, 10, 6)); // 작은 것(발 · 눈 · 코)
  const fur = lam(C.fur), furDark = lam(C.furDark), cream = lam(C.cream), pink = lam(C.ear), eye = flat(C.eye), white = flat(0xffffff);

  const part = (parent, g, mat, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], line = true, lw = 0.07 } = {}) => {
    const m = new THREE.Mesh(g, mat);
    m.position.set(...p); m.scale.set(...(Array.isArray(s) ? s : [s, s, s])); m.rotation.set(...r);
    if (line) { const o = new THREE.Mesh(g, outline(lw)); o.raycast = () => {}; m.add(o); }
    parent.add(m);
    return m;
  };
  const group = (parent, p = [0, 0, 0], r = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(...p); g.rotation.set(...r); parent.add(g); return g; };

  const root = new THREE.Group(); root.name = 'townCat3d';
  const body = group(root); // 걸음마다 통통(위아래)
  // 몸통: 앞뒤로 긴 둥근 몸, 배는 크림
  part(body, sphere, fur, { p: [0, 0.52, -0.02], s: [0.34, 0.3, 0.48] });
  part(body, sphere, cream, { p: [0, 0.45, 0.16], s: [0.25, 0.22, 0.3], line: false });
  // 다리: 엉덩이 · 어깨에 매단 축(위)에서 앞뒤로 흔든다. 발끝은 크림
  const legGeo = geo(new THREE.CapsuleGeometry(0.085, 0.2, 3, 8));
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
    const pivot = group(body, [sx * 0.17, 0.4, sz * 0.27]);
    part(pivot, legGeo, fur, { p: [0, -0.18, 0], lw: 0.02 });
    part(pivot, ball, cream, { p: [0, -0.32, 0.03], s: [0.095, 0.06, 0.12], line: false });
    pivot.userData.phase = (sx * sz > 0 ? 0 : Math.PI); // 대각선 짝
    return pivot;
  });
  // 꼬리: 엉덩이에서 위로 세워 끝이 살짝 앞으로 말린다(6마디, 끝은 짙은 털)
  const tail = [];
  let prev = group(body, [0, 0.64, -0.42], [-0.42, 0, 0]);
  for (let i = 0; i < 6; i++) {
    const seg = i === 0 ? prev : group(prev, [0, 0.095, 0], [i < 4 ? 0.04 : 0.22, 0, 0]); // 위로 서다가 끝만 앞으로 말린다
    const rad = 0.072 - i * 0.003;
    part(seg, ball, i >= 4 ? furDark : fur, { p: [0, 0.05, 0], s: [rad, 0.075, rad] });
    tail.push(seg); prev = seg;
  }
  // 머리: 몸보다 크게(아기 비율), 몸 앞 위
  const neck = group(body, [0, 0.82, 0.34]);
  const head = group(neck, [0, 0.12, 0.06]);
  part(head, sphere, fur, { s: [0.42, 0.36, 0.37] });
  const earGeo = geo(new THREE.ConeGeometry(0.15, 0.24, 10)), innerGeo = geo(new THREE.ConeGeometry(0.09, 0.15, 8));
  for (const sx of [-1, 1]) {
    const pv = group(head, [sx * 0.24, 0.25, -0.02], [0, 0, -sx * 0.38]);
    part(pv, earGeo, fur, { p: [0, 0.08, 0], s: [1, 1, 0.55], lw: 0.02 });
    part(pv, innerGeo, pink, { p: [0, 0.07, 0.045], s: [1, 1, 0.4], line: false });
  }
  // 줄무늬(태비): 이마 셋 · 등 셋
  if (C.stripes) {
    const st = geo(new THREE.CapsuleGeometry(0.022, 0.1, 3, 8));
    for (const [x, y, z, len] of [[0, 0.3, 0.17, 1], [-0.1, 0.28, 0.18, 0.8], [0.1, 0.28, 0.18, 0.8]]) part(head, st, furDark, { p: [x, y, z], r: [0.9, 0, 0], s: [1, len, 0.6], line: false });
    for (const z of [-0.18, 0, 0.16]) part(body, st, furDark, { p: [0, 0.81, z], r: [0, 0, Math.PI / 2], s: [1.6, 2.2, 0.6], line: false });
  }
  // 얼룩(삼색): 머리 · 등에 납작한 얼룩
  if (C.patches?.length) {
    const [a, b] = [C.patches[0][1], C.patches[1]?.[1] ?? C.patches[0][1]];
    part(head, ball, lam(a), { p: [-0.2, 0.15, 0.17], s: [0.2, 0.17, 0.18], line: false });
    part(head, ball, lam(b), { p: [0.22, 0.17, 0.12], s: [0.17, 0.15, 0.18], line: false });
    part(body, ball, lam(a), { p: [0.15, 0.72, -0.12], s: [0.2, 0.12, 0.22], line: false });
    part(body, ball, lam(b), { p: [-0.14, 0.68, 0.12], s: [0.17, 0.1, 0.17], line: false });
  }
  // 얼굴: 크림 주둥이 · 분홍 코 · 작은 점눈(+하이라이트) · 볼터치
  part(head, sphere, cream, { p: [0, -0.11, 0.3], s: [0.17, 0.11, 0.09], line: false });
  part(head, ball, pink, { p: [0, -0.06, 0.38], s: [0.035, 0.026, 0.022], line: false });
  const iris = C.iris != null ? flat(C.iris) : null;
  for (const sx of [-1, 1]) {
    const e = group(head, [sx * 0.15, 0.0, 0.33], [0, sx * 0.3, 0]);
    if (iris) part(e, ball, iris, { s: [0.055, 0.06, 0.025], line: false });
    const pupil = part(e, ball, eye, { p: [0, 0, iris ? 0.012 : 0], s: iris ? [0.03, 0.038, 0.02] : [0.042, 0.05, 0.028], line: false });
    part(pupil, ball, white, { p: [0.35, 0.4, 0.7], s: 0.3, line: false });
  }
  const blush = flat(0xffa3b5, { transparent: true, opacity: 0.55, depthWrite: false });
  const blushGeo = geo(new THREE.CircleGeometry(0.06, 14));
  for (const sx of [-1, 1]) part(head, blushGeo, blush, { p: [sx * 0.27, -0.1, 0.27], r: [0, sx * 0.75, 0], s: [1.2, 0.8, 1], line: false });

  let phase = 0, amt = 0, idle = 0;
  const tailRest = tail.map((s) => s.rotation.x);
  /** dt 초, speed = 땅 위 실제 속도(단위/초) */
  const animate = (dt, speed) => {
    const want = clamp(speed / 1.2, 0, 1);
    amt += (want - amt) * (1 - Math.exp(-dt * 8));
    phase += dt * (3 + speed * 6.5);
    idle += dt;
    for (const l of legs) l.rotation.x = Math.sin(phase + l.userData.phase) * 0.62 * amt;
    body.position.y = Math.abs(Math.sin(phase)) * 0.045 * amt;
    body.rotation.x = Math.sin(phase * 2) * 0.025 * amt;
    head.rotation.x = Math.sin(phase * 2 + 0.6) * 0.06 * amt;
    head.rotation.y = (1 - amt) * Math.sin(idle * 0.7) * 0.35; // 멈추면 두리번
    tail.forEach((s, i) => {
      s.rotation.x = tailRest[i] + Math.sin(idle * (2 + amt * 3) - i * 0.5) * 0.06;
      s.rotation.z = Math.sin(idle * (1.6 + amt * 4) - i * 0.55) * (0.12 + amt * 0.1);
    });
  };
  animate(0, 0);
  let tris = 0;
  root.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return {
    root, legs, tail, head, animate, tris,
    dispose() { root.removeFromParent(); mats.forEach((m) => m.dispose()); geos.forEach((g) => g.dispose()); },
  };
}
