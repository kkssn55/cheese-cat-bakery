// 꾸미기 가구. 사면 매장에 놓이고 수익 배율(bonus)이 오른다. 같은 자리(slot)는 하나만 놓인다.
// 자리마다 단계가 있어서 위 단계를 사면 그 자리의 그림과 배율이 바뀐다 (아래 단계는 따로 다시 사지 않는다).
// cost 는 골드, gems 가 있으면 젤리 전용(수집 · 프리미엄). 숫자 조정은 여기서만 한다.
export const DECOR = [
  { id: 'plant1',   slot: 'plant',   tier: 1, name: '작은 화분',     bonus: 0.05, cost: 40 },
  { id: 'plant2',   slot: 'plant',   tier: 2, name: '몬스테라',      bonus: 0.12, cost: 600 },
  { id: 'rug1',     slot: 'rug',     tier: 1, name: '체크 러그',     bonus: 0.06, cost: 70 },
  { id: 'rug2',     slot: 'rug',     tier: 2, name: '고양이 발자국 러그', bonus: 0.15, cost: 1500 },
  { id: 'frame1',   slot: 'frame',   tier: 1, name: '빵 그림 액자',  bonus: 0.05, cost: 120 },
  { id: 'frame2',   slot: 'frame',   tier: 2, name: '가족사진 액자', bonus: 0.12, cost: 2400 },
  { id: 'menu1',    slot: 'menu',    tier: 1, name: '칠판 메뉴판',   bonus: 0.08, cost: 260 },
  { id: 'cushion1', slot: 'cushion', tier: 1, name: '방석',          bonus: 0.06, cost: 400 },
  { id: 'cushion2', slot: 'cushion', tier: 2, name: '고양이 침대',   bonus: 0.14, cost: 3800 },
  { id: 'vase1',    slot: 'vase',    tier: 1, name: '튤립 꽃병',     bonus: 0.07, cost: 900 },
  { id: 'garland1', slot: 'garland', tier: 1, name: '가랜드',        bonus: 0.08, cost: 5200 },
  { id: 'lamp1',    slot: 'lamp',    tier: 1, name: '별 조명',       bonus: 0.20, gems: 120 },
];
export const DECOR_BY_ID = Object.fromEntries(DECOR.map((d) => [d.id, d]));
export const DECOR_SLOTS = [...new Set(DECOR.map((d) => d.slot))];
