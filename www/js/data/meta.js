// 수집/성장 · 방치 · BM 데이터: 아르바이트생, 가게 확장, 테마, 냥패스, 출석, 미션, 이벤트.
// 숫자 조정은 여기서만 한다. 뽑기(가챠)와 전면 광고는 두지 않는다.

// 아르바이트생: 처음엔 모두 잠겨 있고, 골드 또는 젤리로 데려온다. needShop = 필요한 가게 단계.
// tint = 기본 고양이 그림의 색을 돌려 만든 임시 스프라이트 (정식 아트가 오면 img 로 교체).
// art: GPT 직원 고양이 시트(12-16) 손그림 — 있으면 그 그림을 납작한 스티커처럼 쓰고(face = 그림이 보는 쪽), 못 읽으면 base 를 tint 로 물들인 퍼펫
export const HELPERS = [
  { id: 'latte', name: '라떼', role: '홍보 알바', desc: '수익 +15% · 손님이 자주 와요', base: 'milk',   tint: { h: 28, s: 0.5, l: -0.06 },  art: 'helper_latte', face: -1, gold: 1500,   gems: 120, needShop: 2, pos: [960, 520] },
  { id: 'mocha', name: '모카', role: '포장 알바', desc: '수익 +20%',                 base: 'choco',  tint: { h: 0, s: -0.55, l: 0.1 },   art: 'helper_mocha', face: 1, gold: 4000,   gems: 200, needShop: 2, pos: [1150, 505] },
  { id: 'berry', name: '베리', role: '청소 알바', desc: '수익 +10% · 먼지가 덜 쌓여요', base: 'milk', tint: { h: -35, s: 0.7, l: -0.04 }, art: 'helper_berry', face: -1, gold: 9000,   gems: 300, needShop: 3, pos: [50, 705] },
  { id: 'mint',  name: '민트', role: '야간 알바', desc: '수익 +25%',                 base: 'calico', tint: { h: 110, s: -0.2, l: 0.03 }, gold: 20000,  gems: 450, needShop: 4, pos: [150, 705] },
  { id: 'star',  name: '별이', role: '인기 알바', desc: '수익 +35%',                 base: 'cheese', tint: { h: 215, s: -0.1, l: 0.05 }, gold: 0,      gems: 900, needShop: 3, pos: [1170, 552] },
];
export const HELPER_BY_ID = Object.fromEntries(HELPERS.map((h) => [h.id, h]));

// 가게 확장: cost = 이 단계로 올라가는 비용, stationCap = 설비 최고 레벨
export const SHOP_LEVELS = [
  { lv: 1, name: '동네 빵집',       cost: 0,      stationCap: 6 },
  { lv: 2, name: '골목 맛집',       cost: 1200,   stationCap: 9 },
  { lv: 3, name: '인기 베이커리',   cost: 6000,   stationCap: 12 },
  { lv: 4, name: '유명 베이커리',   cost: 25000,  stationCap: 14 },
  { lv: 5, name: '치즈냥 본점',     cost: 80000,  stationCap: 15 },
];

// 테마: tint = 배경에 입히는 색. via: 'gems' | 'pack'(테마팩) | 'pass'(냥패스 보상)
export const THEMES = [
  { id: 'classic',    name: '버터 크림', tint: null,      alpha: 0,    via: 'free' },
  { id: 'strawberry', name: '딸기 우유', tint: '#ff8fb0', alpha: 0.5,  via: 'gems', gems: 300, pack: true },
  { id: 'mintchoco',  name: '민트 초코', tint: '#6fd0b4', alpha: 0.5,  via: 'gems', gems: 300, pack: true },
  { id: 'sakura',     name: '벚꽃 봄날', tint: '#f7a8d8', alpha: 0.62, via: 'pack', pack: true },
  { id: 'starnight',  name: '별밤 라벤더', tint: '#9a8cf0', alpha: 0.55, via: 'pass' },
];
export const THEME_BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t]));

// 행동력: 미니게임에 쓴다
export const ENERGY_MAX = 30;
export const ENERGY_REGEN_SEC = 180;
export const MINI_COST = 5;
export const AD_LIMIT = { energy: 3, gems: 3, boost: 5, guest: 3 }; // 하루 보상형 광고 횟수
// 광고는 전부 '선택형 보상 광고'다. 화면을 가리거나 흐름을 끊지 않고, 필요한 순간 그 자리에만 작게 둔다:
//  guest = 희귀 손님 초대(문 앞 전단지, 가끔) · 오프라인 2배 · 행동력 충전(오븐 미니게임) · 수익 2배(10분)
export const FLYER_GOAL = 8;        // 이 목표 이후부터 전단지가 나타난다
export const FLYER_SHOW_SEC = 35;   // 전단지가 떠 있는 시간
export const AD_ENERGY = 10, AD_GEMS = 10, BOOST_SEC = 600, BOOST_MULT = 2;
export const ENERGY_GEM_COST = 30; // 젤리로 행동력 가득 채우기

// 7일 출석 (끝나면 처음부터)
export const ATTEND = [
  { gold: 300 }, { gems: 10 }, { energy: 15 }, { gold: 1500 }, { gems: 20 }, { energy: 30 }, { gems: 50 },
];

// 일일 미션
export const MISSIONS = [
  { id: 'visit', name: '손님 20마리 맞이하기', goal: 20, gems: 10, xp: 40 },
  { id: 'pet',   name: '고양이 10번 쓰다듬기', goal: 10, gems: 5,  xp: 30 },
  { id: 'rush',  name: '오븐 러시 1번 하기',   goal: 1,  gems: 5,  xp: 30 },
  { id: 'clean', name: '먼지 5번 치우기',      goal: 5,  gems: 5,  xp: 30 },
  { id: 'deco',  name: '마을 꾸미기 3번 하기',  goal: 3,  gems: 5,  xp: 30, token: 20 },
  { id: 'gift',  name: '마을 산책 선물 2개 줍기', goal: 2, gems: 5,  xp: 30, token: 20 },
];
/** 일일 미션을 받으면 시즌 토큰도 준다(미션에 token 이 없으면 이만큼) — 무과금 시즌 장식 수급 */
export const MISSION_TOKEN = 10;
/** 무료로 냥젤리를 모으는 길(상점 · 꾸미기 상점에 늘 보인다) */
export const FREE_GEMS = ['출석 7일', '일일 미션', '냥패스 무료 트랙', '세트 완성 보상', '보상형 광고(선택)'];

// 냥패스: 한 달 시즌, 레벨당 100 XP. free = 누구나, paid = 냥패스 구매자
export const PASS_XP = 100;
export const PASS = [
  { free: { gold: 500 },   paid: { gems: 50 } },
  { free: { energy: 10 },  paid: { gold: 3000 } },
  { free: { gems: 5, token: 100 }, paid: { gems: 50 } },
  { free: { gold: 1500 },  paid: { energy: 30 } },
  { free: { gems: 10 },    paid: { gems: 80 } },
  { free: { gold: 4000 },  paid: { gold: 15000 } },
  { free: { energy: 20, token: 150 }, paid: { gems: 80 } },
  { free: { gems: 10 },    paid: { gold: 40000 } },
  { free: { gold: 10000 }, paid: { gems: 120, theme: 'starnight' } },
  { free: { gems: 20, token: 200 }, paid: { landmark: true, gems: 150 } }, // 최종 보상: 이번 달 시즌 랜드마크 장식(data/town_deco.js passLandmark)
];

// 상시 이벤트 (기기 시각 기준). active(Date) 가 true 인 동안 효과 적용.
export const EVENTS = [
  { id: 'weekend', name: '주말 빵 축제', desc: '토·일 수익 +30%', price: 1.3, active: (d) => d.getDay() === 0 || d.getDay() === 6 },
  { id: 'happy',   name: '저녁 해피아워', desc: '19~21시 손님 북적 · 수익 +20%', visit: 1.5, price: 1.2, active: (d) => d.getHours() >= 19 && d.getHours() < 21 },
  { id: 'brunch',  name: '브런치 타임',   desc: '11~13시 오븐 러시 보상 +30%', rush: 1.3, active: (d) => d.getHours() >= 11 && d.getHours() < 13 },
];
export const activeEvents = (d = new Date()) => EVENTS.filter((e) => e.active(d));

export const rewardText = (r) => [
  r.gold && `골드 ${r.gold.toLocaleString('ko-KR')}`, r.gems && `냥젤리 ${r.gems}`, r.energy && `행동력 ${r.energy}`,
  r.token && `시즌 토큰 ${r.token}`, r.landmark && '시즌 랜드마크', r.deco && `장식 ${r.deco.length}개`,
  r.theme && `테마 '${THEME_BY_ID[r.theme].name}'`,
].filter(Boolean).join(' + ');
