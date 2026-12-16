// tools/check_glb.mjs 검수 기준 회귀 테스트 (node --test tools/check_glb.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { inspectGLB, SLOT_FILES, townTris, townMB, TOWN_TRIS, TOWN_VISUAL_CHECKS, townRejected, townRecheck, SCENE_BUDGET, slotBudget, sceneOf, slotOfFile, scanModels } from './check_glb.mjs';
import { TOWN_SHAPES, TOWN_PROPS, TOWN_BASE, TOWN_GROUND_GLB, TOWN_HAMLET_GLB, TOWN_PROP_RESERVED } from '../www/js/data/town_content.js';

const fixture = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures/meshopt_test.glb');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'glb-'));

// JSON 청크만 있는 최소 GLB (삼각형 1개)
function glb(name, json, padTo = 0) {
  const doc = { asset: { version: '2.0' }, buffers: [{ byteLength: 36 }], bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], ...json };
  let j = Buffer.from(JSON.stringify(doc)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const bin = Buffer.alloc(Math.max(36, padTo));
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const all = Buffer.concat([head, jh, j, bh, bin]); all.writeUInt32LE(all.length, 8);
  const f = path.join(tmp, name); fs.writeFileSync(f, all); return f;
}

test('테스트용 meshopt GLB 는 기본 검사를 통과한다', () => {
  const r = inspectGLB(fixture);
  assert.deepEqual(r.errors, []);
  assert.ok(r.info.extensions.includes('EXT_meshopt_compression'));
});

test('슬롯 파일명 규칙: 털색 5종 + 인트로', () => {
  assert.equal(SLOT_FILES.intro, 'intro_cat.glb');
  assert.equal(SLOT_FILES.pet_cat_choco, 'pet_cat_choco.glb');
  assert.equal(SLOT_FILES.pet_cat_grey, 'pet_cat_grey.glb');
  assert.ok(inspectGLB(fixture, { slot: 'intro' }).errors.some((e) => e.includes('intro_cat.glb')));
  const ok = glb('intro_cat.glb', { materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } }] });
  const r = inspectGLB(ok, { slot: 'intro' });
  assert.deepEqual(r.errors, []);
  assert.ok(r.info.visualChecks.some((v) => v.includes('점눈')) && r.info.visualChecks.some((v) => v.includes('검은 고양이')) && r.info.visualChecks.some((v) => v.includes('얼룩')));
});

test('재질: 금속은 반입 불가, 번들거림 · 광택 확장은 경고 (쇠맛 금지 · 무광)', () => {
  const metal = inspectGLB(glb('pet_cat_milk.glb', { materials: [{ name: 'fur' }] }), { slot: 'pet_cat_milk' }); // glTF 기본값 metallic 1
  assert.ok(metal.errors.some((e) => e.includes('금속')));
  const glossy = inspectGLB(glb('pet_cat_calico.glb', { materials: [{ name: 'fur', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.1 }, extensions: { KHR_materials_clearcoat: {} } }] }), { slot: 'pet_cat_calico' });
  assert.deepEqual(glossy.errors, []);
  assert.ok(glossy.warnings.some((w) => w.includes('번들거림')) && glossy.warnings.some((w) => w.includes('clearcoat')));
});

test('용량 10 MB 초과 · Draco 는 반입 불가', () => {
  const big = inspectGLB(glb('pet_cat_choco.glb', { materials: [{ pbrMetallicRoughness: { metallicFactor: 0 } }] }, 10.5 * 1024 * 1024), { slot: 'pet_cat_choco' });
  assert.ok(big.errors.some((e) => e.includes('10 MB')));
  const draco = inspectGLB(glb('pet_cat.glb', { extensionsUsed: ['KHR_draco_mesh_compression'], extensionsRequired: ['KHR_draco_mesh_compression'], materials: [{ pbrMetallicRoughness: { metallicFactor: 0 } }] }));
  assert.ok(draco.errors.some((e) => e.includes('Draco')));
});

test('리깅 GLB(Tripo 리깅본 형태): 본 · 클립을 찾고 반입 가능, 반입 금지 목록이 문서에 있다', async () => {
  const { makeRiggedCatGLB } = await import('./fixtures/make_glb.mjs');
  const f = path.join(tmp, 'pet_cat_choco.glb'); fs.writeFileSync(f, makeRiggedCatGLB());
  const r = inspectGLB(f, { slot: 'pet_cat_choco' });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.info.bones, { head: 'Head', neck: 'Neck', earL: 'Ear_L', earR: 'Ear_R', tail: 2 }); assert.equal(r.info.joints, 7); assert.deepEqual(r.info.animations, ['Idle', 'Jump']);
  const doc = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../docs/3D_PROPS.md'), 'utf8');
  assert.match(doc, /치즈 태비 스마트 메시 4종[^\n]*반입 금지[^\n]*큰 눈알/, '치즈 태비 스마트 메시 4종 = 반입 금지(큰 눈알 지오메트리)');
  for (const c of ['pet_cat_choco', 'pet_cat_milk', 'pet_cat_calico', 'pet_cat_grey']) assert.match(doc, new RegExp(`\`${c}\` → \`www/assets/models/${c}\\.glb\``), `${c} 반입 자리`);
});

test('회색 태비: 받은 이름(grey_tabby_rigged.glb) 그대로는 반입 불가, pet_cat_grey.glb 로 바꾸면 통과 · 문서에 5종 현황', async () => {
  const { makeRiggedCatGLB } = await import('./fixtures/make_glb.mjs');
  const raw = path.join(tmp, 'grey_tabby_rigged.glb'); fs.writeFileSync(raw, makeRiggedCatGLB({ color: [0.72, 0.74, 0.76, 1] }));
  assert.ok(inspectGLB(raw, { slot: 'pet_cat_grey' }).errors.some((e) => e.includes('pet_cat_grey.glb')), '받은 이름 그대로 = 파일명 규칙 위반');
  const f = path.join(tmp, 'pet_cat_grey.glb'); fs.copyFileSync(raw, f);
  const r = inspectGLB(f, { slot: 'pet_cat_grey' });
  assert.deepEqual(r.errors, []); assert.equal(r.info.bones.head, 'Head');
  const doc = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../docs/3D_PROPS.md'), 'utf8');
  assert.match(doc, /`grey_tabby_rigged\.glb`[^\n]*930 KB[^\n]*5,132/, '받은 파일 · 용량 · 면 수');
  assert.match(doc, /HD 텍스트[^\n]*큰 눈알[^\n]*폐기/, 'HD 텍스트 3회 = 큰 눈알로 폐기');
  const status = doc.slice(doc.indexOf('### 털색 5종 슬롯 현황'));
  assert.ok(status.length > 30, '5종 현황 표가 있다');
  for (const s of ['`pet_cat.glb`', '`pet_cat_milk.glb`', '`pet_cat_calico.glb`', '`pet_cat_choco.glb`', '`pet_cat_grey.glb`']) assert.ok(status.slice(0, 2000).includes(s), `현황 표에 ${s}`);
});

test('밀밭 플롯(Tripo wheat_farm_plot_low.glb): 바닥 교체 슬롯 town_farm_wheat · 이름 규칙 · 면수 상한 · 문서', async () => {
  assert.equal(SLOT_FILES.town_farm_wheat, 'town_farm_wheat.glb');
  assert.equal(townTris('town_farm_wheat'), 12000); assert.equal(townTris('town_farm_hay'), TOWN_TRIS);
  assert.ok(10322 <= townTris('town_farm_wheat'), '받은 모델 10,322 면은 이 슬롯 권장 안');
  const { makeRiggedCatGLB } = await import('./fixtures/make_glb.mjs');
  const raw = path.join(tmp, 'wheat_farm_plot_low.glb'); fs.writeFileSync(raw, makeRiggedCatGLB({ color: [0.92, 0.8, 0.4, 1] }));
  assert.ok(inspectGLB(raw, { slot: 'town_farm_wheat' }).errors.some((e) => e.includes('town_farm_wheat.glb')), '받은 이름 그대로 = 파일명 규칙 위반');
  const f = path.join(tmp, 'town_farm_wheat.glb'); fs.copyFileSync(raw, f);
  const r = inspectGLB(f, { slot: 'town_farm_wheat' });
  assert.deepEqual(r.errors, []); assert.ok(r.info.visualChecks.some((v) => v.includes('마을 말투')));
  const doc = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../docs/3D_PROPS.md'), 'utf8');
  assert.match(doc, /`wheat_farm_plot_low\.glb`[^\n]*7\.1 MB[^\n]*10,322/, '받은 파일 · 용량 · 면 수');
  assert.match(doc, /`town_farm_wheat` → `www\/assets\/models\/town_farm_wheat\.glb`/, '반입 자리');
});

test('베이커리 건물 외관 · 마을 분수(Tripo 생성 중): 바닥 교체 슬롯 · 면수/용량 권장 · 탈락 눈 검수 · 문서', () => {
  assert.equal(SLOT_FILES.town_bakery_building, 'town_bakery_building.glb'); assert.equal(SLOT_FILES.town_plaza_fountain, 'town_plaza_fountain.glb');
  assert.equal(townTris('town_bakery_building'), 20000); assert.equal(townTris('town_plaza_fountain'), 10000);
  assert.equal(townMB('town_bakery_building'), 3); assert.equal(townMB('town_plaza_fountain'), 2); assert.equal(townMB('town_farm_hay'), null);
  const heavy = inspectGLB(glb('town_plaza_fountain.glb', { materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } }] }, 2.5 * 1024 * 1024), { slot: 'town_plaza_fountain' });
  assert.deepEqual(heavy.errors, []); assert.ok(heavy.warnings.some((w) => w.includes('2 MB 이하 권장')), '권장 용량을 넘으면 경고');
  assert.ok(TOWN_VISUAL_CHECKS.some((v) => v.includes('각진')) && TOWN_VISUAL_CHECKS.some((v) => v.includes('큰 눈알')), '각진 메시 · 큰 눈알 탈락 항목');
  assert.ok(TOWN_VISUAL_CHECKS.some((v) => v.includes('파스텔 톤은 아이콘에만')), '파스텔은 아이콘만');
  const doc = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../docs/3D_PROPS.md'), 'utf8');
  for (const id of ['farm_wheat', 'bakery_building', 'plaza_fountain']) assert.match(doc, new RegExp(`\\| \`town_${id}\` → \`town_${id}\\.glb\` \\|`), `바닥 교체 표에 ${id}`);
});

// 실제 삼각형이 든 GLB: tris = [[x,y,z] × 3] 목록 (인덱스 없이 꼭짓점 그대로)
function meshGLB(name, tris) {
  const pos = Buffer.alloc(tris.length * 36);
  tris.flat(2).forEach((v, i) => pos.writeFloatLE(v, i * 4));
  const doc = { asset: { version: '2.0' }, buffers: [{ byteLength: pos.length }], bufferViews: [{ buffer: 0, byteLength: pos.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: tris.length * 3, type: 'VEC3' }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } }] };
  let j = Buffer.from(JSON.stringify(doc)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(pos.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const all = Buffer.concat([head, jh, j, bh, pos]); all.writeUInt32LE(all.length, 8);
  const f = path.join(tmp, name); fs.writeFileSync(f, all); return f;
}
// 10×10 칸 판(삼각형 200개, 모두 이어짐)
const plate = () => { const t = []; for (let i = 0; i < 10; i++) for (let k = 0; k < 10; k++) { t.push([[i, 0, k], [i + 1, 0, k], [i, 0, k + 1]], [[i + 1, 0, k], [i + 1, 0, k + 1], [i, 0, k + 1]]); } return t; };

test('떨어진 작은 조각: 벤치 발바닥처럼 몸통과 안 붙은 조각을 세어 경고 (붙어 있으면 조용)', () => {
  const whole = inspectGLB(meshGLB('town_front_bench.glb', plate()), { slot: 'town_front_bench' });
  assert.deepEqual(whole.errors, []);
  assert.deepEqual(whole.info.islands, { checked: true, pieces: 1, small: 0, smallTris: 0, tris: 200 });
  assert.ok(!whole.warnings.some((w) => w.includes('떨어진')), '붙어 있으면 경고 없음');
  assert.ok(!whole.warnings.some((w) => w.includes('리깅')), '마을 소품은 리깅 경고 없음');
  const paws = [...plate(), [[3, -0.3, 3], [3.2, -0.3, 3], [3, -0.3, 3.2]], [[6, -0.3, 6], [6.2, -0.3, 6], [6, -0.3, 6.2]]]; // 몸통 아래 떠 있는 발바닥 두 조각
  const r = inspectGLB(meshGLB('town_front_bench.glb', paws), { slot: 'town_front_bench' });
  assert.equal(r.info.islands.small, 2); assert.equal(r.info.islands.smallTris, 2);
  assert.ok(r.warnings.some((w) => w.includes('떨어진 작은 조각 2개') && w.includes('발바닥')), r.warnings.join(' / '));
  assert.ok(TOWN_VISUAL_CHECKS.some((c) => c.includes('떨어진 조각')), '눈 검수에도 있다');
  assert.equal(inspectGLB(fixture).info.islands.checked, false, 'meshopt 압축본은 풀지 않는다(받은 원본에 돌린다)');
  // 나무 벤치 실측(리토폴로지 10,255면)은 소품 권장 8,000 을 넘는다 → 경고(막지는 않음)
  assert.equal(townTris('town_front_bench'), TOWN_TRIS);
});

test('부드러운 메시 · 3D 프린터 느낌: 마을 슬롯에서 법선 없음 · 텍스처/꼭짓점 색 없음을 경고 (12-14 02:04 신규 소품 검수 기준)', () => {
  // 법선 · 텍스처 없는 판(단색 출력물 같은 모델) → 경고 두 줄, 막지는 않는다
  const bare = inspectGLB(meshGLB('town_park_cat_statue.glb', plate()), { slot: 'town_park_cat_statue' });
  assert.deepEqual(bare.errors, []);
  assert.ok(bare.warnings.some((w) => w.includes('법선(NORMAL) 없는') && w.includes('각지게')), bare.warnings.join(' / '));
  assert.ok(bare.warnings.some((w) => w.includes('3D 프린터')), bare.warnings.join(' / '));
  // 법선 · 텍스처가 있는 Tripo 내보내기(테스트 meshopt GLB) → 조용
  const tex = inspectGLB(fixture.replace(/[^/]+$/, 'meshopt_test.glb'));
  assert.ok(!tex.warnings.some((w) => w.includes('법선') || w.includes('3D 프린터')));
  // 교감 탭 고양이 슬롯에는 이 두 경고를 붙이지 않는다(리깅 검사가 따로 있다)
  assert.ok(!inspectGLB(meshGLB('pet_cat_grey.glb', plate()), { slot: 'pet_cat_grey' }).warnings.some((w) => w.includes('3D 프린터')));
  // 눈 검수: 쇠맛 · 3D 프린터 · 부드러운 곡면 · 작은 점눈 · 검은 고양이 눈동자
  const all = TOWN_VISUAL_CHECKS.join(' ');
  for (const k of ['쇠맛', '3D 프린터', '부드러운 곡면', '작은 점눈', '고양이 동상', '검은 고양이는 눈동자']) assert.ok(all.includes(k), k);
  // 새 슬롯 5종 + 기존 슬롯에 붙인 2종(빵 배달 자전거 · 과일 가판)
  for (const id of ['station_town_sign', 'farm_bread_oven', 'park_cat_statue', 'park_flowerfield', 'shops_jam_stand', 'lot_delivery_bike', 'shops_fruit_stall']) assert.equal(SLOT_FILES[`town_${id}`], `town_${id}.glb`, id);
});

test('탈락 · 재생성: 꽃수레 rev 1(큰 타원 눈)은 탈락 이력, 재생성본 rev 2 는 검수 통과 기록(passed) 전까지 check_glb 가 막는다', () => {
  assert.deepEqual(townRejected(), {}, '지금 막힌 판(rejected)은 없다 — 꽃수레는 재생성본 검수 대기(recheck)로 옮김');
  const re = townRecheck().shops_flower_cart;
  assert.equal(re.rev, 2); assert.ok(re.was.some((w) => w.includes('rev 1') && w.includes('큰 타원 눈')), '예전 판 탈락 이유가 남아 있다'); assert.equal(re.passed, '');
  const cart = meshGLB('town_shops_flower_cart.glb', plate());
  const r = inspectGLB(cart, { slot: 'town_shops_flower_cart' });
  assert.ok(r.errors.some((e) => e.includes('재생성본 검수 전 town_shops_flower_cart') && e.includes('rev 2') && e.includes('passed')), r.errors.join(' / '));
  // 사람이 소품 검수를 통과시키고 passed 를 적으면 열린다(예전 판 이력은 경고로 남음)
  const passed = { recheck: { shops_flower_cart: { ...re, passed: 'rev 2 · 소품 검수 7항목 통과 (작은 점눈)' } } };
  const ok2 = inspectGLB(cart, { slot: 'town_shops_flower_cart', manifest: passed });
  assert.deepEqual(ok2.errors, []);
  assert.ok(ok2.warnings.some((w) => w.includes('예전 판 탈락 이력') && w.includes('큰 타원 눈')), ok2.warnings.join(' / '));
  // 재생성본도 다시 탈락하면 rejected 로 → 오류
  const again = inspectGLB(cart, { slot: 'town_shops_flower_cart', manifest: { rejected: { shops_flower_cart: 'rev 2 도 큰 눈' } } });
  assert.ok(again.errors.some((e) => e.includes('탈락한 슬롯 town_shops_flower_cart') && e.includes('recheck')), again.errors.join(' / '));
  // 신규 Tripo GLB 4종 중 나머지 3종(고양이 우물 · 빵 가판대 · 빵 간판 → 지붕 빵 간판) 슬롯은 열려 있다
  for (const id of ['homes_cat_well', 'shops_bread_stand', 'bakery_roof_bread', 'front_streetlamp']) {
    const ok = inspectGLB(meshGLB(`town_${id}.glb`, plate()), { slot: `town_${id}` });
    assert.deepEqual(ok.errors, [], `${id} 슬롯은 열려 있다`);
  }
  for (const id of ['front_streetlamp', 'shops_bread_stand', 'homes_cat_well', 'homes_mailboxes', 'front_bench', 'bakery_roof_bread', 'shops_flower_cart']) assert.equal(SLOT_FILES[`town_${id}`], `town_${id}.glb`);
});

test('저장소 GLB(12-14 02:30 반입): 모두 슬롯 이름 · check_glb 반입 가능 · 10 MB 이하 · props.json / town.json ready 와 짝이 맞다', () => {
  const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '../www/assets/models');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort();
  const props = JSON.parse(fs.readFileSync(path.join(dir, 'props.json'), 'utf8')).props;
  const town = JSON.parse(fs.readFileSync(path.join(dir, 'town.json'), 'utf8'));
  const slotOf = Object.fromEntries(Object.entries(SLOT_FILES).map(([s, f]) => [f, s]));
  const propOf = Object.fromEntries(Object.entries(props).map(([k, v]) => [v.file, k]));
  for (const f of files) {
    assert.match(f, /^[a-z0-9_]+\.glb$/, `${f}: 소문자 snake_case — 받은 이름(browser-download-…)은 슬롯 이름으로 바꿔서 넣는다`);
    const slot = slotOf[f];
    assert.ok(slot || propOf[f], `${f}: 슬롯 파일명이거나 props.json 소품`);
    const r = inspectGLB(path.join(dir, f), slot ? { slot } : {});
    assert.deepEqual(r.errors, [], `${f}: ${r.errors.join(' / ')}`);
    assert.ok(r.info.bytes <= 10 * 1024 * 1024, `${f}: 10 MB 이하`);
    if (slot?.startsWith('town_')) assert.ok(town.ready.includes(slot.slice(5)), `${f}: town.json ready 에 ${slot.slice(5)}`);
    else if (slot) assert.equal(props[slot]?.file, f, `${f}: props.json 에 슬롯 ${slot}`);
  }
  for (const id of town.ready) assert.ok(files.includes(`town_${id}.glb`), `town.json ready ${id} → 파일이 있다`);
  for (const [k, v] of Object.entries(props)) assert.ok(files.includes(v.file), `props.json ${k} → ${v.file} 가 있다`);
  // main e0b3a52 의 Tripo 3종 → 슬롯 이름: 치즈 태비 라이트 리깅본 · 회색 태비 리깅본 · 베이커리 건물
  // + 12-14 03:52 Drive 'cheese-cat tripo' 리토폴로지본 3종: 발바닥 디딤돌 · 치즈 벤치 · 고양이 귀 아치
  // + 12-14 04:20 같은 폴더 3종: 고양이 마을 시계탑 · 고양이 발바닥 분수(분수 바닥 교체) · 우유병 가로등
  // + 12-14 04:48 같은 폴더 4종: 고양이 귀 대문 · 정원 꽃 아치 · 고양이 귀 등대 · 잼 병 가로등
  // + 12-14 05:15 같은 폴더 3종: 고양이 귀 버스정류장 · 크로와상 그네 · 우유병 우체통
  // + 12-14 정기 체크 같은 폴더 5종(20:49 UTC): 빵 모양 벤치 · 우유병 분수 · 딸기잼 병 화분 · 고양이 귀 우체국 간판(글자 없는 재생성본) · 고양이 귀 마을 게시판
  // + 12-14 정기 체크 2차 같은 폴더 9종(21:10 · 21:23 · 21:37 UTC): 고양이 귀 카페 간판 · 고양이 귀 우물 · 치즈 가로등 · 우유병 화분 · 밀가루 포대 더미 · 달걀 바구니 수레 · 크루아상 아치 · 치즈 조각 화단 · 프레첼 울타리
  // + 12-14 07:20 같은 폴더 3종(22:12 · 22:19 UTC): 치즈 베이커리 키오스크 · 발바닥 징검다리 다리 · 도넛 파라솔 테이블(재생성본)
  // + 12-14 07:27 대기열 같은 폴더 6종(22:36 UTC): 버터 정자 · 꿀단지 벌통(재생성본) · 컵케이크 토피어리(재재생성본) · 롤케이크 그네 · 치즈 바퀴 풍차 · 팬케이크 무대
  // + 2차 대기열 같은 폴더 6종(22:58 UTC): 딸기 케이크 분수 · 프레첼 아치 문 · 블루베리 머핀 우체통 · 찻주전자 정자 · 와플 울타리 벤치 · 시나몬 롤 전망대
  // + 08:16 대기열 같은 폴더 4종(23:16 UTC, 받은 이름은 하이픈): 마카롱 가로등 · 크루아상 버스정류장 · 바게트 이정표 · 롤케이크 터널
  // + 08:29 대기열 같은 폴더 4종(23:29 UTC): 쿠키 시계탑 · 우유병 급수탑 · 치즈 웨지 미끄럼틀 · 딸기잼 병 온실
  // + 08:43 대기열 같은 폴더 3종(23:43 UTC): 와플 대관람차 · 도토리 도서관 · 머랭 구름 전망대 (푸딩 연못 스푼다리 1차본은 불합격 · 재생성)
  // + 09:00 확정 같은 폴더 4종(00:00 UTC): 푸딩 연못 스푼 다리 재생성본 · 꿀단지 오두막 · 도넛 회전목마 · 팝콘 수레
  // + 08:56 배치 같은 폴더 2종(00:18 UTC): 진저브레드 풍차 · 컵케이크 열기구 (프레첼 아치 문은 기존 상점가 프레첼 아치 문과 중복 · 보류)
  // + 12-14 정기 체크 같은 폴더 5종(00:44 · 00:54 UTC): 딸기 쇼트케이크 오두막 · 레몬 타르트 배(재생성본) + 지면 장식 자갈 돌길 조각 · 들풀 꽃 패치 · 둥근 꽃밭
  // + 12-14 정기 체크 지면 2차 같은 폴더 8종(01:24 · 01:39 UTC): 지면 장식 징검돌 판 · 흙길 조각 · 풀 덤불 풀밭 · 클로버 풀밭 + 꽃 두른 돌우물 · 흰 울타리 · 피크닉 돗자리 · 버섯 의자
  // + 12-14 정기 체크 정원 풍경 3차 같은 폴더 9종(02:02 · 02:18 · 02:36 UTC): 장미 아치 · 꽃 손수레 + 지면 장식 나무 울타리 · 연잎 작은 연못 · 풀 언덕 · 개울 나무다리 · 라벤더 꽃밭 · 새 물그릇 돌대 · 돌 석등
  // + 12-14 정기 체크 정원 풍경 5차 같은 폴더 7종(04:01 · 04:16 UTC): 지면 장식 데이지 들판 · 코스모스 들판(세로 원반 → 눕힘) · 빨간 버섯 숲 + 키 큰 지면 장식 소나무 셋 · 버드나무 연못 · 대나무 숲 · 빨간 지붕 돌우물
  // + 12-14 정기 체크 정원 풍경 4차 같은 폴더 17종(02:49 · 03:05 · 03:19 · 03:35 · 03:47 · 03:55 UTC): 공원 나무 벤치 · 고양이 발바닥 화단 · 토분 셋(코드 소품 자리를 GLB 로) + 지면 장식 돌 포장 조각 · 이끼 돌길 굽이 · 둥근 클로버 잔디(세로 원반 → 눕힘) · 튤립 · 꽃길 · 갈대 웅덩이 · 둥근 라벤더 · 해바라기 · 장미 덤불 · 동글 관목 · 꽃 산울타리 공 + 키 큰 지면 장식 벚나무 · 단풍나무 · 그늘나무 (수국 덤불은 검수 탈락 — 파일 없음)
  // + 12-14 정기 체크 정원 풍경 6차 같은 폴더 24종(04:25 ~ 05:22 UTC): 납작한 지면 장식 16종 + 키 큰 지면 장식 8종 — 클로버 · 해바라기는 같은 슬롯 새 판으로 덮어씀(파일 수 그대로)
  // + 12-14 정기 체크 정원 풍경 7차 같은 폴더 8종(05:29 · 05:38 UTC): 작은 풍차 · 버섯 고리 · 풀밭 고양이 조각 · 이층 정원 분수 · 빨간 지붕 정자 · 우체통 기둥 · 허브 상자 텃밭 · 빨랫줄
  // + 12-14 정기 체크 정원 풍경 8차 같은 폴더 5종(05:52 UTC): 어린 벚꽃나무 · 돌 두른 석등 · 흙 빵 화덕 · 나무 그네 · 우유병 나무 상자
  assert.deepEqual(files, ['cattower.glb', 'decor_birthday_cake.glb', 'decor_cake_stand.glb', 'decor_chalkboard.glb', 'decor_cookie_jar.glb', 'decor_croissant_tray.glb', 'decor_donut_tower.glb', 'decor_egg_basket.glb', 'decor_jam_shelf.glb', 'decor_mixing_bowl.glb', 'decor_pastry_dome.glb', 'decor_register.glb', 'decor_rolling_pin.glb', 'pet_cat.glb', 'pet_cat_grey.glb', 'town_bakery_building.glb', 'town_bakery_cheese_bench.glb', 'town_farm_cheese_bed.glb', 'town_farm_cheese_windmill.glb', 'town_farm_croissant_arch.glb',
    'town_farm_egg_cart.glb', 'town_farm_flour_sacks.glb', 'town_farm_flower_barrow.glb', 'town_farm_honey_beehive.glb', 'town_farm_pretzel_fence.glb', 'town_front_bench.glb', 'town_front_bread_bench.glb', 'town_front_flowerbed.glb',
    'town_ground_apple_tree.glb', 'town_ground_arch_bridge.glb', 'town_ground_bamboo_grove.glb', 'town_ground_beehive.glb', 'town_ground_bird_bath.glb', 'town_ground_birdhouse.glb', 'town_ground_blossom_tree.glb', 'town_ground_cat_statue.glb',
    'town_ground_cherry_tree.glb', 'town_ground_clay_oven.glb', 'town_ground_clothesline.glb', 'town_ground_clover.glb', 'town_ground_clover_round.glb', 'town_ground_cobble_square.glb', 'town_ground_cobblestone.glb', 'town_ground_cosmos_meadow.glb',
    'town_ground_daffodil.glb', 'town_ground_daisy_meadow.glb', 'town_ground_dirt_path.glb', 'town_ground_fern_grove.glb', 'town_ground_flat_stones.glb', 'town_ground_flower_bed.glb', 'town_ground_flower_hedge.glb', 'town_ground_flower_lane.glb',
    'town_ground_flower_wagon.glb', 'town_ground_garden_fence.glb', 'town_ground_garden_fountain.glb', 'town_ground_garden_lantern.glb', 'town_ground_gazebo.glb', 'town_ground_grass_tuft.glb', 'town_ground_herb_garden.glb', 'town_ground_hill_mound.glb',
    'town_ground_ivy_wall.glb', 'town_ground_lantern_rocks.glb', 'town_ground_lavender.glb', 'town_ground_lavender_round.glb', 'town_ground_lavender_stalks.glb', 'town_ground_lily_pond.glb', 'town_ground_log_bench.glb', 'town_ground_mailbox.glb',
    'town_ground_maple_tree.glb', 'town_ground_market_stall.glb', 'town_ground_meadow.glb', 'town_ground_milk_crate.glb', 'town_ground_moss_rock.glb', 'town_ground_mossy_path.glb', 'town_ground_mushroom_grove.glb', 'town_ground_mushroom_ring.glb',
    'town_ground_pine_trees.glb', 'town_ground_poppy_meadow.glb', 'town_ground_pumpkin.glb', 'town_ground_reed_pond.glb', 'town_ground_rose_bush.glb', 'town_ground_rose_shrub.glb', 'town_ground_shade_tree.glb', 'town_ground_shrub_cluster.glb',
    'town_ground_signpost.glb', 'town_ground_stepping_stone.glb', 'town_ground_stone_lantern.glb', 'town_ground_stone_pond.glb', 'town_ground_stone_well.glb', 'town_ground_strawberry.glb', 'town_ground_sunflower.glb', 'town_ground_tulip.glb',
    'town_ground_tulip_meadow.glb', 'town_ground_vegetable_garden.glb', 'town_ground_wheelbarrow.glb', 'town_ground_willow_pond.glb', 'town_ground_windmill.glb', 'town_ground_wooden_bridge.glb', 'town_ground_wooden_fence.glb', 'town_ground_wooden_swing.glb',
    // + 12-16 Hyper3D 20종(Drive 'cheese-cat tripo' hyper3d_*.zip — 100만 → 8,000 삼각형 모양 줄이기 + 색 굽기, tools/hyper3d_import.mjs): 가게 해금 건물 6 · 시즌 랜드마크 12 · 상점 건물 2 + 12-16 2차 상점 카탈로그 26종
    'town_h3d_beach_kiosk.glb', 'town_h3d_blossom_kiosk.glb', 'town_h3d_blossom_tulip_cottage.glb', 'town_h3d_blue_cat_statue.glb', 'town_h3d_blue_tree_cottage.glb', 'town_h3d_bookstore.glb', 'town_h3d_cafe.glb', 'town_h3d_cat_beach_parasol.glb', 'town_h3d_cat_scarecrow.glb', 'town_h3d_cherry_blossom_bakery.glb', 'town_h3d_christmas_kiosk.glb', 'town_h3d_coral_mushroom_house.glb', 'town_h3d_earmuff_snow_cat.glb', 'town_h3d_flower_shop.glb', 'town_h3d_general_store.glb', 'town_h3d_hair_salon.glb', 'town_h3d_halloween_pumpkin_bakery.glb', 'town_h3d_herb_pharmacy.glb', 'town_h3d_jam_shed.glb', 'town_h3d_lavender_blossom_bakery.glb', 'town_h3d_lavender_tulip_cottage.glb', 'town_h3d_lemon_cottage.glb', 'town_h3d_lilac_cottage.glb', 'town_h3d_maple_book_cottage.glb', 'town_h3d_maple_leaf_cottage.glb', 'town_h3d_maple_pumpkin_bakery.glb', 'town_h3d_matcha_ice_cream.glb', 'town_h3d_mint_snow_cottage.glb', 'town_h3d_orange_mint_cafe.glb', 'town_h3d_orange_watermelon_parasol.glb', 'town_h3d_pharmacy.glb', 'town_h3d_pink_garden_cottage.glb', 'town_h3d_poinsettia_cottage.glb', 'town_h3d_post_office.glb', 'town_h3d_pumpkin_cat_statue.glb', 'town_h3d_purple_clock_lamp.glb', 'town_h3d_purple_pumpkin_house.glb', 'town_h3d_rainbow_toy_shop.glb', 'town_h3d_scarf_snow_cat.glb', 'town_h3d_snow_post_office.glb', 'town_h3d_strawberry_cake_house.glb', 'town_h3d_strawberry_ice_cream_house.glb', 'town_h3d_sunflower_salon.glb', 'town_h3d_teal_sunflower_cottage.glb', 'town_h3d_toy_shop.glb', 'town_h3d_winter_hair_salon.glb',
    'town_hamlet_baguette_lamp.glb', 'town_hamlet_bakery_corner.glb', 'town_hamlet_bakery_market.glb', 'town_hamlet_bakery_oven.glb', 'town_hamlet_bakery_sign.glb', 'town_hamlet_beehive.glb', 'town_hamlet_birdhouse.glb', 'town_hamlet_blossom_topiary.glb', 'town_hamlet_bread_bicycle.glb', 'town_hamlet_bread_stall.glb', 'town_hamlet_butter_bridge.glb', 'town_hamlet_caramel_pudding.glb', 'town_hamlet_cat_black.glb', 'town_hamlet_cat_black_bow.glb', 'town_hamlet_cat_black_kitten.glb', 'town_hamlet_cat_black_ribbon.glb', 'town_hamlet_cat_black_round.glb', 'town_hamlet_cat_blob_black.glb', 'town_hamlet_cat_brown_kitten.glb', 'town_hamlet_cat_calico.glb', 'town_hamlet_cat_calico_glasses.glb', 'town_hamlet_cat_calico_kitten.glb', 'town_hamlet_cat_calico_plump.glb', 'town_hamlet_cat_calico_round.glb', 'town_hamlet_cat_calico_vest.glb', 'town_hamlet_cat_chibi_white.glb', 'town_hamlet_cat_chubby_baker.glb', 'town_hamlet_cat_cookie_baker.glb', 'town_hamlet_cat_cream_clay.glb', 'town_hamlet_cat_ginger.glb', 'town_hamlet_cat_ginger_tabby.glb', 'town_hamlet_cat_grey_apron.glb', 'town_hamlet_cat_grey_chibi.glb', 'town_hamlet_cat_kitten.glb', 'town_hamlet_cat_lamp_sign.glb', 'town_hamlet_cat_lighthouse.glb', 'town_hamlet_cat_orange_baker.glb', 'town_hamlet_cat_orange_scarf.glb', 'town_hamlet_cat_peach_clay.glb', 'town_hamlet_cat_roof_well.glb', 'town_hamlet_cat_signpost.glb', 'town_hamlet_cat_statue.glb', 'town_hamlet_cat_tower.glb', 'town_hamlet_cat_water_bowl.glb', 'town_hamlet_cat_white.glb', 'town_hamlet_cat_white_apron.glb', 'town_hamlet_cat_white_fluffy.glb', 'town_hamlet_cat_white_kitten.glb', 'town_hamlet_ceramic_cat_arch.glb', 'town_hamlet_ceramic_cat_bag.glb', 'town_hamlet_ceramic_cat_baker.glb', 'town_hamlet_ceramic_cat_basket.glb', 'town_hamlet_ceramic_cat_scarf.glb', 'town_hamlet_ceramic_cat_sit.glb', 'town_hamlet_cheese_block_bench.glb', 'town_hamlet_cheese_bread_rock.glb', 'town_hamlet_cheese_cat_arch.glb', 'town_hamlet_cheese_slide.glb', 'town_hamlet_chicken_coop.glb', 'town_hamlet_cinnamon_carousel.glb', 'town_hamlet_clover_plant.glb', 'town_hamlet_cookie_clock_tower.glb', 'town_hamlet_cream_windmill.glb', 'town_hamlet_crescent_bed.glb', 'town_hamlet_croissant_bench.glb', 'town_hamlet_croissant_lamp.glb', 'town_hamlet_cupcake_lighthouse.glb', 'town_hamlet_curved_path.glb', 'town_hamlet_donut_fountain.glb', 'town_hamlet_egg_carton_greenhouse.glb', 'town_hamlet_flower_arbor.glb', 'town_hamlet_flower_cart.glb', 'town_hamlet_flower_hedge.glb', 'town_hamlet_flower_tree.glb', 'town_hamlet_flower_wheelbarrow.glb', 'town_hamlet_fruit_stall.glb', 'town_hamlet_fruit_tree.glb', 'town_hamlet_garden_fountain.glb', 'town_hamlet_garden_gazebo.glb', 'town_hamlet_gingerbread_stop.glb', 'town_hamlet_green_roof_bakery.glb', 'town_hamlet_hay_bale.glb', 'town_hamlet_honey_well.glb', 'town_hamlet_honeycomb_cottage.glb', 'town_hamlet_honeypot_stand.glb', 'town_hamlet_hydrangea_blue.glb', 'town_hamlet_hydrangea_pink.glb', 'town_hamlet_jam_cottage.glb', 'town_hamlet_jam_jar_lamp.glb', 'town_hamlet_jam_stall.glb', 'town_hamlet_kitten_black.glb', 'town_hamlet_kitten_white.glb', 'town_hamlet_macaron_ferris_wheel.glb', 'town_hamlet_mailbox.glb', 'town_hamlet_milk_kiosk.glb', 'town_hamlet_muffin_station.glb', 'town_hamlet_pancake_terrace.glb', 'town_hamlet_pastry_counter.glb', 'town_hamlet_picnic_blanket.glb', 'town_hamlet_picnic_umbrella.glb', 'town_hamlet_pie_sign.glb', 'town_hamlet_plaza_fountain.glb', 'town_hamlet_pot_lamp.glb', 'town_hamlet_pretzel_arch.glb', 'town_hamlet_pretzel_stand.glb', 'town_hamlet_pudding_trampoline.glb', 'town_hamlet_rose_cat_arch.glb', 'town_hamlet_rose_gate.glb', 'town_hamlet_round_tree.glb', 'town_hamlet_stone_oven.glb', 'town_hamlet_strawberry_windmill.glb', 'town_hamlet_street_lamp.glb', 'town_hamlet_sunflower_patch.glb', 'town_hamlet_sunflower_tall.glb', 'town_hamlet_sunflower_tuft.glb', 'town_hamlet_sunflowers.glb', 'town_hamlet_teacup_planter.glb', 'town_hamlet_tiny_cottage.glb', 'town_hamlet_topiary_pots.glb', 'town_hamlet_tulip_bed.glb', 'town_hamlet_veg_garden.glb', 'town_hamlet_waffle_bookshop.glb', 'town_hamlet_water_pump.glb', 'town_hamlet_wheat_plot.glb', 'town_hamlet_white_fence.glb', 'town_hamlet_wisteria_patch.glb', 'town_hamlet_wood_signpost.glb',
    'town_homes_butter_gazebo.glb', 'town_homes_cat_gate.glb', 'town_homes_cat_well.glb', 'town_homes_cheese_lamp.glb', 'town_homes_cookie_clock.glb', 'town_homes_croissant_stop.glb', 'town_homes_cupcake_balloon.glb', 'town_homes_cupcake_topiary.glb',
    'town_homes_flower_arch.glb', 'town_homes_gingerbread_windmill.glb', 'town_homes_honey_house.glb', 'town_homes_milk_tower.glb', 'town_homes_muffin_mailbox.glb', 'town_homes_picket_fence.glb', 'town_homes_post_sign.glb', 'town_homes_rose_arch.glb',
    'town_homes_shortcake_cottage.glb', 'town_homes_teapot_gazebo.glb', 'town_lot_cafe_sign.glb', 'town_lot_planters.glb', 'town_park_acorn_library.glb', 'town_park_cat_ear_arch.glb', 'town_park_cheese_slide.glb', 'town_park_cinnamon_lookout.glb',
    'town_park_croissant_swing.glb', 'town_park_jam_greenhouse.glb', 'town_park_lemon_boat.glb', 'town_park_lighthouse.glb', 'town_park_milk_fountain.glb', 'town_park_mushroom_stools.glb', 'town_park_paw_bridge.glb', 'town_park_paw_stones.glb',
    'town_park_picnic_set.glb', 'town_park_pudding_pond.glb', 'town_park_roll_cake_swing.glb', 'town_park_roll_tunnel.glb', 'town_park_stone_well.glb', 'town_park_strawberry_fountain.glb', 'town_park_waffle_wheel.glb', 'town_plaza_donut_carousel.glb',
    'town_plaza_donut_parasol.glb', 'town_plaza_fountain.glb', 'town_plaza_macaron_lamp.glb', 'town_plaza_meringue_lookout.glb', 'town_plaza_notice_board.glb', 'town_plaza_pancake_stage.glb', 'town_plaza_popcorn_cart.glb', 'town_plaza_waffle_bench.glb',
    'town_shops_baguette_sign.glb', 'town_shops_jam_lamp.glb', 'town_shops_jam_planter.glb', 'town_shops_milk_lamp.glb', 'town_shops_milk_mailbox.glb', 'town_shops_milk_planter.glb', 'town_shops_pretzel_gate.glb', 'town_station_bakery_kiosk.glb',
    'town_station_bus_stop.glb', 'town_station_clock.glb']);
  const cheese = inspectGLB(path.join(dir, 'pet_cat.glb'), { slot: 'pet_cat' }), grey = inspectGLB(path.join(dir, 'pet_cat_grey.glb'), { slot: 'pet_cat_grey' });
  for (const r of [cheese, grey]) { assert.ok(r.info.bones.head, '머리 본(mixamorig:Head)을 찾는다'); assert.ok(r.info.tris <= 50000, '교감 탭 권장 5만 삼각형 이하'); }
  assert.deepEqual([props.pet_cat.bones.head, props.pet_cat_grey.bones.head], ['mixamorig:Head', 'mixamorig:Head'], '받은 이름 그대로 적어도 cat3d 가 찾는다(three.js 는 : 를 지움)');
  const bld = inspectGLB(path.join(dir, 'town_bakery_building.glb'), { slot: 'town_bakery_building' });
  assert.ok(bld.info.tris <= townTris('town_bakery_building') && bld.info.mb <= townMB('town_bakery_building'), '바닥 교체 슬롯 면수 · 용량 상한 안');
});

test('Tripo 원본(리토폴로지 전) 잼 가판 · 과일 가판 · 우유 가게: 면 480만대 → 반입 불가 + 리토폴로지 안내, 원본은 저장소에 없다', () => {
  const RAW = { town_shops_jam_stand: [4914618, 150.4], town_shops_fruit_stall: [4846752, 145.3], town_shops_milk_shop: [4827736, 154.4] };
  const town = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../www/assets/models/town.json'), 'utf8'));
  assert.equal(SLOT_FILES.town_shops_milk_shop, 'town_shops_milk_shop.glb', '우유 가게 = 바닥 교체 슬롯');
  assert.equal(townTris('town_shops_milk_shop'), 12000); assert.equal(townMB('town_shops_milk_shop'), 2);
  for (const [slot, [faces, mb]] of Object.entries(RAW)) {
    const r = inspectGLB(glb(SLOT_FILES[slot], { accessors: [{ bufferView: 0, componentType: 5126, count: faces * 3, type: 'VEC3' }], materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } }] }), { slot });
    const e = r.errors.find((x) => x.includes('리토폴로지'));
    assert.ok(e && e.includes(townTris(slot).toLocaleString()) && e.includes('meshopt'), `${slot}: 면 ${faces.toLocaleString()} → 리토폴로지 안내 오류`);
    const id = slot.slice(5), note = town._intake[id];
    assert.ok(note.includes(faces.toLocaleString()) && note.includes(`${mb} MB`) && note.includes('시각 검수 합격') && note.includes('리토폴로지'), `${id}: town.json 반입 상태에 크기 · 면수 · 합격 · 리토폴로지 전제`);
    assert.ok(!town.ready.includes(id), `${id}: 원본은 ready 에 없다`);
  }
  assert.ok(town._upload.includes('활성') && town._upload.includes('해소'), 'Drive 폴더: 12-14 03:11 로그인 복구 뒤 업로드 메뉴 활성 (02:30 뷰어 막힘 해소)');
  assert.ok(town._pending.tripo_retopo.includes('15,806') && town._pending.tripo_retopo.includes('승인 대기'), '리토폴로지 승인 대기 · 크레딧 기록');
});

// Codex PR #44 (codex/mobile-asset-budget d86fe61) docs/mobile-asset-budget/budget.json 의 값 — 이 브랜치에는 없는 파일이라 숫자를 옮겨 둔다
const PR44 = {
  hardBytes: 10485760, hardTriangles: 300000,
  scenes: { main: { modelMiB: 2, triangles: 12000, edge: 1024, calls: 4, frameTriangles: 40000, frameCalls: 60 },
    town: { modelMiB: 2, triangles: 8000, edge: 1024, calls: 3, frameTriangles: 120000, frameCalls: 80 },
    pet: { modelMiB: 5, triangles: 50000, edge: 2048, calls: 8, frameTriangles: 80000, frameCalls: 45 },
    intro: { modelMiB: 5, triangles: 50000, edge: 2048, calls: 8, frameTriangles: 100000, frameCalls: 55 } },
  overrides: { town_farm_wheat: { triangles: 12000 }, town_bakery_building: { modelMiB: 3, triangles: 20000, calls: 5 }, town_plaza_fountain: { triangles: 10000, calls: 4 } },
  main: ['pantry', 'oven', 'shelf', 'counter', 'cattower', 'cat_cheese', 'cat_milk', 'cat_choco', 'cat_calico'],
  pet: ['pet_cat', 'pet_cat_milk', 'pet_cat_calico', 'pet_cat_choco', 'pet_cat_grey'],
};
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');

test('모바일 에셋 예산(Codex PR #44): 장면별 한 모델 상한이 PR #44 와 같고, 바닥 · 모양 교체는 자기 상한', () => {
  const fromCodex = (b) => ({ mb: b.modelMiB, tris: b.triangles, edge: b.edge, calls: b.calls, frameTris: b.frameTriangles, frameCalls: b.frameCalls });
  const file = path.join(ROOT, 'docs/mobile-asset-budget/budget.json'); // #44 가 main 에 머지돼 이 브랜치로 들어오면 그 파일과도 맞춘다
  for (const src of [PR44, ...(fs.existsSync(file) ? [JSON.parse(fs.readFileSync(file, 'utf8'))] : [])]) {
    for (const [k, b] of Object.entries(src.scenes)) { const { name, ...mine } = SCENE_BUDGET[k]; assert.ok(name); assert.deepEqual(mine, fromCodex(b), `장면 ${k}`); }
    for (const [slot, o] of Object.entries(src.overrides)) {
      const b = slotBudget(slot);
      if (o.modelMiB) assert.equal(b.mb, o.modelMiB, `${slot} MiB`); if (o.triangles) assert.equal(b.tris, o.triangles, `${slot} 삼각형`); if (o.calls) assert.equal(b.calls, o.calls, `${slot} 호출`);
    }
    for (const id of src.main) assert.equal(sceneOf(id), 'main'); for (const id of src.pet) assert.equal(sceneOf(id), 'pet');
    assert.equal(src.hardBytes, 10 * 1024 * 1024); assert.equal(src.hardTriangles, 300000);
  }
  assert.deepEqual(slotBudget('town_farm_hay'), { scene: 'town', ...SCENE_BUDGET.town }, '마을 소품 = 8,000 · 2 MB · 3 호출 · 1024');
  assert.equal(slotBudget('town_shops_milk_shop').tris, 12000); assert.equal(slotBudget('town_shops_milk_shop').kind, '바닥 교체');
  assert.deepEqual([slotBudget('town_street_tree').tris, slotBudget('town_street_tree').mb, slotBudget('town_street_tree').kind], [2000, 1, '모양 교체']);
  assert.equal(sceneOf(undefined), 'main', '슬롯을 모르면 가장 엄격한 메인 예산 (PR #44)'); assert.equal(sceneOf('intro'), 'intro');
  assert.equal(slotOfFile('cattower.glb'), 'cattower', 'props.json 메인 소품'); assert.equal(slotOfFile('pet_cat.glb'), 'pet_cat'); assert.equal(slotOfFile('x.glb'), null);
  // 모양 교체: 되풀이 수 × 한 개 상한이 마을 화면 예산(12만)의 절반을 넘지 않는다 (소품 · 건물 몫)
  const shapes = Object.values(TOWN_SHAPES).reduce((n, d) => n + d.count * d.tris, 0);
  assert.ok(shapes <= SCENE_BUDGET.town.frameTris / 2, `가로수 · 빵 가로등 합 ${shapes}`);
});

test('모바일 에셋 예산: 넘으면 경고만(막지 않음), 10 MB · 30만 삼각형은 그대로 반입 불가, 저장소 합격 GLB 3종은 안 깨진다', () => {
  const mat = [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } }];
  // Tripo 리토폴로지 쿼드 10,000 = 삼각형 20,000 → 마을 소품(디딤돌) 예산 8,000 초과 경고 · 쿼드 4,000 안내, 막지는 않는다
  const q10k = inspectGLB(glb('town_park_paw_stones.glb', { accessors: [{ bufferView: 0, componentType: 5126, count: 20000 * 3, type: 'VEC3' }], materials: mat }), { slot: 'town_park_paw_stones' });
  assert.deepEqual(q10k.errors, []);
  assert.ok(q10k.info.budgetWarnings.some((w) => w.includes('20,000') && w.includes('8,000') && w.includes('쿼드 4,000')), q10k.warnings.join(' / '));
  const tree = inspectGLB(glb('town_street_tree.glb', { accessors: [{ bufferView: 0, componentType: 5126, count: 20000 * 3, type: 'VEC3' }], materials: mat }), { slot: 'town_street_tree' });
  assert.ok(tree.info.budgetWarnings.some((w) => w.includes('모양 교체 예산 2,000') && w.includes('쿼드 1,000')), tree.warnings.join(' / '));
  // 프리미티브 4개 = 마을 소품 호출 3 초과
  const prims = inspectGLB(glb('town_farm_hay.glb', { meshes: [{ primitives: [0, 1, 2, 3].map(() => ({ attributes: { POSITION: 0 }, material: 0 })) }], materials: mat }), { slot: 'town_farm_hay' });
  assert.ok(prims.info.budgetWarnings.some((w) => w.includes('프리미티브 4개') && w.includes('3개 이하')), prims.warnings.join(' / '));
  // 메인 가구는 2 MB, 교감은 5 MB
  const heavy = inspectGLB(glb('cattower.glb', { materials: mat }, 2.2 * 1024 * 1024), { slot: 'cattower' });
  assert.deepEqual(heavy.errors, []); assert.ok(heavy.info.budgetWarnings.some((w) => w.includes('메인 2.5D 예산 2 MB')));
  assert.ok(!heavy.warnings.some((w) => w.includes('리깅')), '메인 가구는 리깅 경고 없음');
  assert.deepEqual(inspectGLB(glb('pet_cat_milk.glb', { materials: mat }, 2.2 * 1024 * 1024), { slot: 'pet_cat_milk' }).info.budgetWarnings, [], '교감 3D 는 5 MB 까지');
  // 저장소 GLB: 반입 불가 0. 예산 경고는 캣타워 프리미티브(10 > 4) · 치즈 태비 용량(5.46 > 5) + 12-14 03:52 Tripo 3종의 삼각형(8,000 초과) ·
  // 디딤돌 용량(2.01 > 2) + 12-14 04:20 시계탑 · 우유병 가로등의 삼각형(8,583 · 8,732) + 04:48 4종의 삼각형(대문 18,003 · 꽃 아치 10,471 · 등대 9,925 · 잼 병 9,938)
  // + 05:15 3종의 삼각형(버스정류장 10,266 · 크로와상 그네 10,286 · 우유병 우체통 10,274) + 정기 체크 3종의 삼각형(빵 모양 벤치 10,420 · 우유병 분수 10,491 · 게시판 8,217)
  // — 딸기잼 병 화분 7,425 · 우체국 간판 7,082 는 예산 안(1.65 · 1.6 MB 도 2 MB 안)
  // — 회색 태비 · 베이커리 건물 · 고양이 발바닥 분수(분수 슬롯 10,000)는 예산 안. 대문 1.96 MB 는 2 MB 안.
  // 경고는 막지 않는다(감축본이 오면 사라진다)
  const rows = Object.fromEntries(scanModels().map((r) => [r.file, r]));
  for (const r of Object.values(rows)) assert.deepEqual(r.errors, [], `${r.file}: ${r.errors.join(' / ')}`);
  assert.deepEqual(rows['pet_cat_grey.glb'].info.budgetWarnings, []); assert.deepEqual(rows['town_bakery_building.glb'].info.budgetWarnings, []);
  assert.deepEqual(rows['pet_cat.glb'].info.budgetWarnings.map((w) => w.split(':')[0]), ['용량 5.46 MB']);
  assert.deepEqual(rows['cattower.glb'].info.budgetWarnings.map((w) => w.split(':')[0]), ['프리미티브 10개']);
  assert.deepEqual(rows['town_bakery_cheese_bench.glb'].info.budgetWarnings.map((w) => w.split(':')[0]), ['삼각형 10,500']);
  assert.deepEqual(rows['town_park_cat_ear_arch.glb'].info.budgetWarnings.map((w) => w.split(':')[0]), ['삼각형 10,499']);
  assert.deepEqual(rows['town_park_paw_stones.glb'].info.budgetWarnings.map((w) => w.split(':')[0]), ['용량 2.01 MB', '삼각형 18,946']);
  assert.deepEqual(rows['town_plaza_fountain.glb'].info.budgetWarnings, [], '분수 바닥 교체 예산 10,000 · 2 MB · 4 안');
  assert.deepEqual(rows['town_shops_milk_lamp.glb'].info.budgetWarnings.map((w) => w.split(':')[0]), ['삼각형 8,732']);
  assert.deepEqual(rows['town_station_clock.glb'].info.budgetWarnings.map((w) => w.split(':')[0]), ['삼각형 8,583']);
  for (const [f, t] of [['town_homes_cat_gate.glb', '18,003'], ['town_homes_flower_arch.glb', '10,471'], ['town_park_lighthouse.glb', '9,925'], ['town_shops_jam_lamp.glb', '9,938'],
    ['town_station_bus_stop.glb', '10,266'], ['town_park_croissant_swing.glb', '10,286'], ['town_shops_milk_mailbox.glb', '10,274'],
    ['town_front_bread_bench.glb', '10,420'], ['town_park_milk_fountain.glb', '10,491'], ['town_plaza_notice_board.glb', '8,217'], ['town_homes_butter_gazebo.glb', '10,842']]) assert.deepEqual(rows[f].info.budgetWarnings.map((w) => w.split(':')[0]), [`삼각형 ${t}`], f);
  // CI: npm test 의 `check_glb --all` 이 GitHub Actions 에서 예산 초과를 ::warning 줄로 낸다(종료 0), 반입 불가가 있으면 ::error · 종료 1
  const ci = spawnSync(process.execPath, [path.join(ROOT, 'tools/check_glb.mjs'), '--all'], { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: 'true' } });
  assert.equal(ci.status, 0, ci.stdout + ci.stderr);
  const ann = ci.stdout.split('\n').filter((l) => l.startsWith('::'));
  assert.deepEqual(ann.map((l) => l.split('::')[1].replace(/^warning file=www\/assets\/models\/|,title=모바일 에셋 예산$/g, '')),
    ['cattower.glb', 'pet_cat.glb', 'town_bakery_cheese_bench.glb', 'town_farm_croissant_arch.glb', 'town_farm_egg_cart.glb', 'town_farm_flour_sacks.glb', 'town_farm_pretzel_fence.glb', 'town_front_bread_bench.glb', 'town_ground_cobblestone.glb', 'town_ground_meadow.glb',
      'town_hamlet_baguette_lamp.glb', 'town_hamlet_bakery_market.glb', 'town_hamlet_cat_chubby_baker.glb', 'town_hamlet_clover_plant.glb', 'town_hamlet_clover_plant.glb', 'town_hamlet_clover_plant.glb', 'town_hamlet_crescent_bed.glb', 'town_hamlet_croissant_bench.glb', 'town_hamlet_jam_cottage.glb', 'town_hamlet_teacup_planter.glb', 'town_hamlet_tulip_bed.glb', // 12-15 3차 셋째 띠: 빵 장터 노점 8,150 · 통통 제빵사 고양이 8,007 · 초승달 화단 8,003 · 튤립 화단 8,250 삼각형(경량화 목표 8,000 언저리)
      // 12-15 이웃 동네: 삼각형 10,016 ~ 11,101(바게트 가로등 · 크루아상 벤치 · 잼 병 오두막 · 찻잔 화분) · 클로버 둔덕 텍스처 2048 × 3 — 경고만(막지 않음), 1 단계 LOD 부터 그림
      'town_homes_butter_gazebo.glb', 'town_homes_cat_gate.glb', 'town_homes_cat_well.glb', 'town_homes_cheese_lamp.glb', 'town_homes_flower_arch.glb', 'town_homes_shortcake_cottage.glb', 'town_lot_cafe_sign.glb', 'town_park_cat_ear_arch.glb', 'town_park_croissant_swing.glb', 'town_park_lemon_boat.glb', 'town_park_lighthouse.glb',
      'town_park_milk_fountain.glb', 'town_park_paw_bridge.glb', 'town_park_paw_stones.glb', 'town_park_paw_stones.glb', 'town_plaza_donut_parasol.glb', 'town_plaza_notice_board.glb', 'town_shops_jam_lamp.glb', 'town_shops_milk_lamp.glb', 'town_shops_milk_mailbox.glb', 'town_shops_milk_planter.glb',
      'town_station_bakery_kiosk.glb', 'town_station_bus_stop.glb', 'town_station_clock.glb']);
  for (const f of ['town_shops_jam_planter.glb', 'town_homes_post_sign.glb', 'town_farm_cheese_bed.glb']) assert.deepEqual(rows[f].info.budgetWarnings, [], `${f}: 예산 안`);
  // 12-14 07:27 대기열 · 2차 대기열 12종: 버터 정자(10,842)만 소품 예산 8,000 넘음, 나머지 11종은 5,542~5,788 로 예산 안
  for (const f of ['town_farm_honey_beehive.glb', 'town_homes_cupcake_topiary.glb', 'town_park_roll_cake_swing.glb', 'town_farm_cheese_windmill.glb', 'town_plaza_pancake_stage.glb', 'town_park_strawberry_fountain.glb',
    'town_shops_pretzel_gate.glb', 'town_homes_muffin_mailbox.glb', 'town_homes_teapot_gazebo.glb', 'town_plaza_waffle_bench.glb', 'town_park_cinnamon_lookout.glb']) assert.deepEqual(rows[f].info.budgetWarnings, [], `${f}: 예산 안`);
  // 08:16 대기열 4종: 5,720~5,870 삼각형 · 0.47~0.55 MB 로 모두 예산 안(경고 수 그대로 30)
  for (const f of ['town_plaza_macaron_lamp.glb', 'town_homes_croissant_stop.glb', 'town_shops_baguette_sign.glb', 'town_park_roll_tunnel.glb']) assert.deepEqual(rows[f].info.budgetWarnings, [], `${f}: 예산 안`);
  // 08:29 대기열 4종: 5,586~5,902 삼각형 · 0.49~0.58 MB 로 모두 예산 안(경고 수 그대로 30)
  for (const f of ['town_homes_cookie_clock.glb', 'town_homes_milk_tower.glb', 'town_park_cheese_slide.glb', 'town_park_jam_greenhouse.glb']) assert.deepEqual(rows[f].info.budgetWarnings, [], `${f}: 예산 안`);
  // 08:43 대기열 3종: 5,578~5,870 삼각형 · 0.54~0.61 MB 로 모두 예산 안(경고 수 그대로 30)
  for (const f of ['town_park_waffle_wheel.glb', 'town_park_acorn_library.glb', 'town_plaza_meringue_lookout.glb']) assert.deepEqual(rows[f].info.budgetWarnings, [], `${f}: 예산 안`);
  // 09:00 확정 4종: 5,604~5,834 삼각형 · 0.5~0.58 MB 로 모두 예산 안(경고 수 그대로 30)
  for (const f of ['town_plaza_popcorn_cart.glb', 'town_plaza_donut_carousel.glb', 'town_park_pudding_pond.glb', 'town_homes_honey_house.glb']) assert.deepEqual(rows[f].info.budgetWarnings, [], `${f}: 예산 안`);
  // 08:56 배치 2종: 5,722 · 5,804 삼각형 · 0.51 · 0.48 MB 로 모두 예산 안(경고 수 그대로 30)
  for (const f of ['town_homes_gingerbread_windmill.glb', 'town_homes_cupcake_balloon.glb']) assert.deepEqual(rows[f].info.budgetWarnings, [], `${f}: 예산 안`);
  // 12-14 정기 체크 5종: 오두막 9,974 · 레몬 타르트 배 10,788 · 자갈 돌길 조각 9,179 · 들풀 꽃 패치 9,974 는 소품 예산 8,000 초과 경고(막지 않음, 감축본이 오면 사라진다) → 30 + 4 = 34.
  // 둥근 꽃밭 5,972 · 0.69 MB 는 예산 안. 지면 장식은 화면에서 LOD 1 단계(2,974~4,208)부터 그린다(town_lod.js minLevel)
  for (const [f, t] of [['town_homes_shortcake_cottage.glb', '9,974'], ['town_park_lemon_boat.glb', '10,788'], ['town_ground_cobblestone.glb', '9,179'], ['town_ground_meadow.glb', '9,974']]) assert.deepEqual(rows[f].info.budgetWarnings.map((w) => w.split(':')[0]), [`삼각형 ${t}`], f);
  assert.deepEqual(rows['town_ground_flower_bed.glb'].info.budgetWarnings, [], '둥근 꽃밭: 예산 안');
  // 12-14 정기 체크 지면 2차 8종: 5,244~5,894 삼각형 · 0.46~0.73 MB 로 모두 예산 안(경고 수 그대로 34)
  for (const f of ['town_ground_clover.glb', 'town_ground_grass_tuft.glb', 'town_ground_stepping_stone.glb', 'town_ground_dirt_path.glb',
    'town_park_stone_well.glb', 'town_homes_picket_fence.glb', 'town_park_picnic_set.glb', 'town_park_mushroom_stools.glb']) assert.deepEqual(rows[f].info.budgetWarnings, [], `${f}: 예산 안`);
  assert.match(ci.stdout, /PASS 반입 불가 0 · 예산 경고 45/, "34 + 12-15 이웃 동네 7 + 3차 셋째 띠 4");
});

test('Tripo 발바닥 디딤돌 · 마을 가로수 · 빵 가로등(12-14 03:11): 슬롯 · 원본 면 500만대 반입 불가 · 리토폴로지 대기 기록 (디딤돌은 03:52 리토폴로지본 반입)', () => {
  const RAW = { town_park_paw_stones: 4984440, town_street_tree: 4993102, town_plaza_bread_lamp: 4875088 };
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  for (const [slot, faces] of Object.entries(RAW)) {
    assert.equal(SLOT_FILES[slot], `${slot}.glb`, `${slot} 슬롯`);
    const r = inspectGLB(glb(SLOT_FILES[slot], { accessors: [{ bufferView: 0, componentType: 5126, count: faces * 3, type: 'VEC3' }], materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } }] }), { slot });
    const e = r.errors.find((x) => x.includes('리토폴로지'));
    assert.ok(e && e.includes(`쿼드 ${Math.floor(townTris(slot) / 2).toLocaleString()}`), `${slot}: 면 ${faces.toLocaleString()} → 반입 불가 + 쿼드 안내 (${e})`);
    const id = slot.slice(5), note = town._intake[id];
    assert.ok(note && note.includes(faces.toLocaleString()), `${id}: 원본 면수 기록`);
    if (id === 'park_paw_stones') continue; // 03:52 리토폴로지본 반입 (아래 테스트)
    assert.ok(note.includes('시각 검수 합격') && note.includes('리토폴로지') && note.includes('다운로드 없음'), `${id}: 반입 상태 기록`);
    assert.ok(!town.ready.includes(id), `${id}: ready 에 없음 → 코드 도형 폴백`);
  }
  assert.ok(town._pending.tripo_retopo.includes('가로수') && town._pending.tripo_retopo.includes('승인 대기') && !/디딤돌[^.]*승인 대기/.test(town._pending.tripo_retopo), '가로수 · 빵 가로등만 리토폴로지 승인 대기');
  assert.ok(town._intake.park_paw_stones.includes('2,538,156'), '디딤돌 원본 버텍스 수');
  assert.ok(town._intake.plaza_bread_lamp.includes('front_streetlamp'), '빵 가로등 ≠ 문 앞 마당 가로등 합격본');
  assert.deepEqual([townTris('town_park_paw_stones'), townTris('town_street_tree'), townTris('town_plaza_bread_lamp')], [8000, 2000, 2000]);
});

test('Tripo 12-14 03:52 반입 3종(Drive 리토폴로지본): 받은 크기 그대로 · 반입 가능 · 무광 · 텍스처 1024 · ready · 자리 · 검수 기록', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // 지시서의 면(Tripo 쿼드 표기) · 바이트와 저장소 파일이 같다 = Drive 에서 받은 파일을 이름만 바꿔 넣었다
  const GOT = { town_park_paw_stones: [2106664, 18946, 9895], town_bakery_cheese_bench: [374240, 10500, 5900], town_park_cat_ear_arch: [529976, 10499, 6121] };
  for (const [slot, [bytes, tris, faces]] of Object.entries(GOT)) {
    const id = slot.slice(5), r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.ok(r.info.textures.length && r.info.textures.every((t) => t.size && Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 이하`);
    // 무광: 벤치 · 아치는 metallic 0 (재질 경고 없음), 디딤돌은 metallicRoughness 텍스처 × 1 → 금속 채널 평균 0.05 · 거칠기 0.85 를 미리보기 · 텍스처로 확인해 기록
    const mat = r.warnings.filter((w) => w.startsWith('재질'));
    assert.deepEqual(mat.map((w) => w.includes('metallicRoughness 텍스처')), id === 'park_paw_stones' ? [true] : [], `${slot}: ${mat.join(' / ')}`);
    assert.ok(r.info.tris <= 300000 && r.info.bytes <= 10 * 1024 * 1024, '반입 한도 안');
    assert.ok(town.ready.includes(id), `${id}: ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    assert.ok(note.includes('03:52 반입') && note.includes(faces.toLocaleString() + '면') && note.includes(bytes.toLocaleString() + ' B') && note.includes('시각 검수'), `${id}: 반입 기록(면 · 바이트 · 시각 검수)`);
  }
  assert.ok(town._intake.park_cat_ear_arch.includes('front_arch') && town._intake.park_cat_ear_arch.includes('39%'), '아치를 꽃 아치(걸어 지나가는 자리)에 못 넣는 이유');
  assert.ok(town._upload.includes('03:52') && town._upload.includes('링크 뷰어'), 'Drive 업로드 · 링크 뷰어 확인 기록');
});
test('Tripo 12-14 04:20 반입 3종(시계탑 · 발바닥 분수 · 우유병 가로등): 받은 크기 그대로 · 반입 가능 · 무광 기록 · 텍스처 1024 · ready · 검수 기록', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // 지시서의 면 수 = 삼각형 수(이번 3종은 삼각형 표기) · Drive 의 바이트와 저장소 파일이 같다
  const GOT = { town_station_clock: [1045616, 8583], town_plaza_fountain: [858240, 9157], town_shops_milk_lamp: [845920, 8732] };
  for (const [slot, [bytes, tris]] of Object.entries(GOT)) {
    const id = slot.slice(5), r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => t.size && Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, 0, `${slot}: 한 덩어리(떨어진 조각 0)`);
    // metallicRoughness 텍스처 × 1 → 경고 1. 텍스처 금속 채널을 재서(평균 0.06 안팎 · 0.5 넘는 곳 0%) 무광으로 기록
    assert.equal(r.warnings.filter((w) => w.startsWith('재질') && w.includes('metallicRoughness 텍스처')).length, 1, slot);
    assert.ok(!r.warnings.some((w) => w.includes('리깅')), `${slot}: 마을 소품은 리깅 경고 없음`);
    assert.ok(town.ready.includes(id), `${id}: ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of ['04:20 반입', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '금속 채널', '글자 없음', '한 덩어리']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
  }
  // --slot 없이 파일 이름만으로도 마을 소품으로 본다(리깅 경고 없음 · 탈락 문지기 같음)
  const bare = inspectGLB(path.join(ROOT, 'www/assets/models/town_station_clock.glb'));
  assert.ok(!bare.warnings.some((w) => w.includes('리깅')) && bare.info.budget.slot === 'town_station_clock', '--slot 없이도 슬롯을 안다');
  assert.ok(town._intake.plaza_fountain.includes('예산 경고 0') && town._intake.plaza_fountain.includes('village_plaza_fountain'), '분수 슬롯 예산 안 · 예전 분수 생성분은 안 씀');
  assert.ok(town._intake.shops_milk_lamp.includes('8,732 × 5'), '빵 가로등 모양 교체(5개 복제)에 쓰지 않는 이유');
  assert.ok(town._upload.includes('04:20') && town._pending.tripo_retopo.includes('04:20'), 'Drive 업로드 · 리토폴로지 대기 기록');
});
test('Tripo 12-14 04:48 반입 4종(고양이 귀 대문 · 꽃 아치 · 고양이 귀 등대 · 잼 병 가로등): 받은 크기 그대로 · 반입 가능 · 무광 · 조각 붙음 기록 · ready · 텍스처 작업 중 3종은 미반입 기록', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // 바이트 · 삼각형 · 텍스처 수 · 떨어진 작은 조각(꽃잎 · 난간 · 딸기 점 — 몸통 표면과 최대 0.0124, 마을 크기 0.03 = 화면 1px 미만)
  const GOT = { town_homes_cat_gate: [2053948, 18003, 3, 0], town_homes_flower_arch: [986172, 10471, 1, 98], town_park_lighthouse: [518036, 9925, 1, 13], town_shops_jam_lamp: [505260, 9938, 1, 2] };
  for (const [slot, [bytes, tris, tex, small]] of Object.entries(GOT)) {
    const id = slot.slice(5), r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.ok(r.info.textures.length === tex && r.info.textures.every((t) => t.size && Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × ${tex}`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    // 대문만 metallicRoughness 텍스처(금속 채널 최대 0.44 → 무광 기록), 나머지는 metallic 0 · roughness 0.9 → 재질 경고 없음
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, id === 'homes_cat_gate' ? 1 : 0, slot);
    assert.ok(!r.warnings.some((w) => w.includes('리깅')), `${slot}: 리깅 경고 없음`);
    assert.ok(town.ready.includes(id), `${id}: ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of ['04:48 반입', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '글자']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
  }
  assert.ok(town._intake.homes_cat_gate.includes('금속 채널') && town._intake.homes_cat_gate.includes('작은 점눈'), '대문: 무광 · 고양이 얼굴 작은 점눈 기록');
  for (const id of ['homes_cat_gate', 'homes_flower_arch']) assert.ok(town._intake[id].includes('걸어 지나가지 않'), `${id}: 안쪽이 좁아 걸어 지나가지 않는 장식`);
  assert.ok(town._intake.homes_flower_arch.includes('front_arch'), '꽃 아치를 길 위 꽃 아치 슬롯에 넣지 않은 이유');
  // 버스정류장 · 크로와상 그네 · 우유병 우체통: 04:48 엔 Tripo 텍스처 작업 중 · Drive 에 없어 미반입 기록만 → 05:15 반입(아래) — 기록은 남긴다
  assert.match(town._pending.tripo_texture, /04:48: 텍스처 작업 중 · Drive 에 없음/);
  assert.ok(town._upload.includes('04:48') && town._pending.tripo_retopo.includes('04:48'), 'Drive 업로드 · 반입 기록');
});

// n × n 칸 판(삼각형 2n²) — 한 덩어리
const grid = (n) => { const t = []; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) t.push([[i, 0, k], [i + 1, 0, k], [i, 0, k + 1]], [[i + 1, 0, k], [i + 1, 0, k + 1], [i, 0, k + 1]]); return t; };

test('Tripo 12-14 05:15 반입 3종(고양이 귀 버스정류장 · 크로와상 그네 · 우유병 우체통): 받은 크기 그대로 · 반입 가능 · 무광 · 조각 붙음 기록 · ready · 예약 슬롯에서 옮김', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // 바이트 · 삼각형 · 텍스처 수 · 떨어진 작은 조각(그네 밧줄 고리 · 고양이 귀 — 몸통과 최대 0.0029, 우체통 깃발 손잡이 끝 0.0229 = 마을 크기 0.03)
  const GOT = { town_station_bus_stop: [501692, 10266, 0], town_park_croissant_swing: [686452, 10286, 19], town_shops_milk_mailbox: [418516, 10274, 1] };
  for (const [slot, [bytes, tris, small]] of Object.entries(GOT)) {
    const id = slot.slice(5), r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.ok(r.info.textures.length === 1 && Math.max(...r.info.textures[0].size) <= 1024, `${slot}: 텍스처 1024 × 1`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, 0, `${slot}: metallic 0 · roughness 0.9 → 재질 경고 없음`);
    assert.ok(!r.warnings.some((w) => w.includes('리깅') || w.includes('예약 슬롯')), `${slot}: 리깅 · 예약 슬롯 경고 없음(TOWN_PROPS 로 옮김)`);
    assert.deepEqual(r.info.budgetWarnings.map((w) => w.split(':')[0]), [`삼각형 ${tris.toLocaleString()}`], `${slot}: 쿼드 5,400~5,700 판이라 예산 경고만`);
    assert.ok(TOWN_PROPS[id] && !TOWN_PROP_RESERVED[id], `${id}: 예약 슬롯 → 마을 소품`);
    assert.ok(town.ready.includes(id), `${id}: ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of ['05:15 반입', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '글자 없음', '실물 비율']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
  }
  assert.ok(town._intake.park_croissant_swing.includes('작은 점눈'), '그네 위 고양이 셋: 작은 점눈 기록');
  assert.match(town._pending.tripo_texture, /05:15.*Drive 업로드 확인.*반입.*예약 슬롯/);
  assert.ok(town._upload.includes('05:15 3종') && town._pending.tripo_retopo.startsWith('12-14 05:15: 버스정류장 · 크로와상 그네 · 우유병 우체통 반입'), 'Drive 업로드 · 반입 기록');
});


test('Tripo 12-14 정기 체크 반입 5종(빵 모양 벤치 · 우유병 분수 · 딸기잼 병 화분 · 고양이 귀 우체국 간판 글자 없는 재생성본 · 고양이 귀 마을 게시판): 받은 크기 그대로 · 반입 가능 · 금속 아님 · 조각 붙음 기록 · ready · 글자 있는 간판 반입 금지', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  for (const id of ['front_bread_bench', 'park_milk_fountain', 'shops_jam_planter', 'homes_post_sign', 'plaza_notice_board']) assert.ok(!TOWN_PROP_RESERVED[id], `${id}: 예약 슬롯에서 옮김`);
  // 바이트 · 삼각형 · 텍스처 수 · 떨어진 작은 조각(화분 새싹 위 흰 꽃 둘 — 줄기와 0.0002) · 예산 경고(소품 8,000)
  const GOT = {
    town_front_bread_bench: [412196, 10420, 1, 0, true], town_park_milk_fountain: [423520, 10491, 1, 0, true], town_shops_jam_planter: [1730392, 7425, 3, 2, false],
    town_homes_post_sign: [1681776, 7082, 3, 0, false], town_plaza_notice_board: [1924416, 8217, 3, 0, true],
  };
  for (const [slot, [bytes, tris, tex, small, over]] of Object.entries(GOT)) {
    const id = slot.slice(5), r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.ok(r.info.textures.length === tex && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × ${tex}`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    // 텍스처 1장 판은 metallic 0 · roughness 0.9 → 재질 경고 없음, 3장 판은 metallicRoughness × metallic 1 → 경고(픽셀로 재서 금속 아님을 기록)
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, tex === 3 ? 1 : 0, `${slot}: 재질 경고`);
    assert.ok(!r.warnings.some((w) => w.includes('리깅') || w.includes('예약 슬롯') || w.includes('글자 없는 간판만')), `${slot}: 리깅 · 예약 슬롯 경고 없음(TOWN_PROPS 로 옮김)`);
    assert.deepEqual(r.info.budgetWarnings.map((w) => w.split(':')[0]), over ? [`삼각형 ${tris.toLocaleString()}`] : [], `${slot}: 예산 경고`);
    assert.ok(TOWN_PROPS[id] && town.ready.includes(id), `${id}: 마을 소품 · ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of ['12-14 정기 체크 반입', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '실물 비율']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    if (tex === 3) assert.match(note, /금속 평균 0\.0\d+ · 최대 0\.\d+/, `${id}: 금속 채널 픽셀 측정 기록`);
  }
  // 전달받은 쿼드 판(벤치 5,660 · 분수 5,734) 그대로: 삼각형이 쿼드 × 2 안
  assert.ok(10420 <= 5660 * 2 && 10491 <= 5734 * 2);
  // 글자 있는 간판 반입 금지: 우체국 간판 rev 1 'ONE PI9E' 탈락, 글자 없는 rev 2 검수 통과 기록(passed)이 있어야 반입. 기록을 지우면 다시 막힌다
  assert.equal(town.recheck.homes_post_sign.rev, 2); assert.match(town.recheck.homes_post_sign.was[0], /5,612면.*ONE PI9E.*탈락.*글자 있는 간판은 반입 금지/);
  assert.match(town.recheck.homes_post_sign.passed, /^rev 2: .*7,082면.*글자 · 숫자 · 로고 없음.*통과 \(2026-12-14/);
  const blank = { ...town, recheck: { ...town.recheck, homes_post_sign: { ...town.recheck.homes_post_sign, passed: '' } } };
  const sign = inspectGLB(path.join(ROOT, 'www/assets/models/town_homes_post_sign.glb'), { slot: 'town_homes_post_sign', manifest: blank });
  assert.ok(sign.errors.some((e) => e.includes('재생성본 검수 전 town_homes_post_sign')), '검수 통과 기록이 없으면 같은 파일도 반입 불가: ' + sign.errors.join(' / '));
  assert.ok(town._upload.startsWith("Google Drive 'cheese-cat tripo' 폴더: ") && town._upload.includes('12-14 정기 체크 5종'), 'Drive 업로드 기록');
  assert.match(town._pending.tripo_texture, /12-14 정기 체크: 우유병 분수 · 빵 모양 벤치.*Drive 업로드 확인\(20:49 UTC\).*반입.*예약 슬롯.*비움/);
  assert.match(town._pending.tripo_quad4000, /^12-14 정기 체크 반입: 빵 모양 벤치 10,420\(쿼드 5,660 판.*우유병 분수 10,491\(쿼드 5,734 판.*LOD.*ONE PI9E.*rev 2/);
});

test('예약 슬롯 비움: 12-14 07:27 대기열 6종은 Drive 업로드(22:36 UTC) 뒤 · 2차 대기열 6종은 22:58 UTC 업로드 뒤 반입 — 예약에 남은 이름 없음, 받지 않은 슬롯 파일 없음', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  assert.deepEqual(Object.keys(TOWN_PROP_RESERVED), [], '대기열이 비었다');
  assert.match(town._pending.tripo_texture, /\(이전: 12-14 정기 체크 5종 반입 완료\(딸기 쇼트케이크 오두막 9,974 · 레몬 타르트 배 재생성본 10,788면 \+ 지면 장식 자갈 돌길 조각 9,179 · 들풀 꽃 패치 9,974 · 둥근 꽃밭 5,972면, Drive 00:44 · 00:54 UTC\)\..*TOWN_GROUND_GLB.*다음: Drive 01:24 · 01:39 UTC.*8종.*생성 중\(파일 없음 — 자리 없음\)/);
  assert.match(town._pending.tripo_texture, /12-14 08:56 배치 반입 완료\(진저브레드 풍차 5,722 · 컵케이크 열기구 5,804면, Drive 00:18 UTC\)\. 프레첼 아치 문\(pretzel_arch_gate\.glb.*shops_pretzel_gate.*중복 · 보류/);
  assert.match(town._pending.tripo_texture, /12-14 09:00 확정 4종 반입 완료\(팝콘 수레 5,628 · 도넛 회전목마 5,742 · 푸딩 연못 스푼 다리 5,834 · 꿀단지 오두막 5,604면, Drive 00:00 UTC\)\. 남은 것: 08:56 배치 3종/);
  assert.match(town._pending.tripo_texture, /12-14 08:43 대기열 3종 반입 완료\(와플 대관람차 5,870 · 도토리 도서관 5,578 · 머랭 구름 전망대 5,688면, Drive 23:43 UTC\)\. 남은 것: 푸딩 연못 스푼다리 — 얼굴이 생겨 불합격 · 재생성 중/);
  assert.match(town._pending.tripo_texture, /12-14 08:29 대기열 4종 반입 완료\(쿠키 시계탑 5,586 · 우유병 급수탑 5,834 · 치즈 웨지 미끄럼틀 5,902 · 딸기잼 병 온실 5,643면, Drive 23:29 UTC\)/);
  assert.match(town._pending.tripo_texture, /푸딩 연못 스푼다리는 얼굴이 생겨 불합격 · 재생성 중이라 제외/);
  assert.match(town._pending.tripo_texture, /12-14 08:16 대기열 4종 반입 완료\(마카롱 가로등 5,788 · 크루아상 버스정류장 5,778 · 바게트 이정표 5,870 · 롤케이크 터널 5,720면, Drive 23:16 UTC\)/);
  assert.match(town._pending.tripo_texture, /12-14 Tripo 12종 반입 완료 — 대기열 비어 있음.*버터 정자 5,799 · 꿀단지 벌통 재생성본 5,746 · 컵케이크 토피어리 재재생성본 5,542 · 롤케이크 그네 5,668 · 치즈 바퀴 풍차 5,684 · 팬케이크 무대 5,708면.*22:36 UTC.*딸기 케이크 분수 5,788 · 프레첼 아치 문 5,752 · 블루베리 머핀 우체통 5,648 · 찻주전자 정자 5,710 · 와플 울타리 벤치 5,618 · 시나몬 롤 전망대 5,764면.*22:58 UTC/);
  // 예약 이름 중 자리 때문에 바꾼 둘: 공원 버터 정자 → 이웃 마을(공원은 연못 밖 2 m 빈자리 없음). 예전 이름 파일 · 슬롯은 만들지 않는다
  for (const id of ['park_butter_gazebo']) {
    assert.ok(!TOWN_PROPS[id] && !TOWN_PROP_RESERVED[id] && !town.ready.includes(id), `${id}: 옮긴 예약 이름은 남기지 않는다`);
    assert.ok(!fs.existsSync(path.join(ROOT, 'www/assets/models', `town_${id}.glb`)), `${id}: 예전 이름 파일 없음`);
  }
  // 모든 마을 GLB 파일은 TOWN_PROPS · 바닥 교체 · 모양 교체 · 지면 장식 슬롯이고 ready 에 있다(예약만 된 파일 0)
  const dir = path.join(ROOT, 'www/assets/models');
  for (const f of fs.readdirSync(dir).filter((x) => /^town_.*\.glb$/.test(x))) {
    const id = f.slice(5, -4);
    assert.ok((TOWN_PROPS[id] || TOWN_BASE[id] || TOWN_SHAPES[id] || TOWN_GROUND_GLB[id] || TOWN_HAMLET_GLB[id]) && town.ready.includes(id), `${f}: 그리는 슬롯 · ready`);
  }
});

test('Tripo 12-14 07:27 대기열 6종 · 2차 대기열 6종 반입(Drive 22:36 · 22:58 UTC): 받은 크기 그대로 · 반입 가능 · 금속 아님(픽셀 기록) · 버터 정자만 예산 경고 · 마을 소품 · 앞 판 탈락 둘은 검수 기록으로만 열림 · 찻주전자 정자는 matte', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, 텍스처 수, 떨어진 작은 조각, Drive 원래 파일명, 업로드 UTC] — Drive 'cheese-cat tripo' 업로드본 그대로(cmp 일치)
  const GOT = {
    homes_butter_gazebo: [438352, 10842, 1, 0, 'town_butter_gazebo.glb', '22:36'], farm_honey_beehive: [540660, 5746, 3, 0, 'town_honey_pot_beehive.glb', '22:36'],
    homes_cupcake_topiary: [729784, 5542, 3, 1, 'town_cupcake_topiary.glb', '22:36'], park_roll_cake_swing: [605640, 5668, 3, 2, 'town_roll_cake_swing.glb', '22:36'],
    farm_cheese_windmill: [516568, 5684, 3, 1, 'town_cheese_wheel_windmill.glb', '22:36'], plaza_pancake_stage: [571512, 5708, 3, 0, 'town_pancake_stack_stage.glb', '22:36'],
    park_strawberry_fountain: [530040, 5788, 3, 0, 'town_strawberry_cake_fountain.glb', '22:58'], shops_pretzel_gate: [761908, 5752, 3, 1, 'town_pretzel_arch_gate.glb', '22:58'],
    homes_muffin_mailbox: [591224, 5648, 3, 0, 'town_blueberry_muffin_mailbox.glb', '22:58'], homes_teapot_gazebo: [500244, 5710, 3, 0, 'town_teapot_gazebo.glb', '22:58'],
    plaza_waffle_bench: [452944, 5618, 3, 0, 'town_waffle_fence_bench.glb', '22:58'], park_cinnamon_lookout: [646632, 5764, 3, 0, 'town_cinnamon_roll_lookout.glb', '22:58'],
  };
  // 전달받은 면 수 · KB (2차 대기열: 사용자 전달, 07:27 대기열: 대기열 확정 기록)
  const FACES = { homes_butter_gazebo: 5799, farm_honey_beehive: 5746, homes_cupcake_topiary: 5542, park_roll_cake_swing: 5668, farm_cheese_windmill: 5684, plaza_pancake_stage: 5708,
    park_strawberry_fountain: 5788, shops_pretzel_gate: 5752, homes_muffin_mailbox: 5648, homes_teapot_gazebo: 5710, plaza_waffle_bench: 5618, park_cinnamon_lookout: 5764 };
  const KB = { park_strawberry_fountain: 518, shops_pretzel_gate: 745, homes_muffin_mailbox: 578, homes_teapot_gazebo: 489, plaza_waffle_bench: 443, park_cinnamon_lookout: 632 };
  for (const [id, [bytes, tris, tex, small, drive, utc]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.ok(tris >= FACES[id] && tris <= FACES[id] * 2, `${slot}: 삼각형 ${tris} 이 전달 면 ${FACES[id]} ~ × 2 (전달받은 판 그대로)`);
    if (KB[id]) assert.equal(Math.ceil(bytes / 1024), KB[id], `${slot}: 전달 ${KB[id]}KB (KiB 올림)`);
    assert.ok(r.info.textures.length === tex && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × ${tex}`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, tex === 3 ? 1 : 0, `${slot}: 재질 경고(3장 판만 — 픽셀로 금속 아님 기록)`);
    assert.ok(!r.warnings.some((w) => w.includes('리깅') || w.includes('예약 슬롯')), `${slot}: 예약 슬롯 경고 없음(TOWN_PROPS 로 옮김)`);
    assert.deepEqual(r.info.budgetWarnings.map((w) => w.split(':')[0]), tris > TOWN_TRIS ? [`삼각형 ${tris.toLocaleString()}`] : [], `${slot}: 예산 경고`);
    assert.ok(TOWN_PROPS[id] && town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 마을 소품 · ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of [drive, `${utc} UTC 업로드`, '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '실물 비율', '화면 가림 0%']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    if (tex === 3) assert.match(note, /금속 채널 평균 0\.0\d+ · 최대 0\.\d+\(0\.5 넘는 픽셀 [\d.]+%?\)/, `${id}: 금속 채널 픽셀 측정 기록`);
  }
  assert.ok(town._upload.includes("12-14 정기 체크 5종(딸기 쇼트케이크 오두막 strawberry_shortcake_cottage.glb") && town._upload.includes("12-14 08:56 배치 3종(") && town._upload.includes('12-14 09:00 확정 4종') && town._upload.includes('12-14 08:43 대기열 3종') && town._upload.includes('12-14 08:29 대기열 4종') && town._upload.includes('12-14 08:16 대기열 4종') && town._upload.includes('12-14 2차 대기열 6종') && town._upload.includes('12-14 07:27 대기열 6종') && town._upload.includes('22:58 UTC') && town._upload.includes('22:36 UTC'), 'Drive 업로드 기록');
  // 앞 판 탈락 → 재생성본: 반입 때 눈 검수로 예전 탈락 이유를 확인하고 passed 를 적었다. 기록을 지우면 같은 파일도 다시 막힌다
  for (const [id, rev, why] of [['farm_honey_beehive', 2, /떨어진 조각 0 — 예전 탈락 이유 해소/], ['homes_cupcake_topiary', 3, /네온 단색 아님.*뾰족한 조각 없음.*예전 탈락 이유 해소/]]) {
    const re = town.recheck[id];
    assert.equal(re.rev, rev); assert.match(re.passed, new RegExp(`^rev ${rev}: `)); assert.match(re.passed, why); assert.match(re.passed, /글자 · 숫자 · 로고 없음.*통과 \(2026-12-14, Claude 눈 검수\)/);
    const blank = { ...town, recheck: { ...town.recheck, [id]: { ...re, passed: '' } } };
    const got = inspectGLB(path.join(ROOT, 'www/assets/models', `town_${id}.glb`), { slot: `town_${id}`, manifest: blank });
    assert.ok(got.errors.some((e) => e.includes(`재생성본 검수 전 town_${id}`)), `${id}: 검수 기록이 없으면 반입 불가 — ${got.errors.join(' / ')}`);
  }
  assert.match(town.recheck.farm_honey_beehive.was[0], /떨어져.*탈락/); assert.match(town.recheck.homes_cupcake_topiary.was[0], /네온 단색 · 뾰족한 조각으로 탈락/);
  // 광택: 찻주전자 정자만 거칠기 평균 0.09 → 읽을 때만 무광(matte). 다른 GLB 는 받은 재질 그대로
  assert.deepEqual(Object.keys(town.matte), ['homes_teapot_gazebo', 'park_pudding_pond', 'ground_stepping_stone', 'ground_bird_bath', 'hamlet_waffle_bookshop', 'hamlet_muffin_station', 'hamlet_strawberry_windmill', 'hamlet_cupcake_lighthouse', 'hamlet_pancake_terrace', 'hamlet_cinnamon_carousel', 'hamlet_gingerbread_stop', 'hamlet_honey_well', 'hamlet_donut_fountain', 'hamlet_clover_plant', 'hamlet_flower_arbor', 'hamlet_honeycomb_cottage', 'hamlet_topiary_pots', 'hamlet_wood_signpost', 'hamlet_white_fence', 'hamlet_garden_gazebo', 'hamlet_water_pump', 'hamlet_birdhouse', 'hamlet_street_lamp', 'hamlet_picnic_umbrella', 'hamlet_veg_garden', 'hamlet_beehive', 'hamlet_pretzel_stand', 'hamlet_chicken_coop', 'hamlet_flower_wheelbarrow', 'hamlet_hay_bale', 'hamlet_plaza_fountain', 'hamlet_bread_stall', 'hamlet_bakery_sign', 'hamlet_cat_white', 'hamlet_cat_calico', 'hamlet_cat_black'], '무광(+ 12-15 2차 Drive HD 경량화 22종 + 12-15 이웃 동네 금속 텍스처 10종): 찻주전자 정자 + 09:00 푸딩 연못(금속 스푼) + 지면 2차 징검돌 판(거칠기 0.14) + 정원 풍경 3차 새 물그릇 돌대(거칠기 0.54)');
  assert.match(town._intake.homes_teapot_gazebo, /거칠기 평균 0\.09.*matte.*바이트 그대로/);
});

test('Tripo 12-14 정기 체크 5종 반입(Drive 00:44 · 00:54 UTC): 딸기 쇼트케이크 오두막 · 레몬 타르트 배 = 마을 소품, 자갈 돌길 조각 · 들풀 꽃 패치 · 둥근 꽃밭 = 지면 장식 GLB — 받은 크기 그대로 · 반입 가능 · 조각 기록 · 색 보정은 읽을 때만', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 KB, 떨어진 작은 조각, 텍스처 수, 업로드 시각] — Drive 'cheese-cat tripo' 업로드본 그대로(cmp 일치)
  const GOT = {
    homes_shortcake_cottage: [605344, 9974, 'strawberry_shortcake_cottage.glb', 591, 44, 1, '00:44 UTC'],
    park_lemon_boat: [711520, 10788, 'lemon_tart_boat.glb', 695, 14, 1, '00:44 UTC'],
    ground_cobblestone: [829152, 9179, 'cobblestone_path_segment.glb', 810, 177, 1, '00:44 UTC'],
    ground_meadow: [856912, 9974, 'meadow_grass_flower_patch.glb', 837, 255, 1, '00:44 UTC'],
    ground_flower_bed: [722860, 5972, 'flower_bed_round.glb', 706, 4, 3, '00:54 UTC'],
  };
  for (const [id, [bytes, tris, drive, kb, small, tex, at]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.equal(Math.round(bytes / 1024), kb, `${slot}: 전달 ${kb}KB`);
    assert.ok(r.info.textures.length === tex && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × ${tex}`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    if (tris > 8000) assert.match(r.info.budgetWarnings.join(' '), new RegExp(`삼각형 ${tris.toLocaleString()}`), `${slot}: 삼각형 예산 경고(막지 않음)`);
    else assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안`);
    assert.ok(town.ready.includes(id) && !TOWN_PROP_RESERVED[id] && !(id in town.matte), `${id}: ready · matte 안 씀`);
    assert.ok(id.startsWith('ground_') ? TOWN_GROUND_GLB[id] && !TOWN_PROPS[id] : TOWN_PROPS[id] && !TOWN_GROUND_GLB[id], `${id}: ${id.startsWith('ground_') ? '지면 장식' : '마을 소품'}`);
    const note = town._intake[id];
    for (const k of [drive, `${at} 업로드`, '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', '시각 검수']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(!/-/.test(drive) && drive !== SLOT_FILES[slot], `${slot}: 받은 이름 → 슬롯 이름으로만 바꿈`);
  }
  // 지면 장식 3종은 읽을 때만 색 보정(grade) — 파일 바이트는 위 크기 그대로
  for (const id of ['ground_cobblestone', 'ground_meadow', 'ground_flower_bed']) assert.ok(town.grade[id] && town.grade[id]._note, `${id}: grade + 까닭`);
  assert.match(town._intake.ground_flower_bed, /금속 채널 평균 0\.026 · 최대 0\.11\(0\.5 넘는 픽셀 0\.00%\)/, '둥근 꽃밭: 금속 아님(픽셀 기록)');
  assert.match(town._intake.ground_meadow, /tilt \[−π\/2, 0, 0\].*sink 0\.4/, '들풀 판: 세워진 판을 눕혀 땅에 묻음');
  assert.match(town._intake.park_lemon_boat, /재생성본/);
  assert.ok(town._upload.includes("12-14 정기 체크 5종(딸기 쇼트케이크 오두막 strawberry_shortcake_cottage.glb") && town._upload.includes('flower_bed_round.glb 00:54 UTC'), 'Drive 업로드 기록');
});

test('Tripo 12-14 정기 체크 지면 2차 8종 반입(Drive 01:24 · 01:39 UTC): 징검돌 판 · 흙길 조각 · 풀 덤불 풀밭 · 클로버 풀밭 = 지면 장식 GLB, 꽃 두른 돌우물 · 흰 울타리 · 피크닉 돗자리 · 버섯 의자 = 마을 소품 — 받은 크기 그대로 · 반입 가능 · 예산 안 · 금속 아님(픽셀 기록) · 징검돌만 matte', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 KB, 떨어진 작은 조각, 업로드 시각] — Drive 'cheese-cat tripo' 업로드본 그대로(cmp 일치), 텍스처 1024 × 3(색 · 노멀 · 금속거칠기)
  const GOT = {
    ground_stepping_stone: [575976, 5838, 'stepping_stone_path.glb', 562, 0, '01:24 UTC'],
    ground_dirt_path: [482976, 5582, 'dirt_path_segment.glb', 472, 0, '01:24 UTC'],
    ground_grass_tuft: [635960, 5247, 'grass_tuft_patch.glb', 621, 17, '01:24 UTC'],
    ground_clover: [740756, 5838, 'clover_patch.glb', 723, 30, '01:24 UTC'],
    park_mushroom_stools: [636456, 5244, 'mushroom_stool_cluster.glb', 622, 0, '01:39 UTC'],
    park_picnic_set: [553796, 5876, 'picnic_blanket_basket_set.glb', 541, 1, '01:39 UTC'],
    homes_picket_fence: [688676, 5678, 'white_picket_fence_flower_segment.glb', 673, 6, '01:39 UTC'],
    park_stone_well: [768748, 5894, 'stone_well_flower_ring.glb', 751, 15, '01:39 UTC'],
  };
  for (const [id, [bytes, tris, drive, kb, small, at]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    // 같은 슬롯 새 판으로 덮어쓴 것(6차 클로버 · 해바라기)은 이 받은 판의 기록만 _intake "(이전 판: …)" 에 남는다 — 지금 파일 검사는 6차 표
    const replaced = /^6차 덮어씀/.test(town._intake[id]);
    if (replaced) assert.ok(town._intake[id].includes('(이전 판: '), `${id}: 이전 판 기록`);
    else {
      assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
      assert.equal(Math.round(bytes / 1024), kb, `${slot}: 전달 ${kb}KB`);
      assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
      assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
      assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안(5,244~5,894 삼각형)`);
    }
    assert.ok(town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: ready`);
    assert.equal(id in town.matte, id === 'ground_stepping_stone', `${id}: matte 는 징검돌 판만`);
    assert.ok(id.startsWith('ground_') ? TOWN_GROUND_GLB[id] && !TOWN_PROPS[id] : TOWN_PROPS[id] && !TOWN_GROUND_GLB[id], `${id}: ${id.startsWith('ground_') ? '지면 장식' : '마을 소품'}`);
    const note = town._intake[id];
    for (const k of [drive, `${at} 업로드`, '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', '시각 검수', '금속 채널 0.5 넘는 픽셀 0.0']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(!/-/.test(drive) && drive !== SLOT_FILES[slot], `${slot}: 받은 이름 → 슬롯 이름으로만 바꿈`);
  }
  // 돌우물은 처음 계획한 농장 대신 공원으로(빈자리 없음) — 예전 이름 파일 · 슬롯은 만들지 않는다
  assert.ok(!TOWN_PROPS.farm_stone_well && !town.ready.includes('farm_stone_well') && !fs.existsSync(path.join(ROOT, 'www/assets/models/town_farm_stone_well.glb')), '농장 돌우물 이름 없음');
  assert.match(town._intake.park_stone_well, /농장은 1 m 빈자리가 없어.*park_stone_well/);
  // 징검돌 판은 거칠기 평균 0.14 → 읽을 때만 무광. 흙길 조각은 10.6° 쐐기를 -79.4° 눕혀 길 윗면을 수평으로
  assert.match(town.matte.ground_stepping_stone._note, /거칠기 평균 0\.14/); assert.equal(town.matte.ground_stepping_stone.metalness, 0);
  assert.match(town._intake.ground_dirt_path, /10\.6° 비탈.*tilt \[−1\.3858, 0, 0\].*precise/);
  assert.match(town._intake.ground_clover, /sink 0\.14/); assert.match(town._intake.ground_grass_tuft, /sink 0\.12/);
  // 지면 2차 4종은 마을 화면에서 짙은 초록 · 진한 주황 판(붙여 넣은 타일)으로 보여 읽을 때만 색 보정(grade) — 파일 바이트는 위 크기 그대로, 소품 4종은 보정 없음
  for (const id of ['ground_stepping_stone', 'ground_dirt_path', 'ground_clover', 'ground_grass_tuft']) assert.ok(town.grade[id] && /12-14 정기 체크 지면 2차.*화면 .*바이트 그대로/.test(town.grade[id]._note), `${id}: grade + 까닭(실제 화면 색)`);
  for (const id of ['park_stone_well', 'homes_picket_fence', 'park_picnic_set', 'park_mushroom_stools']) assert.ok(!town.grade[id] && !town.matte[id], `${id}: 받은 재질 · 색 그대로`);
  assert.ok(town._upload.includes("12-14 정기 체크 지면 2차 8종(징검돌 판 stepping_stone_path.glb") && town._upload.includes('stone_well_flower_ring.glb 01:39 UTC'), 'Drive 업로드 기록');
  // 그때 다음 배치(나무 울타리 · 장미 아치 · 풀 언덕 · 연못 연잎)는 Drive 에 있어도 다시 등록 전이라 받지 않았다 — 다시 등록된 뒤 정원 풍경 3차에서 슬롯 이름으로만 반입(받은 이름 파일은 없다)
  assert.match(town._pending.tripo_texture, /\(이전: 12-14 정기 체크 지면 2차 8종 반입 완료\(.*Drive 01:24 · 01:39 UTC\)\. 다음: rustic_wooden_fence_segment · rose_flower_arch · grassy_hill_mound · small_pond_lily_pads 4종은 Drive 02:02 UTC.*아직 받지 않음/);
  const models = fs.readdirSync(path.join(ROOT, 'www/assets/models'));
  for (const n of ['rustic_wooden_fence_segment', 'rose_flower_arch', 'grassy_hill_mound', 'small_pond_lily_pads']) assert.ok(!models.some((f) => f.includes(n)), `${n}: 받은 이름 그대로는 없음(슬롯 이름으로만)`);
});

test('Tripo 12-14 정기 체크 정원 풍경 3차 9종 반입(대기열 3건 — Drive 02:02 · 02:18 · 02:36 UTC): 장미 아치 · 꽃 손수레 = 마을 소품, 나무 울타리 · 연잎 작은 연못 · 풀 언덕 · 개울 나무다리 · 라벤더 꽃밭 · 새 물그릇 돌대 · 돌 석등 = 지면 장식 GLB — 받은 크기 그대로 · 반입 가능 · 예산 안 · 금속 아님(픽셀 기록) · 새 물그릇만 matte · 색 보정 5종', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 KB, 떨어진 작은 조각, 업로드 시각] — Drive 'cheese-cat tripo' 업로드본 그대로(cmp 일치), 텍스처 1024 × 3(색 · 노멀 · 금속거칠기)
  const GOT = {
    homes_rose_arch: [562384, 5676, 'rose_flower_arch.glb', 549, 1, '02:02 UTC'],
    ground_wooden_fence: [495172, 5918, 'rustic_wooden_fence_segment.glb', 484, 0, '02:02 UTC'],
    ground_lily_pond: [492584, 5746, 'small_pond_lily_pads.glb', 481, 0, '02:02 UTC'],
    ground_hill_mound: [476012, 5688, 'grassy_hill_mound.glb', 465, 0, '02:02 UTC'],
    ground_wooden_bridge: [585312, 5734, 'small_wooden_bridge.glb', 572, 0, '02:18 UTC'],
    ground_lavender: [765832, 5722, 'lavender_flower_patch.glb', 748, 0, '02:18 UTC'],
    ground_bird_bath: [686720, 5904, 'stone_bird_bath.glb', 671, 22, '02:18 UTC'],
    farm_flower_barrow: [650292, 5532, 'wooden_wheelbarrow_flower.glb', 635, 0, '02:36 UTC'],
    ground_stone_lantern: [636172, 5518, 'stone_lantern_toro.glb', 621, 0, '02:36 UTC'],
  };
  for (const [id, [bytes, tris, drive, kb, small, at]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.equal(Math.round(bytes / 1024), kb, `${slot}: 전달 ${kb}KB`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안(5,518~5,918 삼각형)`);
    assert.ok(town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: ready`);
    assert.equal(id in town.matte, id === 'ground_bird_bath', `${id}: matte 는 새 물그릇 돌대만`);
    assert.ok(id.startsWith('ground_') ? TOWN_GROUND_GLB[id] && !TOWN_PROPS[id] : TOWN_PROPS[id] && !TOWN_GROUND_GLB[id], `${id}: ${id.startsWith('ground_') ? '지면 장식' : '마을 소품'}`);
    const note = town._intake[id];
    for (const k of [drive, `${at} 업로드`, '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', '시각 검수', '얼굴 · 글자 없음', '금속 채널 0.5 넘는 픽셀 0.0']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(drive !== SLOT_FILES[slot], `${slot}: 받은 이름 → 슬롯 이름으로만 바꿈`);
  }
  // 새 물그릇 돌대는 거칠기 평균 0.54 → 읽을 때만 무광. 색 보정은 마을 화면에서 어두운 덩어리 · 보라 · 분홍으로 보인 5종만(파일 바이트는 위 크기 그대로)
  assert.match(town.matte.ground_bird_bath._note, /거칠기 평균 0\.54/); assert.equal(town.matte.ground_bird_bath.metalness, 0);
  for (const id of ['ground_hill_mound', 'ground_lavender', 'ground_stone_lantern', 'ground_lily_pond', 'ground_bird_bath']) assert.ok(town.grade[id] && /12-14 정원 풍경 3차.*바이트 그대로/.test(town.grade[id]._note), `${id}: grade + 까닭`);
  assert.match(town.grade.ground_stone_lantern._note, /보라/); assert.match(town.grade.ground_bird_bath._note, /분홍/);
  for (const id of ['homes_rose_arch', 'farm_flower_barrow', 'ground_wooden_fence', 'ground_wooden_bridge']) assert.ok(!town.grade[id], `${id}: 받은 색 그대로`);
  assert.ok(town._upload.includes("12-14 정기 체크 정원 풍경 3차 9종(나무 울타리 rustic_wooden_fence_segment.glb") && town._upload.includes('stone_lantern_toro.glb 02:36 UTC'), 'Drive 업로드 기록');
  // 아직 다시 등록되지 않은 재생성 · 생성 중 모델은 받지 않는다 — 파일 · 슬롯 없음
  assert.match(town._pending.tripo_texture, /\(이전: 12-14 정기 체크 정원 풍경 3차 9종 반입 완료\(.*Drive 02:02 · 02:18 · 02:36 UTC\)\. 다음: 대기열 18종\(rose_flower_patch .*hydrangea_bush_patch — .*Drive 폴더에서 파일을 확인한 뒤 받아/);
});

test('Tripo 12-14 정기 체크 정원 풍경 4차 17종 반입(대기열 12:21 ~ 12:56 — Drive 02:49 ~ 03:55 UTC): 벤치 · 발바닥 화단 · 토분 셋 = 마을 소품(코드 자리), 지면 장식 11종 + 나무 3종 = TOWN_GROUND_GLB — 받은 크기 그대로 · 반입 가능 · 예산 안 · 금속 아님(픽셀 기록) · matte 없음 · 색 보정 9종 · 수국 덤불 탈락', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 KB, 떨어진 작은 조각, 업로드 시각, 금속 채널 0.5 넘는 픽셀 %] — Drive 'cheese-cat tripo' 업로드본 그대로(cmp 일치), 텍스처 1024 × 3
  const GOT = {
    front_bench: [608848, 5454, 'wooden_park_bench.glb', 595, 22, '03:05 UTC', '0.01'],
    front_flowerbed: [578628, 5358, 'cat_paw_flower_bed.glb', 565, 0, '03:19 UTC', '0.00'],
    lot_planters: [574864, 5498, 'terracotta_flower_pot_cluster.glb', 561, 12, '03:05 UTC', '0.00'],
    ground_cobble_square: [615132, 5758, 'cobblestone_path_patch.glb', 601, 0, '03:35 UTC', '0.00'],
    ground_mossy_path: [510168, 5916, 'mossy_stone_path_curve.glb', 498, 0, '03:35 UTC', '0.00'],
    ground_clover_round: [509596, 5068, 'clover_grass_patch.glb', 498, 1, '03:35 UTC', '0.01'],
    ground_tulip: [577660, 5866, 'tulip_flower_patch.glb', 564, 0, '03:35 UTC', '0.00'],
    ground_flower_lane: [598188, 5316, 'flower_lane_patch.glb', 584, 15, '03:19 UTC', '0.00'],
    ground_reed_pond: [595116, 5130, 'pond_reed_edge_patch.glb', 581, 0, '03:55 UTC', '0.00'],
    ground_lavender_round: [544808, 5768, 'lavender_round_patch.glb', 532, 0, '03:47 UTC', '0.00'],
    ground_sunflower: [711588, 5438, 'sunflower_patch.glb', 695, 0, '03:05 UTC', '0.00'],
    ground_rose_bush: [612948, 5267, 'rose_flower_patch.glb', 599, 10, '02:49 UTC', '0.00'],
    ground_shrub_cluster: [510820, 5894, 'round_shrub_cluster.glb', 499, 0, '03:47 UTC', '0.00'],
    ground_flower_hedge: [720016, 5721, 'round_flower_hedge_bush.glb', 703, 0, '03:05 UTC', '0.00'],
    ground_cherry_tree: [444480, 5822, 'cherry_blossom_tree.glb', 434, 0, '03:55 UTC', '0.00'],
    ground_maple_tree: [579512, 5956, 'autumn_maple_tree.glb', 566, 1, '03:55 UTC', '0.00'],
    ground_shade_tree: [513632, 5541, 'tree_shade_bench.glb', 502, 35, '03:19 UTC', '0.00'],
  };
  let sum = 0;
  for (const [id, [bytes, tris, drive, kb, small, at, metal]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    // 같은 슬롯 새 판으로 덮어쓴 것(6차 클로버 · 해바라기)은 이 받은 판의 기록만 _intake "(이전 판: …)" 에 남는다 — 지금 파일 검사는 6차 표
    const replaced = /^6차 덮어씀/.test(town._intake[id]);
    sum += tris;
    if (replaced) assert.ok(town._intake[id].includes('(이전 판: '), `${id}: 이전 판 기록`);
    else {
      assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
      assert.equal(Math.round(bytes / 1024), kb, `${slot}: 전달 ${kb}KB`);
      assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
      assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
      assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안(5,068~5,956 삼각형)`);
    }
    assert.ok(town.ready.includes(id) && !TOWN_PROP_RESERVED[id] && !(id in town.matte), `${id}: ready · matte 없음`);
    assert.ok(id.startsWith('ground_') ? TOWN_GROUND_GLB[id] && !TOWN_PROPS[id] : TOWN_PROPS[id] && !TOWN_GROUND_GLB[id], `${id}: ${id.startsWith('ground_') ? '지면 장식' : '마을 소품'}`);
    const note = town._intake[id];
    for (const k of [drive, `${at} 업로드`, '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', '시각 검수', '얼굴 · 글자 없음', `금속 채널 0.5 넘는 픽셀 ${metal}%`, `떨어진 작은 조각 ${small}`]) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(drive !== SLOT_FILES[slot], `${slot}: 받은 이름 → 슬롯 이름으로만 바꿈`);
  }
  assert.equal(sum, 94771, '4차 17종 원본 합계 94,771 삼각형');
  // 고양이 발바닥 화단은 거칠기 평균 0.54 지만 화면에서 번쩍임이 없어 matte 안 함(새 물그릇 돌대와 다름) — 기록을 남긴다
  assert.match(town._intake.front_flowerbed, /거칠기 평균 0\.54 — 화면에서 번쩍임 없어 matte 안 함/);
  // 색 보정 9종: 주황 돌 · 짙은 돌 · 짙은 잎 · 형광 연두 받침만, 나머지 8종은 받은 색 그대로
  const GR = ['ground_mossy_path', 'ground_cobble_square', 'ground_shade_tree', 'ground_cherry_tree', 'ground_rose_bush', 'ground_flower_hedge', 'ground_clover_round', 'front_bench', 'lot_planters'];
  for (const id of Object.keys(GOT)) assert.equal(!!town.grade[id], GR.includes(id), `${id}: grade ${GR.includes(id) ? '있음' : '없음'}`);
  assert.match(town.grade.ground_mossy_path._note, /주황/); assert.match(town.grade.ground_cherry_tree._note, /형광 연두/); assert.match(town.grade.front_bench._note, /형광 연두/);
  assert.ok(town._upload.includes("12-14 정기 체크 정원 풍경 4차 17종(장미 덤불 rose_flower_patch.glb 02:49 UTC") && town._upload.includes('pond_reed_edge_patch.glb 03:55 UTC'), 'Drive 업로드 기록');
  // 수국 덤불은 시각 검수 탈락(얼룩진 파랑 텍스처 · 각진 검은 잎 조각 · 떨어진 조각 35개) — 파일 · 슬롯 없음. 대기열 등록 전 Drive 파일(04:01 · 04:15 · 04:25 UTC)은 받지 않음
  assert.ok(!Object.values(SLOT_FILES).some((f) => /hydrangea/.test(f) && !f.startsWith('town_hamlet_')) && town._upload.includes('hydrangea_bush_patch.glb 는 시각 검수 탈락'));
  assert.match(town._pending.tripo_texture, /12-14 정기 체크 정원 풍경 4차 17종 반입 완료\(.*Drive 02:49 ~ 03:55 UTC\)\. 수국 덤불\(hydrangea_bush_patch\.glb, 5,888면 · 736,676 B, 03:55 UTC\)은 시각 검수 탈락.*04:01 UTC.*04:15 · 04:25 UTC 8종.*받지 않음/);
});

test('Tripo 12-14 정기 체크 정원 풍경 5차 7종 반입(대기열 13:02 · 13:13 · 13:17 — Drive 04:01 · 04:16 UTC): 데이지 · 코스모스 들판 · 빨간 버섯 숲 = 지면 장식, 소나무 · 버드나무 연못 · 대나무 · 돌우물 = 키 큰 지면 장식 — 받은 크기 그대로 · 반입 가능 · 예산 안 · 금속 아님(픽셀 기록) · matte 없음 · 색 보정은 소나무만', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 KB(전달 메모 그대로 — 바이트 / 1024 와 1KB 안), 떨어진 작은 조각, 업로드 시각] — Drive 'cheese-cat tripo' 업로드본 그대로(cmp 일치), 텍스처 1024 × 3
  const GOT = {
    ground_daisy_meadow: [663988, 5113, 'daisy_meadow_patch.glb', 648, 0, '04:01 UTC'],
    ground_cosmos_meadow: [688492, 5776, 'cosmos_meadow_patch.glb', 673, 1, '04:16 UTC'],
    ground_mushroom_grove: [637132, 5492, 'mushroom_grove_patch.glb', 623, 0, '04:16 UTC'],
    ground_pine_trees: [575448, 5778, 'pine_tree_cluster.glb', 562, 1, '04:01 UTC'],
    ground_willow_pond: [539516, 5670, 'willow_tree_pond.glb', 527, 0, '04:01 UTC'],
    ground_bamboo_grove: [527780, 5837, 'bamboo_grove_patch.glb', 515, 0, '04:01 UTC'],
    ground_stone_well: [566600, 5864, 'stone_well_patch.glb', 554, 0, '04:16 UTC'],
  };
  let sum = 0;
  for (const [id, [bytes, tris, drive, kb, small, at]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`); sum += tris;
    assert.ok(Math.abs(bytes / 1024 - kb) < 1, `${slot}: 전달 ${kb}KB`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안(5,113~5,864 삼각형)`);
    assert.ok(town.ready.includes(id) && !TOWN_PROP_RESERVED[id] && !(id in town.matte) && TOWN_GROUND_GLB[id] && !TOWN_PROPS[id], `${id}: ready · 지면 장식 · matte 없음`);
    const note = town._intake[id];
    for (const k of [drive, `${at} 업로드`, '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', '시각 검수', '얼굴 · 글자 없음', '금속 채널 0.5 넘는 픽셀 0.00%', '정원 풍경 5차']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(drive !== SLOT_FILES[slot], `${slot}: 받은 이름 → 슬롯 이름으로만 바꿈`);
  }
  assert.equal(sum, 39530, '5차 7종 원본 합계 39,530 삼각형');
  const i5 = town.ready.indexOf('ground_daisy_meadow');
  assert.deepEqual(town.ready.slice(i5, i5 + 7), Object.keys(GOT), 'ready 의 5차 7개(6차 앞)');
  // 색 보정: 탑뷰에서 짙은 청록 덩어리로 읽히던 소나무만(파일은 그대로) — 나머지 6종은 받은 색 그대로
  for (const id of Object.keys(GOT)) assert.equal(!!town.grade[id], id === 'ground_pine_trees', `${id}: grade`);
  assert.match(town.grade.ground_pine_trees._note, /^12-14 정기 체크 정원 풍경 5차: pine_tree_cluster 의 청록 잎.*파일은 바이트 그대로$/);
  assert.ok(town._upload.includes("Google Drive 'cheese-cat tripo' 폴더: 12-14 정기 체크 정원 풍경 5차 7종(") && town._upload.includes('stone_well_patch.glb') && town._upload.includes('04:16 UTC'), 'Drive 업로드 기록');
  // 그때 다음 대기열(13:25 · 13:39 · 13:50 · 14:00 · 14:13)은 저장소에 없었다 — 6차에서 Drive 확인 · 검수 후 반입(아래). 위스테리아는 불합격이라 끝까지 반입 안 함
  assert.match(town._pending.tripo_texture, /12-14 정기 체크 정원 풍경 5차 7종 반입 완료\(.*Drive 04:01 · 04:16 UTC\)\. 아직 저장소에 없음.*13:25 대기열 5종.*14:13 대기열 4종.*wisteria_trellis_patch 는 불합격/);
  for (const n of ['picnic_blanket', 'wisteria', 'hydrangea']) assert.ok(!Object.values(SLOT_FILES).some((f) => f.includes(n) && !f.startsWith('town_hamlet_')), `${n}: 지면 장식 슬롯 없음(12-15 4차 넷째 띠 town_hamlet_* 만)`);
});

test('Tripo 12-14 정기 체크 정원 풍경 6차 24종 반입(대기열 13:25 ~ 14:22 — Drive 04:25 ~ 05:22 UTC): 납작한 지면 장식 16종 + 키 큰 지면 장식 8종 — 받은 크기 그대로 · 반입 가능 · 예산 안 · matte 없음 · 색 보정 5종 + 같은 슬롯 새 판 클로버 · 해바라기(덮어씀) · 수국 v2 · 새 피크닉 돗자리는 반입 안 함', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 KB, 떨어진 작은 조각(check_glb), 업로드 시각] — Drive 'cheese-cat tripo' 업로드본 그대로(cmp 일치), 텍스처 1024 × 3
  const GOT = {
    ground_flat_stones: [583992, 5240, 'stepping_stone_patch.glb', 570, 0, '04:50 UTC'], ground_stone_pond: [584728, 5635, 'stone_pond_patch.glb', 571, 0, '04:58 UTC'],
    ground_vegetable_garden: [627592, 5847, 'vegetable_garden_patch.glb', 612, 0, '04:25 UTC'], ground_garden_lantern: [620556, 5116, 'garden_lantern_patch.glb', 606, 0, '04:37 UTC'],
    ground_strawberry: [657144, 5266, 'strawberry_patch.glb', 641, 0, '05:22 UTC'], ground_arch_bridge: [578040, 5342, 'wooden_bridge_patch.glb', 564, 0, '05:22 UTC'],
    ground_log_bench: [602380, 5610, 'wooden_bench_patch.glb', 588, 1, '04:50 UTC'], ground_poppy_meadow: [527104, 5577, 'poppy_meadow_patch.glb', 514, 2, '05:12 UTC'],
    ground_garden_fence: [647932, 5460, 'wooden_fence_patch.glb', 632, 0, '04:37 UTC'], ground_moss_rock: [561232, 5637, 'moss_rock_patch.glb', 548, 0, '04:25 UTC'],
    ground_rose_shrub: [586848, 5484, 'rose_bush_patch.glb', 573, 0, '04:58 UTC'], ground_beehive: [582420, 5660, 'beehive_patch.glb', 568, 0, '05:12 UTC'],
    ground_tulip_meadow: [536028, 5688, 'tulip_meadow_patch.glb', 523, 0, '05:22 UTC'], ground_pumpkin: [559736, 5306, 'pumpkin_patch.glb', 546, 19, '04:37 UTC'],
    ground_ivy_wall: [709376, 5558, 'ivy_wall_patch.glb', 692, 0, '04:25 UTC'], ground_birdhouse: [564324, 5554, 'birdhouse_patch.glb', 551, 0, '04:37 UTC'],
    ground_wheelbarrow: [563896, 5394, 'wooden_wheelbarrow_patch.glb', 550, 0, '05:12 UTC'], ground_signpost: [530672, 5758, 'wooden_signpost_patch.glb', 518, 0, '04:58 UTC'],
    ground_market_stall: [597408, 5656, 'market_stall_patch.glb', 583, 1, '05:22 UTC'], ground_lavender_stalks: [640576, 5785, 'lavender_patch.glb', 625, 0, '04:50 UTC'],
    ground_daffodil: [542860, 5784, 'daffodil_patch.glb', 530, 0, '05:12 UTC'], ground_fern_grove: [550656, 5748, 'fern_grove_patch.glb', 537, 0, '04:25 UTC'],
    ground_apple_tree: [523292, 5732, 'apple_tree_patch.glb', 511, 9, '04:50 UTC'], ground_flower_wagon: [621020, 5410, 'flower_cart_patch.glb', 606, 1, '04:50 UTC'],
  };
  let sum = 0;
  for (const [id, [bytes, tris, drive, kb, small, at]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`); sum += tris;
    assert.ok(Math.abs(bytes / 1024 - kb) < 1, `${slot}: 전달 ${kb}KB`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안(5,116~5,847 삼각형)`);
    assert.ok(town.ready.includes(id) && !TOWN_PROP_RESERVED[id] && !(id in town.matte) && TOWN_GROUND_GLB[id] && !TOWN_PROPS[id], `${id}: ready · 지면 장식 · matte 없음`);
    const note = town._intake[id];
    for (const k of [drive, `${at} 업로드`, '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', '시각 검수', '얼굴 · 글자 없음', '정원 풍경 6차']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    if (small) assert.ok(note.includes(`떨어진 작은 조각 ${small}개`), `${id}: 반입 기록의 작은 조각 수 = check_glb`);
    assert.ok(drive !== SLOT_FILES[slot], `${slot}: 받은 이름 → 슬롯 이름으로만 바꿈`);
  }
  assert.equal(sum, 133247, '6차 24종 원본 합계 133,247 삼각형');
  const i6 = town.ready.indexOf('ground_flat_stones');
  assert.deepEqual(town.ready.slice(i6, i6 + 24), Object.keys(GOT), 'ready 의 6차 24개(7차 앞)');
  // 같은 슬롯 새 판: 클로버(13:39 clover_patch 새 판) · 해바라기(14:00 sunflower_patch_v2) — 파일 이름에 _v2 없이 같은 슬롯에 덮어씀, 이전 판 기록은 _intake 에
  for (const [id, [bytes, tris, drive]] of Object.entries({ ground_clover: [601728, 5646, 'clover_patch.glb'], ground_sunflower: [572528, 5482, 'sunflower_patch_v2.glb'] })) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, []); assert.deepEqual(r.info.budgetWarnings, []);
    assert.equal(r.info.bytes, bytes, `${slot}: 새 판 ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris);
    assert.equal(SLOT_FILES[slot], `${slot}.glb`, `${slot}: 슬롯 파일 이름 그대로`);
    const note = town._intake[id];
    assert.ok(note.startsWith('6차 덮어씀') && note.includes(drive) && note.includes(bytes.toLocaleString() + ' B') && note.includes('cmp 일치') && note.includes('(이전 판: '), `${id}: 덮어쓴 기록`);
  }
  // 색 보정 5종(파일은 그대로): 샛노란 울타리 · 거친 돌등 · 라벤더 꽃 채도 · 형광 주황 벌통 · 새빨간 딸기 — 나머지 19종은 받은 색 그대로
  const GR = ['ground_garden_lantern', 'ground_strawberry', 'ground_garden_fence', 'ground_beehive', 'ground_lavender_stalks'];
  for (const id of Object.keys(GOT)) assert.equal(!!town.grade[id], GR.includes(id), `${id}: grade ${GR.includes(id) ? '있음' : '없음'}`);
  for (const [id, re] of [['ground_garden_fence', /강한 노랑/], ['ground_garden_lantern', /거친 돌/], ['ground_lavender_stalks', /꽃 채도/], ['ground_beehive', /탈채도/], ['ground_strawberry', /탈채도/]])
    assert.match(town.grade[id]._note, re, `${id}: 보정 까닭(지시 그대로)`);
  assert.ok(town._upload.includes("12-14 정기 체크 정원 풍경 6차 24종") && town._upload.includes('market_stall_patch.glb') && town._upload.includes('(이전: '), 'Drive 업로드 기록');
  // 반입 안 함: 수국 v2(탑뷰 파란 덩어리 — 기록만) · 새 피크닉 돗자리(14:29 폐기) · 위스테리아(v1 ~ v3 불합격 포기) — 슬롯 · 파일 없음
  for (const n of ['hydrangea', 'picnic_blanket', 'wisteria']) assert.ok(!Object.values(SLOT_FILES).some((f) => f.includes(n) && !f.startsWith('town_hamlet_')), `${n}: 지면 장식 슬롯 없음(12-15 4차 넷째 띠 town_hamlet_* 만)`);
  assert.match(town._pending.tripo_texture, /12-14 정기 체크 정원 풍경 6차 24종 반입 완료.*hydrangea_bush_patch_v2\.glb.*기록만.*14:29 지시로 폐기.*포기/);
});

test('Tripo 12-14 정기 체크 정원 풍경 7차 8종 반입(대기열 14:29 · 14:38 — Drive 05:29 · 05:38 UTC): 납작한 지면 장식 5종 + 키 큰 지면 장식 3종 — 받은 크기 그대로 · 반입 가능 · 예산 안 · matte 없음 · 우체통만 색 보정(빨강 탈채도) · 버섯 고리는 버섯 숲과 따로', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 KB, 떨어진 작은 조각(check_glb), 업로드 시각] — Drive 'cheese-cat tripo' 업로드본 그대로(cmp 일치), 텍스처 1024 × 3
  const GOT = {
    ground_windmill: [509864, 5685, 'windmill_patch.glb', 498, 0, '05:29 UTC'], ground_mushroom_ring: [599764, 5444, 'mushroom_patch.glb', 586, 0, '05:29 UTC'],
    ground_cat_statue: [543000, 5724, 'cat_statue_patch.glb', 531, 0, '05:29 UTC'], ground_garden_fountain: [568416, 5876, 'fountain_patch.glb', 556, 0, '05:38 UTC'],
    ground_gazebo: [629180, 5746, 'gazebo_patch.glb', 615, 0, '05:38 UTC'], ground_mailbox: [519116, 5468, 'mailbox_patch.glb', 507, 0, '05:38 UTC'],
    ground_herb_garden: [622384, 5978, 'herb_garden_patch.glb', 608, 4, '05:38 UTC'], ground_clothesline: [623584, 5116, 'clothesline_patch.glb', 609, 0, '05:38 UTC'],
  };
  let sum = 0;
  for (const [id, [bytes, tris, drive, kb, small, at]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`); sum += tris;
    assert.ok(Math.abs(bytes / 1024 - kb) < 1.5, `${slot}: 전달 ${kb}KB`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안(5,116~5,978 삼각형)`);
    assert.ok(town.ready.includes(id) && !TOWN_PROP_RESERVED[id] && !(id in town.matte) && TOWN_GROUND_GLB[id] && !TOWN_PROPS[id], `${id}: ready · 지면 장식 · matte 없음`);
    const note = town._intake[id];
    for (const k of [drive, `${at} 업로드`, '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', 'cmp 일치', '시각 검수', id === 'ground_cat_statue' ? '작은 점눈 기준 통과' : '얼굴 · 글자 없음', '글자 없음', '정원 풍경 7차']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(note.includes(`떨어진 작은 조각 ${small}개`) || (!small && !note.includes('떨어진 작은 조각')), `${id}: 반입 기록의 작은 조각 수 = check_glb`);
    assert.ok(drive !== SLOT_FILES[slot], `${slot}: 받은 이름 → 슬롯 이름으로만 바꿈`);
  }
  assert.equal(sum, 45037, '7차 8종 원본 합계 45,037 삼각형');
  const i7 = town.ready.indexOf('ground_windmill');
  assert.deepEqual(town.ready.slice(i7, i7 + 8), Object.keys(GOT), 'ready 의 7차 8개(8차 앞)');
  // 색 보정: 우체통만(14:38 "빨강 채도 높으니 탈채도 검토"), 나머지 7종은 받은 색 그대로
  for (const id of Object.keys(GOT)) assert.equal(!!town.grade[id], id === 'ground_mailbox', `${id}: grade`);
  assert.match(town.grade.ground_mailbox._note, /14:38.*탈채도.*파일은 바이트 그대로$/);
  // 버섯 고리(mushroom_patch)는 5차 빨간 버섯 숲(mushroom_grove_patch)과 다른 파일 · 다른 모양 — 중복 판단 기록
  assert.notEqual(fs.readFileSync(path.join(ROOT, 'www/assets/models', SLOT_FILES.town_ground_mushroom_ring)).length, fs.readFileSync(path.join(ROOT, 'www/assets/models', SLOT_FILES.town_ground_mushroom_grove)).length);
  assert.match(town._intake.ground_mushroom_ring, /mushroom_grove 와 중복 여부 판단.*중복 아님/);
  assert.ok(town._upload.includes("Google Drive 'cheese-cat tripo' 폴더: 12-14 정기 체크 정원 풍경 7차 8종") && town._upload.includes('clothesline_patch.glb') && town._upload.includes('(이전: '), 'Drive 업로드 기록');
  for (const n of ['hydrangea', 'picnic_blanket', 'wisteria']) assert.ok(!Object.values(SLOT_FILES).some((f) => f.includes(n) && !f.startsWith('town_hamlet_')), `${n}: 지면 장식 슬롯 없음(12-15 4차 넷째 띠 town_hamlet_* 만)`);
  assert.match(town._pending.tripo_texture, /12-14 정기 체크 정원 풍경 7차 8종 반입 완료.*중복 아님.*탈채도.*대기열 남은 것 없음/);
});

test('Tripo 12-14 정기 체크 정원 풍경 8차 5종 반입(대기열 14:53 — Drive 05:52 UTC): 납작한 지면 장식 3종 + 키 큰 지면 장식 2종 — 받은 크기 그대로 · 반입 가능 · 예산 안 · matte 없음 · 벚꽃나무 · 흙 빵 화덕만 색 보정 · 같은 종류 슬롯과 다른 파일(중복 아님)', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 KB, 떨어진 작은 조각(check_glb)] — Drive 'cheese-cat tripo' 05:52 UTC 업로드본 그대로(cmp 일치), 텍스처 1024 × 3
  const GOT = {
    ground_blossom_tree: [605592, 5832, 'cherry_blossom_tree_patch.glb', 591, 0], ground_lantern_rocks: [644456, 5504, 'stone_lantern_patch.glb', 629, 0],
    ground_clay_oven: [495048, 5668, 'clay_bread_oven_patch.glb', 483, 0], ground_wooden_swing: [623684, 5752, 'wooden_swing_patch.glb', 609, 1],
    ground_milk_crate: [683912, 5752, 'milk_crate_patch.glb', 668, 1],
  };
  let sum = 0;
  for (const [id, [bytes, tris, drive, kb, small]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`); sum += tris;
    assert.ok(Math.abs(bytes / 1024 - kb) < 1.5, `${slot}: 전달 ${kb}KB`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안(5,504~5,832 삼각형)`);
    assert.ok(town.ready.includes(id) && !TOWN_PROP_RESERVED[id] && !(id in town.matte) && TOWN_GROUND_GLB[id] && !TOWN_PROPS[id], `${id}: ready · 지면 장식 · matte 없음`);
    const note = town._intake[id];
    for (const k of [drive, '05:52 UTC 업로드', '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', 'cmp 일치', '시각 검수', '얼굴 · 글자 없음', '정원 풍경 8차']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(note.includes(`떨어진 작은 조각 ${small}개`) || (!small && !note.includes('떨어진 작은 조각')), `${id}: 반입 기록의 작은 조각 수 = check_glb`);
    assert.ok(drive !== SLOT_FILES[slot], `${slot}: 받은 이름 → 슬롯 이름으로만 바꿈`);
  }
  assert.equal(sum, 28508, '8차 5종 원본 합계 28,508 삼각형');
  const i8 = town.ready.indexOf('ground_blossom_tree');
  assert.deepEqual(town.ready.slice(i8, i8 + 5), Object.keys(GOT), 'ready 의 8차 5개(12-15 이웃 동네 14종 앞)');
  // 색 보정: 벚꽃나무(복숭아빛 캐노피 · 라임빛 풀잎) · 흙 빵 화덕(테라코타)만, 나머지 3종은 받은 색 그대로
  for (const id of Object.keys(GOT)) assert.equal(!!town.grade[id], ['ground_blossom_tree', 'ground_clay_oven'].includes(id), `${id}: grade`);
  assert.match(town.grade.ground_blossom_tree._note, /14:53.*복숭아빛.*연분홍.*파일은 바이트 그대로$/);
  assert.match(town.grade.ground_clay_oven._note, /14:53.*테라코타.*탈채도.*파일은 바이트 그대로$/);
  // 이미 있는 같은 종류 슬롯과 다른 파일(크기 다름) — 4차 벚나무 · 3차 돌 석등 · 6차 정원 돌등
  for (const [a, b] of [['ground_blossom_tree', 'ground_cherry_tree'], ['ground_lantern_rocks', 'ground_stone_lantern'], ['ground_lantern_rocks', 'ground_garden_lantern']])
    assert.notEqual(fs.readFileSync(path.join(ROOT, 'www/assets/models', SLOT_FILES[`town_${a}`])).length, fs.readFileSync(path.join(ROOT, 'www/assets/models', SLOT_FILES[`town_${b}`])).length, `${a} ↔ ${b}`);
  assert.ok(!town.ready.includes('farm_bread_oven') && /farm_bread_oven.*그 슬롯에 넣지 않고/.test(town._intake.ground_clay_oven), '농장 실외 빵 화덕 슬롯은 그대로 반입 전');
  assert.ok(town._upload.startsWith("Google Drive 'cheese-cat tripo' 폴더: 12-14 정기 체크 정원 풍경 8차 5종") && town._upload.includes('milk_crate_patch.glb') && town._upload.includes('(이전: '), 'Drive 업로드 기록');
  for (const n of ['hydrangea', 'picnic_blanket', 'wisteria']) assert.ok(!Object.values(SLOT_FILES).some((f) => f.includes(n) && !f.startsWith('town_hamlet_')), `${n}: 지면 장식 슬롯 없음(12-15 4차 넷째 띠 town_hamlet_* 만)`);
  assert.match(town._pending.tripo_texture, /^12-14 정기 체크 정원 풍경 8차 5종 반입 완료.*중복 아님.*탈채도.*대기열 남은 것 없음.*새 생성 중단/);
});

test('Tripo 12-14 08:56 배치 반입(Drive 00:18 UTC): 진저브레드 풍차 · 컵케이크 열기구 받은 크기 그대로 · 반입 가능 · 금속 아님(픽셀 기록) · 예산 안 · 마을 소품 — 프레첼 아치 문은 기존 소품과 중복 · 보류', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 바이트 / 1024 반올림 KB, 떨어진 작은 조각] — Drive 'cheese-cat tripo' 00:18 UTC 업로드본 그대로(cmp 일치)
  //   전달 메모: 풍차 523KB · 열기구 497KB. 풍차는 534,752 / 1024 = 522.2 라 1KB 차이를 반입 기록에 남김
  const GOT = {
    homes_gingerbread_windmill: [534752, 5722, 'gingerbread_windmill.glb', 522, 0],
    homes_cupcake_balloon: [508464, 5804, 'cupcake_hot_air_balloon.glb', 497, 0],
  };
  for (const [id, [bytes, tris, drive, kb, small]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.equal(Math.round(bytes / 1024), kb, `${slot}: ${kb}KB`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, 1, `${slot}: 재질 경고 1(픽셀로 기록)`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안`);
    assert.ok(TOWN_PROPS[id] && town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 마을 소품 · ready → 게임이 GLB 를 읽는다`);
    assert.ok(!(id in town.matte), `${id}: matte 안 씀`);
    const note = town._intake[id];
    for (const k of [drive, '00:18 UTC 업로드', '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', '시각 검수', '얼굴 없음', '글자 없음', '실물 비율', '화면 가림 0%']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.match(note, /금속 채널 평균 0\.0\d+ · 최대 0\.\d+\(0\.5 넘는 픽셀 0\.0\d%\)/, `${id}: 금속 아님(픽셀 기록)`);
    assert.ok(!/-/.test(drive) && drive !== SLOT_FILES[slot], `${slot}: 받은 이름은 snake_case 지만 슬롯 이름이 아니라 슬롯 이름으로만 바꿈`);
  }
  assert.match(town._intake.homes_gingerbread_windmill, /523KB — 534,752 B 를 1024 로 나누면 522\.2/);
  // 중복 대조: 이름이 비슷한 기존 소품과 다른 물건 — 풍차 ↔ 농장 치즈 바퀴 풍차, 열기구 ↔ 광장 풍선 수레 · 이웃 컵케이크 토피어리
  assert.match(town._intake.homes_gingerbread_windmill, /farm_cheese_windmill/);
  assert.match(town._intake.homes_cupcake_balloon, /plaza_balloon_cart.*homes_cupcake_topiary/);
  // 프레첼 아치 문(pretzel_arch_gate.glb): 기존 상점가 프레첼 아치 문(town_shops_pretzel_gate.glb)과 같은 물건 → 반입 · 슬롯 · 자리 없음
  assert.ok(!Object.values(SLOT_FILES).includes('town_pretzel_arch_gate.glb') && SLOT_FILES.town_shops_pretzel_gate === 'town_shops_pretzel_gate.glb');
  assert.ok(!fs.readdirSync(path.join(ROOT, 'www/assets/models')).some((f) => /pretzel_arch/.test(f) && !f.startsWith('town_hamlet_')), '중복 판은 마을 소품으로 들이지 않음(12-15 4차: 사용자 "중복 · 테마 불일치로 제외하지 마" → Drive 063 프레첼 아치는 이웃 동네 넷째 띠 town_hamlet_pretzel_arch 로만)');
  assert.equal(Object.keys(TOWN_PROPS).filter((id) => /pretzel/.test(id) && TOWN_PROPS[id].zone === 'shops').length, 1, '상점가 프레첼 소품은 하나 그대로');
  assert.match(town._pending.tripo_texture, /프레첼 아치 문\(pretzel_arch_gate\.glb, 5,854면 · 547,684 B\).*같은 소품이라 중복 · 보류/);
  assert.ok(town._upload.includes("12-14 정기 체크 5종(딸기 쇼트케이크 오두막 strawberry_shortcake_cottage.glb") && town._upload.includes("12-14 08:56 배치 3종(") && town._upload.includes('00:18 UTC'), 'Drive 업로드 기록');
});

test('Tripo 12-14 09:00 확정 4종 반입(Drive 00:00 UTC): 받은 크기 그대로 · 반입 가능 · 예산 안 · 마을 소품 · 푸딩 스푼 금속은 무광(matte) · 팝콘 메뉴판 · 회전목마 작은 조각 기록', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 KB, 떨어진 작은 조각] — Drive 'cheese-cat tripo' 00:00 UTC 업로드본 그대로(cmp 일치). 전달 KB = 바이트 / 1024 반올림
  const GOT = {
    plaza_popcorn_cart: [605168, 5628, 'popcorn_cart.glb', 591, 0],
    plaza_donut_carousel: [536024, 5742, 'donut_merry_go_round.glb', 523, 1],
    park_pudding_pond: [522420, 5834, 'pudding_pond_spoon_bridge.glb', 510, 0],
    homes_honey_house: [569600, 5604, 'honey_jar_beehive_house.glb', 556, 0],
  };
  for (const [id, [bytes, tris, drive, kb, small]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.equal(Math.round(bytes / 1024), kb, `${slot}: 전달 ${kb}KB`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, 1, `${slot}: 재질 경고 1(픽셀로 기록)`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안`);
    assert.ok(TOWN_PROPS[id] && town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 마을 소품 · ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of [drive, '00:00 UTC 업로드', '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', `${kb}KB`, '바이트 그대로', '시각 검수', '얼굴 없음', '실물 비율', '화면 가림 0%']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(!/-/.test(drive) && drive !== SLOT_FILES[slot], `${slot}: 받은 이름은 snake_case 지만 슬롯 이름이 아니라 슬롯 이름으로만 바꿈`);
  }
  // 금속: 푸딩 스푼만 금속(0.5 넘는 픽셀 7.93%) → 읽을 때만 무광. 나머지 셋은 0.5 넘는 픽셀 0 이라 받은 재질 그대로
  assert.match(town._intake.park_pudding_pond, /금속 채널 평균 0\.089 · 최대 1\.00\(0\.5 넘는 픽셀 7\.93%\).*까맣게 번쩍여.*matte: 거칠기 0\.6 · 금속 0.*town_tripo_0900\.png/);
  assert.deepEqual({ ...town.matte.park_pudding_pond, _note: undefined }, { roughness: 0.6, metalness: 0, _note: undefined });
  assert.match(town.matte.park_pudding_pond._note, /7\.93%.*바이트 그대로/);
  for (const id of ['plaza_popcorn_cart', 'plaza_donut_carousel', 'homes_honey_house']) {
    assert.match(town._intake[id], /금속 채널 평균 0\.0\d+ · 최대 0\.\d+\(0\.5 넘는 픽셀 0\.00%\)/, `${id}: 금속 아님(픽셀 기록)`);
    assert.ok(!(id in town.matte), `${id}: matte 안 씀`);
  }
  // 팝콘 수레: 오른쪽 메뉴판(덩어리 130)까지 상자 안(0.91 : 1 : 0.82 → 0.88 × 0.8 · 0.97) · 메뉴판 글자 없음
  assert.match(town._intake.plaza_popcorn_cart, /메뉴판 130\(2\.3%.*실물 비율 0\.91 : 1 : 0\.82\(오른쪽 메뉴판까지.*0\.88 × 0\.8 · 0\.97/);
  assert.match(town._intake.plaza_popcorn_cart, /가로줄만 있고 글자 없음/);
  assert.match(town._intake.plaza_donut_carousel, /떨어진 작은 조각 1개\(삼각형 24\).*도넛 지붕에 가려 안 보임/);
  assert.equal(inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES.town_plaza_donut_carousel), { slot: 'town_plaza_donut_carousel' }).info.islands.smallTris, 24);
  // 비슷한 이름: 농장 꿀단지 벌통 · 광장 도넛 파라솔 테이블과 다른 소품
  assert.match(town._intake.homes_honey_house, /farm_honey_beehive/); assert.match(town._intake.plaza_donut_carousel, /plaza_donut_parasol/);
  assert.match(town._intake.park_pudding_pond, /1차본은 얼굴이 생겨 불합격.*재생성본은 얼굴 없음/);
  assert.ok(town._upload.includes("12-14 09:00 확정 4종(") && town._upload.includes('00:00 UTC') && town._upload.includes('링크 뷰어에서 팝콘 수레 3D 열림 확인'), 'Drive 업로드 기록');
});

test('Tripo 12-14 08:43 대기열 3종 반입(Drive 23:43 UTC): 받은 크기 그대로 · 반입 가능 · 금속 아님(픽셀 기록) · 예산 안 · 마을 소품 · 도서관 안 바닥 조각 · 대관람차 곤돌라 점 기록', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 면 수, 전달 KB, 떨어진 작은 조각] — Drive 'cheese-cat tripo' 23:43 UTC 업로드본 그대로(cmp 일치)
  //   전달 KB: 대관람차 555 = 568,244 / 1024 반올림. 도서관 553 · 전망대 621 은 전달 메모 값으로 바이트를 1024 로 나누면 552.2 · 620.2 (1KB 차이 기록)
  const GOT = {
    park_waffle_wheel: [568244, 5870, 'waffle_ferris_wheel.glb', 5870, 555, 0],
    park_acorn_library: [565496, 5578, 'acorn_library_house.glb', 5578, 553, 17],
    plaza_meringue_lookout: [635112, 5688, 'meringue_cloud_lookout_tower.glb', 5688, 621, 0],
  };
  for (const [id, [bytes, tris, drive, faces, kb, small]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.equal(tris, faces, `${slot}: 전달 면 ${faces} = 삼각형`); assert.ok(Math.abs(bytes / 1024 - kb) <= 1, `${slot}: 전달 ${kb}KB (1KB 안)`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, 1, `${slot}: 재질 경고 1(픽셀로 금속 아님 기록)`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안`);
    assert.ok(TOWN_PROPS[id] && town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 마을 소품 · ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of [drive, '23:43 UTC 업로드', '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '실물 비율', '화면 가림 0%']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(small ? note.includes(`떨어진 작은 조각 ${small}개(삼각형 158)`) : note.includes('한 덩어리'), `${id}: 조각 기록`);
    assert.match(note, /금속 채널 평균 0\.0\d+ · 최대 0\.\d+\(0\.5 넘는 픽셀 0(\.00%)?\)/, `${id}: 금속 채널 픽셀 측정 기록`);
    assert.ok(!(id in (town.matte || {})), `${id}: matte 안 씀`);
    assert.ok(!/-/.test(drive) && drive !== SLOT_FILES[slot], `${slot}: 받은 이름은 snake_case 지만 슬롯 이름이 아니라 슬롯 이름으로만 바꿈`);
  }
  assert.equal(inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES.town_park_acorn_library), { slot: 'town_park_acorn_library' }).info.islands.smallTris, 158, '도서관 안 바닥 조각 삼각형 158');
  assert.match(town._intake.park_acorn_library, /집 안 뒤쪽 바닥.*밖에서 안 보임/);
  assert.match(town._intake.park_acorn_library, /책 받침대\(빈 쪽, 글자 없음\)/);
  assert.match(town._intake.park_waffle_wheel, /작은 오목 점 두 개.*얼굴로 보이지 않음.*town_tripo_0843\.png.*사람 확인 메모/, '대관람차 곤돌라 점: 그림 · 사람 확인 메모');
  assert.match(town._intake.plaza_meringue_lookout, /park_cinnamon_lookout/);
  for (const id of Object.keys(GOT)) assert.match(town._intake[id], /얼굴 없음|얼굴로 보이지 않음/, `${id}: 얼굴 검수 기록`);
  assert.ok(town._upload.includes("12-14 08:43 대기열 3종") && town._upload.includes('23:43 UTC') && town._upload.includes('푸딩 연못 스푼다리는 얼굴이 생겨 불합격 · 재생성 중이라 제외'), 'Drive 업로드 기록 · 그때 푸딩 1차본 제외');
});

test('Tripo 12-14 08:29 대기열 4종 반입(Drive 23:29 UTC): 받은 크기 그대로 · 반입 가능 · 금속 아님(픽셀 기록) · 예산 안 · 마을 소품 · 시계판 숫자 · 라벨 글자 없음 · 잼 병 안 잎 조각 기록', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 면 수, 전달 KB(반올림), 떨어진 작은 조각] — Drive 'cheese-cat tripo' 23:29 UTC 업로드본 그대로(cmp 일치)
  const GOT = {
    homes_cookie_clock: [587584, 5586, 'cookie_clock_tower.glb', 5586, 574, 0], homes_milk_tower: [513540, 5834, 'milk_bottle_water_tower.glb', 5834, 502, 0],
    park_cheese_slide: [567916, 5902, 'cheese_wedge_slide.glb', 5902, 555, 0], park_jam_greenhouse: [612228, 5643, 'strawberry_jam_jar_greenhouse.glb', 5643, 598, 1],
  };
  for (const [id, [bytes, tris, drive, faces, kb, small]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.equal(tris, faces, `${slot}: 전달 면 ${faces} = 삼각형`); assert.equal(Math.round(bytes / 1024), kb, `${slot}: 전달 ${kb}KB`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, 1, `${slot}: 재질 경고 1(픽셀로 금속 아님 기록)`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안`);
    assert.ok(TOWN_PROPS[id] && town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 마을 소품 · ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of [drive, '23:29 UTC 업로드', '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '실물 비율', '화면 가림 0%']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.ok(small ? note.includes('떨어진 작은 조각 1개(삼각형 20)') : note.includes('한 덩어리'), `${id}: 조각 기록`);
    assert.match(note, /금속 채널 평균 0\.0\d+ · 최대 0\.\d+\(0\.5 넘는 픽셀 0\)/, `${id}: 금속 채널 픽셀 측정 기록`);
    assert.ok(!(id in (town.matte || {})), `${id}: matte 안 씀`);
    assert.ok(!/-/.test(drive) && drive !== SLOT_FILES[slot], `${slot}: 받은 이름은 snake_case 지만 슬롯 이름이 아니라 슬롯 이름으로만 바꿈`);
  }
  assert.equal(inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES.town_park_jam_greenhouse), { slot: 'town_park_jam_greenhouse' }).info.islands.smallTris, 20, '잼 병 안 잎 조각 삼각형 20');
  assert.match(town._intake.homes_cookie_clock, /눈금.*숫자 · 글자 없음/, '전달 메모: 시계판 숫자 없음');
  for (const id of ['homes_milk_tower', 'park_jam_greenhouse']) assert.match(town._intake[id], /라벨 · 글자 없음|라벨 · 글자 · 얼굴 없음/, `${id}: 라벨 글자 없음`);
  assert.match(town._intake.park_jam_greenhouse, /거칠기 평균 0\.18\(유리 병이라 반들거림 — 마을 카메라 그림에서 금속처럼 보이지 않아 matte 안 씀\)/);
  assert.match(town._intake.homes_cookie_clock, /station_clock/); assert.match(town._intake.park_jam_greenhouse, /farm_greenhouse/);
  assert.ok(town._upload.includes("12-14 08:29 대기열 4종") && town._upload.includes('23:29 UTC'), 'Drive 업로드 기록');
});

test('Tripo 12-14 08:16 대기열 4종 반입(Drive 23:16 UTC, 받은 이름은 하이픈): 받은 크기 그대로 · 반입 가능 · 금속 아님(픽셀 기록) · 예산 안 · 마을 소품 · 바게트 이정표는 글자 없음', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, Drive 원래 파일명, 전달 면 수, 전달 KB(반올림)] — Drive 'cheese-cat tripo' 23:16 UTC 업로드본 그대로(cmp 일치)
  const GOT = {
    plaza_macaron_lamp: [492180, 5788, 'macaron-street-lamp.glb', 5788, 481], homes_croissant_stop: [566648, 5778, 'croissant-bus-stop.glb', 5778, 553],
    shops_baguette_sign: [581732, 5870, 'baguette-signpost.glb', 5870, 568], park_roll_tunnel: [510304, 5720, 'roll-cake-tunnel.glb', 5720, 498],
  };
  for (const [id, [bytes, tris, drive, faces, kb]] of Object.entries(GOT)) {
    const slot = `town_${id}`, r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.equal(tris, faces, `${slot}: 전달 면 ${faces} = 삼각형`); assert.equal(Math.round(bytes / 1024), kb, `${slot}: 전달 ${kb}KB`);
    assert.ok(r.info.textures.length === 3 && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × 3`);
    assert.equal(r.info.islands.small, 0, `${slot}: 한 덩어리`);
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, 1, `${slot}: 재질 경고 1(픽셀로 금속 아님 기록)`);
    assert.deepEqual(r.info.budgetWarnings, [], `${slot}: 예산 안`);
    assert.ok(TOWN_PROPS[id] && town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 마을 소품 · ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of [drive, '23:16 UTC 업로드', '링크가 있는 모든 사용자 뷰어', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '실물 비율', '화면 가림 0%', '한 덩어리']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    assert.match(note, /금속 채널 평균 0\.0\d+ · 최대 0\.\d+\(0\.5 넘는 픽셀 0\)/, `${id}: 금속 채널 픽셀 측정 기록`);
    assert.ok(!(id in (town.matte || {})), `${id}: matte 안 씀(거칠기 0.41 이상)`);
    assert.ok(/-/.test(drive) && !/-/.test(SLOT_FILES[slot]), `${slot}: 받은 이름(하이픈)은 파일명 규칙에 걸려 슬롯 이름으로만 바꿈`);
  }
  assert.match(town._intake.shops_baguette_sign, /빈 연보라 판.*글자 · 숫자 · 로고 없음/, '글자 있는 간판 반입 금지: 판 셋이 빈 판');
  assert.match(town._intake.park_roll_tunnel, /양 끝이 소용돌이 단면으로 막혀.*놀이 소품으로 합격/, '터널 개구부가 약함 → 놀이 소품으로 검수');
  assert.match(town._intake.homes_croissant_stop, /station_bus_stop.*겹치지 않게 이웃 마을 정류장/);
  assert.ok(town._upload.includes("12-14 08:16 대기열 4종") && town._upload.includes('23:16 UTC'), 'Drive 업로드 기록');
});

test('Tripo 12-14 정기 체크 2차 반입 9종(고양이 귀 카페 간판 · 고양이 귀 우물 · 치즈 가로등 · 우유병 화분 · 밀가루 포대 더미 · 달걀 바구니 수레 · 크루아상 아치 · 치즈 조각 화단 · 프레첼 울타리): 받은 크기 그대로 · 반입 가능 · 금속 아님 · 조각 기록 · ready', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, 텍스처 수, 떨어진 작은 조각, 소품 예산 8,000 넘음] — Drive 'cheese-cat tripo' 21:10 · 21:23 · 21:37 UTC 업로드본 그대로
  const GOT = {
    town_lot_cafe_sign: [591976, 10438, 1, 4, true], town_homes_cat_well: [453244, 10356, 1, 0, true], town_homes_cheese_lamp: [511260, 10790, 1, 0, true],
    town_shops_milk_planter: [801204, 9536, 1, 25, true], town_farm_flour_sacks: [525972, 10339, 1, 19, true], town_farm_egg_cart: [485844, 10407, 1, 6, true],
    town_farm_croissant_arch: [1615456, 10612, 3, 0, true], town_farm_cheese_bed: [1735548, 7557, 3, 0, false], town_farm_pretzel_fence: [1964344, 9336, 3, 0, true],
  };
  for (const [slot, [bytes, tris, tex, small, over]] of Object.entries(GOT)) {
    const id = slot.slice(5), r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.ok(r.info.textures.length === tex && r.info.textures.every((t) => Math.max(...t.size) <= 1024), `${slot}: 텍스처 1024 × ${tex}`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, tex === 3 ? 1 : 0, `${slot}: 재질 경고(3장 판만 — 픽셀로 금속 아님 기록)`);
    assert.ok(!r.warnings.some((w) => w.includes('리깅') || w.includes('예약 슬롯')), `${slot}: 리깅 · 예약 슬롯 경고 없음(TOWN_PROPS 로 옮김)`);
    assert.deepEqual(r.info.budgetWarnings.map((w) => w.split(':')[0]), over ? [`삼각형 ${tris.toLocaleString()}`] : [], `${slot}: 예산 경고`);
    assert.ok(TOWN_PROPS[id] && town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 마을 소품 · ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of ['정기 체크 2차', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '실물 비율']) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
    if (tex === 3) assert.match(note, /금속 평균 0\.0\d+ · 최대 0\.\d+/, `${id}: 금속 채널 픽셀 측정 기록`);
  }
  // 전달받은 면 수(Tripo 표시) 판 그대로: 삼각형이 면 × 2 안
  const FACES = { lot_cafe_sign: 5818, homes_cat_well: 5980, homes_cheese_lamp: 5938, shops_milk_planter: 5585, farm_flour_sacks: 5827, farm_egg_cart: 5934, farm_croissant_arch: 5698, farm_cheese_bed: 4001, farm_pretzel_fence: 4984 };
  for (const [id, f] of Object.entries(FACES)) assert.ok(GOT['town_' + id][1] > f && GOT['town_' + id][1] <= f * 2, `${id}: 삼각형 ${GOT['town_' + id][1]} ≤ 면 ${f} × 2`);
  // 치즈 가로등: 갈색 1차본 탈락(치즈 정체성 약함) → 노란 치즈 재생성본 rev 2 검수 통과 기록이 있어야 반입. 기록을 지우면 다시 막힌다
  assert.equal(town.recheck.homes_cheese_lamp.rev, 2); assert.match(town.recheck.homes_cheese_lamp.was[0], /갈색 1차본.*탈락/);
  const blank = { ...town, recheck: { ...town.recheck, homes_cheese_lamp: { ...town.recheck.homes_cheese_lamp, passed: '' } } };
  const lamp = inspectGLB(path.join(ROOT, 'www/assets/models/town_homes_cheese_lamp.glb'), { slot: 'town_homes_cheese_lamp', manifest: blank });
  assert.ok(lamp.errors.some((e) => e.includes('재생성본 검수 전 town_homes_cheese_lamp')), '검수 통과 기록이 없으면 같은 파일도 반입 불가: ' + lamp.errors.join(' / '));
  assert.ok(town._upload.startsWith("Google Drive 'cheese-cat tripo' 폴더: ") && town._upload.includes('12-14 정기 체크 2차 9종'), 'Drive 업로드 기록');
});

test('Tripo 12-14 07:20 반입 3종(치즈 베이커리 키오스크 · 도넛 파라솔 테이블 재생성본 · 발바닥 징검다리 다리): 받은 크기 그대로 · 반입 가능 · 무광 · 예산 경고만 · 마을 소품으로 옮김 · 도넛 1차본 탈락은 검수 기록으로만 열림', () => {
  const town = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // [바이트, 삼각형, 떨어진 작은 조각, Tripo 표시 면] — Drive 'cheese-cat tripo' 22:12 · 22:19 UTC 업로드본 그대로
  const GOT = { town_station_bakery_kiosk: [780328, 12417, 17, 6847], town_plaza_donut_parasol: [683552, 9494, 69, 5472], town_park_paw_bridge: [655404, 12388, 1, 6523] };
  for (const [slot, [bytes, tris, small, faces]] of Object.entries(GOT)) {
    const id = slot.slice(5), r = inspectGLB(path.join(ROOT, 'www/assets/models', SLOT_FILES[slot]), { slot });
    assert.deepEqual(r.errors, [], `${slot}: ${r.errors.join(' / ')}`);
    assert.equal(r.info.bytes, bytes, `${slot}: ${bytes.toLocaleString()} B 그대로`); assert.equal(r.info.tris, tris, `${slot}: 삼각형`);
    assert.ok(tris > faces && tris <= faces * 2, `${slot}: 삼각형 ${tris} ≤ 면 ${faces} × 2 (전달받은 판 그대로)`);
    assert.ok(r.info.textures.length === 1 && Math.max(...r.info.textures[0].size) <= 1024, `${slot}: 텍스처 1024 × 1`);
    assert.equal(r.info.islands.small, small, `${slot}: 떨어진 작은 조각 ${small}`);
    assert.equal(r.warnings.filter((w) => w.startsWith('재질')).length, 0, `${slot}: 재질 경고 없음(metallic 0 · roughness 0.9)`);
    assert.ok(!r.warnings.some((w) => w.includes('리깅') || w.includes('예약 슬롯')), `${slot}: 예약 슬롯 경고 없음(TOWN_PROPS 로 옮김)`);
    assert.deepEqual(r.info.budgetWarnings.map((w) => w.split(':')[0]), [`삼각형 ${tris.toLocaleString()}`], `${slot}: 예산 경고(소품 8,000)만 — 화면 예산은 LOD`);
    assert.ok(TOWN_PROPS[id] && town.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 마을 소품 · ready → 게임이 GLB 를 읽는다`);
    const note = town._intake[id];
    for (const k of ['07:20', tris.toLocaleString() + '면', bytes.toLocaleString() + ' B', '바이트 그대로', '시각 검수', '실물 비율', '화면 가림 0%'].filter((k) => k !== '화면 가림 0%' || id !== 'park_paw_bridge')) assert.ok(note.includes(k), `${id}: 반입 기록에 "${k}"`);
  }
  // 도넛 파라솔: 1차본(기둥 없이 뜬 도넛) 탈락 → rev 2 검수 통과 기록이 있어야 반입. 기록을 지우면 같은 파일도 다시 막힌다
  assert.equal(town.recheck.plaza_donut_parasol.rev, 2); assert.match(town.recheck.plaza_donut_parasol.was[0], /기둥 없이.*떠 있어 탈락/);
  assert.match(town.recheck.plaza_donut_parasol.passed, /^rev 2: .*5,472면 · 삼각형 9,494 · 683,552 B.*나무 기둥.*글자 · 숫자 · 로고 없음.*통과 \(2026-12-14, .*검수\)$/);
  const blank = { ...town, recheck: { ...town.recheck, plaza_donut_parasol: { ...town.recheck.plaza_donut_parasol, passed: '' } } };
  const donut = inspectGLB(path.join(ROOT, 'www/assets/models/town_plaza_donut_parasol.glb'), { slot: 'town_plaza_donut_parasol', manifest: blank });
  assert.ok(donut.errors.some((e) => e.includes('재생성본 검수 전 town_plaza_donut_parasol')), '검수 통과 기록이 없으면 반입 불가: ' + donut.errors.join(' / '));
  assert.ok(town._upload.startsWith("Google Drive 'cheese-cat tripo' 폴더: ") && town._upload.includes('12-14 07:20 3종(치즈 베이커리 키오스크 · 발바닥 징검다리 다리 22:12 UTC'), 'Drive 업로드 기록');
});
