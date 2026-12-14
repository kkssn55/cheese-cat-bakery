# PR #14 통합·검증 준비서 — 오븐 러시 1분(60초) 정정 · PR #27·#29·#31 충돌 대조표 · 통합 순서 · 회귀 테스트

- **대상 앱**: 치즈냥 베이커리 (`com.studioashbell.cheesecatbakery`, Studio Ashbell)
- **기준 시각**: 2026-12-14 01:56 KST (`main` @ `e0b3a52`)
- **문서·데이터 구성**: 본 문서(`README.md`) · 기계 가독 명세([`reconciliation.json`](./reconciliation.json)) · 자동 회귀 검산기([`verify.mjs`](./verify.mjs))
- **원칙 준수**: Claude 작업 브랜치 PR #14(`claude/semi-auto-core` @ `0972503`) 직접 수정·푸시 없음, PR 병합 없음, 스토어 제출·결제/구독·외부 에셋 생성 없음.

---

## 1. 확정 방향 및 오븐 러시 1분(60초) 전수 정정

### 1.1 프로젝트 확정 방향
- **플랫폼 · 화면**: iOS / Android 가로형 고정(`sensorLandscape` / `LandscapeLeft·Right`), Safe Area 대응, **최소 HUD**(장면이 주인공), 앱 아이콘만 파스텔톤(인게임·캐릭터는 풍부한 게임 에셋 톤).
- **코어 루프**: 차분한 매장 꾸미기·경영 **반자동 수입 메인**(8초당 기본 1코인 × 레벨·꾸미기·청결·고양이·직원 배율, 오프라인 최대 **8시간** 정산) + **선택형 1분(60초) 오븐 러시 미니게임**(`RUSH_SEC = 60`, 행동력 5 소모, 강제 없음).
- **공간 · 연출**: 가게 문 밖 **탑뷰 3D 마을(9개 구역 드래그 패닝 · 3단계 성장 소품 30종 · 동선 겹침 0)**, 메인 **2.5D 퍼펫**(말풍선 겹침 0) · 교감 탭 **실시간 3D 리깅 쓰다듬기**(털색 5종 슬롯 + 폴백).
- **메타 · BM · 서버**: 방치/알바 5종/확장 5단계/행동력(3분당 1 회복, 최대 30), **선택형 보상광고만**(전면·배너·뽑기 0), 해금 수집·시즌 이벤트·이웃 소셜 방문/주간 전시, Firebase Google/Apple 로그인 · 최소 서버 원장 · 비정상 플레이 감지.

### 1.2 오븐 러시 `3분 → 1분(60초)` 전수 정정 대조표
> [!IMPORTANT]
> 행동력 자연 회복 주기 `ENERGY_REGEN_SEC = 180`(**3분에 1 회복** → 5행동력 = 15분당 1판)은 러시 플레이 시간이 아니므로 **180초 그대로 유지**합니다. 정정 대상은 **오븐 러시 한 판 길이·타이머·점수/골드 상한·다국어/스토어 문구의 `3분(180초)` 표기 전체**입니다.

| 구분 | 대상 브랜치 / 파일 | 기존 표기·수치 (오표기) | 정정 표기·수치 (확정) | 상태 |
| :--- | :--- | :--- | :--- | :--- |
| **본 브랜치 (`main` 기반 패키징·스토어 문서)** | `docs/store-metadata-privacy.md`<br>`docs/store-release-checklist.md`<br>`docs/icon-splash-spec.md`<br>`docs/ios-testflight-guide.md`<br>`docs/scripts/verify-mobile-setup.py` | 미니게임 일반 표기 / 구 3분 문구 가드 부재 | **선택형 1분(60초) 오븐 러시 미니게임** (`1-Min Oven Rush`) 명시 + `verify-mobile-setup.py` **3분 러시 금지 정규식 가드** 추가 | **본 PR 반영 완료** |
| **PR #14 (`claude/semi-auto-core` @ `0972503`)** | `www/js/core/rush.js`<br>`www/js/ui/ovenrush.js`<br>`tools/smoke_test.mjs`<br>`tools/idle_sim.mjs` | 초기 v0.7 초안 180초 | `RUSH_SEC = 60`, `RUSH_MIN = 1`, `RUSH_STAGE_ORDERS = 2`, `RUSH_MAX = 500`, 타이머 `1:00` 시작 (`012dbaa`·`1337f47`) | **PR #14 코드 반영 완료** *(건드리지 않음)* |
| **PR #27 · #29 · #31 (`codex/*`)** | `docs/pacing-d30/*`<br>`docs/season1-economy/*`<br>`docs/reward-social/*` | — | `rushSec: 60`, `rushCost: 5`, `rushMax: 500`, `brunch: 1.3` 기준으로 30일 검산 완료 | **60초 일치 완료** |
| **PR #17 (`antigravity/firebase-minimal-server-spec`)** | `docs/firebase-minimal-server-spec.md`<br>`tools/firebase_schema_test.mjs` | `3분 오븐 러시`, `RUSH_DURATION_SEC = 180`, `RUSH_SCORE_MAX = 20_000`, `RUSH_GOLD_MAX = 500_000` | `1분(60초) 오븐 러시`, **`RUSH_DURATION_SEC = 60`**, **`RUSH_SCORE_MAX = 500`**, **`RUSH_GOLD_MAX = 560_000`** (최고 369,582 × 1.5배 여유) | 통합 시 본 정정값으로 갱신 필수 |
| **PR #19 (`antigravity/store-graphics-and-constants-audit`)** | `docs/store-graphics-production-spec.md`<br>`docs/constants-cross-audit.md`<br>`docs/constants-remediation-plan.md` | 카드 #04 `3분 오븐 러시` / `3-min Oven Rush` / `3分オーブンラッシュ`, 항목 #6 `~691,800` | 카드 #04 **`1분 오븐 러시` / `1-min Oven Rush` / `1分オーブンラッシュ`**, 항목 #6 **60초·500점 최고 `369,582` → 상한 `560,000`** | 통합 시 본 정정값으로 갱신 필수 |
| **PR #20 (`antigravity/i18n-a11y-qa`)** | `docs/a11y-safearea-qa-spec.md`<br>`docs/i18n-landscape-audit.md`<br>`tools/i18n_a11y_audit_test.mjs` | `rush.title`: `3분 오븐 러시` / `3-Min Oven Rush` / `3分オーブンラッシュ` | `rush.title`: **`1분 오븐 러시` / `1-Min Oven Rush` / `1分オーブンラッシュ`** | 통합 시 본 정정값으로 갱신 필수 |
| **PR #23 (`antigravity/merge-order-refresh`)** | `docs/merge-order-refresh.md`<br>`tools/merge_order_refresh_test.mjs` | `선택형 3분 스테이지`, §5 `3분 → 1분 사람 결정 필요` | **1분(60초) 확정으로 종결** — 본 PR의 18개 PR 통합 순서표가 대체 | 본 PR로 대체(보류/닫기 후보) |
| **PR #8 · #16 · #18 · #21 · #22** | 각 PR 내 `docs/*.md`, `www/js/minigame/order_rush_core.js` | 문서 서두 `선택형 3분 주문/오븐 러시` 문구 | `선택형 1분(60초) 오븐 러시`로 치환 (`order_rush_core.js`는 PR #14 `core/rush.js`로 대체되어 제거 가능) | 미정정 병합 시 CI 문서 가드가 자동 차단 |

---

## 2. PR #14 구현 vs PR #27·#29·#31 검산 수치 충돌 대조표 (5대 영역)

| 영역 | 세부 항목 | PR #14 구현 (`0972503`) | PR #27 (`f185d9d`) · #29 (`6c04e1d`) · #31 (`0fc4b53`) 검산 | 충돌 판정 및 통합 해소 규칙 |
| :--- | :--- | :--- | :--- | :--- |
| **1. 러시 1분 · 기본 규칙** | 시간 · 점수 · 보상 수식 | `RUSH_SEC = 60`, `RUSH_MAX = 500`, `MINI_COST = 5`, `RUSH_GEMS = [[220,3],[120,1]]`, 골드 `round(points × max(1, 비이벤트 틱) × 브런치 1.3)` | 60초·500점·행동력 5·젤리 기준 **100% 일치**. 시뮬 중앙값 `101 / 127 / 172 / 247`점. 최고 비이벤트 틱 `568.5882` → 1판 최고 **`369,582`골드** | **코어 수식 유지**. 서버 이상 감지 단판 상한만 구 `180초/20,000점/500,000`에서 **`60초/500점/560,000`**(1.5배 여유)으로 통일 |
| **1. 러시 1분 · 튜토리얼** | 6번째 목표(`goals.js:14`) & D0 노출 | `id: 'rush'`(`오븐 러시 한 판`) **단일 필수 목표** → 러시를 안 하면 `goal.i = 5` 고정, `UNLOCK_AT`(6·8) 메뉴 해금 영구 중단 | **P0 충돌**: 무러시 힐링 플레이어가 이벤트(6)·놀이/소셜/확장/알바(8) 진입 불가 → **`rush_or_rearrange`(러시 1판 또는 가구 배치/재배치)** 분기 + D0는 배치 우선 노출 | **Phase 5-1 즉시 반영**: `goals.js` 목표 6을 `S.stats.rush >= 1 \|\| 재배치/가구 조건`으로 분기 |
| **1. 문서 정합성** | 오프라인 최대 시간 표기 | `idle.js`: `OFFLINE_MAX_SEC = 28800`(8시간), `OFFLINE_MIN_SEC = 60`. 단 `DESIGN.md:61,137`에 구 `최대 4시간` 2곳 잔존 | PR #27 항목 #7: 코드·검산 모두 **8시간** 확정 | **Phase 2 반영**: Claude가 PR #14 병합 전후 `DESIGN.md` 61·137행 `4시간 → 8시간` 정리 |
| **2. 보상 제한** | 일일 러시 골드 상한 (`0.25M`) 및 고득점 역전 | 일일 러시 보상 상한 없음. 15분 간격 반복 시 비중 `53.03%~60.46%`, 30일 브런치 숙련 6판 `26.75%`, 상한 500점 6판 `51.48%` | PR #27 실험안 `floor(0.25 × M)`(비중 ≤20%)+연습 강등 적용 시: ① D0 첫 판 `127 → 14`골드 급감, ② **PR #29 역전 발견(이슈 #32)**: 브런치 6판 기준 500점군(`59/180판`, 총 발행 `2,378,505`)이 172점군(`146/180판`, 총 발행 `2,379,883`)보다 총 골드·보상 판수 감소 | **하드 캡 즉시 적용 금지(보류)**: 출시 시 `0.25M` 하드 캡을 켜지 않고 행동력 광고 비활성으로 비중 확대(`29.03%`)만 먼저 막음. 이슈 #32에서 골드 감쇄와 젤리/XP/미션 지급을 분리한 비역전 식 확정 후 적용 |
| **3. 해금 경제** | 첫 화분 대기 & D0–30 골드 페이싱 | 목표 1·2 보상 `[30, 30]` → 3틱 직후 `32`골드라 첫 화분(`40`골드)까지 **88초 대기**. 골드 바스켓 29종 합 `181,280`골드 | PR #27: 목표 1·2 `[38, 22]`(합 60 보존) A/B 제안. 매일 8시간 방치 시 **무과금 D7(패스 D6)** 가게 5단계(`80,000`) 및 목록 소진(2시간 방치는 D22/D23) | 날짜 잠금(calendar lock) 없이 무료 배치 프리셋·주간 전시로 후반 동기 흡수, 목표 1·2 `[38, 22]` A/B 실험 준비 |
| **3. 해금 경제** | 시즌1 젤리 원장 & `별이`(900젤리) 해금 | 30일 무과금·무러시 젤리 = 목표 `5` + 출석 `330` + 미션 `450` + 무료 패스 `45` = **`830`젤리** (시즌 앨범 이벤트 미구현) | **P0 충돌**: `별이`(`900`젤리 전용, 가게 3+) 해금에 **70젤리 부족(시즌 내 미도달)**! 누적 출석 21일 **`우리 가게 첫 앨범`(+110젤리: 4일 20·9일 25·15일 30·21일 35)** 추가 시 **`940`젤리 → 무과금 D27 / 패스 D11 도달** | **Phase 5-2 반영**: 누적 출석 앨범(+110젤리, 러시 강제 조건 0) 추가 + 테마(`300`젤리) 구매 전 별이 잔여 젤리 안내(강제 충전 유도 없음) |
| **3. 해금 경제** | 냥패스 가격 · 오프라인 `+20%` · 이상 감지 | `products.js` `₩4,400` vs `meta_ui.js`/`DESIGN.md` `₩9,900`. `offlineIncome()`에 패스 `+20%` 미곱셈. `online.js summary().paid` 소모성 젤리 미집계. `detect.js goldBurst = 4,000,000` | PR #27·#29: 패스 `+20%`를 최고 오프라인 2배(`3,140,156`) + 러시 1판(`369,582`)에 중첩하면 **`~4,137,769` > `4,000,000`** 오탐 발생! 소모성 젤리 미집계도 `gems_free`(400/일) 오탐 유발 | **Phase 5-1**: `summary().paid`에 소모성 젤리 구매 카운트 즉시 반영. **Phase 5-4(사람 결정)**: 가격 단일화 및 `+20%` 채택 시 `goldBurst >= 4,500,000` 동시 상향 |
| **4. 선택형 보상광고** | 미연동 가드 · 일일 상한 · 보상 배율 | ① `platform/ads.js` 미연동 네이티브 `return true`(무시청 지급 버그). ② 슬롯별 `energy 3, gems 3, boost 5, guest 3` + 오프라인 `×2` 무제한, 전역 상한/쿨다운 없음 | **P0/P1 충돌**: 현 규칙으로 일 오프라인 2배 1+젤리 3+부스트 1+좋아요 5만 써도 30일 **골드 `+125.76%`, 젤리 `+92.55%`, 가게 5 `D7→D4`, 별이 `D27→D14`** 폭주. PR #31 제안(KST **일 총 2회**, 전역 **180초 CD**, 거절 **24h 숨김**, 일 광고 골드 `≤ floor(0.06M)`, `offline +5%(≥1h, 12h CD)`, `gems +2(48h CD)`, `boost +50% 240s(6h CD)`, `guest 촬영용 0보상(6h CD)`, `energy 기본 비활성`) 적용 시 **최대 골드 `+6.54%`, 젤리 `+6.38%`, 단축 ≤1일** | **Phase 2**: PR #15(`nativeRewarded` → `false`, 미시청 지급/차감 차단) 즉시 통합. **Phase 5-3**: PR #31 5슬롯 가드레일 상수 및 노출 금지 컨텍스트(D0·인트로·교감·러시 중·마을 드래그 중) 적용 |
| **5. 소셜 방문 · 주간 전시** | 좋아요 선물 · 마을 체류 · 랭킹 보상 · 최소 원장 | `online.js likeShop()`: 하루 5회 클릭 즉시 로컬 선지급 `max(30, round(offlineRate*60))`, NPC에도 로컬 골드 지급. `fetchRanking`: 상위 50건+내 가게 로컬 합산 | **P1 충돌**: ① 좋아요와 방문 선물 분리(`likeGold = 0`, 표시 전용). ② 방문 선물은 **D1+ 탑뷰 마을 드래그 종료 → 실사용자 가게 진입 → 전경 체류 15초 → 서버 트랜잭션 승인 후** 지급(일 3곳, 동일 상대 1회, 90초 CD, 1회 `min(300, floor(비이벤트 틱×40/8), 잔여한도)`, 일 `≤ min(900, floor(0.01M))`, 본인/NPC/숨김/호스트/맞방=0). ③ 주간 경쟁은 **참여형 전시**(월 00시 KST, 7일 중 ≥3일 참여·상위 5일 합산 최대 100점, 모집단 ≥30명, 상위 10% 금액자 / 30% 은액자 / 나머지 도장, **골드·젤리·배율 0**). ④ 원장 TTL 300초·보관 35일 | **Phase 4**: 탑뷰 마을 UI(`e8c4f24`) 드래그 추종 수정 및 `createTownLayer` 연결. **Phase 5-3**: 방문 15초 체류 선물·좋아요 분리·주간 전시 기념품·35일 원장 규칙 반영 |

---

## 3. 통합 시 적용 순서 (병합 실행 금지 · 단계별 게이트)

```mermaid
flowchart TD
  P0["Phase 0: 사람 사전 검토 (.github PR #11/#25, PR #12 닫기 후보, 3분 잔존 PR 보류)"]
  P1["Phase 1: 기반/독립 PR (#11 -> #10 polish -> #25 TestFlight build-only)"]
  P2["Phase 2: 코어 전환 PR #14 (main e0b3a52 머지 + DESIGN.md 8h 정리) -> PR #15 (미연동 광고 차단)"]
  P3["Phase 3: 검산/통합 기준선 문서 (#27 -> #29 -> #31 -> 본 통합 준비 PR, 코드 충돌 0)"]
  P4["Phase 4: 탑뷰 마을 3D UI (e8c4f24 새 PR: 드래그 관성·토스트·44pt 수정 + createTownLayer 9지점 연결)"]
  P5["Phase 5: 검산 합의 패치 (5-1 목표6 분기·paid집계·560k상한 -> 5-2 앨범 110젤리 -> 5-3 광고2회/방문15초/전시 -> 5-4 사람결정·이슈#32)"]
  P0 --> P1 --> P2 --> P3 --> P4 --> P5
```

### 단계별 상세 절차 및 충돌 해소 기준

1. **Phase 0 — 사람 사전 게이트 (`@kkssn55`)**
   - `.github/workflows/**`를 변경하는 PR #11(`88c6edb`)과 PR #25(`5eaebbd`)는 사람이 직접 워크플로·시크릿을 확인한 뒤 병합한다.
   - 구 주문 쳐내기 코어인 PR #12(`290b17c`)는 병합하지 않는다.
   - 구 `3분` 러시 문구/상수가 남아 있는 PR(#8, #16, #17, #18, #19, #20, #21, #22, #23)은 §1.2 정정표 반영 전까지 병합하지 않는다(본 브랜치의 `verify-mobile-setup.py` 가드가 자동 검출).
2. **Phase 1 — 기반 CI · 독립 연출 모듈 (`#11 → #10 → #25`)**
   - `main` 대비 충돌 0. PR #11 병합 직후 PR #14의 `Files changed`에서 `.github/**`가 사라졌는지 확인한다.
3. **Phase 2 — PR #14 코어 본체 + PR #15 광고 미연동 차단 (`#14 → #15`)**
   - Claude가 `claude/semi-auto-core`에서 최신 `main`(`e0b3a52`, Tripo GLB 3종 포함)을 `git merge origin/main`(리베이스 금지)으로 합치고 `docs/DESIGN.md:61,137`의 `최대 4시간`을 `최대 8시간`으로 정리한다.
   - *(참고)* 만약 PR #16을 먼저 병합한 경우 충돌하는 4파일(`www/js/game/{world,render,layout}.js`, `www/js/data/meta.js`)은 모두 **PR #14 쪽(`--ours`)** 을 채택하고 구 줄서기 전용 `tools/customer_test.mjs`를 제거/대체한다.
   - 이어서 PR #15(`a8f017a`)를 병합할 때 `tools/smoke_test.mjs` 1파일만 PR #14 스모크 단계 뒤에 수동 병합하여 네이티브 광고 SDK 미연동 시 보상 지급·횟수 차감이 `0`임을 보장한다.
4. **Phase 3 — 검산 기준선 및 본 통합 준비 PR (`#27 → #29 → #31 → 본 PR`)**
   - `docs/pacing-d30/`, `docs/season1-economy/`, `docs/reward-social/`, `docs/pr14-integration-prep/` 모두 서로 다른 하위 폴더이므로 코드 충돌이 **0**이다.
   - 병합 후 `node docs/pacing-d30/verify.mjs`, `node docs/season1-economy/verify.mjs --sources`, `node docs/reward-social/verify.mjs --sources`, `node --test docs/pr14-integration-prep/verify.mjs` 4종을 모두 실행해 기준선을 고정한다.
5. **Phase 4 — 탑뷰 마을 3D 드래그 브랜치 (`claude/fervent-pascal-5302mc` @ `e8c4f24`)**
   - PR #14 병합 완료 후 `e8c4f24`가 `main`을 머지해 단독 PR을 연다(`tools/idle_sim.mjs`, `tools/smoke_test.mjs`, `www/css/style.css` 3파일 충돌 중 러시 타이머 검사는 반드시 PR #14의 **1분(`1:00`)** 단언 유지).
   - 머지 전 필수 수정 4건:
     1) `www/js/ui/town.js` `loop()`: `!t.root.classList.contains('dragging')` 조건 추가로 손가락 드래그 중 관성 중복 가산(1.35~1.75배 과이동) 제거 → 6기기 추종 **1.00배** · SE 포함 **9/9 구역 탭 통과**.
     2) 마을 화면 열림 중 `#toasts`(`z-index: 30`) 지연 또는 상단 바 아래 배치로 가게 이름표 가림 해소.
     3) 휴대폰 가로 화면에서 `◀ 가게로` 버튼 터치 높이 `>= 44pt` 확보.
     4) `createTownLayer`(`www/js/game/town_layer.js`) · `zoneOpen`(`www/js/data/town_content.js`) 9지점 연결로 9개 구역 3단계 소품 30종 및 건물/분수/밀밭 GLB 폴백 활성화.
6. **Phase 5 — PR #27·#29·#31 검산 합의 수치 단계별 코드 패치**
   - **5-1 (P0 즉시)**: `goals.js` 목표 6 무러시 분기(`rush_or_rearrange`) + 초기 목표 1·2 `[38, 22]` A/B 옵션 + `online.js` 소모성 젤리 `paid` 집계 + 서버 러시 상한 `60초 / 500점 / 560,000골드`.
   - **5-2 (P0 해금)**: 시즌1 누적 출석 앨범(`우리 가게 첫 앨범`, +110젤리) 구현으로 무과금·무러시 D27 `별이`(900젤리) 해금 보장 + 테마 선구매 안내.
   - **5-3 (P1 광고·소셜)**: PR #31 선택형 광고 가드레일(일 2회·180초 CD·`0.06M`·오프라인 `+5%`·젤리 `2개/48h`·부스트 `+50% 240s`·촬영 손님 `0`보상·행동력 광고 비활성) + 탑뷰 마을 15초 전경 체류 방문 선물(일 3곳·`0.01M`·NPC 0·서버 트랜잭션) + 기념품 전용 주간 전시(재화 0).
   - **5-4 (보류/사람 결정)**: 이슈 #4/#13(`COIN_SCALE`, `nyanPass` 가격 `₩4,400` vs `₩9,900`, 오프라인 `+20%` 및 `goldBurst >= 4,500,000`)과 이슈 #32(60초 러시 고득점 역전 없는 일일 보상 감쇄식) 확정 후 반영.

---

## 4. 통합 회귀 테스트 규격 (4대 필수 게이트)

### 4.1 표준 실행 명령
```bash
# 1) 현재 브랜치 / main 공통 필수 게이트
npm test
python3 docs/scripts/verify-mobile-setup.py
node --test docs/pr14-integration-prep/verify.mjs

# 2) PR #14 + Phase 3/4 통합 직후 추가 게이트
node tools/idle_sim.mjs
node --test tools/town_content.test.mjs tools/check_glb.test.mjs tools/check_guest_parts.test.mjs
node tools/town_props_test.mjs && node tools/guest_test.mjs && node tools/coat_glb_test.mjs && node tools/intro_test.mjs
node docs/pacing-d30/verify.mjs && node docs/season1-economy/verify.mjs --sources && node docs/reward-social/verify.mjs --sources
```

### 4.2 항목별 합격 불변식 (PASS 기준)

| 게이트 | 검증 대상 | 정량 합격 기준 (0 허용 오차 항목 포함) |
| :--- | :--- | :--- |
| **G1. `npm test` & 오븐 러시 1분(60초)** | 반자동 8초 틱 · 꾸미기/청결 배율 · 1분 오븐 러시 · 오프라인 8h · 클라우드 · `detect.js` | • `RUSH_SEC === 60`, `RUSH_MAX === 500`, 시작 타이머 `1:00`(`0:59…0:00`), `3:00`/`180초` 러시 타이머·문구 **0건**<br>• 1판 최고 골드 `369,582 <= RUSH_GOLD_MAX(560,000) < goldBurst(4,000,000)`<br>• 네이티브 광고 미연동 시 보상 지급 `0` · 일일 횟수 차감 `0`<br>• 런타임 `pageerror` 및 `console.error` **0건** |
| **G2. 탑뷰 마을 동선 · 소품 겹침 0** | 9개 구역(`bakery`, `front`, `lot`, `plaza`, `shops`, `farm`, `station`, `park`, `homes`) · 소품 30종 · 도로 · 보행자 14체 · 드래그 | • 지상/수상 소품 AABB가 소속 구역 밖 이탈 **0건**<br>• 동서 큰길(`z = 3 ± 2`) 및 남쪽 길(`x = 3 ± 2, z ≥ 3`) 위 소품 침범 **0건**<br>• 같은 구역 소품 간 여유 `pad = 0.15` 포함 AABB 겹침 **0건**<br>• 보행 캐릭터(`BODY_R`, 길 중심선 편차 `<= 0.95`)가 소품 바닥 안으로 진입 **0건**, 구역 이름표 겹침 **0건**<br>• 200px 드래그 시 카메라 추종 비율 **`1.00 ± 0.05`배**(관성 중복 가산 없음), 가게 복귀 시 WebGL 리소스 누수 **0건** |
| **G3. 말풍선 겹침 0** | 메인 2.5D 장면 손님·직원·내 고양이 대사 말풍선(`bubbles.js`) 및 탭 말풍선 | • 글꼴 비의존 폭 `wideWidth(s) = [...s].length * 18 + 28`, 높이 `36px`, 화면 좌우 여백 `6px` 클램프<br>• 고정 탭 말풍선(`선물` · `같이 놀자!` · `희귀 손님 전단지`)과 일반 대사 말풍선 겹침(`rectsHit`) **0건**<br>• 중요도(`p=1` 우선) → 발화 시각(`at` 선착순) 배치 후 화면에 동시 노출된 모든 말풍선 쌍 간 `rectsHit` **0건** |
| **G4. HUD 최소 구성 · Safe Area** | `#hud` 상시 노출 클러스터 · 잠금 해금 · 유휴 페이드 · 광고 비침투 | • 상시 노출 최상위 HUD 클러스터 **3개 이하**: ① 좌상단 `.hud-left`(골드+`+#/8초` pill, `gems > 0`일 때만 젤리 pill), ② 우상단 `.hud-right`(`#btn-menu` 햄버거 버튼 1개, `#hud-menu` 기본 `hidden`), ③ 상단 중앙 `#goal`(`지금 할 일` 1줄)<br>• 새 게임(`goal.i = 0`)에서 `UNLOCK_AT`(`shop:5, events:6, mini:8, social:8, expand:8, helpers:8`) 6개 항목 기본 숨김<br>• 6,000ms 무조작 시 `#hud.idle` 페이드 전환, 동시 토스트 최대 **3개**(`TOAST_MAX = 3`), 마을 상단 바 화면 면적 **3.5% 이하**<br>• 강제 전면/배너 광고 및 메인 HUD 상시 광고 배지 **0개**, 전 기기 노치/Dynamic Island Safe Area 안쪽 배치 |
