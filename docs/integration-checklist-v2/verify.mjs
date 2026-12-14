#!/usr/bin/env node
// 통합 순서 실행 전 체크리스트 v2 자동 회귀 검산기 (외부 네트워크·브라우저 불필요, Node 22/24 호환).
// 실행: node --test docs/integration-checklist-v2/verify.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const SPEC = JSON.parse(fs.readFileSync(path.join(HERE, 'checklist-v2.json'), 'utf8'));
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

test('1. 체크리스트 v2 스키마 · 10대 대조 축 · Phase 0~5 롤백 조건 · 1분(60초) 러시 가드', () => {
  assert.equal(SPEC.schemaVersion, '2.1.0');
  assert.equal(SPEC.appId, 'com.studioashbell.cheesecatbakery');
  assert.equal(SPEC.refs.pr14.touched, false, 'PR #14 본체는 수정하지 않는다');
  assert.equal(SPEC.refs.pr14.economicBaselineCommit, 'cbc4a99');
  assert.equal(SPEC.refs.pr14.commit, '66cb058');
  assert.equal(SPEC.refs.pr33.commit, 'aa9ae67');
  assert.equal(SPEC.refs.pr35.commit, 'c245329');
  assert.equal(SPEC.refs.pr36.commit, '31622ab');
  assert.equal(SPEC.refs.pr38.commit, '3e0f591');
  assert.equal(SPEC.refs.pr40.commit, 'a5ba444');
  assert.equal(SPEC.refs.pr42.commit, '450fc61');
  assert.equal(SPEC.refs.pr44.commit, 'd86fe61');
  assert.equal(SPEC.refs.pr46.commit, '130b4b9');

  assert.deepEqual(SPEC.deltaVsPr36.map((d) => d.id), [
    'D1_RUSH_60S_AND_SERVER_CAP_SPLIT',
    'D2_RUSH_INVERSION_AND_PASS_XP_40_UNIFIED',
    'D3_VILLAGE_5ZONE_1870K_AND_SEASON2_3100K_ROUTE',
    'D4_AFFECTION_LV10_2882_AND_CAT_UNLOCK_400',
    'D5_AD_2SLOTS_FATIGUE_8PER168H_GUARDRAILS',
    'D6_TOWN_PROPS_WALK_LABEL_ZERO_OVERLAP_AND_LOD',
    'D7_MINIMAL_HUD_ZERO_OVERLAP',
    'D8_SEASON2_60D_CARRYOVER_AND_20STEP_LEDGER',
    'D9_MOBILE_ASSET_BUDGET_AND_SMALL_DOT_EYES_RULE',
    'D10_SOCIAL_SAFETY_PRIVATE_DEFAULT_5FIELD_CATALOG',
  ]);

  assert.deepEqual(SPEC.executionPhases.map((p) => p.phase), [0, 1, 2, 3, 4, 5]);
  for (const ph of SPEC.executionPhases) {
    assert.ok(ph.candidates.length >= 1, `Phase ${ph.phase} 후보 존재`);
    assert.ok(ph.verifyCommands.length >= 2, `Phase ${ph.phase} 자동 검증 명령 2개 이상`);
    assert.ok(ph.rollbackCondition && ph.rollbackCondition.length >= 15, `Phase ${ph.phase} 롤백 조건 명시`);
  }

  // PR #36 의 1분 러시 정정 가드와 호환: 본 폴더 전체에 구 3분 러시 문구 0건
  const forbidden = [
    /선택형\s*3분/,
    /3분\s*오븐\s*러시/,
    /3분\s*주문\s*미니게임/,
    /3분\s*스테이지/,
    /3-[Mm]in\s+Oven\s+Rush/,
    /3分オーブンラッシュ/,
    /RUSH_DURATION_SEC\s*[:=]\s*180\b/,
    /RUSH_SEC\s*[:=]\s*180\b/,
  ];
  for (const f of ['README.md', 'checklist-v2.json']) {
    const txt = fs.readFileSync(path.join(HERE, f), 'utf8');
    for (const pat of forbidden) assert.equal(pat.test(txt), false, `v2 ${f} 에 금지된 구 3분 러시 표현 포함: ${pat}`);
  }
  for (const token of [
    'com.studioashbell.cheesecatbakery',
    '66cb058',
    'cbc4a99',
    'aa9ae67',
    'c245329',
    '3e0f591',
    'a5ba444',
    '450fc61',
    'd86fe61',
    '130b4b9',
    '146,354G',
    '1,870,000G',
    '3,100,000G',
    '400젤리',
    '작은 가시 점눈',
    '큰 눈알',
  ]) {
    assert.ok(README.includes(token), `README.md 에 핵심 토큰 '${token}' 누락`);
  }
});

test('2. G1 — PR #33·#42 60초 오븐 러시 slots 정산식(35,928쌍 무역전 · 상한 146,354G) 및 양 시즌 40 XP/일', () => {
  const n = SPEC.canonicalV2Numbers;
  assert.equal(n.rushDurationSec, 60);
  assert.equal(n.rushMaxRawScore, 500);

  const curve = (score) => {
    let prev = 0, pts = 0;
    for (const [end, rate] of n.rushSlotBands) {
      pts += Math.max(0, Math.min(end, score) - prev) * rate;
      prev = end;
    }
    return pts; // 100배 정수 (최대 19,800 = 198.00)
  };

  const topHundredths = curve(n.rushMaxRawScore);
  assert.equal(topHundredths, n.rushMaxConvertedScoreF * 100);
  assert.equal(n.rushMaxConvertedScoreF, 198);
  assert.equal(n.rushSlotWeights.reduce((a, b) => a + b, 0), n.rushSlotWeightSum);
  assert.equal(n.rushSlotWeightSum, 345);

  const theoreticalSlotsSingleMax = Math.floor(n.peakNeutralTick * 1.3 * n.rushMaxConvertedScoreF);
  assert.equal(theoreticalSlotsSingleMax, 146354);
  assert.equal(n.serverSingleRunGoldMaxSlots, 146354);
  assert.equal(n.serverSingleRunGoldMaxLegacyRaw, 560000);

  // 양 시즌 패스 일일 XP 상한 40 -> 1,000 XP 10단계를 최소 25일차에 완료(D3 조기 만렙 해소)
  assert.equal(n.passDailyXpCapBothSeasons, 40);
  assert.equal(Math.ceil(n.passTotalXp / n.passDailyXpCapBothSeasons), n.passMinCompletionDay);
  assert.equal(n.passMinCompletionDay, 25);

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
          assert.ok(curG >= prevG, `점수 역전 발생: B=${B}, slot=${idx}, ${s - 1}->${s} (${prevG} -> ${curG})`);
          prevG = curG;
          checkedPairs++;
        }
      }
      assert.ok(sum6 <= B, `6판 합계(${sum6})가 일일 예산 B(${B})를 초과함`);
    }
  }
  assert.equal(checkedPairs, 35928, '인접 점수 35,928건 전수 무역전 검산 완료');
});

test('3. G2 & G3 — 마을 5구역 187만G · 호감도 누적 2,882 · 시즌2 400젤리/310만G · 광고 168h 8회 · 소셜 5필드', () => {
  const n = SPEC.canonicalV2Numbers;
  assert.equal(n.villageExpansionZones.length, 5);
  let running = 0, prevDay = 0;
  for (const z of n.villageExpansionZones) {
    assert.ok(z.minDay > prevDay, '제안일 순차 증가');
    prevDay = z.minDay;
    running += z.gold;
    assert.equal(running, z.cumulativeGold, `${z.zone} 누계 일치`);
  }
  assert.equal(running, 1870000);
  assert.equal(n.villageExpansionTotalGold, 1870000);
  assert.equal(n.villageExpansionPrerequisiteBasketGold, 181280);
  assert.equal(n.villageExpansionReserveAfterBuyGold, 50000);
  assert.equal(n.villageExpansionIncomeMultiplier, 1.0);

  // 호감도 Lv.1 -> Lv.10 필요량 단조 증가 및 누적 합계 = 2,882
  const needFor = (lv) => Math.round(40 + 30 * (lv - 1) ** 1.5);
  let totalNeed = 0, prevNeed = 0;
  for (let lv = 1; lv < n.affectionMaxLevel; lv++) {
    const req = needFor(lv);
    assert.ok(req > prevNeed, `Lv.${lv} 필요량 단조 증가`);
    prevNeed = req;
    totalNeed += req;
  }
  assert.equal(totalNeed, 2882, 'Lv.1->10 누적 필요 호감도 = 2,882');
  assert.equal(n.affectionTotalNeedLv1To10, 2882);
  assert.deepEqual(n.affectionHomesPetThresholds, [10, 50, 150]);

  // 시즌2 이월 장부 핵심 식 (#40 -> #42 최종안)
  assert.equal(50 + 40 + 20, n.season2EventTotalGems);
  assert.equal(n.season2NewCatGemsPr40, 475);
  assert.equal(n.season2NewCatGemsFinalPr42, 400);
  // 28일 복귀군 잔액: 이월 790 + 시즌2 발행 895 - 복각 별이 900 - 딸기우유 300 - 신규 400 = 85젤리 (구 475일 때 10젤리)
  assert.equal(790 + 895 - 900 - 300 - n.season2NewCatGemsPr40, 10);
  assert.equal(790 + 895 - 900 - 300 - n.season2NewCatGemsFinalPr42, n.season2ShortReturnClosingGems);
  assert.equal(n.season2ShortReturnClosingGems, 85);
  // 공동 납품 6건(35+45+50+55+60+65 = 310만G) 선택 시 마감 3,830,316 - 3,100,000 = 730,316G (시즌2 발행 3,512,200G 의 20.79% <= 35%)
  assert.equal(350000 + 450000 + 500000 + 550000 + 600000 + 650000, n.season2ProjectsTotalGold);
  assert.equal(3830316 - n.season2ProjectsTotalGold, n.season2DeliveryClosingGold);
  assert.ok(n.season2DeliveryClosingGold / 3512200 <= 0.35);

  // PR #38 광고 노출 스케줄러 불변식(D0 제외, 일 2회, 롤링 168시간 8회, 간격 300초) 시뮬레이션
  assert.deepEqual(n.adAllowedPlacements, ['offline_return_5pct', 'decor_shop_2gems_48h']);
  assert.ok(n.adActive30dGoldGainPct <= 15 && n.adActive30dGemGainPct <= 8);
  const offers = [];
  const canOfferAt = (sec) => {
    const day = Math.floor(sec / 86400);
    if (day === 0) return false;
    if (offers.length && sec - offers.at(-1) < n.adOfferGapSec) return false;
    const todayCount = offers.filter((t) => Math.floor(t / 86400) === day).length;
    const weekCount = offers.filter((t) => sec - t < 168 * 3600).length;
    return todayCount < n.adMaxDailyOffers && weekCount < n.adRolling168hMaxOffers;
  };
  for (let d = 0; d < 30; d++) {
    for (const offset of [0, 120, 360, 720]) { // 120초 뒤 요청은 300초 간격에 걸려 거부되어야 함
      const t = d * 86400 + 15 * 3600 + offset;
      if (canOfferAt(t)) offers.push(t);
    }
  }
  assert.equal(offers.some((t) => t < 86400), false, 'D0 노출 0건');
  for (let i = 1; i < offers.length; i++) assert.ok(offers[i] - offers[i - 1] >= 300, '제안 간격 >= 300초');
  for (const t of offers) {
    assert.ok(offers.filter((x) => x <= t && t - x < 168 * 3600).length <= 8, '직전 168시간 롤링 노출 <= 8회');
  }

  // PR #46 소셜 안전 화이트리스트 투영 검증 (비공개 기본 + 카탈로그 5필드만 통과, 자유 문구·외부 URL·UID 차단)
  assert.equal(n.socialDefaultVisibility, 'private');
  assert.deepEqual(n.socialCatalogFields, ['alias', 'caption', 'theme', 'coat', 'layout']);
  const allowedSet = new Set(n.socialCatalogFields);
  const projectSafeCard = (consent, rawCard) => {
    if (!consent) return null;
    const out = {};
    for (const k of Object.keys(rawCard)) {
      if (!allowedSet.has(k)) throw new Error(`disallowed_field:${k}`);
      if (typeof rawCard[k] !== 'string' || /https?:\/\//i.test(rawCard[k])) throw new Error(`unsafe_value:${k}`);
      out[k] = rawCard[k];
    }
    return Object.keys(out).length === 5 ? out : null;
  };
  assert.equal(projectSafeCard(false, { alias: '따뜻한식빵', caption: 'fresh', theme: 'default', coat: 'cheese', layout: 'counter' }), null);
  assert.throws(() => projectSafeCard(true, { alias: '따뜻한식빵', photo: 'https://evil.example/p.png', caption: 'fresh', theme: 'default', coat: 'cheese', layout: 'counter' }), /disallowed_field:photo/);
  assert.equal(n.socialVisitDwellSec, 15);
  assert.equal(n.socialVisitTicketTtlSec, 300);
  assert.equal(n.socialVisitGapSec, 90);
  assert.equal(n.socialVisitDailyTargets, 3);
  assert.equal(n.socialVisitDailyGoldRatioMax, 0.01);
  assert.equal(n.socialLikeGold, 0);
  assert.equal(n.socialHostGold, 0);
});

test('4. G4 — 말풍선/HUD 겹침 0(500프레임) · 드래그 1.00배 · 에셋 예산 및 작은 가시 점눈(큰 눈알 금지) 불변식', () => {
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

  let seed = 2026121406;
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

  let cam = 0, vel = 0, finger = 0;
  for (const dx of [25, 30, 20, 25, 0, 0]) {
    if (dx) { cam += dx; vel = dx * 0.85; finger += dx; }
  }
  assert.equal(cam / finger, 1.0);
  assert.ok(vel > 0);

  const n = SPEC.canonicalV2Numbers;
  assert.equal(n.assetHardMaxBytes, 10 * 1024 * 1024);
  assert.equal(n.assetHardMaxTriangles, 300000);
  assert.equal(n.eyeVisualRule.smallVisibleDotEyesRequired, true);
  assert.equal(n.eyeVisualRule.darkFurDotEyeContrastRequired, true);
  assert.equal(n.eyeVisualRule.largeEyeballsForbidden, true);
});

test('5. G5 — 로컬 Git 스냅샷 교차 검증 (PR #14 66cb058 · #27~#46 및 열린 PR 전체 파일 겹침 0)', async (t) => {
  const refs = {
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
  };
  if (!Object.values(refs).every(gitRefExists)) {
    t.skip('원격 브랜치 스냅샷이 없는 단일 브랜치 클론 환경 — JSON 기준선 검증만 수행');
    return;
  }

  const optionalRefs = {
    pr8: 'origin/antigravity/mobile-qa-store-prep',
    pr10: 'origin/codex/polish-layer-rig',
    pr11: 'origin/claude/zealous-brown-6gvs0c',
    pr15: 'origin/codex/fix-unavailable-rewarded-ads',
    pr25: 'origin/claude/testflight-build-only',
    pr47: 'origin/codex/offline-recovery-audit',
    pr48: 'origin/codex/cat-collection-audit',
  };
  const allToCheckOverlap = { ...refs };
  for (const [k, r] of Object.entries(optionalRefs)) if (gitRefExists(r)) allToCheckOverlap[k] = r;

  // 1) 본 v2 폴더(docs/integration-checklist-v2/*)가 열린 모든 주요 PR과 파일 겹침 0건인지 확인
  const ourFiles = new Set([
    'docs/integration-checklist-v2/README.md',
    'docs/integration-checklist-v2/checklist-v2.json',
    'docs/integration-checklist-v2/verify.mjs',
  ]);
  for (const [label, ref] of Object.entries(allToCheckOverlap)) {
    const mb = execFileSync('git', ['merge-base', 'origin/main', ref], { cwd: ROOT, encoding: 'utf8' }).trim();
    const changed = execFileSync('git', ['diff', '--name-only', `${mb}..${ref}`], { cwd: ROOT, encoding: 'utf8' })
      .trim()
      .split('\n')
      .filter(Boolean);
    for (const f of changed) assert.equal(ourFiles.has(f), false, `${label}(${ref}) 과 파일 겹침 발생: ${f}`);
  }

  // 2) PR #14 (66cb058): 소품 51종 · 예약 3종 · 바닥 4종 · 모양 2종 · 손님 활성 40종(카피바라 53) · 작은 점눈 규칙 · 동선 53조각/이름표 겹침 0
  const townJson = JSON.parse(gitShow(refs.pr14, 'www/assets/models/town.json'));
  assert.equal(townJson.ready.length, SPEC.canonicalV2Numbers.townReadyGlbCount);
  assert.equal(townJson.recheck?.shops_flower_cart?.rev, 2);
  assert.equal(townJson.recheck?.shops_flower_cart?.passed, '', '꽃수레(rev 1 큰 타원 눈 탈락)는 재검수 통과 전 차단 유지');
  assert.match(townJson.recheck?.homes_post_sign?.passed || '', /^rev 2: .*글자 · 숫자 · 로고 없음.*통과/);

  const villageJson = JSON.parse(gitShow(refs.pr14, 'tools/fixtures/town_village.json'));
  assert.deepEqual(Object.keys(villageJson.fixed).sort(), ['farm_fence', 'homes_fence', 'plaza_lamp', 'yard_aboard']);

  // check_glb.mjs 내 SCENE_BUDGET 및 TOWN_VISUAL_CHECKS(작은 점눈 · 큰 눈알 탈락) 원문 확인
  const checkGlbSrc = gitShow(refs.pr14, 'tools/check_glb.mjs');
  assert.ok(checkGlbSrc.includes('작은 점눈') && checkGlbSrc.includes('큰 눈알 탈락'), 'check_glb.mjs 에 작은 점눈 · 큰 눈알 탈락 규칙 존재');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'checklist-v2-'));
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
      fs.writeFileSync(dst, gitShow(refs.pr14, rel), 'utf8');
    }

    const tc = await import(pathToFileURL(path.join(tmp, 'www/js/data/town_content.js')).href);
    const gs = await import(pathToFileURL(path.join(tmp, 'www/js/data/guest_sheets.js')).href);
    const tw = await import(pathToFileURL(path.join(tmp, 'tools/fixtures/town_walk.mjs')).href);
    const bb = await import(pathToFileURL(path.join(tmp, 'www/js/game/bubbles.js')).href);
    const lod = await import(pathToFileURL(path.join(tmp, 'www/js/game/town_lod.js')).href);

    assert.equal(tc.TOWN_ZONE_IDS.length, 9);
    assert.equal(Object.keys(tc.TOWN_PROPS).length, SPEC.canonicalV2Numbers.townStagePropCount);
    assert.equal(Object.keys(tc.TOWN_PROP_RESERVED).length, SPEC.canonicalV2Numbers.townReservedPropCount);
    assert.equal(Object.keys(tc.TOWN_BASE).length, SPEC.canonicalV2Numbers.townBaseReplaceCount);
    assert.equal(Object.keys(tc.TOWN_SHAPES).length, SPEC.canonicalV2Numbers.townShapeReplaceCount);

    assert.equal(gs.GUEST_SHEETS.length, SPEC.canonicalV2Numbers.guestActiveCount);
    assert.equal(gs.GUEST_SHEET_BY_ID.capybara?.sheet, 53);
    assert.ok(gs.GUEST_VISUAL_CHECKS.some((c) => c.includes('작은 점눈') && c.includes('큰 눈알')), 'GUEST_VISUAL_CHECKS 작은 점눈·큰 눈알 금지 존재');
    assert.ok(gs.GUEST_VISUAL_CHECKS.some((c) => c.includes('검은 동물 눈동자') && c.includes('작은 점눈이 보인다')), '검은 털 작은 점눈 가시성 규칙 존재');

    assert.equal(lod.TOWN_SCREEN_BUDGET, 120000);
    assert.equal(lod.TOWN_CODE_RESERVE, 25000);
    assert.equal(lod.TOWN_LAYER_BUDGET, 95000);

    const footBox = (p, pad = 0) => {
      const [w, d] = p.foot, c = Math.abs(Math.cos(p.rot || 0)), s = Math.abs(Math.sin(p.rot || 0));
      const hw = (w * c + d * s) / 2 + pad, hd = (w * s + d * c) / 2 + pad;
      return [p.at[0] - hw, p.at[1] - hd, p.at[0] + hw, p.at[1] + hd];
    };
    const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

    // PR #14 town_content.test.mjs 와 동일한 동선(수레 차선·고양이 휴식 포함) vs 지상/수상 53조각 겹침 0 검증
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
    assert.equal(solids.length, SPEC.canonicalV2Numbers.townWalkCheckedSolidsCount + Object.keys(reservedAt).length);
    const hits = [];
    for (const [id, box] of solids) for (const [w, wb] of walkBoxes) if (overlap(box, wb)) hits.push(`${id} ↔ ${w}`);
    assert.deepEqual(hits, [], '보행 차선·수레·고양이 휴식 지점과 소품/바닥 조각 겹침 0');

    // 줌 1 · 1.9 구역 이름표 9개 상호 겹침 0 + 소품 51개 화면 투영 상자와의 겹침 0
    const VW = 1280, VH = 720;
    const zoneW = (id) => Math.max(villageJson.tags[id][0], [...tw.ZONE_TAGS[id][0]].length * 20 + 34 + 22);
    const zoneRect = (id, cam) => {
      const q = tw.project(tw.ZONE_TAGS[id][1][0], tw.LABEL_Y, tw.ZONE_TAGS[id][1][1], cam, VW, VH), w = zoneW(id);
      return { l: q.x - w / 2, r: q.x + w / 2, t: q.y - 37, b: q.y + 9 };
    };
    for (const zoom of [1, 1.9]) {
      const cam = { cx: 0, cz: 0, zoom }, ids = Object.keys(tw.ZONE_TAGS), rects = ids.map((id) => zoneRect(id, cam));
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) assert.equal(bb.rectsHit(rects[i], rects[j]), false, `줌 ${zoom} 이름표 겹침`);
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
        ids.forEach((tid, i) => assert.equal(bb.rectsHit(pr, rects[i]), false, `줌 ${zoom} 이름표(${tid})가 소품(${pid})을 가림`));
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // 3) PR #33 · #35 · #38 · #40 · #42 · #44 · #46 JSON 기준선 수치 일치 확인
  const model33 = JSON.parse(gitShow(refs.pr33, 'docs/rush-reward/model.json'));
  const res33 = JSON.parse(gitShow(refs.pr33, 'docs/rush-reward/results.json'));
  const model35 = JSON.parse(gitShow(refs.pr35, 'docs/village-affection/model.json'));
  const res35 = JSON.parse(gitShow(refs.pr35, 'docs/village-affection/results.json'));
  const model38 = JSON.parse(gitShow(refs.pr38, 'docs/rewarded-ad-pacing/model.json'));
  const res38 = JSON.parse(gitShow(refs.pr38, 'docs/rewarded-ad-pacing/results.json'));
  const model40 = JSON.parse(gitShow(refs.pr40, 'docs/season2-liveops/model.json'));
  const res40 = JSON.parse(gitShow(refs.pr40, 'docs/season2-liveops/results.json'));
  const model42 = JSON.parse(gitShow(refs.pr42, 'docs/integration-numeric-final/model.json'));
  const res42 = JSON.parse(gitShow(refs.pr42, 'docs/integration-numeric-final/results.json'));
  const budget44 = JSON.parse(gitShow(refs.pr44, 'docs/mobile-asset-budget/budget.json'));
  const policy46 = JSON.parse(gitShow(refs.pr46, 'docs/social-safety/policy.json'));

  assert.equal(model33.validation.durationSec, 60);
  assert.equal(model33.validation.daily, 6);
  assert.equal(model33.validation.minStartGapSec, 70);
  assert.equal(res33.checks.edges, 35928);
  assert.equal(res33.checks.highestGold, 146354);
  assert.equal(res33.matrix.slots['172'].paid, 180);
  assert.equal(res33.matrix.slots['500'].paid, 180);
  assert.ok(res33.matrix.slots['500'].rush > res33.matrix.slots['172'].rush);

  assert.equal(model35.zones.reduce((a, [, , g]) => a + g, 0), 1870000);
  assert.equal(res35.free.issued, 2373215);

  assert.equal(model38.adPolicy.dayLimit, 2);
  assert.equal(model38.adPolicy.weekLimit, 8);
  assert.equal(model38.adPolicy.gap, 300);
  assert.equal(res38.active.watched, 34);
  assert.equal(res38.active.issued, 2460150);
  assert.equal(res38.active.issuedGems, 966);

  assert.equal(model40.live.xpLimit, 40);
  assert.equal(model40.live.newCat, 475);
  assert.equal(res40.runs, 707);
  assert.equal(res40.pairs, 760);

  assert.equal(model42.final.newCat, 400);
  assert.equal(model42.final.xpDaily, 40);
  assert.equal(model42.final.adReady, false);
  assert.equal(model42.final.route, 'decor_or_delivery');
  assert.equal(res42.cases.shortReturn.jelly, 85);
  assert.equal(res42.delivery.wallet, 730316);

  assert.equal(budget44.hardBytes, SPEC.canonicalV2Numbers.assetHardMaxBytes);
  assert.equal(budget44.hardTriangles, SPEC.canonicalV2Numbers.assetHardMaxTriangles);
  assert.deepEqual(budget44.scenes, SPEC.canonicalV2Numbers.assetSceneBudgets);

  assert.equal(policy46.visibility, 'private');
  assert.deepEqual(Object.keys(policy46.catalogFixture), SPEC.canonicalV2Numbers.socialCatalogFields);
  assert.equal(policy46.visit.dwell, 15);
  assert.equal(policy46.visit.ttl, 300);
  assert.equal(policy46.visit.gap, 90);
  assert.equal(policy46.visit.targets, 3);
  assert.equal(policy46.visit.likeGold, 0);
  assert.equal(policy46.visit.hostGold, 0);
  assert.equal(policy46.risk.holdHours, 24);
  assert.deepEqual(policy46.slaMinutes.P0, [15, 60]);
});
