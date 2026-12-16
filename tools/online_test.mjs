#!/usr/bin/env node
// 온라인 흐름 테스트: Firebase REST 를 가짜 서버로 바꿔치기해서 게스트 계정 → 세이브 동기화 → 이웃/랭킹/좋아요 → 로그를 확인한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const www = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

// ── 가짜 Firebase ──
const docs = new Map(), calls = [];
const DOCS = 'projects/demo/databases/(default)/documents';
const str = (v) => ({ stringValue: v }), int = (v) => ({ integerValue: String(v) });
docs.set('shops/other1', { name: str('두부'), shopLv: int(3), catLv: int(5), theme: str('strawberry'), weekKey: str('WEEK'), weekSold: int(900), likes: int(7), updatedAt: int(1), msg: str('안녕하세요') });
docs.set('config/live', { notice: str('') });
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await p.route('**/firebase-config.json', (r) => json(r, { apiKey: 'k', projectId: 'demo' }));
await p.route('https://identitytoolkit.googleapis.com/**', (r) => { calls.push('signUp'); json(r, { localId: 'me123', idToken: 'tok', refreshToken: 'ref', expiresIn: '3600' }); });
await p.route('https://firestore.googleapis.com/**', (r) => {
  const req = r.request(), u = new URL(req.url()), rel = decodeURIComponent(u.pathname).split('/documents')[1] || '';
  assert.equal(req.headers().authorization, 'Bearer tok');
  if (rel === ':runQuery') {
    const q = req.postDataJSON().structuredQuery; calls.push('query:' + q.from[0].collectionId + ':' + (q.orderBy?.[0].field.fieldPath || ''));
    return json(r, [...docs].filter(([k]) => k.startsWith('shops/') && k.split('/').length === 2).map(([k, fields]) => ({ document: { name: `${DOCS}/${k}`, fields } })));
  }
  const key = rel.slice(1);
  if (req.method() === 'GET') return docs.has(key) ? json(r, { name: `${DOCS}/${key}`, fields: docs.get(key) }) : json(r, { error: { message: 'NOT_FOUND' } }, 404);
  const fields = req.postDataJSON().fields;
  if (req.method() === 'POST') { calls.push('add:' + key + ':' + fields.type?.stringValue); return json(r, { name: `${DOCS}/${key}/x` }); }
  docs.set(key, { ...(docs.get(key) || {}), ...fields }); calls.push('set:' + key.split('/').slice(0, 3).join('/'));
  return json(r, { name: `${DOCS}/${key}`, fields });
});
const tap = (sel) => p.dispatchEvent(sel, 'pointerdown');
const step = (name) => console.log('  ✓', name);

try {
  // 콜드 스타트(12-16 QA): 타이틀은 3D 소품을 기다리지 않고, 교감 · 마을 고양이 GLB(pet_cat*)는 가게까지 오는 동안 받지 않는다
  const glbs = [], onReq = (r) => { if (/\.glb(\?|$)/.test(r.url())) glbs.push(r.url().replace(/^.*\/assets\/models\//, '')); };
  p.on('request', onReq);
  // GLB 를 1.5초 늦게 내준다: 빠른 기계에선 타이틀 전에 굽기가 끝나 버려 '기다리지 않는다'를 가릴 수 없었다(간헐 실패)
  const GLB = /\.glb(\?|$)/, slowGlb = async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue().catch(() => {}); };
  await p.route(GLB, slowGlb);
  await p.goto(url);
  await p.waitForSelector('#title:not([hidden])');
  const atTitle = await p.evaluate(async () => (await import('./js/game/props3d.js')).hasProp('cattower'));
  await p.mouse.click(900, 400);
  await p.fill('#name-input', '모찌'); await tap('#name-ok');
  await p.waitForFunction(() => !document.querySelector('#title'));
  const shop3d = await p.evaluate(async () => { const m = await import('./js/game/props3d.js'); return ['cattower', 'decor_register', 'pet_cat', 'pet_cat_grey'].map((k) => m.hasProp(k)); });
  p.off('request', onReq); await p.unroute(GLB, slowGlb);
  assert.equal(atTitle, false, '타이틀은 3D 소품 굽기를 기다리지 않는다');
  assert.deepEqual(glbs.filter((f) => f.startsWith('pet_cat')), [], `가게까지 고양이 GLB 를 받지 않는다 (${glbs.join(', ')})`);
  assert.deepEqual(shop3d, [true, true, false, false], '가게 첫 화면엔 캣타워 · 가구 3D 가 이미 있고 고양이 모델은 가게용으로 굽지 않는다');
  step(`콜드 스타트: 타이틀이 3D 소품을 기다리지 않음 · 가게까지 받은 GLB ${glbs.length}개(고양이 0) · 가게 첫 화면 3D 소품 준비됨`);
  await p.waitForTimeout(1500); while (await p.$('.card-get .btn')) { await tap('.card-get .btn'); await p.waitForTimeout(1300); }
  assert.ok(calls.includes('signUp')); step('게스트(익명) 계정으로 조용히 시작');

  assert.equal(await p.evaluate(() => __game.Online.syncNow(true)), true);
  const user = docs.get('users/me123'), shop = docs.get('shops/me123');
  assert.equal(JSON.parse(user.save.stringValue).cat.name, '모찌');
  assert.ok(user.sum.mapValue.fields.shopLv); assert.equal(shop.name.stringValue, '모찌'); assert.ok(!('likes' in shop));
  step('클라우드 세이브 + 가게 프로필 올리기 (필요한 필드만)');

  await tap('#btn-social'); await p.waitForSelector('[data-shop=other1]');
  await tap('[data-shop=other1]'); await tap('#visit-like'); await p.waitForTimeout(300);
  assert.ok([...docs.keys()].some((k) => k.startsWith('shops/other1/likes/me123_'))); assert.ok((await p.evaluate(() => __game.S.gold)) > 0);
  step('이웃 가게 놀러가기 + 좋아요(방문 선물)');
  await tap('.visit .btn.ghost'); await tap('[data-tab=rank]'); await p.waitForSelector('.rank-row');
  assert.ok(calls.includes('query:shops:weekSold')); assert.equal(await p.locator('.rank-row.me').count(), 0, '게스트는 랭킹에 오르지 않는다');
  step('랭킹 조회 (게스트는 구경만)');

  await p.evaluate(() => { __game.Online.log('error', 'test_error', { a: 1 }); }); await p.waitForTimeout(300);
  assert.ok(calls.includes('add:logs:error')); step('오류 로그 전송');
  // 오프라인 보상(12-16 QA): 30분 미만 자리 비움은 '다녀오셨어요!' 창 없이 바로 받고 알림 한 줄, 30분 이상은 창(받기 · 광고 2배)
  const reenter = async (min, clean) => {
    const sv = await p.evaluate(([m, c]) => { const d = JSON.parse(JSON.stringify(__game.S)); d.lastSeen = Date.now() - m * 60000; if (c !== undefined) d.care.clean = c; return JSON.stringify(d); }, [min, clean]);
    const expect = await p.evaluate(([a, m]) => import('./js/core/idle.js').then((I) => I.offlineIncome(JSON.parse(a), m * 60).coins), [sv, min]);
    await p.goto('about:blank'); await p.goto(url);
    await p.evaluate((x) => localStorage.setItem('cheesecat.save.v1', x), sv);
    await p.reload(); await p.waitForSelector('#title:not([hidden])'); await p.mouse.click(900, 400);
    await p.waitForFunction(() => !document.querySelector('#title') && !document.querySelector('#hud').hidden);
    await p.waitForTimeout(500);
    return { expect, got: await p.evaluate((g) => __game.S.gold - g, JSON.parse(sv).gold), popup: !!(await p.$('#offline-double')),
      toast: await p.evaluate(() => document.querySelector('#toasts .toast')?.textContent || ''),
      lines: await p.evaluate(() => document.querySelector('.offline-lines')?.textContent || '') };
  };
  const short = await reenter(10);
  // 알림은 줄 서서 하나씩 뜬다(포토카드 알림이 먼저 뜰 수 있다) → 10초 안에 한 번 보이면 된다
  await p.waitForFunction(() => /잠깐 비운 사이에도 손님이 왔어요/.test(document.querySelector('#toasts')?.textContent || ''), null, { timeout: 10000 });
  const long = await reenter(45);
  assert.ok(short.expect > 0 && !short.popup, `10분: 창 없이 (${JSON.stringify(short)})`);
  assert.ok(short.got >= short.expect && short.got < short.expect + 30, `10분: 정산 ${short.expect} 골드가 바로 들어온다 (${short.got})`);
  assert.ok(long.popup && long.got < long.expect, `45분: '다녀오셨어요!' 창이 뜨고 누르기 전엔 들어오지 않는다 (${JSON.stringify(long)})`);
  step(`오프라인 보상: 10분 → 창 없이 ${short.expect} 골드 바로 · 45분 → '다녀오셨어요!' 창(${long.expect} 골드 · 광고 2배)`);
  // 청결도 0 으로 4시간 비우면 예전엔 '평균 청결도 0' 이 떠 오류처럼 보였다 → 숫자 대신 말 + 치우는 법
  const dirty = await reenter(240, 0);
  assert.ok(dirty.popup && !/청결도 0/.test(dirty.lines) && /먼지가 많이 쌓였어요/.test(dirty.lines) && /먼지를 톡 누르면/.test(dirty.lines), `청결 0: 문구 (${dirty.lines})`);
  assert.ok(/가게가 깨끗했어요/.test(long.lines), `45분 · 청결 유지: 문구 (${long.lines})`);
  step(`오프라인 창 문구: 청결 0 → '${dirty.lines.match(/먼지[^캣최]*/)?.[0].replace('요바', '요 + 바')}' (숫자 0 없음)`);
  assert.deepEqual(errors, []); step('콘솔 오류 없음');
  console.log('PASS');
} catch (e) {
  console.error('FAIL', e.message, errors, calls);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
