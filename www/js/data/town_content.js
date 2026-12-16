// 마을 탑뷰 구역 콘텐츠: 구역이 열리는 조건 · 구역 단계(자라는 모습) · 단계마다 놓이는 건물/소품과 그 3D 슬롯.
// 순수 데이터와 계산만 있다(DOM · three.js 없음). 소품을 그리는 쪽은 game/town_props.js, 마을 화면은 ui/town.js
// (claude/fervent-pascal-5302mc, 통합 8 단계에서 들어온다 → docs/merge-checklist-v07.md 6장).
//
// 원칙
// - 구역 단계는 이미 하고 있는 진행(가게 단계 · 꾸미기 · 포토카드 · 손님 수 · 재료 창고 · 알바생 · 놀이 · 쓰다듬기)에서
//   저절로 정해진다. 새 재화 · 새 세이브 필드 · 서버 데이터가 없다. 단계는 줄지 않는다(줄지 않는 값만 쓴다).
// - 단계가 올라도 수익 배율은 그대로다(보기만 바뀐다) → 반자동 수익 · 오븐 러시 보상표(docs/DESIGN.md)가 그대로 맞다.
// - 광고 · 결제 · 뽑기와 묶지 않는다.
//
// 좌표는 마을 땅(XZ, 1 단위 ≈ 고양이 한 마리 폭). 구역 사각형은 data/town.js 의 ZONES.rect 와 같아야 한다
// (통합 뒤에는 그쪽을 import 하고 여기 사본을 지운다 — tools/town_content.test.mjs 가 사본끼리 대조).
import { ZONE_UNLOCK, landOwned, landState } from './town_land.js';
import { HYPER3D_GLB } from './town_hyper3d.js';

export const TOWN_ZONE_IDS = ['bakery', 'front', 'lot', 'plaza', 'shops', 'farm', 'station', 'park', 'homes'];

/** [x0, z0, x1, z1] — data/town.js ZONES.rect 사본 */
export const ZONE_RECT = {
  bakery: [-15, -13, -4, -5], front: [-15, -5, -4, 1], lot: [-3, -12, 5, -2], plaza: [7, -14, 18, -1],
  shops: [20, -13, 31, -1], farm: [-31, -14, -17, -2], station: [-31, 6, -21, 14], park: [-19, 7, 0, 20], homes: [7, 7, 31, 20],
};

/** 구역이 열리는 조건(12-15 땅 넓히기): 그 구역 땅이 내 땅이어야 한다(data/town_land.js — 할 일 조건 ZONE_UNLOCK + 맞닿음 + 코인으로 산다) */
export { ZONE_UNLOCK };
export const zoneOpen = (S, id) => landOwned(S, id);

const count = (o, f = Boolean) => Object.values(o || {}).filter(f).length;
/** 단계를 정하는 진행 값. 모두 줄지 않는 값이다 */
export const ZONE_METRICS = {
  shopLv:  { label: '가게 단계',     get: (S) => S.shopLv || 1 },
  decor:   { label: '꾸민 가구',     get: (S) => count(S.decor) },
  cards:   { label: '포토카드',      get: (S) => count(S.cards) },
  visits:  { label: '맞이한 손님',   get: (S) => S.stats?.visits || 0 },
  pantry:  { label: '재료 창고 레벨', get: (S) => S.stations?.pantry || 1 },
  helpers: { label: '알바생',        get: (S) => count(S.helpers) },
  plays:   { label: '놀이 횟수',     get: (S) => S.mini?.plays || 0 },
  pets:    { label: '쓰다듬기',      get: (S) => S.stats?.pets || 0 },
};

/**
 * 구역 단계. stages[0] 은 열린 직후 모습(소품 없음 = data/town.js 가 그리는 기본 건물만).
 * 단계마다 need(진행 값) 를 넘으면 props 가 더해진다. hint 는 카드에 보이는 다음 단계 안내.
 */
export const ZONE_STAGES = {
  bakery:  { metric: 'shopLv', stages: [
    { need: 1, name: '동네 빵집' },
    { need: 2, name: '골목 맛집',     props: ['bakery_lamps'],      hint: '가게를 2단계로 넓히면 문 옆에 등불이 켜져요' },
    { need: 3, name: '인기 베이커리', props: ['bakery_flowerbox'],  hint: '가게를 3단계로 넓히면 창가에 꽃 상자가 놓여요' },
    { need: 4, name: '테라스 베이커리', props: ['bakery_cheese_bench'], hint: '가게를 4단계로 넓히면 문 앞 마당 화단 옆에 치즈 벤치가 놓여요' },
    { need: 5, name: '치즈냥 본점',   props: ['bakery_roof_bread'], hint: '가게를 5단계로 넓히면 지붕에 커다란 빵 간판이 올라가요' }] },
  front:   { metric: 'decor', stages: [
    { need: 0, name: '테라스 자리' },
    { need: 3, name: '꽃이 핀 마당',  props: ['front_flowerbed'],   hint: '가구를 3개 꾸미면 마당에 고양이 발바닥 화단이 생겨요' },
    { need: 6, name: '쉬어 가는 마당', props: ['front_bench', 'front_streetlamp'], hint: '가구를 6개 꾸미면 마당에 벤치와 가로등이 놓여요' },
    { need: 9, name: '꽃 아치 마당',  props: ['front_arch', 'front_bread_bench'], hint: '가구를 9개 꾸미면 길목에 꽃 아치가 서고 마당 벤치가 빵 모양 벤치로 바뀌어요' }] },
  lot:     { metric: 'shopLv', stages: [
    { need: 1, name: '빈터' },
    { need: 2, name: '별관 1층',      props: ['lot_mailbox'],       hint: '가게를 2단계로 넓히면 별관이 올라가고 배달함이 생겨요' },
    { need: 3, name: '별관 2층',      props: ['lot_delivery_bike', 'lot_cafe_sign'], hint: '가게를 3단계로 넓히면 빵 배달 자전거가 오고 별관 벽에 고양이 귀 카페 간판이 걸려요' },
    { need: 4, name: '별관 3층',      props: ['lot_planters'],      hint: '가게를 4단계로 넓히면 별관 앞에 화분이 놓여요' }] },
  plaza:   { metric: 'cards', stages: [
    { need: 0, name: '분수 광장' },
    { need: 2, name: '꽃길 광장',     props: ['plaza_flowerbeds', 'plaza_waffle_bench', 'plaza_macaron_lamp', 'plaza_popcorn_cart'], hint: '포토카드를 2장 모으면 광장 입구에 꽃길이 생기고 분수가 고양이 발바닥 분수로 바뀌고 광장 안쪽에 와플 울타리 벤치가 놓이고 광장 남쪽 입구에 마카롱 가로등이 켜지고 광장 서쪽 길가에 팝콘 수레가 와요' },
    { need: 5, name: '풍선 광장',     props: ['plaza_balloon_cart', 'plaza_notice_board', 'plaza_pancake_stage', 'plaza_donut_carousel'], hint: '포토카드를 5장 모으면 풍선 수레가 오고 광장에 고양이 귀 마을 게시판이 서고 광장 안쪽에 팬케이크 무대가 열리고 광장 동쪽에 도넛 회전목마가 돌아요' },
    { need: 8, name: '꽃시계 광장',   props: ['plaza_flower_clock', 'plaza_donut_parasol', 'plaza_meringue_lookout'], hint: '포토카드를 8장 모으면 꽃시계가 피고 광장 입구에 도넛 파라솔 테이블이 놓이고 광장 서쪽에 머랭 구름 전망대가 서요' }] },
  shops:   { metric: 'visits', stages: [
    { need: 0, name: '상점가' },
    { need: 150,  name: '노점이 선 거리', props: ['shops_fruit_stall', 'shops_bread_stand', 'shops_milk_lamp', 'shops_milk_mailbox', 'shops_milk_planter'], hint: '손님 150마리를 맞이하면 과일 노점과 빵 가판대가 서고 가게 앞에 우유병 가로등과 우유병 우체통, 상점가 입구에 우유병 화분이 놓여요' },
    { need: 600,  name: '꽃수레 거리',   props: ['shops_flower_cart', 'shops_jam_stand', 'shops_jam_lamp', 'shops_jam_planter', 'shops_baguette_sign'], hint: '손님 600마리를 맞이하면 꽃수레와 잼 가게 가판이 오고 우유병 가로등이 잼 병 가로등으로 바뀌고 꽃수레 옆에 딸기잼 병 화분이 놓이고 상점가 서쪽 입구에 바게트 이정표가 서요' },
    { need: 1500, name: '불빛 거리',     props: ['shops_lights', 'shops_pretzel_gate'], hint: '손님 1,500마리를 맞이하면 가게 앞에 전구 줄이 걸리고 상점가 동쪽 끝에 프레첼 아치 문이 서요' }] },
  farm:    { metric: 'pantry', stages: [
    { need: 1, name: '밀밭' },
    { need: 3,  name: '건초 농장',     props: ['farm_hay', 'farm_flour_sacks', 'farm_honey_beehive', 'farm_flower_barrow'], hint: '재료 창고를 3레벨로 올리면 건초 더미가 쌓이고 헛간 옆 길목에 밀가루 포대 더미가 놓이고 농장 앞 길가에 꿀단지 벌통이 생기고 헛간 서쪽 벽 옆에 꽃 손수레가 놓여요' },
    { need: 6,  name: '허수아비 농장', props: ['farm_scarecrow', 'farm_bread_oven', 'farm_pretzel_fence', 'farm_egg_cart'], hint: '재료 창고를 6레벨로 올리면 허수아비가 밭을 지키고 수레 옆에 실외 빵 화덕이 생기고 밀밭 앞에 프레첼 울타리와 달걀 바구니 수레가 놓여요' },
    { need: 10, name: '온실 농장',     props: ['farm_greenhouse', 'farm_cheese_bed', 'farm_croissant_arch', 'farm_cheese_windmill'], hint: '재료 창고를 10레벨로 올리면 딸기 온실과 치즈 조각 화단이 생기고 헛간 앞마당에 크루아상 아치가 서고 농장 안쪽에 치즈 바퀴 풍차가 서요' }] },
  station: { metric: 'helpers', stages: [
    { need: 0, name: '정류장' },
    { need: 1, name: '자판기 정류장', props: ['station_vending', 'station_town_sign', 'station_bus_stop'], hint: '알바생을 1명 모집하면 자판기와 마을 표지판이 놓이고 마을 입구에 고양이 귀 버스정류장이 서요' },
    { need: 3, name: '시계 정류장',   props: ['station_clock', 'station_bakery_kiosk'], hint: '알바생을 3명 모집하면 고양이 시계탑이 서고 정류장 앞에 치즈 베이커리 키오스크가 문을 열어요' },
    { need: 5, name: '자전거 정류장', props: ['station_bike_rack'], hint: '알바생을 5명 모두 모집하면 자전거 거치대가 생겨요' }] },
  park:    { metric: 'plays', stages: [
    { need: 0, name: '냥냥 공원' },
    { need: 1,  name: '모래 놀이터',   props: ['park_sandbox', 'park_flowerfield', 'park_cat_ear_arch', 'park_roll_cake_swing', 'park_cheese_slide', 'park_acorn_library', 'park_mushroom_stools'], hint: '놀이를 한 번 하면 공원 입구에 고양이 귀 아치가 서고 모래 놀이터와 꽃밭이 생기고 공원 동쪽에 롤케이크 그네가 걸리고 공원 남쪽에 치즈 웨지 미끄럼틀이 놓이고 공원 북쪽 가장자리에 도토리 도서관이 문을 열고 공원 남서쪽 끝에 빨간 버섯 의자가 모여요' },
    { need: 5,  name: '오리배 공원',   props: ['park_duck_boat', 'park_paw_stones', 'park_lighthouse', 'park_milk_fountain', 'park_strawberry_fountain', 'park_roll_tunnel', 'park_jam_greenhouse', 'park_pudding_pond', 'park_stone_well'], hint: '놀이를 5번 하면 연못에 오리배가 뜨고 연못가에 발바닥 디딤돌과 고양이 귀 등대가 놓이고 놀이터 아래에 우유병 분수가 솟고 공원 북동쪽에 딸기 케이크 분수가, 서쪽 끝에 롤케이크 터널이 생기고 북동쪽 모퉁이에 딸기잼 병 온실이 서고 북서쪽 모서리에 푸딩 연못 스푼 다리가 놓이고 연못 남쪽에 꽃 두른 돌우물이 생겨요' },
    { need: 15, name: '시소 공원',     props: ['park_seesaw', 'park_cat_statue', 'park_croissant_swing', 'park_paw_bridge', 'park_cinnamon_lookout', 'park_waffle_wheel', 'park_lemon_boat', 'park_picnic_set'], hint: '놀이를 15번 하면 시소와 고양이 동상이 놓이고 크로와상 그네가 걸리고 연못 끝에 발바닥 징검다리 다리가 놓이고 연못 서쪽에 레몬 타르트 배가 뜨고 공원 남동쪽 끝에 시나몬 롤 전망대가 서고 공원 서쪽에 와플 대관람차가 서고 연못 남동쪽 잔디에 피크닉 돗자리가 펼쳐져요' }] },
  homes:   { metric: 'pets', stages: [
    { need: 0, name: '이웃 마을' },
    { need: 10,  name: '우체통 골목',  props: ['homes_mailboxes', 'homes_post_sign', 'homes_cheese_lamp', 'homes_muffin_mailbox', 'homes_cookie_clock', 'homes_cupcake_balloon', 'homes_rose_arch'], hint: '우리 고양이를 10번 쓰다듬으면 이웃 우체통이 생기고 골목 앞 집에 고양이 귀 우체국 간판이 서고 골목에 치즈 가로등이 켜지고 골목 입구에 블루베리 머핀 우체통이 놓이고 큰길가 동쪽 끝에 쿠키 시계탑이 서고 서쪽 끝에 컵케이크 열기구가 내려앉고 그 앞에 장미 아치가 서요' },
    { need: 50,  name: '텃밭 골목',    props: ['homes_garden', 'homes_cat_well', 'homes_flower_arch', 'homes_teapot_gazebo', 'homes_croissant_stop', 'homes_honey_house', 'homes_picket_fence'], hint: '우리 고양이를 50번 쓰다듬으면 이웃 텃밭과 그 건너편에 고양이 우물이 생기고 골목 끝 정원에 꽃 아치가 서고 골목 남쪽 끝에 찻주전자 정자가 생기고 큰길가에 크루아상 버스정류장이 서고 찻주전자 정자 뒤편에 꿀단지 오두막이 생기고 쿠키 시계탑 옆에 꽃 핀 흰 울타리가 서요' },
    { need: 150, name: '빨랫줄 골목',  props: ['homes_clothesline', 'homes_cat_gate', 'homes_butter_gazebo', 'homes_cupcake_topiary', 'homes_milk_tower', 'homes_gingerbread_windmill', 'homes_shortcake_cottage'], hint: '우리 고양이를 150번 쓰다듬으면 빨랫줄이 걸리고 큰길 쪽 골목 입구에 고양이 귀 대문이 서고 골목 남쪽 끝에 버터 정자, 동쪽 끝 정원에 컵케이크 토피어리와 딸기 쇼트케이크 오두막이 생기고 골목 서쪽 끝에 우유병 급수탑과 진저브레드 풍차가 서요' }] },
};

/**
 * 소품. zone · at(마을 좌표 [x, z]) · rot(y 회전, 라디안) · foot(바닥 차지 [폭, 깊이], 땅 위 소품만) · h(높이, GLB 맞춤용)
 * spot: 놓이는 땅이 단계 구역과 다를 때 그 구역(없으면 zone). 베이커리 구역 땅은 건물이 다 차지해서, 가게 단계로 생기는 땅 소품은 문 밖 마당(front)에 놓는다.
 * mount: 'ground'(땅 · 다른 소품과 겹치면 안 됨) | 'wall'(건물 벽 · 지붕에 붙음, 바닥 차지 없음) | 'air'(공중 줄 · 바닥 차지 없음) | 'water'(연못 위)
 * gap: 가운데가 트인 폭(길이 지나가는 자리). 땅을 차지하는 것은 양쪽 두 조각뿐(광장 꽃길 · 꽃 아치 기둥). walkThrough: 그 빈칸 위로 머리 위 장식이 지나간다(아치).
 * 벽 · 공중 소품의 GLB 맞춤: y(바닥을 올리는 높이, 예: 지붕 용마루 6.3) · fit([폭, 깊이] 상자, 바닥 차지가 아니라 GLB 를 줄이는 기준).
 *   코드 도형은 그 높이에 이미 그려져 있고, GLB 는 바닥이 0 이라 y 만큼 올린다 → 지붕 간판 GLB 가 건물 안 땅바닥에 묻히지 않는다.
 * 3D 슬롯 이름은 town_<id>, 파일은 www/assets/models/town_<id>.glb (없으면 game/town_props.js 가 코드 도형으로 그린다)
 */
export const TOWN_PROPS = {
  bakery_lamps:       { zone: 'bakery',  name: '문 옆 등불',     at: [-9.5, -6.1],  rot: 0, mount: 'wall',   y: 2.0, fit: [2.9, 0.6], h: 0.8 },
  bakery_flowerbox:   { zone: 'bakery',  name: '창가 꽃 상자',   at: [-9.5, -6.0],  rot: 0, mount: 'wall',   y: 0.55, fit: [8.0, 0.4], h: 0.5 },
  bakery_roof_bread:  { zone: 'bakery',  name: '지붕 빵 간판',   at: [-9.5, -9.2],  rot: 0, mount: 'wall',   y: 6.3, fit: [1.8, 0.9], h: 1.6 },
  bakery_cheese_bench: { zone: 'bakery', spot: 'front', name: '치즈 벤치', at: [-13.2, -1.1], rot: 0, mount: 'ground', foot: [1.6, 1.05], h: 1.25 }, // 가게 4단계. 문 앞 마당 서쪽 화단 뒤에서 화단을 본다 — 손님 길 · 쉬는 자리 · '문 앞 마당' 이름표 밖 (Tripo 12-14 03:52 반입)
  front_flowerbed:    { zone: 'front',   name: '발바닥 화단',    at: [-13.25, 0.25], rot: 0, mount: 'ground', foot: [1.2, 0.93], h: 0.72 }, // 정원 풍경 4차 Tripo 고양이 발바닥 화단(cat_paw_flower_bed) — 받은 비율 1 : 0.77 : 0.6, 마당 서쪽 처음 자리(2.6 m 긴 화단) 그대로 1.2 m
  front_bench:        { zone: 'front',   name: '벤치',           at: [-6.0, 0.25],  rot: 0, mount: 'ground', foot: [1.5, 0.9], h: 0.83 }, // 정원 풍경 4차 Tripo 공원 나무 벤치(wooden_park_bench, 받은 비율 1 : 0.6 : 0.55) — 처음 자리(-6.1, 0)에서 0.27 옮겨 1.5 m
  front_streetlamp:   { zone: 'front',   name: '가로등',         at: [-4.6, 0.2],   rot: 0, mount: 'ground', foot: [0.5, 0.5], h: 2.6 },
  front_arch:         { zone: 'front',   name: '꽃 아치',        at: [-9.5, 0.5],   rot: 0, mount: 'ground', foot: [4.3, 0.5], h: 2.8, gap: 3.6, walkThrough: true }, // 안쪽 3.6 = 손님 차선 2.7 · 수레 3.44 가 지나간다
  front_bread_bench:  { zone: 'front',   name: '빵 모양 벤치',   at: [-4.92, -1.15],  rot: 0, mount: 'ground', foot: [1.2, 0.71], h: 0.92 }, // 마당 3단계(가구 9개, 꽃 아치와 같은 단계). 마당 남동쪽 길가, 가로등 옆 — 처음 자리(가게 정면 동쪽 창 아래 -6.0, -4.1)는 카메라 쪽 테라스 파라솔에 가려 화면 가림 검사로 옮김. 문 앞 쉬는 자리 · 고양이 길 · 마당 이름표 밖. 마당이 좁아 실물 비율 그대로 폭 1.2 (Tripo 12-14 정기 체크 반입, 폭 : 깊이 : 높이 = 1.31 : 0.78 : 1)
  lot_mailbox:        { zone: 'lot',     name: '배달함',         at: [-1.8, -3.6],  rot: 0, mount: 'ground', foot: [0.8, 0.6], h: 1.2 },
  lot_delivery_bike:  { zone: 'lot',     name: '빵 배달 자전거', at: [3.6, -3.7],   rot: -0.3, mount: 'ground', foot: [1.5, 0.6], h: 1.1 },
  lot_planters:       { zone: 'lot',     name: '별관 화분',      at: [-0.5, -4.0],  rot: 0, mount: 'ground', foot: [1.2, 1.04], h: 0.73 }, // 정원 풍경 4차 Tripo 토분 꽃화분 무리(terracotta_flower_pot_cluster, 받은 비율 1 : 0.87 : 0.6) — 별관 앞 3.6 m 줄 화분 자리 안 1.2 m (화면 가림 8%)
  lot_cafe_sign:      { zone: 'lot',     name: '고양이 귀 카페 간판', at: [1.0, -5.16], rot: 0, mount: 'wall', y: 1.8, fit: [0.9, 0.26], h: 1.0 }, // 별관 2층(가게 3단계, 배달 자전거와 같은 단계). 별관 정면 벽 가운데, 1층 · 2층 창(높이 0.8~1.7 · 3.0~3.9) 사이 — 뒤판이 벽(z -5.3)에 붙어 뒷면은 안 보인다. 앞판 글자 없음 (Tripo 12-14 정기 체크 2차 반입, 폭 : 깊이 : 높이 = 0.89 : 0.26 : 1)
  plaza_flowerbeds:   { zone: 'plaza',   name: '광장 꽃길',      at: [12.5, -1.9],  rot: 0, mount: 'ground', foot: [9.0, 0.8], h: 0.5, gap: 3.6 },
  plaza_balloon_cart: { zone: 'plaza',   name: '풍선 수레',      at: [9.1, -7.5],   rot: Math.PI / 2, mount: 'ground', foot: [1.3, 0.8], h: 2.6 },
  plaza_waffle_bench: { zone: 'plaza',   name: '와플 울타리 벤치', at: [11.3, -13.0], rot: 0, mount: 'ground', foot: [1.5, 0.82], h: 1.06 }, // 광장 1단계(포토카드 2장, 꽃길과 같은 단계). 광장 안쪽(북쪽) 서편 — 팬케이크 무대 옆 객석. 와플 등받이 · 크림 방석 (Tripo 2차 대기열 → Drive 22:58 UTC 반입, 폭 : 깊이 : 높이 = 1 : 0.55 : 0.71)
  plaza_pancake_stage: { zone: 'plaza',  name: '팬케이크 무대', at: [13.7, -12.8], rot: 0, mount: 'ground', foot: [2.0, 1.87], h: 1.44 }, // 광장 2단계(포토카드 5장, 풍선 수레 · 게시판과 같은 단계). 광장 안쪽(북쪽) 가운데 — 앞(+z) 계단 · 무대 위 팬케이크 탑 · 뒤 시럽 아치 · 버터. 2.2 판은 빈자리가 없어 실물 비율 그대로 2.0 (Tripo 12-14 07:27 대기열 → Drive 22:36 UTC 반입, 1 : 0.93 : 0.72)
  plaza_macaron_lamp: { zone: 'plaza',   name: '마카롱 가로등', at: [15.2, -3.1], rot: 0, mount: 'ground', foot: [0.84, 0.8], h: 1.9 }, // 광장 1단계(포토카드 2장, 꽃길 · 와플 벤치와 같은 단계). 광장 남쪽 입구, 꽃길 뒤 · 게시판 앞 — 주황 기둥 · 노란 등 · 분홍 마카롱 갓(고양이 귀 같은 작은 돌기 셋) (Tripo 08:16 대기열 → Drive 23:16 UTC 반입, 폭 : 깊이 : 높이 = 0.44 : 0.42 : 1)
  plaza_meringue_lookout: { zone: 'plaza', name: '머랭 구름 전망대', at: [7.8, -10.7], rot: 0, mount: 'ground', foot: [1.03, 0.95], h: 2.2 }, // 광장 3단계(포토카드 8장, 꽃시계 · 도넛 파라솔과 같은 단계). 광장 서쪽 — 머랭 받침 · 크림 기둥을 감는 나선 계단 · 위 구름 머랭 전망대 · 작은 망원경, 글자 · 얼굴 없음 (Tripo 08:43 대기열 → Drive 23:43 UTC 반입, 폭 : 깊이 : 높이 = 0.47 : 0.43 : 1)
  plaza_popcorn_cart: { zone: 'plaza',   name: '팝콘 수레', at: [7.7, -8.5], rot: 0, mount: 'ground', foot: [0.88, 0.8], h: 0.97 }, // 광장 1단계(포토카드 2장, 꽃길 · 와플 울타리 벤치와 같은 단계). 광장 서쪽 길가 — 노란 수레 · 바퀴 · 팝콘 더미 · 빨강 노랑 줄무늬 차양 · 옆 메뉴판(가로줄만, 글자 없음) (Tripo 09:00 확정 4종 → Drive 00:00 UTC 반입, 0.91 : 1 : 0.82 — 오른쪽 메뉴판까지 상자 안)
  plaza_donut_carousel: { zone: 'plaza', name: '도넛 회전목마', at: [17, -10.9], rot: 0, mount: 'ground', foot: [1.1, 1.07], h: 1.19 }, // 광장 2단계(포토카드 5장, 풍선 수레 · 팬케이크 무대와 같은 단계). 광장 동쪽 — 와플 원판 · 분홍 기둥 · 분홍 아이싱 도넛 지붕 · 찻잔 자리, 글자 · 얼굴 없음 (Tripo 09:00 확정 4종 → Drive 00:00 UTC 반입, 0.92 : 0.9 : 1). 광장 입구 도넛 파라솔 테이블과 다른 놀이 기구
  plaza_notice_board: { zone: 'plaza',   name: '고양이 귀 마을 게시판', at: [16.5, -4.4], rot: 0, mount: 'ground', foot: [1.58, 0.41], h: 1.7 }, // 광장 2단계(포토카드 5장, 풍선 수레와 같은 단계). 광장 동쪽 앞, 꽃시계 앞 · 꽃길 뒤 — 분수 쪽 손님 길 밖 (Tripo 12-14 정기 체크 반입, 폭 : 깊이 : 높이 = 0.93 : 0.24 : 1)
  plaza_flower_clock: { zone: 'plaza',   name: '꽃시계',         at: [15.9, -7.5],  rot: 0, mount: 'ground', foot: [1.6, 1.6], h: 0.6 },
  plaza_donut_parasol: { zone: 'plaza',  name: '도넛 파라솔 카페 테이블', at: [9.2, -3.7], rot: 0, mount: 'ground', foot: [1.84, 1.91], h: 2.0 }, // 광장 3단계(포토카드 8장, 꽃시계와 같은 단계). 광장 남서쪽 입구 — 도넛 파라솔 · 둥근 탁자 · 의자 셋 (Tripo 12-14 07:20 반입 재생성본, 폭 : 깊이 : 높이 = 0.92 : 0.95 : 1)
  shops_fruit_stall:  { zone: 'shops',   name: '과일 노점',      at: [22.4, -3.6],  rot: 0, mount: 'ground', foot: [1.9, 1.0], h: 1.9 },
  shops_bread_stand:  { zone: 'shops',   name: '빵 가판대',      at: [28.4, -1.9],  rot: 0, mount: 'ground', foot: [1.4, 0.8], h: 1.8 }, // 큰길 쪽(전구 줄 아래를 피해 12-14 옮김)
  shops_flower_cart:  { zone: 'shops',   name: '꽃수레',         at: [28.6, -3.6],  rot: 0, mount: 'ground', foot: [1.7, 0.9], h: 1.4 },
  shops_pretzel_gate: { zone: 'shops',   name: '프레첼 아치 문', at: [29.3, -5.2], rot: 0, mount: 'ground', foot: [2.4, 0.68], h: 1.43 }, // 상점가 3단계(손님 1,500, 전구 줄과 같은 단계). 상점가 동쪽 끝 — 나무 기둥 둘에 걸린 프레첼 아치, 오른쪽 기둥에 작은 고양이 얼굴 장식(작은 점눈). 걸어 지나가지 않는 장식 (Tripo 2차 대기열 → Drive 22:58 UTC 반입, 1 : 0.28 : 0.6)
  shops_baguette_sign: { zone: 'shops',  name: '바게트 이정표', at: [22.1, -5.7], rot: 0, mount: 'ground', foot: [0.6, 0.56], h: 1.5 }, // 상점가 2단계(손님 600, 꽃수레와 같은 단계). 상점가 서쪽 입구, 과일 노점 뒤 — 바게트 기둥 · 앞 화살표 판 셋(빈 연보라 판, 글자 없음) · 작은 깃발 (Tripo 08:16 대기열 → Drive 23:16 UTC 반입, 0.4 : 0.37 : 1)
  shops_lights:       { zone: 'shops',   name: '전구 줄',        at: [25.5, -5.5],  rot: 0, mount: 'air',    y: 1.65, fit: [10.4, 0.3], h: 0.4 },
  shops_jam_stand:    { zone: 'shops',   name: '잼 가게 가판',   at: [25.0, -3.7],  rot: 0, mount: 'ground', foot: [1.6, 0.9], h: 1.9 }, // 과일 노점 · 꽃수레와 한 줄, 전구 줄(z -5.65~-5.35) 앞
  shops_jam_lamp:     { zone: 'shops',   name: '잼 병 가로등',   at: [23.4, -2.0],  rot: 0, mount: 'ground', foot: [0.75, 0.75], h: 2.5 }, // 상점가 2단계(잼 가게 가판과 같은 단계). 과일 노점 · 잼 가판 사이 큰길 쪽 (Tripo 12-14 04:48 반입, 폭 : 높이 = 0.3 : 1)
  shops_jam_planter:  { zone: 'shops',   name: '딸기잼 병 화분', at: [30.25, -3.85], rot: 0, mount: 'ground', foot: [0.6, 0.6], h: 0.85 }, // 상점가 2단계(손님 600, 꽃수레 · 잼 가게 가판과 같은 단계). 꽃수레 동쪽 옆 상점가 끝, 전구 줄(z -5.65~-5.35) 밖 (Tripo 12-14 정기 체크 반입, 폭 : 깊이 : 높이 = 0.71 : 0.71 : 1)
  shops_milk_mailbox: { zone: 'shops',   name: '우유병 우체통',  at: [22.2, -2.2],  rot: 0, mount: 'ground', foot: [0.6, 0.65], h: 1.4 }, // 상점가 1단계(우유 가게 · 우유병 가로등과 같은 단계). 과일 노점 앞 큰길 쪽 (Tripo 12-14 05:15 반입, 폭 : 깊이 : 높이 = 0.43 : 0.45 : 1)
  shops_milk_planter: { zone: 'shops',   name: '우유병 화분',    at: [20.8, -4.2],  rot: 0, mount: 'ground', foot: [0.63, 0.61], h: 0.9 }, // 상점가 1단계(손님 150, 우유 가게 · 우유병 가로등 · 우유병 우체통과 같은 단계). 상점가 서쪽 입구, 과일 노점 옆 — 전구 줄(z -5.65~-5.35) 밖, 카메라 쪽 길가 나무 갓에 덜 가리게 -3.9 → -4.2 (Tripo 12-14 정기 체크 2차 반입, 폭 : 깊이 : 높이 = 0.69 : 0.68 : 1)
  shops_milk_lamp:    { zone: 'shops',   name: '우유병 가로등',  at: [26.6, -4.3],  rot: 0, mount: 'ground', foot: [0.9, 0.9], h: 2.5 }, // 상점가 1단계(우유 가게와 같은 단계). 잼 가판 · 꽃수레 사이, 전구 줄(z -5.35)과 0.6 띄움 (Tripo 12-14 04:20 반입)
  farm_hay:           { zone: 'farm',    name: '건초 더미',      at: [-24.6, -4.3], rot: 0, mount: 'ground', foot: [2.0, 1.1], h: 1.1 },
  farm_honey_beehive: { zone: 'farm',    name: '꿀단지 벌통', at: [-25.9, -2.8], rot: 0, mount: 'ground', foot: [1.0, 0.97], h: 0.98 }, // 재료 농장 1단계(재료 창고 3, 건초와 같은 단계). 농장 앞 길가 — 나무통 꿀단지 · 흘러내린 꿀 · 꿀 막대 · 받침 위 흰 꽃(붙어 있음, 1차본은 꽃이 떨어져 탈락) (Tripo 재생성본 rev 2, 07:27 대기열 → Drive 22:36 UTC 반입, 1 : 0.97 : 0.98)
  farm_flower_barrow: { zone: 'farm',    name: '꽃 손수레', at: [-23.5, -8.75], rot: 0, mount: 'ground', foot: [1.0, 1.05], h: 0.47 }, // 농장 1단계(재료 창고 3, 밀가루 포대 · 꿀단지 벌통과 같은 단계). 12-14 정기 체크 11:28 대기열 Tripo wooden_wheelbarrow_flower(5,532 삼각형 · 650,292 B). 밀가루 포대 더미 뒤(북쪽) 헛간 서쪽 벽 옆 — 농장에 1.2 m 빈자리가 없어 1 m(폭 : 깊이 : 높이 = 0.956 : 1 : 0.448), 화면 가림 · 다른 소품 가림 0%
  farm_scarecrow:     { zone: 'farm',    name: '허수아비',       at: [-27.4, -9.1], rot: 0, mount: 'ground', foot: [1.2, 0.4], h: 2.2, inField: true },
  farm_bread_oven:    { zone: 'farm',    name: '실외 빵 화덕',   at: [-22.5, -4.8], rot: 0, mount: 'ground', foot: [1.4, 1.2], h: 1.8 }, // 재료 수레가 서는 곳(농장 끝) 뒤, 수레가 돌아도 닿지 않는 자리
  farm_greenhouse:    { zone: 'farm',    name: '딸기 온실',      at: [-19.8, -5.2], rot: Math.PI / 2, mount: 'ground', foot: [2.6, 1.8], h: 1.7 }, // 수레가 쉬며 도는 자리(농장 끝) 밖
  farm_flour_sacks:   { zone: 'farm',    name: '밀가루 포대 더미', at: [-23.5, -7.0], rot: 0, mount: 'ground', foot: [0.81, 0.81], h: 1.0 }, // 농장 1단계(재료 창고 3, 건초 더미와 같은 단계). 밀밭 · 헛간 사이 길목 입구, 화덕 뒤 — '재료 농장' 이름표 밖 (Tripo 12-14 정기 체크 2차 반입, 폭 : 깊이 : 높이 = 0.81 : 0.81 : 1)
  farm_pretzel_fence: { zone: 'farm',    name: '프레첼 울타리',  at: [-29.9, -4.7], rot: 0, mount: 'ground', foot: [1.8, 0.29], h: 0.8 }, // 농장 2단계(재료 창고 6, 허수아비와 같은 단계). 밀밭 앞 서쪽, 밭과 0.3 · 농가와 떨어짐 (Tripo 12-14 정기 체크 2차 반입, 폭 : 깊이 : 높이 = 1 : 0.16 : 0.44)
  farm_egg_cart:      { zone: 'farm',    name: '달걀 바구니 수레', at: [-28.9, -3.2], rot: 0, mount: 'ground', foot: [0.9, 0.68], h: 0.9 }, // 농장 2단계(재료 창고 6). 프레첼 울타리 앞 농가 옆, 서쪽 모퉁이 나무 갓(카메라 쪽)에 안 가리는 자리 (Tripo 12-14 정기 체크 2차 반입, 폭 : 깊이 : 높이 = 1 : 0.75 : 1)
  farm_cheese_bed:    { zone: 'farm',    name: '치즈 조각 화단', at: [-18.1, -6.3], rot: 0, mount: 'ground', foot: [0.66, 1.03], h: 0.9 }, // 농장 3단계(재료 창고 10, 딸기 온실과 같은 단계). 온실 동쪽 옆, 카메라 쪽 동쪽 모퉁이 나무 갓에 안 가리게 z -6.3. 실물은 위에서 세모인 치즈 쐐기 + 꽃 (Tripo 12-14 정기 체크 2차 반입, 폭 : 깊이 : 높이 = 0.64 : 1 : 0.88)
  farm_croissant_arch: { zone: 'farm',   name: '크루아상 아치',  at: [-21.9, -6.5], rot: 0, mount: 'ground', foot: [1.77, 0.76], h: 2.2 }, // 농장 3단계(재료 창고 10). 헛간 앞마당, 실외 빵 화덕 뒤(헛간 남쪽) — 길목 북쪽 끝은 카메라 쪽 헛간에 가려 옮김. 안쪽이 좁아 걸어 지나가지 않는 장식 아치(별관 앞은 자리가 없어 예약 lot_croissant_arch → 농장으로) (Tripo 12-14 정기 체크 2차 반입, 폭 : 깊이 : 높이 = 0.8 : 0.35 : 1)
  farm_cheese_windmill: { zone: 'farm',  name: '치즈 바퀴 풍차', at: [-23.4, -13.1], rot: 0, mount: 'ground', foot: [1.25, 1.3], h: 1.74 }, // 재료 농장 3단계(재료 창고 10, 온실과 같은 단계). 농장 안쪽(북쪽 끝) — 치즈 탑 · 치즈 바퀴 머리 · 나무 날개 · 옆 작은 치즈 집. 1.72 × 1.8 · 2.4 판은 농장에 빈자리가 없어 실물 비율 그대로 0.73 배 (Tripo 12-14 07:27 대기열 → Drive 22:36 UTC 반입, 0.72 : 0.75 : 1)
  station_vending:    { zone: 'station', name: '자판기',         at: [-29.6, 10.0], rot: Math.PI / 2, mount: 'ground', foot: [0.9, 0.7], h: 1.6 },
  station_clock:      { zone: 'station', name: '고양이 시계탑',  at: [-22.7, 8.8],  rot: 0, mount: 'ground', foot: [1.9, 1.8], h: 3.0 }, // Tripo 고양이 마을 시계탑(12-14 04:20 반입)이 통통한 탑(폭 : 높이 = 0.64 : 1)이라 0.6 × 0.6 기둥 자리 → 1.9 × 1.8
  station_town_sign:  { zone: 'station', name: '마을 표지판',    at: [-29.3, 6.4],  rot: 0, mount: 'ground', foot: [1.2, 0.4], h: 2.0 }, // 서쪽 마을 입구, 큰길을 본다 (글자 없이 빵 · 고양이 그림)
  station_bus_stop:   { zone: 'station', name: '고양이 귀 버스정류장', at: [-29.4, 8.6], rot: 0, mount: 'ground', foot: [1.95, 1.1], h: 2.0 }, // 정류장 1단계(자판기 · 마을 표지판과 같은 단계). 서쪽 마을 입구, 표지판 · 자판기 사이 (Tripo 12-14 05:15 반입, 폭 : 깊이 : 높이 = 0.97 : 0.53 : 1)
  station_bike_rack:  { zone: 'station', name: '자전거 거치대',  at: [-29.6, 11.7], rot: Math.PI / 2, mount: 'ground', foot: [1.7, 0.7], h: 0.9 },
  station_bakery_kiosk: { zone: 'station', name: '치즈 베이커리 키오스크', at: [-28.0, 12.0], rot: 0, mount: 'ground', foot: [1.86, 2.04], h: 1.95 }, // 정류장 2단계(알바생 3명, 고양이 시계탑과 같은 단계). 자전거 거치대 동쪽 정류장 앞 — 빵 진열창(+z)이 카메라 쪽, 판매대 차양(-x)이 마을 입구 쪽 (Tripo 12-14 07:20 반입, 폭 : 깊이 : 높이 = 0.91 : 1 : 0.96)
  park_sandbox:       { zone: 'park',    name: '모래 놀이터',    at: [-14.1, 8.1],  rot: 0, mount: 'ground', foot: [1.7, 1.7], h: 0.5 },
  park_roll_cake_swing: { zone: 'park',  name: '롤케이크 그네', at: [-1.6, 15.8], rot: 0, mount: 'ground', foot: [1.8, 1.08], h: 1.38 }, // 공원 1단계(놀이 1번, 모래 놀이터와 같은 단계). 공원 동쪽 — A자 나무 틀 · 밧줄 · 롤케이크 의자 (Tripo 12-14 07:27 대기열 → Drive 22:36 UTC 반입, 1 : 0.6 : 0.77)
  park_strawberry_fountain: { zone: 'park', name: '딸기 케이크 분수', at: [-4.0, 10.5], rot: 0, mount: 'ground', foot: [1.4, 1.39], h: 1.44 }, // 공원 2단계(놀이 5번, 오리배 · 우유병 분수와 같은 단계). 공원 북동쪽 — 2단 케이크 · 크림 · 물 고리 · 꼭대기 딸기 (Tripo 2차 대기열 → Drive 22:58 UTC 반입, 0.97 : 0.97 : 1)
  park_duck_boat:     { zone: 'park',    name: '오리배',         at: [-12.4, 14.9], rot: 0.5, mount: 'water', foot: [1.1, 0.7], h: 1.0 },
  park_paw_stones:    { zone: 'park',    name: '발바닥 디딤돌',  at: [-7.7, 14.8],  rot: 0, mount: 'ground', foot: [1.8, 1.8], h: 0.3 },  // 연못 동쪽 가(카메라 쪽 덤불 갓에 안 가리게 z 15.2 → 14.8, 07:20 징검다리 다리가 연못 끝에 서서 x -8.2 → -7.7). Tripo 실물(12-14 03:52 반입)이 발바닥 돌 · 풀 덩어리로 거의 정사각 → 1.8 × 1.8
  park_cat_ear_arch:  { zone: 'park',    name: '고양이 귀 아치', at: [-11.45, 8.1], rot: 0, mount: 'ground', foot: [2.4, 0.9], h: 2.4 },  // 공원 입구(큰길 쪽) 모래 놀이터 · 꽃밭 사이. 안쪽 폭이 밑동 39% 라 걸어 지나가지 않는 장식 아치 (Tripo 12-14 03:52 반입)
  park_lighthouse:    { zone: 'park',    name: '고양이 귀 등대', at: [-13.5, 11.3], rot: 0, mount: 'ground', foot: [1.15, 1.15], h: 2.6 }, // 연못 북쪽 가(연못 둘레돌과 0.7 띄움) — 오리배 · 디딤돌과 같은 공원 2단계 (Tripo 12-14 04:48 반입, 폭 : 높이 = 0.44 : 1)
  park_milk_fountain: { zone: 'park',    name: '우유병 분수',    at: [-5.3, 18.5],  rot: 0, mount: 'ground', foot: [2.0, 1.98], h: 1.8 }, // 공원 2단계(놀이 5번, 오리배 · 디딤돌 · 등대와 같은 단계). 공원 남동쪽, 크로와상 그네 아래 — 연못과 0.5 이상 (Tripo 12-14 정기 체크 반입, 폭 : 깊이 : 높이 = 1.11 : 1.1 : 1)
  park_flowerfield:   { zone: 'park',    name: '꽃밭',           at: [-8.4, 8.0],   rot: 0, mount: 'ground', foot: [2.4, 1.6], h: 0.5 },
  park_cat_statue:    { zone: 'park',    name: '고양이 동상',    at: [-6.4, 10.0],  rot: 0, mount: 'ground', foot: [1.0, 1.0], h: 1.8 }, // 작은 점눈 (동물 장식 검수)
  park_croissant_swing: { zone: 'park',  name: '크로와상 그네',  at: [-4.6, 15.5],  rot: 0, mount: 'ground', foot: [1.55, 1.1], h: 1.8 }, // 공원 3단계(시소 · 고양이 동상과 같은 단계). 공원 동쪽 놀이터, 연못 · 디딤돌과 떨어짐 (Tripo 12-14 05:15 반입, 폭 : 깊이 : 높이 = 0.85 : 0.6 : 1)
  park_roll_tunnel: { zone: 'park',      name: '롤케이크 터널', at: [-17.5, 10.0], rot: 0, mount: 'ground', foot: [1.5, 1.03], h: 0.98 }, // 공원 2단계(놀이 5번, 오리배 · 딸기 케이크 분수와 같은 단계). 공원 서쪽 끝 — 누운 롤케이크(양 끝 소용돌이 단면 · 분홍 크림 · 장미 크림). 양 끝이 막혀 있어 지나가는 터널이 아니라 올라 노는 놀이 소품 (Tripo 08:16 대기열 → Drive 23:16 UTC 반입, 1 : 0.69 : 0.66)
  park_cheese_slide: { zone: 'park',     name: '치즈 웨지 미끄럼틀', at: [-7.7, 19.1], rot: Math.PI / 2, mount: 'ground', foot: [0.88, 2.0], h: 1.22 }, // 공원 1단계(놀이 1번, 모래 놀이터와 같은 단계). 공원 남쪽 — 구멍 뚫린 치즈 조각 옆판 · 노란 미끄럼판 · 뒤 나무 계단. 옆판(치즈 구멍)이 카메라 쪽을 보게 90° 돌려 미끄럼판이 동쪽으로 (Tripo 08:29 대기열 → Drive 23:29 UTC 반입, 0.44 : 1 : 0.61)
  park_jam_greenhouse: { zone: 'park',   name: '딸기잼 병 온실', at: [-1.1, 8.3], rot: 0, mount: 'ground', foot: [1.42, 1.45], h: 1.6 }, // 공원 2단계(놀이 5번, 딸기 케이크 분수와 같은 단계). 공원 북동쪽 모퉁이 — 유리 잼 병(라벨 글자 없음) 안 딸기 모종 · 체크무늬 천 뚜껑 · 앞 아치 문. 농장의 딸기 온실과 다른 공원 온실 (Tripo 08:29 대기열 → Drive 23:29 UTC 반입, 0.89 : 0.91 : 1)
  park_acorn_library: { zone: 'park',    name: '도토리 도서관', at: [-5.2, 7.9], rot: 0, mount: 'ground', foot: [1.35, 1.23], h: 1.2 }, // 공원 1단계(놀이 1번, 모래 놀이터와 같은 단계). 공원 북쪽 가장자리 — 도토리 몸통 작은 집 · 도토리 모자 지붕 · 아치 문 · 창 · 앞 펼친 책 받침대(빈 쪽, 글자 없음) (Tripo 08:43 대기열 → Drive 23:43 UTC 반입, 1 : 0.91 : 0.89)
  park_waffle_wheel: { zone: 'park',     name: '와플 대관람차', at: [-15.7, 11.65], rot: 0, mount: 'ground', foot: [2.0, 0.88], h: 2.0 }, // 공원 3단계(놀이 15번, 시소 · 시나몬 롤 전망대와 같은 단계). 공원 서쪽 — 와플 바퀴 · A자 다리 · 작은 곤돌라 6, 바퀴 면이 카메라(남쪽)를 본다 (Tripo 08:43 대기열 → Drive 23:43 UTC 반입, 1.01 : 0.44 : 1)
  park_pudding_pond: { zone: 'park',     name: '푸딩 연못 스푼 다리', at: [-16, 8], rot: 0, mount: 'ground', foot: [1.4, 1.41], h: 0.71 }, // 공원 2단계(놀이 5번, 오리배 · 발바닥 디딤돌과 같은 연못 단계). 공원 북서쪽 모서리 — 파란 연못 접시 · 커스터드 푸딩 · 캐러멜 · 걸친 스푼 다리 · 나무 계단 · 연잎, 얼굴 없음 (Tripo 09:00 확정 4종 → Drive 00:00 UTC 반입, 0.99 : 0.5 : 1)
  park_seesaw:        { zone: 'park',    name: '시소',           at: [-1.7, 10.4],  rot: 0, mount: 'ground', foot: [2.2, 0.5], h: 0.8 },
  park_paw_bridge:    { zone: 'park',    name: '발바닥 징검다리 정원 다리', at: [-10.1, 15.0], rot: 0.2, mount: 'water', foot: [1.53, 3.0], h: 1.05 }, // 공원 3단계(놀이 15번). 연못 동쪽 끝(물이 좁은 곳)을 남북으로 건너는 아치 다리 — 양 끝이 연못 둘레돌 위 · 밖에 닿는다. 남쪽 끝을 동쪽으로 0.2 돌려 카메라 쪽 나무 갓에 안 가림, 걸어 지나가지 않는 장식 (Tripo 12-14 07:20 반입, 폭 : 길이 : 높이 = 0.51 : 1 : 0.35)
  park_cinnamon_lookout: { zone: 'park', name: '시나몬 롤 전망대', at: [-3.2, 18.4], rot: 0, mount: 'ground', foot: [1.5, 1.49], h: 2.8 }, // 공원 3단계(놀이 15번, 시소 · 크로와상 그네와 같은 단계). 공원 남동쪽 끝(카메라 쪽 가장자리라 뒤 소품을 안 가림) — 시나몬 롤 받침 · 나선 계단 · 난간 · 빈 깃발(글자 없음) (Tripo 2차 대기열 → Drive 22:58 UTC 반입, 0.54 : 0.53 : 1)
  park_lemon_boat:    { zone: 'park',    name: '레몬 타르트 배', at: [-14.2, 16.0], rot: -0.6, mount: 'water', foot: [0.78, 1.31], h: 1.24 }, // 공원 3단계(놀이 15번, 발바닥 징검다리 다리와 같은 단계). 12-14 정기 체크 Tripo lemon_tart_boat(10,788 삼각형 · 711,520 B). 연못 서쪽 물 위 — 오리배(동쪽 -12.4, 14.9)와 2.1 떨어져 둘이 연못 양쪽에 뜨고, 마을 연잎 둘((-14.8, 14.8) · (-12.4, 16.4), 반지름 0.45)과 0.33 띄움. 크기는 오리배(1.1 × 0.7 · 1.0)와 비슷하게. 레몬 조각 돛이 배 길이 방향을 보고 있어 -0.6 돌려 카메라(남쪽)에 돛과 배 옆이 같이 보이게(3/4). 실물 비율 0.59 × 0.94 × 1.0 그대로
  park_mushroom_stools: { zone: 'park', name: '빨간 버섯 의자', at: [-18.25, 18.5], rot: 0, mount: 'ground', foot: [1.0, 0.93], h: 0.6 }, // 공원 1단계(놀이 1번, 모래 놀이터 · 치즈 웨지 미끄럼틀과 같은 단계). 12-14 정기 체크 지면 2차 Tripo mushroom_stool_cluster(5,244 삼각형 · 636,456 B). 공원 남서쪽 끝 잔디 — 연못 둘레돌 타원과 0.3 이상, 지면 꽃밭(-20.25, 17.5)과 0.3 이상. 실물 비율 1 × 0.6 × 0.93 그대로, 화면 가림 0 · 이 자리에 서서 가리는 소품 0
  park_stone_well:    { zone: 'park',    name: '꽃 두른 돌우물', at: [-14.5, 19.25], rot: 0, mount: 'ground', foot: [1.0, 0.99], h: 1.0 }, // 공원 2단계(놀이 5번, 오리배 · 발바닥 디딤돌과 같은 연못 단계). 12-14 정기 체크 지면 2차 Tripo stone_well_flower_ring(5,894 삼각형 · 768,748 B). 농장은 1 m 빈자리가 없어(73곳 모두 헛간 · 밀밭에 가림) 연못 남쪽(카메라 쪽) 잔디로 — 둘레돌 타원과 0.3 이상, 레몬 타르트 배(물 위)를 가리지 않음. 이웃 마을 고양이 우물(고양이 귀 지붕)과 다른 돌우물 · 꽃 화단. 실물 비율 1 × 1 × 0.99 그대로. 풀포기 하나(-14.74, 19.34)를 옆으로 옮김
  park_picnic_set:    { zone: 'park',    name: '피크닉 돗자리',  at: [-11.5, 19.0], rot: 0, mount: 'ground', foot: [1.2, 1.21], h: 0.55 }, // 공원 3단계(놀이 15번, 시소 · 레몬 타르트 배와 같은 단계). 12-14 정기 체크 지면 2차 Tripo picnic_blanket_basket_set(5,876 삼각형 · 553,796 B). 연못 남동쪽 잔디 — 돌우물과 1.9, 치즈 웨지 미끄럼틀과 2.2 띄움. 빨간 체크 돗자리 · 빵 바구니 · 접시(얼굴 · 글자 없음). 실물 비율 0.99 × 0.45 × 1 그대로. 풀포기 하나(-12.35, 19.61)를 옆으로 옮김
  homes_mailboxes:    { zone: 'homes',   name: '이웃 우체통',    at: [14.1, 13.9],  rot: 0, mount: 'ground', foot: [1.7, 0.5], h: 1.1 },
  homes_cheese_lamp:  { zone: 'homes',   name: '치즈 가로등',    at: [15.4, 15.0], rot: 0, mount: 'ground', foot: [0.95, 0.96], h: 2.2 }, // 이웃 1단계(쓰다듬기 10번, 이웃 우체통 · 우체국 간판과 같은 단계). 골목 남쪽, 남쪽 줄 집 사이 틈(우체통 동남쪽) — 집 앞 골목은 카메라 쪽 남쪽 줄 지붕에 가려 틈으로. 갓이 커서(폭 : 높이 = 0.43 : 1) 문 앞 마당 가로등 자리(0.5 × 0.5)에는 못 넣는다 — 그 자리는 Tripo 가로등 합격본 몫 (Tripo 12-14 정기 체크 2차 반입, 폭 : 깊이 : 높이 = 0.43 : 0.44 : 1)
  homes_post_sign:    { zone: 'homes',   name: '고양이 귀 우체국 간판', at: [11.5, 12.3], rot: 0, mount: 'ground', foot: [1.06, 0.4], h: 1.6 }, // 이웃 1단계(쓰다듬기 10번, 이웃 우체통과 같은 단계). 골목 북쪽 집 앞마당(우체통 서북쪽) — 골목 남쪽(11.5, 13.8)은 카메라 쪽 남쪽 줄 지붕에 가려 옮김. 글자 없는 재생성본만(rev 1 'ONE PI9E' 글자 오류 탈락, town.json recheck) (Tripo 12-14 정기 체크 반입, 폭 : 깊이 : 높이 = 0.66 : 0.25 : 1)
  homes_muffin_mailbox: { zone: 'homes', name: '블루베리 머핀 우체통', at: [14.9, 8.3], rot: 0, mount: 'ground', foot: [0.63, 0.66], h: 1.3 }, // 이웃 마을 1단계(쓰다듬기 10번, 이웃 우체통과 같은 단계). 큰길 쪽 골목 입구 서편 — 파란 우체통 · 머핀 꼭대기 · 블루베리 · 빈 이름판(글자 없음) (Tripo 2차 대기열 → Drive 22:58 UTC 반입, 0.49 : 0.5 : 1)
  homes_garden:       { zone: 'homes',   name: '이웃 텃밭',      at: [22.0, 14.0],  rot: 0, mount: 'ground', foot: [2.4, 1.2], h: 0.6 },
  homes_cat_well:     { zone: 'homes',   name: '고양이 우물',    at: [22.3, 11.6],  rot: 0, mount: 'ground', foot: [1.22, 1.31], h: 1.5 }, // 이웃 2단계. Tripo 고양이 귀 우물 실물(폭 : 깊이 : 높이 = 0.81 : 0.87 : 1)에 맞춰 1.2 × 1.2 · 1.6 → 1.22 × 1.31 · 1.5. 골목(17.6, 13.6)은 카메라 쪽 남쪽 줄 지붕에 가려 북쪽 줄 집 사이 틈(텃밭 건너편)으로 (Tripo 12-14 정기 체크 2차 반입)
  homes_flower_arch:  { zone: 'homes',   name: '정원 꽃 아치',   at: [29.1, 18.1],  rot: 0, mount: 'ground', foot: [2.6, 1.3], h: 2.3 }, // 이웃 마을 동쪽 끝 정원 입구. 안쪽 폭이 밑동 33% · 가운데 42% 라 길 위 꽃 아치(front_arch, 안쪽 3.6)에는 못 넣는다 → 걸어 지나가지 않는 정원 장식 (Tripo 12-14 04:48 반입)
  homes_cat_gate:     { zone: 'homes',   name: '고양이 귀 대문', at: [14.2, 11.4],  rot: 0, mount: 'ground', foot: [2.4, 0.92], h: 1.9 }, // 큰길 쪽 골목 입구 = 북쪽 줄 집 사이 틈(골목 → 큰길). 처음 자리(구역 북쪽 가장자리 17.25, 7.8, 3.0 × 1.15 · 2.4)는 카메라 쪽 집 · 지붕에 가려 틈에 들어가게 실물 비율 그대로 0.8 배. 안쪽 폭 30% 라 걸어 지나가지 않는 대문 장식 (Tripo 12-14 04:48 반입, 폭 : 깊이 : 높이 = 1 : 0.37 : 0.79)
  homes_teapot_gazebo: { zone: 'homes', name: '찻주전자 정자', at: [21.8, 18.2], rot: 0, mount: 'ground', foot: [2.0, 1.56], h: 1.35 }, // 이웃 마을 2단계(쓰다듬기 50번, 텃밭 · 우물과 같은 단계). 골목 남쪽 끝 — 찻주전자 모양 쉼터(문 · 창 · 안 벤치 · 주둥이 · 손잡이). 광택이 강해(거칠기 평균 0.09) town.json matte 로 읽을 때만 무광 (Tripo 2차 대기열 → Drive 22:58 UTC 반입, 1 : 0.78 : 0.67)
  homes_croissant_stop: { zone: 'homes', name: '크루아상 버스정류장', at: [22.4, 8.5], rot: 0, mount: 'ground', foot: [1.8, 0.8], h: 1.55 }, // 이웃 마을 2단계(쓰다듬기 50번, 텃밭 · 찻주전자 정자와 같은 단계). 큰길가 이웃 마을 동쪽 입구 — 크루아상 지붕 · 나무 틀 · 빵 벤치 · 고양이 얼굴 둥근 표지(작은 점눈). 정류장 구역의 고양이 귀 버스정류장(마을 입구)과 다른 이웃 마을 정류장 (Tripo 08:16 대기열 → Drive 23:16 UTC 반입, 1 : 0.45 : 0.86)
  homes_cookie_clock: { zone: 'homes',   name: '쿠키 시계탑', at: [29.9, 8.4], rot: 0, mount: 'ground', foot: [1.6, 1.56], h: 2.2 }, // 이웃 마을 1단계(쓰다듬기 10번, 이웃 우체통 · 머핀 우체통과 같은 단계). 큰길가 이웃 마을 동쪽 끝 — 초코칩 쿠키를 쌓은 탑 · 아이싱 · 앞 둥근 시계판(눈금만, 숫자 없음) · 아치 문 (Tripo 08:29 대기열 → Drive 23:29 UTC 반입, 폭 : 깊이 : 높이 = 0.73 : 0.71 : 1)
  homes_milk_tower: { zone: 'homes',     name: '우유병 급수탑', at: [7.8, 16.4], rot: 0, mount: 'ground', foot: [1.1, 1.1], h: 2.4 }, // 이웃 마을 3단계(쓰다듬기 150번, 빨랫줄 · 버터 정자와 같은 단계). 골목 서쪽 끝 — 나무 네 다리 · 사다리 위 우유병(라벨 글자 없음) · 노란 뚜껑 (Tripo 08:29 대기열 → Drive 23:29 UTC 반입, 0.46 : 0.46 : 1)
  homes_clothesline:  { zone: 'homes',   name: '빨랫줄',         at: [29.4, 13.6],  rot: 0, mount: 'ground', foot: [1.9, 0.3], h: 1.5 },
  homes_honey_house: { zone: 'homes',   name: '꿀단지 오두막', at: [22.4, 15.8], rot: 0, mount: 'ground', foot: [1.2, 1.13], h: 0.96 }, // 이웃 마을 2단계(쓰다듬기 50번, 찻주전자 정자와 같은 단계). 찻주전자 정자 뒤편 — 꿀단지 몸통 집 · 흘러내린 꿀 · 아치 나무 문 · 육각 창 · 풀밭 꽃, 얼굴 없음 (Tripo 09:00 확정 4종 → Drive 00:00 UTC 반입, 1 : 0.8 : 0.94). 농장의 꿀단지 벌통(farm_honey_beehive, 벌통 소품)과 다른 집
  homes_cupcake_balloon: { zone: 'homes', name: '컵케이크 열기구', at: [7.8, 8.3], rot: 0, mount: 'ground', foot: [1.0, 0.99], h: 1.55 }, // 이웃 마을 1단계(쓰다듬기 10번, 쿠키 시계탑 · 머핀 우체통과 같은 단계). 큰길가 서쪽 끝(쿠키 시계탑 반대편) — 땅에 내려앉은 분홍 크림 풍선 · 꼭대기 체리 · 아래 와플 바구니(빵 · 레몬). 1.2 판은 큰길가 어디서든 시계탑 · 빨랫줄 · 꽃수레를 12~20% 가려 1.0 × 0.99 · 1.55 로 한 단계 줄임, 이 자리는 뒤(북쪽) 소품을 안 가림 (Tripo 12-14 08:56 배치 반입, 5,804면)
  homes_gingerbread_windmill: { zone: 'homes', name: '진저브레드 풍차', at: [7.9, 18.8], rot: 0, mount: 'ground', foot: [1.3, 1.29], h: 1.65 }, // 이웃 마을 3단계(쓰다듬기 150번, 우유병 급수탑 · 버터 정자와 같은 단계). 골목 서쪽 끝 남쪽 모서리, 우유병 급수탑 앞 — 진저브레드 몸통 · 아이싱 창 · 아치 문 · 네 날개. 카메라 쪽 가장자리라 뒤 소품을 안 가림 (Tripo 12-14 08:56 배치 반입, 5,722면)
  homes_butter_gazebo: { zone: 'homes', name: '버터 정자', at: [14.3, 18.2], rot: 0, mount: 'ground', foot: [2.0, 1.93], h: 1.78 }, // 이웃 마을 3단계(쓰다듬기 150번, 빨랫줄 · 대문과 같은 단계). 골목 남쪽 끝 서편 — 녹은 버터 지붕 · 버터 덩어리 · 나무 기둥 넷 · 둥근 받침 · 안 작은 탁자. 예약은 공원이었지만 공원은 연못 밖 빈자리가 없어 이웃 마을로(슬롯 이름도 homes_). 2.2 판에서 실물 비율 그대로 2.0 (Tripo 12-14 07:27 대기열 → Drive 22:36 UTC 반입, 1 : 0.96 : 0.89)
  homes_cupcake_topiary: { zone: 'homes', name: '컵케이크 토피어리', at: [29.0, 11.6], rot: 0, mount: 'ground', foot: [0.61, 0.61], h: 1.0 }, // 이웃 마을 3단계. 골목 동쪽 끝 정원 — 컵케이크 받침 컵 · 잎 크림 · 줄기 · 둥근 잎 공 · 꼭대기 빨간 체리(앞 판은 네온 단색 · 뾰족 조각으로 탈락 → 재재생성본 rev 3) (Tripo 12-14 07:27 대기열 → Drive 22:36 UTC 반입, 0.61 : 0.61 : 1)
  homes_shortcake_cottage: { zone: 'homes', name: '딸기 쇼트케이크 오두막', at: [29.9, 15.2], rot: 0, mount: 'ground', foot: [1.2, 1.18], h: 1.11 }, // 이웃 마을 3단계(쓰다듬기 150번, 컵케이크 토피어리와 같은 단계). 12-14 정기 체크 Tripo strawberry_shortcake_cottage(9,974 삼각형 · 605,344 B). 골목 동쪽 끝 정원 — 빨랫줄(29.4, 13.6) 남쪽 · 꽃 아치(29.1, 18.1) 북쪽 사이 빈 잔디. 실물 비율 1 × 0.92 × 0.99 그대로, 화면 가림 0 · 이 자리에 서서 가리는 소품 0
  homes_rose_arch:    { zone: 'homes',   name: '장미 아치', at: [7.75, 10.75], rot: 0, mount: 'ground', foot: [1.1, 1.06], h: 1.1 }, // 이웃 마을 1단계(쓰다듬기 10번, 컵케이크 열기구와 같은 단계). 12-14 정기 체크 대기열 Tripo rose_flower_arch(5,676 삼각형 · 562,384 B). 골목 서쪽 끝 컵케이크 열기구 앞(남쪽 · 카메라 쪽) — 이웃 마을에 1.2 m 빈자리가 없어 1.1 m(폭 : 깊이 : 높이 = 0.995 : 0.956 : 1). 2단계 정원 꽃 아치(흰 꽃 · 29.1, 18.1)와는 골목 반대쪽 끝이고 모양 · 색이 달라 겹치지 않음. 화면 가림 · 다른 소품 가림 0%
  homes_picket_fence: { zone: 'homes',   name: '꽃 핀 흰 울타리', at: [28.25, 10.25], rot: 0, mount: 'ground', foot: [1.3, 0.56], h: 0.8 }, // 이웃 마을 2단계(쓰다듬기 50번, 텃밭 · 고양이 우물과 같은 단계). 12-14 정기 체크 지면 2차 Tripo white_picket_fence_flower_segment(5,678 삼각형 · 688,676 B). 큰길가 쿠키 시계탑(29.9, 8.4) 남쪽 · 컵케이크 토피어리(29.0, 11.6) 북쪽 사이 잔디, 앞(+z, 꽃 핀 쪽)이 카메라를 봄. 실물 비율 1 × 0.61 × 0.42 그대로, 화면 가림 0 · 시계탑 · 토피어리를 가리지 않음
};

/**
 * 예약 슬롯: Tripo 모델이 다운로드됐거나 만드는 중이지만 저장소 · Drive 에 아직 없는 소품.
 * 마을에 그리지 않는다(코드 도형도 없음 — 없는 모델 자리를 가짜로 채우지 않는다). 단계 props · 힌트에도 아직 넣지 않는다.
 * check_glb 는 town_<id>.glb 를 이 슬롯으로 알아서, 파일이 오면 바로 검사한다.
 * - at 이 있으면 자리 · 단계(stage = 그 구역 단계 번호)를 미리 골라 둔 것: 동선 · 3D · 150초 걷기 · 이름표 겹침 0 을 테스트가 그 단계부터 확인한다.
 *   상자는 실물을 보기 전 어림이라, 반입 때 GLB 비율에 맞춰 줄이거나 늘리고 다시 확인한다.
 * - got: Tripo 에서 다운로드까지 된 파일(크기 KB · 쿼드). 업로드가 막혀 아직 받지 못했다.
 * - quads: Tripo 에 요청했거나 전달받은 쿼드 수. 받은 GLB 삼각형이 quads × 2 를 넘으면 check_glb 가 반입 불가(요청한 감축본이 아님).
 * - noText: 글자 오류로 탈락한 판이 있는 간판 — 글자 있는 판은 반입 금지(town.json recheck 의 검수 통과 기록 전엔 로더 · check_glb 가 막는다).
 * 반입 = 파일을 바이트 그대로 www/assets/models/town_<id>.glb 로 → 이 항목을 TOWN_PROPS 로 옮기고 단계 props · 힌트 · 코드 도형을 넣고 → town.json ready.
 * (12-14 05:15 예약한 버스정류장 · 크로와상 그네 · 우유병 우체통, 12-14 정기 체크에 예약한 5종도 같은 날 Drive 업로드 → 반입해 TOWN_PROPS 로 옮겼다.)
 * (12-14 정기 체크 후속에 예약한 크루아상 아치 · 치즈 조각 화단 · 프레첼 울타리는 2차 반입 때 Drive 업로드 → 반입. 크루아상 아치는 별관 앞에 자리가 없어 농장으로 옮기며 farm_croissant_arch 로 이름을 바꿨다.)
 * 지금 예약: 치즈 베이커리 키오스크 건물 · 도넛 파라솔 카페 테이블 세트 · 발바닥 징검다리 정원 다리(Tripo 스마트 메시 6,000면 생성 중).
 */
export const TOWN_PROP_RESERVED = {
  // 비어 있음 — 08:56 배치(Drive 00:18 UTC, 링크가 있는 모든 사용자 뷰어) 진저브레드 풍차 · 컵케이크 열기구는 바로 TOWN_PROPS 로 반입했다.
  //   같은 배치 프레첼 아치 문(pretzel_arch_gate.glb)은 이미 있는 상점가 프레첼 아치 문(shops_pretzel_gate, Drive town_pretzel_arch_gate.glb)과 같은 소품이라 중복 · 보류(자리 · 파일 없음).
  // 09:00 확정 4종(푸딩 연못 스푼 다리 재생성본 · 꿀단지 오두막 · 도넛 회전목마 · 팝콘 수레)은 Drive 00:00 UTC 업로드 + 링크 뷰어 확인 뒤 바로 TOWN_PROPS 로 반입했다.
  // 08:43 대기열 3종(와플 대관람차 · 도토리 도서관 · 머랭 구름 전망대)은 Drive 23:43 UTC 업로드 + 링크 뷰어 확인 뒤 바로 TOWN_PROPS 로 반입했다(그때 푸딩 연못 스푼다리 1차본은 얼굴이 생겨 불합격 · 재생성).
  // 08:29 대기열 4종(쿠키 시계탑 · 우유병 급수탑 · 치즈 웨지 미끄럼틀 · 딸기잼 병 온실)은 Drive 23:29 UTC 업로드 + 링크 뷰어 확인 뒤 바로 TOWN_PROPS 로 반입했다.
  // 08:16 대기열 4종(마카롱 가로등 · 크루아상 버스정류장 · 바게트 이정표 · 롤케이크 터널)은 Drive 23:16 UTC 업로드 + 링크 뷰어 확인 뒤 바로 TOWN_PROPS 로 반입했다.
  // 그 전 — 12-14 07:27 대기열 6종(버터 정자 · 꿀단지 벌통 · 컵케이크 토피어리 · 롤케이크 그네 · 치즈 바퀴 풍차 · 팬케이크 무대)은 Drive 업로드 + 링크 뷰어 확인(22:36 UTC) 뒤
  //   2차 대기열 6종(딸기 케이크 분수 · 프레첼 아치 문 · 블루베리 머핀 우체통 · 찻주전자 정자 · 와플 울타리 벤치 · 시나몬 롤 전망대, 22:58 UTC)과 함께 TOWN_PROPS 로 반입했다.
  //   다음 Tripo 소품도 Drive 에 없으면 여기(zone · name)만 잡는다 — 파일 이름으로 check_glb 가 슬롯을 안다.
};
export const townPropSlot = (id) => `town_${id}`;
export const townPropFile = (id) => `town_${id}.glb`;

/**
 * 구역 바닥 교체 슬롯: 마을(ui/town.js)이 이미 코드 도형으로 그리는 구역 바닥을 GLB 하나로 바꾸는 자리.
 * 구역 소품(TOWN_PROPS)과 달리 단계가 올라 생기지 않는다. stage: 그 구역 단계가 이 값 이상이면 보인다(-1 = 구역이 잠겨 있어도, 마을이 늘 그리는 건물).
 * 3D 슬롯 이름 · 파일은 소품과 같은 규칙(town_<id>). GLB 가 없거나 깨지면 game/town_props.js buildTownBase() 가 null
 * → 마을이 원래 코드 도형(replaces, 폴백 도형)을 그대로 그린다. foot · h: 원래 코드 도형이 차지하던 자리(앞 = +Z, 큰길 쪽).
 * tris · mb · calls: 이 슬롯의 권장 삼각형 · 용량(MB) · 프리미티브 상한(마을 소품 예산 8,000 · 2 MB · 3 대신, tools/check_glb.mjs SCENE_BUDGET). 한 파일 10 MB 를 넘으면 CI 가 막는다.
 * glbProps: 이 바닥 교체가 GLB 일 때만 자리를 바꾸는 소품 { id: { at?, dy? } } — 코드 건물 벽에 맞춘 소품이 GLB 정면을 파고들지 않게.
 *   dy 는 코드 도형 · GLB 모두 마지막 높이에 더한다. GLB 가 없으면(코드 건물) 원래 자리 그대로.
 */
export const TOWN_BASE = {
  farm_wheat:      { zone: 'farm',   stage: 0,  name: '밀밭 플롯',       at: [-27.5, -9.0],  rot: 0, mount: 'ground', foot: [6.2, 7.7], h: 0.9, tris: 12000, mb: 2, replaces: '재료 농장 밀밭 6줄 (ui/town.js 코드 도형)' },
  bakery_building: { zone: 'bakery', stage: -1, name: '베이커리 건물 외관', at: [-9.5, -8.95], rot: 0, mount: 'ground', foot: [9.8, 7.3], h: 6.6, tris: 20000, mb: 3, calls: 5, replaces: '베이커리 벽 · 지붕 · 굴뚝 · 차양 · 문 · 창 · 간판 (ui/town.js 코드 도형)',
    // Tripo 베이커리 건물(12-14 반입)은 높이 6.6 에 맞춰 6.5 × 6.3 으로 줄고 정면이 z -5.82 까지 나온다 → 창가 꽃 상자(벽에 거는 높이 0.55)가
    // 오른쪽 앞 모서리를 파고들어서, GLB 일 때는 돌 기단 앞 땅 위 화단으로 내린다
    glbProps: { bakery_flowerbox: { at: [-9.5, -5.55], dy: -0.55 } } },
  // Tripo village_milk_shop(12-14 02:30): 상점가 가운데 잡화점(벽 3.3×4.4 · 높이 3.8 + 지붕 1.5, 중심 25.5, -8.4, 차양이 z -5.6 까지)을
  // 상점가가 1단계(노점이 선 거리)가 되면 우유 가게로 바꾼다. 앞은 전구 줄(z -5.65~)에서 0.05 비운다. 양옆 꽃집 · 젤리 가게 피라미드 지붕
  // (실제 바닥 x 19.89~23.71 · 27.29~31.11)과는 0.04 씩 띄움
  shops_milk_shop: { zone: 'shops',  stage: 1,  name: '우유 가게',       at: [25.5, -8.15],  rot: 0, mount: 'ground', foot: [3.5, 4.9], h: 5.3, tris: 12000, mb: 2, replaces: '상점가 가운데 잡화점 벽 · 지붕 · 차양 · 문 · 간판 (ui/town.js 코드 도형, 꽃집 · 젤리 가게는 그대로)' },
  // Tripo 고양이 발바닥 분수(12-14 04:20 반입): 광장이 1단계(꽃길 광장, 포토카드 2장)가 되면 코드 분수가 바뀐다 — 0단계 · 잠김은 코드 분수
  plaza_fountain:  { zone: 'plaza',  stage: 1,  name: '고양이 발바닥 분수', at: [12.5, -7.5], rot: 0, mount: 'ground', foot: [4.8, 4.8], h: 2.8, tris: 10000, mb: 2, calls: 4, replaces: '분수 수반 · 물 · 기둥 · 접시 · 물줄기 (ui/town.js 코드 도형, 광장 바닥 · 가로등 · 벤치는 그대로)' },
};
/** 지금 보여야 하는 바닥 교체 슬롯 (구역이 열려 있고 그 단계 이상) */
/**
 * 마을 모양 교체 슬롯: 마을(ui/town.js)이 같은 코드 도형을 여러 군데 되풀이해 그리는 것(가로수 · 광장 가로등)을 GLB 하나로 바꾼다.
 * 구역 단계와 상관없이 늘 보인다. GLB 하나를 자리마다 복제(도형 · 재질 공유)해 놓으므로 한 개 예산이 소품(8,000)보다 작다:
 * count × tris 가 탑뷰 마을 화면 예산(12만 삼각형, docs/3D_PROPS.md "모바일 에셋 예산") 안에서 소품 · 건물 몫을 남겨야 한다.
 * foot · h: 크기 1 일 때 코드 도형이 차지하는 자리(마을이 넘기는 s 만큼 같은 비율로 키운다). count: 마을이 그리는 개수(e8c4f24 + 6.4 수정 뒤).
 * GLB 가 없거나 깨지면 layer.shape() 가 null → 마을이 원래 코드 도형을 그린다(merge-checklist 6.3 열한 · 열두 번째).
 */
export const TOWN_SHAPES = {
  street_tree:      { name: '마을 가로수', foot: [2.1, 2.1], h: 2.6,  count: 21, tris: 2000, mb: 1, calls: 2, replaces: 'ui/town.js tree() 코드 나무 — 줄기 상자 + 공 모양 잎(지름 2.1 · 높이 2.6 × s). 광장 2 · 상점가 2 · 농장 2 · 정류장 2 · 공원 7 · 이웃 마을 6그루, 둘레 숲(InstancedMesh)은 코드 그대로' },
  plaza_bread_lamp: { name: '빵 가로등',   foot: [0.5, 0.5], h: 2.75, count: 5,  tris: 2000, mb: 1, calls: 2, replaces: '광장 분수 둘레 가로등 — 기둥(높이 2.4) + 불빛 공(y 2.5). 6개 중 광장 입구 1개는 6.4 수정 1 로 빠져 5개' },
};

/**
 * 지면 장식 GLB(12-14 정기 체크 "cobblestone/meadow 는 지면 장식으로 '찰흙 덩어리' 해소에 우선"): 잔디 위에 까는 낮은 조각.
 * 지면 묶음(game/town_ground.js 의 코드 잔디 · 길 · 꽃밭)은 그대로 두고, 그 위 빈 잔디 자리(data/town_ground.js GROUND_ACCENTS)에 복제본을 놓는다.
 * 코드 도형 대체가 없다 — GLB 가 없거나 깨지면 그 자리는 코드 잔디 그대로(가짜 장식을 그리지 않는다).
 * foot · h: 크기 1 일 때 차지하는 자리(GROUND_ACCENTS 의 s 만큼 같은 비율). tilt: 맞추기 전에 모델을 돌리는 각(x, y, z) —
 * 들풀 패치는 세워진 판(앞면 +Z)이라 눕힌다. sink: 땅에 묻는 깊이(크기 1 기준) — 눕힌 들풀 판 뒷면 풀이 땅 밑으로.
 * 납작한 땅 조각이라 화면에서는 LOD 1 단계(삼각형 약 2,000~4,000)부터 그린다(town_lod.js attachTownLOD, 받은 9,000~10,000 은 차이가 안 보인다).
 */
export const TOWN_GROUND_GLB = {
  ground_cobblestone: { name: '자갈 돌길 조각', foot: [1.8, 1.74], h: 0.17, minLevel: 1 },
  ground_meadow:      { name: '들풀 꽃 패치',   foot: [1.6, 1.49], h: 0.62, tilt: [-Math.PI / 2, 0, 0], sink: 0.4, minLevel: 1 },
  ground_flower_bed:  { name: '둥근 꽃밭',      foot: [1.4, 1.4],  h: 0.2,  minLevel: 1 },
  // 지면 2차(12-14 정기 체크 "기존 지면 GLB 4종과 함께 반입"): 둥근 풀밭 두 가지는 흙 테두리(크기 1 기준 0.1 남짓)를 땅에 묻어 풀만 보이게,
  // 징검돌 판 · 흙길 조각은 세워진 판이라 눕힌다. 흙길 조각은 앞면이 10.6° 비탈(쐐기)이라 -90° 대신 -79.4° 눕혀 길 윗면을 수평으로 맞추고 쐐기 밑은 묻는다
  // 클로버 풀밭은 정원 풍경 6차에 Drive 같은 파일(clover_patch.glb)의 새 판(04:37 UTC — 흙 테두리 원판 → 클로버 잎 수북한 원판)으로 덮어씀: 크기 · 높이 · 묻는 깊이 다시 잼
  ground_clover:         { name: '클로버 풀밭', foot: [1.3, 1.29], h: 0.65, sink: 0.079, minLevel: 1 },
  ground_grass_tuft:     { name: '풀 덤불 풀밭',  foot: [1.2, 1.2],  h: 0.42, sink: 0.12, minLevel: 1 },
  ground_stepping_stone: { name: '징검돌 판',     foot: [1.6, 1.6],  h: 0.21, tilt: [-Math.PI / 2, 0, 0], sink: 0.13, minLevel: 1 },
  ground_dirt_path:      { name: '흙길 조각',     foot: [1.8, 1.77], h: 0.94, tilt: [-1.3858, 0, 0], sink: 0.77, minLevel: 1 },
  // 정원 풍경 3차(12-14 정기 체크 대기열 3건 — Drive 02:02 · 02:18 · 02:36 UTC): 구역 안은 소품이 꽉 차(1.2 m 빈자리 0 — 공원 · 이웃 마을 · 농장 · 상점가),
  // 낮은 정원 풍경 7종은 구역 사이 잔디에 지면 장식으로 깐다. 모두 서 있는 모델(눕히지 않음) · 풀밭 받침 둘레(크기 1 기준 높이 0.05~0.16)를 땅에 묻는다.
  // 화면 높이(h − sink)는 지면 장식 상한(GROUND_DECOR_MAX_H 0.65) 안. 자리마다 가게 단계(GROUND_ACCENTS 6번째 값)부터 깔려 가게가 클수록 마을 풍경이 늘어난다
  ground_wooden_fence:   { name: '나무 울타리',   foot: [1.3, 1.3],  h: 0.64, sink: 0.09, minLevel: 1 },
  ground_lily_pond:      { name: '연잎 작은 연못', foot: [1.6, 1.59], h: 0.51, sink: 0.1, minLevel: 1 },
  ground_hill_mound:     { name: '풀 언덕',       foot: [1.8, 1.81], h: 0.67, sink: 0.15, minLevel: 1 },
  ground_wooden_bridge:  { name: '개울 나무다리', foot: [1.7, 1.27], h: 0.61, sink: 0.08, minLevel: 1 },
  ground_lavender:       { name: '라벤더 꽃밭',   foot: [1.3, 1.28], h: 0.52, sink: 0.09, minLevel: 1 },
  ground_bird_bath:      { name: '새 물그릇 돌대', foot: [1.0, 0.99], h: 0.61, sink: 0.05, minLevel: 1 },
  ground_stone_lantern:  { name: '돌 석등',       foot: [1.0, 0.94], h: 0.64, sink: 0.045, minLevel: 1 },
  // 정원 풍경 4차(12-14 정기 체크 대기열 18종 — Drive 업로드 · 링크 뷰어 확인, 수국 덤불은 검수 탈락): 길 · 잔디 · 꽃밭 11종. "바닥에 깔려 보이게(떠 보이거나 덩어리로 뭉치지 않게)" —
  // 위에서 쏜 광선 높이 지도(40 × 40)의 넓은 받침 윗면을 땅 높이에 맞춰 묻는다: 돌 포장 · 이끼 돌길 · 둥근 클로버 잔디는 땅 위 0.07 ~ 0.13 만 보이고, 꽃밭은 받침 없이 꽃만.
  // 해바라기 풀밭은 뾰족한 풀 치마를 거의 다 묻고, 둥근 클로버 잔디는 51° 기운 원반이라 -0.86 rad 눕힌다. 갈대 웅덩이는 물면이 받침보다 낮아(0.054) 그 아래(0.045)까지만 묻는다
  ground_cobble_square:  { name: '돌 포장 조각',   foot: [1.6, 1.55], h: 0.21, sink: 0.14, minLevel: 1 },
  ground_mossy_path:     { name: '이끼 돌길 굽이', foot: [1.45, 1.8], h: 0.23, sink: 0.1, minLevel: 1 },
  ground_clover_round:   { name: '둥근 클로버 잔디', foot: [1.23, 1.3], h: 0.41, tilt: [-0.86, 0, 0], sink: 0.29, minLevel: 1 },
  ground_tulip:          { name: '튤립 꽃밭',     foot: [1.3, 1.29], h: 0.4, sink: 0.085, minLevel: 1 },
  ground_flower_lane:    { name: '꽃길 조각',     foot: [1.44, 1.6], h: 0.56, sink: 0.19, minLevel: 1 },
  ground_reed_pond:      { name: '갈대 웅덩이',   foot: [1.5, 1.36], h: 0.43, sink: 0.045, minLevel: 1 },
  ground_lavender_round: { name: '둥근 라벤더 밭', foot: [1.2, 1.2],  h: 0.66, sink: 0.145, minLevel: 1 },
  // 해바라기 풀밭은 정원 풍경 6차에 다시 만든 판(sunflower_patch_v2 — 뾰족 풀 치마 없이 큰 해바라기 셋)으로 같은 파일명에 덮어씀: 꽃대가 0.65 m 를 넘어 키 큰 지면 장식(tree)
  ground_sunflower:      { name: '해바라기 풀밭', foot: [1.2, 1.2], h: 0.98, sink: 0.143, tree: true, minLevel: 1 },
  ground_rose_bush:      { name: '장미 덤불',     foot: [1.1, 1.1],  h: 0.67, sink: 0.065, minLevel: 1 },
  ground_shrub_cluster:  { name: '동글 관목 셋',  foot: [1.1, 1.08], h: 0.73, sink: 0.125, minLevel: 1 },
  ground_flower_hedge:   { name: '꽃 산울타리 공', foot: [0.8, 0.78], h: 0.65, sink: 0.03, minLevel: 1 },
  // 나무 3종(벚나무 · 단풍나무 · 그늘나무 벤치)은 구역 안 1.6 m 빈자리가 없어(구역 9곳 모두 1.4 m 벤치 자리도 0 ~ 4곳) 구역 사이 잔디에 '지면 나무'로 —
  // tree: true 는 높이 상한이 GROUND_TREE_MAX_H(2.0). 받침 원판(형광 초록 · 주황 테두리)은 묻고, 화면 가림 0 · 소품 · 장식을 가리지 않는 자리만
  ground_cherry_tree:    { name: '벚나무',        foot: [1.78, 1.67], h: 1.9, sink: 0.11, tree: true, minLevel: 1 },
  ground_maple_tree:     { name: '단풍나무',      foot: [1.83, 1.81], h: 1.9, sink: 0.13, tree: true, minLevel: 1 },
  ground_shade_tree:     { name: '그늘나무 벤치', foot: [1.78, 1.78], h: 1.9, sink: 0.11, tree: true, minLevel: 1 },
  // 정원 풍경 5차(12-14 정기 체크 13:02 · 13:13 대기열 + 13:17 Drive 업로드 7종): 꽃 들판 둘은 받침 윗면까지 묻어 꽃만 0.1 m 남짓 —
  // 코스모스 들판은 세로 원반(앞면 +z)이라 -1.53 rad · z -0.07 rad 눕혀 가장 납작하게(높이 0.138). 빨간 버섯 숲은 낮은 장식(0.65 m 안),
  // 소나무 셋 · 버드나무 연못 · 대나무 숲 · 빨간 지붕 돌우물은 키 큰 지면 장식(tree — 높이 상한 2 m, 소품 · 장식을 가리지 않는 자리만).
  // 돌우물 · 버섯 숲은 공원 소품(꽃 두른 돌우물 · 빨간 버섯 의자)과 다른 파일 · 다른 모양이지만 같은 종류라 공원에서 멀리 둔다
  ground_daisy_meadow:   { name: '데이지 들판',    foot: [1.6, 1.59], h: 0.17, sink: 0.07, minLevel: 1 },
  ground_cosmos_meadow:  { name: '코스모스 들판',  foot: [1.6, 1.59], h: 0.23, tilt: [-1.53, 0, -0.07], sink: 0.136, minLevel: 1 },
  ground_mushroom_grove: { name: '빨간 버섯 숲',   foot: [1.05, 1.04], h: 0.74, sink: 0.1, minLevel: 1 },
  ground_pine_trees:     { name: '소나무 셋',      foot: [1.79, 1.8], h: 1.63, sink: 0.122, tree: true, minLevel: 1 },
  ground_willow_pond:    { name: '버드나무 연못',  foot: [1.8, 1.65], h: 1.24, sink: 0.05, tree: true, minLevel: 1 },
  ground_bamboo_grove:   { name: '대나무 숲',      foot: [1.4, 1.08], h: 1.44, sink: 0.109, tree: true, minLevel: 1 },
  ground_stone_well:     { name: '빨간 지붕 돌우물', foot: [1.2, 1.2], h: 1.02, sink: 0.065, tree: true, minLevel: 1 },
  // 정원 풍경 6차(12-14 정기 체크 13:25 · 13:39 · 13:50 · 14:00 · 14:13 · 14:22 대기열 — Drive 04:25 ~ 05:22 UTC): 납작한 장식 15종 + 키 큰 지면 장식 8종(새 피크닉 돗자리는 14:29 폐기 — 반입 안 함).
  // 모두 풀밭 원판 위 모형이라 원판 윗면(위에서 쏜 광선 높이 지도의 아래 분위)을 땅 높이에 맞춰 묻는다. 키 큰 라벤더는 보라 흙더미 받침까지 묻어 꽃대만(받침이 마을 잔디색).
  // tree: true 는 나무만이 아니라 '키 큰 지면 장식'(높이 상한 2 m — 새집 · 수레 · 안내판 · 노점 · 꽃대) — 소품 · 다른 장식을 가리지 않는 자리만
  ground_flat_stones:      { name: '넓적 징검돌 넷', foot: [1.5, 1.5], h: 0.3, sink: 0.141, minLevel: 1 },
  ground_stone_pond:       { name: '돌 두른 연못', foot: [1.5, 1.48], h: 0.34, sink: 0.131, minLevel: 1 },
  ground_vegetable_garden: { name: '채소 텃밭', foot: [1.6, 1.49], h: 0.46, sink: 0.118, minLevel: 1 },
  ground_garden_lantern:   { name: '정원 돌등 둘', foot: [1.2, 1.2], h: 0.62, sink: 0.156, minLevel: 1 },
  ground_strawberry:       { name: '딸기 밭', foot: [1.2, 1.2], h: 0.61, sink: 0.154, minLevel: 1 },
  ground_arch_bridge:      { name: '아치 나무다리', foot: [1.4, 1.39], h: 0.6, sink: 0.129, minLevel: 1 },
  ground_log_bench:        { name: '통나무 벤치', foot: [1.2, 1.12], h: 0.64, sink: 0.128, minLevel: 1 },
  ground_poppy_meadow:     { name: '양귀비 들판', foot: [1.4, 1.4], h: 0.69, sink: 0.169, minLevel: 1 },
  ground_garden_fence:     { name: '뾰족 나무 울타리', foot: [1.4, 1.37], h: 0.7, sink: 0.161, minLevel: 1 },
  ground_moss_rock:        { name: '이끼 바위', foot: [1.2, 1.17], h: 0.7, sink: 0.143, minLevel: 1 },
  ground_rose_shrub:       { name: '살구빛 장미 덤불', foot: [1.1, 1.09], h: 0.68, sink: 0.114, minLevel: 1 },
  ground_beehive:          { name: '꿀벌 통', foot: [1.0, 0.96], h: 0.7, sink: 0.07, minLevel: 1 },
  ground_tulip_meadow:     { name: '튤립 들판', foot: [1.3, 1.29], h: 0.77, sink: 0.13, minLevel: 1 },
  ground_pumpkin:          { name: '호박 셋', foot: [0.98, 0.94], h: 0.73, sink: 0.096, minLevel: 1 },
  ground_ivy_wall:         { name: '담쟁이 돌담', foot: [1.4, 1.36], h: 0.77, sink: 0.125, minLevel: 1 },
  ground_birdhouse:        { name: '새집 기둥', foot: [1.0, 1.0], h: 0.9, sink: 0.075, tree: true, minLevel: 1 },
  ground_wheelbarrow:      { name: '꽃 외바퀴 수레', foot: [1.0, 1.0], h: 0.81, sink: 0.108, tree: true, minLevel: 1 },
  ground_signpost:         { name: '나무 길 안내판', foot: [1.0, 1.0], h: 0.8, sink: 0.086, tree: true, minLevel: 1 },
  ground_market_stall:     { name: '줄무늬 차양 노점', foot: [1.3, 1.29], h: 0.96, sink: 0.1, tree: true, minLevel: 1 },
  ground_lavender_stalks:  { name: '키 큰 라벤더', foot: [1.1, 1.1], h: 1.21, sink: 0.341, tree: true, minLevel: 1 },
  ground_daffodil:         { name: '수선화', foot: [1.0, 0.97], h: 1.03, sink: 0.095, tree: true, minLevel: 1 },
  ground_fern_grove:       { name: '고사리 숲', foot: [1.2, 1.2], h: 1.13, sink: 0.121, tree: true, minLevel: 1 },
  ground_apple_tree:       { name: '사과나무', foot: [1.8, 1.79], h: 2.03, sink: 0.184, tree: true, minLevel: 1 },
  // 13:50 대기열 flower_cart_patch.glb = 네 바퀴 꽃 짐수레(풀밭 원판). 가게 구역 '꽃수레'(shops_flower_cart — 포장 바닥 · 1.7 × 0.9 상자 · 재생성본 rev 2 검수 대기) 슬롯과는
  // 받침 · 비율이 달라 따로 지면 장식으로. 외바퀴 꽃 수레 둘(farm_flower_barrow · ground_wheelbarrow)과는 8 m 넘게 띄움
  ground_flower_wagon:     { name: '꽃 짐수레', foot: [1.0, 1.0], h: 0.71, sink: 0.08, minLevel: 1 },
  // 정원 풍경 7차(12-14 정기 체크 14:29 · 14:38 대기열 — Drive 05:29 · 05:38 UTC): 풀밭 원판 위 모형 8종, 원판 윗면(높이 지도 아래 분위)까지 묻음.
  // 구역 사이에 1.5 m 빈 잔디가 거의 없어 키 큰 정자 · 풍차는 앞 장식과 1.9 m(다른 키 큰 장식은 2.5 m)까지 붙여 북쪽 잔디 띠에 — 정자 + 분수는 북동 모퉁이
  // 정원 한 장면으로, 풍차는 북쪽 띠 가운데 눈표로. 같은 종류 소품(정자 · 풍차 · 분수 · 우체통 · 화분 · 버섯 · 고양이 동상)과는 8 m · 같은 종류끼리 10 m 넘게.
  // 버섯 고리는 5차 빨간 버섯 숲(큰 버섯 덩어리) · 공원 버섯 의자(큰 버섯 셋)와 달리 작은 버섯이 원을 그리는 모양이라 중복 아님 — 따로 받음
  ground_windmill:         { name: '작은 풍차', foot: [1.2, 1.2], h: 1.01, sink: 0.12, tree: true, minLevel: 1 },
  ground_mushroom_ring:    { name: '버섯 고리', foot: [1.2, 1.19], h: 0.52, sink: 0.092, minLevel: 1 },
  ground_cat_statue:       { name: '풀밭 고양이 조각', foot: [1.0, 0.99], h: 0.74, sink: 0.091, tree: true, minLevel: 1 },
  ground_garden_fountain:  { name: '이층 정원 분수', foot: [1.2, 1.19], h: 0.7, sink: 0.08, minLevel: 1 },
  ground_gazebo:           { name: '빨간 지붕 정자', foot: [1.5, 1.49], h: 1.13, sink: 0.113, tree: true, minLevel: 1 },
  ground_mailbox:          { name: '우체통 기둥', foot: [0.99, 1.0], h: 0.62, sink: 0.077, minLevel: 1 },
  ground_herb_garden:      { name: '허브 상자 텃밭', foot: [1.19, 1.2], h: 0.59, sink: 0.094, minLevel: 1 },
  ground_clothesline:      { name: '빨랫줄', foot: [1.3, 1.28], h: 0.72, sink: 0.133, minLevel: 1 },
  // 정원 풍경 8차(12-14 정기 체크 14:53 대기열 — Drive 05:52 UTC): 풀밭 원판 위 모형 5종. 이미 있는 슬롯과 같은 종류지만 다른 파일 · 다른 모양이라 새 지면 장식으로 —
  // 어린 벚꽃나무는 4차 벚나무(cherry_blossom_tree.glb — 큰 나무 · 형광 연두 받침)와 달리 작은 나무 · 회색 원판이라, 회색 윗면과 그 위 라임빛 풀잎 덩어리(캐노피 밖 높이 지도 q95)까지 묻어 줄기 · 캐노피만 남긴다.
  // 흙 빵 화덕은 농장 '실외 빵 화덕'(farm_bread_oven — 1.4 × 1.2 · 높이 1.8 굴뚝 화덕, 아직 반입 전) 슬롯과 비율(높이 : 폭 0.64 대 1.3)이 달라 지면 장식으로(풀밭 고양이 조각과 같은 원칙).
  // 같은 종류 소품(벚나무 · 석등 둘 · 빵 화덕 · 그네 둘 · 우유병 소품)과 8 m · 같은 장식끼리 10 m 넘게
  ground_blossom_tree:     { name: '어린 벚꽃나무', foot: [1.8, 1.8], h: 1.26, sink: 0.28, tree: true, minLevel: 1 },
  ground_lantern_rocks:    { name: '돌 두른 석등', foot: [1.05, 0.95], h: 0.64, sink: 0.06, minLevel: 1 },
  ground_clay_oven:        { name: '흙 빵 화덕', foot: [1.15, 1.15], h: 0.73, sink: 0.107, minLevel: 1 },
  ground_wooden_swing:     { name: '나무 그네', foot: [1.1, 1.09], h: 0.9, sink: 0.08, tree: true, minLevel: 1 },
  ground_milk_crate:       { name: '우유병 나무 상자', foot: [1.1, 1.09], h: 0.54, sink: 0.1, minLevel: 1 },
};

/**
 * 마을 밖 이웃 동네(TOWN_HAMLET_GLB, 12-15 Drive 'cheese-cat tripo' 전체 대조 — 저장소에 없던 Tripo 소품 14종):
 * 마을 안은 구역 · 구역 사이 잔디 모두 빈자리가 없어(1.2 m 빈자리 0), 둘레 나무줄 바깥 동 · 서쪽 들판(x 38 ~ 44, 마을 밖 밭 조각보 위)에
 * 작은 이웃 동네로 둔다 — 줌 1 큰 화면 가장자리가 밭 무늬만 있던 곳이 집 · 풍차 · 등대 · 분수가 있는 동네가 된다.
 * 지면 장식(TOWN_GROUND_GLB)과 같은 방식(복제본 · 코드 대체 없음 · LOD 1 단계부터), 자리는 data/town_ground.js GROUND_HAMLET.
 * foot · h: 크기 1 일 때 자리(실물 비율 — 받은 모델의 폭 : 깊이 : 높이 그대로), 마을 안 소품보다 한 둘레 크게(멀리 가장자리라).
 * 파일은 Drive 에서 받은 바이트 그대로 town_<id>.glb. 금속거칠기 텍스처가 있는 11종은 town.json matte 로 읽을 때만 무광.
 */
export const TOWN_HAMLET_GLB = {
  hamlet_jam_cottage:         { name: '딸기잼 병 오두막',   foot: [2.0, 1.98], h: 2.2,  minLevel: 1 }, // jam_jar_cottage.glb 0.91 : 1 : 0.90
  hamlet_waffle_bookshop:     { name: '와플 지붕 책방',     foot: [2.16, 2.5], h: 2.4,  minLevel: 1 }, // waffle_roof_bookshop.glb 0.90 : 1 : 1.04
  hamlet_muffin_station:      { name: '머핀 기차역',        foot: [2.32, 2.32], h: 2.0, minLevel: 1 }, // muffin_train_station.glb 1.16 : 1 : 1.16
  hamlet_strawberry_windmill: { name: '딸기우유 풍차',      foot: [2.42, 2.39], h: 2.6, minLevel: 1 }, // strawberry_milk_windmill.glb 0.93 : 1 : 0.92
  hamlet_cupcake_lighthouse:  { name: '컵케이크 등대',      foot: [1.82, 1.87], h: 2.4, minLevel: 1 }, // cupcake_lighthouse.glb 0.76 : 1 : 0.78
  hamlet_pancake_terrace:     { name: '팬케이크 테라스',    foot: [2.2, 2.52], h: 1.8,  minLevel: 1 }, // pancake_stack_terrace.glb 1.22 : 1 : 1.40
  hamlet_cinnamon_carousel:   { name: '시나몬 롤 회전목마', foot: [1.84, 1.82], h: 2.0, minLevel: 1 }, // cinnamon_roll_carousel.glb 0.92 : 1 : 0.91
  hamlet_gingerbread_stop:    { name: '진저브레드 정류장',  foot: [1.76, 1.37], h: 1.4, minLevel: 1 }, // gingerbread_bus_stop.glb 1.26 : 1 : 0.98
  hamlet_honey_well:          { name: '꿀 막대 우물',       foot: [1.44, 1.44], h: 1.2, minLevel: 1 }, // honey_dipper_well.glb 1.20 : 1 : 1.20
  hamlet_donut_fountain:      { name: '도넛 분수',          foot: [1.51, 1.51], h: 1.3, minLevel: 1 }, // donut_fountain.glb 1.16 : 1 : 1.16
  hamlet_croissant_bench:     { name: '크루아상 벤치',      foot: [0.92, 0.54], h: 0.75, minLevel: 1 }, // croissant_bench.glb 1.22 : 1 : 0.72
  hamlet_teacup_planter:      { name: '찻잔 화분',          foot: [0.87, 0.77], h: 0.7, minLevel: 1 }, // teacup_planter.glb 1.24 : 1 : 1.10
  hamlet_baguette_lamp:       { name: '바게트 가로등',      foot: [0.54, 0.54], h: 1.8, minLevel: 1 }, // baguette_lamp_post.glb 0.30 : 1 : 0.30
  hamlet_clover_plant:        { name: '클로버 풀 둔덕',     foot: [1.8, 1.8],  h: 0.5, sink: 0.05, minLevel: 1 }, // clover_plant.glb 3.61 : 1 : 3.62
  // 12-15 2차: Drive HD(대부분 145 MB 원본) 경량화본 27종 — 바깥 띠(x ±46 ~ 52). 고양이 4종은 앉아 쉬는 이웃 고양이(움직이지 않음)
  hamlet_honeypot_stand:      { name: '꿀단지 벌통 받침', foot: [1.04, 0.81], h: 1.0, minLevel: 1 }, // Drive 012 HD → 8000 삼각형 1.03 : 1 : 0.81
  hamlet_flower_arbor:        { name: '등나무 꽃 아치', foot: [1.84, 1.98], h: 1.8, minLevel: 1 }, // Drive 029 HD → 8000 삼각형 1.02 : 1 : 1.09
  hamlet_honeycomb_cottage:   { name: '벌집 오두막', foot: [2.24, 2.18], h: 1.6, minLevel: 1 }, // Drive 030 HD → 8000 삼각형 1.40 : 1 : 1.36
  hamlet_topiary_pots:        { name: '화분 토피어리', foot: [0.75, 0.7], h: 1.0, minLevel: 1 }, // Drive 032 HD → 8000 삼각형 0.75 : 1 : 0.69
  hamlet_wood_signpost:       { name: '나무 이정표', foot: [0.97, 0.56], h: 1.3, minLevel: 1 }, // Drive 035 HD → 8000 삼각형 0.74 : 1 : 0.43
  hamlet_white_fence:         { name: '흰 울타리', foot: [1.84, 0.53], h: 0.55, minLevel: 1 }, // Drive 036 HD → 8000 삼각형 3.34 : 1 : 0.95
  hamlet_garden_gazebo:       { name: '정원 정자', foot: [2.16, 2.11], h: 2.3, minLevel: 1 }, // Drive 039 HD → 8000 삼각형 0.94 : 1 : 0.92
  hamlet_water_pump:          { name: '손 펌프', foot: [1.16, 0.9], h: 1.1, minLevel: 1 }, // Drive 040 HD → 8000 삼각형 1.05 : 1 : 0.82
  hamlet_birdhouse:           { name: '새집', foot: [0.65, 0.63], h: 1.3, minLevel: 1 }, // Drive 044 HD → 8000 삼각형 0.50 : 1 : 0.48
  hamlet_street_lamp:         { name: '마을 가로등', foot: [0.83, 0.56], h: 1.8, minLevel: 1 }, // Drive 045 HD → 8000 삼각형 0.46 : 1 : 0.31
  hamlet_picnic_umbrella:     { name: '파라솔 피크닉 탁자', foot: [1.2, 1.2], h: 1.4, minLevel: 1 }, // Drive 048 HD → 8000 삼각형 0.86 : 1 : 0.86
  hamlet_veg_garden:          { name: '텃밭', foot: [1.39, 1.34], h: 0.7, minLevel: 1 }, // Drive 049 HD → 8000 삼각형 1.98 : 1 : 1.91
  hamlet_beehive:             { name: '꿀벌 통', foot: [1.14, 0.92], h: 1.0, minLevel: 1 }, // Drive 050 HD → 8000 삼각형 1.13 : 1 : 0.92
  hamlet_pretzel_stand:       { name: '프레첼 노점', foot: [1.18, 0.81], h: 1.2, minLevel: 1 }, // Drive 052 HD → 8000 삼각형 0.98 : 1 : 0.67
  hamlet_chicken_coop:        { name: '닭장', foot: [1.84, 1.89], h: 1.3, minLevel: 1 }, // Drive 053 HD → 8000 삼각형 1.42 : 1 : 1.45
  hamlet_flower_wheelbarrow:  { name: '꽃 수레', foot: [1.05, 1.19], h: 0.8, minLevel: 1 }, // Drive 054 HD → 8000 삼각형 1.31 : 1 : 1.48
  hamlet_hay_bale:            { name: '건초 더미', foot: [1.12, 1.1], h: 0.9, minLevel: 1 }, // Drive 056 HD → 8000 삼각형 1.24 : 1 : 1.22
  hamlet_stone_oven:          { name: '돌 빵 화덕', foot: [1.71, 1.23], h: 1.1, minLevel: 1 }, // Drive 071 HD → 8000 삼각형 1.55 : 1 : 1.11
  hamlet_cat_statue:          { name: '돌 고양이 석상', foot: [0.89, 0.9], h: 1.0, minLevel: 1 }, // Drive 072 HD → 8000 삼각형 0.88 : 1 : 0.89
  hamlet_cat_signpost:        { name: '고양이 이정표', foot: [0.97, 0.97], h: 1.5, minLevel: 1 }, // Drive 073 HD → 8000 삼각형 0.64 : 1 : 0.64
  hamlet_plaza_fountain:      { name: '옛 광장 분수', foot: [1.84, 1.83], h: 1.2, minLevel: 1 }, // Drive 074 HD → 8000 삼각형 1.53 : 1 : 1.52
  hamlet_bread_stall:         { name: '빵 노점', foot: [1.71, 1.27], h: 1.8, minLevel: 1 }, // Drive 076 HD → 8000 삼각형 0.95 : 1 : 0.70
  hamlet_bakery_sign:         { name: '빵집 안내판', foot: [0.71, 0.46], h: 1.4, minLevel: 1 }, // Drive 078 HD → 8000 삼각형 0.50 : 1 : 0.33
  hamlet_cat_white:           { name: '흰 이웃 고양이', foot: [0.53, 0.51], h: 0.7, minLevel: 1 }, // Drive 068 HD → 8000 삼각형 0.75 : 1 : 0.73
  hamlet_cat_calico:          { name: '삼색 이웃 고양이', foot: [0.46, 0.54], h: 0.7, minLevel: 1 }, // Drive 069 HD → 8000 삼각형 0.65 : 1 : 0.77
  hamlet_cat_black:           { name: '검은 이웃 고양이', foot: [0.47, 0.52], h: 0.7, minLevel: 1 }, // Drive 070 HD → 8000 삼각형 0.67 : 1 : 0.73
  hamlet_cat_kitten:          { name: '치즈 아기 고양이', foot: [0.58, 0.43], h: 0.55, minLevel: 1 }, // Drive 025 HD → 8000 삼각형 1.05 : 1 : 0.78
  // 12-15 3차: Drive 신규 84개 대조 — 새 모양 63종(경량화 8,000 삼각형 · 1024 jpeg · 무광) — 셋째 띠(x ±54 ~ 59). 같은 모델 HD 재업로드 9종은 팩 HD 원본으로,
  //   중복 3 · 재생성본으로 대체된 원본 3 · 예전 불합격판 3(위스테리아 · 'ONE PIECE' 글자 간판 · 나무 모양 꽃 산울타리 1차) · 테마 밖 사람 3 은 반입 안 함(town.json _intake3)
  hamlet_cheese_cat_arch:        { name: '치즈 고양이 아치', foot: [2.01, 0.54], h: 1.6, minLevel: 1 }, // Drive 087 HD → 8000 삼각형 1.25 : 1 : 0.34
  hamlet_curved_path:            { name: '굽은 조약돌 길', foot: [1.22, 1.7], h: 0.146, minLevel: 1 }, // Drive 089 HD → 8000 삼각형 8.39 : 1 : 11.64
  hamlet_sunflowers:             { name: '해바라기 무리', foot: [0.95, 0.9], h: 1.0, minLevel: 1 }, // Drive 091 HD → 8000 삼각형 0.95 : 1 : 0.90
  hamlet_blossom_topiary:        { name: '꽃 토피어리 나무', foot: [1.79, 1.74], h: 1.8, minLevel: 1 }, // Drive 092 HD → 8000 삼각형 1.00 : 1 : 0.97
  hamlet_sunflower_patch:        { name: '해바라기 풀밭', foot: [1.67, 1.7], h: 0.334, minLevel: 1 }, // Drive 093 HD → 8000 삼각형 5.02 : 1 : 5.10
  hamlet_round_tree:             { name: '동그란 정원수', foot: [2.02, 2.05], h: 1.9, minLevel: 1 }, // Drive 095 HD → 8000 삼각형 1.06 : 1 : 1.08
  hamlet_bread_bicycle:          { name: '빵 배달 자전거', foot: [1.23, 0.54], h: 0.9, minLevel: 1 }, // Drive 099 HD → 8000 삼각형 1.36 : 1 : 0.61
  hamlet_tulip_bed:              { name: '튤립 돌 화단', foot: [1.02, 1.04], h: 0.7, minLevel: 1 }, // Drive 100 HD → 8000 삼각형 1.46 : 1 : 1.48
  hamlet_crescent_bed:           { name: '초승달 돌 화단', foot: [1.5, 1.5], h: 0.445, minLevel: 1 }, // Drive 101 HD → 8000 삼각형 3.37 : 1 : 3.37
  hamlet_cat_roof_well:          { name: '고양이 지붕 우물', foot: [1.4, 1.39], h: 1.4, minLevel: 1 }, // Drive 102 HD → 8000 삼각형 1.00 : 1 : 0.99
  hamlet_cheese_block_bench:     { name: '치즈 덩어리 벤치', foot: [1.2, 0.64], h: 0.8, minLevel: 1 }, // Drive 103 HD → 8000 삼각형 1.50 : 1 : 0.80
  hamlet_mailbox:                { name: '나무 우체통', foot: [0.44, 0.57], h: 1.0, minLevel: 1 }, // Drive 104 HD → 8000 삼각형 0.44 : 1 : 0.57
  hamlet_pot_lamp:               { name: '화분 걸이 가로등', foot: [1.14, 0.79], h: 1.8, minLevel: 1 }, // Drive 105 HD → 8000 삼각형 0.63 : 1 : 0.44
  hamlet_ceramic_cat_basket:     { name: '도자기 바구니 고양이', foot: [0.56, 0.52], h: 0.7, minLevel: 1 }, // Drive 106 HD → 8000 삼각형 0.79 : 1 : 0.74
  hamlet_ceramic_cat_baker:      { name: '도자기 제빵사 고양이', foot: [0.59, 0.51], h: 0.7, minLevel: 1 }, // Drive 107 HD → 8000 삼각형 0.84 : 1 : 0.72
  hamlet_ceramic_cat_scarf:      { name: '도자기 스카프 고양이', foot: [0.64, 0.48], h: 0.7, minLevel: 1 }, // Drive 108 HD → 8000 삼각형 0.91 : 1 : 0.68
  hamlet_ceramic_cat_arch:       { name: '흰 고양이 돌 아치', foot: [1.79, 0.57], h: 1.6, minLevel: 1 }, // Drive 109 HD → 8000 삼각형 1.12 : 1 : 0.36
  hamlet_ceramic_cat_sit:        { name: '도자기 앉은 고양이', foot: [0.56, 0.51], h: 0.7, minLevel: 1 }, // Drive 110 HD → 8000 삼각형 0.81 : 1 : 0.73
  hamlet_ceramic_cat_bag:        { name: '도자기 가방 고양이', foot: [0.5, 0.69], h: 0.7, minLevel: 1 }, // Drive 111 HD → 8000 삼각형 0.71 : 1 : 0.98
  hamlet_cat_ginger_tabby:       { name: '치즈 줄무늬 아기 고양이', foot: [0.43, 0.57], h: 0.55, minLevel: 1 }, // Drive 112 HD → 8000 삼각형 0.78 : 1 : 1.03
  hamlet_sunflower_tuft:         { name: '해바라기 풀섶', foot: [1.5, 1.45], h: 0.598, minLevel: 1 }, // Drive 113 HD → 8000 삼각형 2.51 : 1 : 2.42
  hamlet_cat_chubby_baker:       { name: '통통 치즈 제빵사 고양이', foot: [0.5, 0.71], h: 0.75, minLevel: 1 }, // Drive 115 HD → 8000 삼각형 0.66 : 1 : 0.95
  hamlet_cheese_bread_rock:      { name: '치즈빵 바위', foot: [0.97, 0.98], h: 0.8, minLevel: 1 }, // Drive 116 HD → 8000 삼각형 1.21 : 1 : 1.22
  hamlet_cat_chibi_white:        { name: '꼬마 흰 고양이', foot: [0.65, 0.51], h: 0.65, minLevel: 1 }, // Drive 117 HD → 8000 삼각형 1.00 : 1 : 0.79
  hamlet_cat_blob_black:         { name: '동글 검은 아기 고양이', foot: [0.6, 0.56], h: 0.6, minLevel: 1 }, // Drive 118 HD → 8000 삼각형 0.99 : 1 : 0.93
  hamlet_cat_black_bow:          { name: '리본 검은 고양이', foot: [0.56, 0.45], h: 0.65, minLevel: 1 }, // Drive 119 HD → 8000 삼각형 0.86 : 1 : 0.69
  hamlet_cat_orange_baker:       { name: '꼬마 치즈 제빵사', foot: [0.51, 0.51], h: 0.7, minLevel: 1 }, // Drive 120 HD → 8000 삼각형 0.72 : 1 : 0.73
  hamlet_cat_cookie_baker:       { name: '쿠키 든 아기 제빵사', foot: [0.52, 0.55], h: 0.7, minLevel: 1 }, // Drive 121 HD → 8000 삼각형 0.75 : 1 : 0.78
  hamlet_cat_calico_glasses:     { name: '안경 삼색 고양이', foot: [0.52, 0.51], h: 0.7, minLevel: 1 }, // Drive 122 HD → 8000 삼각형 0.74 : 1 : 0.73
  hamlet_cat_white_apron:        { name: '앞치마 흰 고양이', foot: [0.54, 0.62], h: 0.7, minLevel: 1 }, // Drive 123 HD → 8000 삼각형 0.78 : 1 : 0.88
  hamlet_bakery_oven:            { name: '치즈 빵 가마', foot: [1.7, 0.98], h: 1.2, minLevel: 1 }, // Drive 124 HD → 8000 삼각형 1.42 : 1 : 0.82
  hamlet_cat_tower:              { name: '고양이 캣타워', foot: [1.3, 1.14], h: 1.6, minLevel: 1 }, // Drive 125 HD → 8000 삼각형 0.81 : 1 : 0.71
  hamlet_cat_calico_vest:        { name: '조끼 삼색 고양이', foot: [0.6, 0.53], h: 0.75, minLevel: 1 }, // Drive 126 HD → 8000 삼각형 0.80 : 1 : 0.70
  hamlet_cat_orange_scarf:       { name: '스카프 치즈 고양이', foot: [0.48, 0.46], h: 0.7, minLevel: 1 }, // Drive 127 HD → 8000 삼각형 0.68 : 1 : 0.66
  hamlet_pastry_counter:         { name: '빵 진열대', foot: [1.46, 0.51], h: 1.0, minLevel: 1 }, // Drive 128 HD → 8000 삼각형 1.46 : 1 : 0.51
  hamlet_tiny_cottage:           { name: '빨간 지붕 오두막', foot: [2.1, 2.1], h: 2.0, minLevel: 1 }, // Drive 129 HD → 8000 삼각형 1.05 : 1 : 1.05
  hamlet_bakery_corner:          { name: '빵집 모퉁이 진열', foot: [1.59, 1.81], h: 1.4, minLevel: 1 }, // Drive 130 HD → 8000 삼각형 1.14 : 1 : 1.29
  hamlet_rose_cat_arch:          { name: '꽃 고양이 아치', foot: [2.22, 1.14], h: 1.8, minLevel: 1 }, // Drive 132 HD → 8000 삼각형 1.23 : 1 : 0.63
  hamlet_milk_kiosk:             { name: '우유 가게', foot: [2.14, 2.05], h: 2.0, minLevel: 1 }, // Drive 133 HD → 8000 삼각형 1.07 : 1 : 1.03
  hamlet_croissant_lamp:         { name: '크루아상 가로등', foot: [1.25, 0.64], h: 1.8, minLevel: 1 }, // Drive 134 HD → 8000 삼각형 0.69 : 1 : 0.36
  hamlet_fruit_tree:             { name: '열매 마을 나무', foot: [2.44, 2.28], h: 2.4, minLevel: 1 }, // Drive 135 HD → 8000 삼각형 1.02 : 1 : 0.95
  hamlet_jam_stall:              { name: '잼 가게 노점', foot: [1.98, 1.05], h: 2.0, minLevel: 1 }, // Drive 138 HD → 8000 삼각형 0.99 : 1 : 0.53
  hamlet_fruit_stall:            { name: '과일 노점', foot: [1.86, 1.52], h: 1.8, minLevel: 1 }, // Drive 139 HD → 8000 삼각형 1.03 : 1 : 0.84
  hamlet_cream_windmill:         { name: '크림 풍차', foot: [2.53, 2.62], h: 2.6, minLevel: 1 }, // Drive 140 HD → 8000 삼각형 0.97 : 1 : 1.01
  hamlet_cat_white_fluffy:       { name: '복슬 흰 아기 고양이', foot: [0.53, 0.43], h: 0.7, minLevel: 1 }, // Drive 141 HD → 8000 삼각형 0.75 : 1 : 0.62
  hamlet_cat_black_ribbon:       { name: '리본 검은 아기 고양이', foot: [0.5, 0.43], h: 0.7, minLevel: 1 }, // Drive 142 HD → 8000 삼각형 0.72 : 1 : 0.61
  hamlet_cat_calico_kitten:      { name: '삼색 아기 고양이', foot: [0.46, 0.37], h: 0.7, minLevel: 1 }, // Drive 143 HD → 8000 삼각형 0.65 : 1 : 0.52
  hamlet_cat_ginger:             { name: '치즈 아기 고양이 둘째', foot: [0.48, 0.37], h: 0.7, minLevel: 1 }, // Drive 144 HD → 8000 삼각형 0.69 : 1 : 0.52
  hamlet_cat_black_round:        { name: '동글 리본 검은 고양이', foot: [0.5, 0.5], h: 0.6, minLevel: 1 }, // Drive 145 HD → 8000 삼각형 0.83 : 1 : 0.83
  hamlet_cat_brown_kitten:       { name: '갈색 아기 고양이', foot: [0.52, 0.4], h: 0.7, minLevel: 1 }, // Drive 146 HD → 8000 삼각형 0.74 : 1 : 0.57
  hamlet_cat_black_kitten:       { name: '검은 아기 고양이', foot: [0.45, 0.42], h: 0.65, minLevel: 1 }, // Drive 149 HD → 8000 삼각형 0.70 : 1 : 0.64
  hamlet_cat_white_kitten:       { name: '흰 아기 고양이', foot: [0.48, 0.38], h: 0.65, minLevel: 1 }, // Drive 151 HD → 8000 삼각형 0.74 : 1 : 0.58
  hamlet_cat_calico_round:       { name: '동글 삼색 고양이', foot: [0.51, 0.49], h: 0.7, minLevel: 1 }, // Drive 153 HD → 8000 삼각형 0.72 : 1 : 0.70
  hamlet_cat_grey_chibi:         { name: '꼬마 회색 고양이', foot: [0.5, 0.53], h: 0.65, minLevel: 1 }, // Drive 154 HD → 8000 삼각형 0.77 : 1 : 0.81
  hamlet_flower_tree:            { name: '꽃 정원수', foot: [1.65, 1.65], h: 2.2, minLevel: 1 }, // Drive 155 HD → 8000 삼각형 0.75 : 1 : 0.75
  hamlet_cat_lamp_sign:          { name: '고양이 가로등 이정표', foot: [0.77, 0.74], h: 1.8, minLevel: 1 }, // Drive 157 HD → 8000 삼각형 0.43 : 1 : 0.41
  hamlet_cat_water_bowl:         { name: '고양이 돌 물그릇', foot: [1.0, 1.0], h: 0.462, minLevel: 1 }, // Drive 158 HD → 8000 삼각형 2.16 : 1 : 2.16
  hamlet_garden_fountain:        { name: '정원 분수', foot: [1.93, 1.93], h: 1.3, minLevel: 1 }, // Drive 159 HD → 8000 삼각형 1.49 : 1 : 1.48
  hamlet_rose_gate:              { name: '장미 정원 문', foot: [1.98, 1.1], h: 1.4, minLevel: 1 }, // Drive 160 HD → 8000 삼각형 1.41 : 1 : 0.78
  hamlet_bakery_market:          { name: '빵 장터 노점', foot: [2.18, 2.18], h: 2.0, minLevel: 1 }, // Drive 161 HD → 8000 삼각형 1.09 : 1 : 1.09
  hamlet_green_roof_bakery:      { name: '초록 지붕 빵집', foot: [2.33, 2.32], h: 2.4, minLevel: 1 }, // Drive 162 HD → 8000 삼각형 0.97 : 1 : 0.97
  hamlet_cat_grey_apron:         { name: '앞치마 회색 고양이', foot: [0.5, 0.35], h: 0.7, minLevel: 1 }, // Drive 163 HD → 8000 삼각형 0.72 : 1 : 0.50
  hamlet_jam_jar_lamp:           { name: '잼병 가로등', foot: [1.45, 0.9], h: 1.7, minLevel: 1 }, // Drive 086 HD → 8000 삼각형 0.85 : 1 : 0.53
  // 넷째 띠(12-15 4차 — 사용자 "321개 전부 반영 · 중복 · 테마 불일치로 제외하지 마"): 2차 · 3차 대조 때 뺐던 26종(중복 소형본 · 무텍스처 · 사람 캐릭터 포함).
  // 같은 모양 소형본이 있던 것(061 · 057 · 058 · 060)은 HD판(002 · 003 · 004 · 005)으로. 무텍스처 4종(026 · 027 · 028 · 085)은 점토 · 돌빛 단색. 키 2.6 넘는 것은 2.6 으로. 삼각형은 5,000(화면 예산 — 21:9 가장 멀리 보기에서도 숨김 0).
  hamlet_butter_bridge:          { name: '버터 다리', foot: [1.75, 1.13], h: 1.0, minLevel: 1 }, // Drive 002 HD → 5000 삼각형 1.75 : 1 : 1.13
  hamlet_cookie_clock_tower:     { name: '쿠키 시계탑', foot: [1.13, 0.82], h: 2.6, minLevel: 1 }, // Drive 003 HD → 5000 삼각형 0.43 : 1 : 0.32
  hamlet_macaron_ferris_wheel:   { name: '마카롱 관람차', foot: [2.44, 1.16], h: 2.6, minLevel: 1 }, // Drive 004 HD → 5000 삼각형 0.94 : 1 : 0.45
  hamlet_egg_carton_greenhouse:  { name: '달걀판 온실', foot: [1.96, 1.53], h: 1.6, minLevel: 1 }, // Drive 005 HD → 5000 삼각형 1.22 : 1 : 0.96
  hamlet_caramel_pudding:        { name: '카라멜 푸딩 조형', foot: [1.57, 1.42], h: 0.6, minLevel: 1 }, // Drive 024 HD → 5000 삼각형 2.61 : 1 : 2.37
  hamlet_cat_cream_clay:         { name: '크림빛 점토 고양이', foot: [0.75, 0.81], h: 1.0, minLevel: 1 }, // Drive 026 HD → 5000 삼각형 0.75 : 1 : 0.81
  hamlet_cat_peach_clay:         { name: '복숭아빛 점토 고양이', foot: [0.69, 0.76], h: 1.0, minLevel: 1 }, // Drive 027 HD → 5000 삼각형 0.69 : 1 : 0.76
  hamlet_cat_lighthouse:         { name: '고양이 등대', foot: [1.13, 1.13], h: 2.0, minLevel: 1 }, // Drive 028 HD → 5000 삼각형 0.56 : 1 : 0.56
  hamlet_pudding_trampoline:     { name: '푸딩 트램펄린', foot: [1.19, 1.18], h: 0.8, minLevel: 1 }, // Drive 059 HD → 5000 삼각형 1.48 : 1 : 1.48
  hamlet_cheese_slide:           { name: '치즈 미끄럼틀', foot: [2.27, 1.6], h: 1.3, minLevel: 1 }, // Drive 062 HD → 5000 삼각형 1.74 : 1 : 1.23
  hamlet_pretzel_arch:           { name: '프레첼 아치', foot: [2.06, 1.29], h: 1.8, minLevel: 1 }, // Drive 063 HD → 5000 삼각형 1.14 : 1 : 0.71
  hamlet_hydrangea_blue:         { name: '파란 수국', foot: [1.18, 1.18], h: 0.6, minLevel: 1 }, // Drive 064 HD → 5000 삼각형 1.97 : 1 : 1.96
  hamlet_picnic_blanket:         { name: '체크 피크닉 담요', foot: [1.25, 1.25], h: 0.3, minLevel: 1 }, // Drive 065 HD → 5000 삼각형 4.16 : 1 : 4.18
  hamlet_hydrangea_pink:         { name: '분홍 수국', foot: [1.12, 1.12], h: 0.7, minLevel: 1 }, // Drive 066 HD → 5000 삼각형 1.60 : 1 : 1.60
  hamlet_sunflower_tall:         { name: '키 큰 해바라기', foot: [1.9, 1.83], h: 1.0, minLevel: 1 }, // Drive 067 HD → 5000 삼각형 1.90 : 1 : 1.83
  hamlet_wheat_plot:             { name: '밀밭 한 뙈기', foot: [1.37, 1.35], h: 0.5, minLevel: 1 }, // Drive 075 HD → 5000 삼각형 2.73 : 1 : 2.69
  hamlet_flower_cart:            { name: '꽃 수레', foot: [1.32, 0.98], h: 1.2, minLevel: 1 }, // Drive 077 HD → 5000 삼각형 1.10 : 1 : 0.82
  hamlet_wisteria_patch:         { name: '등나무 꽃 덩굴', foot: [2.01, 1.83], h: 1.6, minLevel: 1 }, // Drive 080 HD → 5000 삼각형 1.25 : 1 : 1.15
  hamlet_pie_sign:               { name: '파이 가게 간판', foot: [0.9, 0.31], h: 1.4, minLevel: 1 }, // Drive 085 HD → 5000 삼각형 0.64 : 1 : 0.22
  hamlet_flower_hedge:           { name: '꽃 울타리 덤불', foot: [1.51, 1.47], h: 1.1, minLevel: 1 }, // Drive 094 HD → 5000 삼각형 1.37 : 1 : 1.33
  hamlet_kitten_black:           { name: '꼬리 긴 검은 고양이', foot: [0.42, 0.39], h: 0.6, minLevel: 1 }, // Drive 147 HD → 5000 삼각형 0.70 : 1 : 0.65
  hamlet_kitten_white:           { name: '꼬리 긴 흰 고양이', foot: [0.45, 0.35], h: 0.6, minLevel: 1 }, // Drive 150 HD → 5000 삼각형 0.75 : 1 : 0.58
  hamlet_cat_calico_plump:       { name: '통통 삼색 고양이', foot: [0.59, 0.48], h: 0.9, minLevel: 1 }, // Drive 152 HD → 5000 삼각형 0.65 : 1 : 0.53
  // Hyper3D 건물(12-16 반입): 가게 해금 건물 6 · 시즌 랜드마크 · 상점 건물 — data/town_hyper3d.js
  ...HYPER3D_GLB,
};

export const zoneBase = (S, id) => Object.keys(TOWN_BASE).filter((k) => TOWN_BASE[k].zone === id && zoneStage(S, id) >= TOWN_BASE[k].stage);

/** 지금 구역 단계 (0 = 열린 직후). 잠긴 구역은 -1 */
export function zoneStage(S, id) {
  return zoneOpen(S, id) ? zoneStageIfOpen(S, id) : -1;
}
/** 그 땅을 지금 사면 바로 될 구역 단계(진행 값은 땅과 상관없이 쌓인다) — 잠긴 땅 미리보기(data/town_plots.js plotPreview)가 쓴다 */
export function zoneStageIfOpen(S, id) {
  const { metric, stages } = ZONE_STAGES[id];
  const v = ZONE_METRICS[metric].get(S);
  let st = 0;
  for (let i = 1; i < stages.length; i++) if (v >= stages[i].need) st = i;
  return st;
}

/** 지금 단계까지 놓인 소품 id (잠긴 구역은 빈 목록) */
export { PROP_SUPERSEDED_BY, shownProps } from './town_supersede.js';

export function zoneProps(S, id) {
  const st = zoneStage(S, id);
  return ZONE_STAGES[id].stages.slice(1, st + 1).flatMap((s) => s.props || []);
}

/** 구역 카드에 보일 것: 열림 · 단계 이름 · n/최대 · 다음 단계 안내와 진행(have/need) */
export function zoneInfo(S, id) {
  const def = ZONE_STAGES[id], st = zoneStage(S, id), max = def.stages.length - 1;
  const m = ZONE_METRICS[def.metric], have = m.get(S);
  const nx = st >= 0 && st < max ? def.stages[st + 1] : null;
  return {
    id, open: st >= 0, stage: Math.max(0, st), max, name: def.stages[Math.max(0, st)].name, props: zoneProps(S, id),
    next: nx && { name: nx.name, hint: nx.hint, label: m.label, have: Math.min(have, nx.need), need: nx.need },
  };
}

/** 모든 구역 단계 { id: stage } — 저장하지 않는다(진행 값에서 매번 계산). 단계가 오른 구역 찾기에 쓴다 */
export const townStages = (S) => Object.fromEntries(TOWN_ZONE_IDS.map((id) => [id, zoneStage(S, id)]));

/** 이전 townStages 와 비교해 새로 열린 구역 · 단계가 오른 구역 (마을 화면이 토스트 · 반짝임에 쓴다). grow 의 props = 새 소품, bases = 그 단계에서 바뀐 바닥 교체(예: 고양이 발바닥 분수) */
export function townChanges(prev, S) {
  const now = townStages(S), out = [];
  for (const id of TOWN_ZONE_IDS) {
    if (prev[id] === undefined || now[id] <= prev[id]) continue;
    const st = ZONE_STAGES[id].stages[now[id]];
    out.push(prev[id] < 0
      ? { id, kind: 'open', stage: now[id] }
      : { id, kind: 'grow', stage: now[id], name: st.name, props: ZONE_STAGES[id].stages.slice(prev[id] + 1, now[id] + 1).flatMap((s) => s.props || []),
          bases: Object.keys(TOWN_BASE).filter((k) => TOWN_BASE[k].zone === id && TOWN_BASE[k].stage > prev[id] && TOWN_BASE[k].stage <= now[id]) });
  }
  return out;
}

/**
 * 구역 표지(12-15 정기 체크 "구역 이름 / 상호작용 가능 여부 / 다음 행동이 한눈에"): 마을 이름표 · 구역 카드가 같은 값을 쓴다.
 *   state: 'locked'(아직 못 들어감) | 'grow'(들어갈 수 있고 더 자란다) | 'done'(다 자람)
 *   tag:   이름표 둘째 줄(짧게) · stage: "2/4단계" · next: 다음 단계로 가려면 할 일 · need: 진행 숫자 · progress: 0~1(막대)
 *   lock:  잠긴 구역이 열리는 조건(지금 할 일 몇 개 더)
 * 저장 · 서버 값이 없다(진행 값에서 매번 계산).
 */
export function zoneSign(S, id) {
  if (!zoneOpen(S, id)) {
    const L = landState(S, id), cost = L.cost.toLocaleString();
    const by = {
      level: { tag: `마을 Lv.${L.lv}`, lock: `마을 Lv.${L.lv}에 이르면 이 땅을 넓힐 수 있어요 (지금 Lv.${L.lvNow}) — 할 일을 끝내고 세트 · 구역 꾸미기를 완성하면 레벨이 올라요`, progress: 0 },
      gold: { tag: `땅 넓히기 🪙${cost}`, lock: `골드 ${cost}개로 이 땅을 넓혀요 (지금 ${(S.gold || 0).toLocaleString()})`, progress: Math.min(1, (S.gold || 0) / L.cost) },
      buy: { tag: `땅 넓히기 🪙${cost}`, lock: `코인 ${cost}개로 이 땅을 넓혀요`, progress: 1 },
    }[L.state];
    return { id, state: 'locked', land: L.state, cost: L.cost, stage: '', next: '', need: '', ...by };
  }
  const i = zoneInfo(S, id), stage = `${i.stage + 1}/${i.max + 1}단계`;
  if (!i.next) return { id, state: 'done', tag: '다 자랐어요', stage, next: '', need: '', progress: 1, lock: '' };
  return { id, state: 'grow', tag: stage, stage, next: i.next.hint, need: `${i.next.label} ${i.next.have}/${i.next.need}`, progress: i.next.have / i.next.need, lock: '' };
}
