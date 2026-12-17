#!/usr/bin/env node
// 창 위에 창(12-17 QA P0 '모달 잔상') e2e: 목록 창(#layer-pop)에서 모달(#layer-modal)을 열면
// 아래 창의 틀 · 목록 · 딤이 모달 둘레로 비쳐 두 겹으로 보였다.
//  - 모달이 떠 있는 동안 #layer-pop 의 창은 보이지 않는다(visibility). 모달 가운데는 모달이 받는다.
//  - 모달을 닫으면 아래 창이 같은 자리로 다시 보인다(닫히지 않는다).
//  640×360 · 852×393(좌우 59 · 아래 21) · 1280×720. 게임 방법(설정) · 미니게임 · 이웃 가게 방문 세 경로.
//   node tools/modal_stack_e2e.mjs        (MODAL_STACK_SHOTS=폴더 → 스크린샷)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, newGame } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const SHOTS = process.env.MODAL_STACK_SHOTS;
let checks = 0;

const state = () => p.evaluate(() => {
  const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible';
  const pop = [...document.querySelectorAll('#layer-pop > *')];
  const modal = document.querySelector('#layer-modal > .modal-wrap .modal');
  let top = null;
  if (modal) { const r = modal.getBoundingClientRect(); top = !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#layer-modal'); }
  return { pop: pop.length, popVisible: pop.filter(vis).length, modal: !!modal, top };
});
const open = (fn) => p.evaluate(fn);
const tap = async (sel) => { await p.waitForSelector(sel, { timeout: 8000 }); await p.dispatchEvent(sel, 'pointerdown'); };
const ROUTES = {
  howto: async () => { await open(() => window.__game.UI.openSettings()); await tap('#btn-howto'); },
  mini: async () => { await open(async () => (await import('./js/ui/meta_ui.js')).openMini()); await tap('[data-mini]:not([disabled])'); },
  visit: async () => { await open(async () => (await import('./js/ui/social_ui.js')).openSocial('visit')); await tap('.neighbor[data-shop]'); },
};

try {
  await newGame(p, url);
  await p.evaluate(() => { window.__game.S.gold += 5000; window.__game.S.gems += 50; window.__game.S.energy = 99; });
  for (const [w, hgt, sa] of [[640, 360, [0, 0, 0]], [852, 393, [59, 59, 21]], [1280, 720, [0, 0, 0]]]) {
    await p.setViewportSize({ width: w, height: hgt });
    await p.evaluate(([l, r, b]) => { const s = document.documentElement.style; s.setProperty('--sal', l + 'px'); s.setProperty('--sar', r + 'px'); s.setProperty('--sab', b + 'px'); dispatchEvent(new Event('resize')); }, sa);
    await p.waitForTimeout(300);
    for (const [name, route] of Object.entries(ROUTES)) {
      await route();
      await p.waitForSelector('#layer-modal > .modal-wrap', { timeout: 8000 });
      await p.waitForTimeout(400);
      const on = await state();
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/modal_stack_${name}_${w}.png` });
      assert.ok(on.pop >= 1 && on.modal, `${w} ${name}: 목록 창 위에 모달 ${JSON.stringify(on)}`);
      assert.equal(on.popVisible, 0, `${w} ${name}: 모달 뒤 창이 비치지 않음 ${JSON.stringify(on)}`);
      assert.equal(on.top, true, `${w} ${name}: 모달 가운데는 모달이 받음`);
      await p.evaluate(() => document.querySelectorAll('#layer-modal > *').forEach((e) => e.remove()));
      await p.waitForTimeout(100);
      const off = await state();
      assert.ok(off.pop >= 1 && off.popVisible === off.pop, `${w} ${name}: 모달을 닫으면 아래 창이 다시 보임 ${JSON.stringify(off)}`);
      await p.evaluate(async () => (await import('./js/ui/ui.js')).closeLive());
      checks += 4;
    }
  }
  assert.deepEqual(errors, [], errors.join('\n'));
  checks++;
  console.log(`modal_stack_e2e: ${checks} checks OK (3 크기 × 3 경로, 모달 뒤 창 비침 0)`);
} finally {
  await browser.close();
  server.close();
}
