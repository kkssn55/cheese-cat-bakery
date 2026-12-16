// 마을 섬 장면(12-15 아이소메트릭 · 땅 넓히기): 잔디 섬(윗면 그림 + 흙 옆면) · 잠긴 땅 위 구름 · 땅마다 설계한 건물/소품(GLB) · 나무/소품(2D 스티커 판).
// 그리는 데이터는 data/town_plots.js, 땅 그림은 game/town_paint.js. 브라우저 전용.
import { PLATEAU, PLOTS, PLOT_GLB, PLOT_TREES, PLOT_BB, plotItems, propAt } from '../data/town_plots.js';
import { TOWN_HAMLET_GLB, TOWN_GROUND_GLB, TOWN_PROPS } from '../data/town_content.js';
import { paintPlateau, paintCliff } from './town_paint.js';
import { buildTownGroundGLB } from './town_props.js';
import { buildTownBillboards } from './town_billboards.js';
import { TOWN_PITCH, TOWN_YAW } from './town_lod.js';

/** 땅 그림 그림자 자리: [x, z, 반폭, 반깊이, 높이] */
export function sceneShadows(owned, propIds = [], extra = [], glbList = plotItems(PLOT_GLB, owned)) {
  const out = [...extra];
  for (const [, id, x, z, , s] of glbList) { const d = TOWN_HAMLET_GLB[id] || TOWN_GROUND_GLB[id]; if (d) out.push([x, z, d.foot[0] * s / 2, d.foot[1] * s / 2, d.h * s]); }
  for (const [, , x, z, h] of plotItems(PLOT_TREES, owned)) out.push([x, z, h * 0.26, h * 0.18, h]);
  for (const id of propIds) { const p = TOWN_PROPS[id], at = propAt(id); if (at && p?.mount !== 'wall') out.push([at[0], at[1], (p.foot?.[0] || 1) / 2, (p.foot?.[1] || 1) / 2, p.h || 1]); }
  return out;
}

/**
 * @param map { owned, roads, cross, shadows } (town_paint paintPlateau 입력)
 * @param glbs 읽어 둔 GLB(town_props loadTownGLBs 의 glbs)
 * @returns { group, objects(GLB 복제 — LOD 예산에 넣는다), billboards, clouds, update(time), dispose() }
 */
export function buildTownScene(THREE, map, glbs, { pitch = TOWN_PITCH, yaw = TOWN_YAW } = {}) {
  const group = new THREE.Group(); group.name = 'townScene'; group.userData.dyn = true;
  const disp = [];
  const keep = (o) => (disp.push(o), o);
  const P = PLATEAU, W = P.x1 - P.x0, D = P.z1 - P.z0;
  // 섬 윗면(그림 한 장)
  const paint = paintPlateau(map), topTex = keep(new THREE.CanvasTexture(paint));
  topTex.colorSpace = THREE.SRGBColorSpace; topTex.anisotropy = 8;
  const topGeo = keep(new THREE.PlaneGeometry(W, D)); topGeo.rotateX(-Math.PI / 2);
  const top = new THREE.Mesh(topGeo, keep(new THREE.MeshLambertMaterial({ map: topTex })));
  top.position.set((P.x0 + P.x1) / 2, 0, (P.z0 + P.z1) / 2); top.name = 'plateauTop'; group.add(top);
  // 옆면(흙 · 잔디 입술): 동 · 서 · 남 · 북
  const cliffTex = keep(new THREE.CanvasTexture(paintCliff())); cliffTex.colorSpace = THREE.SRGBColorSpace; cliffTex.wrapS = THREE.RepeatWrapping;
  const side = (len, x, z, ry) => {
    const t = cliffTex.clone(); t.repeat.set(len / 6, 1); t.needsUpdate = true; keep(t);
    const geo = keep(new THREE.PlaneGeometry(len, P.h)), m = new THREE.Mesh(geo, keep(new THREE.MeshLambertMaterial({ map: t })));
    m.position.set(x, -P.h / 2, z); m.rotation.y = ry; m.name = 'plateauSide'; group.add(m);
  };
  side(W, (P.x0 + P.x1) / 2, P.z1, 0); side(D, P.x1, (P.z0 + P.z1) / 2, Math.PI / 2);
  side(W, (P.x0 + P.x1) / 2, P.z0, Math.PI); side(D, P.x0, (P.z0 + P.z1) / 2, -Math.PI / 2);

  // 땅마다 설계한 GLB
  const objects = [];
  const glbGroup = new THREE.Group(); glbGroup.name = 'plotGLB'; group.add(glbGroup);
  let deco = 0;
  for (const [zone, id, x, z, rot, s, flip] of map.glbList || plotItems(PLOT_GLB, map.owned)) {
    const o = buildTownGroundGLB(THREE, id, glbs, x, z, rot, s);
    if (o) o.userData.glbId = id;
    if (o && zone == null && flip === true) o.scale.x *= -1; // 꾸미기 '뒤집기'(좌우 거울) — 땅 설계 GLB 의 7번째 값은 조건 글자(cond)라 장식만 본다
    // 구역 없는 것 = 내가 놓은 장식(data/town_deco.js decoGLBList, 놓은 순서): 꾸미기 모드가 골라 옮길 수 있게 합치지 않는다
    if (o && zone == null) Object.assign(o.userData, { dyn: true, decoIdx: deco });
    if (zone == null) deco++;
    if (o) { glbGroup.add(o); objects.push(o); }
  }
  // 2D 나무 · 소품
  const bbList = [...plotItems(PLOT_TREES, map.owned), ...(map.bbList || plotItems(PLOT_BB, map.owned))].map(([, name, x, z, h]) => [name, x, z, h]);
  const billboards = typeof document !== 'undefined' ? buildTownBillboards(THREE, bbList, pitch, yaw) : null;
  if (billboards) group.add(billboards.group);

  // 잠긴 땅은 땅 그림(town_paint lockedHedge: 풀숲 띠 + 옅은 안개)으로만 덮는다 — 같은 구름 판을 화면에 수십 번 되풀이하지 않게(12-15 합격 기준 f).
  // (예전: 카메라를 보는 구름 판 InstancedMesh. puffs 는 비워 둔다)
  const puffs = [], clouds = null;
  const update = () => {};
  return {
    group, objects, billboards, clouds, puffs, paint, shadows: map.shadows || [],
    update,
    dispose() { group.removeFromParent(); billboards?.dispose(); disp.forEach((d) => d.dispose()); },
  };
}
