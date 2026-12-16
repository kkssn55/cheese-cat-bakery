// 베이커리 씬 렌더링 (Canvas 2D). 배경은 한 번만 그려 캐시하고, 나머지는 매 프레임 그린다.
import { THEME_BY_ID } from '../data/meta.js';
import { S } from '../core/state.js';
import * as R from '../core/rules.js';
import { BREADS } from '../data/breads.js';
import { STAFF } from '../data/staff.js';
import { W, H, VIEW, FLOOR_Y, FLYER, ST, BADGE, slotPos, CAT_LABEL_H, safeBottom, DECOR_POS, townSignX, towerSignX, COUNTER_SIGN, TOWER_SIGN_Y, townSignY } from './layout.js';
import { MINI_COST } from '../data/meta.js';
import { DECOR } from '../data/decor.js';
import { decorBest } from '../core/idle.js';
import { img, LINE } from './art.js';
import { drawPuppet } from './puppet.js';
import { world, towerSpot, upgradeBadge } from './world.js';
import { dayState } from './daynight.js';
import { drawProp, hasProp } from './props3d.js';
import { guestHeight } from './guest_art.js';
import { bubbleRect, placeBubbles, BUBBLE_PAD, BUBBLE_FONT } from './bubbles.js';
import { stickerNow } from './stickers.js';
import { TOOL_SHELF, seasonSticker, SHOP_STICKERS } from '../data/stickers.js';
const SHOP_STICKERS_SHELF = new Set(SHOP_STICKERS.filter((t) => t.shelf).map((t) => t.name));

const FONT = (px) => `${px}px Jua, sans-serif`;
let bg = null;
function rr(x, px, py, w, h, r) {
  x.beginPath();
  x.roundRect(px, py, w, h, r);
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

// 원본에 있는 오븐·쇼케이스·판매대는 중복으로 그리지 않는다.
// 그림 속 바닥 경계와 조명도 배경과 같은 좌표 변환을 쓴다.
const ART_FLOOR = .6, ART_LAMPS = [[.242, .098], [.931, .098]];
let artBg;
function drawArtBackground(x, im) {
  const s = Math.max(VIEW.w / im.width, (FLOOR_Y + VIEW.oy) / (im.height * ART_FLOOR),
    (H + VIEW.oy - FLOOR_Y) / (im.height * (1 - ART_FLOOR)));
  const w = im.width * s, h = im.height * s;
  const dx = (W - w) / 2, dy = FLOOR_Y - h * ART_FLOOR;
  x.drawImage(im, dx, dy, w, h);
  // 가구·고양이를 앞으로 꺼내되 원본의 연필선은 보존한다.
  x.fillStyle = 'rgba(255,248,236,.13)';
  x.fillRect(-VIEW.ox, -VIEW.oy, VIEW.w, VIEW.h);
  return { lamps: ART_LAMPS.map(([u, v]) => [dx + u * w, dy + v * h]) };
}

function buildBackground(ratio) {
  const c = document.createElement('canvas');
  c.width = Math.round(VIEW.w * ratio); c.height = Math.round(VIEW.h * ratio);
  const x = c.getContext('2d');
  x.scale(c.width / VIEW.w, c.height / VIEW.h);
  x.translate(VIEW.ox, VIEW.oy);
  artBg = drawArtBackground(x, img.shop_bg);
  return c;
}

// 테마는 실내 종이와 천에만 입힌다. 손님과 재화바의 색은 바뀌지 않는다.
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

// 기존 관리 위치에 종이 꼬리표를 단다. 구멍과 양 끝 바느질 선은 글자 바깥이다.
function tag(x, label, cx, cy, w = 132, h = 59) {
  x.drawImage(img.ui_ticket, cx - w / 2, cy - h / 2, w, h);
  x.fillStyle = '#583423'; x.font = FONT(21); x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(label, cx + w * .066, cy, w * .64);
}

function drawRushSign(x) {
  const { x: cx, y, h } = ST.oven;
  x.globalAlpha = S.energy >= MINI_COST ? 1 : .8;
  tag(x, '오븐 러시', cx, y - h - 66, 148);
  x.globalAlpha = 1;
}

function drawShelf(x, photo) {
  const nextLocked = BREADS.find((b) => !S.breads[b.id].unlocked);
  BREADS.forEach((b, i) => {
    const p = slotPos(i), st = S.breads[b.id];
    if (!st.unlocked) {
      if (b !== nextLocked || photo) return;
      const bob = S.gold >= b.unlock ? Math.abs(Math.sin(world.time * 3)) * 3 : 0;
      const cy = p.y - 21 - bob;
      x.drawImage(img.ui_tab, p.x - 55, cy - 34, 110, 64);
      x.drawImage(img.ui_coin, p.x - 38, cy - 10, 29, 29);
      text(x, fmt(b.unlock), p.x + 15, cy + 6, 21);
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

function drawStationLabels(x) {
  const { board, pantry } = ST;
  withPulse(x, 'board', () => tag(x, '직원 모집', board.x, board.y, 147));
  if (STAFF.some(s => !S.staff[s.id] && S.gold >= s.cost)) {
    x.drawImage(img.ui_radio_on, board.x + 48, board.y - 36, 26, 26);
  }
  withPulse(x, 'pantry', () => tag(x, '재료', pantry.x, 370, 112, 54));
  withPulse(x, 'oven', () => drawRushSign(x));
  tag(x, '계산대', COUNTER_SIGN.x, COUNTER_SIGN.y, 126, 56);
  // 16:9 노치가 오른쪽으로 돌아왔을 때는 팻말도 탭 경계 안으로 옮긴다.
  tag(x, '마을', townSignX(), townSignY(S.tower), 110, 56);
}

function drawBadges(x) {
  const st = upgradeBadge();
  if (!st) return;
  const p = BADGE[st], y = p.y - Math.abs(Math.sin(world.time * 3)) * 3;
  x.drawImage(img.ui_tab, p.x - 31, y - 30, 62, 58);
  text(x, '↑', p.x, y + 4, 30, '#9b482e');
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

function bubble(x, px, py, w, h) {
  // 말풍선의 발바닥은 실제 문장 바깥으로 옮기고 아래 꼬리도 남긴다.
  x.drawImage(img.ui_speech, px - w / 2, py - h - 6, w, h + 14);
}

// 말풍선: 실제 글자 폭으로 자리를 잡고(bubbles.js), 겹치면 중요한 말 → 먼저 뜬 말만 그 프레임에 보인다
export let shownBubbles = []; // 마지막 프레임에 보인 말풍선 (스모크 테스트가 겹침을 본다)
export let bubbleBlockers = []; // 마지막 프레임의 탭하는 말풍선 상자 (선물 · 놀자 · 전단지)
function speeches(x, list, fixed = []) {
  x.font = FONT(BUBBLE_FONT);
  const items = list.filter(([a]) => a.bubble).map(([a, top]) => ({ a, p: a.bubbleP ?? 1, at: a.bubbleAt ?? 0, rect: bubbleRect(a.x, top, x.measureText(a.bubble).width * 1.25 + BUBBLE_PAD, W) }));
  const shown = placeBubbles(items, fixed);
  shown.forEach(({ a, rect }) => {
    const w = rect.r - rect.l;
    x.drawImage(img.ui_speech, rect.l, rect.t, w, rect.b - rect.t);
    text(x, a.bubble, rect.px - w * .045, rect.b - 26, BUBBLE_FONT, '#613928');
  });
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
  plant1: (x, p) => {
    const im = img.ui_plant, w = 92;
    x.drawImage(im, p.x - w / 2, p.y - w * im.height / im.width, w, w * im.height / im.width);
  },
  plant2: (x, p) => drawSticker(x, 'leafy_cat_pot', p.x, p.y, 106, true),
  rug1: (x, p) => {
    // 카페의 라탄 러그 안쪽만 상점 시트의 체크 천으로 덮는다.
    const rug = stickerNow('oval_rug');
    if (!rug) return;
    x.drawImage(rug, p.x - 265, p.y - 56, 530, 112);
    x.save();
    x.beginPath(); x.ellipse(p.x, p.y, 205, 39, 0, 0, 7); x.clip();
    for (let i = -208; i < 208; i += 52) for (let j = -40; j < 40; j += 20) {
      x.drawImage(img.ui_card_rose, 24, 434, 40, 30, p.x + i, p.y + j, 52, 20);
    }
    x.restore();
  },
  rug2: (x, p) => {
    const rug = stickerNow('paw_runner_rug');
    if (!rug) return;
    x.save(); x.translate(p.x, p.y); x.scale(1.56, .9); x.rotate(.76);
    x.drawImage(rug, -rug.width / 2, -rug.height / 2); x.restore();
  },
  frame1: (x, p) => {
    x.drawImage(img.ui_tab, p.x - 45, p.y - 35, 90, 70);
    const im = img.croissant, w = 54, h = w * im.height / im.width;
    x.drawImage(im, p.x - w / 2, p.y + 5 - h / 2, w, h);
  },
  frame2: (x, p) => {
    x.drawImage(img.ui_tab, p.x - 58, p.y - 38, 116, 76);
    const src = img.mycat?.rig?.src || img.cheese;
    const bw = 46, bh = bw * src.height / src.width; x.drawImage(src, p.x - 46, p.y + 28 - bh, bw, bh);
    const m = img.milk, mh = 38 * m.height / m.width; x.drawImage(m, p.x + 4, p.y + 28 - mh, 38, mh);
  },
  menu1: (x, p) => {
    const board = stickerNow('chalk_easel');
    if (!board) return;
    x.drawImage(board, p.x - 71, p.y - 58, 180, 118);
    x.save(); x.translate(p.x, p.y); x.rotate(.10);
    x.font = FONT(18); x.fillStyle = '#fffaf0'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('오늘의 빵', 0, -19, 76);
    R.unlockedBreads(S).slice(0, 2).forEach((b, i) => x.fillText(b.name, 0, 1 + i * 19, 76));
    x.restore();
  },
  cushion1: (x, p) => drawSticker(x, 'cushion_stack', p.x, p.y, 75),
  cushion2: (x, p) => drawSticker(x, 'cat_bed', p.x, p.y, 65),
  vase1: (x, p) => drawSticker(x, 'flower_bouquet', p.x, p.y, 54),
  garland1: (x, p) => {
    x.strokeStyle = '#946446'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(p.x - 140, p.y); x.quadraticCurveTo(p.x, p.y + 14, p.x + 140, p.y); x.stroke();
    for (let i = 0; i < 7; i++) {
      const k = (i + .5) / 7, gx = p.x - 140 + 280 * k, gy = p.y + 28 * k * (1 - k);
      x.drawImage(i % 2 ? img.acc_ribbon_red : img.acc_ribbon_pink, gx - 15, gy - 3, 30, 21);
    }
  },
  lamp1: (x, p) => { // 별 조명 (젤리)
    x.strokeStyle = 'rgba(176,138,112,0.7)'; x.lineWidth = 2; x.beginPath(); x.moveTo(p.x - 105, p.y); x.quadraticCurveTo(p.x, p.y + 26, p.x + 105, p.y); x.stroke();
    for (let i = 0; i < 5; i++) {
      const k = (i + 0.5) / 5, sx = p.x - 105 + 210 * k, sy = p.y + 52 * k * (1 - k) + 12, tw = 0.75 + 0.25 * Math.sin(world.time * 2 + i);
      x.globalAlpha = tw; drawSticker(x, 'star_plain', sx, sy + 10, 21); x.globalAlpha = 1;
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
/** 꾸미기 가구. layer: 'wall' (벽 · 실내 상부 · 계산대 위) | 'floor' (바닥에 깔림) */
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
  const board = stickerNow('wood_sign');
  if (board) x.drawImage(board, 1, 20, 222, 97, x0, y, x1 - x0, 13);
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
/** 배경 그림에는 설비 깊이가 없다. 소품도 직원과 같은 기준으로 정렬해 얼굴을 가리지 않는다. */
function decorItems3D(x) {
  const best = decorBest(S);
  return Object.keys(best).filter((slot) => best[slot].glb && hasProp('decor_' + slot)).map((slot) => {
    const p = DECOR_POS[slot];
    return { y: p.y, draw: () => drawProp(x, 'decor_' + slot, p.x, p.y) };
  });
}
const drawDecorScene = (x, slot) => { const d = decorBest(S)[slot]; if (d) DECOR_DRAW[d.id]?.(x, DECOR_POS[slot]); };

/** 살 수 있는 첫 가구 하나에만 고양이 모양 표시를 띄운다. */
export function decorHintSlot() {
  const best = decorBest(S);
  const d = DECOR.find((o) => o.tier === 1 && !o.gems && !best[o.slot] && S.gold >= o.cost);
  return d ? d.slot : null;
}
function drawDecorHint(x) {
  const slot = decorHintSlot();
  if (!slot) return;
  const p = DECOR_POS[slot], cy = p.y + (slot === 'garland' ? 10
    : slot === 'frame' || slot === 'menu' ? 0 : FLOOR_FLAT.includes(slot) ? -10 : -30);
  x.globalAlpha = .92 + .08 * Math.sin(world.time * 2.5);
  x.drawImage(img.ui_tab, p.x - 30, cy - 30, 60, 58);
  text(x, '+', p.x, cy + 3, 29);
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
  const w = x.measureText(h.text).width * 1.25 + 44;
  const px = Math.max(w / 2 + 8 + Math.max(0, VIEW.sl - VIEW.ox), Math.min(W - w / 2 - 8 - Math.max(0, VIEW.sr - VIEW.ox), h.x)), py = Math.max(162, h.y) + b;
  bubble(x, px, py, w, 44);
  text(x, h.text, px - w * .04, py - 22, 22);
}

export const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : Math.floor(n).toLocaleString('ko-KR'));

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
    // 그림 속 좌우 펜던트와 벽돌 화덕의 노란 불빛.
    artBg.lamps.forEach(([lx, ly]) => { glow(lx, ly + 10, 330, .5); glow(lx, ly + 4, 46, .9); });
    glow(ST.counter.x, ST.counter.y - 120, 200, 0.3);
    glow(428, 224, 180, .34 + .04 * Math.sin(world.time * 5));
  }
  x.globalCompositeOperation = 'source-over';
}

// ───────── 캣타워 ─────────
function drawTower(x) {
  const { x: cx, y: by, w, h } = ST.tower;
  if (!towerSpot()) return; // 처음에는 자리를 비워 둔다
  if (!S.tower) {
    if (world.photo) return;
    const tx = towerSignX(), ty = TOWER_SIGN_Y;
    x.drawImage(img.ui_tab, tx - 72, ty - 59, 144, 119);
    text(x, '캣타워', tx, ty - 10, 23);
    x.drawImage(img.ui_coin, tx - 40, ty + 6, 30, 30);
    text(x, fmt(R.TOWER_COST), tx + 15, ty + 21, 22);
    return;
  }
  x.fillStyle = 'rgba(150,100,74,0.16)';
  x.beginPath(); x.ellipse(cx, by - 8, 78, 14, 0, 0, 7); x.fill();
  if (!drawProp(x, 'cattower', cx, by)) { // 3D 를 못 쓰는 환경의 2D 폴백
    const tower = img.ui_tower, tw = h * tower.width / tower.height;
    x.drawImage(tower, cx - tw / 2, by - h, tw, h);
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
  const n = S.cat.petEnergy;
  const label = `${S.cat.name} Lv.${S.cat.level}`;
  x.font = FONT(18);
  const half = Math.max(x.measureText(label).width / 2 + 5, 56); // 이름 · 하트 막대 중 넓은 쪽의 절반
  // 화면 밖으로 넘어가지 않게: 좌우는 화면(노치 안쪽) 안으로 밀고, 아래는 세이프 에어리어 위로 올린다
  const cx = Math.max(-VIEW.ox + VIEW.sl + half + 6, Math.min(W + VIEW.ox - VIEW.sr - half - 6, cat.x));
  let y0 = Math.min(cat.y, safeBottom() - CAT_LABEL_H - 6);
  const g = VIEW.goal; // 왼쪽 아래 '할 일' 바와 겹치면 그 위로
  if (g && cx - half < g.r + 6 && y0 + CAT_LABEL_H > g.t - 4) y0 = g.t - 4 - CAT_LABEL_H;
  text(x, label, cx, y0 + 14, 18, '#673a28', 'center', 6);
  const progress = Math.max(0, Math.min(1, n / R.PET_ENERGY_MAX));
  const left = cx - 52, top = y0 + 23;
  x.drawImage(img.ui_love_track, left, top, 104, 26);
  if (progress > 0) {
    const im = img.ui_love_fill;
    x.drawImage(im, im.width * .34, 0, im.width * .66 * progress, im.height,
      left + 104 * .34, top, 104 * .66 * progress, 26);
  }
}

function drawGift(x, cat, top) {
  const gy = top - 14 - Math.abs(Math.sin(world.time * 5)) * 7;
  x.drawImage(img.ui_tab, cat.x - 31, gy - 54, 62, 54);
  x.drawImage(img.ui_gift, cat.x - 19, gy - 42, 38, 38);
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

  x.drawImage(bg, -VIEW.ox, -VIEW.oy, VIEW.w, VIEW.h);
  drawDecor(x, 'wall');
  drawDecor(x, 'floor');
  drawDust(x);

  // y 좌표 순으로 정렬해 앞뒤 관계를 맞춘다
  const items = [
    { y: ST.shelf.y, draw: () => withPulse(x, 'shelf', () => drawShelf(x, photo)) },
    // 오른쪽 발판 앞에 서는 직원의 얼굴을 가리지 않도록 타워를 먼저 그린다.
    { y: ST.tower.y - ST.tower.h, draw: () => drawTower(x) },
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
    drawStationLabels(x);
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
