# 열린 PR 병합 시뮬레이션 실측 · 충돌 감사 · PR #12 선별 재사용표 (PR #8 · #10 · #11 · #12)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`, `com.studioashbell.cheesecatbakery`)
> **최종 상태 재확인 시점**: `2026-12-13 21:12 KST` (`12:12 UTC`)
> **확정 코어 & 스타일 기준 (`2026-12-13 20:19~20:23`)**:
> - **코어**: 기존 주문 쳐내기 타이쿤 코어 폐기 → **반자동 오토 돈벌이(초기 8초당 1코인 · 레벨/꾸미기 배율, 오프라인 8시간 상한) + 매장 꾸미기/관리 경영 시뮬** + 손님은 분위기 연출 전용(**겹침 0 · 메인 주문 압박 없음**) + 주문 처리는 **선택형 3분 스테이지 미니게임**으로 분리.
> - **스타일**: **아이콘만 파스텔톤**(전체 파스텔 고정 금지), **점눈 · 작은 동공**(검은 고양이도 눈동자 보임), **큰 눈알 금지**, **매끈한 텍스처**, **쇠맛/AI티 금지**, 반려된 Tripo 고양이 GLB 제외.
> - **안전 원칙**: 본 문서는 **격리 워크트리 시뮬레이션 실측**만 기록하며, 실제 PR 병합·`main` 푸시·스토어 제출·결제·게임 본체 코드 수정은 수행하지 않습니다.

---

## 1. 최신 상태 재확인 (직전 커밋 `7b0913a` 이후 변경 없음 확인)

직전 보고(`7b0913a`, `2026-12-13T11:56:30Z`) 이후 **새 커밋·새 PR·새 CI 실행 없음**을 아래 해시·실행 번호로 확인했습니다.

| 대상 | 브랜치 / 번호 | 확인 커밋 해시 | 상태 / 최근 갱신 (UTC) | 최신 CI 실행 번호 & 결과 |
| :--- | :--- | :---: | :---: | :--- |
| **`origin/main`** | `main` | `429d1ee` | 기준선 (v0.5.0) | Android `49090766973` (SUCCESS) · iOS `49090767006` (SUCCESS) |
| **PR #8** | `antigravity/mobile-qa-store-prep` | `7b0913a` | OPEN · MERGEABLE (`11:56:30Z`) | `docs/` 전용 (PR #11 `ci.yml` 합류 전) |
| **PR #10** | `codex/polish-layer-rig` | `f786adb` | OPEN · MERGEABLE (`10:58:45Z`) | `polish/` 전용 28파일 (이슈 #9 연동) |
| **PR #11** | `claude/zealous-brown-6gvs0c` | `88c6edb` | OPEN · MERGEABLE (`09:58:32Z`) | CI `49095592912` · Android `49095565799` · iOS `49095565783` (**모두 SUCCESS**) |
| **PR #12** | `claude/upbeat-carson-ef1pln` | `290b17c` | OPEN · MERGEABLE (`11:07:43Z`) | CI `49101942953` (SUCCESS) · iOS `49101939187` (SUCCESS) · Android `49101939262` (skipped: 트리거 규칙) |
| **열린 이슈** | `#4`, `#5`, `#6`, `#7`, `#9` | — | 변경 없음 (`#4~#7`: `09:07Z`, `#9`: `09:53Z`) | 코멘트 추가 없음 |

---

## 2. 권장 병합 순서 시뮬레이션 실측 (`PR #11 → PR #8 → PR #10`, 실제 병합·푸시 없음)

임시 격리 워크트리(`/tmp/ccb-merge-sim`, detached HEAD from `origin/main @ 429d1ee`)에서 순차 병합을 직접 실행한 결과 **전 단계 자동 병합 성공 · 충돌 0건**을 확인했습니다. *(시뮬레이션 종료 후 임시 워크트리는 삭제 완료)*

| 단계 | 병합 대상 | 병합 전략 | 변경 규모 | 충돌 파일 수 | 해결 난이도 | 결과 |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **기준** | `origin/main` (`429d1ee`) | — | — | — | — | 시작점 |
| **1단계** | **PR #11** (`claude/zealous-brown-6gvs0c` @ `88c6edb`) | Fast-forward | 33파일 (`+913/-77`) | **0건** | 없음 | ✅ 자동 병합 성공 |
| **2단계** | **PR #8** (`antigravity/mobile-qa-store-prep` @ `7b0913a`) | `ort` 자동 병합 | 25파일 (`+1135/-217`) | **0건** | 없음 | ✅ 자동 병합 성공 |
| **3단계** | **PR #10** (`codex/polish-layer-rig` @ `f786adb`) | `ort` 자동 병합 | 28파일 (`+2047/-0`) | **0건** | 없음 | ✅ 자동 병합 성공 |

- **관찰 사항**: PR #10(`f786adb`)이 이전 감사 시점(18파일) 대비 `polish/bond.mjs`, `polish/intro.mjs`, `polish/presentation.test.mjs`, `polish/sheets/*`, `polish/test_sheets.py`, `polish/validate_sheets.py`가 추가되어 **28파일**로 확장되었으나 여전히 `polish/` 내부로 완전히 격리되어 있어 PR #11·PR #8과 **충돌 0건**을 유지합니다.

---

## 3. 시뮬레이션 최종 병합 상태(`PR #11 + #8 + #10`) 자동 검증 실측 결과

시뮬레이션 완료 직후 `/tmp/ccb-merge-sim`에서 Node `v24.24.0` (`nvm`) + `/opt/ms-playwright` 환경으로 실행한 결과입니다.

| 번호 | 검증 명령 | 결과 (Exit) | 실측 수치 | 실패 시 원인 분류 (병합 vs 기존/환경) |
| :---: | :--- | :---: | :--- | :--- |
| 1 | `bash .github/scripts/repo-guard.sh` | **PASS (0)** | `저장소 검사 통과` (충돌 표식·10MB 초과·시크릿 0건) | — |
| 2 | `python3 docs/scripts/verify-mobile-setup.py` (**strict**) | **PASS (0)** | 전 항목 PASS (선결 코드 보완 경고 5건 별도 출력) | — |
| 3 | `python3 docs/scripts/build-store-graphics.py --verify-only` | **PASS (0)** | 임시 그래픽 **9/9 PASS** (모두 RGB 무알파, ≤ 623KB) | — |
| 4 | `npm ci` (Node `v24.24.0`) | **PASS (0)** | `EBADENGINE` 0건 (`sharp@0.32.6` 스크립트 경고 1건) | — |
| 5 | `node --test firebase/functions/detect.test.js` | **PASS (0)** | **2/2 PASS** (130ms) | — |
| 6 | `npx cap sync android` | **PASS (0)** | **0.176s** (`www/` 복사 · 공식 플러그인 6종 동기화) | — |
| 7 | `npx cap doctor android` | **PASS (0)** | `Android looking great! 👌` (`@capacitor/*@9.2.0`) | — |
| 8 | `node tools/online_test.mjs` (Playwright) | **PASS (0)** | **6/6 PASS** (콘솔 오류 0건) | — |
| 9 | `node tools/smoke_test.mjs` (Playwright) | **PASS (0)** | **16/16 PASS** (PR #11 신규 `3D 교감 리그 슬롯: head` + 오프라인 보상 `+69316골드` 포함) | *(참고: 이전 v0.5.0 단독 실행 시 1회 관찰된 Step 13 300ms 레이스는 비병합 간헐 이슈)* |
| 10 | `node --test polish/*.test.mjs` (Playwright 포함) | **PASS (0)** | **40/40 PASS** (단위 38/38 + `puppet.test.mjs` 2/2) | *(Playwright 경로 미지정 시에만 `puppet.test.mjs` 모듈 미발견 — CI에서는 설치 후 실행)* |
| 11 | `PYTHONPATH=polish python3 -m unittest polish/test_sheets.py` | **ENV FAIL (1)** | `ModuleNotFoundError: No module named 'jsonschema'` | **비병합 · 환경 의존성 문제** — PR #10의 `polish/validate_sheets.py:5`가 외부 패키지 `jsonschema`를 import하지만 `requirements.txt`·`ci.yml`에 설치 단계가 없음. *(수정 제안: `polish/` Python 검증을 `ci.yml`에 포함할 경우 `pip install jsonschema` 명시 또는 표준 라이브러리 검증 폴백 검토)* |

---

## 4. PR #12 (`claude/upbeat-carson-ef1pln` @ `290b17c`) 파일·함수 단위 선별 재사용 / 폐기 표

PR #12는 PR #11 전체를 포함하고 그 위에 **18파일(`+1047/-110`)** 을 추가했습니다. 이 중 폐기된 **구 주문 쳐내기 메인 코어**가 섞여 있으므로 **통째로 병합하지 않고**, 아래 표대로 **① 메인(분위기/도구) 선별 채택 · ② 선택형 3분 주문 미니게임 내부만 재사용 · ③ 폐기**로 분리합니다.

| 파일 경로 | 함수 / 심볼 (PR #12 추가·수정분) | 분류 | 처리 기준 및 사유 |
| :--- | :--- | :---: | :--- |
| `art/sheets/README.md` | 파츠 시트 규격 문서 | **메인 채택** | 코어 루프 무관. 2.5D 퍼펫 에셋 반입 표준으로 바로 재사용 가능 |
| `tools/split_parts_sheet.py` | 파츠 시트 자동 분할 스크립트 | **메인 채택** | 코어 루프 무관. 이슈 #7 아트 반입 도구로 분리 PR/채택 권장 |
| `www/js/data/meta.js` | `HELPERS` 중 `star` 배치 좌표 `[470, 708]` | **메인 채택** | 알바생 겹침 완화 좌표 보정 |
| `www/js/game/layout.js` | `CUST_H`, `CAT_ZONE`, `BROWSE_SPOTS`, `WALK_Y`, `ENTER_Y`, `LEAVE_Y` | **메인 채택 (선별)** | 분위기 연출 손님 겹침 0 동선·내 고양이 영역 보호에 재사용 *(단, `queuePos` 계산 줄서기는 메인에서 제외하고 3분 미니게임으로 이동)* |
| `www/js/game/world.js` | `SEP_RX`, `SEP_RY`, `SEP_SPEED`, `freeBrowseSpot(x)`, `separate(c, tx, ty, dt)`, `walkTo(c, tx, ty, speed, dt)` | **메인 채택 (선별)** | **손님 겹침 0 물리 분리 핵심 로직** — 주문 상태/인내심만 제거해 분위기 산책 손님에 그대로 적용 |
| `www/js/game/render.js` | `bounce(phase)`, `drawCatLabel(x, cat, top)`, `heart(..., fill)` | **메인 채택 (선별)** | 캐릭터 움직임·이름표 세이프 위치 보정 유틸 |
| `tools/customer_test.mjs` | 손님 겹침 0 좌표·간격 검증 단언부 | **메인 채택 (각색)** | 주문 말풍선/결제 단언은 3분 미니게임으로 옮기고, **겹침 0 검증**만 메인 회귀 테스트로 유지 |
| `www/js/core/rules.js` | `BAKE_QUEUE_MAX`, `FRESH_SEC`, `COMBO_SEC`, `COMBO_STEP`, `COMBO_MAX`, `BIG_ORDER`, `comboBonus(n)`, `bigOrderQty(S)`, `ovenSlots(lv)` | **3분 미니게임만 재사용** | 오븐 클릭·갓 구운 덤·콤보·큰 주문 규칙을 **선택형 3분 스테이지 미니게임** 전용 규칙 모듈로 이관 검토 |
| `www/js/core/state.js` | `bakeQueue` | **3분 미니게임만 재사용** | 메인 영구 세이브에 두지 않고 3분 미니게임 세션 임시 상태로만 분리 |
| `www/js/game/world.js` | `pendingOf(id)`, `demandOf(id)`, `needsBake(id)`, `putInOven(...)`, `quickBake(breadId)`, `shelveDone(done, byPlayer)`, `collectOven()`, `updateOven(dt)`, `ovenHasStale()`, `doCheckout(c, byPlayer)`, `greetCustomer(c)` | **3분 미니게임만 재사용** | 오븐 클릭·빵/재료 수급·계산 처리 핵심 로직을 선택형 3분 미니게임 엔진으로 분리 재사용 |
| `www/js/game/render.js` | `bubble(..., tail)`, `customerBubble(c)`, `drawCustomerBubbles(x, list)`, `drawCombo(x)` | **3분 미니게임만 재사용** | 주문 말풍선 손님 고정 및 콤보 표시 — 메인 화면에서는 표시하지 않고 3분 미니게임에서만 사용 |
| `www/js/game/input.js` | `handleTap` 내 `tapOven` 반경, `quickBake`, `checkoutFront`, `greetCustomer` | **3분 미니게임만 재사용** | 3분 미니게임 전용 입력 핸들러로 분리 |
| `www/js/ui/ui.js`, `www/css/style.css` | `openBakeMenu()` 주문 대기 강조 (`.bake-tip`, `.bake-item.wanted`, `.bake-item em.want`) | **3분 미니게임만 재사용** | 3분 미니게임 내 오븐 팝오버 UI로만 재사용 |
| `www/js/core/rules.js` | `flowFactor(...)`, `rushFactor(hour)` | **폐기** | 구 주문 쳐내기 메인 화면의 손님 러시/굶주림 압박 수식 — 신코어(분위기 연출 전용)와 상충 |
| `www/js/core/state.js` | `tips` (`quick`, `greet` 구 메인 압박 튜토리얼 플래그) | **폐기** | 구 메인 주문 쳐내기 유도 팁 |
| `www/js/game/world.js` | `goalHint()`(구 주문 압박 유도), `sim`(구 타이쿤 시뮬 훅), 메인 `updateCustomer`의 인내심/이탈 압박 분기 | **폐기** | 메인 화면 반자동 오토(8초/1코인) + 분위기 손님 방향과 상충 |
| `tools/loop_sim.mjs`, `tools/loop_test.mjs` | 구 주문 쳐내기 5분 루프 시뮬레이터·테스트 | **폐기 (대체 필요)** | 신코어 경제(8초/1코인 · 레벨/꾸미기 배율 · 오프라인 8시간 상한 · 3분 스테이지 미니게임) 테스트로 새로 작성 |
| `docs/DESIGN.md`, `docs/screenshots/bakery.png`, `package.json` | 구 주문 쳐내기 서술/캡처, 구 `loop_test` 스크립트 연결 | **폐기 (신코어로 재작성)** | Claude 담당 영역에서 신코어 구현 시 새 설계/캡처/테스트로 교체 |

---

## 5. 실행 순서 최종 권고 (사람 @kkssn55 머지용)

1. **PR #11 (`88c6edb`) 머지** → `ci.yml` · `repo-guard.sh` · `AGENTS.md` · 빌드 트리거 축소 기준선 확정.
2. **PR #8 (`antigravity/mobile-qa-store-prep`) 머지** → 시뮬레이션 실측 **충돌 0건**, `verify-mobile-setup.py` strict 통과.
3. **PR #10 (`f786adb`) 머지** → 시뮬레이션 실측 **충돌 0건**, JS 테스트 **40/40 PASS** *(단, Python `validate_sheets.py`는 `jsonschema` 의존성 안내 확인)*.
4. **PR #12 (`290b17c`)** → 그대로 머지하지 않고 닫기/보류 후, §4 표에 따라 **겹침 0 분위기 로직 + 파츠 시트 도구**는 메인에, **주문 말풍선/오븐 처리**는 **선택형 3분 주문 미니게임** 브랜치에서 선별 재사용.
