# 고양이 전수 대조표 · 교체 보류

대상 앱 `com.studioashbell.cheesecatbakery`

**판정일 2026-12-16 · 교체 승인 0건.** #129까지의 통합 검수 트리 `7f7f9504f628`에 개발 중인 UI와 교감 동작을 얹은 브라우저 검수본이다. main의 출시 상태나 #140의 동작을 뜻하지 않는다. 캐릭터 원화와 모델은 비교 중 바꾸지 않았다. 신규 앨범 그림, 유료 생성, 공개 홍보 자료는 포함하지 않는다.

## 먼저 볼 증거

화면 | 관찰
---|---
[본점 4명](screenshots/character_qa/staff_bakery.webp) · [직원·알바 9종](screenshots/character_qa/team_1.webp) · [초코 모집](screenshots/character_qa/staff_hire2.webp) | 직원 초코는 짙은 털 위 점눈 묻힘, 삼색이는 안경·무늬가 축소에서 뭉친다. [삼색이 모집](screenshots/character_qa/staff_hire.webp)에서 모자·안경 위치 확인.
[털색 5종](screenshots/character_qa/swatches_1.webp) · [조합 몸통 6종](screenshots/character_qa/bodies_1.webp) · [검은색 교감](screenshots/character_qa/pet_choco.webp) · [삼색 교감](screenshots/character_qa/pet_calico.webp) | 버튼과 교감의 일관성만 확인하면 검은색과 흰색의 오매핑을 놓친다. 저장 키, 버튼명, 몸통도 대조했다.
[꼬마 회색 3D](screenshots/character_qa/glb_3.webp) · [앞 이외 3방향](screenshots/character_qa/glb_side.webp) | 검붉은 표면이 여러 각도에서 보인다. 원본·재질·UV 중 원인은 미확정. 새 모델 주문 전 내보내기와 텍스처부터 비교한다.
[도감 진입](screenshots/character_qa/guests_index.webp) · [스크롤 1](screenshots/character_qa/dex_1.webp) · [스크롤 2](screenshots/character_qa/dex_2.webp) · [스크롤 3](screenshots/character_qa/dex_3.webp) · [스크롤 4](screenshots/character_qa/dex_4.webp) | 31개 손님 도감 그림 디코드 확인. 아래 판정은 손님 원화 보드도 함께 비교했다.

## 판정과 분모

기준은 파스텔 크레용 입자와 부드러운 갈색 선, 작은 점눈, 볼터치, 짧고 둥근 체형이다. 이름·털색·무늬가 같은 개체로 읽혀야 한다. 3D는 작은 눈, 부드러운 재질과 접지, 의상·무늬 대응을 본다. 썸네일은 실제 축소 크기의 대비·식별성·장식 침범을 따로 본다. 판정은 육안 선별이며 원본 제작 도구나 작가를 판별한 결과가 아니다.

각 칸은 **Pass 수 / Fail 수**다. — 는 그 역할에 화면이 없다는 뜻이며 합격으로 세지 않는다. 한 캐릭터의 다른 표현과 같은 이름의 별도 슬롯을 구분했다. 열과 행을 합산해 고유 캐릭터 수로 읽을 수 없다.

범위 | 2D | 교감 | 3D | 썸네일
---|---|---|---|---
내 고양이 5개 선택 | 3 / 2 | 3 / 2 | 0 / 5 | 3 / 2
직원 4·알바 5 | 5 / 4 | — | — | 2 / 7
손님 27·마롱 1·비밀 3 | 7 / 24 | — | — | 26 / 5
마을 고양이형 모델 29개 | — | — | 6 / 23 | 아래 개별 판정
고양이 관련 소품·건축 27개 | — | — | 용도 구분 | 아래 개별 판정

## 내 고양이 · 이름이 같은 직원과 구분

실제 교감은 5종 모두 `2.5d`다. 별도로 로드한 전용 모델 2개는 외형이 달라 보류, 나머지 3개는 등록 파일이 없어 Fail이다. 마을의 `MY_CAT_STICKER`는 털색과 무관하게 `chef_cat_orange`로 고정된다. 따라서 **마을 내 고양이 3D 대응은 5종 모두 Fail**이다. 아래 교감 판정은 정지 화면의 외형이며 모션·프레임 성능의 승인이 아니다.

저장 키 · 선택 | 2D | 교감 | 3D | 썸네일 | 근거 · 사유 | 화면
---|---|---|---|---|---|---
치즈냥이 `cheese` | Pass | Pass | **Fail** | Pass | `cheese → cheese` F | [교감](screenshots/character_qa/pet_cheese.webp) · [pet_cat.glb](screenshots/character_qa/model_cheese.webp)
흰냥이 `milk` | **Fail** | **Fail** | **Fail** | **Fail** | `milk → cream` F | [교감](screenshots/character_qa/pet_milk.webp) · `pet_cat_milk.glb` 없음
삼색이 `calico` | Pass | Pass | **Fail** | Pass | `calico → calico` F | [교감](screenshots/character_qa/pet_calico.webp) · `pet_cat_calico.glb` 없음
검은냥이 `choco` | **Fail** | **Fail** | **Fail** | **Fail** | `choco → tuxedo` F | [교감](screenshots/character_qa/pet_choco.webp) · `pet_cat_choco.glb` 없음
회색 태비 `grey` | Pass | Pass | **Fail** | Pass | `grey → grey` F | [교감](screenshots/character_qa/pet_grey.webp) · [pet_cat_grey.glb](screenshots/character_qa/model_grey.webp)

몸통 원화는 6개다. 흰색과 검은색 전용이 없고 크림과 턱시도는 자체 색으로는 유효하다. 이 둘의 **잘못된 대체 연결**을 본래의 크림·턱시도 품질과 구분한다. 샴은 손님 전용이며 몸통·교감 선택지가 아니다.

몸통 | 2D 기본 조합 | 원본 · 크기 | 증거
---|---|---|---
치즈 `cheese` | Pass · 기본 모자·목도리, 점눈과 볼 유지 | `mycat/body/cheese.webp` 418×413 | [1행 1열](screenshots/character_qa/bodies_1.webp)
크림 `cream` | Pass · 기본 모자·목도리, 점눈과 볼 유지 | `mycat/body/cream.webp` 415×413 | [1행 2열](screenshots/character_qa/bodies_1.webp)
회색 태비 `grey` | Pass · 기본 모자·목도리, 점눈과 볼 유지 | `mycat/body/grey.webp` 415×411 | [1행 3열](screenshots/character_qa/bodies_1.webp)
턱시도 `tuxedo` | Pass · 기본 모자·목도리, 점눈과 볼 유지 | `mycat/body/tuxedo.webp` 420×415 | [1행 4열](screenshots/character_qa/bodies_1.webp)
삼색이 `calico` | Pass · 기본 모자·목도리, 점눈과 볼 유지 | `mycat/body/calico.webp` 416×414 | [2행 1열](screenshots/character_qa/bodies_1.webp)
밀크티 `milktea` | Pass · 기본 모자·목도리, 점눈과 볼 유지 | `mycat/body/milktea.webp` 419×414 | [2행 2열](screenshots/character_qa/bodies_1.webp)

## 직원과 아르바이트생

고유 이름·역할은 `www/js/data/staff.js`와 `www/js/data/meta.js`에서 읽었다. 직원은 교감 대상이 아니다. 모집 화면은 [첫 줄](screenshots/character_qa/staff_hire.webp) · [두 번째 줄](screenshots/character_qa/staff_hire2.webp) · [알바 전체](screenshots/character_qa/helper_hire.webp) 참조. 알바 상단 장식은 먼저 배치 수정으로 해결하고 원화 문제와 따로 재판정한다.

대상 | 2D | 교감 | 3D | 썸네일 | 사유 | 원본과 화면
---|---|---|---|---|---|---
밀크 `milk` | Pass | — | — | Pass | 우유병·하늘색 모자와 분홍 볼, 점눈이 작은 화면에서도 구분됨. | `cats/milk.png` 317×320 [1행 1열](screenshots/character_qa/team_1.webp)
삼색이 `calico` | **Fail** | — | — | **Fail** | 안경·갈색과 주황 반점은 구분됨. 안경과 눈 선이 겹치고 주황·갈색 경계의 거친 입자가 축소에서 뭉침. 사용자 지적 포함 재검수. | `cats/calico.png` 320×310 [1행 2열](screenshots/character_qa/team_1.webp)
초코 `choco` | **Fail** | — | — | **Fail** | 분홍 리본은 선명하나 짙은 털 위의 검은 점눈이 묻히고 밝은 반사점과 눈가 선이 부각됨. 털 명도와 눈 주변 대비를 함께 보정. | `cats/choco.png` 320×285 [1행 3열](screenshots/character_qa/team_1.webp)
크림 `cream` | Pass | — | — | Pass | 밝은 털에 작은 눈·살구 볼·빨간 스카프, 기본과 표정 9종의 얼굴 중심 일치. | `cats/cream.png` 310×320 [1행 4열](screenshots/character_qa/team_1.webp)
라떼 `latte` | Pass | — | — | **Fail** | 거품기와 갈색 모자, 볼터치가 정본에 가까움. 모집 카드 상단 장식에 모자가 들어감. | `cats/helper_latte.webp` 309×320 [2행 1열](screenshots/character_qa/team_1.webp)
모카 `mocha` | Pass | — | — | **Fail** | 푸른 모자·안경과 앞치마의 역할이 읽힘. 모집 카드 상단 리본과 모자가 맞닿음. | `cats/helper_mocha.webp` 296×320 [2행 2열](screenshots/character_qa/team_1.webp)
베리 `berry` | Pass | — | — | **Fail** | 분홍 모자·케이크·옅은 볼터치가 분명함. 카드에서 모자와 장식 충돌. | `cats/helper_berry.webp` 294×320 [2행 3열](screenshots/character_qa/team_1.webp)
민트 `mint` | **Fail** | — | — | **Fail** | 삼색이 원본의 색상 변환. 안경·포즈가 같고 초록빛 털이 강함. 모집 카드 상단 장식과 겹침. | `calico tint` [2행 4열](screenshots/character_qa/team_1.webp)
별이 `star` | **Fail** | — | — | **Fail** | 치즈 원본 색상 변환으로 보라색 줄무늬와 소품 채도가 높음. 모집 카드 상단 장식과 겹침. | `cheese tint` [3행 1열](screenshots/character_qa/team_1.webp)

## 손님과 특별 캐릭터

도감 슬롯은 `www/js/data/customers.js`의 고양이·셰프·마롱·비밀 손님이다. 마을 보행에 쓰이는 스티커 묶음은 `www/js/ui/town.js`의 `WALKER_STICKERS`에 열두 개가 등록돼 있다. 마롱도 별도의 평면 그림이다. **Fail**로 쓴 3D는 이 보행 후보가 아직 2D인 경우다. 모든 후보가 동시에 출현한다는 뜻은 아니다.

대상 | 2D | 교감 | 3D | 썸네일 | 근거 · 사유 | 원본과 화면
---|---|---|---|---|---|---
회색 줄무늬 고양이 `cat_grey_tabby` | **Fail** | — | **Fail** | Pass | 줄무늬는 선명하나 반실사 그라데이션과 가는 회색 선, 볼터치 약함. | `stickers/tabby_cat_grey.webp` 221×269 [1행 1열](screenshots/character_qa/guests_1.webp)
크림 고양이 `cat_cream` | **Fail** | — | **Fail** | Pass | 노란 앞치마는 읽히지만 볼·수염선이 옅고 털결이 정본과 다름. | `stickers/cream_cat_apron.webp` 222×261 [1행 2열](screenshots/character_qa/guests_1.webp)
초코 고양이 `cat_brown` | **Fail** | — | **Fail** | Pass | 파랑 체크 앞치마는 보임. 갈색 평면과 붉은 그림자, 볼터치·입자 부족. 직원 초코와 분리. | `stickers/brown_cat_gingham.webp` 223×261 [1행 3열](screenshots/character_qa/guests_1.webp)
리본 흰 고양이 `cat_white_bow` | **Fail** | — | **Fail** | Pass | 분홍 리본이 식별됨. 흰 털의 얇은 윤곽과 투명한 볼이 정본과 다름. | `stickers/white_cat_bow.webp` 226×264 [1행 4열](screenshots/character_qa/guests_1.webp)
셰프 치즈냥 `chef_orange` | **Fail** | — | — | Pass | 앞치마가 보이나 긴 체형·가는 선·작은 표정. 마을에서 내 고양이 대역으로 사용. | `stickers/chef_cat_orange.webp` 216×320 [2행 1열](screenshots/character_qa/guests_1.webp)
셰프 흰냥 `chef_white` | **Fail** | — | — | Pass | 분홍 앞치마·셰프 모자 구분. 몸통이 길고 볼·얼굴선이 옅음. | `stickers/chef_cat_white.webp` 223×320 [2행 2열](screenshots/character_qa/guests_1.webp)
셰프 까만냥 `chef_black` | **Fail** | — | — | **Fail** | 검은 털과 눈의 대비가 낮아 도감에서 표정이 사라짐. | `stickers/chef_cat_black.webp` 218×320 [2행 3열](screenshots/character_qa/guests_1.webp)
셰프 삼색냥 `chef_calico` | **Fail** | — | — | Pass | 다색 이마와 민트 앞치마 식별. 긴 몸과 매끈한 명암이 직원 삼색이와 다름. | `stickers/chef_cat_calico.webp` 217×320 [2행 4열](screenshots/character_qa/guests_1.webp)
턱시도 고양이 `cat_tuxedo` | **Fail** | — | **Fail** | Pass | 검흰 배색은 명확. 렌즈처럼 붉은 눈·진한 매끈한 검정 면. | `stickers/tuxedo_cat.webp` 208×288 [3행 1열](screenshots/character_qa/guests_1.webp)
샴 고양이 `cat_siamese` | **Fail** | — | **Fail** | **Fail** | 샴의 얼굴 마스크와 눈이 뭉침. 꼬리와 몸의 명암이 짙고 가는 선. | `stickers/siamese_cat.webp` 208×288 [3행 2열](screenshots/character_qa/guests_1.webp)
오드아이 고양이 `cat_odd_eye` | **Fail** | — | **Fail** | Pass | 두 눈의 색 구분 가능. 파랑·노랑 홍채가 점눈보다 강하고 털 끝이 가늘음. | `stickers/odd_eye_white_cat.webp` 230×285 [3행 3열](screenshots/character_qa/guests_1.webp)
복슬 크림 고양이 `cat_fluffy` | **Fail** | — | — | Pass | 조개빵 형태는 보임. 긴 털 끝과 촘촘한 그라데이션이 정본보다 복잡함. | `stickers/fluffy_cream_cat.webp` 240×287 [3행 4열](screenshots/character_qa/guests_1.webp)
접힌귀 고양이 `cat_fold` | **Fail** | — | — | Pass | 접힌 귀·프레첼은 명확. 볼 색이 약하고 무릎의 하이라이트가 매끈함. | `stickers/fold_cat_pretzel.webp` 221×243 [1행 1열](screenshots/character_qa/guests_2.webp)
거품기 치즈냥 `cat_ginger_whisk` | **Fail** | — | — | Pass | 거품기는 읽힘. 네 발 옆모습·가는 털선·다리 비율 이질감. | `stickers/ginger_cat_whisk.webp` 267×245 [1행 2열](screenshots/character_qa/guests_2.webp)
나비넥타이 회색냥 `cat_grey_bow` | **Fail** | — | **Fail** | Pass | 파랑 리본·실루엣 구분. 길쭉한 목과 평면 회색 털, 약한 볼. | `stickers/grey_cat_bowtie.webp` 215×271 [1행 3열](screenshots/character_qa/guests_2.webp)
벵갈 고양이 `cat_bengal` | **Fail** | — | — | Pass | 무늬와 빵이 식별됨. 검은 반점 밀도가 높고 네 발 몸통이 김. | `stickers/bengal_cat_croissant.webp` 248×250 [1행 4열](screenshots/character_qa/guests_2.webp)
은빛 줄무늬 고양이 `cat_silver_tabby` | **Fail** | — | — | Pass | 줄무늬·과자 구분. 날카로운 줄무늬와 평활한 그림자. | `stickers/silver_tabby_cookie.webp` 220×248 [2행 1열](screenshots/character_qa/guests_2.webp)
페르시안 고양이 `cat_persian` | **Fail** | — | **Fail** | Pass | 복슬 실루엣·볼은 양호. 잔털선 과다, 크레용 선보다 옅은 수채 질감. | `stickers/persian_white.webp` 257×229 [2행 2열](screenshots/character_qa/guests_2.webp)
랙돌 고양이 `cat_ragdoll` | **Fail** | — | **Fail** | Pass | 귀와 얼굴 마스크 구분. 회청 그라데이션·볼 색 약함. | `stickers/ragdoll_grey.webp` 196×260 [2행 3열](screenshots/character_qa/guests_2.webp)
파랑 바이컬러 고양이 `cat_bicolor` | **Fail** | — | **Fail** | Pass | 흰 코 무늬는 보임. 가는 털선과 매끈한 푸른 꼬리. | `stickers/blue_bicolor_cat.webp` 248×258 [2행 4열](screenshots/character_qa/guests_2.webp)
긴털 줄무늬 고양이 `cat_longhair` | **Fail** | — | **Fail** | Pass | 긴 꼬리는 식별됨. 현실적인 다리 비율·날카로운 잔털선. | `stickers/longhair_tabby.webp` 295×280 [3행 1열](screenshots/character_qa/guests_2.webp)
아기 고양이 `cat_baby` | Pass | — | — | Pass | 곰 인형·쪽쪽이와 점눈·크레용 볼 표현이 일치. | `guest_cats/baby_cat.webp` 304×320 [3행 2열](screenshots/character_qa/guests_2.webp)
학생 고양이 `cat_student` | Pass | — | — | Pass | 노란 모자·가방과 작은 표정이 축소에서도 구분됨. | `guest_cats/student_cat.webp` 307×320 [3행 3열](screenshots/character_qa/guests_2.webp)
할머니 고양이 `cat_granny` | Pass | — | — | Pass | 안경과 지팡이, 부드러운 분홍 크레용 선이 유지됨. | `guest_cats/granny_cat.webp` 289×320 [3행 4열](screenshots/character_qa/guests_2.webp)
신사 고양이 `cat_gentleman` | Pass | — | — | Pass | 모자·수염·지팡이의 역할과 둥근 표정이 분명함. | `guest_cats/gentleman_cat.webp` 291×320 [1행 1열](screenshots/character_qa/guests_3.webp)
숙녀 고양이 `cat_lady` | Pass | — | — | Pass | 꽃 모자와 드레스가 구분되며 짙은 털 위의 볼과 입이 분명함. | `guest_cats/lady_cat.webp` 274×320 [1행 2열](screenshots/character_qa/guests_3.webp)
운동 고양이 `cat_sporty` | Pass | — | — | Pass | 머리띠·운동복과 짧은 비율·볼 색이 일치. | `guest_cats/sporty_cat.webp` 296×320 [1행 3열](screenshots/character_qa/guests_3.webp)
마롱 `marong` | Pass | — | **Fail** | Pass | 모자·원피스·분홍색 볼과 표정이 4컷에서 일관됨. 마을은 평면 그림을 사용. | `cats/marong_4.webp` 269×320 [1행 4열](screenshots/character_qa/guests_3.webp)
달냥 `moon` | **Fail** | — | — | **Fail** | 밀크의 색상 변환이라 우유병·자세가 중복. 도감의 작은 그림에서는 색 차이만 남음. | `milk tint` [2행 1열](screenshots/character_qa/guests_3.webp)
골골냥 `purr` | **Fail** | — | — | **Fail** | 삼색이 색상 변환이라 안경과 장부가 겹치고 도감 실루엣이 중복. | `calico tint` [2행 2열](screenshots/character_qa/guests_3.webp)
미식냥 `gourmet` | **Fail** | — | — | **Fail** | 초코 색상 변환으로 옅은 청회색 털 위 과한 볼과 점눈 대비 부족. 도감은 같은 리본. | `choco tint` [2행 3열](screenshots/character_qa/guests_3.webp)

## 표정·포즈·단골 시트

보조 표현 | 판정 | 사유
---|---|---
[크림 9표정](screenshots/character_qa/expressions_1.webp) | Pass | happy · joy · wink · surprised · sleepy · worried · love · tongue · calm 모두 같은 얼굴 중심과 볼터치. 평상시 점눈과 감은 눈을 구분.
[치즈 8포즈·마롱 4컷](screenshots/character_qa/variants_1.webp) | Pass | 치즈의 이마·모자, 마롱의 모자·리본이 컷마다 유지된다. 별도 등록 캐릭터로 더하지 않는다.
[치즈 원화·제빵·로딩·셰프 손님](screenshots/character_qa/variants_2.webp) | 3 Pass · 1 Fail | 마지막 셰프 손님만 선·비율이 다름. 이 그림이 마을 대역이다.
[스토리 단골 시트](screenshots/character_qa/story_regulars.webp) · [얼굴 시트](screenshots/character_qa/story_staff_faces.webp) | 참고 전용 | 단골 4컷·얼굴 12컷은 개별 행동 ID가 확정되지 않은 시트로 별도 보관. 등장 배경·앨범 일러스트는 신규 캐릭터로 세지 않는다.

## 마을 3D 원본 56개와 꾸미기 썸네일 23개

경로 규칙은 `www/assets/models/town_<모델>.glb`와 `www/assets/img/deco/<ID>.webp`다. 이름과 연결은 `www/js/data/town_content.js`와 `www/js/data/town_deco.js`를 따른다. `cat` 또는 `kitten`을 키에 포함한 파일과 고양이 관련 상점 슬롯을 대조했다. 동명이거나 닮은 장식이 직원·내 고양이의 대응 GLB라는 추정은 배제했다. 직접 교감 대상이 아니므로 아래 개별 표의 2D·교감은 모두 — 이다. 썸네일은 모델의 작은 그림으로 읽히는지 판정했으며 원본의 스타일 판정은 3D 열에 분리했다.

원본 GLB는 게임에 내장된 Three.js와 같은 따뜻한 반구광·방향광으로 별도 회전 출력했다. 도시 전체 실시간 화면이나 모델을 교체한 시연이 아니다. [3D 1](screenshots/character_qa/glb_1.webp) · [3D 2](screenshots/character_qa/glb_2.webp) · [3D 3](screenshots/character_qa/glb_3.webp) · [3D 4](screenshots/character_qa/glb_4.webp) · [3D 5](screenshots/character_qa/glb_5.webp) · [회전 비교](screenshots/character_qa/glb_side.webp) · [썸네일 1](screenshots/character_qa/decor_1.webp) · [썸네일 2](screenshots/character_qa/decor_2.webp)

### 고양이형 29개

명칭 | 모델 | 3D | 꾸미기 썸네일 | 시각 근거와 렌더
---|---|---|---|---
검은 이웃 고양이 | `hamlet_cat_black` | **Fail** | **Fail** [1행 2열](screenshots/character_qa/decor_1.webp) `p_cat_black` 검은 면에 이목구비 소실 | 몸 전체가 거의 검고 노란 눈의 명암이 반전됨. 코·발의 경계 소실. [2행 4열](screenshots/character_qa/glb_1.webp)
리본 검은 고양이 | `hamlet_cat_black_bow` | **Fail** | **Fail** [2행 2열](screenshots/character_qa/decor_1.webp) `w_cat_bow` 큰 황금 눈 | 큰 황금색 홍채와 분홍 수염이 튐. [3행 1열](screenshots/character_qa/glb_1.webp)
검은 아기 고양이 | `hamlet_cat_black_kitten` | **Fail** | — | 새까만 몸과 밝은 눈의 대비가 과함. 꼬리 긴 검은 모델도 유사. [3행 2열](screenshots/character_qa/glb_1.webp)
리본 검은 아기 고양이 | `hamlet_cat_black_ribbon` | **Fail** | — | 큰 갈색 광택 눈·뾰족한 털 갈래. [3행 3열](screenshots/character_qa/glb_1.webp)
동글 리본 검은 고양이 | `hamlet_cat_black_round` | **Fail** | — | 금갈색 눈이 과대하고 볼과 검은 몸의 명도 차가 큼. [3행 4열](screenshots/character_qa/glb_1.webp)
동글 검은 아기 고양이 | `hamlet_cat_blob_black` | **Fail** | — | 검은 몸에 고채도 분홍 패드, 얼굴 식별 곤란. [1행 1열](screenshots/character_qa/glb_2.webp)
갈색 아기 고양이 | `hamlet_cat_brown_kitten` | **Fail** | — | 실사형 털 갈래·큰 유리알 눈. [1행 2열](screenshots/character_qa/glb_2.webp)
삼색 이웃 고양이 | `hamlet_cat_calico` | Pass | Pass [1행 1열](screenshots/character_qa/decor_1.webp) `p_cat_calico` | 점눈과 갈색·주황 반점, 낮은 광택, 흰 몸. [1행 3열](screenshots/character_qa/glb_2.webp)
안경 삼색 고양이 | `hamlet_cat_calico_glasses` | **Fail** | Pass [2행 1열](screenshots/character_qa/decor_1.webp) `w_cat_glasses` | 안경 안의 짙은 홍채와 사실적인 털 명암. [1행 4열](screenshots/character_qa/glb_2.webp)
삼색 아기 고양이 | `hamlet_cat_calico_kitten` | **Fail** | Pass [2행 4열](screenshots/character_qa/decor_1.webp) `w_cat_calico_kitten` | 주황·검정 패치가 밝은 얼굴에 비해 강함. 통통 모델과 인상 중복. [2행 1열](screenshots/character_qa/glb_2.webp)
통통 삼색 고양이 | `hamlet_cat_calico_plump` | **Fail** | — | 삼색 아기와 비슷한 강한 주황 면과 검정 패치. [2행 2열](screenshots/character_qa/glb_2.webp)
동글 삼색 고양이 | `hamlet_cat_calico_round` | Pass | — | 둥근 얼굴·작은 점눈, 밝은 몸. [2행 3열](screenshots/character_qa/glb_2.webp)
조끼 삼색 고양이 | `hamlet_cat_calico_vest` | **Fail** | — | 안경 안 반사광과 사실적인 수염선·조끼. [2행 4열](screenshots/character_qa/glb_2.webp)
꼬마 흰 고양이 | `hamlet_cat_chibi_white` | Pass | — | 연한 크림과 분홍 볼, 둥근 귀와 작은 눈. [3행 1열](screenshots/character_qa/glb_2.webp)
통통 치즈 제빵사 고양이 | `hamlet_cat_chubby_baker` | **Fail** | — | 털의 잔결과 명암·노란 음식 채도가 손그림 대비 강함. [3행 2열](screenshots/character_qa/glb_2.webp)
쿠키 든 아기 제빵사 | `hamlet_cat_cookie_baker` | **Fail** | Pass [2행 4열](screenshots/character_qa/decor_2.webp) `rv_cookie_baker` | 눈 하이라이트와 짙은 털결·반사광. [3행 3열](screenshots/character_qa/glb_2.webp)
치즈 아기 고양이 둘째 | `hamlet_cat_ginger` | **Fail** | — | 큰 광택 홍채와 실제 털 형태의 주황 갈기. [1행 1열](screenshots/character_qa/glb_3.webp)
치즈 줄무늬 아기 고양이 | `hamlet_cat_ginger_tabby` | **Fail** | — | 강한 주황색 줄과 굵은 검은 눈, 볼 없음. [1행 2열](screenshots/character_qa/glb_3.webp)
앞치마 회색 고양이 | `hamlet_cat_grey_apron` | **Fail** | — | 수평으로 뻗은 팔, 강한 줄과 거친 검은 눈. [1행 3열](screenshots/character_qa/glb_3.webp)
꼬마 회색 고양이 | `hamlet_cat_grey_chibi` | **Fail** | — | 앞·뒤·좌우 모두 얼룩과 검붉은 면 조각. 재질·UV·메시 내보내기부터 진단. [1행 4열](screenshots/character_qa/glb_3.webp)
치즈 아기 고양이 | `hamlet_cat_kitten` | **Fail** | — | −90°에서 과포화 주황, 둥글고 큰 검은 눈 확인. [2행 1열](screenshots/character_qa/glb_3.webp)
꼬마 치즈 제빵사 | `hamlet_cat_orange_baker` | **Fail** | Pass [1행 3열](screenshots/character_qa/decor_1.webp) `p_cat_baker` | 주황·갈색 명암과 갈색 광택 눈·볼터치가 과함. [2행 4열](screenshots/character_qa/glb_3.webp)
스카프 치즈 고양이 | `hamlet_cat_orange_scarf` | **Fail** | Pass [3행 1열](screenshots/character_qa/decor_1.webp) `s_cat_scarf` | 치즈와 다른 녹색 목도리·진한 주황 줄. 별도 장식으로만 식별. [3행 1열](screenshots/character_qa/glb_3.webp)
흰 이웃 고양이 | `hamlet_cat_white` | Pass | — | 둥근 크림 털과 작은 점눈, 약한 핑크 볼. [1행 4열](screenshots/character_qa/glb_4.webp)
앞치마 흰 고양이 | `hamlet_cat_white_apron` | **Fail** | **Fail** [2행 3열](screenshots/character_qa/decor_1.webp) `w_cat_apron` 검은 광택 눈 | 밝은 얼굴에 반사광이 큰 검은 눈, 사실적인 털 명암. [2행 1열](screenshots/character_qa/glb_4.webp)
복슬 흰 아기 고양이 | `hamlet_cat_white_fluffy` | **Fail** | **Fail** [3행 2열](screenshots/character_qa/decor_1.webp) `s_cat_fluffy` 과대 홍채 | 눈 지름과 홍채 비중이 과대. 실제 털과 비슷한 뾰족한 가장자리. [2행 2열](screenshots/character_qa/glb_4.webp)
흰 아기 고양이 | `hamlet_cat_white_kitten` | Pass | — | 작은 눈·분홍 귀·짧은 팔다리. 긴 꼬리 흰 모델과 유사해 중복 검토. [2행 3열](screenshots/character_qa/glb_4.webp)
꼬리 긴 검은 고양이 | `hamlet_kitten_black` | **Fail** | — | 검은 몸과 노란 눈 대비. 검은 아기 모델과 유사. [1행 3열](screenshots/character_qa/glb_5.webp)
꼬리 긴 흰 고양이 | `hamlet_kitten_white` | Pass | — | 낮은 채도, 작은 눈. 흰 아기 모델과 식별 차이 작음. [1행 4열](screenshots/character_qa/glb_5.webp)

### 고양이 관련 조각·소품·건축 27개

조각은 장식 용도의 실루엣과 표면만 판정했다. 이 열의 Pass를 플레이할 고양이의 통과 수에 더하지 않는다.

명칭 | 모델 | 3D | 꾸미기 썸네일 | 시각 근거와 렌더
---|---|---|---|---
풀밭 고양이 조각 | `ground_cat_statue` | Pass | — | 살구색 볼·작은 눈·꽃을 갖춘 잔디 조각. [1행 1열](screenshots/character_qa/glb_1.webp)
치즈 든 파란 고양이 조각 | `h3d_blue_cat_statue` | Pass | Pass [1행 1열](screenshots/character_qa/decor_2.webp) `c_blue_cat_statue` | 작은 눈·파랑 파스텔. 치즈를 든 조각으로 식별. [1행 2열](screenshots/character_qa/glb_1.webp)
고양이 귀 비치 파라솔·의자 | `h3d_cat_beach_parasol` | Pass | Pass [2행 1열](screenshots/character_qa/decor_2.webp) `c_cat_beach_parasol` | 얼굴이 단순한 파라솔. 캐릭터와 분리. [1행 3열](screenshots/character_qa/glb_1.webp)
고양이 허수아비 | `h3d_cat_scarecrow` | Pass | Pass [1행 4열](screenshots/character_qa/decor_2.webp) `c_cat_scarecrow` | 작은 눈·귀·나무 기둥이 식별됨. [1행 4열](screenshots/character_qa/glb_1.webp)
귀마개 눈고양이 | `h3d_earmuff_snow_cat` | Pass | Pass [1행 2열](screenshots/character_qa/decor_2.webp) `c_earmuff_snow_cat` | 옅은 민트 귀마개·목도리, 크림색 눈조각. [2행 1열](screenshots/character_qa/glb_1.webp)
호박 안은 흰 고양이 조각 | `h3d_pumpkin_cat_statue` | Pass | Pass [2행 2열](screenshots/character_qa/decor_2.webp) `c_pumpkin_cat_statue` | 호박과 볼터치가 잘 보임. 흰 조각임. [2행 2열](screenshots/character_qa/glb_1.webp)
분홍 목도리 눈고양이 | `h3d_scarf_snow_cat` | Pass | Pass [1행 3열](screenshots/character_qa/decor_2.webp) `c_scarf_snow_cat` | 분홍 목도리와 작은 눈이 구분됨. [2행 3열](screenshots/character_qa/glb_1.webp)
크림빛 점토 고양이 | `hamlet_cat_cream_clay` | Pass | **Fail** [3행 2열](screenshots/character_qa/decor_2.webp) `rv_marong_clay` 마롱보다 무지 점토 조각으로 보임 | 점토 단색 장식. −90°에서 얼굴 확인. 마롱 모자·리본이 없어 마롱 표기로는 부적합. [3행 4열](screenshots/character_qa/glb_2.webp)
고양이 가로등 이정표 | `hamlet_cat_lamp_sign` | Pass | Pass [3행 3열](screenshots/character_qa/decor_2.webp) `rv_cat_lamp_sign` | 등과 표지판의 장식. [2행 2열](screenshots/character_qa/glb_3.webp)
고양이 등대 | `hamlet_cat_lighthouse` | Pass | — | 단색 고양이 꼭대기 등대. [2행 3열](screenshots/character_qa/glb_3.webp)
복숭아빛 점토 고양이 | `hamlet_cat_peach_clay` | Pass | — | 복숭아 단색 점토. −90° 얼굴 확인. [3행 2열](screenshots/character_qa/glb_3.webp)
고양이 지붕 우물 | `hamlet_cat_roof_well` | Pass | — | 흰 얼굴 표지가 있는 지붕과 우물. [3행 3열](screenshots/character_qa/glb_3.webp)
고양이 이정표 | `hamlet_cat_signpost` | Pass | — | 고양이 장식이 얹힌 이정표. 독립 보행자 아님. [3행 4열](screenshots/character_qa/glb_3.webp)
돌 고양이 석상 | `hamlet_cat_statue` | Pass | Pass [1행 4열](screenshots/character_qa/decor_1.webp) `p_cat_statue` | 회색 석상과 빵 조각. [1행 1열](screenshots/character_qa/glb_4.webp)
고양이 캣타워 | `hamlet_cat_tower` | Pass | Pass [3행 4열](screenshots/character_qa/decor_1.webp) `l_cat_tower` | 장식용 캣타워. 상단 고양이는 별도 조작 슬롯 없음. [1행 2열](screenshots/character_qa/glb_4.webp)
고양이 돌 물그릇 | `hamlet_cat_water_bowl` | Pass | Pass [3행 1열](screenshots/character_qa/decor_2.webp) `rv_water_bowl` | 발바닥과 물그릇 장식. [1행 3열](screenshots/character_qa/glb_4.webp)
흰 고양이 돌 아치 | `hamlet_ceramic_cat_arch` | Pass | — | 도자기 아치. [2행 4열](screenshots/character_qa/glb_4.webp)
도자기 가방 고양이 | `hamlet_ceramic_cat_bag` | Pass | — | 가방을 든 도자기 장식. [3행 1열](screenshots/character_qa/glb_4.webp)
도자기 제빵사 고양이 | `hamlet_ceramic_cat_baker` | Pass | — | 제빵사 도자기. 보행 캐릭터 미사용. [3행 2열](screenshots/character_qa/glb_4.webp)
도자기 바구니 고양이 | `hamlet_ceramic_cat_basket` | Pass | — | 바구니 도자기. [3행 3열](screenshots/character_qa/glb_4.webp)
도자기 스카프 고양이 | `hamlet_ceramic_cat_scarf` | Pass | — | 스카프 도자기. [3행 4열](screenshots/character_qa/glb_4.webp)
도자기 앉은 고양이 | `hamlet_ceramic_cat_sit` | Pass | — | 앉은 도자기. [1행 1열](screenshots/character_qa/glb_5.webp)
치즈 고양이 아치 | `hamlet_cheese_cat_arch` | Pass | Pass [2행 3열](screenshots/character_qa/decor_2.webp) `k_starter_arch` | 치즈 아치 장식. [1행 2열](screenshots/character_qa/glb_5.webp)
꽃 고양이 아치 | `hamlet_rose_cat_arch` | Pass | Pass [3행 3열](screenshots/character_qa/decor_1.webp) `s_rose_cat_arch` | 꽃 고양이 아치. [2행 1열](screenshots/character_qa/glb_5.webp)
고양이 귀 대문 | `homes_cat_gate` | Pass | — | 귀 장식 목조 대문. [2행 2열](screenshots/character_qa/glb_5.webp)
고양이 우물 | `homes_cat_well` | Pass | — | 우물 지붕 귀 장식. [2행 3열](screenshots/character_qa/glb_5.webp)
고양이 귀 아치 | `park_cat_ear_arch` | Pass | — | 공원의 나무 귀 아치. [2행 4열](screenshots/character_qa/glb_5.webp)

## 교체 전 재제작·재검수 계획

순서 | 대상 | 작업 지시 후보 | 재검수 기준
---|---|---|---
P0 ① | 초코와 삼색이 직원 | `cats/choco.png` 320×285, `cats/calico.png` 320×310의 기준점·투명 여백을 고정한다. 초코의 리본·따뜻한 초콜릿 털은 유지하고 눈 주위 명도를 분리한다. 삼색이는 안경 선과 홍채를 분리하고 반점 가장자리의 잡티를 줄인다. | 본점·직원 모집·포토카드에서 기존·후보를 같은 크기로 비교. 색상 파생인 민트·골골냥·미식냥도 확인.
P0 ② | 치즈·검은·흰·삼색·고등어·샴·턱시도·크림 | 직원과 조합, 손님을 별개 키로 관리한다. 치즈·삼색·회색 태비는 통과한 2D를 보존한다. 검은 전신과 순백 몸통은 턱시도·크림과 분리한다. 샴은 손님 얼굴 마스크를 밝히고 턱시도는 홍채를 점눈으로 단순화한다. 크림 표정 9개는 보존한다. | 몸통·귀·꼬리·표정·썸네일 대응표, 기존 저장 ID와 파츠 앵커를 검사한다. 고등어는 회색 태비로 임시 대응했으므로 확정 매핑 전 잠금.
P0 ③ | 회색 3D 표면과 플레이어 5종 | 회색 원본을 4방향으로 비교하고 텍스처 내보내기를 진단한다. 누락 모델 3개는 해당 역할로 재제작하는 안만 검토한다. 기존 2개는 재질·팔 자세와 착용물을 먼저 대조한다. | 모델의 정상 재생, 털색별 마을 대응, 접지, 카메라 줌·실기기 발열을 통과하기 전 교체 금지.
P1 | 나머지 손님과 보행자, 큰 눈의 마을 장식 | 표의 Fail 항목에 한해 역할 소품을 그대로 두고 눈·선·귀·볼과 입자 밀도를 맞춘다. 색상 복제는 실루엣도 검토한다. | 현재 2D와 대체 3D를 같은 이름으로 자동 연결하지 않는다. 도감과 실제 마을에서 작은 크기로 확인한다.
P1 | 알바와 도감 UI | 알바 그림을 리본 아래로 옮기고 원화는 그대로 둔다. | 640×360, 852×393 노치, 1280×720에서 얼굴·소품·안내가 겹치지 않아야 한다.
P2 | 장식·스토리 | 역할 불일치인 마롱 점토 인형은 이름과 원본 대응을 먼저 확인한다. | 신규 앨범 제작 중단 유지. 단순 장식은 후보 캐릭터로 전용하지 않는다.

### 교체 잠금 해제 조건

- [ ] Claude의 최종 1대1 매핑과 대조한다. 이번 표는 코드·파일·화면 기준이며 승인된 최종 매핑표는 미확인이다.
- [ ] 외부 검수 폴더에서 후보와 기존본을 같은 배율로 비교한다. 정지·호흡·꼬리·귀·깜빡임·쓰다듬기·발밑 그림자와 흰 가장자리를 본다.
- [ ] 이름·역할·반점·털색·의상·시선의 2D/교감/3D/썸네일 차이가 없는지 검토한다. 그림이 없는 칸을 합격으로 바꾸지 않는다.
- [ ] 배경·가구·하단 텍스트, 손가락 영역, 공유 카드와 도감의 축소판, 기존 저장과 장치 재실행을 검증한다.
- [ ] 후보별 증거와 검수 기록을 추가한 뒤 통과한 키만 별도 적용한다. 실패·미확인·판정 대기는 현재 파일 유지.

### 촬영 조건과 한계

Chromium 터치 컨텍스트 1280×720, 상점 5단계와 직원·도감 해금 상태를 로컬 세션에만 설정했다. 전체 교감 화면, 직원 모집, 본점, 도감은 실제 UI 캡처다. 그 외 보드는 게임 그림·렌더러를 비교용으로 배열한 것이다. 전체 슬롯 1회 읽기에서 디코드·페이지 오류는 0건이었다. 얼굴 가시성과 이질감은 위의 육안 판정을 따른다. 개인 저장이나 운영 데이터에 쓰지 않았다.

근거 파일은 `www/js/data/coats.js`, `www/js/data/mycat.js`, `www/js/game/art.js`, `www/js/game/mycat_compose.js`, `www/js/ui/cat25d.js`, `www/js/ui/cat3d.js`, `www/js/ui/ui.js`, `www/js/ui/meta_ui.js`, `www/js/ui/town.js`다. 테스트 전용 캡처 스크립트는 구현 브랜치에 둔다.
