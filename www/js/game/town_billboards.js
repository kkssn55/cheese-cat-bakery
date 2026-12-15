// 마을 빌보드: 파스텔 스티커(data/stickers.js TOWN_BILLBOARDS 남쪽 줄 38 + data/town_billboard_fill.js 빈 밭 채움)를 카메라를 보는 판으로 세운다.
// 마을 카메라는 55°(town_lod.js TOWN_PITCH)로 고정 · 정사영이라, 판을 그 각도로 한 번 기울이면 THREE.Sprite 와 똑같이 보인다 →
// 같은 스티커끼리 InstancedMesh 하나(그림 한 장 = draw call 하나), 발밑 그림자는 전부 InstancedMesh 하나. 200장 넘게 세워도 draw call ≈ 그림 종류 + 1.
// 하늘 장식(띄움 > 0)은 그림자 없이. 그림을 못 읽으면 그 스티커 판만 빠진다(경고 한 줄).
import { TOWN_BILLBOARDS } from '../data/stickers.js';
import { TOWN_BILLBOARD_FILL } from '../data/town_billboard_fill.js';
import { STICKER_DIR, WARN_TAG } from './stickers.js';
import { TOWN_PITCH, TOWN_YAW } from './town_lod.js';
import { hazeShader } from './town_haze.js';

export const TOWN_BILLBOARDS_ALL = [...TOWN_BILLBOARDS, ...TOWN_BILLBOARD_FILL];

/** 바람에 살랑이는 그림(나무 · 대나무 · 해바라기): 판 윗부분만 옆으로 흔들린다. 마을 화면이 매 프레임 SWAY.value = 초 */
export const SWAY_KINDS = /tree|bamboo|sunflower|pine/;
export const SWAY = { value: 0 };
function swayMaterial(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSway = SWAY;
    sh.vertexShader = 'uniform float uSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61;
        float up = max(0.0, position.y) / 0.8192; // 판 높이 0..1 (cos 35°)
        transformed.x += (sin(uSway * 1.4 + ph) * 0.035 + sin(uSway * 2.3 + ph * 1.7) * 0.015) * up * up;
      #endif`);
  };
  mat.customProgramCacheKey = () => 'townSway';
}

let shadowTex = null;
function blobTexture(THREE) {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, 'rgba(90,60,40,0.55)'); r.addColorStop(1, 'rgba(90,60,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

/** @returns {{ group, ready: Promise<{loaded:number, failed:string[], kinds:number}>, dispose() }} */
// haze: 잠긴 땅 미리보기 판(game/town_haze.js 안개 빛)
export function buildTownBillboards(THREE, list = TOWN_BILLBOARDS_ALL, pitch = TOWN_PITCH, yaw = TOWN_YAW, { shadows: withShadows = false, haze = false } = {}) {
  const group = new THREE.Group(); group.name = haze ? 'townBillboardsHaze' : 'townBillboards';
  const loader = new THREE.TextureLoader(), mats = [], texs = [], geos = [], failed = [];
  // 아랫변 가운데가 원점인 1×1 판을 카메라 쪽으로 기울인다(위쪽 = 화면 위쪽 (0, cos P, −sin P))
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0); quad.rotateX(-pitch); quad.rotateY(yaw); geos.push(quad); // 12-15 아이소메트릭: 카메라 yaw 만큼 돌려 정면
  const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2); geos.push(plane);
  const byName = new Map();
  for (const row of list) { if (!byName.has(row[0])) byName.set(row[0], []); byName.get(row[0]).push(row); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const shadows = []; // [x, z, w]
  let loaded = 0;
  const ready = Promise.all([...byName].map(([name, rows]) => new Promise((done) => {
    loader.load(STICKER_DIR + name + '.webp', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; texs.push(tex);
      const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.35, side: THREE.DoubleSide }); mats.push(mat);
      if (SWAY_KINDS.test(name)) swayMaterial(mat);
      if (haze) hazeShader(mat);
      const im = new THREE.InstancedMesh(quad, mat, rows.length), ar = tex.image.width / tex.image.height;
      rows.forEach(([, x, z, h, lift = 0], i) => {
        const w = h * ar;
        im.setMatrixAt(i, m4.compose(v.set(x, lift, z), q, s.set(w, h, 1)));
        if (!lift) shadows.push([x, z, w]);
      });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.frustumCulled = false;
      im.name = 'billboard:' + name; im.userData.sticker = name; im.userData.count = rows.length; if (haze) im.userData.preview = true;
      group.add(im); loaded += rows.length; done();
    }, undefined, () => { failed.push(name); done(); });
  }))).then(() => {
    if (withShadows && shadows.length) { // 12-15: 그림자는 땅 그림(town_paint)이 해 반대 한 방향으로 그린다 → 기본 끔
      const shadowMat = new THREE.MeshBasicMaterial({ map: blobTexture(THREE), transparent: true, depthWrite: false, opacity: 0.5 }); mats.push(shadowMat);
      const sh = new THREE.InstancedMesh(plane, shadowMat, shadows.length);
      shadows.forEach(([x, z, w], i) => sh.setMatrixAt(i, m4.compose(v.set(x, 0.02, z), q, s.set(w * 0.9, 1, Math.min(1.2, w * 0.4)))));
      sh.instanceMatrix.needsUpdate = true; sh.frustumCulled = false; sh.renderOrder = -1; sh.name = 'billboardShadows';
      group.add(sh);
    }
    if (failed.length) console.warn(`${WARN_TAG} 마을 빌보드 못 읽음 ${failed.length}종: ${failed.join(', ')}`);
    return { loaded, failed, kinds: byName.size - failed.length };
  });
  return {
    group, ready,
    dispose() { group.removeFromParent(); mats.forEach((m) => m.dispose()); texs.forEach((t) => t.dispose()); geos.forEach((g) => g.dispose()); },
  };
}
