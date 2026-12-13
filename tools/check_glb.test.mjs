// tools/check_glb.mjs 검수 기준 회귀 테스트 (node --test tools/check_glb.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspectGLB, SLOT_FILES } from './check_glb.mjs';

const fixture = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures/meshopt_test.glb');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'glb-'));

// JSON 청크만 있는 최소 GLB (삼각형 1개)
function glb(name, json, padTo = 0) {
  const doc = { asset: { version: '2.0' }, buffers: [{ byteLength: 36 }], bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], ...json };
  let j = Buffer.from(JSON.stringify(doc)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const bin = Buffer.alloc(Math.max(36, padTo));
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const all = Buffer.concat([head, jh, j, bh, bin]); all.writeUInt32LE(all.length, 8);
  const f = path.join(tmp, name); fs.writeFileSync(f, all); return f;
}

test('테스트용 meshopt GLB 는 기본 검사를 통과한다', () => {
  const r = inspectGLB(fixture);
  assert.deepEqual(r.errors, []);
  assert.ok(r.info.extensions.includes('EXT_meshopt_compression'));
});

test('슬롯 파일명 규칙: 털색 4종 + 인트로', () => {
  assert.equal(SLOT_FILES.intro, 'intro_cat.glb');
  assert.equal(SLOT_FILES.pet_cat_choco, 'pet_cat_choco.glb');
  assert.ok(inspectGLB(fixture, { slot: 'intro' }).errors.some((e) => e.includes('intro_cat.glb')));
  const ok = glb('intro_cat.glb', { materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } }] });
  const r = inspectGLB(ok, { slot: 'intro' });
  assert.deepEqual(r.errors, []);
  assert.ok(r.info.visualChecks.some((v) => v.includes('점눈')) && r.info.visualChecks.some((v) => v.includes('검은 고양이')) && r.info.visualChecks.some((v) => v.includes('얼룩')));
});

test('재질: 금속은 반입 불가, 번들거림 · 광택 확장은 경고 (쇠맛 금지 · 무광)', () => {
  const metal = inspectGLB(glb('pet_cat_milk.glb', { materials: [{ name: 'fur' }] }), { slot: 'pet_cat_milk' }); // glTF 기본값 metallic 1
  assert.ok(metal.errors.some((e) => e.includes('금속')));
  const glossy = inspectGLB(glb('pet_cat_calico.glb', { materials: [{ name: 'fur', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.1 }, extensions: { KHR_materials_clearcoat: {} } }] }), { slot: 'pet_cat_calico' });
  assert.deepEqual(glossy.errors, []);
  assert.ok(glossy.warnings.some((w) => w.includes('번들거림')) && glossy.warnings.some((w) => w.includes('clearcoat')));
});

test('용량 10 MB 초과 · Draco 는 반입 불가', () => {
  const big = inspectGLB(glb('pet_cat_choco.glb', { materials: [{ pbrMetallicRoughness: { metallicFactor: 0 } }] }, 10.5 * 1024 * 1024), { slot: 'pet_cat_choco' });
  assert.ok(big.errors.some((e) => e.includes('10 MB')));
  const draco = inspectGLB(glb('pet_cat.glb', { extensionsUsed: ['KHR_draco_mesh_compression'], extensionsRequired: ['KHR_draco_mesh_compression'], materials: [{ pbrMetallicRoughness: { metallicFactor: 0 } }] }));
  assert.ok(draco.errors.some((e) => e.includes('Draco')));
});
