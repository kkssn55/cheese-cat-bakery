#!/usr/bin/env node
// (소형본 삼각형은 LITE_TRIS 목표 — 납작한 판 · 이음매가 많은 몇 개는 단순화가 멈춰 팩의 60% 까지 남는다)
// 마을 에셋 팩(game/town_pack.js) 테스트: 저장소의 팩 목록 · 파일이 서로 맞는지(노드), 그리고 브라우저에서
//   첫 진입 = 전부 받기 + 진행률 · 다시 켬 = 기기 캐시(받기 0) · 에셋 바뀜(version) = 바뀐 파일만 · 오프라인 = 소형본 · 깨진 파일 = 쓰지 않음
//   · 앱 번들 정리(tools/ci/strip_bundle.mjs)가 원본 · 팩만 빼고 소형본은 남기는지.
//   node tools/town_pack_test.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { PACK_SCHEMA, PACK_MANIFEST, PACK_TRIS, LITE_TRIS, packFileVersion } from '../www/js/game/town_pack_spec.js';
import { stripBundle } from './ci/strip_bundle.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(new URL(import.meta.url).pathname);
const www = path.resolve(here, '../www'), MODELS = path.join(www, 'assets/models');
const step = (s) => console.log(`  ✓ ${s}`);
console.log('마을 에셋 팩');

// ── 1) 저장소: 목록 ↔ 파일 ──
const man = JSON.parse(fs.readFileSync(path.join(MODELS, 'pack', PACK_MANIFEST), 'utf8'));
const ready = JSON.parse(fs.readFileSync(path.join(MODELS, 'town.json'), 'utf8')).ready;
assert.equal(man.schema, PACK_SCHEMA);
assert.equal(man.version, packFileVersion(man.files), 'version = 파일 해시로 정해짐(에셋이 바뀌면 같이 바뀐다)');
const names = Object.keys(man.files);
assert.deepEqual(names.slice().sort(), ready.map((id) => `town_${id}.glb`).filter((n) => fs.existsSync(path.join(MODELS, n))).sort(), '반입(ready)된 마을 GLB 하나마다 팩 하나');
let packBytes = 0, liteBytes = 0, origBytes = 0;
for (const n of names) {
  const f = man.files[n], pack = fs.readFileSync(path.join(MODELS, 'pack', n)), lite = fs.statSync(path.join(MODELS, 'lite', n)).size;
  assert.equal(pack.length, f.bytes, `${n}: 크기`); assert.equal(crypto.createHash('sha256').update(pack).digest('hex'), f.sha256, `${n}: sha256`);
  assert.equal(lite, f.lite.bytes, `${n}: 소형본 크기`);
  assert.ok(f.tris <= PACK_TRIS && f.lite.tris <= Math.max(LITE_TRIS * 1.25, f.tris * 0.6), `${n}: 삼각형 팩 ${f.tris} · 소형본 ${f.lite.tris}`);
  assert.ok(pack.length < 1024 * 1024 && lite < pack.length * 1.05, `${n}: 팩 ${pack.length} · 소형본 ${lite}`);
  packBytes += pack.length; liteBytes += lite; origBytes += fs.statSync(path.join(MODELS, n)).size;
}
assert.equal(man.bytes, packBytes);
// 마을 GLB 에 뼈대(skin)가 없다: 마을 LOD 가 도형을 바꾸면 SkinnedMesh 가 경계 구를 못 구해 마을이 멈춘다(12-15 3차 — 이웃 고양이 4종에서 드래그 중 TypeError)
for (const n of names) for (const dir of ['', 'pack', 'lite']) {
  const b = fs.readFileSync(path.join(MODELS, dir, n)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  assert.ok(!j.skins?.length, `${dir || '원본'}/${n}: 뼈대 ${j.skins?.length}`);
}
assert.ok(fs.readdirSync(path.join(MODELS, 'pack')).length === names.length + 1 && fs.readdirSync(path.join(MODELS, 'lite')).length === names.length, '남는 파일 없음');
const hd = names.filter((n) => man.files[n].src.startsWith('hd:'));
assert.ok(hd.length >= 26, `Drive HD 원본으로 만든 팩(12-15 2차 17 + 3차 같은 모델 HD 재업로드 9) ${hd.length}개`);
step(`목록 ${man.version}: ${names.length}개 · 팩 ${(packBytes / 1048576).toFixed(1)} MB · 소형본 ${(liteBytes / 1048576).toFixed(1)} MB (원본 ${(origBytes / 1048576).toFixed(1)} MB) · HD 원본 ${hd.length}개`);

// ── 2) 앱 번들 정리 ──
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'strip-')), m = path.join(tmp, 'assets/models');
  fs.mkdirSync(path.join(m, 'lite'), { recursive: true }); fs.mkdirSync(path.join(m, 'pack'));
  for (const f of ['town_a.glb', 'pet_cat.glb', 'decor_jar.glb', 'town.json', 'lite/town_a.glb', 'pack/town_a.glb', 'pack/town_pack.json']) fs.writeFileSync(path.join(m, f), 'x');
  const r = stripBundle(tmp);
  assert.deepEqual([r.removed, fs.readdirSync(m).sort()], [3, ['decor_jar.glb', 'lite', 'pet_cat.glb', 'town.json']]);
  fs.rmSync(path.join(m, 'lite'), { recursive: true });
  assert.throws(() => stripBundle(tmp), /lite 없음/, '소형본이 없으면 원본을 빼지 않는다');
  fs.rmSync(tmp, { recursive: true });
  step('앱 번들 정리: town_*.glb 원본 · pack/ 만 빠지고 소형본 · 다른 소품은 남음 · 소형본 없으면 멈춤');
}

// ── 3) 브라우저: 받기 · 캐시 · 버전 · 오프라인 ──
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
let served = [];
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/t.html') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><meta charset="utf-8">');
  const file = path.join(www, u);
  if (!file.startsWith(www) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  if (u.includes('/pack/')) served.push(path.basename(u));
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/t.html`;
const browser = await chromium.launch();
const run = (page) => page.evaluate(async () => {
  const P = await import('/js/game/town_pack.js');
  const prog = [];
  const r = await P.ensureTownPack({ onProgress: (p) => prog.push(p) });
  // 고른 파일 몇 개의 주소: 팩(blob:) 또는 소형본(assets/models/lite/)
  const ids = ['bakery_building', 'hamlet_cat_white', 'homes_butter_gazebo'];
  const urls = await Promise.all(ids.map(r.url));
  const ok = await Promise.all(urls.map(async (u) => { const b = await (await fetch(u)).arrayBuffer(); return new TextDecoder().decode(new Uint8Array(b, 0, 4)); }));
  r.release();
  return { stats: r.stats, prog: prog.length, last: prog.at(-1), urls: urls.map((u) => u.slice(0, 22)), magic: ok, info: await P.townPackInfo() };
});
try {
  // 첫 구역은 전체 팩 완료가 아니다. 다른 마을을 열거나 고해상도 파일을 추가해도 앞 캐시를 잃지 않는다.
  const partial = await browser.newPage();
  await partial.goto(URL0);
  served = [];
  const part = await partial.evaluate(async () => {
    const P = await import('/js/game/town_pack.js');
    const fetchOne = id => P.ensureTownPack({ want: new Set(['town_' + id + '.glb']) });
    const a = await fetchOne('bakery_building');
    const missing = await a.url('hamlet_cat_white');
    const b = await fetchOne('hamlet_mailbox');
    const again = await fetchOne('bakery_building');
    const selected = await P.ensureTownPack({ want: new Set(['town_bakery_building.glb']), onlyWanted: true });
    const coldDetail = [ (await selected.url('bakery_building')).startsWith('blob:'), await selected.url('hamlet_mailbox') ];
    selected.release();
    const result = { missing, coldDetail, first: a.stats.downloaded, second: b.stats.downloaded, again: again.stats.downloaded,
      info: await P.townPackInfo() };
    a.release(); b.release(); again.release();
    return result;
  });
  assert.deepEqual(served, [PACK_MANIFEST, 'town_bakery_building.glb', 'town_hamlet_mailbox.glb']);
  assert.deepEqual([part.first, part.second, part.again], [1, 1, 0]);
  assert.deepEqual(part.coldDetail, [true, 'assets/models/lite/town_hamlet_mailbox.glb']);
  assert.equal(part.missing, 'assets/models/lite/town_hamlet_cat_white.glb');
  assert.deepEqual([part.info.complete, part.info.files, part.info.bytes],
    [false, 2, man.files['town_bakery_building.glb'].bytes + man.files['town_hamlet_mailbox.glb'].bytes]);
  await partial.close();
  step('두 구역 순차 요청 · 중복 다운로드 없음 · 누락된 파일은 소형본 · 전체 완료와 부분 저장 구분');

  const ctx = await browser.newContext(); // 같은 컨텍스트 = 같은 기기 저장소(IndexedDB)
  let page = await ctx.newPage(); await page.goto(URL0);
  served = [];
  const A = await run(page);
  assert.equal(A.stats.reason, 'downloaded'); assert.equal(A.stats.mode, 'pack');
  assert.equal(A.stats.downloaded, names.length); assert.equal(A.stats.bytes, packBytes); assert.equal(A.stats.failed, 0);
  assert.ok(A.prog >= names.length && A.last.done === A.last.total && A.last.files === names.length, `진행률 ${A.prog}번 · 마지막 ${JSON.stringify(A.last)}`);
  assert.ok(A.urls.every((u) => u.startsWith('blob:')) && A.magic.every((m) => m === 'glTF'), JSON.stringify(A));
  assert.deepEqual(A.info, { version: man.version, files: names.length, complete: true, bytes: packBytes });
  step(`첫 진입: 팩 ${names.length}개 ${(A.stats.bytes / 1048576).toFixed(1)} MB 받음 · 진행률 ${A.prog}번 · 기기 캐시(IndexedDB)에 저장 · ${A.stats.ms} ms`);

  await page.close(); page = await ctx.newPage(); await page.goto(URL0); // 앱을 다시 켬
  served = [];
  const B = await run(page);
  assert.deepEqual([B.stats.reason, B.stats.downloaded, B.prog], ['cache', 0, 0]);
  assert.deepEqual(served, [PACK_MANIFEST], '목록만 확인하고 파일은 안 받는다');
  assert.ok(B.urls.every((u) => u.startsWith('blob:')) && B.magic.every((m) => m === 'glTF'));
  step(`다시 켬: 목록만 확인(${B.stats.ms} ms) · 받기 0 · 기기 캐시에서 읽음`);

  // 에셋이 바뀜: 한 파일(고양이)이 새 판으로 → version 이 바뀌고 그 파일만 다시 받는다
  const X = 'town_hamlet_cat_white.glb', Y = 'town_hamlet_cat_black.glb', man2 = structuredClone(man);
  man2.files[X] = { ...man2.files[X], sha256: man.files[Y].sha256, bytes: man.files[Y].bytes };
  man2.version = packFileVersion(man2.files);
  assert.notEqual(man2.version, man.version);
  await page.close(); page = await ctx.newPage();
  await page.route('**/pack/town_pack.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(man2) }));
  await page.route(`**/pack/${X}`, (r) => { served.push(X); r.fulfill({ contentType: 'model/gltf-binary', body: fs.readFileSync(path.join(MODELS, 'pack', Y)) }); });
  await page.goto(URL0); served = [];
  const C = await run(page);
  assert.deepEqual([C.stats.reason, C.stats.downloaded, C.stats.version, served], ['downloaded', 1, man2.version, [X]]);
  assert.equal(C.info.version, man2.version);
  step(`에셋 바뀜(version ${man.version} → ${man2.version}): 바뀐 파일 1개만 다시 받음`);

  // 깨진 파일(해시 다름)은 쓰지 않는다: 앞 판을 계속 쓰고 다음에 다시 받는다
  const man3 = structuredClone(man2); man3.files[X] = { ...man.files[X] }; man3.version = packFileVersion(man3.files);
  await page.close(); page = await ctx.newPage();
  await page.route('**/pack/town_pack.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(man3) }));
  await page.route(`**/pack/${X}`, (r) => r.fulfill({ contentType: 'model/gltf-binary', body: fs.readFileSync(path.join(MODELS, 'pack', X)).subarray(0, 1000) }));
  await page.goto(URL0);
  const D = await run(page);
  assert.deepEqual([D.stats.reason, D.stats.failed, D.stats.downloaded, D.info.complete], ['partial', 1, 0, false]);
  assert.ok(D.urls[1].startsWith('blob:') && D.magic[1] === 'glTF', '받아 둔 앞 판을 그대로 씀');
  step('끊긴 · 깨진 파일: 해시가 달라 버림 · 받아 둔 앞 판으로 그림 · 다음 진입에 다시 받음');
  await ctx.close();

  // 오프라인(빈 기기): 목록을 못 받음 → 앱에 든 소형본
  const ctx2 = await browser.newContext(); const p2 = await ctx2.newPage();
  await p2.route('**/pack/**', (r) => r.abort('internetdisconnected'));
  await p2.goto(URL0);
  const E = await run(p2);
  assert.deepEqual([E.stats.reason, E.stats.mode, E.stats.downloaded], ['offline', 'lite', 0]);
  assert.ok(E.urls.every((u) => u.startsWith('assets/models/lite/')) && E.magic.every((m) => m === 'glTF'), JSON.stringify(E.urls));
  step('오프라인 · 받기 실패(빈 기기): 소형본(assets/models/lite/)으로');
  await ctx2.close();
} finally { await browser.close(); server.close(); }
console.log('PASS');
