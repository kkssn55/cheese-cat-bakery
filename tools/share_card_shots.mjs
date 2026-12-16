// 공유 카드 미리보기: 실제 브라우저(게임 글꼴 Jua)에서 core/share_card.js renderCard 로 그린 PNG 를 저장한다.
//   node tools/share_card_shots.mjs [출력 폴더=docs/screenshots]
// 파일: share_card_<크기>_<종류>.png — X(1200×675) · Threads(1080×1350)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { serve, ROOT } from './deco_harness.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'docs/screenshots'));
fs.mkdirSync(OUT, { recursive: true });
const SHOTS = [
  ['x', 'rival_win', { coat: 'cheese', level: 6, accessory: 'ribbon', name: '' }, { kind: 'rival_win', record: { win: 5, draw: 1, lose: 1 }, ending: true }],
  ['threads', 'profile', { coat: 'calico', level: 4, accessory: 'glasses', name: '모찌' }, { kind: 'profile', showName: true }],
  ['x', 'collection', { coat: 'grey', level: 9, accessory: 'crown', name: '' }, { kind: 'collection' }],
  ['threads', 'rival_win', { coat: 'milk', level: 7, accessory: 'ribbon', name: '' }, { kind: 'rival_win', record: { win: 4, draw: 2, lose: 1 }, ending: true }],
];
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
try {
  await p.goto(url);
  for (const [size, kind, cat, opts] of SHOTS) {
    const dataUrl = await p.evaluate(async ([size, cat, opts]) => {
      await document.fonts.load("40px 'Jua'");
      const { buildCardModel, renderCard } = await import('./js/core/share_card.js');
      const S = { cat: { ...cat }, cards: { open: 1, first: 1, sold100: 1, love3: 1, photo: 1 } };
      return renderCard(buildCardModel(S, opts), size);
    }, [size, cat, opts]);
    const file = path.join(OUT, `share_card_${size}_${kind}.png`);
    fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
    console.log('  ✓', path.relative(ROOT, file));
  }
  if (errors.length) throw new Error(errors.join(' | '));
} catch (e) {
  console.log('실패:', e.message); process.exitCode = 1;
} finally { await browser.close(); server.close(); }
