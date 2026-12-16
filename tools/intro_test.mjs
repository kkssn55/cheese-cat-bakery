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

/** 'static'은 실제 게임. 나머지는 선택형 연출 슬롯의 테스트용 호스트를 붙인다. */
async function open(model, viewport = { width: 1280, height: 720 }, original = false) {
  const p = await browser.newPage({ viewport });
  const errors = [], warns = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !(model === 'missing' && /404/.test(m.text()))) errors.push(m.text());
    if (m.type() === 'warning' && /\[intro\]/.test(m.text())) warns.push(m.text());
  });
  if (original) await p.route('**/assets/img/mycat/mycat.json', r => r.fulfill({
    contentType: 'application/json', body: JSON.stringify({ ready: [], anchors: {}, parts: {} }),
  }));
  if (model !== 'static') {
    const html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
    await p.route(URL0, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8',
      body: html.replace('<div class="title-text">', '<span class="title-art" data-bare="1"></span><div class="title-text">') }));
  }
  if (model !== 'none' && model !== 'static') {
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
  await p.waitForSelector(model === 'static' ? '#title:not([hidden])' : '#title:not([hidden]) .intro-stage');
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
    return k > 72 * 96 * (s.classList.contains('bare') ? 0.005 : 0.5); // 투명 무대(bare, 타이틀 키비주얼 앞 고양이만): 아래에서 올라오는 고양이 · 그림자가 칠해지기 시작했으면 그려진 것
  };
  return s && { mode: s.dataset.mode, reason: s.dataset.reason, has3d: !!c3, on3d: !!c3?.classList.contains('on'), lit25: lit(s.querySelector('.intro-25d')), lit3: lit(c3), dead: !!window.__intro?.dead };
});
const waitReason = (p, re, timeout = 10000) => p.waitForFunction((src) => new RegExp(src).test(document.querySelector('.intro-stage')?.dataset.reason || ''), re.source, { timeout });

try {
  console.log('인트로 3D 슬롯');

  // 1) 타이틀 간판의 발바닥 아래에만 한글 CI를 놓는다. 가로·세로 중 더 큰 배율로 배경이 확대된다.
  for (const vp of [{ width: 667, height: 375 }, { width: 932, height: 430 }, { width: 1024, height: 768 }, { width: 1280, height: 720 }]) {
    const { p, errors } = await open('static', vp);
    const lay = await p.evaluate(async () => {
      const logo = document.querySelector('#title .title-logo');
      await logo.decode();
      // 실제 시즌 타이틀과 기본 그림의 간판 배치를 한 해상도에서 각각 확인한다.
      const title = document.getElementById('title');
      const seasonal = !logo.closest('.kv-fit');
      const first = logo.getBoundingClientRect();
      const firstVisible = first.width > 0 && first.left >= 0 && first.right <= innerWidth &&
        first.top >= 0 && first.bottom < document.querySelector('.title-start').getBoundingClientRect().top;
      const { layoutTitle } = await import('./js/ui/intro.js');
      if (seasonal) {
        const { titleSeason } = await import('./js/data/gpt_art2.js');
        title.classList.remove(titleSeason());
        layoutTitle(title, null);
      }
      const bottomInset = innerWidth === 1024 ? 20 : 0;
      document.documentElement.style.setProperty('--sab', bottomInset + 'px');
      window.dispatchEvent(new Event('resize'));
      const r = logo.getBoundingClientRect(), css = getComputedStyle(logo);
      const start = document.querySelector('.title-start').getBoundingClientRect();
      const k = Math.max(innerWidth / 1672, innerHeight / 941);
      const x = (innerWidth - 1672 * k) / 2, y = (innerHeight - 941 * k) / 2;
      return {
        firstVisible, hudHidden: document.querySelector('#hud').hidden, alt: logo.alt,
        extras: document.querySelectorAll('#title .kv-sign, #title canvas, #title .intro-stage').length,
        background: getComputedStyle(document.querySelector('#title .title-bg')).backgroundImage !== 'none',
        onSign: (r.left - x) / k >= 715 && (r.right - x) / k <= 1060 && (r.top - y) / k >= 262 && (r.bottom - y) / k <= 331,
        inside: r.width > 0 && r.left >= 0 && r.right <= innerWidth && start.top > r.bottom && start.bottom <= innerHeight - bottomInset + 1,
        crop: [css.objectFit, css.objectPosition, Math.round(r.height * logo.naturalWidth / r.width)],
      };
    });
    assert.ok(lay.firstVisible && lay.hudHidden && lay.inside && lay.background && lay.onSign, JSON.stringify(lay));
    assert.equal(lay.alt, '치즈냥 베이커리');
    assert.equal(lay.extras, 0, '추가 치즈 그림과 엠블럼 없음');
    assert.deepEqual(lay.crop, ['cover', '50% 100%', 165], '한글 영역만 보인다');
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('간판 발바닥 아래 한글 CI만 표시 (667×375 · 932×430 · 1024×768 · 1280×720, 배경 · 시작 버튼 유지)');

  // 정식 파츠는 원화를 잘라 붙이는 귀 마스크와 별개다. 실제로 두 귀가 따로 회전하고
  // 쓰다듬었을 때 원래 눈과 볼터치가 달라지는지 그려진 픽셀로 비교한다.
  {
    const { p, errors } = await open('none');
    const frames = await p.evaluate(async () => {
      const { img } = await import('./js/game/art.js');
      const cat = img.mycat;
      const c = document.createElement('canvas');
      c.width = cat.width; c.height = cat.height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const frame = pose => {
        ctx.clearRect(0, 0, c.width, c.height);
        cat.drawParts(ctx, 0, 0, c.width, c.height, { t: 0, breathe: 0, ...pose });
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const base = frame({}), ears = frame({ ears: 1 }), smile = frame({ smile: 1, closed: 1 });
      const diff = [0, 0, 0];
      for (let i = 0; i < base.length; i += 4) {
        if (Math.abs(base[i + 3] - ears[i + 3]) > 32) diff[i / 4 % c.width < c.width / 2 ? 0 : 1]++;
        if (Math.abs(base[i] - smile[i]) > 32) diff[2]++;
      }
      return { parts: cat.rig.parts, diff };
    });
    assert.ok(frames.parts.ears && frames.parts.tail && frames.parts.body);
    assert.ok(frames.diff.every(n => n > 10), JSON.stringify(frames));
    assert.deepEqual(errors, []);
    await p.close();
    step('분리한 왼쪽 귀 · 오른쪽 귀 · 교감 표정의 실제 픽셀 변화');
  }

  // 1-1) 타이틀(2.5D) 치즈 귀 · 귀가 있는 퍼펫 전부: 귀는 머리에 붙어 살짝만 움직이고, 두 겹(원래 귀 + 움직이는 귀)으로 보이지 않고, 효과선(!)과 섞이지 않는다
  {
    // 원화의 귀 마스크와 대체 액세서리도 파츠가 모두 설치된 빌드에서 계속 검증한다.
    const { p, errors } = await open('none', undefined, true);
    const ear = await p.evaluate(async () => {
      const A = await import('./js/game/art.js'), { img } = A, P = await import('./js/game/puppet.js');
      // 쫑긋 세기: 늘 -1~1, 5~7초에 0.3초만. (예전엔 나머지 연산이 음수를 돌려줘 타이틀 첫 2.7초 동안 왼쪽 귀가 10배로 튀어 77° 넘게 꺾였다)
      let maxTw = 0, on = 0, n = 0;
      for (const seed of [-1, 0, 1, 2.5, 8.3]) for (let t = 0; t < 30; t += 0.01) { const v = Math.abs(P.earTwitch(t, seed)); maxTw = Math.max(maxTw, v); if (v > 0) on++; n++; }
      const bad = [], rows = [];
      for (const k of Object.keys(img).filter((q) => img[q]?.puppet && img[q].rig.earL?.length)) {
        const im = img[k], r = im.rig, W = im.width, H = im.height;
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
        x.drawImage(r.src, 0, 0); const src = x.getImageData(0, 0, W, H).data;
        x.clearRect(0, 0, W, H); x.drawImage(im, 0, 0); const body = x.getImageData(0, 0, W, H).data; // 몸 레이어(귀 자리를 비운 것)
        let tq = 0; for (let t = 0; t < 20; t += 0.01) if (r.earL.every((e) => P.earTwitch(t, e.side) === 0)) { tq = t; break; }
        x.clearRect(0, 0, W, H); P.drawPuppet(x, im, 0, 0, W, H, { t: tq, idle: 0, blink: false, breathe: 0 }); const rest = x.getImageData(0, 0, W, H).data;
        let left = 0, torn = 0, inFx = 0, area = 0, diff = 0, cells = 0;
        for (const e of r.earL) {
          const pc = e.img.getContext('2d').getImageData(0, 0, e.w, e.h).data, mh = e.m.length / e.w;
          for (let y = 0; y < mh; y++) for (let xx = 0; xx < e.w; xx++) {
            if (!e.m[y * e.w + xx]) continue;
            const gx = e.x + xx, gy = e.y + y, g = (gy * W + gx) * 4, l = (y * e.w + xx) * 4; area++;
            if (body[g + 3] > 0) left++; // 몸에 원래 귀가 남아 있으면 귀가 움직일 때 두 겹으로 보인다
            if (Math.abs(pc[l + 3] - src[g + 3]) > 2 || (src[g + 3] > 0 && Math.abs(pc[l] - src[g]) + Math.abs(pc[l + 1] - src[g + 1]) + Math.abs(pc[l + 2] - src[g + 2]) > 6)) torn++; // 귀 조각 = 원본 귀
            if ((r.fx || []).some(([fx, fy, fw, fh]) => gx >= fx && gx < fx + fw && gy - r.dy >= fy && gy - r.dy < fy + fh)) inFx++;
          }
          for (let gy = Math.max(0, e.by - 6); gy < Math.min(H, e.by + e.bh + 2); gy++) for (let gx = Math.max(0, e.bx - 6); gx < Math.min(W, e.bx + e.bw + 6); gx++) {
            const g = (gy * W + gx) * 4; cells++;
            if (Math.abs(rest[g + 3] - src[g + 3]) > 40 || (src[g + 3] > 128 && Math.abs(rest[g] - src[g]) + Math.abs(rest[g + 1] - src[g + 1]) + Math.abs(rest[g + 2] - src[g + 2]) > 90)) diff++;
          }
        }
        if (left || torn || inFx || diff > cells * 0.005) bad.push({ k, left, torn, inFx, diff, cells });
        rows.push([k, r.earL.length, area]);
      }
      // 귀에 걸친 액세서리(꽃 · 리본 …)는 귀 자리를 비워도 지워지지 않는다: 가만히 있으면 액세서리를 얹은 원본과 같다
      const accBad = [];
      for (const acc of ['flower', 'ribbon', 'star', 'beret', 'crown', 'glasses']) {
        const im = A.composeMyCat(acc), r = im.rig, W = im.width, H = im.height, e = r.earL[0];
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
        x.drawImage(r.src, 0, 0); const src = x.getImageData(0, 0, W, H).data;
        let tq = 0; for (let t = 0; t < 20; t += 0.01) if (P.earTwitch(t, e.side) === 0) { tq = t; break; }
        x.clearRect(0, 0, W, H); P.drawPuppet(x, im, 0, 0, W, H, { t: tq, idle: 0, blink: false, breathe: 0 }); const rest = x.getImageData(0, 0, W, H).data;
        let diff = 0, cells = 0;
        for (let gy = e.by; gy < e.by + e.bh; gy++) for (let gx = e.bx; gx < e.bx + e.bw; gx++) {
          const g = (gy * W + gx) * 4; cells++;
          if (Math.abs(rest[g + 3] - src[g + 3]) > 40 || (src[g + 3] > 128 && Math.abs(rest[g] - src[g]) + Math.abs(rest[g + 1] - src[g + 1]) + Math.abs(rest[g + 2] - src[g + 2]) > 90)) diff++;
        }
        if (diff > cells * 0.005) accBad.push({ acc, diff, cells });
      }
      A.composeMyCat('none');
      return { maxTw, duty: on / n, bad, rows, accBad };
    });
    assert.ok(ear.maxTw <= 1 && ear.maxTw > 0.5 && ear.duty < 0.07, `귀 쫑긋 세기 ${ear.maxTw.toFixed(2)} · 움직이는 시간 ${(ear.duty * 100).toFixed(1)}%`);
    assert.deepEqual(ear.bad, [], '귀 자리 몸에 남은 픽셀 0 · 귀 조각 = 원본 귀 · 효과선 제외 · 가만히 있으면 원본과 같음');
    assert.deepEqual(ear.accBad, [], '귀에 걸친 액세서리가 지워지지 않음');
    assert.ok(ear.rows.some(([k]) => k === 'mycat') && ear.rows.length >= 9, '귀가 있는 퍼펫(알바생 라떼 · 모카 · 베리는 손그림 그림이라 빠짐): ' + ear.rows.map(([k]) => k).join(','));
    assert.deepEqual(errors, []);
    await p.close();
    step(`타이틀 치즈 귀 · 귀 퍼펫 ${ear.rows.length}종: 쫑긋 최대 ${ear.maxTw.toFixed(2)}(≤1) · 몸에 남은 원래 귀 0px(두 겹 없음) · 귀 조각 = 원본 · 효과선 제외 · 정지 = 원본 · 귀에 걸친 액세서리 6종 그대로`);
  }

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
