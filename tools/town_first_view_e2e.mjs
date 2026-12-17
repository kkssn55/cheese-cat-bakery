// 마을 첫 구도(12-17 QA '최초 구도에서 가게 지붕이 잘린다'): 새 게임으로 마을에 처음 들어가면
// 치즈냥 베이커리 지붕 위 간판(땅에서 높이 약 8)까지 화면 안, 상단 안전 영역보다 16 무대 px 이상 아래에 보인다.
//   node tools/town_first_view_e2e.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, newGame } from './deco_harness.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOF_Y = 8, MARGIN = 16;
const VIEWS = [[640, 360, null], [852, 393, { l: 59, r: 59, t: 0, b: 21 }], [1280, 720, null]];
const { server, url } = serve();
const browser = await chromium.launch();
const fails = [];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await newGame(p, url);
  for (const [w, h, inset] of VIEWS) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate((s) => { for (const [k, v] of Object.entries(s || { l: 0, r: 0, t: 0, b: 0 })) document.documentElement.style.setProperty('--sa' + k, v + 'px'); dispatchEvent(new Event('resize')); }, inset);
    await p.waitForTimeout(300);
    const m = await p.evaluate(async () => {
      const town = await import('/js/ui/town.js');
      town.forgetTownView();
      await town.openTown('menu');
      const T = await import('/js/data/town.js'), { VIEW } = await import('/js/game/layout.js');
      const s = town.townState(), at = T.zoneById('bakery').at;
      const roof = T.project(at[0], 8, at[1], s.cam, VIEW.w, VIEW.h), base = T.project(at[0], 0, at[1], s.cam, VIEW.w, VIEW.h);
      // 무대 좌표의 화면 위 끝 = VIEW.oy(안전 영역 포함)
      const r = { roofY: roof.y - VIEW.oy, baseY: base.y - VIEW.oy, x: roof.x - VIEW.ox, w: VIEW.w - 2 * VIEW.ox, h: VIEW.h - VIEW.oy - VIEW.sb, cam: s.cam };
      town.closeTown?.(); return r;
    });
    const tag = `${w}×${h}`;
    const ok = m.roofY >= 16 && m.x > 0 && m.x < m.w && m.baseY < m.h;
    if (!ok) fails.push(`${tag} 간판 위 끝 ${m.roofY.toFixed(0)} · 가게 x ${m.x.toFixed(0)}/${m.w} · 바닥 ${m.baseY.toFixed(0)}/${m.h}`);
    else console.log(`  ✓ ${tag}: 간판 위 끝 ${m.roofY.toFixed(0)} 무대 px(안전 영역 아래) · 가게 바닥 ${m.baseY.toFixed(0)} · 화면 안`);
    await p.waitForTimeout(500);
  }
  assert.deepEqual(errors, [], '페이지 오류');
} finally { await browser.close(); server.close(); }
assert.deepEqual(fails, [], '첫 구도에서 가게 지붕이 잘림:\n' + fails.join('\n'));
console.log('PASS');
