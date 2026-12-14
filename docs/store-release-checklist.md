# 스토어 등록 및 출시 체크리스트 (Google Play / TestFlight / App Store)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`) — **가로형(Landscape) iOS/Android 힐링 고양이 베이커리 경영 시뮬레이션 앱**
> **확정 패키지/번들 ID**: `com.studioashbell.cheesecatbakery` (개발사: **Studio Ashbell**)
> **작성 기준**: 2026-12-13 확정 방향(반자동 오토 돈벌이 + 매장 꾸미기/관리 배율 + 선택형 3분 주문 미니게임 분리) 및 최신 스토어 정책 반영 *(※ 실제 스토어 제출/결제/구독 변경은 수행하지 않습니다.)*
> **연계 문서**: [Capacitor 래핑 설정 가이드](./capacitor-setup.md) · [iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md) · [스토어 메타데이터 · 개인정보 초안](./store-metadata-privacy.md) · [아이콘/스플래시 규격](./icon-splash-spec.md)

---

## 0. 공통 사전 준비 체크리스트 (양대 스토어 공통)

### 0.1 계정 · 법적 고지 · 웹 페이지 준비
- [ ] **Google Play Console 개발자 계정** 개설 및 신원 인증 완료 (등록비 \$25 일회성)
- [ ] **Apple Developer Program** 가입 완료 (연 \$99, 법인 계정은 D-U-N-S 번호 필요)
- [ ] **공식 지원 이메일** 준비 (스토어 공개용 전용 메일 권장)
- [ ] **개인정보처리방침(Privacy Policy) URL** 호스팅 완료 (HTTPS, 로그인 불필요) — 초안 완성: [store-metadata-privacy.md §4](./store-metadata-privacy.md)
- [ ] **계정 삭제 안내(Account Deletion) URL** 호스팅 완료 (Google Play Data Safety 필수 — 초안 완성: [release-remediation-specs.md §2.4](./release-remediation-specs.md))
- [ ] **고객 지원(Support) URL** 준비 (App Store 필수)

### 0.2 식별자 · 메타데이터 · BM 사전 점검
- [x] **Package Name / Bundle ID 확정**: `com.studioashbell.cheesecatbakery` *(전 구간 통일 완료)*
- [x] **개발사 / 저작권 표기 통일**: `Studio Ashbell` (`© 2026 Studio Ashbell`)
- [x] **스토어 메타데이터 초안(KO/EN) 작성 및 글자 수 검증 완료**: [store-metadata-privacy.md §1](./store-metadata-privacy.md)
- [x] **데이터 보안 / 앱 개인정보 매핑 및 권한 매트릭스 정리 완료**: [store-metadata-privacy.md §2~3](./store-metadata-privacy.md)
- [ ] **버전 번호 동기화**: Android(`versionName` / `versionCode`) 및 iOS(`Version` / `Build`) 일치 확인
- [ ] **인앱결제(IAP) 상품 ID 확정**: 확정형 8종(캐릭터/의상/꾸미기 테마/냥패스/광고 제거/젤리, 뽑기 없음) 상품 ID · 가격 단일화([release-remediation-specs.md §3](./release-remediation-specs.md))
- [ ] **선택형 보상광고(AdMob) 정책 확인**: 강제 전면/배너 광고 없이 선택형 보상광고만 호출되며, 테스트 단계에서는 공식 테스트 광고 ID만 사용
- [ ] **저작권 및 리소스 검증**: 폰트(OFL `Jua-Regular.ttf`), BGM/효과음, 2.5D/3D 에셋 저작권 및 스타일 기준(아이콘만 파스텔, 점눈/작은 동공, 매끈한 텍스처, 쇠맛/AI티 금지) 확인

### 0.3 실기기 통합 QA 사전 점검 (가로형 + 반자동 메인/1분 오븐 러시 + 탑뷰 마을 + 3D 교감 + Firebase + BM)
- [ ] **가로형 고정 · Safe Area · 최소 HUD**: 양방향 가로 회전(`sensorLandscape` / `LandscapeLeft·Right`) 정상, Dynamic Island/펀치홀 안쪽 세이프 영역에서 최소 HUD(골드/수익률 pill, 햄버거 메뉴 1개, 상단 할 일 1줄)만 노출되고 가림 없음
- [ ] **2.5D 반자동 메인 & 말풍선 겹침 0**: 8초 틱 반자동 수입 · 꾸미기/관리 배율 정상, 손님 동선 및 말풍선 겹침 0(탭 가능한 말풍선 보호 포함)
- [ ] **선택형 1분(60초) 오븐 러시 미니게임**: 행동력 5 소모 후 60초(`1:00` 시작) 스테이지 정상 진행, 500점 상한 및 보상 반영(3분 표기·타이머 잔존 0건)
- [ ] **탑뷰 마을 드래그 & 동선 겹침 0**: 가게 문 밖 9개 구역 드래그 패닝 1:1 추종, 소품·도로·보행 캐릭터 동선 겹침 0, 복귀 시 3D 자원 해제
- [ ] **3D 리깅 교감 탭**: 쓰다듬기 부위별 반응, 털색 슬롯/폴백, 15분 이상 플레이 시 발열/WebGL 메모리 누수 없음
- [ ] **방치(8시간 상한) & 서버 최소 데이터 동기화**: 알바생 고용·가게 확장·행동력 회복(3분당 1, 최대 30)·오프라인 경과 정산 및 서버 저장/복원 정상
- [ ] **Firebase Google / Apple 로그인 & 계정 삭제**: 로그인 유도 UX, 기기 간 연동, 설정 내 **[계정 탈퇴]** 정상 동작
- [ ] **선택형 보상광고 & IAP**: 강제 광고 0회, 보상광고 시청 완료 시에만 지급(미연동/취소 시 미지급·횟수 미차감), IAP Sandbox 구매 & **[구매 복원]** 정상
- [ ] **소셜 방문 · 주간 전시 · 비정상 플레이 감지**: 이웃 베이커리 방문/체류 선물 규칙, `detect.js`(8초 틱·8시간 오프라인·1분 오븐 러시 500점 상한 기준) 및 오류 급증 알림 수신 확인
- [ ] **디버그 요소 제거**: `webContentsDebuggingEnabled: false`, 치트/테스트 메뉴 및 임시 문구 제거

---

## 1. Google Play Store 페이지 준비 & 출시 체크리스트

### 1.1 빌드 및 기술 요구사항 (2026년 기준)
- [ ] **Target API Level**: `targetSdkVersion >= 36` (Android 16) 확인 *(현재 CI `targetSdk=37` 충족)*
- [ ] **가로형 고정 확인**: `AndroidManifest.xml`에 `android:screenOrientation="sensorLandscape"` 반영
- [ ] **배포 포맷**: **Android App Bundle (`.aab`)** 릴리즈 빌드
- [ ] **서명 설정**: **Play App Signing** 활성화 + 업로드 키스토어(`.jks`) 등록(현재 AAB 미서명) + Firebase Console에 Play App Signing SHA-1/SHA-256 지문 등록 *(Google Sign-In 필수!)*
- [ ] **16 KB 메모리 페이지 크기 호환성**: 현재 `.so = 0` 자동 충족; AdMob/Billing/소셜 플러그인 추가 후 APK Analyzer로 `.so` 16 KB 정렬 재검증

### 1.2 Play Console 앱 콘텐츠(App Content) 선언
- [ ] **개인정보처리방침**: HTTPS URL 등록
- [ ] **광고(Ads)**: **"예, 앱에 광고가 포함되어 있습니다"** 선택 *(선택형 보상광고 포함 시 필수)*
- [ ] **앱 액세스(App Access)**: 게스트 플레이 또는 심사자용 테스트 계정 정보 입력
- [ ] **콘텐츠 등급(IARC)**: 설문 완료 → 전체이용가 / 한국 GRAC 연동 등급 확인
- [ ] **타겟 연령층(Target Audience) — 매우 중요**:
  - 본 게임은 **20대 여성·캣맘 타깃** 힐링 경영 시뮬레이션이므로 **`만 13세 이상` (또는 `만 16세/18세 이상`)** 을 선택하세요.
  - 귀여운 아기 비율 고양이 그래픽 때문에 심사자가 어린이 대상 앱으로 오인할 수 있으므로, 스토어 문구와 스크린샷에서 "어린이/유아용" 표현을 피하고 성인 힐링 경영 시뮬 톤을 유지합니다.
- [ ] **데이터 보안(Data Safety)**: [store-metadata-privacy.md §3](./store-metadata-privacy.md) 매핑표대로 작성 (Firebase UID, 구매 기록, 게임 진행 최소 데이터, 크래시/성능 로그, 광고 ID + **계정 삭제 URL** 입력)
- [ ] **뉴스/정부/금융/건강 앱 선언**: 해당 없음 체크
- [ ] **카테고리 및 태그**: `게임 > 시뮬레이션` (또는 `캐주얼`), 관련 태그 최대 5개

### 1.3 스토어 등록정보(Store Listing) 에셋 *(가로형 기준)*
> 상세 규격 및 6컷 스토리보드는 [아이콘/스플래시 규격](./icon-splash-spec.md) 참고
- [ ] 앱 아이콘: `512 × 512 px` (32-bit PNG, 1 MB 이하, **파스텔톤 아이콘 마스터**)
- [ ] 그래픽 이미지(Feature Graphic): `1024 × 500 px` (가로형, PNG/24-bit JPEG, 15 MB 이하, **게임 에셋 톤**)
- [ ] 휴대전화 가로형 스크린샷: **`1920 × 1080 px`** (최소 2장 ~ 최대 8장, 권장 6장)
- [ ] 태블릿 가로형 스크린샷 (태블릿 노출 시): `1920 × 1200 px` 이상 2장+
- [ ] 인앱 상품 등록: Play Console > **수익 창출 > 인앱 상품**에 캐릭터/유료 재화 상품 생성 및 활성화

### 1.4 테스트 트랙 및 **개인 계정 비공개 테스트 필수 요건 (12명 / 14일)**
> 2023년 11월 13일 이후 개설된 **개인(Personal) Play 개발자 계정**은 프로덕션 신청 전 비공개 테스트를 반드시 완료해야 합니다. *(법인 계정 면제)*

- [ ] **내부 테스트(Internal Testing)** 트랙에 `.aab` 업로드 → Google Sign-In, Play Billing 테스트 결제, 선택형 보상광고, 3D 교감 탭 검증
- [ ] **비공개 테스트(Closed Testing)** 트랙 생성 및 테스터 **15~20명** 모집 (이탈 버퍼 확보, 최소 12명 옵트인 필수)
- [ ] **연속 14일 유지**: Play Console 기준 12명+ 옵트인 상태 14일 연속 유지 + 기간 중 피드백 반영 패치 1회 이상 배포
- [ ] **프로덕션 액세스 신청(Apply for production)** → 승인 대기 (3~7일) → 단계적 출시(20% → 50% → 100%)

---

## 2. Apple TestFlight 베타 테스트 체크리스트

> 상세 연동 절차, Apple Developer Portal 설정, `ExportOptions.plist`, CLI 아카이브, 실기기 QA 시트는 **[iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md)** 를 따릅니다.

- [ ] Apple Developer Portal에 Explicit App ID `com.studioashbell.cheesecatbakery` 등록 + **Sign in with Apple**, **In-App Purchase** Capability 활성화
- [ ] App Store Connect 신규 앱 생성 (`com.studioashbell.cheesecatbakery`, SKU: `studioashbell-cheesecatbakery-ios`)
- [ ] Xcode 26+ (iOS 26 SDK+) 환경에서 가로형(`LandscapeLeft` / `LandscapeRight`) 빌드 및 `PrivacyInfo.xcprivacy` 포함 확인
- [ ] 내부 테스트(최대 100명, 무심사) → 외부 테스트(최대 10,000명, Beta App Review) 순으로 실기기 QA 완료
- [ ] Sandbox Apple ID로 IAP 결제/구매 복원, Sign in with Apple / Google 로그인, ATT 팝업 + 선택형 보상광고, 계정 삭제 검증 완료

---

## 3. Apple App Store 페이지 준비 & 심사 체크리스트

### 3.1 앱 정보 · 가격 · 개인정보 · IAP
- [ ] **카테고리**: 기본 `게임`, 보조 `시뮬레이션` / `캐주얼`
- [ ] **연령 등급(Age Rating)**: 설문 완료 (사용자 상호작용/인앱결제 항목 정확히 기재)
- [ ] **가격 및 출시 국가**: 무료(₩0) + 인앱결제, 한국/글로벌 출시 국가 설정
- [ ] **인앱 구입(In-App Purchases)**: App Store Connect에 모든 캐릭터/유료 재화 상품 등록(심사용 스크린샷 + 한국어/영어 표시 이름) 및 첫 버전에 함께 심사 제출
- [ ] **앱 개인정보 보호(Nutrition Labels)**: [store-metadata-privacy.md §3](./store-metadata-privacy.md) 매핑표 및 `PrivacyInfo.xcprivacy`와 100% 일치 확인

### 3.2 버전 메타데이터 및 가로형 에셋
- [ ] **iPhone 가로형 스크린샷** (알파 채널 없는 PNG/JPEG, 권장 6장):
  - **6.9인치**: **`2868 × 1320 px`** *(또는 `2796 × 1290 px`)*
  - **6.3인치**: **`2622 × 1206 px`** *(6.9인치 대체 가능)*
- [ ] **iPad 13인치 가로형 스크린샷**: **`2752 × 2064 px`** *(iPad 지원 시 필수; iPhone 전용 출시 시 불필요)*
- [ ] **메타데이터 입력**: [store-metadata-privacy.md §1](./store-metadata-privacy.md)의 한국어/영어 초안 반영
- [ ] **저작권**: `© 2026 Studio Ashbell`
- [ ] **빌드 선택**: TestFlight 최종 검증 빌드 연결

### 3.3 심사 리젝 방지 핵심 체크리스트 (Capacitor · BM · 로그인)

| Apple Guideline | 핵심 점검 사항 | 체크 |
| :--- | :--- | :---: |
| **4.2 (Minimum Functionality)** | 웹 껍데기 느낌이 없도록 2.5D/3D 풀스크린, Haptics, 가로형 Safe Area, 브라우저 UI/웹 용어 완전 제거 | [ ] |
| **4.8 (Sign in with Apple)** | Google 로그인을 제공하므로 **Sign in with Apple**을 동등한 위치/크기로 제공 | [ ] |
| **5.1.1(v) (Account Deletion)** | 계정 생성/로그인 기능이 있으므로 **앱 내부에서 계정 삭제** 시작·완료 가능 | [ ] |
| **3.1.1 (In-App Purchase)** | 모든 디지털 재화/캐릭터 해금은 Apple IAP만 사용 + 설정에 **구매 복원(Restore Purchases)** 버튼 제공 | [ ] |
| **5.1.2 (ATT)** | IDFA 사용 전 `NSUserTrackingUsageDescription` 시스템 팝업 노출 + **거부 시에도 게임/비맞춤형 보상광고 정상 동작** (거부했다고 기능 잠금 금지) | [ ] |
| **2.1 (App Completeness)** | 심사자용 테스트 계정/게스트 플레이 안내, 인앱결제 상품 상태 `심사 준비 완료`, iPad 미지원 시 `Supported Destinations`에서 iPad 제거 | [ ] |

### 3.4 심사 제출 방식 (실제 제출은 최종 준비 완료 후 사용자가 직접 실행)
- [ ] **버전 출시 방식**: **수동 출시(Manually release this version)** 권장 (승인 후 Google Play와 동시 오픈 조율 가능)
- [ ] 심사 노트 작성: 2.5D 메인 + 3D 교감 탭 진입 방법, 선택형 보상광고 위치, IAP 테스트 안내, 게스트/테스트 로그인 방법 명시

---

## 4. 권장 출시 타임라인 요약 (개인 계정 기준)

| 주차 | 주요 마일스톤 | Android (Google Play) | iOS (TestFlight / App Store) |
| :--- | :--- | :--- | :--- |
| **1주차** | 래핑 · Firebase · BM 연동 | 키스토어/SHA 등록, Firebase·AdMob·Play Billing 연동, 내부 테스트 `.aab` | App ID/Capabilities 설정, 첫 Archive → TestFlight 내부 테스트 |
| **2주차** | 베타 테스트 개시 | **비공개 테스트 오픈** (테스터 15~20명 모집, 12명+ 옵트인 Day 1 시작) | TestFlight **외부 테스트** 베타 심사 제출 및 테스터 배포 |
| **3주차** | 14일 유지 & QA 완료 | 비공개 테스트 유지(Day 8~14), 피드백/버그 패치 배포, 스토어 페이지 완성 | TestFlight QA 시트 전 항목 통과, 최종 RC 빌드 업로드, 가로형 스크린샷 완성 |
| **4주차** | 정식 심사 및 출시 | **프로덕션 액세스 신청** → 승인 후 단계적 출시 | **App Store 정식 심사 제출** (수동 출시) → 양대 스토어 동시 오픈 |
