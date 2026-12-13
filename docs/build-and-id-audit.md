# Capacitor · Android/iOS 빌드 검증 & 앱 식별자 전수 감사 보고서

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`)
> **감사 기준 커밋**:
> - `origin/claude/lucid-hopper-mv01od` @ `e466dde` (최신 iOS #11 / Android #8 성공 커밋)
> - `origin/claude/zealous-brown-6gvs0c` @ `7b5c5dc` (PR #1 기준선)
> - `origin/main` @ `01cf767` (문서 기준선)
> **작업 방식**: `AGENTS.md` 규칙 준수 — Claude 브랜치에 커밋하지 않고 별도 격리 워크트리(`/tmp/ccb-wt-lucid`, detached HEAD)에서 읽기 전용 검증 수행.
> **관련 이슈**: `#2` (PR #1 머지), `#3` (앱 식별자 불일치), `#4` (IAP), `#5` (AdMob), `#6` (Firebase), `#7` (임시 아트 교체)

---

## 1. 실제 실행한 빌드 · 정적 검증 결과 (`claude/lucid-hopper-mv01od @ e466dde`)

### 1.1 로컬 격리 워크트리 실행 결과 (Linux VM: Node `v22.23.5`, npm `12.2.2`, OpenJDK `21.0.13`, `ANDROID_HOME=/opt/android-sdk`)

| 검증 항목 | 실행 명령 | 결과 | 상세 내용 / 관찰된 원인 |
| :--- | :--- | :---: | :--- |
| **패키지 설치** | `npm ci` | **PASS** *(경고 2건)* | 223개 패키지 설치 완료(9s). ① `EBADENGINE`: `@capacitor/cli@9.2.0`·앱이 `node >= 24` 요구(로컬 VM은 v22.23.5). ② npm 12가 `@capacitor/assets@3.0.5` 하위 `sharp@0.32.6` install script 차단(`@capacitor/assets@^4` 업그레이드 권장). |
| **JS/MJS 구문 전수 검사** | `node --check` (`www/js/**`, `firebase/functions/*.js`, `tools/**/*.mjs`) | **PASS (41/41)** | 번들러 없는 ES 모듈 41개 파일 모두 구문 오류 0건. |
| **서버 이상 감지 단위 테스트** | `node --test firebase/functions/detect.test.js` | **PASS (2/2)** | `정상 플레이는 걸리지 않는다`, `골드 · 젤리 조작을 잡는다` 2개 테스트 모두 통과(122ms). |
| **브라우저 스모크/온라인 테스트** | `npm test` (`smoke_test.mjs`, `online_test.mjs`) | **BLOCKED (로컬 환경)** | `Cannot find module 'playwright'` — `playwright`가 `package.json` `devDependencies`에 없어 로컬 미설치 환경에서는 실패(CI 러너에서 별도 설치 필요). |
| **Capacitor 동기화** | `npx cap sync android` | **BLOCKED (로컬 환경)** | `[fatal] The Capacitor CLI requires NodeJS >=24.0.0` (Capacitor 9 CLI 하드 체크; GitHub Actions는 Node 24 사용). |
| **Android Gradle 빌드** | `cd android && ./gradlew --no-daemon assembleDebug bundleRelease` | **BLOCKED (로컬 네트워크/SDK)** | Gradle 9.8.2 래퍼 기동 후 `repo.maven.apache.org`에서 `HTTP 429 Too Many Requests` 발생(AGP 9.4.1 의존성 다운로드 제한) + `android/variables.gradle`은 `compileSdkVersion = 37` 요구(로컬 VM에는 `android-34..36`만 설치). |
| **정적/설정/세이프에어리어/에셋 감사** | `python3 docs/scripts/verify-mobile-setup.py --repo-dir /tmp/ccb-wt-lucid --audit-only` | **PASS (경고 4건 포착)** | 가로형 고정, Safe Area, 풀스크린 양옆 확장, 메타데이터 10/10 통과. 경고 4건: ① 이슈 #3 식별자 불일치(5개 파일 7건), ② `PrivacyInfo.xcprivacy` 미존재, ③ `icon-foreground.png` 820px > 안전원 626px, ④ `nyanPass` 가격 표기 불일치(`₩4,400` vs `₩9,900`). |

### 1.2 GitHub Actions 최신 실빌드 검증 확인 (`e466dde`)

| 워크플로우 | Run ID | 상태 | 핵심 확인 로그 |
| :--- | :---: | :---: | :--- |
| **Android · 빌드 / Play 내부 테스트 (#8)** | [`49087878953`](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49087878953) | **SUCCESS** | `assembleDebug bundleRelease` → `BUILD SUCCESSFUL in 1m 42s` (Node 24 + Java 21 러너) |
| **iOS · TestFlight (#11)** | [`49087878936`](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49087878936) | **SUCCESS** | Xcode 27 러너에서 **`대상 앱: 치즈냥 베이커리 (com.studioashbell.cheesecatbakery)`** 확인 → `** EXPORT SUCCEEDED **` (TestFlight 업로드 성공) |

---

## 2. 앱 식별자 전수 Grep 감사표 (이슈 #3)

> **확정 근거**: GitHub Actions **iOS · TestFlight #11 (`49087878936`)** 로그에서 App Store Connect에 실등록·업로드된 앱이 **`com.studioashbell.cheesecatbakery`** 임이 객관적으로 확인되었습니다. 따라서 최종 통일 대상은 **`com.studioashbell.cheesecatbakery`** 입니다.

| 영역 | 파일 경로 | 현재 값 (`e466dde` / `main`) | 일치 여부 | 조치 주체 |
| :--- | :--- | :--- | :---: | :--- |
| **App Store Connect (실제)** | TestFlight #11 (`49087878936`) | **`com.studioashbell.cheesecatbakery`** | **기준값** | 확정 (변경 불가) |
| **Capacitor 설정** | `capacitor.config.json:2` (`appId`) | `com.cheesecat.bakery` | ❌ 불일치 | Claude (코드 통일) |
| **Android Gradle** | `android/app/build.gradle:11` (`namespace`) | `com.cheesecat.bakery` | ❌ 불일치 | Claude (코드 통일) |
| **Android Gradle** | `android/app/build.gradle:15` (`applicationId` 기본값) | `project.findProperty('appId') ?: "com.cheesecat.bakery"` | ❌ 불일치 | Claude (코드 통일) |
| **Android 리소스** | `android/app/src/main/res/values/strings.xml:5-6` | `package_name`, `custom_url_scheme` = `com.cheesecat.bakery` | ❌ 불일치 | Claude (코드 통일) |
| **Android Java 패키지** | `android/app/src/main/java/com/cheesecat/bakery/MainActivity.java:1` | `package com.cheesecat.bakery;` (디렉터리 포함) | ❌ 불일치 | Claude (패키지 이동) |
| **Android Manifest** | `android/app/src/main/AndroidManifest.xml:26` | `${applicationId}.fileprovider` | ✅ 동적 참조 | 유지 |
| **iOS Xcode 프로젝트** | `ios/App/App.xcodeproj/project.pbxproj:304,325` | `PRODUCT_BUNDLE_IDENTIFIER = com.cheesecat.bakery;` | ❌ 불일치 | Claude (코드 통일) |
| **iOS Info.plist** | `ios/App/App/Info.plist:12` | `$(PRODUCT_BUNDLE_IDENTIFIER)` | ✅ 동적 참조 | 유지 |
| **Android CI** | `.github/workflows/android.yml:33,67,82` | `vars.ANDROID_APPLICATION_ID` (`-PappId`) | ⚠️ 변수 미설정 시 구 ID 빌드 | 사람: 변수 `com.studioashbell.cheesecatbakery` 설정 |
| **iOS CI** | `.github/workflows/ios-testflight.yml:74,80` + `tools/ci/asc_resolve.mjs` | ASC에서 `com.studioashbell.cheesecatbakery` 자동 조회 후 `sed` 패치 | ✅ 동작 중 | 변수 `IOS_BUNDLE_ID` 고정 권장 |
| **문서 & 템플릿** | `docs/*.md`, `docs/templates/*`, `docs/scripts/verify-mobile-setup.py` | `com.studioashbell.cheesecatbakery` | ✅ 정합 완료 | Antigravity 완료 |

---

## 3. 가로형 고정 · 세이프 에어리어 · 풀스크린 양옆 잘림 · 코드 QA 점검 결과

| 점검 항목 | 실제 코드 확인 위치 (`e466dde`) | 판정 | 비고 |
| :--- | :--- | :---: | :--- |
| **Android 가로형 고정** | `android/app/src/main/AndroidManifest.xml:15` (`sensorLandscape`) | ✅ PASS | 양방향 가로 고정 확인 (`hardwareAccelerated="true"` 명시 권장) |
| **iOS 가로형 고정** | `ios/App/App/Info.plist:29-38` (`LandscapeLeft`/`Right`, `UIRequiresFullScreen=true`, `UIStatusBarHidden=true`) | ✅ PASS | Portrait 완전 제거됨 |
| **Safe Area 메타/CSS** | `www/index.html:5` (`viewport-fit=cover`), `www/css/style.css:4,17` (`--sal/sar/sat/sab`, `#hud` inset), `www/js/platform/native.js:52` | ✅ PASS | 노치/Dynamic Island 좌·우 및 하단 홈 인디케이터 대응됨 |
| **풀스크린 양옆 잘림 방지** | `www/js/main.js:23-38` (`fit()` 16:9 중앙 + `VIEW.ox`/`--sl`/`--sr`), `www/js/game/render.js:81,88,151` (`drawSideDecor`), `www/js/game/layout.js:9-10` (`safeBottom`, `catFloorMax`) | ✅ PASS | 초장방형(19.5:9~21:9) 폰에서 양옆 배경 자연 확장 + 이름표 하단 잘림 수정 반영됨. *(추후 실기기 QA 시 `.panel` 1040px 모달의 우측 닫기 버튼 `.x`가 좌/우 회전 시 노치와 겹치지 않는지 확인 권장)* |
| **iOS Privacy Manifest** | `ios/App/App/PrivacyInfo.xcprivacy` | ⚠️ 누락 | App Store 정식 제출 전 [`docs/templates/PrivacyInfo.xcprivacy`](./templates/PrivacyInfo.xcprivacy) 추가 필요 |
| **iOS iPad 지원 범위** | `ios/App/App.xcodeproj/project.pbxproj:308,329` (`TARGETED_DEVICE_FAMILY = "1,2"`) | ⚠️ 확인 필요 | iPad(`2`)가 포함되어 있어 App Store 제출 시 **iPad 13인치 가로 스크린샷(`2752×2064`) 필수**. iPhone 전용 출시 원하면 `"1"`로 변경 필요 |
| **코드 내 추가 버그 2건 포착** | ① `www/js/ui/meta_ui.js:126` (`'냥패스 열기 ₩9,900'`) vs `www/js/data/products.js:9` (`'₩4,400'`)<br>② `www/js/game/online.js:76` `summary().paid`가 소모성 젤리(`gems_s/m/l`) 구매를 카운트하지 않아 `detect.js` `gems_free` 오탐 위험 | ⚠️ 이슈 #4/#6 반영 | 상세 수정 가이드 및 코멘트 초안을 [`docs/monetization-auth-integration-spec.md`](./monetization-auth-integration-spec.md) · [`docs/issue-comment-drafts.md`](./issue-comment-drafts.md)에 기록 |

---

## 4. 기존 에셋 기반 아이콘/스플래시 점검 결과 (산출물 & 부족 원본 목록)

### 4.1 저장소(`e466dde`) 기존 에셋 실측 결과

| 파일 | 실측 해상도 · 모드 · 용량 | 규격 판정 | 스타일/품질 소견 |
| :--- | :--- | :---: | :--- |
| `assets/icon-only.png` | `1024 × 1024`, `RGB`, 1.69 MB (배경 `#feecd0`) | ✅ 규격 충족 | **파스텔톤 아이콘 정책 부합**(부드러운 버터크림 파스텔 + 아기 비율 치즈냥). 단, 4개 모서리에 미세한 라운드 테두리가 미리 그려져 있어 차기 폴리싱 시 풀블리드 정사각형 권장. |
| `assets/icon-background.png` | `1024 × 1024`, `RGB`, 5.3 KB (`#feecd0`) | ✅ 규격 충족 | 파스텔 단색 배경 적합. |
| `assets/icon-foreground.png` | `1024 × 1024`, `RGBA`, 1.29 MB (알파 bbox `102..922`, **820px**) | ⚠️ 안전원 초과 | Android Adaptive Icon 원형 안전 영역(**626px**)보다 전경이 커서 원형 런처에서 셰프 모자 상단·리본 외곽이 미세하게 잘릴 수 있음 → 중앙 ~626px(약 0.72배) 축소 보정 권장. |
| `assets/splash.png` | `2732 × 2732`, `RGB`, 592 KB (`#fde3c8`) | ✅ 규격 충족 | 중앙 심볼이 가로형 안전 박스(`1200×900`) 내부에 위치. |
| `assets/splash-dark.png` | `2732 × 2732`, `RGB`, 592 KB (`splash.png`와 동일) | ℹ️ 선택 보완 | 현재 라이트본과 바이트 동일. 다크 모드 대응 원하면 `#261E1A` 배경본 교체 가능. |
| `ios/.../AppIcon-512@2x.png` | `1024 × 1024`, `RGB`, 1.65 MB | ✅ 규격 충족 | 알파 채널 없음 확인(`ITMS-90717` 안전). |
| `android/.../mipmap-*` | `ldpi`~`xxxhdpi` + `mipmap-anydpi-v26` | ✅ 생성 완료 | `capacitor-assets` 산출물 존재. |
| `www/assets/img/icon.png` | `512 × 512`, `RGB`, 458 KB | ✅ Play 아이콘 사용 가능 | Google Play 스토어 아이콘(`512×512`, ≤ 1 MB) 규격 즉시 충족. |
| `www/assets/img/keyart.jpg` | `941 × 1672` (**세로형**), `RGB` | ❌ Play 배너 불가 | 세로형이므로 Google Play Feature Graphic(`1024×500` 가로형)에 그대로 사용 불가. |
| `docs/screenshots/*.png` | `bakery/cat-room/night/photo-mode`: `2560×1440` (16:9 RGB)<br>`cat3d`: `1760×1120` / `meta_events/meta_shop/social`: `1280×1080` | ⚠️ 일부 재캡처 필요 | 2560×1440 4장은 Play 1920×1080 규격 변환 가능하나, 이슈 #7(임시 아트 교체) 완료 후 최종 아트로 Play(`1920×1080`) + App Store(`2868×1320`, `2622×1206`, iPad `2752×2064`) 가로형 6컷 일괄 제작 필요. |

### 4.2 신규 제작·보완이 필요한 원본 에셋 목록 (정확한 스펙)

1. **[필수 · Google Play]** Feature Graphic 가로형 배너: `1024 × 500 px`, `RGB` PNG/JPEG (≤ 15 MB) — 게임 에셋 톤의 2.5D 베이커리 + 치즈냥 + 타이틀 로고 (외곽 15% 안전 여백).
2. **[권장 · Android 아이콘 보정]** `assets/icon-foreground.png` (`1024 × 1024`, `RGBA`) — 캐릭터 전경을 중앙 `626 × 626 px` 안전 원 안으로 재정렬 + `assets/icon-only.png` 4모서리 풀블리드 정사각형 보정.
3. **[필수 · 스토어 스크린샷 — 이슈 #7 최종 아트 교체 후]**
   - Google Play 휴대전화 가로형: `1920 × 1080 px` (`RGB`, 6컷)
   - App Store iPhone 6.9인치 가로형: `2868 × 1320 px` (`RGB`, 무알파, 6컷)
   - App Store iPad 13인치 가로형: `2752 × 2064 px` (`RGB`, 무알파, 6컷 — `TARGETED_DEVICE_FAMILY`에서 iPad 유지 시 필수)
4. **[선택]** `assets/splash-dark.png` (`2732 × 2732`, `RGB`, `#261E1A` 다크 배경본).
