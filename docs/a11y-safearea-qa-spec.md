# 접근성(A11y) · 세이프에어리어 보완 QA 스펙

> **[감사 · 스펙 전용 — 기존 수치·코드 미수정]**
> `치즈냥 베이커리` (`com.studioashbell.cheesecatbakery`, iOS/Android 가로형 힐링 고양이 타이쿤 · 차분한 꾸미기·경영 반자동 8초/1코인, 오프라인 8시간 상한 · 선택형 3분 오븐 러시 미니게임 · 선택형 보상광고만 · 아이콘만 파스텔)의 **기존 레이아웃 테스트에서 아직 다루지 않은 접근성(ARIA · 명도 대비 · 동작 줄이기 · 포커스) 및 세이프에어리어(회전 · 히트 영역) QA 기준**을 정의합니다.

---

## 1. 실제 코드 접근성 감사 결과 (`www/index.html`, `www/css/style.css`, `www/js/ui/*.js`)

| 점검 영역 | 현재 코드 실측 | 판정 | 보완 기준 (코드 반영 시 체크) |
| :--- | :--- | :-: | :--- |
| **ARIA · 시맨틱 라벨** | `www/index.html` + `www/js/ui/*.js` 전체 `aria-*` **0건**, `role=` **0건** | **GAP** | 아이콘 전용 버튼(`#btn-menu`, `.x`, `.shutter`)에 `aria-label` 부여, `#btn-menu` 에 `aria-expanded` 연동, `.panel`/`.modal` 에 `role="dialog" aria-modal="true"`, `#toasts` 에 `aria-live="polite"`, `#title` 은 키보드/스위치 접근 가능한 버튼 요소 또는 `role="button" tabindex="0"` 제공 |
| **동작 줄이기 (`prefers-reduced-motion`)** | `www/css/style.css` 내 `@media (prefers-reduced-motion: reduce)` **0건** *(8개 `@keyframes`: `blink`, `glow`, `goalbob`, `pop`, `toast`, `flash`, `heart`, `breathe` 무제한 실행)* | **GAP** | `@media (prefers-reduced-motion: reduce)` 에서 `blink`/`glow`/`goalbob`/`breathe` 무한 애니메이션 정지 및 `flash` 불투명도 완화 (`polish/` 의 `reduced` 옵션과 일치) |
| **명도 대비 (WCAG 2.1)** | 주요 본문(`#7a4e36` on `#fffaf0` = **`6.79:1`**, `#7a4e36` on `#ffd45e` = **`4.99:1`**) PASS; 보조/배지 색 일부 미달(§2 표 참조) | **부분 GAP** | 흰 글자 배지(`.x`, `.goal-tag`, `.chip.on`, `.tag`)의 배경 채도/명도 조정 또는 진한 잉크(`#7a4e36`) 텍스트 전환으로 **최소 4.5:1(대형 텍스트/UI 3.0:1)** 확보 |
| **포커스 가시성 & 모달 트랩** | `#name-input { outline: none; }`, 모달 열림 시 배경 포커스/Escape 닫기 미지원 | **GAP** | `:focus-visible { outline: 3px solid #7a4e36; outline-offset: 2px; }` 추가, 모달 오픈 시 내부 첫 포커스 이동 및 `Escape`/Android 뒤로가기 닫기 연동 |
| **색각 이상(Colorblind) 구분** | 오븐 러시 탄 빵/정상 빵, 재료 부족(`.warn`), 청결도 막대 등 색상 신호 다수 | **점검 필요** | 색상만으로 상태를 전달하지 않고 **아이콘·패턴·텍스트(`×`, `!`, `부족`) 병행** 유지 |

---

## 2. 실제 CSS 팔레트 WCAG 2.1 명도 대비 실측표 (`www/css/style.css`)

> `tools/i18n_a11y_audit_test.mjs` 에서 동일 공식(WCAG 2.1 상대 휘도)으로 자동 검증합니다.

| 조합 (전경 / 배경) | 사용처 | 실측 대비율 | WCAG 2.1 AA 기준 | 조치 권고 |
| :--- | :--- | :-: | :-: | :--- |
| `--ink (#7a4e36)` / `--cream (#fffaf0)` | 본문, HUD 수치, 패널 기본 텍스트 | **`6.79:1`** | **PASS** (≥ 4.5:1) | 유지 |
| `--ink (#7a4e36)` / `--butter (#ffd45e)` | 기본 CTA `.btn` | **`4.99:1`** | **PASS** (≥ 4.5:1) | 유지 |
| `#a47a60` / `--cream (#fffaf0)` | `.fx-line`, `.hire-card p`, `.goal small` | **`3.65:1`** | 대형/UI PASS · 일반 WARN | `#855d45` (`5.1:1`) 로 1단계 어둡게 권장 |
| `#e0806c` / `--cream (#fffaf0)` | 고양이 이름표 강조 | **`2.70:1`** | FAIL (< 3.0:1) | 캔버스 흰 외곽선 외 DOM 텍스트는 `#b8513e` (`4.6:1`) 권장 |
| `--rose (#f08a7c)` / `--cream (#fffaf0)` | `.warn`, `.fx-line.next` | **`2.34:1`** | FAIL (< 3.0:1) | 경고 문구는 `#c24436` (`5.0:1`) 권장 |
| `#b39a88` / `--cream (#fffaf0)` | `.shop-foot`, 잠긴 카드 캡션 | **`2.56:1`** | FAIL (< 3.0:1) | 비활성 장식 외 안내 텍스트는 `#7d6452` (`4.8:1`) 권장 |
| `#ffffff` / `--pink (#f9b3ad)` | `.x` 닫기, `.goal-tag`, `.chip.on` | **`1.74:1`** | **FAIL** | 글자색을 `--ink (#7a4e36)` (`4.4:1`) 또는 배경을 `#c95d57` (`4.5:1`) 로 보완 권장 |
| `#ffffff` / `--mint (#a9d195)` | `.tag` (보유 중 배지) | **`1.72:1`** | **FAIL** | 글자색을 `#3b5a2d` (`5.4:1`) 또는 배경을 `#4d7d38` (`4.8:1`) 로 보완 권장 |

---

## 3. 터치 타깃 · 노치/홈인디케이터 · 최소 HUD 보완 QA 체크리스트

### A. 터치 타깃 크기 & 간격 (Apple HIG 44pt / Material 48dp vs 장면 중심 최소 HUD)
- [ ] **시각 크기 vs 히트 영역 분리 원칙**: `1280×720` 캔버스 스케일(`iPhone SE 0.52` ~ `Pro Max 0.61`)에서 시각 크기를 44pt 로 키우면 최소 HUD 원칙이 깨지므로, 원형/소형 버튼(`.hud-round`, `.x`, `.mini`, `.chip`)은 **투명 히트 패딩(`::after { content:''; position:absolute; inset:-8px; }`)** 으로 터치 판정만 `≥ 44×44 CSS px` 에 근접시키고 시각 크기는 차분하게 유지한다.
- [ ] **인접 터치 오탭 방지**: `.hud-left` 내 골드/젤리 필, `.hud-menu` 항목, `.photo-bar .chip`, `.bake-item` 간 **최소 `6~8 CSS px` 간격** 확보.
- [ ] **한 손/엄지 가로 파지 검증**: 좌측 엄지(고양이·재료·꾸미기) 및 우측 엄지(메뉴·셔터·3분 오븐 러시 6칸) 도달 범위에서 핵심 버튼이 손바닥에 가리지 않음.

### B. 노치 · 다이나믹아일랜드 · 홈인디케이터 (180° 가로 회전 & 안전영역)
- [x] `www/index.html` `viewport-fit=cover` 및 `www/css/style.css` 4방향 `env(safe-area-inset-*)` 선언 (오프라인 테스트 자동 검증).
- [x] `#hud` 4방향 인셋 및 `#hud.idle { opacity: .5; }` 최소 HUD 유지 (오프라인 테스트 자동 검증).
- [ ] **180° 가로 반전 실기기 점검**: iPhone 15/16 Pro · Galaxy S24 에서 좌측 노치 ↔ 우측 노치로 180° 회전 시 `fit()` 재계산 후 `.hud-left`, `.hud-right`, `#goal`, `.photo-exit`, `.shutter`, `HUD_GOLD` 코인 비행 목적지가 노치/펀치홀·홈바를 침범하지 않음.
- [ ] **시스템 제스처 충돌 방지**: 화면 하단 `21~24 CSS px` (홈 인디케이터/안드로이드 제스처 바) 및 좌우 가장자리 `16 CSS px` (안드로이드 뒤로가기 스와이프 영역) 안에 드래그·연타 핵심 컨트롤(오븐 러시 6칸, 교감 쓰다듬기 중앙 영역)이 걸치지 않음.

### C. 최소 HUD & 힐링 감성 유지
- [ ] 메인 씬에서 상시 노출 HUD 는 **골드(+수익률·젤리)**, **우상단 메뉴 버튼 1개**, **목표 1줄** 이하 유지(점유율 `< 12%`, 현재 실측 `3.35~4.74%`).
- [ ] 선택형 보상광고 배너/전단지는 **중앙 씬과 고양이 얼굴을 가리지 않고** 문/메뉴 내부 등 자연스러운 위치에만 노출(강제 전면/배너 광고 0건).
- [ ] **색감 원칙 준수**: 전체 파스텔톤 고정 금지(**앱 아이콘만 파스텔**), 인게임 UI·캐릭터는 가독성과 대비가 살아 있는 따뜻한 게임 에셋 톤 유지.
