// Tripo 이미지 합격본(파스텔 스티커 21장 → 164조각) 이 어디에 쓰이는지 한곳에 적는다. 그림 목록 = assets/img/stickers/stickers.json(tools/slice_stickers.py).
// 모든 조각이 한 자리 이상: 손님(data/customers.js sticker) · 가게 꾸미기(SHOP_STICKERS) · 계절 장식(SEASON_STICKERS) ·
// 손님이 들고 가는 곁들임(SIDE_SNACKS) · 교감 방 테마(ROOM_THEMES) · 교감 포즈 앨범(POSES) · 마을 빌보드(TOWN_BILLBOARDS).

/** 가게 꾸미기(젤리 전용 수집, 보기만 — 수익 배율 0, 3D 소품 +1% 와 달리 최대 수익 · 이상 감지 한도를 건드리지 않는다). x · y = 바닥 가운데(아랫변), h = 그릴 키(px). layer: wall(벽 · 선반 · 실내 상부) | floor(바닥, 앞뒤 정렬) | flat(바닥에 깔림) */
export const SHOP_STICKERS = [
  // 110 빵집 카페 가구
  { name: 'cat_pendant_lamp',    label: '고양이 펜던트 조명', x: 162,  y: 142, h: 50, layer: 'wall', gems: 30 },
  { name: 'oval_rug',            label: '라탄 타원 러그',     x: 1062, y: 719, h: 50, layer: 'flat', gems: 30 },
  { name: 'cafe_table_set',      label: '카페 테이블 세트',   x: 1062, y: 700, h: 70, layer: 'floor', gems: 50 },
  { name: 'cat_chair',           label: '고양이 등받이 의자', x: 1150, y: 714, h: 74, layer: 'floor', gems: 40 },
  { name: 'cat_face_pot',        label: '고양이 얼굴 화분',   x: 1246, y: 716, h: 64, layer: 'floor', gems: 30 },
  { name: 'chalk_easel',         label: '나무 입간판',        x: 968,  y: 714, h: 78, layer: 'floor', gems: 30 },
  { name: 'bread_shelf',         label: '빵 진열 선반',       x: 896,  y: 716, h: 100, layer: 'floor', gems: 60 },
  { name: 'pastry_counter',      label: '미니 쇼케이스',      x: 593,  y: 716, h: 66, layer: 'floor', gems: 50 },
  { name: 'leafy_cat_pot', label: '잎 무성한 고양이 화분', x: 34, y: 716, h: 58, layer: 'floor', gems: 30 },
  // 169 제빵 도구: 진열대 차양 위 벽 선반(하나라도 있으면 선반 판자를 그린다)
  { name: 'flour_sifter',   label: '밀가루 체',    x: 545, y: 184, h: 30, layer: 'wall', shelf: true, gems: 20 },
  { name: 'wood_ladle',     label: '나무 국자',    x: 586, y: 184, h: 44, layer: 'wall', shelf: true, gems: 20 },
  { name: 'bread_tongs',    label: '빵 집게',      x: 630, y: 184, h: 26, layer: 'wall', shelf: true, gems: 20 },
  { name: 'cutting_board',  label: '고양이 도마',  x: 678, y: 184, h: 40, layer: 'wall', shelf: true, gems: 20 },
  { name: 'plate_stack',    label: '접시 탑',      x: 724, y: 184, h: 30, layer: 'wall', shelf: true, gems: 20 },
  { name: 'cup_stack',      label: '컵 탑',        x: 766, y: 184, h: 44, layer: 'wall', shelf: true, gems: 20 },
  { name: 'wood_tray',      label: '나무 쟁반',    x: 812, y: 184, h: 20, layer: 'wall', shelf: true, gems: 20 },
  { name: 'measuring_cup',  label: '계량컵',       x: 852, y: 184, h: 34, layer: 'wall', shelf: true, gems: 20 },
];
/** 차양 위 도구 선반 판자 */
export const TOOL_SHELF = { x0: 522, x1: 874, y: 184 };

/** 계절 장식(166): 기기 날짜의 달마다 문 둘레에 하나 — 사지 않아도 보인다(장식만, 수익 없음) */
export const SEASON_STICKERS = {
  1: { name: 'rice_soup_bowl',       label: '새해 떡국',     x: 1206, y: 528, h: 46 },
  2: { name: 'knit_mittens',         label: '털장갑',        x: 1206, y: 530, h: 54 },
  3: { name: 'flower_bouquet',       label: '봄 꽃다발',     x: 1206, y: 532, h: 66 },
  4: { name: 'flower_bouquet',       label: '봄 꽃다발',     x: 1206, y: 532, h: 66 },
  5: { name: 'balloon_arch',         label: '어린이날 풍선 아치', x: 1212, y: 456, h: 150, back: true },
  6: { name: 'swim_ring',            label: '여름 튜브',     x: 1206, y: 532, h: 56 },
  7: { name: 'swim_ring',            label: '여름 튜브',     x: 1206, y: 532, h: 56 },
  8: { name: 'swim_ring_paw',        label: '발바닥 튜브',   x: 1206, y: 532, h: 56 },
  9: { name: 'flower_bouquet',       label: '추석 꽃다발',   x: 1206, y: 532, h: 66 },
  10: { name: 'pumpkin_candy_basket', label: '핼러윈 호박 바구니', x: 1206, y: 534, h: 66 },
  11: { name: 'holiday_wreath',      label: '리스',          x: 1213, y: 446, h: 58, back: true },
  12: { name: 'holiday_wreath',      label: '리스',          x: 1213, y: 446, h: 58, back: true },
};
export const seasonSticker = (date = new Date()) => SEASON_STICKERS[date.getMonth() + 1];

/** 얼굴(눈 · 입 · 볼터치)이 그려진 빵 · 디저트 조각(147 디저트 시트 · 추석 송편) — 12-16 '얼굴 있는 빵은 빼줘'로 게임 어디에도 쓰지 않는다(그림 파일은 기록으로 남김) */
export const FACE_FOODS = ['cat_pretzel', 'strawberry_cream_cake', 'mont_blanc', 'tiramisu_cup', 'fruit_parfait', 'cat_dango', 'cat_daifuku', 'cat_cookie', 'taiyaki', 'dumpling_plate'];

/** 손님이 빵과 같이 들고 가는 곁들임(147 디저트 · 176 과일 · 170 음료) — 그림만, 값은 그대로 */
export const SIDE_SNACKS = [
  'apple', 'pear', 'cherry', 'grape', 'peach', 'lemon', 'carrot', 'pumpkin',
  'milk_bottle', 'choco_milk_bottle', 'coffee_milk_bottle', 'melon_soda', 'lemon_soda', 'blue_soda', 'green_tea_soda', 'grapefruit_ade', 'strawberry_ade',
];
export const SIDE_CHANCE = 0.45;

/** 교감 방 테마(131 · 149 · 157 · 184): 호감도 단계마다 하나씩 열리고, 고른 테마의 가구가 3D 고양이 뒤 무대에 그려진다.
 *  x · y = 무대(가로 1 · 세로 1 비율 좌표)의 아랫변 가운데, h = 무대 높이 대비 키. back: 벽(뒤) · floor: 바닥 */
export const ROOM_THEMES = [
  { id: 'cozy', floor: ['low_bookcase', 'cat_armchair'], name: '포근한 고양이 방', lv: 1, items: [
    { name: 'cat_wall_shelf', x: 0.2, y: 0.24, h: 0.1 }, { name: 'clothes_rack', x: 0.84, y: 0.38, h: 0.17 },
    { name: 'low_bookcase', x: 0.13, y: 0.62, h: 0.22 }, { name: 'cat_armchair', x: 0.87, y: 0.67, h: 0.2 },
    { name: 'cat_tower', x: 0.12, y: 0.97, h: 0.33 }, { name: 'storage_boxes', x: 0.9, y: 0.92, h: 0.18 },
    { name: 'folding_table', x: 0.7, y: 0.98, h: 0.12 }, { name: 'cat_bed', x: 0.36, y: 0.99, h: 0.11 } ] },
  { id: 'lounge', floor: ['hammock_swing', 'plant_stand'], name: '해먹 거실', lv: 2, items: [
    { name: 'coat_tree', x: 0.9, y: 0.62, h: 0.34 }, { name: 'plant_stand', x: 0.1, y: 0.6, h: 0.28 },
    { name: 'cat_drawer', x: 0.74, y: 0.6, h: 0.18 }, { name: 'hammock_swing', x: 0.2, y: 0.9, h: 0.3 },
    { name: 'knit_armchair', x: 0.85, y: 0.88, h: 0.22 }, { name: 'shoe_bench', x: 0.4, y: 0.99, h: 0.09 },
    { name: 'cat_stool', x: 0.66, y: 0.62, h: 0.12 }, { name: 'folded_blankets', x: 0.62, y: 0.99, h: 0.1 } ] },
  { id: 'fireside', floor: ['brick_fireplace_tall', 'cat_bookshelf'], name: '벽난로 서재', lv: 3, items: [
    { name: 'cat_curtain_window', x: 0.5, y: 0.42, h: 0.28 }, { name: 'cat_wall_clock', x: 0.22, y: 0.3, h: 0.14 },
    { name: 'cat_bookshelf', x: 0.88, y: 0.66, h: 0.34 }, { name: 'brick_fireplace_tall', x: 0.12, y: 0.66, h: 0.32 },
    { name: 'wood_stairs', x: 0.66, y: 0.99, h: 0.12 }, { name: 'brick_fireplace', x: 0.3, y: 0.7, h: 0.2 },
    { name: 'cream_sofa', x: 0.82, y: 0.92, h: 0.2 }, { name: 'rocking_chair', x: 0.16, y: 0.94, h: 0.24 },
    { name: 'paw_runner_rug', x: 0.5, y: 0.99, h: 0.12 } ] },
  { id: 'study', floor: ['cat_piano', 'floor_lamp'], name: '피아노 공부방', lv: 4, items: [
    { name: 'floor_lamp', x: 0.9, y: 0.62, h: 0.32 }, { name: 'cat_piano', x: 0.16, y: 0.66, h: 0.28 },
    { name: 'display_ladder', x: 0.72, y: 0.64, h: 0.3 }, { name: 'retro_tv', x: 0.45, y: 0.99, h: 0.12 },
    { name: 'cat_study_desk', x: 0.84, y: 0.93, h: 0.22 }, { name: 'cushion_stack', x: 0.18, y: 0.95, h: 0.18 },
    { name: 'bread_basket', x: 0.6, y: 0.99, h: 0.1 } ] },
  // 12-16 GPT 가구 소품 시트(파스텔 크레용 손그림) 8종: 그림은 assets/img/furniture/(dir) — 파스텔 스티커 목록(stickers.json) 밖
  { id: 'cafe', floor: ['pastry_case', 'brick_oven'], name: '빵집 카페', lv: 5, dir: 'furniture', items: [
    { name: 'pendant_lamp', x: 0.5, y: 0.2, h: 0.17 }, { name: 'jam_shelf', x: 0.22, y: 0.36, h: 0.14 },
    { name: 'brick_oven', x: 0.22, y: 0.7, h: 0.32 }, { name: 'pastry_case', x: 0.82, y: 0.66, h: 0.26 },
    { name: 'dessert_counter', x: 0.66, y: 0.64, h: 0.18 }, { name: 'round_table', x: 0.84, y: 0.98, h: 0.24 },
    { name: 'gingham_chair', x: 0.66, y: 0.99, h: 0.21 }, { name: 'flower_pot', x: 0.17, y: 0.99, h: 0.17 } ] },
];

/** 교감 포즈 앨범(189 · 151): 쓰다듬은 횟수(S.stats.pets)로 하나씩 열린다 */
export const POSES = [
  { name: 'pose_yawn', label: '하품', pets: 0 }, { name: 'pose_napping', label: '낮잠', pets: 5 },
  { name: 'pose_stretch', label: '기지개', pets: 12 }, { name: 'pose_lick_paw', label: '발 핥기', pets: 20 },
  { name: 'pose_box_peek', label: '상자 속', pets: 30 }, { name: 'pose_milk_bowl', label: '우유 할짝', pets: 45 },
  { name: 'pose_yarn_play', label: '털실 놀이', pets: 60 }, { name: 'pose_window_watch', label: '창밖 구경', pets: 80 },
  { name: 'pose_pounce', label: '사냥 놀이', pets: 100 }, { name: 'pose_kneading', label: '반죽 꾹꾹', pets: 130 },
  { name: 'pose_sweeping', label: '가게 청소', pets: 160 }, { name: 'pose_backpack', label: '마을 나들이', pets: 200 },
];

/** 마을 빌보드(134 · 155 · 165 · 192): 이웃 동네 띠 남쪽 끝(z 17.6 뒷줄 · 20.6 앞줄, x ±38.6 ~ 66) — 건물 · 큰 구조물은 3D 그대로, 나무 · 꽃 · 놀이기구 ·
 *  골목 가게 · 표지판은 2D 스프라이트(카메라를 보는 판). [이름, x, z, 키(m), 띄움(m, 하늘 장식 — 달 · 별)] — 동쪽 놀이터 · 상점가, 서쪽 정원 · 집 · 별빛 하늘 */
export const TOWN_BILLBOARDS = [
  ['park_gate', 39.92, 17.6, 2.0],
  ['blue_roof_house', 43.48, 17.6, 2.4],
  ['gazebo', 46.68, 17.6, 2.2],
  ['cat_clinic', 49.76, 17.6, 2.3],
  ['barber_shop', 53.04, 17.6, 2.3],
  ['carousel', 55.97, 17.6, 2.2],
  ['camera_shop', 58.91, 17.6, 2.3],
  ['stationery_shop', 61.96, 17.6, 2.2],
  ['ice_cream_shop', 64.91, 17.6, 2.2],
  ['signpost', 38.95, 20.6, 1.4],
  ['playground_slide', 42.49, 20.6, 1.4],
  ['tiny_street_row', 47.66, 20.6, 1.5],
  ['seesaw', 52.56, 20.6, 0.8],
  ['sandbox', 56.19, 20.6, 0.7],
  ['wood_sign', 59.52, 20.6, 1.0],
  ['red_mailbox', 62.51, 20.6, 1.0],
  ['red_mailbox_flag', 65.53, 20.6, 1.0],
  ['cherry_blossom_tree', -39.67, 17.6, 2.5],
  ['red_roof_cottage', -43.19, 17.6, 2.4],
  ['twin_trees', -46.68, 17.6, 2.4],
  ['snowy_pine', -49.82, 17.6, 2.4],
  ['cat_bakery_house', -53.3, 17.6, 2.4],
  ['water_wheel', -56.86, 17.6, 1.8],
  ['apple_tree', -60.14, 17.6, 2.4],
  ['bamboo', -63.03, 17.6, 2.2],
  ['cat_street_lamp', -65.42, 17.6, 1.9],
  ['waterfall_rock', -39.5, 20.6, 1.6],
  ['sunflower_bed', -44.82, 20.6, 1.0],
  ['stone_bridge', -49.91, 20.6, 0.9],
  ['park_bench', -55.0, 20.6, 0.8],
  ['cat_fountain', -60.06, 20.6, 1.2],
  ['picket_fence', -65.25, 20.6, 0.8],
  ['cat_moon', -41.5, 19.1, 0.9, 2.9],
  ['twin_stars', -45.9, 19.1, 0.5, 3.3],
  ['star_plain', -50.3, 19.1, 0.5, 2.9],
  ['star_smile', -54.7, 19.1, 0.55, 3.3],
  ['star_smile_glow', -59.1, 19.1, 0.55, 2.9],
  ['star_cluster', -63.5, 19.1, 0.6, 3.3],
];
