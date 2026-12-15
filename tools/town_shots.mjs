// 마을 검수 스크린샷: 실제 마을 화면(ui/town.js)을 열고 전체 · 땅 조각별로 찍는다.
//   node tools/town_shots.mjs [출력 폴더=docs/screenshots] [late|start]
// late = 모든 땅을 사고 모든 구역이 최대 단계(가장 붐비는 마을), start = 새 게임 시작 땅만.
// 파일: town_all.png(전체) · town_<땅>.png(줌 1, 그 땅 가운데). 합격 기준 검수는 tools/town_plots.test.mjs 가 숫자로 한다.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { serve, newGame, ROOT } from './deco_harness.mjs';
import { PLOTS } from '../www/js/data/town_plots.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'docs/screenshots'));
const MODE = process.argv[3] || 'late';
const ONLY = (process.env.TOWN_SHOTS || '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
try {
  await newGame(p, url);
  if (MODE === 'late') {
    await p.evaluate((ids) => Object.assign(__game.S, {
      gold: 5e6, gems: 2e4, shopLv: 5, goal: { ...__game.S.goal, i: 99 }, land: { owned: ids },
      decor: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`d${i}`, true])),
      stats: { ...__game.S.stats, visits: 5000, pets: 999 }, stations: { ...__game.S.stations, pantry: 15 },
      helpers: { ...__game.S.helpers }, mini: { ...__game.S.mini, plays: 99 },
    }), Object.keys(PLOTS));
  }
  await p.evaluate(() => __game.Town.openTown('menu'));
  await p.waitForFunction(() => { const t = __game.Town.townState(); return t && !t.loading && t.frames > 30; }, null, { timeout: 240000 });
  const look = async (name, cx, cz, zoom) => {
    if (ONLY.length && !ONLY.includes(name)) return;
    await p.evaluate(([cx, cz, zoom]) => import('./js/ui/town.js').then((m) => m.townLook(cx, cz, zoom)), [cx, cz, zoom]);
    await p.waitForTimeout(1400);
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    console.log('  ✓', name, cx, cz, zoom);
  };
  await look('town_all', 0, 3, 0.55);
  for (const [id, [x0, z0, x1, z1]] of Object.entries(PLOTS)) await look(`town_${id}`, (x0 + x1) / 2, (z0 + z1) / 2, 1);
  if (errors.length) throw new Error('콘솔 오류: ' + errors.join(' | '));
  console.log('마을 스크린샷 완료 →', OUT);
} catch (e) {
  console.log('실패:', e.message); process.exitCode = 1;
} finally { await browser.close(); server.close(); }
