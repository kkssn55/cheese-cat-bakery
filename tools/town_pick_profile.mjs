// 장식 선택을 실시간 렌더링까지 구간별로 측정한다. 테스트용 서버 응답에 계측만 추가한다.
// node tools/town_pick_profile.mjs [대상 저장소 경로] [결과 JSON] [새 브라우저 횟수]
// 기존 town_edit_e2e와 동일하게 장식 탭을 누른 200ms 뒤 첫 우체통을 고른다. 시간 제한은 건드리지 않는다.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..'));
const { serve, newGame } = await import(pathToFileURL(join(root, 'tools/deco_harness.mjs')));
const { server, url } = serve();
const mark = (name, at) => [at, 'globalThis.__mark(' + JSON.stringify(name) + '); ' + at];
const model = (name, at) => [at, "if (id === 'hamlet_mailbox') globalThis.__mark('" + name + "'); " + at];
const patches = {
  '/js/ui/town_edit.js': [
    mark('handler', 'const d = DECO_BY_ID[id];\n  if (!invCount(S, id))'),
    mark('clone', 'let obj = e.api.glbObj(d.glb, d.s);'),
    mark('load', 'await e.api.loadExtra([d.glb]);'),
    mark('spot', 'const [x, z] = startSpot(t, id);'),
    mark('add', 'obj.userData.dyn = true; e.api.scene.add(obj);\n  sfx.tap(); showSel(t);'),
    ['sfx.tap(); showSel(t);\n}', "sfx.tap(); showSel(t); globalThis.__mark('tools');\n}"],
  ],
  '/js/game/town_props.js': [
    model('modelStart', 'const gltf = await Promise.race(['),
    ['.then((u) => { source = u; return loader.loadAsync(u); }),', ".then((u) => { source = u; if (id === 'hamlet_mailbox') globalThis.__mark('request'); return loader.loadAsync(u); }),"],
    ['let meshes = 0;\n      gltf.scene.traverse', "if (id === 'hamlet_mailbox') globalThis.__mark('decoded'); let meshes = 0;\n      gltf.scene.traverse"],
    model('lod', 'try { out.lods[id] = await buildTownLODs(THREE, gltf.scene); }'),
    ['= await buildTownLODs(THREE, gltf.scene); }', "= await buildTownLODs(THREE, gltf.scene); if (id === 'hamlet_mailbox') globalThis.__mark('lodEnd'); }"],
  ],
  '/js/ui/town.js': [['renderer.render(scene, camera);', `
    const proof = t.edit?.sel?.id === 'd_mailbox' && t.edit.sel.obj?.parent && !globalThis.__measure?.render;
    if (proof) globalThis.__mark('render');
    renderer.render(scene, camera);
    if (proof) {
      globalThis.__mark('submitted');
      requestAnimationFrame(() => globalThis.__mark('frame'));
    }`]],
};
const src = new Map();
for (const [path, changes] of Object.entries(patches)) {
  let js = readFileSync(join(root, 'www', path), 'utf8');
  for (const [needle, replacement] of changes) {
    if (!js.includes(needle)) throw Error(path + '에서 계측 위치를 확인하세요 ' + needle);
    if (path.endsWith('/town_edit.js')) {
      const at = js.indexOf('async function pickItem(');
      if (at < 0 || !js.slice(at).includes(needle)) throw Error('pickItem 계측 불가 ' + needle);
      js = js.slice(0, at) + js.slice(at).replace(needle, replacement);
    } else js = js.replace(needle, replacement);
  }
  src.set(path, js);
}
const original = server.listeners('request')[0];
server.removeListener('request', original);
server.on('request', (req, res) => {
  const body = src.get(req.url.split('?')[0]);
  if (body) return res.writeHead(200, { 'content-type': 'application/javascript' }).end(body);
  original(req, res);
});

const report = [];
try {
  for (let i = 0; i < +(process.argv[4] || 1); i++) {
    const browser = await chromium.launch();
    try {
      const touch = process.env.PICK_TOUCH === '1';
      const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: touch });
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      await p.addInitScript(() => {
        const tasks = [];
        if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
          new PerformanceObserver(rows => tasks.push(...rows.getEntries().map(e => [e.startTime, e.duration]))).observe({ type: 'longtask' });
        }
        performance.setResourceTimingBufferSize(3000);
        globalThis.__tasks = tasks;
        globalThis.__mark = key => {
          if (window.__measure && !(key in window.__measure)) window.__measure[key] = performance.now();
        };
        document.addEventListener('pointerdown', e => {
          if (!e.target.closest('[data-card="d_mailbox"]')) return;
          window.__measure = { tap: e.timeStamp, received: performance.now() };
          requestAnimationFrame(() => __mark('nextRAF'));
        }, true);
      });
      await newGame(p, url);
      await p.evaluate(async () => {
        window.__T = await import('/js/ui/town.js');
        Object.assign(__game.S, { gold: 50000, gems: 500 });
        __game.S.goal.i = 0;
        __game.Town.openTown('door');
      });
      await p.waitForFunction(() => __T.townState() && !__T.townState().loading && !document.querySelector('#town.loading'));
      if (touch) {
        await p.setViewportSize({ width: 852, height: 393 });
        await p.waitForTimeout(250);
      }
      const tap = sel => touch ? p.tap(sel) : p.dispatchEvent(sel, 'pointerdown');
      await tap('#town-deco');
      await p.waitForSelector('#town-edit');
      await tap('[data-deco-tab="decor"]');
      await p.waitForTimeout(200);
      const selector = '#town-edit [data-card="d_mailbox"]';
      // Playwright locator.tap()의 안정성 대기/자동 스크롤과 입력 지연을 분리한다.
      const target = touch && await p.evaluate(sel => {
        const el = document.querySelector(sel);
        const rect = el.getBoundingClientRect();
        const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
        if (!el.contains(document.elementFromPoint(x, y))) throw Error('우체통 카드 중앙을 바로 누를 수 없음');
        return { x, y };
      }, selector);
      const t0 = performance.now();
      if (touch) await p.touchscreen.tap(target.x, target.y);
      else await tap(selector);
      const dispatch = Math.round(performance.now() - t0);
      let timeout = false;
      try { await p.waitForFunction(() => __measure?.frame, null, { timeout: 10000, polling: 30 }); }
      catch (e) { if (e.name !== 'TimeoutError') throw e; timeout = true; }
      const row = await p.evaluate(() => {
        const { tap, ...marks } = window.__measure;
        const ms = n => Math.round((n - tap) * 10) / 10;
        const timing = Object.fromEntries(Object.entries(marks).map(([key, v]) => [key, ms(v)]));
        const resources = performance.getEntriesByType('resource').filter(e => /town(_hamlet_mailbox\.glb|\.json)/.test(e.name));
        const files = resources.slice(-5).map(e => [e.name.split('/').pop(), ms(e.startTime), ms(e.responseEnd), e.encodedBodySize]);
        return { timing, files, tasks: __tasks.filter(([at, len]) => at + len > tap).map(([at, len]) => [ms(at), Math.round(len)]).slice(0, 8),
          scene: __T.townEditInfo(), preview: __T.townPreviewInfo(), pressToTools: document.querySelector('#tdeco-ok')?.offsetWidth > 0 };
      });
      const data = { ...row, touch, target, timeout, dispatch, errors };
      report.push(data);
      console.log(JSON.stringify(data));
      if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(report, null, 2));
      assert.deepEqual(errors, []);
      if (!timeout) {
        assert(['received', 'handler', 'clone', 'spot', 'add', 'tools', 'render', 'submitted', 'frame'].every(key => key in row.timing));
        assert.equal(row.scene.sel, 'd_mailbox');
        assert(row.scene.selInScene && row.pressToTools);
      }
    } finally { await browser.close(); }
  }
} finally { server.close(); }
if (report.some(row => row.timeout || row.timing.frame > 1000)) process.exitCode = 1;
