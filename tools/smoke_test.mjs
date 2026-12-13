#!/usr/bin/env node
// 스모크 테스트: 헤드리스 브라우저로 첫 실행부터 핵심 흐름을 한 바퀴 돌려 본다.
// 사용법: npm test   (playwright 필요)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const www = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const tap = (sel) => p.dispatchEvent(sel, 'pointerdown');
const S = () => p.evaluate(() => JSON.parse(JSON.stringify(__game.S)));
const dismissCards = async () => { await p.waitForTimeout(1300); while (await p.$('.card-get .btn')) { await tap('.card-get .btn'); await p.waitForTimeout(150); } };
const step = (name) => console.log('  ✓', name);

try {
  // 타이틀 → 이름 짓기 → 첫 포토카드
  await p.goto(url);
  await p.waitForSelector('#title:not([hidden])');
  await p.mouse.click(900, 400);
  await p.fill('#name-input', '모찌'); await tap('#name-ok');
  await p.waitForFunction(() => __game.S.cards.open);
  assert.equal((await S()).cat.name, '모찌'); step('이름 짓기 + 오픈 기념 포토카드');

  // (띠 경계의 반 픽셀 섞임 때문에 고양이 4종 합쳐 200여 픽셀은 원래 다르다. 귀 조각이 어긋나면 수천 픽셀이 된다)
  // 퍼펫 귀: 가만히 있으면 원본 그림과 같고, 어느 시각 · 어느 자세에서도 머리에서 떨어지거나 구멍이 나지 않는다
  const ear = await p.evaluate(async () => {
    const { img } = await import('./js/game/art.js'); const { drawPuppet } = await import('./js/game/puppet.js');
    const out = { restDiff: 0, holes: 0, maxMove: 0, frames: 0 };
    for (const name of ['mycat', 'milk_pup', 'choco_pup', 'calico_pup']) {
      const im = img[name], W = im.width + 40, H = im.height + 20;
      const shot = (pose) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); drawPuppet(x, im, 20, 10, im.width, im.height, { blink: false, idle: 0, tail: 0, breathe: 0, ...pose }); return x.getImageData(0, 0, W, H).data; };
      // 귀를 뗀 적 없는 원본(리그의 src)을 그대로 그린 것과 견준다
      const ref = (() => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(im.rig.src, 20, 10); return x.getImageData(0, 0, W, H).data; })();
      const top = Math.round(Math.max(...im.rig.earL.map((e) => e.base)) + 10) + 2; // 귀가 있는 머리 위쪽만 본다
      const rest = shot({ t: 1, earIdle: false });
      for (let i = 0; i < W * top * 4; i += 4) if (Math.abs(rest[i + 3] - ref[i + 3]) > 24 || (ref[i + 3] > 200 && Math.abs(rest[i] - ref[i]) + Math.abs(rest[i + 1] - ref[i + 1]) + Math.abs(rest[i + 2] - ref[i + 2]) > 36)) out.restDiff++;
      const poses = [{ t: 1, ears: 1 }, { t: 1, twitch: 1 }, { t: 1, ears: 1, twitch: 1 }];
      for (let seed = 0; seed < 9; seed += 0.7) for (let t = 0; t < 14; t += 0.09) poses.push({ t, seed }); // 진입 직후(음수 시각 포함)부터 두 주기 넘게
      for (const po of poses) {
        const d = shot(po); out.frames++;
        let moved = 0;
        // 구멍 = 원래 불투명했는데 비었고, 위 · 왼쪽 · 오른쪽이 그림으로 막힌 안쪽 자리 (귀 끝 · 윤곽선이 비켜난 자리는 구멍이 아니다)
        const above = new Uint8Array(W), inside = (xx, y) => [[-4, 0], [4, 0], [0, -4], [0, 4]].every(([ax, ay]) => rest[((y + ay) * W + xx + ax) * 4 + 3] > 250); // 윤곽선에서 4px 넘게 안쪽
        for (let y = 0; y < top; y++) {
          let first = W, lastX = -1;
          for (let xx = 0; xx < W; xx++) if (d[(y * W + xx) * 4 + 3] > 200) { if (first === W) first = xx; lastX = xx; }
          for (let xx = 0; xx < W; xx++) {
            const i = (y * W + xx) * 4;
            if (d[i + 3] > 200) above[xx] = 1;
            else if (rest[i + 3] > 250 && above[xx] && xx > first && xx < lastX && inside(xx, y)) out.holes++;
            if (rest[i + 3] < 20 && d[i + 3] > 200) moved++;
          }
        }
        out.maxMove = Math.max(out.maxMove, moved);
      }
    }
    return out;
  });
  assert.ok(ear.restDiff < 400, '귀: 가만히 있을 때 원본과 다른 픽셀 ' + ear.restDiff);
  assert.equal(ear.holes, 0, '귀: 움직일 때 머리에 구멍/틈 ' + ear.holes);
  assert.ok(ear.maxMove > 20 && ear.maxMove < 900, '귀: 움직임 크기(바깥으로 새로 덮인 픽셀) ' + ear.maxMove);
  step(`퍼펫 귀: 원본과 일치 · ${ear.frames}프레임 동안 틈 없음`);

  // 반자동 수익: 8초마다 1코인 (틱을 앞당겨 확인)
  const base = await p.evaluate(() => import('./js/core/idle.js').then((m) => ({ live: m.coinsPerTick(__game.S), base: m.coinsPerTick(__game.S, { live: false, clean: 100 }) })));
  assert.equal(base.base, 1, '새 게임 기본 수익 = 8초당 1코인');
  assert.equal(await p.evaluate(() => document.querySelector('#hud-rate').textContent), `+${base.live.toFixed(1)}/8초`, 'HUD 에 지금 수익(이벤트 포함)');
  let s0 = await S();
  await p.evaluate(() => { __game.S.idle.t = 7.95; });
  await p.waitForFunction((g) => __game.S.gold >= g + 1, s0.gold, { timeout: 3000 });
  s0 = await S(); assert.equal(s0.stats.ticks, 1); assert.equal(s0.gold, 1, '첫 틱 = 1코인');
  step(`반자동 수익 틱 (기본 8초당 1코인, 지금 ${base.live.toFixed(1)} — 이벤트 포함)`);

  // 손님: 주문 없이 자리에 머물다 빵을 하나 들고 나간다 → 하트가 고양이에게
  await p.waitForFunction(() => __game.G.world.customers.some((c) => c.state === 'browse'), null, { timeout: 20000 });
  await p.evaluate(() => { for (const c of __game.G.world.customers) if (c.state === 'browse') c.t = 0; });
  await p.waitForFunction(() => __game.S.stats.visits >= 1 && __game.S.cat.petEnergy >= 1, null, { timeout: 5000 });
  s0 = await S(); assert.ok(Object.keys(s0.dex).length >= 1, '다녀간 손님은 도감에 등록');
  step('손님 분위기 연출: 자리 → 빵 하나 → 하트 · 도감');

  // 목표: 완료된 목표를 톡해서 보상 받기
  await p.evaluate(() => { __game.S.stats.ticks = 3; });
  const gi = s0.goal.i; while (await p.evaluate(() => __game.Meta.goalState().done)) { await tap('#goal'); await p.waitForTimeout(100); }
  assert.ok((await S()).goal.i > gi); step('목표 보상 받기');
  await dismissCards();

  // 관리: 청결도가 떨어지면 먼지가 보이고, 톡하면 치워지며 수익 배율이 오른다
  await p.evaluate(() => { __game.S.care.clean = 40; });
  await p.waitForFunction(() => __game.G.world.dust.length >= 3);
  const dust = await p.evaluate(() => ({ ...__game.G.world.dust[0] }));
  const m0 = await p.evaluate(() => __game.S.care.clean);
  await p.mouse.click(dust.x, dust.y - 6); await p.waitForTimeout(150);
  s0 = await S(); assert.ok(s0.care.clean >= m0 + 14, '먼지를 치우면 청결도 +15'); assert.equal(s0.stats.cleans, 1);
  step('관리: 먼지 치우기 → 청결도 · 수익 배율');

  // 꾸미기: 빈자리(+)를 톡 → 패널에서 화분 놓기 → 꾸미기 배율
  await p.evaluate(() => { __game.S.gold = 100; const c = __game.G.world.cat; c.state = 'idle'; c.t = 99; c.x = 340; c.y = 670; c.gift = 0; c.play = 0; }); await p.waitForTimeout(100);
  const slot = await p.evaluate(() => import('./js/game/render.js').then((m) => m.decorHintSlot()));
  assert.equal(slot, 'plant');
  const pp = await p.evaluate(() => import('./js/game/layout.js').then((m) => m.DECOR_POS.plant));
  await p.mouse.click(pp.x, pp.y - 30); await p.waitForSelector('.decor-card.focus[data-slot=plant]');
  const r0 = await p.evaluate(() => __game.G.world && import('./js/core/idle.js').then((m) => m.coinsPerTick(__game.S)));
  await tap('[data-decor=plant1]'); await p.waitForTimeout(150);
  const r1 = await p.evaluate(() => import('./js/core/idle.js').then((m) => m.coinsPerTick(__game.S)));
  s0 = await S(); assert.ok(s0.decor.plant1); assert.equal(s0.gold, 60); assert.ok(r1 > r0 * 1.04, '꾸미기 +5%');
  await tap('.x'); step(`꾸미기: 화분 놓기 (틱 ${r0.toFixed(2)} → ${r1.toFixed(2)})`);

  // 오븐 러시(선택형 1분 미니게임): 행동력 5 → 오븐 칸 톡 → 점수 × 틱 수익 코인
  await p.evaluate(() => { __game.S.energy = 30; }); await p.mouse.click(370, 420);
  await p.waitForSelector('#rush-start'); await tap('#rush-start');
  await p.waitForSelector('.rush-grid');
  for (let i = 0; i < 30; i++) { // 나타난 빵을 몇 개 톡
    const cell = await p.evaluate(() => [...document.querySelectorAll('.rush-cell.bread')].map((e) => e.dataset.cell)[0]);
    if (cell !== undefined) await tap(`[data-cell="${cell}"]`);
    await p.waitForTimeout(80);
  }
  const live = await p.evaluate(() => import('./js/ui/ovenrush.js').then((m) => m.rushState()));
  assert.ok(live.points > 0 && live.t < 60 && live.t > 50, '빵을 톡하면 점수, 타이머는 1분부터');
  assert.match(await p.evaluate(() => document.querySelector('.rush-time').textContent), /^0:[45]\d$/, '남은 시간 표시는 1:00 에서 내려온다');
  const unit = await p.evaluate(() => import('./js/ui/ovenrush.js').then((m) => m.rushUnit()));
  const goldR = (await S()).gold;
  await p.evaluate(() => import('./js/ui/ovenrush.js').then((m) => m.debugRush(100)));
  await p.waitForSelector('#rush-done');
  // 결과 화면의 고양이 그림은 원본 비율 그대로 (찌그러지지 않는다)
  const ratio = await p.evaluate(() => { const im = document.querySelector('.rush-result .rush-cat'), r = im.getBoundingClientRect(); return { nat: im.naturalWidth / im.naturalHeight, shown: r.width / r.height, h: r.height }; });
  assert.ok(Math.abs(ratio.nat - ratio.shown) < 0.02 && ratio.h > 60, `결과 그림 비율 원본 ${ratio.nat.toFixed(3)} / 화면 ${ratio.shown.toFixed(3)}`);
  await tap('#rush-done');
  s0 = await S(); assert.equal(s0.energy, 25); assert.equal(s0.stats.rush, 1); assert.equal(s0.gold - goldR, Math.round(100 * unit));
  step(`오븐 러시: 1분 스테이지 미니게임 · 결과 그림 비율 유지 (100점 → ${Math.round(100 * unit)}코인)`);
  await dismissCards();

  // 관리 업그레이드 / 메뉴 / 직원 고용·레벨업 / 캣타워
  await p.evaluate(() => { __game.S.gold += 50000; __game.S.stats.earned += 500; });
  await p.waitForTimeout(100); await p.mouse.click(1126, 452); await tap('[data-upgrade=counter]'); await p.mouse.click(640, 700);
  await p.mouse.click(690, 300); await tap('.popover .btn'); await p.waitForTimeout(300);
  await p.mouse.click(262, 135);
  for (const id of ['milk', 'calico', 'choco']) await tap(`[data-hire=${id}]`);
  await p.waitForTimeout(400); await tap('[data-stafflv=milk]'); await tap('.x');
  await dismissCards();
  await p.evaluate(() => { __game.G.world.customers.length = 0; __game.G.world.guestT = 99; }); // 통로를 지나는 손님이 먼저 눌리지 않게
  await p.mouse.click(1196, 620); await tap('#buy-tower');
  await p.evaluate(() => { __game.G.world.guestT = 1; });
  await dismissCards();
  let s = await S();
  assert.equal(s.stations.counter, 2); assert.ok(s.breads.croissant.unlocked);
  assert.deepEqual(s.staff, { milk: true, calico: true, choco: true }); assert.equal(s.staffLv.milk, 2); assert.ok(s.tower);
  step('관리 업그레이드 · 메뉴 · 직원 고용/레벨업 · 캣타워');

  // 겹침 0: 손님끼리 · 손님과 고양이/직원/알바생이 한 프레임도 겹치지 않는다 (2분 빨리 돌리기)
  const overlap = await p.evaluate(async () => {
    const g = __game, w = g.G.world, { img } = await import('./js/game/art.js');
    const bodyW = (k, hgt) => 0.8 * hgt * img[k].width / img[k].height; // 그림 캔버스의 투명 여백을 뺀 몸 폭
    for (const id of ['latte', 'mocha', 'berry', 'mint', 'star']) if (!g.S.helpers[id]) { g.S.helpers[id] = true; g.G.addHelperActor(id); }
    const box = (a, hgt, wd) => ({ l: a.x - wd / 2, r: a.x + wd / 2, t: a.y - hgt, b: a.y });
    const hit = (p, q) => p.l < q.r - 4 && q.l < p.r - 4 && p.t < q.b - 4 && q.t < p.b - 4;
    let worst = null, frames = 0, maxGuests = 0, maxHelpers = 0, badges = 0;
    const seen = new Set();
    for (let i = 0; i < 4800; i++) {
      g.G.update(0.05); frames++;
      maxHelpers = Math.max(maxHelpers, Object.keys(w.helpers).length); Object.keys(w.helpers).forEach((id) => seen.add(id));
      const cs = w.customers.map((c) => box(c, 138, bodyW(c.kind, 138)));
      maxGuests = Math.max(maxGuests, w.customers.length);
      const cat = w.cat.state === 'nap' ? null : box(w.cat, 190, bodyW('mycat', 190));
      const others = [...Object.values(w.staff).map((a) => box(a, 150, bodyW(a.id + '_pup', 150))), ...Object.values(w.helpers).map((a) => box(a, 138, bodyW('h_' + a.id, 138))), ...(cat ? [cat] : [])];
      for (let a = 0; a < cs.length; a++) {
        for (let b = a + 1; b < cs.length; b++) if (hit(cs[a], cs[b])) worst ||= { i, what: 'guest-guest', c: w.customers.map((c) => [c.state, Math.round(c.x), Math.round(c.y)]) };
        for (const o of others) if (hit(cs[a], o)) worst ||= { i, what: 'guest-other', c: [w.customers[a].state, Math.round(w.customers[a].x), Math.round(w.customers[a].y)], o };
      }
    }
    g.S.gold += 1e7; badges = Object.keys(g.S.stations).filter((st) => g.G.upgradeBadge() === st).length; g.S.gold -= 1e7;
    for (let i = 0; i < 6; i++) g.UI.toast('알림 ' + i);
    const toasts = document.querySelectorAll('#toasts .toast').length;
    return { worst, frames, maxGuests, maxHelpers, shifts: seen.size, badges, toasts, visits: g.S.stats.visits, kinds: [...new Set(w.customers.map((c) => c.kind))] };
  });
  assert.ok(overlap.maxHelpers <= 2 && overlap.shifts >= 3, '알바생은 두 자리에서 교대: ' + JSON.stringify([overlap.maxHelpers, overlap.shifts]));
  assert.equal(overlap.badges, 1, '업그레이드 배지는 하나만');
  assert.ok(overlap.toasts <= 3, '토스트는 최근 3개만: ' + overlap.toasts);
  assert.equal(overlap.worst, null, '겹침: ' + JSON.stringify(overlap.worst));
  assert.ok(overlap.maxGuests >= 2, '손님이 여러 마리 와도');
  step(`손님 겹침 0 (${overlap.frames}프레임 = 게임 4분 · 최대 ${overlap.maxGuests}마리 동시 · 실제 스프라이트 폭) · 알바생 교대 ${overlap.shifts}마리 · 배지 1개 · 토스트 ≤3`);

  // 내 고양이: 쓰다듬기(하트 사용) / 간식 / 꾸미기
  await p.evaluate(() => { __game.S.cat.petEnergy = 10; __game.G.world.customers.length = 0; const c = __game.G.world.cat; c.state = 'idle'; c.sortY = null; c.gift = 0; c.play = 0; c.t = 99; c.x = 300; c.y = 670; });
  await p.mouse.click(300, 600); await p.waitForSelector('.cat-room');
  await p.mouse.move(420, 300); await p.mouse.down();
  for (let i = 0; i < 6; i++) { await p.mouse.move(380 + (i % 2) * 100, 300, { steps: 2 }); await p.waitForTimeout(240); }
  await p.mouse.up();
  await p.waitForSelector('.next-lv'); await p.evaluate(() => { __game.S.cat.level = Math.max(2, __game.S.cat.level); }); await p.waitForSelector('[data-treat=cake]');
  await tap('[data-treat=cake]'); await p.waitForTimeout(200); await tap('[data-acc=flower]');
  s = await S();
  assert.ok(s.cat.petEnergy < 10, '쓰다듬으면 하트를 쓴다'); assert.ok(s.stats.pets > 0); assert.ok(s.cat.level >= 2); assert.equal(s.cat.accessory, 'flower');
  assert.equal(await p.evaluate(() => document.querySelector('.cat-stage').dataset.mode), '2.5d', '리깅 GLB 가 없으면 2.5D 퍼펫');
  step('쓰다듬기 · 간식 · 호감도 · 꾸미기');
  await tap('.cat-room .x'); await dismissCards();

  // 사진 모드
  await tap('#btn-photo'); await tap('[data-frame=polaroid]'); await tap('#photo-shutter');
  await p.waitForSelector('#photo-img'); await tap('#photo-close'); await tap('#photo-exit');
  assert.equal((await S()).photos.length, 1); step('사진 모드 촬영');
  await dismissCards();

  // 상점(테스트 결제). 메뉴는 목표를 진행하면 열린다.
  assert.equal(await p.locator('#btn-shop').isHidden(), (await S()).goal.i < 5);
  await p.evaluate(() => { __game.S.goal.i = 20; }); await p.waitForTimeout(100);
  await tap('#btn-menu'); await tap('#btn-shop'); await tap('[data-buy=removeAds]'); await tap('.modal .btn:not(.ghost)');
  await p.waitForTimeout(300); await tap('.x');
  assert.ok((await S()).iap.removeAds); step('인앱결제 자리(테스트 지급)');

  // 수집/성장 · BM: 가게 확장 → 알바생(골드/젤리) → 테마 → 출석/미션/냥패스 → 미니게임
  // 젤리 수를 정확히 비교하려고 도감 첫 등록 보상이 끼어들지 않게 미리 채워 둔다
  await p.evaluate(() => { const S = __game.S; for (const id of ['bunny', 'bear', 'puppy', 'chick', 'pig', 'moon', 'purr', 'gourmet']) S.dex[id] ||= 1; for (const id of ['latte', 'mocha', 'berry', 'mint', 'star']) delete S.helpers[id]; __game.G.initWorld(); S.gold += 40000; S.gems = 500; });
  await p.evaluate(() => __game.UI.openExpand()); await tap('#expand-go'); await p.waitForTimeout(200);
  await p.evaluate(() => __game.UI.openHire('helpers'));
  await tap('[data-helper=latte]'); await tap('[data-helper-gem=mocha]'); await p.waitForTimeout(200);
  s = await S();
  assert.equal(s.shopLv, 2); assert.ok(s.helpers.latte && s.helpers.mocha); step('가게 확장 + 알바생 해금(골드 · 젤리)');

  await p.evaluate(() => __game.UI.openShop('theme')); await tap('[data-theme=mintchoco]'); await p.waitForTimeout(200);
  await tap('[data-tab=pack]'); await tap('[data-buy=nyanPass]'); await tap('.modal .btn:not(.ghost)'); await p.waitForTimeout(200);
  await tap('[data-tab=free]'); await tap('[data-ad=gems]'); await p.waitForTimeout(300);
  s = await S();
  assert.equal(s.theme, 'mintchoco'); assert.ok(s.pass.premium); assert.equal(s.gems, 10); step('테마 구매 · 냥패스 · 보상형 광고(젤리)');

  await p.evaluate(() => { __game.S.pass.xp = 250; __game.S.daily.prog.visit = 30; __game.UI.openEvents(); });
  await tap('#attend-claim'); await tap('[data-mission=visit]'); await tap('[data-tab=pass]');
  await tap('[data-pass=free-0]'); await tap('[data-pass=paid-0]'); await p.waitForTimeout(200);
  s = await S();
  assert.ok(s.daily.attended && s.daily.claimed.visit && s.pass.free[0] && s.pass.paid[0]); assert.equal(s.gems, 70); step('출석 · 일일 미션 · 냥패스 보상');

  const e0 = s.energy, gold0 = s.gold;
  for (const g of ['catch', 'match', 'timing']) {
    await p.evaluate(() => __game.UI.openMini()); await tap(`[data-mini=${g}]`); await p.waitForTimeout(300);
    await p.evaluate(() => import('./js/ui/minigames.js').then((m) => m.debugFinish(0.9, 12))); await tap('#mini-done');
  }
  s = await S();
  assert.equal(s.energy, e0 - 15); assert.ok(s.gold > gold0); assert.equal(s.mini.plays, 4); step('미니게임 3종 (행동력 소모 · 보상)');
  await p.evaluate(() => __game.UI.closeLive());

  // 손님 도감 · 비밀 고양이(희귀 손님 초대 광고) · 말풍선 미니게임 · 의상
  const gems0 = (await S()).gems;
  await p.evaluate(() => { const g = __game; g.G.world.customers.length = 0; delete g.S.dex.purr; delete g.S.dex.moon; delete g.S.dex.gourmet; g.G.world.flyer = 30; });
  await p.mouse.click(1215, 290); await tap('#ad-guest'); await p.waitForTimeout(300);
  assert.equal((await S()).daily.ads.guest, 1);
  await p.waitForFunction(() => __game.G.world.customers.some((c) => ['moon', 'purr', 'gourmet'].includes(c.kind)), null, { timeout: 15000 }); // 고양이가 캣타워로 건너가는 중이면 그다음에 들어온다
  const goldS = (await S()).gold;
  await p.waitForFunction(() => { const c = __game.G.world.customers.find((o) => ['moon', 'purr', 'gourmet'].includes(o.kind)); if (c?.state === 'browse') c.t = 0; return !c || c.has; }, null, { timeout: 20000 });
  s = await S(); const sec = ['moon', 'purr', 'gourmet'].find((id) => s.dex[id]);
  assert.ok(sec, '비밀 고양이 도감 등록'); assert.ok(s.gems >= gems0 + 10); assert.ok(s.gold > goldS, '비밀 고양이는 선물을 두고 간다');
  await p.evaluate(() => __game.UI.openCards('dex')); await p.waitForSelector(`[data-dex=${sec}]:not(.off)`);
  await p.evaluate(() => __game.UI.closeLive());
  await p.evaluate(() => { const g = __game, c = g.G.world.cat; g.G.world.customers.length = 0; g.S.energy = 10; c.state = 'idle'; c.sortY = null; c.gift = 0; c.t = 99; c.x = 300; c.y = 670; c.play = 40; });
  await p.mouse.click(300, 600); await p.waitForTimeout(300);
  await p.evaluate(() => import('./js/ui/minigames.js').then((m) => m.debugFinish(0.9, 12))); await tap('#mini-done');
  s = await S(); assert.equal(s.energy, 5); assert.equal(s.mini.plays, 5);
  await p.evaluate(() => __game.UI.openShop('pack')); await tap('[data-buy=costumeBerry]'); await tap('.modal .btn:not(.ghost)'); await p.waitForTimeout(300);
  await p.evaluate(() => __game.UI.closeLive());
  assert.ok((await S()).iap.costumeBerry); assert.ok(await p.evaluate(() => __game.G.accessoryUnlocked({ iap: 'costumeBerry' })));
  step('손님 도감 · 희귀 손님 초대(보상 광고) · 비밀 고양이 선물 · 말풍선 미니게임 · 의상');

  // 3D 슬롯 구조 유지 확인: 교감 화면 3D 리그(터치 → 부위 반응)와 인트로 무대
  const z3 = await p.evaluate(async () => {
    const { createCat3D } = await import('./js/ui/cat3d.js');
    const cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:380px;z-index:99'; document.body.append(cv);
    const cat = await createCat3D(cv, {});
    if (!cat) { cv.remove(); return 'no-webgl'; }
    cat.step?.(0.016);
    const zone = cat.pet(150, 120); cat.step?.(0.1); cat.release(); cat.dispose(); cv.remove();
    return zone || 'miss';
  });
  assert.ok(['head', 'ear', 'chin', 'body', 'tail', 'paw', 'no-webgl'].includes(z3), '3D 리그 쓰다듬기: ' + z3);
  step(`3D 교감 리그 슬롯 (터치 부위: ${z3})`);

  // 마을 탑뷰: 길 그래프가 모든 구역을 가게 문과 잇는다 · 구역끼리 겹치지 않는다
  const net = await p.evaluate(async () => {
    const T = await import('./js/data/town.js');
    const lost = T.ZONES.filter((z) => T.route(z.gate, 'door').length < 1 || !T.NODES[z.gate]).map((z) => z.id);
    const overlap = [];
    for (const a of T.ZONES) for (const b of T.ZONES) if (a.id < b.id && a.rect[0] < b.rect[2] && b.rect[0] < a.rect[2] && a.rect[1] < b.rect[3] && b.rect[1] < a.rect[3]) overlap.push(a.id + '/' + b.id);
    const outside = Object.entries(T.NODES).filter(([, [x, z]]) => x < T.TOWN.x0 - 1 || x > T.TOWN.x1 + 1 || z < T.TOWN.z0 - 1 || z > T.TOWN.z1 + 1).map(([k]) => k);
    return { lost, overlap, outside, n: T.ZONES.length, taps: [T.isTap(4, 3, 120), T.isTap(30, 0, 120), T.isTap(2, 2, 900)] };
  });
  assert.deepEqual([net.lost, net.overlap, net.outside], [[], [], []], '구역 연결/겹침: ' + JSON.stringify(net));
  assert.deepEqual(net.taps, [true, false, false], '탭/드래그 구분 기준');
  // 가게 문 탭 → 마을 → 드래그 패닝(경계 제한) → 이름표 위 드래그는 탭이 아님 → 구역 탭 → 창 → 가게로
  await p.evaluate(() => __game.UI.closeLive());
  await p.mouse.click(1215, 380);
  await p.waitForFunction(() => __game.Town.townState()?.frames > 5, null, { timeout: 8000 });
  const town = () => p.evaluate(() => __game.Town.townState());
  let tw = await town();
  const cam0 = tw.cam;
  await p.mouse.move(800, 420); await p.mouse.down(); await p.mouse.move(560, 360, { steps: 6 }); await p.waitForTimeout(150); await p.mouse.up();
  tw = await town();
  assert.ok(tw.cam.cx > cam0.cx + 3 && tw.cam.cz > cam0.cz + 1, '왼쪽 위로 끌면 동남쪽이 보인다: ' + JSON.stringify(tw.cam));
  assert.equal(tw.drags, 1); assert.equal(tw.selected, null, '드래그는 탭이 아니다');
  await p.mouse.move(100, 650); await p.mouse.down(); await p.mouse.move(1250, 60, { steps: 8 }); await p.mouse.move(1260, 40, { steps: 2 }); await p.mouse.up(); await p.waitForTimeout(600);
  tw = await town();
  const lim = await p.evaluate(async () => { const T = await import('./js/data/town.js'); const { VIEW } = await import('./js/game/layout.js'); return T.clampPan(-1e3, 1e3, VIEW.w, VIEW.h, 1); });
  assert.ok(Math.abs(tw.cam.cx - lim.cx) < 1e-6 && Math.abs(tw.cam.cz - lim.cz) < 1e-6, `경계에서 멈춤 ${JSON.stringify(tw.cam)} = ${JSON.stringify(lim)}`);
  await p.evaluate(() => __game.Town.closeTown()); await p.waitForTimeout(400);
  await p.evaluate(() => __game.UI.closeLive()); await p.mouse.click(1215, 380);
  await p.waitForFunction(() => __game.Town.townState()?.frames > 5 && !document.querySelector('#town.out'), null, { timeout: 8000 });
  await p.waitForTimeout(900); // 문 앞으로 다가가는 카메라가 멈출 때까지
  const box = async (id) => (await p.$(`.town-tag[data-zone="${id}"]`)).boundingBox();
  let bb = await box('front');
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x - 120, bb.y + 40, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(300);
  assert.equal((await town()).selected, null, '이름표에서 시작한 드래그는 구역을 누르지 않는다');
  bb = await box('front');
  await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(300);
  tw = await town();
  assert.equal(tw.selected, 'front'); assert.ok(await p.$('#town-go'), '구역 안내 카드');
  await tap('#town-go'); await p.waitForTimeout(200);
  assert.ok(await p.$('#tab-dex.on'), '문 앞 마당 → 손님 도감 창이 마을 위에 열린다');
  await p.evaluate(() => __game.UI.closeLive());
  assert.ok(await town(), '창을 닫으면 다시 마을');
  await tap('#town-back'); await p.waitForTimeout(450);
  assert.equal(await town(), null); assert.equal(await p.$('#town'), null, '가게로 돌아오면 마을 화면과 3D 자원을 치운다');
  step(`마을 탑뷰 (${tw.mode}): 구역 ${net.n}곳 · 드래그 패닝 · 경계 제한 · 탭/드래그 구분 · 구역 → 창 · 가게로 (${tw.calls} draw calls)`);

  // 저장 → 10시간 뒤 재접속 → 오프라인 정산(8시간 상한) → 광고 2배(광고 제거 구매 상태라 바로)
  const before = await S();
  const saved = await p.evaluate(() => { const d = JSON.parse(JSON.stringify(__game.S)); d.lastSeen = Date.now() - 10 * 3600 * 1000; return JSON.stringify(d); });
  // 기대값은 실제로 저장한 세이브에서 계산한다 (저장 전후로 청결도가 조금씩 줄어든다)
  const expect = await p.evaluate((sv) => import('./js/core/idle.js').then((m) => m.offlineIncome(JSON.parse(sv), 10 * 3600).coins), saved);
  await p.goto('about:blank'); await p.goto(url);
  await p.evaluate((sv) => localStorage.setItem('cheesecat.save.v1', sv), saved);
  await p.reload(); await p.waitForSelector('#title:not([hidden])'); await p.mouse.click(900, 400);
  await p.waitForSelector('#offline-double');
  const g0 = (await S()).gold;
  await tap('#offline-double'); await p.waitForTimeout(400);
  s = await S();
  assert.ok(Math.abs((s.gold - g0) - expect * 2) <= 2, `오프라인 정산 ${s.gold - g0} = 8시간 상한 ${expect} × 2`);
  assert.equal(s.cat.name, '모찌'); assert.equal(s.photos.length, 1);
  assert.ok(s.helpers.latte && s.shopLv === 2 && s.theme === 'mintchoco'); assert.ok(s.decor.plant1);
  assert.ok(s.care.clean < before.care.clean, '자리 비운 동안 청결도도 줄어든다');
  step(`세이브 유지 + 오프라인 정산 10시간 → 8시간분 ${expect}코인 ×2`);

  assert.deepEqual(errors, [], '콘솔 오류 없음'); step('콘솔 오류 없음');
  console.log('PASS');
} catch (e) {
  await p.screenshot({ path: '/tmp/claude-0/s/964646520656/scratchpad/fail.png' }).catch(() => {});
  console.error('FAIL', e.message, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
