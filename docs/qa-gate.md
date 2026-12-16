# 화면과 플레이 QA 게이트

대상 앱 `com.studioashbell.cheesecatbakery`

기준일 2026-12-16. [병합 순서와 실행 기록](pr-merge-order.md)과 별도로 검수한다. 빌드 성공, 조작 가능 여부, 완성도, 재미를 각각 기록한다. 하나라도 미달하면 불합격이며, 근거가 없는 항목은 미확인으로 둔다. 수정한 뒤 같은 경로에서 다시 빌드하고 원본 화면과 동영상으로 확인한다. 단위 테스트가 통과해도 체감 재미나 발열이 검증되는 것은 아니다.

## 1차 가로 화면 재검수

| 기준 | 완성도 근거 | 재미와 조작 근거 | 판정과 다음 조치 |
|---|---|---|---|
| #101과 #108까지의 마을 | 852×393에서 설정이 홈 영역 아래, 잠긴 땅 표식이 화면 밖에 걸림 | 마지막 메뉴에 닿기 어려움 | 불합격. #109 보완 대상으로 이전 |
| #109 원래 헤드 `d8c18c8` | 타이틀 3, 메뉴 5, 터치 4, 사진 모드 4. 기존 검사 16건 실패 | 852×393에서 HUD 22.9px, 설정 버튼 하단 이탈 | 불합격. 이 헤드로 병합하지 않음 |
| #109 수정 1회 | 기존 6종 이탈 0건. 추가 검사에서 시작 문구가 42.69px까지 축소 | 반복 애니메이션 때문에 터치 대기 시간 초과 | 불합격. 위치와 크기를 고정하고 불투명도만 변경 |
| #109 수정 2회 | 9개 조건에서 5개 화면, 421개 영역. 최소 터치 44.00 CSS px. 안전 영역, 겹침, 터치 중앙 가림 0건 | 첫 실행에서 이름 입력과 메뉴, 사진 모드 왕복, 마을 진입까지 실제 터치 진행 | 안전 영역 검사 합격. 시각 완성도와 재미의 최종 판정은 아래 별도 기록 |
| 아트 통일과 플레이 | 기본 도형, 시스템 이모지, 얼굴 있는 빵, 낡은 타이틀과 가게 그림이 이 단계에 남아 있음 | 마을 HUD가 장면 일부를 가림. 첫 플레이 체감은 기기 영상 재검수 필요 | 불합격. 후속 스택에서 손그림과 기능을 합친 뒤 동일 장면 재촬영 |

## 852×393 실제 화면

좌우 59px, 하단 21px을 적용했다. 열린 메뉴를 검사하기 위해 튜토리얼 이후 상태로 전환한다. 화면 안의 재화는 렌더링 검수값이다. 유료 거래는 없다.

| 장면 | 글자와 장식 · 경계 | 조작 · 구분 · 크기 | 후속 관찰 |
|---|---|---|---|
| [타이틀](screenshots/landscape_title_852.png) | 제목과 시작 영역을 안전선 안에 유지 | 클릭하는 동안 크기 고정 | #120 한글 CI 적용 후 재검수 |
| [이름](screenshots/landscape_name_852.png) | 입력창과 확인 버튼을 분리 | 입력과 확인 각각 최소 44 CSS px | 배경 차광과 뒤 버튼 노출 검수 |
| [열린 메뉴](screenshots/landscape_menu_852.png) | 두 열로 배치. 설정 버튼과 목표가 서로 가리지 않음 | 상점·퀘스트 진입 가능, 버튼 중앙 가림 없음 | 메뉴 뒤 가구 설명 정리 |
| [사진 모드](screenshots/landscape_photo_852.png) | 나가기, 조작부, 셔터가 안전선 안에 들어옴 | 버튼 간 겹침 없음 | 실기기 사진 보관함 권한과 저장은 별도 |
| [마을](screenshots/landscape_town_852.png) | 이름표는 경계에서 안으로 이동. 화면 밖 대상은 다시 보일 때 복귀 | 고정 조작부와 이름표가 같은 영역을 차지하지 않음 | 잠긴 땅, 풀 반복과 실제 GPU 부하 재검수 |

## 재현

- `node tools/mobile_qa_test.mjs`로 기존 해상도 6종을 검사한다. 이 PR에서는 기존 검사 파일과 판정치를 바꾸지 않았다.
- `LANDSCAPE_SHOTS=./shots node tools/landscape_gate.mjs`로 640×360, 667×375, 800×450 좌우 두 방향, 852×393, 915×412, 956×440, 1024×768 및 1280×720을 검사한다. `npm test`에도 포함한다.
- 메뉴 17개 필수 버튼, 이름 입력과 확인, 사진 조작부, 마을 버튼과 지도 이름표가 실제로 나타나는지 확인한다. 이름표 개수는 고양이가 걷는 위치에 따라 달라질 수 있다. 기기에서 물리적 44pt 및 화면 전환 체감은 별도 확인한다.
- 앱 최초 진입 3초, 마을 진입 5초는 목표다. 자동 측정 시 사용한 브라우저, 캐시 상태, 기준 시각과 실행 횟수를 함께 적는다. 기기 실행과 브라우저 실행을 분리한다.

## #130 마을 화면 재검수 대기 목록

**불합격.** [#130의 852×393 마을](screenshots/landscape_town_852.png)은 조작 영역의 회귀 근거로만 쓴다. #109 수정 헤드 `b932076`의 로컬 합산 트리와 #130의 트리는 같다. #110까지 합산한 트리 `a131a82`로 마을까지 다시 들어가 아래 문제를 확인했다. 실기기 승인으로 처리하지 않는다.

| 범위 | 관찰한 문제 | 재검수 조건 |
|---|---|---|
| 지도 경계 | 빵집 뒤쪽 지형이 직선으로 끊기고 하늘색 여백이 넓다 | 축소·확대·회전 뒤 관성 이동을 포함해 소유 구역 안에서 멈추며 외곽에 실제 언덕과 숲, 파스텔 하늘이 이어진다 |
| 나무와 소품 | 입체 가게 옆 나무가 종이처럼 서 있다 | 맞는 GLB가 있는 나무와 주요 소품을 먼저 교체하고 겹쳐 그리지 않는다. 금지된 둥근 나무는 쓰지 않는다 |
| 바닥과 조명 | 풀과 꽃 무늬가 과밀한 곳과 흰 안개가 번지는 곳이 한 화면에 섞인다 | 길이 읽히고 가게보다 나무가 작다. 낮과 밤에 캐릭터와 표지의 대비를 확인한다 |
| 이동 | 같은 길을 쓰는 손님과 고양이가 쉼터에서 포개질 수 있다 | 고정 가구, 배치 장식, 교차 중인 손님 회피를 실제 좌표와 영상으로 확인한다 |
| 가게와 교감 | 털색 색점, 흰 테두리, 발밑 안내·가구 간섭, 도형 동전이 남았다 | 실제 그림, 고정 접지, 눈·귀·꼬리·볼터치·하트 반응, 글자의 빈 공간을 확인한다 |

| 확인 자료 | 완성도 | 재미와 조작 | 판정 |
|---|---|---|---|
| #108 비공개 Android·iOS 빌드 | 빌드 성공. APK 38,335,810 B, AAB 33,519,316 B | 실기기 플레이 미확인 | 배포 보류 |
| #110 합산본의 가게·교감·지도·꾸미기 4개 영상, 74.80초 | 1280×720. 장면 전환 오류 0. 위 아트 항목 미달 | 쓰다듬기, 지도 드래그 2회, 우체통 선택·구매·배치 동작 확인. 낮은 프레임과 발밑 겹침이 흐름을 방해함 | 불합격 |
| #110 합산본 콜드 스타트 | Chromium 852×393, 로컬 정적 서버, 빈 브라우저 프로세스 3개. 타이틀 준비 5.365·4.890·4.498초, 마을 진입 5.730·6.008·5.768초 | 최초 화면 전에 불필요한 고양이 GLB 두 개까지 받음. 3초·5초 목표 초과 | 불합격. 같은 환경에서 수정 후 재검사 |

영상은 비공개 검수 폴더에서 관리한다. 테스트용 저장 상태를 설정했으며 인앱 결제·외부 발송은 없다. 검수 전용 WebGL 소프트웨어 렌더러 수치는 기기 성능이나 발열, 실제 이용자 재미를 보장하지 않는다.

## #130 재검수와 다음 수정

아래 캡처는 #129까지 순서대로 합친 개발용 트리에 로컬 교감·지형 변경을 얹은 결과다. main 테스트 빌드와 구분한다. Chromium 1280×720에서 테스트 저장값을 사용했다. 스크린샷과 동영상은 실제 렌더에서 추출했다. 아래 링크는 검수용 캡처만 가리킨다. 클린 클립과 홍보용 원본은 비공개 작업 폴더에 보관한다.

| 장면 | 완성도 검사 | 재미와 조작 검사 | 판정 |
|---|---|---|---|
| [가게](screenshots/m1_recheck/01_bakery.webp) | 골드에 원화 코인을 연결했다. 가구와 버튼에 임시 도형이 남았다. | 안내를 보고 오븐을 찾을 수 있지만 주요 행동과 보조 메뉴의 강조가 비슷하다. | 불합격 |
| [털색 선택](screenshots/m1_recheck/02_cat.webp) · [삼색](screenshots/m1_recheck/calico.webp) | 다섯 색점 대신 털색 그림을 배치했다. 발 아래 안내와 가구 영역을 나눴다. 화면 오른쪽 계기판과 프레임은 추가 수정 대상이다. | 다섯 털색을 모두 탭해 반응을 확인했다. | 부분 통과 |
| [쓰다듬기](screenshots/m1_recheck/03_petting.webp) | 분리한 귀와 꼬리, 눈 감음·미소·볼터치·하트, 고정 그림자를 확인했다. | 드래그 다섯 번에 반응했다. 실물 기기의 연속 터치 감각은 미확인이다. | 동작 통과, 최종 보류 |
| [마을 이동](screenshots/m1_recheck/04_town.webp) | 지형 위에 입체 나무를 심고 산책 선물 세 개를 한 곳에서 차례로 열게 했다. 최초 구도에서 가게 지붕 일부가 잘린다. | 드래그 두 번을 확인했다. 화면을 줄였을 때 핀과 경로를 더 확인한다. | 불합격 |
| [트레이](screenshots/m1_recheck/05_tray.webp) · [고스트](screenshots/m1_recheck/06_ghost.webp) · [배치](screenshots/m1_recheck/07_placed.webp) | 지면과 미리보기 구분이 약하고 하단 패널이 깊다. 버튼과 슬롯에 전용 원화가 필요하다. | 장식 선택부터 우체통 배치, 보유 수량 변경까지 확인했다. | 불합격 |
| 검수 영상 71.44초 | 가게 9.04초, 교감 13.20초, 마을 23.68초, 배치 25.52초. 페이지 및 응답 오류 0건 | 입력, 화면 변화, 배치 저장 확인. 실기기 프레임·발열은 미확인이다. | 화면 수정 후 재촬영 |

첫 화면과 마을 시간은 [성능 측정 기록](perf-report.md)에 별도로 둔다. 화면과 조작을 모두 통과한 기기·조건에서만 최종 통과로 판정한다.

## 원화 적용 중간 검수 · 852×393

#129까지의 변경을 합산한 개발본을 Chromium에서 실행했다. 좌우 59, 위 0, 아래 21 CSS px를 기기 여백으로 주었다. 사진들은 코드 검수용 실제 캡처다. main 빌드 및 실기기 판정과 구분한다.

| 화면 | 완성도 | 조작과 재미 | 판정 |
|---|---|---|---|
| [타이틀](screenshots/m1_notch/01_title.webp) | 계절 배경 좌상단 한글 CI와 시작 버튼을 분리했다. | 시작 버튼 한 번으로 이름 화면에 들어간다. | 성능 재검사 |
| [이름](screenshots/m1_notch/02_name.webp) | 버튼이 꽃을 가리던 문제와 33단위 넘침을 수정했다. | 카드 코드 입력 없이 시작할 수 있다. | 키보드 실기기 보류 |
| [본점](screenshots/m1_notch/03_bakery.webp) | 배경 원본의 진열장 빵 표정과 가구 위치를 확인 중이다. | 첫 목표와 재료 조합이 동시에 보인다. | 불합격 |
| [마을](screenshots/m1_notch/04_town.webp) | 왼쪽 아래 절단면과 지붕 위 표식이 남았다. | 선물은 한 곳에서 한 번씩 받는다. | 불합격 |
| [꾸미기 상점](screenshots/m1_notch/05_deco_shop.webp) | 탭과 카드 두 개, 가격이 한 화면에 들어온다. 썸네일 명도와 채도 조정 적용. | 상점으로 복귀 및 페이지 버튼을 분리했다. | 전 분류 재검사 |
| [본점 상점](screenshots/m1_notch/06_shop.webp) | 스타터 팩이 먼저 보인다. | 상품의 구성과 금액을 함께 확인한다. | 세트 진입 경로 보완 |
| [하단 트레이](screenshots/m1_notch/07_tray.webp) · [배치](screenshots/m1_notch/08_ghost.webp) | 여섯 칸과 장식 원화를 적용했다. | 선택 이후 작아지는 조작부와 회전 표시를 재검사한다. | 불합격 |

카메라를 제한해 기존 1 단위 간격에서 화면 표본이 18,746개로 줄었다. 하한 50,000개를 유지하고 0.5 간격 74,430개에서 같은 에셋을 최대 3회 확인했다. 마을 배치 검사 21개가 통과했다. 최종 통과와 실제 기기 확인은 보류한다.

## 고양이 원본 교체 게이트

[역할별 판정표와 화면 35장](character-qa.md). 전용 3D 대응은 5개 모두 보류다. 검은 털과 흰 털은 선택 이름과 기본 파츠가 다르다. 초코와 삼색이 직원, 꼬마 회색 모델, 모집 카드의 장식과 캐릭터 겹침은 각각 재검수한다. 검수 전에 그림이나 모델을 교체하지 않는다.

개발본 가로 9조건에서 버튼 1,007회, 인쇄 여백 864회, 가시 텍스트 59줄을 검사했다. 최소 터치 44.0 CSS px, 트레이 최소 49.9 CSS px, 최저 대비 5.12 대 1이다. 자동 검사는 통과했으나 위의 시각 항목과 실제 기기 판정이 남아 있다.

## 고양이 생동감과 애착

[캐릭터 이름 대조표](character-names.md) · [교체 전 원화 판정](character-qa.md)

관찰 구간 | 통과 조건 | 초기 확인 | 판정
--- | --- | --- | ---
첫 인사 | 기존 타이틀 원화 안에서 시선·귀·눈·호흡이 서로 다른 시점에 움직인다. 로고와 시작 버튼이 흔들리지 않는다. | 계절별 표지는 정지 상태. | 불합격
가장 먼저 누를 곳 | 가로·세로 안전 영역 안에 첫 행동 하나가 잘 보인다. 모션을 기다리지 않고 바로 시작된다. | 계절 화면의 동작 추가 후 재촬영 필요. | 미확인
교감 | 머리·몸·꼬리 접촉 차이, 손을 따라가는 시선, 감긴 눈과 미소·볼·하트, 손을 떼고 안정되는 표정이 보인다. | 눈 감음과 기울임은 기존 구현. 부위별 반응을 재확인한다. | 미확인
애착과 연속성 | 이름·털색·파츠가 교감과 카드에서 이어진다. 타인의 카드로 유입돼도 기존 고양이는 바뀌지 않는다. | 검은냥이·흰냥이의 표기와 조립 몸이 다르다. | 불합격
마을 보행 | 3D 손님이 실제 진행 방향을 보고, 걸음에 맞춰 발이 교대하고 귀와 꼬리가 따로 반응한다. 멈출 때 발이 미끄러지지 않는다. | 마을 손님은 평면 그림이고 이웃 고양이 원본 GLB는 뼈와 동작이 없다. | 불합격
접지와 가림 | 도약과 꼬리 움직임에도 그림자는 바닥에 남는다. 발밑 글자, 가구 겹침, 하얀 스티커 테두리가 없다. | 밝고 어두운 배경, 확대와 축소에서 재확인한다. | 미확인
조작과 성능 | 첫 화면 3초·마을 5초 이내, 입력 지연 없음. 동작 줄이기·숨김·재진입에서 모션과 소리가 중복되지 않는다. | 브라우저 계측과 실기기 냉간 실행을 분리한다. | 미확인
재미 | 첫 교감 뒤 이용자가 안내 없이 다시 쓰다듬거나 고양이를 보려고 마을에 머무는 이유를 자유롭게 설명할 수 있다. | 비공개 테스트 관찰이 필요하다. | 미확인

같은 고양이를 30초 이상 연속 촬영해 눈 깜박임, 꼬리·귀의 독립 움직임, 쓰다듬기, 손을 뗀 뒤, 걷기와 멈춤을 검토한다. 조작과 전체 장면이 모두 보이는 원본을 남긴다. 정지 사진만으로 보행이나 재미를 합격 처리하지 않는다.

## #145 병합 결과 · 오프라인 보상

실제 검사본은 [main 461a56c](https://github.com/kkssn55/cheese-cat-bakery/commit/461a56ce7afa5bd32ebf6875970f74c6d0f0bd79)다. 로컬 정적 서버, Chromium 852×393, DPR 1.5, 왼쪽과 오른쪽 각 59px, 아래 21px. 새 저장을 복제한 다음 마지막 접속을 과거로 설정하고 타이틀에서 실제 시작 버튼을 눌렀다. 앱 실행 시간도 경과 시간에 포함된다. 서버 쓰기와 광고 실행은 하지 않았다. 페이지 오류 0건.

| 재촬영본 | 관찰 | 기능 | 화면·재미 판정 |
|---|---|---|---|
| [10분](screenshots/m1_145/ten.webp) | 팝업 없이 바로 적립. 화면에 76골드 표시 | 자동 지급 통과 | **보류**. 짧은 복귀 토스트·효과음이 남고 퀘스트가 붙어 있다. |
| [45분](screenshots/m1_145/fortyfive.webp) | 창에 335골드. 받기 전 상단 잔액 0 | 선지급 없음 | **보류**. 골드가 원형 코드 그림이다. |
| [4시간, 청결 0](screenshots/m1_145/dirty.webp) | 1,350골드, 먼지 안내와 청소 동작이 보인다. 잘못된 청결도 0 표시는 없다. | 안내 통과 | **보류**. 창과 재화 그림 통일, 실기기 확인 필요. |

30분 경계의 정확한 금액과 재접속 중복 지급은 고정 시각 자동 테스트에서 분리 검증한다. 이 사진은 플레이 재미나 실기기 출시 승인을 대신하지 않는다.

## #149 병합 직후 · 타이틀과 교감

[main 7a42ca0](https://github.com/kkssn55/cheese-cat-bakery/commit/7a42ca0bf065d7e04af87ee491b8f274c6459da1) · Chromium 1024×576 · 게임 장면을 직접 녹화했다. 외부 스토어 자료나 실제 단말 측정값은 포함하지 않는다. 동영상은 소리 없이 원속 재생한다.

| 장면 | 완성도 | 재미와 반응 | 판정과 증거 |
|---|---|---|---|
| 타이틀 | 상단 한글 로고, 배경과 단일 시작 버튼 유지. 별도 엠블럼과 움직이는 치즈 없음 | 빵을 든 앞발·머리·깜빡임 변화가 보임. 호감도는 사용자 확인 전 | 동작 통과, 애착 보류 · [점눈](screenshots/m1_living/title-open.webp) · [눈 감음](screenshots/m1_living/title-smile.webp) · [14.48초](screenshots/m1_living/title.mp4) |
| 교감 | 가구와 캐릭터의 이름·하단 말풍선 분리 | 여덟 차례 드래그에서 표정과 볼, 하트 및 쓰다듬기 수치가 변하고 대기 상태로 돌아옴 | 반응 통과, 실기기 보류 · [쓰다듬기](screenshots/m1_living/pet.webp) · [기본](screenshots/m1_living/rest.webp) · [47.12초](screenshots/m1_living/pet.mp4) |
| 마을 | 조작 가능한 [첫 화면](screenshots/m1_living/village-entry.webp) 뒤 카메라를 드래그하면 왼쪽 아래에 흙 단면과 하늘이 함께 보임 | 검사·녹화 동시 진행 시 잠긴 땅까지 채워지는 것을 65초 안에 확인하지 못함. 첫 화면 준비 시점과 구분함 | **불합격** · [절단면](screenshots/m1_living/village-cut.webp) |

[PR CI](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49857530404) 전체 21/21, 단위 검사 282/282. 3D 이동 방향 허용 오차 45도 밖 0/2,400. 보행 전용 검사의 표본은 산책·배달 외 다른 고양이도 포함한다. 여러 로컬 검사를 겹쳐 돌린 결과에는 출석 목록 재측정 중 DOM 교체와 보행 대체 화면의 진입 제한 시간 초과가 각각 있었다. 이 결과는 합격으로 고쳐 쓰지 않는다.

### 산책과 배달 · 전환 동작 보류

같은 병합본을 Chromium 768×432에서 다시 열고 잠금 구역이 채워진 뒤 촬영했다. 검수 카메라가 대상 고양이를 따라간다. 고양이의 이동과 관절은 실제 게임 상태다. 소프트웨어 렌더링 기록으로 기기 프레임 속도를 판정하지 않는다.

| 장면 | 촬영본 | 관절과 동선 | 완성도 · 재미 판정 |
|---|---|---|---|
| 산책 | [앞](screenshots/m1_living/stroll.webp) · [회전](screenshots/m1_living/stroll-turn.webp) · [36.12초](screenshots/m1_living/stroll.mp4) | 흰 아기 고양이 258프레임. 꼬리 3마디, 좌우 귀와 다리 변화 확인 | 즉시 방향 45° 초과 10/221, 최대 61.06°. 선회 어색함 **불합격** |
| 배달 | [복귀](screenshots/m1_living/delivery.webp) · [바구니](screenshots/m1_living/delivery-basket.webp) · [37.28초](screenshots/m1_living/delivery.mp4) | 삼색 고양이 232프레임. 짐을 든 장면 25프레임. 배달 짐이 다시 붙는 동작 확인 | 즉시 방향 45° 초과 6/146, 최대 178.86°. 돌아설 때 몸이 늦게 따라옴 **불합격** |
| 우체통 | [선택](screenshots/m1_living/tray.webp) · [미리보기](screenshots/m1_living/ghost.webp) · [배치](screenshots/m1_living/mailbox.webp) · [8.28초](screenshots/m1_living/deco.mp4) | 실제 탭에서 배치와 저장 상태 검사. 페이지 오류 0 | 배치 성공. 입력 지연 시간과 실기기 감각은 별도 판정 |

CI는 앞뒤 9프레임의 이동이 같은 방향일 때 전방과 비교한다. 추가 촬영에서는 앞뒤 각 1프레임의 이동이 0.025 이상이고 방향 차가 45° 이내인 구간에서 방금 걸어온 방향과 모델 정면을 대조했다. 짧은 선회에서 9프레임 누적 방향이 늦을 수 있어 두 기준을 함께 유지한다.

## 1. 가로 안전영역 재확인 · main 7a42ca0

`LANDSCAPE_SHOTS=... node tools/landscape_gate.mjs` 실행. Chromium 가로 9개와 세로 입력을 가로로 회전하는 4개 프로필에서 화면 5종을 확인했다. 655개 표시 요소 중 안전선 침범, 중앙 터치 차단, 가로 넘침, 겹침, 터치 크기 미달 0건. 측정한 조작부의 최소 크기 44 CSS px. 세로 캡처는 회전 상태를 그대로 보존했다.

| 화면 | 표시 요소 | 640×360 | 852×393 (좌우 59·하단 21) | 1280×720 | 393×852 |
|---|---:|---|---|---|---|
| 타이틀 | 26 | [640](screenshots/m1_149_safe/title-640.webp) | [852](screenshots/m1_149_safe/title-852.webp) | [1280](screenshots/m1_149_safe/title-1280.webp) | [393](screenshots/m1_149_safe/title-393.webp) |
| 이름 짓기 | 26 | [640](screenshots/m1_149_safe/name-640.webp) | [852](screenshots/m1_149_safe/name-852.webp) | [1280](screenshots/m1_149_safe/name-1280.webp) | [393](screenshots/m1_149_safe/name-393.webp) |
| 본점 | 286 | [640](screenshots/m1_149_safe/menu-640.webp) | [852](screenshots/m1_149_safe/menu-852.webp) | [1280](screenshots/m1_149_safe/menu-1280.webp) | [393](screenshots/m1_149_safe/menu-393.webp) |
| 사진 모드 | 169 | [640](screenshots/m1_149_safe/photo-640.webp) | [852](screenshots/m1_149_safe/photo-852.webp) | [1280](screenshots/m1_149_safe/photo-1280.webp) | [393](screenshots/m1_149_safe/photo-393.webp) |
| 마을 | 148 | [640](screenshots/m1_149_safe/town-640.webp) | [852](screenshots/m1_149_safe/town-852.webp) | [1280](screenshots/m1_149_safe/town-1280.webp) | [393](screenshots/m1_149_safe/town-393.webp) |

이 판정은 지정된 화면과 고정 조작부에 한한다. 마을 좌하단 지면 절단, 정류장 선택 패널, 본점 동물·빵 원화, 실기기 제스처와 애착·재미 검수는 별도 보류한다.

## 정류장 패널과 왼쪽 하단 지형 · 수정 중

#151과 같은 트리에서 정류장 앞에 이전 패널이 겹치고 최저 배율 화면에 흙 단면이 보였다. 후반 세이브로 구역명 중앙을 실제 탭한 다음과 좌하단으로 끝까지 당긴 화면을 비교했다.

| 화면 | 좌하단 이전 | 좌하단 수정 | 정류장 이전 | 정류장 수정 |
|---|---|---|---|---|
| 640 | [640](screenshots/m1_station/before-sw-640.webp) | [640](screenshots/m1_station/pass1-sw-640.webp) | [640](screenshots/m1_station/before-panel-640.webp) | [640](screenshots/m1_station/pass1-panel-640.webp) |
| 852 | [852](screenshots/m1_station/before-sw-852.webp) | [852](screenshots/m1_station/pass1-sw-852.webp) | [852](screenshots/m1_station/before-panel-852.webp) | [852](screenshots/m1_station/pass1-panel-852.webp) |
| 915 | [915](screenshots/m1_station/before-sw-915.webp) | [915](screenshots/m1_station/pass1-sw-915.webp) | [915](screenshots/m1_station/before-panel-915.webp) | [915](screenshots/m1_station/pass1-panel-915.webp) |
| 1024 | [1024](screenshots/m1_station/before-sw-1024.webp) | [1024](screenshots/m1_station/pass1-sw-1024.webp) | [1024](screenshots/m1_station/before-panel-1024.webp) | [1024](screenshots/m1_station/pass1-panel-1024.webp) |
| 1280 | [1280](screenshots/m1_station/before-sw-1280.webp) | [1280](screenshots/m1_station/pass1-sw-1280.webp) | [1280](screenshots/m1_station/before-panel-1280.webp) | [1280](screenshots/m1_station/pass1-panel-1280.webp) |

열린 정류장 5종은 지형과 화면 오른쪽에 배치한 패널의 1차 확인용이다. [잠긴 정류장 852](screenshots/m1_station/locked-852.webp)도 확인했다. 신규 저장에서 640·1280의 잠긴 핀이 상단 바와 닿아 사라져 별도 보류했다. 이후 재검사가 필요하다.

### #151 합류 뒤 2차 화면 확인 · 이름 먼저

#151 승인 범위는 가격 버튼까지다. 아래 화면은 동일한 트리 `ef0777b` 위에 따로 적용한 후속 시안이다. 이름을 장식 아래 첫 줄로 옮기고 무대 기준 19px에서 24px로 키웠다. 긴 이름은 두 줄을 허용한다. 카드 37종과 보유·미보유 두 상태에서 첫 줄 5장이 통째로 보이고 버튼 크기, 이름→그림→가격 순서가 유지되는지 `mobile_qa_test.mjs`에서 7개 환경 모두 통과했다.

| 가로 | 가구 | 보유·교체 | 잠긴 정류장 |
|---|---|---|---|
| 640 | [640](screenshots/m1_station/decor-top-640.webp) | [640](screenshots/m1_station/decor-owned-top-640.webp) | [640](screenshots/m1_station/panel-locked-640.webp) |
| 852 | [852](screenshots/m1_station/decor-top-852.webp) | [852](screenshots/m1_station/decor-owned-top-852.webp) | [852](screenshots/m1_station/panel-locked-852.webp) |
| 915 | [915](screenshots/m1_station/decor-top-915.webp) | [915](screenshots/m1_station/decor-owned-top-915.webp) | [915](screenshots/m1_station/panel-locked-915.webp) |
| 1024 | [1024](screenshots/m1_station/decor-top-1024.webp) | [1024](screenshots/m1_station/decor-owned-top-1024.webp) | [1024](screenshots/m1_station/panel-locked-1024.webp) |
| 1280 | [1280](screenshots/m1_station/decor-top-1280.webp) | [1280](screenshots/m1_station/decor-owned-top-1280.webp) | [1280](screenshots/m1_station/panel-locked-1280.webp) |

정류장은 640·1280에서 마을 레벨 표시 뒤에 가려지던 이름표를 다시 배치했다. 마을 레벨 5로 카메라를 정류장 쪽으로 옮겨 이름표를 누르고 패널이 열리는지 5종 모두 확인했다. 위 캡처는 브라우저 터치 모사 결과이며 실제 기기와 최종 미술 판정은 남아 있다.

## #152 병합 후 정류장과 상점 · #153 `3edf0c9` → `b648762`

[첫 3분과 재방문 실험 설계](first-three-minutes.md)와 아래 구현 검수는 분리한다. 화면은 Chromium의 게임에서 촬영했다. 상점 재화와 마을 레벨은 검수용 저장값이다. 기기 판정과 재미 판정은 별도로 남긴다.

| 검사 | 판정 · 근거 | 실제 화면 |
|---|---|---|
| 잠긴 정류장 제목 | 통과. 위 리본 여백과 아래 행동 여백을 따로 확보했다. 레벨 5와 7의 조건을 본문에서 읽을 수 있다. | [640](screenshots/m1_headings/start-640.webp) [852](screenshots/m1_headings/start-852.webp) [915](screenshots/m1_headings/start-915.webp) [1024](screenshots/m1_headings/start-1024.webp) [1280](screenshots/m1_headings/start-1280.webp) |
| 성장 뒤 정류장 제목 | 통과. 4단계 완료와 알바생 모집 버튼을 유지했다. | [640](screenshots/m1_headings/late-640.webp) [852](screenshots/m1_headings/late-852.webp) [915](screenshots/m1_headings/late-915.webp) [1024](screenshots/m1_headings/late-1024.webp) [1280](screenshots/m1_headings/late-1280.webp) |
| 이름과 가격 | 통과. 본점 가구 19→24, 장식 23→28 무대 px. 이름은 첫 줄, 가격과 미리보기는 아래 줄. | [추천](screenshots/m1_headings/village-today-640.webp) · [건물](screenshots/m1_headings/village-building-852.webp) · [시즌](screenshots/m1_headings/village-season-1280.webp) |
| 상단 7탭·안내·보관함 | 상점 본문 통과. 5개 크기와 7개 탭을 양쪽 진입로에서 각각 확인했다. 별도 세트 혜택 창의 스크롤 경계에서 마지막 줄 일부가 먼저 보여 보완 대상이다. | [본점 추천](screenshots/m1_headings/home-today-640.webp) · [시즌](screenshots/m1_headings/home-season-852.webp) · [보관함](screenshots/m1_headings/home-inv-1280.webp) · [마을 보관함](screenshots/m1_headings/village-inv-852.webp) |
| 3D 미리보기와 배치 | 조작 통과. 같은 나무 울타리의 구매 전 이동·회전·돌아오기를 확인했다. 크레용 시트 네 번째 슬롯의 바느질을 바닥 표시로 사용한다. | [상점](screenshots/m1_headings/actual-mall.webp) → [놓기](screenshots/m1_headings/actual-ghost.webp) → [회전](screenshots/m1_headings/actual-turn.webp) → [트레이](screenshots/m1_headings/actual-tray.webp) |

- 9구역 × 2단계 저장 × 13조건 = 234개 DOM 배치에서 리본 여백 6 무대 px 미만 208→0, 하단 행동 여백 35 미만 26→0, 상자 넘침 11→0. 각각 독립 조건이며 실제 충돌한 사진 수가 아니다. 위의 3D 화면 10장은 별도로 촬영했다.
- 128종 × 구매·보유 2상태 × 5크기 = 1,280회. 이름·금액·재화·획득 경로·최소 터치 검사에서 오류가 없었다. 13조건 정류장 컨트롤 117개에서 최소 44 CSS px. 웹 수치를 실기기 pt로 대체하지 않는다.
- #152에서 자동 갱신 직전 미션 버튼과 갱신 후 부모를 섞어 읽는 로컬 검사 오류 1건이 있었다. #153은 같은 시점에 위치를 읽고 갱신 뒤 다시 확인한다. 개별 그림 UI 검사에서 1,069회 버튼, 927회 인쇄 영역, 74줄 대비를 확인했다. 최저 대비 5.12 대 1.
- 재미는 첫 화분의 위치를 찾는지, 미리보기와 실제 구매를 구분하는지, 정류장에서 다음 행동을 고르는지 처음 하는 사람의 플레이로 확인한다. 수치나 화면만으로 재미 합격을 선언하지 않는다.

### #153 세 화면 확인

아래 세 화면과 성장 뒤 정류장 화면은 탭 글자를 고친 `b648762`에서 다시 찍었다. 정류장은 실제 마을 화면, 가구는 가게 꾸미기 화면, 긴 장식은 본점 상점의 마을 꾸미기 탭이다. 주마다 바뀌는 진열에서 실제 상품 ‘눈 덮인 민트 지붕 치즈 오두막’이 있는 2026년 12월 23일 오전 9시(한국)로 브라우저 시계만 고정했다. 실제 목록의 시즌 한정 탭에서 다음을 눌러 4/4면을 열었다. 판매 이름, 가격, 화면 배율과 레이아웃은 바꾸지 않았다.

| 너비 | 정류장 제목 | 가구 카드 | 마을 장식 긴 이름 |
|---|---|---|---|
| 640 | [정류장](screenshots/m1_headings/start-640.webp) | [가구](screenshots/m1_headings/furniture-640.webp) | [긴 이름](screenshots/m1_headings/long-640.webp) |
| 852 | [정류장](screenshots/m1_headings/start-852.webp) | [가구](screenshots/m1_headings/furniture-852.webp) | [긴 이름](screenshots/m1_headings/long-852.webp) |
| 915 | [정류장](screenshots/m1_headings/start-915.webp) | [가구](screenshots/m1_headings/furniture-915.webp) | [긴 이름](screenshots/m1_headings/long-915.webp) |
| 1024 | [정류장](screenshots/m1_headings/start-1024.webp) | [가구](screenshots/m1_headings/furniture-1024.webp) | [긴 이름](screenshots/m1_headings/long-1024.webp) |
| 1280 | [정류장](screenshots/m1_headings/start-1280.webp) | [가구](screenshots/m1_headings/furniture-1280.webp) | [긴 이름](screenshots/m1_headings/long-1280.webp) |

### 건물 탭 대비 · #153 `b648762`

[변경 전 검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49874671513/job/153693939260)는 ‘건물’ 3.80 대 1로 실패했다. 당시 로그에 위치 정보가 없어 상점과 트레이를 모두 점검했다. 배경 그림, 밑줄, 최소 4.5 대 1 기준은 유지하고 기본·선택 글자를 각각 `#452116`, `#722317`로 진하게 했다. 검사는 화면과 크기를 함께 기록한다.

| 위치 · 건물 | 640×360 | 852×393 | 1280×720 | 모양 확인용 768×432 |
|---|---:|---:|---:|---|
| 상점 · 비선택 | 13.17 | 13.17 | 13.13 | [추천 탭](screenshots/m1_contrast/shop_before.webp) |
| 상점 · 선택 | **8.22** | 10.20 | 10.20 | [건물 탭](screenshots/m1_contrast/shop_chosen.webp) |
| 마을 트레이 · 비선택 | 12.96 | 12.86 | 12.92 | [첫 탭](screenshots/m1_contrast/tray_before.webp) |
| 마을 트레이 · 선택 | 10.28 | 10.20 | 10.21 | [건물 탭](screenshots/m1_contrast/tray_chosen.webp) |

로컬 Chromium `tools/interface_test.mjs`에서 12개 조건 모두 통과했다. 전체 실제 배경 대비 158개 표본의 최저는 5.12 대 1이다. 9개 화면 조건에서 버튼 1,069회, 인쇄 여백 927회, 터치 최소 44.0 CSS px, 트레이 최소 49.9 CSS px를 확인했다. 640·852·915·1024·1280에서 가구 카드 37개씩 버튼 최소 44.0 CSS px였다. 같은 다섯 크기에서 긴 장식 이름은 무대 기준 311×31 안에 한 줄로 들어갔다.

### 마을 배치 재검사 · #153

[마을 검사 도구](../tools/town_audit.mjs)에서 맨땅은 잠긴 구역을 포함해 0.25칸 간격으로 쟀다. 화면 수는 4가지 가로세로 비율, 줌 6단계와 이동 위치를 조합한 카메라 투영 횟수다. 반복은 미리 보이는 구역을 포함한 중심점 집계로, 촬영 장수와 구분한다.

| 저장 | 카메라 위치 | 맨땅 최댓값 | 상점가 | 공원 | 정류장 | 동일 에셋 / 주요 외형 최다 |
|---|---:|---|---:|---:|---:|---|
| 출발 | 23,636 | 공원 11.4% | 잠김 4.1% | 11.4% | 4.6% | 3 / 3 |
| 전 구역 개방 | 74,430 | 공원 11.4% | 4.1% | 11.4% | 4.6% | 3 / 3 |
| 성장 후 | 74,430 | 광장 8.9% | 4.3% | 8.3% | 4.9% | 3 / 3 |
| 이웃 · 단계 0 | 74,430 | 공원 11.4% | 4.1% | 11.4% | 4.6% | 3 / 3 |
| 이웃 · 성장 후 | 74,430 | 광장 8.9% | 4.3% | 8.3% | 4.9% | 3 / 3 |

5종 저장의 9구역 모두 맨땅 15% 이내다. 321,356개 시야 중 네 번 이상 반복된 경우는 없었다. 고립 소품, 보이는 멤버 2개 미만 군집, 보유 땅에서 설계한 중심이 빠진 경우도 각 0건이다. 동작 중 가림, 미술 완성도, 재미는 별도 판정한다.

### 첫 수입과 화분 · #155 `a43dc62`

사용자가 [첫 목표 수령 직후](https://github.com/kkssn55/cheese-cat-bakery/blob/a43dc62fdce29a5ae9aed747a1575b9f7ba4f7de/docs/screenshots/first_pace_after_progress_1280.png)와 [화분 및 두 번째 목표 수령 후](https://github.com/kkssn55/cheese-cat-bakery/blob/a43dc62fdce29a5ae9aed747a1575b9f7ba4f7de/docs/screenshots/first_pace_after_plant_1280.png) 화면을 승인했다. [첫 3분](first-three-minutes.md)에서 수입 3회 → 첫 보상 40골드 → 작은 화분 40골드 → 꾸미기 보상 30골드 순으로 통일했다. 해당 PR을 별도로 내려받아 `tools/first_pace.test.mjs` 3건을 통과했다. 첫 화분에 필요한 추가 수입 대기는 0초다. 첫 손님 말풍선과 꾸미기 안내의 간격, 왼쪽 선반 빵의 얼굴은 후속 미술 검수 대상이다.

### 타이틀과 3D 보행 재촬영 · #153 `b648762`

Chromium 768×432에서 게임 화면을 녹화했다. 마을은 QA용 저장으로 열어 검수 카메라가 걷는 대상을 따라간다. 촬영 중 페이지 오류와 누락 응답 0건, 마을 드래그와 우체통 배치 저장을 확인했다. 재생 파일의 25fps는 인코딩 규격이다. 녹화 중 실기기 프레임 성능을 측정하지 않았다.

| 장면 | 실제 화면과 영상 | 기능 · 완성도 | 재미 검수 |
|---|---|---|---|
| 타이틀 | [눈뜸](screenshots/m1_contrast/title.webp) · [눈 감음](screenshots/m1_contrast/smile.webp) · [9.36초](screenshots/m1_contrast/title.mp4) | 한글 CI와 시작 버튼, 귀·앞발·눈 변화 확인 | 치즈가 빵을 건네는 순간에 시선이 가는지는 첫 사용자 확인이 필요하다. |
| 마을 | [풍경](screenshots/m1_contrast/town.webp) · [드래그 28.96초](screenshots/m1_contrast/town.mp4) | 카메라 이동과 주변 구역 보강 확인. 배경이 채워지기 전 비어 보이는 구간이 있다. | 빈 공간을 누르거나 이동을 멈추는지 실기기 관찰이 필요하다. |
| 산책 | [걷기](screenshots/m1_contrast/stroll.webp) · [34.64초](screenshots/m1_contrast/stroll.mp4) | **보류**. 관측 375프레임, 진행 방향 오차 45° 초과 5/219, 최댓값 73.39° | 꼬리·귀 반응은 보인다. 선회 때 몸 방향부터 맞춘 뒤 재검수한다. |
| 배달 | [배달](screenshots/m1_contrast/delivery.webp) · [35.32초](screenshots/m1_contrast/delivery.mp4) | **보류**. 관측 355프레임, 오차 45° 초과 12/261, 최댓값 179.28° | 짐을 든 상태는 확인했다. 교차 지점에서 뒷걸음처럼 보이는 구간이 있다. |
| 우체통 | [트레이](screenshots/m1_contrast/tray.webp) · [선택](screenshots/m1_contrast/ghost.webp) · [배치](screenshots/m1_contrast/placed.webp) · [6.52초](screenshots/m1_contrast/deco.mp4) | 한 번 선택해 미리보기 후 장면과 배치 기록에 반영됨 | 가격 확인과 취소 위치를 처음부터 찾는지는 미확인이다. |

추가 보행 판정은 앞뒤 각 1프레임에 0.025칸 이상 이동하고 두 걸음의 방향 차가 45° 이내인 같은 상태에서 실제로 들어온 방향과 몸의 각을 비교했다. 실내 상태와 중복 프레임은 세지 않았다. 9프레임 기준의 기존 회귀 검사도 유지한다.

### #153 병합과 5초 확인 영상

[PR 재검사](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49878222486/job/153718164322)는 21개 검사와 283개 단위 테스트를 통과했다. GitHub에서도 ‘건물’ 12개 조건의 최저는 8.22 대 1이었다. #155를 포함한 [병합 커밋 172e082](https://github.com/kkssn55/cheese-cat-bakery/commit/172e082ffa933df5a911ff96e30dff3fdd038fdd)의 파일 트리 `f75fa0e`를 확인했다.

| 화면 | 연속 구간 | 확인한 동작 |
|---|---|---|
| [타이틀 5초](screenshots/m1_contrast/title_5s.mp4) | 원본 0–5초 | 눈을 감았다 뜨고 앞발과 빵이 움직인다. 한글 CI와 시작 버튼은 제자리에 있다. |
| [산책 5초](screenshots/m1_contrast/stroll_5s.mp4) | 원본 2–7초 | 중앙의 흰 고양이가 광장을 벗어나 길을 따라간다. 몸 방향 전환 전체는 위 34.64초 영상에서 검수한다. |

두 파일은 `b648762` 실제 게임 녹화에서 연속 구간만 잘랐다. 768×432 H.264, 소리 없이 각 5.000초, 25fps로 인코딩한 125프레임이다. 재생 속도는 바꾸지 않았다.

### 컷 6 실동선 · main 172e082

1280×720 Chromium 터치 입력으로 확인했다. [화분을 놓은 뒤](screenshots/m1_cut6/pot.webp) 목록을 닫고 [꾸미기 보상](screenshots/m1_cut6/back.webp)을 수령했다. [편집기의 자랑 카드](screenshots/m1_cut6/custom_card.webp)는 온보딩에 기록되지 않는다. [메뉴의 내 고양이 카드](screenshots/m1_cut6/profile.webp) 그림을 읽은 뒤 카드와 완료 기록이 생겼고, 닫기 → 메뉴 → [마을](screenshots/m1_cut6/village.webp) 순으로 이동했다. 두 번 모두 페이지 오류 0건이다. 프로필 카드가 생성될 때까지 공유나 구매를 요구하지 않았다. 미리보기를 빨리 열면 직전 안내가 잠시 그림 위에 남는 경우가 있어 별도 보류한다. 전체 조작 수는 [첫 3분 검수표](first-three-minutes.md)에서 다룬다.

### 타이틀 3장과 산책 4프레임

아래 시각은 위 5초 파일의 시작을 0으로 센 값이다. 25fps에서 해당 번호의 화면을 PNG로 추출했다. 보간하거나 동작 순서를 바꾸지 않았다. 각 링크는 HUD를 포함한 768×432 전체 화면이다.

| 대상 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| 치즈 | [0.00초 · 0](screenshots/m1_contrast/title_pose_1.png) | [0.40초 · 10](screenshots/m1_contrast/title_pose_2.png) | [1.40초 · 35](screenshots/m1_contrast/title_pose_3.png) | — |
| 산책 고양이 | [2.44초 · 61](screenshots/m1_contrast/stroll_pose_1.png) | [2.64초 · 66](screenshots/m1_contrast/stroll_pose_2.png) | [2.84초 · 71](screenshots/m1_contrast/stroll_pose_3.png) | [3.12초 · 78](screenshots/m1_contrast/stroll_pose_4.png) |

![치즈가 눈을 감았다 뜰 때 양쪽 앞발과 트레이도 움직인다](screenshots/m1_contrast/title_detail.png)

![산책 중인 흰 고양이가 길을 따라가며 발 간격을 바꾸는 네 시점](screenshots/m1_contrast/stroll_detail.png)

두 띠는 위 PNG와 같은 시점에서 고정 영역만 잘라 나란히 놓았다. 산책은 카메라가 따라가는 0.68초 구간이다. 길과 둥근 광장 경계가 뒤로 이동하고 발의 간격이 변한다. 흰 고양이와 길의 명도 차가 작아 작은 화면에서 발끝이 흐리게 보인다. 방향 전환과 접지 판정에는 앞의 장시간 기록을 함께 쓴다.

## 3D 마을 여섯 항목 전후 비교

**왼쪽은 [#110 병합본](https://github.com/kkssn55/cheese-cat-bakery/commit/71e5950a2ce175cc7ee3d0f52a353dcc203705e2), 오른쪽은 [#153 병합본](https://github.com/kkssn55/cheese-cat-bakery/commit/172e082ffa933df5a911ff96e30dff3fdd038fdd)**이다. #130 재검수에서 불합격한 마을을 기준으로 누적 변화를 비교했다. 두 버전 모두 Chromium의 실제 WebGL 마을에서 찍었다. 이미지 한 쌍은 좌우 각각 852×393 또는 640×360이다. 화면을 늘리거나 글자를 덧붙이지 않았다.

[852 여섯 쌍 한 장으로 보기](screenshots/m1_town6/six-852.webp) · [640 여섯 쌍 한 장으로 보기](screenshots/m1_town6/six-640.webp)

| 순서 | 확인 대상 | 852×393 | 640×360 | 판정과 관찰 |
|---|---|---|---|---|
| 1 | 카메라와 왼쪽 아래 절단면 | [852](screenshots/m1_town6/01-edge-852.webp) | [640](screenshots/m1_town6/01-edge-640.webp) | 통과. 바깥으로 가장 멀리 당겨도 정류장·공원이 남고 흙 수직면이 보이지 않는다. |
| 2 | 외곽 숲과 언덕 | [852](screenshots/m1_town6/02-hills-852.webp) | [640](screenshots/m1_town6/02-hills-640.webp) | 부분 개선. 농장 뒤 직선이 경사와 수목으로 이어진다. 북서 능선의 큰 단색 면과 접히는 경계가 남았다. |
| 3 | 파스텔 하늘 | [852](screenshots/m1_town6/03-sky-852.webp) | [640](screenshots/m1_town6/03-sky-640.webp) | 낮·밤 이미지 전환 확인. 넓은 단색 여백은 사라졌다. 640의 도감 알림 꼬리가 하단 퀘스트 쪽으로 붙어 여백은 보류한다. |
| 4 | 입체 나무와 소품 | [852](screenshots/m1_town6/04-park-852.webp) | [640](screenshots/m1_town6/04-park-640.webp) | 부분 개선. 나무의 두께와 연못 주변 군집이 보인다. 주인공은 아직 2D이고 3D 손님과 밝기가 다르다. |
| 5 | 바닥과 따뜻한 조명 | [852](screenshots/m1_town6/05-bakery-852.webp) | [640](screenshots/m1_town6/05-bakery-640.webp) | 꽃무늬가 줄어 길과 마당이 읽힌다. 밤에는 회색 고양이 발끝과 돌길의 대비가 약하다. |
| 6 | 이동 경로와 선물 | [852](screenshots/m1_town6/06-crossing-852.webp) | [640](screenshots/m1_town6/06-crossing-640.webp) | 문 앞 선물이 빠지고 길이 열린다. 접지 간격은 표본 통과, 급회전 직후 보는 방향과 보행은 별도 보류한다. |

### 같은 조건으로 다시 보는 방법

- 두 리비전 모두 `tools/town_audit.mjs`의 후반 저장 조건으로 모든 구역을 열었다. 브라우저 시계와 게임의 실제 시계 설정을 2026-12-17 한국 시간 낮 12시와 밤 10시에 맞췄다. 같은 난수 시작값을 사용했다. 버전별 보행 인원과 프레임 속도가 달라 같은 인물의 위치까지 일치하지는 않는다.
- 852는 좌우 59, 아래 21 CSS px을 남겼다. 640은 inset 0이다. 3D 준비, 미리보기 완료, 첫 30프레임을 확인한 후 같은 카메라 요청을 각 버전의 `clampPan`에 통과시켰다. 순서대로 (x, z, 배율)은 (-99, 99, 0.8), (-99, -99, 1.12), (-99, -99, 0.8), (-10, 13.5, 1.45), (-9.5, -6, 1.4), (-9.5, -0.95, 1.82)다.
- 1번의 실제 카메라 중심은 이전 두 조건 모두 (-38, 27)이다. 수정 후 852는 (-9.90, 6.36), 640은 (-12.40, 6.36)이다. 카메라 이동 한계가 달라 가장자리에서 구도가 바뀐다.
- 초기 장면에서 읽은 GLB는 111종에서 118종이 됐다. 수정본에서 외곽 오브젝트 21개, 산책·배달 고양이 각각 11개 본과 주인공의 `chef_cat_orange` 스티커를 확인했다. 실기기 속도와 온도, 재미는 이 검사에서 판정하지 않았다.

### 접지점 간격과 보행

낮 장면과 별도의 주간 실행에서 문 앞 (-9.5, -1, 2.06)과 광장 (12.5, -3.1, 1.82)을 각각 56프레임씩 확인했다. 매 프레임 `townState().movers`에 기록된 **모든 이동체 쌍**을 비교했다. 카메라 안에 보이는 쌍으로 한정한 값은 아니다. 두 중심 거리에서 [수레 반경 0.55와 나머지 반경 0.36](https://github.com/kkssn55/cheese-cat-bakery/blob/172e082ffa933df5a911ff96e30dff3fdd038fdd/www/js/game/town_paths.js#L5-L7)을 각각 뺐다. 이전 좌표가 소수 셋째 자리까지여서 합산 오차 0.002칸을 넘는 침범만 셌다.

| 크기 | 문 앞 침범 프레임 전 → 후 | 광장 침범 프레임 전 → 후 | 전체 침범 쌍 / 검사 쌍 전 → 후 |
|---|---:|---:|---:|
| 852 | 56/56 → 0/56 | 56/56 → 0/56 | 335/13,599 → 0/6,644 |
| 640 | 56/56 → 0/56 | 13/56 → 0/56 | 107/16,184 → 0/6,589 |

초기 이동체 수는 18에서 12로 줄었다. **181/224 → 0/224**는 정해진 표본의 접지 간격 결과다. 2D 실루엣의 모든 겹침, 고정물 관통, 화면 전환 순간과 모든 경로의 안전을 보증하지 않는다. 회전 직후의 방향 오차는 [산책](screenshots/m1_contrast/stroll.mp4)과 [배달](screenshots/m1_contrast/delivery.mp4)에서 따로 추적한다.

### 추가 비교

| 확인 장면 | 852×393 | 640×360 |
|---|---|---|
| 북서쪽 밤하늘 | [852](screenshots/m1_town6/night-852.webp) | [640](screenshots/m1_town6/night-640.webp) |
| 밤의 빵집 조명 | [852](screenshots/m1_town6/night-bakery-852.webp) | [640](screenshots/m1_town6/night-bakery-640.webp) |
| 광장 선물과 동선 | [852](screenshots/m1_town6/gift-852.webp) | [640](screenshots/m1_town6/gift-640.webp) |
| 광장 입구 가로등과 쉼터 | [852](screenshots/m1_town6/plaza-852.webp) | [640](screenshots/m1_town6/plaza-640.webp) |
| 농장 울타리와 수레 길 | [852](screenshots/m1_town6/farm-852.webp) | [640](screenshots/m1_town6/farm-640.webp) |
| 이웃 집 울타리와 진입로 | [852](screenshots/m1_town6/homes-852.webp) | [640](screenshots/m1_town6/homes-640.webp) |
| 입간판과 고양이 이름표 | [852](screenshots/m1_town6/gate-852.webp) | [640](screenshots/m1_town6/gate-640.webp) |
| 정류장 패널과 제목 | [852](screenshots/m1_town6/station-852.webp) | [640](screenshots/m1_town6/station-640.webp) |

정류장 패널만 #151과 같은 트리에서 촬영한 이전 화면과 #153의 `b648762` 화면을 사용했다. 6번 입구와 광장 자료는 선물 위치 비교용이다. 이전 세 곳에서 수정 후 한 위치에 하나씩 보여 주도록 바뀌었다.

### 640 꾸미기 탭 회귀 · #153 병합본 → #156

[병합본의 실패](https://github.com/kkssn55/cheese-cat-bakery/actions/runs/49885258558/job/153731560981)는 ‘건물’ 선택 글자 4.10 대 1이다. 실패한 실행은 이미지 파일을 남기지 않았다. 같은 Chrome 160.0.8195.19에서 다시 찍은 이전 화면은 10.28이므로 당시 캡처와 구분한다. 이전 커밋에서 4.10의 정확한 원인은 미확정이다.

| 화면 | 640×360 수정 전후 | 수정 후 직접 누르기 | 확인한 변화 |
|---|---|---:|---|
| 마을 트레이 | [전후](https://github.com/kkssn55/cheese-cat-bakery/blob/630e3857df4d4b762d2048978d19a65bdecfbda8/docs/screenshots/m1_ink/deco-640.webp) | 15.15 | 선택 글자와 밑줄이 짙어졌다. 첫 프레임부터 트레이가 불투명하다. |
| 꾸미기 상점 | [전후](https://github.com/kkssn55/cheese-cat-bakery/blob/630e3857df4d4b762d2048978d19a65bdecfbda8/docs/screenshots/m1_ink/shop-640.webp) | 15.03 | 분류를 누를 때 창 전체가 다시 열려 투명해지던 동작을 본문 교체로 바꿨다. |

중간 수정본은 글자만 진하게 한 뒤에도 상점 전환에서 3.87까지 떨어졌다. 창 유지 후 같은 크기에서 12회 반복해 누른 직후와 정지 상태의 대비를 각각 확인했다. [#156 수정본](https://github.com/kkssn55/cheese-cat-bakery/pull/156)의 로컬 인터페이스 검사에서 160줄 최저 5.12, 터치 1,069회, 9조건 최소 44 CSS px, 트레이 최소 49.9 CSS px이었다. 기존 기준 4.5와 12조건을 유지하고 직접 누르기 2조건을 추가했다.
