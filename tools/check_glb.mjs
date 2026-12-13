#!/usr/bin/env node
// GLB 반입 검사: 저장소에 넣기 전에 용량 · 삼각형 수 · 리깅(본) · 클립 · 압축 방식 · 텍스처 크기를 본다.
//   node tools/check_glb.mjs <파일.glb> [--slot pet_cat_milk] [--json]
// 종료 코드 1 = 반입 불가 (CI 10 MB 제한 초과, GLB 가 아님, 읽을 수 없는 압축 방식, 파일명 규칙 위반)
// 경고만 있으면 0 (권장 예산 초과 등). 의존성 없이 GLB 의 JSON 청크만 읽는다.
import fs from 'node:fs';
import path from 'node:path';

const MB = 1024 * 1024;
export const BUDGET = {
  hardBytes: 10 * MB,  // CI(.github/scripts/repo-guard.sh)가 막는 크기
  bytes: 5 * MB,       // 모바일 로딩 권장
  tris: 50000,         // 교감 탭 한 마리 권장 (폰 GPU · 메모리)
  trisHard: 300000,    // 이보다 많으면 실기기에서 프레임이 무너진다: 감축본을 다시 받는다
  texture: 2048,       // 한 변 (권장 1024)
};
const COAT_SLOTS = ['pet_cat', 'pet_cat_milk', 'pet_cat_calico', 'pet_cat_choco'];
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

export function inspectGLB(file, { slot } = {}) {
  const errors = [], warnings = [];
  const buf = fs.readFileSync(file);
  const info = { file: path.basename(file), bytes: buf.length };
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) return { info, errors: ['GLB 가 아님 (magic glTF 없음)'], warnings };
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) return { info, errors: ['첫 청크가 JSON 이 아님'], warnings };
  const g = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binStart = 20 + jsonLen + 8, bin = buf.subarray(binStart, binStart + (buf.length > binStart ? buf.readUInt32LE(20 + jsonLen) : 0));

  // 삼각형 수
  let tris = 0, prims = 0;
  for (const m of g.meshes || []) for (const p of m.primitives || []) {
    prims++;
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
  if (tris > BUDGET.trisHard) errors.push(`삼각형 ${info.tris.toLocaleString()} > ${BUDGET.trisHard.toLocaleString()}: 폰에서 돌릴 수 없다 (Tripo 스마트 메시 · 감축본 필요)`);
  for (const e of info.required) if (!SUPPORTED_EXT.has(e)) errors.push(`읽을 수 없는 필수 확장 ${e}${e === 'KHR_draco_mesh_compression' ? ' (Draco 대신 meshopt 로 압축)' : ''}`);
  for (const e of (g.images || []).filter((i) => i.uri && !i.uri.startsWith('data:'))) errors.push(`외부 텍스처 파일 참조 ${e.uri}: 한 파일(GLB)에 넣어서 내보낸다`);
  if (slot && !COAT_SLOTS.includes(slot)) errors.push(`알 수 없는 슬롯 ${slot} (${COAT_SLOTS.join(' · ')})`);
  if (slot && info.file !== `${slot}.glb`) errors.push(`파일명은 ${slot}.glb 여야 한다 (지금 ${info.file})`);
  if (!/^[a-z0-9_]+\.glb$/.test(info.file)) errors.push('파일명은 소문자 snake_case (공백 · 한글 · 대문자 금지)');

  // 경고 (권장)
  if (buf.length <= BUDGET.hardBytes && buf.length > BUDGET.bytes) warnings.push(`용량 ${info.mb} MB: 5 MB 이하 권장`);
  if (tris <= BUDGET.trisHard && tris > BUDGET.tris) warnings.push(`삼각형 ${info.tris.toLocaleString()}: ${BUDGET.tris.toLocaleString()} 이하 권장`);
  for (const t of textures) if (t.size && Math.max(...t.size) > BUDGET.texture) warnings.push(`텍스처 ${t.size.join('×')}: 한 변 ${BUDGET.texture} 이하 (1024 권장)`);
  if (!info.skins) warnings.push('리깅(skin) 없음: 쓰다듬기 반응(머리 · 귀 · 꼬리)이 몸 전체 흔들림으로만 보인다');
  else {
    if (!bones.head) warnings.push('머리 본을 못 찾음: props.json 의 bones.head 로 이름을 지정');
    if (!bones.earL || !bones.earR) warnings.push('귀 본(L/R)을 못 찾음: 귀 눕힘 반응이 빠진다 (bones.earL / earR 로 지정 가능)');
    if (!bones.tail) warnings.push('꼬리 본을 못 찾음: 꼬리 살랑 반응이 빠진다 (bones.tail 로 지정 가능)');
  }
  if (!info.extensions.includes('EXT_meshopt_compression') && buf.length > 2 * MB) warnings.push('meshopt 압축 안 됨: gltf-transform optimize --compress meshopt 로 더 줄일 수 있다');
  return { info, errors, warnings };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), json = args.includes('--json');
  const si = args.indexOf('--slot'), slot = si >= 0 ? args[si + 1] : undefined;
  const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--slot');
  if (!file) { console.error('사용법: node tools/check_glb.mjs <파일.glb> [--slot pet_cat_milk] [--json]'); process.exit(2); }
  const r = inspectGLB(file, { slot });
  if (json) console.log(JSON.stringify(r, null, 1));
  else {
    const i = r.info;
    console.log(`${i.file}: ${i.mb ?? (i.bytes / MB).toFixed(2)} MB · 삼각형 ${i.tris?.toLocaleString?.() ?? '?'} · 메시 ${i.meshes ?? '?'} · 본 ${i.joints ?? 0} · 클립 ${(i.animations || []).length}${i.animations?.length ? ` (${i.animations.join(', ')})` : ''}`);
    if (i.bones) console.log(`  본 매칭: 머리 ${i.bones.head || '-'} · 목 ${i.bones.neck || '-'} · 귀 ${i.bones.earL || '-'}/${i.bones.earR || '-'} · 꼬리 ${i.bones.tail}개${i.morphs?.length ? ` · 모프 ${i.morphs.join(', ')}` : ''}`);
    if (i.textures?.length) console.log(`  텍스처: ${i.textures.map((t) => (t.size ? t.size.join('×') : '?')).join(', ')}${i.extensions?.length ? ` · 확장 ${i.extensions.join(', ')}` : ''}`);
    for (const e of r.errors) console.log('  ✗ ' + e);
    for (const w of r.warnings) console.log('  ! ' + w);
    console.log(r.errors.length ? '반입 불가' : r.warnings.length ? '반입 가능 (권장 사항 확인)' : '반입 가능');
  }
  process.exit(r.errors.length ? 1 : 0);
}
