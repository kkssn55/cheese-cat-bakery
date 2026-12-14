# GitHub 이슈 코멘트 초안 (#4 · #5 · #6)

> **안내**: 외부 자동 게시 없이, 검토 후 각 열린 이슈에 바로 복사·게시할 수 있도록 **2026-12-13 20:19~20:23 확정 방향(반자동 오토 돈벌이[8초/1코인 · 레벨/꾸미기 배율 · 오프라인 8시간 상한] + 매장 꾸미기/관리 경영 시뮬 + 선택형 1분 주문 미니게임 분리)** 과 최신 코드(`com.studioashbell.cheesecatbakery`, `main @ 429d1ee` · PR #11 `v0.6.0`) 기준으로 갱신한 초안입니다. *(가짜 키·스토어 제출 없음; 이슈 #2/#3은 종료 완료)*

---

## 이슈 #4 코멘트 초안 — 스토어 결제 연결 (IAP) 신코어 반영 & 선결 수정

```markdown
### 신코어(반자동 오토 + 매장 꾸미기/관리 + 3분 미니게임) 기준 IAP 스펙 (`docs/monetization-auth-integration-spec.md` §1)

확정형 8종(`www/js/data/products.js`, 뽑기 없음)은 신코어(캐릭터 수집 해금 + 매장 꾸미기/테마 배율 연동 + 오프라인 8시간 상한)와 호환됩니다. 실제 SDK 연결 시 아래 3건을 함께 반영해 주세요:

1. **냥패스 가격 표기 불일치 (단일 출처 필요)**: `www/js/ui/meta_ui.js:126` `'냥패스 열기 ₩9,900'` 하드코딩 vs `www/js/data/products.js:9` `'₩4,400'` → `PRODUCTS` 및 스토어 현지화 가격 단일 참조 (`docs/release-remediation-specs.md` §3).
2. **소모성 젤리 구매 시 이상 감지 오탐 위험**: `www/js/game/online.js:76` `summary().paid`가 `gems_s/m/l` 구매를 미집계해 `detect.js` `gems_free`(high) 오탐 가능성이 있습니다.
3. **꾸미기 테마/시즌 상품 정책**: 테마 팩(`themePack`) 등 꾸미기 상품은 배율·자랑과 자연스럽게 연결하되 P2W 벽이 되지 않게 유지하고, `restore()`의 활성 시즌 `nyanPass` 복원 정책을 확정해 주세요.

**사람 제공 필요 (블로커, 가짜 값 금지)**: Play Console / App Store Connect 8종 `storeId` 등록, Apple 유료 앱 계약 승인, (RevenueCat 채택 시) Android/iOS Public Key + Webhook Secret.
```

---

## 이슈 #5 코멘트 초안 — 선택형 보상광고 AdMob (신코어 배치 재정렬)

```markdown
### 신코어 기준 선택형 보상광고(강제 광고 금지 · 자연스러운 선택형만) 스펙 (`docs/monetization-auth-integration-spec.md` §2)

기존 주문 쳐내기 코어 폐기(2026-12-13)에 맞춰 보상광고 배치를 아래와 같이 구분 정리했습니다:
- **유지 · 핵심 배치**: `offline_double`(오프라인 최대 8시간 정산 2배), `boost`(반자동 오토 수익 배율 부스트), `energy`(선택형 1분 주문 미니게임·이벤트용 행동력 회복), `gems`(무료 젤리).
- **전환 검토 대상**: 기존 `skip`(메인 오븐 단축) · `guest`(메인 희귀 손님 주문 전단지)는 메인 주문 압박 제거에 따라 **선택형 1분 주문 미니게임 내부 보너스/재도전**으로 이관 또는 제거 검토.

연동 필수 체크포인트:
- **스텁 정리 (`ads.js:9`)**: 미연동 시 `return true` 스텁을 제거하고, 로드 실패·오프라인·중도 종료 시 **반드시 `false` 반환 + 안내 토스트**.
- **강제 광고 금지 유지**: 전면/배너/앱오픈 광고 미연결, `owns('removeAds')` 우회 유지, 광고 재생 중 3분 미니게임 타이머·BGM 일시정지.
- **iOS ATT & Privacy**: `docs/templates/Info.plist.snippet.xml` 및 `PrivacyInfo.xcprivacy`(생성=Claude) 일치 + ATT 거부 시에도 비맞춤형 보상광고 정상 동작.

**사람 제공 필요 (블로커, 가짜 값 금지)**: AdMob Android/iOS App ID 및 Rewarded Ad Unit ID (개발/CI에서는 Google 공식 테스트 ID만 사용).
```

---

## 이슈 #6 코멘트 초안 — Firebase Google/Apple 로그인 · 계정 삭제 · 신코어 `detect.js` 재보정

```markdown
### 신코어(8초/1코인 · 8시간 오프라인 상한 · 3분 미니게임) 기준 Firebase · 관측성 점검 (`docs/monetization-auth-integration-spec.md` §3)

Playwright `tools/online_test.mjs`(6/6 PASS) · `firebase/functions/detect.test.js`(2/2 PASS) 기준 코드 점검을 완료했습니다. 실제 Firebase 연결 및 신코어 전환 시 아래 3건이 핵심입니다:

1. **인앱 계정 삭제(Account Deletion) 구현 — Apple 5.1.1(v) · Google Play 필수**:
   - 현재 `cloud.js`에 `deleteAccount`가 없고 `firestore.rules`도 삭제를 차단합니다.
   - `deleteAccount` Cloud Function(`users/{uid}`·`shops/{uid}`·`flags/{uid}` 삭제 + `admin.auth().deleteUser(uid)` + Apple 토큰 폐기) + 설정 내 **[계정 탈퇴]** UI + 웹 삭제 안내 URL(`docs/release-remediation-specs.md` §2 초안) 추가 필요.
2. **`detect.js` 경제 기준 재보정**:
   - 기존 임계값(`goldPerSec: 4000`, `goldBurst: 600000`, `soldPerSec: 6`)은 구 주문 코어 기준입니다.
   - **초기 8초당 1코인 × 레벨/꾸미기 배율**, **오프라인 8시간 상한(×2배 광고)**, **선택형 1분 스테이지 미니게임 수익**에 맞춰 `detect.js` 및 `config/live.limits`를 재산출하고, 오프라인 시계 앞으로 돌리기 악용 감지도 함께 점검해 주세요.
3. **소모성 젤리 `summary().paid` 반영**: 이슈 #4와 동일하게 `online.js:76`에 소모성 구매 카운터를 반영해 `gems_free` 오탐을 막아 주세요.

**사람 제공 필요 (블로커, 가짜 값 금지)**: Firebase 프로젝트(`asia-northeast3`, 익명·Google·Apple Auth 활성), `www/firebase-config.json`(`apiKey`, `projectId`), `google-services.json` & `GoogleService-Info.plist`(Actions Secrets), Android Play App Signing SHA-1/SHA-256, Apple Sign in with Apple Capability/Service ID, `ALERT_WEBHOOK_URL`(Slack/Discord).
```
