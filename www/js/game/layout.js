// 씬 좌표계: 가로 1280 x 720 (16:9) 논리 픽셀. 모든 오브젝트 위치는 여기서 관리.
export const W = 1280, H = 720;
// 실제 화면(논리 단위). 16:9 게임 영역은 가운데에 두고, 남는 좌우·위아래는 배경이 끝까지 채운다.
// ox/oy = 화면 왼쪽 위에서 게임 영역 (0,0) 까지의 거리. main.js fit() 이 갱신한다.
// sb = 아래쪽 세이프 에어리어(홈 인디케이터) 높이.
// sl/sr = 좌우 세이프 에어리어(노치). goal = 왼쪽 아래 '할 일' 바가 차지한 자리(게임 좌표, ui.js 가 갱신) — 이름표가 그 뒤로 숨지 않게 한다.
export const VIEW = { ox: 0, oy: 0, w: W, h: H, sb: 0, sl: 0, sr: 0, goal: null };
// 고양이 발밑에는 이름표(이름 Lv · 하트 막대)가 붙는다. 이름표까지 세이프 에어리어 안쪽에 들어오는 가장 아래 y.
export const CAT_LABEL_H = 48;
export const safeBottom = () => H + VIEW.oy - VIEW.sb;
export const catFloorMax = () => Math.min(690, safeBottom() - CAT_LABEL_H);
export const FLOOR_Y = 450; // 벽과 바닥의 경계

// x = 가로 중심, y = 바닥에 닿는 아랫변, w/h = 크기 (board 만 y 가 세로 중심)
export const ST = {
  pantry:  { x: 140,  y: 505, w: 190, h: 250 },
  oven:    { x: 370,  y: 505, w: 190, h: 215 },
  shelf:   { x: 690,  y: 505, w: 390, h: 310 },
  counter: { x: 1030, y: 565, w: 200, h: 125 },
  board:   { x: 262,  y: 135, w: 150, h: 110 },
  door:    { x: 1215, y: 452, w: 108, h: 245 },
  tower:   { x: 1196, y: 668, w: 150, h: 215 }, // 캣타워 (3D 소품)
};

// 업그레이드(⬆) 배지 위치
export const BADGE = {
  pantry:  { x: 228,  y: 268 },
  oven:    { x: 458,  y: 302 },
  shelf:   { x: 880,  y: 205 },
  counter: { x: 1126, y: 452 },
};

// 진열대 슬롯: 3열 x 2단. y 는 빵이 놓이는 선반 윗면.
export function slotPos(i) {
  return { x: ST.shelf.x + ((i % 3) - 1) * 122, y: i < 3 ? 322 : 448 };
}

// 오븐 위 굽기 슬롯 말풍선
export function ovenSlotPos(i, n) {
  return { x: ST.oven.x + 2 + (i - (n - 1) / 2) * 62, y: 224 };
}

// 바닥 동선: 왼쪽(창고·오븐 앞)은 내 고양이, 가운데(진열대 앞)는 빵을 고르는 손님, 오른쪽 앞줄은 계산 줄.
// 손님은 진열대의 빵과 재고 숫자를 가리지 않도록 진열대에서 한 걸음 떨어져 서고, 계산 줄은 그보다 앞(아래)에 선다.
export const CUST_H = 120; // 손님 키 (그림 높이)
export const CAT_ZONE = [350, 445]; // 내 고양이가 노는 가로 범위(오븐 앞): 손님도, 왼쪽 아래 '할 일' 표시도 가리지 않는다
export const queuePos = (i) => ({ x: 1050 - i * 76, y: 672 });
// 진열대 앞에서 빵을 고르며 기다리는 자리. 손님마다 하나씩 배정해 서로 겹쳐 서지 않게 한다.
// 한 줄 4칸 + 엇갈린 예비 3칸 (앞줄이 찼을 때만 쓴다). 오른쪽은 계산 줄 자리라 비워 둔다.
export const BROWSE_SPOTS = [
  ...[0, 1, 2, 3].map((k) => ({ x: 500 + k * 90, y: 622, row: 0 })),
  ...[0, 1, 2].map((k) => ({ x: 545 + k * 90, y: 648, row: 1 })),
];
export const WALK_Y = [590, 684]; // 손님이 서로 비켜 갈 때 벗어나지 않는 바닥 범위 (설비 앞 ~ 화면 아래)
export const ENTER_Y = [596, 610], LEAVE_Y = 640; // 들어오는 길 / 나가는 길 높이
export const doorX = () => Math.max(1330, W + VIEW.ox + 60); // 손님이 드나드는 화면 밖 지점
export const FLYER = { x: 1215, y: 318 }; // 문에 붙는 '희귀 손님 초대' 전단지 말풍선 끝
export const HUD_GOLD = { x: 60, y: 38 }; // 코인이 날아가는 목적지

// 재료 창고의 칸(위에서부터 밀가루 · 우유 · 달걀). y 는 칸 바닥.
export const BIN_ROWS = [343, 413, 477];
export const binPos = (i) => ({ x: ST.pantry.x, y: BIN_ROWS[i] });
export const OVEN_DOOR = { x: ST.oven.x, y: ST.oven.y - 100 }; // 재료가 날아 들어가는 곳
