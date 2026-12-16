// 인트로(타이틀) 연출. 카메라 경로 · 무대 · 모델 슬롯을 한 구조로 둔다.
//  - 현재 타이틀은 이미 고양이가 있는 배경 위에 한글 CI만 올린다. 추가 컷씬 슬롯은 선택 사항이다.
//  - 별도 연출(2.5D): 베이커리 배경으로 카메라가 천천히 밀고 들어가고, 내 고양이 퍼펫이 올라와 인사한다.
//  - 3D 슬롯: assets/models/props.json 의 props.intro 에 인트로 전용 GLB(파일명 intro_cat.glb)를 등록하면 같은 카메라 경로로 실시간 3D 를 그린다.
//      "intro": { "file": "intro_cat.glb", "height": 1.6, "yaw": -15, "clip": "Wave",
//                 "camera": { "from": [0, 1.4, 6.5], "to": [0.4, 1.0, 3.6], "look": [0, 0.8, 0], "fov": 32, "dur": 3.2 } }
//  - 순서: 2.5D 를 곧바로 띄우고, GLB 는 뒤에서 읽는다. 다 읽히고 첫 프레임이 그려지면 3D 로 부드럽게 넘어간다.
//    슬롯이 비었거나 · 파일이 없거나 깨졌거나 · WebGL 이 안 되거나 · INTRO_TIMEOUT_MS 안에 못 읽으면 2.5D 그대로 (경고 한 줄만).
//    타이틀을 먼저 닫으면 읽던 모델은 버린다. 임시 · 가짜 모델은 넣지 않는다. 검수 기준: docs/3D_PROPS.md "검수 기준".
import { img } from '../game/art.js';
import { drawPuppet } from '../game/puppet.js';
import { titleSeason, TITLE_SEASONS } from '../data/gpt_art2.js';

export const INTRO_CAM = { from: [0, 1.4, 6.5], to: [0.4, 1.0, 3.6], look: [0, 0.8, 0], fov: 32, dur: 3.2 };
export const INTRO_SLOT = { key: 'intro', file: 'intro_cat.glb' }; // www/assets/models/intro_cat.glb (10 MB 이하, tools/check_glb.mjs --slot intro)
export const INTRO_TIMEOUT_MS = 6000;                               // 이보다 늦게 읽히면 이번 실행은 2.5D 로만
const W = 720, H = 960;
const ease = (v) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3;

/** 인트로 슬롯 설정 (등록돼 있지 않으면 null) */
export async function introModel() {
  try {
    const cfg = (await (await fetch('assets/models/props.json')).json()).props?.[INTRO_SLOT.key];
    return cfg?.file ? cfg : null;
  } catch { return null; } // 매니페스트 없음
}

// 1672×941 배경의 간판에서 발바닥 아래 빈칸은 x 715~1060, y 262~331.
// 배경을 따라 확대되는 상자 안에 제목을 넣어 화면 비율이 바뀌어도 간판과 함께 움직인다.
export function layoutTitle(title, season) {
  const frame = title?.querySelector('.kv-fit'), heading = title?.querySelector('h1');
  const logo = heading?.querySelector('.title-logo');
  if (!frame || !logo) return;
  frame.replaceChildren();
  // 계절 그림에는 같은 위치에 간판이 없다. 숨겨진 간판과 분리하고 왼쪽 위 안전 영역에 둔다.
  (season ? title : frame).append(heading);
  // 세로형 CI의 아래쪽 한글만 표시한다. 로딩 화면의 가로형 CI와 원본은 그대로 둔다.
  Object.assign(heading.style, season ? {
    left: 'calc(var(--sl, 0px) + 16px)', top: 'calc(var(--st, 0px) + 10px)',
    width: '26%', aspectRatio: '800 / 165', transform: 'none',
  } : {
    left: '53.2%', top: '31.5%', transform: 'translate(-50%, -50%)',
    width: '17.8%', aspectRatio: '800 / 165',
  });
  Object.assign(logo.style, { width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center bottom', filter: 'none' });
  // 시작 버튼과 그림자가 홈 바에 닿는 화면에서만 최소한으로 올린다.
  const start = title.querySelector('.title-start');
  if (start) start.style.bottom = 'max(18px, calc(var(--sb, 0px) + 5px))';
}

/** 타이틀의 그림 자리에 인트로 무대를 올린다. { stop(), mode, ready } 를 돌려준다.
 *  슬롯 없는 키비주얼 타이틀은 'static'으로 시작하며 별도 애니메이션을 돌리지 않는다.
 *  mode: '2.5d' → (모델이 오면) '3d'. ready: 3D 시도가 끝나면 풀리는 Promise ('3d' | '2.5d' 와 이유) */
export async function mountIntro(host, keyartSrc, { timeoutMs = INTRO_TIMEOUT_MS } = {}) {
  const bare = host.dataset?.bare === '1';
  const season = titleSeason();
  for (const k of TITLE_SEASONS) host.closest?.('#title')?.classList.toggle(k, season === k);
  let slot;
  if (bare) {
    layoutTitle(host.closest('#title'), season);
    host.hidden = true;
    keyartSrc = null;
    slot = await introModel();
    if (!slot || !host.isConnected) {
      host.remove();
      return { mode: 'static', ready: Promise.resolve('static'), stop() {} };
    }
  }
  const stageEl = document.createElement('div');
  stageEl.className = 'title-art intro-stage' + (bare ? ' bare' : '');
  const c2 = document.createElement('canvas');
  c2.className = 'intro-25d'; c2.width = W; c2.height = H;
  stageEl.append(c2);
  host.replaceWith(stageEl);
  // 전체 배경과 시즌 연출은 그대로 두고, 가장자리에 붙은 UI만 안전 영역에 맞춘다.
  if (bare) {
    stageEl.style.left = 'calc(var(--sl, 0px) + 4px)';
    stageEl.style.bottom = 'var(--sb, 0px)';
  }
  const flat = await intro25D(c2, keyartSrc);
  const ctl = { mode: '2.5d', reason: 'pending', dead: false, late: false, three: null, stop() {} };
  const gone = () => ctl.dead || ctl.late; // 타이틀이 닫혔거나 시간이 넘었다 → 읽던 모델은 버린다
  const set = (mode, reason) => { ctl.mode = mode; ctl.reason = reason; stageEl.dataset.mode = mode; stageEl.dataset.reason = reason; };
  set('2.5d', 'pending');
  ctl.stop = () => { ctl.dead = true; flat.stop(); ctl.three?.stop(); };
  ctl.ready = (async () => {
    const cfg = slot || await introModel();
    if (!cfg) { set('2.5d', 'no-slot'); return ctl.mode; }
    const c3 = document.createElement('canvas');
    c3.className = 'intro-3d'; c3.width = W; c3.height = H;
    let timer;
    try {
      const three = await Promise.race([
        intro3D(c3, cfg, gone, bare),
        new Promise((_, no) => { timer = setTimeout(() => { ctl.late = true; no(new Error('timeout')); }, timeoutMs); }),
      ]);
      if (ctl.dead) { three?.stop(); return ctl.mode; } // 타이틀을 먼저 닫았다
      ctl.three = three;
      stageEl.append(c3);
      requestAnimationFrame(() => c3.classList.add('on')); // 2.5D 위로 서서히 (CSS transition)
      setTimeout(() => { if (!ctl.dead) flat.stop(); }, 700);
      set('3d', 'glb');
    } catch (e) {
      const why = e?.message === 'timeout' ? 'timeout' : 'load-failed';
      console.warn(`[intro] 3D 모델을 쓸 수 없어 2.5D 로 진행 (${why})`, e?.message || e);
      set('2.5d', why);
    } finally { clearTimeout(timer); }
    return ctl.mode;
  })();
  window.__intro = ctl;
  return ctl;
}

// ── 2.5D: 배경(카메라 밀기 + 시차) 앞에 퍼펫 ──
async function intro25D(canvas, keyartSrc) {
  // 3D 용으로 만든 캔버스가 아니므로 2D 컨텍스트를 새로 얻는다
  const x = canvas.getContext('2d');
  const bg = keyartSrc ? await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = keyartSrc; }) : null; // 투명 무대(bare)는 배경 그림을 읽지 않는다
  const st = { t: 0, sway: 0, target: 0, dead: false };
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
    if (keyartSrc) { x.fillStyle = '#ffe9cf'; x.fillRect(0, 0, W, H); } // 투명 무대(bare)는 배경 없이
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
// gone(): 타이틀이 이미 닫혔는지. 읽는 도중 닫히거나 시간이 넘으면 만든 것을 모두 버린다.
async function intro3D(canvas, cfg, gone, bare = false) {
  const THREE = await import('../../vendor/three/three.module.js');
  const { GLTFLoader } = await import('../../vendor/three/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('../../vendor/three/addons/libs/meshopt_decoder.module.js');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // 10 MB 제한 때문에 meshopt 압축본을 권장
  const gltf = await loader.loadAsync('assets/models/' + cfg.file);
  const drop = () => gltf.scene.traverse((o) => { o.geometry?.dispose?.(); [].concat(o.material || []).forEach((m) => m.dispose?.()); });
  if (gone()) { drop(); return null; }
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }); // WebGL 이 안 되면 여기서 throw → 2.5D (사진 · 테스트가 화면을 읽을 수 있게 버퍼 유지)
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0xffe9cf, bare ? 0 : 1); // 투명 무대(bare)는 키비주얼이 비쳐 보이게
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
  const st = { t: 0, dead: false, target: 0, sway: 0 };
  const onMove = (e) => { const r = canvas.getBoundingClientRect(); st.target = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)); };
  addEventListener('pointermove', onMove);
  const draw = (dt) => {
    st.t += dt;
    st.sway += (st.target - st.sway) * Math.min(1, dt * 4);
    camera.position.lerpVectors(from, to, ease(st.t / cam.dur));
    camera.position.x += st.sway * 0.35 + Math.sin(st.t * 0.5) * 0.05; // 손가락을 따라 살짝 돌아본다
    camera.lookAt(look);
    mixer?.update(dt);
    renderer.render(scene, camera);
  };
  draw(0); // 첫 프레임을 그린 뒤에야 화면에 올린다 (빈 캔버스가 2.5D 를 덮지 않게)
  let last = performance.now();
  function frame(now) {
    if (st.dead) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    draw(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return Object.assign(st, {
    stop() {
      if (st.dead) return;
      st.dead = true; removeEventListener('pointermove', onMove);
      drop(); renderer.dispose();
    },
  });
}
