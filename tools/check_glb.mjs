#!/usr/bin/env node
// GLB 반입 검사: 저장소에 넣기 전에 용량 · 삼각형 수 · 리깅(본) · 클립 · 압축 방식 · 텍스처 크기 · 재질(금속 · 광택)을 본다.
//   node tools/check_glb.mjs <파일.glb> [--slot pet_cat_milk | intro | town_<소품> | cattower] [--json]
//   node tools/check_glb.mjs --all   저장소 www/assets/models/*.glb 전부 → 모바일 에셋 예산표, GitHub Actions 에서는 예산 초과를 경고(::warning) 줄로 (npm test 가 돌린다)
// 검수 기준 전체(눈으로 보는 항목 포함)는 docs/3D_PROPS.md "검수 기준". 눈으로 볼 그림은 tools/glb_preview.mjs 로 뽑는다.
// 종료 코드 1 = 반입 불가 (CI 10 MB 제한 초과, GLB 가 아님, 읽을 수 없는 압축 방식, 파일명 규칙 위반)
// 경고만 있으면 0 (모바일 에셋 예산 초과 등). 의존성 없이 GLB 의 JSON 청크만 읽는다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOWN_PROPS, TOWN_BASE, TOWN_SHAPES, TOWN_GROUND_GLB, TOWN_HAMLET_GLB, TOWN_PROP_RESERVED, townPropSlot, townPropFile } from '../www/js/data/town_content.js';
import { townIntakeBlock } from '../www/js/game/town_props.js';

const MB = 1024 * 1024;
export const BUDGET = {
  hardBytes: 10 * MB,  // CI(.github/scripts/repo-guard.sh)가 막는 크기
  bytes: 5 * MB,       // 모바일 로딩 권장
  tris: 50000,         // 교감 탭 한 마리 권장 (폰 GPU · 메모리)
  trisHard: 300000,    // 이보다 많으면 실기기에서 프레임이 무너진다: 감축본을 다시 받는다
  texture: 2048,       // 한 변 (권장 1024)
};
// 슬롯 → 파일명 (www/assets/models/). 교감 탭 털색(data/coats.js) + 인트로(ui/intro.js INTRO_SLOT)
export const SLOT_FILES = {
  pet_cat: 'pet_cat.glb', pet_cat_milk: 'pet_cat_milk.glb', pet_cat_calico: 'pet_cat_calico.glb', pet_cat_choco: 'pet_cat_choco.glb', pet_cat_grey: 'pet_cat_grey.glb',
  intro: 'intro_cat.glb',
  // 마을 구역 소품(data/town_content.js): town_<id> → town_<id>.glb
  ...Object.fromEntries(Object.keys(TOWN_PROPS).map((id) => [townPropSlot(id), townPropFile(id)])),
  // 마을 구역 바닥 교체(TOWN_BASE, 예: town_farm_wheat 밀밭 플롯)
  ...Object.fromEntries(Object.keys(TOWN_BASE).map((id) => [townPropSlot(id), townPropFile(id)])),
  // 마을 모양 교체(TOWN_SHAPES: 가로수 · 빵 가로등 — 마을이 되풀이해 그리는 코드 도형)
  ...Object.fromEntries(Object.keys(TOWN_SHAPES).map((id) => [townPropSlot(id), townPropFile(id)])),
  // 마을 지면 장식(TOWN_GROUND_GLB: 자갈 돌길 조각 · 들풀 꽃 패치 · 둥근 꽃밭 — 잔디 위 빈 자리에 복제, 코드 대체 없음)
  ...Object.fromEntries(Object.keys(TOWN_GROUND_GLB).map((id) => [townPropSlot(id), townPropFile(id)])),
  // 마을 밖 이웃 동네(TOWN_HAMLET_GLB — 둘레 나무줄 바깥 동 · 서쪽 들판, 지면 장식과 같은 복제 방식)
  ...Object.fromEntries(Object.keys(TOWN_HAMLET_GLB).map((id) => [townPropSlot(id), townPropFile(id)])),
  // 마을 예약 슬롯(TOWN_PROP_RESERVED: 다운로드됐거나 만드는 중인 Tripo 소품 — 파일이 오면 바로 검사)
  ...Object.fromEntries(Object.keys(TOWN_PROP_RESERVED).map((id) => [townPropSlot(id), townPropFile(id)])),
};
/**
 * 모바일 에셋 예산: 장면별 GLB 한 개 상한 (저사양 가로 화면 1280×720 기준). 넘으면 경고(CI 경고 줄), 막지는 않는다.
 * 막는 것은 위 BUDGET.hardBytes(10 MB) · trisHard(30만) 뿐. Codex PR #44 docs/mobile-asset-budget/budget.json 과 같은 값이고
 * 기준은 이 코드다(AGENTS.md 3.3, 다르면 이슈). mb: 용량 MiB · tris: 삼각형 · edge: 텍스처 긴 변 · calls: 프리미티브(한 번 그릴 때 호출) 수
 * frameTris · frameCalls: 그 장면 한 화면 합계 목표(실기기 renderer.info 로 잰다 — 이 검사기는 파일 하나만 본다).
 */
export const SCENE_BUDGET = {
  main:  { name: '메인 2.5D', mb: 2, tris: 12000, edge: 1024, calls: 4, frameTris: 40000,  frameCalls: 60 }, // props.json 가구 · 캣타워 (한 번 구워 스프라이트로)
  town:  { name: '탑뷰 마을', mb: 2, tris: 8000,  edge: 1024, calls: 3, frameTris: 120000, frameCalls: 80 }, // 마을 소품 하나 (바닥 · 모양 교체는 자기 tris · mb · calls)
  pet:   { name: '교감 3D',   mb: 5, tris: 50000, edge: 2048, calls: 8, frameTris: 80000,  frameCalls: 45 }, // 털색 고양이 한 마리
  intro: { name: '인트로 3D', mb: 5, tris: 50000, edge: 2048, calls: 8, frameTris: 100000, frameCalls: 55 },
};
/** 슬롯 → 장면: town_* 마을 · pet_cat* 교감 · intro 인트로 · 나머지(props.json 가구 · 캣타워, 모르는 이름) 메인(가장 엄격) */
export const sceneOf = (slot) => { const s = String(slot ?? ''); return s.startsWith('town_') ? 'town' : s.startsWith('pet_cat') ? 'pet' : s === 'intro' ? 'intro' : 'main'; };
/** 슬롯 하나의 예산: 장면 예산 + 마을 바닥 교체(TOWN_BASE) · 모양 교체(TOWN_SHAPES)의 tris · mb · calls */
export function slotBudget(slot) {
  const scene = sceneOf(slot), id = String(slot ?? '').replace(/^town_/, '');
  const own = scene === 'town' ? TOWN_BASE[id] || TOWN_SHAPES[id] : null;
  const b = { scene, ...SCENE_BUDGET[scene] };
  if (own) { for (const k of ['mb', 'tris', 'calls']) if (own[k] != null) b[k] = own[k]; b.kind = TOWN_BASE[id] ? '바닥 교체' : '모양 교체'; }
  return b;
}
export const TOWN_TRIS = SCENE_BUDGET.town.tris; // 마을 소품 하나 권장 삼각형 (한 화면에 소품 36개 + 기본 건물)
/** 마을 슬롯의 권장 삼각형: 바닥 · 모양 교체 슬롯은 자기 tris, 소품은 TOWN_TRIS */
export const townTris = (slot) => slotBudget(String(slot).startsWith('town_') ? slot : `town_${slot}`).tris;
/** 마을 바닥 · 모양 교체 슬롯의 권장 용량(MB). 소품은 null (마을 장면 예산 2 MB) */
export const townMB = (slot) => { const id = String(slot).replace(/^town_/, ''); return TOWN_BASE[id]?.mb ?? TOWN_SHAPES[id]?.mb ?? null; };
const MODELS_DIR = fileURLToPath(new URL('../www/assets/models/', import.meta.url));
/** www/assets/models/props.json 의 props (메인 가구 · 캣타워 · 털색 · 인트로 슬롯 → 파일) */
export function propsManifest() {
  try { return JSON.parse(fs.readFileSync(path.join(MODELS_DIR, 'props.json'), 'utf8')).props || {}; } catch { return {}; }
}
/** 파일 이름 → 슬롯: SLOT_FILES, 없으면 props.json 에 그 파일로 등록된 id (캣타워 등 메인 소품). 모르면 null */
export function slotOfFile(file) {
  const base = path.basename(file), props = propsManifest();
  return Object.keys(SLOT_FILES).find((k) => SLOT_FILES[k] === base) || Object.keys(props).find((k) => props[k]?.file === base) || null;
}
// 마을 소품 슬롯에서 사람이 눈으로 확인할 것
export const TOWN_VISUAL_CHECKS = [
  '마을 말투: 둥근 모서리 · 단순한 덩어리 · 마을과 같은 따뜻한 색 (파스텔 톤은 아이콘에만, 사실적 질감 · 글자 · 로고 없음)',
  '바닥이 평평하고 원점(바닥 가운데)에 서 있다 · 앞(+Z)이 큰길 쪽',
  '무광 · 쇠맛 없음: 금속 · 플라스틱 광택, 3D 프린터 출력물 느낌(층 줄무늬 · 단색 플라스틱 덩어리)이면 탈락. 발광은 등불 · 전구 · 화덕 불에만',
  '위에서 55° 로 내려다봤을 때 무엇인지 알아볼 수 있다 (glb_preview 3/4 그림)',
  '매끈한 메시 · 텍스처: 부드러운 곡면. 각진 로우폴리 면 · 깨진 곡면 · 얼룩진 텍스처면 탈락',
  '동물 장식(간판 고양이 · 고양이 동상 등)이 있으면 작은 점눈 · 작은 동공 (큰 눈알 탈락), 검은 고양이는 눈동자가 털 위에서 또렷이 보인다',
  '조각이 몸통에 붙어 있다: 떠 있거나 따로 떨어진 조각(발바닥 · 손잡이 · 장식) 없음 (check_glb 가 떨어진 작은 조각 수를 센다)',
];
const TOWN_MANIFEST_FILE = new URL('../www/assets/models/town.json', import.meta.url);
/** www/assets/models/town.json (마을 3D 슬롯 반입 목록) */
export function townManifest() {
  try { return JSON.parse(fs.readFileSync(TOWN_MANIFEST_FILE, 'utf8')); } catch { return {}; }
}
/** town.json 의 rejected: 지금 판이 검수에서 탈락한 슬롯 id → 이유. 그 슬롯은 반입하지 않는다 */
export const townRejected = () => townManifest().rejected || {};
/** town.json 의 recheck: 예전 판이 탈락해서 다시 만든 슬롯 id → { rev, was, passed } */
export const townRecheck = () => townManifest().recheck || {};

/**
 * 떨어진 작은 조각: 위치가 같은 꼭짓점을 이어 삼각형 덩어리를 센다(프리미티브마다). 전체 삼각형의 2% 미만인 덩어리를 "작은 조각"으로 본다.
 * meshopt 로 압축된 버퍼는 풀지 않는다(검사 안 함 → checked false). 받은 원본(압축 전)에 돌린다.
 */
export function meshIslands(g, bin) {
  const out = { checked: false, pieces: 0, small: 0, smallTris: 0, tris: 0 };
  if ((g.bufferViews || []).some((bv) => bv.extensions?.EXT_meshopt_compression)) return { ...out, skipped: 'meshopt 압축' };
  const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, N = { SCALAR: 1, VEC3: 3 };
  const reader = (acc) => {
    const bv = g.bufferViews?.[acc.bufferView];
    if (!bv || acc.sparse || (bv.buffer || 0) !== 0) return null;
    const cs = SIZE[acc.componentType], nc = N[acc.type], stride = bv.byteStride || cs * nc, off = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    if (!cs || !nc || off + stride * (acc.count - 1) + cs * nc > bin.length) return null;
    const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    const get = { 5120: (o) => dv.getInt8(o), 5121: (o) => dv.getUint8(o), 5122: (o) => dv.getInt16(o, true), 5123: (o) => dv.getUint16(o, true), 5125: (o) => dv.getUint32(o, true), 5126: (o) => dv.getFloat32(o, true) }[acc.componentType];
    return (i, c = 0) => get(off + i * stride + c * cs);
  };
  const groups = [];
  for (const m of g.meshes || []) for (const p of m.primitives || []) {
    if ((p.mode ?? 4) !== 4) continue;
    const pa = g.accessors?.[p.attributes?.POSITION]; if (!pa) continue;
    const pos = reader(pa), idx = p.indices != null ? reader(g.accessors[p.indices]) : null;
    if (!pos || (p.indices != null && !idx)) return { ...out, skipped: '읽을 수 없는 버퍼' };
    const n = p.indices != null ? g.accessors[p.indices].count : pa.count;
    const weld = new Map(), id = new Int32Array(pa.count);
    for (let i = 0; i < pa.count; i++) {
      const k = `${pos(i, 0).toFixed(5)},${pos(i, 1).toFixed(5)},${pos(i, 2).toFixed(5)}`;
      if (!weld.has(k)) weld.set(k, weld.size);
      id[i] = weld.get(k);
    }
    const parent = Int32Array.from({ length: weld.size }, (_, i) => i);
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const tri = (t, c) => id[idx ? idx(t * 3 + c) : t * 3 + c];
    for (let t = 0; t < n / 3; t++) { const a = find(tri(t, 0)); parent[find(tri(t, 1))] = a; parent[find(tri(t, 2))] = a; }
    const count = new Map();
    for (let t = 0; t < n / 3; t++) { const r = find(tri(t, 0)); count.set(r, (count.get(r) || 0) + 1); }
    groups.push(...count.values());
  }
  const tris = groups.reduce((a, b) => a + b, 0), small = groups.filter((c) => c < tris * 0.02);
  return { checked: true, pieces: groups.length, small: small.length, smallTris: small.reduce((a, b) => a + b, 0), tris };
}
// 고양이 모델 슬롯에서 사람이 눈으로 확인할 것 (자동 검사로는 못 본다)
export const VISUAL_CHECKS = [
  '작은 점눈 · 작은 동공 (큰 눈알 · 반짝이 눈 금지)',
  '검은 고양이는 털 위에서 동공(눈)이 또렷이 보인다',
  '얼굴에 얼룩 · 번짐 · 텍스처 이음새가 없다 (입 · 코 · 볼 주변)',
  '매끈한 무광 텍스처 (금속 · 플라스틱 광택 · AI 특유의 질감 없음)',
  '머리가 몸보다 큰 아기 비율, 귀 · 꼬리 끝이 뭉개지지 않았다',
];
const SUPPORTED_EXT = new Set(['EXT_meshopt_compression', 'KHR_mesh_quantization', 'KHR_materials_unlit', 'KHR_texture_transform', 'KHR_materials_emissive_strength', 'EXT_texture_webp']);

function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return [buf.readUInt32BE(16), buf.readUInt32BE(20)]; // PNG
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) { // JPEG: SOFn 마커를 찾는다
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
      i += 2 + len;
    }
  }
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') { // WebP (VP8/VP8L/VP8X)
    const f = buf.toString('ascii', 12, 16);
    if (f === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
    if (f === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    if (f === 'VP8L') { const b = buf.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)]; }
  }
  return null;
}

export function inspectGLB(file, { slot, manifest } = {}) {
  const errors = [], warnings = [];
  const buf = fs.readFileSync(file);
  const info = { file: path.basename(file), bytes: buf.length };
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) return { info, errors: ['GLB 가 아님 (magic glTF 없음)'], warnings };
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) return { info, errors: ['첫 청크가 JSON 이 아님'], warnings };
  const g = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binStart = 20 + jsonLen + 8, bin = buf.subarray(binStart, binStart + (buf.length > binStart ? buf.readUInt32LE(20 + jsonLen) : 0));

  // 삼각형 수
  let tris = 0, prims = 0, normals = 0, vcolors = 0;
  for (const m of g.meshes || []) for (const p of m.primitives || []) {
    prims++;
    if (p.attributes?.NORMAL != null) normals++;
    if (p.attributes?.COLOR_0 != null) vcolors++;
    const mode = p.mode ?? 4;
    const n = p.indices != null ? g.accessors[p.indices].count : g.accessors[p.attributes.POSITION]?.count || 0;
    tris += mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0;
  }
  const nodes = g.nodes || [];
  const joints = new Set((g.skins || []).flatMap((s) => s.joints || []));
  const boneNames = [...joints].map((i) => nodes[i]?.name || `#${i}`);
  const has = (re, not) => boneNames.find((n) => re.test(n) && !(not && not.test(n)));
  const bones = {
    head: has(/head/i, /end|top/i), neck: has(/neck/i),
    earL: has(/ear.*(l|left)\b|(^|[._ ])l[._ ]?ear|left.?ear/i), earR: has(/ear.*(r|right)\b|(^|[._ ])r[._ ]?ear|right.?ear/i),
    tail: boneNames.filter((n) => /tail/i.test(n)).length,
  };
  const morphs = [...new Set((g.meshes || []).flatMap((m) => m.extras?.targetNames || []))];
  const textures = (g.images || []).map((im) => {
    if (im.bufferView == null) return { uri: im.uri, size: null };
    const bv = g.bufferViews[im.bufferView];
    return { mime: im.mimeType, size: imageSize(bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)) };
  });
  Object.assign(info, {
    mb: +(buf.length / MB).toFixed(2), tris: Math.round(tris), primitives: prims, meshes: (g.meshes || []).length,
    skins: (g.skins || []).length, joints: joints.size, bones, animations: (g.animations || []).map((a) => a.name || '(이름 없음)'),
    morphs, textures, extensions: g.extensionsUsed || [], required: g.extensionsRequired || [],
  });

  // 반입 불가
  if (buf.length > BUDGET.hardBytes) errors.push(`용량 ${info.mb} MB > 10 MB (CI 가 막는다): 감축 + meshopt 압축본을 다시 만든다`);
  if (tris > BUDGET.trisHard) errors.push(`삼각형 ${info.tris.toLocaleString()} > ${BUDGET.trisHard.toLocaleString()}: 폰에서 돌릴 수 없다 (${String(slot || '').startsWith('town_')
    ? `Tripo 원본 그대로다: 리토폴로지로 ${townTris(slot).toLocaleString()}면(삼각형) 이하 = 쿼드 ${Math.floor(townTris(slot) / 2).toLocaleString()} 이하 · 텍스처 1024 · meshopt 압축본을 다시 받는다, 원본은 저장소 밖(Drive)에 둔다`
    : 'Tripo 스마트 메시 · 감축본 필요'})`);
  for (const e of info.required) if (!SUPPORTED_EXT.has(e)) errors.push(`읽을 수 없는 필수 확장 ${e}${e === 'KHR_draco_mesh_compression' ? ' (Draco 대신 meshopt 로 압축)' : ''}`);
  for (const e of (g.images || []).filter((i) => i.uri && !i.uri.startsWith('data:'))) errors.push(`외부 텍스처 파일 참조 ${e.uri}: 한 파일(GLB)에 넣어서 내보낸다`);
  const slotFile = slot ? SLOT_FILES[slot] ?? propsManifest()[slot]?.file : null; // props.json 의 메인 소품(캣타워 등)도 슬롯
  if (slot && !slotFile) errors.push(`알 수 없는 슬롯 ${slot} (${Object.keys(SLOT_FILES).join(' · ')} · props.json 의 메인 소품)`);
  else if (slot && info.file !== slotFile) errors.push(`파일명은 ${slotFile} 여야 한다 (지금 ${info.file})`);

  // 재질: 금속 · 광택 (쇠맛 금지, 매끈한 무광). glTF 기본값은 metallic 1 · roughness 1 이다
  const mats = (g.materials || []).map((m, i) => {
    const pbr = m.pbrMetallicRoughness || {};
    return {
      name: m.name || `#${i}`, metal: pbr.metallicFactor ?? 1, rough: pbr.roughnessFactor ?? 1, mrTex: pbr.metallicRoughnessTexture != null,
      gloss: Object.keys(m.extensions || {}).filter((e) => /clearcoat|specular|sheen|iridescence|transmission/i.test(e)),
      emissive: (m.emissiveFactor || [0, 0, 0]).some((v) => v > 0.05),
    };
  });
  info.materials = mats.length;
  for (const m of mats) {
    if (!m.mrTex && m.metal >= 0.5) errors.push(`재질 ${m.name}: 금속(metallic ${m.metal}) — 쇠맛 금지, metallic 0 으로 다시 내보낸다`);
    else if (!m.mrTex && m.metal > 0.15) warnings.push(`재질 ${m.name}: metallic ${m.metal} — 0 권장 (쇠맛)`);
    else if (m.mrTex && m.metal > 0.15) warnings.push(`재질 ${m.name}: metallicRoughness 텍스처 × metallic ${m.metal} — 미리보기(glb_preview)로 금속 느낌이 없는지 확인`);
    if (!m.mrTex && m.rough < 0.35) warnings.push(`재질 ${m.name}: roughness ${m.rough} — 번들거림, 0.6 이상 권장 (무광)`);
    if (m.gloss.length) warnings.push(`재질 ${m.name}: 광택 확장 ${m.gloss.join(', ')} — 무광 톤과 안 맞는다`);
    if (m.emissive) warnings.push(`재질 ${m.name}: 발광(emissive) — 낮밤 조명과 따로 논다`);
  }
  const fslot = slot || slotOfFile(file); // --slot 없이 돌려도 파일 이름으로 슬롯을 안다(마을 소품에 '리깅 없음' 경고가 붙던 것)
  const town = fslot?.startsWith('town_');
  const mainProp = fslot && sceneOf(fslot) === 'main'; // props.json 가구 · 캣타워: 리깅 · 고양이 눈 검수 대상이 아니다 (검수는 docs/3D_PROPS.md "소품 검수")
  if (fslot && !mainProp) info.visualChecks = town ? TOWN_VISUAL_CHECKS : VISUAL_CHECKS;
  if (town) { // 반입 문지기(게임 로더와 같은 함수): 탈락 · 재생성본 검수 통과 기록 전이면 막는다
    const man = manifest || townManifest(), id = fslot.replace(/^town_/, ''), block = townIntakeBlock(man, id), re = man.recheck?.[id];
    if (block && man.rejected?.[id]) errors.push(`탈락한 슬롯 ${fslot}: ${man.rejected[id]} — 다시 만든 모델은 www/assets/models/town.json 의 rejected 에서 recheck 로 옮기고(판 번호 · 예전 탈락 이유), 소품 검수를 통과하면 passed 를 적은 뒤 반입`);
    else if (block) errors.push(`재생성본 검수 전 ${fslot}: ${block} — 소품 검수 7항목(특히 예전 탈락 이유)을 확인하고 town.json recheck.${id}.passed 에 판 · 날짜 · 확인한 사람을 적은 뒤 반입`);
    const rsv = TOWN_PROP_RESERVED[id];
    // 요청 사양: 쿼드 수를 정해 요청했거나 전달받은 슬롯은 그보다 크면 반입 불가(예산 경고가 아니다) — 덜 줄인 원본 · 다른 파일이 섞여 들어오지 않게
    if (rsv?.quads && tris > rsv.quads * 2) errors.push(`요청한 감축본이 아님: 삼각형 ${info.tris.toLocaleString()} > 쿼드 ${rsv.quads.toLocaleString()}(삼각형 ${(rsv.quads * 2).toLocaleString()}) — ${rsv.name} 은 쿼드 ${rsv.quads.toLocaleString()} 판으로 요청 · 전달받았다, 그 판을 다시 받는다`);
    if (rsv) warnings.push(`예약 슬롯 ${fslot}(${rsv.name}): 아직 마을에 그리지 않는다 — 반입하면 data/town_content.js 의 TOWN_PROP_RESERVED 에서 TOWN_PROPS 로 옮기고(자리 · 단계 · 힌트 · 코드 도형) town.json ready 에 넣는다`);
    if (rsv?.noText) warnings.push(`글자 없는 간판만 반입 (${rsv.name}): 예전 판이 글자 오류로 탈락했다 — glb_preview 로 간판 · 몸통에 글자가 하나도 없는지 보고 town.json recheck.${id}.passed 를 적는다`);
    if (block) { /* 위에서 막음 */ } else if (re) warnings.push(`예전 판 탈락 이력 (${[].concat(re.was || []).join(' · ')}): 이 파일이 검수를 통과한 rev ${re.rev} 인지 확인 — 같은 파일명이라 예전 파일이 다시 들어와도 모른다`);
  }
  info.islands = meshIslands(g, bin);
  if (town && info.islands.small) warnings.push(`떨어진 작은 조각 ${info.islands.small}개 (삼각형 ${info.islands.smallTris.toLocaleString()} / ${info.islands.tris.toLocaleString()}): 몸통에 붙었는지 눈으로 확인 — 떠 있거나 빠진 조각(예: 벤치 발바닥)은 붙이거나 지우고 다시 받는다`);
  // 부드러운 메시 · 3D 프린터 느낌: 법선이 없으면 면마다 각져 보이고, 텍스처 · 꼭짓점 색이 없으면 단색 플라스틱 덩어리(출력물)처럼 보인다
  if (town && prims && normals < prims) warnings.push(`법선(NORMAL) 없는 프리미티브 ${prims - normals}/${prims}: 면이 각지게 보인다 — 부드러운 법선(smooth normals)으로 다시 내보낸다`);
  if (town && prims && !textures.length && !vcolors) warnings.push('텍스처 · 꼭짓점 색 없음: 단색 플라스틱 덩어리(3D 프린터 출력물) 느낌 — Tripo 텍스처 포함으로 다시 내보낸다');
  if (!/^[a-z0-9_]+\.glb$/.test(info.file)) errors.push('파일명은 소문자 snake_case (공백 · 한글 · 대문자 금지)');

  // 모바일 에셋 예산 (장면별 한 모델 상한 SCENE_BUDGET, docs/3D_PROPS.md "모바일 에셋 예산") — 넘으면 경고. 10 MB · 30만 삼각형은 위에서 반입 불가
  const bslot = slot || slotOfFile(file), bud = slotBudget(bslot), label = `${bud.name}${bud.kind ? ` ${bud.kind}` : ''} 예산`, over = [];
  info.budget = { slot: bslot || null, ...bud };
  if (!bslot) warnings.push('슬롯을 몰라 가장 엄격한 메인 2.5D 예산으로 봤다 — 반입할 슬롯을 --slot 으로 주고 다시 검사');
  if (buf.length <= BUDGET.hardBytes && buf.length > bud.mb * MB) over.push(`용량 ${info.mb} MB: ${label} ${bud.mb} MB 이하 권장 (텍스처 ${bud.edge} + meshopt)`);
  if (tris <= BUDGET.trisHard && tris > bud.tris) over.push(`삼각형 ${info.tris.toLocaleString()}: ${label} ${bud.tris.toLocaleString()} 이하 권장${bud.scene === 'town' ? ` (Tripo 리토폴로지는 쿼드 ${Math.floor(bud.tris / 2).toLocaleString()} 이하 — 쿼드 하나 = 삼각형 둘)` : ''}`);
  if (prims > bud.calls) over.push(`프리미티브 ${prims}개: ${label} ${bud.calls}개 이하 권장 (재질 · 메시를 합쳐 그리기 호출을 줄인다)`);
  for (const t of textures) if (t.size && Math.max(...t.size) > bud.edge) over.push(`텍스처 ${t.size.join('×')}: ${label} 한 변 ${bud.edge} 이하`);
  info.budgetWarnings = over;
  warnings.push(...over);
  if (slot === 'intro') { // 인트로는 쓰다듬지 않는다: 클립 하나(손 흔들기 · 대기)면 충분
    if (!info.animations.length) warnings.push('클립 없음: 고양이는 가만히 있고 카메라만 움직인다 (Wave · Idle 클립 권장, props.json 의 clip 으로 지정)');
  } else if (town || mainProp) { /* 마을 소품 · 바닥 · 메인 가구는 리깅이 필요 없다 */ } else if (!info.skins) warnings.push('리깅(skin) 없음: 쓰다듬기 반응(머리 · 귀 · 꼬리)이 몸 전체 흔들림으로만 보인다');
  else {
    if (!bones.head) warnings.push('머리 본을 못 찾음: props.json 의 bones.head 로 이름을 지정');
    if (!bones.earL || !bones.earR) warnings.push('귀 본(L/R)을 못 찾음: 귀 눕힘 반응이 빠진다 (bones.earL / earR 로 지정 가능)');
    if (!bones.tail) warnings.push('꼬리 본을 못 찾음: 꼬리 살랑 반응이 빠진다 (bones.tail 로 지정 가능)');
  }
  if (!info.extensions.includes('EXT_meshopt_compression') && buf.length > 2 * MB) warnings.push('meshopt 압축 안 됨: gltf-transform optimize --compress meshopt 로 더 줄일 수 있다');
  return { info, errors, warnings };
}

/**
 * 저장소 GLB 전부(www/assets/models/*.glb)를 슬롯을 찾아 검사한다 → [{ file, slot, info, errors, warnings }]
 * npm test 가 `--all` 로 돌려 예산표를 찍고, GitHub Actions 에서는 예산 초과를 ::warning 줄(PR 화면 경고)로 낸다.
 */
export function scanModels(dir = MODELS_DIR) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort().map((f) => {
    const slot = slotOfFile(f), r = inspectGLB(path.join(dir, f), slot ? { slot } : {});
    return { file: f, slot, ...r };
  });
}
const ghEsc = (m) => String(m).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes('--all')) {
  const gh = process.env.GITHUB_ACTIONS === 'true', rel = (f) => `www/assets/models/${f}`, rows = scanModels();
  let nErr = 0, nWarn = 0;
  console.log(`모바일 에셋 예산 — www/assets/models/*.glb ${rows.length}개 (장면별 한 모델 상한, 넘으면 경고 · 10 MB/30만 삼각형은 반입 불가)`);
  for (const r of rows) {
    const i = r.info, b = i.budget || {}, edge = Math.max(0, ...(i.textures || []).map((t) => (t.size ? Math.max(...t.size) : 0)));
    console.log(`  ${r.file} · 슬롯 ${r.slot || '?'} · ${b.name}${b.kind ? ` ${b.kind}` : ''}: ${i.mb}/${b.mb} MB · 삼각형 ${i.tris?.toLocaleString()}/${b.tris?.toLocaleString()} · 프리미티브 ${i.primitives}/${b.calls} · 텍스처 ${edge || '-'}/${b.edge}`);
    if (!r.slot) { nWarn++; console.log(gh ? `::warning file=${rel(r.file)},title=모바일 에셋 예산::${ghEsc(`${r.file}: 슬롯에 없는 GLB — www/assets/models/props.json · town.json 에 등록하거나 지운다`)}` : '    ! 슬롯에 없는 GLB'); }
    for (const e of r.errors) { nErr++; console.log(gh ? `::error file=${rel(r.file)},title=GLB 반입 불가::${ghEsc(`${r.file}: ${e}`)}` : `    ✗ ${e}`); }
    for (const w of i.budgetWarnings || []) { nWarn++; console.log(gh ? `::warning file=${rel(r.file)},title=모바일 에셋 예산::${ghEsc(`${r.file}: ${w}`)}` : `    ! ${w}`); }
  }
  console.log(`${nErr ? 'FAIL' : 'PASS'} 반입 불가 ${nErr} · 예산 경고 ${nWarn}${nWarn ? ' (막지 않음, 감축본으로 바꾸면 사라진다)' : ''}`);
  // process.exit() 은 파이프로 나가는 stdout 이 다 비워지기 전에 끝낼 수 있다(CI 에서 ::warning 줄이 중간에 잘린 적 있음, a84132e) → 종료 코드만 정하고 자연스럽게 끝낸다
  process.exitCode = nErr ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}` && !process.argv.includes('--all')) {
  const args = process.argv.slice(2), json = args.includes('--json');
  const si = args.indexOf('--slot'), slot = si >= 0 ? args[si + 1] : undefined;
  const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--slot');
  if (!file) { console.error('사용법: node tools/check_glb.mjs <파일.glb> [--slot pet_cat_milk | intro | town_<소품>] [--json]'); process.exit(2); }
  const r = inspectGLB(file, { slot });
  if (json) console.log(JSON.stringify(r, null, 1));
  else {
    const i = r.info;
    console.log(`${i.file}: ${i.mb ?? (i.bytes / MB).toFixed(2)} MB · 삼각형 ${i.tris?.toLocaleString?.() ?? '?'} · 메시 ${i.meshes ?? '?'} · 본 ${i.joints ?? 0} · 클립 ${(i.animations || []).length}${i.animations?.length ? ` (${i.animations.join(', ')})` : ''}`);
    if (i.bones) console.log(`  본 매칭: 머리 ${i.bones.head || '-'} · 목 ${i.bones.neck || '-'} · 귀 ${i.bones.earL || '-'}/${i.bones.earR || '-'} · 꼬리 ${i.bones.tail}개${i.morphs?.length ? ` · 모프 ${i.morphs.join(', ')}` : ''}`);
    if (i.textures?.length) console.log(`  텍스처: ${i.textures.map((t) => (t.size ? t.size.join('×') : '?')).join(', ')}${i.extensions?.length ? ` · 확장 ${i.extensions.join(', ')}` : ''}`);
    for (const e of r.errors) console.log('  ✗ ' + e);
    for (const w of r.warnings) console.log('  ! ' + w);
    if (i.visualChecks) {
      console.log(`  눈으로 확인 (node tools/glb_preview.mjs ${process.argv[2]} → 앞 · 3/4 · 얼굴 확대 그림):`);
      for (const v of i.visualChecks) console.log('  □ ' + v);
    }
    console.log(r.errors.length ? '반입 불가' : r.warnings.length ? '반입 가능 (권장 사항 확인)' : '반입 가능');
  }
  process.exitCode = r.errors.length ? 1 : 0; // 위와 같은 까닭(stdout 을 다 내보낸 뒤 끝냄)
}
