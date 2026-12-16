// 내 고양이 육성 데이터: 간식, 꾸미기(액세서리), 포토카드
export const TREATS = [
  { id: 'churu', name: '츄르',       cost: 15,   love: 12,  mood: 10 },
  { id: 'tuna',  name: '참치캔',     cost: 80,   love: 45,  mood: 25 },
  { id: 'cake',  name: '고양이 케이크', cost: 400,  love: 160, mood: 50 },
];

// needLv: 해금되는 호감도 레벨. iap: 해당 상품 보유 시에만 해금.
export const ACCESSORIES = [
  { id: 'none',    name: '기본',      needLv: 1 },
  { id: 'flower',  name: '꽃핀',      needLv: 2 },
  { id: 'ribbon_red', name: '빨간 리본', needLv: 3 }, // 12-16 손그림 액세서리 시트
  { id: 'glasses', name: '동글 안경', needLv: 4 },
  { id: 'ribbon',  name: '분홍 리본', needLv: 6 },
  { id: 'star_glasses', name: '별 안경', needLv: 7 }, // 12-16 손그림 액세서리 시트
  { id: 'star',    name: '별 브로치', needLv: 8 },
  { id: 'crown',   name: '왕관',      iap: 'starterPack', from: '스타터 팩' },
  { id: 'beret',   name: '딸기 베레모', iap: 'costumeBerry', from: '의상' },
];

// 포토카드: cond(S) 가 true 가 되는 순간 획득.
export const CARDS = [
  { id: 'open',     title: '오픈 기념',     hint: '베이커리 오픈',       cat: 'cheese', bread: 'cheese_bread',    bg: ['#ffe9c9', '#ffd0c2'], cond: (S) => !!S.cat.name },
  { id: 'first',    title: '첫 손님',       hint: '첫 판매 달성',        cat: 'cheese', bread: 'croissant',       bg: ['#fff3c4', '#ffdca8'], cond: (S) => S.stats.served >= 1 },
  { id: 'sold100',  title: '빵 100개!',     hint: '빵 100개 판매',       cat: 'cheese', bread: 'melon_pan',       bg: ['#e4f4d4', '#fff0c2'], cond: (S) => S.stats.sold >= 100 },
  { id: 'love3',    title: '친해졌어요',    hint: '호감도 Lv.3',         cat: 'cheese', bread: 'choco_donut',     bg: ['#ffd9e0', '#ffeccf'], cond: (S) => S.cat.level >= 3 },
  { id: 'love6',    title: '단짝 친구',     hint: '호감도 Lv.6',         cat: 'cheese', bread: 'strawberry_cake', bg: ['#ffcfd8', '#e9d9ff'], cond: (S) => S.cat.level >= 6 },
  { id: 'milk',     title: '밀크 입사',     hint: '밀크 고용',           cat: 'milk',   bread: 'baguette',        bg: ['#d9ecfb', '#fff6e0'], cond: (S) => S.staff.milk },
  { id: 'calico',   title: '삼색이 입사',   hint: '삼색이 고용',         cat: 'calico', bread: 'croissant',       bg: ['#ffe6bf', '#f4d9c4'], cond: (S) => S.staff.calico },
  { id: 'choco',    title: '초코 입사',     hint: '초코 고용',           cat: 'choco',  bread: 'choco_donut',     bg: ['#ffd6dc', '#f1d6c2'], cond: (S) => S.staff.choco },
  { id: 'allbread', title: '빵 박사',       hint: '빵 6종 모두 해금',    cat: 'cheese', bread: 'strawberry_cake', bg: ['#fff1b8', '#ffd3b0'], cond: (S) => Object.values(S.breads).every((b) => b.unlocked) },
  { id: 'photo',    title: '첫 사진',       hint: '사진 모드로 촬영',    cat: 'cheese', bread: 'melon_pan',       bg: ['#d9ecfb', '#ffe0ea'], cond: (S) => S.photos.length > 0 },
  { id: 'tower',    title: '캣타워 낮잠',   hint: '캣타워 설치',         cat: 'cheese', bread: 'baguette',        bg: ['#e9d9ff', '#ffe9c9'], cond: (S) => S.tower },
  { id: 'starter',  title: '스타터 한정',   hint: '스타터 팩 구매',      cat: 'cheese', bread: 'cheese_bread',    bg: ['#ffe27a', '#ffb7a8'], cond: (S) => S.iap.starterPack },
];
