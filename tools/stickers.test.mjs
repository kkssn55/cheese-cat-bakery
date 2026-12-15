// Tripo 이미지 합격본(파스텔 스티커) 반입 검사: 시트 21장(중복 · 수채풍 제외) → 164조각, 조각마다 쓰는 자리가 있다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUSTOMERS } from '../www/js/data/customers.js';
import { GUEST_SHEETS } from '../www/js/data/guest_sheets.js';
import { DECOR } from '../www/js/data/decor.js';
import { SHOP_STICKERS, SEASON_STICKERS, SIDE_SNACKS, ROOM_THEMES, POSES, TOWN_BILLBOARDS, seasonSticker } from '../www/js/data/stickers.js';
import { GROUND_HAMLET, hamletBox } from '../www/js/data/town_ground.js';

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
    guest: CUSTOMERS.filter((c) => c.sticker).map((c) => c.sticker),
    shop: SHOP_STICKERS.map((t) => t.name),
    season: Object.values(SEASON_STICKERS).map((t) => t.name),
    food: SIDE_SNACKS.filter((n) => man[n]?.group === 'food'), drink: SIDE_SNACKS.filter((n) => man[n]?.group === 'drink'),
    room: ROOM_THEMES.flatMap((t) => t.items.map((i) => i.name)),
    pose: POSES.map((p) => p.name),
    town: TOWN_BILLBOARDS.map(([n]) => n),
  };
  const all = Object.values(used).flat();
  for (const n of all) assert.ok(man[n], `${n}: 그림 있음`);
  for (const [g, list] of Object.entries(used)) for (const n of list) assert.equal(man[n].group, g, `${n}: ${g} 자리`);
  const missing = Object.keys(man).filter((n) => !all.includes(n));
  assert.deepEqual(missing, [], '자리 없는 조각');
  assert.equal(new Set(SIDE_SNACKS).size, SIDE_SNACKS.length);
  for (let m = 1; m <= 12; m++) assert.ok(seasonSticker(new Date(2026, m - 1, 15)), `${m}월 계절 장식`);
});

test('손님: 스티커 손님 30(바꾼 4 + 새 26) · 이름 겹침 없음 · 파츠 시트 손님과 id 다름 · 비밀 고양이는 맨 뒤', () => {
  const st = CUSTOMERS.filter((c) => c.sticker);
  assert.equal(st.length, 30);
  assert.deepEqual(st.slice(0, 4).map((c) => c.id), ['bunny', 'puppy', 'chick', 'pig']);
  const ids = CUSTOMERS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const g of GUEST_SHEETS) assert.ok(!st.some((c) => c.id === g.id && !['bunny'].includes(c.id)), `${g.id}: 파츠 시트 손님과 따로`);
  const firstSecret = CUSTOMERS.findIndex((c) => c.secret);
  assert.ok(CUSTOMERS.slice(firstSecret).every((c) => c.secret));
  for (const c of st.slice(4)) assert.ok(typeof c.cond === 'function' && c.hint && c.body && c.accent, `${c.id}: 조건 · 귀띔 · 코드 그림 색`);
  assert.equal(new Set(CUSTOMERS.map((c) => c.name)).size, CUSTOMERS.length, '도감 이름 겹침 없음');
});

test('가게 꾸미기: 스티커 17종 = 젤리 전용 +1% · 자리마다 하나 · 자리 이름이 다른 자리의 앞부분이 아님(산 것 판정 startsWith)', () => {
  const st = DECOR.filter((d) => d.sticker);
  assert.equal(st.length, 17);
  for (const d of st) assert.ok(d.gems > 0 && !d.cost && d.bonus === 0.01 && d.id === d.slot + '1');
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

test('교감: 방 테마 4(호감도 1 ~ 4) · 포즈 12(쓰다듬기 횟수 순)', () => {
  assert.deepEqual(ROOM_THEMES.map((t) => t.lv), [1, 2, 3, 4]);
  for (const t of ROOM_THEMES) for (const i of t.items) assert.ok(i.x >= 0 && i.x <= 1 && i.y > i.h && i.y <= 1, `${t.id} ${i.name}`);
  assert.equal(POSES.length, 12); assert.equal(POSES[0].pets, 0);
  for (let i = 1; i < POSES.length; i++) assert.ok(POSES[i].pets > POSES[i - 1].pets);
});
