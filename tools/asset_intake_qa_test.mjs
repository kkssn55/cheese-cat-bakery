// 에셋 반입 QA — 순수 오프라인: node --test tools/asset_intake_qa_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const doc = fs.readFileSync(path.join(root, 'docs/asset-intake-qa-spec.md'), 'utf8');
const MODELS = path.join(root, 'www/assets/models');
const MB = 1024 * 1024;

const INTRO = {
  'intro_garden_gate.glb': 2, 'intro_cat_lamp.glb': 1, 'intro_fountain.glb': 2,
  'intro_tree.glb': 2, 'intro_bakery_shop.glb': 3, 'intro_cottage.glb': 3, 'intro_petball.glb': 1,
};

test('문서 필수 요소', () => {
  for (const k of ['com.studioashbell.cheesecatbakery', '미반입', '워터마크', '10MB', '폐기',
    '작은 흰 점눈', '파스텔은 앱 아이콘에만', '정원 문', '고양이 램프', '분수', '나무', '베이커리 상점', '코티지', '펫볼',
    '다람쥐', '아기 고슴도치', '부엉이', '토끼', '여우'])
    assert.ok(doc.includes(k), k);
  for (const f of Object.keys(INTRO)) assert.ok(doc.includes(f), f);
});

test('문서 금지 표현/가짜 키 없음', () => {
  for (const bad of ['스토어 제출 완료', '심사 통과 완료', '실제 결제 연동 완료'])
    assert.ok(!doc.includes(bad), bad);
  assert.ok(!/AIza[0-9A-Za-z_-]{20,}|ca-app-pub-\d+/.test(doc));
});

test('반입된 GLB 용량 검사 (없으면 미반입으로 통과)', () => {
  const files = fs.existsSync(MODELS) ? fs.readdirSync(MODELS).filter((f) => f.endsWith('.glb')) : [];
  for (const f of files) {
    const size = fs.statSync(path.join(MODELS, f)).size;
    assert.ok(size <= 10 * MB, `${f} 10MB 초과`);
    if (INTRO[f]) assert.ok(size <= INTRO[f] * MB, `${f} 제안 상한 ${INTRO[f]}MB 초과`);
  }
});

test('폐기 대상(큰 눈알 치즈 고양이 스마트 메시) 파일명 반입 금지', () => {
  const files = fs.existsSync(MODELS) ? fs.readdirSync(MODELS) : [];
  for (const f of files) assert.ok(!/big[-_]?eye|discard|rejected/i.test(f), f);
});

test('GLB 헤더 유효성 (glTF magic)', () => {
  const files = fs.existsSync(MODELS) ? fs.readdirSync(MODELS).filter((f) => f.endsWith('.glb')) : [];
  for (const f of files) {
    const b = fs.readFileSync(path.join(MODELS, f)).subarray(0, 4).toString('ascii');
    assert.equal(b, 'glTF', f);
  }
});
