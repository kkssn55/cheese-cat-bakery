#!/usr/bin/env node
// PR #14 통합/검증 준비 자동 회귀 테스트 (외부 네트워크 불필요, Node 22/24 호환).
// 검증 범위:
//  1) 오븐 러시 1분(60초) 상수 · 최고 골드 검산(369,582 / 상한 560,000) · 문서/코드 3분 러시 오표기 0건
//  2) PR #14 vs PR #27·#29·#31 5대 충돌 대조표(러시 1분·보상 제한·해금 경제·선택형 광고·소셜 방문) 수리 불변식
//  3) 말풍선 겹침 0 회귀 시뮬레이션 (글꼴 무관 폭 · 고정 탭 말풍선 3종 보호 · 500프레임 쌍별 겹침 0)
//  4) 탑뷰 마을 동선 · 도로 · 소품 겹침 0 및 드래그 중 관성 미가산(추종 비율 1.00배) 회귀 검증
//  5) HUD 최소 구성(상시 클러스터 <= 3, UNLOCK_AT 초기 잠금 6종, 유휴 6초 페이드, 강제 광고 0) 검증
//  6) 로컬 Git에 PR #14/#27/#29/#31 원격 브랜치가 있을 때 실제 소스/JSON 스냅샷 교차 대조
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const SPEC = JSON.parse(fs.readFileSync(path.join(HERE, 'reconciliation.json'), 'utf8'));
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

test('1. 오븐 러시 1분(60초) 확정 규격 · 최고 골드 수식 · 활성 문서/코드 3분 오표기 0건', () => {
  const rush = SPEC.confirmedDirection.ovenRush;
  const errata = SPEC.rush60sErrata.canonical;

  assert.equal(rush.durationSec, 60, '오븐 러시는 60초(1분)여야 한다');
  assert.equal(rush.durationMin, 1, '오븐 러시 분 표기는 1분이어야 한다');
  assert.equal(rush.energyCost, 5);
  assert.equal(rush.energyCap, 30);
  assert.equal(rush.energyRegenSec, 180, '행동력 자연 회복(3분당 1)은 180초 유지');
  assert.equal(rush.maxScore, 500);
  assert.equal(errata.RUSH_SEC, 60);
  assert.equal(errata.RUSH_MIN, 1);

  // 최고 비이벤트 틱 검산: 가게 5, 설비 합 60, 메뉴 6, 최고 가구 합 +0.96, 청결 100, 고양이 Lv10·기분70+, 직원 3종 Lv10 + 알바 5종
  const levelMult = (1 + 0.5 * (5 - 1)) * (1 + 0.12 * (60 - 4)) * (1 + 0.15 * (6 - 1)); // 3 * 7.72 * 1.75
  const decorMult = 1 + 0.96;
  const cleanMult = 1.0;
  const catMult = (1 + 0.05 * (10 - 1)) * 1.1; // 1.45 * 1.1 = 1.595
  const staffSum = (0.2 + 0.25 + 0.3) * (1 + 0.25 * (10 - 1)); // 0.75 * 3.25 = 2.4375
  const helperSum = 0.15 + 0.2 + 0.1 + 0.25 + 0.35; // 1.05
  const crewMult = 1 + staffSum + helperSum; // 4.4875
  const peakTick = levelMult * decorMult * cleanMult * catMult * crewMult;

  assert.ok(Math.abs(peakTick - errata.RUSH_PEAK_NON_EVENT_TICK) < 1e-4, `최고 틱 불일치: ${peakTick}`);
  const peakRushGold = Math.round(errata.RUSH_MAX * peakTick * rush.brunchMultiplier);
  assert.equal(peakRushGold, 369582, '60초·500점·브런치 1.3배 최고 단판 골드는 369,582');
  const margin15x = Math.ceil(peakRushGold * 1.5);
  assert.equal(margin15x, 554373);
  assert.ok(errata.RUSH_SERVER_GOLD_MAX_RECOMMENDED >= margin15x && errata.RUSH_SERVER_GOLD_MAX_RECOMMENDED === 560000);

  // 활성 문서/코드에 3분 러시 표현이 0건인지 검사 (정정 대조 문서 자체는 예외)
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
  const exempt = new Set([
    'docs/scripts/verify-mobile-setup.py',
    'docs/pr14-integration-prep/README.md',
    'docs/pr14-integration-prep/reconciliation.json',
    'docs/pr14-integration-prep/verify.mjs',
  ]);
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = path.relative(ROOT, full).replace(/\\/g, '/');
      if (rel.startsWith('www/vendor/') || rel.includes('node_modules')) continue;
      if (ent.isDirectory()) walk(full);
      else if (/\.(md|js|mjs|json|py|html|css)$/.test(ent.name) && !exempt.has(rel)) {
        const txt = fs.readFileSync(full, 'utf8');
        for (const pat of forbidden) assert.equal(pat.test(txt), false, `${rel} 에 금지된 3분 러시 표기 잔존: ${pat}`);
      }
    }
  };
  for (const sub of ['docs', 'www', 'tools', 'firebase']) walk(path.join(ROOT, sub));
});

test('2. PR #14 vs PR #27·#29·#31 5대 충돌 대조표 · 보상 역전 · 해금 · 광고 · 소셜 수리 검증', () => {
  const ids = SPEC.conflictMatrix.map((c) => c.id);
  assert.deepEqual(ids, [
    'C1_RUSH_60S_AND_GOAL6',
    'C2_RUSH_REWARD_CAP_AND_INVERSION',
    'C3_UNLOCK_ECONOMY_D30_AND_SEASON1',
    'C4_OPTIONAL_REWARDED_ADS',
    'C5_SOCIAL_VISIT_TOWN_SHOWCASE',
  ]);
  assert.equal(SPEC.refs.pr14.touched, false, 'PR #14 브랜치는 직접 수정하지 않아야 한다');
  assert.equal(SPEC.integrationOrder[0].mergeAllowedByAgent, false, '에이전트 자동 병합 금지');

  // C2: PR #29 고득점 보상 역전 확인 (0.25M 하드 캡 + 연습 강등 시 500점군이 172점군보다 불리)
  const inv = SPEC.conflictMatrix[1].auditFindings.values.pr29HighScoreInversion;
  assert.ok(inv.maximumCap500.rewardedRuns < inv.brunchCap172.rewardedRuns, '500점 보상 판수(59) < 172점 보상 판수(146)');
  assert.ok(inv.maximumCap500.totalIssuedGold < inv.brunchCap172.totalIssuedGold, '500점 총 발행 골드 < 172점 총 발행 골드 역전 확인');

  // C3: 무과금·무러시 별이(900젤리) 해금 원장 & 패스 +20% 중첩 시 goldBurst 초과 확인
  const eco = SPEC.conflictMatrix[2];
  const baseGems = eco.pr14Implementation.values.freeNoRush30dGemsWithoutAlbum; // 830
  const albumSum = eco.auditFindings.values.albumEventProposal.milestones.reduce((s, [, g]) => s + g, 0); // 110
  assert.equal(baseGems, 830);
  assert.equal(albumSum, 110);
  assert.ok(baseGems < 900 && baseGems + albumSum === 940 && baseGems + albumSum >= 900, '앨범 110젤리 추가 시 별이(900) 달성');
  const burstWithPass20 = Math.floor(3140156 * 1.2) + 369582;
  assert.equal(burstWithPass20, 4137769);
  assert.ok(burstWithPass20 > eco.pr14Implementation.values.detectGoldBurst, '패스 +20% 중첩 시 현 goldBurst(4,000,000) 초과');

  // C4 & C5: 선택형 보상광고 · 소셜 방문 · 주간 전시 경제 경계 확인
  const ads = SPEC.conflictMatrix[3].auditFindings.values;
  assert.equal(ads.nativeUnlinkedReturn, false);
  assert.equal(ads.globalMaxDaily, 2);
  assert.equal(ads.globalCooldownSec, 180);
  assert.equal(ads.slots.energy.enabled, false, '행동력 광고는 러시 비중 확대 방지를 위해 기본 비활성');
  assert.ok(ads.audited30dMaxGapAcross11Pairs.maxGoldDeltaPct <= ads.audited30dMaxGapAcross11Pairs.guardBounds.goldPct);
  assert.ok(ads.audited30dMaxGapAcross11Pairs.maxGemDeltaPct <= ads.audited30dMaxGapAcross11Pairs.guardBounds.gemPct);

  const soc = SPEC.conflictMatrix[4].auditFindings.values;
  assert.equal(soc.likeGold, 0, '좋아요는 표시 전용(골드 0)으로 방문 선물과 분리');
  assert.equal(soc.visitGift.minDwellSec, 15, '탑뷰 마을 진입 후 전경 체류 15초 조건');
  assert.equal(soc.visitGift.dailyTargets, 3);
  assert.equal(soc.visitGift.npcSelfHiddenDeletedGold, 0);
  for (const tier of soc.weeklyShowcase.rewards) {
    assert.equal(tier.gold, 0);
    assert.equal(tier.gems, 0);
    assert.equal(tier.multiplier, 0);
  }

  // README 문서와 JSON 핵심 수치 일치 확인
  for (const token of ['com.studioashbell.cheesecatbakery', '369,582', '560,000', '940', '4,137,769', '+6.54%', '15초']) {
    assert.ok(README.includes(token), `README.md 에 핵심 수치 '${token}' 누락`);
  }
});

test('3. 말풍선 겹침 0 회귀 시뮬레이션 (고정 탭 말풍선 보호 · 중요도/선착순 · 500프레임 겹침 0)', () => {
  const cfg = SPEC.regressionSuite.invariants.speechBubbleZeroOverlap;
  const wideWidth = (s) => [...String(s)].length * cfg.fontPx + cfg.padPx;
  const bubbleRect = (x, top, w, screenW = cfg.screenWidth) => {
    const px = Math.max(w / 2 + cfg.edgeMarginPx, Math.min(screenW - w / 2 - cfg.edgeMarginPx, x));
    return { px, l: px - w / 2, r: px + w / 2, t: top - cfg.gapPx - cfg.heightPx, b: top - cfg.gapPx };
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

  // 결정적 PRNG로 500프레임 밀집 상황(고정 탭 말풍선 3개 + 대사 후보 12개) 검증
  let seed = 20261214;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000);
  const samples = ['고소해요!', '빵 냄새 최고~', '오늘도 따뜻한 치즈냥 베이커리!', '골골골 ♥', '갓 구운 크루아상 하나요'];

  for (let frame = 0; frame < 500; frame++) {
    const fixed = [
      bubbleRect(320, 560, wideWidth('선물 🎁')),
      bubbleRect(410, 560, wideWidth('같이 놀자!')),
      bubbleRect(980, 490, wideWidth('초대 전단지')),
    ];
    const candidates = Array.from({ length: 12 }, (_, idx) => {
      const text = samples[(frame + idx) % samples.length];
      return {
        id: idx,
        p: idx % 4 === 0 ? 1 : 0,
        at: frame * 20 + Math.floor(rnd() * 15),
        rect: bubbleRect(20 + rnd() * 1240, 260 + Math.floor(rnd() * 6) * 52, wideWidth(text)),
      };
    });
    const shown = placeBubbles(candidates, fixed);
    for (let i = 0; i < shown.length; i++) {
      const a = shown[i].rect;
      assert.ok(a.l >= cfg.edgeMarginPx - 1e-9 && a.r <= cfg.screenWidth - cfg.edgeMarginPx + 1e-9, '화면 좌우 클램프 유지');
      for (const f of fixed) assert.equal(rectsHit(a, f), false, '고정 탭 말풍선 침범 0건');
      for (let j = i + 1; j < shown.length; j++) {
        assert.equal(rectsHit(a, shown[j].rect), false, `프레임 ${frame} 에서 말풍선 겹침 발생`);
      }
    }
  }
});

test('4. 탑뷰 마을 드래그 1:1 추종(관성 중복 가산 방지) 및 HUD 최소 구성 불변식', () => {
  // 드래그 중 관성 가산 버그(1.35~1.75배) vs 수정 후(1.00배) 수치 회귀 모델
  function simulateTownDrag({ skipInertiaWhileDragging }) {
    let camX = 0, velX = 0, dragging = true;
    const steps = [18, 22, 20, 25, 15, 0, 0, 0]; // 손가락이 100단위 이동 후 누른 채 3프레임 정지
    let fingerTotal = 0;
    for (const dx of steps) {
      if (dx !== 0) {
        camX += dx;
        velX = dx * 0.85;
        fingerTotal += dx;
      }
      // 프레임 루프
      if (!skipInertiaWhileDragging || !dragging) {
        camX += velX;
        velX *= 0.88;
      }
    }
    dragging = false;
    return camX / fingerTotal;
  }

  const buggyRatio = simulateTownDrag({ skipInertiaWhileDragging: false });
  const fixedRatio = simulateTownDrag({ skipInertiaWhileDragging: true });
  assert.ok(buggyRatio > 1.35, `수정 전에는 드래그 중 관성이 더해져 과이동(${buggyRatio.toFixed(2)}배)`);
  assert.equal(fixedRatio, 1.0, '드래그 중 관성 건너뛰기 적용 시 정확히 1.00배 추종');

  // HUD 최소 구성 검증
  const hud = SPEC.regressionSuite.invariants.minimalHud;
  assert.ok(hud.maxPersistentTopLevelClusters <= 3);
  assert.equal(hud.persistentClusters.length, 3);
  assert.equal(hud.idleFadeAfterMs, 6000);
  assert.equal(hud.maxSimultaneousToasts, 3);
  assert.equal(hud.forcedAdBannersOrPopups, 0);
  assert.deepEqual(hud.initialLockedMenuKeys, { shop: 5, events: 6, mini: 8, social: 8, expand: 8, helpers: 8 });
});

import os from 'node:os';
import { pathToFileURL } from 'node:url';

test('5. 로컬 Git 스냅샷 교차 검증 (PR #14 · #27 · #29 · #31 존재 시 실코드/실수치 대조)', async (t) => {
  const refs = {
    pr14: 'origin/claude/semi-auto-core',
    pr27: 'origin/codex/pacing-d30',
    pr29: 'origin/codex/season1-economy',
    pr31: 'origin/codex/reward-social-audit',
  };
  if (!Object.values(refs).every(gitRefExists)) {
    t.skip('원격 브랜치 스냅샷이 없는 단일 브랜치 클론 환경 — JSON 기준선 검증만 수행');
    return;
  }

  // 1) PR #14 core/rush.js & ui.js 최소 HUD 확인
  const rushJs = gitShow(refs.pr14, 'www/js/core/rush.js');
  assert.match(rushJs, /export const RUSH_SEC = 60;/);
  assert.match(rushJs, /export const RUSH_MAX = 500;/);
  assert.doesNotMatch(rushJs, /export const RUSH_SEC = 180;/);

  const uiJs = gitShow(refs.pr14, 'www/js/ui/ui.js');
  assert.match(uiJs, /const TOAST_MAX = 3;/);
  assert.match(uiJs, /class:\s*'hud-left'/);
  assert.match(uiJs, /class:\s*'hud-right'/);
  assert.match(uiJs, /id:\s*'btn-menu'/);
  assert.match(uiJs, /id:\s*'hud-menu',\s*hidden:\s*true/);
  assert.match(uiJs, /id:\s*'goal'/);

  // 임시 폴더에 PR #14 순수 모듈을 풀어서 상대 import 그대로 실제 ESM 검증
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pr14-verify-'));
  try {
    const files = [
      'www/js/data/breads.js',
      'www/js/data/decor.js',
      'www/js/data/goals.js',
      'www/js/data/town_content.js',
      'www/js/game/bubbles.js',
      'tools/fixtures/town_walk.mjs',
    ];
    for (const rel of files) {
      const dst = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, gitShow(refs.pr14, rel), 'utf8');
    }

    const tc = await import(pathToFileURL(path.join(tmp, 'www/js/data/town_content.js')).href);
    const tw = await import(pathToFileURL(path.join(tmp, 'tools/fixtures/town_walk.mjs')).href);
    const bb = await import(pathToFileURL(path.join(tmp, 'www/js/game/bubbles.js')).href);

    // PR #14 실 bubbles.js 모듈 검증 (고정 탭 말풍선 보호 + 쌍별 겹침 0)
    const fixed = [bb.bubbleRect(340, 560, bb.wideWidth('선물'), 1280)];
    const placed = bb.placeBubbles([
      { id: 'hitFixed', p: 1, at: 1, rect: bb.bubbleRect(345, 560, bb.wideWidth('겹치는 말'), 1280) },
      { id: 'guestA', p: 0, at: 2, rect: bb.bubbleRect(700, 420, bb.wideWidth('고소해요!'), 1280) },
      { id: 'guestB', p: 0, at: 3, rect: bb.bubbleRect(720, 420, bb.wideWidth('맛있겠다~'), 1280) },
    ], fixed);
    assert.deepEqual(placed.map((x) => x.id), ['guestA'], '고정 탭 말풍선 침범 후보와 후순위 겹침 후보 모두 숨김');

    // PR #14 실 town_content.js + town_walk.mjs 동선 겹침 0 검증 (구역 9곳 · 소품 30종 · 바닥 교체 3종)
    assert.equal(tc.TOWN_ZONE_IDS.length, 9, '탑뷰 마을 구역 9곳');
    assert.equal(Object.keys(tc.TOWN_PROPS).length, 30, '마을 단계 소품 30종');

    const footBox = (p, pad = 0) => {
      const [w, d] = p.foot, c = Math.abs(Math.cos(p.rot || 0)), s = Math.abs(Math.sin(p.rot || 0));
      const hw = (w * c + d * s) / 2 + pad, hd = (w * s + d * c) / 2 + pad;
      return [p.at[0] - hw, p.at[1] - hd, p.at[0] + hw, p.at[1] + hd];
    };
    const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

    const ground = Object.entries(tc.TOWN_PROPS).filter(([, p]) => p.mount === 'ground' || p.mount === 'water');
    const roadEW = [-99, 3 - 2, 99, 3 + 2], roadS = [3 - 2, 3, 3 + 2, 99];
    for (let i = 0; i < ground.length; i++) {
      const [id, p] = ground[i], b = footBox(p);
      assert.equal(overlap(b, roadEW), false, `${id} 동서 큰길 침범 0`);
      assert.equal(overlap(b, roadS), false, `${id} 남쪽 길 침범 0`);
      for (let j = i + 1; j < ground.length; j++) {
        const [id2, p2] = ground[j];
        if (p.zone === p2.zone) assert.equal(overlap(footBox(p, 0.15), footBox(p2, 0.15)), false, `${id}·${id2} 소품 겹침 0`);
      }
    }

    const band = tw.LANE_MAX + tw.BODY_R;
    const deg = (n) => tw.ROADS.filter((r) => r.includes(n)).length;
    const walkBoxes = [
      ...tw.ROADS.map(([a, b]) => {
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
    ];
    const solids = [];
    for (const [id, p] of Object.entries(tc.TOWN_PROPS)) {
      if (!p.foot || p.mount === 'wall' || p.mount === 'air' || p.walkThrough) continue;
      if (p.gap) {
        const half = (p.foot[0] - p.gap) / 2, off = p.gap / 2 + half / 2;
        for (const s of [-1, 1]) solids.push([id, footBox({ ...p, at: [p.at[0] + s * off, p.at[1]], foot: [half, p.foot[1]] })]);
      } else solids.push([id, footBox(p)]);
    }
    for (const [id, d] of Object.entries(tc.TOWN_BASE)) solids.push([id, footBox(d)]);
    const hits = [];
    for (const [id, box] of solids) for (const [w, wb] of walkBoxes) if (overlap(box, wb)) hits.push(`${id} ↔ ${w}`);
    assert.deepEqual(hits, [], '탑뷰 마을 보행 동선 침범 0건');
    assert.equal(solids.length, 29, '지상/수상 소품 26조각 + 바닥 교체 3종 전체 동선 대조');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // 2) PR #27 · #29 · #31 JSON 기준선 일치 확인
  const pacing27 = JSON.parse(gitShow(refs.pr27, 'docs/pacing-d30/pacing.json'));
  const results29 = JSON.parse(gitShow(refs.pr29, 'docs/season1-economy/results.json'));
  const policy31 = JSON.parse(gitShow(refs.pr31, 'docs/reward-social/policy.json'));

  assert.equal(pacing27.core.rushSec, 60);
  assert.equal(pacing27.peak.candidateLimit, 560000);
  assert.deepEqual(results29.free.issued, [1787011, 940, 240]);
  assert.equal(results29.brunchCap.full, 146);
  assert.equal(results29.maximumCap.full, 59);
  assert.equal(policy31.ads.maxDaily, 2);
  assert.equal(policy31.ads.globalCooldownSec, 180);
  assert.equal(policy31.social.minDwellSec, 15);
  assert.equal(policy31.social.likeGold, 0);
});
