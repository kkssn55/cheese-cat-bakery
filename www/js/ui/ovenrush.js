// 오븐 러시: 오븐을 톡하면 여는 선택형 3분 미니게임. 메인 화면에는 주문 압박이 없고, 주문 처리는 여기서만 한다.
//   오븐 창 6칸에 빵 · 재료 · 탄 빵이 잠깐씩 나타난다. 빵을 톡하면 점수, 재료 3종을 모으면 한 판 더 구워진다(보너스 빵).
//   위의 주문 카드(손님 한 마리)가 원하는 빵을 모으면 주문 완료 보너스. 주문 3개마다 스테이지가 오르고 빨라진다.
//   끝나면 점수 × 지금 틱 수익만큼 코인을 받는다 (행동력 5 사용). 중간에 그만둬도 그때까지 점수로 받는다.
import { S, saveState } from '../core/state.js';
import { emit } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import * as I from '../core/idle.js';
import { activeEvents, MINI_COST } from '../data/meta.js';
import { BREAD_BY_ID } from '../data/breads.js';
import { CUSTOMERS } from '../data/customers.js';
import { haptic } from '../platform/native.js';
import { img } from '../game/art.js';
import { fmt } from '../game/render.js';
import { grant, addPassXp, useEnergy } from '../game/meta.js';
import * as R from '../core/rules.js';
import { h, coin } from './dom.js';
import { modal, toast } from './ui.js';

export const RUSH_SEC = 180;
export const RUSH_STAGE_ORDERS = 3;   // 주문 몇 개마다 스테이지 UP
const CELLS = 6;
const ING = ['flour', 'milk', 'egg'];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** 스테이지별 난이도: 등장 간격 · 머무는 시간 · 탄 빵 확률 */
export const stageDef = (n) => ({ every: Math.max(0.32, 0.85 - 0.09 * (n - 1)), life: Math.max(0.9, 2.1 - 0.18 * (n - 1)), burnt: Math.min(0.22, 0.06 + 0.03 * (n - 1)) });
/** 점수 1점당 코인: 지금 틱 수익(이벤트·부스트 제외). 브런치 이벤트면 +30% */
export const rushUnit = (st = S) => Math.max(1, I.coinsPerTick(st, { live: false })) * activeEvents().reduce((a, e) => a * (e.rush || 1), 1);
export const rushCoins = (points, st = S) => Math.round(points * rushUnit(st));

let current = null;
export const rushOpen = () => !!current;
/** 자동 테스트용: 진행 중인 판을 그 점수로 끝낸다 */
export const debugRush = (points) => current?.end(points);
export const rushState = () => current?.st;

/** 시작 안내 (행동력 확인) → 게임 */
export function openOvenRush() {
  const can = S.energy >= MINI_COST;
  const el = modal(
    h('h2', {}, '오븐 러시'),
    h('p', { class: 'modal-msg' }, '3분 동안 오븐에서 갓 구운 빵을 톡톡 꺼내요.\n손님 주문을 채우면 보너스, 탄 빵은 피하기!'),
    h('div', { class: 'rush-meta' },
      h('span', {}, `행동력 ${MINI_COST} 사용 (지금 ${S.energy})`),
      h('span', {}, '1점당 ', coin(fmt(rushUnit()))),
      S.mini.best.rush ? h('span', {}, `최고 ${S.mini.best.rush}점`) : null),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onTap: () => el.remove() }, '다음에'),
      h('button', { class: 'btn', id: 'rush-start', disabled: !can, onTap: () => {
        if (!useEnergy(MINI_COST)) return toast('행동력이 부족해요');
        el.remove(); playRush();
      } }, can ? '시작!' : '행동력이 부족해요')),
  );
  el.classList.add('rush-intro');
  return el;
}

function playRush() {
  const breads = R.unlockedBreads(S).map((b) => b.id);
  const st = { t: RUSH_SEC, points: 0, stage: 1, orders: 0, combo: 0, ing: { flour: 0, milk: 0, egg: 0 }, order: null, spawn: 0.4, cells: Array(CELLS).fill(null), caught: 0, burnt: 0 };
  const newOrder = () => {
    const who = pick(CUSTOMERS.filter((c) => !c.secret && (!c.cond || S.dex[c.id])));
    st.order = { who: who.id, bread: pick(breads), need: 2 + Math.min(3, Math.floor(st.stage / 2)) + (Math.random() < 0.3 ? 1 : 0), got: 0 };
  };
  newOrder();

  const timeEl = h('b', { class: 'rush-time' });
  const scoreEl = h('b', { class: 'rush-score' });
  const stageEl = h('span', { class: 'rush-stage' });
  const orderEl = h('div', { class: 'rush-order' });
  const ingEl = h('div', { class: 'rush-ing' });
  const grid = h('div', { class: 'rush-grid' });
  const cellEls = Array.from({ length: CELLS }, (_, i) => h('button', { class: 'rush-cell', 'data-cell': i, onTap: () => tapCell(i) }));
  grid.append(...cellEls);
  const quit = h('button', { class: 'btn ghost small', id: 'rush-quit', onTap: () => end() }, '그만하기');
  const body = h('div', { class: 'rush-body' },
    h('div', { class: 'rush-top' }, stageEl, timeEl, scoreEl), orderEl, grid, h('div', { class: 'rush-bottom' }, ingEl, quit));
  const el = modal(body);
  el.classList.add('rush-modal');

  const drawOrder = () => {
    const o = st.order, cust = img[o.who];
    orderEl.replaceChildren(
      h('img', { class: 'rush-guest', src: cust.rig?.src?.toDataURL ? cust.rig.src.toDataURL() : (cust.toDataURL ? cust.toDataURL() : cust.src) }),
      h('div', { class: 'rush-bubble' }, h('img', { src: img[o.bread].src }), h('b', {}, `${BREAD_BY_ID[o.bread].name} ${o.got}/${o.need}`)));
  };
  const drawIng = () => ingEl.replaceChildren(...ING.map((k) => h('span', { class: st.ing[k] ? 'on' : '' }, h('img', { src: img['ing_' + k].toDataURL() }))), h('small', {}, '3종 모으면 한 판 더!'));
  const drawCell = (i) => {
    const c = st.cells[i], e = cellEls[i];
    e.className = 'rush-cell' + (c ? ' ' + c.type : '');
    e.replaceChildren(...(c ? [h('img', { src: c.type === 'ing' ? img['ing_' + c.id].toDataURL() : img[c.id].src })] : []));
    if (c) e.style.setProperty('--life', c.life + 's');
  };
  const pop = (i, text, cls = '') => { const p = h('i', { class: 'rush-pop ' + cls }, text); cellEls[i].append(p); setTimeout(() => p.remove(), 700); };

  function spawnItem() {
    const free = st.cells.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
    if (!free.length) return;
    const i = pick(free), sd = stageDef(st.stage), r = Math.random();
    // 주문한 빵이 조금 더 자주 나온다
    const type = r < sd.burnt ? 'burnt' : r < sd.burnt + 0.2 ? 'ing' : 'bread';
    const id = type === 'ing' ? pick(ING) : type === 'burnt' ? pick(breads) : (Math.random() < 0.45 ? st.order.bread : pick(breads));
    st.cells[i] = { type, id, life: sd.life * rand(0.85, 1.15), age: 0 };
    drawCell(i);
  }

  function tapCell(i) {
    const c = st.cells[i];
    if (!c || !current) return;
    st.cells[i] = null; drawCell(i);
    if (c.type === 'burnt') { st.combo = 0; st.burnt++; pop(i, '앗 뜨거!', 'bad'); sfx.no(); haptic('LIGHT'); return; }
    if (c.type === 'ing') {
      st.ing[c.id] = 1; pop(i, '+재료');
      if (ING.every((k) => st.ing[k])) { // 한 판 더: 모든 칸에 빵이 나온다
        st.ing = { flour: 0, milk: 0, egg: 0 };
        st.cells.forEach((cc, k) => { if (!cc) { st.cells[k] = { type: 'bread', id: Math.random() < 0.6 ? st.order.bread : pick(breads), life: 2.4, age: 0 }; drawCell(k); } });
        sfx.ding();
      } else sfx.tap();
      drawIng(); return;
    }
    st.combo++; st.caught++;
    let pts = st.stage + (st.combo >= 5 ? 1 : 0);
    if (c.id === st.order.bread) {
      st.order.got++;
      if (st.order.got >= st.order.need) { // 주문 완료
        pts += 5 * st.stage; st.orders++;
        pop(i, `주문 완료 +${pts}`, 'good'); sfx.coin(); haptic('MEDIUM');
        if (st.orders % RUSH_STAGE_ORDERS === 0) { st.stage++; toast(`스테이지 ${st.stage}! 더 빨라져요`); }
        newOrder();
      } else { pop(i, `+${pts}`); sfx.pop(); }
      drawOrder();
    } else { pop(i, `+${pts}`); sfx.pop(); }
    st.points += pts;
  }

  let last = performance.now(), done = false;
  function loop(now) {
    if (done || !el.isConnected) return end();
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    st.t -= dt;
    if ((st.spawn -= dt) <= 0) { st.spawn = stageDef(st.stage).every * rand(0.8, 1.2); spawnItem(); }
    st.cells.forEach((c, i) => { if (c && (c.age += dt) >= c.life) { if (c.type === 'bread') st.combo = 0; st.cells[i] = null; drawCell(i); } });
    timeEl.textContent = `${Math.floor(Math.max(0, st.t) / 60)}:${String(Math.ceil(Math.max(0, st.t)) % 60).padStart(2, '0')}`;
    scoreEl.textContent = `${st.points}점`;
    stageEl.textContent = `스테이지 ${st.stage}`;
    if (st.t <= 0) return end();
    requestAnimationFrame(loop);
  }

  function end(forcePoints) {
    if (done) return;
    done = true;
    current = null;
    if (forcePoints !== undefined) st.points = forcePoints;
    const gold = rushCoins(st.points);
    const gems = st.points >= 220 ? 3 : st.points >= 120 ? 1 : 0;
    const best = (S.mini.best.rush || 0) < st.points;
    if (best) S.mini.best.rush = st.points;
    S.mini.plays++;
    S.stats.rush++;
    emit('progress', 'rush', 1);
    emit('progress', 'mini', 1);
    addPassXp(20);
    grant({ gold, gems }, 'rush');
    saveState();
    sfx.ding(); haptic('MEDIUM');
    if (!el.isConnected) return;
    body.replaceChildren(
      h('h2', {}, '오븐 러시 끝!'),
      h('img', { class: 'name-cat', src: img.cheese.src }),
      h('p', { class: 'modal-msg' }, `${st.points}점 · 주문 ${st.orders}개 · 스테이지 ${st.stage}${best ? ' · 최고 기록!' : ''}`),
      h('div', { class: 'offline-gold' }, coin(fmt(gold)), gems ? h('span', { class: 'cost' }, h('i', { class: 'gem' }), gems) : null),
      h('button', { class: 'btn', id: 'rush-done', onTap: () => el.remove() }, '좋아요'));
  }

  current = { st, end };
  drawOrder(); drawIng();
  requestAnimationFrame(loop);
}
