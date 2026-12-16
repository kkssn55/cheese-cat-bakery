// 나만의 고양이 자랑 카드: 고양이 그림(파츠 조립 또는 원화) + 이름 · 가게 · 호감도 · 고양이 코드 · 해시태그를 한 장으로.
// 레이아웃(글자 · 칸 · 바탕 무늬)만 코드로 놓는다. 그림은 고양이 그림과 게임에 있는 파스텔 스티커(assets/img/stickers)만 쓴다.
// 크기 3가지: 세로 4:5(쓰레드 · 인스타 피드) · 정사각 1:1 · 가로 16:9(X 타임라인에서 안 잘림) — data/mycat.js CARD_FORMATS
import { FORMAT_BY_ID, THEME_BY_ID, HASHTAGS, encodeLook, bakeryName, lookLine } from '../data/mycat.js';
import { loadStickers } from './stickers.js';

const FONT = "'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

/** 카드에 쓰는 그림(테마 스티커 · 앱 아이콘)을 미리 읽는다 → { stickers: { 이름: img }, icon } */
export async function loadCardArt(themeIds) {
  const names = [...new Set(themeIds.flatMap((id) => (THEME_BY_ID[id]?.deco || []).map((d) => d[0])))];
  const [stickers, icon] = await Promise.all([
    loadStickers(names).catch(() => ({})),
    new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = 'assets/img/icon.png'; }),
    document.fonts?.load?.(`80px ${FONT}`).catch(() => {}),
  ]);
  return { stickers: stickers || {}, icon };
}

function rr(x, X, Y, W, H, r) {
  x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath();
}
// 바탕 무늬: 점 · 큰 점 · 깅엄 체크 · 사선 줄 · 색종이 점(크기가 다른 둥근 점). 같은 카드는 늘 같은 무늬(시드 고정)
function pattern(x, W, H, t, u) {
  x.fillStyle = t.c[0]; x.fillRect(0, 0, W, H);
  x.fillStyle = t.c[1]; x.strokeStyle = t.c[1];
  if (t.pat === 'dot' || t.pat === 'bigdot') {
    const g = (t.pat === 'dot' ? 54 : 120) * u, r = (t.pat === 'dot' ? 7 : 26) * u;
    for (let j = 0, y = g / 2; y < H + g; y += g, j++) for (let xx = (j % 2) * g / 2; xx < W + g; xx += g) { x.beginPath(); x.arc(xx, y, r, 0, 7); x.fill(); }
  } else if (t.pat === 'check') {
    const g = 64 * u; x.globalAlpha = 0.55;
    for (let xx = 0; xx < W; xx += g * 2) x.fillRect(xx, 0, g, H);
    for (let y = 0; y < H; y += g * 2) x.fillRect(0, y, W, g);
    x.globalAlpha = 1;
  } else if (t.pat === 'stripe') {
    x.lineWidth = 26 * u;
    for (let k = -H; k < W + H; k += 76 * u) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + H * 0.6, H); x.stroke(); }
  } else if (t.pat === 'confetti') {
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < (W * H) / (9000 * u * u); i++) { x.globalAlpha = 0.5 + rnd() * 0.5; x.beginPath(); x.arc(rnd() * W, rnd() * H, (4 + rnd() * 12) * u, 0, 7); x.fill(); }
    x.globalAlpha = 1;
  }
}
/** 글자: 흰 테두리 + 색. maxW 를 넘으면 줄인다 */
function text(x, s, X, Y, size, color, { maxW = 1e9, align = 'center', stroke = 0, strokeColor = '#fff', weight = '' } = {}) {
  let px = size;
  x.font = `${weight}${px}px ${FONT}`;
  while (x.measureText(s).width > maxW && px > 12) { px -= 2; x.font = `${weight}${px}px ${FONT}`; }
  x.textAlign = align; x.textBaseline = 'middle';
  if (stroke) { x.lineJoin = 'round'; x.lineWidth = stroke * (px / size); x.strokeStyle = strokeColor; x.strokeText(s, X, Y); }
  x.fillStyle = color; x.fillText(s, X, Y);
  return x.measureText(s).width;
}
function fitImage(x, im, X, Y, W, H, alignBottom = true) {
  const k = Math.min(W / im.width, H / im.height), w = im.width * k, h = im.height * k;
  x.drawImage(im, X + (W - w) / 2, alignBottom ? Y + H - h : Y + (H - h) / 2, w, h);
  return { x: X + (W - w) / 2, y: alignBottom ? Y + H - h : Y + (H - h) / 2, w, h };
}
function sticker(x, im, cx, cy, w, deg) {
  if (!im) return;
  const h = (w * im.height) / im.width;
  x.save(); x.translate(cx, cy); x.rotate((deg * Math.PI) / 180); x.drawImage(im, -w / 2, -h / 2, w, h); x.restore();
}
/** 고양이 그림이 칠해진 칸 수(작은 격자로 셈) → 말풍선 자리 고르기 */
function inkCount(im, r, W, H, g) {
  const gw = Math.ceil(W / g), gh = Math.ceil(H / g), [, x] = mk(gw, gh);
  x.drawImage(im, r.x / g, r.y / g, r.w / g, r.h / g);
  const d = x.getImageData(0, 0, gw, gh).data;
  return (X0, Y0, X1, Y1) => {
    let n = 0;
    for (let j = Math.max(0, Math.floor(Y0 / g)); j < Math.min(gh, Math.ceil(Y1 / g)); j++)
      for (let i = Math.max(0, Math.floor(X0 / g)); i < Math.min(gw, Math.ceil(X1 / g)); i++) if (d[(j * gw + i) * 4 + 3] > 40) n++;
    return n;
  };
}
/** 말풍선(한마디) */
const bubbleW = (x, s, u) => { x.font = `${38 * u}px ${FONT}`; return Math.min(x.measureText(s).width + 56 * u, 520 * u); };
function bubble(x, s, X, Y, t, u, tailLeft = true) {
  const w = bubbleW(x, s, u), h = 76 * u;
  x.save();
  x.fillStyle = '#fff'; x.strokeStyle = t.c[2]; x.lineWidth = 4 * u;
  rr(x, X - w / 2, Y - h / 2, w, h, h / 2); x.fill(); x.stroke();
  const tx = X + (tailLeft ? -w * 0.22 : w * 0.22);
  x.beginPath(); x.moveTo(tx - 16 * u, Y + h / 2 - 3 * u); x.lineTo(tx + (tailLeft ? -22 : 22) * u, Y + h / 2 + 30 * u); x.lineTo(tx + 16 * u, Y + h / 2 - 3 * u); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(tx - 16 * u, Y + h / 2); x.lineTo(tx + (tailLeft ? -22 : 22) * u, Y + h / 2 + 30 * u); x.lineTo(tx + 16 * u, Y + h / 2); x.stroke();
  x.restore();
  text(x, s, X, Y + 2 * u, 38 * u, t.c[2] === '#fff6dc' ? '#5d5890' : t.c[2], { maxW: w - 40 * u });
}
const ymd = (d) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;

/**
 * 카드 그리기 → canvas. o = { S, look, theme, fmt, catImg, art: loadCardArt 결과, line(한마디), date }
 * 칸 배치는 크기마다 따로(LAYOUT). 글자는 넘치면 줄인다
 */
export function drawCard(o) {
  const f = FORMAT_BY_ID[o.fmt] || FORMAT_BY_ID.feed, t = THEME_BY_ID[o.theme] || THEME_BY_ID.cream;
  const W = f.w, H = f.h, u = Math.min(W, H) / 1080, wide = f.id === 'wide';
  const [c, x] = mk(W, H);
  pattern(x, W, H, t, u);
  // 카드 판: 반투명 흰 판 + 바느질 점선(스크랩북 느낌)
  const m = 34 * u, ink = t.c[2], dark = !!t.dark; // ink: 글자 색
  x.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.58)';
  rr(x, m, m, W - m * 2, H - m * 2, 46 * u); x.fill();
  x.save(); x.setLineDash([18 * u, 13 * u]); x.lineWidth = 5 * u; x.strokeStyle = dark ? 'rgba(255,246,220,0.55)' : ink + '66';
  rr(x, m + 16 * u, m + 16 * u, W - m * 2 - 32 * u, H - m * 2 - 32 * u, 34 * u); x.stroke(); x.restore();
  // 테마 스티커(모서리): 카드 밖으로 잘리지 않게 안쪽으로 당긴다
  const boxes = []; // 스티커 자리(말풍선이 덮지 않게)
  for (const [name, fx, fy, fw, deg] of t.deco) {
    const im = o.art?.stickers?.[name];
    if (!im) continue;
    const sw = fw * Math.min(W, H) * (wide ? 0.85 : 1), sh = (sw * im.height) / im.width, pad = 14 * u;
    const px = Math.max(sw / 2 + pad, Math.min(W - sw / 2 - pad, (wide ? (fx < 0.5 ? 0.06 : 0.94) : fx) * W));
    const py = Math.max(sh / 2 + pad, Math.min(H - sh / 2 - pad, fy * H));
    sticker(x, im, px, py, sw, deg);
    boxes.push([px - sw / 2, py - sh / 2, px + sw / 2, py + sh / 2]);
  }
  const S = o.S, name = S.cat?.name || '치즈', code = encodeLook(o.look), sub = `${bakeryName(S)} · 호감도 Lv.${S.cat?.level || 1}`;
  const stroke = dark ? 0 : 14 * u, soft = dark ? 'rgba(255,246,220,0.85)' : ink + 'bb';
  // 칸(px): 고양이 상자 · 위 제목 · 이름 · 가게 · 모습 · 코드 · 코드 설명 · 꼬리말. fs = 글자 배율(가로 카드는 키가 작아 글자를 키운다)
  const L = {
    feed: { cat: [151, 150, 778, 720], cx: W / 2, tw: 860, top: 100, name: 962, sub: 1042, look: 1092, code: 1160, cap: 1222, foot: 1282, fs: 1 },
    square: { cat: [216, 138, 648, 472], cx: W / 2, tw: 860, top: 96, name: 680, sub: 752, look: 798, code: 862, cap: 922, foot: 996, fs: 1 },
    wide: { cat: [56, 56, 500, 563], cx: 852, tw: 540, top: 92, name: 200, sub: 270, look: 314, code: 382, cap: 432, foot: 604, fs: 1.3 },
  }[f.id];
  const fs = L.fs * u, tx = L.cx;
  // 위: 앱 아이콘 + 게임 이름(한 덩어리로 가운데)
  x.font = `${40 * fs}px ${FONT}`;
  const ttl = '치즈냥 베이커리', isz = 58 * fs, gap = 16 * fs, tw0 = x.measureText(ttl).width, gx = tx - (isz + gap + tw0) / 2;
  if (o.art?.icon) { x.save(); rr(x, gx, L.top - isz / 2, isz, isz, 14 * fs); x.clip(); x.drawImage(o.art.icon, gx, L.top - isz / 2, isz, isz); x.restore(); }
  text(x, ttl, gx + isz + gap, L.top, 40 * fs, ink, { align: 'left', stroke: dark ? 0 : 8 * u });
  // 고양이: 바닥 그림자(옅은 타원) 위에
  const [bx, by, bw, bh] = L.cat;
  x.save(); x.fillStyle = dark ? 'rgba(0,0,0,0.16)' : 'rgba(120,80,50,0.10)';
  x.beginPath(); x.ellipse(bx + bw / 2, by + bh - 8 * u, bw * 0.36, 22 * u, 0, 0, 7); x.fill(); x.restore();
  const r = o.catImg ? fitImage(x, o.catImg, bx, by, bw, bh) : { x: bx, y: by, w: bw, h: bh };
  // 한마디 말풍선: 고양이 머리 옆 위. 고양이 그림(모자 · 리본까지) · 스티커 · 위 제목을 덮지 않는 자리를 고른다
  // 오른쪽 위가 먼저, 막히면 오른쪽으로 밀거나 왼쪽 위로(꼬리는 늘 고양이 쪽)
  if (o.line) {
    const bu = wide ? u * 1.15 : u, bw2 = bubbleW(x, o.line, bu) / 2, hb = 38 * bu;
    const ink = o.catImg ? inkCount(o.catImg, r, W, H, 8 * u) : () => 0;
    const keep = [...boxes, [gx - 10 * u, L.top - isz / 2 - 6 * u, gx + isz + gap + tw0 + 10 * u, L.top + isz / 2 + 6 * u]];
    const lo = m + bw2 + 24 * u, hi = W - m - bw2 - 24 * u, Y0 = Math.max(r.y + 20 * u, 70 * u, L.top + isz / 2 + hb + 14 * u);
    const XR = Math.min(r.x + r.w * (wide ? 0.66 : 0.84), hi), XL = Math.max(r.x + r.w * (wide ? 0.34 : 0.16), lo);
    let best = null;
    for (const side of [1, -1]) for (let k = 0; k <= 12; k++) for (let j = 0; j <= 4; j++) {
      const X = side > 0 ? XR + k * 20 * u : XL - k * 20 * u, Y = Y0 + j * 22 * u;
      if (X < lo || X > hi) continue;
      const a = [X - bw2 - 6 * u, Y - hb - 6 * u, X + bw2 + 6 * u, Y + hb + 6 * u];
      const hit = keep.some(([l, tp, rt, bt]) => a[2] > l && a[0] < rt && a[3] > tp && a[1] < bt);
      const cost = (hit ? 1e6 : 0) + ink(...a) * 100 + (k * 20 + j * 22) + (side > 0 ? 0 : 40);
      if (!best || cost < best.cost) best = { cost, X, Y, side };
    }
    if (best) bubble(x, o.line, best.X, best.Y, t, bu, best.side > 0);
  }
  // 글자
  text(x, name, tx, L.name, 116 * fs, ink, { maxW: L.tw, stroke });
  text(x, sub, tx, L.sub, 44 * fs, ink, { maxW: L.tw, stroke: dark ? 0 : 8 * u });
  const ll = lookLine(o.look);
  if (ll) text(x, ll, tx, L.look, 34 * fs, soft, { maxW: L.tw });
  // 고양이 코드 칸
  const lab = '고양이 코드';
  x.font = `${30 * fs}px ${FONT}`; const lw = x.measureText(lab).width;
  x.font = `${44 * fs}px ${FONT}`; const cwid = x.measureText(code).width;
  const total = lw + 22 * fs + cwid, cw = Math.min(L.tw, total + 80 * fs), chh = 78 * fs;
  x.fillStyle = '#fff'; x.strokeStyle = dark ? '#fff3b0' : ink; x.lineWidth = 4 * u;
  rr(x, tx - cw / 2, L.code - chh / 2, cw, chh, chh / 2); x.fill(); x.stroke();
  const codeInk = dark ? '#5d5890' : ink;
  text(x, lab, tx - total / 2, L.code + 2 * u, 30 * fs, codeInk + 'bb', { align: 'left' });
  text(x, code, tx - total / 2 + lw + 22 * fs, L.code + 2 * u, 44 * fs, codeInk, { align: 'left' });
  text(x, '게임에서 이 코드를 넣으면 똑같이 입어 볼 수 있어요', tx, L.cap, 27 * fs, soft, { maxW: L.tw });
  // 꼬리말
  text(x, `${HASHTAGS.join(' ')} · ${ymd(o.date || new Date())}`, tx, L.foot, 29 * fs, soft, { maxW: L.tw });
  c.cardInfo = { fmt: f.id, theme: t.id, code, w: W, h: H };
  return c;
}

/** 카드 → 공유용 이미지(PNG dataURL, 크면 JPEG) */
export function cardDataUrl(c) {
  const png = c.toDataURL('image/png');
  return png.length < 4.5e6 ? png : c.toDataURL('image/jpeg', 0.92);
}
