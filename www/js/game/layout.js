// 씬 좌표계: 가로 1280 x 720 (16:9) 논리 픽셀. 모든 오브젝트 위치는 여기서 관리.
export const W = 1280, H = 720;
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
  return { x: ST.oven.x + (i - (n - 1) / 2) * 70, y: 252 };
}

export const queuePos = (i) => ({ x: 1005 - i * 82, y: 632 });
export const DOOR_X = 1330;
export const HUD_GOLD = { x: 60, y: 38 }; // 코인이 날아가는 목적지
