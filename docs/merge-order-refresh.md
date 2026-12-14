# 병합 순서 최신화 (13 PR 실측)

- 앱 ID: `com.studioashbell.cheesecatbakery` (Studio Ashbell)
- 실측 시각: 2026-12-13 22:30경(KST). `gh pr view --json files` 기준, 열린 PR 13개. 이 문서는 **제안**이며 실제 병합·PR 닫기는 하지 않는다. 기존 코드·수치는 바꾸지 않았다.
- 확정 방향: 가로형 힐링 고양이 타이쿤. 메인은 차분한 꾸미기·경영(반자동 8초당 1코인, 오프라인 8시간 상한), 주문 러시는 분리된 **선택형 3분 스테이지** 미니게임, 선택형 보상광고만, 파스텔은 앱 아이콘에만.

## 1. PR 현황 (head / 충돌 상태)

| PR | 브랜치 | head | 파일 수 | GitHub mergeable | CI |
|---|---|---|---|---|---|
| #8 | antigravity/mobile-qa-store-prep | `867cc8d` | 25 | MERGEABLE | 미설정 |
| #10 | codex/polish-layer-rig | `f786adb` | 28 | MERGEABLE | 미설정 |
| #11 | claude/zealous-brown-6gvs0c (.github 포함, **사람 확인 대상**) | `88c6edb` | 33 | MERGEABLE | SUCCESS |
| #12 | claude/upbeat-carson-ef1pln (구 주문 쳐내기 코어, 통째 병합 금지) | `290b17c` | 43 | MERGEABLE | SUCCESS/SKIPPED |
| #14 | claude/semi-auto-core | `f26c559` | 68 | MERGEABLE | SUCCESS/SKIPPED |
| #15 | codex/fix-unavailable-rewarded-ads | `a8f017a` | 2 | MERGEABLE | 미설정 |
| #16 | antigravity/integration-semi-auto | `14a71b0` | 94 | MERGEABLE | SUCCESS |
| #17 | antigravity/firebase-minimal-server-spec | `71ce26d` | 3 | MERGEABLE | 미설정 |
| #18 | antigravity/combined-regression-qa-and-store-prep | `8d3dc50` | 3 | MERGEABLE | 미설정 |
| #19 | antigravity/store-graphics-and-constants-audit | `143c7bc` | 5 | MERGEABLE | 미설정 |
| #20 | antigravity/i18n-a11y-qa | `82d4be8` | 3 | MERGEABLE | 미설정 |
| #21 | antigravity/save-offline-qa | `5c3bea0` | 2 | MERGEABLE | 미설정 |
| #22 | antigravity/asset-intake-qa | `9d0d77f` | 2 | MERGEABLE | 미설정 |

## 2. 파일 겹침 매트릭스 (겹치는 파일 개수, 0=겹침 없음)

| |#8|#10|#11|#12|#14|#15|#16|#17|#18|#19|#20|#21|#22|
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
|**#8** (25)|·|0|0|0|0|0|25|0|0|0|0|0|0|
|**#10** (28)|0|·|0|0|0|0|28|0|0|0|0|0|0|
|**#11** (33)|0|0|·|33|33|1|33|0|0|0|0|0|0|
|**#12** (43)|0|0|33|·|37|1|37|0|0|0|0|0|0|
|**#14** (68)|0|0|33|37|·|1|34|0|0|0|0|0|0|
|**#15** (2)|0|0|1|1|1|·|1|0|0|0|0|0|0|
|**#16** (94)|25|28|33|37|34|1|·|0|0|0|0|0|0|
|**#17** (3)|0|0|0|0|0|0|0|·|0|0|0|0|0|
|**#18** (3)|0|0|0|0|0|0|0|0|·|0|0|0|0|
|**#19** (5)|0|0|0|0|0|0|0|0|0|·|0|0|0|
|**#20** (3)|0|0|0|0|0|0|0|0|0|0|·|0|0|
|**#21** (2)|0|0|0|0|0|0|0|0|0|0|0|·|0|
|**#22** (2)|0|0|0|0|0|0|0|0|0|0|0|0|·|

겹침 요약:
- **코드 클러스터** #11 · #12 · #14 · #16: `www/js/game/{layout,render,world,art,puppet,online}.js`, `www/js/main.js`, `www/js/ui/{ui,intro,cat25d}.js`, `www/css/style.css`, `docs/DESIGN.md`, `tools/smoke_test.mjs`, `package.json`, `.github/**` 등 약 33개 파일. #16은 #11→#8→#10 + #12 선별 이식의 통합본이므로 이 클러스터와 겹치는 것이 정상이다.
- **#8 ↔ #16**: `docs/**` 25개(스토어/빌드 문서), **#10 ↔ #16**: `polish/**` 28개(Codex 소관).
- **#15**: `tools/smoke_test.mjs` 한 파일만 #11·#12·#14·#16과 겹침.
- **#17~#22 (Antigravity 신규 문서/테스트 PR)**: 다른 모든 PR과 겹침 **0** (실측).

## 3. 권장 병합 순서 (제안, 실행 금지)

| 단계 | PR | 예상 충돌 파일 | 비고 |
|---|---|---|---|
| 0 | 사람 확인 | `.github/**` | #11에 CI/워크플로가 있어 사람 확인 필수 |
| 1 | #11 | (main 대비 없음) | 기반 |
| 2 | #8 | docs 일부 (#16과 중복) | 문서 중심, #16 이전에 병합하면 #16 충돌 |
| 3 | #10 | `polish/**` | Codex 소관, #16이 jsonschema 폴백 포함 |
| 4 | #14 (또는 #16) | `meta.js`/`layout.js`/`world.js`/`render.js`/`style.css`/`state.js`/`smoke_test.mjs` | **PR #14 head가 f26c559로 이동**했으므로 #16(14a71b0)은 최신 #14 기준으로 재확인/갱신 필요 |
| 5 | #16 | #14와 겹치는 34개 파일 | #14 반영 후 충돌 재해소 필요, 사람/Claude 판단 |
| 6 | #15 | `tools/smoke_test.mjs` | 마지막에 smoke 테스트 한 파일만 수동 병합 |
| 7 | #17 → #18 → #19 → #20 → #21 → #22 | 없음 | 문서/테스트 신규 파일, 순서 무관 |
| — | #12 | — | 구 주문 쳐내기 코어는 통째 병합 금지(폐기). 닫기는 사람 결정, 본 문서는 제안만 |

## 4. PR #14 반영 여부

| 커밋 | 내용 | PR #14 포함 |
|---|---|---|
| `f26c559` | 인트로 3D 슬롯(2.5D 먼저, GLB 실패/미반입/6초 초과면 2.5D 유지) | **포함** (#14 head) |
| `ac16ec0` | 교감 털색 선택(치즈·흰색·삼색·검은색) + 털색별 3D 슬롯/폴백 | **포함** |
| `cd554c0` | Claude의 v0.7 통합 체크리스트 문서 | 포함, 본 문서와 순서가 다르면 Claude 문서와 대조 필요 |

#14에 새로 들어온 파일은 `www/js/ui/{cat3d,intro}.js`, `www/js/data/coats.js`, `tools/check_glb*.mjs`, `www/vendor/three/addons/libs/meshopt_decoder.module.js`, `docs/3D_PROPS.md`, `www/assets/models/props.json` 등이다. 합격 GLB 자체는 여전히 **미반입**이다(에셋 반입 QA는 #22).

## 5. 사람 결정 필요: 오븐 러시 3분 → 1분 (ed984ae)

- 브랜치 `claude/fervent-pascal-5302mc`(요청 문서의 `9cd6d9`는 오타로 보이며 실제 브랜치는 `5302mc`)의 커밋 `ed984ae`가 오븐 러시를 3분에서 **1분**으로 줄이고 `RUSH_SEC=60`, 보상 재조정, `tools/idle_sim.mjs`/`smoke_test.mjs`를 바꾼다.
- 확정 방향은 **선택형 3분 스테이지**이므로 이 변경은 방향과 충돌한다. **사람 결정 필요**: 3분 유지 / 1분 채택 / 둘 다 지원 중 택일.
- 이 브랜치에는 열린 PR이 없다. 수정 파일: `docs/DESIGN.md`, `tools/idle_sim.mjs`, `tools/smoke_test.mjs`, `www/css/style.css`, `www/js/core/rush.js`, `www/js/game/{render,world}.js`, `www/js/ui/ovenrush.js`로, #14와 모두 겹친다(#14가 만든 `core/rush.js` 등). 결정 전까지 병합하지 않는다.

## 6. 남은 사람 결정

#11 `.github` 확인, #12 닫기 여부, 1분/3분 러시, nyanPass 가격 및 COIN_SCALE 결정, 실제 Firebase/AdMob/IAP 값 입력.

<!-- overlap-data: {"counts": {"8-16": 25, "10-16": 28, "11-12": 33, "11-14": 33, "11-15": 1, "11-16": 33, "12-14": 37, "12-15": 1, "12-16": 37, "14-15": 1, "14-16": 34, "15-16": 1}, "sizes": {"8": 25, "10": 28, "11": 33, "12": 43, "14": 68, "15": 2, "16": 94, "17": 3, "18": 3, "19": 5, "20": 3, "21": 2, "22": 2}} -->
