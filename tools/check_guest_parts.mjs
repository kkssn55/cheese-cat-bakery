#!/usr/bin/env node
// 손님 파츠 시트(27~52) 반입 검사: 게임이 읽는 www/assets/img/guests/ 를 본다.
//   node tools/check_guest_parts.mjs            반입 목록(guests.json 의 ready) 전부 + 목록에 없는 폴더는 경고
//   node tools/check_guest_parts.mjs squirrel   한 손님 폴더만 (ready 에 올리기 전에)
//   --json                                      결과를 JSON 으로
// 규칙 · 검수 기준: docs/3D_PROPS.md "손님 파츠 시트 (27~52)". rig.json 검사는 게임 로더(www/js/game/guest_art.js)와 같은 함수.
// 종료 코드 1 = 반입 불가 (rig.json 오류, 파츠 PNG 없음 · 깨짐 · 알파 없음 · 너무 큼, 파일명 규칙, 워터마크 조각, 10 MB 초과).
// 눈으로 볼 항목(작은 점눈 · 얼룩 · AI티 · 워터마크)은 끝에 목록으로 출력한다. 의존성 없음.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// www/ 의 ES 모듈(.js)을 node 로 읽을 때 나오는 "모듈 형식 미지정" 경고 한 가지만 숨긴다
const shown = process.listeners('warning');
process.removeAllListeners('warning');
process.on('warning', (w) => { if (w.code !== 'MODULE_TYPELESS_PACKAGE_JSON') shown.forEach((f) => f(w)); });
const { checkRig } = await import('../www/js/game/guest_art.js');
const { GUEST_SHEETS, GUEST_SHEET_BY_ID, GUEST_MAX_SIDE, GUEST_NAME, GUEST_VISUAL_CHECKS } = await import('../www/js/data/guest_sheets.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const GUEST_ROOT = path.join(ROOT, 'www/assets/img/guests');
export const SHEET_ROOT = path.join(ROOT, 'art/sheets');
const MB = 1024 * 1024;
export const LIMITS = { hardBytes: 10 * MB, partBytes: 1 * MB, side: GUEST_MAX_SIDE };
export { GUEST_VISUAL_CHECKS };

/** PNG 머리(IHDR)만 읽는다: 크기 · 색 형식 · 알파 여부 */
export function inspectPNG(buf) {
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) return null;
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), colorType = buf[25];
  let trns = false;
  for (let i = 8; i + 8 <= buf.length;) { // 청크를 훑어 tRNS(팔레트 · 회색 투명색)가 있는지
    const len = buf.readUInt32BE(i), type = buf.toString('ascii', i + 4, i + 8);
    if (type === 'tRNS') { trns = true; break; }
    if (type === 'IDAT' || type === 'IEND') break;
    i += 12 + len;
  }
  return { w, h, colorType, alpha: colorType === 4 || colorType === 6 || trns };
}

/**
 * 분할 도구(tools/split_parts_sheet.py)가 남긴 parts.json 에서 워터마크 조각을 찾는다.
 * 시트 우하단 모서리(가로 · 세로 80% 바깥)에서 시작하는 작은 조각 = 반짝이 워터마크가 파츠로 들어온 것.
 */
export function findWatermark(partsJson) {
  const [W, H] = partsJson?.sheet_size || [];
  if (!W || !H || !partsJson.parts) return [];
  return Object.entries(partsJson.parts)
    .filter(([, r]) => r.x >= W * 0.8 && r.y >= H * 0.8 && r.w * r.h <= W * H * 0.02)
    .map(([n]) => n);
}

/** 손님 폴더 하나 검사 → { id, errors[], warnings[], parts{} } */
export function checkGuest(id, { root = GUEST_ROOT, sheets = SHEET_ROOT } = {}) {
  const out = { id, errors: [], warnings: [], parts: {} };
  const err = (m) => out.errors.push(m), warn = (m) => out.warnings.push(m);
  const def = GUEST_SHEET_BY_ID[id];
  if (!def) err(`"${id}" 는 손님 시트 슬롯이 아니다 (${GUEST_SHEETS.map((g) => g.id).join(' · ')})`);
  const dir = path.join(root, id);
  if (!fs.existsSync(dir)) { err(`폴더 없음: www/assets/img/guests/${id}/`); return out; }

  for (const f of fs.readdirSync(dir)) {
    const base = f.replace(/\.[^.]+$/, '');
    if (!GUEST_NAME.test(base) || f !== f.toLowerCase()) err(`파일명 규칙 위반: ${f} (소문자 snake_case, 공백 · 한글 금지)`);
    if (/_v\d+$|_final$|_new$|_old$/.test(base)) err(`파일명에 _v2 · _final 같은 꼬리표 금지: ${f} (같은 이름으로 덮어쓴다)`);
    const size = fs.statSync(path.join(dir, f)).size;
    if (size > LIMITS.hardBytes) err(`${f} 가 10 MB 초과 (CI 가 막는다)`);
  }

  let rig = null;
  try { rig = JSON.parse(fs.readFileSync(path.join(dir, 'rig.json'), 'utf8')); } catch (e) {
    err(fs.existsSync(path.join(dir, 'rig.json')) ? `rig.json JSON 이 깨짐: ${e.message}` : 'rig.json 없음 (조립 위치)');
  }
  let names = [];
  if (rig) try { names = checkRig(rig); } catch (e) { err(`rig.json: ${e.message}`); }

  for (const n of names) {
    const f = path.join(dir, `${n}.png`);
    if (!fs.existsSync(f)) { err(`${n}.png 없음 (rig.json 이 부르는 파츠)`); continue; }
    const buf = fs.readFileSync(f), info = inspectPNG(buf);
    if (!info) { err(`${n}.png 가 PNG 가 아니거나 깨짐`); continue; }
    out.parts[n] = { w: info.w, h: info.h, bytes: buf.length };
    if (!info.alpha) err(`${n}.png 에 알파(투명) 채널이 없음 → 배경이 네모로 남는다`);
    if (Math.max(info.w, info.h) > LIMITS.side) err(`${n}.png 긴 변 ${Math.max(info.w, info.h)}px > ${LIMITS.side}px`);
    if (buf.length > LIMITS.partBytes && buf.length <= LIMITS.hardBytes) warn(`${n}.png ${(buf.length / MB).toFixed(1)} MB: 파츠 한 장은 1 MB 이하 권장 (무손실 최적화)`);
  }
  const used = new Set(names.map((n) => `${n}.png`));
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.png') && !used.has(f)) warn(`${f} 는 rig.json 이 쓰지 않는다 (지우거나 rig 에 넣기)`);

  const pj = path.join(dir, 'parts.json');
  if (fs.existsSync(pj)) {
    try {
      const marks = findWatermark(JSON.parse(fs.readFileSync(pj, 'utf8')));
      if (marks.length) err(`우하단 워터마크 조각이 파츠로 들어옴: ${marks.join(', ')} → 시트 매니페스트 skip 에 그 번호를 넣고 다시 나눈다`);
    } catch (e) { warn(`parts.json 을 읽지 못함: ${e.message}`); }
  } else warn('parts.json 없음 (분할 도구 출력). 워터마크 위치 자동 검사를 못 한다');

  if (def) {
    const sheet = path.join(sheets, `sheet${def.sheet}_${id}.png`);
    if (!fs.existsSync(sheet)) warn(`원본 시트 없음: art/sheets/sheet${def.sheet}_${id}.png (파츠와 같은 PR 에 넣는다)`);
    else {
      if (fs.statSync(sheet).size > LIMITS.hardBytes) err(`원본 시트가 10 MB 초과: sheet${def.sheet}_${id}.png (무손실 최적화)`);
      if (!fs.existsSync(sheet.replace(/\.png$/, '.json'))) warn(`시트 매니페스트 없음: art/sheets/sheet${def.sheet}_${id}.json (skip 에 워터마크 번호)`);
    }
  }
  return out;
}

/** guests.json 의 ready 전부 + 목록에 없는 폴더 */
export function checkAll({ root = GUEST_ROOT, sheets = SHEET_ROOT } = {}) {
  const res = { ready: [], guests: [], errors: [], warnings: [] };
  let m;
  try { m = JSON.parse(fs.readFileSync(path.join(root, 'guests.json'), 'utf8')); } catch (e) { res.errors.push(`guests.json 을 읽지 못함: ${e.message}`); return res; }
  if (!Array.isArray(m.ready)) { res.errors.push('guests.json 의 ready 가 배열이 아님'); return res; }
  res.ready = m.ready;
  if (new Set(m.ready).size !== m.ready.length) res.errors.push('ready 에 같은 손님이 두 번 있음');
  res.guests = [...new Set(m.ready)].map((id) => checkGuest(id, { root, sheets }));
  for (const d of fs.readdirSync(root, { withFileTypes: true })) {
    if (d.isDirectory() && !m.ready.includes(d.name)) res.warnings.push(`${d.name}/ 폴더가 있지만 ready 목록에 없어 게임이 읽지 않는다`);
  }
  return res;
}

const failed = (r) => r.errors.length > 0 || (r.guests || []).some((g) => g.errors.length);

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), json = args.includes('--json'), ids = args.filter((a) => !a.startsWith('--'));
  const r = ids.length ? { ready: null, guests: ids.map((id) => checkGuest(id)), errors: [], warnings: [] } : checkAll();
  if (json) console.log(JSON.stringify(r, null, 2));
  else {
    if (r.ready && !r.ready.length && !r.errors.length) console.log('손님 파츠: 반입된 손님 없음 (guests.json ready 비어 있음) → 게임은 지금 손님 그림 그대로');
    for (const m of r.errors) console.log(`  ✗ ${m}`);
    for (const m of r.warnings) console.log(`  ! ${m}`);
    for (const g of r.guests) {
      const def = GUEST_SHEET_BY_ID[g.id];
      console.log(`${def ? `${def.sheet} ${def.name}` : '?'} (${g.id}) — 파츠 ${Object.keys(g.parts).length}개 ${Object.entries(g.parts).map(([n, p]) => `${n} ${p.w}x${p.h}`).join(' · ')}`);
      for (const m of g.errors) console.log(`  ✗ ${m}`);
      for (const m of g.warnings) console.log(`  ! ${m}`);
    }
    if (r.guests.length) {
      console.log('  눈으로 확인 (게임 화면 · 도감에서):');
      GUEST_VISUAL_CHECKS.forEach((c) => console.log(`   □ ${c}`));
    }
    console.log(failed(r) ? '반입 불가: ✗ 항목을 고친다' : '자동 검사 통과');
  }
  process.exit(failed(r) ? 1 : 0);
}
