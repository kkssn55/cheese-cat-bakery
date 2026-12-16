// 마을 꾸미기 모드(12-15 브리프): 마을 화면 아래 트레이(분류 탭 + 가로 카드)에서 3D 장식을 골라 내 땅에 놓고, 옮기고, 돌리고, 뒤집고, 보관 · 판매한다.
// 규칙 · 값은 data/town_deco.js. 여기는 화면만:
//  - 트레이: 보관함 · 오늘의 추천 · 건물 · 장식 · 자연 · 바닥·길 · 시즌 한정. 카드 = 3D 렌더 썸네일 · 이름 · 크기 · 값 · 보유 수 · 세트.
//  - 카드를 톡 → 화면 가운데에 고스트(초록 격자 = 놓을 수 있음 / 빨강 = 안 됨). 끌거나 땅을 톡해 옮기고, 아래 도구 줄에서 놓기 · 돌리기 · 뒤집기 · 보관 · 판매.
//    안 가진 장식도 고스트로 미리 놓아 보고 '사고 놓기'(구매 전 미리 보기).
//  - 놓인 장식은 길게 눌러 바로 끌어 옮긴다(톡 = 고르기). 되돌리기(↶)는 놓기 · 옮기기 · 보관 · 판매 · 프리셋을 한 걸음씩.
//  - 프리셋(기본 3칸, 냥젤리로 칸 추가) · 사진 모드(화면 글자 · 버튼을 숨기고 찍기).
//  - 배치 · 이동 · 회전 · 뒤집기 · 보관은 공짜다(냥젤리를 쓰는 것은 장식 사기와 프리셋 칸 늘리기뿐).
// 마을 화면 '상점' 버튼 · 가게 상점 '마을 꾸미기' 탭은 openDecoShop / decoShopBody 를 쓴다(같은 카드).
import { S, saveState } from '../core/state.js';
import { emit } from '../core/bus.js';
import { VIEW } from '../game/layout.js';
import { unproject, project, ZONES } from '../data/town.js';
import { landOwned } from '../data/town_land.js';
import { sfx } from '../core/sfx.js';
import { spendGems, grant } from '../game/meta.js';
import { FREE_GEMS } from '../data/meta.js';
import {
  DECO, DECO_BY_ID, SHOP_TABS, DECO_SET_BY_ID, LINE_SHOP, decoPrice, dailyDeals, buyDeco, buyBlock, invCount, ownedCount, placeDeco, moveDeco,
  storeDeco, sellDeco, sellPrice, placeProblem, snap, setItems, setDone, setBonus, townLevel, catalog, seasonNow, tokenWallet, weeklyItem,
  decoSnapshot, decoRestore, presetSlots, savePreset, loadPreset, addPresetSlot, PRESET_MAX, PRESET_SLOT_GEMS, dayNumber, TOWN_SHOPS,
} from '../data/town_deco.js';
import { emptyState } from './art_ui.js';
import { h, $, walletAmount } from './dom.js';
import { toast, panel, closeLive, modal, confirmDialog } from './ui.js';
import { shareImage, haptic } from '../platform/native.js';
import { PHOTO_MAX } from '../core/rules.js';

export const DECO_IMG = 'assets/img/deco/';
const owned = () => ZONES.map((z) => z.id).filter((id) => landOwned(S, id));
const fmt = (n) => n.toLocaleString('ko-KR');
const lv = () => townLevel(S).lv;

/** 골드 · 냥젤리 지불(모자라면 false) */
export function spendFor(kind, n, what) {
  if (kind === 'gems') return spendGems(n, what);
  if ((S.gold || 0) < n) { sfx.no?.(); toast('골드가 조금 모자라요'); return false; }
  S.gold -= n;
  return true;
}
const coinI = () => h('i', { class: 'coin' }), gemI = () => h('i', { class: 'gem' }), tokI = () => h('i', { class: 'tok' });
const priceParts = (pr) => [pr.gold ? [coinI(), fmt(pr.gold)] : null, pr.gems ? [gemI(), fmt(pr.gems)] : null, pr.token ? [tokI(), fmt(pr.token)] : null].filter(Boolean);

/** 한 장식을 산다(via: gold | gems | token). 성공하면 true.
 *  quiet: '사고 놓기'(꾸미기 모드) — 산 뒤 바로 마을에 놓으므로 '보관함에 들어갔어요' 토스트를 띄우지 않는다(놓은 결과를 부르는 쪽이 알린다) */
function buy(id, via, { quiet = false } = {}) {
  const d = DECO_BY_ID[id], why = buyBlock(S, id);
  if (why) { sfx.no?.(); toast(why); return false; }
  if (via === 'token' && tokenWallet(S).n < decoPrice(id, dayNumber(), lv()).token) { sfx.no?.(); toast(`${seasonNow().token}이(가) 모자라요 — 일일 미션 · 냥패스로 모아요`); return false; }
  if (!buyDeco(S, id, via, (k, m) => spendFor(k, m, 'deco:' + id))) return false;
  saveState(); sfx.ding?.();
  if (!quiet) toast(`'${d.name}'을(를) 샀어요! 보관함에 들어갔어요`);
  return true;
}

/** 장식 카드: 트레이(mode 'tray') · 상점(mode 'shop') 이 같이 쓴다 */
export function decoCard(d, { mode = 'shop', onPick, onChange, onTry } = {}) {
  const pr = decoPrice(d.id, dayNumber(), lv()), have = ownedCount(S, d.id), inv = invCount(S, d.id), why = buyBlock(S, d.id);
  const locked = why && !inv && !have && LINE_SHOP[d.line] && lv() < LINE_SHOP[d.line].lv;
  const se = d.season ? seasonNow() : null;
  const ribbon = pr.deal ? `오늘의 추천 −${d.gems && !d.gold ? 20 : 30}%` : d.weekly ? '주간 한정' : d.season ? '시즌 한정' : null;
  if (mode === 'tray') {
    // 슬롯에는 그림과 한 가지 상태만. 긴 이름·크기는 고스트를 고르면 도구 줄에 전부 보여 준다.
    const level = locked && LINE_SHOP[d.line].lv;
    const price = inv ? `보관 ×${inv}` : locked ? `Lv.${level} 해금` : pr.gold ? `골드 ${pr.gold}` : pr.gems ? `냥젤리 ${pr.gems}` : `토큰 ${pr.token}`;
    const title = [d.name, d.size + ' 칸', ribbon, price].filter(Boolean).join(' · ');
    return h('button', {
      class: 'tdeco-card tray' + (inv ? ' mine' : '') + (locked ? ' locked' : ''), 'data-card': d.id,
      title, 'aria-label': title,
      onTap: () => onPick?.(d.id),
    }, h('img', { src: DECO_IMG + d.id + '.webp', alt: '', draggable: false }),
    h('span', { class: 'price' }, ...(inv || locked ? [price] : priceParts(pr)[0] || [])));
  }
  const head = [
    h('img', { src: DECO_IMG + d.id + '.webp', alt: '', draggable: false }),
    h('div', { class: 'deco-caption' },
      ribbon && h('span', { class: 'ribbon' + (d.season ? ' season' : '') }, ribbon),
      h('b', {}, d.name),
      h('small', { class: 'meta' }, `${d.size} 칸`, d.set ? ` · ${DECO_SET_BY_ID[d.set].name.replace(' 세트', '')}` : '', have ? ` · 보유 ${have}` : ''),
      se && h('small', { class: 'until' }, `${se.endLabel} · 영구 소장`),
      locked && h('span', { class: 'lock' }, `Lv.${LINE_SHOP[d.line].lv} ${LINE_SHOP[d.line].name}`)),
  ];
  const btn = (via, label) => h('button', { class: 'btn ' + via, ['data-buy-' + via]: d.id, disabled: !!why, onTap: () => { if (buy(d.id, via)) onChange?.(d.id); } }, ...label);
  return h('div', { class: 'tdeco-card shop' + (locked ? ' locked' : '') + (pr.deal ? ' deal' : ''), 'data-deco': d.id }, ...head,
    h('div', { class: 'tdeco-buy' },
      onTry && !locked ? h('button', { class: 'btn ghost try', 'data-try': d.id, 'aria-label': '사기 전에 놓아 보기', onTap: () => onTry(d.id) }, '미리보기') : null,
      pr.gold ? btn('gold', [coinI(), fmt(pr.gold)]) : null,
      pr.gems ? btn('gems', [gemI(), fmt(pr.gems)]) : null,
      pr.token ? btn('token', [tokI(), fmt(pr.token)]) : null));
}

/** 탭에 들어갈 장식 목록 */
export function tabItems(tab) {
  const cat = catalog(), mine = DECO.filter((d) => invCount(S, d.id) > 0);
  if (tab === 'inv') return mine;
  if (tab === 'today') {
    const deals = dailyDeals(dayNumber(), lv()).map((id) => DECO_BY_ID[id]);
    return [...deals, weeklyItem()].filter(Boolean);
  }
  // 열린 것 먼저, 같은 줄이면 값 순
  const order = (d) => (buyBlock(S, d.id) ? 1 : 0) * 1e6 + (d.gold || (d.gems || 0) * 100 || (d.token || 0));
  return cat.filter((d) => d.cat === tab).sort((a, b) => order(a) - order(b));
}

/** 세트 · 수입 줄 */
export function setLine() {
  const sets = Object.values(DECO_SET_BY_ID).filter((s) => !s.season || s.season === seasonNow().id).map((s) => {
    const items = setItems(s.id), on = new Set((S.deco?.placed || []).map((p) => p.id)), n = items.filter((i) => on.has(i)).length;
    return h('span', { class: 'tdeco-set' + (setDone(S, s.id) || S.deco?.sets?.[s.id] ? ' done' : '') }, `${s.name} ${n}/${items.length} · +${Math.round(s.bonus * 100)}%`);
  });
  return h('div', { class: 'tdeco-sets' }, h('b', {}, `세트 수입 +${Math.round(setBonus(S) * 100)}%`), ...sets);
}

/** 상점 본문(마을 '상점' 창 · 가게 상점 '마을 꾸미기' 탭). state = { tab } */
export function decoShopBody(state, refresh, onTry, onBack) {
  const se = seasonNow(), tok = tokenWallet(S);
  const list = tabItems(state.tab), pages = Math.max(1, Math.ceil(list.length / 2));
  const page = state.page = Math.max(0, Math.min(pages - 1, state.page || 0));
  const turn = n => { state.page = n; refresh(); };
  const tabs = h('div', { class: 'tabs tdeco-shop-tabs' }, ...SHOP_TABS.map(([k, label]) =>
    h('button', { class: 'chip' + (state.tab === k ? ' on' : ''), 'data-shop-tab': k, 'aria-pressed': String(state.tab === k), onTap: () => { state.tab = k; turn(0); } }, label)));
  const benefits = () => {
    const notes = state.tab === 'season'
      ? [`${se.name} · ${se.endLabel} · ${se.token} ${fmt(tok.n)}개`, '일일 미션과 냥패스 무료 트랙에서 모아요.', '구매한 장식은 시즌이 끝나도 남아요.']
      : state.tab === 'today'
        ? ['매일 자정 추천 3종 · 골드 30%, 냥젤리 20% 할인', '매주 월요일 주간 한정 장식 1종', '무료 냥젤리 · ' + FREE_GEMS.join(' · ')]
        : ['고른 장식을 그대로 받아요.', '배치, 이동, 회전, 보관은 무료예요.'];
    const dialog = modal(h('h2', {}, '혜택과 세트 정보'),
      h('div', { class: 'deco-benefits' }, ...notes.map(line => h('p', { class: 'tdeco-note' }, line)), setLine()),
      h('button', { class: 'btn', onTap: () => dialog.remove() }, '확인'));
    dialog.classList.add('deco-details');
  };
  const cards = list.slice(page * 2, page * 2 + 2).map(d => decoCard(d, { mode: 'shop', onChange: refresh, onTry }));
  const wallet = h('div', { class: 'tdeco-wallet', 'aria-label': `골드 ${fmt(S.gold)} · 냥젤리 ${fmt(S.gems)} · ${se.token} ${fmt(tok.n)}` },
    coinI(), walletAmount(S.gold), gemI(), walletAmount(S.gems), tokI(), walletAmount(tok.n));
  const nav = (offset, label) => h('button', { class: 'chip', disabled: page + offset < 0 || page + offset >= pages,
    'data-deco-page': offset, onTap: () => turn(page + offset) }, label);
  return h('div', { class: 'tdeco-shop' }, tabs,
    h('div', { class: 'shop-deco' }, ...(cards.length ? cards : [emptyState(state.tab === 'inv' ? '보관함이 비었어요' : '지금은 상품이 없어요', { cls: 'tdeco-empty' })])),
    h('div', { class: 'tdeco-shop-top' },
      onBack && h('button', { class: 'chip', onTap: onBack }, '상점으로'), wallet,
      h('button', { class: 'chip', id: 'deco-benefits', onTap: benefits }, '세트 혜택'),
      nav(-1, '이전'), h('span', { class: 'deco-index', 'aria-live': 'polite' }, `${page + 1} / ${pages}`), nav(1, '다음')));
}

/** 마을 화면 '상점' 창 */
export function openDecoShop(tab = 'today', onTry) {
  const st = { tab };
  let redraw = null;
  const live = panel('꾸미기 상점', () => decoShopBody(st, () => redraw(), onTry && ((id) => { closeLive(); onTry(id); })), 'tdeco-shop-panel');
  // 창 공통 0.3초 새로 그리기는 카드 · 가로 스크롤을 매번 갈아엎는다 → 지갑이 바뀔 때만 다시 그린다
  redraw = live.update;
  const key = () => `${S.gold}|${S.gems}|${tokenWallet(S).n}`;
  let last = key();
  live.update = () => { const k = key(); if (k !== last) { last = k; redraw(); } };
  return live;
}

// ───────── 꾸미기 모드 ─────────
/** 놓을 자리 표시 색: 됨(크림빛 금색) · 안 됨(산호색) */
export const FOOT_OK = 0xffd45e, FOOT_BAD = 0xff7a70;
/** 놓을 자리 표시 그림(흰색): 둥근 네모 점선 테두리 + 안쪽으로 옅어지는 빛 · 가운데는 거의 비친다(칠한 판으로 안 보이게) */
export function footprintCanvas(size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), m = size * 0.09, w = size - m * 2, rad = size * 0.26;
  const path = () => { g.beginPath(); g.roundRect(m, m, w, w, rad); };
  // 안쪽 빛: 테두리에서 안쪽으로 옅어진다(가운데 알파 0.1)
  g.save(); path(); g.clip();
  const gr = g.createRadialGradient(size / 2, size / 2, w * 0.12, size / 2, size / 2, w * 0.72);
  gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.65, 'rgba(255,255,255,0.32)'); gr.addColorStop(1, 'rgba(255,255,255,0.75)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size); g.restore();
  // 점선 테두리(그림자 한 겹 아래)
  g.lineCap = 'round'; g.setLineDash([size * 0.09, size * 0.065]);
  g.strokeStyle = 'rgba(80,50,20,0.55)'; g.lineWidth = size * 0.075; path(); g.stroke(); // 밝은 바닥(나무 데크 · 판석)에서도 보이게 어두운 테 한 겹
  g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = size * 0.05; path(); g.stroke();
  g.setLineDash([]);
  return c;
}

/** 꾸미기 모드 시작. api: { THREE, scene, glbObj(id, s), loadExtra(ids), rebuild(then), renderNow(), hud() } */
export function enterEdit(t, api, pick = null) {
  if (t.edit) { if (pick) pickItem(t, pick); return; }
  const e = t.edit = { tab: 'inv', sel: null, dirty: false, redraw: true, api, undo: [] };
  // 편집이 시작되면 가게 문에서 이어진 관성은 멈춘다. 고른 물체 아래의 땅이 밀리지 않아야 한다.
  t.goal = null; t.vel.x = t.vel.z = 0;
  t.zoomTo = t.cam.zoom;
  if (!DECO.some((d) => invCount(S, d.id))) e.tab = 'today';
  t.root.classList.add('editing');
  e.tray = h('div', { class: 'town-edit', id: 'town-edit' });
  e.pointer = h('img', { class: 'tdeco-pointer', src: 'assets/img/interface/tutorial.webp', alt: '', hidden: true });
  e.tools = h('div', { class: 'tdeco-tools', id: 'tdeco-tools', hidden: true });
  t.root.append(e.tray, e.tools, e.pointer);
  // 놓을 자리 표시(바닥): 칠한 네모 판(12-17 검수 '배치 미리보기 녹색 매트' — 직사각형 색 판) 대신 둥근 점선 테두리 + 가장자리만 옅게 빛나는 발자리.
  // 됨 = 크림빛 금색 / 안 됨 = 산호색(재질 color 로 물들인다 — 그림은 흰색 한 장). 놓는 물건이 표시를 가리게 깊이 검사는 켠다.
  const { THREE } = api;
  e.gridTex = new THREE.CanvasTexture(footprintCanvas()); e.gridTex.colorSpace = THREE.SRGBColorSpace;
  e.gridMat = new THREE.MeshBasicMaterial({ map: e.gridTex, color: FOOT_OK, transparent: true, depthWrite: false });
  e.grid = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), e.gridMat);
  e.grid.position.y = 0.04; e.grid.visible = false; e.grid.renderOrder = 20;
  api.scene.add(e.grid);
  e.ring = e.grid; // town.js 가 다시 세울 때 다시 붙인다
  drawTray(t);
  if (pick) pickItem(t, pick);
}

export function exitEdit(t) {
  const e = t.edit;
  if (!e) return;
  cancelSel(t);
  e.tray.remove(); e.tools.remove(); e.pointer.remove(); e.presetEl?.remove();
  e.api.scene.remove(e.grid); e.grid.geometry.dispose(); e.gridMat.dispose(); e.gridTex.dispose();
  t.edit = null;
  t.root.classList.remove('editing', 'picking');
  if (e.dirty) e.api.rebuild();
  e.api.hud?.();
}

/**
 * 마을을 다시 세운 뒤(마을 레벨 업 · 땅 넓히기 · 이벤트 가판 · 보관/판매): 다시 세우기는 장면을 비우므로
 * 꾸미기 중이면 놓을 자리 격자와 고른 것을 다시 붙인다. 예전에는 꾸미다가 레벨이 오르면 그 뒤로 격자(초록/빨강)가 안 보였다.
 *  - 새로 놓는 고스트(idx < 0): 옛 모형은 레이어와 함께 버려졌다 → 새 레이어에서 다시 만든다(없으면 받아 온다).
 *  - 놓인 것을 옮기는 중(idx ≥ 0): 새로 선 같은 번호 물체로 바꿔 쥐고, 옮기던 자리 · 방향을 그대로 보인다.
 */
export async function reattachEdit(t) {
  const e = t.edit;
  if (!e) return;
  e.redraw = true;
  if (!e.grid.parent) e.api.scene.add(e.grid);
  const s = e.sel;
  if (s && s.idx >= 0) {
    let obj = null;
    e.api.scene.traverse((o) => { if (!obj && o.userData.decoIdx === s.idx) obj = o; });
    if (obj) s.obj = obj; else e.sel = null;
  } else if (s) {
    const d = DECO_BY_ID[s.id];
    let obj = e.api.glbObj(d.glb, d.s);
    if (!obj) { await e.api.loadExtra([d.glb]); if (t.edit !== e || e.sel !== s) return; obj = e.api.glbObj(d.glb, d.s); }
    if (obj) { obj.userData.dyn = true; s.obj = obj; e.api.scene.add(obj); } else e.sel = null;
  }
  showSel(t);
  if (!s) warmTray(t);
}

// 탭을 고른 뒤 처음 보이는 장식만 미리 준비한다. 전체 카탈로그를 디코딩하지 않는다.
function warmTray(t) {
  const e = t.edit;
  if (!e || e.sel || e.pending) return;
  const ids = tabItems(e.tab).filter(d => invCount(S, d.id) || !buyBlock(S, d.id)).slice(0, 3);
  for (const d of ids) e.api.loadExtra([d.glb]).catch(() => {}); // 탭할 때 누락을 다시 확인한다.
}

function drawTray(t) {
  const e = t.edit;
  if (!e) return;
  const tabs = h('div', { class: 'tdeco-tabs' }, ...[['inv', '보관함'], ...SHOP_TABS.filter(([k]) => k !== 'inv')].map(([k, label]) =>
    h('button', { class: 'tab' + (e.tab === k ? ' on' : ''), 'data-deco-tab': k, 'aria-pressed': String(e.tab === k), onTap: () => {
      e.tab = k; e.trayIndex = 0; e.pending = null; sfx.tap(); drawTray(t); warmTray(t);
    } }, label)));
  const side = h('div', { class: 'tdeco-side' },
    h('button', { class: 'round', id: 'tdeco-undo', disabled: !e.undo.length, 'aria-label': '되돌리기', onTap: () => undo(t) }, '되돌림'),
    h('button', { class: 'round', id: 'tdeco-preset', 'aria-label': '프리셋', onTap: () => openPresets(t) }, '저장'),
    h('button', { class: 'round', id: 'tdeco-photo', 'aria-label': '사진 모드', onTap: () => enterPhoto(t) }, '사진'),
    h('button', { class: 'btn tdeco-done', id: 'tdeco-done', onTap: () => { sfx.tap(); exitEdit(t); } }, '완료'));
  const list = tabItems(e.tab);
  const head = h('div', { class: 'tdeco-head' }, tabs, side);
  if (!list.length) {
    e.tray.replaceChildren(head, emptyState('보관함이 비었어요. 추천이나 분류 탭에서 물건을 골라 보세요.', { cls: 'tdeco-empty', small: true }));
    return;
  }
  const slots = 6; // 제공된 트레이 그림의 실제 칸 수
  const row = h('div', { class: 'tdeco-row' }, list.map(d => decoCard(d, { mode: 'tray', onPick: id => pickItem(t, id) })));
  const step = () => row.clientWidth / slots;
  const arrow = (dir, label) => h('button', {
    class: 'round tray-arrow ' + (dir < 0 ? 'prev' : 'next'), 'aria-label': label, hidden: list.length <= slots,
    onTap: () => { row.scrollLeft = (e.trayIndex + dir * slots) * step(); },
  }, dir < 0 ? '이전' : '다음');
  const prev = arrow(-1, '이전 장식'), next = arrow(1, '다음 장식');
  function sync() {
    if (!row.clientWidth) return;
    e.trayIndex = Math.round(row.scrollLeft / step());
    prev.disabled = e.trayIndex === 0;
    next.disabled = e.trayIndex + slots >= list.length;
  }
  e.tray.replaceChildren(head, h('div', { class: 'tray-art' }, prev, row, next));
  row.addEventListener('scroll', sync);
  row.scrollLeft = (e.trayIndex || 0) * step();
  sync();
}

// ───────── 고르기 · 고스트 ─────────
function center(t) {
  const g = unproject(VIEW.w / 2, VIEW.h * 0.45, t.cam, VIEW.w, VIEW.h);
  return [snap(g.x), snap(g.z)];
}
/** 화면 가운데에서 가장 가까운, 놓을 수 있는 자리(없으면 가운데) — 고스트가 처음부터 초록으로 뜨게 */
function startSpot(t, id) {
  const [cx, cz] = center(t), own = owned();
  for (let r = 0; r <= 14; r += 0.5) {
    const n = Math.max(1, Math.round(r * 8));
    for (let k = 0; k < n; k++) {
      const x = snap(cx + r * Math.cos(k / n * 2 * Math.PI)), z = snap(cz + r * Math.sin(k / n * 2 * Math.PI));
      if (!placeProblem(S, own, id, x, z)) return [x, z];
    }
  }
  return [cx, cz];
}
/** 트레이 카드를 톡: 가진 것이면 놓기, 안 가진 것이면 미리 놓아 보기(사고 놓기) */
async function pickItem(t, id) {
  const e = t.edit; if (!e) return;
  e.pending = null;
  const d = DECO_BY_ID[id];
  if (!invCount(S, id)) {
    const why = buyBlock(S, id);
    if (why) { sfx.no?.(); toast(why); return; }
  }
  cancelSel(t);
  let obj = e.api.glbObj(d.glb, d.s);
  if (!obj) {
    const request = e.pending = { id };
    const timer = setTimeout(() => {
      if (t.edit === e && e.pending === request) toast('장식을 불러오는 중이에요…');
    }, 400);
    try { await e.api.loadExtra([d.glb]); }
    catch (err) { console.warn('[town] 장식 준비 실패', id, err); }
    finally { clearTimeout(timer); }
    if (t.edit !== e || e.pending !== request) return;
    e.pending = null;
    if (e.sel || t.root.classList.contains('photo')) return;
    obj = e.api.glbObj(d.glb, d.s);
    if (!obj) { toast('장식을 불러오지 못했어요. 잠시 뒤에 다시 눌러 주세요'); return; }
  }
  const [x, z] = startSpot(t, id);
  e.sel = { id, idx: -1, x, z, rot: d.rot0 || 0, flip: false, obj, buy: !invCount(S, id) };
  obj.userData.dyn = true; e.api.scene.add(obj);
  sfx.tap(); showSel(t);
}
/** 놓인 장식 번호(화면 점 근처) */
function placedAt(t, sx, sy) {
  const g = unproject(sx, sy, t.cam, VIEW.w, VIEW.h);
  let best = -1, bd = 1e9;
  (S.deco?.placed || []).forEach((p, i) => { const q = Math.hypot(p.x - g.x, p.z - g.z), r = (DECO_BY_ID[p.id]?.r || 0.8) + 0.4; if (q < r && q < bd) { bd = q; best = i; } });
  return best;
}
function selectPlaced(t, i) {
  const e = t.edit, p = S.deco.placed[i];
  let obj = null;
  e.api.scene.traverse((o) => { if (!obj && o.userData.decoIdx === i) obj = o; });
  if (!obj) return false;
  e.sel = { id: p.id, idx: i, x: p.x, z: p.z, rot: p.rot || 0, flip: !!p.flip, obj, from: { x: p.x, z: p.z, rot: p.rot || 0, flip: !!p.flip } };
  sfx.tap(); showSel(t);
  return true;
}
/** 꾸미기 중 땅을 톡: 고른 게 있으면 그 자리로 옮기고, 없으면 놓인 장식을 고른다 */
export function editTap(t, sx, sy) {
  const e = t.edit;
  if (!e) return false;
  if (e.sel) {
    const g = unproject(sx, sy, t.cam, VIEW.w, VIEW.h);
    e.sel.x = snap(g.x); e.sel.z = snap(g.z); showSel(t);
    return true;
  }
  const i = placedAt(t, sx, sy);
  if (i >= 0) selectPlaced(t, i);
  return true;
}
/** 길게 누르기: 놓인 장식을 바로 집어 끈다. 집었으면 true */
export function editLongPress(t, sx, sy) {
  const e = t.edit;
  if (!e || e.sel) return false;
  const i = placedAt(t, sx, sy);
  if (i < 0 || !selectPlaced(t, i)) return false;
  haptic?.('LIGHT');
  return true;
}
/** 고스트를 끄는 중: 화면 좌표 → 땅 */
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
  return Math.hypot(p.x - sx, p.y - sy) < 90;
}

const problem = (t) => { const s = t.edit.sel; return placeProblem(S, owned(), s.id, s.x, s.z, s.idx); };
function showSel(t) {
  const e = t.edit, s = e?.sel;
  if (!e) return;
  e.redraw = true;
  t.root.classList.toggle('picking', !!s);
  if (!s) { e.pointer.hidden = true; e.grid.visible = false; e.tools.hidden = true; return; }
  const d = DECO_BY_ID[s.id], bad = problem(t);
  s.obj.position.set(s.x, 0, s.z); s.obj.rotation.y = s.rot;
  s.obj.scale.x = Math.abs(s.obj.scale.x) * (s.flip ? -1 : 1);
  e.grid.visible = true; e.grid.position.set(s.x, 0.04, s.z);
  e.grid.scale.set(d.cells + 0.3, 1, d.cells + 0.3); // 테두리가 물건 바닥 바깥에 오게 조금 넓게
  e.gridMat.color.set(bad ? FOOT_BAD : FOOT_OK);
  const pr = decoPrice(s.id, dayNumber(), lv()), sell = s.idx >= 0 ? sellPrice(s.id) : 0;
  const via = pr.gold ? 'gold' : pr.gems ? 'gems' : 'token';
  const okLabel = s.buy ? ['사고 놓기 ', ...priceParts(pr).find((x, i) => i === 0)] : ['놓기'];
  e.tools.replaceChildren(...[
    h('span', { class: 'tdeco-tip' + (bad ? ' bad' : '') }, bad || `${d.name} · ${d.size} 칸`),
    h('button', { class: 'btn ok', id: 'tdeco-ok', disabled: !!bad, onTap: () => confirmSel(t, via) }, ...okLabel),
    s.buy && pr.gold && pr.gems ? h('button', { class: 'btn ok alt', id: 'tdeco-ok-gems', disabled: !!bad, onTap: () => confirmSel(t, 'gems') }, gemI(), fmt(pr.gems)) : null,
    s.buy && pr.token && (pr.gold || pr.gems) ? h('button', { class: 'btn ok alt', id: 'tdeco-ok-token', disabled: !!bad, onTap: () => confirmSel(t, 'token') }, tokI(), fmt(pr.token)) : null,
    h('button', { class: 'round', id: 'tdeco-rot', 'aria-label': '돌리기', onTap: () => { s.rot = (s.rot + Math.PI / 4) % (Math.PI * 2); sfx.tap(); showSel(t); } }, '↻'),
    h('button', { class: 'round', id: 'tdeco-flip', 'aria-label': '뒤집기', onTap: () => { s.flip = !s.flip; sfx.tap(); showSel(t); } }, '⇋'),
    s.idx >= 0 ? h('button', { class: 'round', id: 'tdeco-store', 'aria-label': '보관하기', onTap: () => storeSel(t) }, '📦') : null,
    s.idx >= 0 && sell ? h('button', { class: 'round sell', id: 'tdeco-sell', 'aria-label': `팔기 ${sell}`, onTap: () => sellSel(t) }, coinI()) : null,
    h('button', { class: 'round no', id: 'tdeco-cancel', 'aria-label': '취소', onTap: () => { sfx.tap(); cancelSel(t); drawTray(t); } }, '✕')].filter(Boolean));
  e.tools.hidden = false;
}
/** 작은 우편함 등도 고른 자리가 보이도록 손 그림을 바닥 발자리 바로 옆에 붙인다.
 * 도구나 지갑 근처에서는 숨기고, 드래그 판정은 기존 3D 장식과 바닥에만 맡긴다. */
export function placeTools(t) {
  const e = t.edit, s = e?.sel;
  if (!s) return;
  const point = project(s.x, .6, s.z, t.cam, VIEW.w, VIEW.h);
  const x = Math.round(point.x + 27), y = Math.round(point.y - 66);
  const hide = x < VIEW.sl || x + 69 > VIEW.w - VIEW.sr || y < 86 || y + 77 > VIEW.h - VIEW.sb - 124;
  if (e.pointer.hidden !== hide) e.pointer.hidden = hide;
  if (!hide && (e.px !== x || e.py !== y)) {
    e.pointer.style.transform = `translate(${x}px, ${y}px) rotate(180deg)`;
    e.px = x; e.py = y;
  }
}

function pushUndo(e, extra = {}) {
  e.undo.push({ ...decoSnapshot(S), ...extra });
  if (e.undo.length > 30) e.undo.shift();
}
function afterChange(t, fresh = []) {
  const e = t.edit;
  for (const id of fresh) {
    const set = DECO_SET_BY_ID[id];
    grant(set.reward, 'decoSet:' + id);
    toast(`🎉 ${set.name} 완성! 마을 수입 +${Math.round(set.bonus * 100)}% · 보상을 받았어요`);
  }
  e.dirty = true;
  saveState();
  e.api.hud?.();
  drawTray(t);
}
function confirmSel(t, via) {
  const e = t.edit, s = e.sel;
  if (!s || problem(t)) return;
  const bought = s.buy, name = DECO_BY_ID[s.id].name;
  if (s.buy) { if (!buy(s.id, via, { quiet: true })) return; s.buy = false; }
  pushUndo(e);
  let fresh;
  if (s.idx < 0) {
    fresh = placeDeco(S, owned(), s.id, s.x, s.z, s.rot, s.flip);
    if (!fresh) { e.undo.pop(); if (bought) toast(`'${name}'을(를) 샀어요! 보관함에 들어갔어요`); return; } // 산 것은 보관함에 남는다
    if (bought) toast(`'${name}'을(를) 사서 마을에 놓았어요!`);
    s.obj.userData.decoIdx = S.deco.placed.length - 1;
  } else {
    fresh = moveDeco(S, owned(), s.idx, s.x, s.z, s.rot, s.flip);
    if (!fresh) { e.undo.pop(); return; }
  }
  emit('progress', 'deco', 1);
  e.sel = null; sfx.pop?.(); showSel(t);
  afterChange(t, fresh);
}
function storeSel(t) {
  const e = t.edit, s = e.sel;
  pushUndo(e);
  if (!storeDeco(S, s.idx)) { e.undo.pop(); return; }
  e.api.scene.remove(s.obj);
  e.sel = null; showSel(t); sfx.tap();
  afterChange(t);
  e.api.rebuild(() => drawTray(t)); // 번호가 당겨졌다: 다시 세워 decoIdx 를 맞춘다
}
async function sellSel(t) {
  const e = t.edit, s = e.sel, n = sellPrice(s.id);
  if (!n || !(await confirmDialog(`'${DECO_BY_ID[s.id].name}'을(를) 골드 ${fmt(n)}에 팔까요?\n(보관하기는 공짜예요)`))) return;
  if (!t.edit || t.edit.sel !== s) return;
  pushUndo(e, { soldGold: n });
  if (!sellDeco(S, s.id, s.idx)) { e.undo.pop(); return; }
  S.gold += n;
  e.api.scene.remove(s.obj);
  e.sel = null; showSel(t); sfx.coin?.();
  toast(`골드 ${fmt(n)}을 받았어요`);
  afterChange(t);
  e.api.rebuild(() => drawTray(t));
}
function cancelSel(t) {
  const e = t.edit, s = e?.sel;
  if (e) { e.pending = null; e.redraw = true; }
  if (!s) return;
  if (s.idx < 0) e.api.scene.remove(s.obj);
  else { s.obj.position.set(s.from.x, 0, s.from.z); s.obj.rotation.y = s.from.rot; s.obj.scale.x = Math.abs(s.obj.scale.x) * (s.from.flip ? -1 : 1); }
  e.sel = null; showSel(t);
}
function undo(t) {
  const e = t.edit, snap0 = e?.undo.pop();
  if (!snap0) return;
  cancelSel(t);
  decoRestore(S, snap0);
  saveState(); sfx.tap();
  e.dirty = true;
  e.api.rebuild(() => { drawTray(t); e.api.hud?.(); });
  toast('한 걸음 되돌렸어요');
}

// ───────── 프리셋 ─────────
function openPresets(t) {
  const e = t.edit;
  e.presetEl?.remove();
  const close = () => { e.presetEl?.remove(); e.presetEl = null; };
  const draw = () => {
    const slots = S.deco.presets.map((p, i) => h('div', { class: 'preset-slot' + (p ? ' full' : '') },
      h('b', {}, `프리셋 ${i + 1}`), h('small', {}, p ? `장식 ${p.placed.length}개` : '비어 있음'),
      h('button', { class: 'btn', 'data-preset-save': i, onTap: () => { savePreset(S, i); saveState(); sfx.ding?.(); toast(`프리셋 ${i + 1}에 지금 모습을 담았어요`); draw(); } }, '저장'),
      h('button', { class: 'btn ghost', 'data-preset-load': i, disabled: !p, onTap: () => {
        pushUndo(e); cancelSel(t);
        const r = loadPreset(S, owned(), i);
        saveState(); close(); e.dirty = true;
        e.api.rebuild(() => { drawTray(t); e.api.hud?.(); });
        toast(r.missing ? `${r.placed}개를 놓았어요 (보관함에 없는 ${r.missing}개는 빼고)` : `프리셋 ${i + 1}을(를) 불러왔어요`);
      } }, '불러오기')));
    const more = presetSlots(S) < PRESET_MAX ? h('button', { class: 'btn pinkbtn', id: 'preset-add', onTap: () => {
      if (addPresetSlot(S, (k, n) => spendFor(k, n, 'presetSlot'))) { saveState(); sfx.ding?.(); draw(); }
    } }, '칸 늘리기 ', gemI(), String(PRESET_SLOT_GEMS)) : null;
    e.presetEl.replaceChildren(h('div', { class: 'preset-head' }, h('b', {}, '꾸미기 프리셋'), h('button', { class: 'round no', 'aria-label': '프리셋 닫기', id: 'preset-close', onTap: close }, '✕')),
      h('div', { class: 'preset-list' }, ...slots), ...(more ? [more] : []));
  };
  e.presetEl = h('div', { class: 'tdeco-presets', id: 'tdeco-presets' });
  t.root.append(e.presetEl);
  draw();
}

// ───────── 사진 모드 ─────────
function enterPhoto(t) {
  const e = t.edit;
  cancelSel(t);
  t.root.classList.add('photo');
  e.grid.visible = false;
  const bar = h('div', { class: 'town-photo-bar', id: 'town-photo-bar' },
    h('button', { class: 'round shot', id: 'town-shot', 'aria-label': '찍기', onTap: () => shoot(t) }, '📸'),
    h('button', { class: 'round no', id: 'town-photo-x', 'aria-label': '사진 모드 닫기', onTap: () => { bar.remove(); t.root.classList.remove('photo'); } }, '✕'));
  t.root.append(bar);
}
function shoot(t) {
  t.edit?.api.renderNow?.();
  const src = t.canvas, full = src.toDataURL('image/jpeg', 0.92);
  const th = document.createElement('canvas'); th.width = 320; th.height = 180;
  const cw = Math.min(src.width, src.height * 16 / 9), ch = cw * 9 / 16;
  th.getContext('2d').drawImage(src, (src.width - cw) / 2, (src.height - ch) / 2, cw, ch, 0, 0, 320, 180);
  S.photos ||= [];
  S.photos.unshift({ t: Date.now(), d: th.toDataURL('image/jpeg', 0.7) });
  S.photos.length = Math.min(S.photos.length, PHOTO_MAX);
  saveState(); sfx.ding?.(); haptic?.('MEDIUM');
  const name = `cheesecat-town-${Date.now()}.jpg`;
  const el = modal(h('h2', {}, '찰칵! 앨범에 담았어요'), h('img', { src: full, class: 'photo-img' }),
    h('div', { class: 'row' },
      h('button', { class: 'btn', onTap: () => shareImage(full, name) }, '저장 · 공유'),
      h('button', { class: 'btn ghost', onTap: () => el.remove() }, '닫기')));
}

/** 레벨이 올랐는지 보고 알린다(마을 HUD 가 부른다). 새로 연 가게 목록 */
export function checkLevelUp() {
  const now = lv();
  if (!S.deco.lvSeen) { S.deco.lvSeen = now; return []; } // 처음 보는 세이브: 지금 레벨부터 센다
  const seen = S.deco.lvSeen;
  if (now <= seen) { S.deco.lvSeen = Math.max(seen, now); return []; }
  S.deco.lvSeen = now;
  const shops = TOWN_SHOPS.filter((s) => s.lv > seen && s.lv <= now);
  toast(`마을 Lv.${now}!` + (shops.length ? ` ${shops.map((s) => s.name).join(' · ')}이(가) 열렸어요 — ${shops[0].desc}` : ' 넓힐 수 있는 땅을 확인해 보세요'), 'level-up');
  saveState();
  return shops;
}
