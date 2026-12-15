#!/usr/bin/env node
// 마을을 걷는 것들의 '가는 쪽 = 보는 쪽' e2e(헤드리스 브라우저, 실제 앱 · 실제 3D 마을)
//  - 손님 스티커 · 이웃: 프레임마다 화면에서 실제로 움직인 가로 방향과, 그림이 보는 쪽(stickers.json face × 좌우 배율)이 같다
//  - 내 고양이(3D 모델): 몸이 바라보는 쪽(모델 앞 = +Z 를 돌린 방향)이 땅 위에서 실제로 움직인 방향과 같다
//   node tools/town_walkers_e2e.mjs        (TOWN_WALK_SHOTS=폴더 → 걷는 장면 스크린샷: 내 3D 고양이 2장 · 손님 2장)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, newGame } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
const SHOTS = process.env.TOWN_WALK_SHOTS;
let checks = 0;
const step = (name, n = 1) => { checks += n; console.log('  ✓', name); };

/** 프레임마다 걷는 것들을 적는다(화면 px · 땅 좌표) */
const sample = (frames) => p.evaluate((n) => new Promise((ok) => {
  const out = [];
  const tick = () => {
    const s = window.__game.Town.townState();
    out.push(s.movers.map((m) => ({ ...m })));
    if (out.length >= n) ok(out); else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}), frames);

try {
  await newGame(p, url);
  await p.evaluate(() => { const S = window.__game.S; S.shopLv = 5; S.dex = S.dex || {}; });
  await p.evaluate(() => { window.__game.Town.openTown('menu'); });
  await p.waitForFunction(() => { const s = window.__game.Town.townState(); return s && !s.loading && s.mode === 'webgl' && s.frames > 30; }, null, { timeout: 30000 });
  // 그림마다 원래 보는 쪽(stickers.json)을 읽을 때까지
  await p.waitForFunction(() => window.__game.Town.townState().movers.filter((m) => m.sticker).every((m) => m.face != null), null, { timeout: 10000 });

  const frames = await sample(360); // 약 6초
  let sticker = 0, bad = [], cat3d = 0, badCat = [], catWorst = 0;
  const kinds = new Set();
  // 그 프레임 앞 0.25초 · 뒤 0.15초 동안 0.1초(6프레임)마다 같은 쪽으로 분명히(3px 넘게, 세로보다 가로로) 간 것만 본다
  //  — 길 모퉁이에서 돌아서는 순간(0.1초 버팀 + 속도 다듬기)은 빼고 '한참 같은 쪽으로 걷는 중' 만
  const at = frames.map((fr) => new Map(fr.map((m) => [m.i, m])));
  const clear = (dx, dy) => Math.abs(dx) >= 3 && Math.abs(dx) >= Math.abs(dy) * 0.5;
  for (let f = 15; f < frames.length - 9; f++) {
    for (const m of frames[f]) {
      const pts = [-15, -9, -3, 3, 9].map((k) => at[f + k].get(m.i));
      const a = pts[1], b = pts[4];
      if (pts.some((q) => !q || q.state !== m.state) || m.state === 'in') continue;
      if (m.sx != null && m.face != null) {
        const ds = pts.slice(1).map((q, k) => [q.x - pts[k].x, q.y - pts[k].y]);
        if (!ds.every(([dx, dy]) => clear(dx, dy) && Math.sign(dx) === Math.sign(ds[0][0]))) continue;
        const d2 = ds[0][0];
        sticker++; kinds.add(m.sticker);
        if (Math.sign(m.face * m.sx) !== Math.sign(d2)) bad.push(`${m.kind}#${m.i} ${m.sticker}(face ${m.face}, ${m.state}) 화면 ${d2 > 0 ? '오른쪽' : '왼쪽'}으로 가는데 ${m.face * m.sx > 0 ? '오른쪽' : '왼쪽'}을 봄`);
      }
      if (m.yaw3d != null) {
        // 그 순간 땅 위에서 실제로 가는 방향 = 앞뒤 2프레임 사이 움직임(헤드리스는 초당 10프레임 남짓 — 9프레임 뒤까지 보면 모퉁이 '다음' 방향과 견주게 된다)
        const c0 = at[f - 2].get(m.i), c1 = at[f + 2].get(m.i);
        if (!c0 || !c1 || c0.state !== m.state || c1.state !== m.state) continue;
        const g1 = [m.wx - a.wx, m.wz - a.wz], g2 = [b.wx - m.wx, b.wz - m.wz], gl = [c1.wx - c0.wx, c1.wz - c0.wz];
        if (Math.hypot(...g1) < 0.1 || Math.hypot(...g2) < 0.1 || Math.hypot(...gl) < 0.08) continue;
        const h1 = Math.atan2(...g1), h2 = Math.atan2(...g2), hl = Math.atan2(...gl);
        if (Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1))) > Math.PI / 4) continue; // 도는 중
        cat3d++;
        // 모델 앞(+Z)을 rotation.y 만큼 돌린 방향 = (sin y, cos y). 실제로 가는 방향과 이루는 각
        const off = Math.abs(Math.atan2(Math.sin(hl - m.yaw3d), Math.cos(hl - m.yaw3d)));
        catWorst = Math.max(catWorst, off);
        if (off > Math.PI / 6) badCat.push(`내 고양이(${m.state}) 땅 (${gl[0].toFixed(2)}, ${gl[1].toFixed(2)}) 으로 가는데 몸은 ${(off * 180 / Math.PI).toFixed(0)}° 어긋남`);
      }
    }
  }
  assert.ok(sticker > 200 && kinds.size >= 4, `가로로 걷는 스티커 표본이 충분(${sticker}개 · ${kinds.size}종)`);
  assert.deepEqual([...new Set(bad)].slice(0, 8), [], '스티커: 가는 쪽 = 보는 쪽');
  step(`손님 스티커 ${kinds.size}종 · ${sticker}프레임: 화면에서 가는 쪽 = 그림이 보는 쪽`);
  // 내 고양이는 2D 스티커가 아니라 3D 모델(12-17 결정 5): 스티커 판이 없고, 몸이 바라보는 각이 있다
  const cats = frames.flat().filter((m) => m.kind === 'cat');
  assert.ok(cats.length > 0 && cats.every((m) => m.sticker == null && m.sx == null && m.yaw3d != null), '내 고양이 = 3D 모델(스티커 판 없음)');
  assert.ok(cat3d > 20, `걷는 3D 고양이 표본(${cat3d})`);
  assert.deepEqual([...new Set(badCat)].slice(0, 5), [], '3D 고양이: 가는 쪽 = 몸이 보는 쪽');
  step(`내 고양이 3D ${cat3d}프레임: 땅 위에서 그 순간 가는 쪽 = 몸이 보는 쪽(30° 안, 가장 어긋난 ${(catWorst * 180 / Math.PI).toFixed(0)}°)`);

  // 잠긴 땅 미리보기(12-17 검수): 마을을 먼저 보이고 뒤에서 받은 첫 단계 건물 · 나무가 잠긴 땅에만 안개 빛으로 선다
  await p.evaluate(async () => { window.__T = await import('./js/ui/town.js'); });
  await p.waitForFunction(() => window.__T.townPreviewInfo()?.ready, null, { timeout: 60000 });
  const pv = await p.evaluate(() => window.__T.townPreviewInfo());
  const { PLOTS } = await import('../www/js/data/town_plots.js');
  const owned = await p.evaluate(() => window.__game.S.land?.owned || []);
  const inOwned = pv.at.filter(([x, z]) => owned.some((id) => { const r = PLOTS[id]; return r && x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]; }));
  assert.ok(pv.glb >= 40 && pv.bb >= 5, `미리보기 GLB ${pv.glb} · 2D 판 ${pv.bb}`);
  assert.equal(pv.plain, 0, `안개 재질 아닌 미리보기 메시 ${pv.plain}/${pv.meshes}`);
  assert.equal(pv.bbPlain, 0, '미리보기 2D 판도 안개 재질');
  assert.deepEqual(inOwned, [], '미리보기는 잠긴 땅에만');
  step(`잠긴 땅 미리보기: GLB ${pv.glb}개(메시 ${pv.meshes}) · 2D 판 ${pv.bb}장, 전부 안개 재질 · 잠긴 땅에만`);

  if (SHOTS) { // 걷는 내 3D 고양이 가까이 · 걷는 손님 가까이: 같은 장면을 0.4초 뒤 한 번 더(움직인 쪽을 눈으로 비교)
    const c = await p.evaluate(() => window.__game.Town.townState().movers.find((m) => m.kind === 'cat'));
    if (c) {
      const fs0 = await import('node:fs'); fs0.mkdirSync(SHOTS, { recursive: true });
      await p.evaluate(([x, z]) => window.__game.Town.townLook(x, z, 2.6), [c.wx, c.wz]);
      await p.waitForTimeout(150);
      await p.screenshot({ path: `${SHOTS}/town_cat3d_a.png` });
      await p.waitForTimeout(400);
      await p.screenshot({ path: `${SHOTS}/town_cat3d_b.png` });
    }
    const fs = await import('node:fs');
    fs.mkdirSync(SHOTS, { recursive: true });
    await p.evaluate(() => window.__game.Town.townLook(0, 6, 2.2));
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${SHOTS}/town_walkers_a.png` });
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${SHOTS}/town_walkers_b.png` });
    fs.writeFileSync(`${SHOTS}/town_walkers.json`, JSON.stringify(await sample(30), null, 1));
  }
  assert.deepEqual(errors, [], '콘솔 오류 없음');
  step('콘솔 오류 없음');
  console.log(`마을 걷기 방향 e2e: ${checks}개 확인 통과`);
} finally {
  await browser.close();
  server.close();
}
