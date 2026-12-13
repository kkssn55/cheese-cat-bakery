#!/usr/bin/env node
// 마을 구역 소품(game/town_props.js) 브라우저 테스트: 코드 도형 30종이 선언한 자리 · 크기 안에 그려지는지,
// 3D 슬롯(town.json + town_<id>.glb)이 있으면 GLB 로 바뀌고, 없거나 깨지면 그 소품만 코드 도형 + 경고 한 줄인지.
//   node tools/town_props_test.mjs [--shot <png 경로>]   (--shot: 후반 상태 마을 소품을 55° 로 내려다본 그림)
// 실제 소품 GLB 는 저장소에 없다. GLB 경로는 테스트용 meshopt GLB(tools/fixtures/meshopt_test.glb)를 page.route 로 끼워 확인한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(new URL(import.meta.url).pathname);
const www = path.resolve(here, '../www');
const FIXTURE = fs.readFileSync(path.join(here, 'fixtures/meshopt_test.glb'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/town_props_test.html') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#bfe09a"><canvas id="c" width="1280" height="720"></canvas></body>');
  const file = path.join(www, u);
  if (!file.startsWith(www) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/town_props_test.html`;
const si = process.argv.indexOf('--shot'), SHOT = si > 0 ? process.argv[si + 1] : null;
const browser = await chromium.launch();
const step = (s) => console.log(`  ✓ ${s}`);

/** models: { 'town.json': body | null(404), 'town_<id>.glb': Buffer | string(깨짐) } — 없는 키는 실제 파일(없으면 404) */
async function open(models) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], warns = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text());
    if (m.type() === 'warning' && m.text().includes('[마을 소품]')) warns.push(m.text());
  });
  if (models) await p.route('**/assets/models/town**', (r) => {
    const key = r.request().url().split('/assets/models/')[1].split('?')[0];
    if (!(key in models)) return r.continue();
    const v = models[key];
    if (v == null) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: key.endsWith('.json') ? 'application/json' : 'model/gltf-binary', body: typeof v === 'object' && !Buffer.isBuffer(v) ? JSON.stringify(v) : v });
  });
  await p.goto(URL0);
  return { p, errors, warns };
}

/** 후반 상태로 모든 구역 소품을 짓고, 소품마다 마을 좌표 바운딩 박스 · 출처를 돌려준다(필요하면 그림도) */
const build = (p, shot) => p.evaluate(async (shot) => {
  const THREE = await import('/vendor/three/three.module.js');
  const C = await import('/js/data/town_content.js');
  const T = await import('/js/game/town_props.js');
  const S = { goal: { i: 99 }, shopLv: 5, decor: Object.fromEntries([...Array(12)].map((_, i) => ['d' + i, true])), cards: Object.fromEntries([...Array(12)].map((_, i) => ['c' + i, 1])),
    stats: { visits: 5000, pets: 999 }, stations: { pantry: 15 }, helpers: { a: 1, b: 1, c: 1, d: 1, e: 1 }, mini: { plays: 99 } };
  const ids = C.TOWN_ZONE_IDS.flatMap((z) => C.zoneProps(S, z));
  const kit = T.townPropKit(THREE);
  const loaded = await T.loadTownGLBs(THREE, { base: '/assets/models/' });
  const { group, src } = T.buildTownProps(THREE, kit, ids, loaded.glbs);
  const base = {};
  for (const id of C.zoneBase(S, 'farm')) {
    const o = T.buildTownBase(THREE, id, loaded.glbs);
    if (!o) { base[id] = null; continue; }
    o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); let meshes = 0; o.traverse((m) => { if (m.isMesh) meshes++; });
    base[id] = { min: b.min.toArray(), max: b.max.toArray(), meshes };
  }
  const scene = new THREE.Scene(); scene.add(group);
  group.updateMatrixWorld(true);
  const boxes = {};
  for (const o of group.children) {
    const b = new THREE.Box3().setFromObject(o);
    let meshes = 0; o.traverse((m) => { if (m.isMesh) meshes++; });
    boxes[o.userData.townProp] = { min: b.min.toArray(), max: b.max.toArray(), meshes };
  }
  let px = 0;
  if (shot) {
    // 마을 화면과 같은 각도(55°)의 직교 카메라 + 구역 바닥 + 기본 건물 자리(납작한 상자)로 소품만 보이게
    const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0xbfe09a); renderer.setSize(1280, 720, false);
    const cam = new THREE.OrthographicCamera(-34, 34, 19, -19, -100, 200);
    const pitch = 55 * Math.PI / 180;
    cam.position.set(0, Math.sin(pitch) * 60, Math.cos(pitch) * 60); cam.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c7a8, 1.6)); const sun = new THREE.DirectionalLight(0xfff2e0, 1.4); sun.position.set(-8, 20, 12); scene.add(sun);
    for (const [id, [x0, z0, x1, z1]] of Object.entries(C.ZONE_RECT)) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 0.3, 0.06, z1 - z0 - 0.3), new THREE.MeshLambertMaterial({ color: { bakery: 0xf6c98f, front: 0xf3dfc0, lot: 0xe6d2a8, plaza: 0xf1e4cf, shops: 0xf5d9c9, farm: 0xd9e6a3, station: 0xdfe3ee, park: 0xbfe3a1, homes: 0xf4d6b8 }[id] }));
      m.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2); scene.add(m);
    }
    const road = new THREE.MeshLambertMaterial({ color: 0xd9c7a6 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(66, 0.08, 4), road); r1.position.set(0, 0.04, 3); scene.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(4, 0.08, 20), road); r2.position.set(3, 0.04, 13); scene.add(r2);
    renderer.render(scene, cam);
    const g = renderer.getContext(), buf = new Uint8Array(4 * 1280 * 720);
    g.readPixels(0, 0, 1280, 720, g.RGBA, g.UNSIGNED_BYTE, buf);
    for (let i = 0; i < buf.length; i += 4) if (Math.abs(buf[i] - 0xbf) + Math.abs(buf[i + 1] - 0xe0) + Math.abs(buf[i + 2] - 0x9a) > 30) px++;
    renderer.dispose();
  }
  kit.dispose(); T.disposeTownGLBs(loaded.glbs);
  return { ids, src, boxes, loaded: { ready: loaded.ready, loaded: loaded.loaded, failed: loaded.failed }, props: C.TOWN_PROPS, base, baseDefs: C.TOWN_BASE, px };
}, shot);

/** 코드 도형이 선언한 자리 · 크기 안에 있는지 (GLB 맞춤과 같은 기준) */
function checkFit(id, box, def, tol = 0.25) {
  const [x0, y0, z0] = box.min, [x1, y1, z1] = box.max;
  assert.ok(box.meshes > 0, `${id}: 도형이 있다`);
  assert.ok(y1 - Math.max(0, y0) <= def.h * 1.3 + 0.15 || def.mount === 'wall', `${id}: 높이 ${(y1 - y0).toFixed(2)} ≤ h ${def.h}`);
  if (def.mount === 'ground' || def.mount === 'water') {
    const [w, d] = def.foot, c = Math.abs(Math.cos(def.rot || 0)), s = Math.abs(Math.sin(def.rot || 0));
    const hw = (w * c + d * s) / 2 + tol, hd = (w * s + d * c) / 2 + tol;
    assert.ok(x0 >= def.at[0] - hw && x1 <= def.at[0] + hw && z0 >= def.at[1] - hd && z1 <= def.at[1] + hd,
      `${id}: 바닥 ${[(x1 - x0).toFixed(2), (z1 - z0).toFixed(2)]} 가 자리 ${def.foot} 안 (중심 ${def.at})`);
    assert.ok(y0 >= -0.01, `${id}: 땅 아래로 안 들어감`);
  }
}

try {
  console.log('마을 구역 소품');

  // 1) 지금 저장소: town.json ready 비어 있음 → GLB 요청 0, 소품 30종 모두 코드 도형, 자리 · 크기 안, 경고 0
  {
    const { p, errors, warns } = await open(null);
    const asked = [];
    p.on('request', (r) => { if (/assets\/models\/town_/.test(r.url())) asked.push(r.url()); });
    const r = await build(p, SHOT);
    assert.equal(r.ids.length, 30);
    assert.deepEqual(r.loaded, { ready: [], loaded: [], failed: [] });
    assert.deepEqual(asked, [], 'GLB 를 하나도 요청하지 않는다');
    assert.deepEqual(r.base, { farm_wheat: null }, '밀밭 GLB 없음 → null (마을이 원래 밀밭 6줄을 그린다)');
    const bad = [];
    for (const id of r.ids) { assert.equal(r.src[id], 'code'); try { checkFit(id, r.boxes[id], r.props[id]); } catch (e) { bad.push(e.message); } }
    assert.deepEqual(bad, [], '코드 도형이 선언한 자리 · 크기를 벗어남:\n' + bad.join('\n'));
    if (SHOT) {
      assert.ok(r.px > 20000, '소품이 그려졌다: ' + r.px);
      await p.locator('#c').screenshot({ path: SHOT });
    }
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
  }
  step('반입 없음(지금) → GLB 요청 0 · 소품 30종 코드 도형 · 밀밭은 마을 코드 도형 그대로 · 선언한 자리/크기 안 · 경고 0 · 오류 0');

  // 2) GLB 반입: 풍선 수레 = 테스트 GLB → GLB 로, 자리(foot · h)에 맞춰 줄임. 건초 = 깨진 파일, 시소 = 없음, ghost = 모르는 이름 → 그 소품만 코드 도형, 경고 한 줄
  {
    const { p, errors, warns } = await open({
      'town.json': { ready: ['plaza_balloon_cart', 'farm_hay', 'park_seesaw', 'ghost', 'farm_wheat', 'shops_flower_cart'], rejected: { shops_flower_cart: '큰 타원 눈' } },
      'town_plaza_balloon_cart.glb': FIXTURE, 'town_farm_wheat.glb': FIXTURE, 'town_farm_hay.glb': 'not a glb', 'town_park_seesaw.glb': null,
      'town_shops_flower_cart.glb': FIXTURE, // 멀쩡한 파일이어도 탈락(rejected)이면 읽지 않는다
    });
    const asked = [];
    p.on('request', (q) => { if (/town_shops_flower_cart/.test(q.url())) asked.push(q.url()); });
    const r = await build(p);
    assert.deepEqual(asked, [], '탈락한 꽃수레 GLB 는 요청하지 않는다');
    assert.equal(r.src.shops_flower_cart, 'code', '탈락 → 코드 도형');
    assert.deepEqual(r.loaded.loaded.sort(), ['farm_wheat', 'plaza_balloon_cart']);
    assert.ok(r.base.farm_wheat?.meshes > 0, '밀밭 GLB → 바닥 교체');
    checkFit('farm_wheat(glb)', r.base.farm_wheat, r.baseDefs.farm_wheat, 0.02);
    assert.deepEqual(r.loaded.failed.map(([id]) => id).sort(), ['farm_hay', 'ghost', 'park_seesaw', 'shops_flower_cart']);
    assert.equal(r.src.plaza_balloon_cart, 'glb'); assert.equal(r.src.farm_hay, 'code'); assert.equal(r.src.park_seesaw, 'code');
    checkFit('plaza_balloon_cart(glb)', r.boxes.plaza_balloon_cart, r.props.plaza_balloon_cart, 0.02);
    const b = r.boxes.plaza_balloon_cart;
    assert.ok(Math.abs(b.min[1]) < 0.01, 'GLB 바닥이 땅에 닿는다');
    assert.equal(warns.length, 1, '경고 한 줄: ' + warns.join(' / '));
    for (const id of ['farm_hay', 'park_seesaw', 'ghost', 'shops_flower_cart']) assert.ok(warns[0].includes(id), `경고에 ${id}`);
    assert.ok(warns[0].includes('슬롯에 없는 이름') && warns[0].includes('탈락 · 반입 금지'));
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('GLB 반입(테스트 meshopt GLB) → 그 소품 · 밀밭 바닥만 GLB · 자리에 맞춰 줄임 · 깨짐/없음/모르는 이름 · 탈락(꽃수레)은 코드 도형 · 탈락 파일은 요청도 안 함 · 경고 1줄');

  // 3) town.json 없음 · 깨짐 → 모두 코드 도형, 경고 한 줄
  for (const [label, body] of [['없음', null], ['깨짐', '{ broken']]) {
    const { p, errors, warns } = await open({ 'town.json': body });
    const r = await build(p);
    assert.ok(r.ids.every((id) => r.src[id] === 'code'));
    assert.equal(warns.length, 1, label + ': ' + warns.join(' / ')); assert.deepEqual(errors, []);
    await p.close();
  }
  step('town.json 없음 · 깨짐 → 소품 모두 코드 도형 · 경고 1줄 · 오류 0');

  // 4) 마을 연결 한 곳(game/town_layer.js createTownLayer): 새 게임 상태에서 소품 = 열린 구역 0단계만, 바닥 교체 3곳 —
  //    밀밭 · 베이커리 건물 = 테스트 GLB → Group(자리에 맞춤, 마을은 코드 도형을 건너뜀), 분수 = 깨진 파일 → null(마을이 코드 분수), 경고 한 줄
  {
    const { p, errors, warns } = await open({
      'town.json': { ready: ['farm_wheat', 'bakery_building', 'plaza_fountain'] },
      'town_farm_wheat.glb': FIXTURE, 'town_bakery_building.glb': FIXTURE, 'town_plaza_fountain.glb': 'broken',
    });
    const r = await p.evaluate(async () => {
      const THREE = await import('/vendor/three/three.module.js');
      const C = await import('/js/data/town_content.js');
      const { createTownLayer } = await import('/js/game/town_layer.js');
      const S = { goal: { i: 0 }, shopLv: 1, decor: {}, cards: {}, stats: { visits: 0, pets: 0 }, stations: { pantry: 1 }, helpers: {}, mini: { plays: 0 } };
      const before = JSON.stringify(S);
      const L = await createTownLayer(THREE, S, { base: '/assets/models/' });
      const box = (o) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return { min: b.min.toArray(), max: b.max.toArray(), meshes: (() => { let n = 0; o.traverse((m) => { if (m.isMesh) n++; }); return n; })() }; };
      const out = {
        props: L.props.children.length, ids: L.ids, src: L.src, loaded: L.loaded.slice().sort(), failed: L.failed.map(([id]) => id),
        useCode: Object.fromEntries(Object.keys(C.TOWN_BASE).map((id) => [id, L.useCode(id)])),
        boxes: Object.fromEntries(Object.entries(L.base).filter(([, o]) => o).map(([id, o]) => [id, box(o)])),
        open: { plaza: L.open('plaza'), farm: L.open('farm') }, info: L.info('farm').name, defs: C.TOWN_BASE, same: JSON.stringify(S) === before,
      };
      L.dispose(); L.dispose(); // 두 번 불러도 안전
      return out;
    });
    assert.equal(r.props, 0, '새 게임: 0단계 구역에는 아직 소품이 없다'); assert.deepEqual(r.ids, []);
    assert.deepEqual(r.loaded, ['bakery_building', 'farm_wheat']); assert.deepEqual(r.failed, ['plaza_fountain']);
    assert.deepEqual(r.useCode, { farm_wheat: false, bakery_building: false, plaza_fountain: true });
    assert.deepEqual([r.src.farm_wheat, r.src.bakery_building, r.src.plaza_fountain], ['glb', 'glb', 'code']);
    for (const id of ['farm_wheat', 'bakery_building']) checkFit(`${id}(glb)`, r.boxes[id], r.defs[id], 0.02);
    assert.deepEqual(r.open, { plaza: false, farm: true }); assert.equal(r.info, '밀밭'); assert.ok(r.same, '세이브를 바꾸지 않는다');
    assert.equal(warns.length, 1, '경고 한 줄: ' + warns.join(' / ')); assert.ok(warns[0].includes('plaza_fountain'));
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('마을 연결(createTownLayer): 새 게임 소품 0 · 밀밭 · 베이커리 건물 GLB 는 자리에 맞춰 교체 · 깨진 분수는 코드 분수 그대로 · 경고 1줄 · 세이브 그대로');
  console.log('PASS');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
