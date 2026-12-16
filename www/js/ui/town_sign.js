// 마을 구역 이름표 · 구역 카드의 "지금 상태 + 다음 행동" 조각(12-15 정기 체크: 구역 이름 / 상호작용 가능 여부 / 다음 행동이 한눈에).
// 값은 data/town_content.js zoneSign 이 정하고, 여기는 DOM 만 만든다. 마을 화면(ui/town.js, 마을 브랜치)이 통합 때 부른다
// → docs/merge-checklist-v07.md 6.3 열다섯째.
import { h } from './dom.js';

/** 이름표 안쪽: 1줄 구역 이름, 2줄 상태(잠김: "할 일 n개 더" · 열림: 할 수 있는 일 "가게 확장 ›" + 단계). sign.state 는 class 로 */
export const zoneTagParts = (z, sign) => [
  // 베이커리 간판: 로고 엠블럼 배지
  ...(z.id === 'bakery' ? [h('img', { class: 'zt-emblem', src: 'assets/img/logo/logo_emblem.webp', alt: '' })] : []),
  h('span', { class: 'nm' }, z.name),
  h('small', { class: 'sub' }, sign.state === 'locked' ? (sign.land === 'buy' || sign.land === 'gold' ? sign.tag : `🔒 ${sign.tag}`) : `${z.label} ›`),
];
export const zoneTagClass = (sign) => `town-tag zone ${sign.state}${sign.land ? ' land-' + sign.land : ''}`;

/** 구역 카드의 상태 블록: 상태 배지 · 다음 행동 한 줄 · 진행 막대. 버튼(들어가기)은 카드가 그대로 만든다 */
export function zoneCardStatus(z, sign) {
  const badge = { locked: sign.land === 'buy' || sign.land === 'gold' ? '넓힐 수 있는 땅' : '아직 못 넓히는 땅', grow: `지금 ${sign.stage}`, done: `다 자랐어요 · ${sign.stage}` }[sign.state];
  return h('div', { class: `zone-status ${sign.state}`, 'data-zone-state': sign.state },
    h('p', { class: 'badge' }, badge),
    sign.state === 'locked' ? h('p', { class: 'next' }, sign.lock)
      : sign.state === 'grow' ? h('p', { class: 'next' }, h('b', {}, '다음 '), `${sign.next} `, h('small', {}, `(${sign.need})`))
        : h('p', { class: 'next' }, '이 구역은 다 꾸며졌어요'),
    sign.state !== 'done' && h('div', { class: 'bar' }, h('i', { style: { width: `${Math.round(sign.progress * 100)}%` } })));
}
