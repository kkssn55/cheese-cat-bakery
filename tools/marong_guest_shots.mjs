// 이웃 마롱 손님 검수 샷: 가게(마롱 손님 · 첫 방문 알림) + 마을(이웃 마롱 산책 그림) 3장.
//   node tools/marong_guest_shots.mjs [출력 폴더=docs/screenshots]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { serve, newGame, ROOT } from './deco_harness.mjs';
import { lateState } from './town_audit.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'docs/screenshots'));
fs.mkdirSync(OUT, { recursive: true });
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
const M = {};
try {
  await newGame(p, url);
  // 엔딩 전: 마롱은 안 온다
  M.before = await p.evaluate(async () => { const { CUSTOMER_BY_ID } = await import('./js/data/customers.js'); return CUSTOMER_BY_ID.marong.cond(__game.S); });
  const st = lateState();
  await p.evaluate((st) => {
    const S = __game.S;
    Object.assign(S, { gold: 5e6, gems: 2e4, shopLv: st.shopLv, goal: { ...S.goal, ...st.goal }, land: st.land, stats: { ...S.stats, ...st.stats } });
    S.events = { ...(S.events || {}), neighbors: ['marong'] };
    __game.G.world.customers.length = 0;
  }, st);
  M.after = await p.evaluate(async () => { const { CUSTOMER_BY_ID } = await import('./js/data/customers.js'); return CUSTOMER_BY_ID.marong.cond(__game.S); });
  // 알림은 버스(core/bus.js 'toast')로 센다 — 화면 알림은 줄을 서서 하나씩 뜬다. 앞 알림(시작 포토카드)이 다 지나간 뒤 마롱을 부른다.
  await p.evaluate(async () => { const { on } = await import('./js/core/bus.js'); window.__toasts = []; on('toast', (m) => window.__toasts.push(m)); });
  await p.waitForFunction(async () => { const u = await import('./js/ui/ui.js'); const t = u.toastState(); return !t.shown && !t.queued; }, null, { timeout: 30000 });
  const toasts = () => window.__toasts.splice(0);
  await p.evaluate(async () => { const W = await import('./js/game/world.js'); W.spawnCustomer('marong'); });
  await p.waitForTimeout(250);
  M.toast1 = await p.evaluate(toasts);
  await p.waitForTimeout(1200);
  await p.evaluate(async () => { const W = await import('./js/game/world.js'); for (let i = 0; i < 3; i++) { await new Promise((r) => setTimeout(r, 500)); W.spawnCustomer(); } });
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(OUT, 'marong_guest_shop.png') });
  M.shop = await p.evaluate(async () => {
    const w = __game.G.world;
    const m = w.customers.filter((c) => c.kind === 'marong');
    return { marong: m.length, kinds: w.customers.map((c) => c.kind), day: __game.S.events.marongDay };
  });
  // 같은 날 두 번째 방문: 알림 없음
  await p.evaluate(async () => { const W = await import('./js/game/world.js'); __game.G.world.customers.length = 0; W.spawnCustomer('marong'); });
  await p.waitForTimeout(250);
  M.toast2 = await p.evaluate(toasts);
  // 한 번에 한 마리: 마롱이 가게에 있으면 다시 고르지 않는다(1000번 뽑아 본다 — spawnCustomer 가 자리 · 통로를 비워 두고)
  M.solo = await p.evaluate(async () => {
    const W = await import('./js/game/world.js'), w = __game.G.world; let again = 0, got = 0;
    for (let i = 0; i < 400; i++) { w.customers.length = 0; const a = W.spawnCustomer('marong'); a.state = 'wait'; const b = W.spawnCustomer(); if (b) { got++; if (b.kind === 'marong') again++; } }
    let alone = 0; for (let i = 0; i < 400; i++) { w.customers.length = 0; const b = W.spawnCustomer(); if (b?.kind === 'marong') alone++; }
    w.customers.length = 0;
    return { got, again, alone };
  });
  // 마을: 이웃 마롱 산책
  await p.evaluate(() => __game.Town.openTown('menu'));
  await p.waitForFunction(() => { const t = __game.Town.townState(); return t && !t.loading && t.frames > 30 && t.previewReady; }, null, { timeout: 240000 });
  const look = async (name, cx, cz, zoom) => {
    await p.evaluate(([cx, cz, zoom]) => import('./js/ui/town.js').then((m) => m.townLook(cx, cz, zoom)), [cx, cz, zoom]);
    await p.waitForTimeout(1400);
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    const s = await p.evaluate(() => { const t = __game.Town.townState(); return { neighbor: t.neighbor, mover: t.movers.find((m) => m.kind === 'neighbor') || null, calls: t.calls }; });
    console.log('  ✓', name, JSON.stringify(s));
    return s;
  };
  M.town_all = await look('marong_town_all', 0, 3, 0.55);
  const n = M.town_all.neighbor;
  M.town_near = await look('marong_town_near', n.x, n.z, 1.4);
  await p.waitForTimeout(4000);
  const n2 = (await p.evaluate(() => __game.Town.townState().neighbor));
  M.town_walk = await look('marong_town_walk', n2.x, n2.z, 1);
  M.sprite = await p.evaluate(async () => (await import('./js/ui/town.js')).townState().movers.filter((m) => m.kind === 'neighbor').map((m) => m.sticker));
  console.log(JSON.stringify(M, null, 1));
  if (errors.length) throw new Error('콘솔 오류: ' + errors.join(' | '));
  fs.writeFileSync(path.join(OUT, 'marong_guest_shots.json'), JSON.stringify(M, null, 1));
} catch (e) {
  console.log('실패:', e.message, JSON.stringify(M)); process.exitCode = 1;
} finally { await browser.close(); server.close(); }
