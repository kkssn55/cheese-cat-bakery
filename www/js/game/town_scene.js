// 마을 섬 장면(12-15 아이소메트릭 · 땅 넓히기): 잔디 언덕 · 잠긴 땅 위 구름 · 땅마다 설계한 건물/소품(GLB) · 나무/소품(2D 스티커 판).
// 그리는 데이터는 data/town_plots.js, 땅 그림은 game/town_paint.js. 브라우저 전용.
import { PLATEAU, PLOTS, PLOT_GLB, PLOT_TREES, PLOT_BB, plotItems, propAt } from '../data/town_plots.js';
import { TOWN_HAMLET_GLB, TOWN_GROUND_GLB, TOWN_PROPS } from '../data/town_content.js';
import { preferModels, OUTSKIRTS } from '../data/town_scenery.js';
import { paintPlateau } from './town_paint.js';
import { buildTownGroundGLB } from './town_props.js';
import { buildTownBillboards } from './town_billboards.js';
import { TOWN_PITCH, TOWN_YAW, attachTownLOD } from './town_lod.js';

/** 땅 그림 그림자 자리: [x, z, 반폭, 반깊이, 높이] */
export function sceneShadows(owned, propIds = [], extra = [], glbList = plotItems(PLOT_GLB, owned)) {
  const out = [...extra];
  for (const [, id, x, z, , s] of glbList) { const d = TOWN_HAMLET_GLB[id] || TOWN_GROUND_GLB[id]; if (d) out.push([x, z, d.foot[0] * s / 2, d.foot[1] * s / 2, d.h * s]); }
  for (const [, , x, z, h] of plotItems(PLOT_TREES, owned)) out.push([x, z, h * 0.26, h * 0.18, h]);
  for (const id of propIds) { const p = TOWN_PROPS[id], at = propAt(id); if (at && p?.mount !== 'wall') out.push([at[0], at[1], (p.foot?.[0] || 1) / 2, (p.foot?.[1] || 1) / 2, p.h || 1]); }
  return out;
}

// 검사용 원본 32px/단위의 표본 밀도는 유지한다. GPU에 넘기는 지면만 긴 변 1024 이내로 줄인다.
export function mapTexture(src, limit = 1024) {
  const scale = Math.min(1, limit / Math.max(src.width, src.height));
  if (scale === 1) return src;
  const out = document.createElement('canvas');
  out.width = Math.round(src.width * scale); out.height = Math.round(src.height * scale);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, out.width, out.height);
  return out;
}

// 안쪽 정점은 평지와 정확히 공유하고 바깥 정점은 이웃 면과 공유한다.
// 남동쪽은 카메라 앞이라 최대로 물러나도 화면 아래까지, 북서쪽은 하늘이 보이는 능선까지만 잇는다.
function meadowSides(THREE, texture, keep) {
  const { x0, z0, x1, z1 } = PLATEAU;
  const corners = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
  const mat = keep(new THREE.MeshLambertMaterial({ map: texture }));
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return corners.map(([ax, az], k) => {
    const [bx, bz] = corners[(k + 1) % 4];
    const cols = k % 2 ? 20 : 32, rows = 10;
    const geo = keep(new THREE.PlaneGeometry(1, 1, cols, rows));
    const { position, uv } = geo.attributes;
    for (let i = 0; i <= cols; i++) {
      const t = i / cols, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      const dx = -6 + 38 * (px - x0) / (x1 - x0);
      const dz = -6 + 38 * (pz - z0) / (z1 - z0);
      for (let j = 0; j <= rows; j++) {
        const v = (j / rows) ** 1.55;
        const x = px + dx * v, z = pz + dz * v;
        const distance = Math.max(x0 - x, z0 - z, x - x1, z - z1, 0);
        const ridge = 1.8 + .8 * Math.sin(.29 * x + .13 * z) + .65 * Math.sin(.39 * z - .11 * x);
        const height = ridge * (1 - Math.exp(-.03 * distance ** 2));
        const index = j * (cols + 1) + i;
        position.setXYZ(index, x, height, z);
        uv.setXY(index, (x - x0) / (x1 - x0), (z1 - z) / (z1 - z0));
      }
    }
    geo.computeVertexNormals();
    const slope = new THREE.Mesh(geo, mat);
    slope.name = 'plateauSide';
    return slope;
  });
}

/**
 * @param map { owned, roads, cross, shadows } (town_paint paintPlateau 입력)
 * @param glbs 읽어 둔 GLB(town_props loadTownGLBs 의 glbs)
 * @returns { group, objects(GLB 복제 — LOD 예산에 넣는다, 미리보기 포함), billboards, preview: { objects, billboards }, clouds, update(time), dispose() }
 */
export function buildTownScene(THREE, map, glbs, { pitch = TOWN_PITCH, yaw = TOWN_YAW } = {}) {
  const group = new THREE.Group(); group.name = 'townScene'; group.userData.dyn = true;
  const disp = [];
  const keep = (o) => (disp.push(o), o);
  const P = PLATEAU, W = P.x1 - P.x0, D = P.z1 - P.z0;
  // 같은 들판 원본을 길과 구역을 칠하기 전에 한 번만 축소한다. 새 다운로드가 없다.
  let meadow;
  const paint = paintPlateau(map, 1215, src => { meadow = keep(new THREE.CanvasTexture(mapTexture(src, 512))); });
  const topTex = keep(new THREE.CanvasTexture(mapTexture(paint)));
  topTex.colorSpace = THREE.SRGBColorSpace; topTex.anisotropy = 8;
  const topGeo = keep(new THREE.PlaneGeometry(W, D)); topGeo.rotateX(-Math.PI / 2);
  const top = new THREE.Mesh(topGeo, keep(new THREE.MeshLambertMaterial({ map: topTex })));
  top.position.set((P.x0 + P.x1) / 2, 0, (P.z0 + P.z1) / 2); top.name = 'plateauTop'; group.add(top);
  const slopes = meadowSides(THREE, meadow, keep);
  group.add(...slopes);

  // 땅마다 설계한 GLB
  const objects = [];
  const glbGroup = new THREE.Group(); glbGroup.name = 'plotGLB'; group.add(glbGroup);
  let deco = 0;
  const distant = new Map();
  const source = [...plotItems(PLOT_TREES, map.owned), ...(map.bbList || plotItems(PLOT_BB, map.owned))];
  const local = preferModels(source, glbs);
  const planned = map.glbList || plotItems(PLOT_GLB, map.owned);
  for (const [i, [zone, id, x, z, rot, s, flip]] of [...planned, ...local.models].entries()) {
    const o = buildTownGroundGLB(THREE, id, glbs, x, z, rot, s);
    if (!o && zone != null && map.deferredIds?.has(id)) distant.set(i, planned[i]);
    if (o) o.userData.glbId = id;
    if (o && i >= planned.length) o.userData.fromSticker = true;
    if (o && zone == null && flip === true) o.scale.x *= -1; // 꾸미기 '뒤집기'(좌우 거울) — 땅 설계 GLB 의 7번째 값은 조건 글자(cond)라 장식만 본다
    // 구역 없는 것 = 내가 놓은 장식(data/town_deco.js decoGLBList, 놓은 순서): 꾸미기 모드가 골라 옮길 수 있게 합치지 않는다
    if (o && zone == null) Object.assign(o.userData, { dyn: true, decoIdx: deco });
    if (zone == null) deco++;
    if (o) { glbGroup.add(o); objects.push(o); }
  }
  // 나중에 불러온 내 땅의 물건은 안개를 씌우지 않는다. 같은 자리에 두 번 세우지 않는다.
  function fillDistant() {
    const fresh = [];
    for (const [i, [, id, x, z, rot, size]] of distant) {
      if (!glbs.has(id)) continue;
      const o = buildTownGroundGLB(THREE, id, glbs, x, z, rot, size);
      if (!o) continue;
      o.userData.glbId = id;
      glbGroup.add(o); objects.push(o); fresh.push(o);
      distant.delete(i);
    }
    return fresh;
  }
  // 검수된 지형과 나무도 같은 LOD 예산과 폐기 수명에 둔다.
  // 언덕의 실제 윗면에만 심는다. 모델이 누락된 경우 빈 하늘에 나무가 떠 있지 않는다.
  const hills = [...slopes], ray = new THREE.Raycaster();
  ray.ray.direction.set(0, -1, 0);
  for (const [id, x, z, rotation, size, y, wide = 1, high = 1] of OUTSKIRTS) {
    const o = buildTownGroundGLB(THREE, id, glbs, x, z, rotation, size);
    if (!o) continue;
    if (y == null) {
      ray.ray.origin.set(x, 20, z);
      const surface = ray.intersectObjects(hills, true)[0];
      if (!surface) continue;
      o.position.y = surface.point.y;
    } else {
      o.position.y = y;
      o.scale.x *= wide; o.scale.y *= high;
      // 화면에는 1단계부터 그리므로, 심을 높이도 같은 지형에서 잰다.
      // 원본 메시를 바꾸지 않고 충돌용 복제의 도형만 표시 단계에 맞춘다.
      const surface = o.clone(true);
      attachTownLOD(THREE, [surface]);
      hills.push(surface);
    }
    Object.assign(o.userData, { glbId: id, outskirts: true });
    glbGroup.add(o); objects.push(o);
  }
  const bbList = local.flat.map(([, name, x, z, h]) => [name, x, z, h]);
  const billboards = typeof document !== 'undefined' ? buildTownBillboards(THREE, bbList, pitch, yaw) : null;
  if (billboards) group.add(billboards.group);

  // 잠긴 땅 미리보기(12-17 검수 '잠긴 땅이 넓은 빈 잔디'): 그 땅을 막 샀을 때 서는 건물 · 나무 · 소품(data/town_plots.js plotPreview)을
  // 안개 빛으로 흐리게 세운다(game/town_haze.js). 땅 그림도 그 땅의 길 · 바닥 · 꽃밭을 그리고 그 위를 안개로 덮는다(town_paint lockedHaze).
  // map.preview = { glb, bb, haze } — haze 는 마을 층(game/town_layer.js)의 안개 재질 묶음(LOD 굽기 판과 같이 쓴다)
  //   GLB 는 마을을 먼저 보인 뒤 받는다(game/town_layer.js loadPreview) → fillPreview() 가 그때 받은 것만 마저 세운다(이미 선 자리는 건너뜀)
  const locked = preferModels(map.preview?.bb || [], glbs);
  const pv = map.preview && { ...map.preview, glb: [...(map.preview.glb || []), ...locked.models], bb: locked.flat };
  const previewObjs = [], pvDone = new Set();
  let previewBB = null, pg = null;
  const fillPreview = () => {
    const fresh = [];
    if (!pg) return fresh;
    (pv.glb || []).forEach(([, id, x, z, rot, s], i) => {
      if (pvDone.has(i)) return;
      const o = buildTownGroundGLB(THREE, id, glbs, x, z, rot, s);
      if (!o) return;
      pvDone.add(i);
      Object.assign(o.userData, { glbId: id, preview: true });
      pv.haze?.apply(o);
      pg.add(o); previewObjs.push(o); fresh.push(o);
    });
    return fresh;
  };
  if (pv) {
    pg = new THREE.Group(); pg.name = 'plotPreview'; group.add(pg);
    objects.push(...fillPreview());
    if (typeof document !== 'undefined' && pv.bb?.length) {
      previewBB = buildTownBillboards(THREE, pv.bb.map(([, name, x, z, h]) => [name, x, z, h]), pitch, yaw, { haze: true });
      pg.add(previewBB.group);
    }
  }
  // (예전: 잠긴 땅 위 카메라를 보는 구름 판 InstancedMesh — 같은 구름 판이 화면에 수십 번 되풀이돼 뺐다. puffs 는 비워 둔다)
  const puffs = [], clouds = null;
  const update = () => {};
  return {
    group, objects, fillDistant, billboards, clouds, puffs, paint, shadows: map.shadows || [], preview: { objects: previewObjs, billboards: previewBB, fill: fillPreview, rows: pv?.glb || [], ids: [...new Set((pv?.glb || []).map((e) => e[1]))] },
    update,
    dispose() { group.removeFromParent(); billboards?.dispose(); previewBB?.dispose(); disp.forEach((d) => d.dispose()); },
  };
}
