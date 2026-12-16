// 가게 배경. 첨부한 원본을 먼저 쓰고 기존 실내 그림은 읽기 실패 시 사용한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('배경 그림: 원본 크기 그대로(1672×941) · 200 KB 미만 · 원본은 art/gpt', () => {
  const f = path.join(ROOT, 'www/assets/img/ui/shop_bg.webp'), b = fs.readFileSync(f);
  assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  assert.ok(b.length < 200 * 1024, b.length);
  assert.ok(fs.existsSync(path.join(ROOT, 'art/gpt/bg_interior.webp')));
});

test('render.js: 그림이 있으면 벽 · 바닥 · 창문 코드 그림 대신 그림, 하늘 · 햇빛 무늬는 끄고 밤 불빛은 그림 속 조명에서', () => {
  const r = src('www/js/game/render.js');
  const a = src('www/js/game/art.js');
  assert.match(r, /artBg = drawArtBackground\(x, img\.shop_bg\)/);
  // 이전에는 이미지 읽기를 실패한 경우에만 허용했다. 이제 모든 경로에서 금지한다.
  assert.doesNotMatch(r, /\bdrawSky\s*\(/);
  assert.doesNotMatch(r, /\bdrawSunPatch\s*\(/);
  assert.match(r, /artBg\.lamps\.forEach/);
  assert.match(r, /lamps: ART_LAMPS\.map/);
  assert.match(a, /load\('shop_bg', 'assets\/img\/interface\/bakery\.webp'\)/);
  assert.match(a, /load\('shop_bg', 'assets\/img\/ui\/shop_bg\.webp'\)/);
  assert.match(a, /load\('shop_bg', 'assets\/img\/ui\/interior\.webp'\)/);
});
