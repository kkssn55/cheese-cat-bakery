#!/usr/bin/env node
// Hyper3D(Drive 'cheese-cat tripo' 폴더의 hyper3d_*.zip 안 base_basic_pbr.glb — 삼각형 100만 · 2048 텍스처 3장 · zip 64 ~ 134 MB)를
// 마을 원본 GLB(www/assets/models/town_<id>.glb)로 줄인다. 원본은 저장소에 두고 앱 번들에서는 빠진다 — 받는 팩 · 앱 소형본은 tools/build_town_pack.mjs.
//   node tools/hyper3d_import.mjs <hyper3d_x.glb> <id> [<hyper3d_y.glb> <id> …]
//
// 줄이는 법 — 원래 UV 를 지닌 채 줄이면 Hyper3D 의 잘게 나뉜 UV 섬 솔기에서 텍스처가 찢어지고 귀 · 꼭지가 녹는다(12-16 검수, 할로윈 호박 빵집). 그래서:
//   1. 위치만으로 꼭짓점을 이어 붙여(UV · 법선 솔기 없음) 모양만 삼각형 ≤ ORIG_TRIS 로 줄인다(meshopt simplify — 솔기가 없어 모양이 잘 남는다)
//   2. tools/hyper3d_bake.py: 줄인 모양에 새 UV 아틀라스(xatlas)를 펴고, 텍셀마다 가장 가까운 원래 표면의 텍스처 색을 옮겨 ORIG_TEX 로 굽는다
//   3. 무광(금속 0 · 거칠기 0.8) — Hyper3D PBR 은 금속 1 이라 마을 빛에서 검게 뜬다. 법선 맵 · 금속/거칠기 맵 · 발광 맵은 버린다
//   4. 바닥 가운데 원점 · 가장 긴 변 1 (저장소의 다른 마을 GLB 와 같은 꼴 — 땅 설계 LAYOUT · 장식 크기가 그대로 크기가 된다)
// 필요: npm i (devDependencies @gltf-transform/* · meshoptimizer · sharp) + python3 · pip install numpy scipy xatlas pillow
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { NodeIO, Document, VertexLayout } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

export const ORIG_TRIS = 8000, ORIG_TEX = 1024;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MODELS = path.join(ROOT, 'www/assets/models');
// 꼭짓점 속성은 따로따로(SEPARATE) — 저장소의 GLB 읽개(check_glb · 화면 예산 실측)는 인터리브 버퍼를 못 읽는다
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setVertexLayout(VertexLayout.SEPARATE);

/** 한 프리미티브로 합친 원래 모형: 위치(월드) · UV · 인덱스 · 바탕색 텍스처 바이트 */
async function readHigh(src) {
  const doc = await io.read(src);
  await doc.transform(dedup(), flatten(), join());
  const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
  if (prims.length !== 1) throw new Error(`${src}: 프리미티브 ${prims.length}개 — 한 재질 모형만 받는다`);
  const p = prims[0], pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), idx = p.getIndices();
  const tex = p.getMaterial()?.getBaseColorTexture();
  if (!uv || !tex) throw new Error(`${src}: UV · 바탕색 텍스처 없음`);
  const wm = doc.getRoot().listNodes().find((n) => n.getMesh()).getWorldMatrix();
  const N = pos.getCount(), P = new Float32Array(N * 3), T = new Float32Array(N * 2), v = [0, 0, 0], t = [0, 0];
  for (let i = 0; i < N; i++) {
    pos.getElement(i, v);
    for (let a = 0; a < 3; a++) P[i * 3 + a] = wm[a] * v[0] + wm[4 + a] * v[1] + wm[8 + a] * v[2] + wm[12 + a];
    uv.getElement(i, t); T[i * 2] = t[0]; T[i * 2 + 1] = t[1];
  }
  const I = idx ? Uint32Array.from(idx.getArray()) : Uint32Array.from({ length: N }, (_, i) => i);
  return { P, T, I, img: Buffer.from(tex.getImage()) };
}

/** 위치로만 이어 붙여 모양을 줄인다 → { p: Float32Array, i: Uint32Array } (쓰이는 꼭짓점만) */
function lowShape(P, I, maxTris) {
  const key = new Map(), canon = new Uint32Array(P.length / 3);
  for (let i = 0; i < canon.length; i++) {
    const k = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`;
    let c = key.get(k); if (c === undefined) { c = i; key.set(k, c); } canon[i] = c;
  }
  const [idx] = MeshoptSimplifier.simplify(I.map((i) => canon[i]), P, 3, Math.floor(maxTris) * 3, 1, ['Permissive']); // 위치로 이어 붙여도 이음새가 얽힌(비다양체) 곳이 많아 일반 단순화는 57만에서 멈춘다
  const used = new Map(), p = [], out = new Uint32Array(idx.length);
  for (let k = 0; k < idx.length; k++) {
    let j = used.get(idx[k]);
    if (j === undefined) { j = used.size; used.set(idx[k], j); p.push(P[idx[k] * 3], P[idx[k] * 3 + 1], P[idx[k] * 3 + 2]); }
    out[k] = j;
  }
  return { p: new Float32Array(p), i: out };
}

export async function lightenHyper3D(src, { tris = ORIG_TRIS, tex = ORIG_TEX } = {}) {
  await MeshoptSimplifier.ready;
  const H = await readHigh(src);
  const L = lowShape(H.P, H.I, tris);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'hyper3d-'));
  try {
    fs.writeFileSync(path.join(work, 'high.bin'), Buffer.concat([Buffer.from(H.P.buffer), Buffer.from(H.T.buffer), Buffer.from(H.I.buffer)]));
    fs.writeFileSync(path.join(work, 'low.bin'), Buffer.concat([Buffer.from(L.p.buffer), Buffer.from(L.i.buffer)]));
    fs.writeFileSync(path.join(work, 'meta.json'), JSON.stringify({ N: H.P.length / 3, M: H.I.length / 3, n: L.p.length / 3, m: L.i.length / 3 }));
    await sharp(H.img).png().toFile(path.join(work, 'base.png'));
    if (process.env.HYPER3D_KEEP) fs.cpSync(work, process.env.HYPER3D_KEEP, { recursive: true });
    execFileSync('python3', [path.join(ROOT, 'tools/hyper3d_bake.py'), work], { stdio: ['ignore', 'ignore', 'inherit'] });
    const o = JSON.parse(fs.readFileSync(path.join(work, 'out.json'), 'utf8'));
    const raw = fs.readFileSync(path.join(work, 'out.bin'));
    let off = 0;
    const take = (Ctor, n) => { const a = new Ctor(raw.buffer.slice(raw.byteOffset + off, raw.byteOffset + off + n * Ctor.BYTES_PER_ELEMENT)); off += n * Ctor.BYTES_PER_ELEMENT; return a; };
    const vmap = take(Uint32Array, o.V), uv = take(Float32Array, o.V * 2), nrm = take(Float32Array, o.V * 3), fi = take(Uint32Array, o.F * 3);
    // 바닥 가운데 원점 · 가장 긴 변 1
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < L.p.length; k++) { const a = k % 3; lo[a] = Math.min(lo[a], L.p[k]); hi[a] = Math.max(hi[a], L.p[k]); }
    const s = 1 / (Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1), c = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
    const pos = new Float32Array(o.V * 3);
    for (let k = 0; k < o.V; k++) for (let a = 0; a < 3; a++) pos[k * 3 + a] = (L.p[vmap[k] * 3 + a] - c[a]) * s;
    const jpg = await sharp(path.join(work, 'baked.png')).resize(tex, tex).jpeg({ quality: 85 }).toBuffer();
    const doc = new Document(); const buf = doc.createBuffer();
    const texture = doc.createTexture('base').setImage(jpg).setMimeType('image/jpeg');
    const mat = doc.createMaterial('hyper3d').setBaseColorTexture(texture).setMetallicFactor(0).setRoughnessFactor(0.8);
    const prim = doc.createPrimitive().setMaterial(mat)
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nrm).setBuffer(buf))
      .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(o.V > 65535 ? fi : Uint16Array.from(fi)).setBuffer(buf));
    doc.createScene().addChild(doc.createNode('model').setMesh(doc.createMesh('model').addPrimitive(prim)));
    return { bin: Buffer.from(await io.writeBinary(doc)), tris: o.F, size: [(hi[0] - lo[0]) * s, (hi[1] - lo[1]) * s, (hi[2] - lo[2]) * s], dist99: o.dist99 * s };
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2);
  if (!a.length || a.length % 2) { console.error('사용법: node tools/hyper3d_import.mjs <hyper3d_x.glb> <id> [...]'); process.exit(2); }
  for (let i = 0; i < a.length; i += 2) {
    const src = a[i], id = a[i + 1], out = path.join(MODELS, `town_${id}.glb`);
    const r = await lightenHyper3D(src);
    fs.writeFileSync(out, r.bin);
    console.log(`${path.basename(src)} ${(fs.statSync(src).size / 1e6).toFixed(1)}MB → town_${id}.glb ${(r.bin.length / 1e3).toFixed(0)}KB · 삼각형 ${r.tris} · 폭 ${r.size[0].toFixed(2)} · 높이 ${r.size[1].toFixed(2)} · 깊이 ${r.size[2].toFixed(2)} · 굽기 거리 99% ${r.dist99.toFixed(4)}`);
  }
}
