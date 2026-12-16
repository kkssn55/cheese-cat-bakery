# M1 병합 순서와 검증 기록

대상 앱 `com.studioashbell.cheesecatbakery`

2026-12-16 운영 승인 기준. 출발점은 `main`의 `c9c56c2`다. #101과 #105부터 #129까지 26개를 순서대로 반영한다. #125 이후는 최신 요청 순서인 #125 → #126 → #127 → #128 → #129를 따른다. 각 PR의 원래 대상과 실제 병합 대상인 `main`을 구분했다.

## 병합 확인

| 묶음 | 순서 | main CI | Android | iOS | APK / AAB 바이트 |
|---|---|---|---|---|---|
| 1 | #101 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49789425452) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49789425223) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49789425196) | 38332718 / 33516706 |
| 2 | #105 → #106 → #107 → #108 → #109 → #110 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49801282139) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49801282182) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49801282263) | 38120245 / 33309992 |
| 3 | #111 → #112 → #113 → #114 → #115 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49803548181) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49803548203) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49803548532) | 41038517 / 36210366 |
| 4 | #116 → #117 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805669244) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805669325) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805669263) | 42075577 / 37248233 |
| 5 | #118 → #119 → #120 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49808299164) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49808299358) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49808299046) | 42083074 / 37255039 |
| 6 | #121 → #122 → #123 → #124 → #125 | 대기 | 대기 | 대기 | 미확인 |
| 7 | #126 → #127 → #128 → #129 | 대기 | 대기 | 대기 | 미확인 |

테스트 빌드는 각 묶음의 마지막 merge commit으로 확인한다. 같은 브랜치에서 연속 실행하면 이전 빌드는 GitHub Actions의 동시 실행 설정으로 취소될 수 있다. Android 수치는 산출물 ZIP 안의 디버그 APK와 릴리스 AAB 파일 크기다. 기기에 설치한 뒤의 용량과 다르다. TestFlight 업로드 성공은 기기 QA 통과를 뜻하지 않는다. 심사 제출과 공개 배포는 이 작업에서 제외한다.

| PR | 변경 | 원래 대상 | 검사한 헤드 | 검사 | 병합 커밋 또는 대기 사유 |
|---|---|---|---|---|---|
| [#101](https://github.com/kkssn55/cheese-cat-bakery/pull/101) | 마을 재배치: 녹색 구체 나무 제거 · 중심+군집 · 곡선 길 · | main | `01bf3b6` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49641448854) | [13b07f5](https://github.com/kkssn55/cheese-cat-bakery/commit/13b07f5438dd93edcca35795f826f32f56fc35e9) |
| [#105](https://github.com/kkssn55/cheese-cat-bakery/pull/105) | 마을 진입/복귀 동선: 구도 기억 · 문/메뉴 진입 · 뒤로 가기 | #101 | `a7220a4` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49647169817) | [c6a70d5](https://github.com/kkssn55/cheese-cat-bakery/commit/c6a70d5e99e9941b51a7106c945473a31a3e92d0) |
| [#106](https://github.com/kkssn55/cheese-cat-bakery/pull/106) | 라이벌 엔딩 뒤 이웃 마롱: 가판이 늘 서고 마롱이 마을을 산책 | #105 | `6e7ce35` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49652652861) | [8fa2cc8](https://github.com/kkssn55/cheese-cat-bakery/commit/8fa2cc83b93d9ad509c1e37523688b87d990db53) |
| [#107](https://github.com/kkssn55/cheese-cat-bakery/pull/107) | 꾸미기 회귀 점검: 꾸미는 중 레벨 업으로 마을이 다시 세워지면  | #106 | `e7a6428` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49660361802) | [204b93f](https://github.com/kkssn55/cheese-cat-bakery/commit/204b93f67b97e7a53693aaa59d97217dfcfda1c8) |
| [#108](https://github.com/kkssn55/cheese-cat-bakery/pull/108) | '사고 놓기' 토스트를 '사서 마을에 놓았어요'로 (보관함 문구는 | #107 | `bacbd05` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49680167670) | [7c979e8](https://github.com/kkssn55/cheese-cat-bakery/commit/7c979e84b73f532e774bf89864e1aa17d4fc614e) |
| [#109](https://github.com/kkssn55/cheese-cat-bakery/pull/109) | cat3d: 걷는 쪽 = 보는 쪽 · 잠긴 땅 안개 너머 미리보기 | #108 | `b932076` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49799184512) | [7ae86dd](https://github.com/kkssn55/cheese-cat-bakery/commit/7ae86dd638cd89d86c47d5c4c906c924b42a5264) |
| [#110](https://github.com/kkssn55/cheese-cat-bakery/pull/110) | 마을 잠긴 땅 · 공원 빈 잔디 풍성도 | #109 | `c5df81c` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49688444014) | [71e5950](https://github.com/kkssn55/cheese-cat-bakery/commit/71e5950a2ce175cc7ee3d0f52a353dcc203705e2) |
| [#111](https://github.com/kkssn55/cheese-cat-bakery/pull/111) | Hyper3D 마을 건물 20종 | #110 | `b34f6c4` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49699442756) | [c8cc549](https://github.com/kkssn55/cheese-cat-bakery/commit/c8cc5494a76f0a846e11e2045baa9a455afce599) |
| [#112](https://github.com/kkssn55/cheese-cat-bakery/pull/112) | Hyper3D 상점 카탈로그 26종 | #111 | `dca82c8` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49703908504) | [a02661c](https://github.com/kkssn55/cheese-cat-bakery/commit/a02661c94460dd097205dc1d23e3f0d04ab55b01) |
| [#113](https://github.com/kkssn55/cheese-cat-bakery/pull/113) | 2D 세움 그림(정자 · 회전목마 · 분수) 위 장식 놓기 막기 | #112 | `437ccfb` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49710141082) | [de5e9bb](https://github.com/kkssn55/cheese-cat-bakery/commit/de5e9bb6d48b3b062c77d37c683d1fe2eff6d62e) |
| [#114](https://github.com/kkssn55/cheese-cat-bakery/pull/114) | 라이벌 2회차 '마롱의 리턴 매치' | #113 | `b3e29fb` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49710243557) | [a40ea05](https://github.com/kkssn55/cheese-cat-bakery/commit/a40ea05f3b16e16feb8ae93f6595a08237030772) |
| [#115](https://github.com/kkssn55/cheese-cat-bakery/pull/115) | 마을 배치: 소품·꽃 군집 · 같은 종류 화면당 3회 · 크기 위 | #114 | `4b129d4` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49721295141) | [51982e9](https://github.com/kkssn55/cheese-cat-bakery/commit/51982e9b1aada0ac3e2c671ecb6ef2c901051048) |
| [#116](https://github.com/kkssn55/cheese-cat-bakery/pull/116) | GPT 손그림 에셋 8장 반영 + 새 정직원 고양이 크림 | #115 | `6f9c487` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49799305002) | [4d02fd3](https://github.com/kkssn55/cheese-cat-bakery/commit/4d02fd3a8dc75f64c121e2fdeee85013a19f6c39) |
| [#117](https://github.com/kkssn55/cheese-cat-bakery/pull/117) | 로고 CI 3종 반영: 세로형 타이틀 · 가로형 헤더 · 엠블럼  | #116 | `5fae93a` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49727689012) | [ccab990](https://github.com/kkssn55/cheese-cat-bakery/commit/ccab9901adec5350048d57bcc67e575a59c989ea) |
| [#118](https://github.com/kkssn55/cheese-cat-bakery/pull/118) | 라이벌 대결을 7일 뒤 자동 종료하고 엔딩 카드를 앨범에 보존 | #117 | `6502c58` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49734565764) | [3bc0a06](https://github.com/kkssn55/cheese-cat-bakery/commit/3bc0a0635de87f84c5c7eec0e2e4ea711d58f197) |
| [#119](https://github.com/kkssn55/cheese-cat-bakery/pull/119) | 고양이 카드로 첫 유입을 기록하고 이름 짓기부터 첫 꾸미기와 공유 | #118 | `85196a0` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49741786248) | [afa6f1d](https://github.com/kkssn55/cheese-cat-bakery/commit/afa6f1dbcd5e80ee8d7645b08f275c51a2d95049) |
| [#120](https://github.com/kkssn55/cheese-cat-bakery/pull/120) | 타이틀 간판의 발바닥 아래에 한글 CI만 표시 | #119 | `6535711` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49745703871) | [39e9101](https://github.com/kkssn55/cheese-cat-bakery/commit/39e9101c4e05f8e972139e6abb2c3fe5739b3eb1) |
| [#121](https://github.com/kkssn55/cheese-cat-bakery/pull/121) | GPT 에셋 2차: 크리스마스 타이틀 · 손그림 알바생 · 디저트 | #117 | `04b15de` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805795481) | [bc7fa29](https://github.com/kkssn55/cheese-cat-bakery/commit/bc7fa296caf8184194b51294ddcd0ab4a0554fab) |
| [#122](https://github.com/kkssn55/cheese-cat-bakery/pull/122) | 모바일 메뉴·터치·사진 모드 QA 13건 수정 및 회귀 검사 추가 | #121 | `efdaf16` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49814156164) | 검증 트리 유지 · 새 기준 CI |
| [#123](https://github.com/kkssn55/cheese-cat-bakery/pull/123) | GPT 에셋 3차: 새 손님 6 · 치즈 포즈 · 재료 · 메뉴  | #121 | `b41929c` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805822221) | 울타리 선택 대기 재검증 |
| [#124](https://github.com/kkssn55/cheese-cat-bakery/pull/124) | GPT 에셋 4차: 계절 타이틀 12달 · 마롱 · 오븐 러시 · | #123 | `e1c0e53` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805859475) | 대기 |
| [#125](https://github.com/kkssn55/cheese-cat-bakery/pull/125) | 이야기 앨범: GPT 4–29차 장면 104 · 카드 40 · 스 | #124 | `864f825` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805891786) | 울타리 선택 대기 재검증 |
| [#126](https://github.com/kkssn55/cheese-cat-bakery/pull/126) | 나만의 고양이 만들기 + 자랑 공유 카드 (전용 UI 그림 레이아 | main | `cde217a` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49806500626) | 대기 |
| [#127](https://github.com/kkssn55/cheese-cat-bakery/pull/127) | 이웃 마롱이 베이커리 손님으로 온다 | #125 | `0631e7e` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805954395) | 대기 |
| [#128](https://github.com/kkssn55/cheese-cat-bakery/pull/128) | 가게 배경을 GPT 2차 빵집 실내 그림으로 | #127 | `4c9abd9` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49807470580) | 대기 |
| [#129](https://github.com/kkssn55/cheese-cat-bakery/pull/129) | 얼굴 있는 빵 제외: 진열대 빵 6종 · 얼굴 디저트 스티커 10 | #128 | `98979da` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49788373038) | 대기 |


## 대상 PR에 먼저 합치는 보완 PR

각 보완 PR은 해당 번호의 소스 브랜치로만 병합한다. main의 이력은 위 순서를 따른다. 공유 브랜치의 이력을 다시 쓰지 않는다.

| 보완 | 대상 | 변경 | 보완 병합 커밋 |
|---|---|---|---|
| [#130](https://github.com/kkssn55/cheese-cat-bakery/pull/130) | [#109](https://github.com/kkssn55/cheese-cat-bakery/pull/109) | 안전 영역과 조작 크기 | [b932076](https://github.com/kkssn55/cheese-cat-bakery/commit/b932076c21471b0b6b7158540f2b4d47c3df9f03) |
| [#131](https://github.com/kkssn55/cheese-cat-bakery/pull/131) | [#116](https://github.com/kkssn55/cheese-cat-bakery/pull/116) | 계절 타이틀 안전 영역 | [6f9c487](https://github.com/kkssn55/cheese-cat-bakery/commit/6f9c4875b508ed59a1baa4a47440213d8b714bf4) |
| [#132](https://github.com/kkssn55/cheese-cat-bakery/pull/132) | [#121](https://github.com/kkssn55/cheese-cat-bakery/pull/121) | 계절 배경과 한글 CI | [04b15de](https://github.com/kkssn55/cheese-cat-bakery/commit/04b15de1159548d8dd84b7eaf87fff3aa1c9e817) |
| [#133](https://github.com/kkssn55/cheese-cat-bakery/pull/133) | [#123](https://github.com/kkssn55/cheese-cat-bakery/pull/123) | 앨범 및 기존 검사 보존 | [b41929c](https://github.com/kkssn55/cheese-cat-bakery/commit/b41929c71927b473deca65d6a89278352b4b5c52) |
| [#134](https://github.com/kkssn55/cheese-cat-bakery/pull/134) | [#124](https://github.com/kkssn55/cheese-cat-bakery/pull/124) | 기존 검사와 에셋 통합 | [e1c0e53](https://github.com/kkssn55/cheese-cat-bakery/commit/e1c0e53c996034bbb0d8eab4f21dc0788daaeca8) |
| [#135](https://github.com/kkssn55/cheese-cat-bakery/pull/135) | [#125](https://github.com/kkssn55/cheese-cat-bakery/pull/125) | 앨범 지연 로딩 | [864f825](https://github.com/kkssn55/cheese-cat-bakery/commit/864f825994acb77f8d0790b98705d60de1af78a5) |
| [#136](https://github.com/kkssn55/cheese-cat-bakery/pull/136) | [#126](https://github.com/kkssn55/cheese-cat-bakery/pull/126) | 내 고양이, 알림과 공유 문구 | [cde217a](https://github.com/kkssn55/cheese-cat-bakery/commit/cde217a4d767b7e965b899b55bbb32e3871017f3) |
| [#137](https://github.com/kkssn55/cheese-cat-bakery/pull/137) | [#127](https://github.com/kkssn55/cheese-cat-bakery/pull/127) | 마롱과 내 고양이 | [0631e7e](https://github.com/kkssn55/cheese-cat-bakery/commit/0631e7e48bbb3f67cf4c2daf0e19f9bdf6ad8ec1) |
| [#138](https://github.com/kkssn55/cheese-cat-bakery/pull/138) | [#128](https://github.com/kkssn55/cheese-cat-bakery/pull/128) | 배경, 검증 실행기와 재진입 줌 | [4c9abd9](https://github.com/kkssn55/cheese-cat-bakery/commit/4c9abd97fdfc13034360d990041f37b787a765de) |

## 충돌과 보존 조건

- #101~#120 구간은 순차 합산한 트리와 각 PR의 검사 트리가 같은지 확인한다. 먼저 열린 PR의 원래 브랜치에 다음 PR을 병합하면 변경이 main에 도달하지 않으므로 대상부터 전환한다.
- #121·#123·#124의 `www/js/ui/intro.js`에서 기본 간판과 계절 배경의 좌표를 분리한다. 기본 그림은 발바닥 아래 한글 CI, 계절 그림은 왼쪽 위 안전 영역에 한글 CI를 놓는다. 로딩 CI는 유지한다.
- #122에서 시작 버튼과 로고의 안전 영역을 독립 검사하고 추가 치즈·엠블럼·애니메이션이 다시 나오면 실패시킨다.
- #125의 앨범 지연 로딩, #126의 내 고양이, #127의 마롱, #128의 배경과 #129의 얼굴 없는 빵을 보존한다. `package.json`의 통합 실행기와 `tools/run_tests.mjs`에 온보딩, 에셋, 앨범, 마롱, 내 고양이 단위·브라우저 검사를 함께 둔다.
- #126의 `www/js/game/art.js`는 크림의 표정과 내 고양이 파츠를 둘 다 읽는다. `www/js/ui/ui.js`는 삭제된 꾸미기 상점 모듈을 다시 가져오지 않는다. 동일 파일명 이미지의 내용은 Git 객체로 대조한다.
- 충돌은 분리된 로컬 작업 트리에서 먼저 재적용한다. 공유 브랜치는 강제로 덮어쓰지 않는다. 최신 main과 결과가 맞는지 확인한 뒤 PR 헤드에 통합하고 해당 SHA의 검사를 다시 받는다.

## 보류 기록

- #109 원본 `d8c18c8`의 main 병합은 안전 영역 미달로 자동 승인에서 거절됐다. #130에서 실제 레이아웃과 검사를 보완했다. [원래 헤드 검수](qa-gate.md)의 16건이 사라졌고 안전 영역과 최소 44 CSS px를 확인했다.
- #130을 #109 소스 브랜치에 적용하는 요청도 소유 브랜치 변경 승인이 필요해 한 차례 거절됐다. 별도 승인 뒤 #130 → #109 `b932076`, #131 → #116 `6f9c487`로 반영했다. #130 마을 캡처는 시각 검수 불합격 목록에 남겼다.
- #116과 #117을 단순 합산했을 때 계절 타이틀에서 안전 영역 이탈을 발견했다. #131을 포함한 `86f0952`와 `c8a9818` 트리에서 각각 가로 9개 조건을 다시 검사해 통과했다.
- #126 통합 예행연습에서 기존 사용자 노출 태그를 기대하는 테스트 한 건을 발견했다. 확정된 해시태그 아홉 개 전체와 순서를 검증한다.
- #132 첫 실행과 #138 첫 실행에서 마을 재진입 줌 1.597 → 1.433이 관측됐다. 차이가 0.2에 미달해 보류했다. #132는 실패 작업 재검사에 통과했다. #138 `c3480ac`에서 첫 두 프레임을 보존하고, 로딩 해제 후 첫 렌더의 줌 1.9와 서로 다른 두 프레임의 정지까지 검사한다. 허용 오차는 유지했다.
- #122에서 울타리 선택 대기 10초를 초과했다. 동일 헤드 `60d0a8b`에서 실패 작업을 재검사해 세 작업이 통과했다. 재현 방지를 위해 즉시 탭 검사를 유지한다.
- #126은 #136 반영 뒤에도 이전 충돌 상태가 남았다. #125를 기준으로 갱신한 `cde217a`의 두 부모와 트리 `18405b7`을 확인했다.
- #120 main의 `town_edit_e2e`에서 첫 우체통 선택 대기가 10초를 넘었다. 같은 트리의 원본 검사 20개를 로컬에서 통과했고, 실패 작업만 재실행해 [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49808299164)가 통과했다.
- #121을 반영한 뒤 GitHub가 #122를 충돌로 표시했다. 로컬 양방향 merge-tree가 기존 검증 트리 `7b58ec2`와 일치했다. #122 소유 브랜치에 #121 main을 반영한 `efdaf16`의 부모와 트리 일치를 확인했다.
- #123과 #125의 첫 CI에서 `town_edit_e2e.mjs`의 두 번째 배치 뒤 흰 울타리 선택 대기가 10초를 넘었다. 실패 작업과 재검증을 추적하며 조건·제한 시간을 유지한다.

화면과 상호작용의 판정은 [QA 게이트](qa-gate.md)에 기록한다.
