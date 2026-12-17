#!/usr/bin/env node
// 가게 장면 '코드 도형' e2e(12-17 QA P0 '코드 원형'): 캔버스에 원 · 타원 · 하트 곡선을 코드로 칠하지 않는다.
//  - 반짝이(fxSparkle) · 하트(fxHearts) · 바닥 먼지 · 햇살 먼지 · 손님/고양이 바닥 그림자 · '놀자' 털실 공을 한꺼번에 띄우고
//    3초 동안 #scene 캔버스에서 arc · ellipse · bezierCurveTo 로 만든 경로가 fill · stroke 된 횟수를 센다(clip 틀은 제외).
//  - 같은 시간 동안 대신 쓰는 그림(star_plain · twin_stars · pet/heart · pose_yarn_play · pet/ground)이 실제로 그려졌는지도 본다.
//   node tools/scene_shapes_e2e.mjs        (SCENE_SHAPES_SHOTS=폴더 → 스크린샷)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, newGame } from './deco_harness.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript(() => {
  const P = CanvasRenderingContext2D.prototype;
  window.__shapes = null; window.__pics = null;
  for (const m of ['arc', 'ellipse', 'bezierCurveTo']) {
    const o = P[m];
    P[m] = function (...a) {
      if (window.__shapes && this.canvas.id === 'scene') (this.__pend ??= []).push(m + ' ' + ((new Error().stack.split('\n')[2] || '').trim()));
      return o.apply(this, a);
    };
  }
  for (const m of ['beginPath', 'clip']) { const o = P[m]; P[m] = function (...a) { this.__pend = []; return o.apply(this, a); }; }
  for (const m of ['fill', 'stroke']) {
    const o = P[m];
    P[m] = function (...a) {
      if (window.__shapes && this.__pend?.length) for (const k of new Set(this.__pend)) window.__shapes[k] = (window.__shapes[k] || 0) + 1;
      return o.apply(this, a);
    };
  }
  const di = P.drawImage;
  P.drawImage = function (im, ...a) {
    if (window.__pics && this.canvas.id === 'scene' && im?.src) { const k = im.src.replace(/^.*assets\/img\//, ''); window.__pics[k] = (window.__pics[k] || 0) + 1; }
    return di.call(this, im, ...a);
  };
});
let checks = 0;
try {
  await newGame(p, url);
  await p.evaluate(async () => { window.__W = await import('./js/game/world.js'); window.__game.S.care.clean = 20; });
  const burst = () => p.evaluate(() => { const W = window.__W; W.world.cat.play = 30; W.fxSparkle(640, 360, 8); W.fxHearts(500, 400, 4); });
  await burst(); await p.waitForTimeout(400); // 그림을 한 번 읽힌다
  await p.evaluate(() => { window.__shapes = {}; window.__pics = {}; });
  for (let i = 0; i < 6; i++) { await burst(); await p.waitForTimeout(500); }
  const { shapes, pics } = await p.evaluate(() => ({ shapes: window.__shapes, pics: window.__pics }));
  if (process.env.SCENE_SHAPES_SHOTS) { await burst(); await p.waitForTimeout(120); await p.screenshot({ path: process.env.SCENE_SHAPES_SHOTS + '/scene_shapes.png' }); }
  const total = Object.values(shapes).reduce((a, b) => a + b, 0);
  assert.equal(total, 0, `가게 장면에 코드로 칠한 원 · 타원 · 곡선 ${total}회\n` + JSON.stringify(shapes, null, 1));
  checks++;
  for (const k of ['stickers/star_plain.webp', 'stickers/twin_stars.webp', 'pet/heart.webp', 'stickers/pose_yarn_play.webp', 'pet/ground.webp']) {
    assert.ok(pics[k] > 0, `${k} 를 그림 — ${JSON.stringify(pics)}`); checks++;
  }
  assert.deepEqual(errors, [], errors.join('\n')); checks++;
  console.log(`scene_shapes_e2e: ${checks} checks OK (코드 원 · 타원 · 곡선 0, 대신 그림 5종)`);
} finally {
  await browser.close();
  server.close();
}
