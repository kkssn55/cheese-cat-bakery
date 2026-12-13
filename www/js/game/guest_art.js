// 손님 파츠 시트(27~54) 로더. 반입된 손님만 파츠 PNG 를 읽어 한 장의 손님 그림으로 조립한다.
// - assets/img/guests/guests.json 의 ready 가 비어 있으면(지금 저장소 상태) 아무것도 읽지 않는다 → 지금 손님 그대로.
// - 목록에 적은 손님의 rig.json · 파츠 PNG 중 하나라도 없거나 깨지면 그 손님만 빠지고(토끼는 기존 그림 유지),
//   이유를 모아 콘솔 경고 한 줄로 남긴다. 게임은 멈추지 않는다.
// 파일 규칙 · rig.json 형식 · 검수 기준: docs/3D_PROPS.md "손님 파츠 시트 (27~54)". 검사 도구: tools/check_guest_parts.mjs
import { GUEST_SHEET_BY_ID, GUEST_REQUIRED_PARTS, GUEST_MAX_SIDE, GUEST_NAME } from '../data/guest_sheets.js';
import { CUSTOMERS, CUSTOMER_BY_ID } from '../data/customers.js';

export const GUEST_DIR = 'assets/img/guests/';
export const WARN_TAG = '[손님 파츠]';
/** 마지막으로 읽은 결과 (디버그 · 테스트: window.__guests) */
export const guestStatus = { ready: [], loaded: [], failed: [] };

/** 가게 손님 한 마리가 차지하는 칸(px). 기존 손님(140x160 그림)이 키 138 · 폭 121 이고 자리 간격이 125 라서 폭은 124 까지 */
export const GUEST_BOX = { h: 138, w: 124 };
/** 손님 그림을 그릴 키: 기본 138. 파츠 시트 손님이 옆으로 넓으면 폭이 GUEST_BOX.w 를 넘지 않게 낮춘다 (기존 손님 · 비밀 고양이는 그대로) */
export const guestHeight = (im) => (im.guestSheet ? Math.min(GUEST_BOX.h, (GUEST_BOX.w * im.height) / im.width) : GUEST_BOX.h);

const fail = (msg) => { throw new Error(msg); };
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && v >= 0 && v <= 1);

/**
 * rig.json 검사. 틀린 곳이 있으면 이유를 문장으로 던지고, 맞으면 읽을 파츠 이름 목록을 돌려준다.
 * 브라우저 로더와 tools/check_guest_parts.mjs 가 같은 함수를 쓴다.
 */
export function checkRig(rig) {
  if (!rig || typeof rig !== 'object' || Array.isArray(rig)) fail('rig.json 이 객체가 아님');
  const [w, h] = Array.isArray(rig.size) ? rig.size : [];
  const side = (v) => Number.isInteger(v) && v > 0 && v <= GUEST_MAX_SIDE;
  if (rig.size?.length !== 2 || !side(w) || !side(h)) fail(`size 는 [가로, 세로] 정수 1~${GUEST_MAX_SIDE}`);
  if (!Array.isArray(rig.parts) || !rig.parts.length) fail('parts 가 비어 있음');
  for (const p of rig.parts) {
    const n = p?.part;
    if (typeof n !== 'string' || !GUEST_NAME.test(n)) fail(`파츠 이름 "${n}" 은 소문자 snake_case 여야 함`);
    if (!isPoint(p.at)) fail(`${n}.at 은 [0~1, 0~1]`);
    if (p.pivot != null && !isPoint(p.pivot)) fail(`${n}.pivot 은 [0~1, 0~1]`);
    if (p.scale != null && !(typeof p.scale === 'number' && p.scale > 0 && p.scale <= 4)) fail(`${n}.scale 은 0~4`);
    if (p.rot != null && !(typeof p.rot === 'number' && Math.abs(p.rot) <= 360)) fail(`${n}.rot 은 -360~360 (도)`);
    if (p.flip != null && typeof p.flip !== 'boolean') fail(`${n}.flip 은 true/false`);
  }
  const names = [...new Set(rig.parts.map((p) => p.part))];
  const miss = GUEST_REQUIRED_PARTS.filter((n) => !names.includes(n));
  if (miss.length) fail(`필수 파츠 없음: ${miss.join(', ')}`);
  return names;
}

async function getJSON(url) {
  let r;
  try { r = await fetch(url, { cache: 'no-cache' }); } catch { fail('못 읽음'); }
  if (!r.ok) fail(`없음 (HTTP ${r.status})`);
  try { return await r.json(); } catch { fail('JSON 이 깨짐'); }
}

function loadImage(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => (im.naturalWidth && im.naturalHeight ? ok(im) : no(new Error('빈 그림')));
    im.onerror = () => no(new Error('못 읽음'));
    im.src = src;
  });
}

/** 파츠를 rig 대로 겹쳐 그린다: pivot(파츠 안 비율 좌표)을 at(캔버스 비율 좌표)에 맞춘다. 배열 순서 = 뒤 → 앞 */
export function composeGuest(rig, ims) {
  const [w, h] = rig.size;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.guestSheet = true;
  const x = c.getContext('2d');
  for (const p of rig.parts) {
    const im = ims[p.part], s = p.scale ?? 1, [px, py] = p.pivot || [0.5, 0.5];
    x.save();
    x.translate(p.at[0] * w, p.at[1] * h);
    if (p.rot) x.rotate((p.rot * Math.PI) / 180);
    x.scale(p.flip ? -s : s, s);
    x.drawImage(im, -px * im.naturalWidth, -py * im.naturalHeight);
    x.restore();
  }
  // 파츠가 전부 캔버스 밖이거나 투명이면(좌표 실수 · 알파만 있는 PNG) 손님 그림으로 쓰지 않는다
  const d = x.getImageData(0, 0, w, h).data;
  let seen = 0, solid = 0;
  for (let i = 3; i < d.length; i += 4 * 5) { seen++; if (d[i] > 32) solid++; }
  if (solid < seen * 0.03) fail('조립한 그림이 거의 비어 있음 (at · pivot 확인)');
  return c;
}

async function loadOne(id, dir) {
  if (!GUEST_SHEET_BY_ID[id]) fail('슬롯에 없는 이름 (data/guest_sheets.js)');
  const rig = await getJSON(`${dir}${id}/rig.json`).catch((e) => fail(`rig.json ${e.message}`));
  const names = checkRig(rig);
  const ims = {};
  await Promise.all(names.map(async (n) => {
    const im = await loadImage(`${dir}${id}/${n}.png`).catch((e) => fail(`${n}.png ${e.message}`));
    if (Math.max(im.naturalWidth, im.naturalHeight) > GUEST_MAX_SIDE) fail(`${n}.png 긴 변이 ${GUEST_MAX_SIDE}px 초과`);
    ims[n] = im;
  }));
  return composeGuest(rig, ims);
}

/** 조립한 그림을 게임에 건다: 기존 손님 교체(토끼)는 그림만, 새 손님은 도감 · 방문 목록(CUSTOMERS)에 비밀 고양이 앞으로 넣는다 */
function register(img, def, sprite) {
  if (def.replaces) { img[def.replaces] = sprite; return; }
  img[def.id] = sprite;
  if (CUSTOMER_BY_ID[def.id]) return;
  const c = { id: def.id, name: def.name, hint: def.hint, cond: def.cond, sheet: def.sheet };
  const at = CUSTOMERS.findIndex((o) => o.secret);
  CUSTOMERS.splice(at < 0 ? CUSTOMERS.length : at, 0, c);
  CUSTOMER_BY_ID[def.id] = c;
}

/** 반입된 손님 그림을 읽는다. 절대 throw 하지 않는다: 실패는 모아서 경고 한 줄 */
export async function loadGuestArt(img, { dir = GUEST_DIR } = {}) {
  const st = guestStatus;
  st.ready = []; st.loaded = []; st.failed = [];
  if (typeof window !== 'undefined') window.__guests = st;
  try {
    const m = await getJSON(dir + 'guests.json').catch((e) => fail(`guests.json ${e.message}`));
    if (!Array.isArray(m?.ready)) fail('guests.json 의 ready 가 배열이 아님');
    st.ready = [...new Set(m.ready.map(String))];
  } catch (e) { st.failed.push(e.message); }
  const done = await Promise.all(st.ready.map((id) => loadOne(id, dir).then(
    (sprite) => ({ id, sprite }),
    (e) => { st.failed.push(`${id}: ${e.message}`); return null; })));
  for (const r of done) if (r) { register(img, GUEST_SHEET_BY_ID[r.id], r.sprite); st.loaded.push(r.id); }
  if (st.failed.length) console.warn(`${WARN_TAG} 기본 손님 그림으로 표시합니다 — ${st.failed.sort().join(' · ')}`);
  return st;
}
