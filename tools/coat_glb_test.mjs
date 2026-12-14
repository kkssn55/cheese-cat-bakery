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
      assert.deepEqual(r.rig, { neck: 'Head', earL: 'Ear_L', earR: 'Ear_R', tail: ['Tail1', 'Tail2'], clips: ['Idle', 'Jump'], idle: 'Idle', blink: false, live: null }, `${coat}: 본 · 클립 매칭 (귀 · 꼬리 본이 있으면 코드로 보태지 않음)`);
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
  //    찾고 쓰다듬기가 닿는다. 치즈 · 회색 모두 props.json live 로 귀 L/R · 꼬리 3마디 뼈 · 눈꺼풀을 코드로 보탠다(5 번).
  //    흰 · 삼색 · 검은색은 슬롯이 비어 코드 3D 고양이. 경고 0 · 오류 0
  {
    const { p, errors, warns } = await open(null);
    const first = await p.evaluate(() => document.querySelector('.cat-stage').dataset.mode);
    assert.equal(first, '3d', '교감 탭을 열면 기본 털색 치즈가 실제 GLB 로 뜬다');
    const want = { neck: 'mixamorigHead', clips: [], idle: null, earL: 'liveEarL', earR: 'liveEarR', tail: ['liveTail0', 'liveTail1', 'liveTail2'], blink: true };
    for (const coat of ['grey', 'cheese']) {
      const r = await pick(p, coat);
      assert.equal(r.mode, '3d', `${coat}: 실제 GLB 로 뜬다`);
      const { live, ...rig } = r.rig;
      assert.deepEqual(rig, want, `${coat}: 머리 본을 찾고, 코드로 보탠 귀 · 꼬리 · 눈꺼풀을 쓴다`);
      assert.deepEqual(live.bones, ['liveEarL', 'liveEarR', 'liveTail0', 'liveTail1', 'liveTail2'], `${coat}: 보탠 뼈 5`);
      assert.ok(r.zone, `${coat}: 쓰다듬으면 닿는다`); assert.ok(r.drawn, `${coat}: 그려진다`);
    }
    for (const coat of ['milk', 'calico', 'choco']) assert.equal((await pick(p, coat)).mode, '3d-basic', `${coat}: 슬롯 비어 있음 → 코드 3D 고양이`);
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
  }
  step('저장소 실제 GLB: 치즈 태비(5.46 MB) · 회색 태비(0.91 MB) → 3D, 머리 본 매칭 · 쓰다듬기 닿음, 치즈 · 회색 모두 코드로 보탠 귀 · 꼬리 · 눈꺼풀, 흰 · 삼색 · 검은색은 코드 3D 고양이 (경고 0 · 오류 0)');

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

  // 5) 살아 있는 치즈 · 회색 태비(사용자 피드백: 원화의 얼굴 · 비율 · 표정 그대로 숨 쉬고, 귀 · 꼬리가 움직이고, 쓰다듬으면 반응).
  //    저장소 치즈 · 회색 태비 GLB 는 귀 · 꼬리 뼈도 깜빡임 모프도 클립도 없다 → 불러온 뒤 메모리에서만 귀 L/R · 꼬리 3마디 뼈 · 눈꺼풀을 보탠다(파일은 그대로):
  //    · 쉬는 자세는 원본 그대로: 가중치를 바꾼 정점이 원래 자리에서 1e-4 안, 귀 정점 200↑ · 꼬리 400↑, 눈꺼풀 2
  //    · 쉬기 8초: 배(Spine1)가 ±1.2%↑ 오르내리는데 머리 크기는 1 ± 0.002(얼굴 비율 그대로), 귀가 가끔 쫑긋, 꼬리 살랑, 눈 깜빡임(⌒ 없이)
  //    · 머리 왼쪽 / 오른쪽 쓰다듬기: 두 눈이 ⌒ 로 감기고(눈꺼풀 ≥ 0.95 + 선), 귀가 눕는다(≥ 0.3 rad, 손 쪽 귀가 더)
  //      — 눈이 정말 덮였나: 화면의 진한 픽셀(눈동자)이 뜬 눈의 절반 아래로
  //    · 몸 쓰다듬기: 꼬리 뿌리가 들리고(≥ 0.12 rad) 졸린 반쯤 감은 눈(마지막 1초 최소 0.4 · 가운데값 0.45 ~ 0.7 — 눈 높이 절반쯤 보임, ⌒ 아님)
  //    · 폴짝(cheer): ⌒ 웃는 눈 · 꼬리 끝이 쉴 때의 2.5 배 이상(≥ 0.2 rad)
  {
    const { p, errors, warns } = await open(null);
    const rows = [];
    for (const [coat, minEar, minTail] of [['cheese', 200, 400], ['grey', 120, 300]]) { // 회색 태비는 정점이 6,077 개(치즈 10,547)라 귀 · 꼬리 정점 수 기준을 낮춘다
      await pick(p, coat);
      const r = await p.evaluate(() => {
        const s = document.querySelector('.cat-stage'), c = window.__cat3d, cv = s.querySelector('canvas:not([hidden])'), R = cv.getBoundingClientRect();
        const at = (x, y) => [R.left + R.width * x, R.top + R.height * y];
        const pts = { head: [], body: [] };
        for (let y = 0.1; y < 0.95; y += 0.04) for (let x = 0.2; x < 0.8; x += 0.04) { const z = c.pet(...at(x, y)); if (z === 'head' || z === 'body') pts[z].push([x, y]); }
        c.release(); for (let i = 0; i < 90; i++) c.step(1 / 30);
        const hs = pts.head.filter((q) => q[1] > 0.2 && q[1] < 0.4).sort((a, b) => a[0] - b[0]);
        const headL = hs[Math.floor(hs.length * 0.22)], headR = hs[Math.floor(hs.length * 0.78)], body = pts.body[Math.floor(pts.body.length / 2)];
        // 진한 픽셀(눈동자 · ⌒ 선 · 입선) 수
        const dark = () => { const t = document.createElement('canvas'); t.width = 320; t.height = 180; const x = t.getContext('2d'); x.drawImage(cv, 0, 0, 320, 180);
          const d = x.getImageData(0, 0, 320, 180).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 < 60) k++; return k; };
        const log = {}, darkAt = {};
        const run = (name, sec, fn) => { (log[name] = []); for (let i = 0, n = Math.round(sec * 30); i < n; i++) { fn?.(i); c.step(1 / 30); log[name].push(c.liveState()); } };
        run('idle', 8);
        for (let i = 0; i < 120 && c.liveState().lid > 0; i++) c.step(1 / 30); // 깜빡임 · 골골 졸린 눈이 아닌 다 뜬 눈에서
        darkAt.open = dark();
        run('petL', 2, () => c.pet(...at(...headL))); darkAt.closed = dark();
        c.release(); run('rest', 2);
        run('petR', 2, () => c.pet(...at(...headR)));
        c.release(); run('rest2', 2);
        run('body', 2, () => c.pet(...at(...body)));
        c.release(); run('rest3', 2);
        c.cheer(); run('cheer', 1.2);
        return { log, darkAt, info: c.rigInfo.live, found: !!(headL && headR && body) };
      });
      assert.ok(r.found, `${coat}: 머리 왼쪽 · 오른쪽 · 몸 자리를 찾았다`);
      const { info, log, darkAt } = r;
      assert.ok(info.restDelta < 1e-4, `${coat}: 쉬는 자세는 원본 그대로 (정점 이동 ${info.restDelta})`);
      assert.ok(info.earL >= minEar && info.earR >= minEar && info.tail >= minTail, `${coat}: 귀 · 꼬리 정점 (${info.earL} / ${info.earR} / ${info.tail})`);
      assert.equal(info.lids, 2, `${coat}: 눈꺼풀 2`);
      const mx = (a, f) => Math.max(...a.map(f)), mn = (a, f) => Math.min(...a.map(f));
      const idle = log.idle;
      assert.ok(mx(idle, (e) => e.belly) >= 1.012 && mn(idle, (e) => e.belly) <= 0.988, `${coat}: 숨쉬기: 배가 오르내린다 (${mn(idle, (e) => e.belly)} ~ ${mx(idle, (e) => e.belly)})`);
      const all = Object.values(log).flat();
      assert.ok(mx(idle, (e) => Math.abs(e.head - 1)) <= 0.002, `${coat}: 숨 쉴 때 머리 크기 그대로 (${mn(idle, (e) => e.head)} ~ ${mx(idle, (e) => e.head)})`);
      assert.ok(mn(all, (e) => e.head) >= 0.98, `${coat}: 몸을 눌러도 머리 크기 0.98↑ (${mn(all, (e) => e.head)})`);
      assert.ok(mx(idle, (e) => Math.max(e.earL, e.earR)) >= 0.06, `${coat}: 쉬는 동안 귀가 가끔 쫑긋`);
      assert.ok(mx(idle, (e) => e.tail[2]) >= 0.05, `${coat}: 쉬는 동안 꼬리 살랑 (${mx(idle, (e) => e.tail[2])})`);
      assert.ok(mx(idle, (e) => e.lid) >= 0.3 && !idle.some((e) => e.arc), `${coat}: 쉬는 동안 눈 깜빡임 (⌒ 없이)`);
      for (const [k, near, far] of [['petL', 'earL', 'earR'], ['petR', 'earR', 'earL']]) {
        const a = log[k], end = a.slice(-20);
        assert.ok(mn(end, (e) => e.lid) >= 0.95 && end.every((e) => e.arc), `${coat}: ${k}: 눈이 ⌒ 로 감긴다`);
        assert.ok(mx(a, (e) => e[near]) >= 0.3, `${coat}: ${k}: 귀가 눕는다 (${mx(a, (e) => e[near])})`);
        assert.ok(mx(a, (e) => e[near]) > mx(a, (e) => e[far]), `${coat}: ${k}: 손 쪽 귀(${near})가 더 눕는다 (${mx(a, (e) => e[near])} > ${mx(a, (e) => e[far])})`);
      }
      assert.ok(darkAt.closed < darkAt.open * 0.5, `${coat}: 눈꺼풀이 눈동자를 덮는다 (진한 픽셀 ${darkAt.open} → ${darkAt.closed})`);
      const body = log.body.slice(-30), med = [...body].map((e) => e.lid).sort((a, b) => a - b)[15]; // 가끔 깜빡임(2.2 ~ 5.4초마다 0.2초)이 끼어도 되게
      assert.ok(mx(log.body, (e) => e.tail[0]) >= 0.12 && mx(log.body, (e) => e.tail[0]) > mx(idle, (e) => e.tail[0]), `${coat}: 몸 쓰다듬기: 꼬리 뿌리가 들린다 (${mx(log.body, (e) => e.tail[0])})`);
      assert.ok(mn(body, (e) => e.lid) >= 0.4 && med >= 0.45 && med <= 0.7 && body.filter((e) => e.arc).length <= 10, `${coat}: 몸 쓰다듬기: 졸린 반쯤 감은 눈 (최소 ${mn(body, (e) => e.lid)} · 가운데값 ${med})`);
      assert.ok(log.cheer.some((e) => e.arc), `${coat}: 폴짝: ⌒ 웃는 눈`);
      assert.ok(mx(log.cheer, (e) => e.tail[2]) >= Math.max(0.2, 2.5 * mx(idle, (e) => e.tail[2])), `${coat}: 폴짝: 꼬리 끝이 쉴 때보다 크게 (${mx(log.cheer, (e) => e.tail[2])} vs 쉴 때 ${mx(idle, (e) => e.tail[2])} — 흔드는 위상에 따라 0.26 ~ 0.45)`);
      const f = (n) => n.toFixed(2);
      rows.push(`${{ cheese: '치즈', grey: '회색' }[coat]} — 쉬는 자세 원본 그대로(${info.restDelta}) · 숨 배 ${f(mn(idle, (e) => e.belly))}~${f(mx(idle, (e) => e.belly))} 머리 1 · 쓰다듬으면 ⌒ 눈 + 손 쪽 귀 눕힘(${f(mx(log.petL, (e) => e.earL))}/${f(mx(log.petR, (e) => e.earR))}) · 눈동자 픽셀 ${darkAt.open}→${darkAt.closed} · 몸 → 꼬리 들림 ${f(mx(log.body, (e) => e.tail[0]))} · 폴짝 꼬리 ${f(mx(log.cheer, (e) => e.tail[2]))}`);
    }
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
    step(`살아 있는 치즈 · 회색 태비: ${rows.join(' / ')}`);
  }

  // 6) 안경 고정(사용자 피드백: 안경이 얼굴에서 따로 놀았다). 털색 5 에 안경을 씌우고 둘러보기 · 머리 왼/오른쪽 쓰다듬기 · 폴짝 동안
  //    렌즈 가운데 ↔ 쉴 때 가장 가까웠던 얼굴 겉면 정점(뼈를 따라 움직인 자리)의 차이가 렌즈 반지름의 5% 안
  {
    const { p, errors, warns } = await open(null);
    const rows = [];
    for (const coat of ['cheese', 'grey', 'milk', 'calico', 'choco']) {
      await pick(p, coat);
      const r = await p.evaluate(() => {
        const s = document.querySelector('.cat-stage'), c = window.__cat3d, cv = s.querySelector('canvas:not([hidden])'), R = cv.getBoundingClientRect();
        c.setAccessory('glasses'); c.release();
        for (let i = 0; i < 40; i++) c.step(1 / 30);
        const r = c.glassesInfo().r, base = c.glassesTrack();
        const heads = [];
        for (let y = 0.12; y < 0.6; y += 0.03) for (let x = 0.25; x < 0.75; x += 0.03) if (c.pet(R.left + R.width * x, R.top + R.height * y) === 'head') heads.push([x, y]);
        c.release(); for (let i = 0; i < 60; i++) c.step(1 / 30);
        heads.sort((a, b) => a[0] - b[0]);
        const L = heads[0], Rt = heads.at(-1);
        const drift = () => c.glassesTrack().reduce((m, t, i) => Math.max(m, Math.hypot(...t.off.map((v, j) => v - base[i].off[j]))), 0);
        let mx = 0;
        const run = (n, fn) => { for (let i = 0; i < n; i++) { fn?.(i); c.step(1 / 30); if (i % 3 === 0) mx = Math.max(mx, drift()); } c.release(); for (let i = 0; i < 20; i++) c.step(1 / 30); };
        run(45, (i) => c.look(R.left + R.width * (i < 22 ? 0.1 : 0.9), R.top + R.height * (i % 2 ? 0.1 : 0.9)));
        run(45, () => c.pet(R.left + R.width * L[0], R.top + R.height * L[1]));
        run(45, () => c.pet(R.left + R.width * Rt[0], R.top + R.height * Rt[1]));
        c.cheer(); run(40);
        c.setAccessory(null);
        return { drift: mx / r, found: !!(L && Rt) };
      });
      assert.ok(r.found, `${coat}: 머리 자리를 찾았다`);
      assert.ok(r.drift <= 0.05, `${coat}: 움직여도 안경이 얼굴에 붙어 있다 (렌즈 반지름의 ${(r.drift * 100).toFixed(1)}%)`);
      rows.push(`${{ cheese: '치즈', grey: '회색', milk: '흰', calico: '삼색', choco: '검은' }[coat]} ${(r.drift * 100).toFixed(1)}%`);
    }
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
    step(`안경 고정: 둘러보기 · 머리 왼/오른쪽 쓰다듬기 · 폴짝 동안 렌즈 ↔ 얼굴 차이 ≤ 렌즈 반지름 5% (${rows.join(' · ')})`);
  }

  // 7) 눈 감기가 자연스럽다(사용자 피드백 12-14: "3D 눈 감는 게 혐오스럽다" — 눈은 그대로 두고 자연스럽게 감기게).
  //    예전 눈꺼풀은 졸린 눈(0.75) · 감는 중간에 눈이 통째로 사라져 눈 없는 얼굴이 되고, 눈 자리에 주둥이 크림색 얼룩이 떴다.
  //    치즈 · 회색 태비 두 눈을 화면 픽셀로 잰다(눈 반지름 1.25 배 원 안, `__cat3d.eyes()` 자리):
  //    · 눈이 사라지지 않는다: 감는 내내 · 다 감아도 · 졸린 눈도 진한 픽셀(눈동자 · 속눈썹 선)이 뜬 눈의 8% 이상(예전 0 ~ 4%)
  //    · 감을수록 차례로 줄고(뒷걸음 3 픽셀 안), 졸린 눈은 뜬 눈의 40 ~ 90%(눈 높이 절반쯤 보임, 예전 0 ~ 12%)
  //    · 얼룩 없음: 눈 자리 밝은 쪽 95% 밝기 ≤ 눈 위 털의 95% 밝기 + 12(예전 +25 ~ +36),
  //      다 감은 눈꺼풀 평균 색 ↔ 눈 위 털 색 채널마다 20 안
  {
    const { p, errors, warns } = await open(null);
    const rows = [];
    for (const coat of ['cheese', 'grey']) {
      await pick(p, coat);
      const r = await p.evaluate(() => {
        const s = document.querySelector('.cat-stage'), c = window.__cat3d, cv = s.querySelector('canvas:not([hidden])'), R = cv.getBoundingClientRect();
        const at = (x, y) => [R.left + R.width * x, R.top + R.height * y];
        let hp = null, bp = null;
        for (let y = 0.12; y < 0.5 && !hp; y += 0.01) if (c.pet(...at(0.5, y)) === 'head') hp = [0.5, y + 0.04];
        for (let y = 0.95; y > 0.5 && !bp; y -= 0.02) if (c.pet(...at(0.5, y)) === 'body') bp = [0.5, y - 0.06];
        c.release(); for (let i = 0; i < 60; i++) c.step(1 / 30);
        const openEyes = () => { for (let i = 0; i < 200 && c.liveState().lid > 0; i++) c.step(1 / 30); };
        openEyes();
        const gl = cv.getContext('webgl2') || cv.getContext('webgl');
        const lum = (d, o) => 0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2];
        const meas = () => {
          const W = cv.width, H = cv.height, d = new Uint8Array(W * H * 4);
          gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
          return c.eyes().map((e) => {
            const px = (x, y) => ((H - 1 - Math.round(y)) * W + Math.round(x)) * 4, R2 = (e.r * 1.25) ** 2;
            let dark = 0; const sum = [0, 0, 0], ls = [], fur = [0, 0, 0], fl = [];
            for (let y = e.y - e.r * 1.25; y <= e.y + e.r * 1.25; y++) for (let x = e.x - e.r * 1.25; x <= e.x + e.r * 1.25; x++) {
              if ((x - e.x) ** 2 + (y - e.y) ** 2 > R2) continue;
              const o = px(x, y), L = lum(d, o);
              if (L < 60) dark++; else { for (let k = 0; k < 3; k++) sum[k] += d[o + k]; ls.push(L); }
            }
            for (let y = e.y - e.r * 2.4; y <= e.y - e.r * 1.6; y++) for (let x = e.x - e.r * 0.8; x <= e.x + e.r * 0.8; x++) { const o = px(x, y); for (let k = 0; k < 3; k++) fur[k] += d[o + k]; fl.push(lum(d, o)); }
            ls.sort((a, b) => a - b); fl.sort((a, b) => a - b);
            return { dark, lid: sum.map((v) => v / Math.max(1, ls.length)), fur: fur.map((v) => v / fl.length), p95: ls[Math.floor(ls.length * 0.95)] || 0, furP95: fl[Math.floor(fl.length * 0.95)] };
          });
        };
        const rows = [['open', 0, meas()]];
        for (let i = 0; i < 14; i++) { c.pet(...at(...hp)); c.step(1 / 30); rows.push(['close', c.liveState().lid, meas()]); }
        for (let i = 0; i < 20; i++) { c.pet(...at(...hp)); c.step(1 / 30); }
        rows.push(['closed', c.liveState().lid, meas()]);
        for (let i = 0; i < 30; i++) { c.release(); c.step(1 / 30); }
        openEyes();
        for (let i = 0; i < 75; i++) { c.pet(...at(...bp)); c.step(1 / 30); }
        for (let i = 0; i < 5; i++) { c.pet(...at(...bp)); c.step(1 / 30); if (c.liveState().lid < 0.7) rows.push(['sleepy', c.liveState().lid, meas()]); } // 가끔 깜빡임 프레임은 빼고
        c.release();
        return { rows, found: !!(hp && bp) };
      });
      assert.ok(r.found, `${coat}: 머리 · 몸 자리를 찾았다`);
      const open0 = r.rows[0][2], name = { cheese: '치즈', grey: '회색' }[coat];
      let minDark = 1, maxBright = -99, sleepy = [];
      for (const [k, lid, eyes] of r.rows) eyes.forEach((e, i) => {
        const ratio = e.dark / open0[i].dark;
        minDark = Math.min(minDark, ratio); maxBright = Math.max(maxBright, e.p95 - e.furP95);
        assert.ok(ratio >= 0.08, `${coat} ${k} ${lid} 눈 ${i}: 눈이 사라지지 않는다 (진한 픽셀 ${e.dark} / 뜬 눈 ${open0[i].dark})`);
        assert.ok(e.p95 <= e.furP95 + 12, `${coat} ${k} ${lid} 눈 ${i}: 눈 자리에 밝은 얼룩 없음 (95% 밝기 ${e.p95.toFixed(0)} vs 털 ${e.furP95.toFixed(0)})`);
        if (k === 'sleepy') sleepy.push(ratio);
        if (k === 'closed') assert.ok(e.lid.every((v, j) => Math.abs(v - e.fur[j]) <= 20), `${coat} 눈 ${i}: 감은 눈꺼풀 색 = 눈 위 털 색 (${e.lid.map(Math.round)} vs ${e.fur.map(Math.round)})`);
      });
      const close = r.rows.filter((x) => x[0] === 'close');
      for (let j = 1; j < close.length; j++) close[j][2].forEach((e, i) => assert.ok(e.dark <= close[j - 1][2][i].dark + 3, `${coat} 눈 ${i}: 감을수록 눈이 차례로 덮인다 (${close[j - 1][2][i].dark} → ${e.dark})`));
      assert.ok(sleepy.length >= 2 && sleepy.every((x) => x >= 0.4 && x <= 0.9), `${coat}: 졸린 눈은 절반쯤 보인다 (뜬 눈의 ${sleepy.map((x) => Math.round(x * 100)).join(' · ')}%)`);
      rows.push(`${name} 진한 픽셀 최소 ${Math.round(minDark * 100)}% · 졸린 눈 ${Math.round(Math.min(...sleepy) * 100)}~${Math.round(Math.max(...sleepy) * 100)}% · 밝은 얼룩 ${maxBright >= 0 ? '+' : ''}${maxBright.toFixed(0)}`);
    }
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
    step(`눈 감기 자연스러움: 감는 내내 눈(속눈썹 선)이 남고 · 차례로 덮이고 · 졸린 눈은 절반쯤 · 눈꺼풀 = 털색, 얼룩 없음 (${rows.join(' / ')})`);
  }
  console.log('PASS');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
