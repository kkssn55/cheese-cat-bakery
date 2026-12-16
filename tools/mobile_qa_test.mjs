// 모바일 가로형 QA 및 데스크톱 회귀 검사 (Playwright)
// 대표 iOS/Android 가로 해상도 + 노치/다이나믹아일랜드/제스처바 세이프에어리어 인셋을 주입해
// 풀스크린 커버리지, 세이프에어리어 준수, HUD 최소/비겹침, 사진 모드, 패널 넘침,
// 터치 타깃 실측(CSS px), 텍스트 가독성(overflow/폰트 크기)을 검증한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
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
  { name: '16:9 Cutout Phone (Stress)',       w: 800,  h: 450, insets: { l: 44, r: 0,  t: 0,  b: 20 }, flip: true },
  { name: 'iPad Landscape (4:3)',             w: 1024, h: 768, insets: { l: 0,  r: 0,  t: 24, b: 20 } },
  { name: 'Desktop (mouse)',                 w: 1280, h: 720, insets: { l: 0,  r: 0,  t: 0,  b: 0  }, desktop: true },
];

const MENU_IDS = ['town', 'decor', 'recipes', 'mycat', 'photo', 'cards', 'shop', 'deco-shop',
  'events', 'mini', 'social', 'expand', 'helpers', 'settings'].map((id) => 'btn-' + id);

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

// 버튼을 숨기거나, 글자만 보이고 실제로 탭할 수 없는 배치도 실패로 잡는다.
// 표시용 반올림 전에 양 축을 검사한다. 앨범과 자랑 카드도 각각 한 개의 타깃이다.
async function checkButtons(page, prof, selector, required = []) {
  const boxes = await page.locator(selector).evaluateAll((els) => els.map((el) => {
    const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
    const center = document.elementFromPoint(left + width / 2, top + height / 2);
    return { id: el.id || el.textContent, left, right, top, bottom, width, height, hit: el.contains(center) };
  }));
  const { name, w, h, insets: s } = prof;
  for (const id of required) check(name, boxes.some((b) => b.id === id), `${selector} #${id} 누락`);
  for (const [i, b] of boxes.entries()) {
    const label = `${selector} ${b.id} ${b.width.toFixed(2)}×${b.height.toFixed(2)}px`;
    check(name, b.width >= 26 && b.height >= 26, `${label} 터치 영역 과소`);
    check(name, b.hit, `${label} 중앙 탭 불가`);
    check(name, b.left >= s.l - 1.5 && b.right <= w - s.r + 1.5 && b.top >= s.t - 1.5 && b.bottom <= h - s.b + 1.5,
      `${label} 안전 영역 이탈 ${JSON.stringify(b)}`);
    const collision = boxes.slice(0, i).find((a) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
    check(name, !collision, `${label} ↔ ${collision?.id} 겹침`);
  }
}

// 가로 180° 전환 중에는 뷰포트 크기가 그대로여도 노치 방향이 바뀐다.
async function rotate(page, { l, r }) {
  await page.evaluate(({ l, r }) => {
    document.documentElement.style.setProperty('--sal', l + 'px');
    document.documentElement.style.setProperty('--sar', r + 'px');
    window.dispatchEvent(new Event('orientationchange'));
  }, { l, r });
  await page.waitForFunction((r) => {
    const stage = document.querySelector('#stage');
    const scale = stage.getBoundingClientRect().width / stage.clientWidth;
    return Math.abs(parseFloat(stage.style.getPropertyValue('--sr')) * scale - r) < 0.1;
  }, r);
}

try {
  const baseUrl = `http://localhost:${server.address().port}/`;
  for (const prof of PROFILES) {
    const page = await browser.newPage({ viewport: { width: prof.w, height: prof.h }, hasTouch: !prof.desktop });
    const press = (sel) => prof.desktop ? page.click(sel) : page.tap(sel);
    const settle = (sel) => page.locator(sel).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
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
      const extras = document.querySelectorAll('#title .title-art, #title .kv-sign, #title canvas, #title .intro-stage, #title .title-icon').length;
      const withinSafe = (b) => b && b.l >= insets.l - 1 && b.r <= w - insets.r + 1 && b.t >= insets.t - 1 && b.b <= h - insets.b + 1;
      const logo = box('.title-logo');
      return { start, extras, logo, startSafe: withinSafe(start), logoSafe: withinSafe(logo) && logo.w > 0 &&
        logo.h > 0 && logo.b < start.t && (document.querySelector('#title .kv-fit h1')
          ? Math.abs((logo.l + logo.r) / 2 - (w / 2 + .032 * Math.max(w, h * 1672 / 941))) < 2
          : logo.t <= insets.t + h * .05 && logo.l <= insets.l + w * .05) };
    }, prof);

    // 게임 진입
    await page.click('#title');
    await page.fill('#name-input', '모찌');
    // 카드 코드 입력이 있는 온보딩(#119)에서는 앨범 옆 자랑 카드까지 필수다.
    const menuIds = [...MENU_IDS];
    if (await page.isVisible('#card-code')) menuIds.push('btn-share-profile');
    await page.dispatchEvent('#name-ok', 'pointerdown');
    await page.waitForFunction(() => !document.querySelector('#hud').hidden);
    await press('#btn-menu');
    await settle('#hud-menu');
    check(prof.name, await page.isVisible('#btn-settings') && !await page.isVisible('#btn-shop'), '신규 메뉴 해금 상태 오류');
    await press('#btn-menu');
    await page.evaluate(() => {
      const { S, UI } = window.__game;
      S.gems = 120; // 젤리 필 표시
      S.goal.i = 10; // 메뉴 항목 전체 해금 상태에서 오버플로 검증
      window.dispatchEvent(new Event('resize'));
      UI.updateHud();
    });
    await page.waitForTimeout(120);
    await press('#btn-menu');
    await settle('#hud-menu');
    await checkButtons(page, prof, '#hud button:not([hidden])', [...menuIds, 'btn-menu', 'btn-expand-quick', 'hud-gems-pill', 'hud-gold-pill', 'goal']);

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

      // 실제로 연 메뉴에서 모든 해금 항목의 경계를 검사한다.
      const menuItems = [...document.querySelectorAll('#hud-menu .hud-btn')].filter((el) => !el.hidden);
      const menuBoxes = menuItems.map((el) => ({ id: el.id, ...rect(el) }));
      const menuAllSafe = menuBoxes.every(inSafe);
      const menuOverlapGoal = menuBoxes.some((b) => overlap(b, goal));
      const minMenuBtnH = Math.min(...menuBoxes.map((b) => b.h));

      return {
        scale: +m.toFixed(4),
        sceneFull: Math.abs(scene.l) <= 1 && Math.abs(scene.t) <= 1 && Math.abs(scene.w - w) <= 1.5 && Math.abs(scene.h - h) <= 1.5,
        hudSafe: inSafe(left) && inSafe(right) && inSafe(goal),
        hudDetails: { leftSafe: inSafe(left), rightSafe: inSafe(right), goalSafe: inSafe(goal) },
        hudNoOverlap: !overlap(left, right) && !overlap(left, goal) && !overlap(right, goal),
        hudAreaPct: +(hudAreaRatio * 100).toFixed(2),
        menuAllSafe,
        menuBottom: +Math.max(...menuBoxes.map((b) => b.b)).toFixed(1),
        menuOverlapGoal,
        minMenuBtnH: +minMenuBtnH.toFixed(1),
        targets,
      };
    }, prof);

    // 3) 메뉴에서 사진 모드 진입 → 조작 → 촬영 → 앨범 및 웹 파일 저장 → HUD 복귀
    await press('#btn-photo');
    check(prof.name, await page.isHidden('#hud') && await page.isHidden('#hud-menu'), '사진 모드 진입 시 HUD가 남음');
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
    const cameraIds = ['photo-exit', 'photo-pause', 'photo-zoom-in', 'photo-shutter'];
    await checkButtons(page, prof, '.photo-ui button', cameraIds);
    const active = prof.flip
      ? { ...prof, name: prof.name + ' 회전', insets: { ...prof.insets, l: prof.insets.r, r: prof.insets.l } }
      : prof;
    if (prof.flip) await rotate(page, active.insets);
    await press('[data-filter=warm]');
    await press('[data-frame=polaroid]');
    await press('#photo-pause');
    await checkButtons(page, active, '.photo-ui button', cameraIds);
    await press('#photo-shutter');
    await settle('.photo-result');
    await checkButtons(page, active, '.photo-result button', ['photo-close', '저장 · 공유']);
    const captured = await page.locator('#photo-img').evaluate(async (img) => {
      await img.decode();
      const scene = document.querySelector('#scene');
      const { photo, paused } = window.__game.G.world;
      return photo.filter === 'warm' && photo.frame === 'polaroid' && paused &&
        img.naturalWidth === scene.width && img.naturalHeight === scene.height;
    });
    check(prof.name, captured, '촬영 옵션 또는 원본 캔버스 해상도 불일치');
    const [download] = await Promise.all([page.waitForEvent('download'), press('.photo-result .btn:not(.ghost)')]);
    const jpeg = await fs.promises.readFile(await download.path());
    check(prof.name, /^cheesecat-\d+\.jpg$/.test(download.suggestedFilename()) && jpeg.length >= 4 &&
      jpeg.readUInt16BE(0) === 0xffd8 && jpeg.readUInt16BE(jpeg.length - 2) === 0xffd9, 'JPEG 파일 저장 실패');
    await press('#photo-close');
    check(prof.name, await page.isVisible('#photo-shutter') && await page.isHidden('.photo-result'), '계속 찍기 복귀 실패');
    await press('.photo-exit');
    await page.waitForTimeout(60);
    const photoSaved = await page.evaluate(() => {
      const { S, G } = window.__game;
      const saved = JSON.parse(localStorage.getItem('cheesecat.save.v1')).photos;
      return !G.world.photo && !G.world.paused && !document.querySelector('.photo-ui') && !document.querySelector('#hud').hidden &&
        saved.length === 1 && S.photos.length === 1 && saved[0].d.startsWith('data:image/jpeg;base64,') && saved[0].d === S.photos[0].d;
    });
    check(prof.name, photoSaved, '사진 모드 종료 또는 앨범 1장 저장 실패');
    if (prof.flip) {
      await press('#btn-menu');
      await settle('#hud-menu');
      await checkButtons(page, active, '#hud button:not([hidden])', menuIds);
      await rotate(page, prof.insets);
      await checkButtons(page, prof, '#hud button:not([hidden])', menuIds);
      await press('#btn-menu');
    }
    if (prof.desktop) {
      // 같은 16:9에서 배율만 바뀌어도 열린 메뉴와 터치 영역을 다시 맞춰야 한다.
      await press('#btn-menu');
      await settle('#hud-menu');
      for (const [w, h] of [[640, 360], [prof.w, prof.h]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForFunction((w) => Math.abs(document.querySelector('#stage').getBoundingClientRect().width - w) < 1, w);
        await checkButtons(page, { ...prof, w, h, name: `창 크기 변경 ${w}×${h}` }, '#hud button:not([hidden])', menuIds);
      }
      await press('#btn-menu');
    }

    // 4) 패널 (상점 · 내 고양이 교감 창) 세이프에어리어 넘침 확인
    const panelAudit = {};
    // 첫 방문과 호감도 Lv.5를 모두 검사한다. 간식·방 목록이 길어질 때도 무대와 털색 줄이 보인다.
    const keepLv = await page.evaluate(() => {
      const { level, room } = window.__game.S.cat;
      return { level, room };
    });
    const keepDecor = await page.evaluate(() => window.__game.S.decor);
    for (const [label, openFn, level] of [['shop', 'openShop'], ['decor', 'openDecor'], ['decorOwned', 'openDecor'], ['catRoomFirst', 'openCatRoom', 1], ['catRoom', 'openCatRoom', 5]]) {
      if (level) await page.evaluate(lv => {
        const c = window.__game.S.cat;
        c.level = lv;
        if (lv === 5) c.room = 'cafe';
        else delete c.room;
      }, level);
      if (label === 'decorOwned') await page.evaluate(() => {
        window.__game.S.decor = { plant1: true, plant2: true, rug1: true, menu1: true, cushion1: true };
      });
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
          ...(() => { // 교감 창: '쓰다듬어 주세요'는 바탕이 있는 이름표 · 무대 안, 털색 줄은 넘치지 않음
            const tip = document.querySelector('.cat-tip'), st = document.querySelector('.cat-stage'), row = document.querySelector('.coat-row');
            if (!tip || !st) return {};
            const t = tip.getBoundingClientRect(), s = st.getBoundingClientRect(), bg = getComputedStyle(tip).backgroundColor.match(/[\d.]+/g).map(Number);
            const last = row?.lastElementChild?.getBoundingClientRect(), rr = row?.getBoundingClientRect();
            return { tipOk: (bg[3] ?? 1) >= 0.85 && t.left >= s.left && t.right <= s.right && t.bottom <= s.bottom && tip.scrollWidth <= tip.clientWidth + 1,
              coatOk: !row || last.right <= rr.right + 0.5 };
          })(),
          ...(() => { // 가게 꾸미기(12-17 QA '카드 잘림'): 첫 줄 카드가 목록 창 안에 통째로, 카드 안 글자·버튼은 카드 틀 안에
            const body = document.querySelector('.panel-body'), cards = [...document.querySelectorAll('.decor-card')];
            if (!body || !cards.length) return {};
            const b = body.getBoundingClientRect(), top = cards[0].getBoundingClientRect().top;
            const row = cards.filter((c) => Math.abs(c.getBoundingClientRect().top - top) < 2).map((c) => c.getBoundingClientRect());
            const spill = cards.filter((c) => { const r = c.getBoundingClientRect(); return [...c.children].some((k) => { const q = k.getBoundingClientRect(); return q.left < r.left - 1 || q.right > r.right + 1 || q.bottom > r.bottom - 1; }); }).length;
            const prices = [...body.querySelectorAll('button[data-decor]')];
            const tap = Math.min(...prices.map(el => {
              const q = el.getBoundingClientRect();
              return Math.min(q.width, q.height);
            }));
            // 실제 이미지 영역을 잰다. 상단 발바닥·리본과 하단 바느질은 비워 둔다.
            const print = cards.every(c => {
              const r = c.getBoundingClientRect(), head = c.querySelector('img').getBoundingClientRect();
              const label = c.querySelector('b').getBoundingClientRect();
              const target = c.querySelector('button, .tag').getBoundingClientRect();
              return parseFloat(getComputedStyle(c.querySelector('b')).fontSize) >= 23 &&
                label.top >= r.top + r.height * .27 && label.bottom <= head.top + .5 &&
                head.top >= r.top + r.height * .27 && label.bottom <= target.top + 1 &&
                target.bottom <= r.bottom - r.height * .075 && target.right <= r.right - r.width * .09;
            });
            return { decorRowOk: row.length === 5 && row.every(r => r.top >= b.top - 1 && r.bottom <= b.bottom + 1),
              decorSpill: spill, prices: prices.length, decorTap: +tap.toFixed(2), print,
              change: !!body.querySelector('[data-decor="rug2"]') && !!body.querySelector('.decor-card.owned') };
          })(),
        };
      }, prof);
      await page.evaluate(() => window.__game.UI.closeLive());
      if (label === 'decorOwned') await page.evaluate(keep => { window.__game.S.decor = keep; }, keepDecor);
      await page.waitForTimeout(40);
    }
    await page.evaluate(({ level, room }) => {
      const c = window.__game.S.cat;
      c.level = level;
      if (room === undefined) delete c.room;
      else c.room = room;
    }, keepLv);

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
      titleSafe: titleAudit.startSafe && titleAudit.extras === 0 && titleAudit.logoSafe,
      hudSafe: hudAudit.hudSafe,
      hudNoOverlap: hudAudit.hudNoOverlap,
      hudAreaPct: hudAudit.hudAreaPct,
      menuAllSafe: hudAudit.menuAllSafe,
      menuBottom: hudAudit.menuBottom,
      safeBottom: prof.h - prof.insets.b,
      menuOverlapGoal: hudAudit.menuOverlapGoal,
      photoSafe: photoAudit.allSafe,
      photoNoOverlap: photoAudit.noOverlap,
      barGap: photoAudit.barBottomGap,
      shutterGap: photoAudit.shutterBottomGap,
      photoSaved,
      shopSafe: panelAudit.shop.safe,
      catRoomSafe: panelAudit.catRoom.safe,
      catInZone: sceneAudit.catInZone && !sceneAudit.dupSpot,
      minTouchPx: Math.min(...hudAudit.targets.map((t) => Math.min(t.w, t.h)), hudAudit.minMenuBtnH),
      minFontPx: Math.min(...hudAudit.targets.map((t) => t.fontPx)),
      errors: errors.length,
    };
    report.push(row);

    check(prof.name, hudAudit.sceneFull, '풀스크린 캔버스 여백/잘림 발생');
    check(prof.name, titleAudit.startSafe && titleAudit.extras === 0, `타이틀 시작 영역 또는 추가 그림 오류: ${JSON.stringify(titleAudit)}`);
    check(prof.name, titleAudit.logoSafe, `타이틀 로고 세이프에어리어 침범: ${JSON.stringify(titleAudit.logo)}`);
    check(prof.name, hudAudit.hudSafe, `HUD 세이프에어리어 침범: ${JSON.stringify(hudAudit.hudDetails)}`);
    check(prof.name, hudAudit.hudNoOverlap, 'HUD 요소 간 겹침 발생');
    check(prof.name, hudAudit.hudAreaPct < 12, `HUD 점유율 과다 (${hudAudit.hudAreaPct}% >= 12%)`);
    check(prof.name, hudAudit.menuAllSafe, '열린 HUD 메뉴가 세이프에어리어 이탈');
    check(prof.name, !hudAudit.menuOverlapGoal, '열린 HUD 메뉴가 목표 바와 겹침');
    check(prof.name, photoAudit.allSafe, `사진 모드 UI 세이프에어리어 침범: ${JSON.stringify(photoAudit)}`);
    check(prof.name, photoAudit.noOverlap, '사진 모드 UI 요소 겹침');
    check(prof.name, panelAudit.shop.safe, `상점 패널 세이프에어리어 초과: ${JSON.stringify(panelAudit.shop)}`);
    const first = panelAudit.catRoomFirst;
    check(prof.name, first.safe && first.tipOk && first.coatOk, `첫 방문 교감 창 영역 · 이름표 · 털색 줄: ${JSON.stringify(first)}`);
    check(prof.name, panelAudit.catRoom.safe, `교감 패널 세이프에어리어 초과: ${JSON.stringify(panelAudit.catRoom)}`);
    for (const [kind, d] of Object.entries({ decor: panelAudit.decor, decorOwned: panelAudit.decorOwned })) {
      check(prof.name, d.safe && d.decorRowOk && d.decorSpill === 0 && d.print,
        `가게 꾸미기 ${kind} 첫 줄 다섯 장 · 인쇄 여백 · 카드 잘림: ${JSON.stringify(d)}`);
      check(prof.name, d.prices > 0 && d.decorTap >= 44 && d.closeBtnPx >= 44 && (kind !== 'decorOwned' || d.change),
        `가게 꾸미기 ${kind} 놓기 · 바꾸기 실제 터치 44px: ${JSON.stringify(d)}`);
    }
    check(prof.name, panelAudit.catRoom.tipOk && panelAudit.catRoom.coatOk, `교감 창 '쓰다듬어 주세요' 이름표 · 털색 줄: ${JSON.stringify(panelAudit.catRoom)}`);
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
