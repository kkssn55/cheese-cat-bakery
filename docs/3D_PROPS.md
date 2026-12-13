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

## 교감 화면의 3D 고양이 (`pet_cat`)

교감 화면은 구워서 쓰지 않고 실시간으로 그린다 (`www/js/ui/cat3d.js`). 털색마다 모델 슬롯이 따로 있고(`www/js/data/coats.js`), 교감 화면 오른쪽 "털색" 버튼으로 언제든 바꾼다.

| 털색 | 슬롯(`props.json` 의 키) | 파일 (`www/assets/models/`) | GLB 가 없을 때 |
| --- | --- | --- | --- |
| 치즈 (기본) | `pet_cat` | `pet_cat.glb` | 2.5D 손그림 퍼펫 (`ui/cat25d.js`) |
| 흰색 | `pet_cat_milk` | `pet_cat_milk.glb` | 코드로 만든 3D 고양이 (흰 털) |
| 삼색 | `pet_cat_calico` | `pet_cat_calico.glb` | 코드로 만든 3D 고양이 (흰 털 + 주황 · 고동 얼룩) |
| 검은색 | `pet_cat_choco` | `pet_cat_choco.glb` | 코드로 만든 3D 고양이 (먹색 털 + 호박색 눈동자 둘레) |

- 슬롯에 항목을 넣기 전까지는 폴백만 보인다. 항목이 있는데 파일이 깨졌거나 없으면 콘솔 경고 하나만 남기고 폴백한다 (스모크 테스트가 확인).
- 메인 화면(2.5D 베이커리)의 내 고양이 그림은 아직 치즈 한 종이다. 털색별 2D 그림(아래 Sheet 반입)이 들어오면 함께 바꾼다.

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
5. 원본(대용량 GLB · 작업 파일)은 저장소에 넣지 않는다. 반려된 Tripo 모델은 어떤 슬롯에도 연결하지 않는다.

### 다운로드 에셋 반입 경로 한눈에

| 에셋 | 받은 원본 | 게임이 읽는 최종본 | 검사 | 문서 |
| --- | --- | --- | --- | --- |
| 인트로 GLB | 저장소 밖 (대용량) | `www/assets/models/intro_cat.glb` + `props.json` 의 `intro` | `node tools/check_glb.mjs <파일> --slot intro` | 아래 "인트로 3D 슬롯" |
| 교감 탭 털색 GLB (흰 · 삼색 · 검은) | 저장소 밖 (대용량) | `www/assets/models/pet_cat_{milk,calico,choco}.glb` + `props.json` 슬롯 | `node tools/check_glb.mjs <파일> --slot <슬롯>` | 이 문서 |
| 고양이 분리 파츠 Sheet 13~16 (메인쿤 · 회색 줄무늬 · 치즈 태비 · 샴) | `art/sheets/sheet<번호>_<cat>.png` (+ 같은 이름 `.json`) | `www/assets/img/cats/<cat>/<part>.png` + `parts.json` | `tools/split_parts_sheet.py --list`, `polish/validate_sheets.py --ready polish/sheets/<번호>_<cat>.json` | `art/sheets/README.md`, `polish/README.md` "Sheet 13–16 반입과 검증" (PR #10 · #16 머지 후 `main` 에 생긴다) |
| 3D 소품 (오븐 · 진열대 · 캣타워 …) | 저장소 밖 | `www/assets/models/<id>.glb` + `props.json` | `node tools/check_glb.mjs <파일>` | 이 문서 위쪽 |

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
| 용량 | 10 MB 이하 (CI 제한), 5 MB 이하 권장 | 초과 = 불가 |
| 삼각형 | 5만 이하 권장, 30만 초과 불가 | 초과 = 불가 |
| 파일명 | 슬롯 규칙(`pet_cat_<털색>.glb`, `intro_cat.glb`), 소문자 snake_case | 다르면 불가 |
| 압축 | meshopt 만 (Draco 불가), 텍스처는 GLB 안에 | 다르면 불가 |
| 재질 | metallic 0 (0.5 이상 불가), roughness 0.6 이상 권장, 광택 확장 · 발광 없음 | 금속 = 불가, 나머지 경고 |
| 텍스처 | 한 변 2048 이하 (1024 권장) | 경고 |
| 리깅 | 털색: 머리 · 귀 L/R · 꼬리 본 / 인트로: 클립 하나 | 경고 |

눈으로 (`tools/glb_preview.mjs` 그림을 보고, 하나라도 아니면 넣지 않는다):

- [ ] 작은 점눈 · 작은 동공 (큰 눈알 · 반짝이 눈 금지)
- [ ] 검은 고양이는 털 위에서 동공(눈)이 또렷이 보인다
- [ ] 얼굴에 얼룩 · 번짐 · 텍스처 이음새가 없다 (입 · 코 · 볼 주변)
- [ ] 매끈한 무광 텍스처 (금속 · 플라스틱 광택 · AI 특유의 질감 없음)
- [ ] 머리가 몸보다 큰 아기 비율, 귀 · 꼬리 끝이 뭉개지지 않았다
- [ ] 반려된 Tripo 모델이 아니다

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
