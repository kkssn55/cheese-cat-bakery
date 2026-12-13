# 열린 PR 병합 대비 충돌 감사 · 권장 병합 순서 체크리스트 (PR #8 · #10 · #11 · #12)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`, `com.studioashbell.cheesecatbakery`)
> **감사 시점**: 2026-12-13 (기준 `origin/main` = `429d1ee` v0.5.0 · **2026-12-13 20:19~20:23 코어 방향 전환 반영**)
> **코어 전환 반영 주의**: 기존 **주문 쳐내기 타이쿤 코어는 폐기**되었으며, 메인 코어는 **반자동 오토 돈벌이(초기 8초당 1코인 · 레벨/꾸미기 배율, 오프라인 8시간 상한) + 매장 꾸미기/관리 경영 시뮬**로, 주문 처리는 **선택형 3분 스테이지 미니게임**으로 분리됩니다.
> **역할 원칙**: 에이전트는 병합을 수행하지 않으며, 최종 머지는 사람 @kkssn55 이 결정·진행합니다.

---

## 1. 열린 PR별 변경 영역 요약 (최신 커밋 기준)

| PR | 브랜치 / 담당 | 최신 상태 | 주요 변경 경로 | 방향 전환 반영 판정 |
| :---: | :--- | :---: | :--- | :--- |
| **PR #8** | `antigravity/mobile-qa-store-prep` (Antigravity) | MERGEABLE | `docs/**` 전용 (감사·스펙·템플릿·검증/임시 그래픽 파이프라인) | **병합 적합** — 2026-12-13 신코어 방향 및 스타일 규칙 반영 완료, 충돌 0건 |
| **PR #10** | `codex/polish-layer-rig` (Codex) | MERGEABLE | `polish/**` 전용 (독립 2.5D 고양이 리그·연출·테스트, 18파일) | **병합 적합** — 독립 모듈, 충돌 0건 (메인 2.5D 퍼펫/연출에 선별 활용) |
| **PR #11** | `claude/zealous-brown-6gvs0c` (Claude, v0.6.0 `88c6edb`) | MERGEABLE *(CI/Android/iOS 녹색)* | `.github/**`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `package.json`, `ios/.../project.pbxproj`, `www/**`, `docs/DESIGN.md` 등 33파일 | **1순위 병합 권장** — `ci.yml` · `repo-guard.sh` · `AGENTS.md` · 빌드 트리거 축소 · 퍼펫 귀 레이어 · 인트로 뼈대 포함 |
| **PR #12** | `claude/upbeat-carson-ef1pln` (Claude, `290b17c`, **#11 포함**) | MERGEABLE *(CI/iOS 녹색)* | PR #11 전체 + `tools/{customer_test,loop_sim,loop_test,split_parts_sheet}`, `art/sheets/README.md`, `www/js/core/{rules,state}.js`, `www/js/game/{input,layout,render,world}.js` 등 43파일 | **⚠️ 메인 그대로 병합 보류 — 미니게임 안에서만 재사용 검토**<br>*(20:07 KST 커밋으로 폐기된 주문 쳐내기 코어 기반 주문 말풍선/루프가 섞여 있음. 손님 겹침 0 로직 및 주문 말풍선/오븐 처리는 **선택형 3분 주문 미니게임** 안에서만 선별 재사용하고, 파츠 시트 반입 도구 `tools/split_parts_sheet.py`는 별도 분리 검토)* |

---

## 2. PR 간 파일 충돌 매트릭스 (전수 대조)

| 조합 | 직접 파일 충돌 | 겹치는 파일 목록 | 비고 / 의미적 상호작용 |
| :--- | :---: | :--- | :--- |
| **PR #8 ↔ PR #10** | **0건 (안전)** | 없음 | 완전 분리 (`docs/` vs `polish/`) |
| **PR #8 ↔ PR #11** | **0건 (안전)** | 없음 | PR #11의 `docs/` 변경은 `docs/DESIGN.md` + 신규 PNG 2장뿐으로 PR #8과 겹치지 않음. PR #11의 `ci.yml` + `repo-guard.sh` 전 항목 통과 확인 완료. |
| **PR #8 ↔ PR #12** | **0건 (안전)** | 없음 | PR #12의 `docs/` 변경은 `docs/DESIGN.md` + `docs/screenshots/{bakery,intro-2.5d,puppet-qa}.png`뿐으로 PR #8과 직접 파일 충돌 없음. *(단, PR #8 `docs/store-assets/provisional/` 임시본은 기존 `bakery.png` 기반으로 생성)* |
| **PR #10 ↔ PR #11 / #12** | **0건 (안전)** | 없음 | 완전 분리 (`polish/` 전용) |
| **PR #11 ↔ PR #12** | **포함 관계 (33파일 중복)** | PR #12가 PR #11 커밋을 이미 포함 + `package.json`, `www/js/game/{layout,render,world}.js` 추가 수정 | PR #12를 메인에 그대로 머지하면 **폐기된 주문 쳐내기 코어**가 메인에 들어가므로, PR #11만 먼저 머지하고 PR #12는 **선택형 3분 주문 미니게임 재사용 후보**로 분리 관리 권장. |

---

## 3. 권장 병합 순서 (2026-12-13 코어 방향 전환 반영)

1. **1순위 — PR #11 (`claude/zealous-brown-6gvs0c`, v0.6.0)**
   - **이유**: `AGENTS.md`, `.github/workflows/ci.yml`, `repo-guard.sh`, 빌드 트리거 축소(`android.yml` / `ios-testflight.yml`), 퍼펫 귀 레이어, 인트로 연출 뼈대를 먼저 `main`에 안착시켜 모든 후속 PR이 공통 CI 게이트를 타도록 함.
2. **2순위 — PR #8 (`antigravity/mobile-qa-store-prep`, `docs/` 전용)**
   - **이유**: PR #11과 **충돌 0건**. 2026-12-13 신코어 방향(반자동 오토 + 매장 꾸미기/관리 + 3분 미니게임 분리)이 반영된 최신 문서·스펙·strict 검증 스크립트를 `main`에 합류.
3. **3순위 — PR #10 (`codex/polish-layer-rig`, `polish/` 전용)**
   - **이유**: 독립 폴더로 **충돌 0건**. PR #11 머지 후 `ci.yml` 통과 확인 뒤 머지 가능.
4. **PR #12 (`claude/upbeat-carson-ef1pln`) 처리 권고 — 직접 머지 보류, 미니게임 내부 재사용 검토**
   - **이유**: 2026-12-13 20:19~20:23 확정 방향에서 기존 **주문 쳐내기 타이쿤 코어가 폐기**됨.
   - **재사용 분해 권고**:
     - **메인 화면용으로 선별 채택**: 손님 겹침 0 배치 로직(단, 주문 말풍선/압박 제거 후 **분위기 연출 전용**으로 단순화) · 파츠 시트 분할 도구(`tools/split_parts_sheet.py`, `art/sheets/README.md`).
     - **선택형 3분 주문 미니게임 안에서만 재사용 검토**: 주문 말풍선 손님 고정 · 오븐 클릭 빵/재료 수집 주문 처리 로직(`www/js/game/{world,render}.js` 일부).

---

## 4. 충돌 해결 & 머지 후 검증 체크리스트

### 4.1 PR #11 → PR #8 → PR #10 순차 머지 시
- [x] PR #8 변경 경로가 `docs/` 내부로만 한정됨 확인 (게임 본체·CI·설정 파일 0건)
- [x] PR #8 `docs/store-assets/provisional/*` 전체 10 MB 미만 (최대 623 KB — `repo-guard.sh` 통과)
- [x] PR #11 `.github/scripts/repo-guard.sh` + `python3 docs/scripts/verify-mobile-setup.py` strict 동시 통과 확인
- [ ] PR #11 머지 후 `ci.yml`이 `main`에서 녹색인지 확인 → PR #8 머지 → PR #10 머지

### 4.2 PR #12에서 미니게임 / 파츠 도구 선별 이식 시 (Claude 작업용)
- [ ] 메인 화면(`www/js/game/world.js`, `render.js`)에는 **반자동 수익 틱(초기 8초당 1코인 · 레벨/꾸미기 배율, 오프라인 8시간 상한)** + **분위기 연출 손님(겹침 0, 주문 말풍선 없음)** 만 유지
- [ ] PR #12의 주문 말풍선/주문 처리 로직은 **선택형 3분 스테이지 미니게임** 모듈로만 분리해 재사용 검토
- [ ] 이식 후 `npm test` + `python3 docs/scripts/verify-mobile-setup.py` + `bash .github/scripts/repo-guard.sh` 전 항목 통과 확인
