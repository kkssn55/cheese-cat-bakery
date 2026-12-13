# v0.7 통합 체크리스트 (사람 머지용)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`, `com.studioashbell.cheesecatbakery`)
> 기준: PR #16 통합 가이드(Antigravity, `docs/pr-merge-coordination.md` §5)의 순서 **#11 → #8 → #10 → #16** 위에 PR #14(반자동 코어) · #15 · #17 을 얹는다.
> 확인 시점: 2026-12-13 22:06 KST (13:06 UTC), `main` = `429d1ee`.
> **이 문서는 계획이다. 에이전트는 병합 · 승인하지 않는다** (AGENTS.md 1 · 5장). 아래 머지 버튼은 모두 @kkssn55 가 누른다.
> 시뮬레이션은 임시 워크트리(분리된 HEAD)에서만 했고 원격에는 아무것도 밀지 않았다.

## 1. 대상 PR

| PR | 브랜치 @ head | 내용 | `.github` 변경 | 사람 확인 |
| --- | --- | --- | --- | --- |
| #11 | `claude/zealous-brown-6gvs0c` @ `88c6edb` | 협업 규칙 · CI · 퍼펫 정리 (v0.6.0) | **있음** (CI · 템플릿 · CODEOWNERS · 빌드 워크플로) | **필수**: 워크플로 · 시크릿 사용처 검토 |
| #8 | `antigravity/mobile-qa-store-prep` @ `867cc8d` | 모바일 · 스토어 문서 | 없음 | 문서 검토 |
| #10 | `codex/polish-layer-rig` @ `f786adb` | `polish/` 연출 모듈 · Sheet 13~16 규격 | 없음 | — |
| #16 | `antigravity/integration-semi-auto` @ `14a71b0` | #11+#8+#10 통합 · #12 선별 이식 · 모바일 세이프 영역 | **있음** (#11 커밋을 포함해서) | **필수**: #11 머지 후 `Files changed` 에 `.github` 가 사라졌는지 |
| #14 | `claude/semi-auto-core` | 반자동 경영 코어 · 꾸미기 · 오븐 러시 · QA 수정 · 털색 슬롯 (v0.7.0) | **있음** (#11 커밋을 포함해서) | **필수**: #11 머지 후 `.github` 가 사라졌는지 |
| #15 | `codex/fix-unavailable-rewarded-ads` @ `a8f017a` | 광고 미연동 시 보상 · 횟수 차감 방지 | 없음 | — |
| #17 | `antigravity/firebase-minimal-server-spec` @ `71ce26d` | Firebase 최소 서버 스펙 문서 · 스키마 테스트 | 없음 | 서버 데이터 범위 검토 |
| #12 | `claude/upbeat-carson-ef1pln` @ `290b17c` | 폐기된 주문 쳐내기 코어 | 있음 | **머지하지 않고 닫기** (재사용분은 #16 이 선별 이식, 메인 코어는 #14 가 대체) |

`.github` 를 바꾸는 PR(#11, 그리고 #11 을 품은 #16 · #14)은 사람이 워크플로를 직접 읽고 머지한다. 에이전트가 대신 머지하거나 승인하지 않는다.

## 2. 권장 순서와 실측 (시뮬레이션)

| 단계 | 머지 | 결과 | 충돌 | 누가 푸는가 |
| :---: | --- | --- | --- | --- |
| 1 | **#11** | 자동 병합 (33파일) | 0 | — |
| 2 | **#8** | 자동 병합 (25파일) | 0 | — |
| 3 | **#10** | 자동 병합 (28파일, `polish/` 만) | 0 | — |
| 4 | **#16** | 자동 병합 (#16 고유분 14파일) | 0 | — |
| 5 | **#14** | **충돌 4파일** | `www/js/game/world.js`(6) · `render.js`(3) · `layout.js`(1) · `www/js/data/meta.js`(1) | **Claude** (#14 에 `main` 을 머지해서) |
| 6 | **#15** | 자동 병합 (2파일) | 0 | — |
| 7 | **#17** | 자동 병합 (3파일, 문서 · 테스트) | 0 | — |
| — | #12 | 닫기 | — | 사람 |

- #16 이 #11 · #8 · #10 을 이미 품고 있어서 1~3 단계를 건너뛰고 #16 만 머지해도 결과는 같다. 그때 #8 · #10 · #11 은 GitHub 에서 자동으로 "merged" 가 된다. 각각 따로 보고 싶으면 1→2→3→4 순서대로.
- **5 단계 충돌 해소 방침**: 네 파일 모두 **#14 쪽**을 쓴다. #16 이 그 파일들에 넣은 것은 #12 의 손님 줄서기 · 분리(`separate` · `walkTo` · `BROWSE_SPOTS` · `queuePos`) · 주문 말풍선(`drawCustomerBubbles`)인데, #14 는 같은 문제를 다른 구조(고정 자리 3곳 + 한 마리 통로, 말풍선 없음)로 풀었다. 알바생 `star` 좌표도 #14 에서는 쓰지 않는다(알바생은 두 자리 교대).
- **순서를 바꿔도 결과는 같다**: #11 → #14 → #16 으로 해도 같은 네 파일이 충돌하고, #14 쪽으로 풀면 최종 트리가 **바이트 단위로 같다** (git tree `e98ac23…` 일치 확인). 차이는 누가 푸느냐뿐이다. 위 순서(#16 먼저)는 충돌 파일의 담당(Claude, AGENTS.md 3.1)이 직접 푼다.

### 5 단계 절차 (Claude 가 할 일)

```bash
git fetch origin
git switch claude/semi-auto-core
git merge origin/main              # 리베이스 금지 (AGENTS.md 2장)
git checkout --ours www/js/game/world.js www/js/game/render.js www/js/game/layout.js www/js/data/meta.js
git add -A && git commit --no-edit
npm test                           # + 아래 3장 검증
git push origin claude/semi-auto-core
```

그 뒤 CI 초록 → 사람이 #14 머지.

## 3. 최종 상태 검증 (7 단계까지 합친 트리에서 실측)

| 검증 | 결과 |
| --- | --- |
| `npm test` (idle_sim · 스모크 36단계 · 온라인 6 · 이상 감지 2) | PASS |
| `bash .github/scripts/repo-guard.sh` | PASS |
| `python3 docs/scripts/verify-mobile-setup.py` | PASS |
| `python3 docs/scripts/build-store-graphics.py --verify-only` | PASS |
| `node --test polish/*.test.mjs` | PASS (40/40) |
| `PYTHONPATH=polish python3 -m unittest polish/test_sheets.py` | PASS |
| `node --test tools/order_rush_core.test.mjs` | PASS |
| `node tools/mobile_qa_test.mjs` (#16, 기기 6종) | PASS |
| `node tools/firebase_schema_test.mjs` (#17) | PASS |
| `node tools/customer_test.mjs` (#16 이 #12 에서 가져온 것) | **FAIL — 예상됨**: #12 의 줄서기(`world.queue`)를 검사하는 테스트라 #14 구조에 없다. CI(`npm test`)에는 들어 있지 않다. #14 의 스모크 테스트가 같은 목적(겹침 0, 실제 스프라이트 폭, 게임 4분 매 프레임)을 맡는다 → 5 단계에서 Claude 가 지우거나 #14 구조로 다시 쓴다 |

남는 것: `www/js/minigame/order_rush_core.js`(#12 의 오븐 예약 · 콤보 규칙을 떼어 낸 순수 모듈)는 #14 의 오븐 러시가 아직 쓰지 않는다. 지워도 되고, 오븐 러시 확장 때 가져다 써도 된다.

## 4. 머지 전 사람이 볼 것

- [ ] #11: `.github/workflows/*.yml` 트리거(경로 · `[testflight]` 태그) · 시크릿 이름 · `CODEOWNERS` 확인 후 머지
- [ ] #8 · #10 · #16: #11 머지 직후 각 PR 의 `Files changed` 에서 `.github` 가 사라졌는지 (남아 있으면 그 PR 은 멈추고 이슈로)
- [ ] #16 머지 후: Claude 에게 "#14 에 main 머지"를 맡기고, CI 초록을 본 뒤 #14 머지
- [ ] #15 · #17 머지 (순서 무관)
- [ ] #12 닫기 (머지 금지)
- [ ] 각 단계마다 `main` CI 초록 확인. 빨간 단계에서 멈추고 다음으로 넘어가지 않는다
- [ ] 스토어 제출 · 결제 · 외부 계정 변경은 이 체크리스트에 없다 (`needs:human` 이슈 #4 · #5 · #6 별도)

## 5. 되돌리기

각 머지는 GitHub 의 "Revert" 버튼으로 되돌린다(새 PR 이 생긴다). `main` 강제 푸시 · 리셋은 하지 않는다.
