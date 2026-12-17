// 나만의 고양이 조립: 반입된 파츠 그림(GPT 이미지 시트 4종을 tools/mycat_parts_import.py 가 자른 것)을 자리 표대로 겹치고,
// 원본 윤곽만 사용하며 저장된 모습과 기본 털색 모두 같은 관절을 쓴다.
//  - assets/img/mycat/mycat.json 의 ready 가 비어 있거나 몸 파츠를 하나도 못 읽으면 → 임시 모드: 원화 치즈 그림(game/art.js) 그대로.
//  - 몸 파츠가 하나라도 읽히면 파츠 모드. 저장한 모습(S.mycat.on)이면 게임 안 고양이(img.mycat)도 이 그림으로 바뀐다(art.js setMyCatOverride).
//  - 못 읽은 파츠는 그 파츠만 빠지고 콘솔 경고 한 줄. 게임은 멈추지 않는다.
import { MC_SIZE, MC_SLOTS, MC_RIG, MC_GROUND, MC_SPRITE_SCALE } from '../data/mycat_slots.js';
import { checkManifest, anchorOf, layerOrder, fileFor } from '../data/mycat_manifest.js';
import { setPartsCatalog, currentLook, usesParts, lookFromTemp } from '../data/mycat.js';
import { blinkAt, earTwitch } from './puppet.js';
import { img, previewMyCat, setMyCatOverride } from './art.js';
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
  setMyCatOverride((accessory, coat) => {
    if (S && usesParts(S)) return partsSprite(currentLook(S));
    if (st.mode !== 'parts') return null;
    const look = lookFromTemp({ accessory: earPins[accessory] ? 'none' : accessory, coat });
    if (!partOf(look, 'ears') || !partOf(look, 'face')) return null;
    return partsSprite({ ...look, extra: accessory }, false);
  });
  return st.mode;
}

const partOf = (look, slot) => (look?.[slot] && look[slot] !== 'none' ? P[`${slot}/${look[slot]}`] || null : null);
const imsOf = (part, body) => (part.imsBy ? part.imsBy[body] || Object.values(part.imsBy)[0] : part.ims);
/** 표정 자리(눈 깜빡임 · 카드 말풍선 기준) */
export const faceAt = (look) => anchorOf('face', man, partOf(look, 'body')).at;

// 예전 저장의 귀핀은 조립형 머리띠와 다르다. 셰프 모자를 유지한 채 귀 뿌리 위에 꽂는다.
const earPins = { flower: 'flower', ribbon: 'ribbon_pink', ribbon_red: 'ribbon_red' };
function pinOf(look) {
  const key = earPins[look.extra] || (['crown', 'star'].includes(look.extra) && look.extra);
  const art = key && img['acc_' + key];
  if (!art) return null;
  const [fx, fy] = faceAt(look);
  const ear = !!earPins[look.extra], w = ear ? key === 'flower' ? 114 : 154 : 105;
  const h = art.height / art.width * w;
  return { ear, art, w, h, x: fx + (ear ? -196 : 88) - w / 2, y: fy - (ear ? 175 : 261) - h / 2 };
}
function drawPin(x, pin) {
  if (pin) x.drawImage(pin.art, pin.x, pin.y, pin.w, pin.h);
}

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
      if (s === 'neck' && part.id === 'scarf') {
        // 줄무늬 목도리의 술은 오른쪽으로 길다. 띠 중심을 목에 맞추고 뒤쪽 고리는 턱에 가린다.
        // 원화의 앞자락만 잘라 쓴다. 미리보기와 퍼펫 모두 몸과 같은 목 기준점·호흡 변환이다.
        const w = im.naturalWidth, h = im.naturalHeight;
        x.scale(1.16, .83);
        x.translate(-w * .44, -h * .22);
        x.beginPath();
        x.moveTo(0, 0);
        x.quadraticCurveTo(w * .38, h * .45, w * .8, 0);
        x.lineTo(w, 0); x.lineTo(w, h); x.lineTo(0, h);
        x.closePath(); x.clip();
        x.drawImage(im, 0, 0);
      } else x.drawImage(im, -pv[0] * im.naturalWidth, -pv[1] * im.naturalHeight);
      x.restore();
    });
  }
  if (look.extra && only('pin')) drawPin(x, pinOf(look));
  return c;
}

/** 불투명한 곳을 감싸는 상자 [x0, y0, x1, y1] (없으면 null) */
export function alphaBox(c, cut = 8) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > cut) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
}

// 실제 몸·귀·꼬리·표정 그림을 따로 보관한다. 매 프레임 픽셀을 읽거나 도형으로 눈을 그리지 않는다.
function layer(look, slots) {
  if (!slots.some((slot) => partOf(look, slot))) return null;
  const src = composeParts(look, (slot) => slots.includes(slot));
  const box = alphaBox(src);
  if (!box) return null;
  const [l, t, r, b] = box, [c, x] = mk(r - l, b - t);
  x.drawImage(src, -l, -t);
  return { c, l, t };
}

function cropBody(src, box) {
  const [l, t, r, b] = box;
  const [c, x] = mk(r - l + 8, b - t + 8);
  x.drawImage(src, 4 - l, 4 - t);
  return c;
}

/** 몸 및 표정은 발을 원점으로 호흡한다. 귀와 꼬리는 원화 부착점 주위로만 돈다. */
export function partsSprite(look, custom = true) {
  const body = partOf(look, 'body');
  if (!body) return null;
  const full = composeParts(look), box = alphaBox(full);
  if (!box) return null;
  const [l, top] = box, src = cropBody(full, box);
  const k = MC_SPRITE_SCALE, [sprite, ctx] = mk(src.width * k, src.height * k);
  ctx.drawImage(src, 0, 0, sprite.width, sprite.height);
  const base = layer(look, ['body']), tail = layer(look, ['tail']), ears = layer(look, ['ears']);
  const faced = layer(look, ['face']), smile = layer({ ...look, face: 'smile' }, ['face']);
  const closed = layer({ ...look, face: 'sleepy' }, ['face']);
  const over = layer(look, ['glasses', 'neck', 'held', 'head']);
  const [fx, fy] = faceAt(look);
  const [tx, ty] = anchorOf('tail', man, body).at;
  const [ex] = anchorOf('ears', man, body).at;
  const face = partOf(look, 'face');
  const blink = face?.blink !== false && !partOf(look, 'glasses');
  const eyes = (face?.eyes || MC_RIG.eyes).map(([x, y, r]) => [(fx + x - l + 4) * k, (fy + y - top + 4) * k, r * k]);
  // 꼬리가 어느 쪽이냐에 따라 몸 중심도 달라진다. 눈 가운데가 향하는 방향을 쓴다.
  const pixels = ctx.getImageData(0, 0, sprite.width, sprite.height).data;
  let sum = 0, count = 0;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 128) { sum += ((i - 3) / 4) % sprite.width; count++; }
  const facing = Math.sign((fx - l + 4) * k - sum / count) || 1;
  const pin = pinOf(look);
  const accL = pin?.ear ? [{ x: (pin.x - l + 4) * k, y: (pin.y - top + 4) * k, w: pin.w * k, h: pin.h * k }] : [];
  sprite.puppet = true;
  sprite.mycatParts = custom;
  sprite.rig = { src: sprite, accL, face: facing, eyes: blink ? eyes : [], shut: !blink, look: eyes,
    eyeL: blink ? eyes.map(([x, y]) => ({ x, y })) : [], parts: { body: look.body, ears: look.ears, tail: look.tail, face: look.face } };
  const paint = (x, a) => { if (a) x.drawImage(a.c, a.l, a.t); };
  sprite.drawParts = (x, dx, dy, w, h, pose) => {
    const t = pose.t ?? 0, pressed = pose.ears || 0;
    const breath = Math.sin(t * 2.22) * 0.013 * (pose.breathe ?? 1);
    const bend = (pose.sway || 0) * 0.034 + Math.sin(t * 1.23) * 0.007;
    const joy = pose.smile && pose.closed > 0.18;
    const shut = pose.closed > 0.32 || (blink && blinkAt(t, pose.seed || 0).c > 0.44);
    x.save();
    x.translate(dx, dy); x.scale(w / src.width, h / src.height); x.translate(4 - l, 4 - top);
    if (tail) {
      const speed = pose.tail ?? 1;
      x.save(); x.translate(tx, ty);
      x.rotate(Math.sin(t * 2.5 + 0.4) * 0.137 * Math.min(speed, 2));
      x.translate(-tx, -ty); paint(x, tail); x.restore();
    }
    x.translate(fx, MC_GROUND); x.transform(1 - breath * 0.5, 0, -bend, 1 + breath, 0, 0); x.translate(-fx, -MC_GROUND);
    const turnEar = (side) => {
      const px = fx + side * 170, py = fy - 94;
      x.translate(px, py);
      x.rotate(side * (earTwitch(t, side) * 0.21 + pressed * 0.112 + Math.sin(t * 2.2 + side) * 0.013));
      x.translate(-px, -py);
    };
    if (ears) {
      for (const side of [-1, 1]) {
        const split = Math.round(ex - ears.l);
        const start = side === -1 ? 0 : split - 1;
        const width = side === -1 ? split : ears.c.width - start;
        if (width <= 0 || start < 0) continue;
        x.save(); turnEar(side);
        x.drawImage(ears.c, start, 0, width, ears.c.height, ears.l + start, ears.t, width, ears.c.height);
        x.restore();
      }
    }
    paint(x, base);
    const blush = pose.blush ?? (joy ? pose.closed : 0);
    if (blush && img.pet_blush) {
      x.save(); x.globalAlpha *= Math.min(1, blush) * .65; x.globalCompositeOperation = 'multiply';
      for (const s of [-1, 1]) x.drawImage(img.pet_blush, fx + s * 140 - 40, fy + 13, 80, 54);
      x.restore();
    }
    paint(x, joy ? smile || faced : shut ? closed || faced : faced);
    paint(x, over);
    if (pin) {
      x.save();
      if (pin.ear) turnEar(-1);
      drawPin(x, pin);
      x.restore();
    }
    x.restore();
  };
  return sprite;
}

/**
 * 만들기 화면 · 자랑 카드에 쓰는 한 장(원화 윤곽대로 여백만 잘라 냄).
 * 파츠 모드면 파츠 조립, 임시 모드면 원화 치즈 그림에 털색 · 꾸미기(art.js previewMyCat — 게임 안 고양이는 바꾸지 않는다)
 */
export function lookImage(look, mode) {
  if (mode === 'parts') {
    const full = composeParts(look);
    return cropBody(full, alphaBox(full) || [0, 0, MC_SIZE, MC_SIZE]);
  }
  const src = previewMyCat(look.acc || 'none', look.body || 'cheese'), b = alphaBox(src);
  if (!b) return src;
  const [c, x] = mk(b[2] - b[0], b[3] - b[1]);
  x.drawImage(src, -b[0], -b[1]);
  return c;
}

/** 만들기 화면 칸 그림: 그 파츠의 첫 조각(몸마다 다른 그림이면 그 몸 것, 없으면 null) */
export const partImage = (slot, id, body) => { const p = P[`${slot}/${id}`]; return p ? imsOf(p, body)?.[0] || null : null; };
