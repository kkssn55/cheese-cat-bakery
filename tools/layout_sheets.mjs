#!/usr/bin/env node
// 레이아웃 전용 시트. 좌표는 art/gpt/layout/*.png, 시작 포함 · 끝 제외.
// node tools/layout_sheets.mjs 로 내보내고 --check 로 파일·크기·원본 누락을 확인한다.
import sharp from 'sharp';
import { sheets } from './layout_sources.mjs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const atlas = path.join(root, 'art/gpt/layout');
const out = path.join(root, 'www/assets/img');
// 원본의 손그림 선과 장식을 유지한다. 바깥의 거의 투명한 먼지와 본문의 반투명 잡음만 정리한다.
async function crop(file, [x, y, right, bottom], w, h, guides) {
  const piece = (start, end, height) => sharp(file)
    .extract({ left: x, top: start, width: right - x, height: end - start })
    .resize(w, height, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  let data;
  if (guides) {
    const [a, b] = guides;
    const top = Math.round((a - y) * w / (right - x));
    const foot = Math.round((bottom - b) * w / (right - x));
    // 짧게 자른 가운데 종이만 세로로 늘려도 리본과 모서리의 비율은 유지된다.
    data = Buffer.concat(await Promise.all([
      piece(y, a, top), piece(a, b, h - top - foot), piece(b, bottom, foot),
    ]));
  } else data = await piece(y, bottom, h);
  assert.equal(data.length, w * h * 4);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 15) data[i] = 0;
    if (data[i] > 245) data[i] = 255;
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } });
}

const check = process.argv.includes('--check');
const written = new Set();
let bytes = 0;
for (const [key, entries] of Object.entries(sheets)) {
  const source = path.join(atlas, key + '.png');
  for (const [name, w, h, box, guides] of entries) {
    const target = path.join(out, 'interface', name + '.webp');
    assert(!written.has(target), name + ' 중복');
    const image = await crop(source, box, w, h, guides);
    const encoded = await image.webp({ quality: 89, alphaQuality: 95, effort: 5 }).toBuffer();
    if (check) {
      const current = await readFile(target);
      const meta = await sharp(current).metadata();
      assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [w, h, true], name + ' 크기·투명도');
      assert(encoded.equals(current), name + ' 원본과 배포본 불일치');
    } else {
      await writeFile(target + '.new', encoded);
      await rename(target + '.new', target);
    }
    written.add(target);
    bytes += encoded.length;
  }
}
console.log(`레이아웃 전용 시트 ${Object.keys(sheets).length}장 · ${written.size}개 · ${bytes}바이트 · ${check ? '일치' : '내보냄'}`);
