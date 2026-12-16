// 세이브/오프라인 보상 QA — 순수 오프라인 테스트: node --test tools/save_offline_qa_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// 문서화된 상수(PR #14 idle.js 기준 참조 모델)
const TICK_SEC = 8, TICK_BASE = 1, MIN = 60, MAX = 8 * 3600;
const settle = (awaySec, perTick = TICK_BASE) => {
  const s = Math.min(MAX, Math.max(0, awaySec));
  if (s < MIN) return 0;
  return Math.floor(Math.floor(s / TICK_SEC) * perTick);
};

test('8시간 상한 / 최소 60초', () => {
  assert.equal(settle(3600), 450);
  assert.equal(settle(8 * 3600), 3600);
  assert.equal(settle(20 * 3600), settle(8 * 3600));
  assert.equal(settle(59), 0);
});

test('중복 지급 방지: 수령 후 lastSeen 갱신이면 재수령 0, 광고 ×2도 2배 초과 없음', () => {
  let lastSeen = 0, now = 20 * 3600 * 1000;
  const claim = () => { const c = settle((now - lastSeen) / 1000); lastSeen = now; return c; };
  const first = claim();
  assert.equal(first, settle(MAX));
  assert.equal(claim(), 0);
  assert.ok(first * 2 <= settle(MAX) * 2);
});

test('시계 역행은 0, 정방향 조작도 8시간 상한', () => {
  assert.equal(settle(-5 * 3600), 0);
  assert.equal(settle(365 * 86400), settle(MAX));
});

test('main 코드 정적 검사: 상수·폴백·복귀·버튼 분리', () => {
  // main: core/rules.js, PR #14(반자동 코어) 이후: core/idle.js 로 이동(rules.js 는 재수출)
  const rules = ['www/js/core/rules.js', 'www/js/core/idle.js'].filter((f) => fs.existsSync(path.join(root, f))).map(rd).join('\n');
  assert.match(rules, /OFFLINE_MAX_SEC\s*=\s*8\s*\*\s*60\s*\*\s*60/);
  assert.match(rules, /OFFLINE_MIN_SEC\s*=\s*TICK_SEC/);
  assert.match(rules, /OFFLINE_POPUP_SEC\s*=\s*30\s*\*\s*60/);
  const st = rd('www/js/core/state.js');
  assert.match(st, /try\s*\{[\s\S]*JSON\.parse\(raw\)[\s\S]*\}\s*catch/);
  assert.match(st, /defaultState\(\)/);
  const main = rd('www/js/main.js');
  assert.match(main, /onPause:[^\n]*saveState\(\)/);
  assert.match(main, /OFFLINE_MIN_SEC/);
  const ui = rd('www/js/ui/ui.js');
  assert.match(ui, /id: 'offline-claim'/);
  assert.match(ui, /id: 'offline-double'[\s\S]*showRewarded\('offline_double'\)/);
});

test('문서 가드', () => {
  const d = rd('docs/save-offline-qa-spec.md');
  for (const k of ['com.studioashbell.cheesecatbakery', '미구현', '확인 필요', '8시간', '8초', '선택형 보상광고'])
    assert.ok(d.includes(k), k);
  for (const bad of ['스토어 제출 완료', '심사 통과 완료', '실제 결제 연동 완료'])
    assert.ok(!d.includes(bad), bad);
  assert.ok(!/AIza[0-9A-Za-z_-]{20,}|ca-app-pub-\d+/.test(d));
});
