// UI 교체 배치 1. 정량 검사는 눈으로 확인할 640/852 원본과 함께 남긴다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { sheets } from './layout_sources.mjs';

// 인쇄 영역은 시트 안에서 글자와 가격을 놓는 곳이다. 스티치와 모서리, 아이콘은 영역 밖이다.
function paperRegions(name) {
  if (['gold', 'heart', 'jelly'].includes(name)) return [[.36,.27,.74,.72]];
  if (name.startsWith('card_')) return [[.14,.21,.86,.69], [.34,.795,.76,.89]];
  if (name.startsWith('button_')) return [[.16,.48,.84,.80]];
  if (name.startsWith('tab')) return [[.16,.29,.84,.77]];
  if (name === 'tray') return [[.12,.19,.88,.74]];
  if (name === 'rank_row') return [[.15,.30,.85,.84]];
  return [[.08,.165,.92,.84]];
}

// ① 따뜻한 파스텔 ② 깨끗한 인쇄면 ③ 장식 절제.
// 색을 지시하는 수치는 원화 감수의 보조 경보다. 픽셀 검사가 손그림의 인상까지 판정하지 않는다.
export async function checkLayoutPaper(root) {
  const values = [];
  for (const [sheet, entries] of Object.entries(sheets)) {
    assert(fs.existsSync(path.join(root, 'art/gpt/layout', sheet + '.png')), sheet + ' 원본 시트');
    for (const [name, width, height] of entries) {
      const file = path.join(root, 'www/assets/img/interface', name + '.webp');
      const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      assert.deepEqual([info.width, info.height], [width, height], name + ' 재단 크기');
      let opaque = 0, accent = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i+3] < 220) continue;
        opaque++;
        const r = data[i], g = data[i+1], b = data[i+2];
        if (Math.max(r,g,b) - Math.min(r,g,b) > 78 || .2126*r+.7152*g+.0722*b < 170) accent++;
      }
      for (const [left,top,right,bottom] of paperRegions(name)) {
        let pixels = 0, warm = 0, clear = 0;
        const light = [];
        for (let y = Math.ceil(top*height); y < bottom*height; y++) {
          for (let x = Math.ceil(left*width); x < right*width; x++) {
            const i = 4*(y*width+x), r = data[i], g = data[i+1], b = data[i+2];
            const l = .2126*r+.7152*g+.0722*b;
            pixels++;
            if (r >= b && (r+g)/2 >= 205 && Math.max(r,g,b)-Math.min(r,g,b) <= 72) warm++;
            if (data[i+3] >= 246 && l >= 200) clear++;
            light.push(l);
          }
        }
        light.sort((a,b)=>a-b);
        const q = p => light[Math.floor(light.length*p)];
        values.push({ name, warm: warm/pixels, clear: clear/pixels, spread: q(.95)-q(.05), accent: accent/opaque });
      }
    }
  }
  assert.equal(Object.values(sheets).flat().length, 21, '1차 UI 파일 수');
  for (const v of values) {
    const reason = JSON.stringify(v);
    assert.ok(v.warm >= .95, '① 따뜻한 파스텔 유지 ' + reason);
    assert.ok(v.clear >= .98 && v.spread <= 18, '② 내부 면적 깨끗하게 ' + reason);
    // 재화 아이콘과 버튼의 누름 음영은 종이 바깥에 모인다.
    assert.ok(v.accent <= .35, '③ 장식 절제 ' + reason);
  }
  const floor = k => Math.min(...values.map(row=>row[k]));
  const ceiling = k => Math.max(...values.map(row=>row[k]));
  console.log(`인쇄 영역 ${values.length}곳 · 따뜻한 색 ≥${(100*floor('warm')).toFixed(1)}% · 밝은 면 ≥${(100*floor('clear')).toFixed(1)}% · 진한 색 ≤${(100*ceiling('accent')).toFixed(1)}%`);
}

// ④ 실제 바탕 대비 4.5 재측정 ⑤ 640·852 스크린샷 검수.
// 게임을 띄운 상태에서 각 화면에 버튼과 글자가 있는지 확인한다. 별도 조립한 시안은 허용하지 않는다.
const textByScreen = {
  main: '#hud-gold, #hud-rate, #hud-gems, .hud-round',
  shop: '.shop-panel h2, .shop-panel .chip, .product-head b, .shop-card [data-buy]',
  tray: '.tdeco-tabs .tab, #tdeco-done',
  share: '.share-card-modal .modal-msg, #share-size, #share-name, #share-close, #share-copy',
};
export function layoutReview(page, verifyInk) {
  const captures = new Set();
  const output = process.env.LAYOUT_SHOTS;
  if (output) fs.mkdirSync(output, {recursive:true});
  return {
    async capture(mode, [width, height]) {
      if (!Object.hasOwn(textByScreen, mode)) return;
      await page.evaluate(() => document.fonts.ready);
      if (mode === 'share') {
        // 제목과 버튼이 통과해도 작은 안내문이 빠지지 않도록 별도 표본을 요구한다.
        const guide = '.share-card-modal .modal > .fx-line:not(.row)';
        const lines = await verifyInk(guide);
        const ink = await verifyInk(guide, true);
        assert.ok(lines.count && ink.count === lines.count && Math.min(ink.min, lines.min) >= 4.5,
          '공유 안내문 대비 ' + JSON.stringify({width, height, lines, ink}));
        console.log(`공유 안내문 ${width}×${height} · 바탕 ${lines.min.toFixed(2)} · 획 ${ink.min.toFixed(2)}`);
      }
      if (![640, 852].includes(width)) return;
      const image = await page.screenshot();
      const info = await sharp(image).metadata();
      assert.deepEqual([info.width, info.height], [width, width === 640 ? 360 : 393]);
      const key = mode + '_' + width;
      if (output) fs.writeFileSync(path.join(output, key + '.png'), image);
      const result = await verifyInk(textByScreen[mode]);
      assert.ok(result.count > 0 && result.min >= 4.5, key + ' 대비 4.5 미달 ' + JSON.stringify(result));
      console.log(`화면 ${key} · ${result.count}줄 · 최저 대비 ${result.min.toFixed(2)}`);
      captures.add(key);
    },
    finish() {
      for (const mode of Object.keys(textByScreen)) {
        for (const w of [640,852]) assert(captures.has(mode+'_'+w), mode+' '+w+' 화면 누락');
      }
      console.log('640·852 실제 화면 '+captures.size+'장 검사');
    },
  };
}
