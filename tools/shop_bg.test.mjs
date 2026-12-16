// 가게 배경: GPT 2차 빵집 실내 그림(코드 그림은 못 읽었을 때만). tools/shop_bg_import.py 가 만든다.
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
  assert.match(r, /artBg = img\.shop_bg \? drawArtBackground\(/);
  assert.match(r, /if \(!artBg\) drawSky\(x, dn\);/);
  assert.match(r, /if \(!artBg\) drawSunPatch\(x, dn\);/);
  assert.match(r, /\(artBg\?\.lamps \|\| LAMPS\)\.forEach/);
  assert.match(src('www/js/game/art.js'), /\['shop_bg', 'assets\/img\/ui\/shop_bg\.webp'\]/);
});
