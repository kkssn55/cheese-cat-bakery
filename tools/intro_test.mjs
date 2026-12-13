#!/usr/bin/env node
// 인트로 3D 슬롯 회귀 테스트 (ui/intro.js): 모델이 없어도 · 깨져도 · 늦어도 · 읽는 중에 닫아도 타이틀이 자연스럽게 이어지는지.
//   node tools/intro_test.mjs
// 실제 인트로 GLB 는 저장소에 없다. 3D 경로는 테스트 전용 meshopt GLB(tools/fixtures/meshopt_test.glb)를 매니페스트에 끼워 넣어 확인한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const www = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../www');
const fixture = fs.readFileSync(path.join(www, '../tools/fixtures/meshopt_test.glb'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/`;
const props = JSON.parse(fs.readFileSync(path.join(www, 'assets/models/props.json'), 'utf8'));
const withIntro = JSON.stringify({ ...props, props: { ...props.props, intro: { file: 'intro_cat.glb', height: 1.6, yaw: -15 } } });

const browser = await chromium.launch();
const step = (s) => console.log(`  ✓ ${s}`);

/** model: 'none' | 'ok' | 'broken' | 'missing' | { delay, then } */
async function open(model, viewport = { width: 1280, height: 720 }) {
  const p = await browser.newPage({ viewport });
  const errors = [], warns = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !(model === 'missing' && /404/.test(m.text()))) errors.push(m.text());
    if (m.type() === 'warning' && /\[intro\]/.test(m.text())) warns.push(m.text());
  });
  if (model !== 'none') {
    await p.route('**/assets/models/props.json', (r) => r.fulfill({ contentType: 'application/json', body: withIntro }));
    await p.route('**/assets/models/intro_cat.glb', async (r) => {
      const m = typeof model === 'object' ? model : { then: model };
      if (m.delay) await new Promise((ok) => setTimeout(ok, m.delay));
      if (m.then === 'ok') return r.fulfill({ contentType: 'model/gltf-binary', body: fixture }).catch(() => {});
      if (m.then === 'broken') return r.fulfill({ contentType: 'model/gltf-binary', body: 'not a glb' }).catch(() => {});
      return r.fulfill({ status: 404, body: '' }).catch(() => {});
    });
  }
  await p.goto(URL0);
  await p.waitForSelector('#title:not([hidden]) .intro-stage');
  return { p, errors, warns };
}
const stage = (p) => p.evaluate(() => {
  const s = document.querySelector('.intro-stage'), c3 = s?.querySelector('.intro-3d');
  const lit = (cv) => { // 캔버스에 실제로 뭔가 그려졌는지 (가운데 줄 픽셀)
    if (!cv) return false;
    const t = document.createElement('canvas'); t.width = 72; t.height = 96;
    const x = t.getContext('2d'); x.drawImage(cv, 0, 0, 72, 96);
    const d = x.getImageData(0, 0, 72, 96).data; let k = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) k++;
    return k > 72 * 96 * 0.5;
  };
  return s && { mode: s.dataset.mode, reason: s.dataset.reason, has3d: !!c3, on3d: !!c3?.classList.contains('on'), lit25: lit(s.querySelector('.intro-25d')), lit3: lit(c3), dead: !!window.__intro?.dead };
});
const waitReason = (p, re, timeout = 10000) => p.waitForFunction((src) => new RegExp(src).test(document.querySelector('.intro-stage')?.dataset.reason || ''), re.source, { timeout });

try {
  console.log('인트로 3D 슬롯');

  // 1) 슬롯이 비어 있으면(지금 저장소 상태) 2.5D. 타이틀 동안 HUD 는 숨김, 무대와 글자가 겹치지 않고 화면 안
  for (const vp of [{ width: 667, height: 375 }, { width: 932, height: 430 }, { width: 1280, height: 720 }]) {
    const { p, errors } = await open('none', vp);
    await waitReason(p, /no-slot/);
    await p.waitForTimeout(400);
    const s = await stage(p);
    assert.equal(s.mode, '2.5d'); assert.ok(!s.has3d); assert.ok(s.lit25, '2.5D 가 그려진다');
    const lay = await p.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect();
      const a = r('.intro-stage'), t = r('.title-text');
      return { hudHidden: document.querySelector('#hud').hidden, overlap: a.right > t.left && t.right > a.left && a.bottom > t.top && t.bottom > a.top, inside: [a, t].every((b) => b.left >= -8 && b.top >= -8 && b.right <= innerWidth + 8 && b.bottom <= innerHeight + 8), landscape: innerWidth > innerHeight };
    });
    assert.ok(lay.hudHidden, '타이틀 동안 HUD 숨김'); assert.ok(!lay.overlap, '인트로 무대와 제목이 겹치지 않음'); assert.ok(lay.inside, '화면 안'); assert.ok(lay.landscape);
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('슬롯 없음 → 2.5D (667×375 · 932×430 · 1280×720, HUD 숨김 · 제목과 안 겹침 · 화면 안)');

  // 2) 모델이 있으면 2.5D 가 먼저 뜨고 → 3D 로 넘어간다. 타이틀을 닫으면 3D 도 멈춘다. 게임 경제와는 무관
  {
    const { p, errors } = await open({ delay: 600, then: 'ok' });
    const first = await stage(p);
    assert.equal(first.mode, '2.5d', '모델을 읽는 동안은 2.5D'); assert.equal(first.reason, 'pending');
    await waitReason(p, /^glb$/);
    await p.waitForTimeout(800);
    const s = await stage(p);
    assert.equal(s.mode, '3d'); assert.ok(s.has3d && s.on3d, '3D 캔버스가 올라옴'); assert.ok(s.lit3, '3D 가 그려진다');
    const gold0 = await p.evaluate(() => __game.S.gold);
    await p.mouse.click(900, 360);
    await p.fill('#name-input', '모찌'); await p.dispatchEvent('#name-ok', 'pointerdown');
    await p.waitForFunction(() => !document.querySelector('#hud').hidden);
    const after = await p.evaluate(() => ({ dead: window.__intro.dead, threeDead: window.__intro.three?.dead, title: !!document.querySelector('#title'), rush: !!document.querySelector('#rush-start, .rush-grid'), ad: !!document.querySelector('.fake-ad') }));
    assert.ok(after.dead && after.threeDead && !after.title, '타이틀을 닫으면 인트로(3D 포함)가 멈추고 사라진다');
    assert.ok(!after.rush && !after.ad, '인트로 뒤에 미니게임 · 광고가 저절로 뜨지 않는다');
    assert.equal(await p.evaluate(() => __game.S.gold), gold0, '인트로는 골드를 주지 않는다');
    const tick = await p.evaluate(() => { const g0 = __game.S.gold; __game.S.idle.t = 0; __game.G.update(8.01); return __game.S.gold - g0; });
    assert.ok(tick >= 1, '인트로 뒤 메인은 반자동 수익 틱(8초)으로 바로 이어진다: ' + tick);
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('모델 있음 → 2.5D 먼저 → 3D 로 넘어감 → 타이틀을 닫으면 정지 → 메인 8초 틱으로 이어짐 (골드 · 미니게임 · 광고 무관)');

  // 3) 깨진 파일 · 없는 파일 → 2.5D 그대로, 경고 한 줄
  for (const kind of ['broken', 'missing']) {
    const { p, errors, warns } = await open(kind);
    await waitReason(p, /load-failed/);
    const s = await stage(p);
    assert.equal(s.mode, '2.5d'); assert.ok(!s.has3d); assert.ok(s.lit25);
    assert.equal(warns.length, 1); assert.deepEqual(errors, []);
    await p.close();
  }
  step('깨진 파일 · 없는 파일 → 2.5D 그대로 (경고 1줄, 오류 0)');

  // 4) 6초 안에 못 읽으면 2.5D 로 확정, 늦게 온 모델은 버린다
  {
    const { p, errors } = await open({ delay: 7500, then: 'ok' });
    await waitReason(p, /timeout/, 9000);
    await p.waitForTimeout(2500); // 모델이 늦게 도착한 뒤
    const s = await stage(p);
    assert.equal(s.mode, '2.5d'); assert.ok(!s.has3d, '늦게 온 모델은 붙지 않는다');
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('6초 넘게 걸리면 2.5D 로 확정 · 늦게 온 모델은 버림');

  // 5) 모델을 읽는 중에 타이틀을 닫으면 모델은 붙지 않는다
  {
    const { p, errors } = await open({ delay: 1500, then: 'ok' });
    await p.evaluate(() => window.__intro.stop());
    await p.waitForTimeout(2500);
    const s = await stage(p);
    assert.ok(s.dead); assert.ok(!s.has3d, '닫힌 뒤 도착한 모델은 붙지 않는다');
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('읽는 중에 닫으면 모델을 버림');
  console.log('PASS');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
