// 베이커리 씬 렌더링 (Canvas 2D). 배경은 한 번만 그려 캐시하고, 나머지는 매 프레임 그린다.
import { THEME_BY_ID, SHOP_LEVELS } from '../data/meta.js';
import { S } from '../core/state.js';
import * as R from '../core/rules.js';
import { BREADS, INGREDIENTS } from '../data/breads.js';
import { STAFF } from '../data/staff.js';
import { W, H, VIEW, FLYER, FLOOR_Y, ST, BADGE, BIN_ROWS, slotPos, CAT_LABEL_H, safeBottom, DECOR_POS } from './layout.js';
import { MINI_COST } from '../data/meta.js';
import { DECOR } from '../data/decor.js';
import { decorBest } from '../core/idle.js';
import { img, LINE } from './art.js';
import { drawPuppet } from './puppet.js';
import { world, towerSpot, upgradeBadge } from './world.js';
import { dayState, mix } from './daynight.js';
import { drawProp, hasProp } from './props3d.js';
import { guestHeight } from './guest_art.js';
import { bubbleRect, placeBubbles } from './bubbles.js';
import { stickerNow } from './stickers.js';
import { TOOL_SHELF, seasonSticker, SHOP_STICKERS } from '../data/stickers.js';
const SHOP_STICKERS_SHELF = new Set(SHOP_STICKERS.filter((t) => t.shelf).map((t) => t.name));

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

// 가게 배경 그림(GPT 2차 빵집 실내 · assets/img/ui/shop_bg.webp). 못 읽으면 아래 코드 그림(벽지 · 체크 바닥 · 창문)으로 그린다.
// 그림 바닥선(세로 60%)을 FLOOR_Y 에 맞추고, 게임 영역 밖(넓은 화면 좌우 · 위아래)까지 덮도록 키운다.
// 창문 · 꼬마전구가 없으므로 하늘 · 햇빛 무늬는 그리지 않고, 밤 불빛은 그림 속 펜던트 조명 자리에서 켠다.
const ART_FLOOR = 0.6, ART_LAMPS = [[0.242, 0.098], [0.931, 0.098]]; // 그림 크기에 대한 비율
let artBg = null; // { lamps: [[x, y]] } — 그림 배경을 쓰는 중
function drawArtBackground(x, im, L, T, FW, B) {
  const iw = im.width, ih = im.height;
  const s = Math.max(FW / iw, (FLOOR_Y - T) / (ih * ART_FLOOR), (B - FLOOR_Y) / (ih * (1 - ART_FLOOR)));
  const dx = W / 2 - (iw * s) / 2, dy = FLOOR_Y - ih * ART_FLOOR * s;
  x.drawImage(im, dx, dy, iw * s, ih * s);
  // 앞에 서는 설비 · 손님이 그림 속 가구와 섞이지 않게 아주 옅게 크림색을 덮는다(가시성)
  x.fillStyle = 'rgba(255,248,236,0.3)'; x.fillRect(L, T, FW, B - T);
  return { lamps: ART_LAMPS.map(([u, v]) => [dx + u * iw * s, dy + v * ih * s]) };
}

function buildBackground(ratio) {
  const c = document.createElement('canvas');
  c.width = Math.round(VIEW.w * ratio); c.height = Math.round(VIEW.h * ratio);
  const x = c.getContext('2d');
  x.scale(ratio, ratio);
  x.translate(VIEW.ox, VIEW.oy); // 게임 영역 밖(좌우 · 위아래)까지 벽과 바닥을 이어 그린다
  const L = -VIEW.ox, T = -VIEW.oy, FW = VIEW.w, B = H + VIEW.oy, R = W + VIEW.ox;
  x.lineJoin = x.lineCap = 'round';
  artBg = img.shop_bg ? drawArtBackground(x, img.shop_bg, L, T, FW, B) : null;
  if (!artBg) {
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

  }
  // 설비가 바닥에 닿는 자리의 그림자 · 깔개(고양이 놀이 자리)는 그림 배경 위에도
  if (artBg) {
    x.fillStyle = 'rgba(150,100,74,0.16)';
    for (const k of ['pantry', 'oven', 'shelf', 'counter']) { x.beginPath(); x.ellipse(ST[k].x, ST[k].y - 1, ST[k].w / 2 + 10, 13, 0, 0, 7); x.fill(); }
    drawRug(x);
    drawClockFace(x);
  }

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
  if (!artBg) LAMPS.forEach(([lx, ly]) => {
    x.lineWidth = 4; x.strokeStyle = LINE;
    x.beginPath(); x.moveTo(lx, T); x.lineTo(lx, ly - 30); x.stroke();
    x.beginPath(); x.moveTo(lx - 34, ly); x.quadraticCurveTo(lx - 30, ly - 36, lx, ly - 36); x.quadraticCurveTo(lx + 30, ly - 36, lx + 34, ly); x.closePath();
    x.fillStyle = '#fff4dc'; x.fill(); x.stroke();
    circle(x, lx, ly + 3, 9, '#ffe9a8', 4);
  });

  if (VIEW.ox > 70 && !artBg) drawSideDecor(x, L, R);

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

// 재료 창고: 밀크(재료 담당)가 채워 두는 선반. 탭하면 관리(업그레이드) 말풍선.
function drawPantry(x) {
  const { x: cx, y: by, w, h } = ST.pantry, l = cx - w / 2, t = by - h;
  box(x, l, t, w, h, 16, '#e7b98f');
  box(x, l + 12, t + 14, w - 24, h - 30, 10, '#f8dcbb', 4);
  const show = Math.min(3, 1 + Math.floor((S.stations.pantry - 1) / 2)); // 레벨이 오르면 선반이 더 넉넉해진다
  INGREDIENTS.forEach((g, i) => {
    const ry = BIN_ROWS[i], im = img['ing_' + g.id];
    box(x, l + 8, ry, w - 16, 10, 4, '#d79f73', 4);
    for (let k = 0; k < 3; k++) {
      const ix = l + 44 + k * 46, sz = 44;
      x.globalAlpha = k < show ? 1 : 0.18;
      x.drawImage(im, ix - sz / 2, ry - sz + 2, sz, sz);
    }
    x.globalAlpha = 1;
  });
  box(x, cx - 42, t - 16, 84, 32, 10, '#fffaf0', 4);
  text(x, '재료', cx, t + 1, 20);
}

function drawOven(x) {
  const { x: cx, y: by, w, h } = ST.oven, l = cx - w / 2, t = by - h;
  const baking = true; // 오븐은 늘 따뜻하다 (안에서 빵이 천천히 부푼다)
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
    const un = R.unlockedBreads(S), cyc = world.time / 7, cur = un[Math.max(0, Math.floor(cyc)) % un.length];
    const prog = cyc % 1; // 구워질수록 부풀고 색이 진해진다
    const im = img[cur.id], bw = 52 + 30 * prog, bh = bw * im.height / im.width;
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

// 오븐 위 작은 팻말: 행동력이 있으면 '오븐 러시'(1분 미니게임)를 할 수 있다는 표시. 튀지 않고 조용히 둔다.
function drawRushSign(x) {
  const ready = S.energy >= MINI_COST, cx = ST.oven.x, cy = ST.oven.y - ST.oven.h - 66;
  x.globalAlpha = ready ? 1 : 0.6;
  box(x, cx - 58, cy - 18, 116, 34, 14, ready ? '#fff1c7' : '#fffaf0', 3.5);
  text(x, '오븐 러시', cx, cy, 18, ready ? '#c0702c' : '#b08a70');
  x.globalAlpha = 1;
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
    // 배운 메뉴는 늘 진열돼 있다 (진열대 레벨이 오르면 더 풍성하게)
    const im = img[b.id], show = Math.min(4, 2 + Math.floor((S.stations.shelf - 1) / 3)), bw = 70, bh = bw * im.height / im.width;
    for (let k = 0; k < show; k++) {
      const ox = (k - (show - 1) / 2) * 22, oy = k % 2 ? -4 : 0;
      x.drawImage(im, p.x + ox - bw / 2, p.y - bh + 4 + oy, bw, bh);
    }
  });
}

function drawCounter(x) {
  const { x: cx, y: by, w, h } = ST.counter, l = cx - w / 2, t = by - h;
  box(x, l, t + 14, w, h - 14, 14, '#eec29a');
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(l + (w / 4) * i, t + 30); x.lineTo(l + (w / 4) * i, by - 8); x.lineWidth = 3; x.strokeStyle = '#d9a077'; x.stroke(); }
  box(x, l - 10, t, w + 20, 26, 12, '#fff4e2');
  // 금전등록기 (3D 레트로 금전등록기를 샀으면 그쪽이 그린다 — decor3D)
  if (!decor3D('register')) {
    box(x, l - 2, t - 46, 62, 48, 10, '#f9b3ad', 4);
    box(x, l + 6, t - 38, 46, 18, 5, '#fffaf0', 3);
    [0, 1, 2].forEach((i) => circle(x, l + 14 + i * 15, t - 10, 4.5, '#fffaf0', 3));
  }
  // 쿠키 병(3D 쿠키 유리병을 샀으면 그쪽)과 작은 꽃병
  if (!decor3D('jar')) {
    box(x, l + w - 50, t - 40, 36, 42, 9, 'rgba(255,255,255,0.75)', 3.5);
    [[-40, -12], [-26, -10], [-33, -22]].forEach(([dx, dy]) => circle(x, l + w + dx, t + dy, 7, '#e9b877', 2.5));
    box(x, l + w - 54, t - 48, 44, 11, 5, '#f9b3ad', 3.5);
  }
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
  const n = STAFF.length, step = Math.min(44, (w - 22) / n), bw = step - 6; // 직원 수만큼 칸을 판 안에 나눈다(크림이 들어와 넷)
  STAFF.forEach((sdef, i) => {
    const px = cx - step * (n - 1) / 2 + i * step, py = cy + 16, im = img[sdef.sprite], iw = bw - 6;
    box(x, px - bw / 2, py - 20, bw, 42, 5, '#fffaf0', 3);
    x.globalAlpha = S.staff[sdef.id] ? 1 : 0.45;
    x.drawImage(im, px - iw / 2, py - 15, iw, iw * im.height / im.width);
    x.globalAlpha = 1;
    circle(x, px, py - 20, 4, S.staff[sdef.id] ? '#a9d195' : '#f79aa8', 2);
  });
  x.restore();
  if (STAFF.some((sdef) => !S.staff[sdef.id] && S.gold >= sdef.cost)) alertDot(x, cx + w / 2 - 4, cy - h / 2 + 4);
}

function alertDot(x, px, py) {
  const b = Math.abs(Math.sin(world.time * 4)) * 5;
  circle(x, px, py - b, 14, '#ff8f7e', 4);
  text(x, '!', px, py - b + 1, 20, '#fff');
}

function drawBadges(x) {
  const st = upgradeBadge(); // 살 수 있을 때만, 가장 싼 것 하나만 떠오른다
  if (st) {
    const p = BADGE[st], can = true;
    const b = can ? Math.abs(Math.sin(world.time * 4)) * 5 : 0;
    circle(x, p.x, p.y - b, 20, can ? '#ffd45e' : '#f3e4d3', 4);
    x.fillStyle = can ? '#fff' : '#cbb09a'; x.strokeStyle = LINE; x.lineWidth = 3;
    x.beginPath();
    x.moveTo(p.x, p.y - b - 12); x.lineTo(p.x + 11, p.y - b); x.lineTo(p.x + 5, p.y - b); x.lineTo(p.x + 5, p.y - b + 10);
    x.lineTo(p.x - 5, p.y - b + 10); x.lineTo(p.x - 5, p.y - b); x.lineTo(p.x - 11, p.y - b); x.closePath();
    x.fill(); x.stroke();
  }
}

// ───────── 캐릭터 ─────────
// 좌우 뒤집기: 걷는 방향(a.dir, 1 = 오른쪽)에 원본 그림이 바라보는 쪽(rig.face)을 곱한다 → 얼굴이 늘 가는 쪽을 본다.
// (치즈 · 초코 · 삼색이 그림은 왼쪽을, 밀크는 오른쪽을 본다. 예전엔 모두 오른쪽을 본다고 여겨 셋이 뒷걸음질하듯 보였다)
export const actorScaleX = (a, im) => a.dir * (im?.rig?.face ?? im?.face ?? 1); // im.face: 파스텔 스티커 손님이 바라보는 쪽(stickers.json)
// 기쁜 눈(⌒): 톡 하거나 인사받으면 잠깐 웃는 눈이 된다 (a.joy 초, world.js JOY)
const joyEyes = (a) => (a.joy > 0 ? Math.max(0, Math.min(1, (0.9 - a.joy) / 0.1, a.joy / 0.16)) : 0);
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
  x.translate(a.x, a.y - bob - hop); x.rotate(tilt); x.scale(actorScaleX(a, im) * (1 - breathe), 1 + breathe);
  const nap = a.state === 'nap', joy = nap ? 0 : joyEyes(a);
  if (im.puppet) drawPuppet(x, im, -wd / 2, -hgt, wd, hgt, { t: world.time + (a.seed ??= Math.random() * 9), seed: a.seed, tail: a.moving ? 1.6 : 1, closed: nap ? 1 : joy, smile: joy > 0 ? 1 : 0, breathe: 0 });
  else x.drawImage(im, -wd / 2, -hgt, wd, hgt);
  x.restore();
  return a.y - hgt - bob - hop; // 머리 꼭대기 y
}

function bubble(x, px, py, w, h, fill = '#fffaf0') {
  box(x, px - w / 2, py - h, w, h, 14, fill, 4);
  x.beginPath(); x.moveTo(px - 8, py - 2); x.lineTo(px, py + 10); x.lineTo(px + 8, py - 2);
  x.fillStyle = fill; x.fill(); x.lineWidth = 4; x.strokeStyle = LINE; x.stroke();
  x.fillStyle = fill; x.fillRect(px - 7, py - 6, 14, 5);
}

// 말풍선: 실제 글자 폭으로 자리를 잡고(bubbles.js), 겹치면 중요한 말 → 먼저 뜬 말만 그 프레임에 보인다
export let shownBubbles = []; // 마지막 프레임에 보인 말풍선 (스모크 테스트가 겹침을 본다)
export let bubbleBlockers = []; // 마지막 프레임의 탭하는 말풍선 상자 (선물 · 놀자 · 전단지)
function speeches(x, list, fixed = []) {
  x.font = FONT(18);
  const items = list.filter(([a]) => a.bubble).map(([a, top]) => ({ a, p: a.bubbleP ?? 1, at: a.bubbleAt ?? 0, rect: bubbleRect(a.x, top, x.measureText(a.bubble).width + 28, W) }));
  const shown = placeBubbles(items, fixed);
  shown.forEach(({ a, rect }) => { bubble(x, rect.px, rect.b, rect.r - rect.l, 36); text(x, a.bubble, rect.px, rect.b - 17, 18); });
  return shown;
}

// 손님: 주문 말풍선 없이 빵을 둘러보다가 하나 골라 들고 나간다
function drawCustomer(x, c) {
  const im = img[c.kind], top = drawActor(x, im, c, guestHeight(im)); // 옆으로 넓은 그림(파츠 시트 손님)은 낮춰서 옆자리와 안 겹치게
  if (c.has) {
    const bim = img[c.want], bw = 44, bh = bw * bim.height / bim.width;
    x.drawImage(bim, c.x - bw / 2, top + 78, bw, bh);
    if (c.side) drawSticker(x, c.side, c.x + c.dir * 30, top + 78 + bh + 4, 36); // 곁들임은 빵 옆(걷는 쪽)
  }
  return top;
}

function drawStaff(x, a) {
  const face = a.faceT > 0 && img[`${a.id}_${a.face}_pup`]; // 크림 표정(world.js creamFace)
  return drawActor(x, face || img[a.id + '_pup'], a, 150);
}

// ───────── 꾸미기 / 먼지 ─────────
const DECOR_DRAW = {
  plant1: (x, p) => { // 작은 화분
    box(x, p.x - 20, p.y - 34, 40, 34, 8, '#e9a07c', 3.5);
    x.fillStyle = '#8cc47a'; x.strokeStyle = LINE; x.lineWidth = 3;
    [[-12, -52, -0.5], [0, -60, 0], [12, -52, 0.5]].forEach(([dx, dy, r]) => { x.beginPath(); x.ellipse(p.x + dx, p.y + dy, 9, 16, r, 0, 7); x.fill(); x.stroke(); });
  },
  plant2: (x, p) => { // 몬스테라
    box(x, p.x - 26, p.y - 44, 52, 44, 10, '#f3e4d3', 3.5);
    box(x, p.x - 26, p.y - 44, 52, 10, 5, '#e2c7a6', 3);
    x.fillStyle = '#6fb06a'; x.strokeStyle = LINE; x.lineWidth = 3;
    [[-26, -88, -0.7, 20], [22, -92, 0.6, 21], [0, -116, 0, 23], [-12, -66, -0.3, 15], [16, -64, 0.4, 15]].forEach(([dx, dy, r, s]) => { x.beginPath(); x.ellipse(p.x + dx, p.y + dy, s * 0.75, s, r, 0, 7); x.fill(); x.stroke(); });
    x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 2;
    [[-26, -88], [22, -92], [0, -116]].forEach(([dx, dy]) => { x.beginPath(); x.moveTo(p.x + dx, p.y + dy - 12); x.lineTo(p.x + dx, p.y + dy + 12); x.stroke(); });
  },
  rug1: (x, p) => { // 체크 러그 (바닥의 큰 러그 자리)
    const rx = 268, ry = 58;
    x.save(); x.beginPath(); x.ellipse(p.x, p.y, rx, ry, 0, 0, 7); x.clip();
    x.fillStyle = '#fff1dc'; x.fillRect(p.x - rx, p.y - ry, rx * 2, ry * 2);
    x.fillStyle = 'rgba(240,150,140,0.35)';
    for (let i = -rx; i < rx; i += 36) x.fillRect(p.x + i, p.y - ry, 18, ry * 2);
    for (let j = -ry; j < ry; j += 24) x.fillRect(p.x - rx, p.y + j, rx * 2, 12);
    x.restore();
    x.lineWidth = 4; x.strokeStyle = LINE; x.beginPath(); x.ellipse(p.x, p.y, rx, ry, 0, 0, 7); x.stroke();
  },
  rug2: (x, p) => { // 고양이 발자국 러그
    const rx = 275, ry = 60;
    x.fillStyle = '#ffd9cf'; x.lineWidth = 4; x.strokeStyle = LINE;
    x.beginPath(); x.ellipse(p.x, p.y, rx, ry, 0, 0, 7); x.fill(); x.stroke();
    x.strokeStyle = '#fff6ee'; x.lineWidth = 4; x.beginPath(); x.ellipse(p.x, p.y, rx - 20, ry - 12, 0, 0, 7); x.stroke();
    x.fillStyle = '#f29a94';
    [[-190, 4], [-110, -14], [-30, 8], [50, -12], [130, 6], [200, -8]].forEach(([dx, dy]) => {
      x.beginPath(); x.ellipse(p.x + dx, p.y + dy + 3, 9, 7, 0, 0, 7); x.fill();
      [[-9, -7], [-3, -10], [3, -10], [9, -7]].forEach(([tx, ty]) => { x.beginPath(); x.ellipse(p.x + dx + tx, p.y + dy + ty, 3, 2.5, 0, 0, 7); x.fill(); });
    });
  },
  frame1: (x, p) => { // 빵 그림 액자
    box(x, p.x - 40, p.y - 32, 80, 64, 6, '#e9b877', 3.5);
    box(x, p.x - 31, p.y - 23, 62, 46, 3, '#fff7ea', 2.5);
    const im = img.croissant, bw = 44, bh = bw * im.height / im.width; x.drawImage(im, p.x - bw / 2, p.y - bh / 2, bw, bh);
  },
  frame2: (x, p) => { // 가족사진 액자: 내 고양이와 직원들
    box(x, p.x - 62, p.y - 40, 124, 80, 6, '#d99a6c', 3.5);
    box(x, p.x - 53, p.y - 31, 106, 62, 3, '#fde7d6', 2.5);
    const src = img.mycat?.rig?.src || img.cheese;
    const bw = 46, bh = bw * src.height / src.width; x.drawImage(src, p.x - 46, p.y + 28 - bh, bw, bh);
    const m = img.milk, mh = 38 * m.height / m.width; x.drawImage(m, p.x + 4, p.y + 28 - mh, 38, mh);
  },
  menu1: (x, p) => { // 칠판 메뉴판
    box(x, p.x - 56, p.y - 36, 112, 76, 8, '#d9a877', 3.5);
    box(x, p.x - 48, p.y - 28, 96, 60, 4, '#5c6b5e', 2.5);
    x.font = FONT(15); x.fillStyle = '#fffaf0'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('오늘의 빵', p.x, p.y - 14);
    R.unlockedBreads(S).slice(0, 2).forEach((b, i) => x.fillText(b.name, p.x, p.y + 6 + i * 16));
  },
  cushion1: (x, p) => { // 방석
    x.fillStyle = '#f9b3ad'; x.lineWidth = 4; x.strokeStyle = LINE;
    x.beginPath(); x.ellipse(p.x, p.y - 8, 54, 16, 0, 0, 7); x.fill(); x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.ellipse(p.x - 12, p.y - 13, 22, 5, 0, 0, 7); x.fill();
  },
  cushion2: (x, p) => { // 고양이 침대
    x.fillStyle = '#c9a8e6'; x.lineWidth = 4; x.strokeStyle = LINE;
    x.beginPath(); x.ellipse(p.x, p.y - 12, 64, 24, 0, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#fff3fb'; x.beginPath(); x.ellipse(p.x, p.y - 14, 46, 13, 0, 0, 7); x.fill(); x.lineWidth = 3; x.stroke();
  },
  vase1: (x, p) => { // 튤립 꽃병 (계산대 위)
    x.strokeStyle = '#7fae6c'; x.lineWidth = 3;
    [[-8, -46], [0, -54], [8, -46]].forEach(([dx, dy]) => { x.beginPath(); x.moveTo(p.x, p.y - 22); x.lineTo(p.x + dx, p.y + dy + 8); x.stroke(); });
    [['#f79aa8', -8, -46], ['#ffd45e', 0, -54], ['#f7a8d8', 8, -46]].forEach(([c, dx, dy]) => { x.fillStyle = c; x.strokeStyle = LINE; x.lineWidth = 2.5; x.beginPath(); x.ellipse(p.x + dx, p.y + dy, 6, 8, 0, 0, 7); x.fill(); x.stroke(); });
    box(x, p.x - 11, p.y - 24, 22, 24, 7, '#bcdcf5', 3);
  },
  garland1: (x, p) => { // 가랜드
    x.strokeStyle = '#b08a70'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(p.x - 140, p.y); x.quadraticCurveTo(p.x, p.y + 40, p.x + 140, p.y); x.stroke();
    const cols = ['#f9b3ad', '#ffe08a', '#bfe0b0', '#bcdcf5', '#e2c7f2'];
    for (let i = 0; i < 7; i++) {
      const k = (i + 0.5) / 7, gx = p.x - 140 + 280 * k, gy = p.y + 80 * k * (1 - k);
      x.fillStyle = cols[i % cols.length]; x.strokeStyle = LINE; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(gx - 13, gy); x.lineTo(gx + 13, gy); x.lineTo(gx, gy + 24); x.closePath(); x.fill(); x.stroke();
    }
  },
  lamp1: (x, p) => { // 별 조명 (젤리)
    x.strokeStyle = 'rgba(176,138,112,0.7)'; x.lineWidth = 2; x.beginPath(); x.moveTo(p.x - 105, p.y); x.quadraticCurveTo(p.x, p.y + 26, p.x + 105, p.y); x.stroke();
    for (let i = 0; i < 5; i++) {
      const k = (i + 0.5) / 5, sx = p.x - 105 + 210 * k, sy = p.y + 52 * k * (1 - k) + 12, tw = 0.75 + 0.25 * Math.sin(world.time * 2 + i);
      x.globalAlpha = tw; star(x, sx, sy, 10, '#ffe08a'); x.globalAlpha = 1;
    }
  },
};
function star(x, cx, cy, r, fill) {
  x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr2 = i % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); }
  x.closePath(); x.fillStyle = fill; x.fill(); x.lineWidth = 2.5; x.strokeStyle = LINE; x.stroke();
}
const FLOOR_FLAT = ['rug', 'cushion'];       // 바닥에 깔리는 것 (캐릭터 아래)
const IN_SCENE = ['plant'];                  // 앞뒤 정렬이 필요한 것
/** 꾸미기 가구. layer: 'wall' (벽 · 천장 · 계산대 위) | 'floor' (바닥에 깔림) */
/** 파스텔 스티커 한 장: (px, py) = 아랫변 가운데, h = 키. 바닥 것은 손님 · 고양이와 같은 옅은 그림자. 아직 못 읽었거나 없으면 안 그린다 */
function drawSticker(x, name, px, py, h, shadow = false) {
  const im = stickerNow(name);
  if (!im) return false;
  const w = (h * im.width) / im.height;
  if (shadow) { x.fillStyle = 'rgba(150,100,74,0.16)'; x.beginPath(); x.ellipse(px, py - 3, w * 0.4, 7, 0, 0, 7); x.fill(); }
  x.drawImage(im, px - w / 2, py - h, w, h);
  return true;
}
/** 파스텔 스티커 꾸미기 중 바닥에 서는 것 + 이달의 계절 장식(문 앞 발판) → 앞뒤 정렬 목록 */
function stickerItems(x) {
  const out = Object.entries(decorBest(S)).filter(([, d]) => d.sticker && DECOR_POS[d.slot].layer === 'floor')
    .map(([slot, d]) => { const p = DECOR_POS[slot]; return { y: p.y, draw: () => drawSticker(x, d.sticker, p.x, p.y, p.h, true) }; });
  const ss = seasonSticker();
  if (ss && !ss.back) out.push({ y: ss.y, draw: () => drawSticker(x, ss.name, ss.x, ss.y, ss.h, true) });
  return out;
}
function drawToolShelf(x) {
  const { x0, x1, y } = TOOL_SHELF;
  box(x, x0, y, x1 - x0, 9, 4, '#d9a877', 3);
  for (const bx of [x0 + 24, x1 - 24]) { x.fillStyle = '#c08a5c'; x.fillRect(bx - 4, y + 9, 8, 12); x.lineWidth = 2.5; x.strokeStyle = LINE; x.strokeRect(bx - 4, y + 9, 8, 12); }
}
function drawDecor(x, layer) {
  const best = decorBest(S);
  if (layer === 'wall') {
    if (Object.values(best).some((d) => d.sticker && DECOR_POS[d.slot].layer === 'wall' && SHOP_STICKERS_SHELF.has(d.sticker))) drawToolShelf(x);
    const ss = seasonSticker();
    if (ss?.back) drawSticker(x, ss.name, ss.x, ss.y, ss.h);
  }
  for (const [slot, d] of Object.entries(best)) {
    if (d.sticker) { const p = DECOR_POS[slot]; if ((p.layer === 'wall' && layer === 'wall') || (p.layer === 'flat' && layer === 'floor')) drawSticker(x, d.sticker, p.x, p.y, p.h); continue; }
    if (d.glb) continue; // 3D 소품은 decorItems3D 가 앞뒤 정렬에 넣는다
    const flat = FLOOR_FLAT.includes(slot), scene = IN_SCENE.includes(slot);
    if ((layer === 'floor') !== flat || scene) continue;
    DECOR_DRAW[d.id]?.(x, DECOR_POS[slot]);
  }
}
/** 산 3D 꾸미기 소품(data/decor.js glb) 중 3D 로 그릴 수 있는 자리 */
const decor3D = (slot) => { const d = decorBest(S)[slot]; return !!(d?.glb && hasProp('decor_' + slot)); };
/** 3D 꾸미기 소품을 앞뒤 정렬 목록에 — 설비 위에 얹히는 것(on)은 그 설비 바로 뒤에, 바닥 것은 자기 y 로 */
function decorItems3D(x) {
  return Object.keys(decorBest(S)).filter(decor3D).map((slot) => {
    const p = DECOR_POS[slot];
    return { y: p.on ? ST[p.on].y + 0.5 : p.y, draw: () => drawProp(x, 'decor_' + slot, p.x, p.y) };
  });
}
const drawDecorScene = (x, slot) => { const d = decorBest(S)[slot]; if (d) DECOR_DRAW[d.id]?.(x, DECOR_POS[slot]); };

/** 빈 꾸미기 자리 표시: 살 수 있는 첫 가구 하나만 점선 원으로 조용히 알려 준다 */
export function decorHintSlot() {
  const best = decorBest(S);
  const d = DECOR.find((o) => o.tier === 1 && !o.gems && !best[o.slot] && S.gold >= o.cost);
  return d ? d.slot : null;
}
function drawDecorHint(x) {
  const slot = decorHintSlot();
  if (!slot) return;
  const p = DECOR_POS[slot], cy = p.y - (FLOOR_FLAT.includes(slot) ? 10 : 30), a = 0.55 + 0.25 * Math.sin(world.time * 2.5);
  x.globalAlpha = a; x.setLineDash([7, 7]);
  circle(x, p.x, cy, 24, 'rgba(255,250,240,0.7)', 3); x.setLineDash([]);
  text(x, '+', p.x, cy + 1, 26, '#c0702c');
  x.globalAlpha = 1;
}

function drawDust(x) {
  for (const d of world.dust) {
    const a = Math.min(1, d.t / 1.2);
    x.globalAlpha = 0.75 * a;
    x.fillStyle = '#cbb8a8';
    [[-10, 0, 13], [6, -3, 11], [0, -9, 9], [14, 4, 7]].forEach(([dx, dy, r]) => { x.beginPath(); x.arc(d.x + dx, d.y + dy, r, 0, 7); x.fill(); });
    x.globalAlpha = a * (0.5 + 0.5 * Math.sin(world.time * 3 + d.x)); // 반짝 표시 (치울 수 있다)
    star(x, d.x + 20, d.y - 18, 6, '#fffaf0');
    x.globalAlpha = 1;
  }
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

function heart(x, px, py, r) {
  x.fillStyle = '#ff8fa0';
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
    (artBg?.lamps || LAMPS).forEach(([lx, ly]) => { glow(lx, ly + 10, 330, 0.5); glow(lx, ly + 4, 46, 0.9); });
    if (!artBg) BULBS.forEach(([bx, by], i) => glow(bx, by, 26, 0.55 + 0.3 * Math.sin(world.time * 2.2 + i * 1.9))); // 꼬마전구 반짝
    glow(ST.counter.x, ST.counter.y - 120, 200, 0.3);
    glow(ST.oven.x, ST.oven.y - 100, 190, 0.35);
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
function drawCatLabel(x, cat) {
  const n = S.cat.petEnergy, full = n >= R.PET_ENERGY_MAX;
  const label = `${S.cat.name} Lv.${S.cat.level}`;
  x.font = FONT(18);
  const half = Math.max(x.measureText(label).width / 2 + 5, 56); // 이름 · 하트 막대 중 넓은 쪽의 절반
  // 화면 밖으로 넘어가지 않게: 좌우는 화면(노치 안쪽) 안으로 밀고, 아래는 세이프 에어리어 위로 올린다
  const cx = Math.max(-VIEW.ox + VIEW.sl + half + 6, Math.min(W + VIEW.ox - VIEW.sr - half - 6, cat.x));
  let y0 = Math.min(cat.y, safeBottom() - CAT_LABEL_H - 6);
  const g = VIEW.goal; // 왼쪽 아래 '할 일' 바와 겹치면 그 위로
  if (g && cx - half < g.r + 6 && y0 + CAT_LABEL_H > g.t - 4) y0 = g.t - 4 - CAT_LABEL_H;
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
  // 문에 걸린 작은 팻말: 문을 누르면 마을로 나간다
  const ty = d.y - 158;
  x.beginPath(); x.moveTo(cx - 14, ty - 14); x.lineTo(cx, ty - 24); x.lineTo(cx + 14, ty - 14); x.stroke();
  box(x, cx - 36, ty - 14, 72, 30, 10, '#ffd36a', 3);
  text(x, '마을 ▸', cx, ty + 1, 16, '#7a4e36');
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
    // 로고 엠블럼 배지 + 날짜
    const em = img.logo_emblem;
    if (em) x.drawImage(em, W - 132, H - 90, 84, 84);
    text(x, `${stamp} · 치즈냥 베이커리`, W - (em ? 148 : 60), H - 46, 26, '#b08a70', 'right');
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

  if (!artBg) drawSky(x, dn);
  x.drawImage(bg, -VIEW.ox, -VIEW.oy, VIEW.w, VIEW.h);
  if (!artBg) drawSunPatch(x, dn);
  drawClockHands(x, dn);
  drawBoard(x);
  drawShopSign(x);
  drawDecor(x, 'wall');
  drawDecor(x, 'floor');
  drawDust(x);

  // y 좌표 순으로 정렬해 앞뒤 관계를 맞춘다
  const items = [
    { y: ST.pantry.y, draw: () => withPulse(x, 'pantry', () => drawProp(x, 'pantry', ST.pantry.x, ST.pantry.y) || drawPantry(x)) },
    { y: ST.oven.y, draw: () => withPulse(x, 'oven', () => drawProp(x, 'oven', ST.oven.x, ST.oven.y) || drawOven(x)) },
    { y: ST.shelf.y, draw: () => withPulse(x, 'shelf', () => drawShelf(x)) },
    { y: ST.counter.y, draw: () => withPulse(x, 'counter', () => drawProp(x, 'counter', ST.counter.x, ST.counter.y) || drawCounter(x)) },
    { y: ST.tower.y, draw: () => drawTower(x) },
    { y: DECOR_POS.plant.y, draw: () => drawDecorScene(x, 'plant') },
    ...decorItems3D(x),
    ...stickerItems(x),
  ];
  const tops = [];
  world.customers.forEach((c) => items.push({ y: c.y, draw: () => tops.push([c, drawCustomer(x, c)]) }));
  Object.values(world.staff).forEach((a) => items.push({ y: a.y, draw: () => tops.push([a, drawStaff(x, a)]) }));
  Object.values(world.helpers).forEach((a) => items.push({ y: a.y, draw: () => tops.push([a, drawActor(x, img['h_' + a.id], a, 138)]) }));
  const cat = world.cat;
  items.push({ y: cat.sortY ?? cat.y, draw: () => tops.push([cat, drawMyCat(x, cat)]) });
  items.sort((p, q) => p.y - q.y).forEach((it) => it.draw());

  drawMotes(x, dn);
  drawLighting(x, dn);

  // 조명 영향을 받지 않는 안내 요소들
  const catTop = tops.find((t) => t[0] === cat)[1];
  if (!photo) {
    drawRushSign(x);
    drawDecorHint(x);
    drawBadges(x);
    if (cat.state !== 'nap') drawCatLabel(x, cat);
    if (world.flyer > 0) drawFlyer(x);
    if (cat.gift > 0) drawGift(x, cat, catTop + 20);
    else if (cat.play > 0) drawPlay(x, cat, catTop + 20);
  }
  // 탭하는 말풍선(선물 · 놀자: drawGift/drawPlay, 전단지: drawFlyer)은 출렁이는 범위까지 비워 둔다 → 말 말풍선이 덮지 않는다
  bubbleBlockers = [];
  if (!photo && (cat.gift > 0 || cat.play > 0)) { const gy = catTop + 20 - 14; bubbleBlockers.push({ l: cat.x - 31, r: cat.x + 31, t: gy - 7 - 54, b: gy + 10 }); }
  if (!photo && world.flyer > 0) bubbleBlockers.push({ l: FLYER.x - 52, r: FLYER.x + 52, t: FLYER.y - 3 - 58, b: FLYER.y + 3 + 10 });
  shownBubbles = speeches(x, tops.filter(([a]) => !(a === cat && (cat.gift > 0 || cat.play > 0) && !photo)).map(([a, top]) => [a, a === cat ? catTop + 20 : top]), bubbleBlockers);
  drawFx(x);
  if (!photo) drawHint(x);

  if (photo) {
    x.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawPhotoFilter(x, photo.filter);
    drawPhotoFrame(x, photo.frame);
  }
}
