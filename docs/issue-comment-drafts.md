# GitHub 이슈 코멘트 초안 (#3 · #4 · #5 · #6)

> **안내**: 외부 제출/이슈 자동 게시를 피하고, 검토 후 각 이슈에 바로 복사·게시할 수 있도록 실제 코드·CI 로그 기반으로 정리한 코멘트 초안입니다. (기준 커밋: `claude/lucid-hopper-mv01od @ e466dde`, 확정 식별자: `com.studioashbell.cheesecatbakery`)

---

## 이슈 #3 코멘트 초안 — 앱 식별자 불일치 전수 감사 결과

```markdown
### 앱 식별자 전수 감사 결과 (`e466dde` · TestFlight #11 로그 확인)

GitHub Actions **iOS · TestFlight #11 (`49087878936`)** 로그에서 App Store Connect 실등록·업로드 앱이 **`com.studioashbell.cheesecatbakery`** 로 확인되었습니다:
> `대상 앱: 치즈냥 베이커리 (com.studioashbell.cheesecatbakery)` → `** EXPORT SUCCEEDED **`

따라서 최종 통일 기준은 **`com.studioashbell.cheesecatbakery`** 가 맞으며, 현재 코드 내 잔여 `com.cheesecat.bakery` 위치는 아래 5개 파일(7건)입니다:
1. `capacitor.config.json:2` (`appId`)
2. `android/app/build.gradle:11,15` (`namespace`, `applicationId` 기본값)
3. `android/app/src/main/res/values/strings.xml:5-6` (`package_name`, `custom_url_scheme`)
4. `android/app/src/main/java/com/cheesecat/bakery/MainActivity.java` (패키지 선언 + 디렉터리 이동)
5. `ios/App/App.xcodeproj/project.pbxproj:304,325` (`PRODUCT_BUNDLE_IDENTIFIER`)

- 문서(`docs/`)와 템플릿, 자동 검증 스크립트(`docs/scripts/verify-mobile-setup.py`)는 이미 `com.studioashbell.cheesecatbakery` 기준으로 정합화 및 실제 코드 감사 모드를 추가했습니다.
- **사람 확인 필요**: GitHub Repository Variables에 `ANDROID_APPLICATION_ID=com.studioashbell.cheesecatbakery`, `IOS_BUNDLE_ID=com.studioashbell.cheesecatbakery` 고정 등록 권장.
- 전체 감사표: `docs/build-and-id-audit.md` §2 참고.
```

---

## 이슈 #4 코멘트 초안 — 스토어 결제 연결 (IAP) 사전 감사 & 인터페이스 스펙

```markdown
### 코드 기준 IAP 연동 스펙 및 사전 발견 버그 3건 (`docs/monetization-auth-integration-spec.md` §1)

`www/js/data/products.js`(8종 확정형 상품, 뽑기 없음)와 `www/js/platform/billing.js` 기준으로 어댑터 계약·폴백 규칙·사람 제공 항목을 문서화했습니다. 실제 스토어 SDK 연결 전 아래 3건도 함께 반영이 필요합니다:

1. **가격 표기 불일치 버그**: `www/js/ui/meta_ui.js:126`에 `'냥패스 열기 ₩9,900'`이 하드코딩되어 있으나 `www/js/data/products.js:9`는 `'₩4,400'`입니다. 스토어 심사 반려 방지를 위해 `PRODUCTS` 및 스토어 현지화 가격을 동적 표시해야 합니다.
2. **소모성 젤리 구매 시 서버 이상 감지 오탐 위험**: `www/js/game/online.js:76`의 `summary().paid`가 비소모성(`S.iap`)과 냥패스만 세고 소모성(`gems_s/m/l`)을 세지 않아, `gems_m`(550)·`gems_l`(1,200) 구매 시 `firebase/functions/detect.js`의 `gems_free`(high) 오탐 가능성이 있습니다. 소모성 구매 카운터 반영 + 영수증 서버 검증이 필요합니다.
3. **시즌 상품 복원**: `billing.js:55` `restore()`는 현재 `non_consumable`만 복원하므로 기기 변경 시 활성 시즌 `nyanPass` 복원 정책을 함께 확인해야 합니다.

**사람 제공 필요 (블로커)**: Play Console / App Store Connect에 8종 `storeId` 등록, Apple 유료 앱 계약 승인, (RevenueCat 채택 시) Android/iOS Public Key.
```

---

## 이슈 #5 코멘트 초안 — 선택형 보상광고 AdMob 연결 스펙

```markdown
### 선택형 보상광고(애쉬벨 스타일 · 강제 광고 금지) 코드 기준 스펙 (`docs/monetization-auth-integration-spec.md` §2)

`www/js/platform/ads.js`, `www/js/game/meta.js`, `www/js/ui/ui.js` 전수 확인 결과 실제 보상광고 배치는 **6곳**입니다:
- `energy`(3/일), `gems`(3/일), `boost`(5/일), `skip`(오븐 단축, 6/일), `guest`(희귀 손님 전단지, 3/일), `offline_double`(오프라인 2배)

연동 시 필수 체크포인트:
- **현재 스텁 주의 (`ads.js:9`)**: `nativeRewarded()`가 미연동 상태에서 `true`를 반환하고 있어, 실제 SDK 연결 시 로드 실패·오프라인·중도 종료(`Dismissed` without `Rewarded`)에는 **반드시 `false` 반환 + 안내 토스트** 처리가 필요합니다.
- **강제 광고 금지 유지**: 전면(Interstitial)·배너·앱오픈 광고 API 미연결 유지, `owns('removeAds')` 우회 유지.
- **iOS ATT & Privacy**: `docs/templates/Info.plist.snippet.xml`(`NSUserTrackingUsageDescription`, `SKAdNetworkItems`) 및 `docs/templates/PrivacyInfo.xcprivacy` 적용 필요. ATT 거부 시에도 비맞춤형(`npa: true`) 보상광고 정상 동작 필수.

**사람 제공 필요 (블로커)**: AdMob Android/iOS App ID 및 Rewarded Ad Unit ID (개발/CI에서는 Google 공식 테스트 ID만 사용).
```

---

## 이슈 #6 코멘트 초안 — Firebase Google/Apple 로그인 · 계정 삭제 · 관측성 스펙

```markdown
### Firebase 로그인 · 계정 삭제 · 관측성 코드 기준 점검 (`docs/monetization-auth-integration-spec.md` §3)

`www/js/platform/cloud.js`(REST Identity Toolkit + Firestore REST + `@capgo/capacitor-social-login`), `www/js/game/online.js`, `firebase/firestore.rules`, `firebase/functions/index.js` 기준으로 연동 체크리스트를 정리했습니다.

심사 전 필수 보완 2건:
1. **계정 삭제(Account Deletion) 미구현 — Apple 5.1.1(v) · Google Play 필수**:
   - 현재 `cloud.js`에는 `signOutLocal()`만 있고 계정 삭제 경로가 없으며, `firebase/firestore.rules:15-17`의 `users/{uid}` `allow write` 조건(`request.resource.data.save is string`)이 삭제를 차단하고 `shops/{uid}`에도 `allow delete`가 없습니다.
   - `deleteAccount` Cloud Function(`users/{uid}`·`shops/{uid}`·`flags/{uid}` 삭제 + `admin.auth().deleteUser(uid)` + Apple 토큰 폐기) + 설정 내 **[계정 탈퇴]** 버튼 + 웹 계정 삭제 안내 URL 추가가 필요합니다.
2. **소모성 IAP와 `detect.js` 정합성**: 이슈 #4 코멘트와 동일하게 `summary().paid`에 소모성 구매 반영 및 `detect.test.js` 케이스 추가 권장.

**사람 제공 필요 (블로커)**: Firebase 프로젝트(`asia-northeast3`, 익명/Google/Apple Auth 활성), `www/firebase-config.json`(`apiKey`, `projectId`), `google-services.json` & `GoogleService-Info.plist`(GitHub Actions Secrets 주입), Android SHA-1/SHA-256, Apple Sign in with Apple Capability/Service ID, `ALERT_WEBHOOK_URL`(Slack/Discord).
```
