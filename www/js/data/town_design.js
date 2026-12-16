// 마을 섬 설계 원본(12-15 합격 기준): 땅마다 중심 1 + 군집 → 빈자리에 채워 넣기(pack) → 빈 땅을 재서 꽃밭으로 채우기.
// 화면은 이 파일을 읽지 않는다(계산이 무겁다): node tools/town_layout_build.mjs 가 결과를 data/town_layout_gen.js 로 굳히고,
// data/town_plots.js 가 그 값을 읽는다. tools/town_layout.test.mjs 가 굳힌 값 = 지금 설계로 다시 만든 값인지 본다.
import { TOWN_PROPS, TOWN_BASE, TOWN_HAMLET_GLB, TOWN_GROUND_GLB, ZONE_STAGES } from './town_content.js';
import { onMainRoad } from './town.js';
import { PLOTS, PAINT, LAYOUT, TREE_STICKERS, BUILDING_IDS, rng, inPoly, segDist, lineDist, SPUR_SEGS, SPUR_W, floorShape, fieldShape, pondShape, meadowShape, ROADSIDE, isRoadside } from './town_plots.js';

// ───────── 설계: 땅마다 중심 1 + 군집 ─────────
// 멤버: 'p:<소품 id>'(구역 단계 소품, data/town_content.js TOWN_PROPS) · ['g', GLB id, 배율, 회전] · ['t', 나무, 높이] · ['b', 스티커, 높이]
// cond: 그 조건일 때만 그린다(plotGLBState) — 'annex'(가게 2단계부터 별관) · 'emptyLot'(가게 1단계 빈터) · 'noMilkShop'(우유 가게 전) · 'noFountain'(발바닥 분수 전)
//   · 'before:N'(구역 단계 N 전까지 — 단계 소품이 군집을 채우면 물러나는 자리 지킴이. N 은 tools/town_layout.test.mjs 가 단계마다 군집 · 틈을 재서 정한다)
const g = (id, s = 1, rot = 0, cond) => ['g', id, s, rot, cond];
const t = (id, h) => ['t', id, h];
const b = (id, h, cond) => ['b', id, h, cond];
export const DESIGN = {
  bakery: {
    center: { base: 'bakery_building' },
    clusters: [
      { at: [-14.2, -15.6], m: [t('cherry_blossom_tree', 5.6), t('apple_tree', 5.4)] },
      { at: [-5.4, -15.4], m: [t('twin_trees', 5.6), g('hamlet_topiary_pots', 1.1)] },
    ],
  },
  front: {
    center: { g: g('hamlet_bakery_sign', 1.1, -0.3), at: [-5.8, -1.9] },
    fixed: [['p:front_arch', [-9.5, -3.75]]],
    clusters: [
      { at: [-13.2, -2.5], m: [g('hamlet_topiary_pots', 1.25), g('hamlet_hydrangea_blue', 1.3, 0, 'before:1'), 'p:front_flowerbed', 'p:bakery_cheese_bench'] },
      { at: [-4.4, -3.45], m: [g('hamlet_picnic_umbrella', 1.35, 0.4), g('hamlet_picnic_blanket', 1.2, 0.4, 'before:2'), 'p:front_bench', 'p:front_streetlamp'] },
    ],
  },
  lot: {
    center: { g: g('hamlet_jam_cottage', 1.9, 0, 'annex'), at: [1.0, -9.2], alt: [b('storage_boxes', 1.3, 'emptyLot'), b('wood_sign', 1.4, 'emptyLot')] },
    fixed: [['p:lot_cafe_sign', 'annexFront']],
    clusters: [
      { at: [-1.4, -3.2], m: [g('hamlet_flower_wheelbarrow', 1.3, 0.6), g('hamlet_sunflowers', 1.1, 0, 'before:3'), 'p:lot_mailbox', 'p:lot_planters', 'p:lot_delivery_bike', g('hamlet_bread_stall', 1.05, 0, 'rival')] }, // 라이벌 이벤트 D0: 확장 예정지 옆 마롱의 마카롱 살롱 가판(docs/rival-share-growth §3)
      { at: [1.0, -15.8], m: [t('ground_pine_trees', 3.45), b('signpost', 1.2)] },
    ],
  },
  plaza: {
    center: { base: 'plaza_fountain', alt: [g('hamlet_garden_fountain', 2.0, 0, 'noFountain')] },
    fixed: [['p:plaza_flowerbeds', [12.5, -14.5]]],
    clusters: [
      { at: [7.9, -12.9], m: [g('ground_rose_bush', 1.2), 'p:plaza_pancake_stage', 'p:plaza_waffle_bench', g('hamlet_birdhouse', 1.1, 0, 'before:1')] },
      { at: [17.3, -12.7], m: ['p:plaza_donut_carousel', g('hamlet_flower_arbor', 1.0), 'p:plaza_meringue_lookout', g('hamlet_teacup_planter', 1.2)] },
      { at: [8.4, -3.2], m: ['p:plaza_donut_parasol', g('hamlet_honeypot_stand', 1.2, 0), 'p:plaza_popcorn_cart', 'p:plaza_balloon_cart', g('hamlet_sunflowers', 1.0, 0, 'before:1')] },
      { at: [16.7, -3.3], m: ['p:plaza_notice_board', g('hamlet_flower_hedge', 1.2, 0, 'before:1'), 'p:plaza_flower_clock', 'p:plaza_macaron_lamp', g('hamlet_picnic_blanket', 1.1, 0, 'before:2')] },
    ],
  },
  shops: {
    center: { base: 'shops_milk_shop', alt: [g('hamlet_milk_kiosk', 1.8, 0, 'noMilkShop')] },
    fixed: [['p:shops_lights', [25.6, -4.9]]],
    clusters: [
      { at: [21.3, -9.0], m: [g('h3d_general_store', 2.05), g('hamlet_pretzel_stand', 1.2, 0, 'before:1'), 'p:shops_baguette_sign', 'p:shops_milk_planter'] },
      { at: [29.9, -9.0], m: [g('h3d_cafe', 1.55), g('hamlet_teacup_planter', 1.3, 0, 'before:2'), 'p:shops_jam_planter'] },
      { at: [21.8, -3.0], m: [g('h3d_flower_shop', 1.55), g('hamlet_mailbox', 1.2, 0, 'before:1'), 'p:shops_fruit_stall', 'p:shops_milk_mailbox'] },
      { at: [30.2, -3.0], m: [g('h3d_post_office', 1.5), g('hamlet_pie_sign', 1.2, 0, 'before:3'), 'p:shops_bread_stand', 'p:shops_flower_cart', 'p:shops_pretzel_gate'] },
      { at: [33.4, -5.2], m: [g('h3d_bookstore', 1.45), g('hamlet_flower_wheelbarrow', 1.1), 'p:shops_jam_stand', 'p:shops_milk_lamp'] },
      { at: [21.2, -15.3], m: [t('ground_maple_tree', 3.6), g('ground_flower_hedge', 1.3)] },
      { at: [31.4, -15.0], m: [t('ground_bamboo_grove', 3.6), g('hamlet_clover_plant', 1.0)] },
      // 12-16 가게 해금 건물 6(Hyper3D): 가게 건물이 군집 앞머리. 앞줄 노점 자리(꽃집 · 서점 · 우체국)는 열리기 전 예전 노점 · 수레가 서고(data/town_hyper3d.js SHOP_BUILDINGS),
      // 여섯째 약국(Lv.13)은 동쪽 빈 꽃밭 띠에 새 군집 — 열리기 전엔 '공사 예정' 팻말
      { at: [32.8, -11.4], m: [g('h3d_pharmacy', 1.85), g('hamlet_clover_plant', 1.0)] },
    ],
  },
  station: {
    center: { g: g('hamlet_muffin_station', 2.0), at: [-27.8, 13.2] },
    clusters: [
      { at: [-31.6, 8.7], m: ['p:station_bus_stop', g('hamlet_gingerbread_stop', 1.2, 0, 'before:1'), 'p:station_town_sign', 'p:station_vending', g('hamlet_topiary_pots', 1.1)] },
      { at: [-22.4, 9.4], m: ['p:station_clock', g('hamlet_cat_signpost', 1.1, 0, 'before:2'), 'p:station_bakery_kiosk', 'p:station_bike_rack', b('signpost', 1.6)] },
      { at: [-33.4, 15.5], m: [t('bamboo', 3.9), t('ground_bamboo_grove', 3.7)] },
      { at: [-29.0, 21.4], m: [t('ground_cherry_tree', 3.6), t('apple_tree', 4.0)] },
      // 12-16 검수 '잠긴 땅 빈 잔디': 안개 너머 미리보기에도 서는(단계 조건 없음) 군집으로 빈 꽃밭 띠를 채운다
      { at: [-23.2, 17.2], m: [b('sunflower_bed', 1.1), b('picket_fence', 1.0)] },
    ],
  },
  park: {
    center: { g: g('hamlet_butter_bridge', 1.4, 0), at: [-8.0, 15.4] },
    fixed: [['p:park_duck_boat', [-12.6, 14.8]], ['p:park_lemon_boat', [-10.6, 16.2]], ['p:park_paw_bridge', [-15.0, 15.3]]],
    clusters: [
      { at: [-4.0, 9.4], m: ['p:park_roll_cake_swing', g('hamlet_pudding_trampoline', 1.3, 0, 'before:1'), 'p:park_cheese_slide', 'p:park_sandbox', 'p:park_seesaw', 'p:park_croissant_swing', 'p:park_roll_tunnel', 'p:park_mushroom_stools', t('ground_maple_tree', 3.8)] },
      { at: [-4.0, 20.6], m: ['p:park_milk_fountain', 'p:park_strawberry_fountain', 'p:park_cat_statue', 'p:park_paw_stones', 'p:park_flowerfield', 'p:park_picnic_set', t('cherry_blossom_tree', 3.4), g('hamlet_picnic_blanket', 1.1), b('sandbox', 1.0)] },
      { at: [-17.6, 8.6], m: ['p:park_waffle_wheel', g('hamlet_honey_well', 1.2), 'p:park_lighthouse', 'p:park_cat_ear_arch', 'p:park_cinnamon_lookout', g('hamlet_clover_plant', 1.0)] },
      { at: [-18.2, 21.6], m: ['p:park_acorn_library', g('hamlet_birdhouse', 1.2, 0, 'before:1'), 'p:park_jam_greenhouse', 'p:park_stone_well', 'p:park_pudding_pond', t('apple_tree', 3.4)] },
      // 12-16 검수 '공원 빈 잔디 · 잠긴 땅 빈 잔디': 연못 왼쪽 띠 · 오른쪽 빈 잔디(꽃 카펫만 깔리고 물체가 1.5 넘게 먼 곳)에 늘 서는 군집
      //   단계 조건이 없어 공원을 막 열었을 때도 · 잠긴 땅 미리보기(안개 너머)에도 선다
      //   2D 스티커만(GLB 0): 후반 초광폭 줌 1 화면이 이미 삼각형 예산 95,000 에 닿아 있다(town_content.test 화면 예산 실측) · 나무는 허용 목록이 모두 마을 3회
      { at: [-18.3, 15.0], m: [b('sunflower_bed', 1.2), b('wood_sign', 1.3), b('signpost', 1.2)] },
      { at: [-2.6, 16.4], m: [b('gazebo', 2.2), b('carousel', 2.0), b('sandbox', 1.1)] },
      { at: [-11.8, 8.0], m: [b('playground_slide', 1.4), b('storage_boxes', 1.2), b('sandbox', 1.0)] },
      { at: [-10.2, 21.4], m: [b('park_gate', 1.8), b('picket_fence', 1.0), b('seesaw', 1.1), g('ground_flower_bed', 1.2)] },
    ],
  },
  homes: {
    center: { g: g('hamlet_cat_lighthouse', 2.15), at: [20.6, 19.4] },
    clusters: [
      { at: [11.2, 9.6], m: [g('hamlet_jam_cottage', 1.95), 'p:homes_mailboxes', 'p:homes_post_sign', 'p:homes_rose_arch', 'p:homes_cupcake_balloon', g('ground_shrub_cluster', 1.1, 0, 'before:1')] },
      { at: [19.8, 9.4], m: [g('hamlet_tiny_cottage', 2.05), 'p:homes_cat_gate', 'p:homes_muffin_mailbox', 'p:homes_cat_well', 'p:homes_croissant_stop', g('hamlet_flower_hedge', 1.1)] },
      { at: [29.4, 9.6], m: [g('hamlet_green_roof_bakery', 1.75), 'p:homes_picket_fence', 'p:homes_cookie_clock', 'p:homes_cupcake_topiary', 'p:homes_clothesline', t('ground_maple_tree', 3.6)] },
      { at: [11.0, 20.4], m: [g('hamlet_cupcake_lighthouse', 1.85), 'p:homes_milk_tower', 'p:homes_gingerbread_windmill', 'p:homes_butter_gazebo', 'p:homes_cheese_lamp', t('ground_bamboo_grove', 3.6)] },
      { at: [21.9, 20.5], m: [g('hamlet_hydrangea_pink', 1.1), g('hamlet_teacup_planter', 1.1)] }, // 12-16 검수: 등대(중심)가 빈 꽃밭 위에 홀로 서 보였다 → 발치에 꽃 화분 군집
      { at: [29.6, 20.2], m: [g('hamlet_strawberry_windmill', 1.65), g('hamlet_hydrangea_pink', 1.3, 0, 'before:2'), 'p:homes_flower_arch', 'p:homes_shortcake_cottage', 'p:homes_honey_house', 'p:homes_teapot_gazebo', 'p:homes_garden'] },
      // 12-16 검수 '잠긴 땅 빈 잔디': 안개 너머 미리보기에도 서는(단계 조건 없음) 군집으로 빈 꽃밭 띠를 채운다
      //   집 스티커는 쓰지 않는다 — 2D 집이 옆 나무보다 작아 보이면 크기 위계(건물 > 나무)가 깨진다
      { at: [13.6, 16.3], m: [b('carousel', 2.0), b('seesaw', 1.1)] },
      { at: [27.4, 16.3], m: [b('storage_boxes', 1.3), b('picket_fence', 1.0)] },
    ],
  },
  farm: {
    center: { g: g('hamlet_cream_windmill', 1.6, -0.3), at: [-22.8, -11.0] },
    fixed: [['p:farm_scarecrow', [-30.0, -10.2]]],
    clusters: [
      { at: [-19.2, -5.6], m: ['p:farm_greenhouse', g('hamlet_stone_oven', 1.2, 0, 'before:1'), 'p:farm_cheese_bed', g('hamlet_water_pump', 1.25, 0.2), 'p:farm_flour_sacks', 'p:farm_bread_oven'] },
      { at: [-23.6, -16.0], m: [g('hamlet_hay_bale', 1.3, 0.5), g('hamlet_beehive', 1.2, 0, 'before:3'), 'p:farm_cheese_windmill', 'p:farm_hay', 'p:farm_croissant_arch'] },
      { at: [-31.6, -3.4], m: [g('hamlet_veg_garden', 1.5), g('hamlet_chicken_coop', 1.0, 0, 'before:1'), 'p:farm_egg_cart', 'p:farm_pretzel_fence', 'p:farm_honey_beehive', 'p:farm_flower_barrow'] },
      // 12-16 검수 '잠긴 땅 빈 잔디': 안개 너머 미리보기에도 서는(단계 조건 없음) 군집으로 빈 꽃밭 띠를 채운다
      { at: [-30.5, -16.0], m: [b('water_wheel', 1.6), b('sunflower_bed', 1.1)] },
      { at: [-24.0, -3.6], m: [b('red_mailbox', 1.0), b('wood_sign', 1.3)] },
    ],
  },
};

// ───────── 크기 ─────────
const glbDef = (id) => TOWN_HAMLET_GLB[id] || TOWN_GROUND_GLB[id];
const treeR = (id, h) => (TREE_STICKERS.includes(id) ? h * 0.24 : (Math.max(...glbDef(id).foot) * (h / glbDef(id).h)) / 2 * 0.86);
/** 멤버 → { kind, id, r(바닥 반지름), h(높이), s?, rot?, cond? } */
function member(m) {
  if (typeof m === 'string') {
    const id = m.slice(2), p = TOWN_PROPS[id];
    const [w, d] = p.foot || [0.6, 0.6];
    return { kind: 'prop', id, r: (Math.hypot(w, d) / 2) * 0.82 + 0.05, h: p.h, rot: p.rot || 0, mount: p.mount, inField: !!p.inField };
  }
  const [k, id, a, rot = 0, cond] = m;
  if (k === 'g') { const d = glbDef(id); return { kind: BUILDING_IDS.has(id) ? 'building' : 'glb', id, s: a, rot, cond, r: (Math.max(...d.foot) * a) / 2 * 0.9, h: d.h * a }; }
  if (k === 't') { const tree = { kind: 'tree', id, h: a, r: treeR(id, a) }; if (!TREE_STICKERS.includes(id)) { tree.s = a / glbDef(id).h; tree.rot = 0; } return tree; }
  return { kind: 'bb', id, h: a, r: Math.max(0.35, a * 0.3), cond: rot || undefined };
}
const baseR = (id) => { const [w, d] = TOWN_BASE[id].foot; return { rect: [TOWN_BASE[id].at[0] - w / 2, TOWN_BASE[id].at[1] - d / 2, TOWN_BASE[id].at[0] + w / 2, TOWN_BASE[id].at[1] + d / 2] }; };

// ───────── 채워 넣기(pack): 군집 기준점 둘레를 가까운 데부터 ─────────
const GAP = 0.12;
/** 자리를 못 찾은 멤버(설계 오류) — 테스트가 비어 있는지 본다 */
export const PACK_FAIL = [];
export function pack() {
  const items = []; // { zone, kind, id, x, z, r, h, s, rot, cond, cluster, center, fixed }
  const floors = PAINT.floors.map((f) => ({ zone: f[0], pts: floorShape(f) }));
  const ponds = PAINT.ponds.map((p) => pondShape(p)), fields = PAINT.wheat.map((f) => fieldShape(f));
  for (const [zone, D] of Object.entries(DESIGN)) {
    const [x0, z0, x1, z1] = PLOTS[zone], mine = items.length;
    const near = (x, z, r, it) => Math.hypot(it.x - x, it.z - z) < it.r + r + GAP;
    const hitRect = (x, z, r, [rx0, rz0, rx1, rz1]) => x > rx0 - r && x < rx1 + r && z > rz0 - r && z < rz1 + r;
    const blocked = (x, z, r, m) => {
      if (x < x0 + r + 0.25 || x > x1 - r - 0.25 || z < z0 + r + 0.25 || z > z1 - r - 0.25) return true;
      if (onMainRoad(x, z, r + 0.3)) return true;
      if (SPUR_SEGS.some(([ax, az, bx, bz]) => segDist(x, z, ax, az, bx, bz) < SPUR_W / 2 + r + 0.2)) return true;
      if (PAINT.paths.some(([, , w, pts, closed]) => lineDist(pts, x, z, closed) < w / 2 + r + 0.2)) return true;
      if (m.mount !== 'water' && ponds.some((p) => inPoly(p, x, z) || lineDist(p, x, z, true) < r + 0.5)) return true;
      if (!m.inField && fields.some((f) => inPoly(f, x, z) || lineDist(f, x, z, true) < r + 0.3)) return true;
      if (m.kind === 'tree' && floors.some((f) => inPoly(f.pts, x, z) || lineDist(f.pts, x, z, true) < r * 0.6)) return true;
      for (let i = mine; i < items.length; i++) { const it = items[i]; if (it.rect ? hitRect(x, z, r + GAP, it.rect) : near(x, z, r, it)) return true; }
      return false;
    };
    const put = (m, x, z, extra) => { const it = { zone, ...m, x: +x.toFixed(2), z: +z.toFixed(2), ...extra }; items.push(it); return it; };
    // 중심
    const C = D.center;
    if (C.base) {
      const B = TOWN_BASE[C.base];
      items.push({ zone, kind: BUILDING_IDS.has(C.base) ? 'building' : 'base', id: C.base, x: B.at[0], z: B.at[1], r: Math.max(...B.foot) / 2, h: B.h, center: true, ...(C.base === 'bakery_building' ? baseR(C.base) : {}) });
      for (const a of C.alt || []) put(member(a), B.at[0], B.at[1], { center: true, alt: true });
    } else {
      put(member(C.g), C.at[0], C.at[1], { center: true });
      for (const a of C.alt || []) put(member(a), C.at[0] + (a === C.alt[1] ? 1.2 : -0.6), C.at[1] + 0.4, { center: true, alt: true });
    }
    // 그 자리에 고정(벽 · 물 위 · 지나가는 문)
    const annex = items.find((i) => i.zone === 'lot' && i.id === 'hamlet_jam_cottage');
    for (const [key, at] of D.fixed || []) {
      const m = member(key);
      const [x, z] = at === 'annexFront' ? [annex.x, annex.z + annex.r + 0.15] : at;
      const it = put(m, x, z, { fixed: true });
      if (m.id === 'front_arch' || m.id === 'plaza_flowerbeds') { const [w, d] = TOWN_PROPS[m.id].foot; it.rect = [x - w / 2, z - d / 2, x + w / 2, z + d / 2]; }
      if (m.mount === 'wall' || m.mount === 'air') it.r = 0; // 벽 · 공중: 바닥을 차지하지 않는다
    }
    // 군집: 기준점에서 가까운 빈자리부터(나선). 늘 서 있는 멤버(GLB · 나무 · 2D)가 먼저 기준점 둘레를 차지하고 구역 단계 소품('p:')은 그 바깥에 붙는다
    //   → 구역을 막 연 단계 0 에서도 늘 서는 멤버끼리 붙어 있다(단계 소품 자리가 사이에 끼면 흩뿌린 것처럼 보인다)
    D.clusters.forEach((cl, ci) => {
      const r0 = rng(ci * 97 + zone.length * 31 + 7)() * Math.PI * 2;
      //   단계 소품은 먼저 오는 단계부터(나중 단계 소품 자리가 먼저 선 것 사이에 끼지 않게)
      const stageOf = (x) => ZONE_STAGES[zone].stages.findIndex((st) => (st.props || []).includes(x.slice(2)));
      for (const raw of [...cl.m.filter((x) => typeof x !== 'string'), ...cl.m.filter((x) => typeof x === 'string').sort((a, b) => stageOf(a) - stageOf(b))]) {
        const m = member(raw);
        let spot = null;
        for (let d = 0; d <= 9 && !spot; d += 0.2) {
          const n = d === 0 ? 1 : Math.max(8, Math.round((2 * Math.PI * d) / 0.45));
          for (let k = 0; k < n; k++) {
            const a = r0 + (k / n) * Math.PI * 2, x = cl.at[0] + Math.cos(a) * d, z = cl.at[1] + Math.sin(a) * d;
            if (!blocked(x, z, m.r, m)) { spot = [x, z]; break; }
          }
        }
        if (!spot) { PACK_FAIL.push(`${zone} 군집 ${ci}: ${m.id}`); continue; }
        put(m, spot[0], spot[1], { cluster: ci });
      }
    });
  }
  return items;
}

// ───────── 빈 땅 채우기: 꽃밭 · 클로버 · 허브 ─────────
export const CELL = 0.5;
/** 땅 조각의 칸(CELL)마다 무엇이 덮고 있나(그림 · 물체). meadows 를 넣으면 꽃밭까지 — tools/town_layout.test.mjs 가 같은 함수로 잰다 */
export function coverage(zone, { meadows = PAINT.meadows, items = LAYOUT } = {}) {
  const [x0, z0, x1, z1] = REGIONS[zone], cells = [];
  const side = isRoadside(zone), my = (z) => side || z === zone; // 길가 띠는 옆 땅의 바닥 · 물체가 걸쳐도 덮인 것으로 본다
  const floors = PAINT.floors.filter((f) => my(f[0])).map(floorShape);
  const ponds = PAINT.ponds.filter((p) => my(p[0])).map(pondShape), fields = PAINT.wheat.filter((f) => my(f[0])).map(fieldShape);
  const paths = PAINT.paths.filter((p) => my(p[0]));
  const its = items.filter((i) => my(i.zone) && i.r > 0);
  const mds = meadows.filter((m) => m[0] === zone).map((m) => ({ m, pts: meadowShape(m) }));
  for (let z = z0 + CELL / 2; z < z1; z += CELL) for (let x = x0 + CELL / 2; x < x1; x += CELL) {
    if (onMainRoad(x, z)) continue; // 큰길은 땅 조각 넓이에 안 센다
    const by = SPUR_SEGS.some(([ax, az, bx, bz]) => segDist(x, z, ax, az, bx, bz) < SPUR_W / 2) ? 'path'
      : paths.some(([, , w, pts, closed]) => lineDist(pts, x, z, closed) < w / 2) ? 'path'
        : floors.some((f) => inPoly(f, x, z)) ? 'floor'
          : ponds.some((p) => inPoly(p, x, z) || lineDist(p, x, z, true) < 0.4) ? 'pond'
            : fields.some((f) => inPoly(f, x, z)) ? 'field'
              : its.some((i) => (i.rect ? x > i.rect[0] && x < i.rect[2] && z > i.rect[1] && z < i.rect[3] : Math.hypot(i.x - x, i.z - z) < i.r * 0.8)) ? 'item' // 보수적으로(실제 바닥보다 좁게) — tools/town_audit.mjs 실측과 어긋나지 않게
                : mds.some((d) => inPoly(d.pts, x, z)) ? 'meadow' : null;
    cells.push([x, z, by]);
  }
  return cells;
}
export const MEADOW_KINDS = ['wildflower', 'clover', 'lavender', 'tulip', 'herb', 'daisy'];
const PLOT_MEADOW = { farm: ['herb', 'clover', 'daisy'], bakery: ['tulip', 'clover', 'daisy'], front: ['tulip', 'daisy'], lot: ['clover', 'daisy', 'herb'], plaza: ['lavender', 'tulip', 'clover'],
  shops: ['daisy', 'clover', 'tulip'], station: ['clover', 'herb', 'wildflower'], park: ['wildflower', 'clover', 'daisy'], homes: ['lavender', 'clover', 'tulip', 'wildflower'], // 12-16: 군집을 더해 꽃밭 순번이 밀려도 집 사이(22, 12) 둘레는 들꽃 · 튤립 — 잔디 채도(town_props_test 지면 확대)
  side_n: ['wildflower', 'daisy', 'tulip', 'clover'], side_c: ['lavender', 'daisy', 'wildflower'] };
const REGIONS = { ...PLOTS, ...ROADSIDE };
/** [구역, 종류, x, z, 반폭, 반깊이, 씨앗] */
export const EMPTY_MAX = 0.15;
export function fillMeadows(items) {
  const out = [];
  for (const zone of Object.keys(REGIONS)) {
    const kinds = PLOT_MEADOW[zone];
    let seed = zone.length * 1000 + 17;
    for (let guard = 0; guard < 400; guard++) {
      const cells = coverage(zone, { meadows: out, items });
      const empty = cells.filter((c) => !c[2]);
      if (empty.length / cells.length <= EMPTY_MAX * 0.55) break;
      // 가장 넓은 빈자리: 덮인 칸에서 가장 먼 빈 칸
      const covered = cells.filter((c) => c[2]);
      let best = null;
      for (const [x, z] of empty) {
        let d = Infinity;
        for (const [cx, cz] of covered) { const q = Math.hypot(cx - x, cz - z); if (q < d) d = q; if (d < (best?.d ?? 0)) break; }
        const [px0, pz0, px1, pz1] = REGIONS[zone]; d = Math.min(d, x - px0 + 0.6, px1 - x + 0.6, z - pz0 + 0.6, pz1 - z + 0.6);
        if (!best || d > best.d) best = { x, z, d };
      }
      if (!best) break;
      const r = Math.max(1.1, Math.min(3.4, best.d * 1.35)), k = kinds[out.filter((m) => m[0] === zone).length % kinds.length];
      out.push([zone, k, +best.x.toFixed(2), +best.z.toFixed(2), +(r * 1.18).toFixed(2), +(r * 0.92).toFixed(2), ++seed]);
    }
  }
  return out;
}


/** 설계 → { items, meadows, fail } (town_layout_gen.js 에 굳히는 값) */
export function buildTownLayout() {
  PACK_FAIL.length = 0;
  const items = pack();
  return { items, meadows: fillMeadows(items), fail: [...PACK_FAIL] };
}
