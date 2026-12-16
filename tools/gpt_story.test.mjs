// 이야기 앨범(GPT 에셋 4–17차 장면 · 카드 · 스티커 시트) 반입 · 해금 검사
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENES, STORY_CARDS, STICKER_SHEETS, STORY_ALL, STORY_COVER, checkStory, storyOpen, storyCount } from '../www/js/data/story.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'www');
const DIR = path.join(WWW, 'assets/img/story');
const fresh = (o = {}) => ({ stats: { visits: 0 }, cat: { level: 1 }, shopLv: 1, staff: { milk: false }, ...o });

test('173장 + 표지: 장면 104 · 카드 40 · 스티커 29, id 가 겹치지 않는다', () => {
  assert.equal(SCENES.length, 104); assert.equal(STORY_CARDS.length, 40); assert.equal(STICKER_SHEETS.length, 29);
  assert.equal(new Set(STORY_ALL.map((it) => it.kind + it.id)).size, 173);
  assert.equal(SCENES.at(-1).id, 'ending');
});

test('그림 파일: 목록과 폴더가 같고(AVIF 만), 한 장 120 KB · 합계 5 MB 미만, 원본은 art/gpt/story 에', () => {
  assert.deepEqual(fs.readdirSync(DIR).filter((f) => !/\.(avif|json)$/.test(f)), [], '예전 WebP 가 남지 않는다');
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.avif')).sort();
  const want = [...STORY_ALL.map((it) => path.basename(it.src)), path.basename(STORY_COVER)].sort();
  assert.deepEqual(files, want);
  const sizes = files.map((f) => fs.statSync(path.join(DIR, f)).size);
  assert.ok(Math.max(...sizes) < 120 * 1024, 'max ' + Math.max(...sizes));
  assert.ok(sizes.reduce((a, b) => a + b) < 5 * 1024 * 1024, '앱 용량: 합계 ' + sizes.reduce((a, b) => a + b));
  for (const f of files) assert.equal(fs.readFileSync(path.join(DIR, f)).subarray(4, 12).toString(), 'ftypavif', f);
  const json = JSON.parse(fs.readFileSync(path.join(DIR, 'story.json'), 'utf8'));
  assert.equal(Object.keys(json).length, files.length);
  for (const f of files) {
    const o = path.join(ROOT, 'art/gpt/story', f.replace(/\.avif$/, '.webp'));
    assert.ok(fs.existsSync(o) && fs.statSync(o).size < 10 * 1024 * 1024, f);
  }
});

test('스티커 시트만 투명 바탕(AVIF 알파 보조 이미지), 장면 · 카드는 불투명', () => {
  const alpha = (f) => fs.readFileSync(path.join(DIR, f)).includes('auxiliary:alpha');
  for (const s of STICKER_SHEETS) assert.ok(alpha(path.basename(s.src)), s.id);
  for (const s of [...SCENES, ...STORY_CARDS]) assert.ok(!alpha(path.basename(s.src)), s.id);
});

test('처음엔 닫혀 있고, 손님 수만큼 장면 · 스티커가 차례로 열린다', () => {
  const S = fresh();
  checkStory(S, new Date(2027, 5, 1));
  assert.equal(storyCount(S), 0);
  S.stats.visits = 15; checkStory(S, new Date(2027, 5, 1));
  assert.ok(storyOpen(S, SCENES[0]) && !storyOpen(S, SCENES[1]));
  assert.ok(storyOpen(S, STICKER_SHEETS[0]) && !storyOpen(S, STICKER_SHEETS[1]));
  assert.ok(storyOpen(S, STORY_CARDS.find((c) => c.id === 'opening')));
  S.stats.visits = 99999; checkStory(S, new Date(2027, 5, 1));
  assert.ok([...SCENES, ...STICKER_SHEETS].every((it) => storyOpen(S, it)));
});

test('명절 카드는 그 달에 열리고, 달이 지나도 남는다', () => {
  const S = fresh();
  const xmas = STORY_CARDS.find((c) => c.id === 'xmas'), chuseok = STORY_CARDS.find((c) => c.id === 'chuseok');
  checkStory(S, new Date(2027, 10, 30)); assert.ok(!storyOpen(S, xmas));
  checkStory(S, new Date(2027, 11, 24)); assert.ok(storyOpen(S, xmas)); assert.ok(!storyOpen(S, chuseok));
  checkStory(S, new Date(2028, 2, 1)); assert.ok(storyOpen(S, xmas));
  assert.deepEqual(checkStory(S, new Date(2028, 2, 1)), [], '이미 열린 것은 다시 알리지 않는다');
});

test('인생 카드: 호감도 · 가게 단계 · 직원 · 날짜로 열린다', () => {
  const S = fresh({ cat: { level: 10 }, shopLv: 3, staff: { milk: true, calico: true }, createdAt: new Date(2027, 3, 1).getTime() });
  checkStory(S, new Date(2027, 3, 20));
  assert.ok(!storyOpen(S, STORY_CARDS.find((c) => c.id === 'birthday')), '가게 생일은 30일 뒤');
  checkStory(S, new Date(2027, 5, 1));
  for (const id of ['moving', 'job', 'interview', 'birthday', 'entrance', 'graduation', 'promotion', 'wedding', 'birth']) assert.ok(storyOpen(S, STORY_CARDS.find((c) => c.id === id)), id);
});

test('앨범 탭 · 저장 · 다른 레인', () => {
  const ui = fs.readFileSync(path.join(WWW, 'js/ui/ui.js'), 'utf8');
  assert.ok(ui.includes("openCards('story')") && ui.includes('storyAlbum()'));
  assert.ok(/IntersectionObserver/.test(ui) && /'data-src': it.src/.test(ui) && /onerror: noStoryArt/.test(ui), '스크롤 상자 기준 지연 로딩 · 못 읽으면 빈 칸');
  assert.ok(fs.readFileSync(path.join(WWW, 'js/game/world.js'), 'utf8').includes('checkStory(S)'));
  assert.ok(!fs.readFileSync(path.join(WWW, 'js/core/state.js'), 'utf8').includes('story'), 'S.story 는 data/story.js 가 필요할 때 만든다(핫스팟 state.js 는 그대로)');
  const story = fs.readFileSync(path.join(WWW, 'js/data/story.js'), 'utf8');
  assert.ok(!/mycat|share_card|openShareCard/.test(story));
});
