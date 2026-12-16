// HUD, 말풍선 팝오버, 패널(직원 모집/내 고양이/포토카드/상점/설정), 토스트.
// 메뉴는 최소한으로: 대부분의 조작은 씬의 오브젝트를 직접 탭해서 시작한다.
import { S, saveState, resetState } from '../core/state.js';
import { on } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import * as R from '../core/rules.js';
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
import { h, $, coin } from './dom.js';
import { enterPhoto } from './photo.js';
import { COATS, coatOf } from '../data/coats.js';
import { createCat25D } from './cat25d.js';
import * as Meta from '../game/meta.js';
import { APP_VERSION } from '../game/online.js';
import { openTown, openTownDecoShop } from './town.js';
import { ROOM_THEMES, POSES } from '../data/stickers.js';
import { STICKER_DIR } from '../game/stickers.js';
import { UNLOCK_AT } from '../data/goals.js';
import { openShop, openExpand, openEvents, openMini, openHelpers } from './meta_ui.js';
import { openMyCat } from './mycat_ui.js';
import { usesParts } from '../data/mycat.js';
export { openShop, openExpand, openEvents, openMini };
import { openSocial, openLogin, maybeNudgeLogin, accountRow } from './social_ui.js';
export { openSocial, openLogin, maybeNudgeLogin };
import { dayState } from '../game/daynight.js';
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
  const msg = toastQ.shift();
  if (msg == null) return;
  const box = $('#toasts');
  if (!box) return;
  toastOn = h('div', { class: 'toast' }, msg);
  box.replaceChildren(toastOn);
  const el = toastOn;
  setTimeout(() => { el.remove(); if (toastOn === el) nextToast(); }, TOAST_MS);
}
export function toast(msg) {
  if (toastOn?.textContent === msg || toastQ.includes(msg)) return;
  toastQ.push(msg);
  while (toastQ.length > TOAST_MAX) toastQ.shift();
  if (!toastOn) nextToast();
}
/** 테스트용: 지금 보이는 알림 · 기다리는 알림 수 */
export const toastState = () => ({ shown: toastOn ? 1 : 0, queued: toastQ.length });

// ───────── HUD ─────────
// fit()이 적용한 배율을 되돌려 44 CSS px를 확보한다. 사진 모드도 같은 스테이지 안에 있다.
function fitHud() {
  const tap = Math.ceil(44 * VIEW.w / innerWidth);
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
  const columns = Math.ceil(rows / limit);
  menu.style.display = columns > 1 ? 'grid' : '';
  menu.style.gridTemplateRows = columns > 1 ? `repeat(${Math.ceil(rows / columns)}, max-content)` : '';
  for (const btn of hud.querySelectorAll('button')) btn.style.minHeight = 'var(--min-tap)';
  $('#btn-menu').style.minWidth = 'var(--min-tap)';
}

export function initHud() {
  // HUD 는 골드(+젤리)와 메뉴 버튼 하나, 그리고 아래의 "지금 할 일" 한 줄뿐이다.
  // 메뉴 항목은 목표를 진행하면서 하나씩 열린다 (data/goals.js 의 UNLOCK_AT).
  const item = (id, label, fn, key) => h('button', { class: 'hud-btn', id, 'data-unlock': key || '', onTap: () => { $('#hud-menu').hidden = true; fn(); } }, menuIcon(id), label, id === 'btn-events' && h('i', { class: 'dot', id: 'dot-events', hidden: true }));
  $('#hud').append(
    h('div', { class: 'hud-left' },
      // 골드 알약을 누르면 반자동 수입 창(간격 · 금액 · 가게 단계별 증가). 알약 밑 막대 = 다음 수입까지 남은 시간(8초)
      h('button', { class: 'pill tap gold', id: 'hud-gold-pill', 'aria-label': '반자동 수입 보기', onTap: () => openIncome() }, h('i', { class: 'coin' }), h('b', { id: 'hud-gold' }, '0'), h('small', { class: 'rate', id: 'hud-rate' }), h('i', { class: 'tick', id: 'hud-tick' })),
      h('button', { class: 'pill tap', id: 'hud-gems-pill', hidden: true, onTap: () => openShop('gems') }, h('i', { class: 'gem' }), h('b', { id: 'hud-gems' }, '0')),
    ),
    h('div', { class: 'hud-right' },
      // 가게 확장은 따로 버튼(문 OPEN 은 마을로 나간다)
      h('button', { class: 'hud-round label expand', id: 'btn-expand-quick', 'aria-label': '가게 확장', onTap: () => { sfx.tap(); openExpand(); } }, '확장'),
      h('button', { class: 'hud-round', id: 'btn-menu', onTap: () => { $('#hud-menu').hidden = !$('#hud-menu').hidden; sfx.tap(); } }, h('i', { class: 'burger' }), h('i', { class: 'dot', id: 'dot-menu', hidden: true })),
      h('div', { class: 'hud-menu', id: 'hud-menu', hidden: true, style: { gridAutoFlow: 'column', justifyItems: 'end' } },
        item('btn-town', '마을', () => openTown('menu')),
        item('btn-decor', '꾸미기', () => openDecor()),
        item('btn-photo', '사진', startPhoto),
        item('btn-mycat', '내 고양이 자랑', () => openMyCat()), // 나만의 고양이 만들기 · 자랑 카드(ui/mycat_ui.js)
        item('btn-cards', '앨범', () => openCards()),
        item('btn-shop', '상점', () => openShop(), 'shop'),
        item('btn-deco-shop', '마을 꾸미기', () => openTownDecoShop(), 'shop'), // 마을 꾸미기 상점(#104) — 산 장식을 바로 마을에 놓는다
        item('btn-events', '선물', () => openEvents(), 'events'),
        item('btn-mini', '놀이', () => openMini(), 'mini'),
        item('btn-social', '이웃', () => openSocial(), 'social'),
        item('btn-expand', '가게 확장', () => openExpand(), 'expand'),
        item('btn-helpers', '알바생', () => openHire('helpers'), 'helpers'),
        item('btn-settings', '설정', openSettings)),
    ),
    // 지금 할 일 (목표)
    h('button', { class: 'goal', id: 'goal', onTap: () => {
      const r = Meta.claimGoal();
      if (!r) return;
      const el = $('#goal'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
      const opened = Object.entries(UNLOCK_AT).filter(([, at]) => at === S.goal.i).map(([k]) => ({ shop: '상점', events: '선물', mini: '놀이', social: '이웃', expand: '가게 확장', helpers: '알바생' }[k]));
      if (opened.length) toast(`메뉴에 '${opened.join(' · ')}'이(가) 열렸어요`);
      lastHud = '';
    } }, h('span', { class: 'goal-tag' }, '할 일'), h('b', { id: 'goal-text' }), h('div', { class: 'bar' }, h('i', { id: 'goal-bar' })), h('small', { id: 'goal-num' }), h('span', { class: 'reward', id: 'goal-reward' })),
  );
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
  on('catLevel', (lv, acc) => { if (acc) composeMyCat(acc.id); toast(`${S.cat.name}의 호감도가 Lv.${lv}! ${acc ? `'${acc.name}' 해금!` : '판매가 +5%'}`); });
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
  setInterval(() => live?.update?.(), 300);
}

let lastHud = '', hudTick = -1, menuGoal = -1;
export function updateHud() {
  Meta.tickMeta();
  // '할 일' 바는 위쪽 가운데에 있어 장면(고양이 · 이름표)을 가리지 않는다 (VIEW.goal = null)
  const claim = S.goal.i >= UNLOCK_AT.events && Meta.hasClaimable();
  const g = Meta.goalState();
  const rate = I.coinsPerTick(S);
  const tick = Math.round(I.tickProgress(S) * 100); // 매 프레임: 막대 너비만(값이 바뀔 때만 쓴다)
  if (tick !== hudTick) { hudTick = tick; $('#hud-tick').style.width = tick + '%'; }
  const key = `${Math.floor(S.gold)}|${S.gems}|${claim}|${R.boosted(S)}|${S.goal.i}|${g.now}|${rate.toFixed(1)}`;
  if (key === lastHud) return;
  lastHud = key;
  $('#hud-rate').textContent = `+${rate < 10 ? rate.toFixed(1) : fmt(rate)}/${I.TICK_SEC}초`;
  $('#hud-gold').textContent = fmt(S.gold);
  $('#hud-gems').textContent = fmt(S.gems);
  $('#hud-gems-pill').hidden = !(S.gems > 0);
  $('#dot-events').hidden = !claim;
  $('#dot-menu').hidden = !claim;
  $('#hud-gold').parentElement.classList.toggle('boost', R.boosted(S));
  if (menuGoal !== S.goal.i) {
    menuGoal = S.goal.i;
    document.querySelectorAll('#hud-menu [data-unlock]').forEach((el) => {
      const key = el.dataset.unlock;
      el.hidden = !!key && menuGoal < UNLOCK_AT[key];
    });
    fitHud();
  }
  // 지금 할 일
  const el = $('#goal');
  el.classList.toggle('done', g.done);
  $('#goal-text').textContent = g.done ? '완료! 톡해서 보상 받기' : g.def.text;
  $('#goal-bar').style.width = (g.now / g.def.goal) * 100 + '%';
  $('#goal-num').textContent = g.def.goal > 1 ? `${g.now}/${g.def.goal}` : '';
  $('#goal-reward').replaceChildren(...[g.def.reward.gold && coin(fmt(g.def.reward.gold)), g.def.reward.gems && h('span', { class: 'cost' }, h('i', { class: 'gem' }), g.def.reward.gems)].filter(Boolean));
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
  const w = el.offsetWidth, ht = el.offsetHeight;
  el.style.left = Math.max(12, Math.min(W - w - 12, x - w / 2)) + 'px';
  el.style.top = Math.max(70, Math.min(H - ht - 12, y)) + 'px';
  live = { el, update };
}

export function panel(title, build, cls = '') {
  closeLive();
  const body = h('div', { class: 'panel-body' });
  const el = h('div', { class: 'panel-wrap', onTap: closeLive },
    h('div', { class: 'panel ' + cls, onTap: () => {} },
      h('div', { class: 'panel-head' }, h('h2', {}, title), h('button', { class: 'x', onTap: closeLive }, '×')),
      body));
  const update = () => body.replaceChildren(build());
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
      capped ? h('button', { class: 'btn', onTap: () => openExpand() }, '가게를 넓혀야 해요')
        : !max && h('button', { class: 'btn', disabled: S.gold < cost, 'data-upgrade': st, onTap: () => G.upgradeStation(st) }, '업그레이드 ', coin(fmt(cost))),
    );
  });
}

// ───────── 꾸미기 ─────────
const SLOT_NAMES = { plant: '화분', rug: '러그', frame: '액자', menu: '메뉴판', cushion: '방석', vase: '꽃병', garland: '가랜드', lamp: '조명' };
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
    S.goal.i >= UNLOCK_AT.expand && R.nextShop(S) && h('button', { class: 'btn', id: 'income-expand', onTap: () => openExpand() }, '가게 확장 보기')), 'narrow');
}
export function openDecor(focus) {
  panel('가게 꾸미기', () => h('div', {},
    incomeLines(),
    h('div', { class: 'decor-list' }, DECOR_SLOTS.map((slot) => {
      const items = DECOR.filter((d) => d.slot === slot);
      const nextD = items.find((d) => !S.decor[d.id]), have = items.filter((d) => S.decor[d.id]).pop();
      const show = nextD || have;
      return h('div', { class: 'decor-card' + (focus === slot ? ' focus' : '') + (!nextD ? ' owned' : ''), 'data-slot': slot },
        h('small', {}, SLOT_NAMES[slot]),
        h('b', {}, show.name),
        h('span', { class: 'bonus' }, show.bonus ? `수익 +${Math.round(show.bonus * 100)}%` : '꾸미기'),
        have && nextD && h('em', {}, `지금: ${have.name}`),
        !nextD ? h('div', { class: 'tag' }, '놓았어요')
          : nextD.gems ? h('button', { class: 'btn', 'data-decor': nextD.id, onTap: () => G.buyDecor(nextD.id, Meta.spendGems) }, h('i', { class: 'gem' }), ` ${nextD.gems}`)
            : h('button', { class: 'btn', 'data-decor': nextD.id, disabled: S.gold < nextD.cost, onTap: () => G.buyDecor(nextD.id) }, have ? '바꾸기 ' : '놓기 ', coin(fmt(nextD.cost))));
    })),
  ));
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
  const tabs = h('div', { class: 'tabs' },
    h('button', { class: 'chip' + (tab === 'staff' ? ' on' : ''), onTap: () => openHire('staff') }, '정직원'),
    h('button', { class: 'chip' + (tab === 'helpers' ? ' on' : ''), id: 'tab-helpers', onTap: () => openHire('helpers') }, '아르바이트생'));
  if (tab === 'helpers') return openHelpers(tabs);
  panel('고양이 직원 모집', () => h('div', {}, tabs, h('div', { class: 'hire-list' }, STAFF.map((s) =>
    h('div', { class: 'hire-card' + (S.staff[s.id] ? ' owned' : '') },
      livePuppet(img[s.sprite + '_pup'], 130) || h('img', { src: img[s.sprite].src }), // 숨 쉬고 깜빡이는 직원
      h('b', {}, s.name), h('span', { class: 'role' }, s.role), h('p', {}, s.desc),
      S.staff[s.id] && h('p', { class: 'fx-line' }, R.staffEffect(S, s.id)),
      !S.staff[s.id]
        ? h('button', { class: 'btn', disabled: S.gold < s.cost, 'data-hire': s.id, onTap: () => G.hireStaff(s.id) }, '고용 ', coin(fmt(s.cost)))
        : S.staffLv[s.id] >= R.STAFF_MAX_LV ? h('div', { class: 'tag' }, 'Lv.MAX')
          : h('button', { class: 'btn', disabled: S.gold < R.staffLvCost(S, s), 'data-stafflv': s.id, onTap: () => G.levelUpStaff(s.id) },
            `Lv.${S.staffLv[s.id]} → ${S.staffLv[s.id] + 1} `, coin(fmt(R.staffLvCost(S, s)))),
    )))), 'narrow');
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
  const tip = h('p', { class: 'cat-tip' }, '쓰다듬어 주세요');
  // 교감 방 테마(파스텔 스티커 131 · 149 · 157 · 184): 3D 고양이 뒤 무대에 가구 그림. 호감도 단계로 열리고 고른 것은 S.cat.room
  const roomBack = h('div', { class: 'room-back' });
  const themeOf = () => ROOM_THEMES.find((t) => t.id === S.cat.room && S.cat.level >= t.lv) || ROOM_THEMES[0];
  const drawRoom = () => {
    const t = themeOf();
    roomBack.dataset.theme = t.id;
    roomBack.replaceChildren(...t.items.map((it) => h('img', { class: 'room-item', src: (t.dir ? `assets/img/${t.dir}/` : STICKER_DIR) + it.name + '.webp', alt: '', draggable: false, 'data-sticker': it.name,
      style: { left: it.x * 100 + '%', top: it.y * 100 + '%', height: it.h * 100 + '%' }, onerror: (e) => e.target.remove() })));
  };
  drawRoom();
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
    if (now !== purring) { purring = now; tip.textContent = now ? '골골골… ♪' : '쓰다듬어 주세요'; tip.classList.toggle('purr', now); }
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
    const r = stage.getBoundingClientRect(), k = stage.offsetWidth / r.width;
    const heart = h('span', { class: 'pet-heart' }, G.petCat() ? '♥' : '…');
    heart.style.left = (e.clientX - r.left) * k + 'px';
    heart.style.top = (e.clientY - r.top) * k + 'px';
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

  const side = h('div', { class: 'cat-side' });
  const update = () => {
    G.regenPetEnergy(); G.regenMood();
    const c = S.cat, need = R.loveNeed(c.level), max = c.level >= R.CAT_MAX_LV;
    const nextAcc = ACCESSORIES.find((a) => a.needLv === c.level + 1);
    side.replaceChildren(...[
      h('div', { class: 'cat-name' }, h('h2', {}, c.name),
        h('button', { class: 'mini', onTap: async () => { const n = await askName(c.name); if (n) { c.name = n; saveState(); update(); } } }, '이름 변경'),
        h('button', { class: 'mini mc-entry', id: 'btn-mycat-room', onTap: () => openMyCat({ onDone: (saved) => { if (saved) { composeMyCat(c.accessory, coatOf(S).id); mount(); } update(); } }) },
          '나만의 고양이', !S.mycat?.seen && h('i', { class: 'mc-new' }, 'NEW'))),
      // 털색: 언제든 무료로 바꿀 수 있다 (내 고양이의 모습이라 잠그지 않는다)
      // 파츠로 만든 고양이를 쓰는 중이면 털색 · 꾸미기는 '나만의 고양이'에서 고른다
      !usesParts(S) && h('div', { class: 'coat-row' }, h('b', {}, '털색'), COATS.map((co) =>
        h('button', {
          class: 'coat' + (coatOf(S).id === co.id ? ' on' : ''), 'data-coat': co.id, 'aria-label': co.name,
          onTap: () => { if (coatOf(S).id === co.id) return; c.coat = co.id; saveState(); sfx.tap(); mount(); update(); },
        }, h('img', { class: 'coat-pic', src: `assets/img/coats/coat_${co.id}.webp`, alt: '' }), h('span', {}, co.short)))), // 털색 손그림(몸통 색 시트)
      h('div', { class: 'love' },
        h('b', {}, `호감도 Lv.${c.level}`),
        h('div', { class: 'bar' }, h('i', { style: { width: (max ? 100 : (c.love / need) * 100) + '%' } })),
        h('span', {}, max ? 'MAX' : `${c.love}/${need}`)),
      // 기분: 쓰다듬을수록 좋아진다. 좋으면 팁 확률이 오르고 비밀 손님도 찾아온다
      h('div', { class: 'love mood' },
        h('b', {}, '기분'),
        h('div', { class: 'bar' }, h('i', { style: { width: c.mood + '%' } })),
        h('span', {}, R.moodLabel(c.mood) + (c.mood >= 70 ? ' · 팁 UP' : ''))),
      h('div', { class: 'love hearts' },
        h('b', {}, '하트'),
        h('div', { class: 'bar' }, h('i', { style: { width: (c.petEnergy / R.PET_ENERGY_MAX) * 100 + '%' } })),
        h('span', {}, `${c.petEnergy}/${R.PET_ENERGY_MAX}`)),
      h('p', { class: 'fx-line' }, c.petEnergy > 0 ? '쓰다듬으면 하트를 써서 호감도가 올라요' : '하트가 없어요. 손님이 다녀가면 하트를 받아요!'),
      // 다음 레벨에 무엇을 얻는지 한 줄로: 교감의 보상이 보이게
      !max && h('div', { class: 'next-lv' }, h('b', {}, `Lv.${c.level + 1} 달성 시`),
        h('span', {}, `수익 +${c.level * 5}%` + (nextAcc ? ` · ${nextAcc.name} 꾸미기` : ''))),
      // 간식 · 꾸미기는 처음에는 숨겨 두고, 호감도 Lv.2 부터 보여 준다
      h('div', { class: 'room-row' }, h('b', {}, '방'), ROOM_THEMES.map((t) => h('button', {
        class: 'chip' + (themeOf().id === t.id ? ' on' : ''), disabled: c.level < t.lv, 'data-room': t.id,
        onTap: () => { c.room = t.id; saveState(); sfx.tap(); drawRoom(); update(); },
      }, t.name, c.level < t.lv && h('small', {}, `Lv.${t.lv}`)))),
      h('div', { class: 'pose-row' }, h('b', {}, `포즈 앨범 ${POSES.filter((ps) => (S.stats.pets || 0) >= ps.pets).length}/${POSES.length}`),
        h('div', { class: 'poses' }, POSES.map((ps) => {
          const ok = (S.stats.pets || 0) >= ps.pets;
          return h('button', { class: 'pose' + (ok ? '' : ' locked'), 'data-pose': ps.name, title: ok ? ps.label : `쓰다듬기 ${ps.pets}번`, onTap: () => ok && (sfx.tap(), showPose(ps)) },
            h('img', { src: STICKER_DIR + ps.name + '.webp', alt: ps.label, draggable: false }));
        }))),
      c.level >= 2 && h('h3', {}, '간식 주기'),
      c.level >= 2 && h('div', { class: 'row' }, TREATS.map((t) =>
        h('button', { class: 'btn treat', disabled: S.gold < t.cost || max, 'data-treat': t.id, onTap: () => { if (G.giveTreat(t)) { burst(); cat3d?.cheer(); update(); } } },
          h('b', {}, t.name), h('span', {}, `♥+${t.love}`), coin(fmt(t.cost))))),
      c.level >= 2 && !usesParts(S) && h('h3', {}, '꾸미기'),
      c.level >= 2 && !usesParts(S) && h('div', { class: 'row wrap' }, ACCESSORIES.map((a) => {
        const ok = G.accessoryUnlocked(a);
        return h('button', {
          class: 'chip' + (c.accessory === a.id ? ' on' : ''), disabled: !ok, 'data-acc': a.id,
          onTap: () => { c.accessory = a.id; composeMyCat(a.id, coatOf(S).id); cat3d ? cat3d.setAccessory(a.id) : drawCat(); saveState(); update(); },
        }, a.name, !ok && h('small', {}, a.iap ? a.from : `Lv.${a.needLv}`));
      })),
    ].filter(Boolean)); // 조건부 항목의 false 가 글자로 찍히지 않게
  };
  const burst = () => {
    for (let i = 0; i < 6; i++) {
      const s = h('span', { class: 'pet-heart' }, '♥');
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
      h('button', { class: 'x', onTap: closeLive }, '×'), stage, side));
  $('#layer-pop').append(el);
  mount();
  live = {
    el,
    update: () => { if (S.gold !== update.g) { update.g = S.gold; update(); } },
    close: () => {
      closed = true;
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      cat3d?.dispose();
      sfx.purr(0);
    },
  };
}

export function askName(initial = '') {
  return new Promise((resolve) => {
    const input = h('input', { type: 'text', maxlength: 8, placeholder: '치즈', value: initial, id: 'name-input' });
    const done = () => {
      const name = input.value.trim() || '치즈';
      el.remove();
      resolve(name);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); });
    const el = modal(
      cheesePose('wave', img.cheese.src),
      h('h2', {}, initial ? '새 이름을 지어 주세요' : '고양이의 이름을 지어 주세요'),
      input,
      h('button', { class: 'btn', id: 'name-ok', onTap: done }, '이 이름으로!'),
    );
  });
}

// ───────── 포토카드 ─────────
function cardEl(card, got) {
  if (!got) return h('div', { class: 'card locked' }, h('b', {}, '?'), h('span', {}, card.hint));
  const d = new Date(got);
  return h('div', { class: 'card', style: { background: `linear-gradient(160deg, ${card.bg[0]}, ${card.bg[1]})` } },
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
          h('button', { class: 'btn', onTap: startPhoto }, '사진 찍으러 가기'))));
}

// 이야기 앨범(GPT 4–21차 장면 · 카드 · 스티커 시트): 열린 것은 그림 · 제목, 아직이면 ? 와 조건(그림은 안 불러온다).
// 패널은 300ms 마다 다시 그리므로 앨범 칸은 열린 수가 같으면 그대로 다시 쓴다(그림을 새로 만들지 않게).
// 그림은 패널 스크롤 안에서 보일 즈음(위아래 한 화면 반)에만 불러온다 — loading=lazy 는 스크롤 상자 안에서 다 불러 버린다.
let storyView = null; // { key, el }
function storyAlbum() {
  const key = storyCount(S);
  if (storyView?.key === key) return storyView.el;
  const el = h('div', { class: 'story' },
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
  panel('설정', () => h('div', { class: 'settings' },
    h('div', { class: 'set-head' }, h('img', { src: 'assets/img/logo/logo_horizontal.webp', alt: '치즈냥 베이커리' }), h('small', {}, `v${APP_VERSION}`)),
    accountRow(),
    h('button', { class: 'btn ghost', onTap: () => { S.settings.sound = !S.settings.sound; saveState(); live.update(); } }, `효과음: ${S.settings.sound ? '켜짐' : '꺼짐'}`),
    h('button', { class: 'btn ghost', id: 'set-clock', onTap: () => { S.settings.clock = S.settings.clock === 'real' ? 'game' : 'real'; saveState(); live.update(); } },
      `낮밤: ${S.settings.clock === 'real' ? '실제 시간' : '게임 시간 (하루 10분)'}`),
    h('button', { class: 'btn ghost', id: 'btn-howto', onTap: () => openHowTo() }, '게임 방법'),
    h('button', { class: 'btn ghost', onTap: async () => {
      if (await confirmDialog('정말 처음부터 다시 시작할까요?\n모든 진행 상황이 사라져요.')) { resetState(); location.reload(); }
    } }, '데이터 초기화'),
    h('p', { class: 'fx-line' }, `손님 ${fmt(S.stats.visits)}마리 · 번 골드 ${fmt(S.stats.earned)}`),
  ), 'narrow');
}

/** 게임 방법(GPT 3차 튜토리얼 3컷): 설정에서 연다 */
export function openHowTo() {
  const el = modal(h('h2', {}, '게임 방법'), howToStrip(),
    h('p', { class: 'modal-msg' }, '손님이 많아지면 가게를 넓히고, 고양이와 교감해 호감도를 올려요'),
    h('button', { class: 'btn', id: 'howto-ok', onTap: () => el.remove() }, '알겠어요!'));
  return el;
}

// ───────── 오프라인 보상 ─────────
/** 자리 비운 동안의 가게 상태 한 줄. 숫자('평균 청결도 0')는 오류처럼 읽혀서(12-16 QA) 말로 바꾸고, 지저분했으면 치우는 법을 알려 준다 */
export function offlineCleanNote(clean) {
  if (!Number.isFinite(clean) || clean >= 70) return '가게가 깨끗했어요';
  if (clean >= 30) return '먼지가 조금 쌓였어요';
  return '먼지가 많이 쌓였어요';
}

export function showOffline({ gold, sec, visits = 0, love = 0, clean = 100 }) {
  if (!Number.isFinite(clean)) clean = 100;
  const hrs = Math.floor(sec / 3600), min = Math.floor((sec % 3600) / 60);
  const give = (mult) => {
    S.gold += gold * mult; S.stats.earned += gold * mult;
    saveState(); sfx.coin(); el.remove();
    toast(`${fmt(gold * mult)} 골드를 받았어요!`);
  };
  const el = modal(
    cheesePose('run', img.cheese.src),
    h('h2', {}, '다녀오셨어요!'),
    h('p', { class: 'modal-msg' }, `${hrs ? hrs + '시간 ' : ''}${min}분 동안 고양이들이 가게를 지켰어요`),
    h('div', { class: 'offline-lines' },
      h('span', {}, `손님 ${fmt(visits)}마리 다녀감`),
      h('span', {}, `8초마다 ${I.coinsPerTick(S, { live: false, clean }).toFixed(1)}코인 · ${offlineCleanNote(clean)}`),
      clean < 30 && h('span', { class: 'dim' }, '바닥 먼지를 톡 누르면 치워져요'),
      love ? h('span', {}, `캣타워 낮잠 ♥+${love}`) : (!S.tower && h('span', { class: 'dim' }, '캣타워가 있으면 호감도도 올라요')),
      h('span', { class: 'dim' }, sec >= R.OFFLINE_MAX_SEC ? '최대 8시간까지만 쌓여요' : '최대 8시간까지 쌓여요')),
    h('div', { class: 'offline-gold' }, coin(fmt(gold))),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', id: 'offline-claim', onTap: () => give(1) }, '받기'),
      h('button', { class: 'btn', id: 'offline-double', onTap: async () => { if (await showRewarded('offline_double')) give(2); } },
        owns('removeAds') ? '2배로 받기' : '광고 보고 2배')),
  );
}
