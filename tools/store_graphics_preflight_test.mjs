// 스토어 그래픽 스펙 · 상수 대조 문서 · 금지 문구(스토어 제출 완료 오인 표현 등) 오프라인 프리플라이트 검증 테스트
// 기존 테스트와 독립적으로 실행 가능: node --test tools/store_graphics_preflight_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const EXPECTED_ID = 'com.studioashbell.cheesecatbakery';

const NEW_DOCS = [
  'docs/store-graphics-production-spec.md',
  'docs/constants-cross-audit.md',
];

// 스토어 미제출 상태에서 제출·출시·실결제 완료로 오인하게 하는 금지 문구 패턴
const FORBIDDEN_CLAIMS = [
  { label: '스토어 제출 완료 단정', re: /스토어\s*제출\s*완료/ },
  { label: '앱스토어/플레이스토어 출시 완료 단정', re: /(앱스토어|플레이스토어|스토어)\s*(정식\s*)?출시\s*완료/ },
  { label: '심사 통과 완료 단정', re: /심사\s*통과\s*완료/ },
  { label: '실제 결제 연동 완료 단정', re: /실제\s*결제\s*연동\s*완료/ },
  { label: '실제 API 키 적용 완료 단정', re: /실제\s*(Firebase|AdMob|API)\s*키\s*적용\s*완료/i },
];

test('신규 스토어 그래픽 스펙 및 상수 대조 문서가 존재한다', () => {
  for (const rel of NEW_DOCS) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `필수 문서 누락: ${rel}`);
    assert.ok(read(rel).length > 500, `문서 내용 부족: ${rel}`);
  }
});

test('스토어 그래픽 스펙에 필수 규격, 한/영/일 6컷 캡션, 검수/폐기 기준이 모두 포함된다', () => {
  const doc = read('docs/store-graphics-production-spec.md');
  for (const token of [
    EXPECTED_ID,
    '아이콘만 파스텔',
    '작은 점눈',
    '1024 × 1024',
    '512 × 512',
    '1024 × 500',
    '1920 × 1080',
    '2868 × 1320',
    '쇠맛',
    'AI티',
    '얼굴 얼룩',
    'Tripo',
    '한국어 캡션 (KO)',
    'English Caption (EN)',
    '日本語キャプション (JA)',
  ]) {
    assert.ok(doc.includes(token), `store-graphics-production-spec.md 에 필수 항목 누락: ${token}`);
  }
  // 6컷 스크린샷 행 (01~06) 존재 확인
  for (const n of ['**01**', '**02**', '**03**', '**04**', '**05**', '**06**']) {
    assert.ok(doc.includes(n), `스크린샷 컷 ${n} 누락`);
  }
});

test('상수 대조표에 Codex v5.6 핵심 항목과 불일치 목록이 기록되어 있다', () => {
  const doc = read('docs/constants-cross-audit.md');
  for (const token of ['COIN_SCALE', 'TICK_SEC', 'OFFLINE_MAX_SEC', '8시간', 'RUSH_SEC', 'goldBurst', 'nyanPass', 'paidGemsCount']) {
    assert.ok(doc.includes(token), `constants-cross-audit.md 에 필수 항목 누락: ${token}`);
  }
  assert.ok(doc.includes('임의 변경 없음') || doc.includes('임의 수정 없음'), '기존 수치 미변경 원칙 명시 누락');
});

test('docs/ 전체 마크다운 문서에 스토어 제출 완료 등 오인 금지 문구와 가짜 키가 없다', () => {
  const docsDir = path.join(ROOT, 'docs');
  const mdFiles = fs.readdirSync(docsDir).filter((f) => f.endsWith('.md'));
  assert.ok(mdFiles.length > 0, 'docs/*.md 파일 없음');
  for (const file of mdFiles) {
    const text = fs.readFileSync(path.join(docsDir, file), 'utf8');
    for (const { label, re } of FORBIDDEN_CLAIMS) {
      assert.ok(!re.test(text), `docs/${file} 에 금지 오인 문구 발견 (${label})`);
    }
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(text), `docs/${file} 에 Firebase API 키 패턴 혼입 금지`);
    assert.ok(!/ca-app-pub-\d{16}\/\d{10}/.test(text), `docs/${file} 에 실제 AdMob 단위 ID 패턴 혼입 금지`);
  }
});

test('앱 식별자 및 가로형 고정 설정이 기존 코드와 일관된다', () => {
  const cap = read('capacitor.config.json');
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  const plist = read('ios/App/App/Info.plist');
  assert.ok(cap.includes(EXPECTED_ID), 'capacitor.config.json 앱 ID 불일치');
  assert.ok(manifest.includes('android:screenOrientation="sensorLandscape"'), 'Android 가로형 고정 누락');
  assert.ok(plist.includes('UIInterfaceOrientationLandscapeLeft') && plist.includes('UIInterfaceOrientationLandscapeRight'), 'iOS 가로형 고정 누락');
});
