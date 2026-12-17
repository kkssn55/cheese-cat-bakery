// 털색 이름 · 견본 · 3D 색 · 나만의 고양이 몸통이 같은 고양이를 가리킨다(12-17 QA '애착과 연속성').
// 예전: 흰냥이(milk) → 크림 몸통, 검은냥이(choco) → 턱시도 몸통으로 바뀌고, 마을 3D 는 새하양 · 거의 검정이었다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COATS, COAT_COLORS } from '../www/js/data/coats.js';
import { PLAN, lookFromTemp, setPartsCatalog } from '../www/js/data/mycat.js';
import { checkManifest } from '../www/js/data/mycat_manifest.js';
import fs from 'node:fs';

// 실제 반입 목록(mycat.json)으로 파츠 모드를 켠다 — 나만의 고양이 화면과 같은 조건
const man = JSON.parse(fs.readFileSync(new URL('../www/assets/img/mycat/mycat.json', import.meta.url), 'utf8'));
const catalog = checkManifest(man).parts;
assert.equal(setPartsCatalog(catalog.map((p) => ({ slot: p.slot, id: p.id, name: p.name }))), 'parts');
const bodyName = (id) => catalog.find((p) => p.slot === 'body' && p.id === id)?.name || PLAN.body.find((b) => b.id === id)?.name;

const rgb = (v) => (typeof v === 'number' ? [v >> 16, (v >> 8) & 255, v & 255] : [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)));
const lum = (v) => { const [r, g, b] = rgb(v).map((c) => c / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

test('털색 이름 = 나만의 고양이로 옮겨 갈 몸통 이름', () => {
  for (const c of COATS) {
    const id = lookFromTemp({ coat: c.id }).body, body = PLAN.body.find((b) => b.id === id), name = bodyName(id);
    assert.ok(body && name, `${c.id} 몸통 없음`);
    assert.ok(name.startsWith(c.short), `${c.name}(${c.short}) → 몸통 '${name}'`);
    assert.ok(c.name.startsWith(c.short), `${c.name} 이름과 버튼 글자 ${c.short}`);
    assert.equal(body.coat, c.id, `몸통 ${body.id} 을 고르면 다시 ${c.id} 로 돌아온다`);
  }
});

test('3D 털 색이 견본 · 그림과 같은 밝기', () => {
  for (const c of COATS) {
    const k = COAT_COLORS[c.id];
    assert.ok(Math.abs(lum(k.fur) - lum(c.swatch[0])) < 0.08, `${c.name} 3D 털 ${lum(k.fur).toFixed(2)} vs 견본 ${lum(c.swatch[0]).toFixed(2)}`);
  }
  // 크림: 새하양이 아니라 따뜻한 크림색, 턱시도: 짙은 등 + 흰 가슴(가슴이 등보다 훨씬 밝다)
  const milk = COAT_COLORS.milk, tux = COAT_COLORS.choco;
  const [r, , b] = rgb(milk.fur); assert.ok(r - b >= 20, '크림 털은 노란 기가 있다');
  assert.ok(lum(tux.cream) > 0.85 && lum(tux.fur) < 0.4, `턱시도 가슴 ${lum(tux.cream).toFixed(2)} · 등 ${lum(tux.fur).toFixed(2)}`);
});
