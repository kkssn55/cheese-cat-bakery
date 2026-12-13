// 인트로(타이틀) 연출. 카메라 경로 · 무대 · 모델 슬롯을 한 구조로 둔다.
//  - 기본(2.5D): 베이커리 배경으로 카메라가 천천히 밀고 들어가고, 내 고양이 퍼펫이 올라와 인사한다. 손가락을 따라 고개를 기울인다.
//  - 3D 슬롯: assets/models/props.json 의 props.intro 에 GLB 를 등록하면 같은 카메라 경로로 실시간 3D 를 그린다.
//      "intro": { "file": "intro_cat.glb", "height": 1.6, "yaw": -15, "clip": "Wave",
//                 "camera": { "from": [0, 1.4, 6.5], "to": [0.4, 1.0, 3.6], "look": [0, 0.8, 0], "fov": 32, "dur": 3.2 } }
//    모델이 없거나 로드에 실패하면 조용히 2.5D 로 돌아간다. (임시 모델은 넣지 않는다)
import { img } from '../game/art.js';
import { drawPuppet } from '../game/puppet.js';

export const INTRO_CAM = { from: [0, 1.4, 6.5], to: [0.4, 1.0, 3.6], look: [0, 0.8, 0], fov: 32, dur: 3.2 };
const W = 720, H = 960;
const ease = (v) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3;

/** 타이틀의 그림 자리에 인트로 무대를 올린다. { stop(), mode } 를 돌려준다. */
export async function mountIntro(host, keyartSrc) {
  const canvas = document.createElement('canvas');
  canvas.className = 'title-art intro-stage';
  canvas.width = W; canvas.height = H;
  host.replaceWith(canvas);
  let cfg = null;
  try { cfg = (await (await fetch('assets/models/props.json')).json()).props?.intro || null; } catch { /* 매니페스트 없음 */ }
  let stage = null;
  if (cfg?.file) {
    try { stage = await intro3D(canvas, cfg); } catch (e) { console.warn('[intro] 3D 모델을 쓸 수 없어 2.5D 로 진행', e); }
  }
  if (!stage) stage = await intro25D(canvas, keyartSrc);
  canvas.dataset.mode = stage.mode;
  window.__intro = stage;
  return stage;
}

// ── 2.5D: 배경(카메라 밀기 + 시차) 앞에 퍼펫 ──
async function intro25D(canvas, keyartSrc) {
  // 3D 용으로 만든 캔버스가 아니므로 2D 컨텍스트를 새로 얻는다
  const x = canvas.getContext('2d');
  const bg = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = keyartSrc; });
  const st = { t: 0, sway: 0, target: 0, mode: '2.5d', dead: false };
  const onMove = (e) => { const r = canvas.getBoundingClientRect(); st.target = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)); };
  addEventListener('pointermove', onMove);
  let last = performance.now();
  function frame(now) {
    if (st.dead) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; st.t += dt;
    st.sway += (st.target * 0.8 - st.sway) * Math.min(1, dt * 4);
    const cam = ease(st.t / INTRO_CAM.dur);              // 0 → 1: 카메라가 다가온다
    const zoom = 1.28 - 0.2 * cam + Math.sin(st.t * 0.5) * 0.008;
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#ffe9cf'; x.fillRect(0, 0, W, H);
    if (bg) { // 키아트의 가게 안쪽(창문 · 조명 · 진열대)을 배경으로: 고양이가 그려진 가운데는 화면 밖으로 밀어낸다
      const sw = bg.width * 0.62, sh = sw * (H / W), sx = bg.width * 0.36, sy = 0;
      x.save();
      x.translate(W / 2 - st.sway * 14, H * 0.42); x.scale(zoom, zoom);
      x.globalAlpha = 0.92;
      x.drawImage(bg, sx, sy, sw, Math.min(sh, bg.height), -W / 2, -H * 0.42, W, H * Math.min(1, bg.height / sh));
      x.restore();
      const g = x.createLinearGradient(0, H * 0.45, 0, H); // 바닥 쪽은 부드럽게 덮어 무대를 만든다
      g.addColorStop(0, 'rgba(255,233,207,0)'); g.addColorStop(0.55, 'rgba(255,225,205,0.96)'); g.addColorStop(1, '#ffd9cc');
      x.fillStyle = g; x.fillRect(0, H * 0.45, W, H * 0.55);
    }
    const im = img.mycat;
    if (im) {
      const rise = ease((st.t - 0.5) / 0.9), hop = Math.max(0, Math.sin(Math.min(1, (st.t - 1.4) / 0.5) * Math.PI)) * 34;
      const w = W * 0.74 * (0.94 + 0.06 * cam), h = w * im.height / im.width, by = H - 70 + (1 - rise) * (h + 120) - hop;
      x.fillStyle = 'rgba(150,100,74,0.16)';
      x.beginPath(); x.ellipse(W / 2, H - 76, w * 0.36, 16, 0, 0, 7); x.fill();
      drawPuppet(x, im, W / 2 - w / 2 + st.sway * 10, by - h, w, h, { t: st.t, sway: st.sway * 0.7 + Math.sin(st.t * 2.2) * 0.25 * (st.t < 3.4 ? 1 : 0.3), tail: 1.5, breathe: 1.6 });
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return Object.assign(st, { stop() { st.dead = true; removeEventListener('pointermove', onMove); } });
}

// ── 3D 슬롯: 같은 카메라 경로로 GLB 를 보여 준다 ──
async function intro3D(canvas, cfg) {
  const THREE = await import('../../vendor/three/three.module.js');
  const { GLTFLoader } = await import('../../vendor/three/addons/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync('assets/models/' + cfg.file);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setSize(W, H, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0xf2c4b0, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(2.5, 4, 3); scene.add(sun);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
  const k = (cfg.height || 1.6) / (size.y || 1);
  model.scale.setScalar(k);
  box.setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box.min.y, -c.z);
  const root = new THREE.Group(); root.add(model); root.rotation.y = ((cfg.yaw || 0) * Math.PI) / 180;
  scene.add(root);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.6, 40), new THREE.MeshBasicMaterial({ color: 0x96644a, transparent: true, opacity: 0.14 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.005; scene.add(floor);
  const cam = { ...INTRO_CAM, ...(cfg.camera || {}) };
  const camera = new THREE.PerspectiveCamera(cam.fov, W / H, 0.1, 50);
  const from = new THREE.Vector3(...cam.from), to = new THREE.Vector3(...cam.to), look = new THREE.Vector3(...cam.look);
  let mixer = null;
  if (gltf.animations.length) {
    mixer = new THREE.AnimationMixer(model);
    const clip = gltf.animations.find((a) => a.name === cfg.clip) || gltf.animations[0];
    mixer.clipAction(clip).play();
  }
  const st = { t: 0, mode: '3d', dead: false, target: 0, sway: 0 };
  const onMove = (e) => { const r = canvas.getBoundingClientRect(); st.target = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)); };
  addEventListener('pointermove', onMove);
  let last = performance.now();
  function frame(now) {
    if (st.dead) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; st.t += dt;
    st.sway += (st.target - st.sway) * Math.min(1, dt * 4);
    camera.position.lerpVectors(from, to, ease(st.t / cam.dur));
    camera.position.x += st.sway * 0.35 + Math.sin(st.t * 0.5) * 0.05; // 손가락을 따라 살짝 돌아본다
    camera.lookAt(look);
    mixer?.update(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return Object.assign(st, { stop() { st.dead = true; removeEventListener('pointermove', onMove); renderer.dispose(); } });
}
