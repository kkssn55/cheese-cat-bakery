// 이야기 앨범(앨범 › 이야기 탭): GPT 에셋 4–29차 중 기능 화면에 쓰지 않은 그림 173장 + 표지.
// 그림은 www/assets/img/story/<kind>_<id>.avif (tools/gpt_story_import.py), 이 파일이 목록 · 제목 · 해금 조건의 기준이다.
// 해금: 장면 · 스티커는 맞이한 손님 수(S.stats.visits)로 차례차례, 명절 · 계절 카드는 그 달에 게임을 하면,
// 인생 카드는 진행(호감도 · 가게 단계 · 직원)으로. 한 번 열린 것은 S.story[id] 에 시각을 남겨 계속 열려 있다.

const DIR = 'assets/img/story/';

// 장면 104장: 순서대로 손님 30마리마다 하나씩(첫 장면은 손님 10마리). 엔딩은 마지막.
const SCENE_LIST = [
  ['rainy_day', '비 오는 날'], ['bread_parade', '빵 축제 행진'], ['bubble_bath', '거품 목욕'], ['birthday_party', '생일 파티'],
  ['town_map', '마을 지도'], ['expansion', '가게 넓히기'], ['nap_time', '다 같이 낮잠'], ['delivery', '빵 배달'],
  ['marong_salon', '마롱의 살롱'], ['bake_duel', '빵 대결'], ['cheer', '응원단'], ['yoga', '고양이 요가'],
  ['bread_4cut', '빵 굽기 4컷'], ['post_office', '우체국'], ['library', '도서관'], ['camping', '캠핑'],
  ['fishing', '낚시'], ['choir', '합창단'], ['flower_shop', '꽃집'], ['picnic', '소풍'],
  ['painting', '그림 그리기'], ['ballet', '발레'], ['orchestra', '오케스트라'], ['cafe', '카페'],
  ['swimming', '수영장'], ['skating', '스케이트'], ['magic_show', '마술쇼'], ['band', '밴드 공연'],
  ['bakery_front', '빵집 앞'], ['circus', '서커스'], ['ski', '스키장'], ['cooking_contest', '요리 대회'],
  ['theater', '연극'], ['bakery_night', '밤의 빵집'], ['space', '우주 여행'], ['surfing', '서핑'],
  ['fashion_show', '패션쇼'], ['cinema', '영화관'], ['bookstore', '서점'], ['explore', '탐험'],
  ['farming', '농사'], ['birthday_cake', '생일 케이크'], ['zoo', '동물원'], ['pharmacy', '약국'],
  ['pirate', '해적'], ['garden', '정원'], ['cookie_baking', '쿠키 굽기'], ['aquarium', '수족관'],
  ['hair_salon', '미용실'], ['knight', '기사'], ['hiking', '등산'], ['pizza', '피자'],
  ['amusement_park', '놀이공원'], ['hospital', '병원'], ['wizard', '마법사'], ['bicycle', '자전거'],
  ['sandwich', '샌드위치'], ['train_trip', '기차 여행'],
  ['fire_station', '소방서'], ['astronaut', '우주비행사'], ['skateboard', '스케이트보드'], ['hamburger', '햄버거'],
  ['airplane_trip', '비행기 여행'], ['police', '경찰서'], ['detective', '탐정'], ['roller_skate', '롤러스케이트'],
  ['taco', '타코'], ['ship_trip', '배 여행'],
  ['post_office_inside', '우체국 안'], ['doctor', '의사'], ['kickboard', '킥보드'], ['sushi', '스시'],
  ['balloon_trip', '열기구 여행'],
  ['bank', '은행'], ['firefighter', '소방관'], ['hula_hoop', '훌라후프'], ['ramen', '라면'],
  ['camping_car', '캠핑카'],
  ['library_inside', '도서관 안'], ['teacher', '선생님'], ['jump_rope', '줄넘기'], ['pancake', '팬케이크'],
  ['subway_trip', '지하철 여행'],
  ['cafe_inside', '카페 안'], ['nurse', '간호사'], ['badminton', '배드민턴'], ['waffle', '와플'],
  ['bus_trip', '버스 여행'],
  ['flower_shop_inside', '꽃집 안'], ['pharmacist', '약사'], ['table_tennis', '탁구'], ['donut', '도넛'],
  ['taxi_trip', '택시 여행'],
  ['bookstore_inside', '서점 안'], ['vet', '수의사'], ['bowling', '볼링'], ['cake_decorating', '케이크 장식'],
  ['flower_train', '꽃길 기차'],
  ['pharmacy_inside', '약국 안'], ['mail_carrier', '우체부'], ['golf', '골프'], ['macaron', '마카롱'],
  ['sky_flight', '구름 위 비행'], ['ending', '모두 모여 엔딩'],
];
export const sceneVisits = (i) => (i === 0 ? 10 : i * 30);
export const SCENES = SCENE_LIST.map(([id, title], i) => {
  const n = sceneVisits(i);
  return { id, title, kind: 'scene', src: `${DIR}scene_${id}.avif`, hint: `손님 ${n}마리`, cond: (S) => S.stats.visits >= n };
});

// 카드 40장: 명절 · 계절(month: 열리는 달 1–12) · 인생 이벤트(cond)
const inMonth = (...ms) => (S, now) => ms.includes(now.getMonth() + 1);
const CARD_LIST = [
  ['opening', '개업', '첫 손님 맞이', (S) => S.stats.visits >= 1],
  ['invite', '친구 초대', '손님 50마리', (S) => S.stats.visits >= 50],
  ['moving', '이사', '가게 2단계', (S) => S.shopLv >= 2],
  ['job', '취업', '정직원 고용', (S) => Object.values(S.staff).some(Boolean)],
  ['entrance', '입학', '호감도 Lv.2', (S) => S.cat.level >= 2],
  ['entrance_school', '입학 첫날', '호감도 Lv.2', (S) => S.cat.level >= 2],
  ['graduation', '졸업', '호감도 Lv.5', (S) => S.cat.level >= 5],
  ['graduation_cap', '졸업 학사모', '호감도 Lv.5', (S) => S.cat.level >= 5],
  ['promotion', '승진', '가게 3단계', (S) => S.shopLv >= 3],
  ['bread_festival', '빵 축제 포스터', '손님 300마리', (S) => S.stats.visits >= 300],
  ['wedding', '결혼', '호감도 Lv.8', (S) => S.cat.level >= 8],
  ['birth', '출산', '호감도 Lv.10', (S) => S.cat.level >= 10],
  ['interview', '면접', '정직원 2명', (S) => Object.values(S.staff).filter(Boolean).length >= 2],
  ['thanks', '감사', '손님 1000마리', (S) => S.stats.visits >= 1000],
  ['birthday', '가게 생일', '가게 연 지 30일', (S, now) => now.getTime() - (S.createdAt || now.getTime()) >= 30 * 864e5],
  ['new_year', '새해', '1월에 열려요', inMonth(1)],
  ['seollal', '설날', '1–2월에 열려요', inMonth(1, 2)],
  ['valentine', '발렌타인', '2월에 열려요', inMonth(2)],
  ['valentine_choco', '발렌타인 초콜릿', '2월에 열려요', inMonth(2)],
  ['white_day', '화이트데이', '3월에 열려요', inMonth(3)],
  ['spring', '봄', '3–5월에 열려요', inMonth(3, 4, 5)],
  ['spring_garden', '봄 꽃밭', '3–5월에 열려요', inMonth(3, 4, 5)],
  ['childrens_day', '어린이날', '5월에 열려요', inMonth(5)],
  ['childrens_balloons', '어린이날 풍선', '5월에 열려요', inMonth(5)],
  ['parents_day', '어버이날', '5월에 열려요', inMonth(5)],
  ['parents_bouquet', '어버이날 꽃다발', '5월에 열려요', inMonth(5)],
  ['teachers_day', '스승의 날', '5월에 열려요', inMonth(5)],
  ['teachers_letter', '스승의 날 편지', '5월에 열려요', inMonth(5)],
  ['summer', '여름', '7–8월에 열려요', inMonth(7, 8)],
  ['summer_watermelon', '여름 수박', '7–8월에 열려요', inMonth(7, 8)],
  ['chuseok', '추석', '9월에 열려요', inMonth(9)],
  ['exam', '수능 응원', '11월에 열려요', inMonth(11)],
  ['autumn', '가을', '9–11월에 열려요', inMonth(9, 10, 11)],
  ['autumn_tea', '가을 찻자리', '9–11월에 열려요', inMonth(9, 10, 11)],
  ['halloween', '할로윈', '10월에 열려요', inMonth(10)],
  ['halloween_costume', '할로윈 분장', '10월에 열려요', inMonth(10)],
  ['winter', '겨울', '12–2월에 열려요', inMonth(12, 1, 2)],
  ['winter_snowman', '겨울 눈사람', '12–2월에 열려요', inMonth(12, 1, 2)],
  ['xmas', '크리스마스', '12월에 열려요', inMonth(12)],
  ['xmas_party', '크리스마스 파티', '12월에 열려요', inMonth(12)],
];
export const STORY_CARDS = CARD_LIST.map(([id, title, hint, cond]) => ({ id, title, hint, cond, kind: 'card', src: `${DIR}card_${id}.avif` }));

// 스티커 시트 29장: 손님 15마리부터 40마리마다 한 장
const SHEET_LIST = [
  ['buildings', '마을 건물'], ['props', '마을 소품'], ['frames', '말풍선 · 틀'], ['orders', '주문 말풍선'],
  ['staff_faces', '직원 표정'], ['regulars', '단골손님'], ['recipe_cards', '레시피 카드'], ['wardrobe', '옷장'],
  ['stamps', '발바닥 도장'], ['badges', '배지'], ['signs', '가게 간판'], ['hair', '헤어'],
  ['glasses', '안경'], ['hats', '모자'], ['shoes', '신발'], ['bags', '가방'],
  ['necklaces', '목걸이'], ['earrings', '귀걸이'], ['bracelets', '팔찌'], ['rings', '반지'],
  ['watches', '시계'], ['sunglasses', '선글라스'], ['headbands', '머리띠'], ['scarves', '스카프'],
  ['gloves', '장갑'], ['socks', '양말'], ['umbrellas', '우산'], ['fans', '부채'],
  ['handkerchiefs', '손수건'],
];
export const sheetVisits = (i) => 15 + i * 40;
export const STICKER_SHEETS = SHEET_LIST.map(([id, title], i) => {
  const n = sheetVisits(i);
  return { id, title, kind: 'sheet', src: `${DIR}sheet_${id}.avif`, hint: `손님 ${n}마리`, cond: (S) => S.stats.visits >= n };
});

export const STORY_COVER = `${DIR}cover_album_cover.avif`;
export const STORY_ALL = [...SCENES, ...STORY_CARDS, ...STICKER_SHEETS];
export const STORY_SECTIONS = [
  { id: 'scene', title: '장면', items: SCENES },
  { id: 'card', title: '카드', items: STORY_CARDS },
  { id: 'sheet', title: '스티커', items: STICKER_SHEETS },
];
const key = (it) => `${it.kind}_${it.id}`;

/** 지금 조건을 채운 것을 S.story 에 기록하고 새로 열린 것을 돌려준다(달 카드는 그 달이 지나도 남는다) */
export function checkStory(S, now = new Date()) {
  S.story ||= {};
  const fresh = [];
  for (const it of STORY_ALL) {
    const k = key(it);
    if (!S.story[k] && it.cond(S, now)) { S.story[k] = now.getTime(); fresh.push(it); }
  }
  return fresh;
}
export const storyOpen = (S, it) => !!S.story?.[key(it)];
export const storyCount = (S) => STORY_ALL.filter((it) => storyOpen(S, it)).length;
