# M1 병합 순서와 검증 기록

대상 앱 `com.studioashbell.cheesecatbakery`

2026-12-16 운영 승인 기준. 출발점은 `main`의 `c9c56c2`다. #101과 #105부터 #129까지 26개를 순서대로 반영한다. #125 이후는 최신 요청 순서인 #125 → #126 → #127 → #128 → #129를 따른다. 각 PR의 원래 대상과 실제 병합 대상인 `main`을 구분했다.

## 병합 확인

| 묶음 | 순서 | main CI | Android | iOS | APK / AAB 바이트 |
|---|---|---|---|---|---|
| 1 | #101 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49789425452) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49789425223) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49789425196) | 38332718 / 33516706 |
| 2 | #105 → #106 → #107 → #108 → #109 → #110 | 대기 | 대기 | 대기 | 미확인 |
| 3 | #111 → #112 → #113 → #114 → #115 | 대기 | 대기 | 대기 | 미확인 |
| 4 | #116 → #117 | 대기 | 대기 | 대기 | 미확인 |
| 5 | #118 → #119 → #120 | 대기 | 대기 | 대기 | 미확인 |
| 6 | #121 → #122 → #123 → #124 | 대기 | 대기 | 대기 | 미확인 |
| 7 | #125 → #126 → #127 → #128 → #129 | 대기 | 대기 | 대기 | 미확인 |

테스트 빌드는 각 묶음의 마지막 merge commit으로 확인한다. 같은 브랜치에서 연속 실행하면 이전 빌드는 GitHub Actions의 동시 실행 설정으로 취소될 수 있다. Android 수치는 산출물 ZIP 안의 디버그 APK와 릴리스 AAB 파일 크기다. 기기에 설치한 뒤의 용량과 다르다. TestFlight 업로드 성공은 기기 QA 통과를 뜻하지 않는다. 심사 제출과 공개 배포는 이 작업에서 제외한다.

| PR | 변경 | 원래 대상 | 검사한 헤드 | 검사 | 병합 커밋 또는 대기 사유 |
|---|---|---|---|---|---|
| [#101](https://github.com/kkssn55/cheese-cat-bakery/pull/101) | 마을 재배치: 녹색 구체 나무 제거 · 중심+군집 · 곡선 길 · | main | `01bf3b6` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49641448854) | [13b07f5](https://github.com/kkssn55/cheese-cat-bakery/commit/13b07f5438dd93edcca35795f826f32f56fc35e9) |
| [#105](https://github.com/kkssn55/cheese-cat-bakery/pull/105) | 마을 진입/복귀 동선: 구도 기억 · 문/메뉴 진입 · 뒤로 가기 | #101 | `a7220a4` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49647169817) | [c6a70d5](https://github.com/kkssn55/cheese-cat-bakery/commit/c6a70d5e99e9941b51a7106c945473a31a3e92d0) |
| [#106](https://github.com/kkssn55/cheese-cat-bakery/pull/106) | 라이벌 엔딩 뒤 이웃 마롱: 가판이 늘 서고 마롱이 마을을 산책 | #105 | `6e7ce35` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49652652861) | [8fa2cc8](https://github.com/kkssn55/cheese-cat-bakery/commit/8fa2cc83b93d9ad509c1e37523688b87d990db53) |
| [#107](https://github.com/kkssn55/cheese-cat-bakery/pull/107) | 꾸미기 회귀 점검: 꾸미는 중 레벨 업으로 마을이 다시 세워지면  | #106 | `e7a6428` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49660361802) | [204b93f](https://github.com/kkssn55/cheese-cat-bakery/commit/204b93f67b97e7a53693aaa59d97217dfcfda1c8) |
| [#108](https://github.com/kkssn55/cheese-cat-bakery/pull/108) | '사고 놓기' 토스트를 '사서 마을에 놓았어요'로 (보관함 문구는 | #107 | `bacbd05` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49680167670) | [7c979e8](https://github.com/kkssn55/cheese-cat-bakery/commit/7c979e84b73f532e774bf89864e1aa17d4fc614e) |
| [#109](https://github.com/kkssn55/cheese-cat-bakery/pull/109) | cat3d: 걷는 쪽 = 보는 쪽 · 잠긴 땅 안개 너머 미리보기 | #108 | `d8c18c8` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49683344524) | [7ae86dd](https://github.com/kkssn55/cheese-cat-bakery/commit/7ae86dd638cd89d86c47d5c4c906c924b42a5264) (#130 모바일 안전선 · 44px 터치 포함) |
| [#110](https://github.com/kkssn55/cheese-cat-bakery/pull/110) | 마을 잠긴 땅 · 공원 빈 잔디 풍성도 | #109 | `c5df81c` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49688444014) | 대기 |
| [#111](https://github.com/kkssn55/cheese-cat-bakery/pull/111) | Hyper3D 마을 건물 20종 | #110 | `b34f6c4` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49699442756) | 대기 |
| [#112](https://github.com/kkssn55/cheese-cat-bakery/pull/112) | Hyper3D 상점 카탈로그 26종 | #111 | `dca82c8` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49703908504) | 대기 |
| [#113](https://github.com/kkssn55/cheese-cat-bakery/pull/113) | 2D 세움 그림(정자 · 회전목마 · 분수) 위 장식 놓기 막기 | #112 | `437ccfb` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49710141082) | 대기 |
| [#114](https://github.com/kkssn55/cheese-cat-bakery/pull/114) | 라이벌 2회차 '마롱의 리턴 매치' | #113 | `b3e29fb` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49710243557) | 대기 |
| [#115](https://github.com/kkssn55/cheese-cat-bakery/pull/115) | 마을 배치: 소품·꽃 군집 · 같은 종류 화면당 3회 · 크기 위 | #114 | `4b129d4` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49721295141) | 대기 |
| [#116](https://github.com/kkssn55/cheese-cat-bakery/pull/116) | GPT 손그림 에셋 8장 반영 + 새 정직원 고양이 크림 | #115 | `3337aa0` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49726084119) | 대기 |
| [#117](https://github.com/kkssn55/cheese-cat-bakery/pull/117) | 로고 CI 3종 반영: 세로형 타이틀 · 가로형 헤더 · 엠블럼  | #116 | `5fae93a` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49727689012) | 대기 |
| [#118](https://github.com/kkssn55/cheese-cat-bakery/pull/118) | 라이벌 대결을 7일 뒤 자동 종료하고 엔딩 카드를 앨범에 보존 | #117 | `6502c58` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49734565764) | 대기 |
| [#119](https://github.com/kkssn55/cheese-cat-bakery/pull/119) | 고양이 카드로 첫 유입을 기록하고 이름 짓기부터 첫 꾸미기와 공유 | #118 | `85196a0` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49741786248) | 대기 |
| [#120](https://github.com/kkssn55/cheese-cat-bakery/pull/120) | 타이틀 간판의 발바닥 아래에 한글 CI만 표시 | #119 | `6535711` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49745703871) | 대기 |
| [#121](https://github.com/kkssn55/cheese-cat-bakery/pull/121) | GPT 에셋 2차: 크리스마스 타이틀 · 손그림 알바생 · 디저트 | #117 | `517780d` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49750686476) | 대기 |
| [#122](https://github.com/kkssn55/cheese-cat-bakery/pull/122) | 모바일 메뉴·터치·사진 모드 QA 13건 수정 및 회귀 검사 추가 | #121 | `242bb51` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49752225308) | 대기 |
| [#123](https://github.com/kkssn55/cheese-cat-bakery/pull/123) | GPT 에셋 3차: 새 손님 6 · 치즈 포즈 · 재료 · 메뉴  | #121 | `ef108ca` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49753661939) | 대기 |
| [#124](https://github.com/kkssn55/cheese-cat-bakery/pull/124) | GPT 에셋 4차: 계절 타이틀 12달 · 마롱 · 오븐 러시 · | #123 | `3f4f9f8` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49755091273) | 대기 |
| [#125](https://github.com/kkssn55/cheese-cat-bakery/pull/125) | 이야기 앨범: GPT 4–29차 장면 104 · 카드 40 · 스 | #124 | `a1a967f` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49780874852) | 대기 |
| [#126](https://github.com/kkssn55/cheese-cat-bakery/pull/126) | 나만의 고양이 만들기 + 자랑 공유 카드 (전용 UI 그림 레이아 | main | `30940aa` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49778561214) | 대기 |
| [#127](https://github.com/kkssn55/cheese-cat-bakery/pull/127) | 이웃 마롱이 베이커리 손님으로 온다 | #125 | `927f021` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49781771818) | 대기 |
| [#128](https://github.com/kkssn55/cheese-cat-bakery/pull/128) | 가게 배경을 GPT 2차 빵집 실내 그림으로 | #127 | `ffd6dd9` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49781781665) | 대기 |
| [#129](https://github.com/kkssn55/cheese-cat-bakery/pull/129) | 얼굴 있는 빵 제외: 진열대 빵 6종 · 얼굴 디저트 스티커 10 | #128 | `98979da` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49788373038) | 대기 |

## 충돌과 보존 조건

- #101~#120 구간은 순차 합산한 트리와 각 PR의 검사 트리가 같은지 확인한다. 먼저 열린 PR의 원래 브랜치에 다음 PR을 병합하면 변경이 main에 도달하지 않으므로 대상부터 전환한다.
- #121·#123·#124의 `www/js/ui/intro.js`에서 기본 간판과 계절 배경의 좌표를 분리한다. 기본 그림은 발바닥 아래 한글 CI, 계절 그림은 왼쪽 위 안전 영역에 한글 CI를 놓는다. 로딩 CI는 유지한다.
- #122에서 시작 버튼과 로고의 안전 영역을 독립 검사하고 추가 치즈·엠블럼·애니메이션이 다시 나오면 실패시킨다.
- #125의 앨범 지연 로딩, #126의 내 고양이, #127의 마롱, #128의 배경과 #129의 얼굴 없는 빵을 보존한다. `package.json`의 통합 실행기와 `tools/run_tests.mjs`에 온보딩, 에셋, 앨범, 마롱, 내 고양이 단위·브라우저 검사를 함께 둔다.
- #126의 `www/js/game/art.js`는 크림의 표정과 내 고양이 파츠를 둘 다 읽는다. `www/js/ui/ui.js`는 삭제된 꾸미기 상점 모듈을 다시 가져오지 않는다. 동일 파일명 이미지의 내용은 Git 객체로 대조한다.
- 충돌은 분리된 로컬 작업 트리에서 먼저 재적용한다. 공유 브랜치는 강제로 덮어쓰지 않는다. 최신 main과 결과가 맞는지 확인한 뒤 PR 헤드에 통합하고 해당 SHA의 검사를 다시 받는다.

## 보류 기록

- #109 최초 `d8c18c8` 병합은 안전 영역 수정과 재검증 증거가 없어 자동 승인 검토에서 거절됐다. 그 상태로는 병합하지 않는다.

화면과 상호작용의 판정은 [QA 게이트](qa-gate.md)에 기록한다.
