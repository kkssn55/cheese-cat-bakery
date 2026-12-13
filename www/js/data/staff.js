// 고양이 직원. sprite = assets/img/cats/<sprite>.png
export const STAFF = [
  { id: 'milk',   name: '밀크',   sprite: 'milk',   role: '재료 담당', cost: 300,
    desc: '재료를 알아서 채워줘요' },
  { id: 'calico', name: '삼색이', sprite: 'calico', role: '계산 담당', cost: 800,
    desc: '손님 계산을 알아서 해줘요' },
  { id: 'choco',  name: '초코',   sprite: 'choco',  role: '제빵 보조', cost: 1500,
    desc: '빵을 굽고 진열대에 채워줘요' },
];
export const STAFF_BY_ID = Object.fromEntries(STAFF.map((s) => [s.id, s]));
