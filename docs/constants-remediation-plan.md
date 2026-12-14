# Codex v5.6 상수 불일치 8건 실행 계획표 (담당 · 우선순위 · 완료 판정 기준)

> **[실행 계획 전용 — 기존 수치·코드 변경 없음]**
> `치즈냥 베이커리` (`com.studioashbell.cheesecatbakery`) 의 [docs/constants-cross-audit.md](./constants-cross-audit.md) 에서 도출된 **불일치 8건**을 담당(`Claude` / `Codex` / `사람`), 수정 우선순위(`P0`~`P2`), 완료 판정 기준으로 정리한 실행 표입니다. 본 문서는 어떠한 코드 수치도 수정하지 않으며, 실제 PR 병합·닫기·스토어 제출을 수행하지 않습니다.

---

## 1. 불일치 8건 담당 · 우선순위 · 완료 판정 기준표

| # | 불일치 항목 | 담당 | 우선순위 | 대상 파일 / 현재 상태 | 완료 판정 기준 (PASS 조건) |
| :-: | :--- | :---: | :---: | :--- | :--- |
| **1** | **`COIN_SCALE` 미정의** (Codex v5.6 설계 상수 vs 코드) | **사람** *(결정)* → **Claude** *(필요 시 반영)* | **P0** | PR #14 `www/js/core/idle.js` 는 `TICK_BASE = 1` × 5대 배율 직접 사용 (`COIN_SCALE` 미정의) | ① 사람이 `TICK_BASE = 1` + 배율 구조로 대체 확정하거나 `COIN_SCALE` 도입을 문서/이슈 #13에 명시하고, ② 확정안과 `idle.js` · `idle_sim.mjs` · `DESIGN.md` 가 100% 일치할 것 |
| **2** | **`nyanPass` 가격 불일치** (`₩4,400` vs `₩9,900`) | **사람** *(가격 확정)* → **Claude** *(단일 출처화)* | **P0** | `www/js/data/products.js:9` (`₩4,400`) vs `www/js/ui/meta_ui.js:126` · `docs/DESIGN.md:140` (`₩9,900`) | ① 사람이 이슈 #4에서 최종 가격 확정, ② `meta_ui.js` 하드코딩 제거 후 `PRODUCTS` 단일 참조, ③ `verify-mobile-setup.py` 에서 가격 불일치 `[WARN]` 0건 |
| **3** | **냥패스 오프라인 `+20%` 문구 vs 코드 미구현** | **사람** *(스펙 결정)* → **Claude** *(코드/문구 일치)* | **P0** | `products.js:9` (`"오프라인 수익 +20%"`) vs PR #14 `idle.js:76-84` `offlineIncome()` (`S.pass.premium` 미곱셈) | ① `offlineIncome()` 에 냥패스 `+20%` 를 반영하거나 상품 설명을 실제 혜택과 일치시키고, ② `tools/idle_sim.mjs` 에 냥패스 보유/미보유 오프라인 비교 단언이 PASS |
| **4** | **PR #16 구 코어 상수 잔존** (`AD_LIMIT.skip`, `goldBurst=600,000`, `CAT_ZONE` 배열, `MAX_GUESTS`) | **사람** *(병합 실행)* + **Claude** *(PR #14 기준 확정)* | **P0** | PR #16 (`rules.js`, `meta.js`, `layout.js`, `detect.js`) 은 v0.6.0 기반 구 값 유지 | ① PR #11 `.github/` 승인 후 **PR #14 → PR #16** 순서로 병합(겹침 4파일 PR #14 우선), ② `main` 에서 `AD_LIMIT.skip` 0건 · `detect.js goldBurst === 4000000` · `MAX_GUESTS === 3` 확인 |
| **5** | **`online.js summary().paid` 소모성 젤리 미집계** (`gems_free` 오탐 위험) | **Claude** *(클라이언트/Functions)* + **사람** *(IAP 키 연동 시 검증)* | **P1** | `www/js/game/online.js:78` 이 비소모성+패스만 집계 (`gems_s/m/l` 구매 미반영) | ① `online.js` `summary()` 에 `paidGemsCount` 포함 및 `firebase/functions/detect.js` `paidMore` 조건에 반영, ② `detect.test.js` · `tools/firebase_schema_test.mjs` 에서 소모성 젤리 결제 시 `gems_free` 0건 PASS |
| **6** | **1분 오븐 러시 최고 코인 vs PR #17 `RUSH_GOLD_MAX(500,000)`** | **Codex / Antigravity** *(PR #17 스펙/테스트 보정)* + **Claude** *(PR #14 상한 확인)* | **P1** | PR #14 `ovenrush.js` 최고 스펙+브런치×300점 시 `~691,800` 코인 도달 가능 vs PR #17 `RUSH_GOLD_MAX = 500,000` | ① `tools/idle_sim.mjs` 기준 최대 러시 코인 산출값 × 1.5 이상으로 `RUSH_GOLD_MAX` 상한 일치(예: `1,000,000` 또는 `config/live.limits`), ② `tools/firebase_schema_test.mjs` PASS |
| **7** | **PR #14 `docs/DESIGN.md` 내부 오프라인 상한 혼재** (`4시간` vs `8시간`) | **Claude** *(PR #14 문서 정리)* | **P1** | `docs/DESIGN.md:61, 137` (`"최대 4시간"`) vs `L166, L215` (`"최대 8시간"`) | `docs/DESIGN.md` 내 오프라인 상한 언급이 전부 `8시간` 으로 통일되고 구 `4시간` 서술 0건(`rg "최대 4시간" docs/DESIGN.md` 결과 없음) |
| **8** | **`android/app/build.gradle` 기본 `versionName = "0.2.0"` fallback** | **Claude** *(네이티브 빌드 설정)* 또는 **사람** *(릴리즈 직전)* | **P2** | `package.json` · `pbxproj` · `online.js`=`0.7.0` vs `build.gradle` fallback=`"0.2.0"` (CI 는 `-PversionName` 덮어씀) | `android/app/build.gradle` 기본 `versionName` 을 현재 릴리즈 버전(`package.json`)과 동기화하고, 로컬/CI 모두 `tools/store_preflight_check.mjs` PASS |

---

## 2. 담당별 실행 요약 (충돌 방지)

- **사람 (결정 · 승인)**: #1(`COIN_SCALE` 채택 여부), #2(`nyanPass` 최종가 `₩4,400` vs `₩9,900`), #3(냥패스 오프라인 `+20%` 구현 vs 문구 변경), #4(PR #11 `.github/` 확인 및 PR #14 → #16 병합 실행).
- **Claude (메인 코어 · `www/` · `firebase/` · `docs/DESIGN.md`)**: 사람 결정 후 #1·#2·#3·#5·#7·#8 코드 및 `DESIGN.md` 반영.
- **Codex / 서브 QA (`tools/` · `docs/` · `polish/`)**: #6(`RUSH_GOLD_MAX` 상한 동기화) 및 각 항목 완료 후 회귀 검증(`idle_sim.mjs`, `firebase_schema_test.mjs`, `verify-mobile-setup.py`, `store_graphics_preflight_test.mjs`) 실행.
