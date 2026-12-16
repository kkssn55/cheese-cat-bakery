// 이웃 마롱이 가게 손님으로 온다: 라이벌 이벤트 엔딩(이웃) 뒤에만 · 한 번에 한 마리 · 그날 첫 방문만 알림 · 마을과 같은 그림.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUSTOMERS, CUSTOMER_BY_ID } from '../www/js/data/customers.js';
import { RIVAL_ENDING } from '../www/js/data/rival_event.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const base = () => ({ stats: { visits: 0 }, shopLv: 1, cat: { mood: 50, level: 1 }, events: {} });

test('마롱 손님: 이웃이 되기 전엔 안 오고, 엔딩(이웃 목록 또는 rival.ending) 뒤에 온다', () => {
  const m = CUSTOMER_BY_ID.marong;
  assert.ok(m && !m.secret && m.solo, '일반 손님 · 한 번에 한 마리');
  assert.equal(m.cond(base()), false);
  assert.equal(m.cond({ ...base(), events: { neighbors: [RIVAL_ENDING.neighbor] } }), true);
  assert.equal(m.cond({ ...base(), events: { rival: { ending: true } } }), true);
  assert.equal(m.cond({ stats: { visits: 0 } }), false, '이벤트 상태가 없는 옛 저장도 괜찮다');
});

test('마롱 손님: 비밀 고양이 앞 · 그림은 GPT 4차 마롱(파일 있음)', () => {
  const i = CUSTOMERS.findIndex((c) => c.id === 'marong');
  assert.ok(i > 0 && i < CUSTOMERS.findIndex((c) => c.secret));
  assert.equal(CUSTOMER_BY_ID.marong.sticker, 'cats/marong_4');
  assert.ok(fs.statSync(path.join(ROOT, 'www/assets/img/cats/marong_4.webp')).size > 1000);
});

test('게임: solo 손님은 가게에 있으면 다시 안 고르고, 그날(KST) 첫 방문만 알림', () => {
  const w = src('www/js/game/world.js');
  assert.match(w, /!\(c\.solo && here\(c\)\)/);
  assert.match(w, /if \(c\.kind === 'marong'\) marongVisit\(c\);/);
  assert.match(w, /S\.events\.marongDay === day\) return;/);
  assert.match(w, /kstDayNo\(Date\.now\(\)\)/);
  assert.match(w, /emit\('toast', '🥐 이웃 마롱이 빵 사러 왔어요!'\)/);
});

test('마을: 이웃 마롱 산책 그림도 같은 마롱 · 경로에 / 가 있으면 assets/img 에서 읽는다', () => {
  const t = src('www/js/ui/town.js');
  assert.match(t, /const MARONG_STICKER = 'cats\/marong_4';/);
  assert.match(t, /loader\.load\(\(name\.includes\('\/'\) \? 'assets\/img\/' : STICKER_DIR\) \+ name/);
  assert.ok(!src('www/js/core/state.js').includes('marong'), 'state.js 는 그대로(S.events 는 라이벌 이벤트가 만든다)');
});
