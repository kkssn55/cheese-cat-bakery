// 마을 검수 스크린샷: 실제 마을 화면(ui/town.js)을 열고 전체 · 땅 조각별로 찍는다.
//   node tools/town_shots.mjs [출력 폴더=docs/screenshots] [late|opened|start]
// late = 모든 땅을 사고 모든 구역이 최대 단계(가장 붐비는 마을), start = 새 게임 시작 땅만.
// 파일: town_all.png(전체) · town_<땅>.png(줌 1, 그 땅 가운데). 합격 기준 검수는 tools/town_plots.test.mjs 가 숫자로 한다.
// 맨 잔디(픽셀 실측, 12-16 검수 '맨 잔디 육안 15% 초과'): 실제로 그린 섬 윗면 그림(game/town_paint.js 캔버스)을 0.5 단위(16 px) 칸으로 나눠
//   (12-16 검수 ②) 섬 전체에 꽃 점을 뿌리던 풀밭 채움을 지웠으므로 잔디 위 점이 덮개로 세이지 않는다 — 남은 잔디는 정말 빈 잔디다.
//   0.25 칸 맨 잔디: 같은 셈을 0.25 단위(8 px) 조각으로 — 0.5 칸보다 잘게 재서 화단 · 덤불 사이 좁은 잔디 띠까지 센다(이것도 15% 이하).
//   칸 안 픽셀이 전부 잔디색(꽃 · 길 · 바닥 · 밭 한 점도 없음)이고 그 위에 물체 바닥도 없으면 맨 잔디로 센다. 큰길 칸은 넓이에서 뺀다.
//   땅 조각 9곳 + '길가'(땅 조각 사이 큰길 띠 z 0~6 · 공원과 이웃 마을 사이 x 0~6) — 15% 넘으면 실패.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { serve, newGame, ROOT } from './deco_harness.mjs';
import { PLOTS } from '../www/js/data/town_plots.js';
import { lateState, openedState, townObjects, townRoads } from './town_audit.mjs';
import { PLATEAU } from '../www/js/data/town_plots.js';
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
  // 검수 실측(tools/town_audit.mjs)과 같은 상태: late = 모든 구역 최대 단계(포토카드 · 장식 포함), opened = 땅 전부 · 구역 단계 0
  if (MODE === 'late' || MODE === 'opened') {
    const st = MODE === 'late' ? lateState() : openedState();
    await p.evaluate((st) => {
      const S = __game.S;
      Object.assign(S, { gold: 5e6, gems: 2e4, shopLv: st.shopLv, goal: { ...S.goal, ...st.goal }, land: st.land, decor: st.decor, cards: st.cards,
        stats: { ...S.stats, ...st.stats }, stations: { ...S.stations, ...st.stations }, helpers: { ...S.helpers, ...st.helpers }, mini: { ...S.mini, ...st.mini } });
    }, st);
  }
  // 섬 윗면 그림 캔버스를 잡아 둔다(맨 잔디 픽셀 실측)
  await p.evaluate(() => { const make = document.createElement.bind(document); window.__canvases = []; document.createElement = (t, ...a) => { const el = make(t, ...a); if (String(t).toLowerCase() === 'canvas') window.__canvases.push(el); return el; }; });
  await p.evaluate(() => __game.Town.openTown('menu'));
  await p.waitForFunction(() => { const t = __game.Town.townState(); return t && !t.loading && t.frames > 30 && t.previewReady; }, null, { timeout: 240000 }); // 잠긴 땅 미리보기(뒤에서 받음)까지
  const look = async (name, cx, cz, zoom) => {
    if (ONLY.length && !ONLY.includes(name)) return;
    await p.evaluate(([cx, cz, zoom]) => import('./js/ui/town.js').then((m) => m.townLook(cx, cz, zoom)), [cx, cz, zoom]);
    await p.waitForTimeout(1400);
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    console.log('  ✓', name, cx, cz, zoom);
  };
  await look('town_all', 0, 3, 0.55);
  for (const [id, [x0, z0, x1, z1]] of Object.entries(PLOTS)) await look(`town_${id}`, (x0 + x1) / 2, (z0 + z1) / 2, 1);
  // 맨 잔디 픽셀 실측
  const st = MODE === 'late' ? lateState() : MODE === 'opened' ? openedState() : null;
  if (st) {
    const objs = townObjects(st), main = townRoads(st.land.owned).slice(0, 2);
    const regions = Object.entries(PLOTS).filter(([id]) => st.land.owned.includes(id)).map(([id, r]) => [id, [r]]);
    regions.push(['길가', [[PLATEAU.x0, 0, PLATEAU.x1, 6], [0, 6, 6, PLATEAU.z1]]]);
    const bare = await p.evaluate(({ objs, main, regions, P }) => {
      const cv = window.__canvases.filter((c) => c.width === (P.x1 - P.x0) * 32 && c.height === (P.z1 - P.z0) * 32).pop();
      if (!cv) return null;
      const img = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, W = cv.width, PX = 32, cell = 0.5;
      // 잔디 픽셀 = 잔디 풀빛(game/town_paint.js GRASS · 그 위 그림자 포함, 초록-빨강 차 ≤ 40) — 화단 잎 · 덤불 정원 · 잎 가장자리는 더 진한 초록(차 ≥ 42)이라 잔디로 안 센다
      const green = (i) => img[i + 1] > img[i] + 18 && img[i + 1] > img[i + 2] + 30 && img[i + 1] - img[i] <= 40;
      const segD = (px, pz, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - t * dx, pz - az - t * dz); };
      const onMain = (x, z) => main.some((r) => r.pts.some((q, i) => i > 0 && segD(x, z, r.pts[i - 1], q) < r.w / 2));
      const under = (x, z) => objs.some((o) => { const c = Math.cos(-o.rot || 0), s = Math.sin(-o.rot || 0), dx = x - o.x, dz = z - o.z; return Math.abs(dx * c - dz * s) <= o.w / 2 && Math.abs(dx * s + dz * c) <= o.d / 2; });
      const out = {};
      for (const [id, rects] of regions) {
        let land = 0, bare = 0, pxAll = 0, pxLawn = 0;
        for (const [x0, z0, x1, z1] of rects) for (let z = z0; z < z1 - 1e-9; z += cell) for (let x = x0; x < x1 - 1e-9; x += cell) {
          const cx = x + cell / 2, cz = z + cell / 2;
          if (onMain(cx, cz)) continue;
          land++;
          if (under(cx, cz)) continue;
          let all = true;
          for (let py = Math.round((z - P.z0) * PX); py < Math.round((z + cell - P.z0) * PX); py++) for (let px = Math.round((x - P.x0) * PX); px < Math.round((x + cell - P.x0) * PX); px++) {
            if (!green((py * W + px) * 4)) all = false;
          }
          // 0.25 칸(8 px) 넷으로 나눠 다 잔디빛인 조각 넓이(덤불 위 밝은 점 몇 px 은 조각을 다 못 채워 잔디로 안 센다)
          for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {
            const y0 = Math.round((z + qy * cell / 2 - P.z0) * PX), x0 = Math.round((x + qx * cell / 2 - P.x0) * PX); let q = true;
            for (let py = y0; q && py < y0 + PX * cell / 2; py++) for (let px = x0; px < x0 + PX * cell / 2; px++) if (!green((py * W + px) * 4)) { q = false; break; }
            pxAll++; if (q) pxLawn++;
          }
          if (all) bare++;
        }
        out[id] = { land, bare, pct: (100 * bare) / Math.max(1, land), lawnPx: (100 * pxLawn) / Math.max(1, pxAll) };
      }
      return out;
    }, { objs, main, regions, P: PLATEAU });
    if (!bare) throw new Error('섬 윗면 그림 캔버스를 못 찾았다');
    console.log('맨 잔디(픽셀 실측, 0.5 단위 칸 · 꽃/길/바닥 한 점도 없고 물체 밑도 아닌 칸):');
    for (const [id, v] of Object.entries(bare)) console.log(`  ${id.padEnd(8)} ${v.pct.toFixed(1).padStart(5)}%  (${v.bare}/${v.land} 칸) · 0.25 칸 맨 잔디 ${v.lawnPx.toFixed(1)}%${v.pct > 15 || v.lawnPx > 15 ? '  ✗ 15% 초과' : ''}`);
    fs.writeFileSync(path.join(OUT, 'town_bare_px.json'), JSON.stringify(bare, null, 1));
    if (Object.values(bare).some((v) => v.pct > 15 || v.lawnPx > 15)) process.exitCode = 1;
  }
  if (errors.length) throw new Error('콘솔 오류: ' + errors.join(' | '));
  console.log('마을 스크린샷 완료 →', OUT);
} catch (e) {
  console.log('실패:', e.message); process.exitCode = 1;
} finally { await browser.close(); server.close(); }
