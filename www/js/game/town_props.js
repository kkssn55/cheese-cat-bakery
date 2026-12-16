// 마을 구역 소품(건물 장식 · 놀이기구 · 노점 …)을 three.js 로 만든다. 어떤 소품이 어디에 놓이는지는 data/town_content.js.
//
// - 3D 슬롯: www/assets/models/town.json 의 ready 에 적은 소품만 www/assets/models/town_<id>.glb 를 읽는다.
//   GLB 는 소품 자리(foot · h, 벽 · 공중 소품은 fit · h)에 맞춰 줄이고 바닥 가운데를 맞춘다. 벽 · 공중 소품은 그 높이(y, 예: 지붕 용마루 6.3)에
//   바닥을 올린다. 없거나 못 읽으면 그 소품만 코드 도형으로 그린다.
//   rejected(탈락) · recheck(예전 판 탈락 → 재생성본 검수 통과 기록 전)인 슬롯은 ready 에 있어도 읽지 않는다(townIntakeBlock).
//   못 읽은 이유는 모아서 콘솔 경고 한 줄(`[마을 소품] …`). 가짜 GLB 는 넣지 않는다(docs/3D_PROPS.md "마을 구역 소품").
// - 코드 도형은 마을 화면(ui/town.js)의 기본 건물과 같은 말투: 납작한 램버트 재질 · 파스텔 · 단순한 상자/원기둥/공.
// - 모든 소품은 자기 자리(at)를 원점으로, 앞(+Z, 큰길 쪽)을 보고 만든다. rot 은 y 축 회전.
import { TOWN_PROPS, TOWN_BASE, TOWN_SHAPES, TOWN_GROUND_GLB, TOWN_HAMLET_GLB, townPropFile } from '../data/town_content.js';
import { buildTownLODs, disposeTownLODs } from './town_lod.js';

export const TOWN_MANIFEST = 'town.json';
export const TOWN_WARN = '[마을 소품]';

/**
 * 재질 · 도형 꾸러미. dispose() 로 한꺼번에 푼다.
 * shared.mat 을 주면 그 재질 함수(마을 화면의 kit.mat)를 같이 써서 같은 색은 같은 재질 → 마을의 정적 메시 합치기에서
 * 기본 건물과 한 덩어리로 그려진다(draw call 이 소품 수만큼 늘지 않는다). 그 재질은 주인이 푼다.
 */
export function townPropKit(THREE, shared = {}) {
  const mats = new Map(), geos = {};
  const mat = shared.mat || ((color, extra) => {
    const key = color + (extra ? JSON.stringify(extra) : '');
    if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra }));
    return mats.get(key);
  });
  const G = (name, make) => (geos[name] ||= make());
  return {
    mat,
    box: () => G('box', () => new THREE.BoxGeometry(1, 1, 1)),
    cyl: () => G('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 14)),
    cone: () => G('cone', () => new THREE.ConeGeometry(1, 1, 10)),
    ball: () => G('ball', () => new THREE.IcosahedronGeometry(1, 1)),
    torus: () => G('torus', () => new THREE.TorusGeometry(1, 0.12, 6, 18, Math.PI)),
    dispose() { mats.forEach((m) => m.dispose()); Object.values(geos).forEach((g) => g.dispose()); },
  };
}

// ───────── 코드 도형 소품 ─────────
const WOOD = '#c98a54', WOOD_D = '#8a6a52', CREAM = '#fffaf0', LEAF = '#8fd06e', POT = '#d8835a';
const BLOOM = ['#ff8fa3', '#ffd36a', '#b49af0', '#ffb07a'];
/** 실물 비율 그대로 k 배로 줄인 도형 함수 — 자리 상자에 맞춰 소품을 통째로 줄일 때(바닥 가운데 기준) */
const shrink = (P, k) => ({ ...P,
  block: (x, z, w, d, h, c, y = 0, rot) => P.block(x * k, z * k, w * k, d * k, h * k, c, y * k, rot),
  post: (x, z, h, c, r = 0.06, y = 0) => P.post(x * k, z * k, h * k, c, r * k, y * k),
  ball: (x, y, z, r, c, extra) => P.ball(x * k, y * k, z * k, r * k, c, extra),
  add: (geo, c, [x, y, z], [sx, sy, sz], rot, extra) => P.add(geo, c, [x * k, y * k, z * k], [sx * k, sy * k, sz * k], rot, extra),
});

function maker(THREE, kit, root) {
  const add = (geo, color, [x, y, z], [sx, sy, sz], rot, extra) => {
    const m = new THREE.Mesh(geo, kit.mat(color, extra));
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    if (rot) m.rotation.set(...rot);
    root.add(m);
    return m;
  };
  return {
    add,
    /** 바닥 중앙 (x, z), 아래 높이 y 부터 hgt 만큼 */
    block: (x, z, w, d, hgt, color, y = 0, rot) => add(kit.box(), color, [x, y + hgt / 2, z], [w, hgt, d], rot),
    post: (x, z, hgt, color = WOOD_D, r = 0.06, y = 0) => add(kit.cyl(), color, [x, y + hgt / 2, z], [r, hgt, r]),
    ball: (x, y, z, r, color, extra) => add(kit.ball(), color, [x, y, z], [r, r * 0.92, r], null, extra),
    flowers: (x, z, w, d, y, n = 6) => {
      for (let i = 0; i < n; i++) {
        const u = n > 1 ? i / (n - 1) - 0.5 : 0;
        add(kit.ball(), BLOOM[i % BLOOM.length], [x + u * w, y + 0.12, z + ((i % 2) - 0.5) * d * 0.5], [0.17, 0.15, 0.17]);
      }
    },
    bulbs: (x0, x1, z, y, sag, n) => {
      for (let i = 0; i <= n; i++) {
        const u = i / n, x = x0 + (x1 - x0) * u, yy = y - sag * 4 * u * (1 - u);
        add(kit.ball(), BLOOM[i % BLOOM.length], [x, yy, z], [0.09, 0.11, 0.09], null, { emissive: 0x6b5a20 });
      }
      const len = Math.abs(x1 - x0);
      add(kit.box(), WOOD_D, [(x0 + x1) / 2, y - sag * 0.6, z], [len, 0.02, 0.02]);
    },
  };
}

/** 소품 id → (THREE, kit, root, P) 로 도형을 붙이는 함수. 치수는 TOWN_PROPS 의 foot · h 와 맞춘다 */
const RECIPES = {
  // 베이커리 벽 · 지붕: 원점 = 문 앞 벽(z = -6.1), 지붕은 용마루 가운데
  bakery_lamps: (P) => { for (const s of [-1, 1]) { P.block(s * 1.25, -0.05, 0.12, 0.3, 0.08, WOOD_D, 2.45); P.ball(s * 1.25, 2.2, 0.12, 0.2, '#fff1b8', { emissive: 0x806020 }); P.block(s * 1.25, 0.12, 0.26, 0.26, 0.06, WOOD_D, 2.42); } },
  bakery_flowerbox: (P) => { for (const s of [-1, 1]) { P.block(s * 3, 0.1, 2.0, 0.35, 0.25, WOOD, 0.55); P.flowers(s * 3, 0.1, 1.7, 0.3, 0.8, 6); } },
  bakery_roof_bread: (P) => {
    P.post(-0.5, 0, 0.5, WOOD_D, 0.06, 6.3); P.post(0.5, 0, 0.5, WOOD_D, 0.06, 6.3);
    P.add(P.kitBall, '#e9a95a', [0, 7.15, 0], [0.85, 0.45, 0.42]);
    for (const x of [-0.4, 0, 0.4]) P.block(x, 0.38, 0.08, 0.06, 0.32, '#c27a3a', 7.25, [0, 0, 0.35]);
  },
  // 문 앞 마당
  // 정원 풍경 4차: 고양이 발바닥 화단(1.2 × 0.93) — 돌 테두리 · 흙 위 발가락 넷 · 발바닥 풀 방석, 앞쪽에 꽃
  front_flowerbed: (P) => { P.block(0, 0, 1.2, 0.9, 0.22, '#c99a6b'); P.block(0, 0, 1.0, 0.72, 0.26, '#8a5a3a'); for (const x of [-0.36, -0.12, 0.12, 0.36]) P.ball(x, 0.3, -0.26, 0.22, LEAF); P.ball(0, 0.32, 0.1, 0.45, LEAF); P.flowers(0, 0.3, 1.0, 0.2, 0.26, 6); },
  bakery_cheese_bench: (P) => { // 치즈 벤치: 두툼한 치즈 좌판 + 둥근 치즈 등받이(구멍 무늬) + 짧은 다리 (가게 4단계, 문 밖 테라스)
    for (const x of [-0.55, 0.55]) for (const z of [-0.2, 0.25]) P.add(P.kitCyl, '#e0a948', [x, 0.2, z], [0.13, 0.4, 0.13]);
    P.block(0, 0.02, 1.5, 0.78, 0.2, '#f2c14e', 0.38);
    P.block(0, -0.36, 1.4, 0.16, 0.55, '#f2c14e', 0.55);
    for (const [x, y, r] of [[-0.42, 0.88, 0.07], [0.05, 0.95, 0.05], [0.4, 0.82, 0.06], [-0.12, 0.72, 0.045]]) P.ball(x, y, -0.27, r, '#d99a2b');
  },
  front_bench: (P) => { P.block(0, 0, 1.4, 0.5, 0.08, WOOD, 0.36); P.block(0, -0.24, 1.4, 0.1, 0.4, WOOD, 0.43); for (const x of [-0.6, 0.6]) P.block(x, 0, 0.1, 0.46, 0.36, WOOD_D); },
  front_bread_bench: (P) => { // 빵 모양 벤치: 등받이 = 식빵 세 조각(크림 속살 + 갈색 껍질 둥근 머리) + 초콜릿색 방석 + 짧은 다리 넷, 글자 없음 — 실물 GLB 처럼 1.2 × 0.71 · 0.92 안
    for (const x of [-0.46, 0.46]) for (const z of [-0.2, 0.22]) P.post(x, z, 0.24, '#5a3a2a', 0.05);
    P.block(0, 0.06, 1.18, 0.58, 0.14, '#6b4430', 0.22);
    for (const x of [-0.39, 0, 0.39]) { P.block(x, -0.24, 0.37, 0.2, 0.36, '#f0c27a', 0.34); P.add(P.kitBall, '#b8743a', [x, 0.72, -0.24], [0.19, 0.18, 0.1]); }
  },
  front_streetlamp: (P) => {
    P.block(0, 0, 0.36, 0.36, 0.14, WOOD_D); P.post(0, 0, 2.3, '#5d5d6b', 0.06, 0.14);
    P.ball(0, 2.34, 0, 0.2, '#fff1b8', { emissive: 0x6b5a20 }); P.block(0, 0, 0.36, 0.36, 0.06, '#5d5d6b', 2.5); // 둥근 등 + 작은 갓
  },
  front_arch: (P) => { // 기둥 안쪽 3.6 (gap): 손님 · 수레가 기둥에 안 닿고 지나간다. 아치는 납작한 반원(머리 위 1.8~2.9)
    const X = 1.975;
    for (const s of [-1, 1]) { P.post(s * X, 0, 1.8, CREAM, 0.08); P.block(s * X, 0, 0.35, 0.35, 0.18, '#e2a46c'); }
    P.add(P.kitTorus, CREAM, [0, 1.8, 0], [X, 1.0, 1.4]);
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; P.ball(Math.cos(a) * X, 1.8 + Math.sin(a) * 1.0, 0, 0.16, i % 2 ? LEAF : BLOOM[i % 4]); }
  },
  // 확장 예정지
  lot_mailbox: (P) => { P.post(0, 0, 0.8, WOOD_D, 0.06); P.block(0, 0, 0.7, 0.5, 0.45, '#e8885a', 0.75); P.block(0, 0.26, 0.4, 0.02, 0.06, CREAM, 0.95); },
  lot_delivery_bike: (P) => {
    for (const x of [-0.5, 0.5]) P.add(P.kitCyl, '#5d5d6b', [x, 0.3, 0], [0.3, 0.06, 0.3], [Math.PI / 2, 0, 0]);
    P.block(0, 0, 1.0, 0.08, 0.08, '#6fa7d9', 0.45, [0, 0, 0.15]); P.post(0.45, 0, 0.5, '#6fa7d9', 0.04, 0.4);
    P.block(-0.55, 0, 0.5, 0.45, 0.35, '#ffd36a', 0.55); P.block(0.45, 0, 0.08, 0.5, 0.05, '#5d5d6b', 0.95);
  },
  lot_cafe_sign: (P) => { // 고양이 귀 카페 간판(벽, 1.8~2.8 높이): 위 나무 가로대 + 고리 둘 + 둥근 나무 판(크림 얼굴, 글자 없음) + 귀 둘 + 아래 빵 · 찻잔 장식 — 실물 GLB 처럼 0.9 × 0.26 · 1.0 안
    P.block(0, -0.06, 0.9, 0.1, 0.1, WOOD_D, 2.68);
    for (const x of [-0.25, 0.25]) P.block(x, -0.04, 0.03, 0.03, 0.14, WOOD_D, 2.54);
    P.add(P.kitCyl, WOOD, [0, 2.2, 0], [0.36, 0.08, 0.36], [Math.PI / 2, 0, 0]); P.add(P.kitCyl, '#f3e6d0', [0, 2.2, 0.045], [0.29, 0.02, 0.29], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) P.add(P.kitCone, WOOD, [s * 0.24, 2.55, 0], [0.1, 0.16, 0.05]);
    P.ball(-0.13, 1.92, 0.07, 0.05, '#e8885a'); P.ball(0, 1.91, 0.07, 0.06, '#e8a24a'); P.ball(0.13, 1.92, 0.07, 0.045, '#6fc7d9');
  },
  // 정원 풍경 4차: 토분 셋(큰 화분 뒤 · 작은 화분 둘 앞, 1.2 × 1.04)
  lot_planters: (P) => { P.add(P.kitCyl, POT, [0, 0.2, -0.2], [0.42, 0.4, 0.42]); P.ball(0, 0.5, -0.2, 0.36, LEAF); for (const x of [-0.34, 0.34]) { P.add(P.kitCyl, POT, [x, 0.15, 0.25], [0.3, 0.3, 0.3]); P.ball(x, 0.38, 0.25, 0.26, LEAF); } },
  // 분수 광장
  // 가운데 3.6 은 비운다: 광장 길 · 손님이 쉬는 자리 (tools/town_content.test.mjs 동선 겹침 0)
  plaza_flowerbeds: (P) => { for (const s of [-1, 1]) { const x = s * 3.15; P.block(x, 0, 2.7, 0.8, 0.18, '#e2d2b6'); P.block(x, 0, 2.5, 0.6, 0.22, '#8a5a3a'); P.flowers(x, 0, 2.2, 0.5, 0.25, 7); } },
  plaza_balloon_cart: (P) => {
    P.block(0, 0, 1.1, 0.7, 0.45, '#f59a8a', 0.3); P.block(0, 0, 1.2, 0.8, 0.06, CREAM, 0.75);
    for (const x of [-0.4, 0.4]) P.add(P.kitCyl, '#5d5d6b', [x, 0.18, 0.36], [0.18, 0.05, 0.18], [Math.PI / 2, 0, 0]);
    P.post(0, -0.1, 1.2, WOOD_D, 0.03, 0.8);
    [['#ff8fa3', -0.3, 2.2], ['#ffd36a', 0.05, 2.42], ['#b49af0', 0.36, 2.18], ['#8fd4f2', 0.0, 1.98]].forEach(([c, x, y]) => P.ball(x, y, -0.1, 0.22, c));
  },
  plaza_notice_board: (P) => { // 고양이 귀 마을 게시판: 나무 다리 둘 + 나무 틀 + 빈 종이(글자 없음) + 발바닥 핀 셋 + 위 가로대 · 고양이 귀 둘 + 왼쪽 작은 등 — 실물 GLB 처럼 1.58 × 0.41 · 1.7 안
    for (const x of [-0.55, 0.55]) P.post(x, 0, 0.75, '#a0663e', 0.06);
    P.block(0, 0, 1.4, 0.16, 0.85, '#b8743a', 0.65); P.block(0, 0.06, 1.12, 0.06, 0.6, '#f3e3c3', 0.77); P.block(0, 0.06, 1.4, 0.18, 0.06, '#a0663e', 0.62);
    for (const x of [-0.4, 0, 0.4]) P.ball(x, 1.3, 0.1, 0.035, '#e8885a');
    P.block(0, 0, 1.5, 0.2, 0.1, '#a0663e', 1.48);
    for (const s of [-1, 1]) { P.add(P.kitCone, '#a0663e', [s * 0.6, 1.64, 0], [0.12, 0.12, 0.08]); P.add(P.kitCone, '#f2a0a8', [s * 0.6, 1.63, 0.05], [0.07, 0.08, 0.03]); }
    P.ball(-0.72, 1.12, 0.12, 0.06, '#fff1b8', { emissive: 0x6b5a20 });
  },
  plaza_flower_clock: (P) => {
    P.add(P.kitCyl, '#e2d2b6', [0, 0.08, 0], [0.8, 0.16, 0.8]); P.add(P.kitCyl, '#8fd06e', [0, 0.18, 0], [0.7, 0.06, 0.7]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; P.ball(Math.cos(a) * 0.58, 0.26, Math.sin(a) * 0.58, 0.09, BLOOM[i % 4]); }
    P.block(0, -0.18, 0.06, 0.36, 0.05, '#7a4e36', 0.3); P.block(0.12, 0, 0.26, 0.05, 0.05, '#7a4e36', 0.3);
  },
  plaza_donut_parasol: (P) => { // 도넛 파라솔 카페 테이블: 둥근 받침 + 나무 기둥 · 회색 고리 + 둥근 탁자(분홍 찻주전자 · 잔) + 나무 의자 셋 + 분홍 도넛 파라솔(가운데 갈색 마개 · 주황 스프링클) — 실물 GLB 처럼 1.84 × 1.91 · 2.0 안
    P.add(P.kitCyl, WOOD, [0, 0.05, 0], [0.32, 0.06, 0.32]); P.post(0, 0, 1.78, WOOD, 0.05, 0.05); P.add(P.kitCyl, '#b9b4ad', [0, 0.11, 0], [0.08, 0.04, 0.08]);
    P.add(P.kitCyl, WOOD, [0, 0.62, 0], [0.42, 0.05, 0.42]); P.ball(-0.18, 0.72, 0.1, 0.09, '#f06aa0'); P.add(P.kitCyl, '#f06aa0', [0.2, 0.71, 0.08], [0.06, 0.08, 0.06]);
    for (const a of [0.6, 2.7, 4.6]) { const x = Math.cos(a) * 0.66, z = Math.sin(a) * 0.66; P.add(P.kitCyl, WOOD, [x, 0.38, z], [0.15, 0.05, 0.15]); for (const s of [-1, 1]) P.post(x + s * 0.08, z, 0.36, WOOD_D, 0.025); }
    P.add(P.kitBall, '#f06aa0', [0, 1.79, 0], [0.9, 0.19, 0.93]); P.add(P.kitBall, '#a8693f', [0, 1.94, 0], [0.18, 0.05, 0.18]);
    for (const [x, z] of [[-0.5, 0.3], [0.45, -0.35], [0.2, 0.55], [-0.3, -0.5], [0.62, 0.2]]) P.block(x, z, 0.12, 0.05, 0.04, '#f2a03a', 1.92);
  },
  // 상점가
  shops_fruit_stall: (P) => {
    P.block(0, 0, 1.8, 0.9, 0.7, WOOD); for (const x of [-0.85, 0.85]) P.post(x, -0.35, 1.8, WOOD_D, 0.05);
    for (let k = 0; k < 4; k++) P.block(-0.68 + k * 0.45, -0.05, 0.45, 1.05, 0.08, k % 2 ? CREAM : '#8fbf5a', 1.75, [0.25, 0, 0]);
    for (let i = 0; i < 6; i++) P.ball(-0.6 + i * 0.24, 0.78, 0.1, 0.11, ['#f2735c', '#ffb07a', '#ffd36a'][i % 3]);
  },
  shops_bread_stand: (P) => {
    P.block(0, 0, 1.3, 0.7, 0.75, WOOD); for (const x of [-0.6, 0.6]) P.post(x, -0.3, 1.7, WOOD_D, 0.05);
    for (let k = 0; k < 3; k++) P.block(-0.43 + k * 0.43, 0, 0.43, 0.75, 0.08, k % 2 ? CREAM : '#f2b84b', 1.6, [0.25, 0, 0]); // 줄무늬 차양
    for (let i = 0; i < 5; i++) P.ball(-0.48 + i * 0.24, 0.82, 0.08, 0.12, ['#e8b46a', '#c98a54', '#f2d08a'][i % 3]); // 빵 (둥근 덩어리)
  },
  shops_flower_cart: (P) => {
    P.block(0, 0, 1.4, 0.7, 0.4, '#8fd4f2', 0.35); for (const x of [-0.45, 0.45]) P.add(P.kitCyl, '#5d5d6b', [x, 0.2, 0.36], [0.2, 0.05, 0.2], [Math.PI / 2, 0, 0]);
    P.block(0.8, 0, 0.4, 0.06, 0.06, WOOD_D, 0.65); P.flowers(0, 0, 1.2, 0.5, 0.75, 8); P.flowers(0, 0, 0.9, 0.3, 0.95, 5);
  },
  shops_jam_stand: (P) => { // 나무 가판 + 잼 병(둥근 병 · 크림 뚜껑) + 빨강/크림 차양
    P.block(0, 0, 1.5, 0.8, 0.75, WOOD); for (const x of [-0.7, 0.7]) P.post(x, -0.33, 1.8, WOOD_D, 0.05);
    for (let k = 0; k < 4; k++) P.block(-0.56 + k * 0.375, 0, 0.375, 0.85, 0.08, k % 2 ? CREAM : '#e8706a', 1.72, [0.25, 0, 0]);
    for (let i = 0; i < 5; i++) { const x = -0.52 + i * 0.26; P.add(P.kitCyl, ['#d9534f', '#f2a03d', '#9b6bc9'][i % 3], [x, 0.87, 0.12], [0.09, 0.22, 0.09]); P.add(P.kitCyl, CREAM, [x, 1.0, 0.12], [0.1, 0.04, 0.1]); }
  },
  shops_milk_planter: (P) => { // 우유병 화분: 크림 우유병(파란 띠 · 어깨 · 목 · 파란 뚜껑) + 아래 화분 띠 + 데이지(흰 꽃 · 노란 속) · 잎, 글자 없음 — 실물 GLB 처럼 0.63 × 0.61 · 0.9 안
    P.add(P.kitCyl, CREAM, [0, 0.3, 0], [0.26, 0.6, 0.26]); P.add(P.kitCyl, '#6fb7e0', [0, 0.04, 0], [0.27, 0.08, 0.27]);
    P.add(P.kitCyl, '#f3ece0', [0, 0.18, 0], [0.29, 0.3, 0.29]); P.add(P.kitCyl, '#6fb7e0', [0, 0.335, 0], [0.295, 0.02, 0.295]);
    P.ball(0, 0.62, 0, 0.2, CREAM); P.add(P.kitCyl, CREAM, [0, 0.8, 0], [0.11, 0.12, 0.11]); P.add(P.kitCyl, '#6fb7e0', [0, 0.87, 0], [0.12, 0.04, 0.12]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, x = Math.sin(a) * 0.24, z = Math.cos(a) * 0.23; P.ball(x, 0.38, z, 0.05, LEAF); P.ball(x, 0.43, z, 0.045, '#ffffff'); P.ball(x, 0.45, z, 0.02, '#ffd36a'); }
  },
  shops_milk_lamp: (P) => { // 우유병 가로등: 둥근 나무 받침 + 기둥 + 우윳빛 둥근 등(불빛) + 뚜껑 위 고양이 머리 — 실물 GLB 처럼 0.9 × 0.9 · 2.5 안
    P.add(P.kitCyl, WOOD, [0, 0.08, 0], [0.42, 0.16, 0.42]); P.post(0, 0, 1.3, WOOD, 0.07, 0.16); P.add(P.kitCyl, WOOD, [0, 1.5, 0], [0.24, 0.08, 0.24]);
    P.add(P.kitBall, '#fff6d8', [0, 1.86, 0], [0.4, 0.34, 0.4], null, { emissive: 0x6b5a20 });
    P.add(P.kitCyl, WOOD, [0, 2.24, 0], [0.26, 0.06, 0.26]); P.add(P.kitBall, '#e9b38a', [0, 2.34, 0], [0.18, 0.1, 0.16]);
    for (const s of [-1, 1]) P.add(P.kitCone, '#e9b38a', [s * 0.1, 2.44, 0], [0.05, 0.08, 0.05]);
  },
  shops_jam_lamp: (P) => { // 잼 병 가로등: 둥근 나무 받침 + 기둥 + 딸기잼 병(분홍 불빛 · 딸기 점 둘) + 나무 뚜껑 · 빨간 잼 · 딸기 꼭지 — 실물 GLB 처럼 0.75 × 0.75 · 2.5 안
    P.add(P.kitCyl, WOOD_D, [0, 0.07, 0], [0.34, 0.14, 0.34]); P.post(0, 0, 1.2, WOOD_D, 0.05, 0.14); P.add(P.kitCyl, WOOD_D, [0, 1.4, 0], [0.28, 0.08, 0.28]);
    P.add(P.kitCyl, '#ffe1dc', [0, 1.78, 0], [0.3, 0.62, 0.3], null, { emissive: 0x6b4a40 });
    for (const s of [-1, 1]) P.ball(s * 0.1, 1.8, 0.29, 0.04, '#e2453c');
    P.add(P.kitCyl, WOOD_D, [0, 2.12, 0], [0.33, 0.06, 0.33]); P.add(P.kitBall, '#e2453c', [0, 2.2, 0], [0.26, 0.1, 0.26]); P.ball(0, 2.34, 0, 0.07, '#e2453c');
  },
  shops_milk_mailbox: (P) => { // 우유병 우체통: 나무 기둥 + 크림 병 몸통(앞 우편 구멍 · 옆 빨간 깃발) + 초콜릿색 어깨 · 목 + 크림 뚜껑, 글자 없음 — 실물 GLB 처럼 0.6 × 0.65 · 1.4 안
    P.post(0, 0, 0.46, WOOD_D, 0.08); P.block(0, 0, 0.5, 0.52, 0.56, CREAM, 0.44);
    P.add(P.kitCyl, '#7a4a32', [0, 1.09, 0], [0.22, 0.18, 0.22]); P.add(P.kitCyl, '#7a4a32', [0, 1.24, 0], [0.13, 0.12, 0.13]); P.add(P.kitCyl, CREAM, [0, 1.34, 0], [0.15, 0.1, 0.15]);
    P.block(0, 0.265, 0.26, 0.02, 0.08, '#5a3a2a', 0.72); P.block(0.27, 0, 0.03, 0.06, 0.22, '#e2453c', 0.76);
  },
  shops_jam_planter: (P) => { // 딸기잼 병 화분: 잼 병(진한 딸기색) + 분홍 띠 · 딸기 셋 + 유리 입구 + 흙 + 새싹 · 흰 꽃 둘, 글자 없음 — 실물 GLB 처럼 0.6 × 0.6 · 0.85 안
    P.add(P.kitCyl, '#a3263a', [0, 0.275, 0], [0.28, 0.55, 0.28]); P.add(P.kitCyl, '#f7a1a8', [0, 0.28, 0], [0.29, 0.16, 0.29]);
    for (const x of [-0.12, 0, 0.12]) P.ball(x, 0.28, 0.255, 0.04, '#e2453c');
    P.add(P.kitCyl, '#f3eef0', [0, 0.6, 0], [0.26, 0.1, 0.26]); P.add(P.kitCyl, '#6b4430', [0, 0.645, 0], [0.22, 0.02, 0.22]);
    P.post(0, 0, 0.14, '#5aa84a', 0.02, 0.65); for (const s of [-1, 1]) { P.add(P.kitBall, LEAF, [s * 0.07, 0.79, 0], [0.07, 0.03, 0.04]); P.ball(s * 0.12, 0.81, 0, 0.03, CREAM); }
  },
  shops_lights: (P) => { for (const x of [-3.7, 0, 3.7]) P.bulbs(x - 1.5, x + 1.5, 0, 2.05, 0.25, 8); },
  // 재료 농장
  farm_hay: (P) => { for (const [x, y] of [[-0.45, 0.36], [0.45, 0.36], [0, 0.96]]) P.add(P.kitCyl, '#f2d36b', [x, y, 0], [0.36, 0.88, 0.36], [0, 0, Math.PI / 2]); },
  farm_flour_sacks: (P) => { // 밀가루 포대 더미: 크림 포대 셋(아래로 갈수록 넓게) + 맨 위 열린 밀가루 + 주황 끈 · 앞 잎 무늬 — 실물 GLB 처럼 0.81 × 0.81 · 1.0 안
    for (const [y, r, h] of [[0.17, 0.38, 0.17], [0.47, 0.36, 0.15], [0.76, 0.33, 0.14]]) { P.add(P.kitBall, '#efe4d0', [0, y, 0], [r, h, r * 0.95]); P.ball(0, y + 0.02, r * 0.93, 0.04, '#7fb24a'); }
    P.ball(0, 0.9, 0, 0.13, '#ffffff'); for (const s of [-1, 1]) P.ball(s * 0.12, 0.88, 0.22, 0.035, '#e8885a');
  },
  farm_egg_cart: (P) => { // 달걀 바구니 수레: 나무 바퀴 넷 + 엮은 바구니 + 달걀 넷(흰 · 갈색) + 위 손잡이 — 실물 GLB 처럼 0.9 × 0.68 · 0.9 안
    for (const x of [-0.3, 0.3]) for (const z of [-0.27, 0.27]) P.add(P.kitCyl, WOOD_D, [x, 0.14, z], [0.14, 0.05, 0.14], [Math.PI / 2, 0, 0]);
    P.block(0, 0, 0.76, 0.5, 0.3, WOOD, 0.18); P.block(0, 0, 0.7, 0.44, 0.02, '#8a5a3a', 0.47);
    [[-0.16, -0.1, '#ffffff'], [0.16, -0.1, '#c98a54'], [-0.16, 0.1, '#e8a070'], [0.16, 0.1, '#ffffff']].forEach(([x, z, c]) => P.add(P.kitBall, c, [x, 0.56, z], [0.1, 0.13, 0.1]));
    P.add(P.kitTorus, WOOD_D, [0, 0.48, 0], [0.36, 0.36, 0.5]);
  },
  farm_pretzel_fence: (P) => { // 프레첼 울타리: 나무 기둥 둘(위 둥근 장식) + 아래 가로대 + 프레첼 고리 다섯 — 실물 GLB 처럼 1.8 × 0.29 · 0.8 안
    for (const s of [-1, 1]) { P.block(s * 0.82, 0, 0.14, 0.14, 0.7, WOOD); P.ball(s * 0.82, 0.74, 0, 0.08, '#d9a046'); }
    P.block(0, 0, 1.5, 0.08, 0.08, WOOD_D, 0.12);
    for (let i = 0; i < 5; i++) { const x = -0.56 + i * 0.28; P.add(P.kitTorus, '#c47a30', [x, 0.42, 0], [0.16, 0.16, 0.4]); P.add(P.kitTorus, '#c47a30', [x, 0.42, 0], [0.16, 0.16, 0.4], [0, 0, Math.PI]); }
  },
  farm_cheese_bed: (P) => { // 치즈 조각 화단: 노란 치즈 덩이(옆 구멍 무늬) + 흙 + 꽃 — 실물 GLB(위에서 세모인 치즈 쐐기)처럼 0.66 × 1.03 · 0.9 안
    P.block(0, 0, 0.6, 0.95, 0.45, '#ffc94a'); P.block(0, 0, 0.5, 0.82, 0.04, '#8a5a3a', 0.45);
    for (const [x, y, z] of [[0.3, 0.2, 0.2], [0.3, 0.32, -0.25], [-0.3, 0.15, -0.1], [0.1, 0.25, 0.475]]) P.ball(x, y, z, 0.05, '#e9a92e');
    P.flowers(0, 0, 0.36, 0.6, 0.45, 5);
  },
  farm_croissant_arch: (P) => { // 크루아상 아치: 돌 받침 + 나무 기둥 둘 + 크루아상 마디 아홉이 이은 둥근 아치 + 작은 등 둘 (걸어 지나가지 않는 장식) — 실물 GLB 처럼 1.77 × 0.76 · 2.2 안
    for (const s of [-1, 1]) { P.block(s * 0.66, 0, 0.24, 0.24, 0.14, '#b9a48c'); P.post(s * 0.66, 0, 1.4, WOOD_D, 0.07, 0.14); P.ball(s * 0.36, 1.5, 0, 0.06, '#fff1b8', { emissive: 0x6b5a20 }); }
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; P.add(P.kitBall, i % 2 ? '#e8a24a' : '#d98c36', [Math.cos(a) * 0.66, 1.45 + Math.sin(a) * 0.56, 0], [0.19, 0.17, 0.24]); }
  },
  farm_scarecrow: (P) => {
    P.post(0, 0, 1.7, WOOD_D, 0.05); P.block(0, 0, 1.1, 0.07, 0.07, WOOD_D, 1.3);
    P.block(0, 0, 0.5, 0.3, 0.55, '#6fa7d9', 0.95); P.ball(0, 1.75, 0, 0.22, '#f2d36b');
    P.add(P.kitCone, '#c98a54', [0, 2.05, 0], [0.38, 0.3, 0.38]);
  },
  farm_bread_oven: (P) => { // 벽돌 받침 + 둥근 흙 화덕(반구) + 앞 아궁이(불빛은 여기만) + 작은 굴뚝
    P.block(0, 0, 1.4, 1.2, 0.45, '#d9a07a'); P.block(0, 0, 1.44, 1.24, 0.06, CREAM, 0.45);
    P.add(P.kitBall, '#c97b54', [0, 0.68, -0.05], [0.62, 0.62, 0.52]); // 받침(0.45) 위에 앉은 반구, 바닥은 땅 위
    P.add(P.kitCyl, '#5a3a2a', [0, 0.82, 0.42], [0.24, 0.06, 0.24], [Math.PI / 2, 0, 0]); P.ball(0, 0.78, 0.4, 0.13, '#ffb14a', { emissive: 0x7a3d10 });
    P.add(P.kitCyl, '#a8693f', [0.3, 1.45, -0.25], [0.1, 0.5, 0.1]);
  },
  farm_greenhouse: (P) => {
    P.block(0, 0, 2.6, 1.8, 1.1, '#cfeefa', 0, null); P.block(0, 0, 2.62, 1.82, 0.12, CREAM, 0);
    P.add(P.kitCyl, '#cfeefa', [0, 1.1, 0], [0.9, 2.6, 0.9], [0, 0, Math.PI / 2]);
    for (const x of [-0.8, 0, 0.8]) P.block(x, 0.92, 0.5, 0.04, 0.3, '#f2735c', 0.2);
  },
  // 정류장
  station_vending: (P) => { P.block(0, 0, 0.85, 0.65, 1.5, '#f2735c'); P.block(0, 0.33, 0.6, 0.02, 0.7, '#cfeefa', 0.6); P.block(0.25, 0.33, 0.12, 0.03, 0.3, CREAM, 0.2); },
  station_clock: (P) => { // 고양이 시계탑: 나무 받침 + 크림 탑 + 앞 시계 · 문 + 고양이 머리 지붕(귀 둘, 작은 점눈) — 실물 GLB 처럼 1.9 × 1.8 · 3.0 안
    P.block(0, 0, 1.9, 1.8, 0.18, WOOD_D); P.block(0, 0, 1.4, 1.3, 1.45, '#f6e2b0', 0.18); P.block(0, 0, 1.6, 1.5, 0.14, WOOD, 1.63);
    P.block(0, 0.63, 0.5, 0.06, 0.72, WOOD, 0.18); // 문
    P.add(P.kitCyl, WOOD, [0, 1.3, 0.66], [0.3, 0.05, 0.3], [Math.PI / 2, 0, 0]); P.add(P.kitCyl, CREAM, [0, 1.3, 0.69], [0.24, 0.03, 0.24], [Math.PI / 2, 0, 0]); // 시계
    P.block(0, 0.71, 0.03, 0.02, 0.18, '#5d5d6b', 1.3); P.block(0.06, 0.71, 0.13, 0.02, 0.03, '#5d5d6b', 1.29);
    P.add(P.kitBall, '#f3d79b', [0, 2.3, 0], [0.75, 0.6, 0.66]); // 고양이 머리
    for (const s of [-1, 1]) { P.add(P.kitCone, '#f3d79b', [s * 0.42, 2.78, 0], [0.2, 0.3, 0.18]); P.ball(s * 0.22, 2.36, 0.6, 0.05, '#3a2a22'); }
  },
  station_town_sign: (P) => { // 기둥 둘 + 둥근 나무 판(글자 없이 빵 · 고양이 발바닥 그림) + 작은 지붕
    for (const x of [-0.5, 0.5]) P.post(x, 0, 1.6, WOOD_D, 0.06);
    P.block(0, 0, 1.2, 0.12, 0.7, WOOD, 1.0); P.block(0, 0.07, 1.04, 0.02, 0.56, CREAM, 1.07);
    P.add(P.kitBall, '#e9a95a', [-0.22, 1.36, 0.09], [0.2, 0.12, 0.05]); // 빵
    P.ball(0.25, 1.32, 0.09, 0.09, '#f2a0a8'); for (const [dx, dy] of [[-0.1, 0.12], [0, 0.16], [0.1, 0.12]]) P.ball(0.25 + dx, 1.32 + dy, 0.09, 0.04, '#f2a0a8'); // 발바닥
    P.block(0, 0, 1.36, 0.3, 0.08, '#e8885a', 1.72); P.block(0, 0, 1.0, 0.24, 0.08, '#e8885a', 1.8);
  },
  station_bus_stop: (P) => { // 고양이 귀 버스정류장: 나무 기둥 넷 + 벤치(등받이) + 넓은 지붕 + 지붕 위 고양이 귀 둘, 글자 없음 — 실물 GLB 처럼 1.95 × 1.1 · 2.0 안
    for (const x of [-0.85, 0.85]) for (const z of [-0.4, 0.3]) P.post(x, z, 1.62, WOOD_D, 0.06);
    P.block(0, -0.2, 1.5, 0.4, 0.08, '#e9c48a', 0.4); P.block(0, -0.38, 1.5, 0.06, 0.32, WOOD, 0.5); for (const x of [-0.65, 0.65]) P.block(x, -0.2, 0.08, 0.35, 0.4, WOOD_D);
    P.block(0, -0.05, 1.95, 1.1, 0.14, '#d9955a', 1.62); P.block(0, -0.05, 1.85, 1.0, 0.03, CREAM, 1.59);
    for (const s of [-1, 1]) P.add(P.kitCone, '#b9774a', [s * 0.7, 1.87, -0.05], [0.2, 0.22, 0.14], [0, 0, -s * 0.12]);
  },
  station_bike_rack: (P) => { P.block(0, 0, 1.7, 0.08, 0.08, '#7f8aa3', 0.05); for (const x of [-0.6, 0, 0.6]) P.add(P.kitTorus, '#7f8aa3', [x, 0.1, 0], [0.32, 0.6, 0.32], [0, Math.PI / 2, 0]); },
  station_bakery_kiosk: (P0) => { // 치즈 베이커리 키오스크: 나무 받침 + 청록 몸통 + 앞(+z) 빵 진열창(선반 둘 · 식빵 · 둥근 빵) + 옆(-x) 판매대 · 노란 차양 + 치즈 덩어리 + 노란 띠 · 갈색 지붕(치즈 구멍) + 지붕 위 고양이 귀 둘, 글자 없음 — 실물 GLB 처럼 1.86 × 2.04 · 1.95 안(1.91 × 2.08 · 2.0 판을 0.975 배)
    const P = shrink(P0, 0.975);
    P.block(0, 0, 1.9, 2.08, 0.12, WOOD_D); P.block(0.12, 0, 1.5, 1.7, 1.2, '#3f7f7c', 0.12);
    P.block(0.12, 0.84, 0.95, 0.06, 0.66, '#6b4430', 0.42); for (const y of [0.55, 0.85]) P.block(0.12, 0.88, 0.85, 0.08, 0.04, WOOD, y);
    for (const x of [-0.18, 0.12, 0.42]) { P.block(x, 0.9, 0.18, 0.08, 0.16, '#f2c14e', 0.89); P.ball(x, 0.62, 0.9, 0.1, '#d98c36'); }
    P.block(-0.72, 0, 0.36, 1.3, 0.62, WOOD, 0.12); for (const z of [-0.4, 0, 0.4]) P.ball(-0.72, 0.8, z, 0.1, '#e2a24a');
    P.block(-0.78, 0, 0.32, 1.4, 0.1, '#f2c14e', 1.22); P.block(-0.55, 0.78, 0.36, 0.32, 0.3, '#f2c14e', 0.12);
    P.block(0, 0, 1.7, 1.9, 0.1, '#f2c14e', 1.32); P.block(0, 0, 1.9, 2.08, 0.44, '#9a6440', 1.42);
    for (const [x, z] of [[-0.5, 1.05], [0.3, 1.05], [0.75, 0.4]]) P.ball(x, 1.64, Math.min(z, 0.95), 0.07, '#6b4430');
    for (const s of [-1, 1]) P.add(P.kitCone, '#9a6440', [0, 1.93, s * 0.5], [0.12, 0.14, 0.16]);
  },
  // 냥냥 공원
  park_sandbox: (P) => { P.block(0, 0, 1.7, 1.7, 0.22, WOOD); P.block(0, 0, 1.45, 1.45, 0.24, '#f2dca0'); P.block(0.35, 0.3, 0.3, 0.3, 0.12, '#f2735c', 0.24); P.add(P.kitCone, '#ffd36a', [-0.35, 0.36, -0.3], [0.2, 0.24, 0.2]); },
  park_duck_boat: (P) => { P.block(0, 0, 1.0, 0.6, 0.3, CREAM, 0.05); P.ball(0.45, 0.55, 0, 0.2, CREAM); P.add(P.kitCone, '#ffb07a', [0.66, 0.52, 0], [0.06, 0.14, 0.06], [0, 0, -Math.PI / 2]); P.block(-0.1, 0, 0.4, 0.5, 0.06, '#6fa7d9', 0.36); },
  park_paw_stones: (P) => { // 고양이 발바닥 디딤돌 4개가 비스듬히 이어진 길 + 풀 두 포기 (실물 GLB 처럼 1.8 × 1.8 안)
    [[-0.55, 0.5], [-0.15, 0.15], [0.25, -0.2], [0.6, -0.55]].forEach(([x, z]) => {
      P.add(P.kitCyl, '#e2d2b6', [x, 0.04, z], [0.22, 0.08, 0.19]);
      for (const dz of [-0.12, 0, 0.12]) P.add(P.kitCyl, '#c98f6a', [x + 0.22, 0.04, z + dz], [0.065, 0.08, 0.065]);
    });
    for (const [x, z] of [[0.55, 0.45], [-0.6, -0.5]]) P.add(P.kitCone, LEAF, [x, 0.08, z], [0.08, 0.16, 0.08]);
  },
  park_cat_ear_arch: (P) => { // 고양이 귀 아치: 나무 기둥 둘 + 들보 + 귀 두 개 + 가운데 빵 모양 판 (걸어 지나가지 않는 공원 입구 장식, 글자 없음)
    for (const s of [-1, 1]) {
      P.block(s * 0.92, 0, 0.5, 0.6, 0.2, WOOD_D); P.block(s * 0.92, 0, 0.36, 0.42, 1.75, WOOD, 0.2);
      P.add(P.kitCone, WOOD, [s * 0.88, 2.2, 0], [0.24, 0.36, 0.2], [0, 0, -s * 0.2]);
    }
    P.block(0, 0, 2.3, 0.5, 0.32, WOOD_D, 1.75);
    P.add(P.kitBall, '#e9a95a', [0, 2.12, 0.12], [0.4, 0.24, 0.12]);
  },
  park_lighthouse: (P) => { // 고양이 귀 등대: 크림 받침 + 크림 · 빨강 줄무늬 탑(위로 갈수록 가늘게) + 문 + 난간 + 불빛 방 + 둥근 지붕 · 고양이 귀 둘 — 실물 GLB 처럼 1.15 × 1.15 · 2.6 안
    P.add(P.kitCyl, CREAM, [0, 0.05, 0], [0.56, 0.1, 0.56]);
    for (let i = 0; i < 5; i++) { const r = 0.45 - i * 0.03; P.add(P.kitCyl, i % 2 ? '#e2574c' : CREAM, [0, 0.1 + 0.17 + i * 0.34, 0], [r, 0.34, r]); }
    P.block(0, 0.43, 0.2, 0.06, 0.36, WOOD, 0.1); // 문
    P.add(P.kitCyl, CREAM, [0, 1.84, 0], [0.4, 0.06, 0.4]); P.add(P.kitCyl, '#ffb14a', [0, 2.06, 0], [0.24, 0.36, 0.24], null, { emissive: 0x7a4a10 });
    P.add(P.kitBall, CREAM, [0, 2.3, 0], [0.28, 0.14, 0.28]);
    for (const s of [-1, 1]) P.add(P.kitCone, '#e2574c', [s * 0.16, 2.44, 0], [0.07, 0.14, 0.06], [0, 0, -s * 0.2]);
  },
  park_flowerfield: (P) => { // 낮은 흙 두둑 세 줄 + 꽃 (둘레 나무 틀)
    P.block(0, 0, 2.4, 1.6, 0.12, '#c99a6b'); P.block(0, 0, 2.24, 1.44, 0.14, '#8a5a3a');
    for (const z of [-0.45, 0, 0.45]) P.flowers(0, z, 2.0, 0.2, 0.16, 7);
  },
  park_cat_statue: (P) => { // 받침돌 + 앉은 치즈 고양이(둥근 몸 · 머리 · 귀 · 꼬리), 눈은 작은 점 두 개 · 코 · 볼 없음
    P.block(0, 0, 1.0, 1.0, 0.35, '#e2d2b6'); P.block(0, 0, 0.86, 0.86, 0.1, CREAM, 0.35);
    P.add(P.kitBall, '#f2b45a', [0, 0.78, 0], [0.32, 0.36, 0.28]); P.ball(0, 1.28, 0.04, 0.24, '#f2b45a');
    for (const s of [-1, 1]) P.add(P.kitCone, '#f2b45a', [s * 0.13, 1.5, 0.02], [0.08, 0.14, 0.08], [0, 0, -s * 0.25]);
    for (const s of [-1, 1]) P.ball(s * 0.08, 1.31, 0.26, 0.022, '#3a2a22'); // 작은 점눈
    P.add(P.kitCyl, '#e89a3a', [0.27, 0.58, -0.12], [0.05, 0.4, 0.05], [0.4, 0, -0.5]); // 꼬리
  },
  park_croissant_swing: (P) => { // 크로와상 그네: 양쪽 나무 다리(받침 · 기둥 둘) + 위 가로대 + 밧줄 둘 + 나무 의자 위 크로와상 — 실물 GLB 처럼 1.55 × 1.1 · 1.8 안
    for (const s of [-1, 1]) { P.block(s * 0.68, 0, 0.14, 1.0, 0.12, WOOD_D); for (const z of [-0.3, 0.3]) P.post(s * 0.68, z, 1.62, WOOD, 0.06); P.post(s * 0.3, 0, 1.06, '#d8cfc2', 0.015, 0.6); }
    P.add(P.kitCyl, WOOD, [0, 1.66, 0], [0.06, 1.5, 0.06], [0, 0, Math.PI / 2]);
    P.block(0, 0, 0.75, 0.32, 0.05, WOOD_D, 0.55);
    P.add(P.kitBall, '#e2a24a', [0, 0.72, 0], [0.3, 0.13, 0.16]); for (const s of [-1, 1]) P.add(P.kitBall, '#d48f3a', [s * 0.28, 0.68, 0.04], [0.1, 0.08, 0.09]);
  },
  park_milk_fountain: (P) => { // 우유병 분수: 둥근 돌 수반 + 우유 물 · 떠 있는 크로와상 셋 + 받침 · 물받이 + 크림 우유병(어깨 · 목 · 파란 뚜껑) + 물방울 — 실물 GLB 처럼 2.0 × 1.98 · 1.8 안
    P.add(P.kitCyl, '#d9d2c8', [0, 0.17, 0], [0.97, 0.34, 0.95]); P.add(P.kitCyl, '#fff8ec', [0, 0.33, 0], [0.85, 0.04, 0.83]);
    for (const [x, z, a] of [[-0.55, 0.3, 0.4], [0.5, -0.4, -0.6], [0.45, 0.45, 1.2]]) P.add(P.kitBall, '#e2a24a', [x, 0.37, z], [0.16, 0.06, 0.08], [0, a, 0]);
    P.add(P.kitCyl, '#cfc6ba', [0, 0.55, 0], [0.22, 0.5, 0.22]); P.add(P.kitCyl, '#d9d2c8', [0, 0.82, 0], [0.38, 0.08, 0.38]);
    P.add(P.kitCyl, CREAM, [0, 1.16, 0], [0.3, 0.6, 0.3]); P.add(P.kitBall, CREAM, [0, 1.46, 0], [0.3, 0.14, 0.3]); P.add(P.kitCyl, CREAM, [0, 1.62, 0], [0.15, 0.16, 0.15]); P.add(P.kitCyl, '#7fb8e6', [0, 1.74, 0], [0.17, 0.1, 0.17]);
    for (let i = 0; i < 6; i++) P.ball(Math.cos(i * 1.047) * 0.42, 0.9, Math.sin(i * 1.047) * 0.42, 0.05, '#bfe3f7');
  },
  park_seesaw: (P) => { P.block(0, 0, 0.3, 0.3, 0.32, '#f2735c'); P.block(0, 0, 2.2, 0.22, 0.08, '#ffd36a', 0.32, [0, 0, 0.12]); for (const s of [-1, 1]) P.block(s * 0.95, 0, 0.06, 0.3, 0.2, '#6fa7d9', 0.4 - s * 0.12); },
  park_paw_bridge: (P0) => { // 발바닥 징검다리 정원 다리: 연못을 건너는 아치 다리(이끼색 다리판 아홉 마디) + 그 위 둥근 디딤돌 다섯 + 양쪽 아치 난간 · 기둥 + 양 끝 돌 받침 — 실물 GLB 처럼 1.53 × 3.0 · 1.05 안 (길이 = z, 2.05 × 4.0 · 1.4 판을 0.75 배)
    const P = shrink(P0, 0.75);
    const arch = (u) => 0.12 + Math.sin(u * Math.PI) * 0.5;
    for (let i = 0; i <= 8; i++) { const u = i / 8, z = -1.76 + u * 3.52; P.block(0, z, 1.3, 0.48, 0.12, '#7d8a46', arch(u)); }
    for (let i = 0; i < 5; i++) { const u = 0.1 + i * 0.2; P.add(P.kitCyl, '#c9a46c', [0, arch(u) + 0.15, -1.8 + u * 3.6], [0.28, 0.04, 0.28]); }
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 4; i++) { const u = i / 4; P.post(s * 0.78, -1.8 + u * 3.6, 0.5, '#6b5a30', 0.06, arch(u)); }
      for (let i = 0; i <= 8; i++) { const u = i / 8; P.block(s * 0.78, -1.76 + u * 3.52, 0.12, 0.44, 0.08, '#8a6a3a', arch(u) + 0.5); }
      for (const z of [-1.85, 1.85]) P.block(s * 0.78, z, 0.4, 0.3, 0.3, '#7d8a46');
    }
  },
  // 이웃 마을
  homes_mailboxes: (P) => { for (const [x, c] of [[-0.6, '#f2735c'], [0, '#6fa7d9'], [0.6, '#8fbf5a']]) { P.post(x, 0, 0.75, WOOD_D, 0.04); P.block(x, 0, 0.42, 0.4, 0.3, c, 0.72); } },
  homes_cheese_lamp: (P) => { // 치즈 가로등: 나무 받침 + 기둥 · 가운데 고리 + 등불 + 노란 치즈 피라미드 갓(구멍 무늬) — 실물 GLB 처럼 0.95 × 0.96 · 2.2 안
    P.block(0, 0, 0.4, 0.4, 0.12, WOOD_D); P.post(0, 0, 1.4, WOOD, 0.07, 0.12); P.add(P.kitCyl, WOOD_D, [0, 0.9, 0], [0.11, 0.06, 0.11]);
    P.ball(0, 1.5, 0, 0.14, '#fff1b8', { emissive: 0x6b5a20 });
    P.add(P.kitCone, '#ffd36a', [0, 1.86, 0], [0.45, 0.68, 0.45]);
    for (const [x, y, z] of [[0, 1.8, 0.3], [0.17, 1.95, 0.19], [-0.27, 1.75, 0.12], [0.26, 1.72, -0.15]]) P.ball(x, y, z, 0.045, '#e9b23e');
  },
  homes_post_sign: (P) => { // 고양이 귀 우체국 간판(글자 없음): 받침 + 나무 기둥 + 둥근 나무 판(편지 봉투 양각) + 빨간 테 · 빨간 고양이 귀 둘 + 주황 못 — 실물 GLB 처럼 1.06 × 0.4 · 1.6 안
    P.add(P.kitCyl, WOOD_D, [0, 0.04, 0], [0.2, 0.08, 0.16]); P.post(0, 0, 0.62, '#a0663e', 0.06, 0.08);
    P.add(P.kitCyl, '#e3b878', [0, 1.05, 0], [0.42, 0.1, 0.42], [Math.PI / 2, 0, 0]); P.add(P.kitTorus, '#d8342c', [0, 1.05, 0], [0.47, 0.47, 0.6]);
    for (const s of [-1, 1]) { P.add(P.kitCone, '#d8342c', [s * 0.3, 1.48, 0], [0.1, 0.16, 0.06], [0, 0, -s * 0.3]); P.ball(s * 0.36, 0.78, 0.05, 0.03, '#f2a03d'); }
    P.block(0, 0.06, 0.4, 0.02, 0.26, '#f0d29a', 0.92); for (const s of [-1, 1]) P.block(s * 0.09, 0.075, 0.22, 0.01, 0.02, '#c9a06a', 1.06, [0, 0, -s * 0.5]);
  },
  homes_garden: (P) => { P.block(0, 0, 2.4, 1.2, 0.16, WOOD); P.block(0, 0, 2.2, 1.0, 0.2, '#8a5a3a'); for (let i = 0; i < 8; i++) P.ball(-0.9 + (i % 4) * 0.6, 0.32, (i < 4 ? -0.25 : 0.25), 0.15, i % 3 ? LEAF : '#f2735c'); },
  homes_cat_well: (P) => { // 고양이 귀 우물: 돌 우물통 + 물 + 나무 기둥 둘 + 지붕 · 용마루 + 고양이 귀 둘 + 옆 나무 두레박 — 실물 GLB 처럼 1.22 × 1.31 · 1.5 안
    P.add(P.kitCyl, '#9aa7b8', [0, 0.28, 0], [0.5, 0.56, 0.5]); P.add(P.kitCyl, '#8fd4f2', [0, 0.57, 0], [0.42, 0.02, 0.42]);
    for (const x of [-0.45, 0.45]) P.post(x, 0, 1.12, WOOD_D, 0.05);
    P.block(0, 0, 1.2, 0.9, 0.12, '#8a5a3a', 1.1); P.block(0, 0, 0.12, 0.9, 0.16, '#8a5a3a', 1.2);
    for (const s of [-1, 1]) P.block(s * 0.22, 0.38, 0.12, 0.06, 0.14, '#8a5a3a', 1.34); // 지붕 위 고양이 귀 두 개
    P.add(P.kitCyl, WOOD, [0.42, 0.12, 0.45], [0.13, 0.24, 0.13]); // 두레박
  },
  homes_flower_arch: (P) => { // 정원 꽃 아치: 짙은 나무 기둥 둘 + 둥근 나무 아치 + 흰 꽃 · 노란 꽃 · 잎 (걸어 지나가지 않는 정원 장식) — 실물 GLB 처럼 2.6 × 1.3 · 2.3 안
    for (const s of [-1, 1]) { P.block(s * 1.0, 0, 0.26, 0.26, 1.5, '#6b4a34'); P.add(P.kitCone, LEAF, [s * 1.0, 0.18, 0.22], [0.22, 0.36, 0.16]); }
    P.add(P.kitTorus, '#6b4a34', [0, 1.45, 0], [1.0, 0.68, 1.4]);
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI, x = Math.cos(a) * 1.0, y = 1.45 + Math.sin(a) * 0.68; P.ball(x, y, 0.12, i % 3 === 1 ? 0.08 : 0.12, i % 3 === 1 ? '#ffd36a' : '#fff1ee'); }
    for (const s of [-1, 1]) for (const y of [0.45, 0.9, 1.3]) P.ball(s * 1.04, y, 0.14, 0.11, y === 0.9 ? '#ffd36a' : '#fff1ee');
  },
  homes_cat_gate: (P) => { // 고양이 귀 대문: 치즈색 돌기둥 둘(밑동 받침 · 둥근 장식 공) + 들보에 고양이 얼굴(작은 점눈 · 코 · 수염) + 귀 둘, 글자 없음 — 실물 GLB 처럼 2.4 × 0.92 · 1.9 안(집 사이 틈에 들어가게 실물 비율 그대로 0.8 배)
    for (const s of [-1, 1]) {
      P.block(s * 0.9, 0, 0.61, 0.76, 0.24, '#e9a64a'); P.block(s * 0.88, 0, 0.5, 0.64, 0.8, '#f2b45a', 0.24); P.ball(s * 0.9, 0.34, 0.4, 0.08, '#f6e2b0');
      P.add(P.kitCone, '#c97b54', [s * 0.76, 1.64, 0], [0.26, 0.48, 0.19], [0, 0, -s * 0.15]);
    }
    P.block(0, 0, 2.4, 0.64, 0.36, '#f6c56a', 1.04);
    for (const s of [-1, 1]) { P.ball(s * 0.26, 1.25, 0.33, 0.05, '#3a2a22'); P.block(s * 0.5, 0.33, 0.21, 0.02, 0.03, '#a8693f', 1.17); }
    P.ball(0, 1.17, 0.33, 0.03, '#a8693f');
  },
  homes_clothesline: (P) => { for (const x of [-0.9, 0.9]) P.post(x, 0, 1.4, WOOD_D, 0.04); P.block(0, 0, 1.8, 0.02, 0.02, CREAM, 1.35); [['#ffd36a', -0.45], ['#f59a8a', 0.05], ['#8fd4f2', 0.5]].forEach(([c, x]) => P.block(x, 0, 0.36, 0.03, 0.42, c, 0.92)); },
  // ── Tripo 12-14 07:27 대기열 6종(Drive 22:36 UTC) · 2차 대기열 6종(Drive 22:58 UTC) 반입: GLB 를 못 읽을 때의 코드 도형, 실물 GLB 의 비율 · 자리 상자 그대로 ──
  homes_butter_gazebo: (P) => { // 버터 정자: 둥근 받침 + 짙은 나무 기둥 넷 + 녹은 버터 지붕(흘러내린 방울) + 지붕 위 버터 덩어리 + 안 작은 탁자 — 실물 GLB 처럼 2.0 × 1.93 · 1.78 안
    P.add(P.kitCyl, '#e8d6b0', [0, 0.05, 0], [0.95, 0.1, 0.92]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.post(sx * 0.62, sz * 0.58, 1.12, '#6b4a34', 0.06, 0.1);
    P.post(0, 0, 0.5, WOOD_D, 0.05, 0.1); P.add(P.kitCyl, WOOD, [0, 0.62, 0], [0.32, 0.05, 0.32]);
    P.add(P.kitBall, '#ffd86a', [0, 1.3, 0], [0.98, 0.26, 0.94]);
    for (const [x, z] of [[0.7, 0.55], [-0.75, 0.3], [0.2, -0.85], [-0.4, 0.78]]) P.add(P.kitBall, '#ffd86a', [x, 1.1, z], [0.08, 0.14, 0.08]);
    P.block(0, 0, 0.56, 0.44, 0.24, '#fff0a0', 1.5);
  },
  homes_teapot_gazebo: (P) => { // 찻주전자 정자: 둥근 받침 + 크림 찻주전자 몸통(청록 띠 · 앞 짙은 문 · 옆 창) + 왼쪽 주둥이 · 오른쪽 손잡이 + 납작한 뚜껑 · 청록 꼭지 — 실물 GLB 처럼 2.0 × 1.56 · 1.35 안
    P.add(P.kitCyl, '#e0a070', [0, 0.05, 0], [0.72, 0.1, 0.7]);
    P.add(P.kitBall, '#fff2dc', [0, 0.56, 0], [0.66, 0.48, 0.64]);
    P.add(P.kitCyl, '#5fb8b0', [0, 0.56, 0], [0.67, 0.06, 0.65]);
    P.block(0, 0.6, 0.36, 0.08, 0.6, '#7a4a34', 0.1);
    for (const s of [-1, 1]) P.ball(s * 0.42, 0.74, 0.44, 0.08, '#8fd4f2');
    P.add(P.kitCyl, '#fff2dc', [-0.78, 0.72, 0], [0.09, 0.5, 0.09], [0, 0, 0.9]);
    P.add(P.kitBall, '#5fb8b0', [0.72, 0.62, 0], [0.16, 0.26, 0.08]);
    P.add(P.kitCyl, '#fff2dc', [0, 1.07, 0], [0.38, 0.07, 0.38]);
    P.ball(0, 1.2, 0, 0.11, '#5fb8b0');
  },
  plaza_pancake_stage: (P) => { // 팬케이크 무대: 갈색 무대 + 앞(+z) 계단 + 뒤 팬케이크빛 아치 배경(시럽 · 버터) + 무대 위 팬케이크 탑 · 딸기 — 실물 GLB 처럼 2.0 × 1.87 · 1.44 안
    P.block(0, -0.12, 1.96, 1.6, 0.24, '#9a6a44');
    P.block(0, 0.8, 0.8, 0.26, 0.12, '#b88050');
    P.block(0, -0.68, 1.5, 0.3, 0.75, '#f2c27a', 0.24);
    P.add(P.kitCyl, '#f2c27a', [0, 0.98, -0.68], [0.75, 0.3, 0.45], [Math.PI / 2, 0, 0]);
    for (const [x, h] of [[-0.45, 0.35], [-0.15, 0.22], [0.5, 0.3]]) P.block(x, -0.52, 0.1, 0.04, h, '#b5651d', 1.2 - h);
    P.block(0.15, -0.52, 0.24, 0.05, 0.16, '#ffe58a', 1.18);
    for (let i = 0; i < 3; i++) P.add(P.kitCyl, '#e8a85a', [0.1, 0.29 + i * 0.11, 0.1], [0.36, 0.1, 0.36]);
    P.block(0.1, 0.1, 0.16, 0.16, 0.07, '#ffe58a', 0.56);
    for (const s of [-1, 1]) P.ball(s * 0.7, 0.32, 0.45, 0.08, '#e8404a');
  },
  farm_cheese_windmill: (P) => { // 치즈 바퀴 풍차: 둥근 받침 + 노란 치즈 탑(구멍 무늬) + 치즈 바퀴 머리 + 앞(+z) 나무 날개 넷 + 옆 작은 치즈 집 — 실물 GLB 처럼 1.25 × 1.3 · 1.74 안
    P.add(P.kitCyl, '#d9c7a0', [0, 0.04, 0], [0.5, 0.08, 0.5]);
    P.add(P.kitCyl, '#ffd04a', [-0.08, 0.53, -0.05], [0.33, 0.9, 0.33]);
    for (const [x, y, z] of [[0.15, 0.4, 0.2], [-0.3, 0.7, 0.15], [0.05, 0.8, 0.26]]) P.ball(x, y, z, 0.06, '#e0a82a');
    P.add(P.kitCyl, '#ffc23a', [-0.08, 1.15, -0.05], [0.42, 0.34, 0.42]);
    for (const r of [Math.PI / 4, -Math.PI / 4]) P.block(-0.08, 0.42, 0.14, 0.04, 0.84, WOOD, 0.88, [0, 0, r]);
    P.ball(-0.08, 1.3, 0.45, 0.07, WOOD_D);
    P.block(0.38, 0.38, 0.32, 0.32, 0.28, '#ffe08a');
    P.add(P.kitCone, '#e0a030', [0.38, 0.38, 0.38], [0.24, 0.2, 0.24]);
  },
  farm_honey_beehive: (P) => { // 꿀단지 벌통: 받침 + 나무통 꿀단지(테 둘) + 입구 · 꿀 + 흘러내린 꿀 + 꿀 막대 + 받침 위 흰 꽃 셋 — 실물 GLB 처럼 1.0 × 0.97 · 0.98 안
    P.add(P.kitCyl, '#c9b08a', [0, 0.04, 0], [0.48, 0.08, 0.46]);
    P.add(P.kitBall, '#b8743a', [0, 0.44, 0], [0.38, 0.36, 0.38]);
    for (const y of [0.3, 0.58]) P.add(P.kitCyl, '#8a5a32', [0, y, 0], [0.37, 0.03, 0.37]);
    P.add(P.kitCyl, '#a0602a', [0, 0.8, 0], [0.22, 0.06, 0.22]);
    P.add(P.kitCyl, '#f5b324', [0, 0.84, 0], [0.2, 0.04, 0.2]);
    for (const [x, z] of [[0.2, 0.25], [-0.26, 0.15]]) P.add(P.kitBall, '#f5b324', [x, 0.66, z], [0.07, 0.14, 0.06]);
    P.block(0.08, 0, 0.05, 0.05, 0.3, WOOD, 0.66, [0, 0, -0.35]);
    for (const [x, z] of [[0.36, 0.3], [-0.36, 0.28], [0.3, -0.32]]) { P.ball(x, 0.12, z, 0.06, '#ffffff'); P.ball(x, 0.15, z, 0.025, '#ffd36a'); }
  },
  shops_pretzel_gate: (P) => { // 프레첼 아치 문: 나무 기둥 둘(받침) + 기둥 위 프레첼 반원 아치 + 가운데 프레첼 고리 둘 · 소금 + 오른쪽 기둥 작은 고양이 얼굴(작은 점눈) — 실물 GLB 처럼 2.4 × 0.68 · 1.43 안
    for (const s of [-1, 1]) { P.block(s * 0.95, 0, 0.26, 0.26, 0.08, '#6b4a34'); P.block(s * 0.95, 0, 0.16, 0.16, 1.05, '#8a5a3a'); }
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; P.ball(Math.cos(a) * 0.95, 1.0 + Math.sin(a) * 0.3, 0, 0.12, '#c97a2e'); }
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; P.ball(s * 0.17 + Math.cos(a) * 0.15, 0.95 + Math.sin(a) * 0.15, 0.04, 0.05, '#b8682a'); }
    for (const [x, y] of [[-0.5, 1.2], [0.1, 1.31], [0.6, 1.18]]) P.ball(x, y, 0.1, 0.02, '#ffffff');
    P.ball(0.95, 0.72, 0.1, 0.09, '#ffd36a');
    for (const s of [-1, 1]) P.add(P.kitCone, '#ffd36a', [0.95 + s * 0.05, 0.81, 0.1], [0.035, 0.06, 0.03]);
    for (const s of [-1, 1]) P.ball(0.95 + s * 0.03, 0.73, 0.18, 0.01, '#4a3a30');
  },
  park_cinnamon_lookout: (P) => { // 시나몬 롤 전망대: 시나몬 롤 받침(갈색 · 크림 소용돌이) + 크림 탑 + 나선 나무 계단 + 둥근 난간 발코니 + 작은 방 · 주황 고깔 지붕 + 빈 깃발(글자 없음) — 실물 GLB 처럼 1.5 × 1.49 · 2.8 안
    for (const [r, h, c] of [[0.7, 0.24, '#c98a54'], [0.55, 0.25, '#8a4a24'], [0.4, 0.26, '#f2dcb0'], [0.25, 0.27, '#8a4a24']]) P.add(P.kitCyl, c, [0, h / 2, 0], [r, h, r]);
    P.add(P.kitCyl, '#f2dcb0', [0, 1.0, 0], [0.32, 1.5, 0.32]);
    for (let i = 0; i < 8; i++) { const a = i * 0.8; P.block(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0.24, 0.12, 0.05, WOOD, 0.3 + i * 0.17, [0, -a, 0]); }
    P.add(P.kitCyl, WOOD, [0, 1.78, 0], [0.62, 0.06, 0.62]);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; P.post(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0.26, WOOD_D, 0.025, 1.81); }
    P.add(P.kitCyl, '#f2dcb0', [0, 1.98, 0], [0.3, 0.36, 0.3]);
    P.add(P.kitCone, '#c0602a', [0, 2.35, 0], [0.5, 0.4, 0.5]);
    P.post(0, 0, 0.22, WOOD_D, 0.02, 2.53); P.block(0.09, 0, 0.16, 0.02, 0.1, CREAM, 2.65);
  },
  park_roll_cake_swing: (P) => { // 롤케이크 그네: 양쪽 A자 나무 다리 + 위 가로대 + 밧줄 둘 + 노란 롤케이크 의자(옆 크림 소용돌이) · 위 크림 — 실물 GLB 처럼 1.8 × 1.08 · 1.38 안
    for (const s of [-1, 1]) for (const sz of [-1, 1]) P.block(s * 0.8, sz * 0.17, 0.08, 0.08, 1.32, WOOD, 0, [-sz * 0.26, 0, 0]);
    P.add(P.kitCyl, WOOD_D, [0, 1.3, 0], [0.05, 1.7, 0.05], [0, 0, Math.PI / 2]);
    for (const x of [-0.35, 0.35]) P.block(x, 0, 0.025, 0.025, 0.85, CREAM, 0.45);
    P.add(P.kitCyl, '#f2c25a', [0, 0.38, 0], [0.18, 0.9, 0.18], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) { P.add(P.kitCyl, '#fff4dc', [s * 0.455, 0.38, 0], [0.13, 0.02, 0.13], [0, 0, Math.PI / 2]); P.add(P.kitCyl, '#c98a54', [s * 0.465, 0.38, 0], [0.06, 0.02, 0.06], [0, 0, Math.PI / 2]); }
    for (const x of [-0.25, 0, 0.25]) P.ball(x, 0.58, 0, 0.06, CREAM);
  },
  park_strawberry_fountain: (P) => { // 딸기 케이크 분수: 분홍 받침 + 물 고리 + 2단 크림 케이크(분홍 크림 · 흘러내림) + 빨간 물줄기 기둥 + 꼭대기 작은 케이크 · 딸기 + 물방울 — 실물 GLB 처럼 1.4 × 1.39 · 1.44 안
    P.add(P.kitCyl, '#f08a9a', [0, 0.05, 0], [0.68, 0.1, 0.67]);
    P.add(P.kitCyl, '#6ccfe8', [0, 0.13, 0], [0.62, 0.06, 0.61]);
    P.add(P.kitCyl, '#fff0e0', [0, 0.36, 0], [0.48, 0.42, 0.48]);
    P.add(P.kitCyl, '#ff9fb0', [0, 0.6, 0], [0.5, 0.06, 0.5]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; P.add(P.kitBall, '#ff9fb0', [Math.cos(a) * 0.48, 0.5, Math.sin(a) * 0.48], [0.06, 0.1, 0.06]); }
    P.add(P.kitCyl, '#fff0e0', [0, 0.8, 0], [0.3, 0.36, 0.3]);
    P.add(P.kitCyl, '#ff9fb0', [0, 1.0, 0], [0.32, 0.05, 0.32]);
    P.post(0, 0, 0.18, '#e04050', 0.04, 1.02);
    P.add(P.kitCyl, '#fff0e0', [0, 1.24, 0], [0.14, 0.1, 0.14]);
    P.ball(0, 1.34, 0, 0.07, '#e8404a');
    for (const s of [-1, 1]) P.ball(s * 0.2, 1.1, 0, 0.04, '#8fdcf0');
  },
  plaza_waffle_bench: (P) => { // 와플 울타리 벤치: 짙은 나무 다리 넷 + 와플 좌판 + 크림 방석 + 와플 등받이(격자 무늬) — 실물 GLB 처럼 1.5 × 0.82 · 1.06 안
    for (const x of [-0.6, 0.6]) for (const z of [-0.2, 0.22]) P.block(x, z, 0.08, 0.08, 0.36, WOOD_D);
    P.block(0, 0.05, 1.45, 0.62, 0.1, '#f2b42a', 0.36);
    P.block(0, 0.08, 1.3, 0.5, 0.08, CREAM, 0.46);
    P.block(0, -0.3, 1.45, 0.12, 0.6, '#f2b42a', 0.44);
    for (const x of [-0.45, -0.15, 0.15, 0.45]) P.block(x, -0.235, 0.04, 0.02, 0.56, '#c98a2a', 0.46);
    for (const y of [0.62, 0.82]) P.block(0, -0.235, 1.35, 0.02, 0.04, '#c98a2a', y);
  },
  homes_muffin_mailbox: (P) => { // 블루베리 머핀 우체통: 나무 받침 · 기둥 + 파란 우체통 + 앞(+z) 빈 크림 이름판 · 빨간 점(글자 없음) + 청록 머핀 꼭대기 · 블루베리 — 실물 GLB 처럼 0.63 × 0.66 · 1.3 안
    P.block(0, 0, 0.26, 0.26, 0.05, WOOD_D);
    P.post(0, 0, 0.62, WOOD, 0.05, 0.05);
    P.block(0, 0, 0.56, 0.6, 0.42, '#2f5fd0', 0.66);
    P.block(0, 0.305, 0.3, 0.02, 0.1, CREAM, 0.82);
    P.ball(-0.08, 0.87, 0.32, 0.03, '#e04050');
    P.add(P.kitBall, '#4fb8b0', [0, 1.13, 0], [0.31, 0.15, 0.32]);
    for (const [x, z] of [[0.1, 0.12], [-0.12, 0.05], [0.02, -0.14], [-0.05, 0.18]]) P.ball(x, 1.22, z, 0.045, '#3a3a9a');
  },
  homes_cupcake_topiary: (P) => { // 컵케이크 토피어리: 복숭아색 받침 컵 + 잎 크림 + 줄기 + 둥근 잎 공 + 꼭대기 빨간 체리 — 실물 GLB 처럼 0.61 × 0.61 · 1.0 안
    P.add(P.kitCyl, '#e08a6a', [0, 0.15, 0], [0.24, 0.3, 0.24]);
    P.add(P.kitBall, '#7cc060', [0, 0.36, 0], [0.29, 0.13, 0.29]);
    P.post(0, 0, 0.2, '#8a5a3a', 0.035, 0.45);
    P.ball(0, 0.78, 0, 0.17, '#6cb850');
    P.ball(0, 0.95, 0, 0.05, '#e04050');
  },
  // ── Tripo 08:16 대기열 4종(Drive 23:16 UTC 반입): GLB 를 못 읽을 때의 코드 도형, 실물 GLB 의 비율 · 자리 상자 그대로 ──
  plaza_macaron_lamp: (P) => { // 마카롱 가로등: 주황 받침 · 기둥 + 노란 등 + 분홍 마카롱 갓(크림 속) — 실물 GLB 처럼 0.84 × 0.8 · 1.9 안
    P.add(P.kitCyl, '#d9763a', [0, 0.06, 0], [0.28, 0.12, 0.27]);
    P.post(0, 0, 1.1, '#d9763a', 0.07, 0.12);
    P.add(P.kitCyl, '#d9763a', [0, 1.25, 0], [0.22, 0.08, 0.22]);
    P.ball(0, 1.42, 0, 0.26, '#f3e48a', { emissive: 0x6b5a20 });
    P.add(P.kitCyl, '#ee6a86', [0, 1.6, 0], [0.39, 0.12, 0.38]);
    P.add(P.kitCyl, '#f2c9a0', [0, 1.69, 0], [0.4, 0.06, 0.39]);
    P.add(P.kitBall, '#ee6a86', [0, 1.75, 0], [0.38, 0.13, 0.37]);
  },
  homes_croissant_stop: (P) => { // 크루아상 버스정류장: 짙은 나무 틀(옆 빈 판) + 크루아상 지붕 + 빵 벤치 + 왼쪽 앞 둥근 표지 — 실물 GLB 처럼 1.8 × 0.8 · 1.55 안
    for (const s of [-1, 1]) { P.post(s * 0.66, -0.1, 1.04, '#6b3f2a', 0.06); P.block(s * 0.66, -0.1, 0.05, 0.48, 0.9, '#d8b48a', 0.08); }
    P.block(0, -0.1, 1.42, 0.5, 0.06, '#6b3f2a', 1.0);
    P.add(P.kitBall, '#e9a530', [0, 1.22, -0.02], [0.88, 0.3, 0.37]);
    for (const x of [-0.55, 0, 0.55]) P.add(P.kitBall, '#f0b445', [x, 1.3, -0.02], [0.24, 0.24, 0.3]);
    P.block(0, 0.02, 1.0, 0.32, 0.06, '#e0a050', 0.36);
    for (const s of [-1, 1]) P.block(s * 0.4, 0.02, 0.08, 0.28, 0.36, '#c98a3a');
    P.post(-0.76, 0.2, 0.56, '#6b3f2a', 0.035);
    P.add(P.kitCyl, '#f2d9a8', [-0.76, 0.7, 0.2], [0.13, 0.03, 0.13], [Math.PI / 2, 0, 0]);
  },
  shops_baguette_sign: (P) => { // 바게트 이정표: 갈색 받침 + 바게트 기둥 + 앞(+z) 화살표 판 셋(빈 연보라 판) — 실물 GLB 처럼 0.6 × 0.56 · 1.5 안
    P.add(P.kitCyl, '#7a4630', [0, 0.03, 0], [0.27, 0.06, 0.26]);
    P.add(P.kitCyl, '#e3a23a', [0.02, 0.73, -0.04], [0.12, 1.34, 0.12]);
    P.add(P.kitBall, '#e8a840', [0.02, 1.4, -0.04], [0.12, 0.1, 0.12]);
    for (const y of [0.5, 0.76, 1.02]) { P.block(0, 0.1, 0.52, 0.05, 0.16, '#e0b070', y); P.block(0, 0.13, 0.26, 0.02, 0.11, '#b8b0d8', y + 0.025); }
  },
  park_roll_tunnel: (P) => { // 롤케이크 터널: 누운 롤케이크(x 방향) + 양 끝 소용돌이 단면 + 위 분홍 크림 · 장미 크림 — 실물 GLB 처럼 1.5 × 1.03 · 0.98 안
    P.add(P.kitCyl, '#d98a5a', [0, 0.47, 0], [0.47, 1.4, 0.47], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) P.add(P.kitCyl, '#f2c46a', [s * 0.71, 0.47, 0], [0.42, 0.04, 0.42], [0, 0, Math.PI / 2]);
    P.add(P.kitBall, '#f08ab0', [0, 0.8, 0], [0.62, 0.14, 0.4]);
    for (const s of [-1, 1]) P.ball(s * 0.35, 0.89, 0, 0.07, '#e0407e');
  },
  // ── Tripo 08:29 대기열 4종(Drive 23:29 UTC 반입): GLB 를 못 읽을 때의 코드 도형, 실물 GLB 의 비율 · 자리 상자 그대로 ──
  homes_cookie_clock: (P) => { // 쿠키 시계탑: 쌓은 초코칩 쿠키 + 아이싱 띠 + 앞(+z) 둥근 시계판(눈금만) · 아치 문 + 위 크림 · 체리 — 실물 GLB 처럼 1.6 × 1.56 · 2.2 안
    P.add(P.kitCyl, '#e0a040', [0, 0.25, 0], [0.74, 0.5, 0.73]);
    P.add(P.kitCyl, '#f3e2c0', [0, 0.56, 0], [0.76, 0.12, 0.75]);
    P.add(P.kitCyl, '#eab040', [0, 0.92, 0], [0.7, 0.6, 0.69]);
    P.add(P.kitCyl, '#e8a838', [0, 1.5, 0], [0.66, 0.56, 0.65]);
    P.ball(0, 1.86, 0, 0.3, '#f3e2c0'); P.ball(0, 2.06, 0, 0.1, '#c0583a');
    P.add(P.kitCyl, '#e8a838', [0, 1.4, 0.6], [0.44, 0.06, 0.44], [Math.PI / 2, 0, 0]);
    P.add(P.kitCyl, '#f6e2b0', [0, 1.4, 0.64], [0.36, 0.03, 0.36], [Math.PI / 2, 0, 0]);
    P.block(0, 0.66, 0.06, 0.02, 0.24, '#6b3f2a', 1.3); P.block(0.06, 0.66, 0.16, 0.02, 0.05, '#6b3f2a', 1.38);
    P.block(0, 0.68, 0.38, 0.06, 0.44, '#8a4a30', 0.02);
    for (const [x, y, z] of [[-0.5, 0.3, 0.5], [0.55, 0.85, 0.42], [-0.45, 1.6, 0.42], [0.4, 0.25, -0.6]]) P.ball(x, y, z, 0.06, '#5a3a2a');
  },
  homes_milk_tower: (P) => { // 우유병 급수탑: 나무 네 다리 · 앞 사다리 + 둥근 받침 + 우유병(라벨 없음) · 노란 뚜껑 — 실물 GLB 처럼 1.1 × 1.1 · 2.4 안
    for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) P.post(x, z, 1.22, '#b0603a', 0.05);
    for (const y of [0.4, 0.6, 0.8, 1.0]) P.block(-0.2, 0.42, 0.24, 0.04, 0.035, '#e8c8b8', y);
    P.add(P.kitCyl, '#a85a36', [0, 1.26, 0], [0.5, 0.08, 0.5]);
    P.add(P.kitCyl, '#ece4ec', [0, 1.74, 0], [0.37, 0.9, 0.37]);
    P.add(P.kitBall, '#ece4ec', [0, 2.18, 0], [0.37, 0.12, 0.37]);
    P.add(P.kitCyl, '#e8c878', [0, 2.32, 0], [0.24, 0.12, 0.24]);
  },
  park_cheese_slide: (P) => { // 치즈 웨지 미끄럼틀(앞뒤 z 방향, 자리에서 90° 돌림): 양옆 치즈 웨지 판 + 기운 미끄럼판(+z 로 내려감) + 뒤(-z) 나무 계단 — 실물 GLB 처럼 0.88 × 2.0 · 1.22 안
    for (const s of [-1, 1]) {
      P.block(s * 0.38, -0.42, 0.08, 0.5, 1.1, '#f0b030'); P.block(s * 0.38, 0.05, 0.08, 0.45, 0.72, '#f0b030'); P.block(s * 0.38, 0.6, 0.08, 0.66, 0.26, '#f0b030');
    }
    P.block(0, 0.175, 0.6, 1.79, 0.06, '#f5c040', 0.57, [0.526, 0, 0]);
    for (const [z, y] of [[-0.9, 0], [-0.82, 0.3], [-0.74, 0.6]]) P.block(0, z, 0.6, 0.18, 0.12, '#8a5a3a', y);
    for (const s of [-1, 1]) P.post(s * 0.3, -0.62, 0.14, '#b07040', 0.04, 1.08);
  },
  park_jam_greenhouse: (P) => { // 딸기잼 병 온실: 빨간 받침 + 유리 잼 병(라벨 없음) + 체크무늬 천 뚜껑 · 꼭지 + 앞(+z) 아치 문 · 안 딸기 — 실물 GLB 처럼 1.42 × 1.45 · 1.6 안
    P.add(P.kitCyl, '#e04040', [0, 0.06, 0], [0.7, 0.12, 0.71]);
    P.add(P.kitCyl, '#e6eef0', [0, 0.66, 0], [0.62, 1.06, 0.63]);
    P.add(P.kitCyl, '#f4a0a0', [0, 1.22, 0], [0.66, 0.12, 0.67]);
    P.add(P.kitBall, '#e84848', [0, 1.3, 0], [0.62, 0.16, 0.63]);
    P.ball(0, 1.48, 0, 0.1, '#e04040');
    P.block(0, 0.64, 0.46, 0.06, 0.72, '#f0a860', 0.12);
    P.block(0, 0.66, 0.34, 0.04, 0.6, '#b8d8a0', 0.14);
    for (const x of [-0.1, 0.1]) P.ball(x, 0.3, 0.66, 0.06, '#d83a3a');
  },
  // ── Tripo 08:43 대기열 3종(Drive 23:43 UTC 반입): GLB 를 못 읽을 때의 코드 도형, 실물 GLB 의 비율 · 자리 상자 그대로 ──
  park_waffle_wheel: (P) => { // 와플 대관람차: 와플 받침 + 앞뒤 A자 다리 + 와플 바퀴(둥근 테 · 바큇살 · 가운데 축) + 매달린 작은 곤돌라 6 — 바퀴 면이 앞(+z) · 실물 GLB 처럼 2.0 × 0.88 · 2.0 안
    P.block(0, 0, 1.3, 0.8, 0.1, '#e0a050');
    for (const z of [-0.3, 0.3]) for (const s of [-1, 1]) P.block(s * 0.31, z, 0.08, 0.08, 1.04, '#d89a50', 0.06, [0, 0, s * 0.5]);
    P.add(P.kitTorus, '#eab050', [0, 1.03, 0], [0.86, 0.86, 1.6]); P.add(P.kitTorus, '#eab050', [0, 1.03, 0], [0.86, 0.86, 1.6], [0, 0, Math.PI]);
    for (let i = 0; i < 6; i++) P.block(0, 0, 0.05, 0.06, 1.66, '#e8b868', 1.03 - 0.83, [0, 0, (i * Math.PI) / 6]);
    P.add(P.kitCyl, '#d89040', [0, 1.03, 0], [0.12, 0.5, 0.12], [Math.PI / 2, 0, 0]);
    const G = ['#f3e2c0', '#e86a5a', '#a8c8e0', '#f3e2c0', '#b8e0a8', '#f4b8c8'];
    for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + (i * Math.PI) / 3, x = Math.cos(a) * 0.74, y = 1.03 + Math.sin(a) * 0.74; P.block(x, 0, 0.2, 0.2, 0.18, G[i], y - 0.2); }
  },
  park_acorn_library: (P) => { // 도토리 도서관: 둥근 도토리 몸통 + 갈색 도토리 모자 지붕 · 꼭지 + 앞(+z) 아치 문 · 창 + 앞 왼쪽 펼친 책 받침대(빈 쪽, 글자 없음) — 실물 GLB 처럼 1.35 × 1.23 · 1.2 안
    P.add(P.kitCyl, '#7a3a28', [0, 0.04, 0], [0.62, 0.08, 0.56]);
    P.add(P.kitBall, '#e8963a', [0, 0.42, 0], [0.56, 0.42, 0.5]);
    P.add(P.kitBall, '#7a3a28', [0, 0.84, 0], [0.64, 0.2, 0.58]);
    P.add(P.kitCyl, '#7a3a28', [0, 1.1, 0], [0.07, 0.2, 0.07]);
    P.block(0.12, 0.47, 0.26, 0.06, 0.36, '#7a3a28', 0.04);
    P.block(-0.26, 0.4, 0.14, 0.04, 0.14, '#f0b860', 0.44);
    P.post(-0.48, 0.42, 0.42, '#7a3a28', 0.03); P.block(-0.48, 0.44, 0.36, 0.24, 0.04, '#f6e6c0', 0.44, [-0.3, 0, 0]);
    for (const x of [-0.56, 0.56]) P.ball(x, 0.1, 0.32, 0.08, '#8aa848');
  },
  plaza_meringue_lookout: (P) => { // 머랭 구름 전망대: 머랭 받침 + 둥근 크림 기둥 · 둘레 나선 계단 + 위 구름 머랭 전망대 · 난간 · 작은 망원경 — 실물 GLB 처럼 1.03 × 0.95 · 2.2 안
    P.add(P.kitBall, '#fbf4ea', [0, 0.14, 0], [0.5, 0.16, 0.46]);
    P.add(P.kitCyl, '#f6eadc', [0, 0.9, 0], [0.22, 1.5, 0.22]);
    for (let i = 0; i < 8; i++) { const a = i * 0.9, y = 0.3 + i * 0.17; P.block(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.16, 0.16, 0.04, '#e8b8a8', y, [0, -a, 0]); }
    P.add(P.kitBall, '#fffaf2', [0, 1.72, 0], [0.5, 0.18, 0.46]);
    P.add(P.kitCyl, '#f4c8b8', [0, 1.92, 0], [0.4, 0.16, 0.38]);
    P.add(P.kitCyl, '#c89060', [0.14, 2.04, 0.12], [0.04, 0.22, 0.04], [0.9, 0, 0.3]);
    for (const [x, z] of [[-0.28, -0.18], [0.3, -0.2], [-0.32, 0.16]]) P.ball(x, 1.86, z, 0.12, '#ffffff');
  },
  // ── Tripo 09:00 확정 4종(Drive 00:00 UTC 반입): GLB 를 못 읽을 때의 코드 도형, 실물 GLB 의 비율 · 자리 상자 그대로 ──
  plaza_popcorn_cart: (P) => { // 팝콘 수레: 노란 수레 상자 + 앞(+z) 큰 바퀴 · 뒤 작은 바퀴 + 위 팝콘 더미 + 네 기둥 + 빨강 · 노랑 둥근 차양 + 오른쪽(+x) 빈 메뉴판(글자 없음) — 실물 GLB 처럼 0.88 × 0.8 · 0.97 안
    P.block(0, 0, 0.56, 0.36, 0.26, '#eab030', 0.1);
    P.add(P.kitCyl, '#b0502a', [0.08, 0.15, 0.2], [0.14, 0.03, 0.14], [Math.PI / 2, 0, 0]);
    for (const x of [-0.22, 0.22]) P.ball(x, 0.05, -0.12, 0.05, '#a0482a');
    P.add(P.kitBall, '#f6dc8a', [0, 0.38, 0], [0.24, 0.08, 0.14]);
    for (const x of [-0.24, 0.24]) for (const z of [-0.14, 0.14]) P.post(x, z, 0.36, '#80b8a8', 0.015, 0.36);
    P.add(P.kitBall, '#f0b030', [0, 0.78, 0], [0.39, 0.14, 0.39]);
    P.add(P.kitBall, '#e8502a', [0, 0.84, 0], [0.26, 0.1, 0.26]);
    P.ball(0, 0.94, 0, 0.03, '#f3e2c0');
    P.block(0.4, 0.02, 0.03, 0.16, 0.2, '#c0402a', 0.2); P.block(0.42, 0.02, 0.01, 0.12, 0.15, '#f6e2b0', 0.225);
  },
  plaza_donut_carousel: (P) => { // 도넛 회전목마: 와플 원판 받침 + 가운데 분홍 기둥 + 둘레 기둥 넷 + 위 분홍 아이싱 도넛 지붕 · 꼭지 + 받침 위 찻잔 자리 6 — 실물 GLB 처럼 1.1 × 1.07 · 1.19 안
    P.add(P.kitCyl, '#d9783a', [0, 0.05, 0], [0.5, 0.1, 0.49]);
    P.add(P.kitCyl, '#eab060', [0, 0.12, 0], [0.47, 0.05, 0.46]);
    P.add(P.kitCyl, '#e86a8a', [0, 0.45, 0], [0.09, 0.62, 0.09]);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; P.post(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.6, '#e8b860', 0.02, 0.14); }
    P.add(P.kitBall, '#d9a050', [0, 0.82, 0], [0.54, 0.1, 0.52]);
    P.add(P.kitBall, '#ef6a90', [0, 0.92, 0], [0.5, 0.16, 0.49]);
    P.ball(0, 1.1, 0, 0.07, '#ef6a90');
    const C = ['#f4e4e0', '#f0a0b8', '#f4e4e0', '#e8a060', '#f4e4e0', '#f0a0b8'];
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; P.add(P.kitCyl, C[i], [Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3], [0.07, 0.1, 0.07]); }
  },
  park_pudding_pond: (P) => { // 푸딩 연못 스푼 다리: 둥근 파란 연못 접시 + 가운데 커스터드 푸딩 · 캐러멜 + 위에 비스듬히 걸친 스푼 + 앞 왼쪽(-x, +z) 나무 계단 · 연잎 — 실물 GLB 처럼 1.4 × 1.41 · 0.71 안
    P.add(P.kitCyl, '#3a8ed0', [0, 0.05, 0], [0.68, 0.1, 0.68]);
    P.add(P.kitCyl, '#8ad0e8', [0, 0.105, 0], [0.42, 0.02, 0.42]);
    P.add(P.kitCyl, '#f0c060', [0, 0.3, 0], [0.32, 0.4, 0.32]);
    P.add(P.kitCyl, '#e07020', [0, 0.52, 0], [0.3, 0.06, 0.3]);
    P.block(0.12, -0.12, 0.08, 0.9, 0.03, '#3a3a42', 0.53, [0, 0.7, 0]);
    P.add(P.kitBall, '#3a3a42', [0.36, 0.6, -0.32], [0.16, 0.05, 0.11], [0, 0.7, 0]);
    for (let i = 0; i < 3; i++) P.block(-0.45 + i * 0.08, 0.42 - i * 0.08, 0.26, 0.1, 0.06 + i * 0.07, '#b8603a', 0, [0, 0.7, 0]);
    for (const [x, z] of [[0.5, -0.3], [-0.3, 0.45]]) P.add(P.kitCyl, '#78c050', [x, 0.12, z], [0.08, 0.02, 0.06]);
  },
  homes_honey_house: (P) => { // 꿀단지 오두막: 풀밭 받침 + 둥근 꿀단지 몸통 + 흘러내린 꿀 띠 + 위 단지 입구 테 + 앞(+z) 아치 나무 문 · 오른쪽 육각 창 + 둘레 꽃 — 실물 GLB 처럼 1.2 × 1.13 · 0.96 안
    P.add(P.kitCyl, '#78b048', [0, 0.025, 0], [0.6, 0.05, 0.56]);
    P.add(P.kitBall, '#e8a018', [0, 0.44, 0], [0.5, 0.42, 0.47]);
    P.add(P.kitCyl, '#f0b828', [0, 0.74, 0], [0.42, 0.1, 0.4]);
    P.add(P.kitCyl, '#f4c040', [0, 0.88, 0], [0.32, 0.08, 0.3]);
    P.block(-0.14, 0.43, 0.26, 0.06, 0.4, '#a85a30', 0.04);
    P.block(0.26, 0.38, 0.16, 0.05, 0.16, '#a85a30', 0.4);
    for (const [x, z, c] of [[-0.45, 0.35, '#ffffff'], [0.4, 0.42, '#f4d040'], [0.5, -0.2, '#ffffff'], [-0.5, -0.25, '#f6c0a0']]) P.ball(x, 0.07, z, 0.05, c);
  },
  // ── Tripo 08:56 배치(Drive 00:18 UTC 반입): GLB 를 못 읽을 때의 코드 도형, 실물 GLB 의 비율 · 자리 상자 그대로 ──
  homes_cupcake_balloon: (P0) => { // 컵케이크 열기구: 땅에 놓인 와플 바구니 + 빵 · 레몬 + 줄 넷 + 분홍 크림 풍선 · 아래 목 + 위 체리 · 꼭지 + 스프링클 — 1.2 × 1.19 · 1.86 으로 그린 것을 5/6 로 줄여 자리 상자 1.0 × 0.99 · 1.55 안
    const P = shrink(P0, 5 / 6);
    P.add(P.kitCyl, '#d98a3a', [0, 0.18, 0], [0.26, 0.36, 0.26]);
    P.add(P.kitCyl, '#e8a050', [0, 0.37, 0], [0.28, 0.04, 0.28]);
    for (const [x, z, c] of [[-0.1, 0.05, '#e0a050'], [0.1, -0.04, '#f4d040'], [0.02, 0.12, '#d9903a'], [-0.04, -0.12, '#f4d040']]) P.ball(x, 0.42, z, 0.08, c);
    for (const x of [-0.14, 0.14]) for (const z of [-0.14, 0.14]) P.post(x, z, 0.32, '#5a4a3a', 0.012, 0.4);
    P.add(P.kitCyl, '#e05a6a', [0, 0.76, 0], [0.16, 0.06, 0.16]);
    P.add(P.kitBall, '#f08a9a', [0, 1.2, 0], [0.56, 0.5, 0.56]);
    for (const [x, y, z, c] of [[0.3, 1.45, 0.38, '#f6c060'], [-0.42, 1.2, 0.3, '#d8302a'], [0.48, 1.05, -0.1, '#f6c060'], [-0.2, 1.5, -0.42, '#e8803a'], [0.1, 1.0, 0.54, '#d8302a']]) P.ball(x, y, z, 0.035, c);
    P.ball(0, 1.76, 0, 0.08, '#d8202a'); P.post(0, 0, 0.03, '#4a2a1a', 0.01, 1.82);
  },
  homes_gingerbread_windmill: (P) => { // 진저브레드 풍차: 둥근 쿠키 받침 + 진저브레드 몸통 · 둥근 지붕 + 아이싱 띠 · 아치 문 · 창 + 앞(+z) 날개 넷 · 가운데 축 — 실물 GLB 처럼 1.3 × 1.29 · 1.65 안
    P.add(P.kitCyl, '#c8742e', [0, 0.04, 0], [0.6, 0.08, 0.6]);
    P.add(P.kitCyl, '#c8742e', [0, 0.5, -0.02], [0.42, 0.84, 0.42]);
    P.add(P.kitBall, '#c06a28', [0, 0.92, -0.02], [0.42, 0.36, 0.42]);
    P.add(P.kitCyl, '#f6e2b8', [0, 0.95, -0.02], [0.43, 0.03, 0.43]);
    P.block(0, 0.4, 0.22, 0.04, 0.3, '#f6e2b8', 0.08); P.block(0, 0.42, 0.14, 0.03, 0.24, '#8a4a22', 0.08);
    P.block(0, 0.42, 0.14, 0.03, 0.14, '#f6e2b8', 0.52);
    for (const r of [Math.PI / 4, -Math.PI / 4]) P.block(0, 0.48, 0.14, 0.04, 0.9, '#b8662a', 0.5, [0, 0, r]);
    P.ball(0, 0.95, 0.5, 0.07, '#e8b878');
  },
  homes_shortcake_cottage: (P) => { // 딸기 쇼트케이크 오두막: 풀밭 받침 + 크림 스펀지 몸통 · 분홍 크림 띠 + 분홍 크림 둥근 지붕 + 꼭대기 · 처마 딸기 + 앞(+z) 아치 나무 문 · 창 — 실물 GLB 처럼 1.2 × 1.18 · 1.11 안
    P.add(P.kitCyl, '#8fcf6a', [0, 0.03, 0], [0.58, 0.06, 0.58]);
    P.add(P.kitCyl, '#f8e6c6', [0, 0.36, 0], [0.42, 0.6, 0.42]);
    P.add(P.kitCyl, '#ff9fb6', [0, 0.38, 0], [0.43, 0.06, 0.43]);
    P.add(P.kitBall, '#ffb3c6', [0, 0.68, 0], [0.48, 0.3, 0.48]);
    P.ball(0, 1.02, 0, 0.08, '#e8384f');
    for (const [x, z] of [[0.3, 0.22], [-0.3, 0.22], [0.3, -0.22], [-0.3, -0.22]]) P.ball(x, 0.82, z, 0.05, '#e8384f');
    P.block(0, 0.42, 0.2, 0.03, 0.28, '#a8643a', 0.06);
    for (const s of [-1, 1]) P.block(s * 0.25, 0.34, 0.1, 0.03, 0.1, '#bfe3f2', 0.4);
  },
  park_lemon_boat: (P0) => { // 레몬 타르트 배: 둥근 나무 배 + 초록 테 · 노란 타르트 속 + 돛대 + 배 길이(z) 쪽을 보는 레몬 조각 돛 + 꼭대기 노란 깃발 — 0.62 × 1.05 · 0.99 로 그린 것을 1.25 배로 키워 자리 상자 0.78 × 1.31 · 1.24 안(오리배와 비슷한 크기)
    const P = shrink(P0, 1.25);
    P.add(P.kitBall, '#a8643a', [0, 0.2, 0], [0.29, 0.2, 0.5]);
    P.add(P.kitCyl, '#6cc04a', [0, 0.34, 0], [0.27, 0.03, 0.46]);
    P.add(P.kitCyl, '#ffd84a', [0, 0.36, 0], [0.22, 0.03, 0.4]);
    P.add(P.kitCyl, '#8a4a22', [0, 0.6, -0.02], [0.025, 0.5, 0.025]);
    P.add(P.kitCyl, '#8a4a22', [0, 0.66, -0.02], [0.25, 0.04, 0.25], [Math.PI / 2, 0, 0]);
    P.add(P.kitCyl, '#ffd84a', [0, 0.66, -0.015], [0.21, 0.046, 0.21], [Math.PI / 2, 0, 0]);
    P.add(P.kitCone, '#ffd84a', [0.05, 0.93, -0.02], [0.03, 0.08, 0.02], [0, 0, -Math.PI / 2]);
  },
  // 12-14 정기 체크 지면 2차(Tripo): 버섯 의자 · 돌우물 · 피크닉 돗자리 · 흰 울타리 — GLB 가 없거나 깨지면 그리는 도형, 실물 GLB 자리 상자 안
  park_mushroom_stools: (P) => { // 빨간 버섯 의자 셋: 풀밭 받침 + 흰 줄기 + 빨간 갓 · 흰 점 — 1.0 × 0.93 · 0.6 안
    P.add(P.kitCyl, '#8fcf6a', [0, 0.02, 0], [0.46, 0.04, 0.44]);
    for (const [x, z, h, r] of [[-0.22, -0.12, 0.42, 0.24], [0.24, -0.15, 0.32, 0.2], [0.02, 0.24, 0.22, 0.16]]) {
      P.post(x, z, h, '#f6efe2', r * 0.38, 0.04);
      P.add(P.kitBall, '#e8443a', [x, h + 0.04, z], [r, r * 0.58, r]);
      for (const [u, v] of [[-0.4, 0.2], [0.35, 0.3], [0, -0.45]]) P.ball(x + u * r, h + 0.04 + r * 0.42, z + v * r, r * 0.16, '#fff8ee');
    }
  },
  park_stone_well: (P) => { // 꽃 두른 돌우물: 풀밭 받침 · 둘레 꽃 + 회색 돌 우물통 · 물 + 나무 기둥 둘 · 빨간 지붕 — 1.0 × 0.99 · 1.0 안
    P.add(P.kitCyl, '#8fcf6a', [0, 0.03, 0], [0.48, 0.06, 0.47]);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; P.ball(Math.cos(a) * 0.39, 0.1, Math.sin(a) * 0.38, 0.06, BLOOM[i % BLOOM.length]); }
    P.add(P.kitCyl, '#a9a59c', [0, 0.26, 0], [0.28, 0.42, 0.28]);
    P.add(P.kitCyl, '#3b6f8f', [0, 0.475, 0], [0.22, 0.02, 0.22]);
    for (const s of [-1, 1]) P.post(s * 0.25, 0, 0.42, '#8a5a3a', 0.035, 0.47);
    P.block(0, 0, 0.18, 0.04, 0.04, '#8a5a3a', 0.76);
    for (const s of [-1, 1]) P.block(0, s * 0.15, 0.7, 0.34, 0.05, '#c8553d', 0.86, [s * 0.45, 0, 0]);
  },
  park_picnic_set: (P) => { // 피크닉 돗자리: 빨간 체크 돗자리 + 나무 바구니 · 손잡이 · 빵 + 흰 접시 둘 — 1.2 × 1.21 · 0.55 안
    P.block(0, 0, 1.12, 1.12, 0.03, '#e05a5a');
    for (const u of [-0.36, 0, 0.36]) { P.block(u, 0, 0.12, 1.12, 0.006, '#fff1ec', 0.03); P.block(0, u, 1.12, 0.12, 0.006, '#fff1ec', 0.03); }
    P.block(0.18, -0.12, 0.4, 0.28, 0.24, '#c98a4a', 0.03);
    P.add(P.kitTorus, '#a8643a', [0.18, 0.27, -0.12], [0.15, 0.15, 0.15]);
    for (const x of [0.08, 0.26]) P.add(P.kitBall, '#e9a95a', [x, 0.29, -0.12], [0.1, 0.05, 0.07]);
    for (const [x, z] of [[-0.28, 0.24], [-0.02, 0.32]]) P.add(P.kitCyl, '#ffffff', [x, 0.045, z], [0.12, 0.015, 0.12]);
  },
  homes_picket_fence: (P) => { // 꽃 핀 흰 울타리: 풀밭 띠 + 흰 말뚝 일곱(뾰족 끝) · 가로대 둘 + 앞(+z) 꽃 — 1.3 × 0.56 · 0.8 안
    P.block(0, 0, 1.28, 0.52, 0.04, '#8fcf6a');
    for (let i = 0; i < 7; i++) { const x = -0.57 + i * 0.19; P.block(x, -0.06, 0.1, 0.04, 0.62, '#fbfaf5', 0.04); P.block(x, -0.06, 0.07, 0.04, 0.07, '#fbfaf5', 0.64, [0, 0, Math.PI / 4]); }
    for (const y of [0.2, 0.48]) P.block(0, -0.09, 1.24, 0.03, 0.06, '#fbfaf5', y);
    for (let i = 0; i < 7; i++) P.ball(-0.54 + i * 0.18, 0.1, 0.12, 0.06, BLOOM[i % BLOOM.length]);
  },
  homes_rose_arch: (P) => { // 장미 아치: 풀밭 받침 + 나무 격자 기둥 둘 · 위 가로대 + 덩굴 잎 · 빨간 장미 — 1.1 × 1.06 · 1.1 안
    P.add(P.kitCyl, '#8fcf6a', [0, 0.03, 0], [0.52, 0.06, 0.5]);
    for (const s of [-1, 1]) {
      for (const z of [-0.13, 0.13]) P.post(s * 0.4, z, 0.92, '#b07a4a', 0.03, 0.06);
      for (const y of [0.32, 0.62]) P.block(s * 0.4, 0, 0.06, 0.32, 0.03, '#b07a4a', y);
    }
    P.block(0, 0, 0.92, 0.34, 0.05, '#b07a4a', 0.98);
    for (let i = 0; i < 9; i++) { const u = -0.4 + i * 0.1, y = Math.abs(u) > 0.35 ? 0.5 + (i % 2) * 0.25 : 1.0; P.ball(u, y, i % 2 ? 0.12 : -0.12, 0.07, '#5fa04a'); }
    for (const [x, y, z] of [[-0.4, 0.42, 0.15], [-0.4, 0.78, -0.15], [-0.22, 1.02, 0.14], [0, 1.03, -0.13], [0.2, 1.02, 0.15], [0.4, 0.66, 0.15], [0.4, 0.3, -0.15]]) P.ball(x, y, z, 0.06, '#d6334a');
  },
  farm_flower_barrow: (P) => { // 꽃 손수레: 풀밭 받침 + 나무 통(앞 바퀴 하나 · 뒤 다리 둘 · 손잡이 둘) + 위 꽃 무더기 — 1.0 × 1.05 · 0.47 안
    P.add(P.kitCyl, '#8fcf6a', [0, 0.02, 0], [0.48, 0.04, 0.5]);
    P.add(P.kitCyl, '#7a4f32', [0, 0.11, -0.36], [0.09, 0.05, 0.09], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) { P.post(s * 0.2, 0.18, 0.14, '#8a5a3a', 0.025, 0.04); P.block(s * 0.17, 0.36, 0.04, 0.3, 0.04, '#8a5a3a', 0.2, [0.35, 0, 0]); }
    P.block(0, -0.04, 0.5, 0.52, 0.16, WOOD, 0.14);
    for (let i = 0; i < 8; i++) P.ball(-0.18 + (i % 4) * 0.12, 0.36, -0.2 + Math.floor(i / 4) * 0.2, 0.07, BLOOM[i % BLOOM.length]);
    for (const [x, z] of [[-0.16, -0.06], [0.16, 0.08]]) P.ball(x, 0.33, z, 0.08, LEAF);
  },
};
export const TOWN_RECIPES = Object.keys(RECIPES);

function buildCode(THREE, kit, id) {
  const root = new THREE.Group();
  const P = maker(THREE, kit, root);
  P.kitBall = kit.ball(); P.kitCyl = kit.cyl(); P.kitCone = kit.cone(); P.kitTorus = kit.torus();
  RECIPES[id](P);
  return root;
}

/**
 * GLB 장면을 소품 자리에 맞춘다: 바닥 가운데를 원점에, foot(땅 소품) 또는 fit(벽 · 공중 소품)의 폭 · 깊이와 h 안에 들어가게 같은 비율로 줄인다.
 * tilt: 재기 전에 모델을 돌리는 각 [x, y, z](세워진 판을 눕힐 때), sink: 맞춘 뒤 땅에 묻는 깊이(지면 장식 TOWN_GROUND_GLB)
 */
function fitGLB(THREE, scene, def) {
  const model = scene.clone(true);
  if (def.tilt) { model.rotation.set(...def.tilt); model.updateMatrixWorld(true); }
  // 기울인 모델은 정점으로 잰다(precise) — 90° 가 아닌 각(흙길 조각 -79.4°)이면 도형 상자를 돌린 상자가 실물보다 커서 높이 · 묻는 깊이가 어긋난다
  const box = new THREE.Box3().setFromObject(model, !!def.tilt), size = box.getSize(new THREE.Vector3());
  const wd = def.foot || def.fit;
  const lim = [wd?.[0] ?? Infinity, def.h ?? Infinity, wd?.[1] ?? Infinity];
  const s = Math.min(lim[0] / (size.x || 1), lim[1] / (size.y || 1), lim[2] / (size.z || 1));
  const k = Number.isFinite(s) && s > 0 ? s : 1;
  model.scale.multiplyScalar(k);
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x * k, -box.min.y * k - (def.sink || 0), -c.z * k);
  const root = new THREE.Group(); root.add(model);
  return root;
}

/** 소품 하나: { obj(마을 좌표에 놓인 Group), src: 'glb' | 'code' } */
export function buildTownProp(THREE, kit, id, glbs = new Map(), over = null) {
  if (!TOWN_PROPS[id] || !RECIPES[id]) throw new Error(`알 수 없는 마을 소품: ${id}`);
  // over: 바닥 교체 GLB 가 있을 때 바뀌는 자리 (TOWN_BASE[..].glbProps[id] = { at?, dy? })
  const def = over ? { ...TOWN_PROPS[id], ...over } : TOWN_PROPS[id];
  const g = glbs.get(id);
  const obj = g ? fitGLB(THREE, g, def) : buildCode(THREE, kit, id);
  // 코드 도형은 자기 높이를 품고 있다(지붕 간판은 y 6.3 부터 그린다). GLB 는 바닥이 0 이라 벽 · 공중 소품은 y 로 올린다
  obj.position.set(def.at[0], (def.mount === 'water' ? 0.06 : g ? def.y || 0 : 0) + (def.dy || 0), def.at[1]);
  obj.rotation.y = def.rot || 0;
  obj.userData = { townProp: id, src: g ? 'glb' : 'code' };
  return { obj, src: g ? 'glb' : 'code' };
}

/** 구역 바닥 교체(TOWN_BASE): GLB 가 있으면 원래 자리(foot · h)에 맞춘 Group, 없으면 null → 마을이 원래 코드 도형을 그린다 */
export function buildTownBase(THREE, id, glbs = new Map()) {
  const def = TOWN_BASE[id];
  if (!def) throw new Error(`알 수 없는 마을 바닥 슬롯: ${id}`);
  const g = glbs.get(id);
  if (!g) return null;
  const obj = fitGLB(THREE, g, def);
  obj.position.set(def.at[0], 0, def.at[1]);
  obj.rotation.y = def.rot || 0;
  obj.userData = { townBase: id, src: 'glb' };
  return obj;
}

/**
 * 마을 모양 교체(TOWN_SHAPES, 가로수 · 빵 가로등): GLB 가 있으면 크기 s 인 원래 코드 도형 자리(foot × s · h × s)에 맞춘 복제본
 * (도형 · 재질은 받은 장면과 공유 → 여러 번 놓아도 메모리가 늘지 않는다), 없으면 null → 마을이 원래 코드 도형을 그린다
 */
export function buildTownShape(THREE, id, glbs = new Map(), x = 0, z = 0, s = 1, rot = 0) {
  const def = TOWN_SHAPES[id];
  if (!def) throw new Error(`알 수 없는 마을 모양 슬롯: ${id}`);
  const g = glbs.get(id);
  if (!g) return null;
  const obj = fitGLB(THREE, g, { foot: [def.foot[0] * s, def.foot[1] * s], h: def.h * s });
  obj.position.set(x, 0, z);
  obj.rotation.y = rot;
  obj.userData = { townShape: id, src: 'glb' };
  return obj;
}

/**
 * 지면 장식(TOWN_GROUND_GLB: 자갈 돌길 조각 · 들풀 꽃 패치 · 둥근 꽃밭) 복제본 하나: 크기 s 자리(foot × s · h × s)에 맞추고 tilt · sink 를 적용.
 * 도형 · 재질은 받은 장면과 공유. GLB 가 없으면 null — 코드 대체 없음(그 자리는 지면 묶음의 코드 잔디 그대로).
 */
export function buildTownGroundGLB(THREE, id, glbs = new Map(), x = 0, z = 0, rot = 0, s = 1) {
  const def = TOWN_GROUND_GLB[id] || TOWN_HAMLET_GLB[id]; // 마을 밖 이웃 동네(TOWN_HAMLET_GLB)도 같은 복제 방식
  if (!def) throw new Error(`알 수 없는 지면 장식 슬롯: ${id}`);
  const g = glbs.get(id);
  if (!g) return null;
  const obj = fitGLB(THREE, g, { foot: [def.foot[0] * s, def.foot[1] * s], h: def.h * s, tilt: def.tilt, sink: (def.sink || 0) * s });
  obj.position.set(x, 0, z);
  obj.rotation.y = rot;
  obj.userData = { townGround: id, src: 'glb', minLevel: def.minLevel || 0 };
  return obj;
}

/** 여러 소품을 한 Group 으로 (zoneProps 결과를 그대로 넘긴다) */
export function buildTownProps(THREE, kit, ids, glbs, over = {}) {
  const group = new THREE.Group();
  const src = {};
  for (const id of ids) { const r = buildTownProp(THREE, kit, id, glbs, over[id]); group.add(r.obj); src[id] = r.src; }
  return { group, src };
}

/**
 * 반입 문지기: town.json(manifest)을 보고 이 슬롯 GLB 를 읽으면 안 되는 이유. 읽어도 되면 null.
 * - rejected[id]: 지금 판이 검수에서 탈락 → 반입 금지
 * - recheck[id] = { rev, was: [예전 판 탈락 이유…], passed }: 예전 판이 탈락해서 다시 만든 슬롯.
 *   재생성본이 소품 검수를 통과했다는 기록(passed: 판 · 날짜 · 확인한 사람)이 비어 있으면 반입 금지.
 *   (파일명은 같은 이름으로 덮어쓰므로 파일만 봐서는 예전 판인지 모른다 → 사람 확인 기록으로 연다)
 * tools/check_glb.mjs 도 같은 함수로 막는다.
 */
export function townIntakeBlock(manifest, id) {
  const rej = manifest?.rejected?.[id];
  if (rej) return `탈락 · 반입 금지 (${String(rej).slice(0, 40)})`;
  const re = manifest?.recheck?.[id];
  if (re && !String(re.passed || '').trim()) return `재생성본 rev ${re.rev ?? '?'} 검수 통과 기록 없음 (예전 판 탈락: ${String([].concat(re.was || [])[0] || '?').slice(0, 30)})`;
  return null;
}

/**
 * 받은 텍스처 색 보정 (town.json grade[id]). GLB 파일은 받은 그대로(바이트 일치) 두고, 읽을 때 색 텍스처(baseColor)만 고친다.
 * 예: Tripo 우유병 분수는 텍스처가 거의 회색(채도 평균 0.16)이라 마을에서 옅게 보임 → 채도 · 대비를 조금 올림.
 * 순서는 sRGB 0~1 에서 채도(밝기 기준) → 감마 → 대비(pivot 기준) → 색 곱(tint). 범위를 벗어난 값 · 모르는 키는 보정 안 함(경고 한 줄).
 * 같은 판이 새로 오거나 감축본으로 덮어쓰면 grade 를 다시 본다(필요 없으면 지운다).
 */
export const TOWN_GRADE_LIMITS = { saturation: [0.5, 2.5], gamma: [0.5, 2], contrast: [0.5, 2], pivot: [0.2, 0.9], tint: [0.7, 1.3] };
export function townGradeCheck(g) {
  if (!g || typeof g !== 'object' || Array.isArray(g)) return '보정 값이 객체가 아님';
  for (const [k, v] of Object.entries(g)) {
    if (k.startsWith('_')) continue; // _note 같은 기록
    const lim = TOWN_GRADE_LIMITS[k];
    if (!lim) return `모르는 보정 키 ${k}`;
    const vals = k === 'tint' ? (Array.isArray(v) && v.length === 3 ? v : null) : [v];
    if (!vals) return 'tint 는 [r, g, b] 세 값';
    for (const x of vals) if (typeof x !== 'number' || !Number.isFinite(x) || x < lim[0] || x > lim[1]) return `${k} ${JSON.stringify(v)} 가 범위(${lim[0]}~${lim[1]}) 밖`;
  }
  return null;
}
/** RGBA 바이트 배열(sRGB)을 그 자리에서 보정한다. 알파는 그대로. */
export function townGradePixels(px, g) {
  const s = g.saturation ?? 1, gm = g.gamma ?? 1, c = g.contrast ?? 1, pv = g.pivot ?? 0.5;
  const [tr, tg, tb] = g.tint ?? [1, 1, 1];
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) lut[i] = i / 255;
  const tone = (v) => { v = v < 0 ? 0 : v > 1 ? 1 : v; return (Math.pow(v, gm) - pv) * c + pv; };
  const out = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
  for (let i = 0; i < px.length; i += 4) {
    const r = lut[px[i]], gg = lut[px[i + 1]], b = lut[px[i + 2]];
    const l = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
    px[i] = out(tone(l + (r - l) * s) * tr);
    px[i + 1] = out(tone(l + (gg - l) * s) * tg);
    px[i + 2] = out(tone(l + (b - l) * s) * tb);
  }
  return px;
}
/**
 * 장면의 색 텍스처(material.map)를 캔버스로 옮겨 보정하고 바꿔 끼운다. 같은 텍스처는 한 번만.
 * 반환: 보정한 텍스처 수. 캔버스가 없는 곳(노드 테스트)은 0 — 원본 그대로 그린다.
 */
export function townGradeScene(scene, g, doc = globalThis.document) {
  const make = (w, h) => {
    if (doc?.createElement) { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; }
    return typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : null;
  };
  const seen = new Set();
  let n = 0;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material || [])) {
      const tex = m?.map;
      if (!tex || seen.has(tex)) continue;
      seen.add(tex);
      const img = tex.image, w = img?.width, h = img?.height;
      if (!w || !h) continue;
      const cv = make(w, h), ctx = cv?.getContext('2d', { willReadFrequently: true });
      if (!ctx) continue;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, w, h);
      townGradePixels(data.data, g);
      ctx.putImageData(data, 0, 0);
      if (typeof img.close === 'function') img.close(); // ImageBitmap 은 메모리를 바로 푼다
      tex.image = cv; tex.needsUpdate = true; tex.userData.townGrade = { ...g };
      n++;
    }
  });
  return n;
}

/**
 * 무광 보정 (town.json matte[id]). 받은 GLB 중 거칠기 텍스처가 아주 매끈한 판(예: Tripo 찻주전자 정자, 거칠기 평균 0.09)은 마을 햇빛에 하얗게 번쩍인다.
 * GLB 파일은 받은 그대로(바이트 일치) 두고, 읽을 때만 재질의 거칠기 · 금속 텍스처를 떼고 값 하나로 둔다(색 텍스처 · 노멀은 그대로).
 * 값: { roughness: 0.4~1, metalness?: 0~0.3 (없으면 0), _note }. 범위 밖 · 모르는 키 · roughness 없음은 보정 안 함(경고 한 줄, 받은 재질 그대로).
 */
export const TOWN_MATTE_LIMITS = { roughness: [0.4, 1], metalness: [0, 0.3] };
export function townMatteCheck(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return '무광 값이 객체가 아님';
  if (v.roughness === undefined) return 'roughness 가 없음';
  for (const [k, x] of Object.entries(v)) {
    if (k.startsWith('_')) continue; // _note 같은 기록
    const lim = TOWN_MATTE_LIMITS[k];
    if (!lim) return `모르는 무광 키 ${k}`;
    if (typeof x !== 'number' || !Number.isFinite(x) || x < lim[0] || x > lim[1]) return `${k} ${JSON.stringify(x)} 가 범위(${lim[0]}~${lim[1]}) 밖`;
  }
  return null;
}
/** 장면의 PBR 재질마다 거칠기 · 금속 텍스처를 떼고 값으로 둔다. 뗀 텍스처는 장면 어디서도 안 쓰면 푼다. 반환: 고친 재질 수 */
export function townMatteScene(scene, v) {
  const mats = new Set(), dropped = new Set();
  scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material || [])) if (m?.isMeshStandardMaterial) mats.add(m); });
  for (const m of mats) {
    for (const k of ['roughnessMap', 'metalnessMap']) if (m[k]) { dropped.add(m[k]); m[k] = null; }
    m.roughness = v.roughness; m.metalness = v.metalness ?? 0;
    m.userData.townMatte = { roughness: m.roughness, metalness: m.metalness };
    m.needsUpdate = true;
  }
  const used = new Set();
  scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material || [])) for (const x of Object.values(m || {})) if (x?.isTexture) used.add(x); });
  for (const t of dropped) if (!used.has(t)) t.dispose();
  return mats.size;
}

/**
 * 3D 슬롯 읽기. town.json 의 ready 에 적은 소품만 GLB 를 받는다(meshopt 압축 포함).
 * 반환: { glbs: Map(id → 장면), ready, loaded, failed: [[id, 이유]], lods: { id: [단계 0 삼각형, 1, 2] }, graded: { id: 보정한 텍스처 수 }, matte: { id: 무광으로 바꾼 재질 수 } }. 실패는 모아서 경고 한 줄.
 * town.json grade[id] 가 있으면 읽은 뒤 색 텍스처를 보정한다(townGradeScene, 파일은 그대로). matte[id] 가 있으면 재질을 무광으로 둔다(townMatteScene, 파일은 그대로).
 * 받은 GLB 마다 화면 예산용 단순한 판(LOD, town_lod.js)을 한 번 만든다 — 못 만들면 단계 0 만(그래도 뷰 컬링 · 먼 것 숨기기로 예산을 지킨다).
 */
/** 마을 GLB 동시 받기 수 · 파일 하나 제한 시간(ms) */
export const TOWN_LOAD_PAR = 6, TOWN_LOAD_MS = 25000;
/** 파일 하나 받기 제한(ms). 게임은 TOWN_LOAD_MS 그대로 — 시험(tools/town_props_test.mjs)만 CI 공유 CPU에서 디코딩이 느려 늘린다 */
export const townLoadOpts = { ms: TOWN_LOAD_MS };

export async function loadTownGLBs(THREE, { base = 'assets/models/', only = null, maxTex = 0, url = null, slim = false, manifest = null } = {}) {
  // url(id) → 그 GLB 주소(Promise 가능) — 마을 화면은 에셋 팩(game/town_pack.js: 기기 캐시 또는 앱에 든 소형본)을 준다
  const out = { glbs: new Map(), ready: [], loaded: [], failed: [], skipped: [], lods: {}, graded: {}, matte: {}, shrunk: {} };
  let list, m;
  try {
    m = manifest;
    if (!m) {
      const r = await fetch(base + TOWN_MANIFEST);
      if (!r.ok) throw new Error(`${TOWN_MANIFEST} 없음 (${r.status})`);
      m = await r.json();
    }
    list = m?.ready;
    if (!Array.isArray(list)) throw new Error(`${TOWN_MANIFEST} 의 ready 가 목록이 아님`);
  } catch (e) {
    console.warn(`${TOWN_WARN} ${e.message || e} → 소품은 모두 코드 도형`);
    return out;
  }
  // 같은 화면에서 추가로 읽을 때는 처음 검증한 목록을 재사용한다. 허용/보류 검사는 매번 적용한다.
  out.manifest = m;
  out.ready = list.slice();
  // 탈락한 모델(rejected) · 검수 통과 기록 전 재생성본(recheck, 예: 꽃수레 rev 2)은 ready 에 들어가도 파일을 읽지 않는다 → 코드 도형
  for (const id of list) { const why = townIntakeBlock(m, id); if (why) out.failed.push([id, why]); }
  list = list.filter((k) => !townIntakeBlock(m, k));
  // only(Set): 지금 그릴 것만 받는다(마을 화면 — 새 게임에 안 보이는 소품 · 장식까지 다 받으면 휴대폰 메모리를 넘는다). 나머지는 skipped
  if (only) { out.skipped = list.filter((k) => !only.has(k)); list = list.filter((k) => only.has(k)); }
  if (!list.length) {
    if (out.failed.length) console.warn(`${TOWN_WARN} ${out.failed.map(([id, why]) => `${id}: ${why}`).join(' · ')} → 그 소품만 코드 도형`);
    return out;
  }
  let loader;
  try {
    const { GLTFLoader } = await import('../../vendor/three/addons/loaders/GLTFLoader.js');
    const { MeshoptDecoder } = await import('../../vendor/three/addons/libs/meshopt_decoder.module.js');
    loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  } catch (e) {
    console.warn(`${TOWN_WARN} GLB 로더를 못 읽음 → 소품은 모두 코드 도형`, e);
    return out;
  }
  // 한꺼번에 100개 가까이 받으면 휴대폰 메모리 · 디코더가 막혀 Promise 하나가 끝나지 않을 수 있다(마을이 '나가는 중…'에 멈춤)
  // → 동시에 TOWN_LOAD_PAR 개씩, 파일마다 TOWN_LOAD_MS 안에 못 받으면 그 소품만 코드 도형
  const queue = list.slice();
  await Promise.all(Array.from({ length: Math.min(TOWN_LOAD_PAR, queue.length) }, async () => {
    for (let id; (id = queue.shift()) !== undefined;) await loadOne(id);
  }));
  async function loadOne(id) {
    if (!TOWN_PROPS[id] && !TOWN_BASE[id] && !TOWN_SHAPES[id] && !TOWN_GROUND_GLB[id] && !TOWN_HAMLET_GLB[id]) { out.failed.push([id, '슬롯에 없는 이름']); return; }
    try {
      let timer, source;
      const gltf = await Promise.race([
        Promise.resolve(url ? url(id) : base + townPropFile(id)).then((u) => { source = u; return loader.loadAsync(u); }),
        new Promise((_, no) => { const ms = townLoadOpts.ms; timer = setTimeout(() => no(new Error(`${ms / 1000}초 안에 못 받음`)), ms); }),
      ]).finally(() => { clearTimeout(timer); url?.release?.(source); });
      let meshes = 0;
      gltf.scene.traverse((o) => { if (o.isMesh) meshes++; });
      if (!meshes) throw new Error('메시가 없음');
      out.glbs.set(id, gltf.scene); out.loaded.push(id);
      const g = m.grade?.[id];
      if (g) {
        const why = townGradeCheck(g);
        if (why) console.warn(`${TOWN_WARN} ${id}: 색 보정 안 함 (${why}) → 받은 색 그대로`);
        else try { out.graded[id] = townGradeScene(gltf.scene, g); } catch (e) { console.warn(`${TOWN_WARN} ${id}: 색 보정 실패 → 받은 색 그대로`, e); }
      }
      const mt = m.matte?.[id];
      if (mt) {
        const why = townMatteCheck(mt);
        if (why) console.warn(`${TOWN_WARN} ${id}: 무광 보정 안 함 (${why}) → 받은 재질 그대로`);
        else try { out.matte[id] = townMatteScene(gltf.scene, mt); } catch (e) { console.warn(`${TOWN_WARN} ${id}: 무광 보정 실패 → 받은 재질 그대로`, e); }
      }
      if (slim) { townSlimScene(gltf.scene); townDiffuse(THREE, gltf.scene); }
      const texMax = slim && (TOWN_HAMLET_GLB[id] || TOWN_GROUND_GLB[id]) ? TOWN_SLIM.farTex : maxTex;
      if (texMax > 0) out.shrunk[id] = townShrinkTextures(gltf.scene, texMax); // 탑뷰에서는 작게 보인다 → 텍스처 한 변 maxTex 로(GPU 메모리 1/16)
      try { out.lods[id] = await buildTownLODs(THREE, gltf.scene); } catch (e) { console.warn(`${TOWN_WARN} ${id}: 단순한 판(LOD)을 못 만듦 → 원본만`, e); }
    } catch (e) {
      out.failed.push([id, String(e?.message || e).slice(0, 80)]);
    }
  }
  if (out.failed.length) console.warn(`${TOWN_WARN} ${out.failed.map(([id, why]) => `${id}: ${why}`).join(' · ')} → 그 소품만 코드 도형`);
  return out;
}

/**
 * 마을 화면 메모리 줄이기(12-15 "마을로 나가면 매장으로 재로딩"): 에셋 팩 270개가 모델마다 색 · 노멀 · 거칠기/금속 512² 를 2 ~ 3장씩 들고 와
 * 마을에 들어가자마자 텍스처만 GPU 600 MB 넘게(실측 603 MB 새 게임 · 648 MB 후반) + 같은 그림의 CPU 사본 → 휴대폰 WebView 가 웹 프로세스를 죽이고
 * 앱이 페이지를 다시 읽어 매장으로 돌아갔다. 마을은 55° 탑뷰라 모델이 화면에서 30 ~ 300px — 노멀 · 거칠기 결은 보이지 않는다 →
 * 색 텍스처만 남기고(빛나는 판의 emissive 는 둔다) 무광 값으로, 마을 밖 이웃 동네 · 지면 장식은 색 텍스처도 farTex 로.
 */
export const TOWN_SLIM = { drop: ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'displacementMap', 'lightMap'], roughness: 0.85, farTex: 256 };
// 앱 지도는 2개의 조명과 색 텍스처만 남는다. 반사광 계산이 필요 없는 불투명 무광
// 에셋은 지면과 같은 확산 셰이더를 쓴다. 발광, 알파와 특수 재질은 보존한다.
export function townDiffuse(THREE, scene) {
  const replacements = new Map();
  const diffuse = m => {
    if (!m?.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.transparent ||
        m.alphaTest > 0 || m.alphaMap || m.emissiveMap || m.emissive.getHex() || m.metalness > 0) return m;
    if (!replacements.has(m)) {
      const copy = new THREE.MeshLambertMaterial();
      THREE.Material.prototype.copy.call(copy, m);
      copy.color.copy(m.color);
      copy.map = m.map;
      replacements.set(m, copy);
    }
    return replacements.get(m);
  };
  scene.traverse(o => {
    if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(diffuse) : diffuse(o.material);
  });
  for (const original of replacements.keys()) original.dispose();
  return replacements.size;
}

export function townSlimScene(scene) {
  const dropped = new Set(), mats = new Set();
  scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material || [])) if (m) mats.add(m); });
  for (const m of mats) {
    let n = 0;
    for (const k of TOWN_SLIM.drop) if (m[k]) { dropped.add(m[k]); m[k] = null; n++; }
    if (n && m.isMeshStandardMaterial && !m.userData.townMatte) { m.roughness = TOWN_SLIM.roughness; m.metalness = 0; }
    if (n) m.needsUpdate = true;
  }
  const used = new Set();
  for (const m of mats) for (const x of Object.values(m)) if (x?.isTexture) used.add(x);
  for (const t of dropped) if (!used.has(t)) { t.image?.close?.(); t.dispose(); }
  return dropped.size;
}

/** 장면의 텍스처 그림을 한 변 max 이하로 줄인다(비율 유지, 같은 그림은 한 번만). 줄인 텍스처 수를 돌려준다. 파일은 그대로 */
export function townShrinkTextures(scene, max) {
  const done = new Map();
  let n = 0;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const mt of [].concat(o.material || [])) for (const v of Object.values(mt)) {
      if (!v?.isTexture || done.has(v)) continue;
      done.set(v, true);
      const img = v.image, w = img?.width, h = img?.height;
      if (!w || !h || Math.max(w, h) <= max || typeof document === 'undefined') continue;
      const k = max / Math.max(w, h), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
      img.close?.(); // ImageBitmap 원본은 바로 놓는다
      v.image = c; v.needsUpdate = true; n++;
    }
  });
  return n;
}

/** loadTownGLBs 가 받은 장면의 도형 · 재질 · 텍스처를 푼다 */
export function disposeTownGLBs(glbs) {
  for (const scene of glbs.values()) disposeTownLODs(scene);
  for (const scene of glbs.values()) scene.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose(); }
  });
  glbs.clear();
}
