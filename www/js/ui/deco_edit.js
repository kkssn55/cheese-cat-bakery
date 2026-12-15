// 마을 꾸미기 모드(12-15): 마을 화면 위에 덮는 편집기. 아래 서랍(보관함 · 상점)에서 장식을 골라 내 땅에 놓고, 끌어 옮기고, 돌리고, 보관한다.
// 규칙 · 세이브는 core/deco.js(편집 세션 — 완료해야 저장, 취소하면 그대로). 이 파일은 화면 · 입력만.
//
// 마을 화면(ui/town.js)과는 어댑터 하나로만 만난다 — 마을 비주얼(섬 · 땅 조각 · 카메라)이 바뀌어도 이 파일은 그대로:
//   const ctl = enterDecoEdit({
//     root,                 // 마을 화면 뿌리 요소(여기에 서랍 · 버튼을 붙이고, 편집 중 포인터를 먼저 받는다)
//     THREE, scene,         // 유령 · 자리 표시 · 내 땅 표시를 넣을 장면
//     view: { w, h },       // 입력 좌표계(VIEW px). 포인터는 root 크기 → 이 좌표로 바꿔 넘긴다
//     toGround(sx, sy),     // 화면(VIEW px) → 땅 { x, z }
//     toScreen(x, y, z),    // 땅 → 화면(VIEW px) { x, y }
//     panBy(sx, sy),        // 화면(VIEW px) 만큼 카메라를 민다(편집 중 빈 땅을 끌면)
//     zoomBy?(k, sx, sy),   // 휠 · 핀치 확대(없으면 편집 중 확대 없음)
//     makeObj(glb, s),      // 장식 GLB 복제본(Object3D) — 아직 못 읽었으면 null
//     objOf(uid),           // 마을이 이미 세운 놓인 장식(decoRenderList 의 uid) — 없으면 null(편집기가 새로 만든다)
//     land,                 // 놓을 땅 { rects, blockers, road } — 없으면 core/deco.js zoneLand(S)
//     groundY?,             // 땅 높이(고원 위 섬이면 그 높이, 기본 0). toGround 는 이 높이 평면으로 풀어 준다
//     onExit(changed),      // 끝남. changed 면 마을이 decoRenderList(S) 로 장식을 다시 세운다
//   });
//   매 프레임 ctl.frame() — 확인 버튼을 고른 장식 위에 따라 붙인다. 마을을 닫을 때 ctl.exit(false).
//
// 조작: 서랍 카드 톡 → 화면 가운데에 유령 · 유령을 끌어 옮김(0.5칸) · 빈 땅 톡 → 그 자리로 · ↻ 돌리기 · ✓ 놓기
//       고른 것이 없을 때 놓인 장식 톡 → 고르기(옮기기 · 돌리기 · 보관). 빈 땅 끌기 = 둘러보기.
import { S, saveState } from '../core/state.js';
import { on } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import { grant } from '../game/meta.js';
import { DECO, DECO_BY_ID, DECO_CATS, decoRadius, decoHeight } from '../data/deco_shop.js';
import {
  decoState, zoneLand, beginEdit, editPlace, editMove, editStore, editStoreAll, editUndo, commitEdit, cancelEdit,
  editProblem, findPlaced, editInv, snap, turn,
} from '../core/deco.js';
import { decoShopBody, beautyLine, DECO_ICON } from './deco_shop.js';
import { h } from './dom.js';
import { toast, confirmDialog } from './ui.js';

const TAP_PX = 10, TAP_MS = 450, GHOST_HIT = 64;
let active = null;
const gy = (c) => c.host.groundY || 0;
on('decoBought', () => active && draw(active)); // 상점(창 · 서랍)에서 사면 서랍을 새로 그린다 — 버스는 떼는 길이 없어 한 번만 단다
export const decoEditing = () => active;
/** 테스트 · 디버그용 */
export const decoEditState = () => active && {
  tab: active.tab, sel: active.sel && { id: active.sel.id, uid: active.sel.uid, x: active.sel.x, z: active.sel.z, rot: active.sel.rot, bad: problem(active) },
  placed: active.E.draft.placed.length, inv: { ...active.E.draft.inv }, changed: active.E.changed, undo: active.E.hist.length,
};

/** 꾸미기 모드 시작 → 컨트롤러 */
export function enterDecoEdit(host) {
  if (active) return active;
  decoState(S);
  const land = host.land || zoneLand(S);
  const c = active = {
    host, land, E: beginEdit(S, land), tab: 'inv', cat: 'all', sel: null, objs: new Map(), made: new Set(), hidden: new Set(), off: [],
  };
  host.root.classList.add('deco-editing');
  c.top = h('div', { class: 'deco-top' });
  c.drawer = h('div', { class: 'deco-drawer', id: 'deco-drawer' });
  c.tools = h('div', { class: 'deco-tools', hidden: true });
  host.root.append(c.top, c.drawer, c.tools);
  // 장면: 내 땅 표시 · 고른 장식 자리 원
  const { THREE, scene } = host;
  c.group = new THREE.Group(); c.group.name = 'deco-edit'; c.group.position.y = gy(c);
  // 바닥 표시: 마을 카메라는 멀리 있어 0.0x 높이 차로는 땅 무늬와 깊이가 겹쳐 묻힌다 → 깊이를 앞으로 당겨(polygonOffset) 땅 위에 덮고, 건물 · 장식 뒤로는 가린다
  const flat = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 };
  // 내 땅: 크림빛 덮개 + 금빛 테두리(밝은 잔디 위에서도 어디까지가 내 땅인지 보이게)
  c.landMat = new THREE.MeshBasicMaterial({ color: 0xfff4cf, opacity: 0.42, ...flat });
  c.edgeMat = new THREE.MeshBasicMaterial({ color: 0xe3a23b, opacity: 0.9, ...flat });
  const strip = (w, d, x, z, mat, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.renderOrder = 1; c.group.add(m); };
  const E = 0.16;
  for (const [x0, z0, x1, z1] of land.rects) {
    strip(x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2, c.landMat, 0.02);
    strip(x1 - x0, E, (x0 + x1) / 2, z0 + E / 2, c.edgeMat, 0.03); strip(x1 - x0, E, (x0 + x1) / 2, z1 - E / 2, c.edgeMat, 0.03);
    strip(E, z1 - z0, x0 + E / 2, (z0 + z1) / 2, c.edgeMat, 0.03); strip(E, z1 - z0, x1 - E / 2, (z0 + z1) / 2, c.edgeMat, 0.03);
  }
  c.ringMat = new THREE.MeshBasicMaterial({ color: 0x7ccf6a, opacity: 0.8, ...flat });
  c.ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), c.ringMat);
  c.disc = new THREE.Mesh(new THREE.CircleGeometry(0.82, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7ccf6a, opacity: 0.28, ...flat }));
  for (const m of [c.ring, c.disc]) { m.position.y = 0.04; m.visible = false; m.renderOrder = 2; c.group.add(m); }
  scene.add(c.group);
  // 놓인 장식(마을이 세운 것)을 편집기가 맡는다
  for (const p of c.E.draft.placed) { const o = host.objOf?.(p.uid); if (o) c.objs.set(p.uid, o); }
  sync(c);
  bindInput(c);
  draw(c);
  sfx.pop?.();
  return c;
}

// ───────── 서랍 · 위 버튼 ─────────
function draw(c) {
  const E = c.E;
  c.top.replaceChildren(
    h('b', { class: 'deco-title' }, '마을 꾸미기'),
    h('button', { class: 'btn ghost mini-btn', id: 'deco-undo', disabled: !E.hist.length, onTap: () => { if (editUndo(E)) { sfx.tap(); deselect(c); sync(c); draw(c); } } }, '↶ 되돌리기'),
    h('button', { class: 'btn ghost mini-btn', id: 'deco-clear', disabled: !E.draft.placed.length, onTap: async () => {
      if (!(await confirmDialog('놓은 장식을 모두 보관함에 넣을까요?'))) return;
      deselect(c); editStoreAll(E); sync(c); draw(c);
    } }, '모두 보관'),
    h('button', { class: 'btn ghost mini-btn', id: 'deco-cancel-all', onTap: () => exit(c, false) }, '취소'),
    h('button', { class: 'btn mini-btn', id: 'deco-done', onTap: () => exit(c, true) }, '완료'));
  const st = { tab: c.tab === 'shop' ? 'shop' : 'inv', cat: c.cat };
  const redraw = () => { c.tab = st.tab; c.cat = st.cat; draw(c); };
  let body;
  if (c.tab === 'shop') body = decoShopBody(st, redraw, { edit: E, placed: E.draft.placed, onBought: () => draw(c) });
  else {
    const tabs = h('div', { class: 'deco-tabs' },
      h('button', { class: 'tab on', 'data-deco-tab': 'inv' }, '보관함'),
      h('button', { class: 'tab', 'data-deco-tab': 'shop', onTap: () => { sfx.tap(); c.tab = 'shop'; draw(c); } }, '상점'),
      h('div', { class: 'deco-cats' }, ...[['all', '전체'], ...DECO_CATS].map(([k, label]) =>
        h('button', { class: 'chip' + (c.cat === k ? ' on' : ''), 'data-deco-cat': k, onTap: () => { sfx.tap(); c.cat = k; draw(c); } }, label))));
    const mine = DECO.filter((d) => (c.cat === 'all' || d.cat === c.cat) && editInv(E, d.id) > 0);
    body = h('div', { class: 'deco-shop' }, beautyLine(E.draft.placed), tabs,
      mine.length ? h('div', { class: 'deco-row' }, ...mine.map((d) => h('button', { class: 'deco-card inv' + (c.sel?.id === d.id && !c.sel.uid ? ' on' : ''), 'data-inv': d.id, onTap: () => pickNew(c, d.id) },
        h('img', { src: DECO_ICON(d.id), alt: '', draggable: false }), h('b', { class: 'nm' }, d.name), h('span', { class: 'count' }, `×${editInv(E, d.id)}`))))
        : h('p', { class: 'deco-empty' }, '보관함이 비었어요. ', h('button', { class: 'btn', id: 'deco-go-shop', onTap: () => { c.tab = 'shop'; draw(c); } }, '상점에서 고르기')));
  }
  c.drawer.replaceChildren(body);
  c.drawer.classList.toggle('shop', c.tab === 'shop');
}

// ───────── 장면 맞추기 ─────────
/** 초안 목록에 맞춰 장식 물체를 보이고 · 감추고 · 자리 잡는다(되돌리기 · 보관 · 취소가 모두 이것 하나로) */
function sync(c, list = c.E.draft.placed) {
  const want = new Set(list.map((p) => p.uid));
  for (const [uid, o] of c.objs) if (!want.has(uid) && (!c.sel || c.sel.obj !== o)) o.visible = false;
  for (const p of list) {
    let o = c.objs.get(p.uid);
    if (!o) {
      const d = DECO_BY_ID[p.id];
      o = c.host.makeObj(d.glb, d.s);
      if (!o) continue;
      c.host.scene.add(o); c.made.add(o); c.objs.set(p.uid, o);
    }
    o.visible = true; o.position.set(p.x, gy(c), p.z); o.rotation.y = p.rot || 0;
    o.userData.decoUid = p.uid;
  }
}

// ───────── 고르기 · 유령 ─────────
function center(c) {
  const g = c.host.toGround(c.host.view.w / 2, c.host.view.h * 0.42);
  return [snap(g.x), snap(g.z)];
}
/** 보관함에서 새로 고른다 → 화면 가운데에 유령 */
function pickNew(c, id) {
  deselect(c);
  const d = DECO_BY_ID[id], obj = c.host.makeObj(d.glb, d.s);
  if (!obj) { toast('장식 그림을 읽는 중이에요. 잠시 뒤에 다시 눌러 주세요'); return; }
  c.host.scene.add(obj); c.made.add(obj);
  const [x, z] = center(c);
  c.sel = { id, uid: 0, x, z, rot: d.rot0 || 0, obj };
  sfx.tap(); show(c); draw(c);
}
/** 놓인 장식을 고른다 */
function pickPlaced(c, uid) {
  const p = findPlaced(c.E, uid), obj = c.objs.get(uid);
  if (!p || !obj) return;
  c.sel = { id: p.id, uid, x: p.x, z: p.z, rot: p.rot || 0, obj };
  sfx.tap(); show(c);
}
/** 고른 것을 내려놓지 않고 풀기(새 유령은 지우고, 놓인 것은 제자리로) */
function deselect(c) {
  const s = c.sel;
  if (!s) return;
  c.sel = null;
  if (!s.uid) { c.host.scene.remove(s.obj); c.made.delete(s.obj); }
  sync(c); show(c);
}
const problem = (c) => c.sel && editProblem(c.E, c.sel.id, c.sel.x, c.sel.z, c.sel.uid);

function show(c) {
  const s = c.sel;
  if (!s) { c.ring.visible = c.disc.visible = false; c.tools.hidden = true; return; }
  const d = DECO_BY_ID[s.id], bad = problem(c), r = decoRadius(d) + 0.15;
  s.obj.visible = true; s.obj.position.set(s.x, gy(c), s.z); s.obj.rotation.y = s.rot;
  for (const m of [c.ring, c.disc]) { m.visible = true; m.position.set(s.x, 0.04, s.z); m.scale.setScalar(r / 1); }
  c.ringMat.color.set(bad ? 0xf07a7a : 0x7ccf6a); c.disc.material.color.set(bad ? 0xf07a7a : 0x7ccf6a);
  c.tools.replaceChildren(
    h('span', { class: 'deco-tip' + (bad ? ' bad' : '') }, bad || d.name),
    h('div', { class: 'deco-tool-row' },
      h('button', { class: 'round ok', id: 'deco-ok', disabled: !!bad, 'aria-label': '놓기', onTap: () => confirm(c) }, '✓'),
      h('button', { class: 'round', id: 'deco-rot', 'aria-label': '돌리기', onTap: () => { s.rot = turn(s.rot); sfx.tap(); show(c); } }, '↻'),
      s.uid ? h('button', { class: 'round', id: 'deco-store', 'aria-label': '보관하기', onTap: () => store(c) }, '⤓') : null,
      h('button', { class: 'round x', id: 'deco-x', 'aria-label': '그만두기', onTap: () => { sfx.tap(); deselect(c); draw(c); } }, '✕')));
  c.tools.hidden = false;
  frame(c);
}
function confirm(c) {
  const s = c.sel;
  if (!s || problem(c)) { sfx.no?.(); return; }
  if (!s.uid) {
    const uid = editPlace(c.E, s.id, s.x, s.z, s.rot);
    if (!uid) { sfx.no?.(); toast('더 놓을 수 없어요'); return; }
    s.obj.userData.decoUid = uid; c.objs.set(uid, s.obj);
  } else if (!editMove(c.E, s.uid, s.x, s.z, s.rot)) { sfx.no?.(); return; }
  c.sel = null; sfx.pop?.();
  sync(c); show(c); draw(c);
}
function store(c) {
  const s = c.sel;
  if (!s?.uid || !editStore(c.E, s.uid)) return;
  c.sel = null; sfx.tap();
  sync(c); show(c); draw(c);
}

/** 확인 버튼 묶음을 고른 장식 위에 붙인다(매 프레임) */
export function frame(c = active) {
  if (!c?.sel || c.tools.hidden) return;
  const d = DECO_BY_ID[c.sel.id], p = c.host.toScreen(c.sel.x, gy(c) + decoHeight(d) + 0.3, c.sel.z);
  const r = c.host.root.getBoundingClientRect(), k = r.width / c.host.view.w;
  c.tools.style.transform = `translate(${Math.round(p.x * k)}px, ${Math.round(p.y * k)}px) translate(-50%, -100%)`;
}

// ───────── 입력 ─────────
// 편집 중에는 포인터를 마을보다 먼저(capture) 받아 마을 쪽 탭(구역 카드 · 선물)이 열리지 않게 한다. 서랍 · 버튼 위는 그대로 둔다.
function bindInput(c) {
  const root = c.host.root, V = c.host.view;
  const pt = (e) => { const r = root.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * V.w, y: ((e.clientY - r.top) / r.height) * V.h }; };
  // 버튼 · 입력(마을의 '가게로' 등) · 서랍 · 창 위는 그대로 보낸다 — 땅(캔버스)을 누른 것만 편집기가 가로챈다
  const ui = (e) => e.target?.closest?.('button, a, input, select, textarea, .deco-drawer, .deco-top, .deco-tools, .modal-wrap, .panel-wrap');
  let down = null;
  const touches = new Map();
  const onDown = (e) => {
    if (ui(e)) return;
    e.stopPropagation();
    const p = pt(e);
    touches.set(e.pointerId, p);
    try { root.setPointerCapture(e.pointerId); } catch {}
    if (touches.size === 2) { const [a, b] = [...touches.values()]; down = { pinch: Math.hypot(a.x - b.x, a.y - b.y) }; return; }
    if (touches.size > 2) return;
    const g = c.sel && c.host.toScreen(c.sel.x, gy(c) + 0.4, c.sel.z);
    down = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: performance.now(), moved: false, ghost: !!g && Math.hypot(g.x - p.x, g.y - p.y) < GHOST_HIT };
  };
  const onMove = (e) => {
    if (!touches.has(e.pointerId)) return;
    e.stopPropagation();
    const p = pt(e);
    touches.set(e.pointerId, p);
    if (down?.pinch && touches.size >= 2) {
      const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      c.host.zoomBy?.(d / down.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); down.pinch = d;
      return;
    }
    if (!down || e.pointerId !== down.id) return;
    if (!down.moved && Math.hypot(p.x - down.x0, p.y - down.y0) > TAP_PX) down.moved = true;
    if (down.moved) {
      if (down.ghost) { const g = c.host.toGround(p.x, p.y); const x = snap(g.x), z = snap(g.z); if (x !== c.sel.x || z !== c.sel.z) { c.sel.x = x; c.sel.z = z; show(c); } }
      else c.host.panBy(p.x - down.x, p.y - down.y);
    }
    down.x = p.x; down.y = p.y;
  };
  const onUp = (e) => {
    if (!touches.has(e.pointerId)) return;
    e.stopPropagation();
    touches.delete(e.pointerId);
    if (down?.pinch) { if (!touches.size) down = null; return; }
    if (!down || e.pointerId !== down.id) return;
    const d = down; down = null;
    if (e.type === 'pointercancel' || d.moved || performance.now() - d.t0 > TAP_MS) return;
    tap(c, d.x0, d.y0);
  };
  const onWheel = (e) => { if (ui(e)) return; e.preventDefault(); e.stopPropagation(); const p = pt(e); c.host.zoomBy?.(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.x, p.y); };
  root.addEventListener('pointerdown', onDown, true);
  root.addEventListener('pointermove', onMove, true);
  root.addEventListener('pointerup', onUp, true);
  root.addEventListener('pointercancel', onUp, true);
  root.addEventListener('wheel', onWheel, { capture: true, passive: false });
  c.off.push(() => {
    root.removeEventListener('pointerdown', onDown, true); root.removeEventListener('pointermove', onMove, true);
    root.removeEventListener('pointerup', onUp, true); root.removeEventListener('pointercancel', onUp, true);
    root.removeEventListener('wheel', onWheel, { capture: true });
  });
}
/** 땅을 톡: 고른 게 있으면 그 자리로, 없으면 놓인 장식 고르기 */
function tap(c, sx, sy) {
  const g = c.host.toGround(sx, sy);
  if (c.sel) { c.sel.x = snap(g.x); c.sel.z = snap(g.z); sfx.tap(); show(c); return; }
  let best = 0, bd = 1e9;
  for (const p of c.E.draft.placed) {
    const q = Math.hypot(p.x - g.x, p.z - g.z), r = decoRadius(DECO_BY_ID[p.id]) + 0.35;
    if (q < r && q < bd) { bd = q; best = p.uid; }
  }
  if (best) pickPlaced(c, best);
}

// ───────── 끝내기 ─────────
async function exit(c, save) {
  if (active !== c) return;
  if (!save && c.E.changed && !(await confirmDialog('바꾼 자리를 버리고 나갈까요?'))) return;
  if (c.sel && !c.sel.uid) deselect(c);
  c.sel = null;
  let changed = false;
  if (save) {
    changed = c.E.changed;
    const fresh = commitEdit(c.E);
    for (const s of fresh) { grant(s.reward, 'decoSet:' + s.id); toast(`🎉 ${s.name} 완성! 아름다움 ★${s.star} · 보상을 받았어요`); }
    saveState();
    if (changed) sfx.ding?.();
  } else {
    cancelEdit(c.E);
    sync(c, decoState(S).placed); // 마을 물체를 원래 자리로
  }
  teardown(c);
  c.host.onExit?.(changed);
}
/** 밖에서 끝낼 때(마을을 닫는 중 등). save = 완료처럼 저장할지 */
export function exitDecoEdit(save = false) {
  const c = active;
  if (!c) return;
  if (save) return exit(c, true);
  cancelEdit(c.E);
  sync(c, decoState(S).placed);
  teardown(c);
  c.host.onExit?.(false);
}
function teardown(c) {
  for (const f of c.off) f();
  for (const o of c.made) c.host.scene.remove(o); // 편집기가 만든 복제본은 모두 걷는다 — 바뀌었으면 마을이 onExit(true) 에서 decoRenderList 로 다시 세운다
  c.host.scene.remove(c.group);
  c.group.traverse((o) => { o.geometry?.dispose?.(); });
  c.landMat.dispose(); c.edgeMat.dispose(); c.ringMat.dispose(); c.disc.material.dispose();
  c.top.remove(); c.drawer.remove(); c.tools.remove();
  c.host.root.classList.remove('deco-editing');
  if (active === c) active = null;
}
export { frame as decoEditFrame };
