#!/usr/bin/env node
// 통합 순서 실행 전 체크리스트 v2.2 오프라인 자동 회귀 검산기 (Node 22/24 호환).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const SPEC = JSON.parse(fs.readFileSync(path.join(HERE, 'checklist-v2-2.json'), 'utf8'));
const README = fs.readFileSync(path.join(HERE, 'README.md'), 'utf8');

function gitRefExists(ref) {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: ROOT, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function gitShow(ref, relPath) {
  return execFileSync('git', ['show', `${ref}:${relPath}`], { cwd: ROOT, encoding: 'utf8' });
}

test('1. 체크리스트 v2.2 스키마 · 1분(60초) 러시 가드 · 시각 불변식(작은 점눈 · 3D 눈 감기 금지)', () => {
  assert.equal(SPEC.schemaVersion, '2.2.0');
  assert.equal(SPEC.appId, 'com.studioashbell.cheesecatbakery');
  assert.equal(SPEC.refs.pr14.touched, false);
  assert.equal(SPEC.refs.pr14.commit, '72850e0');
  assert.equal(SPEC.refs.pr52.commit, '6830e71');
  assert.equal(SPEC.canonicalV22Numbers.rushDurationSec, 60);
  assert.equal(SPEC.canonicalV22Numbers.serverSingleRunGoldMaxSlots, 146354);
  assert.equal(SPEC.canonicalV22Numbers.passDailyXpCapBothSeasons, 40);
  assert.equal(SPEC.canonicalV22Numbers.visualRules.smallVisibleDotEyes, true);
  assert.equal(SPEC.canonicalV22Numbers.visualRules.noLargeEyeballs, true);
  assert.equal(SPEC.canonicalV22Numbers.visualRules.no3DEyeBlinkReintroduction, true);

  const forbidden = [/선택형\s*3분/, /3분\s*오븐\s*러시/, /3분\s*주문\s*미니게임/, /RUSH_SEC\s*[:=]\s*180\b/];
  for (const f of ['README.md', 'checklist-v2-2.json']) {
    const txt = fs.readFileSync(path.join(HERE, f), 'utf8');
    for (const pat of forbidden) assert.equal(pat.test(txt), false, `${f} 에 구 3분 표기 포함`);
  }
  assert.ok(README.includes('72850e0') && README.includes('6830e71') && README.includes('3D 눈 감기 효과 재도입 금지'));
});

test('2. PR #52(6830e71) 이벤트·미니게임·튜토리얼 교차 검증', (t) => {
  const ref = 'origin/codex/event-tutorial-audit';
  if (!gitRefExists(ref)) {
    t.skip('원격 브랜치 스냅샷 없음');
    return;
  }
  const exp = JSON.parse(gitShow(ref, 'docs/event-tutorial/expected.json'));
  assert.equal(exp.calendar.star, SPEC.canonicalV22Numbers.pr52CalendarNoPlayStarDay);
  assert.equal(exp.bestMix.star, SPEC.canonicalV22Numbers.pr52MinigameBestMixStarDay);
  assert.equal(exp.bestSix.star, 24);
  assert.equal(exp.six.star, 18);
  assert.equal(exp.calendarSix.star, SPEC.canonicalV22Numbers.pr52SixPlaysGemStarDay);
});

test('3. PR #14(72850e0) 최신 99소품·143 GLB·시각 규칙 및 열린 PR 전체 파일 겹침 0건 실측', async (t) => {
  const pr14 = 'origin/claude/semi-auto-core';
  if (!gitRefExists(pr14)) {
    t.skip('원격 브랜치 스냅샷 없음');
    return;
  }

  // 열린 PR 전체(origin/* 중 main 제외) 대비 docs/integration-checklist-v2-2/* 파일 겹침 0건 확인
  const ourFiles = new Set([
    'docs/integration-checklist-v2-2/README.md',
    'docs/integration-checklist-v2-2/checklist-v2-2.json',
    'docs/integration-checklist-v2-2/verify.mjs',
  ]);
  const branches = execFileSync('git', ['for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/'], { cwd: ROOT, encoding: 'utf8' })
    .trim().split('\n').filter((b) => b && b !== 'origin/main' && b !== 'origin/HEAD' && b !== 'origin/antigravity/integration-checklist-v2-2');
  for (const ref of branches) {
    const mb = execFileSync('git', ['merge-base', 'origin/main', ref], { cwd: ROOT, encoding: 'utf8' }).trim();
    const changed = execFileSync('git', ['diff', '--name-only', `${mb}..${ref}`], { cwd: ROOT, encoding: 'utf8' })
      .trim().split('\n').filter(Boolean);
    for (const f of changed) assert.equal(ourFiles.has(f), false, `${ref} 과 파일 겹침 발생: ${f}`);
  }

  const townJson = JSON.parse(gitShow(pr14, 'www/assets/models/town.json'));
  assert.equal(townJson.ready.length, SPEC.canonicalV22Numbers.townReadyGlbCountAt72850e0);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'checklist-v2-2-'));
  try {
    for (const rel of ['www/js/data/breads.js', 'www/js/data/decor.js', 'www/js/data/goals.js', 'www/js/data/town_content.js', 'www/js/data/guest_sheets.js']) {
      const dst = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, gitShow(pr14, rel), 'utf8');
    }
    const tc = await import(pathToFileURL(path.join(tmp, 'www/js/data/town_content.js')).href);
    const gs = await import(pathToFileURL(path.join(tmp, 'www/js/data/guest_sheets.js')).href);
    assert.equal(Object.keys(tc.TOWN_PROPS).length, SPEC.canonicalV22Numbers.townPropsCountAt72850e0);
    assert.ok(gs.GUEST_VISUAL_CHECKS.some((c) => c.includes('작은 점눈') && c.includes('큰 눈알')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
