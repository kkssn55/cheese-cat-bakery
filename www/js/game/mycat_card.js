// 나만의 고양이 자랑 카드: '액자 사진 + 아래 글' 한 장. 고양이는 파츠 조립(또는 원화) 그림 그대로.
// 액자 · 이름표 · 코드 알약 · 말풍선은 전용 UI 그림(assets/img/mycat/ui, tools/mycat_ui_import.py 가 GPT UI 시트에서 잘라 만든다).
// 코드가 놓는 것은 자리(레이아웃) · 글자 · 액자 바깥 바탕 무늬뿐이다. 판 · 테두리 · 말풍선을 코드로 그리지 않는다.
// 크기 3가지: 세로 4:5(쓰레드 · 인스타 피드) · 정사각 1:1 · 가로 16:9(X 타임라인에서 안 잘림) — data/mycat.js CARD_FORMATS
import { FORMAT_BY_ID, THEME_BY_ID, HASHTAGS, encodeLook, bakeryName } from '../data/mycat.js';
import { loadStickers } from './stickers.js';

const FONT = "'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
export const UI_DIR = 'assets/img/mycat/ui/';
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const loadImg = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

let uiMeta = null;
/** ui.json(그림 이름 → 크기 · 안쪽 칸 · 글자 자리). 못 읽으면 빈 목록 */
export function loadUiMeta() {
  return (uiMeta ??= fetch(UI_DIR + 'ui.json').then((r) => (r.ok ? r.json() : { parts: {} })).then((j) => j.parts || {}).catch(() => ({})));
}
const uiImgs = new Map();
export function loadUi(name) {
  if (!uiImgs.has(name)) uiImgs.set(name, loadImg(UI_DIR + name + '.webp'));
  return uiImgs.get(name);
}

/** 카드에 쓰는 그림(액자 · 이름표 · 알약 · 말풍선 · 테마 스티커 · 앱 아이콘)을 미리 읽는다 */
export async function loadCardArt(themeIds) {
  const names = [...new Set(themeIds.flatMap((id) => (THEME_BY_ID[id]?.deco || []).map((d) => d[0])))];
  const ui = ['tag_yellow', 'pill_yellow_long', 'bubble', ...themeIds.map((id) => `frame_${id}`)];
  const [stickers, icon, meta, imgs] = await Promise.all([
    loadStickers(names).catch(() => ({})),
    loadImg('assets/img/icon.png'),
    loadUiMeta(),
    Promise.all(ui.map(loadUi)),
    document.fonts?.load?.(`80px ${FONT}`).catch(() => {}),
  ]);
  return { stickers: stickers || {}, icon, meta, ui: Object.fromEntries(ui.map((n, i) => [n, imgs[i]])) };
}

function rr(x, X, Y, W, H, r) {
  x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath();
}
// 액자 바깥 바탕 무늬: 점 · 큰 점 · 깅엄 체크 · 사선 줄 · 색종이 점. 같은 카드는 늘 같은 무늬(시드 고정)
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
function text(x, s, X, Y, size, color, { maxW = 1e9, align = 'center', stroke = 0, strokeColor = '#fff' } = {}) {
  let px = size;
  x.font = `${px}px ${FONT}`;
  while (x.measureText(s).width > maxW && px > 12) { px -= 2; x.font = `${px}px ${FONT}`; }
  x.textAlign = align; x.textBaseline = 'middle';
  if (stroke) { x.lineJoin = 'round'; x.lineWidth = stroke * (px / size); x.strokeStyle = strokeColor; x.strokeText(s, X, Y); }
  x.fillStyle = color; x.fillText(s, X, Y);
  return x.measureText(s).width;
}
function fitImage(x, im, X, Y, W, H) {
  const k = Math.min(W / im.width, H / im.height), w = im.width * k, h = im.height * k;
  x.drawImage(im, X + (W - w) / 2, Y + H - h, w, h);
  return { x: X + (W - w) / 2, y: Y + H - h, w, h };
}
function sticker(x, im, cx, cy, w, deg) {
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
/** 한마디를 1~2줄로(긴 말은 가운데 가까운 띄어쓰기에서 나눈다) */
function wrap(x, s, px, maxW, two = false) {
  x.font = `${px}px ${FONT}`;
  if (!two && x.measureText(s).width <= maxW) return [s];
  const sp = [...s.matchAll(/ /g)].map((m) => m.index);
  const cut = sp.length ? sp.reduce((a, b) => (Math.abs(b - s.length / 2) < Math.abs(a - s.length / 2) ? b : a)) : Math.ceil(s.length / 2);
  return [s.slice(0, cut).trim(), s.slice(cut).trim()];
}
/** 말풍선 크기(그림 bubble 의 글자 칸 비율로 역산) */
function bubbleSize(x, s, u, meta, two = false) {
  const px = 38 * u, ls = wrap(x, s, px, 330 * u, two);
  x.font = `${px}px ${FONT}`;
  const tw = Math.max(...ls.map((l) => x.measureText(l).width)), th = ls.length * px * 1.2;
  const [a, b, c, d] = meta?.text || [0.12, 0.1, 0.88, 0.72];
  let w = tw / (c - a) + 24 * u, h = th / (d - b) + 18 * u;
  h = Math.max(h, w / 2.1); w = Math.max(w, h * 1.15); // 너무 납작하거나 홀쭉하지 않게(손그림 선 굵기가 덜 틀어진다)
  return { w, h, ls, px };
}
/** 말풍선 그림 + 글자. flip: 좌우를 뒤집어 꼬리를 오른쪽 아래로(고양이가 오른쪽에 있을 때) */
function bubble(x, im, meta, X, Y, b, ink, flip) {
  x.save(); x.translate(X, Y); if (flip) x.scale(-1, 1);
  if (im) x.drawImage(im, -b.w / 2, -b.h / 2, b.w, b.h);
  x.restore();
  const [a, bb, c, d] = meta?.text || [0.12, 0.1, 0.88, 0.72];
  const cy = Y - b.h / 2 + b.h * (bb + d) / 2, cx = X - b.w / 2 + b.w * (flip ? 1 - (a + c) / 2 : (a + c) / 2);
  b.ls.forEach((l, i) => text(x, l, cx, cy + (i - (b.ls.length - 1) / 2) * b.px * 1.2, b.px, ink, { maxW: b.w * (c - a) }));
}
/** 그림 판(이름표 · 알약) 위에 글자: 판은 가로 w 로 맞추고, 글자는 그림이 알려 준 글자 자리 안에 */
function plate(x, im, meta, cx, cy, w, s, px, color, ty = 0.5) {
  if (!im) { text(x, s, cx, cy, px, color, { maxW: w * 0.8 }); return; }
  const h = (w * im.height) / im.width, [t0, t1] = meta?.text || [im.width * 0.2, im.width * 0.8];
  x.drawImage(im, cx - w / 2, cy - h / 2, w, h);
  const k = w / im.width, l = cx - w / 2 + t0 * k, r = cx - w / 2 + t1 * k;
  text(x, s, (l + r) / 2, cy - h / 2 + h * ty, px, color, { maxW: r - l });
}
const ymd = (d) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;

// 칸(카드 px): frame = 정사각 액자 [x, y, 한 변], 나머지는 글 줄 가운데 y. cx = 글 가운데 x, tw = 글 폭
const LAYOUT = {
  feed: { frame: [100, 34, 880], cx: 540, tw: 860, tag: 958, tagW: 540, sub: 1078, code: 1160, codeW: 600, cap: 1240, foot: 1298, fs: 1 },
  square: { frame: [210, 20, 660], cx: 540, tw: 860, tag: 714, tagW: 460, sub: 814, code: 888, codeW: 540, cap: 960, foot: 1028, fs: 0.92 },
  wide: { frame: [34, 30, 615], cx: 918, tw: 500, top: 96, tag: 226, tagW: 470, sub: 336, code: 414, codeW: 500, cap: 486, foot: 612, fs: 0.8 },
};

/**
 * 카드 그리기 → canvas. o = { S, look, theme, fmt, catImg, art: loadCardArt 결과, line(한마디), date }
 */
export function drawCard(o) {
  const f = FORMAT_BY_ID[o.fmt] || FORMAT_BY_ID.feed, t = THEME_BY_ID[o.theme] || THEME_BY_ID.cream;
  const W = f.w, H = f.h, u = Math.min(W, H) / 1080, L = LAYOUT[f.id], fs = L.fs; // 글자 크기 배율
  const [c, x] = mk(W, H);
  const ui = o.art?.ui || {}, meta = o.art?.meta || {}, ink = t.c[2], dark = !!t.dark;
  pattern(x, W, H, t, u);
  // 액자(정사각): 그림이 없으면 바탕만(게임은 멈추지 않는다)
  const [FX, FY, FS] = L.frame, fname = `frame_${t.id}`, fim = ui[fname], fm = meta[fname];
  if (fim) x.drawImage(fim, FX, FY, FS, FS);
  // 고양이 자리: 액자의 안쪽 칸(레시피 카드는 아래 빵 장식 앞까지 내려 앉힌다)
  const k = FS / (fm?.w || 467), inn = fm?.inner || [34, 92, 438, 436];
  const ix0 = FX + inn[0] * k, iy0 = FY + inn[1] * k, ix1 = FX + inn[2] * k, iy1 = fm?.kind === 'recipe' ? FY + FS * 0.885 : FY + inn[3] * k;
  const pad = (ix1 - ix0) * 0.05;
  const box = [ix0 + pad, iy0 + pad * 0.6, ix1 - ix0 - pad * 2, iy1 - iy0 - pad * 0.9];
  x.save(); x.fillStyle = 'rgba(120,80,50,0.10)';
  x.beginPath(); x.ellipse(box[0] + box[2] / 2, box[1] + box[3] - 6 * u, box[2] * 0.3, 16 * u, 0, 0, 7); x.fill(); x.restore();
  const r = o.catImg ? fitImage(x, o.catImg, ...box) : { x: box[0], y: box[1], w: box[2], h: box[3] };
  // 테마 스티커(얻거나 산 테마만): 액자 모서리에 반쯤 걸쳐 붙인다
  const boxes = [];
  for (const [name, fx, fy, fw, deg] of t.deco || []) {
    const im = o.art?.stickers?.[name];
    if (!im) continue;
    const sw = fw * FS * 1.15, sh = (sw * im.height) / im.width;
    const px = Math.max(sw / 2 + 8 * u, Math.min(W - sw / 2 - 8 * u, fx < 0.5 ? FX + sw * (fy < 0.5 ? 0.18 : 0.02) : FX + FS - sw * (fy < 0.5 ? 0.18 : 0.02)));
    const py = Math.max(sh / 2 + 8 * u, fy < 0.5 ? FY + FS * 0.2 : FY + FS - sh * 0.3);
    sticker(x, im, px, py, sw, deg);
    boxes.push([px - sw / 2, py - sh / 2, px + sw / 2, py + sh / 2]);
  }
  // 한마디 말풍선: 액자 안, 고양이 머리 옆. 고양이 그림(모자 · 리본까지) · 스티커를 덮지 않는 자리를 고른다. 꼬리는 늘 고양이 쪽
  if (o.line) {
    const inkAt = o.catImg ? inkCount(o.catImg, r, W, H, 8 * u) : () => 0;
    // 한 줄 말풍선이 고양이(모자 끝까지)에 닿으면 두 줄로 좁힌 말풍선도 놓아 본다
    const kinds = [bubbleSize(x, o.line, FS / 920, meta.bubble), ...(o.line.length > 5 ? [bubbleSize(x, o.line, FS / 920, meta.bubble, true)] : [])];
    let best = null;
    kinds.forEach((b, n) => {
      const lo = ix0 + b.w / 2 + 4 * u, hi = ix1 - b.w / 2 - 4 * u, top = iy0 + b.h / 2 + 2 * u;
      const XR = Math.min(r.x + r.w * 0.78, hi), XL = Math.max(r.x + r.w * 0.22, lo);
      for (const side of [1, -1]) for (let i = 0; i <= 12; i++) for (let j = 0; j <= 6; j++) {
        const X = side > 0 ? XR + i * 16 * u : XL - i * 16 * u, Y = top + j * 18 * u;
        if (X < lo - 0.5 || X > hi + 0.5) continue;
        const a = [X - b.w / 2 - 8 * u, Y - b.h / 2 - 6 * u, X + b.w / 2 + 8 * u, Y + b.h / 2 + 6 * u];
        const hit = boxes.some(([l, tp, rt, bt]) => a[2] > l && a[0] < rt && a[3] > tp && a[1] < bt);
        const cost = (hit ? 1e6 : 0) + inkAt(...a) * 100 + i * 16 + j * 18 + (side > 0 ? 0 : 40) + n * 60;
        if (!best || cost < best.cost) best = { cost, X, Y, side, b };
      }
    });
    if (best) bubble(x, ui.bubble, meta.bubble, best.X, best.Y, best.b, dark ? '#5d5890' : ink, best.side < 0);
  }
  // 아래(가로 카드는 오른쪽) 글: 이름표 · 가게 · 코드 알약 · 코드 설명 · 꼬리말
  const S = o.S, name = S.cat?.name || '치즈', code = encodeLook(o.look), tx = L.cx;
  const textInk = dark ? '#fff6dc' : ink, soft = dark ? 'rgba(255,246,220,0.9)' : ink, stroke = dark ? 0 : 10 * u;
  if (L.top) { // 가로: 위에 앱 아이콘 + 게임 이름
    x.font = `${40 * fs}px ${FONT}`;
    const ttl = '치즈냥 베이커리', isz = 64 * fs, gap = 14 * fs, w0 = x.measureText(ttl).width, gx = tx - (isz + gap + w0) / 2;
    if (o.art?.icon) { x.save(); rr(x, gx, L.top - isz / 2, isz, isz, 14 * fs); x.clip(); x.drawImage(o.art.icon, gx, L.top - isz / 2, isz, isz); x.restore(); }
    text(x, ttl, gx + isz + gap, L.top, 40 * fs, textInk, { align: 'left', stroke });
  }
  plate(x, ui.tag_yellow, meta.tag_yellow, tx, L.tag, L.tagW, name, 84 * fs, '#8c5a3e', meta.tag_yellow?.ty ?? 0.4);
  text(x, `${bakeryName(S)} · 호감도 Lv.${S.cat?.level || 1}`, tx, L.sub, 44 * fs, textInk, { maxW: L.tw, stroke });
  plate(x, ui.pill_yellow_long, meta.pill_yellow_long, tx, L.code, L.codeW, `고양이 코드 ${code}`, 38 * fs, '#8c5a3e');
  text(x, '게임에서 이 코드를 넣으면 똑같이 입어 볼 수 있어요', tx, L.cap, 30 * fs, soft, { maxW: L.tw, stroke: dark ? 0 : 7 * u });
  // 꼬리말: (세로 · 정사각은 앱 아이콘 작게) 해시태그 · 날짜
  const foot = `${HASHTAGS.slice(0, 2).join(' ')} · ${ymd(o.date || new Date())}`;
  if (!L.top && o.art?.icon) {
    x.font = `${28 * fs}px ${FONT}`;
    const isz = 46 * fs, w0 = Math.min(x.measureText(foot).width, L.tw - isz), gx = tx - (isz + 12 + w0) / 2;
    x.save(); rr(x, gx, L.foot - isz / 2, isz, isz, 11 * fs); x.clip(); x.drawImage(o.art.icon, gx, L.foot - isz / 2, isz, isz); x.restore();
    text(x, foot, gx + isz + 12, L.foot, 28 * fs, soft, { maxW: w0 + 1, align: 'left', stroke: dark ? 0 : 7 * u });
  } else text(x, foot, tx, L.foot, 28 * fs, soft, { maxW: L.tw, stroke: dark ? 0 : 7 * u });
  c.cardInfo = { fmt: f.id, theme: t.id, code, w: W, h: H, frame: fim ? fname : null };
  return c;
}

/** 카드 → 공유용 이미지(PNG dataURL, 크면 JPEG) */
export function cardDataUrl(c) {
  const png = c.toDataURL('image/png');
  return png.length < 4.5e6 ? png : c.toDataURL('image/jpeg', 0.92);
}
