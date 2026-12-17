// 알림(토스트) 자리 잡기 — 창이 떠 있는 동안 알림이 창의 리본 · 제목 · 닫기 · 버튼을 덮지 않게 한다 (#158).
//
// 창이 없으면 CSS 가 정한 기본 자리(화면 가운데 위 · 마을 아래 등)를 그대로 쓴다.
// 창(.panel · .modal)이 있으면 비어 있는 자리를 찾는다.
//   1) 창 바깥 위 · 아래에 알림이 통째로 들어가면 그곳.
//   2) 패널이면 창 아래 테두리 쪽에 알림을 두고, 본문 높이를 알림 위까지만 쓴다(본문은 안에서 스크롤).
//      본문 윗부분과 버튼 자리는 그대로라 손가락 밑에서 버튼이 움직이지 않는다. 통째로 보이던 버튼 · 카드를 자르게 되면 이 자리는 쓰지 않는다.
//   3) 본문 안에서 버튼을 피한 자리에 잠깐 얹는다. 카드 · 안내 글도 비어 있는 곳을 먼저, 없으면 덮는 면적이 가장 작은 곳.
//   4) 다 안 되면(화면을 꽉 채운 대화상자) 창이 바뀔 때까지 알림을 잠시 보류한다. 보류한 시간은 표시 시간에 넣지 않는다.
// 지켜야 할 사각형: 창 맨 위(리본)부터 제목 · 닫기 아래까지의 띠, 닫기, 보이는 버튼 · 입력칸, 패널 본문, 안전 영역 바깥.
// 교감 방(.cat-room)처럼 제목 줄이 없는 창은 기존 자리를 그대로 둔다.

const GAP = 4; // 알림과 지킬 사각형 사이 여백 (CSS px)
const CONTROLS = 'button, input, select, textarea, a[href], [role=button], .btn';
let placing = false;

const rect = (el) => el.getBoundingClientRect();
const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const visible = (r) => r.width > 0 && r.height > 0;

function clip(r, c) {
  const left = Math.max(r.left, c.left), top = Math.max(r.top, c.top), right = Math.min(r.right, c.right), bottom = Math.min(r.bottom, c.bottom);
  return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** 지금 맨 위에 있는 창. 대화상자가 패널보다 위다. */
export function topCard() {
  const modals = document.querySelectorAll('#layer-modal .modal');
  if (modals.length) return modals[modals.length - 1];
  const panels = document.querySelectorAll('#layer-pop .panel');
  return panels.length ? panels[panels.length - 1] : null;
}

/** 창에서 알림이 덮으면 안 되는 사각형들 (화면 CSS px). 패널 본문은 따로 다룬다. */
export function guardRects(card) {
  const out = [];
  const c = rect(card);
  const body = card.querySelector('.panel-body');
  const head = [card.querySelector('.panel-head h2, h2, h3'), card.querySelector('.x')].filter(Boolean).map(rect);
  // 리본 띠: 창 맨 위부터 제목 · 닫기의 아래까지. 제목이 없으면 위 패딩만큼.
  const bandBottom = head.length ? Math.max(...head.map((r) => r.bottom)) : c.top + parseFloat(getComputedStyle(card).paddingTop) * (c.height / card.offsetHeight || 1);
  out.push({ left: c.left, top: c.top, right: c.right, bottom: bandBottom, width: c.width, height: bandBottom - c.top, kind: 'band' });
  for (const r of head) out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, kind: 'head' });
  const bodyRect = body ? rect(body) : null;
  for (const el of card.querySelectorAll(CONTROLS)) {
    let r = rect(el);
    if (body && body.contains(el)) r = clip(r, bodyRect); // 본문 밖으로 스크롤된 버튼은 보이지 않는다
    if (visible(r) && getComputedStyle(el).visibility !== 'hidden') out.push({ ...r.toJSON?.() ?? r, kind: 'control' });
  }
  // 대화상자는 본문이 스크롤되지 않으므로 창 전체를 지킨다.
  if (!body) out.push({ left: c.left, top: c.top, right: c.right, bottom: c.bottom, width: c.width, height: c.height, kind: 'card' });
  return out;
}

function safeBox(stage) {
  const s = rect(stage);
  const k = s.height / stage.offsetHeight || 1;
  const v = (n) => (parseFloat(getComputedStyle(stage).getPropertyValue(n)) || 0) * k;
  return { left: s.left + v('--sl'), top: s.top + v('--st'), right: s.right - v('--sr'), bottom: s.bottom - v('--sb'), k, s };
}

/** 본문 안에서 잘리면 안 되는 것: 버튼 · 입력칸 · 상품 카드 */
function items(body) {
  const els = [...body.querySelectorAll(CONTROLS + ', [class*="card"]')];
  // 카드 묶음(목록 틀)이 아니라 낱개 카드만: 안에 또 카드가 있으면 뺀다.
  return els.filter((e) => e.matches(CONTROLS) || !e.querySelector('[class*="card"]'))
    .map((e) => Object.assign(rect(e).toJSON(), { ctl: e.matches(CONTROLS) })).filter(visible);
}

function reset(toastEl, body) {
  toastEl.style.removeProperty('position'); toastEl.style.removeProperty('left'); toastEl.style.removeProperty('top');
  toastEl.style.removeProperty('max-width'); toastEl.style.removeProperty('margin');
  toastEl.classList.remove('toast-held', 'toast-docked');
  if (body) body.style.removeProperty('max-height');
}

function releaseBodies(keep) {
  for (const b of document.querySelectorAll('#layer-pop .panel-body[data-toast-room]')) {
    if (b === keep) continue;
    b.style.removeProperty('max-height'); delete b.dataset.toastRoom;
  }
}

/**
 * 표시 중인 알림의 자리를 정한다. 'css' 기본 자리 · 'outside' 창 바깥 · 'dock' 창 아래 테두리 · 'slot' 본문 안 빈 줄 · 'hold' 보류.
 * 알림이 없으면 패널 본문을 원래대로 돌린다.
 */
export function placeToast() {
  if (placing) return null;
  placing = true;
  try {
    const stage = document.getElementById('stage');
    const box = document.getElementById('toasts');
    const el = box?.querySelector('.toast');
    const card = topCard();
    const body = card?.querySelector(':scope > .panel-body') || null;
    releaseBodies(el ? body : null);
    if (!el || !stage) return null;
    reset(el, body);
    if (!card || !card.querySelector('.panel-head, .modal-msg, h2, h3, .x') || card.classList.contains('cat-room')) return 'css';

    const safe = safeBox(stage);
    const guards = guardRects(card);
    if (body) guards.push({ ...rect(body).toJSON(), kind: 'body' });
    const c = rect(card);
    // 알림 크기 재기: 창 폭(본문 폭) 안에서 줄바꿈되게 한 뒤 잰다.
    const maxW = Math.min((body ? rect(body).width : c.width), safe.right - safe.left - 2 * GAP);
    el.style.position = 'absolute'; el.style.margin = '0';
    el.style.maxWidth = maxW / safe.k + 'px';
    el.style.left = '0px'; el.style.top = '0px';
    const w = el.offsetWidth * safe.k, hgt = el.offsetHeight * safe.k;
    const cx = Math.min(Math.max(c.left + c.width / 2 - w / 2, safe.left + GAP), safe.right - GAP - w);
    const at = (top) => ({ left: cx, top, right: cx + w, bottom: top + hgt, width: w, height: hgt });
    const fits = (r, list) => r.top >= safe.top && r.bottom <= safe.bottom && !list.some((g) => hit(r, { left: g.left - GAP, top: g.top - GAP, right: g.right + GAP, bottom: g.bottom + GAP }));
    const o = rect(box); // 알림 상자의 원점(마을 카드가 있으면 옆으로 밀려 있다)
    const put = (r, how) => {
      el.style.left = (r.left - o.left) / safe.k + 'px';
      el.style.top = (r.top - o.top) / safe.k + 'px';
      el.classList.toggle('toast-docked', how === 'dock');
      return how;
    };
    const bottom = at(safe.bottom - GAP - hgt);
    for (const r of [at(safe.top + GAP), bottom]) if (fits(r, guards)) return put(r, 'outside');
    if (body) {
      // 2) 본문을 알림 위까지만 쓰게 줄인다. 지금 통째로 보이는 버튼 · 카드를 하나라도 자르게 되면 줄이지 않는다.
      const b = rect(body), limit = bottom.top - GAP;
      const whole = items(body).filter((r) => r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5);
      if (limit - b.top >= 48 && whole.every((r) => r.bottom <= limit)) {
        body.style.maxHeight = (limit - b.top) / safe.k + 'px';
        body.dataset.toastRoom = '1';
        const after = guardRects(card).concat({ ...rect(body).toJSON(), kind: 'body' });
        if (fits(bottom, after)) return put(bottom, 'dock');
        body.style.removeProperty('max-height'); delete body.dataset.toastRoom;
      }
      // 3) 본문 안에서 버튼(+ 카드)을 피하는 자리. 가로는 가운데 · 본문 왼쪽 · 오른쪽 끝을 본다.
      //    카드도 피하는 자리가 있으면 그곳, 없으면 버튼만 피하고 덮는 카드 그림 · 글 면적이 가장 작은 곳.
      const hard = guards.filter((g) => g.kind !== 'body');
      const soft = items(body).filter((r) => !r.ctl).map((r) => clip(r, b)).filter(visible)
        .concat([...body.querySelectorAll('p, small, b, span, img, h3, h4, .tdeco-wallet')].filter((e) => !e.closest(CONTROLS)).map((e) => clip(rect(e), b)).filter(visible));
      const from = Math.max(...guards.filter((g) => g.kind === 'band').map((g) => g.bottom)) + GAP;
      const xs = [cx, b.left, b.right - w].map((x) => Math.min(Math.max(x, safe.left + GAP), safe.right - GAP - w));
      let best = null;
      for (let y = from; y + hgt <= Math.min(safe.bottom, c.bottom) - GAP; y += 3) {
        for (const x of xs) {
          const r = { left: x, top: y, right: x + w, bottom: y + hgt, width: w, height: hgt };
          if (!fits(r, hard)) continue;
          let cost = 0;
          for (const q of soft) { const o = clip(q, r); cost += o.width * o.height; }
          if (!best || cost < best.cost - 0.5) best = { r, cost };
          if (cost === 0) break;
        }
        if (best?.cost === 0) break;
      }
      if (best) return put(best.r, 'slot');
    }
    el.classList.add('toast-held');
    return 'hold';
  } finally {
    placing = false;
  }
}

/** 창이 열리고 닫히거나 화면이 돌아가면 알림 자리를 다시 잡는다. */
export function watchToastPlace() {
  const stage = document.getElementById('stage');
  if (!stage || stage.dataset.toastWatch) return;
  stage.dataset.toastWatch = '1';
  let raf = 0;
  const again = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; placeToast(); }); };
  const mo = new MutationObserver(again);
  for (const id of ['layer-pop', 'layer-modal', 'toasts']) {
    const n = document.getElementById(id);
    if (n) mo.observe(n, { childList: true });
  }
  addEventListener('resize', again);
  // 창이 열리는 애니메이션이 끝나면 크기가 확정된다.
  stage.addEventListener('animationend', (e) => { if (e.target.matches?.('.panel, .modal')) again(); });
}
