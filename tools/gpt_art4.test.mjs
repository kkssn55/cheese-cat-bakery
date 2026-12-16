// GPT 에셋 4차(12-16) 기능 화면 반입 검사: 계절 타이틀 · 마롱 · 오븐 러시 · 상점 머리 그림 · 밤 광장
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { titleSeason, TITLE_SEASONS, SEASON_BY_MONTH } from '../www/js/data/gpt_art2.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'www');
const has = (rel, kb) => fs.existsSync(path.join(WWW, rel)) && fs.statSync(path.join(WWW, rel)).size < kb * 1024;
const css = fs.readFileSync(path.join(WWW, 'css/art.css'), 'utf8');

test('원본 9장은 art/gpt 에, 각 10 MB 미만', () => {
  for (const n of ['season_summer', 'season_halloween', 'season_autumn', 'season_winter', 'sheet_marong', 'bg_oven_rush', 'banner_season_pass', 'banner_jelly_shop', 'bg_night_square']) {
    const f = path.join(ROOT, 'art/gpt', n + '.webp');
    assert.ok(fs.existsSync(f) && fs.statSync(f).size < 10 * 1024 * 1024, n);
  }
});

test('타이틀: 12달 모두 시즌이 있고, 시즌마다 그림 · CSS 가 있다', () => {
  assert.equal(SEASON_BY_MONTH.length, 12);
  assert.deepEqual(TITLE_SEASONS.sort(), ['autumn', 'halloween', 'spring', 'summer', 'winter', 'xmas']);
  assert.equal(titleSeason(new Date(2027, 9, 31)), 'halloween');
  for (const s of TITLE_SEASONS) {
    assert.ok(has(`assets/img/ui/title_${s}.webp`, 300), s);
    assert.ok(css.includes(`#title.${s} .title-bg { background-image: url('../assets/img/ui/title_${s}.webp'); }`), s);
  }
});

test('마롱 4 · 오븐 러시 · 상점 · 밤 광장: 그림 있음 · 쓰는 자리', () => {
  for (let i = 1; i <= 4; i++) assert.ok(has(`assets/img/cats/marong_${i}.webp`, 60), 'marong ' + i);
  for (const n of ['oven_rush', 'season_pass', 'jelly_shop', 'town_square_night']) assert.ok(has(`assets/img/ui/${n}.webp`, 300), n);
  assert.match(css, /\.rival-line::before \{[^}]*marong_1\.webp/);
  assert.match(css, /:is\(\.rush-modal, \.rush-intro\) \.modal \{[^}]*oven_rush\.webp/);
  assert.match(css, /\.town-loading\.night \{ background-image: url\('\.\.\/assets\/img\/ui\/town_square_night\.webp'\)/);
  const meta = fs.readFileSync(path.join(WWW, 'js/ui/meta_ui.js'), 'utf8');
  assert.match(meta, /id: 'jelly-banner', src: 'assets\/img\/ui\/jelly_shop\.webp'/);
  assert.match(meta, /id: 'pass-banner', src: 'assets\/img\/ui\/season_pass\.webp'/);
  // 공유 카드 레인 파일은 건드리지 않는다
  assert.ok(!fs.readFileSync(path.join(WWW, 'js/ui/rival_ui.js'), 'utf8').includes('marong_'));
});
