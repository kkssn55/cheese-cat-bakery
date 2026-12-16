#!/usr/bin/env node
// 마을 꾸미기 장식(data/town_deco.js) 상점 · 보관함 아이콘을 실제 GLB 로 찍는다 → www/assets/img/deco/<id>.webp (192px, 투명 배경)
//   node tools/deco_thumbs.mjs            (장식이 바뀌면 다시 돌리고, 결과를 같은 PR 에 커밋한다 — AGENTS.md 7장)
// 각도는 마을 카메라와 같다(내려다보기 35° · 45° 돌림), 빛은 마을 해 방향(서쪽 위)과 같아 상점 그림과 마을 모습이 같다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DECO } from '../www/js/data/town_deco.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const www = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../www');
// 검수용: --glb a,b,c --out 폴더 → 그 GLB 슬롯만 찍는다(상품 후보 보기)
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const PICK = arg('--glb')?.split(',');
const OUT = arg('--out') ? path.resolve(arg('--out')) : path.join(www, 'assets/img/deco');
const LIST = PICK ? PICK.map((g) => ({ id: g, glb: g })) : DECO;
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/thumbs.html') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><body style="margin:0"></body>');
  const f = path.join(www, u);
  if (!f.startsWith(www) || !fs.existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
}).listen(0);
const browser = await chromium.launch();
const p = await browser.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://localhost:${server.address().port}/thumbs.html`);
const out = await p.evaluate(async (list) => {
  const THREE = await import('/vendor/three/three.module.js');
  const { loadTownGLBs, buildTownGroundGLB } = await import('/js/game/town_props.js');
  const ids = [...new Set(list.map((d) => d.glb))];
  const loaded = await loadTownGLBs(THREE, { base: 'assets/models/', only: new Set(ids), maxTex: 512 });
  const S = 192, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(S, S); r.outputColorSpace = THREE.SRGBColorSpace; r.setClearColor(0x000000, 0);
  const res = {};
  for (const d of list) {
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xfff6ea, 0xb59c7c, 2.3));
    const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(-18, 30, 14); sc.add(sun);
    const o = buildTownGroundGLB(THREE, d.glb, loaded.glbs, 0, 0, d.rot0 || 0, 1);
    if (!o) { res[d.id] = null; continue; }
    sc.add(o);
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    const R = Math.max(sz.x, sz.y, sz.z) * 0.68;
    const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0.01, 200);
    const P = 35 * Math.PI / 180, Y = 45 * Math.PI / 180;
    cam.position.set(c.x + Math.sin(Y) * Math.cos(P) * 50, c.y + Math.sin(P) * 50, c.z + Math.cos(Y) * Math.cos(P) * 50); cam.lookAt(c);
    r.render(sc, cam);
    res[d.id] = r.domElement.toDataURL('image/webp', 0.9);
  }
  return res;
}, LIST.map((d) => ({ id: d.id, glb: d.glb, rot0: d.rot0 })));
let n = 0;
for (const [id, url] of Object.entries(out)) {
  if (!url) { console.log('  ✗', id, 'GLB 없음'); continue; }
  fs.writeFileSync(path.join(OUT, `${id}.webp`), Buffer.from(url.split(',')[1], 'base64')); n++;
}
console.log(`장식 아이콘 ${n}/${LIST.length} → ${path.relative(process.cwd(), OUT)}`);
await browser.close(); server.close();
