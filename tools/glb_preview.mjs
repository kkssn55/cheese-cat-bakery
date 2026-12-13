#!/usr/bin/env node
// GLB 검수용 미리보기: 앞 · 3/4 · 얼굴 확대 세 장을 한 그림으로 뽑는다 (게임과 같은 three.js · 비슷한 조명).
//   node tools/glb_preview.mjs <파일.glb> [출력.png] [--prop]
//   --prop: 마을 소품 · 건물용. 가장 긴 변으로 맞추고 앞 · 3/4 · 마을 카메라(55° 내려다봄) 세 장 (납작한 디딤돌 · 넓은 아치도 한 장에 다 들어온다)
// 눈으로 볼 것: docs/3D_PROPS.md "검수 기준" (작은 점눈 · 검은 고양이 동공 · 얼굴 얼룩 · 무광 텍스처). 저장소에 넣기 전에 본다.
// 출력 기본값: 입력 옆에 <이름>_preview.png. 이 그림은 검수용이라 저장소에 커밋하지 않는다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const args = process.argv.slice(2).filter((a) => a !== '--prop');
const prop = process.argv.includes('--prop');
const file = args[0];
if (!file || !fs.existsSync(file)) { console.error('사용법: node tools/glb_preview.mjs <파일.glb> [출력.png] [--prop]'); process.exit(2); }
const out = args[1] || file.replace(/\.glb$/i, '') + '_preview.png';
const { chromium } = createRequire(import.meta.url)('playwright');
const www = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../www');
const types = { '.js': 'text/javascript', '.html': 'text/html', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/model.glb') return res.writeHead(200, { 'content-type': types['.glb'] }).end(fs.readFileSync(file));
  if (url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><body style="margin:0;background:#fff4e6"></body>');
  const f = path.join(www, url);
  if (!f.startsWith(www) || !fs.existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
}).listen(0);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 560 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${server.address().port}/`);
const info = await page.evaluate(async (prop) => {
  const THREE = await import('/vendor/three/three.module.js');
  const { GLTFLoader } = await import('/vendor/three/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('/vendor/three/addons/libs/meshopt_decoder.module.js');
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/model.glb');
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
  model.scale.setScalar(1.6 / ((prop ? Math.max(size.x, size.y, size.z) : size.y) || 1));
  box.setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box.min.y, -c.z);
  box.setFromObject(model);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xfff4e6);
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0xf2c4b0, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(2.5, 4, 3); scene.add(sun);
  scene.add(model);
  const h = box.max.y, depth = box.max.z;
  const views = prop ? [
    ['앞', [0, h * 0.5 + 0.35, 4.2], [0, h * 0.4, 0], 30],
    ['3/4', [2.6, h * 0.5 + 1.2, 3.2], [0, h * 0.35, 0], 30],
    ['마을 카메라 55°', [0, 3.7 * Math.sin(55 * Math.PI / 180), 3.7 * Math.cos(55 * Math.PI / 180)], [0, h * 0.3, 0], 30],
  ] : [
    ['앞', [0, h * 0.55, 4.2], [0, h * 0.5, 0], 30],
    ['3/4', [2.6, h * 0.7, 3.2], [0, h * 0.48, 0], 30],
    ['얼굴 확대', [0, h * 0.78, depth + 1.1], [0, h * 0.74, 0], 26], // 머리는 위쪽 1/3 쯤
  ];
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;gap:12px;padding:12px;font:20px sans-serif;color:#7a4a3a';
  document.body.append(wrap);
  for (const [label, pos, look, fov] of views) {
    const cv = document.createElement('canvas'); cv.width = 480; cv.height = 500;
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
    const cam = new THREE.PerspectiveCamera(fov, 480 / 500, 0.01, 50);
    cam.position.set(...pos); cam.lookAt(new THREE.Vector3(...look));
    r.render(scene, cam);
    const fig = document.createElement('figure'); fig.style.margin = '0';
    const cap = document.createElement('figcaption'); cap.textContent = label;
    fig.append(cv, cap); wrap.append(fig);
  }
  let tris = 0;
  model.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return { tris: Math.round(tris), clips: gltf.animations.map((a) => a.name) };
}, prop);
await page.screenshot({ path: out });
await browser.close(); server.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`${out} (삼각형 ${info.tris.toLocaleString()} · 클립 ${info.clips.join(', ') || '없음'})`);
