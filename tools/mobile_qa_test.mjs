// 모바일 가로형 QA 자동 검증 스크립트 (Playwright)
// 대표 iOS/Android 가로 해상도 + 노치/다이나믹아일랜드/제스처바 세이프에어리어 인셋을 주입해
// 풀스크린 커버리지, 세이프에어리어 준수, HUD 최소/비겹침, 사진 모드, 패널 넘침,
// 터치 타깃 실측(CSS px), 텍스트 가독성(overflow/폰트 크기)을 검증한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve('www');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
  '.glb': 'model/gltf-binary',
};

const PROFILES = [
  { name: 'iPhone SE 3rd (16:9)',             w: 667,  h: 375, insets: { l: 0,  r: 0,  t: 0,  b: 0  } },
  { name: 'iPhone 15/16 Pro (DynamicIsland)', w: 852,  h: 393, insets: { l: 59, r: 59, t: 0,  b: 21 } },
  { name: 'iPhone 16 Pro Max (DynamicIsland)',w: 956,  h: 440, insets: { l: 62, r: 62, t: 0,  b: 21 } },
  { name: 'Galaxy S24 / Pixel 9 (Punch-hole)',w: 915,  h: 412, insets: { l: 48, r: 0,  t: 0,  b: 24 } },
  { name: '16:9 Cutout Phone (Stress)',       w: 800,  h: 450, insets: { l: 44, r: 0,  t: 0,  b: 20 } },
  { name: 'iPad Landscape (4:3)',             w: 1024, h: 768, insets: { l: 0,  r: 0,  t: 24, b: 20 } },
];

const server = http.createServer((req, res) => {
  const clean = (req.url || '/').split('?')[0];
  const file = path.join(ROOT, clean === '/' ? 'index.html' : clean);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
}).listen(0);

const browser = await chromium.launch();
const failures = [];
const report = [];

function check(profile, cond, msg) {
  if (!cond) failures.push(`[${profile}] ${msg}`);
}

try {
  const baseUrl = `http://localhost:${server.address().port}/`;
  for (const prof of PROFILES) {
    const page = await browser.newPage({ viewport: { width: prof.w, height: prof.h } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.addInitScript(({ insets }) => {
      // 시뮬레이션된 세이프 에어리어 CSS 변수 주입 (iOS/Android 노치·다이나믹아일랜드·홈바)
      const apply = () => {
        const root = document.documentElement;
        if (!root) return;
        root.style.setProperty('--sal', `${insets.l}px`);
        root.style.setProperty('--sar', `${insets.r}px`);
        root.style.setProperty('--sat', `${insets.t}px`);
        root.style.setProperty('--sab', `${insets.b}px`);
      };
      if (document.documentElement) apply();
      document.addEventListener('DOMContentLoaded', apply);
    }, { insets: prof.insets });

    await page.goto(baseUrl);
    await page.waitForSelector('#title:not([hidden])');
    // 세이프 에어리어 재계산 트리거
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.waitForTimeout(80);

    // 1) 타이틀 화면 풀스크린 및 세이프에어리어 확인
    const titleAudit = await page.evaluate(({ w, h, insets }) => {
      const box = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
      };
      const start = box('.title-start');
      const art = box('.title-logo');
      const withinSafe = (b) => b && b.l >= insets.l - 1 && b.r <= w - insets.r + 1 && b.t >= insets.t - 1 && b.b <= h - insets.b + 1;
      return { start, art, startSafe: withinSafe(start), artSafe: withinSafe(art) };
    }, prof);

    // 게임 진입
    await page.click('#title');
    await page.fill('#name-input', '모찌');
    await page.dispatchEvent('#name-ok', 'pointerdown');
    await page.waitForFunction(() => !document.querySelector('#hud').hidden);
    await page.evaluate(() => {
      const { S, UI } = window.__game;
      S.gems = 120; // 젤리 필 표시
      S.goal.i = 10; // 메뉴 항목 전체 해금 상태에서 오버플로 검증
      window.dispatchEvent(new Event('resize'));
      UI.updateHud();
    });
    await page.waitForTimeout(120);

    // 2) 풀스크린 캔버스 + 기본 HUD 세이프에어리어 · 비겹침 · HUD 최소 원칙 · 터치/텍스트 측정
    const hudAudit = await page.evaluate(({ w, h, insets }) => {
      const rect = (el) => {
        const r = el.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
      };
      const overlap = (a, b) => a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;
      const inSafe = (b) => b.l >= insets.l - 1.5 && b.r <= w - insets.r + 1.5 && b.t >= insets.t - 1.5 && b.b <= h - insets.b + 1.5;

      const scene = rect(document.querySelector('#scene'));
      const stage = document.querySelector('#stage');
      const tf = getComputedStyle(stage).transform;
      const m = tf && tf.startsWith('matrix(') ? parseFloat(tf.slice(7).split(',')[0]) : 1;

      const leftEl = document.querySelector('.hud-left');
      const rightEl = document.querySelector('.hud-right');
      const goalEl = document.querySelector('#goal');
      const left = rect(leftEl), right = rect(rightEl), goal = rect(goalEl);

      const hudAreaRatio = ((left.w * left.h) + (right.w * right.h) + (goal.w * goal.h)) / (w * h);

      // 터치 타깃(실제 CSS px) & 텍스트 가독성 측정
      const measureBtn = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = rect(el);
        const fs = parseFloat(getComputedStyle(el).fontSize) * m;
        return { sel, w: +r.w.toFixed(1), h: +r.h.toFixed(1), fontPx: +fs.toFixed(1), overflow: el.scrollWidth > el.clientWidth + 2 };
      };

      const targets = [
        measureBtn('#btn-menu'),
        measureBtn('#hud-gems-pill'),
        measureBtn('#goal'),
      ].filter(Boolean);

      // 메뉴 열었을 때 전 항목 세이프에어리어 및 잘림 여부 확인 (열림 애니메이션 scale(0.8) 완료 기준 정지 상태 측정)
      const menuEl = document.querySelector('#hud-menu');
      const prevAnim = menuEl.style.animation;
      menuEl.style.animation = 'none';
      menuEl.hidden = false;
      const menuItems = [...document.querySelectorAll('#hud-menu .hud-btn')].filter((el) => !el.hidden);
      const menuBoxes = menuItems.map((el) => ({ id: el.id, ...rect(el) }));
      const menuAllSafe = menuBoxes.every(inSafe);
      const menuOverlapGoal = menuBoxes.some((b) => overlap(b, goal));
      const minMenuBtnH = Math.min(...menuBoxes.map((b) => b.h));
      menuEl.hidden = true;
      menuEl.style.animation = prevAnim;

      return {
        scale: +m.toFixed(4),
        sceneFull: Math.abs(scene.l) <= 1 && Math.abs(scene.t) <= 1 && Math.abs(scene.w - w) <= 1.5 && Math.abs(scene.h - h) <= 1.5,
        hudSafe: inSafe(left) && inSafe(right) && inSafe(goal),
        hudDetails: { leftSafe: inSafe(left), rightSafe: inSafe(right), goalSafe: inSafe(goal) },
        hudNoOverlap: !overlap(left, right) && !overlap(left, goal) && !overlap(right, goal),
        hudAreaPct: +(hudAreaRatio * 100).toFixed(2),
        menuAllSafe,
        menuOverlapGoal,
        minMenuBtnH: +minMenuBtnH.toFixed(1),
        targets,
      };
    }, prof);

    // 3) 사진 모드 세이프에어리어 · 비겹침 확인
    await page.evaluate(() => window.__game.UI.startPhoto());
    await page.waitForTimeout(80);
    const photoAudit = await page.evaluate(({ w, h, insets }) => {
      const rect = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
      };
      const overlap = (a, b) => a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;
      const inSafe = (b) => b && b.l >= insets.l - 1.5 && b.r <= w - insets.r + 1.5 && b.t >= insets.t - 1.5 && b.b <= h - insets.b + 1.5;
      const exit = rect('.photo-exit'), tip = rect('.photo-tip'), bar = rect('.photo-bar'), shutter = rect('.shutter');
      return {
        exitSafe: inSafe(exit), tipSafe: inSafe(tip), barSafe: inSafe(bar), shutterSafe: inSafe(shutter),
        allSafe: inSafe(exit) && inSafe(tip) && inSafe(bar) && inSafe(shutter),
        noOverlap: exit && tip && bar && shutter && !overlap(exit, tip) && !overlap(bar, shutter) && !overlap(exit, bar),
        barBottomGap: bar ? +(h - insets.b - bar.b).toFixed(1) : null,
        shutterBottomGap: shutter ? +(h - insets.b - shutter.b).toFixed(1) : null,
      };
    }, prof);
    await page.click('.photo-exit');
    await page.waitForTimeout(60);

    // 4) 패널 (상점 · 내 고양이 교감 창) 세이프에어리어 넘침 확인
    const panelAudit = {};
    for (const [label, openFn] of [['shop', 'openShop'], ['catRoom', 'openCatRoom']]) {
      await page.evaluate((fn) => window.__game.UI[fn](), openFn);
      await page.waitForTimeout(80);
      panelAudit[label] = await page.evaluate(({ w, h, insets }) => {
        const el = document.querySelector('.panel');
        const closeBtn = document.querySelector('.panel .x');
        if (!el) return { found: false };
        const r = el.getBoundingClientRect();
        const cr = closeBtn ? closeBtn.getBoundingClientRect() : null;
        return {
          found: true,
          safe: r.left >= insets.l - 1.5 && r.right <= w - insets.r + 1.5 && r.top >= insets.t - 1.5 && r.bottom <= h - insets.b + 1.5,
          w: +r.width.toFixed(1), h: +r.height.toFixed(1),
          closeBtnPx: cr ? +cr.width.toFixed(1) : null,
        };
      }, prof);
      await page.evaluate(() => window.__game.UI.closeLive());
      await page.waitForTimeout(40);
    }

    // 5) 씬 말풍선/고양이 이름표 겹침 확인 (CAT_ZONE + 0-overlap; PR #16 배열 · PR #14 {l,r} 양쪽 호환)
    const sceneAudit = await page.evaluate(async () => {
      const { S, G } = window.__game;
      const { CAT_ZONE } = await import('/js/game/layout.js');
      const [minX, maxX] = Array.isArray(CAT_ZONE) ? CAT_ZONE : [CAT_ZONE.l, CAT_ZONE.r];
      for (const b of Object.values(S.breads)) b.unlocked = true;
      S.stats.shelved = 1;
      for (let i = 0; i < 6; i++) G.spawnCustomer();
      for (let f = 0; f < 180; f++) G.update(1 / 60);
      const cs = G.world.customers;
      const spots = cs.map((c) => c.spot).filter((s) => s != null);
      const dupSpot = new Set(spots).size !== spots.length;
      const cat = G.world.cat;
      return { customers: cs.length, dupSpot, catX: Math.round(cat.x), catInZone: cat.x >= minX - 1 && cat.x <= maxX + 1 };
    });

    const row = {
      profile: prof.name,
      viewport: `${prof.w}x${prof.h}`,
      scale: hudAudit.scale,
      sceneFull: hudAudit.sceneFull,
      titleSafe: titleAudit.startSafe && titleAudit.artSafe,
      hudSafe: hudAudit.hudSafe,
      hudNoOverlap: hudAudit.hudNoOverlap,
      hudAreaPct: hudAudit.hudAreaPct,
      menuAllSafe: hudAudit.menuAllSafe,
      menuOverlapGoal: hudAudit.menuOverlapGoal,
      photoSafe: photoAudit.allSafe,
      photoNoOverlap: photoAudit.noOverlap,
      shopSafe: panelAudit.shop.safe,
      catRoomSafe: panelAudit.catRoom.safe,
      catInZone: sceneAudit.catInZone && !sceneAudit.dupSpot,
      minTouchPx: Math.min(...hudAudit.targets.map((t) => Math.min(t.w, t.h)), hudAudit.minMenuBtnH),
      minFontPx: Math.min(...hudAudit.targets.map((t) => t.fontPx)),
      errors: errors.length,
    };
    report.push(row);

    check(prof.name, hudAudit.sceneFull, '풀스크린 캔버스 여백/잘림 발생');
    check(prof.name, titleAudit.startSafe && titleAudit.artSafe, `타이틀 요소 세이프에어리어 침범: ${JSON.stringify(titleAudit)}`);
    check(prof.name, hudAudit.hudSafe, `HUD 세이프에어리어 침범: ${JSON.stringify(hudAudit.hudDetails)}`);
    check(prof.name, hudAudit.hudNoOverlap, 'HUD 요소 간 겹침 발생');
    check(prof.name, hudAudit.hudAreaPct < 12, `HUD 점유율 과다 (${hudAudit.hudAreaPct}% >= 12%)`);
    check(prof.name, hudAudit.menuAllSafe, '열린 HUD 메뉴가 세이프에어리어 이탈');
    check(prof.name, !hudAudit.menuOverlapGoal, '열린 HUD 메뉴가 목표 바와 겹침');
    check(prof.name, photoAudit.allSafe, `사진 모드 UI 세이프에어리어 침범: ${JSON.stringify(photoAudit)}`);
    check(prof.name, photoAudit.noOverlap, '사진 모드 UI 요소 겹침');
    check(prof.name, panelAudit.shop.safe, `상점 패널 세이프에어리어 초과: ${JSON.stringify(panelAudit.shop)}`);
    check(prof.name, panelAudit.catRoom.safe, `교감 패널 세이프에어리어 초과: ${JSON.stringify(panelAudit.catRoom)}`);
    check(prof.name, !sceneAudit.dupSpot && sceneAudit.catInZone, `씬 겹침/존 이탈: ${JSON.stringify(sceneAudit)}`);
    check(prof.name, hudAudit.targets.every((t) => !t.overflow), `HUD 텍스트 넘침: ${JSON.stringify(hudAudit.targets)}`);
    check(prof.name, row.minTouchPx >= 26, `HUD/메뉴 터치 타깃 과소 (${row.minTouchPx}px < 26px)`);
    check(prof.name, row.minFontPx >= 10, `HUD 폰트 크기 과소 (${row.minFontPx}px < 10px)`);
    check(prof.name, errors.length === 0, `콘솔/페이지 오류: ${errors.join('; ')}`);

    await page.close();
  }

  console.table(report);
  if (failures.length) {
    console.error('\nMobile QA FAILURES:');
    failures.forEach((f) => console.error('  ✗', f));
    process.exitCode = 1;
  } else {
    console.log('\nMobile landscape QA passed across all', PROFILES.length, 'profiles');
  }
} finally {
  await browser.close();
  server.close();
}
