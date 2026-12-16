// 고양이 직원. sprite = assets/img/cats/<sprite>.png
// 반자동 수익 배율을 올려 준다 (core/idle.js staffBonus: 레벨 1 기준, 레벨당 +25%).
export const STAFF = [
  { id: 'milk',   name: '밀크',   sprite: 'milk',   role: '재료 담당', cost: 150,
    desc: '재료를 챙겨 줘요 · 수익 +20%' },
  { id: 'calico', name: '삼색이', sprite: 'calico', role: '계산 담당', cost: 400,
    desc: '손님을 맞아 줘요 · 수익 +25%' },
  { id: 'choco',  name: '초코',   sprite: 'choco',  role: '제빵 보조', cost: 900,
    desc: '빵을 구워 채워 줘요 · 수익 +30%' },
  // 크림(12-16 GPT 표정 시트의 크림 고양이): 표정 9종(art.js CREAM_FACES)을 상황마다 바꿔 짓는다.
  //  perk 'love': 수익 대신 쓰다듬기 호감도를 올린다(core/rules.js loveBonus). 수익 배율을 더하면 최대 수익이
  //  서버 이상 감지 한도(firebase/functions/detect.js goldBurst 4,000,000)를 넘는다(직원 넷 Lv.10 → 472만) — data/decor.js 스티커 꾸미기와 같은 이유
  { id: 'cream',  name: '크림',   sprite: 'cream',  role: '디저트 담당', cost: 2000, perk: 'love',
    desc: '디저트로 기분을 띄워요 · 쓰다듬기 호감도 +25%' },
];
export const STAFF_BY_ID = Object.fromEntries(STAFF.map((s) => [s.id, s]));
