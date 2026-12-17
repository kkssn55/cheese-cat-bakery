#!/usr/bin/env node
// 공통 패널 주기 갱신(12-17 QA '주기 갱신과 조작 요소 유지' — 공통 패널 불합격):
// ui.js 의 300ms 갱신이 창 본문을 통째로 새 DOM 으로 바꿔, 누르려던 버튼 · 탭 · 포커스가 1초 안에 모두 사라졌다.
// 같은 측정: 창을 열고 350ms 뒤 버튼에 포커스 → 손대지 않고 950ms → 시험용 골드 99 · 젤리 7 을 더해 잔액만 바꾼다.
//  - 기존 버튼 · 탭 참조가 그대로 붙어 있고(isConnected · 같은 창), 포커스가 그 버튼에 남는다
//  - 바뀐 잔액은 화면에 반영된다(버튼 활성 · 금액). 남은 버튼을 누르면 지금 상태로 동작한다(오래된 처리기 아님)
//   node tools/panel_keep_e2e.mjs          (PANEL_KEEP_SHOTS=폴더 → 검수 스크린샷)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { serve, newGame } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { server, url } = serve();
const browser = await chromium.launch();
const SHOTS = process.env.PANEL_KEEP_SHOTS;
const REPORT = !!process.env.PANEL_KEEP_REPORT; // 단정하지 않고 수치만 적는다(수정 전 재현용)
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const step = (s) => console.log('  ✓', s);

// [이름, 여는 코드(페이지 안에서), 포커스를 둘 버튼]
const SCREENS = [
  ['설정', 'UI.openSettings()', '#set-sound'],
  ['앨범', "UI.openCards('cards')", '.tabs .chip.on'],
  ['출석 · 미션', "M.openEvents('daily')", '#daily-more'],
  ['정직원', "UI.openHire('staff')", '.tabs .chip.on'],
  ['아르바이트생', "UI.openHire('helpers')", '#tab-helpers'],
  ['가게 꾸미기', 'UI.openDecor()', '.decor-list button'],
  ['반자동 수입', 'UI.openIncome()', '#income-expand'],
];
const SIZES = [[640, 360, null], [852, 393, { l: 59, r: 59, t: 0, b: 21 }], [1280, 720, null]];

let errors = [];
try {
  for (const [W, H, inset] of SIZES) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    p.on('pageerror', (e) => errors.push(e.message));
    await newGame(p, url);
    await p.setViewportSize({ width: W, height: H });
    if (inset) await p.evaluate((v) => { for (const [k, n] of Object.entries(v)) document.documentElement.style.setProperty('--sa' + k, n + 'px'); dispatchEvent(new Event('resize')); }, inset);
    await p.evaluate(async () => {
      window.M = await import('./js/ui/meta_ui.js'); window.UI = __game.UI;
      const S = __game.S; S.gold = 500; S.gems = 40; S.goal.i = Math.max(S.goal.i, 30); // 확장 · 알바 버튼이 보이는 단계
    });
    for (const [name, open, sel] of SCREENS) {
      await p.evaluate((code) => { UI.closeLive(); new Function(code)(); }, open);
      await p.waitForTimeout(350);
      const r = await p.evaluate(async (sel) => {
        const panel = document.querySelector('#layer-pop .panel');
        const refs = [...panel.querySelectorAll('.panel-body button, .panel-body input')];
        const target = panel.querySelector(sel.startsWith('#') ? sel : '.panel-body ' + sel);
        target.focus({ preventScroll: true });
        const body = panel.querySelector('.panel-body'), first = body.firstElementChild;
        await new Promise((ok) => setTimeout(ok, 950));
        const quiet = { kept: refs.filter((b) => b.isConnected && b.closest('.panel') === panel).length, focus: document.activeElement === target, first: first.isConnected };
        __game.S.gold += 99; __game.S.gems += 7;
        await new Promise((ok) => setTimeout(ok, 700));
        return { total: refs.length, quiet, after: { kept: refs.filter((b) => b.isConnected && b.closest('.panel') === panel).length, focus: document.activeElement === target, first: first.isConnected }, label: target.textContent.trim().slice(0, 12) };
      }, sel);
      if (REPORT) { console.log(`  · ${W}×${H} ${name}: 950ms 뒤 ${r.quiet.kept}/${r.total} 포커스 ${r.quiet.focus ? '유지' : '소실'} · 잔액 변경 뒤 ${r.after.kept}/${r.total} 포커스 ${r.after.focus ? '유지' : '소실'}`); continue; }
      assert.ok(r.total > 0, `${name}: 버튼이 있다`);
      assert.deepEqual(r.quiet, { kept: r.total, focus: true, first: true }, `${W}×${H} ${name}: 손대지 않은 950ms 동안 버튼 ${r.total}개 · 포커스 유지`);
      assert.deepEqual(r.after, { kept: r.total, focus: true, first: true }, `${W}×${H} ${name}: 잔액만 바뀐 뒤에도 버튼 ${r.total}개 · 포커스 유지`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name.replace(/[^가-힣a-z]/gi, '')}_${W}.png` });
      step(`${W}×${H} ${name}: 버튼 ${r.total}/${r.total} · 포커스('${r.label}') 유지`);
    }

    if (REPORT) { await p.close(); continue; }
    // 잔액이 바뀌면 같은 버튼이 지금 상태를 따른다: 모자라면 꺼지고, 채우면 켜지고, 누르면 지금 값으로 고용한다
    const hire = await p.evaluate(async () => {
      UI.closeLive(); const S = __game.S;
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      UI.openHire('staff');
      const btn = document.querySelector('[data-hire]'); const id = btn.dataset.hire;
      S.gold = 0; await wait(700); const off = btn.disabled && btn.isConnected;
      S.gold = 999999; await wait(700); const on = !btn.disabled && btn.isConnected && btn === document.querySelector(`[data-hire="${id}"]`);
      btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 }));
      await wait(400);
      return { off, on, hired: !!S.staff[id], spent: S.gold < 999999 };
    });
    assert.deepEqual(hire, { off: true, on: true, hired: true, spent: true }, '남은 고용 버튼이 지금 잔액으로 동작');
    step(`${W}×${H} 정직원: 같은 버튼이 잔액에 따라 꺼짐 → 켜짐, 눌러서 고용`);

    // 설정 스위치: 같은 노드를 두 번 눌러 켜고 끈다(처리기가 매번 지금 값을 읽는다)
    const sw = await p.evaluate(async () => {
      UI.closeLive(); const S = __game.S, v0 = S.settings.sound;
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      UI.openSettings(); const el = document.querySelector('#set-sound');
      const tap = () => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 }));
      tap(); await wait(400); const a = [S.settings.sound, el.getAttribute('aria-checked'), el === document.querySelector('#set-sound')];
      tap(); await wait(400); const b = [S.settings.sound, el.getAttribute('aria-checked'), el === document.querySelector('#set-sound')];
      return { v0, a, b };
    });
    assert.deepEqual(sw.a, [!sw.v0, String(!sw.v0), true]);
    assert.deepEqual(sw.b, [sw.v0, String(sw.v0), true]);
    step(`${W}×${H} 설정: 같은 스위치를 두 번 눌러 켜고 끔(표시도 따라감)`);
    await p.close();
  }
  assert.deepEqual(errors, [], '페이지 오류 없음');
} finally {
  await browser.close(); server.close();
}
