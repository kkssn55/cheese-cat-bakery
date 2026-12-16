// 12-16 GPT 손그림(파스텔 크레용) 화면 조각: 빈 상태 그림. 배경 그림(로딩 · 타이틀 · 이벤트 배너)은 css/art.css 가 붙인다.
// 그림은 tools/gpt_art_import.py 가 art/gpt/ 원본에서 만든다.
import { h } from './dom.js';

export const EMPTY_CAT = 'assets/img/ui/empty_cat.webp';

/** 빈 상태: 빈 접시를 든 치즈 + 안내 글. cls 로 원래 자리의 클래스를 이어받는다(예: tdeco-empty). small = 좁은 줄(꾸미기 아래 칸) */
export function emptyState(msg, { cls = '', small = false } = {}, ...extra) {
  return h('div', { class: `empty-state${small ? ' small' : ''} ${cls}`.trim() },
    h('img', { class: 'empty-cat', src: EMPTY_CAT, alt: '' }),
    h('div', { class: 'empty-body' }, h('p', {}, msg), ...extra));
}
