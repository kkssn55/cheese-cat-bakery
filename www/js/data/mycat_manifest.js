// 나만의 고양이 파츠 반입 목록(assets/img/mycat/mycat.json) 검사. 브라우저 로더(game/mycat_compose.js)와 node 테스트가 같은 함수를 쓴다.
// mycat.json 은 손으로 쓰지 않는다: python3 tools/mycat_parts_import.py 가 GPT 시트 4종(art/gpt/)에서 만든다.
//
// {
//   "ready": ["body/cheese", "ears/point", …],   ← 여기 적은 파츠만 읽는다. 비어 있으면 임시 모드(원화 치즈 그대로)
//   "anchors": { "face": { "at": [560, 523] } },  ← 선택: 슬롯 기본 자리 바꾸기(모든 몸에 공통)
//   "parts": {
//     "body/cheese": { "file": "body/cheese.webp", "at": [560, 980], "pivot": [0.53, 0.99], "w": 627,
//                      "anchors": { "head": { "at": [560, 361] }, "ears": { "at": [538, 523] }, … } },  ← 이 몸 그림에서 다른 슬롯이 붙는 자리
//     "ears/point":  { "file": "ears/point_{body}.webp", "pivot": [0.5, 0.89], "w": 816 },   ← {body}: 몸마다 색을 맞춘 그림(ears/point_cheese.webp …)
//     "face/open":   { "file": "face/open.webp", "pivot": [0.5, 0.64], "w": 725,
//                      "eyes": [[-89, 0, 13], [89, 0, 13]] },     ← 눈 깜빡임 자리: 표정 자리(at) 기준 [dx, dy, 반지름]. blink: false 면 안 깜빡임
//     "head/chef":   { "file": "acc/chef.webp", "pivot": [0.5, 0.95], "w": 321, "off": [0, 33], "rot": -4 },  ← off: 자리에서 더 옮기기
//     "tail/ring":   { …, "z": "body+" }                                                     ← 선택: 몸 앞에 그리기
//   }
// }
// 좌표 at · off · w 는 1024 조립판 px, pivot 은 조각 안 비율(0~1), rot 은 도. 여러 조각이면 "pieces": [{…}, …](최대 4).
// 파일은 assets/img/mycat/ 아래 경로(소문자 snake_case, {body} 자리표 하나까지).
import { MC_SLOTS, MC_SIZE, MC_LAYERS, MC_NAME_RE } from './mycat_slots.js';

const isNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const isPt = (p, lo, hi) => Array.isArray(p) && p.length === 2 && p.every((v) => isNum(v, lo, hi));
const FILE_RE = /^[a-z0-9_]+(?:\/(?:[a-z0-9_]|\{body\})+)*\.(?:png|webp)$/;
/** 파일 이름의 {body} 를 몸 id 로 */
export const fileFor = (file, body) => file.replace('{body}', body);

function checkPiece(p, where) {
  if (!p || typeof p !== 'object') throw new Error(`${where}: 조각이 객체가 아님`);
  if (!FILE_RE.test(p.file || '') || (p.file.match(/\{body\}/g) || []).length > 1) throw new Error(`${where}: file "${p.file}" 은 assets/img/mycat/ 아래 소문자 snake_case .png/.webp 경로({body} 는 한 번까지)`);
  if (p.at != null && !isPt(p.at, -MC_SIZE, MC_SIZE * 2)) throw new Error(`${where}: at 은 [x, y] 조립판 px`);
  if (p.pivot != null && !isPt(p.pivot, 0, 1)) throw new Error(`${where}: pivot 은 [0~1, 0~1]`);
  if (p.w != null && !isNum(p.w, 8, MC_SIZE * 2)) throw new Error(`${where}: w 는 8 ~ ${MC_SIZE * 2} px`);
  if (p.off != null && !isPt(p.off, -MC_SIZE, MC_SIZE)) throw new Error(`${where}: off 는 [dx, dy] 조립판 px`);
  if (p.rot != null && !isNum(p.rot, -360, 360)) throw new Error(`${where}: rot 은 -360 ~ 360 (도)`);
  if (p.flip != null && typeof p.flip !== 'boolean') throw new Error(`${where}: flip 은 true/false`);
}

/** 파츠 하나 검사 → { key, slot, id, name, pieces, z, anchors, eyes, blink }. 틀리면 이유를 문장으로 던진다 */
export function checkPart(key, p) {
  const [slot, id, more] = String(key).split('/');
  if (more !== undefined || !MC_SLOTS[slot]) throw new Error(`"${key}": 이름은 <슬롯>/<id> (슬롯: ${Object.keys(MC_SLOTS).join(', ')})`);
  if (!MC_NAME_RE.test(id || '') || id === 'none') throw new Error(`"${key}": id 는 소문자 snake_case ('none' 금지)`);
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error(`"${key}": 항목이 객체가 아님`);
  const pieces = p.pieces ? p.pieces : [{ file: p.file, at: p.at, off: p.off, pivot: p.pivot, w: p.w, rot: p.rot, flip: p.flip }];
  if (!Array.isArray(pieces) || !pieces.length || pieces.length > 4) throw new Error(`"${key}": pieces 는 1 ~ 4개`);
  pieces.forEach((q, i) => checkPiece(q, `"${key}" 조각 ${i}`));
  if (slot === 'body' && pieces.some((q) => q.file.includes('{body}'))) throw new Error(`"${key}": 몸 파츠 파일에는 {body} 를 못 쓴다`);
  if (p.z != null && !(typeof p.z === 'string' && /^[a-z]+[+-]$/.test(p.z) && MC_LAYERS.includes(p.z.slice(0, -1)))) throw new Error(`"${key}": z 는 '<슬롯>+' 또는 '<슬롯>-' (예: body+)`);
  if (p.eyes != null && !(Array.isArray(p.eyes) && p.eyes.length <= 2 && p.eyes.every((e) => Array.isArray(e) && e.length === 3 && isPt(e.slice(0, 2), -MC_SIZE / 2, MC_SIZE / 2) && isNum(e[2], 4, 60)))) {
    throw new Error(`"${key}": eyes 는 [[dx, dy, 반지름], …] 최대 2개(표정 자리 기준 px)`);
  }
  if (p.anchors != null) {
    if (slot !== 'body') throw new Error(`"${key}": anchors 는 몸 파츠에만`);
    for (const [s, a] of Object.entries(p.anchors)) {
      if (!MC_SLOTS[s] || s === 'body') throw new Error(`"${key}": anchors.${s} 는 없는 슬롯`);
      if (a.at != null && !isPt(a.at, 0, MC_SIZE)) throw new Error(`"${key}": anchors.${s}.at 은 [x, y]`);
      if (a.w != null && !isNum(a.w, 8, MC_SIZE * 2)) throw new Error(`"${key}": anchors.${s}.w 는 px`);
      if (a.pivot != null && !isPt(a.pivot, 0, 1)) throw new Error(`"${key}": anchors.${s}.pivot 은 [0~1, 0~1]`);
    }
  }
  if (p.name != null && (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 12)) throw new Error(`"${key}": name 은 12자 이내`);
  return { key, slot, id, name: p.name, pieces, perBody: pieces.some((q) => q.file.includes('{body}')), z: p.z || null, anchors: p.anchors || null, eyes: p.eyes || null, blink: p.blink !== false };
}

/** 목록 전체 검사 → { parts: [검사한 파츠], errors: ['이유', …] }. ready 에 있는 것만 본다. 몸 파츠가 없으면 parts 는 비운다 */
export function checkManifest(man) {
  const errors = [], parts = [];
  if (!man || typeof man !== 'object') return { parts, errors: ['mycat.json 이 객체가 아님'] };
  const ready = Array.isArray(man.ready) ? man.ready : (errors.push('ready 가 배열이 아님'), []);
  if (man.anchors != null) {
    for (const s of Object.keys(man.anchors)) if (!MC_SLOTS[s]) errors.push(`anchors.${s} 는 없는 슬롯`);
  }
  const seen = new Set();
  for (const key of ready) {
    if (seen.has(key)) { errors.push(`"${key}": ready 에 두 번`); continue; }
    seen.add(key);
    const p = man.parts?.[key];
    if (!p) { errors.push(`"${key}": parts 에 없음`); continue; }
    try { parts.push(checkPart(key, p)); } catch (e) { errors.push(e.message); }
  }
  if (parts.length && !parts.some((p) => p.slot === 'body')) { errors.push('몸 파츠(body/…)가 하나도 없어 임시 모드로 둔다'); return { parts: [], errors }; }
  return { parts, errors };
}

/** 슬롯 기준점: 슬롯 기본값 ← 목록 공통 anchors ← 몸 파츠 anchors 순으로 덮는다 */
export function anchorOf(slot, man, body) {
  return { ...MC_SLOTS[slot], ...(man?.anchors?.[slot] || {}), ...(body?.anchors?.[slot] || {}) };
}

/** 겹치는 순서: 슬롯 순서, z 가 '<슬롯>+' 면 그 슬롯 바로 앞, '-' 면 바로 뒤 */
export function layerOrder(slots, zOf = () => null) {
  const rank = (s) => { const z = zOf(s); const base = MC_LAYERS.indexOf(z ? z.slice(0, -1) : s); return base + (z ? (z.endsWith('+') ? 0.5 : -0.5) : 0); };
  return [...slots].sort((a, b) => rank(a) - rank(b));
}
