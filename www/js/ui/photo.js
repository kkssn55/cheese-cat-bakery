// 사진 모드: HUD 를 숨기고 씬을 자유롭게 확대/이동해서 찍는다. 필터·프레임은 캔버스에 직접 그려져
// 미리보기와 저장 결과가 같다. 찍은 사진은 썸네일로 앨범(S.photos)에 남는다.
import { stageScale, clientPoint } from '../platform/viewport.js';
import { S, saveState } from '../core/state.js';
import { sfx } from '../core/sfx.js';
import { PHOTO_MAX } from '../core/rules.js';
import { VIEW } from '../game/layout.js';
import { world } from '../game/world.js';
import { render } from '../game/render.js';
import { h, $ } from './dom.js';
import { shareImage, haptic } from '../platform/native.js';

const FILTERS = [['none', '기본'], ['warm', '따뜻'], ['dreamy', '몽글'], ['sepia', '세피아']];
const FRAMES = [['none', '프레임 없음'], ['polaroid', '폴라로이드'], ['sticker', '스티커']];
const MAX_ZOOM = 3;
let ui = null, canvas = null, pointers = new Map(), pinch = 0;

const clampCam = () => {
  const p = world.photo;
  p.zoom = Math.max(1, Math.min(MAX_ZOOM, p.zoom));
  p.x = Math.max(0, Math.min(VIEW.w - VIEW.w / p.zoom, p.x));
  p.y = Math.max(0, Math.min(VIEW.h - VIEW.h / p.zoom, p.y));
};

// (sx, sy) 화면상의 한 점을 고정한 채 확대/축소
function zoomAt(factor, sx = VIEW.w / 2, sy = VIEW.h / 2) {
  const p = world.photo, wx = p.x + sx / p.zoom, wy = p.y + sy / p.zoom;
  p.zoom = Math.max(1, Math.min(MAX_ZOOM, p.zoom * factor));
  p.x = wx - sx / p.zoom; p.y = wy - sy / p.zoom;
  clampCam();
}

const toStage = (e) => {
  const p = clientPoint(canvas, e.clientX, e.clientY);
  return { x: p.x * VIEW.w, y: p.y * VIEW.h, k: 1 / stageScale() };
};

const onDown = (e) => { pointers.set(e.pointerId, toStage(e)); pinch = 0; };
const onUp = (e) => { pointers.delete(e.pointerId); pinch = 0; };
function onMove(e) {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId), cur = toStage(e);
  pointers.set(e.pointerId, cur);
  if (pointers.size === 1) { // 드래그 = 이동
    world.photo.x -= (cur.x - prev.x) / world.photo.zoom;
    world.photo.y -= (cur.y - prev.y) / world.photo.zoom;
    clampCam();
  } else if (pointers.size === 2) { // 핀치 = 확대
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
    pinch = d;
  }
}
const onWheel = (e) => { e.preventDefault(); const p = toStage(e); zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, p.x, p.y); };

export const inPhotoMode = () => !!world.photo;

export function enterPhoto() {
  if (world.photo) return;
  canvas = $('#scene');
  world.photo = { zoom: 1, x: 0, y: 0, filter: 'none', frame: 'none' };
  $('#hud').hidden = true;
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  // #layer-pop은 화면 중앙의 16:9 영역이다. 이미 확보된 양옆/위아래 여백을 빼고
  // 노치·홈바가 침범한 만큼만 조작부를 옮긴다. 확대·촬영 캔버스는 그대로 둔다.
  const inset = (edge, offset) => `max(0px, calc(var(--s${edge}) - var(--o${offset})))`;
  ui = h('div', { class: 'photo-ui', style: {
    top: inset('t', 'y'), right: inset('r', 'x'), bottom: inset('b', 'y'), left: inset('l', 'x'),
  } });
  drawUi();
  $('#layer-pop').append(ui);
  sfx.pop();
}

function drawUi() {
  const p = world.photo;
  const chips = (list, key) => list.map(([id, label]) =>
    h('button', { class: 'chip' + (p[key] === id ? ' on' : ''), 'aria-pressed': String(p[key] === id), [`data-${key}`]: id, onTap: () => { p[key] = id; sfx.tap(); drawUi(); } }, label));
  ui.replaceChildren(
    h('button', { class: 'hud-btn photo-exit', id: 'photo-exit', onTap: exitPhoto }, '나가기'),
    h('p', { class: 'photo-tip' }, '드래그로 이동 · 핀치/휠로 확대'),
    h('div', { class: 'photo-bar' },
      h('div', { class: 'row wrap' }, chips(FILTERS, 'filter')),
      h('div', { class: 'row wrap' }, chips(FRAMES, 'frame'),
        h('button', { class: 'chip' + (world.paused ? ' on' : ''), id: 'photo-pause', onTap: () => { world.paused = !world.paused; drawUi(); } }, world.paused ? '멈춤 해제' : '멈춤'),
        h('button', { class: 'chip', onTap: () => zoomAt(1 / 1.25) }, '−'),
        h('button', { class: 'chip', id: 'photo-zoom-in', onTap: () => zoomAt(1.25) }, '+')),
    ),
    h('button', { class: 'shutter', id: 'photo-shutter', 'aria-label': '사진 찍기', onTap: shoot }, h('i')),
  );
  for (const btn of ui.querySelectorAll('button')) {
    btn.style.minWidth = btn.style.minHeight = 'var(--min-tap)';
  }
}

export function exitPhoto() {
  if (!world.photo) return;
  world.photo = null;
  world.paused = false;
  canvas.removeEventListener('pointerdown', onDown);
  canvas.removeEventListener('pointermove', onMove);
  removeEventListener('pointerup', onUp);
  removeEventListener('pointercancel', onUp);
  canvas.removeEventListener('wheel', onWheel);
  pointers.clear();
  ui.remove(); ui = null;
  $('#hud').hidden = false;
}

function shoot() {
  // 방금 프레임을 그대로 다시 그려서 캡처 (WebGL 이 아니라 2D 캔버스라 바로 읽을 수 있다)
  render(canvas.getContext('2d'), canvas.width / VIEW.w);
  const full = canvas.toDataURL('image/jpeg', 0.92);
  const t = document.createElement('canvas');
  t.width = 320; t.height = 180;
  { // 썸네일은 16:9 로 가운데를 잘라 담는다
    const cw = Math.min(canvas.width, canvas.height * 16 / 9), ch = cw * 9 / 16;
    t.getContext('2d').drawImage(canvas, (canvas.width - cw) / 2, (canvas.height - ch) / 2, cw, ch, 0, 0, 320, 180);
  }
  S.photos.unshift({ t: Date.now(), d: t.toDataURL('image/jpeg', 0.7) });
  S.photos.length = Math.min(S.photos.length, PHOTO_MAX);
  saveState();
  sfx.ding();
  haptic('MEDIUM');

  const flash = h('div', { class: 'flash' });
  $('#stage').append(flash);
  setTimeout(() => flash.remove(), 400);

  const name = `cheesecat-${Date.now()}.jpg`;
  const el = h('div', { class: 'modal-wrap' }, h('div', { class: 'modal photo-result' },
    h('h2', {}, '찰칵! 앨범에 담았어요'),
    h('img', { src: full, id: 'photo-img' }),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', id: 'photo-close', onTap: () => el.remove() }, '계속 찍기'),
      h('button', { class: 'btn', onTap: () => shareImage(full, name) }, '저장 · 공유')),
  ));
  $('#layer-modal').append(el);
}
