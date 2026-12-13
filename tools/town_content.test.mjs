// 마을 구역 콘텐츠(www/js/data/town_content.js) 단위 테스트: 구역 열림 · 단계 · 소품 자리 · 슬롯 · 문서.
//   node --test tools/town_content.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  TOWN_ZONE_IDS, ZONE_RECT, ZONE_UNLOCK, ZONE_METRICS, ZONE_STAGES, TOWN_PROPS, townPropSlot, townPropFile,
  zoneOpen, zoneStage, zoneProps, zoneInfo, townStages, townChanges, TOWN_BASE, zoneBase,
} from '../www/js/data/town_content.js';
import { TOWN_RECIPES } from '../www/js/game/town_props.js';
import { UNLOCK_AT } from '../www/js/data/goals.js';
import { SLOT_FILES, TOWN_VISUAL_CHECKS, townTris, TOWN_TRIS } from './check_glb.mjs';
import { NODES, ROADS, LANE_MAX, REST, BODY_R } from './fixtures/town_walk.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ROAD_Z = 3, ROAD_X = 3, ROAD_HALF = 2; // data/town.js: 큰길(동서) z = 3 · 남쪽 길 x = 3 · 폭 4

/** 새 게임 세이브에서 단계 계산에 쓰는 값만 */
const fresh = () => ({
  goal: { i: 0 }, shopLv: 1, decor: {}, cards: {}, stats: { visits: 0, pets: 0 }, stations: { pantry: 1 }, helpers: {}, mini: { plays: 0 },
});
const late = () => ({
  goal: { i: 99 }, shopLv: 5, decor: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`d${i}`, true])),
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

test('소품 자리: 자기 구역 안 · 큰길/남쪽 길 밖 · 같은 구역 소품끼리 안 겹침', () => {
  const ground = Object.entries(TOWN_PROPS).filter(([, p]) => p.mount === 'ground' || p.mount === 'water');
  for (const [id, p] of Object.entries(TOWN_PROPS)) {
    const [x0, z0, x1, z1] = ZONE_RECT[p.zone];
    assert.ok(p.at[0] >= x0 && p.at[0] <= x1 && p.at[1] >= z0 && p.at[1] <= z1, `${id} 자리가 ${p.zone} 안`);
    assert.ok(p.h > 0 && p.h <= 3.2, `${id} 높이`);
    assert.ok(['ground', 'wall', 'air', 'water'].includes(p.mount), `${id} mount`);
  }
  for (const [id, p] of ground) {
    assert.ok(p.foot?.length === 2, `${id}: 바닥 차지`);
    const b = footBox(p), [x0, z0, x1, z1] = ZONE_RECT[p.zone];
    assert.ok(b[0] >= x0 - 1e-9 && b[2] <= x1 + 1e-9 && b[1] >= z0 - 1e-9 && b[3] <= z1 + 1e-9, `${id} 바닥이 구역 밖으로 안 나감 ${b.map((v) => v.toFixed(2))}`);
    const road = [-99, ROAD_Z - ROAD_HALF, 99, ROAD_Z + ROAD_HALF], south = [ROAD_X - ROAD_HALF, ROAD_Z, ROAD_X + ROAD_HALF, 99];
    assert.ok(!overlap(b, road) && !overlap(b, south), `${id} 가 길 위에 있지 않다`);
  }
  for (let i = 0; i < ground.length; i++) for (let j = i + 1; j < ground.length; j++) {
    const [a, pa] = ground[i], [b, pb] = ground[j];
    if (pa.zone === pb.zone) assert.ok(!overlap(footBox(pa, 0.15), footBox(pb, 0.15)), `${a} · ${b} 가 겹친다`);
  }
});

test('새 게임: 베이커리 · 문 앞 마당 · 농장만 열림(0단계), 나머지는 목표 진행으로 열림', () => {
  const S = fresh();
  assert.deepEqual(townStages(S), { bakery: 0, front: 0, lot: -1, plaza: -1, shops: -1, farm: 0, station: -1, park: -1, homes: -1 });
  for (const id of TOWN_ZONE_IDS) assert.deepEqual(zoneProps(S, id), [], `${id}: 소품 없음`);
  // 목표 번호가 UNLOCK_AT 에 닿으면 그 구역이 열린다
  for (const [zone, key] of Object.entries(ZONE_UNLOCK)) {
    assert.equal(zoneOpen({ ...S, goal: { i: UNLOCK_AT[key] - 1 } }, zone), false, `${zone} 잠김`);
    assert.equal(zoneOpen({ ...S, goal: { i: UNLOCK_AT[key] } }, zone), true, `${zone} 열림`);
  }
  assert.equal(zoneOpen({ shopLv: 1 }, 'plaza'), false, '예전 세이브(goal 없음)도 안전');
  const info = zoneInfo(S, 'front');
  assert.deepEqual(info.next, { name: '꽃이 핀 마당', hint: '가구를 3개 꾸미면 마당에 화단이 생겨요', label: '꾸민 가구', have: 0, need: 3 });
  assert.equal(zoneInfo(S, 'plaza').open, false);
});

test('후반: 모든 구역이 최대 단계, 소품 30개 전부', () => {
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
  const S = fresh(), before = townStages(S);
  const S2 = { ...fresh(), goal: { i: UNLOCK_AT.events }, decor: { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 }, shopLv: 2 };
  const ch = townChanges(before, S2);
  assert.deepEqual(ch, [
    { id: 'bakery', kind: 'grow', stage: 1, name: '골목 맛집', props: ['bakery_lamps'] },
    { id: 'front', kind: 'grow', stage: 2, name: '쉬어 가는 마당', props: ['front_flowerbed', 'front_bench', 'front_streetlamp'] },
    { id: 'plaza', kind: 'open', stage: 0 },
    { id: 'shops', kind: 'open', stage: 0 },
  ]);
  assert.deepEqual(townChanges(townStages(S2), S2), [], '그대로면 아무것도 없음');
});

test('읽기 전용: 세이브를 바꾸지 않는다 (새 세이브 필드 · 서버 데이터 없음)', () => {
  const S = deepFreeze(late());
  for (const id of TOWN_ZONE_IDS) { zoneInfo(S, id); zoneProps(S, id); }
  townChanges(townStages(fresh()), S);
  const state = fs.readFileSync(path.join(ROOT, 'www/js/core/state.js'), 'utf8');
  assert.ok(!/town/i.test(state), 'core/state.js 에 마을 필드가 없다');
});

test('3D 슬롯 · 문서: town_<id>.glb 슬롯이 check_glb 에 있고 문서 표와 같다', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'docs/3D_PROPS.md'), 'utf8');
  const design = fs.readFileSync(path.join(ROOT, 'docs/DESIGN.md'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/models/town.json'), 'utf8'));
  assert.deepEqual(manifest.ready, [], '지금은 반입된 소품 GLB 없음(가짜 에셋 금지)');
  // Tripo 반입 상태: 탈락(rejected)은 슬롯 id 로만, 반입 대기 메모(_intake)도 실제 슬롯 이름
  assert.deepEqual(Object.keys(manifest.rejected), ['shops_flower_cart'], '큰 타원 눈 꽃수레는 탈락 · 반입 금지');
  for (const id of [...Object.keys(manifest.rejected), ...Object.keys(manifest._intake)]) assert.ok(TOWN_PROPS[id] || TOWN_BASE[id], `${id} 는 마을 슬롯`);
  assert.ok(manifest._intake.front_bench.includes('발바닥'), '나무 벤치 결함(분리된 발바닥 조각) 기록');
  for (const id of ['front_streetlamp', 'shops_bread_stand', 'homes_cat_well']) assert.ok(zonePropsAll().includes(id), `${id} 는 구역 단계에 놓인다`);
  for (const [id, p] of Object.entries(TOWN_PROPS)) {
    assert.equal(SLOT_FILES[townPropSlot(id)], townPropFile(id));
    assert.ok(doc.includes(`\`${townPropFile(id)}\``), `3D_PROPS.md 에 ${townPropFile(id)}`);
    assert.ok(doc.includes(p.name), `3D_PROPS.md 에 ${p.name}`);
    assert.ok(!fs.existsSync(path.join(ROOT, 'www/assets/models', townPropFile(id))), `${townPropFile(id)} 는 아직 없다`);
  }
  for (const c of TOWN_VISUAL_CHECKS) assert.ok(doc.includes(c.split(':')[0]), `3D_PROPS.md 에 소품 검수 "${c.split(':')[0]}"`);
  for (const id of TOWN_ZONE_IDS) for (const s of ZONE_STAGES[id].stages.slice(1)) assert.ok(design.includes(s.name), `DESIGN.md 에 ${id} 단계 "${s.name}"`);
});

test('구역 바닥 교체: 밀밭 플롯(town_farm_wheat)은 농장 0단계 밀밭 자리 · 길 밖 · 열려 있으면 보인다', () => {
  assert.deepEqual(Object.keys(TOWN_BASE), ['farm_wheat', 'bakery_building', 'plaza_fountain']);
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
  assert.deepEqual(zoneBase(fresh(), 'farm'), ['farm_wheat'], '새 게임: 농장이 열려 있어 밀밭이 보인다');
  assert.deepEqual(zoneBase(fresh(), 'park'), []);
  assert.equal(townTris(townPropSlot('farm_wheat')), b.tris);
  assert.equal(SLOT_FILES.town_farm_wheat, 'town_farm_wheat.glb');
});

test('구역 바닥 교체: 베이커리 건물 외관 · 마을 분수는 잠겨 있어도 보이고, 원래 코드 도형 자리에 맞고, 땅 소품과 안 겹친다', () => {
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
  const locked = fresh();
  assert.equal(zoneStage(locked, 'plaza'), -1, '새 게임: 광장 잠김');
  assert.deepEqual(zoneBase(locked, 'plaza'), ['plaza_fountain'], '잠겨 있어도 분수는 마을이 늘 그리는 것 → 바닥 교체도 그대로');
  assert.deepEqual(zoneBase(locked, 'bakery'), ['bakery_building']);
  for (const id of ['bakery_building', 'plaza_fountain']) assert.equal(SLOT_FILES[townPropSlot(id)], townPropFile(id));
});

test('동선 겹침 0: 손님 · 내 고양이 · 수레가 걷는 길(차선 포함)과 쉬는 자리에 소품 · 바닥 교체 건물이 하나도 안 걸린다', () => {
  // 길: 중심선 ± (차선 0.95 + 몸 0.4), 쉬는 자리: 노드 ± (흩어지는 폭 + 몸 0.4). 마을 브랜치 e8c4f24 의 걷기 규칙 그대로(tools/fixtures/town_walk.mjs)
  const band = LANE_MAX + BODY_R, deg = (n) => ROADS.filter((r) => r.includes(n)).length;
  const walk = [
    ...ROADS.map(([a, b]) => {
      const [p, q] = [NODES[a], NODES[b]], vertical = p[0] === q[0];
      const ext = (n) => (deg(n) >= 3 ? band : BODY_R); // 갈림길: 차선이 돌아 나감 · 막다른 끝: 몸만큼
      const lo = p[vertical ? 1 : 0] <= q[vertical ? 1 : 0] ? a : b, hi = lo === a ? b : a;
      const along = [NODES[lo][vertical ? 1 : 0] - ext(lo), NODES[hi][vertical ? 1 : 0] + ext(hi)], side = [p[vertical ? 0 : 1] - band, p[vertical ? 0 : 1] + band];
      return [`길 ${a}-${b}`, vertical ? [side[0], along[0], side[1], along[1]] : [along[0], side[0], along[1], side[1]]];
    }),
    ...Object.entries(REST).map(([n, [sx, sz]]) => [`쉬는 곳 ${n}`, [NODES[n][0] - sx - BODY_R, NODES[n][1] - sz - BODY_R, NODES[n][0] + sx + BODY_R, NODES[n][1] + sz + BODY_R]]),
  ];
  for (const [a, b] of ROADS) assert.ok(NODES[a][0] === NODES[b][0] || NODES[a][1] === NODES[b][1], `길 ${a}-${b} 는 축에 나란하다 (상자 판정이 정확)`);
  // 땅에 놓이는 것: 소품(벽 · 공중 · 물 위 · 지나가는 아치 제외), 가운데가 트인 꽃길(gap)은 두 조각으로
  const solids = [];
  for (const [id, p] of Object.entries(TOWN_PROPS)) {
    if (!p.foot || p.mount === 'wall' || p.mount === 'air' || p.walkThrough) continue;
    if (p.gap) {
      const half = (p.foot[0] - p.gap) / 2, off = p.gap / 2 + half / 2;
      for (const s of [-1, 1]) solids.push([id, footBox({ ...p, at: [p.at[0] + s * off, p.at[1]], foot: [half, p.foot[1]] })]);
    } else solids.push([id, footBox(p)]);
  }
  for (const [id, d] of Object.entries(TOWN_BASE)) solids.push([id, footBox(d)]);
  const hits = [];
  for (const [id, box] of solids) for (const [w, wb] of walk) if (overlap(box, wb)) hits.push(`${id} ↔ ${w}`);
  assert.deepEqual(hits, [], '동선에 걸림:\n' + hits.join('\n'));
  assert.equal(solids.length, 25 + 1 + 3, '땅 · 물 위 소품 25(꽃길은 두 조각) + 바닥 교체 3 을 모두 검사했다');
});
