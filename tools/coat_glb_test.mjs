#!/usr/bin/env node
// 털색 슬롯이 Tripo 리깅본 같은 GLB(본 · 클립이 있는 스킨 메시)를 실제 화면에서 읽는지 (ui/cat3d.js).
// 12-15: 교감 탭은 2D 퍼펫으로 바뀌었고(ui/cat25d.js) 3D 고양이는 마을을 걷는 내 고양이로 쓴다 →
//   여기서는 교감 탭과 같은 크기의 무대(440 x 560)를 테스트가 직접 만들고 createCat3D 를 올려 본다(mount3d)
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
  await p.evaluate(() => {
    // 예전 교감 탭 mount 와 같은 규칙: 치즈(glbOnly)는 GLB 가 없거나 깨지면 2.5D 퍼펫, 다른 털색은 코드 3D 고양이
    window.__mount3d = async (coat) => {
      const { createCat3D } = await import('/js/ui/cat3d.js');
      let s = document.querySelector('.cat-stage');
      if (!s) { s = document.createElement('div'); s.className = 'cat-stage'; s.style.cssText = 'position:fixed;left:420px;top:60px;width:440px;height:560px;z-index:999'; document.body.append(s); }
      window.__cat3d?.dispose?.(); window.__cat3d = null;
      const cv = document.createElement('canvas'); cv.className = 'cat-canvas3d'; s.replaceChildren(cv);
      s.dataset.coat = coat; delete s.dataset.mode;
      const c = await createCat3D(cv, { accessory: 'none', coat, glbOnly: coat === 'cheese' });
      if (s.dataset.coat !== coat) { c?.dispose(); return; }
      if (c) { window.__cat3d = c; s.dataset.mode = c.isGLB ? '3d' : '3d-basic'; } else { cv.hidden = true; s.append(Object.assign(document.createElement('canvas'), { width: 60, height: 80 })); s.dataset.mode = '2.5d'; }
    };
    window.__mount3d('cheese');
  });
  await p.waitForFunction(() => document.querySelector('.cat-stage')?.dataset.mode, null, { timeout: 30000 }); // 치즈: GLB 를 다 읽으면 3d, 없으면 2.5d
  return { p, errors, warns };
}
async function pick(p, coat) {
  await p.evaluate((c) => window.__mount3d(c), coat);
  await p.waitForFunction((c) => { const s = document.querySelector('.cat-stage'); return s.dataset.coat === c && s.dataset.mode; }, coat, { timeout: 30000 });
  return p.evaluate(() => {
    const s = document.querySelector('.cat-stage'), c = window.__cat3d, cv = s.querySelector('canvas:not([hidden])'), r = cv.getBoundingClientRect();
    for (let i = 0; i < 30; i++) c?.step?.(1 / 30);
    const zone = c?.pet?.(r.left + r.width / 2, r.top + r.height * 0.55); c?.release?.(); // 가운데를 쓰다듬기
    for (let i = 0; i < 30; i++) c?.step?.(1 / 30);
    const t = document.createElement('canvas'); t.width = 60; t.height = 80; const x = t.getContext('2d'); x.drawImage(cv, 0, 0, 60, 80);
    const d = x.getImageData(0, 0, 60, 80).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) k++;
    return { mode: s.dataset.mode, rig: c?.rigInfo ? JSON.parse(JSON.stringify(c.rigInfo)) : null, zone, drawn: k > 60 * 80 * 0.04 };
  });
}

try {
  console.log('털색 GLB (리깅본) — 3D 고양이(마을을 걷는 내 고양이)');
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
    await p.evaluate(() => window.__mount3d('cheese'));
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
  //    찾고 쓰다듬기가 닿는다. 치즈 · 회색 모두 props.json live 로 귀 L/R · 꼬리 3마디 뼈를 코드로 보탠다(5 번). 눈 감기(깜빡임)는 없다(GLB 에 모프 없음).
  //    흰 · 삼색 · 검은색은 슬롯이 비어 코드 3D 고양이. 경고 0 · 오류 0
  {
    const { p, errors, warns } = await open(null);
    const first = await p.evaluate(() => document.querySelector('.cat-stage').dataset.mode);
    assert.equal(first, '3d', '기본 털색 치즈가 실제 GLB 로 뜬다');
    const want = { neck: 'mixamorigHead', clips: [], idle: null, earL: 'liveEarL', earR: 'liveEarR', tail: ['liveTail0', 'liveTail1', 'liveTail2'], blink: false };
    for (const coat of ['grey', 'cheese']) {
      const r = await pick(p, coat);
      assert.equal(r.mode, '3d', `${coat}: 실제 GLB 로 뜬다`);
      const { live, ...rig } = r.rig;
      assert.deepEqual(rig, want, `${coat}: 머리 본을 찾고, 코드로 보탠 귀 · 꼬리를 쓴다 (눈 감기 없음)`);
      assert.deepEqual(live.bones, ['liveEarL', 'liveEarR', 'liveTail0', 'liveTail1', 'liveTail2'], `${coat}: 보탠 뼈 5`);
      assert.ok(r.zone, `${coat}: 쓰다듬으면 닿는다`); assert.ok(r.drawn, `${coat}: 그려진다`);
    }
    for (const coat of ['milk', 'calico', 'choco']) assert.equal((await pick(p, coat)).mode, '3d-basic', `${coat}: 슬롯 비어 있음 → 코드 3D 고양이`);
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
  }
  step('저장소 실제 GLB: 치즈 태비(5.46 MB) · 회색 태비(0.91 MB) → 3D, 머리 본 매칭 · 쓰다듬기 닿음, 치즈 · 회색 모두 코드로 보탠 귀 · 꼬리(눈 감기 없음), 흰 · 삼색 · 검은색은 코드 3D 고양이 (경고 0 · 오류 0)');

  // 4) 꾸미기 맞춤(사용자 피드백: 안경이 얼굴에서 따로 놀았다 · 회색 태비는 리본 · 별이 몸속, 베레모 · 왕관이 머리에 박혔다).
  //    털색 5 × 꾸미기 6 = 30 가지를 실제 화면에서 다 씌워 본다:
  //    · 안경(12-15 사용자 정정 "동글안경은 기존처럼 크게, 얼굴에 딱 붙여"): 렌즈 가운데가 그 고양이의 눈 자리(rig.face)에서 0.02 안, 반지름 0.24 ~ 0.3(예전 큰 안경 0.27) ·
  //      테 0.026, 얼굴 겉면에 맞춰 앉힘 — 테 둘레가 겉면 속으로 안 들어가고(최소 틈 ≥ 테 굵기 − 0.006) 떠 있지 않음(평균 틈 ≤ SEAT_MEAN) — 테 가운데는 어디서도 겉면 속에 안 들어감(콧등 · 눈두덩 몇 곳은 털에 반쯤 얹힘), 테가 85% 이상 보인다
  //    · 나머지: 카메라에서 꾸미기 정점까지 몸에 먼저 닿지 않는 비율 ≥ 0.6 (얹힌 베레의 아랫면만큼은 가려진다. 고치기 전 회색 리본 0.04 · 별 0 · 베레 0)
  //    · GLB 는 잰 머리 꼭대기가 있다. props.json 의 GLB 털색 슬롯은 모두 눈 2 + 코 자리(face)를 적는다
  {
    for (const [slot, cfg] of Object.entries(props.props).filter(([k]) => /^pet_cat/.test(k))) {
      assert.equal(cfg.face?.eyes?.length, 2, `${slot}: face.eyes 두 개`); assert.equal(cfg.face?.nose?.length, 3, `${slot}: face.nose`);
    }
    const { p, errors, warns } = await open(null);
    const rows = [], seats = [], SEAT_MEAN = 0.09;
    for (const coat of ['cheese', 'grey', 'milk', 'calico', 'choco']) {
      await pick(p, coat);
      for (const acc of ['glasses', 'flower', 'ribbon', 'star', 'beret', 'crown']) {
        const r = await p.evaluate((acc) => { const c = window.__cat3d; c.setAccessory(acc); return { a: c.accInfo(), g: c.glassesInfo(), glb: c.isGLB }; }, acc);
        assert.ok(r.a.visible >= 0.6, `${coat} ${acc}: 몸에 묻히지 않고 보인다 (${r.a.visible.toFixed(2)})`);
        if (r.glb && (acc === 'beret' || acc === 'crown')) assert.ok(r.a.fit?.top > 0.5, `${coat} ${acc}: 머리 꼭대기를 쟀다`);
        if (acc === 'glasses') {
          assert.ok(r.g.r >= 0.24 && r.g.r <= 0.3 && r.g.tube >= 0.024, `${coat}: 안경이 예전처럼 크다 (r ${r.g.r}, 테 ${r.g.tube})`);
          seats.push(`${coat} r${r.g.r.toFixed(3)} 틈 ${r.g.seat?.min}~${r.g.seat?.max} 평균 ${r.g.seat?.mean} 보임 ${r.g.visible.toFixed(2)}`); console.log('  안경 ' + seats.at(-1));
          assert.ok(r.g.seat?.fitted && r.g.seat.n >= 40, `${coat}: 얼굴 겉면에 맞춰 앉힘 (${JSON.stringify(r.g.seat)})`);
          assert.ok(r.g.seat.min >= -0.006, `${coat}: 테 가운데가 얼굴 속으로 안 들어감 — 콧등 · 눈두덩 몇 곳만 털에 반쯤 얹힘 (최소 틈 ${r.g.seat.min})`);
          assert.ok(r.g.seat.mean <= SEAT_MEAN, `${coat}: 얼굴에 딱 붙음 (평균 틈 ${r.g.seat.mean} ≤ ${SEAT_MEAN})`);
          assert.ok(r.g.off.every((d) => d < 0.02), `${coat}: 렌즈가 눈 위에 (${r.g.off})`);
          assert.ok(r.g.visible >= 0.85, `${coat}: 안경테가 얼굴에 묻히지 않는다 (${r.g.visible})`);
        }
        rows.push(`${{ cheese: '치즈', grey: '회색', milk: '흰', calico: '삼색', choco: '검은' }[coat]}-${acc}:${Math.round(r.a.visible * 100)}`);
      }
    }
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
    step(`꾸미기 맞춤 30 가지: 안경은 눈 위 · 예전처럼 크게 · 얼굴에 딱 붙게(${seats.join(' / ')}) · 85%↑ 보임, 리본 · 별 · 베레모 · 왕관 · 꽃 모두 60%↑ 보임 (${rows.join(' ')})`);
  }

  // 5) 살아 있는 치즈 · 회색 태비(사용자 피드백: 원화의 얼굴 · 비율 · 표정 그대로 숨 쉬고, 귀 · 꼬리가 움직이고, 쓰다듬으면 반응).
  //    저장소 치즈 · 회색 태비 GLB 는 귀 · 꼬리 뼈도 깜빡임 모프도 클립도 없다 → 불러온 뒤 메모리에서만 귀 L/R · 꼬리 3마디 뼈를 보탠다(파일은 그대로):
  //    · 쉬는 자세는 원본 그대로: 가중치를 바꾼 정점이 원래 자리에서 1e-4 안, 귀 정점 200↑ · 꼬리 400↑(회색 120↑ · 300↑)
  //    · 쉬기 8초: 배(Spine1)가 ±1.2%↑ 오르내리는데 머리 크기는 1 ± 0.002(얼굴 비율 그대로), 귀가 가끔 쫑긋, 꼬리 살랑
  //    · 머리 왼쪽 / 오른쪽 쓰다듬기: 귀가 눕는다(≥ 0.3 rad, 손 쪽 귀가 더) · 몸 쓰다듬기: 꼬리 뿌리가 들린다(≥ 0.12 rad)
  //    · 폴짝(cheer): 꼬리 끝이 쉴 때의 2.5 배 이상(≥ 0.2 rad)
  //    · 눈 감기 연출 없음(12-14 사용자 지시 "혐오스럽게 보이는 눈 감기 연출을 제거"): 눈꺼풀 덮개를 만들지 않고(rigInfo.live 에 lids 없음),
  //      쉬기 · 쓰다듬기 · 몸 · 폴짝 내내 화면의 진한 픽셀(그려진 눈동자)이 뜬 눈의 80% 이상 — 눈이 덮이거나 사라지지 않는다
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
        // 진한 픽셀(눈동자 · 입선) 수
        const dark = () => { const t = document.createElement('canvas'); t.width = 320; t.height = 180; const x = t.getContext('2d'); x.drawImage(cv, 0, 0, 320, 180);
          const d = x.getImageData(0, 0, 320, 180).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 < 60) k++; return k; };
        const log = {}, darkAt = {};
        const run = (name, sec, fn) => { (log[name] = []); for (let i = 0, n = Math.round(sec * 30); i < n; i++) { fn?.(i); c.step(1 / 30); log[name].push(c.liveState()); } };
        darkAt.open = dark();
        const eyes = []; // 단계마다 0.2초 간격 진한 픽셀
        const runE = (name, sec, fn) => run(name, sec, (i) => { fn?.(i); if (i % 6 === 5) eyes.push([name, dark()]); });
        runE('idle', 8);
        runE('petL', 2, () => c.pet(...at(...headL)));
        c.release(); run('rest', 2);
        runE('petR', 2, () => c.pet(...at(...headR)));
        c.release(); run('rest2', 2);
        runE('body', 2, () => c.pet(...at(...body)));
        c.release(); run('rest3', 2);
        c.cheer(); runE('cheer', 1.2);
        darkAt.min = Math.min(...eyes.map((e) => e[1])); darkAt.minAt = eyes.find((e) => e[1] === darkAt.min)[0];
        // 정지·골골 뒤 서로 다른 시간에 뛰어도 꼬리 동작이 사라지지 않아야 한다.
        // GPU에 제출하지 않고 같은 리그의 관절 각을 직접 읽는다.
        const peaks = [];
        for (const fps of [24, 30, 60]) for (const delay of [17, 39, 83, 156]) {
          for (let i = 0; i < delay; i++) c.step(1 / fps, false);
          c.cheer();
          let high = 0;
          for (let i = 0; i < fps; i++) {
            c.step(1 / fps, false);
            high = Math.max(high, c.liveState().tail[2]);
          }
          peaks.push(high);
        }
        return { log, darkAt, peaks, info: c.rigInfo.live, found: !!(headL && headR && body) };
      });
      assert.ok(r.found, `${coat}: 머리 왼쪽 · 오른쪽 · 몸 자리를 찾았다`);
      const { info, log, darkAt } = r;
      assert.ok(info.restDelta < 1e-4, `${coat}: 쉬는 자세는 원본 그대로 (정점 이동 ${info.restDelta})`);
      assert.ok(info.earL >= minEar && info.earR >= minEar && info.tail >= minTail, `${coat}: 귀 · 꼬리 정점 (${info.earL} / ${info.earR} / ${info.tail})`);
      assert.ok(!('lids' in info) && !('eyeR' in info), `${coat}: 눈꺼풀 덮개를 만들지 않는다`);
      assert.ok(darkAt.min >= darkAt.open * 0.8, `${coat}: 눈 감기 연출 없음 — 그려진 눈이 덮이지 않는다 (진한 픽셀 뜬 눈 ${darkAt.open} · 가장 적을 때 ${darkAt.min} @${darkAt.minAt})`);
      const mx = (a, f) => Math.max(...a.map(f)), mn = (a, f) => Math.min(...a.map(f));
      const idle = log.idle;
      assert.ok(mx(idle, (e) => e.belly) >= 1.012 && mn(idle, (e) => e.belly) <= 0.988, `${coat}: 숨쉬기: 배가 오르내린다 (${mn(idle, (e) => e.belly)} ~ ${mx(idle, (e) => e.belly)})`);
      const all = Object.values(log).flat();
      assert.ok(mx(idle, (e) => Math.abs(e.head - 1)) <= 0.002, `${coat}: 숨 쉴 때 머리 크기 그대로 (${mn(idle, (e) => e.head)} ~ ${mx(idle, (e) => e.head)})`);
      assert.ok(mn(all, (e) => e.head) >= 0.98, `${coat}: 몸을 눌러도 머리 크기 0.98↑ (${mn(all, (e) => e.head)})`);
      assert.ok(mx(idle, (e) => Math.max(e.earL, e.earR)) >= 0.06, `${coat}: 쉬는 동안 귀가 가끔 쫑긋`);
      assert.ok(mx(idle, (e) => e.tail[2]) >= 0.05, `${coat}: 쉬는 동안 꼬리 살랑 (${mx(idle, (e) => e.tail[2])})`);
      for (const [k, near, far] of [['petL', 'earL', 'earR'], ['petR', 'earR', 'earL']]) {
        const a = log[k];
        assert.ok(mx(a, (e) => e[near]) >= 0.3, `${coat}: ${k}: 귀가 눕는다 (${mx(a, (e) => e[near])})`);
        assert.ok(mx(a, (e) => e[near]) > mx(a, (e) => e[far]), `${coat}: ${k}: 손 쪽 귀(${near})가 더 눕는다 (${mx(a, (e) => e[near])} > ${mx(a, (e) => e[far])})`);
      }
      assert.ok(mx(log.body, (e) => e.tail[0]) >= 0.12 && mx(log.body, (e) => e.tail[0]) > mx(idle, (e) => e.tail[0]), `${coat}: 몸 쓰다듬기: 꼬리 뿌리가 들린다 (${mx(log.body, (e) => e.tail[0])})`);
      assert.ok(mx(log.cheer, (e) => e.tail[2]) >= Math.max(0.2, 2.5 * mx(idle, (e) => e.tail[2])), `${coat}: 폴짝: 꼬리 끝이 쉴 때보다 크게 (${mx(log.cheer, (e) => e.tail[2])} vs 쉴 때 ${mx(idle, (e) => e.tail[2])} — 흔드는 위상에 따라 0.26 ~ 0.45)`);
      const minimum = Math.min(...r.peaks);
      assert.ok(minimum >= Math.max(0.2, 2.5 * mx(idle, e => e.tail[2])),
        `${coat}: 24·30·60fps, 12번 폴짝 중 최저 꼬리 반응 ${minimum}`);
      const f = (n) => n.toFixed(2);
      rows.push(`${{ cheese: '치즈', grey: '회색' }[coat]} — 쉬는 자세 원본 그대로(${info.restDelta}) · 숨 배 ${f(mn(idle, (e) => e.belly))}~${f(mx(idle, (e) => e.belly))} 머리 1 · 쓰다듬으면 손 쪽 귀 눕힘(${f(mx(log.petL, (e) => e.earL))}/${f(mx(log.petR, (e) => e.earR))}) · 눈 감기 없음(눈동자 픽셀 ${darkAt.open} → 가장 적을 때 ${darkAt.min}) · 몸 → 꼬리 들림 ${f(mx(log.body, (e) => e.tail[0]))} · 폴짝 꼬리 ${f(mx(log.cheer, (e) => e.tail[2]))}`);
    }
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
    step(`살아 있는 치즈 · 회색 태비: ${rows.join(' / ')}`);
  }

  // 5b) 2.5D 교감 퍼펫(ui/cat25d.js) 부위별 모션(12-16 QA '교감 파츠별 모션'). 테스트가 step() 으로 시간을 직접 돌린다(60 fps):
  //    · 눈: 쓰다듬는 동안 웃는 눈(⌒)으로 감고, 손을 떼도 0.3초는 감은 채, 0.8초 안에 뜬다. 반쯤 감긴 눈(0.15~0.85)은 감을 때 · 뜰 때 각각 8 프레임(0.13초) 이하
  //      — 예전엔 손을 떼면 25 프레임(0.42초) 동안 반쯤 감긴 눈이 갈색 덩어리처럼 보였다
  //    · 귀: 머리를 쓰다듬으면 눕고(≥ 0.9), 몸을 쓰다듬으면 서 있다(≤ 0.05) · 꼬리: 몸을 쓰다듬으면 쉴 때보다 크게
  //    · 볼터치: 골골이 오르면 볼 자리에만 분홍이 진해진다(눈 아래 · 머리 안)
  {
    const { p, errors } = await open({ milk: null });
    const r = await p.evaluate(async () => {
      const { createCat25D } = await import('/js/ui/cat25d.js');
      const cv = document.createElement('canvas'); cv.width = 440; cv.height = 560; cv.style.cssText = 'position:fixed;left:420px;top:60px;width:440px;height:560px;z-index:999';
      document.body.append(cv);
      const c = createCat25D(cv); c.dispose(); // requestAnimationFrame 을 멈추고 step() 으로만 돌린다
      const st = c.state, R = cv.getBoundingClientRect(), at = (nx, ny) => [R.left + R.width * nx, R.top + R.height * ny];
      const box = (() => { for (let ny = 0.05; ny < 0.95; ny += 0.01) if (c.pet(...at(0.5, ny))) return ny; })(); c.release(); st.zone = null;
      const rec = [], run = (tag, sec, fn) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { fn?.(); c.step(1 / 60); rec.push({ tag, i, closed: st.closed, head: st.head, press: st.press, purr: st.purr, blush: st.blush }); } };
      run('rest', 1);
      const px = () => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      run('head', 2, () => c.pet(...at(0.45, box + 0.12)));
      const zoneHead = st.zone;
      // 볼터치: 같은 자세에서 볼터치만 끈 그림과 비교 — 달라진 픽셀이 머리(눈 줄 ± 얼굴 반 높이) 안에만 있다
      const withB = px(), keep = st.blush; st.blush = 0; c.redraw(); const noB = px(); st.blush = keep; c.redraw();
      let n = 0, y0 = 1e9, y1 = -1, pink = 0;
      for (let i = 0; i < withB.length; i += 4) { const d = Math.abs(withB[i] - noB[i]) + Math.abs(withB[i + 1] - noB[i + 1]) + Math.abs(withB[i + 2] - noB[i + 2]); if (d > 12) { n++; const y = (i / 4 / cv.width) | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (withB[i] - withB[i + 1] > noB[i] - noB[i + 1]) pink++; } }
      c.release(); run('after', 1.2);
      run('rest2', 1.5);
      run('body', 1.5, () => c.pet(...at(0.5, 0.8)));
      const zoneBody = st.zone;
      c.release(); run('after2', 1.5);
      const half = (tag, from = 0) => rec.filter((e) => e.tag === tag && e.i >= from && e.closed > 0.15 && e.closed < 0.85).length;
      const after = rec.filter((e) => e.tag === 'after');
      const mx = (tag, k) => Math.max(...rec.filter((e) => e.tag === tag).map((e) => e[k]));
      return { zoneHead, zoneBody, closeHalf: half('head'), openHalf: half('after'), at03: after[17].closed, openAt: after.findIndex((e) => e.closed < 0.05),
        headEar: mx('head', 'head'), bodyEar: mx('body', 'head'), bodyPress: mx('body', 'press'), blush: mx('head', 'blush'), restBlush: mx('rest', 'blush'),
        cheek: { n, y0, y1, pink } };
    });
    assert.equal(r.zoneHead, 'head'); assert.equal(r.zoneBody, 'body');
    assert.ok(r.closeHalf <= 8 && r.openHalf <= 8, `반쯤 감긴 눈 프레임: 감을 때 ${r.closeHalf} · 뜰 때 ${r.openHalf} (각 ≤ 8)`);
    assert.ok(r.at03 >= 0.95, `손을 떼고 0.3초는 눈을 감은 채 (${r.at03})`);
    assert.ok(r.openAt > 0 && r.openAt <= 48, `0.8초 안에 눈을 뜬다 (${r.openAt} 프레임)`);
    assert.ok(r.headEar >= 0.9 && r.bodyEar <= 0.05 && r.bodyPress >= 0.9, `귀: 머리 ${r.headEar.toFixed(2)} · 몸 ${r.bodyEar.toFixed(2)} (몸 눌림 ${r.bodyPress.toFixed(2)})`);
    assert.ok(r.restBlush < 0.01 && r.blush >= 0.6, `볼터치: 쉴 때 ${r.restBlush.toFixed(2)} → 쓰다듬기 2초 ${r.blush.toFixed(2)}`);
    assert.ok(r.cheek.n >= 300 && r.cheek.pink >= r.cheek.n * 0.9, `볼터치가 그려진다 (${JSON.stringify(r.cheek)})`);
    assert.ok(r.cheek.y1 - r.cheek.y0 <= 110, `볼터치는 볼 높이에만 (세로 ${r.cheek.y0}~${r.cheek.y1})`);
    assert.deepEqual(errors, []);
    await p.close();
    step(`2.5D 교감 부위별 모션: 반쯤 감긴 눈 감을 때 ${r.closeHalf} · 뜰 때 ${r.openHalf} 프레임(예전 10 · 25) · 손 떼고 0.3초 감은 채 · ${(r.openAt / 60).toFixed(2)}초에 뜸 · 귀 머리 ${r.headEar.toFixed(2)} / 몸 ${r.bodyEar.toFixed(2)} · 볼터치 0 → ${r.blush.toFixed(2)}(볼 자리 ${r.cheek.n}px)`);
  }

  // 6) 안경 고정(사용자 피드백: 안경이 얼굴에서 따로 놀았다). 털색 5 에 안경을 씌우고 둘러보기 · 머리 왼/오른쪽 쓰다듬기 · 폴짝 동안
  //    렌즈 가운데 ↔ 쉴 때 가장 가까웠던 얼굴 겉면 정점(뼈를 따라 움직인 자리)의 차이가 렌즈 반지름의 5% 안
  //    자리만 재므로 걸음마다 그리지 않는다(step(dt, false)): 수백 장을 한 번에 그리면 CI 의 소프트웨어 GL 에 쌓여
  //    다음 털색 버튼 탭이 30초를 넘겨 멈췄다(12-14 e5402ab CI). 뼈 · 렌즈 자리는 그린 것과 같다(updateMatrixWorld)
  {
    const { p, errors, warns } = await open(null);
    const rows = [];
    for (const coat of ['cheese', 'grey', 'milk', 'calico', 'choco']) {
      await pick(p, coat);
      const r = await p.evaluate(() => {
        const s = document.querySelector('.cat-stage'), c = window.__cat3d, cv = s.querySelector('canvas:not([hidden])'), R = cv.getBoundingClientRect();
        c.setAccessory('glasses'); c.release();
        for (let i = 0; i < 40; i++) c.step(1 / 30, false);
        const r = c.glassesInfo().r, base = c.glassesTrack();
        const heads = [];
        for (let y = 0.12; y < 0.6; y += 0.03) for (let x = 0.25; x < 0.75; x += 0.03) if (c.pet(R.left + R.width * x, R.top + R.height * y) === 'head') heads.push([x, y]);
        c.release(); for (let i = 0; i < 60; i++) c.step(1 / 30, false);
        heads.sort((a, b) => a[0] - b[0]);
        const L = heads[0], Rt = heads.at(-1);
        const drift = () => c.glassesTrack().reduce((m, t, i) => Math.max(m, Math.hypot(...t.off.map((v, j) => v - base[i].off[j]))), 0);
        let mx = 0, shut = 0, sy = 9, steps = 0;
        const eye = () => { const e = c.eyeInfo(); steps++; if (e.closed) shut++; sy = Math.min(sy, e.sy); }; // 12-15: 3D 눈 감기 0 — 쉬기 · 둘러보기 · 쓰다듬기 · 폴짝 내내
        const run = (n, fn) => { for (let i = 0; i < n; i++) { fn?.(i); c.step(1 / 30, false); eye(); if (i % 3 === 0) mx = Math.max(mx, drift()); } c.release(); for (let i = 0; i < 20; i++) { c.step(1 / 30, false); eye(); } };
        run(240); // 8초 쉬기(예전 깜빡임 간격 2.2 ~ 5.4초가 두 번 넘게 지나도록)
        run(45, (i) => c.look(R.left + R.width * (i < 22 ? 0.1 : 0.9), R.top + R.height * (i % 2 ? 0.1 : 0.9)));
        run(45, () => c.pet(R.left + R.width * L[0], R.top + R.height * L[1]));
        run(45, () => c.pet(R.left + R.width * Rt[0], R.top + R.height * Rt[1]));
        c.cheer(); run(40);
        run(90, () => c.pet(R.left + R.width * L[0], R.top + R.height * L[1])); // 오래 쓰다듬기(골골 0.55 넘김 — 예전엔 스르르 감김)
        c.setAccessory(null); c.step(0); // 마지막 한 장만 그린다
        return { drift: mx / r, found: !!(L && Rt), shut, sy, steps };
      });
      assert.ok(r.found, `${coat}: 머리 자리를 찾았다`);
      assert.ok(r.drift <= 0.05, `${coat}: 움직여도 안경이 얼굴에 붙어 있다 (렌즈 반지름의 ${(r.drift * 100).toFixed(1)}%)`);
      assert.ok(r.steps > 600 && r.shut === 0 && r.sy >= 0.99, `${coat}: 3D 눈 감기 없음 — ${r.steps} 걸음 중 감긴 눈 ${r.shut} · 뜬 눈 세로/가로 최소 ${r.sy.toFixed(2)}`);
      rows.push(`${{ cheese: '치즈', grey: '회색', milk: '흰', calico: '삼색', choco: '검은' }[coat]} ${(r.drift * 100).toFixed(1)}%`);
    }
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
    step(`3D 눈 감기 0(털색 5 × 쉬기 8초 · 둘러보기 · 쓰다듬기 · 폴짝 · 오래 쓰다듬기) · 안경 고정: 둘러보기 · 머리 왼/오른쪽 쓰다듬기 · 폴짝 동안 렌즈 ↔ 얼굴 차이 ≤ 렌즈 반지름 5% (${rows.join(' · ')})`);
  }

  // 4) 2.5D 교감 퍼펫(ui/cat25d.js → game/puppet.js): 귀에 꽂힌 리본 · 꽃핀은 귀와 한 몸으로 움직인다(12-16 QA '교감 파츠 모션').
  //    예전엔 액세서리가 몸에 붙어 있어 귀가 쫑긋하거나 눕을 때 귀만 3~5 px 미끄러져 귀 끝이 리본 밖으로 삐져나왔다.
  //    얼굴에 걸친 안경 · 별 안경과 머리 위 왕관 · 베레모 · 별은 몸에 남는다(귀를 따라가지 않는다)
  for (const parts of [true, false]) {
    const { p, errors } = await open({ milk: null });
    const r = await p.evaluate(async (parts) => {
      const A = await import('/js/game/art.js'), P = await import('/js/game/puppet.js');
      if (!parts) A.setMyCatOverride(null);
      A.composeMyCat('none', 'cheese');
      const assembled = !!A.img.mycat.drawParts;
      const W = 290, H = 350, poses = [{ ears: 0 }, { ears: 1 }, { ears: 1, sway: 0.9 }, { ears: 1, sway: -0.9 }];
      const draw = (acc, ps) => {
        A.composeMyCat(acc, 'cheese'); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
        P.drawPuppet(x, A.img.mycat, 0, 0, W, H, { t: 0, idle: 0, closed: 0, smile: 1, tail: 0, breathe: 0, sway: 0, ...ps });
        return x.getImageData(0, 0, W, H).data;
      };
      const base = poses.map((ps) => draw('none', ps));
      // 귀가 실제로 옮겨 간 거리: 맨몸 그림의 귀 자리(x 45~125) 가로 띠를 쉬는 자세와 맞대어 가장 잘 겹치는 이동량
      const shift = (b, y0, y1) => { let best = 0, bs = Infinity; for (let s = -12; s <= 12; s++) { let v = 0; for (let y = y0; y < y1; y++) for (let x = 45; x < 125; x++) { const i = (y * W + x) * 4, j = (y * W + x - s) * 4; for (let k = 0; k < 4; k++) v += Math.abs(base[0][j + k] - b[i + k]); } if (v < bs) { bs = v; best = s; } } return best; };
      const cen = (d, b) => { let sx = 0, n = 0; for (let i = 0; i < W * H; i++) { const j = i * 4; if (Math.abs(d[j] - b[j]) + Math.abs(d[j + 1] - b[j + 1]) + Math.abs(d[j + 2] - b[j + 2]) > 60) { sx += i % W; n++; } } return n ? sx / n : NaN; };
      const out = { ear: {}, body: {}, slip: {}, moved: {} };
      for (const acc of ['ribbon', 'flower', 'ribbon_red', 'glasses', 'star_glasses', 'crown', 'beret', 'star']) {
        A.composeMyCat(acc, 'cheese'); const rig = A.img.mycat.rig;
        (rig.accL.length ? out.ear : out.body)[acc] = rig.accL.length;
        if (!rig.accL.length) continue;
        const ac = rig.accL[0], cy = Math.round(ac.y + ac.h / 2), ds = poses.map((ps) => draw(acc, ps)), c0 = cen(ds[0], base[0]);
        out.slip[acc] = poses.map((_, i) => +Math.abs(cen(ds[i], base[i]) - c0 - shift(base[i], cy - 10, cy + 10)).toFixed(2));
        out.moved[acc] = poses.map((_, i) => +(cen(ds[i], base[i]) - c0).toFixed(2));
      }
      return { ...out, assembled };
    }, parts);
    assert.equal(r.assembled, parts);
    assert.deepEqual(Object.keys(r.ear).sort(), ['flower', 'ribbon', 'ribbon_red'], `귀에 꽂힌 액세서리만 귀 조각으로 뗀다 (${JSON.stringify(r)})`);
    for (const [acc, s] of Object.entries(r.slip)) {
      assert.ok(Math.max(...s) <= 2, `${acc}: 귀와 액세서리가 같이 움직인다 — 자세별 어긋남 ${s.join(' / ')} px (≤ 2)`);
      assert.ok(Math.abs(r.moved[acc][1]) >= 1.5, `${acc}: 귀 쫑긋 때 액세서리도 따라 옮겨 간다 (${r.moved[acc][1]} px)`);
    }
    assert.deepEqual(errors, []);
    await p.close();
    step(`2.5D ${parts ? '조립형' : '원화'} 퍼펫 귀 액세서리: 리본 · 꽃핀 · 빨간 리본이 귀와 함께 움직임(쫑긋 · 좌우 기울기 어긋남 ≤ 2 px: ${Object.entries(r.slip).map(([a, s]) => `${a} ${Math.max(...s)}`).join(' · ')}), 안경 · 별 안경 · 왕관 · 베레모 · 별은 몸에 남음`);
  }

  console.log('PASS');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
