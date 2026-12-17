#!/usr/bin/env node
// 마을을 걷는 것들의 '가는 쪽 = 보는 쪽' e2e(헤드리스 브라우저, 실제 앱 · 실제 3D 마을)
//  - 손님 스티커 · 이웃: 프레임마다 화면에서 실제로 움직인 가로 방향과, 그림이 보는 쪽(stickers.json face × 좌우 배율)이 같다
//  - 산책 · 배달 · 손님 등 3D 모델: 몸이 바라보는 쪽(모델 앞 = +Z 를 돌린 방향)이 땅 위에서 실제로 움직인 방향과 같다
//   node tools/town_walkers_e2e.mjs        (TOWN_WALK_SHOTS=폴더 → 걷는 장면 스크린샷)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, newGame } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { server, url } = serve();
const browser = await chromium.launch();
let p;
function watch(p) {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
}
const errors = [];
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
  // 동일한 방향 검사와 360프레임 표본을 정상 리깅·모델 없는 원화 모드에서 각각 유지한다.
  for (const fallback of [false, true]) {
    p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: fallback ? 1 : .7 });
    watch(p);
    if (fallback) {
      const { WALK_CATS } = await import('../www/js/game/town_cats.js');
      await p.route('**/assets/models/town.json', async route => {
        const data = await (await route.fetch()).json();
        data.ready = data.ready.filter(id => !WALK_CATS.includes(id));
        await route.fulfill({ json: data });
      });
    }
    await newGame(p, url);
    await p.evaluate(() => { const S = window.__game.S; S.shopLv = 5; S.dex = S.dex || {}; });
    await p.evaluate(() => { window.__game.Town.openTown('menu'); });
    await p.waitForFunction(() => { const s = window.__game.Town.townState(); return s && !s.loading && s.mode === 'webgl' && s.frames > 30; }, null, { timeout: 30000 });
    // 그림마다 원래 보는 쪽(stickers.json)을 읽을 때까지
    await p.waitForFunction(() => window.__game.Town.townState().movers.filter((m) => m.sticker).every((m) => m.face != null), null, { timeout: 10000 });

    const frames = await sample(360); // 약 6초
    let sticker = 0, bad = [], cat3d = 0, badCat = [];
    const byState = new Map(), worst = new Map();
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
          const g1 = [m.wx - a.wx, m.wz - a.wz], g2 = [b.wx - m.wx, b.wz - m.wz];
          if (Math.hypot(...g1) < 0.1 || Math.hypot(...g2) < 0.1) continue;
          const h1 = Math.atan2(...g1), h2 = Math.atan2(...g2);
          if (Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1))) > Math.PI / 4) continue; // 도는 중
          cat3d++;
          const who = `${m.kind}/${m.state}`;
          byState.set(who, (byState.get(who) || 0) + 1);
          // 모델 앞(+Z)을 rotation.y 만큼 돌린 방향 = (sin y, cos y). 실제로 가는 방향과 이루는 각
          const off = Math.abs(Math.atan2(Math.sin(h2 - m.yaw3d), Math.cos(h2 - m.yaw3d)));
          worst.set(who, Math.max(worst.get(who) || 0, off));
          if (off > Math.PI / 4 && !badCat.length) {
            // 과거 실행에는 이후 변위만 남았다. 문제가 생기면 앞뒤 발자취와 몸 방향도 기록한다.
            const trace = at.slice(f - 9, f + 10).map(row => {
              const q = row.get(m.i);
              return q && [q.wx, q.wz, q.yaw3d, q.tdir];
            });
            console.log('보행 경로 [x,z,몸,목표] (각도 rad)', JSON.stringify(trace));
          }
          if (off > Math.PI / 4) badCat.push(`${m.kind}#${m.i}(${m.state}) ${f}프레임 땅 (${g2[0].toFixed(2)}, ${g2[1].toFixed(2)}) 으로 가는데 몸은 ${(off * 180 / Math.PI).toFixed(0)}° 어긋남`);
        }
      }
    }
    if (fallback) {
      assert.ok(frames.every(fr => fr.every(m => !m.rig)), '모델 4종을 모두 빼면 원화로 대체한다');
      assert.ok(sticker > 200 && kinds.size >= 4, `가로로 걷는 스티커 표본이 충분(${sticker}개 · ${kinds.size}종)`);
    } else {
      assert.ok(cat3d > 200, '리깅한 고양이가 충분히 걷는다');
      const all = frames.flat();
      for (const kind of ['stroll', 'delivery']) {
        const rows = all.filter(m => m.kind === kind);
        assert.equal(rows.length, 360);
        assert.ok(rows.every(m => m.rig?.bones === 11 && m.rig.tail.length === 3 && m.rig.ears.length === 2));
        assert.ok(rows.some(m => Math.abs(m.rig.legs[0]) > .22 && m.rig.legs[0] * m.rig.legs[1] < 0));
        assert.ok(rows.some(m => Math.abs(m.rig.tail[0] - m.rig.tail[2]) > .05));
        if (kind === 'delivery') assert.ok(rows.some(m => m.rig.carrying));
      }
      assert.ok(all.some(m => m.rig?.skipped > 0 || m.rig?.culled > 0), '멀리 있는 관절 계산은 쉰다');
      const textures = await p.evaluate(() => __game.Town.texList());
      const dimensions = [...textures.matchAll(/(\d+)x(\d+)/g)];
      assert.ok(dimensions.length >= 4, '실제로 표시된 텍스처를 확인한다');
      for (const [, width, height] of dimensions) assert.ok(Math.max(+width, +height) <= 1024, textures);
      step('산책·배달 3분절 꼬리, 좌우 귀, 보행, 배달 짐, 원거리 생략과 텍스처 상한');
    }
    assert.deepEqual([...new Set(bad)].slice(0, 8), [], '스티커: 가는 쪽 = 보는 쪽');
    step(`손님 스티커 ${kinds.size}종 · ${sticker}프레임: 화면에서 가는 쪽 = 그림이 보는 쪽`);
    if (frames.some((fr) => fr.some((m) => m.yaw3d != null))) {
      assert.ok(cat3d > 20, `걷는 3D 고양이 표본(${cat3d})`);
      console.log('상태별 최대 각도', [...worst].map(([k, a]) => k + ' ' + (a * 180 / Math.PI).toFixed(3) + '°').join(', '));
      assert.deepEqual([...new Set(badCat)].slice(0, 5), [], '3D 고양이: 가는 쪽 = 몸이 보는 쪽');
      step(`고양이 3D ${cat3d}프레임: 땅 위에서 가는 쪽 = 몸이 보는 쪽(45° 안) · ${[...byState].map(([k, n]) => k + ' ' + n).join(', ')}`);
    }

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

    if (SHOTS && !fallback) { // 걷는 손님 가까이: 같은 손님을 0.25초 뒤 한 번 더(움직인 쪽을 눈으로 비교)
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
    await p.close();
  }
  console.log(`마을 걷기 방향 e2e: ${checks}개 확인 통과`);
} finally {
  await browser.close();
  server.close();
}
