import { SHOP_STICKERS } from '../data/stickers.js';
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

// ── 손님 동선 (겹침 0) ──
// 손님은 진열대 앞 자리(GUEST_SPOTS)에만 선다. 드나들 때는 화면 아래 통로(LANE_Y)로만 다니고, 통로는 한 번에 한 마리만 쓴다.
// 손님 키 138 → 자리에 선 손님(바닥 548)과 통로의 손님(바닥 692)은 위아래로 겹치지 않는다.
export const GUEST_H = 138;
export const GUEST_SPOTS = [{ x: 590, y: 548 }, { x: 715, y: 548 }, { x: 840, y: 548 }]; // 간격 125: 가장 큰 비밀 고양이(몸 폭 약 124)도 겹치지 않게
export const LANE_Y = 692;
// 내 고양이가 돌아다니는 구역(재료 창고 · 오븐 앞). 손님 자리 · 통로와 겹치지 않는다.
// 실내 그림의 왼쪽 유리장·화분 밖, 첫 손님(x=590)의 왼쪽. 치즈와 도움말이 겹치지 않는다.
export const CAT_ZONE = { l: 350, r: 420 };
export const shopRight = () => W + Math.min(0, VIEW.ox - VIEW.sr) - 6;
export const townSignX = () => Math.min(ST.door.x, shopRight() - 55);
export const towerSignX = () => Math.min(ST.tower.x, shopRight() - 76);
// 오른쪽 빵장. 안내판과 가격은 서 있는 직원 머리, 입구의 손님 통로 위에 둔다.
export const TOWER_SIGN_Y = 176;
// 캣타워를 산 뒤에는 고양이가 앉는 높이를 비우고 원래 가격표 자리에 마을 입구를 둔다.
export const townSignY = hasTower => hasTower ? TOWER_SIGN_Y : 365;
export const COUNTER_SIGN = { x: 1000, y: 269 };

// 꾸미기 가구 자리 (data/decor.js 의 slot). 바닥 가구의 y 는 바닥에 닿는 아랫변.
export const DECOR_POS = {
  plant:   { x: 210, y: 613 },
  rug:     { x: 560, y: 626 },  // 바닥의 큰 러그 자리를 덮는다
  // 상단 지갑·목표·메뉴의 가장 낮은 리본과 오븐 팻말 사이의 벽.
  frame:   { x: 449, y: 154 },
  menu:    { x: 960, y: 174 },
  cushion: { x: 872, y: 614 },
  vase:    { x: 1054, y: 226 },
  garland: { x: 682, y: 112 },
  lamp:    { x: 702, y: 205 },
  // 그림 속 선반에는 실제 가구 윗면이 없다. 소품은 자신의 밑변으로 정렬한다.
  register: { x: 925,  y: 380 },
  jar:      { x: 1086, y: 371 },
  donut:    { x: 361,  y: 189 },
  dome:     { x: 919,  y: 438 },
  cake:     { x: 168,  y: 257 },
  pin:      { x: 268,  y: 308 },
  chalk:    { x: 83,   y: 606 },
  jam:      { x: 146,  y: 673 },
  tray:     { x: 94,   y: 257 },
  bowl:     { x: 486,  y: 304 },
  stand:    { x: 237,  y: 257 },
  eggs:     { x: 488,  y: 520 },
  // 파스텔 스티커 꾸미기(data/stickers.js SHOP_STICKERS) — x · y · h · layer 는 거기서
  ...Object.fromEntries(SHOP_STICKERS.map((t) => [`stk_${t.name}`, { x: t.x, y: t.y, h: t.h, layer: t.layer, sticker: t.name }])),
};
// 먼지가 생기는 바닥 자리 (손님 · 고양이 발밑을 피한 곳)
export const DUST_SPOTS = [[700, 588], [640, 610], [760, 640], [905, 612], [540, 668], [1010, 650], [120, 640], [860, 680]];
export const COIN_FROM = { x: 958, y: 404 }; // 수익 틱마다 코인이 튀어나오는 곳 (계산대 금전등록기)

// 업그레이드(⬆) 배지 위치
export const BADGE = {
  pantry:  { x: 228,  y: 268 },
  oven:    { x: 458,  y: 302 },
  shelf:   { x: 880,  y: 205 },
  counter: { x: 900, y: COUNTER_SIGN.y },
};

// 진열대 슬롯: 3열 x 2단. y 는 빵이 놓이는 선반 윗면.
export function slotPos(i) {
  return { x: ST.shelf.x + ((i % 3) - 1) * 122, y: i < 3 ? 322 : 448 };
}

// 오븐 위 굽기 슬롯 말풍선
export function ovenSlotPos(i, n) {
  return { x: ST.oven.x + (i - (n - 1) / 2) * 70, y: 252 };
}

export const doorX = () => Math.max(1330, W + VIEW.ox + 60); // 손님이 드나드는 화면 밖 지점
export const FLYER = { get x() { return Math.min(1215, shopRight() - 60); }, y: 318 }; // 문에 붙는 '희귀 손님 초대' 전단지 말풍선 끝
export const HUD_GOLD = { x: 60, y: 38 }; // 코인이 날아가는 목적지

// 재료 창고의 칸(위에서부터 밀가루 · 우유 · 달걀). y 는 칸 바닥.
export const BIN_ROWS = [343, 413, 477];
export const binPos = (i) => ({ x: ST.pantry.x, y: BIN_ROWS[i] });
export const OVEN_DOOR = { x: ST.oven.x, y: ST.oven.y - 100 }; // 재료가 날아 들어가는 곳
