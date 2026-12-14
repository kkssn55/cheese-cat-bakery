# Batch 11 · Tripo 8종 반입 전 중복 검수

[PR #14 b570043](https://github.com/kkssn55/cheese-cat-bakery/tree/b57004394e813d143ef0ce5d496ab64b627c9c9a) 기준. **2종은 기존 슬롯 우선, 2종은 원본 확인 후 교체 검토, 4종은 식별 보류**다. 신규 파일 8개를 일괄 등록할 근거가 없다.

## 이름이 확인된 4종

면은 삼각형, 용량은 바이트다. 아래 실측값은 저장소 파일에 해당한다. 신규 대기 파일의 동일성은 원본 대조 전까지 미확정이다.

| 전달명 / 이전 원본명 | 기존 파일 | 면 / B | 판정과 마을 배치 |
|---|---|---:|---|
| pretzel_arch_gate / town_pretzel_arch_gate.glb | town_shops_pretzel_gate.glb | 5,752 / 761,908 | 기존 원본명에 town_ 접두사. 상점가 3단계 손님 1,500, (29.3, −5.2) 유지 |
| cheese_wedge_slide / cheese_wedge_slide.glb | town_park_cheese_slide.glb | 5,902 / 567,916 | 원본명 일치. 냥냥 공원 1단계 놀이 1회, (−7.7, 19.1), 회전 π/2 유지 |
| honey_dipper_well | 동일 원본명 미발견 | 미측정 | 우물 3종과 소재 중복. 농장 꿀 테마가 필요할 때 기존 ground_stone_well 한 자리 (−20.5, −15.75), 가게 2단계 교체 후보. 같은 모델의 다른 자리까지 바뀌지 않도록 분리 |
| gingerbread_bus_stop | 동일 원본명 미발견 | 미측정 | 버스정류장 2종과 기능 중복. 정류장 1단계 알바생 1명, (−29.4, 8.6) 고양이 귀 정류장 계절 외형 후보. 동시 배치 금지 |

기존 두 파일 합계는 11,654면·1,329,824 B다. SHA-256 앞 16자리 확인값은 순서대로 4266a0ee274d1a65, ecc2feb885e19be7이다. 동일성 판정에는 전체 해시를 쓴다.

## 유사 소품 비교

| 기존 파일 | 면 | B |
|---|---:|---:|
| town_homes_cat_well.glb | 10,356 | 453,244 |
| town_park_stone_well.glb | 5,894 | 768,748 |
| town_ground_stone_well.glb | 5,864 | 566,600 |
| town_station_bus_stop.glb | 10,266 | 501,692 |
| town_homes_croissant_stop.glb | 5,778 | 566,648 |

## 기존 4종과 Claude 확인 순서

기존 ①~④는 각각 원본명·면·용량·위치 미확인이다. 공개 PR 본문은 14:53까지 대기열 소진으로 기록돼 있고 새 4종의 명단과 GLB가 확인되지 않았다. 과거 08:16, 08:29, 09:00에도 서로 다른 4종 묶음이 있어 임의 연결하지 않았다.

1. www/assets/models/town.json의 ready 143개를 파일로 대조했다. SHA-256 143개 모두 고유했다. 원본명은 _intake와 docs/3D_PROPS.md, 위치는 www/js/data/town_content.js와 town_ground.js로 확인했다. GLB JSON의 삼각형 primitive별 인덱스 수(없으면 POSITION 수)를 3으로 나눠 합산했다.
2. 원본 확보 시 기존 4종을 포함해 전체 SHA-256을 먼저 대조한다. 동일하면 추가 0건으로 처리한다. 이름만 같고 해시가 다르면 재압축·수정본 여부를 확인하고 기존 슬롯과 비교한다.
3. 신규 외형은 실측 크기·회전·바닥 접점·경로 가림을 확인한 후 교체 여부를 정한다. 지면 우물은 기존 footprint 1.2×1.2, 배율 0.85, 정류장은 기존 슬롯의 선언 범위를 기준으로 한다. 후보 위치는 실제 새 모델의 충돌 검사를 통과하기 전까지 확정하지 않는다.
