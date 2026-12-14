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
// - 3 단계(비상, 12-14 정원 풍경 4차): 2 단계(원)도 목표 400 의 1.5 배를 넘는 잎 · 꽃잎 덩어리만, UV · 노멀 이음매를 넘는 접기를 허용(Permissive)한 판.
//   텍스처가 조금 찢어지므로 다 원 단계로 내려도 예산을 넘는 화면(지면 장식 74곳이 다 들어오는 19.5:9 · 21:9 줌 1 전체 보기)의 가장 먼 것에만 쓰인다 —
//   4:3 · 16:9 · 줌 1.9 화면은 2 단계까지로 예산 안이라 3 단계가 안 쓰인다(town_content.test "화면 예산 실측"). 숨기는 것보다 낫다.
// - 순수 계산(planTownLOD)은 three 없이 돈다(tools/town_content.test). 도형 교체는 attachTownLOD 가 한다.

export const TOWN_SCREEN_BUDGET = 120000;
export const TOWN_CODE_RESERVE = 25000;
export const TOWN_LAYER_BUDGET = TOWN_SCREEN_BUDGET - TOWN_CODE_RESERVE;
export const TOWN_LOD_LEVELS = [{ tris: Infinity }, { tris: 2000, error: 0.02 }, { tris: 400, error: 0.06 }, { tris: 400, error: 0.12, permissive: true }];
export const TOWN_PITCH = (55 * Math.PI) / 180;
export const TOWN_VIEW_UNITS = 22;

/** 카메라(cx, cz, zoom)와 화면(w × h px)에서 보이는 넓이: 화면 가운데 기준 가로 ±hw, 세로 ±hh (월드 단위) */
export function townView(cam, w, h, { pitch = TOWN_PITCH, viewUnits = TOWN_VIEW_UNITS } = {}) {
  const hh = viewUnits / (2 * (cam.zoom || 1));
  return { cx: cam.cx, cz: cam.cz, hw: hh * (w / h), hh, s: Math.sin(pitch), c: Math.cos(pitch) };
}

/** 월드 상자 box = [x0, x1, y0, y1, z0, z1] 가 화면에 걸치는가 (직교: 화면 y = (Z − cz)·sin − Y·cos) */
export function townBoxVisible(box, v) {
  const [x0, x1, y0, y1, z0, z1] = box;
  if (x1 - v.cx < -v.hw || x0 - v.cx > v.hw) return false;
  const top = (z0 - v.cz) * v.s - y1 * v.c, bottom = (z1 - v.cz) * v.s - y0 * v.c;
  return !(bottom < -v.hh || top > v.hh);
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
  const far = vis.slice().sort((a, b) => d(b) - d(a) || (a.key < b.key ? -1 : 1)); // 먼 것부터 (같으면 이름순 — 프레임마다 같은 결과)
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
  for (const m of meshes) {
    const g = m.geometry;
    if (LODS.has(g)) { LODS.get(g).forEach((x, k) => (sum[k] += triCount(x))); continue; }
    const out = [g];
    if (S && g.index && g.attributes.position && (g.groups?.length || 0) <= 1) {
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
        // 비상 단계는 2 단계가 목표의 1.5 배 안이면 만들지 않는다(앞 단계 그대로 = 계획에서 없는 셈)
        if (lv.permissive && triCount(prev) * 3 <= target * 1.5) { out.push(prev); continue; }
        const flags = lv.permissive ? ['Prune', 'Permissive'] : ['Prune'];
        const run = (err) => { try { return S.simplifyWithAttributes(idx, pos, 3, attr, 5, [0.5, 0.5, 0.5, 1, 1], null, target, err, flags)[0]; } catch { return null; } };
        let res = run(lv.error);
        // 1 단계는 원본의 반 이하가 목표: UV 이음매가 많아 못 줄면(예: 시나몬 롤 전망대 52%) 오차 한도를 두 배로 한 번 더 — 더 작게 나온 쪽을 쓴다
        if (out.length === 1 && res && res.length > triCount(g) * 3 * 0.5) { const r2 = run(lv.error * 2); if (r2 && r2.length && r2.length < res.length) res = r2; }
        // 그래도 반을 넘으면(12-14 정원 풍경 3차 장미 아치: 가는 덩굴 · 이음매가 많아 0.04 에서 51%) 네 배로 한 번 더 — 1 단계는 화면에서 작게 보일 때라 2 단계 오차(0.06 ~ 0.12)와 비슷하다
        if (out.length === 1 && res && res.length > triCount(g) * 3 * 0.5) { const r2 = run(lv.error * 4); if (r2 && r2.length && r2.length < res.length) res = r2; }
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
    const l = o.isMesh && LODS.get(o.geometry);
    if (!l) return;
    for (const g of new Set(l.slice(1))) if (g !== l[0]) g.dispose();
    LODS.delete(o.geometry);
  });
}

/**
 * 마을에 놓인 물체들(소품 · 바닥 교체 · 모양 교체 · 지면 장식 Group)을 예산 계획에 올린다.
 * 반환: { items, add(obj), remove(obj), update(cam, w, h, opts) → planTownLOD 결과 }. update 는 단계에 맞춰 도형을 바꾸고 안 그릴 것은 visible = false.
 * userData.minLevel(지면 장식 = 1): 그 단계부터 그린다 — 납작한 땅 조각은 받은 원본(9,000~10,000)과 1 단계(2,000~4,000)가 화면에서 차이가 안 난다.
 * remove(obj): 다시 지은 지면의 앞 장식처럼 장면에서 빠진 물체를 계획에서 뺀다.
 * (물체는 놓인 뒤 움직이지 않는다고 본다 — 자리 상자는 붙일 때 한 번 잰다)
 */
export function attachTownLOD(THREE, objs = []) {
  const items = [];
  const box = new THREE.Box3();
  let seq = 0; // 열쇠 번호: 빼고 다시 붙여도 겹치지 않게 늘기만 한다
  const add = (obj) => {
    obj.updateWorldMatrix(true, true);
    const meshes = [], u = obj.userData || {}, min = u.src === 'glb' ? u.minLevel || 0 : 0;
    obj.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      // minLevel(지면 장식 1): 그 앞 단계도 minLevel 판으로 채워 단계 번호를 모두 같게 둔다 — 장식의 "2 단계" 가 다른 GLB 와 같은 원 단계,
      // 3 단계(비상)는 다 원 단계로 내려도 넘을 때만 (한 칸 당겨 세면 장식의 비상 판이 보통 화면에서 원 단계처럼 쓰인다)
      const l = LODS.get(o.geometry) || [o.geometry], from = Math.min(min, l.length - 1), ls = l.map((_, k) => l[Math.max(k, from)]);
      o.geometry = ls[0]; meshes.push([o, ls]);
    });
    const depth = Math.max(1, ...meshes.map(([, l]) => l.length));
    const tris = [...Array(depth)].map((_, k) => meshes.reduce((n, [, l]) => n + triCount(l[Math.min(k, l.length - 1)]), 0));
    while (tris.length > 1 && tris[tris.length - 1] >= tris[tris.length - 2]) tris.pop(); // 줄지 않는 단계는 없는 셈
    box.setFromObject(obj);
    const i = seq++;
    const key = u.townProp || (u.townBase && `base:${u.townBase}`) || (u.townShape && `shape:${u.townShape}:${i}`) || (u.townGround && `ground:${u.townGround}:${i}`) || `obj:${i}`;
    const fixed = u.src !== 'glb'; // 코드 도형은 마을의 mergeStatic 이 합친다 → 고정 몫
    const it = { key, obj, meshes, tris: fixed ? [tris[0]] : tris, fixed, cur: 0, box: [box.min.x, box.max.x, box.min.y, box.max.y, box.min.z, box.max.z] };
    items.push(it);
    return it;
  };
  objs.forEach(add);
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
        for (const [m, l] of it.meshes) m.geometry = l[Math.min(lv, l.length - 1)];
        it.cur = lv;
      }
      return plan;
    },
  };
}
