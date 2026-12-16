// 마을 화면(ui/town.js, 마을 브랜치)에 구역 콘텐츠를 붙이는 한 곳. 통합 때 ui/town.js 는 이 파일만 부른다.
//   구역 단계 소품 93종(data/town_content.js TOWN_PROPS) + 구역 바닥 교체(TOWN_BASE: 밀밭 플롯 · 베이커리 건물 외관 · 우유 가게(잡화점 자리) · 마을 분수)
//   + 모양 교체(TOWN_SHAPES: 마을 가로수 · 광장 빵 가로등 — 마을이 되풀이해 그리는 코드 도형을 GLB 복제본으로, layer.shape())
//   바닥 교체가 GLB 이면 그 건물 벽에 맞춘 소품은 TOWN_BASE[id].glbProps 자리로 옮긴다(베이커리 창가 꽃 상자 → 땅 화단).
//   + 3D 슬롯 읽기(assets/models/town.json 의 ready → town_<id>.glb, meshopt 압축 포함)를 한 번에 만든다.
//   + 화면 삼각형 예산(town_lod.js): layer.update(cam, w, h) 를 그리기 전에 부르면 화면 밖 소품은 안 그리고(뷰 컬링),
//     카메라 중심에서 먼 GLB 부터 단순한 판(LOD 2,000 · 400)으로 바꿔 이 층을 95,000(화면 12만 − 마을 코드 도형 몫 25,000) 안에 둔다.
//   + 지면(12-15 아이소메트릭 섬 · 땅 넓히기): layer.ground(map) → game/town_scene.js — 섬 땅 그림 한 장(game/town_paint.js) + 절벽 +
//     땅 설계 GLB(data/town_plots.js) · 2D 나무. 땅 설계 GLB 는 화면 예산(LOD)에 같이 든다.
// 연결 순서 · 코드는 docs/merge-checklist-v07.md 6.3. 세이브를 바꾸지 않는다(지금 상태 S 에서 계산만).
import { TOWN_ZONE_IDS, TOWN_BASE, TOWN_SHAPES, TOWN_GROUND_GLB, TOWN_HAMLET_GLB, zoneProps, shownProps, zoneBase, zoneInfo, zoneOpen, zoneStage, zoneStageIfOpen } from '../data/town_content.js';
import { plotGLBState, plotBBState, plotPreview, lockedPlots, PROP_AT } from '../data/town_plots.js';
import { landOwned } from '../data/town_land.js';
import { townPropKit, loadTownGLBs, buildTownProps, buildTownBase, buildTownShape, buildTownGroundGLB, disposeTownGLBs } from './town_props.js';
import { attachTownLOD, townBoxVisible } from './town_lod.js';
import { WALK_CATS } from './town_cats.js';
import { SCENERY_MODELS, PROP_REPLACEMENTS } from '../data/town_scenery.js';
import { buildTownScene, sceneShadows } from './town_scene.js';
import { townHaze } from './town_haze.js';
import { catalog, decoGLBList, DECO_BY_ID, TOWN_SHOPS, shopOpen } from '../data/town_deco.js';
import { townChunks, zoneQueue } from './town_chunks.js';
import { rivalOpen, rivalNeighbor } from '../core/rival_event.js';

/**
 * @param THREE three.js 모듈
 * @param S 게임 상태 (읽기만)
 * @param opts.mat 마을 재질 함수(ui/town.js makeKit 의 kit.mat) — 주면 소품이 마을과 재질을 같이 써서 draw call 이 덜 는다
 * @param opts.base 모델 폴더 (기본 assets/models/)
 * @returns {Promise<{
 *   props: import('three').Group, base: Record<string, import('three').Group|null>, useCode: (id: string) => boolean,
 *   shape: (id: string, x: number, z: number, s?: number, rot?: number) => import('three').Group|null,
 *   ids: string[], src: Record<string, 'glb'|'code'>, loaded: string[], failed: [string, string][],
 *   info: (zoneId: string) => object, open: (zoneId: string) => boolean, dispose: () => void,
 *   update: (cam: {cx: number, cz: number, zoom: number}, w: number, h: number) => object, lods: Record<string, number[]>,
 *   ground: (map: object, root?: import('three').Object3D) => { group: import('three').Group, tris: number, paths: object, accents: import('three').Group, accentIds: string[] } | null }>}
 *   base[id] 는 GLB 가 있고 지금 보이는 바닥 교체만 Group, 나머지는 null. useCode(id) 가 true 면 마을이 원래 코드 도형을 그린다.
 *   shape(id, x, z, s) 는 모양 교체(가로수 · 빵 가로등) GLB 를 그 자리 · 크기에 맞춘 복제본, GLB 가 없으면 null(마을이 코드 도형). 자원은 dispose 가 푼다.
 *   update(cam, w, h) 는 마을 카메라(ui/town.js t.cam, 화면 VIEW.w × VIEW.h)로 그릴 것 · 단계를 정하고 { tris, full, visible, culled, dropped, byLevel } 를 준다
 *   (바닥 교체 · 모양 교체도 같이 센다 — 마을이 scene 에 더한 뒤 놓인 자리 그대로).
 *   ground(map, root) 는 마을 지면 묶음을 짓는다: map = { town, zones, nodes, roads, roadW, roadX, roadZ, pond } (data/town.js 값 그대로),
 *   root = 나무 · 건물을 다 그린 장면(합치기 mergeStatic 전) — 나무 그늘 · 건물 둘레 그림자 자리를 뽑는다. 다시 부르면 앞 것을 풀고 새로 짓고, dispose 가 같이 푼다.
 *   반환의 accents 는 group 안 지면 장식 GLB 묶음(지금 열린 구역 · 구역 사이 잔디 자리만, accentIds = 깔린 슬롯 id), tris 는 코드 지면만(장식은 update 예산이 센다).
 */
const ownedOf = (S) => TOWN_ZONE_IDS.filter((z) => landOwned(S, z));
/** 마지막으로 받은 마을 GLB 목록(createTownLayer) — 바닥 교체 건물(우유 가게 · 분수)이 정말 서는지 안다 */
let shownGLB = null;
/** 지금 세울 땅 설계 GLB · 2D 소품 목록. has: 받은 GLB 목록 — 주면 바닥 교체 건물이 GLB 로 설 때만 대체 건물(우유 키오스크 · 정원 분수)을 치운다 */
export const plotState = (S, has = shownGLB) => {
  const plazaStage = zoneStage(S, 'plaza'), shopsStage = zoneStage(S, 'shops');
  const st = { shopLv: S.shopLv || 1, plazaStage, shopsStage, stages: Object.fromEntries(TOWN_ZONE_IDS.map((z) => [z, zoneStage(S, z)])) };
  st.rival = rivalOpen() || rivalNeighbor(S); // 라이벌 이벤트 기간 · 엔딩 뒤(마롱이 이웃)에는 마카롱 살롱 가판
  st.openShops = TOWN_SHOPS.filter((sh) => shopOpen(S, sh.id)).map((sh) => sh.id); // 상점가 가게는 마을 레벨로 연다(data/town_deco.js)
  return has ? { ...st, milkShop: shopsStage >= 1 && has.has('shops_milk_shop'), fountain: plazaStage >= 1 && has.has('plaza_fountain') } : st;
};
/** 그릴 GLB: 땅 설계 + 내가 놓은 장식(data/town_deco.js) */
export const plotGLBList = (S, has = shownGLB) => [...plotGLBState(ownedOf(S), plotState(S, has)), ...decoGLBList(S)];
/** 잠긴 땅 미리보기(data/town_plots.js plotPreview): 잠긴 땅마다 막 샀을 때 서는 GLB · 2D 나무/소품 — 안개 너머로 흐리게 선다 */
export const plotPreviewState = (S, has = shownGLB) => plotPreview(lockedPlots(ownedOf(S)), plotState(S, has), (z) => (TOWN_ZONE_IDS.includes(z) ? zoneStageIfOpen(S, z) : 0));
/** 보관함 장식도 미리 읽어 둔다(꾸미기 모드에서 바로 놓아 볼 수 있게) */
export const decoInvGLB = (S) => Object.keys(S.deco?.inv || {}).map((id) => DECO_BY_ID[id]?.glb).filter(Boolean);
/** 걷는 것(수레)에 쓰는 GLB */
export const WALKER_GLB = { cart: 'hamlet_bread_bicycle' };

/** 새로 연 마을의 기본 장식 첫 줄만 준비한다. 타이틀·가게에서는 호출하지 않는다. */
export const starterDecorGLB = () => catalog()
  .filter(d => d.cat === 'decor' && d.line === 'base' && d.gold)
  .sort((a, b) => a.gold - b.gold).slice(0, 4).map(d => d.glb);

// 첫 화면에서 보이는 물체, 보관함 첫 줄과 바로 고르는 기본 장식만 받는다.
// 잠긴 땅과 다른 탭은 사용자가 볼 때 소형본 또는 기기 캐시에서 읽는다.
// 방문 경로 양 끝(문 앞·저장된 카메라)에 조금이라도 걸치는 모형은 첫 프레임에 있어야 한다.
// 배치된 내 물건은 편집 인덱스를 유지하므로 화면 밖에서도 최초 묶음으로 둔다.
export function inEntryView([zone, id, x, z, , s = 1], views) {
  if (zone == null || !views?.length) return true;
  const spec = TOWN_HAMLET_GLB[id] || TOWN_GROUND_GLB[id];
  if (!spec) return true;
  const r = Math.hypot(...spec.foot) * s / 2 + 1;
  const bounds = [x - r, x + r, -1, spec.h * s + 1, z - r, z + r];
  return views.some(v => townBoxVisible(bounds, v));
}

export function entryModels(S, views) {
  return new Set([
    ...shownProps(TOWN_ZONE_IDS.flatMap(z => zoneProps(S, z))),
    ...TOWN_ZONE_IDS.flatMap(z => zoneBase(S, z)), ...Object.keys(TOWN_SHAPES),
    ...plotGLBList(S, new Set()).filter(row => inEntryView(row, views)).map(([, id]) => id), ...decoInvGLB(S).slice(0, 6),
    ...starterDecorGLB(), ...WALK_CATS, ...(landOwned(S, 'farm') ? [WALKER_GLB.cart] : []), ...SCENERY_MODELS,
    ...plotBBState(ownedOf(S), plotState(S, new Set())).map(a => PROP_REPLACEMENTS[a[1]]).filter(Boolean),
  ]);
}

// 기기에 이미 들어 있는 소형본도 같은 모델이다. 화면에 필요한 물체를 줄이지 않고
// 움직이는 손님과 주 건물, 카메라 가까이 크게 보이는 물체부터 고해상도 팩을 쓴다.
// 지난 접속에서 다른 구역을 열어 둔 경우에도 이번 해상도 예산은 같다.
export const DETAIL_LIMIT = 10;
export function entryDetail(S, views) {
  const visible = entryModels(S, views);
  const selected = new Set([...WALK_CATS, ...Object.keys(TOWN_BASE), WALKER_GLB.cart].filter(id => visible.has(id)));
  const rank = new Map();
  for (const [, id, x, z, , scale = 1] of plotGLBList(S, new Set())) {
    if (!visible.has(id) || selected.has(id)) continue;
    const model = TOWN_HAMLET_GLB[id] || TOWN_GROUND_GLB[id];
    if (!model) continue;
    const size = Math.max(model.h, ...model.foot) * scale;
    const distance = Math.min(...views.map(v => Math.hypot(x - v.cx, z - v.cz) / v.hh));
    const score = size / (1 + distance * distance);
    if (score > (rank.get(id) || 0)) rank.set(id, score);
  }
  for (const [id] of [...rank].sort((a, b) => b[1] - a[1])) {
    if (selected.size >= DETAIL_LIMIT) break;
    selected.add(id);
  }
  return selected;
}

export async function createTownLayer(THREE, S, { mat, base = 'assets/models/', lean = false, maxTex = 0, url = null, slim = false, retained = null, views } = {}) {
  const only = lean ? entryModels(S, views) : null;
  const later = lean && views ? plotGLBList(S, new Set()).filter(row => !only.has(row[1])) : [];
  if (only && retained) for (const id of retained.glbs.keys()) only.delete(id);
  const loaded = await loadTownGLBs(THREE, { base, only, maxTex, url, slim, manifest: retained?.manifest });
  // 같은 WebGL 장면의 재배치에서만 이미 디코딩한 모델을 인계한다. 장면을 닫으면 모두 해제한다.
  if (retained) {
    for (const [id, scene] of retained.glbs) {
      loaded.glbs.set(id, scene);
      loaded.loaded.push(id);
    }
    loaded.skipped = loaded.skipped.filter(id => !loaded.glbs.has(id));
    Object.assign(loaded.lods, retained.lods);
  }
  shownGLB = new Set(loaded.glbs.keys());
  const kit = townPropKit(THREE, mat ? { mat } : {});
  // 12-15 재설계: 코드 도형 소품(상자 · 원기둥 — '찰흙')은 그리지 않고 GLB 소품만 단계대로 선다
  const ids = shownProps(TOWN_ZONE_IDS.flatMap((z) => zoneProps(S, z))).filter((id) => loaded.glbs.has(id)); // 갈아 끼운 앞 단계 소품은 빼고
  // 바닥 교체부터: GLB 건물이면 그 건물에 맞춘 소품 자리(glbProps)로 소품을 짓는다
  const baseObjs = Object.fromEntries(Object.keys(TOWN_BASE).map((id) => [id, null]));
  for (const z of TOWN_ZONE_IDS) for (const id of zoneBase(S, z)) baseObjs[id] = buildTownBase(THREE, id, loaded.glbs);
  const over = Object.assign({}, ...Object.entries(baseObjs).filter(([, o]) => o).map(([id]) => TOWN_BASE[id].glbProps || {}));
  // 땅 설계(군집 배치)가 정한 소품 자리가 기준: 바닥 교체 GLB 의 높이 보정(dy)만 그대로 둔다
  for (const [id, [x, z, rot]] of Object.entries(PROP_AT)) over[id] = { ...over[id], at: [x, z], rot };
  const { group, src } = buildTownProps(THREE, kit, ids, loaded.glbs, over);
  group.name = 'townProps';
  for (const [id, o] of Object.entries(baseObjs)) src[id] = o ? 'glb' : 'code';
  for (const id of Object.keys(TOWN_SHAPES)) src[id] = loaded.glbs.has(id) ? 'glb' : 'code';
  for (const id of Object.keys(TOWN_GROUND_GLB)) src[id] = loaded.glbs.has(id) ? 'glb' : 'none'; // 지면 장식은 코드 대체가 없다
  for (const id of Object.keys(TOWN_HAMLET_GLB)) src[id] = loaded.glbs.has(id) ? 'glb' : 'none'; // 마을 밖 이웃 동네도
  const lod = attachTownLOD(THREE, [...group.children, ...Object.values(baseObjs).filter(Boolean)]);
  const haze = townHaze(); // 잠긴 땅 미리보기 안개 재질(받은 재질마다 하나 — 지면을 다시 지어도 같은 것을 쓴다)
  let gone = false, ground = null;
  const chunks = townChunks({
    has: id => loaded.glbs.has(id), disposed: () => gone,
    load: async ids => {
      const more = await loadTownGLBs(THREE, { base, only: new Set(ids), maxTex, url, slim, manifest: loaded.manifest });
      if (gone) return disposeTownGLBs(more.glbs);
      for (const [id, g] of more.glbs) loaded.glbs.set(id, g);
      Object.assign(loaded.lods, more.lods);
    },
  });
  const accents = []; // 지금 지면에 얹은 장식 GLB (다시 지을 때 예산 계획에서 뺀다)
  const dropGround = () => { for (const o of accents.splice(0)) lod.remove(o); ground?.dispose(); ground = null; };
  return {
    props: group, base: baseObjs, ids, src, loaded: loaded.loaded, failed: loaded.failed, skipped: loaded.skipped, lods: loaded.lods,
    useCode: (id) => (TOWN_SHAPES[id] ? !loaded.glbs.has(id) : !baseObjs[id]),
    shape: (id, x, z, s = 1, rot = 0) => {
      const o = gone ? null : buildTownShape(THREE, id, loaded.glbs, x, z, s, rot);
      if (o) lod.add(o);
      return o;
    },
    update: (cam, w, h, opts) => lod.update(cam, w, h, opts),
    /** 꾸미기: 아직 안 읽은 장식 GLB 를 더 읽는다(사기 전에 놓아 보기). 읽은 id 목록 */
    loadExtra: chunks.pick,
    /** 화면 밖 내 땅과 잠긴 땅을 카메라에 가까운 구역부터 받는다. */
    loadPreview: async (camera = () => ({ cx: 0, cz: 0 })) => {
      if (gone || !ground?.preview) return 0;
      const g0 = ground;
      const rows = g0.preview.rows;
      const order = zoneQueue(later, rows, camera);
      const ids = [...later, ...rows].map(row => row[1]);
      let previews = 0;
      await chunks.preview(ids, () => ground === g0, () => {
        for (const o of g0.fillDistant()) { accents.push(o); lod.add(o); }
        const fresh = g0.preview.fill();
        for (const o of fresh) { accents.push(o); lod.add(o, haze); }
        previews += fresh.length;
        return fresh.length;
      }, order);
      return previews;
    },
    /** GLB 하나를 원점에 세운 복제(없으면 null) — 걷는 수레 등 */
    glbObj: (id, s = 1) => (gone ? null : buildTownGroundGLB(THREE, id, loaded.glbs, 0, 0, 0, s)),
    ground: (map) => {
      if (gone) return null;
      dropGround();
      // 12-15 아이소메트릭 · 땅 넓히기: 잔디 섬 + 땅마다 설계한 건물 · 나무 · 소품, 잠긴 땅은 구름(game/town_scene.js)
      const pv = plotPreviewState(S), locked = lockedPlots(ownedOf(S));
      ground = buildTownScene(THREE, { ...map, deferredIds: new Set(later.map(row => row[1])), owned: ownedOf(S), glbList: plotGLBList(S), bbList: plotBBState(ownedOf(S), plotState(S)),
        preview: { ...pv, haze }, shadows: [...(map.shadows || []), ...sceneShadows(locked, [], [], pv.glb)] }, loaded.glbs);
      for (const o of ground.objects) { accents.push(o); lod.add(o, o.userData.preview ? haze : null); }
      return ground;
    },
    lod,
    info: (z) => zoneInfo(S, z),
    open: (z) => zoneOpen(S, z),
    dispose({ retain = false } = {}) {
      if (gone) return;
      gone = true;
      dropGround(); haze.dispose(); kit.dispose();
      if (retain) return loaded;
      disposeTownGLBs(loaded.glbs);
    },
  };
}
