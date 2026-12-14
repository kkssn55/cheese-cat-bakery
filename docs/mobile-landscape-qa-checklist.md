# 모바일 가로형 QA 체크리스트 (Safe Area · HUD 최소 · 겹침 · 터치 타깃 · 가독성)

- **대상 앱**: 치즈냥 베이커리 (`com.studioashbell.cheesecatbakery`) — iOS/Android 가로 전용(`sensorLandscape` / `UIInterfaceOrientationLandscapeLeft|Right`)
- **핵심 방향**: 차분한 매장 꾸미기·경영 시뮬(반자동 수입 초기 8초당 1코인 · 오프라인 8시간 상한 · 손님 분위기 연출 전용) + 선택형 1분 오븐 러시 미니게임, 메인 2.5D · 교감 3D 리깅 쓰다듬기, **장면 중심 최소 HUD**, 자연스러운 선택형 보상광고만.
- **스타일 규칙**: 전체 파스텔 고정 금지(**앱 아이콘만 파스텔**), 아기 비율 귀여움, 점눈·작은 동공(큰 눈알 금지), 매끈한 텍스처(쇠맛/AI티 금지), 반려된 Tripo GLB 제외.
- **자동 검증 스크립트**: [`tools/mobile_qa_test.mjs`](../tools/mobile_qa_test.mjs) (Playwright 6개 대표 가로 해상도 + 노치/다이나믹아일랜드/홈바 시뮬레이션)

---

## 1. 대표 iOS / Android 가로 해상도 실측표 (`tools/mobile_qa_test.mjs`)

> `www/js/main.js` 의 `fit()` 이 `1280×720`(16:9) 논리 영역을 화면 중앙에 맞추고(`scale = min(innerWidth/1280, innerHeight/720)`), 남는 좌우/상하를 배경(`drawSideDecor`)으로 풀스크린 확장하며, CSS 변수 `--sl/--sr/--st/--sb` 로 세이프에어리어 인셋을 전달합니다.

| 기기 프로파일 | 가로 뷰포트 (CSS px) | 시뮬레이션 인셋 (`L / R / T / B`) | `scale` | 풀스크린 | 타이틀 Safe | HUD Safe / 비겹침 | HUD 점유율 | 사진 모드 Safe | 패널(상점·교감) Safe | 최소 터치 높이 (CSS px) | 최소 HUD 폰트 (CSS px) | 오류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| iPhone SE 3rd (16:9) | `667×375` | `0 / 0 / 0 / 0` | `0.5208` | **PASS** | **PASS** | **PASS / PASS** | `4.46%` | **PASS** | **PASS / PASS** | `27.1px` *(개선 전 20.0)* | `10.4px` | `0` |
| iPhone 15 / 16 Pro (Dynamic Island) | `852×393` | `59 / 59 / 0 / 21` | `0.5458` | **PASS** | **PASS** *(수정 전 FAIL)* | **PASS / PASS** | `3.66%` | **PASS** *(수정 전 FAIL)* | **PASS / PASS** | `28.4px` *(개선 전 21.0)* | `10.9px` | `0` |
| iPhone 16 Pro Max (Dynamic Island) | `956×440` | `62 / 62 / 0 / 21` | `0.6111` | **PASS** | **PASS** *(수정 전 FAIL)* | **PASS / PASS** | `3.65%` | **PASS** *(수정 전 FAIL)* | **PASS / PASS** | `31.8px` *(개선 전 23.5)* | `12.2px` | `0` |
| Galaxy S24 / Pixel 9 (Punch-hole) | `915×412` | `48 / 0 / 0 / 24` | `0.5722` | **PASS** | **PASS** *(수정 전 FAIL)* | **PASS / PASS** | `3.57%` | **PASS** *(수정 전 FAIL)* | **PASS / PASS** | `29.8px` *(개선 전 22.0)* | `11.4px` | `0` |
| 16:9 펀치홀 스트레스 | `800×450` | `44 / 0 / 0 / 20` | `0.6250` | **PASS** | **PASS** | **PASS / PASS** | `4.46%` | **PASS** *(수정 전 FAIL)* | **PASS / PASS** | `32.5px` *(개선 전 24.0)* | `12.5px` | `0` |
| iPad Landscape (4:3) | `1024×768` | `0 / 0 / 24 / 20` | `0.8000` | **PASS** | **PASS** | **PASS / PASS** | `3.35%` | **PASS** | **PASS / PASS** | `41.6px` *(개선 전 30.7)* | `16.0px` | `0` |

---

## 2. 코드 점검 결과 & 이번 브랜치에서 해소한 결함 (`www/css/style.css`)

> 아래 수정은 `PR #14 (claude/semi-auto-core)` 가 수정한 `.goal`(L297) · `v0.7` 하단 블록(L346+)을 건드리지 않도록 작성했으며, 3-way `git merge-file` 기준 **PR #14와 충돌 0건**을 확인했습니다.

| # | 발견 결함 | 영향 기기 | 원인 코드 | 적용한 수정 (`www/css/style.css`) | 상태 |
| --- | --- | --- | --- | --- | --- |
| 1 | **사진 모드 UI 세이프에어리어 침범** (`.photo-bar` -11~-16px, `.shutter` -6~-11px, 16:9 펀치홀 `.photo-exit` 잘림) | iPhone 15/16 Pro, Pro Max, Galaxy S24, 16:9 Cutout | `#layer-pop > .photo-ui { inset: 0; }` 가 `--st/--sr/--sb/--sl` 미반영 | `inset: max(0px, calc(var(--st) - var(--oy))) ...` 로 4방향 세이프에어리어 반영 | **수정 완료 · PASS** |
| 2 | **타이틀 인트로 아트가 하단 홈바 침범** (`.title-art` 하단 -3.6~-5.8px) | iPhone 15/16 Pro, Pro Max, Galaxy S24 | `#title` 세이프에어리어 패딩 부재 + `.title-art` 고정 `height: 640px` | `#title` 에 4방향 `padding: var(--st) var(--sr) var(--sb) var(--sl)` + `#title .title-art { max-height: calc(100% - 48px); aspect-ratio: 3/4; }` | **수정 완료 · PASS** |
| 3 | **토스트 및 일반 패널의 세이프에어리어 경계 미보장** | 노치/좁은 가로 기기 | `#toasts` 좌우 인셋 미지정, `.panel`(상점·이웃·설정 등) `max-width`/`max-height` 미지정 | `#toasts` 4방향 인셋 적용, `.panel` 에 `max-width: calc(100% - 32px); max-height: min(640px, calc(100% - 24px))` 적용 | **수정 완료 · PASS** |
| 4 | **HUD/닫기 버튼 터치 타깃 과소** (iPhone SE `20px`, 15 Pro `21px`) & 메뉴 오버플로 위험 | 전 휴대폰 가로 해상도 | `.pill` 42px, `.hud-btn` 48px, `.hud-round` 50px, `.x` 48px (× `scale 0.52~0.61`) | `.pill` 52px, `.hud-btn` 54px(`flex: none`), `.hud-round` 60px, `.x` 56px, `.hud-menu` `max-height` 안전 스크롤 적용 (`minTouchPx` 20→27.1px, 21→28.4px; HUD 점유율 3.35~4.46% 유지) | **1차 개선 완료 · PASS** |

---

## 3. 항목별 상세 모바일 QA 체크리스트

### A. 가로 풀스크린 & 세이프에어리어 (노치 / 다이나믹아일랜드 / 펀치홀 / 홈바)
- [x] `www/index.html` `viewport-fit=cover` 선언 (`verify-mobile-setup.py` + `mobile_qa_test.mjs`)
- [x] `www/css/style.css` `:root` 4방향 `env(safe-area-inset-*)` 선언 및 `main.js` `fit()` → `--sl/--sr/--st/--sb` 변환
- [x] `#scene` 캔버스가 6개 대표 비율(16:9 · 19.5:9 · 20:9 · 4:3)에서 좌우·상하 0px 여백 풀스크린 커버 (`drawSideDecor` 확장)
- [x] `#title`, `#hud`, `#hud-menu`, `#toasts`, `.photo-ui`, `.panel-wrap`/`.panel` 전 영역 세이프에어리어 내부 배치 (`mobile_qa_test.mjs` 6/6 PASS)
- [ ] 실기기(iPhone 15/16 Pro · Galaxy S24) 가로 180° 회전(노치 좌↔우 전환) 시 `orientationchange` 200ms 재계산 체감 확인 *(사람/실기기)*

### B. HUD 최소 원칙 & 겹침 방지
- [x] 기본 화면 HUD 점유율 **3.35% ~ 4.46%** (`< 12%` 기준 충족 — 골드/젤리, 우상단 원형 메뉴 1개, 목표 바 1줄)
- [x] 6초 무조작 시 `#hud.idle { opacity: .5; }` 로 장면(베이커리·고양이) 중심 유지
- [x] `.hud-left`, `.hud-right`, `#goal`, 열린 `#hud-menu` 간 겹침 0건 (`mobile_qa_test.mjs` PASS)
- [ ] **후속 권고 (PR #14 통합 후 점검)**: PR #14 에서 `#goal` 이 상단 중앙(`top: 14px`)으로 이동했으므로, 좁은 가로(iPhone SE `667×375`)에서 젤리 필 + 수익률 표기(`.pill .rate`) 활성화 시 `.hud-left` ↔ `#goal` 간격이 8px 이상 유지되는지 PR #14 통합 직후 `mobile_qa_test.mjs` 로 재검증 필요

### C. 말풍선 · 이름표 · 손님 겹침
- [x] 손님 겹침 0 동선 (`BROWSE_SPOTS` 고유 배정 + `separate`/`walkTo`, `tools/customer_test.mjs` `standOverlap=0`, `dupSpot=0`, `outOfFloor=0`)
- [x] 손님 말풍선 겹침 방지 스택(`drawCustomerBubbles` lift + 연장 꼬리) 및 내 고양이 `CAT_ZONE` 분리 + 머리 위 `drawCatLabel`
- [ ] **후속 권고 (PR #14 통합 후 점검)**: `render.js` 의 `speech()` / `drawHint()` 좌우 클램프가 `VIEW.sl`/`VIEW.sr` 를 반영하도록(16:9 노치 기기 가장자리 대비) PR #14 `render.js` 병합 시 함께 보강 권장 (`world.js`/`render.js` PR #14 충돌 방지를 위해 현 PR에서는 미수정)

### D. 터치 타깃 크기 (Apple HIG 44pt / Material 48dp 대비)
- [x] 1차 개선으로 휴대폰 가로 최소 HUD/메뉴 버튼 높이 `27.1 ~ 32.5 CSS px`(iPad `41.6px`), 닫기 버튼 `.x` `29.2 ~ 44.8 CSS px`, 셔터 `47.9 ~ 73.6 CSS px` 확보 (장면 중심 최소 HUD 점유율 `< 4.5%` 유지)
- [ ] **후속 개선 권고 (PR #14 통합 후)**: 1280×720 캔버스 스케일(`0.52~0.61`) 특성상 시각적 크기를 44 CSS px로 키우면 HUD가 과도해지므로, 핵심 원형 버튼(`.hud-round`, `.x`, `.mini`, `.chip`)에 투명 히트 영역 확장(`::after { inset: -8px; }` 또는 `min-width/min-height`)을 적용해 **시각 크기는 차분하게 유지하면서 터치 인식 영역만 44pt 근접**시키는 2차 튜닝 권장

### E. 텍스트 가독성 & 넘침
- [x] HUD 주요 수치/목표/메뉴 텍스트 `scrollWidth <= clientWidth + 2` (0건 넘침, `mobile_qa_test.mjs` PASS)
- [x] 교감 창 `.cat-name h2` 말줄임(`ellipsis`), `.cat-side` 세로 스크롤, `Jua` 폰트 + 외곽선 대비 확인
- [ ] **후속 개선 권고 (PR #14 통합 후)**: `iPhone SE 3rd` (`scale 0.5208`) 기준 `16px` 논리 보조 문구(`.shop-card p`, `.dex small`, `.mini`)는 `8.3 CSS px`, `i.lock` (`11px` 논리)은 `5.7 CSS px` 로 매우 작습니다. 보조 캡션 최소 논리 폰트를 `17~18px`(아이콘 배지 `14px` 이상)로 올리는 타이포 패스를 PR #14 병합 후 진행 권장

---

## 4. 자동 검증 실행 명령

```bash
# 1) 모바일 가로 6개 기기 QA (Playwright)
node tools/mobile_qa_test.mjs

# 2) 손님 겹침 0 · 바닥 동선 불변식
node tools/customer_test.mjs

# 3) 설정·문서·세이프에어리어 정적 감사 (strict)
python3 docs/scripts/verify-mobile-setup.py
```
