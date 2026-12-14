#!/usr/bin/env node
// 통합 순서 실행 전 체크리스트 v2.1 오프라인 자동 회귀 검산기 (외부 네트워크·브라우저 불필요, Node 22/24 호환).
// 실행: node --test docs/integration-checklist-v2-1/verify.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const SPEC = JSON.parse(fs.readFileSync(path.join(HERE, 'checklist-v2-1.json'), 'utf8'));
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

test('1. 체크리스트 v2.1 스키마 · PR #49/#50 참조 · Tripo 큐(6,847·6,523면 및 도넛 파라솔 탈락) · 1분(60초) 러시 가드', () => {
  assert.equal(SPEC.schemaVersion, '2.1.1');
  assert.equal(SPEC.appId, 'com.studioashbell.cheesecatbakery');
  assert.equal(SPEC.refs.pr14.touched, false, 'PR #14 본체는 수정하지 않는다');
  assert.equal(SPEC.refs.pr49.commit, '1b136dc');
  assert.equal(SPEC.refs.pr50.commit, 'b3769ce');
  assert.equal(SPEC.fileOverlapSummary.thisPrOverlapWithAllOpenPrs, 0);

  // PR #14 최신 진행 상태(51->59, GLB 19->28, LOD 94,989/95,000, 여유 11면) 명세 검증
  const prog = SPEC.refs.pr14.inFlightProgress;
  assert.deepEqual(prog.townPropsTransition, [51, 59]);
  assert.deepEqual(prog.townReadyGlbTransition, [19, 28]);
  assert.equal(prog.lodLayerBudget - prog.lodPeakTriangles, prog.lodRemainingHeadroomTriangles);
  assert.equal(prog.lodRemainingHeadroomTriangles, 11);

  // Tripo 신규 Drive 2종(8,000면 예산 이내) + 도넛 파라솔 탈락 + 3종 생성 중 명세 검증
  const q = SPEC.tripoIntakeQueueV21;
  assert.equal(q.driveVerifiedReadyForIntake.length, 2);
  assert.equal(q.driveVerifiedReadyForIntake[0].file, 'town_cheese_kiosk.glb');
  assert.equal(q.driveVerifiedReadyForIntake[0].triangles, 6847);
  assert.ok(q.driveVerifiedReadyForIntake[0].triangles <= 8000);
  assert.equal(q.driveVerifiedReadyForIntake[1].file, 'town_paw_stepping_stone_bridge.glb');
  assert.equal(q.driveVerifiedReadyForIntake[1].triangles, 6523);
  assert.ok(q.driveVerifiedReadyForIntake[1].triangles <= 8000);
  assert.equal(q.rejectedRegenerating.length, 1);
  assert.equal(q.rejectedRegenerating[0].label, '도넛 파라솔');
  assert.equal(q.rejectedRegenerating[0].status, 'rejected_regenerating');
  assert.deepEqual(
    q.generatingReserved.map((x) => x.label),
    ['꿀단지 벌통', '컵케이크 토피어리', '버터 정자'],
  );

  assert.deepEqual(SPEC.executionPhases.map((p) => p.phase), [0, 1, 2, 3, 4, 5]);
  for (const ph of SPEC.executionPhases) {
    assert.ok(ph.candidates.length >= 1);
    assert.ok(ph.verifyCommands.length >= 2);
    assert.ok(ph.rollbackCondition && ph.rollbackCondition.length >= 15);
  }

  // 구 3분 러시 오표기 0건 가드
  const forbidden = [
    /선택형\s*3분/,
    /3분\s*오븐\s*러시/,
    /3분\s*주문\s*미니게임/,
    /3분\s*스테이지/,
    /3-[Mm]in\s+Oven\s+Rush/,
    /1分オーブンラッシュ/,
    /RUSH_DURATION_SEC\s*[:=]\s*180\b/,
    /RUSH_SEC\s*[:=]\s*180\b/,
  ];
  for (const f of ['README.md', 'checklist-v2-1.json']) {
    const txt = fs.readFileSync(path.join(HERE, f), 'utf8');
    for (const pat of forbidden) assert.equal(pat.test(txt), false, `v2.1 ${f} 에 금지된 구 3분 러시 표현 포함: ${pat}`);
  }
  for (const token of [
    'com.studioashbell.cheesecatbakery',
    '1b136dc',
    'b3769ce',
    '94,989 / 95,000',
    'town_cheese_kiosk.glb',
    '6,847면',
    'town_paw_stepping_stone_bridge.glb',
    '6,523면',
    '도넛 파라솔',
    '꿀단지 벌통',
    '컵케이크 토피어리',
    '버터 정자',
    '작은 가시 점눈',
    '쇠맛 금지',
  ]) {
    assert.ok(README.includes(token), `README.md 에 핵심 토큰 '${token}' 누락`);
  }
});

test('2. G1 — 선택형 1분(60초) 오븐 러시 slots 무역전(35,928쌍) · 상한 146,354G · 양 시즌 40 XP/일(D25)', () => {
  const n = SPEC.canonicalV21Numbers;
  assert.equal(n.rushDurationSec, 60);
  assert.equal(n.rushMaxRawScore, 500);

  const curve = (score) => {
    let prev = 0, pts = 0;
    for (const [end, rate] of n.rushSlotBands) {
      pts += Math.max(0, Math.min(end, score) - prev) * rate;
      prev = end;
    }
    return pts;
  };
  const topHundredths = curve(n.rushMaxRawScore);
  assert.equal(topHundredths, 19800);
  assert.equal(n.rushSlotWeights.reduce((a, b) => a + b, 0), 345);
  assert.equal(Math.floor(n.peakNeutralTick * 1.3 * n.rushMaxConvertedScoreF), 146354);
  assert.equal(n.serverSingleRunGoldMaxSlots, 146354);
  assert.equal(n.serverSingleRunGoldMaxLegacyRaw, 560000);
  assert.equal(Math.ceil(n.passTotalXp / n.passDailyXpCapBothSeasons), 25);

  const goldForSlot = (score, idx, unit, budget) => {
    const x = curve(score), w = n.rushSlotWeights[idx];
    const ceiling = Number(idx < budget) + Math.floor((Math.max(0, budget - n.rushDailyPaidRunsMax) * w * x) / (n.rushSlotWeightSum * topHundredths));
    return Math.min(Math.max(1, Math.floor((unit * x * w) / 10000)), ceiling);
  };

  const econStates = [
    [1.0, 56],
    [1.494, 4118],
    [4.054, 11172],
    [10.0, 36750],
    [25.355, 69883],
    [n.peakNeutralTick, Math.floor((8 * 3600 / 8) * n.peakNeutralTick)],
  ];
  let checkedPairs = 0;
  for (const [tick, M] of econStates) {
    const B = Math.floor(M * 0.25);
    for (const brunch of [1.0, 1.3]) {
      const unit = Math.max(1, tick) * brunch;
      let sum6 = 0;
      for (let idx = 0; idx < 6; idx++) {
        sum6 += goldForSlot(500, idx, unit, B);
        let prevG = goldForSlot(1, idx, unit, B);
        for (let s = 2; s <= 500; s++) {
          const curG = goldForSlot(s, idx, unit, B);
          assert.ok(curG >= prevG, `점수 역전: B=${B}, slot=${idx}, ${s - 1}->${s}`);
          prevG = curG;
          checkedPairs++;
        }
      }
      assert.ok(sum6 <= B);
    }
  }
  assert.equal(checkedPairs, 35928);
});

test('3. G2 — PR #49 교감(2,882)·간식 연속 비용(2,385/3,360/4,800G)·5구역 187만G(마감 390,333G)·16중 경합 낙관적 원장 및 시계 역행 차단', async () => {
  const n = SPEC.canonicalV21Numbers;

  // 1) 호감도 단계별 필요량 및 누적 2,882 검증
  const needFor = (lv) => Math.round(40 + 30 * (lv - 1) ** 1.5);
  const steps = Array.from({ length: 9 }, (_, i) => needFor(i + 1));
  assert.deepEqual(steps, n.affectionStepNeeds);
  assert.equal(steps.reduce((a, b) => a + b, 0), 2882);

  // 2) PR #49 간식 연속 사용(Lv.2 love=0, mood=50 시작 -> 기분 먼저 증가 후 행복 >=70 이면 round(love*1.5)) 정확도 검증
  for (const sn of n.snacksLv2ToLv10) {
    let lv = 2, love = 0, mood = 50, uses = 0, spent = 0;
    while (lv < 10) {
      mood = Math.min(100, mood + sn.moodDelta);
      love += mood >= 70 ? Math.round(sn.baseLove * 1.5) : sn.baseLove;
      while (lv < 10 && love >= needFor(lv)) {
        love -= needFor(lv);
        lv++;
      }
      if (lv === 10) love = 0;
      uses++;
      spent += sn.priceGold;
    }
    assert.equal(uses, sn.usesFromLv2Mood50, `${sn.id} 사용 횟수 일치`);
    assert.equal(spent, sn.totalGold, `${sn.id} 총비용 일치`);
  }

  // 3) PR #49 5구역 187만G + 예비금 5만G 및 기준군(8h/10회) D30 마감 장부 식 검증
  let cum = 0;
  for (const z of n.villageExpansionZones) {
    cum += z.gold;
    assert.equal(cum, z.cumulativeGold);
    assert.equal(z.gold + n.villageExpansionReserveAfterBuyGold <= z.needWithReserve, true);
  }
  assert.equal(cum, 1870000);
  assert.equal(53809 + 2363924 + 23880 - 181280 - 1870000, n.pr49BaselineD30ClosingGold);
  assert.equal(n.pr49BaselineD30ClosingGold, 390333);

  // 4) PR #49 단일 UID 낙관적 잠금 원장: 동시 16개 요청 경합 시 1건만 committed(15건 stale) + A->B->A 날짜 역행(clock) 차단 검증
  const zones = n.villageExpansionZones.map((z) => [z.zone, z.minDay, z.gold]);
  let row = {
    rev: 0, day: 7, gold: 110000, gems: 0, xp: 0, ready: true, spaces: 0, built: -1,
    hearts: 1, pets: 9, claimed: false, love: 0, mood: 68, settled: 0,
  };
  async function submit(req, day = 7, now = 600) {
    const s = { ...row };
    if (day < s.day || now < s.settled) return 'clock';
    if (day !== req.day || req.rev !== s.rev) return 'stale';
    if (day > s.day) Object.assign(s, { day, pets: 0, claimed: false });
    if (req.type === 'pet') {
      if (s.hearts < 1) return 'empty';
      s.hearts--; s.pets++; s.mood = Math.min(100, s.mood + 2); s.love += s.mood >= 70 ? 6 : 4;
    } else if (req.type === 'mission') {
      if (s.pets < 10 || s.claimed) return 'ineligible';
      s.claimed = true; s.gems += 5; s.xp += 30;
    } else if (req.type === 'build') {
      const next = zones[s.spaces];
      if (!s.ready || !next || next[0] !== req.id || day < next[1] || day === s.built) return 'locked';
      if (s.gold < next[2] + n.villageExpansionReserveAfterBuyGold) return 'funds';
      s.gold -= next[2]; s.built = day; s.spaces++;
    } else if (req.type === 'tower') {
      const sec = Math.min(now - s.settled, 28800);
      if (sec < 60) return 'early';
      s.love += Math.min(60, Math.floor(sec / 600) * 2); s.settled = now;
    }
    await Promise.resolve();
    if (row.rev !== s.rev) return submit(req, day, now);
    row = { ...s, rev: s.rev + 1 };
    return 'committed';
  }

  for (const [type, extra] of [['pet', {}], ['mission', {}], ['build', { id: 'lot' }], ['tower', {}]]) {
    const curRev = row.rev;
    const out = await Promise.all(Array.from({ length: 16 }, () => submit({ type, day: 7, rev: curRev, ...extra })));
    assert.equal(out.filter((x) => x === 'committed').length, 1, `${type} 동시 16건 중 정확히 1건만 반영`);
    assert.equal(out.filter((x) => x === 'stale').length, 15, `${type} 나머지 15건은 stale 거절`);
  }
  assert.equal(row.spaces, 1);
  assert.equal(row.gold, 50000, '60,000G 결제 후 예비금 50,000G 보존');
  // 날짜 A(7) -> B(8) 진행 후 다시 A(7)로 되돌리는 시계 왕복 시도 차단 확인
  assert.equal(await submit({ type: 'tower', day: 8, rev: row.rev }, 8, 1200), 'committed');
  assert.equal(await submit({ type: 'mission', day: 7, rev: row.rev }, 7, 1300), 'clock', 'A->B->A 날짜 역행 차단');
  assert.equal(await submit({ type: 'tower', day: 8, rev: row.rev }, 8, 900), 'clock', 'settled 시각 역행 차단');

  // 5) PR #48 골드 고용 7종+가게4 = 68,150G, PR #42 시즌2 85젤리·730,316G, PR #38 168h 8회, PR #46 private 5필드 확인
  assert.equal(150 + 400 + 900 + 1200 + 1500 + 4000 + 6000 + 9000 + 25000 + 20000, n.catGoldUnlock7PlusShop4TotalGold);
  assert.equal(790 + 895 - 900 - 300 - n.season2NewCatGemsFinal, n.season2ShortReturnClosingGems);
  assert.equal(3830316 - n.season2ProjectsTotalGold, n.season2DeliveryClosingGold);
  assert.equal(n.socialDefaultVisibility, 'private');
  assert.deepEqual(n.socialCatalogFields, ['alias', 'caption', 'theme', 'coat', 'layout']);
});

test('4. G3 — LOD 94,989/95,000(여유 11면) 병목 시뮬레이션 · Tripo 탈락 게이트(부유 조각/쇠맛/큰 눈알 금지) · 말풍선 겹침 0', () => {
  const n = SPEC.canonicalV21Numbers;
  const headroom = n.townGlbLayerTriangleBudget - n.townLodMeasuredPeakTriangles;
  assert.equal(headroom, 11, '28 GLB 기준 잔여 여유 11 삼각형');
  assert.equal(n.townGlbLayerTriangleBudget + n.townCodeTriangleReserve, n.townScreenTriangleBudget);

  // 피크 시야(94,989면)에 신규 GLB(6,847면 또는 6,523면)가 LOD2(400면)로라도 같은 프레임에 추가되면 95,000을 넘기므로 시야 분산 또는 기존 고폴리 감축이 필수임을 검증
  assert.ok(n.townLodMeasuredPeakTriangles + 400 > n.townGlbLayerTriangleBudget, '피크 시야 내 단순 추가 시 95,000 초과 -> 시야 분산/감축 게이트 필수');
  // 반면 기존 경고 GLB 1종(예: 18,946면 -> 쿼드 4,000 = 8,000면, 또는 LOD1 감축)을 교체하거나 피크 밖 구역에 배치하면 95,000 이내 유지 가능
  assert.ok(n.townLodMeasuredPeakTriangles - (18946 - 8000) + n.tripoCheeseKioskTriangles <= n.townGlbLayerTriangleBudget);

  // Tripo 시각/구조 반입 게이트 함수: 큰 눈알·쇠맛 광택·떠 있는 분리 조각(도넛 파라솔)·예산 초과 차단
  const checkTripoCandidate = (c) => {
    if (c.bytes > n.assetHardMaxBytes || c.triangles > n.assetHardMaxTriangles) return { ok: false, reason: 'hard_limit' };
    if (c.detachedFloatingPieces > 0) return { ok: false, reason: 'floating_detached_piece' };
    if (c.largeEyeballs) return { ok: false, reason: 'large_eyeballs_forbidden' };
    if (c.hasAnimal && !c.smallVisibleDotEyes) return { ok: false, reason: 'missing_small_dot_eyes' };
    if (c.metallicOrPlasticGloss) return { ok: false, reason: 'metallic_gloss_forbidden' };
    if (c.hasTextOrLogo) return { ok: false, reason: 'text_or_logo_forbidden' };
    const warn = c.triangles > n.townSinglePropTriangleBudget;
    return { ok: true, warn };
  };

  assert.deepEqual(
    checkTripoCandidate({
      file: 'town_cheese_kiosk.glb', bytes: 1_500_000, triangles: 6847,
      detachedFloatingPieces: 0, largeEyeballs: false, hasAnimal: true, smallVisibleDotEyes: true,
      metallicOrPlasticGloss: false, hasTextOrLogo: false,
    }),
    { ok: true, warn: false },
  );
  assert.deepEqual(
    checkTripoCandidate({
      file: 'town_paw_stepping_stone_bridge.glb', bytes: 1_400_000, triangles: 6523,
      detachedFloatingPieces: 0, largeEyeballs: false, hasAnimal: false, smallVisibleDotEyes: true,
      metallicOrPlasticGloss: false, hasTextOrLogo: false,
    }),
    { ok: true, warn: false },
  );
  assert.deepEqual(
    checkTripoCandidate({
      file: 'town_donut_parasol.glb', bytes: 1_200_000, triangles: 6200,
      detachedFloatingPieces: 1, largeEyeballs: false, hasAnimal: false, smallVisibleDotEyes: true,
      metallicOrPlasticGloss: false, hasTextOrLogo: false,
    }),
    { ok: false, reason: 'floating_detached_piece' },
  );

  // 말풍선 500프레임 겹침 0 + 드래그 1.00배 추종 불변식
  const wideWidth = (s) => [...String(s)].length * 18 + 28;
  const bubbleRect = (x, top, w, screenW = 1280) => {
    const px = Math.max(w / 2 + 6, Math.min(screenW - w / 2 - 6, x));
    return { px, l: px - w / 2, r: px + w / 2, t: top - 8 - 36, b: top - 8 };
  };
  const rectsHit = (p, q) => p.l < q.r && q.l < p.r && p.t < q.b && q.t < p.b;
  const placeBubbles = (items, fixed = []) => {
    const shown = [];
    [...items]
      .sort((a, b) => (b.p || 0) - (a.p || 0) || (a.at || 0) - (b.at || 0))
      .forEach((it) => {
        if (!fixed.some((r) => rectsHit(r, it.rect)) && !shown.some((s) => rectsHit(s.rect, it.rect))) shown.push(it);
      });
    return shown;
  };
  let seed = 2026121407;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000);
  for (let frame = 0; frame < 500; frame++) {
    const fixed = [
      bubbleRect(320, 560, wideWidth('선물')),
      bubbleRect(410, 560, wideWidth('같이 놀자!')),
      bubbleRect(980, 490, wideWidth('초대 전단지')),
    ];
    const items = Array.from({ length: 12 }, (_, k) => ({
      p: k % 3 === 0 ? 1 : 0,
      at: frame * 20 + k,
      rect: bubbleRect(20 + rnd() * 1240, 260 + Math.floor(rnd() * 6) * 48, wideWidth('따뜻한 치즈빵 냄새~')),
    }));
    const shown = placeBubbles(items, fixed);
    for (let i = 0; i < shown.length; i++) {
      for (const f of fixed) assert.equal(rectsHit(shown[i].rect, f), false);
      for (let j = i + 1; j < shown.length; j++) assert.equal(rectsHit(shown[i].rect, shown[j].rect), false);
    }
  }
});

test('5. G4 — 열린 PR 전체(#8~#50) 파일 겹침 0건 실측 및 PR #14 · #33~#50 로컬 Git 스냅샷 교차 검증', async (t) => {
  const coreRefs = {
    pr14: 'origin/claude/semi-auto-core',
    pr27: 'origin/codex/pacing-d30',
    pr29: 'origin/codex/season1-economy',
    pr31: 'origin/codex/reward-social-audit',
    pr33: 'origin/codex/rush-reward-review',
    pr35: 'origin/codex/village-affection-pacing',
    pr36: 'origin/antigravity/pr14-integration-prep-rush60s',
    pr38: 'origin/codex/rewarded-ad-pacing',
    pr40: 'origin/codex/season2-liveops-economy',
    pr42: 'origin/codex/integration-numeric-final',
    pr44: 'origin/codex/mobile-asset-budget',
    pr46: 'origin/codex/social-safety',
    pr47: 'origin/codex/offline-recovery-audit',
    pr48: 'origin/codex/cat-collection-audit',
    pr49: 'origin/codex/bond-zone-audit',
    pr50: 'origin/antigravity/integration-checklist-v2',
  };
  if (!Object.values(coreRefs).every(gitRefExists)) {
    t.skip('원격 브랜치 스냅샷이 없는 단일 브랜치 클론 환경 — JSON 기준선 검증만 수행');
    return;
  }

  const extraOpenRefs = {
    pr8: 'origin/antigravity/mobile-qa-store-prep',
    pr10: 'origin/codex/polish-layer-rig',
    pr11: 'origin/claude/zealous-brown-6gvs0c',
    pr12: 'origin/claude/upbeat-carson-ef1pln',
    pr15: 'origin/codex/fix-unavailable-rewarded-ads',
    pr16: 'origin/antigravity/integration-semi-auto',
    pr17: 'origin/antigravity/firebase-minimal-server-spec',
    pr18: 'origin/antigravity/combined-regression-qa-and-store-prep',
    pr19: 'origin/antigravity/store-graphics-and-constants-audit',
    pr20: 'origin/antigravity/i18n-a11y-qa',
    pr21: 'origin/antigravity/save-offline-qa',
    pr22: 'origin/antigravity/asset-intake-qa',
    pr23: 'origin/antigravity/merge-order-refresh',
    pr25: 'origin/claude/testflight-build-only',
  };
  const allRefs = { ...coreRefs };
  for (const [k, r] of Object.entries(extraOpenRefs)) if (gitRefExists(r)) allRefs[k] = r;

  // 1) 본 v2.1 폴더(docs/integration-checklist-v2-1/*)가 PR #50 포함 열린 모든 PR과 파일 겹침 0건인지 전수 실측
  const ourFiles = new Set([
    'docs/integration-checklist-v2-1/README.md',
    'docs/integration-checklist-v2-1/checklist-v2-1.json',
    'docs/integration-checklist-v2-1/verify.mjs',
  ]);
  for (const [label, ref] of Object.entries(allRefs)) {
    const mb = execFileSync('git', ['merge-base', 'origin/main', ref], { cwd: ROOT, encoding: 'utf8' }).trim();
    const changed = execFileSync('git', ['diff', '--name-only', `${mb}..${ref}`], { cwd: ROOT, encoding: 'utf8' })
      .trim()
      .split('\n')
      .filter(Boolean);
    for (const f of changed) assert.equal(ourFiles.has(f), false, `${label}(${ref}) 과 파일 겹침 발생: ${f}`);
  }

  // 2) PR #49 (bond-zones) 및 PR #50 (checklist-v2) 실제 원문 수치 대조
  const pr49Readme = gitShow(coreRefs.pr49, 'docs/bond-zones/README.md');
  const pr49Plan = gitShow(coreRefs.pr49, 'docs/bond-zones/plan.mjs');
  assert.ok(pr49Readme.includes('2,882') && pr49Readme.includes('390,333') && pr49Readme.includes('2,385'), 'PR #49 핵심 검산치 확인');
  assert.ok(pr49Plan.includes('50000') && pr49Plan.includes('760000'), 'PR #49 plan.mjs 예비금 50,000G·homes 760,000G 확인');

  const pr50Spec = JSON.parse(gitShow(coreRefs.pr50, 'docs/integration-checklist-v2/checklist-v2.json'));
  assert.equal(pr50Spec.canonicalV2Numbers.serverSingleRunGoldMaxSlots, 146354);

  // 3) PR #14 최신 브랜치 동적 로드(51종 스냅샷이든 59종 푸시 이후든 모두 동선·이름표·시각 규칙 겹침 0 검증)
  const townJson = JSON.parse(gitShow(coreRefs.pr14, 'www/assets/models/town.json'));
  assert.ok(townJson.ready.length >= 19, `town.json ready GLB 수(${townJson.ready.length}) >= 19`);
  assert.equal(townJson.recheck?.shops_flower_cart?.passed, '', '꽃수레(큰 타원 눈 탈락)는 재검수 전 차단 유지');

  const checkGlbSrc = gitShow(coreRefs.pr14, 'tools/check_glb.mjs');
  assert.ok(checkGlbSrc.includes('작은 점눈') && checkGlbSrc.includes('큰 눈알 탈락'));
  assert.ok(checkGlbSrc.includes('무광 · 쇠맛 없음'));
  assert.ok(checkGlbSrc.includes('떠 있거나 따로 떨어진 조각'));

  const villageJson = JSON.parse(gitShow(coreRefs.pr14, 'tools/fixtures/town_village.json'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'checklist-v2-1-'));
  try {
    const rels = [
      'www/js/data/breads.js',
      'www/js/data/decor.js',
      'www/js/data/goals.js',
      'www/js/data/town_content.js',
      'www/js/data/guest_sheets.js',
      'www/js/game/bubbles.js',
      'www/js/game/town_lod.js',
      'tools/fixtures/town_walk.mjs',
    ];
    for (const rel of rels) {
      const dst = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, gitShow(coreRefs.pr14, rel), 'utf8');
    }

    const tc = await import(pathToFileURL(path.join(tmp, 'www/js/data/town_content.js')).href);
    const gs = await import(pathToFileURL(path.join(tmp, 'www/js/data/guest_sheets.js')).href);
    const tw = await import(pathToFileURL(path.join(tmp, 'tools/fixtures/town_walk.mjs')).href);
    const bb = await import(pathToFileURL(path.join(tmp, 'www/js/game/bubbles.js')).href);
    const lod = await import(pathToFileURL(path.join(tmp, 'www/js/game/town_lod.js')).href);

    const propCount = Object.keys(tc.TOWN_PROPS).length;
    assert.ok(propCount >= 51, `PR #14 소품 수(${propCount}) >= 51`);
    assert.equal(lod.TOWN_LAYER_BUDGET, 95000);
    assert.equal(lod.TOWN_SCREEN_BUDGET, 120000);
    assert.ok(gs.GUEST_VISUAL_CHECKS.some((c) => c.includes('작은 점눈') && c.includes('큰 눈알')));
    assert.ok(gs.GUEST_VISUAL_CHECKS.some((c) => c.includes('쇠맛 광택')));

    const footBox = (p, pad = 0) => {
      const [w, d] = p.foot, c = Math.abs(Math.cos(p.rot || 0)), s = Math.abs(Math.sin(p.rot || 0));
      const hw = (w * c + d * s) / 2 + pad, hd = (w * s + d * c) / 2 + pad;
      return [p.at[0] - hw, p.at[1] - hd, p.at[0] + hw, p.at[1] + hd];
    };
    const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

    const cartRoads = new Set(tw.route('yard', 'farm').slice(1).map((n, i, a) => [i ? a[i - 1] : 'yard', n].sort().join('-')));
    const cartR = Math.hypot(...tw.CART.half);
    const deg = (n) => tw.ROADS.filter((r) => r.includes(n)).length;
    const walkBoxes = [
      ...tw.ROADS.map(([a, b]) => {
        const band = cartRoads.has([a, b].sort().join('-')) ? tw.CART.lane + tw.CART.half[0] : tw.LANE_MAX + tw.BODY_R;
        const [p, q] = [tw.NODES[a], tw.NODES[b]], vertical = p[0] === q[0];
        const ext = (n) => (deg(n) >= 3 ? band : tw.BODY_R);
        const lo = p[vertical ? 1 : 0] <= q[vertical ? 1 : 0] ? a : b, hi = lo === a ? b : a;
        const along = [tw.NODES[lo][vertical ? 1 : 0] - ext(lo), tw.NODES[hi][vertical ? 1 : 0] + ext(hi)];
        const side = [p[vertical ? 0 : 1] - band, p[vertical ? 0 : 1] + band];
        return [`길 ${a}-${b}`, vertical ? [side[0], along[0], side[1], along[1]] : [along[0], side[0], along[1], side[1]]];
      }),
      ...Object.entries(tw.REST).map(([n, [sx, sz]]) => [
        `쉬는 곳 ${n}`,
        [tw.NODES[n][0] - sx - tw.BODY_R, tw.NODES[n][1] - sz - tw.BODY_R, tw.NODES[n][0] + sx + tw.BODY_R, tw.NODES[n][1] + sz + tw.BODY_R],
      ]),
      ...tw.CART.loop.map((n) => [
        `수레 쉬는 곳 ${n}`,
        [tw.NODES[n][0] - 0.3 - cartR, tw.NODES[n][1] - 0.18 - cartR, tw.NODES[n][0] + 0.3 + cartR, tw.NODES[n][1] + 0.18 + cartR],
      ]),
      ...tw.CAT.loop.map((n) => [
        `고양이 쉬는 곳 ${n}`,
        ((s) => [tw.NODES[n][0] - s - tw.CAT.r, tw.NODES[n][1] - s * 0.6 - tw.CAT.r, tw.NODES[n][0] + s + tw.CAT.r, tw.NODES[n][1] + s * 0.6 + tw.CAT.r])(n === 'door' ? 0 : 1.3),
      ]),
    ];

    const reservedAt = Object.fromEntries(Object.entries(tc.TOWN_PROP_RESERVED).filter(([, r]) => r.at));
    const placed = { ...tc.TOWN_PROPS, ...reservedAt };
    const solids = [];
    for (const [id, p] of Object.entries(placed)) {
      if (!p.foot || p.mount === 'wall' || p.mount === 'air') continue;
      if (p.gap) {
        const half = (p.foot[0] - p.gap) / 2, off = p.gap / 2 + half / 2;
        for (const s of [-1, 1]) solids.push([id, footBox({ ...p, at: [p.at[0] + s * off, p.at[1]], foot: [half, p.foot[1]] })]);
      } else solids.push([id, footBox(p)]);
    }
    for (const [id, d] of Object.entries(tc.TOWN_BASE)) solids.push([id, footBox(d)]);
    const hits = [];
    for (const [id, box] of solids) for (const [w, wb] of walkBoxes) if (overlap(box, wb)) hits.push(`${id} ↔ ${w}`);
    assert.deepEqual(hits, [], '보행 동선·휴식 지점과 소품/바닥 조각 겹침 0');

    const VW = 1280, VH = 720;
    const zoneW = (id) => Math.max(villageJson.tags[id][0], [...tw.ZONE_TAGS[id][0]].length * 20 + 34 + 22);
    const zoneRect = (id, cam) => {
      const q = tw.project(tw.ZONE_TAGS[id][1][0], tw.LABEL_Y, tw.ZONE_TAGS[id][1][1], cam, VW, VH), w = zoneW(id);
      return { l: q.x - w / 2, r: q.x + w / 2, t: q.y - 37, b: q.y + 9 };
    };
    for (const zoom of [1, 1.9]) {
      const cam = { cx: 0, cz: 0, zoom }, ids = Object.keys(tw.ZONE_TAGS), rects = ids.map((id) => zoneRect(id, cam));
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) assert.equal(bb.rectsHit(rects[i], rects[j]), false);
      }
      for (const [pid, p] of Object.entries(tc.TOWN_PROPS)) {
        const y0 = p.mount === 'wall' || p.mount === 'air' ? p.y : 0, [w, d] = p.foot || p.fit;
        const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), pts = [];
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          for (const y of [y0, y0 + p.h]) {
            pts.push(tw.project(p.at[0] + (u * w / 2) * c + (v * d / 2) * s, y, p.at[1] - (u * w / 2) * s + (v * d / 2) * c, cam, VW, VH));
          }
        }
        const pr = {
          l: Math.min(...pts.map((q) => q.x)) - 6,
          r: Math.max(...pts.map((q) => q.x)) + 6,
          t: Math.min(...pts.map((q) => q.y)) - 6,
          b: Math.max(...pts.map((q) => q.y)) + 6,
        };
        ids.forEach((tid, i) => assert.equal(bb.rectsHit(pr, rects[i]), false, `줌 ${zoom} 이름표(${tid})↔소품(${pid}) 겹침`));
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
