#!/usr/bin/env node
// Tripo HD GLB(개당 ~140 MB) → 마을 소품 경량본(기본: 삼각형 8,000 · 텍스처 긴 변 1,024 · 2 MB 이하, 상한 10 MB).
// 원본 HD 는 Drive 에 그대로 두고, 이 도구로 만든 경량본만 저장소에 넣는다.
//
//   node tools/optimize_hd_glb.mjs <입력.glb|폴더> <출력 폴더> [--tris 8000] [--tex 1024] [--max-mb 2]
//
// 순서: 중복 제거 → 꼭짓점 용접 → meshoptimizer 단순화(목표 삼각형까지, 실루엣 보존 오차 상한) →
// 쓰지 않는 데이터 정리 → 텍스처 축소(sharp, 원래 형식 유지) → 그래도 크면 텍스처를 절반씩 줄임(최소 256).
// 결과마다 원본/경량본의 용량 · 삼각형 · 텍스처 크기 · 단순화 오차를 한 줄 JSON 으로 출력한다(보고용).
// 결과 파일은 tools/check_glb.mjs 로 다시 검사한 뒤 슬롯 이름으로 반입한다(docs/3D_PROPS.md).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, simplify, prune, textureCompress, getBounds } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? Number(args.splice(i, 2)[1]) : d; };
const TRIS = opt('--tris', 8000), TEX = opt('--tex', 1024), MAX_MB = Math.min(opt('--max-mb', 2), 10);
const [input, outDir] = args;
if (!input || !outDir) { console.error('사용법: node tools/optimize_hd_glb.mjs <입력.glb|폴더> <출력 폴더> [--tris 8000] [--tex 1024] [--max-mb 2]'); process.exit(2); }

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

export function countTris(doc) {
  let t = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    if (p.getMode() !== 4) continue; // TRIANGLES
    const idx = p.getIndices(), pos = p.getAttribute('POSITION');
    t += Math.floor((idx ? idx.getCount() : pos ? pos.getCount() : 0) / 3);
  }
  return t;
}
const maxEdge = (doc) => Math.max(0, ...doc.getRoot().listTextures().map((t) => Math.max(...(t.getSize() ?? [0, 0]))));

async function optimizeOne(file) {
  const t0 = Date.now(), inBytes = statSync(file).size;
  const doc = await io.read(file);
  const src = { tris: countTris(doc), tex: maxEdge(doc), textures: doc.getRoot().listTextures().length };
  await MeshoptSimplifier.ready;
  await doc.transform(dedup(), weld());
  const ratio = Math.min(1, TRIS / Math.max(1, countTris(doc)));
  // 오차 상한 1%(물체 크기 대비)에서 목표에 못 미치면 상한을 넓혀 다시 줄인다.
  for (const error of [0.01, 0.03, 0.08]) {
    if (countTris(doc) <= TRIS * 1.05) break;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TRIS / countTris(doc)), error, lockBorder: false }));
  }
  await doc.transform(prune());
  let edge = TEX, bytes;
  for (;;) {
    await doc.transform(textureCompress({ encoder: sharp, resize: [edge, edge] }));
    bytes = (await io.writeBinary(doc)).byteLength;
    if (bytes <= MAX_MB * 1024 * 1024 || edge <= 256) break;
    edge /= 2;
  }
  const out = join(outDir, basename(file).replace(/\.glb$/i, '') + '.glb');
  const bin = await io.writeBinary(doc);
  writeFileSync(out, bin);
  const b = getBounds(doc.getRoot().listScenes()[0]);
  return {
    file: basename(file), out, inMB: +(inBytes / 1048576).toFixed(2), outMB: +(bin.byteLength / 1048576).toFixed(2),
    trisIn: src.tris, trisOut: countTris(doc), keep: +(countTris(doc) / Math.max(1, src.tris)).toFixed(4), firstRatio: +ratio.toFixed(4),
    texIn: src.tex, texOut: maxEdge(doc), textures: doc.getRoot().listTextures().length,
    size: b.max.map((v, i) => +(v - b.min[i]).toFixed(3)), ok: bin.byteLength <= 10 * 1048576, sec: +((Date.now() - t0) / 1000).toFixed(1),
  };
}

mkdirSync(outDir, { recursive: true });
const files = statSync(input).isDirectory() ? readdirSync(input).filter((f) => /\.glb$/i.test(f)).map((f) => join(input, f)) : [input];
let fail = 0;
for (const f of files) {
  try { const r = await optimizeOne(f); if (!r.ok) fail++; console.log(JSON.stringify(r)); }
  catch (e) { fail++; console.log(JSON.stringify({ file: basename(f), error: String(e.message ?? e) })); }
}
process.exit(fail ? 1 : 0);
