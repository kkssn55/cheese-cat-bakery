// 베이커리 씬 렌더링 (Canvas 2D). 배경은 한 번만 그려 캐시하고, 나머지는 매 프레임 그린다.
import { THEME_BY_ID, SHOP_LEVELS } from '../data/meta.js';
import { S } from '../core/state.js';
import * as R from '../core/rules.js';
import { BREADS, INGREDIENTS } from '../data/breads.js';
import { STAFF } from '../data/staff.js';
import { W, H, VIEW, FLYER, FLOOR_Y, ST, BADGE, BIN_ROWS, slotPos, ovenSlotPos, CAT_LABEL_H, CUST_H, safeBottom } from './layout.js';
import { img, LINE } from './art.js';
import { drawPuppet } from './puppet.js';
import { world, towerSpot, pendingOf, demandOf, needsBake } from './world.js';
import { dayState, mix } from './daynight.js';
import { drawProp } from './props3d.js';

const FONT = (px) => `${px}px Jua, sans-serif`;
let bg = null;
const LAMPS = [[452, 118], [896, 118]]; // 펜던트 조명 위치
const WIN = { x: 1030, y: 330, w: 200, h: 235 };
const CLOCK = { x: 388, y: 146, r: 27 };   // 오븐 위 벽시계 (바늘은 게임 속 시각을 따라 돈다)
const RUG = { x: 560, y: 626, rx: 275, ry: 60 };
// 꼬마전구 줄 (조명 ~ 문 위). 밤이면 하나씩 반짝인다
const BULB_COLS = ['#ffd45e', '#f9b3ad', '#bfe0b0', '#bcdcf5'];
const BULBS = Array.from({ length: 11 }, (_, i) => {
  const t = (i + 0.5) / 11, u = 1 - t;
  return [u * u * 905 + 2 * u * t * 1095 + t * t * 1290, u * u * 8 + 2 * u * t * 78 + t * t * 8 + 9, BULB_COLS[i % 4]];
});

function rr(x, px, py, w, h, r) {
  x.beginPath();
  x.roundRect(px, py, w, h, r);
}
function box(x, px, py, w, h, r, fill, lw = 5) {
  rr(x, px, py, w, h, r);
  x.fillStyle = fill; x.fill();
  if (lw) { x.lineWidth = lw; x.strokeStyle = LINE; x.stroke(); }
}
function circle(x, cx, cy, r, fill, lw = 0) {
  x.beginPath(); x.arc(cx, cy, r, 0, 7);
  if (fill) { x.fillStyle = fill; x.fill(); }
  if (lw) { x.lineWidth = lw; x.strokeStyle = LINE; x.stroke(); }
}
function text(x, str, px, py, size, color = '#7a4e36', align = 'center', outline = 0) {
  x.font = FONT(size); x.textAlign = align; x.textBaseline = 'middle';
  if (outline) { x.lineWidth = outline; x.strokeStyle = '#fffaf0'; x.lineJoin = 'round'; x.strokeText(str, px, py); }
  x.fillStyle = color; x.fillText(str, px, py);
}

// ───────── 배경 (정적) ─────────
// 넓은 화면(19.5:9 등)에서 게임 영역 양옆에 생기는 벽 · 바닥을 꾸민다: 액자와 화분
function drawSideDecor(x, L, R) {
  const m = VIEW.ox / 2;
  const frame = (cx, cy, w, h, col, deco) => {
    box(x, cx - w / 2, cy - h / 2, w, h, 10, '#fffaf0', 5);
    box(x, cx - w / 2 + 10, cy - h / 2 + 10, w - 20, h - 20, 6, col, 3);
    deco(cx, cy);
  };
  const pot = (cx, by, s) => {
    x.lineWidth = 4; x.strokeStyle = LINE;
    [[-26, -96, -0.5], [0, -128, 0], [26, -96, 0.5], [-14, -60, -0.9], [14, -60, 0.9]].forEach(([dx, dy, rot]) => {
      x.fillStyle = '#a9d195';
      x.beginPath(); x.ellipse(cx + dx * s, by + dy * s, 20 * s, 40 * s, rot, 0, 7); x.fill(); x.stroke();
    });
    x.fillStyle = '#f2a98c';
    x.beginPath(); x.moveTo(cx - 40 * s, by - 62 * s); x.lineTo(cx + 40 * s, by - 62 * s); x.lineTo(cx + 30 * s, by); x.lineTo(cx - 30 * s, by); x.closePath(); x.fill(); x.stroke();
    box(x, cx - 46 * s, by - 74 * s, 92 * s, 18 * s, 8, '#f6bda4', 4);
  };
  const w = Math.min(96, VIEW.ox - 40);
  frame(L + m, 190, w, w * 1.2, '#fde0c6', (cx, cy) => { // 식빵 그림
    box(x, cx - w * 0.24, cy - w * 0.1, w * 0.48, w * 0.36, 6, '#f4c98a', 3);
    circle(x, cx - w * 0.13, cy - w * 0.1, w * 0.14, '#f4c98a', 3); circle(x, cx + w * 0.13, cy - w * 0.1, w * 0.14, '#f4c98a', 3);
  });
  frame(R - m, 150, w, w, '#fbe3ea', (cx, cy) => text(x, '♥', cx, cy + 2, w * 0.5, '#f08a7c'));
  pot(L + m, FLOOR_Y + 40, Math.min(1, VIEW.ox / 130));
  pot(R - m + 10, FLOOR_Y + 200, Math.min(1.1, VIEW.ox / 120));
}

// 가운데 깔린 타원 러그: 크림색 바탕 + 물결 테두리 + 발바닥 무늬
function drawRug(x) {
  const { x: cx, y: cy, rx, ry } = RUG;
  x.fillStyle = 'rgba(150,100,74,0.10)'; x.beginPath(); x.ellipse(cx, cy + 5, rx + 4, ry + 3, 0, 0, 7); x.fill();
  x.fillStyle = '#f9c9c0'; x.beginPath(); // 물결(스캘럽) 테두리
  for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2, px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry; x.moveTo(px + 13, py); x.arc(px, py, 13, 0, 7); }
  x.fill();
  x.fillStyle = '#fff6e6'; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fill();
  x.lineWidth = 3; x.strokeStyle = '#f3b3a6'; x.setLineDash([12, 10]);
  x.beginPath(); x.ellipse(cx, cy, rx - 16, ry - 11, 0, 0, 7); x.stroke(); x.setLineDash([]);
  x.fillStyle = 'rgba(246,176,160,0.55)'; // 발바닥 무늬
  [[-150, -6, -0.3], [-40, 16, 0.2], [70, -10, -0.1], [170, 12, 0.35]].forEach(([dx, dy, rot]) => {
    x.save(); x.translate(cx + dx, cy + dy); x.rotate(rot); x.scale(1, 0.62);
    x.beginPath(); x.ellipse(0, 6, 11, 9, 0, 0, 7); x.fill();
    [[-11, -6], [-4, -11], [4, -11], [11, -6]].forEach(([tx, ty]) => { x.beginPath(); x.arc(tx, ty, 3.6, 0, 7); x.fill(); });
    x.restore();
  });
}

// 창문: 커튼 봉 · 묶은 커튼 · 창턱의 작은 화분
function drawWindowDecor(x, wx, wy, ww, wh) {
  const l = wx - ww / 2, r = wx + ww / 2, top = wy - wh;
  for (const s of [-1, 1]) { // 양옆으로 묶은 커튼
    const e = s < 0 ? l - 12 : r + 12, X = (d) => e - s * d;
    x.beginPath();
    x.moveTo(X(0), top - 6); x.lineTo(X(78), top - 6);
    x.bezierCurveTo(X(74), top + 70, X(46), top + 118, X(20), top + 142);
    x.bezierCurveTo(X(34), top + 176, X(40), top + 204, X(38), wy - 8);
    x.lineTo(X(0), wy - 8); x.closePath();
    x.fillStyle = '#fbd3cd'; x.fill(); x.lineWidth = 4; x.strokeStyle = LINE; x.stroke();
    x.lineWidth = 2.5; x.strokeStyle = 'rgba(214,130,120,0.55)'; // 주름
    x.beginPath(); x.moveTo(X(26), top + 2); x.quadraticCurveTo(X(24), top + 80, X(12), top + 138); x.moveTo(X(52), top + 2); x.quadraticCurveTo(X(46), top + 76, X(18), top + 138);
    x.moveTo(X(14), top + 150); x.lineTo(X(16), wy - 14); x.moveTo(X(26), top + 156); x.lineTo(X(28), wy - 14); x.stroke();
    box(x, X(s < 0 ? 0 : 26), top + 134, 26, 13, 6, '#ffe08a', 3); // 묶는 끈
  }
  box(x, l - 30, top - 16, ww + 60, 12, 6, '#c99670', 4); // 커튼 봉
  circle(x, l - 30, top - 10, 9, '#ffd45e', 4); circle(x, r + 30, top - 10, 9, '#ffd45e', 4);
  // 창턱 화분: 작은 다육이와 튤립
  const pot = (cx, col) => { x.lineWidth = 3.5; x.strokeStyle = LINE; x.fillStyle = col; x.beginPath(); x.moveTo(cx - 15, wy - 26); x.lineTo(cx + 15, wy - 26); x.lineTo(cx + 11, wy - 3); x.lineTo(cx - 11, wy - 3); x.closePath(); x.fill(); x.stroke(); };
  x.lineWidth = 3.5; x.strokeStyle = LINE; x.fillStyle = '#a9d195';
  [[-9, -0.5], [9, 0.5], [0, 0]].forEach(([dx, rot]) => { x.beginPath(); x.ellipse(wx + 34 + dx, wy - 38, 7, 15, rot, 0, 7); x.fill(); x.stroke(); });
  pot(wx + 34, '#f2a98c');
  x.strokeStyle = '#7fae6c'; x.beginPath(); x.moveTo(wx - 40, wy - 26); x.lineTo(wx - 40, wy - 54); x.moveTo(wx - 28, wy - 26); x.lineTo(wx - 26, wy - 46); x.stroke();
  x.strokeStyle = LINE;
  circle(x, wx - 40, wy - 58, 8, '#f79aa8', 3.5); circle(x, wx - 25, wy - 49, 7, '#ffe08a', 3.5);
  pot(wx - 34, '#bcdcf5');
}

// 벽 선반: 잼 병 · 요리책 · 작은 화분
function drawWallShelf(x, cx, y) {
  box(x, cx - 54, y, 108, 11, 5, '#d79f73', 4);
  x.lineWidth = 4; x.strokeStyle = LINE;
  for (const s of [-1, 1]) { x.beginPath(); x.moveTo(cx + s * 38, y + 11); x.lineTo(cx + s * 38, y + 24); x.lineTo(cx + s * 26, y + 11); x.stroke(); }
  box(x, cx - 46, y - 30, 24, 30, 7, '#f79aa8', 3.5); box(x, cx - 44, y - 37, 20, 9, 3, '#fff4dc', 3.5); // 딸기잼
  box(x, cx - 41, y - 21, 14, 11, 3, '#fffaf0', 2);
  box(x, cx - 16, y - 38, 10, 38, 3, '#bcdcf5', 3.5); box(x, cx - 6, y - 33, 11, 33, 3, '#ffe08a', 3.5); // 요리책
  x.save(); x.translate(cx + 9, y); x.rotate(0.22); box(x, 0, -35, 10, 35, 3, '#bfe0b0', 3.5); x.restore();
  x.fillStyle = '#a9d195'; x.lineWidth = 3.5; // 화분
  [[-7, -0.5], [7, 0.5], [0, 0]].forEach(([dx, rot]) => { x.beginPath(); x.ellipse(cx + 38 + dx, y - 29, 6, 13, rot, 0, 7); x.fill(); x.stroke(); });
  x.fillStyle = '#f2a98c'; x.beginPath(); x.moveTo(cx + 26, y - 20); x.lineTo(cx + 50, y - 20); x.lineTo(cx + 46, y - 1); x.lineTo(cx + 30, y - 1); x.closePath(); x.fill(); x.stroke();
}

function drawClockFace(x) {
  const { x: cx, y: cy, r } = CLOCK;
  for (const s of [-1, 1]) { x.fillStyle = '#f9b3ad'; x.lineWidth = 4; x.strokeStyle = LINE; x.beginPath(); x.moveTo(cx + s * 24, cy - 12); x.lineTo(cx + s * 21, cy - 35); x.lineTo(cx + s * 6, cy - 25); x.closePath(); x.fill(); x.stroke(); } // 고양이 귀
  circle(x, cx, cy, r, '#f9b3ad', 4); circle(x, cx, cy, r - 7, '#fffaf0', 3);
  x.fillStyle = LINE;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; x.beginPath(); x.arc(cx + Math.sin(a) * (r - 12), cy - Math.cos(a) * (r - 12), i % 3 ? 1.2 : 2.2, 0, 7); x.fill(); }
}

function buildBackground(ratio) {
  const c = document.createElement('canvas');
  c.width = Math.round(VIEW.w * ratio); c.height = Math.round(VIEW.h * ratio);
  const x = c.getContext('2d');
  x.scale(ratio, ratio);
  x.translate(VIEW.ox, VIEW.oy); // 게임 영역 밖(좌우 · 위아래)까지 벽과 바닥을 이어 그린다
  const L = -VIEW.ox, T = -VIEW.oy, FW = VIEW.w, B = H + VIEW.oy, R = W + VIEW.ox;
  x.lineJoin = x.lineCap = 'round';

  // 벽
  const g = x.createLinearGradient(0, T, 0, FLOOR_Y);
  g.addColorStop(0, '#fff1dc'); g.addColorStop(1, '#fde0c6');
  x.fillStyle = g; x.fillRect(L, T, FW, FLOOR_Y - T);
  x.fillStyle = 'rgba(255,255,255,0.35)'; // 세로 줄무늬 벽지
  for (let i = -Math.ceil(VIEW.ox / 80) * 80; i < R; i += 80) x.fillRect(i, T, 40, FLOOR_Y - 70 - T);
  x.fillStyle = 'rgba(244,160,150,0.2)'; // 벽지 무늬: 줄 사이사이 작은 물방울
  for (let i = -Math.ceil(VIEW.ox / 80) * 80, n = 0; i < R; i += 80, n++) {
    for (let j = 40 + (n % 2) * 32; j < FLOOR_Y - 96; j += 64) { x.beginPath(); x.arc(i + 60, j, 3.2, 0, 7); x.fill(); }
  }
  x.fillStyle = '#f7cdb0'; x.fillRect(L, FLOOR_Y - 70, FW, 70); // 허리 몰딩(징두리 판벽)
  x.strokeStyle = 'rgba(214,150,112,0.38)'; x.lineWidth = 2;
  for (let i = -Math.ceil(VIEW.ox / 40) * 40 + 20; i < R; i += 40) { x.beginPath(); x.moveTo(i, FLOOR_Y - 58); x.lineTo(i, FLOOR_Y - 10); x.stroke(); }
  x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(L, FLOOR_Y - 66, FW, 4);
  x.fillStyle = '#eab894'; x.fillRect(L, FLOOR_Y - 74, FW, 8);

  // 바닥: 분홍 깅엄 체크
  x.fillStyle = '#fdeae4'; x.fillRect(L, FLOOR_Y, FW, B - FLOOR_Y);
  x.fillStyle = 'rgba(244,160,150,0.28)';
  for (let i = -Math.ceil(VIEW.ox / 90) * 90; i < R; i += 90) x.fillRect(i, FLOOR_Y, 45, B - FLOOR_Y);
  for (let j = FLOOR_Y; j < B; j += 90) x.fillRect(L, j, FW, 45);
  x.fillStyle = '#e3a98b'; x.fillRect(L, FLOOR_Y - 3, FW, 7);
  const fs = x.createLinearGradient(0, FLOOR_Y + 4, 0, FLOOR_Y + 40); // 벽 아래로 떨어지는 옅은 그늘
  fs.addColorStop(0, 'rgba(150,100,74,0.14)'); fs.addColorStop(1, 'rgba(150,100,74,0)');
  x.fillStyle = fs; x.fillRect(L, FLOOR_Y + 4, FW, 36);
  // 설비가 바닥에 닿는 자리의 그림자
  x.fillStyle = 'rgba(150,100,74,0.13)';
  for (const k of ['pantry', 'oven', 'shelf', 'counter']) { x.beginPath(); x.ellipse(ST[k].x, ST[k].y - 1, ST[k].w / 2 + 10, 13, 0, 0, 7); x.fill(); }
  drawRug(x);

  // 아치 창문
  const wx = 1030, wy = 330, ww = 200, wh = 235;
  x.globalCompositeOperation = 'destination-out'; // 하늘은 매 프레임 그리므로 구멍을 뚫어 둔다
  x.beginPath();
  x.moveTo(wx - ww / 2, wy); x.lineTo(wx - ww / 2, wy - wh + ww / 2);
  x.arc(wx, wy - wh + ww / 2, ww / 2, Math.PI, 0); x.lineTo(wx + ww / 2, wy); x.closePath();
  x.fill();
  x.globalCompositeOperation = 'source-over';
  x.lineWidth = 12; x.strokeStyle = '#c08a62';
  x.beginPath();
  x.moveTo(wx - ww / 2, wy); x.lineTo(wx - ww / 2, wy - wh + ww / 2);
  x.arc(wx, wy - wh + ww / 2, ww / 2, Math.PI, 0); x.lineTo(wx + ww / 2, wy);
  x.moveTo(wx, wy - wh); x.lineTo(wx, wy); x.moveTo(wx - ww / 2, wy - 105); x.lineTo(wx + ww / 2, wy - 105);
  x.stroke();
  box(x, wx - ww / 2 - 16, wy - 4, ww + 32, 18, 8, '#c99670', 4);

  drawWindowDecor(x, wx, wy, ww, wh);
  drawWallShelf(x, 118, 196);
  drawClockFace(x);
  // 꼬마전구 줄
  x.lineWidth = 2.5; x.strokeStyle = LINE;
  x.beginPath(); x.moveTo(905, 8); x.quadraticCurveTo(1095, 78, 1290, 8); x.stroke();
  BULBS.forEach(([bx, by, col]) => {
    x.fillStyle = LINE; x.fillRect(bx - 2.5, by - 9, 5, 5);
    x.fillStyle = col; x.lineWidth = 2.5; x.beginPath(); x.ellipse(bx, by, 5.5, 7, 0, 0, 7); x.fill(); x.stroke();
  });

  // 가랜드
  x.lineWidth = 3; x.strokeStyle = LINE;
  x.beginPath(); x.moveTo(330, 18); x.quadraticCurveTo(620, 80, 900, 18); x.stroke();
  const flags = ['#f9b3ad', '#ffe08a', '#bfe0b0', '#bcdcf5', '#f9b3ad', '#ffe08a', '#bfe0b0', '#bcdcf5', '#f9b3ad'];
  flags.forEach((col, i) => {
    const t = (i + 0.5) / flags.length, fx = 330 + 570 * t, fy = 18 + 62 * 2 * t * (1 - t);
    x.beginPath(); x.moveTo(fx - 17, fy); x.lineTo(fx + 17, fy); x.lineTo(fx, fy + 32); x.closePath();
    x.fillStyle = col; x.fill(); x.stroke();
  });

  // 덩굴 화분 (왼쪽 위)
  x.lineWidth = 4; x.strokeStyle = '#7fae6c';
  [[20, 215, 14], [48, 165, -12]].forEach(([vx, len, sway]) => {
    x.beginPath(); x.moveTo(vx, T); x.quadraticCurveTo(vx + sway, len / 2, vx, len); x.stroke();
    for (let ly = 74; ly < len; ly += 26) {
      x.fillStyle = '#a9d195';
      x.beginPath(); x.ellipse(vx + (ly % 52 ? 11 : -11) + sway * 0.4, ly, 12, 8, ly % 52 ? 0.5 : -0.5, 0, 7); x.fill(); x.stroke();
    }
  });

  // 문 (오른쪽)
  const d = ST.door;
  box(x, d.x - d.w / 2 - 10, d.y - d.h - 10, d.w + 20, d.h + 10, 18, '#c99670', 5);
  box(x, d.x - d.w / 2, d.y - d.h, d.w, d.h, 12, '#fbd7b5', 4);
  x.globalCompositeOperation = 'destination-out';
  circle(x, d.x, d.y - d.h + 70, 30, '#000');
  x.globalCompositeOperation = 'source-over';
  circle(x, d.x, d.y - d.h + 70, 30, null, 5);
  circle(x, d.x - d.w / 2 + 18, d.y - 105, 7, '#ffd45e', 4);
  box(x, d.x - 42, d.y - d.h + 122, 84, 34, 8, '#fffaf0', 3);
  text(x, 'OPEN', d.x, d.y - d.h + 140, 20, '#e0806c');
  x.fillStyle = '#f6b9a8'; x.strokeStyle = LINE; x.lineWidth = 4; // 발매트
  x.beginPath(); x.ellipse(d.x - 25, 500, 80, 26, 0, 0, 7); x.fill(); x.stroke();

  // 펜던트 조명 (밤에 render 에서 불빛을 켠다)
  LAMPS.forEach(([lx, ly]) => {
    x.lineWidth = 4; x.strokeStyle = LINE;
    x.beginPath(); x.moveTo(lx, T); x.lineTo(lx, ly - 30); x.stroke();
    x.beginPath(); x.moveTo(lx - 34, ly); x.quadraticCurveTo(lx - 30, ly - 36, lx, ly - 36); x.quadraticCurveTo(lx + 30, ly - 36, lx + 34, ly); x.closePath();
    x.fillStyle = '#fff4dc'; x.fill(); x.stroke();
    circle(x, lx, ly + 3, 9, '#ffe9a8', 4);
  });

  if (VIEW.ox > 70) drawSideDecor(x, L, R);

  // 종이 질감
  for (let i = 0; i < 5000; i++) {
    x.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(150,100,74,0.035)';
    x.fillRect(L + Math.random() * FW, T + Math.random() * VIEW.h, 2, 2);
  }

  return c;
}

// 테마: 배경에만 색을 입힌다 (창문 구멍은 그대로 투명)
let bgTheme = null;
function applyTheme(c) {
  const t = THEME_BY_ID[S.theme];
  if (!t?.tint) return c;
  const layer = document.createElement('canvas');
  layer.width = c.width; layer.height = c.height;
  const lx = layer.getContext('2d');
  lx.fillStyle = t.tint; lx.fillRect(0, 0, c.width, c.height);
  lx.globalCompositeOperation = 'destination-in';
  lx.drawImage(c, 0, 0);
  const x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'color'; x.globalAlpha = t.alpha;
  x.drawImage(layer, 0, 0);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  return c;
}

// ───────── 설비 ─────────
function withPulse(x, st, fn) {
  const p = world.pulse[st], s = p > 0 ? 1 + Math.sin((p / 0.25) * Math.PI) * 0.04 : 1;
  x.save();
  x.translate(ST[st].x, ST[st].y); x.scale(1 / s, s); x.translate(-ST[st].x, -ST[st].y);
  fn();
  x.restore();
}

function drawSack(x, sx, sy) {
  box(x, sx - 22, sy - 44, 44, 44, 12, '#fff4dc', 4);
  x.fillStyle = '#e8b25a';
  x.beginPath(); x.ellipse(sx, sy - 22, 6, 10, 0, 0, 7); x.fill();
  x.lineWidth = 4; x.strokeStyle = LINE;
  x.beginPath(); x.moveTo(sx - 12, sy - 44); x.lineTo(sx + 12, sy - 44); x.stroke();
}
function drawBottle(x, sx, sy) {
  box(x, sx - 12, sy - 40, 24, 40, 8, '#ffffff', 4);
  box(x, sx - 8, sy - 50, 16, 12, 4, '#bcdcf5', 4);
}

// 재료 창고: 칸마다 재료 한 종류. 칸을 탭해서 모으고, 쌓인 만큼 그림이 늘어난다.
function drawPantry(x) {
  const { x: cx, y: by, w, h } = ST.pantry, l = cx - w / 2, t = by - h;
  box(x, l, t, w, h, 16, '#e7b98f');
  box(x, l + 12, t + 14, w - 24, h - 30, 10, '#f8dcbb', 4);
  const cap = R.pantryCap(S.stations.pantry);
  const used = R.usedIngredients(S);
  INGREDIENTS.forEach((g, i) => {
    const ry = BIN_ROWS[i], n = Math.floor(S.ing[g.id]), need = world.need[g.id] > 0;
    box(x, l + 8, ry, w - 16, 10, 4, '#d79f73', 4);
    if (!used.includes(g.id)) return; // 아직 쓰는 빵이 없는 재료 칸은 비워 둔다
    const p = world.pulse[g.id], sc = p > 0 ? 1 + Math.sin((p / 0.25) * Math.PI) * 0.18 : 1;
    const show = n <= 0 ? 0 : Math.max(1, Math.ceil((n / cap) * 3)), im = img['ing_' + g.id];
    for (let k = 0; k < 3; k++) {
      const ix = l + 40 + k * 34, sz = 42 * (k < show ? sc : 1);
      x.globalAlpha = k < show ? 1 : 0.18;
      x.drawImage(im, ix - sz / 2, ry - sz + 2, sz, sz);
    }
    x.globalAlpha = 1;
    const blink = need && Math.sin(world.time * 10) > 0;
    box(x, l + w - 62, ry - 34, 50, 26, 10, blink ? '#ffb3a8' : n >= cap ? '#e4f4d4' : '#fffaf0', 3);
    text(x, `${n}`, l + w - 37, ry - 20, 18, need ? '#c0503c' : '#7a4e36');
    if (need) alertDot(x, l + w - 14, ry - 40);
  });
  box(x, cx - 42, t - 16, 84, 32, 10, '#fffaf0', 4);
  text(x, '재료', cx, t + 1, 20);
}

function drawOven(x) {
  const { x: cx, y: by, w, h } = ST.oven, l = cx - w / 2, t = by - h;
  const baking = S.ovenSlots.some((s) => s && s.remain > 0);
  box(x, cx + 38, t - 46, 30, 60, 6, '#d9c7bc'); // 굴뚝
  box(x, l, t, w, h, 22, '#fbe3dc');
  box(x, l + 14, t + 12, w - 28, 36, 10, '#f7c5bd', 4);
  [0, 1, 2].forEach((i) => circle(x, l + 48 + i * 47, t + 30, 9, '#fffaf0', 4));
  box(x, l + 22, t + 62, w - 44, 110, 16, baking ? '#7a4a36' : '#8f6b5c');
  if (baking) {
    const glow = 0.55 + Math.sin(world.time * 6) * 0.15;
    x.save(); rr(x, l + 26, t + 66, w - 52, 102, 12); x.clip();
    const g = x.createRadialGradient(cx, t + 160, 5, cx, t + 150, 90);
    g.addColorStop(0, `rgba(255,190,90,${glow})`); g.addColorStop(1, 'rgba(255,150,60,0)');
    x.fillStyle = g; x.fillRect(l, t + 60, w, 120);
    x.restore();
    const first = S.ovenSlots.find((s) => s && s.remain > 0);
    const prog = 1 - first.remain / first.total; // 구워질수록 부풀고 색이 진해진다
    const im = img[first.breadId], bw = 52 + 30 * prog, bh = bw * im.height / im.width;
    x.globalAlpha = 0.45 + 0.55 * prog; x.drawImage(im, cx - bw / 2, t + 160 - bh, bw, bh); x.globalAlpha = 1;
    box(x, l + 30, t + 150, w - 60, 14, 7, 'rgba(255,250,240,0.85)', 3);
    box(x, l + 30, t + 150, Math.max(14, (w - 60) * prog), 14, 7, '#ffb04c', 0);
  }
  box(x, l + 50, t + 180, w - 100, 12, 6, '#d9a48e', 4); // 손잡이
  box(x, l + 14, by - 12, 30, 14, 5, '#d9a48e', 4); box(x, l + w - 44, by - 12, 30, 14, 5, '#d9a48e', 4);
  // 김
  if (baking) {
    x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 5;
    for (let i = 0; i < 2; i++) {
      const ph = (world.time * 0.7 + i * 0.5) % 1, sx = cx + 53 + Math.sin(ph * 6 + i) * 8, sy = t - 50 - ph * 40;
      x.globalAlpha = 1 - ph; x.beginPath(); x.arc(sx, sy, 7 + ph * 6, 0, 7); x.stroke();
    }
    x.globalAlpha = 1;
  }
}

// 눈에 띄어야 하는 "지금 톡!" 표시는 모두 같은 노란색 + 같은 박자로 통통 튄다 (다 구운 빵 · 계산할 손님 · 구워야 할 빵)
const bounce = (phase = 0) => Math.abs(Math.sin(world.time * 5 + phase));

// 오븐 위 말풍선: 칸마다 하나. 빈 칸은 점선, 굽는 중이면 남은 시간, 다 되면 통통 튀며 "꺼내 주세요"
// (갓 구웠을 때 꺼내면 덤 +1: 바깥 고리가 줄어드는 동안). 그 아래에는 예약해 둔 빵이 차례로 놓인다.
function drawOvenSlots(x) {
  const n = S.ovenSlots.length;
  S.ovenSlots.forEach((s, i) => {
    const p = ovenSlotPos(i, n);
    if (!s) { // 빈 칸
      x.globalAlpha = 0.55; x.setLineDash([7, 8]); circle(x, p.x, p.y, 25, 'rgba(255,250,240,0.6)', 3); x.setLineDash([]); x.globalAlpha = 1;
      return;
    }
    const done = s.remain <= 0, fresh = done ? Math.max(0, 1 - (s.doneT || 0) / R.FRESH_SEC) : 0;
    const py = p.y - (done ? 6 + bounce(i) * 12 : 0), r = done ? 33 : 28;
    if (done) circle(x, p.x, py, r + 7, '#ffd45e');
    circle(x, p.x, py, r, '#fffaf0', 4);
    const im = img[s.breadId], bw = done ? 50 : 38, bh = bw * im.height / im.width;
    x.globalAlpha = done ? 1 : 0.45;
    x.drawImage(im, p.x - bw / 2, py - bh / 2, bw, bh);
    x.globalAlpha = 1;
    if (!done) {
      x.lineWidth = 6; x.strokeStyle = '#f6a04c';
      x.beginPath(); x.arc(p.x, py, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - s.remain / s.total)); x.stroke();
      text(x, `${Math.ceil(s.remain)}`, p.x, py + 1, 24, '#8a5a3c', 'center', 5);
    } else {
      if (fresh > 0) { // 덤을 받을 수 있는 시간
        x.lineWidth = 6; x.strokeStyle = '#ff8f7e';
        x.beginPath(); x.arc(p.x, py, r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fresh); x.stroke();
        box(x, p.x - 24, py - r - 24, 48, 22, 9, '#ff8f7e', 3);
        text(x, '덤 +1', p.x, py - r - 12, 15, '#fff');
      }
      text(x, `×${s.count}`, p.x + 26, py + 24, 19, '#7a4e36', 'center', 5);
    }
  });
  // 예약 줄
  const q = S.bakeQueue;
  if (q.length) {
    const y = ovenSlotPos(0, n).y + 52, x0 = ST.oven.x + 2 - (q.length - 1) * 19 + 16;
    box(x, x0 - 58, y - 17, q.length * 38 + 46, 34, 14, '#fff4dc', 3);
    text(x, '예약', x0 - 36, y + 1, 15, '#b0703c');
    q.forEach((o, i) => {
      const im = img[o.breadId], bw = 30, bh = bw * im.height / im.width;
      x.drawImage(im, x0 + i * 38 - bw / 2, y - bh / 2, bw, bh);
    });
  }
}

function drawShelf(x) {
  const { x: cx, y: by, w, h } = ST.shelf, l = cx - w / 2, t = by - h;
  if (!drawProp(x, 'shelf', cx, by)) {
  box(x, l, t + 20, w, h - 20, 14, '#e7b98f');
  box(x, l + 12, t + 34, w - 24, h - 48, 10, '#fbe6cc', 4);
  // 차양
  const sw = (w + 20) / 8;
  for (let i = 0; i < 8; i++) {
    x.beginPath();
    x.moveTo(l - 10 + i * sw, t); x.lineTo(l - 10 + (i + 1) * sw, t); x.lineTo(l - 10 + (i + 1) * sw, t + 30);
    x.arc(l - 10 + (i + 0.5) * sw, t + 30, sw / 2, 0, Math.PI); x.closePath();
    x.fillStyle = i % 2 ? '#fffaf0' : '#f9b3ad'; x.fill(); x.lineWidth = 4; x.strokeStyle = LINE; x.stroke();
  }
  [322, 448].forEach((sy) => box(x, l + 6, sy, w - 12, 12, 5, '#d79f73', 4));
  }
  const nextLocked = BREADS.find((b) => !S.breads[b.id].unlocked);
  BREADS.forEach((b, i) => {
    const p = slotPos(i), st = S.breads[b.id];
    if (!st.unlocked) { // 잠긴 빵은 흐린 그림자만. 가격표는 다음에 배울 빵 하나에만 단다.
      const im = img[b.id + '_sil'], bw = 70, bh = bw * im.height / im.width;
      x.globalAlpha = 0.3; x.drawImage(im, p.x - bw / 2, p.y - bh, bw, bh); x.globalAlpha = 1;
      if (b !== nextLocked) return;
      const can = S.gold >= b.unlock, bob = can ? Math.abs(Math.sin(world.time * 4)) * 5 : 0;
      box(x, p.x - 48, p.y - 38 - bob, 96, 30, 12, can ? '#ffe08a' : '#fffaf0', 4);
      x.drawImage(img.coin, p.x - 44, p.y - 35 - bob, 24, 24);
      text(x, fmt(b.unlock), p.x + 10, p.y - 22 - bob, 18);
      return;
    }
    // 재고 수만큼 겹쳐서 보여준다 (최대 4개)
    const im = img[b.id], show = Math.min(4, st.stock), bw = 70, bh = bw * im.height / im.width;
    for (let k = 0; k < show; k++) {
      const ox = (k - (show - 1) / 2) * 22, oy = k % 2 ? -4 : 0;
      x.drawImage(im, p.x + ox - bw / 2, p.y - bh + 4 + oy, bw, bh);
    }
    if (!show) {
      x.globalAlpha = 0.35; x.drawImage(img[b.id + '_sil'], p.x - bw / 2, p.y - bh + 4, bw, bh); x.globalAlpha = 1;
    }
    // 재고 숫자는 항상 같은 자리에. 굽는 중(예약 포함)이면 그 옆에 +N
    const pend = pendingOf(b.id);
    if (st.stock > 0) {
      box(x, p.x + 22, p.y - 22, 40, 24, 10, '#fffaf0', 3);
      text(x, `${st.stock}`, p.x + 42, p.y - 9, 19, st.stock <= 1 ? '#c0503c' : '#7a4e36');
    }
    if (S.stats.shelved > 0 && !world.photo) {
      if (needsBake(b.id)) { // 손님이 기다리는데 굽고 있지 않다 → 지금 톡!
        const by = p.y - 78 - bounce() * 8, wait = demandOf(b.id) - st.stock - pend;
        box(x, p.x - 43, by - 16, 86, 32, 12, '#ffd45e', 4);
        text(x, `굽기 ${wait}개`, p.x, by + 1, 18, '#7a4e36');
      } else if (!st.stock) {
        box(x, p.x - 38, p.y - 46, 76, 28, 10, pend ? '#fff0d0' : '#ffd9d2', 3);
        text(x, pend ? `굽는 중 ${pend}` : '품절', p.x, p.y - 31, 17, pend ? '#b0703c' : '#c0503c');
      } else if (pend) text(x, `+${pend}`, p.x + 42, p.y - 36, 16, '#d08a2c', 'center', 4);
    }
  });
}

function drawCounter(x) {
  const { x: cx, y: by, w, h } = ST.counter, l = cx - w / 2, t = by - h;
  box(x, l, t + 14, w, h - 14, 14, '#eec29a');
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(l + (w / 4) * i, t + 30); x.lineTo(l + (w / 4) * i, by - 8); x.lineWidth = 3; x.strokeStyle = '#d9a077'; x.stroke(); }
  box(x, l - 10, t, w + 20, 26, 12, '#fff4e2');
  // 금전등록기
  box(x, l - 2, t - 46, 62, 48, 10, '#f9b3ad', 4);
  box(x, l + 6, t - 38, 46, 18, 5, '#fffaf0', 3);
  [0, 1, 2].forEach((i) => circle(x, l + 14 + i * 15, t - 10, 4.5, '#fffaf0', 3));
  // 쿠키 병과 작은 꽃병
  box(x, l + w - 50, t - 40, 36, 42, 9, 'rgba(255,255,255,0.75)', 3.5);
  [[-40, -12], [-26, -10], [-33, -22]].forEach(([dx, dy]) => circle(x, l + w + dx, t + dy, 7, '#e9b877', 2.5));
  box(x, l + w - 54, t - 48, 44, 11, 5, '#f9b3ad', 3.5);
  x.strokeStyle = '#7fae6c'; x.lineWidth = 3; x.beginPath(); x.moveTo(l + w - 76, t - 14); x.lineTo(l + w - 76, t - 36); x.stroke();
  circle(x, l + w - 76, t - 40, 7, '#ffe08a', 3);
  box(x, l + w - 84, t - 18, 16, 20, 5, '#bcdcf5', 3.5);
}

function drawBoard(x) {
  const { x: cx, y: cy, w, h } = ST.board;
  const p = world.pulse.board, s = p > 0 ? 1 + Math.sin((p / 0.25) * Math.PI) * 0.05 : 1;
  x.save(); x.translate(cx, cy); x.scale(s, s); x.translate(-cx, -cy);
  box(x, cx - w / 2, cy - h / 2, w, h, 12, '#d9a877');
  box(x, cx - w / 2 + 10, cy - h / 2 + 10, w - 20, h - 20, 6, '#f3d6ad', 3);
  text(x, '직원 모집', cx, cy - 26, 21);
  STAFF.forEach((sdef, i) => {
    const px = cx - 44 + i * 44, py = cy + 16, im = img[sdef.sprite];
    box(x, px - 18, py - 20, 36, 42, 5, '#fffaf0', 3);
    x.globalAlpha = S.staff[sdef.id] ? 1 : 0.45;
    x.drawImage(im, px - 15, py - 15, 30, 30 * im.height / im.width);
    x.globalAlpha = 1;
    circle(x, px, py - 20, 4, S.staff[sdef.id] ? '#a9d195' : '#f79aa8', 2);
  });
  x.restore();
  if (STAFF.some((sdef) => !S.staff[sdef.id] && S.gold >= sdef.cost)) alertDot(x, cx + w / 2 - 4, cy - h / 2 + 4);
}

function alertDot(x, px, py) {
  circle(x, px, py, 14, '#ff8f7e', 4); // 움직이지 않는다: 통통 튀는 것은 '지금 톡!' 표시뿐
  text(x, '!', px, py + 1, 20, '#fff');
}

function drawBadges(x) {
  for (const st of Object.keys(BADGE)) {
    const lv = S.stations[st];
    if (lv >= R.stationCap(S) || S.gold < R.upgradeCost(S, st)) continue; // 살 수 있을 때만 떠오른다
    const p = BADGE[st], can = true;
    const b = 0;
    circle(x, p.x, p.y - b, 20, can ? '#ffd45e' : '#f3e4d3', 4);
    x.fillStyle = can ? '#fff' : '#cbb09a'; x.strokeStyle = LINE; x.lineWidth = 3;
    x.beginPath();
    x.moveTo(p.x, p.y - b - 12); x.lineTo(p.x + 11, p.y - b); x.lineTo(p.x + 5, p.y - b); x.lineTo(p.x + 5, p.y - b + 10);
    x.lineTo(p.x - 5, p.y - b + 10); x.lineTo(p.x - 5, p.y - b); x.lineTo(p.x - 11, p.y - b); x.closePath();
    x.fill(); x.stroke();
  }
}

// ───────── 캐릭터 ─────────
function drawActor(x, im, a, hgt) {
  const wd = hgt * im.width / im.height;
  const ph = a.walkT * 9;
  const bob = a.moving ? Math.abs(Math.sin(ph)) * 7 : 0;
  const tilt = a.moving ? Math.sin(ph) * 0.07 : 0;
  const breathe = a.moving ? 0 : Math.sin(a.walkT * 6) * 0.02;
  const hop = a.hop > 0 ? Math.sin((a.hop / 0.3) * Math.PI) * 24 : 0;
  x.fillStyle = 'rgba(150,100,74,0.16)';
  x.beginPath(); x.ellipse(a.x, a.y - 3, wd * 0.36, 9, 0, 0, 7); x.fill();
  x.save();
  x.translate(a.x, a.y - bob - hop); x.rotate(tilt); x.scale(a.dir * (1 - breathe), 1 + breathe);
  if (im.puppet) drawPuppet(x, im, -wd / 2, -hgt, wd, hgt, { t: world.time + (a.seed ??= Math.random() * 9), seed: a.seed, tail: a.moving ? 1.6 : 1, closed: a.state === 'nap' ? 1 : 0, breathe: 0 });
  else x.drawImage(im, -wd / 2, -hgt, wd, hgt);
  x.restore();
  return a.y - hgt - bob - hop; // 머리 꼭대기 y
}

function bubble(x, px, py, w, h, fill = '#fffaf0', tail = 0) { // tail: 꼬리를 더 늘이는 길이
  box(x, px - w / 2, py - h, w, h, 14, fill, 4);
  x.beginPath(); x.moveTo(px - 8, py - 2); x.lineTo(px, py + 10 + tail); x.lineTo(px + 8, py - 2);
  x.fillStyle = fill; x.fill(); x.lineWidth = 4; x.strokeStyle = LINE; x.stroke();
  x.fillStyle = fill; x.fillRect(px - 7, py - 6, 14, 5);
}

function speech(x, a, top) {
  if (!a.bubble) return;
  x.font = FONT(18);
  const w = x.measureText(a.bubble).width + 28;
  const px = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, a.x));
  bubble(x, px, top - 8, w, 36);
  text(x, a.bubble, px, top - 25, 18);
}

function drawCustomer(x, c) {
  const top = drawActor(x, img[c.kind], c, CUST_H);
  const bim = img[c.want];
  if (c.has) { // 산 빵을 들고 있다
    const bw = 40, bh = bw * bim.height / bim.width;
    x.drawImage(bim, c.x - bw / 2, top + 68, bw, bh);
    if (c.has > 1) text(x, `×${c.has}`, c.x + 30, top + 92, 17, '#7a4e36', 'center', 4);
  }
  return top;
}

// 손님 머리 위 말풍선(주문 · 계산 · 계산 진행 막대). 손님을 모두 그린 뒤에 따로 그려서
// 다른 손님 몸에 가려지지 않게 하고, 옆 손님 말풍선과 겹치면 위로 올린 뒤 꼬리를 길게 늘여 주인을 가리킨다.
function customerBubble(c) {
  if (c.state === 'toShelf' || (c.state === 'browse' && !c.has)) return { kind: 'order', w: c.qty > 1 ? 80 : 58, h: 48 };
  if (c.ready && !S.staff.calico) return { kind: 'pay', w: 58, h: 48 };
  if (c.ready && S.staff.calico) return { kind: 'pay', w: 58, h: 48, auto: true };
  if (c.mood === 'sad') return { kind: 'sad' };
  return null;
}

function drawCustomerBubbles(x, list) {
  const placed = [];
  // 앞에 선(아래쪽) 손님부터 자리를 잡고, 뒤에 선 손님의 말풍선이 그 위로 올라간다
  const bubbles = list.map(([c, top]) => ({ c, top, b: customerBubble(c) })).filter((o) => o.b)
    .sort((p, q) => q.c.y - p.c.y || p.c.id - q.c.id);
  for (const o of bubbles) {
    const { c, b } = o;
    if (!b.w) { o.lift = 0; continue; }
    let lift = 0;
    for (let n = 0; n < 4; n++) {
      const y1 = o.top - 6 - lift, y0 = y1 - b.h;
      const hit = placed.find((q) => Math.abs(q.x - c.x) < (q.w + b.w) / 2 + 6 && y0 < q.y1 + 6 && q.y0 < y1 + 14);
      if (!hit) break;
      lift = o.top - 6 - hit.y0 + 14; // 겹친 말풍선 바로 위로 (꼬리가 보일 틈을 둔다)
    }
    c.bubLift = c.bubLift == null ? lift : c.bubLift + (lift - c.bubLift) * 0.2; // 부드럽게 오르내린다
    o.lift = c.bubLift;
    placed.push({ x: c.x, w: b.w, y1: o.top - 6 - lift, y0: o.top - 6 - lift - b.h });
  }
  // 뒤쪽(위쪽) 말풍선부터 그려 긴 꼬리가 앞 말풍선을 가리지 않게 한다
  bubbles.sort((p, q) => q.lift - p.lift || p.c.y - q.c.y).forEach(({ c, top, b, lift }) => {
    const bim = img[c.want];
    if (b.kind === 'order') {
      // 품절로 기다리는 중이면 말풍선 아래 막대로 남은 인내심을 보여 준다 (줄어들수록 붉게)
      const waiting = c.state === 'browse' && c.patience0, k = waiting ? Math.max(0, c.patience / c.patience0) : 1;
      const by = top - 6 - lift;
      bubble(x, c.x, by, b.w, b.h, c.big ? '#ffe9a8' : k < 0.35 ? '#ffe1da' : '#fffaf0', lift);
      const bw = 38, bh = bw * bim.height / bim.width, cy = by - (waiting ? 28 : 24);
      x.drawImage(bim, c.x - (c.qty > 1 ? 35 : 19), cy - bh / 2, bw, bh);
      if (c.qty > 1) text(x, `×${c.qty}`, c.x + 21, cy + 1, 19, c.big ? '#c0702c' : '#7a4e36');
      if (waiting) {
        box(x, c.x - b.w / 2 + 8, by - 13, b.w - 16, 7, 3.5, '#f1e2d2', 0);
        box(x, c.x - b.w / 2 + 8, by - 13, Math.max(7, (b.w - 16) * k), 7, 3.5, k < 0.35 ? '#f0766a' : k < 0.65 ? '#ffb04c' : '#a9d195', 0);
      }
      heart(x, c.x - b.w / 2 + 3, by - b.h + 4, 7, c.greeted ? '#ff8fa0' : '#f1dccb'); // 인사를 받았는지
      if (c.big) { box(x, c.x - 34, by - b.h - 13, 68, 22, 9, '#ff8f7e', 3); text(x, '큰 주문', c.x, by - b.h - 1, 15, '#fff'); }
    } else if (b.kind === 'pay') {
      const by = top - 6 - lift - bounce() * 6;
      bubble(x, c.x, by, b.w, b.h, '#ffd45e', lift);
      x.drawImage(img.coin, c.x - 17, by - 42, 34, 34);
      if (b.auto) { // 삼색이가 계산하는 중: 다 차기 전에 직접 톡 하면 콤보
        box(x, c.x - 22, by - 10, 44, 6, 3, '#fffaf0', 0);
        box(x, c.x - 22, by - 10, 44 * Math.min(1, c.payT / R.cashierTime(S)), 6, 3, '#e09a1f', 0);
      }
    } else {
      text(x, '…', c.x, top - 6, 30, '#8fa9c9', 'center', 4);
    }
  });
}

// 연속 계산 콤보: 계산대 위에 단계와 남은 시간
function drawCombo(x) {
  const k = world.combo;
  if (k.n < 2 || k.t <= 0) return;
  const n = Math.min(k.n, R.COMBO_MAX), cx = ST.counter.x + 20, cy = ST.counter.y - ST.counter.h - 78;
  box(x, cx - 70, cy - 20, 140, 46, 16, '#fff4dc', 4);
  text(x, `콤보 ×${n}`, cx - 18, cy - 1, 22, '#e0806c');
  text(x, `+${Math.round(R.comboBonus(n) * 100)}%`, cx + 42, cy - 1, 16, '#c98a3c');
  box(x, cx - 58, cy + 13, 116, 6, 3, '#f1e2d2', 0);
  box(x, cx - 58, cy + 13, Math.max(6, 116 * k.t / R.COMBO_SEC), 6, 3, '#ff9d8a', 0);
}

function drawStaff(x, a) {
  const top = drawActor(x, img[a.id + '_pup'], a, 150);
  if (a.carry) {
    a.carry.forEach((d, i) => {
      const im = img[d.breadId], bw = 46, bh = bw * im.height / im.width;
      x.drawImage(im, a.x - bw / 2, top - 6 - i * 26 - bh / 2, bw, bh);
    });
  }
  return top;
}

// ───────── fx ─────────
function drawFx(x) {
  for (const f of world.fx) {
    if (f.t < 0) continue;
    const k = f.t / f.life;
    if (f.type === 'text') {
      x.globalAlpha = 1 - k * k;
      text(x, f.text, f.x, f.y - k * 46, f.size || 26, f.color, 'center', 6);
    } else if (f.type === 'heart') {
      x.globalAlpha = 1 - k;
      heart(x, f.x + f.vx * f.t, f.y + f.vy * f.t, 11 + k * 5);
    } else if (f.type === 'spark') {
      x.globalAlpha = 1 - k;
      circle(x, f.x + f.vx * f.t, f.y + f.vy * f.t + 120 * f.t * f.t, 6 * (1 - k) + 2, '#ffd45e');
    } else if (f.type === 'fly') {
      const e = k * k * (3 - 2 * k), im = img[f.img];
      const px = f.x0 + (f.x1 - f.x0) * e, py = f.y0 + (f.y1 - f.y0) * e - Math.sin(k * Math.PI) * 70;
      const bw = f.size, bh = bw * im.height / im.width;
      x.drawImage(im, px - bw / 2, py - bh / 2, bw, bh);
    }
    x.globalAlpha = 1;
  }
}

function heart(x, px, py, r, fill = '#ff8fa0') {
  x.fillStyle = fill;
  x.beginPath();
  x.moveTo(px, py + r * 0.9);
  x.bezierCurveTo(px - r * 1.6, py - r * 0.3, px - r * 0.6, py - r * 1.3, px, py - r * 0.4);
  x.bezierCurveTo(px + r * 0.6, py - r * 1.3, px + r * 1.6, py - r * 0.3, px, py + r * 0.9);
  x.fill();
}

function drawHint(x) {
  const h = world.hint;
  if (!h || world.hintHidden) return;
  const b = Math.abs(Math.sin(world.time * 4)) * 10;
  x.font = FONT(22);
  const w = x.measureText(h.text).width + 36;
  const px = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, h.x)), py = Math.max(64, h.y) + b;
  bubble(x, px, py, w, 44, '#ffe9a8');
  text(x, h.text, px, py - 22, 22);
}

export const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : Math.floor(n).toLocaleString('ko-KR'));

// ───────── 하늘 (창밖) ─────────
function drawSky(x, dn) {
  const l = WIN.x - WIN.w / 2 - 4, t = WIN.y - WIN.h - 4;
  x.save();
  x.beginPath(); x.rect(l, t, WIN.w + 8, WIN.h + 8); x.rect(ST.door.x - 34, ST.door.y - ST.door.h + 36, 68, 68); x.clip();
  const g = x.createLinearGradient(0, t, 0, WIN.y);
  g.addColorStop(0, dn.skyTop); g.addColorStop(1, dn.skyBot);
  x.fillStyle = g; x.fillRect(l, t, 400, WIN.h + 60);
  // 별
  if (dn.dark > 0.3) {
    x.fillStyle = '#fff8d8';
    for (let i = 0; i < 14; i++) {
      x.globalAlpha = (dn.dark - 0.3) * (0.6 + 0.4 * Math.sin(world.time * 2 + i * 1.7));
      x.beginPath(); x.arc(l + ((i * 53) % 200) + 6, t + ((i * 37) % 130) + 8, i % 3 ? 2 : 3, 0, 7); x.fill();
    }
    x.globalAlpha = 1;
  }
  // 해와 달: 하늘을 가로지른다
  const arc = (h0, h1) => { const k = (((dn.hour - h0) + 24) % 24) / (h1 - h0); return k > 1 ? null : { x: l + 20 + k * (WIN.w - 30), y: WIN.y - 40 - Math.sin(k * Math.PI) * 170 }; };
  const sun = arc(6, 12.5 + 6), moon = arc(18.5, 12 + 18.5);
  if (sun) { circle(x, sun.x, sun.y, 30, 'rgba(255,236,170,0.45)'); circle(x, sun.x, sun.y, 20, '#ffe08a'); }
  if (moon) { circle(x, moon.x, moon.y, 17, '#fff6cf'); circle(x, moon.x + 8, moon.y - 5, 14, dn.skyTop); }
  // 구름 (천천히 흘러감)
  x.fillStyle = mix('#ffffff', '#8f9bd0', dn.dark * 0.7);
  for (let i = 0; i < 2; i++) {
    const cx = l - 40 + ((world.time * (6 + i * 3) + i * 150) % 300), cy = t + 60 + i * 70;
    x.beginPath(); x.arc(cx, cy, 18, 0, 7); x.arc(cx + 22, cy - 8, 24, 0, 7); x.arc(cx + 46, cy, 17, 0, 7); x.fill();
  }
  // 언덕
  circle(x, WIN.x - 60, WIN.y + 30, 80, mix('#b9dba0', '#3d5a6b', dn.dark * 0.8));
  circle(x, WIN.x + 50, WIN.y + 45, 90, mix('#a5cf8f', '#34506a', dn.dark * 0.8));
  // 언덕 위 작은 집과 나무
  const hx = WIN.x + 22, hy = WIN.y - 52;
  x.fillStyle = mix('#c79a78', '#3a3f63', dn.dark * 0.8); x.fillRect(hx + 30, hy - 26, 5, 26);
  circle(x, hx + 32, hy - 34, 15, mix('#8fc47c', '#2f4a5e', dn.dark * 0.8));
  x.fillStyle = mix('#fff4e2', '#59608f', dn.dark * 0.8); x.fillRect(hx - 16, hy - 20, 30, 24);
  x.fillStyle = mix('#f08a7c', '#6b4d7a', dn.dark * 0.8);
  x.beginPath(); x.moveTo(hx - 22, hy - 18); x.lineTo(hx - 1, hy - 38); x.lineTo(hx + 20, hy - 18); x.closePath(); x.fill();
  x.fillStyle = dn.dark > 0.4 ? '#ffe08a' : '#bcdcf5'; x.fillRect(hx - 8, hy - 13, 9, 9);
  if (dn.dark < 0.4) { // 낮에는 새가 지나간다
    x.strokeStyle = 'rgba(122,78,54,0.6)'; x.lineWidth = 2.5;
    for (let i = 0; i < 2; i++) {
      const bx2 = l + ((world.time * 14 + i * 120) % 330) - 40, by2 = t + 46 + i * 22 + Math.sin(world.time * 1.3 + i) * 5, f = Math.sin(world.time * 9 + i) * 3;
      x.beginPath(); x.moveTo(bx2 - 7, by2 - f); x.quadraticCurveTo(bx2 - 3, by2 - 5, bx2, by2); x.quadraticCurveTo(bx2 + 3, by2 - 5, bx2 + 7, by2 - f); x.stroke();
    }
  }
  x.restore();
}

// 벽시계 바늘: 게임 속 시각
function drawClockHands(x, dn) {
  const { x: cx, y: cy, r } = CLOCK, hand = (a, len, lw) => { x.lineWidth = lw; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len); x.stroke(); };
  x.strokeStyle = LINE;
  hand((dn.hour % 12) / 12 * Math.PI * 2, r - 17, 4);
  hand((dn.hour % 1) * Math.PI * 2, r - 11, 3);
  circle(x, cx, cy, 3, '#f08a7c');
}

// 창으로 들어온 햇살이 바닥에 떨어진 자리(창살 무늬) — 낮에는 따뜻하게, 밤에는 옅은 달빛
function drawSunPatch(x, dn) {
  const day = 1 - dn.dark, a = 0.42 * day + 0.07 * dn.dark;
  x.fillStyle = dn.dark > 0.5 ? `rgba(190,205,255,${a})` : mix('#fffbe0', '#ffd9a0', dn.warm).replace('rgb', 'rgba').replace(')', `,${a})`);
  const P = (u, v) => [742 + u * 190 - v * 96, 532 + v * 150]; // u: 가로 0~1, v: 세로 0~1 (비스듬히 눕힌 창 모양)
  for (const [u0, u1] of [[0, 0.47], [0.53, 1]]) for (const [v0, v1] of [[0, 0.42], [0.48, 1]]) {
    x.beginPath();
    [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach(([u, v], i) => { const [px, py] = P(u, v); i ? x.lineTo(px, py) : x.moveTo(px, py); });
    x.closePath(); x.fill();
  }
}

// 햇살 속에 떠다니는 먼지
function drawMotes(x, dn) {
  const day = 1 - dn.dark;
  if (day < 0.1) return;
  x.fillStyle = '#fffdf0';
  for (let i = 0; i < 14; i++) {
    const k = (world.time * (0.018 + (i % 4) * 0.006) + i * 0.173) % 1;
    const px = 1010 - k * 300 + Math.sin(world.time * 0.6 + i * 2.1) * 14 + ((i * 53) % 90), py = 300 + k * 330 + ((i * 37) % 40);
    x.globalAlpha = day * 0.55 * Math.sin(k * Math.PI) * (0.6 + 0.4 * Math.sin(world.time * 2 + i));
    x.beginPath(); x.arc(px, py, 1.6 + (i % 3) * 0.7, 0, 7); x.fill();
  }
  x.globalAlpha = 1;
}

// ───────── 낮밤 조명 ─────────
function drawLighting(x, dn) {
  if (dn.dark < 0.02 && dn.warm < 0.02) return;
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = dn.tint; x.fillRect(-VIEW.ox, -VIEW.oy, VIEW.w, VIEW.h);
  if (dn.dark > 0.05) { // 밤: 조명과 오븐이 따뜻하게 빛난다
    x.globalCompositeOperation = 'screen';
    const glow = (gx, gy, r, a) => {
      const g = x.createRadialGradient(gx, gy, 4, gx, gy, r);
      g.addColorStop(0, `rgba(255,214,150,${a * dn.dark})`); g.addColorStop(1, 'rgba(255,190,120,0)');
      x.fillStyle = g; x.fillRect(gx - r, gy - r, r * 2, r * 2);
    };
    LAMPS.forEach(([lx, ly]) => { glow(lx, ly + 10, 330, 0.5); glow(lx, ly + 4, 46, 0.9); });
    BULBS.forEach(([bx, by], i) => glow(bx, by, 26, 0.55 + 0.3 * Math.sin(world.time * 2.2 + i * 1.9))); // 꼬마전구 반짝
    glow(ST.counter.x, ST.counter.y - 120, 200, 0.3);
    if (S.ovenSlots.some((s) => s && s.remain > 0)) glow(ST.oven.x, ST.oven.y - 100, 190, 0.45);
  }
  x.globalCompositeOperation = 'source-over';
}

// ───────── 캣타워 ─────────
function drawTower(x) {
  const { x: cx, y: by, w, h } = ST.tower;
  if (!towerSpot()) return; // 처음에는 자리를 비워 둔다
  if (!S.tower) { // 아직 없음: 점선 자리 + 가격표
    x.setLineDash([10, 10]); box(x, cx - w / 2 + 10, by - 150, w - 20, 140, 20, 'rgba(255,250,240,0.55)', 4); x.setLineDash([]);
    text(x, '캣타워', cx, by - 100, 22, '#b08a70');
    const can = S.gold >= R.TOWER_COST;
    box(x, cx - 48, by - 70, 96, 30, 12, can ? '#ffe08a' : '#fffaf0', 4);
    x.drawImage(img.coin, cx - 44, by - 67, 24, 24);
    text(x, fmt(R.TOWER_COST), cx + 10, by - 54, 18);
    return;
  }
  x.fillStyle = 'rgba(150,100,74,0.16)';
  x.beginPath(); x.ellipse(cx, by - 8, 78, 14, 0, 0, 7); x.fill();
  if (!drawProp(x, 'cattower', cx, by)) { // 3D 를 못 쓰는 환경의 2D 폴백
    box(x, cx - 70, by - 18, 140, 18, 9, '#f9b3ad');
    box(x, cx - 34, by - 190, 20, 174, 8, '#e2b98c');
    box(x, cx + 22, by - 100, 20, 84, 8, '#e2b98c');
    box(x, cx - 10, by - 110, 84, 16, 8, '#fff1dc');
    box(x, cx - 78, by - 204, 110, 18, 9, '#f9b3ad');
  }
}

function drawMyCat(x, cat) {
  const nap = cat.state === 'nap';
  const top = drawActor(x, img.mycat, cat, nap ? 128 : 190);
  if (nap) {
    for (let i = 0; i < 3; i++) {
      const k = (world.time * 0.5 + i / 3) % 1;
      x.globalAlpha = 1 - k;
      text(x, 'z', cat.x + 44 + k * 26, top + 20 - k * 50, 16 + k * 14, '#8fa9c9', 'center', 4);
    }
    x.globalAlpha = 1;
  }
  return top;
}

// 고양이 이름표: 호감도 레벨 + 손님에게 받은 하트(쓰다듬기에 쓴다)
// 머리 위에 붙인다: 발밑은 화면 아래 '할 일' 표시에 가려지고, 머리 위가 고양이 것임을 알아보기도 쉽다.
function drawCatLabel(x, cat, top) {
  const n = S.cat.petEnergy, full = n >= R.PET_ENERGY_MAX;
  const label = `${S.cat.name} Lv.${S.cat.level}`;
  x.font = FONT(18);
  const half = Math.max(x.measureText(label).width / 2 + 5, 56); // 이름 · 하트 막대 중 넓은 쪽의 절반
  // 좌우는 화면(노치 안쪽) 안으로 민다. 세로는 머리 위라 '할 일' 바 · 세이프 에어리어와 겹치지 않는다
  const cx = Math.max(-VIEW.ox + VIEW.sl + half + 6, Math.min(W + VIEW.ox - VIEW.sr - half - 6, cat.x));
  const y0 = top - 44;
  text(x, label, cx, y0 + 16, 18, '#e0806c', 'center', 5);
  const bw = 84, bx = cx - bw / 2 + 12, byy = y0 + 30, pulse = full ? 1 + Math.abs(Math.sin(world.time * 5)) * 0.25 : 1;
  box(x, bx, byy, bw - 12, 12, 6, '#fffaf0', 3);
  if (n > 0) box(x, bx, byy, Math.max(12, (bw - 12) * n / R.PET_ENERGY_MAX), 12, 6, '#ff9db0', 0);
  const hs = 24 * pulse;
  x.drawImage(img.heart, bx - 16 - (hs - 24) / 2, byy + 6 - hs / 2, hs, hs);
}

function drawGift(x, cat, top) {
  const b = Math.abs(Math.sin(world.time * 5)) * 7, gx = cat.x, gy = top - 14 - b;
  bubble(x, gx, gy, 62, 54, '#ffe9a8');
  box(x, gx - 16, gy - 36, 32, 26, 5, '#f9b3ad', 3);
  box(x, gx - 19, gy - 42, 38, 10, 4, '#ffd45e', 3);
  x.fillStyle = '#ffd45e'; x.fillRect(gx - 4, gy - 34, 8, 22);
}

// 희귀 손님 초대 전단지: 문에 작게 붙었다가 사라진다. 탭해야만 광고 안내가 열린다.
function drawFlyer(x) {
  const b = Math.sin(world.time * 3) * 3, px = FLYER.x, py = FLYER.y + b;
  x.globalAlpha = Math.min(1, world.flyer / 1.5);
  bubble(x, px, py, 104, 58, '#f3ecff');
  text(x, '희귀 손님', px, py - 38, 17, '#7a5bb8');
  text(x, '▶ 초대하기', px, py - 18, 15, '#9a86c8');
  x.globalAlpha = 1;
}

// 놀자 말풍선 (털실 공): 탭하면 미니게임 한 판
function drawPlay(x, cat, top) {
  const b = Math.abs(Math.sin(world.time * 5)) * 7, gx = cat.x, gy = top - 14 - b;
  bubble(x, gx, gy, 62, 54, '#dff3ff');
  circle(x, gx, gy - 27, 15, '#f79aa8', 3);
  x.lineWidth = 2.5; x.strokeStyle = LINE;
  x.beginPath(); x.arc(gx - 6, gy - 27, 13, -0.9, 0.9); x.stroke();
  x.beginPath(); x.arc(gx + 8, gy - 30, 12, 2.2, 4.0); x.stroke();
}

// 문 위 간판: 가게 확장 단계가 보이게 (이름 + 별)
function drawShopSign(x) {
  const lv = SHOP_LEVELS[S.shopLv - 1], d = ST.door, cx = d.x, cy = d.y - d.h - 44;
  const w = 150;
  x.lineWidth = 3; x.strokeStyle = LINE;
  x.beginPath(); x.moveTo(cx - 50, cy - 40); x.lineTo(cx - 50, cy - 18); x.moveTo(cx + 50, cy - 40); x.lineTo(cx + 50, cy - 18); x.stroke();
  box(x, cx - w / 2, cy - 22, w, 50, 12, '#fff4dc', 4);
  text(x, lv.name, cx, cy - 4, 19, '#7a4e36');
  text(x, '★'.repeat(S.shopLv) + '☆'.repeat(SHOP_LEVELS.length - S.shopLv), cx, cy + 15, 13, '#f0a63c');
}

// ───────── 사진 모드: 필터 / 프레임 ─────────
function drawPhotoFilter(x, filter) {
  const W = VIEW.w, H = VIEW.h; // 사진은 화면 전체 기준
  if (filter === 'warm') {
    x.globalCompositeOperation = 'soft-light'; x.fillStyle = 'rgba(255,170,110,0.55)'; x.fillRect(0, 0, W, H);
  } else if (filter === 'dreamy') {
    x.globalCompositeOperation = 'screen';
    const g = x.createRadialGradient(W / 2, H / 2, 160, W / 2, H / 2, 760);
    g.addColorStop(0, 'rgba(255,220,235,0.08)'); g.addColorStop(1, 'rgba(255,190,220,0.6)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  } else if (filter === 'sepia') {
    x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'soft-light'; x.fillStyle = 'rgba(232,180,130,0.75)'; x.fillRect(0, 0, W, H);
  }
  x.globalCompositeOperation = 'source-over';
}

function drawPhotoFrame(x, frame) {
  const W = VIEW.w, H = VIEW.h;
  const d = new Date(), stamp = `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
  if (frame === 'polaroid') {
    x.fillStyle = '#fffaf0';
    x.fillRect(0, 0, W, 30); x.fillRect(0, 0, 30, H); x.fillRect(W - 30, 0, 30, H); x.fillRect(0, H - 96, W, 96);
    x.lineWidth = 4; x.strokeStyle = LINE; x.strokeRect(30, 30, W - 60, H - 126);
    text(x, `${S.cat.name}의 하루`, 60, H - 48, 40, '#7a4e36', 'left');
    text(x, `${stamp} · 치즈냥 베이커리`, W - 60, H - 46, 26, '#b08a70', 'right');
  } else if (frame === 'sticker') {
    x.lineWidth = 22; x.strokeStyle = '#f9b3ad'; rr(x, 11, 11, W - 22, H - 22, 44); x.stroke();
    x.lineWidth = 5; x.strokeStyle = '#fffaf0'; x.setLineDash([16, 14]); rr(x, 11, 11, W - 22, H - 22, 44); x.stroke(); x.setLineDash([]);
    [['croissant', 80, 86, -0.3], ['strawberry_cake', W - 90, 92, 0.25], ['choco_donut', 84, H - 80, 0.2], ['melon_pan', W - 92, H - 84, -0.2]].forEach(([id, px, py, rot]) => {
      const im = img[id];
      x.save(); x.translate(px, py); x.rotate(rot); x.drawImage(im, -55, -55 * im.height / im.width, 110, 110 * im.height / im.width); x.restore();
    });
    text(x, `${S.cat.name} ♥ ${stamp}`, W / 2, H - 46, 30, '#e0806c', 'center', 8);
  }
}

export function render(x, ratio) {
  if (!bg || bg.width !== Math.round(VIEW.w * ratio) || bg.height !== Math.round(VIEW.h * ratio) || bgTheme !== S.theme) { bg = applyTheme(buildBackground(ratio)); bgTheme = S.theme; }
  const photo = world.photo, dn = dayState();
  const z = photo ? photo.zoom : 1, camX = photo ? photo.x : 0, camY = photo ? photo.y : 0;
  x.setTransform(ratio * z, 0, 0, ratio * z, (VIEW.ox - camX) * ratio * z, (VIEW.oy - camY) * ratio * z); // 원점 = 게임 영역 왼쪽 위
  x.lineJoin = x.lineCap = 'round';
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';

  drawSky(x, dn);
  x.drawImage(bg, -VIEW.ox, -VIEW.oy, VIEW.w, VIEW.h);
  drawSunPatch(x, dn);
  drawClockHands(x, dn);
  drawBoard(x);
  drawShopSign(x);

  // y 좌표 순으로 정렬해 앞뒤 관계를 맞춘다
  const items = [
    { y: ST.pantry.y, draw: () => withPulse(x, 'pantry', () => drawProp(x, 'pantry', ST.pantry.x, ST.pantry.y) || drawPantry(x)) },
    { y: ST.oven.y, draw: () => withPulse(x, 'oven', () => drawProp(x, 'oven', ST.oven.x, ST.oven.y) || drawOven(x)) },
    { y: ST.shelf.y, draw: () => withPulse(x, 'shelf', () => drawShelf(x)) },
    { y: ST.counter.y, draw: () => withPulse(x, 'counter', () => drawProp(x, 'counter', ST.counter.x, ST.counter.y) || drawCounter(x)) },
    { y: ST.tower.y, draw: () => drawTower(x) },
  ];
  const tops = [];
  const custTops = [];
  world.customers.forEach((c) => items.push({ y: c.y, draw: () => custTops.push([c, drawCustomer(x, c)]) }));
  Object.values(world.staff).forEach((a) => items.push({ y: a.y, draw: () => tops.push([a, drawStaff(x, a)]) }));
  Object.values(world.helpers).forEach((a) => items.push({ y: a.y, draw: () => tops.push([a, drawActor(x, img['h_' + a.id], a, 138)]) }));
  const cat = world.cat;
  items.push({ y: cat.sortY ?? cat.y, draw: () => tops.push([cat, drawMyCat(x, cat)]) });
  items.sort((p, q) => p.y - q.y).forEach((it) => it.draw());
  drawCustomerBubbles(x, custTops); // 말풍선은 모든 캐릭터 위에

  drawMotes(x, dn);
  drawLighting(x, dn);

  // 조명 영향을 받지 않는 안내 요소들
  const catTop = tops.find((t) => t[0] === cat)[1];
  if (!photo) {
    drawOvenSlots(x);
    drawBadges(x);
    drawCombo(x);
    if (cat.state !== 'nap') drawCatLabel(x, cat, catTop + 20);
    if (world.flyer > 0) drawFlyer(x);
    if (cat.gift > 0) drawGift(x, cat, catTop - 22);
    else if (cat.play > 0) drawPlay(x, cat, catTop - 22);
  }
  tops.forEach(([a, top]) => { if (!(a === cat && (cat.gift > 0 || cat.play > 0) && !photo)) speech(x, a, a === cat ? catTop + (cat.state === 'nap' || photo ? 20 : -22) : top); });
  drawFx(x);
  if (!photo) drawHint(x);

  if (photo) {
    x.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawPhotoFilter(x, photo.filter);
    drawPhotoFrame(x, photo.frame);
  }
}
