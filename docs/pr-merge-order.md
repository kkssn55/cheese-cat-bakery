# M1 병합 순서와 검증 기록

대상 앱 `com.studioashbell.cheesecatbakery`

운영 승인 범위의 출발점은 `main`의 `c9c56c2`다. #101과 #105부터 #129까지의 26개, 도중에 통과한 #140·#141을 모두 merge commit으로 반영했다. 후속 작업은 통과한 변경부터 적용한다. 각 PR의 원래 대상과 실제 병합 대상인 `main`을 구분했다.

## 병합 확인

| 묶음 | 순서 | main CI | Android | iOS | APK / AAB 바이트 |
|---|---|---|---|---|---|
| 1 | #101 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49789425452) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49789425223) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49789425196) | 38332718 / 33516706 |
| 2 | #105 → #106 → #107 → #108 → #109 → #110 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49801282139) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49801282182) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49801282263) | 38120245 / 33309992 |
| 3 | #111 → #112 → #113 → #114 → #115 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49803548181) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49803548203) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49803548532) | 41038517 / 36210366 |
| 4 | #116 → #117 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805669244) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805669325) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805669263) | 42075577 / 37248233 |
| 5 | #118 → #119 → #120 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49808299164) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49808299358) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49808299046) | 42083074 / 37255039 |
| 6 | #121 → #122 → #140 → #141 → #123 → #124 → #125 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49825929521) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49825929606) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49825929459) | 50868781 / 46048939 |
| 7 | #126 → #127 → #128 → #129 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49828875911) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49828875808) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49828875793) | 52802821 / 47981262 |
| 8 | #143 → #145 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49842429605) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49842429356) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49842429553) | 52809368 / 47987708 |
| 9 | #147 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49846264043) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49846263982) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49846263871) | 52809724 / 47988011 |
| 10 | #148 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49849568438) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49849568310) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49849568415) | 56643926 / 51822868 |
| 11 | #149 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49860165138) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49860164939) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49860165179) | 57094181 / 52271770 |
| 12 | #150 | [cancelled](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49869415853) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49869416051) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49869415807) | 57094725 / 52272200 |
| 13 | #139 | [cancelled](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49872079793) | 미대상 | 미대상 | 미대상 |
| 14 | #152 | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49873448410) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49873448353) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49873448416) | 57096421 / 52273749 |
| 15 | #155 | [취소](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49883142855) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49883142862) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49883142692) | 57096533 / 52273859 |
| 16 | #153 | [실패 · 20/21](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49885258558) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49885258585) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49885258778) | 57116356 / 52293709 |
| 17 | #156 | [취소](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49900400684) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49900400720) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49900400685) | 57116524 / 52293847 |
| 18 | #157 | [두 차례 실패 · 각 21/22](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49904853792) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49904853789) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49904853723) | 57117444 / 52294696 |
| 19 | #159 | [검사 기록](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49916699391) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49916699339) | [success](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49916699868) | 57117948 / 52295071 |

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
| [#122](https://github.com/kkssn55/cheese-cat-bakery/pull/122) | 모바일 메뉴·터치·사진 모드 QA 13건 수정 및 회귀 검사 추가 | #121 | `efdaf16` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49814156164) | [0150501](https://github.com/kkssn55/cheese-cat-bakery/commit/0150501975392604b64e96c2a1a371ce04bb0692) |
| [#140](https://github.com/kkssn55/cheese-cat-bakery/pull/140) | 교감: 귀에 꽂힌 리본·꽃핀이 귀와 함께 움직인다 | main | `9835394` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49810735451) | [fa670f2](https://github.com/kkssn55/cheese-cat-bakery/commit/fa670f2c22f6cf66725556dcda15df4827ee202c) |
| [#141](https://github.com/kkssn55/cheese-cat-bakery/pull/141) | 콜드 스타트: 타이틀 전에 고양이 GLB·3D 소품을 기다리지 않 | main | `36376ab` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49815651311) | [4691c5c](https://github.com/kkssn55/cheese-cat-bakery/commit/4691c5ce3b4857b88edaa68d03e56b64bc11ed3f) |
| [#123](https://github.com/kkssn55/cheese-cat-bakery/pull/123) | GPT 에셋 3차: 새 손님 6 · 치즈 포즈 · 재료 · 메뉴  | #121 | `f5094f3` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49821137163) | [497333e](https://github.com/kkssn55/cheese-cat-bakery/commit/497333e23a4c576c1b907fb14eb335eb1bde21a6) |
| [#124](https://github.com/kkssn55/cheese-cat-bakery/pull/124) | GPT 에셋 4차: 계절 타이틀 12달 · 마롱 · 오븐 러시 · | #123 | `e1c0e53` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805859475) | [49d9e99](https://github.com/kkssn55/cheese-cat-bakery/commit/49d9e997412bb440c9a091a03922b70b3350d3d9) |
| [#125](https://github.com/kkssn55/cheese-cat-bakery/pull/125) | 이야기 앨범: GPT 4–29차 장면 104 · 카드 40 · 스 | #124 | `cd81b02` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49823855561) | [72f9de8](https://github.com/kkssn55/cheese-cat-bakery/commit/72f9de8f4d05e0aa3864c4438832c869e1487d2b) |
| [#126](https://github.com/kkssn55/cheese-cat-bakery/pull/126) | 나만의 고양이 만들기 + 자랑 공유 카드 (전용 UI 그림 레이아 | main | `cde217a` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49806500626) | [b91c686](https://github.com/kkssn55/cheese-cat-bakery/commit/b91c686b88ae33c675ccc31554c25ee0e4466812) |
| [#127](https://github.com/kkssn55/cheese-cat-bakery/pull/127) | 이웃 마롱이 베이커리 손님으로 온다 | #125 | `0631e7e` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49805954395) | [0119361](https://github.com/kkssn55/cheese-cat-bakery/commit/0119361371fb08b6ceab2bee5e78255fbb03f3b8) |
| [#128](https://github.com/kkssn55/cheese-cat-bakery/pull/128) | 가게 배경을 GPT 2차 빵집 실내 그림으로 | #127 | `4c9abd9` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49807470580) | [48c4b1f](https://github.com/kkssn55/cheese-cat-bakery/commit/48c4b1fd80a480da53079c9078c88ff21cad4ea0) |
| [#129](https://github.com/kkssn55/cheese-cat-bakery/pull/129) | 얼굴 있는 빵 제외: 진열대 빵 6종 · 얼굴 디저트 스티커 10 | #128 | `98979da` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49788373038) | [61d8693](https://github.com/kkssn55/cheese-cat-bakery/commit/61d8693d63d94500f49c46cce6d8e2241ada0db8) |
| [#143](https://github.com/kkssn55/cheese-cat-bakery/pull/143) | 교감: 눈·귀·꼬리·볼터치 부위별 모션 | main | `5b979ce` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49837388263) | [9c9635a](https://github.com/kkssn55/cheese-cat-bakery/commit/9c9635a82cdae6345de7d282d7bf27096d1f1f0b) |
| [#145](https://github.com/kkssn55/cheese-cat-bakery/pull/145) | 오프라인 보상: 30분 미만은 창 없이 바로 지급 · 청결도 0  | main | `7cb1c7d` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49838399162) | [461a56c](https://github.com/kkssn55/cheese-cat-bakery/commit/461a56ce7afa5bd32ebf6875970f74c6d0f0bd79) |
| [#147](https://github.com/kkssn55/cheese-cat-bakery/pull/147) | 고양이 상세 창: 쓰다듬어 주세요 겹침 · 털색 줄 넘침 · Lv | main | `4a07281` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49843052527) | [3e4ba0d](https://github.com/kkssn55/cheese-cat-bakery/commit/3e4ba0da158a9de0601f1cd917022e1928f6bdde) |
| [#148](https://github.com/kkssn55/cheese-cat-bakery/pull/148) | 손그림 UI · 치즈의 오븐과 첫 화면 분리 · 마을 구역 로딩 | main | `10a3bc4` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49846805293) | [12ffb1a](https://github.com/kkssn55/cheese-cat-bakery/commit/12ffb1ad87cefb68cd655a8c39cafc1d86b85d8e) |
| [#149](https://github.com/kkssn55/cheese-cat-bakery/pull/149) | 살아 움직이는 타이틀·산책·배달 고양이와 마을 구역별 로딩 | main | `89ec4bb` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49857530404) | [7a42ca0](https://github.com/kkssn55/cheese-cat-bakery/commit/7a42ca0bf065d7e04af87ee491b8f274c6459da1) |
| [#150](https://github.com/kkssn55/cheese-cat-bakery/pull/150) | 가게 꾸미기 카드 잘림: 틀 비율 5열로 첫 줄이 통째로 보이게  | main | `ef0777b` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49866745146) | [626d4e2](https://github.com/kkssn55/cheese-cat-bakery/commit/626d4e2d249b2a5b7f0db89f965d27282335984f) |
| [#139](https://github.com/kkssn55/cheese-cat-bakery/pull/139) | M1 병합 기록 · #130 화면 불합격 목록과 성능 측정 | main | `45e6f90` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49869267553) | [62fa3fe](https://github.com/kkssn55/cheese-cat-bakery/commit/62fa3fe430d0ef41eea8cb743f1a61d85ff3cb1b) |
| [#152](https://github.com/kkssn55/cheese-cat-bakery/pull/152) | 마을 좌하단 잔디 경사와 정류장 정보 패널 · 회전·노치 회귀 | main | `6f30715` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49870235863) | [5640a09](https://github.com/kkssn55/cheese-cat-bakery/commit/5640a09a4406661a3fe96a64df8c8d6dbfc26398) |
| [#155](https://github.com/kkssn55/cheese-cat-bakery/pull/155) | 첫 목표 40골드와 즉시 화분 구매 | main | `a43dc62` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49880392767) | [d9f9df0](https://github.com/kkssn55/cheese-cat-bakery/commit/d9f9df0d836cf5dd5856ac4f665e46da16edb24d) |
| [#153](https://github.com/kkssn55/cheese-cat-bakery/pull/153) | 정류장 제목 여백과 가구·장식 이름 첫 줄, 건물 탭 대비 | main | `b648762` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49878222486/job/153718164322) | [172e082](https://github.com/kkssn55/cheese-cat-bakery/commit/172e082ffa933df5a911ff96e30dff3fdd038fdd) |
| [#156](https://github.com/kkssn55/cheese-cat-bakery/pull/156) | 건물 탭 글자와 분류 전환 시 창 유지 | main | `630e385` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49890666064/job/153773998386) | [79fe4f4](https://github.com/kkssn55/cheese-cat-bakery/commit/79fe4f4ced7faab4a274deac2065e7f47047a266) |
| [#157](https://github.com/kkssn55/cheese-cat-bakery/pull/157) | 세트 혜택 끝줄과 보행 전환 방향 | main | `62a6bf8` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49902024673/job/153791405344) | [966fe57](https://github.com/kkssn55/cheese-cat-bakery/commit/966fe57994a5507cc4bb71a6f42a08e796d2b96a) |
| [#159](https://github.com/kkssn55/cheese-cat-bakery/pull/159) | 꾸미기 탭·상품 유지, 화분과 분류 탭의 배경 및 병합 후 확인 규칙 | main | `7dca9e0` | [CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49914107974/job/153835016926) | [32749c1](https://github.com/kkssn55/cheese-cat-bakery/commit/32749c1a3d5e6c50a70adf3112ad94d8b457f0f7) |
| [#154](https://github.com/kkssn55/cheese-cat-bakery/pull/154) | 첫 3분 동선·재방문·공유와 화면 검수 | main | `b66891a` | [취소 작업 재검 22/22](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49917800255/job/153859730225) | [95f09f0](https://github.com/kkssn55/cheese-cat-bakery/commit/95f09f06604f5f8804386be544f918319d47f7bb) |

[#154 병합 직후 main](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49923645819/job/153868608675)은 저장소·문서 성공, 테스트·웹 번들은 취소 전에 21/22로 실패했다. [보행 124°·112° 오류](qa-gate.md#154-병합-후-재발과-보행-보정)를 먼저 복구하고 새 main 검사 후 #161 → #160 순서로 진행한다.

## 대상 PR에 먼저 합치는 보완 PR

각 보완 PR은 해당 번호의 소스 브랜치로만 병합한다. main의 이력은 위 순서를 따른다. 공유 브랜치의 이력을 다시 쓰지 않는다.

| 보완 | 대상 | 변경 | 보완 병합 커밋 |
|---|---|---|---|
| [#130](https://github.com/kkssn55/cheese-cat-bakery/pull/130) | [#109](https://github.com/kkssn55/cheese-cat-bakery/pull/109) | 안전 영역과 조작 크기 | [b932076](https://github.com/kkssn55/cheese-cat-bakery/commit/b932076c21471b0b6b7158540f2b4d47c3df9f03) |
| [#131](https://github.com/kkssn55/cheese-cat-bakery/pull/131) | [#116](https://github.com/kkssn55/cheese-cat-bakery/pull/116) | 계절 타이틀 안전 영역 | [6f9c487](https://github.com/kkssn55/cheese-cat-bakery/commit/6f9c4875b508ed59a1baa4a47440213d8b714bf4) |
| [#132](https://github.com/kkssn55/cheese-cat-bakery/pull/132) | [#121](https://github.com/kkssn55/cheese-cat-bakery/pull/121) | 계절 배경과 한글 CI | [04b15de](https://github.com/kkssn55/cheese-cat-bakery/commit/04b15de1159548d8dd84b7eaf87fff3aa1c9e817) |
| [#133](https://github.com/kkssn55/cheese-cat-bakery/pull/133) | [#123](https://github.com/kkssn55/cheese-cat-bakery/pull/123) | 앨범 및 기존 검사 보존 | [b41929c](https://github.com/kkssn55/cheese-cat-bakery/commit/b41929c71927b473deca65d6a89278352b4b5c52) |
| [#134](https://github.com/kkssn55/cheese-cat-bakery/pull/134) | [#124](https://github.com/kkssn55/cheese-cat-bakery/pull/124) | 기존 검사와 에셋 통합 | [e1c0e53](https://github.com/kkssn55/cheese-cat-bakery/commit/e1c0e53c996034bbb0d8eab4f21dc0788daaeca8) |
| [#135](https://github.com/kkssn55/cheese-cat-bakery/pull/135) | [#125](https://github.com/kkssn55/cheese-cat-bakery/pull/125) | 앨범 지연 로딩 | [cd81b02](https://github.com/kkssn55/cheese-cat-bakery/commit/cd81b020ee96408ae74887e3d3c7ba0a29227cc1) |
| [#136](https://github.com/kkssn55/cheese-cat-bakery/pull/136) | [#126](https://github.com/kkssn55/cheese-cat-bakery/pull/126) | 내 고양이, 알림과 공유 문구 | [cde217a](https://github.com/kkssn55/cheese-cat-bakery/commit/cde217a4d767b7e965b899b55bbb32e3871017f3) |
| [#137](https://github.com/kkssn55/cheese-cat-bakery/pull/137) | [#127](https://github.com/kkssn55/cheese-cat-bakery/pull/127) | 마롱과 내 고양이 | [0631e7e](https://github.com/kkssn55/cheese-cat-bakery/commit/0631e7e48bbb3f67cf4c2daf0e19f9bdf6ad8ec1) |
| [#138](https://github.com/kkssn55/cheese-cat-bakery/pull/138) | [#128](https://github.com/kkssn55/cheese-cat-bakery/pull/128) | 배경, 검증 실행기와 재진입 줌 | [4c9abd9](https://github.com/kkssn55/cheese-cat-bakery/commit/4c9abd97fdfc13034360d990041f37b787a765de) |
| [#142](https://github.com/kkssn55/cheese-cat-bakery/pull/142) | [#123](https://github.com/kkssn55/cheese-cat-bakery/pull/123) | 우체통 선택 우선 처리와 구역 청크 | [f5094f3](https://github.com/kkssn55/cheese-cat-bakery/commit/f5094f357f45239a7396a0350eb1cb5e285e22b0) |
| [#144](https://github.com/kkssn55/cheese-cat-bakery/pull/144) | [#143](https://github.com/kkssn55/cheese-cat-bakery/pull/143) | 교감 볼터치와 꼬리 위상 | [5b979ce](https://github.com/kkssn55/cheese-cat-bakery/commit/5b979cea60cbdb4a6b415725ea625a943d470d19) |
| [#146](https://github.com/kkssn55/cheese-cat-bakery/pull/146) | [#145](https://github.com/kkssn55/cheese-cat-bakery/pull/145) | 느린 프레임의 재입장 카메라 | [7cb1c7d](https://github.com/kkssn55/cheese-cat-bakery/commit/7cb1c7dbfe95bef97d6c3fed4734d82dc2ebe782) |
| [#151](https://github.com/kkssn55/cheese-cat-bakery/pull/151) | [#150](https://github.com/kkssn55/cheese-cat-bakery/pull/150) | 가구 가격 버튼 최소 44 CSS px와 보유 상태 | [ef0777b](https://github.com/kkssn55/cheese-cat-bakery/commit/ef0777b0914a676e455c21fcd47a0ad0fa90dd25) |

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
- #122 병합 직후와 #123·#125의 첫 검사에서 흰 울타리 선택이 10초를 넘었다. #142에서 선택한 장식의 디코딩을 잠긴 구역보다 먼저 실행했다. #123부터 #129까지 PR별 CI 통과 후 병합했다.
- #145의 첫 CI에서 마을 복귀 시 15초를 초과했다. #146은 카메라 이동 시간을 보행 시뮬레이션의 프레임 제한과 분리했다. #145 재검사 도중 취소가 발생해 같은 커밋의 취소 작업을 재실행했고 통과했다.
- #143을 먼저 병합했다. Android·iOS 빌드는 성공했고 #145 병합 시점에 #143의 main CI는 취소됐다. 같은 파일 트리에서 두 부모와 병합 결과를 대조한 뒤 묶음 마지막 커밋을 검증한다.
- #147의 첫 CI는 `tools/town_return_e2e.mjs` 57행에서 실패했다. #146 이전 카메라 코드였다. #145가 반영된 main과 통합한 뒤 교감 Lv.1·5와 기존 15초 제한을 함께 검사한다.
- #147의 복귀 시점과 마을 교감 재검사를 통과한 후 #148·#149를 차례로 합쳤다. #149는 양쪽 귀와 꼬리 세 마디를 추가했다. 보행 전환 직후의 자세는 [영상 검수](qa-gate.md)에 따로 기록한다.
- #150 카드 잘림 수정과 #151 가격 버튼 높이를 두 단계로 승인받았다. [#151 CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49863790491)가 통과해 #150에 합친 다음, `ef0777b`의 [검사 21개 및 단위 282개](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49866745146)가 통과했다. main `626d4e2`의 파일 트리 `62198bb`와 대조했다.
- #150의 Android 산출물과 TestFlight 업로드는 성공했다. 문서 PR #139가 main에 합쳐지며 진행 중이던 #150의 main 테스트가 취소됐다. 새 main은 `62fa3fe`다. `docs/` 133개 외 변경이 없고 #152와의 모의 병합 트리는 `59b11c4`다.
- #139 문서 변경의 PR 검사는 통과했다. 후속 #152가 반영돼 #139의 main CI는 취소됐다. #152는 지형·정류장 위치 승인 후 `5640a09`로 병합했다. [병합본 검사 21개와 단위 283개](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49873448410/job/153689951545)가 통과했고 Android 산출물과 TestFlight 서명·업로드 성공을 확인했다. 테스트 기기 설치는 미확인이다.

- #155의 첫 실행 화면 승인 후 [검사 21개와 단위 286개](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49880392767/job/153714092395)가 통과했다. #153의 탭 대비 재검사 중 먼저 병합하고 [첫 3분 동선](first-three-minutes.md)을 맞췄다. 구매 직후 3골드와 꾸미기 보상 수령 후 33골드를 구분한다.
- #153은 [최초 검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49874671513)에서 건물 글자 대비 3.80 대 1로 실패했다. 수정 뒤 브라우저 의존성 36.3MB 다운로드가 4분 41초 걸려 [15분 제한](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49878222486/job/153706457360)에 걸렸다. 검사 범위와 시간 제한을 유지해 동일 커밋의 취소 작업만 다시 실행했다. [재실행](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49878222486/job/153718164322) 결과 21개 검사와 단위 283개가 통과했고, 건물 대비는 최저 8.22 대 1이었다. #155가 반영된 main에 합친 파일 트리 `f75fa0e`가 예상과 일치한다. #155의 main 검사는 #153 병합으로 자동 취소됐다.
- [#153 병합본 검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49885258558/job/153731560981)에서 640×360 마을 트레이 ‘건물’ 선택 글자가 4.10 대 1로 미달했다. 전체 20/21, 단위 286/286이었다. [#156](https://github.com/kkssn55/cheese-cat-bakery/pull/156)에서 수정했다.
- #156의 [PR 검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49890666064/job/153773998386)는 21/21을 통과했다. [첫 main 검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49900400684/job/153785457538)는 640×360 트레이 15.15, 상점 15.03, 단위 286/286 통과 후 15분 제한에 취소됐다. 같은 작업을 [다시 실행](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49900400684/job/153796724226)하는 중에 #157이 병합됐고 이 실행도 취소됐다. #156의 main 검사를 전체 통과로 집계하지 않는다.
- [#157의 PR 검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49902024673/job/153791405344)는 22/22, 단위 297/297을 통과했다. [#158](https://github.com/kkssn55/cheese-cat-bakery/issues/158)의 첫 실행 리본 가림과 실제 보행의 일부 방향 어긋남은 별도로 기록했다. #154는 최신 main과 자체 검사가 모두 통과한 뒤에만 병합한다.
- [#157 병합본 재실행](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49904853792/job/153815635428)에서도 21/22였다. 화분 버튼 1.53과 트레이 건물 6.07을 확인했다. [#159](https://github.com/kkssn55/cheese-cat-bakery/pull/159)에 창·포커스 유지, 바탕 그림 복구, 1280 분류 탭 대비 14 이상 검사와 병합 직후 확인 절차를 담았다.
- 검수 순서는 #159의 해당 main 검사 확인 → [3D 손님 퇴장·입장 방향](qa-gate.md#3d-손님-퇴장-방향) 재현과 판정 → #154 문서의 최신 main 대조 → [공통 패널 조작 요소 유지](qa-gate.md#주기-갱신과-조작-요소-유지-체크리스트)와 #158 리본 가림 수정이다. 보행이 CI를 막으면 먼저 수정하고 재검사한다. 검사가 통과해도 화면 불합격 기록은 별도 재검수 전까지 유지한다.

- [#159 PR 검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49914107974/job/153835016926)가 22/22, 단위 297/297로 통과했다. 병합 후 `32749c1`의 두 부모와 파일 트리를 대조했다. [해당 SHA의 push 검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49916699391)에서 세 작업과 전체 결과가 통과했는지 확인한 뒤 #154의 최신 검사와 다시 대조한다. [Android 빌드](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49916699339)에서 APK와 AAB 각각 웹 파일 1,273개를 대조해 차이 0건을 확인했다. [TestFlight 업로드](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49916699868)는 성공했다. 처리 완료·실기기 설치는 미확인이다.

## 12월 17일 보행 복구와 후속 순서

승인 순서는 **#163 병합 → main CI 279 실패 → 보행 복구 PR 병합 → #161 → #160 → #167 → #166 → #164(58° 보행 재검증 후)**이다. 각 PR은 직전 병합본을 반영한 커밋으로 검증한다. 병합 직후 `main`의 전체 SHA를 대조하고, 해당 `push` CI와 Android·iOS 빌드 결과를 확인한다. `main`이 실패하면 승인된 복구 외의 다음 병합을 보류한다. 실패한 실행은 재실행하지 않는다.

| PR | PR 검사 | 병합 커밋 | main CI | Android | iOS |
|---|---|---|---|---|---|
| [#165](https://github.com/kkssn55/cheese-cat-bakery/pull/165) | [20/22 통과](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49939109938) | [`7c85517bba99361157f8b6b5f7fd6fbe482839c8`](https://github.com/kkssn55/cheese-cat-bakery/commit/7c85517bba99361157f8b6b5f7fd6fbe482839c8) | [22/22 통과](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49941870784) | 실행 없음 | 실행 없음 |
| [#162](https://github.com/kkssn55/cheese-cat-bakery/pull/162) | [22/22 통과](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49942032488) | [`cc20d48f1b6feafa5726b7a08ace68b766a05f57`](https://github.com/kkssn55/cheese-cat-bakery/commit/cc20d48f1b6feafa5726b7a08ace68b766a05f57) | [22/22 통과](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49944744368) | [성공](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49944744367) | [성공](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49944744463) |
| [#163](https://github.com/kkssn55/cheese-cat-bakery/pull/163) | [22/22 통과](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49943269651) | [`8afcf45bfdc4817c3457923829e1141db9c63e11`](https://github.com/kkssn55/cheese-cat-bakery/commit/8afcf45bfdc4817c3457923829e1141db9c63e11) | [실패 · 21/22 통과](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49947514526) | [성공](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49947514550) | [성공](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49947514562) |
| [#161](https://github.com/kkssn55/cheese-cat-bakery/pull/161) | 동기화 대기 | 대기 | 대기 | 대기 | 대기 |
| [#160](https://github.com/kkssn55/cheese-cat-bakery/pull/160) | 동기화 대기 | 대기 | 대기 | 대기 | 대기 |
| [#167](https://github.com/kkssn55/cheese-cat-bakery/pull/167) | 동기화 대기 | 대기 | 대기 | 대기 | 대기 |
| [#166](https://github.com/kkssn55/cheese-cat-bakery/pull/166) | 동기화 대기 | 대기 | 대기 | 대기 | 대기 |
| [#164](https://github.com/kkssn55/cheese-cat-bakery/pull/164) | 동기화 대기 | 대기 | 대기 | 대기 | 대기 |

- #165는 CI 제한을 15분에서 40분으로 바꾼 단독 PR이다. 기존 보행 138°와 정류장 터치 5초 초과를 기록하고 예외 승인을 받아 병합했다. 45°와 5초 기준을 유지한다.
- #163 병합 뒤 [main CI 279](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49947514526/job/153950819359)는 퇴장 손님 64°로 실패했다. 다음 일반 PR보다 [보행 복구](qa-gate.md#퇴장-손님-보행-재검수)를 먼저 검증한다.
- #166에서는 `tools/run_tests.mjs`의 털색 검사와 병렬 묶음 검사를 모두 보존한다. #164는 [취소 전 58°를 기록한 검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49936917811/job/153923714498)의 이동량 (−0.11, −1.07)을 재구성하고 실제 3D 보행도 확인한다. 당시의 전체 경로와 난수는 기록되지 않았다.
- 자동 검사와 실기기·재미 검수는 별도다. 빌드 성공은 화면 합격이나 출시 승인이 아니다.

화면과 상호작용의 판정은 [QA 게이트](qa-gate.md)에 기록한다.
