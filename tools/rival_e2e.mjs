#!/usr/bin/env node
// 옆 가게 라이벌 오픈 · 공유 카드 · 유입 화면 e2e(헤드리스 브라우저, 실제 앱). 규칙 단위 시험은 tools/rival_share_growth.test.mjs.
//  ① 이벤트 시작일이 없으면(기본, needs:human) 마을 '라이벌' 버튼 · 이벤트 탭 카드가 없다
//  ② 시작일을 오늘로 두면: 마을 버튼 → 선물 › 이벤트 탭 맨 위 라이벌 카드(과제 3개 · 도장 상점 4종 · 기념 세트는 스토어 등록 전이라 숨김)
//  ③ 도장 상점: 도장 부족이면 버튼 잠김 → 도장 채우고 교환 → 마을 꾸미기 보관함(S.deco) +1 · 다시 열면 '받음'
//  ④ 내 고양이 카드: 미리보기 이미지 1200×675 · 이름 보이기 기본 끔 · 세로 전환 1080×1350 · 공유 버튼 3개
//  ⑥ HUD 메뉴 '마을 꾸미기' → 마을이 열리고 마을 꾸미기 상점(#104 town_edit, 산 장식을 마을에 바로 놓는 상점)이 뜬다
//  ⑤ 유입: ?c=profile&coat=calico&utm_source=x 로 새로 시작 → S.growth 기록 · 환영 장식(삼색 → p_cat_calico) 1개 · 클라우드 세이브(exportSave)에는 growth 없음
//  ⑦ 마롱의 리턴 매치(2회차): 1회차 3승 4무로 끝남 → 이벤트 카드에 짧은 우정 엔딩('3승 — 1승만 더') → 2회차 시작 → 마을 이름표 '마롱의 리턴 매치'
//     · 카드 제목 · '지난 대결 3승 이어 옴' · 1회차에 받은 장식은 '받음'
//  ⑧ 대결을 열지 않아도 마지막 과제 정산 → 재실행 뒤 앨범에 '라이벌은 친구' 한 장
//  ⑨ 첫 가게 목표 → 대결 없이 카드 미리보기 → 공유 문구를 새 게임에 붙여넣어 같은 털색으로 시작
//  ⑩ Capacitor App 모의 브리지로 종료 상태에서 연 링크와 앱 실행 중 받은 링크 검사
//   node tools/rival_e2e.mjs            (RIVAL_SHOTS=폴더 → 이벤트 카드 · 공유 카드 창 스크린샷)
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
const tap = (sel) => p.dispatchEvent(sel, 'pointerdown');
let checks = 0;
const SHOTS = process.env.RIVAL_SHOTS;
const shot = (name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
const step = (name, n = 1) => { checks += n; console.log('  ✓', name); };
const closeAll = () => p.evaluate(() => { document.querySelectorAll('.modal-wrap, .panel-wrap').forEach((e) => e.remove()); });
const openTownUI = () => p.evaluate(async () => { const m = await import('./js/ui/town.js'); if (!m.townOpen()) m.openTown(); });

// 첫 진행에는 마을 버튼이 한 개 더 있다. 읽는 순서와 화면 위치를 함께 확인한다.
async function checkShareActions(page, orientation) {
  const card = page.locator('.share-card-modal');
  assert.equal(await card.locator('#share-size').innerText(), orientation);
  assert.doesNotMatch(await card.innerText(), /\d+\s*[×x]\s*\d+/, '공유 창에 해상도 숫자 없음');
  const geometry = await card.locator('.modal').evaluate(async (el) => {
    await document.fonts.ready;
    const box = el.getBoundingClientRect();
    const title = el.querySelector('.modal-msg');
    const range = document.createRange();
    range.selectNodeContents(title);
    const label = range.getBoundingClientRect(), preview = el.querySelector('.share-preview').getBoundingClientRect();
    const targets = [...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
    return {
      scroll: [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight],
      title: (label.top - box.top) / box.height,
      preview: preview.height > 0 && preview.top >= label.bottom,
      buttons: targets.every((r) => r.left >= box.left && r.right <= box.right && r.bottom <= box.bottom
        && r.height >= 44 && r.width >= 44),
    };
  });
  assert.deepEqual(geometry.scroll, [0, 0], '공유 창 안에서 불필요한 스크롤 없음');
  assert.ok(geometry.title >= .17 && geometry.preview && geometry.buttons,
    `리본 아래 제목과 미리보기, 터치 영역 ${JSON.stringify(geometry)}`);
  const close = card.locator('#share-close');
  assert.equal(await close.innerText(), '닫기');
  assert.ok(await close.evaluate((btn) => {
    const r = btn.getBoundingClientRect();
    return !btn.nextElementSibling && [...btn.parentElement.children].every((other) => {
      if (other === btn) return true;
      const b = other.getBoundingClientRect();
      return b.right <= r.left && Math.abs(b.top - r.top) < 1;
    });
  }), '닫기는 같은 줄의 맨 오른쪽');
}

try {
  await newGame(p, url);
  await p.evaluate(async () => { window.__T = await import('./js/ui/town.js'); }); // waitForFunction 은 async 판정을 기다리지 않는다(Promise 는 늘 참) → 판정은 동기로
  // ① 기본: 열리지 않음
  await openTownUI();
  await p.waitForSelector('#town-rival', { state: 'attached' });
  assert.equal(await p.$eval('#town-rival', (e) => e.hidden), true, '시작일 없으면 라이벌 버튼 숨김');
  await p.evaluate(() => import('./js/ui/meta_ui.js').then((m) => m.openEvents('event')));
  await p.waitForTimeout(200);
  assert.equal(await p.$('#rival-card'), null, '시작일 없으면 이벤트 카드 없음');
  await closeAll();
  step('시작일 없음(기본) → 라이벌 버튼 · 이벤트 카드 없음', 2);

  // ①-2 D0 가판: 확장 예정지(lot)를 가진 마을에서 이벤트 기간에만 마롱의 마카롱 살롱 가판 + 이름표
  const stallOf = () => p.evaluate(async () => {
    const [{ plotGLBList }, { S }] = await Promise.all([import('./js/game/town_layer.js'), import('./js/core/state.js')]);
    const tag = document.querySelector('#town-rival-tag');
    return { glb: plotGLBList(S).some((e) => e[1] === 'hamlet_bread_stall' && e[6] === 'rival'), tag: !!tag && !tag.hidden && tag.style.visibility !== 'hidden' };
  });
  await p.evaluate(async () => {
    const { S } = await import('./js/core/state.js');
    S.land = { owned: [...new Set([...(S.land?.owned || ['bakery', 'front']), 'farm', 'shops', 'plaza', 'lot'])] };
    const m = await import('./js/ui/town.js'); m.closeTown?.(); m.openTown();
  });
  await p.waitForFunction(() => { const m = window.__T; return !m.townState()?.loading; }, null, { timeout: 15000 });
  await p.waitForTimeout(400);
  assert.deepEqual(await stallOf(), { glb: false, tag: false }, '시작일 없으면 가판 · 이름표 없음');

  // ② 오늘 시작
  await p.evaluate(async () => {
    const d = await import('./js/data/rival_event.js');
    d.RIVAL_EVENT.start = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  });
  await p.evaluate(() => import('./js/ui/town.js').then((m) => { m.closeTown?.(); m.openTown(); }));
  await p.waitForFunction(() => document.querySelector('#town-rival') && !document.querySelector('#town-rival').hidden, null, { timeout: 8000 });
  await tap('#town-rival');
  await p.waitForSelector('#rival-card');
  const card = await p.evaluate(() => {
    const c = document.querySelector('#rival-card');
    const list = c.parentElement;
    return { first: list.firstElementChild === c, rows: c.querySelectorAll('.list .list-row').length, items: c.querySelectorAll('[data-rival-buy]').length,
      bundle: !!c.querySelector('.rival-bundle'), imgs: [...c.querySelectorAll('.rival-item img')].map((i) => i.getAttribute('src')), share: !!c.querySelector('#cat-card-share') };
  });
  assert.ok(card.first, '이벤트 탭 맨 위');
  assert.equal(card.rows, 3, '오늘 과제 3개');
  assert.equal(card.items, 4, '도장 상점 4종');
  assert.equal(card.bundle, false, '기념 세트는 스토어 등록 전 숨김');
  assert.ok(card.imgs.every((s) => /^assets\/img\/deco\/rv_.+\.webp$/.test(s)), card.imgs.join());
  assert.ok(card.share);
  const imgOk = await p.evaluate(async () => { const ims = [...document.querySelectorAll('#rival-card img')]; await Promise.all(ims.map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))); return ims.every((i) => i.naturalWidth > 0); });
  assert.ok(imgOk, '도장 상점 아이콘 로드');
  step('시작일 = 오늘 → 마을 라이벌 버튼 → 이벤트 탭 맨 위 카드(과제 3 · 도장 상점 4 · 세트 숨김 · 아이콘 로드)', 6);

  // ②-2 D0 가판이 마을에 섰다 → 이름표를 누르면 이벤트 탭
  await closeAll();
  await p.waitForFunction(() => { const m = window.__T; return !m.townState()?.loading && !document.querySelector('#town.loading, .town.loading'); }, null, { timeout: 15000 });
  const [sx, sz] = await p.evaluate(async () => (await import('./js/data/town_plots.js')).RIVAL_STALL_AT);
  await p.evaluate(async ([x, z]) => (await import('./js/ui/town.js')).townLook(x, z, 1.6), [sx, sz]);
  await p.waitForFunction(() => { const t = document.querySelector('#town-rival-tag'); return t && !t.hidden && t.style.visibility !== 'hidden'; }, null, { timeout: 8000 });
  assert.deepEqual(await stallOf(), { glb: true, tag: true }, '이벤트 기간 → 가판 · 이름표');
  await p.waitForTimeout(600);
  await shot('rival_town_stall');
  // ②-3 엔딩 뒤(이웃 마롱): 이벤트가 끝나도 가판이 남고('· 이웃'), 마롱이 마을을 걷는다 · 누르면 마롱의 말 · 라이벌 버튼은 숨김
  const town = () => p.evaluate(async () => (await import('./js/ui/town.js')).townState());
  const settle = () => p.waitForFunction(() => { const s = window.__T.townState(); return s && !s.loading && !document.querySelector('#town.loading'); }, null, { timeout: 20000 });
  assert.equal((await town()).neighbor, null, '엔딩 전에는 마롱이 걷지 않는다');
  await p.evaluate(async () => { const d = await import('./js/data/rival_event.js'); d.RIVAL_EVENT.start = null; window.__game.S.events.neighbors = ['marong']; });
  await p.waitForFunction(() => !!window.__T.townState()?.neighbor, null, { timeout: 20000 }); // 가판 조건이 바뀌면 마을을 다시 세운다
  await settle();
  assert.deepEqual(await stallOf(), { glb: true, tag: true }, '이벤트가 끝나도 이웃 가판 · 이름표');
  assert.equal(await p.$eval('#town-rival-tag', (e) => e.textContent), '🍬 마카롱 살롱 · 이웃');
  assert.equal(await p.$eval('#town-rival', (e) => e.hidden), true, '이벤트가 끝나면 라이벌 버튼 숨김');
  // 마롱을 따라가며 찍는다(걷는 중이면 멈출 때까지 잠깐)
  const look = async (dx = 0, dz = 0, zoom = 1.6) => { const n = (await town()).neighbor; await p.evaluate(async ([x, z, k]) => (await import('./js/ui/town.js')).townLook(x, z, k), [n.x + dx, n.z + dz, zoom]); return n; };
  await p.evaluate(async ([x, z]) => (await import('./js/ui/town.js')).townLook(x, z, 1.6), [sx, sz]);
  await p.waitForFunction(() => { const t = document.querySelector('#town-marong-tag'); return t && !t.hidden; }, null, { timeout: 15000 });
  await look(); await p.waitForTimeout(250); await look();
  await p.waitForFunction(() => { const t = document.querySelector('#town-marong-tag'); return t && !t.hidden; }, null, { timeout: 8000 });
  await shot('rival_neighbor_1_marong');
  await tap('#town-marong-tag');
  // 알림은 한 번에 하나(2.6초)씩, 최대 3개 줄을 선다 — 앞에 판매 알림 등이 있으면 마롱의 말은 ~10초 뒤에 나온다
  await p.waitForFunction(() => [...document.querySelectorAll('.toast, #toast, [class*=toast]')].some((e) => /^마롱:/.test(e.textContent.trim())), null, { timeout: 12000 });
  await shot('rival_neighbor_2_says');
  await p.evaluate(async ([x, z]) => (await import('./js/ui/town.js')).townLook(x + 4, z + 2, 0.9), [sx, sz]);
  await p.waitForTimeout(700);
  await shot('rival_neighbor_3_wide');
  step('엔딩 뒤 이웃 마롱: 이벤트가 끝나도 가판 + \'이웃\' 이름표 · 마롱이 걷고 이름표 · 누르면 마롱의 말 · 라이벌 버튼 숨김', 5);
  // 이벤트 진행 중으로 되돌린다(③ 이 이어서 쓴다)
  await p.evaluate(async () => { const d = await import('./js/data/rival_event.js'); d.RIVAL_EVENT.start = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); delete window.__game.S.events.neighbors; });
  await p.waitForFunction(() => window.__T.townState()?.neighbor === null, null, { timeout: 20000 });
  await settle();
  await p.evaluate(async ([x, z]) => (await import('./js/ui/town.js')).townLook(x, z, 1.6), [sx, sz]);
  await p.waitForFunction(() => { const t = document.querySelector('#town-rival-tag'); return t && !t.hidden && t.style.visibility !== 'hidden'; }, null, { timeout: 8000 });
  await tap('#town-rival-tag');
  await p.waitForSelector('#rival-card'); // 카드는 열어 둔다(③ 도장 상점이 이어서 쓴다)
  step('D0 가판: 시작일 없으면 없음 · 이벤트 기간 확장 예정지에 가판 + 이름표 → 누르면 이벤트 카드', 3);

  // ③ 도장 상점
  assert.equal(await p.$eval('[data-rival-buy="rv_water_bowl"]', (b) => b.disabled), true, '도장 0 → 잠김');
  await p.evaluate(async () => {
    const c = await import('./js/core/rival_event.js');
    c.rivalState(__game.S).stamps += 6;
  });
  await closeAll();
  await p.evaluate(() => import('./js/ui/meta_ui.js').then((m) => m.openEvents('event')));
  await p.waitForSelector('[data-rival-buy="rv_water_bowl"]:not([disabled])');
  const before = await p.evaluate(() => (__game.S.deco?.inv?.rv_water_bowl) || 0);
  await tap('[data-rival-buy="rv_water_bowl"]');
  const after = await p.evaluate(async () => {
    const c = await import('./js/core/rival_event.js');
    const R = c.rivalState(__game.S);
    return { inv: __game.S.deco?.inv?.rv_water_bowl || 0, owned: !!R.owned.rv_water_bowl, left: R.stamps - R.spent };
  });
  assert.equal(after.inv, before + 1, `보관함 ${before} → ${after.inv}`);
  assert.ok(after.owned); assert.equal(after.left, 0);
  await closeAll();
  await p.evaluate(() => import('./js/ui/meta_ui.js').then((m) => m.openEvents('event')));
  await p.waitForSelector('#rival-card');
  assert.equal(await p.$('[data-rival-buy="rv_water_bowl"]'), null, '받은 장식은 버튼 없음');
  if (SHOTS) {
    await p.waitForFunction(() => !__game.Town.townState()?.loading, null, { timeout: 240000 });
    await p.waitForTimeout(2500); // 토스트 · 열림 효과가 지나가게
    await p.evaluate(() => document.querySelector('#rival-card .rival-shop-head')?.scrollIntoView({ block: 'center' }));
    await shot('rival_event_card');
  }
  step('도장 상점: 부족이면 잠김 · 교환 → 보관함 +1 · 도장 차감 · 다시 열면 받음', 4);

  // ④ 공유 카드
  await tap('#cat-card-share');
  await p.waitForSelector('.share-card-modal .share-preview');
  const dim = () => p.evaluate(async () => { const i = document.querySelector('.share-preview'); await (i.complete && i.naturalWidth ? 0 : new Promise((r) => { i.onload = r; })); return [i.naturalWidth, i.naturalHeight]; });
  await p.waitForFunction(() => document.querySelector('.share-preview')?.naturalWidth > 0, null, { timeout: 8000 });
  assert.deepEqual(await dim(), [1200, 675]);
  await checkShareActions(p, '가로');
  assert.equal(await p.$eval('#share-name', (b) => b.classList.contains('on')), false, '이름 보이기 기본 끔');
  assert.equal(await p.$$eval('[data-share]', (bs) => bs.map((b) => b.dataset.share).join()), 'share_sheet,x,threads');
  const src0 = await p.$eval('.share-preview', (i) => i.src);
  await tap('#share-size');
  await p.waitForFunction((s) => document.querySelector('.share-preview').src !== s && document.querySelector('.share-preview').naturalWidth > 0, src0, { timeout: 8000 });
  assert.deepEqual(await dim(), [1080, 1350]);
  await checkShareActions(p, '세로');
  await shot('rival_share_modal');
  await tap('#share-close');
  assert.equal(await p.$('.share-card-modal'), null, '세로 카드 닫기');
  step('가로·세로 방향만 표시, 닫기는 맨 오른쪽에서 동작', 3);
  step('내 고양이 카드: 1200×675 미리보기 · 이름 기본 끔 · 세로 1080×1350 · 공유 버튼 3개', 4);
  await closeAll();

  // ⑥ HUD 메뉴 '마을 꾸미기'
  await p.evaluate(() => import('./js/ui/town.js').then((m) => m.closeTown?.()));
  await p.waitForFunction(() => !__game.Town.townState(), null, { timeout: 10000 });
  await p.evaluate(() => { __game.S.goal.i = 99; }); await p.waitForTimeout(400); // 메뉴 '상점' 묶음이 열린 상태(tools/deco_smoke.mjs 와 같다)
  await tap('#btn-menu');
  await p.waitForSelector('#btn-deco-shop:not([hidden])');
  await tap('#btn-deco-shop');
  await p.waitForSelector('.tdeco-shop-panel');
  const menuShop = await p.evaluate(() => ({ town: !!__game.Town.townState(), old: !!document.querySelector('.deco-panel') }));
  assert.ok(menuShop.town, '마을이 열린다'); assert.equal(menuShop.old, false, '#100 상점 창은 안 뜬다');
  step(`메뉴 '마을 꾸미기' → 마을 + 마을 꾸미기 상점(#104) · #100 상점 창 없음`, 2);
  await closeAll();

  // ⑤ 유입(새 기기에서 공유 링크로 시작)
  // 새 기기 = 새 브라우저 문맥(빈 저장소)
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), q = await ctx.newPage();
  q.on('pageerror', (e) => errors.push(e.message));
  await q.goto(url + '?c=profile&coat=calico&utm_source=x&utm_campaign=cat_card');
  await q.waitForSelector('#title:not([hidden])');
  await q.mouse.click(900, 400);
  await q.waitForSelector('#card-inbound');
  assert.match(await q.textContent('#card-inbound'), /삼색이/);
  assert.equal(await q.evaluate(() => __game.S.cat.coat), 'calico');
  await q.fill('#name-input', '모찌'); await q.dispatchEvent('#name-ok', 'pointerdown');
  await q.waitForFunction(() => __game.S.cards?.open);
  const inb = await q.evaluate(async () => {
    const st = await import('./js/core/state.js');
    const g = __game.S.growth;
    return { g, inv: __game.S.deco?.inv || {}, cloud: JSON.parse(st.exportSave()).growth };
  });
  assert.ok(inb.g?.first, JSON.stringify(inb.g));
  assert.deepEqual([inb.g.first.kind, inb.g.first.coat, inb.g.first.source], ['profile', 'calico', 'x']);
  assert.equal(inb.g.welcome, true); assert.equal(inb.inv.p_cat_calico, 1, '환영 장식 1개');
  assert.equal(inb.cloud, undefined, '클라우드 세이브에 유입 기록 없음');
  step('유입 링크: 첫 고양이 털색 · S.growth 첫 경로 기록 · 환영 장식 1개 · 클라우드 세이브에서 빠짐', 7);
  // ⑦ 리턴 매치(2회차) — ⑤ 는 새 문맥(q)이라 원래 페이지(p)로 돌아와 이어 간다
  await p.evaluate(async () => {
    const d = await import('./js/data/rival_event.js'), S = __game.S;
    const ymd = (k) => new Date(Date.now() + 9 * 3600e3 + k * 86400e3).toISOString().slice(0, 10);
    d.RIVAL_EVENT.start = ymd(-9); d.RIVAL_REMATCH.start = null; // 1회차는 이틀 전에 끝남
    const day = (result, n) => ({ picks: ['sell', 'serve', 'bake'], done: [n > 0, n > 1, false], result });
    S.events.neighbors = [];
    S.events.rival = { id: d.RIVAL_EVENT.id, day: 7, base: {}, days: [day('win', 2), day('win', 2), day('win', 2), day('draw', 1), day('draw', 1), day('draw', 1), day('draw', 1)],
      stamps: 23, spent: 8, owned: { rv_pastry_counter: true }, ending: false, bundle: false };
  });
  await closeAll();
  await p.evaluate(() => import('./js/ui/meta_ui.js').then((m) => m.openEvents('event')));
  await p.waitForSelector('#rival-result');
  assert.equal(await p.$('#rival-card, #rival-result .list-row, #rival-result [data-buy]'), null, '결과에 대결 · 과제 · 기념 세트 없음');
  const fe = await p.evaluate(() => ({ end: document.querySelector('#rival-friend-end')?.textContent || '', rec: document.querySelector('#rival-result .rival-record')?.textContent }));
  assert.match(fe.end, /우정 엔딩/); assert.match(fe.end, /3승/); assert.match(fe.end, /1승만 더/, fe.end);
  assert.equal(fe.rec, '3승 4무 0패');
  await shot('rival_rematch_1_friend_end');
  step('1회차 3승 4무로 끝남 → 대결 닫힘 · 짧은 우정 엔딩 · 리턴 매치 때 1승만 더(이어 오기 안내)', 5);
  await closeAll();
  await p.evaluate(async () => { const d = await import('./js/data/rival_event.js'); d.RIVAL_REMATCH.start = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); });
  await p.evaluate(() => import('./js/ui/town.js').then((m) => { m.closeTown?.(); m.openTown(); }));
  await p.waitForFunction(() => { const t = document.querySelector('#town-rival-tag'); return t && !t.hidden && /리턴 매치/.test(t.textContent) && !window.__T.townState()?.loading; }, null, { timeout: 15000 });
  assert.equal(await p.$eval('#town-rival-tag', (e) => e.textContent), '🍬 마롱의 리턴 매치');
  await tap('#town-rival');
  await p.waitForSelector('#rival-card');
  const rm = await p.evaluate(() => {
    const c = document.querySelector('#rival-card');
    return { title: c.querySelector('.rival-head b')?.textContent, rec: c.querySelector('.rival-record')?.textContent, rows: c.querySelectorAll('.list .list-row').length,
      got: c.querySelectorAll('.rival-item.got').length, end: !!c.querySelector('#rival-friend-end'), id: __game.S.events.rival.id, carry: __game.S.events.rival.carry };
  });
  assert.equal(rm.title, "'마카롱 살롱' 리턴 매치"); assert.equal(rm.id, 'rival_macaron_2'); assert.equal(rm.carry, 3);
  assert.match(rm.rec, /지난 대결 3승 이어 옴/); assert.equal(rm.rows, 3, '오늘 과제 3개'); assert.equal(rm.got, 1, '1회차에 받은 장식은 받음'); assert.equal(rm.end, false);
  await shot('rival_rematch_2_card');
  step("2회차 시작 → 마을 이름표 '마롱의 리턴 매치' · 카드 제목 · 3승 이어 옴 · 받은 장식 표시", 8);
  await closeAll();
  await p.close();

  // ⑨ 실제 반자동 수입과 구매를 사용한다. 목표 보상이나 화분 가격을 직접 바꾸지 않는다.
  const tapQ = (selector) => q.dispatchEvent(selector, 'pointerdown');
  await q.evaluate(() => { for (let i = 0; i < 400 && !__game.Meta.goalState().done; i++) __game.G.update(0.1); });
  // 첫 3분 탭 수(qa-gate P0): 첫 보상 → 꾸미기 자리 → 놓기 → 꾸미기 보상 → 마을까지 사람이 누르는 것은 5번
  let firstTaps = 0;
  const tapCount = async (selector) => { firstTaps++; await tapQ(selector); await q.waitForTimeout(150); };
  await tapCount('#goal');
  assert.equal(await q.evaluate(() => __game.Meta.goalState().def.id), 'decor1');
  await q.evaluate(async () => {
    const { DECOR_BY_ID } = await import('./js/data/decor.js');
    for (let i = 0; i < 1200 && __game.S.gold < DECOR_BY_ID.plant1.cost; i++) __game.G.update(0.1);
  });
  // 가게의 빈 화분 자리를 누른다(논리 좌표 → 화면 좌표)
  const spot = await q.evaluate(async () => {
    const { VIEW, DECOR_POS } = await import('./js/game/layout.js');
    const r = document.querySelector('canvas').getBoundingClientRect(), d = DECOR_POS.plant;
    return [r.left + (d.x + VIEW.ox) / VIEW.w * r.width, r.top + (d.y - 50 + VIEW.oy) / VIEW.h * r.height];
  });
  firstTaps++; await q.mouse.click(spot[0], spot[1]);
  await q.waitForSelector('#layer-pop [data-slot="plant"] button[data-decor="plant1"]');
  await tapCount('button[data-decor="plant1"]');
  assert.equal(await q.evaluate(() => __game.S.decor.plant1), true);
  assert.ok(!(await q.$('#layer-pop [data-slot="plant"]')), '첫 화분을 놓으면 꾸미기 목록이 저절로 닫힌다');
  assert.equal(await q.evaluate(() => __game.S.onboarding.card), undefined);
  await tapCount('#goal');
  // 꾸미기 보상을 받은 자리에서 내 고양이 카드가 열린다(메뉴를 거치지 않음 · 공유는 선택)
  await q.waitForSelector('.share-card-modal #share-town');
  await q.waitForFunction(() => __game.S.onboarding.done != null && document.querySelector('.share-preview')?.naturalWidth);
  await checkShareActions(q, '가로');
  const steps = await q.evaluate(() => __game.S.onboarding);
  assert.deepEqual(Object.keys(steps).sort(), ['card', 'decor1', 'done', 'firstGoal', 'name', 'open', 'ticks3']);
  // 모의 클립보드로만 확인한다. 실제로 보내지 않는다.
  await q.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } }));
  await tapQ('#share-copy');
  const caption = await q.evaluate(() => window.copied);
  assert.match(caption, /카드 코드 C1-/);
  assert.doesNotMatch(caption, /모찌/);
  await q.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('blocked'); }; });
  await tapQ('#share-copy');
  const copyField = q.locator('.share-card-modal input[readonly]');
  assert.match(await copyField.inputValue(), /카드 코드 C1-/);
  assert.doesNotMatch(await copyField.inputValue(), /모찌/);
  await checkShareActions(q, '가로');
  await tapCount('#share-town');
  await q.evaluate(async () => { window.__TT = await import('./js/ui/town.js'); });
  await q.waitForFunction(() => window.__TT.townOpen() && !document.querySelector('.share-card-modal'));
  assert.ok(firstTaps <= 5, `첫 보상부터 마을까지 ${firstTaps}번(예전 10번: 첫 보상 · 자리 · 놓기 · 목록 닫기 · 보상 · 메뉴 · 카드 · 닫기 · 메뉴 · 마을)`);
  // 첫 가게가 끝난 뒤의 구매는 목록을 그대로 둔다(여러 개를 이어 살 수 있다) · 메뉴에서 연 카드에는 마을 버튼이 없다
  // 마을이 다 열린 뒤 닫는다(여는 중에 닫으면 main 에도 있는 drawGL 오류가 난다 — 별도 보고)
  await q.waitForFunction(() => { const s = window.__TT.townState(); return s && !s.loading && s.frames > 10; }, null, { timeout: 30000 });
  await q.evaluate(() => window.__TT.closeTown());
  await q.waitForFunction(() => !window.__TT.townOpen());
  await q.evaluate(() => { __game.S.gold += 1000; __game.UI.openDecor('rug'); });
  await q.waitForSelector('#layer-pop [data-slot="rug"] button[data-decor]');
  await tapQ('#layer-pop [data-slot="rug"] button[data-decor]');
  assert.ok(!!(await q.$('#layer-pop [data-slot="rug"]')), '첫 꾸미기 뒤 구매는 목록 유지');
  await q.evaluate(() => __game.UI.closeLive());
  await tapQ('#btn-menu'); await q.waitForSelector('#btn-share-profile'); await tapQ('#btn-share-profile');
  await q.waitForSelector('.share-card-modal');
  assert.ok(!(await q.$('.share-card-modal #share-town')), '메뉴에서 연 카드에는 마을 버튼 없음');
  await checkShareActions(q, '가로');
  await tapQ('#share-close');
  assert.equal(await q.$('.share-card-modal'), null, '메뉴 카드 닫기');
  step('첫 진행과 메뉴 카드의 닫기 위치, 메뉴로 돌아가기', 3);
  step(`첫 수입 · 꾸미기 → 보상 자리에서 카드 미리보기 → 마을(첫 보상부터 ${firstTaps}번) · 첫 화분 뒤 목록 자동 닫힘 · 이름 없는 문구 복사 · 권한 거절 시 직접 선택`, 12);

  // ⑧ q는 첫 실행 뒤 대결에 들어간 적이 없다. 마지막 날 4번째 승리 직전 저장을 두고 게임 루프가 정산하기를 기다린다.
  await q.evaluate(async () => {
    const { RIVAL_EVENT } = await import('./js/data/rival_event.js');
    const { rivalState } = await import('./js/core/rival_event.js');
    const { saveState, S } = await import('./js/core/state.js');
    RIVAL_EVENT.start = new Date(Date.now() + 9 * 3600e3 - 7 * 86400e3).toISOString().slice(0, 10);
    const R = rivalState(S, RIVAL_EVENT);
    R.day = 6;
    R.days = Array.from({ length: 7 }, (_, i) => ({
      picks: ['sell', 'serve', 'bake'], done: [true, i >= 3, false], result: i === 6 ? null : i < 3 ? 'draw' : 'win',
    }));
    R.stamps = 23; // 3무 × 2 + 3승 × 5 + 마지막 날 과제 2개
    saveState();
  });
  await q.waitForFunction(() => __game.S.events.rival.day === 7, null, { timeout: 30000 });
  const result = () => q.evaluate(async () => {
    const { rivalLive } = await import('./js/ui/rival_ui.js'), S = __game.S;
    return { live: rivalLive(), stamps: S.events.rival.stamps, ending: S.events.rival.ending, neighbors: S.events.neighbors, got: S.cards.rival_friend };
  });
  const settled = await result();
  assert.ok(settled.got > 0);
  assert.deepEqual(settled, { live: false, stamps: 31, ending: true, neighbors: ['marong'], got: settled.got });
  await q.reload();
  await q.waitForSelector('#title:not([hidden])');
  await q.mouse.click(900, 400);
  await q.waitForSelector('#hud:not([hidden])');
  assert.deepEqual(await result(), settled, '재실행 뒤 도장 · 이웃 · 카드 취득 시각 그대로');
  assert.deepEqual(await q.evaluate(() => __game.S.onboarding), steps, '완료 단계 재실행 뒤 유지');
  assert.deepEqual(await q.evaluate(() => __game.S.growth), inb.g, '같은 주소로 재실행해도 첫 경로 그대로');
  assert.equal(await q.evaluate(() => __game.S.deco.inv.p_cat_calico), 1);
  await q.evaluate(() => __game.UI.openCards());
  await q.waitForSelector('.card-grid');
  assert.equal(await q.locator('.card-grid .card:not(.locked)').getByText('라이벌은 친구', { exact: true }).count(), 1);
  step('마지막 날 4승째 → 자동 종료 · 31도장 · 재실행 뒤 앨범 한 장과 첫 가게 기록 유지', 7);
  await ctx.close();

  const withBridge = async (launchUrl) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((initial) => {
      const App = {
        async getLaunchUrl() { return initial && { url: initial }; },
        async addListener(event, fn) { if (event === 'appUrlOpen') window.openLink = (url) => fn({ url }); },
      };
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { App } };
    }, launchUrl);
    await page.goto(url);
    await page.waitForSelector('#title:not([hidden])');
    return page;
  };
  const receiver = await withBridge(null);
  assert.equal(await receiver.evaluate(() => typeof window.openLink), 'function', '타이틀 표시 때 수신기가 준비됨');
  await receiver.mouse.click(900, 400);
  await receiver.evaluate(async () => {
    const { cardCode, WELCOME_WINDOW_MS } = await import('./js/data/growth.js');
    const hour = 3600000, now = Date.now, nextHour = Math.floor(now() / hour) * hour + hour;
    const last = cardCode({ kind: 'profile', coat: 'grey' }, 'x', nextHour - WELCOME_WINDOW_MS);
    // 부팅 때 유효했지만 실제로 받은 순간에 만료된 링크
    try { Date.now = () => nextHour; window.openLink('cheesecat://card?code=' + last); }
    finally { Date.now = now; }
  });
  await receiver.waitForFunction(() => window.__game?.S);
  assert.equal(await receiver.evaluate(() => __game.S.growth), undefined);
  await receiver.fill('#card-code', 'bad');
  await receiver.dispatchEvent('#card-apply', 'pointerdown');
  assert.equal(await receiver.evaluate(() => __game.S.growth), undefined, '잘못된 코드로 최초 유입을 차지하지 않음');
  await receiver.$eval('#card-code', (input, text) => {
    const data = new DataTransfer(); data.setData('text/plain', text);
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, cancelable: true }));
  }, caption);
  await receiver.dispatchEvent('#card-apply', 'pointerdown');
  await receiver.waitForFunction(() => document.querySelector('.name-cat')?.naturalWidth && !document.querySelector('#card-code'));
  const received = await receiver.evaluate(async () => {
    const { catImagePath } = await import('./js/core/share_card.js');
    const { S } = __game;
    return { source: S.growth.first.source, coat: S.cat.coat, same: document.querySelector('.name-cat').getAttribute('src') === catImagePath(S.cat.coat),
      gift: S.deco.inv.p_cat_calico, name: S.cat.name };
  });
  assert.deepEqual(received, { source: 'share_sheet', coat: 'calico', same: true, gift: 1, name: '' });
  step('다른 기기의 첫 이름 짓기 → 수신 시점에 만료된 링크 · 잘못된 코드 무시 → 문구 붙여넣기로 삼색이와 환영 장식 하나', 3);
  await receiver.close();

  const link = 'cheesecat://card?code=' + caption.match(/C1-[A-Z]{3}-[A-Z0-9]{5}/)[0];
  const cold = await withBridge(link);
  const snapshot = () => cold.evaluate(() => ({ growth: __game.S.growth, inv: __game.S.deco.inv, coat: __game.S.cat.coat }));
  await cold.waitForFunction(() => window.__game?.S?.growth?.first);
  const first = await snapshot();
  assert.equal(first.growth.first.source, 'share_sheet');
  assert.equal(first.coat, 'calico');
  assert.deepEqual(first.inv, { p_cat_calico: 1 });
  await cold.evaluate((url) => { window.openLink(url); window.openLink('cheesecat://card?coat=milk'); }, link);
  assert.deepEqual(await snapshot(), first);
  step('모의 App 브리지 → 종료 상태에서 연 코드와 실행 중 같은 링크 · 다른 링크가 겹쳐도 최초 한 번만 지급', 4);

  assert.deepEqual(errors, [], errors.join('\n'));
  step('페이지 오류 0');
  console.log(`rival_e2e: ${checks} checks OK`);
} finally {
  await browser.close();
  server.close();
}
