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

// ── GPT 에셋 3차(12-16): 치즈 포즈 · 메뉴 아이콘 · 게임 방법 3단계 (tools/gpt_art3_import.py) ──
export const POSE_DIR = 'assets/img/cheese/';
/** 창 머리 그림: 치즈 포즈(idle · run · oven · serve · surprise · joy · sleepy · wave). 못 읽으면 fallback 그림 */
export function cheesePose(pose, fallback) {
  let failed = false;
  return h('img', { class: 'name-cat pose-art', 'data-pose': pose, src: `${POSE_DIR}pose_${pose}.webp`, alt: '',
    onError: (e) => { if (!failed && fallback) { failed = true; e.target.src = fallback; } } });
}
/** 메뉴 버튼 id → 손그림 아이콘(assets/img/icons/). 맞는 그림이 없는 버튼은 빈 자리로 줄만 맞춘다 */
export const MENU_ICONS = { 'btn-town': 'home', 'btn-decor': 'star', 'btn-photo': 'search', 'btn-cards': 'heart', 'btn-shop': 'bag',
  'btn-events': 'gift', 'btn-mini': 'coin', 'btn-social': 'mail', 'btn-helpers': 'calendar', 'btn-settings': 'gear' };
export const menuIcon = (id) => MENU_ICONS[id]
  ? h('img', { class: 'mi-ico', src: `assets/img/icons/${MENU_ICONS[id]}.webp`, alt: '' })
  : h('i', { class: 'mi-ico' });
/** 게임 방법: 반죽 → 굽기 → 건네기 */
export const HOWTO = [
  ['assets/img/ui/tutorial_1.webp', '재료가 모이면 반죽을 빚어요'],
  ['assets/img/ui/tutorial_2.webp', '오븐에서 노릇노릇 구워요'],
  ['assets/img/ui/tutorial_3.webp', '손님에게 건네면 골드!'],
];
export const howToStrip = () => h('div', { class: 'howto' }, HOWTO.map(([src, text], i) =>
  h('figure', { class: 'howto-step' }, h('img', { src, alt: '' }), h('figcaption', {}, h('b', {}, i + 1), text))));
