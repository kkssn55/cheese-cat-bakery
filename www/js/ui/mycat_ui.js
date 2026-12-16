// 나만의 고양이 만들기 화면 + 자랑 카드(공유) 화면. 마을 · 꾸미기 · 라이벌 · 상점 화면과 따로 도는 모듈.
// 화면 판 · 버튼 · 칸은 전용 UI 그림(assets/img/mycat/ui — tools/mycat_ui_import.py 가 GPT UI 시트에서 잘라 만든다).
// 코드가 하는 일은 자리 잡기(레이아웃)와 글자뿐: 단색 상자 · CSS 테두리 판을 쓰지 않는다. 짜임 근거는 docs/MY_CAT_UI.md
//  - 만들기: 가운데 액자 속 고양이(주인공) · 왼쪽 발도장 부위 탭 · 아래 빵집 차양 트레이(칸) · 오른쪽 이름표와 버튼. HUD 없음
//  - 입어 보기는 언제나 무료(잠긴 것도 골라 본다). 젤리 아이템을 입어 볼 때만 그 세트 안내가 뜨고, 저장할 때만 견적 → 지갑은 '갖고 싶은 순간'에만
//  - 자랑 카드: 크기 3가지(작은 실제 카드로 고른다) · 액자 9가지(무료 6 · 젤리 3 = 더 화려한 레시피 카드 액자)
import { S, saveState } from '../core/state.js';
import { sfx } from '../core/sfx.js';
import { h } from './dom.js';
import { toast } from './ui.js';
import { spendGems } from '../game/meta.js';
import { isNative, shareImage } from '../platform/native.js';
import { composeMyCat } from '../game/art.js';
import { lookImage, partImage, composeParts, faceAt } from '../game/mycat_compose.js';
import { drawCard, loadCardArt, cardDataUrl, UI_DIR } from '../game/mycat_card.js';
import { CARD_GUIDE } from '../data/card_print.js';
import * as M from '../data/mycat.js';

const CSS_ID = 'mycat-css';
function ensureCss() {
  if (document.getElementById(CSS_ID)) return;
  document.head.append(h('link', { id: CSS_ID, rel: 'stylesheet', href: 'css/mycat.css' }));
}
if (typeof document !== 'undefined') ensureCss(); // 교감 화면 진입 버튼(NEW 표시)도 이 스타일을 쓴다

// ───────── 작은 부품(전부 그림) ─────────
const ui = (name, cls = '') => h('img', { class: cls, src: `${UI_DIR}${name}.webp`, alt: '', draggable: 'false' });
const gem = (n) => h('span', { class: 'mc-gem' }, h('i', { class: 'gem' }), n);
/** 알약 버튼(그림 + 글자). 누르는 칸은 그림보다 넉넉하게(80 이상) */
const pill = (color, props, ...label) => h('button', { ...props, class: `mc-pill ${color} ${props.class || ''}` }, ui(`pill_${color}`), h('span', {}, ...label));
/** 동그란 레이스 아이콘 버튼 */
const iconBtn = (name, props, label) => h('button', { ...props, class: `mc-icon ${props.class || ''}`, 'aria-label': label }, ui(`icon_${name}`), label && h('span', {}, label));
const PAW = { body: 'paw_body', acc: 'paw_head', ears: 'paw_ears', tail: 'paw_tail', face: 'paw_face', head: 'paw_head', glasses: 'paw_glasses', neck: 'paw_neck', held: 'paw_held' };
const LINES = ['오늘도 빵 굽는 중', '우리 애 제일 귀여워', '놀러 오세요!', '새 옷 입었어요'];
const fit = (c, w, hgt) => { const k = Math.min(w / c.width, hgt / c.height, 1); const o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); return o; };

/** 젤리로 못 사는 것을 여는 방법 한 줄 */
function howToOpen(p) {
  if (!p) return '';
  if (p.lv) return `호감도 Lv.${p.lv}에 열려요`;
  if (p.iap) return `'${p.from}'에 들어 있어요`;
  if (p.share) return '처음 자랑하면 열려요';
  if (p.friend) return '친구 코드를 넣으면 열려요';
  return '아직 잠겨 있어요';
}
/** 잠금 표시: 젤리 값(보석 + 숫자) 또는 여는 방법(짧게) */
function lockMark(field, id) {
  const p = M.item(field, id);
  if (!p || M.unlocked(S, field, id)) return null;
  if (p.price) return h('small', { class: 'mc-price' }, gem(p.price));
  return h('small', { class: 'mc-lock' }, M.lockLabel(S, field, id));
}

let thumbs = new Map(); // 칸 그림 캐시(표정: 지금 몸 · 귀에 얹은 머리 / 임시 모드: 원화 치즈에 털색 · 꾸미기)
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
/** 파츠 그림은 판 크기 그대로라(꼬리는 판의 1/4) 칸에서 작게 구석에 보인다 → 그려진 곳만 정사각으로 잘라 칸 가득 */
function trimmed(im, k) {
  if (thumbs.has(k)) return thumbs.get(k);
  const w = im.naturalWidth, hh = im.naturalHeight;
  if (!im.complete || !w) return im.src;
  const c = document.createElement('canvas'); c.width = w; c.height = hh;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, w, hh).data;
  let x0 = w, y0 = hh, x1 = -1, y1 = -1;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return im.src;
  const s = Math.max(x1 - x0, y1 - y0) * 1.08 + 4, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const o = document.createElement('canvas'); o.width = o.height = 168;
  o.getContext('2d').drawImage(c, cx - s / 2, cy - s / 2, s, s, 0, 0, 168, 168);
  thumbs.set(k, o.toDataURL());
  return thumbs.get(k);
}
function thumbFor(field, id, look) {
  if (id === 'none') return null;
  if (M.mode() === 'parts') {
    if (field === 'face') return h('img', { src: faceThumb(look, id), alt: '', draggable: 'false' });
    const im = partImage(field, id, look.body);
    return im ? h('img', { src: trimmed(im, `${field}:${id}:${look.body}`), 'data-part': im.getAttribute('src'), alt: '', draggable: 'false' }) : null;
  }
  const k = field === 'body' ? `temp:${id}:none` : `temp:${look.body}:${id}`;
  if (!thumbs.has(k)) thumbs.set(k, fit(lookImage(field === 'body' ? { body: id, acc: 'none' } : { body: look.body, acc: id }, 'temp'), 120, 120).toDataURL());
  return h('img', { src: thumbs.get(k), alt: '', draggable: 'false' });
}

/**
 * 만들기 화면 열기. onDone(saved) 은 닫을 때(저장했으면 true) — 교감 화면이 고양이를 다시 그린다
 */
export function openMyCat({ onDone = () => {}, tab = null, card = false } = {}) {
  ensureCss();
  const m = M.mycatState(S);
  m.seen = true;
  let saved = M.currentLook(S), draft = { ...saved }, field = tab && M.fields().includes(tab) ? tab : M.fields()[0], didSave = false;
  let showName = false, theme = m.theme, view = card ? 'card' : 'make', art = null;
  const wrap = h('div', { class: 'mycat-wrap' });
  const root = h('div', { class: 'mycat', 'data-mode': M.mode() });
  wrap.append(root);
  document.querySelector('#layer-pop').append(wrap);
  const close = () => { wrap.remove(); saveState(); onDone(didSave); };
  loadCardArt(M.THEMES.map((t) => t.id)).then((a) => { art = a; render(); });

  const pick = (f, id) => { sfx.tap(); if (f === 'theme') theme = id; else draft = { ...draft, [f]: id }; render(); };
  const trying = () => [...M.missing(S, draft), ...(view === 'card' && !M.unlocked(S, 'theme', theme) ? [{ field: 'theme', id: theme, item: M.item('theme', theme) }] : [])];

  /** 창(리본 액자 그림 판). 바깥을 누르면 닫힌다 */
  function dialog(cls, ...children) {
    const el = h('div', { class: 'mc-dlg-wrap', onTap: (e) => { if (e.target === el) el.remove(); } }, h('div', { class: `mc-dlg ${cls}` }, ...children));
    wrap.append(el);
    return el;
  }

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
    const el = dialog('mc-quote-dlg',
      h('h2', {}, '아직 없는 꾸밈이 있어요'),
      h('ul', { class: 'mc-quote' }, [...q.buy, ...q.other].map(row)),
      h('p', { class: 'mc-dlg-msg' }, q.other.length ? '젤리로 살 수 없는 것은 무료 꾸밈으로 바꿔서 저장해요' : '입어 본 그대로 저장하려면 젤리가 필요해요'),
      h('div', { class: 'mc-quote-btns' },
        pill('green', { 'data-mc': 'keep', onTap: () => el.remove() }, '계속 고르기'),
        pill('purple', { 'data-mc': 'save-free', onTap: () => { el.remove(); if (doSave(M.freeLook(S, draft))) { toast('무료 꾸밈으로 저장했어요'); ok(); } render(); } }, '무료로 바꿔 저장'),
        q.buy.length > 0 && pill('pink', {
          'data-mc': 'save-buy',
          onTap: () => {
            if (!M.buyItems(S, q.buy.map((x) => [x.field, x.id]), spendGems)) return; // 모자라면 상점이 열린다(needGems)
            el.remove();
            if (doSave(M.freeLook(S, draft))) { toast(`젤리 ${q.gems}개로 저장했어요!`); ok(); }
            render();
          },
        }, gem(q.gems), ' 사고 저장')));
  }
  /** 친구 코드 창: 넣으면 친구 고양이를 입어 본다(처음이면 우정 액자가 열린다) */
  function friendDialog() {
    const inp = h('input', { type: 'text', id: 'mc-friend', maxlength: 12, placeholder: 'XXXXX-XXXXX', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const el = dialog('mc-friend-dlg',
      h('h2', {}, '친구 고양이 입어 보기'),
      h('p', { class: 'mc-dlg-msg' }, '친구 자랑 카드의 고양이 코드를 넣어요'),
      h('label', { class: 'mc-field pink' }, ui('tag_pink'), inp),
      h('p', { class: 'mc-dlg-msg small' }, `내 고양이 코드 ${M.encodeLook(saved)}`),
      h('div', { class: 'mc-quote-btns' },
        pill('purple', { 'data-mc': 'friend-close', onTap: () => el.remove() }, '닫기'),
        pill('pink', {
          id: 'mc-friend-ok',
          onTap: () => {
            const r = M.useFriendCode(S, inp.value);
            if (r.error) { sfx.no?.(); toast(r.error); return; }
            draft = r.look; sfx.tap(); el.remove();
            toast(r.own ? '내 고양이 코드예요' : r.fresh ? '친구 고양이를 입어 봤어요! 우정 액자가 열렸어요' : '친구 고양이를 입어 봤어요');
            saveState(); render();
          },
        }, '입어 보기')));
    setTimeout(() => inp.focus?.(), 0);
    return el;
  }

  // ───────── 만들기 ─────────
  let traySel = null; // 다시 그려도 트레이 스크롤 자리를 지킨다
  function makeView() {
    const fs = M.fields(), miss = M.missing(S, draft), meta = art?.meta || {};
    // 왼쪽: 발도장 부위 탭(고른 것은 크게 + 노란 리본 이름표)
    const tabs = h('nav', { class: 'mc-tabs', 'data-n': fs.length }, fs.map((f) => h('button', {
      class: 'mc-tab' + (f === field ? ' on' : ''), 'data-mc-tab': f,
      onTap: () => { if (field === f) return; field = f; traySel = null; sfx.tap(); render(); },
    }, ui(PAW[f] || 'paw_body', 'paw'), h('span', {}, M.FIELD_NAME[f]))));
    // 가운데: 지금 카드 액자 속 고양이(액자 안쪽 칸은 ui.json)
    const fr = M.unlocked(S, 'theme', m.theme) ? m.theme : 'cream', fm = meta[`frame_${fr}`];
    const inn = fm?.inner ? fm.inner.map((v, i) => v / (i % 2 ? fm.h : fm.w)) : [0.09, 0.22, 0.93, 0.93];
    if (fm?.kind === 'recipe') inn[3] = 0.885;
    const cat = fit(lookImage(draft, M.mode()), 900, 900);
    cat.className = 'mc-cat';
    Object.assign(cat.style, { left: `${inn[0] * 100 + 2}%`, top: `${inn[1] * 100 + 1}%`, width: `${(inn[2] - inn[0]) * 100 - 4}%`, height: `${(inn[3] - inn[1]) * 100 - 2}%` });
    const frame = h('div', { class: 'mc-frame' }, ui(`frame_${fr}`, 'fr'), cat);
    const notes = [];
    if (miss.length) {
      notes.push(h('div', { class: 'mc-trying' }, ui('bubble', 'bg'), h('p', {}, h('b', {}, '입어 보는 중'), h('span', {}, miss.map((x) => x.item?.name).join(' · ')))));
      // 지금 입어 보는 젤리 아이템이 든 세트만 안내(따로 사는 것보다 싸다)
      const sets = [...new Set(miss.map((x) => x.item?.set).filter(Boolean))].map((id) => M.shownSets().find((s) => s.id === id)).filter((s) => s && M.setPrice(S, s.id));
      for (const s of sets) {
        const n = M.setPrice(S, s.id), full = M.setItems(s.id).reduce((a, [, p]) => a + p.price, 0);
        notes.push(pill('pink', { class: 'mc-offer', 'data-mc-set': s.id, onTap: () => { if (M.buySet(S, s.id, spendGems)) { toast(`${s.name}를 샀어요!`); saveState(); render(); } } },
          ui('icon_gift', 'gift'), h('b', {}, s.name), gem(n), h('s', {}, full)));
      }
    }
    const preview = h('div', { class: 'mc-preview' }, h('div', { class: 'mc-stagebox' }, frame), h('div', { class: 'mc-notes' }, notes)); // 오른쪽 한 줄은 '입어 보는 중' · 세트 안내 자리(뜰 때 액자가 움직이지 않게 늘 비워 둔다)
    // 오른쪽: 나가기 · 이름표 · 코드 · 랜덤 / 되돌리기 / 친구 코드 · 저장 · 자랑 카드
    const side = h('div', { class: 'mc-side' },
      iconBtn('home', { id: 'mc-close', onTap: close }, '나가기'),
      h('div', { class: 'mc-name' }, ui('tag_yellow'), h('b', {}, S.cat?.name || '치즈')),
      h('p', { class: 'mc-code' }, '고양이 코드 ', h('b', { id: 'mc-code' }, M.encodeLook(draft))),
      h('div', { class: 'mc-tools' },
        pill('green', { id: 'mc-random', onTap: () => { sfx.tap(); draft = M.randomLook(S); render(); } }, '랜덤'),
        pill('purple', { id: 'mc-reset', disabled: M.sameLook(draft, saved), onTap: () => { draft = { ...saved }; render(); } }, '되돌리기'),
        pill('pink', { id: 'mc-friend-open', onTap: () => friendDialog() }, '친구 코드')),
      h('div', { class: 'mc-main' },
        pill('yellow', { id: 'mc-save', class: 'big', disabled: M.sameLook(draft, saved), onTap: () => save() }, '저장'),
        pill('pink', { id: 'mc-to-card', class: 'big', onTap: () => { const go = () => { view = 'card'; render(); }; M.sameLook(draft, saved) ? go() : save(go); } }, '자랑 카드 ▶')));
    // 아래: 빵집 차양 트레이 — 무료 칸은 레이스, 젤리 칸은 분홍 월계수(더 화려한 칸). 옆으로 밀어 넘긴다(밀 때는 안 골라진다: click)
    const slots = h('div', { class: 'mc-slots', 'data-field': field }, M.items(field).map((p) => {
      const jelly = !!p.price, on = draft[field] === p.id, locked = !M.unlocked(S, field, p.id);
      return h('button', {
        class: 'mc-slot' + (on ? ' on' : '') + (locked ? ' locked' : '') + (jelly ? ' jelly' : ''), 'data-mc-item': `${field}:${p.id}`,
        onClick: () => pick(field, p.id),
      }, ui(jelly ? 'slot_jelly' : 'slot', 'bg'), h('span', { class: 'th' }, thumbFor(field, p.id, draft)),
      h('b', {}, p.name), on && ui('icon_check', 'ck'), lockMark(field, p.id));
    }));
    const tray = h('div', { class: 'mc-tray' }, slots);
    return [tabs, preview, side, tray];
  }

  // ───────── 자랑 카드 ─────────
  let lastCard = null;
  const cards = new Map(); // 같은 내용이면 다시 그리지 않는다(크기 고르기 칸 = 작은 실제 카드)
  function cardOf(fmt) {
    const k = [fmt, theme, showName, M.encodeLook(saved), m.line, m.bakery, S.cat?.name, S.cat?.level, M.mode()].join('|');
    if (!cards.has(k)) cards.set(k, drawCard({ S, look: saved, theme, fmt, showName, catImg: lookImage(saved, M.mode()), art, line: m.line }));
    return cards.get(k);
  }
  function cardView() {
    const box = h('div', { class: 'mc-cardbox' });
    if (art) {
      lastCard = cardOf(m.fmt);
      const cv = fit(lastCard, 900, 900);
      cv.id = 'mc-card'; cv.dataset.fmt = m.fmt; cv.dataset.theme = theme;
      box.append(cv, h('p', { class: 'mc-guide' }, CARD_GUIDE));
    } else box.append(h('p', { class: 'mc-wait' }, '카드 그리는 중…'));
    const fmts = h('div', { class: 'mc-fmts' }, M.CARD_FORMATS.map((f) => {
      const mini = art ? fit(cardOf(f.id), 240, 240) : h('i', {});
      return h('button', { class: 'mc-fmt' + (m.fmt === f.id ? ' on' : ''), 'data-mc-fmt': f.id, onTap: () => { m.fmt = f.id; sfx.tap(); render(); } },
        h('span', { class: 'mc-mini' }, mini, m.fmt === f.id && ui('icon_check', 'ck')), h('b', {}, f.name));
    }));
    const themes = h('div', { class: 'mc-themes' }, M.THEMES.map((t) => h('button', {
      class: 'mc-th' + (theme === t.id ? ' on' : '') + (M.unlocked(S, 'theme', t.id) ? '' : ' locked') + (t.price ? ' jelly' : ''), 'data-mc-theme': t.id,
      onTap: () => pick('theme', t.id),
    }, ui(`frame_${t.id}`, 'fr'), h('b', {}, t.name), theme === t.id && ui('icon_check', 'ck'), lockMark('theme', t.id))));
    const bakeryIn = h('input', { type: 'text', id: 'mc-bakery', maxlength: 12, placeholder: M.bakeryName({ ...S, mycat: { ...m, bakery: '' } }), value: m.bakery, onInput: () => { m.bakery = bakeryIn.value.slice(0, 12); }, onChange: () => render() });
    const lineIn = h('input', { type: 'text', id: 'mc-line', maxlength: 16, placeholder: '한마디(비워도 돼요)', value: m.line, onInput: () => { m.line = lineIn.value.slice(0, 16); }, onChange: () => render() });
    for (const el of [bakeryIn, lineIn]) el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { el.blur(); render(); } });
    const says = h('div', { class: 'mc-says' }, LINES.map((s) => h('button', { class: 'mc-say' + (m.line === s ? ' on' : ''), onTap: () => { m.line = m.line === s ? '' : s; sfx.tap(); render(); } }, ui('bubble', 'bg'), h('span', {}, s))));
    const native = isNative(), webShare = !native && !!navigator.canShare;
    const tLocked = !M.unlocked(S, 'theme', theme), tp = M.item('theme', theme);
    const go = (kind) => () => share(kind);
    const buttons = tLocked
      ? h('div', { class: 'mc-share locked' },
        h('p', { class: 'mc-msg' }, `'${tp.name}' 액자는 ${tp.price ? `젤리 ${tp.price}개예요` : howToOpen(tp)}`),
        tp.price ? pill('pink', { 'data-mc': 'buy-theme', onTap: () => { if (M.buyItems(S, [['theme', theme]], spendGems)) { m.theme = theme; saveState(); toast(`'${tp.name}' 액자를 열었어요!`); render(); } } }, gem(tp.price), ' 액자 열기') : null,
        pill('green', { 'data-mc': 'free-theme', onTap: () => { theme = 'cream'; render(); } }, '무료 액자로'))
      : h('div', { class: 'mc-share' },
        (native || webShare) && pill('pink', { id: 'mc-share', class: native ? 'wide' : '' }, 'X · 쓰레드에 자랑'),
        !native && pill('pink', { id: 'mc-share-x' }, 'X에 올리기'),
        !native && pill('purple', { id: 'mc-share-threads' }, '쓰레드에 올리기'),
        pill('yellow', { id: 'mc-save-img' }, '그림 저장'));
    for (const [id, kind] of [['mc-share', 'sheet'], ['mc-share-x', 'x'], ['mc-share-threads', 'threads'], ['mc-save-img', 'save']]) buttons.querySelector(`#${id}`)?.addEventListener('pointerdown', (e) => { e.stopPropagation(); go(kind)(); });
    const side = h('div', { class: 'mc-cside' },
      h('div', { class: 'mc-ctop' },
        pill('purple', { id: 'mc-back', onTap: () => { showName = false; view = 'make'; render(); } }, '다시 꾸미기'),
        pill(showName ? 'pink' : 'green', { id: 'mc-show-name', 'aria-pressed': String(showName),
          onTap: () => { showName = !showName; render(); } }, showName ? '이름 공개 켬' : '이름 공개 끔'),
        iconBtn('home', { id: 'mc-close', onTap: close }, '나가기')),
      h('div', { class: 'mc-row' }, h('em', {}, '크기'), fmts),
      h('div', { class: 'mc-row' }, h('em', {}, '액자'), themes),
      h('div', { class: 'mc-row' }, h('em', {}, '글'),
        h('label', { class: 'mc-field pink' }, ui('tag_pink'), bakeryIn),
        h('label', { class: 'mc-field yellow' }, ui('tag_yellow'), lineIn)),
      says, buttons);
    return [box, side];
  }

  async function share(kind) {
    if (!lastCard) return;
    m.theme = theme;
    const url = cardDataUrl(lastCard), text = M.shareText(S, saved, showName), file = `cheesecat_${lastCard.cardInfo.fmt}_${Date.now()}.png`;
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
    if (kind !== 'save' && M.markShared(S)) toast('첫 자랑! \'자랑 도장\' 액자가 열렸어요');
    saveState(); render();
  }

  /** 그림 크기 맞추기: 액자는 가운데 칸에 꽉 차는 정사각, 카드는 왼쪽 칸에 맞게(픽셀은 화면 px) */
  function layout() {
    const pv = root.querySelector('.mc-stagebox'), fr = root.querySelector('.mc-frame');
    if (pv && fr) { const s = Math.floor(Math.min(pv.clientWidth, pv.clientHeight, 560)); fr.style.width = fr.style.height = `${s}px`; }
    const box = root.querySelector('.mc-cardbox'), cv = root.querySelector('#mc-card');
    if (box && cv) { const k = Math.min(box.clientWidth / cv.width, Math.max(1, box.clientHeight - (box.querySelector('.mc-guide')?.offsetHeight || 0) - 8) / cv.height); cv.style.width = `${Math.floor(cv.width * k)}px`; cv.style.height = `${Math.floor(cv.height * k)}px`; }
  }
  function render() {
    const old = root.querySelector('.mc-slots');
    const keep = old && old.dataset.field === field && traySel === field ? old.scrollLeft : null;
    root.dataset.view = view;
    root.replaceChildren(...(view === 'card' ? cardView() : makeView()));
    layout();
    const slots = root.querySelector('.mc-slots');
    if (slots) {
      if (keep != null) slots.scrollLeft = keep;
      else { const on = slots.querySelector('.mc-slot.on'); if (on) slots.scrollLeft = Math.max(0, on.offsetLeft - slots.clientWidth / 2 + on.offsetWidth / 2); }
      traySel = field;
    }
    window.__mycatUI = { view, draft, saved, theme, fmt: m.fmt, mode: M.mode(), trying: trying().length, code: M.encodeLook(view === 'card' ? saved : draft) };
  }
  render();
  return { close, render };
}
