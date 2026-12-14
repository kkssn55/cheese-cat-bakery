# Capacitor Android / iOS 래핑 설정 가이드

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`) — **iOS / Android 가로형 힐링 고양이 베이커리 경영 시뮬레이션 앱**
> **확정 패키지/번들 ID**: `com.studioashbell.cheesecatbakery` (개발사: **Studio Ashbell**)
> **작성 기준**: 2026-12-13 확정 방향 반영 (반자동 오토 돈벌이[8초/1코인·레벨 배율·오프라인 8시간 상한] + 매장 꾸미기/관리 배율 연동 + 선택형 1분 주문 미니게임 분리 / Capacitor 9 · Play API 36+ · Xcode 27)
> **역할 범위**: 게임 본체 코드(`www/**`, `android/**`, `ios/**`, `firebase/**`)는 수정하지 않고, `www/` 자산을 iOS/Android 앱으로 래핑·검증하기 위한 설정 문서 및 템플릿을 관리합니다.

---

## 1. 제품 방향에 맞춘 네이티브 래핑 핵심 기준

| 구분 | 확정 방향 (2026-12-13 20:19~20:23) | Capacitor / 네이티브 반영 포인트 |
| :--- | :--- | :--- |
| **앱 형태 · 화면 방향** | 웹게임이 아닌 **iOS/Android 앱**, **가로형 고정 (Landscape)** | Android `sensorLandscape`, iOS `LandscapeLeft` + `LandscapeRight`, `UIRequiresFullScreen = true` |
| **핵심 루프** | **반자동 오토 돈벌이**(초기 8초당 1코인 · 레벨 배율, 오프라인 8시간 상한) + **매장 꾸미기/관리**(배율 연동). 손님은 분위기 연출만(겹침 0 · 메인 주문 압박 없음). 주문 처리는 **선택형 1분 스테이지 미니게임**으로 분리 *(기존 주문 쳐내기 타이쿤 코어 폐기)* | 백그라운드 전환/복귀(`@capacitor/app`) 시 오프라인 8시간 상한 정산, 3분 미니게임 중 오디오/터치 반응 최적화 |
| **렌더링 구성** | 메인 **2.5D Live2D식** + 교감/호감도 탭 **3D 리깅 쓰다듬기**(최종 리깅 GLB 대기 중 2.5D 폴백 · 기존 Tripo GLB 반려) + **인트로 3D** | 하드웨어 가속(`hardwareAccelerated="true"`), WebGL 컨텍스트 복구, 저사양 기기 메모리/발열 모니터링 |
| **UI · Safe Area** | 메인 장면 중심 **최소 HUD**, 차분한 UI | `viewport-fit=cover`, `ios.contentInset: 'never'`, **가로형 좌·우 Safe Area**(Dynamic Island/펀치홀) 대응 |
| **비주얼 스타일** | **전체 파스텔 고정 금지(아이콘만 파스텔)** · **점눈/작은 동공(검은 고양이 눈동자 가시성, 큰 눈알 금지)** · **매끈한 텍스처** · **쇠맛/AI티 금지** | 스플래시/WebView 배경은 인게임 톤과 자연스럽게 이어지는 차분한 웜톤(`#FAF3E8`) 사용 |
| **수익화 (BM)** | 초기 BM 포함: **자연스러운 선택형 보상광고만**(강제 광고·뽑기 금지) + **캐릭터/꾸미기·유료 재화 해금 IAP** | AdMob Rewarded API 전용, StoreKit 2 / Play Billing + 구매 복원(Restore Purchases), ATT(`NSUserTrackingUsageDescription`) |
| **계정 · 소셜 · 서버** | **Firebase Google/Apple 로그인 유도**, 베이커리 방문·자랑, 최소 서버 데이터 + 운영자 가시성 + 버그/비정상 플레이 감지 | `@capgo/capacitor-social-login`(iOS Sign in with Apple 필수), Firestore/Functions 이상 감지(8초/1코인·8시간 상한·3분 미니게임 경제 기준 보정), **계정 삭제** 경로 필수 |

---

## 2. 버전 선택 및 개발 환경 요구사항

| 항목 | Capacitor 8.x (권장 · 현재 VM Node 22 호환) | Capacitor 9.x (최신 GA) |
| :--- | :--- | :--- |
| **Node.js** | **22 LTS 이상** *(검증 환경: v22.23.5)* | 24 이상 |
| **npm / `@capacitor/assets`** | npm 12+ 환경에서는 `@capacitor/assets@^4` 필수 | `@capacitor/assets@^4` |
| **Android Studio / JDK** | Android Studio 2025/2026 · **JDK 21** *(검증 환경: OpenJDK 21.0.13)* | Android Studio 2026.1.4+ · JDK 21+ |
| **Android `compileSdk` / `targetSdk`** | **API 36 (Android 16)** *(Google Play 2026.08.31~ 필수)* | API 36 ~ 37 |
| **Android `minSdk`** | API 24 (Android 7.0) | API 26 (Android 8.0) |
| **Xcode (macOS 필수)** | **Xcode 26 이상 (iOS 26 SDK)** *(App Store 2026.04.28~ 필수)* | Xcode 27 이상 (iOS 27 SDK) |
| **iOS Deployment Target** | iOS 15.0 이상 | iOS 16.0 이상 |
| **iOS 패키지 매니저** | Swift Package Manager (SPM 기본) / CocoaPods | Swift Package Manager (SPM) |

---

## 3. 확정 식별자 및 설정 템플릿 맵

스토어 최초 등록 후 **`appId` (Package Name / Bundle ID)는 변경할 수 없습니다.**

| 항목 | 확정 값 | 비고 |
| :--- | :--- | :--- |
| **App ID / Bundle ID** | `com.studioashbell.cheesecatbakery` | Android `applicationId` 및 iOS `Bundle Identifier` 공통 |
| **개발사 / 스튜디오** | `Studio Ashbell` | 스토어 개발자/저작권 표기 (`© 2026 Studio Ashbell`) |
| **앱 이름** | `치즈냥 베이커리` (`Cheese Cat Bakery`) | 20대 여성·캣맘 타깃 힐링 고양이 베이커리 경영 시뮬 |
| **화면 방향** | **가로형 고정 (Landscape)** | `sensorLandscape` / `LandscapeLeft`, `LandscapeRight` |
| **Web Build Dir** | `dist` | 메인 게임 빌드 산출물 폴더 기준 |
| **초기 버전** | `1.0.0` (Build `1`) | SemVer + 정수 빌드 번호 |

> 바로 복사해 적용할 수 있는 검증 완료 템플릿은 [`docs/templates/`](./templates/)에 준비되어 있습니다:
> - [`capacitor.config.ts.example`](./templates/capacitor.config.ts.example)
> - [`AndroidManifest.snippet.xml`](./templates/AndroidManifest.snippet.xml)
> - [`Info.plist.snippet.xml`](./templates/Info.plist.snippet.xml)
> - [`PrivacyInfo.xcprivacy`](./templates/PrivacyInfo.xcprivacy)
> - [`ExportOptions.plist`](./templates/ExportOptions.plist)
> - [`keystore.properties.example`](./templates/keystore.properties.example)

---

## 4. Capacitor 설치 및 플러그인 스택

메인 게임 코드(`package.json`, `dist/`)가 `main`에 합류한 뒤 프로젝트 루트에서 실행합니다.

### 4.1 코어 & 네이티브 게임 UX 플러그인

```bash
# 1. Capacitor 8 코어 · CLI · 플랫폼
npm install @capacitor/core@^8 @capacitor/android@^8 @capacitor/ios@^8
npm install -D @capacitor/cli@^8 @capacitor/assets@^4

# 2. 가로형 게임 필수 공식 플러그인
npm install @capacitor/app@^8 \
            @capacitor/splash-screen@^8 \
            @capacitor/status-bar@^8 \
            @capacitor/haptics@^8 \
            @capacitor/preferences@^8 \
            @capacitor/screen-orientation@^8
```

### 4.2 Firebase 로그인 · 관측성 · BM(보상광고/IAP) 플러그인

```bash
# 3. Firebase 네이티브 인증(Google / Sign in with Apple) · 크래시 · 분석 · App Check(비정상 플레이 방어)
npm install @capacitor-firebase/authentication@^8 \
            @capacitor-firebase/crashlytics@^8 \
            @capacitor-firebase/analytics@^8 \
            @capacitor-firebase/app-check@^8

# 4. 선택형 보상광고 전용 (애쉬벨 스타일: 전면/배너 강제 노출 금지, Rewarded API만 사용)
npm install @capacitor-community/admob@^8

# 5. 인앱결제 (캐릭터/유료 재화 해금 + 구매 복원): RevenueCat 또는 네이티브 StoreKit2/Play Billing
npm install @revenuecat/purchases-capacitor
```

> **참고**: Firebase 네이티브 설정 파일(`android/app/google-services.json`, `ios/App/App/GoogleService-Info.plist`)은 Firebase Console에서 `com.studioashbell.cheesecatbakery` 앱 등록 후 다운로드해 배치합니다.

### 4.3 초기화 및 플랫폼 추가

```bash
npx cap init "치즈냥 베이커리" "com.studioashbell.cheesecatbakery" --web-dir=dist
# docs/templates/capacitor.config.ts.example 내용을 루트 capacitor.config.ts로 복사

npm run build
npx cap add android
npx cap add ios
npx cap sync
```

---

## 5. `capacitor.config.ts` 핵심 설정 요약

전체 코드는 [`docs/templates/capacitor.config.ts.example`](./templates/capacitor.config.ts.example) 참고.

- `appId: 'com.studioashbell.cheesecatbakery'`
- `server.androidScheme: 'https'` (Firebase/Auth/fetch/IndexedDB 안정성)
- `plugins.SplashScreen`: `launchAutoHide: false`, `splashFullScreen: true`, `splashImmersive: true`, `backgroundColor: '#FAF3E8'` (게임 에셋과 자연스럽게 이어지는 차분한 웜톤)
- `plugins.StatusBar`: `overlaysWebView: true` (가로형 몰입 풀스크린; 런타임에 `StatusBar.hide()` 호출 권장)
- `plugins.FirebaseAuthentication`: `skipNativeAuth: false`, `providers: ['google.com', 'apple.com']`
- `android`: `webContentsDebuggingEnabled: isDev` (릴리즈 빌드 반드시 `false`), `allowMixedContent: false`
- `ios`: `contentInset: 'never'`, `scrollEnabled: false`, `allowsLinkPreview: false`, `preferredContentMode: 'mobile'`

### `package.json` 권장 스크립트

```json
{
  "scripts": {
    "cap:sync": "npm run build && npx cap sync",
    "cap:android": "npm run build && npx cap sync android && npx cap open android",
    "cap:ios": "npm run build && npx cap sync ios && npx cap open ios",
    "cap:assets": "npx capacitor-assets generate"
  }
}
```

---

## 6. Android 네이티브 설정 (가로형 · API 36 · Firebase · AdMob · IAP)

### 6.1 `android/variables.gradle`

```groovy
ext {
    minSdkVersion = 24
    compileSdkVersion = 36    // Android 16 (Google Play 2026.08.31~ 필수)
    targetSdkVersion = 36
    androidxActivityVersion = '1.10.1'
    androidxAppCompatVersion = '1.7.0'
    androidxCoordinatorLayoutVersion = '1.3.0'
    androidxCoreVersion = '1.16.0'
    androidxFragmentVersion = '1.8.6'
    coreSplashScreenVersion = '1.0.1'
    androidxWebkitVersion = '1.13.0'
}
```

### 6.2 `android/app/src/main/AndroidManifest.xml` (가로형 고정 핵심)

전체 스니펫은 [`docs/templates/AndroidManifest.snippet.xml`](./templates/AndroidManifest.snippet.xml) 참고.

- `android:screenOrientation="sensorLandscape"` — 양방향 가로 회전 지원(충전 케이블 방향 편의성), 세로 전환 차단.
- `android:hardwareAccelerated="true"` — 2.5D 캔버스 + 3D 리깅 교감 탭 WebGL 성능 보장.
- `com.google.android.gms.ads.APPLICATION_ID` 메타데이터 — 선택형 보상광고(AdMob) 연동 시 실제 App ID로 교체.
- `com.google.android.gms.permission.AD_ID` — Android 13+ 광고 ID 사용 시 명시(선택형 보상광고 정책과 데이터 보안 선언 일치 필수).
- **권한 최소화**: `INTERNET`, `ACCESS_NETWORK_STATE`, `BILLING`(Play Billing 라이브러리 자동 병합) 외 카메라/위치/연락처 권한 금지.

### 6.3 릴리즈 서명 (`android/app/build.gradle`) 및 AAB 빌드

1. 업로드 키스토어 생성(최초 1회, Git 커밋 절대 금지):
   ```bash
   keytool -genkey -v \
     -keystore cheese-cat-upload-key.jks \
     -alias cheese-cat-release \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
2. [`docs/templates/keystore.properties.example`](./templates/keystore.properties.example)을 `android/keystore.properties`로 복사해 작성.
3. `android/app/build.gradle`에 `applicationId "com.studioashbell.cheesecatbakery"`, `signingConfigs.release`, `minifyEnabled true`, `shrinkResources true` 적용 + `apply plugin: 'com.google.gms.google-services'` 및 Crashlytics 플러그인 추가.
4. AAB 빌드:
   ```bash
   cd android && ./gradlew bundleRelease
   # 산출물: android/app/build/outputs/bundle/release/app-release.aab
   ```
5. **16 KB 메모리 페이지 크기 검증**: Firebase/AdMob/Billing 등 네이티브 `.so` 라이브러리가 포함되므로 Android Studio **Build > Analyze APK...** 로 `.aab` 내부 `.so` 파일의 16 KB 정렬을 반드시 확인합니다.

---

## 7. iOS 네이티브 설정 (가로형 · Xcode 26+ · Apple 로그인 · ATT · IAP)

### 7.1 `ios/App/App/Info.plist` (가로형 고정 핵심)

전체 스니펫은 [`docs/templates/Info.plist.snippet.xml`](./templates/Info.plist.snippet.xml) 참고.

- **가로형 전용 방향**: `UISupportedInterfaceOrientations`에 `UIInterfaceOrientationLandscapeLeft`, `UIInterfaceOrientationLandscapeRight`만 포함 (`Portrait` 제거).
- **`UIRequiresFullScreen`**: `true` (iPad Split View로 인한 2.5D/3D 레이아웃 깨짐 방지).
- **`UIStatusBarHidden`**: `true` + `UIViewControllerBasedStatusBarAppearance = true` (가로형 게임 풀스크린 몰입).
- **`ITSAppUsesNonExemptEncryption`**: `false` (표준 HTTPS/Firebase 외 자체 비면제 암호화 미사용).
- **선택형 보상광고(AdMob) 설정**:
  - `GADApplicationIdentifier`: AdMob iOS App ID (`ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY`)
  - `NSUserTrackingUsageDescription`: ATT 동의 팝업 문구 (선택형 보상광고 품질 개선 안내 — 거부해도 게임 및 비맞춤형 보상광고 정상 이용 가능해야 함!)
  - `SKAdNetworkItems`: Google AdMob 공식 SKAdNetwork ID 목록 추가
- **Google Sign-In URL Scheme**: `GoogleService-Info.plist`의 `REVERSED_CLIENT_ID`를 `CFBundleURLTypes`에 등록.

### 7.2 Xcode Signing & Capabilities

1. `npx cap open ios` → `App` 타겟 > **Signing & Capabilities**:
   - **Bundle Identifier**: `com.studioashbell.cheesecatbakery`
   - **Team**: Studio Ashbell (Apple Developer Program)
   - **필수 Capabilities 추가**:
     - **Sign in with Apple** *(Apple Guideline 4.8: Google 로그인을 제공하면 Apple 로그인 필수!)*
     - **In-App Purchase** *(캐릭터/유료 재화 해금)*
2. `ios/App/App/PrivacyInfo.xcprivacy` 타겟 포함 ([템플릿](./templates/PrivacyInfo.xcprivacy)).
3. 상세 Archive / TestFlight 연동 절차는 [iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md) 참고.

---

## 8. 메인 게임 코드(클로드) 연동 핸드오프 체크리스트

> 메인 게임 코드는 클로드가 `claude/zealous-brown-6gvs0c` 브랜치에서 담당합니다. 추후 통합 시 아래 인터페이스가 맞춰지면 래핑 이슈를 최소화할 수 있습니다.

| 영역 | 메인 게임 권장 대응 | 이유 |
| :--- | :--- | :--- |
| **가로형 Safe Area** | `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, user-scalable=no">` + 좌·우 `env(safe-area-inset-left/right)` 및 하단 `env(safe-area-inset-bottom)` 패딩 | 가로 모드에서 Dynamic Island/노치가 좌·우에 위치하므로 최소 HUD 버튼이 잘리지 않도록 보호 |
| **화면 방향 잠금** | 앱 초기화 시 `ScreenOrientation.lock({ orientation: 'landscape' })` + `StatusBar.hide()` | 웹뷰 로딩 직후 가로 몰입형 상태 보장 |
| **3D 교감 탭 WebGL 관리** | 교감/호감도 탭 이탈 시 3D 렌더 루프 일시정지, `webglcontextlost` 핸들러 구현, 텍스처/지오메트리 dispose | iOS WKWebView 메모리 상한 초과로 인한 화이트스크린 강제 리로드 방지 |
| **터치/제스처 보호** | `touch-action: none`(3D 쓰다듬기 캔버스) / `manipulation`(UI), `-webkit-user-select: none`, `-webkit-touch-callout: none` | 쓰다듬기 드래그 중 iOS 화면 스와이프·확대·텍스트 선택 방지 |
| **로컬 캐시 + 서버 동기화** | 네이티브 오프라인 캐시는 `@capacitor/preferences` 병행, 핵심 재화/해금/방치 정산/경쟁 기록은 Firebase 서버 최소 데이터 검증 | iOS `localStorage` 휘발 방지 및 시계 조작 등 비정상 플레이 감지 |
| **계정 삭제 & 구매 복원 UI** | 설정 화면에 **[계정 탈퇴/데이터 삭제]** 및 **[구매 복원(Restore Purchases)]** 버튼 배치 | Apple App Store(5.1.1(v), 3.1.1) 및 Google Play 계정 삭제 정책 필수 요건 |
| **오디오 & 라이프사이클** | 첫 터치 `AudioContext.resume()`, `App.addListener('appStateChange')`로 백그라운드 BGM 일시정지 및 복귀 시 방치 수익 정산, Android `backButton` 처리 | 모바일 OS 정책 준수 및 방치(알바생/행동력) 시간 정산 정확도 확보 |
| **스플래시 종료** | 초기 리소스·2.5D 씬 준비 완료 후 `SplashScreen.hide({ fadeOutDuration: 300 })` | 흰 화면 깜빡임 제거 |

---

## 9. `.gitignore` 권장 규칙 (네이티브 시크릿 보호)

```gitignore
# === Capacitor / Native Secrets & Build Artifacts ===
android/.gradle/
android/build/
android/app/build/
android/local.properties
android/keystore.properties
android/app/google-services.json
*.jks
*.keystore

ios/App/Pods/
ios/App/build/
ios/DerivedData/
ios/App/App/GoogleService-Info.plist
*.p12
*.mobileprovision
*.cer
*.p8

.capacitor/
```

---

## 10. 자동 검증 실행 방법

설정 템플릿·번들 ID·가로형 고정·스타일 정정 규칙·내부 링크 정합성은 아래 스크립트로 언제든 재검증할 수 있습니다:

```bash
python3 docs/scripts/verify-mobile-setup.py
```
