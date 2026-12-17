// HUD, 말풍선 팝오버, 패널(직원 모집/내 고양이/포토카드/상점/설정), 토스트.
// 메뉴는 최소한으로: 대부분의 조작은 씬의 오브젝트를 직접 탭해서 시작한다.
import { stageScale, clientPoint } from '../platform/viewport.js';
import { claimAway, cleanLabel } from '../core/offline_reward.js';
import { S, saveState, resetState } from '../core/state.js';
import { on } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import * as R from '../core/rules.js';
import { finishBake } from '../core/recipes.js';
import { openRecipes } from './recipes_ui.js';
export { openRecipes };
import { BREADS } from '../data/breads.js';
import { STAFF, STAFF_BY_ID } from '../data/staff.js';
import { TREATS, ACCESSORIES, CARDS } from '../data/cat.js';
import { CUSTOMERS } from '../data/customers.js';
import { playMini, MINIGAMES } from './minigames.js';
import { MINI_COST, AD_LIMIT, SHOP_LEVELS } from '../data/meta.js';
import { DECOR, DECOR_SLOTS } from '../data/decor.js';
import * as I from '../core/idle.js';
import { openOvenRush } from './ovenrush.js';
export { openOvenRush };
import { FLYER, VIEW } from '../game/layout.js';
import { PRODUCTS } from '../data/products.js';
import { ST, BADGE, W, H } from '../game/layout.js';
import { img, composeMyCat } from '../game/art.js';
import { livePuppet } from '../game/puppet.js';
import * as G from '../game/world.js';
import { fmt } from '../game/render.js';
import { purchase, restore, owns } from '../platform/billing.js';
import { showRewarded } from '../platform/ads.js';
import { emptyState, cheesePose, menuIcon, howToStrip } from './art_ui.js';
import { h, $, coin, walletAmount, buttonPaper, patch } from './dom.js';
import { enterPhoto } from './photo.js';
import { COATS, coatOf } from '../data/coats.js';
import { createCat25D } from './cat25d.js';
import * as Meta from '../game/meta.js';
import { APP_VERSION } from '../game/online.js';
import { openTown, openTownDecoShop } from './town.js';
import { ROOM_THEMES, POSES } from '../data/stickers.js';
import { STICKER_DIR } from '../game/stickers.js';
import { UNLOCK_AT, currentGoal } from '../data/goals.js';
import { openShop, openExpand, openEvents, openMini, openHelpers } from './meta_ui.js';
import { openMyCat } from './mycat_ui.js';
import { usesParts } from '../data/mycat.js';
export { openShop, openExpand, openEvents, openMini };
import { openSocial, openLogin, maybeNudgeLogin, accountRow } from './social_ui.js';
export { openSocial, openLogin, maybeNudgeLogin };
import { dayState } from '../game/daynight.js';
import { placeToast, watchToastPlace } from './toast_place.js';
import { STORY_SECTIONS, STORY_ALL, STORY_COVER, checkStory, storyOpen, storyCount } from '../data/story.js';

let live = null; // 현재 열려 있는 팝오버/패널 { el, update }

// ───────── 토스트 ─────────
// 차분한 화면(12-15): 알림은 한 번에 하나만 화면 가운데 위에 뜬다. 한꺼번에 오면 줄을 서서 차례로(같은 말은 한 번만),
//   기다리는 줄은 최근 TOAST_MAX 개까지만 — 오래 쌓인 알림이 몇십 초 뒤에 뒤늦게 뜨지 않게.
const TOAST_MAX = 3, TOAST_MS = 2600;
const toastQ = [];
let toastOn = null;
function nextToast() {
  toastOn = null;
  const next = toastQ.shift();
  if (!next) return;
  const box = $('#toasts');
  if (!box) return;
  toastOn = h('div', { class: 'toast ' + next.kind, role: 'status' }, next.msg);
  box.replaceChildren(toastOn);
  const el = toastOn;
  // 창이 열려 있으면 리본 · 제목 · 닫기 · 버튼을 피한 자리로 옮긴다(#158). 둘 곳이 없어 보류된 시간은 표시 시간에서 뺀다.
  watchToastPlace();
  placeToast();
  let left = TOAST_MS, last = performance.now();
  const tick = () => {
    const now = performance.now();
    if (!el.classList.contains('toast-held')) left -= now - last;
    last = now;
    if (left > 0 && el.isConnected) return void setTimeout(tick, Math.min(left, 200));
    el.remove();
    if (toastOn === el) nextToast();
  };
  setTimeout(tick, 200);
}
export function toast(msg, kind = '') {
  if (toastOn?.textContent === msg || toastQ.some((t) => t.msg === msg)) return;
  toastQ.push({ msg, kind });
  while (toastQ.length > TOAST_MAX) toastQ.shift();
  if (!toastOn) nextToast();
}
/** 테스트용: 지금 보이는 알림 · 기다리는 알림 수 */
export const toastState = () => ({ shown: toastOn ? 1 : 0, queued: toastQ.length });

// ───────── HUD ─────────
// fit()이 적용한 배율을 되돌려 44 CSS px를 확보한다. 사진 모드도 같은 스테이지 안에 있다.
function fitHud() {
  live?.fit?.();
  const tap = Math.ceil(44 / stageScale());
  $('#stage').style.setProperty('--min-tap', tap + 'px');
  const hud = $('#hud'), menu = $('#hud-menu');
  if (hud.hidden) return;

  // 한 행에 버튼이 여러 개일 수 있다. 해금된 행이 아래로 넘칠 때만
  // 열을 늘린다. #hud의 높이에는 이미 노치와 홈 인디케이터 여백이 빠져 있다.
  const rows = [...menu.children].filter((el) => !el.hidden).length;
  const css = getComputedStyle(menu);
  const top = menu.parentElement.offsetTop + parseFloat(css.top);
  const gap = parseFloat(css.rowGap);
  const height = Math.max(tap, parseFloat(getComputedStyle(menu.querySelector('.hud-btn')).height));
  const limit = Math.max(1, Math.floor((hud.clientHeight - top) / (height + gap)));
  const columns = Math.max(2, Math.ceil(rows / limit));
  menu.style.gridTemplateRows = `repeat(${Math.ceil(rows / columns)}, max-content)`;
}

export function initHud() {
  // 상점과 이벤트 바로가기도 메뉴와 같은 목표에서 열린다.
  const item = (id, label, fn, key, shortcut = '') => h('button', {
    class: shortcut ? 'hud-round' : 'hud-btn', id, 'data-unlock': key || '', hidden: !!key,
    onTap: () => { $('#hud-menu').hidden = true; fn(); },
  }, menuIcon(shortcut || ({ 'btn-expand': 'btn-town', 'btn-deco-shop': 'btn-decor' }[id] ?? id)), label,
  id === 'btn-events' && h('i', { class: 'dot', id: 'dot-events', hidden: true }));
  $('#hud').append(
    h('div', { class: 'hud-left' },
      // 골드 알약을 누르면 반자동 수입 창(간격 · 금액 · 가게 단계별 증가). 알약 밑 막대 = 다음 수입까지 남은 시간(8초)
      h('button', { class: 'pill tap gold', id: 'hud-gold-pill', onTap: () => openIncome() },
        h('b', { id: 'hud-gold' }, '0'), h('small', { class: 'rate', id: 'hud-rate' }),
        h('span', { class: 'bar oven-meter' }, h('i', { id: 'hud-tick' }))),
      h('button', { class: 'pill tap', id: 'hud-gems-pill', hidden: true, onTap: () => openShop('gems') }, h('b', { id: 'hud-gems' }, '0')),
      h('button', { class: 'pill tap', id: 'hud-heart-pill', hidden: true, onTap: openCatRoom }, h('b', { id: 'hud-heart' })),
    ),
    h('div', { class: 'hud-right' },
      item('hud-shop', '상점', () => openShop(), 'shop', 'btn-shop'),
      item('hud-events', '이벤트', () => openEvents('event'), 'events', 'btn-events'),
      item('btn-expand-quick', '확장', () => { sfx.tap(); openExpand(); }, '', 'btn-town'),
      h('button', { class: 'hud-round', id: 'btn-menu', 'aria-controls': 'hud-menu', onTap: () => { $('#hud-menu').hidden = !$('#hud-menu').hidden; sfx.tap(); } }, menuIcon('btn-settings'), '메뉴', h('i', { class: 'dot', id: 'dot-menu', hidden: true })),
      h('div', { class: 'hud-menu', id: 'hud-menu', hidden: true, style: { gridAutoFlow: 'column', justifyItems: 'end' } },
        item('btn-town', '마을', () => openTown('menu')),
        item('btn-decor', '꾸미기', () => openDecor()),
        h('button', { class: 'hud-btn', id: 'btn-recipes', onTap: openRecipes },
          h('img', { class: 'mi-ico', src: 'assets/img/desserts/croissant.webp', alt: '' }),
          h('span', { id: 'recipe-label' }, '치즈의 오븐')),
        item('btn-photo', '사진', startPhoto),
        item('btn-mycat', '내 고양이 자랑', () => openMyCat()), // 나만의 고양이 만들기 · 자랑 카드(ui/mycat_ui.js)
        item('btn-cards', '앨범', () => openCards()),
        item('btn-shop', '상점', () => openShop(), 'shop'),
        item('btn-deco-shop', '마을 꾸미기', () => openTownDecoShop(), 'shop'),
        item('btn-events', '선물', () => openEvents(), 'events'),
        item('btn-mini', '놀이', () => openMini(), 'mini'),
        item('btn-social', '이웃', () => openSocial(), 'social'),
        item('btn-expand', '가게 확장', () => openExpand(), 'expand'),
        item('btn-helpers', '알바생', () => openHire('helpers'), 'helpers'),
        item('btn-settings', '설정', openSettings)),
    ),
    // 지금 할 일 (목표)
    h('button', { class: 'goal', id: 'goal', onTap: () => {
      if (Meta.goalState().done) claimTask();
      else openTasks();
    } }, h('b', { id: 'goal-text' }),
      h('span', { class: 'goal-progress' }, h('span', { class: 'goal-tag' }, '퀘스트'),
        h('span', { class: 'bar' }, h('i', { id: 'goal-bar' })), h('small', { id: 'goal-num' }),
        h('span', { class: 'reward', id: 'goal-reward' }))),
  );
  // 종이는 그대로 두고 조작 표시만 잦아든다. 배경의 진한 선이 잔액에 비치지 않는다.
  for (const button of document.querySelectorAll('#hud .pill, #hud .hud-round')) {
    const paper = h('span', { class: 'hud-paper' });
    button.before(paper);
    paper.append(button);
  }
  // 같은 종횡비로 크기만 바뀌면 논리 높이는 그대로다. 반대로 HUD 복귀나 안전 영역만
  // 바뀌는 경우에는 window.resize 없이도 다시 맞춘다.
  fitHud();
  addEventListener('resize', fitHud);
  new ResizeObserver(fitHud).observe($('#hud'));
  // 잠시 조작이 없으면 HUD 가 흐려져 장면이 주인공이 된다
  let idle;
  const wake = () => { $('#hud').classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => $('#hud').classList.add('idle'), 6000); };
  addEventListener('pointerdown', wake, true);
  wake();
  on('toast', toast);
  on('dex', (c, gems) => { sfx.ding(); toast(`${c.secret ? '비밀 고양이 ' : '새 손님 '}'${c.name}' 도감 등록! 젤리 +${gems}`); });
  on('card', (card) => { sfx.ding(); toast(`포토카드 '${card.title}' 획득! 앨범에서 볼 수 있어요`); });
  on('catLevel', (lv, acc) => { if (acc) composeMyCat(acc.id); toast(`${S.cat.name}의 호감도가 Lv.${lv}! ${acc ? `'${acc.name}' 해금!` : '판매가 +5%'}`, 'level-up'); });
  on('purchased', (p) => { toast(`${p.name} 구매 완료!`); live?.update?.(); });
  // 원격 설정(config/live): 점검이면 화면을 막고, 공지는 한 줄로 알린다
  on('remote', (r) => {
    const old = (a, b) => a.split('.').map(Number).reduce((res, n, i) => res || Math.sign((Number(b.split('.')[i]) || 0) - n), 0) > 0;
    if (r.maintenance || old(APP_VERSION, String(r.minVersion || '0'))) {
      modal(h('h2', {}, r.maintenance ? '잠시 점검 중이에요' : '업데이트가 필요해요'),
        h('p', { class: 'modal-msg' }, r.notice || (r.maintenance ? '고양이들이 가게를 정리하고 있어요. 조금 뒤에 다시 와 주세요!' : '스토어에서 새 버전으로 업데이트해 주세요.')));
    } else if (r.notice) toast(r.notice);
  });
  on('needGems', (n) => { toast(`젤리가 ${n}개 부족해요`); openShop('gems'); });
  // 누르는 중인 목록은 pointerup 전에 새 DOM으로 바꾸지 않는다.
  setInterval(() => { if (live && !live.el.querySelector('[data-touching]')) live.update?.(); }, 300);
}

let lastHud = '', hudTick = -1, menuGoal = -1;
export function updateHud() {
  Meta.tickMeta();
  if (S.recipes.batch && finishBake(S)) saveState();
  const oven = S.recipes.batch ? (S.recipes.batch.done ? '완성 확인' : '굽는 중') : '치즈의 오븐';
  // '할 일' 바는 위쪽 가운데에 있어 장면(고양이 · 이름표)을 가리지 않는다 (VIEW.goal = null)
  const claim = S.goal.i >= UNLOCK_AT.events && Meta.hasClaimable();
  const g = Meta.goalState();
  const rate = I.coinsPerTick(S);
  const tick = Math.round(I.tickProgress(S) * 100); // 매 프레임: 막대 너비만(값이 바뀔 때만 쓴다)
  if (tick !== hudTick) { hudTick = tick; $('#hud-tick').style.width = tick + '%'; }
  const pet = g.def.id === 'pet';
  const key = `${Math.floor(S.gold)}|${S.gems}|${pet && S.cat.petEnergy}|${claim}|${R.boosted(S)}|${S.goal.i}|${g.now}|${rate.toFixed(1)}|${oven}`;
  if (key === lastHud) return;
  lastHud = key;
  $('#hud-rate').textContent = `+${rate < 10 ? rate.toFixed(1) : walletAmount(rate)}/${I.TICK_SEC}초`;
  $('#hud-gold').textContent = walletAmount(S.gold);
  $('#hud-gold-pill').setAttribute('aria-label', `골드 ${Math.floor(S.gold).toLocaleString('ko-KR')} · 반자동 수입 보기`);
  $('#hud-gems').textContent = walletAmount(S.gems);
  $('#hud-gems-pill').setAttribute('aria-label', `냥젤리 ${S.gems.toLocaleString('ko-KR')} · 상점 보기`);
  // 두 번째 칸은 쓰다듬기 목표일 때만 잔여 하트와 교감 화면으로 연결한다.
  $('#hud-gems-pill').hidden = pet || !(S.gems > 0);
  $('#hud-heart-pill').hidden = !pet;
  $('#hud-heart').textContent = S.cat.petEnergy;
  $('#hud-heart-pill').setAttribute('aria-label', `하트 ${S.cat.petEnergy}개 · 고양이 쓰다듬기`);
  $('#dot-events').hidden = !claim;
  $('#dot-menu').hidden = !claim && !S.recipes.batch?.done;
  $('#recipe-label').textContent = oven;
  $('#hud-gold').parentElement.classList.toggle('boost', R.boosted(S));
  if (menuGoal !== S.goal.i) {
    menuGoal = S.goal.i;
    document.querySelectorAll('#hud [data-unlock]').forEach((el) => {
      const key = el.dataset.unlock;
      el.hidden = !!key && menuGoal < UNLOCK_AT[key];
    });
    fitHud();
  }
  // 지금 할 일
  const el = $('#goal');
  el.classList.toggle('done', g.done);
  $('#goal-text').textContent = g.done ? '완료! 보상 받기' : g.def.text;
  $('#goal-bar').style.width = (g.now / g.def.goal) * 100 + '%';
  $('#goal-num').textContent = g.def.goal > 1 ? `${g.now}/${g.def.goal}` : '';
  $('#goal-reward').replaceChildren(taskReward(g.def.reward));
}

// 퀘스트 판과 메인에서 같은 경로로만 보상을 받는다.
function claimTask() {
  if (!Meta.claimGoal()) return;
  const names = { shop: '상점', events: '선물', mini: '놀이', social: '이웃', expand: '가게 확장', helpers: '알바생' };
  const opened = Object.keys(UNLOCK_AT).filter((k) => UNLOCK_AT[k] === S.goal.i);
  if (opened.length) toast(`메뉴에 '${opened.map((k) => names[k]).join(' · ')}'이(가) 열렸어요`);
  lastHud = '';
  updateHud();
}

function openTasks() {
  const i = S.goal.i, first = i - i % 4;
  const recipe = (id) => ['레시피 보기', () => openUnlock(BREADS.find(b => b.id === id))];
  const routes = {
    watch: ['수입 보기', openIncome],
    milk: ['직원 모집', openHire], calico: ['직원 모집', openHire], choco: ['직원 모집', openHire],
    tower: ['캣타워 보기', openTower],
    crois: recipe('croissant'), melon: recipe('melon_pan'), bagu: recipe('baguette'),
    decor1: ['화분 보러 가기', () => openDecor('plant')], decor3: ['가게 꾸미기', openDecor],
    decor6: ['가게 꾸미기', openDecor], pet: ['쓰다듬으러 가기', openCatRoom],
    love2: ['내 고양이 보기', openCatRoom], love3: ['내 고양이 보기', openCatRoom],
    upgrade: ['계산대 보기', () => openUpgrade('counter')], rush: ['오븐 보기', openOvenRush],
    expand: ['확장 보기', openExpand],
  };
  const view = panel('가게 퀘스트', () => {
    const { def, done, now } = Meta.goalState();
    const [action, go] = routes[def.id] ?? ['가게로', null];
    const rows = Array.from({ length: 4 }, (_, j) => {
      const n = first + j, active = n === i;
      const task = active ? def : currentGoal({ ...S, goal: { ...S.goal, i: n } });
      const checked = n < i || (active && done);
      return h('li', { class: active ? 'current' : '', 'aria-current': active ? 'step' : null },
        checked && h('img', { class: 'task-check', src: 'assets/img/interface/checked.webp', alt: '완료' }),
        h('span', {}, task.text), active && h('small', {}, `${now}/${task.goal}`),
        h('span', { class: 'task-prize' }, n < i ? '받음' : !active ? '다음' : taskReward(task.reward)));
    });
    return h('div', { class: 'tasks' }, h('ol', {}, rows),
      h('button', { id: 'quest-action', onTap: () => {
        closeLive();
        if (S.goal.i !== i) return;
        if (done) claimTask();
        else go?.();
      } }, done ? '보상 받기' : action, buttonPaper('button_mint', 'button_mint_press')));
  }, 'task-board');
  const redraw = view.update;
  let last = Meta.goalState().now;
  view.update = () => {
    if (S.goal.i !== i) return closeLive();
    const { now } = Meta.goalState();
    if (now !== last) { last = now; redraw(); }
  };
}

function taskReward(r) {
  return h('span', { class: 'reward' }, r.gold && coin(fmt(r.gold)),
    r.gems && h('span', { class: 'cost' }, h('i', { class: 'gem' }), r.gems),
    r.energy && h('span', { class: 'cost' }, h('i', { class: 'bolt' }), r.energy));
}

// ───────── 공통: 닫기 / 팝오버 / 패널 ─────────
export function startPhoto() {
  closeLive();
  $('#hud-menu').hidden = true;
  enterPhoto();
}

export function closeLive() {
  $('#hud-menu').hidden = true;
  if (!live) return false;
  live.el.remove();
  live.close?.();
  live = null;
  return true;
}
export const isOpen = () => !!live || !!$('#layer-modal').children.length;

/** 씬 좌표 (x, y) 근처에 뜨는 작은 말풍선 메뉴. build() 는 내용 엘리먼트를 반환. */
function popover(x, y, build) {
  closeLive();
  const el = h('div', { class: 'popover' });
  const update = () => el.replaceChildren(build());
  update();
  $('#layer-pop').append(el);
  const fit = () => {
    const left = Math.max(0, VIEW.sl - VIEW.ox) + 12;
    const right = W - Math.max(0, VIEW.sr - VIEW.ox) - 12;
    const bottom = H - Math.max(0, VIEW.sb - VIEW.oy) - 12;
    el.style.left = Math.max(left, Math.min(right - el.offsetWidth, x - el.offsetWidth / 2)) + 'px';
    el.style.top = Math.max(105, Math.min(bottom - el.offsetHeight, y)) + 'px';
  };
  fit();
  live = { el, update, fit };
}

/** keep: 주기 갱신 때 본문을 통째로 바꾸지 않고 바뀐 글자 · 속성만 맞춘다(dom.js patch) — 누르던 버튼 · 포커스 · 스크롤이 남는다 */
export function panel(title, build, cls = '', { keep = false } = {}) {
  closeLive();
  const body = h('div', { class: 'panel-body' });
  const el = h('div', { class: 'panel-wrap', onTap: closeLive },
    h('div', { class: 'panel ' + cls, onTap: () => {} },
      h('div', { class: 'panel-head' }, h('h2', {}, title), h('button', { class: 'x', 'aria-label': '닫기', onTap: closeLive }, '×')),
      body));
  const update = () => (keep && body.firstChild ? patch(body, h('div', {}, build())) : body.replaceChildren(build()));
  update();
  $('#layer-pop').append(el);
  live = { el, update };
  return live;
}

export function modal(...children) {
  const el = h('div', { class: 'modal-wrap' }, h('div', { class: 'modal' }, ...children));
  $('#layer-modal').append(el);
  return el;
}

export function confirmDialog(msg) {
  return new Promise((resolve) => {
    const done = (v) => { el.remove(); resolve(v); };
    const el = modal(
      h('p', { class: 'modal-msg' }, msg),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost', onTap: () => done(false) }, '취소'),
        h('button', { class: 'btn', onTap: () => done(true) }, '확인')),
    );
  });
}

// ───────── 씬 오브젝트 팝오버 ─────────
export function openUpgrade(st) {
  const p = BADGE[st];
  popover(p.x, p.y + 30, () => {
    const lv = S.stations[st], cost = R.upgradeCost(S, st), max = lv >= R.STATION_MAX_LV, capped = !max && lv >= R.stationCap(S);
    const now = I.levelMult(S), next = now * (1 + 0.12 * (I.stationSum(S) - 3)) / (1 + 0.12 * (I.stationSum(S) - 4));
    return h('div', {},
      h('h3', {}, `${R.STATION_NAMES[st]} Lv.${lv}`),
      h('p', { class: 'fx-line' }, R.STATION_ROLE[st]),
      max ? h('p', {}, '최고 레벨이에요!') : h('p', { class: 'fx-line' }, `레벨 배율 ×${now.toFixed(2)} → ×${next.toFixed(2)}`),
      (st === 'pantry' || st === 'shelf') && h('div', {},
        h('button', { class: 'btn ok', id: 'recipe-enter', onTap: openRecipes },
          S.recipes.batch ? (S.recipes.batch.done ? '완성 확인' : '오븐 보기') : '재료를 골라 담기')),
      capped ? h('button', { class: 'btn', onTap: () => openExpand() }, '가게를 넓혀야 해요')
        : !max && h('button', { class: 'btn', disabled: S.gold < cost, 'data-upgrade': st, onTap: () => G.upgradeStation(st) }, '업그레이드 ', coin(fmt(cost))),
    );
  });
}

// ───────── 꾸미기 ─────────
const SLOT_NAMES = { plant: '화분', rug: '러그', frame: '액자', menu: '메뉴판', cushion: '방석', vase: '꽃병', garland: '가랜드', lamp: '조명' };
// 가구 종류를 찾기 위한 작은 그림. 실제 배치·가격·효과는 DECOR의 값을 그대로 사용한다.
const DECOR_ICONS = {
  plant: 'furniture/flower_pot', rug: 'stickers/paw_runner_rug', frame: 'desserts/bread_loaf',
  menu: 'stickers/chalk_easel', cushion: 'stickers/cushion_stack', vase: 'stickers/flower_bouquet',
  garland: 'stickers/balloon_arch', lamp: 'furniture/pendant_lamp', register: 'icons/coin',
  jar: 'desserts/cookie', donut: 'desserts/choco_donut', dome: 'desserts/fruit_tart', cake: 'desserts/shortcake',
  pin: 'ingredients/flour', chalk: 'stickers/chalk_easel', jam: 'furniture/jam_shelf',
  tray: 'desserts/croissant', bowl: 'stickers/rice_soup_bowl', stand: 'desserts/cupcake', eggs: 'ingredients/egg',
};
/** 수익 내역: 무엇이 배율을 올리는지 한눈에 */
function incomeLines() {
  const b = I.breakdown(S);
  return h('div', { class: 'income' },
    h('b', {}, `${I.TICK_SEC}초마다 `, coin(I.coinsPerTick(S).toFixed(1))),
    h('div', { class: 'mults' }, [['레벨', b.level], ['꾸미기', b.decor], ['청결', b.clean], ['고양이', b.cat], ['직원', b.crew]].map(([k, v]) =>
      h('span', { class: v > 1.001 ? 'up' : v < 0.999 ? 'down' : '' }, `${k} ×${v.toFixed(2)}`))),
    h('small', {}, `청결도 ${Math.round(S.care.clean)} · 먼지를 치우면 올라가요`));
}
const tickTxt = (v) => (v < 10 ? v.toFixed(1) : fmt(Math.round(v)));
/** 가게 단계별 반자동 수입: 단계 · 이름 · 확장 배율 · 지금 다른 배율 그대로일 때 8초마다 받는 코인. 지금 단계 · 다음 단계 강조 */
export function shopLadder() {
  return h('div', { class: 'ladder', id: 'income-ladder' }, SHOP_LEVELS.map((l) =>
    h('div', { class: 'rung' + (l.lv < S.shopLv ? ' past' : l.lv === S.shopLv ? ' cur' : l.lv === S.shopLv + 1 ? ' next' : ''), 'data-lv': l.lv },
      h('i', {}, l.lv), h('span', { class: 'nm' }, l.name), h('span', { class: 'mul' }, `×${I.shopMult(l.lv).toFixed(1)}`),
      h('b', {}, coin(tickTxt(I.tickAtShop(S, l.lv))), h('small', {}, `/${I.TICK_SEC}초`)))));
}
/** 반자동 수입 창: 얼마나 자주 · 얼마씩 · 무엇이 올리는지 · 가게를 키우면 얼마가 되는지 */
export function openIncome() {
  sfx.tap();
  panel('반자동 수입', () => h('div', { class: 'income-panel' },
    h('p', { class: 'fx-line' }, `가만히 있어도 ${I.TICK_SEC}초마다 계산대에 코인이 들어와요. 다음 수입까지 ${Math.ceil(I.TICK_SEC - (S.idle?.t || 0))}초`),
    incomeLines(),
    h('h4', {}, '가게를 키우면'),
    shopLadder(),
    S.goal.i >= UNLOCK_AT.expand && R.nextShop(S) && h('button', { class: 'btn', id: 'income-expand', onTap: () => openExpand() }, '가게 확장 보기')), 'narrow', { keep: true });
}
export function openDecor(focus) {
  const { el } = panel('가게 꾸미기', () => h('div', {},
    incomeLines(),
    h('div', { class: 'decor-list' }, DECOR_SLOTS.map((slot) => {
      const items = DECOR.filter((d) => d.slot === slot);
      const nextD = items.find((d) => !S.decor[d.id]), have = items.filter((d) => S.decor[d.id]).pop();
      const show = nextD || have;
      return h('div', { class: 'decor-card' + (focus === slot ? ' focus' : '') + (!nextD ? ' owned' : ''), 'data-slot': slot },
        h('b', {}, show.name),
        h('img', { class: 'decor-icon', alt: '', src: show.sticker
          ? STICKER_DIR + show.sticker + '.webp' : `assets/img/${DECOR_ICONS[slot]}.webp` }),
        SLOT_NAMES[slot] && h('small', {}, SLOT_NAMES[slot]),
        h('span', { class: 'bonus' }, show.bonus ? `수익 +${Math.round(show.bonus * 100)}%` : '꾸미기'),
        have && nextD && h('em', {}, `지금: ${have.name}`),
        !nextD ? h('div', { class: 'tag' }, '놓았어요')
          : nextD.gems ? h('button', { class: 'btn', 'data-decor': nextD.id, onTap: () => G.buyDecor(nextD.id, Meta.spendGems) }, h('i', { class: 'gem' }), ` ${nextD.gems}`)
            : h('button', { class: 'btn', 'data-decor': nextD.id, disabled: S.gold < nextD.cost, onTap: () => G.buyDecor(nextD.id) }, have ? '바꾸기 ' : '놓기 ', coin(fmt(nextD.cost))));
    })),
  ), '', { keep: true });
  // 가게에서 누른 가구가 긴 목록 아래쪽에 있어도 바로 보인다.
  el.querySelector('.decor-card.focus')?.scrollIntoView({ block: 'nearest' });
}

/** 희귀 손님 초대: 문 앞 전단지를 탭했을 때만 열리는 선택형 보상 광고 */
export function openFlyer() {
  popover(FLYER.x - 120, FLYER.y + 20, () => h('div', { class: 'center ad-offer' },
    h('h3', {}, '희귀 손님 초대'),
    h('p', { class: 'fx-line' }, '비밀 고양이가 지금 가게에 찾아와요'),
    h('p', { class: 'fx-line' }, '빵값을 3배 넘게 내고, 도감에도 등록돼요'),
    h('button', { class: 'btn', id: 'ad-guest', disabled: Meta.adLeft('guest') <= 0,
      onTap: async () => { closeLive(); if (await Meta.adReward('guest')) { const who = G.inviteSecret(); toast(`'${S.dex[who.id] ? who.name : '???'}' 가 오고 있어요!`); } } },
      owns('removeAds') ? '초대하기' : '광고 보고 초대', h('small', {}, ` ${Meta.adLeft('guest')}/${AD_LIMIT.guest}`)),
  ));
}

export function openUnlock(bread) {
  const i = BREADS.indexOf(bread);
  popover(ST.shelf.x + ((i % 3) - 1) * 122, i < 3 ? 330 : 456, () => {
    if (S.breads[bread.id].unlocked) { queueMicrotask(closeLive); return h('div'); }
    return h('div', { class: 'center' },
      h('img', { class: 'big-bread', src: img[bread.id].src }),
      h('h3', {}, `${bread.name} 레시피`),
      h('p', { class: 'fx-line' }, `새 메뉴: 반자동 수익 +15%`),
      h('p', { class: 'fx-line' }, '오븐 러시에도 나와요'),
      h('button', { class: 'btn', disabled: S.gold < bread.unlock, onTap: () => G.unlockBread(bread.id) }, '배우기 ', coin(fmt(bread.unlock))),
    );
  });
}

/** 씬의 직원을 탭 → 레벨업 말풍선 */
export function openStaff(id) {
  const def = STAFF_BY_ID[id], a = G.world.staff[id];
  G.creamFace(a, 'surprised', 1.6); // 크림을 톡 치면 깜짝 표정
  popover(a.x, a.y - 330, () => {
    const lv = S.staffLv[id], max = lv >= R.STAFF_MAX_LV, cost = R.staffLvCost(S, def);
    return h('div', {},
      h('h3', {}, `${def.name} Lv.${lv}`, h('small', { class: 'role' }, def.role)),
      h('p', { class: 'fx-line' }, R.staffEffect(S, id)),
      !max && h('p', { class: 'fx-line next' }, '다음: ' + R.staffEffect(S, id, lv + 1)),
      max ? h('p', {}, '최고 레벨이에요!')
        : h('button', { class: 'btn', disabled: S.gold < cost, 'data-stafflv': id, onTap: () => G.levelUpStaff(id) }, '레벨업 ', coin(fmt(cost))),
    );
  });
}

export function openTower() {
  popover(ST.tower.x, ST.tower.y - 330, () => {
    if (S.tower) { queueMicrotask(closeLive); return h('div'); }
    return h('div', {},
      h('h3', {}, '캣타워'),
      h('p', { class: 'fx-line' }, `${S.cat.name}가 올라가 낮잠을 자요`),
      h('p', { class: 'fx-line' }, '기분 회복 · 자리 비운 동안 호감도 UP'),
      h('button', { class: 'btn', disabled: S.gold < R.TOWER_COST, id: 'buy-tower', onTap: () => G.buyTower() }, '설치 ', coin(fmt(R.TOWER_COST))),
    );
  });
}

// ───────── 직원 모집 ─────────
export function openHire(tab = 'staff') {
  // 탭 줄은 그릴 때마다 새로 만든다(같은 노드를 새 본문으로 옮기면 그 순간 포커스가 풀린다). 주기 갱신은 patch 가 맞춘다
  const tabs = () => h('div', { class: 'tabs' },
    h('button', { class: 'chip' + (tab === 'staff' ? ' on' : ''), onTap: () => openHire('staff') }, '정직원'),
    h('button', { class: 'chip' + (tab === 'helpers' ? ' on' : ''), id: 'tab-helpers', onTap: () => openHire('helpers') }, '아르바이트생'));
  if (tab === 'helpers') return openHelpers(tabs);
  panel('고양이 직원 모집', () => h('div', {}, tabs(), h('div', { class: 'hire-list' }, STAFF.map((s) =>
    h('div', { class: 'hire-card' + (S.staff[s.id] ? ' owned' : '') },
      livePuppet(img[s.sprite + '_pup'], 130) || h('img', { src: img[s.sprite].src }), // 숨 쉬고 깜빡이는 직원
      h('b', {}, s.name), h('span', { class: 'role' }, s.role), h('p', {}, s.desc),
      S.staff[s.id] && h('p', { class: 'fx-line' }, R.staffEffect(S, s.id)),
      !S.staff[s.id]
        ? h('button', { class: 'btn', disabled: S.gold < s.cost, 'data-hire': s.id, onTap: () => G.hireStaff(s.id) }, '고용 ', coin(fmt(s.cost)))
        : S.staffLv[s.id] >= R.STAFF_MAX_LV ? h('div', { class: 'tag' }, 'Lv.MAX')
          : h('button', { class: 'btn', disabled: S.gold < R.staffLvCost(S, s), 'data-stafflv': s.id, onTap: () => G.levelUpStaff(s.id) },
            `Lv.${S.staffLv[s.id]} → ${S.staffLv[s.id] + 1} `, coin(fmt(R.staffLvCost(S, s)))),
    )))), 'narrow', { keep: true });
}

// ───────── 내 고양이 (육성) ─────────
export function openCatRoom() {
  closeLive();
  // 교감 화면 = 2D 퍼펫(손그림이 Live2D 처럼 움직인다, ui/cat25d.js). 털색은 같은 손그림을 다시 칠한다(game/art.js COAT_TINT)
  let cv3 = h('canvas', { class: 'cat-canvas3d' });
  let cv = h('canvas', { class: 'cat-canvas', width: 880, height: 1060, hidden: true });
  const drawCat = () => {
    const c = img.mycat, x = cv.getContext('2d');
    x.clearRect(0, 0, cv.width, cv.height);
    x.drawImage(c, 0, 0, c.width, c.height, 0, 0, cv.width, cv.width * c.height / c.width);
  };
  const tip = h('p', { class: 'cat-tip', role: 'status' }, '쓰다듬어 주세요');
  // 방마다 바닥에 놓는 가구만 고른다. 벽·바닥 경계와 발밑 깔개는 테마가 바뀌어도 고정한다.
  const roomBack = h('div', { class: 'room-back', 'aria-hidden': true });
  const themeOf = () => ROOM_THEMES.find((t) => t.id === S.cat.room && S.cat.level >= t.lv) || ROOM_THEMES[0];
  const drawRoom = () => {
    const t = themeOf();
    if (roomBack.dataset.theme === t.id) return;
    roomBack.dataset.theme = t.id;
    const dir = t.dir ? `assets/img/${t.dir}/` : STICKER_DIR;
    roomBack.replaceChildren(...t.floor.map((name) => h('img', {
      class: 'room-item', src: dir + name + '.webp', alt: '', draggable: false, 'data-sticker': name,
      onerror: (e) => e.target.remove(),
    })));
  };
  const stage = h('div', { class: 'cat-stage' }, roomBack, cv3, cv, tip);
  // 포즈 앨범: 열린 포즈를 톡 하면 무대 구석에 잠깐 띄운다
  const showPose = (ps) => {
    stage.querySelector('.pose-pop')?.remove();
    const el = h('img', { class: 'pose-pop', src: STICKER_DIR + ps.name + '.webp', alt: ps.label, 'data-sticker': ps.name });
    stage.append(el); setTimeout(() => el.remove(), 2400);
  };
  let cat3d = null, closed = false, purring = false;
  const onPurr25 = (lv) => {
    sfx.purr(lv);
    const now = lv > 0.45;
    if (now !== purring) { purring = now; tip.textContent = now ? '골골골…' : '쓰다듬어 주세요'; tip.classList.toggle('purr', now); }
  };
  const mount = () => { // 털색을 바꾸면 모델을 새로 올린다 (WebGL 캔버스도 새로)
    const coat = coatOf(S).id;
    cat3d?.dispose(); cat3d = null;
    const n3 = h('canvas', { class: 'cat-canvas3d' }), n2 = h('canvas', { class: 'cat-canvas', width: 880, height: 1060, hidden: true });
    cv3.replaceWith(n3); cv.replaceWith(n2); cv3 = n3; cv = n2; bindPet();
    stage.dataset.coat = coat; delete stage.dataset.mode;
    // 12-15: 교감 화면은 2D 퍼펫(Live2D 방식 — 숨쉬기 · 귀 쫑긋 · 눈 깜빡임 · 머리 기울임 · 골골 떨림)만 쓴다.
    //  3D 고양이(cat3d.js)는 마을을 걸어다니는 내 고양이로 옮겼다. 털색은 손그림을 다시 칠한 그림(art.js COAT_TINT)
    composeMyCat(S.cat.accessory, coat);
    cv3.hidden = true; cv.hidden = false;
    cat3d = createCat25D(cv, { onPurr: onPurr25 }); stage.dataset.mode = '2.5d'; window.__cat3d = cat3d;
  };
  let lastPet = 0, down = false;
  const pet = (e) => {
    const zone = cat3d ? cat3d.pet(e.clientX, e.clientY) : 'head';
    if (!zone) return;
    const now = performance.now();
    if (now - lastPet < 220) return;
    lastPet = now;
    const p = clientPoint(stage, e.clientX, e.clientY);
    G.petCat();
    // 친밀도 지급과 시각 반응을 분리한다. 일일 상한에 닿아도 쓰다듬기를 느낄 수 있다.
    const heart = h('img', { class: 'pet-heart', src: 'assets/img/pet/heart.webp', alt: '', draggable: false });
    heart.style.left = p.x * stage.offsetWidth + 'px';
    heart.style.top = p.y * stage.offsetHeight + 'px';
    stage.append(heart);
    setTimeout(() => heart.remove(), 800);
    if (!cat3d) sfx.tap();
    update();
  };
  const onUp = () => { down = false; cat3d?.release(); };
  function bindPet() {
    for (const c of [cv3, cv]) {
      c.addEventListener('pointerdown', (e) => { down = true; pet(e); });
      c.addEventListener('pointermove', (e) => {
        if (down || e.pointerType === 'mouse' && e.buttons) pet(e);
        else cat3d?.look(e.clientX, e.clientY);
      });
    }
  }
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  // 다섯 방 모두 스크롤 밖 같은 자리에 둔다. 정기 갱신 중에도 누른 버튼과 초점은 그대로 둔다.
  const rooms = h('div', { class: 'room-row', role: 'group', 'aria-label': '방 선택' }, ROOM_THEMES.map((t) =>
    h('button', {
      class: 'chip', 'data-room': t.id,
      onTap: () => {
        if (S.cat.level < t.lv || themeOf().id === t.id) return;
        S.cat.room = t.id; saveState(); sfx.tap(); refreshRooms();
      },
    }, h('span', {}, t.name), h('small', {}, `Lv.${t.lv}`))));
  function select(btn, on) {
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  function refreshRooms() {
    drawRoom();
    ROOM_THEMES.forEach((t, i) => {
      const btn = rooms.children[i];
      btn.disabled = S.cat.level < t.lv;
      btn.lastElementChild.hidden = !btn.disabled;
      select(btn, roomBack.dataset.theme === t.id);
    });
  }

  const name = h('h2');
  const badge = h('i', { class: 'mc-new' }, 'NEW');
  const nameRow = h('div', { class: 'cat-name' }, name,
    h('button', { class: 'mini', onTap: async () => {
      const n = await askName(S.cat.name);
      if (n) { S.cat.name = n; saveState(); update(); }
    } }, '이름 변경'),
    h('button', { class: 'mini mc-entry', id: 'btn-mycat-room', onTap: () => openMyCat({ onDone: (saved) => {
      if (saved) mount();
      update();
    } }) }, '나만의 고양이', badge));
  const coats = h('div', { class: 'coat-row', role: 'group', 'aria-label': '털색' }, COATS.map((co) =>
    h('button', {
      class: 'coat', 'data-coat': co.id, 'aria-label': co.name,
      onTap: () => {
        if (coatOf(S).id === co.id) return;
        S.cat.coat = co.id; saveState(); sfx.tap(); mount(); update();
      },
    }, h('img', { class: 'coat-pic', src: `assets/img/coats/coat_${co.id}.webp`, alt: '' }), h('span', {}, co.short))));
  const meter = (type) => h('div', { class: 'love ' + type }, h('b'), h('div', { class: 'bar' }, h('i')), h('span'));
  const love = meter('affection'), mood = meter('mood'), hearts = meter('hearts');
  const message = h('p', { class: 'fx-line' });
  const next = h('div', { class: 'next-lv' }, h('b'), h('span'));
  const overview = h('div', { class: 'cat-overview' }, nameRow, coats, love, mood, hearts, message, next);
  const poseCount = h('b');
  const poses = h('div', { class: 'poses' }, POSES.map((ps) =>
    h('button', { class: 'pose', 'data-pose': ps.name, onTap: () => {
      if ((S.stats.pets || 0) >= ps.pets) { sfx.tap(); showPose(ps); }
    } }, h('img', { src: STICKER_DIR + ps.name + '.webp', alt: ps.label, draggable: false }))));
  const treats = h('div', { class: 'row' }, TREATS.map((t) =>
    h('button', { class: 'btn treat', 'data-treat': t.id, onTap: () => {
      if (G.giveTreat(t)) { burst(); cat3d?.cheer(); update(); }
    } }, h('b', {}, t.name), h('span', {}, h('img', { src: 'assets/img/pet/heart.webp', alt: '호감도' }), '+' + t.love), coin(fmt(t.cost)))));
  const accessories = h('div', { class: 'row wrap' }, ACCESSORIES.map((a) =>
    h('button', { class: 'chip', 'data-acc': a.id, onTap: () => {
      S.cat.accessory = a.id; composeMyCat(a.id, coatOf(S).id);
      if (cat3d) cat3d.setAccessory(a.id); else drawCat();
      saveState(); update();
    } }, a.name, h('small', {}, a.iap ? a.from : `Lv.${a.needLv}`))));
  const snacks = h('div', {}, h('h3', {}, '간식 주기'), treats);
  const extras = h('div', {}, h('h3', {}, '꾸미기'), accessories);
  const side = h('div', { class: 'cat-side' }, overview, h('div', { class: 'pose-row' }, poseCount, poses));
  const setText = (el, str) => { if (el.textContent !== str) el.textContent = str; };
  function setMeter(el, label, ratio, value) {
    setText(el.firstElementChild, label);
    el.querySelector('i').style.width = (ratio * 100) + '%';
    setText(el.lastElementChild, value);
  }
  function updateGold() {
    TREATS.forEach((t, i) => { treats.children[i].disabled = S.gold < t.cost || S.cat.level >= R.CAT_MAX_LV; });
    update.gold = S.gold;
  }
  function update() {
    G.regenPetEnergy(); G.regenMood();
    const c = S.cat, need = R.loveNeed(c.level), max = c.level >= R.CAT_MAX_LV;
    const parts = usesParts(S);
    setText(name, c.name);
    if (S.mycat?.seen) badge.remove();
    if (parts) coats.remove();
    else if (!coats.parentElement) nameRow.after(coats);
    COATS.forEach((co, i) => select(coats.children[i], coatOf(S).id === co.id));
    setMeter(love, `호감도 Lv.${c.level}`, max ? 1 : c.love / need, max ? 'MAX' : `${c.love}/${need}`);
    setMeter(mood, '기분', c.mood / 100, R.moodLabel(c.mood) + (c.mood >= 70 ? ' · 팁 UP' : ''));
    setMeter(hearts, '하트', c.petEnergy / R.PET_ENERGY_MAX, `${c.petEnergy}/${R.PET_ENERGY_MAX}`);
    setText(message, c.petEnergy > 0 ? '쓰다듬으면 하트를 써서 호감도가 올라요' : '하트가 없어요. 손님이 다녀가면 하트를 받아요!');
    next.hidden = max;
    if (!max) {
      const acc = ACCESSORIES.find((a) => a.needLv === c.level + 1);
      setText(next.firstElementChild, `Lv.${c.level + 1} 달성 시`);
      setText(next.lastElementChild, `수익 +${c.level * 5}%` + (acc ? ` · ${acc.name} 꾸미기` : ''));
    }
    refreshRooms();
    const pets = S.stats.pets || 0;
    setText(poseCount, `포즈 앨범 ${POSES.filter((ps) => pets >= ps.pets).length}/${POSES.length}`);
    POSES.forEach((ps, i) => {
      const btn = poses.children[i];
      btn.classList.toggle('locked', pets < ps.pets);
      btn.title = pets >= ps.pets ? ps.label : `쓰다듬기 ${ps.pets}번`;
    });
    if (c.level < 2) snacks.remove();
    else if (!snacks.parentElement) side.append(snacks);
    if (c.level < 2 || parts) extras.remove();
    else if (!extras.parentElement) side.append(extras);
    ACCESSORIES.forEach((a, i) => {
      const btn = accessories.children[i];
      btn.disabled = !G.accessoryUnlocked(a);
      btn.lastElementChild.hidden = !btn.disabled;
      select(btn, c.accessory === a.id);
    });
    updateGold();
    update.level = c.level; update.energy = c.petEnergy; update.mood = c.mood; update.love = c.love;
  }
  const burst = () => {
    for (let i = 0; i < 6; i++) {
      const s = h('img', { class: 'pet-heart', src: 'assets/img/pet/heart.webp', alt: '', draggable: false });
      s.style.left = 120 + Math.random() * 200 + 'px';
      s.style.top = 150 + Math.random() * 200 + 'px';
      s.style.animationDelay = i * 60 + 'ms';
      stage.append(s);
      setTimeout(() => s.remove(), 1200);
    }
  };
  update();
  const el = h('div', { class: 'panel-wrap', onTap: closeLive },
    h('div', { class: 'panel cat-room', onTap: () => {} },
      h('button', { class: 'x', 'aria-label': '닫기', onTap: closeLive }, '×'), stage, side, rooms));
  $('#layer-pop').append(el);
  mount();
  live = {
    el,
    update: () => {
      const c = S.cat;
      if (c.level !== update.level || c.petEnergy !== update.energy || c.mood !== update.mood || c.love !== update.love) update();
      else if (S.gold !== update.gold) updateGold();
    },
    close: () => {
      closed = true;
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      cat3d?.dispose();
      sfx.purr(0);
    },
  };
}

export function askName(initial = '', ready) {
  return new Promise((resolve, reject) => {
    const input = h('input', { type: 'text', maxlength: 8, placeholder: '치즈', value: initial, id: 'name-input', 'aria-label': '고양이 이름' });
    let submitting = false;
    const done = async () => {
      if (submitting) return;
      submitting = true;
      const name = input.value.trim() || '치즈';
      if (ready) {
        const ok = el.querySelector('#name-ok');
        ok.disabled = true;
        ok.textContent = '문 여는 중…';
        input.blur();
        el.querySelectorAll('input, button').forEach(c => { c.disabled = true; });
        try { await ready; } catch (error) { el.remove(); reject(error); return; }
      }
      el.remove();
      resolve(name);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); });
    const el = modal(
      h('div', { class: 'profile-frame' }, cheesePose('wave', img.cheese?.src || 'assets/img/cats/cheese.png')),
      h('h2', {}, initial ? '새 이름을 지어 주세요' : '고양이의 이름을 지어 주세요'),
      input,
      h('button', { class: 'btn', id: 'name-ok', onTap: done }, '이 이름으로!'),
    );
    el.classList.add('name-dialog');
  });
}

// ───────── 포토카드 ─────────
function cardEl(card, got) {
  if (!got) return h('div', { class: 'card locked' }, h('b', {}, '?'), h('span', {}, card.hint));
  const d = new Date(got);
  return h('div', { class: 'card' },
    h('img', { class: 'c-cat', src: card.cat === 'cheese' ? img.cheese.src : img[card.cat].src }),
    h('img', { class: 'c-bread', src: img[card.bread].src }),
    h('b', {}, card.title),
    h('span', {}, `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`));
}

export function openCards(tab = 'cards') {
  const n = CARDS.filter((c) => S.cards[c.id]).length;
  checkStory(S);
  storyView = null; // 새 패널: 스크롤 상자가 바뀌니 앨범 칸도 새로
  const tabs = () => h('div', { class: 'tabs' },
    h('button', { class: 'chip' + (tab === 'cards' ? ' on' : ''), onTap: () => openCards('cards') }, `포토카드 ${n}/${CARDS.length}`),
    h('button', { class: 'chip' + (tab === 'dex' ? ' on' : ''), id: 'tab-dex', onTap: () => openCards('dex') }, `손님 도감 ${CUSTOMERS.filter((c) => S.dex[c.id]).length}/${CUSTOMERS.length}`),
    h('button', { class: 'chip' + (tab === 'photos' ? ' on' : ''), id: 'tab-photos', onTap: () => openCards('photos') }, `내 사진 ${S.photos.length}/${R.PHOTO_MAX}`),
    h('button', { class: 'chip' + (tab === 'story' ? ' on' : ''), id: 'tab-story', onTap: () => openCards('story') }, `이야기 ${storyCount(S)}/${STORY_ALL.length}`));
  panel('앨범', () => h('div', {}, tabs(),
    tab === 'cards'
      ? h('div', { class: 'card-grid' }, CARDS.map((c) => cardEl(c, S.cards[c.id])))
      : tab === 'dex' ? dexGrid()
      : tab === 'story' ? storyAlbum()
      : S.photos.length
        ? h('div', { class: 'photo-grid' }, S.photos.map((ph, i) => h('div', { class: 'photo' },
          h('img', { src: ph.d }),
          h('button', { class: 'mini', onTap: () => { S.photos.splice(i, 1); saveState(); live.update(); } }, '삭제'))))
        : emptyState('아직 사진이 없어요.\n사진 모드에서 우리 가게를 찍어 보세요!', { cls: 'photo-empty' },
          h('button', { class: 'btn', onTap: startPhoto }, '사진 찍으러 가기'))), 'album-panel', { keep: true });
}

// 이야기 앨범(GPT 4–21차 장면 · 카드 · 스티커 시트): 열린 것은 그림 · 제목, 아직이면 ? 와 조건(그림은 안 불러온다).
// 패널은 300ms 마다 다시 그리므로 앨범 칸은 열린 수가 같으면 그대로 다시 쓴다(그림을 새로 만들지 않게).
// 그림은 패널 스크롤 안에서 보일 즈음(위아래 한 화면 반)에만 불러온다 — loading=lazy 는 스크롤 상자 안에서 다 불러 버린다.
let storyView = null; // { key, el }
function storyAlbum() {
  const key = storyCount(S);
  if (storyView?.key === key) return storyView.el;
  const el = h('div', { class: 'story', 'data-key': `story-${key}` }, // 이야기 수가 바뀌면 새 칸(지연 로딩 그림은 새 노드에서 다시 본다)
    h('div', { class: 'story-head' }, h('img', { src: STORY_COVER, alt: '' }), h('p', {}, '손님을 맞이하고 계절을 보내면\n치즈의 이야기가 한 장씩 채워져요')),
    STORY_SECTIONS.map((sec) => h('section', { class: 'story-sec', 'data-sec': sec.id },
      h('h3', {}, `${sec.title} ${sec.items.filter((it) => storyOpen(S, it)).length}/${sec.items.length}`),
      h('div', { class: `story-grid k-${sec.id}` }, sec.items.map((it) => storyOpen(S, it)
        ? h('button', { class: 'story-it', 'data-story': it.id, onTap: () => openStory(it) }, h('img', { 'data-src': it.src, alt: '', decoding: 'async', onerror: noStoryArt }), h('b', {}, it.title))
        : h('div', { class: 'story-it off', 'data-story': it.id }, h('i', {}, '?'), h('small', {}, it.hint)))))));
  storyView = { key, el };
  setTimeout(() => watchStoryArt(el), 0); // 패널에 붙은 뒤 스크롤 상자를 찾는다
  return el;
}

function watchStoryArt(el) {
  const imgs = [...el.querySelectorAll('img[data-src]')];
  const show = (im) => { im.src = im.dataset.src; im.removeAttribute('data-src'); };
  const root = el.closest('.panel-body');
  if (!root || !('IntersectionObserver' in window)) return imgs.forEach(show);
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } }),
    { root, rootMargin: `${Math.round(root.clientHeight * 1.5)}px 0px` });
  imgs.forEach((im) => io.observe(im));
}

// 앨범 그림은 AVIF(용량 절반) — 못 읽는 옛 WebView 에서는 깨진 그림 대신 빈 칸
function noStoryArt() { this.removeAttribute('src'); this.classList.add('noart'); }

function openStory(it) {
  sfx.pop();
  const el = modal(h('h2', {}, it.title), h('img', { class: `story-big ${it.kind}`, src: it.src, alt: it.title, onerror: noStoryArt }),
    h('button', { class: 'btn', id: 'story-ok', onTap: () => el.remove() }, '닫기'));
  el.classList.add('story-view');
}

/** 고양이의 '놀자' 말풍선을 탭: 행동력을 쓰고 미니게임 한 판을 바로 시작 */
export function playBubble() {
  if (!Meta.useEnergy(MINI_COST)) return toast('행동력이 부족해요');
  const g = MINIGAMES[Math.floor(Math.random() * MINIGAMES.length)];
  sfx.pop(); playMini(g.id);
}

// 손님 도감: 만난 손님은 그림 · 이름 · 횟수, 아직이면 실루엣과 조건. 비밀 고양이는 ??? 와 귀띔만.
function dexGrid() {
  const src = (c) => { const im = img[c.id].rig?.src || img[c.id]; return im.toDataURL ? im.toDataURL() : im.src; };
  return h('div', { class: 'dex-grid' }, CUSTOMERS.map((c) => {
    const n = S.dex[c.id] || 0;
    return h('div', { class: 'dex' + (n ? '' : ' off') + (c.secret ? ' secret' : ''), 'data-dex': c.id },
      h('img', { src: src(c) }),
      h('b', {}, n || !c.secret ? c.name : '???'),
      h('small', {}, n ? `${n}번 다녀갔어요` : c.hint),
      c.secret && h('i', { class: 'tag' }, '비밀'));
  }));
}

function showCardGet(card) {
  sfx.ding();
  const el = modal(
    h('h2', {}, '포토카드 획득!'),
    h('div', { class: 'card-big' }, cardEl(card, S.cards[card.id])),
    h('button', { class: 'btn', onTap: () => el.remove() }, '좋아요'),
  );
  el.classList.add('card-get');
}

// ───────── 상점 (인앱결제 자리) / 설정 ─────────
export function openSettings() {
  const toggle = (id, label, value, change) => h('button', {
    class: 'setting-switch', id, role: 'switch', 'aria-checked': String(value),
    onTap: () => { change(); saveState(); live.update(); },
  }, label, h('i', { 'aria-hidden': 'true' }));
  panel('설정', () => h('div', { class: 'settings' },
    h('div', { class: 'setting-options' },
      toggle('set-sound', '효과음', S.settings.sound, () => { S.settings.sound = !S.settings.sound; }),
      toggle('set-clock', '실제 시간에 맞춘 낮밤', S.settings.clock === 'real', () => { S.settings.clock = S.settings.clock === 'real' ? 'game' : 'real'; })),
    h('small', {}, S.settings.clock === 'real' ? '기기의 시간을 따라가요' : '게임 속 하루는 10분이에요'),
    accountRow(),
    h('div', { class: 'row' },
      h('button', { class: 'btn', id: 'btn-howto', onTap: () => openHowTo() }, '게임 방법'),
      h('button', { class: 'btn ghost', onTap: async () => {
        if (await confirmDialog('정말 처음부터 다시 시작할까요?\n모든 진행 상황이 사라져요.')) { resetState(); location.reload(); }
      } }, '데이터 초기화')),
    h('p', { class: 'fx-line' }, `v${APP_VERSION} · 손님 ${fmt(S.stats.visits)}마리 · 번 골드 ${fmt(S.stats.earned)}`),
  ), 'settings-panel', { keep: true });
}

/** 게임 방법(GPT 3차 튜토리얼 3컷): 설정에서 연다 */
export function openHowTo() {
  const el = modal(h('h2', {}, '게임 방법'), howToStrip(),
    h('p', { class: 'modal-msg' }, '가게를 넓히고, 고양이와 교감해 호감도를 올려요'),
    h('button', { id: 'howto-ok', 'aria-label': '게임 방법 닫기', onTap: () => el.remove() }));
  el.classList.add('guide-dialog');
  return el;
}

// ───────── 오프라인 보상 ─────────
export function offlineCleanNote(clean) {
  if (!Number.isFinite(clean)) return cleanLabel(clean);
  if (clean >= 70) return '가게가 깨끗했어요';
  if (clean >= 30) return '먼지가 조금 쌓였어요';
  return '먼지가 많이 쌓였어요';
}

export function showOffline(reward) {
  if (reward !== S.pendingAway || reward.sec < I.OFFLINE_POPUP_SEC || $('#offline-claim')) return;
  const { gold, sec, visits = 0, love = 0, clean, ratePerTick } = reward;
  const hrs = Math.floor(sec / 3600), min = Math.floor((sec % 3600) / 60);
  const give = (mult) => {
    if (!claimAway(S, reward, mult)) return;
    saveState(); sfx.coin(); el.remove();
    toast(`${fmt(gold * mult)} 골드를 받았어요!`);
  };
  const el = modal(
    h('h2', {}, '다녀오셨어요!'),
    h('div', { class: 'away-summary' },
      h('p', { class: 'away-time' }, `${hrs ? hrs + '시간 ' : ''}${min}분`),
      h('div', { class: 'away-stats' },
        h('span', {}, '손님', h('b', {}, `${fmt(visits)}마리`)),
        h('span', {}, '골드', h('b', {}, fmt(gold))),
        h('span', {}, '호감도', h('b', {}, `+${love}`)))),
    h('div', { class: 'offline-lines' },
      cheesePose('run', img.cheese.src),
      h('span', {}, `${I.TICK_SEC}초마다 ${ratePerTick.toFixed(1)}코인 · ${offlineCleanNote(clean)} · 최대 ${R.OFFLINE_MAX_SEC / 3600}시간`),
      clean < 30 ? h('span', { class: 'dim' }, '바닥 먼지를 톡 누르면 치워져요') :
        !S.tower && h('span', { class: 'dim' }, '캣타워가 있으면 호감도도 올라요')),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', id: 'offline-claim', onTap: () => give(1) }, '받기'),
      h('button', { class: 'btn', id: 'offline-double', onTap: async () => { if (await showRewarded('offline_double')) give(2); } },
        owns('removeAds') ? '2배로 받기' : '광고 보고 2배')),
  );
  el.classList.add('offline-dialog');
}
