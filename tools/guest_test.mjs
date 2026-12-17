#!/usr/bin/env node
// 손님 파츠 시트(27~70) 회귀 테스트 (game/guest_art.js): 파일이 없어도 · 깨져도 지금 손님이 그대로 나오고, 경고는 한 줄인지.
//   node tools/guest_test.mjs
// 실제 시트 그림은 저장소에 없다. 정상 반입 경로는 테스트 안에서 메모리로 만든 PNG 파츠를 page.route 로 끼워 넣어 확인한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { blob } from './fixtures/make_png.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const www = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/`;
const { CUSTOMERS } = await import('../www/js/data/customers.js');
const BASE_IDS = CUSTOMERS.map((c) => c.id); // 지금 손님(동물 4 + 파스텔 스티커 손님 26 + GPT 3차 손그림 6 + 이웃 마롱 + 비밀 고양이 3) — 곰은 12-17 도감에서 뺐다
assert.equal(BASE_IDS.length, 40); assert.deepEqual(BASE_IDS.slice(0, 4).concat(BASE_IDS.slice(-3)), ['bunny', 'puppy', 'chick', 'pig', 'moon', 'purr', 'gourmet']);

const RIG = (size = [280, 320], extra = []) => ({ size, parts: [{ part: 'tail', at: [0.82, 0.62], pivot: [0.2, 0.9], rot: -10 }, { part: 'body', at: [0.5, 0.72] }, ...extra, { part: 'head', at: [0.5, 0.34] }] });
const PARTS = { 'tail.png': blob(90, 140, [200, 140, 90]), 'body.png': blob(200, 170, [230, 180, 120]), 'head.png': blob(190, 170, [240, 200, 150]), 'ear.png': blob(50, 70, [220, 160, 110]) };

const browser = await chromium.launch();
const step = (s) => console.log(`  ✓ ${s}`);

/** files: { 'guests.json': body | null(404), '<id>/rig.json': body, '<id>/<part>.png': Buffer | string(깨짐) | null(404) } — 없는 키는 404 */
async function open(files, viewport = { width: 1280, height: 720 }) {
  const p = await browser.newPage({ viewport });
  const errors = [], warns = [], asked = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text());
    if (m.type() === 'warning' && m.text().includes('[손님 파츠]')) warns.push(m.text());
  });
  p.on('request', (r) => { const m = r.url().match(/assets\/img\/guests\/(.+)$/); if (m) asked.push(m[1]); });
  if (files) {
    await p.route('**/assets/img/guests/**', (r) => {
      const key = r.request().url().split('/assets/img/guests/')[1].split('?')[0];
      const v = files[key];
      if (v == null) return r.fulfill({ status: 404, body: '' });
      const json = key.endsWith('.json');
      return r.fulfill({ contentType: json ? 'application/json' : 'image/png', body: json && typeof v === 'object' ? JSON.stringify(v) : v });
    });
  }
  await p.goto(URL0);
  await p.waitForSelector('#title:not([hidden])');
  await p.waitForFunction(() => performance.getEntriesByName('bakery-ready').length);
  return { p, errors, warns, asked };
}
const state = (p) => p.evaluate(async () => {
  const { CUSTOMERS } = await import('/js/data/customers.js');
  const { img } = await import('/js/game/art.js');
  const { guestHeight } = await import('/js/game/guest_art.js');
  const size = (id) => img[id] && { w: img[id].width, h: img[id].height, sheet: !!img[id].guestSheet, drawW: Math.round(guestHeight(img[id]) * img[id].width / img[id].height) };
  return { ids: CUSTOMERS.map((c) => c.id), g: JSON.parse(JSON.stringify(window.__guests)), bunny: size('bunny'), squirrel: size('squirrel'), fox: size('fox'), giraffe: size('giraffe'), moon: size('moon') };
});
async function enterGame(p) {
  await p.mouse.click(900, 360);
  await p.fill('#name-input', '모찌'); await p.dispatchEvent('#name-ok', 'pointerdown');
  await p.waitForFunction(() => !document.querySelector('#hud').hidden);
}

try {
  console.log('손님 파츠 시트 (27~70)');

  // 1) 지금 저장소 상태: ready 가 비어 있음 → 파츠를 하나도 요청하지 않고, 손님 그대로, 경고 0
  {
    const { p, errors, warns, asked } = await open(null);
    const s = await state(p);
    assert.deepEqual(s.ids, BASE_IDS, '손님 목록 그대로');
    assert.deepEqual(s.g, { ready: [], loaded: [], failed: [] });
    assert.deepEqual(asked, ['guests.json'], '목록 말고는 아무것도 요청하지 않는다');
    assert.deepEqual(s.bunny, { w: 209, h: 320, sheet: true, drawW: 90 }, '토끼는 지금 그림(파스텔 스티커 bunny, 12-15 — 예전 makeCritter 대신)');
    assert.equal(s.squirrel, undefined);
    await enterGame(p);
    const dex = await p.evaluate(() => { __game.UI.openCards('dex'); return [...document.querySelectorAll('[data-dex]')].map((e) => e.dataset.dex); });
    assert.deepEqual(dex, BASE_IDS, '도감도 그대로');
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
  }
  step('반입 없음(지금) → 목록만 읽고 파츠 요청 0 · 손님 · 도감 그대로 · 경고 0 · 오류 0');

  // 2) 정상 반입: 새 손님(다람쥐 · 여우)이 비밀 고양이 앞에 들어오고, 토끼는 그림만 바뀐다. 넓은 그림은 폭 124 안으로
  {
    const files = {
      'guests.json': { ready: ['squirrel', 'rabbit', 'fox', 'penguin', 'hamster', 'giraffe'] },
      'squirrel/rig.json': RIG(),
      'rabbit/rig.json': RIG([260, 300], [{ part: 'ear', at: [0.36, 0.1], flip: true }, { part: 'ear', at: [0.64, 0.1] }]),
      'fox/rig.json': RIG([400, 280]),
      'penguin/rig.json': RIG([240, 300]),
      'hamster/rig.json': RIG([240, 220]),
      'giraffe/rig.json': RIG([220, 460]), // 42 기린: 세로로 긴 그림
      ...Object.fromEntries(['squirrel', 'rabbit', 'fox', 'penguin', 'hamster', 'giraffe'].flatMap((id) => Object.entries(PARTS).map(([f, b]) => [`${id}/${f}`, b]))),
    };
    const { p, errors, warns } = await open(files, { width: 932, height: 430 });
    const s = await state(p);
    assert.deepEqual([...s.g.loaded].sort(), ['fox', 'giraffe', 'hamster', 'penguin', 'rabbit', 'squirrel']); assert.deepEqual(s.g.failed, []);
    assert.deepEqual(s.ids, [...BASE_IDS.slice(0, -3), 'squirrel', 'fox', 'penguin', 'hamster', 'giraffe', ...BASE_IDS.slice(-3)], '새 손님은 비밀 고양이 앞(시트 번호 순), 토끼는 새로 늘지 않음');
    assert.deepEqual(s.giraffe, { w: 220, h: 460, sheet: true, drawW: 66 }, '세로로 긴 기린도 키 138 상자 안(폭 66)');
    assert.deepEqual(s.squirrel, { w: 280, h: 320, sheet: true, drawW: 121 });
    assert.equal(s.bunny.w, 260, '토끼(bunny) 그림이 시트 30 으로 바뀜'); assert.ok(s.bunny.sheet);
    assert.ok(s.fox.drawW <= 124, '옆으로 넓은 손님은 폭 124 안으로 낮춰 그린다: ' + s.fox.drawW);
    assert.equal(s.moon.drawW, Math.round(138 * s.moon.w / s.moon.h), '비밀 고양이 크기는 그대로');
    await enterGame(p);
    // 다람쥐를 불러 빵 하나 들고 나갈 때까지 → 도감 등록, 화면 · 오븐 러시 이미지 경로에서 오류 없음
    const visit = await p.evaluate(() => {
      const { G, S } = __game; G.world.customers.length = 0;
      let c = null;
      for (let i = 0; i < 400 && !c; i++) { G.update(0.05); c = G.spawnCustomer('squirrel'); }
      for (let i = 0; i < 2000 && !S.dex.squirrel; i++) G.update(0.05);
      return { spawned: !!c, dex: S.dex.squirrel || 0 };
    });
    assert.ok(visit.spawned && visit.dex === 1, '다람쥐가 와서 도감에 등록: ' + JSON.stringify(visit));
    await p.waitForTimeout(300); // 그리는 프레임 몇 장
    const dex = await p.evaluate(() => { __game.UI.openCards('dex'); const e = document.querySelector('[data-dex=squirrel]'); return { on: !e.classList.contains('off'), name: e.querySelector('b').textContent, src: e.querySelector('img').src.slice(0, 22) }; });
    assert.deepEqual(dex, { on: true, name: '다람쥐', src: 'data:image/png;base64,' });
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
  }
  step('정상 반입(테스트용 메모리 PNG) → 다람쥐 · 여우 · 펭귄 · 햄스터 · 기린 새 손님, 토끼 그림 교체, 넓은 그림 폭 124 이하 · 긴 기린 키 138, 방문 → 도감 등록 · 경고 0');

  // 3) 깨진 파일 · 없는 파일 · 틀린 rig · 빈 그림 · 슬롯에 없는 이름 → 그 손님만 빠지고 경고는 딱 한 줄
  {
    const files = {
      'guests.json': { ready: ['owl', 'fox', 'hedgehog', 'squirrel', 'rabbit', 'ghost'] },
      'owl/rig.json': RIG(), 'owl/tail.png': PARTS['tail.png'], 'owl/body.png': 'not a png', 'owl/head.png': PARTS['head.png'],
      'fox/rig.json': '{ broken',
      'hedgehog/rig.json': { size: [280, 320], parts: [{ part: 'body', at: [0.5, 0.7] }] },
      'squirrel/rig.json': RIG(), 'squirrel/tail.png': PARTS['tail.png'], 'squirrel/body.png': PARTS['body.png'], // head.png 없음(404)
      'rabbit/rig.json': { size: [280, 320], parts: [{ part: 'body', at: [0, 0], pivot: [1, 1] }, { part: 'head', at: [0, 0], pivot: [1, 1] }] },
      'rabbit/body.png': PARTS['body.png'], 'rabbit/head.png': PARTS['head.png'],
    };
    const { p, errors, warns } = await open(files);
    const s = await state(p);
    assert.equal(warns.length, 1, '경고는 한 줄: ' + warns.join(' / '));
    for (const [id, why] of [['owl', 'body.png 못 읽음'], ['fox', 'rig.json JSON 이 깨짐'], ['hedgehog', '필수 파츠 없음: head'], ['squirrel', 'head.png 못 읽음'], ['rabbit', '비어 있음'], ['ghost', '슬롯에 없는 이름']])
      assert.ok(warns[0].includes(id) && warns[0].includes(why), `경고에 ${id}: ${why}`);
    assert.deepEqual(s.g.loaded, []); assert.equal(s.g.failed.length, 6);
    assert.deepEqual(s.ids, BASE_IDS, '손님 목록 그대로');
    assert.deepEqual(s.bunny, { w: 209, h: 320, sheet: true, drawW: 90 }, '토끼는 지금 그림(스티커) 그대로');
    await enterGame(p);
    await p.evaluate(() => { for (let i = 0; i < 600; i++) __game.G.update(0.05); });
    await p.waitForTimeout(300);
    assert.deepEqual(errors, [], '게임은 계속 돈다');
    await p.close();
  }
  step('깨진 PNG · 없는 PNG · 깨진 rig · 필수 파츠 없음 · 빈 그림 · 모르는 이름 → 그 손님만 기본 그림, 경고 1줄, 오류 0');

  // 4) 목록 파일 자체가 깨짐 · 없음 → 손님 그대로, 경고 한 줄
  for (const [label, body] of [['깨짐', 'nope'], ['없음', null]]) {
    const { p, errors, warns, asked } = await open({ 'guests.json': body });
    const s = await state(p);
    assert.equal(warns.length, 1); assert.ok(warns[0].includes('guests.json'), warns[0]);
    assert.deepEqual(s.ids, BASE_IDS); assert.deepEqual(asked, ['guests.json']);
    await enterGame(p);
    assert.deepEqual(errors, []);
    await p.close();
    step(`guests.json ${label} → 손님 그대로 · 경고 1줄`);
  }
  console.log('PASS');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
