// 마을 밖 이웃 동네 띠의 빈 밭을 2D 빌보드(파스텔 스티커 나무 · 꽃 · 벤치 · 가로등)로 채운다 → www/js/data/town_billboard_fill.js
// node tools/gen_billboard_fill.mjs
// 규칙: 이웃 동네 모형(가게 단계와 상관없이 전부) · 흙길 · 남쪽 빌보드 줄 · 서로와 안 겹치고, 55° 카메라에서 앞(남쪽) 것이 뒤(북쪽) 것을 가리지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { GROUND_HAMLET, hamletBox, HAMLET_LANES_Z } from '../www/js/data/town_ground.js';
import { TOWN_BILLBOARDS } from '../www/js/data/stickers.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/img/stickers/stickers.json'), 'utf8')).items;
// [스티커, 키 m, 비중] — 테마에 맞는 자연 · 거리 소품만(눈 덮인 소나무는 계절이 달라 뺀다). 나무 · 꽃이 대부분, 거리 소품은 가끔
export const FILL_KINDS = [
  ['cherry_blossom_tree', 2.1, 6], ['twin_trees', 2.0, 6], ['apple_tree', 2.0, 6], ['bamboo', 1.8, 2], ['sunflower_bed', 0.8, 3],
  ['picket_fence', 0.6, 0.7], ['park_bench', 0.7, 0.8], ['cat_street_lamp', 1.5, 1], ['red_mailbox', 0.9, 0.4], ['wood_sign', 0.85, 0.4],
];
const WSUM = FILL_KINDS.reduce((a, k) => a + k[2], 0);
const pickKind = () => { let v = r() * WSUM; for (const k of FILL_KINDS) if ((v -= k[2]) < 0) return k; return FILL_KINDS[0]; };
export const SHADOW = 1 / Math.tan((55 * Math.PI) / 180); // 키 1 짜리가 땅에서 북쪽으로 가리는 깊이(0.7)
const BAND = { xIn: 38.2, xOut: 66.6, z0: -20.5, z1: 15.8 };

let seed = 20261215;
const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const wOf = (n, h) => (h * man[n].w) / man[n].h;
// 땅에서 차지하는 자리 + 화면에서 가리는 깊이까지 넓힌 상자 [x0, z0(북), x1, z1(남)]
const screenBox = (x, z, w, d, h) => [x - w / 2, z - d / 2 - h * SHADOW, x + w / 2, z + d / 2];
const hit = (a, b, m) => a[0] - m < b[2] && a[2] + m > b[0] && a[1] - m < b[3] && a[3] + m > b[1];

const taken = GROUND_HAMLET.map((row) => { const b = hamletBox(row); return screenBox((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1], b[5]); });
for (const [n, x, z, h, lift = 0] of TOWN_BILLBOARDS) if (!lift) taken.push(screenBox(x, z, wOf(n, h), 0.4, h));

const out = [];
for (const side of [1, -1]) {
  const cand = [];
  for (let x = BAND.xIn; x <= BAND.xOut; x += 0.45) for (let z = BAND.z0; z <= BAND.z1; z += 0.45) cand.push([x * side, z]);
  for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
  for (const [x, z] of cand) {
    const [n, h0] = pickKind(), h = +(h0 * (0.9 + r() * 0.2)).toFixed(2), w = wOf(n, h);
    if (Math.abs(x) - w / 2 < BAND.xIn - 0.7 || Math.abs(x) + w / 2 > BAND.xOut + 0.9) continue;
    if (HAMLET_LANES_Z.some((lz) => Math.abs(z - lz) < 0.75)) continue; // 흙길 위는 비움
    const b = screenBox(x, z, w, 0.4, h);
    if (taken.some((t) => hit(b, t, 0.35))) continue;
    if (out.some(([, ox, oz]) => Math.hypot(ox - x, oz - z) < 2.3)) continue; // 너무 촘촘하면 어수선하다
    taken.push(b); out.push([n, +x.toFixed(2), +z.toFixed(2), h]);
  }
}
out.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
const body = `// 생성: node tools/gen_billboard_fill.mjs — 손으로 고치지 말 것(규칙 · 종류는 그 파일)
// 마을 밖 이웃 동네 띠(x ±38 ~ 67)의 빈 밭 자리에 세우는 2D 빌보드 [스티커, x, z, 키]. 이웃 동네 모형 · 흙길 · 남쪽 빌보드 줄과 안 겹치고,
// 55° 카메라에서 서로 · 모형을 가리지 않는다(tools/stickers.test.mjs 가 다시 잰다).
export const TOWN_BILLBOARD_FILL = [
${out.map((o) => '  ' + JSON.stringify(o).replace(/"/g, "'").replace(/,/g, ', ') + ',').join('\n')}
];
`;
fs.writeFileSync(path.join(ROOT, 'www/js/data/town_billboard_fill.js'), body);
const by = {}; for (const [n] of out) by[n] = (by[n] || 0) + 1;
console.log(out.length, 'east', out.filter((o) => o[1] > 0).length, 'west', out.filter((o) => o[1] < 0).length, by);
