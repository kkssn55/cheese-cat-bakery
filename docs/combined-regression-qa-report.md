# 통합 회귀 QA 실측 보고서 & 최신 PR 병합 순서 가이드 (2026-12-13 21:45 KST)

> **문서 성격**: `치즈냥 베이커리` (`com.studioashbell.cheesecatbakery`, iOS/Android 가로형 네이티브 앱 — 반자동 8초/1코인 경영·꾸미기 + 선택형 1분 오븐 러시 미니게임)의 열린 PR(`#14` + `#16` + `#17`)을 격리 워크트리에서 실제 합산해 전체 15종 테스트를 재실행한 실측 결과와, 최신 열린 PR 8건 · 이슈 6건 기준의 병합 순서 가이드입니다.
>
> **금지 준수**: 실제 PR 병합/닫기, 스토어 제출, 결제, Kling/ElevenLabs 신규 생성, 가짜 키 입력 없음.

---

## 1. 격리 합산 트리 (`PR #14 + PR #16 + PR #17`) 구성 및 충돌 실측

- **기준 조합**: `origin/claude/semi-auto-core` (PR #14, `5a36a5e`, PR #11 포함) + `antigravity/integration-semi-auto` (PR #16, `d6e87b4` → 수정 후 `14a71b0`) + `antigravity/firebase-minimal-server-spec` (PR #17, `71ce26d`).
- **병합 충돌 실측**:
  - `www/css/style.css` (PR #16 세이프에어리어/터치 타깃 수정 + PR #14 `.goal`·`v0.7` 블록): **`ort` 자동 병합 (충돌 0건)**.
  - PR #17 신규 3파일 (`docs/firebase-minimal-server-spec.md`, `docs/privacy-account-deletion-draft.md`, `tools/firebase_schema_test.mjs`): **충돌 0건**.
  - 겹치는 4개 파일(`www/js/data/meta.js`, `www/js/game/layout.js`, `www/js/game/world.js`, `www/js/game/render.js`): 병합 가이드대로 **PR #14 신코어 우선 채택**으로 해소.

---

## 2. 합산 트리 15종 회귀 검증 결과표

| # | 검증 항목 / 명령 | 핵심 검증 영역 | 1차 결과 | 수정/재실행 결과 | 실측값 · 비고 |
| :-: | :--- | :--- | :-: | :-: | :--- |
| 1 | `bash .github/scripts/repo-guard.sh` | 충돌 표식·대용량·시크릿 | **PASS** | **PASS** | `저장소 검사 통과` |
| 2 | `python3 docs/scripts/verify-mobile-setup.py` | strict 문서·코드·Safe Area·스타일 | **PASS** | **PASS** | `ALL AUTOMATED CHECKS PASSED` (기존 코드 갭 경고 5건) |
| 3 | `python3 docs/scripts/build-store-graphics.py --verify-only` | 임시 Feature Graphic · 가로 스크린샷 | **PASS** | **PASS** | `9/9 PASS` |
| 4 | `PYTHONPATH=polish python3 -m unittest polish/test_sheets.py` | 2.5D 품종 시트 검증 | **PASS** | **PASS** | `5/5 OK` (`jsonschema` 표준 라이브러리 폴백 동작) |
| 5 | `node --test firebase/functions/detect.test.js` | 서버 이상 감지 단위 테스트 | **PASS** | **PASS** | `2/2 PASS` |
| 6 | `node --test tools/firebase_schema_test.mjs` | Firebase 최소 스키마·8h 상한·시계조작 | **PASS** | **PASS** | `4/4 PASS` |
| 7 | `node --test tools/order_rush_core.test.mjs` | 격리 3분 미니게임 코어 단위 | **PASS** | **PASS** | `2/2 PASS` |
| 8 | `node tools/idle_sim.mjs` | **반자동 8초/1코인 · 오프라인 8시간 상한 · 배율** | **PASS** | **PASS** | `1h=431 · 8h=2868 · 20h=2868` (8h 상한 클램프 정상), `8h×2 최대 3,140,156 < 4,000,000` |
| 9 | `npm ci` (Node `v24.24.0`, npm `11.21.3`) | 의존성 무결성 | **PASS** | **PASS** | exit 0 (EBADENGINE 0건) |
| 10 | `npx cap sync android` | Android 웹 번들·플러그인 동기화 | **PASS** | **PASS** | exit 0 (Capacitor 플러그인 6종 동기화) |
| 11 | `npx cap doctor android` | Android 네이티브 진단 | **PASS** | **PASS** | `Android looking great!` |
| 12 | `node tools/online_test.mjs` | 익명 Auth·클라우드 세이브·이웃·랭킹·로그 | **PASS** | **PASS** | `6/6 PASS` |
| 13 | `node tools/smoke_test.mjs` | **PR #14 v0.7.0 E2E (8초틱·겹침0·꾸미기·3분 러시·8h 오프라인)** | **FLAKE FAIL** | **PR #14 기존 레이스 확인** | 아래 §2.1 상세: **손님 겹침 0 (4800프레임)**·반자동 틱·꾸미기·3분 러시·3D 교감 슬롯 모두 통과. 마지막 `#offline-double` 400ms 대기 중 라이브 8초 틱(+5~6코인)이 1회 발화해 `abs(30333 - 30328) <= 2` 초과(PR #16/#17 무관, PR #14 기존 테스트 타이밍 레이스) |
| 14 | `node tools/mobile_qa_test.mjs` | **모바일 가로 6개 기기 Safe Area · HUD 비겹침** | FAIL (CAT_ZONE 형식 차이) | **PASS (6/6)** | 아래 §2.2 상세: PR #16 `14a71b0` 에서 `CAT_ZONE` 동적 조회 수정 적용 → **PR #14 상단 중앙 `.goal` ↔ `.hud-left` 비겹침 포함 6/6 전 항목 PASS**, HUD 점유율 `3.55%~4.74%`, `minTouchPx 27.1~41.6px` |
| 15 | `node --test polish/*.test.mjs` | 2.5D 레이어 리그 · 캔버스 렌더링 | **PASS** | **PASS** | `40/40 PASS` (Playwright 캔버스 2건 포함) |

### 2.1 발견 결함 A (`tools/mobile_qa_test.mjs`) — 최소 수정 완료 (`14a71b0`)
- **원인**: PR #16 의 `CAT_ZONE` 은 `[350, 445]` (배열)이었으나 PR #14 는 `{ l: 220, r: 340 }` (객체)로 변경됨. `mobile_qa_test.mjs` 가 `cat.x >= 350 && cat.x <= 445` 를 하드코딩해 PR #14 합산 시 `catInZone=false` 발생.
- **최소 수정 (`14a71b0` on PR #16)**: `layout.js` 에서 `CAT_ZONE` 을 동적 `import` 해 배열과 `{ l, r }` 모두 지원하도록 3줄 수정 → 합산 트리에서 **6/6 기기 프로파일 PASS** 확인.

### 2.2 발견 결함 B (`PR #14 tools/smoke_test.mjs`) — PR #14 기존 테스트 레이스 (수정 제안)
- **원인**: PR #14 `tools/smoke_test.mjs` 마지막 오프라인 정산 검증에서 `g0 = (await S()).gold; await tap('#offline-double'); await p.waitForTimeout(400);` 동안 `G.world.paused` 가 `false` 로 살아 있어, 저장 시점 `S.idle.t` 가 8초 경계에 가까우면 400ms 안에 반자동 수익 틱(`+5~6` 코인)이 1회 추가 지급되어 `Math.abs((s.gold - g0) - expect * 2) <= 2` 를 간헐 초과(`30333`/`30334` vs `30328`).
- **PR #14 쪽 권장 1줄 수정 (Claude 담당 파일이므로 본 PR에서 미수정)**: `g0` 측정 직전 `await p.evaluate(() => { __game.G.world.paused = true; });` 추가(또는 허용 오차를 `Math.ceil(coinsPerTick) + 2` 로 확장).

---

## 3. 최신 열린 PR (8건) · 이슈 (6건) 현황 및 병합 순서 가이드 (실제 병합·닫기 금지)

### 3.1 열린 PR 전체 현황 (`2026-12-13 21:45 KST`)

| PR | 브랜치 | 최신 SHA | 상태 / CI | 포함 범위 · 비고 |
| :-: | :--- | :---: | :---: | :--- |
| **#11** | `claude/zealous-brown-6gvs0c` | `88c6edb` | `MERGEABLE` · CI PASS | v0.6.0 · 인트로 · **⚠ `.github/` 변경 포함 (사람 필수 확인 대상)** |
| **#14** | `claude/semi-auto-core` | `5a36a5e` | `MERGEABLE` · CI 3/3 PASS | **v0.7.0 반자동 신코어** (PR #11 포함 · 8초/1코인 · 꾸미기/관리 배율 · 1분 오븐 러시) |
| **#15** | `codex/fix-unavailable-rewarded-ads` | `a8f017a` | `MERGEABLE` | `www/js/platform/ads.js` + `tools/smoke_test.mjs` — 네이티브 광고 미연동 시 보상/횟수 차감 방지 (이슈 #5 선행 보완) |
| **#16** | `antigravity/integration-semi-auto` | `14a71b0` | `MERGEABLE` · CI PASS | PR #11→#8→#10 통합 + PR #12 선별 이식 + `polish` 폴백 + 모바일 가로 QA 수정(`style.css` · `mobile_qa_test.mjs`) |
| **#17** | `antigravity/firebase-minimal-server-spec` | `71ce26d` | `MERGEABLE` · `CLEAN` | Firebase 최소 서버·운영 스펙 + `tools/firebase_schema_test.mjs` + 한국어 개인정보/계정삭제 초안 (겹침 0) |
| **#8** | `antigravity/mobile-qa-store-prep` | `867cc8d` | `MERGEABLE` | 문서/스토어 준비 원본 (PR #16 에 전부 포함됨) |
| **#10** | `codex/polish-layer-rig` | `f786adb` | `MERGEABLE` | `polish/` 2.5D 리그 원본 (PR #16 에 전부 포함됨) |
| **#12** | `claude/upbeat-carson-ef1pln` | `290b17c` | `MERGEABLE` | 폐기된 구 주문 쳐내기 코어 포함 — **통째 머지 금지** (재사용분은 PR #16/#14 로 반영) |

### 3.2 ⚠ `.github/` 변경 사람 필수 확인 대상 (PR #11 · #14 · #16 공통 포함)
아래 `.github/` 파일들은 PR #11 (`88c6edb`) 에서 도입되어 PR #14 와 PR #16 에도 함께 포함되어 있습니다. **CI 권한·빌드 트리거·코드오너 규칙이 바뀌므로 반드시 사람이 직접 diff 확인 후 병합 승인**해야 합니다:
- `.github/workflows/ci.yml` (공통 PR CI: `repo-guard.sh`, `verify-mobile-setup.py`, Playwright `npm test`)
- `.github/workflows/android.yml` & `.github/workflows/ios-testflight.yml` (커밋 태그 `[android]` / `[testflight]` 트리거 정리)
- `.github/scripts/repo-guard.sh`, `.github/CODEOWNERS`, `.github/ISSUE_TEMPLATE/*`, `.github/pull_request_template.md`

### 3.3 권장 병합 순서 (사람 승인 시 실행)
1. **사전 사람 검토**: PR #11 의 `.github/` 변경사항(워크플로 권한·트리거·`CODEOWNERS`) 승인.
2. **1단계 — PR #14 (`claude/semi-auto-core`, `5a36a5e`) 머지**: PR #11 + v0.7.0 반자동 신코어를 `main` 의 새 기준으로 확정 *(병합 전 `smoke_test.mjs` 오프라인 틱 레이스 1줄 보강 권장)*.
3. **2단계 — PR #16 (`antigravity/integration-semi-auto`, `14a71b0`) 리베이스/머지**: 겹치는 4개 파일(`meta.js`, `layout.js`, `world.js`, `render.js`)은 `main`(PR #14) 우선 채택, 나머지 `docs/**` · `polish/**` · `style.css`(0충돌) · `art/sheets/**` · `tools/mobile_qa_test.mjs` · `www/js/minigame/order_rush_core.js` 반영.
4. **3단계 — PR #15 (`codex/fix-unavailable-rewarded-ads`, `a8f017a`) 머지**: `ads.js` 미연동 스텁 안전화 반영 (`tools/smoke_test.mjs` 만 PR #14 기준으로 정렬).
5. **4단계 — PR #17 (`71ce26d`) 및 본 회귀/스토어 준비 PR 머지**: 신규 파일 전용이므로 **0충돌** Fast/Clean 머지.
6. **정리 제안 (머지 완료 후 사람이 수동 닫기)**: PR #8 · #10 · #11 은 PR #16/#14 에 포함 완료로 닫기, PR #12 는 `superseded by #14 / #16` 로 닫기.

### 3.4 열린 이슈 (6건) 최신 매핑
- **#4 (IAP)**: 사람 블로커 — `nyanPass` 최종가(`₩4,400` vs `₩9,900`), 스토어 8종 `storeId`, Apple 유료 앱 계약, RevenueCat 키.
- **#5 (AdMob 선택형 보상광고)**: PR #15 로 스텁 안전화 선행 준비 중. 사람 블로커 — AdMob Android/iOS App ID & Rewarded Ad Unit ID.
- **#6 (Firebase Google/Apple 로그인 · 계정 삭제 · 관측성)**: PR #17 로 최소 서버·규칙·오프라인 스키마 테스트·한국어 개인정보/삭제 초안 완료. 사람 블로커 — 실제 Firebase 프로젝트 값·Secrets·웹훅·URL.
- **#7 (임시 아트 교체)**: 확정 스타일(아이콘만 파스텔·점눈/작은 동공·매끈한 텍스처·반려 Tripo GLB 제외) 반영 완료. 사람/아트 블로커 — 최종 에셋 수급.
- **#9 (`polish/` 2.5D 리그)**: PR #10 / PR #16 머지 시 해결.
- **#13 (반자동 경영 코어 전환)**: PR #14 머지 시 해결.
