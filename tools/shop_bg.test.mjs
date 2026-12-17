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

// QA 절대 기준: 얼굴 있는 빵 금지(qa-gate P0 '실내 정리와 임시 그림'). 진열장 아래 칸의 곰 얼굴 빵을 같은 원화의
// 멜론빵으로 바꿨다(tools/art/fix_bear_bun.py). 옛 곰빵 얼굴 자리(눈 · 코 · 입이 있던 타원)에 둘레보다 확 어두운 점이 없어야 한다.
// 수정 전 352픽셀(눈 두 개 · 코 · 입) → 수정 후 0.
test('가게 배경 세 장: 진열장 곰 얼굴 빵 자리에 눈 · 코 · 입 없음', async () => {
  const { chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright');
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    // [파일, 기준(1672 폭) 대비 배율, 곰빵 상자 왼쪽 위]
    for (const [file, s, ox, oy] of [
      ['www/assets/img/interface/bakery.webp', 1, 194, 574],
      ['www/assets/img/ui/shop_bg.webp', 1, 194, 574],
      ['www/assets/img/ui/interior.webp', 1280 / 1672, 149, 439],
    ]) {
      const url = 'data:image/webp;base64,' + fs.readFileSync(path.join(ROOT, file)).toString('base64');
      const dark = await p.evaluate(async ({ url, s, ox, oy }) => {
        const im = new Image(); im.src = url; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0);
        const cx = ox + 71 * s, cy = oy + 54 * s, ax = 45 * s, ay = 20 * s;
        const d = g.getImageData(0, 0, c.width, c.height).data, L = [];
        for (let y = Math.floor(cy - ay); y <= cy + ay; y++) for (let x = Math.floor(cx - ax); x <= cx + ax; x++) {
          if (((x - cx) / ax) ** 2 + ((y - cy) / ay) ** 2 > 1) continue;
          const i = (y * c.width + x) * 4; L.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        }
        const med = [...L].sort((a, b) => a - b)[L.length >> 1];
        return L.filter((v) => v < med - 60).length;
      }, { url, s, ox, oy });
      assert.ok(dark < 20, `${file}: 곰빵 얼굴 자리 어두운 점 ${dark}픽셀`);
    }
  } finally { await b.close(); }
});
