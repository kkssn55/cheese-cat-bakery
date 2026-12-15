// 마을 나비: 꽃밭 위를 팔랑이는 2D 파스텔 나비(갈색 크레용 테두리 — 스티커 결과 같은 그림체).
// 판 하나를 마을 카메라 각도(55°)로 기울인 InstancedMesh 하나 → 나비 수와 상관없이 draw call 1.
// 날갯짓은 판의 가로 폭을 |cos| 로 줄였다 폈다, 길은 앵커 둘레 8자(리사주). 자리는 시드로 고정.
import { TOWN_PITCH, TOWN_YAW } from './town_lod.js';

export const BUTTERFLY_COLORS = [0xffb6c9, 0xfff0a0, 0xc9b6ff, 0xa8e0ff, 0xffd0a0, 0xc8f0b8];

function rng(seed) {
  let h = seed >>> 0;
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9; h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

/** 나비 앵커 [{ x, z, r, sp, ph, c }] — 마을 안 꽃밭 · 동서 이웃 동네 밭 위 */
export function butterflyAnchors(seed = 20261215) {
  const r = rng(seed), out = [];
  const add = (n, x0, x1, z0, z1) => { for (let i = 0; i < n; i++) out.push({ x: x0 + r() * (x1 - x0), z: z0 + r() * (z1 - z0), r: 1.2 + r() * 1.8, sp: 0.35 + r() * 0.35, ph: r() * 6.28, c: BUTTERFLY_COLORS[Math.floor(r() * BUTTERFLY_COLORS.length)] }); };
  add(6, -28, 28, -18, 18);   // 마을 안
  add(8, 39, 64, -19, 15);    // 동쪽 이웃 동네
  add(8, -64, -39, -19, 15);  // 서쪽 이웃 동네
  return out;
}

function butterflyTexture(THREE) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), line = '#8a5a44';
  g.lineWidth = 3; g.strokeStyle = line; g.lineJoin = 'round';
  const wing = (cx, cy, rx, ry, rot) => { g.beginPath(); g.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); g.stroke(); };
  wing(19, 24, 15, 12, -0.5); wing(45, 24, 15, 12, 0.5); // 윗날개(흰색 → 인스턴스 색으로 물듦)
  wing(22, 44, 10, 9, 0.4); wing(42, 44, 10, 9, -0.4);   // 아랫날개
  g.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y] of [[16, 22], [48, 22]]) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = line; g.beginPath(); g.ellipse(32, 34, 3.5, 15, 0, 0, Math.PI * 2); g.fill(); // 몸통
  g.beginPath(); g.moveTo(31, 20); g.quadraticCurveTo(26, 8, 22, 6); g.moveTo(33, 20); g.quadraticCurveTo(38, 8, 42, 6); g.stroke(); // 더듬이
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** @returns {{ mesh, update(time), dispose(), count }} */
export function buildButterflies(THREE, anchors = butterflyAnchors(), pitch = TOWN_PITCH, yaw = TOWN_YAW) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-pitch); geo.rotateY(yaw);
  const tex = butterflyTexture(THREE);
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, anchors.length);
  mesh.name = 'butterflies'; mesh.frustumCulled = false; mesh.renderOrder = 2;
  const col = new THREE.Color();
  anchors.forEach((a, i) => mesh.setColorAt(i, col.setHex(a.c)));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  function update(t) {
    anchors.forEach((a, i) => {
      const u = t * a.sp + a.ph;
      const x = a.x + Math.sin(u) * a.r, z = a.z + Math.sin(u * 2) * a.r * 0.5;
      const y = 1.3 + Math.sin(u * 3.1) * 0.35 + Math.abs(Math.sin(t * 9 + a.ph)) * 0.12;
      const flap = 0.25 + 0.75 * Math.abs(Math.cos(t * 11 + a.ph * 3));
      const dir = Math.cos(u) >= 0 ? 1 : -1; // 가는 쪽으로 살짝 기울임
      q.setFromAxisAngle(v.set(0, 0, 1), -0.25 * dir);
      mesh.setMatrixAt(i, m4.compose(v.set(x, y, z), q, s.set(0.62 * flap, 0.62, 1)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { mesh, update, count: anchors.length, dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); tex.dispose(); } };
}
