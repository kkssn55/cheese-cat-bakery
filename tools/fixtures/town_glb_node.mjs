// 노드에서 마을 GLB 를 three 장면으로 읽는다 (화면 예산 테스트용 — 도형만: 위치 · 노멀 · UV · 인덱스, 재질은 단색).
// 게임은 GLTFLoader(브라우저)로 읽는다. 여기는 Tripo 반입본처럼 메시마다 프리미티브 하나 · float 위치인 GLB 만 다룬다.
import fs from 'node:fs';

const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

export function readGLBScene(THREE, file) {
  const b = fs.readFileSync(file);
  const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString());
  const bin = b.subarray(20 + jl + 8);
  const acc = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], C = T[a.componentType], n = N[a.type];
    const off = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0);
    if (v.byteStride && v.byteStride !== n * C.BYTES_PER_ELEMENT) throw new Error(`${file}: 인터리브 버퍼는 이 읽개가 못 읽음`);
    return new THREE.BufferAttribute(new C(bin.buffer.slice(off, off + a.count * n * C.BYTES_PER_ELEMENT)), n, !!a.normalized);
  };
  const scene = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const node of j.nodes) {
    if (node.mesh == null) continue;
    for (const p of j.meshes[node.mesh].primitives) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', acc(p.attributes.POSITION));
      if (p.attributes.NORMAL != null) g.setAttribute('normal', acc(p.attributes.NORMAL));
      if (p.attributes.TEXCOORD_0 != null) g.setAttribute('uv', acc(p.attributes.TEXCOORD_0));
      if (p.indices != null) g.setIndex(acc(p.indices));
      const m = new THREE.Mesh(g, mat);
      if (node.matrix) m.applyMatrix4(new THREE.Matrix4().fromArray(node.matrix));
      if (node.translation) m.position.fromArray(node.translation);
      if (node.rotation) m.quaternion.fromArray(node.rotation);
      if (node.scale) m.scale.fromArray(node.scale);
      scene.add(m);
    }
  }
  return scene;
}
