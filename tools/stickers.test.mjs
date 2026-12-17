// Tripo 이미지 합격본(파스텔 스티커) 반입 검사: 시트 21장(중복 · 수채풍 제외) → 164조각, 조각마다 쓰는 자리가 있다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUSTOMERS, CUSTOMER_BY_ID, RETIRED_CUSTOMERS } from '../www/js/data/customers.js';
import { GUEST_SHEETS } from '../www/js/data/guest_sheets.js';
import { DECOR } from '../www/js/data/decor.js';
import { SHOP_STICKERS, SEASON_STICKERS, SIDE_SNACKS, FACE_FOODS, ROOM_THEMES, POSES, TOWN_BILLBOARDS, seasonSticker } from '../www/js/data/stickers.js';
import { GROUND_HAMLET, hamletBox, HAMLET_LANES_Z } from '../www/js/data/town_ground.js';
import { TOWN_BILLBOARD_FILL } from '../www/js/data/town_billboard_fill.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'www/assets/img/stickers');
const man = JSON.parse(fs.readFileSync(path.join(DIR, 'stickers.json'), 'utf8')).items;

test('시트: Drive tripo-images-pass 파스텔 스티커 29장 중 중복 시트는 하나만(21장), 195 수채풍 없음', () => {
  const sheets = fs.readdirSync(path.join(ROOT, 'art/tripo_pass')).filter((f) => f.endsWith('.png')).sort();
  assert.deepEqual(sheets.map((f) => +f.match(/^tripo_(\d+)\.png$/)[1]), [110, 113, 131, 133, 134, 140, 147, 149, 151, 155, 157, 164, 165, 166, 169, 170, 176, 177, 184, 189, 192]);
  for (const n of [167, 171, 178, 179, 185, 186, 190, 191, 195]) assert.ok(!sheets.includes(`tripo_${n}.png`), `${n}: 중복 · 수채풍은 넣지 않음`);
  assert.deepEqual([...new Set(Object.values(man).map((v) => v.sheet))].sort((a, b) => a - b), sheets.map((f) => +f.match(/\d+/)[0]));
  for (const f of sheets) assert.ok(fs.statSync(path.join(ROOT, 'art/tripo_pass', f)).size < 10 * 1024 * 1024);
});

test('조각: 164장 · 소문자 snake_case · webp · 긴 변 320 이하 · 200 KB 이하', () => {
  const names = Object.keys(man);
  assert.equal(names.length, 164);
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)).sort();
  assert.deepEqual(files, [...names].sort(), '목록 = 파일');
  for (const n of names) {
    assert.match(n, /^[a-z][a-z0-9_]*$/);
    assert.ok(Math.max(man[n].w, man[n].h) <= 320 && fs.statSync(path.join(DIR, n + '.webp')).size < 200 * 1024, n);
  }
});

test('자리: 모든 조각이 자기 무리(group)의 자리에 하나 이상 — 빠진 것 0', () => {
  const used = {
    guest: CUSTOMERS.filter((c) => c.sticker && !c.sticker.includes('/')).map((c) => c.sticker), // 'guest_cats/…'(GPT 3차 손님)는 stickers.json 밖 → gpt_art3.test.mjs
    shop: SHOP_STICKERS.map((t) => t.name),
    season: Object.values(SEASON_STICKERS).map((t) => t.name),
    food: SIDE_SNACKS.filter((n) => man[n]?.group === 'food'), drink: SIDE_SNACKS.filter((n) => man[n]?.group === 'drink'),
    room: ROOM_THEMES.filter((t) => !t.dir).flatMap((t) => t.items.map((i) => i.name)), // dir 이 있는 테마(GPT 가구)는 이 목록 밖 → gpt_art2.test.mjs
    pose: POSES.map((p) => p.name),
    town: TOWN_BILLBOARDS.map(([n]) => n),
  };
  const all = Object.values(used).flat();
  for (const n of all) assert.ok(man[n], `${n}: 그림 있음`);
  for (const [g, list] of Object.entries(used)) for (const n of list) assert.equal(man[n].group, g, `${n}: ${g} 자리`);
  for (const n of FACE_FOODS) assert.ok(man[n] && !all.includes(n), `${n}: 얼굴 있는 빵 · 디저트는 어디에도 안 쓴다`);
  const missing = Object.keys(man).filter((n) => !all.includes(n) && !FACE_FOODS.includes(n));
  assert.deepEqual(missing, [], '자리 없는 조각');
  assert.equal(new Set(SIDE_SNACKS).size, SIDE_SNACKS.length);
  for (let m = 1; m <= 12; m++) assert.ok(seasonSticker(new Date(2026, m - 1, 15)), `${m}월 계절 장식`);
});

test('손님: 스티커 손님 37(바꾼 4 + 새 26 + GPT 3차 6 + 이웃 마롱) · 이름 겹침 없음 · 파츠 시트 손님과 id 다름 · 비밀 고양이는 맨 뒤', () => {
  const st = CUSTOMERS.filter((c) => c.sticker);
  assert.equal(st.length, 37);
  assert.deepEqual(st.filter((c) => c.sticker.startsWith('cats/')).map((c) => [c.id, c.sticker]), [['marong', 'cats/marong_4']]);
  assert.deepEqual(st.filter((c) => c.sticker.startsWith('guest_cats/')).map((c) => c.id), ['cat_baby', 'cat_student', 'cat_granny', 'cat_gentleman', 'cat_lady', 'cat_sporty']);
  assert.deepEqual(st.slice(0, 4).map((c) => c.id), ['bunny', 'puppy', 'chick', 'pig']);
  const ids = CUSTOMERS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const g of GUEST_SHEETS) assert.ok(!st.some((c) => c.id === g.id && !['bunny'].includes(c.id)), `${g.id}: 파츠 시트 손님과 따로`);
  const firstSecret = CUSTOMERS.findIndex((c) => c.secret);
  assert.ok(CUSTOMERS.slice(firstSecret).every((c) => c.secret));
  for (const c of st.slice(4)) assert.ok(typeof c.cond === 'function' && c.hint && c.body && c.accent, `${c.id}: 조건 · 귀띔 · 코드 그림 색`);
  assert.equal(new Set(CUSTOMERS.map((c) => c.name)).size, CUSTOMERS.length, '도감 이름 겹침 없음');
});

test('손님 그림: 도감 · 방문 손님은 모두 원화(스티커 · 고양이 그림) — 코드 그림 손님 0 · 뺀 곰은 id · 저장 기록 유지', () => {
  const code = CUSTOMERS.filter((c) => !c.sticker && !c.base).map((c) => c.id);
  assert.deepEqual(code, [], '스티커 원화도 고양이 그림도 없는 손님(캔버스 makeCritter 로만 나오는 손님)');
  for (const c of CUSTOMERS.filter((c) => c.sticker)) {
    const file = c.sticker.includes('/') ? `www/assets/img/${c.sticker}.webp` : `www/assets/img/stickers/${c.sticker}.webp`;
    assert.ok(fs.existsSync(new URL('../' + file, import.meta.url)), `${c.id}: ${file}`);
  }
  assert.ok(!CUSTOMERS.some((c) => c.id === 'bear'), '곰은 도감 · 방문 목록에 없다');
  assert.deepEqual(RETIRED_CUSTOMERS.map((c) => c.id), ['bear']);
  for (const r of RETIRED_CUSTOMERS) {
    assert.equal(CUSTOMER_BY_ID[r.id], r, `${r.id}: 예전 저장(S.dex.${r.id}) · 호출이 찾는 id 는 남긴다`);
    assert.ok(CUSTOMERS.includes(CUSTOMER_BY_ID[r.to]) && !CUSTOMER_BY_ID[r.to].cond, `${r.id} → ${r.to}: 처음부터 오는 손님으로 대신 온다`);
  }
});

test('가게 꾸미기: 스티커 17종 = 젤리 전용 +1% · 자리마다 하나 · 자리 이름이 다른 자리의 앞부분이 아님(산 것 판정 startsWith)', () => {
  const st = DECOR.filter((d) => d.sticker);
  assert.equal(st.length, 17);
  for (const d of st) assert.ok(d.gems > 0 && !d.cost && d.bonus === 0 && d.id === d.slot + '1');
  const slots = [...new Set(DECOR.map((d) => d.slot))];
  for (const s of slots) assert.deepEqual(DECOR.filter((d) => d.id.startsWith(s)).map((d) => d.slot).filter((x) => x !== s), [], `${s}: 다른 자리 id 와 안 겹침`);
  for (const t of SHOP_STICKERS) assert.ok(t.x > 0 && t.x < 1280 && t.y > t.h && t.y <= 720 && ['wall', 'floor', 'flat'].includes(t.layer), t.name);
});

test('마을 빌보드: 38장 · 이웃 동네 띠 남쪽 끝(z 16.5 ~ 22) · 이웃 동네 모형과 안 겹침 · 띄움은 달 · 별만', () => {
  assert.equal(TOWN_BILLBOARDS.length, 38);
  const boxes = GROUND_HAMLET.map(hamletBox);
  for (const [n, x, z, h, lift = 0] of TOWN_BILLBOARDS) {
    const w = (h * man[n].w) / man[n].h;
    assert.ok(Math.abs(x) - w / 2 >= 37.5 && Math.abs(x) + w / 2 <= 67.5 && z >= 16.5 && z <= 22, `${n} (${x}, ${z})`);
    assert.ok(!boxes.some((b) => x + w / 2 > b[0] && x - w / 2 < b[2] && z > b[1] - 0.3 && z < b[3] + 0.3), `${n}: 이웃 동네 모형과 겹침`);
    assert.equal(lift > 0, /moon|star/.test(n), `${n}: 띄움`);
  }
  // 같은 줄(z)에서 판끼리 안 겹침
  const rows = {};
  for (const [n, x, z, h, lift = 0] of TOWN_BILLBOARDS) if (!lift) (rows[z + ':' + Math.sign(x)] ??= []).push([x - (h * man[n].w) / man[n].h / 2, x + (h * man[n].w) / man[n].h / 2, n]);
  for (const r of Object.values(rows)) { r.sort((a, b) => a[0] - b[0]); for (let i = 1; i < r.length; i++) assert.ok(r[i][0] >= r[i - 1][1], `${r[i - 1][2]} ↔ ${r[i][2]}`); }
});

test('마을 빈 밭 채움 빌보드: 테마 맞는 나무 · 꽃 · 거리 소품만 · 이웃 동네 띠 안 · 흙길 비킴 · 55° 화면에서 모형 · 남쪽 줄 · 서로를 안 가림', () => {
  const SH = 1 / Math.tan((55 * Math.PI) / 180), KINDS = new Set(['cherry_blossom_tree', 'twin_trees', 'apple_tree', 'bamboo', 'sunflower_bed', 'picket_fence', 'park_bench', 'cat_street_lamp', 'red_mailbox', 'wood_sign']);
  assert.ok(TOWN_BILLBOARD_FILL.length >= 150, `채움 ${TOWN_BILLBOARD_FILL.length}장`);
  const east = TOWN_BILLBOARD_FILL.filter(([, x]) => x > 0).length; assert.ok(east >= 60 && TOWN_BILLBOARD_FILL.length - east >= 60, '동 · 서 고르게');
  const trees = TOWN_BILLBOARD_FILL.filter(([n]) => /tree|bamboo|sunflower/.test(n)).length; assert.ok(trees / TOWN_BILLBOARD_FILL.length >= 0.6, `나무 · 꽃이 대부분 (${trees})`);
  const sb = (x, z, w, d, h) => [x - w / 2, z - d / 2 - h * SH, x + w / 2, z + d / 2];
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const others = [...GROUND_HAMLET.map((r) => { const b = hamletBox(r); return sb((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1], b[5]); }),
    ...TOWN_BILLBOARDS.filter((r) => !r[4]).map(([n, x, z, h]) => sb(x, z, (h * man[n].w) / man[n].h, 0.4, h))];
  const mine = [];
  for (const [n, x, z, h] of TOWN_BILLBOARD_FILL) {
    assert.ok(KINDS.has(n) && man[n]?.group === 'town', `${n}: 테마 맞는 마을 스티커`);
    const w = (h * man[n].w) / man[n].h, b = sb(x, z, w, 0.4, h);
    assert.ok(Math.abs(x) - w / 2 >= 37.5 && Math.abs(x) + w / 2 <= 67.5 && z >= -21 && z <= 16, `${n} (${x}, ${z}) 띠 안`);
    assert.ok(!HAMLET_LANES_Z.some((lz) => Math.abs(z - lz) < 0.7), `${n} (${x}, ${z}): 흙길 위`);
    assert.ok(!others.some((o) => hit(b, o)), `${n} (${x}, ${z}): 이웃 동네 모형 · 남쪽 빌보드와 겹치거나 가림`);
    assert.ok(!mine.some((o) => hit(b, o)), `${n} (${x}, ${z}): 채움 빌보드끼리 가림`);
    mine.push(b);
  }
});

test('교감: 방 테마 5(호감도 1 ~ 5, 5 = 12-16 GPT 가구 \'빵집 카페\') · 포즈 12(쓰다듬기 횟수 순)', () => {
  assert.deepEqual(ROOM_THEMES.map((t) => t.lv), [1, 2, 3, 4, 5]);
  for (const t of ROOM_THEMES) for (const i of t.items) assert.ok(i.x >= 0 && i.x <= 1 && i.y > i.h && i.y <= 1, `${t.id} ${i.name}`);
  assert.equal(POSES.length, 12); assert.equal(POSES[0].pets, 0);
  for (let i = 1; i < POSES.length; i++) assert.ok(POSES[i].pets > POSES[i - 1].pets);
});

test('손님 그림이 보는 쪽(face)이 그림과 맞다 — 틀리면 가게 · 마을에서 뒷걸음질한다', () => {
  // 30장 모두 눈으로 확인한 값(12-15 영상 · 12-16 '아직도 일부 동물이 반대를 보고 걸어온다'): 머리 · 코 · 부리 쪽, 정면이면 꼬리 반대쪽
  const left = ['chef_cat_orange', 'chef_cat_white', 'chef_cat_black', 'chef_cat_calico', 'brown_cat_gingham', 'white_cat_bow', 'siamese_cat', 'odd_eye_white_cat',
    'fluffy_cream_cat', 'ginger_cat_whisk', 'grey_cat_bowtie', 'bengal_cat_croissant', 'silver_tabby_cookie', 'persian_white', 'ragdoll_grey', 'longhair_tabby',
    'puppy', 'chick', 'squirrel', 'duckling'];
  const right = ['tabby_cat_grey', 'cream_cat_apron', 'tuxedo_cat', 'fold_cat_pretzel', 'blue_bicolor_cat', 'bunny', 'piglet', 'hamster', 'chipmunk', 'penguin'];
  for (const n of left) assert.equal(man[n].face, -1, `${n} 은 왼쪽을 본다`);
  for (const n of right) assert.equal(man[n].face, 1, `${n} 은 오른쪽을 본다`);
  const guests = Object.keys(man).filter((n) => man[n].group === 'guest');
  assert.deepEqual([...left, ...right].sort(), guests.sort(), '손님 그림은 모두 눈으로 본 값이 있다(새 그림은 tools/slice_stickers.py FACE 에 더한다)');
});
