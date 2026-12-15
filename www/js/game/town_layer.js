// 마을 화면(ui/town.js, 마을 브랜치)에 구역 콘텐츠를 붙이는 한 곳. 통합 때 ui/town.js 는 이 파일만 부른다.
//   구역 단계 소품 93종(data/town_content.js TOWN_PROPS) + 구역 바닥 교체(TOWN_BASE: 밀밭 플롯 · 베이커리 건물 외관 · 우유 가게(잡화점 자리) · 마을 분수)
//   + 모양 교체(TOWN_SHAPES: 마을 가로수 · 광장 빵 가로등 — 마을이 되풀이해 그리는 코드 도형을 GLB 복제본으로, layer.shape())
//   바닥 교체가 GLB 이면 그 건물 벽에 맞춘 소품은 TOWN_BASE[id].glbProps 자리로 옮긴다(베이커리 창가 꽃 상자 → 땅 화단).
//   + 3D 슬롯 읽기(assets/models/town.json 의 ready → town_<id>.glb, meshopt 압축 포함)를 한 번에 만든다.
//   + 화면 삼각형 예산(town_lod.js): layer.update(cam, w, h) 를 그리기 전에 부르면 화면 밖 소품은 안 그리고(뷰 컬링),
//     카메라 중심에서 먼 GLB 부터 단순한 판(LOD 2,000 · 400)으로 바꿔 이 층을 95,000(화면 12만 − 마을 코드 도형 몫 25,000) 안에 둔다.
//   + 지면(game/town_ground.js): layer.ground(map, scene) — 한 가지 색 땅 · 구역 판 · 길 상자 대신 잔디 결 · 색 얼룩 · 돌길/흙길 · 구역 포장 · 꽃밭 · 풀숲 · 나무 그늘.
//     그 위에 지면 장식 GLB(TOWN_GROUND_GLB: 자갈 돌길 조각 · 들풀 꽃 패치 · 둥근 꽃밭, data/town_ground.js GROUND_ACCENTS 자리)를 지면 묶음 안
//     'townGroundGLB' 묶음으로 얹는다 — 화면 예산(LOD 1 단계부터)에 같이 들고, GLB 가 없으면 그 자리는 코드 잔디 그대로.
// 연결 순서 · 코드는 docs/merge-checklist-v07.md 6.3. 세이브를 바꾸지 않는다(지금 상태 S 에서 계산만).
import { TOWN_ZONE_IDS, TOWN_BASE, TOWN_SHAPES, TOWN_GROUND_GLB, TOWN_HAMLET_GLB, zoneProps, zoneBase, zoneInfo, zoneOpen } from '../data/town_content.js';
import { groundAccentsShown, hamletShown } from '../data/town_ground.js';
import { townPropKit, loadTownGLBs, buildTownProps, buildTownBase, buildTownShape, buildTownGroundGLB, disposeTownGLBs } from './town_props.js';
import { attachTownLOD } from './town_lod.js';
import { buildTownGround, collectGroundBoxes } from './town_ground.js';
import { buildTownBillboards } from './town_billboards.js';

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
export async function createTownLayer(THREE, S, { mat, base = 'assets/models/', lean = false, maxTex = 0, url = null, slim = false } = {}) {
  // lean: 지금 상태 S 에서 그릴 GLB 만 받는다(구역 소품 · 바닥 교체 · 모양 교체 · 지금 깔 지면 장식 · 이웃 동네) — 마을 화면이 쓴다
  const only = lean ? new Set([...TOWN_ZONE_IDS.flatMap((z) => [...zoneProps(S, z), ...zoneBase(S, z)]), ...Object.keys(TOWN_SHAPES),
    ...groundAccentsShown(S).map(([id]) => id), ...hamletShown(S).map(([id]) => id)]) : null;
  const loaded = await loadTownGLBs(THREE, { base, only, maxTex, url, slim });
  const kit = townPropKit(THREE, mat ? { mat } : {});
  const ids = TOWN_ZONE_IDS.flatMap((z) => zoneProps(S, z));
  // 바닥 교체부터: GLB 건물이면 그 건물에 맞춘 소품 자리(glbProps)로 소품을 짓는다
  const baseObjs = Object.fromEntries(Object.keys(TOWN_BASE).map((id) => [id, null]));
  for (const z of TOWN_ZONE_IDS) for (const id of zoneBase(S, z)) baseObjs[id] = buildTownBase(THREE, id, loaded.glbs);
  const over = Object.assign({}, ...Object.entries(baseObjs).filter(([, o]) => o).map(([id]) => TOWN_BASE[id].glbProps || {}));
  const { group, src } = buildTownProps(THREE, kit, ids, loaded.glbs, over);
  group.name = 'townProps';
  for (const [id, o] of Object.entries(baseObjs)) src[id] = o ? 'glb' : 'code';
  for (const id of Object.keys(TOWN_SHAPES)) src[id] = loaded.glbs.has(id) ? 'glb' : 'code';
  for (const id of Object.keys(TOWN_GROUND_GLB)) src[id] = loaded.glbs.has(id) ? 'glb' : 'none'; // 지면 장식은 코드 대체가 없다
  for (const id of Object.keys(TOWN_HAMLET_GLB)) src[id] = loaded.glbs.has(id) ? 'glb' : 'none'; // 마을 밖 이웃 동네도
  const lod = attachTownLOD(THREE, [...group.children, ...Object.values(baseObjs).filter(Boolean)]);
  let gone = false, ground = null;
  const accents = []; // 지금 지면에 얹은 장식 GLB (다시 지을 때 예산 계획에서 뺀다)
  let billboards = null;
  const dropGround = () => { for (const o of accents.splice(0)) lod.remove(o); billboards?.dispose(); billboards = null; ground?.dispose(); ground = null; };
  return {
    props: group, base: baseObjs, ids, src, loaded: loaded.loaded, failed: loaded.failed, skipped: loaded.skipped, lods: loaded.lods,
    useCode: (id) => (TOWN_SHAPES[id] ? !loaded.glbs.has(id) : !baseObjs[id]),
    shape: (id, x, z, s = 1, rot = 0) => {
      const o = gone ? null : buildTownShape(THREE, id, loaded.glbs, x, z, s, rot);
      if (o) lod.add(o);
      return o;
    },
    update: (cam, w, h, opts) => lod.update(cam, w, h, opts),
    ground: (map, root) => {
      if (gone) return null;
      dropGround();
      ground = buildTownGround(THREE, map, { boxes: root ? collectGroundBoxes(THREE, root) : [] });
      const acc = new THREE.Group(); acc.name = 'townGroundGLB';
      const accentIds = [];
      for (const [id, x, z, rot, s] of groundAccentsShown(S)) {
        const o = buildTownGroundGLB(THREE, id, loaded.glbs, x, z, rot, s);
        if (!o) continue;
        acc.add(o); accents.push(o); accentIds.push(id);
      }
      // 마을 밖 이웃 동네(동 · 서쪽 들판, 가게 단계 연동) — accents 목록에 같이 넣어 LOD · 다시 짓기를 함께 탄다
      const ham = new THREE.Group(); ham.name = 'townHamletGLB';
      const hamletIds = [];
      for (const [id, x, z, rot, s] of hamletShown(S)) {
        const o = buildTownGroundGLB(THREE, id, loaded.glbs, x, z, rot, s);
        if (!o) continue;
        ham.add(o); accents.push(o); hamletIds.push(id);
      }
      ground.group.add(acc); ground.group.add(ham); // 이웃 동네는 지면 장식 묶음 옆(같은 지면 묶음 안 — 다시 짓기/풀기를 같이 탄다)
      for (const o of accents) lod.add(o);
      ground.accents = acc; ground.accentIds = accentIds; ground.hamlet = ham; ground.hamletIds = hamletIds;
      // 파스텔 스티커 마을 빌보드(나무 · 꽃 · 놀이기구 · 골목 가게 — 2D 판, 이웃 동네 띠 남쪽 끝). 브라우저에서만(그림을 읽는다)
      if (typeof document !== 'undefined') { billboards = buildTownBillboards(THREE); ground.group.add(billboards.group); ground.billboards = billboards; }
      return ground;
    },
    lod,
    info: (z) => zoneInfo(S, z),
    open: (z) => zoneOpen(S, z),
    dispose() { if (gone) return; gone = true; dropGround(); kit.dispose(); disposeTownGLBs(loaded.glbs); },
  };
}
