# Capacitor · Android/iOS 빌드 검증 & 앱 식별자 · 코드 감사 보고서 (v0.5.0)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`) — **iOS/Android 가로형 힐링 고양이 베이커리 경영 시뮬레이션 앱**
> **감사 기준 커밋**: `origin/main` @ `429d1ee` (v0.5.0) + **PR #11 `v0.6.0` (`88c6edb`) 대조 완료** (2026-12-13 재검증 완료 · 이슈 #2/#3 종료)
> **연계 문서**: [열린 PR 병합 충돌 감사 · 순서 체크리스트](./pr-merge-coordination.md) · [출시 전 잔여 5건 선행 스펙](./release-remediation-specs.md)
> **작업 방식**: `AGENTS.md` 규칙 준수 — PR #8 브랜치(`antigravity/mobile-qa-store-prep`)에 `docs/`만 갱신하며, 격리 워크트리(`origin/main`)와 CI 빌드 아티팩트 바이너리(`app-debug.apk`, `app-release.aab`)에서 실제 검증 수행.
> **관련 이슈**: `#2`(종료), `#3`(종료), `#4`(IAP), `#5`(AdMob), `#6`(Firebase), `#7`(임시 아트 교체 · 기존 Tripo 고양이 GLB 반려)

---

## 1. 실제 실행한 빌드 · 테스트 · 바이너리 검증 결과 (`main @ 429d1ee` + PR #11 `88c6edb` 재검증)

### 1.1 로컬 격리 워크트리 실행 결과 (`nvm` **Node `v24.24.0`** 전환 + `/opt/ms-playwright` 연동)

| 검증 항목 | 실행 명령 (격리 워크트리 `origin/main`) | 결과 | 상세 내용 |
| :--- | :--- | :---: | :--- |
| **패키지 설치 (Node 24)** | `npm ci` (Node `v24.24.0`, npm `11.21.3`) | **PASS** | 223개 패키지 설치, `EBADENGINE` 경고 0건. *(참고: `@capacitor/assets@3.0.5`의 `sharp@0.32.6` 스크립트 차단 경고는 `@capacitor/assets@^4` 업그레이드 시 해소)* |
| **Capacitor Android 동기화** | `npx cap sync android` (Node 24, 재검증) | **PASS (0.162s)** | `www/` → `android/app/src/main/assets/public` 복사 완료, 공식 플러그인 6종(`app`, `filesystem`, `haptics`, `share`, `splash-screen`, `status-bar`) 동기화 유효 확인. |
| **Capacitor Doctor 점검** | `npx cap doctor android` (Node 24, 재검증) | **PASS** | `@capacitor/{cli,core,android,ios}@9.2.0` 일치, `[success] Android looking great! 👌`. |
| **JS/MJS 구문 전수 검사** | `node --check` (`www/js/**`, `firebase/functions/*.js`, `tools/**/*.mjs`) | **PASS (43/43)** | 번들러 없는 ES 모듈 43개 파일 모두 구문 오류 0건. |
| **서버 이상 감지 단위 테스트** | `node --test firebase/functions/detect.test.js` (재검증) | **PASS (2/2)** | `정상 플레이는 걸리지 않는다`, `골드 · 젤리 조작을 잡는다` 모두 통과(110ms). |
| **온라인 흐름 Playwright 테스트** | `PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright NODE_PATH=/tmp/pw-node/node_modules node tools/online_test.mjs` | **PASS (6/6)** | 게스트 시작, 클라우드 세이브·가게 프로필, 이웃 방문/좋아요, 랭킹, 오류 로그 전송, 콘솔 오류 0건 모두 통과. |
| **핵심 루프 Playwright 스모크 테스트** | `... node tools/smoke_test.mjs` | **12/13 PASS (Step 13 타이밍 실패)** | 12개 핵심 루프 단계 통과. Step 13(`#ad-skip` 후 300ms 대기 → `s.ovenSlots[0].remain`)에서 `Cannot read properties of null (reading 'remain')` 발생 — 광고 스킵으로 완성된 빵을 알바/직원이 300ms 안에 진열대로 즉시 옮기며 `ovenSlots[0]`이 `null`이 되는 테스트 레이스 현상 확인(메인 코드 미수정, 리포트만 기록). |
| **모바일 설정·코드 Strict 검증** | `python3 docs/scripts/verify-mobile-setup.py` (**strict**) | **PASS (exit 0)** | 문서·템플릿 8종 + 앱 코드 식별자·가로형·세이프에어리어·풀스크린·아이콘/스플래시·반려 Tripo GLB 미등록 전부 PASS (선결 보완 경고 5건 별도 출력). |
| **로컬 Gradle 직접 빌드** | `cd android && ./gradlew assembleDebug bundleRelease` | **로컬 제약 → CI 바이너리 검증으로 대체 완료** | 로컬 VM은 Maven Central HTTP 429 레이트 리밋 + `compileSdk 37` 미설치(`api34..36`만 보유) → 아래 §1.2에서 실제 CI 산출물 APK/AAB(`main` v0.5.0 & PR #11 v0.6.0)를 내려받아 바이너리 레벨 검증 완료. |

### 1.2 GitHub Actions 실빌드 & 다운로드 바이너리 직접 검증 (`main` v0.5.0 & PR #11 v0.6.0)

| 워크플로우 / 아티팩트 | Run ID | 상태 | 실제 바이너리 / 로그 검증 결과 |
| :--- | :---: | :---: | :--- |
| **Android (`main` v0.5.0)** | [`49090766973`](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49090766973) | **SUCCESS** | `aapt2` + ZIP 재실측: `package='com.studioashbell.cheesecatbakery'`, `versionName='0.5.0'`, `versionCode='952547'`, `minSdk='26'`, `targetSdk='37'`, `screenOrientation=6(sensorLandscape)`, `APK=12,361KB` / `AAB=7,846KB`, **`.so=0`(16KB 자동 충족)**, `assets/public=61`, **`AAB sigs=[]`(미서명)** ✅ |
| **Android (PR #11 v0.6.0)** | [`49095565799`](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49095565799) | **SUCCESS** | `aapt2` + ZIP 실측: `package='com.studioashbell.cheesecatbakery'`, `versionName='0.6.0'`, `versionCode='952598'`, `minSdk='26'`, `targetSdk='37'`, `screenOrientation=6(sensorLandscape)`, `APK=12,374KB` / `AAB=7,857KB`, **`.so=0`(16KB 자동 충족)**, `assets/public=62`(`intro.js` 포함), **`AAB sigs=[]`(미서명)** ✅ |
| **iOS · TestFlight (`main` v0.5.0 / PR #11 v0.6.0)** | [`49090767006`](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49090767006) / [`49095565783`](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49095565783) | **SUCCESS** | Xcode 27.2 (`iOS 27.2 SDK`) 러너에서 `com.studioashbell.cheesecatbakery` v0.5.0 및 PR #11 v0.6.0 (빌드 `202612130958`) 모두 `** EXPORT SUCCEEDED **` 업로드 확인 ✅ |

---

## 2. 앱 식별자 전수 재감사표 (이슈 #3 — ✅ 통일 완료)

`5762b21` / `429d1ee`에서 앱 식별자 통일이 완료되어, 현재 `main` 기준 **문서·코드·Android·iOS·TestFlight 전 구간이 `com.studioashbell.cheesecatbakery`로 100% 일치**합니다.

| 영역 | 파일 경로 | 현재 값 (`main @ 429d1ee`) | 상태 |
| :--- | :--- | :--- | :---: |
| **App Store Connect (실업로드)** | TestFlight #49090767006 (`Xcode 27.2`) | `com.studioashbell.cheesecatbakery` | ✅ 일치 |
| **Capacitor 설정** | `capacitor.config.json:2` (`appId`) | `com.studioashbell.cheesecatbakery` | ✅ 일치 |
| **Android Gradle** | `android/app/build.gradle:11,15` (`namespace`, `applicationId`) | `com.studioashbell.cheesecatbakery` | ✅ 일치 |
| **Android 리소스** | `android/app/src/main/res/values/strings.xml:5-6` | `package_name`, `custom_url_scheme` = `com.studioashbell.cheesecatbakery` | ✅ 일치 |
| **Android Java 패키지** | `android/app/src/main/java/com/studioashbell/cheesecatbakery/MainActivity.java:1` | `package com.studioashbell.cheesecatbakery;` | ✅ 일치 |
| **Android 컴파일 APK/AAB** | CI 아티팩트 `app-debug.apk` / `app-release.aab` | `package="com.studioashbell.cheesecatbakery"` | ✅ 일치 |
| **iOS Xcode 프로젝트** | `ios/App/App.xcodeproj/project.pbxproj:304,325` | `PRODUCT_BUNDLE_IDENTIFIER = com.studioashbell.cheesecatbakery;` | ✅ 일치 |
| **문서 · 템플릿 · 검증 스크립트** | `docs/*.md`, `docs/templates/*`, `docs/scripts/verify-mobile-setup.py` | `com.studioashbell.cheesecatbakery` | ✅ 일치 |

---

## 3. 현재 코드(`main @ 429d1ee`) 기준 재검증 항목 현황

| 점검 항목 | 현재 코드 상태 (`main @ 429d1ee`) | 판정 | 남은 조치 |
| :--- | :--- | :---: | :--- |
| **가로형 고정 (Android / iOS)** | `AndroidManifest.xml` (`sensorLandscape`, 컴파일 값 `6`) · `Info.plist` (`LandscapeLeft`/`Right`, `UIRequiresFullScreen=true`) | ✅ PASS | 완료 |
| **세이프 에어리어 & 풀스크린 양옆 확장** | `viewport-fit=cover`, 4방향 `safe-area-inset-*`, `#hud inset`, `fit()`(`VIEW.ox`, `--sl`/`--sr`), `drawSideDecor`, `catFloorMax()` | ✅ PASS | 실기기 QA 시 1040px 모달 `.x` 버튼과 Dynamic Island 간격 최종 확인 |
| **렌더링 방향 & 반려 Tripo GLB 제외** | 메인 2.5D Live2D식 퍼펫(`puppet.js`), 교감 탭 2.5D 퍼펫(`cat25d.js`, `pet_cat` GLB 등록 시 3D 전환). `props.json`에 반려된 Tripo GLB 미등록 확인 | ✅ PASS | 이슈 #7 신규 리깅 3D 고양이 GLB + 인트로 3D 합류 대기 (**기존 Tripo GLB 사용 금지**) |
| **iOS `PrivacyInfo.xcprivacy`** | `ios/App/App/PrivacyInfo.xcprivacy` **여전히 미존재** | ⚠️ 미해결 | App Store 제출 전 [`docs/templates/PrivacyInfo.xcprivacy`](./templates/PrivacyInfo.xcprivacy) 추가 |
| **Android Adaptive 아이콘 안전원** | `assets/icon-foreground.png` 전경 폭 `820px` > 안전원 `626px` (**여전히 초과**) | ⚠️ 보완 권장 | 차기 아이콘 폴리싱 시 전경을 중앙 ~626px 원 내부로 축소 보정 |
| **냥패스 가격 표기 불일치** | `www/js/ui/meta_ui.js:126` (`'냥패스 열기 ₩9,900'`) vs `products.js:9` (`'₩4,400'`) (**여전히 불일치**) | ⚠️ 이슈 #4 선결 | `PRODUCTS` 동적 참조로 통일 필요 |
| **`summary().paid` 소모성 젤리 누락** | `www/js/game/online.js:76`이 `S.iap` + `nyanPass`만 집계 (**여전히 미집계**) | ⚠️ 이슈 #4/#6 선결 | `gems_s/m/l` 구매 시 `detect.js` `gems_free` 오탐 방지 필요 |
| **인앱 계정 삭제 (Apple 5.1.1(v))** | `cloud.js`에 `deleteAccount` 없음, `firestore.rules` `allow delete` 없음 (**여전히 미구현**) | ⚠️ 이슈 #6 선결 | `deleteAccount` Cloud Function + 설정 내 탈퇴 버튼 + 웹 안내 URL |
| **AdMob 네이티브 스텁** | `www/js/platform/ads.js:9` 미연동 시 `return true` (**여전히 스텁**) | ⚠️ 이슈 #5 선결 | 실제 AdMob SDK 연결 시 실패/중도 종료 `false` 반환 필수 |
| **iOS iPad 지원 범위** | `project.pbxproj` `TARGETED_DEVICE_FAMILY = "1,2"` | ⚠️ 결정 필요 | iPad 유지 시 13" 가로 스크린샷(`2752×2064`) 필수, iPhone 전용 시 `"1"` |

---

## 4. 아이콘 · 스플래시 · 스토어 그래픽 임시본 파이프라인 현황

### 4.1 저장소 기존 아이콘/스플래시 실측 (v0.5.0)
- `assets/icon-only.png` (`1024×1024`, RGB, `#feecd0` 파스텔), `assets/icon-background.png` (`1024×1024`, RGB), `ios/.../AppIcon-512@2x.png` (`1024×1024`, RGB 무알파), `www/assets/img/icon.png` (`512×512`, RGB 458 KB — Play 아이콘 즉시 사용 가능), `assets/splash.png` (`2732×2732`, RGB `#fde3c8`) 모두 규격 충족.
- **파스텔 정책 준수**: 앱 아이콘만 파스텔톤이며, `puppet.js` / `DESIGN.md` 및 본 문서 모두 캐릭터·인게임 에셋은 파스텔 고정 없이 게임 에셋다운 채도·외곽선·명암을 유지하도록 정합화 완료.

### 4.2 임시 스토어 그래픽 산출물 및 제작 파이프라인 (`PROVISIONAL` — 최종 아트 교체 전)

[`docs/scripts/build-store-graphics.py`](./scripts/build-store-graphics.py)를 구축해 기존 `keyart.jpg` + `docs/screenshots/*.png`로 스토어 규격 임시본 9종을 생성·검증해 [`docs/store-assets/provisional/`](./store-assets/provisional/)에 보관했습니다:

| 산출물 (`docs/store-assets/provisional/`) | 규격 / 포맷 / 용량 | 상태 |
| :--- | :---: | :--- |
| `play_feature_graphic_1024x500.png` | `1024 × 500`, RGB PNG (418 KB) | **임시본 PASS** (이슈 #7 최종 아트로 교체 필요) |
| `play_1920x1080_01_bakery.jpg` ~ `04_photo_mode.jpg` (4컷) | `1920 × 1080`, RGB JPEG (359~492 KB) | **임시본 PASS** (5·6컷 이벤트/소셜 16:9 재캡처 및 최종 아트 교체 필요) |
| `ios_69_2868x1320_01_bakery.jpg` ~ `04_photo_mode.jpg` (4컷) | `2868 × 1320`, RGB JPEG (486~623 KB) | **임시본 PASS** (5·6컷 추가, 2컷은 최종 3D 리깅 고양이 교체 후 재캡처) |
