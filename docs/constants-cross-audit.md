# Codex v5.6 상수 vs PR #14 · PR #16 · PR #17 코드/문서 교차 대조표

> **[감사 전용 문서 — 기존 수치 임의 변경 없음]**
> 이 문서는 `치즈냥 베이커리` (`com.studioashbell.cheesecatbakery`) 의 **Codex v5.6 확정 방향 상수(`8초/1코인`, `오프라인 8시간`, `COIN_SCALE` 등)** 와 현재 열린 **PR #14 (`claude/semi-auto-core @ 5a36a5e`)**, **PR #16 (`antigravity/integration-semi-auto @ 14a71b0`)**, **PR #17 (`antigravity/firebase-minimal-server-spec @ 71ce26d`)** 의 실제 코드·문서 값을 대조하고 불일치 항목만 목록화한 감사표입니다. 어떤 코드 수치도 임의로 변경하지 않았습니다.

---

## 1. 핵심 상수 교차 대조표

| 상수 / 항목 | Codex v5.6 기준 | PR #14 (`5a36a5e`, v0.7.0 신코어) | PR #16 (`14a71b0`, v0.6.0 통합) | PR #17 (`71ce26d`, Firebase 스펙) | 일치 여부 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **기본 반자동 수익 틱** (`TICK_SEC` / `TICK_BASE`) | `8초당 1코인` (`8` / `1`) | `idle.js:7-8`: `TICK_SEC=8`, `TICK_BASE=1` | 구 코어(`rules.js` 에 `TICK_SEC` 없음; `docs/` 만 8초/1코인 반영) | `LIMITS.TICK_SEC=8`, `TICK_BASE=1` | **PR #14·#17 일치** *(PR #16 코드는 #14 병합 대기)* |
| **`COIN_SCALE`** | 설계 기준 스케일 상수 (`COIN_SCALE`) | **미정의** (`idle.js` 에 `COIN_SCALE` 없음 — `TICK_BASE=1` × 5대 배율 + `UPGRADE base 15~30, growth 1.55~1.6` 직접 사용) | **미정의** | **미정의** | **⚠ 불일치 #1** |
| **오프라인 정산 상한** (`OFFLINE_MAX_SEC`) | `8시간` (`28,800초`) | `idle.js:9`: `8 * 60 * 60` (`28,800s`), `DESIGN.md:166,215` `8시간` — **단 `DESIGN.md:61,137` 에 구 `4시간` 잔존** | `rules.js:6`: `8 * 60 * 60` (`28,800s`) | `LIMITS.OFFLINE_MAX_SEC = 28,800` | **⚠ 불일치 #2** *(문서 내부)* |
| **오프라인 최소 시간** (`OFFLINE_MIN_SEC`) | `60초` | `idle.js:10`: `60` | `rules.js:5`: `60` | `LIMITS.OFFLINE_MIN_SEC = 60` | **일치** |
| **오프라인 냥패스 `+20%` · 민트 `+15%`** | 냥패스/알바 오프라인 연동 | `products.js:9` 문구 `"오프라인 수익 +20%"` vs **`idle.js:76-84` `offlineIncome()` 에 `S.pass.premium` 미적용** (민트는 일반 직원 배율 `+0.25`) | `rules.js` `offlineEff()` 에 민트 `+15%` · 냥패스 `+20%` 존재 | `docs/firebase-minimal-server-spec.md`: `8h×2` 상한 기준 | **⚠ 불일치 #3** |
| **청결도 감쇠 · 먼지** | 3시간 감쇠, 먼지 +15 | `idle.js:11-12`: `CLEAN_DECAY_SEC=10800`(베리 2배), `CLEAN_PER_DUST=15`, `cleanMult 0.75~1.00` | 미도입 (PR #14 담당) | `docs/` 에 `clean` 배율 참조 | **PR #14 기준 일치** |
| **3분 오븐 러시 미니게임** (`RUSH_SEC` / 행동력) | `3분` (`180초`), 행동력 `5` | `ovenrush.js:21`: `RUSH_SEC=180`, `MINI_COST=5`, `rushCoins = points * rushUnit` | `order_rush_core.js` (격리 모듈), `MINI_COST=5` | `LIMITS.RUSH_DURATION_SEC=180`, `MINI_COST=5`, **`RUSH_GOLD_MAX=500,000`** | **⚠ 불일치 #4** *(코인 상한)* |
| **행동력 상한 · 회복** (`ENERGY_MAX` / `REGEN`) | `30` / `180초` | `meta.js`: `ENERGY_MAX=30`, `ENERGY_REGEN_SEC=180` | `meta.js`: `ENERGY_MAX=30`, `ENERGY_REGEN_SEC=180` | `LIMITS.ENERGY_MAX=30`, `ENERGY_REGEN_SEC=180` | **전체 일치** |
| **선택형 보상광고 `AD_LIMIT`** | 자연스러운 선택형만 (`skip` 폐기) | `meta.js`: `{ energy:3, gems:3, boost:5, guest:3 }` (`skip` 제거됨) | `meta.js`: `{ energy:3, gems:3, boost:5, skip:6, guest:3 }` (`skip` 잔존) | `docs/`: 신코어 5곳 (`offline_double`, `boost`, `energy`, `gems`, `guest`) | **⚠ 불일치 #5** *(PR #16 구 코드)* |
| **서버 이상 감지 `goldBurst` / `goldPerSec`** | 8시간×2 오프라인 수용 | `detect.js:5-6`: `goldPerSec=4000`, `goldBurst=4,000,000` (`idle_sim` 최대 `3,140,156`) | `detect.js:5-6`: `goldPerSec=4000`, **`goldBurst=600,000`** (구 코어 값) | `LIMITS.GOLD_PER_SEC=4000`, `GOLD_BURST=4,000,000` | **⚠ 불일치 #6** *(PR #16 구 코드)* |
| **냥패스 가격 (`nyanPass`)** | 단일 출처 필요 | `products.js:9`: `₩4,400` vs **`meta_ui.js:126` & `DESIGN.md:140`: `₩9,900`** | `products.js:9`: `₩4,400` vs **`meta_ui.js:126`: `₩9,900`** | 이슈 #4/#6 점검 대상 명시 | **⚠ 불일치 #7** |
| **소모성 젤리 `summary().paid` 집계** | `gems_free` 오탐 방지 | `online.js:78`: 비소모성+패스만 집계 (`gems_s/m/l` 미집계) | `online.js:78`: 비소모성+패스만 집계 | 스펙/테스트에 `paidGemsCount` 분리 정의 | **⚠ 불일치 #8** |
| **동시 손님 수 / `CAT_ZONE`** | 분위기 전용 · 겹침 0 | `rules.js:16`: `MAX_GUESTS=3`, `layout.js`: `CAT_ZONE={l:220,r:340}` | 구 `maxCustomers(S)`, `layout.js`: `CAT_ZONE=[350,445]` *(테스트 호환은 `14a71b0` 반영)* | 해당 없음 | **⚠ 불일치 #9** *(병합 시 PR #14 우선)* |
| **앱 버전 번호** | 스토어/네이티브 일치 | `package.json`, `pbxproj`, `online.js`=`0.7.0` / **`build.gradle` fallback=`0.2.0`** | `0.6.0` / `build.gradle` fallback=`0.2.0` | `main` 기반 `0.5.0` / fallback=`0.2.0` | **⚠ 불일치 #10** |

---

## 2. 불일치 항목 요약 목록 (조치 대기 — 임의 수정 없음)

1. **`COIN_SCALE` 미정의**: Codex v5.6 의 `COIN_SCALE` 심볼이 PR #14·#16·#17 코드 어디에도 없음. PR #14 `idle.js` 의 `TICK_BASE = 1` + 배율 구조로 대체 확정할지, `COIN_SCALE` 상수를 별도 도입할지 사람/메인 코더 결정 필요.
2. **`PR #14 docs/DESIGN.md` 내부 오프라인 상한 불일치**: 같은 파일 내 `L61`, `L137` 은 `"최대 4시간"`, `L166`, `L215` 는 `"최대 8시간"` 으로 혼재 → 구 4시간 서술 정리 필요.
3. **냥패스 `+20%` 오프라인 수익 효과 미구현 (`PR #14 idle.js`)**: `products.js:9` 는 `"오프라인 수익 +20%"` 를 판매 문구로 노출하지만 `idle.js` `offlineIncome()` 은 `S.pass.premium` 을 곱하지 않음 → 상품 설명 수정 또는 `offlineIncome()` 반영 결정 필요.
4. **3분 오븐 러시 최대 코인 상한 vs PR #17 `RUSH_GOLD_MAX`**: PR #14 `ovenrush.js` 는 `points × rushUnit` 구조여서 최고 스펙(`~1774 × 브런치 1.3 = 2306/점`) × 250~300점일 때 `576,000 ~ 691,800` 코인 도달 가능 → PR #17 스펙 `RUSH_GOLD_MAX = 500,000` 을 `1,000,000` 수준으로 올리거나 `config/live.limits` 로 조정 검토 필요.
5. **PR #16 구 코어 상수 (`AD_LIMIT.skip`, `detect.js goldBurst=600,000`, `CAT_ZONE` 배열, `MAX_GUESTS`)**: PR #16 은 PR #11(v0.6.0) 기반이므로 PR #14 머지 시 PR #14 값으로 자동/수동 대체 예정.
6. **`nyanPass` 가격 불일치 (`₩4,400` vs `₩9,900`)**: `products.js` (`₩4,400`) vs `meta_ui.js:126` · `DESIGN.md:140` (`₩9,900`) — 사람 가격 확정 후 단일 출처화 필요(이슈 #4).
7. **`online.js` `summary().paid` 소모성 젤리 미집계**: `gems_s/m/l` 구매 시 `detect.js` `gems_free` 오탐 가능 — PR #17 `paidGemsCount` 반영 필요(이슈 #4/#6).
8. **`android/app/build.gradle` 기본 `versionName = "0.2.0"`**: CI 는 `-PversionName` 으로 덮어쓰지만 로컬 빌드 대비 출시 전 버전 동기화 필요.
