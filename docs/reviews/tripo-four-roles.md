# 신규 Tripo 4종 · 기존 마을 소품과 용도 비교

[PR #14 b570043](https://github.com/kkssn55/cheese-cat-bakery/tree/b570043) 기준. www/assets/models/town.json의 고유 ready ID 143개, 원본명 기록과 docs/3D_PROPS.md에 신규 영문명 4개가 그대로 등장한 사례는 0건이다. 용도는 2종이 크게 겹치고 1종은 부분 중복, 1종은 신규 후보다. 원본 GLB가 없어 외형·파일 동일성과 실제 배치 적합성은 미판정이다.

| 신규명 | 기존 반입 기록과 판정 | 마을 배치 후보 |
|---|---|---|
| butter_bridge | **높음**. wooden_bridge_patch.glb는 ground_arch_bridge, small_wooden_bridge.glb는 ground_wooden_bridge다. 공원에도 park_paw_bridge와 park_pudding_pond의 스푼 다리가 있다. | 가게 5단계 개울 나무다리 자리 (−1.25, 11.5)의 버터 테마 교체안. 기존 수상 다리와 동시 추가는 보류한다. |
| egg_carton_greenhouse | **부분**. strawberry_jam_jar_greenhouse.glb는 공원 2단계 park_jam_greenhouse다. 농장의 farm_egg_cart는 달걀 소재만 같고 수레 용도다. | 재료 창고 6레벨 허수아비 농장에 달걀 수레와 구별되는 재배 전시로 검토한다. 공원의 온실 옆에는 추가하지 않는다. |
| macaron_ferris_wheel | **높음**. waffle_ferris_wheel.glb의 park_waffle_wheel과 같은 대관람차다. plaza_macaron_lamp는 소재만 같다. | 놀이 15회 시소 공원에서 와플 대관람차 자리 (−15.7, 11.65)의 시즌 교체안. 한 번에 한 종류만 노출한다. |
| pudding_trampoline | **신규 용도 후보**. park_pudding_pond는 연못과 다리다. 공원에 시소·그네는 있으나 트램펄린 반입 기록은 찾지 못했다. | 첫 검토 순위. 놀이 1회 모래 놀이터의 놀이기구 후보로 두고 푸딩 연못과 시각적으로 분리한다. |

배치 근거는 www/js/data/town_content.js와 town_ground.js다. 표의 좌표는 기존 자리이며 신규 위치는 지정하지 않았다.
