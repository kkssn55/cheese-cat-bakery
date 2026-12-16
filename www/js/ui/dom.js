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
    else if (k === 'onTap') bindTap(el, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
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
