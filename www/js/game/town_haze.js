// 잠긴 땅 안개(12-17 검수): 잠긴 땅 미리보기 물체(GLB · 2D 나무 판)를 안개 빛으로 흐리게 그리는 재질.
// 받은 재질을 복제해 조각 셰이더 끝에서 화면 색을 안개 색으로 섞는다(땅 그림 game/town_paint.js 의 안개와 같은 색 · 같은 세기).
// 복제는 받은 재질마다 하나(같은 GLB 여러 채가 재질 하나를 나눠 쓴다) — 마을 층(game/town_layer.js)이 끝날 때 dispose 로 푼다.

/** 안개 색(sRGB 0~1) · 세기 — 땅 그림 안개(town_paint HAZE_RGB · HAZE_A)와 맞춘다 */
export const HAZE_RGB = [0.925, 0.953, 0.918];
export const HAZE_MIX = 0.5;

const own = (m, k) => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null);
/** 재질 하나에 안개 셰이더를 붙인다(그 재질의 원래 onBeforeCompile — 나무 흔들림 등 — 은 먼저 부른다) */
export function hazeShader(mat, prev = own(mat, 'onBeforeCompile'), prevKey = own(mat, 'customProgramCacheKey')?.call(mat) || '') {
  const [r, g, b] = HAZE_RGB.map((v) => v.toFixed(3));
  mat.onBeforeCompile = (sh, renderer) => {
    if (typeof prev === 'function') prev.call(mat, sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(${r}, ${g}, ${b}), ${HAZE_MIX.toFixed(3)});`);
  };
  mat.customProgramCacheKey = () => `${prevKey}|townHaze`;
  mat.userData = { ...mat.userData, townHaze: true };
  return mat;
}

/** 안개 복제 → 받은 재질(LOD 가 굽기 판 재질을 찾을 때) */
const SRC = new WeakMap();
export const hazeSource = (m) => SRC.get(m) || null;

/** 받은 재질 → 안개 복제(재질마다 하나) */
export function townHaze() {
  const made = new Map();
  const one = (m) => {
    if (!m || m.userData?.townHaze) return m;
    let h = made.get(m);
    if (!h) {
      h = hazeShader(m.clone(), own(m, 'onBeforeCompile'), own(m, 'customProgramCacheKey')?.call(m) || '');
      SRC.set(h, m); made.set(m, h);
    }
    return h;
  };
  const mat = (m) => (Array.isArray(m) ? m.map(one) : one(m));
  return {
    mat,
    /** 물체 아래 메시 재질을 전부 안개 복제로 */
    apply(obj) { obj.traverse((o) => { if (o.isMesh) o.material = mat(o.material); }); return obj; },
    dispose() { for (const h of made.values()) h.dispose(); made.clear(); },
    get size() { return made.size; },
  };
}
