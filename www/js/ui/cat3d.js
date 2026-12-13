// 교감(내 고양이) 화면의 3D 고양이.
//
// 메인 베이커리는 2.5D 그대로 두고, 이 화면만 실시간 Three.js 로 그린다.
// 손가락으로 쓰다듬으면 리그가 반응한다: 손 쪽으로 머리를 기울이고, 눈을 감고, 귀를 눕히고,
// 꼬리를 살랑이고, 골골거린다(진동/소리는 onPurr 콜백으로 바깥에서 처리).
//
// 털색(data/coats.js)마다 모델 슬롯이 있다: assets/models/props.json 의 pet_cat(치즈) · pet_cat_milk · pet_cat_calico · pet_cat_choco · pet_cat_grey.
// 저장소에 실제 GLB 가 있는 털색: 치즈 태비(pet_cat.glb) · 회색 태비(pet_cat_grey.glb) — Tripo 자동 리깅(mixamo 본, 귀 · 꼬리 본 · 클립 없음 → 머리 기울임 · 몸 눌림만).
// 슬롯에 리깅 GLB 가 등록돼 있으면 그 모델을 쓰고, 없으면 코드로 만든 "아기 비율" 고양이를 그 털색으로 칠한다 (docs/3D_PROPS.md).
// WebGL 을 쓸 수 없거나 GLB 로드에 실패해도 화면은 멈추지 않는다 (코드 고양이 → 2D 그림 순으로 폴백).
import { COAT_BY_ID, COAT_COLORS } from '../data/coats.js';

const COL = {
  fur: 0xffc57e, furDark: 0xf2a25a, cream: 0xfff4e2, pink: 0xffa6b3, blush: 0xff9fae,
  line: 0x7a4a3a, eye: 0x4a2c22, gold: 0xffd45e, ribbon: 0xff9db5, leaf: 0x9fd08a,
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 감쇠 스프링: 살짝 튕기는 말랑한 움직임
class Spring {
  constructor(v = 0, k = 90, d = 13) { this.v = v; this.vel = 0; this.t = v; this.k = k; this.d = d; }
  step(dt) {
    this.vel += ((this.t - this.v) * this.k - this.vel * this.d) * dt;
    this.v += this.vel * dt;
    return this.v;
  }
}

/** 털색 슬롯에 등록된 GLB 설정 (없으면 null) */
export async function coatModel(coat = 'cheese') {
  try {
    const m = await (await fetch('assets/models/props.json')).json();
    const cfg = m.props?.[(COAT_BY_ID[coat] || COAT_BY_ID.cheese).slot];
    return cfg?.file ? cfg : null;
  } catch { return null; } // 매니페스트 없음
}

/** coat: 털색 id. glbOnly: 이 털색의 리깅 GLB 가 등록돼 있을 때만 3D 를 만든다. 없으면 null → 2.5D 퍼펫을 쓴다 */
export async function createCat3D(canvas, { accessory = 'none', onPurr = () => {}, glbOnly = false, coat = 'cheese' } = {}) {
  const cfg = await coatModel(coat);
  if (glbOnly && !cfg) return null;
  let THREE, renderer;
  try {
    THREE = await import('../../vendor/three/three.module.js');
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch (e) {
    console.warn('[cat3d] WebGL 사용 불가 → 2D 폴백', e);
    return null;
  }
  const Wc = canvas.clientWidth || 440, Hc = canvas.clientHeight || 560;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(Wc, Hc, false);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(27, Wc / Hc, 0.1, 50);
  camera.position.set(0, 2.5, 10.6);
  camera.lookAt(0, 1.62, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffe1c8, 1.5));
  const sun = new THREE.DirectionalLight(0xfff2e0, 1.6);
  sun.position.set(-3, 6, 5);
  scene.add(sun);

  const kit = makeKit(THREE);
  let rig = null;
  if (cfg) {
    try { rig = await buildGLBCat(THREE, kit, cfg); } catch (e) { console.warn(`[cat3d] GLB 로드 실패 → ${glbOnly ? '2.5D 퍼펫' : '기본 고양이'}`, e); }
  }
  // glbOnly(치즈): 등록된 GLB 를 못 읽어도 코드 3D 고양이가 아니라 2.5D 손그림 퍼펫으로 돌아간다
  if (!rig && glbOnly) { kit.dispose(); renderer.dispose(); return null; }
  rig ||= buildProceduralCat(THREE, kit, COAT_COLORS[coat] || COAT_COLORS.cheese);
  scene.add(rig.root);

  // 바닥 그림자
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40),
    new THREE.MeshBasicMaterial({ color: 0xc98a7a, transparent: true, opacity: 0.28, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  shadow.scale.set(1, 0.62, 1);
  scene.add(shadow);

  // ── 액세서리 ──
  let accGroup = null;
  function setAccessory(id) {
    if (accGroup) { accGroup.parent.remove(accGroup); accGroup = null; }
    const made = makeAccessory(THREE, kit, id);
    if (!made) return;
    accGroup = made.group;
    (made.anchor === 'chest' ? rig.anchors.chest : rig.anchors.head).add(accGroup);
  }
  setAccessory(accessory);

  // ── 리그 상태 ──
  const sp = {
    roll: new Spring(0, 70, 11), pitch: new Spring(0, 70, 11), yaw: new Spring(0, 60, 12),
    eye: new Spring(0, 160, 20), earL: new Spring(0, 120, 12), earR: new Spring(0, 120, 12),
    squash: new Spring(0, 140, 12), hop: new Spring(0, 110, 9), tailLift: new Spring(0, 60, 9),
  };
  const st = {
    t: 0, purr: 0, zone: null, handX: 0, handY: 0, lastPet: -9, look: { x: 0, y: 0 },
    blinkAt: 2, blinkEnd: 0, earTwitchAt: 3, twitch: 0, flick: 0, happyUntil: 0, running: true,
  };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3();
  const qTmp = new THREE.Quaternion(), eTmp = new THREE.Euler();

  function toNdc(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -(((clientY - r.top) / r.height) * 2 - 1));
  }

  /** 쓰다듬기: 닿은 부위('head' | 'ear' | 'chin' | 'body' | 'tail' | 'paw')를 돌려준다. 고양이 밖이면 null. */
  function pet(clientX, clientY) {
    toNdc(clientX, clientY);
    st.look.x = ndc.x; st.look.y = ndc.y;
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(rig.pickables, false)[0];
    if (!hit) return null;
    let zone = rig.zoneOf(hit);
    v3.copy(hit.point);
    rig.anchors.head.worldToLocal(v3);
    st.handX = clamp(v3.x, -1, 1);
    st.handY = clamp(v3.y, -1, 1);
    if (zone === 'head' && st.handY < -0.4) zone = 'chin';
    if (zone === 'tail' && st.zone !== 'tail') st.flick = 1;
    st.zone = zone;
    st.lastPet = st.t;
    return zone;
  }
  function look(clientX, clientY) { toNdc(clientX, clientY); st.look.x = ndc.x; st.look.y = ndc.y; }
  function release() { st.zone = null; }
  /** 간식/선물 등: 폴짝 뛰며 기뻐한다 */
  function cheer() {
    sp.hop.vel += 5.5;
    st.happyUntil = st.t + 1.1;
    st.flick = 1;
    rig.play?.('happy');
  }

  const addRot = (node, x, y, z) => { if (node) node.quaternion.multiply(qTmp.setFromEuler(eTmp.set(x, y, z))); };

  function frame(dt) {
    st.t += dt;
    const t = st.t;
    const petting = t - st.lastPet < 0.3 && !!st.zone;
    const onHead = petting && (st.zone === 'head' || st.zone === 'ear' || st.zone === 'chin');
    st.purr = clamp(st.purr + (petting ? dt * 0.75 : -dt * 0.3), 0, 1);
    onPurr(st.purr, petting);

    // 눈: 깜빡임 + 쓰다듬으면 스르르 감김
    if (t > st.blinkAt) { st.blinkEnd = t + 0.13; st.blinkAt = t + 2.2 + Math.random() * 3.2; }
    const happy = t < st.happyUntil;
    sp.eye.t = onHead || happy || t < st.blinkEnd ? 1 : st.zone === 'tail' && petting ? -0.25 : st.purr > 0.55 ? 0.75 : 0;

    // 머리: 손 쪽으로 기울이며 비빈다
    const nuzzle = Math.sin(t * 2.6) * 0.06 * st.purr;
    if (onHead) {
      sp.roll.t = -st.handX * 0.42 + nuzzle;
      sp.pitch.t = st.zone === 'chin' ? -0.34 : -0.1 + st.handY * 0.08;
      sp.yaw.t = st.handX * 0.22;
    } else if (petting) {
      sp.roll.t = nuzzle + (st.zone === 'tail' ? 0.16 : 0);
      sp.pitch.t = st.zone === 'body' ? 0.12 : 0.02;
      sp.yaw.t = st.zone === 'tail' ? 0.4 : st.look.x * 0.25;
    } else {
      sp.roll.t = Math.sin(t * 0.7) * 0.05 + nuzzle;
      sp.pitch.t = -st.look.y * 0.12 + Math.sin(t * 0.9) * 0.02;
      sp.yaw.t = st.look.x * 0.32;
    }

    // 귀: 쓰다듬으면 눕고, 가끔 쫑긋
    if (t > st.earTwitchAt) { st.twitch = 1; st.earTwitchAt = t + 2.5 + Math.random() * 4; }
    st.twitch = Math.max(0, st.twitch - dt * 7);
    const flat = onHead ? 0.55 : st.purr * 0.2;
    const perk = (st.zone === 'tail' && petting) || happy ? -0.35 : 0;
    sp.earL.t = flat + perk + (onHead ? clamp(-st.handX, 0, 1) * 0.45 : 0) + st.twitch * 0.5;
    sp.earR.t = flat + perk + (onHead ? clamp(st.handX, 0, 1) * 0.45 : 0);

    // 몸: 숨쉬기 + 눌림 + 폴짝
    sp.squash.t = petting && st.zone === 'body' ? 0.09 : 0;
    sp.hop.t = 0;
    sp.tailLift.t = petting && st.zone === 'body' ? 0.5 : st.purr * 0.25;
    st.flick = Math.max(0, st.flick - dt * 1.6);
    for (const k in sp) sp[k].step(Math.min(dt, 0.033));

    // 포즈 적용: 기본 자세 → (GLB 클립) → 반응 회전을 덧입힘
    rig.reset();
    rig.mixer?.update(dt);
    addRot(rig.neck, sp.pitch.v, sp.yaw.v, sp.roll.v);
    addRot(rig.earL, -sp.earL.v * 0.5, 0, sp.earL.v * 0.75);
    addRot(rig.earR, -sp.earR.v * 0.5, 0, -sp.earR.v * 0.75);
    const amp = 0.1 + st.purr * 0.2 + st.flick * 0.5, speed = 2.1 + st.purr * 3.2 + st.flick * 9;
    rig.tail.forEach((seg, i) => addRot(seg, 0, 0,
      Math.sin(t * speed - i * 0.75) * amp * (0.45 + i * 0.16) + sp.tailLift.v * 0.16));
    rig.setEye(clamp(sp.eye.v, -0.3, 1));

    const breath = Math.sin(t * (1.9 + st.purr * 1.6)) * (0.012 + st.purr * 0.008);
    const sq = sp.squash.v - breath;
    const hop = Math.max(0, sp.hop.v);
    rig.body.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
    rig.root.position.y = hop * 0.5;
    rig.root.position.x = Math.sin(t * 58) * 0.005 * st.purr; // 골골 떨림
    shadow.scale.set(1 - hop * 0.2, 0.62 * (1 - hop * 0.2), 1);

    renderer.render(scene, camera);
  }

  let last = performance.now(), raf = 0;
  const loop = (now) => {
    if (!st.running) return;
    frame(Math.min((now - last) / 1000, 0.05));
    last = now;
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    pet, look, release, cheer, setAccessory,
    isGLB: !!rig.isGLB,
    coat,
    /** 반입 확인 · 테스트용: GLB 리그에서 찾아 쓰는 본 · 클립 이름 (코드 고양이면 null) */
    rigInfo: rig.isGLB ? { neck: rig.neck?.name || null, earL: rig.earL?.name || null, earR: rig.earR?.name || null, tail: rig.tail.map((b) => b.name), clips: rig.clips, idle: rig.idleClip, blink: !!rig.hasBlink } : null,
    get purr() { return st.purr; },
    /** 테스트/사진용: dt 초만큼 직접 진행 */
    step(dt = 1 / 60) { frame(dt); },
    dispose() {
      st.running = false;
      cancelAnimationFrame(raf);
      onPurr(0, false);
      scene.traverse((o) => { o.geometry?.dispose?.(); });
      kit.dispose();
      renderer.dispose();
    },
  };
}

// ───────── 공용 재질 ─────────
function makeKit(THREE) {
  // 3단 툰 셰이딩: 파스텔 톤이 탁해지지 않게 어두운 단계도 밝게
  const grad = new THREE.DataTexture(new Uint8Array([188, 232, 255]), 3, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  const mats = [];
  const toon = (color) => { const m = new THREE.MeshToonMaterial({ color, gradientMap: grad }); mats.push(m); return m; };
  const flat = (color, extra = {}) => { const m = new THREE.MeshBasicMaterial({ color, ...extra }); mats.push(m); return m; };
  // 손그림 외곽선: 뒷면만, 법선 방향으로 살짝 부풀려 그린다
  const outline = (thick = 0.035) => {
    const m = new THREE.MeshBasicMaterial({ color: COL.line, side: THREE.BackSide });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>',
        `vec3 transformed = position + normalize(normal) * ${thick.toFixed(4)};`);
    };
    m.customProgramCacheKey = () => 'outline' + thick;
    mats.push(m);
    return m;
  };
  return { toon, flat, outline, line: outline(0.035), dispose() { mats.forEach((m) => m.dispose()); grad.dispose(); } };
}

// ───────── 기본 고양이 (아기 비율) ─────────
function buildProceduralCat(THREE, kit, C = COAT_COLORS.cheese) {
  const fur = kit.toon(C.fur), furDark = kit.toon(C.furDark), cream = kit.toon(C.cream);
  const pink = kit.toon(C.ear), eyeMat = kit.flat(C.eye), faceMat = kit.flat(C.face), white = kit.flat(0xffffff);
  const sphere = new THREE.SphereGeometry(1, 40, 28);
  const pickables = [];

  function part(parent, geo, mat, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], line = true, zone = null } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p); m.scale.set(...(Array.isArray(s) ? s : [s, s, s])); m.rotation.set(...r);
    if (line) m.add(new THREE.Mesh(geo, kit.line));
    if (zone) { m.userData.zone = zone; pickables.push(m); }
    parent.add(m);
    return m;
  }
  const group = (parent, p = [0, 0, 0], r = [0, 0, 0]) => {
    const g = new THREE.Group();
    g.position.set(...p); g.rotation.set(...r);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();
  const body = group(root);

  // 꼬리 (몸 뒤에서 옆으로 말려 올라옴)
  const tail = [];
  let prev = group(body, [0.5, 0.34, -0.42], [0, 0, -1.25]);
  for (let i = 0; i < 6; i++) {
    const seg = i === 0 ? prev : group(prev, [0, 0.25, 0], [0, 0, 0.3]);
    const rad = 0.19 - i * 0.012;
    part(seg, sphere, i === 5 ? cream : i % 2 ? furDark : fur, { p: [0, 0.12, 0], s: [rad, rad * 1.15, rad], zone: 'tail' });
    tail.push(seg);
    prev = seg;
  }

  // 몸통: 머리보다 작게
  part(body, sphere, fur, { p: [0, 0.74, 0], s: [0.8, 0.74, 0.7], zone: 'body' });
  part(body, sphere, cream, { p: [0, 0.68, 0.44], s: [0.5, 0.5, 0.3], line: false, zone: 'body' });
  for (const sx of [-1, 1]) {
    part(body, sphere, fur, { p: [sx * 0.55, 0.19, 0.3], s: [0.3, 0.2, 0.38], zone: 'paw' });     // 뒷발
    part(body, sphere, cream, { p: [sx * 0.25, 0.3, 0.62], s: [0.19, 0.3, 0.21], zone: 'paw' });  // 앞발
  }
  const chest = group(body, [0, 1.06, 0.6]);

  // 목 → 머리
  const neck = group(body, [0, 1.22, 0.04]);
  const head = group(neck, [0, 0.78, 0]);
  part(head, sphere, fur, { s: [1.16, 0.98, 1.0], zone: 'head' });

  // 귀
  const earGeo = new THREE.ConeGeometry(0.38, 0.6, 24);
  const innerGeo = new THREE.ConeGeometry(0.22, 0.38, 20);
  const ears = [-1, 1].map((sx) => {
    const pivot = group(head, [sx * 0.64, 0.66, 0], [0, 0, -sx * 0.4]);
    part(pivot, earGeo, fur, { p: [0, 0.2, 0], s: [1, 1, 0.55], zone: 'ear' });
    part(pivot, innerGeo, pink, { p: [0, 0.17, 0.11], s: [1, 1, 0.4], line: false });
    return pivot;
  });

  // 이마 줄무늬 (치즈 태비)
  const stripe = new THREE.CapsuleGeometry(0.05, 0.2, 4, 10);
  if (C.stripes) for (const [x, y, z, len] of [[0, 0.88, 0.5, 1], [-0.22, 0.84, 0.5, 0.8], [0.22, 0.84, 0.5, 0.8]]) {
    part(head, stripe, furDark, { p: [x, y, z], r: [1.05, 0, 0], s: [1, len, 0.5], line: false });
  }
  // 얼룩 (삼색): 표면에 살짝 얹힌 납작한 구
  for (const [where, color, p, s] of C.patches) part(where === 'head' ? head : body, sphere, kit.toon(color), { p, s, line: false, zone: where });

  // 얼굴: 크고 낮게 놓인 눈 = 아기 얼굴
  part(head, sphere, cream, { p: [0, -0.34, 0.84], s: [0.44, 0.3, 0.26], line: false });
  part(head, sphere, pink, { p: [0, -0.25, 1.07], s: [0.075, 0.055, 0.05], line: false });
  const mouthGeo = new THREE.TorusGeometry(0.075, 0.017, 8, 16, Math.PI);
  for (const sx of [-1, 1]) part(head, mouthGeo, faceMat, { p: [sx * 0.075, -0.31, 1.085], r: [0, 0, Math.PI], line: false });
  const blushGeo = new THREE.CircleGeometry(0.15, 24);
  const blushMat = kit.flat(COL.blush, { transparent: true, opacity: 0.5, depthWrite: false });
  for (const sx of [-1, 1]) part(head, blushGeo, blushMat, { p: [sx * 0.76, -0.3, 0.72], r: [0, sx * 0.8, 0], s: [1.15, 0.8, 1], line: false });

  // 눈: 작은 점눈 (큰 눈알 금지). 검은 고양이는 눈동자 둘레(iris)를 밝게 깔아서 눈이 보이게 한다
  const closedGeo = new THREE.TorusGeometry(0.1, 0.024, 8, 20, Math.PI);
  const irisMat = C.iris != null ? kit.flat(C.iris) : null;
  const eyes = [-1, 1].map((sx) => {
    const g = group(head, [sx * 0.4, -0.04, 0.93], [0, sx * 0.3, 0]);
    const open = group(g);
    if (irisMat) part(open, sphere, irisMat, { s: [0.12, 0.13, 0.05], line: false });
    const pupil = part(open, sphere, eyeMat, { p: [0, 0, irisMat ? 0.03 : 0], s: irisMat ? [0.06, 0.075, 0.04] : [0.085, 0.1, 0.06], line: false });
    part(pupil, sphere, white, { p: [0.32, 0.38, 0.75], s: 0.26, line: false }); // 작은 하이라이트 하나
    const closed = part(g, closedGeo, faceMat, { p: [0, -0.03, 0.04], line: false });
    closed.visible = false;
    return { open, closed };
  });

  const nodes = [neck, ...ears, ...tail];
  const rest = nodes.map((n) => n.quaternion.clone());
  return {
    root, body, neck, earL: ears[0], earR: ears[1], tail, pickables,
    anchors: { head, chest },
    zoneOf: (hit) => hit.object.userData.zone,
    reset() { nodes.forEach((n, i) => n.quaternion.copy(rest[i])); },
    /** c: 0 뜬 눈 ~ 1 감은 눈(웃는 눈), 음수면 동그랗게 커진 눈 */
    setEye(c) {
      const shut = c > 0.72;
      for (const e of eyes) {
        e.open.visible = !shut; e.closed.visible = shut;
        const k = c < 0 ? 1 - c * 0.35 : 1;
        e.open.scale.set(k, k * Math.max(0.12, 1 - Math.max(0, c) * 1.15), 1);
      }
    },
  };
}

// ───────── Tripo 리깅 GLB ─────────
// cfg: { file, bones?: { head, neck, earL, earR, tail: [..] }, clips?: { idle, pet, happy }, blink?: 모프 이름,
//        yaw?: 도, headOffset?: [x, y, z], headScale?: 배율 }
async function buildGLBCat(THREE, kit, cfg) {
  const { GLTFLoader } = await import('../../vendor/three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  // 용량을 줄인 GLB(EXT_meshopt_compression)도 읽는다: 10 MB 제한 때문에 감축 + meshopt 압축본을 권장 (docs/3D_PROPS.md)
  const { MeshoptDecoder } = await import('../../vendor/three/addons/libs/meshopt_decoder.module.js');
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync('assets/models/' + cfg.file);
  const model = gltf.scene;
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body); body.add(model);

  // 키 3.3 으로 맞추고 발을 바닥에
  model.rotation.y = ((cfg.yaw || 0) * Math.PI) / 180;
  let box = new THREE.Box3().setFromObject(model);
  const k = 3.3 / (box.max.y - box.min.y);
  model.scale.setScalar(k);
  box = new THREE.Box3().setFromObject(model);
  model.position.x -= (box.min.x + box.max.x) / 2;
  model.position.z -= (box.min.z + box.max.z) / 2;
  model.position.y -= box.min.y;
  root.updateMatrixWorld(true);

  const bones = [], pickables = [], blinkTargets = [];
  model.traverse((o) => {
    if (o.isBone) bones.push(o);
    if (o.isMesh) {
      pickables.push(o);
      const idx = o.morphTargetDictionary && Object.entries(o.morphTargetDictionary)
        .find(([n]) => (cfg.blink ? n === cfg.blink : /blink|eye.?clos/i.test(n)))?.[1];
      if (idx != null) blinkTargets.push([o, idx]);
    }
  });
  // three.js 는 노드 이름의 공백을 _ 로 바꾸고 : . / [ ] 를 지운다 (mixamorig:Head → mixamorigHead). 받은 이름 그대로 적어도 찾게 한다
  const norm = (s) => String(s).replace(/\s/g, '_').replace(/[[\].:/]/g, '');
  const named = (name) => (name ? bones.find((b) => b.name === name || b.name === norm(name)) : null);
  const find = (re, not) => bones.find((b) => re.test(b.name) && !(not && not.test(b.name)));
  const map = cfg.bones || {};
  const headBone = named(map.head) || find(/head/i, /end|top/i);
  const neck = named(map.neck) || headBone || find(/neck/i);
  const earL = named(map.earL) || find(/ear.*(l|left)\b|(^|[._ ])l[._ ]?ear|left.?ear/i);
  const earR = named(map.earR) || find(/ear.*(r|right)\b|(^|[._ ])r[._ ]?ear|right.?ear/i);
  const tail = (map.tail ? map.tail.map(named).filter(Boolean) : bones.filter((b) => /tail/i.test(b.name))).slice(0, 8);

  // 액세서리 기준점: 머리 본에 붙이되 축/크기는 화면 기준으로 되돌린다
  const mkAnchor = (parent, pos) => {
    const a = new THREE.Group();
    parent.add(a);
    const wq = parent.getWorldQuaternion(new THREE.Quaternion()), ws = parent.getWorldScale(new THREE.Vector3());
    a.quaternion.copy(wq).invert();
    a.scale.setScalar((cfg.headScale || 1) / ws.x);
    a.position.copy(parent.worldToLocal(new THREE.Vector3(...pos)));
    return a;
  };
  const headPos = headBone ? headBone.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 2.2, 0);
  const off = cfg.headOffset || [0, 0.35, 0];
  const head = mkAnchor(headBone || model, [headPos.x + off[0], headPos.y + off[1], headPos.z + off[2]]);
  const chest = mkAnchor(model, [0, 1.1, 0.7]);

  const mixer = gltf.animations.length ? new THREE.AnimationMixer(model) : null;
  const clip = (key, re) => gltf.animations.find((a) => (cfg.clips?.[key] ? a.name === cfg.clips[key] : re.test(a.name)));
  const actions = mixer && {
    idle: clip('idle', /idle|breath|sit/i) || gltf.animations[0],
    happy: clip('happy', /happy|jump|joy/i),
    pet: clip('pet', /pet|purr|nuzzle/i),
  };
  let current = null;
  const play = (name) => {
    const c = actions?.[name];
    if (!c) return;
    const a = mixer.clipAction(c);
    if (name !== 'idle') { a.setLoop(THREE.LoopOnce); a.reset(); a.clampWhenFinished = false; }
    if (current && current !== a) a.crossFadeFrom(current, 0.25, false);
    a.play();
    if (name === 'idle') current = a;
  };
  play('idle');

  const nodes = [...new Set([neck, earL, earR, ...tail].filter(Boolean))];
  const rest = nodes.map((n) => n.quaternion.clone());
  const top = 3.3;
  return {
    isGLB: true, root, body, neck, earL, earR, tail, pickables, mixer, play,
    clips: gltf.animations.map((a) => a.name), idleClip: actions?.idle?.name || null,
    anchors: { head, chest },
    zoneOf: (hit) => (hit.point.y > top * 0.52 ? 'head' : hit.point.y < top * 0.14 ? 'paw' : 'body'),
    reset() { nodes.forEach((n, i) => n.quaternion.copy(rest[i])); },
    hasBlink: blinkTargets.length > 0,
    setEye(c) { for (const [m, i] of blinkTargets) m.morphTargetInfluences[i] = clamp(c, 0, 1); },
  };
}

// ───────── 액세서리 (머리/가슴 기준 좌표, 머리 반지름 ≈ 1) ─────────
function makeAccessory(THREE, kit, id) {
  const g = new THREE.Group();
  const sphere = new THREE.SphereGeometry(1, 20, 14);
  const add = (geo, mat, p, s = 1, r = [0, 0, 0], line = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p); m.scale.set(...(Array.isArray(s) ? s : [s, s, s])); m.rotation.set(...r);
    if (line) m.add(new THREE.Mesh(geo, kit.outline(line === true ? 0.2 : line)));
    g.add(m);
    return m;
  };
  if (id === 'flower') {
    const petal = kit.toon(0xffb3c6);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(sphere, petal, [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0], [0.11, 0.11, 0.06]);
    }
    add(sphere, kit.toon(COL.gold), [0, 0, 0.05], [0.08, 0.08, 0.06], [0, 0, 0], false);
    g.position.set(0.66, 0.62, 0.62);
    g.rotation.set(-0.45, 0.5, -0.3);
    return { group: g, anchor: 'head' };
  }
  if (id === 'glasses') {
    const mat = kit.flat(0x9a6048);
    const ring = new THREE.TorusGeometry(0.27, 0.03, 10, 32);
    for (const sx of [-1, 1]) add(ring, mat, [sx * 0.43, -0.06, 1.0], 1, [0, sx * 0.3, 0], false);
    add(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 8), mat, [0, -0.03, 1.07], 1, [0, 0, Math.PI / 2], false);
    return { group: g, anchor: 'head' };
  }
  if (id === 'ribbon') {
    const mat = kit.toon(COL.ribbon);
    for (const sx of [-1, 1]) add(sphere, mat, [sx * 0.2, 0, 0], [0.2, 0.15, 0.09], [0, 0, sx * 0.25]);
    add(sphere, mat, [0, 0, 0.04], [0.085, 0.095, 0.085]);
    g.position.set(0, 0.2, 0.2);
    return { group: g, anchor: 'chest' };
  }
  if (id === 'star') {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.085 : 0.19;
      shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
    add(geo, kit.toon(COL.gold), [0, 0, 0], 1, [0, 0, 0], false);
    g.position.set(0.3, 0.02, 0.12);
    g.scale.setScalar(1.45);
    g.rotation.set(-0.2, 0.3, 0.15);
    return { group: g, anchor: 'chest' };
  }
  if (id === 'beret') { // 딸기 베레모 (의상)
    add(sphere, kit.toon(0xf2707f), [0, 0, 0], [0.5, 0.17, 0.5], [0, 0, 0], 0.03);
    add(sphere, kit.toon(0x8fc97a), [0, 0.17, 0], [0.12, 0.05, 0.12], [0, 0, 0], false);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      add(sphere, kit.toon(0xffffff), [Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3], [0.022, 0.035, 0.022], [0, 0, 0], false);
    }
    g.position.set(0.1, 1.0, 0.08);
    g.rotation.set(-0.12, 0, -0.2);
    return { group: g, anchor: 'head' };
  }
  if (id === 'crown') {
    const gold = kit.toon(COL.gold);
    add(new THREE.CylinderGeometry(0.3, 0.27, 0.16, 24), gold, [0, 0, 0], 1, [0, 0, 0], 0.028);
    const spike = new THREE.ConeGeometry(0.085, 0.2, 12);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      add(spike, gold, [Math.cos(a) * 0.24, 0.16, Math.sin(a) * 0.24], 1, [0, 0, 0], 0.028);
      add(sphere, kit.toon(i % 2 ? 0xff9db5 : 0x9fd8ff), [Math.cos(a) * 0.24, 0.28, Math.sin(a) * 0.24], 0.045, [0, 0, 0], false);
    }
    g.position.set(0, 1.02, 0.1);
    g.scale.setScalar(1.35);
    g.rotation.set(-0.1, 0, 0.12);
    return { group: g, anchor: 'head' };
  }
  return null;
}
