// 오븐 러시: 오븐을 톡하면 여는 선택형 1분 미니게임. 메인 화면에는 주문 압박이 없고, 주문 처리는 여기서만 한다.
//   규칙(등장 · 점수 · 스테이지)은 core/rush.js 에 있고, 여기서는 화면과 보상 지급만 한다.
//   끝나면 점수 × 지금 틱 수익만큼 코인을 받는다 (행동력 5 사용). 중간에 그만둬도 그때까지 점수로 받는다.
import { S, saveState } from '../core/state.js';
import { emit } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import * as I from '../core/idle.js';
import { activeEvents, MINI_COST, AD_ENERGY, ENERGY_REGEN_SEC } from '../data/meta.js';
import { BREAD_BY_ID } from '../data/breads.js';
import { CUSTOMERS } from '../data/customers.js';
import { haptic } from '../platform/native.js';
import { owns } from '../platform/billing.js';
import { img } from '../game/art.js';
import { fmt } from '../game/render.js';
import { grant, addPassXp, useEnergy, energyWait, adLeft, adReward } from '../game/meta.js';
import * as R from '../core/rules.js';
import { RUSH_SEC, RUSH_CELLS, RUSH_ING, RUSH_GEMS, newRush, stepRush, tapCell as rushTap, rushGems } from '../core/rush.js';
import { h, coin } from './dom.js';
import { modal, toast } from './ui.js';

export { RUSH_SEC, RUSH_STAGE_ORDERS, stageDef } from '../core/rush.js';
const RUSH_MIN = Math.round(RUSH_SEC / 60); // 안내 문구용: 한 판 길이(분)
const ING = RUSH_ING;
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
    h('p', { class: 'modal-msg' }, `${RUSH_MIN}분 동안 오븐에서 갓 구운 빵을 톡톡 꺼내요.\n손님 주문을 채우면 보너스, 탄 빵은 피하기!`),
    h('div', { class: 'rush-meta' },
      h('span', {}, `행동력 ${MINI_COST} 사용 (지금 ${S.energy})`),
      h('span', {}, '1점당 ', coin(fmt(rushUnit()))),
      h('span', { class: 'cost' }, `${RUSH_GEMS.at(-1)[0]}점부터 `, h('i', { class: 'gem' })),
      S.mini.best.rush ? h('span', {}, `최고 ${S.mini.best.rush}점`) : null),
    // 행동력이 모자라면 막다른 창이 되지 않게: 다음 판까지 남은 시간 + 원할 때만 보는 보상 광고(하루 한도 안)
    !can && h('p', { class: 'fx-line rush-wait', id: 'rush-wait' }, `${Math.max(1, Math.ceil(((MINI_COST - S.energy - 1) * ENERGY_REGEN_SEC + energyWait()) / 60))}분 뒤에 한 판 할 수 있어요`),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onTap: () => el.remove() }, '다음에'),
      !can && adLeft('energy') > 0 && h('button', { class: 'btn ghost', id: 'rush-ad', onTap: async () => { if (await adReward('energy')) { el.remove(); openOvenRush(); } } }, owns('removeAds') ? `무료 충전 +${AD_ENERGY}` : `광고 보고 행동력 +${AD_ENERGY}`),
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
  const st = newRush(breads, CUSTOMERS.filter((c) => !c.secret && (!c.cond || S.dex[c.id])).map((c) => c.id));

  const timeEl = h('b', { class: 'rush-time' });
  const scoreEl = h('b', { class: 'rush-score' });
  const stageEl = h('span', { class: 'rush-stage' });
  const orderEl = h('div', { class: 'rush-order' });
  const ingEl = h('div', { class: 'rush-ing' });
  const grid = h('div', { class: 'rush-grid' });
  const cellEls = Array.from({ length: RUSH_CELLS }, (_, i) => h('button', { class: 'rush-cell', 'data-cell': i, onTap: () => tapCell(i) }));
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

  function tapCell(i) {
    if (!current) return;
    const ev = rushTap(st, i);
    if (!ev) return;
    drawCell(i);
    if (ev.kind === 'burnt') { pop(i, '앗 뜨거!', 'bad'); sfx.no(); haptic('LIGHT'); return; }
    if (ev.kind === 'ing') { pop(i, '+재료'); sfx.tap(); drawIng(); return; }
    if (ev.kind === 'bonus') { pop(i, '한 판 더!', 'good'); ev.filled.forEach(drawCell); sfx.ding(); drawIng(); return; }
    if (ev.kind === 'order') {
      pop(i, `주문 완료 +${ev.pts}`, 'good'); sfx.coin(); haptic('MEDIUM');
      // 스테이지 UP 은 판 안의 스테이지 글자에서 반짝(12-15 차분한 화면: 알림 띠가 카드 위 시간 줄을 덮고, 줄 선 알림이 늦게 떠 숫자가 어긋났다)
      if (ev.stageUp) { stageEl.classList.remove('up'); void stageEl.offsetWidth; stageEl.classList.add('up'); }
    } else { pop(i, `+${ev.pts}`); sfx.pop(); }
    if (ev.matched) drawOrder();
  }

  let last = performance.now(), done = false;
  function loop(now) {
    if (done || !el.isConnected) return end();
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const tick = stepRush(st, dt);
    if (tick.spawned >= 0) drawCell(tick.spawned);
    tick.expired.forEach(drawCell);
    const left = Math.ceil(Math.max(0, st.t)); // 1:00 → 0:59 … 0:00 (올림한 초를 분:초로)
    timeEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    timeEl.classList.toggle('hurry', left <= 10);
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
    const gems = rushGems(st.points);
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
    // 결과 화면: 고양이 그림은 원본 비율 그대로(높이만 정하고 너비는 자동). 꾸민 액세서리도 보이게 내 고양이 합성본을 쓴다
    const cat = img.mycat?.rig?.src?.toDataURL ? img.mycat.rig.src.toDataURL() : img.cheese.src;
    body.classList.add('rush-result');
    body.replaceChildren(
      h('h2', {}, '오븐 러시 끝!'),
      h('img', { class: 'rush-cat', src: cat, alt: '' }),
      h('p', { class: 'modal-msg' }, `${st.points}점 · 주문 ${st.orders}개 · 스테이지 ${st.stage}${best ? ' · 최고 기록!' : ''}`),
      h('div', { class: 'offline-gold rush-reward' }, coin(fmt(gold)), gems ? h('span', { class: 'cost' }, h('i', { class: 'gem' }), gems) : null),
      h('button', { class: 'btn', id: 'rush-done', onTap: () => el.remove() }, '좋아요'));
  }

  current = { st, end };
  drawOrder(); drawIng();
  requestAnimationFrame(loop);
}
