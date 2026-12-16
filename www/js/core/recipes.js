// 시식용 오븐. 판매 메뉴와 분리해 원래의 해금 비용, 반자동 수입, 러시 보상을 바꾸지 않는다.
import { BREADS, BREAD_BY_ID, BREAD_ART, INGREDIENTS } from '../data/breads.js';

const hidden = [
  { id: 'pudding', name: '우유 푸딩', base: 'cheese_bread', recipe: { milk: 1, egg: 1 }, hint: '우유와 달걀을 하나씩' },
  { id: 'cookie', name: '바삭 쿠키', base: 'croissant', recipe: { flour: 2, egg: 1 }, hint: '밀가루 두 번에 달걀 한 번' },
];
// 기본 메뉴는 두 종류씩 같은 난이도. 숨은 조합은 별빛으로 표시하고 시간·참고 가격은 원래 빵을 따른다.
export const GRADE_NAMES = ['폭신한 빵', '달콤한 빵', '반짝이는 빵', '별빛 빵'];
export const RECIPES = [...BREADS, ...hidden].map(r => {
  const b = BREAD_BY_ID[r.base || r.id];
  return {
    id: r.id, name: r.name, recipe: r.recipe, base: b.id, price: b.price, time: b.time,
    grade: r.base ? 4 : 1 + Math.floor(BREADS.indexOf(b) / 2), hidden: !!r.base, hint: r.hint,
    icon: r.base ? `assets/img/desserts/${r.id}.webp` : BREAD_ART[b.id],
  };
});
const byId = new Map(RECIPES.map(r => [r.id, r]));
const ids = INGREDIENTS.map(i => i.id);
export const LIMIT = Object.fromEntries(ids.map(k => [k, Math.max(...RECIPES.map(r => r.recipe[k] || 0))]));
const amounts = recipe => Object.fromEntries(ids.map(k => [k, recipe?.[k] || 0]));
export const newRecipeBook = () => ({ mix: amounts(), found: [], batch: null });
export const available = (s, r) => !!r && !!s.breads?.[r.base]?.unlocked;
export const activeRecipe = s => byId.get(s.recipes.batch?.id);
export function matchRecipe(mix) {
  if (!mix || Object.keys(mix).some(k => !ids.includes(k))) return;
  return RECIPES.find(r => ids.every(k => (mix[k] ?? 0) === (r.recipe[k] || 0)));
}

// 숨은 조합은 한 번 직접 구운 뒤에만 책에서 자동으로 담을 수 있다.
export function fillRecipe(s, id) {
  const r = byId.get(id);
  if (s.recipes.batch || !available(s, r) || (r.hidden && !s.recipes.found.includes(id))) return false;
  s.recipes.mix = amounts(r.recipe);
  return true;
}

export function addIngredient(s, id, step) {
  const { batch, mix } = s.recipes;
  if (batch || !ids.includes(id) || (step !== -1 && step !== 1)) return false;
  const n = mix[id] + step;
  if (n < 0 || n > LIMIT[id]) return false;
  mix[id] = n;
  return true;
}

export function clearMix(s) {
  if (s.recipes.batch) return false;
  s.recipes.mix = amounts();
  return true;
}

export function startBake(s, now = Date.now()) {
  const book = s.recipes;
  const r = matchRecipe(book.mix);
  if (book.batch || !available(s, r)) return false;
  book.batch = { id: r.id, started: now, done: false, first: false };
  return true;
}

export function remainingMs(s, now = Date.now()) {
  const batch = s.recipes.batch;
  if (!batch || batch.done) return 0;
  const total = activeRecipe(s).time * 1000;
  return Math.max(0, Math.min(total, batch.started + total - now));
}

// 타이머가 아니라 마감 시각을 비교한다. 창을 닫거나 앱을 재시작해도 같은 빵 한 개만 나온다.
export function finishBake(s, now = Date.now()) {
  const { batch, found } = s.recipes;
  if (!batch || batch.done || remainingMs(s, now)) return false;
  batch.done = true;
  batch.first = !found.includes(batch.id);
  if (batch.first) found.push(batch.id);
  return true;
}

export function takeResult(s) {
  if (!s.recipes.batch?.done) return false;
  s.recipes.batch = null;
  return clearMix(s);
}

// 구형 저장·클라우드 복원 모두 같은 검증을 거친다. 저장된 임의의 가격·시간·그림 경로는 사용하지 않는다.
export function restoreRecipeBook(s, now = Date.now()) {
  const raw = s.recipes;
  const book = newRecipeBook();
  for (const k of ids) {
    const n = raw?.mix?.[k];
    if (Number.isInteger(n) && n > 0 && n <= LIMIT[k]) book.mix[k] = n;
  }
  if (Array.isArray(raw?.found)) {
    book.found = [...new Set(raw.found.filter(id => available(s, byId.get(id))))];
  }
  const b = raw?.batch, r = byId.get(b?.id);
  if (available(s, r) && Number.isSafeInteger(b.started) && b.started >= 0) {
    const done = b.done === true && book.found.includes(b.id);
    book.batch = { id: b.id, started: Math.min(b.started, now), done, first: done && b.first === true };
    book.mix = amounts(r.recipe);
  }
  s.recipes = book;
  finishBake(s, now);
}
