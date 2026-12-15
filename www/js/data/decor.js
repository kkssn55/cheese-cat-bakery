import { SHOP_STICKERS } from './stickers.js';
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
  // 12-15 Drive 'cheese-cat tripo' 가게 소품 8종(3D, props.json 의 decor_<slot>): 젤리 전용 수집 장식(수익 +1% 씩) — 골드 성장 곡선 · 이상 감지 한도(idle_sim)는 그대로.
  // 각자 자리 하나. 계산대 위 둘(금전등록기 · 쿠키 병)은 사면 2D 그림 대신 3D 로 바뀐다. 3D 를 못 쓰는 기기에선 그리지 않는다(2D 그대로).
  { id: 'register1', slot: 'register', tier: 1, name: '레트로 금전등록기', bonus: 0.01, gems: 40, glb: true },
  { id: 'jar1',      slot: 'jar',      tier: 1, name: '쿠키 유리병',     bonus: 0.01, gems: 40, glb: true },
  { id: 'donut1',    slot: 'donut',    tier: 1, name: '도넛 탑',         bonus: 0.01, gems: 60, glb: true },
  { id: 'dome1',     slot: 'dome',     tier: 1, name: '유리 돔 타르트',  bonus: 0.01, gems: 50, glb: true },
  { id: 'cake1',     slot: 'cake',     tier: 1, name: '생일 케이크',     bonus: 0.01, gems: 60, glb: true },
  { id: 'pin1',      slot: 'pin',      tier: 1, name: '밀대와 반죽',     bonus: 0.01, gems: 40, glb: true },
  { id: 'chalk1',    slot: 'chalk',    tier: 1, name: '입간판 칠판',     bonus: 0.01, gems: 60, glb: true },
  { id: 'jam1',      slot: 'jam',      tier: 1, name: '잼 진열장',       bonus: 0.01, gems: 70, glb: true },
  // 12-15 3차: Drive 2차 대조 때 '물건에 얼굴'로 빼 두었던 빵집 도구 4종(사용자 "321개 전부 반영") — 가게 꾸미기 3D 로
  { id: 'tray1',     slot: 'tray',     tier: 1, name: '크루아상 쟁반',   bonus: 0.01, gems: 40, glb: true },
  { id: 'bowl1',     slot: 'bowl',     tier: 1, name: '반죽 그릇',       bonus: 0.01, gems: 40, glb: true },
  { id: 'stand1',    slot: 'stand',    tier: 1, name: '컵케이크 3단 스탠드', bonus: 0.01, gems: 60, glb: true },
  { id: 'eggs1',     slot: 'eggs',     tier: 1, name: '달걀 밀짚 바구니', bonus: 0.01, gems: 50, glb: true },
  // 12-15 Tripo 이미지 합격본(파스텔 스티커) 가게 꾸미기 17종 — 2D 그림(data/stickers.js SHOP_STICKERS: 자리 · 키), 자리마다 하나 · 젤리 전용 · 꾸미기만(수익 그대로)
  // 파스텔 스티커 꾸미기(12-15): 보기만 바뀌고 수익 배율은 그대로(bonus 0) — 17개가 다 +1% 면 최대 수익이 서버 이상 감지 한도(goldBurst)를 넘는다
  ...SHOP_STICKERS.map((t) => ({ id: `stk_${t.name}1`, slot: `stk_${t.name}`, tier: 1, name: t.label, bonus: 0, gems: t.gems, sticker: t.name })),
];
export const DECOR_BY_ID = Object.fromEntries(DECOR.map((d) => [d.id, d]));
export const DECOR_SLOTS = [...new Set(DECOR.map((d) => d.slot))];
