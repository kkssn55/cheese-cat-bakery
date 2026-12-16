// 2.5D 씬 위에 3D 소품(GLB)을 얹는 레이어.
//
// 방식: GLB 를 Three.js 직교 카메라(살짝 내려다보는 2.5D 각도)로 작은 오프스크린 캔버스에 렌더한 뒤,
// 그 결과를 "스프라이트"로 2D 씬에 그린다. 그래서 2D 캐릭터와 y-정렬이 그대로 맞고,
// 크레용 외곽선을 입혀 손그림 톤에 섞을 수 있으며, 움직일 때만 다시 굽기 때문에 모바일에서도 가볍다.
// three.js 는 매니페스트에 소품이 있을 때만 동적 import 한다 (WebGL 불가 시 2D 그림으로 폴백).
import { img, LINE } from './art.js';

const SIZE = 512;        // 소품 하나를 굽는 텍스처 크기(px)
const SPIN_SEC = 0.9;
const props = {};        // id → prop
let THREE = null, renderer = null, tmp = null;

export const hasProp = (id) => !!props[id];

/**
 * props.json 슬롯 중 가게 장면이 그리지 않는 것(12-16 QA 콜드 스타트 불합격): 교감 · 마을 고양이(pet_cat*, ui/cat3d.js 가 필요할 때 따로 읽음),
 *  인트로(intro, ui/intro.js), 마을 소품(town_*, 마을 팩). 예전엔 여기서 같이 받아 타이틀 전에 고양이 GLB 6.5 MB 를 받고 굽기까지 했다
 */
export const isShopProp = (id) => !/^(pet_cat|town_)/.test(id) && id !== 'intro';

export async function initProps3D() {
  let manifest;
  try { manifest = await (await fetch('assets/models/props.json')).json(); } catch { return; }
  const entries = Object.entries(manifest.props || {}).filter(([id, p]) => p && p.file && isShopProp(id));
  if (!entries.length) return;
  try {
    THREE = await import('../../vendor/three/three.module.js');
    const { GLTFLoader } = await import('../../vendor/three/addons/loaders/GLTFLoader.js');
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(SIZE, SIZE, false);
    renderer.setClearColor(0x000000, 0);
    tmp = document.createElement('canvas');
    tmp.width = tmp.height = SIZE;
    const loader = new GLTFLoader();
    await Promise.all(entries.map(async ([id, cfg]) => {
      try {
        props[id] = makeProp(cfg, await loader.loadAsync('assets/models/' + cfg.file));
        bake(props[id]);
        if (cfg.kind === 'actor') img[id.replace(/^cat_/, '')] = trimmed(props[id].canvas); // 고양이 스프라이트 교체
      } catch (e) { console.warn('[props3d] 로드 실패:', id, e); }
    }));
  } catch (e) {
    console.warn('[props3d] 3D 소품 비활성 (2D 로 폴백)', e);
  }
}

function makeProp(cfg, gltf) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xf7cdb0, 2.4));
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.5);
  sun.position.set(-2, 4, 3);
  scene.add(sun);

  // 모델을 "바닥 중앙 = 원점" 으로 정렬
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box.min.y, -c.z);
  const pivot = new THREE.Group();
  pivot.add(model);
  scene.add(pivot);

  const pitch = ((cfg.pitch ?? 14) * Math.PI) / 180;
  const half = Math.hypot(size.x, size.y, size.z) / 2 * 1.06; // 회전해도 잘리지 않게 외접구 기준
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, half * 10);
  const center = new THREE.Vector3(0, size.y / 2, 0);
  cam.position.set(0, center.y + Math.sin(pitch) * half * 4, Math.cos(pitch) * half * 4);
  cam.lookAt(center);

  const pxPerUnit = SIZE / (2 * half);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const mixer = gltf.animations?.length ? new THREE.AnimationMixer(model) : null;
  if (mixer) mixer.clipAction(gltf.animations[0]).play();

  return {
    cfg, scene, cam, pivot, mixer, canvas,
    baseYaw: ((cfg.yaw ?? 0) * Math.PI) / 180,
    spin: 0,
    scale: (cfg.height ?? 200) / (size.y * pxPerUnit),      // 씬에서 모델 높이가 cfg.height px 가 되도록
    ax: SIZE / 2,                                            // 바닥 중앙(원점)이 찍히는 스프라이트 좌표
    ay: SIZE / 2 + (size.y / 2) * Math.cos(pitch) * pxPerUnit,
    upPx: Math.cos(pitch) * (cfg.height ?? 200),
  };
}

function bake(p) {
  const k = 1 - p.spin / SPIN_SEC;
  p.pivot.rotation.y = p.baseYaw + (p.spin > 0 ? (1 - (1 - k) ** 3) * Math.PI * 2 : 0);
  renderer.render(p.scene, p.cam);
  const x = p.canvas.getContext('2d');
  x.clearRect(0, 0, SIZE, SIZE);
  if (p.cfg.outline !== false) { // 크레용 외곽선: 실루엣을 사방으로 번지게 깔고 그 위에 본체
    const t = tmp.getContext('2d');
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, SIZE, SIZE);
    t.drawImage(renderer.domElement, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = LINE;
    t.fillRect(0, 0, SIZE, SIZE);
    const r = 3.5 / p.scale;
    for (let i = 0; i < 12; i++) x.drawImage(tmp, Math.cos(i * 0.5236) * r, Math.sin(i * 0.5236) * r);
  }
  x.drawImage(renderer.domElement, 0, 0);
}

function trimmed(src) {
  const d = src.getContext('2d').getImageData(0, 0, SIZE, SIZE).data;
  let x0 = SIZE, y0 = SIZE, x1 = 0, y1 = 0;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (d[(y * SIZE + x) * 4 + 3] > 8) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const c = document.createElement('canvas');
  c.width = Math.max(1, x1 - x0 + 1); c.height = Math.max(1, y1 - y0 + 1);
  c.getContext('2d').drawImage(src, -x0, -y0);
  return c;
}

/** 탭 리액션: 소품이 한 바퀴 빙글 돈다 */
export function spinProp(id) {
  if (props[id] && props[id].spin <= 0) props[id].spin = SPIN_SEC;
}

export function updateProps3D(dt) {
  for (const p of Object.values(props)) {
    let dirty = false;
    if (p.spin > 0) { p.spin = Math.max(0, p.spin - dt); dirty = true; }
    if (p.mixer) { p.mixer.update(dt); dirty = true; }
    if (dirty) bake(p);
  }
}

/** (px, py) = 소품 바닥 중앙. 소품이 없으면 false 를 반환해 2D 그림으로 폴백하게 한다. */
export function drawProp(x, id, px, py) {
  const p = props[id];
  if (!p) return false;
  x.drawImage(p.canvas, px - p.ax * p.scale, py - p.ay * p.scale, SIZE * p.scale, SIZE * p.scale);
  return true;
}

/** 소품 위에 캐릭터가 올라앉는 지점 (씬 좌표 오프셋) */
export function propPerch(id) {
  const p = props[id];
  if (!p) return null;
  const perch = p.cfg.perch || { up: 0.9, side: 0 };
  return { dx: perch.side * (p.cfg.height ?? 200), dy: -perch.up * p.upPx };
}
