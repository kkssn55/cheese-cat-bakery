#!/usr/bin/env node
// 마을 구역 소품(game/town_props.js) 브라우저 테스트: 코드 도형 99종이 선언한 자리 · 크기 안에 그려지는지,
// 3D 슬롯(town.json + town_<id>.glb)이 있으면 GLB 로 바뀌고, 없거나 깨지면 그 소품만 코드 도형 + 경고 한 줄인지.
//   node tools/town_props_test.mjs [--shot <png 경로>] [--lod-shot <폴더>]
//   (--shot: 후반 상태 마을 소품을 55° 로 내려다본 그림, --lod-shot: 화면 예산 — 가장 무거운 16:9 화면의 원본 / LOD 그림 둘)
// 실제 소품 GLB 는 저장소에 없다. GLB 경로는 테스트용 meshopt GLB(tools/fixtures/meshopt_test.glb)를 page.route 로 끼워 확인한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(new URL(import.meta.url).pathname);
const www = path.resolve(here, '../www');
const FIXTURE = fs.readFileSync(path.join(here, 'fixtures/meshopt_test.glb'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/town_props_test.html') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#bfe09a"><canvas id="c" width="1280" height="720"></canvas></body>');
  const file = path.join(www, u);
  if (!file.startsWith(www) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/town_props_test.html`;
const si = process.argv.indexOf('--shot'), SHOT = si > 0 ? process.argv[si + 1] : null;
const li = process.argv.indexOf('--lod-shot'), LOD_SHOT = li > 0 ? process.argv[li + 1] : null;
const gi = process.argv.indexOf('--grade-shot'), GRADE_SHOT = gi > 0 ? process.argv[gi + 1] : null;
const browser = await chromium.launch();
const step = (s) => console.log(`  ✓ ${s}`);

/** models: { 'town.json': body | null(404), 'town_<id>.glb': Buffer | string(깨짐) } — 없는 키는 실제 파일(없으면 404) */
async function open(models) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], warns = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text());
    if (m.type() === 'warning' && m.text().includes('[마을 소품]')) warns.push(m.text());
  });
  if (models) await p.route('**/assets/models/town**', (r) => {
    const key = r.request().url().split('/assets/models/')[1].split('?')[0];
    if (!(key in models)) return r.continue();
    const v = models[key];
    if (v == null) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: key.endsWith('.json') ? 'application/json' : 'model/gltf-binary', body: typeof v === 'object' && !Buffer.isBuffer(v) ? JSON.stringify(v) : v });
  });
  await p.goto(URL0);
  // 받기 제한: 게임은 25초(TOWN_LOAD_MS)지만, CI 는 시험 14개를 함께 돌려 CPU 를 나눠 써 큰 GLB 디코딩이 25초를 넘을 때가 있다(12-16 #113: park_paw_stones).
  // 여기서는 '받아지는가'를 보므로 120초로 늘린다 — 404 · 깨진 파일은 제한과 상관없이 바로 실패한다
  await p.evaluate(async () => { (await import('/js/game/town_props.js')).townLoadOpts.ms = 120000; });
  return { p, errors, warns };
}

/** 후반 상태로 모든 구역 소품을 짓고, 소품마다 마을 좌표 바운딩 박스 · 출처를 돌려준다(필요하면 그림도) */
const build = (p, shot) => p.evaluate(async (shot) => {
  const THREE = await import('/vendor/three/three.module.js');
  const C = await import('/js/data/town_content.js');
  const T = await import('/js/game/town_props.js');
  const S = { goal: { i: 99 }, shopLv: 5, decor: Object.fromEntries([...Array(12)].map((_, i) => ['d' + i, true])), cards: Object.fromEntries([...Array(12)].map((_, i) => ['c' + i, 1])),
    stats: { visits: 5000, pets: 999 }, stations: { pantry: 15 }, helpers: { a: 1, b: 1, c: 1, d: 1, e: 1 }, mini: { plays: 99 } };
  const ids = C.TOWN_ZONE_IDS.flatMap((z) => C.zoneProps(S, z));
  const kit = T.townPropKit(THREE);
  const loaded = await T.loadTownGLBs(THREE, { base: '/assets/models/' });
  const { group, src } = T.buildTownProps(THREE, kit, ids, loaded.glbs);
  const base = {}, baseObjs = [];
  for (const id of [...C.zoneBase(S, 'farm'), ...C.zoneBase(S, 'plaza')]) { // 밀밭(없음 → 코드) · 고양이 발바닥 분수(광장 1단계부터)
    const o = T.buildTownBase(THREE, id, loaded.glbs);
    if (!o) { base[id] = null; continue; }
    o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); let meshes = 0; o.traverse((m) => { if (m.isMesh) meshes++; });
    base[id] = { min: b.min.toArray(), max: b.max.toArray(), meshes }; baseObjs.push(o);
  }
  const scene = new THREE.Scene(); scene.add(group); for (const o of baseObjs) scene.add(o);
  group.updateMatrixWorld(true);
  const boxes = {};
  for (const o of group.children) {
    const b = new THREE.Box3().setFromObject(o);
    let meshes = 0; o.traverse((m) => { if (m.isMesh) meshes++; });
    boxes[o.userData.townProp] = { min: b.min.toArray(), max: b.max.toArray(), meshes };
  }
  let px = 0;
  if (shot) {
    // 마을 화면과 같은 각도(55°)의 직교 카메라 + 구역 바닥 + 기본 건물 자리(납작한 상자)로 소품만 보이게
    const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0xbfe09a); renderer.setSize(1280, 720, false);
    const cam = new THREE.OrthographicCamera(-34, 34, 19, -19, -100, 200);
    const pitch = 55 * Math.PI / 180;
    cam.position.set(0, Math.sin(pitch) * 60, Math.cos(pitch) * 60); cam.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c7a8, 1.6)); const sun = new THREE.DirectionalLight(0xfff2e0, 1.4); sun.position.set(-8, 20, 12); scene.add(sun);
    for (const [id, [x0, z0, x1, z1]] of Object.entries(C.ZONE_RECT)) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 0.3, 0.06, z1 - z0 - 0.3), new THREE.MeshLambertMaterial({ color: { bakery: 0xf6c98f, front: 0xf3dfc0, lot: 0xe6d2a8, plaza: 0xf1e4cf, shops: 0xf5d9c9, farm: 0xd9e6a3, station: 0xdfe3ee, park: 0xbfe3a1, homes: 0xf4d6b8 }[id] }));
      m.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2); scene.add(m);
    }
    const road = new THREE.MeshLambertMaterial({ color: 0xd9c7a6 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(66, 0.08, 4), road); r1.position.set(0, 0.04, 3); scene.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(4, 0.08, 20), road); r2.position.set(3, 0.04, 13); scene.add(r2);
    renderer.render(scene, cam);
    const g = renderer.getContext(), buf = new Uint8Array(4 * 1280 * 720);
    g.readPixels(0, 0, 1280, 720, g.RGBA, g.UNSIGNED_BYTE, buf);
    for (let i = 0; i < buf.length; i += 4) if (Math.abs(buf[i] - 0xbf) + Math.abs(buf[i + 1] - 0xe0) + Math.abs(buf[i + 2] - 0x9a) > 30) px++;
    renderer.dispose();
  }
  kit.dispose(); T.disposeTownGLBs(loaded.glbs);
  return { ids, src, boxes, loaded: { ready: loaded.ready, loaded: loaded.loaded, failed: loaded.failed }, props: C.TOWN_PROPS, base, baseDefs: C.TOWN_BASE, px };
}, shot);

/** 코드 도형이 선언한 자리 · 크기 안에 있는지 (GLB 맞춤과 같은 기준) */
function checkFit(id, box, def, tol = 0.25) {
  const [x0, y0, z0] = box.min, [x1, y1, z1] = box.max;
  assert.ok(box.meshes > 0, `${id}: 도형이 있다`);
  assert.ok(y1 - Math.max(0, y0) <= def.h * 1.3 + 0.15 || def.mount === 'wall', `${id}: 높이 ${(y1 - y0).toFixed(2)} ≤ h ${def.h}`);
  if (def.mount === 'ground' || def.mount === 'water') {
    const [w, d] = def.foot, c = Math.abs(Math.cos(def.rot || 0)), s = Math.abs(Math.sin(def.rot || 0));
    const hw = (w * c + d * s) / 2 + tol, hd = (w * s + d * c) / 2 + tol;
    assert.ok(x0 >= def.at[0] - hw && x1 <= def.at[0] + hw && z0 >= def.at[1] - hd && z1 <= def.at[1] + hd,
      `${id}: 바닥 ${[(x1 - x0).toFixed(2), (z1 - z0).toFixed(2)]} 가 자리 ${def.foot} 안 (중심 ${def.at})`);
    assert.ok(y0 >= -0.01, `${id}: 땅 아래로 안 들어감`);
  } else { // 벽 · 공중: 맞춤 상자(fit) 안 · 올린 높이(y)부터
    const [w, d] = def.fit;
    assert.ok(x0 >= def.at[0] - w / 2 - tol && x1 <= def.at[0] + w / 2 + tol && z0 >= def.at[1] - d / 2 - tol && z1 <= def.at[1] + d / 2 + tol,
      `${id}: ${[(x1 - x0).toFixed(2), (z1 - z0).toFixed(2)]} 가 맞춤 상자 ${def.fit} 안 (중심 ${def.at})`);
    assert.ok(y0 >= def.y - tol && y1 <= def.y + def.h * 1.3 + tol, `${id}: 높이 ${y0.toFixed(2)}~${y1.toFixed(2)} 가 y ${def.y} 부터 h ${def.h}`);
  }
}
/** 소품끼리 실제 도형 상자가 3D 로 겹치는 쌍 (꽃길처럼 가운데가 트인 소품은 상자로 보면 넓으니 tol 만큼 줄여 본다) */
function clashes(boxes, ids, tol = 0.02) {
  const out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = boxes[ids[i]], b = boxes[ids[j]];
    if ([0, 1, 2].every((k) => a.min[k] + tol < b.max[k] - tol && b.min[k] + tol < a.max[k] - tol)) out.push(`${ids[i]} ↔ ${ids[j]}`);
  }
  return out;
}

try {
  console.log('마을 구역 소품');

  // 1) 지금 저장소: town.json ready = 베이커리 건물(바닥 교체) + Tripo 리토폴로지본 3종(12-14 03:52: 발바닥 디딤돌 · 치즈 벤치 · 고양이 귀 아치)
  //    + 04:20 3종(고양이 시계탑 · 우유병 가로등 = 소품, 고양이 발바닥 분수 = 분수 바닥 교체)
  //    → 그 일곱만 요청, 다섯 소품은 실제 GLB 가 자리 상자 안 · 바닥이 땅, 분수는 4.8 × 4.8 자리, 나머지 34종은 코드 도형, 소품끼리 3D 겹침 0, 경고 0
  {
    const { p, errors, warns } = await open(null);
    const asked = [];
    p.on('request', (r) => { if (/assets\/models\/town_/.test(r.url())) asked.push(r.url().split('/assets/models/')[1]); });
    const r = await build(p, SHOT);
    const REAL = ['park_paw_stones', 'bakery_cheese_bench', 'park_cat_ear_arch', 'station_clock', 'shops_milk_lamp', 'homes_cat_gate', 'homes_flower_arch', 'park_lighthouse', 'shops_jam_lamp', 'station_bus_stop', 'park_croissant_swing', 'shops_milk_mailbox', 'front_bread_bench', 'park_milk_fountain', 'shops_jam_planter', 'homes_post_sign', 'plaza_notice_board', 'lot_cafe_sign', 'homes_cat_well', 'homes_cheese_lamp', 'shops_milk_planter', 'farm_flour_sacks', 'farm_egg_cart', 'farm_croissant_arch', 'farm_cheese_bed', 'farm_pretzel_fence', 'station_bakery_kiosk', 'plaza_donut_parasol', 'park_paw_bridge',
      'homes_butter_gazebo', 'farm_honey_beehive', 'homes_cupcake_topiary', 'park_roll_cake_swing', 'farm_cheese_windmill', 'plaza_pancake_stage', 'park_strawberry_fountain', 'shops_pretzel_gate', 'homes_muffin_mailbox', 'homes_teapot_gazebo', 'plaza_waffle_bench', 'park_cinnamon_lookout',
      'plaza_macaron_lamp', 'homes_croissant_stop', 'shops_baguette_sign', 'park_roll_tunnel',
      'homes_cookie_clock', 'homes_milk_tower', 'park_cheese_slide', 'park_jam_greenhouse',
      'park_waffle_wheel', 'park_acorn_library', 'plaza_meringue_lookout',
      'plaza_popcorn_cart', 'plaza_donut_carousel', 'park_pudding_pond', 'homes_honey_house',
      'homes_gingerbread_windmill', 'homes_cupcake_balloon',
      'homes_shortcake_cottage', 'park_lemon_boat',
      'park_stone_well', 'homes_picket_fence', 'park_picnic_set', 'park_mushroom_stools', 'homes_rose_arch', 'farm_flower_barrow',
      'front_bench', 'front_flowerbed', 'lot_planters'];
    const READY = ['bakery_building', 'park_paw_stones', 'bakery_cheese_bench', 'park_cat_ear_arch', 'station_clock', 'plaza_fountain', 'shops_milk_lamp', 'homes_cat_gate', 'homes_flower_arch', 'park_lighthouse', 'shops_jam_lamp', 'station_bus_stop', 'park_croissant_swing', 'shops_milk_mailbox', 'front_bread_bench', 'park_milk_fountain', 'shops_jam_planter', 'homes_post_sign', 'plaza_notice_board', 'lot_cafe_sign', 'homes_cat_well', 'homes_cheese_lamp', 'shops_milk_planter', 'farm_flour_sacks', 'farm_egg_cart', 'farm_croissant_arch', 'farm_cheese_bed', 'farm_pretzel_fence', 'station_bakery_kiosk', 'plaza_donut_parasol', 'park_paw_bridge',
      'homes_butter_gazebo', 'farm_honey_beehive', 'homes_cupcake_topiary', 'park_roll_cake_swing', 'farm_cheese_windmill', 'plaza_pancake_stage', 'park_strawberry_fountain', 'shops_pretzel_gate', 'homes_muffin_mailbox', 'homes_teapot_gazebo', 'plaza_waffle_bench', 'park_cinnamon_lookout',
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
      'hamlet_honeypot_stand', 'hamlet_flower_arbor', 'hamlet_honeycomb_cottage', 'hamlet_topiary_pots', 'hamlet_wood_signpost', 'hamlet_white_fence', 'hamlet_garden_gazebo', 'hamlet_water_pump', 'hamlet_birdhouse', 'hamlet_street_lamp', 'hamlet_picnic_umbrella', 'hamlet_veg_garden', 'hamlet_beehive', 'hamlet_pretzel_stand', 'hamlet_chicken_coop', 'hamlet_flower_wheelbarrow', 'hamlet_hay_bale', 'hamlet_stone_oven', 'hamlet_cat_statue', 'hamlet_cat_signpost', 'hamlet_plaza_fountain', 'hamlet_bread_stall', 'hamlet_bakery_sign', 'hamlet_cat_white', 'hamlet_cat_calico', 'hamlet_cat_black', 'hamlet_cat_kitten', 'hamlet_cheese_cat_arch', 'hamlet_curved_path', 'hamlet_sunflowers', 'hamlet_blossom_topiary', 'hamlet_sunflower_patch', 'hamlet_round_tree', 'hamlet_bread_bicycle', 'hamlet_tulip_bed', 'hamlet_crescent_bed', 'hamlet_cat_roof_well', 'hamlet_cheese_block_bench', 'hamlet_mailbox', 'hamlet_pot_lamp', 'hamlet_ceramic_cat_basket', 'hamlet_ceramic_cat_baker', 'hamlet_ceramic_cat_scarf', 'hamlet_ceramic_cat_arch', 'hamlet_ceramic_cat_sit', 'hamlet_ceramic_cat_bag', 'hamlet_cat_ginger_tabby', 'hamlet_sunflower_tuft', 'hamlet_cat_chubby_baker', 'hamlet_cheese_bread_rock', 'hamlet_cat_chibi_white', 'hamlet_cat_blob_black', 'hamlet_cat_black_bow', 'hamlet_cat_orange_baker', 'hamlet_cat_cookie_baker', 'hamlet_cat_calico_glasses', 'hamlet_cat_white_apron', 'hamlet_bakery_oven', 'hamlet_cat_tower', 'hamlet_cat_calico_vest', 'hamlet_cat_orange_scarf', 'hamlet_pastry_counter', 'hamlet_tiny_cottage', 'hamlet_bakery_corner', 'hamlet_rose_cat_arch', 'hamlet_milk_kiosk', 'hamlet_croissant_lamp', 'hamlet_fruit_tree', 'hamlet_jam_stall', 'hamlet_fruit_stall', 'hamlet_cream_windmill', 'hamlet_cat_white_fluffy', 'hamlet_cat_black_ribbon', 'hamlet_cat_calico_kitten', 'hamlet_cat_ginger', 'hamlet_cat_black_round', 'hamlet_cat_brown_kitten', 'hamlet_cat_black_kitten', 'hamlet_cat_white_kitten', 'hamlet_cat_calico_round', 'hamlet_cat_grey_chibi', 'hamlet_flower_tree', 'hamlet_cat_lamp_sign', 'hamlet_cat_water_bowl', 'hamlet_garden_fountain', 'hamlet_rose_gate', 'hamlet_bakery_market', 'hamlet_green_roof_bakery', 'hamlet_cat_grey_apron', 'hamlet_jam_jar_lamp', 'hamlet_butter_bridge', 'hamlet_cookie_clock_tower', 'hamlet_macaron_ferris_wheel', 'hamlet_egg_carton_greenhouse', 'hamlet_caramel_pudding', 'hamlet_cat_cream_clay', 'hamlet_cat_peach_clay', 'hamlet_cat_lighthouse', 'hamlet_pudding_trampoline', 'hamlet_cheese_slide', 'hamlet_pretzel_arch', 'hamlet_hydrangea_blue', 'hamlet_picnic_blanket', 'hamlet_hydrangea_pink', 'hamlet_sunflower_tall', 'hamlet_wheat_plot', 'hamlet_flower_cart', 'hamlet_wisteria_patch', 'hamlet_pie_sign', 'hamlet_flower_hedge', 'hamlet_kitten_black', 'hamlet_kitten_white', 'hamlet_cat_calico_plump',
      // 12-16 Hyper3D 건물 20종(data/town_hyper3d.js · docs/HYPER3D_ASSETS.md)
      'h3d_flower_shop', 'h3d_general_store', 'h3d_cafe', 'h3d_bookstore', 'h3d_post_office', 'h3d_pharmacy', 'h3d_hair_salon', 'h3d_toy_shop', 'h3d_cherry_blossom_bakery', 'h3d_halloween_pumpkin_bakery', 'h3d_christmas_kiosk', 'h3d_winter_hair_salon', 'h3d_poinsettia_cottage', 'h3d_blossom_kiosk', 'h3d_lavender_blossom_bakery', 'h3d_beach_kiosk', 'h3d_matcha_ice_cream', 'h3d_orange_mint_cafe', 'h3d_maple_book_cottage', 'h3d_maple_pumpkin_bakery',
      // 12-16 2차: Hyper3D 상점 카탈로그 26종
      'h3d_lemon_cottage', 'h3d_blue_cat_statue', 'h3d_rainbow_toy_shop', 'h3d_lilac_cottage', 'h3d_coral_mushroom_house', 'h3d_purple_clock_lamp', 'h3d_strawberry_ice_cream_house', 'h3d_earmuff_snow_cat', 'h3d_strawberry_cake_house', 'h3d_mint_snow_cottage', 'h3d_sunflower_salon', 'h3d_scarf_snow_cat', 'h3d_lavender_tulip_cottage', 'h3d_maple_leaf_cottage', 'h3d_cat_scarecrow', 'h3d_purple_pumpkin_house', 'h3d_blue_tree_cottage', 'h3d_teal_sunflower_cottage', 'h3d_cat_beach_parasol', 'h3d_pumpkin_cat_statue', 'h3d_blossom_tulip_cottage', 'h3d_jam_shed', 'h3d_pink_garden_cottage', 'h3d_herb_pharmacy', 'h3d_snow_post_office', 'h3d_orange_watermelon_parasol'];
    assert.equal(r.ids.length, 99, '소품 99종');
    assert.deepEqual({ ...r.loaded, loaded: [...r.loaded.loaded].sort() }, { ready: READY, loaded: [...READY].sort(), failed: [] }, '읽은 순서는 내려받기가 끝난 순서');
    assert.deepEqual(asked.sort(), READY.map((id) => `town_${id}.glb`).sort(), '반입된 GLB 이백세 개(Hyper3D 46종 + 이웃 동네 14종 + 소품 · 바닥 교체 60 + 12-14 정기 체크 소품 2 · 지면 장식 3 + 지면 2차 소품 4 · 지면 장식 4 + 정원 풍경 3차 소품 2 · 지면 장식 7 + 4차 소품 3 · 지면 장식 14 + 5차 지면 장식 7 + 6차 지면 장식 24 + 7차 지면 장식 8)만 요청한다');
    assert.equal(r.base.farm_wheat, null, '밀밭 GLB 없음 → null (마을이 원래 밀밭 6줄을 그린다)');
    { // 고양이 발바닥 분수: 코드 분수 자리(수반 반지름 2.4 · 중심 12.5, -7.5)를 꽉 채우고 높이 2.8 이하 · 바닥이 땅
      const f = r.base.plaza_fountain, d = r.baseDefs.plaza_fountain, w = f.max[0] - f.min[0], dd = f.max[2] - f.min[2], h = f.max[1] - f.min[1];
      assert.ok(f.meshes > 0 && w > 4.75 && w <= 4.81 && dd > 4.75 && dd <= 4.81 && h <= d.h + 0.01 && Math.abs(f.min[1]) < 0.01, `분수 ${[w, dd, h].map((v) => v.toFixed(2))}`);
      assert.ok(Math.abs((f.min[0] + f.max[0]) / 2 - d.at[0]) < 0.05 && Math.abs((f.min[2] + f.max[2]) / 2 - d.at[1]) < 0.05, '분수 중심');
    }
    const bad = [];
    for (const id of r.ids) { assert.equal(r.src[id], REAL.includes(id) ? 'glb' : 'code', `${id}: ${r.src[id]}`); try { checkFit(id, r.boxes[id], r.props[id], REAL.includes(id) ? 0.01 : 0.25); } catch (e) { bad.push(e.message); } }
    for (const id of REAL) { // 실제 GLB: 같은 비율로 줄여 자리 상자의 두 변 이상을 꽉 채운다(너무 작게 줄지 않음) · 바닥이 땅(y 0)
      const b = r.boxes[id], d = r.props[id], wd = d.foot || d.fit, size = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]], lim = [wd[0], d.h, wd[1]];
      assert.ok(lim.filter((l, i) => size[i] / l > 0.95).length >= 2, `${id}: 실물 ${size.map((v) => v.toFixed(2))} / 자리 ${lim}`);
      const y0 = d.mount === 'water' ? 0.06 : d.y || 0; // 물 위 소품(징검다리 다리)은 연못 물높이 0.06 = 둘레돌 윗면
      assert.ok(Math.abs(b.min[1] - y0) < 0.01, `${id}: 바닥 y ${b.min[1].toFixed(3)} (벽 소품은 올린 높이, 물 위 소품은 물높이 ${y0})`);
    }
    assert.deepEqual(bad, [], '코드 도형이 선언한 자리 · 크기를 벗어남:\n' + bad.join('\n'));
    assert.deepEqual(clashes(r.boxes, r.ids), [], '후반(모든 구역 최대 단계) 소품끼리 3D 로 겹침');
    if (SHOT) {
      assert.ok(r.px > 20000, '소품이 그려졌다: ' + r.px);
      await p.locator('#c').screenshot({ path: SHOT });
    }
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
  }
  step('지금 저장소(ready = 베이커리 건물 + Tripo 156종 — 지면 장식 72종 · 이웃 동네 14종 포함) → GLB 요청 157 · 디딤돌 · 치즈 벤치 · 고양이 귀 아치 · 고양이 시계탑 · 우유병 가로등 · 고양이 귀 대문 · 정원 꽃 아치 · 고양이 귀 등대 · 잼 병 가로등 · 고양이 귀 버스정류장 · 크로와상 그네 · 우유병 우체통 · 빵 모양 벤치 · 우유병 분수 · 딸기잼 병 화분 · 고양이 귀 우체국 간판 · 고양이 귀 마을 게시판 · 고양이 귀 카페 간판(별관 벽) · 고양이 귀 우물 · 치즈 가로등 · 우유병 화분 · 밀가루 포대 더미 · 달걀 바구니 수레 · 크루아상 아치 · 치즈 조각 화단 · 프레첼 울타리 · 치즈 베이커리 키오스크 · 도넛 파라솔 테이블 · 발바닥 징검다리 다리 · 버터 정자 · 꿀단지 벌통 · 컵케이크 토피어리 · 롤케이크 그네 · 치즈 바퀴 풍차 · 팬케이크 무대 · 딸기 케이크 분수 · 프레첼 아치 문 · 블루베리 머핀 우체통 · 찻주전자 정자 · 와플 울타리 벤치 · 시나몬 롤 전망대 · 마카롱 가로등 · 크루아상 버스정류장 · 바게트 이정표 · 롤케이크 터널 · 쿠키 시계탑 · 우유병 급수탑 · 치즈 웨지 미끄럼틀(90° 돌림) · 딸기잼 병 온실 · 와플 대관람차 · 도토리 도서관 · 머랭 구름 전망대 · 팝콘 수레 · 도넛 회전목마 · 푸딩 연못 스푼 다리 · 꿀단지 오두막 · 진저브레드 풍차 · 컵케이크 열기구 · 딸기 쇼트케이크 오두막 · 레몬 타르트 배(연못 위) · 꽃 두른 돌우물 · 흰 울타리 · 피크닉 돗자리 · 버섯 의자는 실제 GLB 가 자리 상자를 꽉 채우고 바닥이 땅(벽 간판은 맞춤 상자 · 올린 높이, 연못 위 다리는 물높이 0.06) · 고양이 발바닥 분수는 분수 자리 4.8 × 4.8 · 나머지 33종 코드 도형 · 밀밭은 마을 코드 도형 그대로 · 선언한 자리/크기 안(벽 · 공중은 y · fit) · 소품끼리 3D 겹침 0 · 경고 0 · 오류 0');

  // 2) GLB 반입: 풍선 수레 = 테스트 GLB → GLB 로, 자리(foot · h)에 맞춰 줄임. 건초 = 깨진 파일, 시소 = 없음, ghost = 모르는 이름 → 그 소품만 코드 도형, 경고 한 줄
  {
    const { p, errors, warns } = await open({
      'town.json': { ready: ['plaza_balloon_cart', 'farm_hay', 'park_seesaw', 'ghost', 'farm_wheat', 'shops_flower_cart', 'farm_greenhouse'],
        rejected: { farm_greenhouse: '큰 눈알' }, recheck: { shops_flower_cart: { rev: 2, was: ['rev 1: 큰 타원 눈'], passed: '' } } },
      'town_plaza_balloon_cart.glb': FIXTURE, 'town_farm_wheat.glb': FIXTURE, 'town_farm_hay.glb': 'not a glb', 'town_park_seesaw.glb': null,
      // 멀쩡한 파일이어도 탈락(rejected) · 재생성본 검수 통과 기록 전(recheck, passed 비어 있음)이면 읽지 않는다
      'town_shops_flower_cart.glb': FIXTURE, 'town_farm_greenhouse.glb': FIXTURE,
    });
    const asked = [];
    p.on('request', (q) => { if (/town_(shops_flower_cart|farm_greenhouse)/.test(q.url())) asked.push(q.url()); });
    const r = await build(p);
    assert.deepEqual(asked, [], '탈락 · 검수 전 재생성본 GLB 는 요청하지 않는다');
    assert.equal(r.src.shops_flower_cart, 'code', '재생성본 검수 전 → 코드 도형'); assert.equal(r.src.farm_greenhouse, 'code', '탈락 → 코드 도형');
    assert.deepEqual(r.loaded.loaded.sort(), ['farm_wheat', 'plaza_balloon_cart']);
    assert.ok(r.base.farm_wheat?.meshes > 0, '밀밭 GLB → 바닥 교체');
    checkFit('farm_wheat(glb)', r.base.farm_wheat, r.baseDefs.farm_wheat, 0.02);
    assert.deepEqual(r.loaded.failed.map(([id]) => id).sort(), ['farm_greenhouse', 'farm_hay', 'ghost', 'park_seesaw', 'shops_flower_cart']);
    assert.equal(r.src.plaza_balloon_cart, 'glb'); assert.equal(r.src.farm_hay, 'code'); assert.equal(r.src.park_seesaw, 'code');
    checkFit('plaza_balloon_cart(glb)', r.boxes.plaza_balloon_cart, r.props.plaza_balloon_cart, 0.02);
    const b = r.boxes.plaza_balloon_cart;
    assert.ok(Math.abs(b.min[1]) < 0.01, 'GLB 바닥이 땅에 닿는다');
    assert.equal(warns.length, 1, '경고 한 줄: ' + warns.join(' / '));
    for (const id of ['farm_hay', 'park_seesaw', 'ghost', 'shops_flower_cart', 'farm_greenhouse']) assert.ok(warns[0].includes(id), `경고에 ${id}`);
    assert.ok(warns[0].includes('슬롯에 없는 이름') && warns[0].includes('탈락 · 반입 금지') && warns[0].includes('재생성본 rev 2 검수 통과 기록 없음'));
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('GLB 반입(테스트 meshopt GLB) → 그 소품 · 밀밭 바닥만 GLB · 자리에 맞춰 줄임 · 깨짐/없음/모르는 이름 · 탈락 · 검수 전 재생성본(꽃수레 rev 2)은 코드 도형 · 요청도 안 함 · 경고 1줄');

  // 2-b) 12-14 신규 Tripo GLB 자리: 꽃수레 재생성본이 검수를 통과(passed)하면 읽는다 · 빵 간판(지붕 빵 간판, 벽 소품)은 용마루 높이(y 6.3)에
  //      맞춤 상자 안으로 올라간다(땅바닥에 묻히지 않음) · 고양이 우물 · 빵 가판대는 자기 자리 · 전구 줄(공중)도 y 1.65 에
  {
    const { p, errors, warns } = await open({
      'town.json': { ready: ['shops_flower_cart', 'bakery_roof_bread', 'homes_cat_well', 'shops_bread_stand', 'shops_lights'],
        recheck: { shops_flower_cart: { rev: 2, was: ['rev 1: 큰 타원 눈'], passed: 'rev 2 · 소품 검수 7항목 통과' } } },
      'town_shops_flower_cart.glb': FIXTURE, 'town_bakery_roof_bread.glb': FIXTURE, 'town_homes_cat_well.glb': FIXTURE, 'town_shops_bread_stand.glb': FIXTURE, 'town_shops_lights.glb': FIXTURE,
    });
    const r = await build(p);
    assert.deepEqual(r.loaded.loaded.sort(), ['bakery_roof_bread', 'homes_cat_well', 'shops_bread_stand', 'shops_flower_cart', 'shops_lights']);
    for (const id of r.loaded.loaded) { assert.equal(r.src[id], 'glb'); checkFit(`${id}(glb)`, r.boxes[id], r.props[id], 0.02); }
    const roof = r.boxes.bakery_roof_bread;
    assert.ok(Math.abs(roof.min[1] - 6.3) < 0.01 && roof.max[1] <= 6.3 + 1.6 + 0.01, `빵 간판 GLB 가 용마루 위: ${roof.min[1].toFixed(2)}~${roof.max[1].toFixed(2)}`);
    for (const id of ['homes_cat_well', 'shops_bread_stand', 'shops_flower_cart']) assert.ok(Math.abs(r.boxes[id].min[1]) < 0.01, `${id} GLB 바닥이 땅에`);
    assert.deepEqual(clashes(r.boxes, r.ids), [], 'GLB 로 바꿔도 소품끼리 3D 겹침 0');
    assert.deepEqual(warns, []); assert.deepEqual(errors, []);
    await p.close();
  }
  step('신규 Tripo GLB 자리: 꽃수레 재생성본은 검수 통과 기록 뒤에만 GLB · 빵 간판은 지붕 용마루(y 6.3) 위 맞춤 상자 안 · 우물 · 빵 가판대 · 전구 줄 자리 안 · 3D 겹침 0');

  // 2-c) 12-14 02:04 Tripo 7종(마을 표지판 · 실외 빵 화덕 · 고양이 동상 · 꽃밭 · 잼 가게 가판 · 빵 배달 자전거 · 과일 가판): 파일이 오면 그 자리에 맞춰 읽고,
  //      한 소품만 깨져도 그 소품만 코드 도형(경고 한 줄)
  {
    const NEW7 = ['station_town_sign', 'farm_bread_oven', 'park_cat_statue', 'park_flowerfield', 'shops_jam_stand', 'lot_delivery_bike', 'shops_fruit_stall'];
    const files = Object.fromEntries(NEW7.map((id) => [`town_${id}.glb`, FIXTURE]));
    files['town_park_cat_statue.glb'] = 'not a glb'; // 깨진 내보내기
    const { p, errors, warns } = await open({ 'town.json': { ready: NEW7 }, ...files });
    const r = await build(p);
    assert.deepEqual(r.loaded.loaded.sort(), NEW7.filter((id) => id !== 'park_cat_statue').sort());
    assert.equal(r.src.park_cat_statue, 'code', '깨진 고양이 동상 → 코드 도형(작은 점눈)');
    for (const id of NEW7) { checkFit(`${id}(${r.src[id]})`, r.boxes[id], r.props[id], 0.02); if (r.src[id] === 'glb') assert.ok(Math.abs(r.boxes[id].min[1]) < 0.01, `${id} GLB 바닥이 땅에`); }
    assert.deepEqual(clashes(r.boxes, r.ids), [], '7종을 GLB 로 바꿔도 소품끼리 3D 겹침 0');
    assert.equal(warns.length, 1, warns.join(' / ')); assert.ok(warns[0].includes('park_cat_statue'));
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('Tripo 7종 슬롯(표지판 · 화덕 · 고양이 동상 · 꽃밭 · 잼 가판 · 빵 배달 자전거 · 과일 가판): GLB 는 자리 상자 안 · 바닥이 땅에 · 깨진 것만 코드 도형 · 경고 1줄 · 3D 겹침 0');

  // 3) town.json 없음 · 깨짐 → 모두 코드 도형, 경고 한 줄
  for (const [label, body] of [['없음', null], ['깨짐', '{ broken']]) {
    const { p, errors, warns } = await open({ 'town.json': body });
    const r = await build(p);
    assert.ok(r.ids.every((id) => r.src[id] === 'code'));
    assert.equal(warns.length, 1, label + ': ' + warns.join(' / ')); assert.deepEqual(errors, []);
    await p.close();
  }
  step('town.json 없음 · 깨짐 → 소품 모두 코드 도형 · 경고 1줄 · 오류 0');

  // 4) 마을 연결 한 곳(game/town_layer.js createTownLayer): 새 게임 상태에서 소품 = 열린 구역 0단계만, 바닥 교체 3곳(우유 가게는 상점가 1단계부터) —
  //    밀밭 · 베이커리 건물 = 테스트 GLB → Group(자리에 맞춤, 마을은 코드 도형을 건너뜀), 분수 = 깨진 파일 → null(마을이 코드 분수), 경고 한 줄
  {
    const { p, errors, warns } = await open({
      'town.json': { ready: ['farm_wheat', 'bakery_building', 'plaza_fountain'] },
      'town_farm_wheat.glb': FIXTURE, 'town_bakery_building.glb': FIXTURE, 'town_plaza_fountain.glb': 'broken',
    });
    const r = await p.evaluate(async () => {
      const THREE = await import('/vendor/three/three.module.js');
      const C = await import('/js/data/town_content.js');
      const { createTownLayer } = await import('/js/game/town_layer.js');
      // 땅 모델(data/town_land.js): 새 게임 내 땅은 베이커리 · 문 앞 마당뿐, 농장은 코인 60 으로 산다 → 첫 땅(농장)을 산 직후 = 밀밭이 처음 보이는 순간
      const S = { goal: { i: 0 }, shopLv: 1, decor: {}, cards: {}, stats: { visits: 0, pets: 0 }, stations: { pantry: 1 }, helpers: {}, mini: { plays: 0 }, land: { owned: ['bakery', 'front', 'farm'] } };
      const before = JSON.stringify(S);
      const L = await createTownLayer(THREE, S, { base: '/assets/models/' });
      const box = (o) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return { min: b.min.toArray(), max: b.max.toArray(), meshes: (() => { let n = 0; o.traverse((m) => { if (m.isMesh) n++; }); return n; })() }; };
      const out = {
        props: L.props.children.length, ids: L.ids, src: L.src, loaded: L.loaded.slice().sort(), failed: L.failed.map(([id]) => id),
        useCode: Object.fromEntries(Object.keys(C.TOWN_BASE).map((id) => [id, L.useCode(id)])),
        boxes: Object.fromEntries(Object.entries(L.base).filter(([, o]) => o).map(([id, o]) => [id, box(o)])),
        open: { plaza: L.open('plaza'), farm: L.open('farm') }, info: L.info('farm').name, defs: C.TOWN_BASE, same: JSON.stringify(S) === before,
      };
      L.dispose(); L.dispose(); // 두 번 불러도 안전
      return out;
    });
    assert.equal(r.props, 0, '새 게임: 0단계 구역에는 아직 소품이 없다'); assert.deepEqual(r.ids, []);
    assert.deepEqual(r.loaded, ['bakery_building', 'farm_wheat']); assert.deepEqual(r.failed, ['plaza_fountain']);
    assert.deepEqual(r.useCode, { farm_wheat: false, bakery_building: false, shops_milk_shop: true, plaza_fountain: true }); // 우유 가게: 새 게임은 상점가가 잠겨 있어 코드 잡화점
    assert.deepEqual([r.src.farm_wheat, r.src.bakery_building, r.src.plaza_fountain], ['glb', 'glb', 'code']);
    for (const id of ['farm_wheat', 'bakery_building']) checkFit(`${id}(glb)`, r.boxes[id], r.defs[id], 0.02);
    assert.deepEqual(r.open, { plaza: false, farm: true }); assert.equal(r.info, '밀밭'); assert.ok(r.same, '세이브를 바꾸지 않는다');
    assert.equal(warns.length, 1, '경고 한 줄: ' + warns.join(' / ')); assert.ok(warns[0].includes('plaza_fountain'));
    assert.deepEqual(errors, []);
    await p.close();
  }
  step('마을 연결(createTownLayer): 새 게임 + 농장 땅 소품 0 · 밀밭 · 베이커리 건물 GLB 는 자리에 맞춰 교체 · 깨진 분수는 코드 분수 그대로 · 경고 1줄 · 세이브 그대로');
  // 5) 실제 반입본(저장소 town.json · town_bakery_building.glb, main e0b3a52 의 Tripo 베이커리 건물): 후반 상태로 마을 연결 →
  //    건물은 GLB, 자리(foot · h) 안 · 코드 베이커리 지붕 바닥 안(그 밖을 걷는 손님 · 고양이와 안 닿음) · 문 앞과 띄움,
  //    베이커리 벽 소품(문 옆 등불 · 꽃 상자 · 지붕 빵 간판)이 건물 메시를 파고들지 않음(꽃 상자는 glbProps 로 기단 앞 땅). 깨지면 코드 건물 · 원래 자리
  {
    const real = async (models) => {
      const { p, errors, warns } = await open(models);
      const r = await p.evaluate(async (grow) => {
        const THREE = await import('/vendor/three/three.module.js');
        const C = await import('/js/data/town_content.js');
        const { createTownLayer } = await import('/js/game/town_layer.js');
        const S = { goal: { i: 99 }, shopLv: 5, decor: {}, cards: {}, stats: { visits: 5000, pets: 999 }, stations: { pantry: 15 }, helpers: {}, mini: { plays: 99 } };
        const L = await createTownLayer(THREE, S, { base: '/assets/models/' });
        const g = L.base.bakery_building, verts = [], v = new THREE.Vector3();
        let gb = null, tris = 0;
        if (g) {
          g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g); gb = [b.min.x, b.min.z, b.max.x, b.max.z, b.min.y, b.max.y];
          g.traverse((m) => { if (!m.isMesh) return; const pos = m.geometry.attributes.position; tris += (m.geometry.index ? m.geometry.index.count : pos.count) / 3; for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); verts.push([v.x, v.y, v.z]); } });
        }
        L.props.updateMatrixWorld(true);
        const props = {};
        for (const o of L.props.children) {
          const id = o.userData.townProp; if (C.TOWN_PROPS[id].zone !== 'bakery') continue;
          const b = new THREE.Box3().setFromObject(o); let inside = 0;
          o.traverse((m) => { if (!m.isMesh) return; const q = new THREE.Box3().setFromObject(m).expandByScalar(-0.03); inside += verts.filter(([x, y, z]) => x > q.min.x && x < q.max.x && y > q.min.y && y < q.max.y && z > q.min.z && z < q.max.z).length; });
          props[id] = { box: [b.min.x, b.min.z, b.max.x, b.max.z, b.min.y, b.max.y], inside };
        }
        const out = { loaded: L.loaded, failed: L.failed.map(([id]) => id), useCode: Object.fromEntries(Object.keys(C.TOWN_BASE).map((id) => [id, L.useCode(id)])), gb, tris, props, def: C.TOWN_BASE.bakery_building };
        L.dispose();
        // 포토카드 2장 = 광장 1단계(꽃길 광장) → 분수가 고양이 발바닥 분수 GLB 로 바뀐다 (저장소 그대로일 때만 한 번 더 짓는다)
        if (!grow) return out;
        const L2 = await createTownLayer(THREE, { ...S, cards: { a: 1, b: 1 } }, { base: '/assets/models/' });
        const fo = L2.base.plaza_fountain;
        if (fo) { fo.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(fo); out.fountain = [b.min.x, b.min.z, b.max.x, b.max.z, b.min.y, b.max.y]; }
        out.fountainCode = L2.useCode('plaza_fountain'); out.fountainSrc = L2.src.plaza_fountain;
        L2.dispose();
        return out;
      }, !models);
      await p.close();
      return { ...r, errors, warns };
    };
    const r = await real(null);
    assert.deepEqual([...r.loaded].sort(), ['bakery_building', 'bakery_cheese_bench', 'homes_cat_gate', 'homes_flower_arch', 'park_cat_ear_arch', 'park_croissant_swing', 'park_lighthouse', 'park_paw_stones', 'plaza_fountain', 'shops_jam_lamp', 'shops_milk_lamp', 'shops_milk_mailbox', 'station_bus_stop', 'station_clock', 'front_bread_bench', 'park_milk_fountain', 'shops_jam_planter', 'homes_post_sign', 'plaza_notice_board',
      'lot_cafe_sign', 'homes_cat_well', 'homes_cheese_lamp', 'shops_milk_planter', 'farm_flour_sacks', 'farm_egg_cart', 'farm_croissant_arch', 'farm_cheese_bed', 'farm_pretzel_fence', 'station_bakery_kiosk', 'plaza_donut_parasol', 'park_paw_bridge',
      'homes_butter_gazebo', 'farm_honey_beehive', 'homes_cupcake_topiary', 'park_roll_cake_swing', 'farm_cheese_windmill', 'plaza_pancake_stage', 'park_strawberry_fountain', 'shops_pretzel_gate', 'homes_muffin_mailbox', 'homes_teapot_gazebo', 'plaza_waffle_bench', 'park_cinnamon_lookout',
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
      'hamlet_honeypot_stand', 'hamlet_flower_arbor', 'hamlet_honeycomb_cottage', 'hamlet_topiary_pots', 'hamlet_wood_signpost', 'hamlet_white_fence', 'hamlet_garden_gazebo', 'hamlet_water_pump', 'hamlet_birdhouse', 'hamlet_street_lamp', 'hamlet_picnic_umbrella', 'hamlet_veg_garden', 'hamlet_beehive', 'hamlet_pretzel_stand', 'hamlet_chicken_coop', 'hamlet_flower_wheelbarrow', 'hamlet_hay_bale', 'hamlet_stone_oven', 'hamlet_cat_statue', 'hamlet_cat_signpost', 'hamlet_plaza_fountain', 'hamlet_bread_stall', 'hamlet_bakery_sign', 'hamlet_cat_white', 'hamlet_cat_calico', 'hamlet_cat_black', 'hamlet_cat_kitten', 'hamlet_cheese_cat_arch', 'hamlet_curved_path', 'hamlet_sunflowers', 'hamlet_blossom_topiary', 'hamlet_sunflower_patch', 'hamlet_round_tree', 'hamlet_bread_bicycle', 'hamlet_tulip_bed', 'hamlet_crescent_bed', 'hamlet_cat_roof_well', 'hamlet_cheese_block_bench', 'hamlet_mailbox', 'hamlet_pot_lamp', 'hamlet_ceramic_cat_basket', 'hamlet_ceramic_cat_baker', 'hamlet_ceramic_cat_scarf', 'hamlet_ceramic_cat_arch', 'hamlet_ceramic_cat_sit', 'hamlet_ceramic_cat_bag', 'hamlet_cat_ginger_tabby', 'hamlet_sunflower_tuft', 'hamlet_cat_chubby_baker', 'hamlet_cheese_bread_rock', 'hamlet_cat_chibi_white', 'hamlet_cat_blob_black', 'hamlet_cat_black_bow', 'hamlet_cat_orange_baker', 'hamlet_cat_cookie_baker', 'hamlet_cat_calico_glasses', 'hamlet_cat_white_apron', 'hamlet_bakery_oven', 'hamlet_cat_tower', 'hamlet_cat_calico_vest', 'hamlet_cat_orange_scarf', 'hamlet_pastry_counter', 'hamlet_tiny_cottage', 'hamlet_bakery_corner', 'hamlet_rose_cat_arch', 'hamlet_milk_kiosk', 'hamlet_croissant_lamp', 'hamlet_fruit_tree', 'hamlet_jam_stall', 'hamlet_fruit_stall', 'hamlet_cream_windmill', 'hamlet_cat_white_fluffy', 'hamlet_cat_black_ribbon', 'hamlet_cat_calico_kitten', 'hamlet_cat_ginger', 'hamlet_cat_black_round', 'hamlet_cat_brown_kitten', 'hamlet_cat_black_kitten', 'hamlet_cat_white_kitten', 'hamlet_cat_calico_round', 'hamlet_cat_grey_chibi', 'hamlet_flower_tree', 'hamlet_cat_lamp_sign', 'hamlet_cat_water_bowl', 'hamlet_garden_fountain', 'hamlet_rose_gate', 'hamlet_bakery_market', 'hamlet_green_roof_bakery', 'hamlet_cat_grey_apron', 'hamlet_jam_jar_lamp', 'hamlet_butter_bridge', 'hamlet_cookie_clock_tower', 'hamlet_macaron_ferris_wheel', 'hamlet_egg_carton_greenhouse', 'hamlet_caramel_pudding', 'hamlet_cat_cream_clay', 'hamlet_cat_peach_clay', 'hamlet_cat_lighthouse', 'hamlet_pudding_trampoline', 'hamlet_cheese_slide', 'hamlet_pretzel_arch', 'hamlet_hydrangea_blue', 'hamlet_picnic_blanket', 'hamlet_hydrangea_pink', 'hamlet_sunflower_tall', 'hamlet_wheat_plot', 'hamlet_flower_cart', 'hamlet_wisteria_patch', 'hamlet_pie_sign', 'hamlet_flower_hedge', 'hamlet_kitten_black', 'hamlet_kitten_white', 'hamlet_cat_calico_plump', 'h3d_flower_shop', 'h3d_general_store', 'h3d_cafe', 'h3d_bookstore', 'h3d_post_office', 'h3d_pharmacy', 'h3d_hair_salon', 'h3d_toy_shop', 'h3d_cherry_blossom_bakery', 'h3d_halloween_pumpkin_bakery', 'h3d_christmas_kiosk', 'h3d_winter_hair_salon', 'h3d_poinsettia_cottage', 'h3d_blossom_kiosk', 'h3d_lavender_blossom_bakery', 'h3d_beach_kiosk', 'h3d_matcha_ice_cream', 'h3d_orange_mint_cafe', 'h3d_maple_book_cottage', 'h3d_maple_pumpkin_bakery', 'h3d_lemon_cottage', 'h3d_blue_cat_statue', 'h3d_rainbow_toy_shop', 'h3d_lilac_cottage', 'h3d_coral_mushroom_house', 'h3d_purple_clock_lamp', 'h3d_strawberry_ice_cream_house', 'h3d_earmuff_snow_cat', 'h3d_strawberry_cake_house', 'h3d_mint_snow_cottage', 'h3d_sunflower_salon', 'h3d_scarf_snow_cat', 'h3d_lavender_tulip_cottage', 'h3d_maple_leaf_cottage', 'h3d_cat_scarecrow', 'h3d_purple_pumpkin_house', 'h3d_blue_tree_cottage', 'h3d_teal_sunflower_cottage', 'h3d_cat_beach_parasol', 'h3d_pumpkin_cat_statue', 'h3d_blossom_tulip_cottage', 'h3d_jam_shed', 'h3d_pink_garden_cottage', 'h3d_herb_pharmacy', 'h3d_snow_post_office', 'h3d_orange_watermelon_parasol'].sort(), '건물 + Tripo 105종 + 12-16 Hyper3D 46종 + 이웃 동네 14종 + 바깥 띠 27종 + 셋째 띠 63종(03:52 · 04:20 · 04:48 · 05:15 · 정기 체크 · 정기 체크 2차 · 07:20 · 07:27 대기열 · 2차 대기열 · 08:16 대기열 · 08:29 대기열 · 08:43 대기열 · 09:00 확정 · 08:56 배치 · 12-14 정기 체크 5종 · 지면 2차 8종 · 정원 풍경 3차 9종 · 4차 17종 · 5차 7종 · 6차 24종 · 7차 8종 — 지면 장식 67종 포함)'); assert.deepEqual(r.failed, []);
    assert.deepEqual(r.useCode, { farm_wheat: true, bakery_building: false, shops_milk_shop: true, plaza_fountain: true }, '포토카드 0장(광장 0단계): 건물만 GLB, 분수는 파일이 있어도 코드 분수');
    assert.equal(r.fountainCode, false, '포토카드 2장(꽃길 광장): 고양이 발바닥 분수 GLB'); assert.equal(r.fountainSrc, 'glb');
    assert.ok(r.fountain[0] >= 12.5 - 2.41 && r.fountain[2] <= 12.5 + 2.41 && r.fountain[1] >= -7.5 - 2.41 && r.fountain[3] <= -7.5 + 2.41 && r.fountain[5] <= 2.81 && Math.abs(r.fountain[4]) < 0.01,
      '분수 GLB 가 코드 분수 자리(수반 반지름 2.4 · 높이 2.8) 안: ' + r.fountain.map((n) => n.toFixed(2)));
    assert.ok(r.tris > 15000 && r.tris <= r.def.tris, `Tripo 건물 삼각형 ${r.tris} (상한 ${r.def.tris})`);
    checkFit('bakery_building(실제 GLB)', { min: [r.gb[0], r.gb[4], r.gb[1]], max: [r.gb[2], r.gb[5], r.gb[3]], meshes: r.tris > 0 ? 1 : 0 }, r.def, 0.02);
    assert.ok(r.gb[0] >= -14.4 && r.gb[2] <= -4.6 && r.gb[1] >= -12.6 && r.gb[3] <= -5.3, '코드 베이커리 지붕 바닥(-14.4~-4.6 × -12.6~-5.3) 안: 그 밖을 걷는 손님 · 고양이와 안 닿는다 ' + r.gb.map((n) => n.toFixed(2)));
    assert.ok(r.gb[3] < -4.4 - 0.4 - 0.5, `문 앞(손님이 서는 z -4.4, 몸 0.4)과 0.5 넘게 띄운다: 정면 z ${r.gb[3].toFixed(2)}`);
    // 12-15 재설계(game/town_layer.js): 코드 도형 소품은 그리지 않고 GLB 가 있는 소품만 단계대로 선다 → 벽 소품 셋(문 옆 등불 · 꽃 상자 · 지붕 빵 간판)은
    // 아직 GLB 가 없어(town.json ready 밖) 안 서고, 가게 4단계 치즈 벤치(GLB)만 선다. GLB 가 들어오면 아래 기대값도 town.json 을 따라 늘어난다
    const ready = new Set(JSON.parse(fs.readFileSync(new URL("../www/assets/models/town.json", import.meta.url))).ready);
    const want = ['bakery_lamps', 'bakery_flowerbox', 'bakery_roof_bread', 'bakery_cheese_bench'].filter((id) => ready.has(id)).sort();
    assert.ok(want.includes('bakery_cheese_bench'), '치즈 벤치는 GLB');
    assert.deepEqual(Object.keys(r.props).sort(), want, '가게 5단계: GLB 가 있는 베이커리 소품만(코드 도형 벽 소품은 그리지 않는다)');
    assert.ok(r.props.bakery_cheese_bench.box[1] > r.gb[3] + 3, `치즈 벤치는 건물 정면(z ${r.gb[3].toFixed(2)})에서 떨어진 문 앞 마당 화단 뒤`);
    for (const [id, q] of Object.entries(r.props)) assert.equal(q.inside, 0, `${id} 가 건물 GLB 메시를 파고든다 (꼭짓점 ${q.inside}개)`);
    // 꽃 상자 자리(glbProps)는 꽃 상자 GLB 가 들어와 실제로 설 때 잰다 — 지금은 서지 않는 것까지 위에서 확인
    if (want.includes('bakery_flowerbox')) { const fb = r.props.bakery_flowerbox.box;
    assert.ok(fb[4] < 0.05 && fb[1] > r.gb[3], `GLB 건물일 때 꽃 상자 = 기단 앞 땅 화단 (y ${fb[4].toFixed(2)}, z ${fb[1].toFixed(2)} > 정면 ${r.gb[3].toFixed(2)})`); }
    assert.deepEqual(r.warns, []); assert.deepEqual(r.errors, []);
    const broken = await real({ 'town_bakery_building.glb': 'broken' });
    assert.deepEqual(broken.failed, ['bakery_building']); assert.equal(broken.useCode.bakery_building, true); assert.equal(broken.gb, null);
    if (want.includes('bakery_flowerbox')) { const fb0 = broken.props.bakery_flowerbox.box;
      assert.ok(Math.abs(fb0[4] - 0.55) < 0.05 && Math.abs((fb0[1] + fb0[3]) / 2 - -5.9) < 0.15, `코드 건물이면 꽃 상자는 원래 창가 (y ${fb0[4].toFixed(2)})`); }
    assert.deepEqual(Object.keys(broken.props).sort(), want, '코드 건물이어도 GLB 소품만 선다');
    assert.equal(broken.warns.length, 1, '깨진 건물 경고 한 줄'); assert.deepEqual(broken.errors, []);
  }
  step('실제 반입본 베이커리 건물(Tripo, 19,384면): GLB 로 자리 안 · 코드 지붕 바닥 안 · 문 앞과 띄움 · 벽 소품 파고듦 0(꽃 상자는 기단 앞 땅) · 깨지면 코드 건물 + 원래 자리 · 고양이 발바닥 분수는 광장 1단계(포토카드 2장)부터 코드 분수 자리 안');
  // 6) 모양 교체(TOWN_SHAPES): 가로수 = 테스트 GLB → layer.shape() 가 나무 자리 · 크기(s)에 맞춘 복제본(도형 공유), 빵 가로등 = 깨진 파일 → null(마을이 코드 가로등)
  //    저장소 그대로(ready 에 없음)면 둘 다 null. 닫은 뒤에는 null
  {
    const { p, errors, warns } = await open({ 'town.json': { ready: ['street_tree', 'plaza_bread_lamp'] }, 'town_street_tree.glb': FIXTURE, 'town_plaza_bread_lamp.glb': 'broken' });
    const r = await p.evaluate(async () => {
      const THREE = await import('/vendor/three/three.module.js');
      const C = await import('/js/data/town_content.js');
      const { createTownLayer } = await import('/js/game/town_layer.js');
      const S = { goal: { i: 0 }, shopLv: 1, decor: {}, cards: {}, stats: { visits: 0, pets: 0 }, stations: { pantry: 1 }, helpers: {}, mini: { plays: 0 } };
      const L = await createTownLayer(THREE, S, { base: '/assets/models/' });
      const geos = (o) => { const g = []; o.traverse((m) => { if (m.isMesh) g.push(m.geometry.uuid); }); return g; };
      const box = (o) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return { min: b.min.toArray(), max: b.max.toArray(), meshes: geos(o).length }; };
      const trees = [[12.5 - 5, -7.5 - 5, 1.1], [20.6, -1.8, 0.9], [-7.6, 17.6, 0.8]].map(([x, z, s]) => ({ x, z, s, o: L.shape('street_tree', x, z, s) }));
      const out = {
        useCode: { street_tree: L.useCode('street_tree'), plaza_bread_lamp: L.useCode('plaza_bread_lamp') }, src: [L.src.street_tree, L.src.plaza_bread_lamp],
        trees: trees.map(({ x, z, s, o }) => ({ x, z, s, box: o && box(o) })), shared: geos(trees[0].o).join() === geos(trees[1].o).join(),
        lamp: L.shape('plaza_bread_lamp', 16.4, -5.4), def: C.TOWN_SHAPES, ids: L.ids.length,
      };
      L.dispose(); out.afterDispose = L.shape('street_tree', 0, 0);
      return out;
    });
    assert.deepEqual(r.useCode, { street_tree: false, plaza_bread_lamp: true }); assert.deepEqual(r.src, ['glb', 'code']);
    for (const t of r.trees) checkFit(`가로수 s ${t.s}`, t.box, { at: [t.x, t.z], foot: r.def.street_tree.foot.map((v) => v * t.s), h: r.def.street_tree.h * t.s, mount: 'ground' }, 0.02);
    assert.ok(r.shared, '나무마다 도형을 복사하지 않고 같이 쓴다 (21그루여도 메모리 한 벌)');
    assert.equal(r.lamp, null, '깨진 빵 가로등 → null → 마을이 코드 가로등'); assert.equal(r.afterDispose, null);
    assert.equal(warns.length, 1, '경고 한 줄: ' + warns.join(' / ')); assert.ok(warns[0].includes('plaza_bread_lamp'));
    assert.deepEqual(errors, []);
    await p.close();
    const real = await open(null);
    const rr = await real.p.evaluate(async () => {
      const THREE = await import('/vendor/three/three.module.js');
      const { createTownLayer } = await import('/js/game/town_layer.js');
      const L = await createTownLayer(THREE, { goal: { i: 0 }, shopLv: 1, decor: {}, cards: {}, stats: {}, stations: {}, helpers: {}, mini: {} }, { base: '/assets/models/' });
      const o = { tree: L.shape('street_tree', 0, 0), lamp: L.shape('plaza_bread_lamp', 0, 0), code: [L.useCode('street_tree'), L.useCode('plaza_bread_lamp'), L.useCode('bakery_building')] };
      L.dispose(); return o;
    });
    assert.deepEqual(rr, { tree: null, lamp: null, code: [true, true, false] }, '저장소 그대로: 가로수 · 빵 가로등은 코드 도형(리토폴로지 대기), 베이커리 건물만 GLB');
    assert.deepEqual(real.errors, []); await real.p.close();
  }
  step('모양 교체(가로수 · 빵 가로등): GLB 는 나무 자리 · 크기에 맞춘 복제본(도형 공유) · 깨지면 null → 코드 가로등 · 경고 1줄 · 저장소 그대로면 둘 다 코드 도형');
  {
    // 화면 삼각형 예산(town_lod.js): 후반 상태(구역 다 자람) · 실제 반입본 GLB 로 마을 카메라(직교 55°, 세로 22 단위 × 줌)를 화면비 4 가지 × 줌 1 · 1.9 로
    // 마을 끝까지 0.5 간격으로 훑어 가장 무거운 화면을 찾고, 그 화면을 실제로 그려 renderer.info 삼각형을 잰다(원본 그대로 · three 기본 절두체 컬링만 / layer.update 뒤)
    // 지면 장식 GLB(TOWN_GROUND_GLB, layer.ground 가 lod 에 더함)도 후반 상태 145곳을 같은 예산 계획에 넣어 함께 훑는다(코드 지면은 마을 코드 장면 몫이라 장면에 넣지 않음)
    const { NODES, ROADS } = await import('./fixtures/town_walk.mjs');
    const real = await open(null);
    const r = await real.p.evaluate(async ({ wantShot, nodes, roads }) => {
      const THREE = await import('/vendor/three/three.module.js');
      const { createTownLayer } = await import('/js/game/town_layer.js');
      const L = await import('/js/game/town_lod.js');
      const C = await import('/js/data/town_content.js');
      const S = { goal: { i: 99 }, shopLv: 5, decor: Object.fromEntries([...Array(12)].map((_, i) => ['d' + i, true])), cards: Object.fromEntries([...Array(12)].map((_, i) => ['c' + i, 1])),
        stats: { visits: 5000, pets: 999 }, stations: { pantry: 15 }, helpers: { a: 1, b: 1, c: 1, d: 1, e: 1 }, mini: { plays: 99 }, land: { owned: C.TOWN_ZONE_IDS.slice() } };
      const layer = await createTownLayer(THREE, S, { base: '/assets/models/' });
      const scene = new THREE.Scene(); scene.add(layer.props); for (const o of Object.values(layer.base)) if (o) scene.add(o);
      // 12-15 재설계: layer.ground = 섬 + 땅마다 설계한 GLB(town_scene.js). 예전 지면 장식 · 이웃 동네는 더 깔지 않는다
      const gr = layer.ground({ roads: [], cross: [3, 3, 4.2], shadows: [] });
      const glbGroup = gr.group.getObjectByName('plotGLB'); scene.add(glbGroup); // 땅 설계 GLB 묶음만(섬 그림 · 2D 나무 · 구름은 이 층 계획 밖)
      const borders = gr.objects.filter(o => o.userData.outskirts).length;
      const converted = gr.objects.filter(o => o.userData.fromSticker).length;
      const accents = gr.objects.length, props = layer.props.children.length, bases = Object.values(layer.base).filter(Boolean).length;
      const T = await import('/js/data/town.js'), Pl = await import('/js/data/town_plots.js'), OB = Pl.ownedBox(C.TOWN_ZONE_IDS), MX = T.PAN_MARGIN;
      scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c7a8, 1.6)); const sun = new THREE.DirectionalLight(0xfff2e0, 1.4); sun.position.set(-8, 20, 12); scene.add(sun);
      const canvas = document.getElementById('c');
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); renderer.setClearColor(0xbfe09a);
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400), P = L.TOWN_PITCH, D = 60;
      const draw = (cam, w, h) => { // 마을 브랜치 ui/town.js 의 카메라 놓기와 같다
        canvas.width = w; canvas.height = h; renderer.setSize(w, h, false);
        const ppu = (h / L.TOWN_VIEW_UNITS) * cam.zoom;
        Object.assign(camera, { left: -w / 2 / ppu, right: w / 2 / ppu, top: h / 2 / ppu, bottom: -h / 2 / ppu }); camera.updateProjectionMatrix();
        camera.position.set(cam.cx, Math.sin(P) * D, cam.cz + Math.cos(P) * D); camera.lookAt(cam.cx, 0, cam.cz);
        renderer.render(scene, camera); return renderer.info.render.triangles;
      };
      const original = () => { for (const it of layer.lod.items) { it.obj.visible = true; for (const [m, l, ms] of it.meshes) { m.geometry = l[0]; m.material = ms[0]; } it.cur = 0; } };
      const TOWN = { x0: OB.x0, x1: OB.x1, z0: OB.z0, z1: OB.z1 }, M = T.PAN_MARGIN, rows = []; // ui/town.js clampCam: 내 땅 상자(후반 = 전부) + PAN_MARGIN
      let shots = null;
      for (const [name, ar] of [['4:3', 4 / 3], ['16:9', 16 / 9], ['19.5:9', 19.5 / 9], ['21:9', 21 / 9]]) for (const zoom of [T.ZOOM_MIN, 1, 1.9]) { // ZOOM_MIN = 핀치로 가장 멀리(data/town.js)
        const h = 720, w = Math.round(h * ar), hh = L.TOWN_VIEW_UNITS / 2 / zoom, vw = 2 * hh * ar, vd = (2 * hh) / Math.sin(P);
        const lim = (lo, hi, span, m) => { const a = lo + span / 2 - m, b = hi - span / 2 + m; return a > b ? [(lo + hi) / 2, (lo + hi) / 2] : [a, b]; };
        const [xa, xb] = lim(TOWN.x0, TOWN.x1, vw, MX), [za, zb] = lim(TOWN.z0, TOWN.z1, vd, M);
        let views = 0, heavy = null, worst = 0, dropped = 0, two = 0, three = 0;
        for (let cx = xa; cx <= xb + 1e-9; cx += 0.5) for (let cz = za; cz <= zb + 1e-9; cz += 0.5) {
          const p = L.planTownLOD(layer.lod.items, { cx, cz, zoom }, w, h); views++;
          if (!heavy || p.full > heavy.p.full) heavy = { p, cam: { cx, cz, zoom } };
          worst = Math.max(worst, p.tris); dropped = Math.max(dropped, p.dropped); two = Math.max(two, p.byLevel[2]); three = Math.max(three, p.byLevel[3] || 0);
        }
        original(); const before = draw(heavy.cam, w, h);
        if (wantShot && name === '16:9' && zoom === 1) shots = { full: canvas.toDataURL('image/png') };
        const plan = layer.update(heavy.cam, w, h), after = draw(heavy.cam, w, h);
        if (shots && !shots.lod) shots.lod = canvas.toDataURL('image/png');
        rows.push({ name, zoom, views, all: plan.all, full: plan.full, before, planned: plan.tris, after, worst, dropped, two, three, byLevel: plan.byLevel, cam: [heavy.cam.cx, heavy.cam.cz] });
      }
      const lods = layer.lods, items = layer.lod.items.length;
      layer.dispose(); renderer.dispose();
      return { rows, lods, items, accents, borders, converted, props, bases, budget: L.TOWN_LAYER_BUDGET, reserve: L.TOWN_CODE_RESERVE, screen: L.TOWN_SCREEN_BUDGET, shots };
    }, { wantShot: !!LOD_SHOT, nodes: NODES, roads: ROADS });
    assert.deepEqual(real.errors, []); await real.p.close();
    assert.equal(r.budget, 95000); assert.equal(r.screen - r.reserve, r.budget, '이 층 예산 = 화면 12만 − 마을 코드 도형 몫');
    assert.equal(Object.keys(r.lods).length, 316, '반입된 GLB 316개(12-16 Hyper3D 46종 · 지면 장식 72종 · 이웃 동네 130종 포함) 모두 단순한 판이 있다');
    const Pl = await import('../www/js/data/town_plots.js');
    // 대체 건물(정원 분수 · 우유 키오스크)은 바닥 교체 건물 GLB 가 실제로 설 때만 빠진다(받을 GLB 가 없으면 땅 중심이 빈 바닥으로 남으므로)
    const ready = new Set(JSON.parse(fs.readFileSync(new URL('../www/assets/models/town.json', import.meta.url), 'utf8')).ready);
    // 'before:N' 자리 지킴이는 구역 단계가 N 이 되면 물러난다 — 후반 상태는 모든 구역이 마지막 단계(N ≤ 마지막 단계는 tools/town_layout.test.mjs 가 본다)
    const gone = (c) => c === 'emptyLot' || c === 'rival' || (c === 'noFountain' && ready.has('plaza_fountain')) || (c === 'noMilkShop' && ready.has('shops_milk_shop')) || !!c?.startsWith('before:');
    assert.equal(r.borders, 21, '외곽 언덕 3개 + 숲 10개 + 아래쪽 잔디 경사 8곳');
    assert.equal(r.converted, 24, '기존 스티커를 대신하는 실제 나무·소품 GLB');
    assert.equal(r.accents - r.borders - r.converted, Pl.PLOT_GLB.filter((e) => !gone(e[6])).length, '후반 상태: 땅 설계 GLB 가 다 선다(빈 확장지 · GLB 로 선 분수 · 우유 가게 대신 놓는 것 · 라이벌 이벤트 가판(기간 밖)만 빠짐)');
    assert.equal(r.items, r.props + r.bases + r.accents, '예산 계획 대상 = GLB 소품 + 바닥 교체 + 땅 설계 GLB (예전 지면 장식 · 이웃 동네는 재설계로 빠짐)');
    for (const [id, t] of Object.entries(r.lods)) assert.ok(t.length === 4 && t[1] <= t[0] * 0.5 && t[2] <= t[1] && t[3] <= t[2], `${id}: 단계 0 > 1 > 2 ≥ 3(비상) (${t.join(' / ')})`);
    for (const x of r.rows) {
      assert.ok(x.after <= x.planned && x.planned <= r.budget, `${x.name} 줌 ${x.zoom}: 그린 삼각형 ${x.after} ≤ 계획 ${x.planned} ≤ ${r.budget}`);
      assert.ok(x.worst <= r.budget, `${x.name} 줌 ${x.zoom}: 훑은 ${x.views} 화면 모두 예산 안 (최대 ${x.worst})`);
      assert.ok(x.worst + r.reserve <= r.screen, `${x.name} 줌 ${x.zoom}: 마을 코드 도형 몫까지 더해도 화면 12만 안`);
      assert.equal(x.dropped, 0, `${x.name} 줌 ${x.zoom}: 지금 반입본으로는 먼 것을 숨기지 않고 LOD 만으로 맞는다`);
      // 3 단계(비상 — 텍스처 색을 꼭짓점에 구워 400면으로 접은 판, 찢어짐 없음)는 다 원 단계로 내려도 넘는 넓은 전체 보기(줌 1)의 가장 먼 것에만:
      // 16:9 ≤ 35 · 초광폭(19.5:9 · 21:9) ≤ 75, 4:3 · 줌 1.9 는 원 단계(2)까지로 예산 안 (7차 138곳 실측 28 · 54 · 65 — 6차 125곳 20 · 60 상한에서 올림, 8차 145곳 노드 29 · 59 · 71)
      // 핀치 줌 가장 멀리(0.75)는 화면이 넓어 더 굽는다(노드 실측 74 · 122 · 159 · 160) → 180, 숨김 0 · 예산 안은 그대로
      // 12-15 4차 넷째 띠 30곳: 4:3 줌 1 로 동쪽 끝(셋째 · 넷째 띠가 한 화면)이면 가장 먼 것 몇 개를 굽는다 — 브라우저 실측 11 · 노드 10 → 4:3 상한 12
      // 같은 날 비상 단계 문턱(2 단계가 목표의 1.5 배 → 1.15 배 안이면 생략)을 낮춰 450 ~ 600면 판도 굽게 되자 21:9 줌 1 이 76 → 초광폭 상한 85
      const cap = x.zoom < 1 ? 180 : x.zoom !== 1 ? 0 : x.name === '4:3' ? 12 : x.name === '16:9' ? 35 : 85;
      assert.ok(x.three <= cap, `${x.name} 줌 ${x.zoom}: 비상 단계 ${x.three}개 ≤ ${cap}`);
    }
    assert.ok(r.rows.some((x) => x.before > r.budget), 'LOD 없이(원본 + 절두체 컬링만)는 넓은 화면에서 예산을 넘는다 — 이 장치가 실제로 일한다');
    if (LOD_SHOT && r.shots) for (const [k, v] of Object.entries(r.shots)) fs.writeFileSync(path.join(LOD_SHOT, `town_lod_${k}.png`), Buffer.from(v.split(',')[1], 'base64'));
    for (const x of r.rows) console.log(`    ${x.name.padEnd(6)} 줌 ${x.zoom}: 화면 ${x.views} · 다 원본이면 ${x.all.toLocaleString()} · 가장 무거운 화면(${x.cam.map((v) => v.toFixed(1))}) 원본 ${x.before.toLocaleString()} → LOD ${x.after.toLocaleString()} (단계 ${x.byLevel.join('/')}) · 훑은 화면 최대 ${x.worst.toLocaleString()} · 원 단계 최대 ${x.two} · 비상 최대 ${x.three}`);
    step(`화면 삼각형 예산: 실제 반입본 GLB 130개(단계 0/1/2 + 비상 3 꼭짓점 색 굽기 — 16:9 · 19.5:9 · 21:9 줌 1 에서만 최대 ${Math.max(...r.rows.map((x) => x.three))}개) + 지면 장식 ${r.accents}곳(1 단계부터) · 화면비 4 × 줌 2 를 마을 끝까지 훑어 이 층 최대 ${Math.max(...r.rows.map((x) => x.worst)).toLocaleString()} ≤ ${r.budget.toLocaleString()}(+ 마을 코드 도형 몫 ${r.reserve.toLocaleString()} = 화면 12만 안) · 원본 그대로면 최대 ${Math.max(...r.rows.map((x) => x.before)).toLocaleString()} · 숨긴 것 0`);
  }
  // 10) 색 보정(town.json grade): 우유병 분수 텍스처가 거의 회색이라 읽을 때만 크림빛으로 보정 — 파일은 바이트 그대로, 다른 GLB 는 손대지 않음,
  //     값이 잘못되면 보정 안 함(경고 한 줄 · 받은 색 그대로 · 오류 0), grade 가 없으면 원본 그대로
  {
    const man = JSON.parse(fs.readFileSync(path.join(www, 'assets/models/town.json'), 'utf8'));
    const shoot = (p, withShot) => p.evaluate(async (withShot) => {
      const THREE = await import('/vendor/three/three.module.js');
      const C = await import('/js/data/town_content.js'); const T = await import('/js/game/town_props.js');
      const loaded = await T.loadTownGLBs(THREE, { base: '/assets/models/' });
      const texOf = (id) => { let t = null; loaded.glbs.get(id)?.traverse((o) => { if (o.isMesh && o.material?.map && !t) t = o.material.map; }); return t; };
      // 텍스처 평균 채도 · 밝기(캔버스로 읽음)
      const stat = (tex) => {
        const img = tex.image, cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
        const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, 128, 128);
        const d = ctx.getImageData(0, 0, 128, 128).data; let S = 0, V = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx < 12) continue; S += (mx - mn) / mx; V += mx / 255; n++; }
        return { s: S / n, v: V / n, canvas: img instanceof HTMLCanvasElement, w: img.width, h: img.height };
      };
      const out = { graded: loaded.graded, fountain: stat(texOf('park_milk_fountain')), bench: stat(texOf('front_bread_bench')), grade: texOf('park_milk_fountain').userData.townGrade || null };
      if (withShot) { // 마을 카메라(55°)로 분수만 가까이
        const { group } = T.buildTownProps(THREE, T.townPropKit(THREE), ['park_milk_fountain', 'park_croissant_swing'], loaded.glbs);
        const scene = new THREE.Scene(); scene.add(group);
        scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c7a8, 1.6)); const sun = new THREE.DirectionalLight(0xfff2e0, 1.4); sun.position.set(-8, 20, 12); scene.add(sun);
        const [x0, z0, x1, z1] = C.ZONE_RECT.park, gm = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.06, z1 - z0), new THREE.MeshLambertMaterial({ color: 0xbfe3a1 })); gm.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2); scene.add(gm);
        const cv = document.createElement('canvas'); cv.width = 640; cv.height = 480;
        const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); r.setClearColor(0xbfe09a);
        const [cx, cz] = C.TOWN_PROPS.park_milk_fountain.at, hw = 2.2, hh = hw * 480 / 640, pitch = 55 * Math.PI / 180;
        const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, -100, 200); cam.position.set(cx, Math.sin(pitch) * 60, cz + Math.cos(pitch) * 60); cam.lookAt(cx, 0, cz);
        r.render(scene, cam); out.shot = cv.toDataURL('image/png'); r.dispose();
      }
      T.disposeTownGLBs(loaded.glbs);
      return out;
    }, withShot);
    // 저장소 그대로(grade 있음)
    const a = await open(null), ra = await shoot(a.p, !!GRADE_SHOT);
    assert.deepEqual(ra.graded, { park_milk_fountain: 1, ground_cobblestone: 1, ground_meadow: 1, ground_flower_bed: 1, ground_clover: 1, ground_grass_tuft: 1, ground_stepping_stone: 1, ground_dirt_path: 1, ground_hill_mound: 1, ground_lavender: 1, ground_stone_lantern: 1, ground_lily_pond: 1, ground_bird_bath: 1,
      ground_mossy_path: 1, ground_cobble_square: 1, ground_shade_tree: 1, ground_cherry_tree: 1, ground_rose_bush: 1, ground_flower_hedge: 1, ground_clover_round: 1, front_bench: 1, lot_planters: 1, ground_pine_trees: 1,
      ground_garden_fence: 1, ground_garden_lantern: 1, ground_lavender_stalks: 1, ground_beehive: 1, ground_strawberry: 1, ground_mailbox: 1, ground_blossom_tree: 1, ground_clay_oven: 1 }, '우유병 분수 + 지면 장식 12종(12-14 정기 체크 3종 · 지면 2차 4종 · 정원 풍경 3차 5종 — 마을 잔디 · 큰길 · 흙길 색에 맞춤) + 정원 풍경 4차 9종(주황 돌 · 짙은 잎 · 형광 연두 받침) + 5차 소나무(청록 잎) + 6차 5종(샛노란 울타리 · 거친 돌등 · 라벤더 꽃 · 형광 주황 벌통 · 새빨간 딸기) 텍스처 1장씩만 보정');
    assert.deepEqual(a.warns, []); assert.deepEqual(a.errors, []);
    assert.ok(ra.fountain.canvas && ra.fountain.w === 1024 && ra.fountain.h === 1024, '보정한 텍스처는 같은 크기 캔버스로 바꿔 끼움');
    assert.ok(!ra.bench.canvas, '보정 안 한 GLB(빵 모양 벤치)는 받은 텍스처 그대로');
    assert.deepEqual({ ...ra.grade }, Object.fromEntries(Object.entries(man.grade.park_milk_fountain)), '텍스처에 쓴 보정 값 = town.json grade');
    await a.p.close();
    // grade 를 지우면 원본 · 잘못된 값이면 보정 안 함(경고 한 줄)
    const plain = { ...man }; delete plain.grade;
    const b = await open({ 'town.json': plain }), rb = await shoot(b.p, !!GRADE_SHOT);
    assert.deepEqual(rb.graded, {}); assert.ok(!rb.fountain.canvas); assert.deepEqual(b.warns, []);
    assert.ok(ra.fountain.s > rb.fountain.s * 1.5 && ra.fountain.v > rb.fountain.v, `분수 텍스처: 채도 ${rb.fountain.s.toFixed(3)} → ${ra.fountain.s.toFixed(3)} · 밝기 ${rb.fountain.v.toFixed(3)} → ${ra.fountain.v.toFixed(3)} (크림빛)`);
    assert.ok(Math.abs(ra.bench.s - rb.bench.s) < 1e-6, '다른 GLB 색은 그대로');
    await b.p.close();
    const c = await open({ 'town.json': { ...man, grade: { park_milk_fountain: { saturation: 9 }, front_bread_bench: { gama: 1 } } } }), rc = await shoot(c.p, false);
    assert.deepEqual(rc.graded, {}); assert.ok(!rc.fountain.canvas);
    assert.equal(c.warns.filter((w) => w.includes('색 보정 안 함')).length, 2, c.warns.join(' / ')); assert.deepEqual(c.errors, []);
    await c.p.close();
    if (GRADE_SHOT) {
      const p2 = await browser.newPage({ viewport: { width: 1300, height: 520 } });
      await p2.setContent(`<body style="margin:0;display:flex;gap:12px;padding:8px;background:#fff;font:18px sans-serif;color:#7a4a3a">${[[rb.shot, '받은 그대로 (채도 ' + rb.fountain.s.toFixed(2) + ')'], [ra.shot, '색 보정 grade (채도 ' + ra.fountain.s.toFixed(2) + ') — 파일은 그대로']].map(([u, t]) => `<figure style="margin:0"><img src="${u}"><figcaption>${t}</figcaption></figure>`).join('')}</body>`);
      await p2.screenshot({ path: GRADE_SHOT, fullPage: true }); await p2.close();
    }
    step(`색 보정(grade): 우유병 분수 텍스처를 읽을 때 크림빛으로(지면 장식 12종도 잔디 · 큰길 · 흙길 쪽으로 · 정원 풍경 4차 9종은 주황 돌 · 짙은 잎 · 형광 연두 받침을, 5차 소나무는 청록 잎을, 6차 5종은 샛노란 울타리 · 거친 돌등 · 라벤더 꽃 · 형광 주황 벌통 · 새빨간 딸기를, 7차 우체통은 새빨간 통을, 8차 벚꽃나무 · 흙 빵 화덕은 복숭아빛 캐노피 · 라임빛 풀잎 · 진한 테라코타를 마을 색으로 — grade 31곳)(채도 ${rb.fountain.s.toFixed(2)} → ${ra.fountain.s.toFixed(2)} · 밝기 ${rb.fountain.v.toFixed(2)} → ${ra.fountain.v.toFixed(2)}) · 파일 · 다른 GLB 그대로 · grade 없으면 원본 · 잘못된 값은 보정 안 함 + 경고 1줄 · 오류 0`);
  }
  // 11) 무광 보정(town.json matte): 찻주전자 정자는 거칠기 텍스처 평균 0.09 로 아주 매끈해 햇빛에 번쩍임 → 읽을 때만 거칠기 · 금속 텍스처를 떼고 값으로(파일은 바이트 그대로),
  //     다른 GLB 재질은 그대로, matte 가 없으면 받은 재질, 값이 잘못되면 보정 안 함(경고 한 줄 · 오류 0)
  {
    const man = JSON.parse(fs.readFileSync(path.join(www, 'assets/models/town.json'), 'utf8'));
    const look = (p) => p.evaluate(async () => {
      const THREE = await import('/vendor/three/three.module.js'); const T = await import('/js/game/town_props.js');
      const loaded = await T.loadTownGLBs(THREE, { base: '/assets/models/' });
      const mats = (id) => { const out = []; loaded.glbs.get(id)?.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) out.push({ rmap: !!m.roughnessMap, mmap: !!m.metalnessMap, map: !!m.map, nmap: !!m.normalMap, r: m.roughness, m: m.metalness, tag: m.userData.townMatte || null }); }); return out; };
      const out = { matte: loaded.matte, teapot: mats('homes_teapot_gazebo'), pudding: mats('park_pudding_pond'), muffin: mats('homes_muffin_mailbox') };
      T.disposeTownGLBs(loaded.glbs);
      return out;
    });
    const a = await open(null), ra = await look(a.p);
    assert.deepEqual(ra.matte, { homes_teapot_gazebo: 1, park_pudding_pond: 1, ground_stepping_stone: 1, ground_bird_bath: 1, hamlet_waffle_bookshop: 1, hamlet_muffin_station: 1, hamlet_strawberry_windmill: 1, hamlet_cupcake_lighthouse: 1, hamlet_pancake_terrace: 1, hamlet_cinnamon_carousel: 1, hamlet_gingerbread_stop: 1, hamlet_honey_well: 1, hamlet_donut_fountain: 1, hamlet_clover_plant: 1, hamlet_flower_arbor: 1, hamlet_honeycomb_cottage: 1, hamlet_topiary_pots: 1, hamlet_wood_signpost: 1, hamlet_white_fence: 1, hamlet_garden_gazebo: 1, hamlet_water_pump: 1, hamlet_birdhouse: 1, hamlet_street_lamp: 1, hamlet_picnic_umbrella: 1, hamlet_veg_garden: 1, hamlet_beehive: 1, hamlet_pretzel_stand: 1, hamlet_chicken_coop: 1, hamlet_flower_wheelbarrow: 1, hamlet_hay_bale: 1, hamlet_plaza_fountain: 1, hamlet_bread_stall: 1, hamlet_bakery_sign: 1, hamlet_cat_white: 1, hamlet_cat_calico: 1, hamlet_cat_black: 1 }, '찻주전자 정자 · 푸딩 연못(09:00, 금속 스푼) · 징검돌 판(12-14 지면 2차, 거칠기 평균 0.14) · 새 물그릇(정원 풍경 3차, 0.54) · 이웃 동네 10종(12-15, 금속 텍스처) · 바깥 띠 22종(12-15 2차 Drive HD) 재질 1개씩만 무광');
    for (const m of ra.pudding) { assert.ok(!m.rmap && !m.mmap && m.map && m.nmap, '푸딩: 거칠기 · 금속 텍스처만 떼고 색 · 노멀은 그대로'); assert.equal(m.r, 0.6); assert.equal(m.m, 0); }
    for (const m of ra.teapot) { assert.ok(!m.rmap && !m.mmap && m.map && m.nmap, '거칠기 · 금속 텍스처만 떼고 색 · 노멀은 그대로'); assert.equal(m.r, man.matte.homes_teapot_gazebo.roughness); assert.equal(m.m, 0); assert.deepEqual(m.tag, { roughness: 0.75, metalness: 0 }); }
    for (const m of ra.muffin) assert.ok(m.rmap && m.mmap && !m.tag, '다른 GLB(머핀 우체통)는 받은 재질 그대로');
    assert.deepEqual(a.warns, []); assert.deepEqual(a.errors, []);
    await a.p.close();
    const plain = { ...man }; delete plain.matte;
    const b = await open({ 'town.json': plain }), rb = await look(b.p);
    assert.deepEqual(rb.matte, {}); for (const m of rb.teapot) assert.ok(m.rmap && !m.tag, 'matte 가 없으면 받은 재질'); assert.deepEqual(b.warns, []);
    await b.p.close();
    const c = await open({ 'town.json': { ...man, matte: { homes_teapot_gazebo: { roughness: 0.1 }, homes_muffin_mailbox: { rough: 0.8 } } } }), rc = await look(c.p);
    assert.deepEqual(rc.matte, {}); for (const m of rc.teapot) assert.ok(m.rmap, '범위 밖 값은 보정 안 함');
    assert.equal(c.warns.filter((w) => w.includes('무광 보정 안 함')).length, 2, c.warns.join(' / ')); assert.deepEqual(c.errors, []);
    await c.p.close();
    step('무광 보정(matte): 찻주전자 정자(거칠기 0.75) · 푸딩 연못 스푼 다리(09:00, 거칠기 0.6) · 징검돌 판(12-14 지면 2차, 거칠기 0.85) · 새 물그릇 돌대(정원 풍경 3차, 거칠기 0.85)만 읽을 때 거칠기 · 금속 텍스처를 떼고 금속 0(색 · 노멀 텍스처 · 파일 그대로) · 다른 GLB 재질 그대로 · matte 없으면 받은 재질 · 잘못된 값은 보정 안 함 + 경고 1줄 · 오류 0');
  }
  // 11) 지면(layer.ground): 12-15 아이소메트릭 재설계(game/town_scene.js)로 예전 코드 지면(game/town_ground.js buildTownGround — 지금은 아무도 부르지 않음)
  //     · 지면 장식 145 · 이웃 동네 145 는 더 깔지 않는다. 같은 약속을 새 지면에서 잰다: 다시 짓기/풀기 · lod 항목이 안 쌓임 · 땅 설계 GLB 는 1 단계부터 · 땅에 붙음 ·
  //     램버트 재질 · draw call 상한 · 잠긴 땅은 덤불숲 + 안개(구름 판 없음) · 그림이 한 가지 색이 아니고 옛 한 색 땅 상자보다 밝고 맑다(12-14 20:23 "잔디 · 바닥 색 밝게") · 구역마다 빛이 다르다
  {
    const real = await open(null);
    const r = await real.p.evaluate(async () => {
      const THREE = await import('/vendor/three/three.module.js');
      const C = await import('/js/data/town_content.js'), T = await import('/js/data/town.js'), Pl = await import('/js/data/town_plots.js');
      const { createTownLayer, plotState } = await import('/js/game/town_layer.js');
      const base = { goal: { i: 0 }, shopLv: 1, decor: {}, cards: {}, stats: {}, stations: {}, helpers: {}, mini: {} };
      const map = { roads: [{ pts: T.mainRoadLine(), w: T.ROAD_W, kind: 'cobble' }, { pts: T.southRoadLine(T.ROAD_Z + 1), w: T.ROAD_W, kind: 'cobble' }], cross: [T.ROAD_X, T.ROAD_Z, 4.2], shadows: [] };
      // 새 게임(내 땅 = 베이커리 · 문 앞 마당): 다시 짓기 · 풀기 · 구름
      const S0 = { ...base, land: { owned: ['bakery', 'front'] } }; // 새 게임 = core/state.js 기본 땅
      const layer = await createTownLayer(THREE, S0, { base: '/assets/models/' });
      const scene = new THREE.Scene();
      const items0 = layer.lod.items.length;
      const first = layer.ground(map); scene.add(first.group);
      const items1 = layer.lod.items.length;
      const g = layer.ground(map); scene.add(g.group);
      const { TREE_REPLACEMENTS, PROP_REPLACEMENTS, OUTSKIRTS } = await import('/js/data/town_scenery.js');
      const wanted = s => [...Pl.plotItems(Pl.PLOT_TREES, s.land.owned), ...Pl.plotBBState(s.land.owned, plotState(s))]
        .map(([, key, x, z]) => [TREE_REPLACEMENTS[key] || PROP_REPLACEMENTS[key], x, z]).filter(a => a[0]).sort();
      const converted = scene => scene.objects.filter(o => o.userData.fromSticker).map(o => [o.userData.townGround, o.position.x, o.position.z]).sort();
      const border = scene => scene.objects.filter(o => o.userData.outskirts);
      const life = { firstGone: first.group.parent === null, inScene: g.group.parent === scene, items: [items0, items1, layer.lod.items.length], all: g.objects.length, objects: g.objects.filter(o => !o.userData.preview && !o.userData.outskirts && !o.userData.fromSticker).length,
        expectedModels: wanted(S0), models: converted(g), expectedBorder: OUTSKIRTS.length, border: border(g).length,
        preview: g.objects.filter((o) => o.userData.preview).length, previewOnLocked: g.objects.filter((o) => o.userData.preview).every((o) => { const z = T.zoneAt(o.position.x, o.position.z)?.id; return !['bakery', 'front'].includes(z); }), previewHaze: g.objects.filter((o) => o.userData.preview).every((o) => g.group.getObjectByName('plotPreview')?.getObjectById(o.id)),
        want: Pl.plotGLBState(['bakery', 'front'], plotState(S0)).length, clouds: g.clouds ? g.clouds.count : 0, puffs: g.puffs.length,
        locked: Object.keys(Pl.PLOTS).filter((id) => !['bakery', 'front'].includes(id)).length, name: g.group.name, dyn: g.group.userData.dyn };
      layer.dispose(); life.disposed = g.group.parent === null || !scene.children.includes(g.group) ? true : g.group.children.length === 0; life.afterDispose = layer.ground(map);
      life.itemsAfterDispose = layer.lod.items.length;
      // 후반 상태(땅 모두 · 최대 단계): GLB 자리 · 재질 · 화면 색
      const S5 = { ...base, goal: { i: 99 }, shopLv: 5, decor: Object.fromEntries([...Array(12)].map((_, i) => ['d' + i, true])), cards: Object.fromEntries([...Array(12)].map((_, i) => ['c' + i, 1])),
        stats: { visits: 5000, pets: 999 }, stations: { pantry: 15 }, helpers: { a: 1, b: 1, c: 1, d: 1, e: 1 }, mini: { plays: 99 }, land: { owned: C.TOWN_ZONE_IDS.slice() } };
      const L5 = await createTownLayer(THREE, S5, { base: '/assets/models/' });
      const g5 = L5.ground(map), sc = new THREE.Scene(); sc.add(g5.group); sc.add(L5.props); for (const o of Object.values(L5.base)) if (o) sc.add(o);
      sc.add(new THREE.HemisphereLight(0xffffff, 0xd8c7a8, 1.6)); const sun = new THREE.DirectionalLight(0xfff2e0, 1.4); sun.position.set(-8, 20, 12); sc.add(sun);
      const lodOf = (o) => L5.lod.items.find((it) => it.obj === o);
      const hills = border(g5).filter(o => o.userData.townGround === 'ground_hill_mound');
      for (const m of g5.group.children) if (m.name === 'plateauSide') hills.push(m);
      sc.updateMatrixWorld(true);
      const glb = g5.objects.map(o => {
        const b = new THREE.Box3().setFromObject(o, true), it = lodOf(o);
        let floor = 0;
        if (o.userData.outskirts) {
          const { x, z } = o.position;
          const row = OUTSKIRTS.find(([id, px, pz]) => id === o.userData.townGround && x === px && z === pz);
          const down = new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));
          floor = row?.[5] ?? down.intersectObjects(hills, true)[0]?.point.y;
        }
        return { id: o.userData.townGround, y0: b.min.y, floor, y: o.position.y, key: it?.key, fixed: !!it?.fixed, tris: it?.tris[0] };
      });
      // 실물 지형을 향해 아래로 광선을 쏜다. 북서쪽 하늘은 남기고, 화면 하단 양쪽에는 흙 단면이나 틈이 없어야 한다.
      const terrain = g5.group.children.filter(m => m.name === 'plateauTop' || m.name === 'plateauSide');
      const probe = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
      const misses = [];
      for (const [w, h] of [[640, 360], [852, 393], [915, 412], [1024, 768], [2100, 900]]) {
        for (const zoom of [T.ZOOM_MIN, 1, 1.35, T.ZOOM_MAX]) {
          for (const cx of [-99, 99]) for (const cz of [-99, 99]) {
            const cam = { ...T.clampPan(cx, cz, w, h, zoom, Pl.ownedBox(C.TOWN_ZONE_IDS)), zoom };
            for (const v of [.79, .9, .999]) for (let i = 0; i <= 10; i++) {
              const p = T.unproject(w * i / 10, h * v, cam, w, h);
              probe.ray.origin.set(p.x, 20, p.z);
              const hit = probe.intersectObjects(terrain, false)[0];
              if (!hit || hit.point.y < -.001) misses.push([w, h, zoom, cx, cz, i, v]);
            }
          }
        }
      }
      const plateau = []; g5.group.traverse((o) => { if (o.isMesh && (o.name === 'plateauTop' || o.name === 'plateauSide')) plateau.push(o.material.isMeshLambertMaterial); });
      const canvas = document.getElementById('c'), W = 1280, H = 720;
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); renderer.setClearColor(0xe6f4fb); renderer.setSize(W, H, false);
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
      const stats = () => {
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c2 = cv.getContext('2d'); c2.drawImage(canvas, 0, 0);
        const px = c2.getImageData(0, 0, W, H).data, seen = new Set(); let n = 0, sum = 0, sq = 0, sat = 0, R = 0, Gr = 0, B = 0, sky = 0;
        for (let i = 0; i < px.length; i += 4 * 7) {
          if (Math.abs(px[i] - 0xe6) + Math.abs(px[i + 1] - 0xf4) + Math.abs(px[i + 2] - 0xfb) < 6) sky++;
          seen.add((px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | (px[i + 2] >> 4)); const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; n++; sum += l; sq += l * l; R += px[i]; Gr += px[i + 1]; B += px[i + 2];
          const mx = Math.max(px[i], px[i + 1], px[i + 2]); sat += mx ? (mx - Math.min(px[i], px[i + 1], px[i + 2])) / mx : 0;
        }
        return { colors: seen.size, sd: Math.sqrt(sq / n - (sum / n) ** 2), L: sum / n, S: sat / n, rgb: [R / n, Gr / n, B / n], sky: sky / n };
      };
      const draw = (scene, cx, cz, zoom) => { // ui/town.js 와 같은 카메라(PITCH 35° · YAW 45°)
        const ppu = (H / T.VIEW_UNITS) * zoom;
        Object.assign(camera, { left: -W / 2 / ppu, right: W / 2 / ppu, top: H / 2 / ppu, bottom: -H / 2 / ppu }); camera.updateProjectionMatrix();
        camera.position.set(...T.cameraPos({ cx, cz }, 120)); camera.lookAt(cx, 0, cz);
        renderer.render(scene, camera); return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls, ...stats() };
      };
      const ground = new THREE.Scene(); ground.add(...sc.children.filter((o) => o.isLight).map((o) => o.clone())); const gg = L5.ground(map); ground.add(gg.group);
      gg.group.getObjectByName('plotGLB').visible = false; if (gg.billboards) gg.billboards.group.visible = false; // 땅 그림만(물체 없이)
      const codeOnly = draw(ground, 0, 3, 0.55);
      // 잔디 · 큰길: 물체가 없는 자리를 확대(큰길은 길 폭만 보이게)
      // 확대 화면은 섬 가장자리(절벽 · 하늘)가 안 들어오게 땅 조각 안쪽에서(줌 3 = 화면이 가로 · 세로 9 단위 안쪽) — 아래에서 하늘 0 을 확인
      const after = { overview: draw(sc, 0, 3, 0.55), codeOnly, grass: draw(ground, 22, 12, 3), road: draw(ground, -28, T.roadZAt(-28), 7),
        zones: { farm: draw(ground, -24, -7, 3), park: draw(ground, -12, 12, 3), homes: draw(ground, 14, 14, 3) } };
      // 전: 옛 땅 상자(#bfe09a 한 색) · 옛 큰길 상자(#d8c4a2) — 같은 카메라 · 조명
      const flatS = new THREE.Scene(); flatS.add(...sc.children.filter((o) => o.isLight).map((o) => o.clone()));
      const flat = new THREE.Mesh(new THREE.PlaneGeometry(124, 94).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xbfe09a })); flatS.add(flat);
      const before = { grass: draw(flatS, 22, 12, 3) }; flat.material.color.set(0xd8c4a2); before.road = draw(flatS, -28, T.roadZAt(-28), 7);
      L5.dispose(); renderer.dispose();
      return { life, glb, expectedModels: wanted(S5), models: converted(g5), border: border(g5).length, plateau, misses, after, before, lods: L5.lods, want5: Pl.plotGLBState(C.TOWN_ZONE_IDS, plotState(S5)).length };
    });
    assert.deepEqual(real.errors, []); await real.p.close();
    const l = r.life;
    assert.equal(l.name, 'townScene'); assert.equal(l.dyn, true, '마을 mergeStatic 이 건드리지 않게 dyn');
    assert.ok(l.firstGone && l.inScene, '다시 지으면 앞 지면은 장면에서 빠지고 새 것만 남는다');
    assert.equal(l.objects, l.want, '새 게임: 내 땅(베이커리 · 문 앞 마당) 설계 GLB 만 선다');
    // 잠긴 땅 미리보기(d50ed9d, 안개 너머 미리보기): 내 땅 설계 GLB 와 따로 센다 — 미리보기는 plotPreview 묶음에만 · 내 땅 밖에만
    assert.ok(l.preview > 0 && l.previewHaze && l.previewOnLocked, `잠긴 땅 미리보기 GLB ${l.preview}개는 plotPreview(안개) 묶음 · 잠긴 땅에만`);
    assert.equal(l.items[1] - l.items[0], l.all, '땅 설계 GLB(+ 잠긴 땅 미리보기)는 lod 예산 계획에 들어간다'); assert.equal(l.items[2], l.items[1], '다시 지어도 lod 항목이 쌓이지 않는다');
    assert.equal(l.itemsAfterDispose, l.items[0], 'layer.dispose 뒤 지면 lod 항목은 빠진다'); assert.equal(l.afterDispose, null, 'layer.dispose 뒤 ground() 는 null');
    assert.ok(l.clouds === 0 && l.puffs === 0, `잠긴 땅 ${l.locked}곳은 땅 그림(덤불숲 + 안개, #104 town_paint lockedHedge)으로만 덮는다 — 같은 구름 판을 되풀이하지 않는다`);
    assert.deepEqual(r.misses, [], '화면 하단의 지형이 끊어진 해상도·줌·카메라·표본');
    assert.ok(r.plateau.length === 5 && r.plateau.every(Boolean), '섬 윗면 · 옆면 넷은 마을과 같은 램버트 재질');
    assert.deepEqual(l.models, l.expectedModels, '새 게임 그림을 대체한 GLB 종류와 자리');
    assert.deepEqual(r.models, r.expectedModels, '후반 그림을 대체한 GLB 종류와 자리');
    assert.equal(l.border, l.expectedBorder);
    assert.equal(r.border, l.expectedBorder);
    assert.equal(l.all, l.objects + l.preview + l.border + l.models.length);
    assert.equal(r.glb.length - r.models.length - r.border, r.want5, `후반 상태: 땅 설계 GLB(plotGLBState) ${r.want5}개가 모두 선다`);
    for (const b of r.glb) {
      assert.ok(/^ground:[a-z0-9_]+:\d+$/.test(b.key) && !b.fixed, `${b.key}: 거리별 LOD 대상`);
      assert.equal(b.tris, r.lods[b.id][1], `${b.id}: 가까워도 1 단계(${r.lods[b.id][1]})부터 — 원본 ${r.lods[b.id][0]} 은 안 씀`);
      assert.ok(Math.abs(b.y - b.floor) < 1e-4, `${b.key}: 배치한 땅 또는 언덕 높이 ${b.floor}에 고정`);
      assert.ok(b.y0 - b.floor <= 0.02 && b.y0 - b.floor > -1, `${b.id}: 바닥이 땅에 붙는다(떠 보이지 않게, y ${b.y0.toFixed(3)})`);
    }
    assert.ok(r.after.codeOnly.calls <= 30, `땅 그림(섬 · 구름) draw call ${r.after.codeOnly.calls} ≤ 30`);
    for (const [k, v] of Object.entries({ grass: r.after.grass, road: r.after.road, ...r.after.zones })) assert.equal(v.sky, 0, `${k} 확대 화면은 땅 조각 안쪽만(하늘 ${(v.sky * 100).toFixed(1)}%)`);
    console.log('    지면 확대: ' + JSON.stringify(Object.fromEntries(Object.entries({ grass: r.after.grass, road: r.after.road, ...r.after.zones, oldGrass: r.before.grass, oldRoad: r.before.road }).map(([k, v]) => [k, [v.L.toFixed(1), v.S.toFixed(3), v.colors]]))));
    assert.ok(r.before.grass.colors <= 3 && r.before.grass.sd < 1, `전(땅 상자 한 색): 색 ${r.before.grass.colors} · 밝기 편차 ${r.before.grass.sd.toFixed(1)}`);
    assert.ok(r.after.grass.colors >= 25 && r.after.grass.sd >= 4, `후(잔디만 확대): 색 ${r.after.grass.colors}가지 · 밝기 편차 ${r.after.grass.sd.toFixed(1)} — 한 가지 색이 아니다`);
    assert.ok(r.after.overview.colors >= 60, `후(마을 전체): 색 ${r.after.overview.colors}가지`);
    assert.ok(r.after.grass.L >= r.before.grass.L * 1.015, `잔디 밝기가 옛 땅 상자보다 1.5% 이상 밝다 (${r.after.grass.L.toFixed(1)} ≥ ${(r.before.grass.L * 1.015).toFixed(1)})`);
    assert.ok(r.after.grass.S >= r.before.grass.S, `잔디 채도가 옛 땅 상자 이상 — 칙칙하지 않게 (${r.after.grass.S.toFixed(3)} ≥ ${r.before.grass.S.toFixed(3)})`);
    assert.ok(r.after.road.L >= r.before.road.L + 4, `큰길 밝기가 옛 큰길 상자보다 밝다 (${r.after.road.L.toFixed(1)} ≥ ${r.before.road.L.toFixed(1)} + 4)`);
    let zoneNote = '';
    { // 12-15 00:43 "구역별 차별화(색 · 소품 · 분위기)": 농장 · 공원 · 이웃 마을 땅이 화면에서 서로 다른 빛 · 모두 옛 땅 상자보다 어둡지 않게
      const Z = r.after.zones, d = (a, b) => Math.hypot(...a.rgb.map((v, i) => v - b.rgb[i]));
      for (const [k, z] of Object.entries(Z)) assert.ok(z.L >= r.before.grass.L, `${k} 밝기 ${z.L.toFixed(1)} ≥ 옛 땅 상자 ${r.before.grass.L.toFixed(1)}`);
      for (const [a, b] of [['farm', 'park'], ['farm', 'homes'], ['park', 'homes']]) assert.ok(d(Z[a], Z[b]) >= 4, `${a} · ${b} 화면 평균 색 거리 ${d(Z[a], Z[b]).toFixed(1)} ≥ 4`);
      zoneNote = Object.entries(Z).map(([k, z]) => `${k} L${z.L.toFixed(0)} rgb(${z.rgb.map((v) => v.toFixed(0)).join(',')})`).join(' · ');
    }
    step(`지면(layer.ground = 섬 + 땅 설계 GLB ${r.glb.length}개 · 1 단계부터 · 땅에 붙음 · 잠긴 땅 덤불숲 · 구름 판 ${l.puffs}) · 땅 그림 draw call ${r.after.codeOnly.calls} · 잔디 확대 색 ${r.before.grass.colors} → ${r.after.grass.colors}가지(밝기 ${r.before.grass.L.toFixed(0)} → ${r.after.grass.L.toFixed(0)} · 채도 ${r.before.grass.S.toFixed(2)} → ${r.after.grass.S.toFixed(2)}) · 큰길 밝기 ${r.before.road.L.toFixed(0)} → ${r.after.road.L.toFixed(0)} · 구역 ${zoneNote} · 다시 짓기/풀기 · 오류 0`);
  }
  console.log('PASS');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
