# 출시 전 잔여 7건 중 문서 선행 정리 스펙 (v0.5.0 / PR #11 v0.6.0 기준)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`, `com.studioashbell.cheesecatbakery`, **Studio Ashbell**)
> **목적**: 감사에서 포착된 잔여 7건 중 **사람의 키/계정 결정 없이 문서·스펙으로 먼저 전진할 수 있는 5건**을 코드 구현 및 의사결정에 바로 쓸 수 있는 수준으로 정리했습니다.
> **역할 경계**: 실제 네이티브/게임 코드 파일 수정(`ios/`, `www/`, `firebase/`, `assets/`)은 게임/네이티브 담당(Claude / 아트 담당)이 본 스펙을 바탕으로 별도 PR에서 진행합니다. *(가짜 키·스토어 제출 없음)*

---

## 1. `ios/App/App/PrivacyInfo.xcprivacy` 초안 스펙 *(파일 생성·Xcode 등록은 Claude 몫)*

### 1.1 현재 상태 (`main @ 429d1ee` & PR #11 `v0.6.0` 동일)
- `ios/App/App/PrivacyInfo.xcprivacy` 파일이 아직 존재하지 않습니다.
- 완성된 XML/plist 초안 파일은 이미 [`docs/templates/PrivacyInfo.xcprivacy`](./templates/PrivacyInfo.xcprivacy)에 준비되어 있으며 `plistlib` 구문 검증을 통과했습니다.

### 1.2 실제 수집 데이터 · Required Reason API 기준 명세

| 항목 | 키 / 코드 | 실제 앱 근거 (`www/` · `firebase/` · `ios/`) | 비고 |
| :--- | :--- | :--- | :--- |
| **Required Reason API** | `NSPrivacyAccessedAPICategoryUserDefaults` (`CA92.1`) | Capacitor 런타임 / WKWebView / 앱 설정 로컬 저장 | App Store 업로드 시 필수(미선언 시 `ITMS-91053` 경고/반려) |
| **사용자 ID** | `NSPrivacyCollectedDataTypeUserID` (`Linked=true`, `Tracking=false`, `AppFunctionality`) | `www/js/platform/cloud.js` Firebase Auth UID (게스트/Google/Apple) | 클라우드 세이브·이웃 방문·랭킹 |
| **구매 이력** | `NSPrivacyCollectedDataTypePurchaseHistory` (`Linked=true`, `Tracking=false`, `AppFunctionality`) | `www/js/platform/billing.js` + `online.js` `purchase` 로그 | 확정형 8종 IAP 지급·복원·부정결제 방지 |
| **크래시 · 성능 진단** | `NSPrivacyCollectedDataTypeCrashData`, `PerformanceData` (`Linked=false`, `Tracking=false`, `AppFunctionality` + `Analytics`) | `online.js` `logs` (`error`, `anomaly`, 30일 TTL) + `watchSave`/`detect.js` | 버그 급증 알림 및 비정상 플레이 감지 |
| **사진 모드 저장** | *(Privacy Manifest 수집 항목 아님)* | `Info.plist` `NSPhotoLibraryAddUsageDescription` (쓰기 전용, 서버 미전송) | 읽기 권한 미요청 |
| **선택형 보상광고 (이슈 #5 연동 시)** | `NSPrivacyTracking` / 광고 식별자(IDFA) | AdMob SDK 자체 Privacy Manifest가 번들 병합됨. **ATT 허용 유저 대상 추적 발생 시** 앱 레벨 `NSPrivacyTracking` 및 App Store Connect Nutrition Label을 `Tracking=true`로 일치시켜야 함 | 이슈 #5 실제 AdMob SDK 연결 시 최종 동기화 |

### 1.3 Claude 구현 적용 절차 (체크리스트)
1. `docs/templates/PrivacyInfo.xcprivacy` → `ios/App/App/PrivacyInfo.xcprivacy`로 복사.
2. Xcode `ios/App/App.xcodeproj/project.pbxproj`의 `App` 타겟 `Copy Bundle Resources`에 `PrivacyInfo.xcprivacy` 등록 (단순 파일 복사만 하면 `.app` 번들에 포함되지 않음!).
3. `python3 docs/scripts/verify-mobile-setup.py` 실행 시 `ios/App/App/PrivacyInfo.xcprivacy 존재` PASS 확인.

---

## 2. 인앱 계정 삭제(Account Deletion) 플로우 문서 *(Apple 5.1.1(v) · Google Play 필수)*

### 2.1 정책 요구사항 요약
- **Apple Guideline 5.1.1(v)**: 앱이 계정 생성/로그인(Firebase Google/Apple)을 지원하면 **앱 내부에서 계정 삭제를 시작·완료**할 수 있어야 하며, Sign in with Apple 사용자는 **Apple 토큰 폐기(Revocation)** 까지 처리해야 합니다.
- **Google Play 계정 삭제 정책**: ① 인앱 계정 삭제 경로 + ② 앱 외부에서도 요청 가능한 **웹 계정 삭제 안내 URL**(Data Safety 입력란) 2가지 모두 필수.

### 2.2 인앱 UX 플로우 (최소 HUD · 차분한 톤 유지)

```text
[설정 모달]
  └─ 계정 연동 상태 표시 (게스트 / Google 연동 / Apple 연동)
  └─ [계정 탈퇴 및 데이터 삭제] 버튼 (연동 계정 및 클라우드 저장 사용자에게 노출)
        │
        ▼
[1단계 확인 모달]
  "계정을 삭제하면 저장된 베이커리, 고양이 호감도, 랭킹 기록이
   모두 삭제되며 복구할 수 없어요. 계속할까요?"
  [취소]  /  [삭제 진행]
        │
        ▼
[2단계 최종 확인] (오입력 방지: 고양이 이름 또는 '삭제' 입력, 또는 2차 확인 버튼)
        │
        ▼
[서버 삭제 호출] POST /deleteAccount (Bearer Firebase ID Token)
  - 로딩 표시 ("계정과 저장 데이터를 정리하는 중이에요…")
  - 실패 시(오프라인 등): 로컬 삭제 중단, "네트워크 연결 후 다시 시도해 주세요" 안내
        │
        ▼
[로컬 초기화 완료]
  - localStorage('cheesecat.save.v1', 'cheesecat.auth.v1') 완전 삭제
  - 완료 토스트("계정과 데이터가 모두 삭제되었어요") → 타이틀 화면으로 복귀
```

### 2.3 클라이언트 · 서버 계약 스펙 (이슈 #6 구현 기준 — Claude 몫)

1. **클라이언트 (`www/js/platform/cloud.js` + `www/js/game/online.js`)**:
   - `export async function deleteAccount()`:
     - Firebase 미설정(오프라인 전용 모드) 시: 로컬 `localStorage` 초기화만 수행하고 완료 반환.
     - Firebase 활성 시: 유효 ID 토큰(`token()`)을 `Authorization: Bearer <idToken>` 헤더로 Cloud Function `deleteAccount` 호출 → `200 OK` 확인 후 `signOutLocal()` + `localStorage.removeItem('cheesecat.save.v1')`.
2. **서버 Cloud Function (`firebase/functions/index.js`, `asia-northeast3`)**:
   - `exports.deleteAccount = onRequest({ region: REGION }, ...)` (또는 `onCall`):
     1. `admin.auth().verifyIdToken(bearerToken)`로 본인 `uid` 검증 (위조 차단).
     2. Firestore 문서 삭제: `users/{uid}`, `shops/{uid}`, `flags/{uid}` (존재 여부 무관 안전 삭제).
     3. *(Apple 로그인 연동 계정일 때)* 서버 보관 Apple `refresh_token`으로 `POST https://appleid.apple.com/auth/revoke` 호출해 Apple 토큰 폐기.
     4. `await admin.auth().deleteUser(uid)` 호출로 Firebase Authentication 계정 영구 삭제.
     5. 운영 감사 최소 기록: PII 없이 `ops/daily-{day}`의 `deletedAccounts` 카운터만 `+1` 증가.
3. **Firestore 규칙 (`firebase/firestore.rules`)**:
   - 클라이언트가 직접 문서를 지우지 않고 **Admin SDK(`deleteAccount` Function)** 만 삭제하도록 두면 `firestore.rules`의 기존 차단(`allow delete: if false`)을 유지하면서도 안전하게 계정 삭제가 가능합니다.
   - *(만약 Function 없이 클라이언트 직접 삭제를 택할 경우에만 `users/{uid}` 및 `shops/{uid}`에 `allow delete: if isOwner(uid);` 추가 필요 — 단, 이 방식은 Auth 삭제 시 `REQUIRES_RECENT_LOGIN` 처리 및 Apple 토큰 폐기가 까다로워 **Cloud Function 방식을 강력 권장**합니다.)*

### 2.4 Google Play Data Safety용 웹 계정 삭제 안내 페이지 초안 (호스팅용)

```markdown
# 치즈냥 베이커리 계정 및 데이터 삭제 안내

- **앱 이름**: 치즈냥 베이커리 (`com.studioashbell.cheesecatbakery`)
- **개발사**: Studio Ashbell

## 앱 내에서 바로 삭제하는 방법 (권장)
1. **치즈냥 베이커리** 앱을 실행하고 우측 상단 **메뉴(≡) > 설정**으로 이동합니다.
2. **계정 탈퇴 및 데이터 삭제** 버튼을 누르고 안내에 따라 확인합니다.
3. 즉시 Firebase 계정, 클라우드 세이브(`users`), 공개 베이커리 프로필(`shops`), 이상 감지 기록(`flags`)이 영구 삭제됩니다.

## 앱을 삭제한 뒤 웹/이메일로 요청하는 방법
- 공식 지원 이메일(`[support@studioashbell.com — 실제 메일 교체]`)로 제목 `[치즈냥 베이커리 계정 삭제 요청]`과 함께 연동한 Google/Apple 계정 이메일 또는 게임 내 UID를 보내주시면 영업일 기준 7일 이내에 모든 데이터를 영구 삭제하고 회신드립니다.
- 법령상 결제 기록 보관 의무가 있는 경우 해당 기간 동안 별도 분리 보관 후 지체 없이 파기합니다.
```

---

## 3. 냥패스 가격 불일치(`₩9,900` vs `₩4,400`) 감사표 & 단일 출처 권고 *(이슈 #4 선결)*

### 3.1 코드 전수 감사 결과 (`main @ 429d1ee` 및 PR #11 `v0.6.0` 동일)

| 파일 / 위치 | 현재 코드 | 표시 가격 | 상태 |
| :--- | :--- | :---: | :---: |
| `www/js/data/products.js:8-9` | `{ id: 'nyanPass', storeId: 'cheesecat_nyan_pass', type: 'season', ..., name: '냥패스', priceLabel: '₩4,400' }` | **`₩4,400`** | 상품 카탈로그 기준값 |
| `www/js/ui/meta_ui.js:31` (상점 탭) | `p.priceLabel` 동적 참조 | **`₩4,400`** | ✅ 정상 (카탈로그 참조) |
| `www/js/ui/meta_ui.js:126` (냥패스 탭) | `'냥패스 열기 ₩9,900'` **하드코딩** | **`₩9,900`** | ❌ **불일치 (심사 반려 위험)** |

> **리스크**: 같은 앱 안에서 상점 탭은 `₩4,400`, 냥패스 탭은 `₩9,900`으로 보이면 Apple App Store Guideline 3.1.2 / Google Play 결제 투명성 정책 위반으로 심사 반려됩니다.

### 3.2 단일 출처(Single Source of Truth) 권고
1. **즉시 수정(코드 단일화 — Claude 몫)**: `meta_ui.js:126`의 하드코딩 문자열을 제거하고 `PRODUCTS`에서 조회한 `priceLabel`을 사용하도록 통일합니다 (예: `` `냥패스 열기 ${priceOf('nyanPass')}` ``).
2. **이슈 #4 스토어 SDK 연동 시**: `billing.js`에 `getDisplayPrice(id)` 헬퍼를 두고, 네이티브에서는 StoreKit 2 / Play Billing이 반환하는 **실제 현지화 가격(`priceString`, 예: `₩4,400`, `$2.99`)** 을 최우선 표시하며, 미연동/오프라인 시에만 `products.js`의 `priceLabel`로 폴백합니다.
3. **함께 해결할 연관 항목 (`summary().paid`)**: `www/js/game/online.js:76`에서 `paid` 카운터가 소모성 젤리(`gems_s/m/l`) 구매를 누락하고 있어, 정상 유료 결제 시 `firebase/functions/detect.js` `gems_free`(high) 오탐 위험이 있습니다. `S.stats.paidCount`(또는 누적 유료 젤리량)를 `billing.js` `grant()`에서 증가시켜 `summary().paid`에 포함해야 합니다.

---

## 4. `TARGETED_DEVICE_FAMILY` 결정 자료 (`"1,2"` iPad 유지 vs `"1"` iPhone 전용)

> **현재 설정 (`ios/App/App.xcodeproj/project.pbxproj:308,329` — `main` & PR #11 동일)**: `TARGETED_DEVICE_FAMILY = "1,2";` (iPhone + iPad 유니버설).

### 4.1 옵션 비교표 (사람 의사결정용)

| 비교 항목 | 옵션 A: iPhone 전용 (`"1"`) — **v1.0 권장** | 옵션 B: iPhone + iPad 유지 (`"1,2"`) |
| :--- | :--- | :--- |
| **App Store 필수 스크린샷** | **iPhone 6.9인치 가로(`2868×1320`) 1세트만 필수** (6컷) | iPhone 6.9인치(6컷) **+ iPad 13인치 가로(`2752×2064`) 6컷 추가 필수** |
| **심사 반려 리스크 (Guideline 2.1 / 4.2)** | **낮음** — iPhone 가로(16:9 ~ 19.5:9)만 심사. iPad에서는 iPhone 호환 모드로 실행 가능. | **중간~높음** — Apple 심사자가 실제 iPad(4:3, `1.33:1`)에서 실행해 상하 레터박스/배경 빈틈/모달 1040px 비율·터치 영역을 엄격히 검수. |
| **현재 코드(`fit()`)의 4:3 대응** | 16:9~21:9 가로폰에 최적화됨 (`VIEW.ox` 좌우 배경 확장). | 4:3에서는 `VIEW.oy > 0`(상하 여백 발생) → 천장/바닥 `render.js` 상하 확장 및 iPad 실기기/시뮬레이터 추가 QA 필요. |
| **20대 여성·캣맘 타깃 가치** | 모바일 핵심 플레이층(90%+) 커버. | iPad로 힐링 게임/그림 감상하는 코어 팬층에게 매력적 — 단, 출시 후 v1.1 업데이트로 확장 가능. |
| **초기 출시 속도** | **가장 빠름** (에셋·QA 비용 절감) | 스크린샷 6컷 추가 제작 + iPad 13" 시뮬레이터/실기기 전 화면 QA 선행 필요 |

### 4.2 권고안
- **1차 출시(v1.0)**: **`TARGETED_DEVICE_FAMILY = "1"` (iPhone 전용)** 으로 확정해 App Store 첫 심사 통과 속도와 안정성을 극대화.
- **후속 업데이트(v1.1)**: 4:3 상하 배경 렌더링(`render.js`)·iPad 13" 가로 스크린샷(`2752×2064`)을 보완한 뒤 `"1,2"`로 확장.
- *(만약 사람이 처음부터 iPad 정식 지원을 선택하면, `build-store-graphics.py`에 `ios_ipad13_2752x2064` 출력을 추가하고 iPad 13" 시뮬레이터 QA를 필수 게이트에 올립니다.)*

---

## 5. Android Adaptive Icon 안전원 초과 수정 스펙 (`assets/icon-foreground.png`)

### 5.1 현재 실측 결과 (`main @ 429d1ee` & PR #11 동일)

| 파일 | 실측값 | 규격 기준 | 판정 |
| :--- | :--- | :--- | :---: |
| `assets/icon-foreground.png` | `1024×1024` RGBA, 알파 bbox `(102, 102, 922, 922)` = **폭 820px (80.1%)** | 중앙 안전 원 **지름 626px (`[199..825]`, 61.1%)** / 가시 뷰포트 **683px (`[170..854]`, 66.7%)** | ⚠️ 원형·물방울 런처에서 셰프 모자 상단과 하단 리본 외곽 잘림 위험 |
| `assets/icon-only.png` | `1024×1024` RGB (`#feecd0`), 4개 모서리에 미리 그려진 라운드 테두리 존재 | 정사각형 **풀블리드(Pre-rounded 금지)**, 무알파 RGB | ⚠️ OS 스쿼클 반경과 미세 불일치 시 모서리 이중 테두리 가능 |
| `assets/icon-background.png` | `1024×1024` RGB 단색 `#feecd0` | 불투명 파스텔 단색 | ✅ 적합 |

### 5.2 아트/에셋 수정 규격 (파스텔은 아이콘만 유지!)
1. **`assets/icon-foreground.png` (`1024 × 1024 px`, RGBA)**:
   - 배경 사각형 테두리를 제거하고 **아기 비율 치즈 고양이 캐릭터 + 셰프 모자 + 치즈빵**만 깔끔한 투명 배경 위에 배치.
   - 캐릭터 전체 바운딩 박스를 **`1024×1024` 캔버스 중앙 `(512, 512)` 기준 `620 × 620 px` 이내**(`x: 202..822`, `y: 202..822`, 현 820px 대비 약 **0.75배 축소**)로 맞춰 어떤 Android 마스크(원형/스쿼클/티어드롭)에서도 셰프 모자와 귀·리본이 잘리지 않게 합니다.
2. **`assets/icon-only.png` (`1024 × 1024 px`, RGB 24-bit 무알파)**:
   - 파스텔 버터크림 배경(`#feecd0`)을 **4개 모서리 끝(0..1024)까지 풀블리드**로 채우고(라운드 프레임/갈색 외곽선 제거), 중앙에 `~720px` 크기로 치즈냥 캐릭터 배치.
   - **스타일 원칙 준수**: 이 파스텔 배경은 **앱 아이콘에만** 적용하며, 인게임 2.5D/3D 캐릭터의 채도와 게임 에셋다운 명암은 그대로 유지합니다.
3. **재생성 및 자동 검증 명령 (수정 후 실행)**:
   ```bash
   # @capacitor/assets@^4 권장 (npm 11/12 호환)
   npm run icons
   python3 docs/scripts/verify-mobile-setup.py
   # 기대 결과: assets/icon-foreground.png 안전원 경고 0건 + ALL AUTOMATED CHECKS PASSED
   ```
