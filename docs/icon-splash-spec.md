# 앱 아이콘 · 스플래시 · 스토어 그래픽 규격 문서

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`)
> **확정 패키지/번들 ID**: `com.studioashbell.cheesecatbakery` (개발사: **Studio Ashbell**)
> **자동 생성 도구**: `@capacitor/assets` (v4.0.0 이상 권장)
> **연계 문서**: [Capacitor 래핑 설정 가이드](./capacitor-setup.md) · [iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md) · [스토어 등록 체크리스트](./store-release-checklist.md)

---

## 1. 원본 마스터 에셋 요약표 (디자이너 / 에셋 제작용)

`@capacitor/assets`를 사용하면 아래 **최소 5~6개의 고해상도 원본 파일**만으로 Android/iOS/PWA의 모든 해상도별 아이콘과 스플래시 파일을 자동 생성할 수 있습니다.

| 파일 경로 (`assets/` 기준) | 필수 여부 | 권장 해상도 (px) | 포맷 / 알파 채널 | 용도 |
| :--- | :---: | :---: | :--- | :--- |
| `assets/icon-only.png` | **필수** | `1024 × 1024` | PNG (**불투명 · 알파 없음**) | iOS App Icon, Android 레거시 아이콘, PWA 아이콘 원본 |
| `assets/icon-foreground.png` | **필수** | `1024 × 1024` | PNG (**투명 배경 허용**) | Android Adaptive Icon 전경 레이어 (치즈 고양이/로고) |
| `assets/icon-background.png` | **필수** | `1024 × 1024` | PNG (**불투명 · 알파 없음**) | Android Adaptive Icon 배경 레이어 (단색 또는 패턴) |
| `assets/splash.png` | **필수** | `2732 × 2732` | PNG (불투명 권장) | 라이트 모드 스플래시 (iOS + Android 11 이하 + Android 12+ 중앙 로고 기준) |
| `assets/splash-dark.png` | 선택 | `2732 × 2732` | PNG (불투명 권장) | 다크 모드 스플래시 (미제공 시 `splash.png` 사용) |
| `assets/logo.png` *(대안)* | 선택 | `1024 × 1024` | PNG (투명 배경) | `icon-only`·`splash`를 단일 로고+배경색으로 자동 생성할 때 사용 |

### 스토어 등록 전용 그래픽 (별도 보관: 예 `docs/store-assets/` 또는 디자인 폴더)

| 에셋 | 플랫폼 | 규격 (px) | 포맷 / 용량 제한 | 필수 여부 |
| :--- | :--- | :--- | :--- | :---: |
| 스토어 고해상도 아이콘 | Google Play | `512 × 512` | 32-bit PNG, 최대 1 MB | **필수** |
| 그래픽 이미지 (Feature Graphic) | Google Play | `1024 × 500` | PNG 또는 JPEG (24-bit, 알파 없음), 최대 15 MB | **필수** |
| 휴대전화 스크린샷 | Google Play | `1080 × 1920` (세로) 또는 `1920 × 1080` (가로) | PNG/JPEG, 장당 최대 8 MB, **2~8장** | **필수** |
| iPhone 6.9인치 스크린샷 | App Store | `1320 × 2868` (세로) 또는 `2868 × 1320` (가로) | PNG/JPEG (**알파 없음**), **1~10장** | **필수** *(또는 6.3")* |
| iPhone 6.3인치 스크린샷 | App Store | `1206 × 2622` (세로) 또는 `2622 × 1206` (가로) | PNG/JPEG (**알파 없음**), **1~10장** | **필수** *(6.9" 대체 가능)* |
| iPad 13인치 스크린샷 | App Store | `2064 × 2752` (세로) 또는 `2752 × 2064` (가로) | PNG/JPEG (**알파 없음**), **1~10장** | iPad 지원 시 **필수** |

---

## 2. 앱 아이콘(App Icon) 상세 규격

### 2.1 공통 제작 원칙
- **정사각형 풀블리드(Full-bleed)**: 모서리를 미리 둥글게 자르지 마세요. iOS(스쿼클)와 Android(원형/둥근 사각형/물방울 등 제조사별 마스크)가 런타임에 자동으로 마스킹합니다.
- **색 공간**: `sRGB` (iOS는 Display P3도 지원하나, 양대 플랫폼 색상 일치를 위해 `sRGB` 권장).
- **작은 크기 가독성**: 실제 홈 화면에서 `48~60 dp` 크기로 축소되므로 미세한 텍스트(긴 게임 제목 등)는 넣지 말고 **치즈 고양이 얼굴 + 셰프 모자/크루아상** 같은 명확한 실루엣 중심으로 구성합니다.

### 2.2 Android Adaptive Icon (안전 영역 규격)

Android 8.0+ Adaptive Icon은 `108 × 108 dp` 캔버스 중 중앙 `72 × 72 dp`만 화면에 보이고, 바깥쪽 `18 dp` 여백은 패럴랙스/애니메이션 및 마스크 여유 공간으로 사용됩니다. 핵심 캐릭터는 **중앙 지름 `66 dp` 원(전체의 약 61~66%)** 안에 배치해야 어떤 기기에서도 잘리지 않습니다.

```text
+------------------------------------------+  1024 px (108 dp) 전체 캔버스
|           외곽 블리드 영역 (잘림)          |
|    +--------------------------------+    |   683 px (72 dp)  뷰포트 영역
|    |    . - - - - - - - - - - .     |    |
|    |  /                         \   |    |
|    | |   [ 치즈냥 핵심 실루엣 ]   |  |    |   626 px (66 dp)  절대 안전 원 (Safe Zone)
|    |  \                         /   |    |   * 1024px 기준 중앙 626~676px 원 내부 배치
|    |    ' - - - - - - - - - - '     |    |
|    +--------------------------------+    |
|                                          |
+------------------------------------------+
```

- **`icon-foreground.png` (`1024 × 1024`)**: 투명 배경 위 중앙 `626 × 626 px` 원 안에 치즈 고양이 캐릭터 배치.
- **`icon-background.png` (`1024 × 1024`)**: 불투명 단색(예: 크림/버터 `#FFF2CC`) 또는 은은한 체크/빵집 패턴.
- **테마 아이콘(Monochrome, 선택 · Android 13+)**: Material You 테마 아이콘 대응 시 단색 알파 마스크(`ic_launcher_monochrome.xml`)를 추가하면 최신 Android 홈 화면과 자연스럽게 어울립니다.

#### Android 자동 생성 밀도별 출력 규격 (참고)

| 폴더 (`android/app/src/main/res/`) | 레거시 `ic_launcher` | Adaptive Layer (`108 dp`) |
| :--- | :---: | :---: |
| `mipmap-mdpi` (1x) | `48 × 48 px` | `108 × 108 px` |
| `mipmap-hdpi` (1.5x) | `72 × 72 px` | `162 × 162 px` |
| `mipmap-xhdpi` (2x) | `96 × 96 px` | `216 × 216 px` |
| `mipmap-xxhdpi` (3x) | `144 × 144 px` | `324 × 324 px` |
| `mipmap-xxxhdpi` (4x) | `192 × 192 px` | `432 × 432 px` |

### 2.3 iOS App Icon 상세 규격
- **단일 마스터 규격**: Xcode 14+ / 26+ 에서는 `AppIcon.appiconset`에 **`1024 × 1024 px` 단일 이미지(Single Size)** 만 등록하면 모든 iPhone/iPad/설정/알림 크기가 자동 생성됩니다.
- **투명(Alpha) 채널 절대 금지**: iOS 아이콘에 투명 픽셀 또는 알파 채널이 포함되면 App Store Connect 업로드 시 **즉시 리젝(ITMS-90717)** 됩니다. Export 시 반드시 *Alpha Channel OFF (RGB 24-bit)* 로 저장하세요.
- **iOS 18 / 26+ 다크·틴트 아이콘 (선택)**: Xcode `AppIcon.appiconset`에서 `Any Appearance`(기본), `Dark`(어두운 배경용), `Tinted`(그레이스케일 틴트용) 3종을 제공하면 iOS 홈 화면 커스터마이징 시 더욱 완성도 높게 표시됩니다.

### 2.4 웹 / PWA 파비콘 규격 (웹 버전 일관성용)

메인 웹 게임(`public/` 등)과 아이콘 브랜딩을 맞출 때 참고하는 규격입니다.

| 파일명 | 크기 (px) | 용도 |
| :--- | :---: | :--- |
| `favicon.ico` / `favicon-32x32.png` | `16 × 16`, `32 × 32` | 데스크톱 브라우저 탭 |
| `apple-touch-icon.png` | `180 × 180` | iOS Safari "홈 화면에 추가" (불투명) |
| `icon-192.png` | `192 × 192` | PWA 매니페스트 기본 아이콘 |
| `icon-512.png` | `512 × 512` | PWA 스플래시 / 설치 배너 (maskable 안전영역 80% 이내) |

---

## 3. 스플래시 화면(Splash Screen) 상세 규격

### 3.1 원본 캔버스 및 안전 영역 (`2732 × 2732 px`)

다양한 기기 종횡비(세로 9:20 초장방형 스마트폰, 가로 16:9, 태블릿 4:3)에서 `CENTER_CROP`으로 잘려도 로고가 온전하게 보이려면 **정사각형 `2732 × 2732 px` 캔버스의 중앙 `1200 × 1200 px` 안전 영역** 안에 로고와 캐릭터를 배치해야 합니다.

```text
+------------------------------------------------+  2732 px
|              배경색 / 은은한 배경 패턴            |
|                                                |
|           +------------------------+           |
|           |                        |           |
|           |   [ 치즈냥 로고 / 일러 ] | 1200 px   |  ← 중앙 안전 영역 (모든 기기에서 보장)
|           |                        |           |
|           +------------------------+           |
|                                                |
|  * 상하/좌우 외곽 766px 영역은 기기 비율에 따라   |
|    자동으로 크롭되므로 텍스트/캐릭터 배치 금지     |
+------------------------------------------------+
```

### 3.2 Android 12+ SplashScreen API 주의사항 (중요!)

Android 12(API 31) 이상부터는 Google의 시스템 `SplashScreen API`가 강제 적용됩니다. **전체 화면 일러스트를 스플래시로 그대로 띄울 수 없으며**, OS가 지정한 **단색 배경 + 중앙 원형 아이콘** 형태로만 표시됩니다.

| 요소 | Android 12+ 규격 | 설명 |
| :--- | :--- | :--- |
| **배경색 (`windowSplashScreenBackground`)** | 단색 Hex (예: `#FFF6E5`) | 그라데이션·이미지 불가, 반드시 단색 |
| **중앙 아이콘 (배경 없는 형태)** | 전체 `288 × 288 dp` / 원형 마스크 지름 **`240 dp`** | 마스크 바깥은 원형으로 잘림 |
| **중앙 아이콘 (원형 배경 포함 형태)** | 전체 `240 × 240 dp` / 안전 지름 **`160 dp`** | 아이콘 뒤 원형 배지 사용 시 |
| **권장 전략** | 단색 배경 + 치즈냥 마스코트/심볼 로고 | 복잡한 전체화면 배경 대신 깔끔한 심볼을 쓰고, 웹 로딩 직후 게임 자체 타이틀 화면으로 자연스럽게 페이드 전환 |

### 3.3 iOS Launch Screen (`LaunchScreen.storyboard`)
- Capacitor 기본 템플릿은 `ios/App/App/Assets.xcassets/Splash.imageset`에 3개 슬롯(`1x`, `2x`, `3x` — `@capacitor/assets`가 `2732 × 2732` 기반으로 채워줌)을 배치하고 `LaunchScreen.storyboard`가 전체 화면에 표시합니다.
- **깜빡임 없는 전환 팁**:
  1. `LaunchScreen.storyboard` 배경색, `capacitor.config.ts`의 `SplashScreen.backgroundColor`, 웹 게임 `index.html`의 `body { background-color: #FFF6E5; }`를 **동일한 Hex 코드**로 통일합니다.
  2. `capacitor.config.ts`에서 `launchAutoHide: false`로 두고, 게임 첫 화면 렌더링 완료 시 `SplashScreen.hide({ fadeOutDuration: 300 })`를 호출하면 흰 화면 깜빡임(FOUC)이 완전히 사라집니다.

---

## 4. `@capacitor/assets` 자동 생성 실행 방법

> **버전 주의**: Node.js / npm 12+ 환경에서는 `@capacitor/assets` **4.0.0 이상**을 사용하세요.

### 4.1 폴더 배치
프로젝트 루트에 `assets/` 폴더를 만들고 원본 PNG 파일을 배치합니다.

```text
cheese-cat-bakery/
└── assets/
    ├── icon-only.png          # 1024x1024 (불투명, iOS/레거시용)
    ├── icon-foreground.png    # 1024x1024 (투명 배경, Android Adaptive 전경)
    ├── icon-background.png    # 1024x1024 (불투명, Android Adaptive 배경)
    ├── splash.png             # 2732x2732 (라이트 스플래시)
    └── splash-dark.png        # 2732x2732 (선택: 다크 스플래시)
```

### 4.2 설치 및 리소스 생성 명령

```bash
# 개발 의존성 설치
npm install -D @capacitor/assets@^4

# Android + iOS 아이콘 및 스플래시 일괄 생성
npx capacitor-assets generate \
  --iconBackgroundColor '#FFF6E5' \
  --iconBackgroundColorDark '#2C221E' \
  --splashBackgroundColor '#FFF6E5' \
  --splashBackgroundColorDark '#2C221E'

# 특정 플랫폼만 재생성할 때
npx capacitor-assets generate --android
npx capacitor-assets generate --ios
```

### 4.3 생성 후 확인 포인트
- **Android**: `android/app/src/main/res/mipmap-*/` 및 `drawable-*/splash.png`, `values/styles.xml`의 `windowSplashScreenBackground` 색상 확인.
- **iOS**: Xcode에서 `App/Assets.xcassets/AppIcon` 및 `Splash` 열어서 경고가 없는지, 투명 채널 경고가 없는지 확인.
- **iOS 캐시 이슈**: Xcode 시뮬레이터/실기기에서 아이콘이나 스플래시가 이전 이미지로 보일 때는 기기에서 앱을 삭제하고 재부팅 후 재설치해야 iOS 런치스크린 캐시가 갱신됩니다.

---

## 5. 스토어 프로모션 그래픽 및 스크린샷 상세 규격

### 5.1 Google Play Store
- **앱 아이콘 (`512 × 512 px`)**:
  - 32-bit PNG, 최대 1,024 KB.
  - 정사각형 풀블리드로 제작(Play 스토어가 자동으로 둥근 모서리 20% + 드롭 섀도우 적용).
  - 아이콘에 "NEW", "무료", "1위" 같은 프로모션 배지 텍스트 금지 (정책 위반).
- **그래픽 이미지 / Feature Graphic (`1024 × 500 px`)**:
  - PNG 또는 24-bit JPEG(알파 없음), 최대 15 MB.
  - 스토어 상단 배너 및 홍보 카드에 표시. 가장자리 15%는 잘릴 수 있으므로 로고·캐릭터·핵심 문구를 중앙 안전영역에 배치.
- **스크린샷 (2 ~ 8장)**:
  - 포맷: PNG 또는 JPEG, 장당 최대 8 MB, 최소 변 320 px ~ 최대 변 3,840 px.
  - 권장 해상도: 세로 게임 `1080 × 1920 px` (9:16) / 가로 게임 `1920 × 1080 px` (16:9).
  - 1~3번 스크린샷이 검색 결과 및 스토어 첫 화면에 바로 노출되므로 가장 매력적인 플레이 화면(베이커리 운영, 치즈 고양이 육성/교감, 빵 도감/꾸미기)을 앞쪽에 배치.

### 5.2 Apple App Store
- **포맷 공통**: PNG 또는 JPEG, **알파 채널(투명도) 없음**, RGB 색 공간, 72 DPI.
- **iPhone 필수 스크린샷** (1~10장, 아래 두 크기 중 최신 기본 슬롯 1세트 업로드 시 하위 iPhone 크기 자동 축소 적용):
  - **6.9인치 디스플레이 (권장)**: 세로 `1320 × 2868 px` (또는 `1290 × 2796 px`) / 가로 `2868 × 1320 px`
  - **6.3인치 디스플레이**: 세로 `1206 × 2622 px` / 가로 `2622 × 1206 px`
- **iPad 필수 스크린샷** *(iPad 지원 앱인 경우에만)*:
  - **13인치 iPad 디스플레이**: 세로 `2064 × 2752 px` (또는 `2048 × 2732 px`) / 가로 `2752 × 2064 px`
- **앱 미리보기 동영상 (선택, App Preview)**:
  - 길이 15~30초, 최대 500 MB, `.mov` / `.mp4` (H.264 또는 ProRes 422), 30 fps, 실제 게임 플레이 캡처 기반 (과장된 CGI 금지).

---

## 6. 치즈냥 베이커리(Cheese Cat Bakery) 비주얼 & QA 체크리스트

### 6.1 추천 컬러 팔레트 가이드 (아이콘 · 스플래시 통일감)
- **메인 배경 (버터 크림)**: `#FFF6E5` (따뜻하고 포근한 베이커리 분위기, 스플래시 기본 배경색 권장)
- **포인트 컬러 (치즈 오렌지)**: `#F5A623` / `#FFB84D` (치즈 고양이 메인 톤)
- **보조 컬러 (구운 빵 브라운)**: `#6B4226` (로고 외곽선·텍스트 대비 확보용)
- **다크 모드 배경 (에스프레소 브라운)**: `#2C221E` (다크 스플래시 및 다크 아이콘용)

### 6.2 에셋 최종 납품/생성 전 검증 체크리스트
- [ ] `assets/icon-only.png`가 정확히 `1024 × 1024 px`이며 **알파(투명) 채널이 없는가?**
  - 검증 명령(ImageMagick 또는 Python Pillow): `file assets/icon-only.png` 실행 시 `8-bit/color RGB` (RGBA 아님) 확인
- [ ] `assets/icon-foreground.png`의 치즈 고양이 얼굴/로고가 중앙 지름 `626 px` 안전 원 안에 들어가는가?
- [ ] `assets/splash.png`가 `2732 × 2732 px`이며 주요 로고가 중앙 `1200 × 1200 px` 안에 있는가?
- [ ] Android 12+ 기기에서 원형으로 크롭된 스플래시 로고가 어색하게 잘리지 않는가?
- [ ] 홈 화면 크기(`48 dp` / `60 pt`)로 축소해 봤을 때 치즈 고양이와 베이커리 콘셉트가 한눈에 인식되는가?
- [ ] App Store용 모든 스크린샷에 알파 채널이 없고 정확한 픽셀 치수(`1320 × 2868` 등)와 일치하는가?
- [ ] Google Play용 아이콘(`512 × 512`)과 Feature Graphic(`1024 × 500`)의 용량 제한(각 1 MB / 15 MB)을 초과하지 않는가?

### 6.3 에셋 규격 빠른 검증 명령 (macOS / Linux)

원본 에셋 제작 후 터미널에서 크기와 알파 채널 여부를 빠르게 점검할 수 있습니다.

```bash
# 1. PNG 해상도 및 색상 채널 확인 (iOS 아이콘은 'RGB'여야 하며 'RGBA'면 안 됨)
file assets/*.png

# 2. Python Pillow로 알파 채널 제거 (iOS용 icon-only.png 보정 예시)
python3 -c "
from PIL import Image
im = Image.open('assets/icon-only.png').convert('RGB')
assert im.size == (1024, 1024), f'Expected 1024x1024, got {im.size}'
im.save('assets/icon-only.png', format='PNG', optimize=True)
print('OK: assets/icon-only.png -> 1024x1024 RGB (no alpha)')
"
```
