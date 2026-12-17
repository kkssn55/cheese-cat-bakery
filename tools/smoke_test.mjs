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
const townWarn = [];
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); else if (m.type() === 'warning' && /town|마을/i.test(m.text())) townWarn.push(m.text().slice(0, 200)); });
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

  // 반자동 수익: 8초마다 1코인 (틱을 앞당겨 확인)
  const base = await p.evaluate(() => import('./js/core/idle.js').then((m) => ({ live: m.coinsPerTick(__game.S), base: m.coinsPerTick(__game.S, { live: false, clean: 100 }) })));
  assert.equal(base.base, 1, '새 게임 기본 수익 = 8초당 1코인');
  assert.equal(await p.evaluate(() => document.querySelector('#hud-rate').textContent), `+${base.live.toFixed(1)}/8초`, 'HUD 에 지금 수익(이벤트 포함)');
  let s0 = await S();
  await p.evaluate(() => { __game.S.idle.t = 7.95; });
  await p.waitForFunction((g) => __game.S.gold >= g + 1, s0.gold, { timeout: 3000 });
  s0 = await S(); assert.equal(s0.stats.ticks, 1); assert.equal(s0.gold, 1, '첫 틱 = 1코인');
  step(`반자동 수익 틱 (기본 8초당 1코인, 지금 ${base.live.toFixed(1)} — 이벤트 포함)`);

  // 차분한 HUD: 6초 조작이 없으면 골드 · 메뉴가 흐려져 장면이 주인공 — '할 일' 바만 또렷하게 남는다.
  // (예전엔 #hud 를 통째로 흐려서 '할 일' 바도 반투명 → 밤 장면에서 글씨 뒤로 깃발 · 전등 줄이 비쳤다. 부모를 흐리면 자식 opacity 1 로 못 되돌린다)
  const fade = () => p.evaluate(() => {
    const eff = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return Math.round(o * 100) / 100; };
    return { goal: eff(document.querySelector('#goal')), gold: eff(document.querySelector('#hud-gold')), menu: eff(document.querySelector('#btn-menu')) };
  });
  await p.evaluate(() => document.querySelector('#hud').classList.add('idle')); await p.waitForTimeout(800);
  assert.deepEqual(await fade(), { goal: 1, gold: 0.5, menu: 0.5 }, "조작이 없으면 골드 · 메뉴만 흐려지고 '할 일' 바는 또렷");
  await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown'))); await p.waitForTimeout(800);
  assert.deepEqual(await fade(), { goal: 1, gold: 1, menu: 1 }, '손대면 HUD 가 다시 또렷');
  step("차분한 HUD: 조작이 없으면 골드 · 메뉴만 흐려짐(0.5) · '할 일' 바는 또렷(1) · 손대면 다시 또렷");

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
  assert.equal(await p.$$eval('.decor-card[data-slot=plant]', (e) => e.length), 0, '첫 화분을 놓으면 목록이 저절로 닫힌다(첫 3분 탭 줄이기)'); step(`꾸미기: 화분 놓기 → 목록 자동 닫힘 (틱 ${r0.toFixed(2)} → ${r1.toFixed(2)})`);

  // 오븐 러시(선택형 1분 미니게임): 행동력 5 → 오븐 칸 톡 → 점수 × 틱 수익 코인
  await p.evaluate(() => { __game.S.energy = 30; }); await p.mouse.click(370, 420);
  await p.waitForSelector('#rush-start'); await tap('#rush-start');
  await p.waitForSelector('.rush-grid');
  let live;
  for (let i = 0; i < 120; i++) { // 나타난 빵을 톡 (칸에 무엇이 뜰지는 무작위라 점수가 날 때까지, 최대 약 10초)
    const cell = await p.evaluate(() => [...document.querySelectorAll('.rush-cell.bread')].map((e) => e.dataset.cell)[0]);
    if (cell !== undefined) await tap(`[data-cell="${cell}"]`);
    live = await p.evaluate(() => import('./js/ui/ovenrush.js').then((m) => m.rushState()));
    if (live.points > 0 && i >= 5) break;
    await p.waitForTimeout(80);
  }
  assert.ok(live.points > 0 && live.t < 60 && live.t > 40, '빵을 톡하면 점수, 타이머는 1분부터: ' + JSON.stringify({ points: live.points, t: live.t }));
  const shown = await p.evaluate(() => document.querySelector('.rush-time').textContent);
  assert.match(shown, /^(1:00|0:[3-5]\d)$/, '남은 시간 표시는 1:00 에서 내려온다: ' + shown);
  const unit = await p.evaluate(() => import('./js/ui/ovenrush.js').then((m) => m.rushUnit()));
  const goldR = (await S()).gold;
  await p.evaluate(() => import('./js/ui/ovenrush.js').then((m) => m.debugRush(100)));
  await p.waitForSelector('#rush-done');
  // 결과 화면의 고양이 그림은 원본 비율 그대로 (찌그러지지 않는다)
  const ratio = await p.evaluate(() => { const im = document.querySelector('.rush-result .rush-cat'), r = im.getBoundingClientRect(); return { nat: im.naturalWidth / im.naturalHeight, shown: r.width / r.height, h: r.height }; });
  assert.ok(Math.abs(ratio.nat - ratio.shown) < 0.02 && ratio.h > 60, `결과 그림 비율 원본 ${ratio.nat.toFixed(3)} / 화면 ${ratio.shown.toFixed(3)}`);
  await tap('#rush-done');
  s0 = await S(); assert.equal(s0.energy, 25); assert.equal(s0.stats.rush, 1); assert.equal(s0.gold - goldR, Math.round(100 * unit));
  // 행동력이 모자랄 때 러시 안내 창: 막다른 창이 아니라 다음 판까지 남은 시간 + 원할 때만 보는 보상 광고(12-15)
  await p.evaluate(() => { __game.S.energy = 2; __game.S.energyAt = Date.now(); __game.UI.openOvenRush(); });
  await p.waitForSelector('#rush-wait');
  const low = await p.evaluate(() => ({ dis: document.querySelector('#rush-start').disabled, wait: document.querySelector('#rush-wait').textContent, ad: !!document.querySelector('#rush-ad') }));
  assert.ok(low.dis && /^\d+분 뒤에 한 판/.test(low.wait) && low.ad, '행동력 부족: 시작 잠김 · 남은 시간 · 선택형 광고: ' + JSON.stringify(low));
  await tap('#rush-ad');
  await p.waitForFunction(() => __game.S.energy >= 12 && document.querySelector('#rush-start') && !document.querySelector('#rush-start').disabled, null, { timeout: 5000 });
  await p.evaluate(() => { document.querySelector('.rush-intro')?.remove(); __game.S.energy = 25; __game.S.daily.ads.energy = 0; });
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
  assert.deepEqual(s.staff, { milk: true, calico: true, choco: true, cream: false }); // 크림(2000)은 이 흐름에서 고용하지 않는다 assert.equal(s.staffLv.milk, 2); assert.ok(s.tower);
  step('관리 업그레이드 · 메뉴 · 직원 고용/레벨업 · 캣타워');

  // 얼굴 방향 · 깜빡임 · 표정: 걷는 쪽을 보고, 두 눈이 함께 깜빡이고(윙크는 가끔만), 직원 모집 카드도 살아 있다
  const face = await p.evaluate(async () => {
    const { img } = await import('./js/game/art.js'), P = await import('./js/game/puppet.js'), Rd = await import('./js/game/render.js'), Wd = await import('./js/game/world.js');
    const bad = [], seen = [];
    for (const [k, im] of Object.entries(img)) {
      if (!im?.puppet) continue;
      // 그림이 실제로 바라보는 쪽 = 두 눈 가운데가 몸통(불투명 픽셀) 무게중심보다 어느 쪽에 있나 (4px 안쪽이면 앞을 보는 좌우 대칭 그림)
      const src = im.rig.src, c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
      const x = c.getContext('2d'); x.drawImage(src, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
      let sx = 0, n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) { sx += ((i - 3) / 4) % c.width; n++; }
      const ex = im.rig.shut ? im.rig.look.map(([x0, y0]) => ({ x: x0 })) : im.rig.eyeL; // 눈 감은 표정(rig.shut)은 같은 고양이의 뜬 눈 자리(look)로 방향을 잰다
      const diff = ex.reduce((a, e) => a + e.x, 0) / ex.length - sx / n, art = Math.abs(diff) < 4 ? 0 : Math.sign(diff);
      if (art && im.rig.face !== art) bad.push(`${k}: 그림은 ${art > 0 ? '오른쪽' : '왼쪽'}을 보는데 face=${im.rig.face}`);
      for (const dir of [-1, 1]) if (art && Rd.actorScaleX({ dir }, im) * art !== dir) bad.push(`${k}: ${dir > 0 ? '오른쪽' : '왼쪽'}으로 가면서 반대쪽을 봄`);
      // 두 눈이 함께 깜빡여야 한다. 눈을 감고 그린 표정(크림 ^^ · 윙크 · 졸음, rig.shut)은 깜빡이지 않아야 한다(감은 눈 위에 눈꺼풀을 또 덮지 않게)
      if (im.rig.shut ? im.rig.eyeL.length !== 0 : im.rig.eyeL.length !== 2) bad.push(`${k}: 깜빡이는 눈 ${im.rig.eyeL.length}개 (${im.rig.shut ? '감은 눈 표정은 0개' : '한쪽만 감기면 윙크처럼 보인다'})`);
      seen.push(k);
    }
    // 걷기: 왼쪽 · 오른쪽 · 대각선 네 방향 → a.dir = 가로로 가는 쪽
    const MOVES = [[-200, 0], [200, 0], [-150, -60], [150, 60], [150, -60], [-150, 60]];
    const moves = MOVES.map(([dx, dy]) => {
      const a = { x: 500, y: 500, dir: dx > 0 ? -1 : 1, walkT: 0 }; Wd.moveTo(a, 500 + dx, 500 + dy, 80, 0.1); return a.dir === Math.sign(dx);
    });
    // 거의 세로로 걷는 마지막 걸음(가로 1px 안): 보던 쪽 그대로면 가로로는 움직이지 않는다(반대쪽으로 미끄러지지 않음) — 멈출 때만 맞춘다
    for (const [ddx, dir] of [[-0.6, 1], [0.8, -1]]) {
      const a = { x: 500, y: 500, dir, walkT: 0 }; let slid = 0;
      while (!Wd.moveTo(a, 500 + ddx, 560, 80, 0.05)) if (a.x !== 500) slid++;
      moves.push(slid === 0 && a.dir === dir && a.x === 500 + ddx);
    }
    // 실제로 그려서 확인: 걷는 캐릭터 전부(손님 · 비밀 고양이 · 직원 · 알바생 · 내 고양이)를 render.js 와 같은 뒤집기(actorScaleX)로 그렸을 때
    // 두 눈(뜬 눈 − 감은 눈 픽셀 차이)의 가운데가 몸(불투명 픽셀) 무게중심보다 가는 쪽에 2px 이상 (키 150px). 앞만 보는 대칭 그림은 0 이라 걸린다
    const gazeOf = (im, dir) => {
      const H = 150, wd = (H * im.width) / im.height, cw = Math.ceil(wd) + 40, ch = H + 20;
      const draw = (closed) => {
        const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d');
        x.translate(cw / 2, H + 10); x.scale(Rd.actorScaleX({ dir }, im), 1);
        P.drawPuppet(x, im, -wd / 2, -H, wd, H, { t: 0, blink: false, idle: 0, breathe: 0, closed, smile: 0 });
        return x.getImageData(0, 0, cw, ch).data;
      };
      const o = draw(0), cl = draw(1); let bx = 0, bn = 0, ex = 0, en = 0;
      for (let i = 0; i < o.length; i += 4) {
        const px = (i / 4) % cw;
        if (o[i + 3] > 128) { bx += px; bn++; }
        if (Math.abs(o[i] - cl[i]) + Math.abs(o[i + 1] - cl[i + 1]) + Math.abs(o[i + 2] - cl[i + 2]) > 90) { ex += px; en++; }
      }
      return en > 20 ? ex / en - bx / bn : NaN;
    };
    const { CUSTOMERS } = await import('./js/data/customers.js');
    const walkers = [...CUSTOMERS.map((c) => c.id), 'milk_pup', 'calico_pup', 'choco_pup', ...Object.keys(img).filter((k) => k.startsWith('h_')), 'mycat'].filter((k) => img[k]?.puppet);
    const gaze = (window.__gaze = {}), look = [];
    for (const k of walkers) {
      for (const dir of [-1, 1]) gaze[k + (dir > 0 ? '+' : '-')] = gazeOf(img[k], dir);
      for (const [dx, dy] of MOVES) { // 반대쪽을 보던 캐릭터가 이 방향으로 한 걸음 → 그린 얼굴이 가는 쪽을 본다
        const a = { x: 500, y: 500, dir: -Math.sign(dx), walkT: 0 }; Wd.moveTo(a, 500 + dx, 500 + dy, 80, 0.1);
        const g = gaze[k + (a.dir > 0 ? '+' : '-')];
        if (a.dir !== Math.sign(dx) || !(Math.sign(g) === Math.sign(dx) && Math.abs(g) >= 2)) bad.push(`${k}: (${dx},${dy}) 로 걷는데 그린 눈이 ${Number.isNaN(g) ? '안 보임' : g.toFixed(1) + 'px'} 쪽`);
      }
      look.push(Math.min(Math.abs(gaze[k + '+']), Math.abs(gaze[k + '-'])));
    }
    // 깜빡임 10분: 두 눈이 함께 감는 게 기본, 윙크(한쪽 눈)는 드물게
    let ev = 0, wink = 0, prev = false;
    for (let t = 0; t < 600; t += 1 / 60) { const b = P.blinkAt(t, 2.2, 2), on = b.c > 0.5; if (on && !prev) { ev++; if (b.eye >= 0) wink++; } prev = on; }
    // 밀크 그림에 박힌 윙크(>) 를 고친 자리: 진한 선은 새로 그린 오른눈 동그라미 안에만 남는다
    const fx = P.RIGS.milk.bakedWink, [bx, by, bw] = fx.erase, mc = document.createElement('canvas'); mc.width = img.milk.width; mc.height = img.milk.height;
    const mx = mc.getContext('2d'); mx.drawImage(img.milk, 0, 0); const md = mx.getImageData(...fx.erase).data;
    let stray = 0, inEye = 0;
    for (let i = 0; i < md.length; i += 4) {
      if (md[i + 3] < 128 || md[i] * 0.3 + md[i + 1] * 0.59 + md[i + 2] * 0.11 >= 150) continue;
      const q = Math.hypot(bx + (i / 4) % bw - fx.to[0], by + Math.floor(i / 4 / bw) - fx.to[1]);
      if (q <= fx.r) inEye++; else stray++;
    }
    const { HELPERS } = await import('./js/data/meta.js'); // await 는 톡 앞에서(사이에 프레임이 돌면 기쁜 눈이 줄어든다)
    // 기쁜 눈: 톡 하면 잠깐 웃는 눈(⌒)
    const cat = __game.G.world.cat; Wd.tapActor(cat);
    // 파스텔 스티커 손님(12-15, 퍼펫 대신 납작한 스티커 — bunny · puppy · chick · pig + 새 손님 26): 그림이 보는 쪽(face) × 뒤집기 = 가는 쪽
    let stickers = 0;
    for (const c of CUSTOMERS) { const im = img[c.id]; if (!im?.sticker) continue; stickers++; for (const dir of [-1, 1]) if ((gaze[c.id + (dir > 0 ? '+' : '-')] = Rd.actorScaleX({ dir }, im) * (im.face || 1)) !== dir) bad.push(`${c.id}: 스티커가 ${dir > 0 ? '오른쪽' : '왼쪽'}으로 가면서 반대쪽을 봄`); }
    // 손그림 알바생(12-16 GPT 직원 시트, 퍼펫 아님): 스티커 손님과 같이 그림이 보는 쪽(face) × 뒤집기 = 가는 쪽
    let helperArt = 0;
    for (const d of HELPERS) { const k = 'h_' + d.id, im = img[k]; if (!d.art || im?.puppet) continue; helperArt++; for (const dir of [-1, 1]) if ((gaze[k + (dir > 0 ? '+' : '-')] = Rd.actorScaleX({ dir }, im) * (im.face || 1)) !== dir) bad.push(`${k}: 손그림 알바생이 ${dir > 0 ? '오른쪽' : '왼쪽'}으로 가면서 반대쪽을 봄`); }
    return { bad, seen: seen.length, stickers, helperArt, moves, walkers: walkers.length, kinds: CUSTOMERS.length, look: Math.min(...look), ev, wink, stray, inEye, joy: cat.joy, JOY: Wd.JOY };
  });
  assert.deepEqual(face.bad, [], '퍼펫 그림마다 바라보는 쪽(face) · 두 눈 · 걷는 쪽으로 그린 얼굴'); assert.ok(face.seen >= 13, `퍼펫 ${face.seen}개`); assert.equal(face.stickers, 37, '스티커 손님 37종(기존 4 교체 + 새 26 + GPT 3차 손그림 6 + 이웃 마롱)');
  assert.equal(face.helperArt, 3, '손그림 알바생 3(라떼 · 베리 · 모카)');
  assert.equal(face.walkers, face.kinds - face.stickers + 3 + (5 - face.helperArt) + 1, `걷는 퍼펫 전부를 그려 봤다: 손님 ${face.kinds}(스티커 ${face.stickers} 빼고) + 직원 3 + 알바생 ${5 - face.helperArt}(손그림 ${face.helperArt} 빼고) + 내 고양이`);
  assert.deepEqual(face.moves, Array(8).fill(true), '왼쪽 · 오른쪽 · 대각선으로 걸을 때 a.dir = 가로로 가는 쪽, 거의 세로인 마지막 걸음은 가로로 안 미끄러짐');
  assert.ok(face.ev > 150 && face.wink / face.ev >= 0.015 && face.wink / face.ev <= 0.08, `윙크는 가끔만: ${face.wink}/${face.ev}`);
  assert.ok(face.stray <= 3 && face.inEye > 60, `밀크 윙크 자국 ${face.stray}px · 새 눈 ${face.inEye}px`);
  assert.equal(face.joy, face.JOY, '톡 하면 기쁜 눈');
  await p.evaluate(() => __game.UI.openHire('staff')); await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => document.querySelectorAll('.hire-card canvas.pup').length), 4, '직원 모집 카드 = 숨 쉬고 깜빡이는 퍼펫(밀크 · 삼색이 · 초코 · 크림)');
  await p.evaluate(() => __game.UI.openHire('helpers')); await p.waitForTimeout(150);
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.shop-card canvas.pup').length, [...document.querySelectorAll('.shop-card img.helper-art')].filter((i) => /helper_(latte|mocha|berry)\.webp$/.test(i.src)).length]), [2, 3], '알바생 카드: 퍼펫 2(민트 · 별이) + 손그림 3(라떼 · 모카 · 베리)');
  await tap('.x');
  step(`얼굴 방향 · 깜빡임: 걷는 캐릭터 ${face.walkers}종 × 6방향(← → ↖ ↗ ↙ ↘) 그린 눈이 가는 쪽(최소 ${face.look.toFixed(1)}px) · 두 눈 깜빡임 ${face.ev}번 중 윙크 ${face.wink}번 · 밀크 박힌 윙크 고침 · 모집 카드 퍼펫`);

  // 겹침 0: 손님끼리 · 손님과 고양이/직원/알바생이 한 프레임도 겹치지 않는다 (2분 빨리 돌리기)
  const overlap = await p.evaluate(async () => {
    const g = __game, w = g.G.world, { img } = await import('./js/game/art.js');
    const bodyW = (k, hgt) => 0.8 * hgt * img[k].width / img[k].height; // 그림 캔버스의 투명 여백을 뺀 몸 폭
    for (const id of ['latte', 'mocha', 'berry', 'mint', 'star']) if (!g.S.helpers[id]) { g.S.helpers[id] = true; g.G.addHelperActor(id); }
    const box = (a, hgt, wd) => ({ l: a.x - wd / 2, r: a.x + wd / 2, t: a.y - hgt, b: a.y });
    const hit = (p, q) => p.l < q.r - 4 && q.l < p.r - 4 && p.t < q.b - 4 && q.t < p.b - 4;
    let worst = null, frames = 0, maxGuests = 0, maxHelpers = 0, badges = 0, talk = 0, bubbleHit = null, wideHit = 0, hidden = 0, drawn = 0, blocked = 0;
    // 걷는 방향 = 바라보는 방향: 실제로 돌아다니는 동안 프레임마다, 가로로 움직인 캐릭터의 a.dir 과 그 그림이 그 dir 로 보는 쪽(얼굴 방향 단계의 __gaze)이 움직인 쪽과 같다
    const lastX = new Map(), walk = { l: 0, r: 0, diag: 0, who: new Set() }; let badWalk = null;
    // 말풍선: 실제 그리기(render.js)에서 보인 말풍선끼리 한 프레임도 안 겹친다. 글꼴이 넓은 기기(글자마다 18px)라고 쳐도
    // world.js 가 미리 비켜 줘서 겹칠 뻔한 프레임이 드물어야 한다 (숨겨지는 말풍선이 적다)
    const B = await import('./js/game/bubbles.js'), Rd = await import('./js/game/render.js'), L = await import('./js/game/layout.js');
    const cv = document.createElement('canvas'); cv.width = L.W; cv.height = L.H; const ctx = cv.getContext('2d');
    const wide = (a, hgt) => (a?.bubble ? B.bubbleRect(a.x, a.y - hgt, B.wideWidth(a.bubble), L.W) : null);
    const seen = new Set();
    // 게임 4분(4800프레임)을 보고, 대각선 걸음 표본이 모자라면(동선이 무작위라 4분에 41 ~ 242걸음) 최대 8분까지 더 본다.
    // 기준(왼쪽 · 오른쪽 100 · 대각선 50 초과, 어긋남 0)은 그대로고, 더 본 프레임에도 겹침 · 말풍선 검사를 똑같이 한다
    for (let i = 0; i < 4800 || (i < 9600 && walk.diag <= 60); i++) {
      if (i === 1200) { w.cat.gift = 40; w.flyer = 30; } // 탭하는 말풍선(선물 · 전단지)이 떠 있는 동안에도 말 말풍선이 덮지 않는지 본다
      g.G.update(0.05); frames++;
      for (const [a, k] of [...w.customers.map((c) => [c, c.kind]), ...Object.values(w.staff).map((s) => [s, s.id + '_pup']), ...Object.values(w.helpers).map((s) => [s, 'h_' + s.id]), [w.cat, 'mycat']]) {
        const pv = lastX.get(a); lastX.set(a, [a.x, a.y]);
        if (!pv || !a.moving) continue;
        const dx = a.x - pv[0], dy = a.y - pv[1];
        if (Math.abs(dx) < 0.3) continue; // 세로로만 오르내리면 보던 쪽 그대로
        walk[dx > 0 ? 'r' : 'l']++; if (Math.abs(dy) > 0.3) walk.diag++; walk.who.add(k);
        const gz = window.__gaze[k + (a.dir > 0 ? '+' : '-')];
        if (a.dir !== Math.sign(dx) || Math.sign(gz) !== Math.sign(dx)) badWalk ||= { i, k, state: a.state, dx: +dx.toFixed(2), dy: +dy.toFixed(2), dir: a.dir, gz };
      }
      maxHelpers = Math.max(maxHelpers, Object.keys(w.helpers).length); Object.keys(w.helpers).forEach((id) => seen.add(id));
      const cs = w.customers.map((c) => box(c, 138, bodyW(c.kind, 138)));
      maxGuests = Math.max(maxGuests, w.customers.length);
      const cat = w.cat.state === 'nap' ? null : box(w.cat, 190, bodyW('mycat', 190));
      const others = [...Object.values(w.staff).map((a) => box(a, 150, bodyW(a.id + '_pup', 150))), ...Object.values(w.helpers).map((a) => box(a, 138, bodyW('h_' + a.id, 138))), ...(cat ? [cat] : [])];
      for (let a = 0; a < cs.length; a++) {
        for (let b = a + 1; b < cs.length; b++) if (hit(cs[a], cs[b])) worst ||= { i, what: 'guest-guest', c: w.customers.map((c) => [c.state, Math.round(c.x), Math.round(c.y)]) };
        for (const o of others) if (hit(cs[a], o)) worst ||= { i, what: 'guest-other', c: [w.customers[a].state, Math.round(w.customers[a].x), Math.round(w.customers[a].y)], o };
      }
      const talkers = [...w.customers, w.cat, ...Object.values(w.staff), ...Object.values(w.helpers)].filter((a) => a.bubble);
      if (!talkers.length) continue;
      talk++;
      const ws = [...w.customers.map((c) => wide(c, 138)), wide(w.cat, 170), ...Object.values(w.staff).map((a) => wide(a, 150)), ...Object.values(w.helpers).map((a) => wide(a, 138))].filter(Boolean);
      if (ws.some((p, a) => ws.some((q, b) => b > a && B.rectsHit(p, q)))) wideHit++;
      if (i % 3 && !(w.cat.gift > 0 || w.flyer > 0)) continue; // 실제 그리기는 세 프레임마다 — 선물 · 전단지 말풍선이 떠 있는 동안은 매 프레임 (말하는 손님 수가 운에 따라 적어도 50프레임 넘게 본다)
      Rd.render(ctx, 1);
      const sh = Rd.shownBubbles, fx = Rd.bubbleBlockers; drawn++;
      if (fx.length) blocked++;
      for (const s of sh) for (const q of fx) if (B.rectsHit(s.rect, q)) bubbleHit ||= { i, a: [s.a.bubble, s.rect], b: ['탭하는 말풍선', q] };
      const want = talkers.filter((a) => !(a === w.cat && (w.cat.gift > 0 || w.cat.play > 0))).length;
      if (sh.length < want) hidden++;
      for (let a = 0; a < sh.length; a++) for (let b = a + 1; b < sh.length; b++) if (B.rectsHit(sh[a].rect, sh[b].rect)) bubbleHit ||= { i, a: [sh[a].a.bubble, sh[a].rect], b: [sh[b].a.bubble, sh[b].rect] };
    }
    g.S.gold += 1e7; badges = Object.keys(g.S.stations).filter((st) => g.G.upgradeBadge() === st).length; g.S.gold -= 1e7;
    for (let i = 0; i < 6; i++) g.UI.toast('알림 ' + i);
    g.UI.toast('알림 5'); // 같은 말은 한 번만 줄 선다
    const toasts = { dom: document.querySelectorAll('#toasts .toast').length, ...g.UI.toastState() };
    return { badWalk, walk: { ...walk, who: [...walk.who] }, worst, frames, maxGuests, maxHelpers, shifts: seen.size, badges, toasts, talk, bubbleHit, wideHit, hidden, drawn, blocked, visits: g.S.stats.visits, kinds: [...new Set(w.customers.map((c) => c.kind))] };
  });
  assert.ok(overlap.maxHelpers <= 2 && overlap.shifts >= 3, '알바생은 두 자리에서 교대: ' + JSON.stringify([overlap.maxHelpers, overlap.shifts]));
  assert.equal(overlap.badges, 1, '업그레이드 배지는 하나만');
  // 차분한 화면(12-15): 알림은 한 번에 하나만 보이고, 나머지는 최근 3개까지 줄을 서서 차례로
  assert.ok(overlap.toasts.dom === 1 && overlap.toasts.shown === 1 && overlap.toasts.queued <= 3, '알림은 한 번에 하나, 줄은 최근 3개만: ' + JSON.stringify(overlap.toasts));
  assert.equal(overlap.worst, null, '겹침: ' + JSON.stringify(overlap.worst));
  assert.equal(overlap.badWalk, null, '돌아다니는 동안 걷는 쪽과 다른 쪽을 봄: ' + JSON.stringify(overlap.badWalk));
  assert.ok(overlap.walk.l > 100 && overlap.walk.r > 100 && overlap.walk.diag > 50, '왼쪽 · 오른쪽 · 대각선 걸음을 실제로 봤다: ' + JSON.stringify(overlap.walk));
  for (const k of ['mycat', 'milk_pup', 'calico_pup', 'choco_pup']) assert.ok(overlap.walk.who.includes(k), `${k} 가 걷는 모습을 봤다: ${overlap.walk.who}`);
  assert.equal(overlap.bubbleHit, null, '말풍선 겹침: ' + JSON.stringify(overlap.bubbleHit));
  assert.ok(overlap.blocked > 50, '선물 · 전단지 말풍선이 떠 있는 프레임을 실제로 그려 봤다: ' + overlap.blocked);
  assert.ok(overlap.talk > 100 && overlap.drawn > 30, '말풍선이 실제로 떴다: ' + JSON.stringify([overlap.talk, overlap.drawn]));
  // 넓은 글꼴로 쳐도 겹칠 뻔한 프레임 · 숨겨진 말풍선이 1% 이하 (중요한 말끼리 동시에 뜨는 드문 경우만 허용)
  assert.ok(overlap.wideHit <= overlap.talk * 0.01 && overlap.hidden <= overlap.drawn * 0.01, '넓은 글꼴 말풍선 비켜 주기: ' + JSON.stringify([overlap.wideHit, overlap.talk, overlap.hidden, overlap.drawn]));
  assert.ok(overlap.maxGuests >= 2, '손님이 여러 마리 와도');
  const mins = +(overlap.frames * 0.05 / 60).toFixed(1);
  step(`걷는 쪽 = 보는 쪽 (게임 ${mins}분 동안 ${overlap.walk.who.length}종 · 왼쪽 ${overlap.walk.l} · 오른쪽 ${overlap.walk.r} · 대각선 ${overlap.walk.diag}걸음, 어긋남 0)`);
  step(`손님 겹침 0 (${overlap.frames}프레임 = 게임 ${mins}분 · 최대 ${overlap.maxGuests}마리 동시 · 실제 스프라이트 폭) · 말풍선 겹침 0 (${overlap.talk}프레임 · 실제 그리기 ${overlap.drawn}번 · 넓은 글꼴 겹칠 뻔 ${overlap.wideHit} · 숨김 ${overlap.hidden} · 선물/전단지 말풍선과도 겹침 0 (${overlap.blocked}번)) · 알바생 교대 ${overlap.shifts}마리 · 배지 1개 · 토스트 ≤3`);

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
  // 12-15: 교감 화면은 늘 2D 퍼펫(Live2D 방식). 3D 고양이는 마을에서 걷는다
  await p.waitForFunction(() => document.querySelector('.cat-stage').dataset.mode, null, { timeout: 30000 });
  assert.equal(await p.evaluate(() => document.querySelector('.cat-stage').dataset.mode), '2.5d', '교감 화면 = 2D 퍼펫');
  step('쓰다듬기 · 간식 · 호감도 · 꾸미기');
  await tap('.cat-room .x'); await dismissCards();

  // 사진 모드
  await tap('#btn-photo'); await tap('[data-frame=polaroid]'); await tap('#photo-shutter');
  await p.waitForSelector('#photo-img'); await tap('#photo-close'); await tap('#photo-exit');
  assert.equal((await S()).photos.length, 1); step('사진 모드 촬영');
  await dismissCards();

  // 광고 제거 구매 전, SDK가 없는 네이티브 앱에서는 보상과 일일 횟수가 그대로여야 한다.
  const beforeAd = await S();
  await p.evaluate(() => {
    window.Capacitor = { isNativePlatform: () => true };
    __game.UI.openShop('free');
  });
  await tap('[data-ad=gems]');
  const afterAd = await S();
  assert.equal(afterAd.gems, beforeAd.gems, '미시청 시 젤리 미지급');
  assert.deepEqual(afterAd.daily.ads, beforeAd.daily.ads, '미시청 시 횟수 유지');
  // 알림은 한 번에 하나씩 줄을 서서 뜬다(ui.js toast) — 앞선 알림이 끝날 때까지 기다린다
  await p.getByText('보상형 광고는 준비 중이에요').waitFor({ state: 'visible', timeout: 12000 });
  await p.evaluate(() => { delete window.Capacitor; __game.UI.closeLive(); });
  step('네이티브 광고 미연동 안내 · 보상 미지급');

  // 상점(테스트 결제). 메뉴는 목표를 진행하면 열린다.
  assert.equal(await p.locator('#btn-shop').isHidden(), (await S()).goal.i < 5);
  await p.evaluate(() => { __game.S.goal.i = 20; }); await p.waitForTimeout(100);
  await tap('#btn-menu'); await tap('#btn-shop'); await tap('[data-buy=removeAds]'); await tap('.modal .btn:not(.ghost)');
  await p.waitForTimeout(300); await tap('.x');
  assert.ok((await S()).iap.removeAds); step('인앱결제 자리(테스트 지급)');

  // 수집/성장 · BM: 가게 확장 → 알바생(골드/젤리) → 테마 → 출석/미션/냥패스 → 미니게임
  // 젤리 수를 정확히 비교하려고 도감 첫 등록 보상이 끼어들지 않게 미리 채워 둔다
  await p.evaluate(() => { const S = __game.S; for (const id of ['bunny', 'bear', 'puppy', 'chick', 'pig', 'moon', 'purr', 'gourmet']) S.dex[id] ||= 1; for (const id of ['latte', 'mocha', 'berry', 'mint', 'star']) delete S.helpers[id]; __game.G.initWorld(); S.gold += 40000; S.gems = 700; });
  // 반자동 수입이 화면에서 읽힌다: 골드 알약 → 수입 창(가게 단계별 8초 수입 사다리) · 확장 창은 지금 → 확장 뒤 수입 · 확장하면 HUD 수입이 그만큼 오른다
  await tap('#hud-gold-pill'); await p.waitForTimeout(150);
  const lad = await p.evaluate(() => [...document.querySelectorAll('#income-ladder .rung')].map((e) => [e.dataset.lv, e.className.split(' ').slice(1).join(' '), parseFloat(e.querySelector('b').textContent)]));
  assert.deepEqual(lad.map(([lv, c]) => [lv, c]), [['1', 'cur'], ['2', 'next'], ['3', ''], ['4', ''], ['5', '']], '수입 창: 지금 1단계 · 다음 2단계');
  assert.ok(lad.every(([, , v], i) => i === 0 || v > lad[i - 1][2]), `단계마다 수입이 오른다 ${lad.map((l) => l[2]).join(' → ')}`);
  await tap('.x'); await p.waitForTimeout(100);
  await p.evaluate(() => __game.UI.openExpand());
  const pre = await p.evaluate(() => [document.querySelector('#expand-income').textContent, document.querySelector('#hud-rate').textContent]);
  assert.ok(/8초마다/.test(pre[0]) && /×1\.0 → ×1\.5/.test(pre[0]), `확장 창에 지금 → 확장 뒤 수입: ${pre[0]}`);
  await p.evaluate(() => __game.UI.openExpand()); await tap('#expand-go'); await p.waitForTimeout(200);
  const post = await p.evaluate(() => document.querySelector('#hud-rate').textContent);
  assert.ok(parseFloat(post.slice(1)) > parseFloat(pre[1].slice(1)), `확장하면 HUD 수입이 오른다 ${pre[1]} → ${post}`);
  await p.evaluate(() => __game.UI.openHire('helpers'));
  await tap('[data-helper=latte]'); await tap('[data-helper-gem=mocha]'); await p.waitForTimeout(200);
  s = await S();
  assert.equal(s.shopLv, 2); assert.ok(s.helpers.latte && s.helpers.mocha);
  assert.equal(s.gems, 300, '모카 400젤리를 지불하고 민트 초코 테마 300젤리가 남는다'); step('가게 확장(수입 창 · 확장 창에 8초 수입 → 확장 뒤 HUD 수입 증가) + 알바생 해금(골드 · 젤리)');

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

  // 털색 선택: 털색마다 3D 모델 슬롯(pet_cat_<id>). GLB 가 있으면 GLB(meshopt 압축 포함), 없거나 로드에 실패하면 폴백
  const fixture = fs.readFileSync(path.join(www, '../tools/fixtures/meshopt_test.glb'));
  const props = JSON.parse(fs.readFileSync(path.join(www, 'assets/models/props.json'), 'utf8'));
  props.props.pet_cat_milk = { file: 'pet_cat_milk.glb' }; props.props.pet_cat_choco = { file: 'pet_cat_choco.glb' }; // choco 는 깨진 파일
  await p.route('**/assets/models/props.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(props) }));
  await p.route('**/assets/models/pet_cat_milk.glb', (r) => r.fulfill({ contentType: 'model/gltf-binary', body: fixture }));
  await p.route('**/assets/models/pet_cat_choco.glb', (r) => r.fulfill({ contentType: 'model/gltf-binary', body: 'broken' })); // 깨진 파일
  const slots = await p.evaluate(async () => {
    const { createCat3D } = await import('./js/ui/cat3d.js'), out = {};
    const warn = console.warn; console.warn = () => {}; // 일부러 깨진 파일(choco)의 로드 실패 경고
    for (const coat of ['milk', 'choco', 'calico', 'grey', 'cheese']) {
      const cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;width:300px;height:380px'; document.body.append(cv);
      const c = await createCat3D(cv, { coat, glbOnly: coat === 'cheese' });
      out[coat] = c ? (c.isGLB ? 'glb' : 'basic') : '2.5d'; c?.dispose(); cv.remove();
    }
    console.warn = warn;
    return out;
  });
  await p.unroute('**/assets/models/props.json'); await p.unroute('**/assets/models/pet_cat_milk.glb'); await p.unroute('**/assets/models/pet_cat_choco.glb');
  // 치즈 · 회색 태비는 저장소의 실제 Tripo GLB, 흰색은 테스트 GLB, 검은색은 깨진 파일, 삼색은 슬롯 비어 있음
  if (z3 !== 'no-webgl') assert.deepEqual(slots, { milk: 'glb', choco: 'basic', calico: 'basic', grey: 'glb', cheese: 'glb' }, '털색 슬롯: ' + JSON.stringify(slots));
  await p.evaluate(() => __game.UI.openCatRoom());
  await p.waitForFunction(() => document.querySelector('.cat-stage')?.dataset.mode === '2.5d', null, { timeout: 30000 });
  const furOf = () => p.evaluate(() => { const c = document.querySelector('.cat-stage canvas:not([hidden])'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 37) if (d[i + 3] > 200) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return [r / n, g / n, b / n].map(Math.round); });
  await p.waitForTimeout(300); const furCheese = await furOf();
  await tap('[data-coat=choco]');
  await p.waitForFunction(() => { const s = document.querySelector('.cat-stage'); return s.dataset.coat === 'choco' && s.dataset.mode; });
  const coatMode = await p.evaluate(() => document.querySelector('.cat-stage').dataset.mode);
  await p.waitForTimeout(300); const furChoco = await furOf();
  assert.equal((await S()).cat.coat, 'choco'); assert.equal(coatMode, '2.5d');
  assert.ok(furChoco[0] + furChoco[1] + furChoco[2] < furCheese[0] + furCheese[1] + furCheese[2] - 40, `턱시도냥이 2D 그림은 치즈보다 어둡다 ${furCheese} → ${furChoco}`);
  await tap('[data-coat=cheese]'); await p.waitForFunction(() => document.querySelector('.cat-stage').dataset.coat === 'cheese' && document.querySelector('.cat-stage').dataset.mode === '2.5d', null, { timeout: 30000 });
  await p.evaluate(() => __game.UI.closeLive());
  step(`털색 선택 · 털색별 3D 슬롯 (흰색 meshopt GLB → ${slots.milk} · 검은색 깨진 파일 → ${slots.choco} · 삼색 ${slots.calico} · 회색 ${slots.grey} · 치즈 ${slots.cheese} · 화면 ${coatMode})`);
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
  // 가게 확장은 문이 아니라 오른쪽 위 '확장' 버튼으로 연다
  await tap('#btn-expand-quick'); await p.waitForTimeout(250);
  assert.ok(await p.$('.expand h3'), '확장 버튼 → 가게 확장 창');
  assert.equal(await p.$('#town'), null, '확장 버튼은 마을로 가지 않는다');
  await p.evaluate(() => __game.UI.closeLive());
  const townT0 = Date.now();
  await p.evaluate(() => { window.__sameLoad = 1; }); // 페이지가 다시 읽히면 사라진다(12-15 "마을로 나가면 매장으로 재로딩" 회귀)
  await p.mouse.click(1215, 380);
  assert.ok(await p.$('#town'), '문(OPEN) 탭 → 바로 마을 화면(불러오는 중 표시)');
  const townWait = (extra = '') => p.waitForFunction(new Function(`const t = __game.Town.townState(); return t && !t.loading && t.frames > 5 ${extra};`), null, { timeout: 240000 })
    .catch(async (e) => { throw new Error(e.message + ' 마을: ' + JSON.stringify(await p.evaluate(() => __game.Town.townState())) + ' · 경고: ' + townWarn.slice(-6).join(' | ')); });
  await townWait();
  const town = () => p.evaluate(() => __game.Town.townState());
  const townMs = Date.now() - townT0;
  let tw = await town();
  if (tw.mode === 'webgl') assert.ok(tw.glbs < 270 && tw.skipped > 0, '새 게임은 보이는 모델만 불러온다(반입 270개 중 — 12-15 3차 셋째 띠 63종 · 4차 넷째 띠 26종은 새 게임부터): ' + tw.glbs + '/' + tw.skipped);
  // 휴대폰 WebView 메모리: 마을은 색 텍스처만(노멀 · 거칠기 · 금속 뗌), 마을 밖 동네 · 지면 장식은 256² — 텍스처 GPU 어림 200 MB 이하(고치기 전 603 MB)
  if (tw.mode === 'webgl') assert.ok(tw.gpu.texMB <= 200, '마을 텍스처 메모리 ' + tw.gpu.texMB + ' MB ≤ 200');
  // 마을 산책 선물: 하루 3개(마을 안 · 동 · 서), 누르면 열리고 칩 숫자가 오른다. 첫 화면에 마을 안 상자가 보인다
  if (tw.mode === 'webgl') {
    assert.equal(tw.gifts.length, 3, '오늘 산책 선물 3개: ' + JSON.stringify(tw.gifts));
    const g0 = tw.gifts[0];
    assert.ok(g0.x > 0 && g0.x < 1280 && g0.y > 0 && g0.y < 720, '마을 안 상자는 첫 화면에 보인다: ' + JSON.stringify(g0));
    const gold0 = await p.evaluate(() => __game.S.gold);
    await p.mouse.click(g0.x, g0.y); await p.waitForTimeout(200);
    const after = await p.evaluate(() => ({ gold: __game.S.gold, walk: __game.S.walk, chip: document.querySelector('#walk-chip').textContent, t: __game.Town.townState() }));
    assert.deepEqual(after.walk.got, [g0.id], '연 상자가 저장된다');
    assert.ok(after.gold >= gold0 + 20, `코인 ${gold0} → ${after.gold}`);
    assert.equal(after.t.gifts.length, 2); assert.equal(after.t.selected, null, '선물 탭은 구역 선택이 아니다');
    assert.ok(after.chip.includes('1/3'), after.chip);
  }
  // 새 게임은 작은 땅(빵집 · 문 앞 마당)만 — 카메라는 내 땅 안에서만 움직인다. 끌기 방향은 땅을 다 넓힌 셈 치고 본다
  const land0 = await p.evaluate(() => { const l = __game.S.land ||= { owned: ['bakery', 'front'] }; const o = [...l.owned]; l.owned = ['bakery', 'front', 'farm', 'shops', 'plaza', 'lot', 'park', 'station', 'homes']; return o; });
  const cam0 = tw.cam;
  // 카메라 YAW 45°(data/town.js): +X(동) = 화면 오른쪽 아래, +Z(남) = 왼쪽 아래 → 동남(+X +Z)은 화면 바로 아래. 땅을 위로 끌면 동남쪽이 보인다
  await p.mouse.move(680, 500); await p.mouse.down(); await p.mouse.move(680, 260, { steps: 6 }); await p.waitForTimeout(150); await p.mouse.up();
  tw = await town();
  assert.ok(tw.cam.cx > cam0.cx + 2 && Math.hypot(tw.cam.cx - cam0.cx, tw.cam.cz - cam0.cz) > 2.5, '왼쪽 위로 끌면 화면 오른쪽 아래(동쪽)가 보인다(아이소 카메라): ' + JSON.stringify([cam0, tw.cam]));
  await p.evaluate((o) => { __game.S.land.owned = o; }, land0);
  assert.equal(tw.drags, 1); assert.equal(tw.selected, null, '드래그는 탭이 아니다');
  // 남서(-X +Z)는 YAW 45° 화면에서 바로 왼쪽 → 땅을 오른쪽으로 끌어 남서 끝까지(한 번에 약 50 단위, 세 번이면 어느 땅 상자든 끝)
  for (let k = 0; k < 3; k++) { await p.mouse.move(100, 360); await p.mouse.down(); await p.mouse.move(1250, 400, { steps: 8 }); await p.mouse.move(1260, 402, { steps: 2 }); await p.mouse.up(); await p.waitForTimeout(600); }
  assert.ok(await p.evaluate(() => window.__sameLoad === 1 && !!document.querySelector('#town')), '마을에서 끌어 다녀도 페이지가 다시 읽히지 않고(매장으로 안 튕김) 마을 화면 그대로');
  tw = await town();
  // 아이소 카메라라 화면 대각선 끌기는 땅의 한 축으로 거의 다 간다 → 카메라는 내 땅(+여유) 상자 안, 그 축 끝에 멈춘다
  const lim = await p.evaluate(async () => {
    const T = await import('./js/data/town.js'); const P = await import('./js/data/town_plots.js'); const L = await import('./js/data/town_land.js');
    const b = P.ownedBox(T.ZONES.map((z) => z.id).filter((id) => L.landOwned(__game.S, id))), m = T.PAN_MARGIN;
    const cam = __game.Town.townState().cam;
    const bounds = T.panLimits(1280, 720, cam.zoom, b);
    if (bounds.x0 < b.x0 - m || bounds.x1 > b.x1 + m || bounds.z0 < b.z0 - m || bounds.z1 > b.z1 + m ||
        bounds.z0 <= P.PLATEAU.z0 || bounds.z1 >= P.PLATEAU.z1) throw new Error('소유 경계 또는 실제 섬 경계 이탈');
    return bounds;
  });
  const on = (v, a, b) => Math.abs(v - a) < 1e-6 || Math.abs(v - b) < 1e-6, inside = (v, a, b) => v >= a - 1e-6 && v <= b + 1e-6;
  assert.ok(inside(tw.cam.cx, lim.x0, lim.x1) && inside(tw.cam.cz, lim.z0, lim.z1) && (on(tw.cam.cx, lim.x0, lim.x1) || on(tw.cam.cz, lim.z0, lim.z1)), `경계에서 멈춤 ${JSON.stringify(tw.cam)} ∈ ${JSON.stringify(lim)}`);
  const camEdge = tw.cam;
  await p.mouse.move(100, 650); await p.mouse.down(); await p.mouse.move(1250, 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600);
  tw = await town();
  const pinX = on(camEdge.cx, lim.x0, lim.x1), pinZ = on(camEdge.cz, lim.z0, lim.z1); // 닿은 축은 더 끌어도 그대로(다른 축은 벽을 따라 미끄러질 수 있다)
  assert.ok((!pinX || Math.abs(tw.cam.cx - camEdge.cx) < 1e-6) && (!pinZ || Math.abs(tw.cam.cz - camEdge.cz) < 1e-6) && inside(tw.cam.cx, lim.x0, lim.x1), '끝에서 더 끌어도 경계 밖으로 안 나간다: ' + JSON.stringify([camEdge, tw.cam, lim]));
  // 핀치 줌(두 손가락) · 휠 줌: 손가락 가운데 아래 땅이 그대로 남고, 줌은 ZOOM_MIN ~ ZOOM_MAX
  const ptr = (type, id, x, y) => p.evaluate(([type, id, x, y]) => { const r = document.querySelector('#town').getBoundingClientRect(); const k = r.width / 1280;
    document.querySelector('#town').dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: r.left + x * k, clientY: r.top + y * k, bubbles: true, pointerType: 'touch', isPrimary: id === 11 })); }, [type, id, x, y]);
  const zr = await p.evaluate(async () => { const T = await import('./js/data/town.js'); return [T.ZOOM_MIN, T.ZOOM_MAX]; });
  let z0 = (await town()).cam;
  await ptr('pointerdown', 11, 540, 360); await ptr('pointerdown', 12, 740, 360);
  for (let i = 1; i <= 6; i++) { await ptr('pointermove', 11, 540 - i * 20, 360); await ptr('pointermove', 12, 740 + i * 20, 360); }
  await ptr('pointerup', 11, 420, 360); await ptr('pointerup', 12, 860, 360); await p.waitForTimeout(100);
  tw = await town();
  assert.equal(tw.pinches, 1, '두 손가락 = 핀치 1번');
  assert.ok(Math.abs(tw.cam.zoom - Math.min(zr[1], z0.zoom * 440 / 200)) < 0.02, `벌리면 확대 ${z0.zoom} → ${tw.cam.zoom}`);
  assert.equal(tw.selected, null, '핀치는 탭이 아니다');
  await p.mouse.move(640, 360); for (let i = 0; i < 12; i++) await p.mouse.wheel(0, 400); await p.waitForTimeout(150);
  tw = await town();
  assert.ok(Math.abs(tw.cam.zoom - zr[0]) < 1e-6, `휠로 끝까지 축소하면 ZOOM_MIN ${zr[0]} 에서 멈춤: ${tw.cam.zoom}`);
  for (let i = 0; i < 12; i++) await p.mouse.wheel(0, -400); await p.waitForTimeout(150);
  assert.ok(Math.abs((await town()).cam.zoom - zr[1]) < 1e-6, '휠로 끝까지 확대하면 ZOOM_MAX 에서 멈춤');
  // 닫히는 중(280 ms 안)에 문을 다시 눌러도 열린다(느린 기기에서 닫기 타이머가 밀리던 경쟁)
  await p.evaluate(() => { __game.Town.closeTown(); __game.UI.closeLive(); });
  // 마을은 닫을 때 구도를 기억한다(ui/town.js lastView — tools/town_return_e2e.mjs 가 따로 본다). 아래 이름표 시험은 첫 구도 기준이라 기억을 지운다
  await p.evaluate(async () => (await import('./js/ui/town.js')).forgetTownView());
  await p.mouse.click(1215, 380);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#town')].map(el => el.classList.contains('out'))),
    [false], '퇴장 중 문(OPEN) 재탭 → 이전 마을을 정리하고 새 마을 하나만 즉시 연다');
  await townWait('&& !document.querySelector("#town.out")');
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
  await tap('#town-back'); await p.waitForFunction(() => !__game.Town.townState() && !document.querySelector('#town'), null, { timeout: 5000 }).catch(() => {});
  assert.equal(await town(), null); assert.equal(await p.$('#town'), null, '가게로 돌아오면 마을 화면과 3D 자원을 치운다');
  step(`마을 탑뷰 (${tw.mode}): 구역 ${net.n}곳 · 드래그 패닝 · 핀치 줌 · 휠 줌 · 경계 제한 · 탭/드래그 구분 · 구역 → 창 · 가게로 (${tw.calls} draw calls · 첫 열기 ${(townMs / 1000).toFixed(1)}초)`);

  // 저장 → 10시간 뒤 재접속 → 오프라인 정산(8시간 상한) → 광고 2배(광고 제거 구매 상태라 바로)
  const before = await S();
  const saved = await p.evaluate(() => { const d = JSON.parse(JSON.stringify(__game.S)); d.lastSeen = Date.now() - 10 * 3600 * 1000; return JSON.stringify(d); });
  // 기대값은 실제로 저장한 세이브에서 계산한다 (저장 전후로 청결도가 조금씩 줄어든다)
  const expect = await p.evaluate((sv) => import('./js/core/idle.js').then((m) => m.offlineIncome(JSON.parse(sv), 10 * 3600).coins), saved);
  await p.goto('about:blank'); await p.goto(url);
  await p.evaluate((sv) => localStorage.setItem('cheesecat.save.v1', sv), saved);
  await p.reload(); await p.waitForSelector('#title:not([hidden])'); await p.mouse.click(900, 400);
  await p.waitForSelector('#offline-double');
  // 누르기 전후 골드를 한 번에 잰다 — 따로 재면 그 사이 8초 틱(지금 약 5코인)이 끼어 들쭉날쭉하다 (give 는 동기, 광고 제거 상태라 마이크로태스크 안에 끝남)
  const got = await p.evaluate(async () => {
    const g0 = __game.S.gold;
    document.querySelector('#offline-double').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    // 마이크로태스크만 기다린다: setTimeout(0) 은 매크로태스크라 그 사이 화면 프레임이 돌아 8초 틱(약 4코인)이 끼어들 수 있다(CI 에서 30392 = 30388 + 4 로 실패)
    for (let i = 0; i < 8; i++) await Promise.resolve();
    return { d: __game.S.gold - g0, open: !!document.querySelector('#offline-double') };
  });
  await p.waitForTimeout(400);
  s = await S();
  assert.ok(!got.open, '2배로 받기 → 창 닫힘');
  assert.ok(Math.abs(got.d - expect * 2) <= 2, `오프라인 정산 ${got.d} = 8시간 상한 ${expect} × 2`);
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
