// 마을 합격 기준 감사 — 땅 설계(data/town_design.js) → 굳힌 값(data/town_layout_gen.js)이 기준을 하나라도 어기면 실패한다.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tools/town_layout.test.mjs
// 기준(사용자 합격 기준 그대로):
//   ① 거대한 각진 녹색 구체 나무 전면 제거, 나무는 같은 땅 건물 높이 0.8~1.2배
//   ② 소품 흩뿌리기 금지: 땅마다 중심 1개 + 군집(2개 이상)
//   ③ 직사각형 색 패치 금지: 바닥 · 밭 · 연못 · 꽃밭은 둥근 덩어리(넓이/상자 ≤ 0.86)
//   ④ 곡선 길 · 광장
//   ⑤ 크기 위계 건물 > 나무 > 소품 > 꽃
//   ⑥ 같은 에셋 최대 3회(마을 전체 — 전체 화면 한 장에 다 보이므로 가장 엄격한 경우)
//   ⑦ 맨땅 땅 조각마다 15% 이하
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTownLayout, coverage, DESIGN, EMPTY_MAX } from '../www/js/data/town_design.js';
import { LAYOUT_ITEMS, MEADOWS } from '../www/js/data/town_layout_gen.js';
import { PLOTS, PAINT, TREE_STICKERS, TREE_GLBS, BANNED_TREES, PROP_AT, floorShape, fieldShape, pondShape, meadowShape } from '../www/js/data/town_plots.js';
import { mainRoadLine, southRoadLine, SPURS, NODES } from '../www/js/data/town.js';
import { ZONE_STAGES, TOWN_PROPS } from '../www/js/data/town_content.js';

const L = LAYOUT_ITEMS;
const area = (p) => Math.abs(p.reduce((s, [x, z], i) => { const [x2, z2] = p[(i + 1) % p.length]; return s + x * z2 - x2 * z; }, 0)) / 2;
const boxArea = (p) => { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)); };

test('굳힌 값 = 설계에서 다시 만든 값, 자리 못 찾은 멤버 0', () => {
  const { items, meadows, fail } = buildTownLayout();
  assert.deepEqual(fail, []);
  assert.equal(JSON.stringify(items.map(({ zone, kind, id, x, z }) => [zone, kind, id, x, z])), JSON.stringify(L.map(({ zone, kind, id, x, z }) => [zone, kind, id, x, z])), 'node tools/town_layout_build.mjs 로 다시 굳힌다');
  assert.equal(JSON.stringify(meadows), JSON.stringify(MEADOWS));
});

test('① 녹색 구체 나무 없음 · 나무는 허용 목록만', () => {
  for (const i of L) assert.ok(!BANNED_TREES.includes(i.id), `금지 나무 ${i.zone}/${i.id}`);
  for (const i of L.filter((q) => q.kind === 'tree')) assert.ok(TREE_STICKERS.includes(i.id) || TREE_GLBS.includes(i.id), `목록에 없는 나무 ${i.id}`);
});

test('① 나무 높이 = 같은 땅 가장 가까운 건물의 0.8~1.2배', () => {
  const bad = [];
  const all = L.filter((i) => i.kind === 'building' && !i.alt);
  const med = all.map((b) => b.h).sort((a, b) => a - b)[all.length >> 1];
  for (const t of L.filter((i) => i.kind === 'tree')) {
    const bs = all.filter((b) => b.zone === t.zone);
    const nb = bs.sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0];
    const ref = nb ? nb.h : med, k = t.h / ref;
    if (k < 0.8 - 1e-6 || k > 1.2 + 1e-6) bad.push(`${t.zone}/${t.id} ${t.h.toFixed(2)} ÷ ${nb ? nb.id : '중앙값'} ${ref.toFixed(2)} = ${k.toFixed(2)}`);
  }
  assert.deepEqual(bad, []);
});

test('② 땅마다 중심 1개 + 나머지는 모두 2개 이상 군집', () => {
  for (const zone of Object.keys(DESIGN)) {
    const mine = L.filter((i) => i.zone === zone);
    assert.equal(mine.filter((i) => i.center && !i.alt).length, 1, `${zone} 중심`);
    const loose = mine.filter((i) => !i.center && !i.fixed && i.cluster === undefined);
    assert.deepEqual(loose.map((i) => i.id), [], `${zone} 군집 밖 물체`);
    const n = {};
    for (const i of mine) if (i.cluster !== undefined) n[i.cluster] = (n[i.cluster] || 0) + 1;
    for (const [c, k] of Object.entries(n)) assert.ok(k >= 2, `${zone} 군집 ${c} 이 ${k}개`);
    // 군집 멤버는 기준점 가까이(흩뿌리기 금지): 기준점에서 6 이내
    DESIGN[zone].clusters.forEach((cl, ci) => {
      for (const i of mine.filter((q) => q.cluster === ci)) assert.ok(Math.hypot(i.x - cl.at[0], i.z - cl.at[1]) <= 6, `${zone} 군집 ${ci} ${i.id} 가 기준점에서 멀다`);
    });
  }
});

test('② 단계 소품은 전부 설계 자리에 선다(옛 자리 = 흩뿌리기)', () => {
  // 벽 · 지붕에 붙는 소품(mount 'wall')은 건물의 일부라 건물이 자리를 정한다
  const ids = Object.values(ZONE_STAGES).flatMap((z) => z.stages.flatMap((s) => s.props || [])).filter((id) => TOWN_PROPS[id]?.mount !== 'wall');
  const miss = ids.filter((id) => !PROP_AT[id]);
  assert.deepEqual(miss, []);
});

test('③ 직사각형 색 패치 없음: 바닥 · 밭 · 연못 · 꽃밭은 둥근 덩어리', () => {
  const shapes = [...PAINT.floors.map((f) => ['바닥 ' + f[1], floorShape(f)]), ...PAINT.wheat.map((f) => ['밀밭', fieldShape(f)]),
    ...PAINT.ponds.map((p) => ['연못', pondShape(p)]), ...PAINT.meadows.map((m) => ['꽃밭 ' + m[1], meadowShape(m)])];
  for (const [name, p] of shapes) assert.ok(area(p) / boxArea(p) <= 0.86, `${name} 이 네모에 가깝다 ${(area(p) / boxArea(p)).toFixed(2)}`);
});

test('④ 큰길 · 샛길은 곡선, 교차 광장은 원', () => {
  const zs = mainRoadLine().map((p) => p[1]), xs = southRoadLine().map((p) => p[0]);
  assert.ok(Math.max(...zs) - Math.min(...zs) >= 2, '큰길 물결');
  assert.ok(Math.max(...xs) - Math.min(...xs) >= 1.5, '남쪽 길 물결');
  const bent = SPURS.filter(([, n]) => NODES[`${n}_bend`]).length;
  assert.ok(bent >= SPURS.length - 2, `굽은 샛길 ${bent}/${SPURS.length}`);
});

test('⑤ 크기 위계: 건물 > 나무 > 소품(꽃은 바닥 그림)', () => {
  const bad = [];
  for (const zone of Object.keys(DESIGN)) {
    const mine = L.filter((i) => i.zone === zone);
    const trees = mine.filter((i) => i.kind === 'tree'), bld = mine.filter((i) => i.kind === 'building' && !i.alt);
    const tMin = Math.min(...trees.map((t) => t.h)), small = mine.filter((i) => i.kind === 'prop' || i.kind === 'glb' || i.kind === 'bb');
    if (trees.length) for (const p of small) if (p.h >= tMin) bad.push(`${zone}/${p.id} 높이 ${p.h.toFixed(2)} ≥ 나무 ${tMin.toFixed(2)}`);
    // 나무는 가장 가까운 건물보다 바닥(수관)이 좁다 — 건물 옆에서 나무가 더 커 보이지 않게
    for (const t of trees) {
      const nb = [...bld].sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0];
      if (nb && nb.r <= t.r) bad.push(`${zone}/${t.id} 수관 ${t.r.toFixed(2)} ≥ ${nb.id} 바닥 ${nb.r.toFixed(2)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('⑥ 같은 에셋 최대 3회(마을 전체 · 여러 그루 든 나무는 그루 수로 — 소나무 셋 GLB 1개 = 3)', async () => {
  const { TREES_IN } = await import('./town_audit.mjs');
  const n = {};
  for (const i of L) if (i.kind !== 'prop') n[i.id] = (n[i.id] || 0) + (TREES_IN[i.id] || 1);
  const over = Object.entries(n).filter(([, k]) => k > 3).map(([id, k]) => `${id}×${k}`);
  assert.deepEqual(over, []);
});

test('⑦ 맨땅 땅 조각마다 15% 이하', () => {
  const rows = [];
  for (const zone of Object.keys(PLOTS)) {
    const cells = coverage(zone), empty = cells.filter((c) => !c[2]).length / cells.length;
    rows.push(`${zone} ${(empty * 100).toFixed(1)}%`);
    assert.ok(empty <= EMPTY_MAX, `${zone} 맨땅 ${(empty * 100).toFixed(1)}%`);
  }
  console.log('  맨땅 ' + rows.join(' · '));
});

// ───────── 독립 실측(tools/town_audit.mjs): 설계 반지름 · coverage() 없이 실제로 그리는 자료(길 폭 · 그림 모양 · GLB/소품/건물 바닥)로 ─────────
test('⑥ 독립 실측: 같은 에셋 화면당 최대 3회(화면비 4 × 줌 6 단계 × 내 땅 끝까지 0.5 단위 간격 · 소나무 셋 = 3 · 쌍둥이 나무 = 2)', async () => {
  const { perScreenMax, openedState } = await import('./town_audit.mjs');
  assert.equal(perScreenMax(openedState(), { step: 2 }).max <= 3, true, '땅 전부 · 단계 0 에서도 3회 이하');
  const r = perScreenMax();
  assert.ok(r.views > 50000, `훑은 화면 ${r.views}`);
  const over = Object.entries(r.worst).filter(([, v]) => v.n > 3).map(([a, v]) => `${a} ${v.n}회 @ ${v.view}`);
  assert.deepEqual(over, []);
  console.log(`  화면당 같은 에셋 최대 ${r.max}회 (화면 ${r.views}개)`);
});

test('⑥-1 같은 종류 화면당 최대 3회(12-16 검수 ③: 분홍 나무 · 벤치 · 가로등 · 선물상자 … 를 에셋 id 가 아니라 눈에 보이는 종류로 센다) · 새 게임 · 단계 0 · 후반', async () => {
  const { perScreenMax, VISUAL_CLASS, startState, openedState, lateState } = await import('./town_audit.mjs');
  const by = (o) => VISUAL_CLASS(o.asset);
  for (const [name, St] of [['새 게임', startState()], ['땅 전부 · 단계 0', openedState()], ['후반', lateState()]]) {
    const r = perScreenMax(St, { step: 2, by });
    const over = Object.entries(r.worst).filter(([, v]) => v.n > 3).map(([a, v]) => `${a} ${v.n}회 @ ${v.view}`);
    assert.deepEqual(over, [], name);
    if (name === '후반') console.log('  화면당 같은 종류 ' + Object.entries(r.worst).map(([k, v]) => `${k} ${v.n}`).join(' · '));
  }
  assert.equal(VISUAL_CLASS('plaza_waffle_bench'), 'bench'); assert.equal(VISUAL_CLASS('hamlet_cat_lighthouse'), 'lighthouse'); assert.equal(VISUAL_CLASS('shops_jam_lamp'), 'lamp');
});

test('⑥-2 잠긴 땅 미리보기(12-17 검수 \'잠긴 땅이 넓은 빈 잔디\'): 잠긴 땅마다 첫 단계 건물 · 나무가 안개 너머로 서고, 그것까지 세도 같은 에셋 화면당 3회 이하', async () => {
  const A = await import('./town_audit.mjs');
  const { plotPreview, lockedPlots, PLOTS } = await import('../www/js/data/town_plots.js');
  const start = A.startState(), locked = lockedPlots(start.land.owned);
  assert.deepEqual(locked.sort(), Object.keys(PLOTS).filter((id) => !['bakery', 'front'].includes(id)).sort(), '새 게임: 빵집 · 문 앞 마당 말고는 다 잠김');
  const pv = plotPreview(locked, { shopLv: 1 });
  for (const z of locked) {
    const n = pv.glb.filter((e) => e[0] === z).length + pv.bb.filter((e) => e[0] === z).length;
    assert.ok(n >= 4, `${z}: 미리보기 물체 ${n}개(빈 안개 판이 되지 않게 4개 이상)`);
  }
  assert.ok([...pv.glb, ...pv.bb].every((e) => locked.includes(e[0])), '미리보기는 잠긴 땅 것만');
  assert.equal(plotPreview([], {}).glb.length, 0, '땅을 다 사면 미리보기 없음');
  // 미리보기는 그 땅을 지금 샀을 때와 같은 것 — 사고 나서 땅 설계 건물 · 나무가 갑자기 바뀌지 않는다(새 게임 · 후반 진행 값 둘 다)
  const key = (o) => `${o.asset}@${o.x},${o.z}`, all = Object.keys(PLOTS);
  for (const [name, S] of [['새 게임', start], ['후반 진행 · 앞쪽 땅만', { ...A.lateState(), land: { owned: ['bakery', 'front', 'farm'] } }]]) {
    const pvKeys = A.townObjects(S, A.READY, {}, { preview: true }).filter((o) => o.preview && o.kind !== 'prop').map(key).sort();
    const bought = { ...S, land: { owned: all } }, lockedNow = lockedPlots(S.land.owned);
    const zoneOf = (o) => Object.entries(PLOTS).find(([, [x0, z0, x1, z1]]) => o.x >= x0 && o.x < x1 && o.z >= z0 && o.z < z1)?.[0];
    const boughtKeys = A.townObjects(bought).filter((o) => ['glb', 'tree', 'bb'].includes(o.kind) && lockedNow.includes(zoneOf(o))).map(key).sort();
    // 바닥 교체 건물(마을 분수 · 우유 가게, TOWN_BASE)은 미리보기에 없다 → 그 자리는 대체 건물(정원 분수 · 우유 키오스크)이 지킨다(사면 더 큰 건물로 바뀔 뿐)
    const standIn = (k) => /^hamlet_(garden_fountain|milk_kiosk)@/.test(k);
    assert.deepEqual(pvKeys.filter((k) => !standIn(k)), boughtKeys.filter((k) => !standIn(k)), `${name}: 미리보기 = 그 땅을 지금 샀을 때 땅 설계 물체`);
  }
  // 같은 에셋 화면당: 새 게임 + 미리보기, 반쯤 연 마을(앞쪽 땅만 · 후반 단계) + 미리보기
  const half = { ...A.lateState(), land: { owned: ['bakery', 'front', 'farm', 'lot', 'plaza'] } };
  for (const [name, S] of [['새 게임 + 미리보기', start], ['앞쪽 땅만 후반 + 미리보기', half]]) {
    const r = A.perScreenMax(S, { step: 2, preview: true });
    const over = Object.entries(r.worst).filter(([, v]) => v.n > 3).map(([a, v]) => `${a} ${v.n}회 @ ${v.view}`);
    assert.deepEqual(over, [], name);
    console.log(`  ${name}: 화면당 같은 에셋 최대 ${r.max}회 (화면 ${r.views}개)`);
  }
});

test('⑥-3 잠긴 땅 · 공원 풍성도(12-16 검수 \'잠긴 땅 · 공원 빈 잔디\'): 안개 너머로 보이는 잠긴 땅도 맨땅 · 빈 잔디 ≤15%, 공원은 단계 0 부터 군집이 빈 꽃밭 띠를 채운다', async () => {
  const A = await import('./town_audit.mjs');
  // 예전 감사는 안 산 땅을 '구름에 덮였다'며 건너뛰었다 — 지금은 안개 너머 미리보기(d50ed9d)로 보이므로 미리보기 물체 · 잠긴 땅 샛길까지 세어 잰다
  const states = [['새 게임', A.startState()], ['앞쪽 땅만 후반', { ...A.lateState(), land: { owned: ['bakery', 'front', 'farm', 'lot', 'plaza'] } }]];
  for (const [name, S] of states) {
    const bare = A.bareByPlot(S, 0.25, {}, { locked: true }), lawn = A.openLawn(S, 1.5, 0.5, { locked: true });
    const locked = Object.entries(bare).filter(([, v]) => v.locked);
    assert.ok(locked.length > 0, `${name}: 잠긴 땅이 있다`);
    for (const [z, v] of locked) {
      assert.ok(v.pct <= 15, `${name} 잠긴 ${z} 맨땅 ${v.pct.toFixed(1)}%`);
      assert.ok(lawn[z].pct <= 15, `${name} 잠긴 ${z} 빈 잔디 ${lawn[z].pct.toFixed(1)}%`);
    }
    console.log(`  ${name} 잠긴 땅 맨땅 · 빈 잔디: ${locked.map(([z, v]) => `${z} ${v.pct.toFixed(1)} · ${lawn[z].pct.toFixed(1)}`).join(' / ')}`);
  }
  // 꽃밭 그림을 빼고 잰 빈 잔디(물체 · 길 · 바닥 · 밭 · 연못에서 1.5 넘게 먼 곳): 섬 전체에 꽃 점이 깔려 꽃밭만 있는 곳은 화면에서 빈 잔디로 읽힌다
  // 공원은 12-16 전 새 게임 44.7% · 후반 19.2% 였다 → 단계 0 부터 서는 2D 군집 넷(연못 왼쪽 띠 · 오른쪽 · 위 · 아래)으로 그 절반 아래
  const strict = (S) => A.openLawn(S, 1.5, 0.5, { locked: true, meadow: false }).park.pct;
  assert.ok(strict(A.startState()) <= 30, `새 게임 공원(잠김) 꽃밭 빼고 빈 잔디 ${strict(A.startState()).toFixed(1)}% ≤ 30`);
  assert.ok(strict(A.lateState()) <= 10, `후반 공원 꽃밭 빼고 빈 잔디 ${strict(A.lateState()).toFixed(1)}% ≤ 10`);
});

test('⑦ 독립 실측: 맨땅 땅 조각마다 15% 이하(0.25 칸 · 실제 바닥 · 새 게임 · 땅 전부 단계 0 · 후반)', async () => {
  const { bareByPlot, lateState, openedState, startState } = await import('./town_audit.mjs');
  for (const [name, S] of [['새 게임', startState()], ['단계 0', openedState()], ['후반', lateState()]]) {
    const r = bareByPlot(S);
    assert.deepEqual(Object.keys(r).sort(), [...S.land.owned].sort(), `${name}: 내 땅만 잰다`);
    for (const [z, v] of Object.entries(r)) assert.ok(v.pct <= 15, `${name} ${z} 맨땅 ${v.pct.toFixed(1)}%`);
    console.log(`  맨땅(실측 · ${name}) ` + Object.entries(r).map(([z, v]) => `${z} ${v.pct.toFixed(1)}%`).join(' · '));
  }
});

test('⑦ 독립 실측: 길가 띠(땅 조각 사이) 맨땅 15% 이하 · 넓은 빈 잔디(물체 1.5 밖 · 그림 밖) 땅마다 15% 이하', async () => {
  const { bareRoadside, openLawn, lateState, openedState, startState } = await import('./town_audit.mjs');
  for (const [name, S] of [['새 게임', startState()], ['단계 0', openedState()], ['후반', lateState()]]) {
    const rs = bareRoadside(S);
    assert.ok(rs.pct <= 15, `${name} 길가 띠 맨땅 ${rs.pct.toFixed(1)}%`);
    const ol = openLawn(S);
    for (const [z, v] of Object.entries(ol)) assert.ok(v.pct <= 15, `${name} ${z} 넓은 빈 잔디 ${v.pct.toFixed(1)}%`);
    console.log(`  길가 띠 맨땅(${name}) ${rs.pct.toFixed(1)}% · 빈 잔디 ` + Object.entries(ol).map(([z, v]) => `${z} ${v.pct.toFixed(1)}%`).join(' · '));
  }
});

test('② 독립 실측: 단독 소품 0(가장 가까운 물체 · 연못 · 바닥 · 밭과 틈 1.0 이하, 새 게임 · 단계 0 · 후반)', async () => {
  const { loneProps, lateState, openedState, startState } = await import('./town_audit.mjs');
  for (const [name, S] of [['새 게임', startState()], ['단계 0', openedState()], ['후반', lateState()]]) {
    const lp = loneProps(S);
    assert.deepEqual(lp.map((q) => `${q.asset}(${q.x}, ${q.z}) 틈 ${q.gap.toFixed(2)}`), [], `${name} 단독 소품`);
  }
});

test('② 독립 실측: 실제로 그리는 것만 세도 군집마다 2개 이상 · 땅마다 중심이 선다(새 게임 · 땅 전부 단계 0 · 후반)', async () => {
  // 12-15 재설계부터 GLB 없는 소품 · 건물은 그리지 않는다 → 설계상 군집이어도 화면엔 하나만 남으면 흩뿌리기, 중심이 빠지면 빈 바닥
  const { visibleClusters, lateState, openedState, startState } = await import('./town_audit.mjs');
  for (const [name, S] of [['새 게임', startState()], ['땅 전부 · 구역 단계 0', openedState()], ['후반', lateState()]]) {
    const v = visibleClusters(S, L);
    for (const [k, c] of Object.entries(v.clusters)) {
      assert.ok(c.shown.length >= 2, `${name} ${k}: 보이는 멤버 [${c.shown}] (안 보임 [${c.hidden}])`);
      assert.ok(c.gap <= 1.0, `${name} ${k}: 보이는 멤버 사이 틈 ${c.gap.toFixed(2)} > 1.0 (흩어져 보인다) [${c.shown}]`);
    }
    for (const z of S.land.owned) assert.ok(v.center[z] >= 1, `${name} ${z}: 중심이 화면에 없다`);
  }
});

test('바닥 교체 건물 GLB 가 없으면 대체 건물(우유 키오스크 · 정원 분수)이 남는다', async () => {
  const { plotGLBState } = await import('../www/js/data/town_plots.js');
  const ids = (st) => plotGLBState(['shops', 'plaza'], { shopLv: 5, plazaStage: 2, shopsStage: 2, ...st }).map((e) => e[1]);
  assert.ok(ids({ milkShop: false, fountain: false }).includes('hamlet_milk_kiosk'), '우유 가게 GLB 없음 → 키오스크');
  assert.ok(ids({ milkShop: false, fountain: false }).includes('hamlet_garden_fountain'), '분수 GLB 없음 → 정원 분수');
  assert.ok(!ids({ milkShop: true, fountain: true }).includes('hamlet_milk_kiosk'), '우유 가게가 서면 키오스크는 치운다');
  assert.ok(!ids({ milkShop: true, fountain: true }).includes('hamlet_garden_fountain'), '분수가 서면 정원 분수는 치운다');
  assert.ok(!ids({}).includes('hamlet_milk_kiosk'), '정보가 없으면 예전처럼 단계만 본다');
});

test('② 독립 실측: 구역 단계마다(0 ~ 마지막) 군집은 보이는 멤버 2개 이상 · 틈 1.0 이하, 자리 지킴이(before:N)는 마지막 단계 전에 물러난다', async () => {
  const { visibleClusters, lateState, READY, bareByPlot } = await import('./town_audit.mjs');
  const { PLOT_GLB } = await import('../www/js/data/town_plots.js');
  const S = lateState();
  let worstBare = 0;
  for (const zone of Object.keys(DESIGN)) {
    const max = ZONE_STAGES[zone].stages.length - 1;
    for (let k = 0; k <= max; k++) {
      const v = visibleClusters(S, L, READY, { [zone]: k });
      for (const [key, c] of Object.entries(v.clusters)) {
        if (!key.startsWith(zone + '#')) continue;
        assert.ok(c.shown.length >= 2, `${key} 단계 ${k}: 보이는 멤버 [${c.shown}]`);
        assert.ok(c.gap <= 1.0, `${key} 단계 ${k}: 틈 ${c.gap.toFixed(2)} [${c.shown}]`);
      }
      assert.ok(v.center[zone] >= 1, `${zone} 단계 ${k}: 중심 없음`);
      const bare = bareByPlot(S, 0.5, { [zone]: k })[zone].pct; // 자리 지킴이가 물러나도 맨땅 15% 이하
      assert.ok(bare <= 15, `${zone} 단계 ${k}: 맨땅 ${bare.toFixed(1)}%`);
      worstBare = Math.max(worstBare, bare);
    }
  }
  for (const [zone, id, , , , , cond] of PLOT_GLB.filter((e) => e[6]?.startsWith('before:'))) {
    const n = +cond.slice(7);
    assert.ok(n >= 1 && n <= ZONE_STAGES[zone].stages.length - 1, `${zone}/${id} ${cond}: 마지막 단계 ${ZONE_STAGES[zone].stages.length - 1} 안`);
  }
  console.log(`  단계마다 맨땅 최대 ${worstBare.toFixed(1)}% (0.5 칸)`);
});

test('라이벌 엔딩 뒤(이웃 마롱): 가판이 늘 서도 합격 기준 그대로 — 맨땅 · 길가 · 빈 잔디 ≤15% · 단독 소품 0 · 군집 2개 이상 · 같은 에셋 화면당 ≤3', async () => {
  const A = await import('./town_audit.mjs');
  for (const [name, S] of A.neighborStates()) {
    assert.ok(A.townObjects(S).some((o) => o.asset === 'hamlet_bread_stall' && Math.abs(o.x + 0.91) < 0.01), `${name}: 가판이 선다`);
    for (const [z, v] of Object.entries(A.bareByPlot(S))) assert.ok(v.pct <= 15, `${name} ${z} 맨땅 ${v.pct.toFixed(1)}%`);
    assert.ok(A.bareRoadside(S).pct <= 15, `${name} 길가 띠`);
    for (const [z, v] of Object.entries(A.openLawn(S))) assert.ok(v.pct <= 15, `${name} ${z} 빈 잔디 ${v.pct.toFixed(1)}%`);
    assert.deepEqual(A.loneProps(S).map((q) => q.asset), [], `${name} 단독 소품`);
    const v = A.visibleClusters(S, L);
    for (const [k, c] of Object.entries(v.clusters)) assert.ok(c.shown.length >= 2 && c.gap <= 1.0, `${name} ${k}`);
    const r = A.perScreenMax(S, { step: 2 });
    assert.ok(r.max <= 3, `${name}: 같은 에셋 화면당 ${r.max}회`);
    console.log(`  ${name}: 화면당 같은 에셋 최대 ${r.max}회 · 맨땅 최대 ${Math.max(...Object.values(A.bareByPlot(S)).map((x) => x.pct)).toFixed(1)}%`);
  }
});
