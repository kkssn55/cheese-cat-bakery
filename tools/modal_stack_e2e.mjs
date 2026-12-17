#!/usr/bin/env node
// 창 위에 창(12-17 QA P0 '모달 잔상') e2e: 목록 창(#layer-pop)에서 모달(#layer-modal)을 열면
// 아래 창의 틀 · 목록 · 딤이 모달 둘레로 비쳐 두 겹으로 보였다.
//  - 모달이 떠 있는 동안 #layer-pop 의 창은 보이지 않는다(visibility). 모달 가운데는 모달이 받는다.
//  - 모달을 닫으면 아래 창이 같은 자리로 다시 보인다(닫히지 않는다).
//  640×360 · 852×393(좌우 59 · 아래 21) · 1280×720. 게임 방법(설정) · 미니게임 3종 · 이웃 가게 방문.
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
// dialog.webp 가운데 리본은 높이 22%까지 내려온다. 요소 상자 대신 실제 제목 행을 잰다.
async function checkTitle(label) {
  const m = await p.evaluate(async () => {
    await document.fonts.ready;
    const panel = document.querySelector('#layer-modal .modal');
    const title = panel.querySelector('h2');
    const range = document.createRange();
    range.selectNodeContents(title);
    const text = range.getBoundingClientRect(), frame = panel.getBoundingClientRect();
    const hits = [...panel.querySelectorAll('button, canvas')].map((el) => el.getBoundingClientRect());
    return {
      title: title.innerText, top: (text.top - frame.top) / frame.height,
      fits: text.width > 0 && text.height > 0 && text.left >= frame.left && text.right <= frame.right
        && text.bottom <= title.nextElementSibling.getBoundingClientRect().top
        && panel.scrollWidth <= panel.clientWidth && panel.scrollHeight <= panel.clientHeight,
      targets: hits.length > 0 && hits.every((r) => r.width >= 44 && r.height >= 44 && r.bottom <= frame.bottom),
    };
  });
  assert.ok(m.top >= 0.22 && m.fits && m.targets, `${label} 리본·본문 여백과 터치 영역 ${JSON.stringify(m)}`);
  checks++;
}
const miniRoute = (id) => async () => {
  await open(async () => (await import('./js/ui/meta_ui.js')).openMini());
  await tap(`[data-mini="${id}"]:not([disabled])`);
};
const ROUTES = {
  howto: async () => { await open(() => window.__game.UI.openSettings()); await tap('#btn-howto'); },
  mini: miniRoute('catch'), match: miniRoute('match'), timing: miniRoute('timing'),
  visit: async () => { await open(async () => (await import('./js/ui/social_ui.js')).openSocial('visit')); await tap('.neighbor[data-shop]'); },
};

// 복귀 보상이 이미 열린 도움말 위에 뜨는 경우. 실제 받기와 닫기를 차례로 누른다.
async function nested(w, sa) {
  await ROUTES.howto();
  await p.waitForSelector('#howto-ok');
  await p.evaluate(() => {
    const { S, UI } = window.__game;
    const modal = document.querySelector('#layer-modal .guide-dialog');
    const settings = document.querySelector('.settings-panel .panel-body');
    window.oldLayers = { modal, settings, y: settings.scrollTop };
    S.pendingAway = { sec: 1800, gold: 31, visits: 11, love: 1, clean: 88, ratePerTick: 1.2 };
    UI.showOffline(S.pendingAway);
  });
  await p.waitForSelector('#offline-claim');
  await p.waitForTimeout(350);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/modal_return_${w}.png` });
  const result = await p.evaluate(([l, r, b]) => {
    const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible';
    const modals = [...document.querySelectorAll('#layer-modal > .modal-wrap')];
    const underneath = document.querySelector('#howto-ok');
    underneath.focus();
    const rr = document.querySelector('#offline-claim').getBoundingClientRect();
    return {
      count: modals.length, visible: modals.filter(visible).length, lower: visible(underneath),
      focus: document.activeElement === underneath,
      target: document.elementFromPoint(rr.x+rr.width/2, rr.y+rr.height/2)?.closest('button')?.id,
      safe: [...modals.at(-1).querySelectorAll('button')].every(el => {
        const d = el.getBoundingClientRect();
        return d.left >= l && d.right <= innerWidth-r && d.top >= 0 && d.bottom <= innerHeight-b
          && d.height >= 44 && d.width >= 44;
      }),
    };
  },sa);
  assert.deepEqual(result, { count: 2, visible: 1, lower: false, focus: false, target: 'offline-claim', safe: true }, `${w} 도움말 위 복귀 보상 ${JSON.stringify(result)}`);
  await p.click('#offline-claim');
  await p.waitForSelector('#howto-ok');
  assert.ok(await p.evaluate(() => {
    const { modal } = window.oldLayers;
    return !__game.S.pendingAway && modal.isConnected && document.querySelector('#layer-modal > :only-child') === modal;
  }), `${w} 보상 닫은 뒤 원래 도움말 한 장`);
  await p.click('#howto-ok');
  await p.waitForSelector('#btn-howto');
  assert.ok(await p.evaluate(() => {
    const { settings, y } = window.oldLayers;
    delete window.oldLayers;
    const box = document.querySelector('#stage').getBoundingClientRect();
    return settings.isConnected && settings.scrollTop === y && !document.querySelector('#layer-modal > *')
      && Math.abs(box.x) < 1 && Math.abs(box.y) < 1;
  }), `${w} 설정의 같은 창과 스크롤 위치 복구`);
  await p.evaluate(() => window.__game.UI.closeLive());
  checks += 3;
}

try {
  await newGame(p, url);
  await p.evaluate(() => { window.__game.S.gold += 5000; window.__game.S.gems += 50; window.__game.S.energy = 99; });
  for (const [w, hgt, sa] of [[640, 360, [0, 0, 0]], [852, 393, [59, 59, 21]], [1280, 720, [0, 0, 0]]]) {
    await p.setViewportSize({ width: w, height: hgt });
    await p.evaluate(([l, r, b]) => { const s = document.documentElement.style; s.setProperty('--sal', l + 'px'); s.setProperty('--sar', r + 'px'); s.setProperty('--sab', b + 'px'); dispatchEvent(new Event('resize')); }, sa);
    await p.waitForTimeout(300);
    await nested(w, sa);
    for (const [name, route] of Object.entries(ROUTES)) {
      if (!['howto', 'visit'].includes(name)) await p.evaluate(() => { window.__game.S.energy = 30; });
      await route();
      await p.waitForSelector('#layer-modal > .modal-wrap', { timeout: 8000 });
      await p.waitForTimeout(400);
      const on = await state();
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/modal_stack_${name}_${w}.png` });
      assert.ok(on.pop >= 1 && on.modal, `${w} ${name}: 목록 창 위에 모달 ${JSON.stringify(on)}`);
      assert.equal(on.popVisible, 0, `${w} ${name}: 모달 뒤 창이 비치지 않음 ${JSON.stringify(on)}`);
      assert.equal(on.top, true, `${w} ${name}: 모달 가운데는 모달이 받음`);
      if (name !== 'howto') await checkTitle(`${w} ${name}`);
      if (['mini', 'match', 'timing'].includes(name)) {
        await open(async () => (await import('./js/ui/minigames.js')).debugFinish(0.75, 9));
        await p.waitForSelector('#mini-done');
        await checkTitle(`${w} ${name} 결과`);
        if (SHOTS) await p.screenshot({ path: `${SHOTS}/modal_stack_${name}_done_${w}.png` });
        await tap('#mini-done');
      } else {
        await p.evaluate(() => document.querySelectorAll('#layer-modal > *').forEach((e) => e.remove()));
      }
      await p.waitForTimeout(100);
      const off = await state();
      assert.ok(off.pop >= 1 && off.popVisible === off.pop, `${w} ${name}: 모달을 닫으면 아래 창이 다시 보임 ${JSON.stringify(off)}`);
      await p.evaluate(async () => (await import('./js/ui/ui.js')).closeLive());
      checks += 4;
    }
  }
  assert.deepEqual(errors, [], errors.join('\n'));
  checks++;
  console.log(`modal_stack_e2e: ${checks} checks OK (3 크기 × 5 경로, 보상·도움말·설정 복귀, 모달 뒤 창 비침 0 · 제목 21곳)`);
} finally {
  await browser.close();
  server.close();
}
