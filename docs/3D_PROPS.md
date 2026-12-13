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

교감 화면은 구워서 쓰지 않고 실시간으로 그린다 (`www/js/ui/cat3d.js`). 기본은 코드로 만든 고양이이고, 매니페스트에 `pet_cat` 을 넣으면 Tripo 리깅 GLB 로 바뀐다.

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
- 권장: 머리가 몸보다 큰 아기 비율, 눈은 크고 낮게, 2만 삼각형 이하, 텍스처 1024.
