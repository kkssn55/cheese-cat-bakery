# 치즈냥 베이커리 손그림 UI 검수표

대상 앱은 `com.studioashbell.cheesecatbakery`의 iOS와 Android 빌드다. 첫 화면부터 본점까지 같은 가로 무대와 회전한 터치 좌표를 사용한다.

치즈가 빵을 들고 서 있는 장면을 먼저 보여 준다. 첫 실행에는 다음 목표 한 개가 보인다. 목표를 누르면 현재 할 일과 다음 순서, 진행 화면으로 가는 버튼이 열린다. 진행도에 따라 상점과 이벤트가 오른쪽에 추가된다. 꾸미기에서는 상품을 고르면 하단 트레이가 접히고 배치 미리보기, 확정, 취소 조작만 남는다.

## 참고 화면에서 고른 요소

한국 App Store의 공개 소개와 홍보 스크린샷을 먼저 비교했다. 아래는 치즈냥에 맞춰 선택한 디자인 방향이다. 제시된 다른 게임의 그림을 가져오거나 리텐션 효과를 측정하지 않았다.

| 게임·출처 | 가져올 요소 | 적용 화면 | 버릴 요소 |
| --- | --- | --- | --- |
| [고양이와 스프](https://apps.apple.com/kr/app/id1581431235) | 동물의 행동이 먼저 보이는 구도 | 치즈와 오븐이 있는 메인 | 세로로 긴 목록 |
| [말랑 타운](https://apps.apple.com/kr/app/id6443920392) | 가로 화면 가장자리 조작부 | 양쪽 재화·메뉴 | 양쪽에 여러 알림 유지 |
| [두근두근타운](https://apps.apple.com/kr/app/id6746151928) | 활동 중 필요한 조작만 노출 | 꾸미기와 사진 | 상시 조이스틱 |
| [타운십](https://apps.apple.com/kr/app/id638689075) | 바로 할 일 하나를 그림 가까이에 | 첫 빵, 퀘스트 | 동시에 뜨는 주문 말풍선 |
| [헤이데이](https://apps.apple.com/kr/app/id506627515) | 물건 그림에 붙은 가격표 | 상점 카드 | 과도한 판촉 표시 |
| [동물의 숲 포켓 캠프](https://apps.apple.com/kr/app/id6547834967) | 모은 그림을 격자로 정리 | 앨범 | 작은 세로형 탭 |
| [쁘띠플래닛](https://apps.apple.com/kr/app/id6776621908) | 장면 아래의 물건 선택 줄 | 트레이와 배치 미리보기 | 너무 많은 칸 동시 노출 |
| 젤리의 마을 | 한국 스토어에서 동일 제목 확인 보류 | 미적용 | 비슷한 이름의 다른 게임을 근거로 사용하지 않음 |
| [UIBowl](https://uibowl.io/game) | 가로 화면과 구성 요소를 나눠 대조 | 프레임과 버튼 상태 | 공개 분류까지만 확인했다. 세부 화면은 접근 제한으로 비교에서 제외했다. |

## 원본과 적용 위치

첨부 PNG의 픽셀을 재단하고 그림 바깥 흰 종이만 투명하게 처리했다. 내부의 밝은 반사광과 종이 무늬를 남긴다. 글자·가격·진행도·선택·배지는 현재 게임 상태에 따른다. 인쇄된 세 번째 칸이나 알림 점이 실제 상태와 다를 때는 같은 시트의 빈 칸을 쓴다.

| 원본 ZIP | 파일 이름 | 사용처 |
| --- | --- | --- |
| `cheese-cat-ui-sheets-8.zip` | popup, buttons, tray, currency | 팝업·앨범·공유 카드 배경, 4색 버튼의 기본·누름, 6칸 트레이, 지갑 |
| 〃 | quest, shop, speech, tabs | 4개 목표와 상태, 상품·가격, 손님 말풍선과 안내, 일반·선택 탭 |
| `cheese-cat-ui-sheets2-8.zip` | progress, toggles, inventory, gacha | 진행도와 애정도, 설정 스위치, 보유·잠금 칸, 고정 선물의 금색 리본 |
| 〃 | events, profile, attendance, settings | 이벤트 배너, 프로필, 출석 도장과 오늘 표시, 설정 패널 |
| `cheese-cat-ui-sheets3-8.zip` | rewards, levelup, tutorial, pins | 보상, 레벨업, 첫 실행 안내, 잠금·고양이·빵집 지도 핀 |
| 〃 | dialogue, ranking, friend, offline | 대화창, 순위 행, 이웃 카드, 오프라인 보상 |
| `cheese-cat-shop-bg.zip` | interior_bg, village_plaza_bg | 가게 전경 아래 배경, 마을 진입 로딩. 배치 중에는 조작 가능한 기존 3D 마을을 유지한다. |
| 〃 | loading, gacha_bg | 기존 로딩 CI 뒤의 배경, 출석 화면의 왼쪽 셰프와 빵집 부분 |

현재 판매 목록에 확률 상품이 없고, `AGENTS.md`와 `tools/gpt_art2.test.mjs`가 확률 기계의 앱 배포를 막는다. 기계와 뽑기 공을 제외했다. 가챠 화면·결제·보상 규칙을 추가하지 않았다. 원본은 [art/gpt/interface](../art/gpt/interface)에 보관하고 앱에는 재단된 WebP만 넣었다.

평상시 재화바, 트레이와 지도 핀의 그림에만 낮은 채도와 부드러운 명도를 적용한다. 글자와 실제 물건 그림은 따로 유지한다. 팝업과 이벤트, 공유 이미지에는 원래의 선명한 리본과 장식을 쓴다. 상점 가격은 아래 종이표, 본문은 내부 점선 안쪽, 제목은 상단 매듭 아래에 놓는다. 카드에 이름을 넣는 선택은 기본으로 꺼 두고, 미리보기와 저장 그림에 같은 선택을 쓴다.

## 재현

```bash
node tools/ui_sheets.mjs
node tools/mobile_qa_test.mjs
UI_SHOTS=./review-shots node tools/interface_test.mjs
npm test
```

`tools/ui_sheets.mjs`는 기존 개발 의존성인 sharp를 사용한다. 재단 결과는 [www/assets/img/interface](../www/assets/img/interface)에만 쓴다. 테스트용 Chromium의 저장값은 해당 실행에서만 사용한다. `UI_SHOTS`를 생략해도 브라우저 검사를 실행한다. 매장 안 손님 위치와 수익 시계, 날짜에 따른 장식은 캡처마다 달라질 수 있다.
