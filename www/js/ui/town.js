// 마을 탑뷰 화면: 베이커리 문을 열고 나가면 작은 마을이 3D 로 내려다보인다.
//
// - 직교 카메라가 남쪽 위에서 비스듬히(data/town.js 의 PITCH) 내려다본다. 2D 베이커리 화면과 같은 '살짝 위에서 보는' 각도.
// - 드래그(마우스 · 터치)로 패닝, 손을 떼면 관성. 카메라 중심은 clampPan 으로 마을 밖으로 못 나간다.
// - 탭과 드래그는 '움직인 거리 + 누른 시간'으로 가른다(isTap). 드래그 끝에 손을 떼도 구역이 눌리지 않는다.
// - 구역을 탭하면 카메라가 그쪽으로 미끄러지고 안내 카드가 뜬다. 카드의 버튼이 기존 창(상점 · 놀이 · 이웃…)을 연다.
// - 마을이 열려 있는 동안 2D 베이커리는 그리지 않는다(경제 시뮬레이션은 계속). 닫으면 three.js 자원을 모두 해제한다.
// - WebGL 이 없으면 같은 투영으로 2D 캔버스에 간단히 그린다.
import { S } from '../core/state.js';
import { VIEW } from '../game/layout.js';
import { zoneOpen, zoneSign } from '../data/town_content.js';
import { createTownLayer } from '../game/town_layer.js';
import { ensureTownPack } from '../game/town_pack.js';
import { placeBubbles } from '../game/bubbles.js';
import { zoneTagParts, zoneTagClass, zoneCardStatus } from './town_sign.js';
import { CUSTOMERS } from '../data/customers.js';
import { dayState } from '../game/daynight.js';
import { sfx } from '../core/sfx.js';
import { coinsPerTick } from '../core/idle.js';
import { grant, dayKey } from '../game/meta.js';
import { TOWN_WALK, walkSpots, walkReward } from '../data/town_walk.js';
import { h, $ } from './dom.js';
import {
  TOWN, PITCH, ZONES, NODES, ORIGINS, LEISURE, ROADS, ROAD_W, ROAD_X, ROAD_Z,
  zoneById, zoneAt, route, clampPan, project, unproject, viewSpan, isTap, pinchCam,
} from '../data/town.js';
import { toast, openCards, openHire, openUpgrade, closeLive } from './ui.js';
import { openShop, openExpand, openEvents, openMini } from './meta_ui.js';
import { openSocial } from './social_ui.js';

const EXITS = ['west', 'east', 'southEnd', 'station', 'homes'];
const FRICTION = 6;          // 관성 감속 (1/초)
const LABEL_Y = 3.2;         // 이름표를 띄우는 높이
let cur = null;              // 열려 있는 마을

export const townOpen = () => !!cur;
/** 테스트 · 디버그용 상태 */
/** 측정용: 보이는 텍스처 크기 목록(큰 것부터) */
export const texList = () => { if (!cur?.scene) return null; const m = new Map(); cur.scene.traverse((o) => { if (!o.isMesh || !o.visible) return; for (const mt of [].concat(o.material || [])) for (const [k, v] of Object.entries(mt)) if (v?.isTexture && v.image?.width) m.set(v, `${v.image.width}x${v.image.height} ${k} ${o.name || o.parent?.name || ''}`); }); return [...m.values()].sort((a, b) => parseInt(b) - parseInt(a)).slice(0, 25).join('\n'); };
export const townState = () => cur && {
  mode: cur.mode, cam: { ...cur.cam }, selected: cur.selected?.id || null, walkers: cur.walkers.length,
  visible: cur.walkers.filter((w) => w.vis).length, frames: cur.frames, drags: cur.drags, taps: cur.taps, pinches: cur.pinches,
  calls: cur.renderer?.info.render.calls ?? 0, glbs: cur.layer?.loaded.length ?? 0, skipped: cur.layer?.skipped.length ?? 0, loading: !!cur.loading, ms: +(cur.cost / Math.max(1, cur.frames)).toFixed(2),
  openMs: cur.openMs, pack: cur.pack ? { ...cur.pack.stats } : null, gpu: cur.renderer ? gpuInfo(cur) : null,
  gifts: (cur.gifts || []).map((g) => ({ id: g.id, x: g.x, z: g.z, ...(cur.cam && project(g.x, 0.8, g.z, cur.cam, VIEW.w, VIEW.h)) })),
};

export const zoneUnlocked = (z) => zoneOpen(S, z.id); // 잠금 판정은 data/town_content.js 한곳(구역 콘텐츠와 같은 값)

/** 마을 열기. from = 'door'(가게 문으로 나옴) | 'menu' */
export async function openTown(from = 'door', { flat = false } = {}) {
  if (cur?.closing) cur.finish();
  if (cur) return cur;
  closeLive();
  const front = zoneById('front');
  const cam = { cx: front.at[0], cz: front.at[1] - 1.5, zoom: 1.9 };
  const t = {
    t0: performance.now(), openMs: 0,
    mode: '2d', cam, goal: { cx: front.at[0] + 5, cz: front.at[1] - 0.5, zoom: 1 }, zoomTo: 1, vel: { x: 0, z: 0 },
    selected: null, walkers: [], frames: 0, cost: 0, drags: 0, taps: 0, pinches: 0, time: 0, raf: 0, last: 0, closing: false,
  };
  cur = t;
  const canvas = h('canvas', { class: 'town-gl' });
  const labels = h('div', { class: 'town-labels' });
  const card = h('div', { class: 'town-card', hidden: true });
  const root = h('div', { class: 'town', id: 'town' },
    canvas, labels,
    h('div', { class: 'town-top' },
      h('button', { class: 'town-back', id: 'town-back', onTap: () => closeTown() }, '◀ 가게로'),
      h('div', { class: 'town-title' }, h('b', {}, '치즈냥 마을'), h('small', {}, '드래그로 둘러보고, 두 손가락으로 확대 · 축소, 구역을 눌러 보세요')),
      h('div', { class: 'walk-chip', id: 'walk-chip' }, '')),
    card, h('div', { class: 'town-loading' },
      h('div', { class: 'town-loading-box' },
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

  // 구역 이름표 + 내 고양이 이름표
  t.tags = ZONES.map((z) => {
    const sg = zoneSign(S, z.id), el = h('div', { class: zoneTagClass(sg), 'data-zone': z.id }, ...zoneTagParts(z, sg));
    labels.append(el);
    return { z, el };
  });
  t.catTag = h('div', { class: 'town-tag cat' }, S.cat.name || '우리 고양이');
  labels.append(t.catTag);

  makeWalkers(t);
  try { if (flat) throw new Error('flat'); await initGL(t); t.mode = 'webgl'; } catch (e) { console.warn('[town] WebGL 없음 → 2D 로 그림', e?.message || e); initFlat(t); }
  if (cur !== t) { disposeGL(t); return null; } // 로딩 중에 닫혔다
  t.loading = false; root.classList.remove('loading'); t.openMs = Math.round(performance.now() - t.t0);
  bindInput(t);
  t.onResize = () => resize(t);
  addEventListener('resize', t.onResize);
  resize(t);
  root.classList.add('in');
  sfx.pop();
  t.last = performance.now();
  t.raf = requestAnimationFrame((n) => loop(t, n));
  return t;
}

/** 마을 닫기 → 베이커리로. 닫힌 뒤 then() 이 실행된다 */
export function closeTown(then) {
  const t = cur;
  if (!t || t.closing) return false;
  t.closing = true;
  t.skipPack?.(); // 팩을 받는 중이면 멈춘다
  sfx.tap();
  const b = zoneById('bakery').at;
  t.goal = { cx: b[0], cz: b[1] + 3, zoom: 1.9 }; t.zoomTo = 1.9; // 가게 문으로 다가가며 닫힌다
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

// ───────── 입력: 드래그 패닝 · 관성 · 탭 ─────────
function bindInput(t) {
  let down = null, pinch = null;
  const touches = new Map(); // pointerId → 화면 좌표(VIEW px)
  const pt = (e) => {
    const r = t.root.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * VIEW.w, y: ((e.clientY - r.top) / r.height) * VIEW.h };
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
    down = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: performance.now(), tl: performance.now(), drag: false, target: e.target };
    t.vel.x = t.vel.z = 0;
    t.goal = null; // 누르면 진행 중이던 카메라 이동을 멈춘다 (줌 연출은 따로 끝까지 간다)
  });
  t.root.addEventListener('pointermove', (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, pt(e));
    if (pinch && touches.size >= 2) {
      const [a, b] = [...touches.values()];
      const c = pinchCam(t.cam, pinch.zoom0, pinch.d0, Math.hypot(a.x - b.x, a.y - b.y), pinch.anchor, (a.x + b.x) / 2, (a.y + b.y) / 2, VIEW.w, VIEW.h);
      t.cam.cx = c.cx; t.cam.cz = c.cz; t.cam.zoom = t.zoomTo = c.zoom;
      return;
    }
    if (!down || e.pointerId !== down.id) return;
    const p = pt(e), now = performance.now();
    if (!down.drag && !isTap(p.x - down.x0, p.y - down.y0, 0)) { down.drag = true; t.drags++; t.root.classList.add('dragging', 'seen'); }
    if (down.drag) {
      const { ppu } = viewSpan(VIEW.w, VIEW.h, t.cam.zoom);
      const dx = -(p.x - down.x) / ppu, dz = -(p.y - down.y) / (ppu * Math.sin(PITCH));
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
    const c = pinchCam(t.cam, t.cam.zoom, 1, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), anchor, p.x, p.y, VIEW.w, VIEW.h);
    t.cam.cx = c.cx; t.cam.cz = c.cz; t.cam.zoom = t.zoomTo = c.zoom; t.goal = null; t.vel.x = t.vel.z = 0;
    t.root.classList.add('seen');
  }, { passive: false });
}

function tapAt(t, x, y, target) {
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
  for (const { z: zz, el } of t.tags) { const sg = zoneSign(S, zz.id); el.className = zoneTagClass(sg) + (zz === z ? ' on' : ''); el.replaceChildren(...zoneTagParts(zz, sg)); }
  if (!z) { t.card.hidden = true; return; }
  // 카드가 오른쪽을 가리므로 구역이 화면 왼쪽 2/5 쯤에 오게 맞춘다
  const { vw } = viewSpan(VIEW.w, VIEW.h, t.zoomTo);
  t.goal = { cx: z.at[0] + vw * 0.13, cz: z.at[1] + 0.8, zoom: t.zoomTo };
  clampCam(t, t.goal);
  const open = zoneUnlocked(z);
  t.card.replaceChildren(
    h('button', { class: 'x', onTap: () => select(t, null) }, '×'),
    h('h3', {}, z.name),
    h('p', { class: 'use' }, z.use),
    h('p', { class: 'move' }, h('b', {}, '동선 '), z.move),
    zoneCardStatus(z, zoneSign(S, z.id)),
    ...(open ? [h('button', { class: 'btn', id: 'town-go', onTap: () => act(z) }, z.label)] : []));
  t.card.hidden = false;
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

function clampCam(t, c) {
  const r = clampPan(c.cx, c.cz, VIEW.w, VIEW.h, c.zoom);
  c.cx = r.cx; c.cz = r.cz;
}

// ───────── 손님 · 내 고양이 · 수레 ─────────
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

function makeWalkers(t) {
  const kinds = CUSTOMERS.filter((c) => !c.secret && (!c.cond || S.dex[c.id]));
  const n = Math.min(16, 6 + 2 * S.shopLv);
  const base = (o) => ({ x: 0, z: 0, bx: 0, bz: 0, ox: 0, oz: 0, tox: 0, toz: 0, dir: 0, tdir: 0, vis: true, bob: Math.random() * 6, ...o });
  for (let i = 0; i < n; i++) {
    const c = pick(kinds.length ? kinds : CUSTOMERS.slice(0, 2));
    const w = base({ kind: 'guest', body: c.body, accent: c.accent, speed: rnd(1.5, 2.3), lane: rnd(0.35, 0.95) * (Math.random() < 0.5 ? -1 : 1), bread: false });
    spawn(w);
    // 처음부터 마을이 북적이게: 경로 중간 아무 곳에서 시작
    if (Math.random() < 0.3) { const L = pick(LEISURE); rest(w, L, rnd(0, 5)); w.bread = true; w.state = 'rest'; }
    else advance(w, rnd(0, 0.9) * w.total);
    settle(w);
    t.walkers.push(w);
  }
  // 내 고양이: 문 앞 마당 ↔ 분수 광장을 산책하다 가게에 들른다
  const cat = base({ kind: 'cat', body: '#f7b955', accent: '#fff3d6', speed: 1.4, lane: -0.4, loop: ['yard', 'plaza', 'yard', 'door'] });
  rest(cat, 'yard', 1.5);
  // 재료 수레: 농장 → 문 앞 마당 → 농장
  const cart = base({ kind: 'cart', body: '#c98a54', speed: 1.8, lane: 0.9, loop: ['yard', 'farm'] });
  rest(cart, 'farm', 0.5);
  for (const w of [cat, cart]) { settle(w); t.walkers.push(w); }
}

function spawn(w) {
  w.state = 'go'; w.bread = false; w.vis = true;
  setPath(w, route(pick(ORIGINS), 'door'));
}
function setPath(w, names) {
  w.path = names.map((n) => NODES[n]); w.seg = 0; w.s = 0; w.walked = 0; w.to = names.at(-1);
  w.total = w.path.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - w.path[i][0], q[1] - w.path[i][1]), 0);
  [w.bx, w.bz] = w.path[0];
}
/** 노드 L 근처에 멈춰 쉰다 (모두 한 점에 겹치지 않게 조금씩 흩어진다) */
function rest(w, L, sec) {
  w.state = 'rest'; w.timer = sec; w.at = L; w.path = null;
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
    // 오른쪽 통행: 진행 방향 오른쪽으로 lane 만큼 비켜 걷는다. 출발 · 도착 지점(문 등) 가까이에서는 가운데로 모인다
    const off = w.lane * Math.max(0, Math.min(1, w.walked / 1.5, (w.total - w.walked) / 1.5));
    w.tox = -uz * off; w.toz = ux * off;
    w.tdir = Math.atan2(ux, uz);
    return false;
  }
  [w.bx, w.bz] = w.path.at(-1);
  return true;
}

function stepWalker(w, dt) {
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
      setPath(w, route(w.at, next)); w.state = 'walk';
      return;
    }
    if (w.state === 'in') { w.bread = true; w.state = 'out'; setPath(w, route('door', pick(LEISURE))); }
    else { w.state = 'leave'; setPath(w, route(w.at, pick(EXITS.filter((e) => e !== w.at)))); }
    return;
  }
  if (!advance(w, w.speed * dt)) return;
  const at = w.to;
  if (w.kind !== 'guest') {
    rest(w, at, w.kind === 'cart' ? 2.5 : rnd(2, 5));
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
  const dt = Math.max(0, Math.min(0.05, (now - t.last) / 1000));
  t.last = now; t.time += dt; t.frames++;
  // 카메라: 목표가 있으면 부드럽게 따라가고, 없으면 관성
  const k = 1 - Math.exp(-dt * 7);
  if (t.cam.zoom !== t.zoomTo) {
    t.cam.zoom += (t.zoomTo - t.cam.zoom) * k;
    if (Math.abs(t.zoomTo - t.cam.zoom) < 0.002) t.cam.zoom = t.zoomTo;
    if (!t.goal && !t.closing) clampCam(t, t.cam); // 줌이 바뀌면 보이는 넓이도 바뀐다
  }
  if (t.goal) {
    t.cam.cx += (t.goal.cx - t.cam.cx) * k; t.cam.cz += (t.goal.cz - t.cam.cz) * k;
    if (Math.abs(t.goal.cx - t.cam.cx) + Math.abs(t.goal.cz - t.cam.cz) < 0.002) { t.cam.cx = t.goal.cx; t.cam.cz = t.goal.cz; if (!t.closing) t.goal = null; }
  } else if (!t.root.classList.contains('dragging') && (t.vel.x || t.vel.z)) { // 누르고 있는 동안은 관성 없음(지도가 손가락만큼만)
    t.cam.cx += t.vel.x * dt; t.cam.cz += t.vel.z * dt;
    const before = { ...t.cam };
    clampCam(t, t.cam);
    if (before.cx !== t.cam.cx) t.vel.x = 0;
    if (before.cz !== t.cam.cz) t.vel.z = 0;
    const f = Math.exp(-dt * FRICTION);
    t.vel.x *= f; t.vel.z *= f;
    if (Math.hypot(t.vel.x, t.vel.z) < 0.05) t.vel.x = t.vel.z = 0;
  }
  for (const w of t.walkers) stepWalker(w, dt);
  const c0 = performance.now();
  if (t.mode === 'webgl') drawGL(t); else drawFlat(t);
  t.cost += performance.now() - c0;
  placeLabels(t);
  t.raf = requestAnimationFrame((n) => loop(t, n));
}

const tagRect = (el, p, tail) => { if (!el._w) { el._w = el.offsetWidth; el._h = el.offsetHeight; } return { l: p.x - el._w / 2, r: p.x + el._w / 2, t: p.y - el._h, b: p.y + tail }; };
function placeLabels(t) {
  const fixed = [];
  for (const { z, el } of t.tags) {
    const p = project(z.at[0], LABEL_Y, z.at[1], t.cam, VIEW.w, VIEW.h);
    el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
    fixed.push(tagRect(el, p, 9));
  }
  const c = t.walkers.find((w) => w.kind === 'cat');
  const p = project(c.x, 2.0, c.z, t.cam, VIEW.w, VIEW.h);
  t.catTag.hidden = false;
  // 고양이 이름표가 구역 이름표를 덮는 동안은 숨긴다(구역 이름표가 먼저)
  t.catTag.hidden = !c.vis || !placeBubbles([{ rect: tagRect(t.catTag, p, 8), p: 0 }], fixed).length;
  t.catTag.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
}

function resize(t) {
  const r = t.root.getBoundingClientRect();
  const scale = r.width / VIEW.w || 1;
  t.canvas.style.width = VIEW.w + 'px';
  t.canvas.style.height = VIEW.h + 'px';
  // 화면 실제 픽셀에 맞추되 1.5 배를 넘기지 않는다(모바일 GPU 부담)
  const pr = Math.min(1.5, devicePixelRatio || 1) * scale;
  if (t.renderer) {
    t.renderer.setPixelRatio(pr);
    t.renderer.setSize(VIEW.w, VIEW.h, false);
  } else {
    t.canvas.width = Math.round(VIEW.w * pr);
    t.canvas.height = Math.round(VIEW.h * pr);
    t.pr = pr;
  }
  clampCam(t, t.cam);
}

// ───────── three.js 마을 ─────────
let THREE = null, mergeGeometries = null;

async function initGL(t) {
  THREE = THREE || await import('../../vendor/three/three.module.js');
  mergeGeometries = mergeGeometries || (await import('../../vendor/three/addons/utils/BufferGeometryUtils.js')).mergeGeometries;
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('no-webgl');
  const renderer = new THREE.WebGLRenderer({ canvas: t.canvas, antialias: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xfffaf0, 0xb8d68c, 2.1);
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6);
  sun.position.set(-18, 30, 14);
  scene.add(hemi, sun);
  const kit = makeKit();
  Object.assign(t, { renderer, scene, camera, hemi, sun, kit, spin: [], puffs: [], water: [] });
  // 마을 에셋 팩: 처음엔 받으면서 진행률 표시 → 다음부터 기기 캐시. 실패 · 오프라인 · 건너뛰기면 앱에 든 소형본
  // (__TOWN_LEGACY: 측정용 — 팩 이전 방식, Drive 원본 GLB 를 그대로 읽고 런타임에 텍스처를 줄인다)
  const legacy = !!globalThis.__TOWN_LEGACY;
  t.pack = legacy ? null : await ensureTownPack({ onProgress: (p) => packProgress(t, p), skip: new Promise((ok) => { t.skipPack = ok; }) });
  t.layer = await createTownLayer(THREE, S, { mat: kit.mat, lean: true, maxTex: 512, slim: true, url: t.pack?.url });
  t.pack?.release(); // 캐시에서 만든 blob 주소는 다 읽었으면 놓는다 // 지금 보이는 GLB 만 · 텍스처 512(휴대폰 메모리) // 구역 소품 · 바닥 교체 · 모양 교체 · 지면(GLB 는 town.json ready 만)
  buildTown(t);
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
let giftTex = null;
function giftTexture() { // 파스텔 스티커 결(갈색 크레용 테두리 · 분홍 상자 · 크림 리본)에 맞춘 선물 상자
  if (giftTex) return giftTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), line = '#8a5a44';
  const rr = (x, y, w, hh, r) => { g.beginPath(); g.roundRect(x, y, w, hh, r); };
  g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = line;
  rr(22, 58, 84, 58, 10); g.fillStyle = '#ffc4d4'; g.fill(); g.stroke();          // 상자
  rr(14, 42, 100, 22, 8); g.fillStyle = '#ffb0c4'; g.fill(); g.stroke();          // 뚜껑
  g.fillStyle = '#fff6e4'; g.fillRect(56, 44, 16, 70); g.strokeRect(56, 44, 16, 70); // 세로 리본
  g.beginPath(); g.ellipse(48, 32, 16, 11, -0.5, 0, Math.PI * 2); g.fill(); g.stroke(); // 나비 리본
  g.beginPath(); g.ellipse(80, 32, 16, 11, 0.5, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.arc(64, 38, 8, 0, Math.PI * 2); g.fillStyle = '#ffe39a'; g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; for (const [x, y, r] of [[34, 72, 4], [92, 96, 3], [40, 100, 3]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); } // 무늬
  giftTex = new THREE.CanvasTexture(c); giftTex.colorSpace = THREE.SRGBColorSpace;
  return giftTex;
}
let sparkTex = null;
function sparkTexture() { // 네 갈래 반짝이(선물 위)
  if (sparkTex) return sparkTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,240,160,.9)'); gr.addColorStop(1, 'rgba(255,230,140,0)');
  g.fillStyle = gr; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 7 : 30; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  g.closePath(); g.fill();
  sparkTex = new THREE.CanvasTexture(c); sparkTex.colorSpace = THREE.SRGBColorSpace;
  return sparkTex;
}
function buildGifts(t) {
  const w = walkToday();
  t.gifts = [];
  const mat = new THREE.SpriteMaterial({ map: giftTexture(), alphaTest: 0.3 });
  const sparkMat = new THREE.SpriteMaterial({ map: sparkTexture(), transparent: true, depthWrite: false, depthTest: false, opacity: 0.85 });
  for (const sp of walkSpots(w.day)) {
    if (w.got.includes(sp.id)) continue;
    const box = new THREE.Sprite(mat); box.center.set(0.5, 0); box.scale.set(1.6, 1.6, 1);
    const glow = new THREE.Sprite(sparkMat); glow.scale.set(1.1, 1.1, 1); glow.renderOrder = 5;
    const g = new THREE.Group(); g.add(box, glow); g.position.set(sp.x, 0, sp.z); g.name = 'walkGift:' + sp.id;
    t.scene.add(g);
    t.gifts.push({ ...sp, g, box, glow });
  }
  t.giftMats = [mat, sparkMat];
  walkChip(t);
}
function walkChip(t) {
  const el = t.root?.querySelector('#walk-chip'); if (!el) return;
  const got = walkToday().got.length;
  el.textContent = got >= TOWN_WALK.perDay ? '🎁 오늘 산책 선물 다 찾았어요' : `🎁 산책 선물 ${got}/${TOWN_WALK.perDay} — 마을 곳곳을 둘러보세요`;
  el.classList.toggle('done', got >= TOWN_WALK.perDay);
}
/** 누른 자리 가까이에 선물이 있으면 연다 → true */
function tapGift(t, x, y) {
  let best = null, bd = TOWN_WALK.tapPx;
  for (const gf of t.gifts || []) {
    const p = project(gf.x, 0.8, gf.z, t.cam, VIEW.w, VIEW.h), d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = gf; }
  }
  if (!best) return false;
  const w = walkToday(), r = walkReward(coinsPerTick(S, { live: false }), w.got.length);
  w.got.push(best.id);
  grant(r, 'town_walk');
  t.scene.remove(best.g); t.gifts = t.gifts.filter((g) => g !== best);
  sfx.coin?.() ?? sfx.tap();
  toast(`산책 선물! 코인 +${r.gold.toLocaleString()}${r.gems ? ` · 젤리 +${r.gems}` : ''}`);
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
  return { mat, geo, texs, dispose() { mats.forEach((m) => m.dispose()); geos.forEach((g) => g.dispose()); texs.forEach((x) => x.dispose()); } };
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
    disc: geo(new THREE.CircleGeometry(1, 24)),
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
  const pyramid = (x, z, w, hgt, y, color) => add(G.cone4, color, [x, y + hgt / 2, z], [w * 0.75, hgt, w * 0.75], [0, Math.PI / 4, 0]);
  const tree = (x, z, s = 1, color = '#7cc463') => {
    const g = t.layer.shape('street_tree', x, z, s); if (g) { scene.add(g); return; } // 마을 가로수 GLB
    block(x, z, 0.35 * s, 0.35 * s, 1.1 * s, '#9a6a45');
    add(G.ball, color, [x, 1.6 * s, z], [1.05 * s, 1.0 * s, 1.05 * s]);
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
    m.rotation.x = -PITCH * 0.75; // 카메라 쪽으로 젖혀 글씨가 납작해 보이지 않게
    scene.add(m);
    return m;
  };
  t.make = { add, block, tree };

  // 땅 · 구역 바닥 · 길 · 횡단보도는 지면 묶음(game/town_ground.js, 아래 14번)이 깐다

  // ── 베이커리 ──
  const bx = -9.5, bz = -9.2;
  if (t.layer.useCode('bakery_building')) {
  block(bx, bz, 9, 6, 4, '#fff1dc');
  block(bx, bz, 9.3, 6.3, 0.35, '#e5b98b');
  roof(bx, bz, 9.8, 6.8, 2.4, 4, '#e8885a');
  block(bx + 2.6, bz - 1.2, 0.9, 0.9, 2.2, '#c97b54', 4.4); // 굴뚝
  t.chimney = [bx + 2.6, 6.8, bz - 1.2];
  for (let i = 0; i < 9; i++) block(bx - 4 + i * 1 + 0.5, bz + 3.45, 1, 0.9, 0.25, i % 2 ? '#fffaf0' : '#f2735c', 2.9); // 차양
  block(bx, bz + 3.02, 1.5, 0.1, 2.3, '#a8693f');                       // 문
  block(bx + 0.45, bz + 3.08, 0.12, 0.08, 0.12, '#ffd36a', 1.1);         // 손잡이
  for (const dx of [-3, 3]) { block(bx + dx, bz + 3.02, 2, 0.1, 1.4, '#bfe6f5', 0.9); block(bx + dx, bz + 3.04, 2.2, 0.08, 0.16, '#fffaf0', 0.8); }
  sign('치즈냥 베이커리', bx, 4.45, bz + 3.7, 5.2, '#ffd36a', '#7a4e36', 1.0); // 간판도 코드 건물일 때만(GLB 정면 문 · 창을 가림)
  } else { scene.add(t.layer.base.bakery_building); t.chimney = null; }
  // 문 앞 마당: 테라스 자리 · 입간판 · 화분
  for (const [x, z] of [[-13, -2.5], [-6, -2.5]]) {
    add(G.cyl, '#fffaf0', [x, 0.75, z], [0.7, 0.08, 0.7]); add(G.cyl, '#b07a52', [x, 0.38, z], [0.1, 0.75, 0.1]);
    add(G.cyl, '#b07a52', [x, 1.3, z], [0.06, 1.3, 0.06]); add(G.cone8, '#f59a8a', [x, 2.0, z], [1.25, 0.55, 1.25]);
    for (const s of [-1, 1]) block(x + s * 1.0, z, 0.5, 0.5, 0.45, '#e2a46c');
  }
  // 입간판 (A자 칠판)
  for (const s of [-1, 1]) add(G.box, s > 0 ? '#5f7a5a' : '#c98a54', [-6.2, 0.55, -0.9 + s * 0.16], [0.9, 1.15, 0.08], [s * 0.28, 0, 0]);
  block(-6.2, -0.9 + 0.24, 0.6, 0.02, 0.06, '#fffaf0', 0.75); // 쉬는 자리 · 수레 길을 비켜 테라스와 벤치 사이
  for (const x of [-14.3, -4.7]) { add(G.cyl, '#d8835a', [x, 0.3, -4.6], [0.35, 0.6, 0.35]); add(G.ball, '#8fd06e', [x, 0.85, -4.6], [0.5, 0.45, 0.5]); }

  // ── 확장 예정지: 가게 단계만큼 별관이 올라간다 ──
  for (let x = -2.6; x <= 4.6; x += 0.9) { block(x, -11.6, 0.14, 0.14, 0.7, '#c99a6b'); block(x, -2.6, 0.14, 0.14, 0.7, '#c99a6b'); }
  for (let z = -11.6; z <= -2.6; z += 0.9) { block(-2.6, z, 0.14, 0.14, 0.7, '#c99a6b'); block(4.6, z, 0.14, 0.14, 0.7, '#c99a6b'); }
  const floors = S.shopLv - 1;
  if (floors > 0) {
    block(1, -7.8, 6, 5, 2.2 * floors, '#fde8cf');
    for (let f = 0; f < floors; f++) block(1, -5.25, 4.6, 0.08, 0.9, '#bfe6f5', f * 2.2 + 0.8);
    roof(1, -7.8, 6.4, 5.4, 1.6, 2.2 * floors, '#e8885a');
  } else {
    for (const [x, z, s] of [[-0.5, -8, 1], [0.6, -8.3, 0.8], [2.6, -6, 0.9], [0, -8.1, 0.7]]) block(x, z, s, s, s * 0.8, '#d9a36c', z === -8.1 ? 0.8 : 0);
    sign('확장 예정', 1, 1.0, -4.0, 2.4, '#fff6e4', '#7a4e36', 0.8).position.y = 1.2;
    add(G.cyl, '#9a6a45', [1, 0.4, -4.1], [0.06, 0.8, 0.06]);
  }

  // ── 분수 광장 ──
  const px = 12.5, pz = -7.5;
  add(G.cyl, '#f6ead6', [px, 0.09, pz], [5.6, 0.1, 5.6]);
  if (t.layer.useCode('plaza_fountain')) {
    add(G.cyl, '#e2d2b6', [px, 0.35, pz], [2.4, 0.6, 2.4]);
    t.water.push(add(G.cyl, '#8fd4f2', [px, 0.645, pz], [2.1, 0.06, 2.1])); // 출렁여도 윗면이 그릇(0.65) 위 — 깜빡임 없음
    add(G.cyl, '#e2d2b6', [px, 1.1, pz], [0.35, 1.4, 0.35]);
    add(G.cyl, '#e2d2b6', [px, 1.8, pz], [1.0, 0.2, 1.0]);
    t.spout = add(G.ball, '#bfe9fb', [px, 2.2, pz], [0.45, 0.6, 0.45], null, scene, { transparent: true, opacity: 0.85 });
  } else { scene.add(t.layer.base.plaza_fountain); t.spout = null; }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const x = px + Math.cos(a) * 4.4, z = pz + Math.sin(a) * 4.4;
    if (z > pz && Math.abs(x - NODES.plaza[0]) < 1.8) continue; // 광장 입구(손님이 들어와 쉬는 자리)에는 세우지 않는다
    const lamp = t.layer.shape('plaza_bread_lamp', x, z); if (lamp) { scene.add(lamp); continue; } // 빵 가로등 GLB
    add(G.cyl, '#8a6a52', [x, 1.2, z], [0.08, 2.4, 0.08]);
    add(G.ball, '#fff1b8', [x, 2.5, z], [0.24, 0.24, 0.24], null, scene, { emissive: 0x6b5a20 });
  }
  for (const [x, z, r] of [[px - 3.3, pz - 4.6, 0], [px + 3.3, pz - 4.6, 0], [px - 4.8, pz + 3.0, Math.PI / 2]]) {
    const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = r; scene.add(b);
    block(0, 0, 1.8, 0.6, 0.12, '#c98a54', 0.45, b); block(0, -0.25, 1.8, 0.12, 0.6, '#c98a54', 0.5, b);
    block(-0.75, 0, 0.12, 0.5, 0.45, '#8a6a52', 0, b); block(0.75, 0, 0.12, 0.5, 0.45, '#8a6a52', 0, b);
  }
  block(px + 4.6, pz + 4.2, 1.6, 0.2, 1.2, '#fff6e4', 0.8); block(px + 4.0, pz + 4.2, 0.12, 0.12, 2, '#8a6a52'); block(px + 5.2, pz + 4.2, 0.12, 0.12, 2, '#8a6a52');
  for (const [x, z] of [[px - 5, pz - 5], [px + 5, pz - 5.5]]) tree(x, z, 1.1, '#94d36d');

  // ── 상점가 ──
  const shops = [['꽃집', '#fbd3dc', '#f08ca2'], ['잡화점', '#d3e6f8', '#6fa7d9'], ['젤리', '#e9d6f8', '#a77ad9']];
  shops.forEach(([name, wall, roof], i) => {
    const x = 21.8 + i * 3.7, z = -8.4, hgt = 3 + (i % 2) * 0.8;
    if (i === 1 && !t.layer.useCode('shops_milk_shop')) { scene.add(t.layer.base.shops_milk_shop); return; } // 가운데 잡화점 → 우유 가게 GLB
    block(x, z, 3.3, 4.4, hgt, wall);
    pyramid(x, z, 3.6, 1.5, hgt, roof);
    for (let k = 0; k < 4; k++) block(x - 1.25 + k * 0.83, z + 2.45, 0.83, 0.7, 0.2, k % 2 ? '#fffaf0' : roof, 2.1);
    block(x, z + 2.22, 1.0, 0.08, 1.7, '#a8693f');
    sign(name, x, hgt - 0.35, z + 2.6, 2.4, '#fffaf0', '#7a4e36', 0.7);
    if (i === 0) for (let k = 0; k < 3; k++) { add(G.cyl, '#d8835a', [x - 1.4 + k * 0.45, 0.2, z + 3.1], [0.18, 0.4, 0.18]); add(G.ball, ['#ff8fa3', '#ffd36a', '#b49af0'][k], [x - 1.4 + k * 0.45, 0.55, z + 3.1], [0.26, 0.24, 0.26]); }
  });
  for (const x of [20.6, 30.6]) tree(x, -1.8, 0.9);

  // ── 재료 농장: 밀밭 · 헛간 · 풍차 ──
  if (t.layer.useCode('farm_wheat')) for (let r = 0; r < 6; r++) block(-27.5, -12.4 + r * 1.35, 6.2, 0.9, 0.55, r % 2 ? '#f2d36b' : '#e9c45a');
  else scene.add(t.layer.base.farm_wheat);
  block(-20.3, -9.5, 4.4, 4.6, 2.6, '#de6b52');
  roof(-20.3, -9.5, 4.8, 5.0, 1.8, 2.6, '#a8483a');
  block(-20.3, -7.15, 1.8, 0.08, 1.8, '#fff1dc');
  add(G.cyl6, '#fff1dc', [-27.5, 2.2, -2.9 - 1], [0.9, 4.4, 0.9]);
  add(G.cone8, '#de6b52', [-27.5, 4.9, -3.9], [1.05, 1.0, 1.05]);
  const mill = new THREE.Group(); mill.position.set(-27.5, 3.8, -2.85); scene.add(mill);
  for (let k = 0; k < 4; k++) add(G.box, '#fffaf0', [Math.sin(k * Math.PI / 2) * 1.6, Math.cos(k * Math.PI / 2) * 1.6, 0], [0.4, 3.4, 0.08], [0, 0, -(k * Math.PI) / 2], mill);
  add(G.ball, '#c98a54', [0, 0, 0.05], [0.28, 0.28, 0.2], null, mill);
  t.spin.push({ obj: mill, axis: 'z', speed: 0.9 });
  for (const [x, z] of [[-17.8, -3], [-30.6, -1.6]]) tree(x, z, 1);
  for (let x = -31; x <= -17.4; x += 1.1) if (Math.abs(x - NODES.farm[0]) > 1.7) block(x, -1.7, 0.12, 0.12, 0.6, '#c99a6b'); // 수레 길 폭만큼 울타리 문

  // ── 정류장: 버스 · 지붕 · 표지판 ──
  block(-26, 9.4, 4.2, 1.6, 0.1, '#c9ced9');
  for (const x of [-27.8, -24.2]) block(x, 9.0, 0.14, 0.14, 2.3, '#7f8aa3');
  block(-26, 9.2, 4.4, 1.8, 0.16, '#6fa7d9', 2.3);
  block(-26, 9.7, 3.4, 0.4, 0.15, '#c98a54', 0.5);
  block(-24, 12.2, 5.6, 2.2, 2.2, '#ffd36a', 0.35);
  for (let k = 0; k < 4; k++) block(-25.9 + k * 1.25, 11.08, 0.9, 0.06, 0.8, '#bfe6f5', 1.4);
  for (const x of [-25.8, -22.2]) for (const z of [11.1, 13.3]) add(G.cyl, '#5d5d6b', [x, 0.38, z], [0.38, 0.22, 0.38], [Math.PI / 2, 0, 0]);
  block(-29.4, 7.8, 0.12, 0.12, 2.4, '#7f8aa3'); add(G.cyl, '#6fa7d9', [-29.4, 2.5, 7.8], [0.5, 0.08, 0.5], [Math.PI / 2, 0, 0]);
  for (const [x, z] of [[-30.6, 13.6], [-21.8, 6.8]]) tree(x, z, 0.9);

  // ── 냥냥 공원: 연못 · 놀이터 · 벤치 · 나무 ──
  t.water.push(add(G.cyl, '#8fd4f2', [-13.5, 0.06, 15.5], [3.6, 0.08, 2.6]));
  add(G.cyl, '#e8dcc0', [-13.5, 0.04, 15.5], [3.9, 0.06, 2.9]);
  for (const [x, z] of [[-14.8, 14.8], [-12.4, 16.4]]) add(G.cyl, '#6fbf5a', [x, 0.12, z], [0.45, 0.04, 0.45]);
  block(-5.5, 11.4, 1.2, 1.2, 2.0, '#f2735c'); // 미끄럼틀 계단탑
  add(G.box, '#ffd36a', [-5.5, 1.0, 13.0], [0.9, 0.12, 2.6], [-0.65, 0, 0]);
  for (const x of [-9.2, -7.4]) block(x, 11.2, 0.12, 0.12, 2.0, '#6fa7d9');
  block(-8.3, 11.2, 2.0, 0.14, 0.14, '#6fa7d9', 2.0);
  for (const x of [-8.9, -7.7]) { block(x, 11.2, 0.04, 0.04, 1.2, '#7a4e36', 0.8); block(x, 11.2, 0.5, 0.3, 0.08, '#c98a54', 0.75); }
  block(-17.5, 11.8, 0.6, 1.8, 0.45, '#c98a54'); block(-1.6, 17.2, 1.8, 0.6, 0.45, '#c98a54');
  for (const [x, z, s] of [[-18, 8, 1.2], [-16.5, 18.8, 1.1], [-10, 19, 1], [-3.2, 8.4, 1.1], [-1.3, 19, 0.9], [-18.5, 15.4, 1], [-7.6, 17.6, 0.8]]) tree(x, z, s, Math.random() < 0.3 ? '#6fbf5a' : '#86cf68');
  for (const [x, z, c] of [[-10.5, 9.6, '#ff8fa3'], [-15.6, 10.2, '#ffd36a'], [-4, 16.4, '#b49af0']]) for (let k = 0; k < 5; k++) add(G.ball, c, [x + (k % 3) * 0.4, 0.2, z + ((k / 3) | 0) * 0.4], [0.22, 0.2, 0.22]);

  // ── 이웃 마을: 집 여섯 채 ──
  const roofs = ['#e8885a', '#6fa7d9', '#f08ca2', '#8fbf5a', '#b49af0', '#f2b84b'];
  for (let i = 0; i < 6; i++) {
    const x = 10.5 + (i % 3) * 7.5, z = 10.2 + ((i / 3) | 0) * 6.6, hgt = 2.2 + (i % 2) * 0.5;
    block(x, z, 3.6, 3.2, hgt, i % 2 ? '#fff1dc' : '#fde8cf');
    pyramid(x, z, 4.0, 1.6, hgt, roofs[i]);
    block(x - 0.7, z + 1.62, 0.8, 0.08, 1.3, '#a8693f');
    block(x + 0.8, z + 1.62, 0.9, 0.08, 0.7, '#bfe6f5', 1.0);
    for (let k = -2; k <= 2; k++) if (Math.abs(x + k * 0.8 - NODES.homes[0]) > 1.8 || Math.abs(z + 2.6 - NODES.homes[1]) > 1.2) block(x + k * 0.8, z + 2.6, 0.12, 0.12, 0.55, '#fffaf0'); // 쉬는 자리 쪽은 대문
    tree(x + 2.6, z - 1.2, 0.75);
  }

  // 마을 둘레 숲 (테두리)
  const edge = [];
  for (let x = TOWN.x0 - 4; x <= TOWN.x1 + 4; x += 3.2) { edge.push([x, TOWN.z0 - 2.5 + Math.sin(x) * 0.8]); edge.push([x + 1.5, TOWN.z1 + 2.5 + Math.cos(x) * 0.8]); }
  for (let z = TOWN.z0; z <= TOWN.z1; z += 3.2) if (Math.abs(z - ROAD_Z) > 3) { edge.push([TOWN.x0 - 2.5, z]); edge.push([TOWN.x1 + 2.5, z + 1]); }
  const trunk = new THREE.InstancedMesh(G.box, mat('#9a6a45'), edge.length);
  const crown = new THREE.InstancedMesh(G.ball, mat('#79bd5e'), edge.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  edge.forEach(([x, z], i) => {
    const k = 1.1 + ((i * 37) % 10) / 14;
    trunk.setMatrixAt(i, m4.compose(v.set(x, 0.55 * k, z), q, s.set(0.4 * k, 1.1 * k, 0.4 * k)));
    crown.setMatrixAt(i, m4.compose(v.set(x, 1.7 * k, z), q, s.set(1.3 * k, 1.2 * k, 1.3 * k)));
  });
  scene.add(trunk, crown);

  // 굴뚝 연기
  for (let i = 0; i < 5; i++) t.puffs.push(add(G.ball, '#ffffff', [0, 0, 0], [0.4, 0.4, 0.4], null, scene, { transparent: true, opacity: 0.7 }));
  // 14) 지면 묶음(잔디 결 · 구역 바닥 · 길 · 지면 장식 GLB · 마을 밖 이웃 동네) — 나무 · 건물을 다 그린 뒤 깐다(나무 그늘 · 건물 그림자 자리를 장면에서 뽑음)
  t.ground = t.layer.ground({ town: TOWN, zones: ZONES, nodes: NODES, roads: ROADS, roadW: ROAD_W, roadX: ROAD_X, roadZ: ROAD_Z, pond: { x: -13.5, z: 15.5, rx: 3.9, rz: 2.9 } }, scene);
  if (t.ground) scene.add(t.ground.group);
  // 7) 구역 소품(단계별) — 물 높이는 각자 기억, 움직이는 것 표시
  scene.add(t.layer.props);
  for (const m of t.water) m.userData.y0 = m.position.y;
  for (const o of [mill, t.spout, ...t.water, ...t.puffs]) if (o) o.userData.dyn = true;
  mergeStatic(t);
}

/** 움직이지 않는 메시를 재질별로 한 덩어리로 합친다 (드로우콜 수백 → 수십) */
function mergeStatic(t) {
  const groups = new Map(), drop = [];
  const dyn = (o) => { for (; o; o = o.parent) if (o.userData.dyn) return true; return false; };
  t.scene.updateMatrixWorld(true);
  t.scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.material.isMeshLambertMaterial || o.material.transparent || dyn(o)) return;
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

function buildWalkerMeshes(t) {
  const { add } = t.make, G = t.G, { mat } = t.kit;
  const shadow = mat('#000000', { transparent: true, opacity: 0.16, depthWrite: false });
  for (const w of t.walkers) {
    const g = new THREE.Group();
    t.scene.add(g);
    w.mesh = g;
    const sh = add(G.disc, shadow, [0, 0.13, 0], [0.55, 0.55, 1], [-Math.PI / 2, 0, 0], g);
    sh.renderOrder = 1;
    if (w.kind === 'cart') {
      add(G.box, w.body, [0, 0.75, 0], [1.4, 0.6, 1.0], null, g);
      add(G.ball, '#f2d36b', [0, 1.15, 0], [0.6, 0.35, 0.45], null, g);
      for (const x of [-0.5, 0.5]) for (const z of [-0.55, 0.55]) add(G.cyl, '#7a4e36', [x, 0.32, z], [0.32, 0.1, 0.32], [Math.PI / 2, 0, 0], g);
      sh.scale.set(1.0, 0.8, 1);
      continue;
    }
    const big = w.kind === 'cat' ? 1.25 : 1;
    const body = new THREE.Group(); body.scale.setScalar(big); g.add(body); w.body3 = body;
    add(G.cyl, w.body, [0, 0.45, 0], [0.34, 0.6, 0.3], null, body);
    add(G.ball, w.body, [0, 1.0, 0], [0.4, 0.36, 0.38], null, body);
    for (const s of [-1, 1]) add(G.cone4, w.accent, [s * 0.22, 1.33, 0], [0.13, 0.26, 0.11], [0, Math.PI / 4, -s * 0.25], body);
    add(G.ball, '#5b3a2a', [-0.13, 1.03, 0.33], [0.05, 0.06, 0.03], null, body);
    add(G.ball, '#5b3a2a', [0.13, 1.03, 0.33], [0.05, 0.06, 0.03], null, body);
    add(G.cyl, w.body, [0, 0.55, -0.32], [0.06, 0.6, 0.06], [-0.7, 0, 0], body); // 꼬리
    if (w.kind === 'cat') add(G.cyl, '#f2735c', [0, 0.72, 0], [0.36, 0.1, 0.32], null, body); // 스카프
    w.breadMesh = add(G.box, '#d9a05b', [0.28, 0.55, 0.22], [0.34, 0.18, 0.22], null, body);
  }
}

function drawGL(t) {
  const { renderer, scene, camera, cam } = t;
  const w = VIEW.w, hgt = VIEW.h;
  const { ppu } = viewSpan(w, hgt, cam.zoom);
  camera.left = -w / 2 / ppu; camera.right = w / 2 / ppu; camera.top = hgt / 2 / ppu; camera.bottom = -hgt / 2 / ppu;
  camera.updateProjectionMatrix();
  const D = 120;
  camera.position.set(cam.cx, Math.sin(PITCH) * D, cam.cz + Math.cos(PITCH) * D);
  camera.lookAt(cam.cx, 0, cam.cz);
  // 낮밤: 2D 베이커리와 같은 시계
  if (t.frames % 30 === 1) {
    const d = dayState();
    renderer.setClearColor(d.skyBot);
    t.hemi.intensity = 2.1 - d.dark * 1.0;
    t.sun.intensity = 1.6 * (1 - d.dark * 0.8);
    t.hemi.color.set(d.tint);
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
  for (const wk of t.walkers) {
    const m = wk.mesh;
    m.visible = wk.vis;
    if (!wk.vis) continue;
    m.position.set(wk.x, 0, wk.z);
    m.rotation.y = wk.dir;
    if (wk.body3) {
      wk.body3.position.y = Math.abs(Math.sin(wk.bob)) * (wk.state === 'rest' ? 0.02 : 0.12);
      wk.body3.rotation.z = Math.sin(wk.bob) * (wk.state === 'rest' ? 0.02 : 0.08);
      wk.breadMesh.visible = !!wk.bread;
    }
  }
  for (const [i, gf] of (t.gifts || []).entries()) { // 산책 선물: 통통 튀고 반짝임
    gf.box.position.y = Math.abs(Math.sin(t.time * 2.4 + i)) * 0.3;
    gf.glow.position.set(0.55, 1.55 + gf.box.position.y, 0); gf.glow.material.opacity = 0.45 + 0.4 * Math.abs(Math.sin(t.time * 3 + i * 2));
    gf.glow.scale.setScalar(0.9 + 0.35 * Math.sin(t.time * 3 + i * 2));
  }
  t.layer?.update(cam, w, hgt); // 화면 삼각형 예산: 화면 밖 GLB 는 끄고 먼 것부터 단순한 판으로(game/town_lod.js)
  renderer.render(scene, camera);
}

function disposeGL(t) {
  if (!t.renderer) return;
  t.kit.dispose();
  t.layer?.dispose(); t.layer = null;
  t.giftMats?.forEach((m) => m.dispose()); t.gifts = [];
  t.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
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
    const main = (az === ROAD_Z && bz === ROAD_Z) || (ax === ROAD_X && bx === ROAD_X), r = (main ? ROAD_W : 1.8) / 2;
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
