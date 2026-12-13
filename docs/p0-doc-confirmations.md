# P0 상수 4건 중 문서 확정 가능 항목 정리 (근거 링크 포함)

> **[문서 확정 전용 — 기존 수치·코드 변경 없음]**
> `치즈냥 베이커리` (`com.studioashbell.cheesecatbakery`) 의 [docs/constants-remediation-plan.md](./constants-remediation-plan.md) P0 4건 가운데 **코드 수정 없이 문서만으로 기준을 확정할 수 있는 2건(#1 · #4)** 과 **사람 결정·코드 수정이 반드시 필요한 2건(#2 · #3)** 을 근거 링크와 함께 구분 정리합니다. 실제 병합·PR 닫기·스토어 제출·가짜 키 입력은 수행하지 않았습니다.

---

## 1. 문서만으로 확정 가능한 P0 항목 (2건 — 추가 코드 수정 불필요)

### P0-#1. `COIN_SCALE` 기준선 확정 (`TICK_BASE = 1` + 5대 배율 등가 매핑)
- **확정 내용**: Codex v5.6 설계 문서의 `COIN_SCALE` 개념은 별도 상수를 신설하지 않고, **PR #14 의 `TICK_SEC = 8`, `TICK_BASE = 1` + 5대 배율(`levelMult × decorMult × cleanMult × catMult × crewMult`) + `UPGRADE` 비용표 구조**를 v0.7.0~v1.0 정식 구현 기준선으로 확정한다. (전역 경제 스케일 재조정이 필요할 때만 후속 이슈로 `COIN_SCALE` 도입 검토)
- **근거 링크**:
  - PR #14 (`claude/semi-auto-core @ 5a36a5e`, CI 3/3 PASS): https://github.com/kkssn55/cheese-cat-bakery/pull/14 (`www/js/core/idle.js`, `tools/idle_sim.mjs` — 초기 8초/1코인, 1h=431, 8h=2868, 20h=2868, 8h×2 최대 `3,140,156 < 4,000,000`)
  - PR #17 (`antigravity/firebase-minimal-server-spec @ 71ce26d`): https://github.com/kkssn55/cheese-cat-bakery/pull/17 (`docs/firebase-minimal-server-spec.md`, `tools/firebase_schema_test.mjs` 4/4 PASS — `TICK_SEC=8`, `TICK_BASE=1`, `OFFLINE_MAX_SEC=28,800` 일치)
  - 교차 대조표: [docs/constants-cross-audit.md](./constants-cross-audit.md)

### P0-#4. PR #16 구 코어 상수 해소 규칙 확정 (추가 코드 수정 없이 병합 순서로 해소)
- **확정 내용**: PR #16 (`14a71b0`) 에 남아 있는 v0.6.0 구 코어 상수(`AD_LIMIT.skip`, `detect.js goldBurst=600,000`, `CAT_ZONE` 배열, `maxCustomers`)는 PR #16 코드를 별도 수정하지 않고, **PR #11 `.github/` 사람 검토 → PR #14 머지 → PR #16 머지 시 겹침 4개 파일(`meta.js`, `layout.js`, `world.js`, `render.js`)을 PR #14 우선 채택**하는 규칙으로 해소 확정한다.
- **근거 링크**:
  - PR #16 (`14a71b0`, CI 3/3 PASS · `mobile_qa_test.mjs` `CAT_ZONE` 동적 호환 완료): https://github.com/kkssn55/cheese-cat-bakery/pull/16
  - PR #18 (`8d3dc50`, PR #14+#16+#17 격리 합산 15종 회귀 실측): https://github.com/kkssn55/cheese-cat-bakery/pull/18 (`docs/combined-regression-qa-report.md` — `style.css` 0충돌 자동 병합, `mobile_qa_test.mjs` 6/6 PASS, `idle_sim.mjs` PASS, `firebase_schema_test.mjs` 4/4 PASS 실증)
  - `.github/` 사람 필수 확인 대상 PR #11 (`88c6edb`): https://github.com/kkssn55/cheese-cat-bakery/pull/11

---

## 2. 문서만으로 확정 불가한 P0 항목 (2건 — 사람 결정 + 코드 수정 필수)

> 두 항목 모두 유료 상품 가격·혜택 표시에 해당해 스토어 심사(표시·실제 혜택 일치)상 **문서 선언만으로 종료할 수 없으며**, 사람 확정 후 코드 1곳 수정이 필수입니다.

| 항목 | 불가 사유 | 사람 결정 선택지 | 근거 링크 |
| :--- | :--- | :--- | :--- |
| **P0-#2. `nyanPass` 가격** (`₩4,400` vs `₩9,900`) | 스토어 등록가·코드 카탈로그·UI 버튼 표기가 100% 일치해야 심사 통과 | **안 A**: `₩4,400` 확정 (`products.js` 기준, `meta_ui.js`·`DESIGN.md` 수정) / **안 B**: `₩9,900` 확정 (`products.js`·스토어 수정) | 이슈 #4: https://github.com/kkssn55/cheese-cat-bakery/issues/4 · `www/js/data/products.js:9` · `www/js/ui/meta_ui.js:126` |
| **P0-#3. 냥패스 오프라인 `+20%`** (`products.js` 문구 vs `idle.js` 미반영) | 유료 상품 설명과 실제 지급 계산이 다르면 스토어 리젝·환불 사유 | **안 A**: PR #14 `idle.js` `offlineIncome()` 에 `S.pass.premium ? 1.2 : 1` 반영 + `idle_sim.mjs` 검증 / **안 B**: `products.js:9` 설명에서 `+20%` 문구 제거 | 이슈 #4: https://github.com/kkssn55/cheese-cat-bakery/issues/4 · PR #14 `www/js/core/idle.js:76-84` · [docs/constants-cross-audit.md](./constants-cross-audit.md) |
