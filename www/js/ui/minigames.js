// 미니게임 3종. 행동력을 쓰고, 성적에 따라 골드/젤리를 준다. 모두 모달 위에서 돌아간다.
//   catch  빵 받기      : 떨어지는 빵을 고양이 바구니로 받는다 (20초)
//   match  짝 맞추기    : 빵 카드 12장의 짝을 찾는다
//   timing 타이밍 굽기  : 게이지가 노릇한 구간에 왔을 때 오븐에서 꺼낸다 (5번)
import { clientPoint } from '../platform/viewport.js';
import { BREADS } from '../data/breads.js';
import { DESSERTS, MATCH_PAIRS } from '../data/gpt_art2.js';
import { sfx } from '../core/sfx.js';
import { haptic } from '../platform/native.js';
import { img } from '../game/art.js';
import { fmt } from '../game/render.js';
import { miniReward } from '../game/meta.js';
import { h, coin } from './dom.js';
import { modal } from './ui.js';
import { cheesePose } from './art_ui.js';

export const MINIGAMES = [
  { id: 'catch',  name: '빵 받기',     desc: '떨어지는 빵을 바구니로 쏙!', icon: 'cheese_bread', unit: '개' },
  { id: 'match',  name: '짝 맞추기',   desc: '같은 빵 카드를 찾아요',      icon: 'croissant',    unit: '점' },
  { id: 'timing', name: '타이밍 굽기', desc: '노릇노릇할 때 꺼내요',       icon: 'melon_pan',    unit: '점' },
];

let current = null; // 테스트/뒤로 가기용
export const miniOpen = () => !!current;

export function playMini(id) {
  const body = h('div', { class: 'mini-body' });
  const el = modal(h('h2', {}, MINIGAMES.find((g) => g.id === id).name), body);
  el.classList.add('mini-modal');
  let ended = false;
  const finish = (score, raw) => {
    if (ended) return;
    ended = true;
    current = null;
    const r = miniReward(id, Math.max(0, Math.min(1, score)), raw);
    sfx.ding(); haptic('MEDIUM');
    body.replaceChildren(
      cheesePose('joy', img.cheese.src),
      h('p', { class: 'modal-msg' }, `${raw}${MINIGAMES.find((g) => g.id === id).unit}${r.best ? ' · 최고 기록!' : ''}`),
      h('div', { class: 'offline-gold' }, coin(fmt(r.gold)), r.gems ? h('span', { class: 'cost' }, h('i', { class: 'gem' }), r.gems) : null),
      h('button', { class: 'btn', id: 'mini-done', onTap: () => el.remove() }, '좋아요'));
  };
  current = { id, finish };
  ({ catch: catchGame, match: matchGame, timing: timingGame })[id](body, finish);
}
/** 자동 테스트용: 진행 중인 미니게임을 주어진 성적으로 끝낸다 */
export const debugFinish = (score = 1, raw = 10) => current?.finish(score, raw);

// ── 빵 받기 ──
function catchGame(body, finish) {
  const CW = 560, CH = 380, TIME = 20;
  const cv = h('canvas', { width: CW, height: CH, class: 'mini-canvas' });
  const info = h('p', { class: 'mini-info' }, '');
  body.append(info, cv);
  const x = cv.getContext('2d');
  let catX = CW / 2, t = 0, spawn = 0.4, got = 0, total = 0, last = performance.now();
  const drops = [];
  // 떨어지는 것: 우리 빵 + 디저트 손그림(12-16 GPT). 받은 개수 · 점수는 그대로
  const drop = [...BREADS.map((b) => img[b.id]), ...DESSERTS.map((d) => img['ds_' + d.id])].filter(Boolean);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const move = e => { catX = Math.max(50, Math.min(CW - 50, clientPoint(cv, e.clientX, e.clientY).x * CW)); };
  cv.addEventListener('pointerdown', move); cv.addEventListener('pointermove', move);
  const loop = (now) => {
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    if ((spawn -= dt) <= 0 && t < TIME - 1) {
      spawn = Math.max(0.32, 0.8 - t * 0.025);
      drops.push({ x: 40 + Math.random() * (CW - 80), y: -30, v: 150 + t * 7 + Math.random() * 50, im: pick(drop), r: Math.random() * 6 });
      total++;
    }
    x.clearRect(0, 0, CW, CH);
    for (const d of drops) {
      d.y += d.v * dt;
      if (!d.done && d.y > CH - 105 && d.y < CH - 40 && Math.abs(d.x - catX) < 62) { d.done = true; got++; sfx.tap(); haptic(); }
      if (!d.done) { x.save(); x.translate(d.x, d.y); x.rotate(Math.sin(t * 3 + d.r) * 0.3); x.drawImage(d.im, -27, -27 * d.im.height / d.im.width, 54, 54 * d.im.height / d.im.width); x.restore(); }
    }
    const c = img.cheese, cw = 110, ch = cw * c.height / c.width;
    x.drawImage(c, catX - cw / 2, CH - ch + 6 - Math.abs(Math.sin(t * 9)) * 4, cw, ch);
    info.textContent = `받은 빵 ${got}개 · 남은 시간 ${Math.max(0, Math.ceil(TIME - t))}초`;
    if (t >= TIME) return finish(total ? got / total : 0, got);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ── 짝 맞추기 ──
function matchGame(body, finish) {
  // 카드: 디저트 손그림(12-16 GPT) 12종 중 6종 — 못 읽었으면 우리 빵 6종. 짝 수가 같아 점수식은 그대로
  const kinds = DESSERTS.filter((d) => img['ds_' + d.id]).length >= MATCH_PAIRS
    ? DESSERTS.filter((d) => img['ds_' + d.id]).sort(() => Math.random() - 0.5).slice(0, MATCH_PAIRS).map((d) => ({ id: 'ds_' + d.id }))
    : BREADS.slice(0, MATCH_PAIRS);
  const deck = [...kinds, ...kinds].map((b, i) => ({ b, i })).sort(() => Math.random() - 0.5);
  const info = h('p', { class: 'mini-info' }, '같은 디저트를 찾아 주세요');
  const grid = h('div', { class: 'match-grid' });
  body.append(info, grid);
  let open = [], lock = false, pairs = 0, tries = 0;
  const start = performance.now();
  deck.forEach((card) => {
    const el = h('button', { class: 'match-card', onTap: () => {
      if (lock || el.classList.contains('open')) return;
      el.classList.add('open'); sfx.tap();
      open.push({ el, card });
      if (open.length < 2) return;
      tries++;
      const [a, b] = open; open = [];
      if (a.card.b === b.card.b) {
        pairs++; a.el.classList.add('ok'); b.el.classList.add('ok'); sfx.coin();
        if (pairs === kinds.length) {
          const sec = (performance.now() - start) / 1000;
          const pts = Math.max(10, Math.round(100 - (tries - kinds.length) * 5 - Math.max(0, sec - 20)));
          setTimeout(() => finish(pts / 100, pts), 500);
        }
      } else {
        lock = true;
        setTimeout(() => { a.el.classList.remove('open'); b.el.classList.remove('open'); lock = false; }, 650);
      }
      info.textContent = `시도 ${tries}번 · 찾은 짝 ${pairs}/${kinds.length}`;
    } }, h('img', { src: card.b ? img[card.b.id].src : '' }));
    grid.append(el);
  });
}

// ── 타이밍 굽기 ──
function timingGame(body, finish) {
  const ROUNDS = 5;
  const info = h('p', { class: 'mini-info' }, '노릇한 구간에서 꺼내 주세요!');
  const zone = h('i', { class: 'zone' }), mark = h('i', { class: 'mark' });
  const bar = h('div', { class: 'timing-bar' }, zone, mark);
  const bread = h('img', { class: 'timing-bread', src: img.melon_pan.src });
  const btn = h('button', { class: 'btn', id: 'timing-tap' }, '꺼내기!');
  body.append(info, bread, bar, btn);
  let round = 0, pos = 0, dir = 1, speed = 0.9, z0 = 0.55, zw = 0.22, score = 0, last = performance.now(), wait = false;
  const setZone = () => { zw = Math.max(0.1, 0.24 - round * 0.03); z0 = 0.15 + Math.random() * (0.8 - zw); zone.style.left = z0 * 100 + '%'; zone.style.width = zw * 100 + '%'; speed = 0.9 + round * 0.25; };
  setZone();
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (wait) return;
    const mid = z0 + zw / 2, off = Math.abs(pos - mid) / (zw / 2);
    const pts = off <= 0.35 ? 20 : off <= 1 ? 12 : off <= 1.6 ? 4 : 0;
    score += pts; round++;
    info.textContent = pts === 20 ? '완벽해요! +20' : pts >= 12 ? '노릇노릇! +12' : pts ? '조금 아쉬워요 +4' : pos < mid ? '덜 익었어요…' : '앗, 탔어요!';
    pts ? sfx.coin() : sfx.no();
    bread.classList.remove('bump'); void bread.offsetWidth; bread.classList.add('bump');
    if (round >= ROUNDS) { wait = true; return void setTimeout(() => finish(score / 100, score), 600); }
    wait = true;
    setTimeout(() => { wait = false; pos = 0; dir = 1; setZone(); }, 500);
  });
  const loop = (now) => {
    if (!bar.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!wait) { pos += dir * speed * dt; if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; } }
    mark.style.left = pos * 100 + '%';
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
