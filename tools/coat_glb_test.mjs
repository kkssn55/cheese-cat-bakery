#!/usr/bin/env node
// 교감 탭 털색 슬롯이 Tripo 리깅본 같은 GLB(본 · 클립이 있는 스킨 메시)를 실제 화면에서 읽는지 (ui/cat3d.js).
//   node tools/coat_glb_test.mjs
// 실제 Tripo 털색 GLB(검은 3.5 MB · 흰 2.9 MB · 삼색 3.5 MB · 회색 태비 930 KB)는 아직 저장소에 없다. 여기서는 테스트 안에서 만든 리깅 GLB
// (tools/fixtures/make_glb.mjs: 상자 몸 + Spine · Neck · Head · Ear_L · Ear_R · Tail1 · Tail2 + Idle · Jump)를 끼워 넣는다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { makeRiggedCatGLB } from './fixtures/make_glb.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const www = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/`;
const props = JSON.parse(fs.readFileSync(path.join(www, 'assets/models/props.json'), 'utf8'));
const COATS = { milk: [0.96, 0.94, 0.9, 1], calico: [0.93, 0.62, 0.33, 1], choco: [0.12, 0.11, 0.12, 1], grey: [0.72, 0.74, 0.76, 1] };
const browser = await chromium.launch();
const step = (s) => console.log(`  ✓ ${s}`);

/** files: { milk: Buffer | 'broken' | null(404) , … } */
async function open(files) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], warns = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text());
    if (m.type() === 'warning' && m.text().includes('[cat3d]')) warns.push(m.text());
  });
  const withSlots = { ...props, props: { ...props.props, ...Object.fromEntries(Object.keys(files).map((c) => [`pet_cat_${c}`, { file: `pet_cat_${c}.glb` }])) } };
  await p.route('**/assets/models/props.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(withSlots) }));
  await p.route('**/assets/models/pet_cat_*.glb', (r) => {
    const coat = r.request().url().match(/pet_cat_(\w+)\.glb/)[1], v = files[coat];
    return v == null ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ contentType: 'model/gltf-binary', body: v });
  });
  await p.goto(URL0);
  await p.waitForSelector('#title:not([hidden])');
  await p.mouse.click(900, 360);
  await p.fill('#name-input', '모찌'); await p.dispatchEvent('#name-ok', 'pointerdown');
  await p.waitForFunction(() => !document.querySelector('#hud').hidden);
  await p.evaluate(() => __game.UI.openCatRoom());
  await p.waitForFunction(() => document.querySelector('.cat-stage')?.dataset.mode === '2.5d');
  return { p, errors, warns };
}
async function pick(p, coat) {
  await p.dispatchEvent(`[data-coat=${coat}]`, 'pointerdown');
  await p.waitForFunction((c) => { const s = document.querySelector('.cat-stage'); return s.dataset.coat === c && s.dataset.mode; }, coat, { timeout: 15000 });
  return p.evaluate(() => {
    const s = document.querySelector('.cat-stage'), c = window.__cat3d, cv = s.querySelector('canvas:not([hidden])'), r = cv.getBoundingClientRect();
    for (let i = 0; i < 30; i++) c.step?.(1 / 30);
    const zone = c.pet?.(r.left + r.width / 2, r.top + r.height * 0.55); c.release?.(); // 가운데를 쓰다듬기
    for (let i = 0; i < 30; i++) c.step?.(1 / 30);
    const t = document.createElement('canvas'); t.width = 60; t.height = 80; const x = t.getContext('2d'); x.drawImage(cv, 0, 0, 60, 80);
    const d = x.getImageData(0, 0, 60, 80).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) k++;
    return { mode: s.dataset.mode, rig: c.rigInfo ? JSON.parse(JSON.stringify(c.rigInfo)) : null, zone, drawn: k > 60 * 80 * 0.04 };
  });
}

try {
  console.log('교감 탭 털색 GLB (리깅본)');
  const glbs = Object.fromEntries(Object.entries(COATS).map(([c, color]) => [c, makeRiggedCatGLB({ color })]));

  // 1) 흰 · 삼색 · 검은 · 회색 태비 모두 리깅 GLB → 3D(GLB), 본 · 클립을 찾아 쓰고, 쓰다듬기가 닿는다. 치즈는 2.5D 그대로
  {
    const { p, errors, warns } = await open(glbs);
    for (const coat of Object.keys(COATS)) {
      const r = await pick(p, coat);
      assert.equal(r.mode, '3d', `${coat}: GLB 로 뜬다`);
      assert.deepEqual(r.rig, { neck: 'Head', earL: 'Ear_L', earR: 'Ear_R', tail: ['Tail1', 'Tail2'], clips: ['Idle', 'Jump'], idle: 'Idle', blink: false }, `${coat}: 본 · 클립 매칭`);
      assert.ok(r.zone, `${coat}: 가운데를 쓰다듬으면 닿는다 (${r.zone})`); assert.ok(r.drawn, `${coat}: 그려진다`);
    }
    await p.dispatchEvent('[data-coat=cheese]', 'pointerdown');
    await p.waitForFunction(() => document.querySelector('.cat-stage').dataset.mode === '2.5d');
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
  }
  step('흰 · 삼색 · 검은 · 회색 태비 리깅 GLB → 3D, 머리 · 귀 L/R · 꼬리 2 · Idle/Jump 매칭, 쓰다듬기 닿음, 치즈는 2.5D (경고 0 · 오류 0)');

  // 2) 한 색만 없거나 깨져도 그 색만 코드 3D 고양이로, 경고 한 줄씩. 나머지 색은 GLB 그대로
  {
    const { p, errors, warns } = await open({ milk: glbs.milk, calico: null, choco: 'broken' });
    const m = await pick(p, 'milk'), c = await pick(p, 'calico'), k = await pick(p, 'choco');
    assert.equal(m.mode, '3d'); assert.equal(c.mode, '3d-basic'); assert.equal(k.mode, '3d-basic');
    assert.equal(c.rig, null); assert.ok(c.drawn && k.drawn, '폴백 고양이도 그려진다');
    assert.equal(warns.length, 2, '없는 파일 · 깨진 파일마다 경고 한 줄: ' + warns.length);
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('삼색 파일 없음 · 검은색 깨짐 → 그 색만 코드 3D 고양이(경고 1줄씩), 흰색은 GLB 그대로');
  console.log('PASS');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
