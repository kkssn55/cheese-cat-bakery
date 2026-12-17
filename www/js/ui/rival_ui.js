// 옆 가게 라이벌 오픈 이벤트 · 고양이 공유 카드 · 유입(딥링크) 화면 연결 (기획: docs/rival-share-growth/README.md)
//  - rivalSection(): '선물 › 이벤트' 탭 맨 위 카드(오늘 과제 3개 · 전적 · 도장 상점 · 기념 세트 · 결과 카드 공유)
//  - openShareCard(kind): 내 고양이 카드 미리보기 → 공유 시트 / X / Threads(이미지 + 문구 + 링크, 개인정보 없음 · 공유 보상 없음)
//  - initInbound(): 공유 카드 링크 · 딥링크로 들어온 첫 경로를 기기 안에만 기록, 새로 시작한 사람이면 환영 장식 1개
//  - tickRival(): 메인 루프 저장 주기마다 진행을 잰다(이벤트가 닫혀 있으면 세이브를 건드리지 않는다)
// 규칙 · 계산은 core/rival_event.js · core/share_card.js · data/growth.js. 이 파일은 그리기와 연결만.
import { S, saveState, writeLocal } from '../core/state.js';
import { on } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import { RIVAL_EVENTS, RIVAL_SHOP, RIVAL_BUNDLE, RIVAL_ENDING, RIVAL_FRIEND_END } from '../data/rival_event.js';
import { updateRival, rivalShopBuy, canBuyBundle, grantBundle, rivalOpen, currentRivalEvent } from '../core/rival_event.js';
import { CARD_GUIDE } from '../data/card_print.js';
import { img as art } from '../game/art.js';
import { buildCardModel, renderCard, browserEnv, shareCard, sharePayload, catImagePath, CARD_SIZES } from '../core/share_card.js';
import { advanceOnboarding, onboardingStep, receiveCard } from '../core/onboarding.js';
import { pastedCardCode } from '../data/growth.js';
import { DECO_BY_ID } from '../data/town_deco.js';
import { DECOR_BY_ID } from '../data/decor.js';
import { coatOf } from '../data/coats.js';
import { priceLabel } from '../data/products.js';
import { purchase, owns } from '../platform/billing.js';
import { plugin, onLaunchLink } from '../platform/native.js';
import { h, $ } from './dom.js';
import { toast, modal, confirmDialog, closeLive } from './ui.js';
import { openTown } from './town.js';

const DECO_IMG = 'assets/img/deco/';
/** 마을 대결 진입은 진행 중에만 허용한다. 결과 조회와 이웃 마롱은 별개다. */
export const rivalLive = (now = Date.now(), ev = currentRivalEvent(now)) => rivalOpen(now, ev, S);

/** 메인 루프(main.js 저장 주기)에서 부른다: 새 날 기준값 · 과제 달성 · 지난 날 결과. 새로 끝낸 과제가 있으면 알려 준다 */
export function tickRival(now = Date.now(), ev = currentRivalEvent(now)) {
  // 마을 진입이 닫힌 첫 틱에도 마지막 날을 정산해야 한다.
  const r = updateRival(S, now, ev);
  if (r.phase !== 'active') return null;
  for (const id of r.newly || []) { const p = r.picks.find((x) => x.id === id); if (p) toast(`옆 가게 대결: '${p.name}' 완료! 도장 +1`); }
  return r;
}

/** '선물 › 이벤트' 탭. 종료 후에는 참여자의 결과와 모은 도장 교환만 남긴다. */
export function rivalSection(now = Date.now(), ev = currentRivalEvent(now)) {
  const lastDay = S.events?.rival?.day;
  const r = updateRival(S, now, ev), R = S.events?.rival, rv = ev.rival;
  const active = r.phase === 'active';
  if (!active && (r.phase !== 'after' || R?.id !== ev.id)) return null;
  if (!active && lastDay !== R.day) saveState();
  const line = active ? rv.lines[Math.min(rv.lines.length - 1, Math.max(0, r.day))] : (r.ending ? '……다음엔 같이 마카롱 구워 볼래?' : RIVAL_FRIEND_END.line);
  const rec = r.record;
  // 4승을 못 하고 끝남 → 짧은 우정 엔딩(포토카드 · 이웃 없음). 다음 개최(리턴 매치)가 이 개최를 이어 오면 남은 승리를 알려 준다
  const next = RIVAL_EVENTS.find((e) => e.carryFrom === ev.id);
  const wins = rec.win + r.carry, left = Math.max(1, ev.winsForEnding - Math.min(ev.winsForEnding - 1, wins));
  const friendEnd = r.phase === 'after' && !r.ending && h('div', { class: 'rival-bundle rival-friend-end', id: 'rival-friend-end' },
    h('b', {}, '우정 엔딩'), h('small', {}, next ? (wins > 0 ? RIVAL_FRIEND_END.carry(Math.min(ev.winsForEnding - 1, wins), left) : RIVAL_FRIEND_END.none) : '다음 대결 때 보자!'));
  const shopRow = (it) => {
    const got = !!R.owned?.[it.id], d = DECO_BY_ID[it.id];
    return h('div', { class: 'rival-item' + (got ? ' got' : '') },
      d && h('img', { src: DECO_IMG + it.id + '.webp', alt: '' }),
      h('b', {}, it.name),
      got ? h('div', { class: 'tag' }, '받음')
        : h('button', { class: 'btn', 'data-rival-buy': it.id, disabled: r.stamps < it.cost, onTap: () => {
          const err = rivalShopBuy(S, it.id, ev);
          if (err) { toast(err); return; }
          sfx.coin?.(); saveState(); toast(`'${it.name}'을(를) 받았어요 — 마을 꾸미기 보관함에 있어요`);
        } }, `도장 ${it.cost}`));
  };
  // 기념 세트: 스토어 등록(RIVAL_BUNDLE.registered) 전에는 보이지 않는다. 내용물은 미리 전부 보여 준다
  const bundle = active && canBuyBundle(S, ev, RIVAL_BUNDLE) && h('div', { class: 'rival-bundle' },
    h('b', {}, RIVAL_BUNDLE.name), h('small', {}, '외형만 · 능력치 · 재화 없음 · 1회'),
    h('div', { class: 'rival-items' }, RIVAL_BUNDLE.items.map((it) => h('div', { class: 'rival-item' }, h('img', { src: DECO_IMG + it.id + '.webp', alt: '' }), h('b', {}, it.name)))),
    R.bundle || owns(RIVAL_BUNDLE.productId) ? h('div', { class: 'tag' }, '받음')
      : h('button', { class: 'btn pinkbtn', 'data-buy': RIVAL_BUNDLE.productId, onTap: async () => {
        if (!rivalLive(Date.now(), ev)) return;
        if (await purchase(RIVAL_BUNDLE.productId, confirmDialog)) { grantBundle(S, ev, RIVAL_BUNDLE); saveState(); }
      } }, priceLabel(RIVAL_BUNDLE.productId)));
  return h('div', { class: 'rival-card', id: active ? 'rival-card' : 'rival-result' },
    h('div', { class: 'rival-head' },
      h('div', {}, h('b', {}, ev.title), h('small', {}, active ? `${r.day + 1}일째 / ${ev.days}일` : '대결이 끝났어요')),
      h('div', { class: 'rival-record' }, `${rec.win}승 ${rec.draw}무 ${rec.lose}패`, r.carry ? h('small', { class: 'rival-carry' }, `지난 대결 ${r.carry}승 이어 옴`) : null)),
    h('p', { class: 'rival-line' }, `${rv.name}: “${line}”`),
    friendEnd || null,
    active && r.carry > 0 && h('small', { class: 'fx-line center' }, `엔딩까지 ${Math.max(0, ev.winsForEnding - wins)}승 남았어요 — 지난 대결의 ${r.carry}승을 이어 왔어요`),
    active && h('div', { class: 'list' }, r.picks.map((p) => h('div', { class: 'list-row' + (p.done ? ' done' : '') },
      h('div', {}, h('b', {}, p.name), h('div', { class: 'bar' }, h('i', { style: { width: Math.min(100, (p.have / p.target) * 100) + '%' } })), h('small', {}, `${Math.min(p.have, p.target)}/${p.target}`)),
      h('div', { class: p.done ? 'tag' : 'tag off' }, p.done ? '완료' : '오늘')))),
    active && h('small', { class: 'fx-line center' }, '오늘 과제 2개 이상이면 승리 · 1개면 무승부 — 진 날도 도장 상점은 그대로예요'),
    h('div', { class: 'rival-shop-head' }, h('b', {}, '도장 상점'), h('span', { class: 'cost' }, `도장 ${r.stamps}`)),
    h('div', { class: 'rival-items' }, RIVAL_SHOP.map(shopRow)),
    bundle || null,
    h('div', { class: 'row center' },
      (rec.win > 0 || r.ending) && h('button', { class: 'btn', id: 'rival-share', onTap: () => openShareCard('rival_win', { record: rec, ending: r.ending }) }, r.ending ? `'${RIVAL_ENDING.title}' 카드 공유` : '대결 카드 공유'),
      h('button', { class: 'btn ghost', id: 'cat-card-share', onTap: () => openShareCard('profile') }, '내 고양이 카드')));
}

/**
 * 공유 카드 창: 미리보기(X 1200×675) · 이름 보이기(기본 끔) · 공유 시트 / X / Threads.
 * 카드에는 허용 목록 값만(core/share_card.js MODEL_KEYS) — 계정 · 결제 · 재화 · 시각 없음. 공유해도 보상은 없다.
 */
export function openShareCard(kind = 'profile', { record = null, ending = false, toTown = false } = {}) {
  sfx.tap?.();
  let showName = false, size = 'x', preview = null, revision = 0, busy = false, channel = 'share_sheet';
  const img = h('img', { class: 'share-preview', alt: '공유 카드 미리보기' });
  const model = () => buildCardModel(S, { kind, showName, record, ending });
  const hint = h('div', { class: 'fx-line' }, '이름 공개는 선택이에요. ' + CARD_GUIDE);
  const refresh = () => {
    el.querySelectorAll('[data-share]').forEach(b => { b.disabled = busy || !preview; });
  };
  const draw = async () => {
    const id = ++revision, card = model();
    // 이름 공개를 끈 뒤 이전 그림이 늦게 도착해도 그 이미지로 공유할 수 없다.
    preview = null;
    refresh();
    img.removeAttribute('src');
    try {
      // 교감에 표시 중인 합성 원화 한 장만 사용한다. 저장 데이터는 공유 모델로 넘기지 않는다.
      const png = await renderCard(card, size, { ...browserEnv(), hero: art.mycat });
      if (id !== revision || !el.isConnected) return;
      img.src = png;
      await img.decode();
      if (id !== revision || !el.isConnected) return;
      preview = { card, png };
      refresh();
      if (kind === 'profile' && S.onboarding && S.onboarding.card == null) {
        advanceOnboarding(S, Date.now(), true);
        saveState();
      }
    } catch { if (id === revision && el.isConnected) toast('카드를 그리지 못했어요. 문구만 복사할 수 있어요.'); }
  };
  const go = async (target) => {
    if (busy || !preview) return;
    channel = target;
    busy = true;
    refresh();
    try {
      const result = await shareCard(preview.card, preview.png, channel, { plugin });
      if (result === 'download') toast('그림 저장을 요청했어요. 문구 복사로 카드 코드도 보낼 수 있어요.');
    } catch { toast('공유하지 못했어요. 문구 복사를 이용해 주세요.'); }
    finally { busy = false; refresh(); }
  };
  const copy = async () => {
    const { text, url } = sharePayload(preview?.card || model(), channel);
    const caption = url ? text + ' ' + url : text;
    try { await navigator.clipboard.writeText(caption); toast('카드 코드와 문구를 복사했어요.'); }
    catch {
      const input = h('input', { class: 'chip', readonly: true, 'aria-label': '복사할 공유 문구', value: caption.replace(/\n/g, ' '), style: { userSelect: 'text', webkitUserSelect: 'text' } });
      hint.replaceChildren(input);
      input.focus(); input.select();
    }
  };
  const nameBtn = h('button', { class: 'chip', id: 'share-name', 'aria-pressed': 'false', onTap: () => { showName = !showName; nameBtn.setAttribute('aria-pressed', String(showName)); nameBtn.classList.toggle('on', showName); nameBtn.textContent = showName ? '이름 보이기 켬' : '이름 보이기 끔'; draw(); } }, '이름 보이기 끔');
  const sizeBtn = h('button', { class: 'chip', id: 'share-size', onTap: () => { size = size === 'x' ? 'threads' : 'x'; sizeBtn.textContent = size === 'x' ? `가로 ${CARD_SIZES.x.join('×')}` : `세로 ${CARD_SIZES.threads.join('×')}`; draw(); } }, `가로 ${CARD_SIZES.x.join('×')}`);
  const el = modal(
    h('p', { class: 'modal-msg' }, '내 고양이 카드'),
    img,
    h('div', { class: 'row fx-line' }, nameBtn, sizeBtn, h('button', { class: 'chip', id: 'share-copy', onTap: copy }, '문구 복사')),
    hint,
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onTap: () => el.remove() }, '닫기'),
      // 첫 가게 흐름: 카드를 본 다음 칸이 마을이라 닫기 → 메뉴 → 마을 세 번을 한 번으로 줄인다. 공유는 그대로 선택
      toTown && h('button', { class: 'btn ghost', id: 'share-town', onTap: () => { el.remove(); openTown('menu'); } }, '마을 구경'),
      h('button', { class: 'btn', 'data-share': 'share_sheet', onTap: () => go('share_sheet') }, '공유'),
      h('button', { class: 'btn', 'data-share': 'x', onTap: () => go('x') }, 'X'),
      h('button', { class: 'btn', 'data-share': 'threads', onTap: () => go('threads') }, 'Threads')));
  el.classList.add('share-card-modal');
  draw();
  return el;
}

function takeCard(input, now = Date.now()) {
  if (!S || !input) return false;
  const gift = receiveCard(S, input, now);
  if (!gift) return false;
  writeLocal(); // 타이틀에서 들어온 경우에도 오프라인 수입의 기준 시각은 유지
  showCardCat();
  toast(`환영 선물 '${DECO_BY_ID[gift.deco].name}'을 꾸미기 보관함에 넣었어요.`);
  return true;
}

function showCardCat() {
  const row = $('#card-inbound');
  if (!row) return;
  const coat = coatOf(S), avatar = row.closest('.modal')?.querySelector('.name-cat');
  if (avatar) avatar.src = catImagePath(coat.id); // 공유 카드에서 쓰던 그림 그대로
  row.replaceChildren(h('span', { class: 'fx-line' }, '카드 속 ' + coat.name + '와 함께 빵집을 열어요!'));
}

// 부팅 때는 메뉴와 이름 창이 아직 없다. 해당 요소가 처음 추가될 때까지만 살핀다.
function whenReady(parent, selector, mount) {
  const root = $(parent);
  if (!root) return;
  const check = () => {
    const el = root.querySelector(selector);
    if (el) { observer.disconnect(); mount(el); }
  };
  const observer = new MutationObserver(check);
  observer.observe(root, { childList: true });
  check();
}

function connectFirstShop() {
  // 라이벌이나 메뉴 해금 조건과 관계없이 앨범 옆에서 자랑 카드에 들어간다. 메뉴 높이는 그대로다.
  whenReady('#hud', '#btn-cards', (album) => {
    const row = h('div', { class: 'row' });
    album.replaceWith(row);
    row.append(album, h('button', { class: 'hud-btn', id: 'btn-share-profile', onTap: () => {
      $('#hud-menu').hidden = true;
      openShareCard('profile');
    } }, '내 고양이 카드'));
  });
  if (onboardingStep(S) === 'name') whenReady('#layer-modal', '#name-input', (name) => {
    if (S.cat.name || onboardingStep(S) !== 'name') return;
    const row = h('div', { id: 'card-inbound', class: 'row modal-msg' });
    name.after(row);
    if (S.growth?.first) { showCardCat(); return; }
    const code = h('input', { class: 'chip', id: 'card-code', placeholder: '카드 코드 (선택)', 'aria-label': '카드 코드',
      autocomplete: 'off', size: 13, maxlength: 16, style: { userSelect: 'text', webkitUserSelect: 'text' } });
    // 사용자가 직접 붙여넣은 공유 문구에서 코드만 채운다. 적용 전에는 귀속하지 않는다.
    code.addEventListener('paste', (e) => {
      if (!e.clipboardData) return;
      e.preventDefault();
      code.value = pastedCardCode(e.clipboardData.getData('text/plain')) || '';
      if (!code.value) toast('유효한 카드 코드 한 개를 붙여넣어 주세요.');
    });
    const apply = () => { if (!takeCard(code.value)) toast('카드 코드와 사용 기간을 확인해 주세요.'); };
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
    row.append(code, h('button', { class: 'mini', id: 'card-apply', onTap: apply }, '적용'));
  });
  // 첫 화분: 놓으면 할 일(첫 꾸미기)이 끝나 목록을 따로 닫을 이유가 없다. 그 뒤 구매는 목록을 그대로 둔다
  on('progress', (kind) => {
    const o = S.onboarding;
    if (kind === 'decor' && S.decor.plant1 && o && o.decor1 == null && o.done == null && document.querySelector('#layer-pop [data-slot="plant"]')) closeLive();
  });
  on('goal', (i) => {
    const step = onboardingStep(S);
    if (i === 1 && step === 'decor1') {
      const left = Math.max(0, DECOR_BY_ID.plant1.cost - Math.floor(S.gold));
      toast('메뉴 → 꾸미기에서 작은 화분을 놓아요.' + (left ? ' ' + left + '코인 더 모으면 돼요.' : ''));
    }
    // 첫 꾸미기 보상을 받은 그 자리에서 다음 칸(내 고양이 카드)을 연다. 메뉴를 거쳐 찾지 않는다. 공유는 요구하지 않는다
    if (i === 2 && step === 'card' && !document.querySelector('#layer-modal .share-card-modal')) openShareCard('profile', { toTown: true });
  });
}

let connected = false;
/** 웹 첫 주소 · 앱 콜드 스타트 · 실행 중 열기를 같은 규칙으로 검증한다. */
export function initInbound(href = globalThis.location?.href, now = Date.now()) {
  takeCard(href, now);
  if (connected) return;
  connected = true;
  connectFirstShop();
  onLaunchLink(takeCard);
}
