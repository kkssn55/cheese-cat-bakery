# 고양이 이름과 역할별 원화 대조표

대상 앱 `com.studioashbell.cheesecatbakery` · [그림체와 화면 판정](character-qa.md)

표시명은 플레이어가 바꾸는 애칭과 구분한다. `coat`, `body`, `staff`, `customer`의 키는 각 목록 안에서만 유일하다. 아래 수량은 화면별 항목 수이므로 합쳐서 고유 캐릭터 수로 쓰지 않는다. 그림 파일 경로는 `www/assets/img/` 기준이다.

## 이름이 달라지는 곳

구분 | 실제 표기와 연결 | 조치
--- | --- | ---
검은냥이·초코 | 털색 `choco`는 검은냥이, 조립 몸은 턱시도, 직원 `choco`는 초코. 직원 원화는 갈색에 리본을 달았다. 손님 `cat_brown`의 초코 고양이는 별도 갈색 손님이다. | 직원·손님 이름과 저장 키는 유지. 검정 단색 몸과 썸네일은 검수 통과 전 교체 보류. 카드가 직원 그림을 털색으로 대신하지 않게 분리한다.
흰냥이·밀크·크림 | 털색 `milk`는 흰냥이, 직원은 밀크, 몸은 크림. 직원 크림과 손님 크림 고양이는 독립이다. | 검정과 마찬가지로 흰색 원화 확인이 필요하다.
치즈·치즈냥이·밀크티 | 치즈는 기본 애칭, 치즈냥이는 털색명이다. 밀크티도 털색 키로 되돌리면 치즈냥이가 된다. | 외형 코드는 조립 몸 ID를 그대로 유지한다.
삼색이 | 털색·몸·직원은 동명이지만 안경과 서류를 든 직원 원화는 독립이다. | 손님 셰프 삼색냥과 직원·플레이어를 각각 확인한다.
마롱 | 대결·이웃·도감에서 같은 `marong`을 사용한다. | 표정 4장은 한 캐릭터의 다른 모습이다. 이름 중복 집계 없음.

## 플레이어 털색 5개

출처는 `www/js/data/coats.js`, `www/js/data/mycat.js`의 조립 기본값과 실제 교감 화면이다.

키 | 표시명 | 교감 몸 | 털색 아이콘 | 교감 증거
--- | --- | --- | --- | ---
`cheese` | 치즈냥이 | 치즈 `cheese` | `coats/coat_cheese.webp` | [보기](screenshots/character_qa/pet_cheese.webp)
`milk` | 흰냥이 | 크림 `cream` | `coats/coat_milk.webp` | [보기](screenshots/character_qa/pet_milk.webp)
`calico` | 삼색이 | 삼색이 `calico` | `coats/coat_calico.webp` | [보기](screenshots/character_qa/pet_calico.webp)
`choco` | 검은냥이 | 턱시도 `tuxedo` | `coats/coat_choco.webp` | [보기](screenshots/character_qa/pet_choco.webp)
`grey` | 회색 태비 | 회색 태비 `grey` | `coats/coat_grey.webp` | [보기](screenshots/character_qa/pet_grey.webp)

## 조립 몸 6개 · 직원 4명 · 아르바이트 5명 · 손님 31명

출처는 `www/js/data/`의 `mycat.js`, `staff.js`, `meta.js`, `customers.js`다. 도감 41종 중 토끼 등 다른 동물 10종은 제외했다. 비밀 손님 3명과 마롱을 포함했다. [직원](screenshots/character_qa/team_1.webp) · [도감](screenshots/character_qa/guests_index.webp) · [몸](screenshots/character_qa/bodies_1.webp)

역할 | ID | 표시명 | 본체 | 별도 썸네일
--- | --- | --- | --- | ---
조립 몸 | `cheese` | 치즈 | `mycat/body/cheese.webp` | 동일 원화
조립 몸 | `cream` | 크림 | `mycat/body/cream.webp` | 동일 원화
조립 몸 | `grey` | 회색 태비 | `mycat/body/grey.webp` | 동일 원화
조립 몸 | `tuxedo` | 턱시도 | `mycat/body/tuxedo.webp` | 동일 원화
조립 몸 | `calico` | 삼색이 | `mycat/body/calico.webp` | 동일 원화
조립 몸 | `milktea` | 밀크티 | `mycat/body/milktea.webp` | 동일 원화
직원 | `milk` | 밀크 | `cats/milk.png` | 동일 원화
직원 | `calico` | 삼색이 | `cats/calico.png` | 동일 원화
직원 | `choco` | 초코 | `cats/choco.png` | 동일 원화
직원 | `cream` | 크림 | `cats/cream.png` | 동일 원화
아르바이트 | `latte` | 라떼 | `cats/helper_latte.webp` | 동일 원화
아르바이트 | `mocha` | 모카 | `cats/helper_mocha.webp` | 동일 원화
아르바이트 | `berry` | 베리 | `cats/helper_berry.webp` | 동일 원화
아르바이트 | `mint` | 민트 | `calico tint` | 동일 원화
아르바이트 | `star` | 별이 | `cheese tint` | 동일 원화
손님 | `cat_grey_tabby` | 회색 줄무늬 고양이 | `stickers/tabby_cat_grey.webp` | 동일 원화
손님 | `cat_cream` | 크림 고양이 | `stickers/cream_cat_apron.webp` | 동일 원화
손님 | `cat_brown` | 초코 고양이 | `stickers/brown_cat_gingham.webp` | 동일 원화
손님 | `cat_white_bow` | 리본 흰 고양이 | `stickers/white_cat_bow.webp` | 동일 원화
손님 | `chef_orange` | 셰프 치즈냥 | `stickers/chef_cat_orange.webp` | 동일 원화
손님 | `chef_white` | 셰프 흰냥 | `stickers/chef_cat_white.webp` | 동일 원화
손님 | `chef_black` | 셰프 까만냥 | `stickers/chef_cat_black.webp` | 동일 원화
손님 | `chef_calico` | 셰프 삼색냥 | `stickers/chef_cat_calico.webp` | 동일 원화
손님 | `cat_tuxedo` | 턱시도 고양이 | `stickers/tuxedo_cat.webp` | 동일 원화
손님 | `cat_siamese` | 샴 고양이 | `stickers/siamese_cat.webp` | 동일 원화
손님 | `cat_odd_eye` | 오드아이 고양이 | `stickers/odd_eye_white_cat.webp` | 동일 원화
손님 | `cat_fluffy` | 복슬 크림 고양이 | `stickers/fluffy_cream_cat.webp` | 동일 원화
손님 | `cat_fold` | 접힌귀 고양이 | `stickers/fold_cat_pretzel.webp` | 동일 원화
손님 | `cat_ginger_whisk` | 거품기 치즈냥 | `stickers/ginger_cat_whisk.webp` | 동일 원화
손님 | `cat_grey_bow` | 나비넥타이 회색냥 | `stickers/grey_cat_bowtie.webp` | 동일 원화
손님 | `cat_bengal` | 벵갈 고양이 | `stickers/bengal_cat_croissant.webp` | 동일 원화
손님 | `cat_silver_tabby` | 은빛 줄무늬 고양이 | `stickers/silver_tabby_cookie.webp` | 동일 원화
손님 | `cat_persian` | 페르시안 고양이 | `stickers/persian_white.webp` | 동일 원화
손님 | `cat_ragdoll` | 랙돌 고양이 | `stickers/ragdoll_grey.webp` | 동일 원화
손님 | `cat_bicolor` | 파랑 바이컬러 고양이 | `stickers/blue_bicolor_cat.webp` | 동일 원화
손님 | `cat_longhair` | 긴털 줄무늬 고양이 | `stickers/longhair_tabby.webp` | 동일 원화
손님 | `cat_baby` | 아기 고양이 | `guest_cats/baby_cat.webp` | 동일 원화
손님 | `cat_student` | 학생 고양이 | `guest_cats/student_cat.webp` | 동일 원화
손님 | `cat_granny` | 할머니 고양이 | `guest_cats/granny_cat.webp` | 동일 원화
손님 | `cat_gentleman` | 신사 고양이 | `guest_cats/gentleman_cat.webp` | 동일 원화
손님 | `cat_lady` | 숙녀 고양이 | `guest_cats/lady_cat.webp` | 동일 원화
손님 | `cat_sporty` | 운동 고양이 | `guest_cats/sporty_cat.webp` | 동일 원화
라이벌·이웃 | `marong` | 마롱 | `cats/marong_4.webp` | 동일 원화
비밀 손님 | `moon` | 달냥 | `milk tint` | `composite`
비밀 손님 | `purr` | 골골냥 | `calico tint` | `composite`
비밀 손님 | `gourmet` | 미식냥 | `choco tint` | `composite`

## 마을의 3D 고양이 후보 29종

아래 한글은 식별용 검수명이다. 파일명은 `www/assets/models/town_` 다음부터, 확장자는 `.glb`다. 이름만으로 찰흙 조각이나 건물의 장식까지 주민으로 집계하지 않는다. 교감 전용 `pet_cat.glb`, `pet_cat_grey.glb`는 각각 치즈·회색 태비 후보이며 마을 소품과 분리한다. 아래 판정은 정지 형태에 대한 결과다. 표정, 관절, 걷기 판정은 별도로 기록한다.

검수명 | 모델 | 연결된 꾸미기 이름 | 정지 그림
--- | --- | --- | ---
검은 이웃 고양이 | `hamlet_cat_black` | 검은 이웃 고양이 `p_cat_black` | Fail
리본 검은 고양이 | `hamlet_cat_black_bow` | 리본 검은 고양이 `w_cat_bow` | Fail
검은 아기 고양이 | `hamlet_cat_black_kitten` | — | Fail
리본 검은 아기 고양이 | `hamlet_cat_black_ribbon` | — | Fail
동글 리본 검은 고양이 | `hamlet_cat_black_round` | — | Fail
동글 검은 아기 고양이 | `hamlet_cat_blob_black` | — | Fail
갈색 아기 고양이 | `hamlet_cat_brown_kitten` | — | Fail
삼색 이웃 고양이 | `hamlet_cat_calico` | 삼색 이웃 고양이 `p_cat_calico` | Pass
안경 삼색 고양이 | `hamlet_cat_calico_glasses` | 안경 삼색 고양이 `w_cat_glasses` | Fail
삼색 아기 고양이 | `hamlet_cat_calico_kitten` | 삼색 아기 고양이 `w_cat_calico_kitten` | Fail
통통 삼색 고양이 | `hamlet_cat_calico_plump` | — | Fail
동글 삼색 고양이 | `hamlet_cat_calico_round` | — | Pass
조끼 삼색 고양이 | `hamlet_cat_calico_vest` | — | Fail
꼬마 흰 고양이 | `hamlet_cat_chibi_white` | — | Pass
통통 치즈 제빵사 고양이 | `hamlet_cat_chubby_baker` | — | Fail
쿠키 든 아기 제빵사 | `hamlet_cat_cookie_baker` | 쿠키 든 아기 제빵사 `rv_cookie_baker` | Fail
치즈 아기 고양이 둘째 | `hamlet_cat_ginger` | — | Fail
치즈 줄무늬 아기 고양이 | `hamlet_cat_ginger_tabby` | — | Fail
앞치마 회색 고양이 | `hamlet_cat_grey_apron` | — | Fail
꼬마 회색 고양이 | `hamlet_cat_grey_chibi` | — | Fail
치즈 아기 고양이 | `hamlet_cat_kitten` | — | Fail
꼬마 치즈 제빵사 | `hamlet_cat_orange_baker` | 꼬마 치즈 제빵사 `p_cat_baker` | Fail
스카프 치즈 고양이 | `hamlet_cat_orange_scarf` | 스카프 치즈 고양이 `s_cat_scarf` | Fail
흰 이웃 고양이 | `hamlet_cat_white` | — | Pass
앞치마 흰 고양이 | `hamlet_cat_white_apron` | 앞치마 흰 고양이 `w_cat_apron` | Fail
복슬 흰 아기 고양이 | `hamlet_cat_white_fluffy` | 복슬 흰 아기 고양이 `s_cat_fluffy` | Fail
흰 아기 고양이 | `hamlet_cat_white_kitten` | — | Pass
꼬리 긴 검은 고양이 | `hamlet_kitten_black` | — | Fail
꼬리 긴 흰 고양이 | `hamlet_kitten_white` | — | Pass
