// 마을 꾸미기 모드(12-15): 마을 화면 아래 서랍(보관함 · 상점)에서 3D 장식을 골라 내 땅에 놓고, 옮기고, 돌리고, 보관한다.
// 규칙 · 값은 data/town_deco.js. 여기는 화면만: 서랍 · 고른 장식(유령) · 놓을 자리 표시(초록 = 됨 / 빨강 = 안 됨) · 확인 버튼.
//  - 장식 카드를 톡 → 화면 가운데에 유령이 생긴다. 유령을 끌어 옮기고(0.5칸에 맞춤), ↻ 로 돌리고, ✓ 로 놓는다.
//  - 꾸미기 중에 이미 놓은 장식을 톡 → 고른다(옮기기 · 돌리기 · 보관).
//  - 상점 탭: 코인 · 냥젤리로 산다(오늘의 추천 할인). 사면 보관함으로 → 마을을 다시 세워 새 장식을 읽는다.
//  - 완료: 바뀐 게 있으면 마을을 다시 세워 그림자 · 땅 그림을 맞춘다.
import { S, saveState } from '../core/state.js';
import { VIEW } from '../game/layout.js';
import { unproject, project } from '../data/town.js';
import { landOwned } from '../data/town_land.js';
import { ZONES } from '../data/town.js';
import { sfx } from '../core/sfx.js';
import { spendGems, grant } from '../game/meta.js';
import {
  DECO, DECO_BY_ID, DECO_CATS, DECO_SET_BY_ID, decoPrice, dailyDeals, buyDeco, invCount, ownedCount, placeDeco, moveDeco, storeDeco,
  placeProblem, snap, townBeauty, beautyBonus, setItems, setDone,
} from '../data/town_deco.js';
import { h } from './dom.js';
import { toast } from './ui.js';

export const DECO_IMG = 'assets/img/deco/';
const owned = () => ZONES.map((z) => z.id).filter((id) => landOwned(S, id));
const fmt = (n) => n.toLocaleString();

/** 코인 · 젤리 지불(모자라면 false) */
export function spendFor(kind, n, what) {
  if (kind === 'gems') return spendGems(n, what);
  if (S.gold < n) { sfx.no?.(); toast('코인이 조금 모자라요'); return false; }
  S.gold -= n;
  return true;
}
/** 상점 카드 하나(마을 서랍 · 가게 상점 '마을 꾸미기' 탭이 같이 쓴다). onBought(id) 는 산 뒤 */
export function decoCard(d, onBought, { compact = false } = {}) {
  const pr = decoPrice(d.id), have = ownedCount(S, d.id);
  const buy = (via) => () => {
    const n = via === 'gems' ? pr.gems : pr.gold;
    if (!buyDeco(S, d.id, via, (k, m) => spendFor(k, m, 'deco:' + d.id))) return;
    saveState(); sfx.ding?.(); toast(`'${d.name}'을(를) 샀어요! 마을 꾸미기 보관함에 들어갔어요`);
    onBought?.(d.id, n);
  };
  return h('div', { class: 'deco-card' + (pr.deal ? ' deal' : '') + (compact ? ' compact' : ''), 'data-deco': d.id },
    pr.deal && h('span', { class: 'ribbon' }, '오늘의 추천'),
    h('img', { src: DECO_IMG + d.id + '.webp', alt: '', draggable: false }),
    h('b', {}, d.name),
    h('small', { class: 'star' }, `★ ${d.star}`, d.set ? ` · ${DECO_SET_BY_ID[d.set].name}` : '', have ? ` · ${have}개 있음` : ''),
    h('div', { class: 'deco-buy' },
      pr.gold ? h('button', { class: 'btn', 'data-buy-gold': d.id, onTap: buy('gold') }, h('i', { class: 'coin' }), fmt(pr.gold)) : null,
      pr.gems ? h('button', { class: 'btn pinkbtn', 'data-buy-gems': d.id, onTap: buy('gems') }, h('i', { class: 'gem' }), fmt(pr.gems)) : null));
}

/** 아름다움 줄: ★ 합 · 수익 보너스 · 세트 진행 */
export function beautyLine() {
  const sets = Object.values(DECO_SET_BY_ID).map((s) => {
    const items = setItems(s.id), on = new Set(S.deco?.placed.map((p) => p.id)), n = items.filter((i) => on.has(i)).length;
    return h('span', { class: 'deco-set' + (setDone(S, s.id) ? ' done' : '') }, `${s.name} ${n}/${items.length}`);
  });
  return h('div', { class: 'deco-beauty' }, h('b', {}, `마을 아름다움 ★ ${townBeauty(S)}`), h('span', {}, `가게 수익 +${(beautyBonus(S) * 100).toFixed(1)}%`), ...sets);
}

/** 꾸미기 모드 시작. api: { THREE, scene, glbObj(id, s), rebuild(), refreshTop() } */
export function enterEdit(t, api) {
  if (t.edit) return;
  const e = t.edit = { tab: 'inv', cat: 'all', sel: null, dirty: false, api };
  t.root.classList.add('editing');
  e.drawer = h('div', { class: 'town-edit', id: 'town-edit' });
  e.tools = h('div', { class: 'deco-tools', hidden: true });
  t.root.append(e.drawer, e.tools);
  // 놓을 자리 표시(바닥 원)
  const { THREE } = api;
  e.ringMat = new THREE.MeshBasicMaterial({ color: 0x7ccf6a, transparent: true, opacity: 0.45, depthWrite: false });
  e.ring = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), e.ringMat);
  e.ring.position.y = 0.03; e.ring.visible = false; e.ring.renderOrder = 2;
  api.scene.add(e.ring);
  drawDrawer(t);
}

export function exitEdit(t) {
  const e = t.edit;
  if (!e) return;
  cancelSel(t);
  e.drawer.remove(); e.tools.remove();
  e.api.scene.remove(e.ring); e.ring.geometry.dispose(); e.ringMat.dispose();
  t.edit = null;
  t.root.classList.remove('editing');
  if (e.dirty) e.api.rebuild();
}

function drawDrawer(t) {
  const e = t.edit;
  const tabs = h('div', { class: 'deco-tabs' },
    ...[['inv', '보관함'], ['shop', '꾸미기 상점']].map(([k, label]) => h('button', { class: 'tab' + (e.tab === k ? ' on' : ''), 'data-deco-tab': k, onTap: () => { e.tab = k; drawDrawer(t); } }, label)),
    h('div', { class: 'deco-cats' }, ...[['all', '전체'], ...DECO_CATS].map(([k, label]) => h('button', { class: 'chip' + (e.cat === k ? ' on' : ''), onTap: () => { e.cat = k; drawDrawer(t); } }, label))),
    h('button', { class: 'btn deco-done', id: 'deco-done', onTap: () => { sfx.tap(); exitEdit(t); } }, '완료'));
  const list = DECO.filter((d) => e.cat === 'all' || d.cat === e.cat);
  let row;
  if (e.tab === 'inv') {
    const mine = list.filter((d) => invCount(S, d.id) > 0);
    row = mine.length ? mine.map((d) => h('button', { class: 'deco-card inv' + (e.sel?.id === d.id && e.sel.idx < 0 ? ' on' : ''), 'data-inv': d.id, onTap: () => pickNew(t, d.id) },
      h('img', { src: DECO_IMG + d.id + '.webp', alt: '', draggable: false }), h('b', {}, d.name), h('span', { class: 'count' }, `×${invCount(S, d.id)}`)))
      : [h('p', { class: 'deco-empty' }, '보관함이 비었어요. 꾸미기 상점에서 장식을 골라 보세요!', h('button', { class: 'btn', onTap: () => { e.tab = 'shop'; drawDrawer(t); } }, '상점 가기'))];
  } else {
    const deals = dailyDeals();
    row = [...list].sort((a, b) => deals.includes(b.id) - deals.includes(a.id)).map((d) => decoCard(d, () => { e.dirty = true; e.api.rebuild(() => { e.tab = 'inv'; drawDrawer(t); }); }, { compact: true }));
  }
  e.drawer.replaceChildren(beautyLine(), tabs, h('div', { class: 'deco-row' }, ...row));
}

// ───────── 고르기 · 유령 ─────────
function center(t) {
  const g = unproject(VIEW.w / 2, VIEW.h * 0.42, t.cam, VIEW.w, VIEW.h);
  return [snap(g.x), snap(g.z)];
}
/** 보관함 장식을 새로 고른다 */
function pickNew(t, id) {
  const e = t.edit; cancelSel(t);
  const d = DECO_BY_ID[id], obj = e.api.glbObj(d.glb, d.s);
  if (!obj) { toast('장식 그림을 읽는 중이에요. 잠시 뒤에 다시 눌러 주세요'); e.api.rebuild(); return; }
  const [x, z] = center(t);
  e.sel = { id, idx: -1, x, z, rot: d.rot0 || 0, obj };
  obj.userData.dyn = true; e.api.scene.add(obj);
  sfx.tap(); showSel(t); drawDrawer(t);
}
/** 놓인 장식을 고른다(꾸미기 중 땅을 톡) */
export function editTap(t, sx, sy) {
  const e = t.edit;
  if (!e) return false;
  if (e.sel) { // 고른 게 있으면: 톡한 자리로 옮긴다
    const g = unproject(sx, sy, t.cam, VIEW.w, VIEW.h);
    e.sel.x = snap(g.x); e.sel.z = snap(g.z); showSel(t);
    return true;
  }
  const g = unproject(sx, sy, t.cam, VIEW.w, VIEW.h);
  let best = -1, bd = 1e9;
  (S.deco?.placed || []).forEach((p, i) => { const q = Math.hypot(p.x - g.x, p.z - g.z), r = (DECO_BY_ID[p.id]?.r || 0.8) + 0.4; if (q < r && q < bd) { bd = q; best = i; } });
  if (best < 0) return true;
  const p = S.deco.placed[best];
  let obj = null;
  e.api.scene.traverse((o) => { if (!obj && o.userData.decoIdx === best) obj = o; });
  if (!obj) return true;
  e.sel = { id: p.id, idx: best, x: p.x, z: p.z, rot: p.rot || 0, obj, from: { x: p.x, z: p.z, rot: p.rot || 0 } };
  sfx.tap(); showSel(t);
  return true;
}
/** 유령을 끄는 중: 화면 좌표 → 땅 */
export function editDragTo(t, sx, sy) {
  const e = t.edit;
  if (!e?.sel) return;
  const g = unproject(sx, sy, t.cam, VIEW.w, VIEW.h);
  e.sel.x = snap(g.x); e.sel.z = snap(g.z); showSel(t);
}
/** 누른 자리가 고른 장식 위인가(끌어 옮기기 시작) */
export function editHit(t, sx, sy) {
  const e = t.edit;
  if (!e?.sel) return false;
  const p = project(e.sel.x, 0.6, e.sel.z, t.cam, VIEW.w, VIEW.h);
  return Math.hypot(p.x - sx, p.y - sy) < 70;
}

function problem(t) {
  const s = t.edit.sel;
  return placeProblem(S, owned(), s.id, s.x, s.z, s.idx);
}
function showSel(t) {
  const e = t.edit, s = e.sel;
  if (!s) { e.ring.visible = false; e.tools.hidden = true; return; }
  const d = DECO_BY_ID[s.id], bad = problem(t);
  s.obj.position.set(s.x, 0, s.z); s.obj.rotation.y = s.rot;
  e.ring.visible = true; e.ring.position.set(s.x, 0.03, s.z); e.ring.scale.setScalar(d.r + 0.25);
  e.ringMat.color.set(bad ? 0xf07a7a : 0x7ccf6a);
  e.tools.replaceChildren(
    h('span', { class: 'deco-tip' + (bad ? ' bad' : '') }, bad || d.name),
    h('button', { class: 'round ok', id: 'deco-ok', disabled: !!bad, 'aria-label': '놓기', onTap: () => confirmSel(t) }, '✓'),
    h('button', { class: 'round', id: 'deco-rot', 'aria-label': '돌리기', onTap: () => { s.rot = (s.rot + Math.PI / 4) % (Math.PI * 2); sfx.tap(); showSel(t); } }, '↻'),
    s.idx >= 0 ? h('button', { class: 'round', id: 'deco-store', 'aria-label': '보관하기', onTap: () => storeSel(t) }, '📦') : null,
    h('button', { class: 'round x', id: 'deco-cancel', 'aria-label': '취소', onTap: () => { sfx.tap(); cancelSel(t); drawDrawer(t); } }, '✕'));
  e.tools.hidden = false;
  placeTools(t);
}
/** 확인 버튼 묶음을 고른 장식 위에 띄운다(매 프레임) */
export function placeTools(t) {
  const e = t.edit;
  if (!e?.sel || e.tools.hidden) return;
  const p = project(e.sel.x, DECO_BY_ID[e.sel.id].s * 1.6, e.sel.z, t.cam, VIEW.w, VIEW.h);
  const r = t.root.getBoundingClientRect(), k = r.width / VIEW.w;
  e.tools.style.transform = `translate(${p.x * k}px, ${p.y * k}px) translate(-50%, -100%)`;
}

function confirmSel(t) {
  const e = t.edit, s = e.sel;
  if (problem(t)) return;
  if (s.idx < 0) {
    const fresh = placeDeco(S, owned(), s.id, s.x, s.z, s.rot);
    if (!fresh) return;
    s.obj.userData.decoIdx = S.deco.placed.length - 1;
    for (const id of fresh) { const set = DECO_SET_BY_ID[id]; grant(set.reward, 'decoSet:' + id); toast(`🎉 ${set.name} 완성! 아름다움 ★${set.star} · 보상을 받았어요`); }
  } else if (!moveDeco(S, owned(), s.idx, s.x, s.z, s.rot)) return;
  e.sel = null; e.dirty = true;
  saveState(); sfx.pop?.(); showSel(t); drawDrawer(t);
}
function storeSel(t) {
  const e = t.edit, s = e.sel;
  if (!storeDeco(S, s.idx)) return;
  e.api.scene.remove(s.obj);
  e.sel = null; e.dirty = true; saveState(); sfx.tap();
  // 번호가 당겨졌다: 다시 세워 decoIdx 를 맞춘다
  e.api.rebuild(() => drawDrawer(t));
}
function cancelSel(t) {
  const e = t.edit, s = e?.sel;
  if (!s) return;
  if (s.idx < 0) e.api.scene.remove(s.obj);
  else { s.obj.position.set(s.from.x, 0, s.from.z); s.obj.rotation.y = s.from.rot; }
  e.sel = null; showSel(t);
}
