#!/usr/bin/env node
// 마을 진입 · 복귀 동선 e2e(헤드리스 브라우저, 실제 앱 · 실제 3D 마을)
//  ① 가게 문으로 나가기: 문 앞(줌 1.9)에서 시작해 첫 구도(줌 1)로 물러난다
//  ② 드래그 · 휠 줌으로 옮긴 뒤 ◀(가게로) → 베이커리로 돌아오고, 그 구도를 기억한다
//  ③ 메뉴로 다시 열기: 문을 거치지 않고 기억한 구도에서 바로 열린다(움직임 0)
//  ④ 가게 문으로 다시 나가기: 문 앞에서 시작해 기억한 구도로 물러난다
//  ⑤ 뒤로 가기(안드로이드 뒤로 · 웹 Esc)는 한 단계씩: 창이 떠 있으면 그대로 → 꾸미기 모드 끝 → 구역 카드 닫기 → 마을 닫기 → 베이커리
//   node tools/town_return_e2e.mjs        (TOWN_RETURN_SHOTS=폴더 → 스크린샷 3장)
import assert from 'node:assert/strict';
import { townFrame } from '../www/js/data/town.js';
import { createRequire } from 'node:module';
import { serve, newGame } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
const tap = (sel) => p.dispatchEvent(sel, 'pointerdown');
let checks = 0;
const SHOTS = process.env.TOWN_RETURN_SHOTS;
const shot = (name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
const step = (name, n = 1) => { checks += n; console.log('  ✓', name); };
const town = () => p.evaluate(() => window.__game.Town.townState());
const near = (a, b, e = 0.02) => Math.abs(a.cx - b.cx) < e && Math.abs(a.cz - b.cz) < e && Math.abs(a.zoom - b.zoom) < e;
// 로딩을 감춘 직후 첫 실제 rAF에서 같은 페이지 안에서 구도를 읽는다.
// 프로세스 경계를 두 번 건너는 사이에 줌이 3프레임 이상 진행되는 CI 경합을 피한다.
const firstDoorFrame = () => p.evaluate(async () => {
  const T = window.__game.Town;
  await T.openTown('door');
  await new Promise(requestAnimationFrame);
  const s = T.townState();
  return { zoom: s.cam.zoom, loading: s.loading, frames: s.frames };
}).then(s => {
  assert.equal(s.loading, false);
  assert.equal(s.frames, 1);
  assert.equal(s.zoom, 1.9);
  return s;
});
const ready = () => p.waitForFunction(() => { const s = window.__game.Town.townState(); return s && !s.loading; }, null, { timeout: 20000 });
const settled = () => p.waitForFunction(() => {
  const s = window.__game.Town.townState(); if (!s || s.loading) return false;
  // 소프트웨어 WebGL에서는 같은 프레임을 두 번 관측할 수 있다. 실제 다른 두 프레임에서 멈춘 구도를 비교한다.
  const k = JSON.stringify(s.cam), prev = window.__camPrev;
  window.__camPrev = { key: k, frame: s.frames };
  return s.camSettled && prev?.key === k && prev.frame < s.frames;
}, null, { timeout: 15000, polling: 300 });
const closed = () => p.waitForFunction(() => !document.querySelector('#town') && !window.__game.Town.townState(), null, { timeout: 5000 });
const lastView = () => p.evaluate(async () => (await import('./js/ui/town.js')).townLastView());

try {
  // #145. 시작 직후 GLB를 올리며 프레임이 드물어져도 카메라 이동은 초 단위다.
  for (const hz of [2, 4, 15, 30, 60, 120]) {
    let zoom = 1.9, distance = 0, velocity = 6;
    for (let i = 1; i <= hz * 2; i++) {
      const f = townFrame((i - 1) * 1000 / hz, i * 1000 / hz);
      assert.ok(f.dt <= .05 && f.dt >= 0, '보행은 50ms 이하');
      zoom += (1 - zoom) * f.follow;
      distance += velocity * f.travel;
      velocity *= f.decay;
    }
    assert.ok(Math.abs(zoom - 1) < .002, hz + ' fps에서 줌 복귀');
    assert.ok(Math.abs(distance - (1 - Math.exp(-12))) < 1e-8, hz + ' fps에서 관성 이동량');
  }
  assert.deepEqual(townFrame(30, 15), { dt: 0, follow: 0, decay: 1, travel: 0 });
  step('2~120fps 카메라 줌·관성, 보행 시간 제한, 역순 시각', 4);
  await newGame(p, url);
  // ① 가게 문
  const start = await firstDoorFrame();
  assert.ok(start.zoom > 1.4, `문 앞에서 시작(줌 ${start.zoom})`);
  await settled();
  const first = (await town()).cam;
  assert.ok(Math.abs(first.zoom - 1) < 0.02, `첫 구도 줌 1 (${first.zoom})`);
  assert.equal(await lastView(), null, '처음에는 기억한 구도 없음');
  await shot('town_return_1_door');
  step(`가게 문 → 문 앞(줌 ${start.zoom.toFixed(2)})에서 시작해 첫 구도(줌 1)로 물러남`, 3);

  // ② 드래그 · 휠 줌 → ◀
  await p.mouse.move(700, 400); await p.mouse.down();
  for (let i = 1; i <= 10; i++) await p.mouse.move(700 - i * 22, 400 - i * 9);
  await p.mouse.up();
  await p.mouse.move(640, 360); await p.mouse.wheel(0, -240);
  await settled();
  const moved = (await town()).cam;
  assert.ok(!near(moved, first, 0.3), `드래그 · 줌으로 구도가 바뀜 ${JSON.stringify(moved)}`);
  await tap('#town-back');
  await closed();
  assert.ok(near(await lastView(), moved, 1e-6), '닫을 때 구도를 기억');
  assert.equal(await p.evaluate(() => !!document.querySelector('#hud') && getComputedStyle(document.querySelector('#hud')).display !== 'none'), true, '베이커리 HUD 로 돌아옴');
  step('드래그 · 휠 줌 → ◀ 가게로: 베이커리로 돌아오고 그 구도를 기억', 3);

  // ③ 메뉴로 다시 열기
  await p.evaluate(() => { window.__game.Town.openTown('menu'); });
  const opening = (await town()).cam; // 읽는 중(첫 프레임 전)
  await ready(); await settled();
  const back = (await town()).cam;
  assert.ok(near(opening, moved, 1e-6), `메뉴 → 읽는 동안에도 기억한 구도 ${JSON.stringify(opening)}`);
  assert.ok(near(back, moved, 0.01), `메뉴 → 기억한 구도 그대로 ${JSON.stringify(back)}`);
  await shot('town_return_2_menu');
  step('메뉴로 다시 열기: 문을 거치지 않고 기억한 구도에서 바로(움직임 0)', 2);

  // ④ 가게 문으로 다시: 문 앞 → 기억한 구도
  // 280ms 퇴장 중 이름표·버튼에 남은 pointer-events:auto가 가게 문 탭을 가로챘다.
  // 닫기와 같은 태스크에서 검사해서 느린 러너에서도 타이머가 지난 빈 DOM을 통과시키지 않는다.
  const fade = await p.evaluate(() => {
    const root = document.querySelector('#town');
    const targets = [...root.querySelectorAll('.town-tag, button')].map(el => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, el };
    }).filter(({ x, y, el }) => el.contains(document.elementFromPoint(x, y)));
    window.__game.Town.closeTown();
    const leaks = targets.filter(({ x, y }) => root.contains(document.elementFromPoint(x, y)));
    return {
      closing: root.isConnected && root.classList.contains('out'),
      tags: targets.filter(({ el }) => el.matches('.town-tag')).length,
      buttons: targets.filter(({ el }) => el.matches('button')).length,
      caught: leaks.map(({ el }) => el.dataset.zone || el.id || el.className),
    };
  });
  assert.ok(fade.closing && fade.tags && fade.buttons, JSON.stringify(fade));
  assert.deepEqual(fade.caught, [], '퇴장 중인 마을은 베이커리 터치를 받지 않는다');
  step(`닫는 순간 이름표 ${fade.tags}곳 · 버튼 ${fade.buttons}곳 터치 가로채기 0`, 2);
  await closed();
  const door2 = await firstDoorFrame();
  await settled();
  const out2 = (await town()).cam;
  assert.ok(door2.zoom > out2.zoom + 0.2, `문 앞에서 시작(줌 ${door2.zoom} → ${out2.zoom})`);
  assert.ok(near(out2, moved, 0.02), `기억한 구도로 물러남 ${JSON.stringify(out2)}`);
  step('가게 문으로 다시: 문 앞에서 시작해 기억한 구도로 물러남', 2);

  // ⑤ 뒤로 가기 한 단계씩(웹은 Esc — 안드로이드 뒤로와 같은 main.js goBack)
  const esc = () => p.keyboard.press('Escape');
  await p.evaluate(async () => { const { modal } = await import('./js/ui/ui.js'); modal('e2e 창').id = 'e2e-modal'; });
  await esc();
  assert.ok(await p.$('#e2e-modal') && (await town()), '창이 떠 있으면 마을 그대로(창도 그대로)');
  await p.evaluate(() => document.querySelector('#e2e-modal').remove());
  await tap('#town-deco');
  await p.waitForSelector('#town-edit');
  await esc();
  assert.equal(await p.$('#town-edit'), null, 'Esc → 꾸미기 모드만 끝');
  assert.ok(await town(), '마을은 그대로');
  const bb = await p.evaluate(() => [...document.querySelectorAll('.town-tag[data-zone]')].filter((e) => !e.hidden && e.style.visibility !== 'hidden')
    .map((e) => e.getBoundingClientRect()).find((r) => r.x > 40 && r.y > 120 && r.right < 1240 && r.bottom < 560)); // 화면 안 · HUD 밖 이름표 하나
  assert.ok(bb, '화면 안 구역 이름표');
  await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.waitForFunction(() => window.__game.Town.townState()?.selected, null, { timeout: 4000 });
  await p.waitForTimeout(500);
  await shot('town_return_3_card');
  await esc();
  const st = await town();
  assert.ok(st && !st.selected, 'Esc → 구역 카드만 닫힘');
  assert.equal(await p.$eval('.town-card', (e) => e.hidden), true);
  await esc();
  await closed();
  assert.equal(await p.evaluate(() => window.__game.Town.townBack()), false, '마을이 없으면 townBack 은 false(안드로이드는 앱을 내린다)');
  step('뒤로 가기 한 단계씩: 창 그대로 → 꾸미기 끝 → 구역 카드 닫기 → 마을 닫기 → 베이커리', 6);

  // ⑥ 읽는 중에 닫기(12-17 QA): 닫기를 누른 뒤 정리(280ms)보다 모형 읽기가 먼저 끝나면
  //    손님 모형 없이 그리기 루프가 돌아 drawGL 이 'setting visible' 오류를 냈다(main 에서 45회 중 22회).
  const race = await p.evaluate(async () => {
    const T = window.__game.Town, out = [];
    for (const d of [0, 100, 150, 200, 300, 450]) for (let i = 0; i < 2; i++) {
      const opened = T.openTown('menu');
      if (d) await new Promise((r) => setTimeout(r, d));
      T.closeTown();
      const res = await opened;
      await new Promise((r) => setTimeout(r, 600));
      out.push({ d, res: res === null ? 'null' : typeof res, open: !!T.townState(), dom: !!document.querySelector('#town') });
    }
    return out;
  });
  assert.deepEqual(errors, [], '읽는 중 닫기 → 페이지 오류 0\n' + errors.join('\n'));
  assert.ok(race.every((r) => !r.open && !r.dom), '읽는 중 닫기 → 마을이 남지 않음 ' + JSON.stringify(race));
  await p.evaluate(() => { window.__game.Town.openTown('menu'); });
  await p.waitForFunction(() => { const s = window.__game.Town.townState(); return s && !s.loading && s.frames > 10; }, null, { timeout: 20000 });
  await p.evaluate(() => window.__game.Town.closeTown()); await closed();
  step(`읽는 중 닫기 ${race.length}회(0~450ms): 오류 0 · 마을 남지 않음 · 다시 열면 정상`, 3);

  assert.deepEqual(errors, [], errors.join('\n'));
  step('페이지 오류 0');
  console.log(`town_return_e2e: ${checks} checks OK`);
} finally {
  await browser.close();
  server.close();
}
