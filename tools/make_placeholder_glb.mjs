#!/usr/bin/env node
// 3D 소품 파이프라인 확인용 임시 GLB(캣타워)를 만든다. 트리포 GLB 가 나오면 같은 파일명으로 덮어쓰면 된다.
// 사용법: node tools/make_placeholder_glb.mjs [three 패키지 경로=node_modules/three]
// (개발용. playwright 와 three 패키지가 필요)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const three = path.resolve(process.argv[2] || path.join(root, 'node_modules/three'));

const page = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });
const add = (g, geo, color, x, y, z) => { const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, z); g.add(m); return m; };
function catTower() {
  const g = new THREE.Group(); g.name = 'cattower';
  const cream = 0xfff1dc, pink = 0xf9b3ad, rope = 0xe2b98c, wood = 0xd9a877;
  add(g, new THREE.CylinderGeometry(0.75, 0.8, 0.12, 32), pink, 0, 0.06, 0);        // 바닥판
  add(g, new THREE.CylinderGeometry(0.11, 0.11, 1.9, 16), rope, -0.35, 1.0, 0);      // 긴 기둥
  add(g, new THREE.CylinderGeometry(0.11, 0.11, 0.95, 16), rope, 0.4, 0.55, 0.05);   // 짧은 기둥
  add(g, new THREE.CylinderGeometry(0.5, 0.5, 0.1, 32), cream, 0.38, 1.05, 0.05);    // 중간 발판
  add(g, new THREE.CylinderGeometry(0.62, 0.62, 0.12, 32), pink, -0.3, 2.0, 0);      // 꼭대기 발판
  const rim = add(g, new THREE.TorusGeometry(0.6, 0.07, 12, 32), cream, -0.3, 2.08, 0); rim.rotation.x = Math.PI / 2;
  add(g, new THREE.BoxGeometry(0.7, 0.55, 0.6), wood, 0.25, 0.4, 0.1);               // 숨숨집
  const hole = add(g, new THREE.CylinderGeometry(0.17, 0.17, 0.02, 24), 0x7a4e36, 0.25, 0.38, 0.41); hole.rotation.x = Math.PI / 2;
  add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.4, 6), 0x96644a, 0.75, 0.82, 0.3); // 장난감 줄
  add(g, new THREE.SphereGeometry(0.1, 16, 12), 0xffd45e, 0.75, 0.58, 0.3);            // 방울
  return g;
}
window.exportGlb = () => new Promise((res, rej) => new GLTFExporter().parse(catTower(), (buf) => {
  let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  res(btoa(s));
}, rej, { binary: true }));
</script>`;

const types = { '.js': 'text/javascript', '.html': 'text/html' };
const server = http.createServer((req, res) => {
  if (req.url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(page);
  const file = path.join(three, req.url.replace(/^\/three\//, ''));
  if (!file.startsWith(three) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);

const browser = await chromium.launch();
const p = await browser.newPage();
await p.goto(`http://localhost:${server.address().port}/`);
await p.waitForFunction(() => window.exportGlb);
const out = path.join(root, 'www/assets/models/cattower.glb');
fs.writeFileSync(out, Buffer.from(await p.evaluate(() => window.exportGlb()), 'base64'));
console.log('wrote', out, fs.statSync(out).size, 'bytes');
await browser.close();
server.close();
