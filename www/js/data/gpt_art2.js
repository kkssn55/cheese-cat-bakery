// GPT 에셋 2차(12-16, 파스텔 크레용 손그림 · 메인 치즈) 쓰임표. 그림은 tools/gpt_art2_import.py 가 art/gpt/ 원본에서 만든다.
//  - 실내 배경 → 이웃 가게 그림 배경(ui/social_ui.js shopArt) · 마을 광장 → 마을 여는 동안(.town-loading) · 친구 방문 → 이웃 '놀러가기' 머리
//  - 직원 고양이 시트 → 알바생 라떼 · 베리 · 모카 그림(data/meta.js art) + 치즈 셰프(마을 여는 중)
//  - 디저트 12종 → 놀이(빵 받기 · 짝 맞추기) · 가구 8종 → 교감 방 테마 '빵집 카페'(data/stickers.js ROOM_THEMES)
//  - 크리스마스 → 12월 타이틀(#title.xmas) · 뽑기 기계 그림은 쓰지 않는다(AGENTS.md 뽑기 없음 — 사람이 정함)
export const DESSERT_DIR = 'assets/img/desserts/';
export const DESSERTS = [
  { id: 'croissant', name: '크루아상' }, { id: 'bread_loaf', name: '식빵' }, { id: 'baguette', name: '바게트' },
  { id: 'cupcake', name: '컵케이크' }, { id: 'shortcake', name: '딸기 쇼트케이크' }, { id: 'choco_donut', name: '초코 도넛' },
  { id: 'macaron', name: '마카롱' }, { id: 'cookie', name: '초코칩 쿠키' }, { id: 'cheesecake', name: '치즈케이크' },
  { id: 'pudding', name: '푸딩' }, { id: 'fruit_tart', name: '과일 타르트' }, { id: 'cinnamon_roll', name: '시나몬 롤' },
];
/** 짝 맞추기 한 판에 쓰는 디저트 수(카드 = 2배). 점수식(ui/minigames.js)은 빵 6종일 때와 같다 */
export const MATCH_PAIRS = 6;
/** 달(0–11) → 타이틀 시즌. 12월 크리스마스(2차) · 3–5월 봄(3차) · 1–2월 겨울 · 6–8월 여름 · 9 · 11월 가을 · 10월 할로윈(4차) */
export const SEASON_BY_MONTH = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'halloween', 'autumn', 'xmas'];
export const TITLE_SEASONS = [...new Set(SEASON_BY_MONTH)];
export const titleSeason = (d = new Date()) => SEASON_BY_MONTH[d.getMonth()];
