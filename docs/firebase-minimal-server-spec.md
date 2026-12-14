# Firebase 최소 서버 · 운영 스펙 패키지 (신코어 기준)

> **문서 성격**: `치즈냥 베이커리` (`com.studioashbell.cheesecatbakery`, iOS/Android 가로형 네이티브 앱)의 **차분한 매장 꾸미기·경영(반자동 8초당 1코인 시작 · 오프라인 8시간 상한) + 선택형 1분 오븐 러시 미니게임** 코어에 맞춘 Firebase 최소 서버 · 보안 규칙 · 이상 감지 · 운영 지표 · 계정 삭제/내보내기 설계 스펙입니다.
>
> **안전 원칙**: 본 문서에는 실제 Firebase/AdMob/IAP 키나 프로젝트 값을 넣지 않습니다(가짜 값 입력 금지). 기존 `docs/FIREBASE.md`, `firebase/firestore.rules`, `firebase/functions/detect.js`, `www/js/platform/cloud.js`, `www/js/game/online.js` 구현을 존중하며 확장 지점을 정의합니다.

---

## 1. 인증 (Firebase Auth: 익명 시작 → Google / Apple 연결)

| 단계 | 동작 | 사용 경로 / 플러그인 | 저장 데이터 (최소화) |
| --- | --- | --- | --- |
| 1. 첫 실행 | 로그인 화면 없이 **익명 계정(게스트)** 자동 생성 | `www/js/platform/cloud.js` (`Identity Toolkit signUp`) | 로컬 `cheesecat.auth.v1` (`uid`, 토큰), 서버 `users/{uid}` (`provider: "guest"`) |
| 2. 자연스러운 유도 | 초반 진행 후(목표 12+ & 가게 2단계·결제 등) 하루 1회, 또는 랭킹/자랑 진입 시 계정 연결 권유 | `www/js/game/online.js` `shouldNudge()` | `nudgeDay` (로컬 세이브) |
| 3. Google / Apple 연결 | 네이티브 ID 토큰(+ Apple `nonce`)을 익명 계정에 연결해 **동일 `uid` 유지**. 기존 계정이면 복원 확인 모달 표시 | `@capgo/capacitor-social-login` → `cloud.js` `linkWith(prov, idToken, nonce)` | `provider: "google" \| "apple"`, 첫 연결 보상 젤리 +50 (`rewarded: true`, 1회 멱등) |
| 4. 오프라인 폴백 | `www/firebase-config.json` 미설정 또는 네트워크 단절 시 | 로컬 세이브 + NPC 샘플 이웃 5종 | 서버 호출 생략, 앱 정상 플레이 |

- **수집 금지**: 실명, 전화번호, 주소, 연락처, 정밀 위치는 요청·저장하지 않습니다. Apple "나의 이메일 가리기" 및 최소 스코프만 허용합니다.

---

## 2. Firestore 최소 스키마 (서울 리전 `asia-northeast3`)

> **최소 데이터 원칙**: 프레임별 플레이 로그·채팅·클릭 스트림은 저장하지 않습니다. 복구용 세이브, 이상 감지 요약, 소셜 방문/자랑, 이벤트 참여 멱등 기록, 오류/이상 리포트만 최소 필드로 유지합니다.

| 컬렉션 / 문서 경로 | 용도 | 핵심 필드 & 타입 / 상한 | 쓰기 주체 | 보존 / TTL |
| --- | --- | --- | --- | --- |
| `users/{uid}` | 계정 메타 + 복구용 세이브 + 감지 요약 | `provider` (`"guest"\|"google"\|"apple"`), `os` (`"ios"\|"android"\|"web"`), `v` (`string ≤ 16`), `save` (`string < 400,000B`), `saveAt` (`int ms`), `serverUpdatedAt` (`Timestamp`), `sum` (`map`, 아래 표 참조) | 본인(규칙 검증) + 서버 타임스탬프 | 계정 삭제 시 즉시 파기 |
| `users/{uid}/saves/{slot}` *(확장 요약 슬롯)* | 세이브 요약 스냅샷(`latest` / `backup`) | `schemaVersion` (`int`), `gold` (`int ≥ 0`), `gems` (`int ≥ 0`), `earned` (`int ≥ 0`), `shopLv` (`1..5`), `catLv` (`1..10`), `decorCount` (`0..64`), `energy` (`0..30`), `rushBest` (`0..20000`), `paid` (`int ≥ 0`), `paidGemsCount` (`int ≥ 0`), `lastOfflineClaimAt` (`int ms`) | 본인(요약) · **유료 권한 `entitlements`는 서버 전용** | 계정 삭제 시 즉시 파기 |
| `shops/{uid}` | 이웃 방문 · 자랑 공개 프로필 | `name` (`string 1..8`), `msg` (`string ≤ 30`), `theme` (`string ≤ 24`), `shopLv` (`1..5`), `catLv` (`1..10`), `staff` (`list ≤ 3`), `helpers` (`list ≤ 5`), `decorIds` (`list ≤ 32`), `photo` (`string < 120,000B`), `weekKey` (`YYYY-MM-DD`), `weekSold` (`0..2,000,000`), `likes` (`int`, 서버 전용), `hidden` (`bool`, 서버 전용) | 본인(프로필) · `likes`/`hidden`은 서버 전용 | 계정 삭제 시 즉시 파기 |
| `social_visits/{visitId}` *(현 `shops/{uid}/likes/{from}_{day}` 확장)* | 이웃 방문 · 좋아요 기록 (하루 5회, 동일 이웃 1일 1회) | 문서 ID = `{fromUid}_{toUid}_{YYYY-MM-DD}`, `fromUid` (`string`), `toUid` (`string != fromUid`), `day` (`YYYY-MM-DD`), `kind` (`"visit"\|"like"`), `rewardGold` (`0..50,000`), `createdAt` (`Timestamp`), `expireAt` (`Timestamp + 30d`) | 방문자(생성만, 멱등 ID) → Functions가 `shops/{toUid}.likes` 증분 | 30일 TTL 자동 삭제 |
| `events/{eventId}/participants/{uid}` | 시즌/상시 이벤트 참여 & 보상 수령 멱등키 | `uid` (`string`), `eventId` (`string ≤ 32`), `progress` (`int 0..100,000`), `claimedSteps` (`list<string> ≤ 32`, 중복 금지), `rushRuns` (`int 0..500`), `updatedAt` (`Timestamp`) | 참여 진행은 본인(단조 증가) · **고액/유료 보상 확정은 서버 검증** | 이벤트 종료 후 90일 TTL |
| `reports/{reportId}` *(현 `logs/{id}` 매핑)* | 오류 · 결제 · 이상 징후 · 계정 이벤트 리포트 | `uid` (`string`), `type` (`"error"\|"purchase"\|"anomaly"\|"account"`), `code` (`string ≤ 64`), `msg` (`string ≤ 300`), `data` (`string ≤ 800`), `v` (`string ≤ 16`), `os` (`"ios"\|"android"\|"web"`), `t` (`int ms`), `expireAt` (`Timestamp + 30d`) | 클라이언트(생성만) · `expireAt`은 Functions 부여 | 30일 TTL 자동 삭제 |
| `flags/{uid}` | 이상 플레이 누적 기록 | `count` (`int`), `last` (`list`), `lastAt` (`Timestamp`), `sum` (`map`), `history` (`list`) | 서버(Functions) 전용 | 계정 삭제 시 삭제 |
| `ops/daily-{YYYY-MM-DD}` · `ops/errors-*` · `ops/active-*` | 운영자 일일 집계(개인 식별 최소화) | `newUsers`, `active`, `log_purchase`, `log_account`, `log_error`, `flags`, `rushFlags` | 서버(Functions) 전용 | 90일 보존 후 집계만 유지 |
| `config/live` | 원격 긴급 설정 | `notice`, `maintenance`, `minVersion`, `limits` (감지 임계값 덮어쓰기) | 운영자 콘솔 전용 (읽기 공개) | 상시 |

### `users/{uid}.sum` (감지용 최소 요약 필드 규격)
- `gold`: 보유 코인 (`int`, `0 .. 999,999,999`)
- `gems`: 보유 젤리 (`int`, `0 .. 5,000,000`)
- `earned`: 누적 획득 코인 (`int`, 단조 증가)
- `sold`: 누적 판매/미니게임 처리량 (`int`, 단조 증가)
- `shopLv`: 가게 단계 (`int`, `1..5`)
- `catLv`: 내 고양이 호감도 레벨 (`int`, `1..10`)
- `energy`: 현재 행동력 (`int`, `0..30`)
- `paid`: 비소모성 IAP/패스 보유 수 (`int`, `0..20`)
- `paidGemsCount`: 소모성 젤리(`gems_s`/`m`/`l`) 누적 결제 횟수 (`int`, `0..10,000`) — 기존 `online.js` 의 `gems_free` 오탐 방지용
- `rushBest`: 1분 오븐 러시 최고 점수 (`int`, `0..20,000`)

---

## 3. 클라이언트 / 서버 책임 분리

| 영역 | 클라이언트 (`www/`) 책임 | 서버 (`firebase/firestore.rules` + `functions/`) 책임 |
| --- | --- | --- |
| **반자동 경영 · 꾸미기** | 8초/1코인 기본 틱 · 배율(레벨·꾸미기·청결·고양이·직원) 실시간 계산, 로컬 즉시 저장, 120초 디바운스 업로드 | 업로드 시점 `updateTime` 기준 `watchSave` 이상 감지, 범위/단조 증가 검증 |
| **오프라인 정산 (8시간 상한)** | 로컬 `lastSeen` 차이를 60초~28,800초(8시간)로 클램프해 UX 표시, 선택형 보상광고 `offline_double` ×2 적용 | 서버 타임스탬프 대비 경과 시간 검증(`clock_forward` / `offline_replay` 감지), 8시간×2 상한 초과 시 `flags/{uid}` 기록 |
| **1분 오븐 러시 미니게임** | 행동력(`MINI_COST=5`, 최대 30, 180초당 +1) 소모 후 180초 스테이지 실행 및 점수/코인 정산 | 라운드당 물리 상한 점수·코인 검증(`rush_score_overflow`), 짧은 시간 내 과다 실행(`rush_freq_abuse`) 감지 |
| **재화 · 캐릭터 해금 · IAP** | 스토어 결제 요청, UX 해금 반영, 영수증/트랜잭션 토큰 전달 | **서버 검증 지점**: 스토어 영수증(Play Billing / App Store Server API 또는 RevenueCat Webhook) 검증 후 `users/{uid}/entitlements/store` 기록 및 `paid`/`paidGemsCount` 확정 |
| **선택형 보상광고 (AdMob)** | 전면/강제 광고 금지, `offline_double`/`boost`/`energy`/`gems`/`guest` 일일 횟수(`AD_LIMIT`) 로컬 체크 | 일일 광고 보상 한도 초과 급증 시 `gems_free` / `duplicate_reward_claim` 감지 |
| **소셜 방문 · 이벤트** | 이웃 목록 조회, 1일 5회 방문/좋아요 멱등 ID 생성, 이벤트 UI 표시 | 자기 자신 좋아요 차단, 멱등키 중복 차단, `shops/{uid}.likes`·`hidden` 단독 갱신 |
| **계정 삭제 · 내보내기** | 설정 내 `[계정 탈퇴]` 2단계 확인 및 `[내 데이터 내려받기]` 트리거, 완료 후 로컬 초기화 | `deleteAccount` / `exportUserData` Callable Function 으로 전 컬렉션·Auth 계정·Apple 토큰 일괄 파기 또는 JSON 번들 반환 |

---

## 4. Firestore 보안 규칙 초안 (신코어 · 서버 검증 지점 명시)

> 아래 규칙은 현재 [`firebase/firestore.rules`](../firebase/firestore.rules) 를 신코어 스키마(`saves`, `social_visits`, `events`, `reports`, `entitlements`)로 확장한 초안입니다. 실제 배포는 Firebase 프로젝트 연결(이슈 #6) 시점에 진행합니다.

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function signedIn() { return request.auth != null; }
    function isOwner(uid) { return signedIn() && request.auth.uid == uid; }
    function validDay(s) { return s is string && s.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$'); }

    // 1) 유저 세이브 + 감지 요약 (본인만 읽기/쓰기, 삭제는 deleteAccount Functions 경유)
    match /users/{uid} {
      allow read: if isOwner(uid);
      allow create, update: if isOwner(uid)
        && request.resource.data.save is string && request.resource.data.save.size() < 400000
        && request.resource.data.sum is map
        && request.resource.data.sum.shopLv is int && request.resource.data.sum.shopLv >= 1 && request.resource.data.sum.shopLv <= 5
        && request.resource.data.sum.catLv is int && request.resource.data.sum.catLv >= 1 && request.resource.data.sum.catLv <= 10
        && request.resource.data.sum.gold is int && request.resource.data.sum.gold >= 0
        && request.resource.data.sum.gems is int && request.resource.data.sum.gems >= 0;
      allow delete: if false; // 인앱 계정 삭제는 deleteAccount Cloud Function(Admin SDK)으로 일괄 처리

      // 확장 세이브 요약 슬롯 (본인만 읽기/쓰기)
      match /saves/{slot} {
        allow read: if isOwner(uid);
        allow create, update: if isOwner(uid)
          && slot in ['latest', 'backup']
          && request.resource.data.energy is int && request.resource.data.energy >= 0 && request.resource.data.energy <= 30;
        allow delete: if false;
      }

      // [서버 검증 지점] IAP 영수증 · 유료 캐릭터/테마 해금 · 냥패스 권한은 클라이언트 직접 쓰기 금지
      match /entitlements/{docId} {
        allow read: if isOwner(uid);
        allow write: if false; // Cloud Functions (verifyPurchase / RevenueCat Webhook) 전용
      }
    }

    // 2) 이웃 공개 프로필 (likes, hidden 은 서버 전용)
    match /shops/{uid} {
      allow read: if signedIn();
      allow create: if isOwner(uid) && validShop()
        && !('likes' in request.resource.data) && !('hidden' in request.resource.data);
      allow update: if isOwner(uid) && validShop()
        && request.resource.data.get('likes', 0) == resource.data.get('likes', 0)
        && request.resource.data.get('hidden', false) == resource.data.get('hidden', false);
      allow delete: if false;

      function validShop() {
        let d = request.resource.data;
        return d.name is string && d.name.size() >= 1 && d.name.size() <= 8
          && d.msg is string && d.msg.size() <= 30
          && d.photo is string && d.photo.size() < 120000
          && d.shopLv is int && d.shopLv >= 1 && d.shopLv <= 5
          && d.catLv is int && d.catLv >= 1 && d.catLv <= 10
          && d.weekSold is int && d.weekSold >= 0 && d.weekSold < 2000000
          && d.staff is list && d.staff.size() <= 3
          && d.helpers is list && d.helpers.size() <= 5;
      }

      match /likes/{likeId} {
        allow read: if false;
        allow create: if signedIn() && request.auth.uid != uid
          && request.resource.data.from == request.auth.uid
          && validDay(request.resource.data.day)
          && likeId == request.auth.uid + '_' + request.resource.data.day;
        allow update, delete: if false;
      }
    }

    // 3) 소셜 방문/좋아요 기록 (1일 1회 멱등키, 자기 가게 방문 불가)
    match /social_visits/{visitId} {
      allow read: if signedIn() && (resource.data.fromUid == request.auth.uid || resource.data.toUid == request.auth.uid);
      allow create: if signedIn()
        && request.resource.data.fromUid == request.auth.uid
        && request.resource.data.toUid is string && request.resource.data.toUid != request.auth.uid
        && validDay(request.resource.data.day)
        && request.resource.data.kind in ['visit', 'like']
        && visitId == request.auth.uid + '_' + request.resource.data.toUid + '_' + request.resource.data.day;
      allow update, delete: if false;
    }

    // 4) 이벤트 참여 (본인 문서만 읽기, 진행도 단조 증가; 고액/유료 보상 확정은 서버 검증 지점)
    match /events/{eventId}/participants/{uid} {
      allow read: if isOwner(uid);
      allow create: if isOwner(uid)
        && request.resource.data.uid == uid
        && request.resource.data.eventId == eventId
        && request.resource.data.progress is int && request.resource.data.progress >= 0
        && !('serverVerifiedRewards' in request.resource.data);
      allow update: if isOwner(uid)
        && request.resource.data.progress >= resource.data.progress
        && request.resource.data.get('serverVerifiedRewards', []) == resource.data.get('serverVerifiedRewards', []);
      allow delete: if false;
    }

    // 5) 오류 · 결제 · 이상 징후 리포트 (생성 전용, 30일 TTL)
    match /reports/{reportId} {
      allow create: if signedIn()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.type in ['error', 'purchase', 'anomaly', 'account']
        && request.resource.data.msg is string && request.resource.data.msg.size() <= 300
        && request.resource.data.data is string && request.resource.data.data.size() <= 800;
      allow read, update, delete: if false;
    }

    match /logs/{id} {
      allow create: if signedIn()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.msg is string && request.resource.data.msg.size() <= 300
        && request.resource.data.data is string && request.resource.data.data.size() <= 800;
      allow read, update, delete: if false;
    }

    match /config/{doc} { allow read: if true; allow write: if false; }
    match /{path=**} { allow read, write: if false; }
  }
}
```

---

## 5. 오프라인 8시간 상한 · 시간 조작 감지

| 항목 | 신코어 기준값 | 검증 / 감지 규칙 |
| --- | --- | --- |
| 기본 반자동 틱 | `TICK_SEC = 8초`, `TICK_BASE = 1코인` | `coinsPerTick = 1 × level × decor × clean × cat × crew × event × boost` |
| 오프라인 최소/최대 | `OFFLINE_MIN_SEC = 60초`, **`OFFLINE_MAX_SEC = 28,800초 (8시간)`** | `awaySec` 는 항상 `[0, 28800]` 클램프. 60초 미만이면 보상 `0` |
| 오프라인 ×2 선택 광고 | `offline_double` (최대 1회/정산) | 최대 스펙 8시간×2 ≈ `3,140,000` → 서버 `goldBurst = 4,000,000` 상한으로 정상 플레이 오탐 차단 |
| 시계 후퇴 감지 (`clock_back`) | `lastSeen - clientNow > 600초` | 클라이언트 `checkClock()` → `reports(anomaly)` 전송 |
| 시계 전진 감지 (`clock_forward`) | `clientNow - serverTime > 300초` 또는 `claimedAwaySec > serverDeltaSec + 120초` | 서버 `watchSave` / `claimOffline` 시 서버 권위 시각(`updateTime`) 대비 오프라인 청구 시간 초과 시 플래그 |
| 오프라인 중복 수령 (`offline_replay`) | 직전 오프라인 정산 후 `serverDeltaSec < 60초` 내 재청구 | `lastOfflineClaimAt` 비교로 연속 오프라인 정산 차단·플래그 |

---

## 6. 비정상 플레이 신호 & 운영자 대시보드 최소 지표

### 6.1 비정상 플레이 감지 신호 (`firebase/functions/detect.js` 확장 스펙)

| 규칙 코드 | 대상 신호 | 판정 조건 (기본 `DEFAULTS`, `config/live.limits` 로 무배포 조정) | 심각도 | 자동 대응 |
| --- | --- | --- | :---: | --- |
| `gold_rate` | 재화 급증 (코인) | `dEarned > goldBurst(4,000,000) + goldPerSec(4,000) * dt` | `high` | `flags/{uid}` + 웹훅, 2회 이상 시 `shops.hidden = true` |
| `gems_free` | 결제 없는 젤리 급증 | `dGems > 0 && !paidMore && dGems > gemsFreePerDay(400) * max(1, dt/86400)` *(단, `paidMore` 는 `paid` + `paidGemsCount` 증가 모두 포함)* | `high` | `flags/{uid}` + 웹훅, 2회 이상 시 `shops.hidden = true` |
| `rush_score_overflow` | 1분 오븐 러시 점수 이상 | 1라운드(180초) 점수 `> 20,000` 또는 라운드 획득 코인 `> 500,000` | `high` | `flags/{uid}` + 웹훅, 라운드 보상 보류 |
| `rush_freq_abuse` | 미니게임 행동력/횟수 우회 | `energy > 30` 또는 1시간 내 미니게임 완료 `> 12회` (`ENERGY_MAX=30`, `MINI_COST=5`, `AD_LIMIT.energy=3`) | `mid` | `flags/{uid}` 기록 |
| `duplicate_reward_claim` | 중복 보상 수령 | 동일 `claimId`(출석 `attend:{day}`, 일일미션 `mission:{day}:{id}`, 이벤트 `event:{id}:{step}`, 계정연결 `link`, 좋아요 `like:{to}:{day}`) 2회 이상 수령 시도 | `high` | 2회차 지급 거부 + `flags/{uid}` |
| `clock_forward` / `clock_back` | 오프라인 시간 조작 | 기기 시각이 서버 대비 ±300~600초 이상 이탈 또는 `claimedAwaySec > serverDeltaSec + 120` | `mid`/`high` | `reports(anomaly)` + `flags/{uid}` |
| `out_of_range` / `stat_rollback` / `level_jump` | 범위 이탈 · 역행 · 급상승 | `shopLv > 5`, `catLv > 10`, `gold < 0`, `gems < 0`, 누적치 감소, 60초 내 `shopLv +3` 이상 | `low`~`high` | `flags/{uid}` 기록 (유저 세이브는 자동 삭제 금지, 운영자 검토) |

### 6.2 운영자 대시보드 최소 지표 (`ops/daily-{YYYY-MM-DD}` · 매일 09:00 KST 알림)
1. **성장 / 리텐션**: 일일 활성 유저(`DAU`), 신규 유저(`newUsers`), 익명→Google/Apple 계정 연동 건수(`log_account`) 및 누적 연동률.
2. **코어 / 미니게임 건전성**: 8시간 오프라인 정산 도달 비율, 1분 오븐 러시 일일 실행 횟수 및 평균 점수, 소셜 방문/좋아요 일일 건수.
3. **수익화 / 안정성**: 결제 이벤트 로그 건수(`log_purchase`), 오류 로그 건수(`log_error`) 및 **10분 내 동일 오류 5건 급증 즉시 경보**(`ops/errors-*`).
4. **어뷰징 모니터링**: 신규 `flags` 건수, `high` 심각도 건수, `shops.hidden = true` 소프트 격리 계정 수 (오탐 시 콘솔에서 `hidden: false` 로 즉시 복구).

---

## 7. 계정 삭제 · 데이터 내보내기 흐름 (Apple 5.1.1(v) · Google Play 대응)

### 7.1 인앱 계정 삭제 (`deleteAccount` Callable Function)
1. **앱 UI**: `[설정] → [계정 관리] → [계정 탈퇴]` → 삭제 대상·복구 불가 안내 + 2단계 확인(최근 5분 이내 Google/Apple 재인증 요구).
2. **서버 처리 (`deleteAccount`, `asia-northeast3`)**:
   - 호출자 `context.auth.uid` 검증.
   - Apple 로그인 사용자는 Apple REST `auth/revoke` 로 Refresh/Access Token 폐기 (Apple Guideline 5.1.1(v) 필수).
   - Firestore 일괄 삭제: `users/{uid}`, `users/{uid}/saves/*`, `users/{uid}/entitlements/*`, `shops/{uid}`, `shops/{uid}/likes/*`, `social_visits`(본인 작성분), `events/*/participants/{uid}`, `flags/{uid}`.
   - Firebase Auth 계정 삭제: `admin.auth().deleteUser(uid)`.
   - 비식별 감사 로그(해시된 삭제 시각·사유만, PII 0)만 `ops/deletions` 에 30일 보관 후 자동 파기.
3. **클라이언트 정리**: `localStorage` (`cheesecat.auth.v1`, 세이브 키) 초기화 후 타이틀 화면으로 이동.
4. **웹 삭제 요청 경로**: 앱을 삭제해 재진입이 어려운 이용자를 위해 [`docs/privacy-account-deletion-draft.md`](./privacy-account-deletion-draft.md) 에 정의된 웹 안내 페이지 및 이메일 접수로 7일 이내 동일 파기 절차 수행.

### 7.2 데이터 내보내기 (`exportUserData` Callable Function)
1. **앱 UI**: `[설정] → [계정 관리] → [내 데이터 내려받기]`.
2. **반환 범위 (JSON)**: 본인 `users/{uid}`(메타·세이브·요약), `shops/{uid}`(공개 프로필), `events/*/participants/{uid}`(이벤트 참여 이력). 타인 UID·내부 어뷰징 점수(`flags/{uid}`)·운영 집계(`ops/*`)는 제외.
3. **전달**: Capacitor `Filesystem` + `Share` 시트(또는 웹 JSON 파일 다운로드)로 즉시 저장.

---

## 8. 사람 제공 필요 값 목록 (블로커 · 가짜 값 입력 금지)

| 구분 | 필요한 실제 값 | 넣을 위치 / 보관 방식 |
| --- | --- | --- |
| Firebase 기본 | 프로젝트 ID, 서울(`asia-northeast3`) Firestore/Auth 활성화, Web `apiKey` | `www/firebase-config.json` (운영자 배포 시 주입) |
| 네이티브 앱 설정 | `google-services.json` (Android), `GoogleService-Info.plist` (iOS) | **커밋 금지** — GitHub Actions Secrets 로만 주입 |
| Google 로그인 | Android Play App Signing `SHA-1`/`SHA-256`, Google OAuth `webClientId` / `iOSClientId` | Firebase Console + Capacitor SocialLogin 설정 |
| Apple 로그인 | Apple Developer `Sign in with Apple` Capability, Service ID, 토큰 폐기용 `.p8` Key ID/Team ID | Xcode Entitlements + Functions Secret Manager (**커밋 금지**) |
| 운영 알림 | Slack 또는 Discord 수신 웹훅 URL (`ALERT_WEBHOOK_URL`) | Firebase Functions 환경 변수 / Secret Manager (**커밋 금지**) |
| 정책 / 스토어 | 개인정보처리방침 HTTPS URL, 계정 삭제 안내 HTTPS URL, 공식 지원 이메일 | Play Console / App Store Connect / 앱 설정 화면 |

---

## 9. 오프라인 스키마 자동 검증

본 스펙의 필드·타입·상한(오프라인 8시간 상한, 행동력 0..30, 재화 델타, 1분 오븐 러시 상한, 중복 보상 수령, 시간 조작 감지)은 [`tools/firebase_schema_test.mjs`](../tools/firebase_schema_test.mjs) 로 외부 네트워크·실제 Firebase 키 없이 오프라인 검증할 수 있습니다.

```bash
node --test tools/firebase_schema_test.mjs
```
