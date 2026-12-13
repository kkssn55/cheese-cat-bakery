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

  // 코어 루프: 재료 → 굽기 → 진열 → 계산
  await p.mouse.click(370, 420); await tap('[data-bread=cheese_bread]'); await p.waitForTimeout(200);
  assert.equal((await S()).stats.baked, 0, '재료가 모자라면 굽지 못한다');
  for (let i = 0; i < 2; i++) { await p.mouse.click(120, 315); await p.mouse.click(120, 385); } // 밀가루 · 우유 칸
  let s0 = await S(); assert.ok(s0.ing.flour >= 2 && s0.ing.milk >= 2);
  await p.mouse.click(370, 420); await tap('[data-bread=cheese_bread]');
  s0 = await S(); assert.ok(s0.ing.flour < 2, '재료가 오븐으로 들어간다'); assert.equal(s0.stats.baked, 1);
  await p.waitForFunction(() => __game.G.ovenHasDone(), null, { timeout: 15000 });
  await p.mouse.click(370, 420);
  await p.waitForFunction(() => __game.G.world.queue[0]?.ready, null, { timeout: 40000 });
  const c = await p.evaluate(() => ({ x: __game.G.world.queue[0].x, y: __game.G.world.queue[0].y }));
  await p.mouse.click(c.x, c.y - 60); await p.waitForTimeout(1200);
  s0 = await S();
  assert.ok(s0.gold > 0, '판매 후 골드 증가'); assert.equal(s0.cat.petEnergy, 1, '손님의 하트가 고양이에게 쌓인다');
  step('재료 고르기 → 굽기 → 진열 → 손님 → 판매 → 하트');
  // 목표: 완료된 목표를 톡해서 보상 받기
  const gi = s0.goal.i; while (await p.evaluate(() => __game.Meta.goalState().done)) { await tap('#goal'); await p.waitForTimeout(100); }
  assert.ok((await S()).goal.i > gi); step('목표 보상 받기');
  await dismissCards();

  // 업그레이드 / 레시피 / 직원 고용·레벨업 / 캣타워
  await p.evaluate(() => { __game.S.gold += 50000; __game.S.stats.earned += 500; });
  await p.waitForTimeout(100); await p.mouse.click(458, 302); await tap('.popover .btn'); await p.mouse.click(640, 700);
  await p.mouse.click(690, 300); await tap('.popover .btn'); await p.waitForTimeout(300);
  await p.mouse.click(262, 135);
  for (const id of ['milk', 'calico', 'choco']) await tap(`[data-hire=${id}]`);
  await p.waitForTimeout(400); await tap('[data-stafflv=milk]'); await tap('.x');
  await dismissCards();
  await p.mouse.click(1196, 620); await tap('#buy-tower');
  await dismissCards();
  let s = await S();
  assert.equal(s.stations.oven, 2); assert.ok(s.breads.croissant.unlocked);
  assert.deepEqual(s.staff, { milk: true, calico: true, choco: true }); assert.equal(s.staffLv.milk, 2); assert.ok(s.tower);
  step('업그레이드 · 레시피 · 직원 고용/레벨업 · 캣타워');

  // 내 고양이: 쓰다듬기(하트 사용) / 간식 / 꾸미기
  await p.evaluate(() => { __game.S.cat.petEnergy = 10; const c = __game.G.world.cat; c.state = 'idle'; c.sortY = null; c.gift = 0; c.t = 99; c.x = 500; c.y = 670; });
  await p.mouse.click(500, 600); await p.waitForSelector('.cat-room');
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
  await p.evaluate(() => { const S = __game.S; for (const id of ['bunny', 'bear', 'puppy', 'chick', 'pig', 'moon', 'purr', 'gourmet']) S.dex[id] ||= 1; S.gold += 40000; S.gems = 500; });
  await p.evaluate(() => __game.UI.openExpand()); await tap('#expand-go'); await p.waitForTimeout(200);
  await p.evaluate(() => __game.UI.openHire('helpers'));
  await tap('[data-helper=latte]'); await tap('[data-helper-gem=mocha]'); await p.waitForTimeout(200);
  s = await S();
  assert.equal(s.shopLv, 2); assert.ok(s.helpers.latte && s.helpers.mocha); assert.equal(s.gems, 300);
  assert.ok(!s.helpers.berry, '3단계 알바생은 아직 잠김'); step('가게 확장 + 알바생 해금(골드 · 젤리)');

  await p.evaluate(() => __game.UI.openShop('theme')); await tap('[data-theme=mintchoco]'); await p.waitForTimeout(200);
  await tap('[data-tab=pack]'); await tap('[data-buy=nyanPass]'); await tap('.modal .btn:not(.ghost)'); await p.waitForTimeout(200);
  await tap('[data-tab=free]'); await tap('[data-ad=gems]'); await p.waitForTimeout(300);
  s = await S();
  assert.equal(s.theme, 'mintchoco'); assert.ok(s.pass.premium); assert.equal(s.gems, 10); step('테마 구매 · 냥패스 · 보상형 광고(젤리)');

  await p.evaluate(() => { __game.S.pass.xp = 250; __game.S.daily.prog.sell = 30; __game.UI.openEvents(); });
  await tap('#attend-claim'); await tap('[data-mission=sell]'); await tap('[data-tab=pass]');
  await tap('[data-pass=free-0]'); await tap('[data-pass=paid-0]'); await p.waitForTimeout(200);
  s = await S();
  assert.ok(s.daily.attended && s.daily.claimed.sell && s.pass.free[0] && s.pass.paid[0]); assert.equal(s.gems, 70); step('출석 · 일일 미션 · 냥패스 보상');

  const e0 = s.energy, gold0 = s.gold;
  for (const g of ['catch', 'match', 'timing']) {
    await p.evaluate(() => __game.UI.openMini()); await tap(`[data-mini=${g}]`); await p.waitForTimeout(300);
    await p.evaluate(() => import('./js/ui/minigames.js').then((m) => m.debugFinish(0.9, 12))); await tap('#mini-done');
  }
  s = await S();
  assert.equal(s.energy, e0 - 15); assert.ok(s.gold > gold0); assert.equal(s.mini.plays, 3); step('미니게임 3종 (행동력 소모 · 보상)');
  await p.evaluate(() => __game.UI.closeLive());

  // 손님 도감 · 비밀 고양이 · 말풍선 미니게임 · 의상
  s = await S(); assert.ok(Object.keys(s.dex).length >= 1, '계산한 손님은 도감에 등록된다');
  const gems0 = s.gems;
  await p.evaluate(() => { const g = __game; g.S.breads.cheese_bread.stock = 5; g.G.world.customers.length = 0; g.G.world.queue.length = 0; delete g.S.dex.purr; delete g.S.dex.moon; g.G.spawnCustomer('purr'); });
  for (let i = 0; i < 100 && !(await S()).dex.purr; i++) { await p.evaluate(() => __game.G.checkoutFront()); await p.waitForTimeout(300); }
  s = await S(); assert.ok(s.dex.purr, '비밀 고양이 도감 등록'); assert.ok(s.gems >= gems0 + 10);
  await p.evaluate(() => __game.UI.openCards('dex')); await p.waitForSelector('[data-dex=purr]:not(.off)'); await p.waitForSelector('[data-dex=moon].off');
  await p.evaluate(() => __game.UI.closeLive());
  await p.evaluate(() => { const g = __game, c = g.G.world.cat; g.S.energy = 10; c.state = 'idle'; c.sortY = null; c.gift = 0; c.t = 99; c.x = 500; c.y = 670; c.play = 40; });
  await p.mouse.click(500, 600); await p.waitForTimeout(300);
  await p.evaluate(() => import('./js/ui/minigames.js').then((m) => m.debugFinish(0.9, 12))); await tap('#mini-done');
  s = await S(); assert.equal(s.energy, 5); assert.equal(s.mini.plays, 4);
  await p.evaluate(() => __game.UI.openShop('pack')); await tap('[data-buy=costumeBerry]'); await tap('.modal .btn:not(.ghost)'); await p.waitForTimeout(300);
  await p.evaluate(() => __game.UI.closeLive());
  assert.ok((await S()).iap.costumeBerry); assert.ok(await p.evaluate(() => __game.G.accessoryUnlocked({ iap: 'costumeBerry' })));
  step('손님 도감 · 비밀 고양이 · 말풍선 미니게임 · 의상');

  // 선택형 보상 광고: 굽는 빵 바로 완성 / 희귀 손님 초대 (광고 제거 구매 상태라 바로 지급)
  await p.evaluate(() => { const g = __game, S = g.S; S.ing.flour = S.ing.milk = S.ing.egg = 9; S.breads.cheese_bread.stock = 0; S.ovenSlots.fill(null); g.G.startBake('cheese_bread'); S.ovenSlots[0].remain = 30; });
  await p.evaluate(() => __game.UI.openBakeMenu()); await tap('#ad-skip'); await p.waitForTimeout(300);
  s = await S(); assert.equal(s.ovenSlots[0].remain, 0, '광고로 굽기 완료'); assert.equal(s.daily.ads.skip, 1);
  await p.evaluate(() => { const g = __game; g.G.world.customers.length = 0; g.G.world.queue.length = 0; g.G.world.flyer = 30; });
  await p.mouse.click(1215, 290); await tap('#ad-guest'); await p.waitForTimeout(300);
  assert.equal((await S()).daily.ads.guest, 1); assert.ok(await p.evaluate(() => __game.G.world.customers.some((c) => ['moon', 'purr', 'gourmet'].includes(c.kind)) && __game.G.world.flyer === 0));
  step('보상 광고: 굽기 시간 단축 · 희귀 손님 초대');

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

  // 저장 → 2시간 뒤 재접속 → 오프라인 보상
  const saved = await p.evaluate(() => { const d = JSON.parse(JSON.stringify(__game.S)); d.lastSeen = Date.now() - 2 * 3600 * 1000; return JSON.stringify(d); });
  await p.goto('about:blank'); await p.goto(url);
  await p.evaluate((sv) => localStorage.setItem('cheesecat.save.v1', sv), saved);
  await p.reload(); await p.waitForSelector('#title:not([hidden])'); await p.mouse.click(900, 400);
  await p.waitForSelector('#offline-double');
  const g0 = (await S()).gold;
  await tap('#offline-double'); await p.waitForTimeout(400);
  s = await S();
  assert.ok(s.gold > g0); assert.equal(s.cat.name, '모찌'); assert.equal(s.photos.length, 1);
  assert.ok(s.helpers.latte && s.shopLv === 2 && s.theme === 'mintchoco');
  step(`세이브 유지 + 오프라인 보상 (+${Math.round(s.gold - g0)}골드 / 2시간, 광고 제거로 2배)`);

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
