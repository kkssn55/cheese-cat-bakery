# 스토어 심사 노트 · 연령 등급 설문 · 사전 프리플라이트 감사 초안

> **[중요 — 내부 준비 초안 / 스토어 제출 금지]**
> 이 문서는 `docs/store-release-checklist.md` 중 **가짜 키·외부 계정·스토어 제출 없이 지금 완료할 수 있는 항목**(심사자 안내 노트, Google Play 앱 액세스/광고 선언, IARC/GRAC/Apple 연령 등급 설문 응답표, 버전·SDK·라이선스·디버그 플래그 프리플라이트 실측)을 미리 작성해 둔 초안입니다.
>
> **확정 앱 식별자**: `com.studioashbell.cheesecatbakery` (`Studio Ashbell`) · **가로형 iOS/Android 힐링 고양이 베이커리 앱** (반자동 8초/1코인 꾸미기·경영 + 선택형 1분 오븐 러시 미니게임, 강제 광고·뽑기 없음, 아이콘만 파스텔 / 캐릭터 게임 에셋 톤).

---

## 1. Apple App Store 심사자 노트 초안 (App Review Notes)

### English (Copy-ready for App Store Connect → App Review Information)
```text
App Overview:
Cheese Cat Bakery is a landscape-only cozy bakery management & cat care simulation app (2.5D main bakery + 3D interactive petting room + optional 3-minute Oven Rush minigame).

Guest Play & Account Sign-In (Guideline 4.8 & 5.1.1(v)):
- Full core gameplay works immediately as a guest without creating an account.
- Optional Sign in with Apple and Google Sign-In are available in Settings > Account and Social tabs with equal visual prominence for cloud save sync and neighborhood visits.
- In-app Account Deletion is available at Menu (top-right) > Settings > Account > Delete Account, which removes user save/profile data and revokes Apple tokens.

Monetization & Optional Rewarded Ads (Guideline 3.1.1 & 5.1.2):
- All IAP items are fixed, transparent items (starter pack, themes, costumes, Nyan Pass, ad-removal, currency packs). There are NO loot boxes or random gacha mechanics.
- Restore Purchases is located in Shop and Settings.
- There are NO forced interstitial or banner ads. Only user-initiated optional rewarded video ads exist (e.g., 2x offline earnings up to 8h cap, 2x income boost, minigame energy refill, free jelly, rare visitor flyer). Declining App Tracking Transparency (ATT) does not lock any gameplay feature and serves non-personalized rewarded ads.

How to Test Key Features:
1. Tap the title screen and name your cat to enter the bakery.
2. Semi-auto income ticks every 8 seconds; tap dust to clean or open Decor/Upgrade to boost income multipliers.
3. Tap your cat to open the interactive petting room (touch head/chin/ears/paw).
4. Tap the Oven to start the optional 3-minute Oven Rush stage minigame.
5. Open Menu (top-right) > Photo Mode to test landscape camera framing & filters.
```

### 한국어 참고본
- 게스트로 로그인 없이 즉시 핵심 플레이 가능; Google/Apple 로그인은 클라우드 세이브·소셜 방문용 선택 기능(동등 UI).
- 강제 전면/배너 광고 없음 — 선택형 보상광고만 제공(ATT 거부 시에도 기능 제한 없이 비맞춤형 보상광고 동작).
- 뽑기(가챠) 없는 확정형 IAP 8종 + 설정/상점 내 **[구매 복원]** + 설정 내 **[계정 탈퇴]** 제공.

---

## 2. Google Play 앱 콘텐츠 · IARC / GRAC · Apple 연령 등급 설문 초안

| 콘솔 항목 | 권장 선택 / 응답 | 근거 (신코어 · 정책 일치) |
| :--- | :--- | :--- |
| **타겟 연령층 (Play Target Audience)** | **만 13세 이상** (또는 **만 16세/18세 이상**) | 20대 여성·캣맘 타깃 힐링 게임. 아기 비율 귀여운 고양이 그래픽으로 어린이용 오인 방지 필수(문구/스크린샷에 유아·어린이 표현 금지). |
| **광고 포함 여부 (Play Ads)** | **예, 앱에 광고가 포함되어 있습니다** | 선택형 보상광고(AdMob) 포함 시 필수 선언(미선언 시 정책 위반). |
| **앱 액세스 (Play App Access)** | **모든 기능에 특별한 액세스 없이 이용 가능** *(또는 소셜/클라우드 검증용 테스트 계정 추가 기재)* | 게스트 플레이로 메인·꾸미기·3분 미니게임·교감 전체 이용 가능. |
| **폭력 / 선정성 / 비속어 / 공포** | **없음 (None)** | 힐링 베이커리 경영·고양이 쓰다듬기 전용. |
| **도박 / 모의 도박 / 확률형 뽑기** | **아니오 (No)** | 뽑기/가챠 미포함, 확정형 IAP 8종만 판매(한국 게임산업법 확률 공개 대상 아님). |
| **이용자 상호작용 (Users Interact)** | **예 (제한적 — 자유 채팅 없음)** | 이웃 베이커리 방문 · 좋아요 · 랭킹 · 최대 30자 한마디/8자 고양이 이름(자유 채팅/DM 없음). |
| **디지털 상품 구매 (In-App Purchases)** | **예 (Yes)** | 확정형 인앱 상품 8종(StoreKit / Play Billing). |
| **위치 공유 / 개인정보 공유** | **아니오 (정밀 위치 미수집)** | 위치·연락처·전화번호 미수집 (`docs/privacy-account-deletion-draft.md` 일치). |
| **예상 등급** | **전체이용가 (GRAC ALL / IARC 3+ · Apple 4+)** | 콘솔 설문 완료 시 최종 등급 확정. |

---

## 3. 실행 가능한 프리플라이트 감사 실측 (`tools/store_preflight_check.mjs`)

> 아래 항목은 가짜 키 없이 저장소 코드/설정에서 직접 자동 검증한 결과입니다 (`node --test tools/store_preflight_check.mjs`).

| 체크리스트 항목 (`docs/store-release-checklist.md`) | 자동 검증 결과 | 실측값 · 조치 필요 사항 |
| :--- | :---: | :--- |
| 패키지/번들 ID 일치 (`§0.2`) | **PASS** | `com.studioashbell.cheesecatbakery` (`capacitor.config.*`, `android/app/build.gradle`, `ios/.../project.pbxproj` 일치) |
| Android `targetSdkVersion >= 36` (`§1.1`) | **PASS** | `android/variables.gradle`: `minSdkVersion = 26`, `compileSdkVersion = 37`, `targetSdkVersion = 37` |
| 가로형 고정 (`§1.1`, `§2`) | **PASS** | Android `sensorLandscape`, iOS `UIInterfaceOrientationLandscapeLeft`/`Right` + `UIRequiresFullScreen=true` |
| 디버그 플래그 제거 (`§0.3`) | **PASS** | `webContentsDebuggingEnabled: true` 미설정 확인 |
| 가짜 키 미혼입 (`§0.2`) | **PASS** | `www/firebase-config.json` 및 `www/js/platform/*.js` 에 하드코딩/가짜 시크릿 0건 |
| 서드파티 폰트/라이브러리 라이선스 (`§0.2`) | **PASS (확인 필요 목록 정리)** | `Jua-Regular.ttf` (우아한형제들 주아체, SIL OFL 1.1 상업 무료), `three` (MIT), `@capacitor/*` (MIT). 최종 음원/2.5D/3D 아트 합류 시(이슈 #7) 에셋 라이선스 증빙만 추가 확인 |
| 버전 번호 동기화 (`§0.2`) | **WARN (1건 확인)** | PR #14 기준 `package.json = 0.7.0`, `project.pbxproj = 0.7.0` 일치. 단 `android/app/build.gradle` 기본 fallback `versionName` 은 `"0.2.0"` (CI 워크플로가 `-PversionName` 으로 덮어쓰므로 CI 빌드는 정상이나, 로컬 빌드 대비 출시 전 `build.gradle` 기본값 동기화 권장) |
| iOS `TARGETED_DEVICE_FAMILY` (`§3.2`) | **사람 결정 필요** | 현재 `"1,2"` (iPhone+iPad). v1.0 iPhone 전용 `"1"` 전환 시 iPad 13인치 스크린샷·심사 비용 절감 |
