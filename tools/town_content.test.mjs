// 마을 구역 콘텐츠(www/js/data/town_content.js) 단위 테스트: 구역 열림 · 단계 · 소품 자리 · 슬롯 · 문서.
//   node --test tools/town_content.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  TOWN_ZONE_IDS, ZONE_RECT, ZONE_UNLOCK, ZONE_METRICS, ZONE_STAGES, TOWN_PROPS, townPropSlot, townPropFile,
  zoneOpen, zoneStage, zoneProps, shownProps, zoneInfo, townStages, townChanges, TOWN_BASE, zoneBase, TOWN_SHAPES, TOWN_PROP_RESERVED, TOWN_GROUND_GLB, TOWN_HAMLET_GLB,
} from '../www/js/data/town_content.js';
import { TOWN_RECIPES, townGradeCheck, townGradePixels } from '../www/js/game/town_props.js';
import { UNLOCK_AT } from '../www/js/data/goals.js';
import { LAND_START, LAND } from '../www/js/data/town_land.js';
import { SLOT_FILES, TOWN_VISUAL_CHECKS, townTris, TOWN_TRIS, inspectGLB } from './check_glb.mjs';
import { NODES, ROADS, LANE_MAX, REST, BODY_R, CART, CAT, HELPER, route, makeWalkers, stepWalkers, seeded, bodyHits, ZONE_TAGS, project, LABEL_Y, CAT_LABEL_Y } from './fixtures/town_walk.mjs';
import { placeBubbles, rectsHit } from '../www/js/game/bubbles.js';
import { planTownLOD, townView, townBoxVisible, TOWN_LAYER_BUDGET, TOWN_CODE_RESERVE, TOWN_SCREEN_BUDGET, TOWN_LOD_LEVELS, TOWN_PITCH, TOWN_VIEW_UNITS } from '../www/js/game/town_lod.js';
import { ZOOM_MIN, PITCH, YAW, PAN_MARGIN, PITCH as ISO_PITCH, project as isoProject, project as townProject } from '../www/js/data/town.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
/** 마을 실물 상자 (e8c4f24 + merge-checklist 6.4, tools/fixtures/town_village.json) */
const VILLAGE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/fixtures/town_village.json'), 'utf8'));
const villageSolids = (lv) => [...VILLAGE.all, ...VILLAGE.shopLv[lv]];
const ROAD_Z = 3, ROAD_X = 3, ROAD_HALF = 2; // data/town.js: 큰길(동서) z = 3 · 남쪽 길 x = 3 · 폭 4

/** 새 게임 세이브에서 단계 계산에 쓰는 값만 */
/** 단계 검사는 땅을 다 넓힌 셈 치고 본다(12-15 땅 넓히기: 구역 열림 = 내 땅, data/town_land.js). 새 게임 땅은 newGame() */
const ALL_LAND = ['bakery', 'front', 'farm', 'shops', 'plaza', 'lot', 'park', 'station', 'homes'];
const fresh = () => ({
  land: { owned: [...ALL_LAND] }, goal: { i: 0 }, shopLv: 1, decor: {}, cards: {}, stats: { visits: 0, pets: 0 }, stations: { pantry: 1 }, helpers: {}, mini: { plays: 0 },
});
const newGame = () => ({ ...fresh(), land: { owned: ['bakery', 'front'] } });
const late = () => ({
  land: { owned: [...ALL_LAND] }, goal: { i: 99 }, shopLv: 5, decor: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`d${i}`, true])),
  cards: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`c${i}`, 1])), stats: { visits: 5000, pets: 999 },
  stations: { pantry: 15 }, helpers: { a: true, b: true, c: true, d: true, e: true }, mini: { plays: 99 },
});
const deepFreeze = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v)); return Object.freeze(o); };

/** 돌린 직사각형 바닥 → 마을 좌표 AABB */
function footBox(p, pad = 0) {
  const [w, d] = p.foot, c = Math.abs(Math.cos(p.rot || 0)), s = Math.abs(Math.sin(p.rot || 0));
  const hw = (w * c + d * s) / 2 + pad, hd = (w * s + d * c) / 2 + pad;
  return [p.at[0] - hw, p.at[1] - hd, p.at[0] + hw, p.at[1] + hd];
}
const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

const zonePropsAll = () => Object.values(ZONE_STAGES).flatMap((z) => z.stages.flatMap((st) => st.props || []));
/** 예약 슬롯 중 자리 · 단계를 미리 고른 것(TOWN_PROP_RESERVED.at): 반입 전이라 그리지 않지만 겹침 검사에는 그 단계부터 넣어 자리를 지켜 둔다 */
/** 12-14 07:27 대기열 6종 · 2차 대기열 6종(Drive 22:36 · 22:58 UTC 반입) */
const NEW12 = ['homes_butter_gazebo', 'farm_honey_beehive', 'homes_cupcake_topiary', 'park_roll_cake_swing', 'farm_cheese_windmill', 'plaza_pancake_stage',
  'park_strawberry_fountain', 'shops_pretzel_gate', 'homes_muffin_mailbox', 'homes_teapot_gazebo', 'plaza_waffle_bench', 'park_cinnamon_lookout'];
/** 12-14 08:16 대기열 4종(Drive 23:16 UTC 반입) */
const NEW4A = ['plaza_macaron_lamp', 'homes_croissant_stop', 'shops_baguette_sign', 'park_roll_tunnel'];
/** 12-14 08:29 대기열 4종(Drive 23:29 UTC 반입) */
const NEW4B = ['homes_cookie_clock', 'homes_milk_tower', 'park_cheese_slide', 'park_jam_greenhouse'];
/** 12-14 08:43 대기열 3종(Drive 23:43 UTC 반입 · 푸딩 연못 스푼다리는 얼굴이 생겨 불합격 · 재생성 중이라 빠짐) */
const NEW3C = ['park_waffle_wheel', 'park_acorn_library', 'plaza_meringue_lookout'];
/** 12-14 09:00 확정 4종(Drive 00:00 UTC 반입 · 푸딩 연못 스푼 다리는 얼굴 없는 재생성본) */
const NEW4D = ['plaza_popcorn_cart', 'plaza_donut_carousel', 'park_pudding_pond', 'homes_honey_house'];
/** 12-14 08:56 배치 2종(Drive 00:18 UTC 반입 · 프레첼 아치 문은 기존 상점가 프레첼 아치 문과 중복 · 보류) */
const NEW2E = ['homes_gingerbread_windmill', 'homes_cupcake_balloon'];
/** 12-14 정기 체크 소품 2종(Drive 00:44 UTC 반입 — 같은 때 받은 자갈 돌길 조각 · 들풀 꽃 패치 · 둥근 꽃밭은 소품이 아니라 지면 장식 GLB) */
const NEW2F = ['homes_shortcake_cottage', 'park_lemon_boat'];
/** 12-14 정기 체크 지면 2차 소품 4종(Drive 01:39 UTC 반입 — 같은 체크의 징검돌 판 · 흙길 조각 · 클로버 풀밭 · 풀 덤불 풀밭(01:24 UTC)은 지면 장식 GLB) */
const NEW4G = ['park_stone_well', 'homes_picket_fence', 'park_picnic_set', 'park_mushroom_stools'];
/** 12-14 정기 체크 정원 풍경 3차 소품 2종(Drive 02:02 · 02:36 UTC 반입 — 같은 체크의 나무 울타리 · 연잎 연못 · 풀 언덕 · 나무다리 · 라벤더 · 새 물그릇 · 석등은 지면 장식 GLB) */
const NEW2H = ['homes_rose_arch', 'farm_flower_barrow'];
/** 마을 브랜치 연못 연잎 2장(ui/town.js — 중심 · 반지름 0.45, 물 위에 깔린 납작한 원판) */
const LILY_PADS = [[-14.8, 14.8], [-12.4, 16.4]], LILY_R = 0.45;
const RESERVED_AT = Object.fromEntries(Object.entries(TOWN_PROP_RESERVED).filter(([, r]) => r.at));
const PROP = (id) => TOWN_PROPS[id] || RESERVED_AT[id];
const PLACED = { ...TOWN_PROPS, ...RESERVED_AT };
/** 그 세이브에서 구역 z 에 놓이는 소품 + 그 단계에 예약한 자리 */
const placedProps = (S, z) => [...zoneProps(S, z), ...Object.keys(RESERVED_AT).filter((id) => RESERVED_AT[id].zone === z && zoneStage(S, z) >= RESERVED_AT[id].stage)];

test('구역 9곳 · 단계 표 · 소품 표가 서로 맞다', () => {
  assert.deepEqual(TOWN_ZONE_IDS, ['bakery', 'front', 'lot', 'plaza', 'shops', 'farm', 'station', 'park', 'homes']);
  assert.deepEqual(Object.keys(ZONE_RECT), TOWN_ZONE_IDS);
  assert.deepEqual(Object.keys(ZONE_STAGES), TOWN_ZONE_IDS);
  const used = [];
  for (const id of TOWN_ZONE_IDS) {
    const { metric, stages } = ZONE_STAGES[id];
    assert.ok(ZONE_METRICS[metric], `${id}: 진행 값 ${metric}`);
    assert.ok(stages.length >= 2 && !stages[0].props, `${id}: 0 단계는 기본 모습(소품 없음)`);
    for (let i = 1; i < stages.length; i++) {
      assert.ok(stages[i].need > stages[i - 1].need, `${id}: 단계 조건이 커진다`);
      assert.ok(stages[i].hint && stages[i].props?.length, `${id} ${i}단계: 안내 문구 · 소품`);
      for (const p of stages[i].props) { assert.equal(TOWN_PROPS[p]?.zone, id, `${p} 는 ${id} 소품`); used.push(p); }
    }
  }
  assert.deepEqual([...used].sort(), Object.keys(TOWN_PROPS).sort(), '모든 소품이 어느 한 단계에 딱 한 번');
  assert.deepEqual([...TOWN_RECIPES].sort(), Object.keys(TOWN_PROPS).sort(), '모든 소품에 코드 도형(GLB 폴백)이 있다');
  for (const k of Object.values(ZONE_UNLOCK)) assert.ok(k in UNLOCK_AT, `열림 조건 ${k} 는 data/goals.js UNLOCK_AT 키`);
});

test('소품 자리: 자기 구역 안 · 큰길/남쪽 길 밖 · 같은 구역 소품끼리 안 겹침 (예약 자리 포함)', () => {
  const ground = Object.entries(PLACED).filter(([, p]) => p.mount === 'ground' || p.mount === 'water');
  for (const [id, p] of Object.entries(PLACED)) {
    const [x0, z0, x1, z1] = ZONE_RECT[p.spot || p.zone]; // spot: 단계 구역과 놓이는 땅이 다른 소품(가게 단계로 생기는 문 밖 테라스 치즈 벤치)
    assert.ok(p.at[0] >= x0 && p.at[0] <= x1 && p.at[1] >= z0 && p.at[1] <= z1, `${id} 자리가 ${p.spot || p.zone} 안`);
    assert.ok(!p.spot || (ZONE_RECT[p.spot] && p.spot !== p.zone && p.mount === 'ground'), `${id}: spot 은 다른 구역 땅`);
    assert.ok(p.h > 0 && p.h <= 3.2, `${id} 높이`);
    assert.ok(['ground', 'wall', 'air', 'water'].includes(p.mount), `${id} mount`);
  }
  for (const [id, p] of ground) {
    assert.ok(p.foot?.length === 2, `${id}: 바닥 차지`);
    const b = footBox(p), [x0, z0, x1, z1] = ZONE_RECT[p.spot || p.zone];
    assert.ok(b[0] >= x0 - 1e-9 && b[2] <= x1 + 1e-9 && b[1] >= z0 - 1e-9 && b[3] <= z1 + 1e-9, `${id} 바닥이 구역 밖으로 안 나감 ${b.map((v) => v.toFixed(2))}`);
    const road = [-99, ROAD_Z - ROAD_HALF, 99, ROAD_Z + ROAD_HALF], south = [ROAD_X - ROAD_HALF, ROAD_Z, ROAD_X + ROAD_HALF, 99];
    assert.ok(!overlap(b, road) && !overlap(b, south), `${id} 가 길 위에 있지 않다`);
  }
  for (let i = 0; i < ground.length; i++) for (let j = i + 1; j < ground.length; j++) {
    const [a, pa] = ground[i], [b, pb] = ground[j];
    if ((pa.spot || pa.zone) === (pb.spot || pb.zone)) assert.ok(!overlap(footBox(pa, 0.15), footBox(pb, 0.15)), `${a} · ${b} 가 겹친다`);
  }
});

test('새 게임: 베이커리 · 문 앞 마당만 내 땅(0단계), 나머지는 마을 레벨 + 골드로 넓힌다', () => {
  const S = newGame();
  assert.deepEqual(townStages(S), { bakery: 0, front: 0, lot: -1, plaza: -1, shops: -1, farm: -1, station: -1, park: -1, homes: -1 });
  for (const id of TOWN_ZONE_IDS) assert.deepEqual(zoneProps(S, id), [], `${id}: 소품 없음`);
  // 땅을 사면(land.owned) 그 구역이 열린다 — 진행 값(goal)은 열림과 상관없다
  for (const zone of TOWN_ZONE_IDS.filter((z) => !['bakery', 'front'].includes(z))) {
    assert.equal(zoneOpen({ ...S, goal: { i: 99 } }, zone), false, `${zone} 잠김(목표만으로는 안 열림)`);
    assert.equal(zoneOpen({ ...S, land: { owned: ['bakery', 'front', zone] } }, zone), true, `${zone} 열림`);
  }
  const info = zoneInfo(S, 'front');
  assert.deepEqual(info.next, { name: '꽃이 핀 마당', hint: '가구를 3개 꾸미면 마당에 고양이 발바닥 화단이 생겨요', label: '꾸민 가구', have: 0, need: 3 });
  assert.equal(zoneInfo(S, 'plaza').open, false);
});

test('후반: 모든 구역이 최대 단계, 소품 35개 전부', () => {
  const S = late();
  for (const id of TOWN_ZONE_IDS) {
    const info = zoneInfo(S, id);
    assert.equal(info.stage, info.max, `${id} 최대 단계`); assert.equal(info.next, null);
  }
  assert.equal(TOWN_ZONE_IDS.flatMap((id) => zoneProps(S, id)).length, Object.keys(TOWN_PROPS).length);
});

test('단계는 진행 값이 커질수록 줄지 않고, 정확히 문턱에서 오른다', () => {
  for (const id of TOWN_ZONE_IDS) {
    const { metric, stages } = ZONE_STAGES[id];
    const max = stages.at(-1).need + 5;
    let prev = -1;
    for (let v = 0; v <= max; v += Math.max(1, Math.round(max / 200))) {
      const S = late();
      if (metric === 'shopLv') S.shopLv = Math.max(1, Math.min(5, v));
      else if (metric === 'decor') S.decor = Object.fromEntries(Array.from({ length: v }, (_, i) => [`d${i}`, true]));
      else if (metric === 'cards') S.cards = Object.fromEntries(Array.from({ length: v }, (_, i) => [`c${i}`, 1]));
      else if (metric === 'visits') S.stats.visits = v;
      else if (metric === 'pets') S.stats.pets = v;
      else if (metric === 'pantry') S.stations.pantry = Math.max(1, v);
      else if (metric === 'helpers') S.helpers = Object.fromEntries(Array.from({ length: v }, (_, i) => [`h${i}`, true]));
      else if (metric === 'plays') S.mini.plays = v;
      const st = zoneStage(S, id);
      assert.ok(st >= prev, `${id}: ${metric}=${v} 에서 단계가 줄었다`);
      prev = st;
    }
    for (let i = 1; i < stages.length; i++) {
      const S = late(), set = (v) => {
        if (metric === 'shopLv') S.shopLv = v; else if (metric === 'visits') S.stats.visits = v; else if (metric === 'pets') S.stats.pets = v;
        else if (metric === 'pantry') S.stations.pantry = v; else if (metric === 'plays') S.mini.plays = v;
        else S[metric] = Object.fromEntries(Array.from({ length: v }, (_, k) => [`k${k}`, true]));
      };
      set(stages[i].need - 1); assert.equal(zoneStage(S, id), i - 1, `${id} ${i}단계 문턱 바로 아래`);
      set(stages[i].need); assert.equal(zoneStage(S, id), i, `${id} ${i}단계 문턱`);
    }
  }
});

test('townChanges: 새로 열린 구역 · 단계가 오른 구역과 새 소품을 알려 준다', () => {
  const S = newGame(), before = townStages(S);
  const S2 = { ...newGame(), land: { owned: ['bakery', 'front', 'plaza', 'shops'] }, goal: { i: UNLOCK_AT.events }, decor: { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 }, shopLv: 2 };
  const ch = townChanges(before, S2);
  assert.deepEqual(ch, [
    { id: 'bakery', kind: 'grow', stage: 1, name: '골목 맛집', props: ['bakery_lamps'], bases: [] },
    { id: 'front', kind: 'grow', stage: 2, name: '쉬어 가는 마당', props: ['front_flowerbed', 'front_bench', 'front_streetlamp'], bases: [] },
    { id: 'plaza', kind: 'open', stage: 0 },
    { id: 'shops', kind: 'open', stage: 0 },
  ]);
  assert.deepEqual(townChanges(townStages(S2), S2), [], '그대로면 아무것도 없음');
  // 바닥 교체가 단계와 같이 바뀌면 bases 로 알린다(반짝임 · 토스트): 광장 1단계 = 고양이 발바닥 분수, 상점가 1단계 = 우유 가게 + 우유병 가로등
  const S3 = { ...S2, goal: { i: Math.max(UNLOCK_AT.events, UNLOCK_AT.shop) }, cards: { a: 1, b: 1 }, stats: { visits: 150, pets: 0 } };
  const ch3 = townChanges(townStages({ ...S2, goal: S3.goal }), S3);
  assert.deepEqual(ch3.find((c) => c.id === 'plaza'), { id: 'plaza', kind: 'grow', stage: 1, name: '꽃길 광장', props: ['plaza_flowerbeds', 'plaza_waffle_bench', 'plaza_macaron_lamp', 'plaza_popcorn_cart'], bases: ['plaza_fountain'] });
  assert.deepEqual(ch3.find((c) => c.id === 'shops'), { id: 'shops', kind: 'grow', stage: 1, name: '노점이 선 거리', props: ['shops_fruit_stall', 'shops_bread_stand', 'shops_milk_lamp', 'shops_milk_mailbox', 'shops_milk_planter'], bases: ['shops_milk_shop'] });
});

test('읽기 전용: 세이브를 바꾸지 않는다 (새 세이브 필드 · 서버 데이터 없음)', () => {
  const S = deepFreeze(late());
  for (const id of TOWN_ZONE_IDS) { zoneInfo(S, id); zoneProps(S, id); }
  townChanges(townStages(fresh()), S);
  // 구역 단계는 세이브 필드를 새로 만들지 않는다(마을 세이브 필드는 땅 land · 꾸미기 deco 둘뿐 — data/town_land.js · town_deco.js)
  const state = fs.readFileSync(path.join(ROOT, 'www/js/core/state.js'), 'utf8');
  assert.ok(!/zoneStage|townStages|zones:\s*\{[^}]*stage/i.test(state), 'core/state.js 에 구역 단계 필드가 없다');
});

test('3D 슬롯 · 문서: town_<id>.glb 슬롯이 check_glb 에 있고 문서 표와 같다', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'docs/3D_PROPS.md'), 'utf8');
  const design = fs.readFileSync(path.join(ROOT, 'docs/DESIGN.md'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  assert.deepEqual(manifest.ready, ['bakery_building', 'park_paw_stones', 'bakery_cheese_bench', 'park_cat_ear_arch', 'station_clock', 'plaza_fountain', 'shops_milk_lamp', 'homes_cat_gate', 'homes_flower_arch', 'park_lighthouse', 'shops_jam_lamp', 'station_bus_stop', 'park_croissant_swing', 'shops_milk_mailbox',
    'front_bread_bench', 'park_milk_fountain', 'shops_jam_planter', 'homes_post_sign', 'plaza_notice_board',
    'lot_cafe_sign', 'homes_cat_well', 'homes_cheese_lamp', 'shops_milk_planter', 'farm_flour_sacks', 'farm_egg_cart', 'farm_croissant_arch', 'farm_cheese_bed', 'farm_pretzel_fence',
    'station_bakery_kiosk', 'plaza_donut_parasol', 'park_paw_bridge',
    'homes_butter_gazebo', 'farm_honey_beehive', 'homes_cupcake_topiary', 'park_roll_cake_swing', 'farm_cheese_windmill', 'plaza_pancake_stage',
    'park_strawberry_fountain', 'shops_pretzel_gate', 'homes_muffin_mailbox', 'homes_teapot_gazebo', 'plaza_waffle_bench', 'park_cinnamon_lookout',
    'plaza_macaron_lamp', 'homes_croissant_stop', 'shops_baguette_sign', 'park_roll_tunnel',
    'homes_cookie_clock', 'homes_milk_tower', 'park_cheese_slide', 'park_jam_greenhouse',
    'park_waffle_wheel', 'park_acorn_library', 'plaza_meringue_lookout',
    'plaza_popcorn_cart', 'plaza_donut_carousel', 'park_pudding_pond', 'homes_honey_house',
    'homes_gingerbread_windmill', 'homes_cupcake_balloon',
    'homes_shortcake_cottage', 'park_lemon_boat', 'ground_cobblestone', 'ground_meadow', 'ground_flower_bed',
    'ground_clover', 'ground_grass_tuft', 'ground_stepping_stone', 'ground_dirt_path', 'park_stone_well', 'homes_picket_fence', 'park_picnic_set', 'park_mushroom_stools',
    'homes_rose_arch', 'farm_flower_barrow', 'ground_wooden_fence', 'ground_lily_pond', 'ground_hill_mound', 'ground_wooden_bridge', 'ground_lavender', 'ground_bird_bath', 'ground_stone_lantern',
    'front_bench', 'front_flowerbed', 'lot_planters', 'ground_cobble_square', 'ground_mossy_path', 'ground_clover_round', 'ground_tulip', 'ground_flower_lane', 'ground_reed_pond', 'ground_lavender_round', 'ground_sunflower', 'ground_rose_bush', 'ground_shrub_cluster', 'ground_flower_hedge', 'ground_cherry_tree', 'ground_maple_tree', 'ground_shade_tree',
    'ground_daisy_meadow', 'ground_cosmos_meadow', 'ground_mushroom_grove', 'ground_pine_trees', 'ground_willow_pond', 'ground_bamboo_grove', 'ground_stone_well',
    'ground_flat_stones', 'ground_stone_pond', 'ground_vegetable_garden', 'ground_garden_lantern', 'ground_strawberry', 'ground_arch_bridge', 'ground_log_bench', 'ground_poppy_meadow',
    'ground_garden_fence', 'ground_moss_rock', 'ground_rose_shrub', 'ground_beehive', 'ground_tulip_meadow', 'ground_pumpkin', 'ground_ivy_wall',
    'ground_birdhouse', 'ground_wheelbarrow', 'ground_signpost', 'ground_market_stall', 'ground_lavender_stalks', 'ground_daffodil', 'ground_fern_grove', 'ground_apple_tree', 'ground_flower_wagon',
    'ground_windmill', 'ground_mushroom_ring', 'ground_cat_statue', 'ground_garden_fountain', 'ground_gazebo', 'ground_mailbox', 'ground_herb_garden', 'ground_clothesline',
    'ground_blossom_tree', 'ground_lantern_rocks', 'ground_clay_oven', 'ground_wooden_swing', 'ground_milk_crate',
    'hamlet_jam_cottage', 'hamlet_waffle_bookshop', 'hamlet_muffin_station', 'hamlet_strawberry_windmill', 'hamlet_cupcake_lighthouse', 'hamlet_pancake_terrace', 'hamlet_cinnamon_carousel', 'hamlet_gingerbread_stop', 'hamlet_honey_well', 'hamlet_donut_fountain', 'hamlet_croissant_bench', 'hamlet_teacup_planter', 'hamlet_baguette_lamp', 'hamlet_clover_plant',
    'hamlet_honeypot_stand', 'hamlet_flower_arbor', 'hamlet_honeycomb_cottage', 'hamlet_topiary_pots', 'hamlet_wood_signpost', 'hamlet_white_fence', 'hamlet_garden_gazebo', 'hamlet_water_pump', 'hamlet_birdhouse', 'hamlet_street_lamp', 'hamlet_picnic_umbrella', 'hamlet_veg_garden', 'hamlet_beehive', 'hamlet_pretzel_stand', 'hamlet_chicken_coop', 'hamlet_flower_wheelbarrow', 'hamlet_hay_bale', 'hamlet_stone_oven', 'hamlet_cat_statue', 'hamlet_cat_signpost', 'hamlet_plaza_fountain', 'hamlet_bread_stall', 'hamlet_bakery_sign', 'hamlet_cat_white', 'hamlet_cat_calico', 'hamlet_cat_black', 'hamlet_cat_kitten',
    'hamlet_cheese_cat_arch', 'hamlet_curved_path', 'hamlet_sunflowers', 'hamlet_blossom_topiary', 'hamlet_sunflower_patch', 'hamlet_round_tree', 'hamlet_bread_bicycle', 'hamlet_tulip_bed', 'hamlet_crescent_bed', 'hamlet_cat_roof_well', 'hamlet_cheese_block_bench', 'hamlet_mailbox', 'hamlet_pot_lamp', 'hamlet_ceramic_cat_basket', 'hamlet_ceramic_cat_baker', 'hamlet_ceramic_cat_scarf', 'hamlet_ceramic_cat_arch', 'hamlet_ceramic_cat_sit', 'hamlet_ceramic_cat_bag', 'hamlet_cat_ginger_tabby', 'hamlet_sunflower_tuft', 'hamlet_cat_chubby_baker', 'hamlet_cheese_bread_rock', 'hamlet_cat_chibi_white', 'hamlet_cat_blob_black', 'hamlet_cat_black_bow', 'hamlet_cat_orange_baker', 'hamlet_cat_cookie_baker', 'hamlet_cat_calico_glasses', 'hamlet_cat_white_apron', 'hamlet_bakery_oven', 'hamlet_cat_tower', 'hamlet_cat_calico_vest', 'hamlet_cat_orange_scarf', 'hamlet_pastry_counter', 'hamlet_tiny_cottage', 'hamlet_bakery_corner', 'hamlet_rose_cat_arch', 'hamlet_milk_kiosk', 'hamlet_croissant_lamp', 'hamlet_fruit_tree', 'hamlet_jam_stall', 'hamlet_fruit_stall', 'hamlet_cream_windmill', 'hamlet_cat_white_fluffy', 'hamlet_cat_black_ribbon', 'hamlet_cat_calico_kitten', 'hamlet_cat_ginger', 'hamlet_cat_black_round', 'hamlet_cat_brown_kitten', 'hamlet_cat_black_kitten', 'hamlet_cat_white_kitten', 'hamlet_cat_calico_round', 'hamlet_cat_grey_chibi', 'hamlet_flower_tree', 'hamlet_cat_lamp_sign', 'hamlet_cat_water_bowl', 'hamlet_garden_fountain', 'hamlet_rose_gate', 'hamlet_bakery_market', 'hamlet_green_roof_bakery', 'hamlet_cat_grey_apron', 'hamlet_jam_jar_lamp', 'hamlet_butter_bridge', 'hamlet_cookie_clock_tower', 'hamlet_macaron_ferris_wheel', 'hamlet_egg_carton_greenhouse', 'hamlet_caramel_pudding', 'hamlet_cat_cream_clay', 'hamlet_cat_peach_clay', 'hamlet_cat_lighthouse', 'hamlet_pudding_trampoline', 'hamlet_cheese_slide', 'hamlet_pretzel_arch', 'hamlet_hydrangea_blue', 'hamlet_picnic_blanket', 'hamlet_hydrangea_pink', 'hamlet_sunflower_tall', 'hamlet_wheat_plot', 'hamlet_flower_cart', 'hamlet_wisteria_patch', 'hamlet_pie_sign', 'hamlet_flower_hedge', 'hamlet_kitten_black', 'hamlet_kitten_white', 'hamlet_cat_calico_plump',
    // 12-16 Hyper3D 20종(가게 해금 건물 6 · 시즌 랜드마크 12 · 상점 건물 2 — data/town_hyper3d.js)
    'h3d_flower_shop', 'h3d_general_store', 'h3d_cafe', 'h3d_bookstore', 'h3d_post_office', 'h3d_pharmacy', 'h3d_hair_salon', 'h3d_toy_shop', 'h3d_cherry_blossom_bakery', 'h3d_halloween_pumpkin_bakery', 'h3d_christmas_kiosk', 'h3d_winter_hair_salon', 'h3d_poinsettia_cottage', 'h3d_blossom_kiosk', 'h3d_lavender_blossom_bakery', 'h3d_beach_kiosk', 'h3d_matcha_ice_cream', 'h3d_orange_mint_cafe', 'h3d_maple_book_cottage', 'h3d_maple_pumpkin_bakery',
    // 12-16 2차: Hyper3D 상점 카탈로그 26종
    'h3d_lemon_cottage', 'h3d_blue_cat_statue', 'h3d_rainbow_toy_shop', 'h3d_lilac_cottage', 'h3d_coral_mushroom_house', 'h3d_purple_clock_lamp', 'h3d_strawberry_ice_cream_house', 'h3d_earmuff_snow_cat', 'h3d_strawberry_cake_house', 'h3d_mint_snow_cottage', 'h3d_sunflower_salon', 'h3d_scarf_snow_cat', 'h3d_lavender_tulip_cottage', 'h3d_maple_leaf_cottage', 'h3d_cat_scarecrow', 'h3d_purple_pumpkin_house', 'h3d_blue_tree_cottage', 'h3d_teal_sunflower_cottage', 'h3d_cat_beach_parasol', 'h3d_pumpkin_cat_statue', 'h3d_blossom_tulip_cottage', 'h3d_jam_shed', 'h3d_pink_garden_cottage', 'h3d_herb_pharmacy', 'h3d_snow_post_office', 'h3d_orange_watermelon_parasol'],
    '반입된 마을 GLB: 베이커리 건물(main e0b3a52) + Tripo 리토폴로지본 3종(12-14 03:52 Drive) + 신규 3종(04:20 Drive) + 신규 4종(04:48 Drive) + 신규 3종(05:15 Drive) + 정기 체크 5종(20:49 Drive) + 정기 체크 2차 9종(21:10 · 21:23 · 21:37 Drive) + 07:20 3종(22:12 · 22:19 Drive) + 07:27 대기열 6종(22:36 Drive) + 2차 대기열 6종(22:58 Drive) + 08:16 대기열 4종(23:16 Drive) + 08:29 대기열 4종(23:29 Drive) + 08:43 대기열 3종(23:43 Drive) + 09:00 확정 4종(00:00 Drive) — 실제 파일만(가짜 에셋 금지) + 12-14 정기 체크 5종(00:44 · 00:54 Drive, 오두막 · 레몬 타르트 배 + 지면 장식 3종) + 12-14 정기 체크 지면 2차 8종(01:24 · 01:39 Drive, 지면 장식 4종 + 돌우물 · 흰 울타리 · 피크닉 돗자리 · 버섯 의자) + 12-14 정기 체크 정원 풍경 3차 9종(02:02 · 02:18 · 02:36 Drive, 장미 아치 · 꽃 손수레 + 지면 장식 7종) + 12-14 정기 체크 정원 풍경 4차 17종(02:49 ~ 03:55 Drive, 벤치 · 발바닥 화단 · 토분 셋 + 지면 장식 11종 + 나무 3종, 수국 덤불 탈락) + 12-14 정기 체크 정원 풍경 5차 7종(04:01 · 04:16 Drive, 들꽃 들판 둘 · 버섯 숲 + 소나무 · 버드나무 연못 · 대나무 · 돌우물) + 12-14 정기 체크 정원 풍경 6차 24종(04:25 ~ 05:22 Drive, 납작한 지면 장식 16종 + 키 큰 지면 장식 8종 — 클로버 · 해바라기는 같은 슬롯 새 판, 수국 v2 · 새 피크닉 돗자리는 반입 안 함) + 정원 풍경 7차 8종(05:29 · 05:38 Drive — 풍차 · 버섯 고리 · 고양이 조각 · 정원 분수 · 정자 · 우체통 · 허브 텃밭 · 빨랫줄) + 12-15 Drive 전체 대조 이웃 동네 14종(TOWN_HAMLET_GLB) + 12-15 2차 Drive HD 경량화 이웃 동네 바깥 띠 27종 + 12-15 3차 Drive 신규 84개 대조 셋째 띠 63종');
  // Tripo 반입 상태: 탈락(rejected) · 재생성본 검수 대기(recheck) · 반입 대기 메모(_intake) 모두 실제 슬롯 이름
  assert.deepEqual(manifest.rejected, {}, '지금 막힌 판 없음');
  assert.deepEqual(Object.keys(manifest.recheck), ['shops_flower_cart', 'homes_post_sign', 'homes_cheese_lamp', 'plaza_donut_parasol', 'farm_honey_beehive', 'homes_cupcake_topiary'], '꽃수레: rev 1 큰 타원 눈 탈락 → rev 2 검수 대기 · 우체국 간판: rev 1 글자 오류(ONE PI9E) 탈락 → 글자 없는 rev 2 검수 통과 · 치즈 가로등: rev 1 갈색(치즈 정체성 약함) 탈락 → 노란 치즈 rev 2 검수 통과 · 도넛 파라솔: rev 1 기둥 없이 뜬 도넛 탈락 → rev 2 검수 통과 · 꿀단지 벌통 · 컵케이크 토피어리: 앞 판 탈락 → 재생성본 Drive 업로드(22:36 UTC) 뒤 반입 때 눈 검수 통과');
  for (const id of ['farm_honey_beehive', 'homes_cupcake_topiary']) assert.ok(TOWN_PROPS[id] && !TOWN_PROP_RESERVED[id] && /^rev \d: .*통과 \(2026-12-14, Claude 눈 검수\)/.test(manifest.recheck[id].passed) && manifest.ready.includes(id), `${id}: 검수 통과 기록(passed)을 적고 반입 · ready`);
  assert.equal(manifest.recheck.shops_flower_cart.passed, '', '꽃수레: 검수 통과 기록 전 → 로더 · check_glb 가 막는다');
  assert.match(manifest.recheck.homes_post_sign.passed, /^rev 2: .*글자 · 숫자 · 로고 없음.*통과 \(2026-12-14, .*검수\)$/, '우체국 간판: 글자 없는 재생성본 rev 2 검수 통과 기록(판 · 날짜 · 확인한 사람) → 반입');
  for (const id of [...Object.keys(manifest.rejected), ...Object.keys(manifest.recheck), ...Object.keys(manifest._intake)]) assert.ok(TOWN_PROPS[id] || TOWN_BASE[id] || TOWN_SHAPES[id] || TOWN_GROUND_GLB[id] || TOWN_HAMLET_GLB[id] || TOWN_PROP_RESERVED[id], `${id} 는 마을 슬롯(예약 · 지면 장식 · 이웃 동네 포함)`);
  assert.ok(manifest._intake.front_bench.includes('wooden_park_bench.glb') && manifest._intake.front_bench.includes('발바닥 조각'), '공원 나무 벤치(정원 풍경 4차) 반입 기록 — 예전 10,255면 판의 결함(분리된 발바닥 조각) 대신 새 판으로');
  // 12-14 신규 Tripo GLB 4종: 고양이 우물 · 빵 가판대 · 꽃수레(재생성) · 빵 간판(→ 지붕 빵 간판)
  for (const id of ['homes_cat_well', 'shops_bread_stand', 'shops_flower_cart', 'bakery_roof_bread']) {
    assert.ok(manifest._intake[id]?.includes('신규 GLB'), `${id}: 신규 GLB 반입 대기 메모`);
    assert.ok(zonePropsAll().includes(id), `${id} 는 구역 단계에 놓인다`);
  }
  // 12-14 02:04 Tripo 소품 7종: 새 슬롯 5(마을 표지판 · 실외 빵 화덕 · 고양이 동상 · 꽃밭 · 잼 가게 가판) + 기존 슬롯 2(빵 배달 자전거 · 과일 가판)
  const NEW7 = { station_town_sign: '마을 표지판', farm_bread_oven: '실외 빵 화덕', park_cat_statue: '고양이 동상', park_flowerfield: '꽃밭', shops_jam_stand: '잼 가게 가판', lot_delivery_bike: '빵 배달 자전거', shops_fruit_stall: '과일 가판' };
  for (const [id, label] of Object.entries(NEW7)) {
    assert.ok(manifest._intake[id]?.includes(`Tripo ${label}`), `${id}: 반입 대기 메모 "Tripo ${label}"`);
    assert.ok(zonePropsAll().includes(id) && TOWN_PROPS[id].mount === 'ground', `${id} 는 구역 단계에 놓이는 땅 소품`);
  }
  // 12-14 02:30: 잼 가판 · 과일 가판 · 우유 가게 원본 다운로드 완료 · 시각 검수 합격, 150 MB · 480만 면대라 리토폴로지 전제(원본은 저장소 밖)
  for (const id of ['shops_jam_stand', 'shops_fruit_stall', 'shops_milk_shop']) assert.match(manifest._intake[id], /다운로드 완료 .*MB · [\d,]+면, 시각 검수 합격.*리토폴로지/, `${id}: 리토폴로지 전제 반입 상태`);
  assert.match(manifest._intake.park_cat_statue, /작은 점눈.*검은 고양이면 눈동자/);
  // 단계: 정류장 1 · 재료 농장 2 · 냥냥 공원 1 · 3 · 상점가 2 (단계 문턱은 그대로, 소품만 더함)
  const stageOf = (id) => ZONE_STAGES[TOWN_PROPS[id].zone].stages.findIndex((st) => st.props?.includes(id));
  assert.deepEqual(Object.keys(NEW7).map(stageOf), [1, 2, 3, 1, 2, 2, 1]);
  // 벽 · 공중 소품은 GLB 를 올릴 높이(y) · 맞춤 상자(fit)가 있다 (지붕 간판 GLB 가 땅바닥에 묻히지 않게), 땅 소품은 foot
  for (const [id, p] of Object.entries(TOWN_PROPS)) {
    if (p.mount === 'wall' || p.mount === 'air') assert.ok(p.y > 0 && p.fit?.length === 2 && !p.foot, `${id}: y · fit`);
    else assert.ok(p.foot && p.y === undefined && !p.fit, `${id}: 땅 소품은 foot 만`);
  }
  assert.equal(TOWN_PROPS.bakery_roof_bread.y, 6.3, '지붕 빵 간판: 베이커리 용마루(처마 4 + 지붕 2.4) 위');
  for (const [id, p] of Object.entries(TOWN_PROPS)) {
    assert.equal(SLOT_FILES[townPropSlot(id)], townPropFile(id));
    assert.ok(doc.includes(`\`${townPropFile(id)}\``), `3D_PROPS.md 에 ${townPropFile(id)}`);
    assert.ok(doc.includes(p.name), `3D_PROPS.md 에 ${p.name}`);
    assert.equal(fs.existsSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), manifest.ready.includes(id), `${townPropFile(id)}: 파일이 있는 것 = ready 에 적은 것 (반입된 실물만)`);
  }
  for (const c of TOWN_VISUAL_CHECKS) assert.ok(doc.includes(c.split(':')[0]), `3D_PROPS.md 에 소품 검수 "${c.split(':')[0]}"`);
  for (const id of TOWN_ZONE_IDS) for (const s of ZONE_STAGES[id].stages.slice(1)) assert.ok(design.includes(s.name), `DESIGN.md 에 ${id} 단계 "${s.name}"`);
});

test('구역 바닥 교체: 밀밭 플롯(town_farm_wheat)은 농장 0단계 밀밭 자리 · 길 밖 · 열려 있으면 보인다', () => {
  assert.deepEqual(Object.keys(TOWN_BASE), ['farm_wheat', 'bakery_building', 'shops_milk_shop', 'plaza_fountain']);
  const b = TOWN_BASE.farm_wheat, [x0, z0, x1, z1] = ZONE_RECT.farm;
  assert.equal(ZONE_STAGES.farm.stages[b.stage].name, '밀밭', '농장 0단계 = 밀밭');
  assert.ok(!TOWN_PROPS.farm_wheat, '구역 소품과 이름이 겹치지 않는다');
  const [bx0, bz0, bx1, bz1] = footBox(b);
  assert.ok(bx0 >= x0 && bx1 <= x1 && bz0 >= z0 && bz1 <= z1, '농장 구역 안');
  // ui/town.js 의 밀밭 6줄(x -27.5 중심 폭 6.2 · z -12.4 + r × 1.35, 깊이 0.9)을 덮는다
  assert.ok(bx0 <= -30.6 + 0.01 && bx1 >= -24.4 - 0.01 && bz0 <= -12.85 + 0.01 && bz1 >= -5.2 - 0.01, '원래 밀밭 6줄을 덮는다');
  assert.ok(bz1 <= ROAD_Z - ROAD_HALF, '큰길 밖');
  for (const [id, p] of Object.entries(TOWN_PROPS).filter(([, p]) => p.zone === 'farm' && p.foot && !p.inField)) {
    const [px0, pz0, px1, pz1] = footBox(p);
    assert.ok(px1 <= bx0 || px0 >= bx1 || pz1 <= bz0 || pz0 >= bz1, `${id} 와 안 겹친다 (허수아비만 밭 안)`);
  }
  assert.deepEqual(zoneBase(newGame(), 'farm'), [], '새 게임: 농장 땅은 아직 안 샀다');
  assert.deepEqual(zoneBase({ ...fresh(), land: { owned: [...LAND_START, 'farm'] } }, 'farm'), ['farm_wheat'], '농장 땅을 사면 밀밭이 보인다');
  assert.deepEqual(zoneBase(fresh(), 'park'), []);
  assert.equal(townTris(townPropSlot('farm_wheat')), b.tris);
  assert.equal(SLOT_FILES.town_farm_wheat, 'town_farm_wheat.glb');
});

test('구역 바닥 교체: 베이커리 건물 외관은 잠겨 있어도 보이고, 고양이 발바닥 분수는 광장 1단계부터, 원래 코드 도형 자리에 맞고, 땅 소품과 안 겹친다', () => {
  const B = TOWN_BASE.bakery_building, F = TOWN_BASE.plaza_fountain;
  // ui/town.js: 베이커리 몸 9×6 · 지붕 9.8×6.8 (중심 -9.5, -9.2), 차양 · 간판이 앞으로 z -5.3 까지 / 분수 수반 반지름 2.4 · 물줄기 꼭대기 2.8 (중심 12.5, -7.5)
  const [b0, bz0, b1, bz1] = footBox(B);
  assert.ok(b0 <= -14.4 + 0.01 && b1 >= -4.6 - 0.01 && bz0 <= -12.6 + 0.01 && bz1 >= -5.3 - 0.01, '베이커리 지붕 · 차양을 덮는다');
  assert.ok(bz1 < -4.4 - BODY_R, '문 앞(손님이 서는 곳)은 비운다');
  const [f0, fz0, f1, fz1] = footBox(F);
  assert.ok(f0 <= 12.5 - 2.4 && f1 >= 12.5 + 2.4 && fz0 <= -7.5 - 2.4 && fz1 >= -7.5 + 2.4 && F.h >= 2.8, '분수 수반 · 물줄기를 덮는다');
  for (const [id, d] of Object.entries(TOWN_BASE)) {
    const [x0, z0, x1, z1] = ZONE_RECT[d.zone], [a0, c0, a1, c1] = footBox(d);
    assert.ok(a0 >= x0 && a1 <= x1 && c0 >= z0 && c1 <= z1, `${id}: 자기 구역 안`);
    for (const [pid, p] of Object.entries(TOWN_PROPS).filter(([, p]) => p.zone === d.zone && p.foot && p.mount !== 'wall' && !(p.inField && id === 'farm_wheat')))
      assert.ok(!overlap(footBox(d), footBox(p)), `${id} 와 ${pid} 가 겹친다`);
    assert.ok(d.tris >= TOWN_TRIS && d.mb <= 3 && d.replaces, `${id}: 면수 · 용량 상한 · 폴백 도형이 적혀 있다`);
  }
  const locked = newGame();
  assert.equal(zoneStage(locked, 'plaza'), -1, '새 게임: 광장 잠김');
  assert.deepEqual(zoneBase(locked, 'plaza'), [], '광장 잠김 → 코드 분수 그대로');
  locked.land = { owned: ['bakery', 'front', 'plaza'] }; // 광장 땅을 넓힌 뒤
  assert.deepEqual(zoneBase({ ...locked, goal: { i: UNLOCK_AT.events } }, 'plaza'), [], '광장 0단계(분수 광장)도 코드 분수');
  assert.deepEqual(zoneBase({ ...locked, goal: { i: UNLOCK_AT.events }, cards: { a: 1 } }, 'plaza'), [], '포토카드 1장: 아직');
  assert.deepEqual(zoneBase({ ...locked, goal: { i: UNLOCK_AT.events }, cards: { a: 1, b: 1 } }, 'plaza'), ['plaza_fountain'], '꽃길 광장(포토카드 2장)부터 고양이 발바닥 분수');
  assert.equal(F.stage, ZONE_STAGES.plaza.stages.findIndex((s) => s.props?.includes('plaza_flowerbeds')), '꽃길과 같은 단계');
  assert.deepEqual(zoneBase(locked, 'bakery'), ['bakery_building']);
  for (const id of ['bakery_building', 'plaza_fountain']) assert.equal(SLOT_FILES[townPropSlot(id)], townPropFile(id));
});

test('바닥 교체 우유 가게(Tripo village_milk_shop) · GLB 건물일 때 소품 자리(glbProps): 원래 건물 자리 · 단계 · 이웃과 안 겹침', () => {
  // ui/town.js 상점가: 가게 3채 x = 21.8 + i·3.7 (z -8.4), 벽 3.3×4.4 · 피라미드 지붕 폭 3.6 · 높이 1.5, 가운데 잡화점 벽 높이 3.8
  const M = TOWN_BASE.shops_milk_shop, [m0, mz0, m1, mz1] = footBox(M);
  const store = VILLAGE.all.find((v) => v[6] === '#d3e6f8'); // 잡화점 벽
  assert.ok(store && m0 <= store[0] && m1 >= store[2] && mz0 <= store[1] && mz1 >= store[3] && M.h >= store[5] + 1.5 - 1e-9, '잡화점 벽 · 지붕을 덮는다');
  assert.ok(m0 >= 21.8 + 1.8 + 0.05 && m1 <= 29.2 - 1.8 - 0.05, '양옆 꽃집 · 젤리 가게 지붕과 안 겹친다');
  const L = TOWN_PROPS.shops_lights;
  assert.ok(mz1 <= L.at[1] - L.fit[1] / 2 - 0.05 + 1e-9, '앞 전구 줄(z -5.65~)과 0.05 띄운다');
  // 피라미드 지붕(cone4 를 45° 돌림)의 상자는 실제 바닥의 두 배 → 가운데 ± 너비/4 가 실제 바닥 (마을 pyramid(): 반지름 w·0.75)
  const real = (v) => (v[2] - v[0] > 7 && v[4] >= 3 ? ((cx, cz, w, d) => [cx - w / 4, cz - d / 4, cx + w / 4, cz + d / 4])((v[0] + v[2]) / 2, (v[1] + v[3]) / 2, v[2] - v[0], v[3] - v[1]) : v);
  let roofs = 0;
  for (const v of villageSolids(5)) {
    const r = real(v), own = r[0] >= 23.55 && r[2] <= 27.45 && r[1] >= -10.7 && r[3] <= -5.5; // 잡화점 자기 도형(벽 · 지붕 · 차양 · 문 · 간판)은 바뀐다
    if (r !== v) roofs++;
    if (!own && v[4] < M.h && !String(v[7] || '').includes('판')) assert.ok(!overlap(footBox(M), r), `우유 가게 ↔ 마을 ${v[6]}@${r.slice(0, 4).map((n) => +n.toFixed(2))}`);
  }
  assert.ok(roofs >= 3, '상점가 지붕 3채를 실제 바닥으로 봤다: ' + roofs);
  // 성장 연동: 상점가가 열려도 0단계는 코드 잡화점, 1단계(손님 150)부터 우유 가게 GLB 자리
  const S = fresh(); S.goal.i = 99;
  assert.deepEqual(zoneBase(S, 'shops'), [], '상점가 0단계: 아직 잡화점');
  S.stats.visits = 150; assert.deepEqual(zoneBase(S, 'shops'), ['shops_milk_shop'], '1단계부터 우유 가게');
  assert.deepEqual(zoneBase(fresh(), 'shops'), [], '잠긴 상점가: 바닥 교체 없음 (마을은 코드 가게를 그대로)');
  assert.equal(SLOT_FILES[townPropSlot('shops_milk_shop')], 'town_shops_milk_shop.glb');

  // glbProps: 바닥 교체가 GLB 일 때만 옮기는 소품 — 실제 소품 · 그 구역 안 · 동선(문 앞 서는 곳 포함) · 다른 땅 소품 · 마을 상자와 안 겹침
  for (const [bid, b] of Object.entries(TOWN_BASE)) for (const [id, o] of Object.entries(b.glbProps || {})) {
    const p = TOWN_PROPS[id]; assert.ok(p && p.zone === b.zone, `${bid}.glbProps.${id}: 같은 구역 소품`);
    const q = { ...p, ...o, foot: p.foot || p.fit }, box = footBox(q), [x0, z0, x1, z1] = ZONE_RECT[p.zone];
    assert.ok(box[0] >= x0 && box[2] <= x1 && box[1] >= z0 && box[3] <= z1, `${id}: 구역 안`);
    assert.ok(box[3] < NODES.door[1] - BODY_R - 0.3, `${id}: 문 앞(손님이 서는 z ${NODES.door[1]})과 띄운다`);
    for (const [pid, pp] of Object.entries(TOWN_PROPS)) if (pid !== id && pp.foot) assert.ok(!overlap(box, footBox(pp)), `${id}(GLB 자리) ↔ ${pid}`);
    const y0 = (p.y || 0) + (o.dy || 0), y1 = y0 + p.h;
    for (const v of villageSolids(5)) {
      const bakeryCode = bid === 'bakery_building' && v[0] >= -14.5 && v[2] <= -4.5 && v[1] >= -12.7 && v[3] <= -5.2; // GLB 가 대신하는 코드 베이커리
      if (!bakeryCode && v[4] < y1 && v[5] > y0) assert.ok(!overlap(box, v), `${id}(GLB 자리) ↔ 마을 ${v[6]}@${v.slice(0, 2)}`);
    }
  }
  assert.deepEqual(TOWN_BASE.bakery_building.glbProps, { bakery_flowerbox: { at: [-9.5, -5.55], dy: -0.55 } }, '베이커리 GLB: 창가 꽃 상자 → 기단 앞 땅 화단');
});

test('동선 겹침 0: 손님 · 내 고양이 · 수레가 걷는 길(차선 포함)과 쉬는 자리에 소품 · 바닥 교체 건물이 하나도 안 걸린다', () => {
  // 길: 중심선 ± (차선 0.95 + 몸 0.4), 쉬는 자리: 노드 ± (흩어지는 폭 + 몸 0.4). 마을 브랜치 e8c4f24 의 걷기 규칙 그대로(tools/fixtures/town_walk.mjs)
  // 재료 수레가 다니는 길(문 앞 마당 ↔ 농장)은 수레 차선 0.9 + 수레 반폭 0.82, 수레가 쉬는 곳은 ± (0.3 · 0.18 + 돌아도 닿는 반지름 1.02)
  const cartRoads = new Set(route('yard', 'farm').slice(1).map((n, i, a) => [i ? a[i - 1] : 'yard', n].sort().join('-')));
  const cartR = Math.hypot(...CART.half), deg = (n) => ROADS.filter((r) => r.includes(n)).length;
  const walk = [
    ...ROADS.map(([a, b]) => {
      const band = cartRoads.has([a, b].sort().join('-')) ? CART.lane + CART.half[0] : LANE_MAX + BODY_R;
      const [p, q] = [NODES[a], NODES[b]], vertical = p[0] === q[0];
      const ext = (n) => (deg(n) >= 3 ? band : BODY_R); // 갈림길: 차선이 돌아 나감 · 막다른 끝: 몸만큼
      const lo = p[vertical ? 1 : 0] <= q[vertical ? 1 : 0] ? a : b, hi = lo === a ? b : a;
      const along = [NODES[lo][vertical ? 1 : 0] - ext(lo), NODES[hi][vertical ? 1 : 0] + ext(hi)], side = [p[vertical ? 0 : 1] - band, p[vertical ? 0 : 1] + band];
      return [`길 ${a}-${b}`, vertical ? [side[0], along[0], side[1], along[1]] : [along[0], side[0], along[1], side[1]]];
    }),
    ...Object.entries(REST).map(([n, [sx, sz]]) => [`쉬는 곳 ${n}`, [NODES[n][0] - sx - BODY_R, NODES[n][1] - sz - BODY_R, NODES[n][0] + sx + BODY_R, NODES[n][1] + sz + BODY_R]]),
    ...CART.loop.map((n) => [`수레 쉬는 곳 ${n}`, [NODES[n][0] - 0.3 - cartR, NODES[n][1] - 0.18 - cartR, NODES[n][0] + 0.3 + cartR, NODES[n][1] + 0.18 + cartR]]),
    ...CAT.loop.map((n) => [`고양이 쉬는 곳 ${n}`, ((s) => [NODES[n][0] - s - CAT.r, NODES[n][1] - s * 0.6 - CAT.r, NODES[n][0] + s + CAT.r, NODES[n][1] + s * 0.6 + CAT.r])(n === 'door' ? 0 : 1.3)]),
  ];
  for (const [a, b] of ROADS) assert.ok(NODES[a][0] === NODES[b][0] || NODES[a][1] === NODES[b][1], `길 ${a}-${b} 는 축에 나란하다 (상자 판정이 정확)`);
  // 땅에 놓이는 것: 소품(벽 · 공중 제외), 가운데가 트인 꽃길 · 꽃 아치(gap)는 양쪽 두 조각으로 (아치 안쪽 3.6 은 길)
  const solids = [];
  for (const [id, p] of Object.entries(PLACED)) { // 예약 자리(버스정류장 · 크로와상 그네 · 우유병 우체통)도
    if (!p.foot || p.mount === 'wall' || p.mount === 'air') continue;
    if (p.gap) {
      const half = (p.foot[0] - p.gap) / 2, off = p.gap / 2 + half / 2;
      for (const s of [-1, 1]) solids.push([id, footBox({ ...p, at: [p.at[0] + s * off, p.at[1]], foot: [half, p.foot[1]] })]);
    } else solids.push([id, footBox(p)]);
  }
  for (const [id, d] of Object.entries(TOWN_BASE)) solids.push([id, footBox(d)]);
  const hits = [];
  for (const [id, box] of solids) for (const [w, wb] of walk) if (overlap(box, wb)) hits.push(`${id} ↔ ${w}`);
  assert.deepEqual(hits, [], '동선에 걸림:\n' + hits.join('\n'));
  assert.equal(solids.length, 94 + 2 + 4 + Object.keys(RESERVED_AT).length, '땅 · 물 위 소품 94(꽃길 · 꽃 아치는 두 조각) + 바닥 교체 4 + 예약 자리를 모두 검사했다');
});

test('Tripo 12-14 03:11: 발바닥 디딤돌(공원 2단계 소품) · 모양 교체 가로수 · 빵 가로등(마을 코드 도형 자리 그대로)', () => {
  // 디딤돌: 놀이 5번(오리배 공원) 단계에 오리배와 함께, 연못 동쪽 가에 납작하게 (손님 동선 · 이름표 · 마을 장식 겹침은 아래 공통 검사)
  const st = ZONE_STAGES.park.stages.findIndex((x) => x.props?.includes('park_paw_stones'));
  assert.equal(st, 2); assert.deepEqual(ZONE_STAGES.park.stages[2].props, ['park_duck_boat', 'park_paw_stones', 'park_lighthouse', 'park_milk_fountain', 'park_strawberry_fountain', 'park_roll_tunnel', 'park_jam_greenhouse', 'park_pudding_pond', 'park_stone_well']); assert.match(ZONE_STAGES.park.stages[2].hint, /발바닥 디딤돌/);
  const p = TOWN_PROPS.park_paw_stones, b = footBox(p);
  assert.ok(p.mount === 'ground' && p.h <= 0.3, '납작한 땅 소품');
  { const [x0, z0, x1, z1] = ZONE_RECT.park; assert.ok(b[0] >= x0 && b[2] <= x1 && b[1] >= z0 && b[3] <= z1, '냥냥 공원 안'); }
  const POND = [-13.5 - 3.9, 15.5 - 2.9, -13.5 + 3.9, 15.5 + 2.9]; // 연못 둘레돌(높이 0.06 이라 마을 상자 사본에는 없다)
  assert.ok(b[0] >= POND[2] + 0.2, `연못 둘레돌과 0.2 이상 띄움 (${b[0].toFixed(2)})`);
  assert.equal(TOWN_RECIPES.includes('park_paw_stones'), true, '코드 도형 폴백');
  // 모양 교체: 마을이 되풀이해 그리는 코드 도형 자리 · 크기 그대로 (GLB 는 그 상자 안에 같은 비율로) → 새로 차지하는 땅이 없다
  const all = VILLAGE.all, crowns = all.filter((v) => ['#7cc463', '#94d36d', '#6fbf5a', '#86cf68'].includes(v[6])), trunks = all.filter((v) => v[6] === '#9a6a45');
  assert.equal(trunks.length, TOWN_SHAPES.street_tree.count); assert.equal(crowns.length, TOWN_SHAPES.street_tree.count, '마을 안 tree() 21그루');
  for (const c of crowns) { const s = (c[2] - c[0]) / TOWN_SHAPES.street_tree.foot[0]; assert.ok(Math.abs(c[5] - TOWN_SHAPES.street_tree.h * s) < 0.02 && Math.abs(c[3] - c[1] - TOWN_SHAPES.street_tree.foot[1] * s) < 0.02, `나무 크기 ${s.toFixed(2)}: 잎 지름 2.1 · 높이 2.6 × s`); }
  const lamps = all.filter((v) => v[6] === '#fff1b8');
  assert.equal(lamps.length, TOWN_SHAPES.plaza_bread_lamp.count, '광장 가로등 5개 (입구 1개는 6.4 수정 1)');
  for (const l of lamps) assert.ok(l[5] <= TOWN_SHAPES.plaza_bread_lamp.h && l[2] - l[0] <= TOWN_SHAPES.plaza_bread_lamp.foot[0], '불빛 공이 모양 상자 안');
  for (const [id, d] of Object.entries(TOWN_SHAPES)) {
    assert.equal(SLOT_FILES[townPropSlot(id)], townPropFile(id)); assert.equal(townTris(townPropSlot(id)), d.tris);
    assert.ok(!TOWN_PROPS[id] && !TOWN_BASE[id], `${id}: 소품 · 바닥 교체와 이름이 겹치지 않는다`);
    assert.ok(d.replaces && d.count > 0 && d.tris < TOWN_TRIS, `${id}: 되풀이하는 만큼 한 개 예산이 소품보다 작다`);
  }
});

test('Tripo 12-14 03:52 반입: 치즈 벤치(가게 4단계 · 문 밖 테라스) · 고양이 귀 아치(공원 1단계 입구) · 디딤돌 — 자리 상자가 실물 GLB 비율에 맞다', () => {
  // 가게 성장(반자동 수입이 오르는 가게 단계)에 묶인다: 베이커리 구역 단계 need 4. 구역 땅은 건물이 다 차지 → 문 밖 마당(front) 땅에
  const bs = ZONE_STAGES.bakery.stages, bi = bs.findIndex((x) => x.props?.includes('bakery_cheese_bench'));
  assert.equal(ZONE_STAGES.bakery.metric, 'shopLv'); assert.equal(bs[bi].need, 4); assert.match(bs[bi].hint, /가게를 4단계.*치즈 벤치/);
  assert.deepEqual(bs.map((x) => x.need), [1, 2, 3, 4, 5], '가게 단계마다 베이커리가 하나씩 자란다');
  const S = late();
  for (const [lv, has] of [[3, false], [4, true], [5, true]]) { S.shopLv = lv; assert.equal(zoneProps(S, 'bakery').includes('bakery_cheese_bench'), has, `가게 ${lv}단계`); }
  const bench = TOWN_PROPS.bakery_cheese_bench;
  assert.equal(bench.zone, 'bakery'); assert.equal(bench.spot, 'front');
  const bb = footBox(bench);
  assert.ok(bb[1] >= TOWN_BASE.bakery_building.at[1] + TOWN_BASE.bakery_building.foot[1] / 2 + 0.3, '베이커리 건물 앞(코드 지붕 바닥 z -5.3)과 0.3 이상');
  // 공원: 첫 놀이로 열리는 1단계에 입구 아치. 꽃 아치(front_arch)처럼 걸어 지나가는 자리가 아니다(gap 없음 = 바닥 전체가 막힘)
  const pi = ZONE_STAGES.park.stages.findIndex((x) => x.props?.includes('park_cat_ear_arch'));
  assert.equal(pi, 1); assert.match(ZONE_STAGES.park.stages[1].hint, /고양이 귀 아치/);
  const arch = TOWN_PROPS.park_cat_ear_arch;
  assert.ok(!arch.gap && !arch.walkThrough, '걸어 지나가지 않는 장식 아치');
  // 자리 상자 = 실물 비율: GLB POSITION 상자를 같은 비율로 줄여 넣었을 때 폭 · 높이 · 깊이 중 두 변 이상을 95% 이상 채운다 (너무 작게 줄지 않는다)
  for (const id of ['bakery_cheese_bench', 'park_cat_ear_arch', 'park_paw_stones']) {
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const p = TOWN_PROPS[id], lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i]));
    const fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f > 0.95).length >= 2 && fill.every((f) => f <= 1 + 1e-9), `${id}: 자리 상자 채움 ${fill.map((f) => f.toFixed(2)).join(' · ')}`);
    assert.ok(Math.abs(a.min[1]) < 1e-3 && Math.abs(a.min[0] + a.max[0]) < 0.01 && Math.abs(a.min[2] + a.max[2]) < 0.01, `${id}: 바닥 가운데가 원점`);
  }
});

test('Tripo 12-14 04:20 반입: 고양이 시계탑(정류장 2단계 · 알바생) · 고양이 발바닥 분수(광장 1단계 바닥 교체) · 우유병 가로등(상점가 1단계) — 성장 연동 · 실물 비율', () => {
  // 시계탑: 알바생 3명(반자동 수입 +%를 주는 알바생 모집)으로 서는 정류장 2단계. 통통한 실물이라 기둥 자리 0.6 → 1.9 × 1.8
  const st = ZONE_STAGES.station.stages, si = st.findIndex((x) => x.props?.includes('station_clock'));
  assert.equal(ZONE_STAGES.station.metric, 'helpers'); assert.equal(st[si].need, 3); assert.match(st[si].hint, /고양이 시계탑/);
  const S = late();
  for (const [n, has] of [[2, false], [3, true]]) { S.helpers = Object.fromEntries([...Array(n)].map((_, i) => ['h' + i, true])); assert.equal(zoneProps(S, 'station').includes('station_clock'), has, `알바생 ${n}`); }
  assert.deepEqual(TOWN_PROPS.station_clock.foot, [1.9, 1.8]);
  // 분수: 광장 꽃길(포토카드 2장)과 같은 단계에 코드 분수 → 고양이 발바닥 분수. 상점가 1단계: 우유 가게 바닥 교체와 우유병 가로등이 같이
  assert.equal(TOWN_BASE.plaza_fountain.stage, 1); assert.match(ZONE_STAGES.plaza.stages[1].hint, /고양이 발바닥 분수/);
  const sh = ZONE_STAGES.shops.stages, li = sh.findIndex((x) => x.props?.includes('shops_milk_lamp'));
  assert.equal(li, TOWN_BASE.shops_milk_shop.stage, '우유 가게와 같은 단계'); assert.match(sh[li].hint, /우유병 가로등/);
  // 가로등은 전구 줄(공중, z -5.65 ~ -5.35 · 높이 1.65~2.05) 밑에 들어가지 않는다
  const lamp = footBox(TOWN_PROPS.shops_milk_lamp), lights = TOWN_PROPS.shops_lights;
  assert.ok(lamp[1] >= lights.at[1] + lights.fit[1] / 2 + 0.5, `전구 줄과 0.5 이상 (${lamp[1].toFixed(2)})`);
  // 자리 상자 = 실물 비율: 두 변 이상 95% 이상 채우고 바닥 가운데가 원점. 분수는 바닥 교체 자리(4.8 × 4.8 · 2.8)
  for (const id of ['station_clock', 'plaza_fountain', 'shops_milk_lamp']) {
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const p = TOWN_PROPS[id] || TOWN_BASE[id], lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i]));
    const fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f > 0.95).length >= 2 && fill.every((f) => f <= 1 + 1e-9), `${id}: 자리 상자 채움 ${fill.map((f) => f.toFixed(2)).join(' · ')}`);
    assert.ok(Math.abs(a.min[1]) < 1e-3 && Math.abs(a.min[0] + a.max[0]) < 0.01 && Math.abs(a.min[2] + a.max[2]) < 0.01, `${id}: 바닥 가운데가 원점`);
  }
});

test('Tripo 12-14 04:48 반입: 고양이 귀 대문(이웃 3단계) · 정원 꽃 아치(이웃 2단계) · 고양이 귀 등대(공원 2단계) · 잼 병 가로등(상점가 2단계) — 성장 연동 · 실물 비율 · 걸어 지나가지 않는 아치', () => {
  const S = late();
  const stageOf = (id) => ZONE_STAGES[TOWN_PROPS[id].zone].stages.findIndex((st) => st.props?.includes(id));
  // 이웃 마을(쓰다듬기): 50번 = 텃밭 골목에 정원 꽃 아치, 150번 = 빨랫줄 골목에 고양이 귀 대문
  assert.equal(ZONE_STAGES.homes.metric, 'pets');
  assert.deepEqual([stageOf('homes_flower_arch'), stageOf('homes_cat_gate')], [2, 3]);
  for (const [n, arch, gate] of [[49, false, false], [50, true, false], [149, true, false], [150, true, true]]) {
    S.stats.pets = n; const z = zoneProps(S, 'homes');
    assert.equal(z.includes('homes_flower_arch'), arch, `쓰다듬기 ${n}: 꽃 아치`); assert.equal(z.includes('homes_cat_gate'), gate, `쓰다듬기 ${n}: 대문`);
  }
  assert.match(ZONE_STAGES.homes.stages[2].hint, /꽃 아치/); assert.match(ZONE_STAGES.homes.stages[3].hint, /고양이 귀 대문/);
  // 공원 2단계(놀이 5번) = 오리배 · 디딤돌과 등대, 상점가 2단계(손님 600) = 잼 가게 가판과 잼 병 가로등
  assert.equal(stageOf('park_lighthouse'), stageOf('park_paw_stones')); assert.match(ZONE_STAGES.park.stages[2].hint, /고양이 귀 등대/);
  assert.equal(stageOf('shops_jam_lamp'), stageOf('shops_jam_stand')); assert.match(ZONE_STAGES.shops.stages[2].hint, /잼 병 가로등/);
  for (const [n, has] of [[4, false], [5, true]]) { S.mini.plays = n; assert.equal(zoneProps(S, 'park').includes('park_lighthouse'), has, `놀이 ${n}`); }
  for (const [n, has] of [[599, false], [600, true]]) { S.stats.visits = n; assert.equal(zoneProps(S, 'shops').includes('shops_jam_lamp'), has, `손님 ${n}`); }
  // 등대는 연못 밖(둘레돌과 0.5 이상), 가로등은 전구 줄 밑이 아니다
  const POND = [-13.5 - 3.9, 15.5 - 2.9, -13.5 + 3.9, 15.5 + 2.9], lh = footBox(TOWN_PROPS.park_lighthouse);
  assert.ok(lh[3] <= POND[1] - 0.5, `등대가 연못 둘레돌과 0.5 이상 (${(POND[1] - lh[3]).toFixed(2)})`);
  const jl = footBox(TOWN_PROPS.shops_jam_lamp), lights = TOWN_PROPS.shops_lights;
  assert.ok(jl[1] >= lights.at[1] + lights.fit[1] / 2 + 0.5, '전구 줄과 0.5 이상');
  // 두 아치는 안쪽이 좁아(대문 30% · 꽃 아치 33~42%) 길 위(gap · walkThrough)가 아니라 막힌 땅 장식 — 동선 검사가 바닥 전체를 막힌 땅으로 본다
  for (const id of ['homes_cat_gate', 'homes_flower_arch']) assert.ok(!TOWN_PROPS[id].gap && !TOWN_PROPS[id].walkThrough, `${id}: 걸어 지나가지 않음`);
  assert.equal(TOWN_PROPS.front_arch.gap, 3.6, '길 위 꽃 아치(front_arch) 슬롯은 안쪽 3.6 그대로 — Tripo 꽃 아치는 이 자리에 넣지 않는다');
  // 자리 상자 = 실물 비율 (두 변 95% 이상 · 바닥 가운데 원점)
  for (const id of ['homes_cat_gate', 'homes_flower_arch', 'park_lighthouse', 'shops_jam_lamp']) {
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const p = TOWN_PROPS[id], lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i]));
    const fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f > 0.95).length >= 2 && fill.every((f) => f <= 1 + 1e-9), `${id}: 자리 상자 채움 ${fill.map((f) => f.toFixed(2)).join(' · ')}`);
    assert.ok(Math.abs(a.min[1]) < 1e-3 && Math.abs(a.min[0] + a.max[0]) < 0.01 && Math.abs(a.min[2] + a.max[2]) < 0.01, `${id}: 바닥 가운데가 원점`);
  }
});

test('Tripo 12-14 05:15 반입: 고양이 귀 버스정류장(정류장 1단계) · 크로와상 그네(공원 3단계) · 우유병 우체통(상점가 1단계) — 예약 자리 그대로 · 성장 연동 · 실물 비율', () => {
  const stageOf = (id) => ZONE_STAGES[TOWN_PROPS[id].zone].stages.findIndex((st) => st.props?.includes(id));
  // 같은 단계 소품과 짝 · 힌트가 약속한다
  assert.equal(stageOf('station_bus_stop'), 1); assert.equal(stageOf('station_bus_stop'), stageOf('station_town_sign'), '버스정류장 = 마을 표지판 · 자판기와 같은 단계(알바생 1명)');
  assert.equal(stageOf('park_croissant_swing'), 3); assert.equal(stageOf('park_croissant_swing'), stageOf('park_seesaw'), '크로와상 그네 = 시소와 같은 단계(놀이 15번)');
  assert.equal(stageOf('shops_milk_mailbox'), TOWN_BASE.shops_milk_shop.stage, '우유병 우체통 = 우유 가게와 같은 단계(손님 150)'); assert.equal(stageOf('shops_milk_mailbox'), stageOf('shops_milk_lamp'));
  assert.match(ZONE_STAGES.station.stages[1].hint, /버스정류장/); assert.match(ZONE_STAGES.park.stages[3].hint, /크로와상 그네/); assert.match(ZONE_STAGES.shops.stages[1].hint, /우유병 가로등.*우유병 우체통/);
  // 문턱: 알바생 0/1 · 놀이 14/15 · 손님 149/150
  const S = late();
  for (const [n, has] of [[0, false], [1, true]]) { S.helpers = Object.fromEntries(Array.from({ length: n }, (_, k) => [`h${k}`, true])); assert.equal(zoneProps(S, 'station').includes('station_bus_stop'), has, `알바생 ${n}`); }
  for (const [n, has] of [[14, false], [15, true]]) { S.mini.plays = n; assert.equal(zoneProps(S, 'park').includes('park_croissant_swing'), has, `놀이 ${n}`); }
  for (const [n, has] of [[149, false], [150, true]]) { S.stats.visits = n; assert.equal(zoneProps(S, 'shops').includes('shops_milk_mailbox'), has, `손님 ${n}`); }
  // 연못(물) · 디딤돌 · 전구 줄(공중)과 떨어진다 — 자리 찾기가 안 보는 것
  const POND = [-13.5 - 3.9, 15.5 - 2.9, -13.5 + 3.9, 15.5 + 2.9], L = TOWN_PROPS.shops_lights;
  assert.ok(!overlap(footBox(TOWN_PROPS.park_croissant_swing, 0.5), POND), '그네는 연못과 0.5 이상');
  assert.ok(!overlap(footBox(TOWN_PROPS.park_croissant_swing, 0.5), footBox(TOWN_PROPS.park_paw_stones)), '그네는 디딤돌과 0.5 이상');
  assert.ok(!overlap(footBox(TOWN_PROPS.shops_milk_mailbox, 0.5), footBox({ ...L, foot: L.fit })), '우유병 우체통은 전구 줄 아래가 아니다');
  for (const id of ['station_bus_stop', 'park_croissant_swing', 'shops_milk_mailbox']) {
    const p = TOWN_PROPS[id];
    assert.ok(!p.gap && !p.walkThrough, `${id}: 걸어 지나가지 않는다(그네 · 정류장 안쪽도 막힌 땅)`);
    assert.ok(!TOWN_PROP_RESERVED[id], `${id}: 예약 슬롯에서 옮겼다`);
    // GLB 가 자리 상자를 두 변 이상 95% 이상 채운다 · 바닥 가운데가 원점
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    assert.ok(Math.abs(a.min[1]) < 1e-3 && Math.abs(a.min[0] + a.max[0]) < 0.01 && Math.abs(a.min[2] + a.max[2]) < 0.01, `${id}: 바닥 가운데가 원점`);
  }
});

test('Tripo 12-14 정기 체크 반입: 빵 모양 벤치(마당 3단계) · 우유병 분수(공원 2단계) · 딸기잼 병 화분(상점가 2단계) · 고양이 귀 우체국 간판 글자 없는 재생성본(이웃 1단계) · 고양이 귀 마을 게시판(광장 2단계) — 성장 연동 · 실물 비율 · 예약 슬롯 비움', () => {
  const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  const IDS = ['front_bread_bench', 'park_milk_fountain', 'shops_jam_planter', 'homes_post_sign', 'plaza_notice_board'];
  for (const id of IDS) assert.ok(!TOWN_PROP_RESERVED[id], `${id}: 예약 슬롯에서 옮겼다`);
  const stageOf = (id) => ZONE_STAGES[TOWN_PROPS[id].zone].stages.findIndex((st) => st.props?.includes(id));
  // 같은 단계 소품과 짝 · 힌트가 약속한다
  assert.equal(stageOf('front_bread_bench'), 3); assert.equal(stageOf('front_bread_bench'), stageOf('front_arch'), '빵 모양 벤치 = 꽃 아치와 같은 단계(가구 9개)');
  assert.equal(stageOf('park_milk_fountain'), 2); assert.equal(stageOf('park_milk_fountain'), stageOf('park_duck_boat'), '우유병 분수 = 오리배 · 디딤돌 · 등대와 같은 단계(놀이 5번)');
  assert.equal(stageOf('shops_jam_planter'), 2); assert.equal(stageOf('shops_jam_planter'), stageOf('shops_jam_stand'), '딸기잼 병 화분 = 잼 가게 가판 · 꽃수레와 같은 단계(손님 600)');
  assert.equal(stageOf('homes_post_sign'), 1); assert.equal(stageOf('homes_post_sign'), stageOf('homes_mailboxes'), '우체국 간판 = 이웃 우체통과 같은 단계(쓰다듬기 10번)');
  assert.equal(stageOf('plaza_notice_board'), 2); assert.equal(stageOf('plaza_notice_board'), stageOf('plaza_balloon_cart'), '게시판 = 풍선 수레와 같은 단계(포토카드 5장)');
  assert.match(ZONE_STAGES.front.stages[3].hint, /꽃 아치.*빵 모양 벤치/); assert.match(ZONE_STAGES.park.stages[2].hint, /우유병 분수/); assert.match(ZONE_STAGES.shops.stages[2].hint, /딸기잼 병 화분/);
  assert.match(ZONE_STAGES.homes.stages[1].hint, /이웃 우체통.*고양이 귀 우체국 간판/); assert.match(ZONE_STAGES.plaza.stages[2].hint, /풍선 수레.*고양이 귀 마을 게시판/);
  // 문턱: 가구 8/9 · 놀이 4/5 · 손님 599/600 · 쓰다듬기 9/10 · 포토카드 4/5
  const S = late(), many = (k, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${k}${i}`, true]));
  for (const [n, has] of [[8, false], [9, true]]) { S.decor = many('d', n); assert.equal(zoneProps(S, 'front').includes('front_bread_bench'), has, `가구 ${n}`); }
  for (const [n, has] of [[4, false], [5, true]]) { S.mini.plays = n; assert.equal(zoneProps(S, 'park').includes('park_milk_fountain'), has, `놀이 ${n}`); }
  for (const [n, has] of [[599, false], [600, true]]) { S.stats.visits = n; assert.equal(zoneProps(S, 'shops').includes('shops_jam_planter'), has, `손님 ${n}`); }
  for (const [n, has] of [[9, false], [10, true]]) { S.stats.pets = n; assert.equal(zoneProps(S, 'homes').includes('homes_post_sign'), has, `쓰다듬기 ${n}`); }
  for (const [n, has] of [[4, false], [5, true]]) { S.cards = many('c', n); assert.equal(zoneProps(S, 'plaza').includes('plaza_notice_board'), has, `포토카드 ${n}`); }
  // 연못(물) · 전구 줄(공중)과 떨어진다 — 자리 찾기가 안 보는 것
  const POND = [-13.5 - 3.9, 15.5 - 2.9, -13.5 + 3.9, 15.5 + 2.9], L = TOWN_PROPS.shops_lights;
  assert.ok(!overlap(footBox(TOWN_PROPS.park_milk_fountain, 0.5), POND), '우유병 분수는 연못과 0.5 이상');
  assert.ok(!overlap(footBox(TOWN_PROPS.park_milk_fountain, 0.5), footBox(TOWN_PROPS.park_croissant_swing)), '우유병 분수는 그네와 0.5 이상');
  assert.ok(!overlap(footBox(TOWN_PROPS.shops_jam_planter, 0.5), footBox({ ...L, foot: L.fit })), '딸기잼 병 화분은 전구 줄 아래가 아니다');
  // 글자 있는 간판 반입 금지: 우체국 간판은 rev 1(글자 오류) 탈락 기록 + 글자 없는 rev 2 검수 통과 기록이 있어야 ready
  assert.match(M.recheck.homes_post_sign.was[0], /ONE PI9E/); assert.equal(M.recheck.homes_post_sign.rev, 2);
  assert.match(M.recheck.homes_post_sign.passed, /글자 · 숫자 · 로고 없음/);
  for (const id of IDS) {
    const p = TOWN_PROPS[id];
    assert.ok(M.ready.includes(id) && TOWN_RECIPES.includes(id), `${id}: ready · 코드 도형 폴백`);
    assert.match(M._intake[id], /12-14 정기 체크 반입.*바이트 그대로.*시각 검수.*합격/, `${id}: 반입 · 검수 기록`);
    assert.ok(p.mount === 'ground' && !p.gap && !p.walkThrough, `${id}: 걸어 지나가지 않는 땅 소품`);
    // GLB 가 자리 상자를 두 변 이상 95% 이상 채운다 · 바닥 가운데가 원점
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    assert.ok(Math.abs(a.min[1]) < 1e-3 && Math.abs(a.min[0] + a.max[0]) < 0.01 && Math.abs(a.min[2] + a.max[2]) < 0.01, `${id}: 바닥 가운데가 원점`);
  }
});

test('12-14 정기 체크 후속: Drive 파일명 그대로 반입 기록 · 우유병 분수 색 보정(grade, 파일은 그대로) · Tripo 신규 3종 예약(크루아상 아치 · 치즈 조각 화단 · 프레첼 울타리)', () => {
  const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  // 사람이 Drive 'cheese-cat tripo' 에 올린 파일명(브라우저 다운로드 이름) 그대로 _intake 에 — 어느 파일을 받았는지 거꾸로 찾을 수 있게
  const DRIVE = {
    park_milk_fountain: ['browser-download-20261213T204407.963821303Z-6-milk_bottle_fountain_3d_model.glb', 5734],
    front_bread_bench: ['browser-download-20261213T204459.982974358Z-7-bread_loaf_bench_prop.glb', 5660],
    homes_post_sign: ['browser-download-20261213T204222.075732304Z-4-cute_cat-ear_post_office_sign_3d_model.glb', 3743],
    shops_jam_planter: ['browser-download-20261213T204120.870348433Z-3-strawberry_jam_jar_planter_3d_model.glb', 4064],
    plaza_notice_board: ['browser-download-20261213T204317.696479250Z-5-cat-ear_village_bulletin_board_3d_model.glb', 4465],
  };
  for (const [id, [file, faces]] of Object.entries(DRIVE)) {
    assert.ok(M._intake[id].includes(file), `${id}: Drive 파일명 ${file}`);
    assert.ok(M._intake[id].includes(`Tripo 표시 ${faces.toLocaleString('en-US')}면`), `${id}: Tripo 면 수 ${faces}`);
    assert.ok(TOWN_PROPS[id] && M.ready.includes(id), `${id}: 이미 반입(다시 받지 않음)`);
    // Tripo 표시 면(쿼드 섞임) × 2 안 = 전달받은 그 판
    const tris = inspectGLB(path.join(ROOT, 'www/assets/models', townPropFile(id)), { slot: `town_${id}` }).info.tris;
    assert.ok(tris > faces && tris <= faces * 2, `${id}: 삼각형 ${tris} ≤ 면 ${faces} × 2`);
  }
  assert.match(M._upload, /다시 올림/);
  // 색 보정: 우유병 분수 + 12-14 정기 체크 지면 장식 3종(들풀 꽃 패치 · 자갈 돌길 조각 · 둥근 꽃밭 — 마을 잔디 · 큰길 색에 맞춤) + 정원 풍경 3차 5종(풀 언덕 · 라벤더 · 석등 · 연못 · 새 물그릇) + 4차 9종 · 값은 범위 안 · 보정 기록
  assert.deepEqual(Object.keys(M.grade), ['park_milk_fountain', 'ground_meadow', 'ground_cobblestone', 'ground_flower_bed', 'ground_stepping_stone', 'ground_dirt_path', 'ground_clover', 'ground_grass_tuft',
    'ground_hill_mound', 'ground_lavender', 'ground_stone_lantern', 'ground_lily_pond', 'ground_bird_bath',
    'ground_mossy_path', 'ground_cobble_square', 'ground_shade_tree', 'ground_cherry_tree', 'ground_rose_bush', 'ground_flower_hedge', 'ground_clover_round', 'front_bench', 'lot_planters', 'ground_pine_trees',
    'ground_garden_fence', 'ground_garden_lantern', 'ground_lavender_stalks', 'ground_beehive', 'ground_strawberry', 'ground_mailbox', 'ground_blossom_tree', 'ground_clay_oven'], '+ 정원 풍경 4차 9종(주황 돌 · 짙은 돌 · 짙은 잎 · 형광 연두 받침) + 5차 소나무(청록 잎) + 6차 5종(13:39 울타리 노랑 · 정원 돌등 거친 돌 · 13:50 라벤더 꽃 채도 · 14:13 벌통 · 14:22 딸기 탈채도) + 7차 우체통(14:38 빨강 탈채도)');
  for (const [id, g] of Object.entries(M.grade)) {
    assert.ok(M.ready.includes(id), `${id}: 반입한 GLB 만 보정`);
    assert.equal(townGradeCheck(g), null, `${id}: 보정 값이 범위 안`);
  }
  assert.match(M._intake.park_milk_fountain, /색 보정.*채도 평균 0\.16.*grade.*바이트 그대로/);
  // 보정 계산: 거의 회색인 분수 돌(실제 텍스처 대표색)은 크림빛으로 밝아지고 · 주황 크로와상 · 검정은 색 계열이 그대로 · 옅은 하늘색 물방울은 우유빛 흰색
  const g = M.grade.park_milk_fountain;
  const hsv = ([r, gg, b]) => { const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn; const h = d === 0 ? 0 : mx === r ? ((gg - b) / d + 6) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4; return [h * 60, mx ? d / mx : 0, mx / 255]; };
  const px = new Uint8ClampedArray([182, 176, 170, 255, 228, 140, 52, 255, 20, 20, 24, 255, 190, 225, 240, 255]);
  const before = [0, 1, 2, 3].map((i) => hsv(px.slice(i * 4, i * 4 + 3)));
  townGradePixels(px, g);
  const after = [0, 1, 2, 3].map((i) => hsv(px.slice(i * 4, i * 4 + 3)));
  assert.ok(after[0][1] > before[0][1] * 1.5 && after[0][2] > before[0][2], `돌 회색 → 크림빛(채도 ${before[0][1].toFixed(2)} → ${after[0][1].toFixed(2)} · 밝기 ${before[0][2].toFixed(2)} → ${after[0][2].toFixed(2)})`);
  assert.ok(after[0][0] >= 25 && after[0][0] <= 50, `돌은 크림 · 버터 색 계열(색상 ${after[0][0].toFixed(0)}°)`);
  assert.ok(Math.abs(after[1][0] - before[1][0]) < 10, '크로와상 주황은 같은 색 계열');
  assert.ok(after[2][2] < 0.15, '검정은 검정으로');
  assert.ok(after[3][1] <= 0.2 && after[3][2] >= 0.9, `아주 옅은 하늘색 물방울은 밝은 우유빛 흰색으로(채도 ${after[3][1].toFixed(2)} · 밝기 ${after[3][2].toFixed(2)})`);
  assert.ok(after[1][1] < 0.95, `크로와상 주황은 채도 1 로 뭉개지지 않는다(${after[1][1].toFixed(2)})`);
  assert.equal(px[3], 255, '알파는 그대로');
  // 잘못된 값은 보정 안 함(로더가 경고 한 줄 후 받은 색 그대로)
  for (const bad of [{ saturation: 3 }, { tint: [1, 1] }, { gama: 1 }, [], null]) assert.ok(townGradeCheck(bad), `${JSON.stringify(bad)} → 보정 안 함`);
  // 그때 예약한 Tripo 신규 3종(크루아상 아치 · 치즈 조각 화단 · 프레첼 울타리)은 정기 체크 2차에 Drive 로 와서 반입했다(아래 테스트). 예약 기록은 남는다
  for (const id of ['farm_croissant_arch', 'farm_cheese_bed', 'farm_pretzel_fence']) assert.ok(TOWN_PROPS[id] && M.ready.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 예약 → 반입`);
  assert.ok(!TOWN_PROP_RESERVED.lot_croissant_arch && !TOWN_PROPS.lot_croissant_arch, '별관 예약 이름(lot_croissant_arch)은 농장으로 옮기며 바꿨다');
  assert.match(M._pending.tripo_texture, /12-14 정기 체크 후속: Tripo 신규 3종\(크루아상 아치 · 치즈 조각 화단 · 프레첼 울타리\) 생성 중\(크레딧 12,801\).*예약 슬롯/);
});

// ───────── 마을 실물(e8c4f24 + merge-checklist 6.4) × 성장 ─────────
/** 가게 단계 lv, 다른 구역은 모두 k 단계 */
function grown(lv, k) {
  const S = late(); S.shopLv = lv;
  for (const id of TOWN_ZONE_IDS) {
    const { metric, stages } = ZONE_STAGES[id], v = stages[Math.min(k, stages.length - 1)].need;
    if (metric === 'shopLv') continue;
    if (metric === 'visits') S.stats.visits = v; else if (metric === 'pets') S.stats.pets = v; else if (metric === 'pantry') S.stations.pantry = v;
    else if (metric === 'plays') S.mini.plays = v; else S[metric] = Object.fromEntries(Array.from({ length: v }, (_, i) => [`${metric}${i}`, true]));
  }
  return S;
}
/** 소품이 차지하는 3D 상자들 [x0, z0, x1, z1, y0, y1] (선언한 자리 = GLB 가 채울 수 있는 최대). gap 은 양쪽 조각 + 아치는 머리 위(1.8~) */
function envelope(p) {
  const y0 = p.mount === 'wall' || p.mount === 'air' ? p.y : 0, y1 = y0 + p.h, q = { ...p, foot: p.foot || p.fit };
  if (!p.gap) return [[...footBox(q), y0, y1]];
  const half = (q.foot[0] - p.gap) / 2, off = p.gap / 2 + half / 2;
  const out = [-1, 1].map((s) => [...footBox({ ...q, at: [p.at[0] + s * off, p.at[1]], foot: [half, q.foot[1]] }), y0, y1]);
  if (p.walkThrough) out.push([...footBox(q), 1.8, y1]);
  return out;
}
const ov3 = (a, b, tol = 0.01) => a[0] + tol < b[2] && b[0] + tol < a[2] && a[1] + tol < b[3] && b[1] + tol < a[3] && a[4] + tol < b[5] && b[4] + tol < a[5];
const inRect = (b, [x0, z0, x1, z1]) => b[0] >= x0 && b[2] <= x1 && b[1] >= z0 && b[3] <= z1;

test('Tripo 12-14 07:20 반입: 치즈 베이커리 키오스크(정류장 2단계) · 도넛 파라솔 테이블(광장 3단계) · 발바닥 징검다리 다리(공원 3단계, 연못 끝을 건넘) — 성장 연동 · 실물 비율', () => {
  const stageOf = (id) => ZONE_STAGES[TOWN_PROPS[id].zone].stages.findIndex((st) => st.props?.includes(id));
  // 같은 단계 소품과 짝 · 힌트가 약속한다
  assert.equal(stageOf('station_bakery_kiosk'), 2); assert.equal(stageOf('station_bakery_kiosk'), stageOf('station_clock'), '키오스크 = 고양이 시계탑과 같은 단계(알바생 3명)');
  assert.equal(stageOf('plaza_donut_parasol'), 3); assert.equal(stageOf('plaza_donut_parasol'), stageOf('plaza_flower_clock'), '도넛 파라솔 = 꽃시계와 같은 단계(포토카드 8장)');
  assert.equal(stageOf('park_paw_bridge'), 3); assert.equal(stageOf('park_paw_bridge'), stageOf('park_croissant_swing'), '징검다리 다리 = 시소 · 크로와상 그네와 같은 단계(놀이 15번)');
  assert.match(ZONE_STAGES.station.stages[2].hint, /고양이 시계탑.*치즈 베이커리 키오스크/); assert.match(ZONE_STAGES.plaza.stages[3].hint, /꽃시계.*도넛 파라솔 테이블/); assert.match(ZONE_STAGES.park.stages[3].hint, /연못 끝에 발바닥 징검다리 다리/);
  // 문턱: 알바생 2/3 · 포토카드 7/8 · 놀이 14/15
  const S = late(), many = (k, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${k}${i}`, 1]));
  for (const [n, has] of [[2, false], [3, true]]) { S.helpers = many('h', n); assert.equal(zoneProps(S, 'station').includes('station_bakery_kiosk'), has, `알바생 ${n}`); }
  for (const [n, has] of [[7, false], [8, true]]) { S.cards = many('c', n); assert.equal(zoneProps(S, 'plaza').includes('plaza_donut_parasol'), has, `포토카드 ${n}`); }
  for (const [n, has] of [[14, false], [15, true]]) { S.mini.plays = n; assert.equal(zoneProps(S, 'park').includes('park_paw_bridge'), has, `놀이 ${n}`); }
  // 다리는 연못(둘레돌 타원 3.9 × 2.9 · 물 3.6 × 2.6, 가운데 (-13.5, 15.5))을 건넌다: 양 끝은 둘레돌 위 · 밖, 가운데는 물 위, 남쪽 끝은 동쪽으로 돌려 카메라 쪽 나무 갓을 피한다
  const B = TOWN_PROPS.park_paw_bridge, ring = ([x, z]) => ((x + 13.5) / 3.9) ** 2 + ((z - 15.5) / 2.9) ** 2, water = ([x, z]) => ((x + 13.5) / 3.6) ** 2 + ((z - 15.5) / 2.6) ** 2;
  const dir = [Math.sin(B.rot), Math.cos(B.rot)], end = (s) => [B.at[0] + s * dir[0] * B.foot[1] / 2, B.at[1] + s * dir[1] * B.foot[1] / 2];
  assert.equal(B.mount, 'water'); assert.ok(ring(end(1)) >= 1 && ring(end(-1)) >= 1, `양 끝이 둘레돌 위 · 밖 (${ring(end(1)).toFixed(2)} · ${ring(end(-1)).toFixed(2)})`);
  assert.ok(ring(end(1)) < 1.4 && ring(end(-1)) < 1.4, '끝이 땅 위로 멀리 나가지 않는다'); assert.ok(water(B.at) < 1, '가운데는 물 위'); assert.ok(end(1)[0] > B.at[0], '남쪽 끝이 동쪽으로');
  assert.ok(!overlap(footBox(B, 0.15), footBox(TOWN_PROPS.park_duck_boat, 0.15)) && !overlap(footBox(B, 0.15), footBox(TOWN_PROPS.park_paw_stones, 0.15)), '오리배 · 디딤돌과 안 겹침');
  assert.ok(water(TOWN_PROPS.park_duck_boat.at) < 0.8, '오리배는 여전히 물 위');
  for (const id of ['station_bakery_kiosk', 'plaza_donut_parasol', 'park_paw_bridge']) {
    const p = TOWN_PROPS[id];
    assert.ok(!p.gap && !p.walkThrough, `${id}: 걸어 지나가지 않는다(다리도 장식)`);
    assert.ok(!TOWN_PROP_RESERVED[id], `${id}: 예약 슬롯에서 옮겼다`);
    // GLB 가 자리 상자를 두 변 이상 95% 이상 채운다 · 바닥 가운데가 원점
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    assert.ok(Math.abs(a.min[1]) < 1e-3 && Math.abs(a.min[0] + a.max[0]) < 0.01 && Math.abs(a.min[2] + a.max[2]) < 0.01, `${id}: 바닥 가운데가 원점`);
  }
});

test('Tripo 12-14 07:27 대기열 6종 · 2차 대기열 6종 반입: 구역마다 같은 단계 소품과 짝 · 힌트 약속 · 문턱 직전엔 없고 문턱에서 생김 · 실물 비율 그대로 자리 상자 · 걸어 지나가지 않음', () => {
  const stageOf = (id) => ZONE_STAGES[TOWN_PROPS[id].zone].stages.findIndex((st) => st.props?.includes(id));
  // [구역, 단계, 같은 단계 짝, 힌트, 문턱 지표, 문턱]
  const PLAN = {
    homes_muffin_mailbox: ['homes', 1, 'homes_mailboxes', /골목 입구에 블루베리 머핀 우체통/, 'pets', 10],
    homes_teapot_gazebo: ['homes', 2, 'homes_cat_well', /골목 남쪽 끝에 찻주전자 정자/, 'pets', 50],
    homes_butter_gazebo: ['homes', 3, 'homes_cat_gate', /골목 남쪽 끝에 버터 정자/, 'pets', 150],
    homes_cupcake_topiary: ['homes', 3, 'homes_clothesline', /동쪽 끝 정원에 컵케이크 토피어리/, 'pets', 150],
    plaza_waffle_bench: ['plaza', 1, 'plaza_flowerbeds', /광장 안쪽에 와플 울타리 벤치/, 'cards', 2],
    plaza_pancake_stage: ['plaza', 2, 'plaza_notice_board', /광장 안쪽에 팬케이크 무대/, 'cards', 5],
    farm_honey_beehive: ['farm', 1, 'farm_flour_sacks', /농장 앞 길가에 꿀단지 벌통/, 'pantry', 3],
    farm_cheese_windmill: ['farm', 3, 'farm_croissant_arch', /농장 안쪽에 치즈 바퀴 풍차/, 'pantry', 10],
    shops_pretzel_gate: ['shops', 3, 'shops_lights', /상점가 동쪽 끝에 프레첼 아치 문/, 'visits', 1500],
    park_roll_cake_swing: ['park', 1, 'park_sandbox', /공원 동쪽에 롤케이크 그네/, 'plays', 1],
    park_strawberry_fountain: ['park', 2, 'park_milk_fountain', /공원 북동쪽에 딸기 케이크 분수/, 'plays', 5],
    park_cinnamon_lookout: ['park', 3, 'park_paw_bridge', /공원 남동쪽 끝에 시나몬 롤 전망대/, 'plays', 15],
  };
  assert.deepEqual(Object.keys(PLAN).sort(), [...NEW12].sort());
  const set = { pets: (S, n) => { S.stats = { ...S.stats, pets: n }; }, cards: (S, n) => { S.cards = Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, 1])); },
    pantry: (S, n) => { S.stations = { ...S.stations, pantry: n }; }, visits: (S, n) => { S.stats = { ...S.stats, visits: n }; }, plays: (S, n) => { S.mini = { ...S.mini, plays: n }; } };
  for (const [id, [zone, st, mate, hint, metric, need]] of Object.entries(PLAN)) {
    const p = TOWN_PROPS[id];
    assert.equal(p.zone, zone, `${id}: ${zone}`); assert.equal(stageOf(id), st, `${id}: ${zone} ${st}단계`); assert.equal(stageOf(mate), st, `${id}: ${mate} 와 같은 단계`);
    assert.equal(ZONE_STAGES[zone].metric, metric); assert.equal(ZONE_STAGES[zone].stages[st].need, need, '문턱은 그대로(소품만 더함)');
    assert.match(ZONE_STAGES[zone].stages[st].hint, hint, `${id}: 힌트`);
    const S = late();
    set[metric](S, need - 1); assert.ok(!zoneProps(S, zone).includes(id), `${id}: ${metric} ${need - 1} 에는 없다`);
    set[metric](S, need); assert.ok(zoneProps(S, zone).includes(id), `${id}: ${metric} ${need} 에 생긴다`);
    assert.ok(p.mount === 'ground' && !p.gap && !p.walkThrough, `${id}: 땅 소품 · 걸어 지나가지 않는다(정자 · 무대 · 아치 문도 장식)`);
    assert.ok(!TOWN_PROP_RESERVED[id] && TOWN_RECIPES.includes(id), `${id}: 예약에서 옮김 · 코드 도형 폴백`);
    // GLB 가 자리 상자를 두 변 이상 95% 이상 채운다(실물 비율 그대로) · 바닥 가운데가 원점
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    assert.ok(Math.abs(a.min[1]) < 0.01 && Math.abs(a.min[0] + a.max[0]) < 0.02 && Math.abs(a.min[2] + a.max[2]) < 0.02, `${id}: 바닥 가운데가 원점 (${a.min.map((v) => v.toFixed(3))} ~ ${a.max.map((v) => v.toFixed(3))})`);
  }
  // 예약 자리에서 바꾼 것: 버터 정자는 공원 → 이웃 마을(공원은 연못 밖 2 m 빈자리 없음), 치즈 바퀴 풍차는 실물 비율 그대로 1.74 높이(1.72 × 1.8 · 2.4 판의 0.73 배)
  assert.ok(!TOWN_PROPS.park_butter_gazebo && TOWN_PROPS.homes_butter_gazebo);
  assert.ok(Math.abs(TOWN_PROPS.farm_cheese_windmill.h / 2.4 - 0.725) < 0.01);
});

test('Tripo 12-14 08:16 대기열 4종 반입(마카롱 가로등 · 크루아상 버스정류장 · 바게트 이정표 · 롤케이크 터널): 구역마다 같은 단계 소품과 짝 · 힌트 · 문턱 직전/직후 · 땅 소품 · GLB 가 상자를 채움', () => {
  const stageOf = (id) => { for (const z of Object.values(ZONE_STAGES)) { const i = z.stages.findIndex((st) => st.props?.includes(id)); if (i >= 0) return i; } return -1; };
  const PLAN = {
    plaza_macaron_lamp: ['plaza', 1, 'plaza_waffle_bench', /광장 남쪽 입구에 마카롱 가로등/, 'cards', 2],
    homes_croissant_stop: ['homes', 2, 'homes_teapot_gazebo', /큰길가에 크루아상 버스정류장/, 'pets', 50],
    shops_baguette_sign: ['shops', 2, 'shops_jam_planter', /상점가 서쪽 입구에 바게트 이정표/, 'visits', 600],
    park_roll_tunnel: ['park', 2, 'park_strawberry_fountain', /서쪽 끝에 롤케이크 터널/, 'plays', 5],
  };
  assert.deepEqual(Object.keys(PLAN).sort(), [...NEW4A].sort());
  const set = { pets: (S, n) => { S.stats = { ...S.stats, pets: n }; }, cards: (S, n) => { S.cards = Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, 1])); },
    visits: (S, n) => { S.stats = { ...S.stats, visits: n }; }, plays: (S, n) => { S.mini = { ...S.mini, plays: n }; } };
  for (const [id, [zone, st, mate, hint, metric, need]] of Object.entries(PLAN)) {
    const p = TOWN_PROPS[id];
    assert.equal(p.zone, zone, `${id}: ${zone}`); assert.equal(stageOf(id), st, `${id}: ${zone} ${st}단계`); assert.equal(stageOf(mate), st, `${id}: ${mate} 와 같은 단계`);
    assert.equal(ZONE_STAGES[zone].metric, metric); assert.equal(ZONE_STAGES[zone].stages[st].need, need, '문턱은 그대로(소품만 더함)');
    assert.match(ZONE_STAGES[zone].stages[st].hint, hint, `${id}: 힌트`);
    const S = late();
    set[metric](S, need - 1); assert.ok(!zoneProps(S, zone).includes(id), `${id}: ${metric} ${need - 1} 에는 없다`);
    set[metric](S, need); assert.ok(zoneProps(S, zone).includes(id), `${id}: ${metric} ${need} 에 생긴다`);
    assert.ok(p.mount === 'ground' && !p.gap && !p.walkThrough, `${id}: 땅 소품 · 걸어 지나가지 않는다(터널도 양 끝이 막힌 놀이 소품)`);
    assert.ok(!TOWN_PROP_RESERVED[id] && TOWN_RECIPES.includes(id), `${id}: 코드 도형 폴백`);
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    assert.ok(Math.abs(a.min[1]) < 0.01 && Math.abs(a.min[0] + a.max[0]) < 0.02 && Math.abs(a.min[2] + a.max[2]) < 0.02, `${id}: 바닥 가운데가 원점`);
  }
  // 크루아상 버스정류장은 정류장 구역의 고양이 귀 버스정류장과 다른 소품(이웃 마을 큰길가) — 같은 구역에 정류장 둘을 두지 않는다
  assert.equal(TOWN_PROPS.station_bus_stop.zone, 'station'); assert.equal(TOWN_PROPS.homes_croissant_stop.zone, 'homes');
});

test('Tripo 12-14 08:29 대기열 4종 반입(쿠키 시계탑 · 우유병 급수탑 · 치즈 웨지 미끄럼틀 · 딸기잼 병 온실): 구역마다 같은 단계 소품과 짝 · 힌트 · 문턱 직전/직후 · 땅 소품 · GLB 가 상자를 채움', () => {
  const stageOf = (id) => { for (const z of Object.values(ZONE_STAGES)) { const i = z.stages.findIndex((st) => st.props?.includes(id)); if (i >= 0) return i; } return -1; };
  const PLAN = {
    homes_cookie_clock: ['homes', 1, 'homes_muffin_mailbox', /큰길가 동쪽 끝에 쿠키 시계탑/, 'pets', 10],
    homes_milk_tower: ['homes', 3, 'homes_butter_gazebo', /골목 서쪽 끝에 우유병 급수탑/, 'pets', 150],
    park_cheese_slide: ['park', 1, 'park_sandbox', /공원 남쪽에 치즈 웨지 미끄럼틀/, 'plays', 1],
    park_jam_greenhouse: ['park', 2, 'park_strawberry_fountain', /북동쪽 모퉁이에 딸기잼 병 온실/, 'plays', 5],
  };
  assert.deepEqual(Object.keys(PLAN).sort(), [...NEW4B].sort());
  const set = { pets: (S, n) => { S.stats = { ...S.stats, pets: n }; }, plays: (S, n) => { S.mini = { ...S.mini, plays: n }; } };
  for (const [id, [zone, st, mate, hint, metric, need]] of Object.entries(PLAN)) {
    const p = TOWN_PROPS[id];
    assert.equal(p.zone, zone, `${id}: ${zone}`); assert.equal(stageOf(id), st, `${id}: ${zone} ${st}단계`); assert.equal(stageOf(mate), st, `${id}: ${mate} 와 같은 단계`);
    assert.equal(ZONE_STAGES[zone].metric, metric); assert.equal(ZONE_STAGES[zone].stages[st].need, need, '문턱은 그대로(소품만 더함)');
    assert.match(ZONE_STAGES[zone].stages[st].hint, hint, `${id}: 힌트`);
    const S = late();
    set[metric](S, need - 1); assert.ok(!zoneProps(S, zone).includes(id), `${id}: ${metric} ${need - 1} 에는 없다`);
    set[metric](S, need); assert.ok(zoneProps(S, zone).includes(id), `${id}: ${metric} ${need} 에 생긴다`);
    assert.ok(p.mount === 'ground' && !p.gap && !p.walkThrough, `${id}: 땅 소품 · 걸어 지나가지 않는다`);
    assert.ok(!TOWN_PROP_RESERVED[id] && TOWN_RECIPES.includes(id), `${id}: 코드 도형 폴백`);
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    assert.ok(Math.abs(a.min[1]) < 0.01 && Math.abs(a.min[0] + a.max[0]) < 0.02 && Math.abs(a.min[2] + a.max[2]) < 0.02, `${id}: 바닥 가운데가 원점`);
  }
  // 미끄럼틀은 긴 쪽이 앞뒤(z)인 GLB 를 90° 돌려 치즈 구멍 옆판이 카메라 쪽을 본다
  assert.equal(TOWN_PROPS.park_cheese_slide.rot, Math.PI / 2); assert.ok(TOWN_PROPS.park_cheese_slide.foot[1] > TOWN_PROPS.park_cheese_slide.foot[0]);
  // 비슷한 이름의 기존 소품과 다른 자리: 정류장 고양이 시계탑 · 농장 딸기 온실
  assert.equal(TOWN_PROPS.station_clock.zone, 'station'); assert.equal(TOWN_PROPS.farm_greenhouse.zone, 'farm');
  assert.notEqual(TOWN_PROPS.homes_cookie_clock.name, TOWN_PROPS.station_clock.name); assert.notEqual(TOWN_PROPS.park_jam_greenhouse.name, TOWN_PROPS.farm_greenhouse.name);
});

test('Tripo 12-14 08:56 배치 반입(진저브레드 풍차 · 컵케이크 열기구): 이웃 마을 같은 단계 소품과 짝 · 힌트 · 문턱 직전/직후 · 땅 소품 · GLB 가 상자를 채움 · 프레첼 아치 문 중복 보류', () => {
  const stageOf = (id) => { for (const z of Object.values(ZONE_STAGES)) { const i = z.stages.findIndex((st) => st.props?.includes(id)); if (i >= 0) return i; } return -1; };
  const PLAN = {
    homes_cupcake_balloon: ['homes', 1, 'homes_cookie_clock', /쿠키 시계탑이 서고 서쪽 끝에 컵케이크 열기구/, 'pets', 10],
    homes_gingerbread_windmill: ['homes', 3, 'homes_milk_tower', /우유병 급수탑과 진저브레드 풍차/, 'pets', 150],
  };
  assert.deepEqual(Object.keys(PLAN).sort(), [...NEW2E].sort());
  for (const [id, [zone, st, mate, hint, metric, need]] of Object.entries(PLAN)) {
    const p = TOWN_PROPS[id];
    assert.equal(p.zone, zone, `${id}: ${zone}`); assert.equal(stageOf(id), st, `${id}: ${zone} ${st}단계`); assert.equal(stageOf(mate), st, `${id}: ${mate} 와 같은 단계`);
    assert.equal(ZONE_STAGES[zone].metric, metric); assert.equal(ZONE_STAGES[zone].stages[st].need, need, '문턱은 그대로(소품만 더함)');
    assert.match(ZONE_STAGES[zone].stages[st].hint, hint, `${id}: 힌트`);
    const S = late();
    S.stats = { ...S.stats, pets: need - 1 }; assert.ok(!zoneProps(S, zone).includes(id), `${id}: ${metric} ${need - 1} 에는 없다`);
    S.stats = { ...S.stats, pets: need }; assert.ok(zoneProps(S, zone).includes(id), `${id}: ${metric} ${need} 에 생긴다`);
    assert.ok(p.mount === 'ground' && !p.gap && !p.walkThrough && p.rot === 0, `${id}: 땅 소품 · 걸어 지나가지 않는다 · 돌리지 않음`);
    assert.ok(!TOWN_PROP_RESERVED[id] && TOWN_RECIPES.includes(id), `${id}: 코드 도형 폴백`);
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    assert.ok(Math.abs(a.min[1]) < 0.01 && Math.abs(a.min[0] + a.max[0]) < 0.02 && Math.abs(a.min[2] + a.max[2]) < 0.02, `${id}: 바닥 가운데가 원점`);
  }
  // 비슷한 이름의 기존 소품과 다른 이름: 농장 치즈 바퀴 풍차 · 광장 풍선 수레 · 이웃 컵케이크 토피어리
  assert.notEqual(TOWN_PROPS.homes_gingerbread_windmill.name, TOWN_PROPS.farm_cheese_windmill.name); assert.notEqual(TOWN_PROPS.homes_gingerbread_windmill.zone, TOWN_PROPS.farm_cheese_windmill.zone);
  for (const j of ['plaza_balloon_cart', 'homes_cupcake_topiary']) assert.notEqual(TOWN_PROPS.homes_cupcake_balloon.name, TOWN_PROPS[j].name);
  // 열기구는 바구니가 땅에 닿은 키 큰 소품(높이 > 폭) — 화면 가림은 아래 가림 검사(NEW2E)가 본다
  assert.ok(TOWN_PROPS.homes_cupcake_balloon.h > TOWN_PROPS.homes_cupcake_balloon.foot[0] * 1.4);
  // 프레첼 아치 문(08:56): 기존 상점가 프레첼 아치 문과 같은 소품이라 들이지 않는다 — 소품 · 예약 · 자리 없음
  assert.deepEqual(Object.keys(TOWN_PROPS).filter((id) => /pretzel/.test(id)).sort(), ['farm_pretzel_fence', 'shops_pretzel_gate']);
  assert.ok(!Object.keys(TOWN_PROP_RESERVED).some((id) => /pretzel/.test(id)));
});

test('Tripo 12-14 정기 체크 반입(딸기 쇼트케이크 오두막 · 레몬 타르트 배): 같은 단계 소품과 짝 · 힌트 · 문턱 직전/직후 · GLB 가 상자를 채움 · 배는 연못 물 위(오리배 · 다리 · 연잎과 띄움)', () => {
  const stageOf = (id) => { for (const z of Object.values(ZONE_STAGES)) { const i = z.stages.findIndex((st) => st.props?.includes(id)); if (i >= 0) return i; } return -1; };
  const PLAN = {
    homes_shortcake_cottage: ['homes', 3, 'homes_cupcake_topiary', /컵케이크 토피어리와 딸기 쇼트케이크 오두막/, 'pets', 150, 'ground'],
    park_lemon_boat: ['park', 3, 'park_paw_bridge', /연못 서쪽에 레몬 타르트 배/, 'plays', 15, 'water'],
  };
  assert.deepEqual(Object.keys(PLAN).sort(), [...NEW2F].sort());
  for (const [id, [zone, st, mate, hint, metric, need, mount]] of Object.entries(PLAN)) {
    const p = TOWN_PROPS[id], key = metric === 'pets' ? 'stats' : 'mini', field = metric === 'pets' ? 'pets' : 'plays';
    assert.equal(p.zone, zone, `${id}: ${zone}`); assert.equal(stageOf(id), st, `${id}: ${zone} ${st}단계`); assert.equal(stageOf(mate), st, `${id}: ${mate} 와 같은 단계`);
    assert.equal(ZONE_STAGES[zone].metric, metric); assert.equal(ZONE_STAGES[zone].stages[st].need, need, '문턱은 그대로(소품만 더함)');
    assert.match(ZONE_STAGES[zone].stages[st].hint, hint, `${id}: 힌트`);
    const S = late();
    S[key] = { ...S[key], [field]: need - 1 }; assert.ok(!zoneProps(S, zone).includes(id), `${id}: ${metric} ${need - 1} 에는 없다`);
    S[key] = { ...S[key], [field]: need }; assert.ok(zoneProps(S, zone).includes(id), `${id}: ${metric} ${need} 에 생긴다`);
    assert.ok(p.mount === mount && !p.gap && !p.walkThrough, `${id}: ${mount} 소품 · 걸어 지나가지 않는다`);
    assert.ok(!TOWN_PROP_RESERVED[id] && TOWN_RECIPES.includes(id), `${id}: 코드 도형 폴백`);
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
  }
  // 비슷한 이름의 기존 소품과 다른 이름: 이웃 꿀단지 오두막 · 컵케이크 토피어리, 공원 오리배
  for (const j of ['homes_honey_house', 'homes_cupcake_topiary']) assert.notEqual(TOWN_PROPS.homes_shortcake_cottage.name, TOWN_PROPS[j].name);
  assert.notEqual(TOWN_PROPS.park_lemon_boat.name, TOWN_PROPS.park_duck_boat.name);
  // 레몬 타르트 배: 돌린 바닥(직사각형 — 실제 배 몸통은 그 안의 타원이라 보수적) 네 모서리가 물(타원 3.6 × 2.6) 안, 오리배 · 징검다리 다리와 안 겹치고,
  // 연잎 가장자리와 0.25 넘게 띄움. 돌림은 three.js rotation.y 그대로(로컬 (u, v) → 월드 (u cos + v sin, −u sin + v cos))
  const B = TOWN_PROPS.park_lemon_boat, water = ([x, z]) => ((x + 13.5) / 3.6) ** 2 + ((z - 15.5) / 2.6) ** 2;
  {
    const c = Math.cos(B.rot), sn = Math.sin(B.rot), [hw, hd] = [B.foot[0] / 2, B.foot[1] / 2];
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [B.at[0] + u * c + v * sn, B.at[1] - u * sn + v * c]);
    for (const q of corners) assert.ok(water(q) < 1, `배 모서리 ${q.map((v) => v.toFixed(2))} 가 물 안 (${water(q).toFixed(2)})`);
    for (const [px, pz] of LILY_PADS) {
      const dx = px - B.at[0], dz = pz - B.at[1], u = dx * c - dz * sn, v = dx * sn + dz * c; // 배 바닥 좌표로
      const gap = Math.hypot(Math.max(Math.abs(u) - hw, 0), Math.max(Math.abs(v) - hd, 0)) - LILY_R;
      assert.ok(gap > 0.25, `연잎 (${px}, ${pz}) 과 ${gap.toFixed(2)} 띄움`);
    }
  }
  for (const j of ['park_duck_boat', 'park_paw_bridge', 'park_paw_stones']) assert.ok(!overlap(footBox(B, 0.15), footBox(TOWN_PROPS[j], 0.15)), `레몬 타르트 배 ↔ ${j} 안 겹침`);
  assert.ok(Math.hypot(B.at[0] - TOWN_PROPS.park_duck_boat.at[0], B.at[1] - TOWN_PROPS.park_duck_boat.at[1]) > 1.8, '오리배와 떨어져 떠 있음');
});

test('Tripo 12-14 정기 체크 지면 2차 소품 4종(꽃 두른 돌우물 · 흰 울타리 · 피크닉 돗자리 · 버섯 의자): 같은 단계 소품과 짝 · 힌트 · 문턱 직전/직후 · GLB 가 상자를 채움 · 공원 셋은 연못 둘레돌과 0.3 이상 · 돌우물은 농장 대신 공원', () => {
  const stageOf = (id) => { for (const z of Object.values(ZONE_STAGES)) { const i = z.stages.findIndex((st) => st.props?.includes(id)); if (i >= 0) return i; } return -1; };
  const PLAN = {
    park_mushroom_stools: ['park', 1, 'park_sandbox', /공원 남서쪽 끝에 빨간 버섯 의자/, 'plays', 1],
    park_stone_well: ['park', 2, 'park_duck_boat', /연못 남쪽에 꽃 두른 돌우물/, 'plays', 5],
    park_picnic_set: ['park', 3, 'park_seesaw', /연못 남동쪽 잔디에 피크닉 돗자리/, 'plays', 15],
    homes_picket_fence: ['homes', 2, 'homes_garden', /쿠키 시계탑 옆에 꽃 핀 흰 울타리/, 'pets', 50],
  };
  assert.deepEqual(Object.keys(PLAN).sort(), [...NEW4G].sort());
  for (const [id, [zone, st, mate, hint, metric, need]] of Object.entries(PLAN)) {
    const p = TOWN_PROPS[id], key = metric === 'pets' ? 'stats' : 'mini', field = metric === 'pets' ? 'pets' : 'plays';
    assert.equal(p.zone, zone, `${id}: ${zone}`); assert.equal(stageOf(id), st, `${id}: ${zone} ${st}단계`); assert.equal(stageOf(mate), st, `${id}: ${mate} 와 같은 단계`);
    assert.equal(ZONE_STAGES[zone].metric, metric); assert.equal(ZONE_STAGES[zone].stages[st].need, need, '문턱은 그대로(소품만 더함)');
    assert.match(ZONE_STAGES[zone].stages[st].hint, hint, `${id}: 힌트`);
    const S = late();
    S[key] = { ...S[key], [field]: need - 1 }; assert.ok(!zoneProps(S, zone).includes(id), `${id}: ${metric} ${need - 1} 에는 없다`);
    S[key] = { ...S[key], [field]: need }; assert.ok(zoneProps(S, zone).includes(id), `${id}: ${metric} ${need} 에 생긴다`);
    assert.ok(p.mount === 'ground' && !p.gap && !p.walkThrough && !p.spot, `${id}: 땅 소품 · 걸어 지나가지 않는다`);
    assert.ok(!TOWN_PROP_RESERVED[id] && TOWN_RECIPES.includes(id), `${id}: 코드 도형 폴백`);
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    if (zone === 'park') { // 연못(둘레돌 타원 3.9 × 2.9, 가운데 (-13.5, 15.5)) 밖 0.3 이상 — 자리 찾기(findspot)가 보지 않는 것
      const b = footBox(p), ex = (b[2] - b[0]) / 2 + 0.3, ez = (b[3] - b[1]) / 2 + 0.3;
      assert.ok(((p.at[0] + 13.5) / (3.9 + ex)) ** 2 + ((p.at[1] - 15.5) / (2.9 + ez)) ** 2 >= 1, `${id}: 연못 둘레돌과 0.3 이상`);
    }
  }
  // 이름이 기존 소품과 겹치지 않는다: 이웃 고양이 우물 ↔ 공원 돌우물, 농장 프레첼 울타리 ↔ 흰 울타리
  assert.notEqual(TOWN_PROPS.park_stone_well.name, TOWN_PROPS.homes_cat_well.name); assert.notEqual(TOWN_PROPS.homes_picket_fence.name, TOWN_PROPS.farm_pretzel_fence.name);
  assert.ok(!TOWN_PROPS.farm_stone_well, '돌우물은 농장(1 m 빈자리 없음) 대신 공원으로 — 예전 이름 슬롯 없음');
  // 공원 남쪽 가장자리 셋은 서로 띄움(돌우물 ↔ 피크닉 돗자리 1.9 · 버섯 의자 ↔ 돌우물 2.75)
  const W = TOWN_PROPS.park_stone_well, P = TOWN_PROPS.park_picnic_set, M = TOWN_PROPS.park_mushroom_stools;
  assert.ok(!overlap(footBox(W, 0.3), footBox(P, 0.3)) && !overlap(footBox(W, 0.3), footBox(M, 0.3)) && !overlap(footBox(P, 0.3), footBox(TOWN_PROPS.park_cheese_slide, 0.3)));
});

test('지면 장식 GLB(TOWN_GROUND_GLB — 자갈 돌길 조각 · 들풀 꽃 패치 · 둥근 꽃밭 + 지면 2차 징검돌 판 · 흙길 조각 · 클로버 풀밭 · 풀 덤불 풀밭 + 정원 풍경 3차 나무 울타리 · 연잎 연못 · 풀 언덕 · 나무다리 · 라벤더 · 새 물그릇 · 석등 + 4차 11종 · 나무 3종 + 5차 들꽃 둘 · 버섯 숲 · 나무 넷): 90곳 · 구역 안 자리는 그 구역이 열려야 · 3차 16곳 · 4차 32곳 · 5차 16곳은 가게 단계(shopLv)가 올라야 깔림(성장 연동) · 반입본 슬롯 · 납작함(나무만 2 m) · 소품 아님', () => {
  return import('../www/js/data/town_ground.js').then((G) => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
    assert.deepEqual(Object.keys(TOWN_GROUND_GLB), ['ground_cobblestone', 'ground_meadow', 'ground_flower_bed', 'ground_clover', 'ground_grass_tuft', 'ground_stepping_stone', 'ground_dirt_path',
      'ground_wooden_fence', 'ground_lily_pond', 'ground_hill_mound', 'ground_wooden_bridge', 'ground_lavender', 'ground_bird_bath', 'ground_stone_lantern',
      'ground_cobble_square', 'ground_mossy_path', 'ground_clover_round', 'ground_tulip', 'ground_flower_lane', 'ground_reed_pond', 'ground_lavender_round', 'ground_sunflower', 'ground_rose_bush', 'ground_shrub_cluster', 'ground_flower_hedge', 'ground_cherry_tree', 'ground_maple_tree', 'ground_shade_tree',
      'ground_daisy_meadow', 'ground_cosmos_meadow', 'ground_mushroom_grove', 'ground_pine_trees', 'ground_willow_pond', 'ground_bamboo_grove', 'ground_stone_well',
      'ground_flat_stones', 'ground_stone_pond', 'ground_vegetable_garden', 'ground_garden_lantern', 'ground_strawberry', 'ground_arch_bridge', 'ground_log_bench', 'ground_poppy_meadow',
      'ground_garden_fence', 'ground_moss_rock', 'ground_rose_shrub', 'ground_beehive', 'ground_tulip_meadow', 'ground_pumpkin', 'ground_ivy_wall',
      'ground_birdhouse', 'ground_wheelbarrow', 'ground_signpost', 'ground_market_stall', 'ground_lavender_stalks', 'ground_daffodil', 'ground_fern_grove', 'ground_apple_tree', 'ground_flower_wagon',
      'ground_windmill', 'ground_mushroom_ring', 'ground_cat_statue', 'ground_garden_fountain', 'ground_gazebo', 'ground_mailbox', 'ground_herb_garden', 'ground_clothesline',
      'ground_blossom_tree', 'ground_lantern_rocks', 'ground_clay_oven', 'ground_wooden_swing', 'ground_milk_crate']);
    for (const id of Object.keys(TOWN_GROUND_GLB)) {
      assert.ok(manifest.ready.includes(id) && !TOWN_PROPS[id] && !TOWN_SHAPES[id] && !TOWN_BASE[id], `${id}: 반입본 · 소품/모양/바닥 교체 아님`);
      assert.equal(TOWN_GROUND_GLB[id].minLevel, 1, `${id}: 화면에서는 LOD 1 단계부터`);
      assert.ok(fs.existsSync(path.join(ROOT, 'www/assets/models', `town_${id}.glb`)));
    }
    assert.equal(G.GROUND_ACCENTS.length, 145);
    const count = (id) => G.GROUND_ACCENTS.filter(([k]) => k === id).length;
    assert.deepEqual([count('ground_meadow'), count('ground_cobblestone'), count('ground_flower_bed')], [5, 4, 5]);
    assert.deepEqual([count('ground_stepping_stone'), count('ground_dirt_path'), count('ground_clover'), count('ground_grass_tuft')], [3, 3, 3, 3], '지면 2차 4종 3곳씩');
    assert.deepEqual(['ground_wooden_fence', 'ground_lily_pond', 'ground_hill_mound', 'ground_wooden_bridge', 'ground_lavender', 'ground_bird_bath', 'ground_stone_lantern'].map(count), [3, 2, 3, 1, 3, 2, 2], '정원 풍경 3차 7종 16곳');
    // 세워진 판은 눕힌다: 징검돌 판은 -90°, 흙길 조각은 앞면 10.6° 비탈을 수평으로(-79.4°). 둥근 풀밭 둘은 흙 테두리를 묻는다
    assert.deepEqual(TOWN_GROUND_GLB.ground_stepping_stone.tilt, [-Math.PI / 2, 0, 0]); assert.ok(Math.abs(TOWN_GROUND_GLB.ground_dirt_path.tilt[0] + (Math.PI / 2 - (10.6 * Math.PI) / 180)) < 0.002);
    for (const id of ['ground_clover', 'ground_grass_tuft', 'ground_stepping_stone', 'ground_dirt_path']) assert.ok(TOWN_GROUND_GLB[id].sink > (id === 'ground_clover' ? 0.05 : 0.1), `${id}: 밑을 묻는다`); // 클로버는 6차 새 판(받침 원판이 얇다 — 0.079)
    for (const [k, a] of G.GROUND_ACCENTS.entries()) {
      const b = G.groundAccentBox(a);
      assert.ok(b[5] <= G.groundAccentMaxH(a[0]) && b[5] > 0.05, `${a[0]} (${a[1]}, ${a[2]}): 높이 ${b[5].toFixed(2)} — 낮게 깔림(나무만 ${G.GROUND_TREE_MAX_H} m)`);
      // 6차 둘째 자리 셋(양귀비 · 튤립 들판 0.77, 호박 0.72)은 남은 잔디 틈에 맞춰 조금 작게
      assert.ok(a[4] >= (k >= 90 ? 0.72 : a[0] === 'ground_sunflower' ? 0.8 : 0.85) && a[4] <= 1, `${a[0]}: 크기 0.85 ~ 1 (해바라기만 0.8, 6차 둘째 자리 0.72 ~)`);
    }
    // 가게 단계 문턱(6번째 값): 앞 26곳은 없음(늘), 3차 16곳은 가게 1 → 3곳 · 2 → 4곳 · 3 → 4곳 · 4 → 3곳 · 5 → 2곳, 4차 32곳은 1 → 10 · 2 → 7 · 3 → 6 · 4 → 6 · 5 → 3, 5차 16곳은 1 → 4 · 2 ~ 5 → 3
    const lvs = G.GROUND_ACCENTS.map((a) => a[5]);
    assert.ok(lvs.slice(0, 26).every((v) => v === undefined), '앞 26곳은 문턱 없음');
    assert.deepEqual([1, 2, 3, 4, 5].map((v) => lvs.slice(26, 42).filter((x) => x === v).length), [3, 4, 4, 3, 2], '3차 16곳이 가게 1 ~ 5단계로 나뉨');
    assert.deepEqual([1, 2, 3, 4, 5].map((v) => lvs.slice(42, 74).filter((x) => x === v).length), [10, 7, 6, 6, 3], '4차 32곳이 가게 1 ~ 5단계로 나뉨(처음부터 10곳)');
    assert.deepEqual([1, 2, 3, 4, 5].map((v) => lvs.slice(74, 90).filter((x) => x === v).length), [4, 3, 3, 3, 3], '5차 16곳이 가게 1 ~ 5단계로 나뉨(처음부터 4곳)');
    assert.deepEqual([1, 2, 3, 4, 5].map((v) => lvs.slice(90, 126).filter((x) => x === v).length), [10, 8, 7, 5, 6], '6차 36곳이 가게 1 ~ 5단계로 나뉨(처음부터 10곳)');
    assert.deepEqual([1, 2, 3, 4, 5].map((v) => lvs.slice(126, 138).filter((x) => x === v).length), [4, 2, 2, 2, 2], '7차 12곳이 가게 1 ~ 5단계로 나뉨(처음부터 4곳)');
    assert.deepEqual([1, 2, 3, 4, 5].map((v) => lvs.slice(138).filter((x) => x === v).length), [2, 1, 1, 2, 1], '8차 7곳이 가게 1 ~ 5단계로 나뉨(처음부터 2곳)');
    for (const a of G.GROUND_ACCENTS.slice(26)) assert.ok(TOWN_GROUND_GLB[a[0]] && !['ground_cobblestone', 'ground_meadow', 'ground_flower_bed', 'ground_clover', 'ground_grass_tuft', 'ground_stepping_stone', 'ground_dirt_path'].includes(a[0]), `${a[0]}: 3차 자리는 3차 GLB`);
    // 성장 연동: 구역 밖(구역 사이 잔디)은 문턱 없이 · 공원(3곳) · 이웃 마을(1곳) 안 자리는 그 구역이 열려야, 3차 자리는 가게 단계도
    const inZone = G.GROUND_ACCENTS.map(([, x, z]) => G.zoneAt(ZONE_RECT, x, z));
    assert.deepEqual(inZone.filter(Boolean).sort(), ['homes', 'park', 'park', 'park'], '4차 32곳 · 5차 16곳 · 6차 36곳 · 7차 12곳 · 8차 7곳은 모두 구역 사이 잔디');
    assert.equal(G.groundAccentsShown(newGame()).length, 105, '12-14 "마을이 초라함" 뒤 새 게임(가게 1단계) = 기록 단계 1~3 모두 · 그 전 57: 구역 사이 24곳 + 3차 가게 1단계 3곳 + 4차 가게 1단계 10곳 + 5차 가게 1단계 4곳 + 6차 가게 1단계 10곳 + 7차 가게 1단계 4곳 + 8차 가게 1단계 2곳');
    assert.equal(G.groundAccentsShown(late()).length, 145, '후반(가게 5단계): 145곳');
    for (let lv = 1; lv <= 5; lv++) for (let i = 0; i <= 12; i++) {
      const S = { ...fresh(), shopLv: lv, goal: { i } }, shown = G.groundAccentsShown(S);
      for (const [k, a] of G.GROUND_ACCENTS.entries()) assert.equal(shown.includes(a), (!inZone[k] || zoneOpen(S, inZone[k])) && (!a[5] || lv >= G.ACCENT_SHOW_LV[a[5]]), `가게 ${lv} · goal ${i}: ${a[0]} (${a[1]}, ${a[2]})`);
    }
    assert.deepEqual([1, 2, 3, 4, 5].map((lv) => G.groundAccentsShown({ ...newGame(), shopLv: lv }).length), [105, 126, 141, 141, 141], '가게 단계가 오를수록 마을 바닥이 풍성해진다(goal 0) — 12-14 당김: 기록 1~3 → 1단계, 4 → 2단계, 5 → 3단계 (전: 57 · 82 · 105 · 126 · 141)');
    assert.deepEqual(G.ACCENT_SHOW_LV, { 1: 1, 2: 1, 3: 1, 4: 2, 5: 3 }); assert.ok([1, 2, 3, 4, 5].every((l) => G.ACCENT_SHOW_LV[l] <= l), '당기기만 하고 늦추지 않는다');
    assert.equal(G.groundAccentsShown({ shopLv: 1 }).length, G.groundAccentsShown(newGame()).length, '예전 세이브(goal 없음)도 안전');
    assert.ok(UNLOCK_AT.mini > 0 && UNLOCK_AT.social > 0, '공원 · 이웃 마을은 처음엔 닫혀 있다');
  });
});

test('Tripo 12-14 09:00 확정 4종 반입(팝콘 수레 · 도넛 회전목마 · 푸딩 연못 스푼 다리 · 꿀단지 오두막): 구역마다 같은 단계 소품과 짝 · 힌트 · 문턱 직전/직후 · 땅 소품 · GLB 가 상자를 채움', () => {
  const stageOf = (id) => { for (const z of Object.values(ZONE_STAGES)) { const i = z.stages.findIndex((st) => st.props?.includes(id)); if (i >= 0) return i; } return -1; };
  const PLAN = {
    plaza_popcorn_cart: ['plaza', 1, 'plaza_waffle_bench', /광장 서쪽 길가에 팝콘 수레/, 'cards', 2],
    plaza_donut_carousel: ['plaza', 2, 'plaza_pancake_stage', /광장 동쪽에 도넛 회전목마/, 'cards', 5],
    park_pudding_pond: ['park', 2, 'park_duck_boat', /북서쪽 모서리에 푸딩 연못 스푼 다리/, 'plays', 5],
    homes_honey_house: ['homes', 2, 'homes_teapot_gazebo', /찻주전자 정자 뒤편에 꿀단지 오두막/, 'pets', 50],
  };
  assert.deepEqual(Object.keys(PLAN).sort(), [...NEW4D].sort());
  const set = {
    plays: (S, n) => { S.mini = { ...S.mini, plays: n }; },
    cards: (S, n) => { S.cards = Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, 1])); },
    pets: (S, n) => { S.stats = { ...S.stats, pets: n }; },
  };
  for (const [id, [zone, st, mate, hint, metric, need]] of Object.entries(PLAN)) {
    const p = TOWN_PROPS[id];
    assert.equal(p.zone, zone, `${id}: ${zone}`); assert.equal(stageOf(id), st, `${id}: ${zone} ${st}단계`); assert.equal(stageOf(mate), st, `${id}: ${mate} 와 같은 단계`);
    assert.equal(ZONE_STAGES[zone].metric, metric); assert.equal(ZONE_STAGES[zone].stages[st].need, need, '문턱은 그대로(소품만 더함)');
    assert.match(ZONE_STAGES[zone].stages[st].hint, hint, `${id}: 힌트`);
    const S = late();
    set[metric](S, need - 1); assert.ok(!zoneProps(S, zone).includes(id), `${id}: ${metric} ${need - 1} 에는 없다`);
    set[metric](S, need); assert.ok(zoneProps(S, zone).includes(id), `${id}: ${metric} ${need} 에 생긴다`);
    assert.ok(p.mount === 'ground' && !p.gap && !p.walkThrough && p.rot === 0, `${id}: 땅 소품 · 걸어 지나가지 않는다 · 돌리지 않음`);
    assert.ok(!TOWN_PROP_RESERVED[id] && TOWN_RECIPES.includes(id), `${id}: 코드 도형 폴백`);
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    assert.ok(Math.abs(a.min[1]) < 0.01 && Math.abs(a.min[0] + a.max[0]) < 0.02 && Math.abs(a.min[2] + a.max[2]) < 0.02, `${id}: 바닥 가운데가 원점`);
  }
  // 팝콘 수레: 오른쪽(+x) 메뉴판까지 상자에 넣는다(폭 0.88 > 깊이 0.8 — 몸통만 재면 0.8 이라 메뉴판이 상자 밖으로 나간다)
  assert.ok(TOWN_PROPS.plaza_popcorn_cart.foot[0] > TOWN_PROPS.plaza_popcorn_cart.foot[1]);
  // 비슷한 이름의 기존 소품과 다른 이름 · 자리: 농장 꿀단지 벌통 · 광장 도넛 파라솔 테이블
  assert.notEqual(TOWN_PROPS.homes_honey_house.name, TOWN_PROPS.farm_honey_beehive.name); assert.notEqual(TOWN_PROPS.homes_honey_house.zone, TOWN_PROPS.farm_honey_beehive.zone);
  assert.notEqual(TOWN_PROPS.plaza_donut_carousel.name, TOWN_PROPS.plaza_donut_parasol.name);
  // 푸딩 연못은 공원 연못(둘레돌) 밖 북서쪽 모서리 — 연못 둘레돌과 겹치지 않는다
  { const b = footBox(TOWN_PROPS.park_pudding_pond), POND = [-13.5 - 3.9, 15.5 - 2.9, -13.5 + 3.9, 15.5 + 2.9]; assert.ok(b[3] <= POND[1] - 0.2 || b[2] <= POND[0] - 0.2, '연못 둘레돌과 0.2 이상 띄움'); }
});

test('Tripo 12-14 08:43 대기열 3종 반입(와플 대관람차 · 도토리 도서관 · 머랭 구름 전망대): 구역마다 같은 단계 소품과 짝 · 힌트 · 문턱 직전/직후 · 땅 소품 · GLB 가 상자를 채움', () => {
  const stageOf = (id) => { for (const z of Object.values(ZONE_STAGES)) { const i = z.stages.findIndex((st) => st.props?.includes(id)); if (i >= 0) return i; } return -1; };
  const PLAN = {
    park_waffle_wheel: ['park', 3, 'park_cinnamon_lookout', /공원 서쪽에 와플 대관람차/, 'plays', 15],
    park_acorn_library: ['park', 1, 'park_sandbox', /공원 북쪽 가장자리에 도토리 도서관/, 'plays', 1],
    plaza_meringue_lookout: ['plaza', 3, 'plaza_flower_clock', /광장 서쪽에 머랭 구름 전망대/, 'cards', 8],
  };
  assert.deepEqual(Object.keys(PLAN).sort(), [...NEW3C].sort());
  const set = { plays: (S, n) => { S.mini = { ...S.mini, plays: n }; }, cards: (S, n) => { S.cards = Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, 1])); } };
  for (const [id, [zone, st, mate, hint, metric, need]] of Object.entries(PLAN)) {
    const p = TOWN_PROPS[id];
    assert.equal(p.zone, zone, `${id}: ${zone}`); assert.equal(stageOf(id), st, `${id}: ${zone} ${st}단계`); assert.equal(stageOf(mate), st, `${id}: ${mate} 와 같은 단계`);
    assert.equal(ZONE_STAGES[zone].metric, metric); assert.equal(ZONE_STAGES[zone].stages[st].need, need, '문턱은 그대로(소품만 더함)');
    assert.match(ZONE_STAGES[zone].stages[st].hint, hint, `${id}: 힌트`);
    const S = late();
    set[metric](S, need - 1); assert.ok(!zoneProps(S, zone).includes(id), `${id}: ${metric} ${need - 1} 에는 없다`);
    set[metric](S, need); assert.ok(zoneProps(S, zone).includes(id), `${id}: ${metric} ${need} 에 생긴다`);
    assert.ok(p.mount === 'ground' && !p.gap && !p.walkThrough, `${id}: 땅 소품 · 걸어 지나가지 않는다`);
    assert.ok(!TOWN_PROP_RESERVED[id] && TOWN_RECIPES.includes(id), `${id}: 코드 도형 폴백`);
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
    assert.ok(Math.abs(a.min[1]) < 0.01 && Math.abs(a.min[0] + a.max[0]) < 0.02 && Math.abs(a.min[2] + a.max[2]) < 0.02, `${id}: 바닥 가운데가 원점`);
  }
  // 대관람차는 바퀴 면(폭 x)이 카메라(남쪽)를 보게 돌리지 않는다 — 바퀴가 옆으로 서면 얇은 막대로 보인다
  assert.equal(TOWN_PROPS.park_waffle_wheel.rot, 0); assert.ok(TOWN_PROPS.park_waffle_wheel.foot[0] > TOWN_PROPS.park_waffle_wheel.foot[1] * 2);
  // 비슷한 이름의 기존 소품과 다른 이름 · 자리: 공원 시나몬 롤 전망대 · 광장 와플 울타리 벤치
  assert.notEqual(TOWN_PROPS.plaza_meringue_lookout.name, TOWN_PROPS.park_cinnamon_lookout.name); assert.notEqual(TOWN_PROPS.park_waffle_wheel.zone, TOWN_PROPS.plaza_waffle_bench.zone);
});

test('마을 실물 × 성장: 가게 1~5단계 × 구역 0~3단계마다 소품 자리(GLB 최대 크기)가 마을 건물 · 장식과 3D 로 안 겹친다', () => {
  assert.ok(VILLAGE.all.length > 250 && Object.keys(VILLAGE.shopLv).join() === '1,2,3,4,5', '마을 실물 상자 (e8c4f24 에서 뽑음)');
  const WHEAT = new Set(['#f2d36b', '#e9c45a']);
  let checked = 0;
  const hits = new Set();
  for (let lv = 1; lv <= 5; lv++) for (let k = 0; k <= 3; k++) {
    const S = grown(lv, k), solids = villageSolids(lv);
    for (const id of TOWN_ZONE_IDS.flatMap((z) => placedProps(S, z))) {
      const p = PROP(id);
      for (const e of envelope(p)) for (const v of solids) {
        checked++;
        if (!ov3(e, v)) continue;
        if (p.mount === 'wall' && p.zone === 'bakery' && inRect(v, ZONE_RECT.bakery)) continue; // 벽 · 지붕 소품은 베이커리 건물에 붙인다
        if (p.inField && WHEAT.has(v[6]) && v[5] <= 0.6) continue; // 밭 속 허수아비
        hits.add(`가게 ${lv} · ${k}단계: ${id} ↔ ${v[6]} [${v.slice(0, 6).join(', ')}]`);
      }
    }
  }
  assert.deepEqual([...hits], [], '소품 자리가 마을 건물 · 장식에 걸림:\n' + [...hits].join('\n'));
  assert.ok(checked > 90000, '검사한 쌍: ' + checked);
  // 소품끼리도 3D 로 (다른 구역 · 벽/공중 소품 포함): 후반 35개 전부
  const all = TOWN_ZONE_IDS.flatMap((z) => placedProps(late(), z)).flatMap((id) => envelope(PROP(id)).map((e) => [id, e]));
  assert.equal(all.filter(([id]) => RESERVED_AT[id]).length, Object.keys(RESERVED_AT).length, '후반에는 예약 자리도 소품끼리 검사');
  const pp = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (all[i][0] !== all[j][0] && ov3(all[i][1], all[j][1])) pp.push(`${all[i][0]} ↔ ${all[j][0]}`);
  assert.deepEqual(pp, [], '소품끼리 3D 겹침');
});

/**
 * 화면 가림: 마을 카메라는 남쪽 위 55°(data/town.js PITCH = town_lod.js TOWN_PITCH)에서 내려다본다 → 소품보다 남쪽(+z)의 건물 · 지붕 · 나무 갓 · 파라솔이 소품을 덮는다.
 * 3D 로 안 겹쳐도(위 테스트) 화면에서는 숨을 수 있어 따로 잰다. 마을 상자(Box3) 중 실제 모양이 상자보다 작은 것은 실제 모양으로:
 *   나무 갓 · 화분 덤불(ball = 타원체), 파라솔 · 농가 지붕(cone8 = 원뿔), 집 · 가게 지붕(cone4 를 45° 돌린 사각뿔 — Box3 가 √2 배로 잡아 실제 반폭 = 상자 폭 / 4).
 * 소품 상자 윗면 · 앞면(남쪽) 점에서 카메라 쪽으로 광선을 쏴 무엇에든 걸리면 그 점은 가림.
 */
const VIEW_GREENS = ['#7cc463', '#6fbf5a', '#86cf68', '#94d36d', '#8fd06e'];
function viewShape(v) {
  const [x0, z0, x1, z1, y0, y1, c] = v, W = x1 - x0, sq = Math.abs(W - (z1 - z0)) < 0.05, col = String(c).slice(0, 7), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (sq && y0 > 0.2 && VIEW_GREENS.includes(col)) return { box: v, hit: (x, y, z) => ((x - cx) / (W / 2)) ** 2 + ((y - (y0 + y1) / 2) / ((y1 - y0) / 2)) ** 2 + ((z - cz) / (W / 2)) ** 2 < 1 };
  if (sq && (col === '#f59a8a' || (col === '#de6b52' && y0 >= 2))) return { box: v, hit: (x, y, z) => { const f = (y - y0) / (y1 - y0); return f > 0 && f < 1 && Math.hypot(x - cx, z - cz) < (W / 2) * (1 - f); } };
  if (sq && y0 >= 2 && W > 3) { const h = W / 4; return { box: [cx - h, cz - h, cx + h, cz + h, y0, y1], hit: (x, y, z) => { const f = (y - y0) / (y1 - y0); return f > 0 && f < 1 && Math.abs(x - cx) < h * (1 - f) && Math.abs(z - cz) < h * (1 - f); } }; }
  return { box: v, hit: (x, y, z) => x > x0 && x < x1 && z > z0 && z < z1 && y > y0 && y < y1 };
}
// 마을 둘레 숲(마을 브랜치 ui/town.js "마을 둘레 숲 (테두리)"): InstancedMesh 라 fixture(정적 메시 상자)에 없다 → 같은 식으로 갓 타원체를 세운다.
// 남쪽 둘레 갓은 z 21.4 까지 내려와 마을 남쪽 끝(z 20~22) 장식 · 소품을 카메라 쪽에서 덮는다(12-14 지면 2차 실제 화면에서 찾음)
const EDGE_FOREST = (() => {
  const T = { x0: -32, x1: 32, z0: -22, z1: 22 }, e = [];
  for (let x = T.x0 - 4; x <= T.x1 + 4; x += 3.2) { e.push([x, T.z0 - 2.5 + Math.sin(x) * 0.8]); e.push([x + 1.5, T.z1 + 2.5 + Math.cos(x) * 0.8]); }
  for (let z = T.z0; z <= T.z1; z += 3.2) if (Math.abs(z - ROAD_Z) > 3) { e.push([T.x0 - 2.5, z]); e.push([T.x1 + 2.5, z + 1]); }
  return e.map(([x, z], i) => { const k = 1.1 + ((i * 37) % 10) / 14, r = 1.3 * k, ry = 1.2 * k, cy = 1.7 * k; return { box: [x - r, z - r, x + r, z + r, cy - ry, cy + ry], hit: (X, Y, Z) => ((X - x) / r) ** 2 + ((Y - cy) / ry) ** 2 + ((Z - z) / r) ** 2 < 1 }; });
})();
/** 상자 b = [x0, z0, x1, z1, y0, y1] 가 shapes 에 가리는 비율 (윗면 7 × 7 + 앞면 7 × 7 점).
 *  광선은 높이 12 까지(12-14 지면 2차: 6 에서 멈추면 가게 5단계 별관 지붕 10.4 · 베이커리 뒤에 숨은 것을 못 잡았다) */
function viewHidden(b, shapes) {
  const [x0, z0, x1, z1, y0, y1] = b, DY = Math.tan((55 * Math.PI) / 180);
  const near = shapes.filter(({ box: s }) => s[0] < x1 && s[2] > x0 && s[3] > z0 && s[1] < z1 + 14 && s[5] > y0);
  const pts = [];
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const x = x0 + (x1 - x0) * (0.05 + 0.15 * i), v = j / 6;
    pts.push([x, y1 - 0.01, z0 + (z1 - z0) * (0.05 + 0.9 * v)], [x, y0 + 0.02 + (y1 - y0 - 0.03) * v, z1 - 0.01]);
  }
  let hid = 0;
  for (const [x, y, z] of pts) for (let t = 0.03; t < 14 && y + t * DY < 12; t += 0.03) if (near.some((s) => s.hit(x, y + t * DY, z + t))) { hid++; break; }
  return hid / pts.length;
}
const propBox3 = (p) => [...footBox({ ...p, foot: p.foot || p.fit }), p.y || 0, (p.y || 0) + p.h];
const viewLevels = (id) => { const { metric, stages } = ZONE_STAGES[TOWN_PROPS[id].zone], need = stages.find((st) => st.props?.includes(id)).need; return ['1', '2', '3', '4', '5'].filter((l) => metric !== 'shopLv' || +l >= need); };

test('Tripo 12-14 정기 체크 정원 풍경 3차 소품 2종(장미 아치 · 꽃 손수레): 같은 단계 소품과 짝 · 힌트 · 문턱 직전/직후 · GLB 가 상자를 채움 · 1.2 m 빈자리가 없어 1 ~ 1.1 m', () => {
  const stageOf = (id) => { for (const z of Object.values(ZONE_STAGES)) { const i = z.stages.findIndex((st) => st.props?.includes(id)); if (i >= 0) return i; } return -1; };
  const PLAN = {
    homes_rose_arch: ['homes', 1, 'homes_cupcake_balloon', /컵케이크 열기구가 내려앉고 그 앞에 장미 아치가 서요/, 'stats', 'pets', 10],
    farm_flower_barrow: ['farm', 1, 'farm_flour_sacks', /헛간 서쪽 벽 옆에 꽃 손수레가 놓여요/, 'stations', 'pantry', 3],
  };
  assert.deepEqual(Object.keys(PLAN).sort(), [...NEW2H].sort());
  for (const [id, [zone, st, mate, hint, key, field, need]] of Object.entries(PLAN)) {
    const p = TOWN_PROPS[id];
    assert.equal(p.zone, zone, `${id}: ${zone}`); assert.equal(stageOf(id), st, `${id}: ${zone} ${st}단계`); assert.equal(stageOf(mate), st, `${id}: ${mate} 와 같은 단계`);
    assert.equal(ZONE_STAGES[zone].stages[st].need, need, '문턱은 그대로(소품만 더함)');
    assert.match(ZONE_STAGES[zone].stages[st].hint, hint, `${id}: 힌트`);
    const S = late();
    S[key] = { ...S[key], [field]: need - 1 }; assert.ok(!zoneProps(S, zone).includes(id), `${id}: ${field} ${need - 1} 에는 없다`);
    S[key] = { ...S[key], [field]: need }; assert.ok(zoneProps(S, zone).includes(id), `${id}: ${field} ${need} 에 생긴다`);
    assert.ok(p.mount === 'ground' && !p.gap && !p.walkThrough && !p.spot, `${id}: 땅 소품 · 걸어 지나가지 않는다`);
    assert.ok(Math.max(...p.foot) <= 1.1 && p.h <= 1.1, `${id}: 1 ~ 1.1 m (${p.foot} · ${p.h})`);
    assert.ok(!TOWN_PROP_RESERVED[id] && TOWN_RECIPES.includes(id), `${id}: 코드 도형 폴백`);
    const buf = fs.readFileSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
  }
  // 장미 아치는 열기구 앞(남쪽 · 카메라 쪽), 이웃 마을 동쪽 꽃 아치와 다른 자리 · 다른 이름. 꽃 손수레는 밀가루 포대 뒤(북쪽) — 서로 0.3 띄움
  const R = TOWN_PROPS.homes_rose_arch, B = TOWN_PROPS.homes_cupcake_balloon, F = TOWN_PROPS.homes_flower_arch;
  assert.ok(R.at[1] > B.at[1] && Math.abs(R.at[0] - B.at[0]) < 0.5, '열기구 바로 앞(남쪽)');
  assert.ok(F && F.name !== R.name && Math.hypot(F.at[0] - R.at[0], F.at[1] - R.at[1]) > 10, '꽃 아치와 떨어진 다른 소품');
  const W = TOWN_PROPS.farm_flower_barrow, S2 = TOWN_PROPS.farm_flour_sacks;
  assert.ok(W.at[1] < S2.at[1] && !overlap(footBox(W, 0.3), footBox(S2, 0.3)), '밀가루 포대 뒤(북쪽) · 0.3 띄움');
});

test('화면 가림 0: 카메라(남쪽 위 55°) 쪽 마을 건물 · 지붕 · 나무 갓 · 파라솔에 소품이 숨지 않는다 — 소품마다 25% 이하, 정기 체크 2차 9종 · 07:20 3종 · 07:27 대기열 · 2차 대기열 12종 · 옮긴 소품 10% 이하', () => {
  // 보이는 가게 단계의 마을 상자를 다 합쳐서(가장 나쁜 경우) 잰다. 베이커리 구역은 건물 벽 · 지붕에 붙이는 소품이라 뺀다(위 3D 테스트와 같은 예외)
  const shapesFor = (id) => [...VILLAGE.all, ...viewLevels(id).flatMap((l) => VILLAGE.shopLv[l])].map(viewShape).concat(EDGE_FOREST);
  const ids = Object.keys(TOWN_PROPS).filter((id) => TOWN_PROPS[id].zone !== 'bakery' && TOWN_PROPS[id].mount !== 'air');
  const hidden = Object.fromEntries(ids.map((id) => [id, viewHidden(propBox3(TOWN_PROPS[id]), shapesFor(id))]));
  const over = ids.filter((id) => hidden[id] > 0.25).map((id) => `${id} ${(hidden[id] * 100).toFixed(0)}%`);
  assert.deepEqual(over, [], '카메라 쪽 마을에 25% 넘게 가림');
  const STRICT = ['lot_cafe_sign', 'homes_cat_well', 'homes_cheese_lamp', 'shops_milk_planter', 'farm_flour_sacks', 'farm_egg_cart', 'farm_croissant_arch', 'farm_cheese_bed', 'farm_pretzel_fence',
    'front_bread_bench', 'homes_post_sign', 'homes_cat_gate', 'park_paw_stones', 'station_bakery_kiosk', 'plaza_donut_parasol', 'park_paw_bridge', 'park_duck_boat', ...NEW12, ...NEW4A, ...NEW4B, ...NEW3C, ...NEW4D, ...NEW2E, ...NEW2F, ...NEW4G, ...NEW2H];
  for (const id of STRICT) assert.ok(hidden[id] <= 0.1, `${id}: 가림 ${(hidden[id] * 100).toFixed(0)}% (10% 이하)`);
  // 옛 자리는 이 검사에 걸린다(검사가 실제로 잡는지): 파라솔 뒤 벤치 · 집 · 지붕 뒤 대문 · 우체국 간판 · 우물, 헛간 뒤 아치, 나무 뒤 치즈 화단
  const OLD = { front_bread_bench: { at: [-6.0, -4.1] }, homes_cat_gate: { at: [17.25, 7.8], foot: [3.0, 1.15], h: 2.4 }, homes_post_sign: { at: [11.5, 13.8] }, homes_cat_well: { at: [17.6, 13.7] },
    farm_croissant_arch: { at: [-23.2, -13.3] }, farm_cheese_bed: { at: [-18.1, -5.4] }, park_paw_bridge: { at: [-10.5, 15.5], foot: [2.05, 4.0], h: 1.4, rot: 0 } }; // 다리 첫 자리: 연못 끝 남쪽 나무 갓에 26%
  for (const [id, o] of Object.entries(OLD)) { const f = viewHidden(propBox3({ ...TOWN_PROPS[id], ...o }), shapesFor(id)); assert.ok(f > 0.25, `${id} 옛 자리 ${o.at}: 가림 ${(f * 100).toFixed(0)}% — 검사가 잡아야 함`); }
  // 소품끼리(후반 전부 보일 때): 가는 기둥(바닥 0.3 m² 미만 — 가로등 등)은 상자로 재면 과장이라 가리는 쪽에서 뺀다
  const solid = ids.filter((id) => { const [w, d] = TOWN_PROPS[id].foot || TOWN_PROPS[id].fit; return w * d >= 0.3; });
  const pp = ids.map((id) => [id, viewHidden(propBox3(TOWN_PROPS[id]), solid.filter((j) => j !== id).map((j) => viewShape([...propBox3(TOWN_PROPS[j]).slice(0, 4), ...propBox3(TOWN_PROPS[j]).slice(4), '#prop'])))]).filter(([, f]) => f > 0.25);
  assert.deepEqual(pp.map(([id, f]) => `${id} ${(f * 100).toFixed(0)}%`), [], '소품끼리 화면 가림 25% 넘음');
  // 새로 놓은 12종 · 4종은 다른 소품에도 10% 이하로만 가린다(실측: 프레첼 아치 문 4%, 나머지 0%)
  for (const id of [...NEW12, ...NEW4A, ...NEW4B, ...NEW3C, ...NEW4D, ...NEW2E, ...NEW2F, ...NEW4G, ...NEW2H]) { const f = viewHidden(propBox3(TOWN_PROPS[id]), solid.filter((j) => j !== id).map((j) => viewShape([...propBox3(TOWN_PROPS[j]).slice(0, 4), ...propBox3(TOWN_PROPS[j]).slice(4), '#prop']))); assert.ok(f <= 0.1, `${id}: 소품에 가림 ${(f * 100).toFixed(0)}%`); }
});

/** 시드 고정으로 150초 걷기 (0.05초 × 3000, 2번마다 표본): onSample(w) 를 걷는 것마다 부른다 */
function walkTown(lv, onSample, seed = lv, helpers = 0) {
  const W = makeWalkers(lv, seeded(seed), { helpers });
  for (let i = 0; i < 3000; i++) { stepWalkers(W, 0.05); if (i % 2 === 0) for (const w of W.list) if (w.vis) onSample(w, i); }
  return W;
}

test('마을 실물 걷기 × 성장: 손님 · 고양이 · 수레 · 알바생이 150초 동안 소품 · 마을 건물/장식에 한 번도 안 닿는다 (e8c4f24 걷기 규칙 사본, 시드 고정)', () => {
  // 알바생 동선(정류장 → 큰길 → 베이커리 문)은 손님 길 위에 있다 — 위 띠 검사(ROADS 전부)에 들어 있고, 여기서는 실제로 걷게 한다
  const hr = route(...HELPER.loop);
  assert.deepEqual([hr[0], hr.at(-1)], ['station', 'door']);
  for (let i = 1; i < hr.length; i++) assert.ok(ROADS.some(([a, b]) => (a === hr[i - 1] && b === hr[i]) || (b === hr[i - 1] && a === hr[i])), `알바생 길 ${hr[i - 1]}-${hr[i]} 은 마을 길`);
  let samples = 0;
  const hits = {}, kinds = {};
  for (let lv = 1; lv <= 5; lv++) {
    const S = grown(lv, 3); // 그 가게 단계에서 소품이 가장 많은 모습 (낮은 단계 소품은 이 안에 다 있다)
    const props = TOWN_ZONE_IDS.flatMap((z) => placedProps(S, z)).flatMap((id) => envelope(PROP(id)).filter((e) => e[4] < 1.4 && PROP(id).mount !== 'wall').map((e) => [id, e]));
    const solids = villageSolids(lv).filter((v) => v[4] < 1.4 && !String(v[6]).includes('판')).map((v) => [`${v[6]} ${v.slice(0, 2)}`, v]);
    walkTown(lv, (w) => {
      samples++; kinds[w.kind] = (kinds[w.kind] || 0) + 1;
      for (const [id, b] of props) if (bodyHits(w, b)) hits[`${w.kind} ↔ 소품 ${id}`] = (hits[`${w.kind} ↔ 소품 ${id}`] || 0) + 1;
      for (const [id, b] of solids) if (bodyHits(w, b)) hits[`${w.kind} ↔ 마을 ${id}`] = (hits[`${w.kind} ↔ 마을 ${id}`] || 0) + 1;
    }, lv, lv); // 알바생 = 가게 단계만큼 (1~5명)
  }
  assert.deepEqual(hits, {}, '걷다가 닿음');
  assert.ok(samples > 60000 && kinds.guest > 50000 && kinds.cat > 4000 && kinds.cart > 4000 && kinds.helper > 5000, `표본 ${samples} ${JSON.stringify(kinds)}`);
});

test('통합 때 고칠 곳(merge-checklist 6.4): e8c4f24 그대로면 손님 · 고양이 · 수레가 광장 입구 가로등 · 농장 울타리 · 이웃 울타리 · 입간판을 뚫는다', () => {
  assert.deepEqual(Object.keys(VILLAGE.fixed).sort(), ['farm_fence', 'homes_fence', 'plaza_lamp', 'yard_aboard']);
  const key = (v) => v.slice(0, 6).join();
  const now = new Set([1, 2, 3, 4, 5].flatMap((lv) => villageSolids(lv).map(key)));
  const hit = Object.fromEntries(Object.keys(VILLAGE.fixed).map((k) => [k, 0]));
  for (const [k, boxes] of Object.entries(VILLAGE.fixed)) for (const b of boxes) assert.ok(!now.has(key(b)), `${k}: 고친 뒤 사본에는 없다`);
  for (let lv = 1; lv <= 5; lv++) walkTown(lv, (w) => { for (const [k, boxes] of Object.entries(VILLAGE.fixed)) for (const b of boxes) if (b[4] < 1.4 && bodyHits(w, b)) hit[k]++; });
  for (const [k, n] of Object.entries(hit)) assert.ok(n > 0, `${k}: 고치기 전에는 걷는 몸이 닿는다 (${n})`);
  const doc = fs.readFileSync(path.join(ROOT, 'docs/merge-checklist-v07.md'), 'utf8');
  const sec = doc.slice(doc.indexOf('### 6.4'));
  assert.ok(doc.includes('### 6.4'), '체크리스트 6.4');
  for (const w of ['광장 입구 가로등', '농장 울타리', '이웃 집 울타리', '입간판', '고양이 이름표']) assert.ok(sec.includes(w), `6.4 에 "${w}"`);
});

test('이름표: 구역 이름표 9개는 서로 안 겹치고(줌 1 · 1.9), 고양이 이름표는 구역 이름표를 덮는 동안 숨긴다 → 보이는 이름표 겹침 0', () => {
  const VW = 1280, VH = 720;
  // 크기: 실측(Jua) 과 넉넉한 어림(글자 20px + 여백 34, 잠긴 구역은 자물쇠 22px 더) 중 큰 값, 아래로 꼬리 9px
  const zoneW = (id) => Math.max(VILLAGE.tags[id][0], [...ZONE_TAGS[id][0]].length * 20 + 34 + 22);
  const zoneRect = (id, cam) => { const q = project(ZONE_TAGS[id][1][0], LABEL_Y, ZONE_TAGS[id][1][1], cam, VW, VH), w = zoneW(id); return { l: q.x - w / 2, r: q.x + w / 2, t: q.y - 37, b: q.y + 9 }; };
  for (const zoom of [1, 1.9]) {
    const cam = { cx: 0, cz: 0, zoom }, ids = Object.keys(ZONE_TAGS), r = ids.map((id) => zoneRect(id, cam));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) assert.ok(!rectsHit(r[i], r[j]), `줌 ${zoom}: ${ids[i]} · ${ids[j]} 이름표가 겹친다`);
    // 구역 이름표(누르는 것)가 소품을 가리지 않는다: 소품 35개의 화면 상자(바닥 네 모서리 ~ 꼭대기, 여유 6px) ↔ 이름표 9개. 카메라는 평행 투영이라 위치와 상관없이 줌만 본다
    const covered = [];
    for (const [pid, p] of Object.entries(PLACED)) { // 예약 자리도
      const y0 = p.mount === 'wall' || p.mount === 'air' ? p.y : 0, [w, d] = p.foot || p.fit, c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), pts = [];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (const y of [y0, y0 + p.h]) pts.push(project(p.at[0] + (u * w / 2) * c + (v * d / 2) * s, y, p.at[1] - (u * w / 2) * s + (v * d / 2) * c, cam, VW, VH));
      const pr = { l: Math.min(...pts.map((q) => q.x)) - 6, r: Math.max(...pts.map((q) => q.x)) + 6, t: Math.min(...pts.map((q) => q.y)) - 6, b: Math.max(...pts.map((q) => q.y)) + 6 };
      ids.forEach((tid, i) => { if (rectsHit(pr, r[i])) covered.push(`${pid} ← ${tid}`); });
    }
    assert.deepEqual(covered, [], `줌 ${zoom}: 구역 이름표가 소품을 가린다`);
  }
  // 고양이 이름표: 이름 2~8글자(15px 글꼴) — 고양이를 150초 걷게 하면서, 카메라를 구역마다 두고 본다
  let raw = 0, shownHit = 0, seen = 0, hidden = 0;
  const cams = Object.values(ZONE_TAGS).flatMap(([, at]) => [1, 1.9].map((zoom) => ({ cx: at[0], cz: at[1], zoom })));
  walkTown(5, (w, i) => {
    if (w.kind !== 'cat' || i % 10) return;
    for (const cam of cams) {
      const fixed = Object.keys(ZONE_TAGS).map((id) => zoneRect(id, cam));
      for (const n of [2, 5, 8]) {
        const q = project(w.x, CAT_LABEL_Y, w.z, cam, VW, VH), cw = Math.max(VILLAGE.tags.cat[0], n * 16 + 24);
        if (q.x < -cw || q.x > VW + cw || q.y < -40 || q.y > VH + 40) continue;
        const me = { l: q.x - cw / 2, r: q.x + cw / 2, t: q.y - 26, b: q.y + 8 };
        seen++;
        if (fixed.some((f) => rectsHit(f, me))) raw++;
        const shown = placeBubbles([{ rect: me, p: 0 }], fixed); // ui/town.js placeLabels 가 쓸 규칙 (6.4 의 5)
        if (!shown.length) hidden++;
        if (shown.some((s) => fixed.some((f) => rectsHit(f, s.rect)))) shownHit++;
      }
    }
  });
  assert.ok(raw > 0, `규칙이 없으면 고양이 이름표가 구역 이름표(문 앞 마당)를 덮는다: ${raw}`);
  assert.equal(shownHit, 0, '보이는 이름표 겹침 0');
  assert.ok(seen > 1000 && hidden / seen < 0.2, `숨기는 때는 잠깐: ${hidden}/${seen}`);
});

// ───────── 화면 삼각형 예산 (game/town_lod.js: 뷰 컬링 + 카메라 중심 거리 LOD) ─────────
test('화면 예산 계산: 화면 밖은 안 그림 · 넘으면 먼 GLB 부터 1 → 2 단계 · 다 2 단계로도 넘을 때만 3 단계(비상) · 그래도 넘으면 가장 먼 것부터 숨김 · 코드 도형은 그대로 · 마을 카메라와 같은 화면', () => {
  assert.equal(TOWN_SCREEN_BUDGET, 120000); assert.equal(TOWN_CODE_RESERVE, 25000); assert.equal(TOWN_LAYER_BUDGET, 95000);
  assert.deepEqual(TOWN_LOD_LEVELS.map((l) => l.tris), [Infinity, 2000, 400, 400], '#44 근 · 중 · 원 (8,000 원본 / 2,000 / 400) + 비상(원과 같은 목표, 이음매 넘는 접기 허용)');
  assert.deepEqual(TOWN_LOD_LEVELS.map((l) => !!l.bake), [false, false, false, true], '꼭짓점 색 굽기(텍스처 없이 색만 — 이음매 붙여 단순화)는 마지막 비상 단계만');
  assert.ok(TOWN_LOD_LEVELS.every((l) => !l.permissive), '6차부터 텍스처가 찢어지는 Permissive 접기는 안 쓴다(꽃 · 줄무늬가 색 조각으로 흩어짐 → 굽기로 바꿈)');
  assert.equal(TOWN_PITCH, ISO_PITCH); assert.equal(TOWN_VIEW_UNITS, 22, 'data/town.js PITCH(12-15 아이소메트릭 35°) · VIEW_UNITS 와 같다');
  // 보이는가 = 마을 화면이 쓰는 project()(data/town.js — 직교 35° · 45° 돌림)로 상자 꼭짓점을 찍었을 때 화면에 걸치는가
  const project = isoProject;
  const W = 1280, H = 720;
  for (const zoom of [1, 1.9]) for (let k = 0; k < 400; k++) {
    const r = seeded(k + 1), cam = { cx: r() * 40 - 20, cz: r() * 30 - 15, zoom };
    const x = r() * 70 - 35, z = r() * 50 - 25, w = r() * 3 + 0.2, d = r() * 3 + 0.2, h = r() * 4 + 0.2, box = [x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2];
    const pts = []; for (const X of [box[0], box[1]]) for (const Y of [0, h]) for (const Z of [box[4], box[5]]) pts.push(townProject(X, Y, Z, cam, W, H)); // 지금 마을 카메라(data/town.js)
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const onScreen = Math.max(...xs) >= 0 && Math.min(...xs) <= W && Math.max(...ys) >= 0 && Math.min(...ys) <= H;
    assert.equal(townBoxVisible(box, townView(cam, W, H)), onScreen, `상자 ${box.map((v) => v.toFixed(1))} 카메라 ${JSON.stringify(cam)}`);
  }
  // 줄 세운 GLB 6개(각 10,000 / 2,000 / 400) + 코드 도형 2개(500, 고정 몫 — 하나는 화면 밖) + 화면 밖 GLB 1개
  const it = (key, x, tris, fixed) => ({ key, box: [x - 0.5, x + 0.5, 0, 1, -0.5, 0.5], tris, fixed });
  const items = [...[0, 2, 4, 6, 8, 10].map((x) => it(`g${x}`, x, [10000, 2000, 400])), it('code', 1, [500], true), it('code_far', 300, [500], true), it('far', 200, [10000, 2000, 400])];
  const cam = { cx: 0, cz: 0, zoom: 1 };
  const all = planTownLOD(items, cam, W, H, { budget: 1e9 });
  assert.equal(all.level.far, -1, '화면 밖 GLB 는 안 그림'); assert.equal(all.culled, 1); assert.equal(all.fixed, 1000, '코드 도형은 화면 밖이어도 센다(마을이 한 메시로 합침)');
  assert.equal(all.full, 61000); assert.equal(all.all, 71000); assert.deepEqual(all.byLevel, [6, 0, 0]); assert.equal(all.level.code_far, 0);
  const p = planTownLOD(items, cam, W, H, { budget: 40000 });
  assert.ok(p.tris <= 40000); assert.deepEqual(['g10', 'g8', 'g6', 'g4'].map((k) => p.level[k]), [1, 1, 1, 0], '먼 것부터 1 단계 — 예산 안에 들면 멈춘다(61,000 → 37,000)');
  assert.deepEqual([p.level.g0, p.level.g2, p.level.code], [0, 0, 0], '가운데 가까운 것 · 코드 도형은 원본'); assert.equal(p.dropped, 0);
  const q = planTownLOD(items, cam, W, H, { budget: 6000 });
  assert.ok(q.tris <= 6000); assert.equal(q.level.g10, 2); assert.equal(q.level.code, 0, '코드 도형은 바꿀 판이 없다');
  const z = planTownLOD(items, cam, W, H, { budget: 2500 });
  assert.ok(z.tris <= 2500 && z.dropped > 0 && z.level.g10 === -1, '모두 2 단계로도 넘으면 가장 먼 GLB 부터 숨긴다'); assert.ok(z.level.g0 >= 0 && z.level.code === 0, '가운데 GLB · 코드 도형은 남는다');
  assert.deepEqual(planTownLOD(items, cam, W, H, { budget: 40000 }), p, '같은 화면이면 같은 결과(프레임마다 깜빡이지 않음)');
  // 비상 3 단계(12-14 정원 풍경 4차): 모두 2 단계여도 넘을 때만, 먼 것부터 — 그 전에는 2 단계까지
  const items4 = [...[0, 2, 4, 6, 8, 10].map((x) => it(`g${x}`, x, [10000, 2000, 1000, 400])), it('code', 1, [500], true)];
  const e1 = planTownLOD(items4, cam, W, H, { budget: 7000 });
  assert.ok(e1.tris <= 7000 && e1.byLevel[3] === 0 && e1.dropped === 0, `2 단계 합 6,500 이면 비상 단계 안 씀 (${e1.byLevel})`);
  const e2 = planTownLOD(items4, cam, W, H, { budget: 5000 });
  assert.ok(e2.tris <= 5000 && e2.dropped === 0 && e2.byLevel[2] + e2.byLevel[3] === 6, `넘으면 먼 것만 3 단계 (${e2.byLevel})`);
  assert.deepEqual(['g10', 'g8', 'g6', 'g0'].map((k) => e2.level[k]), [3, 3, 3, 2], '먼 것부터 비상 단계 — 가운데는 2 단계');
});

test('화면 예산 실측(노드): 실제 반입본 GLB 203개(Hyper3D 46종 포함)를 단순화(단계 0/1/2 + 비상 3 꼭짓점 색 굽기) · 후반 상태 GLB 소품 + 바닥 교체 + 땅 설계 GLB(실제 마을 짜임)로 화면비 4 × 줌 0.6 · 1 · 1.9 를 내 땅 끝까지 훑어 이 층 ≤ 95,000 · 원본 그대로면 넘는다', async () => {
  const THREE = await import('../www/vendor/three/three.module.js');
  const { readGLBScene } = await import('./fixtures/town_glb_node.mjs');
  const T = await import('../www/js/game/town_props.js');
  const L = await import('../www/js/game/town_lod.js');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  const glbs = new Map(), lods = {};
  for (const id of manifest.ready) { const sc = readGLBScene(THREE, path.join(ROOT, 'www/assets/models', townPropFile(id))); glbs.set(id, sc); lods[id] = await L.buildTownLODs(THREE, sc); }
  for (const [id, t] of Object.entries(lods)) assert.ok(t.length === 4 && t[1] <= t[0] * 0.5 && t[2] <= t[1] && t[3] <= t[2], `${id}: ${t.join(' / ')}`);
  const sum = (k) => Object.values(lods).reduce((n, t) => n + t[k], 0);
  assert.equal(sum(0), 2270706, '반입본 원본 합계 = 2,270,706 (12-16 2차 Hyper3D 카탈로그 26종 207,395 + 2,063,311: 12-16 Hyper3D 20종 159,747 + 1,903,564: 12-15 4차 넷째 띠 23종 115,923 — 테마 밖 사람 캐릭터 3종 14,986 뺌 + 1,787,641: 12-15 3차 셋째 띠 63종 490,312 + 1,297,329: 12-15 2차 바깥 띠 27종 211,268 + 1,086,061: 이웃 동네 14종 99,264 + 그 전 986,797: 08:56 배치 2종까지 503,330 + 12-14 정기 체크 5종 45,887 + 지면 2차 8종 45,197 + 정원 풍경 3차 9종 51,438 + 4차 17종 94,771 + 5차 7종 39,530 + 6차 새 24종 133,247 · 클로버 새 판 −192 · 해바라기 새 판 +44 + 7차 8종 45,037 + 8차 5종 28,508)'); // 합계 상한은 반입이 늘 때마다 같이 오른다(파일 전체 합) — 실제로 막는 것은 아래 화면 예산(이 층 ≤ 95,000 · 숨김 0)
  assert.ok(sum(1) < 820000 && sum(2) < 400000 && sum(3) < 140000, `단순한 판 합계 ${sum(1)} / ${sum(2)} / 비상 ${sum(3)} (12-16 2차 Hyper3D 카탈로그 26종 뒤 770,287 / 378,042 / 굽기 126,248 ← 12-16 Hyper3D 20종 뒤 696,408 / 326,613 / 굽기 115,806 ← 12-15 4차 넷째 띠 26종(5,000 삼각형) 뒤 640,857 / 289,256 / 굽기 112,451 ← 12-15 3차 셋째 띠 63종 뒤 587,636 / 263,115 / 굽기 101,923 ← 4차 뒤 226,343 / 93,749 / 44,322 → 5차 뒤 242,898 / 100,657 / 47,326 → 6차 뒤 297,641 / 126,448 / 굽기 52,945 → 7차 뒤 317,572 / 135,559 / 굽기 56,066 → 8차 뒤 328,785 / 141,175 / 굽기 58,043 → 12-15 이웃 동네 14종 뒤 358,431 / 152,449 / 굽기 63,952 → 12-15 2차 바깥 띠 27종 뒤 435,873 / 190,687 / 굽기 75,201 — 노드는 텍스처가 없어 색 없이 노멀로만 접은 값)`);
  // 12-15 아이소메트릭 재설계 뒤 실제로 그리는 것 = game/town_layer.js createTownLayer 와 같은 짜임(후반 상태 · 땅 모두):
  //   ① 구역 단계 소품 중 GLB 가 있는 것만(코드 도형 소품은 안 그림) — 자리는 땅 설계(PROP_AT), 바닥 교체 GLB 의 dy 는 그대로
  //   ② 바닥 교체 GLB(zoneBase)  ③ 땅마다 설계한 GLB(plotGLBState → town_scene buildTownGroundGLB)
  //   예전 지면 장식 145곳 · 이웃 동네 145곳(data/town_ground.js)은 재설계 뒤 layer.ground 가 더는 깔지 않는다(town_scene.js) → 예산 계획에서 뺀다.
  //   그 자료(바닥 상자 · 납작함)는 아래에서 데이터로만 그대로 검사한다.
  const Pl = await import('../www/js/data/town_plots.js'), Lay = await import('../www/js/game/town_layer.js');
  const S5 = { ...late(), land: { owned: TOWN_ZONE_IDS.slice() } };
  const kit = T.townPropKit(THREE);
  const propIds = shownProps(TOWN_ZONE_IDS.flatMap((z) => zoneProps(S5, z))).filter((id) => glbs.has(id)); // createTownLayer 와 같이: 갈아 끼운 앞 단계 소품은 안 선다
  const baseIds = TOWN_ZONE_IDS.flatMap((z) => zoneBase(S5, z));
  const over = Object.assign({}, ...baseIds.map((id) => TOWN_BASE[id].glbProps || {}));
  for (const [id, [x, z, rot]] of Object.entries(Pl.PROP_AT)) over[id] = { ...over[id], at: [x, z], rot };
  const { group } = T.buildTownProps(THREE, kit, propIds, glbs, over);
  const base = baseIds.map((id) => T.buildTownBase(THREE, id, glbs)).filter(Boolean);
  const lod = L.attachTownLOD(THREE, [...group.children, ...base]);
  const G = await import('../www/js/data/town_ground.js');
  // 예전 지면 장식 자료: 바닥에 붙고(떠 보이지 않게) 선언한 상자 안 — 자료 검사(그리지는 않음)
  assert.deepEqual(G.groundAccentsShown(late()), G.GROUND_ACCENTS, '후반 상태: 지면 장식 145곳 모두');
  for (const a of G.GROUND_ACCENTS) {
    const o = T.buildTownGroundGLB(THREE, a[0], glbs, a[1], a[2], a[3], a[4]); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o, true), box = G.groundAccentBox(a), tag = `${a[0]} (${a[1]}, ${a[2]})`;
    assert.ok(b.min.y <= 0.005, `${tag}: 바닥 y ${b.min.y.toFixed(3)} — 떠 있음`);
    assert.ok(b.max.y <= box[5] + 0.005 && b.max.y <= G.groundAccentMaxH(a[0]), `${tag}: 위 ${b.max.y.toFixed(3)} ≤ ${box[5].toFixed(3)}`);
    assert.ok(b.min.x >= box[0] - 0.02 && b.max.x <= box[2] + 0.02 && b.min.z >= box[1] - 0.02 && b.max.z <= box[3] + 0.02, `${tag}: 바닥 자리 상자 안`);
  }
  // 땅 설계 GLB: 지면 장식과 같은 복제 · LOD 1 단계부터
  const plots = Pl.plotGLBState(TOWN_ZONE_IDS, Lay.plotState(S5));
  for (const [, id, x, z, rot, s] of plots) { const it = lod.add(T.buildTownGroundGLB(THREE, id, glbs, x, z, rot, s)); assert.ok(it.key.startsWith(`ground:${id}:`) && !it.fixed, it.key); assert.equal(it.tris[0], lods[id][1], `${id}: 단계 1 부터`); }
  assert.equal(lod.items.length, group.children.length + base.length + plots.length, '소품(GLB) + 바닥 교체 + 땅 설계 GLB');
  assert.ok(lod.items.every((x) => !x.fixed), '코드 도형 소품은 그리지 않으므로 고정 몫 없음');
  // 패닝 범위 = ui/town.js clampCam: 내 땅(후반 = 전부) 상자 + PAN_MARGIN
  const OB = Pl.ownedBox(TOWN_ZONE_IDS), TOWN = { x0: OB.x0, x1: OB.x1, z0: OB.z0, z1: OB.z1 }, M = PAN_MARGIN, MX = PAN_MARGIN;
  let before = 0, after = 0, views = 0; const emergency = {};
  for (const ar of [4 / 3, 16 / 9, 19.5 / 9, 21 / 9]) for (const zoom of [ZOOM_MIN, 1, 1.9]) {
    const h = 720, w = Math.round(h * ar), hh = 11 / zoom, vw = 2 * hh * ar, vd = (2 * hh) / Math.sin(TOWN_PITCH);
    const lim = (lo, hi, span, m) => { const a = lo + span / 2 - m, b = hi - span / 2 + m; return a > b ? [(lo + hi) / 2, (lo + hi) / 2] : [a, b]; };
    const [xa, xb] = lim(TOWN.x0, TOWN.x1, vw, MX), [za, zb] = lim(TOWN.z0, TOWN.z1, vd, M);
    for (let cx = xa; cx <= xb + 1e-9; cx += 1) for (let cz = za; cz <= zb + 1e-9; cz += 1) {
      const p = planTownLOD(lod.items, { cx, cz, zoom }, w, h); views++;
      before = Math.max(before, p.full); after = Math.max(after, p.tris);
      assert.ok(p.tris <= TOWN_LAYER_BUDGET && p.dropped === 0, `${w}×${h} 줌 ${zoom} (${cx}, ${cz}): ${p.tris} · 숨김 ${p.dropped}`);
      // 비상 3 단계(꼭짓점 색 굽기 — 텍스처 없이 색만, 찢어짐 없음)는 줌 1 전체 보기에서만: 4:3 은 0, 16:9 는 가장 먼 35개 이하, 19.5:9 · 21:9 는 75개 이하.
      // 줌 1.9(가까이 볼 때)는 어느 화면비든 2 단계까지로 예산 안(6차: 지면 장식 125곳 — 5차 90곳까지는 16:9 도 0, 초광폭 20 이하였다 → 6차 14 / 50 →
      // 7차 138곳: 노드 26 · 52 · 63, 브라우저 28 · 54 · 65 → 8차 145곳: 노드 29 · 59 · 71 — 굽기 판은 색 · 윤곽을 지키고(시각 검수) 화면 가장자리 것만이라 상한을 실측 + 여유로)
      // 핀치 줌 가장 멀리(ZOOM_MIN 0.75, 12-15 2차): 화면이 넓어 더 많이 굽는다 — 실측 4:3 74 · 16:9 122 · 19.5:9 159 · 21:9 160 → 상한 180(숨김 0 · 예산 안은 그대로)
      // 12-15 4차 넷째 띠 30곳(x 60 ~ 65.5): 4:3 줌 1 로 동쪽 끝까지 밀면 셋째 · 넷째 띠가 한 화면 — 실측 4:3 8 · 16:9 29 · 19.5:9 57 · 21:9 70 → 4:3 상한 12
      // 12-15 아이소메트릭 카메라(35° · 45° 돌림): 한 화면이 대각선으로 넓어져 줌 1 실측 4:3 24 · 16:9 68 · 19.5:9 101 · 21:9 111,
      // 가장 멀리(ZOOM_MIN 0.8 — 0.75 면 초광폭에서 1곳 숨김) 74 · 124 · 159 · 169 → 상한 28 · 75 · 120 · 180(예산 · 숨김 0 은 그대로)
      const cap = zoom < 1 ? 180 : zoom !== 1 ? 0 : ar < 1.5 ? 28 : ar < 2 ? 75 : 120;
      emergency[`${w}z${zoom}`] = Math.max(emergency[`${w}z${zoom}`] || 0, p.byLevel[3]);
      assert.ok(p.byLevel[3] <= cap, `${w}×${h} 줌 ${zoom} (${cx}, ${cz}): 비상 단계 ${p.byLevel[3]} ≤ ${cap}`);
    }
  }
  assert.ok(before > TOWN_LAYER_BUDGET, `컬링만으로는 넘는다(${before})`); assert.ok(after + TOWN_CODE_RESERVE <= TOWN_SCREEN_BUDGET);
  // 12-15 재설계 뒤(지면 장식 · 이웃 동네를 안 깖) 줌 1 은 비상 단계 0 — 비상 단계는 가장 멀리 본 초광폭에서만 쓰고, 그때도 숨기지 않는다(위 dropped 0)
  assert.ok(emergency[`1680z${ZOOM_MIN}`] > 0 && emergency[`1560z${ZOOM_MIN}`] > 0, `초광폭 가장 먼 보기는 비상 단계를 쓴다(숨기지 않고 가장 먼 것만): ${JSON.stringify(emergency)}`);
  assert.ok(['960z1', '1280z1', '1560z1', '1680z1'].every((k) => emergency[k] === 0), `줌 1 은 비상 단계 없이 예산 안: ${JSON.stringify(emergency)}`);
  assert.ok(views > 1000);
  kit.dispose();
});

// ───────── 지면(data/town_ground.js · game/town_ground.js): 12-14 09:04 "마을 배경이 그냥 찰흙 덩어리 같음" ─────────
const G_MAP = { nodes: NODES, roads: ROADS, roadW: 4, roadX: ROAD_X, roadZ: ROAD_Z, zones: ZONE_RECT };
const G_POND = { x: -13.5, z: 15.5, rx: 3.9, rz: 2.9 }; // 마을 브랜치 연못(타원)
/** 지면 장식 → 상자 [x0, z0, x1, z1, y0, y1] (풀숲 높이 = 반지름 × 1.35 · 위 꽃 포함, 풀포기 = 잎 0.42 × 크기 · 퍼짐 0.2 × 크기) */
const groundDecor = (G) => [
  ...G.GROUND_BEDS.map(([x, z, w, d], i) => [`꽃밭 ${i}`, [x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, G.GROUND_Y.bed]]),
  ...G.GROUND_BUSHES.map(([x, z, r], i) => [`풀숲 ${i}`, [x - r, z - r, x + r, z + r, 0, r * 1.35]]),
  ...G.GROUND_TUFTS.map(([x, z, k], i) => [`풀포기 ${i}`, [x - 0.2 * k, z - 0.2 * k, x + 0.2 * k, z + 0.2 * k, 0, 0.42 * k]]),
  ...G.GROUND_FILL_BUSHES.map(([x, z, r], i) => [`채움 풀숲 ${i}`, [x - r, z - r, x + r, z + r, 0, r * 1.35]]), // 12-14 "마을이 초라함" 채움(tools/gen_ground_fill.mjs)
  ...G.GROUND_FILL_TUFTS.map(([x, z, k], i) => [`채움 풀포기 ${i}`, [x - 0.2 * k, z - 0.2 * k, x + 0.2 * k, z + 0.2 * k, 0, 0.42 * k]]),
  ...G.GROUND_FILL_TREES.map((t, i) => [`채움 나무 ${i}`, G.fillTreeBox(t)]),
  ...G.GROUND_FILL_FLOWERS.map((f, i) => [`꽃무더기 ${i}`, G.fillFlowerBox(f)]), // 12-15 2차 채움: 꽃송이 셋 달린 풀포기 // 12-15 2차 채움: 작은 동그란 나무(높이 상한 GROUND_TREE_MAX_H)
  ...G.GROUND_ACCENTS.map((a, i) => [`지면 장식 GLB ${i} ${a[0]}`, G.groundAccentBox(a)]), // 자갈 돌길 조각 · 들풀 꽃 패치 · 둥근 꽃밭 + 지면 2차 4종 + 정원 풍경 3차 7종 + 4차 14종 + 5차 7종(후반 90곳 전부)
];

test('지면 길 띠: 마을 길(ROADS) 자리 그대로 · 큰길 두 띠(동서 · 남북)는 연석이 끊기지 않게 한 띠씩 · 포장 구역 샛길은 돌길, 잔디 구역은 흙길 · 횡단보도 7줄', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const P = G.groundPaths(G_MAP);
  assert.equal(P.main.length, 2);
  const [ew, ns] = P.main;
  assert.deepEqual([ew.axis, ew.rect[1], ew.rect[3]], ['x', ROAD_Z - ROAD_HALF, ROAD_Z + ROAD_HALF]);
  assert.deepEqual([ns.axis, ns.rect[0], ns.rect[2]], ['z', ROAD_X - ROAD_HALF, ROAD_X + ROAD_HALF]);
  // 길마다 두 끝 노드가 어느 한 띠 안에 있다(그래프 그대로)
  const inS = ([x, z], r) => x >= r[0] - 1e-9 && x <= r[2] + 1e-9 && z >= r[1] - 1e-9 && z <= r[3] + 1e-9;
  // 길마다 선분 위 점(0.25 간격)이 모두 어느 띠 안에 있다(그래프 그대로 · 큰길 교차로는 동서 띠가 덮는다)
  for (const [a, b] of ROADS) {
    const A = NODES[a], B = NODES[b], n = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 0.25);
    for (let i = 0; i <= n; i++) { const pt = [A[0] + ((B[0] - A[0]) * i) / n, A[1] + ((B[1] - A[1]) * i) / n]; assert.ok([...P.main, ...P.side].some((s) => inS(pt, s.rect)), `길 ${a}-${b} 의 ${pt} 이 띠로 덮인다`); }
  }
  assert.equal(P.side.length, ROADS.filter(([a, b]) => !(NODES[a][1] === ROAD_Z && NODES[b][1] === ROAD_Z) && !(NODES[a][0] === ROAD_X && NODES[b][0] === ROAD_X)).length);
  for (const s of P.side) {
    const zone = G.zoneAt(ZONE_RECT, ...s.end);
    assert.equal(s.kind, G.PAVED.has(G.GROUND_SURFACE[zone]) ? 'stone' : 'dirt', `샛길 → ${zone}`);
    assert.ok(s.w < 4, '샛길은 큰길보다 좁다');
  }
  assert.ok(P.side.some((s) => s.kind === 'stone') && P.side.some((s) => s.kind === 'dirt'));
  assert.equal(P.zebra.length, 7);
  for (const z of P.zebra) assert.ok(z[1] >= ew.rect[1] && z[3] <= ew.rect[3] && Math.abs((z[0] + z[2]) / 2 - NODES.yardG[0]) <= 1.81, '횡단보도는 가게 앞 길목 큰길 안');
  // 구역 바닥: 포장 6곳 · 공원 · 농장 · 이웃 마을은 잔디 그대로(예전 살구색 판 대신)
  assert.deepEqual(Object.keys(G.GROUND_SURFACE).sort(), ['bakery', 'front', 'lot', 'plaza', 'shops', 'station']);
  for (const id of Object.keys(G.GROUND_SURFACE)) assert.ok(ZONE_RECT[id], id);
  // 층 높이: 구역 < 샛길 < 큰길 < 교차로 < 횡단보도, 마을 원래 길 높이(0.08~0.1)보다 높지 않다 → 소품 바닥이 묻히지 않는다
  const Y = G.GROUND_Y;
  assert.ok(Y.base < Y.detail && Y.detail < Y.zoneEdge && Y.zoneEdge < Y.zone && Y.zone < Y.side && Y.side < Y.cap && Y.cap < Y.main && Y.main < Y.patch && Y.patch < Y.zebra && Y.zebra <= 0.08);
});

test('지면 장식 겹침 0: 꽃밭 15 · 풀숲 18 · 풀포기 72 · 지면 장식 GLB 145 이 길 · 걷는 띠(차선 + 몸) · 쉬는 자리 · 포장 구역 · 소품(전 단계 · 예약 자리 · GLB 건물 자리) · 바닥 교체 · 마을 건물/장식(가게 1~5단계) · 연못과 안 겹친다', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const P = G.groundPaths(G_MAP), decor = groundDecor(G);
  assert.deepEqual([G.GROUND_BEDS.length, G.GROUND_BUSHES.length, G.GROUND_TUFTS.length, G.GROUND_ACCENTS.length], [15, 18, 72, 145], '6차: 지면 장식 36곳을 깔고 그 자리 풀숲 16 · 풀포기 33 을 걷음, 7차: 12곳 · 풀숲 5 · 풀포기 8, 8차: 7곳 · 풀숲 3 · 풀포기 7');
  assert.deepEqual([G.GROUND_FILL_BUSHES.length, G.GROUND_FILL_TUFTS.length, G.GROUND_FILL_TREES.length, G.GROUND_FILL_FLOWERS.length], [43, 120, 31, 41], '12-14 "마을이 초라함": 채움 풀숲 35 · 풀포기 60 → 12-15 2차 채움 풀숲 +4 · 풀포기 +60 · 나무 23 · 꽃무더기 26 → 3차 이웃 마을 나무 +8 · 꽃무더기 +15 · 풀숲 +4 (tools/gen_ground_fill.mjs, 같은 규칙 + 마을 상자 높이)');
  const grow = (b, p) => [b[0] - p, b[1] - p, b[2] + p, b[3] + p];
  const band = LANE_MAX + BODY_R + 0.1; // 걷는 것의 중심은 길 중심선에서 차선만큼 비킨다 + 몸 반지름
  const walk = ROADS.map(([a, b]) => { const A = NODES[a], B = NODES[b]; return [`길 ${a}-${b}`, [Math.min(A[0], B[0]) - band, Math.min(A[1], B[1]) - band, Math.max(A[0], B[0]) + band, Math.max(A[1], B[1]) + band]]; });
  for (const [n, [rx, rz]] of Object.entries(REST)) { const [x, z] = NODES[n]; walk.push([`쉬는 자리 ${n}`, [x - rx - BODY_R, z - rz - BODY_R, x + rx + BODY_R, z + rz + BODY_R]]); }
  const props = [...Object.entries(TOWN_PROPS), ...Object.entries(RESERVED_AT), ...Object.entries(TOWN_BASE).filter(([, b]) => b.at)]
    .map(([id, p]) => [`소품 ${id}`, footBox({ ...p, foot: p.foot || p.fit }, 0.3)]);
  for (const b of Object.values(TOWN_BASE)) for (const [id, o] of Object.entries(b.glbProps || {})) if (o.at) props.push([`GLB 건물 자리 ${id}`, footBox({ ...TOWN_PROPS[id], at: o.at, foot: TOWN_PROPS[id].foot || TOWN_PROPS[id].fit }, 0.3)]);
  // 마을 건물/장식은 높이까지 본다(12-15 3차): 지붕(바닥 2.2 m 이상)의 바닥 상자가 집 사이 잔디까지 덮어 낮은 장식을 막던 것 —
  //   장식 꼭대기보다 높이 떠 있는 상자는 부딪히지 않고, 화면에서 가리는지는 아래 '화면 가림 0' 검사가 본다
  const solids = ['1', '2', '3', '4', '5'].flatMap((l) => villageSolids(l)).map((v) => [`마을 ${v[6]} ${v.slice(0, 2)}`, grow(v, 0.3), v[4]]);
  const blocks = [
    ...[...P.main, ...P.side].map((s) => [`${s.kind} 길`, grow(s.rect, 0.2)]),
    ...Object.entries(G.GROUND_SURFACE).map(([id]) => [`포장 ${id}`, grow(ZONE_RECT[id], 0.2)]),
    ...walk, ...props, ...solids,
  ];
  const hits = [];
  for (const [name, b] of decor) {
    assert.ok(b[0] >= -32 && b[2] <= 32 && b[1] >= -22 && b[3] <= 22, `${name}: 마을 안`);
    const maxH = name.startsWith('지면 장식 GLB') ? G.groundAccentMaxH(name.split(' ').pop()) : name.startsWith('채움 나무') ? G.GROUND_TREE_MAX_H : G.GROUND_DECOR_MAX_H;
    assert.ok(b[5] <= maxH + 1e-9, `${name}: 높이 ${b[5].toFixed(2)} ≤ ${maxH}`);
    for (const [who, r, y0 = -1] of blocks) if (overlap(b, r) && y0 < b[5]) hits.push(`${name} ↔ ${who}`);
    const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, ex = (b[2] - b[0]) / 2 + 0.3, ez = (b[3] - b[1]) / 2 + 0.3;
    if (((cx - G_POND.x) / (G_POND.rx + ex)) ** 2 + ((cz - G_POND.z) / (G_POND.rz + ez)) ** 2 < 1) hits.push(`${name} ↔ 연못`);
  }
  for (let i = 0; i < decor.length; i++) for (let j = i + 1; j < decor.length; j++) if (overlap(decor[i][1], decor[j][1])) hits.push(`${decor[i][0]} ↔ ${decor[j][0]}`);
  assert.deepEqual(hits, [], '지면 장식 겹침');
  // 검사가 실제로 잡는지: 큰길 한가운데 · 샛길 위 · 소품 자리 · 쉬는 자리에 둔 장식은 걸린다
  const probe = (x, z) => { const b = [x - 0.3, z - 0.3, x + 0.3, z + 0.3]; return blocks.filter(([, r]) => overlap(b, r)).map(([w]) => w); };
  // 높이 규칙이 실제로 잡는지: 집 벽(바닥 0) 자리의 낮은 장식은 걸리고, 같은 집 지붕 처마 밑(벽 밖 · 지붕 바닥 2.2 m)은 안 걸린다
  const wallAt = [10.5, 10.2, 0.4], eaveAt = [13.2, 13.6, 0.4], hitAt = ([x, z, h]) => blocks.filter(([w, r, y0 = -1]) => w.startsWith('마을') && overlap([x - 0.2, z - 0.2, x + 0.2, z + 0.2], r) && y0 < h).length;
  assert.ok(hitAt(wallAt) > 0 && blocks.some(([w, r, y0]) => w.startsWith('마을') && y0 >= 2 && overlap([eaveAt[0] - 0.2, eaveAt[1] - 0.2, eaveAt[0] + 0.2, eaveAt[1] + 0.2], r)), '집 벽은 잡고, 처마 상자는 높이로 거른다');
  assert.ok(probe(0, ROAD_Z).length && probe(...P.side[0].end).length && probe(...TOWN_PROPS.park_waffle_wheel.at).some((w) => w.includes('park_waffle_wheel')) && probe(...NODES.plaza).some((w) => w.includes('쉬는 자리')));
  // 꽃밭은 마을 한가운데 띠(큰길 양옆)에 주로 — 북쪽 끝에 몰리지 않게(그림 확인 후 고친 점)
  assert.ok(G.GROUND_BEDS.filter(([, z]) => Math.abs(z - ROAD_Z) < 11.5).length >= 11);
});

test('지면 장식 화면 가림 0: 카메라(남쪽 위 55°) 쪽에서 풀숲 · 풀포기 · 꽃밭 · 지면 장식 GLB 가 소품을 가리지 않고, 장식 자신도 마을 건물 · 나무 · 소품에 숨지 않는다', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const decor = groundDecor(G), decorShapes = decor.map(([, b]) => viewShape([...b, '#decor']));
  const ids = Object.keys(TOWN_PROPS).filter((id) => TOWN_PROPS[id].mount !== 'air');
  const over = ids.map((id) => [id, viewHidden(propBox3(TOWN_PROPS[id]), decorShapes)]).filter(([, f]) => f > 0);
  assert.deepEqual(over.map(([id, f]) => `${id} ${(f * 100).toFixed(0)}%`), [], '장식이 소품을 가림');
  const scene = [...['1', '2', '3', '4', '5'].flatMap((l) => VILLAGE.shopLv[l]), ...VILLAGE.all].map(viewShape).concat(EDGE_FOREST)
    .concat(Object.values(TOWN_PROPS).map((p) => viewShape([...propBox3(p), '#prop'])));
  const hid = decor.filter(([, b]) => b[5] > 0.1).map(([n, b]) => [n, viewHidden(b, scene)]).filter(([, f]) => f > 0);
  assert.deepEqual(hid.map(([n, f]) => `${n} ${(f * 100).toFixed(0)}%`), [], '장식이 건물 · 나무 · 소품 뒤에 숨음');
  // 검사가 실제로 잡는지: 12-14 지면 2차 처음 자리 — 흙길 3곳(남쪽 둘레 숲 갓 · 가게 5단계 별관 지붕 뒤) · 정기 체크 둥근 꽃밭 2곳(남쪽 둘레 숲)은 걸린다
  for (const a of [['ground_dirt_path', -0.5, 21, 0, 0.85], ['ground_dirt_path', -5.75, 21, 0, 1], ['ground_dirt_path', 3.75, -15.5, 1.57, 0.85], ['ground_flower_bed', -3.25, 20.75, 0, 1], ['ground_flower_bed', -11.75, 21.25, 0, 1]]) {
    const f = viewHidden(G.groundAccentBox(a), scene); assert.ok(f > 0.3, `${a.join(', ')} 옛 자리: 가림 ${(f * 100).toFixed(0)}% — 검사가 잡아야 함`);
  }
  assert.ok(viewHidden(G.groundAccentBox(['ground_dirt_path', 3.75, -15.5, 1.57, 0.85]), [...VILLAGE.shopLv['5'], ...VILLAGE.all].map(viewShape)) > 0.3, '별관 지붕(가게 5단계 높이 10.4)은 광선 높이 12 까지라 잡힌다');
});

test('지면 장식 × 걷기: 손님 · 고양이 · 수레 · 알바생이 150초 동안 꽃밭 · 풀숲 · 풀포기 · 지면 장식 GLB 를 한 번도 안 밟는다 (가게 1~5단계, 시드 고정)', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const decor = groundDecor(G);
  const hits = {};
  let samples = 0;
  for (let lv = 1; lv <= 5; lv++) walkTown(lv, (w) => { samples++; for (const [n, b] of decor) if (bodyHits(w, b)) hits[`${w.kind} ↔ ${n}`] = (hits[`${w.kind} ↔ ${n}`] || 0) + 1; }, lv + 100, lv);
  assert.deepEqual(hits, {}, '걷다가 장식을 밟음');
  assert.ok(samples > 60000, `표본 ${samples}`);
});

// ───────── 12-14 정원 풍경 4차(정기 체크 12:21 ~ 12:56 대기열 18종 → 17종 반입, 수국 덤불 탈락) ─────────
const G4P = ['front_bench', 'front_flowerbed', 'lot_planters'];
const G4G = ['ground_cobble_square', 'ground_mossy_path', 'ground_clover_round', 'ground_tulip', 'ground_flower_lane', 'ground_reed_pond', 'ground_lavender_round', 'ground_sunflower', 'ground_rose_bush', 'ground_shrub_cluster', 'ground_flower_hedge'];
const G4T = ['ground_cherry_tree', 'ground_maple_tree', 'ground_shade_tree'];
const G5G = ['ground_daisy_meadow', 'ground_cosmos_meadow', 'ground_mushroom_grove'];
const G5T = ['ground_pine_trees', 'ground_willow_pond', 'ground_bamboo_grove', 'ground_stone_well'];
// 6차(12-14 정기 체크 13:25 ~ 14:22 대기열 24종): 납작한 지면 장식 16종 + 키 큰 지면 장식 8종
const G6G = ['ground_flat_stones', 'ground_stone_pond', 'ground_vegetable_garden', 'ground_garden_lantern', 'ground_strawberry', 'ground_arch_bridge', 'ground_log_bench', 'ground_poppy_meadow',
  'ground_garden_fence', 'ground_moss_rock', 'ground_rose_shrub', 'ground_beehive', 'ground_tulip_meadow', 'ground_pumpkin', 'ground_ivy_wall'];
const G6T = ['ground_birdhouse', 'ground_wheelbarrow', 'ground_signpost', 'ground_market_stall', 'ground_lavender_stalks', 'ground_daffodil', 'ground_fern_grove', 'ground_apple_tree'];
const G6X = ['ground_flower_wagon']; // 13:50 꽃 짐수레 — 목록 끝(6차 정리 뒤 반입 결정)
// 7차(12-14 정기 체크 14:29 · 14:38 대기열 8종): 납작한 지면 장식 5종 + 키 큰 지면 장식 3종
const G7G = ['ground_mushroom_ring', 'ground_garden_fountain', 'ground_mailbox', 'ground_herb_garden', 'ground_clothesline'];
const G7T = ['ground_windmill', 'ground_cat_statue', 'ground_gazebo'];
// 8차(12-14 정기 체크 14:53 대기열 5종): 납작한 지면 장식 3종 + 키 큰 지면 장식 2종
const G8G = ['ground_lantern_rocks', 'ground_clay_oven', 'ground_milk_crate'];
const G8T = ['ground_blossom_tree', 'ground_wooden_swing'];

test('Tripo 12-14 정기 체크 정원 풍경 4차 17종: 받은 파일 바이트 그대로 · 코드 소품 자리 3곳(벤치 · 발바닥 화단 · 토분 셋)을 GLB 로 · 지면 장식 11종 + 나무 3종 32곳(구역 사이 잔디 · 가게 단계 연동) · 납작함 · 나무는 장식 · 소품을 가리지 않음 · 수국 덤불 탈락 · 미등록 Drive 파일 반입 안 함', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const dir = path.join(ROOT, 'www/assets/models'), manifest = JSON.parse(fs.readFileSync(path.join(dir, 'town.json'), 'utf8'));
  const DRIVE = {
    front_bench: ['wooden_park_bench.glb', 608848], front_flowerbed: ['cat_paw_flower_bed.glb', 578628], lot_planters: ['terracotta_flower_pot_cluster.glb', 574864],
    ground_cobble_square: ['cobblestone_path_patch.glb', 615132], ground_mossy_path: ['mossy_stone_path_curve.glb', 510168], ground_clover_round: ['clover_grass_patch.glb', 509596],
    ground_tulip: ['tulip_flower_patch.glb', 577660], ground_flower_lane: ['flower_lane_patch.glb', 598188], ground_reed_pond: ['pond_reed_edge_patch.glb', 595116],
    ground_lavender_round: ['lavender_round_patch.glb', 544808], ground_sunflower: ['sunflower_patch.glb', 711588], ground_rose_bush: ['rose_flower_patch.glb', 612948],
    ground_shrub_cluster: ['round_shrub_cluster.glb', 510820], ground_flower_hedge: ['round_flower_hedge_bush.glb', 720016],
    ground_cherry_tree: ['cherry_blossom_tree.glb', 444480], ground_maple_tree: ['autumn_maple_tree.glb', 579512], ground_shade_tree: ['tree_shade_bench.glb', 513632],
  };
  assert.deepEqual(Object.keys(DRIVE), [...G4P, ...G4G, ...G4T]);
  const i4 = manifest.ready.indexOf('front_bench');
  assert.deepEqual(manifest.ready.slice(i4, i4 + 17), Object.keys(DRIVE), 'ready 의 4차 17개(5차 7개 앞)');
  for (const [id, [name, bytes]] of Object.entries(DRIVE)) {
    if (id !== 'ground_sunflower') assert.equal(fs.statSync(path.join(dir, `town_${id}.glb`)).size, bytes, `${id}: Drive ${name} 바이트 그대로`); // 해바라기는 6차에 같은 슬롯 새 판(sunflower_patch_v2)으로 덮어씀 — 6차 검사
    assert.ok(manifest._intake[id].includes(name) && manifest._intake[id].includes(bytes.toLocaleString('en-US')), `${id}: 받은 이름 · 바이트 기록`);
    assert.ok(manifest._upload.includes(name), `${id}: Drive 업로드 기록`);
  }
  // 검수 탈락 · 미등록: 수국 덤불은 시각 검수 탈락(파일 · 자리 없음), 04:01 · 04:15 · 04:25 UTC 에 올라온 파일은 대기열 등록 전이라 받지 않음
  const files = fs.readdirSync(dir);
  for (const n of ['hydrangea']) assert.ok(!files.some((f) => f.includes(n) && !/hamlet_/.test(f)), `${n}: 지면 장식으로는 저장소에 없음`); // 12-15 4차: 사용자 "321개 전부 반영" — 2차 · 3차 대조 때 뺀 것은 이웃 동네 넷째 띠(town_hamlet_*)로만 들어감 // 04:01 · 04:16 UTC 7종은 5차로 반입(아래)
  assert.ok(!Object.keys(TOWN_GROUND_GLB).some((id) => /hydrangea/.test(id)) && !Object.keys(TOWN_PROPS).some((id) => /hydrangea/.test(id)), '자리도 없음');
  assert.match(manifest._pending.tripo_texture, /12-14 정기 체크 정원 풍경 4차 17종 반입 완료.*수국 덤불\(hydrangea_bush_patch\.glb.*시각 검수 탈락.*반입 안 함.*daisy_meadow_patch · bamboo_grove_patch · pine_tree_cluster · willow_tree_pond.*받지 않음/);
  // 색 보정: 형광 연두 받침 · 짙은 잎 · 주황 돌만(파일은 그대로)
  for (const id of ['ground_mossy_path', 'ground_cobble_square', 'ground_shade_tree', 'ground_cherry_tree', 'ground_rose_bush', 'ground_flower_hedge', 'ground_clover_round', 'front_bench', 'lot_planters']) {
    assert.ok(manifest.grade[id]?._note.startsWith('12-14 정기 체크 정원 풍경 4차') && manifest.grade[id]._note.endsWith('파일은 바이트 그대로'), `${id}: grade`);
    assert.equal(townGradeCheck(manifest.grade[id]), null, `${id}: grade 값이 범위 안`);
  }
  assert.ok(!G4G.concat(G4T, G4P).some((id) => manifest.matte?.[id]), '금속 채널 평균 0.05 이하 → matte 없음');
  // 코드 소품 자리 3곳 → GLB(이름 · 자리 · 크기만 바꿈, 코드 도형 폴백 그대로) — GLB 가 상자를 채움
  for (const id of G4P) {
    const p = TOWN_PROPS[id];
    assert.ok(p.mount === 'ground' && TOWN_RECIPES.includes(id) && !TOWN_PROP_RESERVED[id], `${id}: 땅 소품 · 코드 도형 폴백`);
    const buf = fs.readFileSync(path.join(dir, townPropFile(id))), n = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
    const a = g.accessors[g.meshes[0].primitives[0].attributes.POSITION], sz = [0, 1, 2].map((k) => a.max[k] - a.min[k]);
    const lim = [p.foot[0], p.h, p.foot[1]], k = Math.min(...lim.map((l, i) => l / sz[i])), fill = lim.map((l, i) => (sz[i] * k) / l);
    assert.ok(fill.filter((f) => f >= 0.95).length >= 2, `${id}: 상자를 채움 ${fill.map((f) => f.toFixed(2))}`);
  }
  assert.equal(TOWN_PROPS.front_flowerbed.name, '발바닥 화단');
  assert.match(ZONE_STAGES.front.stages.find((st) => st.props?.includes('front_flowerbed')).hint, /고양이 발바닥 화단/);
  // 지면 장식 종류: 나무 3종만 tree(높이 상한 2 m), 나머지는 0.65 m. 둥근 클로버는 세로 원반이라 눕힘(-0.86 rad) · 흙 받침을 묻음
  for (const id of [...G4G, ...G4T]) {
    const tall = G4T.includes(id) || id === 'ground_sunflower'; // 6차 해바라기 새 판은 키가 커서 키 큰 지면 장식
    assert.equal(!!TOWN_GROUND_GLB[id].tree, tall, `${id}: tree`);
    assert.equal(G.groundAccentMaxH(id), tall ? G.GROUND_TREE_MAX_H : G.GROUND_DECOR_MAX_H);
    assert.equal(TOWN_GROUND_GLB[id].minLevel, 1);
  }
  assert.equal(G.GROUND_TREE_MAX_H, 2);
  const cl = TOWN_GROUND_GLB.ground_clover_round;
  assert.ok(cl.tilt[0] < -0.8 && cl.tilt[0] > -0.95 && cl.tilt[1] === 0 && cl.tilt[2] === 0 && cl.sink > 0.25, '둥근 클로버: 눕히고 흙 받침을 묻음');
  for (const id of Object.keys(TOWN_GROUND_GLB)) if (![...G4T, ...G5T, ...G6T, ...G7T, ...G8T, 'ground_sunflower'].includes(id)) assert.ok(!TOWN_GROUND_GLB[id].tree, `${id}: 낮은 장식`);
  // 32곳: 모두 구역 사이 잔디(성장 = 가게 단계), 종류마다 2 ~ 3곳
  const four = G.GROUND_ACCENTS.slice(42, 74);
  assert.equal(four.length, 32);
  const count = (id) => four.filter(([k]) => k === id).length;
  assert.deepEqual([...G4G, ...G4T].map(count), [2, 3, 3, 3, 2, 2, 2, 2, 2, 2, 3, 2, 2, 2]);
  for (const a of four) {
    assert.ok([...G4G, ...G4T].includes(a[0]) && a[5] >= 1 && a[5] <= 5, `${a[0]}: 4차 GLB · 가게 단계 문턱`);
    assert.equal(G.zoneAt(ZONE_RECT, a[1], a[2]), null, `${a[0]} (${a[1]}, ${a[2]}): 구역 사이 잔디`);
    const b = G.groundAccentBox(a), h = b[5];
    if (G4T.includes(a[0])) assert.ok(h > 1.4 && h < 1.85, `${a[0]}: 나무 높이 ${h.toFixed(2)}`);
    else if (a[0] === 'ground_sunflower') assert.ok(h > 0.6 && h < 0.75, `해바라기 새 판(6차): ${h.toFixed(2)}`);
    else assert.ok(h <= 0.65 && h > 0.05, `${a[0]}: 낮게 깔림 ${h.toFixed(2)}`);
  }
  assert.ok(four.filter(([k]) => G4T.includes(k)).every((a) => a[5] >= 1) && four.filter((a) => a[5] === 1).length === 10, '처음(가게 1단계)부터 10곳 · 나머지는 가게 단계마다');
  // 나무(키 큰 지면 장식)는 카메라 쪽에서 다른 지면 장식 · 꽃밭 · 풀숲 · 소품을 가리지 않는다(나무를 꽉 찬 상자로 봐도)
  const trees = four.filter(([k]) => G4T.includes(k)).map((a) => viewShape([...G.groundAccentBox(a), '#tree']));
  const low = groundDecor(G).filter(([n]) => ![...G4T, ...G5T].some((t) => n.endsWith(` ${t}`))); // 5차 나무는 아래 5차 검사
  const hid = low.map(([n, b]) => [n, viewHidden(b, trees)]).filter(([, f]) => f > 0);
  assert.deepEqual(hid.map(([n, f]) => `${n} ${(f * 100).toFixed(0)}%`), [], '나무가 장식을 가림');
  const props = Object.entries(TOWN_PROPS).filter(([, p]) => p.mount !== 'air').map(([id, p]) => [id, viewHidden(propBox3(p), trees)]).filter(([, f]) => f > 0);
  assert.deepEqual(props, [], '나무가 소품을 가림');
  // 검사가 실제로 잡는지: 나무 바로 북쪽(카메라 반대쪽)에 둔 장식은 가려진다
  const t0 = four.find(([k]) => k === 'ground_cherry_tree');
  assert.ok(viewHidden(G.groundAccentBox(['ground_tulip', t0[1], t0[2] - 1.6, 0, 0.85]), trees) > 0.3, '나무 뒤 장식은 잡힌다');
});

// ───────── 12-14 정원 풍경 5차(정기 체크 13:02 · 13:13 · 13:17 대기열 7종) ─────────
test('Tripo 12-14 정기 체크 정원 풍경 5차 7종: 받은 파일 바이트 그대로 · 지면 장식 3종(데이지 · 코스모스 들판 · 빨간 버섯 숲) + 키 큰 지면 장식 4종(소나무 · 버드나무 연못 · 대나무 · 돌우물) 16곳(구역 사이 잔디 · 가게 단계 연동) · 꽃 들판은 납작 · 나무는 장식 · 소품을 가리지 않음 · 풀포기 18개 정리 · 다음 대기열은 아직 없음', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const dir = path.join(ROOT, 'www/assets/models'), manifest = JSON.parse(fs.readFileSync(path.join(dir, 'town.json'), 'utf8'));
  const DRIVE = {
    ground_daisy_meadow: ['daisy_meadow_patch.glb', 663988], ground_cosmos_meadow: ['cosmos_meadow_patch.glb', 688492], ground_mushroom_grove: ['mushroom_grove_patch.glb', 637132],
    ground_pine_trees: ['pine_tree_cluster.glb', 575448], ground_willow_pond: ['willow_tree_pond.glb', 539516], ground_bamboo_grove: ['bamboo_grove_patch.glb', 527780], ground_stone_well: ['stone_well_patch.glb', 566600],
  };
  assert.deepEqual(Object.keys(DRIVE), [...G5G, ...G5T]);
  const i5 = manifest.ready.indexOf('ground_daisy_meadow'), k5 = Object.keys(TOWN_GROUND_GLB).indexOf('ground_daisy_meadow');
  assert.deepEqual(manifest.ready.slice(i5, i5 + 7), Object.keys(DRIVE), 'ready 의 5차 7개(6차 앞)');
  assert.deepEqual(Object.keys(TOWN_GROUND_GLB).slice(k5, k5 + 7), Object.keys(DRIVE), 'TOWN_GROUND_GLB 의 5차 7개(6차 앞)');
  for (const [id, [name, bytes]] of Object.entries(DRIVE)) {
    assert.equal(fs.statSync(path.join(dir, `town_${id}.glb`)).size, bytes, `${id}: Drive ${name} 바이트 그대로`);
    assert.ok(manifest._intake[id].includes(name) && manifest._intake[id].includes(bytes.toLocaleString('en-US')), `${id}: 받은 이름 · 바이트 기록`);
    assert.ok(manifest._upload.includes(name), `${id}: Drive 업로드 기록`);
    assert.ok(!TOWN_PROPS[id] && !TOWN_SHAPES[id] && !TOWN_BASE[id] && TOWN_GROUND_GLB[id].minLevel === 1, `${id}: 지면 장식 · LOD 1 단계부터`);
  }
  // 그때 다음 대기열(13:25 ~ 14:13)은 6차로 반입(아래). 위스테리아(불합격 포기) · 수국(1차 탈락 · v2 기록만) · 새 피크닉 돗자리(14:29 폐기)는 끝까지 반입 안 함
  const files = fs.readdirSync(dir);
  for (const n of ['wisteria', 'hydrangea', 'picnic_blanket']) assert.ok(!files.some((f) => f.includes(n) && !/hamlet_/.test(f)), `${n}: 지면 장식으로는 저장소에 없음(넷째 띠 town_hamlet_* 는 12-15 4차)`);
  assert.match(manifest._pending.tripo_texture, /12-14 정기 체크 정원 풍경 5차 7종 반입 완료.*아직 저장소에 없음.*wisteria_trellis_patch 는 불합격 폐기.*반입 안 함/);
  // 색 보정: 소나무만(청록 잎 → 밝은 숲 초록), 파일은 그대로. 실제 텍스처 대표색(청록 잎 69, 129, 105)이 초록 쪽으로 — 파랑이 초록보다 확실히 아래
  for (const id of Object.keys(DRIVE)) assert.equal(!!manifest.grade[id], id === 'ground_pine_trees', `${id}: grade`);
  const pg = manifest.grade.ground_pine_trees;
  assert.ok(pg._note.startsWith('12-14 정기 체크 정원 풍경 5차') && pg._note.endsWith('파일은 바이트 그대로') && townGradeCheck(pg) === null);
  const px = new Uint8ClampedArray([69, 129, 105, 255]); townGradePixels(px, pg);
  assert.ok(px[1] > px[2] + 40 && px[1] > px[0] + 40, `청록 잎 → 초록 (${[...px.slice(0, 3)]})`);
  assert.ok(!Object.keys(DRIVE).some((id) => manifest.matte?.[id]), '금속 채널 0.5 넘는 픽셀 0% → matte 없음');
  // 종류: 소나무 · 버드나무 · 대나무 · 돌우물은 tree(높이 상한 2 m), 꽃 들판 · 버섯 숲은 0.65 m. 코스모스 들판은 세로 원반이라 눕힘(-1.53 rad) · 풀 받침을 묻음
  for (const id of [...G5G, ...G5T]) {
    assert.equal(!!TOWN_GROUND_GLB[id].tree, G5T.includes(id), `${id}: tree`);
    assert.equal(G.groundAccentMaxH(id), G5T.includes(id) ? G.GROUND_TREE_MAX_H : G.GROUND_DECOR_MAX_H);
  }
  const co = TOWN_GROUND_GLB.ground_cosmos_meadow;
  assert.ok(co.tilt[0] < -1.45 && co.tilt[0] > -1.6 && co.tilt[1] === 0 && Math.abs(co.tilt[2]) < 0.1 && co.sink > 0.1, '코스모스 들판: 눕히고 풀 받침을 묻음');
  assert.ok(!TOWN_GROUND_GLB.ground_daisy_meadow.tilt, '데이지 들판은 원래 납작한 판');
  // 16곳: 모두 구역 사이 잔디(성장 = 가게 단계), 꽃 들판 3곳씩 · 나머지 2곳씩, 처음(가게 1단계)부터 4곳
  const five = G.GROUND_ACCENTS.slice(74, 90);
  assert.equal(five.length, 16);
  const count = (id) => five.filter(([k]) => k === id).length;
  assert.deepEqual([...G5G, ...G5T].map(count), [3, 3, 2, 2, 2, 2, 2]);
  for (const a of five) {
    assert.ok([...G5G, ...G5T].includes(a[0]) && a[5] >= 1 && a[5] <= 5, `${a[0]}: 5차 GLB · 가게 단계 문턱`);
    assert.equal(G.zoneAt(ZONE_RECT, a[1], a[2]), null, `${a[0]} (${a[1]}, ${a[2]}): 구역 사이 잔디`);
    const h = G.groundAccentBox(a)[5];
    if (a[0] === 'ground_daisy_meadow' || a[0] === 'ground_cosmos_meadow') assert.ok(h > 0.05 && h <= 0.12, `${a[0]}: 꽃 들판은 납작하게 ${h.toFixed(2)}`);
    else if (G5T.includes(a[0])) assert.ok(h > 0.7 && h < 1.4, `${a[0]}: 키 큰 장식 ${h.toFixed(2)}`);
    else assert.ok(h > 0.3 && h <= 0.65, `${a[0]}: 버섯 숲 ${h.toFixed(2)}`);
  }
  assert.equal(five.filter((a) => a[5] === 1).length, 4, '처음(가게 1단계)부터 4곳');
  // 공원 소품 꽃 두른 돌우물 · 빨간 버섯 의자 · 이웃 마을 고양이 귀 우물과 비슷한 모양은 8 m 넘게 띄움(같은 것이 붙어 보이지 않게)
  for (const [id, near] of [['ground_stone_well', ['park_stone_well', 'homes_cat_well']], ['ground_mushroom_grove', ['park_mushroom_stools']]])
    for (const a of five.filter(([k]) => k === id)) for (const p of near) assert.ok(Math.hypot(a[1] - TOWN_PROPS[p].at[0], a[2] - TOWN_PROPS[p].at[1]) > 8, `${id} (${a[1]}, ${a[2]}) ↔ ${p}`);
  // 풀포기 138 → 120: 5차 자리와 키 큰 장식 바로 뒤의 18개를 지웠다(지운 자리는 다시 안 생김 — 6차에 120 → 87)
  assert.ok(G.GROUND_TUFTS.length <= 120);
  for (const [x, z] of [[19.83, -18.08], [3.09, -20.6], [-26.41, -15.08], [23.46, 0.45], [-20.99, -16.55], [-12.24, -18.36], [14.78, -17.88], [-15.63, -20.21], [-7.54, -18.68], [8.16, -18.46], [-5.01, -19.66], [-24.38, -14.79], [20.39, -16.81], [6.81, -17.79], [-26.03, -16.57], [-8.75, -17.5], [21.82, -17.16], [-0.5, 20.75]])
    assert.ok(!G.GROUND_TUFTS.some((t) => t[0] === x && t[1] === z), `풀포기 (${x}, ${z}) 지움`);
  // 키 큰 지면 장식(4차 나무 3종 + 5차 4종)은 카메라 쪽에서 다른 지면 장식 · 꽃밭 · 풀숲 · 풀포기 · 소품을 가리지 않는다(꽉 찬 상자로 봐도)
  const TT = [...G4T, ...G5T];
  const trees = G.GROUND_ACCENTS.filter(([k]) => TT.includes(k)).map((a) => viewShape([...G.groundAccentBox(a), '#tree']));
  assert.equal(trees.length, 6 + 8, '4차 나무 6곳 + 5차 키 큰 장식 8곳');
  const low = groundDecor(G).filter(([n]) => !TT.some((t) => n.endsWith(` ${t}`)));
  assert.deepEqual(low.map(([n, b]) => [n, viewHidden(b, trees)]).filter(([, f]) => f > 0).map(([n, f]) => `${n} ${(f * 100).toFixed(0)}%`), [], '키 큰 장식이 낮은 장식을 가림');
  const props = Object.entries(TOWN_PROPS).filter(([, p]) => p.mount !== 'air').map(([id, p]) => [id, viewHidden(propBox3(p), trees)]).filter(([, f]) => f > 0);
  assert.deepEqual(props, [], '키 큰 장식이 소품을 가림');
  // 성장: 가게 단계가 오를수록 마을 북쪽 띠가 채워진다(5차 몫 4 → 7 → 10 → 13 → 16)
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => G.groundAccentsShown({ ...newGame(), shopLv: lv }).filter((a) => five.includes(a)).length), [10, 13, 16, 16, 16]); // 12-14 당김 전 4 · 7 · 10 · 13 · 16
});

// ───────── 12-14 정원 풍경 6차(정기 체크 13:25 · 13:39 · 13:50 · 14:00 · 14:13 · 14:22 대기열 24종 + 같은 슬롯 새 판 2종) ─────────
test('Tripo 12-14 정기 체크 정원 풍경 6차 24종: 받은 파일 바이트 그대로 · 납작한 지면 장식 16종 + 키 큰 지면 장식 8종 36곳(구역 사이 잔디 · 가게 단계 10 → 18 → 25 → 30 → 36) · 클로버 · 해바라기 같은 슬롯 새 판 · 색 보정 5종 · 비슷한 소품과 8 m 넘게 · 키 큰 장식은 낮은 장식 · 소품을 가리지 않음 · 풀포기 33 · 덤불 16 정리 · 수국 v2 · 새 피크닉 돗자리는 반입 안 함', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const dir = path.join(ROOT, 'www/assets/models'), manifest = JSON.parse(fs.readFileSync(path.join(dir, 'town.json'), 'utf8'));
  const DRIVE = {
    ground_flat_stones: ['stepping_stone_patch.glb', 583992], ground_stone_pond: ['stone_pond_patch.glb', 584728], ground_vegetable_garden: ['vegetable_garden_patch.glb', 627592],
    ground_garden_lantern: ['garden_lantern_patch.glb', 620556], ground_strawberry: ['strawberry_patch.glb', 657144], ground_arch_bridge: ['wooden_bridge_patch.glb', 578040],
    ground_log_bench: ['wooden_bench_patch.glb', 602380], ground_poppy_meadow: ['poppy_meadow_patch.glb', 527104], ground_garden_fence: ['wooden_fence_patch.glb', 647932],
    ground_moss_rock: ['moss_rock_patch.glb', 561232], ground_rose_shrub: ['rose_bush_patch.glb', 586848], ground_beehive: ['beehive_patch.glb', 582420],
    ground_tulip_meadow: ['tulip_meadow_patch.glb', 536028], ground_pumpkin: ['pumpkin_patch.glb', 559736], ground_ivy_wall: ['ivy_wall_patch.glb', 709376],
    ground_birdhouse: ['birdhouse_patch.glb', 564324], ground_wheelbarrow: ['wooden_wheelbarrow_patch.glb', 563896], ground_signpost: ['wooden_signpost_patch.glb', 530672],
    ground_market_stall: ['market_stall_patch.glb', 597408], ground_lavender_stalks: ['lavender_patch.glb', 640576], ground_daffodil: ['daffodil_patch.glb', 542860],
    ground_fern_grove: ['fern_grove_patch.glb', 550656], ground_apple_tree: ['apple_tree_patch.glb', 523292], ground_flower_wagon: ['flower_cart_patch.glb', 621020],
  };
  const SAME = { ground_clover: ['clover_patch.glb', 601728], ground_sunflower: ['sunflower_patch_v2.glb', 572528] }; // 같은 슬롯 새 판(파일 이름에 _v2 없이 덮어씀)
  assert.deepEqual(Object.keys(DRIVE), [...G6G, ...G6T, ...G6X]);
  const i6 = manifest.ready.indexOf('ground_flat_stones'), k6 = Object.keys(TOWN_GROUND_GLB).indexOf('ground_flat_stones');
  assert.deepEqual(manifest.ready.slice(i6, i6 + 24), Object.keys(DRIVE), 'ready 의 6차 24개(7차 앞)');
  assert.deepEqual(Object.keys(TOWN_GROUND_GLB).slice(k6, k6 + 24), Object.keys(DRIVE), 'TOWN_GROUND_GLB 의 6차 24개(7차 앞)');
  for (const [id, [name, bytes]] of Object.entries({ ...DRIVE, ...SAME })) {
    assert.equal(fs.statSync(path.join(dir, `town_${id}.glb`)).size, bytes, `${id}: Drive ${name} 바이트 그대로`);
    assert.ok(manifest._intake[id].includes(name) && manifest._intake[id].includes(bytes.toLocaleString('en-US')), `${id}: 받은 이름 · 바이트 기록`);
    assert.ok(manifest._upload.includes(name), `${id}: Drive 업로드 기록`);
    assert.ok(!TOWN_PROPS[id] && !TOWN_SHAPES[id] && !TOWN_BASE[id] && TOWN_GROUND_GLB[id].minLevel === 1, `${id}: 지면 장식 · LOD 1 단계부터`);
  }
  for (const id of Object.keys(DRIVE)) assert.match(manifest._intake[id], /^Tripo .+ \(12-14 정기 체크 정원 풍경 6차 대기열\((13:25|13:39|13:50|14:00|14:13|14:22)\) → Drive 0\d:\d\d UTC 반입\): [\d,]+면\(삼각형\)/, `${id}: 6차 반입 기록`);
  for (const id of Object.keys(SAME)) assert.match(manifest._intake[id], /^6차 덮어씀.*cmp 일치.*\(이전 판: /, `${id}: 덮어쓴 기록 + 이전 판`);
  assert.ok(!fs.readdirSync(dir).some((f) => /_v\d|_final/.test(f)), '저장소 파일 이름에 _v2 · _final 없음');
  // 반입 안 함: 수국 v2(탑뷰에서 파란 덩어리 · 14:00 지시대로 기록만) · 새 피크닉 돗자리(14:29 폐기) · 위스테리아(v1 ~ v3 불합격 포기)
  const files = fs.readdirSync(dir);
  for (const n of ['hydrangea', 'picnic_blanket', 'wisteria']) assert.ok(!files.some((f) => f.includes(n) && !/hamlet_/.test(f)) && !Object.keys(TOWN_GROUND_GLB).some((k) => k.includes(n)), `${n}: 저장소 · 슬롯에 없음`);
  assert.match(manifest._pending.tripo_texture, /12-14 정기 체크 정원 풍경 6차 24종 반입 완료.*수국 v2\(hydrangea_bush_patch_v2\.glb\).*기록만.*picnic_blanket_patch 신규본은 14:29 지시로 폐기.*위스테리아.*포기.*꼭짓점 색 굽기.*7차.*windmill_patch.*mushroom_patch.*cat_statue_patch.*fountain_patch.*gazebo_patch.*mailbox_patch.*herb_garden_patch.*clothesline_patch.*아직 저장소에 없음/);
  const intakes = Object.values(manifest._intake).join('\n');
  // 그때 다음 대기열(7차 8종)은 6차 기록에 섞이지 않고 7차 반입 기록에만(아래 7차 검사)
  for (const n of ['windmill_patch', 'mushroom_patch', 'cat_statue_patch', 'fountain_patch', 'gazebo_patch', 'mailbox_patch', 'herb_garden_patch', 'clothesline_patch'])
    assert.ok(Object.keys(DRIVE).every((id) => !manifest._intake[id].includes(`${n}.glb`)) && intakes.includes(`${n}.glb`), `7차 ${n}: 6차 기록에 없음 · 7차로 반입`);
  // 색 보정 5종(파일은 바이트 그대로): 샛노란 울타리 → 마을 나무색, 거친 돌등 → 대비 낮춤, 라벤더 꽃 채도 낮춤, 형광 주황 벌통 → 꿀빛, 새빨간 딸기 → 덜 쨍하게
  const GRADED = ['ground_garden_lantern', 'ground_strawberry', 'ground_garden_fence', 'ground_beehive', 'ground_lavender_stalks'];
  for (const id of Object.keys(DRIVE)) assert.equal(!!manifest.grade[id], GRADED.includes(id), `${id}: grade`);
  for (const id of GRADED) {
    const g = manifest.grade[id];
    assert.ok(g._note.startsWith('12-14 정기 체크 정원 풍경 6차(') && g._note.endsWith('파일은 바이트 그대로') && townGradeCheck(g) === null, `${id}: 보정 메모 · 범위`);
  }
  const graded = (id, rgb) => { const px = new Uint8ClampedArray([...rgb, 255]); townGradePixels(px, manifest.grade[id]); return [...px.slice(0, 3)]; };
  const sat = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);
  const fe = graded('ground_garden_fence', [217, 178, 49]); assert.ok(sat(fe) < 120 && Math.abs(fe[0] - 188) < 12 && Math.abs(fe[2] - 78) < 12, `울타리 → 나무색 ${fe}`);
  const lo = graded('ground_garden_lantern', [60, 55, 52]), hi = graded('ground_garden_lantern', [170, 160, 150]); assert.ok(hi[0] - lo[0] < 100, `돌등 대비 110 → ${hi[0] - lo[0]}`);
  const lv = graded('ground_lavender_stalks', [145, 92, 181]); assert.ok(sat(lv) < 89 * 0.8 && lv[2] > lv[1], `라벤더 채도 ↓ 보라 유지 ${lv}`);
  const be = graded('ground_beehive', [235, 127, 49]); assert.ok(sat(be) < 140 && be[0] > be[1] && be[1] > be[2], `벌통 → 꿀빛 ${be}`);
  const st = graded('ground_strawberry', [208, 63, 57]); assert.ok(sat(st) < 151 && st[0] > st[1] + 90, `딸기 덜 쨍하게 · 빨강 유지 ${st}`);
  assert.ok(!Object.keys(DRIVE).some((id) => manifest.matte?.[id]), '6차는 금속 채널 matte 없음');
  // 종류: 키 큰 지면 장식(tree, 높이 상한 2 m) 8종 + 해바라기 새 판, 나머지는 0.65 m. 라벤더 보라 흙 받침은 sink 0.341 로 묻음
  for (const id of Object.keys(DRIVE)) {
    assert.equal(!!TOWN_GROUND_GLB[id].tree, G6T.includes(id), `${id}: tree`);
    assert.equal(G.groundAccentMaxH(id), G6T.includes(id) ? G.GROUND_TREE_MAX_H : G.GROUND_DECOR_MAX_H);
  }
  assert.ok(TOWN_GROUND_GLB.ground_sunflower.tree && TOWN_GROUND_GLB.ground_lavender_stalks.sink > 0.3);
  // 36곳: 모두 구역 사이 잔디(성장 = 가게 단계), 1단계 10곳 → 2단계 +8 → 3단계 +7 → 4단계 +5 → 5단계 +6
  const six = G.GROUND_ACCENTS.slice(90, 126);
  assert.equal(six.length, 36);
  const count = (id) => six.filter(([k]) => k === id).length;
  assert.deepEqual(Object.keys(DRIVE).filter((id) => count(id) === 2), ['ground_flat_stones', 'ground_stone_pond', 'ground_vegetable_garden', 'ground_garden_lantern', 'ground_arch_bridge', 'ground_poppy_meadow',
    'ground_garden_fence', 'ground_tulip_meadow', 'ground_pumpkin', 'ground_ivy_wall', 'ground_market_stall', 'ground_apple_tree'], '2곳씩 12종 · 나머지 1곳씩');
  assert.ok(Object.keys(DRIVE).every((id) => count(id) >= 1 && count(id) <= 2));
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => six.filter((a) => a[5] === lv).length), [10, 8, 7, 5, 6]);
  for (const a of six) {
    assert.ok(Object.keys(DRIVE).includes(a[0]) && a[5] >= 1 && a[5] <= 5 && a[4] >= 0.72 && a[4] <= 1, `${a[0]}: 6차 GLB · 가게 단계 · 크기`);
    assert.equal(G.zoneAt(ZONE_RECT, a[1], a[2]), null, `${a[0]} (${a[1]}, ${a[2]}): 구역 사이 잔디`);
    const h = G.groundAccentBox(a)[5];
    if (G6T.includes(a[0])) assert.ok(h > 0.55 && h < 1.6, `${a[0]}: 키 큰 장식 ${h.toFixed(2)}`);
    else assert.ok(h > 0.1 && h <= 0.65, `${a[0]}: 낮게 깔림 ${h.toFixed(2)}`);
  }
  // 비슷한 소품 · 지면 장식과는 8 m 넘게(같은 것이 붙어 보이지 않게) — 꽃 짐수레는 외바퀴 꽃 수레 · 꽃 손수레 · 상점가 꽃수레와도
  const SIM = {
    ground_beehive: ['farm_honey_beehive'], ground_wheelbarrow: ['farm_flower_barrow', 'shops_flower_cart'], ground_flower_wagon: ['farm_flower_barrow', 'shops_flower_cart', 'ground_wheelbarrow'],
    ground_garden_lantern: ['ground_stone_lantern'], ground_arch_bridge: ['ground_wooden_bridge', 'park_paw_bridge'], ground_stone_pond: ['ground_lily_pond', 'ground_reed_pond', 'ground_willow_pond', 'park_pudding_pond'],
    ground_garden_fence: ['ground_wooden_fence', 'homes_picket_fence', 'farm_pretzel_fence'], ground_flat_stones: ['ground_stepping_stone'], ground_tulip_meadow: ['ground_tulip'],
    ground_rose_shrub: ['ground_rose_bush', 'homes_rose_arch'], ground_lavender_stalks: ['ground_lavender', 'ground_lavender_round'], ground_log_bench: ['front_bench', 'bakery_cheese_bench', 'front_bread_bench', 'plaza_waffle_bench'],
  };
  const at = (id) => TOWN_PROPS[id] ? [TOWN_PROPS[id].at] : G.GROUND_ACCENTS.filter(([k]) => k === id).map((a) => [a[1], a[2]]);
  for (const [id, near] of Object.entries(SIM)) for (const a of six.filter(([k]) => k === id)) for (const n of near) {
    assert.ok(at(n).length > 0, `${n}: 마을에 있음`);
    for (const [x, z] of at(n)) assert.ok(Math.hypot(a[1] - x, a[2] - z) > 8, `${id} (${a[1]}, ${a[2]}) ↔ ${n}`);
  }
  // 남은 잔디가 거의 없어 그 자리 풀포기 33개 · 코드 공 덤불 16개를 걷고 깔았다(지운 자리는 다시 안 생김)
  assert.ok(G.GROUND_TUFTS.length <= 87 && G.GROUND_BUSHES.length <= 26, '6차 뒤 87 · 26 (7차에 79 · 21)');
  for (const [x, z] of [[-27.59, -14.29], [0.24, 7.6], [-9.6, -18.35], [10.28, -14.41], [26.31, -19.51], [-12.25, 20.25], [11.75, -15.45], [-15.93, -1.4], [31.21, -18.19], [-18.58, -16.53], [-20.09, -18.16],
    [-27.97, 14.62], [-15.86, -2.74], [-2.79, -15.96], [-16.47, 20.52], [22.79, -19.8], [15.99, -19.29], [-23.05, -15.69], [-27.54, 17.95], [6.35, -8.57], [-25.73, -18.2], [-6.04, -18.05], [4, -18],
    [12.27, -20.23], [25.13, -16.24], [-30.09, -17.84], [-30.08, 20.64], [-30.66, 0.5], [-30.86, -18.75], [-20.31, -19.66], [4.88, -19.28], [-10.48, -20.72], [22.22, -18.34]])
    assert.ok(!G.GROUND_TUFTS.some((t) => t[0] === x && t[1] === z), `풀포기 (${x}, ${z}) 지움`);
  for (const [x, z] of [[-15.22, -15.1], [14.3, -18.65], [-27.29, -18.64], [21.28, -18.63], [3, -18.25], [-16.44, -18.74], [-10.4, -17.47], [-29.6, -20.22], [5.71, -7.24], [11.11, -16.07], [23.98, -15.95],
    [-2.5, -15.25], [-26.68, 14.7], [-26.92, 19.99], [5.76, -3.04], [27.91, 0.22]])
    assert.ok(!G.GROUND_BUSHES.some((t) => t[0] === x && t[1] === z), `덤불 (${x}, ${z}) 지움`);
  // 키 큰 지면 장식(4차 나무 · 5차 · 6차 8종 · 해바라기 새 판)은 카메라 쪽에서 다른 지면 장식 · 꽃밭 · 풀숲 · 풀포기 · 소품을 가리지 않는다(꽉 찬 상자로 봐도)
  const TT = [...G4T, ...G5T, ...G6T, 'ground_sunflower'];
  const trees = G.GROUND_ACCENTS.filter(([k]) => TT.includes(k)).map((a) => viewShape([...G.groundAccentBox(a), '#tree']));
  assert.equal(trees.length, 6 + 8 + 10 + 2, '4차 나무 6 + 5차 8 + 6차 키 큰 장식 10 + 해바라기 2');
  const low = groundDecor(G).filter(([n]) => !TT.some((t) => n.endsWith(` ${t}`)));
  assert.deepEqual(low.map(([n, b]) => [n, viewHidden(b, trees)]).filter(([, f]) => f > 0).map(([n, f]) => `${n} ${(f * 100).toFixed(0)}%`), [], '키 큰 장식이 낮은 장식을 가림');
  const props = Object.entries(TOWN_PROPS).filter(([, p]) => p.mount !== 'air').map(([id, p]) => [id, viewHidden(propBox3(p), trees)]).filter(([, f]) => f > 0);
  assert.deepEqual(props, [], '키 큰 장식이 소품을 가림');
  // 성장: 6차 몫 10 → 18 → 25 → 30 → 36
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => G.groundAccentsShown({ ...newGame(), shopLv: lv }).filter((a) => six.includes(a)).length), [25, 30, 36, 36, 36]); // 12-14 당김 전 10 · 18 · 25 · 30 · 36
  // LOD 비상 단계는 텍스처 찢어지는 Permissive 대신 꼭짓점 색 굽기
  assert.ok(TOWN_LOD_LEVELS[3].bake && !TOWN_LOD_LEVELS.some((l) => l.permissive));
});

test('Tripo 12-14 정기 체크 정원 풍경 7차 8종: 받은 파일 바이트 그대로 · 납작한 지면 장식 5종 + 키 큰 지면 장식 3종 12곳(구역 사이 잔디 · 가게 단계 4 → 6 → 8 → 10 → 12) · 버섯 고리는 버섯 숲과 따로(중복 아님) · 우체통만 탈채도 · 같은 종류 소품과 8 m · 같은 장식끼리 10 m 넘게 · 키 큰 장식은 낮은 장식 · 소품을 가리지 않음 · 풀포기 8 · 덤불 5 정리', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const dir = path.join(ROOT, 'www/assets/models'), manifest = JSON.parse(fs.readFileSync(path.join(dir, 'town.json'), 'utf8'));
  // [Drive 원래 파일명, 바이트, 대기열] — 대기열 순서 그대로(14:29 셋 → 14:38 다섯)
  const DRIVE = {
    ground_windmill: ['windmill_patch.glb', 509864, '14:29'], ground_mushroom_ring: ['mushroom_patch.glb', 599764, '14:29'], ground_cat_statue: ['cat_statue_patch.glb', 543000, '14:29'],
    ground_garden_fountain: ['fountain_patch.glb', 568416, '14:38'], ground_gazebo: ['gazebo_patch.glb', 629180, '14:38'], ground_mailbox: ['mailbox_patch.glb', 519116, '14:38'],
    ground_herb_garden: ['herb_garden_patch.glb', 622384, '14:38'], ground_clothesline: ['clothesline_patch.glb', 623584, '14:38'],
  };
  assert.deepEqual(Object.keys(DRIVE).sort(), [...G7G, ...G7T].sort());
  const i7 = manifest.ready.indexOf('ground_windmill'), k7 = Object.keys(TOWN_GROUND_GLB).indexOf('ground_windmill');
  assert.deepEqual(manifest.ready.slice(i7, i7 + 8), Object.keys(DRIVE), 'ready 의 7차 8개(대기열 순서, 8차 앞)');
  assert.deepEqual(Object.keys(TOWN_GROUND_GLB).slice(k7, k7 + 8), Object.keys(DRIVE), 'TOWN_GROUND_GLB 의 7차 8개(8차 앞)');
  for (const [id, [name, bytes, q]] of Object.entries(DRIVE)) {
    assert.equal(fs.statSync(path.join(dir, `town_${id}.glb`)).size, bytes, `${id}: Drive ${name} 바이트 그대로`);
    assert.match(manifest._intake[id], new RegExp(`^Tripo .+ \\(12-14 정기 체크 정원 풍경 7차 대기열\\(${q}\\) → Drive 05:${q.slice(3) === '29' ? '29' : '38'} UTC 반입\\): [\\d,]+면\\(삼각형\\)`), `${id}: 7차 반입 기록`);
    assert.ok(manifest._intake[id].includes(name) && manifest._intake[id].includes(bytes.toLocaleString('en-US')), `${id}: 받은 이름 · 바이트 기록`);
    assert.ok(manifest._upload.includes(name), `${id}: Drive 업로드 기록`);
    assert.ok(!TOWN_PROPS[id] && !TOWN_SHAPES[id] && !TOWN_BASE[id] && TOWN_GROUND_GLB[id].minLevel === 1 && !manifest.matte?.[id], `${id}: 지면 장식 · LOD 1 단계부터 · matte 없음`);
    assert.equal(!!TOWN_GROUND_GLB[id].tree, G7T.includes(id), `${id}: tree`);
    assert.equal(G.groundAccentMaxH(id), G7T.includes(id) ? G.GROUND_TREE_MAX_H : G.GROUND_DECOR_MAX_H);
  }
  assert.ok(!fs.readdirSync(dir).some((f) => /_v\d|_final/.test(f)), '저장소 파일 이름에 _v2 · _final 없음');
  // 버섯 고리(mushroom_patch — 작은 버섯이 원을 그림, 높이 0.52) ↔ 5차 빨간 버섯 숲(mushroom_grove_patch — 큰 버섯 덩어리, 0.7): 다른 파일 · 다른 모양이라 따로 받음
  assert.notEqual(fs.statSync(path.join(dir, 'town_ground_mushroom_ring.glb')).size, fs.statSync(path.join(dir, 'town_ground_mushroom_grove.glb')).size);
  assert.ok(TOWN_GROUND_GLB.ground_mushroom_ring.h < TOWN_GROUND_GLB.ground_mushroom_grove.h, '버섯 고리가 더 낮다');
  assert.match(manifest._intake.ground_mushroom_ring, /14:29 "기존 mushroom_grove 와 중복 여부 판단".*중복 아님/);
  // 풀밭 고양이 조각(높이 0.74)은 공원 고양이 동상 슬롯(1 × 1 · 높이 1.8 받침돌 동상)에 넣지 않고 지면 장식으로 · 얼굴은 작은 점눈 기준 통과
  assert.ok(TOWN_GROUND_GLB.ground_cat_statue.h < TOWN_PROPS.park_cat_statue.h / 2 && /park_cat_statue.*그 슬롯에 넣지 않고/.test(manifest._intake.ground_cat_statue));
  assert.match(manifest._intake.ground_cat_statue, /작은 점눈 기준 통과/);
  assert.match(manifest._pending.tripo_texture, /12-14 정기 체크 정원 풍경 7차 8종 반입 완료.*중복 아님.*탈채도.*대기열 남은 것 없음.*picnic_blanket_patch 신규본 폐기 · 위스테리아 포기/);
  // 색 보정: 우체통만(14:38 "빨강 채도 높으니 탈채도 검토") — 형광 빨강(평균 230, 60, 57) → 차분한 벽돌빛, 나머지 7종은 받은 색 그대로
  for (const id of Object.keys(DRIVE)) assert.equal(!!manifest.grade[id], id === 'ground_mailbox', `${id}: grade`);
  const gm = manifest.grade.ground_mailbox;
  assert.ok(gm._note.startsWith('12-14 정기 체크 정원 풍경 7차(14:38') && gm._note.endsWith('파일은 바이트 그대로') && townGradeCheck(gm) === null, '우체통 보정 메모 · 범위');
  const px = new Uint8ClampedArray([230, 60, 57, 255]); townGradePixels(px, gm);
  const [r, g, b] = px, sat = Math.max(r, g, b) - Math.min(r, g, b);
  assert.ok(sat < 173 * 0.75 && r > g + 80 && r > b + 80, `우체통 빨강 채도 173 → ${sat} · 빨강은 유지 (${r}, ${g}, ${b})`);
  // 12곳: 모두 구역 사이 잔디(성장 = 가게 단계), 1단계 4곳 → 2 ~ 5단계 +2씩. 정자 · 풍차 · 분수 · 고양이 조각은 1곳, 나머지는 2곳씩
  const seven = G.GROUND_ACCENTS.slice(126, 138);
  assert.equal(seven.length, 12);
  const count = (id) => seven.filter(([k]) => k === id).length;
  assert.deepEqual(Object.keys(DRIVE).map(count), [1, 2, 1, 1, 1, 2, 2, 2]);
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => seven.filter((a) => a[5] === lv).length), [4, 2, 2, 2, 2]);
  for (const a of seven) {
    assert.ok(Object.keys(DRIVE).includes(a[0]) && a[4] >= 0.9 && a[4] <= 1, `${a[0]}: 7차 GLB · 크기`);
    assert.equal(G.zoneAt(ZONE_RECT, a[1], a[2]), null, `${a[0]} (${a[1]}, ${a[2]}): 구역 사이 잔디`);
    const h = G.groundAccentBox(a)[5];
    if (G7T.includes(a[0])) assert.ok(h > 0.6 && h < 1.1, `${a[0]}: 키 큰 장식 ${h.toFixed(2)}`);
    else assert.ok(h > 0.3 && h <= 0.65, `${a[0]}: 낮게 깔림 ${h.toFixed(2)}`);
  }
  // 정자 + 분수는 북동 모퉁이 정원 한 장면(5 m 안), 가장 늦게(정자 5단계)
  const [gz] = seven.filter(([k]) => k === 'ground_gazebo'), [gf] = seven.filter(([k]) => k === 'ground_garden_fountain');
  assert.ok(Math.hypot(gz[1] - gf[1], gz[2] - gf[2]) < 5 && gz[1] > 20 && gz[2] < -15 && gz[5] === 5, '정자 + 분수 북동 모퉁이');
  // 같은 종류 소품 · 지면 장식과는 8 m 넘게(분수는 광장 고양이 발바닥 분수 포함), 같은 7차 장식끼리는 10 m 넘게
  const SIM = {
    ground_garden_fountain: ['park_milk_fountain', 'park_strawberry_fountain', 'plaza_fountain'], ground_gazebo: ['homes_butter_gazebo', 'homes_teapot_gazebo'],
    ground_windmill: ['farm_cheese_windmill', 'homes_gingerbread_windmill'], ground_mailbox: ['homes_muffin_mailbox', 'shops_milk_mailbox'],
    ground_herb_garden: ['lot_planters', 'shops_jam_planter', 'shops_milk_planter', 'ground_vegetable_garden'], ground_mushroom_ring: ['park_mushroom_stools', 'ground_mushroom_grove'],
    ground_cat_statue: ['park_cat_statue'],
  };
  const at = (id) => (TOWN_PROPS[id] || TOWN_BASE[id]) ? [(TOWN_PROPS[id] || TOWN_BASE[id]).at] : G.GROUND_ACCENTS.filter(([k]) => k === id).map((a) => [a[1], a[2]]);
  for (const [id, near] of Object.entries(SIM)) for (const a of seven.filter(([k]) => k === id)) for (const n of near) {
    assert.ok(at(n).length > 0, `${n}: 마을에 있음`);
    for (const [x, z] of at(n)) assert.ok(Math.hypot(a[1] - x, a[2] - z) > 8, `${id} (${a[1]}, ${a[2]}) ↔ ${n} (${x}, ${z})`);
  }
  for (const id of Object.keys(DRIVE)) {
    const L = seven.filter(([k]) => k === id);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) assert.ok(Math.hypot(L[i][1] - L[j][1], L[i][2] - L[j][2]) > 10, `${id}: 같은 장식끼리 10 m 넘게`);
  }
  // 빈 잔디가 거의 없어 그 자리 풀포기 8개 · 코드 공 덤불 5개를 걷고 깔았다(지운 자리는 다시 안 생김)
  assert.ok(G.GROUND_TUFTS.length <= 79 && G.GROUND_BUSHES.length <= 21, '7차 뒤 풀포기 79 · 덤불 21 (8차에 72 · 18)');
  for (const [x, z] of [[2.17, -18.04], [27.05, -17.53], [6.86, -19.64], [-2.93, -20.2], [-25.14, 15.13], [-18.52, -20.54], [-1.44, -20.55], [10.22, -17.43]])
    assert.ok(!G.GROUND_TUFTS.some((t) => t[0] === x && t[1] === z), `풀포기 (${x}, ${z}) 지움`);
  for (const [x, z] of [[5.68, -19.2], [-28.4, 17.01], [-24.66, -19.26], [-16.43, -12.66], [-24.08, 14.82]])
    assert.ok(!G.GROUND_BUSHES.some((t) => t[0] === x && t[1] === z), `덤불 (${x}, ${z}) 지움`);
  // 키 큰 지면 장식(4차 나무 · 5차 · 6차 · 해바라기 · 7차 정자 · 풍차 · 고양이 조각)은 카메라 쪽에서 다른 지면 장식 · 꽃밭 · 풀숲 · 풀포기 · 소품을 가리지 않는다(꽉 찬 상자로 봐도)
  const TT = [...G4T, ...G5T, ...G6T, ...G7T, 'ground_sunflower'];
  const trees = G.GROUND_ACCENTS.filter(([k]) => TT.includes(k)).map((a) => viewShape([...G.groundAccentBox(a), '#tree']));
  assert.equal(trees.length, 6 + 8 + 10 + 2 + 3, '4차 나무 6 + 5차 8 + 6차 키 큰 장식 10 + 해바라기 2 + 7차 3');
  const low = groundDecor(G).filter(([n]) => !TT.some((t) => n.endsWith(` ${t}`)));
  assert.deepEqual(low.map(([n, bx]) => [n, viewHidden(bx, trees)]).filter(([, f]) => f > 0).map(([n, f]) => `${n} ${(f * 100).toFixed(0)}%`), [], '키 큰 장식이 낮은 장식을 가림');
  const props = Object.entries(TOWN_PROPS).filter(([, p]) => p.mount !== 'air').map(([id, p]) => [id, viewHidden(propBox3(p), trees)]).filter(([, f]) => f > 0);
  assert.deepEqual(props, [], '키 큰 장식이 소품을 가림');
  // 성장: 7차 몫 4 → 6 → 8 → 10 → 12 (8차 전 전체 55 → 79 → 101 → 120 → 134, 후반 138)
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => G.groundAccentsShown({ ...newGame(), shopLv: lv }).filter((a) => seven.includes(a)).length), [8, 10, 12, 12, 12]); // 12-14 당김 전 4 · 6 · 8 · 10 · 12
  const upTo7 = G.GROUND_ACCENTS.slice(0, 138);
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => G.groundAccentsShown({ ...newGame(), shopLv: lv }).filter((a) => upTo7.includes(a)).length), [101, 120, 134, 134, 134]); // 12-14 당김 전 55 · 79 · 101 · 120 · 134
});

test('Tripo 12-14 정기 체크 정원 풍경 8차 5종: 받은 파일 바이트 그대로 · 납작한 지면 장식 3종 + 키 큰 지면 장식 2종 7곳(구역 사이 잔디 · 가게 단계 2 → 3 → 4 → 6 → 7) · 같은 종류 슬롯(벚나무 · 석등 · 농장 화덕 · 그네 · 우유병)과 다른 파일 · 다른 모양이라 중복 아님 · 벚꽃 캐노피 · 화덕 테라코타만 탈채도 · 벚꽃나무는 회색 원판 · 풀잎까지 묻음 · 그네 밧줄은 단계 2 까지 남음 · 같은 종류와 8 m · 같은 장식끼리 10 m · 키 큰 장식은 낮은 장식 · 소품을 가리지 않음 · 풀포기 7 · 덤불 3 정리', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const dir = path.join(ROOT, 'www/assets/models'), manifest = JSON.parse(fs.readFileSync(path.join(dir, 'town.json'), 'utf8'));
  // [Drive 원래 파일명, 바이트] — 14:53 대기열 순서 그대로(Drive 05:52 UTC)
  const DRIVE = {
    ground_blossom_tree: ['cherry_blossom_tree_patch.glb', 605592], ground_lantern_rocks: ['stone_lantern_patch.glb', 644456], ground_clay_oven: ['clay_bread_oven_patch.glb', 495048],
    ground_wooden_swing: ['wooden_swing_patch.glb', 623684], ground_milk_crate: ['milk_crate_patch.glb', 683912],
  };
  assert.deepEqual(Object.keys(DRIVE).sort(), [...G8G, ...G8T].sort());
  const i8 = manifest.ready.indexOf('ground_blossom_tree'), k8 = Object.keys(TOWN_GROUND_GLB).indexOf('ground_blossom_tree');
  assert.deepEqual(manifest.ready.slice(i8, i8 + 5), Object.keys(DRIVE), 'ready 의 8차 5개(대기열 순서, 이웃 동네 14종 앞)');
  assert.deepEqual(Object.keys(TOWN_GROUND_GLB).slice(k8), Object.keys(DRIVE), 'TOWN_GROUND_GLB 끝 5개 = 8차');
  for (const [id, [name, bytes]] of Object.entries(DRIVE)) {
    assert.equal(fs.statSync(path.join(dir, `town_${id}.glb`)).size, bytes, `${id}: Drive ${name} 바이트 그대로`);
    assert.match(manifest._intake[id], /^Tripo .+ \(12-14 정기 체크 정원 풍경 8차 대기열\(14:53\) → Drive 05:52 UTC 반입\): [\d,]+면\(삼각형\)/, `${id}: 8차 반입 기록`);
    assert.ok(manifest._intake[id].includes(name) && manifest._intake[id].includes(bytes.toLocaleString('en-US')) && /중복 아님|8 m 넘게/.test(manifest._intake[id]), `${id}: 받은 이름 · 바이트 · 중복 판단 기록`);
    assert.ok(manifest._upload.startsWith("Google Drive 'cheese-cat tripo' 폴더: 12-14 정기 체크 정원 풍경 8차 5종") && manifest._upload.includes(name), `${id}: Drive 업로드 기록`);
    assert.ok(!TOWN_PROPS[id] && !TOWN_SHAPES[id] && !TOWN_BASE[id] && TOWN_GROUND_GLB[id].minLevel === 1 && !manifest.matte?.[id], `${id}: 지면 장식 · LOD 1 단계부터 · matte 없음`);
    assert.equal(!!TOWN_GROUND_GLB[id].tree, G8T.includes(id), `${id}: tree`);
    assert.equal(G.groundAccentMaxH(id), G8T.includes(id) ? G.GROUND_TREE_MAX_H : G.GROUND_DECOR_MAX_H);
  }
  assert.ok(!fs.readdirSync(dir).some((f) => /_v\d|_final/.test(f)), '저장소 파일 이름에 _v2 · _final 없음');
  // 중복 판단: 이미 있는 같은 종류 슬롯과 다른 파일(바이트 다름) · 다른 모양 → 새 지면 장식 슬롯
  const size = (id) => fs.statSync(path.join(dir, `town_${id}.glb`)).size;
  for (const [id, olds] of [['ground_blossom_tree', ['ground_cherry_tree']], ['ground_lantern_rocks', ['ground_stone_lantern', 'ground_garden_lantern']], ['ground_wooden_swing', ['park_roll_cake_swing', 'park_croissant_swing']], ['ground_milk_crate', ['shops_milk_mailbox', 'shops_milk_planter', 'park_milk_fountain', 'homes_milk_tower']]])
    for (const o of olds) assert.notEqual(size(id), size(o), `${id} ↔ ${o}: 다른 파일`);
  assert.match(manifest._intake.ground_blossom_tree, /4차 벚나무.*중복 아님/);
  assert.match(manifest._intake.ground_lantern_rocks, /3차 돌 석등.*6차 정원 돌등.*중복 아님/);
  // 흙 빵 화덕(높이 0.73 · 폭 1.15)은 농장 '실외 빵 화덕' 슬롯(1.4 × 1.2 · 높이 1.8, 반입 전)과 비율이 달라 그 슬롯에 넣지 않고 지면 장식으로 — 농장 슬롯은 그대로 반입 전
  assert.ok(TOWN_GROUND_GLB.ground_clay_oven.h < TOWN_PROPS.farm_bread_oven.h / 2 && !manifest.ready.includes('farm_bread_oven') && /farm_bread_oven.*그 슬롯에 넣지 않고/.test(manifest._intake.ground_clay_oven));
  // 그네: 14:53 "로프가 가늘고 물결치니 실배치 시 확인" — 단계 2(가까이 ~ 보통 줌의 먼 것)도 400 상한까지 접지 않아 밧줄이 남고, 비상 굽기에서만 빠짐
  assert.match(manifest._intake.ground_wooden_swing, /14:53 "로프가 가늘고 물결치니 실배치 시 확인".*밧줄/);
  {
    const THREE = await import('../www/vendor/three/three.module.js');
    const { readGLBScene } = await import('./fixtures/town_glb_node.mjs');
    const L = await import('../www/js/game/town_lod.js');
    const t = await L.buildTownLODs(THREE, readGLBScene(THREE, path.join(dir, 'town_ground_wooden_swing.glb')));
    assert.ok(t[0] === 5752 && t[2] > 1000 && t[3] <= 400, `그네 단계 ${t.join(' / ')}: 단계 2 도 1,000면 넘게(밧줄) · 비상 굽기만 400 이하`);
  }
  assert.match(manifest._pending.tripo_texture, /^12-14 정기 체크 정원 풍경 8차 5종 반입 완료.*중복 아님.*탈채도.*대기열 남은 것 없음.*새 생성 중단.*picnic_blanket_patch 신규본 폐기 · 위스테리아 포기/);
  // 색 보정: 벚꽃나무(14:53 "캐노피가 복숭아빛이고 풀잎이 뾰족 · 라임빛") · 흙 빵 화덕(14:53 "테라코타 채도 높으니 탈채도 검토")만
  for (const id of Object.keys(DRIVE)) assert.equal(!!manifest.grade[id], ['ground_blossom_tree', 'ground_clay_oven'].includes(id), `${id}: grade`);
  for (const id of ['ground_blossom_tree', 'ground_clay_oven']) {
    const g = manifest.grade[id];
    assert.ok(g._note.startsWith('12-14 정기 체크 정원 풍경 8차(14:53') && g._note.endsWith('파일은 바이트 그대로') && townGradeCheck(g) === null, `${id}: 보정 메모 · 범위`);
  }
  const sat = ([r, g, b]) => (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b);
  const px = new Uint8ClampedArray([232, 146, 109, 255, 153, 181, 95, 255]); townGradePixels(px, manifest.grade.ground_blossom_tree);
  const canopy = [...px.slice(0, 3)], grass = [...px.slice(4, 7)];
  assert.ok(canopy[2] > canopy[1] && canopy[0] > canopy[2] + 40, `복숭아빛 캐노피 → 분홍(파랑 > 초록, 빨강 가장 큼) ${canopy}`);
  assert.ok(sat(grass) < 0.48 * 0.5, `라임빛 풀잎 채도 0.48 → ${sat(grass).toFixed(2)} ${grass}`);
  const po = new Uint8ClampedArray([210, 118, 73, 255]); townGradePixels(po, manifest.grade.ground_clay_oven);
  assert.ok(sat(po) < 0.65 * 0.85 && po[0] > po[1] && po[1] > po[2], `테라코타 채도 0.65 → ${sat(po).toFixed(2)} · 흙빛 유지 ${[...po.slice(0, 3)]}`);
  // 벚꽃나무는 회색 원판 윗면과 그 위 풀잎 덩어리(캐노피 밖 높이 지도 q95 ≈ 0.154 × 폭)까지 묻어 줄기 · 캐노피만
  const bt = TOWN_GROUND_GLB.ground_blossom_tree;
  assert.ok(bt.sink >= 0.15 * bt.foot[0] && bt.h - bt.sink > 0.9, `벚꽃나무 sink ${bt.sink} · 땅 위 ${(bt.h - bt.sink).toFixed(2)} m`);
  // 7곳: 모두 구역 사이 잔디(성장 = 가게 단계), 1단계 2곳 → 2 · 3 · 5단계 +1 → 4단계 +2. 그네 · 우유병 상자는 2곳, 나머지는 1곳
  const eight = G.GROUND_ACCENTS.slice(138);
  assert.equal(eight.length, 7);
  const count = (id) => eight.filter(([k]) => k === id).length;
  assert.deepEqual(Object.keys(DRIVE).map(count), [1, 1, 1, 2, 2]);
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => eight.filter((a) => a[5] === lv).length), [2, 1, 1, 2, 1]);
  for (const a of eight) {
    assert.ok(Object.keys(DRIVE).includes(a[0]) && a[4] >= 0.8 && a[4] <= 1, `${a[0]}: 8차 GLB · 크기`);
    assert.equal(G.zoneAt(ZONE_RECT, a[1], a[2]), null, `${a[0]} (${a[1]}, ${a[2]}): 구역 사이 잔디`);
    const h = G.groundAccentBox(a)[5];
    if (G8T.includes(a[0])) assert.ok(h > 0.6 && h < 1.1, `${a[0]}: 키 큰 장식 ${h.toFixed(2)}`);
    else assert.ok(h > 0.3 && h <= 0.65, `${a[0]}: 낮게 깔림 ${h.toFixed(2)}`);
  }
  // 벚꽃나무는 북동 모퉁이 정자 + 분수 정원 장면 끝(정자와 5 m 안), 가장 늦게(5단계)
  const [bta] = eight.filter(([k]) => k === 'ground_blossom_tree'), [gz] = G.GROUND_ACCENTS.filter(([k]) => k === 'ground_gazebo');
  assert.ok(Math.hypot(bta[1] - gz[1], bta[2] - gz[2]) < 5 && bta[5] === 5, '벚꽃나무 북동 모퉁이 정원');
  // 같은 종류 소품 · 지면 장식과는 8 m 넘게, 같은 8차 장식끼리는 10 m 넘게
  const SIM = {
    ground_blossom_tree: ['ground_cherry_tree'], ground_lantern_rocks: ['ground_stone_lantern', 'ground_garden_lantern'], ground_clay_oven: ['farm_bread_oven'],
    ground_wooden_swing: ['park_roll_cake_swing', 'park_croissant_swing'], ground_milk_crate: ['shops_milk_mailbox', 'shops_milk_planter', 'shops_milk_lamp', 'park_milk_fountain', 'homes_milk_tower'],
  };
  const at = (id) => (TOWN_PROPS[id] || TOWN_BASE[id]) ? [(TOWN_PROPS[id] || TOWN_BASE[id]).at] : G.GROUND_ACCENTS.filter(([k]) => k === id).map((a) => [a[1], a[2]]);
  for (const [id, near] of Object.entries(SIM)) for (const a of eight.filter(([k]) => k === id)) for (const n of near) {
    assert.ok(at(n).length > 0, `${n}: 마을에 있음`);
    for (const [x, z] of at(n)) assert.ok(Math.hypot(a[1] - x, a[2] - z) > 8, `${id} (${a[1]}, ${a[2]}) ↔ ${n} (${x}, ${z})`);
  }
  for (const id of Object.keys(DRIVE)) {
    const L = eight.filter(([k]) => k === id);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) assert.ok(Math.hypot(L[i][1] - L[j][1], L[i][2] - L[j][2]) > 10, `${id}: 같은 장식끼리 10 m 넘게`);
  }
  // 빈 잔디가 거의 없어 그 자리 · 키 큰 장식 바로 뒤 풀포기 7개 · 코드 공 덤불 3개를 걷고 깔았다
  assert.deepEqual([G.GROUND_TUFTS.length, G.GROUND_BUSHES.length], [72, 18], '8차 뒤 풀포기 72 · 덤불 18');
  for (const [x, z] of [[-28.17, -18.73], [29.46, -19.32], [-29.72, -18.97], [13.78, -19.82], [15.24, -20.75], [-15.1, -18.76], [24.29, -18.64]])
    assert.ok(!G.GROUND_TUFTS.some((t) => t[0] === x && t[1] === z), `풀포기 (${x}, ${z}) 지움`);
  for (const [x, z] of [[29.75, -20.28], [25.11, -18.61], [-14.07, -18.36]])
    assert.ok(!G.GROUND_BUSHES.some((t) => t[0] === x && t[1] === z), `덤불 (${x}, ${z}) 지움`);
  // 키 큰 지면 장식 전부(4차 ~ 8차 · 해바라기)는 카메라 쪽에서 다른 지면 장식 · 꽃밭 · 풀숲 · 풀포기 · 소품을 가리지 않는다(꽉 찬 상자로 봐도)
  const TT = [...G4T, ...G5T, ...G6T, ...G7T, ...G8T, 'ground_sunflower'];
  const trees = G.GROUND_ACCENTS.filter(([k]) => TT.includes(k)).map((a) => viewShape([...G.groundAccentBox(a), '#tree']));
  assert.equal(trees.length, 6 + 8 + 10 + 2 + 3 + 3, '4차 나무 6 + 5차 8 + 6차 키 큰 장식 10 + 해바라기 2 + 7차 3 + 8차 3');
  const low = groundDecor(G).filter(([n]) => !TT.some((t) => n.endsWith(` ${t}`)));
  assert.deepEqual(low.map(([n, bx]) => [n, viewHidden(bx, trees)]).filter(([, f]) => f > 0).map(([n, f]) => `${n} ${(f * 100).toFixed(0)}%`), [], '키 큰 장식이 낮은 장식을 가림');
  const props = Object.entries(TOWN_PROPS).filter(([, p]) => p.mount !== 'air').map(([id, p]) => [id, viewHidden(propBox3(p), trees)]).filter(([, f]) => f > 0);
  assert.deepEqual(props, [], '키 큰 장식이 소품을 가림');
  // 성장: 8차 몫 2 → 3 → 4 → 6 → 7 (전체 57 → 82 → 105 → 126 → 141, 후반 145)
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => G.groundAccentsShown({ ...newGame(), shopLv: lv }).filter((a) => eight.includes(a)).length), [4, 6, 7, 7, 7]); // 12-14 당김 전 2 · 3 · 4 · 6 · 7
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => G.groundAccentsShown({ ...newGame(), shopLv: lv }).length), [105, 126, 141, 141, 141]);
  assert.equal(G.groundAccentsShown(late()).length, 145);
});

test('지면 그림 힌트: 마을 상자에서 나무 그늘(초록 공 갓) · 큰 건물 둘레 그림자 자리를 고른다 · 삼각형 상한은 마을 코드 도형 몫 안', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const key = (v) => v.join();
  const all = [...new Map([...VILLAGE.all, ...['1', '2', '3', '4', '5'].flatMap((l) => VILLAGE.shopLv[l])].map((v) => [key(v), v])).values()];
  const h = G.groundHintsFromBoxes(all);
  // 마을 나무 21그루(가로수 · 공원 · 이웃 마을 · 농장 · 광장)마다 그늘 하나, 문 앞 화분 덤불(1 × 1, 높이 0.4)은 뺀다
  assert.equal(h.shade.length, 21, `그늘 ${h.shade.length}`);
  for (const [x, z, r] of h.shade) assert.ok(r >= 0.65 && r < 1.5 && Math.abs(x) <= 33 && Math.abs(z) <= 23, `그늘 ${x}, ${z}, ${r}`);
  assert.ok(!h.shade.some(([x, z]) => Math.hypot(x + 14.3, z + 4.6) < 0.1), '화분 덤불은 그늘 없음');
  assert.ok(h.contact.length >= 10 && h.contact.every(([x0, z0, x1, z1]) => x1 - x0 > 1.2 && z1 - z0 > 1.2), `건물 그림자 ${h.contact.length}`);
  // 삼각형: 지면 묶음 상한 3,000 은 마을 코드 도형 몫(25,000) 안. 마을이 원래 그리던 땅 · 구역 판 · 길 · 점선 · 횡단보도 상자를 이걸로 바꾼다
  assert.ok(G.GROUND_TRIS_MAX <= TOWN_CODE_RESERVE - 19440, '마을 코드 도형 실측 19,440 + 지면 상한 ≤ 25,000');
  assert.equal(G.zoneAt(ZONE_RECT, -10, -9), 'bakery'); assert.equal(G.zoneAt(ZONE_RECT, 0, 30), null);
  assert.ok(G.onPath(G.groundPaths(G_MAP), 0, ROAD_Z) && !G.onPath(G.groundPaths(G_MAP), 24, 14));
});

test('구역 표지(zoneSign): 이름표 · 카드가 잠김 / 자라는 중 / 다 자람과 다음 행동을 한 값으로 보여 준다 (12-15 정기 체크 가독성)', async () => {
  const { zoneSign, zoneInfo, ZONE_UNLOCK, TOWN_ZONE_IDS: IDS } = await import('../www/js/data/town_content.js');
  const base = () => ({ goal: { i: 0 }, shopLv: 1, decor: {}, cards: {}, stats: { visits: 0, pets: 0 }, stations: { pantry: 1 }, helpers: {}, mini: { plays: 0 } });
  // 새 게임: 내 땅(빵집 · 문 앞 마당)은 자라는 중, 나머지는 잠김 + 넓힐 수 있는 마을 레벨(data/town_land.js LAND.lv)
  const { LAND, LAND_START } = await import('../www/js/data/town_land.js');
  const S0 = { ...base(), land: { owned: [...LAND_START] } };
  for (const id of IDS) {
    const s = zoneSign(S0, id);
    if (!LAND_START.includes(id)) {
      assert.deepEqual([s.state, s.tag, s.progress], ['locked', `마을 Lv.${LAND[id].lv}`, 0], `${id} 잠김`);
      assert.ok(s.lock.includes(`마을 Lv.${LAND[id].lv}에 이르면`), `${id}: 여는 조건 문장`);
    } else {
      assert.equal(s.state, 'grow', `${id} 처음부터 열림`); assert.equal(s.stage, '1/' + (zoneInfo(S0, id).max + 1) + '단계');
      assert.ok(s.next && s.need && s.progress >= 0 && s.progress < 1, `${id}: 다음 할 일 · 진행`);
    }
  }
  // 레벨이 되면 골드 조건으로 바뀌고, 땅을 넓히면 자라기 시작
  const lvXp = (await import('../www/js/data/town_deco.js')).LEVEL_XP;
  const S1 = { ...S0, gold: 0, goal: { i: Math.ceil(lvXp[LAND.lot.lv - 1] / 30) } }; // 할 일 1개 = 경험치 30(GOAL_XP)
  const st1 = zoneSign(S1, 'lot');
  assert.ok(st1.state === 'locked' && st1.tag.startsWith('땅 넓히기'), 'lot: 레벨이 되면 골드 조건 ' + st1.tag);
  S1.land = { owned: [...LAND_START, 'lot'] }; assert.equal(zoneSign(S1, 'lot').state, 'grow');
  const base2 = () => ({ ...base(), land: { owned: [...LAND_START, 'farm', 'shops', 'plaza', 'lot', 'park', 'station', 'homes'] } });
  // 가게 단계로 자라는 확장 예정지: 2단계면 진행 2/3, 끝까지 키우면 다 자람
  const S2 = base2(); S2.goal.i = 20; S2.shopLv = 2;
  const lot = zoneSign(S2, 'lot');
  assert.equal(lot.need, '가게 단계 2/3'); assert.ok(Math.abs(lot.progress - 2 / 3) < 1e-9);
  S2.shopLv = 99; S2.decor = Object.fromEntries([...Array(99)].map((_, i) => ['d' + i, true])); S2.cards = S2.decor; S2.helpers = S2.decor;
  Object.assign(S2.stats, { visits: 1e6, pets: 1e6 }); S2.stations.pantry = 99; S2.mini.plays = 1e6;
  for (const id of IDS) assert.deepEqual([zoneSign(S2, id).state, zoneSign(S2, id).tag, zoneSign(S2, id).progress], ['done', '다 자랐어요', 1], `${id} 끝까지 자람`);
});

// ───────── 구역별 지면 테마(12-15 00:43 "마을이 초라하지 않게 — 구역별 차별화(색 · 소품 · 분위기)") ─────────
test('구역별 지면 테마: 9구역 모두 테마 · 이웃 구역끼리 꽃 색이 다르다 · 잔디 구역(농장 · 공원 · 이웃 마을)은 땅 색 · 무늬 · 풀숲/풀포기 색이 저마다 · 밝은 색만 · 자리 판정', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const { ZONE_GROUND_THEME: T, GROUND_THEME_DEFAULT: D, themeZoneAt, themeAt } = G;
  assert.deepEqual(Object.keys(T).sort(), [...TOWN_ZONE_IDS].sort(), '9구역 모두 테마');
  for (const [id, t] of Object.entries(T)) {
    assert.ok(t.mood && t.flowers.length >= 2 && t.flowers.every((k) => Number.isInteger(k) && k >= 0 && k <= 5), `${id}: 분위기 · 꽃 색 2가지 이상(MEADOW_COLORS 0~5)`);
    assert.ok(t.density >= 1 && t.density <= 2, `${id}: 밀도 1~2 배`);
    assert.equal(!!t.halo, !!G.GROUND_SURFACE[id], `${id}: 포장 구역만 판 밖 둘레(halo)에 꽃이 핀다`);
  }
  // 이웃(구역 상자가 3 단위 안에서 맞닿는) 구역끼리 꽃 색 묶음이 같지 않다 → 걸어가며 분위기가 바뀐다
  const near = (a, b) => { const [ax0, az0, ax1, az1] = ZONE_RECT[a], [bx0, bz0, bx1, bz1] = ZONE_RECT[b]; return Math.max(bx0 - ax1, ax0 - bx1, 0) <= 3 && Math.max(bz0 - az1, az0 - bz1, 0) <= 3; };
  for (const a of TOWN_ZONE_IDS) for (const b of TOWN_ZONE_IDS) if (a < b && near(a, b)) assert.notDeepEqual([...T[a].flowers].sort(), [...T[b].flowers].sort(), `${a} · ${b} 이웃 구역 꽃 색이 다르다`);
  const grass = ['farm', 'park', 'homes'];
  assert.deepEqual(grass.map((id) => T[id].motif), ['hay', 'rings', 'lawn'], '잔디 구역 무늬가 저마다');
  assert.equal(new Set(grass.map((id) => T[id].tint)).size, 3, '잔디 구역 땅 색이 저마다');
  for (const id of grass) {
    const [r, g, b] = T[id].tint.match(/\d+/g).map(Number);
    assert.ok(0.299 * r + 0.587 * g + 0.114 * b >= 205, `${id}: 땅 색은 밝은 색만(잔디 밝기 회귀 방지) — ${T[id].tint}`);
    assert.ok(T[id].bush.length && T[id].tuft.length, `${id}: 풀숲 · 풀포기 색`);
  }
  assert.ok(T.park.density > T.plaza.density && T.plaza.density > D.density, '공원이 가장 빽빽 · 축제 광장 다음 · 구역 사이 잔디는 1');
  assert.deepEqual(D.flowers, [0, 1, 2, 3, 4, 5]);
  // 자리 판정: 구역 안 = 그 구역 · 포장 구역 둘레(halo) = 가까운 포장 구역 · 잔디 구역 바깥 · 먼 잔디 = null
  const mid = (id) => { const [x0, z0, x1, z1] = ZONE_RECT[id]; return [(x0 + x1) / 2, (z0 + z1) / 2]; };
  for (const id of TOWN_ZONE_IDS) assert.equal(themeZoneAt(ZONE_RECT, ...mid(id)), id, `${id} 가운데`);
  assert.equal(themeZoneAt(ZONE_RECT, ZONE_RECT.plaza[2] + 1, -7), 'plaza', '광장 동쪽 1 단위 밖 = 광장 둘레');
  assert.equal(themeZoneAt(ZONE_RECT, ZONE_RECT.park[0] - 1, 3), null, '공원 서쪽 바깥(잔디 구역은 둘레 없음)'); // (-20, 3): 농장 · 정류장 halo 밖
  assert.equal(themeZoneAt(ZONE_RECT, 0, 40), null, '마을 밖');
  assert.equal(themeAt(ZONE_RECT, 0, 40), D);
  assert.equal(themeZoneAt(Object.entries(ZONE_RECT).map(([id, rect]) => ({ id, rect })), ...mid('farm')), 'farm', '마을 브랜치 ZONES 배열 꼴도 받는다');
});

test('채움 나무(12-15 2차 채움 23 + 3차 이웃 마을 8): 31그루 · 높이 0.7 ~ 1.25 m(≤ 2 m) · 서로 2 m 이상 · 카메라 쪽에서 소품 · 0.1 m 넘는 다른 지면 장식을 가리지 않고, 나무 자신도 숨지 않음 · 구역 테마 갓 색', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const T = G.GROUND_FILL_TREES;
  assert.equal(T.length, 31);
  for (const t of T) { const b = G.fillTreeBox(t); assert.ok(b[5] >= 0.7 && b[5] <= 1.25 && b[5] <= G.GROUND_TREE_MAX_H, `나무 ${t}: 높이 ${b[5].toFixed(2)}`); }
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) assert.ok(Math.hypot(T[i][0] - T[j][0], T[i][1] - T[j][1]) >= 2, `나무 ${i} · ${j} 2 m 이상`);
  const trees = T.map((t) => viewShape([...G.fillTreeBox(t), '#tree']));
  const low = groundDecor(G).filter(([n, b]) => !n.startsWith('채움 나무') && b[5] > 0.1);
  const hid = low.map(([n, b]) => [n, viewHidden(b, trees)]).filter(([, f]) => f > 0);
  assert.deepEqual(hid.map(([n, f]) => `${n} ${(f * 100).toFixed(0)}%`), [], '채움 나무가 장식을 가림');
  const props = Object.entries(TOWN_PROPS).filter(([, p]) => p.mount !== 'air').map(([id, p]) => [id, viewHidden(propBox3(p), trees)]).filter(([, f]) => f > 0);
  assert.deepEqual(props, [], '채움 나무가 소품을 가림');
  // 나무끼리도 서로 숨지 않는다
  for (let i = 0; i < T.length; i++) assert.equal(viewHidden(G.fillTreeBox(T[i]), trees.filter((_, j) => j !== i)), 0, `나무 ${i} 가 다른 나무에 숨음`);
  // 검사가 실제로 잡는지: 나무 바로 북쪽 풀포기는 가려진다
  const big = T.reduce((m, t) => (t[2] > m[2] ? t : m));
  assert.ok(viewHidden([big[0] - 0.2, big[1] - 0.6, big[0] + 0.2, big[1] - 0.35, 0, 0.3], trees) > 0.3, '나무 바로 뒤(북쪽) 장식은 잡힌다');
  for (const id of ['farm', 'park', 'homes']) assert.ok(G.ZONE_GROUND_THEME[id].tree.length >= 2, `${id}: 나무 갓 색`);
});

// ───────── 12-15 Drive 'cheese-cat tripo' 전체 대조: 마을 밖 이웃 동네 14종(TOWN_HAMLET_GLB · GROUND_HAMLET) ─────────
test('이웃 동네 14종 + 바깥 띠 27종 + 셋째 띠 63종(Drive HD 경량화): 받은 파일 그대로 / 8,000 삼각형 경량화 · 118곳이 동 · 서쪽 들판 띠 안 · 서로 · 흙길 · 둘레 숲과 안 겹침 · 넓힌 동서 패닝으로 화면에 들어옴 · 가게 단계 연동 · 실물이 바닥에 서고 선언 상자 안', async () => {
  const G = await import('../www/js/data/town_ground.js');
  const dir = path.join(ROOT, 'www/assets/models'), manifest = JSON.parse(fs.readFileSync(path.join(dir, 'town.json'), 'utf8'));
  // 12-16 Hyper3D 건물 20종(data/town_hyper3d.js)도 같은 슬롯 표에 펼쳐 넣지만 이웃 동네가 아니다 — 여기서는 뺀다
  const ids = Object.keys(TOWN_HAMLET_GLB).filter((k) => !TOWN_HAMLET_GLB[k].hyper3d);
  assert.equal(ids.length, 14 + 27 + 63 + 23);
  assert.deepEqual(manifest.ready.filter((id) => !id.startsWith('h3d_')).slice(-127), ids, 'ready 끝 127개 = 이웃 동네(슬롯 순서) — Hyper3D 20종은 그 뒤');
  const first = ids.slice(0, 14), hd = ids.slice(14, 104), fourth = ids.slice(104);
  // 12-15 4차 넷째 띠 23종: 2차 · 3차 대조 때 뺀 것(중복 소형본의 HD판 · 무텍스처 · 불합격판) — 사용자 "321개 전부 반영 · 중복으로 제외하지 마"
  // 같은 날 정정 "테마 불일치는 빼": 사람 캐릭터 3(131 · 136 · 137)은 파일 · 자리 · 반입 기록 모두 없고 _intake4.excluded_theme 에만 남는다
  assert.deepEqual(Object.keys(manifest._intake4.excluded_theme).filter((k) => k !== '_doc'), ['131', '136', '137']);
  for (const id of ['hamlet_traveler_sword', 'hamlet_traveler_warrior', 'hamlet_traveler_knight']) {
    assert.ok(!manifest.ready.includes(id) && !manifest._intake[id] && !TOWN_HAMLET_GLB[id] && !G.GROUND_HAMLET.some(([k]) => k === id), `${id}: 테마 밖 → 뺌`);
    for (const d of ['', 'pack/', 'lite/']) assert.ok(!fs.existsSync(path.join(dir, d, townPropFile(id))), `${d}${id}: 파일 없음`);
  }
  for (const id of fourth) {
    const size = fs.statSync(path.join(dir, townPropFile(id))).size;
    assert.ok(id.startsWith('hamlet_') && size < 1024 * 1024, `${id}: ${size} B`);
    assert.match(manifest._intake[id], /12-15 4차.*경량화\(삼각형 [\d,]+.*텍스처 1024 jpeg · meshopt 없음\)/, `${id}: 경량화 기록`);
    assert.ok(manifest._intake[id].includes(`(${size.toLocaleString('en-US')} B)`), `${id}: 기록 크기 = 파일 크기`);
    assert.equal(manifest._intake4.placed_new[Object.keys(manifest._intake4.placed_new).find((n) => manifest._intake4.placed_new[n] === id)], id, `${id}: _intake4 대조표`);
    assert.ok(!TOWN_PROPS[id] && !TOWN_GROUND_GLB[id] && !TOWN_SHAPES[id] && !TOWN_BASE[id], `${id}: 다른 슬롯과 안 겹침`);
    if (G.HAMLET_FACE_FOODS.includes(id)) assert.ok(!G.GROUND_HAMLET.some(([k]) => k === id), `${id}: 얼굴 있는 빵 · 디저트 → 안 놓음`);
    else assert.ok(G.GROUND_HAMLET.some(([k]) => k === id), `${id}: 한 곳 이상 놓임`);
  }
  // 같은 모양 중복(079 · 114 · 148 · 156)은 기존 슬롯을 한 자리 더
  for (const id of ['hamlet_cat_roof_well', 'hamlet_pot_lamp', 'hamlet_fruit_tree', 'hamlet_cream_windmill']) assert.equal(G.GROUND_HAMLET.filter(([k]) => k === id).length, 2, `${id}: 두 곳`);
  for (const id of hd) {
    const size = fs.statSync(path.join(dir, townPropFile(id))).size;
    assert.ok(id.startsWith('hamlet_') && size < 1024 * 1024, `${id}: ${size} B`);
    assert.match(manifest._intake[id], /경량화\(삼각형 8,000 · 텍스처 1024 jpeg · meshopt 없음\)/, `${id}: 경량화 기록`);
    assert.ok(manifest._intake[id].includes(`(${size.toLocaleString('en-US')} B)`), `${id}: 기록 크기 = 파일 크기`);
    assert.match(manifest._intake[id], /글자 없음/);
    assert.ok(!TOWN_PROPS[id] && !TOWN_GROUND_GLB[id] && !TOWN_SHAPES[id] && !TOWN_BASE[id], `${id}: 다른 슬롯과 안 겹침`);
    if (G.HAMLET_FACE_FOODS.includes(id)) assert.ok(!G.GROUND_HAMLET.some(([k]) => k === id), `${id}: 얼굴 있는 빵 · 디저트 → 안 놓음`);
    else assert.ok(G.GROUND_HAMLET.some(([k]) => k === id), `${id}: 한 곳 이상 놓임`);
  }
  for (const id of first) {
    const f = path.join(dir, townPropFile(id)), size = fs.statSync(f).size;
    assert.ok(id.startsWith('hamlet_') && size < 2 * 1024 * 1024, `${id}: ${size} B`);
    assert.ok(new RegExp(`Drive [a-z_]+\\.glb.*\\(${size.toLocaleString('en-US')} B, 바이트 그대로`).test(manifest._intake[id]), `${id}: 반입 기록(Drive 원래 이름 · 받은 크기 그대로)`);
    assert.match(manifest._intake[id], /얼굴 · 글자 없음/);
    assert.ok(!TOWN_PROPS[id] && !TOWN_GROUND_GLB[id] && !TOWN_SHAPES[id] && !TOWN_BASE[id], `${id}: 다른 슬롯과 안 겹침`);
    if (G.HAMLET_FACE_FOODS.includes(id)) assert.ok(!G.GROUND_HAMLET.some(([k]) => k === id), `${id}: 얼굴 있는 빵 · 디저트 → 안 놓음`);
    else assert.ok(G.GROUND_HAMLET.some(([k]) => k === id), `${id}: 한 곳 이상 놓임`);
  }
  // 금속 텍스처가 있던 10종은 무광 보정(받은 파일은 그대로)
  for (const id of first) assert.equal(!!manifest.matte[id], !['hamlet_jam_cottage', 'hamlet_croissant_bench', 'hamlet_teacup_planter', 'hamlet_baguette_lamp'].includes(id), `${id}: matte`);
  // 자리: 띠 안 · 흙길에서 0.6 비킴 · 서로 0.4 띄움 · 높이 상한 · 둘레 숲 갓과 안 겹침
  const B = G.HAMLET_BAND, boxes = G.GROUND_HAMLET.map((a) => [a, G.hamletBox(a)]);
  assert.equal(boxes.length, 142, '145곳 − 얼굴 있는 빵 · 디저트 3D 3곳(12-16)');
  for (const [a, b] of boxes) {
    const tag = `${a[0]} (${a[1]}, ${a[2]})`, ax = [Math.abs(b[0]), Math.abs(b[2])];
    assert.ok(Math.min(...ax) >= B.xIn - 1e-9 && Math.max(...ax) <= B.xOut + 1e-9 && b[1] >= B.z0 && b[3] <= B.z1 && Math.sign(b[0]) === Math.sign(b[2]), `${tag}: 띠 안`);
    for (const lz of G.HAMLET_LANES_Z) assert.ok(b[3] <= lz - 0.6 || b[1] >= lz + 0.6, `${tag}: 흙길 z ${lz}`);
    assert.ok(b[5] <= G.GROUND_HAMLET_MAX_H + 1e-9, `${tag}: 높이 ${b[5]}`);
    assert.ok(!EDGE_FOREST.some(({ box: e }) => overlap(b, e)), `${tag}: 둘레 숲과 겹침`);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const [a, p] = boxes[i], [c, q] = boxes[j];
    assert.ok(!overlap([p[0] - 0.2, p[1] - 0.2, p[2] + 0.2, p[3] + 0.2], [q[0] - 0.2, q[1] - 0.2, q[2] + 0.2, q[3] + 0.2]), `${a[0]} ↔ ${c[0]}`);
  }
  // 화면: 마을 브랜치 PAN_MARGIN 2.5 로는 보이는 끝이 x ±34.5 라 하나도 안 보인다 → 동서만 HAMLET_PAN_MARGIN_X 로 넓히면 19곳 모두 들어온다(z 는 2.5 그대로)
  const TOWN = { x0: -32, x1: 32, z0: -22, z1: 22 };
  const seen = (m) => boxes.filter(([, b]) => Math.abs(b[0]) < TOWN.x1 + m && Math.abs(b[2]) < TOWN.x1 + m).length;
  assert.equal(seen(2.5), 0, 'PAN_MARGIN 2.5 그대로면 안 보임');
  assert.equal(seen(G.HAMLET_PAN_MARGIN_X), 142, '넓힌 동서 패닝에서 모두 보임');
  assert.equal(seen(28), 118, '넷째 띠 30곳은 12-15 4차에 넓힌 34 에서(28 이면 셋째 띠까지 118곳)');
  assert.equal(seen(20), 55, '셋째 띠 63곳은 12-15 3차에 넓힌 28 에서(예전 20 이면 안 띠 · 바깥 띠 55곳만)');
  assert.equal(seen(13), 19, '안 띠 19곳은 예전 여유 13 으로도 보임 · 바깥 띠는 넓힌 20 에서');
  for (const [a, b] of boxes) assert.ok(b[1] >= TOWN.z0 - 2.5 && b[3] <= TOWN.z1 + 2.5, `${a[0]}: z 패닝 안`);
  assert.ok(TOWN.x1 + G.HAMLET_PAN_MARGIN_X <= G.GROUND_EXTENT.x1 - 10, '보이는 끝 너머까지 땅이 깔림');
  // 가게 단계 연동: 새 게임 49 → 가게 2단계 52 → 3단계부터 55 (안 띠 17 → 18 → 19 + 바깥 띠 32 → 34 → 36)
  assert.deepEqual([1, 2, 3, 4, 5].map((lv) => G.hamletShown({ ...fresh(), shopLv: lv }).length), [136, 139, 142, 142, 142], '얼굴 있는 빵 · 디저트 3D 3곳 뺌(12-16)');
  assert.deepEqual(G.hamletShown(late()), G.GROUND_HAMLET);
  // 실물(받은 GLB): 바닥이 땅(떠 있지 않음) · 위는 선언 높이 안 · 바닥 자리는 상자 안
  const THREE = await import('../www/vendor/three/three.module.js');
  const { readGLBScene } = await import('./fixtures/town_glb_node.mjs');
  const T = await import('../www/js/game/town_props.js');
  const glbs = new Map(ids.map((id) => [id, readGLBScene(THREE, path.join(dir, townPropFile(id)))]));
  for (const [a, box] of boxes) {
    const o = T.buildTownGroundGLB(THREE, a[0], glbs, a[1], a[2], a[3], a[4]); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o, true), tag = `${a[0]} (${a[1]}, ${a[2]})`;
    assert.ok(b.min.y <= 0.005 && b.min.y >= -0.3, `${tag}: 바닥 y ${b.min.y.toFixed(3)}`);
    assert.ok(b.max.y <= box[5] + 0.005, `${tag}: 위 ${b.max.y.toFixed(3)} ≤ ${box[5].toFixed(3)}`);
    assert.ok(b.min.x >= box[0] - 0.02 && b.max.x <= box[2] + 0.02 && b.min.z >= box[1] - 0.02 && b.max.z <= box[3] + 0.02, `${tag}: 바닥 자리 상자 안`);
  }
});

test('핀치 줌: 손가락 가운데 아래 땅이 그대로 · ZOOM_MIN ~ ZOOM_MAX 로 제한', async () => {
  const T = await import('../www/js/data/town.js');
  const W = 1280, H = 720, cam = { cx: 0, cz: 2, zoom: 1 };
  const anchor = T.unproject(700, 380, cam, W, H);
  for (const ratio of [1.4, 1.9]) {
    const c = T.pinchCam(cam, 1, 200, 200 * ratio, anchor, 700, 380, W, H);
    assert.ok(Math.abs(c.zoom - Math.min(T.ZOOM_MAX, ratio)) < 1e-9);
    const g = T.unproject(700, 380, c, W, H);
    assert.ok(Math.hypot(g.x - anchor.x, g.z - anchor.z) < 1e-6, `${ratio}배: 땅 지점 고정 ${JSON.stringify(g)} ${JSON.stringify(anchor)}`);
  }
  assert.equal(T.pinchCam(cam, 1, 200, 20, anchor, 640, 360, W, H).zoom, T.ZOOM_MIN);
  assert.equal(T.pinchCam(cam, 1, 200, 2000, anchor, 640, 360, W, H).zoom, T.ZOOM_MAX);
  // 가장 축소해도 경계 제한이 그대로(마을 밖 허공을 보이지 않음)
  const far = T.pinchCam(cam, 1, 200, 20, { x: 999, z: 999 }, 640, 360, W, H);
  assert.deepEqual(far, { ...T.clampPan(far.cx, far.cz, W, H, far.zoom), zoom: T.ZOOM_MIN });
});
