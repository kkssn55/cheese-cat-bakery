// 나만의 고양이 조립: 반입된 파츠 그림(GPT 이미지 시트 4종을 tools/mycat_parts_import.py 가 자른 것)을 자리 표대로 겹치고,
// 흰 스티커 테두리를 둘러 한 장으로 만든다.
// 그림은 그리지 않는다 — 파츠 그림을 옮기고(이동 · 회전 · 크기) 겹칠 뿐이다. 흰 테두리는 원화 스티커와 같은 모양을 알파로 넓힌 것.
//  - assets/img/mycat/mycat.json 의 ready 가 비어 있거나 몸 파츠를 하나도 못 읽으면 → 임시 모드: 원화 치즈 그림(game/art.js) 그대로.
//  - 몸 파츠가 하나라도 읽히면 파츠 모드. 저장한 모습(S.mycat.on)이면 게임 안 고양이(img.mycat)도 이 그림으로 바뀐다(art.js setMyCatOverride).
//  - 못 읽은 파츠는 그 파츠만 빠지고 콘솔 경고 한 줄. 게임은 멈추지 않는다.
import { MC_SIZE, MC_SLOTS, MC_RIG, MC_BORDER, MC_SPRITE_SCALE } from '../data/mycat_slots.js';
import { checkManifest, anchorOf, layerOrder, fileFor } from '../data/mycat_manifest.js';
import { setPartsCatalog, currentLook, usesParts } from '../data/mycat.js';
import { rigSprite } from './puppet.js';
import { previewMyCat, setMyCatOverride } from './art.js';
import { S } from '../core/state.js';

export const MYCAT_DIR = 'assets/img/mycat/';
export const WARN_TAG = '[내 고양이 파츠]';
/** 마지막으로 읽은 결과 (디버그 · 테스트: window.__mycat) */
export const mycatStatus = { mode: 'temp', ready: [], loaded: [], failed: [] };
let man = null;
const P = {}; // 'slot/id' → 검사한 파츠 + ims

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return [c, c.getContext('2d')]; };
function loadImage(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => (im.naturalWidth && im.naturalHeight ? ok(im) : no(new Error('빈 그림')));
    im.onerror = () => no(new Error('못 읽음'));
    im.src = src;
  });
}

/** mycat.json 을 읽고 ready 파츠를 불러 카탈로그를 바꾼다. 돌려주는 값: 'temp' | 'parts' */
export async function loadMyCatParts(dir = MYCAT_DIR) {
  const st = mycatStatus;
  st.ready = []; st.loaded = []; st.failed = [];
  for (const k of Object.keys(P)) delete P[k];
  try {
    const r = await fetch(dir + 'mycat.json', { cache: 'no-cache' });
    man = r.ok ? await r.json() : null;
    if (!r.ok) st.failed.push(`mycat.json 없음 (HTTP ${r.status})`);
  } catch { man = null; st.failed.push('mycat.json 을 못 읽음'); }
  if (man) {
    st.ready = Array.isArray(man.ready) ? [...man.ready] : [];
    const { parts, errors } = checkManifest(man);
    st.failed.push(...errors);
    const bodies = parts.filter((p) => p.slot === 'body').map((p) => p.id);
    // {body} 파츠(귀 · 꼬리)는 몸마다 색을 맞춘 그림을 따로 읽는다 → imsBy[몸 id]. 한 몸이라도 빠지면 그 파츠는 뺀다
    await Promise.all(parts.map(async (p) => {
      try {
        if (p.perBody) {
          p.imsBy = {};
          await Promise.all(bodies.map(async (b) => { p.imsBy[b] = await Promise.all(p.pieces.map((q) => loadImage(dir + fileFor(q.file, b)))); }));
        } else p.ims = await Promise.all(p.pieces.map((q) => loadImage(dir + q.file)));
        P[p.key] = p; st.loaded.push(p.key);
      } catch (e) { st.failed.push(`${p.key}: ${e.message}`); }
    }));
  }
  st.mode = setPartsCatalog(Object.values(P).map((p) => ({ slot: p.slot, id: p.id, name: p.name })));
  if (st.ready.length && st.failed.length) console.warn(WARN_TAG, st.failed.join(' / '));
  if (typeof window !== 'undefined') window.__mycat = st;
  // 파츠 모드에서 저장한 모습이 있으면 게임 안 고양이를 그 그림으로(없으면 null → 원화 치즈)
  setMyCatOverride(() => (S && usesParts(S) ? partsSprite(currentLook(S)) : null));
  return st.mode;
}

const partOf = (look, slot) => (look?.[slot] && look[slot] !== 'none' ? P[`${slot}/${look[slot]}`] || null : null);
const imsOf = (part, body) => (part.imsBy ? part.imsBy[body] || Object.values(part.imsBy)[0] : part.ims);
/** 표정 자리(눈 깜빡임 · 카드 말풍선 기준) */
export const faceAt = (look) => anchorOf('face', man, partOf(look, 'body')).at;

/**
 * 모습 → 1024 조립판 캔버스(투명 배경, 테두리 없음). only(slot) 이 false 인 슬롯은 건너뛴다(퍼펫 밑그림 · 덧그림용)
 */
export function composeParts(look, only = () => true) {
  const [c, x] = mk(MC_SIZE, MC_SIZE);
  const body = partOf(look, 'body');
  if (!body) return c;
  const slots = Object.keys(MC_SLOTS).filter((s) => partOf(look, s));
  for (const s of layerOrder(slots, (q) => partOf(look, q).z)) {
    if (!only(s)) continue;
    const part = partOf(look, s), a = anchorOf(s, man, body), ims = imsOf(part, look.body);
    part.pieces.forEach((q, i) => {
      const im = ims[i], at = q.at || a.at, off = q.off || [0, 0], pv = q.pivot || a.pivot || [0.5, 0.5], k = (q.w || a.w) / im.naturalWidth;
      x.save();
      x.translate(at[0] + off[0], at[1] + off[1]);
      if (q.rot) x.rotate((q.rot * Math.PI) / 180);
      x.scale(q.flip ? -k : k, k);
      x.drawImage(im, -pv[0] * im.naturalWidth, -pv[1] * im.naturalHeight);
      x.restore();
    });
  }
  return c;
}

/** 불투명한 곳을 감싸는 상자 [x0, y0, x1, y1] (없으면 null) */
export function alphaBox(c, cut = 8) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > cut) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
}

/**
 * 흰 스티커 테두리: 그림 모양을 border 만큼 넓힌 흰 판을 뒤에 깐다(원화 스티커와 같은 모양). box 를 주면 그 상자로 자른다(여러 장을 같은 자리로).
 * → { canvas, ox, oy } (ox, oy = 원래 캔버스 좌표를 더하면 결과 캔버스 좌표)
 */
export function stickerize(src, border = MC_BORDER, box = null) {
  const b = box || alphaBox(src) || [0, 0, src.width, src.height], m = border + 4;
  const [c, x] = mk(b[2] - b[0] + m * 2, b[3] - b[1] + m * 2), ox = m - b[0], oy = m - b[1];
  if (border > 0) {
    const [sil, sx] = mk(src.width, src.height);
    sx.drawImage(src, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#fff'; sx.fillRect(0, 0, sil.width, sil.height);
    for (const r of [border, border * 0.55]) for (let i = 0; i < 28; i++) {
      const t = (i / 28) * Math.PI * 2;
      x.drawImage(sil, ox + Math.cos(t) * r, oy + Math.sin(t) * r);
    }
  }
  x.drawImage(src, ox, oy);
  return { canvas: c, ox, oy };
}

const OVER = new Set(['glasses', 'neck', 'held', 'head']); // 눈 위에 걸치는 것: 눈을 감아도 덮이지 않게 퍼펫이 다시 얹는다
const scaled = (src, k) => { const [c, x] = mk(src.width * k, src.height * k); x.drawImage(src, 0, 0, c.width, c.height); return c; };

/** 파츠 모습 → 게임 안 퍼펫 스프라이트(img.mycat 자리). 눈 깜빡임 · 숨쉬기는 puppet.js 가 한다 */
export function partsSprite(look) {
  const full = composeParts(look), box = alphaBox(full);
  if (!box) return null;
  const k = MC_SPRITE_SCALE, st = stickerize(full, MC_BORDER, box);
  const base = stickerize(composeParts(look, (s) => !OVER.has(s)), MC_BORDER, box).canvas;
  const over = stickerize(composeParts(look, (s) => OVER.has(s)), 0, box);
  // 덧그림은 테두리 없이 같은 자리에: 결과 캔버스와 크기를 맞춘다
  const [ov, ox] = mk(st.canvas.width, st.canvas.height);
  ox.drawImage(over.canvas, st.ox - over.ox, st.oy - over.oy);
  const face = partOf(look, 'face');
  const blink = !face || face.blink !== false ? !partOf(look, 'glasses') : false;
  const fa = faceAt(look), neckY = anchorOf('neck', man, partOf(look, 'body')).at?.[1] ?? MC_RIG.neck;
  const eyes = (face?.eyes || MC_RIG.eyes).map(([dx, dy, r]) => [(fa[0] + dx + st.ox) * k, (fa[1] + dy + st.oy) * k, r * k]);
  const rig = { face: -1, glint: false, eyes: blink ? eyes : [], neck: (neckY + st.oy) * k, ears: [] };
  const spr = rigSprite(scaled(st.canvas, k), rig, 0, { base: scaled(base, k), over: scaled(ov, k) });
  spr.mycatParts = true;
  return spr;
}

/**
 * 만들기 화면 · 자랑 카드에 쓰는 한 장(흰 테두리 포함, 여백 잘라 냄).
 * 파츠 모드면 파츠 조립, 임시 모드면 원화 치즈 그림에 털색 · 꾸미기(art.js previewMyCat — 게임 안 고양이는 바꾸지 않는다)
 */
export function lookImage(look, mode) {
  if (mode === 'parts') return stickerize(composeParts(look)).canvas;
  const src = previewMyCat(look.acc || 'none', look.body || 'cheese'), b = alphaBox(src);
  if (!b) return src;
  const [c, x] = mk(b[2] - b[0], b[3] - b[1]);
  x.drawImage(src, -b[0], -b[1]);
  return c;
}

/** 만들기 화면 칸 그림: 그 파츠의 첫 조각(몸마다 다른 그림이면 그 몸 것, 없으면 null) */
export const partImage = (slot, id, body) => { const p = P[`${slot}/${id}`]; return p ? imsOf(p, body)?.[0] || null : null; };
