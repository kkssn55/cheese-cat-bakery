# 치즈냥 베이커리

고양이 베이커리 반자동 경영(꾸미기 · 관리) + 내 고양이 키우기. **iOS / Android 네이티브 앱**이다 (Capacitor 9).
게임 화면은 `www/` 의 캔버스 씬이고, `ios/` · `android/` 네이티브 프로젝트가 이를 감싸 스토어 빌드를 만든다.

- 핵심 루프: 재료 고르기 → 굽기 → 진열 → 손님 → 판매 → 성장 → 교감. 화면 아래 '할 일' 한 줄이 다음 행동과 보상을 알려 준다.
- 조작: 진열대의 빵을 톡 = 바로 굽기(오븐이 차면 예약) · 갓 구운 빵을 톡 = 덤 +1 · 줄 선 손님을 연달아 톡 = 계산 콤보 · 손님을 톡 = 인사. 노란색으로 통통 튀는 것이 '지금 톡!' 이다.
- 메인 베이커리: 2.5D 손그림 파스텔 씬 (가로 풀스크린, 배경은 화면 끝까지 · HUD 는 safe area 안쪽). 고양이 직원 · 동물 손님이 걸어 다니고, 오브젝트를 직접 탭한다.
- 교감 화면: 2.5D 퍼펫(손그림이 Live2D 처럼 움직임). 쓰다듬으면 머리를 기울이고, 눈을 감고, 귀·꼬리가 움직이고, 골골거린다. 리깅 GLB 를 등록하면 3D 로 바뀐다.
- 방치형: 직원 · 아르바이트생, 가게 확장, 오프라인 보상(최대 8시간), 행동력(미니게임).
- 수집/성장: 캐릭터는 처음에 잠겨 있고 골드 또는 젤리로 데려온다. 포토카드, 꾸미기, 테마.
- BM: 스타터 팩, 냥패스, 광고 제거, 테마 팩, 젤리, 보상형 광고. **전면 광고 없음, 뽑기 없음.**
- 소셜: 이웃 가게 놀러가기, 대표 사진 자랑, 좋아요, 주간 랭킹.
- 계정/서버: 게스트로 시작 → Google/Apple 연결 권유, Firebase(세이브 · 소셜 · 랭킹 · 운영 로그 · 이상 플레이 알림).

## 폴더

| 경로 | 내용 |
| --- | --- |
| `www/` | 게임 본체 (ES 모듈, 번들러 없음). `js/game` 씬 · `js/ui` 화면 · `js/data` 밸런스 표 · `js/platform` 네이티브/결제/광고/Firebase |
| `ios/`, `android/` | 네이티브 프로젝트 (가로 고정, 아이콘/스플래시 포함) |
| `firebase/` | Firestore 규칙 · 인덱스 · Cloud Functions(이상 플레이 감지, 알림, 일일 리포트) |
| `.github/workflows/` | iOS TestFlight 업로드, Android 빌드/Play 내부 테스트 |
| `tools/` | 테스트, 에셋 도구, CI 스크립트 |
| `docs/` | [설계](docs/DESIGN.md) · [3D 소품/고양이 GLB](docs/3D_PROPS.md) · [Firebase](docs/FIREBASE.md) |

## 개발

Node 24 이상.

```bash
npm ci
```

```bash
npm test
```

`npm test` 는 헤드리스 브라우저로 전체 흐름(코어 루프, 육성, BM, 미니게임, 세이브/오프라인, 온라인 모의 서버)과 서버 감지 규칙을 검사한다.
`npm run preview` 는 개발 중 화면을 빨리 보기 위한 로컬 미리보기일 뿐이고, 배포 대상은 앱이다.

```bash
npx cap sync
```

코어 루프 계측: `node tools/loop_sim.mjs [www 폴더] [초]` — 진행 단계별 분당 판매 손님, 체류 시간, 줄 길이, 플레이어 행동/무조작 구간, 오븐 가동률. 밸런스를 바꾸면 전후를 이걸로 비교한다.

플레이 검증 봇: `node tools/playtest.mjs 200 <스크린샷 폴더>` — 첫 판매/첫 쓰다듬기 시점, 목표 달성 시각, 할 일이 없던 구간, 놓친 손님을 보고한다.

## 빌드 · 배포 (GitHub Actions)

| 워크플로우 | 하는 일 | 필요한 값 |
| --- | --- | --- |
| `iOS · TestFlight` | Xcode 27(iOS 27 SDK)로 아카이브 → 임시 배포 인증서/프로파일로 서명 → TestFlight 업로드 | 시크릿 `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_P8_BASE64`. 선택 변수 `IOS_BUNDLE_ID`, `APPLE_TEAM_ID` |
| `Android · 빌드 / Play 내부 테스트` | 디버그 APK + 릴리스 AAB. 서명 키와 서비스 계정이 있으면 내부 테스트 트랙(초안) 업로드 | 선택: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `PLAY_SERVICE_ACCOUNT_JSON`, 변수 `ANDROID_APPLICATION_ID` |

iOS 서명은 API 키로 그때그때 배포 인증서와 App Store 프로파일을 만들고 작업 끝에 지운다. 번들 ID 와 팀 ID 는 App Store Connect 에 등록된 앱에서 찾는다.
스토어 심사 제출은 워크플로우에 없다 (TestFlight / 내부 테스트까지).

## 아직 연결하지 않은 것

- 스토어 결제(StoreKit / Play Billing): `www/js/platform/billing.js` 의 `nativePurchase` 자리. 지금 기기에서는 "준비 중" 안내.
- 보상형 광고 SDK: `www/js/platform/ads.js` 의 `nativeRewarded` 자리.
- Firebase 프로젝트 값과 Google/Apple 로그인 플러그인: [docs/FIREBASE.md](docs/FIREBASE.md) 의 순서대로.
- 아르바이트생 5마리와 3D 고양이는 임시 아트(색을 바꾼 스프라이트 / 코드로 만든 모델). Tripo GLB 로 교체하는 방법은 [docs/3D_PROPS.md](docs/3D_PROPS.md).

## 협업

Claude · GPT · Antigravity 가 함께 작업한다. 브랜치 · PR · 이슈 · 에셋 규칙은 [AGENTS.md](./AGENTS.md), 모바일 패키징 · 스토어 문서는 [docs/](./docs/README.md).
