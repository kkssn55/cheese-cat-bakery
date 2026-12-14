# Tripo HD GLB 26종 → 마을 소품 경량본

Drive 'cheese-cat tripo' 에 2026-12-14 22:17 ~ 22:53 UTC 에 올라온 HD GLB 26종은 개당 136 ~ 143 MiB 다.
**원본 HD 는 Drive 에 그대로 둔다.** 저장소에는 아래 도구로 만든 경량본만 넣는다(CI 상한 10 MB, 마을 소품 예산 2 MB · 삼각형 8,000 · 텍스처 1,024).

## 도구

```bash
node tools/optimize_hd_glb.mjs <HD.glb 또는 폴더> <출력 폴더> --tris 8000 --tex 1024 --max-mb 2
```

중복 제거 → 꼭짓점 용접 → meshoptimizer 단순화(오차 상한 1% → 3% → 8% 순으로 목표 삼각형까지) → 정리 → 텍스처 축소(sharp, 원래 형식) → 그래도 크면 텍스처를 절반씩(최소 256).
파일마다 원본/경량본 용량 · 삼각형 · 텍스처 긴 변 · 크기(m) 를 JSON 한 줄로 출력한다. 결과는 `node tools/check_glb.mjs <파일>` 로 다시 검사한 뒤 슬롯 이름으로 반입한다(`docs/3D_PROPS.md`).

## 검증 (합성 HD)

| 입력 | 출력 | 삼각형 | 텍스처 | 시간 |
| --- | --- | --- | --- | --- |
| 186.09 MiB (구 1,620,000 삼각형 · 4096² PNG 3장, 무작위 잡음) | **0.62 MiB** | 1,620,000 → 8,000 (0.49%) | 4096 → 512 (잡음은 압축이 안 돼 2 MB 를 넘지 않게 한 단계 더 줄임) | 3.1 초 |

`check_glb` 통과(10 MB · 30만 삼각형 상한 안). 실제 Tripo 텍스처는 잡음보다 훨씬 잘 압축되므로 보통 1,024 에서 멈춘다.

## 실제 26종이 아직 안 들어온 이유

클라우드 세션의 Drive 커넥터는 10 MB 넘는 파일을 내려받지 못한다(HD 26종 모두 해당). 다음 중 하나로 진행한다.

1. Drive 를 동기화한 컴퓨터(또는 이 저장소를 연 Claude Code 로컬 세션)에서 `npm ci` 후 위 명령을 HD 폴더에 한 번 돌리고, 경량본(개당 1 MB 안팎)을 Drive 의 별도 폴더(예: `cheese-cat tripo/lite`)에 올린다 → 다음 세션이 커넥터로 받아 반입.
2. 또는 경량본을 바로 브랜치에 커밋해 PR 로 올린다.

26종 목록(Drive 이름): hay_bale · basket_of_eggs_with_wheat_stalks · wooden_wheelbarrow · chicken_coop · pretzel_stand · glass_pastry_dome_cloche · beehive · vegetable_garden · picnic_table · chalkboard_menu_sign · tiered_cake_stand · street_lamp · birdhouse · mixing_bowl · jam_jars_shelf · donut_display_tower · hand_water_pump · garden_gazebo · rolling_pin · glass_cookie_jar · white_fence · wooden_signpost · croissant_baking_tray · birthday_cake · topiary_shrubs · vintage_cash_register (모두 `cute_chibi_*_3d_model.glb`).
베이커리 안 소품(케이크 스탠드 · 쿠키 병 · 밀대 · 반죽 볼 · 계산대 등 12종)은 메인 2.5D 가구(`props.json`, 예산 2 MB · 12,000 삼각형)로, 나머지 14종은 마을 소품으로 쓴다. 이미 같은 용도 슬롯이 있는 것(벌통 · 채소 텃밭 · 새집 · 외바퀴 수레 · 길 안내판 · 흰 울타리)은 반입 때 기존 것과 비교해 교체 여부를 정한다.
