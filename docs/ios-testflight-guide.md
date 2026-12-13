# iOS TestFlight 연동 준비 가이드

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`)
> **확정 Bundle ID**: `com.studioashbell.cheesecatbakery`
> **개발사 / 팀 표기**: Studio Ashbell
> **중요 안내**: 이 문서는 **연동 준비 및 사전 설정 가이드**입니다. 실제 App Store Connect 업로드 및 스토어 제출은 메인 게임 빌드·실기기 검증이 완료된 뒤 사용자가 직접 실행합니다.
> **연계 문서**: [Capacitor 래핑 설정 가이드](./capacitor-setup.md) · [스토어 등록 체크리스트](./store-release-checklist.md) · [아이콘/스플래시 규격](./icon-splash-spec.md)

---

## 1. 사전 요구사항 체크

- [ ] **Apple Developer Program** 멤버십 활성 상태 (개인 또는 법인, 연 \$99)
- [ ] **macOS + Xcode 26 이상 (iOS 26 SDK 이상)** 설치 완료 *(2026년 4월 28일부터 App Store Connect 업로드 필수 기준)*
- [ ] Capacitor iOS 프로젝트 생성 완료 (`npx cap add ios && npx cap sync ios`)
- [ ] `ios/App/App/Assets.xcassets/AppIcon.appiconset`에 알파 채널 없는 `1024 × 1024 px` 아이콘 등록 완료
- [ ] `ios/App/App/PrivacyInfo.xcprivacy` 파일 타겟 포함 완료 ([템플릿](./templates/PrivacyInfo.xcprivacy))
- [ ] `ios/App/App/Info.plist`에 `ITSAppUsesNonExemptEncryption = false` 설정 완료

---

## 2. Apple Developer Portal & App Store Connect 사전 등록

### 2.1 App ID (Identifier) 등록
1. [Apple Developer Portal](https://developer.apple.com/account/resources/identifiers/list) > **Identifiers (+)** > **App IDs** > **App** 선택.
2. 아래 값 입력:
   - **Description**: `Cheese Cat Bakery`
   - **Bundle ID (Explicit)**: `com.studioashbell.cheesecatbakery`
3. **Capabilities**: 오프라인 싱글플레이어 게임 기본 상태에서는 별도 Capability 추가 불필요.
   - *(추후 도입 시 추가: Game Center, In-App Purchase, Push Notifications, iCloud 등)*
4. **Continue > Register** 클릭.

### 2.2 App Store Connect 앱 레코드 생성
1. [App Store Connect](https://appstoreconnect.apple.com) > **앱 (+)** > **신규 앱** 선택.
2. 아래 정보 입력:

| 항목 | 입력 값 | 비고 |
| :--- | :--- | :--- |
| **플랫폼** | `iOS` | |
| **이름** | `치즈냥 베이커리` | 중복 시 `치즈냥 베이커리 - 고양이 빵집 타이쿤` 등 조정 (30자 이내) |
| **기본 언어** | `한국어` | 글로벌 출시 시 영어(U.S.) 현지화 추가 |
| **번들 ID** | `com.studioashbell.cheesecatbakery` | 2.1에서 등록한 ID 선택 |
| **SKU** | `studioashbell-cheesecatbakery-ios` | 내부 관리용 고유 문자열 (스토어 비노출) |
| **사용자 액세스** | `전체 액세스` | 팀원 역할 분리가 필요하면 `제한된 액세스` |

---

## 3. 서명(Signing) 및 프로젝트 설정

### 3.1 로컬 Mac 빌드 (Xcode 자동 서명 — 초기 테스트 권장)
1. `npx cap open ios` 실행.
2. 좌측 프로젝트 네비게이터에서 `App` 프로젝트 > `App` 타겟 선택.
3. **Signing & Capabilities** 탭:
   - **Automatically manage signing**: 체크
   - **Team**: Studio Ashbell (Apple Developer 팀) 선택
   - **Bundle Identifier**: `com.studioashbell.cheesecatbakery` 확인
4. **General** 탭:
   - **Display Name**: `치즈냥 베이커리`
   - **Version (`MARKETING_VERSION`)**: `1.0.0`
   - **Build (`CURRENT_PROJECT_VERSION`)**: `1` *(TestFlight 업로드마다 정수 +1 증가 필수)*
   - **Minimum Deployments**: `iOS 15.0` (Capacitor 8) 또는 `iOS 16.0` (Capacitor 9)
   - **Supported Destinations**: 초기 iPhone 집중 출시 시 `iPhone`만 유지 (iPad 대응 준비 전이라면 iPad 제거 권장)

### 3.2 App Store Connect API Key 발급 (CI/CLI 자동 업로드 준비용)

Fastlane 또는 GitHub Actions에서 2FA 입력 없이 TestFlight 빌드를 업로드하려면 API Key를 미리 발급해 둘 수 있습니다.

1. App Store Connect > **사용자 및 액세스 > 통합(Integrations) > App Store Connect API**.
2. **키 생성(+)** 클릭:
   - **이름**: `cheese-cat-bakery-testflight-ci`
   - **액세스**: `앱 관리자(App Manager)` (또는 `개발자(Developer)` — TestFlight 업로드 가능)
3. 생성 후 1회만 다운로드 가능한 `.p8` 파일(`AuthKey_<KEY_ID>.p8`)과 아래 3개 값을 시크릿 매니저에 보관합니다 (**Git 커밋 절대 금지**):
   - `APP_STORE_CONNECT_API_KEY_ID` (예: `AB12CD34EF`)
   - `APP_STORE_CONNECT_ISSUER_ID` (UUID 형식)
   - `APP_STORE_CONNECT_API_KEY_BASE64` (`base64 -i AuthKey_XXXX.p8`)

---

## 4. TestFlight 빌드 아카이브 및 업로드 절차 (준비 완료 시 실행)

> **주의**: 아래 명령은 실제 TestFlight 빌드를 올릴 준비가 되었을 때 Mac 환경에서 실행합니다. (현재 단계에서는 문서 준비만 완료)

### 방법 A: Xcode GUI (최초 1회 권장)
1. 웹 게임 빌드 및 동기화:
   ```bash
   npm run build
   npx cap sync ios
   npx cap open ios
   ```
2. Xcode 상단 타겟 기기를 **Any iOS Device (arm64)** 로 선택.
3. **Product > Archive** 실행.
4. Archive 완료 후 Organizer 창에서 **Distribute App** → **App Store Connect** → **Upload** 선택.
5. `Manage Version and Build Number`, `Upload Symbols` 옵션 확인 후 업로드.

### 방법 B: CLI (`xcodebuild`) 자동화 명령
`docs/templates/ExportOptions.plist`를 복사해 `TEAM_ID`를 채운 뒤 실행합니다.

```bash
# 1. 웹 빌드 & iOS 동기화
npm run build
npx cap sync ios

# 2. Archive 생성 (SPM 프로젝트 기준: -project ios/App/App.xcodeproj / CocoaPods 사용 시 -workspace ios/App/App.xcworkspace)
xcodebuild \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Release \
  -destination "generic/platform=iOS" \
  -archivePath build/CheeseCatBakery.xcarchive \
  archive

# 3. IPA 생성 및 App Store Connect 업로드 (ExportOptions.plist의 destination=upload 사용 시)
xcodebuild \
  -exportArchive \
  -archivePath build/CheeseCatBakery.xcarchive \
  -exportOptionsPlist docs/templates/ExportOptions.plist \
  -exportPath build/ipa \
  -allowProvisioningUpdates
```

> **참고**: `ExportOptions.plist`의 `destination`을 `export`로 두면 로컬 `.ipa`만 생성되며 업로드하지 않습니다. CI에서 별도 업로드 단계를 분리할 때 유용합니다.

---

## 5. TestFlight 테스트 그룹 구성 및 운영 체크리스트

### 5.1 빌드 처리 및 수출 규정 확인
- [ ] 업로드 후 App Store Connect > **TestFlight > 빌드**에서 상태가 `처리 중` → `테스트 준비 완료`로 변경 확인 (약 10~30분)
- [ ] `Info.plist`에 `ITSAppUsesNonExemptEncryption = false`가 반영되어 별도 암호화 경고 없이 자동 통과 확인

### 5.2 내부 테스트 (Internal Testing — 즉시 테스트)
- [ ] **내부 그룹 생성**: 예) `Studio Ashbell QA` (최대 100명, App Store Connect 등록 사용자 대상)
- [ ] **자동 배포 활성화**: 새 빌드 처리가 끝나면 별도 심사 없이 즉시 TestFlight 앱에 푸시 알림 전송
- [ ] 개발자 본인 iPhone에 **TestFlight** 앱 설치 → 초대 수락 → `치즈냥 베이커리` 설치 확인

### 5.3 외부 테스트 (External Testing — 지인/클로즈드 베타)
- [ ] **외부 그룹 생성**: 예) `치즈냥 베타 테스터` (최대 10,000명)
- [ ] **테스트 정보(Test Information)** 입력:
  - **베타 앱 설명 (예시)**:
    > 귀여운 치즈 고양이와 함께 빵집을 운영하고 내 고양이를 키우는 힐링 타이쿤 게임 「치즈냥 베이커리」의 iOS 베타 테스트 버전입니다. 화면 잘림, 사운드, 세이브 유지 여부 등을 중점적으로 확인해 주세요!
  - **피드백 이메일**: 공식 지원 이메일
  - **연락처 정보**: 이름, 전화번호, 이메일
  - **로그인 필요 여부**: 체크 해제 (로그인 없는 싱글플레이어 게임 기준)
- [ ] **테스트 대상(`What to Test`)** 작성 예시:
  > - 첫 실행 시 스플래시 → 타이틀 화면 전환이 자연스러운지 확인
  > - 빵 굽기/손님 응대/고양이 교감 터치 반응 및 진동 확인
  > - 백그라운드 전환 후 복귀 시 BGM과 게임 상태가 정상 유지되는지 확인
  > - 앱 완전 종료 후 재실행 시 세이브 데이터 유지 확인
- [ ] **베타 앱 심사(Beta App Review)** 제출:
  - 동일 버전(`1.0.0`)의 **첫 번째 외부 테스트 빌드만** 심사 (보통 24~48시간).
  - 같은 버전의 후속 빌드(`1.0.0 (2)`, `(3)`...)는 보통 즉시 승인.
- [ ] 승인 후 이메일 초대 또는 **공개 링크(Public Link)** 생성 (인원 상한 설정 권장).

### 5.4 빌드 번호 및 90일 만료 정책 관리
- 각 TestFlight 빌드는 업로드일로부터 **90일 후 자동 만료**됩니다.
- 동일 `MARKETING_VERSION`(`1.0.0`) 내에서 수정본을 올릴 때마다 `CURRENT_PROJECT_VERSION`(Build 번호)을 `1 → 2 → 3`으로 반드시 올려야 합니다.
- 정식 App Store 제출 시에는 TestFlight에서 최종 검증된 빌드를 그대로 선택할 수 있습니다.

---

## 6. TestFlight 실기기 QA 체크시트

TestFlight 설치 후 실제 iPhone(최소 2개 화면 크기: 노치/Dynamic Island 기기 + 소형 기기 권장)에서 아래 항목을 점검합니다.

| 카테고리 | 점검 항목 | 합격 기준 | 결과 |
| :--- | :--- | :--- | :---: |
| **설치/실행** | 아이콘 & 스플래시 표시 | 깨짐/검은 여백/흰 화면 깜빡임 없이 타이틀 진입 | [ ] |
| **레이아웃** | Safe Area & 노치 대응 | 상단 재화 HUD, 하단 메뉴가 Dynamic Island/홈 바에 가리지 않음 | [ ] |
| **터치 UX** | 연타·드래그·스크롤 | 화면 바운스(rubber-band), 텍스트 선택, 확대 팝업 발생 안 함 | [ ] |
| **사운드** | BGM/SFX & 무음 스위치 | 첫 터치 후 정상 재생, 백그라운드 이동 시 즉시 정지 | [ ] |
| **세이브** | 강제 종료 & 재실행 | 앱 스와이프 종료 및 기기 재부팅 후에도 진행도 유지 | [ ] |
| **오프라인** | 비행기 모드 플레이 | 네트워크 차단 상태에서도 정상 실행·플레이·저장 | [ ] |
| **성능/발열** | 15분 연속 플레이 | 프레임 드랍, WebView 강제 리로드(메모리 초과), 과열 없음 | [ ] |
| **피드백** | TestFlight 스크린샷 리포트 | 테스터가 스크린샷 촬영 → 피드백 전송 정상 수신 확인 | [ ] |
