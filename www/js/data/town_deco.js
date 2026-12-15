// 마을 꾸미기(12-15): 3D 장식(GLB)을 사서 내 땅에 직접 놓는다. 순수 데이터 · 규칙(three · DOM 없음).
//
// 장르 관례(마을 꾸미기 게임)를 따른 진행 · BM — 그림 · UI 는 우리 것:
//  - 상점: 작은 소품은 코인, 3D 렌더 건물 · 고양이 조각상 · 놀이 장식은 냥젤리(유료 재화)로도 판다. 뽑기 없음, 값은 미리 보인다.
//  - 오늘의 추천: 날마다 3개, 코인은 30% · 젤리는 20% 싸게(날짜로 정해져 누구에게나 같다).
//  - 아름다움(★): 놓은 장식의 점수 합 → 가게 수익 배율(+0.1% / ★, 최대 +15%). 보관함에만 있는 장식은 치지 않는다.
//  - 세트: 같은 세트를 모두 놓으면 한 번 보상(젤리 · 코인) + 세트 ★ 보너스.
//  - 편집: 내 땅(가진 땅 조각) 안, 길 · 건물 · 나무 · 다른 장식과 겹치지 않는 자리에만 놓는다. 돌리기 · 보관하기.
// 값 조정은 여기서만(AGENTS.md 3.3: 가격표는 코드가 기준).
import { PLOTS, PLOT_GLB, PLOT_TREES } from './town_plots.js';
import { ROAD_Z, ROAD_X, ROAD_W } from './town.js';

/** 분류 [id, 이름] — 상점 · 보관함 서랍의 탭 */
export const DECO_CATS = [['green', '꽃 · 정원'], ['rest', '벤치 · 쉼터'], ['light', '조명'], ['shop', '노점 · 건물'], ['cat', '고양이 장식']];

/**
 * 장식: { id, glb(TOWN_HAMLET_GLB · TOWN_GROUND_GLB 슬롯), name, cat, gold | gems, star(아름다움), s(놓을 때 크기), r(차지하는 반지름), set?, rot0?(처음 놓을 때 회전 — 얼굴이 카메라 쪽) }
 * gems 가 있으면 젤리 상품(3D 렌더 프리미엄). 둘 다 있으면 어느 쪽으로나 살 수 있다.
 */
export const DECO = [
  // 꽃 · 정원 (코인)
  { id: 'd_tulip_bed', glb: 'hamlet_tulip_bed', name: '튤립 돌 화단', cat: 'green', gold: 400, star: 3, s: 1.3, r: 0.8, set: 'flower_road' },
  { id: 'd_flower_bed', glb: 'ground_flower_bed', name: '꽃밭 화단', cat: 'green', gold: 600, star: 4, s: 1.4, r: 1.0, set: 'flower_road' },
  { id: 'd_rose_bush', glb: 'ground_rose_bush', name: '장미 덤불', cat: 'green', gold: 350, star: 3, s: 1.4, r: 0.8, set: 'flower_road' },
  { id: 'd_sunflowers', glb: 'hamlet_sunflowers', name: '해바라기 무리', cat: 'green', gold: 500, star: 3, s: 1.4, r: 0.8, set: 'flower_road' },
  { id: 'd_shrubs', glb: 'ground_shrub_cluster', name: '동글 관목', cat: 'green', gold: 300, star: 2, s: 1.4, r: 0.8 },
  { id: 'd_teacup_planter', glb: 'hamlet_teacup_planter', name: '찻잔 화분', cat: 'green', gold: 450, star: 3, s: 1.3, r: 0.7 },
  { id: 'd_topiary', glb: 'hamlet_topiary_pots', name: '화분 토피어리', cat: 'green', gold: 800, star: 4, s: 1.25, r: 0.7 },
  { id: 'd_flower_arbor', glb: 'hamlet_flower_arbor', name: '등나무 꽃 아치', cat: 'green', gems: 45, star: 12, s: 1.5, r: 1.4, set: 'cat_garden' },
  // 벤치 · 쉼터
  { id: 'd_croissant_bench', glb: 'hamlet_croissant_bench', name: '크루아상 벤치', cat: 'rest', gold: 900, star: 4, s: 1.5, r: 0.9 },
  { id: 'd_cheese_bench', glb: 'hamlet_cheese_block_bench', name: '치즈 덩어리 벤치', cat: 'rest', gold: 1200, star: 5, s: 1.4, r: 0.9 },
  { id: 'd_picnic', glb: 'hamlet_picnic_umbrella', name: '파라솔 피크닉 탁자', cat: 'rest', gold: 1800, star: 6, s: 1.4, r: 1.0 },
  { id: 'd_honey_well', glb: 'hamlet_honey_well', name: '꿀 막대 우물', cat: 'rest', gold: 2400, gems: 30, star: 8, s: 1.4, r: 1.1 },
  { id: 'd_gazebo', glb: 'hamlet_garden_gazebo', name: '정원 정자', cat: 'rest', gems: 90, star: 20, s: 1.7, r: 1.8 },
  // 조명
  { id: 'd_street_lamp', glb: 'hamlet_street_lamp', name: '마을 가로등', cat: 'light', gold: 700, star: 3, s: 1.2, r: 0.5 },
  { id: 'd_pot_lamp', glb: 'hamlet_pot_lamp', name: '화분 걸이 가로등', cat: 'light', gold: 1000, star: 4, s: 1.15, r: 0.6 },
  { id: 'd_baguette_lamp', glb: 'hamlet_baguette_lamp', name: '바게트 가로등', cat: 'light', gems: 25, star: 6, s: 1.25, r: 0.5, set: 'bakery_street' },
  // 노점 · 작은 건물 (젤리 = 3D 렌더 프리미엄)
  { id: 'd_bread_stall', glb: 'hamlet_bread_stall', name: '빵 노점', cat: 'shop', gems: 60, star: 14, s: 1.6, r: 1.4, set: 'bakery_street' },
  { id: 'd_pretzel_stand', glb: 'hamlet_pretzel_stand', name: '프레첼 노점', cat: 'shop', gems: 50, star: 12, s: 1.6, r: 1.1, set: 'bakery_street' },
  { id: 'd_stone_oven', glb: 'hamlet_stone_oven', name: '돌 빵 화덕', cat: 'shop', gold: 6000, gems: 40, star: 10, s: 1.5, r: 1.3, set: 'bakery_street' },
  { id: 'd_donut_fountain', glb: 'hamlet_donut_fountain', name: '도넛 분수', cat: 'shop', gems: 80, star: 18, s: 1.7, r: 1.4 },
  { id: 'd_carousel', glb: 'hamlet_cinnamon_carousel', name: '시나몬 롤 회전목마', cat: 'shop', gems: 120, star: 26, s: 1.8, r: 1.8 },
  { id: 'd_beehive', glb: 'hamlet_beehive', name: '꿀벌 통', cat: 'shop', gold: 1500, star: 5, s: 1.3, r: 0.8 },
  { id: 'd_mailbox', glb: 'hamlet_mailbox', name: '나무 우체통', cat: 'shop', gold: 500, star: 2, s: 1.3, r: 0.5 },
  { id: 'd_birdhouse', glb: 'hamlet_birdhouse', name: '새집', cat: 'shop', gold: 650, star: 3, s: 1.3, r: 0.5 },
  // 고양이 장식 (젤리)
  { id: 'd_cat_statue', glb: 'hamlet_cat_statue', name: '돌 고양이 석상', cat: 'cat', gems: 35, star: 9, s: 1.4, r: 0.7, set: 'cat_garden' },
  { id: 'd_cat_calico', glb: 'hamlet_cat_calico', name: '삼색 이웃 고양이', cat: 'cat', gems: 30, star: 8, s: 1.7, r: 0.6, rot0: Math.PI / 4, set: 'cat_garden' },
  { id: 'd_cat_black', glb: 'hamlet_cat_black', name: '검은 이웃 고양이', cat: 'cat', gems: 30, star: 8, s: 1.7, r: 0.6, rot0: Math.PI / 4, set: 'cat_garden' },
  { id: 'd_cat_baker', glb: 'hamlet_cat_orange_baker', name: '꼬마 치즈 제빵사', cat: 'cat', gems: 35, star: 9, s: 1.8, r: 0.6, set: 'bakery_street' },
  { id: 'd_cat_roof_well', glb: 'hamlet_cat_roof_well', name: '고양이 지붕 우물', cat: 'cat', gems: 55, star: 13, s: 1.5, r: 1.1 },
  { id: 'd_cat_arch', glb: 'hamlet_cheese_cat_arch', name: '치즈 고양이 아치', cat: 'cat', gems: 70, star: 16, s: 1.6, r: 1.3 },
  { id: 'd_cat_signpost', glb: 'hamlet_cat_signpost', name: '고양이 이정표', cat: 'cat', gold: 1600, star: 5, s: 1.3, r: 0.7 },
];
export const DECO_BY_ID = Object.fromEntries(DECO.map((d) => [d.id, d]));

/** 세트: 모두 놓으면 한 번 보상 + 세트 ★ */
export const DECO_SETS = [
  { id: 'flower_road', name: '꽃길 세트', star: 10, reward: { gold: 3000 } },
  { id: 'cat_garden', name: '고양이 정원 세트', star: 25, reward: { gems: 40 } },
  { id: 'bakery_street', name: '빵집 골목 세트', star: 30, reward: { gems: 60 } },
];
export const DECO_SET_BY_ID = Object.fromEntries(DECO_SETS.map((s) => [s.id, s]));
export const setItems = (id) => DECO.filter((d) => d.set === id).map((d) => d.id);

/** 저장 칸(state.js defaultState.deco 와 같은 모양) */
export const decoDefault = () => ({ inv: {}, placed: [], sets: {} });
const D = (S) => (S.deco ||= decoDefault());

// ───────── 아름다움 · 수익 ─────────
export const BEAUTY_PER_STAR = 0.001, BEAUTY_MAX = 0.15;
export function setDone(S, id) {
  const on = new Set(D(S).placed.map((p) => p.id));
  return setItems(id).every((i) => on.has(i));
}
export function townBeauty(S) {
  const p = D(S).placed;
  return p.reduce((a, q) => a + (DECO_BY_ID[q.id]?.star || 0), 0) + DECO_SETS.filter((s) => setDone(S, s.id)).reduce((a, s) => a + s.star, 0);
}
/** 가게 수익에 더하는 몫 (core/idle.js decorBonus 가 더한다) */
export const beautyBonus = (S) => Math.min(BEAUTY_MAX, townBeauty(S) * BEAUTY_PER_STAR);

// ───────── 오늘의 추천 ─────────
const hash = (n) => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
export const dayNumber = (now = Date.now()) => Math.floor((now + 9 * 3600e3) / 86400e3); // 한국 날짜 기준
/** 날마다 3개(코인 · 젤리 섞어서), 날짜가 같으면 늘 같다 */
export function dailyDeals(day = dayNumber()) {
  const pool = [...DECO], out = [];
  for (let k = 0; out.length < 3 && pool.length; k++) out.push(pool.splice(Math.floor(hash(day * 7 + k) * pool.length), 1)[0].id);
  return out;
}
export const DEAL_OFF = { gold: 0.3, gems: 0.2 };
/** 값: { gold, gems } — 오늘의 추천이면 할인 */
export function decoPrice(id, day = dayNumber()) {
  const d = DECO_BY_ID[id], deal = dailyDeals(day).includes(id);
  return {
    gold: d.gold ? Math.round(d.gold * (deal ? 1 - DEAL_OFF.gold : 1)) : 0,
    gems: d.gems ? Math.round(d.gems * (deal ? 1 - DEAL_OFF.gems : 1)) : 0,
    deal,
  };
}

// ───────── 사기 · 놓기 · 보관 ─────────
/** via: 'gold' | 'gems'. 지불은 부르는 쪽(spend)이 한다: spend(kind, n) → true 면 산 것 */
export function buyDeco(S, id, via, spend, day = dayNumber()) {
  const d = DECO_BY_ID[id];
  if (!d) return false;
  const pr = decoPrice(id, day), n = via === 'gems' ? pr.gems : pr.gold;
  if (!n || !spend(via, n)) return false;
  const inv = D(S).inv;
  inv[id] = (inv[id] || 0) + 1;
  return true;
}
export const invCount = (S, id) => D(S).inv[id] || 0;
export const ownedCount = (S, id) => invCount(S, id) + D(S).placed.filter((p) => p.id === id).length;

/** 막힌 자리(원): 설계 GLB · 나무 + 놓인 장식(skip 번째는 빼고) */
function blockers(S, skip = -1) {
  const out = PLOT_GLB.map(([, , x, z, , s]) => [x, z, 0.9 * s]).concat(PLOT_TREES.map(([, , x, z]) => [x, z, 0.8]));
  D(S).placed.forEach((p, i) => { if (i !== skip) out.push([p.x, p.z, DECO_BY_ID[p.id]?.r || 0.8]); });
  return out;
}
export const onRoad = (x, z, m = 0) => Math.abs(z - ROAD_Z) < ROAD_W / 2 + m || (z > ROAD_Z && Math.abs(x - ROAD_X) < ROAD_W / 2 + m);
/** 놓을 수 있는가: 내 땅 조각 안(가장자리 r 만큼 안쪽) · 길 밖 · 다른 것과 안 겹침. 이유를 돌려준다(null = 됨) */
export function placeProblem(S, owned, id, x, z, skip = -1) {
  const d = DECO_BY_ID[id];
  if (!d) return '모르는 장식';
  const plot = owned.map((o) => PLOTS[o]).find((r) => r && x >= r[0] + d.r && x <= r[2] - d.r && z >= r[1] + d.r && z <= r[3] - d.r);
  if (!plot) return owned.some((o) => { const r = PLOTS[o]; return r && x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]; }) ? '땅 끝이라 놓을 수 없어요' : '내 땅이 아니에요';
  if (onRoad(x, z, d.r * 0.6)) return '길 위에는 놓을 수 없어요';
  if (blockers(S, skip).some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br + d.r)) return '다른 것과 겹쳐요';
  return null;
}
export const snap = (v) => Math.round(v * 2) / 2; // 0.5 칸
/** 보관함 → 땅. 새로 끝난 세트 id 목록을 돌려준다(보상은 부르는 쪽이 준다) */
export function placeDeco(S, owned, id, x, z, rot = 0) {
  if (!invCount(S, id) || placeProblem(S, owned, id, x, z)) return null;
  const st = D(S), before = DECO_SETS.filter((s) => setDone(S, s.id)).map((s) => s.id);
  st.inv[id]--; if (!st.inv[id]) delete st.inv[id];
  st.placed.push({ id, x, z, rot });
  const fresh = DECO_SETS.filter((s) => !before.includes(s.id) && setDone(S, s.id) && !st.sets[s.id]).map((s) => s.id);
  for (const s of fresh) st.sets[s] = true; // 보상은 세트마다 한 번
  return fresh;
}
/** 놓인 i 번째를 옮긴다 · 돌린다 */
export function moveDeco(S, owned, i, x, z, rot) {
  const p = D(S).placed[i];
  if (!p || placeProblem(S, owned, p.id, x, z, i)) return false;
  Object.assign(p, { x, z, rot: rot ?? p.rot });
  return true;
}
/** 놓인 i 번째를 보관함으로 */
export function storeDeco(S, i) {
  const st = D(S), p = st.placed[i];
  if (!p) return false;
  st.placed.splice(i, 1);
  st.inv[p.id] = (st.inv[p.id] || 0) + 1;
  return true;
}
/** 지금 그릴 장식: 가진 땅 위 것만 [구역 없음, glb, x, z, rot, s] (data/town_plots.js PLOT_GLB 모양) */
export const decoGLBList = (S) => D(S).placed.filter((p) => DECO_BY_ID[p.id]).map((p) => [null, DECO_BY_ID[p.id].glb, p.x, p.z, p.rot || 0, DECO_BY_ID[p.id].s]);
