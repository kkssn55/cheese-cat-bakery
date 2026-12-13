# iOS TestFlight 연동 준비 가이드

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`) — **가로형(Landscape) iOS/Android 힐링 고양이 베이커리 경영 시뮬레이션 앱**
> **확정 Bundle ID**: `com.studioashbell.cheesecatbakery`
> **개발사 / 팀 표기**: Studio Ashbell
> **중요 안내**: 이 문서는 **TestFlight 연동 사전 준비 및 실기기 QA 가이드**입니다. 실제 App Store Connect 업로드 및 스토어 제출은 메인 게임 빌드·서명 시크릿이 준비된 뒤 사용자가 직접 실행합니다.
> **연계 문서**: [Capacitor 래핑 설정 가이드](./capacitor-setup.md) · [스토어 등록 체크리스트](./store-release-checklist.md) · [스토어 메타데이터 · 개인정보 초안](./store-metadata-privacy.md) · [아이콘/스플래시 규격](./icon-splash-spec.md)

---

## 1. 사전 요구사항 및 현재 연동 상태 체크 (`main` v0.5.0 · PR #11 v0.6.0 기준)

> **현재 확인된 상태**: GitHub Actions **iOS · TestFlight (`49090767006` `main` v0.5.0 / `49095565783` PR #11 v0.6.0 빌드 `202612130958`)** 이 `Xcode 27.2 (iOS 27.2 SDK)` 러너에서 **`com.studioashbell.cheesecatbakery`** 로 아카이브·서명·TestFlight 업로드까지 성공(`** EXPORT SUCCEEDED **`)했습니다. 아래는 충분한 구현 완료 후 외부 TestFlight 베타 운영 전 남은 준비 항목입니다. *(스토어 심사 제출은 하지 않습니다.)*

- [x] **Apple Developer Program** 및 App Store Connect 앱(`com.studioashbell.cheesecatbakery`) 등록 · API Key 시크릿 작동 확인 (`tools/ci/asc_resolve.mjs`)
- [x] **Xcode 27.2 (iOS 27.2 SDK)** CI 파이프라인 구축 (`.github/workflows/ios-testflight.yml`, Capacitor 9 · Node 24)
- [x] `ios/App/App.xcodeproj/project.pbxproj`의 `PRODUCT_BUNDLE_IDENTIFIER` 영구 통일 완료 (`com.studioashbell.cheesecatbakery`, 이슈 #3 종료)
- [x] `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` — **파스텔톤 · 무알파 `1024 × 1024 px` RGB** 반영 완료
- [x] `ios/App/App/Info.plist` — 가로형 고정(`LandscapeLeft`/`LandscapeRight`), `UIRequiresFullScreen`, `UIStatusBarHidden`, `ITSAppUsesNonExemptEncryption = false`, `NSPhotoLibraryAddUsageDescription` 반영 완료
- [x] `.github/workflows/ios-testflight.yml` 푸시 트리거 축소(`main` / `workflow_dispatch` / `[testflight]` 커밋 태그) — **PR #11에 반영 완료** (머지 대기)
- [ ] `ios/App/App/PrivacyInfo.xcprivacy` 파일 추가 및 Xcode 타겟 포함 *(스펙 완성: [release-remediation-specs.md §1](./release-remediation-specs.md), 파일 생성·pbxproj 등록은 Claude 몫)*
- [ ] `TARGETED_DEVICE_FAMILY = "1,2"` 결정 *(비교 자료 완성: [release-remediation-specs.md §4](./release-remediation-specs.md) — v1.0 iPhone 전용 `"1"` 권장)*
- [ ] 이슈 #4/#5/#6 연동 시 추가: **Sign in with Apple** · **In-App Purchase** Capability, `GoogleService-Info.plist`(Actions Secret), `NSUserTrackingUsageDescription` / `GADApplicationIdentifier` / `SKAdNetworkItems`

---

## 2. Apple Developer Portal & App Store Connect 사전 등록

### 2.1 App ID (Identifier) & 필수 Capabilities 등록
1. [Apple Developer Portal](https://developer.apple.com/account/resources/identifiers/list) > **Identifiers (+)** > **App IDs** > **App** 선택.
2. 아래 값 입력:
   - **Description**: `Cheese Cat Bakery`
   - **Bundle ID (Explicit)**: `com.studioashbell.cheesecatbakery`
3. **필수 Capabilities 체크**:
   - **`Sign in with Apple`** *(Firebase Google 로그인을 제공하므로 Apple Guideline 4.8 필수)*
   - **`In-App Purchase`** *(캐릭터/유료 재화 해금 및 구매 복원)*
   - *(선택 · 추후 이벤트/행동력 알림 도입 시: `Push Notifications`)*
4. **Continue > Register** 클릭.

### 2.2 App Store Connect 앱 레코드 및 Sandbox 테스터 준비
1. [App Store Connect](https://appstoreconnect.apple.com) > **앱 (+)** > **신규 앱** 선택:

| 항목 | 입력 값 | 비고 |
| :--- | :--- | :--- |
| **플랫폼** | `iOS` | |
| **이름** | `치즈냥 베이커리` | 30자 이내 |
| **기본 언어** | `한국어` | 영어(`en-US`) 현지화 추가 권장 |
| **번들 ID** | `com.studioashbell.cheesecatbakery` | 2.1에서 등록한 Explicit ID |
| **SKU** | `studioashbell-cheesecatbakery-ios` | 내부 관리용 고유 문자열 |
| **사용자 액세스** | `전체 액세스` | |

2. **IAP 테스트용 Sandbox 테스터 생성**:
   - App Store Connect > **사용자 및 액세스 > Sandbox > 테스터 (+)** 에서 실제 Apple ID와 겹치지 않는 테스트 이메일 등록 (TestFlight 빌드에서 실제 결제 없이 인앱결제·구매 복원 검증 가능).

---

## 3. 서명(Signing) 및 Xcode 프로젝트 설정

### 3.1 로컬 Mac 빌드 (Xcode 자동 서명 — 초기 테스트 권장)
1. `npx cap open ios` 실행.
2. `App` 타겟 > **Signing & Capabilities**:
   - **Automatically manage signing**: 체크
   - **Team**: Studio Ashbell 선택
   - **Bundle Identifier**: `com.studioashbell.cheesecatbakery` 확인
   - **+ Capability**: `Sign in with Apple`, `In-App Purchase` 추가 확인
3. **General** 탭:
   - **Display Name**: `치즈냥 베이커리`
   - **Version (`MARKETING_VERSION`)**: `1.0.0`
   - **Build (`CURRENT_PROJECT_VERSION`)**: `1` *(업로드마다 정수 +1 증가)*
   - **Minimum Deployments**: `iOS 15.0` (Capacitor 8) 또는 `iOS 16.0` (Capacitor 9)
   - **Deployment Info > Device Orientation**: **`Landscape Left`**, **`Landscape Right`** 만 체크 (`Portrait`, `Upside Down` 해제), **`Requires full screen`** 체크
   - **Supported Destinations**: 초기 iPhone 집중 출시 시 `iPhone`만 유지 (iPad 가로형 레이아웃 검증 전이라면 iPad 제거 권장)

### 3.2 App Store Connect API Key 발급 (CI/CLI 자동 업로드 준비용)
1. App Store Connect > **사용자 및 액세스 > 통합(Integrations) > App Store Connect API** > **키 생성(+)**.
2. 이름 `cheese-cat-bakery-testflight-ci`, 액세스 `앱 관리자(App Manager)` 지정.
3. 1회 다운로드 가능한 `.p8` 파일과 아래 3개 값을 시크릿 매니저에 보관 (**Git 커밋 절대 금지**):
   - `APP_STORE_CONNECT_API_KEY_ID`
   - `APP_STORE_CONNECT_ISSUER_ID`
   - `APP_STORE_CONNECT_API_KEY_BASE64`

---

## 4. Archive 및 TestFlight 업로드 절차 (메인 빌드 준비 완료 후 실행)

> **주의**: 실제 업로드·제출 명령은 메인 게임 빌드와 서명 준비가 완료된 뒤 Mac 환경에서 수동 실행합니다.

### 방법 A: Xcode GUI (최초 1회 권장)
```bash
npm run build
npx cap sync ios
npx cap open ios
```
1. 상단 타겟 기기를 **Any iOS Device (arm64)** 로 선택.
2. **Product > Archive** → Organizer 창에서 **Distribute App > App Store Connect > Upload**.

### 방법 B: CLI (`xcodebuild`) + `ExportOptions.plist`
[`docs/templates/ExportOptions.plist`](./templates/ExportOptions.plist)의 `YOUR_APPLE_TEAM_ID`를 실제 Team ID로 채워 실행합니다. *(기본 `destination`은 로컬 `.ipa` 추출용 `export`이며, 실제 TestFlight 업로드 시에만 `upload`로 변경)*

```bash
npm run build
npx cap sync ios

xcodebuild \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Release \
  -destination "generic/platform=iOS" \
  -archivePath build/CheeseCatBakery.xcarchive \
  archive

xcodebuild \
  -exportArchive \
  -archivePath build/CheeseCatBakery.xcarchive \
  -exportOptionsPlist docs/templates/ExportOptions.plist \
  -exportPath build/ipa \
  -allowProvisioningUpdates
```

---

## 5. TestFlight 테스트 그룹 구성 및 릴리즈 노트 초안

### 5.1 내부 테스트 (Internal Testing — 즉시 배포, 무심사)
- [ ] **내부 그룹 생성**: `Studio Ashbell QA` (최대 100명, App Store Connect 사용자)
- [ ] **자동 배포 활성화** → 처리 완료(10~30분) 후 즉시 iPhone TestFlight 앱에서 설치

### 5.2 외부 테스트 (External Testing — 지인/커뮤니티 클로즈드 베타)
- [ ] **외부 그룹 생성**: `치즈냥 베타 테스터` (최대 10,000명)
- [ ] **테스트 정보(Test Information)** 초안:
  - **베타 앱 설명**:
    > 20대 여성과 캣맘을 위한 가로형 힐링 고양이 베이커리 경영 시뮬레이션 「치즈냥 베이커리」의 iOS 베타 버전입니다. 주문 압박 없는 2.5D 반자동 베이커리 꾸미기/관리, 3D 리깅 치즈냥 쓰다듬기 교감, 선택형 3분 주문 미니게임, 친구 베이커리 방문·자랑 기능을 자유롭게 테스트하고 피드백을 남겨 주세요!
  - **테스트 대상 (`What to Test`) 초안**:
    > 1. 가로형 화면 전환 및 Dynamic Island/노치 좌·우 최소 HUD 여백 확인
    > 2. 2.5D 메인 반자동 수익 틱(초기 8초당 1코인 · 레벨/꾸미기 배율), 분위기 연출 손님 겹침 0, 오프라인 정산(최대 8시간) 확인
    > 3. 선택형 3분 주문 미니게임(오븐 클릭 · 빵/재료 수집 스테이지) 흐름 및 보상 정산 확인
    > 4. 3D 교감/호감도 탭 쓰다듬기 반응, 점눈/매끈한 텍스처 비주얼 품질 및 프레임/발열 확인
    > 5. Google / Apple 로그인·계정 삭제, 친구 베이커리 방문·자랑, 선택형 보상광고(강제 광고 없음), Sandbox IAP·구매 복원 동작
- [ ] **베타 앱 심사(Beta App Review)** 제출 (동일 버전 첫 외부 빌드만 24~48시간 심사; 빌드 만료 90일 관리)

---

## 6. TestFlight 실기기 통합 QA 체크시트 (제출 전 필수 통과)

| 번호 | 카테고리 | 점검 항목 | 합격 기준 | 상태 |
| :---: | :--- | :--- | :--- | :---: |
| 1 | **아이콘 · 스플래시** | 파스텔톤 아이콘 & 가로형 스플래시 | 홈 화면 파스텔 아이콘 깨짐 없음, 스플래시→인트로/2.5D 타이틀 흰 화면 깜빡임 없음 | [ ] |
| 2 | **가로형 · Safe Area** | 좌/우 180도 가로 회전 & 노치 대응 | 세로로 돌아가지 않음, Dynamic Island 좌·우 배치 모두에서 최소 HUD 버튼 가림 없음 | [ ] |
| 3 | **2.5D 메인 · 비주얼** | 반자동 오토(8초/1코인) · 손님 겹침 0 · 스타일 | 주문 압박 없음, 손님 겹침 0, 점눈/작은 동공(검은 고양이 눈동자 보임)·매끈한 텍스처·쇠맛/AI티 없음 | [ ] |
| 4 | **3D 교감 탭** | 3D 리깅 쓰다듬기 · WebGL 안정성 | 드래그 쓰다듬기 반응 부드러움(반려 Tripo GLB 미사용), 탭 왕복 10회 및 15분 플레이 시 크래시/과열 없음 | [ ] |
| 5 | **꾸미기 · 방치 · 8시간 상한** | 매장 꾸미기/관리 배율 · 알바생 · 오프라인 정산 | 꾸미기/관리 시 수익 배율 반영, 오프라인 8시간 상한 정산 및 서버 최소 데이터 동기화 일치 | [ ] |
| 6 | **3분 주문 미니게임** | 선택형 3분 스테이지 미니게임 | 오븐 클릭·빵/재료 수집 스테이지 정상 진행, 행동력 소모 및 클리어 수익 정산 일치 | [ ] |
| 7 | **로그인 · 계정 삭제** | Firebase Apple / Google 로그인 & 탈퇴 | Sign in with Apple & Google 로그인 성공, 기기 이어하기 성공, 인앱 계정 탈퇴(5.1.1(v)) 정상 동작 | [ ] |
| 8 | **선택형 보상광고** | ATT 팝업 · 보상광고 전용 정책 | 강제 전면/배너 광고 0회, ATT 거부 시에도 비맞춤형 선택형 보상광고 시청 및 보상 지급 정상 | [ ] |
| 9 | **인앱결제 (IAP)** | Sandbox 구매 · 캐릭터 해금 · 구매 복원 | Sandbox 결제 후 캐릭터/테마/재화 즉시 지급, 재설치 후 [구매 복원] 정상 복구 | [ ] |
| 10 | **소셜 · 사운드 · 관측성** | 베이커리 방문/자랑 · 무음 스위치 · 이상 감지 | 타 유저 꾸미기 베이커리 렌더링, 백그라운드 BGM 즉시 정지, 오류/이상 플레이 로그 운영 대시보드 수신 | [ ] |
