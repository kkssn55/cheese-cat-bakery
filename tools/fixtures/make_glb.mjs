// 테스트 전용: 리깅된 고양이 모양 GLB 를 메모리에서 만든다 (교감 탭 털색 슬롯이 Tripo 리깅본 같은 파일을 읽는지 확인용).
// 상자 몇 개로 된 몸 · 머리 · 귀 · 꼬리 + 본(Spine · Neck · Head · Ear_L · Ear_R · Tail1 · Tail2) + 클립(Idle · Jump).
// 저장소에 에셋으로 넣지 않는다. 실제 고양이 모델이 아니다.
const ALIGN = (n) => (n + 3) & ~3;

export function makeRiggedCatGLB({ color = [0.12, 0.11, 0.12, 1], metallic = 0, roughness = 0.85 } = {}) {
  // 본: [이름, 부모(-1 = Armature 아래), 부모 기준 위치]
  const BONES = [['Spine', -1, [0, 0.8, 0]], ['Neck', 0, [0, 0.5, 0.5]], ['Head', 1, [0, 0.45, 0.1]], ['Ear_L', 2, [-0.3, 0.5, 0]], ['Ear_R', 2, [0.3, 0.5, 0]], ['Tail1', 0, [0, 0.1, -0.8]], ['Tail2', 5, [0, 0.35, -0.25]]];
  const world = [];
  BONES.forEach(([, p, t], i) => { const b = p < 0 ? [0, 0, 0] : world[p]; world[i] = [b[0] + t[0], b[1] + t[1], b[2] + t[2]]; });
  // 상자: [본 번호, 반지름 xyz]
  const BOXES = [[0, [0.6, 0.4, 0.8]], [2, [0.45, 0.42, 0.42]], [3, [0.1, 0.16, 0.06]], [4, [0.1, 0.16, 0.06]], [5, [0.08, 0.08, 0.25]], [6, [0.07, 0.2, 0.07]]];
  const pos = [], joints = [], weights = [], idx = [];
  for (const [bone, [rx, ry, rz]] of BOXES) {
    const [cx, cy, cz] = world[bone], base = pos.length / 3;
    for (let k = 0; k < 8; k++) { pos.push(cx + (k & 1 ? rx : -rx), cy + (k & 2 ? ry : -ry), cz + (k & 4 ? rz : -rz)); joints.push(bone, 0, 0, 0); weights.push(1, 0, 0, 0); }
    for (const f of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) idx.push(base + f[0], base + f[1], base + f[2], base + f[0], base + f[2], base + f[3]);
  }
  const ibm = world.flatMap(([x, y, z]) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1]); // 본 위치의 역행렬(이동만)
  const s = Math.sin(0.15), c = Math.cos(0.15);
  const arrays = [
    new Float32Array(pos), new Uint8Array(joints), new Float32Array(weights), new Uint16Array(idx), new Float32Array(ibm),
    new Float32Array([0, 0.5, 1]), new Float32Array([0, 0, 0, 1, 0, s, 0, c, 0, 0, 0, 1]), // Idle: 머리 끄덕
    new Float32Array([0, 0.3, 0.6]), new Float32Array([0, 0.8, 0, 0, 1.3, 0, 0, 0.8, 0]),   // Jump: 몸 위아래
  ];
  const views = [], chunks = []; let off = 0;
  for (const a of arrays) { const b = Buffer.from(a.buffer); views.push({ buffer: 0, byteOffset: off, byteLength: b.length }); chunks.push(b, Buffer.alloc(ALIGN(b.length) - b.length)); off += ALIGN(b.length); }
  const bin = Buffer.concat(chunks);
  const mn = [0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k))), mx = [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)));
  const nV = pos.length / 3;
  const doc = {
    asset: { version: '2.0', generator: 'cheese-cat-bakery test fixture' },
    scene: 0, scenes: [{ nodes: [0, 1] }],
    nodes: [
      { name: 'CatMesh', mesh: 0, skin: 0 },
      { name: 'Armature', children: [2] },
      ...BONES.map(([name, , t], i) => ({ name, translation: t, ...(BONES.some(([, p]) => p === i) ? { children: BONES.map(([, p], j) => (p === i ? j + 2 : -1)).filter((j) => j >= 0) } : {}) })),
    ],
    skins: [{ joints: BONES.map((_, i) => i + 2), inverseBindMatrices: 4, skeleton: 2 }],
    meshes: [{ name: 'Cat', primitives: [{ attributes: { POSITION: 0, JOINTS_0: 1, WEIGHTS_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ name: 'Fur', pbrMetallicRoughness: { baseColorFactor: color, metallicFactor: metallic, roughnessFactor: roughness } }],
    animations: [
      { name: 'Idle', samplers: [{ input: 5, output: 6, interpolation: 'LINEAR' }], channels: [{ sampler: 0, target: { node: 4, path: 'rotation' } }] },
      { name: 'Jump', samplers: [{ input: 7, output: 8, interpolation: 'LINEAR' }], channels: [{ sampler: 0, target: { node: 2, path: 'translation' } }] },
    ],
    buffers: [{ byteLength: bin.length }],
    bufferViews: views,
    accessors: [
      { bufferView: 0, componentType: 5126, count: nV, type: 'VEC3', min: mn, max: mx },
      { bufferView: 1, componentType: 5121, count: nV, type: 'VEC4' },
      { bufferView: 2, componentType: 5126, count: nV, type: 'VEC4' },
      { bufferView: 3, componentType: 5123, count: idx.length, type: 'SCALAR' },
      { bufferView: 4, componentType: 5126, count: BONES.length, type: 'MAT4' },
      { bufferView: 5, componentType: 5126, count: 3, type: 'SCALAR', min: [0], max: [1] },
      { bufferView: 6, componentType: 5126, count: 3, type: 'VEC4' },
      { bufferView: 7, componentType: 5126, count: 3, type: 'SCALAR', min: [0], max: [0.6] },
      { bufferView: 8, componentType: 5126, count: 3, type: 'VEC3' },
    ],
  };
  let j = Buffer.from(JSON.stringify(doc)); j = Buffer.concat([j, Buffer.alloc(ALIGN(j.length) - j.length, 0x20)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const all = Buffer.concat([head, jh, j, bh, bin]); all.writeUInt32LE(all.length, 8);
  return all;
}
