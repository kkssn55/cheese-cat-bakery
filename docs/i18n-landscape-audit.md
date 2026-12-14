# 로컬라이제이션(한/영/일) 문자열 감사 · 가로형 UI 길이/HUD 겹침 리스크 보고서

> **[감사 · 스펙 전용 — 기존 수치·코드 미수정]**
> `치즈냥 베이커리` (`com.studioashbell.cheesecatbakery`, iOS/Android 가로형 힐링 고양이 타이쿤 · 20대 여성·캣맘 타깃 · 차분한 꾸미기·경영 반자동 8초당 1코인 / 오프라인 8시간 상한 · 선택형 3분 오븐 러시 미니게임 · 선택형 보상광고만 · 전체 파스텔 고정 금지, 아이콘만 파스텔)의 다국어(KO/EN/JA) 대응 사전 감사 문서입니다.

---

## 1. 코드베이스 하드코딩 문자열 전수 감사 (`www/`, `origin/main` 실측)

- **현재 상태**: 런타임 i18n 사전 파일(`i18n/{ko,en,ja}.json`) 및 키 조회 함수(`t(key)`) **미구현**.
- **실측 규모**: 총 **27개 파일**, **499개 한국어 문자열 리터럴**이 코드에 직접 하드코딩되어 있으며, 영어(`en`)·일본어(`ja`) 런타임 키는 **0건**입니다.

| 순위 | 경로 | 하드코딩 한국어 수 | 주요 영역 | 다국어화 우선순위 |
| :-: | :--- | :-: | :--- | :---: |
| 1 | `www/js/ui/ui.js` | **118** | HUD 메뉴, 목표 바, 팝오버, 교감 창, 설정, 오프라인 정산 | **P0** |
| 2 | `www/js/ui/meta_ui.js` | **61** | 상점, 냥패스, 출석, 일일 미션, 이벤트, 알바생/확장 | **P0** |
| 3 | `www/js/ui/social_ui.js` | **51** | 이웃 방문, 랭킹, Google/Apple 로그인 유도, 계정 관리 | **P0** |
| 4 | `www/js/data/meta.js` | **39** | 알바생 역할/설명, 가게 단계, 테마, 미션, 이벤트명 | **P0** |
| 5 | `www/js/data/cat.js` | **36** | 간식, 액세서리, 포토카드 제목/문구 | **P1** |
| 6 | `www/js/game/world.js` | **25** | 고양이/직원 말풍선, 힌트 안내, 부유 텍스트 | **P1** |
| 7 | `www/js/ui/minigames.js` *(+ PR #14 `ovenrush.js`)* | **21+** | 선택형 3분 오븐 러시·놀이 미니게임 안내/점수/행동력 | **P0** |
| 8 | `www/js/data/goals.js` / `products.js` / `customers.js` | **19 / 19 / 16** | 초반 목표, 확정형 IAP 8종 설명, 손님 도감 | **P0~P1** |
| 9 | `www/js/game/online.js` / `ui/photo.js` / `core/rules.js` | **16 / 14 / 10** | 계정 복원 확인 모달, 사진 모드 필터/프레임, 기분 라벨 | **P1** |
| 10 | `www/js/data/breads.js` / `staff.js` / `index.html` | **9 / 9 / 4** | 빵/재료명, 정직원명, 타이틀/로딩 문구 | **P1** |

- **폰트 폴백 감사 (`www/css/style.css:10`)**:
  - 현재 `font-family: 'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif;` 로 한국어·라틴만 명시.
  - **일본어(JA) 누락**: 히라가나·가타카나·한자 렌더링 일관성을 위해 다국어 도입 시 `'Hiragino Maru Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', 'Yu Gothic'` 폴백 체인 추가 필요.

---

## 2. 가로형 UI 슬롯별 한/영/일 길이 상한 & HUD 겹침 리스크 표

> 기준: 최소 가로 뷰포트 **iPhone SE 3rd (`667×375`, `scale 0.5208`)** 및 **Dynamic Island (`852×393`, `sal/sar 59px`)**, 장면 중심 최소 HUD 원칙(점유율 `< 12%`) 유지.

| UI 슬롯 / 셀렉터 | 현재 제약 (`style.css`) | 겹침·잘림 리스크 (EN/JA 확장 시) | KO 상한 | EN 상한 | JA 상한 | 안전 대응 권고 |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **우상단 메뉴 버튼** (`.hud-menu .hud-btn`) | `white-space: nowrap`, `width: max-content` | 영문(`Part-Timers`, `Expand Shop`)은 한글 대비 폭 1.7~2.2배 증가 → 우측 씬 영역 침범 | 6자 | 12자 | 7자 | 단축 용어 사용(`Shop`, `Gifts`, `Play`, `Expand`, `Staff`, `Settings`) + `max-width: 240px; text-overflow: ellipsis` |
| **목표 바** (`#goal`, PR #14 상단 중앙 `top: 14px`) | `width: max-content`, `height: 54px` | 좁은 가로(`667px`)에서 좌측 골드+수익률(`+N/8s`)+젤리 필과 **상단 중앙 `#goal` 충돌 위험** | 16자 | 26자 | 18자 | `max-width: calc(100% - 420px)` + `#goal-text` 말줄임(`ellipsis`) + 동사형 단축(`Tap to claim!`) |
| **고양이 이름표** (`.cat-name h2`, `drawCatLabel`) | `cat-name h2` 말줄임 적용, 캔버스 `drawCatLabel` 중앙 정렬 | 영문 8자(`W` 등 넓은 글자) + `Lv.10` 조합 시 좌우 노치 인셋 근처 밀림 | 8자 | 10자 | 8자 | 입력 `maxlength` 로케일별 8~10자 유지 + 캔버스 `VIEW.sl`/`VIEW.sr` 클램프 유지 |
| **꾸미기/상점 카드 제목** (`.decor-card b`, `.shop-card b`) | PR #14 `.decor-card b` 에 `white-space: nowrap` | 영문 2단어(`Strawberry Cake`, `Cozy Flower Pot`) 시 4열 그리드 카드 폭 초과 | 8자 | 15자 | 9자 | `white-space: normal; line-height: 1.15` 허용 또는 2줄 클램프(`-webkit-line-clamp: 2`) |
| **3분 오븐 러시 주문 말풍선** (`.rush-bubble`) | 1줄 `flex`, `height: 76px` | 영문 빵 이름 + 수량(`Croissant ×3`) 시 가로 확장 | 10자 | 16자 | 10자 | 빵 아이콘 + `×N` 중심 표기(텍스트 의존 최소화) |
| **사진 모드 상단 팁** (`.photo-tip`) | `width: max-content`, `top: 14px` | 긴 영문 안내 문구 시 좌측 `.photo-exit` 버튼과 겹침 위험 | 22자 | 36자 | 22자 | `max-width: calc(100% - 260px)` + 간결한 아이콘 팁(`Drag to pan · Pinch to zoom`) |
| **선택형 보상광고 · 계정 삭제 버튼** | `.btn`, `.ad-skip`, `.modal` | 영문 장문 시 모달 버튼 2개 가로 넘침 | 14자 | 22자 | 14자 | CTA 는 2~3단어 유지(`Watch Ad (2×)`, `Delete Account`), 상세 설명은 `.modal-msg` 본문으로 분리 |

---

## 3. 한/영/일 핵심 HUD·신코어 키 시드 규격 (`tools/i18n_a11y_audit_test.mjs` 자동 검증)

> 아래 18개 핵심 네임스페이스 키는 `tools/i18n_a11y_audit_test.mjs` 에서 **3개 언어 누락 0건** 및 **슬롯별 최대 글자 수 상한**을 오프라인으로 자동 검증합니다.

| 키 | 슬롯 상한 (KO/EN/JA) | 한국어 (KO) | English (EN) | 日本語 (JA) |
| :--- | :---: | :--- | :--- | :--- |
| `hud.menu.photo` | 6 / 12 / 7 | 사진 | Photo | 写真 |
| `hud.menu.album` | 6 / 12 / 7 | 앨범 | Album | アルバム |
| `hud.menu.shop` | 6 / 12 / 7 | 상점 | Shop | ショップ |
| `hud.menu.events` | 6 / 12 / 7 | 선물 | Gifts | ギフト |
| `hud.menu.play` | 6 / 12 / 7 | 놀이 | Play | あそぶ |
| `hud.menu.social` | 6 / 12 / 7 | 이웃 | Visits | お隣さん |
| `hud.menu.expand` | 6 / 12 / 7 | 가게 확장 | Expand | お店拡張 |
| `hud.menu.helpers` | 6 / 12 / 7 | 알바생 | Helpers | バイト |
| `hud.menu.settings` | 6 / 12 / 7 | 설정 | Settings | 設定 |
| `hud.goal.tag` | 4 / 8 / 5 | 할 일 | Goal | 目標 |
| `hud.goal.claim` | 16 / 26 / 18 | 완료! 톡해서 보상 받기 | Done! Tap to claim | 完了！タップで受取 |
| `idle.tick.rate` | 10 / 12 / 10 | +{n}/8초 | +{n}/8s | +{n}/8秒 |
| `idle.offline.title` | 14 / 22 / 14 | 다녀오셨어요! | Welcome back! | おかえりなさい！ |
| `idle.offline.cap` | 18 / 28 / 18 | 최대 8시간 정산 | Up to 8h offline | 最大8時間分 |
| `rush.title` | 12 / 20 / 12 | 3분 오븐 러시 | 3-Min Oven Rush | 3分オーブンラッシュ |
| `ad.optional.double` | 14 / 22 / 14 | 광고 보고 2배 | Watch Ad (2×) | 広告を見て2倍 |
| `account.link` | 14 / 22 / 14 | 계정 연결 | Link Account | アカウント連携 |
| `account.delete` | 14 / 22 / 14 | 계정 탈퇴 | Delete Account | アカウント削除 |
