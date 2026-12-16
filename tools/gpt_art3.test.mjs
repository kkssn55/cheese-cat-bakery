// GPT 에셋 3차(12-16) 반입 검사: 손님 6 · 치즈 포즈 8 · 재료 12 · UI 아이콘 12 · 봄 타이틀 · 밤 실내 · 게임 방법 3컷 · 로딩 치즈
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUSTOMERS } from '../www/js/data/customers.js';
import { titleSeason } from '../www/js/data/gpt_art2.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'www');
const has = (rel, kb) => fs.existsSync(path.join(WWW, rel)) && fs.statSync(path.join(WWW, rel)).size < kb * 1024;
const src = (rel) => fs.readFileSync(path.join(WWW, rel), 'utf8');

test('원본 8장은 art/gpt 에, 각 10 MB 미만', () => {
  for (const n of ['sheet_guest_cats', 'sheet_cheese_poses', 'sheet_ingredients', 'sheet_ui_icons', 'season_spring', 'bg_interior_night', 'tutorial_steps', 'loading_cheese']) {
    const f = path.join(ROOT, 'art/gpt', n + '.webp');
    assert.ok(fs.existsSync(f) && fs.statSync(f).size < 10 * 1024 * 1024, n);
  }
});

test('새 손님 6: assets/img/guests 그림 · 조건 · 귀띔 · 비밀 고양이보다 앞', () => {
  const g = CUSTOMERS.filter((c) => c.sticker?.startsWith('guest_cats/'));
  assert.equal(g.length, 6);
  const firstSecret = CUSTOMERS.findIndex((c) => c.secret);
  for (const c of g) {
    assert.ok(has(`assets/img/${c.sticker}.webp`, 60), c.id);
    assert.ok(typeof c.cond === 'function' && c.hint && c.body && c.accent, c.id);
    assert.ok(CUSTOMERS.indexOf(c) < firstSecret, c.id);
  }
  assert.match(src('js/game/stickers.js'), /name\.includes\('\/'\) \? 'assets\/img\/'/);
});

test('치즈 포즈 8 · 재료 12 · 아이콘 12 · 게임 방법 3 · 로딩 치즈: 그림 있음', () => {
  for (const p of ['idle', 'run', 'oven', 'serve', 'surprise', 'joy', 'sleepy', 'wave']) assert.ok(has(`assets/img/cheese/pose_${p}.webp`, 60), p);
  for (const i of ['flour', 'milk', 'egg', 'butter', 'strawberry', 'chocolate', 'sugar', 'honey', 'cheese', 'cream', 'vanilla', 'nuts']) assert.ok(has(`assets/img/ingredients/${i}.webp`, 30), i);
  for (const i of ['coin', 'heart', 'star', 'gear', 'mail', 'home', 'bag', 'calendar', 'bell', 'search', 'check', 'gift']) assert.ok(has(`assets/img/icons/${i}.webp`, 20), i);
  for (const n of [1, 2, 3]) assert.ok(has(`assets/img/ui/tutorial_${n}.webp`, 80), 'tutorial ' + n);
  for (const n of ['ui/title_spring', 'ui/interior_night']) assert.ok(has(`assets/img/${n}.webp`, 300), n);
  assert.ok(has('assets/img/cheese/loading.webp', 60));
  assert.match(src('index.html'), /class="ld-cat" src="assets\/img\/cheese\/loading\.webp"/);
});

test('쓰는 자리: 메뉴 아이콘 그림이 다 있음 · 창 머리 포즈 4곳 · 봄 타이틀 3–5월', async () => {
  const art = src('js/ui/art_ui.js');
  const icons = [...art.matchAll(/'btn-[a-z-]+': '([a-z]+)'/g)].map((m) => m[1]);
  assert.ok(icons.length >= 10);
  for (const i of icons) assert.ok(has(`assets/img/icons/${i}.webp`, 20), i);
  const uses = ['js/ui/ui.js', 'js/ui/minigames.js', 'js/ui/social_ui.js'].map(src).join('\n');
  assert.deepEqual([...uses.matchAll(/cheesePose\('([a-z]+)'/g)].map((m) => m[1]).sort(), ['joy', 'run', 'serve', 'wave']);
  for (const m of [2, 3, 4]) assert.equal(titleSeason(new Date(2027, m, 1)), 'spring');
  assert.match(src('css/art.css'), /#title\.spring \.title-bg \{ background-image: url\('\.\.\/assets\/img\/ui\/title_spring\.webp'\)/);
  assert.match(src('js/ui/social_ui.js'), /dayState\(\)\.isNight && img\.interior_night/);
});
