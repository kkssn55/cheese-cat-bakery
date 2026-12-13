// 고양이 직원. sprite = assets/img/cats/<sprite>.png
// 반자동 수익 배율을 올려 준다 (core/idle.js staffBonus: 레벨 1 기준, 레벨당 +25%).
export const STAFF = [
  { id: 'milk',   name: '밀크',   sprite: 'milk',   role: '재료 담당', cost: 150,
    desc: '재료를 챙겨 줘요 · 수익 +20%' },
  { id: 'calico', name: '삼색이', sprite: 'calico', role: '계산 담당', cost: 400,
    desc: '손님을 맞아 줘요 · 수익 +25%' },
  { id: 'choco',  name: '초코',   sprite: 'choco',  role: '제빵 보조', cost: 900,
    desc: '빵을 구워 채워 줘요 · 수익 +30%' },
];
export const STAFF_BY_ID = Object.fromEntries(STAFF.map((s) => [s.id, s]));
