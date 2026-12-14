# P1-2 · 마을 모델 검사 로그와 반입 상태

[#61 ④](https://github.com/kkssn55/cheese-cat-bakery/pull/61) 검산 기준은 [#14 · 5525a93](https://github.com/kkssn55/cheese-cat-bakery/tree/5525a93)이다. 게임 상태와 에셋 변경은 없다.

## 확인 결과

- tools/town_props_test.mjs:153–169의 READY와 www/assets/models/town.json의 ready를 순서까지 대조했다. 143개 일치, 중복 0개, Git 트리에서 town_<id>.glb 누락 0개다. ground_ 접두사 72종과 나머지 71종이다.
- 같은 커밋의 기존 실행 기록에서 196행은 요청 143개, 502행은 예산 검사 130개로 출력했다. 485행의 실제 LOD 키 수 143개 단언은 통과했다. 13개 차이는 출력 오류다. 486–487행의 후반 지면 145곳과 예산 대상 246개(99+2+145)는 배치 단위다.
- docs/DESIGN.md:283 끝의 ‘생성 중 → 예약 슬롯만’ 3종은 모두 ready와 www/js/data/town_content.js의 farm에 있다. 296행과 맞춰 현재 상태를 정정한다. 21행은 수익 설명이므로 그대로 둔다.

## Claude 적용 순서 · 난이도 낮음

1. tools/town_props_test.mjs에서 196행의 성공 로그를 asked가 유효한 실제 로드 검사 블록 안으로 옮긴다. 요청 수는 asked.length, 반입 성공 수는 r.loaded.loaded.length로 표시한다. 171–172행 READY 및 파일명 대조는 유지한다. 실패 문구의 한글 고정 수량도 제거한다.
2. 485행 앞에서 const lodCount = Object.keys(r.lods).length를 구한다. assert.equal(lodCount, 143)은 유지하고 502행에 lodCount를 보간한다. 기대값을 실측 목록에서 만들면 누락 회귀를 놓친다. LOD 키 정렬본과 독립 READY 정렬본도 비교하려면 READY를 두 블록의 공통 범위로 옮긴다.
3. DESIGN.md:283의 과거 기록에 시점을 붙이고 마지막 문장을 다음으로 교체한다. “재료 농장의 크루아상 아치(farm_croissant_arch), 치즈 조각 화단(farm_cheese_bed), 프레첼 울타리(farm_pretzel_fence)는 반입 완료했다. 현재 반입 목록은 town.json의 ready를 따른다.” 280행의 미반입 밀밭과 우유 가게는 ready에 없으므로 유지한다.

## 구현 후 수용 테스트

| 입력 | 합격 기준 |
|---|---|
| node tools/town_props_test.mjs 정상 실행 | 요청·성공·LOD 모두 143, 기존 130개 문구 0회. 배치 145곳과 246개 단언 유지 |
| 임시 목록에서 1개 누락 또는 동일 개수로 다른 ID 대체 | 각각 개수 또는 ID 검사가 실패하고 해당 성공 로그 없음 |
| 출력 함수에 144 입력 | 출력은 144, 본 검사의 승인 기준 143은 그대로 유지 |
| 설계서와 ready 재대조 | 농장 3종 모두 현재 반입으로 표시. 예약 상태 오기 0건 |

이번에는 목록·경로와 기존 로그를 대조했다. 변경 후 실행 및 실패 주입은 구현 단계에서 수행한다.
