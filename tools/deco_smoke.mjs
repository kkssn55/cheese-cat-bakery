#!/usr/bin/env node
// 마을 꾸미기 스모크(헤드리스 브라우저): ① #100 상점 창(ui/deco_shop.js)에서 사고 · 팔기 ② 꾸미기 모드(ui/deco_edit.js)로 놓기 · 끌기 · 돌리기 · 되돌리기 · 완료.
// ②는 마을 화면 대신 작은 시험 장면(진짜 three · 진짜 마을 GLB)을 어댑터로 붙인다 — 마을 화면 연결 전에도 편집기 전체를 돌려 본다.
//   node tools/deco_smoke.mjs            (npm test 에 들어 있다)
//   node tools/deco_smoke.mjs --shots    (docs/screenshots/deco_shop.png · deco_edit.png 도 찍는다)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const www = path.join(root, 'www');
const SHOTS = process.argv.includes('--shots');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: SHOTS ? 2 : 1 });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
const tap = (sel) => p.dispatchEvent(sel, 'pointerdown');
const S = () => p.evaluate(() => JSON.parse(JSON.stringify(__game.S)));
const step = (name) => console.log('  ✓', name);
const modalOk = async () => { await p.waitForSelector('.modal .btn:not(.ghost)'); await tap('.modal .btn:not(.ghost)'); };

try {
  await p.goto(url);
  await p.waitForSelector('#title:not([hidden])');
  await p.mouse.click(900, 400);
  await p.fill('#name-input', '모찌'); await tap('#name-ok');
  await p.waitForFunction(() => __game.S.cards?.open);
  await p.waitForTimeout(1300);
  while (await p.$('.card-get .btn')) { await tap('.card-get .btn'); await p.waitForTimeout(150); }
  await p.evaluate(() => { Object.assign(__game.S, { gold: 20000, gems: 300, shopLv: 2 }); __game.S.goal.i = 99; });
  await p.waitForTimeout(400);

  // ① 상점 창(#100 ui/deco_shop.js). HUD 메뉴 '마을 꾸미기'는 이제 마을 꾸미기 상점(#104 town_edit)을 연다 → tools/rival_e2e.mjs 가 본다
  await p.evaluate(() => import('./js/ui/deco_shop.js').then((m) => m.openDecoShop()));
  await p.waitForSelector('.deco-panel .deco-card');
  const cards = await p.$$eval('.deco-panel .deco-grid > .deco-card', (els) => els.length);
  assert.ok(cards >= 50, `카드 ${cards}`);
  assert.equal(await p.$$eval('.deco-deals .deco-card', (els) => els.length), 3, '오늘의 추천 3');
  assert.equal(await p.$$eval('.deco-setcard', (els) => els.length), 3, '세트 3');
  const lockedImg = await p.$eval('.deco-panel .deco-grid > .deco-card.locked img', (i) => i.complete && i.naturalWidth > 0);
  assert.ok(lockedImg, '아이콘이 읽힌다');
  step(`상점 창: 장식 ${cards} · 오늘의 추천 3 · 세트 3 · 잠긴 장식은 '가게 N단계'`);

  const notDeal = await p.evaluate(() => import('./js/data/deco_shop.js').then((m) => { const d = m.dailyDeals(); return ['d_tulip_bed', 'd_rose_bush', 'd_mailbox', 'd_shrubs'].filter((id) => !d.includes(id)); }));
  const coinId = notDeal[0];
  const g0 = (await S()).gold;
  await tap(`.deco-panel .deco-grid > [data-deco="${coinId}"] [data-buy-gold]`);
  await p.waitForFunction((id) => __game.S.deco?.inv?.[id] === 1, coinId);
  const price = await p.evaluate((id) => import('./js/data/deco_shop.js').then((m) => m.DECO_BY_ID[id].gold), coinId);
  assert.equal((await S()).gold, g0 - price, '코인이 값만큼 줄었다');
  await tap(`.deco-panel .deco-grid > [data-deco="${coinId}"] [data-buy-gold]`);
  await p.waitForFunction((id) => __game.S.deco.inv[id] === 2, coinId);
  step(`코인으로 바로 산다(${coinId} ×2, -${price * 2})`);

  const gem0 = (await S()).gems;
  await tap('.deco-panel .deco-grid > [data-deco="d_cat_calico"] [data-buy-gems]');
  await p.waitForSelector('.modal-msg');
  assert.match(await p.textContent('.modal-msg'), /젤리/);
  await modalOk();
  await p.waitForFunction(() => __game.S.deco.inv.d_cat_calico === 1);
  assert.ok((await S()).gems < gem0);
  step('젤리는 한 번 묻고 산다');

  const lvLocked = await p.$eval('.deco-panel .deco-grid > [data-deco="d_tiny_cottage"]', (el) => el.classList.contains('locked') && /5단계/.test(el.textContent));
  assert.ok(lvLocked, '5단계 장식은 잠겨 있다');

  await tap('[data-deco-tab="inv"]');
  await p.waitForSelector(`[data-sell="${coinId}"]`);
  if (SHOTS) { await tap('[data-deco-tab="shop"]'); await p.waitForTimeout(600); await p.screenshot({ path: path.join(root, 'docs/screenshots/deco_shop.png') }); await tap('[data-deco-tab="inv"]'); await p.waitForSelector(`[data-sell="${coinId}"]`); }
  const gs = (await S()).gold;
  await tap(`[data-sell="${coinId}"]`);
  await modalOk();
  await p.waitForFunction((id) => __game.S.deco.inv[id] === 1, coinId);
  assert.equal((await S()).gold, gs + Math.floor(price * 0.3), '판 값 = 30%');
  assert.ok(!(await p.$('[data-sell="d_cat_calico"]')), '젤리 장식은 팔기 버튼이 없다');
  await tap('.deco-panel .x');
  step('보관함: 코인 장식은 30% 에 팔고, 젤리 장식은 못 판다');

  // ② 꾸미기 모드: 시험 장면에 붙인다
  await p.evaluate(async () => {
    const THREE = await import('./vendor/three/three.module.js');
    const { loadTownGLBs, buildTownGroundGLB } = await import('./js/game/town_props.js');
    const { DECO } = await import('./js/data/deco_shop.js');
    const ED = await import('./js/ui/deco_edit.js');
    const { decoRenderList } = await import('./js/core/deco.js');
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
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xbfe3a1 })); scene.add(ground);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(80, 4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe8d6b0 })); road.position.set(0, 0.01, 3); scene.add(road);
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 400);
    const look = new THREE.Vector3(-8, 0, -1), k = 60; // 1 땅 단위 = 60 px
    cam.zoom = k; const P = 55 * Math.PI / 180;
    const place = () => { cam.position.set(look.x, look.y + Math.sin(P) * 80, look.z + Math.cos(P) * 80); cam.lookAt(look); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
    place();
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v = new THREE.Vector3();
    const toGround = (sx, sy) => { ray.setFromCamera({ x: sx / W * 2 - 1, y: -(sy / H * 2 - 1) }, cam); ray.ray.intersectPlane(plane, v); return { x: v.x, z: v.z }; };
    const toScreen = (x, y, z) => { v.set(x, y, z).project(cam); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H }; };
    const objs = new Map();
    const build = () => { for (const o of objs.values()) scene.remove(o); objs.clear(); for (const d of decoRenderList(__game.S)) { const o = buildTownGroundGLB(THREE, d.glb, loaded.glbs, d.x, d.z, d.rot, d.s); if (o) { scene.add(o); objs.set(d.uid, o); } } };
    build();
    const T = window.__decoTest = { toScreen, exits: [], ED };
    const adapter = {
      root: host, THREE, scene, view: { w: W, h: H }, toGround, toScreen,
      panBy: (dx, dy) => { const a = toGround(0, 0), b = toGround(dx, dy); look.x -= b.x - a.x; look.z -= b.z - a.z; place(); },
      zoomBy: (f) => { cam.zoom = Math.max(30, Math.min(140, cam.zoom * f)); cam.updateProjectionMatrix(); },
      makeObj: (glb, s) => buildTownGroundGLB(THREE, glb, loaded.glbs, 0, 0, 0, s),
      objOf: (uid) => objs.get(uid) || null,
      onExit: (changed) => { T.exits.push(changed); if (changed) build(); },
    };
    T.enter = () => ED.enterDecoEdit(adapter);
    const loop = () => { r.render(scene, cam); ED.decoEditFrame(); T.raf = requestAnimationFrame(loop); };
    loop();
  });
  const st = () => p.evaluate(() => __decoTest.ED.decoEditState());
  const scr = (x, z) => p.evaluate(([x, z]) => __decoTest.toScreen(x, 0, z), [x, z]);
  const click = async (x, z) => { const s = await scr(x, z); await p.mouse.click(s.x, s.y); await p.waitForTimeout(60); };

  await p.evaluate(() => __decoTest.enter());
  await p.waitForSelector('#deco-drawer [data-inv]');
  assert.deepEqual(Object.keys((await st()).inv).sort(), ['d_cat_calico', coinId].sort());
  step('꾸미기 모드: 서랍에 보관함(산 것) · 내 땅 표시');

  await tap(`#deco-drawer [data-inv="${coinId}"]`);
  let s1 = await st();
  assert.ok(s1.sel && s1.sel.uid === 0, '유령이 생긴다');
  await click(-1, -7); // 확장 예정지(내 땅 아님)
  { const q = await st(); assert.match(q.sel.bad || '', /길|내 땅/, '내 땅 밖은 빨강 ' + JSON.stringify(q.sel)); }
  assert.ok(await p.$('#deco-ok[disabled]'));
  await click(-11, -2);
  s1 = await st();
  assert.equal(s1.sel.bad, null, `문 앞 마당은 초록 (${s1.sel.bad})`);
  assert.deepEqual([s1.sel.x, s1.sel.z], [-11, -2]);
  await tap('#deco-rot');
  assert.equal((await st()).sel.rot, Math.PI / 4);
  await tap('#deco-ok');
  s1 = await st();
  assert.equal(s1.placed, 1); assert.equal(s1.sel, null); assert.equal(s1.inv[coinId], undefined);
  step('카드 → 유령 → 내 땅 밖은 빨강 · 내 땅은 초록 → 돌리기 → ✓ 놓기');

  await tap('#deco-drawer [data-inv="d_cat_calico"]');
  const g = (await st()).sel;
  const from = await scr(g.x, g.z), to = await scr(-7, -3);
  await p.mouse.move(from.x, from.y - 10); await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(from.x + (to.x - from.x) * i / 8, from.y - 10 + (to.y - from.y) * i / 8);
  await p.mouse.up();
  const dragged = (await st()).sel;
  assert.ok(Math.hypot(dragged.x + 7, dragged.z + 3) <= 1, `끌어 옮겼다 → ${dragged.x},${dragged.z}`);
  if (SHOTS) await p.screenshot({ path: path.join(root, 'docs/screenshots/deco_edit.png') });
  await tap('#deco-ok');
  assert.equal((await st()).placed, 2);
  await click(-11, -2);
  assert.equal((await st()).sel?.uid > 0, true, '놓인 장식을 톡 → 고르기');
  await tap('#deco-store');
  assert.equal((await st()).placed, 1);
  await tap('#deco-undo');
  assert.equal((await st()).placed, 2, '되돌리기');
  assert.equal((await S()).deco.placed.length, 0, '완료 전에는 세이브가 그대로');
  step('유령 끌어 옮기기 · 놓인 장식 고르기 → 보관 → 되돌리기 (세이브는 그대로)');

  await tap('#deco-done');
  await p.waitForFunction(() => !__decoTest.ED.decoEditing());
  const sv = await S();
  assert.equal(sv.deco.placed.length, 2);
  assert.deepEqual(await p.evaluate(() => __decoTest.exits), [true]);
  assert.equal(await p.$('#deco-drawer'), null, '서랍이 걷혔다');
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('cheesecat.save.v1')).deco.placed.length);
  assert.equal(saved, 2, '저장됐다');
  step('완료 → 세이브 · 마을이 다시 세운다(onExit true)');

  await p.evaluate(() => __decoTest.enter());
  await p.waitForSelector('#deco-clear');
  await tap('#deco-clear'); await modalOk();
  await p.waitForFunction(() => __decoTest.ED.decoEditState().placed === 0);
  await tap('#deco-cancel-all'); await modalOk();
  await p.waitForFunction(() => !__decoTest.ED.decoEditing());
  assert.equal((await S()).deco.placed.length, 2, '취소하면 그대로');
  assert.deepEqual(await p.evaluate(() => __decoTest.exits), [true, false]);
  step('모두 보관 → 취소(묻고) → 세이브 그대로');

  assert.deepEqual(errors, [], '콘솔 오류 없음');
  console.log('마을 꾸미기 스모크 통과');
} catch (e) {
  console.error('실패:', e.message);
  console.error(errors.join('\n'));
  await p.screenshot({ path: '/tmp/deco_smoke_fail.png' }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
