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
import { clientPoint } from '../platform/viewport.js';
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
  // 밝고 화사하게, 눈부시지 않게: 하늘빛 전체 조명을 올리고(바닥 반사도 밝은 크림) 카메라 쪽 앞 채움빛으로 턱 · 볼 그늘을 걷어 낸다.
  // 뉴트럴 톤매핑은 중간 밝기 색은 그대로 두고 아주 밝은 곳(흰 고양이 털 · 하이라이트)만 부드럽게 눌러 하얗게 날아가지 않게 한다
  // 톤 곡선은 SOFT_TOP(아래): 중간 · 어두운 색은 그대로 두고 아주 밝은 곳만 부드럽게 누른다
  // (뉴트럴 톤매핑은 어두운 쪽도 살짝 내려 검은 고양이가 더 탁해져서 하이라이트 압축만 쓴다)
  if (!THREE.ShaderChunk.tonemapping_pars_fragment.includes('softTop')) THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', SOFT_TOP);
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 1.06;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xfff0e4, 1.85));
  const sun = new THREE.DirectionalLight(0xfff6ea, 1.5);
  sun.position.set(-3, 6, 5);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55);
  fill.position.set(0.5, 2.5, 9);
  scene.add(fill);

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
    const made = makeAccessory(THREE, kit, id, rig.face, coat, id === 'glasses' || id === 'star_glasses' ? faceSurface() : null);
    if (!made) return;
    accGroup = made.group;
    rig.fitAccessory?.(id, accGroup); // GLB: 잰 겉면에 맞춰 자리만 옮긴다(머리 꼭대기 · 가슴 앞면)
    (made.anchor === 'chest' ? rig.anchors.chest : rig.anchors.head).add(accGroup);
    if (id === 'flower') snapOut(accGroup);
  }
  // 머리 기준점 좌표 (x, y) 에서 정면으로 쏜 광선이 처음 닿는 얼굴 겉면의 z (없으면 null) — 안경을 얼굴에 딱 붙일 때
  function faceSurface() {
    scene.updateMatrixWorld(true);
    const head = rig.anchors.head, rc = new THREE.Raycaster(), A = new THREE.Vector3(), B = new THREE.Vector3();
    return (x, y) => {
      head.localToWorld(A.set(x, y, 4)); head.localToWorld(B.set(x, y, -1));
      rc.set(A, B.sub(A).normalize());
      const hit = rc.intersectObjects(rig.pickables, false)[0];
      return hit ? head.worldToLocal(hit.point.clone()).z : null;
    };
  }
  // 머리 옆 꽃이 겉면(무늬 포함) 속에 들어가 있으면 머리 가운데에서 바깥으로 밀어 겉면 바로 밖에 둔다.
  // 삼색이는 오른쪽 위 밤색 무늬가 머리보다 볼록해서 꽃이 통째로 묻혔다(보임 0%)
  function snapOut(g) {
    scene.updateMatrixWorld(true);
    const P = g.getWorldPosition(new THREE.Vector3()), C = rig.anchors.head.getWorldPosition(new THREE.Vector3());
    const dir = P.clone().sub(C).normalize();
    const hit = new THREE.Raycaster(C.clone().addScaledVector(dir, 6), dir.clone().negate()).intersectObjects(rig.pickables, false)[0];
    const out = hit ? hit.point.distanceTo(C) : 0;
    if (out + 0.02 > P.distanceTo(C)) g.position.copy(g.parent.worldToLocal(C.clone().addScaledVector(dir, out + 0.04)));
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
    earTwitchAt: 3, twitch: 0, flick: 0, tailPhase: 0, happyUntil: 0, running: true,
  };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3();
  const qTmp = new THREE.Quaternion(), eTmp = new THREE.Euler();

  function toNdc(clientX, clientY) {
    const p = clientPoint(canvas, clientX, clientY);
    ndc.set(p.x * 2 - 1, 1 - p.y * 2);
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

  function frame(dt, draw = true) {
    st.t += dt;
    const t = st.t;
    const petting = t - st.lastPet < 0.3 && !!st.zone;
    const onHead = petting && (st.zone === 'head' || st.zone === 'ear' || st.zone === 'chin');
    st.purr = clamp(st.purr + (petting ? dt * 0.75 : -dt * 0.3), 0, 1);
    onPurr(st.purr, petting);

    // 눈: 3D 에서는 감지 않는다(12-15 사용자 지시 "3D 눈 감기 효과 완전히 제거" — 깜빡임 · 쓰다듬을 때 스르르 감김 · 기쁠 때 ^^ 눈 모두 없음).
    //     꼬리를 만질 때만 눈이 동그랗게 커진다(감기는 방향 0 초과 값은 쓰지 않음). 기쁨 · 골골은 귀 · 꼬리 · 머리 비비기 · 하트로
    sp.eye.t = st.zone === 'tail' && petting ? -0.25 : 0;
    const happy = t < st.happyUntil;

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
    if (t > st.earTwitchAt) { st.twitch = 1; st.twitchR = Math.random() < 0.4; st.earTwitchAt = t + 2.5 + Math.random() * 4; } // 가끔은 오른쪽 귀
    st.twitch = Math.max(0, st.twitch - dt * 7);
    const flat = onHead ? 0.55 : st.purr * 0.2;
    const perk = (st.zone === 'tail' && petting) || happy ? -0.35 : 0;
    sp.earL.t = flat + perk + (onHead ? clamp(-st.handX, 0, 1) * 0.45 : 0) + (st.twitchR ? 0 : st.twitch * 0.5);
    sp.earR.t = flat + perk + (onHead ? clamp(st.handX, 0, 1) * 0.45 : 0) + (st.twitchR ? st.twitch * 0.5 : 0);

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
    const ea = rig.earAmp || 1;
    addRot(rig.earL, -sp.earL.v * 0.5 * ea, 0, sp.earL.v * 0.75 * ea);
    addRot(rig.earR, -sp.earR.v * 0.5 * ea, 0, -sp.earR.v * 0.75 * ea);
    const amp = (0.1 + st.purr * 0.2 + st.flick * 0.5) * (rig.tailAmp || 1), speed = 2.1 + st.purr * 3.2 + st.flick * 9;
    // 속도가 달라질 때마다 게임 전체 시간에 곱하면 위상이 뒤집혀 폴짝
    // 반응이 사라지기도 했다. 이번 프레임의 이동량만 더한다.
    st.tailPhase = (st.tailPhase + dt * speed) % (2 * Math.PI);
    rig.tail.forEach((seg, i) => {
      const w = Math.sin(st.tailPhase - i * 0.75) * amp * (0.45 + i * 0.16);
      if (rig.tailAxis === 'y') addRot(seg, -sp.tailLift.v * (0.3 - i * 0.08), w, 0); // 바닥에 누운 꼬리: 좌우 살랑 + 뿌리부터 들어올림
      else addRot(seg, 0, 0, w + sp.tailLift.v * 0.16);
    });
    rig.setEye(clamp(sp.eye.v, -0.3, 0));

    const breath = Math.sin(t * (1.9 + st.purr * 1.6)) * (0.012 + st.purr * 0.008);
    rig.breathe?.(breath * 1.6); // GLB: 배 · 가슴만 부풀고 머리 크기는 그대로
    const sq = sp.squash.v - (rig.breathe ? 0 : breath);
    const hop = Math.max(0, sp.hop.v);
    rig.body.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
    rig.root.position.y = hop * 0.5;
    rig.root.position.x = Math.sin(t * 58) * 0.005 * st.purr; // 골골 떨림
    shadow.scale.set(1 - hop * 0.2, 0.62 * (1 - hop * 0.2), 1);

    if (draw) renderer.render(scene, camera);
    else scene.updateMatrixWorld(); // 그리지 않아도 뼈 · 꾸미기 자리는 그린 것과 같게 (render 가 하던 일)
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
    rigInfo: rig.isGLB ? { neck: rig.neck?.name || null, earL: rig.earL?.name || null, earR: rig.earR?.name || null, tail: rig.tail.map((b) => b.name), clips: rig.clips, idle: rig.idleClip, blink: !!rig.hasBlink, live: rig.live } : null,
    /** 테스트용 눈 상태: closed = 감긴 눈(코드 고양이 ^^ 눈 · GLB 깜빡임 모프)이 보이나, sy = 뜬 눈 세로/가로 비(1 = 둥근 눈 그대로) */
    eyeInfo: () => rig.eyeState(),
    /** 테스트용 안경 맞춤: 렌즈 가운데 ↔ 눈 거리, 테 굵기 · 반지름, 카메라에서 보이는 테 비율(얼굴 속에 묻히지 않았나) */
    glassesInfo() {
      const gl = accGroup?.userData.glasses;
      if (!gl) return null;
      scene.updateMatrixWorld(true);
      const rc = new THREE.Raycaster(), P = new THREE.Vector3();
      let seen = 0, n = 0;
      for (const L of gl.lenses) for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        L.mesh.localToWorld(P.set(Math.cos(a) * gl.r, Math.sin(a) * gl.r, 0));
        const d = P.distanceTo(camera.position);
        rc.set(camera.position, P.clone().sub(camera.position).normalize());
        const hit = rc.intersectObjects(rig.pickables, false)[0];
        n++; if (!hit || hit.distance > d - 0.02) seen++;
      }
      // 얼굴에 붙은 정도: 테 둘레 점마다 (테 앞뒤 위치 − 그 자리 얼굴 겉면) — 머리 좌표. 테 굵기만큼이면 딱 붙음, 작으면 묻힘, 크면 떠 있음
      const surf = faceSurface(), head = rig.anchors.head, gaps = [];
      for (const L of gl.lenses) for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        head.worldToLocal(L.mesh.localToWorld(P.set(Math.cos(a) * gl.r, Math.sin(a) * gl.r, 0)));
        const z = surf(P.x, P.y);
        if (z != null) gaps.push(P.z - z);
      }
      const seat = gaps.length ? { min: +Math.min(...gaps).toFixed(3), max: +Math.max(...gaps).toFixed(3), mean: +(gaps.reduce((x, y) => x + y, 0) / gaps.length).toFixed(3), n: gaps.length, fitted: gl.lenses.every((L) => L.fitted) } : null;
      return { r: gl.r, tube: gl.tube, visible: seen / n, seat, off: gl.lenses.map((L, i) => Math.hypot(L.mesh.position.x - rig.face.eyes[i][0], L.mesh.position.y - rig.face.eyes[i][1])), face: rig.face };
    },
    /** 테스트용: 코드로 보탠 귀 · 꼬리 · 숨쉬기 상태 (live 가 없는 리그면 null) */
    liveState() { return rig.liveState?.() ?? null; },
    /** 테스트용 안경 고정: 처음 부를 때(쉬는 자세) 렌즈마다 가장 가까운 얼굴 겉면 정점을 고르고, 그 뒤로는 그 정점을 스킨(뼈)까지 따라가
     *  렌즈 가운데와의 차이를 머리 기준점 좌표로 돌려준다. 안경이 얼굴에 붙어 움직이면 고개를 돌리고 · 기울이고 · 뛰어도 값이 그대로다 */
    glassesTrack() {
      const gl = accGroup?.userData.glasses;
      if (!gl) return null;
      scene.updateMatrixWorld(true);
      const P = new THREE.Vector3(), Q = new THREE.Vector3(), head = rig.anchors.head;
      gl.track ||= gl.lenses.map((L) => {
        L.mesh.getWorldPosition(P);
        let best = null;
        for (const m of rig.pickables) for (let i = 0, n = m.geometry.attributes.position.count; i < n; i++) {
          const d = m.localToWorld(m.getVertexPosition(i, Q)).distanceToSquared(P);
          if (!best || d < best.d) best = { m, i, d };
        }
        return best;
      });
      return gl.lenses.map((L, k) => {
        const { m, i } = gl.track[k];
        head.worldToLocal(L.mesh.getWorldPosition(P));
        head.worldToLocal(m.localToWorld(m.getVertexPosition(i, Q)));
        return { off: P.sub(Q).toArray(), gap: Math.sqrt(gl.track[k].d) };
      });
    },
    /** 반입용: 화면 좌표의 겉면 점을 머리 기준점 좌표로 — 새 GLB 의 face(두 눈 · 코)를 잴 때 콘솔에서 쓴다 (docs/3D_PROPS.md "안경 · 꾸미기 맞춤") */
    headPoint(clientX, clientY) {
      toNdc(clientX, clientY);
      scene.updateMatrixWorld(true);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(rig.pickables, false)[0];
      return hit ? rig.anchors.head.worldToLocal(hit.point.clone()).toArray().map((n) => +n.toFixed(3)) : null;
    },
    /** 테스트용: 꾸미기가 몸에 묻히지 않았는지 — 꾸미기 정점(외곽선 제외)으로 카메라에서 광선을 쏴 몸에 먼저 닿지 않는 비율 */
    accInfo() {
      if (!accGroup) return null;
      scene.updateMatrixWorld(true);
      const pts = [];
      accGroup.traverse((o) => {
        if (!o.isMesh || o.material.side === THREE.BackSide) return;
        const pos = o.geometry.attributes.position, k = Math.max(1, Math.floor(pos.count / 40));
        for (let i = 0; i < pos.count; i += k) pts.push(o.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i)));
      });
      const rc = new THREE.Raycaster(), step = Math.ceil(pts.length / 120); // 120 점이면 충분(스킨 메시 광선은 비싸다)
      const seen = pts.filter((P, i) => i % step === 0).filter((P) => {
        const d = P.distanceTo(camera.position);
        rc.set(camera.position, P.clone().sub(camera.position).normalize());
        const hit = rc.intersectObjects(rig.pickables, false)[0];
        return !hit || hit.distance > d - 0.02;
      }).length;
      const n = Math.ceil(pts.length / step);
      return { visible: n ? seen / n : 0, n, fit: accGroup.userData.fit || null };
    },
    get purr() { return st.purr; },
    /** 테스트/사진용: dt 초만큼 직접 진행. draw=false 면 그리지 않고 자세만 진행한다 — 테스트가 수백 걸음을 한 번에 돌릴 때
     *  소프트웨어 GL(CI)에 그리기가 쌓여 다음 조작이 수십 초 막히지 않게 (그려진 픽셀을 재는 검사는 draw 를 그대로 둔다) */
    step(dt = 1 / 60, draw = true) { frame(dt, draw); },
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
    face: { eyes: [[-0.4, -0.04, 0.95], [0.4, -0.04, 0.95]], nose: [0, -0.25, 1.07] }, // 눈(머리 구 표면) · 코 — 안경 맞춤 기준
    zoneOf: (hit) => hit.object.userData.zone,
    reset() { nodes.forEach((n, i) => n.quaternion.copy(rest[i])); },
    /** c: 0 뜬 눈, 음수면 동그랗게 커진 눈(양수 = 감기는 3D 에서 쓰지 않음 — 12-15 사용자 지시) */
    setEye(c) { // 눈은 늘 뜬다 — 감긴 눈(closed)은 쓰지 않고, 음수(놀람)만 동그랗게 키운다
      for (const e of eyes) {
        e.open.visible = true; e.closed.visible = false;
        const k = c < 0 ? 1 - c * 0.35 : 1;
        e.open.scale.set(k, k, 1);
      }
    },
    eyeState: () => ({ closed: eyes.some((e) => e.closed.visible || !e.open.visible), sy: Math.min(...eyes.map((e) => e.open.scale.y / e.open.scale.x)) }),
  };
}

// 교감 화면 톤 곡선(three.js CustomToneMapping): 뉴트럴 톤매핑의 하이라이트 압축만. 0.8 넘는 밝기만 1 아래로 부드럽게 눌러
// 흰 고양이 털 · 하이라이트가 하얗게 날아가지(눈부시지) 않게 하고, 그보다 어두운 색은 손대지 않는다
const SOFT_TOP = `vec3 CustomToneMapping( vec3 color ) { // softTop
	color *= toneMappingExposure;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < 0.8 ) return color;
	float newPeak = 1. - 0.04 / ( peak + 0.2 - 0.8 );
	color *= newPeak / peak;
	float g = 1. - 1. / ( 0.1 * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}`;

// ───────── Tripo 리깅 GLB ─────────
// cfg: { file, bones?: { head, neck, earL, earR, tail: [..] }, clips?: { idle, pet, happy }, blink?: 모프 이름,
//        yaw?: 도, headOffset?: [x, y, z], headScale?: 배율, chestOffset?: [x, y, z] — 가슴 꾸미기(리본 · 별) 높이 보정(앞치마 로고를 피할 때 등. 앞뒤는 겉면에 자동으로 맞춘다),
//        face?: { eyes: [[x, y, z], [x, y, z]], nose: [x, y, z] } — 머리 기준점(anchors.head) 좌표의 두 눈 · 코 겉면 자리(안경 맞춤). 
//               새 GLB 는 화면에서 눈 · 코를 찍어 재서 적는다(docs/3D_PROPS.md "안경 맞춤"). 없으면 치즈 태비 값으로 대신한다 }
const GLB_FACE = { eyes: [[-0.408, 0.212, 0.74], [0.362, 0.215, 0.74]], nose: [-0.031, 0.153, 0.859] };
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
  const chestPos = [0, 1.1, 0.7].map((n, i) => n + (cfg.chestOffset?.[i] || 0));
  const chest = mkAnchor(model, chestPos);
  const fitAccessory = fitter(THREE, pickables, headPos.clone().add(new THREE.Vector3(...off)), new THREE.Vector3(...chestPos), cfg.headScale || 1);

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

  const face = cfg.face?.eyes?.length === 2 && cfg.face.nose ? cfg.face : GLB_FACE;
  // 귀 · 꼬리 뼈가 없는 리깅본은 props.json 의 live 로 코드에서 보탠다(원본 GLB 그대로). 리깅본에 이미 있는 귀 · 꼬리는 그것을 쓴다.
  // 눈 감기는 코드로 만들지 않는다(12-14 사용자 지시로 눈꺼풀 덮개 제거) — 깜빡임은 GLB 에 깜빡임 모프가 있을 때만
  const live = cfg.live ? applyLiveRig(THREE, model, { ...cfg.live, ears: earL || earR ? [] : cfg.live.ears, tail: tail.length ? null : cfg.live.tail }) : null;
  const ears2 = [earL || live?.earL || null, earR || live?.earR || null], tail2 = tail.length ? tail : live?.tail || [];
  const nodes = [...new Set([neck, ...ears2, ...tail2].filter(Boolean))];
  const rest = nodes.map((n) => n.quaternion.clone());
  const top = 3.3;
  return {
    isGLB: true, root, body, neck, earL: ears2[0], earR: ears2[1], tail: tail2, pickables, mixer, play,
    clips: gltf.animations.map((a) => a.name), idleClip: actions?.idle?.name || null,
    anchors: { head, chest }, fitAccessory, face,
    zoneOf: (hit) => (hit.point.y > top * 0.52 ? 'head' : hit.point.y < top * 0.14 ? 'paw' : 'body'),
    reset() { nodes.forEach((n, i) => n.quaternion.copy(rest[i])); },
    hasBlink: blinkTargets.length > 0,
    setEye(c) { for (const [m, i] of blinkTargets) m.morphTargetInfluences[i] = clamp(c, 0, 1); },
    eyeState: () => ({ closed: blinkTargets.some(([m, i]) => m.morphTargetInfluences[i] > 0.01), sy: 1 }),
    // 코드로 보탠 꼬리는 바닥에 누운 꼬리라 좌우 살랑(로컬 y) · 들어올림(-x), 귀는 조금 덜 젖힌다. 숨쉬기는 배 · 가슴 본으로
    tailAxis: live?.tail?.length ? 'y' : null, tailAmp: live?.tail?.length ? 0.9 : 1, earAmp: live?.earL ? 0.8 : 1,
    breathe: live?.breathe || null, live: live?.info || null,
    // 테스트용: 쉬는 자세에서 귀 · 꼬리 마디가 돌아간 각도(라디안) + 숨
    liveState: live ? () => {
      const ang = (b) => { const i = nodes.indexOf(b); return i < 0 ? 0 : +(2 * Math.acos(Math.min(1, Math.abs(rest[i].clone().invert().multiply(b.quaternion).w)))).toFixed(3); };
      return { earL: ang(ears2[0]), earR: ang(ears2[1]), tail: tail2.map(ang), ...live.state() };
    } : null,
  };
}

// ───────── 살아 있는 GLB: 귀 · 꼬리 뼈 · 숨쉬기를 코드로 보탠다 ─────────
// Tripo 자동 리깅(mixamo 65 본)은 귀 · 꼬리 뼈도, 눈 깜빡임 모프도, 클립도 없어서 쓰다듬어도 고개만 기울고 귀 · 꼬리 · 눈은 그대로였다.
// GLB 파일은 그대로 두고(새 에셋 없음) 불러온 뒤 메모리에서만
//   ① 귀 L/R 뼈(머리 본 아래) · 꼬리 3마디(엉덩이 본 아래)를 보태고 그 자리 정점에 가중치를 나눠 준다.
//      새 뼈는 쉬는 자세에서 원래 맡던 본과 똑같이 정점을 옮기므로(역행렬 = 새 본⁻¹ · 원래 본 · 원래 역행렬) 쉬는 모습은 원본 그대로다
//   ② (눈꺼풀 · 눈 감기 연출은 넣지 않는다 — 12-14 사용자 지시 "혐오스럽게 보이는 눈 감기 연출을 제거". 눈은 GLB 텍스처에 그려진 원화 눈 그대로)
//   ③ 숨쉬기: 몸 전체를 늘이는 대신 배 · 가슴 본(Spine1)만 살짝 부풀리고 목 · 어깨는 되돌려 머리 크기 · 얼굴 비율이 그대로다
// 자리(귀 밑선 · 꼬리 길)는 props.json 슬롯의 live 에 GLB 마다 잰 값(키 3.3 · 가운데 맞춘 좌표)으로 적는다(docs/3D_PROPS.md "살아 있는 치즈").
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function applyLiveRig(THREE, model, live) {
  let meshes = [];
  model.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  if (!meshes.length || !live) return null;
  model.updateMatrixWorld(true);
  const sk = meshes[0].skeleton, bones = sk.bones;
  meshes = meshes.filter((m) => m.skeleton === sk); // 뼈대가 다른 스킨 메시는 건드리지 않는다(새 뼈 번호가 그 뼈대와 안 맞음)
  const byName = (re) => bones.find((b) => re.test(b.name));
  const hips = byName(/hips$/i) || bones[0], head = byName(/head$/i);
  const mq = model.getWorldQuaternion(new THREE.Quaternion());
  const added = [], inv = [];
  const addBone = (name, parent, ref, pos, q) => {
    const b = new THREE.Bone();
    b.name = name;
    parent.add(b);
    b.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
    b.position.copy(parent.worldToLocal(pos.clone()));
    b.updateMatrixWorld(true);
    inv.push(b.matrixWorld.clone().invert().multiply(ref.matrixWorld).multiply(sk.boneInverses[bones.indexOf(ref)]));
    added.push(b);
    return b;
  };
  // 귀: 밑선(안쪽 뿌리 → 바깥 뿌리) 위쪽 · 귀 두께(z) 안의 정점. 회전축은 모델 축 그대로(x 옆 · z 앞) — 프레임의 귀 회전이 코드 고양이와 같은 뜻
  const ears = head ? (live.ears || []).map((e) => {
    const s = e.side, [A, B] = e.base, ax0 = Math.abs(A[0]), bx0 = Math.abs(B[0]), [z0, z1] = e.z;
    const dx = bx0 - ax0, dy = B[1] - A[1], len = Math.hypot(dx, dy);
    const piv = new THREE.Vector3(...(e.pivot || [s * (ax0 + bx0) / 2, (A[1] + B[1]) / 2, (z0 + z1) / 2]));
    const bone = addBone(s < 0 ? 'liveEarL' : 'liveEarR', head, head, piv, mq);
    const w = (p) => {
      const ax = s * p.x;
      if (ax < ax0 - 0.08 || ax > bx0 + 0.1) return 0;
      const d = ((ax - ax0) * -dy + (p.y - A[1]) * dx) / len; // 밑선 위로 얼마나
      return smooth(d, -0.02, 0.1) * smooth(p.z, z0 - 0.08, z0 + 0.04) * (1 - smooth(p.z, z1 - 0.04, z1 + 0.08));
    };
    return { s, bone, w };
  }) : [];
  // 꼬리: 꼬리 길(점 4개 → 3마디) 둘레 반지름 r 안의 정점. 마디 축 z = 꼬리 방향 · y = 위 → 로컬 y 회전 = 바닥에서 좌우 살랑, -x 회전 = 들어올림
  const path = (live.tail?.path || []).map((q) => new THREE.Vector3(...q)), tail = [], segL = [];
  if (path.length >= 2) {
    let parent = hips;
    for (let i = 0; i < path.length - 1; i++) {
      segL.push(path[i].distanceTo(path[i + 1]));
      const z = path[i + 1].clone().sub(path[i]).normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
      parent = addBone('liveTail' + i, parent, hips, path[i], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)));
      tail.push(parent);
    }
  }
  const L = segL.reduce((a, b) => a + b, 0), R = live.tail?.r || 0.22;
  const onTail = (p) => {
    let best = null, acc = 0;
    for (let i = 0; i < segL.length; i++) {
      const a = path[i], ab = path[i + 1].clone().sub(a), u = clamp(p.clone().sub(a).dot(ab) / (segL[i] ** 2), 0, 1);
      const d = p.distanceTo(a.clone().addScaledVector(ab, u));
      if (!best || d < best.d) best = { d, i, u, t: (acc + u * segL[i]) / L };
      acc += segL[i];
    }
    return best;
  };
  const N0 = bones.length, idx = (b) => N0 + added.indexOf(b);
  const counts = { earL: 0, earR: 0, tail: 0 }, changed = [];
  const v = new THREE.Vector3();
  for (const m of meshes) {
    const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count;
    for (let i = 0; i < n; i++) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      let adds = [];
      for (const e of ears) { const w = e.w(v); if (w > 0.01) { adds.push([idx(e.bone), w]); counts[e.s < 0 ? 'earL' : 'earR']++; } }
      if (!adds.length && tail.length && v.y < 1.1) {
        const h = onTail(v), W = h.d < R ? smooth(h.t, 0.03, 0.2) * (1 - smooth(h.d, R * 0.7, R)) : 0;
        if (W > 0.01) {
          const k = tail.length, ws = [[h.i, 1]];
          if (h.i > 0) ws.push([h.i - 1, 1 - smooth(h.u, 0, 0.3)]);
          if (h.i < k - 1) ws.push([h.i + 1, smooth(h.u, 0.7, 1)]);
          const top = ws.filter(([, w]) => w > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 2), sum = top.reduce((a, [, w]) => a + w, 0);
          adds = top.map(([j, w]) => [idx(tail[j]), (W * w) / sum]);
          counts.tail++;
        }
      }
      if (!adds.length) continue;
      changed.push([m, i, v.clone()]);
      const Wn = Math.min(1, adds.reduce((a, [, w]) => a + w, 0));
      const orig = [0, 1, 2, 3].map((j) => [si.getComponent(i, j), sw.getComponent(i, j)]).sort((a, b) => b[1] - a[1]).slice(0, 4 - adds.length);
      const os = orig.reduce((a, [, w]) => a + w, 0) || 1;
      [...orig.map(([b, w]) => [b, (w / os) * (1 - Wn)]), ...adds].forEach(([b, w], j) => { si.setComponent(i, j, b); sw.setComponent(i, j, w); });
    }
    si.needsUpdate = sw.needsUpdate = true;
  }
  if (added.length) {
    const nsk = new THREE.Skeleton([...bones, ...added], [...sk.boneInverses, ...inv]);
    for (const m of meshes) m.bind(nsk, m.bindMatrix);
    model.updateMatrixWorld(true); // bind() 가 bindMatrixInverse 를 원래 bindMatrix 로 되돌려 둔다 → 지금 자리(키 맞춤 · 가운데 맞춤)로 다시
  }
  // 쉬는 자세 그대로인지: 가중치를 바꾼 정점이 원래 자리에서 얼마나 움직였나(0 이어야 한다)
  let restDelta = 0;
  for (const [m, i, p0] of changed) restDelta = Math.max(restDelta, m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).distanceTo(p0));
  // 숨쉬기: Spine1 만 부풀리고 그 아래로 이어지는 목 · 어깨는 되돌린다(머리 · 팔 크기 그대로, 숨 쉴 때 머리가 살짝 오르내림)
  const spine = byName(/spine1$/i), keep = spine ? [/neck$/i, /leftshoulder$/i, /rightshoulder$/i].map(byName).filter(Boolean) : [];
  const s0 = [spine, ...keep].map((b) => b?.scale.clone());
  const breathe = spine ? (b) => {
    const s = 1 + b;
    spine.scale.copy(s0[0]).multiplyScalar(s);
    keep.forEach((k, i) => k.scale.copy(s0[i + 1]).multiplyScalar(1 / s));
  } : null;
  const hs0 = head?.getWorldScale(new THREE.Vector3()).x / model.getWorldScale(new THREE.Vector3()).x;
  return {
    earL: ears.find((e) => e.s < 0)?.bone || null, earR: ears.find((e) => e.s > 0)?.bone || null, tail, breathe,
    info: { ...counts, bones: added.map((b) => b.name), restDelta: +restDelta.toExponential(1) },
    /** 테스트용: 배 부풀기 비율 · 머리 크기 비율(숨쉬어도 1) */
    state() {
      return {
        belly: spine ? +(spine.scale.x / s0[0].x).toFixed(4) : 1,
        head: head ? +(head.getWorldScale(v).x / model.getWorldScale(new THREE.Vector3()).x / hs0).toFixed(4) : 1,
      };
    },
  };
}
// ───────── 꾸미기 맞춤 (GLB) ─────────
// GLB 마다 머리 본 높이와 몸 두께(앞치마 · 스카프)가 달라, 정해 둔 자리에 두면 베레모 · 왕관이 머리에 박히거나
// 리본 · 별이 몸속에 숨는다. 스킨을 입힌 겉면 정점을 한 번만 훑어(정점 1만 개 안팎, 몇 ms)
//   · 머리 꼭대기: 머리 가운데 띠(|x - 머리| < 0.15, 귀는 빠진다)에서 가장 높은 y
//   · 앞모습 깊이 지도: 0.06 칸마다 가장 앞 z
// 를 재 두고, 베레모 · 왕관은 꼭대기에 얹고 리본 · 별은 같은 높이 그대로 앞면 바로 앞으로 꺼낸다.
// 기준점 좌표 = (월드 - 기준점 월드 자리) / headScale (기준점은 화면 축 그대로라 회전이 없다)
const FIT_TOP = { beret: -0.05, crown: 0.02 }; // 꼭대기에서 띄우는 높이(머리 기준점 단위). 납작한 베레는 조금 덮어쓴다
const FIT_FRONT = { ribbon: 0.06, ribbon_red: 0.06, star: 0.035 }; // 앞면에서 꺼내는 거리
function fitter(THREE, meshes, headAt, chestAt, s) {
  const C = 0.06, X0 = -1.2, NX = 41, NY = 60, depth = new Float32Array(NX * NY).fill(-Infinity), v = new THREE.Vector3();
  let top = -Infinity;
  for (const m of meshes) {
    const n = m.geometry.attributes.position.count;
    for (let i = 0; i < n; i++) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      if (Math.abs(v.x - headAt.x) < 0.15) top = Math.max(top, v.y);
      const ix = Math.round((v.x - X0) / C), iy = Math.round(v.y / C);
      if (ix >= 0 && ix < NX && iy >= 0 && iy < NY) depth[iy * NX + ix] = Math.max(depth[iy * NX + ix], v.z);
    }
  }
  const front = (x, y) => { // 둘레 3×3 칸의 가장 앞 z (빈 칸은 건너뛴다)
    const ix = Math.round((x - X0) / C), iy = Math.round(y / C);
    let z = -Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const jx = ix + dx, jy = iy + dy;
      if (jx >= 0 && jx < NX && jy >= 0 && jy < NY) z = Math.max(z, depth[jy * NX + jx]);
    }
    return z;
  };
  const fit = (id, g) => {
    const p = g.position;
    if (id in FIT_TOP && Number.isFinite(top)) p.y = (top - headAt.y) / s + FIT_TOP[id];
    if (id in FIT_FRONT) {
      const wx = chestAt.x + p.x * s, wy = chestAt.y + p.y * s, z = front(wx, wy);
      if (Number.isFinite(z)) p.z = (z - chestAt.z) / s + FIT_FRONT[id];
    }
    g.userData.fit = { top: Number.isFinite(top) ? +((top - headAt.y) / s).toFixed(3) : null, pos: p.toArray().map((n) => +n.toFixed(3)) };
  };
  return fit;
}

// ───────── 동글 안경: 고양이마다 잰 눈 · 코 자리(rig.face)에 맞춘다 ─────────
// 12-15 사용자 정정 "동글안경은 기존처럼 크게 유지하고 얼굴에 딱 붙여": 렌즈 반지름 = 두 눈 사이의 37%(0.24 ~ 0.3 — 예전 큰 안경 0.27 크기),
// 테 0.026. 얼굴 겉면(surf: 머리 좌표 (x, y) → 겉면 z)을 렌즈 둘레 16 곳에서 재어 렌즈 면을 얼굴 기울기에 맞추고(평면 맞춤),
// 둘레 대부분에서 테가 겉면 바로 밖(테 굵기 + 0.004)에 오게 바짝 붙인다 — 가장 높은 몇 곳(콧등 · 눈두덩)만 테가 털에 반쯤 얹히고, 테 가운데는 어디서도 겉면 속에 안 들어간다.
// 다리(브리지)는 콧등 위로 얕게 휜다. 유리면 없이 작은 반짝임 호만. surf 가 없으면(겉면을 못 재면) 눈 겉면 앞 0.03 에 정면으로.
// 테 색: 기본은 진한 밤색. 검은 털(초코)에서는 밤색이 털에 묻혀 안 보여서 밝은 캐러멜색
const GLASSES_FRAME = { choco: 0xe9b27c };
export const GLASSES_SIZE = { k: 0.37, min: 0.24, max: 0.3, tube: 0.026, clear: 0.004, tilt: 0.55, seat: 0.25 };
function makeGlasses(THREE, kit, g, face = { eyes: [[-0.4, -0.04, 0.95], [0.4, -0.04, 0.95]], nose: [0, -0.25, 1.07] }, color = 0x7c4a36, surf = null) {
  const [eL, eR] = face.eyes[0][0] < face.eyes[1][0] ? face.eyes : [face.eyes[1], face.eyes[0]];
  const Z = GLASSES_SIZE, gap = eR[0] - eL[0], r = Math.min(Z.max, Math.max(Z.min, gap * Z.k)), tube = Z.tube;
  const frame = kit.flat(color), shine = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false });
  const ringGeo = new THREE.TorusGeometry(r, tube, 8, 48), glintGeo = new THREE.TorusGeometry(r * 0.7, tube * 0.7, 6, 12, 0.85);
  const fitLens = (cx, cy, ez, sx) => {
    const N = 32, pts = [];
    if (surf) for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, dx = Math.cos(a) * r, dy = Math.sin(a) * r, z = surf(cx + dx, cy + dy);
      if (z != null) pts.push([dx, dy, z]);
    }
    if (pts.length < 20) { // 겉면을 못 잼: 정면으로, 눈 겉면 바로 앞
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sx * 0.3, 0));
      return { pos: new THREE.Vector3(cx, cy, ez + 0.03), q, fitted: false };
    }
    // 평면 z = c + bx·dx + by·dy (최소제곱, 렌즈 가운데 기준)
    const n = pts.length, mz = pts.reduce((s, p) => s + p[2], 0) / n;
    const sxx = pts.reduce((s, p) => s + p[0] * p[0], 0), syy = pts.reduce((s, p) => s + p[1] * p[1], 0);
    const clampT = (v) => Math.max(-Math.tan(Z.tilt), Math.min(Math.tan(Z.tilt), v));
    const bx = clampT(pts.reduce((s, p) => s + p[0] * (p[2] - mz), 0) / sxx), by = clampT(pts.reduce((s, p) => s + p[1] * (p[2] - mz), 0) / syy);
    const normal = new THREE.Vector3(-bx, -by, 1).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    // 테(링 둘레)가 겉면보다 테 굵기 + clear 만큼 앞에 오도록 렌즈를 앞뒤로 민다 — 가장 바짝 붙는 자리
    // 둥근 얼굴에 평평한 테라 한두 곳(콧등 · 눈두덩)이 가장 높다 → 그 몇 곳(둘레의 seat 비율)은 테가 털에 반쯤 얹히게(테 가운데 ≥ 겉면) 두고 나머지를 바짝 붙인다
    const need = pts.map(([dx, dy, z]) => {
      const ring = new THREE.Vector3(dx, dy, 0).normalize().multiplyScalar(r).applyQuaternion(q); // 그 방향의 테 위 점(가운데 기준)
      return [z - ring.z + tube + Z.clear - mz, z - ring.z - mz]; // [테 전체가 겉면 밖, 테 가운데가 겉면]
    });
    const lift = Math.max(need.map((n) => n[0]).sort((a, b) => b - a)[Math.floor(need.length * Z.seat)], ...need.map((n) => n[1]));
    return { pos: new THREE.Vector3(cx, cy, mz + lift), q, fitted: true };
  };
  const lenses = [eL, eR].map((e, i) => {
    const sx = i ? 1 : -1, f = fitLens(e[0], e[1] + 0.01, e[2], sx), m = new THREE.Mesh(ringGeo, frame);
    m.position.copy(f.pos); m.quaternion.copy(f.q);
    const gl = new THREE.Mesh(glintGeo, shine); gl.position.z = tube * 0.5; gl.rotation.z = Math.PI * 0.58; // 왼쪽 위 반짝임 호
    m.add(gl); g.add(m);
    return { mesh: m, e, fitted: f.fitted };
  });
  const edge = (mesh, sx, back = 0) => mesh.position.clone().add(new THREE.Vector3(sx * r, 0, back).applyQuaternion(mesh.quaternion));
  // 브리지: 두 렌즈 안쪽 끝을 잇는 얕은 호. 콧등보다 살짝 앞(얼굴에 얹힘)
  const inner = lenses.map(({ mesh }, i) => edge(mesh, i ? -1 : 1));
  const noseZ = surf?.(0, (inner[0].y + inner[1].y) / 2 + 0.05) ?? face.nose[2] - 0.02;
  const midZ = Math.max(Math.max(inner[0].z, inner[1].z) - 0.02, noseZ + tube + Z.clear), midY = (inner[0].y + inner[1].y) / 2 + 0.05;
  const curve = new THREE.QuadraticBezierCurve3(inner[0], new THREE.Vector3((inner[0].x + inner[1].x) / 2, midY, midZ), inner[1]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, tube * 0.9, 6), frame));
  // 귀걸이 다리 끝: 렌즈 바깥 끝에서 뒤로 아주 짧게(옆얼굴에 묻혀 사라지는 길이)
  lenses.forEach(({ mesh }, i) => {
    const sx = i ? 1 : -1, o = edge(mesh, sx);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(tube * 0.8, tube * 0.8, 0.16, 6), frame);
    arm.position.copy(o).add(new THREE.Vector3(sx * 0.02, 0, -0.08)); arm.rotation.set(Math.PI / 2, 0, 0); arm.rotation.y = sx * 0.25;
    g.add(arm);
  });
  g.userData.glasses = { lenses: lenses.map(({ mesh, fitted }) => ({ mesh, fitted })), r, tube };
  return g;
}

// ───────── 액세서리 (머리/가슴 기준 좌표, 머리 반지름 ≈ 1) ─────────
function makeAccessory(THREE, kit, id, face, coat, surf = null) {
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
  if (id === 'glasses') return { group: makeGlasses(THREE, kit, g, face, GLASSES_FRAME[coat], surf), anchor: 'head' };
  if (id === 'star_glasses') return { group: makeGlasses(THREE, kit, g, face, COL.gold, surf), anchor: 'head' }; // 별 안경(2D 손그림)은 3D 에서 노란 테 안경으로
  if (id === 'ribbon' || id === 'ribbon_red') {
    const mat = kit.toon(id === 'ribbon_red' ? 0xf26b6b : COL.ribbon);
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
