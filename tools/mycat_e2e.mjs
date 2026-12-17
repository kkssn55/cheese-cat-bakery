#!/usr/bin/env node
// 나만의 고양이 e2e: 만들기 화면 · 저장 · 젤리 · 친구 코드 · 자랑 카드 3가지 크기 · X/쓰레드 공유 · 앱 공유 시트
//   node tools/mycat_e2e.mjs            검사만
//   node tools/mycat_e2e.mjs --shots    docs/screenshots/mycat_*.png 도 다시 찍는다(실제 GPT 파츠 · 전용 UI 그림으로)
// 화면 검사: 누르는 칸 80 무대 px 안팎(≥ 78) · 안전 영역(노치 · 홈 막대) 안 · 코드로 그린 판(CSS 테두리 · 단색 배경 상자) 없음
// 1. 임시 모드(파츠 반입 목록이 비었을 때 원화 치즈로 버티는지): mycat.json 을 빈 목록으로 바꿔 끼운다
// 2. 앱 공유 시트 · 3. 파츠 모드: 저장소의 실제 파츠(assets/img/mycat/, tools/mycat_parts_import.py 결과) 그대로. 깨진 파츠 하나만 끼워 넣어 본다
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const www = path.join(root, 'www'), SHOTS = process.argv.includes('--shots'), shotDir = path.join(root, 'docs/screenshots');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
const step = (s) => console.log(`  ✓ ${s}`);

const REAL = JSON.parse(fs.readFileSync(path.join(www, 'assets/img/mycat/mycat.json'), 'utf8'));
const EMPTY = { ready: [], anchors: {}, parts: {} };
const BROKEN = { ...REAL, ready: [...REAL.ready, 'neck/broken'], parts: { ...REAL.parts, 'neck/broken': { file: 'acc/nothing_here.webp', pivot: [0.5, 0.2], w: 300 } } };

async function open({ man = null, native = false, viewport = { width: 1280, height: 720 }, scale = 1, insets = null } = {}) {
  const p = await browser.newPage({ viewport, deviceScaleFactor: scale, acceptDownloads: true });
  const errors = [], warns = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !(man === BROKEN && /404|nothing_here/.test(t))) errors.push(t);
    if (m.type() === 'warning' && t.includes('[내 고양이 파츠]')) warns.push(t);
  });
  if (man) await p.route('**/assets/img/mycat/mycat.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(man) }));
  if (native) {
    await p.addInitScript(() => {
      window.__shared = [];
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {
        Filesystem: { writeFile: async (o) => ({ uri: 'file:///cache/' + o.path }) },
        Share: { share: async (o) => { window.__shared.push(o); return {}; } },
      } };
    });
  }
  await p.goto(URL0);
  if (insets) { // 아이폰 가로(노치 · 다이나믹 아일랜드 왼쪽 · 오른쪽, 홈 막대 아래)
    await p.addStyleTag({ content: `:root{--sal:${insets.l}px!important;--sar:${insets.r}px!important;--sab:${insets.b}px!important}` });
    await p.evaluate(() => dispatchEvent(new Event('resize')));
  }
  await p.waitForSelector('#title:not([hidden])');
  await p.mouse.click(viewport.width * 0.7, viewport.height * 0.55); // 타이틀 아무 데나
  await p.fill('#name-input', '치즈'); await p.dispatchEvent('#name-ok', 'pointerdown');
  await p.waitForFunction(() => window.__game?.S?.cards?.open);
  await p.waitForTimeout(1300);
  while (await p.$('.card-get .btn')) { await p.dispatchEvent('.card-get .btn', 'pointerdown'); await p.waitForTimeout(150); }
  // 손님 도감 첫 등록 보상(젤리)이 시험 도중 끼어들지 않게 도감을 채워 둔다 — 젤리 값은 이 화면이 바꾼 것만 보이게
  await p.evaluate(() => import('./js/data/customers.js').then(({ CUSTOMERS }) => { for (const c of CUSTOMERS) __game.S.dex[c.id] ||= 1; }));
  return {
    p, errors, warns, tap: (sel) => p.dispatchEvent(sel, 'pointerdown'),
    pick: (sel) => p.dispatchEvent(sel, 'click'), // 트레이 칸은 click(옆으로 밀 때는 안 골라진다)
    ui: () => p.evaluate(() => window.__mycatUI), S: () => p.evaluate(() => JSON.parse(JSON.stringify(__game.S))),
  };
}
/** 화면 검사: 버튼 · 입력 칸(label)이 78 무대 px 이상 · 안전 영역 안 · 판을 코드로 그리지 않았다(테두리 · 단색 배경 없음) */
const screenCheck = (p) => p.evaluate(() => {
  const st = document.querySelector('#stage'), k = st.getBoundingClientRect().width / parseFloat(getComputedStyle(st).width);
  const v = (n) => parseFloat(getComputedStyle(st).getPropertyValue(n)) || 0;
  const safe = { l: v('--sl') * k, r: innerWidth - v('--sr') * k, t: v('--st') * k, b: innerHeight - v('--sb') * k };
  const small = [], out = [], drawn = [];
  for (const el0 of document.querySelectorAll('.mycat button, .mycat input')) {
    const el = el0.closest('label') || el0, b = el.getBoundingClientRect();
    if (!b.width) continue;
    if (b.width / k < 78 || b.height / k < 78) small.push(`${el.id || el.className} ${Math.round(b.width / k)}×${Math.round(b.height / k)}`);
    if (b.left < safe.l - 1 || b.right > safe.r + 1 || b.top < safe.t - 1 || b.bottom > safe.b + 1) out.push(el.id || el.className);
  }
  for (const el of document.querySelectorAll('.mycat *')) {
    if (el.matches('i.gem')) continue; // 냥젤리 표시는 게임 전체(HUD · 상점)와 같은 기호를 쓴다(전용 그림은 docs/MY_CAT_UI.md 부족분 목록)
    const cs = getComputedStyle(el);
    if (parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderLeftWidth) > 0) drawn.push(`${el.tagName}.${el.className} border`);
    const bg = cs.backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && !el.matches('.mc-dlg-wrap')) drawn.push(`${el.tagName}.${el.className} bg ${bg}`);
  }
  return { small, out, drawn, k };
});
const assertScreen = async (p, what) => {
  await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 3000 }).catch(() => {}); // 여는 동작(pop)이 끝난 크기로
  const r = await screenCheck(p);
  assert.deepEqual(r.small, [], `${what}: 누르는 칸이 작다`);
  assert.deepEqual(r.out, [], `${what}: 안전 영역 밖`);
  assert.deepEqual(r.drawn, [], `${what}: 코드로 그린 판(테두리 · 단색 배경)`);
};
/** 알림(토스트)이 사라질 때까지 기다린다: 스크린샷에 지나가는 알림이 찍히지 않게 */
// 알림이 다 사라질 때까지(뒤에 줄 선 알림까지) — 스크린샷에 잔상이 남지 않게
const quiet = async (p) => {
  const idle = () => { const t = window.__game?.UI?.toastState?.(); return (!t || (!t.shown && !t.queued)) && !document.querySelector('#toasts')?.textContent.trim(); };
  for (let i = 0; i < 2; i++) { await p.waitForFunction(idle, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(400); }
};
const canvasInfo = (p) => p.evaluate(() => {
  const c = document.querySelector('#mc-card'); if (!c) return null;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i] < 200) ink++;
  return { w: c.width, h: c.height, fmt: c.dataset.fmt, theme: c.dataset.theme, ink };
});

try {
  // ───────── 1. 임시 모드(반입 목록이 비었을 때): 원화 치즈 그대로 ─────────
  {
    const t = await open({ man: EMPTY });
    const { p, tap } = t;
    assert.equal(await p.evaluate(() => window.__mycat.mode), 'temp', 'mycat.json ready 가 비어 있으면 임시 모드');
    assert.equal(await p.evaluate(() => !!document.getElementById('mycat-css')), true, '스타일은 index.html 을 고치지 않고 모듈이 불러온다');
    await tap('#btn-menu'); await tap('#btn-mycat');
    await p.waitForSelector('.mycat[data-view="make"]');
    let u = await t.ui();
    assert.equal(u.mode, 'temp'); assert.deepEqual(u.saved, { body: 'cheese', acc: 'none' }, '메인 캐릭터 치즈로 시작');
    assert.deepEqual(await p.$$eval('[data-mc-tab]', (b) => b.map((x) => x.dataset.mcTab)), ['body', 'acc']);
    step('메뉴 → 나만의 고양이: 임시 모드(털색 · 꾸미기), 치즈로 시작');

    await assertScreen(p, '만들기(임시 모드)');
    await t.pick('[data-mc-item="body:milk"]');
    u = await t.ui();
    assert.equal(u.draft.body, 'milk'); assert.equal(u.trying, 0);
    const code0 = u.code;
    await tap('#mc-save');
    let S = await t.S();
    assert.deepEqual([S.cat.coat, S.cat.accessory], ['milk', 'none'], '저장하면 게임 털색에 바로');
    assert.equal(await p.evaluate(() => __game.S.cat.coat), 'milk');
    step('털색 무료로 바꾸고 저장 → 게임 털색(S.cat.coat)이 바뀐다');

    // 잠긴 꾸미기는 입어 보기만: 저장하면 무료로 바꾸는 창
    await tap('[data-mc-tab="acc"]');
    await t.pick('[data-mc-item="acc:glasses"]');
    u = await t.ui();
    assert.equal(u.trying, 1, '동글 안경(Lv.4)은 입어 보는 중');
    assert.notEqual(u.code, code0);
    assert.ok(await p.$('.mc-trying'));
    await tap('#mc-save');
    await p.waitForSelector('.mc-quote');
    assert.equal(await p.$('[data-mc="save-buy"]'), null, '젤리로 못 사는 것만 있으면 사기 버튼이 없다');
    assert.match(await p.textContent('.mc-quote'), /호감도 Lv\.4에 열려요/);
    await tap('[data-mc="save-free"]');
    S = await t.S();
    assert.equal(S.cat.accessory, 'none', '잠긴 안경 대신 무료(기본)로 저장');
    step('잠긴 꾸미기: 입어 보기는 무료, 저장할 때 무료로 바꾸기');

    await p.evaluate(() => { __game.S.cat.level = 4; });
    await t.pick('[data-mc-item="acc:glasses"]'); await tap('#mc-save');
    assert.equal((await t.S()).cat.accessory, 'glasses');
    await t.pick('[data-mc-item="acc:crown"]');
    await tap('#mc-save');
    await p.waitForSelector('.mc-quote');
    assert.match(await p.textContent('.mc-quote'), /'스타터 팩'에 들어 있어요/);
    await tap('[data-mc="keep"]');
    await tap('#mc-reset');
    assert.equal((await t.ui()).draft.acc, 'glasses', '되돌리기 = 저장한 모습');
    step('레벨이 오르면 저장 가능 · IAP 꾸미기는 상품 안내');

    // 랜덤은 무료 · 가진 것만
    for (let i = 0; i < 12; i++) { await tap('#mc-random'); assert.equal((await t.ui()).trying, 0, '랜덤은 잠긴 것을 안 고른다'); }
    await tap('#mc-reset');
    step('랜덤(무료)은 쓸 수 있는 것만');

    // 친구 코드: 입어 보기 + 우정 테마
    const friendCode = await p.evaluate(() => import('./js/data/mycat.js').then((M) => M.encodeLook({ body: 'calico', acc: 'flower' })));
    await tap('#mc-friend-open');
    await p.waitForSelector('.mc-friend-dlg #mc-friend');
    await p.fill('#mc-friend', friendCode.toLowerCase());
    await tap('#mc-friend-ok');
    u = await t.ui();
    assert.deepEqual(u.draft, { body: 'calico', acc: 'flower' });
    assert.equal(await p.$('.mc-friend-dlg'), null, '입어 보면 창이 닫힌다');
    assert.equal((await t.S()).mycat.friend, friendCode);
    await tap('#mc-friend-open');
    await p.fill('#mc-friend', 'nope'); await tap('#mc-friend-ok');
    assert.ok(await p.$('.mc-friend-dlg'), '틀린 코드면 창이 남는다');
    await tap('[data-mc="friend-close"]');
    assert.deepEqual((await t.ui()).draft, { body: 'calico', acc: 'flower' }, '틀린 코드는 모습을 안 바꾼다');
    step('친구 코드(소문자도 OK) → 친구 모습 입어 보기 · 우정 테마 열림');

    // 자랑 카드: 저장하고 넘어간다
    await tap('#mc-to-card');
    await p.waitForSelector('.mycat[data-view="card"]');
    await p.waitForSelector('#mc-card');
    S = await t.S();
    assert.deepEqual([S.cat.coat, S.cat.accessory], ['calico', 'flower'], '바뀐 모습은 카드 전에 저장');
    const sizes = {};
    for (const f of ['feed', 'square', 'wide']) {
      await tap(`[data-mc-fmt="${f}"]`);
      await p.waitForFunction((x) => document.querySelector('#mc-card')?.dataset.fmt === x, f);
      sizes[f] = await canvasInfo(p);
      assert.ok(sizes[f].ink > 400, `${f}: 카드에 그림 · 글자가 있다`);
    }
    const ratio = (x) => Math.round((x.w / x.h) * 100) / 100;
    assert.deepEqual([ratio(sizes.feed), ratio(sizes.square), ratio(sizes.wide)], [0.8, 1, 1.78]);
    assert.equal(await p.$$eval('.mc-fmt canvas', (c) => c.length), 3, '크기 칸은 작은 실제 카드');
    await assertScreen(p, '자랑 카드');
    step('자랑 카드 3가지 크기(4:5 · 1:1 · 16:9) · 크기 칸 = 작은 실제 카드');

    // 잠긴 테마: 젤리가 모자라면 상점, 있으면 산다
    await tap('[data-mc-fmt="feed"]');
    await tap('[data-mc-theme="sakura"]');
    await p.waitForSelector('[data-mc="buy-theme"]');
    assert.equal(await p.$('#mc-share-x'), null, '잠긴 테마로는 공유 버튼이 없다');
    await tap('[data-mc="buy-theme"]');
    await p.waitForTimeout(200);
    assert.ok(await p.$('.panel'), '젤리가 모자라면 상점이 열린다');
    await p.evaluate(() => document.querySelector('.panel-wrap')?.remove());
    await p.evaluate(() => { __game.S.gems = 50; });
    await tap('[data-mc="buy-theme"]');
    S = await t.S();
    assert.equal(S.gems, 30); assert.ok(S.mycat.owned['theme:sakura']);
    await p.waitForSelector('#mc-share-x');
    step('잠긴 카드 테마: 젤리 모자람 → 상점 · 사면 열림(50 → 30)');

    await tap('[data-mc-theme="friend"]');
    await p.waitForSelector('#mc-share-x');
    const frames = await p.evaluate(() => Promise.all(['cream', 'sakura'].map((th) => Promise.all([import('./js/game/mycat_card.js'), import('./js/data/mycat.js')])
      .then(async ([C, M]) => C.drawCard({ S: __game.S, look: M.currentLook(__game.S), theme: th, fmt: 'feed', art: await C.loadCardArt([th]) }).cardInfo.frame))));
    assert.deepEqual(frames, ['frame_cream', 'frame_sakura'], '카드 액자는 전용 그림(무료 = 차양 · 리본, 젤리 = 레시피 카드)');
    await tap('[data-mc-theme="cream"]');

    // X 공유(웹): 그림 저장 + 글쓰기 창
    await p.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
    const [dl] = await Promise.all([p.waitForEvent('download'), tap('#mc-share-x')]);
    assert.match(dl.suggestedFilename(), /^cheesecat_feed_\d+\.png$/);
    const opened = await p.evaluate(() => window.__opened);
    assert.equal(opened.length, 1); assert.match(opened[0], /^https:\/\/x\.com\/intent\/post\?text=/);
    const txt = decodeURIComponent(opened[0].split('text=')[1]);
    assert.ok(txt.includes('#치즈냥베이커리') && txt.includes(sizes.feed ? (await t.ui()).code : ''), '글에 해시태그 · 고양이 코드');
    S = await t.S();
    assert.equal(S.mycat.shares, 1); assert.equal(S.gems, 30, '공유로 재화를 주지 않는다');
    assert.ok(await p.$('[data-mc-theme="stamp"]:not(.locked)'), '첫 자랑 → 자랑 도장 테마');
    const [dl2] = await Promise.all([p.waitForEvent('download'), tap('#mc-share-threads')]);
    assert.ok(dl2);
    assert.match((await p.evaluate(() => window.__opened))[1], /^https:\/\/www\.threads\.net\/intent\/post\?text=/);
    step('X · 쓰레드 공유(웹): 카드 그림 저장 + 글쓰기 창(글 · 코드 · 해시태그) · 첫 자랑에 도장 테마');

    await tap('#mc-close');
    assert.equal(await p.$('.mycat-wrap'), null);

    // 교감 화면 진입 버튼 + 세이브 유지
    await p.evaluate(() => import('./js/ui/ui.js').then((m) => m.openCatRoom()));
    await p.waitForSelector('#btn-mycat-room');
    assert.equal(await p.$('#btn-mycat-room .mc-new'), null, '한 번 열어 봤으면 NEW 없음');
    const room = await p.locator('[data-room=cafe]').elementHandle();
    assert.ok(await room.isDisabled(), '빵집 카페는 아직 잠김');
    await tap('[data-room=cafe]');
    assert.equal(await p.locator('.room-back').getAttribute('data-theme'), 'cozy');
    await p.evaluate(() => { __game.S.cat.level = 5; });
    await p.waitForSelector('[data-room=cafe]:enabled');
    assert.ok(await room.evaluate(el => el.isConnected), '레벨이 올라도 같은 방 버튼을 해제');
    for (const key of ['lounge', 'fireside', 'study', 'cozy', 'cafe']) {
      await tap(`[data-room="${key}"]`);
      assert.equal(await p.locator('[data-room][aria-pressed=true]').getAttribute('data-room'), key);
      assert.equal(await p.locator('.room-back').getAttribute('data-theme'), key);
      const loaded = await p.$$eval('.room-item', async items => {
        await Promise.all(items.map(img => img.decode()));
        return items.filter(img => img.naturalWidth).length;
      });
      assert.equal(loaded, 2, key + ' 양옆 가구 원화');
    }
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('cheesecat.save.v1')).cat.room), 'cafe');
    await p.evaluate(() => { __game.UI.closeLive(); __game.UI.openCatRoom(); });
    assert.equal(await p.locator('.room-back').getAttribute('data-theme'), 'cafe');
    step('잠긴 방 차단 · 레벨 해제 · 방 다섯 곳 · 저장 후 다시 열기');
    await tap('#btn-mycat-room');
    await p.waitForSelector('.mycat');
    await tap('#mc-close');
    const saved = await p.evaluate(() => import('./js/core/state.js').then((m) => { m.saveState(); return localStorage.getItem('cheesecat.save.v1'); }));
    assert.equal(JSON.parse(saved).mycat?.shares, 2, '세이브에 S.mycat (X · 쓰레드 두 번 자랑)');
    assert.deepEqual(t.errors, []);
    step('교감 화면 \'나만의 고양이\' 버튼 · 세이브에 남는다 · 콘솔 오류 0');
    await p.close();
  }

  // ───────── 2. 앱(Capacitor): 기기 공유 시트에 그림 + 글 ─────────
  {
    const t = await open({ native: true });
    const { p, tap } = t;
    await p.evaluate(() => import('./js/ui/mycat_ui.js').then((m) => m.openMyCat({ card: true })));
    await p.waitForSelector('#mc-card');
    assert.equal(await p.$('#mc-share-x'), null, '앱에서는 공유 시트 하나로(X · 쓰레드 앱이 그 안에)');
    await tap('#mc-share');
    await p.waitForFunction(() => window.__shared.length === 1);
    const sh = await p.evaluate(() => window.__shared[0]);
    assert.match(sh.files[0], /^file:\/\/\/cache\/cheesecat_feed_\d+\.png$/);
    assert.deepEqual(sh.text.match(/#[가-힣A-Za-z0-9_]+/gu), [
      '#치즈냥베이커리', '#고양이게임', '#힐링게임', '#타이쿤게임', '#베이커리게임',
      '#인디게임', '#캣맘', '#집사', '#고양이스타그램',
    ], '앱 공유 본문에도 승인된 해시태그 9개만 같은 순서로 넣는다');
    assert.equal(sh.title, '치즈냥 베이커리');
    assert.deepEqual(t.errors, []);
    step('앱: 공유 시트에 카드 그림 + 글(코드 · 해시태그)');
    await p.close();
  }

  // ───────── 3. 파츠 모드(실제 GPT 파츠): 치즈로 시작 · 몸마다 귀 · 꼬리 색 · 젤리 · 세트 · 저장 → 게임 안 고양이 · 카드 3가지 ─────────
  {
    const t = await open({ man: BROKEN, scale: SHOTS ? 2 : 1 });
    const { p, tap } = t;
    const st = await p.evaluate(() => window.__mycat);
    assert.equal(st.mode, 'parts');
    assert.equal(st.loaded.length, REAL.ready.length, '저장소의 실제 파츠는 다 읽힌다');
    assert.ok(st.failed.some((f) => f.startsWith('neck/broken')), '못 읽은 파츠는 그것만 빠진다');
    assert.equal(t.warns.length, 1, '경고는 한 줄');
    assert.equal(await p.evaluate(() => import('./js/game/art.js').then((a) => !!a.img.mycat?.mycatParts)), false, '저장 전에는 원화 치즈 그대로');
    await tap('#btn-menu'); await tap('#btn-mycat');
    await p.waitForSelector('.mycat[data-mode="parts"]');
    let u = await t.ui();
    assert.deepEqual([u.saved.body, u.saved.ears, u.saved.head, u.saved.neck], ['cheese', 'point', 'chef', 'scarf'], '메인 캐릭터 치즈(셰프 모자 · 목도리)로 시작');
    assert.deepEqual(await p.$$eval('[data-mc-tab]', (b) => b.map((x) => x.dataset.mcTab)), ['body', 'ears', 'tail', 'face', 'head', 'glasses', 'neck']);
    assert.deepEqual(await p.$$eval('[data-mc-item]', (b) => b.map((x) => x.dataset.mcItem)), ['body:cheese', 'body:cream', 'body:grey', 'body:tuxedo', 'body:calico', 'body:milktea']);
    assert.deepEqual(await p.$$eval('.mc-slot.jelly', (b) => b.length), 0, '털색은 모두 무료(젤리 칸 없음)');
    await quiet(p);
    if (SHOTS) await p.screenshot({ path: path.join(shotDir, 'mycat_make.png') });
    await assertScreen(p, '만들기(파츠 모드)');
    step('메뉴 → 나만의 고양이: 실제 GPT 파츠 35종(몸 6 · 귀 6 · 꼬리 6 · 표정 9 · 꾸밈 8) · 치즈로 시작 · 깨진 파츠만 빠짐');

    // 몸을 바꾸면 귀 · 꼬리 칸 그림도 그 몸 색(몸마다 색을 맞춘 그림)
    await t.pick('[data-mc-item="body:tuxedo"]');
    await tap('[data-mc-tab="ears"]');
    const earSrc = await p.$$eval('[data-mc-item^="ears:"] .th img', (xs) => xs.map((x) => x.dataset.part)); // 칸 그림은 그려진 곳만 자른 것 · 원본 파일은 data-part
    assert.equal(earSrc.length, 6);
    assert.ok(earSrc.every((x) => /_tuxedo\.webp$/.test(x)), earSrc.join(' '));
    await tap('[data-mc-tab="face"]');
    assert.ok((await p.$$eval('[data-mc-item^="face:"] .th img', (xs) => xs.map((x) => x.getAttribute('src')))).every((x) => x.startsWith('data:image/png')), '표정 칸은 그 몸 머리에 얹은 그림');
    await tap('[data-mc-tab="body"]'); await t.pick('[data-mc-item="body:cheese"]');
    step('몸을 바꾸면 귀 · 꼬리 칸 그림이 그 몸 색으로 · 표정 칸은 지금 머리에 얹어 보여 준다');

    // 젤리 아이템 입어 보기 → 견적 → 세트가 더 싸다
    await tap('[data-mc-tab="face"]'); await t.pick('[data-mc-item="face:smile"]');
    assert.equal(await p.$('[data-mc-set]'), null, '무료 것만 고를 때는 지갑 안내가 없다');
    await tap('[data-mc-tab="ears"]'); await t.pick('[data-mc-item="ears:tuft"]');
    assert.ok(await p.$('[data-mc-set="fluffy"]'), '세트 아이템(털뭉치 귀)을 입어 보면 그 세트만 안내');
    await tap('[data-mc-tab="tail"]'); await t.pick('[data-mc-item="tail:fluffy"]');
    u = await t.ui();
    assert.equal(u.trying, 2, '털뭉치 귀 · 복슬 꼬리(젤리 15 + 15) 입어 보는 중');
    assert.ok(await p.$('[data-mc-set="fluffy"]'), '복슬 세트(25) 안내');
    assert.deepEqual(await p.$$eval('.mc-slot.jelly', (b) => b.map((x) => x.dataset.mcItem)), ['tail:fluffy'], '젤리 칸만 화려한 칸(흰 끝 꼬리는 무료)');
    assert.ok(await p.$('[data-mc-item="tail:fluffy"].on.locked .mc-price'), '고른 젤리 칸: 값 표시');
    await quiet(p);
    if (SHOTS) await p.screenshot({ path: path.join(shotDir, 'mycat_parts.png') });
    await assertScreen(p, '파츠 선택');
    await tap('#mc-save');
    await p.waitForSelector('[data-mc="save-buy"]');
    assert.match(await p.textContent('.mc-quote'), /털뭉치 귀/);
    assert.match(await p.textContent('[data-mc="save-buy"]'), /30/);
    if (SHOTS) { await quiet(p); await p.screenshot({ path: path.join(shotDir, 'mycat_save_quote.png') }); }
    await tap('[data-mc="keep"]');
    await p.evaluate(() => { __game.S.gems = 30; });
    await tap('[data-mc-set="fluffy"]');
    let S = await t.S();
    assert.equal(S.gems, 5, '세트 25(낱개 30)');
    assert.ok(S.mycat.owned['ears:tuft'] && S.mycat.owned['tail:fluffy']);
    assert.equal((await t.ui()).trying, 0);
    await tap('#mc-save');
    S = await t.S();
    assert.equal(S.mycat.on, true);
    assert.deepEqual([S.mycat.look.body, S.mycat.look.ears, S.mycat.look.tail, S.mycat.look.face], ['cheese', 'tuft', 'fluffy', 'smile']);
    assert.equal(S.cat.coat, 'cheese', '교감 화면 3D 털색도 가장 닮은 것');
    step('젤리 아이템은 입어 보기 무료 · 저장할 때 견적(30) · 세트(25)가 더 싸다 · 사면 저장');

    const spr = await p.evaluate(() => import('./js/game/art.js').then(({ img }) => { const m = img.mycat; return m && { parts: !!m.mycatParts, w: m.width, h: m.height }; }));
    assert.ok(spr?.parts, '저장하면 게임 안 고양이(img.mycat)가 파츠 그림으로');
    assert.ok(spr.w > 100 && spr.h > 100);
    const dec = await p.evaluate((c) => import('./js/data/mycat.js').then((M) => M.decodeLook(c)), (await t.ui()).code);
    assert.equal(dec.v, 1); assert.deepEqual([dec.look.ears, dec.look.tail], ['tuft', 'fluffy']);
    // 표정 · 안경에 따라 눈 깜빡임 자리
    const rig = await p.evaluate(() => Promise.all([import('./js/game/mycat_compose.js'), import('./js/data/mycat.js')]).then(([X, M]) => {
      const lk = { ...M.currentLook(__game.S), face: 'open', glasses: 'none' };
      const a = X.partsSprite(lk), b = X.partsSprite({ ...lk, face: 'smile' }), c = X.partsSprite({ ...lk, glasses: 'round' });
      return [a.rig?.eyes?.length ?? -1, b.rig?.eyes?.length ?? -1, c.rig?.eyes?.length ?? -1];
    }));
    assert.deepEqual(rig, [2, 0, 0], '뜬 눈은 깜빡임 2개 · 감은 눈 · 안경은 안 깜빡임');
    step('저장 → 게임 안 고양이가 파츠 그림(눈 깜빡임 자리 포함) · 고양이 코드 v1');
    // 턱 앞에 목도리 뒤쪽 고리가 드러나거나 술이 발밑까지 닿지 않는지 원화 픽셀을 확인한다.
    const collars = await p.evaluate(async parts => {
      const { composeParts, alphaBox, partsSprite } = await import('./js/game/mycat_compose.js');
      return Object.keys(parts).filter(k => k.startsWith('body/')).map(key => {
        const body = key.split('/')[1], look = { body, neck: 'scarf' };
        const [x, y] = parts[key].anchors.neck.at.map(Math.round);
        const collar = composeParts(look, slot => slot === 'neck'), box = alphaBox(collar);
        const ctx = collar.getContext('2d');
        const alpha = offset => ctx.getImageData(x, y + offset, 1, 1).data[3];
        const hole = alpha(-30), band = alpha(30);
        // 몸통과 목도리만 올려 호흡·기울기·쓰다듬기 도중 두 레이어의 실측 변환을 비교한다.
        const sprite = partsSprite(look), out = document.createElement('canvas').getContext('2d');
        const draw = out.drawImage.bind(out), matrices = [];
        out.drawImage = (...args) => { matrices.push(out.getTransform().toString()); draw(...args); };
        let together = true;
        for (const t of [0, .33, .72, 1.04, 1.8, 2.22]) {
          matrices.length = 0;
          sprite.drawParts(out, 0, 0, 240, 240, { t, sway: Math.sin(3 * t), closed: t > 1 ? 1 : 0, smile: t > 1 });
          together &&= matrices.length >= 2 && matrices[0] === matrices.at(-1);
        }
        return { body, hole, band, gap: parts[key].at[1] - box[3], together };
      });
    }, REAL.parts);
    assert.ok(collars.length >= 6);
    for (const c of collars) {
      assert.ok(c.hole < 8 && c.band >= 200 && c.gap >= 28, '목도리 착용 위치 ' + JSON.stringify(c));
      assert.ok(c.together, c.body + ' 몸통과 목도리의 호흡·쓰다듬기 변환 분리');
    }
    step(`목도리 몸통 ${collars.length}종 · 턱과 발 여백 · 호흡/쓰다듬기 각 6프레임`);

    await tap('#mc-to-card');
    await p.waitForSelector('#mc-card');
    const sizes = {};
    for (const f of ['feed', 'square', 'wide']) {
      await tap(`[data-mc-fmt="${f}"]`);
      await p.waitForFunction((x) => document.querySelector('#mc-card')?.dataset.fmt === x, f);
      sizes[f] = await canvasInfo(p);
      assert.ok(sizes[f].ink > 400, `${f}: 카드에 그림 · 글자가 있다`);
    }
    await tap('[data-mc-fmt="feed"]');
    await p.fill('#mc-line', '오늘도 빵 굽는 중'); await p.press('#mc-line', 'Enter');
    assert.equal(await p.$eval('.mc-say.on', (b) => b.textContent), '오늘도 빵 굽는 중', '한마디: Enter 로 카드에 반영');
    await quiet(p);
    if (SHOTS) await p.screenshot({ path: path.join(shotDir, 'mycat_card_view.png') });
    // 카드 그림 원본(공유되는 그 그림): 치즈(저장한 모습) · 삼색이 · 턱시도 — 각자 만든 고양이
    if (SHOTS) {
      const looks = {
        feed: null,
        square: { body: 'calico', ears: 'fold', tail: 'curl', face: 'heart', head: 'red_ribbon', glasses: 'none', neck: 'bell' },
        wide: { body: 'tuxedo', ears: 'round', tail: 'tip', face: 'wink', head: 'beret', glasses: 'round', neck: 'none' },
      };
      // 무료 치즈 차양 액자 · 젤리 벚꽃 레시피 카드 액자(더 화려한 쪽) · 무료 하늘 리본 액자
      for (const [f, th, line] of [['feed', 'cream', '오늘도 빵 굽는 중'], ['square', 'sakura', '같이 빵 먹을래?'], ['wide', 'sky', '놀러 오세요!']]) {
        const url = await p.evaluate(async ([fmt, theme, ln, lk0]) => {
          const [C, M, X] = await Promise.all([import('./js/game/mycat_card.js'), import('./js/data/mycat.js'), import('./js/game/mycat_compose.js')]);
          const art = await C.loadCardArt([theme]), look = lk0 ? M.cleanLook(lk0) : M.currentLook(__game.S);
          return C.drawCard({ S: __game.S, look, theme, fmt, catImg: X.lookImage(look, M.mode()), art, line: ln }).toDataURL('image/png');
        }, [f, th, line, looks[f]]);
        fs.writeFileSync(path.join(shotDir, `mycat_card_${f}.png`), Buffer.from(url.split(',')[1], 'base64'));
      }
    }
    assert.deepEqual(t.errors, []);
    step('파츠 모습으로 자랑 카드 3가지 크기 · 콘솔 오류 0');
    await p.close();
  }

  // ───────── 4. 기기 화면: 아이폰 가로(노치 · 홈 막대 안전 영역) · 아이패드(4:3) ─────────
  for (const [name, viewport, insets] of [['iphone', { width: 844, height: 390 }, { l: 47, r: 47, b: 21 }], ['ipad', { width: 1024, height: 768 }, { l: 0, r: 0, b: 20 }]]) {
    const t = await open({ viewport, insets, scale: SHOTS && name === 'iphone' ? 2 : 1 });
    const { p, tap } = t;
    await tap('#btn-menu'); await tap('#btn-mycat');
    await p.waitForSelector('.mycat[data-mode="parts"]');
    await tap('[data-mc-tab="face"]'); await quiet(p);
    await assertScreen(p, `${name} 만들기`);
    if (SHOTS && name === 'iphone') await p.screenshot({ path: path.join(shotDir, 'mycat_make_iphone.png') });
    await tap('#mc-to-card'); await p.waitForSelector('#mc-card'); await quiet(p);
    await assertScreen(p, `${name} 자랑 카드`);
    if (SHOTS && name === 'iphone') await p.screenshot({ path: path.join(shotDir, 'mycat_card_iphone.png') });
    assert.deepEqual(t.errors, []);
    step(`${name === 'iphone' ? '아이폰 가로(노치 47 · 홈 막대 21)' : '아이패드 4:3'}: 버튼 78 무대 px 이상 · 안전 영역 안 · 코드로 그린 판 없음`);
    await p.close();
  }
  console.log('mycat e2e: 통과');
} finally {
  await browser.close();
  server.close();
}
