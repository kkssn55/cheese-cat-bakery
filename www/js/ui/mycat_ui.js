// 나만의 고양이 만들기 화면 + 자랑 카드(공유) 화면. 마을 · 꾸미기 · 라이벌 화면과 따로 도는 새 모듈.
//  - 입어 보기는 언제나 무료(잠긴 것도 골라 본다). 저장할 때만 젤리로 사거나 무료로 바꾼다 → 지갑은 '갖고 싶은 순간'에만 열린다.
//  - 자랑 카드: 크기 3가지 · 테마 9가지. 앱은 기기 공유 시트(X · 쓰레드 앱에 그림 + 글), 웹은 공유 API 또는 X · 쓰레드 글쓰기 창 + 그림 저장.
import { S, saveState } from '../core/state.js';
import { sfx } from '../core/sfx.js';
import { h } from './dom.js';
import { toast, modal } from './ui.js';
import { spendGems } from '../game/meta.js';
import { isNative, shareImage } from '../platform/native.js';
import { composeMyCat } from '../game/art.js';
import { lookImage, partImage, composeParts, faceAt } from '../game/mycat_compose.js';
import { drawCard, loadCardArt, cardDataUrl } from '../game/mycat_card.js';
import * as M from '../data/mycat.js';

const CSS_ID = 'mycat-css';
function ensureCss() {
  if (document.getElementById(CSS_ID)) return;
  document.head.append(h('link', { id: CSS_ID, rel: 'stylesheet', href: 'css/mycat.css' }));
}
if (typeof document !== 'undefined') ensureCss(); // 교감 화면 진입 버튼(NEW 표시)도 이 스타일을 쓴다
const gem = (n) => h('span', { class: 'mc-gem' }, h('i', { class: 'gem' }), n);
/** 젤리로 못 사는 것을 여는 방법 한 줄 */
function howToOpen(p) {
  if (!p) return '';
  if (p.lv) return `호감도 Lv.${p.lv}에 열려요`;
  if (p.iap) return `'${p.from}'에 들어 있어요`;
  if (p.share) return '처음 자랑하면 열려요';
  if (p.friend) return '친구 코드를 넣으면 열려요';
  return '아직 잠겨 있어요';
}
const LINES = ['오늘도 빵 굽는 중', '우리 애 제일 귀여워', '놀러 오세요!', '새 옷 입었어요'];
const fit = (c, w, hgt) => { const k = Math.min(w / c.width, hgt / c.height, 1); const o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); return o; };

/** 잠금 배지 */
function lockBadge(field, id) {
  const p = M.item(field, id);
  if (!p || M.unlocked(S, field, id)) return null;
  if (p.price) return h('small', { class: 'mc-lock price' }, gem(p.price));
  return h('small', { class: 'mc-lock' }, M.lockLabel(S, field, id));
}

let thumbs = new Map(); // 칸 그림 캐시(임시 모드 꾸미기 · 파츠 모드 표정: 털색 · 귀가 바뀌면 다시)
/** 표정 칸: 지금 몸 · 귀에 그 표정만 얹은 머리 부분(선만 있는 표정 그림은 혼자 보면 알아보기 어렵다) */
function faceThumb(look, id) {
  const k = `face:${look.body}:${look.ears}:${id}`;
  if (!thumbs.has(k)) {
    const full = composeParts({ ...look, face: id, head: 'none', glasses: 'none', neck: 'none', held: 'none', tail: 'none' });
    const [fx, fy] = faceAt(look), half = 230;
    const c = document.createElement('canvas'); c.width = c.height = 168;
    c.getContext('2d').drawImage(full, fx - half, fy - half * 1.15, half * 2, half * 2, 0, 0, 168, 168);
    thumbs.set(k, c.toDataURL());
  }
  return thumbs.get(k);
}
function thumbFor(field, id, look) {
  if (M.mode() === 'parts') {
    if (id === 'none') return null;
    if (field === 'face') return h('img', { src: faceThumb(look, id), alt: '', draggable: false });
    const im = partImage(field, id, look.body);
    return im ? h('img', { src: im.src, alt: '', draggable: false }) : null;
  }
  if (field === 'body') {
    const sw = M.item('body', id)?.swatch || ['#ffc57e', '#f2a25a'];
    return h('i', { class: 'mc-swatch', style: { background: sw.length > 2 ? `conic-gradient(${sw[0]} 0 50%, ${sw[1]} 0 75%, ${sw[2]} 0)` : `linear-gradient(135deg, ${sw[0]} 55%, ${sw[1]} 0)` } });
  }
  const k = `${look.body}:${id}`;
  if (!thumbs.has(k)) thumbs.set(k, fit(lookImage({ body: look.body, acc: id }, 'temp'), 84, 84).toDataURL());
  return h('img', { src: thumbs.get(k), alt: '', draggable: false });
}

/**
 * 만들기 화면 열기. onDone() 은 닫을 때(저장했으면 saved = true) — 교감 화면이 고양이를 다시 그린다
 */
export function openMyCat({ onDone = () => {}, tab = null, card = false } = {}) {
  ensureCss();
  const m = M.mycatState(S);
  m.seen = true;
  let saved = M.currentLook(S), draft = { ...saved }, field = tab && (tab === 'theme' || M.fields().includes(tab)) ? tab : M.fields()[0], didSave = false;
  let theme = m.theme, view = card ? 'card' : 'make', art = null;
  const wrap = h('div', { class: 'mycat-wrap' });
  const root = h('div', { class: 'mycat', 'data-mode': M.mode() });
  wrap.append(root);
  document.querySelector('#layer-pop').append(wrap);
  const close = () => { wrap.remove(); saveState(); onDone(didSave); };
  loadCardArt(M.THEMES.map((t) => t.id)).then((a) => { art = a; if (view === 'card') render(); });

  const pick = (f, id) => { sfx.tap(); if (f === 'theme') theme = id; else draft = { ...draft, [f]: id }; render(); };
  const trying = () => [...M.missing(S, draft), ...(view === 'card' && !M.unlocked(S, 'theme', theme) ? [{ field: 'theme', id: theme, item: M.item('theme', theme) }] : [])];

  function doSave(look = draft) {
    if (!M.saveLook(S, look)) return false;
    saved = M.cleanLook(look); draft = { ...saved }; didSave = true;
    composeMyCat(S.cat.accessory, S.cat.coat); // 게임 안 고양이도 바로(파츠 모드면 파츠 그림)
    saveState();
    return true;
  }
  /** 저장: 다 열린 모습이면 바로, 아니면 젤리로 사거나 무료로 바꾸는 창. 끝나면 ok() */
  function save(ok = () => {}) {
    const q = M.quote(S, draft);
    if (!q.buy.length && !q.other.length) { if (doSave()) { sfx.coin?.(); toast('내 고양이를 저장했어요!'); ok(); } render(); return; }
    const row = (x) => h('li', {}, h('b', {}, `${M.FIELD_NAME[x.field]} · ${x.item?.name || x.id}`), x.item?.price ? gem(x.item.price) : h('span', {}, howToOpen(x.item)));
    const el = modal(
      h('h2', {}, '아직 없는 꾸밈이 있어요'),
      h('ul', { class: 'mc-quote' }, [...q.buy, ...q.other].map(row)),
      h('p', { class: 'modal-msg' }, q.other.length ? '젤리로 살 수 없는 것은 무료 꾸밈으로 바꿔서 저장해요.' : '입어 본 그대로 저장하려면 젤리가 필요해요.'),
      h('div', { class: 'row mc-quote-btns' },
        h('button', { class: 'btn ghost', onTap: () => { el.remove(); } }, '계속 고르기'),
        h('button', { class: 'btn ghost', 'data-mc': 'save-free', onTap: () => { el.remove(); if (doSave(M.freeLook(S, draft))) { toast('무료 꾸밈으로 저장했어요'); ok(); } render(); } }, '무료로 바꿔 저장'),
        q.buy.length > 0 && h('button', {
          class: 'btn', 'data-mc': 'save-buy',
          onTap: () => {
            if (!M.buyItems(S, q.buy.map((x) => [x.field, x.id]), spendGems)) return; // 모자라면 상점이 열린다(needGems)
            el.remove();
            if (doSave(M.freeLook(S, draft))) { toast(`젤리 ${q.gems}개로 저장했어요!`); ok(); }
            render();
          },
        }, gem(q.gems), ' 사고 저장')));
  }

  // ───────── 만들기 ─────────
  function makeView() {
    const fs = M.fields();
    const big = h('div', { class: 'mc-stage', 'data-theme': theme });
    const t = M.THEME_BY_ID[theme];
    big.style.background = `radial-gradient(circle at 50% 40%, #fff 0 30%, ${t.c[0]} 70%)`;
    big.append(fit(lookImage(draft, M.mode()), 430, 420));
    const miss = M.missing(S, draft);
    if (miss.length) big.append(h('span', { class: 'mc-trying' }, '입어 보는 중'));
    const code = h('div', { class: 'mc-code' }, h('small', {}, '고양이 코드'), h('b', { id: 'mc-code' }, M.encodeLook(draft)));
    const friendIn = h('input', { type: 'text', id: 'mc-friend', maxlength: 12, placeholder: '친구 코드 XXXXX-XXXXX', autocomplete: 'off' });
    const friend = h('div', { class: 'mc-friend' }, friendIn, h('button', {
      class: 'btn small', id: 'mc-friend-ok',
      onTap: () => {
        const r = M.useFriendCode(S, friendIn.value);
        if (r.error) { sfx.no?.(); toast(r.error); return; }
        draft = r.look; sfx.tap();
        toast(r.own ? '내 고양이 코드예요' : r.fresh ? '친구 고양이를 입어 봤어요! 우정 카드 테마가 열렸어요' : '친구 고양이를 입어 봤어요');
        saveState(); render();
      },
    }, '입어 보기'));
    const left = h('div', { class: 'mc-left' }, big, code,
      h('div', { class: 'row mc-tools' },
        h('button', { class: 'btn ghost small', id: 'mc-random', onTap: () => { sfx.tap(); draft = M.randomLook(S); render(); } }, '🎲 랜덤(무료)'),
        h('button', { class: 'btn ghost small', id: 'mc-reset', disabled: M.sameLook(draft, saved), onTap: () => { draft = { ...saved }; render(); } }, '되돌리기')),
      friend);
    const tabs = h('div', { class: 'mc-tabs' }, fs.map((f) => h('button', { class: 'chip' + (f === field ? ' on' : ''), 'data-mc-tab': f, onTap: () => { field = f; sfx.tap(); render(); } }, M.FIELD_NAME[f])));
    const grid = h('div', { class: 'mc-grid', 'data-field': field }, M.items(field).map((p) => h('button', {
      class: 'mc-item' + (draft[field] === p.id ? ' on' : '') + (M.unlocked(S, field, p.id) ? '' : ' locked'), 'data-mc-item': `${field}:${p.id}`,
      onTap: () => pick(field, p.id),
    }, thumbFor(field, p.id, draft) || h('i', { class: 'mc-none' }, p.id === 'none' ? '—' : ''), h('span', {}, p.name), lockBadge(field, p.id))));
    const sets = M.shownSets().map((s) => {
      const n = M.setPrice(S, s.id), full = M.setItems(s.id).reduce((a, [, p]) => a + p.price, 0);
      return n ? h('button', { class: 'mc-set', 'data-mc-set': s.id, onTap: () => { if (M.buySet(S, s.id, spendGems)) { toast(`${s.name}를 샀어요!`); saveState(); render(); } } },
        h('b', {}, s.name), h('span', {}, M.setItems(s.id).map(([, p]) => p.name).join(' · ')), h('em', {}, gem(n), h('s', {}, full))) : null;
    }).filter(Boolean);
    const right = h('div', { class: 'mc-right' }, tabs, grid,
      sets.length > 0 && h('div', { class: 'mc-sets' }, h('b', { class: 'mc-sets-title' }, '세트로 사면 더 싸요'), sets));
    const status = miss.length
      ? h('p', { class: 'mc-status' }, `입어 보는 중: ${miss.map((x) => x.item?.name).join(' · ')}`)
      : h('p', { class: 'mc-status ok' }, M.mode() === 'temp' ? '털색 · 꾸미기는 무료로 마음껏 바꿀 수 있어요' : '무료 파츠만으로도 충분히 예뻐요');
    const foot = h('div', { class: 'mc-foot' }, status,
      h('button', { class: 'btn ghost', id: 'mc-save', disabled: M.sameLook(draft, saved), onTap: () => save() }, '저장'),
      h('button', { class: 'btn pinkbtn', id: 'mc-to-card', onTap: () => { const go = () => { view = 'card'; render(); }; M.sameLook(draft, saved) ? go() : save(go); } }, '자랑 카드 만들기 ▶'));
    return [h('div', { class: 'mc-body' }, left, right), foot];
  }

  // ───────── 자랑 카드 ─────────
  let lastCard = null;
  function cardView() {
    const look = saved;
    const box = h('div', { class: 'mc-card-box' });
    if (art) {
      lastCard = drawCard({ S, look, theme, fmt: m.fmt, catImg: lookImage(look, M.mode()), art, line: m.line });
      const cv = fit(lastCard, 590, 486);
      cv.id = 'mc-card'; cv.dataset.fmt = m.fmt; cv.dataset.theme = theme;
      box.append(cv);
    } else box.append(h('p', {}, '카드 그리는 중…'));
    const fmts = h('div', { class: 'mc-row' }, h('b', {}, '크기'), M.CARD_FORMATS.map((f) => h('button', { class: 'chip' + (m.fmt === f.id ? ' on' : ''), 'data-mc-fmt': f.id, onTap: () => { m.fmt = f.id; sfx.tap(); render(); } }, f.name)));
    const themes = h('div', { class: 'mc-themes' }, M.THEMES.map((t) => h('button', {
      class: 'mc-theme' + (theme === t.id ? ' on' : '') + (M.unlocked(S, 'theme', t.id) ? '' : ' locked'), 'data-mc-theme': t.id,
      style: { background: `radial-gradient(circle, ${t.c[1]} 0 22%, ${t.c[0]} 24%)`, color: t.dark ? '#fff6dc' : t.c[2] }, onTap: () => pick('theme', t.id),
    }, h('span', {}, t.name), lockBadge('theme', t.id))));
    const bakeryIn = h('input', { type: 'text', id: 'mc-bakery', maxlength: 12, placeholder: M.bakeryName({ ...S, mycat: { ...m, bakery: '' } }), value: m.bakery, onInput: () => { m.bakery = bakeryIn.value.slice(0, 12); } });
    const lineIn = h('input', { type: 'text', id: 'mc-line', maxlength: 16, placeholder: '한마디(비워도 돼요)', value: m.line, onInput: () => { m.line = lineIn.value.slice(0, 16); } });
    const redraw = h('button', { class: 'btn small ghost', onTap: () => render() }, '카드에 반영');
    const lines = h('div', { class: 'mc-lines' }, LINES.map((s) => h('button', { class: 'chip small' + (m.line === s ? ' on' : ''), onTap: () => { m.line = m.line === s ? '' : s; render(); } }, s)));
    const native = isNative(), webShare = !native && !!navigator.canShare;
    const tLocked = !M.unlocked(S, 'theme', theme), tp = M.item('theme', theme);
    const go = (kind) => () => share(kind);
    const buttons = tLocked
      ? h('div', { class: 'mc-share' },
        h('p', { class: 'mc-status' }, `'${tp.name}' 테마는 ${tp.price ? `젤리 ${tp.price}개예요` : howToOpen(tp)}`),
        tp.price ? h('button', { class: 'btn', 'data-mc': 'buy-theme', onTap: () => { if (M.buyItems(S, [['theme', theme]], spendGems)) { m.theme = theme; saveState(); toast(`'${tp.name}' 테마를 열었어요!`); render(); } } }, gem(tp.price), ' 테마 열기') : null,
        h('button', { class: 'btn ghost', onTap: () => { theme = 'cream'; render(); } }, '무료 테마로'))
      : h('div', { class: 'mc-share' },
        (native || webShare) && h('button', { class: 'btn pinkbtn', id: 'mc-share', onTap: go('sheet') }, 'X · 쓰레드에 자랑하기'),
        !native && h('button', { class: 'btn mc-x', id: 'mc-share-x', onTap: go('x') }, 'X에 올리기'),
        !native && h('button', { class: 'btn mc-threads', id: 'mc-share-threads', onTap: go('threads') }, '쓰레드에 올리기'),
        h('button', { class: 'btn ghost', id: 'mc-save-img', onTap: go('save') }, '그림 저장'));
    const side = h('div', { class: 'mc-card-side' }, fmts, h('div', { class: 'mc-row' }, h('b', {}, '테마')), themes,
      h('div', { class: 'mc-row' }, h('b', {}, '가게'), bakeryIn), h('div', { class: 'mc-row' }, h('b', {}, '한마디'), lineIn, redraw), lines, buttons,
      m.shares === 0 && h('p', { class: 'mc-hint' }, '처음 자랑하면 \'자랑 도장\' 카드 테마가 열려요'));
    const foot = h('div', { class: 'mc-foot' }, h('p', { class: 'mc-status ok' }, `고양이 코드 ${M.encodeLook(look)} — 친구가 넣으면 똑같이 입어 볼 수 있어요`),
      h('button', { class: 'btn ghost', id: 'mc-back', onTap: () => { view = 'make'; render(); } }, '◀ 다시 꾸미기'));
    return [h('div', { class: 'mc-body mc-cardview' }, box, side), foot];
  }

  async function share(kind) {
    if (!lastCard) return;
    m.theme = theme;
    const url = cardDataUrl(lastCard), text = M.shareText(S, saved), file = `cheesecat_${lastCard.cardInfo.fmt}_${Date.now()}.png`;
    const download = () => { const a = h('a', { href: url, download: file }); document.body.append(a); a.click(); a.remove(); };
    try {
      if (kind === 'sheet') {
        if (isNative()) await shareImage(url, file, text);
        else {
          const blob = await (await fetch(url)).blob(), f = new File([blob], file, { type: blob.type });
          if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], text });
          else { download(); window.open(M.INTENT.x(text), '_blank', 'noopener'); }
        }
      } else if (kind === 'x' || kind === 'threads') {
        download(); // 글쓰기 창에는 그림을 붙일 수 없다: 저장한 그림을 직접 붙인다
        window.open(M.INTENT[kind](text), '_blank', 'noopener');
        toast('카드 그림을 저장했어요. 글쓰기 창에 그림을 붙여 올려 주세요');
      } else { download(); toast('카드 그림을 저장했어요'); }
    } catch (e) { if (e?.name !== 'AbortError') toast('공유를 열지 못했어요'); return; }
    if (kind !== 'save' && M.markShared(S)) toast('첫 자랑! \'자랑 도장\' 카드 테마가 열렸어요');
    saveState(); render();
  }

  function render() {
    root.dataset.view = view;
    const head = h('div', { class: 'mc-head' },
      h('h2', {}, view === 'card' ? '자랑 카드' : '나만의 고양이'),
      h('p', {}, view === 'card' ? '트위터 · 쓰레드에 올려 우리 고양이를 자랑해요' : M.mode() === 'temp' ? '치즈의 털색 · 꾸미기를 골라요 · 입어 보기는 언제나 무료' : '귀 · 꼬리 · 표정까지 내 마음대로 · 입어 보기는 언제나 무료'),
      h('button', { class: 'x', id: 'mc-close', onTap: close }, '×'));
    root.replaceChildren(head, ...(view === 'card' ? cardView() : makeView()));
    window.__mycatUI = { view, draft, saved, theme, fmt: m.fmt, mode: M.mode(), trying: trying().length, code: M.encodeLook(view === 'card' ? saved : draft) };
  }
  render();
  return { close, render };
}
