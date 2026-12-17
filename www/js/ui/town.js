// 마을 탑뷰 화면: 베이커리 문을 열고 나가면 작은 마을이 3D 로 내려다보인다.
//
// - 직교 카메라가 남쪽 위에서 비스듬히(data/town.js 의 PITCH) 내려다본다. 2D 베이커리 화면과 같은 '살짝 위에서 보는' 각도.
// - 드래그(마우스 · 터치)로 패닝, 손을 떼면 관성. 카메라 중심은 clampPan 으로 마을 밖으로 못 나간다.
// - 탭과 드래그는 '움직인 거리 + 누른 시간'으로 가른다(isTap). 드래그 끝에 손을 떼도 구역이 눌리지 않는다.
// - 구역을 탭하면 카메라가 그쪽으로 미끄러지고 안내 카드가 뜬다. 카드의 버튼이 기존 창(상점 · 놀이 · 이웃…)을 연다.
// - 마을이 열려 있는 동안 2D 베이커리는 그리지 않는다(경제 시뮬레이션은 계속). 닫으면 three.js 자원을 모두 해제한다.
// - WebGL 이 없으면 같은 투영으로 2D 캔버스에 간단히 그린다.
import { stageScale, clientPoint } from '../platform/viewport.js';
import { S, saveState } from '../core/state.js';
import { VIEW } from '../game/layout.js';
import { zoneOpen, zoneSign, townPropFile } from '../data/town_content.js';
import { createTownLayer, plotGLBList, entryDetail, WALKER_GLB } from '../game/town_layer.js';
import { STICKER_DIR, stickerManifest } from '../game/stickers.js';
import { sceneShadows } from '../game/town_scene.js';
import { landOwned, landState, buyLand, LAND } from '../data/town_land.js';
import { TOWN_LAYER_BUDGET, townView } from '../game/town_lod.js';
import { walkRig, walkSkin, WALK_CATS, updateWalk } from '../game/town_cats.js';
import { walkGrid, resolveWalkers, faceMotion } from '../game/town_paths.js';
import { blockers, townLevel, nextUnlocks, TOWN_SHOPS, shopOpen, LEVEL_XP, GOAL_XP, ZONE_DONE, takeMoved100Note } from '../data/town_deco.js';
import { emit } from '../core/bus.js';
import * as M from '../data/meta.js';
import { missionState, passClaimable } from '../game/meta.js';
import { ownedBox, SHOP_TAG_AT, RIVAL_STALL_AT } from '../data/town_plots.js';
import { ensureTownPack } from '../game/town_pack.js';
import { rectsHit } from '../game/bubbles.js';
import { zoneTagParts, zoneTagClass, zoneCardStatus } from './town_sign.js';
import { enterEdit, exitEdit, reattachEdit, editTap, editDragTo, editHit, editLongPress, placeTools, openDecoShop, checkLevelUp } from './town_edit.js';
import { CUSTOMERS } from '../data/customers.js';
import { dayState } from '../game/daynight.js';
import { sfx } from '../core/sfx.js';
import { coinsPerTick } from '../core/idle.js';
import { grant, dayKey } from '../game/meta.js';
import { TOWN_WALK, remainingGifts, walkReward } from '../data/town_walk.js';
import { h, $, walletAmount } from './dom.js';
import {
  TOWN, PITCH, YAW, ZOOM_MIN, ZOOM_MAX, ZONES, NODES, ORIGINS, LEISURE, ROADS, ROAD_W, ROAD_X, ROAD_Z, MAIN_NODES, SPURS, mainRoadLine, southRoadLine,
  townFrame, townDensity, zoneById, zoneAt, zoneFraming, route, clampPan, project, unproject, viewSpan, isTap, pinchCam, dragDelta, cameraPos, walkerFlip, screenDX,
} from '../data/town.js';
import { toast, openCards, openHire, openUpgrade, closeLive, modal } from './ui.js';
import { openShop, openExpand, openEvents, openMini } from './meta_ui.js';
import { openSocial } from './social_ui.js';
import { rivalLive } from './rival_ui.js';
import { rivalNeighbor, currentRivalEvent } from '../core/rival_event.js';

const EXITS = ['west', 'east', 'southEnd', 'station', 'homes'];
const LABEL_Y = 3.2;         // 이름표를 띄우는 높이
let cur = null;              // 열려 있는 마을

export const townOpen = () => !!cur;
/** 테스트 · 디버그용 상태 */
/** 측정용: 보이는 텍스처 크기 목록(큰 것부터) */
export const texList = () => { if (!cur?.scene) return null; const m = new Map(); cur.scene.traverse((o) => { if ((!o.isMesh && !o.isSprite) || !o.visible) return; for (const mt of [].concat(o.material || [])) for (const [k, v] of Object.entries(mt)) if (v?.isTexture && v.image?.width) m.set(v, `${v.image.width}x${v.image.height} ${k} ${o.name || o.parent?.name || ''}`); }); return [...m.values()].sort((a, b) => parseInt(b) - parseInt(a)).join('\n'); };
export const townState = () => cur && {
  camSettled: !cur.goal && cur.cam.zoom === cur.zoomTo && !cur.vel.x && !cur.vel.z,
  mode: cur.mode, cam: { ...cur.cam }, selected: cur.selected?.id || null, walkers: cur.walkers.length,
  visible: cur.walkers.filter((w) => w.vis).length, frames: cur.frames, drags: cur.drags, taps: cur.taps, pinches: cur.pinches,
  walkTris: cur.walkTris || 0, tris: cur.renderer?.info.render.triangles ?? 0,
  calls: cur.renderer?.info.render.calls ?? 0, glbs: cur.layer?.loaded.length ?? 0, skipped: cur.layer?.skipped.length ?? 0, loading: !!cur.loading, ms: +(cur.cost / Math.max(1, cur.frames)).toFixed(2),
  density: cur.density, openMs: cur.openMs, timings: { ...cur.timings }, sky: cur.scene?.background?.isTexture ? cur.lightKey : null,
  models: cur.ground?.objects?.length || 0, outskirts: cur.ground?.objects?.filter(o => o.userData.outskirts).length || 0,
  preview: cur.previewGLB || 0, previewReady: cur.mode !== 'webgl' || !!cur.previewReady, pack: cur.pack ? { ...cur.pack.stats } : null, gpu: cur.renderer ? gpuInfo(cur) : null,
  gifts: (cur.gifts || []).map((g) => ({ id: g.id, x: g.x, z: g.z, ...(cur.cam && project(g.x, 0.8, g.z, cur.cam, VIEW.w, VIEW.h)) })),
  neighbor: ((w) => (w ? { x: +w.x.toFixed(2), z: +w.z.toFixed(2), vis: w.vis } : null))(cur.walkers.find((w) => w.kind === 'neighbor')), // 이웃 마롱(엔딩 뒤)
  // 걷는 것마다: 화면 자리 · 그림 · 원래 보는 쪽 · 지금 좌우 배율 · 3D 몸이면 바라보는 각(검수: 가는 쪽과 보는 쪽이 같은가 — tools/town_walkers_e2e.mjs)
  movers: cur.walkers.map((w, i) => [w, i]).filter(([w]) => w.vis && w.mesh).map(([w, i]) => ({ i, kind: w.kind, sticker: w.sticker || null, face: w.faceKnown ? w.face : null, state: w.state,
    sx: w.sprite ? Math.sign(w.sprite.scale.x) : null, dir: +w.dir.toFixed(3), tdir: +w.tdir.toFixed(3), yaw3d: w.body3d ? w.mesh.rotation.y : null,
    rig: w.body3d && { id: w.body3d.skin.id, bones: w.body3d.j.bones.length,
      ears: w.body3d.j.ears.map(b => b.rotation.z), tail: w.body3d.j.tail.map(b => b.rotation.y),
      legs: w.body3d.j.legs.map(b => b.rotation.x), lod: w.body3d.level, tris: w.body3d.mesh.geometry.index.count / 3,
      carrying: w.breadMesh.visible, updates: w.body3d.updates, skipped: w.body3d.skipped, culled: w.body3d.culled },
    wx: w.x, wz: w.z, vs: +screenDX(w.vx || 0, w.vz || 0).toFixed(3), right: w.right ?? null,
    ...(cur.cam && project(w.x, 0, w.z, cur.cam, VIEW.w, VIEW.h)) })),
  decos: (S.deco?.placed || []).map((q) => ({ id: q.id, ...(cur.cam && project(q.x, 0.3, q.z, cur.cam, VIEW.w, VIEW.h)) })), // 놓인 장식의 화면 자리(테스트)
};

/** 테스트 · 검수용: 꾸미기 모드 상태 — 놓을 자리 격자가 장면에 붙어 있나 · 고른 것(고스트)이 장면에 있나 */
export const townEditInfo = () => cur?.edit && { grid: !!cur.edit.grid?.parent, gridShown: !!cur.edit.grid?.visible, sel: cur.edit.sel?.id || null, selInScene: !!cur.edit.sel?.obj?.parent, rebuilt: cur.rebuilt || 0, busy: !!cur.rebuilding };
/** 테스트 · 검수용: 잠긴 땅 미리보기 — 선 GLB 수 · 그중 안개 재질 아닌 메시 수 · 미리보기 2D 판 수 · 미리보기 물체가 선 땅 */
export const townPreviewInfo = () => {
  const g = cur?.ground?.preview;
  if (!g) return null;
  let meshes = 0, plain = 0;
  for (const o of g.objects) o.traverse((m) => { if (m.isMesh && m.visible !== false) { meshes++; if (![].concat(m.material).every((x) => x?.userData?.townHaze)) plain++; } });
  const bb = g.billboards?.group.children.reduce((n, m) => n + (m.userData.count || 0), 0) || 0;
  const bbPlain = g.billboards?.group.children.filter((m) => !m.material?.userData?.townHaze).length || 0;
  return { ready: !!cur.previewReady, glb: g.objects.length, meshes, plain, bb, bbPlain, at: g.objects.map((o) => [+o.position.x.toFixed(2), +o.position.z.toFixed(2)]) };
};
/** 테스트 · 검수용: 지금 장면에 선 놓인 장식(decoIdx) — 번호 · 장식 id · 자리 */
export const townDecoObjs = () => { const out = []; cur?.scene?.traverse((o) => { if (Number.isInteger(o.userData.decoIdx) && o.parent && o.visible) out.push({ i: o.userData.decoIdx, x: +o.position.x.toFixed(2), z: +o.position.z.toFixed(2) }); }); return out.sort((a, b) => a.i - b.i); };
/** 검수용 이동도 손가락으로 닿을 수 있는 범위만 허용한다. */
export const townLook = (cx, cz, zoom = 1) => {
  if (!cur || ![cx, cz, zoom].every(Number.isFinite)) return;
  cur.goal = null;
  cur.vel.x = cur.vel.z = 0;
  cur.zoomTo = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  Object.assign(cur.cam, clampPan(cx, cz, VIEW.w, VIEW.h, cur.zoomTo, panBox()), { zoom: cur.zoomTo });
};

/**
 * 검수용(12-15 합격 기준 g): 내 땅 조각마다 맨 잔디 비율 — 땅 그림에서 8 px 칸 안이 모두 풀색(꽃 · 길 · 바닥 · 그림자 없음)이면 맨 잔디.
 * 건물 · 소품 바닥(그림자 타원) 밑은 빼고 센다.
 */
export async function townBare() {
  const cv = cur?.ground?.paint;
  if (!cv) return null;
  const { PLATEAU, PLOTS } = await import('../data/town_plots.js');
  const { PAINT_PX } = await import('../game/town_paint.js');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, W = cv.width;
  const grass = (i) => { const r = d[i], g = d[i + 1], b = d[i + 2]; return g > r + 15 && g > b + 25 && g - b < 120; };
  const out = {};
  for (const [id, [x0, z0, x1, z1]] of Object.entries(PLOTS)) {
    if (!landOwned(S, id) && !(id === 'bakery' && landOwned(S, 'front'))) continue;
    let bare = 0, all = 0;
    for (let py = (z0 - PLATEAU.z0) * PAINT_PX; py < (z1 - PLATEAU.z0) * PAINT_PX - 8; py += 8) for (let px = (x0 - PLATEAU.x0) * PAINT_PX; px < (x1 - PLATEAU.x0) * PAINT_PX - 8; px += 8) {
      const wx = PLATEAU.x0 + (px + 4) / PAINT_PX, wz = PLATEAU.z0 + (py + 4) / PAINT_PX;
      if (cur.ground.shadows.some(([ax, az, rx, rz]) => ((ax - wx) / rx) ** 2 + ((az - wz) / rz) ** 2 < 1)) continue; // 건물 · 물체가 덮은 자리
      all++;
      let ok = true;
      for (let y = 0; y < 8 && ok; y += 2) for (let x = 0; x < 8 && ok; x += 2) ok = grass(((Math.round(py) + y) * W + Math.round(px) + x) * 4);
      if (ok) bare++;
    }
    out[id] = +(bare / all).toFixed(3);
  }
  return out;
}

/** 검수용: 땅 설계 GLB 의 실제 높이 · 자리(크기 위계 · 나무/건물 비율 검사) */
export function townSizes() {
  if (!cur?.ground || !THREE) return null;
  const b = new THREE.Box3(), v = new THREE.Vector3();
  return cur.ground.objects.map((o) => { b.setFromObject(o); b.getSize(v); return { id: o.userData.glbId, x: +o.position.x.toFixed(2), z: +o.position.z.toFixed(2), h: +v.y.toFixed(2) }; });
}

export const zoneUnlocked = (z) => zoneOpen(S, z.id); // 잠금 판정은 data/town_content.js 한곳(구역 콘텐츠와 같은 값)

/** 마을 열기. from = 'door'(가게 문으로 나옴) | 'menu' */
/**
 * HUD 메뉴 '마을 꾸미기': 마을을 열고 그 위에 마을 꾸미기 상점(#104 town_edit)을 띄운다.
 * 예전에는 #100 상점(ui/deco_shop.js)을 열어, 거기서 산 장식은 마을에 놓을 수 없었다(같은 S.deco 키, 다른 카탈로그).
 */
export function openTownDecoShop() {
  const opening = openTown('menu'); // cur 는 동기로 정해진다(첫 await 전)
  const t = cur;
  openDecoShop('today', (id) => startEdit(t, id));
  return opening;
}

/** 지난번 마을을 닫을 때의 구도 { cx, cz, zoom } — 앱을 켜 둔 동안만 기억한다(세이브에는 넣지 않는다) */
let lastView = null;
/** 첫 구도를 화면 위쪽으로 올리는 거리(월드 단위, 줌 1 에서 약 96 무대 px) */
const FIRST_LIFT = 3.6;
/** 테스트용: 기억한 구도 / 지우기 */
export const townLastView = () => lastView && { ...lastView };
export const forgetTownView = () => { lastView = null; };

/**
 * 진입 동선(회귀 목록 '마을 진입/복귀 동선'):
 *  - 'door'(가게 문): 가게 문 앞에서 시작해 지난번 구도(없으면 첫 구도)로 걸어 나가듯 물러난다.
 *  - 'menu'(메뉴 · 꾸미기 상점): 문을 거치지 않았으니 지난번 구도(없으면 첫 구도)에서 바로 연다.
 */
export async function openTown(from = 'door', { flat = false } = {}) {
  if (cur?.closing) cur.finish();
  if (cur) return cur;
  closeLive();
  const front = zoneById('front');
  const door = { cx: front.at[0], cz: front.at[1] - 1.5, zoom: 1.9 };
  // 첫 구도: 12-17 QA '최초 구도에서 가게 지붕이 잘린다' — 지붕 위 간판이 화면 위 끝에 걸렸다(640 · 852 · 1280).
  // 화면 위쪽(월드 -x · -z 대각선)으로 3.6 만큼 올려 지붕 · 간판이 상단 바 아래로 다 들어오게 한다(아래의 빈 잔디가 그만큼 줄어든다)
  const goal = lastView ? { ...lastView } : { cx: front.at[0] + 5 - FIRST_LIFT, cz: front.at[1] - 0.5 - FIRST_LIFT, zoom: 1 };
  const t = {
    t0: performance.now(), timings: {}, openMs: 0, from: from === 'menu' ? 'menu' : 'door',
    mode: '2d', cam: from === 'menu' ? { ...goal } : door, goal, zoomTo: goal.zoom, vel: { x: 0, z: 0 },
    selected: null, walkers: [], frames: 0, cost: 0, drags: 0, taps: 0, pinches: 0, time: 0, raf: 0, last: 0, closing: false,
  };
  cur = t;
  const canvas = h('canvas', { class: 'town-gl' });
  const labels = h('div', { class: 'town-labels' });
  const card = h('div', { class: 'town-card', hidden: true });
  const root = h('div', { class: 'town', id: 'town' },
    canvas, labels,
    // 평상시 HUD(12-15 브리프): 왼쪽 위 마을 레벨 · 경험치, 오른쪽 위 골드 · 냥젤리, 오른쪽 아래 꾸미기 · 상점 · 퀘스트 버튼만
    h('div', { class: 'town-top' },
      h('button', { class: 'town-back', id: 'town-back', 'aria-label': '가게로', onTap: () => closeTown() }, '가게'),
      h('button', { class: 'town-lv', id: 'town-lv', onTap: () => openUnlocks(t) }, h('b', { class: 'lv' }, ''), h('span', { class: 'xp' }, h('i', {})), h('small', { class: 'next' }, ''))),
    h('div', { class: 'town-wallet', id: 'town-wallet' }, h('span', { class: 'cost' }, h('i', { class: 'coin' }), h('b', { class: 'g' }, '')), h('span', { class: 'cost' }, h('i', { class: 'gem' }), h('b', { class: 'j' }, ''))),
    h('div', { class: 'town-actions' },
      h('button', { class: 'town-act', id: 'town-quest', onTap: () => { sfx.tap(); openEvents('daily'); } }, h('span', { class: 'ico' }, '📜'), h('b', {}, '퀘스트'), h('small', { class: 'walk-chip', id: 'walk-chip' }, ''), h('i', { class: 'dot', hidden: true })),
      h('button', { class: 'town-act', id: 'town-rival', hidden: !rivalLive(), onTap: () => { sfx.tap(); openEvents('event'); } }, h('span', { class: 'ico' }, '🥐'), h('b', {}, '라이벌')),
      h('button', { class: 'town-act', id: 'town-shop', onTap: () => { sfx.tap(); openDecoShop('today', (id) => startEdit(t, id)); } }, h('span', { class: 'ico' }, '🛍️'), h('b', {}, '상점')),
      h('button', { class: 'town-act main', id: 'town-deco', onTap: () => startEdit(t) }, h('span', { class: 'ico' }, '🛠️'), h('b', {}, '꾸미기'))),
    card, h('div', { class: 'town-loading' + (dayState().isNight ? ' night' : '') },
      h('div', { class: 'town-loading-box' },
        h('img', { class: 'town-loading-cat', src: 'assets/img/cats/chef_cheese.webp', alt: '' }), // 마을 광장 그림(art.css) 위 치즈 셰프(12-16 GPT)
        h('b', {}, '마을로 나가는 중…'),
        h('div', { class: 'town-dl', hidden: true },
          h('p', { class: 'town-dl-msg' }, '처음 한 번 마을 그림을 받아요'),
          h('div', { class: 'town-dl-bar' }, h('i', {})),
          h('p', { class: 'town-dl-num' }, ''),
          h('button', { class: 'btn ghost', id: 'town-dl-skip', onTap: () => { sfx.tap(); t.skipPack?.(); } }, '작게 보고 들어가기')))));
  $('#stage').insertBefore(root, $('#layer-pop'));
  Object.assign(t, { root, canvas, labels, card, loading: true });
  root.classList.add('in', 'loading'); // 마을 모형을 읽는 동안 '나가는 중' 을 바로 보여 준다(문을 눌렀는데 아무 일 없는 것처럼 보이지 않게)
  clampCam(t, t.goal);
  if (t.from === 'menu') Object.assign(t.cam, t.goal);

  // 구역 이름표 + 내 고양이 이름표
  t.tags = ZONES.map((z) => {
    const sg = zoneSign(S, z.id), el = h('div', { class: zoneTagClass(sg), 'data-zone': z.id }, ...zoneTagParts(z, sg));
    labels.append(el);
    return { z, el };
  });
  t.catTag = h('div', { class: 'town-tag cat' }, S.cat.name || '우리 고양이');
  labels.append(t.catTag);
  // 상점가 가게 셋(꽃집 → 잡화점 → 카페): 열렸으면 가게 이름, 아니면 해금 예고
  t.shopTags = TOWN_SHOPS.map((sh) => { const el = h('div', { class: 'town-tag shop', 'data-shop': sh.id }); labels.append(el); return { sh, el }; });
  // 라이벌 이벤트 D0: 확장 예정지 옆 마롱의 마카롱 살롱 가판 이름표(이벤트 기간에만) — 누르면 이벤트 탭
  //  엔딩(4승) 뒤에는 마롱이 마을 이웃: 가판은 늘 서고(이름표 '· 이웃'), 마롱이 가판 ↔ 사거리 ↔ 문 앞 마당을 산책한다(이름표 '마롱')
  t.rivalTag = h('div', { class: 'town-tag shop rival', id: 'town-rival-tag', hidden: true, onTap: () => { sfx.tap(); if (rivalLive()) openEvents('event'); else marongSays(); } }, '');
  labels.append(t.rivalTag);
  t.rivalOn = rivalKey();
  t.marongTag = h('div', { class: 'town-tag cat marong', id: 'town-marong-tag', hidden: true, onTap: () => { sfx.tap(); marongSays(); } }, '🥐 마롱');
  labels.append(t.marongTag);

  makeWalkers(t);
  try { if (flat) throw new Error('flat'); await initGL(t); t.mode = 'webgl'; } catch (e) { console.warn('[town] WebGL 없음 → 2D 로 그림', e?.message || e); initFlat(t); }
  // 로딩 중에 닫혔다. 닫기를 눌렀지만 정리(finish, 280ms 뒤)가 아직이면 cur 는 그대로다.
  // initGL 은 t.closing 을 보고 손님 모형을 만들기 전에 멈추므로 여기서 그리기 루프를 돌리면 안 된다(drawGL 오류, 12-17 QA).
  // 정리는 예약된 finish 가 한다.
  if (t.closing && cur === t) return null;
  if (cur !== t) { disposeGL(t); return null; }
  t.loading = false; root.classList.remove('loading'); t.openMs = Math.round(performance.now() - t.t0);
  previewLater(t);
  hud(t);
  bindInput(t);
  t.onResize = () => resize(t);
  addEventListener('resize', t.onResize);
  resize(t);
  root.classList.add('in');
  sfx.pop();
  const moved = takeMoved100Note(S); // 예전 꾸미기(#100) 세이브를 옮겼으면 한 번 알린다
  if (moved) { saveState(); toast(moved); }
  t.last = performance.now();
  t.raf = requestAnimationFrame((n) => loop(t, n));
  return t;
}

/** 마을 닫기 → 베이커리로. 닫힌 뒤 then() 이 실행된다 */
export function closeTown(then) {
  const t = cur;
  if (!t || t.closing) return false;
  if (t.edit) { t.edit.dirty = false; exitEdit(t); } // 꾸미기 중에 닫으면: 놓은 것은 이미 저장됐다
  t.closing = true;
  if (!t.loading) lastView = { cx: t.cam.cx, cz: t.cam.cz, zoom: t.cam.zoom }; // 다시 나오면 이 자리에서
  t.skipPack?.(); // 팩을 받는 중이면 멈춘다
  sfx.tap();
  const b = zoneById('bakery').at;
  t.goal = { cx: b[0], cz: b[1] + 3, zoom: 1.9 }; t.zoomTo = 1.9; // 가게 문으로 다가가며 닫힌다
  // 마을을 그리는 마지막 280ms에도 하위 이름표·버튼은 문 재탭과 키보드 포커스를 받지 않는다.
  t.root.inert = true;
  t.root.classList.add('out');
  // 닫기 마무리는 한 번만: 닫히는 중(280 ms)에 문을 다시 누르면 openTown 이 바로 마무리하고 새로 연다(느린 기기에서 타이머가 밀려도 문이 먹히게)
  t.finish = () => {
    if (t.finished) return; t.finished = true;
    cancelAnimationFrame(t.raf);
    removeEventListener('resize', t.onResize);
    disposeGL(t);
    t.root.remove();
    if (cur === t) cur = null;
    then?.();
  };
  setTimeout(t.finish, 280);
  return true;
}

/**
 * 뒤로 가기(안드로이드 뒤로 · 웹 Esc): 한 단계씩만 물러난다.
 *  창(모달)이 떠 있으면 아무것도 안 함(확인 창이 답을 잃지 않게) → 사진 모드 막대 → 꾸미기 모드('완료'와 같음) → 구역 카드 → 마을 닫기(가게로).
 *  마을이 없으면 false.
 */
export function townBack() {
  const t = cur;
  if (!t) return false;
  if (t.closing) return true;
  if ($('#layer-modal')?.children.length) return true;
  const bar = t.root.querySelector('#town-photo-bar');
  if (bar) { bar.remove(); t.root.classList.remove('photo'); return true; }
  if (t.edit) { sfx.tap(); exitEdit(t); return true; }
  if (t.selected) { sfx.tap(); select(t, null); return true; }
  return closeTown();
}

// ───────── 입력: 드래그 패닝 · 관성 · 탭 ─────────
function bindInput(t) {
  let down = null, pinch = null;
  const touches = new Map(); // pointerId → 화면 좌표(VIEW px)
  const pt = (e) => {
    const point = clientPoint(t.root, e.clientX, e.clientY);
    return { x: point.x * VIEW.w, y: point.y * VIEW.h };
  };
  const pinchStart = () => {
    const [a, b] = [...touches.values()];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), zoom0: t.cam.zoom, anchor: unproject(mx, my, t.cam, VIEW.w, VIEW.h) };
    if (down) { if (!down.drag) { down.drag = true; } down = null; } // 두 번째 손가락 = 핀치. 첫 손가락의 탭/드래그는 취소
    t.vel.x = t.vel.z = 0; t.goal = null;
    t.root.classList.add('dragging', 'seen');
  };
  t.root.addEventListener('pointerdown', (e) => {
    if (t.closing) return;
    const p = pt(e);
    touches.set(e.pointerId, p);
    try { t.root.setPointerCapture(e.pointerId); } catch {}
    if (touches.size === 2) { pinchStart(); t.pinches++; return; }
    if (touches.size > 2 || down) return;
    down = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: performance.now(), tl: performance.now(), drag: false, target: e.target, ghost: !!t.edit && editHit(t, p.x, p.y) };
    // 꾸미기 중 길게 누르기(0.42초, 움직이지 않음): 놓인 장식을 집어 바로 끌어 옮긴다
    if (t.edit && !down.ghost && e.target === t.canvas) {
      const d = down;
      d.lp = setTimeout(() => { if (down === d && !d.drag && editLongPress(t, d.x, d.y)) { d.ghost = true; d.drag = true; t.root.classList.add('dragging'); } }, 420);
    }
    t.vel.x = t.vel.z = 0;
    t.goal = null; // 누르면 진행 중이던 카메라 이동을 멈춘다 (줌 연출은 따로 끝까지 간다)
  });
  t.root.addEventListener('pointermove', (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, pt(e));
    if (pinch && touches.size >= 2) {
      const [a, b] = [...touches.values()];
      const c = pinchCam(t.cam, pinch.zoom0, pinch.d0, Math.hypot(a.x - b.x, a.y - b.y), pinch.anchor, (a.x + b.x) / 2, (a.y + b.y) / 2, VIEW.w, VIEW.h, panBox());
      t.cam.cx = c.cx; t.cam.cz = c.cz; t.cam.zoom = t.zoomTo = c.zoom;
      return;
    }
    if (!down || e.pointerId !== down.id) return;
    const p = pt(e), now = performance.now();
    if (!down.drag && !isTap(p.x - down.x0, p.y - down.y0, 0)) { clearTimeout(down.lp); down.drag = true; t.drags++; t.root.classList.add('dragging', 'seen'); }
    if (down.drag && down.ghost) { editDragTo(t, p.x, p.y); down.x = p.x; down.y = p.y; return; } // 고른 장식을 끌어 옮긴다
    if (down.drag) {
      const { dx, dz } = dragDelta(p.x - down.x, p.y - down.y, t.cam.zoom, VIEW.w, VIEW.h);
      const before = { ...t.cam };
      t.cam.cx += dx; t.cam.cz += dz;
      clampCam(t, t.cam);
      const dt = Math.max(1, now - down.tl) / 1000;
      // 손을 떼는 순간의 속도(최근 움직임 위주로 부드럽게)
      t.vel.x = t.vel.x * 0.3 + ((t.cam.cx - before.cx) / dt) * 0.7;
      t.vel.z = t.vel.z * 0.3 + ((t.cam.cz - before.cz) / dt) * 0.7;
    }
    down.x = p.x; down.y = p.y; down.tl = now;
  });
  const up = (e) => {
    touches.delete(e.pointerId);
    if (pinch) {
      if (touches.size < 2) { pinch = null; t.root.classList.remove('dragging'); }
      return; // 핀치 뒤 남은 손가락은 떼고 다시 눌러야 드래그(갑자기 튀지 않게)
    }
    if (!down || e.pointerId !== down.id) return;
    const d = down;
    down = null;
    clearTimeout(d.lp);
    t.root.classList.remove('dragging');
    if (e.type === 'pointercancel') { t.vel.x = t.vel.z = 0; return; }
    if (d.drag) {
      if (performance.now() - d.tl > 90) t.vel.x = t.vel.z = 0; // 멈췄다가 뗐으면 관성 없음
      return;
    }
    t.vel.x = t.vel.z = 0;
    if (isTap(d.x - d.x0, d.y - d.y0, performance.now() - d.t0)) { t.taps++; t.root.classList.add('seen'); tapAt(t, d.x0, d.y0, d.target); }
  };
  t.root.addEventListener('pointerup', up);
  t.root.addEventListener('pointercancel', up);
  // 마우스 휠 · 트랙패드 핀치(ctrl+wheel) 줌 — 커서 아래 지점 고정
  t.root.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = pt(e), anchor = unproject(p.x, p.y, t.cam, VIEW.w, VIEW.h);
    const c = pinchCam(t.cam, t.cam.zoom, 1, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), anchor, p.x, p.y, VIEW.w, VIEW.h, panBox());
    t.cam.cx = c.cx; t.cam.cz = c.cz; t.cam.zoom = t.zoomTo = c.zoom; t.goal = null; t.vel.x = t.vel.z = 0;
    t.root.classList.add('seen');
  }, { passive: false });
}

function tapAt(t, x, y, target) {
  if (t.edit) { editTap(t, x, y); return; } // 꾸미기 중: 장식 고르기 · 옮기기
  if (!target?.closest?.('[data-zone]') && tapGift(t, x, y)) return;
  const id = target?.closest?.('[data-zone]')?.dataset.zone;
  const g = unproject(x, y, t.cam, VIEW.w, VIEW.h);
  const z = id ? zoneById(id) : zoneAt(g.x, g.z);
  if (!z) { select(t, null); return; }
  sfx.tap();
  select(t, z);
}

function select(t, z) {
  t.selected = z;
  for (const { z: zz, el } of t.tags) { const sg = zoneSign(S, zz.id); el.className = zoneTagClass(sg) + (zz === z ? ' on' : ''); el.replaceChildren(...zoneTagParts(zz, sg)); el._w = 0; }
  if (!z) { t.card.hidden = true; return; }
  const open = zoneUnlocked(z);
  t.card.replaceChildren(
    h('button', { class: 'x', 'aria-label': '닫기', onTap: () => select(t, null) }, '×'),
    h('h3', {}, z.name),
    h('p', { class: 'use' }, z.use),
    h('p', { class: 'move' }, h('b', {}, '동선 '), z.move),
    zoneCardStatus(z, zoneSign(S, z.id)),
    ...(open ? [h('button', { class: 'btn', id: 'town-go', onTap: () => act(z) }, z.label)] : [landButton(t, z)]));
  t.card.hidden = false;
  frameCard(t);
}

function frameCard(t) {
  const { side, goal } = zoneFraming(t.selected.at, t.zoomTo, VIEW, t.card.offsetWidth, panBox());
  t.card.dataset.side = side;
  t.zoomTo = goal.zoom;
  t.goal = goal;
}

/** 잠긴 땅 카드의 '땅 넓히기' 버튼(data/town_land.js) — 살 수 있으면 누르면 바로 넓히고 마을을 다시 세운다 */
function landButton(t, z) {
  const L = landState(S, z.id);
  const txt = L.state === 'level' ? `마을 Lv.${L.lv}에 넓힐 수 있어요`
    : L.state === 'buy' || L.state === 'gold'
      ? [h('i', { class: 'coin', 'aria-hidden': 'true' }), `${L.cost.toLocaleString()} ${L.state === 'buy' ? '땅 넓히기' : '골드가 모자라요'}`]
      : '넓힐 수 없어요';
  return h('button', { class: 'btn' + (L.state === 'buy' ? '' : ' off'), id: 'town-buy', disabled: L.state !== 'buy', onTap: () => {
    if (!buyLand(S, z.id)) { sfx.tap(); toast(L.state === 'gold' ? '골드가 조금 모자라요' : '아직 넓힐 수 없어요'); return; }
    saveState(); sfx.coin?.(); toast(`새 땅을 넓혔어요! ${z.name}이(가) 열렸어요`);
    rebuild(t, z); hud(t);
  } }, txt);
}

/** 마을 꾸미기 모드(ui/town_edit.js): 3D 마을에서만 */
function startEdit(t, pick = null) {
  if (t.mode !== 'webgl' || t.loading) { toast('3D 마을에서 꾸밀 수 있어요'); return; }
  sfx.tap(); select(t, null);
  enterEdit(t, {
    THREE, scene: t.scene, glbObj: (id, s) => t.layer?.glbObj(id, s),
    loadExtra: (ids) => t.layer?.loadExtra(ids) ?? Promise.resolve([]),
    renderNow: () => { if (t.renderer) drawGL(t); },
    hud: () => hud(t),
    rebuild: async (then) => { await rebuild(t, null); then?.(); }, // 격자 · 고른 것은 rebuild 가 다시 붙인다(reattachEdit)
  }, pick);
}

/** 평상시 HUD 값: 마을 레벨 · 경험치 · 잔액 · 퀘스트 알림 · 상점가 가게 이름표. 레벨이 오르면 알린다 */
function hud(t) {
  if (!t.root) return;
  if (t.mode === 'webgl' && !t.rebuilding && t.giftDay && t.giftDay !== dayKey()) buildGifts(t);
  const L = townLevel(S), q = (sel) => t.root.querySelector(sel);
  q('#town-lv .lv').textContent = `마을 Lv.${L.lv}`;
  q('#town-lv .xp i').style.width = `${Math.round(L.frac * 100)}%`;
  const nx = nextUnlocks(S, LAND, Object.fromEntries(ZONES.map((z) => [z.id, z.name])))[0];
  q('#town-lv .next').textContent = L.max ? `경험치 ${L.xp.toLocaleString()}` : `${L.xp - L.lo}/${L.hi - L.lo}` + (nx ? ` · Lv.${nx.lv} ${nx.name}` : '');
  for (const [key, label, n] of [['g', '골드', S.gold], ['j', '냥젤리', S.gems]]) {
    const amount = q('#town-wallet .' + key);
    amount.textContent = walletAmount(n);
    amount.parentElement.setAttribute('aria-label', label + ' ' + Math.floor(n || 0).toLocaleString('ko-KR'));
  }
  const can = M.MISSIONS.some((m) => { const st = missionState(m); return st.done && !st.claimed; }) || !S.daily?.attended || passClaimable();
  q('#town-quest .dot').hidden = !can;
  const live = rivalLive(), friend = rivalNeighbor(S);
  const rv = q('#town-rival'); if (rv) rv.hidden = !live; // 이벤트 기간(+여운 기간)에만
  if (t.rivalTag) {
    t.rivalTag.hidden = !(live || friend) || !RIVAL_STALL_AT || !landOwned(S, 'lot');
    const tag = live ? currentRivalEvent().tag : '🍬 마카롱 살롱 · 이웃';
    if (t.rivalTag.textContent !== tag) { t.rivalTag.textContent = tag; t.rivalTag._w = 0; } // 개최마다 이름표(1회차 '마롱의 마카롱 살롱' · 2회차 '마롱의 리턴 매치')
  }
  const key = rivalKey();
  if (t.rivalOn !== key) { t.rivalOn = key; if (!t.loading) rebuild(t, null); } // 이벤트가 열리고 닫힐 때 · 이웃이 됐을 때 가판을 세우고 걷는다
  for (const { sh, el } of t.shopTags || []) {
    const open = shopOpen(S, sh.id);
    el.className = 'town-tag shop' + (open ? '' : ' locked soon');
    el.textContent = open ? sh.name : `Lv.${sh.lv} ${sh.name} 오픈 예정`;
    el.hidden = !landOwned(S, 'shops'); el._w = 0;
  }
  if (checkLevelUp().length) rebuild(t, null); // 가게가 열렸다: 상점가 건물을 다시 세운다
  t.hudAt = performance.now();
}

/** 마을 레벨 창: 경험치 얻는 법 · 해금 예고(땅 · 가게) */
function openUnlocks(t) {
  sfx.tap();
  const L = townLevel(S), names = Object.fromEntries(ZONES.map((z) => [z.id, z.name]));
  const list = nextUnlocks(S, LAND, names).slice(0, 6);
  const el = modal(
    h('h2', {}, `마을 Lv.${L.lv}`),
    h('p', { class: 'modal-msg' }, L.max ? '최고 레벨이에요!' : `다음 레벨까지 경험치 ${L.hi - L.xp}`),
    h('p', { class: 'unlock-how' }, `경험치: 할 일 하나 +${GOAL_XP} · 꾸미기 세트 완성 +40 ~ 80 · 구역 완성(장식 ${ZONE_DONE.n}개 · 두 분류 이상) +${ZONE_DONE.score}`),
    h('ul', { class: 'unlock-list', id: 'unlock-list' }, ...list.map((u) => h('li', { class: u.kind }, h('b', {}, `Lv.${u.lv}`), u.kind === 'shop' ? ` ${u.name} 오픈 — ${u.desc}` : ` 땅 넓히기: ${u.name}`))),
    h('div', { class: 'row' }, h('button', { class: 'btn', onTap: () => el.remove() }, '닫기')));
}

/** 땅을 넓힌 뒤 마을을 그 자리에서 다시 세운다(카메라 · 화면은 그대로) */
async function rebuild(t, z) {
  if (t.rebuilding) return; t.rebuilding = true;
  t.root.classList.add('loading');
  try {
    if (t.mode === 'webgl') {
      const retained = t.layer?.dispose({ retain: true });
      t.layer = null; t.ground = null;
      t.giftMats?.forEach((m) => m.dispose()); t.gifts = []; t.giftMats = null;
      for (const o of [...t.scene.children]) if (!o.isLight) { t.scene.remove(o); o.traverse?.((c) => { if (c.isInstancedMesh) c.dispose(); }); }
      t.kit.dispose(); t.kit = makeKit(); Object.assign(t, { spin: [], puffs: [], water: [] });
      // 확장·꾸미기·이벤트 전환에서 매번 같은 GLB를 다시 디코딩하지 않는다.
      const next = await createTownLayer(THREE, S, { mat: t.kit.mat, lean: true, maxTex: 512, slim: true, url: t.pack?.url, retained });
      if (cur !== t || t.finished) { next.dispose(); return; }
      t.layer = next;
      buildTown(t);
      t.walkers = []; makeWalkers(t); buildWalkerMeshes(t); buildGifts(t);
      previewLater(t);
      if (t.edit) await reattachEdit(t); // 꾸미는 중이면 격자 · 고른 것을 다시 붙인다(레벨 업으로 다시 세울 때 사라지던 것)
    } else { t.walkers = []; makeWalkers(t); }
    t.rebuilt = (t.rebuilt || 0) + 1;
  } finally { t.rebuilding = false; t.root.classList.remove('loading'); }
  select(t, z);
}

/** 잠긴 땅 미리보기(안개 너머 건물 · 나무, game/town_layer.js loadPreview): 마을을 먼저 보이고 GLB 는 뒤에서 받아 세운다 */
function previewLater(t) {
  const layer = t.layer;
  if (t.mode !== 'webgl' || !layer?.loadPreview) return;
  t.previewReady = false;
  layer.loadPreview(() => t.cam).then((n) => { if (t.layer === layer) t.previewGLB = (t.previewGLB || 0) + n; }).catch((e) => console.warn('[town] 잠긴 땅 미리보기 못 받음', e?.message || e))
    .finally(() => { if (t.layer === layer) {
      t.previewReady = true;
      if (t.edit) t.edit.redraw = true;
    } });
}

/** 구역의 상호작용 */
function act(z) {
  sfx.tap();
  if (z.act === 'enter') return closeTown();
  if (z.act === 'station') return closeTown(() => openUpgrade(z.station));
  const open = { dex: () => openCards('dex'), expand: openExpand, events: () => openEvents(), shop: () => openShop(), helpers: () => openHire('helpers'), mini: openMini, social: () => openSocial() }[z.panel];
  if (open) open(); // 창은 마을 위에 뜬다(#layer-pop). 닫으면 다시 마을
  else toast('준비 중이에요');
}

/** 카메라가 다닐 수 있는 곳: 내 땅 상자(+ 큰길) */
const panBox = () => ownedBox(ZONES.map((z) => z.id).filter((id) => landOwned(S, id)));
function clampCam(t, c) {
  const r = clampPan(c.cx, c.cz, VIEW.w, VIEW.h, c.zoom, panBox());
  c.cx = r.cx; c.cz = r.cz;
}

/** 가판이 서는 조건이 바뀌었나(이벤트 기간 · 이웃) */
const rivalKey = () => `${rivalLive()}|${rivalNeighbor(S)}`;
/** 이웃 마롱이 하는 말(이벤트 결과 화면과 같은 말 중 하나) */
function marongSays() { const L = currentRivalEvent().rival.lines; toast(`마롱: ${L[(Math.random() * L.length) | 0]}`); }
/** 이웃 마롱: 엔딩 뒤 · 가판이 서는 땅(확장 예정지)을 가졌을 때 */
const marongHere = () => rivalNeighbor(S) && !!RIVAL_STALL_AT && landOwned(S, 'lot');
const MARONG_STICKER = 'cats/marong_4'; // 가게 손님 마롱(data/customers.js)과 같은 그림

// ───────── 손님 · 내 고양이 · 수레 ─────────
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

/** 내 땅 안 · 길 위 노드만(잠긴 땅 구름 속으로 걸어 들어가지 않게) */
const nodeOK = (n) => { const z = zoneAt(NODES[n][0], NODES[n][1]); return !z || landOwned(S, z.id); };
const origins = () => ORIGINS.filter(nodeOK);
const leisure = () => { const l = LEISURE.filter(nodeOK); return l.length ? l : ['yard']; };
/** 쉬는 자리 고르기: 한 쉼터에 손님 LEISURE_CAP 마리까지(12-16 검수 ③ '고양이가 한 화면에 3회 넘게 반복' — 문 앞 마당에 손님이 몰렸다).
 *  쉬는 중 · 가는 중인 손님 수가 가장 적은 쉼터 중 하나 */
export const LEISURE_CAP = 2;
function pickLeisure(walkers = cur?.walkers || []) {
  const busy = (L) => walkers.filter((w) => w.kind === 'guest' && (w.state === 'rest' ? w.at : w.goal) === L).length;
  const l = leisure(), low = Math.min(...l.map(busy)), open = l.filter((L) => busy(L) < LEISURE_CAP);
  return pick(open.length ? open : l.filter((L) => busy(L) === low));
}

function makeWalkers(t) {
  const kinds = CUSTOMERS.filter((c) => !c.secret && (!c.cond || S.dex[c.id]));
  const n = Math.min(GUEST_MAX, 4 + 2 * S.shopLv); // 손님 그림(WALKER_STICKERS)보다 적게 — 같은 고양이가 두 번 걷지 않는다
  const base = (o) => ({ x: 0, z: 0, bx: 0, bz: 0, ox: 0, oz: 0, tox: 0, toz: 0, dir: 0, tdir: 0, vis: true, bob: Math.random() * 6, ...o });
  // 같은 혼잡도 안에서 두 자리를 산책·배달에 할당한다. 잠긴 땅은 경유하지 않는다.
  const walk = base({ kind: 'stroll', speed: 1.56, lane: .62, loop: ['yardG', 'yard', 'door', landOwned(S, 'plaza') ? 'plaza' : 'cross'] });
  const delivery = base({ kind: 'delivery', speed: 2.04, lane: -.66, loop: ['door', landOwned(S, 'lot') ? 'lot' : 'lotG'], bread: true });
  rest(walk, 'yardG', .9);
  rest(delivery, 'door', .55);
  for (const w of [walk, delivery]) { settle(w); t.walkers.push(w); }
  for (let i = 2; i < n; i++) {
    const c = pick(kinds.length ? kinds : CUSTOMERS.slice(0, 2));
    const w = base({ kind: 'guest', body: c.body, accent: c.accent, speed: rnd(1.5, 2.3), lane: rnd(0.35, 0.95) * (Math.random() < 0.5 ? -1 : 1), bread: false });
    spawn(w);
    // 처음부터 마을이 북적이게: 경로 중간 아무 곳에서 시작
    if (Math.random() < 0.3) { const L = pickLeisure(t.walkers); rest(w, L, rnd(0, 5)); w.bread = true; w.state = 'rest'; }
    else advance(w, rnd(0, 0.9) * w.total);
    settle(w);
    t.walkers.push(w);
  }
  // 내 고양이: 문 앞 마당 ↔ 분수 광장을 산책하다 가게에 들른다
  const cat = base({ kind: 'cat', body: '#f7b955', accent: '#fff3d6', speed: 1.4, lane: -0.4, loop: ['yard', landOwned(S, 'plaza') ? 'plaza' : 'cross', 'door'] });
  rest(cat, 'yard', 1.5);
  // 재료 수레: 농장 → 문 앞 마당 → 농장
  const extra = [cat];
  if (landOwned(S, 'farm')) { // 재료 수레는 농장을 넓힌 뒤부터
    const cart = base({ kind: 'cart', body: '#c98a54', speed: 1.8, lane: 0.9, loop: ['yard', 'farm'] });
    rest(cart, 'farm', 0.5); extra.push(cart);
  }
  if (marongHere()) { // 이웃 마롱: 가판 앞 ↔ 사거리 ↔ (광장) ↔ 문 앞 마당
    const marong = base({ kind: 'neighbor', body: '#fffaf2', accent: '#f4b6c2', speed: 1.25, lane: 0.45, loop: ['lot', 'cross', landOwned(S, 'plaza') ? 'plaza' : 'lot', 'yard'] });
    rest(marong, 'lot', 2); extra.push(marong);
  }
  for (const w of extra) { settle(w); t.walkers.push(w); }
  updateFootpaths(t);
  resolveWalkers(t.walkers, t.walkGrid, 0);
}

function spawn(w) {
  w.state = 'go'; w.bread = false; w.vis = true;
  setPath(w, route(pick(origins()), 'door'));
}
function setPath(w, names, from = null) {
  w.path = names.map((n) => NODES[n]); w.seg = 0; w.s = 0; w.walked = 0; w.to = names.at(-1);
  if (from) { w.path[0] = from; w.shiftX = w.shiftZ = w.ox = w.oz = w.tox = w.toz = 0; } // 쉬던 자리에서 바로 출발(길 가운데로 먼저 되돌아가며 뒷걸음질하지 않게)
  w.total = w.path.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - w.path[i][0], q[1] - w.path[i][1]), 0);
  w.miter = laneMiters(w.path);
  [w.bx, w.bz] = w.path[0];
}
/**
 * 꼭짓점마다 오른쪽 비켜 걷기 방향(마이터: 앞뒤 길의 오른쪽을 반씩, 모퉁이에서 같은 폭이 되게 늘림 · 최대 2배).
 * 비켜 걷는 자리를 길 한 칸 동안 이 둘 사이로 천천히 옮긴다 — 예전처럼 모퉁이에서 반대편으로 건너뛰면 잠깐 뒷걸음질하며 돌아섰다(12-16).
 */
function laneMiters(path) {
  const n = path.slice(1).map((b, i) => { const a = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; });
  if (!n.length) return [[0, 0]];
  return path.map((_, i) => {
    const p = n[Math.max(0, i - 1)], q = n[Math.min(n.length - 1, i)];
    const mx = p[0] + q[0], mz = p[1] + q[1], m = Math.hypot(mx, mz);
    if (m < 1e-6) return q; // 되돌아가는 길(U턴): 새 길 쪽
    const c = Math.max(0.5, (mx * p[0] + mz * p[1]) / m); // 꺾인 각의 절반 cos — 너무 뾰족하면 2배까지만
    return [mx / m / c, mz / m / c];
  });
}
/** 노드 L 근처에 멈춰 쉰다 (모두 한 점에 겹치지 않게 조금씩 흩어진다) */
function rest(w, L, sec) {
  w.state = 'rest'; w.timer = sec; w.at = L; w.path = null; w.goal = null;
  [w.bx, w.bz] = NODES[L];
  const spread = L === 'door' ? 0 : w.kind === 'cart' ? 0.3 : 1.3;
  w.tox = rnd(-spread, spread); w.toz = rnd(-spread, spread) * 0.6;
  w.tdir = rnd(-0.8, 0.8);
}
/** 보간 없이 바로 목표 위치로 (처음 놓을 때) */
function settle(w) { w.ox = w.tox; w.oz = w.toz; w.dir = w.tdir; w.x = w.bx + w.ox; w.z = w.bz + w.oz; }

/** 경로 중심선을 따라 d 만큼 걷는다. 끝에 닿으면 true */
function advance(w, d) {
  w.walked += d;
  while (w.seg < w.path.length - 1) {
    const a = w.path[w.seg], b = w.path[w.seg + 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
    if (w.s + d >= L) { d -= L - w.s; w.s = 0; w.seg++; continue; }
    w.s += d;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    w.bx = a[0] + ux * w.s; w.bz = a[1] + uz * w.s;
    // 오른쪽 통행: 진행 방향 오른쪽으로 lane 만큼 비켜 걷는다. 출발 · 도착 지점(문 등) 가까이에서는 가운데로 모인다.
    // 비켜 가는 쪽은 이 길 양 끝 꼭짓점의 마이터 사이를 걸은 만큼 옮긴다 → 모퉁이에서도 끊기지 않고 늘 앞으로 간다
    const off = w.lane * Math.max(0, Math.min(1, w.walked / 1.5, (w.total - w.walked) / 1.5));
    const m0 = w.miter[w.seg], m1 = w.miter[w.seg + 1], f = w.s / L;
    w.tox = (m0[0] + (m1[0] - m0[0]) * f) * off; w.toz = (m0[1] + (m1[1] - m0[1]) * f) * off;
    w.tdir = Math.atan2(ux, uz);
    return false;
  }
  [w.bx, w.bz] = w.path.at(-1);
  return true;
}

function stepWalker(w, dt) {
  w.prevX = w.x; w.prevZ = w.z;
  w.bob += dt * (w.state === 'rest' || w.state === 'in' ? 2 : 9);
  step(w, dt);
  // 길이 꺾일 때 위치 · 방향이 순간이동하지 않게 부드럽게 따라간다
  const k = 1 - Math.exp(-dt * 6);
  w.ox += (w.tox - w.ox) * k; w.oz += (w.toz - w.oz) * k;
  w.dir += (Math.atan2(Math.sin(w.tdir - w.dir), Math.cos(w.tdir - w.dir))) * (1 - Math.exp(-dt * 10));
  w.x = w.bx + w.ox; w.z = w.bz + w.oz;
}

function step(w, dt) {
  if (w.state === 'in' || w.state === 'rest') {
    if ((w.timer -= dt) > 0) return;
    w.vis = true;
    if (w.kind !== 'guest') { // 산책 고양이 · 수레: 정해진 곳을 돈다
      const next = w.loop[(w.loop.indexOf(w.at) + 1) % w.loop.length];
      setPath(w, route(w.at, next), [w.x, w.z]); w.state = 'walk';
      return;
    }
    if (w.state === 'in') { w.bread = true; w.state = 'out'; w.goal = pickLeisure(); setPath(w, route('door', w.goal)); }
    else { w.state = 'leave'; setPath(w, route(w.at, pick(EXITS.filter((e) => e !== w.at))), [w.x, w.z]); }
    return;
  }
  if (!advance(w, w.speed * dt)) return;
  const at = w.to;
  if (w.kind !== 'guest') {
    rest(w, at, w.kind === 'cart' ? 2.5 : rnd(2, 5));
    if (w.kind === 'delivery') w.bread = at === 'door';
    if (w.kind === 'cat' && at === 'door') { w.vis = false; w.state = 'in'; w.timer = 3; } // 가게에 잠깐 들어갔다 나온다
    return;
  }
  if (w.state === 'go') { rest(w, 'door', rnd(2, 4.5)); w.state = 'in'; w.vis = false; }
  else if (w.state === 'out') rest(w, at, rnd(3, 7));
  else { spawn(w); settle(w); }
}

// ───────── 루프 ─────────
function loop(t, now) {
  if (cur !== t) return;
  if (t.rebuilding) {
    // 기존 장면의 마지막 프레임을 유지한다. 새로 그릴 대상이 없는 동안 GPU를 돌리지 않는다.
    t.last = now;
    t.raf = requestAnimationFrame(n => loop(t, n));
    return;
  }
  // 트레이를 읽을 때 같은 장면을 반복 제출하지 않는다. 편집 중 손님은 잠시 멈추고,
  // 배치 · 회전 · 핀치 · 화면 크기 변경은 다음 프레임에 즉시 반영한다. 사진 모드는 계속 움직인다.
  const editing = t.edit && !t.root.classList.contains('photo');
  if (editing && !t.edit.redraw && !t.closing && !t.goal && !t.vel.x && !t.vel.z &&
      !t.root.classList.contains('dragging') && t.cam.zoom === t.zoomTo &&
      t.drawX === t.cam.cx && t.drawZ === t.cam.cz && t.drawZoom === t.cam.zoom) {
    t.last = now;
    if (performance.now() - (t.hudAt || 0) > 1000) hud(t);
    t.raf = requestAnimationFrame(n => loop(t, n));
    return;
  }
  if (t.edit) t.edit.redraw = false;
  if (t.mode === 'webgl' && !editing && !t.closing) {
    const next = townDensity(t, now - t.last, devicePixelRatio);
    if (next !== t.density) { t.density = next; resize(t); }
  }
  const { dt, follow, decay, travel } = townFrame(t.last, now);
  t.last = now; t.time += dt; t.frames++;
  // 카메라: 목표가 있으면 부드럽게 따라가고, 없으면 관성
  // 로딩을 걷은 첫 화면은 문 앞의 원래 구도다. 느린 기기에서도 첫 두 렌더가 이동 시간을 소비하지 않게 한다.
  const holdDoor = t.from === 'door' && t.goal && !t.closing && t.frames <= 2;
  const k = holdDoor ? 0 : follow;
  if (t.cam.zoom !== t.zoomTo) {
    t.cam.zoom += (t.zoomTo - t.cam.zoom) * k;
    if (Math.abs(t.zoomTo - t.cam.zoom) < 0.002) t.cam.zoom = t.zoomTo;
    if (!t.goal && !t.closing) clampCam(t, t.cam); // 줌이 바뀌면 보이는 넓이도 바뀐다
  }
  if (t.goal) {
    t.cam.cx += (t.goal.cx - t.cam.cx) * k; t.cam.cz += (t.goal.cz - t.cam.cz) * k;
    if (Math.abs(t.goal.cx - t.cam.cx) + Math.abs(t.goal.cz - t.cam.cz) < 0.002) { t.cam.cx = t.goal.cx; t.cam.cz = t.goal.cz; if (!t.closing) t.goal = null; }
  } else if (!t.root.classList.contains('dragging') && (t.vel.x || t.vel.z)) { // 누르고 있는 동안은 관성 없음(지도가 손가락만큼만)
    t.cam.cx += t.vel.x * travel; t.cam.cz += t.vel.z * travel;
    const before = { ...t.cam };
    clampCam(t, t.cam);
    if (before.cx !== t.cam.cx) t.vel.x = 0;
    if (before.cz !== t.cam.cz) t.vel.z = 0;
    t.vel.x *= decay; t.vel.z *= decay;
    if (Math.hypot(t.vel.x, t.vel.z) < 0.05) t.vel.x = t.vel.z = 0;
  }
  if (t.goal) clampCam(t, t.cam);
  if (!editing) {
    for (const w of t.walkers) stepWalker(w, dt);
    resolveWalkers(t.walkers, t.walkGrid, dt);
    for (const w of t.walkers) faceMotion(w, dt);
  }
  t.drawX = t.cam.cx; t.drawZ = t.cam.cz; t.drawZoom = t.cam.zoom;
  const c0 = performance.now();
  if (t.mode === 'webgl') drawGL(t); else drawFlat(t);
  t.cost += performance.now() - c0;
  if (t.frames === 1) t.timings.draw = Math.round(performance.now() - t.t0);
  placeLabels(t);
  placeTools(t);
  if (performance.now() - (t.hudAt || 0) > 1000) hud(t);
  t.raf = requestAnimationFrame((n) => loop(t, n));
}

// 지도와 함께 움직이는 핀은 조작부와 겹치거나 노치에 걸리는 동안만 접는다.
// 지도 자체의 탭/드래그는 그대로이며, 다시 화면에 들어오면 이름표도 돌아온다.
function placeLabels(t) {
  if (t.edit) return;
  const top = parseFloat(t.root.parentElement.style.getPropertyValue('--st')) || 0;
  const fixed = [];
  for (const el of t.root.querySelectorAll('.town-top,.town-wallet,.town-actions,.town-card:not([hidden])')) {
    if (!el.offsetWidth) continue;
    fixed.push({ l: el.offsetLeft, r: el.offsetLeft + el.offsetWidth, t: el.offsetTop, b: el.offsetTop + el.offsetHeight });
  }
  const place = (el, at, y, lift = false) => {
    const p = project(at[0], y, at[1], t.cam, VIEW.w, VIEW.h);
    const width = el.offsetWidth, height = el.offsetHeight;
    // 화면 밖의 월드 좌표를 고정 HUD로 바꾸지 않는다. 가장자리에 걸친 핀만 안전선 안쪽으로 당긴다.
    const dx = Math.min(VIEW.w - VIEW.sr - width / 2 - 5, Math.max(VIEW.sl + width / 2 + 5, p.x));
    const dy = Math.min(VIEW.h - VIEW.sb - 10, Math.max(top + height + 5, p.y));
    if (Math.abs(p.x - dx) <= width / 2 && Math.abs(p.y - dy) <= height / 2) { p.x = dx; p.y = dy; }
    const rect = { l: p.x - width / 2 - 4, r: p.x + width / 2 + 4, t: p.y - height - 3, b: p.y + 9 };
    // 가판 앞을 걷는 이웃이 간판과 겹치면 이름표를 간판 위로 한 칸 올린다.
    if (lift) {
      const hit = fixed.find(r => rectsHit(rect, r));
      if (hit && hit.t - height - 7 >= top) {
        const dy = rect.b - hit.t + 1;
        p.y -= dy; rect.t -= dy; rect.b -= dy;
      }
    }
    const fits = rect.l >= VIEW.sl && rect.r <= VIEW.w - VIEW.sr && rect.t >= top && rect.b <= VIEW.h - VIEW.sb;
    // '문 앞 마당'과 빵집은 월드에서 가깝다. 두 핀이 몇 px 맞닿아도
    // 레벨 바에 걸친 잠긴 정류장도 탭할 수 있게, 원래 자리에서 한 줄 안으로만 비킨다.
    if (fits && el.dataset.zone && fixed.some(r => rectsHit(rect, r))) {
      const moves = [];
      for (const r of fixed) if (rectsHit(rect, r)) {
        moves.push([0, r.b - rect.t + 1], [0, r.t - rect.b - 1],
          [r.r - rect.l + 1, 0], [r.l - rect.r - 1, 0]);
      }
      moves.sort(([a, b], [c, d]) => Math.abs(a + b) - Math.abs(c + d));
      for (const [ox, oy] of moves) {
        // 위 3px·아래 9px 여백까지 포함한 한 줄. 좁은 화면에서 4px 차이로 정류장이 사라지지 않게 한다.
        if (Math.abs(ox) > width / 2 || Math.abs(oy) > rect.b - rect.t) continue;
        const moved = { l: rect.l + ox, t: rect.t + oy, r: rect.r + ox, b: rect.b + oy };
        if (moved.l < VIEW.sl || moved.r > VIEW.w - VIEW.sr || moved.t < top || moved.b > VIEW.h - VIEW.sb) continue;
        if (fixed.some(r => rectsHit(moved, r))) continue;
        Object.assign(rect, moved);
        p.x += ox; p.y += oy;
        break;
      }
    }
    const visible = fits && !fixed.some(r => rectsHit(rect, r));
    el.style.visibility = visible ? '' : 'hidden';
    if (!visible) return;
    fixed.push(rect);
    el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
  };
  if (t.rivalTag && !t.rivalTag.hidden) place(t.rivalTag, RIVAL_STALL_AT, 3);
  for (const { z, el } of t.tags) place(el, z.at, LABEL_Y);
  for (const [el, kind, y] of [[t.catTag, 'cat', 2], [t.marongTag, 'neighbor', 1.9]]) {
    if (!el) continue;
    const w = t.walkers.find(a => a.kind === kind);
    el.hidden = !w?.vis;
    if (!el.hidden) place(el, [w.x, w.z], y, kind === 'neighbor');
  }
  for (const { sh, el } of t.shopTags || []) if (!el.hidden) place(el, SHOP_TAG_AT[sh.id], 4.6);
}

function resize(t) {
  if (t.edit) t.edit.redraw = true;
  const scale = stageScale();
  t.canvas.style.width = VIEW.w + 'px';
  t.canvas.style.height = VIEW.h + 'px';
  t.density = Math.min(devicePixelRatio || 1, t.renderer ? (t.density || 1) : 1.5);
  const pr = t.density * scale;
  t.pr = pr;
  if (t.renderer) {
    t.renderer.setPixelRatio(pr);
    t.renderer.setSize(VIEW.w, VIEW.h, false);
  } else {
    t.canvas.width = Math.round(VIEW.w * pr);
    t.canvas.height = Math.round(VIEW.h * pr);
  }
  clampCam(t, t.cam);
  if (t.selected && !t.card.hidden && !t.edit && !t.closing) frameCard(t);
  else if (t.goal) clampCam(t, t.goal);
}

// ───────── three.js 마을 ─────────
let THREE = null, mergeGeometries = null;

async function initGL(t) {
  THREE = THREE || await import('../../vendor/three/three.module.js');
  mergeGeometries = mergeGeometries || (await import('../../vendor/three/addons/utils/BufferGeometryUtils.js')).mergeGeometries;
  const renderer = new THREE.WebGLRenderer({ canvas: t.canvas, antialias: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const sky = {};
  const skyLoader = new THREE.TextureLoader();
  for (const key of ['day', 'night']) {
    const tex = skyLoader.load('assets/img/ui/sky_' + key + '.webp', () => {
      if (t.renderer === renderer && t.lightKey === key) scene.background = tex;
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    sky[key] = tex;
  }
  const hemi = new THREE.HemisphereLight(0xfff3de, 0xeac596, 1.86);
  const sun = new THREE.DirectionalLight(0xffe2b8, 1.48);
  sun.position.set(-18, 30, 14);
  scene.add(hemi, sun);
  const kit = makeKit();
  Object.assign(t, { renderer, scene, camera, hemi, sun, sky, kit, spin: [], puffs: [], water: [] });
  // 마을 에셋 팩: 처음엔 받으면서 진행률 표시 → 다음부터 기기 캐시. 실패 · 오프라인 · 건너뛰기면 앱에 든 소형본
  // (__TOWN_LEGACY: 측정용 — 팩 이전 방식, Drive 원본 GLB 를 그대로 읽고 런타임에 텍스처를 줄인다)
  const legacy = !!globalThis.__TOWN_LEGACY;
  t.timings.renderer = Math.round(performance.now() - t.t0);
  const views = [t.cam, t.goal].filter(Boolean).map(c => townView(c, VIEW.w, VIEW.h));
  if (!legacy) {
    const want = new Set([...entryDetail(S, views)].map(townPropFile));
    const skip = new Promise(done => { t.skipPack = done; });
    // 앱에 모든 소형본이 들어 있다. 먼 서버가 응답하지 않아도 접속을 기다리며 멈추지 않는다.
    const budget = setTimeout(t.skipPack, 480);
    try {
      t.pack = await ensureTownPack({ want, onlyWanted: true, onProgress: p => packProgress(t, p), skip });
    } finally { clearTimeout(budget); t.skipPack = null; }
    if (cur !== t || t.closing) return;
  }
  t.timings.pack = Math.round(performance.now() - t.t0);
  t.layer = await createTownLayer(THREE, S, { mat: kit.mat, lean: true, maxTex: 512, slim: true, url: t.pack?.url, views });
  if (cur !== t || t.closing) return;
  t.timings.models = Math.round(performance.now() - t.t0);
  buildTown(t);
  t.timings.ground = Math.round(performance.now() - t.t0);
  buildWalkerMeshes(t);
  buildGifts(t);
}

// ───────── 마을 산책 선물(data/town_walk.js) ─────────
/** 오늘 상태: 날이 바뀌었으면 비운다 */
function walkToday() {
  const day = dayKey();
  if (S.walk?.day !== day) S.walk = { day, got: [] };
  return S.walk;
}
function updateFootpaths(t) {
  const items = blockers(S, -1, true);
  const gift = t.gifts?.[0];
  if (gift) items.push([gift.x, gift.z, 1.8]);
  t.walkGrid = walkGrid(items);
}
let giftTex = null;
function buildGifts(t) {
  t.giftMats?.forEach(m => m.dispose());
  for (const item of t.gifts || []) t.scene.remove(item.g);
  const w = walkToday();
  t.giftDay = w.day;
  t.gifts = [];
  // 화면에는 하나의 선물 터치 영역만 둔다. 세 번 열어도 목표 위치가 바뀌지 않는다.
  const items = remainingGifts(w, ZONES.filter(z => landOwned(S, z.id)).map(z => z.id));
  if (!giftTex) {
    giftTex = new THREE.TextureLoader().load('assets/img/icons/gift.webp');
    giftTex.colorSpace = THREE.SRGBColorSpace;
  }
  const mat = new THREE.SpriteMaterial({ map: giftTex, alphaTest: .25 });
  for (const sp of items) {
    const box = new THREE.Sprite(mat); box.center.set(.5, 0);
    const g = new THREE.Group(); g.add(box); g.position.set(sp.x, 0, sp.z); g.name = 'walkGift:' + sp.id;
    g.visible = !t.gifts.length;
    t.scene.add(g);
    t.gifts.push({ ...sp, g, box });
  }
  updateFootpaths(t);
  t.giftMats = [mat];
  walkChip(t);
}
function walkChip(t) {
  const el = t.root?.querySelector('#walk-chip'); if (!el) return;
  const got = walkToday().got.length;
  el.replaceChildren(h('img', { src: 'assets/img/icons/gift.webp', width: 27, height: 27, alt: '산책 선물 ' }), got >= TOWN_WALK.perDay ? ' 다 찾음' : ` ${got}/${TOWN_WALK.perDay}`);
  el.classList.toggle('done', got >= TOWN_WALK.perDay);
}
/** 누른 자리 가까이에 선물이 있으면 연다 → true */
function tapGift(t, x, y) {
  if (t.giftDay !== dayKey()) { if (t.scene) buildGifts(t); return false; }
  const best = t.gifts?.[0];
  if (!best || !best.g.visible) return false;
  const p = project(best.x, .8, best.z, t.cam, VIEW.w, VIEW.h);
  const hit = Math.max(TOWN_WALK.tapPx, 22 / stageScale());
  if (Math.abs(p.x-x) > hit || Math.abs(p.y-y) > hit) return false;
  const w = walkToday();
  if (w.got.includes(best.id) || w.got.length >= TOWN_WALK.perDay) return false;
  const r = walkReward(coinsPerTick(S, { live: false }), w.got.length);
  w.got.push(best.id);
  grant(r, 'town_walk');
  t.scene.remove(best.g); t.gifts.shift();
  if (t.gifts.length) t.gifts[0].g.visible = true;
  else updateFootpaths(t);
  saveState();
  sfx.coin?.() ?? sfx.tap();
  toast(`산책 선물! 골드 +${r.gold.toLocaleString()}${r.gems ? ` · 냥젤리 +${r.gems}` : ''}`);
  emit('progress', 'gift', 1);
  walkChip(t);
  return true;
}

/** 기기 부하 재기: 텍스처 · 도형 수, 텍스처 GPU 메모리 어림(밉맵 포함 ×4/3), 삼각형 */
function gpuInfo(t) {
  const seen = new Set(); let tex = 0, tris = 0;
  t.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position?.count || 0) / 3;
    tris += n * (o.isInstancedMesh ? o.count : 1);
    for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v?.isTexture && v.image && !seen.has(v.image)) {
      seen.add(v.image); const im = v.image; if (im?.width) // LOD 복제는 같은 그림을 나눠 쓴다 → 그림 기준으로 센다
      tex += im.width * im.height * 4 * 4 / 3;
    }
  });
  return { textures: t.renderer.info.memory.textures, geometries: t.renderer.info.memory.geometries, texMB: +(tex / 1048576).toFixed(1), tris: Math.round(tris) };
}

function packProgress(t, { done, total, files, of }) {
  const box = t.root.querySelector('.town-dl');
  if (!box || !total) return;
  box.hidden = false;
  const k = Math.min(1, done / total), mb = (b) => (b / 1048576).toFixed(1);
  box.querySelector('.town-dl-bar i').style.width = (k * 100).toFixed(1) + '%';
  box.querySelector('.town-dl-num').textContent = `${mb(done)} / ${mb(total)} MB · ${Math.round(k * 100)}% (${files}/${of})`;
}

function makeKit() {
  const mats = new Map(), geos = [], texs = [];
  const mat = (color, extra) => {
    const key = color + (extra ? JSON.stringify(extra) : '');
    if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra }));
    return mats.get(key);
  };
  const geo = (g) => (geos.push(g), g);
  return { mat, geo, texs, staticMaterials: () => new Set(mats.values()), dispose() { mats.forEach((m) => m.dispose()); geos.forEach((g) => g.dispose()); texs.forEach((x) => x.dispose()); } };
}

function buildTown(t) {
  const { scene, kit } = t;
  const { mat, geo } = kit;
  const G = {
    box: geo(new THREE.BoxGeometry(1, 1, 1)),
    cyl: geo(new THREE.CylinderGeometry(1, 1, 1, 16)),
    cyl6: geo(new THREE.CylinderGeometry(1, 1, 1, 6)),
    cone4: geo(new THREE.ConeGeometry(1, 1, 4)),
    cone8: geo(new THREE.ConeGeometry(1, 1, 8)),
    prism: geo(new THREE.CylinderGeometry(1, 1, 1, 3)),
    ball: geo(new THREE.IcosahedronGeometry(1, 1)),
  };
  t.G = G;
  const add = (g, color, [x, y, z], [sx, sy, sz], rot, parent = scene, extra) => {
    const m = new THREE.Mesh(g, typeof color === 'string' ? mat(color, extra) : color);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    if (rot) m.rotation.set(...rot);
    parent.add(m);
    return m;
  };
  // 상자: 바닥 중앙 (x, z), 높이 hgt
  const block = (x, z, w, d, hgt, color, y = 0, parent) => add(G.box, color, [x, y + hgt / 2, z], [w, hgt, d], null, parent);
  // 박공지붕: 용마루가 x 방향인 삼각 기둥. len = 용마루 길이, wd = 지붕 폭(앞뒤), hgt = 높이, y = 처마 높이
  const roof = (x, z, len, wd, hgt, y, color) => {
    const m = add(G.prism, color, [x, y + hgt / 3, z], [wd / 1.732, len, hgt / 1.5]);
    m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Math.PI / 2, 0);
    return m;
  };
  const sign = (text, x, y, z, w, bg = '#fff6e4', fg = '#7a4e36', hgt = 0.9) => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = Math.round(512 * hgt / w);
    const g = c.getContext('2d');
    g.fillStyle = bg; g.beginPath(); g.roundRect(6, 6, c.width - 12, c.height - 12, 26); g.fill();
    g.lineWidth = 10; g.strokeStyle = '#96644a'; g.stroke();
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${Math.round(c.height * 0.56)}px Jua, sans-serif`;
    g.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 40);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    kit.texs.push(tex);
    const m = new THREE.Mesh(geo(new THREE.PlaneGeometry(w, hgt)), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    kit.texs.push({ dispose: () => m.material.dispose() });
    m.position.set(x, y, z);
    m.rotation.order = 'YXZ'; m.rotation.set(-PITCH * 0.75, YAW, 0); // 카메라 쪽으로 돌리고 젖혀 글씨가 납작해 보이지 않게
    scene.add(m);
    return m;
  };
  t.make = { add, block };

  // 12-15 아이소메트릭 · 땅 넓히기 재설계: 마을은 잔디 섬 하나(game/town_scene.js). 내 땅(data/town_land.js)에만 구역이 서고,
  // 건물 · 나무 · 소품은 땅마다 설계한 자리(data/town_plots.js) — 코드 상자 집 · 공 모양 나무 · 둘레 숲 · 섬 밖 이웃 동네는 없앴다('찰흙').
  const own = (id) => landOwned(S, id);

  // ── 베이커리(늘 내 땅): GLB 건물, 없으면 코드 건물 ──
  const bx = -9.5, bz = -9.2;
  if (t.layer.useCode('bakery_building')) {
  block(bx, bz, 9, 6, 4, '#fff1dc');
  block(bx, bz, 9.3, 6.3, 0.35, '#e5b98b');
  roof(bx, bz, 9.8, 6.8, 2.4, 4, '#e8885a');
  block(bx + 2.6, bz - 1.2, 0.9, 0.9, 2.2, '#c97b54', 4.4); // 굴뚝
  t.chimney = [bx + 2.6, 6.8, bz - 1.2];
  for (let i = 0; i < 9; i++) block(bx - 4 + i * 1 + 0.5, bz + 3.45, 1, 0.9, 0.25, i % 2 ? '#fffaf0' : '#f2735c', 2.9); // 차양
  block(bx, bz + 3.02, 1.5, 0.1, 2.3, '#a8693f');                       // 문
  for (const dx of [-3, 3]) { block(bx + dx, bz + 3.02, 2, 0.1, 1.4, '#bfe6f5', 0.9); block(bx + dx, bz + 3.04, 2.2, 0.08, 0.16, '#fffaf0', 0.8); }
  sign('치즈냥 베이커리', bx, 4.45, bz + 3.7, 5.2, '#ffd36a', '#7a4e36', 1.0);
  } else { scene.add(t.layer.base.bakery_building); t.chimney = null; }

  // 굴뚝 연기(코드 베이커리일 때만)
  for (let i = 0; i < 5; i++) t.puffs.push(add(G.ball, '#ffffff', [0, 0, 0], [0.4, 0.4, 0.4], null, scene, { transparent: true, opacity: 0.7 }));
  // 섬 · 땅 그림 · 땅 설계 건물/나무/소품 · 구름(잠긴 땅)
  const owned = ZONES.map((z) => z.id).filter(own);
  // 큰길은 물결 곡선, 샛길은 길 노드 → 굽이 → 구역 노드로 한 번 굽는 곡선
  const roads = [{ pts: mainRoadLine(NODES.west[0], NODES.east[0]), w: ROAD_W, kind: 'cobble' }, { pts: southRoadLine(ROAD_Z + 1, NODES.southEnd[1]), w: ROAD_W, kind: 'cobble' }];
  for (const [g, n] of SPURS) {
    const zone = zoneAt(...NODES[n]); // 잠긴 땅 샛길도 그린다 — 그 땅 위는 안개가 덮고(미리보기), 큰길에서 안개 속으로 이어지는 길이 보인다
    if (zone?.id === 'front' || zone?.id === 'bakery') continue; // 문 앞 마당은 나무 데크가 길
    const pts = [NODES[g], NODES[`${n}_bend`], NODES[n]].filter(Boolean);
    roads.push({ pts, w: ['plaza', 'shops', 'station'].includes(zone?.id) ? 1.8 : 1.6, kind: ['plaza', 'shops', 'station', 'lot'].includes(zone?.id) ? 'stone' : 'dirt' });
  }
  const extra = t.layer.base.bakery_building ? [[-9.5, -8.95, 4.9, 3.65, 6.6]] : [[bx, bz, 4.6, 3.1, 6]];
  t.ground = t.layer.ground({ owned, roads, cross: [ROAD_X, ROAD_Z, 4.2], shadows: sceneShadows(owned, t.layer.ids, extra, plotGLBList(S)) });
  if (t.ground) scene.add(t.ground.group);
  // 구역 단계 소품(GLB) · 바닥 교체(분수 등)
  scene.add(t.layer.props);
  for (const id of ['plaza_fountain', 'shops_milk_shop']) if (t.layer.base[id]) scene.add(t.layer.base[id]);
  for (const m of t.water) m.userData.y0 = m.position.y;
  for (const o of [...t.water, ...t.puffs]) if (o) o.userData.dyn = true;
  mergeStatic(t);
}

/** 움직이지 않는 메시를 재질별로 한 덩어리로 합친다 (드로우콜 수백 → 수십) */
function mergeStatic(t) {
  // LOD와 경계를 공유하는 GLB 메시를 합치면 카메라 밖에서도 계속 그려진다.
  const groups = new Map(), drop = [], materials = t.kit.staticMaterials();
  const dyn = (o) => { for (; o; o = o.parent) if (o.userData.dyn) return true; return false; };
  t.scene.updateMatrixWorld(true);
  t.scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !materials.has(o.material) || o.material.transparent || dyn(o)) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    if (!groups.has(o.material)) groups.set(o.material, []);
    groups.get(o.material).push(g);
    drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const [m, list] of groups) {
    const g = t.kit.geo(mergeGeometries(list));
    list.forEach((x) => x.dispose());
    t.scene.add(new THREE.Mesh(g, m));
  }
  // 빈 그룹(벤치 등) 정리
  t.scene.children.filter((o) => o.isGroup && !o.children.length).forEach((o) => t.scene.remove(o));
}

/** 산책·배달과 손님은 리깅된 마을 고양이. 지정된 외모의 내 고양이·마롱과 모델 누락 시에만 원화로 대체한다. */
const WALKER_STICKERS = ['tuxedo_cat', 'siamese_cat', 'ragdoll_grey', 'persian_white', 'longhair_tabby', 'tabby_cat_grey', 'blue_bicolor_cat', 'white_cat_bow', 'grey_cat_bowtie', 'brown_cat_gingham', 'odd_eye_white_cat', 'cream_cat_apron'];
const MY_CAT_STICKER = 'chef_cat_orange';
/** 손님 수 상한: 손님 그림 수보다 적어 같은 그림이 두 번 걷지 않는다(마롱이 있으면 흰 페르시안 하나를 빼도 남는다) */
export const GUEST_MAX = Math.min(10, WALKER_STICKERS.length - 1);
function walkerArt(w, i) {
  if (w.kind === 'cat') return MY_CAT_STICKER;
  if (w.kind === 'neighbor') return MARONG_STICKER;
  if (w.kind === 'cart') return 'bread_basket';
  return WALKER_STICKERS[i % WALKER_STICKERS.length];
}

function buildWalkerMeshes(t) {
  const { add } = t.make, { kit, walkers } = t;
  const loader = new THREE.TextureLoader(), mats = new Map();
  const ground = kit.geo(new THREE.PlaneGeometry(1, 1));
  const shadow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const changed = () => { if (t.edit) t.edit.redraw = true; };
  const load = (name, m, ready) => {
    const tex = loader.load((name.includes('/') ? 'assets/img/' : STICKER_DIR) + name + '.webp', () => {
      if (t.kit !== kit || t.finished) return tex.dispose();
      m.map = tex; m.needsUpdate = true;
      ready(tex.image.width / tex.image.height); changed();
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    kit.texs.push(tex, m);
  };
  load('pet/ground', shadow, () => { shadow.opacity = .68; });
  const spriteMat = name => {
    if (!mats.has(name)) {
      const m = new THREE.SpriteMaterial({ opacity: 0, alphaTest: .35 });
      load(name, m, ar => {
        m.opacity = 1; m.userData.ar = ar;
        for (const w of walkers) if (w.sprite?.material === m) fitSprite(w);
      });
      mats.set(name, m);
    }
    return mats.get(name);
  };
  function fitSprite(w) {
    const ar = w.sprite.material.userData.ar || .8;
    const h = w.kind === 'cat' ? 1.7 : w.kind === 'neighbor' ? 1.55 : 1.35;
    w.sprite.scale.set(h * ar * Math.sign(w.sprite.scale.x || 1), h, 1);
  }
  stickerManifest().then(m => {
    for (const w of walkers) if (w.sticker) {
      w.face = m.items?.[w.sticker]?.face ?? 1; w.faceKnown = true;
    }
  });
  const skins = WALK_CATS.map(id => walkSkin(THREE, t.layer.glbObj(id), id));
  kit.texs.push(...skins.filter(Boolean));
  t.motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  walkers.forEach((w, i) => {
    const g = new THREE.Group();
    t.scene.add(g); w.mesh = g;
    // 접지점은 본·카메라에 딸려 들리지 않는다.
    const sh = add(ground, shadow, [0, .055, 0], [1.15, .64, 1], [-Math.PI / 2, 0, 0], g);
    sh.renderOrder = 1;
    if (w.kind === 'cart') {
      const bike = t.layer.glbObj(WALKER_GLB.cart, 1.5);
      if (bike) { g.add(bike); w.glbBody = bike; sh.scale.set(1.9, .88, 1); return; }
    }
    const cargo = w.breadMesh = new THREE.Sprite(spriteMat(w.kind === 'delivery' ? 'bread_basket' : 'desserts/croissant'));
    const skin = ['stroll', 'delivery', 'guest'].includes(w.kind) && skins[i % skins.length];
    if (skin) {
      const rig = w.body3d = walkRig(THREE, skin, w.kind === 'guest' ? 1.40 : 1.62, i * 1.77);
      kit.texs.push(rig);
      g.add(rig.mesh);
      // 빵은 손의 로컬 좌표에 고정한다. 뒷모습에서는 몸 뒤에 가려진다.
      rig.grip.add(cargo);
      cargo.position.set(.095, -.29, .265);
      const size = w.kind === 'delivery' ? .84 : .58;
      cargo.scale.set(size, size * .76, 1);
      return;
    }
    const body = w.body3 = new THREE.Group(); g.add(body);
    w.sticker = walkerArt(w, i); w.face = 1;
    w.sprite = new THREE.Sprite(spriteMat(w.sticker));
    w.sprite.center.set(.5, .02); body.add(w.sprite); fitSprite(w);
    cargo.position.set(.32, .45, .24); cargo.scale.set(.54, .41, 1); body.add(cargo);
  });
}

function drawGL(t) {
  const { renderer, scene, camera, cam } = t;
  const w = VIEW.w, hgt = VIEW.h;
  const { ppu } = viewSpan(w, hgt, cam.zoom);
  camera.left = -w / 2 / ppu; camera.right = w / 2 / ppu; camera.top = hgt / 2 / ppu; camera.bottom = -hgt / 2 / ppu;
  camera.updateProjectionMatrix();
  const D = 120;
  camera.position.set(...cameraPos(cam, D));
  camera.lookAt(cam.cx, 0, cam.cz);
  // 낮밤: 2D 베이커리와 같은 시계
  if (t.frames % 30 === 1) {
    const d = dayState();
    renderer.setClearColor(d.skyBot);
    t.lightKey = d.dark > .55 ? 'night' : 'day';
    const sky = t.sky[t.lightKey];
    if (sky.image) t.scene.background = sky;
    t.hemi.intensity = 1.86 - d.dark * .74;
    t.sun.intensity = 1.48 * (1 - d.dark * .76);
    t.hemi.color.set(d.tint).lerp(new THREE.Color(0xfff2dc), .4);
  }
  // 움직이는 것들
  for (const s of t.spin) s.obj.rotation[s.axis] = -t.time * s.speed;
  if (t.spout) t.spout.scale.y = 0.6 + Math.sin(t.time * 6) * 0.08;
  t.water.forEach((m, i) => { m.position.y = m.userData.y0 + Math.sin(t.time * 2 + i) * 0.015; });
  t.puffs.forEach((p, i) => {
    p.visible = !!t.chimney; if (!t.chimney) return; // GLB 건물이면 굴뚝 연기 없음
    const k = (t.time * 0.35 + i / t.puffs.length) % 1;
    p.position.set(t.chimney[0] + Math.sin(k * 5 + i) * 0.3, t.chimney[1] + k * 3.2, t.chimney[2] - k * 0.6);
    p.scale.setScalar(0.3 + k * 0.7);
    p.material.opacity = 0.75 * (1 - k);
  });
  let actorTris = 0;
  const reduced = t.motionQuery?.matches;
  for (const wk of t.walkers) {
    const m = wk.mesh;
    m.visible = wk.vis;
    if (!wk.vis) continue;
    m.position.set(wk.x, 0, wk.z);
    if (wk.body3d) {
      const rig = wk.body3d;
      const p = project(wk.x, rig.height * .5, wk.z, cam, w, hgt);
      const size = ppu * rig.height;
      const nx = Math.abs(p.x - w / 2) * 2, ny = Math.abs(p.y - hgt / 2) * 2;
      m.rotation.y = wk.walkYaw ?? wk.dir;
      wk.breadMesh.visible = !!wk.bread;
      if (nx > w + 2 * size || ny > hgt + 2 * size) {
        m.visible = false; rig.culled++; rig.next = 0;
        continue;
      }
      actorTris += updateWalk(rig, wk, t.time, Math.max(nx / w, ny / hgt), size * t.pr, reduced);
      continue;
    }
    if (wk.glbBody) m.rotation.y = wk.dir + Math.PI / 2; // 빵 자전거는 옆으로 길다
    if (wk.sprite) { // 얼굴이 화면에서 가는 쪽을 보게: 가는 쪽(stepWalker 가 정한 wk.right) × 그림이 원래 보는 쪽(stickers.json face — 스티커마다 다르다)
      wk.sprite.scale.x = Math.abs(wk.sprite.scale.x) * walkerFlip(0, wk.face, wk.right ?? true).sx;
    }
    if (wk.body3) {
      wk.body3.position.y = Math.abs(Math.sin(wk.bob)) * (wk.state === 'rest' ? 0.02 : 0.12);
      if (!wk.sprite) wk.body3.rotation.z = Math.sin(wk.bob) * (wk.state === "rest" ? 0.02 : 0.08);
      wk.breadMesh.visible = !!wk.bread;
    }
  }
  const gift = t.gifts?.[0];
  if (gift) {
    gift.g.visible = !t.edit;
    gift.box.scale.setScalar(Math.min(2.3, Math.max(1.1, 1.75 / t.cam.zoom)));
    gift.box.position.y = Math.abs(Math.sin(t.time * 2.4)) * .15;
  }
  t.ground?.update?.(t.time);
  t.walkTris = actorTris;
  t.layer?.update(cam, w, hgt, { budget: Math.max(0, TOWN_LAYER_BUDGET - actorTris) }); // 화면 삼각형 예산: 화면 밖 GLB 는 끄고 먼 것부터 단순한 판으로(game/town_lod.js)
  renderer.render(scene, camera);
}

function disposeGL(t) {
  if (!t.renderer) return;
  t.kit.dispose();
  t.layer?.dispose(); t.layer = null;
  t.pack?.release();
  t.giftMats?.forEach((m) => m.dispose()); t.gifts = [];
  t.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
  for (const tex of Object.values(t.sky || {})) tex.dispose();
  t.renderer.dispose();
  t.renderer.forceContextLoss?.();
  t.renderer = null;
}

// ───────── 2D 폴백 (WebGL 불가) ─────────
function initFlat(t) { t.ctx = t.canvas.getContext('2d'); }

function drawFlat(t) {
  const g = t.ctx, pr = t.pr || 1, W = VIEW.w, H = VIEW.h;
  const P = (x, z, y = 0) => project(x, y, z, t.cam, W, H);
  g.setTransform(pr, 0, 0, pr, 0, 0);
  g.fillStyle = '#bfe09a'; g.fillRect(0, 0, W, H);
  const quad = (x0, z0, x1, z1, color, y = 0) => {
    const a = P(x0, z0, y), b = P(x1, z1, y);
    g.fillStyle = color; g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  };
  for (const z of ZONES) if (z.id !== 'park' && z.id !== 'farm') quad(...z.rect, z.color);
  for (const [a, b] of ROADS) {
    const [ax, az] = NODES[a], [bx, bz] = NODES[b];
    const main = MAIN_NODES.has(a) && MAIN_NODES.has(b), r = (main ? ROAD_W : 1.8) / 2;
    quad(Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r, main ? '#d8c4a2' : '#ecdcbf');
  }
  // 건물은 앞면만 세운 상자로
  const house = (x, z, w, d, hgt, wall, roof) => {
    const a = P(x - w / 2, z + d / 2), b = P(x + w / 2, z + d / 2, hgt), top = P(x - w / 2, z - d / 2, hgt);
    g.fillStyle = roof; g.fillRect(a.x, top.y, b.x - a.x, b.y - top.y);
    g.fillStyle = wall; g.fillRect(a.x, b.y, b.x - a.x, a.y - b.y);
    g.strokeStyle = '#96644a'; g.lineWidth = 2; g.strokeRect(a.x, top.y, b.x - a.x, a.y - top.y);
  };
  house(-9.5, -9.2, 9, 6, 4, '#fff1dc', '#e8885a');
  [0, 1, 2].forEach((i) => house(21.8 + i * 3.7, -8.4, 3.3, 4.4, 3, ['#fbd3dc', '#d3e6f8', '#e9d6f8'][i], ['#f08ca2', '#6fa7d9', '#a77ad9'][i]));
  for (let i = 0; i < 6; i++) house(10.5 + (i % 3) * 7.5, 10.2 + ((i / 3) | 0) * 6.6, 3.6, 3.2, 2.2, '#fde8cf', '#e8885a');
  house(-20.3, -9.5, 4.4, 4.6, 2.6, '#de6b52', '#a8483a');
  const f = P(12.5, -7.5); g.fillStyle = '#8fd4f2'; g.beginPath(); g.ellipse(f.x, f.y, 2.2 * viewSpan(W, H, t.cam.zoom).ppu, 1.8 * viewSpan(W, H, t.cam.zoom).ppu, 0, 0, 7); g.fill();
  for (const w of [...t.walkers].sort((a, b) => a.z - b.z)) {
    if (!w.vis) continue;
    const p = P(w.x, w.z), r = (w.kind === 'cat' ? 0.5 : 0.38) * viewSpan(W, H, t.cam.zoom).ppu;
    g.fillStyle = w.body; g.strokeStyle = '#7a4e36'; g.lineWidth = 2;
    g.beginPath(); g.arc(p.x, p.y - r, r, 0, 7); g.fill(); g.stroke();
  }
}
