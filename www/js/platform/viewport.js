import { W, H, VIEW, HUD_GOLD } from '../game/layout.js';
import { safeInsets } from './native.js';

export function idle(work) {
  if (window.requestIdleCallback) requestIdleCallback(work, { timeout: 1200 });
  else setTimeout(work, 32);
}

// 두 앱은 가로 고정이다. 세로 호스트(회전 전 웹뷰, 분할 화면)에서도 같은
// 가로 무대를 유지하고 물리 화면의 네 안전 여백과 입력 좌표를 함께 회전한다.
let clockwise = false;
let scale = 1;

export const stageScale = () => scale;
export function clientPoint(element, x, y) {
  const r = element.getBoundingClientRect();
  const u = (x - r.left) / r.width, v = (y - r.top) / r.height;
  return clockwise ? { x: v, y: 1 - u } : { x: u, y: v };
}

export function fitStage(stage) {
  const inset = safeInsets();
  clockwise = innerHeight > innerWidth;
  const s = clockwise ? { l: inset.t, r: inset.b, t: inset.r, b: inset.l } : inset;
  const w = clockwise ? innerHeight : innerWidth, h = clockwise ? innerWidth : innerHeight;
  scale = Math.min(w / W, h / H);
  VIEW.w = w / scale; VIEW.h = h / scale;
  VIEW.ox = (VIEW.w - W) / 2; VIEW.oy = (VIEW.h - H) / 2; VIEW.sb = s.b / scale; VIEW.sl = s.l / scale; VIEW.sr = s.r / scale;
  const st = stage.style;
  st.width = VIEW.w + 'px'; st.height = VIEW.h + 'px';
  st.transform = (clockwise ? `translateX(${h}px) rotate(90deg) ` : '') + `scale(${scale})`;
  stage.toggleAttribute('data-rotated', clockwise);
  const set = (k, v) => st.setProperty(k, v + 'px');
  set('--ox', VIEW.ox); set('--oy', VIEW.oy);
  set('--sl', s.l / scale); set('--sr', s.r / scale); set('--st', s.t / scale); set('--sb', s.b / scale);
  HUD_GOLD.x = -VIEW.ox + s.l / scale + 60; HUD_GOLD.y = -VIEW.oy + s.t / scale + 38;
  set('--min-tap', Math.ceil(44 / scale));
  return scale;
}
