// 나만의 고양이 파츠 자리(12-17): GPT 이미지로 뽑은 파츠 PNG 를 어디에 · 어떤 순서로 · 어떤 크기로 붙이는지.
// 규격 문서: docs/MY_CAT_PARTS.md · 가이드 그림: art/mycat/guide_1024.png (node tools/mycat_guide.mjs 가 이 표로 그린다)
//
// 좌표계: 템플릿 캔버스 1024 × 1024(px). 포즈 · 크기 기준은 원화 초코(assets/img/cats/choco.png)를 2.8배 해 (64, 202)에 놓은 자리.
//  - 얼굴은 원화 치즈 · 초코처럼 보는 사람 기준 왼쪽으로 살짝 돌린 3/4 정면(걸을 때 render.js 가 가는 쪽으로 뒤집는다)
//  - frame 파츠(몸 · 꼬리 · 앞발): 1024 캔버스 그대로 템플릿 자리에 맞춰 그린 그림 → (0, 0)에 겹친다
//  - sticker 파츠(눈 · 입 · 볼 · 꾸미기): 물건만 그린 투명 PNG → 빌드 도구가 여백을 잘라 내고, 여기 at(기준점) · w(최종 폭)에 맞춰 붙인다
// 순수 데이터(그림 · DOM 없음).

export const MC_SIZE = 1024;
/** 발바닥 선(이 아래로 그리지 않는다) · 몸 실루엣 상자(꼬리 뺀) · 안전 여백 */
export const MC_GROUND = 980;
export const MC_BODY_BOX = [98, 230, 860, 984];
export const MC_SAFE = 32;
/** 템플릿 기준 원화: 초코 그림 좌표 → 템플릿 좌표 */
export const MC_REF = { img: 'assets/img/cats/choco.png', k: 2.8, x: 64, y: 202 };

/** 겹치는 순서(뒤 → 앞) */
export const MC_LAYERS = ['tail', 'body', 'blush', 'eyes', 'mouth', 'face', 'neck', 'held', 'paws', 'head'];

/**
 * 슬롯: kind frame | sticker. at = 기준점, w = 최종 폭(템플릿 px), pivot = 스티커의 어느 점을 at 에 맞추나(center | bottom),
 * box = 들어가야 하는 상자(가이드 · 검사용), dark = 어두운 털용 밝은 선 판(_dark)을 따로 받는다, optional = 없어도 된다
 */
export const MC_SLOTS = {
  body: { name: '몸', kind: 'frame', box: MC_BODY_BOX, note: '귀 · 무늬 · 수염 · 앞발 · 뒷발 · 꼬리까지 한 장. 눈 · 입 · 볼터치는 그리지 않는다(빈 얼굴)' },
  tail: { name: '꼬리', kind: 'frame', optional: true, box: [800, 640, 944, 910], pivot: [854, 874], note: '꼬리만 떼어 낸 판(같은 1024 자리). 있으면 꼬리가 살랑인다' },
  paws: { name: '앞발', kind: 'frame', optional: true, box: [262, 616, 640, 750], note: '몸의 두 앞발만 떼어 낸 판. 있으면 손에 든 빵 위로 다시 얹어 쥔 것처럼' },
  blush: { name: '볼터치', kind: 'sticker', at: [450, 546], w: 470, pivot: 'center', box: [214, 512, 690, 582] },
  eyes: { name: '눈', kind: 'sticker', at: [458, 503], w: 280, pivot: 'center', dark: true, box: [318, 470, 600, 538], note: '두 눈 한 장. 눈동자 지름 34px 안팎(최대 40) — 큰 눈알 금지' },
  mouth: { name: '입', kind: 'sticker', at: [456, 538], w: 84, pivot: 'center', dark: true, box: [414, 506, 498, 578], note: '코 + 입(ω)' },
  face: { name: '얼굴 소품', kind: 'sticker', at: [458, 503], w: 340, pivot: 'center', box: [288, 430, 628, 580] },
  neck: { name: '목', kind: 'sticker', at: [462, 630], w: 520, pivot: 'center', box: [202, 586, 722, 690] },
  held: { name: '손에 든 것', kind: 'sticker', at: [450, 708], w: 300, pivot: 'center', box: [300, 610, 600, 806] },
  head: { name: '머리', kind: 'sticker', at: [456, 304], w: 330, pivot: 'bottom', box: [291, 80, 621, 330], note: '모자 아랫변 가운데가 기준점(머리 꼭대기보다 조금 아래)' },
};
/** 슬롯 기준과 다른 자리에 붙는 아이템(data/mycat.js 아이템에 at · w · pivot 을 적어도 된다) — 기본 예시 */
export const MC_PIN = {
  earL: { at: [288, 398], w: 130, pivot: 'center' }, // 왼쪽(가까운) 귀 뿌리: 꽃핀 · 체리 핀
  earR: { at: [638, 386], w: 150, pivot: 'center' }, // 오른쪽(먼) 귀 뿌리: 리본 · 별 브로치
  cheek: { at: [636, 484], w: 96, pivot: 'center' }, // 오른쪽 볼 위: 반창고
  apron: { at: [462, 800], w: 420, pivot: 'center' }, // 목 슬롯이지만 배를 덮는 앞치마
};
/** 퍼펫(숨쉬기 · 깜빡임)용: 눈 자리 [x, y, 반지름] · 목 높이 */
export const MC_RIG = { eyes: [[355, 504, 20], [562, 502, 20]], neck: 640 };

/** 파일 이름 규칙: 소문자 snake_case · ASCII. 원본 art/mycat/<이름>.png → 게임 www/assets/img/mycat/<이름>.webp */
export const mcFile = (slot, id, variant = '') => {
  const base = slot === 'tail' || slot === 'paws' ? `mycat_body_${id}_${slot}` : `mycat_${slot}_${id}`;
  return base + (variant ? `_${variant}` : '');
};
export const MC_NAME_RE = /^mycat_(body|blush|eyes|mouth|face|neck|held|head|bg|card)_[a-z0-9]+(?:_[a-z0-9]+)*$/;
/** 카드 배경 타일 · 카드 장식 */
export const MC_BG_TILE = 512;
