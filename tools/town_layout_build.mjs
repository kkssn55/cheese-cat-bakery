// 마을 섬 설계(data/town_design.js)를 채워 넣어 data/town_layout_gen.js 로 굳힌다(화면은 계산 없이 읽기만).
//   node tools/town_layout_build.mjs          → 다시 만든다
//   node tools/town_layout_build.mjs --check  → 굳힌 값이 지금 설계와 같은지만(다르면 종료 코드 1)
import fs from 'node:fs';
import path from 'node:path';
import { buildTownLayout } from '../www/js/data/town_design.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FILE = path.join(ROOT, 'www/js/data/town_layout_gen.js');
const KEYS = ['zone', 'kind', 'id', 'x', 'z', 'r', 'h', 's', 'rot', 'cond', 'mount', 'cluster', 'center', 'alt', 'fixed', 'rect', 'inField'];
export function townLayoutSource() {
  const { items, meadows, fail } = buildTownLayout();
  if (fail.length) throw new Error('마을 설계: 자리를 못 찾은 멤버 ' + fail.join(', '));
  const r = (v) => (typeof v === 'number' ? +v.toFixed(3) : v);
  const item = (i) => '  { ' + KEYS.filter((k) => i[k] !== undefined && i[k] !== false && !(k === 'rot' && !i[k])).map((k) => `${k}: ${JSON.stringify(Array.isArray(i[k]) ? i[k].map(r) : r(i[k]))}`).join(', ') + ' },';
  return ['// 자동 생성: node tools/town_layout_build.mjs (원본 data/town_design.js) — 손으로 고치지 않는다',
    `// 물체 ${items.length} · 꽃밭 ${meadows.length}`,
    'export const LAYOUT_ITEMS = [', ...items.map(item), '];',
    'export const MEADOWS = [', ...meadows.map((m) => '  ' + JSON.stringify(m.map(r)) + ','), '];', ''].join('\n');
}
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const src = townLayoutSource();
  if (process.argv.includes('--check')) {
    const same = fs.readFileSync(FILE, 'utf8') === src;
    console.log(same ? '마을 설계 = 굳힌 값' : '마을 설계가 바뀌었다: node tools/town_layout_build.mjs');
    process.exitCode = same ? 0 : 1;
  } else { fs.writeFileSync(FILE, src); console.log('썼다', path.relative(ROOT, FILE)); }
}
