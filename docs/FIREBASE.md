# Firebase 연동 (세이브 · 소셜 · 랭킹 · 운영)

게임은 Firebase 설정이 없어도 끝까지 플레이된다(샘플 이웃, 로컬 세이브). 설정을 넣으면 온라인 기능이 켜진다.

## 구조

| 위치 | 내용 | 누가 쓰나 |
| --- | --- | --- |
| `users/{uid}` | 세이브 본문(`save`) + 감지용 요약(`sum`: 골드·젤리·누적 수익·판매·가게 단계·호감도·결제 수) | 본인 |
| `shops/{uid}` | 이웃에게 보이는 프로필: 고양이 이름, 가게 단계, 테마, 직원/알바생, 대표 사진, 한마디, 주간 판매량 | 본인 (`likes`, `hidden` 은 서버만) |
| `shops/{uid}/likes/{보낸이_날짜}` | 좋아요 (하루 한 번) | 방문자 |
| `logs/{id}` | 오류 · 결제 · 이상 징후 · 계정 연결만. 30일 뒤 자동 삭제(TTL) | 클라이언트는 만들기만 |
| `flags/{uid}` | 이상 플레이 기록 | 서버 |
| `ops/daily-날짜`, `ops/errors-날짜`, `ops/active-날짜` | 운영 집계 | 서버 |
| `config/live` | 원격 설정: `notice`, `maintenance`, `minVersion`, `limits`(감지 기준 덮어쓰기) | 운영자(콘솔) |

플레이 내용 전체를 서버로 보내지 않는다. 서버에 남는 것은 복구용 세이브와 위 요약뿐이다.

## 로그인 흐름

1. 첫 실행: 익명 계정(게스트)으로 조용히 시작. 로그인 화면을 먼저 보여 주지 않는다.
2. 정이 든 뒤(호감도 Lv.3, 가게 2단계, 빵 150개 판매, 첫 결제 중 하나) 하루 한 번 "추억 지키기" 창으로 권한다. 랭킹 참가와 가게 자랑 탭에서도 자연스럽게 권한다. 처음 연결하면 젤리 50.
3. Google/Apple ID 토큰을 익명 계정에 연결하므로 uid 와 데이터가 그대로 유지된다. 이미 다른 기기에서 쓰던 계정이면 서버 세이브를 불러올지 묻는다.

클라이언트는 Firebase SDK 없이 REST(Identity Toolkit + Firestore)를 직접 쓴다 (`www/js/platform/cloud.js`).

## 켜는 순서 (운영자가 할 일)

1. Firebase 콘솔에서 프로젝트 생성 → Authentication 에서 **익명 · Google · Apple** 사용 설정, Firestore 생성(서울 `asia-northeast3`).
2. 프로젝트 설정 > 웹 앱 추가 → `apiKey`, `projectId` 를 `www/firebase-config.json` 에 넣는다. (웹 API 키는 공개돼도 되는 값이고, 접근은 보안 규칙이 막는다.)
3. 배포:
   ```bash
   cd firebase && npx firebase-tools deploy --only firestore,functions --project <프로젝트 ID>
   ```
4. 알림 받을 Slack/Discord 수신 웹훅 주소를 `firebase/functions/.env` 의 `ALERT_WEBHOOK_URL` 에 넣고 다시 배포.
5. 네이티브 로그인 플러그인 추가(아직 넣지 않았다. Google 클라이언트 ID와 Sign in with Apple 설정이 있어야 빌드가 깨지지 않는다):
   - `npm i @capgo/capacitor-social-login` 후 `SocialLogin.initialize({ google: { iOSClientId, webClientId }, apple: {} })`
   - iOS: 번들 ID 에 Sign in with Apple 기능 추가 + 엔타이틀먼트, Android: SHA-1 등록

## 이상 플레이 · 버그 대응

- `watchSave`: 세이브가 올라올 때마다 직전 요약과 비교한다 (`firebase/functions/detect.js`, 테스트 `detect.test.js`).
  골드/판매 속도, 결제 없는 젤리 급증, 범위 밖 값, 단계 급상승, 누적 값 감소를 잡아 `flags/{uid}` 에 남기고 알림을 보낸다.
  심한 건이 반복되면 `shops/{uid}.hidden = true` 로 랭킹/이웃에서만 숨긴다(세이브는 건드리지 않는다). 오탐이면 콘솔에서 `hidden` 을 지우면 된다.
- `onLog`: 같은 오류가 10분 안에 5건 쌓이면 알림. 기기 시계 조작 같은 기기 쪽 징후도 알림.
- `dailyReport`: 매일 09:00 신규/활성/결제/연결/이상 징후/오류 요약.
- 급한 조치는 배포 없이 `config/live` 문서로: 감지 기준(`limits`) 조정, 공지(`notice`), 점검(`maintenance`), 최소 버전(`minVersion`).
