// 마을 화면 ↔ 꾸미기 편집기(ui/deco_edit.js) 어댑터(12-15). 마을 화면(ui/town.js)이 열어 둔 마을 객체 t 에서 편집기 어댑터를 만든다.
// ui/town.js 는 마을 비주얼 재작업 브랜치가 고치는 중이라 이 PR 은 그 파일을 건드리지 않는다. 그 브랜치가 머지된 뒤 붙이는 법(약 15줄):
//
//   import { townDecoHost, decoTownGLBs } from './deco_town.js';
//   import { enterDecoEdit, exitDecoEdit, decoEditFrame, decoEditing } from './deco_edit.js';
//   import { decoRenderList } from '../core/deco.js';
//   ① 꾸미기 버튼(3D 마을에서만):
//        h('button', { class: 'town-deco-btn', id: 'town-deco', onTap: () => startDeco(t) }, '꾸미기')
//        function startDeco(t) {
//          if (t.mode !== 'webgl' || t.loading) return toast('3D 마을에서 꾸밀 수 있어요');
//          select(t, null);
//          enterDecoEdit(townDecoHost(t, { THREE, glbObj: (id, s) => t.layer?.glbObj(id, s), land: plotLand(S), groundY: 0, onExit: (ch) => ch && rebuild(t, null) }));
//        }
//   ② loop(): 그리기 직전 decoEditFrame()
//   ③ closeTown(): 맨 앞에서 if (decoEditing()) exitDecoEdit(false)   // 닫으면 편집은 버린다(완료한 것만 남는다)
//   ④ 장식 그리기: 땅 설계 GLB 목록 끝에 decoRenderList(S) 를 이어 붙여 세우고, 세운 물체에 obj.userData.decoUid = uid
//      (town_layer.js 의 plotGLBList 가 data/town_deco.js decoGLBList 대신 이것을 쓰면 된다 — uid 로 편집기가 물체를 찾는다)
//      미리 읽을 GLB 는 decoTownGLBs() (카탈로그 전체 슬롯)
//   ⑤ 땅: 땅 조각 PLOTS 와 PLOT_GLB · PLOT_TREES 로 plotLand(S) = landFromPlots(...)  ← 아래 도우미
//   편집 중 포인터는 편집기가 capture 로 먼저 받아 막으므로 bindInput · tapAt 은 고칠 필요 없다.
import { VIEW } from '../game/layout.js';
import { project, unproject, pinchCam, clampPan, PITCH } from '../data/town.js';
import { decoGLBs } from '../core/deco.js';

/**
 * 마을 객체 t → 편집기 어댑터.
 * t: { root, scene, cam: { cx, cz, zoom }, goal?, vel? } (ui/town.js 의 열린 마을)
 * opt: { THREE, glbObj(id, s), land?, groundY?, onExit?(changed), view?, pitch? }
 */
export function townDecoHost(t, { THREE, glbObj, land, groundY = 0, onExit, view = VIEW, pitch = PITCH } = {}) {
  const W = view.w, H = view.h;
  const stop = () => { t.goal = null; if (t.vel) t.vel.x = t.vel.z = 0; };
  return {
    root: t.root, THREE, scene: t.scene, view: { w: W, h: H }, land, groundY,
    toGround: (sx, sy) => unproject(sx, sy, t.cam, W, H, groundY, pitch),
    toScreen: (x, y, z) => project(x, y, z, t.cam, W, H, pitch),
    /** 화면을 (dx, dy) px 끌었을 때: 손가락 아래 땅이 따라오게 카메라를 반대로 민다 */
    panBy: (dx, dy) => {
      stop();
      const a = unproject(0, 0, t.cam, W, H, groundY, pitch), b = unproject(dx, dy, t.cam, W, H, groundY, pitch);
      const c = clampPan(t.cam.cx - (b.x - a.x), t.cam.cz - (b.z - a.z), W, H, t.cam.zoom, pitch);
      t.cam.cx = c.cx; t.cam.cz = c.cz;
    },
    /** 화면 (mx, my) 를 고정점으로 k 배 확대 */
    zoomBy: (k, mx = W / 2, my = H / 2) => {
      stop();
      const anchor = unproject(mx, my, t.cam, W, H, groundY, pitch);
      const c = pinchCam(t.cam, t.cam.zoom, 1, k, anchor, mx, my, W, H, pitch);
      t.cam.cx = c.cx; t.cam.cz = c.cz; t.cam.zoom = c.zoom; if ('zoomTo' in t) t.zoomTo = c.zoom;
    },
    makeObj: (glb, s) => glbObj?.(glb, s) || null,
    objOf: (uid) => { let hit = null; t.scene.traverse((o) => { if (!hit && o.userData?.decoUid === uid) hit = o; }); return hit; },
    onExit,
  };
}

/** 카탈로그 전체가 쓰는 GLB 슬롯(마을이 미리 읽을 목록) */
export const decoTownGLBs = decoGLBs;

/**
 * 땅 조각 → 편집기 땅. plots: { id: [x0, z0, x1, z1] }, owned: 가진 땅 id 목록,
 * glbs: [[zone, glb, x, z, rot, s], …](땅 설계 GLB — 크기 s 로 반지름 0.9 s), trees: [[zone, id, x, z], …](반지름 0.8), road?: (x, z, m) => bool
 */
export function landFromPlots(plots, owned, { glbs = [], trees = [], road = null } = {}) {
  const on = (zone) => !zone || owned.includes(zone);
  return {
    rects: owned.map((id) => plots[id]).filter(Boolean),
    blockers: glbs.filter(([z]) => on(z)).map(([, , x, z, , s = 1]) => [x, z, 0.9 * s]).concat(trees.filter(([z]) => on(z)).map(([, , x, z]) => [x, z, 0.8])),
    road,
  };
}
