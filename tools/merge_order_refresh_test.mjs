// 병합 순서 최신화 문서 검증 — 순수 오프라인: node --test tools/merge_order_refresh_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const doc = fs.readFileSync(path.join(root, 'docs/merge-order-refresh.md'), 'utf8');
const PRS = [8, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22];
const data = JSON.parse(/<!-- overlap-data: (.*) -->/.exec(doc)[1]);

test('13개 PR 모두 현황/순서에 등장', () => {
  for (const p of PRS) assert.ok(doc.includes(`| #${p} |`), `#${p}`);
  assert.equal(Object.keys(data.sizes).length, 13);
});

test('겹침 데이터 일관성: 키 형식, 신규 문서 PR(#17~#22)은 겹침 0', () => {
  for (const [k, n] of Object.entries(data.counts)) {
    const [a, b] = k.split('-').map(Number);
    assert.ok(PRS.includes(a) && PRS.includes(b) && a < b, k);
    assert.ok(n > 0 && n <= Math.min(data.sizes[a], data.sizes[b]), k);
    assert.ok(a < 17 && b < 17, `신규 문서 PR 겹침 발생: ${k}`);
  }
});

test('필수 내용: #14 f26c559/ac16ec0, ed984ae 사람 결정 필요, 3분 확정 방향', () => {
  for (const k of ['f26c559', 'ac16ec0', 'ed984ae', '사람 결정 필요', '3분 스테이지', '1분',
    'com.studioashbell.cheesecatbakery', '.github', '구 주문 쳐내기', '반자동 8초당 1코인', '8시간'])
    assert.ok(doc.includes(k), k);
});

test('금지 표현/가짜 키/실행 암시 없음', () => {
  for (const bad of ['스토어 제출 완료', '심사 통과 완료', '실제 결제 연동 완료'])
    assert.ok(!doc.includes(bad), bad);
  assert.ok(!/AIza[0-9A-Za-z_-]{20,}|ca-app-pub-\d+/.test(doc));
});
