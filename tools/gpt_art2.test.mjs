// GPT 에셋 2차(12-16) 반입 검사: 쓰는 자리마다 그림이 있고, 뽑기 기계 그림은 게임에 들어가지 않는다(AGENTS.md 뽑기 없음)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DESSERTS, DESSERT_DIR, MATCH_PAIRS, titleSeason } from '../www/js/data/gpt_art2.js';
import { ROOM_THEMES } from '../www/js/data/stickers.js';
import { HELPERS } from '../www/js/data/meta.js';
import { BREADS } from '../www/js/data/breads.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'www');
const size = (rel) => fs.statSync(path.join(WWW, rel)).size;

test('원본 8장은 art/gpt 에, 각 10 MB 미만', () => {
  for (const n of ['bg_interior', 'bg_town_square', 'sheet_staff_cats', 'sheet_desserts', 'sheet_furniture', 'season_christmas', 'bg_capsule_machine', 'friend_visit']) {
    const f = path.join(ROOT, 'art/gpt', n + '.webp');
    assert.ok(fs.existsSync(f) && fs.statSync(f).size < 10 * 1024 * 1024, n);
  }
});

test('배경 4장 · 치즈 셰프: 게임 에셋이 있고 300 KB 이하', () => {
  for (const f of ['ui/interior', 'ui/town_square', 'ui/title_xmas', 'ui/friend_visit', 'cats/chef_cheese']) assert.ok(size(`assets/img/${f}.webp`) < 300 * 1024, f);
});

test('디저트 12종: 그림 있음 · 이름 겹침 없음 · 짝 맞추기는 빵 종류 수와 같은 6짝', () => {
  assert.equal(DESSERTS.length, 12);
  assert.equal(new Set(DESSERTS.map((d) => d.id)).size, 12);
  for (const d of DESSERTS) assert.ok(size(DESSERT_DIR + d.id + '.webp') < 40 * 1024, d.id);
  assert.equal(MATCH_PAIRS, BREADS.length, '짝 수가 같아 점수식이 바뀌지 않는다');
});

test('교감 방 \'빵집 카페\': 가구 8종 그림 · 무대 안 자리 · 다른 테마와 이름 안 겹침', () => {
  const cafe = ROOM_THEMES.find((t) => t.id === 'cafe');
  assert.ok(cafe && cafe.dir === 'furniture' && cafe.lv > Math.max(...ROOM_THEMES.filter((t) => t !== cafe).map((t) => t.lv)) - 1);
  assert.deepEqual(cafe.items.map((i) => i.name).sort(), ['brick_oven', 'dessert_counter', 'flower_pot', 'gingham_chair', 'jam_shelf', 'pastry_case', 'pendant_lamp', 'round_table']);
  for (const it of cafe.items) {
    assert.ok(size(`assets/img/furniture/${it.name}.webp`) < 60 * 1024, it.name);
    assert.ok(it.x > 0 && it.x < 1 && it.y > it.h && it.y <= 1, it.name);
  }
});

test('알바생 손그림: 그림이 있는 알바생은 보는 쪽(face ±1)을 갖고, 그림이 없는 둘은 퍼펫 그대로', () => {
  const art = HELPERS.filter((d) => d.art);
  assert.deepEqual(art.map((d) => d.id).sort(), ['berry', 'latte', 'mocha']);
  for (const d of art) { assert.ok(d.face === 1 || d.face === -1, d.id); assert.ok(size(`assets/img/cats/${d.art}.webp`) < 60 * 1024, d.art); }
  for (const d of HELPERS.filter((x) => !x.art)) assert.ok(d.base && d.tint, d.id);
});

test('타이틀 시즌: 12월만 크리스마스', () => {
  for (let m = 0; m < 12; m++) assert.equal(titleSeason(new Date(2026, m, 15)), ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'halloween', 'autumn', 'xmas'][m]); // 3차 봄 · 4차 겨울 · 여름 · 가을 · 할로윈
});

test('뽑기 기계 그림은 게임(www)에 없다 — 뽑기 없음(AGENTS.md 10)', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const files = walk(WWW).filter((f) => !f.includes('node_modules'));
  assert.ok(!files.some((f) => /capsule|gacha/i.test(path.basename(f))), '파일');
  for (const f of files.filter((f) => /\.(js|css|html)$/.test(f))) assert.ok(!/capsule_machine|gacha/i.test(fs.readFileSync(f, 'utf8')), path.relative(ROOT, f));
});
