# Batch 11 공개 직후 검수표 · 마을 배치와 HUD

2026-12-14 21:27 KST 요청 기준 [PR #14](https://github.com/kkssn55/cheese-cat-bakery/pull/14) 헤드 **f7c7c5f**. 원격 claude/town-tripo-batch11과 동일 헤드의 전체 상태 PR은 각각 0건이다. #14 본문은 19:35 에셋 동결에 따라 8종을 커밋 없이 보관했다고 명시한다. **신규 6종의 실제 슬롯·좌표·가림은 미검증**이다. 아래 절차는 공개 후 읽기 전용 검수에 쓴다.

- 기존 마을 ready 143종, 파일 누락·동일 SHA-256 중복 0건. b570043 대비 town.json과 모델 GLB 변경 없음. f7c7c5f에서 node --test tools/town_content.test.mjs **47/47 통과**. 기존 배치의 기준선이다.
- 회색 태비는 20e0e03에서 얼굴·가슴 장착 기준이 갱신됐다. f7c7c5f의 props.json에서 live 추가는 pet_cat만 해당한다. pet_cat_grey는 head 매핑과 face·chestOffset만 있고 ui/cat3d.js:566의 추가 리그 조건을 충족하지 않는다. 해당 헤드까지 회색 전용 신규 리그 커밋은 확인되지 않았다.

## 1. 공개 여부와 슬롯 확정

저장소 루트에서 실행한다. 첫 명령이 실패하면 중단한다. 검수용 임시 사본에는 이미 공개된 파일만 추출한다.

```sh
set -e
git ls-remote --exit-code origin refs/heads/claude/town-tripo-batch11
git fetch origin refs/heads/claude/town-tripo-batch11
rev=$(git rev-parse FETCH_HEAD)
echo "$rev"
git diff --name-status "f7c7c5f...$rev" -- www/assets/models www/js/data/town_content.js www/js/data/town_ground.js
tmp=$(mktemp -d)
git archive "$rev" | tar -x -C "$tmp"
cd "$tmp"
node tools/check_glb.mjs --all
node --test tools/check_glb.test.mjs tools/town_content.test.mjs
node tools/town_props_test.mjs
```

- [ ] town.json의 ready·_intake, docs/3D_PROPS.md에서 원본명→슬롯→town_<id>.glb→구역·단계·좌표·회전·크기를 6행으로 고정한다. 이전 이력에서 2종을 확인할 수 있는 만큼만 적고 나머지는 공개 목록으로 확정한다. #81의 별도 4종을 자동 대입하지 않는다.
- [ ] #79 기준 honey_dipper_well은 농장 우물 외형, gingerbread_bus_stop은 정류장 외형 교체 후보에 한정한다. 기존과 동시 노출 여부를 기록한다. pretzel_arch_gate와 cheese_wedge_slide는 각각 shops_pretzel_gate, park_cheese_slide로 이미 반입돼 추가·덮어쓰기 0건이어야 한다.
- [ ] 순증 6종이면 149개다. 교체가 있으면 추가·삭제·교체를 분리한다. 전체 해시와 원본명을 비교하고 누락·중복·로드 실패 0건을 확인한다. 신규 ID가 기존 테스트의 고정 목록에서 빠졌으면 수동 대조 전 판정 보류.

## 2. 배치 수용선

| 항목 | 확인 방법과 기준 |
|---|---|
| 길·걷는 띠 | 회전·배율 반영 바닥 상자로 실제 길과 교차 0. 지면 장식은 길 바깥 0.2, 중심선 양옆 0.95+0.4+0.1=1.45, 휴식 영역 바깥 몸 반경 0.4 확보. 수레는 별도 차선과 몸체 검사 |
| 소품·지면·건물 | 가게 1~5 × 구역 0~3 및 개별 해금 직전·직후. 신규끼리와 기존 소품·꽃밭·풀숲·풀포기·지면 장식·건물 3D 침범 0. 지면 장식과 건물 여유 0.3. 코드 대체와 실제 GLB 두 상태 모두 확인 |
| 이동 | 손님·고양이·수레·알바생을 단계별 150초씩 5회, 접촉 0. 신규 6종 모두가 검사 대상에 포함됐는지 ID별 기록 |
| 카메라 | 55° 직교, 줌 1·1.9. 신규 목표는 건물·지면에 의한 가림 0%, 소품 간 양방향 각 10% 이하. 기존 일반 검사 25%만으로 승인하지 않는다. 지면 상자 x0,z0,x1,z1,y0,y1을 투영 시 x0,x1,y0,y1,z0,z1로 변환 |

## 3. 가로 화면 6종과 이름표

- [ ] #77과 같은 SE 667×375, 15 852×393, Pro Max 932×430, Galaxy 915×412, iPad 1180×820, 데스크톱 1280×720에서 안전 영역 0으로 먼저 비교한다. x=−33…33, z=−22…24, 간격 1.5, 줌 1, clampPan 후 중복 제거. 각 357/289/289/255/459/357곳, 총 2,006곳이다.
- [ ] 구역 9개 중심을 elementFromPoint로 검사한다. 기존 228곳, 안내 접기와 쌓임 변경 모형 59곳(제목 0·가게로 59), 역방향 제목 중심 가림 43곳은 #77 비교값이다. 같은 UI 조건에서 신규 가림 증가 0건, 구역 탭 54/54, 선택 카드가 선택 이름표를 덮는 경우 0건을 요구한다.
- [ ] WebGL 소품은 DOM 검사만으로 판별할 수 없다. 6종 × 6화면 × 줌 2개 × 안전 영역 0·좌·우 = 216조건에서 투영 상자와 실제 HUD·이름표 사각형 교차를 찾고 초점 이동 후 화면을 확인한다. 구역 간·고양이 이름표 겹침 0, 선택 대상 중심 가림 0, 가게로 버튼 탭 실패 0. 드래그 중·복귀 후 모두 검사한다. 상시 HUD를 늘리지 않는다.
- [ ] 통합 마을 UI가 없으면 해당 항목은 미검증으로 남긴다. 화면 모형과 iOS·Android 실기기 결과를 분리해 커밋·슬롯·화면·줌·카메라 중심·실패 사유만 기록한다. 바이너리와 캡처는 올리지 않는다.
