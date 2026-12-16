// 원본 및 팩/기기 경량판의 실제 정점에 스킨을 붙인다. 관절 각도뿐 아니라 변형된 메시를 검사한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../www/vendor/three/three.module.js';
import { WALK_CATS, walkSkin, walkRig, updateWalk, poseWalk } from '../www/js/game/town_cats.js';
import { buildTownLODs, disposeTownLODs } from '../www/js/game/town_lod.js';

import { MeshoptDecoder } from '../www/vendor/three/addons/libs/meshopt_decoder.module.js';
await MeshoptDecoder.ready;

function source(id, folder) {
  const bytes = readFileSync(new URL('../www/assets/models/' + folder + 'town_' + id + '.glb', import.meta.url));
  const length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString('utf8', 20, length + 20));
  const tri = json.meshes[0].primitives[0];
  const attr = num => {
    const a = json.accessors[num], v = json.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const Type = { 5126: Float32Array, 5122: Int16Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5120: Int8Array }[a.componentType];
    const offset = 28 + length;
    const compressed = v.extensions?.EXT_meshopt_compression;
    let data = bytes.subarray(offset + (v.byteOffset || 0));
    if (compressed) {
      const { byteOffset = 0, byteLength, count, byteStride, mode, filter } = compressed;
      data = new Uint8Array(count * byteStride);
      MeshoptDecoder.decodeGltfBuffer(data, count, byteStride,
        bytes.subarray(offset + byteOffset, offset + byteOffset + byteLength), mode, filter);
    }
    const stride = v.byteStride || size * Type.BYTES_PER_ELEMENT;
    const values = new Type(a.count * size);
    for (let i = 0; i < a.count; i++) {
      const at = data.byteOffset + (a.byteOffset || 0) + stride * i;
      values.set(new Type(data.buffer, at, size), i * size);
    }
    return new T.BufferAttribute(values, size, !!a.normalized);
  };
  const g = new T.BufferGeometry();
  for (const [key, name] of [['POSITION', 'position'], ['TEXCOORD_0', 'uv'], ['NORMAL', 'normal']]) {
    g.setAttribute(name, attr(tri.attributes[key]));
  }
  g.setIndex(attr(tri.indices));
  return new T.Mesh(g, new T.MeshStandardMaterial());
}

function checkVertices(rig) {
  const { mesh, j } = rig;
  const { position: p, skinWeight: w, skinIndex: ix } = mesh.geometry.attributes;
  const slots = new Set(j.bones.map(b => b.userData.slot));
  const neutral = new T.Vector3(), moving = new T.Vector3();
  const sample = new Map();
  // 메시 전체의 UV 이음매도 포함한다.
  for (let i = 0; i < p.count; i++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const value = w.array[4 * i + k], idx = ix.array[4 * i + k];
      assert.ok(value >= 0 && value <= 1 && idx < slots.size);
      sum += value;
      if (!sample.has(idx) || sample.get(idx).value < value) sample.set(idx, { i, value });
    }
    assert.ok(Math.abs(sum - 1) < 1e-5);
  }
  assert.equal(sample.size, slots.size);
  j.root.updateMatrixWorld(true);
  for (const [idx, { i, value }] of sample) {
    assert.ok(value > .005, j.bones[idx].name + '에 할당된 정점이 있다');
    neutral.fromBufferAttribute(p, i);
    mesh.applyBoneTransform(i, moving.copy(neutral));
    assert.ok(neutral.distanceTo(moving) < 1e-4, '바인드 자세 유지');
    // 다른 관절을 고정하고 보조 본 하나만 움직여도 해당 부위가 실제로 변형된다.
    const bone = j.bones[idx];
    bone.rotation.set(.19, .22, -.15);
    j.root.updateMatrixWorld(true);
    mesh.applyBoneTransform(i, moving.copy(neutral));
    assert.ok(neutral.distanceTo(moving) > 1e-5, bone.name + ' 스키닝');
    bone.rotation.set(0, 0, 0);
    j.root.updateMatrixWorld(true);
  }
}

for (const folder of ['', 'pack/', 'lite/']) for (const id of WALK_CATS) {
  test('보행과 보조 관절 · ' + folder + id, async () => {
    const model = source(id, folder);
    await buildTownLODs(T, model);
    const skin = walkSkin(T, model, id);
    assert.ok(skin && skin.levels.length === 3);
    assert.ok(!model.geometry.attributes.skinIndex);
    const a = walkRig(T, skin, 1.6, 0), b = walkRig(T, skin, 1.4, .7);
    assert.notEqual(a.skeleton, b.skeleton);
    assert.notEqual(a.j.tail[0], b.j.tail[0]);
    assert.deepEqual(a.j.ears.map(o => o.name), ['ear.R', 'ear.L']);
    assert.equal(a.j.tail.length, WALK_CATS.indexOf(id) < 2 ? 3 : 2);
    for (const [k, bone] of a.j.tail.entries()) assert.equal(bone.parent, k ? a.j.tail[k - 1] : a.j.root);
    checkVertices(a);
    poseWalk(a, .18, 1.2, 1, false);
    assert.ok(a.j.legs[0].rotation.x * a.j.legs[1].rotation.x < 0);
    assert.ok(a.j.arms[0].rotation.x * a.j.arms[1].rotation.x < 0);
    assert.ok(Math.abs(a.j.ears[0].rotation.x) > .21 && a.j.ears[1].rotation.x === 0);
    poseWalk(a, 2.9, 1.2, 1, true);
    assert.ok(Math.abs(a.j.ears[1].rotation.x) > .21 && a.j.ears[0].rotation.x === 0);
    assert.ok(a.j.arms[1].rotation.x < -.3);
    assert.ok(a.j.tail.every(t => t.rotation.y !== 0));
    assert.ok(b.j.bones.every(t => t.rotation.y === 0 && t.rotation.x === 0 && t.rotation.z === 0));
    const w = { pace: 1, stride: .7 };
    const near = updateWalk(a, w, 0, .25, 92, false);
    const mid = updateWalk(a, w, .001, .51, 83, false);
    const far = updateWalk(a, w, .002, .91, 83, false);
    assert.ok(near >= mid && mid >= far && near > far, [near, mid, far].join(' → '));
    assert.ok(a.grip.matrix.equals(a.j.arms[1].matrixWorld));
    a.skeleton.computeBoneTexture();
    a.skeleton.update();
    const boneVersion = a.skeleton.boneTexture.version;
    for (let i = 1; i <= 60; i++) {
      updateWalk(a, w, .002 + i / 60, 0, 31, false);
      a.mesh.position.x += .03;
      a.mesh.updateMatrixWorld(true);
      a.skeleton.update();
    }
    assert.equal(a.skeleton.boneTexture.version - boneVersion, 10, '60프레임 이동 중 원거리 본 전송은 10회');
    assert.ok(Math.abs(a.grip.getWorldPosition(new T.Vector3()).x - 1.8) < .85);
    assert.equal(a.skipped, 50);
    assert.equal(a.updates, 13);
    updateWalk(a, w, 1.003, .2, 118, false);
    assert.equal(a.level, 0);
    updateWalk(a, w, 1.004, .2, 118, true);
    assert.ok(a.j.bones.every(t => t.rotation.x === 0 && t.rotation.y === 0 && t.rotation.z === 0));
    a.skeleton.update();
    const neutralVersion = a.skeleton.boneTexture.version;
    updateWalk(a, w, 2.004, .2, 118, true);
    a.skeleton.update();
    assert.equal(a.skeleton.boneTexture.version, neutralVersion);
    a.dispose();
    assert.equal(a.skeleton.boneTexture, null);
    assert.equal(updateWalk(b, w, 1.1, .2, 118, false), near);
    b.dispose();
    let disposals = 0;
    for (const g of skin.levels) g.addEventListener('dispose', () => disposals++);
    skin.dispose();
    assert.equal(disposals, skin.levels.length);
    disposeTownLODs(model);
    model.geometry.dispose();
    model.material.dispose();
  });
}

test('누락되거나 규격이 다른 모델을 변형하지 않는다', () => {
  assert.equal(walkSkin(T, null, WALK_CATS[0]), null);
  const model = source(WALK_CATS[0], 'lite/');
  assert.equal(walkSkin(T, model, 'unknown'), null);
  model.geometry.scale(1, .2, 1);
  assert.ok(walkSkin(T, model, WALK_CATS[0]) === null);
});

test('모바일 마을의 무광 물체는 재질을 공유하고 지도·별도 발광 및 반투명은 유지한다', async () => {
  const { townDiffuse } = await import('../www/js/game/town_props.js');
  const root = new T.Group(), art = new T.Texture();
  const wool = new T.MeshStandardMaterial({ map: art, color: 0xffe4b0, side: T.DoubleSide });
  const lamp = new T.MeshStandardMaterial({ emissive: 0xffbb55 });
  const water = new T.MeshStandardMaterial({ transparent: true });
  const cat = new T.Mesh(new T.BufferGeometry(), wool);
  const other = new T.Mesh(new T.BufferGeometry(), [wool, lamp, water]);
  root.add(cat, other);
  assert.equal(townDiffuse(T, root), 1);
  assert.ok(cat.material.isMeshLambertMaterial);
  assert.equal(cat.material.map, art);
  assert.equal(cat.material.color.getHex(), 0xffe4b0);
  assert.equal(cat.material.side, T.DoubleSide);
  assert.equal(other.material[0], cat.material);
  assert.equal(other.material[1], lamp);
  assert.equal(other.material[2], water);
  assert.equal(townDiffuse(T, root), 0);
});
