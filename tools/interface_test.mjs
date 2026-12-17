#!/usr/bin/env node
// 실제 브라우저로 그림의 빈칸, 손가락으로 누르는 자리, 선택 상태, 스크롤을 확인한다.
// UI_SHOTS=<폴더> node tools/interface_test.mjs 로 동일한 앱 화면을 PNG로 남길 수 있다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { createRequire } from 'node:module';
import { ROOT, serve } from './deco_harness.mjs';
import { checkLayoutPaper, layoutReview } from './layout_qa.mjs';
import { checkDecoWallet } from './deco_wallet_check.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.UI_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const src = path.join(ROOT, 'art/gpt/interface');
const atlas = path.join(ROOT, 'www/assets/img/interface');
const png = dir => fs.readdirSync(dir).filter(x => x.endsWith('.png'));
assert.equal(png(src).length, 24, '원본 시트 3묶음');
assert.equal(png(path.join(src, 'backgrounds')).length, 4, '원본 배경');
const files = fs.readdirSync(atlas).filter(x => x.endsWith('.webp'));
const profiles = [
  // w, h, 좌, 우, 위, 아래. 게임이 쓰는 safeInsets()를 통해 적용한다.
  [640, 360, 0, 0, 0, 0], [667, 375, 0, 0, 0, 0],
  [800, 450, 44, 0, 0, 20], [800, 450, 0, 44, 0, 20],
  [852, 393, 59, 59, 0, 21], [915, 412, 48, 0, 0, 24],
  [956, 440, 62, 62, 0, 21], [1024, 768, 0, 0, 24, 20], [1280, 720, 0, 0, 0, 0],
];
await checkLayoutPaper(ROOT);
const { server, url } = serve();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
page.setDefaultTimeout(30000);
const errors = [], issues = new Set();
let controls = 0, texts = 0, minTap = Infinity, minSlot = Infinity;
page.on('pageerror', e => errors.push(e.message));
page.on('response', res => { if (res.status() >= 400 && res.url().includes('/assets/img/')) errors.push(res.url()); });

async function shot(key) {
  if (!shots) return;
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(420);
  await page.waitForFunction(() => !document.querySelector('#toasts .toast'));
  await page.screenshot({ path: path.join(shots, 'ui_' + key + '.png') });
}

// 텍스트가 있던 자리에 인쇄된 바탕색을 읽는다. 따로 저장하는 스크린샷은 원래 화면이다.
// 글줄별 하위 10% 지점의 sRGB 대비를 사용한다. 연필 무늬의 고립된 한 픽셀에 의존하지 않는다.
let contrastSamples = 0, minContrast = Infinity;
async function verifyInk(selector, readPixels = false) {
  const samples = await page.evaluate(selector => {
    const parts = [];
    const range = new Range();
    for (const el of document.querySelectorAll(selector)) {
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
        range.selectNodeContents(node);
        for (const { left, right, top, bottom } of range.getClientRects()) {
          if (right <= left || bottom <= top || top < 0 || bottom > innerHeight || left < 0 || right > innerWidth) continue;
          const rgb = getComputedStyle(el).color.match(/\d+/g).map(Number);
          const tab = el.hasAttribute('data-shop-tab') || el.hasAttribute('data-deco-tab');
          parts.push({ left, right, top, bottom, rgb, text: node.textContent.slice(0, 24),
            tab, pressed: el.getAttribute('aria-pressed'), id: el.id });
        }
      }
    }
    return parts;
  }, selector);
  assert.ok(samples.length, selector + ' 비교할 글자 없음');
  // 대기 HUD는 반투명 잉크와 종이를 합성한다. 글자를 지우기 전후의 실제 픽셀로도 확인한다.
  const visible = readPixels && await sharp(await page.screenshot()).removeAlpha().raw().toBuffer();
  const clear = await page.addStyleTag({ content: selector + ' { -webkit-text-fill-color: transparent !important; text-shadow: none !important; }' });
  let frame;
  try {
    frame = await page.screenshot();
  } finally { await clear.evaluate(el => el.remove()); }
  const { data, info } = await sharp(frame).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const linear = c => { const v = c / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const luma = (r, g, b) => .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);
  let localMin = Infinity;
  for (const s of samples) {
    const ink = luma(...s.rgb);
    const ratios = [];
    for (let y = Math.ceil(s.top); y < s.bottom; y++) for (let x = Math.ceil(s.left); x < s.right; x++) {
      const i = (y * info.width + x) * 3;
      const paper = luma(data[i], data[i + 1], data[i + 2]);
      const fg = visible ? luma(visible[i], visible[i + 1], visible[i + 2]) : ink;
      if (visible && Math.abs(paper - fg) < .08) continue; // 종이와 글리프 바깥
      ratios.push((Math.max(paper, fg) + .05) / (Math.min(paper, fg) + .05));
    }
    // 실제 글자의 획 안쪽(가장자리의 안티앨리어싱 제외)과 바탕의 어두운 쪽을 각각 잰다.
    assert.ok(ratios.length, s.text + ' 획과 바탕이 구분되지 않음');
    const ratio = ratios.sort((a, b) => a - b)[Math.floor(ratios.length * (visible ? .9 : .1))];
    localMin = Math.min(localMin, ratio);
    contrastSamples++;
    minContrast = Math.min(minContrast, ratio);
    const location = (s.id ? '#' + s.id : selector.split(',')[0]) + ' ' + info.width + '×' + info.height;
    if (s.text === '건물') console.log('건물 탭 대비', location, ratio.toFixed(2), s.pressed === 'true' ? '선택' : '비선택');
    if (s.id === 'quest-action') console.log(s.text + ' 대비', location, ratio.toFixed(2));
    // 글줄 하위 10% 기준을 유지하고, 1280의 꾸미기 상점·트레이는 선택과 무관하게 모두 14 이상.
    const required = s.tab && info.width === 1280 ? 14 : 4.5;
    if (!(ratio >= required)) {
      issues.add('글자 대비 ' + ratio.toFixed(2) + ' < ' + required + ' ' + s.text + ' · ' + location);
      if (shots) {
        const key = path.join(shots, 'ui_contrast_' + contrastSamples);
        fs.writeFileSync(key + '_mask.png', frame);
        await page.screenshot({ path: key + '_next.png' });
      }
    }
  }
  return { count: samples.length, min: localMin };
}

const layout = layoutReview(page, verifyInk);

async function resize(profile, clocked = false) {
  const [width, height] = profile;
  await page.setViewportSize({ width, height });
  await page.evaluate(([,, l, r, t, b]) => {
    for (const [k, v] of Object.entries({ l, r, t, b })) document.documentElement.style.setProperty('--sa' + k, v + 'px');
    window.dispatchEvent(new Event('resize'));
  }, profile);
  if (clocked) await page.clock.runFor(34); // 60Hz 기준 두 프레임 이상
  else await page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
}

// 인쇄한 글자 자리에 글리프가 들어가는지 Range로 확인. 비율은 tools/ui_sheets의 재단본 기준.
// 목록은 스크롤 가능한 본문 안쪽에서만 검사하고, 마지막 행도 스크롤해 누를 수 있는지 검증한다.
async function inspect({ mode, profile }) {
  const [w, h, l, r, t, b] = profile, bad = [], active = [];
  let min = Infinity, minTray = Infinity, labels = 0;
  const rect = e => e.getBoundingClientRect();
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
  const name = el => el.id || el.className || el.tagName;
  const all = sel => [...document.querySelectorAll(sel)].filter(visible);
  const check = (test, what) => { if (!test) bad.push(what); };
  const safe = p => p.left >= l - .6 && p.right <= w - r + .6 && p.top >= t - .6 && p.bottom <= h - b + .6;
  const intersects = (a, c) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > .6 &&
    Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > .6;
  function textIn(selector, owner, [x0, y0, x1, y1]) {
    for (const label of all(selector)) {
      const box = rect(label.closest(owner)), range = new Range();
      // Range의 이미지·배지 경계는 글자 경계가 아니므로 텍스트 노드별로 잰다.
      const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
      const glyphs = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        range.selectNodeContents(node);
        glyphs.push(...range.getClientRects());
      }
      for (const q of glyphs) {
        if (q.width < 1 || q.height < 1) continue;
        const x = (q.left - box.x) / box.width, y = (q.top - box.y) / box.height;
        const right = (q.right - box.x) / box.width, bottom = (q.bottom - box.y) / box.height;
        check(x >= x0 - .006 && y >= y0 - .006 && right <= x1 + .006 && bottom <= y1 + .006,
          name(label) + ' 인쇄 여백 ' + [x, y, right, bottom].map(n => n.toFixed(2)).join(','));
        labels++;
      }
    }
  }
  const selectors = {
    loading: '#loading .ld-cat, #loading .greeting-motion[data-season=loading], #loading .ld-sign, #loading .ld-foot b, #loading .ld-bar',
    plaza: '.town-loading-box, .town-dl',
    title: '#title h1, #title .title-start',
    name: '.name-dialog .modal',
    hud: '#hud .hud-paper, #goal', furnished: '#hud .hud-paper, #goal', tasks: '.task-board',
    shop: '.shop-panel', deco: '.shop-panel', album: '.album-panel', daily: '.event-panel', settings: '.settings-panel',
    share: '.share-card-modal .modal', cat: '.cat-room', hire: '.panel', helpers: '.panel',
    town: '.town-top, .town-actions, .town-wallet, .town-tag',
    tray: '.tdeco-head, .tray-art, .town-wallet', ghost: '.tdeco-tools, .tdeco-pointer, .town-wallet',
  };
  if (mode === 'cat') {
    const [side] = all('.cat-side'), [stage] = all('.cat-stage'), [back] = all('.room-back');
    const rooms = all('[data-room]'), items = all('.room-back .room-item');
    check(rooms.length === 5 && rooms.filter(e => e.getAttribute('aria-pressed') === 'true').length === 1, '방 5개 · 선택 1개');
    for (const btn of rooms) {
      const box = rect(btn);
      check(!btn.closest('.cat-side') && box.top >= Math.max(rect(stage).bottom, rect(side).bottom) &&
        safe(box) && box.bottom < rect(btn.closest('.cat-room')).bottom, '첫 화면 방 잘림 ' + btn.dataset.room);
      check(btn.scrollWidth <= btn.clientWidth + 1 && btn.scrollHeight <= btn.clientHeight + 1, '방 이름 넘침 ' + btn.dataset.room);
      check(!rooms.some(e => e !== btn && intersects(box, rect(e))), '방 버튼 겹침');
    }
    textIn('.room-row .chip', '.chip', [.07, .21, .93, .91]);
    const floor = rect(back);
    check(items.length === 2, '가구 한 쌍');
    for (const item of items) {
      const bottom = (rect(item).bottom - floor.top) / floor.height;
      check(item.naturalWidth && bottom >= .65 && bottom <= .82 && !intersects(rect(item), rect(stage.querySelector('.cat-tip'))),
        '가구 부유 또는 문구 침범 ' + item.dataset.sticker);
    }
    check(!intersects(rect(stage.querySelector('.cat-canvas')), rect(stage.querySelector('.cat-tip'))), '고양이와 이름표 겹침');
  }
  if (mode === 'hire' || mode === 'helpers') {
    const cards = all('.hire-card, .helpers .shop-card');
    check(cards.length === (mode === 'hire' ? 4 : 5), '모집 카드 수');
    for (const [index, card] of cards.entries()) {
      const bounds = rect(card), header = parseFloat(getComputedStyle(card).borderTopWidth) * bounds.width / card.offsetWidth;
      const hero = rect(card.querySelector('.pup,img'));
      check(hero.top >= bounds.top + header - 1, '직원 그림이 리본에 닿음');
      for (const part of card.querySelectorAll('b, p, .role, button')) {
        const r = rect(part);
        check(!intersects(hero, r), '직원과 겹침 ' + name(part));
        check(r.left >= bounds.left && r.right <= bounds.right && r.bottom < bounds.bottom, '직원 카드 넘침 ' + name(part));
        if (index < 2 && part.matches('button')) check(r.bottom <= rect(card.closest('.panel-body')).bottom + 1, '첫 두 명의 선택 버튼 잘림');
      }
    }
  }
  const roots = all(selectors[mode]);
  check(roots.length > 0, mode + ' 화면 없음');
  for (const el of roots) {
    check(safe(rect(el)), name(el) + ' 안전 영역 이탈');
    for (const body of el.querySelectorAll('.panel-body, .cat-side')) {
      check(body.scrollWidth <= body.clientWidth + 1, name(el) + ' 수평 넘침 ' + (body.scrollWidth - body.clientWidth));
    }
    for (const btn of [el, ...el.querySelectorAll('button, input')]) {
      if (!visible(btn) || !btn.matches('button, input, .town-tag:not(.cat), .town-tag.marong') || active.includes(btn)) continue;
      const p = rect(btn), scroller = btn.closest('.panel-body, .cat-side, .tdeco-row, .tdeco-tabs');
      const target = Math.min(p.width, p.height);
      if (btn.classList.contains('tray')) minTray = Math.min(minTray, target);
      if (!btn.disabled) min = Math.min(min, target);
      check(target >= 43.999, name(btn) + ' 터치 ' + target.toFixed(2));
      if (!btn.disabled) check(target >= 43.999, name(btn) + ' 활성 버튼 44px 미만 ' + target.toFixed(2));
      if (btn.classList.contains('tray')) check(target >= 48, '트레이 슬롯 48px 미만');
      if (scroller && getComputedStyle(scroller).overflowY !== 'visible') {
        const c = rect(scroller);
        check(safe(c), name(scroller) + ' 스크롤 영역 이탈');
        check(c.width >= p.width - .6 && c.height >= p.height - .6, name(btn) + ' 스크롤해도 잘림');
        if (p.left < c.left - .6 || p.right > c.right + .6 || p.top < c.top - .6 || p.bottom > c.bottom + .6) continue;
      }
      check(safe(p), name(btn) + ' 버튼 이탈');
      if (!btn.disabled && getComputedStyle(btn).pointerEvents !== 'none') {
        const at = document.elementFromPoint(p.x + p.width / 2, p.y + p.height / 2);
        check(btn.contains(at), name(btn) + ' 터치 가림 ' + (at && name(at)));
      }
      for (const prev of active) check(!intersects(p, rect(prev)), name(btn) + ' 겹침 ' + name(prev));
      active.push(btn);
    }
  }
  if (mode === 'loading') {
    check(roots.length === 4, '로딩 CI·고양이·문구·진행바');
    check(all('#loading .ld-cat, #loading .greeting-motion').length === 1, '로딩 고양이 중복 또는 누락');
    for (const joint of all('#loading .greeting-motion [data-joint]')) {
      for (const printed of all('#loading .ld-sign, #loading .ld-foot b, #loading .ld-bar')) {
        check(!intersects(rect(joint), rect(printed)), '로딩 관절 겹침 ' + joint.dataset.joint + ' ' + name(printed));
      }
    }
    for (let i = 0; i < roots.length; i++) for (const el of roots.slice(i + 1)) {
      check(!intersects(rect(roots[i]), rect(el)), '로딩 겹침 ' + name(roots[i]) + ' ' + name(el));
    }
  }
  if (mode === 'plaza') {
    check(roots.length === 2, '다운로드 안내와 진행바');
    textIn('.town-dl-msg, .town-dl-num', '.town-dl', [.085, .21, .915, .81]);
    for (const toast of all('#toasts .toast')) check(!intersects(rect(toast), rect(roots[0])), '알림이 진행창을 가림');
  }
  if (mode === 'furnished') {
    // 캔버스 속 글자가 DOM 지갑·리본 뒤로 숨거나 노치에 잘리지 않는지 같은 좌표계에서 검사한다.
    const { DECOR_POS: d, ST, VIEW, COUNTER_SIGN, townSignX, townSignY } = await import('./js/game/layout.js');
    const scale = w / VIEW.w;
    const signs = [];
    function sign(key, { x, y }, width, height) {
      const p = { left: (VIEW.ox + x - width / 2) * scale, top: (VIEW.oy + y - height / 2) * scale,
        right: (VIEW.ox + x + width / 2) * scale, bottom: (VIEW.oy + y + height / 2) * scale };
      check(safe(p), key + ' 화면 밖');
      for (const root of roots) check(!intersects(p, rect(root)), key + ' HUD 뒤에 가려짐');
      for (const prev of signs) check(!intersects(p, prev.p), key + ' 겹침 ' + prev.key);
      signs.push({ p, key });
    }
    sign('직원 모집', ST.board, 147, 59);
    sign('재료', { x: ST.pantry.x, y: 370 }, 112, 54);
    sign('오븐 러시', { x: ST.oven.x, y: ST.oven.y - ST.oven.h - 66 }, 148, 59);
    sign('계산대', COUNTER_SIGN, 126, 56);
    sign('마을', { x: townSignX(), y: townSignY(__game.S.tower) }, 110, 56);
    sign('가족사진', d.frame, 116, 76);
    sign('칠판', { x: d.menu.x + 19, y: d.menu.y + 1 }, 180, 118);
  }
  if (mode === 'hud' || mode === 'furnished') {
    textIn('#hud-gold, #hud-rate, #hud-gems, #hud-heart', '.pill', [.35, .13, .776, .846]);
    textIn('#goal-text', '#goal', [.06, .16, .82, .63]);
    textIn('.hud-round', '.hud-round', [.08, .1, .92, .935]);
    check(all('#hud .hud-paper').length >= 3, 'HUD 지갑 또는 메뉴 누락');
    for (const badge of all('#hud .hud-round .dot')) {
      const button = badge.closest('button');
      check(safe(rect(badge)), '배지 안전 여백');
      const icon = button.querySelector('img');
      if (icon) check(!intersects(rect(badge), rect(icon)), '메뉴 배지가 아이콘을 가림');
      const word = [...button.childNodes].find(node => node.nodeType === 3);
      const range = new Range();
      range.selectNodeContents(word);
      check(!intersects(rect(badge), range.getBoundingClientRect()), '메뉴 배지가 글자를 가림');
    }
  }
  if (mode === 'tasks') {
    textIn('.tasks li > span:first-of-type, .tasks li small', 'li', [.195, .12, .726, .88]);
    textIn('.task-prize', 'li', [.747, .04, .855, .96]);
    textIn('#quest-action', '#quest-action', [.45, .36, .95, .81]);
    check(all('.tasks li').length === 4 && all('.tasks .current').length === 1, '인쇄된 체크 칸과 현재 단계');
  }
  if (mode === 'album') textIn('.album-panel h2', '.album-panel', [.2, .18, .8, .27]);
  if (mode === 'deco') {
    const tabs = all('[data-shop-tab]').map(rect);
    check(tabs.length === 7 && tabs.every(t => Math.abs(t.top - tabs[0].top) < .6 &&
      Math.abs(t.width - tabs[0].width) < .6 && Math.abs(t.height - tabs[0].height) < .6), '상단 7개 탭 정렬');
    textIn('.tdeco-shop-tabs .chip', '.chip', [.10, .19, .90, .87]);
    const promos = all('.tdeco-card.shop .ribbon');
    check(promos.length > 0, '오늘의 추천 카드');
    for (const label of promos) {
      const card = label.closest('.tdeco-card');
      const scale = rect(card).width / card.offsetWidth; // getBoundingClientRect는 무대 확대·축소가 적용된 값
      const y = (rect(label).top - rect(card).top) / scale;
      check(y >= parseFloat(getComputedStyle(card).borderTopWidth) + 10, '할인 문구가 리본에 닿음');
      labels++;
    }
    textIn('.tdeco-buy button', '.btn', [.12, .38, .91, .89]);
  }
  if (mode === 'shop') {
    textIn('.shop-card b, .shop-card p', '.shop-card', [.142, .268, .875, .712]);
    textIn('.shop-card button', '.shop-card', [.27, .744, .81, .919]);
    check(all('.shop-card [data-buy]').length >= 3, '상품 가격표');
  }
  if (mode === 'daily') {
    const area = rect(document.querySelector('.event-panel .panel-body'));
    check(rect(document.querySelector('#daily-more')).bottom <= area.bottom, '미션 보기 버튼 잘림');
    check(rect(document.querySelector('.missions')).top >= area.bottom, '미션 첫 줄이 출석 끝에 걸림');
    check(all('.day').length === 7 && all('.day.today').length === 1, '출석 7일');
    textIn('.day small', '.day', [.04, 0, .96, .135]);
    textIn('.day .reward', '.day', [.03, .858, .97, 1.01]);
  }
  if (mode === 'tray') {
    const slots = active.filter(el => el.classList.contains('tray'));
    check(slots.length === 6, '6칸 중 ' + slots.length + '칸만 노출');
    for (let i = 1; i < slots.length; i++) {
      check(rect(slots[i]).left - rect(slots[i - 1]).right >= 4.9, '슬롯 간격이 손가락 오차 범위보다 좁음');
    }
    check(rect(document.querySelector('.tdeco-head')).top > h * .52, '가운데 장면 가림');
    textIn('.tdeco-card.tray .price', '.tdeco-card', [.085, .55, .915, .90]);
    const tabs = document.querySelector('.tdeco-tabs');
    check(tabs.scrollWidth <= tabs.clientWidth + 1, '트레이 마지막 탭 잘림');
    const scale = Math.min(w / 1280, h / 720);
    for (const tab of all('.tdeco-tabs .tab')) {
      const size = parseFloat(getComputedStyle(tab).fontSize) * scale;
      check(size >= 12, tab.innerText + ' 탭 표시 글자 크기 ' + size);
    }
    textIn('.tdeco-tabs .tab', '.tab', [.08, .18, .92, .91]);
    check(all('.tdeco-tabs .on[aria-pressed="true"]').length === 1, '선택 분류 구분');
  }
  if (mode === 'ghost') check(!all('.tray-art').length && all('#tdeco-ok').length === 1, '고스트 배치 전환');
  return { bad, n: active.length, min, minTray, labels };
}

async function inspectShopCards() {
  const { DECO, DECO_BY_ID } = await import('./js/data/town_deco.js');
  const { decoCard } = await import('./js/ui/town_edit.js');
  const shelf = document.querySelector('.shop-deco');
  const original = [...shelf.children], bad = [];
  const inv = __game.S.deco.inv;
  let count = 0, offers = 0, previews = 0;
  const rect = e => e.getBoundingClientRect();
  const intersects = (a, b) => Math.min(a.right, b.right) > Math.max(a.left, b.left) + .5 &&
    Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + .5;
  try {
    // 이번 시즌에 뜨지 않는 상품도 같은 진열대에 올려 긴 이름과 두 통화·미리보기를 검사한다.
    for (const onTry of [undefined, () => {}]) {
      if (onTry) __game.S.deco.inv = Object.fromEntries(DECO.map(d => [d.id, 1]));
      for (let i = 0; i < DECO.length; i += 2) {
        const cards = DECO.slice(i, i + 2).map(d => decoCard(d, { onTry }));
        shelf.replaceChildren(...cards);
        const rail = rect(shelf);
        for (const card of cards) {
          count++;
          const check = (pass, reason) => { if (!pass) bad.push([card.dataset.deco, reason]); };
          const name = card.querySelector('.deco-name'), title = rect(name);
          const c = rect(card), icon = card.querySelector('img'), caption = card.querySelector('.deco-caption');
          const buttons = [...card.querySelectorAll('button')];
          offers += buttons.length;
          previews += Number(!!card.querySelector('[data-try]'));
          check(c.left >= rail.left - .5 && c.right <= rail.right + .5 &&
            c.top >= rail.top - .5 && c.bottom <= rail.bottom + .5, '카드 잘림');
          check(parseFloat(getComputedStyle(name).fontSize) >= 26 && title.top >= c.top + c.height * .16 &&
            title.bottom <= Math.min(rect(icon).top, rect(caption).top) + .5, '이름이 첫 줄 또는 리본 여백을 벗어남');
          check(!onTry || card.querySelector('[data-try]')?.textContent === '놓기', '보관한 장식 놓기 누락');
          const items = [name, icon, caption, ...buttons];
          for (const [j, item] of items.entries()) {
            const r = rect(item);
            check(r.left >= c.left + c.width * .055 && r.right <= c.right - c.width * .055 &&
              r.bottom <= c.bottom - c.height * .07, '테두리 침범 ' + item.className);
            check(item.scrollWidth <= item.clientWidth + 1 && item.scrollHeight <= item.clientHeight + 1, '내용 잘림 ' + item.className);
            for (const prev of items.slice(0, j)) check(!intersects(r, rect(prev)), '겹침 ' + item.className + '/' + prev.className);
            if (item.tagName === 'BUTTON') check(Math.min(r.width, r.height) >= 43.99, '터치 44 미만');
          }
          const d = DECO_BY_ID[card.dataset.deco];
          const currencies = ['gold', 'gems', 'token'].filter(k => d[k]);
          if (d.pack || d.landmark || d.event) {
            check(!card.querySelector('.tdeco-buy i') && card.querySelector('.deco-source')?.textContent, '보상 출처 또는 가격 오류');
          } else {
            check(currencies.length > 0, '가격 누락');
            for (const key of currencies) {
              const icon = card.querySelector('[data-buy-' + key + '] i');
              check(icon && getComputedStyle(icon).backgroundImage.includes('.webp'), '재화 원화 누락 ' + key);
            }
          }
        }
      }
    }
  } finally {
    __game.S.deco.inv = inv;
    shelf.replaceChildren(...original);
  }
  return { count, previews, offers, bad };
}

// 같은 이름의 탭을 본점과 마을에서 각각 선택 전후로 측정한다. 기존 탭으로 복귀해 다음 검사를 이어 간다.
async function checkDecorTabs(strip, attribute) {
  const tabs = strip + ' [' + attribute + ']';
  const current = await page.locator(tabs + '[aria-pressed="true"]').getAttribute(attribute);
  const choose = async value => {
    const target = page.locator(tabs + '[' + attribute + '="' + value + '"]');
    await target.tap();
    assert.equal(await target.getAttribute('aria-pressed'), 'true');
  };
  for (const name of [current, 'building']) {
    if (name !== current) await choose(name);
    for (const profile of profiles.filter(([w]) => [640, 852, 1280].includes(w))) {
      await resize(profile);
      await verifyInk(tabs);
    }
  }
  await choose(current);
  // 회전 직후의 선택 검사에 더해, 작은 화면에서 직접 눌렀을 때도 같은 기준을 적용한다.
  await resize(profiles.find(([w, h]) => w === 640 && h === 360));
  if (attribute === 'data-shop-tab') await checkDecoWallet(page);
  const frame = await page.locator(strip).evaluateHandle(el => el.closest('.panel, .town-edit'));
  // 탭에서 손을 떼기 직전부터 100ms까지 검사한다. 마지막 한 장만 정상인 경우도 놓치지 않는다.
  const trace = await frame.evaluateHandle(el => {
    const samples = [];
    const tab = el?.querySelector('[data-shop-tab="building"]');
    const sample = start => {
      const style = el && getComputedStyle(el);
      const elapsed = performance.now() - start;
      samples.push({ elapsed, connected: el?.isConnected, opacity: style?.opacity, animation: style?.animationName, tab: !tab || tab.isConnected });
      if (elapsed < 100) requestAnimationFrame(() => sample(start));
    };
    window.addEventListener('pointerup', () => sample(performance.now()), { once: true, capture: true });
    return samples;
  });
  await choose('building');
  const active = strip + ' [' + attribute + '="building"][aria-pressed="true"]';
  assert.equal((await page.locator(active).innerText()).trim(), '건물');
  await verifyInk(active);
  assert.ok(await frame.evaluate(el => el?.isConnected && getComputedStyle(el).opacity === '1' &&
    getComputedStyle(el).animationName === 'none'), strip + ' 탭 전환 중 프레임 교체·투명화');
  await page.waitForFunction(rows => rows.at(-1)?.elapsed >= 100, trace);
  const rows = await trace.jsonValue();
  assert.ok(rows.length >= 2 && rows.every(r => r.connected && r.tab && r.opacity === '1' && r.animation === 'none'),
    strip + ' 탭 전환 첫 100ms ' + JSON.stringify(rows));
  console.log(strip, '전환 첫 100ms', rows.length, '개 표본 · 같은 창 · 불투명도 1');
  await trace.dispose();
  await frame.dispose();
  if (shots) await shot(attribute + '_building_640');
  await choose(current);
  await resize(profiles.at(-1));
}

async function auditShopCards() {
  for (const profile of profiles.filter(([w]) => [640, 852, 1280].includes(w))) {
    await resize(profile);
    const r = await page.evaluate(inspectShopCards);
    assert.ok(r.count > 0 && r.offers >= r.count && r.previews === r.count / 2);
    for (const [id, reason] of r.bad) issues.add('deco ' + profile[0] + ' ' + id + ' ' + reason);
    console.log('장식 카드', profile[0], r.count, '가격·미리보기', r.offers, '오류', r.bad.length);
  }
}

async function audit(mode, list = profiles) {
  for (const profile of list) {
    await resize(profile, mode === 'plaza');
    const result = await page.evaluate(inspect, { mode, profile });
    await layout.capture(mode, profile);
    if (shots && profile[0] === 852 && ['title', 'shop', 'tasks', 'tray', 'ghost', 'settings', 'share', 'town', 'furnished', 'name', 'deco', 'hire', 'helpers', 'cat'].includes(mode)) await shot(mode + '_852');
    for (const fail of result.bad) issues.add(mode + ' ' + profile.join('/') + ' ' + fail);
    if (result.bad.length) console.log('FAIL', mode, profile[0], [...new Set(result.bad)].join(' | '));
    controls += result.n;
    texts += result.labels;
    minTap = Math.min(minTap, result.min);
    minSlot = Math.min(minSlot, result.minTray);
  }
}

async function scrollEdges(selector) {
  const result = await page.evaluate(selector => {
    const el = document.querySelector(selector);
    const last = [...el.querySelectorAll('button')].at(-1);
    if (!last) return false;
    el.scrollTop = el.scrollHeight;
    const b = last.getBoundingClientRect(), v = el.getBoundingClientRect();
    const ok = b.bottom <= v.bottom + 1 && b.top >= v.top - 1 && b.right <= v.right + 1 && b.left >= v.left - 1;
    el.scrollTop = 0;
    return ok;
  }, selector);
  assert.ok(result, selector + ' 마지막 버튼이 본문 안까지 스크롤되어야 함');
}
const close = () => page.evaluate(() => __game.UI.closeLive());
async function panel(mode, open, arg) {
  await page.evaluate(([open, arg]) => __game.UI[open](arg), [open, arg]);
  await page.waitForTimeout(290);
  await audit(mode);
  await shot(mode);
  await close();
}

try {
  await page.clock.install();
  // 처음 열린 앱에서 실제 배경 원본을 그렸는지 확인한다.
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    window.usedBackground = null;
    CanvasRenderingContext2D.prototype.drawImage = function (im, ...args) {
      if (im?.src?.endsWith('/interface/bakery.webp')) {
        window.usedBackground = { w: im.width, h: im.height };
        CanvasRenderingContext2D.prototype.drawImage = draw;
      }
      return draw.call(this, im, ...args);
    };
  });
  // 정지 그림 → 관절 그림 → 타이틀 순서로 실제 요청을 재개한다.
  // 두 이미지의 응답을 모두 풀 때까지 Playwright 가로채기를 유지한다.
  let resume;
  const hold = new Promise(ok => { resume = ok; });
  let revealRunner;
  const still = new Promise(ok => { revealRunner = ok; });
  await page.route('**/greeting/loading.webp', async route => { await still; await route.continue(); }, { times: 1 });
  await page.route('**/interface/button_honey.webp', async route => { await hold; await route.continue(); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('stage').style.transform);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('#loading img')].map(img => img.decode()));
  });
  try {
    // 느린 다운로드에서는 원화, 성공한 뒤에는 실제 관절 묶음으로 9조건을 각각 확인한다.
    await page.waitForSelector('#loading .ld-cat');
    await audit('loading');
    revealRunner();
    await page.waitForSelector('#loading .greeting-motion');
    await audit('loading');
    await shot('loading');
  } finally { revealRunner(); resume(); }
  await page.waitForSelector('#title:not([hidden])');
  await page.evaluate(async files => {
    await document.fonts.ready;
    await Promise.all(files.map(async name => {
      const im = new Image();
      im.src = 'assets/img/interface/' + name;
      await im.decode();
    }));
  }, files);
  assert.equal(await page.locator('#title .kv-sign, #title .title-art, #title canvas').count(), 0);
  assert.match(fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8'), /class="ld-sign" src="assets\/img\/logo\/logo_horizontal\.webp"/);
  await audit('title');
  await shot('title');
  await page.tap('#title');
  await page.fill('#name-input', '달콤보드라운냥이');
  await page.waitForTimeout(280);
  await audit('name');
  await page.fill('#name-input', '치즈');
  await shot('name');
  await page.tap('#name-ok');
  await page.waitForSelector('#hud:not([hidden])');
  await page.waitForFunction(() => __game.S.cards?.open);
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#hud-shop:visible').count(), 0, '첫 목표 전 상점이 노출되지 않음');
  await shot('first');
  assert.deepEqual(await page.evaluate(() => window.usedBackground), { w: 1672, h: 941 });
  await page.evaluate(() => {
    const { S, UI } = __game;
    S.stats.ticks = 3;
    UI.updateHud();
  });
  await page.tap('#goal');
  await page.tap('#goal');
  await page.waitForSelector('.task-board');
  await page.waitForTimeout(250);
  await audit('tasks');
  await shot('tasks');
  await verifyInk('.tasks li > span, .tasks li small, .task-prize, #quest-action');
  await page.tap('#quest-action');
  await page.waitForSelector('[data-decor="plant1"]');
  await page.evaluate(() => { __game.S.gold = 150; });
  await page.tap('[data-decor="plant1"]:enabled');
  assert.ok(await page.evaluate(() => __game.S.decor.plant1), '첫 목표에서 화분 배치로 연결');
  await close();

  // 아주 긴 숫자와 긴 퀘스트에서도 글자가 코인·젤리·오른쪽 + 및 발바닥 아래로 들어가지 않는다.
  await page.evaluate(() => {
    const { S, UI } = __game;
    Object.assign(S, { gold: 9_876_543_210_123, gems: 99_999_999_999_999 });
    S.goal.i = 10;
    UI.updateHud();
  });
  await audit('hud');
  assert.match(await page.locator('#hud-gems-pill').getAttribute('aria-label'), /99,999,999,999,999/);
  await page.evaluate(() => { __game.S.goal.i = 3; __game.UI.updateHud(); });
  await audit('hud');
  await page.evaluate(() => {
    const { S, UI } = __game;
    S.goal.i = 10;
    Object.assign(S, { gold: 12570, gems: 120 });
    UI.updateHud();
  });
  await page.waitForFunction(() => !__game.UI.toastState().shown);
  await page.tap('#btn-menu');
  await page.tap('#btn-menu');
  if (shots) {
    await resize(profiles.find(p => p[0] === 852));
    await shot('main_852');
    await resize(profiles.at(-1));
    await page.tap('#btn-menu');
    await page.tap('#btn-menu');
  }
  for (const profile of profiles.filter(([w]) => w === 640 || w === 852)) {
    await resize(profile);
    await layout.capture('main', profile);
  }
  await resize(profiles.at(-1));
  await page.tap('#btn-menu');
  await page.tap('#btn-menu');
  await shot('main');
  await page.waitForFunction(() => getComputedStyle(document.getElementById('btn-menu')).opacity === '1');
  await verifyInk('#hud-gold, #hud-rate, #hud-gems, #goal-text, #goal-num, .goal-tag, .hud-round');
  await page.waitForFunction(() => getComputedStyle(document.getElementById('btn-menu')).opacity === '0.5');
  await verifyInk('#hud-gold, #hud-rate, #hud-gems, .hud-round', true);
  await shot('idle');
  await page.tap('#hud-shop');
  // 첫 열기에서만 180ms 등장과 실제 종이 그림의 디코딩을 확인한다.
  // 종이가 빠지면 상점 제목 대비가 1.62까지 떨어진다. 탭 전환은 아래에서 첫 프레임부터 별도 측정한다.
  const shopFrame = await page.locator('.shop-panel').evaluate(async el => {
    const background = getComputedStyle(el).backgroundImage;
    const url = /^url\("([^"]+\/panel\.webp)"\)$/.exec(background)?.[1];
    if (!url) throw new Error('상점 배경 누락 ' + background);
    const paper = new Image();
    paper.src = url;
    await Promise.all([paper.decode(), ...el.getAnimations().filter(a => a.animationName === 'panel-in').map(a => a.finished)]);
    return el.isConnected && getComputedStyle(el).opacity === '1' && getComputedStyle(el).backgroundImage === background;
  });
  assert.ok(shopFrame, '상점 등장 도중 프레임 교체·투명화·배경 변경');
  await audit('shop');
  await shot('shop');
  await verifyInk('.shop-panel h2, .shop-panel .chip, .product-head b, .shop-card p, .shop-card [data-buy]');
  await scrollEdges('.shop-panel .panel-body');
  await page.tap('.shop-panel [data-tab="deco"]');
  await page.waitForSelector('.shop-deco .tdeco-card');
  await page.evaluate(() => document.querySelector('.shop-deco').scrollIntoView());
  await page.waitForTimeout(280);
  await audit('deco');
  await shot('deco');
  await verifyInk('.tdeco-shop-tabs .chip, .deco-name, .deco-caption .meta, .deco-caption .ribbon, .tdeco-buy button');
  await checkDecorTabs('.tdeco-shop-tabs', 'data-shop-tab');
  await auditShopCards();
  await scrollEdges('.shop-panel .panel-body');
  await close();
  // ＋가 찍힌 위치에서 실제 상품 목록으로 들어간다. 상품 구매는 누르지 않는다.
  for (const profile of profiles.filter(([w]) => w === 640 || w === 852)) {
    await resize(profile);
    const b = await page.locator('#hud-gems-pill').boundingBox();
    assert.ok(b && b.width >= 44 && b.height >= 44, '냥젤리 바 터치 영역');
    await page.touchscreen.tap(b.x + b.width * .91, b.y + b.height * .52);
    await page.waitForSelector('.shop-panel #jelly-banner');
    await close();
  }
  await resize(profiles.at(-1));
  await panel('album', 'openCards');
  await page.evaluate(() => __game.UI.openEvents('daily'));
  await page.waitForTimeout(290);
  await audit('daily');
  await shot('daily');
  await page.tap('#daily-more');
  // 패널은 300ms마다 자식을 교체한다. 탐색과 실측 사이에 노드가 떨어지지 않도록
  // 한 태스크 안에서 현재 목록·버튼·스크롤 영역을 모두 찾고, 갱신 뒤에도 다시 잰다.
  const firstMissionVisible = () => page.evaluate(() => {
    const area = document.querySelector('.event-panel .panel-body');
    const first = area.querySelector('.missions .list-row:first-child button');
    const p = first.getBoundingClientRect(), box = area.getBoundingClientRect();
    return p.height > 0 && p.bottom <= box.bottom && p.top >= box.top;
  });
  assert.ok(await firstMissionVisible(), '미션 보기에서 첫 미션까지 이동한다');
  await page.waitForTimeout(320);
  assert.ok(await firstMissionVisible(), '목록이 갱신된 뒤에도 첫 미션이 보인다');
  await close();
  for (const [mode, tab] of [['hire', 'staff'], ['helpers', 'helpers']]) {
    await page.evaluate(tab => __game.UI.openHire(tab), tab);
    await page.waitForTimeout(290);
    await audit(mode);
    await shot(mode);
    await scrollEdges('.panel-body');
    await close();
  }
  await page.evaluate(() => __game.UI.openSettings());
  await page.waitForTimeout(260);
  await audit('settings');
  const state = await page.locator('#set-sound').getAttribute('aria-checked');
  await page.tap('#set-sound');
  assert.notEqual(state, await page.locator('#set-sound').getAttribute('aria-checked'));
  await page.tap('#set-sound');
  await shot('settings');
  await close();
  await page.evaluate(() => __game.UI.openCatRoom());
  await page.waitForTimeout(460);
  await audit('cat');
  await scrollEdges('.cat-side');
  // 300ms 주기 갱신이 손끝의 방 · 이름 변경 · 털색 버튼을 교체하지 않아야 한다.
  const stable = await page.evaluate(async () => {
    const s = __game.S, root = document.querySelector('.cat-room');
    const buttons = [...root.querySelectorAll('button')], chosen = root.querySelector('[data-room][aria-pressed=true]');
    chosen.focus({ preventScroll: true });
    const y = root.querySelector('.cat-side').scrollTop;
    s.gold++;
    await new Promise(resolve => setTimeout(resolve, 420));
    s.gold--;
    return buttons.every(b => b.isConnected && root.contains(b)) && document.activeElement === chosen &&
      root.querySelector('.cat-side').scrollTop === y;
  });
  assert.ok(stable, '골드가 바뀌어도 교감 버튼 · 초점 · 스크롤 유지');
  await close();

  await page.evaluate(async () => {
    // PNG 바이트는 같은 내용이라도 브라우저 인코더·글꼴 래스터화에 따라 바뀐다.
    // 전송에 쓰는 바로 그 PNG가 어떤 글자를 그렸는지 기록한다.
    const labels = new WeakMap();
    window.cardTexts = new Map();
    const ctx = CanvasRenderingContext2D.prototype, canvas = HTMLCanvasElement.prototype;
    const write = ctx.fillText, encode = canvas.toDataURL;
    ctx.fillText = function (...args) {
      const dest = this.canvas;
      if (dest.width === 1200 && dest.height === 675 || dest.width === 1080 && dest.height === 1350) {
        if (!labels.has(dest)) labels.set(dest, []);
        labels.get(dest).push(args[0]);
      }
      return write.apply(this, args);
    };
    canvas.toDataURL = function (...args) {
      const data = encode.apply(this, args);
      if (labels.has(this)) window.cardTexts.set(data, labels.get(this));
      return data;
    };
    window.endCardTest = () => { ctx.fillText = write; canvas.toDataURL = encode; window.cardTexts.clear(); };
    __game.S.cat.name = '달콤보드라운냥이';
    (await import('./js/ui/rival_ui.js')).openShareCard();
  });
  await page.waitForSelector('.share-preview[src]');
  await page.waitForTimeout(280);
  await audit('share');
  await shot('share');
  const preview = () => page.locator('.share-preview').evaluate(el => window.cardTexts.get(el.src));
  assert.ok((await preview()).some(line => line.startsWith('우리 ')), '초기 공개 안 함');
  await page.evaluate(() => {
    const btn = document.querySelector('#share-name');
    btn.dispatchEvent(new PointerEvent('pointerdown'));
    btn.dispatchEvent(new PointerEvent('pointerdown'));
    if (document.querySelector('[data-share]:enabled')) throw Error('미리보기 갱신 중 공유 가능');
  });
  await page.waitForSelector('.share-preview[src]');
  const after = await preview();
  assert.ok(after.some(line => line.startsWith('우리 ')) && !after.includes('달콤보드라운냥이'), '이전 이름 노출 방지');
  await page.tap('#share-name');
  await page.waitForSelector('.share-preview[src]');
  assert.ok((await preview()).includes('달콤보드라운냥이'), '공개 동의한 경우에만 표시');
  await page.tap('#share-size');
  await page.waitForFunction(() => document.querySelector('.share-preview')?.naturalHeight === 1350);
  await page.tap('.share-card-modal .btn.ghost');
  await page.evaluate(() => window.endCardTest());

  // 진행창과 안내 문구는 실제로 마을 꾸러미를 처음 받을 때만 표시된다.
  let release;
  const pack = new Promise(ok => { release = ok; });
  await page.route('**/models/pack/*.glb', async route => { await pack; await route.continue(); }, { times: 4 });
  // 지연된 통신을 기다리는 실제 480ms 안에서 모든 해상도를 확인한다. 각 크기의
  // 레이아웃은 두 프레임씩 진행하고, 서버를 풀기 전에 자동 전환도 별도로 검증한다.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000));
  await page.evaluate(() => { __game.Town.openTown('menu'); });
  try {
    await page.waitForSelector('#town-dl-skip');
    await page.locator('.town-loading-cat').evaluate(im => im.decode());
    await page.waitForTimeout(350);
    await audit('plaza');
    await shot('plaza');
    await page.clock.runFor(480);
    await page.clock.resume();
    await page.waitForFunction(() => __game.Town.townState()?.mode === 'webgl' && !__game.Town.townState().loading, null, { timeout: 90000 });
    assert.equal(await page.evaluate(() => __game.Town.townState().pack.reason), 'skipped');
  } finally { release(); }
  await page.waitForSelector('#town-deco');
  await audit('town');
  await shot('town');
  await page.tap('#town-deco');
  await page.tap('[data-deco-tab="decor"]');
  await page.waitForSelector('.tdeco-row');
  await audit('tray');
  await shot('tray');
  await verifyInk('.tdeco-tabs .tab, .tdeco-card.tray:nth-child(-n+6) .price, #tdeco-done');
  await checkDecorTabs('.tdeco-tabs', 'data-deco-tab');
  const mailbox = '[data-card="d_mailbox"]';
  await page.tap('.tray-arrow.next');
  await page.waitForFunction(() => document.querySelector('.tdeco-row').scrollLeft > 0);
  await page.tap('.tray-arrow.prev');
  await page.waitForFunction(() => document.querySelector('.tdeco-row').scrollLeft === 0);
  // 스와이프를 시작한 슬롯을 실수로 구매하거나 고르지 않는다.
  const finger = { pointerId: 11, pointerType: 'touch', isPrimary: true, clientX: 440, clientY: 602 };
  await page.dispatchEvent(mailbox, 'pointerdown', finger);
  await page.dispatchEvent(mailbox, 'pointerup', { ...finger, clientX: 275 });
  assert.equal(await page.locator('#town.picking').count(), 0);
  await page.tap(mailbox);
  await page.waitForSelector('#tdeco-ok');
  await audit('ghost');
  await shot('ghost');
  await page.tap('#tdeco-cancel');
  await page.tap('#tdeco-done');
  await page.evaluate(() => __game.Town.closeTown());
  await page.waitForSelector('#town', { state: 'detached' });
  // 후반 저장 상태. 가구가 가득해도 직원과 팻말이 보여야 하며 구매한 자리를 눌러야 한다.
  await page.evaluate(async () => {
    const { S, G, UI } = __game;
    const { DECOR } = await import('./js/data/decor.js');
    Object.assign(S.staff, { milk: true, calico: true, choco: true, cream: true });
    Object.assign(S, { gold: 98_865_110_111, gems: 9_999_999, tower: true });
    S.cat.name = '달콤보드라운냥이';
    S.goal.i = 10;
    for (const d of DECOR) S.decor[d.id] = true;
    for (const bread of Object.values(S.breads)) bread.unlocked = true;
    for (const key of Object.keys(S.stations)) S.stations[key] = 7;
    G.initWorld();
    UI.updateHud();
  });
  await page.waitForSelector('#hud:not([hidden])');
  await page.waitForFunction(() => !__game.UI.toastState().shown);
  await page.tap('#btn-menu');
  await page.tap('#btn-menu');
  await audit('furnished');
  await shot('furnished');
  const pos = await page.evaluate(async () => (await import('./js/game/layout.js')).DECOR_POS.menu);
  await page.touchscreen.tap(pos.x, pos.y);
  const card = page.locator('.decor-card.owned.focus[data-slot="menu"]');
  await card.waitFor();
  await page.waitForTimeout(280);
  // 수입 틱에서 카드 노드가 교체될 수 있다. 현재 패널과 그 안의 카드를 같은 프레임에 읽는다.
  assert.ok(await page.evaluate(() => {
    const e = document.querySelector('.decor-card.owned.focus[data-slot="menu"]');
    const b = e.getBoundingClientRect(), area = e.closest('.panel-body').getBoundingClientRect();
    return b.top >= area.top - 1 && b.bottom <= area.bottom + 1;
  }), '누른 칠판이 목록의 보이는 영역에 있어야 한다');
  layout.finish();
  console.log(`그림 ${files.length}장 / 가로 화면·방향 ${profiles.length}개 / 버튼 ${controls}회 / 인쇄 여백 ${texts}회 / 최소 터치 ${minTap.toFixed(1)}px · 트레이 ${minSlot.toFixed(1)}px`);
  console.log('실제 바탕 대비 ' + contrastSamples + '줄 · 최저 ' + minContrast.toFixed(2) + ' 대 1');
  assert.deepEqual(errors, []);
  assert.equal(issues.size, 0, [...issues].join('\n'));
  console.log('illustrated interface PASS');
} finally {
  await page.close();
  await browser.close();
  server.close();
}
