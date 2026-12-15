// 마을 꾸미기 상점 창(12-15): 카탈로그(data/deco_shop.js)를 분류 · 오늘의 추천 · 세트로 보여 주고, 코인 · 젤리로 산다. 보관함 탭에서 판다.
// 규칙은 core/deco.js. 이 창은 HUD 메뉴 '마을 꾸미기' 와 꾸미기 모드 서랍(ui/deco_edit.js)이 같이 연다.
//  - 젤리(유료 재화)로 살 때만 한 번 더 묻는다. 코인은 바로.
//  - 아직 가게 단계가 모자란 코인 장식은 '가게 N단계' 로 잠겨 보인다(값은 보인다 — 무엇을 향해 키우는지 알게).
//  - 사면 bus 'decoBought'(id) 를 낸다: 열려 있는 꾸미기 모드가 서랍을 새로 그린다.
import { S, saveState } from '../core/state.js';
import { emit } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import { spendGems, grant } from '../game/meta.js';
import { DECO, DECO_BY_ID, DECO_CATS, DECO_SET_BY_ID, decoPrice, dailyDeals, setItems, DECO_MAX_EACH, BEAUTY_MAX, BEAUTY_PER_STAR } from '../data/deco_shop.js';
import { buyDeco, buyProblem, ownedCount, invCount, sellDeco, sellPrice, sellProblem, editOpen, townBeauty, setProgress, decoState, BEAUTY_INCOME_LIVE } from '../core/deco.js';
import { h, coin } from './dom.js';
import { panel, toast, confirmDialog, closeLive } from './ui.js';

export const DECO_ICON = (id) => `assets/img/deco_shop/${id}.webp`;
const fmt = (n) => n.toLocaleString();
const gem = (n) => h('span', { class: 'cost' }, h('i', { class: 'gem' }), n);

/** 코인 · 젤리를 낸다(모자라면 false — 젤리는 젤리 상점으로 안내된다) */
export function payDeco(kind, n, what) {
  if (kind === 'gems') return spendGems(n, what);
  if (S.gold < n) { sfx.no?.(); toast(`코인이 ${fmt(n - Math.floor(S.gold))} 모자라요`); return false; }
  S.gold -= n;
  emit('spend', { gold: n }, what);
  return true;
}

/** 산다(젤리면 먼저 묻는다). edit = 열려 있는 꾸미기 세션(있으면 초안 보관함에도 넣는다). 산 뒤 then(id) */
export async function buyFlow(id, via, { edit = null, then = null } = {}) {
  const d = DECO_BY_ID[id], pr = decoPrice(id);
  const why = buyProblem(S, id, via);
  if (why) { sfx.no?.(); toast(why); return false; }
  if (via === 'gems' && !(await confirmDialog(`'${d.name}'을(를) 젤리 ${pr.gems}개로 살까요?`))) return false;
  const r = buyDeco(S, id, via, (k, n) => payDeco(k, n, 'deco:' + id), { edit });
  if (!r.ok) return false;
  saveState();
  sfx.ding?.();
  toast(`'${d.name}' 을(를) 샀어요! 마을 꾸미기 보관함에 넣었어요`);
  emit('decoBought', id);
  then?.(id);
  return true;
}

/** 아름다움 줄: ★ 합 · (수익 보너스) · 세트 진행 */
export function beautyLine(placed) {
  const star = townBeauty(S, placed);
  return h('div', { class: 'deco-beauty' },
    h('b', { class: 'deco-star' }, `마을 아름다움 ★ ${fmt(star)}`),
    // 수익 % 는 ★ 와 같은 목록(꾸미기 중이면 초안)으로 — 세이브 쪽 값으로 재면 ★ 와 어긋나 보인다
    BEAUTY_INCOME_LIVE && h('span', { class: 'deco-bonus' }, `가게 수익 +${(Math.min(BEAUTY_MAX, star * BEAUTY_PER_STAR) * 100).toFixed(1)}%`),
    ...setProgress(S, placed).map((p) => h('span', { class: 'deco-set' + (p.done ? ' done' : ''), 'data-set': p.id }, `${p.name} ${p.have}/${p.total}`)));
}

/** 상품 카드 하나. opt: { edit, onBought, compact } */
export function decoCard(d, opt = {}) {
  const pr = decoPrice(d.id), have = ownedCount(S, d.id), lockGold = (S.shopLv || 1) < (d.lv || 1);
  const full = have >= DECO_MAX_EACH, lockAll = lockGold && !d.gems;
  const buy = (via) => () => buyFlow(d.id, via, { edit: opt.edit, then: opt.onBought });
  const price = (kind, n, base) => h('button', {
    class: 'btn deco-buy-' + kind + (kind === 'gems' ? ' pinkbtn' : ''), [`data-buy-${kind}`]: d.id,
    disabled: full || (kind === 'gold' && lockGold) ? true : false, onTap: buy(kind),
  }, h('i', { class: kind === 'gems' ? 'gem' : 'coin' }), fmt(n), pr.deal && base !== n ? h('s', {}, fmt(base)) : null);
  return h('div', { class: 'deco-card' + (pr.deal ? ' deal' : '') + (lockAll ? ' locked' : '') + (opt.compact ? ' compact' : ''), 'data-deco': d.id },
    pr.deal && h('span', { class: 'ribbon' }, '오늘의 추천'),
    h('img', { src: DECO_ICON(d.id), alt: '', draggable: false, loading: 'lazy' }),
    h('b', { class: 'nm' }, d.name),
    h('small', { class: 'meta' }, `★ ${d.star}`, d.set ? h('em', {}, DECO_SET_BY_ID[d.set].name) : null, have ? ` · ${have}개 있음` : ''),
    lockAll ? h('div', { class: 'deco-lock' }, `가게 ${d.lv}단계에 열려요`, h('small', {}, coin(fmt(pr.gold))))
      : h('div', { class: 'deco-buy' },
        pr.gold ? (lockGold ? h('span', { class: 'deco-lv' }, `코인은 ${d.lv}단계`) : price('gold', pr.gold, d.gold)) : null,
        pr.gems ? price('gems', pr.gems, d.gems) : null),
    full && h('span', { class: 'deco-full' }, '최대'));
}

/** 카탈로그 정렬: 살 수 있는 것 → 잠긴 것, 그 안에서 단계 · 값 순 */
const rank = (d) => (((S.shopLv || 1) < (d.lv || 1) && !d.gems) ? 1e9 : 0) + (d.gold ? (d.lv || 1) * 1e6 + d.gold : 5e5 + d.gems * 100);

/** 상점 몸통(창 · 서랍이 같이 쓴다). st = { tab: 'shop' | 'inv', cat: 'all' | 분류 }, redraw = 다시 그리기 */
export function decoShopBody(st, redraw, opt = {}) {
  const tabs = h('div', { class: 'deco-tabs' },
    ...[['shop', '상점'], ['inv', `보관함 ${Object.values(decoState(S).inv).reduce((a, n) => a + n, 0)}`]].map(([k, label]) =>
      h('button', { class: 'tab' + (st.tab === k ? ' on' : ''), 'data-deco-tab': k, onTap: () => { sfx.tap(); st.tab = k; redraw(); } }, label)),
    h('div', { class: 'deco-cats' }, ...[['all', '전체'], ...DECO_CATS].map(([k, label]) =>
      h('button', { class: 'chip' + (st.cat === k ? ' on' : ''), 'data-deco-cat': k, onTap: () => { sfx.tap(); st.cat = k; redraw(); } }, label))));
  const inCat = (d) => st.cat === 'all' || d.cat === st.cat;
  if (st.tab === 'inv') {
    const mine = DECO.filter((d) => inCat(d) && invCount(S, d.id) > 0);
    return h('div', { class: 'deco-shop' }, beautyLine(opt.placed), tabs,
      mine.length ? h('div', { class: 'deco-grid' }, ...mine.map((d) => h('div', { class: 'deco-card inv', 'data-inv': d.id },
        h('img', { src: DECO_ICON(d.id), alt: '', draggable: false, loading: 'lazy' }),
        h('b', { class: 'nm' }, d.name), h('span', { class: 'count' }, `×${invCount(S, d.id)}`),
        h('small', { class: 'meta' }, `★ ${d.star}`),
        !sellPrice(d.id) ? h('small', { class: 'deco-nosell' }, '젤리 장식은 팔 수 없어요')
          : editOpen() ? h('small', { class: 'deco-nosell' }, '꾸미기를 마친 뒤 팔 수 있어요')
            : h('button', { class: 'btn ghost deco-sell', 'data-sell': d.id, onTap: async () => {
              if (!(await confirmDialog(`'${d.name}' 하나를 ${fmt(sellPrice(d.id))} 코인에 팔까요?`))) return;
              const why = sellProblem(S, d.id);
              if (why) { sfx.no?.(); toast(why); redraw(); return; }
              const n = sellDeco(S, d.id);
              if (n) { grant({ gold: n }, 'decoSell:' + d.id); sfx.coin?.(); toast(`${fmt(n)} 코인을 받았어요`); emit('decoBought', d.id); }
              redraw();
            } }, '팔기 ', coin(fmt(sellPrice(d.id)))))))
        : h('p', { class: 'deco-empty' }, '보관함이 비었어요. 상점에서 장식을 골라 보세요!'),
      h('p', { class: 'fx-line center' }, '마을 → 꾸미기에서 보관함 장식을 내 땅에 놓아요'));
  }
  const deals = dailyDeals().map((id) => DECO_BY_ID[id]).filter(inCat);
  const list = DECO.filter(inCat).sort((a, b) => rank(a) - rank(b));
  const sets = st.cat === 'all' ? Object.values(DECO_SET_BY_ID).map((s) => h('div', { class: 'deco-setcard', 'data-setcard': s.id },
    h('b', {}, s.name), h('small', {}, `모두 놓으면 ★ ${s.star} + `, s.reward.gems ? gem(s.reward.gems) : coin(fmt(s.reward.gold))),
    h('div', { class: 'deco-setrow' }, ...setItems(s.id).map((id) => h('img', { src: DECO_ICON(id), alt: DECO_BY_ID[id].name, title: DECO_BY_ID[id].name, class: ownedCount(S, id) ? 'have' : '' }))))) : [];
  return h('div', { class: 'deco-shop' }, beautyLine(opt.placed), tabs,
    deals.length ? h('div', { class: 'deco-deals' }, h('h4', {}, '오늘의 추천 ', h('small', {}, '코인 30% · 젤리 20% 할인, 자정에 바뀌어요')), h('div', { class: 'deco-grid' }, ...deals.map((d) => decoCard(d, opt)))) : null,
    sets.length ? h('div', { class: 'deco-sets' }, ...sets) : null,
    h('div', { class: 'deco-grid' }, ...list.map((d) => decoCard(d, opt))));
}

let shopSt = { tab: 'shop', cat: 'all' };
/** 마을 꾸미기 상점 창 */
export function openDecoShop(tab = 'shop', cat) {
  shopSt = { tab, cat: cat || shopSt.cat || 'all' };
  const live = panel('마을 꾸미기 상점', () => decoShopBody(shopSt, () => live.update(), { onBought: () => live.update() }), 'wide deco-panel');
  return live;
}
export { closeLive as closeDecoShop };
