// 말풍선 자리 정하기. 기기마다 글꼴 폭이 달라도 말풍선끼리 겹치지 않게 한다.
// - world.js: 말을 꺼낼 때 글꼴과 상관없는 넉넉한 폭(wideWidth)으로 미리 비켜 준다 (잡담은 양보, 중요한 말은 잡담을 지운다)
// - render.js: 그리기 직전에 실제 글자 폭으로 한 번 더 본다. 중요한 말 → 먼저 뜬 말 순서로 자리를 잡고, 겹치는 말풍선은 그 프레임에 숨긴다
export const BUBBLE_FONT = 18; // render.js speech 글자 크기
export const BUBBLE_PAD = 30;  // 글자 폭 + 좌우 여백
export const BUBBLE_H = 52;    // 말풍선 상자 높이
export const BUBBLE_GAP = 8;   // 머리 꼭대기와 상자 사이

/** 글꼴과 상관없는 넉넉한 폭: 글자마다 글자 크기만큼 (한글 · 기호가 가장 넓다) */
export const wideWidth = (s) => [...String(s)].length * BUBBLE_FONT * 1.25 + BUBBLE_PAD;

/** 말풍선 상자 (render.js speech 와 같은 식: 화면 밖으로 안 나가게 가운데를 민다) */
export function bubbleRect(x, top, w, screenW = Infinity) {
  const px = Math.max(w / 2 + 6, Math.min(screenW - w / 2 - 6, x));
  return { px, l: px - w / 2, r: px + w / 2, t: top - BUBBLE_GAP - BUBBLE_H, b: top - BUBBLE_GAP };
}

export const rectsHit = (p, q) => p.l < q.r && q.l < p.r && p.t < q.b && q.t < p.b;

/**
 * 보일 말풍선만 고른다. items: [{ rect, p (1 중요한 말 · 0 잡담), at (뜬 시각) }]
 * 중요한 말 먼저, 같으면 먼저 뜬 말이 자리를 지킨다 → 새로 뜬 말풍선 때문에 보이던 말풍선이 깜빡이지 않는다.
 * fixed: 늘 그 자리에 있는 말풍선 상자(고양이 선물 · 놀자 · 희귀 손님 전단지 = 탭하는 말풍선). 말 말풍선이 이것을 덮지 않는다.
 */
export function placeBubbles(items, fixed = []) {
  const shown = [];
  [...items]
    .sort((a, b) => (b.p || 0) - (a.p || 0) || (a.at || 0) - (b.at || 0))
    .forEach((it) => { if (!fixed.some((r) => rectsHit(r, it.rect)) && !shown.some((s) => rectsHit(s.rect, it.rect))) shown.push(it); });
  return shown;
}
