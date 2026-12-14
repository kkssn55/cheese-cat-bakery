#!/usr/bin/env node
// 교감 탭 털색 슬롯이 Tripo 리깅본 같은 GLB(본 · 클립이 있는 스킨 메시)를 실제 화면에서 읽는지 (ui/cat3d.js).
//   node tools/coat_glb_test.mjs
// 저장소에 있는 실제 Tripo 털색 GLB 는 치즈 태비(pet_cat.glb, 라이트 리깅본 5.46 MB)와 회색 태비(pet_cat_grey.glb, 0.91 MB) 두 개다 (main e0b3a52 → 12-14 02:30 반입).
// 1 · 2 번 장면은 테스트 안에서 만든 리깅 GLB(tools/fixtures/make_glb.mjs: 상자 몸 + Spine · Neck · Head · Ear_L · Ear_R · Tail1 · Tail2 + Idle · Jump)를
// 끼워 넣고(치즈 파일은 404 → 2.5D 폴백), 3 번 장면은 저장소 파일 그대로 읽는다.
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

/** files: { milk: Buffer | 'broken' | null(404) , … } (cheese = pet_cat.glb, 키가 없으면 치즈 슬롯 비움) · files 가 null 이면 저장소 그대로 */
async function open(files) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], warns = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text());
    if (m.type() === 'warning' && m.text().includes('[cat3d]')) warns.push(m.text());
  });
  if (files) {
    const slotOf = (c) => (c === 'cheese' ? 'pet_cat' : `pet_cat_${c}`);
    const withSlots = { ...props, props: { ...props.props, ...Object.fromEntries(Object.keys(files).map((c) => [slotOf(c), { file: `${slotOf(c)}.glb` }])) } };
    if (!('cheese' in files)) delete withSlots.props.pet_cat; // 치즈 슬롯 비움(등록 전) → 2.5D 퍼펫, 요청 · 경고 없음
    await p.route('**/assets/models/props.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(withSlots) }));
    await p.route(/\/assets\/models\/pet_cat(_\w+)?\.glb/, (r) => {
      const coat = r.request().url().match(/pet_cat(?:_(\w+))?\.glb/)[1] || 'cheese', v = files[coat];
      return v == null ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ contentType: 'model/gltf-binary', body: v });
    });
  }
  await p.goto(URL0);
  await p.waitForSelector('#title:not([hidden])');
  await p.mouse.click(900, 360);
  await p.fill('#name-input', '모찌'); await p.dispatchEvent('#name-ok', 'pointerdown');
  await p.waitForFunction(() => !document.querySelector('#hud').hidden);
  await p.evaluate(() => __game.UI.openCatRoom());
  await p.waitForFunction(() => document.querySelector('.cat-stage')?.dataset.mode, null, { timeout: 30000 }); // 치즈: GLB 를 다 읽으면 3d, 없으면 2.5d
  return { p, errors, warns };
}
async function pick(p, coat) {
  await p.dispatchEvent(`[data-coat=${coat}]`, 'pointerdown');
  await p.waitForFunction((c) => { const s = document.querySelector('.cat-stage'); return s.dataset.coat === c && s.dataset.mode; }, coat, { timeout: 30000 });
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

  // 1) 흰 · 삼색 · 검은 · 회색 태비 모두 리깅 GLB → 3D(GLB), 본 · 클립을 찾아 쓰고, 쓰다듬기가 닿는다. 치즈 슬롯이 비면 2.5D 퍼펫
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
  step('흰 · 삼색 · 검은 · 회색 태비 리깅 GLB → 3D, 머리 · 귀 L/R · 꼬리 2 · Idle/Jump 매칭, 쓰다듬기 닿음, 치즈 슬롯이 비면 2.5D (경고 0 · 오류 0)');

  // 2) 한 색만 없거나 깨져도 그 색만 코드 3D 고양이로, 경고 한 줄씩. 나머지 색은 GLB 그대로. 치즈(glbOnly)는 깨지면 코드 고양이가 아니라 2.5D 퍼펫
  {
    const { p, errors, warns } = await open({ milk: glbs.milk, calico: null, choco: 'broken', cheese: 'broken' });
    assert.equal(await p.evaluate(() => document.querySelector('.cat-stage').dataset.mode), '2.5d', '치즈 GLB 가 깨지면 2.5D 손그림 퍼펫');
    const m = await pick(p, 'milk'), c = await pick(p, 'calico'), k = await pick(p, 'choco');
    assert.equal(m.mode, '3d'); assert.equal(c.mode, '3d-basic'); assert.equal(k.mode, '3d-basic');
    assert.equal(c.rig, null); assert.ok(c.drawn && k.drawn, '폴백 고양이도 그려진다');
    assert.equal(warns.length, 3, '없는 파일 · 깨진 파일마다 경고 한 줄 (치즈 · 삼색 · 검은색): ' + warns.length);
    assert.ok(warns[0].includes('2.5D 퍼펫'), '치즈 경고는 2.5D 퍼펫으로 돌아간다고 알린다');
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('삼색 파일 없음 · 검은색 깨짐 → 그 색만 코드 3D 고양이, 치즈 깨짐 → 2.5D 퍼펫 (경고 1줄씩), 흰색은 GLB 그대로');

  // 3) 저장소 그대로: 치즈 태비 · 회색 태비 = 실제 Tripo 리깅 GLB(mixamo 본 65, 귀 · 꼬리 본 · 클립 없음) → 3D, 머리 본(mixamorig:Head → three.js 이름 mixamorigHead)을
  //    찾고 쓰다듬기가 닿는다. 흰 · 삼색 · 검은색은 슬롯이 비어 코드 3D 고양이. 경고 0 · 오류 0
  {
    const { p, errors, warns } = await open(null);
    const first = await p.evaluate(() => document.querySelector('.cat-stage').dataset.mode);
    assert.equal(first, '3d', '교감 탭을 열면 기본 털색 치즈가 실제 GLB 로 뜬다');
    const rig = { neck: 'mixamorigHead', earL: null, earR: null, tail: [], clips: [], idle: null, blink: false };
    for (const coat of ['grey', 'cheese']) {
      const r = await pick(p, coat);
      assert.equal(r.mode, '3d', `${coat}: 실제 GLB 로 뜬다`); assert.deepEqual(r.rig, rig, `${coat}: 머리 본을 찾는다 (귀 · 꼬리 본 · 클립은 없음)`);
      assert.ok(r.zone, `${coat}: 쓰다듬으면 닿는다`); assert.ok(r.drawn, `${coat}: 그려진다`);
    }
    for (const coat of ['milk', 'calico', 'choco']) assert.equal((await pick(p, coat)).mode, '3d-basic', `${coat}: 슬롯 비어 있음 → 코드 3D 고양이`);
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
  }
  step('저장소 실제 GLB: 치즈 태비(5.46 MB) · 회색 태비(0.91 MB) → 3D, 머리 본 매칭 · 쓰다듬기 닿음, 흰 · 삼색 · 검은색은 코드 3D 고양이 (경고 0 · 오류 0)');

  // 4) 꾸미기 맞춤(사용자 피드백: 안경이 얼굴에서 따로 놀았다 · 회색 태비는 리본 · 별이 몸속, 베레모 · 왕관이 머리에 박혔다).
  //    털색 5 × 꾸미기 6 = 30 가지를 실제 화면에서 다 씌워 본다:
  //    · 안경: 렌즈 가운데가 그 고양이의 눈 자리(rig.face)에서 0.02 안, 반지름 ≤ 0.2 · 테 ≤ 0.016(작고 얇게), 테가 85% 이상 보인다
  //    · 나머지: 카메라에서 꾸미기 정점까지 몸에 먼저 닿지 않는 비율 ≥ 0.6 (얹힌 베레의 아랫면만큼은 가려진다. 고치기 전 회색 리본 0.04 · 별 0 · 베레 0)
  //    · GLB 는 잰 머리 꼭대기가 있다. props.json 의 GLB 털색 슬롯은 모두 눈 2 + 코 자리(face)를 적는다
  {
    for (const [slot, cfg] of Object.entries(props.props).filter(([k]) => /^pet_cat/.test(k))) {
      assert.equal(cfg.face?.eyes?.length, 2, `${slot}: face.eyes 두 개`); assert.equal(cfg.face?.nose?.length, 3, `${slot}: face.nose`);
    }
    const { p, errors, warns } = await open(null);
    const rows = [];
    for (const coat of ['cheese', 'grey', 'milk', 'calico', 'choco']) {
      await pick(p, coat);
      for (const acc of ['glasses', 'flower', 'ribbon', 'star', 'beret', 'crown']) {
        const r = await p.evaluate((acc) => { const c = window.__cat3d; c.setAccessory(acc); return { a: c.accInfo(), g: c.glassesInfo(), glb: c.isGLB }; }, acc);
        assert.ok(r.a.visible >= 0.6, `${coat} ${acc}: 몸에 묻히지 않고 보인다 (${r.a.visible.toFixed(2)})`);
        if (r.glb && (acc === 'beret' || acc === 'crown')) assert.ok(r.a.fit?.top > 0.5, `${coat} ${acc}: 머리 꼭대기를 쟀다`);
        if (acc === 'glasses') {
          assert.ok(r.g.r <= 0.2 && r.g.tube <= 0.016, `${coat}: 안경이 작고 얇다 (r ${r.g.r}, 테 ${r.g.tube})`);
          assert.ok(r.g.off.every((d) => d < 0.02), `${coat}: 렌즈가 눈 위에 (${r.g.off})`);
          assert.ok(r.g.visible >= 0.85, `${coat}: 안경테가 얼굴에 묻히지 않는다 (${r.g.visible})`);
        }
        rows.push(`${{ cheese: '치즈', grey: '회색', milk: '흰', calico: '삼색', choco: '검은' }[coat]}-${acc}:${Math.round(r.a.visible * 100)}`);
      }
    }
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
    step(`꾸미기 맞춤 30 가지: 안경은 눈 위 · 작고 얇게 · 85%↑ 보임, 리본 · 별 · 베레모 · 왕관 · 꽃 모두 60%↑ 보임 (${rows.join(' ')})`);
  }
  console.log('PASS');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
