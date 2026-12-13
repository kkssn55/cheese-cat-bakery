# 열린 PR 병합 대비 충돌 감사 · 권장 병합 순서 체크리스트 (PR #8 · #10 · #11 · #12)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`, `com.studioashbell.cheesecatbakery`)
> **감사 시점**: 2026-12-13 (기준 `origin/main` = `429d1ee` v0.5.0)
> **목적**: 병합 전 4개 열린 PR(#8, #10, #11, #12)의 변경 경로를 전수 대조해 충돌 지점과 안전한 병합 순서를 사전에 정리합니다. *(※ 에이전트는 병합을 수행하지 않으며, 최종 머지는 사람 @kkssn55 이 진행합니다.)*

---

## 1. 열린 PR별 변경 영역 요약

| PR | 브랜치 / 담당 | 상태 | 주요 변경 경로 | 파일 수 |
| :---: | :--- | :---: | :--- | :---: |
| **PR #8** | `antigravity/mobile-qa-store-prep` (Antigravity) | MERGEABLE | `docs/**` 전용 (감사·스펙·템플릿·검증/임시 그래픽 스크립트·임시 그래픽) | 22+ *(모두 `docs/` 내)* |
| **PR #10** | `codex/polish-layer-rig` (Codex) | MERGEABLE | `polish/**` 전용 (독립 2.5D 리그·연출·테스트 모듈) | 18 *(모두 `polish/` 내)* |
| **PR #11** | `claude/zealous-brown-6gvs0c` (Claude, v0.6.0) | MERGEABLE *(CI/Android/iOS 녹색)* | `.github/**`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `README.md`, `package.json`, `ios/.../project.pbxproj`, `tools/smoke_test.mjs`, `www/**`, `docs/DESIGN.md`, `docs/screenshots/{intro-2.5d,puppet-qa}.png` | 33 |
| **PR #12** | `claude/upbeat-carson-ef1pln` (Claude, 작업 중) | MERGEABLE | `package.json`, `tools/customer_test.mjs`, `www/js/game/{layout,render,world}.js` | 5 |

---

## 2. PR 간 파일 충돌 매트릭스 (전수 대조)

| 조합 | 직접 파일 충돌 | 겹치는 파일 목록 | 비고 / 의미적 상호작용 |
| :--- | :---: | :--- | :--- |
| **PR #8 ↔ PR #10** | **0건 (안전)** | 없음 | 완전 분리 (`docs/` vs `polish/`) |
| **PR #8 ↔ PR #11** | **0건 (안전)** | 없음 | PR #11이 `docs/`에서 건드리는 파일은 `docs/DESIGN.md`와 신규 스크린샷 2장(`intro-2.5d.png`, `puppet-qa.png`)뿐이며 PR #8과 겹치지 않음.<br>**단, CI 상호작용 확인 완료**: PR #11이 도입하는 `.github/workflows/ci.yml` + `.github/scripts/repo-guard.sh`의 모든 규칙(충돌 표식 0, 파일 ≤ 10MB, 시크릿 파일 0, `verify-mobile-setup.py` strict 통과)을 PR #8이 100% 충족함. |
| **PR #8 ↔ PR #12** | **0건 (안전)** | 없음 | 완전 분리 (`docs/` vs `package.json`·`tools/`·`www/js/game/`) |
| **PR #10 ↔ PR #11** | **0건 (안전)** | 없음 | 완전 분리 (`polish/` vs 앱 본체/CI). PR #11 머지 후 `ci.yml`의 `repo-guard.sh`만 통과하면 됨. |
| **PR #10 ↔ PR #12** | **0건 (안전)** | 없음 | 완전 분리 (`polish/` vs `www/js/game/`) |
| **PR #11 ↔ PR #12** | **4건 (충돌 예상)** | `package.json`<br>`www/js/game/layout.js`<br>`www/js/game/render.js`<br>`www/js/game/world.js` | **핫스팟 파일 4개 동시 수정** (`package.json` 버전 vs `test` 스크립트, `render.js` PR #11 `+176/-6` vs PR #12 `+57/-18`, `world.js` PR #11 `+3/-2` vs PR #12 `+72/-10`). 반드시 순차 머지 + `git merge origin/main` 충돌 해결 필요. |

---

## 3. 권장 병합 순서 (사람 @kkssn55 결정용)

1. **1순위 — PR #11 (`claude/zealous-brown-6gvs0c`, v0.6.0)**
   - **이유**: `AGENTS.md`, `.github/workflows/ci.yml`, `repo-guard.sh`, 빌드 트리거 축소(`android.yml` / `ios-testflight.yml` — 불필요한 macOS 러너 반복 실행 방지)를 `main`에 먼저 올려야 이후 모든 PR이 공통 `ci.yml` 게이트를 탑니다. 이미 CI + Android + iOS TestFlight(`202612130958`) 모두 통과 상태.
2. **2순위 — PR #8 (`antigravity/mobile-qa-store-prep`, `docs/` 전용)**
   - **이유**: PR #11과 **파일 충돌 0건**이므로 즉시 머지 가능하며, 머지 직후 `ci.yml`의 `docs` 잡이 확장된 `verify-mobile-setup.py`를 자동 실행하게 됩니다.
3. **3순위 — PR #10 (`codex/polish-layer-rig`, `polish/` 전용)**
   - **이유**: `polish/` 독립 폴더로 다른 모든 PR과 **파일 충돌 0건**. PR #11 머지 후 `ci.yml` 녹색 확인 뒤 안전하게 머지 가능.
4. **4순위 — PR #12 (`claude/upbeat-carson-ef1pln`, 핵심 루프 작업 중)**
   - **이유**: 현재 Claude가 핵심 루프 재설계를 이어서 작업 중이며 PR #11과 4개 파일이 겹침. PR #11 머지 완료 후 PR #12 브랜치에서 `git merge origin/main`으로 4개 파일 충돌을 정리한 뒤 머지하는 것이 가장 깔끔함.

---

## 4. 충돌 해결 체크리스트 (PR #11 머지 후 PR #12 및 후속 PR 적용용)

### 4.1 PR #12 (`package.json`, `layout.js`, `render.js`, `world.js`) 충돌 해결 시
- [ ] `git fetch origin && git merge origin/main` 실행 (`AGENTS.md` §2: 리베이스 금지)
- [ ] **`package.json`**: PR #11의 `"version": "0.6.0"`과 PR #12의 `"test"` 스크립트(`node tools/customer_test.mjs` 추가분)를 **둘 다 보존**
- [ ] **`www/js/game/layout.js`**: PR #11의 인트로/귀 레이어 관련 좌표 변경과 PR #12의 손님 대기열/겹침 방지 좌표를 **둘 다 보존**
- [ ] **`www/js/game/render.js`**: PR #11의 퍼펫 귀 레이어·인트로 렌더링(`+176/-6`)과 PR #12의 주문 말풍선 손님 고정 렌더링(`+57/-18`)이 서로 덮어쓰지 않도록 수동 병합
- [ ] **`www/js/game/world.js`**: PR #11의 소규모 변경(`+3/-2`)과 PR #12의 손님 간격/이동 로직(`+72/-10`) 병합
- [ ] 병합 직후 검증:
  - `npm test` (PR #11의 3D 리그 스모크 테스트 + PR #12의 `customer_test.mjs` 모두 통과 확인)
  - `python3 docs/scripts/verify-mobile-setup.py` 통과 확인
  - `bash .github/scripts/repo-guard.sh` 통과 확인

### 4.2 PR #8 머지 전/후 점검
- [x] PR #8 변경 경로가 `docs/` 내부로만 한정됨 확인 (게임 본체·CI·설정 파일 0건)
- [x] `docs/store-assets/provisional/*` 전체 파일이 10 MB 미만 (최대 623 KB — `repo-guard.sh` 통과 보장)
- [x] `docs/templates/keystore.properties.example` 등 시크릿 파일명 패턴 미충돌 확인 (`repo-guard.sh` 정규식 통과)
- [x] PR #11 머지 후 `ci.yml`의 `docs` 잡(`python3 docs/scripts/verify-mobile-setup.py`)이 v0.6.0 코드와 충돌 없이 통과함 확인 (`docs/DESIGN.md` 및 신규 PNG 자동 제외 처리됨)
