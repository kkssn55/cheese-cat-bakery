// 실물 글꼴의 외곽과 QR 보류 영역, 이름 공개 범위, 그림 누락을 출력 포맷마다 확인한다.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve, newGame } from './deco_harness.mjs';

const { server, url } = serve();
const browser = await chromium.launch();
const out = process.env.CARD_SHOTS;
const issues = [];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', e => issues.push(e.message));
  await newGame(p, url);
  const result = await p.evaluate(async shots => {
    const [C, M, U, A, art, { storeSpace }] = await Promise.all([
      import('./js/core/share_card.js'), import('./js/data/mycat.js'), import('./js/game/mycat_card.js'),
      import('./js/game/mycat_compose.js'), import('./js/game/art.js'), import('./js/data/card_print.js'),
    ]);
    await document.fonts.ready;
    const S = structuredClone(__game.S), problems = [], examples = {};
    const label = '노을빛크림고양이', shop = '아주아주긴가게이름이에요';
    Object.assign(S.cat, { name: label, level: 10, accessory: 'star_glasses' });
    art.composeMyCat('star_glasses', S.cat.coat);
    M.mycatState(S).bakery = shop;
    const look = M.currentLook(S), hero = A.lookImage(look, M.mode()), assets = await U.loadCardArt(M.THEMES.map(t => t.id));
    let printed = 0, labels = 0;
    const history = new WeakMap();
    const proto = CanvasRenderingContext2D.prototype, print = proto.fillText;
    proto.fillText = function (s, x, y, maxWidth) {
      const m = this.measureText(s), rows = history.get(this.canvas) || [];
      rows.push({ s, x: x - m.actualBoundingBoxLeft, y: y - m.actualBoundingBoxAscent,
        r: x + m.actualBoundingBoxRight, b: y + m.actualBoundingBoxDescent, font: parseFloat(this.font), maxWidth });
      history.set(this.canvas, rows);
      return print.apply(this, arguments);
    };
    const check = (c, tag, named, framed, sample) => {
      const { width: w, height: h } = c, blank = storeSpace(w, h, framed);
      const rows = history.get(c) || [];
      const text = rows.map(r => r.s).join('|');
      if (text.includes(label) !== named || !named && text.includes(shop)) problems.push(tag + ' 이름 동의');
      if (!framed && !text.replace(/[| ]/g, '').includes('오늘도빵굽는중')) problems.push(tag + ' 한마디 누락');
      if (!text.includes('#치즈냥베이커리') || !text.includes('#고양이게임') || /https?:|@|QR/.test(text)) problems.push(tag + ' 카드 태그');
      for (const [i, r] of rows.entries()) {
        if (r.x < 0 || r.y < 0 || r.r > w || r.b > h || r.font < 18) problems.push(tag + ' 글자 ' + JSON.stringify(r));
        if (r.r >= blank.x && r.x <= blank.x + blank.size && r.b >= blank.y && r.y <= blank.y + blank.size) problems.push(tag + ' QR ' + r.s);
        if (rows.slice(i + 1).some(t => t.y < r.b && t.b > r.y && t.r > r.x && t.x < r.r)) problems.push(tag + ' 겹침 ' + r.s);
      }
      const pixels = c.getContext('2d').getImageData(blank.x, blank.y, blank.size, blank.size).data;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 1] < 173 || pixels[i + 3] < 235) { problems.push(tag + ' QR 자리 그림'); break; }
      }
      labels += rows.length;
      printed++;
      if (shots && sample) examples[tag] = c.toDataURL('image/png').split(',')[1];
    };
    try {
      if (!assets.paper || !assets.shadow || !hero || !art.img.mycat) problems.push('고양이 또는 종이 누락');
      const probe = document.createElement('canvas').getContext('2d');
      probe.canvas.width = assets.paper.width;
      probe.canvas.height = assets.paper.height;
      probe.drawImage(assets.paper, 0, 0);
      if (probe.getImageData(0, 0, probe.canvas.width, probe.canvas.height).data.some((v, i) => i % 4 === 1 && v < 173))
        problems.push('종이 안에 장식 조각');
      for (const named of [false, true]) {
        for (const fmt of M.CARD_FORMATS) for (const theme of M.THEMES) {
          const c = U.drawCard({ S, look, catImg: hero, showName: named, theme: theme.id, fmt: fmt.id, art: assets, line: '오늘도 빵 굽는 중' });
          check(c, fmt.id + '-' + theme.id + '-' + named, named, false, !named && ['cream','bakery'].includes(theme.id));
        }
        for (const [size, [w,h]] of Object.entries(C.CARD_SIZES)) for (const kind of C.CARD_KINDS) {
          const env = C.browserEnv();
          const c = env.createCanvas(w, h);
          await C.renderCard(C.buildCardModel(S, { showName: named, kind, ending: true, record: { win: 5, draw: 1, lose: 1 } }),
            size, { ...env, hero: art.img.mycat, createCanvas: () => c });
          check(c, size + '-' + kind + '-' + named, named, true, !named);
        }
        const post = M.shareText(S, look, named);
        if (post.includes(label) !== named || post.includes(shop) !== named || M.tweetWeight(post) > 280) problems.push('공유 본문');
      }
      S.cat.name = 'bad@user';
      M.mycatState(S).bakery = '01012345678';
      if (/bad@|010123/.test(M.shareText(S, look, true))) problems.push('연락처 유출');
    } finally { proto.fillText = print; }
    return { printed, labels, problems, examples };
  }, !!out);
  if (out) {
    mkdirSync(out, { recursive: true });
    for (const [file, data] of Object.entries(result.examples)) writeFileSync(out + '/' + file + '.png', Buffer.from(data, 'base64'));
  }
  console.log(result.printed + '개 카드 · 글자 ' + result.labels + '줄 · ' + result.problems.length + '건');
  assert.deepEqual(result.problems.slice(0, 8), []);
  assert.equal(result.printed, 66);
  await p.evaluate(async () => (await import('./js/ui/mycat_ui.js')).openMyCat({card:true}));
  await p.waitForSelector('#mc-card');
  const consent = p.locator('#mc-show-name');
  for (const v of [false, true, false]) {
    assert.equal(await consent.getAttribute('aria-pressed'), String(v));
    if (!v && out) await p.screenshot({ path: out + '/consent.png' });
    await consent.dispatchEvent('pointerdown');
  }
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
  server.close();
}
