#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './deco_harness.mjs';
import { GREETINGS } from '../www/js/data/greeting.js';
import { greetingPose } from '../www/js/ui/greeting.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const { server, url } = serve(), browser = await chromium.launch();
const shots = process.env.GREETING_SHOTS;
const shot = (p, name) => shots && p.screenshot({ path: shots + '/' + name + '.png' });
const root = '.greeting-motion';
try {
  for (const [season, month] of Object.entries({ xmas:12, spring:4, summer:7, autumn:9, halloween:10, winter:2 })) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
    const errors = [], req = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => { if (r.url().includes('/greeting/')) req.push(r.url().split('/').pop()); });
    const at = new Date(2026, month-1, 16, 12);
    if (shots) await p.clock.install({ time: at });
    else await p.clock.setFixedTime(at);
    await p.addInitScript(() => { window.requestIdleCallback = () => 0; });
    let start;
    const hold = new Promise(r => { start = r; });
    if (season === 'xmas') await p.route('**/ui/title_xmas.webp', async r => { await hold; await r.continue(); });
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    if (season === 'xmas') {
      await p.waitForSelector('#loading .greeting-motion');
      const foot = p.locator('#loading [data-joint=foot]');
      const foot1 = await foot.evaluate(el => el.style.transform);
      await p.waitForFunction(x => document.querySelector('#loading [data-joint=foot]').style.transform !== x, foot1);
      await shot(p,'loading');
      start();
    }
    await p.waitForSelector('#title .greeting-motion[data-season='+season+']');
    assert.equal(await p.locator('#loading,#title canvas,#title .kv-sign,#title .intro-stage').count(), 0);
    assert.equal(await p.locator('#title .title-start:visible').count(), 1);
    assert.equal(await p.locator('#title .title-logo:visible').count(), 1);
    assert.equal(await p.locator(root+' [data-joint]').count(), Object.keys(GREETINGS[season].parts).length);
    for (const key of ['head','arm','ear']) {
      const selector = '#title [data-joint='+key+']';
      const initial = await p.locator(selector).evaluate(el => el.style.transform);
      await p.waitForFunction(({selector, initial}) => document.querySelector(selector).style.transform !== initial, {selector, initial});
    }
    await shot(p,season);
    if (shots) {
      const el = p.locator('#title [data-joint=iris0]');
      // 실제 표정이 표시된 프레임에서만 촬영한다. 캡처 도중 눈을 다시 뜨는 문제를 피한다.
      await p.clock.pauseAt(new Date(at.getTime() + 120000));
      for (const [tag, visible] of [['open', true], ['shut', false]]) {
        for (let i=0; i<180 && await el.isVisible() !== visible; i++) await p.clock.runFor(55);
        assert.equal(await el.isVisible(), visible);
        assert.equal(await p.locator('#title [data-joint=iris1]').isVisible(), visible);
        await shot(p, season + '-' + tag);
      }
      await p.clock.resume();
    }
    assert.ok(req.includes(season+'.webp') && req.every(f=>[season+'.webp','loading.webp'].includes(f)));
    for (const hz of [20, 30, 60, 120]) {
      const trace = Array.from({length: hz * 9},(_,i)=>greetingPose(i/hz, GREETINGS[season].open));
      assert.equal(new Set(trace.map(r=>r.iris)).size, 2);
      assert.ok(trace.every(r=>Math.abs(r.head[2])<3 && Math.abs(r.arm[1])<6.1));
    }
    if (season === 'xmas') {
      await p.tap('.title-start');
      await p.waitForSelector('#name-input');
    } else await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.waitForSelector(root,{state:'detached'});
    assert.deepEqual(errors, []);
    console.log(season, 'PASS', req.join(' '));
    await p.close();
  }
  for (const mode of ['reduce','offline']) {
    const p = await browser.newPage({ viewport:{ width:852, height:393 }, reducedMotion:mode === 'reduce' ? 'reduce' : 'no-preference' });
    let loads=0;
    await p.route('**/greeting/*', r=>{ loads++; return r.abort(); });
    await p.goto(url);
    await p.waitForSelector('.title-start:visible');
    if (mode === 'reduce') assert.equal(loads,0);
    await p.click('.title-start');
    await p.waitForSelector('#name-input');
    assert.equal(await p.locator(root).count(),0);
    await p.close();
    console.log(mode, 'PASS');
  }
} finally { await browser.close(); server.close(); }
