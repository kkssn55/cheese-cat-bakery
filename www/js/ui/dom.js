// DOM 헬퍼
// 스크롤이 가능한 목록에서는 손을 떼기 전까지 구매/선택을 미룬다.
// 손가락이 움직이거나 브라우저가 스크롤을 시작(pointercancel)하면 탭을 취소한다.
function bindTap(el, tap) {
  let start;
  const cancel = () => {
    if (!start) return;
    start = null;
    delete el.dataset.touching;
  };
  el.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    if (el.disabled || ev.button > 0) return;
    if (ev.pointerType !== 'touch' || el.tagName !== 'BUTTON' ||
        !el.closest('.panel-body, .cat-side, .room-row, .preset-list, .tdeco-tabs, .tdeco-row, .modal, .town-card')) {
      tap(ev);
      return;
    }
    if (!ev.isPrimary) { cancel(); return; }
    el.dataset.touching = '';
    start = ev;
  });
  if (el.tagName !== 'BUTTON') return;
  // 키보드와 보조 기기의 click만 받는다. 포인터의 합성 click으로 구매를 반복하지 않는다.
  el.addEventListener('click', ev => { if (!el.disabled && ev.detail === 0 && !ev.pointerType) tap(ev); });
  el.addEventListener('pointermove', ev => {
    if (start && ev.pointerId === start.pointerId && Math.hypot(ev.clientX - start.clientX, ev.clientY - start.clientY) >= 9) cancel();
  });
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('lostpointercapture', cancel);
  el.addEventListener('pointerup', (ev) => {
    if (!start || ev.pointerId !== start.pointerId) return;
    const down = start;
    cancel();
    if (Math.hypot(ev.clientX - down.clientX, ev.clientY - down.clientY) < 9 &&
        !el.disabled && el.contains(document.elementFromPoint(ev.clientX, ev.clientY))) tap(ev);
  });
}
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'style') Object.assign(el.style, v);
    // 처리기는 노드에 두고 거쳐 부른다: patch 가 노드를 그대로 두고 새로 만든 처리기로 바꿔 끼울 수 있게
    else if (k === 'onTap') { el._tap = v; bindTap(el, (ev) => el._tap(ev)); }
    else if (k.startsWith('on')) { const type = k.slice(2).toLowerCase(); (el._on ||= {})[type] = v; el.addEventListener(type, (ev) => el._on[type](ev)); }
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el._h = true;
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}
// 화면 배율이 바뀌는 프레임에도 글자와 같은 페인트에서 종이를 그린다.
// 선택용 그림도 컨트롤이 만들어질 때 요청한다. 실제 텍스트와 터치는 부모 버튼이 맡는다.
export function buttonPaper(normal, pressed) {
  return [normal, pressed].map((name, i) => h('img', {
    class: i ? 'button-paper pressed' : 'button-paper', src: 'assets/img/interface/' + name + '.webp',
    alt: '', decoding: 'sync', draggable: 'false',
  }));
}

export const $ = (sel) => document.querySelector(sel);
export const coin = (n) => h('span', { class: 'cost' }, h('i', { class: 'coin' }), n);

/** 폭이 정해진 HUD 지갑 전용. 금액을 올려 표시하지 않고 길면 만·억·조로 줄인다.
 * 실제 거래 금액과 접근성 레이블에는 줄이지 않은 값을 사용한다. */
export function walletAmount(value) {
  const n = Math.max(0, Math.floor(value || 0));
  if (n < 10000) return n.toLocaleString('ko-KR');
  for (const [unit, word] of [[1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']]) {
    if (n >= unit) {
      const v = n / unit;
      return (v < 100 ? Math.floor(v * 10) / 10 : Math.floor(v)) + word;
    }
  }
}

/**
 * 주기 갱신용(12-17 QA '공통 패널'): cur 의 자식을 새로 만든 next 의 자식과 같게 맞추되, 같은 자리 · 같은 모양의 노드는 그대로 둔다.
 * 글자 · 속성 · 처리기만 새 것으로 바꿔 누르던 버튼 · 포커스 · 스크롤 · 그림이 남는다. 모양이 다르면 그 노드만 새 것으로 바꾼다.
 * h() 로 만든 노드만 맞춘다(그 밖의 노드는 처리기를 옮길 수 없어 바꾼다). data-key 가 다르면 다른 내용으로 본다.
 */
export function patch(cur, next) {
  // 앞에서부터 같은 모양(태그 · 클래스)의 옛 노드를 짝짓는다. 새 내용을 만들 때 옮겨 간 노드(탭 줄처럼 다시 쓰는 것)가 빠져도 뒤 노드가 한 칸씩 밀려 엉키지 않는다.
  const old = [...cur.childNodes], now = [...next.childNodes], used = new Set();
  let from = 0;
  const plan = now.map((n) => {
    for (let j = from; j < old.length; j++) {
      const o = old[j];
      if (o === n || keepCanvas(o, n) || (sameShape(o, n) && o.className === n.className)) { from = j + 1; used.add(o); return [o, n]; }
    }
    return [null, n];
  });
  // 짝이 없는 옛 노드를 먼저 뺀다 → 남은 옛 노드는 이미 제자리 순서라 옮기지 않는다(옮기면 포커스가 풀린다)
  for (const o of old) if (!used.has(o)) o.remove();
  let at = cur.firstChild;
  for (const [o, n] of plan) {
    const node = o || n;
    if (o && o !== n && !keepCanvas(o, n)) {
      if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; }
      else {
        syncAttrs(o, n);
        o._tap = n._tap;
        if (n._on) Object.assign(o._on, n._on);
        patch(o, n);
      }
    }
    if (node === at) at = at.nextSibling;
    else cur.insertBefore(node, at);
  }
}
function sameShape(o, n) {
  if (o.nodeType !== n.nodeType) return false;
  if (o.nodeType !== 1) return o.nodeType === 3;
  if (!o._h || !n._h || o.tagName !== n.tagName || !o._tap !== !n._tap) return false;
  if (o.getAttribute('data-key') !== n.getAttribute('data-key') || o.getAttribute('type') !== n.getAttribute('type')) return false;
  const a = Object.keys(o._on || {}).sort().join(), b = Object.keys(n._on || {}).sort().join();
  return a === b;
}
// 직원 · 알바 퍼펫처럼 스스로 그리는 캔버스: 크기 · 모양이 같으면 그리던 것을 둔다(300ms 마다 숨쉬기가 처음으로 튀지 않게)
const keepCanvas = (o, n) => o.tagName === 'CANVAS' && n.tagName === 'CANVAS' && o.className === n.className &&
  o.width === n.width && o.height === n.height && o.getAttribute('style') === n.getAttribute('style');
function syncAttrs(o, n) {
  for (const { name } of [...o.attributes]) if (!n.hasAttribute(name) && name !== 'data-touching') o.removeAttribute(name);
  for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
}
