// 갈아 끼우는 마을 소품(data/town_content.js · town_plots.js 가 함께 쓴다 — 둘이 서로 불러 순환이 생겨 따로 둔다)
/** 다음 단계 소품이 같은 종류의 앞 단계 소품을 갈아 끼운다(12-16 검수 ③ '벤치 · 가로등이 한 화면에 3회 넘게 반복'):
 *  소품은 그 단계에서 받은 것으로 그대로 남고(zoneProps · 토스트 · 도감), 마을에 서는 것만 새 것으로 바뀐다 → shownProps */
export const PROP_SUPERSEDED_BY = { front_bench: 'front_bread_bench', shops_milk_lamp: 'shops_jam_lamp' };
/** 마을에 실제로 세울 소품: 갈아 끼운 앞 단계 소품은 뺀다 */
export const shownProps = (ids) => ids.filter((id) => !ids.includes(PROP_SUPERSEDED_BY[id]));
