// 로컬라이제이션(한/영/일 키 누락·가로형 길이 상한) + 접근성(WCAG 명도 대비) + 세이프에어리어 기본 불변식 오프라인 테스트
// 실행: node --test tools/i18n_a11y_audit_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const EXPECTED_ID = 'com.studioashbell.cheesecatbakery';

// docs/i18n-landscape-audit.md §3 핵심 HUD·신코어 한/영/일 시드 사전 & 슬롯별 글자 수 상한
const I18N_SEED = [
  { key: 'hud.menu.photo',      max: [6, 12, 7],  ko: '사진',                 en: 'Photo',             ja: '写真' },
  { key: 'hud.menu.album',      max: [6, 12, 7],  ko: '앨범',                 en: 'Album',             ja: 'アルバム' },
  { key: 'hud.menu.shop',       max: [6, 12, 7],  ko: '상점',                 en: 'Shop',              ja: 'ショップ' },
  { key: 'hud.menu.events',     max: [6, 12, 7],  ko: '선물',                 en: 'Gifts',             ja: 'ギフト' },
  { key: 'hud.menu.play',       max: [6, 12, 7],  ko: '놀이',                 en: 'Play',              ja: 'あそぶ' },
  { key: 'hud.menu.social',     max: [6, 12, 7],  ko: '이웃',                 en: 'Visits',            ja: 'お隣さん' },
  { key: 'hud.menu.expand',     max: [6, 12, 7],  ko: '가게 확장',            en: 'Expand',            ja: 'お店拡張' },
  { key: 'hud.menu.helpers',    max: [6, 12, 7],  ko: '알바생',               en: 'Helpers',           ja: 'バイト' },
  { key: 'hud.menu.settings',   max: [6, 12, 7],  ko: '설정',                 en: 'Settings',          ja: '設定' },
  { key: 'hud.goal.tag',        max: [4, 8, 5],   ko: '할 일',                en: 'Goal',              ja: '目標' },
  { key: 'hud.goal.claim',      max: [16, 26, 18],ko: '완료! 톡해서 보상 받기',en: 'Done! Tap to claim',ja: '完了！タップで受取' },
  { key: 'idle.tick.rate',      max: [10, 12, 10],ko: '+{n}/8초',             en: '+{n}/8s',           ja: '+{n}/8秒' },
  { key: 'idle.offline.title',  max: [14, 22, 14],ko: '다녀오셨어요!',         en: 'Welcome back!',     ja: 'おかえりなさい！' },
  { key: 'idle.offline.cap',    max: [18, 28, 18],ko: '최대 8시간 정산',      en: 'Up to 8h offline',  ja: '最大8時間分' },
  { key: 'rush.title',          max: [12, 20, 12],ko: '3분 오븐 러시',        en: '3-Min Oven Rush',   ja: '3分オーブンラッシュ' },
  { key: 'ad.optional.double',  max: [14, 22, 14],ko: '광고 보고 2배',        en: 'Watch Ad (2×)',     ja: '広告を見て2倍' },
  { key: 'account.link',        max: [14, 22, 14],ko: '계정 연결',            en: 'Link Account',      ja: 'アカウント連携' },
  { key: 'account.delete',      max: [14, 22, 14],ko: '계정 탈퇴',            en: 'Delete Account',    ja: 'アカウント削除' },
];

function luminance(hex) {
  const h = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

test('한/영/일 핵심 HUD·신코어 시드 사전의 키 누락이 0건이고 가로형 길이 상한을 지킨다', () => {
  const seen = new Set();
  for (const row of I18N_SEED) {
    assert.ok(!seen.has(row.key), `중복 키: ${row.key}`);
    seen.add(row.key);
    const [koMax, enMax, jaMax] = row.max;
    assert.ok(row.ko && row.ko.length <= koMax, `${row.key} KO 길이 초과 (${row.ko?.length} > ${koMax})`);
    assert.ok(row.en && row.en.length <= enMax, `${row.key} EN 길이 초과 (${row.en?.length} > ${enMax})`);
    assert.ok(row.ja && row.ja.length <= jaMax, `${row.key} JA 길이 초과 (${row.ja?.length} > ${jaMax})`);
    // 치환 플레이스홀더({n}) 일관성 확인
    const ph = (s) => (s.match(/\{[a-z]+\}/g) || []).sort().join(',');
    assert.equal(ph(row.ko), ph(row.en), `${row.key} KO/EN 플레이스홀더 불일치`);
    assert.equal(ph(row.ko), ph(row.ja), `${row.key} KO/JA 플레이스홀더 불일치`);
  }
});

test('www/index.html 및 style.css 의 세이프에어리어 · 최소 HUD 기본 선언이 유지된다', () => {
  const html = read('www/index.html');
  const css = read('www/css/style.css');
  assert.ok(/<html[^>]+lang="ko"/.test(html), 'html lang="ko" 누락');
  assert.ok(html.includes('viewport-fit=cover'), 'viewport-fit=cover 누락');
  for (const v of ['safe-area-inset-left', 'safe-area-inset-right', 'safe-area-inset-top', 'safe-area-inset-bottom']) {
    assert.ok(css.includes(v), `style.css 에 ${v} 누락`);
  }
  assert.ok(css.includes('#hud { inset:'), '#hud 4방향 인셋 선언 누락');
  assert.ok(css.includes('#hud.idle'), '최소 HUD 자동 흐림(#hud.idle) 누락');
});

test('WCAG 2.1 명도 대비: 주요 본문/CTA 조합이 AA(4.5:1) 기준을 충족하고 저대비 배지는 문서에 기록된다', () => {
  const css = read('www/css/style.css');
  const pickVar = (name) => {
    const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
    assert.ok(m, `CSS 변수 --${name} 누락`);
    return m[1];
  };
  const ink = pickVar('ink'), cream = pickVar('cream'), butter = pickVar('butter');
  const pink = pickVar('pink'), mint = pickVar('mint');

  assert.ok(contrastRatio(ink, cream) >= 4.5, `ink/cream 대비 미달: ${contrastRatio(ink, cream).toFixed(2)}`);
  assert.ok(contrastRatio(ink, butter) >= 4.5, `ink/butter 대비 미달: ${contrastRatio(ink, butter).toFixed(2)}`);
  // 저대비 흰 글자 배지(pink/mint)가 a11y 스펙 문서에 개선 대상으로 기록되어 있는지 확인
  assert.ok(contrastRatio('#ffffff', pink) < 3.0 && contrastRatio('#ffffff', mint) < 3.0);
  const a11yDoc = read('docs/a11y-safearea-qa-spec.md');
  assert.ok(a11yDoc.includes('1.74:1') && a11yDoc.includes('1.72:1'), '저대비 배지 실측값이 a11y 문서에 누락됨');
});

test('신규 i18n · a11y 문서에 필수 방향 · 번들 ID가 반영되고 금지 오인 문구와 가짜 키가 없다', () => {
  for (const rel of ['docs/i18n-landscape-audit.md', 'docs/a11y-safearea-qa-spec.md']) {
    const txt = read(rel);
    assert.ok(txt.includes(EXPECTED_ID), `${rel} 에 번들 ID 누락`);
    assert.ok(txt.includes('아이콘만 파스텔'), `${rel} 에 스타일 원칙(아이콘만 파스텔) 누락`);
    assert.ok(txt.includes('8시간'), `${rel} 에 오프라인 8시간 기준 누락`);
    assert.ok(txt.includes('선택형 보상광고만'), `${rel} 에 선택형 보상광고 원칙 누락`);
    assert.ok(!/스토어\s*제출\s*완료|심사\s*통과\s*완료/.test(txt), `${rel} 에 금지 오인 문구 발견`);
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}|ca-app-pub-\d{16}\/\d{10}/.test(txt), `${rel} 에 가짜 키 패턴 발견`);
  }
});
