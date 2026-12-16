# Hyper3D 마을 건물 83종 · 반입 기록

12-16. Drive "cheese-cat tripo" 폴더의 Hyper3D 생성 모델 83개(zip, 각 64~134 MB GLB)를 받아
필수 10종을 경량화해 게임에 넣고, 변형 55종을 상점 꾸미기 카탈로그 후보로 분류한 기록이다.
분류 원장은 `tools/hyper3d_manifest.json`(83행), 게임 슬롯은 `www/js/data/town_hyper3d.js` 가 기준이다.
원본 zip/GLB 는 저장소에 넣지 않는다(10 MB 제한 · AGENTS.md 7장). 대상 앱: `com.studioashbell.cheesecatbakery`(마을 화면).

## 1. 83종 구성

| 묶음 | 개수 | 상태 |
| --- | --- | --- |
| 필수(가게 8종 + 계절 빵집 2종) | 10 | 10종 모두 게임 반영 |
| 변형(`variant_` UUID 46 + 이름 있는 변형 9) | 55 | 반영 10 · 카탈로그 후보 29 · 제외 16 |
| 추가 영문(크리스마스트리 빵집 · 유령 고양이 조각 등) | 8 | 예비(아직 반입 안 함) |
| 한글 이름본(꽃집 · 서점 …) | 10 | 예비 — 영문판과 같은 주제의 다른 생성본, md5 중복 없음 |

게임에 들어간 것은 **20종**(필수 10 + 변형 10)이다. UUID 이름 변형은 46개.

## 2. 슬롯 매핑표

### 2.1 가게 해금 건물 6곳

| 가게 | 해금 | 모델 | 닫혀 있을 때 |
| --- | --- | --- | --- |
| 꽃집 `flower` | Lv3 | `h3d_flower_shop` | 과일 가판 + 팻말 |
| 잡화점 `general` | Lv5 | `h3d_general_store` | 팻말 |
| 고양이 카페 `cafe` | Lv7 | `h3d_cafe` | 팻말 |
| 서점 `bookstore` | Lv9 | `h3d_bookstore` | 잼 가판 + 팻말 |
| 우체국 `post` | Lv11 | `h3d_post_office` | 꽃수레 + 팻말 |
| 약국 `pharmacy` | Lv13 | `h3d_pharmacy` | 팻말 |

필수 10종 중 나머지 가게 둘(`h3d_hair_salon` 고양이 미용실, `h3d_toy_shop` 장난감 가게)은 상점 **건물 탭 상품**(110 젤리)으로 넣었다.

### 2.2 코드 3곳 vs 설계 6곳 — 불일치 정리

- 코드(#110 까지): `TOWN_SHOPS` = 꽃집 Lv3 · 잡화점 Lv5 · 카페 Lv7 **3곳**. 각 가게가 장식 줄(`line`)을 연다.
- 요청 설계: 가게 해금 건물 **6종**. Hyper3D 필수 10종 안의 가게 모델은 **8종**(꽃집 · 잡화점 · 카페 · 서점 · 우체국 · 약국 · 미용실 · 장난감 가게).
- 이 PR 의 결정: 코드 3곳을 6곳으로 늘리고(서점 Lv9 · 우체국 Lv11 · 약국 Lv13, 2레벨 간격 유지), 새 셋은 장식 줄 없이 건물만 연다
  (`line: null`, 장식 줄을 새로 만들면 카탈로그 · 경제 문서가 함께 바뀌어야 해서 범위 밖). 미용실 · 장난감 가게는 카탈로그 건물.
- **사람 확인 필요**: 6곳에 어느 가게를 넣을지, 해금 레벨. 바꾸려면 `TOWN_SHOPS`(town_deco.js) · `SHOP_BUILDINGS`(town_hyper3d.js) 두 곳만 고치면 된다.

### 2.3 계절 한정 12슬롯

| 계절 | 상품 id | 모델 | 원본 |
| --- | --- | --- | --- |
| 겨울 | `l_h3d_christmas_kiosk` | `h3d_christmas_kiosk` | winter_christmas_cat_bakery_kiosk |
| 겨울 | `l_h3d_winter_salon` | `h3d_winter_hair_salon` | winter_hair_salon |
| 겨울 | `l_h3d_poinsettia` | `h3d_poinsettia_cottage` | variant_d3594da6 |
| 봄 | `l_h3d_blossom_bakery` | `h3d_cherry_blossom_bakery` | cherry_blossom_bakery (필수) |
| 봄 | `l_h3d_blossom_kiosk` | `h3d_blossom_kiosk` | spring_cherry_blossom_cat_bakery_kiosk |
| 봄 | `l_h3d_lavender_bakery` | `h3d_lavender_blossom_bakery` | cherry_blossom_bakery_lavender |
| 여름 | `l_h3d_beach_kiosk` | `h3d_beach_kiosk` | summer_beach_cat_bakery_kiosk |
| 여름 | `l_h3d_matcha` | `h3d_matcha_ice_cream` | matcha_ice_cream_shop |
| 여름 | `l_h3d_orange_cafe` | `h3d_orange_mint_cafe` | variant_89665cac |
| 가을 | `l_h3d_maple_books` | `h3d_maple_book_cottage` | variant_c3581a41 |
| 가을 | `l_h3d_halloween` | `h3d_halloween_pumpkin_bakery` | halloween_pumpkin_bakery (필수) |
| 가을 | `l_h3d_maple_pumpkin` | `h3d_maple_pumpkin_bakery` | variant_3f76b4f1 |

예전 계절 랜드마크 12종은 `OLD_LANDMARKS` 로 남겨(같은 id · 계절 태그) 이미 산 세이브가 깨지지 않게 했다. 새로 팔지는 않는다.

### 2.4 필수 10종 우선순위

1 꽃집 → 2 잡화점 → 3 카페(이미 열리는 가게 · 화면에 바로 보임) → 4 서점 → 5 우체국 → 6 약국(새 해금) →
7 벚꽃 빵집 → 8 할로윈 호박 빵집(계절 슬롯) → 9 미용실 → 10 장난감 가게(카탈로그). 이번에 10종 모두 반영했다.

## 3. 경량화 파이프라인

원본: `base_basic_pbr.glb` — 약 100만 삼각형, 2048 PNG 텍스처 3장, metallic 1.

`tools/hyper3d_import.mjs`(+ `tools/hyper3d_bake.py`):

1. 위치만으로 꼭짓점 용접(원본은 UV 이음매마다 갈라져 있다).
2. meshoptimizer `simplify` + `Permissive` 플래그로 **8,000 삼각형**(일반 simplify 는 비다양체 탓에 57만에서 멈춘다).
3. xatlas 로 새 UV(1024, 여백 4).
4. 색 굽기: 원본 삼각형 중심 KD-트리 → 후보 12개 중 가장 가까운 면의 텍스처를 쌍선형 샘플 → 빈 텍셀 팽창.
5. JPEG 1024 q85, metallic 0 · roughness 0.8, 최장변 1 로 정규화 · 원점은 바닥 중앙, 분리 버퍼(저장소 GLB 읽개 호환).

결과: 20종 각 364~636 KB, 합계 9.2 MB(`www/assets/models/town_h3d_*.glb`, 원본 보관용 · 앱 번들 밖).
먼저 해 본 "원래 UV 를 지키며 줄이기"는 모양이 녹고(할로윈 빵집 귀가 사라짐) sloppy 는 텍스처가 줄무늬로 찢어져 버렸다.

```bash
node tools/hyper3d_import.mjs hyper3d_flower_shop.glb h3d_flower_shop
node tools/build_town_pack.mjs
```

(파이썬: numpy · scipy · xatlas · pillow 필요)

## 4. 마을 에셋 팩 · 최초 다운로드 캐시

`tools/build_town_pack.mjs` 가 두 판을 만든다.

| 판 | 내용 | 어디 | Hyper3D 20종 | 전체 |
| --- | --- | --- | --- | --- |
| 팩 `models/pack/` | 8,000 삼각형 · 512 WebP · meshopt | 첫 마을 입장 때 받아 IndexedDB 에 캐시 | 3.18 MB | **36.4 MB** (전 33.2) |
| 라이트 `models/lite/` | 2,500 삼각형 · 256 텍스처 | 앱 번들 | 1.25 MB | **16.8 MB** (전 15.5) |

- Hyper3D 라이트는 굽기 결과(8,000)를 다시 줄이면 아틀라스 이음매가 찢어져서 **8,000 판에서 2,500 으로 다시 굽는다**(`rebake`).
- 캐시(`www/js/game/town_pack.js`): `town_pack.json` 의 `version` 이 바뀌면 sha256 이 달라진 파일만 다시 받는다. 받기 전 · 실패 · 오프라인이면 라이트로 그린다.
  팩 주소는 `main` 브랜치(raw.githubusercontent)라 **이 PR 이 머지되기 전에는 기기에서 새 팩을 못 받고 라이트(새 20종 포함)로 보인다**.
- 이번 팩 version: `town_pack.json` 참조(파일 290개).

## 5. 변형 55종 카탈로그 분류

### 5.1 분류 체계

- `status`: `used`(게임 반영) · `catalog_candidate`(상점 꾸미기 후보) · `excluded`(제외, 사유 필수)
- `season`: 봄 · 여름 · 가을 · 겨울 · 상시 — 계절이 보이면 시즌 탭, 아니면 상시 건물/장식 탭
- `kind`: 건물(건물 탭, 집 크기) · 장식(장식 탭, 소품 크기)
- 제외 기준: 간판 · 현판에 **글자나 로고**가 있으면 제외(docs/3D_PROPS.md 규칙 — 현지화 · 상표 문제). 테마(고양이 · 빵 · 아기자기 마을) 밖이라 뺀 것은 없었다.

### 5.2 UUID 의미 이름 규칙

- 모델을 렌더링해 직접 보고 붙인다. 형식: **`<색 · 계절 특징> + <건물/장식 종류>`**, 한국어 2~4어절.
  예: `variant_d3594da6` → "포인세티아 눈 지붕 오두막".
- 게임 id 는 영문 snake_case `h3d_<특징>_<종류>`(예 `h3d_poinsettia_cottage`), 원본 UUID 는 매니페스트에 남긴다.
- 같은 이름이 겹치면 색을 하나 더 붙인다(예 "눈 지붕 치즈 오두막" / "눈 덮인 민트 지붕 치즈 오두막").

### 5.3 반영한 변형 10종

| 원본 | 의미 이름 | 쓰는 곳 |
| --- | --- | --- |
| `cherry_blossom_bakery_lavender` | 라벤더 벚꽃 빵집 | `h3d_lavender_blossom_bakery` (season:spring) |
| `matcha_ice_cream_shop` | 말차 아이스크림 가게 | `h3d_matcha_ice_cream` (season:summer) |
| `spring_cherry_blossom_cat_bakery_kiosk` | 벚꽃 고양이 빵 가판 | `h3d_blossom_kiosk` (season:spring) |
| `summer_beach_cat_bakery_kiosk` | 해변 고양이 빵 가판 | `h3d_beach_kiosk` (season:summer) |
| `variant_3f76b4f1` | 단풍 호박 고양이 빵집 | `h3d_maple_pumpkin_bakery` (season:autumn) |
| `variant_89665cac` | 오렌지 민트 지붕 카페 | `h3d_orange_mint_cafe` (season:summer) |
| `variant_c3581a41` | 단풍 책 오두막 | `h3d_maple_book_cottage` (season:autumn) |
| `variant_d3594da6` | 포인세티아 눈 지붕 오두막 | `h3d_poinsettia_cottage` (season:winter) |
| `winter_christmas_cat_bakery_kiosk` | 크리스마스 고양이 빵 가판 | `h3d_christmas_kiosk` (season:winter) |
| `winter_hair_salon` | 겨울 고양이 미용실 | `h3d_winter_hair_salon` (season:winter) |

### 5.4 카탈로그 후보 29종 (아직 반입 안 함)

| 원본 | 의미 이름 | 계절 | 종류 |
| --- | --- | --- | --- |
| `variant_0ab3f6a7` | 무지개 지붕 장난감 가게 | 상시 | 건물 |
| `variant_2374403f` | 딸기 케이크 고양이 집 | 상시 | 건물 |
| `variant_d18c89de` | 노란 지붕 잼 창고 | 상시 | 건물 |
| `variant_f1c217f4` | 허브 화분 약국 | 상시 | 건물 |
| `variant_06fc7547` | 치즈 든 파란 고양이 조각 | 상시 | 장식 |
| `variant_185359ef` | 보라 고양이 시계 가로등 | 상시 | 장식 |
| `variant_8dd9dad5` | 단풍잎 지붕 고양이 오두막 | 가을 | 건물 |
| `variant_aa686e83` | 보라 호박 고양이 집 | 가을 | 건물 |
| `variant_edd23a5a` | 빨간 지붕 호박 오두막 | 가을 | 건물 |
| `variant_9532e7d8` | 고양이 허수아비 | 가을 | 장식 |
| `variant_c51a8cd3` | 호박 안은 흰 고양이 조각 | 가을 | 장식 |
| `variant_11412cc4` | 라일락 꽃지붕 오두막 | 봄 | 건물 |
| `variant_81e051ad` | 라벤더 지붕 튤립 오두막 | 봄 | 건물 |
| `variant_cebda4b0` | 벚꽃 지붕 튤립 오두막 | 봄 | 건물 |
| `variant_f06fee5b` | 분홍 꽃지붕 정원 오두막 | 봄 | 건물 |
| `variant_033e280c` | 레몬 지붕 고양이 오두막 | 여름 | 건물 |
| `variant_178ae57d` | 산호색 고양이 버섯집·파라솔 | 여름 | 건물 |
| `variant_1aed5ab3` | 딸기 고양이 아이스크림 집 | 여름 | 건물 |
| `variant_2bc0b075` | 해바라기 고양이 미용실 | 여름 | 건물 |
| `variant_7f415829` | 해바라기 지붕 수국 오두막 | 여름 | 건물 |
| `variant_bb202cc8` | 청록 지붕 해바라기 치즈 오두막 | 여름 | 건물 |
| `variant_c1ff5575` | 고양이 귀 비치 파라솔·의자 | 여름 | 장식 |
| `watermelon_parasol_orange` | 오렌지 수박 파라솔 | 여름 | 장식 |
| `variant_2514e87f` | 눈 덮인 민트 지붕 치즈 오두막 | 겨울 | 건물 |
| `variant_415b8cc4` | 눈 지붕 치즈 오두막 | 겨울 | 건물 |
| `variant_aec88ec3` | 파란 트리 고양이 오두막 | 겨울 | 건물 |
| `variant_f2936a8a` | 눈 지붕 우체국 | 겨울 | 건물 |
| `variant_22f85a1a` | 귀마개 눈고양이 | 겨울 | 장식 |
| `variant_2e5a3fd7` | 분홍 목도리 눈고양이 | 겨울 | 장식 |

29종을 모두 반입하면 팩 약 +4.4 MB, 라이트 약 +1.8 MB 로 예상한다(20종 실측 기준 비례).

### 5.5 제외 16종

| 원본 | 붙였던 이름 | 제외 사유 |
| --- | --- | --- |
| `peach_beach_cafe` | 복숭아 해변 카페 | 간판 글자 "Creamery" |
| `summer_toy_shop` | 여름 장난감 가게 | 간판 글자 "Barkery" |
| `variant_0435a799` | — | 간판·현판에 글자/로고 |
| `variant_0c605b13` | — | 간판·현판에 글자/로고 |
| `variant_0e302da0` | — | 간판·현판에 글자/로고 |
| `variant_36299513` | — | 간판·현판에 글자/로고 |
| `variant_49867da1` | — | 간판·현판에 글자/로고 |
| `variant_515b5a1b` | — | 간판·현판에 글자/로고 |
| `variant_6bfcc139` | — | 간판·현판에 글자/로고 |
| `variant_6f439ee0` | — | 간판·현판에 글자/로고 |
| `variant_72a9edaa` | — | 간판·현판에 글자/로고 |
| `variant_94c13bda` | — | 간판·현판에 글자/로고 |
| `variant_a8cc06df` | — | 간판·현판에 글자/로고 |
| `variant_b17567ee` | — | 간판·현판에 글자/로고 |
| `variant_c8bb5b0c` | — | 간판·현판에 글자/로고 |
| `variant_e374b309` | — | 간판·현판에 글자/로고 |

## 6. 검사

- `tools/check_glb.test.mjs` · `tools/town_content.test.mjs`: 20종 파일 · ready 목록 · 화면 삼각형 예산(원본 합계 2,063,311 = 1,903,564 + 159,747).
- `tools/town_deco.test.mjs`: 가게 6곳 순서 · 레벨.
- `tools/town_layout.test.mjs` · `tools/town_plots.test.mjs`: 상점가 배치(약국 군집 포함) 합격 기준.
