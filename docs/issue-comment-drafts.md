# GitHub 이슈 코멘트 초안 (#4 · #5 · #6)

> **안내**: 외부 제출/이슈 자동 게시를 피하고, 검토 후 각 열린 이슈에 바로 복사·게시할 수 있도록 `main @ 429d1ee` (v0.5.0) 실측 코드와 테스트 결과 기반으로 갱신한 코멘트 초안입니다.
> *(※ 이슈 #2 PR #1 머지 및 이슈 #3 앱 식별자 통일 `com.studioashbell.cheesecatbakery`는 종료 완료되어 초안에서 제외했습니다.)*

---

## 이슈 #4 코멘트 초안 — 스토어 결제 연결 (IAP) 사전 감사 & 인터페이스 스펙

```markdown
### `main @ 429d1ee` (v0.5.0) 기준 IAP 연동 스펙 및 선결 수정 3건 (`docs/monetization-auth-integration-spec.md` §1)

앱 식별자(`com.studioashbell.cheesecatbakery`) 통일 이후 `www/js/data/products.js`(확정형 8종, 뽑기 없음)와 `www/js/platform/billing.js` 기준으로 어댑터 계약·폴백 규칙을 재검증했습니다. 실제 스토어 SDK 연결 시 아래 3건을 함께 수정해 주세요:

1. **가격 표기 불일치 버그 (여전히 미수정)**: `www/js/ui/meta_ui.js:126`에 `'냥패스 열기 ₩9,900'`이 하드코딩되어 있으나 `www/js/data/products.js:9`는 `'₩4,400'`입니다. 스토어 심사 반려 방지를 위해 `PRODUCTS` 및 스토어 현지화 가격 동적 표시가 필요합니다.
2. **소모성 젤리 구매 시 서버 이상 감지 오탐 위험 (여전히 미수정)**: `www/js/game/online.js:76`의 `summary().paid`가 비소모성(`S.iap`)과 냥패스만 세고 소모성(`gems_s/m/l`)을 미집계해, `gems_m`(550)·`gems_l`(1,200) 구매 시 `firebase/functions/detect.js`의 `gems_free`(high) 오탐 가능성이 있습니다.
3. **시즌 상품 복원**: `billing.js:55` `restore()`는 현재 `non_consumable`만 복원하므로 기기 변경 시 활성 시즌 `nyanPass` 복원 정책을 함께 맞춰야 합니다.

**사람 제공 필요 (블로커, 가짜 값 금지)**: Play Console / App Store Connect에 8종 `storeId` 등록, Apple 유료 앱 계약 승인, (RevenueCat 채택 시) Android/iOS Public Key + Webhook Secret.
```

---

## 이슈 #5 코멘트 초안 — 선택형 보상광고 AdMob 연결 스펙

```markdown
### `main @ 429d1ee` (v0.5.0) 기준 선택형 보상광고(애쉬벨 스타일 · 강제 광고 금지) 스펙 (`docs/monetization-auth-integration-spec.md` §2)

`www/js/platform/ads.js`, `www/js/game/meta.js`, `www/js/ui/ui.js` 확인 결과 실제 보상광고 배치는 **6곳**입니다:
- `energy`(3/일), `gems`(3/일), `boost`(5/일), `skip`(오븐 단축, 6/일), `guest`(희귀 손님 전단지, 3/일), `offline_double`(오프라인 2배)

연동 시 필수 체크포인트:
- **현재 스텁 주의 (`ads.js:9`)**: `nativeRewarded()`가 미연동 상태에서 `true`를 반환하고 있어, 실제 AdMob SDK 연결 시 로드 실패·오프라인·중도 종료(`Dismissed` without `Rewarded`)에는 **반드시 `false` 반환 + 안내 토스트** 처리가 필요합니다.
- **강제 광고 금지 유지**: 전면(Interstitial)·배너·앱오픈 광고 API 미연결 유지, `owns('removeAds')` 우회 유지.
- **iOS ATT & Privacy**: `docs/templates/Info.plist.snippet.xml`(`NSUserTrackingUsageDescription`, `SKAdNetworkItems`) 및 `docs/templates/PrivacyInfo.xcprivacy` 적용 필요(현재 `ios/App/App/PrivacyInfo.xcprivacy` 미존재). ATT 거부 시에도 비맞춤형(`npa: true`) 보상광고 정상 동작 필수.
- **참고(스모크 테스트 관찰)**: `tools/smoke_test.mjs` Step 13(`#ad-skip` 후 300ms 대기)에서 완성된 빵이 알바에 의해 즉시 수거되어 `ovenSlots[0]`이 `null`이 되는 타이밍 레이스 1건이 확인되었습니다.

**사람 제공 필요 (블로커, 가짜 값 금지)**: AdMob Android/iOS App ID 및 Rewarded Ad Unit ID (개발/CI에서는 Google 공식 테스트 ID만 사용).
```

---

## 이슈 #6 코멘트 초안 — Firebase Google/Apple 로그인 · 계정 삭제 · 관측성 스펙

```markdown
### `main @ 429d1ee` (v0.5.0) 기준 Firebase 로그인 · 계정 삭제 · 관측성 점검 (`docs/monetization-auth-integration-spec.md` §3)

Playwright `tools/online_test.mjs`(6/6 PASS) 및 `firebase/functions/detect.test.js`(2/2 PASS) 통과를 확인했습니다. 실제 Firebase 프로젝트 연결 및 스토어 심사 전 아래 2건 보완이 필요합니다:

1. **인앱 계정 삭제(Account Deletion) 미구현 — Apple 5.1.1(v) · Google Play 필수**:
   - 현재 `www/js/platform/cloud.js`에는 `signOutLocal()`만 있고 계정 삭제 경로가 없으며, `firebase/firestore.rules:15-17`의 `users/{uid}` `allow write` 조건(`request.resource.data.save is string`)이 삭제를 차단하고 `shops/{uid}`에도 `allow delete`가 없습니다.
   - `deleteAccount` Cloud Function(`users/{uid}`·`shops/{uid}`·`flags/{uid}` 삭제 + `admin.auth().deleteUser(uid)` + Apple 토큰 폐기) + 설정 내 **[계정 탈퇴]** 버튼 + 웹 계정 삭제 안내 URL 추가가 필요합니다.
2. **소모성 IAP와 `detect.js` 정합성**: 이슈 #4와 동일하게 `online.js:76` `summary().paid`에 소모성 구매 반영 + `detect.test.js` 케이스 추가 권장.

**사람 제공 필요 (블로커, 가짜 값 금지)**: Firebase 프로젝트(`asia-northeast3`, 익명/Google/Apple Auth 활성), `www/firebase-config.json`(`apiKey`, `projectId`), `google-services.json` & `GoogleService-Info.plist`(GitHub Actions Secrets 주입), Android Play App Signing SHA-1/SHA-256, Apple Sign in with Apple Capability/Service ID, `ALERT_WEBHOOK_URL`(Slack/Discord).
```
