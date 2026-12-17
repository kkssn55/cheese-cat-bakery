// 선물 창(출석 7일 · 일일 미션 · 냥패스 20칸) 보상 표기(12-17 QA P0): 실제로 주는 보상(meta.js grant)마다
// 이름과 숫자가 같이 보이고(줄임 'K' 없이), 640×360 · 852×393(안전영역)에서 보상 글자가 10px 이상이며 칸 밖으로 넘치지 않는다.
//   node tools/gift_reward_e2e.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, newGame } from './deco_harness.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const VIEWS = [[640, 360, [0, 0, 0]], [852, 393, [59, 59, 21]]];
const MIN_PX = 10; // mobile_qa_test HUD 최소 글자와 같은 기준
const { server, url } = serve();
const browser = await chromium.launch();
const fails = [];
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => errors.push(e.message));
  await newGame(p, url);
  for (const [w, h, sa] of VIEWS) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(([l, r, b]) => {
      const s = document.documentElement.style;
      s.setProperty('--sal', l + 'px'); s.setProperty('--sar', r + 'px'); s.setProperty('--sab', b + 'px');
      dispatchEvent(new Event('resize'));
    }, sa);
    await p.waitForTimeout(300);
    for (const tab of ['daily', 'pass']) {
      await p.evaluate(async (tab) => (await import('./js/ui/meta_ui.js')).openEvents(tab), tab);
      await p.waitForTimeout(600);
      const m = await p.evaluate(async (tab) => {
        const M = await import('./js/data/meta.js');
        const NAME = { gold: '골드', gems: '냥젤리', energy: '행동력', token: '시즌 토큰', landmark: '랜드마크', theme: '테마' };
        const cells = tab === 'daily'
          ? [...[...document.querySelectorAll('.event-panel .attend .day')].map((el, i) => [el, M.ATTEND[i], `출석 ${i + 1}일`]),
             ...[...document.querySelectorAll('.event-panel .missions .list-row')].map((el, i) => [el.querySelector('button, .tag'), { gems: M.MISSIONS[i].gems, token: M.MISSIONS[i].token ?? M.MISSION_TOKEN }, '미션 ' + M.MISSIONS[i].id])]
          : [...document.querySelectorAll('.event-panel .pass-cell')].map((el) => { const [tr, i] = el.dataset.pass.split('-'); return [el, M.PASS[+i][tr], `패스 Lv.${+i + 1} ${tr}`]; });
        const o = { cells: 0, parts: 0, missing: [], minPx: 99, over: [] };
        for (const [el, rw, label] of cells) {
          if (!el || el.matches('.tag')) continue; // 이미 받은 미션은 '완료' 표시
          o.cells++;
          const txt = el.textContent.replace(/\s+/g, ' ');
          for (const k of Object.keys(rw).filter((k) => rw[k])) {
            o.parts++;
            const num = typeof rw[k] === 'number' ? rw[k].toLocaleString('ko-KR') : null;
            const okNum = num == null || txt.includes(num);
            const okName = txt.includes(NAME[k]) && (k !== 'theme' || txt.includes(M.THEME_BY_ID[rw[k]].name));
            if (!okNum || !okName) o.missing.push(`${label} ${NAME[k]}${num ? ' ' + num : ''}${okName ? '' : ' 이름없음'}${okNum ? '' : ' 숫자없음'}`);
          }
          const box = el.getBoundingClientRect();
          for (const t of el.querySelectorAll('.reward, .reward *')) {
            if (![...t.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
            const r = t.getBoundingClientRect();
            o.minPx = Math.min(o.minPx, +(parseFloat(getComputedStyle(t).fontSize) * (r.width / (t.offsetWidth || 1))).toFixed(2));
            if (r.left < box.left - 1 || r.right > box.right + 1) o.over.push(`${label} '${t.textContent}'`);
          }
        }
        return o;
      }, tab);
      const tag = `${w}×${h} ${tab}`;
      if (!m.cells || m.missing.length) fails.push(`${tag} 이름/숫자 빠짐 ${m.missing.length}/${m.parts}: ${m.missing.slice(0, 6).join(', ')}`);
      if (m.minPx < MIN_PX) fails.push(`${tag} 보상 글자 ${m.minPx}px < ${MIN_PX}px`);
      if (m.over.length) fails.push(`${tag} 칸 밖으로 넘친 보상 ${m.over.length}: ${m.over.slice(0, 4).join(', ')}`);
      if (m.cells && !m.missing.length && m.minPx >= MIN_PX && !m.over.length)
        console.log(`  ✓ ${tag}: 칸 ${m.cells} · 보상 ${m.parts}개 이름·숫자 모두 보임 · 최소 글자 ${m.minPx}px · 넘침 0`);
      await p.evaluate(async () => (await import('./js/ui/ui.js')).closeLive());
    }
  }
  assert.deepEqual(errors, [], '페이지 오류');
} finally { await browser.close(); server.close(); }
assert.deepEqual(fails, [], '선물 창 보상 표기:\n' + fails.join('\n'));
console.log('PASS');
