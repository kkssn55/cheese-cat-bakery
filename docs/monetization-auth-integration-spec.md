# 수익화(IAP · 선택형 보상광고) · Firebase 로그인 · 관측성 통합 스펙 (이슈 #4 · #5 · #6)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`)
> **확정 패키지/번들 ID**: `com.studioashbell.cheesecatbakery` (개발사: **Studio Ashbell**)
> **기준 코드 대조**: `main @ 429d1ee` (v0.5.0) 및 **PR #11 `v0.6.0` (`88c6edb`) 대조 완료** — PR #11에서 `products.js`, `billing.js`, `ads.js`, `cloud.js`, `meta_ui.js`, `firestore.rules`, `functions/*` 변경 없음(`online.js`는 `APP_VERSION='0.6.0'`만 갱신) 확인. 본 스펙은 v0.6.0 기준 최신 상태입니다.
> **연계 상세 스펙**: [출시 전 잔여 5건 선행 스펙 (`PrivacyInfo` · 계정 삭제 플로우 · 냥패스 가격 단일화 · iPad 결정 · Adaptive 아이콘)](./release-remediation-specs.md)
> **보안 원칙**: 본 문서에는 가짜 키/시크릿 값을 넣지 않으며, 실제 콘솔 키가 주입되기 전까지 앱이 깨지지 않는 안전한 폴백(Fallback) 계약과 사람이 제공해야 할 정확한 시크릿 목록을 정의합니다.

---

## 1. 이슈 #4 — 스토어 인앱결제 (`www/js/platform/billing.js` + `www/js/data/products.js`)

### 1.1 코드 기준 확정 상품 카탈로그 (8종 · 뽑기/가챠 0건)

`www/js/data/products.js`에 정의된 8개 확정형 상품입니다. Play Console 및 App Store Connect에 **동일한 `storeId`** 로 등록합니다.

| 코드 ID (`id`) | 스토어 상품 ID (`storeId`) | 유형 (`type`) | 표시 이름 | 코드 가격 (`priceLabel`) | 지급 내용 (`grant`) |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `starterPack` | `cheesecat_starter_pack` | `non_consumable` | 스타터 팩 | `₩5,500` | 골드 5,000 + 젤리 300 + 왕관 + 한정 포토카드 |
| `nyanPass` | `cheesecat_nyan_pass` | `season` *(소모성 또는 비갱신 구독)* | 냥패스 | `₩4,400` *(⚠️ 아래 버그 1 참고)* | 이번 시즌 프리미엄 보상 + 오프라인 수익 +20% |
| `costumeBerry` | `cheesecat_costume_berry` | `non_consumable` | 딸기 베레모 의상 | `₩3,300` | 2D·3D 고양이 딸기 베레모 |
| `removeAds` | `cheesecat_remove_ads` | `non_consumable` | 광고 제거 | `₩3,300` | 보상광고 시청 없이 즉시 보상 수령 (`ads.js` 우회) |
| `themePack` | `cheesecat_theme_pack` | `non_consumable` | 테마 팩 | `₩4,400` | 테마 3종 (`strawberry`, `mintchoco`, `sakura`) |
| `gems_s` | `cheesecat_gems_100` | `consumable` | 젤리 한 줌 | `₩1,200` | 젤리 100 |
| `gems_m` | `cheesecat_gems_550` | `consumable` | 젤리 한 병 | `₩5,900` | 젤리 550 (500+50) |
| `gems_l` | `cheesecat_gems_1200` | `consumable` | 젤리 한 상자 | `₩12,000` | 젤리 1,200 (1,000+200) |

### 1.2 어댑터 인터페이스 계약 & 폴백 규칙 (`billing.js`)

현재 게임 UI는 `purchase(id, confirmFn)`, `restore()`, `owns(id)`만 호출합니다. 네이티브 IAP 플러그인(권장: `@revenuecat/purchases-capacitor` 또는 네이티브 StoreKit 2 / Play Billing 브리지) 연동 시 아래 계약을 유지합니다.

```ts
// billing.js 내부 네이티브 어댑터 계약 (가짜 키 없이 키 미설정 시 안전 폴백)
interface BillingAdapter {
  initBilling(appUserId?: string): Promise<boolean>; // 키 미설정/오프라인 시 false 반환(크래시 금지)
  fetchCatalog(): Promise<Record<string, { priceString: string; currencyCode: string }>>;
  nativePurchase(product: ProductDef): Promise<{ ok: boolean; cancelled?: boolean; txId?: string; reason?: string }>;
  nativeRestore(): Promise<string[]>; // 보유 중인 storeId 목록 반환
}
```

- **미연동/키 미주입 폴백 (네이티브)**: 크래시 없이 `'스토어 결제는 준비 중이에요'` 토스트 안내 후 `false` 반환 (현재 동작 유지).
- **취소/실패 처리**: 사용자 취소(`USER_CANCELLED`)는 오류 토스트 대신 조용히 닫고, 네트워크/결제 오류만 안내. **중복 지급 방지(Idempotency)**: 동일 `txId`는 클라이언트+서버에서 1회만 지급.
- **영수증 서버 검증**: RevenueCat(Webhook → Firestore `users/{uid}`) 또는 Firebase Cloud Function `verifyPurchase(platform, storeId, purchaseToken/jwsTransaction)`로 검증 후 지급 권장.

### 1.3 실제 코드 감사에서 발견된 선결 수정 사항 3건 (Claude 전달용)
1. **가격 표기 불일치 (`www/js/ui/meta_ui.js:126` vs `products.js:9`)**: `meta_ui.js:126`에 `'냥패스 열기 ₩9,900'`이 하드코딩되어 있으나 `products.js`는 `'₩4,400'`입니다. 스토어 심사 반려(허위 가격 표기) 방지를 위해 `PRODUCTS`의 `priceLabel` 및 스토어 현지화 가격(`priceString`)을 동적 참조해야 합니다.
2. **소모성 젤리 구매 시 이상 감지 오탐 (`www/js/game/online.js:76` vs `firebase/functions/detect.js:18,22`)**:
   - `online.js:76`의 `summary().paid`는 `S.iap` 키 수 + `S.pass.premium`만 세며, `consumable` 상품(`gems_s/m/l`) 구매 시 증가하지 않습니다.
   - 따라서 정상 유저가 `gems_m`(550젤리)이나 `gems_l`(1,200젤리)을 구매하면 `detect.js`의 `gems_free`(일일 무료 400젤리 초과, `severity: 'high'`)에 걸려 랭킹에서 숨겨질 위험이 있습니다.
   - **해결**: `S.stats.paidCount`(또는 `S.stats.paidGems`)를 소모성 구매 시에도 증가시켜 `summary().paid`에 반영 + 서버 영수증 검증 로그와 교차 확인.
3. **시즌 상품 복원 (`billing.js:55`)**: `restore()`가 현재 `type === 'non_consumable'`만 복원합니다. 기기 변경 시 활성 시즌 `nyanPass` 복원 정책(서버 세이브 또는 비갱신 구독 복원)을 명확히 정의하세요.

### 1.4 사람이 제공해야 할 값 (이슈 #4 블로커)
- Google Play Console 인앱 상품 8종 등록 + Play Billing 라이선스/서비스 계정
- App Store Connect 인앱 구입 8종 등록 + 심사용 스크린샷 + 유료 앱 계약(Paid Applications Agreement) 승인
- (RevenueCat 채택 시) Android/iOS Public SDK Key + Webhook Secret

---

## 2. 이슈 #5 — 선택형 보상광고 AdMob (`www/js/platform/ads.js`)

> **핵심 원칙 (애쉬벨 스타일)**: **전면 광고(Interstitial) · 배너 광고(Banner) · 앱 오픈 광고는 절대 넣지 않습니다.** 오직 유저가 직접 버튼을 눌러 선택하는 **보상형 동영상 광고(Rewarded Ad)** 만 운영합니다.

### 2.1 코드 기준 실제 보상광고 배치 6곳 (`AD_LIMIT` 기준)

| placement 키 | 호출 위치 | 일일 한도 (`AD_LIMIT`) | 보상 내용 | `removeAds` 보유 시 |
| :--- | :--- | :---: | :--- | :---: |
| `energy` | `www/js/ui/meta_ui.js:47,154` → `meta.js:160` | 3회/일 | 행동력 충전 (`+AD_ENERGY`) | 광고 없이 즉시 지급 |
| `gems` | `www/js/ui/meta_ui.js:47` → `meta.js:161` | 3회/일 | 무료 젤리 (`+AD_GEMS`) | 광고 없이 즉시 지급 |
| `boost` | `www/js/ui/meta_ui.js:47` → `meta.js:162` | 5회/일 | 수익 부스트 (`+BOOST_SEC`) | 광고 없이 즉시 지급 |
| `skip` | `www/js/ui/ui.js:228` → `meta.js:155` | 6회/일 | 오븐 굽기 즉시 완료 | 광고 없이 즉시 지급 |
| `guest` | `www/js/ui/ui.js:241` → `meta.js:155` | 3회/일 | 희귀 손님 초대 전단지 | 광고 없이 즉시 지급 |
| `offline_double` | `www/js/ui/ui.js:539` → `ads.js:24` | 오프라인 복귀 시 | 오프라인 보상 2배 | 광고 없이 즉시 지급 |

### 2.2 어댑터 계약 & 폴백 규칙 (`ads.js` — `@capacitor-community/admob`)

```ts
interface AdsAdapter {
  initAds(): Promise<boolean>; // iOS ATT 요청 → AdMob.initialize(); 키 없으면 false
  preloadRewarded(): Promise<void>; // 백그라운드 선로드(실패 시 지수 백오프)
  showRewarded(placement: 'energy' | 'gems' | 'boost' | 'skip' | 'guest' | 'offline_double'): Promise<boolean>;
}
```

- **⚠️ 현재 스텁 주의 (`www/js/platform/ads.js:9`)**: 현재 `nativeRewarded()`가 미연동 상태에서 `return true`를 반환하고 있습니다. 실제 AdMob SDK 연결 전 릴리즈/베타에서 무제한 공짜 보상이 되지 않도록, SDK 미초기화·광고 로드 실패·오프라인·중도 종료(`Dismissed` without `Rewarded`) 시 **반드시 `false` 반환 + `'광고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요'`** 안내로 마감해야 합니다.
- **iOS ATT 준수**: `AdMob.requestTrackingAuthorization()` 호출 시 유저가 **거부(Denied)** 하더라도 **비맞춤형(`npa: true`) 보상광고**가 정상 재생되고 보상 지급이 막히지 않아야 합니다(Apple Guideline 5.1.2).
- **Audio/Pause 연계**: 보상광고 재생 직전 게임 BGM 음소거·루프 일시정지, 광고 종료 직후 복구.
- **네이티브 설정 정합**: `AndroidManifest.xml`(`APPLICATION_ID`, `AD_ID`), `Info.plist`(`GADApplicationIdentifier`, `NSUserTrackingUsageDescription`, `SKAdNetworkItems`), `PrivacyInfo.xcprivacy`를 [`docs/templates/`](./templates/)와 일치시킵니다.

### 2.3 사람이 제공해야 할 값 (이슈 #5 블로커)
- AdMob **Android App ID** & **Android Rewarded Ad Unit ID**
- AdMob **iOS App ID** & **iOS Rewarded Ad Unit ID**
- *(개발/CI 단계에서는 가짜 값 대신 Google 공식 테스트 App ID / Rewarded Unit ID만 사용)*

---

## 3. 이슈 #6 — Firebase Google/Apple 로그인 · 최소 서버 데이터 · 운영자 가시성 · 이상 감지

### 3.1 실제 코드 아키텍처 기준 (`www/js/platform/cloud.js`, `online.js`, `firebase/`)

- **경량 REST 구조**: 무거운 Firebase JS SDK 대신 Identity Toolkit REST + Firestore REST(`cloud.js`)를 직접 호출하며, `www/firebase-config.json`의 `apiKey`/`projectId`가 비어 있으면 자동으로 **오프라인 + 샘플 이웃(`NPC`) 모드**로 폴백합니다.
- **네이티브 소셜 로그인 플러그인**: `cloud.js:76`은 `plugin('SocialLogin')` (**`@capgo/capacitor-social-login`**)을 호출해 `{ idToken, nonce }`를 받아 익명 계정에 연결(`linkWith`)합니다.
  - Android: Google Sign-In (`webClientId` + Play App Signing SHA-1/SHA-256 등록 필수)
  - iOS: **Sign in with Apple**(Apple Guideline 4.8 필수!) + Google Sign-In (`iOSClientId` + `REVERSED_CLIENT_ID` URL Scheme)

### 3.2 스토어 필수 정책 보완: 인앱 **계정 삭제(Account Deletion)** 구현 체크리스트

> **실제 코드 감사 결과**: 현재 `www/js/platform/cloud.js`에는 `signOutLocal()`만 있고 계정 삭제 함수가 없으며, `firebase/firestore.rules:15-17`의 `users/{uid}` `allow write` 조건(`request.resource.data.save is string`)이 `DELETE`를 차단하고, `shops/{uid}`에도 `allow delete`가 없습니다. **Apple Guideline 5.1.1(v) 및 Google Play 계정 삭제 정책** 통과를 위해 이슈 #6 완료 시 반드시 포함해야 합니다.

- [ ] **Cloud Function `deleteAccount` (HTTPS Callable / Auth Bearer 검증)**:
  1. Firebase Auth ID 토큰 검증 → 본인 `uid` 확인
  2. Firestore `users/{uid}`, `shops/{uid}`, `flags/{uid}` 삭제
  3. Firebase Admin SDK `admin.auth().deleteUser(uid)` 호출
  4. *(Apple Sign-In 사용자)* Apple Token Revocation 처리 권장 (Guideline 5.1.1(v) 최신 심사 기준)
- [ ] **클라이언트 UI**: 설정 화면에 **[계정 탈퇴 / 데이터 삭제]** 버튼 + 2단계 확인 팝업 → `deleteAccount` 호출 → 로컬 세이브/인증 캐시 초기화.
- [ ] **웹 계정 삭제 요청 페이지 URL**: Google Play Console Data Safety 입력용 정적 안내 페이지 호스팅.

### 3.3 서버 최소 데이터 · 운영자 가시성 · 버그/비정상 플레이 감지 체크리스트

현재 `firebase/firestore.rules` + `firebase/functions/index.js` + `detect.js` 구조 검증 결과:

| 영역 | 현재 구현 (`e466dde`) | 운영/보안 보완 체크리스트 |
| :--- | :--- | :--- |
| **최소 서버 데이터** | `users/{uid}`(복구용 `save` < 400KB + 요약 `sum`), `shops/{uid}`(공개 프로필), `logs`(30일 TTL) | - [ ] `users/{uid}`에 불필요한 PII(이메일/실명) 저장 금지 유지<br>- [ ] `config/live` 원격 점검(`maintenance`) · 최소 버전(`minVersion`) · 공지(`notice`) 실기기 동작 테스트 |
| **운영자 가시성** | `dailyReport`(매일 09:00 KST Slack/Discord 웹훅: 신규/활성/결제/연결/이상/오류), `ops/daily-*`, `ops/errors-*` | - [ ] `ALERT_WEBHOOK_URL` 환경변수 설정 후 테스트 알림 수신 확인<br>- [ ] `ops/active-{day}` 문서 1MB 한도 대비(DAU 1만+ 성장 시 샤딩 또는 카운터 전환 계획 메모) |
| **버그 감지** | `online.js:46-47` 전역 `error`/`unhandledrejection` 수집(세션당 최대 5건) → `onLog` 10분 내 5건 급증 알림 | - [ ] 네이티브 크래시(WebView OOM/3D WebGL 컨텍스트 유실)는 JS `error`에 안 잡히므로 추후 Firebase Crashlytics 또는 Play Vitals/App Store Connect 크래시 리포트 병행 모니터링 |
| **비정상 플레이 감지** | `detect.js` 6개 규칙(`gold_rate`, `sold_rate`, `gems_free`, `stat_rollback`, `out_of_range`, `level_jump`) + `online.js:51` `checkClock()` (`clock_back`) + 반복 `high` 시 `shops/{uid}.hidden = true` | - [ ] **소모성 젤리(`gems_s/m/l`) 구매 시 `summary().paid` 누락 오탐 수정** (§1.3 #2)<br>- [ ] `detect.test.js`에 소모성 젤리 구매 케이스 단위 테스트 추가<br>- [ ] Firebase App Check(Play Integrity / Apple App Attest) 활성화 검토 |

### 3.4 사람이 제공해야 할 값 (이슈 #6 블로커)
- Firebase 프로젝트 생성 (`asia-northeast3` 서울 Firestore, Auth: 익명·Google·Apple 활성화)
- `www/firebase-config.json`용 `apiKey`, `projectId`
- Android: `google-services.json` (Actions Secret 주입), `webClientId`, Play App Signing SHA-1/SHA-256 등록
- iOS: `GoogleService-Info.plist` (Actions Secret 주입), `iOSClientId`, `REVERSED_CLIENT_ID`, Sign in with Apple Capability/Service ID 설정
- 운영 알림용 `ALERT_WEBHOOK_URL` (Slack 또는 Discord 웹훅)
