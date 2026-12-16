# 수익화(IAP · 선택형 보상광고) · Firebase 로그인 · 관측성 통합 스펙 (이슈 #4 · #5 · #6)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`) — **가로형 iOS/Android 힐링 고양이 베이커리 경영 시뮬레이션 앱**
> **확정 패키지/번들 ID**: `com.studioashbell.cheesecatbakery` (개발사: **Studio Ashbell**)
> **방향 전환 반영 (`2026-12-13 20:19~20:23` 확정)**:
> - 기존 **주문 쳐내기 타이쿤 코어 폐기** → **반자동 오토 돈벌이(초기 8초당 1코인 · 레벨 배율, 오프라인 정산 8시간 상한) + 매장 꾸미기/관리(배율 연동)** 가 기본 코어이며, 주문 처리는 **선택형 1분 스테이지 미니게임(오븐 클릭해 빵·재료 모아 수익)** 으로 분리됩니다.
> - 기준 코드 대조: `main @ 429d1ee` (v0.5.0) 및 PR #11 `v0.6.0` (`88c6edb`) — 현재 코드의 `products.js`, `billing.js`, `ads.js`, `cloud.js`, `meta_ui.js`, `firebase/**` 구조를 기반으로 **현행 코드 호환 + 신코어 전환 체크포인트**를 함께 정리했습니다.
> **연계 상세 스펙**: [출시 전 잔여 5건 선행 스펙 (`PrivacyInfo` · 계정 삭제 플로우 · 냥패스 가격 단일화 · iPad 결정 · Adaptive 아이콘)](./release-remediation-specs.md)
> **보안 원칙**: 가짜 키/시크릿 값을 넣지 않으며, 실제 콘솔 키 주입 전까지 앱이 깨지지 않는 안전한 폴백(Fallback) 계약과 사람이 제공해야 할 정확한 시크릿 목록만 정의합니다.

---

## 1. 이슈 #4 — 스토어 인앱결제 (`www/js/platform/billing.js` + `www/js/data/products.js`)

### 1.1 코드 기준 확정 상품 카탈로그 (확정형 8종 · 뽑기/가챠 0건)

`www/js/data/products.js`에 정의된 8개 확정형 상품입니다. 신코어(**매장 꾸미기/관리 ↔ 수익 배율 연동**, **캐릭터 인게임/유료 재화 해금 수집**)에서도 뽑기 없이 확정형 가치를 유지합니다.

| 코드 ID (`id`) | 스토어 상품 ID (`storeId`) | 유형 (`type`) | 표시 이름 | 코드 가격 (`priceLabel`) | 지급 내용 (`grant`) · 신코어 연계 |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `starterPack` | `cheesecat_starter_pack` | `non_consumable` | 스타터 팩 | `₩2,200` | 골드 5,000 + 젤리 300 + 왕관 + 한정 포토카드 |
| `monthlyJelly` | `cheesecat_monthly_jelly` | `monthly` | 월간 패스 | `₩4,900` | 즉시 300개, 30일간 일 30개 자동 수거, 기간 한정 프로필 프레임 |
| `nyanPass` | `cheesecat_nyan_pass` | `season` | 시즌 패스 | `₩10,900` | 해당 시즌 프리미엄 트랙 |
| `costumeBerry` | `cheesecat_costume_berry` | `non_consumable` | 딸기 베레모 의상 | `₩3,300` | 내 고양이 의상 (2.5D · 3D 교감 모두) |
| `removeAds` | `cheesecat_remove_ads` | `non_consumable` | 광고 제거 | `₩3,300` | 선택형 보상광고 시청 없이 즉시 보상 수령 (`ads.js` 우회) |
| `themePack` | `cheesecat_theme_pack` | `non_consumable` | 테마 팩 | `₩4,400` | 매장 꾸미기 테마 3종 (`strawberry`, `mintchoco`, `sakura`) — 꾸미기/배율·자랑과 자연 연계 |
| `gems_60` | `cheesecat_gems_60` | `consumable` | 냥젤리 60개 | `₩1,100` | 젤리 60 |
| `gems_165` | `cheesecat_gems_165` | `consumable` | 냥젤리 165개 | `₩2,900` | 젤리 165 |
| `gems_420` | `cheesecat_gems_420` | `consumable` | 냥젤리 420개 | `₩6,900` | 젤리 420 |
| `gems_780` | `cheesecat_gems_780` | `consumable` | 냥젤리 780개 | `₩12,000` | 젤리 780 |
| `gems_2800` | `cheesecat_gems_2800` | `consumable` | 냥젤리 2,800개 | `₩39,000` | 젤리 2,800 |
| `gems_6000` | `cheesecat_gems_6000` | `consumable` | 냥젤리 6,000개 | `₩79,000` | 젤리 6,000 |

> **신코어 밸런스 주의**: 매장 꾸미기/관리가 반자동 수익 배율과 연결되므로, 유료 테마/꾸미기 상품이 무과금 진행을 막는 P2W 벽이 되지 않도록 인게임 골드·젤리 해금 경로와 균형을 유지합니다.

### 1.2 어댑터 인터페이스 계약 & 폴백 규칙 (`billing.js`)

```ts
interface BillingAdapter {
  initBilling(appUserId?: string): Promise<boolean>; // 키 미설정/오프라인 시 false 반환(크래시 금지)
  fetchCatalog(): Promise<Record<string, { priceString: string; currencyCode: string }>>;
  nativePurchase(product: ProductDef): Promise<{ ok: boolean; cancelled?: boolean; txId?: string; reason?: string }>;
  nativeRestore(): Promise<string[]>; // 보유 중인 storeId 목록 반환
}
```

- **미연동/키 미주입 폴백 (네이티브)**: 크래시 없이 `'스토어 결제는 준비 중이에요'` 토스트 안내 후 `false` 반환.
- **취소/실패/중복 방지**: 사용자 취소(`USER_CANCELLED`)는 조용히 닫고, 동일 `txId`는 1회만 지급(Idempotency). 영수증 서버 검증(RevenueCat Webhook 또는 Cloud Function `verifyPurchase`) 권장.

### 1.3 실제 코드 감사 선결 수정 3건 (Claude 전달용)
1. 추천과 시즌 화면은 공통 가격표를 읽는다. 새 소모성 ID의 스토어 등록과 영수증 검증은 별도 작업이다.
2. **소모성 젤리 구매 시 이상 감지 오탐 (`www/js/game/online.js:76` vs `detect.js:18,22`)**: `summary().paid`가 소모성(`gems_수량`) 구매를 미집계 → 대용량 묶음 구매 시 `gems_free`(high) 오탐 위험. 소모성 구매 카운터 반영 필수.
3. **시즌 상품 복원 (`billing.js:55`)**: `restore()`의 활성 시즌 `nyanPass` 복원 정책 명확화.

### 1.4 사람이 제공해야 할 값 (이슈 #4 블로커 — 가짜 값 금지)
- Play Console / App Store Connect 확정형 8종 `storeId` 등록 + Apple 유료 앱 계약 승인 + (RevenueCat 채택 시) Android/iOS Public SDK Key & Webhook Secret.

---

## 2. 이슈 #5 — 선택형 보상광고 AdMob (`www/js/platform/ads.js`)

> **핵심 원칙 (애쉬벨 스타일)**: **전면 광고(Interstitial) · 배너 광고(Banner) · 앱 오픈 광고 절대 금지.** 유저가 원할 때만 직접 눌러 보상을 받는 **자연스러운 선택형 보상형 동영상 광고(Rewarded Ad)** 만 운영합니다.

### 2.1 신코어 방향 전환 기준 보상광고 배치 매핑

| placement 키 | 현행 코드 위치 (`v0.5/v0.6`) | 신코어(반자동 + 3분 미니게임 분리) 대응 | 보상 내용 | `removeAds` 보유 시 |
| :--- | :--- | :--- | :--- | :---: |
| `offline_double` | `www/js/ui/ui.js:539` | **유지 · 핵심 배치** | **오프라인 정산(최대 8시간 상한) 2배** | 광고 없이 즉시 지급 |
| `boost` | `www/js/ui/meta_ui.js:47` → `meta.js:162` | **유지 · 핵심 배치** | **반자동 오토 수익 배율 부스트** (예: 일정 시간 2배) | 광고 없이 즉시 지급 |
| `energy` | `www/js/ui/meta_ui.js:47,154` → `meta.js:160` | **유지 · 핵심 배치** | **행동력 회복** (선택형 1분 주문 미니게임 · 이벤트 입장용) | 광고 없이 즉시 지급 |
| `gems` | `www/js/ui/meta_ui.js:47` → `meta.js:161` | **유지** (3회/일) | 무료 젤리 소량 (캐릭터/꾸미기 수집 보조) | 광고 없이 즉시 지급 |
| `skip` *(구 메인 오븐)* | `www/js/ui/ui.js:228` | **⚠️ 전환 대상** *(메인 주문 코어 폐기)* | 메인 오븐 굽기 압박 제거 → **선택형 1분 주문 미니게임 결과 보너스 또는 이벤트 재도전** 배치로 재설계 권장 | 광고 없이 즉시 지급 |
| `guest` *(구 희귀 손님)* | `www/js/ui/ui.js:241` | **⚠️ 전환 대상** *(손님=분위기 연출 전용)* | 메인 손님 주문 전단지 제거 → **미니게임 특별 손님/이벤트 초대** 또는 제거 검토 | 광고 없이 즉시 지급 |

### 2.2 어댑터 계약 & 폴백 규칙 (`ads.js` — `@capacitor-community/admob`)

```ts
interface AdsAdapter {
  initAds(): Promise<boolean>; // iOS ATT 요청 → AdMob.initialize(); 키 없으면 false
  preloadRewarded(): Promise<void>; // 백그라운드 선로드(실패 시 지수 백오프)
  showRewarded(placement: string): Promise<boolean>; // 끝까지 시청(Rewarded) 시에만 true
}
```

- **⚠️ 현재 스텁 주의 (`www/js/platform/ads.js:9`)**: 현재 `nativeRewarded()`가 미연동 상태에서 `return true`를 반환 중입니다. 실제 AdMob 연결 시 SDK 미초기화·로드 실패·오프라인·중도 종료(`Dismissed` without `Rewarded`)에는 **반드시 `false` 반환 + `'광고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요'`** 토스트 안내가 필수입니다.
- **iOS ATT 준수**: ATT 거부(Denied) 시에도 **비맞춤형(`npa: true`) 보상광고**가 정상 재생·지급되어야 합니다(Apple Guideline 5.1.2).
- **오디오/일시정지**: 광고 재생 중 BGM 음소거 및 3분 미니게임 타이머 일시정지, 종료 직후 복구.

### 2.3 사람이 제공해야 할 값 (이슈 #5 블로커 — 가짜 값 금지)
- AdMob **Android App ID** & **Android Rewarded Ad Unit ID**
- AdMob **iOS App ID** & **iOS Rewarded Ad Unit ID**
- *(개발/CI 단계에서는 가짜 값 대신 Google 공식 테스트 App ID / Rewarded Unit ID만 사용)*

---

## 3. 이슈 #6 — Firebase Google/Apple 로그인 · 최소 서버 데이터 · 운영자 가시성 · 이상 감지

### 3.1 실제 코드 아키텍처 기준 (`www/js/platform/cloud.js`, `online.js`, `firebase/`)

- **경량 REST 구조**: Identity Toolkit REST + Firestore REST(`cloud.js`) 직접 호출. `www/firebase-config.json`이 비어 있으면 자동으로 **오프라인 + 샘플 이웃(`NPC`) 모드**로 폴백.
- **네이티브 소셜 로그인**: `cloud.js:76`은 `plugin('SocialLogin')` (**`@capgo/capacitor-social-login`**)으로 Google / Sign in with Apple ID 토큰을 받아 익명 계정에 연결(`linkWith`)합니다.
  - iOS: **Sign in with Apple** Capability 필수 (Apple Guideline 4.8).
  - Android: Play App Signing SHA-1/SHA-256 등록 필수.

### 3.2 신코어 경제 기준 `detect.js` 이상 감지 재보정 체크리스트 *(중요!)*

> **방향 전환 영향**: 현재 `firebase/functions/detect.js`의 기본 임계값(`goldPerSec: 4000`, `goldBurst: 600000`, `soldPerSec: 6`)은 폐기된 구 주문 타이쿤 코어 기준입니다. 신코어(**초기 8초당 1코인 · 레벨/꾸미기 배율 · 오프라인 8시간 상한 · 선택형 1분 스테이지 미니게임**)에 맞춰 아래 기준으로 재보정해야 합니다.

| 감지 항목 | 신코어 기준 검증 식 / 재보정 포인트 | 조치 |
| :--- | :--- | :--- |
| **반자동 수익 속도 (`gold_rate`)** | `기준 틱(1코인 / 8초) × 최대 레벨·꾸미기·알바 배율 × 부스트(2배)` 상한 산출 → `config/live.limits.goldPerSec` 갱신 | 정상 꾸미기 풀세팅 유저 오탐 방지 + 메모리/속도핵 차단 |
| **일시 수익 버스트 (`gold_burst`)** | `max(오프라인 8시간 상한 × 2배 광고, 1분 주문 미니게임 최고 스테이지 클리어 수익)` 기준으로 `goldBurst` 보정 | 8시간 오프라인 복귀 2배 · 3분 미니게임 대성공 오탐 방지 |
| **오프라인 시계 조작 (`clock_back` / 미래 점프)** | `online.js:51` `checkClock()` + 서버 저장 시각(`event.data.after.updateTime`)과 `dt` 대조로 기기 시계 앞으로 돌리기(8시간 오프라인 반복 악용) 탐지 강화 | `flags/{uid}` 기록 + 운영 알림 |
| **소모성 젤리 구매 (`gems_free`)** | `online.js:76` `summary().paid`에 소모성 `gems_수량` 구매 반영 + 영수증 검증 교차 확인 | 정상 유료 구매자 오탐 방지 |
| **매장 꾸미기 · 소셜 자랑 (`shops/{uid}`)** | `shops/{uid}` 공개 프로필에 꾸미기 배치/테마 요약만 최소 저장(PII 금지), 방문·자랑 시 `hidden` 플래그 존중 | 서버 최소 데이터 원칙 유지 |

### 3.3 인앱 계정 삭제(Apple 5.1.1(v) · Google Play) & 운영자 가시성 체크리스트
- [ ] **인앱 계정 삭제 구현**: `deleteAccount` Cloud Function(`users/{uid}`, `shops/{uid}`, `flags/{uid}` 삭제 + `admin.auth().deleteUser(uid)` + Apple 토큰 폐기) + 설정 내 **[계정 탈퇴]** 버튼 + 웹 계정 삭제 안내 URL — 상세 플로우: [release-remediation-specs.md §2](./release-remediation-specs.md).
- [ ] **운영자 가시성**: `dailyReport`(매일 09:00 KST Slack/Discord: 신규/활성/결제/계정 연결/이상/오류/탈퇴), `onLog` 10분 5건 오류 급증 알림, `config/live` 원격 점검/최소 버전/감지 한도(`limits`) 핫픽스 유지.

### 3.4 사람이 제공해야 할 값 (이슈 #6 블로커 — 가짜 값 금지)
- Firebase 프로젝트 (`asia-northeast3` 서울 Firestore, Auth: 익명·Google·Apple 활성화)
- `www/firebase-config.json`용 `apiKey`, `projectId`
- Android: `google-services.json` (Actions Secret), `webClientId`, Play App Signing SHA-1/SHA-256
- iOS: `GoogleService-Info.plist` (Actions Secret), `iOSClientId`, `REVERSED_CLIENT_ID`, Sign in with Apple Capability/Service ID
- 운영 알림용 `ALERT_WEBHOOK_URL` (Slack 또는 Discord 웹훅)
