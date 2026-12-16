// 가게 배경 그림 검수 샷 · HUD 실측(세이프 에어리어 · 터치 크기 · 글자 겹침): node tools/shop_bg_shots.mjs www docs/screenshots
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const www = path.resolve(process.argv[2]); const out = path.resolve(process.argv[3]); fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary', '.avif': 'image/avif' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(www, u.replace(/\/$/, '/index.html')); if (!f.startsWith(www) || !fs.existsSync(f)) return res.writeHead(404).end(); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f)); }).listen(0);
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(); const errors = [];
const P = [
  ['pc_1280', 1280, 720, { l: 0, r: 0, t: 0, b: 0 }, 1],
  ['iphone15pro', 852, 393, { l: 59, r: 59, t: 0, b: 21 }, 2],
  ['iphone_se', 667, 375, { l: 0, r: 0, t: 0, b: 0 }, 2],
  ['ipad', 1024, 768, { l: 0, r: 0, t: 24, b: 20 }, 1],
];
const M = {};
for (const [name, w, h, ins, dsf] of P) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
  p.on('pageerror', (e) => errors.push(name + ' ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(name + ' ' + m.text()); });
  await p.addInitScript((i) => { const a = () => { const r = document.documentElement; if (!r) return; for (const [k, v] of Object.entries({ l: 'sal', r: 'sar', t: 'sat', b: 'sab' })) r.style.setProperty('--' + v, i[k] + 'px'); }; a(); document.addEventListener('DOMContentLoaded', a); }, ins);
  await p.goto(url); await p.waitForSelector('#title:not([hidden])'); await p.evaluate(() => dispatchEvent(new Event('resize')));
  await p.click('#title'); await p.fill('#name-input', '모찌'); await p.dispatchEvent('#name-ok', 'pointerdown');
  await p.waitForFunction(() => !document.querySelector('#hud').hidden); await p.waitForTimeout(1200);
  await p.evaluate(async () => { const { S, UI } = __game; S.gold = 3200; S.gems = 120; S.goal.i = 10; S.stats.visits = 60; S.dayT = 600 * 0.35; dispatchEvent(new Event('resize')); UI.updateHud();
    document.querySelectorAll('.toast').forEach((e) => e.remove());
    const W = await import('./js/game/world.js'); for (let i = 0; i < 3; i++) { await new Promise((r) => setTimeout(r, 600)); W.spawnCustomer(); } });
  await p.waitForTimeout(4500);
  await p.evaluate(() => document.querySelectorAll('.card-get, .toast').forEach((e) => e.remove()));
  await p.screenshot({ path: path.join(out, `shop_bg_${name}.png`) });
  M[name] = await p.evaluate(({ w, h, ins }) => {
    const vis = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 ? r : null; };
    const els = [...document.querySelectorAll('#hud button, #hud .hud-btn, #hud [id], #hud .goal, #hud .pill')].filter((e) => !e.closest('[hidden]')).map((e) => [e, vis(e)]).filter(([, r]) => r);
    const safe = els.filter(([, r]) => r.left < ins.l - 1 || r.right > w - ins.r + 1 || r.top < ins.t - 1 || r.bottom > h - ins.b + 1).map(([e]) => e.id || e.className);
    const taps = [...document.querySelectorAll('#hud button, #hud .hud-btn, #hud [data-tap], #hud [onclick]')].map((e) => [e, vis(e)]).filter(([, r]) => r);
    const small = taps.filter(([, r]) => Math.min(r.width, r.height) < 26).map(([e, r]) => `${e.id || e.className}:${Math.round(r.width)}x${Math.round(r.height)}`);
    const texts = els.filter(([e]) => e.children.length === 0 && e.textContent.trim()).map(([e, r]) => [e.id || e.className, r]);
    const hit = []; for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) { const a = texts[i][1], b = texts[j][1]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) hit.push(texts[i][0] + '×' + texts[j][0]); }
    const cv = document.querySelector('canvas'); const c = cv.getBoundingClientRect();
    return { sceneFull: c.left <= 0 && c.top <= 0 && c.right >= w && c.bottom >= h, notSafe: safe, smallTaps: small, textOverlap: hit, minTap: Math.round(Math.min(...taps.map(([, r]) => Math.min(r.width, r.height)))) };
  }, { w, h, ins });
  M[name].artBg = await p.evaluate(() => !!__game && !!document.querySelector('canvas'));
  if (name === 'pc_1280') { // 밤
    await p.evaluate(() => { __game.S.dayT = 600 * 0.9; }); await p.waitForTimeout(1500); await p.screenshot({ path: path.join(out, 'shop_bg_night.png') });
  }
  console.log(name, JSON.stringify(M[name]));
  await p.close();
}
console.log('errors', JSON.stringify(errors)); await browser.close(); server.close();
