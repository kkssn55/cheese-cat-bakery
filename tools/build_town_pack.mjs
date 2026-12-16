// 마을 에셋 팩 만들기: node tools/build_town_pack.mjs [--hd hd_dir] [--only id,id [--force 1]]  (--force: --only 로 고른 것은 원본이 그대로여도 다시 만든다)
//   www/assets/models/town_<id>.glb(Drive 원본, 앱 번들에서 빠짐) 또는 HD 원본(hd_dir/town_<id>.glb, Tripo HD)을
//   → pack/town_<id>.glb : 첫 마을 진입 때 받는 팩. 삼각형 ≤ PACK_TRIS · 텍스처 한 변 PACK_TEX(WebP) · meshopt
//   → lite/town_<id>.glb : 앱에 들어가는 소형본(오프라인 · 받기 실패 폴백). 삼각형 ≤ LITE_TRIS · 텍스처 LITE_TEX · 법선 맵 없음
//   → pack/town_pack.json : { schema, version, files: { 이름: { sha256, bytes, src } } } — version 은 파일 해시로 정해져 에셋이 바뀌면 같이 바뀐다
// 필요: npm i (devDependencies @gltf-transform/* · meshoptimizer · sharp)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup, prune, textureCompress, meshopt, join, flatten, quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { PACK_TRIS, PACK_TEX, LITE_TRIS, LITE_TEX, PACK_SCHEMA, PACK_MANIFEST, packFileVersion } from '../www/js/game/town_pack_spec.js';
import os from 'node:os';
import { lightenHyper3D } from './hyper3d_import.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MODELS = path.join(ROOT, 'www/assets/models');
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const hdDir = args.hd ? path.resolve(args.hd) : null;
const only = args.only ? new Set(args.only.split(',')) : null;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const tris = (doc) => { let t = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); t += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; } return t; };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

async function lighten(src, maxTris, tex, { normals = true } = {}) {
  const doc = await io.readBinary(src);
  for (const e of doc.getRoot().listExtensionsUsed()) if (/volume|transmission|ngon/i.test(e.extensionName)) e.dispose();
  await doc.transform(dedup(), flatten(), join(), weld());
  let ratio = Math.min(1, maxTris / tris(doc)), err = 0.002;
  for (let i = 0; i < 10 && tris(doc) > maxTris; i++) {
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: err }));
    ratio = Math.min(1, maxTris / tris(doc)); err *= 2.2;
  }
  // UV 솔기가 많아 일반 단순화가 멈춘 모형(Hyper3D 건물 — tools/hyper3d_import.mjs)은 솔기 너머로도 접는 Permissive 단순화(UV 오차 함께)로 먼저 줄인다
  if (tris(doc) > maxTris * 1.05) permissive(doc, maxTris);
  // 그래도 남는 것(떨어진 조각이 많은 모형, 예: 털 결이 잘게 나뉜 고양이)은 꼭짓점 위치만 보는 sloppy 단순화로 마무리
  if (tris(doc) > maxTris * 1.05) sloppy(doc, maxTris);
  if (!normals) for (const m of doc.getRoot().listMaterials()) m.setNormalTexture(null);
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 82 }));
  await doc.transform(quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  return { bin: Buffer.from(await io.writeBinary(doc)), tris: tris(doc) };
}

function permissive(doc, maxTris) {
  const total = tris(doc);
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const idx = p.getIndices(), pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'); if (!idx || !pos) continue;
    const ia = new Uint32Array(idx.getArray()), n = ia.length / 3, want = Math.floor(Math.min(n, (maxTris * n) / total)) * 3;
    if (want >= ia.length) continue;
    const v = new Float32Array(pos.getCount() * 3); for (let i = 0; i < pos.getCount(); i++) pos.getElement(i, v.subarray(i * 3, i * 3 + 3));
    const t = new Float32Array(pos.getCount() * 2); if (uv) for (let i = 0; i < pos.getCount(); i++) uv.getElement(i, t.subarray(i * 2, i * 2 + 2));
    const [r] = MeshoptSimplifier.simplifyWithAttributes(ia, v, 3, t, 2, [0.5, 0.5], null, want, 1, ['Permissive']);
    idx.setArray(pos.getCount() > 65535 ? r : new Uint16Array(r));
  }
}

async function rebake(buf, tris) {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'h3dpack-')), 'src.glb');
  try { fs.writeFileSync(tmp, buf); return (await lightenHyper3D(tmp, { tris, tex: 512 })).bin; } finally { fs.rmSync(path.dirname(tmp), { recursive: true, force: true }); }
}

function sloppy(doc, maxTris) {
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const idx = p.getIndices(), pos = p.getAttribute('POSITION'); if (!idx || !pos) continue;
    const ia = new Uint32Array(idx.getArray()), n = ia.length / 3, want = Math.floor(Math.min(n, (maxTris * n) / tris(doc))) * 3;
    if (want >= ia.length) continue;
    const v = new Float32Array(pos.getCount() * 3); for (let i = 0; i < pos.getCount(); i++) pos.getElement(i, v.subarray(i * 3, i * 3 + 3));
    const [r] = MeshoptSimplifier.simplifySloppy(ia, v, 3, null, want, 0.05);
    idx.setArray(pos.getCount() > 65535 ? r : new Uint16Array(r));
  }
}

const manifestPath = path.join(MODELS, 'pack', PACK_MANIFEST);
const old = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { files: {} };
const ready = JSON.parse(fs.readFileSync(path.join(MODELS, 'town.json'), 'utf8')).ready;
fs.mkdirSync(path.join(MODELS, 'pack'), { recursive: true }); fs.mkdirSync(path.join(MODELS, 'lite'), { recursive: true });
const files = {};
for (const id of ready) {
  const name = `town_${id}.glb`, orig = path.join(MODELS, name);
  if (!fs.existsSync(orig)) continue;
  const hd = hdDir && fs.existsSync(path.join(hdDir, name)) ? path.join(hdDir, name) : null;
  const prev = old.files[name], have = prev && fs.existsSync(path.join(MODELS, 'pack', name)) && fs.existsSync(path.join(MODELS, 'lite', name));
  const srcBuf = fs.readFileSync(hd || orig), key = hd ? `hd:${sha(srcBuf).slice(0, 16)}:${srcBuf.length}` : `orig:${sha(srcBuf).slice(0, 16)}`;
  // 다시 만들지 않는 것(이전 결과 유지): --only 밖 · 원본이 그대로 · HD 로 만든 것인데 이번에 HD 원본이 없음(HD 원본은 저장소에 없다)
  if (have && ((only && !only.has(id)) || (prev.src === key && !(only && 'force' in args)) || (!hd && prev.src?.startsWith('hd:')))) { files[name] = prev; continue; }
  const pack = await lighten(srcBuf, PACK_TRIS, PACK_TEX);
  // Hyper3D 건물(h3d_*): 원본이 새 UV 아틀라스에 구운 8,000 삼각형이라 그대로 2,500 으로 줄이면 아틀라스 솔기에서 텍스처가 찢어진다 →
  // 원본을 높은 폴리곤 삼아 같은 굽기(tools/hyper3d_import.mjs)로 2,500 을 다시 구운 뒤 소형본 규격으로 누른다(python3 · xatlas 필요)
  const liteSrc = id.startsWith('h3d_') ? await rebake(srcBuf, LITE_TRIS) : srcBuf;
  const lite = await lighten(liteSrc, LITE_TRIS, LITE_TEX, { normals: false });
  fs.writeFileSync(path.join(MODELS, 'pack', name), pack.bin);
  fs.writeFileSync(path.join(MODELS, 'lite', name), lite.bin);
  files[name] = { sha256: sha(pack.bin), bytes: pack.bin.length, tris: pack.tris, lite: { bytes: lite.bin.length, tris: lite.tris },
    src: key };
  console.log(name, (srcBuf.length / 1e3).toFixed(0) + 'KB →', 'pack', (pack.bin.length / 1e3).toFixed(0) + 'KB', pack.tris, '· lite', (lite.bin.length / 1e3).toFixed(0) + 'KB', lite.tris, hd ? '(HD)' : '');
}
const sorted = Object.fromEntries(Object.keys(files).sort().map((k) => [k, files[k]]));
const manifest = { schema: PACK_SCHEMA, version: packFileVersion(sorted), bytes: Object.values(sorted).reduce((a, f) => a + f.bytes, 0), files: sorted };
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + '\n');
console.log('version', manifest.version, 'files', Object.keys(sorted).length, 'pack', (manifest.bytes / 1e6).toFixed(1) + 'MB',
  'lite', (Object.values(sorted).reduce((a, f) => a + f.lite.bytes, 0) / 1e6).toFixed(1) + 'MB');
