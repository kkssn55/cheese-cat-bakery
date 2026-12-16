// 마을 화면 삼각형 예산 (#44 화면 예산 12만): 보이는 것만 그리고(뷰 컬링), 카메라 중심에서 먼 GLB 부터 단순한 판(LOD)으로 바꾼다.
//
// - 마을 카메라는 직교 · 남쪽 위에서 55° 로 내려다본다(마을 브랜치 data/town.js PITCH · VIEW_UNITS · viewSpan 과 같은 식).
//   직교라 멀어도 작아지지 않으므로 "거리" 는 화면 가운데(카메라 중심 cx, cz)에서 소품까지의 땅 위 거리로 잰다 —
//   플레이어가 보는 가운데는 원본 그대로, 화면 가장자리부터 단순한 판.
// - LOD 단계는 #44 의 근 · 중 · 원 8,000 / 2,000 / 400: 0 = 받은 GLB 그대로, 1 = 삼각형 2,000 목표, 2 = 400 목표.
//   meshoptimizer 단순화(www/vendor/meshoptimizer, MIT)를 GLB 를 읽을 때 한 번 돌려 도형만 따로 만든다(꼭짓점 버퍼는 공유,
//   새 파일 없음). 오차 한도(메시 크기 대비 2% · 6%)를 넘지 않는 데까지만 줄이므로 목표보다 남을 수 있다 → 예산은 실제 삼각형 수로 맞춘다.
// - 예산: 화면 12만 − 마을 코드 도형 장면 몫 25,000(마을 브랜치 e8c4f24 실측 최대 19,440 = 구역 9곳 다 열림 · 걷는 손님 · 고양이 · 수레,
//   1560×720) = 이 층(소품 · 바닥 교체 · 모양 교체) 95,000. 코드 도형 소품은 마을이 기본 건물과 한 메시로 합치므로(mergeStatic) 늘 다 센다(고정 몫),
//   GLB 만 끄고 바꾼다: 보이는 GLB 가 넘으면 먼 것부터 1 → 2 단계, 그래도 넘으면 먼 것부터 3 단계(비상), 그래도 넘으면 가장 먼 것부터 숨긴다.
// - 3 단계(비상): 2 단계(원)도 목표 400 의 1.5 배를 넘는 판만. Tripo 반입본은 UV 섬이 잘게 쪼개져 꼭짓점 80% 이상이 UV 이음매라
//   이음매를 지키면 2 단계가 1,000 ~ 2,200 에서 멈춘다(12-14 정원 풍경 6차 실측). 4 ~ 5차는 이음매를 넘는 접기(Permissive)로 줄였는데 텍스처가 찢어져
//   꽃 · 줄무늬가 색 조각으로 흩어졌다 → 6차부터 "꼭짓점 색 굽기"(bake): 색 텍스처(색 보정 · 무광 처리 뒤)를 256 px 로 줄여 꼭짓점마다 그 자리 색을 뽑고,
//   같은 자리 꼭짓점(이음매로 갈라진 것)을 하나로 붙인 뒤 노멀 + 색을 지키며 단순화한다. UV 가 없어 찢어질 데가 없고, 꽃 · 장미 색점은 꼭짓점 색으로 남는다.
//   재질은 같은 값의 꼭짓점 색 재질(텍스처 없음)로 바꿔 낀다. 다 원 단계로 내려도 예산을 넘는 줌 1 전체 보기의 가장 먼 것에만 쓰인다(town_content.test "화면 예산 실측").
//   숨기는 것보다 낫다.
// - 순수 계산(planTownLOD)은 three 없이 돈다(tools/town_content.test). 도형 교체는 attachTownLOD 가 한다.
import { hazeSource } from './town_haze.js';

export const TOWN_SCREEN_BUDGET = 120000;
export const TOWN_CODE_RESERVE = 25000;
export const TOWN_LAYER_BUDGET = TOWN_SCREEN_BUDGET - TOWN_CODE_RESERVE;
export const TOWN_LOD_LEVELS = [{ tris: Infinity }, { tris: 2000, error: 0.02 }, { tris: 400, error: 0.06 }, { tris: 400, error: 0.12, bake: true }];
export const TOWN_PITCH = (35 * Math.PI) / 180; // data/town.js PITCH 와 같다(12-15 아이소메트릭)
export const TOWN_YAW = (45 * Math.PI) / 180;    // data/town.js YAW
export const TOWN_VIEW_UNITS = 22;

/** 카메라(cx, cz, zoom)와 화면(w × h px)에서 보이는 넓이: 화면 가운데 기준 가로 ±hw, 세로 ±hh (월드 단위) */
export function townView(cam, w, h, { pitch = TOWN_PITCH, yaw = TOWN_YAW, viewUnits = TOWN_VIEW_UNITS } = {}) {
  const hh = viewUnits / (2 * (cam.zoom || 1));
  return { cx: cam.cx, cz: cam.cz, hw: hh * (w / h), hh, s: Math.sin(pitch), c: Math.cos(pitch), cy: Math.cos(yaw), sy: Math.sin(yaw) };
}

/** 월드 상자 box = [x0, x1, y0, y1, z0, z1] 가 화면에 걸치는가 (직교 · 카메라 yaw: 화면 x = dx·cos − dz·sin, 화면 y = (dx·sin + dz·cos)·sinP − Y·cosP) */
export function townBoxVisible(box, v) {
  const [x0, x1, y0, y1, z0, z1] = box;
  const cy = v.cy ?? 1, sy = v.sy ?? 0;
  let ax0 = Infinity, ax1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const x of [x0, x1]) for (const z of [z0, z1]) {
    const dx = x - v.cx, dz = z - v.cz, a = dx * cy - dz * sy, b = (dx * sy + dz * cy) * v.s;
    ax0 = Math.min(ax0, a); ax1 = Math.max(ax1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
  }
  if (ax1 < -v.hw || ax0 > v.hw) return false;
  return !(b1 - y0 * v.c < -v.hh || b0 - y1 * v.c > v.hh);
}

/**
 * 어떤 소품을 어느 단계로 그릴지. items = [{ key, box, tris: [단계 0 삼각형, 1, 2 …], fixed? }]
 * fixed(코드 도형): 마을이 mergeStatic 으로 기본 건물과 한 메시로 합치므로 따로 끄거나 바꿀 수 없다 → 화면 밖이어도 늘 센다(고정 몫).
 * 반환: { level: { key: −1(안 그림) | 0 | 1 | 2 }, tris(그릴 삼각형 합 = 고정 몫 + GLB), fixed(코드 도형 고정 몫), full(보이는 GLB 를 다 원본으로 그리면, 고정 몫 포함),
 *         all(컬링 없이 다 원본), visible(그리는 GLB), culled(화면 밖 GLB), dropped(예산 때문에 숨긴 먼 GLB), byLevel: [0 단계 GLB 수, 1, 2, 3(비상)], budget }
 */
export function planTownLOD(items, cam, w, h, { budget = TOWN_LAYER_BUDGET, ...view } = {}) {
  const v = townView(cam, w, h, view);
  const level = {}, vis = [];
  let all = 0, fixed = 0, glb = 0;
  for (const it of items) {
    all += it.tris[0];
    if (it.fixed) { fixed += it.tris[0]; level[it.key] = 0; continue; }
    if (townBoxVisible(it.box, v)) { vis.push(it); level[it.key] = 0; glb += it.tris[0]; } else level[it.key] = -1;
  }
  let tris = fixed + glb;
  const full = tris;
  const d = (it) => Math.hypot((it.box[0] + it.box[1]) / 2 - v.cx, (it.box[4] + it.box[5]) / 2 - v.cz);
  // 먼 것부터 (같으면 이름순 — 프레임마다 같은 결과). 잠긴 땅 미리보기(안개 너머)는 내 땅 것보다 먼저 줄이고 먼저 뺀다
  const far = vis.slice().sort((a, b) => (b.preview ? 1 : 0) - (a.preview ? 1 : 0) || d(b) - d(a) || (a.key < b.key ? -1 : 1));
  const deepest = Math.max(1, ...items.map((it) => it.tris.length)) - 1;
  for (let k = 1; k <= deepest && tris > budget; k++) {
    for (const it of far) {
      if (tris <= budget) break;
      if (level[it.key] === k - 1 && it.tris.length > k) { tris += it.tris[k] - it.tris[k - 1]; level[it.key] = k; }
    }
  }
  let dropped = 0;
  for (const it of far) {
    if (tris <= budget) break;
    tris -= it.tris[level[it.key]]; level[it.key] = -1; dropped++;
  }
  const byLevel = Array(Math.max(3, deepest + 1)).fill(0);
  for (const it of vis) if (level[it.key] >= 0) byLevel[level[it.key]]++;
  const glbs = items.length - items.filter((it) => it.fixed).length;
  return { level, tris, fixed, full, all, visible: vis.length - dropped, culled: glbs - vis.length, dropped, byLevel, budget };
}

// ───────── 단순한 판 만들기 (meshoptimizer) ─────────
let simp;
async function simplifier() {
  if (simp === undefined) {
    try {
      const { MeshoptSimplifier: S } = await import('../../vendor/meshoptimizer/meshopt_simplifier.module.js');
      await S.ready;
      simp = S.supported === false ? null : S;
    } catch (e) {
      console.warn('[마을 소품] 단순화 모듈을 못 읽음 → LOD 없이 뷰 컬링 · 먼 것 숨기기로만 예산을 맞춘다', e);
      simp = null;
    }
  }
  return simp;
}

const triCount = (g) => (g.index ? g.index.count : g.attributes.position?.count || 0) / 3;
const LODS = new WeakMap(); // 받은 GLB 의 도형 → [단계 0(그 도형), 1, 2, 3(비상)]
const BAKED = new WeakMap(); // 받은 재질 → 꼭짓점 색 재질(비상 단계 굽기 판에 바꿔 낌)

// ───────── 꼭짓점 색 굽기 (비상 단계) ─────────
export const TOWN_BAKE_TEX = 256; // 색을 뽑을 때 텍스처를 줄이는 크기(px) — 원 단계는 화면에서 수십 px 라 이 정도면 색이 같다
let bakeCtx;
/** 텍스처 그림을 TOWN_BAKE_TEX 로 줄인 RGBA 바이트(sRGB). 캔버스가 없는 곳(노드 테스트) · 읽기 실패는 null → 재질 색 하나로 */
function bakeTexels(tex) {
  const img = tex?.image;
  if (!img?.width || !img?.height) return null;
  if (bakeCtx === undefined) {
    const doc = globalThis.document, T = TOWN_BAKE_TEX;
    const c = doc?.createElement ? Object.assign(doc.createElement('canvas'), { width: T, height: T }) : typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(T, T) : null;
    bakeCtx = c?.getContext('2d', { willReadFrequently: true }) || null;
  }
  if (!bakeCtx) return null;
  try {
    bakeCtx.clearRect(0, 0, TOWN_BAKE_TEX, TOWN_BAKE_TEX);
    bakeCtx.drawImage(img, 0, 0, TOWN_BAKE_TEX, TOWN_BAKE_TEX);
    return bakeCtx.getImageData(0, 0, TOWN_BAKE_TEX, TOWN_BAKE_TEX).data;
  } catch {
    return null;
  }
}
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/**
 * 비상 단계 굽기 판: 같은 자리 꼭짓점을 붙이고(색 = 붙은 꼭짓점들 UV 자리 텍셀 평균 × 재질 색, 노멀 = 평균) 노멀 + 색을 지키며 단순화, 쓰는 꼭짓점만 남긴다.
 * 재질이 투명 · 알파 자르기면 굽지 않는다(null). texels(텍스처 → 바이트, 한 번 읽은 것은 재사용)는 buildTownLODs 가 넘긴다.
 * 반환: { geo(position · normal · color, userData.townBake), mat(꼭짓점 색 재질 — 같은 받은 재질이면 하나) } | null
 */
function bakeLevel(THREE, S, g, src, target, error, texels) {
  if (!src || src.transparent || src.alphaTest > 0 || src.alphaMap) return null;
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count, T = TOWN_BAKE_TEX;
  const px = src.map && U ? texels(src.map) : null, mr = (src.roughnessMap || src.metalnessMap) && U ? texels(src.roughnessMap || src.metalnessMap) : null;
  const flip = !!src.map?.flipY, base = src.color || { r: 1, g: 1, b: 1 };
  const at = (data, u, v) => {
    u -= Math.floor(u); v -= Math.floor(v); if (flip) v = 1 - v;
    return (Math.min(T - 1, (v * T) | 0) * T + Math.min(T - 1, (u * T) | 0)) * 4;
  };
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox, q = 1e5 / Math.max(1e-6, bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z);
  // 축별 범위는 0~100001이다. 17비트씩 51비트로 묶으면 문자열을 만들지 않아도
  // JS 정수 정밀도 안에서 같은 UV 이음매만 정확히 붙일 수 있다.
  const bx = Math.round(bb.min.x * q), by = Math.round(bb.min.y * q), bz = Math.round(bb.min.z * q);
  const key = new Map(), remap = new Uint32Array(n), acc = new Float64Array(n * 10);
  let count = 0;
  let rough = 0, metal = 0;
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const k = ((Math.round(x * q) - bx) * 131072 + (Math.round(y * q) - by)) * 131072 + (Math.round(z * q) - bz);
    let j = key.get(k);
    if (j === undefined) {
      j = count++; key.set(k, j);
      acc[j * 10] = x; acc[j * 10 + 1] = y; acc[j * 10 + 2] = z;
    }
    remap[i] = j;
    const a = j * 10;
    if (N) { acc[a + 3] += N.getX(i); acc[a + 4] += N.getY(i); acc[a + 5] += N.getZ(i); }
    if (px) {
      const o = at(px, U.getX(i), U.getY(i));
      acc[a + 6] += px[o] / 255; acc[a + 7] += px[o + 1] / 255; acc[a + 8] += px[o + 2] / 255;
    } else { acc[a + 6]++; acc[a + 7]++; acc[a + 8]++; }
    if (mr) { const o = at(mr, U.getX(i), U.getY(i)); rough += mr[o + 1] / 255; metal += mr[o + 2] / 255; }
    acc[a + 9]++;
  }
  const m = count, pos = new Float32Array(m * 3), attr = new Float32Array(m * 6);
  for (let j = 0; j < m; j++) {
    const a = j * 10, l = Math.hypot(acc[a + 3], acc[a + 4], acc[a + 5]);
    for (let c = 0; c < 3; c++) {
      pos[j * 3 + c] = acc[a + c];
      attr[j * 6 + c] = l > 1e-3 ? acc[a + 3 + c] / l : (c === 1 ? 1 : 0);
      attr[j * 6 + 3 + c] = acc[a + 6 + c] / acc[a + 9];
    }
  }
  const src3 = g.index.array, indices = new Uint32Array(src3.length);
  let used = 0;
  for (let t = 0; t < src3.length; t += 3) {
    const a = remap[src3[t]], b = remap[src3[t + 1]], c = remap[src3[t + 2]];
    if (a !== b && b !== c && a !== c) { indices[used++] = a; indices[used++] = b; indices[used++] = c; }
  }
  if (!used) return null;
  const idx = indices.subarray(0, used);
  let res;
  const run = (err) => { try { return S.simplifyWithAttributes(idx, pos, 3, attr, 6, [0.3, 0.3, 0.3, 1, 1, 1], null, target, err, ['Prune'])[0]; } catch { return null; } };
  res = run(error);
  if (!res?.length) return null;
  // 목표(400)의 1.2 배를 넘으면 오차 한도를 두 배로 한 번 더(12-15 4차: 넷째 띠까지 21:9 · 줌 0.75 전체 보기에 다 들어와 비상 단계 합이 예산을 2곳 넘음 —
  // 비상 단계는 가장 먼 것이라 화면에서 몇 픽셀, 0.24 오차가 안 보인다). 더 작게 나온 쪽을 쓴다
  if (res.length > target * 3 * 1.2) { const r2 = run(error * 2); if (r2?.length && r2.length < res.length) res = r2; }
  // 쓰는 꼭짓점만 남긴다(붙인 판은 받은 도형과 버퍼를 나누지 않으므로 작게)
  const use = new Int32Array(m).fill(-1), out = new Uint32Array(res.length);
  let k = 0;
  for (let i = 0; i < res.length; i++) { const v = res[i]; if (use[v] < 0) use[v] = k++; out[i] = use[v]; }
  const p2 = new Float32Array(k * 3), n2 = new Float32Array(k * 3), c2 = new Float32Array(k * 3);
  for (let v = 0; v < m; v++) {
    const w = use[v]; if (w < 0) continue;
    p2.set(pos.subarray(v * 3, v * 3 + 3), w * 3); n2.set(attr.subarray(v * 6, v * 6 + 3), w * 3);
    c2[w * 3] = srgbToLinear(attr[v * 6 + 3]) * base.r; c2[w * 3 + 1] = srgbToLinear(attr[v * 6 + 4]) * base.g; c2[w * 3 + 2] = srgbToLinear(attr[v * 6 + 5]) * base.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p2, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(n2, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(c2, 3));
  geo.setIndex(new THREE.BufferAttribute(k < 65536 ? Uint16Array.from(out) : out, 1));
  geo.userData.townBake = true;
  let mat = BAKED.get(src);
  if (!mat) {
    mat = src.clone();
    for (const t of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'lightMap']) if (t in mat) mat[t] = null;
    mat.vertexColors = true;
    if (mat.color) mat.color.setRGB(1, 1, 1); // 재질 색은 꼭짓점 색에 이미 곱했다
    // 거칠기 · 금속 텍스처는 꼭짓점 자리 평균 × 재질 값으로 (무광 보정한 재질은 텍스처가 없어 그 값 그대로)
    if (mr && 'roughness' in mat) { mat.roughness = src.roughness * (rough / n); mat.metalness = src.metalness * (metal / n); }
    mat.name = `${src.name || 'town'}_bake`; mat.userData = { ...src.userData, townBake: true };
    BAKED.set(src, mat);
  }
  return { geo, mat };
}

/**
 * 받은 GLB 장면의 도형마다 단순한 판을 만들어 둔다(꼭짓점 버퍼 공유, 인덱스만 새로). 반환: 단계별 삼각형 합 [t0, t1, t2, t3(비상)].
 * 인덱스가 없거나 재질이 여럿으로 나뉜 도형은 단계 0 만.
 */
export async function buildTownLODs(THREE, scene, levels = TOWN_LOD_LEVELS) {
  const S = await simplifier();
  const meshes = [];
  scene.traverse((o) => { if (o.isMesh && o.geometry) meshes.push(o); });
  const total = meshes.reduce((n, m) => n + triCount(m.geometry), 0) || 1;
  const sum = levels.map(() => 0);
  const texCache = new Map(), texels = (t) => { if (!texCache.has(t)) texCache.set(t, bakeTexels(t)); return texCache.get(t); }; // 이 장면 안에서만 (바이트는 바로 버린다)
  for (const m of meshes) {
    const g = m.geometry;
    if (LODS.has(g)) { LODS.get(g).forEach((x, k) => (sum[k] += triCount(x))); continue; }
    const out = [g];
    // 뼈대가 붙은 메시(SkinnedMesh)는 단순한 판을 만들지 않는다: 바꾼 도형엔 뼈 속성(skinIndex)이 없어 three.js 가 경계 구를 못 구하고 멈춘다
    // (12-15 2차 이웃 고양이 4종 — 파일에서도 뼈대를 뗐다. 다시 들어와도 마을이 멈추지 않게)
    if (S && !m.isSkinnedMesh && g.index && g.attributes.position && (g.groups?.length || 0) <= 1) {
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count;
      const pos = new Float32Array(n * 3), attr = new Float32Array(n * 5);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i);
        if (N) { attr[i * 5] = N.getX(i); attr[i * 5 + 1] = N.getY(i); attr[i * 5 + 2] = N.getZ(i); }
        if (U) { attr[i * 5 + 3] = U.getX(i); attr[i * 5 + 4] = U.getY(i); }
      }
      const idx = Uint32Array.from(g.index.array);
      for (const lv of levels.slice(1)) {
        const prev = out[out.length - 1];
        const target = Math.max(3, Math.round((lv.tris * triCount(g)) / total)) * 3;
        // 비상 단계는 2 단계가 목표의 1.15 배 안이면 만들지 않는다(앞 단계 그대로 = 계획에서 없는 셈) — 12-15 4차: 1.5 배였을 때 450 ~ 600면 판이 그대로 남아
        // 넷째 띠까지 다 보이는 21:9 · 줌 0.75 에서 비상 단계 합이 예산을 넘었다
        if ((lv.bake || lv.permissive) && triCount(prev) * 3 <= target * 1.15) { out.push(prev); continue; }
        if (lv.bake) { // 꼭짓점 색 굽기(위 bakeLevel) — 거의 안 줄거나 못 구우면 앞 단계 그대로
          const b = bakeLevel(THREE, S, g, [].concat(m.material)[0], target, lv.error, texels);
          if (b && triCount(b.geo) < triCount(prev) * 0.9) {
            if (!g.boundingSphere) g.computeBoundingSphere();
            b.geo.boundingSphere = g.boundingSphere.clone(); b.geo.boundingBox = g.boundingBox.clone(); b.geo.name = `${g.name || 'town'}_lod${out.length}_bake`;
            out.push(b.geo);
          } else { b?.geo.dispose(); out.push(prev); }
          continue;
        }
        const flags = lv.permissive ? ['Prune', 'Permissive'] : ['Prune'];
        const run = (err) => { try { return S.simplifyWithAttributes(idx, pos, 3, attr, 5, [0.5, 0.5, 0.5, 1, 1], null, target, err, flags)[0]; } catch { return null; } };
        let res = run(lv.error);
        // 내장 소형본은 약 2,500면이라 목표 2,000면이 이미 원본의 절반보다 크다.
        // 이 경우 동일한 목표에 오차만 키운 3회의 재시도는 불필요하다.
        const retryMid = out.length === 1 && target < idx.length / 2;
        // 1 단계는 원본의 반 이하가 목표: UV 이음매가 많아 못 줄면(예: 시나몬 롤 전망대 52%) 오차 한도를 두 배로 한 번 더 — 더 작게 나온 쪽을 쓴다
        if (retryMid && res && res.length > idx.length / 2) { const r2 = run(lv.error * 2); if (r2 && r2.length && r2.length < res.length) res = r2; }
        // 그래도 반을 넘으면(12-14 정원 풍경 3차 장미 아치: 가는 덩굴 · 이음매가 많아 0.04 에서 51%) 네 배로 한 번 더 — 1 단계는 화면에서 작게 보일 때라 2 단계 오차(0.06 ~ 0.12)와 비슷하다
        if (retryMid && res && res.length > idx.length / 2) { const r2 = run(lv.error * 4); if (r2 && r2.length && r2.length < res.length) res = r2; }
        // 12-15 3차 Drive 고양이(털 결 · 이음매가 잘게 나뉜 치즈 줄무늬 아기 고양이 52%): 네 배로도 반을 넘으면 이음매를 넘어 줄이는 Permissive 로 한 번 더
        if (retryMid && res && res.length > idx.length / 2) { try { const r2 = S.simplifyWithAttributes(idx, pos, 3, attr, 5, [0.5, 0.5, 0.5, 1, 1], null, target, lv.error * 4, ['Prune', 'Permissive'])[0]; if (r2 && r2.length && r2.length < res.length) res = r2; } catch { /* 그대로 */ } }
        // 2 단계(원)도 목표(400)의 두 배를 넘으면 오차 한도를 두 배로 한 번 더(12-14 지면 2차: 소품 77 · 지면 장식 26 이 21:9 전체 보기에 다 들어와 2 단계 합이 예산을 넘음 —
        // 원 단계는 화면에서 수 픽셀이라 0.12 오차가 안 보인다). 더 작게 나온 쪽을 쓴다
        if (out.length === 2 && res && res.length > target * 2) { const r2 = run(lv.error * 2); if (r2 && r2.length && r2.length < res.length) res = r2; }
        if (!res || !res.length || res.length >= triCount(prev) * 3 * 0.9) { out.push(prev); continue; } // 거의 안 줄면 앞 단계 그대로
        const lg = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(g.attributes)) lg.setAttribute(k, a);
        lg.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(res) : res, 1));
        if (!g.boundingSphere) g.computeBoundingSphere();
        if (!g.boundingBox) g.computeBoundingBox();
        lg.boundingSphere = g.boundingSphere.clone(); lg.boundingBox = g.boundingBox.clone();
        lg.name = `${g.name || 'town'}_lod${out.length}`;
        out.push(lg);
      }
    }
    while (out.length < levels.length) out.push(out[out.length - 1]);
    LODS.set(g, out);
    out.forEach((x, k) => (sum[k] += triCount(x)));
  }
  return sum;
}

/** buildTownLODs 가 만든 단순한 판을 푼다 (단계 0 = 받은 도형은 disposeTownGLBs 가 푼다) */
export function disposeTownLODs(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const bm = BAKED.get([].concat(o.material)[0]);
    if (bm) { bm.dispose(); BAKED.delete([].concat(o.material)[0]); }
    const l = LODS.get(o.geometry);
    if (!l) return;
    for (const g of new Set(l.slice(1))) if (g !== l[0]) g.dispose();
    LODS.delete(o.geometry);
  });
}

/** 같은 정점·UV에 대응하는 인덱스만 허용한다. 색으로 구운 판은 스킨 가중치를 재사용할 수 없다. */
export function skinLevels(geometry) {
  return (LODS.get(geometry) || [geometry])
    .filter(g => g.attributes.position === geometry.attributes.position && g.index).slice(0, 3);
}

/** 단계 k 에 쓸 재질: 굽기 판이면 꼭짓점 색 재질, 아니면 받은 재질 */
const levelMaterial = (src, geo) => (geo.userData?.townBake && BAKED.get(src)) || src;

/**
 * 마을에 놓인 물체들(소품 · 바닥 교체 · 모양 교체 · 지면 장식 Group)을 예산 계획에 올린다.
 * 반환: { items, add(obj), remove(obj), update(cam, w, h, opts) → planTownLOD 결과 }. update 는 단계에 맞춰 도형(굽기 판은 재질도)을 바꾸고 안 그릴 것은 visible = false.
 * items[].meshes = [[메시, 단계별 도형, 단계별 재질]].
 * userData.minLevel(지면 장식 = 1): 그 단계부터 그린다 — 납작한 땅 조각은 받은 원본(9,000~10,000)과 1 단계(2,000~4,000)가 화면에서 차이가 안 난다.
 * remove(obj): 다시 지은 지면의 앞 장식처럼 장면에서 빠진 물체를 계획에서 뺀다.
 * (물체는 놓인 뒤 움직이지 않는다고 본다 — 자리 상자는 붙일 때 한 번 잰다)
 */
export function attachTownLOD(THREE, objs = []) {
  const items = [];
  const box = new THREE.Box3();
  let seq = 0; // 열쇠 번호: 빼고 다시 붙여도 겹치지 않게 늘기만 한다
  // haze(game/town_haze.js townHaze): 잠긴 땅 미리보기 물체 — 단계마다 재질(굽기 판의 꼭짓점 색 재질 포함)을 안개 복제로
  const add = (obj, haze = null) => {
    obj.updateWorldMatrix(true, true);
    const meshes = [], u = obj.userData || {}, min = u.src === 'glb' ? u.minLevel || 0 : 0;
    obj.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      // minLevel(지면 장식 1): 그 앞 단계도 minLevel 판으로 채워 단계 번호를 모두 같게 둔다 — 장식의 "2 단계" 가 다른 GLB 와 같은 원 단계,
      // 3 단계(비상)는 다 원 단계로 내려도 넘을 때만 (한 칸 당겨 세면 장식의 비상 판이 보통 화면에서 원 단계처럼 쓰인다)
      const l = LODS.get(o.geometry) || [o.geometry], from = Math.min(min, l.length - 1), ls = l.map((_, k) => l[Math.max(k, from)]);
      const src = o.material, base = hazeSource(src) || src; // 안개 복제면 받은 재질로 굽기 판 재질을 찾는다
      const ms = ls.map((x) => { const m = levelMaterial(base, x); return m === base ? src : haze ? haze.mat(m) : m; }); // 굽기 판은 꼭짓점 색 재질과 짝
      o.geometry = ls[0]; o.material = ms[0]; meshes.push([o, ls, ms]);
    });
    const depth = Math.max(1, ...meshes.map(([, l]) => l.length));
    const tris = [...Array(depth)].map((_, k) => meshes.reduce((n, [, l]) => n + triCount(l[Math.min(k, l.length - 1)]), 0));
    while (tris.length > 1 && tris[tris.length - 1] >= tris[tris.length - 2]) tris.pop(); // 줄지 않는 단계는 없는 셈
    box.setFromObject(obj);
    const i = seq++;
    const key = u.townProp || (u.townBase && `base:${u.townBase}`) || (u.townShape && `shape:${u.townShape}:${i}`) || (u.townGround && `ground:${u.townGround}:${i}`) || `obj:${i}`;
    const fixed = u.src !== 'glb'; // 코드 도형은 마을의 mergeStatic 이 합친다 → 고정 몫
    const it = { key, obj, meshes, tris: fixed ? [tris[0]] : tris, fixed, cur: 0, preview: !!u.preview, box: [box.min.x, box.max.x, box.min.y, box.max.y, box.min.z, box.max.z] };
    items.push(it);
    return it;
  };
  objs.forEach((o) => add(o)); // (forEach 의 번호가 haze 자리로 들어가지 않게)
  const remove = (obj) => {
    const k = items.findIndex((it) => it.obj === obj);
    if (k < 0) return false;
    items.splice(k, 1);
    return true;
  };
  return {
    items,
    add,
    remove,
    update(cam, w, h, opts) {
      const plan = planTownLOD(items, cam, w, h, opts);
      for (const it of items) {
        if (it.fixed) continue;
        const lv = plan.level[it.key];
        it.obj.visible = lv >= 0;
        if (lv < 0 || lv === it.cur) continue;
        for (const [m, l, ms] of it.meshes) { const k = Math.min(lv, l.length - 1); m.geometry = l[k]; m.material = ms[k]; }
        it.cur = lv;
      }
      return plan;
    },
  };
}
