// 마을 꾸미기 e2e 공용: 정적 서버 · 새 게임 시작 · 꾸미기 편집기를 붙일 시험 장면(진짜 three · 진짜 마을 GLB).
// 마을 화면(ui/town.js) 연결 전에도 ui/deco_edit.js 를 어댑터로 붙여 끝까지 돌려 보려고 쓴다(tools/deco_e2e.mjs).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const www = path.join(ROOT, 'www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };

export function serve() {
  const server = http.createServer((req, res) => {
    const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(www) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
  }).listen(0);
  return { server, url: `http://localhost:${server.address().port}/` };
}

/** 타이틀 → 이름 → 첫 포토카드 닫기 */
export async function newGame(p, url) {
  await p.goto(url);
  await p.waitForSelector('#title:not([hidden])');
  await p.mouse.click(900, 400);
  await p.fill('#name-input', '모찌'); await p.dispatchEvent('#name-ok', 'pointerdown');
  await p.waitForFunction(() => __game.S.cards?.open);
  await p.waitForTimeout(1300);
  while (await p.$('.card-get .btn')) { await p.dispatchEvent('.card-get .btn', 'pointerdown'); await p.waitForTimeout(150); }
}

/** 시험 장면을 #stage 위에 세우고 window.__decoTest 를 만든다. 카메라는 문 앞 마당(-8, -1) 쪽, 1 땅 단위 = 60 px */
export async function mountHarness(p) {
  await p.evaluate(async () => {
    if (window.__decoTest) return;
    const THREE = await import('./vendor/three/three.module.js');
    const { loadTownGLBs, buildTownGroundGLB } = await import('./js/game/town_props.js');
    const { DECO } = await import('./js/data/deco_shop.js');
    const ED = await import('./js/ui/deco_edit.js');
    const CORE = await import('./js/core/deco.js');
    const bus = await import('./js/core/bus.js');
    const loaded = await loadTownGLBs(THREE, { base: 'assets/models/', only: new Set(DECO.map((d) => d.glb)), maxTex: 256 });
    const W = 1280, H = 720;
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    const host = document.createElement('div'); host.id = 'deco-test'; host.className = 'town';
    host.style.cssText = 'position:absolute;inset:0;z-index:40;background:#bfe3a1';
    host.append(canvas); document.querySelector('#stage').append(host);
    const r = new THREE.WebGLRenderer({ canvas, antialias: true }); r.setSize(W, H, false); r.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcfe8b8);
    scene.add(new THREE.HemisphereLight(0xfff6ea, 0xb59c7c, 2.3));
    const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(-18, 30, 14); scene.add(sun);
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xbfe3a1 })));
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 400);
    const look = new THREE.Vector3(-8, 0, -1); cam.zoom = 60; const P = 55 * Math.PI / 180;
    const place = () => { cam.position.set(look.x, Math.sin(P) * 80, look.z + Math.cos(P) * 80); cam.lookAt(look); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
    place();
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v = new THREE.Vector3();
    const toGround = (sx, sy) => { ray.setFromCamera({ x: sx / W * 2 - 1, y: -(sy / H * 2 - 1) }, cam); ray.ray.intersectPlane(plane, v); return { x: v.x, z: v.z }; };
    const toScreen = (x, y, z) => { v.set(x, y, z).project(cam); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H }; };
    const objs = new Map();
    const build = () => { for (const o of objs.values()) scene.remove(o); objs.clear(); for (const d of CORE.decoRenderList(__game.S)) { const o = buildTownGroundGLB(THREE, d.glb, loaded.glbs, d.x, d.z, d.rot, d.s); if (o) { scene.add(o); objs.set(d.uid, o); } } };
    build();
    const T = window.__decoTest = { toScreen, exits: [], grants: [], ED, CORE, objs, build };
    bus.on('grant', (rw, src) => T.grants.push([src, rw]));
    const adapter = {
      root: host, THREE, scene, view: { w: W, h: H }, toGround, toScreen,
      panBy: (dx, dy) => { const a = toGround(0, 0), b = toGround(dx, dy); look.x -= b.x - a.x; look.z -= b.z - a.z; place(); },
      zoomBy: (f) => { cam.zoom = Math.max(30, Math.min(140, cam.zoom * f)); cam.updateProjectionMatrix(); },
      makeObj: (glb, s) => buildTownGroundGLB(THREE, glb, loaded.glbs, 0, 0, 0, s),
      objOf: (uid) => objs.get(uid) || null,
      onExit: (changed) => { T.exits.push(changed); if (changed) build(); },
    };
    T.enter = () => ED.enterDecoEdit(adapter);
    T.visible = () => [...objs.values()].filter((o) => o.visible && o.parent).length;
    const loop = () => { r.render(scene, cam); ED.decoEditFrame(); T.raf = requestAnimationFrame(loop); };
    loop();
  });
}
