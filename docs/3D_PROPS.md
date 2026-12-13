# 3D 소품(GLB) 얹기 — 2.5D 구조

## 방식

씬은 2D 캔버스(손그림 스프라이트)이고, 3D 소품은 **런타임에 스프라이트로 구워서** 같은 캔버스에 그립니다.

```
GLB ─ Three.js(직교 카메라, 살짝 내려다보는 각도) ─ 512px 오프스크린 렌더
    ─ 크레용색 외곽선 입히기 ─ 2D 씬에 y-정렬로 그리기
```

- 2D 캐릭터와 앞뒤 관계(y-정렬)가 그대로 맞습니다. 손님이 캣타워 뒤로 지나갑니다.
- 외곽선을 입혀 손그림 톤에 섞이고, 낮밤 조명도 2D 와 똑같이 받습니다.
- 회전하거나 애니메이션이 재생될 때만 다시 굽기 때문에 모바일 부담이 작습니다.
- three.js 는 매니페스트에 소품이 있을 때만 로드되고, WebGL 이 안 되면 2D 그림으로 폴백합니다.

구현: `www/js/game/props3d.js` (렌더/굽기), `www/js/game/render.js` (`drawProp(...) || 2D그림`).

## 트리포 GLB 넣는 법

1. GLB 를 `www/assets/models/` 에 넣습니다. (권장: 5MB 이하, 텍스처 1024 이하, Y-up, 정면이 +Z)
2. `www/assets/models/props.json` 의 `props` 에 항목을 추가합니다.

```json
{
  "props": {
    "cattower": { "file": "cattower.glb", "height": 215, "yaw": -22, "pitch": 14, "perch": { "up": 0.93, "side": -0.12 } },
    "oven":     { "file": "oven.glb",     "height": 215, "yaw": -15 },
    "shelf":    { "file": "shelf.glb",    "height": 310, "yaw": 0 },
    "cat_cheese": { "file": "cat_cheese.glb", "height": 165, "kind": "actor", "outline": false }
  }
}
```

| 키 | 뜻 |
|---|---|
| id | 교체할 대상. `pantry` `oven` `shelf` `counter` `cattower` `cat_cheese` `cat_milk` `cat_choco` `cat_calico` |
| `file` | GLB 파일명 |
| `height` | 씬에서의 모델 높이(px, 1280x720 기준) |
| `yaw` / `pitch` | 모델 좌우 회전 / 카메라가 내려다보는 각도(도). 기본 0 / 14 |
| `outline` | 크레용 외곽선 (기본 true) |
| `perch` | 캐릭터가 올라앉는 지점. `up` = 높이 대비 비율, `side` = 좌우 오프셋 비율 |
| `kind: "actor"` | 고양이 스프라이트를 이 GLB 로 교체 |

모델은 자동으로 "바닥 중앙 = 기준점"으로 정렬됩니다. GLB 에 애니메이션 클립이 있으면 첫 번째 클립이 반복 재생됩니다.

## 지금 상태와 한계

- 들어 있는 `cattower.glb` 는 파이프라인 확인용 **임시 모델**입니다(`npm run glb:placeholder` 로 생성). 같은 파일명으로 덮어쓰면 교체됩니다.
- 진열대를 GLB 로 바꾸면 빵·재고 표시는 기존 2D 좌표(`layout.js slotPos`)에 그려지므로, 모델 선반 높이에 맞춰 좌표 조정이 필요합니다.
- 오븐을 GLB 로 바꾸면 2D 오븐의 불빛·김 연출은 빠지고 굽기 말풍선만 남습니다.
- 고양이 GLB(`kind: "actor"`)는 정지 포즈를 한 번 구워 스프라이트로 씁니다. 걷기 애니메이션 연동과 꾸미기 액세서리 위치 맞춤은 아직 없습니다.
- 실제 트리포 모델로는 아직 확인하지 못했습니다. 재질(PBR)·크기에 따라 조명 세기(`props3d.js makeProp`) 조정이 필요할 수 있습니다.

## 모바일 에셋 예산 (Codex PR #44 → `check_glb`)

Codex PR #44(`docs/mobile-asset-budget/`, `d86fe61`)의 장면별 예산을 `tools/check_glb.mjs` 의 `SCENE_BUDGET` 으로 옮겼다. **기준은 코드**이고 #44 의 `budget.json` 이 main 에 들어오면 `check_glb.test` 가 두 값이 같은지 본다(AGENTS.md 3.3, 다르면 이슈).

| 장면 | 슬롯 | 한 모델 용량 · 삼각형 | 텍스처 긴 변 | 프리미티브(그리기 호출) | 한 화면 합계 목표 |
| --- | --- | --- | ---: | ---: | --- |
| 메인 2.5D | `props.json` 가구 · 캣타워 (모르는 이름도 이것 — 가장 엄격) | 2 MB · 12,000 | 1024 | 4 | 40,000 삼각형 · 60 호출 |
| 탑뷰 마을 | `town_<소품>` | 2 MB · 8,000 | 1024 | 3 | 120,000 · 80 |
| 　바닥 교체 | `town_farm_wheat` · `town_bakery_building` · `town_shops_milk_shop` · `town_plaza_fountain` | 2 / 3 / 2 / 2 MB · 12,000 / 20,000 / 12,000 / 10,000 | 1024 | 3 / 5 / 3 / 4 | (위에 포함) |
| 　모양 교체 | `town_street_tree` (21그루) · `town_plaza_bread_lamp` (5개) | 1 MB · 2,000 | 1024 | 2 | 되풀이 수 × 2,000 = 52,000 (화면 예산의 절반 이하) |
| 교감 3D | `pet_cat` · `pet_cat_<털색>` | 5 MB · 50,000 | 2048 | 8 | 80,000 · 45 |
| 인트로 3D | `intro` | 5 MB · 50,000 | 2048 | 8 | 100,000 · 55 |

- **막는 것(반입 불가)은 그대로 두 가지:** 한 파일 10 MB(10,485,760 B) 초과 · 삼각형 30만 초과. 예산을 넘는 것은 **경고**다(막지 않음). 파일을 나눠 10 MB 를 피하지 않는다.
- **Tripo 리토폴로지 쿼드 수 = 삼각형 ÷ 2.** 마을 소품 쿼드 4,000 · 모양 교체(가로수 · 빵 가로등) 쿼드 1,000 · 바닥 교체 쿼드 6,000 / 10,000 / 6,000 / 5,000 · 교감 쿼드 25,000. 12-14 03:11 에 대기 중인 리토폴로지 설정(쿼드 10,000 = 삼각형 약 20,000)은 디딤돌에는 2.5배, 가로수 · 빵 가로등에는 10배라 반입해도 `check_glb` 경고가 남는다 → 쿼드 수를 위 값으로 낮춰 받는다.
- **CI 경고:** `npm test` 가 `node tools/check_glb.mjs --all` 로 `www/assets/models/*.glb` 전부를 슬롯을 찾아 검사하고 예산표를 찍는다. GitHub Actions 에서는 예산 초과가 PR 화면 경고(`::warning file=…`)로, 반입 불가는 `::error` + 실패로 나온다.
- **지금 저장소 결과 (반입 불가 0 · 예산 경고 12, 12-14 04:48):**

  | 파일 | 장면 | 용량 | 삼각형 | 프리미티브 | 텍스처 | 결과 |
  | --- | --- | --- | --- | --- | --- | --- |
  | `cattower.glb` | 메인 2.5D | 0.07 / 2 MB | 1,764 / 12,000 | **10 / 4** | - | 경고: 프리미티브 (임시 모델 — 재질 · 메시 합친 실제 모델로 바꾸면 사라짐) |
  | `pet_cat.glb` | 교감 3D | **5.46 / 5 MB** | 18,091 / 50,000 | 1 / 8 | 2048 | 경고: 용량. #44 의 "대표 교감 모델 한 개 5~10 MB 예외 검토" 대상 — 텍스처 1024 · meshopt 본을 받으면 사라짐 |
  | `pet_cat_grey.glb` | 교감 3D | 0.91 / 5 MB | 10,080 / 50,000 | 1 / 8 | 2048 | 예산 안 |
  | `town_bakery_building.glb` | 탑뷰 마을 바닥 교체 | 2.62 / 3 MB | 19,384 / 20,000 | 1 / 5 | 1024 | 예산 안 |
  | `town_bakery_cheese_bench.glb` | 탑뷰 마을 | 0.36 / 2 MB | **10,500 / 8,000** | 1 / 3 | 1024 | 경고: 삼각형 (Tripo 5,900면 리토폴로지본 — 쿼드 4,000 본이면 사라짐) |
  | `town_park_cat_ear_arch.glb` | 탑뷰 마을 | 0.51 / 2 MB | **10,499 / 8,000** | 1 / 3 | 1024 | 경고: 삼각형 (6,121면 리토폴로지본) |
  | `town_park_paw_stones.glb` | 탑뷰 마을 | **2.01 / 2 MB** | **18,946 / 8,000** | 1 / 3 | 1024 × 3 | 경고: 용량 · 삼각형 (9,895면 리토폴로지본 — 쿼드 4,000 · meshopt 본이면 사라짐) |
  | `town_plaza_fountain.glb` | 탑뷰 마을 바닥 교체 | 0.82 / 2 MB | 9,157 / 10,000 | 1 / 4 | 1024 × 3 | 예산 안 (고양이 발바닥 분수) |
  | `town_shops_milk_lamp.glb` | 탑뷰 마을 | 0.81 / 2 MB | **8,732 / 8,000** | 1 / 3 | 1024 × 3 | 경고: 삼각형 (우유병 가로등 — 8,000 이하 감축본이면 사라짐) |
  | `town_station_clock.glb` | 탑뷰 마을 | 1.0 / 2 MB | **8,583 / 8,000** | 1 / 3 | 1024 × 3 | 경고: 삼각형 (고양이 마을 시계탑) |
  | `town_homes_cat_gate.glb` | 탑뷰 마을 | 1.96 / 2 MB | **18,003 / 8,000** | 1 / 3 | 1024 × 3 | 경고: 삼각형 (고양이 귀 대문 — 쿼드 4,000 감축본이면 사라짐) |
  | `town_homes_flower_arch.glb` | 탑뷰 마을 | 0.94 / 2 MB | **10,471 / 8,000** | 1 / 3 | 1024 × 1 | 경고: 삼각형 (정원 꽃 아치) |
  | `town_park_lighthouse.glb` | 탑뷰 마을 | 0.49 / 2 MB | **9,925 / 8,000** | 1 / 3 | 1024 × 1 | 경고: 삼각형 (고양이 귀 등대) |
  | `town_shops_jam_lamp.glb` | 탑뷰 마을 | 0.48 / 2 MB | **9,938 / 8,000** | 1 / 3 | 1024 × 1 | 경고: 삼각형 (잼 병 가로등) |

  합격해 반입한 GLB 3종(치즈 · 회색 태비 · 베이커리 건물)은 예산을 넣은 뒤에도 그대로 반입 가능이다(`check_glb.test` "모바일 에셋 예산"). 12-14 03:52 · 04:20 · 04:48 Tripo 10종은 받은 그대로(바이트 일치) 반입했고 경고는 막지 않는다 — 다음 감축본이 오면 같은 파일명으로 덮어쓴다.
- **한 화면 합계는 실기기에서 잰다:** 파일 검사기는 한 파일만 본다. 마을의 모든 슬롯이 예산을 꽉 채운 GLB 가 되면 소품 43 × 8,000 + 바닥 교체 54,000 + 모양 교체 52,000 = 450,000 삼각형으로 화면 예산 12만을 넘는다 → #44 대로 근거리 · 중거리 · 원거리 LOD(8,000 / 2,000 / 400) · 원거리 컬링을 통합 때 넣는다. 지금 실제 GLB 는 베이커리 건물 19,384 + 고양이 발바닥 분수 9,157 + 소품 9종 105,597(디딤돌 18,946 · 고양이 귀 대문 18,003 · 벤치 10,500 · 귀 아치 10,499 · 정원 꽃 아치 10,471 · 잼 병 가로등 9,938 · 고양이 귀 등대 9,925 · 우유병 가로등 8,732 · 시계탑 8,583) = **134,138 삼각형 — 후반에 모든 구역이 다 자라 한 화면에 다 보이면 화면 예산 12만의 112%** (나머지 소품은 코드 도형). 그 전 단계(구역마다 처음 소품만)나 줌 1.9 에선 예산 안이지만, 다음 Tripo 반입부터는 쿼드 4,000(삼각형 8,000) 이하 감축본으로 받고, 지금 반입본 중 대문 · 디딤돌(각 약 18,000)부터 감축본으로 덮어쓰면 약 21,000 이 줄어 12만 안으로 들어온다. 통합 때 LOD · 원거리 컬링(#44)도 같이 넣는다.

## 교감 화면의 3D 고양이 (`pet_cat`)

교감 화면은 구워서 쓰지 않고 실시간으로 그린다 (`www/js/ui/cat3d.js`). 털색마다 모델 슬롯이 따로 있고(`www/js/data/coats.js`), 교감 화면 오른쪽 "털색" 버튼으로 언제든 바꾼다.

| 털색 | 슬롯(`props.json` 의 키) | 파일 (`www/assets/models/`) | GLB 가 없을 때 |
| --- | --- | --- | --- |
| 치즈 (기본) | `pet_cat` | `pet_cat.glb` **(반입됨)** | 2.5D 손그림 퍼펫 (`ui/cat25d.js`) — 파일이 깨져도 코드 고양이가 아니라 이 퍼펫 |
| 흰색 | `pet_cat_milk` | `pet_cat_milk.glb` | 코드로 만든 3D 고양이 (흰 털) |
| 삼색 | `pet_cat_calico` | `pet_cat_calico.glb` | 코드로 만든 3D 고양이 (흰 털 + 주황 · 고동 얼룩) |
| 검은색 | `pet_cat_choco` | `pet_cat_choco.glb` | 코드로 만든 3D 고양이 (먹색 털 + 호박색 눈동자 둘레) |
| 회색 태비 | `pet_cat_grey` | `pet_cat_grey.glb` **(반입됨)** | 코드로 만든 3D 고양이 (은회색 털 + 짙은 회색 이마 · 꼬리 줄무늬) |

- 슬롯에 항목을 넣기 전까지는 폴백만 보인다. 항목이 있는데 파일이 깨졌거나 없으면 콘솔 경고 하나만 남기고 폴백한다 (스모크 테스트가 확인).
- 메인 화면(2.5D 베이커리)의 내 고양이 그림은 아직 치즈 한 종이다. 털색별 2D 그림(아래 Sheet 반입)이 들어오면 함께 바꾼다.

### Tripo 리깅 GLB 현황 (2026-12-13 확인)

| 모델 | 받은 파일 (저장소 밖) | 들어갈 자리 | 저장소 · 빌드 | 판정 |
| --- | --- | --- | --- | --- |
| 검은 고양이 리깅본 | 약 3.5 MB | `pet_cat_choco` → `www/assets/models/pet_cat_choco.glb` | **미반입** (모든 브랜치에 없음 → TestFlight 빌드에도 없음) | 10 MB 이하라 크기는 통과. `check_glb` · 눈 검수 후 반입 |
| 흰 고양이 리깅본 | 약 2.9 MB | `pet_cat_milk` → `www/assets/models/pet_cat_milk.glb` | **미반입** | 같음 |
| 삼색 고양이 리깅본 | 약 3.5 MB | `pet_cat_calico` → `www/assets/models/pet_cat_calico.glb` | **미반입** | 같음 |
| 회색 태비 리깅본 `grey_tabby_rigged.glb` (23:42 전달) | 930 KB · 스마트 메시 5,132 면(삼각형 10,080) | `pet_cat_grey` → `www/assets/models/pet_cat_grey.glb` | **반입 완료** (main `e0b3a52` → 12-14 02:30 슬롯 이름으로) | `check_glb` 반입 가능 · 눈 검수 합격 (아래 "반입 완료") |
| 치즈 태비 라이트 리깅본 `cheese_tabby_light_rigged.glb` | 5.46 MB · 삼각형 18,091 · 텍스처 2048 × 3 | `pet_cat` → `www/assets/models/pet_cat.glb` | **반입 완료** (main `e0b3a52` → 12-14 02:30) | `check_glb` 반입 가능(5 MB 권장 초과 경고) · 눈 검수 합격: 작은 점눈 · 무광 점토 질감 · 쇠맛 없음. 아래 스마트 메시 4종과 다른 모델 |
| 회색 태비 HD 텍스트 생성 3회 | — | 어디에도 연결하지 않음 | — | **반입 금지** (큰 눈알로 폐기) |
| 치즈 태비 스마트 메시 4종 | — | 어디에도 연결하지 않음 | — | **반입 금지** (검수 탈락: 눈알이 튀어나온 큰 눈알 지오메트리. 텍스처로 고칠 수 없다) |
| 검은 고양이 원본 | 134.6 MB · 약 488만 면 | — | — | **반입 금지** (CI 10 MB 초과. 위 리깅본으로 대체) |
| 이전에 반려된 Tripo 모델 | — | — | — | **반입 금지** |

- 저장소의 털색 GLB 는 치즈 태비(`pet_cat.glb`) · 회색 태비(`pet_cat_grey.glb`) 두 개다. 교감 탭을 열면 기본 털색 치즈가 실제 3D 로 뜨고, 흰 · 삼색 · 검은색은 코드 3D 고양이로 돈다.
- 리깅본이 오면 위 슬롯 그대로 들어간다. 게임이 본 이름에서 머리 · 목 · 귀 L/R · 꼬리를 찾고(`Head` · `Neck` · `Ear_L` · `Ear_R` · `Tail1…` 같은 이름), 클립은 idle · jump · pet 이 들어간 이름을 찾는다. 이름이 다르면 슬롯의 `bones` · `clips` 로 짝을 지정한다(아래 키 설명).
- `tools/coat_glb_test.mjs` 가 이 경로를 확인한다: 테스트 안에서 만든 리깅 GLB(본 7개 · 클립 2개)를 흰 · 삼색 · 검은 · 회색 태비 슬롯에 끼워 교감 화면이 3D(GLB)로 뜨고 본 · 클립을 찾고 쓰다듬기가 닿는지, 한 색만 없거나 깨지면 그 색만 폴백하는지.
- 마을 탑뷰(`claude/fervent-pascal-5302mc` 의 e8c4f24, 아직 PR 아님)의 내 고양이는 코드로 만든 작은 메시라 GLB 를 읽지 않는다. 통합 뒤 같은 털색 슬롯을 공유하도록 잇는다(`docs/merge-checklist-v07.md`).

### 털색 5종 슬롯 현황 (2026-12-14 02:30)

| 털색 | 슬롯 → 파일 (`www/assets/models/`) | 받은 Tripo 모델 (저장소 밖) | 상태 | 지금 교감 탭 |
| --- | --- | --- | --- | --- |
| 치즈 태비 (기본) | `pet_cat` → `pet_cat.glb` | 라이트 리깅본 5.46 MB · 18,091 삼각형 (스마트 메시 4종은 큰 눈알 지오메트리로 **반입 금지** 그대로) | **반입 완료** | **실제 3D (Tripo GLB)** |
| 흰색 | `pet_cat_milk` → `pet_cat_milk.glb` | 리깅본 약 2.9 MB | 다운로드됨 · 미반입 | 코드 3D 고양이 (흰 털) |
| 삼색 | `pet_cat_calico` → `pet_cat_calico.glb` | 리깅본 약 3.5 MB | 다운로드됨 · 미반입 | 코드 3D 고양이 (흰 털 + 얼룩) |
| 검은색 | `pet_cat_choco` → `pet_cat_choco.glb` | 리깅본 약 3.5 MB (원본 134.6 MB 는 **반입 금지**) | 다운로드됨 · 미반입 | 코드 3D 고양이 (먹색 + 호박색 눈동자 둘레) |
| 회색 태비 | `pet_cat_grey` → `pet_cat_grey.glb` | `grey_tabby_rigged.glb` 930 KB · 5,132 면 (점눈 이미지 → 스마트 메시 → 텍스처 → 자동 리깅 합격, HD 텍스트 3회는 큰 눈알로 폐기) | **반입 완료** | **실제 3D (Tripo GLB)** |

- `props.json` 의 `props` 에는 `pet_cat` · `pet_cat_grey` 두 줄만 있다 → 흰 · 삼색 · 검은색은 폴백으로 돈다. 저장소에는 가짜 · 자리표시 털색 GLB 를 넣지 않는다.
- 슬롯 · 버튼 · 폴백은 다섯 털색 모두 이미 연결돼 있다 (`data/coats.js`, 교감 화면 "털색" 줄). GLB 는 파일을 넣고 `props.json` 에 한 줄을 추가하면 바로 그 털색에 뜬다.
- 털색을 하나씩 따로 넣어도 된다. 한 털색이 없거나 깨지면 그 털색만 폴백한다 (`coat_glb_test` 두 번째 장면).
- 털색 버튼 다섯 개는 가장 좁은 화면(iPhone SE 가로 667×375)에서도 한 줄에 들어간다. 회색 태비 폴백 화면: `docs/screenshots/coat_grey_tabby.png`.

### 반입 완료: main `e0b3a52` 의 Tripo GLB 3종 (2026-12-14 02:30)

사용자가 `main` 에 받은 이름 그대로(`browser-download-…`) 올린 세 파일을 이 PR 에서 `main` 을 합친 뒤 슬롯 이름으로 옮겼다(`git mv`, 내용은 그대로). 게임이 바로 읽는다.

| 받은 파일 | 슬롯 → 파일 | 크기 · 삼각형 | `check_glb` | 눈 검수 (`glb_preview` · 실제 화면) | 연결 |
| --- | --- | --- | --- | --- | --- |
| `…cheese_tabby_light_rigged.glb` | `pet_cat` → `pet_cat.glb` | 5.46 MB · 18,091 · 텍스처 2048 × 3 | 반입 가능. 경고: 5 MB 권장 초과 · metallicRoughness 텍스처(미리보기로 금속 느낌 없음 확인) · 귀/꼬리 본 없음 · meshopt 아님 | 합격: 작은 점눈 · 무광 점토 질감 · 쇠맛 없음 · 아기 비율. 왼쪽 옆머리에 작은 이음새 한 점(얼굴 가운데 아님) | `props.json` `pet_cat` |
| `…grey_tabby_rigged.glb` | `pet_cat_grey` → `pet_cat_grey.glb` | 0.91 MB · 10,080 · 텍스처 2048 | 반입 가능. 경고: 귀/꼬리 본 없음 | 합격: 작은 점눈 · 매끈한 무광. 팔을 벌린 A 자세 그대로(아래) | `props.json` `pet_cat_grey` |
| `…cozy_cheese-cat_bakery_building_3d_model.glb` | `town_bakery_building` → `town_bakery_building.glb` | 2.62 MB · 19,384 · 텍스처 1024 × 3 | 반입 가능(바닥 교체 상한 20,000 · 3 MB 안). 경고: metallicRoughness 텍스처 · 떨어진 작은 조각 2개(54면) · meshopt 아님 | 합격: 따뜻한 점토 집 · 무광 · 쇠맛 없음 · 글자/로고 없음 · 떨어진 조각 = 지붕 위 장식 공(지붕에 붙어 보임) | `town.json` `ready` |

- **리깅:** 두 고양이 모두 Tripo 자동 리깅(mixamo 본 65개, `mixamorig:Head` · `Neck` · 팔다리)이라 귀 · 꼬리 본과 클립이 없다 → 쓰다듬으면 머리 기울임 · 몸 눌림 · 골골 소리만, 귀 눕힘 · 꼬리 살랑은 없다. 슬롯에 `"bones": { "head": "mixamorig:Head" }` 를 적었다. three.js 는 노드 이름의 `:` 를 지워서(`mixamorigHead`) 받은 이름 그대로는 못 찾던 것을 `cat3d.js` 가 같은 규칙으로 맞춰 찾게 고쳤다.
- **회색 태비 A 자세:** 팔 본을 돌려 내려 봤더니(25° · 45° · 60°) 스킨 가중치 때문에 앞치마가 찢어져서 받은 자세 그대로 둔다. 귀 · 꼬리 본과 팔 내린 자세가 필요하면 Tripo 에서 리깅을 다시 받는다.
- **치즈 폴백:** 치즈 GLB 가 없거나 깨지면 코드 3D 고양이가 아니라 원래의 2.5D 손그림 퍼펫으로 돌아간다(`glbOnly`, `coat_glb_test` 두 번째 장면).
- **베이커리 건물:** 높이 6.6 에 맞춰 6.5 × 6.3 으로 줄고 정면이 z -5.82 다. 코드 베이커리 지붕 바닥(x -14.4~-4.6, z -12.6~-5.3) 안이라 그 밖을 걷는 손님 · 고양이와 닿지 않고, 문 앞(손님이 서는 z -4.4)과 1.0 띄운다. 창가 꽃 상자(벽 높이 0.55)가 오른쪽 앞 모서리를 0.1~0.2 파고들어서, GLB 일 때만 돌 기단 앞 땅 화단(z -5.55)으로 내린다(`TOWN_BASE.bakery_building.glbProps`). 문 옆 등불 · 지붕 빵 간판은 그대로 파고듦 0. 마을 쪽 코드 간판("치즈냥 베이커리" 판)은 GLB 정면 문 · 창을 가려서 GLB 일 때 그리지 않는다(`docs/merge-checklist-v07.md` 6.4 여섯째).
- 확인: `check_glb.test` "저장소 GLB" (모든 GLB 가 슬롯 이름 · 반입 가능 · `props.json` / `town.json ready` 와 짝), `coat_glb_test` 세 번째 장면(실제 두 GLB → 3D · 머리 본 · 쓰다듬기), `town_props_test` 일곱 번째 장면(실제 건물 GLB 자리 · 벽 소품 파고듦 0 · 깨지면 코드 건물), 마을 실물 임시 워크트리 측정(가게 1~5단계 겹침 0 · 오류 0).

### 회색 태비 반입 (`grey_tabby_rigged.glb` → `pet_cat_grey.glb`)

1. **이름부터 바꾼다.** 받은 `grey_tabby_rigged.glb` 를 `pet_cat_grey.glb` 로 바꾼다. 받은 이름 그대로 `--slot pet_cat_grey` 로 검사하면 파일명 규칙 위반으로 `반입 불가` 다 (`check_glb.test` 가 확인).
2. **검사한다.**
   ```bash
   node tools/check_glb.mjs pet_cat_grey.glb --slot pet_cat_grey
   ```
   930 KB · 5,132 면이라 용량 · 삼각형은 통과해야 한다. Tripo 자동 리깅의 본 이름이 `Head` · `Ear_L` · `Ear_R` · `Tail…` 과 다르면 `리깅` 경고가 뜬다 → `props.json` 슬롯의 `bones` 로 짝을 지정한다 (아래 키 설명). Draco 로 압축돼 있으면 반입 불가 → meshopt 로 다시 내보낸다.
3. **눈으로 본다.** `node tools/glb_preview.mjs pet_cat_grey.glb` 그림으로 아래 **검수 기준** 눈 항목 + 회색 태비 항목을 확인한다. 점눈은 이미지 단계에서 합격했어도 텍스처를 입힌 결과로 한 번 더 본다.
4. **넣는다.** `www/assets/models/pet_cat_grey.glb` 로 복사하고 `props.json` 의 `props` 에 `"pet_cat_grey": { "file": "pet_cat_grey.glb" }` (필요하면 `bones` · `clips` · `yaw`) 를 추가한다.
5. **교감 탭 연결을 확인한다.** `npm run preview` → 교감 화면 → 털색 "회색" → `.cat-stage` 의 `data-mode` 가 `3d` (GLB) 인지, 쓰다듬으면 머리 기울임 · 귀 · 꼬리 · 눈 감기가 붙는지. 파일을 빼거나 깨면 `3d-basic`(코드 3D 고양이) 로 돌아가고 `[cat3d]` 경고가 한 줄만 뜨는지. 마지막으로 `npm test`.

### 털색 GLB 반입 절차

1. **용량부터 맞춘다.** 한 파일 10 MB 를 넘으면 CI 가 막는다. Tripo 원본(예: 검은 고양이 134.6 MB · 약 488만 면)은 그대로 넣을 수 없다.
   - 1순위: Tripo 에서 **스마트 메시(저폴리) + 리깅**으로 다시 내보낸다. 목표 5만 삼각형 이하 · 텍스처 1024 · 한 파일(GLB, 텍스처 포함).
   - 2순위: 받은 GLB 를 줄인다 (원본은 저장소 밖에 둔다).
     ```bash
     npx -y @gltf-transform/cli@4 optimize 원본.glb pet_cat_choco.glb --simplify-ratio 0.01 --simplify-error 0.01 --texture-size 1024 --compress meshopt
     ```
     `--simplify-ratio` 는 남길 비율이다 (488만 → 약 5만 = 0.01). 줄인 뒤 귀 · 꼬리 끝 · 얼굴이 뭉개지지 않았는지 눈으로 확인한다.
     압축은 **meshopt** 만 쓴다 (게임이 디코더를 갖고 있다: `www/vendor/three/addons/libs/meshopt_decoder.module.js`). Draco 는 읽지 못한다.
2. **검사한다.**
   ```bash
   node tools/check_glb.mjs pet_cat_choco.glb --slot pet_cat_choco
   ```
   용량 · 삼각형 · 본(머리 · 귀 L/R · 꼬리) · 클립 · 모프 · 텍스처 크기 · 압축 방식 · 재질(금속 · 광택) · 파일명을 본다. `반입 불가` 면 넣지 않는다.
   이어서 `node tools/glb_preview.mjs pet_cat_choco.glb` 로 앞 · 3/4 · 얼굴 확대 그림을 뽑아 아래 **검수 기준**의 눈으로 보는 항목을 확인한다.
3. **넣는다.** `www/assets/models/pet_cat_<털색>.glb` 로 복사하고 `props.json` 의 `props` 에 슬롯을 추가한다 (아래 키 설명). 같은 털색을 다시 받으면 같은 파일명으로 덮어쓴다.
4. **확인한다.** `npm run preview` → 교감 화면에서 그 털색을 고르고 쓰다듬는다 (머리 기울임 · 귀 · 꼬리 · 눈 감기). `npm test`.
5. 원본(대용량 GLB · 작업 파일)은 저장소에 넣지 않는다. 반려된 Tripo 모델 · 치즈 태비 스마트 메시 4종(큰 눈알 지오메트리)은 어떤 슬롯에도 연결하지 않는다.

### 다운로드 에셋 반입 경로 한눈에

| 에셋 | 받은 원본 | 게임이 읽는 최종본 | 검사 | 문서 |
| --- | --- | --- | --- | --- |
| 인트로 GLB | 저장소 밖 (대용량) | `www/assets/models/intro_cat.glb` + `props.json` 의 `intro` | `node tools/check_glb.mjs <파일> --slot intro` | 아래 "인트로 3D 슬롯" |
| 교감 탭 털색 GLB (흰 · 삼색 · 검은 · 회색 태비) | 저장소 밖 (회색 태비는 `grey_tabby_rigged.glb` 930 KB → 이름 바꿔서) | `www/assets/models/pet_cat_{milk,calico,choco,grey}.glb` + `props.json` 슬롯 | `node tools/check_glb.mjs <파일> --slot <슬롯>` | 이 문서 |
| 고양이 분리 파츠 Sheet 13~16 (메인쿤 · 회색 줄무늬 · 치즈 태비 · 샴) | `art/sheets/sheet<번호>_<cat>.png` (+ 같은 이름 `.json`) | `www/assets/img/cats/<cat>/<part>.png` + `parts.json` | `tools/split_parts_sheet.py --list`, `polish/validate_sheets.py --ready polish/sheets/<번호>_<cat>.json` | `art/sheets/README.md`, `polish/README.md` "Sheet 13–16 반입과 검증" (PR #10 · #16 머지 후 `main` 에 생긴다) |
| 3D 소품 (오븐 · 진열대 · 캣타워 …) | 저장소 밖 | `www/assets/models/<id>.glb` + `props.json` | `node tools/check_glb.mjs <파일>` | 이 문서 위쪽 |
| 마을 구역 소품 43종 (등불 · 화단 · 노점 · 온실 · 시소 · 가로등 · 빵 가판대 · 고양이 우물 · 마을 표지판 · 실외 빵 화덕 · 고양이 동상 · 꽃밭 · 잼 가게 가판 · 발바닥 디딤돌 · 치즈 벤치 · 고양이 귀 아치 · 우유병 가로등 · 고양이 귀 대문 · 정원 꽃 아치 · 고양이 귀 등대 · 잼 병 가로등 …) | **9종 반입**(발바닥 디딤돌 · 치즈 벤치 · 고양이 귀 아치 12-14 03:52, 고양이 시계탑 · 우유병 가로등 04:20, 고양이 귀 대문 · 정원 꽃 아치 · 고양이 귀 등대 · 잼 병 가로등 04:48), 나머지 저장소 밖 | `www/assets/models/town_<소품>.glb` + `town.json` 의 `ready` | `node tools/check_glb.mjs <파일> --slot town_<소품>` | 아래 "마을 구역 소품" |
| 마을 밀밭 플롯 (Tripo `wheat_farm_plot_low.glb` 7.1 MB) | 저장소 밖 | `www/assets/models/town_farm_wheat.glb` + `town.json` 의 `ready` 에 `farm_wheat` | `node tools/check_glb.mjs town_farm_wheat.glb --slot town_farm_wheat` | 아래 "구역 바닥 교체 — 밀밭 플롯" |
| 마을 베이커리 건물 외관 (반입 완료 12-14 02:30, 2.62 MB · 19,384면) | `www/assets/models/town_bakery_building.glb` (저장소) | `www/assets/models/town_bakery_building.glb` + `ready` 에 `bakery_building` | `node tools/check_glb.mjs town_bakery_building.glb --slot town_bakery_building` | 아래 "베이커리 건물 외관 · 마을 분수" |
| 마을 가로수 · 빵 가로등 (모양 교체, Tripo 12-14 03:11 리토폴로지 대기) | 저장소 밖 | `www/assets/models/town_street_tree.glb` · `town_plaza_bread_lamp.glb` + `ready` 에 `street_tree` · `plaza_bread_lamp` | `node tools/check_glb.mjs town_street_tree.glb --slot town_street_tree` | 아래 "모양 교체 슬롯" |
| 마을 분수 = 고양이 발바닥 분수 (**반입 완료** 12-14 04:20, 0.82 MB · 9,157면, 광장 1단계부터) | `www/assets/models/town_plaza_fountain.glb` (저장소) | `www/assets/models/town_plaza_fountain.glb` + `ready` 에 `plaza_fountain` | `node tools/check_glb.mjs town_plaza_fountain.glb --slot town_plaza_fountain` | 아래 "베이커리 건물 외관 · 마을 분수" |
| 손님 파츠 시트 27~80 (다람쥐 · 아기 고슴도치 · 부엉이 · 토끼 · 여우 · 펭귄 · 수달 · 사슴 · 알파카 · 양 · 코알라 · 판다 · 너구리 · 햄스터 · 기린 · 코끼리 · 아기 늑대 · 아기 수달 · 아기 사슴 · 아기 펭귄 · 나무늘보 · 아기 알파카 · 레서판다 · 엄마 고슴도치 · 미어캣 · 카피바라 · 쿼카 · 친칠라 · 페럿 · 캥거루 · 아르마딜로 · 주머니쥐 · 텐렉 · 피카 · 하이랙스 · 아구티 · 비스카차 · 아기 마라 · 아기 오카피 · 아기 판다, 32 · 56 · 58 · 59 · 71~80 보류 · 기록만) | `art/sheets/sheet<번호>_<id>.png` (+ 같은 이름 `.json`, `skip` 에 우하단 워터마크) | `www/assets/img/guests/<id>/<part>.png` + `rig.json` + `parts.json`, 반입 목록 `www/assets/img/guests/guests.json` 의 `ready` | `node tools/check_guest_parts.mjs` | 아래 "손님 파츠 시트 (27~64)" |

- 아트 에셋은 Antigravity 담당이 기본이다. 반입 전에 이슈로 선점한다 (`area:art`, AGENTS.md 3.1 · 7장).
- 파일명은 소문자 `snake_case`, 공백 · 한글 금지, `_v2` · `_final` 금지. 한 파일 10 MB 이하.

## 인트로 3D 슬롯 (`intro`)

타이틀 화면의 그림 자리(`www/js/ui/intro.js`). 기본은 2.5D(키아트 배경으로 카메라가 밀고 들어가고 내 고양이 퍼펫이 올라와 인사).

| 슬롯 | 파일 (`www/assets/models/`) | 없을 때 |
| --- | --- | --- |
| `intro` | `intro_cat.glb` (`INTRO_SLOT`) | 2.5D 그대로 |

```json
"intro": { "file": "intro_cat.glb", "height": 1.6, "yaw": -15, "clip": "Wave",
           "camera": { "from": [0, 1.4, 6.5], "to": [0.4, 1.0, 3.6], "look": [0, 0.8, 0], "fov": 32, "dur": 3.2 } }
```

- **2.5D 가 먼저 뜨고**, GLB 는 뒤에서 읽는다. 다 읽히고 첫 프레임이 그려진 뒤에야 0.6초 동안 3D 로 넘어간다(빈 화면이 끼지 않는다).
- 폴백 (모두 2.5D 그대로, 콘솔 경고 한 줄): 슬롯 비어 있음 · 파일 없음 · 파일 깨짐 · WebGL 없음 · **6초**(`INTRO_TIMEOUT_MS`) 안에 못 읽음. 늦게 도착한 모델과, 읽는 중에 타이틀을 닫은 경우의 모델은 버린다(메모리 해제).
- 무대 요소 `.title-art.intro-stage` 의 `data-mode`(`2.5d` | `3d`) · `data-reason`(`pending` · `no-slot` · `glb` · `load-failed` · `timeout`)으로 상태를 본다. `tools/intro_test.mjs` 가 모든 경우를 확인한다.
- 인트로는 연출만 한다: 골드 · 수익 틱 · 오프라인 정산 · 광고와 무관하고, HUD 는 타이틀이 닫힌 뒤에야 보인다.
- `height` 는 모델 키(미터 단위 비율), `yaw` 좌우 회전(도), `clip` 반복할 클립 이름(없으면 첫 클립), `camera` 는 `INTRO_CAM` 을 덮어쓴다.
- 반입 절차는 털색 GLB 와 같다: 용량 맞추기 → `node tools/check_glb.mjs intro_cat.glb --slot intro` → `node tools/glb_preview.mjs intro_cat.glb` → 아래 검수 기준 → 넣기.

## 검수 기준 (교감 탭 털색 · 인트로 공통)

자동(`tools/check_glb.mjs`, `반입 불가` 면 넣지 않는다):

| 항목 | 기준 | 판정 |
| --- | --- | --- |
| 용량 | 10 MB 이하 (CI 제한), 5 MB 이하 권장 (모바일 에셋 예산 교감 3D · 인트로 3D) | 10 MB 초과 = 불가, 5 MB 초과 = 경고 |
| 삼각형 | 5만 이하 권장, 30만 초과 불가 · 프리미티브 8개 이하 권장 | 30만 초과 = 불가, 5만 · 8개 초과 = 경고 |
| 파일명 | 슬롯 규칙(`pet_cat_<털색>.glb`, `intro_cat.glb`), 소문자 snake_case. 받은 이름은 바꿔서 넣는다 (`grey_tabby_rigged.glb` → `pet_cat_grey.glb`) | 다르면 불가 |
| 압축 | meshopt 만 (Draco 불가), 텍스처는 GLB 안에 | 다르면 불가 |
| 재질 | metallic 0 (0.5 이상 불가), roughness 0.6 이상 권장, 광택 확장 · 발광 없음 | 금속 = 불가, 나머지 경고 |
| 텍스처 | 한 변 2048 이하 (1024 권장) | 경고 |
| 리깅 | 털색: 머리 · 귀 L/R · 꼬리 본 / 인트로: 클립 하나 | 경고 |

눈으로 (`tools/glb_preview.mjs` 그림을 보고, 하나라도 아니면 넣지 않는다):

- [ ] 작은 점눈 · 작은 동공 (큰 눈알 · 반짝이 눈 금지)
- [ ] 검은 고양이는 털 위에서 동공(눈)이 또렷이 보인다
- [ ] 회색 태비는 줄무늬가 이마 · 등 · 꼬리에만 있고 눈 · 입 · 볼 주변에 번지거나 얼룩지지 않는다
- [ ] 얼굴에 얼룩 · 번짐 · 텍스처 이음새가 없다 (입 · 코 · 볼 주변)
- [ ] 매끈한 무광 텍스처 (금속 · 플라스틱 광택 · AI 특유의 질감 없음)
- [ ] 머리가 몸보다 큰 아기 비율, 귀 · 꼬리 끝이 뭉개지지 않았다
- [ ] 반려된 Tripo 모델이 아니다 (치즈 태비 스마트 메시 4종 · 회색 태비 HD 텍스트 3회 포함: 큰 눈알로 탈락)

슬롯 키 설명 (치즈 `pet_cat` 예시, 다른 털색도 같은 키를 쓴다):

```json
"pet_cat": {
  "file": "pet_cat.glb",
  "yaw": 0,
  "bones": { "head": "Head", "neck": "Neck", "earL": "Ear_L", "earR": "Ear_R", "tail": ["Tail1", "Tail2", "Tail3"] },
  "clips": { "idle": "Idle", "happy": "Jump", "pet": "Nuzzle" },
  "blink": "Blink",
  "headOffset": [0, 0.35, 0],
  "headScale": 1
}
```

- `bones` 를 생략하면 본 이름에서 head / neck / ear + L·R / tail 을 찾아 쓴다. 쓰다듬기 반응(머리 기울임, 귀 눕힘, 꼬리 살랑)은 이 본들에 회전을 덧입히는 방식이라 클립이 없어도 움직인다.
- `clips`: 있으면 `idle` 을 계속 틀고, 간식을 주면 `happy` 를 한 번 튼다. 생략하면 이름에 idle/jump 등이 들어간 클립을 찾는다.
- `blink`: 눈 감는 모프 타깃 이름. 없으면 눈은 그대로다.
- `headOffset` / `headScale`: 액세서리(꽃핀 · 안경 · 왕관)가 놓일 머리 중심과 크기 보정.
- 권장: 머리가 몸보다 큰 아기 비율, **작은 점눈 · 작은 동공**(큰 눈알 금지, 검은 고양이도 눈동자가 보이게), 매끈한 무광 텍스처(금속성 · 번들거림 금지), 5만 삼각형 이하, 텍스처 1024.

## 손님 파츠 시트 (27~70)

Gemini 로 만든 동물 손님 파츠 시트. 27~31 다섯 장은 검토 합격(작은 점눈 · 얼룩 없음), 33~36 은 생성 완료 · 다운로드됨(검수 전), 38~41 은 생성 · 다운로드 · 작은 점눈 합격(2026-12-13 23:18 전달), 43 코끼리 · 44 아기 늑대 · 45 아기 수달 · 46 아기 사슴 · 47 아기 펭귄도 생성 · 다운로드 · 작은 점눈 합격(23:42 · 12-14 00:05 · 00:18 전달, 모두 워터마크 크롭 필요), 37 양 · 42 기린은 생성 중이다. 48 나무늘보 · 49 아기 알파카 · 50 레서판다 · 51 엄마 고슴도치 · 52 미어캣은 슬롯 · 해금 조건만 먼저 만들었다(시트 전달 전). 53 카피바라는 작은 점눈 합격 · 다운로드 시작(12-14 03:11, 저장소 반입 전), 54 쿼카는 생성 중이라 슬롯 · 해금 조건(마을 구역 하나를 끝까지)만 먼저 두었다. 55 친칠라 · 57 페럿 · 60 캥거루 · 61 아르마딜로 · 62 주머니쥐 · 63 텐렉 · 64 피카는 파츠시트 작은 점눈 합격분(12-14 03:52 전달) 기준으로 슬롯 · 해금 조건을 두었다(저장소 반입 전). 65 하이랙스 · 66 아구티 · 67 비스카차 · 68 아기 마라 · 69 아기 오카피 · 70 아기 판다도 파츠시트 작은 점눈 합격분(12-14 04:20 전달)이라 슬롯 · 해금 조건을 두었다(저장소 반입 전). **56 미어캣은 52 미어캣의 중복 변형이라 제외 · 보류**, **58 비버 · 59 웜뱃은 생성 · 다운로드가 확인되지 않아 미확인 — 번호만 예약**, **71 아기 코알라는 생성 중이라 작은 점눈 검수 전 — 미확인으로 번호만 기록**, **72 쿼카 · 73 아르마딜로는 54 · 61 과 같은 종이라 중복 보류**, **74 사막여우는 파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 기록만**(12-14 04:48), **75 스컹크 · 76 오셀롯 · 77 마모셋 · 78 아홀로틀 · 79 프레리도그도 파츠시트 합격 · 다운로드됐지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록**, **80 미어캣은 생성 중이고 52 와 같은 종이라 중복 보류**(12-14 05:15) 하고 슬롯 · 손님은 만들지 않는다(`GUEST_SHEET_HOLDS`, `guests.json` 의 `_holds`).
**모든 시트에 우하단 작은 반짝이 워터마크가 있다고 보고 반입할 때 잘라 낸다.** 반입 전제는 네 가지: 작은 점눈 · 얼굴 얼룩 금지 · 워터마크 크롭 · 한 파일 10 MB 이하(아래 "검수 기준" · "파일명 규칙"). 작은 점눈 합격으로 전달받은 시트도 반입할 때 `check_guest_parts` 와 눈 검수를 똑같이 다시 한다.
지금 저장소에는 시트도 파츠도 없다(전부 미반입). 파일이 없어도 게임은 지금 손님 그대로 돈다. 실제 그림이 오기 전에는 가짜 그림을 넣지 않는다.

| 시트 | 동물 | id | 받은 원본 (`art/sheets/`) | 게임이 읽는 최종본 | 게임에서 | 상태 |
| :---: | --- | --- | --- | --- | --- | --- |
| 27 | 다람쥐 | `squirrel` | `sheet27_squirrel.png` + `.json` | `www/assets/img/guests/squirrel/` | 새 손님 · 도감 귀띔 "손님 50마리를 맞이하면" | 미반입 |
| 28 | 아기 고슴도치 | `hedgehog` | `sheet28_hedgehog.png` + `.json` | `www/assets/img/guests/hedgehog/` | 새 손님 · "가게가 반짝반짝 깨끗하면" (청결 90 이상) | 미반입 |
| 29 | 부엉이 | `owl` | `sheet29_owl.png` + `.json` | `www/assets/img/guests/owl/` | 새 손님 · "밤이 되면" | 미반입 |
| 30 | 토끼 | `rabbit` | `sheet30_rabbit.png` + `.json` | `www/assets/img/guests/rabbit/` | 기존 손님 토끼(`bunny`)의 **그림만** 바꾼다. 도감 기록 · 방문 횟수 그대로 | 미반입 |
| 31 | 여우 | `fox` | `sheet31_fox.png` + `.json` | `www/assets/img/guests/fox/` | 새 손님 · "가구를 세 개 꾸미면" | 미반입 |
| 32 | (확인 필요) | — | — | — | 어떤 동물인지 전달받지 못해 슬롯을 비워 둔다. 정해지면 이 표 · `data/guest_sheets.js` · `guests.json` 의 `_slots` 에 같이 넣는다 | 보류 |
| 33 | 펭귄 | `penguin` | `sheet33_penguin.png` + `.json` | `www/assets/img/guests/penguin/` | 새 손님 · "오븐 러시를 한 번 해 보면" | 다운로드됨, 검수 · 반입 전 |
| 34 | 수달 | `otter` | `sheet34_otter.png` + `.json` | `www/assets/img/guests/otter/` | 새 손님 · "직원 고양이를 맞이하면" | 다운로드됨, 검수 · 반입 전 |
| 35 | 사슴 | `deer` | `sheet35_deer.png` + `.json` | `www/assets/img/guests/deer/` | 새 손님 · "가게를 넓히면" (가게 2단계) | 다운로드됨, 검수 · 반입 전 |
| 36 | 알파카 | `alpaca` | `sheet36_alpaca.png` + `.json` | `www/assets/img/guests/alpaca/` | 새 손님 · "우리 고양이를 30번 쓰다듬으면" | 다운로드됨, 검수 · 반입 전 |
| 37 | 양 | `sheep` | `sheet37_sheep.png` + `.json` | `www/assets/img/guests/sheep/` | 새 손님 · "캣타워를 놓으면" | 생성 중 |
| 38 | 코알라 | `koala` | `sheet38_koala.png` + `.json` | `www/assets/img/guests/koala/` | 새 손님 · "사흘 연달아 출석하면" (출석 연속 3일) | 다운로드됨 · 작은 점눈 합격, 반입 전 |
| 39 | 판다 | `panda` | `sheet39_panda.png` + `.json` | `www/assets/img/guests/panda/` | 새 손님 · "빵을 네 가지 구울 수 있게 되면" (레시피 4종 해금) | 다운로드됨 · 작은 점눈 합격, 반입 전 |
| 40 | 너구리 | `raccoon` | `sheet40_raccoon.png` + `.json` | `www/assets/img/guests/raccoon/` | 새 손님 · "먼지를 스무 번 치우면" | 다운로드됨 · 작은 점눈 합격, 반입 전 |
| 41 | 햄스터 | `hamster` | `sheet41_hamster.png` + `.json` | `www/assets/img/guests/hamster/` | 새 손님 · "골드를 모두 1만 벌면" (누적 판매 · 방치 수익) | 다운로드됨 · 작은 점눈 합격, 반입 전 |
| 42 | 기린 | `giraffe` | `sheet42_giraffe.png` + `.json` | `www/assets/img/guests/giraffe/` | 새 손님 · "가게를 3단계로 넓히면" | 생성 중 |
| 43 | 코끼리 | `elephant` | `sheet43_elephant.png` + `.json` | `www/assets/img/guests/elephant/` | 새 손님 · "빵을 1,000개 팔면" (누적 판매) | 다운로드됨 · 작은 점눈 합격, 반입 전 (워터마크 크롭 필요) |
| 44 | 아기 늑대 | `wolf` | `sheet44_wolf.png` + `.json` | `www/assets/img/guests/wolf/` | 새 손님 · "오븐 러시를 열 판 하면" | 다운로드됨 · 작은 점눈 합격, 반입 전 (워터마크 크롭 필요) |
| 45 | 아기 수달 | `baby_otter` | `sheet45_baby_otter.png` + `.json` | `www/assets/img/guests/baby_otter/` | 새 손님 · "알바생을 두 명 들이면" (34 수달과 따로) | 다운로드됨 · 작은 점눈 합격, 반입 전 (워터마크 크롭 필요) |
| 46 | 아기 사슴 | `baby_deer` | `sheet46_baby_deer.png` + `.json` | `www/assets/img/guests/baby_deer/` | 새 손님 · "포토카드를 다섯 장 모으면" (35 사슴과 따로) | 다운로드됨 · 작은 점눈 합격, 반입 전 (워터마크 크롭 필요) |
| 47 | 아기 펭귄 | `baby_penguin` | `sheet47_baby_penguin.png` + `.json` | `www/assets/img/guests/baby_penguin/` | 새 손님 · "우리 고양이 호감도가 Lv.4 가 되면" (33 펭귄과 따로) | 다운로드됨 · 작은 점눈 합격, 반입 전 (워터마크 크롭 필요) |
| 48 | 나무늘보 | `sloth` | `sheet48_sloth.png` + `.json` | `www/assets/img/guests/sloth/` | 새 손님 · "가게를 세 시간 열어 두면" (켜 둔 동안의 수익 틱 1,350번) | 슬롯만 (시트 전달 전) |
| 49 | 아기 알파카 | `baby_alpaca` | `sheet49_baby_alpaca.png` + `.json` | `www/assets/img/guests/baby_alpaca/` | 새 손님 · "놀이를 다섯 번 하면" (36 알파카와 따로) | 슬롯만 (시트 전달 전) |
| 50 | 레서판다 | `red_panda` | `sheet50_red_panda.png` + `.json` | `www/assets/img/guests/red_panda/` | 새 손님 · "우리 고양이에게 옷을 입혀 주면" | 슬롯만 (시트 전달 전) |
| 51 | 엄마 고슴도치 | `hedgehog_mom` | `sheet51_hedgehog_mom.png` + `.json` | `www/assets/img/guests/hedgehog_mom/` | 새 손님 · "사진을 세 장 찍으면" (28 아기 고슴도치와 따로) | 슬롯만 (시트 전달 전) |
| 52 | 미어캣 | `meerkat` | `sheet52_meerkat.png` + `.json` | `www/assets/img/guests/meerkat/` | 새 손님 · "손님을 열 종류 맞이하면" (도감 10종) | 슬롯만 (시트 전달 전) |
| 53 | 카피바라 | `capybara` | `sheet53_capybara.png` + `.json` | `www/assets/img/guests/capybara/` | 새 손님 · "마을 구역 세 곳을 2단계까지 키우면" (문 밖 마을 구역 성장, 잠긴 구역은 세지 않음) | 작은 점눈 합격 · 다운로드 시작 (12-14 03:11, 저장소 반입 전 — 파일이 오면 워터마크 크롭 · `rig.json`) |
| 54 | 쿼카 | `quokka` | `sheet54_quokka.png` + `.json` | `www/assets/img/guests/quokka/` | 새 손님 · "마을 구역 한 곳을 끝까지 키우면" (구역 하나가 마지막 단계 = 다 자람(베이커리는 4단계 치즈냥 본점), 카피바라와 다른 문턱 · 잠긴 구역은 세지 않음) | 생성 중 (12-14 03:11) |
| 55 | 친칠라 | `chinchilla` | `sheet55_chinchilla.png` + `.json` | `www/assets/img/guests/chinchilla/` | 새 손님 · "정직원 고양이 셋을 모두 맞이하면" (골드로 데려오는 밀크 · 삼색이 · 초코 — 34 수달은 하나) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 56 | 미어캣 (52 와 중복 변형) | — | — | — | 52 미어캣과 같은 동물의 다른 그림이라 새 손님으로 두지 않는다. 52 의 그림을 바꾸는 것으로 정해지면 52 에 넣는다 | 제외 · 보류 |
| 57 | 페럿 | `ferret` | `sheet57_ferret.png` + `.json` | `www/assets/img/guests/ferret/` | 새 손님 · "알바생을 네 명 들이면" (골드 또는 젤리로 데려옴, 젤리 전용 별이 없이도 넷 — 45 아기 수달은 둘) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 58 | 비버 | — | — | — | 생성 · 다운로드가 확인되지 않아 번호만 예약한다. 확인되면 이 표 · `data/guest_sheets.js` · `guests.json` 의 `_slots` 에 같이 넣는다 | 미확인 (번호만 예약) |
| 59 | 웜뱃 | — | — | — | 생성 · 다운로드가 확인되지 않아 번호만 예약한다. 확인되면 이 표 · `data/guest_sheets.js` · `guests.json` 의 `_slots` 에 같이 넣는다 | 미확인 (번호만 예약) |
| 60 | 캥거루 | `kangaroo` | `sheet60_kangaroo.png` + `.json` | `www/assets/img/guests/kangaroo/` | 새 손님 · "골드를 모두 10만 벌면" (누적 판매 · 방치 수익 — 41 햄스터는 1만) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 61 | 아르마딜로 | `armadillo` | `sheet61_armadillo.png` + `.json` | `www/assets/img/guests/armadillo/` | 새 손님 · "손님을 스무 종류 맞이하면" (도감 20종 — 52 미어캣은 10종) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 62 | 주머니쥐 | `opossum` | `sheet62_opossum.png` + `.json` | `www/assets/img/guests/opossum/` | 새 손님 · "포토카드를 열 장 모으면" (유료 스타터 카드 없이 11장까지 가능 — 46 아기 사슴은 5장) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 63 | 텐렉 | `tenrec` | `sheet63_tenrec.png` + `.json` | `www/assets/img/guests/tenrec/` | 새 손님 · "빵을 여섯 가지 모두 구울 수 있게 되면" (레시피 6종 해금 — 39 판다는 4종) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 64 | 피카 | `pika` | `sheet64_pika.png` + `.json` | `www/assets/img/guests/pika/` | 새 손님 · "직원 고양이 한 마리를 Lv.5 로 키우면" (골드로 올리는 직원 레벨, 데려온 직원만 센다) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 65 | 하이랙스 | `hyrax` | `sheet65_hyrax.png` + `.json` | `www/assets/img/guests/hyrax/` | 새 손님 · "일주일 연달아 출석하면" (출석 연속 7일 — 38 코알라는 3일) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 66 | 아구티 | `agouti` | `sheet66_agouti.png` + `.json` | `www/assets/img/guests/agouti/` | 새 손님 · "빵을 5,000개 팔면" (누적 판매 — 43 코끼리는 1,000개) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 67 | 비스카차 | `viscacha` | `sheet67_viscacha.png` + `.json` | `www/assets/img/guests/viscacha/` | 새 손님 · "가게를 4단계로 넓히면" (유명 베이커리, 골드로 확장 — 42 기린은 3단계) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 68 | 아기 마라 | `baby_mara` | `sheet68_baby_mara.png` + `.json` | `www/assets/img/guests/baby_mara/` | 새 손님 · "놀이를 스무 번 하면" (49 아기 알파카는 다섯 번) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 69 | 아기 오카피 | `baby_okapi` | `sheet69_baby_okapi.png` + `.json` | `www/assets/img/guests/baby_okapi/` | 새 손님 · "마을 구역 세 곳을 끝까지 키우면" (54 쿼카는 한 곳 · 잠긴 구역은 세지 않음) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 70 | 아기 판다 | `baby_panda` | `sheet70_baby_panda.png` + `.json` | `www/assets/img/guests/baby_panda/` | 새 손님 · "우리 고양이를 100번 쓰다듬으면" (39 판다와 따로 — 판다는 빵 4종, 36 알파카는 쓰다듬기 30번) | 파츠시트 작은 점눈 합격분 · 저장소 반입 전 |
| 71 | 아기 코알라 | — | — | — | 생성 중이라 작은 점눈 검수 전 — 번호만 기록하고 확정 슬롯에 넣지 않는다(38 코알라와 다른 손님 예정). 합격이 확인되면 이 표 · `data/guest_sheets.js` · `guests.json` 의 `_slots` 에 같이 넣는다 | 미확인 (번호만 예약) |
| 72 | 쿼카 (54 와 같은 종) | — | — | — | 54 쿼카와 같은 동물이라 새 손님으로 두지 않는다. 54 의 그림을 바꾸는 것으로 정해지면 54 에 넣는다 | 중복 · 보류 |
| 73 | 아르마딜로 (61 과 같은 종) | — | — | — | 61 아르마딜로와 같은 동물이라 새 손님으로 두지 않는다. 61 의 그림을 바꾸는 것으로 정해지면 61 에 넣는다 | 중복 · 보류 |
| 74 | 사막여우 | — | — | — | 파츠시트 작은 점눈 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호만 기록한다(12-14 04:48 Drive 'cheese-cat tripo' 목록 · 이름 검색 확인, 31 여우와 다른 손님 예정). 파일이 오면 `sheet74_fennec.png` 로 받아 슬롯 · 해금 조건을 만든다 | 합격 · 파일 없음 (기록만) |
| 75 | 스컹크 | — | — | — | 파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록한다(12-14 05:15 Drive 'cheese-cat tripo' 목록 · 이름 검색 확인). 파일이 오면 `sheet75_<id>.png` 로 받아 작은 점눈 검수 뒤 슬롯 · 해금 조건을 만든다 | 합격 · 파일 없음 (기록만) |
| 76 | 오셀롯 | — | — | — | 파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록한다(12-14 05:15 Drive 'cheese-cat tripo' 목록 · 이름 검색 확인). 파일이 오면 `sheet76_<id>.png` 로 받아 작은 점눈 검수 뒤 슬롯 · 해금 조건을 만든다 | 합격 · 파일 없음 (기록만) |
| 77 | 마모셋 | — | — | — | 파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록한다(12-14 05:15 Drive 'cheese-cat tripo' 목록 · 이름 검색 확인). 파일이 오면 `sheet77_<id>.png` 로 받아 작은 점눈 검수 뒤 슬롯 · 해금 조건을 만든다 | 합격 · 파일 없음 (기록만) |
| 78 | 아홀로틀 | — | — | — | 파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록한다(12-14 05:15 Drive 'cheese-cat tripo' 목록 · 이름 검색 확인). 파일이 오면 `sheet78_<id>.png` 로 받아 작은 점눈 검수 뒤 슬롯 · 해금 조건을 만든다 | 합격 · 파일 없음 (기록만) |
| 79 | 프레리도그 | — | — | — | 파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록한다(12-14 05:15 Drive 'cheese-cat tripo' 목록 · 이름 검색 확인). 파일이 오면 `sheet79_<id>.png` 로 받아 작은 점눈 검수 뒤 슬롯 · 해금 조건을 만든다 | 합격 · 파일 없음 (기록만) |
| 80 | 미어캣 (52 와 같은 종) | — | — | — | 생성 중(12-14 05:15). 52 미어캣과 같은 종이라(56 도 같은 이유로 보류) 새 손님으로 두지 않고 번호 · 종만 기록한다. 52 의 그림을 바꾸는 것으로 정해지면 52 에 넣는다 | 생성 중 · 중복 보류 |

- 해금은 인게임 진행(방문 수 · 청결 · 밤 · 꾸미기 · 러시 · 직원 · 가게 확장 · 쓰다듬기 · 캣타워 · 출석 · 레시피 · 먼지 치우기 · 누적 골드 · 누적 판매 · 러시 판 수 · 알바생 수 · 포토카드 수 · 호감도 · 가게를 켜 둔 시간 · 놀이 횟수 · 옷 입히기 · 사진 수 · 도감 종류 · 마을 구역 성장 · 정직원 수 · 직원 레벨 · 빵 전부 해금 · 출석 7일 · 판매 5,000 · 가게 4단계 · 놀이 20번 · 끝까지 자란 구역 셋 · 쓰다듬기 100번)으로만 한다. 해금 조건은 손님끼리 겹치지 않는다(`check_guest_parts.test`). 광고 · 결제 · 뽑기와 묶지 않는다.
- 49 알파카 · 51 고슴도치는 이미 슬롯이 있는 동물(36 알파카 · 28 아기 고슴도치)이라 **다른 손님**(아기 알파카 · 엄마 고슴도치, id `baby_alpaca` · `hedgehog_mom`)으로 따로 둔다. 받은 시트가 36 · 28 의 그림을 바꾸는 것이었다면 `replaces` 로 바꾸고 이 두 슬롯을 지운다.
- 코끼리(43)는 옆으로 넓다: 폭 124 안으로 키를 낮춰 그린다(`guestHeight`, 여우와 같은 규칙). 코 · 귀는 `head` 파츠 안에 그려져 있거나 `trunk` · `ear_l` · `ear_r` 로 따로 떼어도 된다.
- 기린(42)은 키가 크다: 다른 손님처럼 그림 높이 138 · 폭 124 상자 안으로 줄여 그린다(`guestHeight`). 목이 길어 작아 보이면 `rig.json` 의 `size` 를 세로로 길게 두고 머리 쪽을 크게 그린 원본을 받는다(게임이 상자를 키우지 않는다 — 옆자리와 겹침 0 규칙).
- 손님은 분위기 연출만 한다: 주문 말풍선 · 시간 압박 없이 빵을 둘러보다 하나 들고 나간다. 메인은 차분한 꾸미기 · 경영(8초에 1코인, 오프라인 8시간)이고 주문을 쳐내는 건 따로 고르는 1분(60초) 오븐 러시뿐이다.
- 새 손님도 도감 첫 등록 젤리는 기존 손님과 같다(2개). 통로는 한 번에 한 마리, 자리 3곳 규칙(겹침 0) 그대로.
- 55~64 는 **캐릭터 · 재화 · 해금 · 수집** 손님이다: 골드(또는 젤리)로 데려오는 캐릭터(정직원 셋 → 친칠라, 알바생 넷 → 페럿, 직원 Lv.5 → 피카), 모은 재화(골드 10만 → 캥거루), 해금(빵 6종 → 텐렉), 수집(도감 20종 → 아르마딜로, 포토카드 10장 → 주머니쥐). 만나면 도감에 등록되고 첫 등록 젤리 2개 → 그 젤리가 다시 알바생 · 테마로 이어진다. 젤리를 써야만 열리는 손님은 없다(별이 · 유료 카드 없이 문턱 도달, `check_guest_parts.test`).
- 65~70 은 **꾸준히 돌본 기록** 손님이다: 출석 7일(하이랙스) · 빵 5,000개(아구티) · 가게 4단계(비스카차) · 놀이 20번(아기 마라) · 마을 구역 셋 끝까지(아기 오카피) · 쓰다듬기 100번(아기 판다). 같은 진행 값을 쓰는 앞 손님보다 문턱이 높아 겹치지 않고, 70 아기 판다는 39 판다와 다른 손님이다.
- 55~70 그림 규칙(검수 기준 아래 "눈으로" 에도 같은 문장): 둥글고 통통한 비율, 작지만 잘 보이는 점눈(큰 눈알 금지 · 검은 동물도 눈동자 보이게), 매끈한 텍스처, 쇠맛 · AI티 금지, 파스텔은 아이콘만.
- 슬롯 · 조건: `www/js/data/guest_sheets.js`. 로더 · 조립: `www/js/game/guest_art.js`.

### 파일명 규칙

- 원본 시트: `art/sheets/sheet<번호>_<id>.png` + 같은 이름 `.json`(분할 매니페스트). 소문자 `snake_case`, 공백 · 한글 금지. 다시 받으면 **같은 파일명으로 덮어쓴다**(`_v2` · `_final` 금지). 한 파일 10 MB 이하(CI).
- 최종본: `www/assets/img/guests/<id>/<파츠>.png` + `rig.json`(조립 위치) + `parts.json`(분할 도구 출력, 시트 안 위치). 파츠 이름 = 파일 이름, 소문자 `snake_case`: `body` · `head` · `ear_l` · `ear_r` · `tail` · `arm_l` · `arm_r` · `wing_l` …
- 파츠 PNG: 투명 배경(알파) 필수, 긴 변 1024 px 이하(512 권장), 한 장 1 MB 이하 권장.
- 반입 목록: `www/assets/img/guests/guests.json` 의 `ready` 에 id 를 넣어야 게임이 읽는다. 원본 · 파츠 · `rig.json` · `ready` 는 **같은 PR** 에서(AGENTS.md 7장).
- 아트 에셋 기본 담당은 Antigravity. 반입 전에 이슈로 선점한다(`area:art`).

### 파츠 분리 전제

- 시트는 파츠를 **떨어뜨려** 그린 그림이다. 최소한 `body`(몸통)와 `head`(머리)는 서로 떨어져 있어야 한다. 붙어 있으면 분할 도구가 한 조각으로 잡으므로 원본을 다시 받는다(도구가 임의로 자르지 않는다).
- 귀 · 꼬리 · 팔 · 날개(부엉이) · 가시(고슴도치)는 손님마다 자유. 한쪽만 그려진 귀 · 팔은 `flip` 으로 좌우에 같이 쓴다.
- 눈 · 코 · 입은 머리 파츠 안에 그려져 있으면 된다(따로 떼지 않는다).
- 조립 위치는 시트에서 알 수 없으므로 `rig.json` 을 사람이 쓴다. 게임은 조립한 한 장을 걷기 흔들림(통통 · 기울임)으로 움직인다. 귀 · 꼬리를 따로 흔드는 파츠 애니메이션은 시트를 받아 구성을 확인한 뒤의 일이다.

### 반입 절차

1. 원본을 `art/sheets/sheet27_squirrel.png` 로 넣고 조각을 본다: `python3 tools/split_parts_sheet.py art/sheets/sheet27_squirrel.png --list` (분할 도구와 `art/sheets/README.md` 는 PR #16 머지 후 `main` 에 생긴다).
2. **워터마크 크롭**: 우하단 반짝이가 따로 떨어진 조각으로 잡히면 그 번호를 매니페스트 `skip` 에 넣는다(아주 작으면 `min_area` 로 저절로 빠진다). 파츠에 붙어 있으면 원본 시트에서 우하단 반짝이만 지운 뒤(같은 파일명) 다시 `--list` 한다.
3. 매니페스트 `art/sheets/sheet27_squirrel.json`: `{"cat": "squirrel", "parts": ["head", "body", "tail"], "skip": [<워터마크 번호>], "max_side": 512}`. 키 이름은 고양이 시트와 같은 `cat` 이고 값은 손님 id.
4. 분할: `python3 tools/split_parts_sheet.py art/sheets/sheet27_squirrel.png --out www/assets/img/guests` → `www/assets/img/guests/squirrel/<파츠>.png` + `parts.json`.
5. `www/assets/img/guests/squirrel/rig.json` 을 쓴다(아래 형식).
6. `guests.json` 의 `ready` 에 `"squirrel"` 을 넣는다.
7. 검사: `node tools/check_guest_parts.mjs` (✗ 가 하나라도 있으면 넣지 않는다) → `npm run preview` 로 가게 · 도감 · 오븐 러시 화면에서 눈으로 확인.

### `rig.json` 형식

```json
{
  "size": [280, 320],
  "parts": [
    { "part": "tail", "at": [0.80, 0.60], "pivot": [0.20, 0.90], "rot": -10 },
    { "part": "body", "at": [0.50, 0.72] },
    { "part": "ear",  "at": [0.30, 0.10], "flip": true },
    { "part": "ear",  "at": [0.70, 0.10] },
    { "part": "head", "at": [0.50, 0.34] }
  ]
}
```

| 키 | 뜻 |
| --- | --- |
| `size` | 조립 캔버스 [가로, 세로] px (1~1024). 아래 끝이 발바닥(바닥선). 기존 손님처럼 세로로 조금 긴 비율(7:8)을 권장. 가로가 넓으면 게임이 폭 124 px 에 맞춰 낮춰 그린다(옆자리와 안 겹치게) |
| `parts` | 그리는 순서(뒤 → 앞). 같은 파츠를 두 번 써도 된다 |
| `part` | 파츠 이름 = `<part>.png` |
| `at` | 캔버스 안 위치 (0~1 비율) |
| `pivot` | 파츠 그림 안에서 `at` 에 맞출 점 (0~1, 기본 가운데 `[0.5, 0.5]`). 회전 중심이기도 하다 |
| `scale` | 크기 배율 (0~4, 기본 1) |
| `rot` | 회전 (도) |
| `flip` | 좌우 반전 (`true` / `false`) |

### 없을 때 · 깨졌을 때 (폴백)

| 상황 | 게임 | 콘솔 |
| --- | --- | --- |
| `ready` 가 비어 있음 (지금 저장소) | 파츠 파일을 하나도 요청하지 않는다. 동물 손님 5종 + 비밀 고양이 3종 그대로 | 없음 |
| 목록에 있는 손님의 `rig.json` 없음 · JSON 깨짐 · 필수 파츠 없음 · 좌표 범위 밖 | 그 손님만 빠진다 (새 손님은 오지 않고, 토끼는 기존 그림) | `[손님 파츠] 기본 손님 그림으로 표시합니다 — <id>: <이유> · …` **한 줄** |
| 파츠 PNG 없음 · 깨짐 · 긴 변 1024 px 초과 · 조립 결과가 거의 빈 그림 | 같음 | 같은 한 줄 (파일이 없으면 브라우저가 404 를 따로 한 번 찍는다) |
| `guests.json` 자체가 없음 · 깨짐 | 모든 손님 기본 그림 | 한 줄 |

- 여러 손님이 한꺼번에 실패해도 경고는 한 줄로 모은다. 게임 시작은 막지 않는다. 읽은 결과는 `window.__guests` (`ready` · `loaded` · `failed`).
- 테스트: `tools/guest_test.mjs`(브라우저: 지금 상태 · 정상 반입 · 깨진 파일 · 매니페스트 깨짐), `tools/check_guest_parts.test.mjs`(검사 도구 · 슬롯 표와 이 문서가 맞는지). 테스트용 파츠 PNG 는 테스트 안에서 메모리로 만든다.

### 검수 기준 (손님 파츠)

자동 (`node tools/check_guest_parts.mjs`, 게임 로더와 같은 `rig.json` 검사. 고양이 시트 13~16 용 `polish/validate_sheets.py` 는 고양이 파츠 8개로 고정된 스키마라 손님 시트에는 쓰지 않는다):

| 항목 | 기준 | 판정 |
| --- | --- | --- |
| 파일명 | 소문자 `snake_case`, 공백 · 한글 · `_v2` · `_final` 금지 | 다르면 불가 |
| `rig.json` | 위 형식, `body` · `head` 필수, 좌표 0~1 | 틀리면 불가 |
| 파츠 PNG | PNG, 알파(투명) 채널, 긴 변 1024 px 이하 | 다르면 불가 |
| 용량 | 한 파일 10 MB 이하(CI), 파츠 한 장 1 MB 이하 권장 | 10 MB 초과 = 불가, 1 MB 초과 = 경고 |
| 워터마크 | `parts.json` 에 시트 우하단(가로 · 세로 80% 바깥)에서 시작하는 작은 조각이 없다 | 있으면 불가 |
| 원본 | `art/sheets/sheet<번호>_<id>.png` + `.json` 이 같은 PR 에 있다 | 없으면 경고 |
| 목록 | `ready` 에 없는 폴더 · `rig.json` 이 안 쓰는 PNG | 경고 |

눈으로 (게임 화면 · 도감에서. 하나라도 아니면 넣지 않는다):

- [ ] 작은 점눈: 눈은 작은 점(동공 하나). 큰 눈알 · 반사광 여러 개 · 속눈썹 그림이면 불합격
- [ ] 얼굴 얼룩 금지: 볼 · 이마 · 주둥이에 번진 자국 · 얼룩 · 지저분한 음영이 없다
- [ ] AI티 금지: 쇠맛 광택 · 과한 털 디테일 · 손가락/발가락 개수 이상 · 녹은 윤곽 · 글자 같은 무늬가 없다
- [ ] 워터마크 제거: 우하단 작은 반짝이 워터마크가 어느 파츠에도 남아 있지 않다
- [ ] 가게와 어울림: 크레용 외곽선 · 둥근 몸, 기존 손님(곰 · 강아지 · 병아리)과 나란히 놓아도 튀지 않는다
- [ ] 둥글고 통통: 머리 · 몸이 둥글고 통통한 비율, 길쭉한 동물(페럿 · 캥거루)도 짧고 둥글게 줄인다
- [ ] 검은 동물 눈동자: 털이 검거나 짙은 손님도 작은 점눈이 보인다(눈 둘레만 살짝 밝게). 눈이 털에 묻히면 불합격, 그렇다고 큰 눈알로 키우지 않는다
- [ ] 매끈한 텍스처: 면이 매끈하고 털 결 · 비늘(아르마딜로) · 가시(텐렉)도 단순한 무늬로. 몸 색은 동물 본래 색 — 파스텔 톤은 도감 아이콘에만


## 마을 구역 소품 (`town_<소품>`)

마을 탑뷰의 구역이 자라면서 놓이는 건물 장식 · 놀이기구 · 노점 43종(가로등 · 빵 가판대 · 고양이 우물은 Tripo 반입에 맞춰 12-14 추가, 마을 표지판 · 실외 빵 화덕 · 고양이 동상 · 꽃밭 · 잼 가게 가판은 12-14 02:04 추가, 발바닥 디딤돌은 12-14 03:11, 치즈 벤치 · 고양이 귀 아치는 12-14 03:52, 우유병 가로등은 12-14 04:20, 고양이 귀 대문 · 정원 꽃 아치 · 고양이 귀 등대 · 잼 병 가로등은 12-14 04:48 추가). 어떤 단계에 무엇이 어디 놓이는지는 `www/js/data/town_content.js`(`TOWN_PROPS` · `ZONE_STAGES`),
그리는 쪽은 `www/js/game/town_props.js`. **지금 저장소의 소품 GLB 는 Tripo 9종(발바닥 디딤돌 · 치즈 벤치 · 고양이 귀 아치 12-14 03:52, 고양이 시계탑 · 우유병 가로등 04:20, 고양이 귀 대문 · 정원 꽃 아치 · 고양이 귀 등대 · 잼 병 가로등 04:48)뿐이고 나머지 34종은 코드 도형으로 그린다**(가짜 GLB 금지). 바닥 교체는 베이커리 건물 · 고양이 발바닥 분수(04:20) 둘이 실제 GLB.

- 슬롯 · 파일: 소품 id 마다 `town_<id>` → `www/assets/models/town_<id>.glb`. 반입 목록 `www/assets/models/town.json` 의 `ready` 에 id 를 넣어야 읽는다(비어 있으면 GLB 요청 0).
- 맞춤: GLB 는 소품 자리(폭×깊이 · 높이)에 같은 비율로 줄여 바닥 가운데를 원점에 맞춘다. 원점 = 바닥 가운데, 앞(+Z) = 큰길 쪽으로 내보낸다.
- 폴백: 목록에 있는데 파일이 없거나 · 깨졌거나 · 메시가 없으면 **그 소품만** 코드 도형. 이유를 모아 콘솔 경고 한 줄(`[마을 소품] …`). `town.json` 이 없거나 깨지면 모두 코드 도형 + 경고 한 줄.
- 예산: 한 파일 10 MB 이하(CI), 소품 하나 2 MB · 삼각형 8,000(쿼드 4,000) · 프리미티브 3 · 텍스처 1024 이하 권장(위 "모바일 에셋 예산", 넘으면 `check_glb` 경고 · CI 경고 줄). 목표는 한 파일 10 MB 이하 — 넘으면 CI 가 막는다.
- 검사: `node tools/check_glb.mjs www/assets/models/town_<id>.glb --slot town_<id>` → 아래 눈 검수 → `town.json` 의 `ready` 에 추가 → `node tools/town_props_test.mjs --shot <png>` 로 그림 확인.
- 재질: 마을 화면이 주는 재질 함수를 같이 써서(`townPropKit(THREE, { mat: kit.mat })`) 같은 색은 기본 건물과 한 덩어리로 그린다. 실측(27종 때): 소품을 다 놓아도 draw call +21(144 → 165).
- 아트 에셋 기본 담당은 Antigravity. 반입 전에 이슈로 선점한다(`area:art`).

### 소품 검수 (눈으로)

- [ ] 마을 말투: 둥근 모서리 · 단순한 덩어리 · 마을과 같은 따뜻한 색 (파스텔 톤은 아이콘에만, 사실적 질감 · 글자 · 로고 없음)
- [ ] 바닥이 평평하고 원점(바닥 가운데)에 서 있다 · 앞(+Z)이 큰길 쪽
- [ ] 무광 · 쇠맛 없음: 금속 · 플라스틱 광택, 3D 프린터 출력물 느낌(층 줄무늬 · 단색 플라스틱 덩어리)이면 탈락. 발광은 등불 · 전구 · 화덕 불에만
- [ ] 위에서 55° 로 내려다봤을 때 무엇인지 알아볼 수 있다 (glb_preview 3/4 그림)
  - 소품은 `node tools/glb_preview.mjs <파일> --prop` 로 그린다: 긴 변 기준으로 맞춰 앞 · 3/4 · 마을 카메라 55° 세 장(납작한 디딤돌 · 넓은 아치도 한 장에)
- [ ] 매끈한 메시 · 텍스처: 부드러운 곡면. 각진 로우폴리 면 · 깨진 곡면 · 얼룩진 텍스처면 탈락
- [ ] 동물 장식(간판 고양이 · 고양이 동상 등)이 있으면 작은 점눈 · 작은 동공 (큰 눈알 탈락), 검은 고양이는 눈동자가 털 위에서 또렷이 보인다
- [ ] 조각이 몸통에 붙어 있다: 떠 있거나 따로 떨어진 조각(발바닥 · 손잡이 · 장식) 없음 (check_glb 가 떨어진 작은 조각 수를 센다)

`check_glb` 가 자동으로 잡는 것(마을 슬롯): 10 MB 초과(오류) · 금속 재질(오류, metallic 0.15~0.5 는 경고) · 삼각형 8,000 초과(경고) · 법선(NORMAL) 없는 프리미티브 = 각진 면(경고) · 텍스처 · 꼭짓점 색 없음 = 단색 플라스틱 출력물 느낌(경고) · 떨어진 작은 조각(경고). 눈 · 3D 프린터 층 줄무늬 · 쇠맛 질감은 사람이 위 목록으로 본다.

### 슬롯 표

| 구역 | 단계 | 소품 | 슬롯 · 파일 (`www/assets/models/`) | 놓는 곳 | 자리(폭×깊이 · 높이) |
| --- | :---: | --- | --- | --- | --- |
| 치즈냥 베이커리 | 1 | 문 옆 등불 | `town_bakery_lamps` · `town_bakery_lamps.glb` | 건물 벽 (높이 2.0 부터) | 2.9×0.6 · 0.8 |
| 치즈냥 베이커리 | 2 | 창가 꽃 상자 | `town_bakery_flowerbox` · `town_bakery_flowerbox.glb` | 건물 벽 (높이 0.55 부터) | 8×0.4 · 0.5 |
| 치즈냥 베이커리 | 3 | 치즈 벤치 | `town_bakery_cheese_bench` · `town_bakery_cheese_bench.glb` **(반입)** | 땅 — 가게 4단계, 문 앞 마당 서쪽 화단 뒤(`spot: 'front'`) | 1.6×1.05 · 1.25 |
| 치즈냥 베이커리 | 4 | 지붕 빵 간판 | `town_bakery_roof_bread` · `town_bakery_roof_bread.glb` | 지붕 용마루 (높이 6.3 부터) | 1.8×0.9 · 1.6 |
| 문 앞 마당 | 1 | 화단 | `town_front_flowerbed` · `town_front_flowerbed.glb` | 땅 | 2.6×0.9 · 0.6 |
| 문 앞 마당 | 2 | 벤치 | `town_front_bench` · `town_front_bench.glb` | 땅 | 1.9×0.7 · 0.9 |
| 문 앞 마당 | 2 | 가로등 | `town_front_streetlamp` · `town_front_streetlamp.glb` | 땅 | 0.5×0.5 · 2.6 |
| 문 앞 마당 | 3 | 꽃 아치 | `town_front_arch` · `town_front_arch.glb` | 땅 (가운데 3.6 은 길) | 4.3×0.5 · 2.8 |
| 확장 예정지 | 1 | 배달함 | `town_lot_mailbox` · `town_lot_mailbox.glb` | 땅 | 0.8×0.6 · 1.2 |
| 확장 예정지 | 2 | 빵 배달 자전거 | `town_lot_delivery_bike` · `town_lot_delivery_bike.glb` | 땅 | 1.5×0.6 · 1.1 |
| 확장 예정지 | 3 | 별관 화분 | `town_lot_planters` · `town_lot_planters.glb` | 땅 | 3.6×0.5 · 0.8 |
| 분수 광장 | 1 | 광장 꽃길 | `town_plaza_flowerbeds` · `town_plaza_flowerbeds.glb` | 땅 | 9×0.8 · 0.5 |
| 분수 광장 | 2 | 풍선 수레 | `town_plaza_balloon_cart` · `town_plaza_balloon_cart.glb` | 땅 | 1.3×0.8 · 2.6 |
| 분수 광장 | 3 | 꽃시계 | `town_plaza_flower_clock` · `town_plaza_flower_clock.glb` | 땅 | 1.6×1.6 · 0.6 |
| 상점가 | 1 | 과일 노점 | `town_shops_fruit_stall` · `town_shops_fruit_stall.glb` | 땅 | 1.9×1 · 1.9 |
| 상점가 | 1 | 빵 가판대 | `town_shops_bread_stand` · `town_shops_bread_stand.glb` | 땅 | 1.4×0.8 · 1.8 |
| 상점가 | 1 | 우유병 가로등 | `town_shops_milk_lamp` · `town_shops_milk_lamp.glb` **(반입)** | 땅 (우유 가게 동쪽, 전구 줄 앞) | 0.9×0.9 · 2.5 |
| 상점가 | 2 | 꽃수레 | `town_shops_flower_cart` · `town_shops_flower_cart.glb` | 땅 | 1.7×0.9 · 1.4 |
| 상점가 | 2 | 잼 가게 가판 | `town_shops_jam_stand` · `town_shops_jam_stand.glb` | 땅 | 1.6×0.9 · 1.9 |
| 상점가 | 2 | 잼 병 가로등 | `town_shops_jam_lamp` · `town_shops_jam_lamp.glb` **(반입)** | 땅 (과일 노점 · 잼 가판 사이 큰길 쪽) | 0.75×0.75 · 2.5 |
| 상점가 | 3 | 전구 줄 | `town_shops_lights` · `town_shops_lights.glb` | 공중 (높이 1.65 부터) | 10.4×0.3 · 0.4 |
| 재료 농장 | 1 | 건초 더미 | `town_farm_hay` · `town_farm_hay.glb` | 땅 | 2×1.1 · 1.1 |
| 재료 농장 | 2 | 허수아비 | `town_farm_scarecrow` · `town_farm_scarecrow.glb` | 땅 | 1.2×0.4 · 2.2 |
| 재료 농장 | 2 | 실외 빵 화덕 | `town_farm_bread_oven` · `town_farm_bread_oven.glb` | 땅 (수레가 서는 곳 뒤) | 1.4×1.2 · 1.8 |
| 재료 농장 | 3 | 딸기 온실 | `town_farm_greenhouse` · `town_farm_greenhouse.glb` | 땅 | 2.6×1.8 · 1.7 |
| 정류장 | 1 | 자판기 | `town_station_vending` · `town_station_vending.glb` | 땅 | 0.9×0.7 · 1.6 |
| 정류장 | 1 | 마을 표지판 | `town_station_town_sign` · `town_station_town_sign.glb` | 땅 (서쪽 마을 입구) | 1.2×0.4 · 2 |
| 정류장 | 2 | 고양이 시계탑 | `town_station_clock` · `town_station_clock.glb` **(반입)** | 땅 (알바생 3명, 통통한 실물에 맞춰 넓힘) | 1.9×1.8 · 3 |
| 정류장 | 3 | 자전거 거치대 | `town_station_bike_rack` · `town_station_bike_rack.glb` | 땅 | 1.7×0.7 · 0.9 |
| 냥냥 공원 | 1 | 모래 놀이터 | `town_park_sandbox` · `town_park_sandbox.glb` | 땅 | 1.7×1.7 · 0.5 |
| 냥냥 공원 | 1 | 꽃밭 | `town_park_flowerfield` · `town_park_flowerfield.glb` | 땅 | 2.4×1.6 · 0.5 |
| 냥냥 공원 | 1 | 고양이 귀 아치 | `town_park_cat_ear_arch` · `town_park_cat_ear_arch.glb` **(반입)** | 땅 (공원 입구 큰길 쪽, 걸어 지나가지 않는 장식) | 2.4×0.9 · 2.4 |
| 냥냥 공원 | 2 | 오리배 | `town_park_duck_boat` · `town_park_duck_boat.glb` | 연못 위 | 1.1×0.7 · 1 |
| 냥냥 공원 | 2 | 발바닥 디딤돌 | `town_park_paw_stones` · `town_park_paw_stones.glb` **(반입)** | 땅 (연못 동쪽 가, 납작) | 1.8×1.8 · 0.3 |
| 냥냥 공원 | 2 | 고양이 귀 등대 | `town_park_lighthouse` · `town_park_lighthouse.glb` **(반입)** | 땅 (연못 북쪽 가) | 1.15×1.15 · 2.6 |
| 냥냥 공원 | 3 | 시소 | `town_park_seesaw` · `town_park_seesaw.glb` | 땅 | 2.2×0.5 · 0.8 |
| 냥냥 공원 | 3 | 고양이 동상 | `town_park_cat_statue` · `town_park_cat_statue.glb` | 땅 | 1×1 · 1.8 |
| 이웃 마을 | 1 | 이웃 우체통 | `town_homes_mailboxes` · `town_homes_mailboxes.glb` | 땅 | 1.7×0.5 · 1.1 |
| 이웃 마을 | 2 | 이웃 텃밭 | `town_homes_garden` · `town_homes_garden.glb` | 땅 | 2.4×1.2 · 0.6 |
| 이웃 마을 | 2 | 고양이 우물 | `town_homes_cat_well` · `town_homes_cat_well.glb` | 땅 | 1.2×1.2 · 1.6 |
| 이웃 마을 | 2 | 정원 꽃 아치 | `town_homes_flower_arch` · `town_homes_flower_arch.glb` **(반입)** | 땅 (동쪽 끝 정원 입구, 걸어 지나가지 않음) | 2.6×1.3 · 2.3 |
| 이웃 마을 | 3 | 빨랫줄 | `town_homes_clothesline` · `town_homes_clothesline.glb` | 땅 | 1.9×0.3 · 1.5 |
| 이웃 마을 | 3 | 고양이 귀 대문 | `town_homes_cat_gate` · `town_homes_cat_gate.glb` **(반입)** | 땅 (골목 입구 = 큰길 쪽 앞 가장자리, 걸어 지나가지 않음) | 3×1.15 · 2.4 |

- 놓는 곳이 '땅'인 소품은 자기 구역 안 · 큰길/남쪽 길 밖 · 같은 구역 소품과 안 겹침(`tools/town_content.test.mjs`).
- `spot`: 단계 구역과 놓이는 땅이 다른 소품. 베이커리 구역 땅은 건물이 다 차지해서, 가게 단계(반자동 수입이 오르는 가게 성장)로 생기는 땅 소품 치즈 벤치는 문 앞 마당(`front`) 땅에 놓는다 — 자리 · 겹침 검사는 그 땅 기준.
- 벽 · 공중 소품: GLB 는 `fit`(폭×깊이) · `h` 안으로 줄이고 바닥을 `y` 높이에 둔다(땅에 놓으면 건물 속에 묻힌다). 코드 도형은 레시피가 높이를 직접 정한다.
- 가운데가 트인 소품(`gap`): 광장 꽃길 · 꽃 아치는 가운데 `gap` 폭이 길이다. 꽃 아치는 안쪽 3.6 으로 손님 차선(±0.95 + 몸 0.4 = 2.7) · 재료 수레(±0.9 + 반폭 0.82 = 3.44)가 지나간다. GLB 도 기둥이 바깥 0.35 안에 와야 한다(안쪽에 걸리면 손님이 기둥을 뚫는다).
- 구역 이름표가 소품을 가리지 않는다: 소품 43개의 화면 상자 ↔ 이름표 9개 겹침 0 (줌 1 · 1.9, `town_content.test` "이름표"). 그래서 모래 놀이터를 (-12.4, 10.4) → (-14.1, 8.1) 로 옮겼다("냥냥 공원" 이름표 밑). 치즈 벤치도 처음 자리(문 서쪽 테라스 -12.35, -4.05)가 줌 1 에서 "문 앞 마당" 이름표 밑이라 화단 뒤(-13.2, -1.1)로 옮겼다.
- 마을 실물 × 성장 실측(2026-12-14, `docs/merge-checklist-v07.md` 6.4): 가게 1~5 × 구역 0~3단계에서 소품 ↔ 마을 건물 · 장식 3D 겹침 0, 소품끼리 0, 손님 · 고양이 · 수레가 소품 · 장식을 뚫는 표본 0/100,035(마을 쪽 수정 5건 적용 뒤), 이름표 겹침 0. 같은 검사를 CI 사본(`tools/fixtures/town_village.json` · `town_walk.mjs`)으로 매번 돌린다(알바생 동선 정류장 ↔ 가게 문 포함).

### Tripo 소품 반입 상태 (12-14 전달 · 01:28 갱신)

(01:28 기준 기록 — 이후 main `e0b3a52` 로 베이커리 건물 GLB 가 들어와 12-14 02:30 에 반입했다. 아래 "반입 완료" · "Tripo 반입 상태 (12-14 02:30)" 참고.) 01:28 에는 받은 Tripo 모델이 하나도 저장소에 없어서 슬롯 · 로더 · 폴백 · 검수 기준까지만 만들었다(가짜 GLB 금지). 파일이 오면 아래 순서대로 반입한다. 반입 대기 메모는 `www/assets/models/town.json` 의 `_intake`, 탈락은 `rejected`, 탈락했다가 다시 만든 판은 `recheck`.

| Tripo 모델 | 슬롯 → 파일 (`www/assets/models/`) | 자리 (폭×깊이 · 높이) | 상태 | 반입 전에 할 일 |
| --- | --- | --- | --- | --- |
| 우체통 | `town_homes_mailboxes` → `town_homes_mailboxes.glb` (이웃 우체통, 이웃 마을 1단계) | 1.7×0.5 · 1.1 | 합격 · 다운로드 완료 | 이름 바꾸기 → `check_glb` → 눈 검수. 한 개짜리 우체통이면 같은 비율로 높이 1.1 에 맞춰 한 개로 선다 |
| 가로등 | `town_front_streetlamp` → `town_front_streetlamp.glb` (문 앞 마당 2단계, 벤치 옆) | 0.5×0.5 · 2.6 | 합격 · 다운로드 완료 | 이름 바꾸기 → `check_glb` → 눈 검수. 등 부분만 발광 |
| 나무 벤치 | `town_front_bench` → `town_front_bench.glb` (문 앞 마당 2단계) | 1.9×0.7 · 0.9 | 리토폴로지 10,255 면 · 2.4 MB 다운로드 완료, **결함: 분리된 발바닥 조각** | 발바닥 조각을 몸통에 붙이거나 지운 뒤 반입(`check_glb` 의 "떨어진 작은 조각" 경고가 0 이어야 한다). 면수는 권장 8,000 초과 → 경고(막지는 않음), 가능하면 8,000 이하로 |
| **고양이 우물** (신규) | `town_homes_cat_well` → `town_homes_cat_well.glb` (이웃 마을 2단계, 텃밭 옆 (17.6, 13.6)) | 1.2×1.2 · 1.6 | **신규 GLB 생성 완료 (12-14)** · 저장소 반입 전 · 소품 검수 전 | 반입 순서 그대로. 고양이 장식은 작은 점눈 · 작은 동공(큰 눈알 탈락), 물은 무광 |
| **빵 가판대** (신규) | `town_shops_bread_stand` → `town_shops_bread_stand.glb` (상점가 1단계, **(28.4, -1.9)** 큰길 쪽) | 1.4×0.8 · 1.8 | **신규 GLB 생성 완료 (12-14)** · 저장소 반입 전 · 소품 검수 전 | 반입 순서 그대로. 빵은 둥근 덩어리, 글자 · 로고 없음. 자리를 12-14 옮겼다 — 예전 자리(23.1, -5.4)는 전구 줄(높이 1.65~2.05) 밑이라 3D 로 겹쳤다 |
| **빵 간판** (신규) | `town_bakery_roof_bread` → `town_bakery_roof_bread.glb` (베이커리 3단계 "지붕 빵 간판", 벽 소품) | 1.8×0.9 · 1.6, 바닥이 **용마루 높이 6.3** | **신규 GLB 생성 완료 (12-14)** · 저장소 반입 전 · 소품 검수 전 | 반입 순서 그대로. 바닥 가운데가 원점, 앞(+Z)이 큰길 쪽. 로더가 `fit` 1.8×0.9 · `h` 1.6 안으로 줄여 y 6.3 에 올린다(땅에 두면 건물 속에 묻힘). 글자 · 로고 없음(간판 글자는 마을이 그린다) |
| **꽃수레** (재생성) | `town_shops_flower_cart` → `town_shops_flower_cart.glb` (상점가 2단계, (28.6, -3.6)) | 1.7×0.9 · 1.4 | **rev 1 탈락**(큰 타원 눈, 12-14) → **rev 2 신규 GLB 생성 완료 (12-14)** · 저장소 반입 전 · **재검수 전 = 막힘** | 아래 "탈락 · 재생성 절차" |

**탈락 · 재생성 절차 (꽃수레 기준)**

- 상태 기록 (`town.json`):
  - `rejected: { id: "이유" }` — 지금 판이 탈락. `ready` 에 넣어도 게임이 읽지 않는다(코드 도형 · 요청도 안 함 · 경고 한 줄 "탈락 · 반입 금지"). `check_glb --slot` 은 오류로 막는다.
  - `recheck: { id: { rev, was: [예전 판 탈락 이유…], passed } }` — 예전 판이 탈락해서 다시 만든 판. **`passed` 가 비어 있으면 `rejected` 와 똑같이 막힌다**(경고 "재생성본 rev N 검수 통과 기록 없음"). 파일은 같은 이름으로 덮어쓰므로 파일만 봐서는 예전 판인지 알 수 없다 → 사람 확인 기록으로만 연다.
  - 지금: 꽃수레는 `rejected` 에서 빼서 `recheck`(rev 2, `was` = rev 1 큰 타원 눈 탈락, `passed` 빈칸)로 옮겼다.
- 여는 법 (반입 PR 하나에서):
  1. rev 2 파일을 `town_shops_flower_cart.glb` 로 넣는다.
  2. `node tools/check_glb.mjs www/assets/models/town_shops_flower_cart.glb --slot town_shops_flower_cart` — `passed` 가 비어 있으면 여기서 오류로 멈춘다(정상).
  3. 아래 탈락 기준 · "소품 검수" 7항목을 눈으로 본다(`glb_preview` 3/4 그림, 특히 눈).
  4. 통과하면 `passed` 에 `"rev 2 · 2026-12-?? · 확인한 사람"` 을 적는다 → `check_glb` 는 "예전 판 탈락 이력" 경고만 낸다.
  5. `ready` 에 `shops_flower_cart` 추가, `_intake` 에서 지움 → `node tools/town_props_test.mjs --shot <png>` → `npm test`.
- 또 탈락하면: `recheck` 에서 빼고 `rejected` 에 이유를 적는다(rev 3 을 만들면 다시 `recheck` 로, `was` 에 rev 2 이유를 더한다). 테스트(`check_glb.test` "탈락 · 재생성", `town_props_test` 2 · 2-b)가 이 흐름을 그대로 검사한다.
- 꽃수레 탈락 기준 (rev 1 에서 걸린 것 포함):
  - [ ] **눈**: 꽃 장식 · 수레 앞 얼굴 · 동물 장식 어디에도 큰 타원 눈 · 큰 눈알 · 큰 동공이 없다(있으면 작은 점눈). rev 1 탈락 이유.
  - [ ] 바퀴 · 손잡이 · 꽃이 몸통에 붙어 있다(떨어진 조각 0).
  - [ ] 꽃은 마을 화단과 같은 따뜻한 원색 덩어리(파스텔로 씻긴 색 · 사실적 꽃잎 질감 탈락).
  - [ ] 1.7×0.9 · 1.4 안에 같은 비율로 들어가고 바닥이 평평하다, 앞(+Z)이 큰길 쪽.

- 반입 순서(한 PR): 받은 파일을 슬롯 파일명으로 바꿔 `www/assets/models/` 에 넣는다 → `node tools/check_glb.mjs www/assets/models/town_<id>.glb --slot town_<id>` 오류 0 → 위 "소품 검수" 7항목 → `town.json` 의 `ready` 에 id 추가 · `_intake` 에서 지움 → `node tools/town_props_test.mjs --shot <png>` 로 그림 확인 → `npm test`.
- 공통 탈락 기준: 큰 눈알 · 큰 타원 눈, 각진 로우폴리 면 · 깨진 곡면, 광택 · 금속, 파스텔로 씻긴 색(파스텔은 아이콘에만), 글자 · 로고, 떨어진 조각.
- 가짜 GLB 금지: 실제 파일이 오기 전에는 `ready` 를 비워 두고 코드 도형으로 그린다(`town_content.test` 가 확인).

### Tripo 소품 반입 상태 (12-14 02:04 전달 — 신규 7종)

7종 모두 아직 저장소에 파일이 없다(모든 브랜치 확인). 슬롯 · 로더 · 코드 도형 폴백 · 검수 기준 · 구역 단계 · 자리까지 만들고 `ready` 는 비워 둔다(가짜 GLB 금지). 받으면 위 "반입 순서"와 같다.

| Tripo 모델 | 슬롯 → 파일 (`www/assets/models/`) | 구역 · 단계 · 자리 | 자리 (폭×깊이 · 높이) | 상태 | 이 모델만의 검수 |
| --- | --- | --- | --- | --- | --- |
| 마을 표지판 (새 슬롯) | `town_station_town_sign` → `town_station_town_sign.glb` | 정류장 1단계 (알바생 1명) · (-29.3, 6.4) 서쪽 마을 입구, 큰길을 본다 | 1.2×0.4 · 2 | 반입 전 · 검수 전 | 판에 글자 · 로고 없이 그림만(마을 이름표가 글자를 맡는다) |
| 실외 빵 화덕 (새 슬롯) | `town_farm_bread_oven` → `town_farm_bread_oven.glb` | 재료 농장 2단계 (재료 창고 6) · (-22.5, -4.8) 재료 수레가 서는 곳 뒤 | 1.4×1.2 · 1.8 | 반입 전 · 검수 전 | 아궁이(앞 +Z)만 발광. 벽돌 · 흙은 무광, 쇠 문 · 금속 굴뚝 광택 탈락 |
| 고양이 동상 (새 슬롯) | `town_park_cat_statue` → `town_park_cat_statue.glb` | 냥냥 공원 3단계 (놀이 15번) · (-6.4, 10) | 1×1 · 1.8 | 반입 전 · 검수 전 | **작은 점눈 · 작은 동공**(큰 눈알 탈락), **검은 고양이면 눈동자가 털 위에서 또렷**. 돌 · 청동 광택(쇠맛) · 3D 프린터 층 줄무늬 탈락 |
| 꽃밭 (새 슬롯) | `town_park_flowerfield` → `town_park_flowerfield.glb` | 냥냥 공원 1단계 (놀이 1번) · (-8.4, 8) | 2.4×1.6 · 0.5 | 반입 전 · 검수 전 | 꽃은 따뜻한 원색 덩어리(사실적 꽃잎 질감 · 파스텔로 씻긴 색 탈락), 낮고 납작하게 |
| 잼 가게 가판 (wooden jam shop, 새 슬롯) | `town_shops_jam_stand` → `town_shops_jam_stand.glb` | 상점가 2단계 (손님 600) · (25, -3.7) 과일 노점 · 꽃수레와 한 줄, 전구 줄 앞 | 1.6×0.9 · 1.9 | **원본 다운로드 완료 · 리토폴로지 대기** (02:30, 아래) | 내보낸 파일로 `check_glb` 를 다시 돌린다(법선 · 텍스처 포함, 10 MB 이하). 잼 병 라벨에 글자 없음 |
| 빵 배달 자전거 (기존 슬롯) | `town_lot_delivery_bike` → `town_lot_delivery_bike.glb` | 확장 예정지 2단계 (가게 3단계) · (3.6, -3.7) | 1.5×0.6 · 1.1 | 반입 전 · 검수 전 | 바퀴 · 바구니 · 빵이 몸통에 붙어 있다(떨어진 조각 0), 금속 프레임 광택 탈락 |
| 과일 가판 (기존 슬롯) | `town_shops_fruit_stall` → `town_shops_fruit_stall.glb` | 상점가 1단계 (손님 150) · (22.4, -3.6) | 1.9×1 · 1.9 | **원본 다운로드 완료 · 리토폴로지 대기** (02:30, 아래) | 과일은 둥근 덩어리, 반짝이는 플라스틱 과일 탈락 |

- 자리는 자동 검사로 고정했다(`tools/town_content.test.mjs`): 구역 안 · 길 밖 · 손님 · 고양이 · 수레 · 알바생 동선과 쉬는 자리 밖, 마을 건물 · 장식 · 다른 소품과 3D 로 안 겹침(가게 1~5 × 구역 0~3단계), 150초 걷기 닿음 0, 구역 이름표가 소품을 가리지 않음. 받은 모델이 자리 상자보다 크면 로더가 같은 비율로 줄이므로 자리를 바꾸지 않는다.
- 실외 빵 화덕을 확장 예정지가 아니라 재료 농장에 둔 이유: 확장 예정지는 별관 · 배달함 · 빵 배달 자전거 · 화분으로 차서 1.4×1.2 자리가 동선과 0.35 여유를 두고 남지 않는다. 농장은 밀 → 수레 → 화덕으로 이어진다.

### Tripo 반입 상태 (12-14 02:30 — 원본 3종 다운로드 · 리토폴로지 대기)

세 모델 모두 시각 검수는 합격(부드러운 메시 · 쇠맛 없음)이지만 Tripo 원본이 150 MB · 480만 면대라 10 MB · 면수 목표를 크게 넘는다. **원본은 저장소에 넣지 않는다.** 리토폴로지 · 최적화본을 받아 같은 슬롯 이름으로 반입한다.

| Tripo 이름 | 슬롯 → 파일 | 원본 (저장소 밖) | 시각 검수 | 반입 조건 (리토폴로지본) | 게임 자리 |
| --- | --- | --- | --- | --- | --- |
| `village_jam_stall` (잼 가게 가판) | `town_shops_jam_stand` → `town_shops_jam_stand.glb` | 150.4 MB · 4,914,618 면 | 합격 | 8,000 면(쿼드 4,000) 이하 · 텍스처 1024 · meshopt · 2 MB 이하 | 상점가 2단계 땅 소품 1.6×0.9 · 1.9 |
| `village_fruit_stall` (과일 가판) | `town_shops_fruit_stall` → `town_shops_fruit_stall.glb` | 145.3 MB · 4,846,752 면 | 합격 | 8,000 면(쿼드 4,000) 이하 · 텍스처 1024 · meshopt · 2 MB 이하 | 상점가 1단계 땅 소품 1.9×1.0 · 1.9 |
| `village_milk_shop` (우유 가게) | `town_shops_milk_shop` → `town_shops_milk_shop.glb` | 154.4 MB · 4,827,736 면 | 합격 | 12,000 면(쿼드 6,000) 이하 · 텍스처 1024 · meshopt · 2 MB 이하 | 바닥 교체: 상점가 가운데 잡화점 자리 3.6×4.9 → 3.5×4.9 · 5.3 |

- 원본을 그대로 `check_glb` 에 넣으면 `반입 불가`(30만 면 초과 · 10 MB 초과)로 막히고 "리토폴로지로 N면 이하 · 텍스처 1024 · meshopt 압축본" 안내가 나온다(`check_glb.test` "Tripo 원본"). `town.json` 의 `_intake` 에 크기 · 면수 · 합격 · 리토폴로지 전제를 적어 두었고 `ready` 에는 넣지 않았다 — 지금은 세 자리 모두 코드 도형(잼 · 과일 가판)과 코드 잡화점(우유 가게)이다.
- **업로드 (02:30 막힘 → 03:11 해소로 보임):** 02:30 에는 Google Drive `cheese-cat tripo` 폴더가 뷰어 권한이라 '신규' 버튼이 비활성이었다. 12-14 03:11 Google 로그인 복구 뒤 신규 업로드 메뉴가 활성인 것을 확인 → 막힘은 풀린 것으로 보인다(실제 업로드 완료 기록은 아직 없음). 원본 · 리토폴로지본은 이 폴더에 둔다. `town.json` `_upload`.
- **마을 가로수:** 02:30 생성 중 → 03:11 완성(아래 "12-14 03:11" 표). 모양 교체 슬롯 `town_street_tree` 로 받는다.

### 예약 슬롯 (12-14 05:15 — 버스정류장 · 크로와상 그네 · 우유병 우체통 미반입, 다음 3종 쿼드 4,000 요청)

받지 못한 모델은 **파일을 만들지 않고 슬롯만 예약**한다: `data/town_content.js` 의 `TOWN_PROP_RESERVED`. 예약 슬롯은 마을에 그리지 않는다(코드 도형도 없음 · 단계 props · 힌트에도 아직 없음). `check_glb` 는 `town_<id>.glb` 를 그 슬롯으로 알아서 파일이 오면 바로 검사한다.

| 모델 | 상태 | 예약 슬롯 · 파일 | 예약 자리 · 단계 (상자는 실물 보기 전 어림) |
| --- | --- | --- | --- |
| 버스정류장 | 텍스처 완료 · 다운로드 490 KB · 쿼드 5,627 — **체크 세션 파일 권한 문제로 Drive 업로드 막힘 → 미반입** | `town_station_bus_stop` · `town_station_bus_stop.glb` | 정류장 1단계(알바생 1명, 마을 표지판 · 자판기와 같이) · 서쪽 마을 입구 (-29.7, 8.6) · 2.2×1.0 · 2.2 |
| 크로와상 그네 | 텍스처 완료 · 다운로드 671 KB · 쿼드 5,693 — 미반입(같은 이유) | `town_park_croissant_swing` · `town_park_croissant_swing.glb` | 냥냥 공원 3단계(놀이 15번, 시소와 같이) · 공원 동쪽 놀이터 (-4.6, 15.5) · 2.0×1.0 · 1.8 (연못 · 디딤돌과 0.5 이상) |
| 우유병 우체통 | 텍스처 완료 · 다운로드 409 KB · 쿼드 5,414 — 미반입(같은 이유) | `town_shops_milk_mailbox` · `town_shops_milk_mailbox.glb` | 상점가 1단계(손님 150, 우유 가게 · 우유병 가로등과 같이) · 과일 노점 앞 큰길 쪽 (22.2, -2.2) · 0.7×0.7 · 1.4 |
| 고양이 귀 우체국 간판 | Tripo 생성 중 · **쿼드 4,000 이하로 요청** | `town_homes_post_sign` · `town_homes_post_sign.glb` | 자리 · 단계는 실물 비율을 보고 반입 때 |
| 빵 모양 벤치 | Tripo 생성 중 · 쿼드 4,000 이하로 요청 | `town_front_bread_bench` · `town_front_bread_bench.glb` | 반입 때 |
| 우유병 분수 | Tripo 생성 중 · 쿼드 4,000 이하로 요청 | `town_park_milk_fountain` · `town_park_milk_fountain.glb` | 반입 때 |

- **자리를 고른 3곳은 지금부터 겹침 검사에 들어 있다**: `town_content.test` 가 그 단계부터 동선(손님 · 고양이 · 수레 · 알바생 차선 · 쉬는 곳) · 3D(가게 1~5 × 구역 0~3, 마을 건물/장식 · 다른 소품) · 150초 걷기 · 이름표(줌 1 · 1.9)와 겹침 0 을 확인한다 → 다른 소품이 그 자리를 먼저 차지하지 못한다.
- **쿼드 4,000 요청 검증**: 예약 슬롯에 `quads` 가 있으면 `check_glb` 가 받은 GLB 삼각형이 `quads × 2`(= 8,000)를 넘을 때 **반입 불가**("요청한 감축본이 아님")로 막는다 — 마을 소품 예산 초과는 원래 경고지만, 감축본으로 요청한 슬롯은 원본이나 덜 줄인 판이 섞여 들어오지 않게 막는다. `--slot` 없이 파일 이름만으로도 같다(CI 의 `check_glb --all`).
- 미반입 3종은 쿼드 5,400~5,700(삼각형 약 11,000)이라 받으면 **예산 경고**(소품 8,000)다. 셋 다 들어오면 마을 실제 GLB 합계가 약 167,600(화면 예산 12만의 140%) → 화면 예산 초과는 경고로 유지하고, 감축본(쿼드 4,000)이 오면 같은 이름으로 덮어쓴다.
- **반입 절차**: 파일을 바이트 그대로 `www/assets/models/town_<id>.glb` → `check_glb` → 눈 검수(`glb_preview --prop`) → 실물 비율로 상자를 맞추고 `TOWN_PROP_RESERVED` 에서 `TOWN_PROPS` 로 옮김(단계 props · 힌트 · 코드 도형) → `town.json` `ready`. 예약 슬롯에 파일만 들어오면 `check_glb` 가 "아직 마을에 그리지 않는다" 경고로 알려 준다.

### Tripo 반입 (12-14 04:48 — 고양이 귀 대문 · 꽃 아치 · 고양이 귀 등대 · 잼 병 가로등)

Drive 'cheese-cat tripo' 에 19:48(UTC) 올라온 4종을 Drive 커넥터로 받아 Drive 의 크기와 바이트 수가 같은 것을 확인하고 **이름만 슬롯 이름으로 바꿔**(바이트 그대로) 넣었다. 넷 다 새 소품 슬롯 · 글자 없음. `town.json` `ready` 에 추가(11종) → 게임이 GLB 로 그린다(깨지면 그 자리만 코드 도형 — 넷 다 코드 도형도 새로 그림).

| Tripo | 슬롯 · 파일 | 삼각형 · 바이트 | `check_glb` | 눈 검수 (`glb_preview --prop`) | 게임 자리 · 성장 연동 |
| --- | --- | --- | --- | --- | --- |
| 고양이 귀 대문 | `town_homes_cat_gate` → `town_homes_cat_gate.glb` | 18,003 · 2,053,948 B | 반입 가능. 경고: 삼각형 (예산 8,000) · metallicRoughness 텍스처 | 합격: 치즈색 클레이 돌기둥 · 들보의 고양이 얼굴(작은 점눈 · 코 · 수염) · 귀 둘 · 무광(금속 채널 평균 0.057 · 최대 0.44), 한 덩어리 | **이웃 마을 3단계(빨랫줄 골목 = 쓰다듬기 150번)**. 골목 입구(구역 앞 가장자리, 큰길 쪽) (17.25, 7.8) · 3×1.15 · 2.4 |
| 꽃 아치 (정원 입구) | `town_homes_flower_arch` → `town_homes_flower_arch.glb` | 10,471 · 986,172 B | 반입 가능. 경고: 삼각형 · 떨어진 조각 98(꽃 · 잎) | 합격: 짙은 나무 아치 · 흰 꽃 · 노란 꽃 · 잎, 무광(metallic 0 · roughness 0.9). 꽃 · 잎 조각은 몸통 표면과 최대 0.0124(마을 크기 0.03, 화면 1px 미만) → 붙어 있음 | **이웃 마을 2단계(텃밭 골목 = 쓰다듬기 50번)**. 동쪽 끝 정원 입구 (29.1, 18.1) · 2.6×1.3 · 2.3 |
| 고양이 귀 등대 | `town_park_lighthouse` → `town_park_lighthouse.glb` | 9,925 · 518,036 B | 반입 가능. 경고: 삼각형 · 떨어진 조각 13(난간 · 창 · 문) | 합격: 크림 · 빨강 줄무늬 탑 · 주황 불빛 방 · 고양이 귀 지붕, 무광. 조각 틈 최대 0.0053 → 붙어 있음 | **냥냥 공원 2단계(오리배 공원 = 놀이 5번, 오리배 · 디딤돌과 같이)**. 연못 북쪽 가 (-13.5, 11.3) · 1.15×1.15 · 2.6 (연못 둘레돌과 0.7) |
| 딸기잼 병 가로등 | `town_shops_jam_lamp` → `town_shops_jam_lamp.glb` | 9,938 · 505,260 B | 반입 가능. 경고: 삼각형 · 떨어진 조각 2(딸기 점) | 합격: 나무 기둥 · 분홍빛 잼 병 등(딸기 점 둘) · 빨간 잼 뚜껑, 무광. 조각 틈 최대 0.0004 | **상점가 2단계(꽃수레 거리 = 손님 600, 잼 가게 가판과 같이)** — 1단계 우유병 가로등과 짝. 과일 노점 · 잼 가판 사이 큰길 쪽 (23.4, -2.0) · 0.75×0.75 · 2.5 |

- **꽃 아치를 길 위 꽃 아치(`front_arch`) 자리에 넣지 않은 이유:** 문 앞 마당 3단계의 꽃 아치는 안쪽 3.6 을 손님 차선(2.7) · 빵 수레(3.44)가 지나가는 길 위 아치다. Tripo 꽃 아치는 안쪽 폭이 밑동 33% · 가운데 42% 라 그 자리에 맞추면 폭 8.6~10.9 · 높이 7.6~9.6(베이커리보다 큼)이 된다 → `front_arch` 는 코드 아치 그대로 두고, 이 모델은 걸어 지나가지 않는 정원 입구 장식으로 새 슬롯에 넣었다(03:52 고양이 귀 아치와 같은 판단). 안쪽이 84% 이상인 아치가 오면 `town_front_arch.glb` 로 받는다.
- **고양이 귀 대문도 걸어 지나가지 않는다:** 안쪽 폭 30% · 높이 절반까지만 트여 길 위에 세우면 폭 12 이상. 이웃 골목 입구(구역 앞 가장자리)에 대문처럼 세우고, 동선 검사는 바닥 전체를 막힌 땅으로 본다.
- **미반입 (Tripo 텍스처 작업 중):** 버스정류장 · 크로와상 그네 · 우유병 우체통은 04:48 기준 Drive 'cheese-cat tripo' 에 없다(폴더 목록 · 이름 검색) → 슬롯 · 파일을 만들지 않고 `town.json` `_pending.tripo_texture` 에 기록만. 올라오면 받은 바이트 그대로 반입하고 자리 · 단계를 정한다.
- 겹침: 넷 다 `findspot` 으로 구역 안에서 걷는 길(차선 · 쉬는 자리 · 수레 · 고양이) · 마을 건물/장식(높이까지) · 다른 소품(0.3 여유) · 이름표(줌 1 · 1.9)와 떨어진 곳을 골랐다. `town_content.test` 동선 0 · 3D(가게 1~5 × 구역 0~3) 0 · 150초 걷기(손님 · 고양이 · 수레 · 알바생) 0 · 이름표 0, `town_props_test` 소품끼리 3D 0 · GLB 가 자리 상자를 두 변 95% 이상 채움 · 바닥 y 0.
- 화면 삼각형: 이번 4종으로 마을 실제 GLB 합계가 134,138(화면 예산 12만의 112%) — 위 "모바일 에셋 예산". 대문 · 디딤돌 감축본이 먼저 필요하다.

### Tripo 반입 (12-14 04:20 — 고양이 시계탑 · 고양이 발바닥 분수 · 우유병 가로등)

Drive 'cheese-cat tripo' 의 신규 3종을 Drive 커넥터로 받아 지시서의 면수와 같은 것을 확인하고 **이름만 슬롯 이름으로 바꿔**(바이트 그대로) 넣었다. 셋 다 프리미티브 1 · 한 덩어리(떨어진 조각 0) · 텍스처 3장 1024 JPEG · 글자 없음. `town.json` `ready` 에 추가(7종) → 게임이 GLB 로 그린다(깨지면 그 자리만 코드 도형).

| Tripo | 슬롯 · 파일 | 면(Tripo = 삼각형) · 바이트 | `check_glb` | 눈 검수 (`glb_preview --prop`) | 게임 자리 · 성장 연동 |
| --- | --- | --- | --- | --- | --- |
| 고양이 마을 시계탑 | 소품 `town_station_clock` → `town_station_clock.glb` | 8,583 · 1,045,616 B | 반입 가능. 경고: 삼각형 (예산 8,000) · metallicRoughness 텍스처 | 합격: 고양이 머리 지붕 · 작은 점눈 · 숫자 대신 점 시계판 · 무광 (금속 채널 평균 0.064 · 최대 0.46, 0.5 넘는 픽셀 0) | **정류장 2단계(알바생 3명)**. 원래 0.6×0.6 코드 시계탑 자리를 통통한 실물(폭:깊이:높이 0.64 : 0.6 : 1)에 맞춰 **1.9×1.8 · 3** 으로 넓히고 (-22.7, 8.8) 로 옮김 |
| 고양이 발바닥 분수 | 바닥 교체 `town_plaza_fountain` → `town_plaza_fountain.glb` | 9,157 · 858,240 B | 반입 가능. 예산 경고 0 (분수 예산 10,000 · 2 MB · 4) · metallicRoughness 텍스처 | 합격: 돌 수반 · 파란 물 · 작은 점눈 고양이 조각 · 무광 (평균 0.055 · 최대 0.40) | **광장 1단계(포토카드 2장 · 광장 꽃길)** 에 코드 분수 → 발바닥 분수. 자리 (12.5, -7.5) · 4.8×4.8 · 2.8 그대로(실제 4.8×4.8 · 2.7) |
| 우유병 가로등 | 소품 `town_shops_milk_lamp` → `town_shops_milk_lamp.glb` (새 슬롯) | 8,732 · 845,920 B | 반입 가능. 경고: 삼각형 · metallicRoughness 텍스처 | 합격: 나무 기둥 · 볼터치 얼굴 우유병 등 · 고양이 머리 갓 · 무광 (평균 0.077 · 최대 0.47, 거칠기 0.53) | **상점가 1단계(손님 150)** — 우유 가게 바닥 교체와 같은 단계. 우유 가게 동쪽 · 전구 줄 앞 (26.6, -4.3) · 0.9×0.9 · 2.5 |

- 셋 다 `metallicFactor` 1 × metallicRoughness 텍스처라 `check_glb` 가 '금속 · 광택' 경고를 단다. 금속 채널을 픽셀로 재 보니 0.5 를 넘는 곳이 없어(위 표) 화면은 무광이다 — 경고는 그대로 두고 눈 검수로 합격(03:52 디딤돌과 같은 판단).
- 시계탑 · 가로등의 삼각형 경고(8,583 · 8,732 / 8,000)는 감축본이 오면 같은 파일명으로 덮어쓴다. 분수는 분수 예산(10,000) 안이다.
- 마을 화면 삼각형: 04:20 반입까지 실제 GLB 합계 85,801 (화면 예산 12만의 72%). 04:48 반입 뒤 134,138(112%) — 위 "모바일 에셋 예산".
- 겹침: 시계탑 · 가로등 자리는 `findspot` 으로 구역 안에서 건물 · 장식 · 소품 · 동선 · 이름표와 떨어진 곳을 골랐다. 손님 · 고양이 · 수레 · 알바생 걷기 150초 × 가게 1~5 단계 표본 0, 3D 0, 소품끼리 0, 이름표 0(`town_content.test`), GLB 가 자리 상자를 두 변 95% 이상 채우고 바닥 가운데가 원점(`town_content.test` "04:20 반입"), 분수가 0장 → 코드 · 2장 → GLB 로 바뀌는 것(`town_props_test` 베이커리 건물 장면).
- `check_glb` 를 `--slot` 없이 돌려도 파일 이름(`town_*.glb`)으로 슬롯을 안다 — 전에는 마을 소품에 '리깅 없음' 경고가 붙었다.

### Tripo 반입 (12-14 03:52 — 발바닥 디딤돌 · 치즈 벤치 · 고양이 귀 아치, Drive 리토폴로지본)

Drive 'cheese-cat tripo' 에 올라온 리토폴로지본 3종(링크 뷰어 확인)을 Drive 커넥터로 받아, 지시서의 바이트 수와 같은 것을 확인하고 **이름만 슬롯 이름으로 바꿔**(내용 그대로) 넣었다. `town.json` `ready` 에 추가 → 게임이 GLB 로 그린다(깨지면 그 소품만 코드 도형).

| Tripo | 받은 파일 → 슬롯 | 면(Tripo) · 삼각형 · 바이트 | `check_glb` | 눈 검수 (`glb_preview --prop`) | 게임 자리 · 성장 연동 |
| --- | --- | --- | --- | --- | --- |
| 고양이 발바닥 디딤돌 | `…cat_paw_stepping_stones_3d_model.glb` → `town_park_paw_stones.glb` | 9,895 · 18,946 · 2,106,664 B | 반입 가능. 경고: 2.01 MB · 삼각형 (예산 2 MB · 8,000) · metallicRoughness 텍스처 | 합격: 따뜻한 무광 클레이, 금속 채널 평균 0.05 · 거칠기 0.85, 떨어진 조각 6개 = 따로 놓인 돌 · 풀 포기(모두 바닥 y 0) | 냥냥 공원 2단계(놀이 5번) 연못 동쪽 가. 실물이 거의 정사각이라 자리 2.2×0.8 → **1.8×1.8 · 0.3** |
| 치즈 벤치 | `…____________3d__.glb` (한글 이름이 깨져 내려옴) → `town_bakery_cheese_bench.glb` | 5,900 · 10,500 · 374,240 B | 반입 가능. 경고: 삼각형 | 합격: 둥근 치즈 등받이 · 구멍 무늬 · 무광(metallic 0) · 한 덩어리 · 글자 없음 | **가게 4단계**(베이커리 구역 단계 = 가게 성장, 반자동 수입이 오르는 단계)에 문 앞 마당 서쪽 화단 뒤 (-13.2, -1.1) · 1.6×1.05 · 1.25 |
| 고양이 귀 아치 | `…5ad79674-….glb` → `town_park_cat_ear_arch.glb` | 6,121 · 10,499 · 529,976 B | 반입 가능. 경고: 삼각형 · 떨어진 조각 16개 | 합격: 나무 기둥 · 고양이 귀 · 빵 모양 판(글자 없음) · 무광. 조각 16개 = 리벳 · 판 · 들보 장식, 몸통 표면과 최대 0.0146(마을 크기 0.035, 화면 1px 미만) → 붙어 있음 | **냥냥 공원 1단계**(첫 놀이 = 공원이 지어질 때) 입구 큰길 쪽, 모래 놀이터 · 꽃밭 사이 (-11.45, 8.1) · 2.4×0.9 · 2.4 |

- 고양이 귀 아치는 꽃 아치(`front_arch`) 자리에 넣지 않는다: 안쪽 폭이 밑동 39% · 가운데 48% 라 손님 · 수레가 지나갈 안쪽 3.6 을 만들려면 폭 7 · 높이 7(베이커리만 한 크기)이 된다. 그래서 걸어 지나가지 않는 공원 입구 장식으로 두고 바닥 전체를 막힌 땅으로 검사한다.
- 성장 연동: 구역 단계는 보기만 바꾸고 수익 배율은 그대로다(반자동 수입 · 오븐 러시 보상표가 그대로 맞다). 치즈 벤치는 가게 단계(가게를 넓혀 반자동 수입이 오를 때), 아치는 공원 구역이 지어질 때, 디딤돌은 공원이 자랄 때 나타난다.
- 겹침: 손님 · 고양이 · 수레 · 알바생 걷기 150초 × 가게 1~5 단계 표본 0, 마을 건물 · 장식 3D 0, 소품끼리 0, 이름표 0(`town_content.test`), 실제 GLB 가 자리 상자를 꽉 채우고(두 변 95% 이상) 바닥이 땅(`town_props_test` 첫 장면).

### Tripo 반입 상태 (12-14 03:11 — 발바닥 디딤돌 · 마을 가로수 · 빵 가로등, 리토폴로지 대기)

세 모델 모두 완성 · 시각 검수 합격이지만 Tripo 원본이 면 500만 대라 10 MB 를 넘는 것이 확실하다. **GLB 내보내기가 약 1초에서 멈춰 다운로드된 파일이 없고**, 리토폴로지(쿼드 10,000 · 40 크레딧) 실행은 브라우저 승인 대기라 시작하지 않았다(크레딧 15,806). 그래서 슬롯 · 코드 도형 폴백 · 예산까지만 만들었고 `town.json` 의 `ready` 에는 넣지 않는다(가짜 에셋 금지).

| Tripo 모델 | 슬롯 → 파일 | 원본 (저장소 밖, 다운로드 없음) | 시각 검수 | 반입 조건 (리토폴로지본) | 게임 자리 · 폴백 |
| --- | --- | --- | --- | --- | --- |
| 고양이 발바닥 디딤돌 | `town_park_paw_stones` → `town_park_paw_stones.glb` (새 소품) | 4,984,440 면 · 버텍스 2,538,156 | 합격 | 삼각형 8,000(쿼드 4,000) · 2 MB · 텍스처 1024 · meshopt | **→ 03:52 리토폴로지본(9,895면) 반입**(위 표). 냥냥 공원 2단계(놀이 5번, 오리배와 함께) 연못 동쪽 가 (-8.2, 15.2). 폴백: 코드 도형 발바닥 돌 4개 |
| 마을 가로수 | `town_street_tree` → `town_street_tree.glb` (모양 교체) | 4,993,102 면 | 합격 | 삼각형 2,000(쿼드 1,000) · 1 MB — 21그루가 한 모델을 같이 쓴다 | 마을 `tree()` 21그루 자리 · 크기(잎 지름 2.1 · 높이 2.6 × s). 폴백: 마을 코드 나무 |
| 빵 가로등 | `town_plaza_bread_lamp` → `town_plaza_bread_lamp.glb` (모양 교체) | 4,875,088 면 | 합격 | 삼각형 2,000(쿼드 1,000) · 1 MB, 빵 모양 갓만 발광 | 광장 분수 둘레 가로등 5개 자리(0.5×0.5 · 2.75). 폴백: 마을 코드 가로등. 문 앞 마당 `front_streetlamp`(합격 메모가 있는 다른 가로등)와 같은 판으로 보지 않는다 |

- 원본을 `check_glb` 에 넣으면 `반입 불가`(30만 면 초과)와 "리토폴로지로 N면(삼각형) 이하 = 쿼드 N/2 이하" 안내가 나온다. 지금 대기 중인 쿼드 10,000(삼각형 약 20,000)으로 받으면 반입은 되지만 예산 경고(디딤돌 2.5배, 가로수 · 빵 가로등 10배)가 남는다 → 위 쿼드 수로 받는다(`check_glb.test` "Tripo 발바닥 디딤돌 · 마을 가로수 · 빵 가로등").
- 리토폴로지 실행 승인 · 크레딧 사용은 사람이 한다. 내보내기 멈춤이 계속되면 리토폴로지본으로 다시 내보낸다(면 수가 줄면 내보내기도 가벼워진다).
- 겹침: 디딤돌은 공통 검사(동선 · 마을 상자 · 이름표 · 소품끼리) 0, 연못 둘레돌과 0.2 이상. 가로수 · 빵 가로등은 마을 코드 도형 자리 · 크기 안에만 놓여 새로 차지하는 땅이 없다(`town_content.test` "Tripo 12-14 03:11", `town_props_test` 여덟째 장면).

### 모양 교체 슬롯 (`TOWN_SHAPES`) — 마을 가로수 · 빵 가로등

마을 화면(`ui/town.js`)이 **같은 코드 도형을 여러 군데 되풀이해 그리는 것**을 GLB 하나로 바꾸는 자리. 구역 단계와 상관없이 늘 보이고, 바닥 교체(건물 하나를 바꿈)와 달리 GLB 하나를 자리마다 복제해 놓는다(도형 · 재질 공유 → 21그루여도 메모리 한 벌). 그래서 한 개 예산이 소품보다 작다.

| 슬롯 → 파일 | 무엇 | 바꾸는 코드 도형 (e8c4f24) | 개수 | 크기 (s = 1) | 삼각형 · 용량 · 프리미티브 |
| --- | --- | --- | ---: | --- | --- |
| `town_street_tree` → `town_street_tree.glb` | 마을 가로수 | `tree(x, z, s)` 줄기 상자 + 공 모양 잎 — 광장 2 · 상점가 2 · 농장 2 · 정류장 2 · 공원 7 · 이웃 마을 6 (둘레 숲 `InstancedMesh` 는 코드 그대로) | 21 | 2.1×2.1 · 2.6 (× s, s 0.75~1.2) | 2,000 · 1 MB · 2 |
| `town_plaza_bread_lamp` → `town_plaza_bread_lamp.glb` | 빵 가로등 | 광장 분수 둘레 가로등: 기둥(높이 2.4) + 불빛 공(y 2.5) — 6개 중 광장 입구 1개는 6.4 수정 1 로 빠짐 | 5 | 0.5×0.5 · 2.75 | 2,000 · 1 MB · 2 |

- 마을 연결: `t.layer.shape(id, x, z, s)` 가 GLB 를 그 자리 · 크기에 맞춘 복제본을 주고, GLB 가 없거나 깨지면 `null` → 마을이 원래 코드 도형을 그린다(`docs/merge-checklist-v07.md` 6.3 열한 · 열두 번째).
- 개수 · 크기는 마을 실물 사본(`tools/fixtures/town_village.json`)의 나무 21그루 · 불빛 공 5개와 맞춘다(`town_content.test`). 마을 브랜치가 나무를 더하거나 옮기면 `count` 와 사본을 같이 고친다.
- 반입: `town_<id>.glb` 로 이름을 바꿔 `check_glb --slot town_<id>` → 눈 검수(소품 검수 7항목) → `town.json` 의 `ready` 에 `street_tree` / `plaza_bread_lamp`.

### 구역 바닥 교체 슬롯 (`TOWN_BASE`)

구역 소품은 단계가 오르면 '더해지는' 것이고, 바닥 교체 슬롯은 마을 화면(`ui/town.js`)이 **이미 코드 도형으로 그리는 건물 · 바닥을 GLB 하나로 바꾸는** 자리다 (`data/town_content.js` `TOWN_BASE`, `game/town_props.js` `buildTownBase`, 마을 연결은 `game/town_layer.js` `createTownLayer`).
GLB 가 없거나 · 깨졌거나 · `town.json` 의 `ready` 에 없으면 마을이 원래 코드 도형(아래 '폴백 도형')을 그대로 그린다. 검사 · 눈 검수는 소품과 같다(위 "소품 검수" 7항목).

| 슬롯 → 파일 (`www/assets/models/`) | 무엇 | 받을 모델 | 자리 (중심 · 바닥 · 높이) | 면수 권장 | 용량 권장 / 상한 | 폴백 도형 (지금 마을 코드) | 보이는 때 |
| --- | --- | --- | --- | ---: | --- | --- | --- |
| `town_farm_wheat` → `town_farm_wheat.glb` | 밀밭 플롯 | `wheat_farm_plot_low.glb` 7.1 MB · 10,322 면 (다운로드됨) | (-27.5, -9.0) · 6.2×7.7 · 0.9 | 12,000 | 2 MB / 10 MB | 밀밭 6줄 | 농장 0단계부터 |
| `town_bakery_building` → `town_bakery_building.glb` | 베이커리 건물 외관 | **반입 완료** (main `e0b3a52` Tripo 2.62 MB · 19,384 면, 위 "반입 완료") | (-9.5, -8.95) · 9.8×7.3 · 6.6 (실제 6.5×6.3 · 6.6) | 20,000 | 3 MB / 10 MB | 벽 · 지붕 · 굴뚝 · 차양 · 문 · 창 · 간판 | 늘 (구역 잠금과 무관) |
| `town_shops_milk_shop` → `town_shops_milk_shop.glb` | 우유 가게 (새 슬롯) | Tripo `village_milk_shop` 원본 154.4 MB · 4,827,736 면 → **리토폴로지 대기** | (25.5, -8.15) · 3.5×4.9 · 5.3 | 12,000 | 2 MB / 10 MB | 상점가 가운데 잡화점 벽 · 지붕 · 차양 · 문 · 간판 (꽃집 · 젤리 가게는 그대로) | 상점가 1단계(손님 150)부터 |
| `town_plaza_fountain` → `town_plaza_fountain.glb` | 마을 분수 → 고양이 발바닥 분수 | **반입 완료** (12-14 04:20 Tripo 858,240 B · 9,157 면, 아래 "Tripo 반입 (12-14 04:20)") | (12.5, -7.5) · 4.8×4.8 · 2.8 (실제 4.8×4.8 · 2.7) | 10,000 | 2 MB / 10 MB | 수반 · 물 · 기둥 · 접시 · 물줄기 (광장 바닥 · 가로등 · 벤치는 그대로) | 광장 1단계(포토카드 2장 · 광장 꽃길)부터 — 그 전엔 코드 분수 |

- 면수 · 용량 권장을 넘으면 `check_glb` 경고, 10 MB · 30만 면을 넘으면 반입 불가. 받은 이름 그대로는 파일명 규칙 위반 → 슬롯 이름으로 바꿔서 넣는다.
- **GLB 일 때 소품 자리(`glbProps`):** 바닥 교체가 GLB 이면 코드 건물 벽에 맞춘 소품이 GLB 를 파고들 수 있다. 그 소품만 자리를 바꾼다 — 지금은 베이커리 건물의 창가 꽃 상자(→ 돌 기단 앞 땅 화단). GLB 가 없으면 원래 자리 그대로.
- **우유 가게:** 상점가 3채(꽃집 · 잡화점 · 젤리) 중 가운데 잡화점 자리를 상점가가 자라면 우유 가게로 바꾼다. 앞은 전구 줄에서 0.05, 양옆 피라미드 지붕(실제 바닥 x 19.89~23.71 · 27.29~31.11)과 0.04 띄운다. 마을이 `useCode('shops_milk_shop')` 일 때만 잡화점을 그리도록 통합 때 한 줄 감싼다(`docs/merge-checklist-v07.md` 6.3).
- 네 자리 모두 손님 · 내 고양이 · 수레 동선(길 차선 · 쉬는 자리)과 겹치지 않는다 (`town_content.test` "동선 겹침 0", 마을 브랜치 e8c4f24 걷기 규칙 사본 `tools/fixtures/town_walk.mjs`).
- 가짜 GLB 는 넣지 않는다. 지금 `town.json` 의 `ready` 중 바닥 교체는 `bakery_building` · `plaza_fountain` 둘 — 베이커리 건물과 고양이 발바닥 분수만 실제 GLB 이고, 밀밭 · 우유 가게 두 자리는 폴백 도형(코드 건물 그대로)이다.
- **언제 바뀌나 (`stage`):** 바닥 교체에도 구역 단계가 붙는다. `-1` 이면 늘(베이커리 건물), 그 밖엔 그 구역이 그 단계에 닿아야 GLB 로 바뀐다 — 분수는 광장 1단계(포토카드 2장), 우유 가게는 상점가 1단계(손님 150). 단계가 오르는 순간 `townChanges` 의 grow 이벤트에 `bases` 로 실린다(마을이 "분수가 바뀌었어요" 같은 연출을 붙일 수 있게).

### 베이커리 건물 외관 (반입 완료) · 고양이 발바닥 분수 (반입 완료)

- **베이커리 건물 외관** `town_bakery_building.glb` (12-14 02:30 반입 · `ready` 에 있음): 앞(+Z)이 문 · 큰길 쪽. 문 가운데가 로컬 x 0 에 오고 정면 벽이 바닥 상자 앞쪽 안에 있어야 한다(마을 좌표 z ≈ -6.2, 문 앞에서 손님이 서는 자리 z -4.4 는 비운다). 벽에 붙는 소품(문 옆 등불 · 창가 꽃 상자 · 지붕 빵 간판)은 코드 건물 정면에 맞춰 놓여 있다 → GLB 정면이 다르면 그 소품의 `at` 을 함께 옮긴다. 간판 글자는 마을이 따로 그리므로 모델에 글자 · 로고가 없어야 한다.
- **고양이 발바닥 분수** `town_plaza_fountain.glb` (12-14 04:20 반입 · `ready` 에 있음): 돌 수반 + 파란 물 + 가운데 작은 점눈 고양이 조각. 광장 바닥판 · 가로등 6개 · 벤치 3개는 마을이 계속 그리므로 모델에 없다. 물은 무광 하늘색 면(투명 · 반사 재질 없음). 코드 분수의 물결 · 물줄기 움직임은 GLB 에는 붙지 않는다(정지 모델) — 그래서 광장이 처음 열릴 땐 움직이는 코드 분수를 두고, 포토카드 2장(광장 1단계)에서 발바닥 분수로 바뀐다. 예전 Drive `village_plaza_fountain` 은 쓰지 않는다.
- **탈락 기준 (눈으로, 하나라도면 넣지 않는다):** 각진 로우폴리 면 · 계단처럼 깨진 곡면 · 얼룩지거나 번진 텍스처 / 간판 고양이 등 동물 장식의 큰 눈알 · 반짝이 눈 / 금속 · 플라스틱 광택 / 파스텔 톤으로 씻긴 색(파스텔은 아이콘에만) / 글자 · 로고. 매끈한 메시 · 매끈한 무광 텍스처여야 한다.
- **넣는 법:** 이름을 슬롯 이름으로 바꾸고 → `npx -y @gltf-transform/cli@4 optimize <받은>.glb town_<슬롯>.glb --texture-size 1024 --compress meshopt` → `node tools/check_glb.mjs town_<슬롯>.glb --slot town_<슬롯>` → `node tools/glb_preview.mjs town_<슬롯>.glb` 로 눈 검수 → `www/assets/models/` 에 복사하고 `town.json` 의 `ready` 에 `bakery_building` / `plaza_fountain` → `node tools/town_props_test.mjs`.

### 구역 바닥 교체 — 밀밭 플롯 (`town_farm_wheat`)

Tripo 밀 농장 플롯 `wheat_farm_plot_low.glb` (7.1 MB · 10,322 면, 다운로드 확인 · 저장소 밖, 2026-12-14 00:05 전달)이 들어갈 자리다.

- **어느 슬롯인가:** 위 27종 소품에는 밀밭이 없다. 농장 소품은 건초 더미 · 허수아비 · 딸기 온실(1~3단계)이고, 밀밭은 농장이 열릴 때(0단계 "밀밭")부터 마을 화면(`ui/town.js`)이 코드 도형 6줄로 그린다. 그래서 소품을 하나 더 얹지 않고 **그 밀밭 6줄을 GLB 하나로 바꾸는 바닥 교체 슬롯**을 따로 둔다 (`data/town_content.js` `TOWN_BASE.farm_wheat`, `game/town_props.js` `buildTownBase`).
- **슬롯 · 파일:** `town_farm_wheat` → `www/assets/models/town_farm_wheat.glb`. 받은 이름 그대로(`wheat_farm_plot_low.glb`)는 `check_glb` 가 파일명 규칙 위반으로 막는다 → 이름을 바꿔서 넣는다 (`check_glb.test` 가 확인).
- **자리:** 중심 (-27.5, -9.0), 바닥 6.2 × 7.7, 높이 0.9 (원래 밀밭 6줄이 차지하던 자리 그대로). GLB 는 이 상자 안에 같은 비율로 줄여 바닥 가운데를 원점에 맞춘다. 허수아비(2단계)는 밭 한가운데에 선다(일부러 겹침). 건초 더미 · 온실과는 안 겹친다 (`town_content.test`).
- **크기 · 면수 상한:**

  | 항목 | 이 슬롯 | 받은 파일 | 판정 |
  | --- | --- | --- | --- |
  | 용량 | 10 MB 이하 = 반입 가능(CI), **2 MB 이하 권장** (넘으면 `check_glb` 경고 — 모바일 에셋 예산) | 7.1 MB | 넣을 수는 있지만 줄여서 넣는다 |
  | 삼각형 | **12,000 이하 권장** (넓은 바닥이라 소품 8,000 대신), 30만 초과 불가 | 10,322 | 통과 |
  | 압축 · 텍스처 | meshopt 만(Draco 불가), 텍스처 1024 | 미확인 | `check_glb` 로 확인 |

  7.1 MB 는 대부분 텍스처다. 면은 그대로 두고 텍스처만 줄여 압축한다:
  ```bash
  npx -y @gltf-transform/cli@4 optimize wheat_farm_plot_low.glb town_farm_wheat.glb --texture-size 1024 --compress meshopt
  node tools/check_glb.mjs town_farm_wheat.glb --slot town_farm_wheat
  ```
- **눈으로:** 위 "소품 검수" 4항목 + 밀 이삭이 위에서 55° 로 봐도 밭으로 보이고, 둘레 흙길 · 울타리가 농장 구역(-31~-17 × -14~-2)을 넘지 않는다. 풍차 · 헛간은 마을 화면에 이미 있으니 플롯에 들어 있으면 쓰지 않는다(밭만 있는 모델이어야 한다).
- **넣는 법:** `www/assets/models/town_farm_wheat.glb` 로 복사 → `town.json` 의 `ready` 에 `"farm_wheat"` 추가 → `node tools/town_props_test.mjs` → 마을에서 농장을 연다.
- **폴백:** 파일이 없거나 깨지거나 `ready` 에 없으면 `buildTownBase` 가 `null` → 마을이 원래 밀밭 6줄(코드 도형)을 그대로 그린다. 깨진 파일은 다른 마을 소품 실패와 함께 경고 한 줄 (`town_props_test` 두 번째 장면).
- 밀밭 GLB 는 저장소에 넣지 않았다(가짜 GLB 금지). 지금 `town.json` 의 `ready` 에 `farm_wheat` 는 없다(`bakery_building` 만 있다).

