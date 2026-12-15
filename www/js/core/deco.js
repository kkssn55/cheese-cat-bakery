// 마을 꾸미기 코어(12-15): 세이브 칸 · 사기/팔기 · 보관함 · 편집 세션(놓기 · 옮기기 · 돌리기 · 보관 · 되돌리기 · 확정/취소) · 세트 · 아름다움.
// 순수 규칙(three · DOM 없음 — node 테스트 tools/deco_core.test.mjs). 값 · 목록은 data/deco_shop.js.
//
// 땅은 주입한다(land): 어디가 내 땅인지 · 무엇이 이미 서 있는지는 마을 화면이 안다(구역 · 땅 조각 · 길 · 건물 · 나무).
//   land = { rects: [[x0, z0, x1, z1], …](놓을 수 있는 땅), blockers?: [[x, z, r], …](서 있는 것), road?: (x, z, margin) => bool }
//   zoneLand(S) 가 지금 main 의 구역(data/town.js ZONES · 큰길)으로 만든 기본값. 마을 비주얼(땅 조각 · 섬)이 바뀌면 그쪽이 같은 모양을 넘긴다.
//
// 세이브: S.deco = { inv: { id: n }, placed: [{ uid, id, x, z, rot }], sets: { setId: true }, seq, sold }
//   (core/state.js 의 merge 는 저장본에 있는 키를 그대로 살리므로 defaultState 에 없어도 남는다. 처음 쓸 때 decoState 가 만든다.)
//
// 편집 세션: beginEdit 로 초안을 떠서 그 위에서 고친다. 확정(commitEdit) 해야 S 에 들어가고, 취소하면 그대로 버린다.
//   편집 중에 산 장식은 S 보관함과 초안 보관함 양쪽에 들어간다(돈은 이미 냈으니 취소해도 남는다).
//   세트 보상은 확정할 때 한 번만(놓았다 빼기를 되풀이해도 다시 주지 않는다).
import {
  DECO, DECO_BY_ID, DECO_SETS, setItems, decoPrice, decoRadius, dayNumber,
  BEAUTY_PER_STAR, BEAUTY_MAX, SELL_RATE, DECO_MAX_EACH, DECO_MAX_PLACED,
} from '../data/deco_shop.js';
import { ZONES, ROAD_Z, ROAD_X, ROAD_W } from '../data/town.js';
import { zoneOpen } from '../data/town_content.js';

export const decoDefault = () => ({ inv: {}, placed: [], sets: {}, seq: 0, sold: 0 });
/** S.deco 를 꺼낸다(없거나 모자라면 채운다) */
export function decoState(S) {
  const d = (S.deco && typeof S.deco === 'object') ? S.deco : (S.deco = decoDefault());
  d.inv ||= {}; d.placed ||= []; d.sets ||= {}; d.seq ||= 0; d.sold ||= 0;
  for (const p of d.placed) if (!p.uid) p.uid = ++d.seq; // 예전 초안(uid 없던 것)
  return d;
}

export const invCount = (S, id) => decoState(S).inv[id] || 0;
export const placedCount = (S, id) => decoState(S).placed.filter((p) => p.id === id).length;
export const ownedCount = (S, id) => invCount(S, id) + placedCount(S, id);

// ───────── 상점 ─────────
/**
 * 살 수 있나: null = 됨, 아니면 이유(사람이 읽는 말). via = 'gold' | 'gems'
 * 돈이 모자란 것은 여기서 막지 않는다(지불하는 쪽이 '젤리 사기' 로 안내하도록).
 */
export function buyProblem(S, id, via, day = dayNumber()) {
  const d = DECO_BY_ID[id];
  if (!d) return '모르는 장식이에요';
  const pr = decoPrice(id, day);
  if (!(via === 'gems' ? pr.gems : pr.gold)) return via === 'gems' ? '젤리로는 살 수 없어요' : '코인으로는 살 수 없어요';
  if (via === 'gold' && (S.shopLv || 1) < (d.lv || 1)) return `가게 ${d.lv}단계에 열려요`;
  if (ownedCount(S, id) >= DECO_MAX_EACH) return `한 종류는 ${DECO_MAX_EACH}개까지예요`;
  return null;
}
/**
 * 산다. spend(kind, n) 이 실제로 돈을 뺀다(true = 냈음). 사면 보관함 +1, 편집 세션(edit)이 열려 있으면 그 초안에도 +1.
 * @returns {{ ok: boolean, why?: string, paid?: number, via?: string }}
 */
export function buyDeco(S, id, via, spend, { day = dayNumber(), edit = null } = {}) {
  const why = buyProblem(S, id, via, day);
  if (why) return { ok: false, why };
  const pr = decoPrice(id, day), n = via === 'gems' ? pr.gems : pr.gold;
  if (!spend(via, n)) return { ok: false, why: via === 'gems' ? '젤리가 모자라요' : '코인이 모자라요' };
  const st = decoState(S);
  st.inv[id] = (st.inv[id] || 0) + 1;
  if (edit && !edit.closed) edit.draft.inv[id] = (edit.draft.inv[id] || 0) + 1;
  return { ok: true, paid: n, via };
}
/** 판 값(코인). 젤리로만 사는 장식은 0 = 못 판다 */
export const sellPrice = (id) => Math.floor((DECO_BY_ID[id]?.gold || 0) * SELL_RATE);
/** 지금 열린 편집 세션(없으면 null). 팔기를 막는 데 쓴다 */
let liveEdit = null;
export const editOpen = () => (liveEdit && !liveEdit.closed ? liveEdit : null);
/** 팔 수 없는 이유(null = 됨). 꾸미기 중에는 못 판다: 초안(놓인 것 · 보관한 것)과 세이브 보관함이 달라
 *  세이브 쪽에서 빼면 완료할 때 초안이 되살려 코인과 장식을 둘 다 갖게 된다(복제) */
export function sellProblem(S, id) {
  if (!sellPrice(id)) return '젤리 장식은 팔 수 없어요';
  if (editOpen()) return '꾸미기를 마친 뒤 팔 수 있어요';
  if (!decoState(S).inv[id]) return '보관함에 없어요';
  return null;
}
/** 보관함에 있는 것 하나를 판다 → 받은 코인(못 팔면 0). 코인은 부르는 쪽이 준다(grant) */
export function sellDeco(S, id) {
  const st = decoState(S), n = sellPrice(id);
  if (sellProblem(S, id)) return 0;
  st.inv[id]--; if (!st.inv[id]) delete st.inv[id];
  st.sold++;
  return n;
}

// ───────── 세트 · 아름다움 ─────────
const setDoneIn = (placed, id) => { const on = new Set(placed.map((p) => p.id)); return setItems(id).every((i) => on.has(i)); };
export const setDone = (S, id) => setDoneIn(decoState(S).placed, id);
/** 세트 진행 { id, name, have, total, done } */
export function setProgress(S, placed = decoState(S).placed) {
  const on = new Set(placed.map((p) => p.id));
  return DECO_SETS.map((s) => { const items = setItems(s.id), have = items.filter((i) => on.has(i)).length; return { id: s.id, name: s.name, have, total: items.length, done: have === items.length }; });
}
/** 놓인 장식의 ★ 합 + 끝낸 세트 ★. 보관함에만 있는 장식은 치지 않는다 */
export function townBeauty(S, placed = decoState(S).placed) {
  return placed.reduce((a, p) => a + (DECO_BY_ID[p.id]?.star || 0), 0)
    + DECO_SETS.filter((s) => setDoneIn(placed, s.id)).reduce((a, s) => a + s.star, 0);
}
/** 가게 수익에 더하는 몫(0 ~ BEAUTY_MAX). core/idle.js decorBonus 가 더한다 */
// 아직 연결 전: core/idle.js 는 마을 비주얼 재작업 브랜치가 고치는 중이라(충돌 피하기) 그 브랜치가 머지된 뒤 한 줄로 붙이고 true 로 바꾼다.
// false 인 동안 화면은 ★ 만 보여 주고 '수익 +%' 는 감춘다(약속하지 않은 보너스를 보이지 않게).
export const BEAUTY_INCOME_LIVE = false;
export const beautyBonus = (S) => Math.min(BEAUTY_MAX, townBeauty(S) * BEAUTY_PER_STAR);

// ───────── 땅 ─────────
export const onMainRoad = (x, z, m = 0) => Math.abs(z - ROAD_Z) < ROAD_W / 2 + m || (z > ROAD_Z && Math.abs(x - ROAD_X) < ROAD_W / 2 + m);
/** 지금 main 의 마을로 만든 기본 땅: 열린 구역 중 건물이 아닌 곳(가게 건물 · 확장 예정지 · 농장 밭은 뺀다) */
export const ZONE_DECO_SKIP = ['bakery', 'lot', 'farm'];
export function zoneLand(S) {
  return {
    rects: ZONES.filter((z) => !ZONE_DECO_SKIP.includes(z.id) && zoneOpen(S, z.id)).map((z) => z.rect),
    blockers: [],
    road: onMainRoad,
  };
}

export const SNAP = 0.5;
export const snap = (v) => Math.round(v / SNAP) * SNAP;
export const ROT_STEP = Math.PI / 4;
export const turn = (rot, dir = 1) => { const n = Math.round((rot || 0) / ROT_STEP) + dir; return (((n % 8) + 8) % 8) * ROT_STEP; };

/**
 * 놓을 수 있나: null = 됨, 아니면 이유. placed = 지금 놓인 목록(skipUid 는 옮기는 그 장식이라 뺀다)
 */
export function placeProblem(land, placed, id, x, z, skipUid = 0) {
  const d = DECO_BY_ID[id];
  if (!d) return '모르는 장식이에요';
  const r = decoRadius(d);
  const rects = land?.rects || [];
  const inside = (q, m) => x >= q[0] + m && x <= q[2] - m && z >= q[1] + m && z <= q[3] - m;
  if (!rects.some((q) => inside(q, r))) return rects.some((q) => inside(q, 0)) ? '땅 끝이라 놓을 수 없어요' : '내 땅이 아니에요';
  if (land.road?.(x, z, r * 0.6)) return '길 위에는 놓을 수 없어요';
  if ((land.blockers || []).some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br + r)) return '건물 · 나무와 겹쳐요';
  for (const p of placed) {
    if (p.uid === skipUid) continue;
    const o = DECO_BY_ID[p.id];
    if (o && Math.hypot(p.x - x, p.z - z) < decoRadius(o) + r) return '다른 장식과 겹쳐요';
  }
  return null;
}

// ───────── 편집 세션 ─────────
const clone = (o) => JSON.parse(JSON.stringify(o));
/** 편집 시작: S.deco 의 초안을 뜬다 */
export function beginEdit(S, land) {
  const st = decoState(S);
  return (liveEdit = { S, land, draft: clone({ inv: st.inv, placed: st.placed, seq: st.seq }), hist: [], closed: false, changed: false });
}
const push = (E) => { E.hist.push(clone(E.draft)); if (E.hist.length > 40) E.hist.shift(); E.changed = true; };
export const editProblem = (E, id, x, z, skipUid = 0) => placeProblem(E.land, E.draft.placed, id, x, z, skipUid);
export const findPlaced = (E, uid) => E.draft.placed.find((p) => p.uid === uid) || null;
export const editInv = (E, id) => E.draft.inv[id] || 0;

/** 보관함 → 땅. 새 uid(실패하면 0) */
export function editPlace(E, id, x, z, rot = 0) {
  if (E.closed || !editInv(E, id)) return 0;
  if (E.draft.placed.length >= DECO_MAX_PLACED) return 0;
  x = snap(x); z = snap(z);
  if (editProblem(E, id, x, z)) return 0;
  push(E);
  E.draft.inv[id]--; if (!E.draft.inv[id]) delete E.draft.inv[id];
  const uid = ++E.draft.seq;
  E.draft.placed.push({ uid, id, x, z, rot: turn(rot, 0) });
  return uid;
}
/** 놓인 것을 옮기고 · 돌린다 */
export function editMove(E, uid, x, z, rot) {
  const p = findPlaced(E, uid);
  if (E.closed || !p) return false;
  x = snap(x); z = snap(z);
  if (editProblem(E, p.id, x, z, uid)) return false;
  push(E);
  Object.assign(p, { x, z, rot: turn(rot ?? p.rot, 0) });
  return true;
}
/** 놓인 것을 보관함으로 */
export function editStore(E, uid) {
  const i = E.draft.placed.findIndex((p) => p.uid === uid);
  if (E.closed || i < 0) return false;
  push(E);
  const [p] = E.draft.placed.splice(i, 1);
  E.draft.inv[p.id] = (E.draft.inv[p.id] || 0) + 1;
  return true;
}
/** 모두 보관함으로 */
export function editStoreAll(E) {
  if (E.closed || !E.draft.placed.length) return false;
  push(E);
  for (const p of E.draft.placed) E.draft.inv[p.id] = (E.draft.inv[p.id] || 0) + 1;
  E.draft.placed = [];
  return true;
}
/** 한 단계 되돌리기(편집 중에 산 것은 되돌려도 보관함에 남는다) */
export function editUndo(E) {
  if (E.closed || !E.hist.length) return false;
  const prev = E.hist.pop();
  const bought = {}; // 마지막 기록 뒤에 산 것: 지금 초안 보관함+놓인 것 − 기록 때 보관함+놓인 것
  const count = (s) => { const c = { ...s.inv }; for (const p of s.placed) c[p.id] = (c[p.id] || 0) + 1; return c; };
  const now = count(E.draft), then = count(prev);
  for (const [id, n] of Object.entries(now)) if (n > (then[id] || 0)) bought[id] = n - (then[id] || 0);
  for (const [id, n] of Object.entries(bought)) prev.inv[id] = (prev.inv[id] || 0) + n;
  prev.seq = Math.max(prev.seq, E.draft.seq); // uid 는 되돌리지 않는다(다시 놓아도 겹치지 않게)
  E.draft = prev;
  E.changed = E.hist.length > 0;
  return true;
}
/** 확정: 초안을 S 에 넣는다 → 새로 끝낸 세트 목록(보상은 부르는 쪽이 grant) */
export function commitEdit(E) {
  if (E.closed) return [];
  E.closed = true;
  const st = decoState(E.S);
  st.inv = E.draft.inv; st.placed = E.draft.placed; st.seq = Math.max(st.seq, E.draft.seq);
  const fresh = DECO_SETS.filter((s) => !st.sets[s.id] && setDoneIn(st.placed, s.id));
  for (const s of fresh) st.sets[s.id] = true;
  return fresh;
}
/** 취소: 초안을 버린다(편집 중에 산 것은 S 보관함에 이미 있다) */
export function cancelEdit(E) { E.closed = true; }

/** 그릴 장식 목록(마을 화면이 GLB 복제본으로 세운다): [{ uid, id, glb, x, z, rot, s }] */
export const decoRenderList = (S) => decoState(S).placed.filter((p) => DECO_BY_ID[p.id])
  .map((p) => ({ uid: p.uid, id: p.id, glb: DECO_BY_ID[p.id].glb, x: p.x, z: p.z, rot: p.rot || 0, s: DECO_BY_ID[p.id].s }));
/** 카탈로그 전체가 쓰는 GLB 슬롯(마을이 미리 읽을 목록) */
export const decoGLBs = () => [...new Set(DECO.map((d) => d.glb))];
