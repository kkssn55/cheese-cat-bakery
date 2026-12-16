// 레시피북과 시식용 오븐. 실제 조합·마감 시각은 core/recipes.js가 관리한다.
import { S, saveState } from '../core/state.js';
import { sfx } from '../core/sfx.js';
import { INGREDIENTS, BREAD_BY_ID } from '../data/breads.js';
import {
  RECIPES, LIMIT, GRADE_NAMES, available, matchRecipe, activeRecipe, addIngredient, clearMix, fillRecipe,
  startBake, remainingMs, finishBake, takeResult,
} from '../core/recipes.js';
import { h, coin } from './dom.js';
import { panel, closeLive, openUnlock } from './ui.js';

const picture = (src, cls = '') => h('img', { class: cls, src, alt: '', draggable: false });
const ingredient = id => picture(`assets/img/ingredients/${id}.webp`);
const layout = r => 'recipe-print print-' + (RECIPES.indexOf(r) % 4);
const amounts = r => INGREDIENTS.filter(i => r.recipe[i.id]).map(i => i.name + ' ' + r.recipe[i.id]).join(' · ');
const button = (id, label, onTap, style = '', disabled = false) =>
  h('button', { id, class: 'btn ' + style, disabled, onTap }, label);
const unknown = r => r.hidden && !S.recipes.found.includes(r.id);
const stars = r => h('span', { class: 'bread-stars', 'aria-label': r.grade + '등급' },
  Array.from({ length: r.grade }, () => picture('assets/img/stickers/star_plain.webp')));

function quantity(i, change) {
  const n = S.recipes.mix[i.id], max = n === LIMIT[i.id];
  const step = delta => h('button', {
    class: 'mix-step', 'data-change': i.id + (delta > 0 ? '-add' : '-remove'),
    'aria-label': i.name + (delta > 0 ? ' 한 개 추가' : ' 한 개 빼기'),
    disabled: delta > 0 ? max : !n, onTap: () => change(i.id, delta),
  }, delta > 0 ? '+' : '−');
  return h('div', { class: 'mix-part' },
    h('button', { class: 'mix-ingredient' + (n ? ' added' : ''), 'data-mix': i.id,
      'aria-label': `${i.name} 담기, 현재 ${n}개`, 'aria-disabled': String(max),
      onTap: () => change(i.id, 1) }, ingredient(i.id), h('b', {}, i.name, ' ×', h('output', { 'data-amount': i.id }, n))),
    h('div', { class: 'mix-count' }, step(-1), step(1)));
}

export function openRecipes() {
  const body = h('div', { class: 'recipe-body' });
  const view = panel('치즈의 오븐', () => body, 'recipe-panel');
  const frame = view.el.querySelector('.recipe-panel');
  const title = frame.querySelector('h2');
  const jump = button('recipe-jump', '', () => {
    if (screen === 'book') return render();
    if (screen === 'result') {
      page = Math.floor(RECIPES.indexOf(activeRecipe(S)) / 4);
      takeResult(S);
      saveState();
    }
    render('book');
  }, 'ghost');
  frame.querySelector('.panel-head').append(jump);
  let screen, page = 0, suggestion;

  function render(request) {
    const batch = S.recipes.batch;
    const state = batch ? batch.done ? 'result' : 'baking' : 'mix';
    screen = request === 'book' && !batch ? 'book' : state;
    title.textContent = {
      mix: '치즈의 오븐', baking: '치즈의 오븐', book: '레시피 노트',
      result: batch?.first && activeRecipe(S)?.hidden ? '달콤한 발견' : '오늘의 빵',
    }[screen];
    jump.hidden = screen === 'baking';
    jump.textContent = screen === 'book' ? '재료를 골라 담기' : '레시피 노트';
    frame.dataset.recipeView = screen;
    const focus = document.activeElement;
    const key = focus?.dataset.change || focus?.dataset.mix;
    body.replaceChildren(({ mix, baking, book, result })[screen]());
    if (key) body.querySelector(`[data-change="${key}"]:enabled, [data-mix="${key}"]`)?.focus({ preventScroll: true });
    if (screen === 'baking') progress();
  }

  function change(id, delta) {
    if (addIngredient(S, id, delta)) { saveState(); sfx.tap(); render(); }
  }

  function mix() {
    const values = S.recipes.mix, match = matchRecipe(values);
    const empty = INGREDIENTS.every(i => !values[i.id]);
    const hint = suggestion || RECIPES[0];
    const locked = match && !available(S, match);
    const mystery = match && unknown(match);
    const bread = match || hint;
    const action = locked ? '배우러 가기' : '오븐에 쏙';
    const preview = match ? (mystery ? '숨은 레시피' : match.name) : empty ? '이렇게 담아 보세요' : '조합을 바꿔 보세요';
    const help = match ? (locked ? BREAD_BY_ID[match.base].name + '부터 배워요' : mystery ? `오븐에 넣고 ${match.time}초만 기다려요` : `${amounts(match)} · ${match.time}초`)
      : unknown(hint) ? hint.hint : hint.name + ' · ' + amounts(hint);
    return h('div', { class: 'recipe-mix' },
      h('div', { class: 'mix-left' },
        h('div', { class: 'mix-heading' }, h('b', {}, '그림을 눌러 하나씩 담아요'),
          button('mix-clear', '비우기', () => { clearMix(S); saveState(); render(); }, 'ghost', empty)),
        h('div', { class: 'mix-rack' }, INGREDIENTS.map(i => quantity(i, change))),
        h('small', {}, '시식용이라 재료와 골드가 줄지 않아요')),
      h('div', { class: 'mix-preview' },
        h('div', { class: layout(bread), 'aria-live': 'polite' },
          unknown(bread) ? picture('assets/img/icons/gift.webp') : picture(bread.icon),
          h('b', { id: 'mix-name' }, preview)),
        h('span', { id: 'mix-help' }, help),
        button('bake-start', action, () => {
          if (locked) return openUnlock(BREAD_BY_ID[match.base]);
          if (!startBake(S)) return;
          saveState(); sfx.tap(); render();
        }, 'ok', !match)));
  }

  function baking() {
    const r = activeRecipe(S);
    return h('div', { class: 'recipe-bake' },
      picture('assets/img/furniture/brick_oven.webp', 'recipe-oven'),
      h('div', { class: 'recipe-info' },
        h('b', {}, unknown(r) ? '어떤 빵이 나올까요?' : r.name),
        h('div', { class: 'bar oven-meter', role: 'progressbar', 'aria-label': '굽기 진행률', 'aria-valuemax': 100 }, h('i')),
        h('strong', { id: 'bake-time', role: 'timer' }),
        h('span', {}, '가게로 돌아가도 계속 구워요'),
        button('bake-leave', '가게로', closeLive, 'ok')));
  }

  function progress() {
    const ms = remainingMs(S), pct = Math.floor(100 * (1 - ms / (activeRecipe(S).time * 1000)));
    const bar = body.querySelector('.bar');
    bar.firstChild.style.width = pct + '%';
    bar.setAttribute('aria-valuenow', pct);
    body.querySelector('#bake-time').textContent = Math.ceil(ms / 1000) + '초 남음';
  }

  function result() {
    const r = activeRecipe(S);
    function reset(repeat) {
      if (!takeResult(S)) return;
      if (repeat) fillRecipe(S, r.id);
      suggestion = null;
      saveState(); render();
    }
    return h('div', { class: 'recipe-result', role: 'status' },
      h('div', { class: layout(r) }, picture(r.icon), h('b', {}, r.name)),
      h('div', { class: 'recipe-info' },
        h('div', { class: 'bread-grade' }, stars(r), h('b', {}, GRADE_NAMES[r.grade - 1])),
        h('div', { class: 'bread-price' }, '기본 판매가 ', coin(r.price + ' 골드')),
        h('div', { class: 'bread-formula', 'aria-label': amounts(r) },
          INGREDIENTS.filter(i => r.recipe[i.id]).map(i => h('span', {}, ingredient(i.id), '×' + r.recipe[i.id]))),
        h('span', {}, S.recipes.batch.first ? r.hidden ? '숨은 레시피를 발견했어요!' : '레시피 노트에 처음 기록했어요' : '레시피 노트에서 다시 볼 수 있어요'),
        h('small', {}, '시식용 빵은 판매되지 않아요'),
        h('div', { class: 'result-actions' }, button('mix-new', '새 반죽', () => reset(false), 'ghost'),
          button('mix-again', '같은 재료 담기', () => reset(true), 'ok'))));
  }

  function book() {
    const list = RECIPES.slice(page * 4, page * 4 + 4);
    const card = r => {
      const secret = unknown(r), locked = !available(S, r);
      const use = () => {
        if (locked) return openUnlock(BREAD_BY_ID[r.base]);
        suggestion = r;
        if (secret) clearMix(S);
        else fillRecipe(S, r.id);
        saveState(); render();
      };
      const desc = locked ? (secret ? BREAD_BY_ID[r.base].name + '부터 배워요' : coin(BREAD_BY_ID[r.base].unlock.toLocaleString('ko-KR') + ' 골드'))
        : secret ? r.hint : amounts(r);
      return h('button', { class: 'book-card', 'data-recipe': r.id, onTap: use },
        h('span', { class: layout(r) }, picture(secret ? 'assets/img/icons/gift.webp' : r.icon),
          h('b', {}, secret ? '숨은 레시피' : r.name)),
        h('span', { class: 'book-notes' }, desc),
        h('strong', {}, locked ? '배우러 가기' : secret ? '직접 조합하기' : '재료 담기'));
    };
    const step = n => { page += n; render('book'); };
    return h('div', { class: 'recipe-book' },
      h('div', { class: 'book-grid' }, list.map(card)),
      h('div', { class: 'book-controls' }, button('book-prev', '이전', () => step(-1), 'ghost', !page),
        h('span', {}, `${page + 1} / ${Math.ceil(RECIPES.length / 4)}`),
        button('book-next', '다음', () => step(1), '', (page + 1) * 4 >= RECIPES.length)),
      h('b', { class: 'book-total' }, `구운 종류 ${S.recipes.found.length} / ${RECIPES.length}`));
  }

  // 기존 패널 갱신 주기를 이용한다. 굽는 중에는 남은 초와 막대만 바꾼다.
  view.update = () => {
    if (screen !== 'baking') return;
    if (finishBake(S)) saveState();
    if (S.recipes.batch?.done) { sfx.ding(); render(); }
    else if (activeRecipe(S)) progress();
    else render();
  };
  view.close = () => { if (screen === 'result' && takeResult(S)) saveState(); };
  if (finishBake(S)) saveState();
  render();
}
