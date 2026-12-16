import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BREADS, BREAD_ART } from '../www/js/data/breads.js';
import { defaultState, loadState, saveState, exportSave, importSave } from '../www/js/core/state.js';
import {
  RECIPES, newRecipeBook, restoreRecipeBook, matchRecipe, fillRecipe, addIngredient, clearMix,
  startBake, activeRecipe, remainingMs, finishBake, takeResult,
} from '../www/js/core/recipes.js';
import { breadImagePath, CARD_KINDS } from '../www/js/core/share_card.js';

test('기존 빵 6종 배합, 해금, 가격, 시간과 한 가지씩만 맞는 조합 8개', () => {
  const s = defaultState();
  assert.equal(RECIPES.length, 8);
  for (const r of RECIPES) {
    const base = BREADS.find(b => b.id === r.base);
    assert.equal(matchRecipe(r.recipe), r);
    assert.equal(r.price, base.price);
    assert.equal(r.time, base.time);
    assert.ok(r.hidden ? r.grade === 4 : [1, 2, 3].includes(r.grade));
    if (!r.hidden) {
      assert.deepEqual(r.recipe, base.recipe);
      assert.equal(r.icon, BREAD_ART[r.id]);
      assert.equal(fillRecipe(s, r.id), !base.unlock);
    }
    s.breads[base.id].unlocked = true;
    assert.equal(fillRecipe(s, r.id), !r.hidden);
  }
});

test('얼굴 없는 빵 경로만 사용하고 영구 보관 카드에도 같은 그림을 쓴다', () => {
  const allowed = new Set(['interface/cheese_bread', 'interface/melon_pan',
    ...['croissant', 'baguette', 'choco_donut', 'shortcake', 'pudding', 'cookie'].map(k => 'desserts/' + k)]
    .map(k => 'assets/img/' + k + '.webp'));
  assert.deepEqual(new Set(RECIPES.map(r => r.icon)), allowed);
  for (const f of allowed) assert.ok(fs.existsSync(new URL('../www/' + f, import.meta.url)));
  for (const k of CARD_KINDS) assert.ok(allowed.has(breadImagePath(k)));
});

test('없는 재료·과다·빈 반죽·잘못된 배합·잠긴 빵은 진행하거나 지불하지 않는다', () => {
  const s = defaultState();
  assert.equal(addIngredient(s, 'sugar', 1), false);
  assert.equal(addIngredient(s, 'milk', -1), false);
  assert.equal(addIngredient(s, 'milk', 4), false);
  assert.equal(startBake(s), false);
  assert.ok(addIngredient(s, 'flour', 1));
  assert.equal(startBake(s), false);
  assert.equal(matchRecipe({ flour: 1, milk: 1, sugar: 1 }), undefined);
  assert.ok(addIngredient(s, 'flour', 1));
  assert.ok(addIngredient(s, 'milk', 1));
  assert.equal(startBake(s), false); // 크루아상
  assert.equal(fillRecipe(s, 'croissant'), false);
  assert.ok(addIngredient(s, 'milk', -1));
  assert.ok(addIngredient(s, 'egg', 1));
  assert.equal(startBake(s), false); // 숨은 쿠키도 같은 조건
  s.breads.croissant.unlocked = true;
  assert.ok(startBake(s));
  assert.equal(s.gold, 0);
});

test('모든 빵의 완료 1ms 전, 정각, 이후와 되감기, 중복 시작·발견, 시식 후 경제 불변', () => {
  const s = defaultState();
  for (const b of Object.values(s.breads)) b.unlocked = true;
  const { recipes, ...before } = structuredClone(s);
  for (const r of RECIPES) {
    for (const [key, n] of Object.entries(r.recipe)) {
      for (let i = 0; i < n; i++) assert.ok(addIngredient(s, key, 1));
    }
    const t = 99_000, end = t + r.time * 1000;
    assert.ok(startBake(s, t));
    assert.equal(activeRecipe(s), r);
    assert.equal(startBake(s, t + 1), false);
    assert.equal(clearMix(s), false);
    assert.equal(fillRecipe(s, r.id), false);
    assert.equal(addIngredient(s, 'egg', 1), false);
    assert.equal(takeResult(s), false);
    assert.equal(remainingMs(s, t - 1), r.time * 1000);
    assert.equal(finishBake(s, end - 1), false);
    assert.equal(remainingMs(s, end - 1), 1);
    assert.ok(finishBake(s, end));
    assert.ok(s.recipes.batch.first);
    assert.equal(finishBake(s, end + 1), false);
    assert.equal(remainingMs(s, t), 0);
    assert.ok(takeResult(s));
    assert.equal(takeResult(s), false);
    assert.ok(fillRecipe(s, r.id));
    assert.ok(startBake(s, t));
    assert.ok(finishBake(s, end + 1));
    assert.equal(s.recipes.batch.first, false);
    assert.ok(takeResult(s));
  }
  assert.equal(s.recipes.found.length, RECIPES.length);
  const { recipes: completed, ...after } = s;
  assert.deepEqual(after, before);
});

test('구형·손상 저장 보정, 반죽·구운 빵·첫 발견 복원과 중복 방지', () => {
  const s = defaultState();
  delete s.recipes;
  restoreRecipeBook(s);
  assert.deepEqual(s.recipes, newRecipeBook());
  s.recipes = { mix: { flour: -1, egg: 100, milk: 1 }, found: ['pudding', 'pudding', 'fake', 'croissant'], batch: { id: 'bad', started: 100 } };
  restoreRecipeBook(s);
  assert.deepEqual(s.recipes, { mix: { flour: 0, milk: 1, egg: 0 }, found: ['pudding'], batch: null });
  s.recipes.found = [];
  assert.ok(addIngredient(s, 'egg', 1));
  assert.ok(startBake(s, 100));
  restoreRecipeBook(s, 6099);
  assert.equal(remainingMs(s, 6099), 1);
  restoreRecipeBook(s, 6100);
  assert.equal(s.recipes.batch.first, true);
  restoreRecipeBook(s, 9_999_999);
  assert.deepEqual(s.recipes.found, ['pudding']);
  assert.equal(s.recipes.batch.done, true);
  assert.equal(finishBake(s, 9_999_999), false);
});

test('실제 로컬 저장과 클라우드 내보내기·가져오기로 오븐과 레시피북을 보존', t => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true,
    value: { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) } });
  t.after(() => { if (old) Object.defineProperty(globalThis, 'localStorage', old); else delete globalThis.localStorage; });
  const s = loadState();
  assert.ok(fillRecipe(s, 'cheese_bread'));
  saveState();
  const mixing = loadState();
  assert.deepEqual(mixing.recipes.mix, s.recipes.mix);
  assert.ok(startBake(mixing));
  const cooking = importSave(exportSave());
  assert.deepEqual(cooking.recipes.batch, mixing.recipes.batch);
  assert.ok(finishBake(cooking, cooking.recipes.batch.started + 6000));
  saveState();
  const ready = loadState();
  assert.deepEqual(ready.recipes.found, ['cheese_bread']);
  assert.ok(takeResult(ready));
  assert.deepEqual(importSave(exportSave()).recipes, { ...newRecipeBook(), found: ['cheese_bread'] });
});
