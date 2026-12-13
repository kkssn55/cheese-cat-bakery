# Capacitor Android / iOS 래핑 설정 가이드

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`)
> **작성 기준**: 2026년 12월 기준 (Google Play API 36 / Apple Xcode 26+ 요구사항 반영)
> **역할 범위**: 웹 게임 본체 코드를 수정하지 않고, 빌드 산출물(`dist/` 등)을 Android/iOS 네이티브 앱으로 래핑하기 위한 구성 및 설정 가이드입니다.

---

## 1. 버전 선택 및 개발 환경 요구사항

Capacitor는 2026년 말 기준 **Capacitor 8.x(안정 LTS 권장)** 와 **Capacitor 9.x(최신 GA)** 가 제공됩니다. 팀의 로컬 Node.js 및 Xcode 버전에 맞춰 선택하세요.

| 항목 | Capacitor 8.x (권장 · 폭넓은 호환성) | Capacitor 9.x (최신 · 차세대 SDK) |
| :--- | :--- | :--- |
| **Node.js** | 22 LTS 이상 | 24 이상 |
| **Android Studio** | 2025.x / 2026.x | 2026.1.4 이상 |
| **JDK** | JDK 21 | JDK 21 이상 |
| **Android `compileSdk` / `targetSdk`** | API 36 (Android 16) | API 36 ~ 37 |
| **Android `minSdk`** | API 24 (Android 7.0) | API 26 (Android 8.0) |
| **Xcode (macOS 필수)** | Xcode 26 이상 (iOS 26 SDK) | Xcode 27 이상 (iOS 27 SDK) |
| **iOS Deployment Target** | iOS 15.0 이상 | iOS 16.0 이상 |
| **iOS 패키지 매니저** | Swift Package Manager (SPM 기본) / CocoaPods | Swift Package Manager (SPM) |

> **스토어 필수 기준 (2026년 하반기~)**
> - **Google Play**: 신규 앱 및 업데이트 모두 `targetSdkVersion` **36 (Android 16)** 이상 필수 (2026년 8월 31일 시행).
> - **Apple App Store**: **Xcode 26 / iOS 26 SDK** 이상으로 빌드 필수 (2026년 4월 28일 시행).

---

## 2. 앱 식별자 및 기본 메타데이터 (확정)

스토어 최초 등록 후 **`appId` (Package Name / Bundle ID)는 변경할 수 없습니다.** 아래 확정값을 Android와 iOS에 동일하게 적용합니다.

| 항목 | 확정 값 | 설명 |
| :--- | :--- | :--- |
| **App ID / Bundle ID** (`appId`) | `com.studioashbell.cheesecatbakery` | Android `applicationId` 및 iOS `Bundle Identifier` 공통 사용 |
| **개발사 / 스튜디오** | `Studio Ashbell` | 스토어 개발자/저작권 표기 |
| **App Name** (`appName`) | `치즈냥 베이커리` | 홈 화면 표시 이름 (영어 현지화: `Cheese Cat Bakery`) |
| **Web Build Dir** (`webDir`) | `dist` | Vite 기준 `dist` (빌드 도구에 맞춰 조정) |
| **초기 버전** | `1.0.0` (Build `1`) | SemVer (`versionName` / `CFBundleShortVersionString`) + 정수 빌드 번호 (`versionCode` / `CFBundleVersion`) |

> 바로 복사해 쓸 수 있는 설정 템플릿은 [`docs/templates/`](./templates/) 폴더(`capacitor.config.ts.example`, `PrivacyInfo.xcprivacy`, `ExportOptions.plist`, `keystore.properties.example`)에 함께 준비되어 있습니다.

---

## 3. Capacitor 설치 및 초기화 절차

메인 웹 게임의 `package.json`과 빌드 파이프라인이 준비된 후, 프로젝트 루트에서 아래 순서대로 실행합니다.

### 3.1 패키지 설치

```bash
# 1. Capacitor 코어 및 CLI 설치 (Capacitor 8 기준, 9 사용 시 @latest 또는 @9)
npm install @capacitor/core@^8
npm install -D @capacitor/cli@^8

# 2. Android / iOS 플랫폼 패키지 설치
npm install @capacitor/android@^8 @capacitor/ios@^8

# 3. 모바일 게임 래핑 필수 공식 플러그인 설치
npm install @capacitor/app@^8 \
            @capacitor/splash-screen@^8 \
            @capacitor/status-bar@^8 \
            @capacitor/haptics@^8 \
            @capacitor/preferences@^8 \
            @capacitor/screen-orientation@^8
```

> **플러그인별 역할**
> - `@capacitor/app`: 백그라운드 전환 시 BGM 일시정지, Android 하드웨어 뒤로가기 버튼 처리
> - `@capacitor/splash-screen`: 웹 게임 로딩 완료 시점에 맞춰 스플래시 화면 부드럽게 닫기
> - `@capacitor/status-bar`: 상단 상태바 숨김(몰입형) 또는 게임 테마색 적용
> - `@capacitor/haptics`: 빵 굽기, 고양이 쓰다듬기 등 터치 진동 피드백 (App Store Guideline 4.2 대응에 유리)
> - `@capacitor/preferences`: `localStorage` 휘발 위험을 보완하는 네이티브 영구 저장소 (iOS `UserDefaults` / Android `SharedPreferences`)
> - `@capacitor/screen-orientation`: 세로(Portrait) 또는 가로(Landscape) 화면 방향 고정

### 3.2 초기화 및 플랫폼 추가

```bash
# Capacitor 설정 초기화 (capacitor.config.ts 생성)
npx cap init "치즈냥 베이커리" "com.studioashbell.cheesecatbakery" --web-dir=dist

# 웹 게임 프로덕션 빌드 선행 (dist/ 생성 확인)
npm run build

# 네이티브 프로젝트 생성
npx cap add android
npx cap add ios

# 웹 빌드 결과물 및 플러그인 동기화
npx cap sync
```

---

## 4. `capacitor.config.ts` 권장 설정 템플릿

프로젝트 루트의 `capacitor.config.ts`에 아래 구성을 적용합니다. (`webDir`, `appId`, 테마 배경색은 실제 게임에 맞게 조정하세요.)

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const isDev = process.env.CAP_DEV === 'true';

const config: CapacitorConfig = {
  appId: 'com.studioashbell.cheesecatbakery',
  appName: '치즈냥 베이커리',
  webDir: 'dist',

  // 개발 중 실기기 라이브 리로드가 필요할 때만 CAP_DEV=true로 활성화
  ...(isDev
    ? {
        server: {
          url: process.env.CAP_SERVER_URL || 'http://192.168.0.10:5173',
          cleartext: true,
        },
      }
    : {
        server: {
          // Android에서 쿠키/IndexedDB/fetch 안정성을 위해 https 스킴 권장
          androidScheme: 'https',
        },
      }),

  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      launchAutoHide: false, // 게임 초기 리소스 로딩 완료 후 JS에서 SplashScreen.hide() 호출 권장
      launchFadeOutDuration: 300,
      backgroundColor: '#FFF6E5', // 치즈냥 베이커리 크림 배경색 (게임 테마에 맞게 변경)
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      overlaysWebView: true, // 게임 캔버스를 상태바 영역까지 확장 (Safe Area CSS와 함께 사용)
      style: 'DARK', // 밝은 배경일 때 어두운 아이콘 ('LIGHT'는 어두운 배경용)
      backgroundColor: '#FFF6E5',
    },
  },

  android: {
    backgroundColor: '#FFF6E5',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: isDev, // 프로덕션 배포 시 반드시 false
  },

  ios: {
    backgroundColor: '#FFF6E5',
    contentInset: 'never', // 게임 풀스크린 렌더링 (CSS env(safe-area-inset-*)로 UI 여백 제어)
    scrollEnabled: false, // 게임 터치/드래그 중 화면 바운스(rubber-band) 방지
    allowsLinkPreview: false, // 길게 누르기 시 링크 미리보기 팝업 방지
    preferredContentMode: 'mobile',
    limitsNavigationsToAppBoundDomains: false,
  },
};

export default config;
```

### 4.1 `package.json` 권장 스크립트 추가 예시

메인 코드 작업과 충돌하지 않도록 추후 통합 시 아래 스크립트만 추가하면 됩니다.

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

## 5. Android 네이티브 설정

`npx cap add android` 실행 후 생성되는 `android/` 폴더 내 주요 설정입니다.

### 5.1 SDK 버전 확인 (`android/variables.gradle`)

2026년 Google Play 필수 정책(`targetSdkVersion >= 36`)을 충족하는지 확인합니다.

```groovy
ext {
    minSdkVersion = 24        // Capacitor 9 사용 시 26
    compileSdkVersion = 36    // Android 16
    targetSdkVersion = 36     // Google Play 2026.08.31~ 필수 기준
    androidxActivityVersion = '1.10.1'
    androidxAppCompatVersion = '1.7.0'
    androidxCoordinatorLayoutVersion = '1.3.0'
    androidxCoreVersion = '1.16.0'
    androidxFragmentVersion = '1.8.6'
    coreSplashScreenVersion = '1.0.1'
    androidxWebkitVersion = '1.13.0'
}
```

### 5.2 화면 방향, 하드웨어 가속 및 권한 (`android/app/src/main/AndroidManifest.xml`)

- **화면 방향 고정**: 세로형 타이쿤/육성 게임이면 `android:screenOrientation="portrait"`, 가로형이면 `"sensorLandscape"` 설정.
- **불필요한 권한 최소화**: 오프라인 중심 웹 게임이라면 기본 `INTERNET` 외의 카메라·위치·저장소 권한은 추가하지 마세요.
- **오디오/그래픽**: `android:hardwareAccelerated="true"` 유지.

```xml
<activity
    android:name=".MainActivity"
    android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation"
    android:exported="true"
    android:hardwareAccelerated="true"
    android:label="@string/title_activity_main"
    android:launchMode="singleTask"
    android:screenOrientation="portrait"
    android:theme="@style/AppTheme.NoActionBarLaunch">
    <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
    </intent-filter>
</activity>
```

> **대화면(태블릿/폴더블) 참고**: Android 16(API 36)부터 대화면 기기에서는 OS가 `screenOrientation` 제한을 무시하고 리사이즈를 허용하는 정책이 강화되었습니다. CSS 레이아웃이 다양한 종횡비(9:16, 9:20, 4:3, 16:9)에서도 깨지지 않도록 반응형 대응이 중요합니다.

### 5.3 릴리즈 서명(Keystore) 및 빌드 설정 (`android/app/build.gradle`)

1. **업로드 키스토어 생성** (최초 1회, 키 파일과 비밀번호는 Git에 절대 커밋하지 않고 안전한 암호 관리자에 백업):

```bash
keytool -genkey -v \
  -keystore cheese-cat-upload-key.jks \
  -alias cheese-cat-release \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

2. **`android/keystore.properties` 생성** (`.gitignore`에 반드시 추가):

```properties
storeFile=/절대경로/cheese-cat-upload-key.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=cheese-cat-release
keyPassword=YOUR_KEY_PASSWORD
```

3. **`android/app/build.gradle` 서명 구성 추가**:

```groovy
def keystorePropertiesFile = rootProject.file("keystore.properties")
def keystoreProperties = new Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}

android {
    namespace = "com.studioashbell.cheesecatbakery"
    compileSdk = rootProject.ext.compileSdkVersion

    defaultConfig {
        applicationId "com.studioashbell.cheesecatbakery"
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        versionCode 1        // 스토어 업로드마다 +1 증가 필수
        versionName "1.0.0"  // 사용자 노출 버전
    }

    signingConfigs {
        release {
            if (keystorePropertiesFile.exists()) {
                storeFile file(keystoreProperties['storeFile'])
                storePassword keystoreProperties['storePassword']
                keyAlias keystoreProperties['keyAlias']
                keyPassword keystoreProperties['keyPassword']
            }
        }
    }

    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled true
            shrinkResources true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
}
```

4. **AAB (Android App Bundle) 빌드 명령**:

```bash
cd android
./gradlew bundleRelease
# 산출물: android/app/build/outputs/bundle/release/app-release.aab
```

### 5.4 16 KB 메모리 페이지 크기 호환성 확인

Google Play는 Android 15+ 기기를 대상으로 네이티브 `.so` 라이브러리를 포함하는 앱에 **16 KB 페이지 크기 정렬**을 요구합니다.
- 순수 웹 + Capacitor 공식 플러그인만 사용할 경우 보통 네이티브 `.so` 바이너리가 없어 자동 충족됩니다.
- 광고 SDK(AdMob), 결제, SQLite 등 네이티브 서드파티 플러그인을 추가할 경우 Android Studio의 **Build > Analyze APK...** 로 `.aab` 내부 `.so` 파일의 16 KB 정렬 여부를 반드시 검증하세요.

---

## 6. iOS 네이티브 설정

`npx cap add ios` 실행 후 생성되는 `ios/` 폴더 내 주요 설정입니다. (iOS 빌드 및 업로드는 **macOS + Xcode 26+** 환경 필수)

### 6.1 `Info.plist` 핵심 키 (`ios/App/App/Info.plist`)

```xml
<!-- 앱 표시 이름 (한국어 기본 또는 InfoPlist.strings로 다국어 분리) -->
<key>CFBundleDisplayName</key>
<string>치즈냥 베이커리</string>

<!-- 표준 HTTPS 외 자체 암호화 미사용 시 수출 규정 질문 자동 생략 -->
<key>ITSAppUsesNonExemptEncryption</key>
<false/>

<!-- 지원 화면 방향 (세로 전용 게임 예시; 가로 전용이면 LandscapeLeft/Right) -->
<key>UISupportedInterfaceOrientations</key>
<array>
    <string>UIInterfaceOrientationPortrait</string>
</array>

<!-- 상태바 표시 제어 -->
<key>UIViewControllerBasedStatusBarAppearance</key>
<true/>
```

> **iPad 지원 여부 결정**:
> - Xcode > Target `App` > **General > Supported Destinations**에서 iPad를 남겨두면 App Store 심사 시 **iPad 레이아웃 및 iPad 13인치 스크린샷**이 필수가 됩니다.
> - 초기 출시에서 iPhone 전용으로 집중하려면 Supported Destinations에서 iPad를 제거(`TARGETED_DEVICE_FAMILY = 1`)하고 추후 대응하는 전략이 안전합니다.

### 6.2 `PrivacyInfo.xcprivacy` (Apple 필수 개인정보 매니페스트)

Capacitor 런타임 및 `@capacitor/preferences`는 내부적으로 `UserDefaults` API를 사용합니다. App Store Connect 업로드 시 경고를 피하려면 `ios/App/App/PrivacyInfo.xcprivacy` 파일이 프로젝트 타겟에 포함되어 있는지 확인하고, 누락된 경우 아래 템플릿을 추가합니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>NSPrivacyTracking</key>
    <false/>
    <key>NSPrivacyTrackingDomains</key>
    <array/>
    <key>NSPrivacyCollectedDataTypes</key>
    <array/>
    <key>NSPrivacyAccessedAPITypes</key>
    <array>
        <dict>
            <key>NSPrivacyAccessedAPIType</key>
            <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
            <key>NSPrivacyAccessedAPITypeReasons</key>
            <array>
                <string>CA92.1</string>
            </array>
        </dict>
    </array>
</dict>
</plist>
```

> 광고 SDK(AdMob 등)나 분석 SDK(Firebase Analytics 등)를 추후 도입하면 `NSPrivacyTracking` 및 `NSPrivacyCollectedDataTypes`를 해당 SDK 가이드에 맞춰 업데이트해야 합니다.

### 6.3 Xcode 서명 및 아카이브 절차

1. `npx cap open ios`로 Xcode 열기 (`ios/App/App.xcworkspace` 또는 SPM 프로젝트 `App.xcodeproj`).
2. `App` 타겟 > **Signing & Capabilities**:
   - **Automatically manage signing** 체크
   - **Team**: Apple Developer Program 팀 선택
   - **Bundle Identifier**: `com.studioashbell.cheesecatbakery` 확인
3. **General > Identity**:
   - `Version`: `1.0.0` (`CFBundleShortVersionString`)
   - `Build`: `1` (`CFBundleVersion`, 업로드마다 증가)
4. 상단 기기 선택기를 **Any iOS Device (arm64)** 로 변경.
5. 메뉴 **Product > Archive** 실행 → Organizer 창에서 **Distribute App > App Store Connect > Upload**.
   - TestFlight 연동 상세 절차는 [iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md)를 참고하세요.

---

## 7. 메인 게임 코드와의 연동 포인트 (클로드 전달용 핸드오프 메모)

> 본 문서는 게임 본체 코드를 수정하지 않고 작성되었습니다. 추후 메인 개발(클로드) 측에서 모바일 래핑을 고려해 반영하면 좋은 최소 요구사항입니다.

| 항목 | 권장 구현 | 이유 |
| :--- | :--- | :--- |
| **상대 경로 빌드** | Vite `base: './'` (또는 루트 절대경로 `/`) | Capacitor 로컬 번들 서빙 시 에셋 404 방지 |
| **Safe Area 대응** | `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, user-scalable=no">` + CSS `env(safe-area-inset-top/bottom)` | iPhone Dynamic Island / 홈 인디케이터 및 Android 펀치홀 겹침 방지 |
| **세이브 데이터 영속성** | 웹은 `localStorage`, 네이티브(`Capacitor.isNativePlatform()`)는 `@capacitor/preferences`로 추상화 | iOS WKWebView는 저장공간 부족 시 `localStorage`/IndexedDB를 임의 삭제할 수 있음 |
| **오디오 정책 & 라이프사이클** | 첫 터치 이벤트에서 `AudioContext.resume()` 호출 + `App.addListener('appStateChange')`로 백그라운드 시 BGM 음소거 | iOS/Android 자동재생 차단 해제 및 홈 화면 전환 시 소리 계속 재생 방지 |
| **스플래시 종료 타이밍** | 초기 게임 화면 마운트 후 `SplashScreen.hide()` 호출 | 흰 화면(FOUC) 깜빡임 없이 자연스러운 게임 진입 |
| **Android 뒤로가기** | `App.addListener('backButton')`으로 모달 닫기 → 메인 화면에서는 종료 확인 팝업 또는 `App.exitApp()` | 뒤로가기 누를 때 게임이 예고 없이 즉시 꺼지는 현상 방지 |
| **터치 UX 최적화** | `touch-action: manipulation`, `-webkit-user-select: none`, `-webkit-touch-callout: none` | 빠른 연타(빵 굽기/고양이 터치) 시 더블탭 확대·텍스트 선택 방지 |

---

## 8. Git 관리 및 `.gitignore` 권장 규칙

Capacitor 공식 권장 방식은 **`android/` 및 `ios/` 폴더를 Git에 커밋하는 것**입니다(네이티브 설정·아이콘·스플래시·`Info.plist`·`AndroidManifest.xml` 변경사항을 보존하기 위함). 단, 빌드 캐시와 서명 키는 반드시 제외해야 합니다.

```gitignore
# === Capacitor / Native Secrets & Build Artifacts ===
# Android
android/.gradle/
android/build/
android/app/build/
android/local.properties
android/keystore.properties
*.jks
*.keystore

# iOS
ios/App/Pods/
ios/App/build/
ios/DerivedData/
*.p12
*.mobileprovision
*.cer

# Capacitor 로컬 빌드 캐시
.capacitor/
```

---

## 9. 일상 개발 및 배포 워크플로우

```bash
# 1. 웹 게임 코드 변경 후 네이티브 프로젝트에 반영
npm run build
npx cap sync

# 2. 아이콘/스플래시 리소스 갱신 시 (docs/icon-splash-spec.md 참고)
npx capacitor-assets generate

# 3. 네이티브 IDE 실행 및 실기기 테스트
npx cap open android   # Android Studio에서 실기기 실행 / AAB 빌드
npx cap open ios       # Xcode에서 실기기 실행 / Archive & TestFlight 업로드
```

---

## 10. 자주 발생하는 문제 해결 (Troubleshooting)

1. **앱 실행 시 흰 화면만 뜨고 멈춤**
   - `capacitor.config.ts`의 `webDir` 경로가 실제 빌드 폴더(`dist`)와 일치하는지 확인.
   - `npm run build` 후 `npx cap sync`를 실행했는지 확인.
   - `index.html`의 스크립트/CSS 경로가 잘못된 서브패스(`/cheese-cat-bakery/...`)로 빌드되지 않았는지 확인.
2. **Android에서 오디오가 안 나오거나 뒤로가기 시 앱이 바로 꺼짐**
   - Web Audio API는 최초 사용자 터치 이후 `resume()` 필요.
   - `@capacitor/app`의 `backButton` 리스너 등록 여부 확인.
3. **iOS 실기기에서 상단 노치/하단 바에 게임 UI가 가려짐**
   - `viewport-fit=cover` 메타 태그와 `capacitor.config.ts`의 `ios.contentInset: 'never'` 설정 확인 후, 상단 HUD와 하단 버튼에 `padding-top: env(safe-area-inset-top)`, `padding-bottom: env(safe-area-inset-bottom)` 적용.
4. **iOS Archive 업로드 시 Missing Compliance 경고**
   - `ios/App/App/Info.plist`에 `ITSAppUsesNonExemptEncryption = false` 추가.
