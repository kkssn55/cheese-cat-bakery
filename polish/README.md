# 치즈냥 베이커리 · 앱 연출 연동

가로형 iOS/Android 씬의 표현 계층입니다. 신규 4개 모듈은 DOM, Canvas, 타이머, 네트워크 의존성이 없는 ES 모듈입니다. JS 런타임이 있는 앱에서는 직접 import합니다. Swift, Kotlin, C# 등만 사용하는 앱에서는 JS 브리지 또는 같은 수식의 포팅이 필요합니다. 실제 엔진과 에셋은 아직 저장소에 없습니다.

## 본체와의 경계

- 본체가 확정한 이벤트를 한 번씩 전달합니다. 연출 종료로 판매, 경험치, 호감도, 광고 보상을 지급하지 않습니다. 재접속 시 누적 정산은 대표 연출 한 번으로 요약하세요.
- 시간은 초, 좌표는 안전 영역 안의 1280×720 논리 좌표입니다. 좌상단 원점, 아래쪽이 +y입니다. 2.5D 월드 지점과 3D 고양이 머리 위 지점을 매 프레임 화면에 투영합니다. HUD와 동일한 좌표계를 사용하세요.
- 각 모듈에 update(dt)를 한 프레임에 한 번 호출합니다. 백그라운드 시간은 제외합니다. 복귀 시 fx.reset() 후 실제 오븐 진행률을 복원합니다.

## 핵심 루프

```js
import {createFeedback} from './polish/feedback.mjs'
const fx = createFeedback({reduced:false}) // OS 동작 줄이기 설정 반영

// 아래 함수는 각각 대응하는 본체 이벤트에서 호출
function selected() { fx.play('select', {asset:'flour'}) }
function progress(ratio) { fx.bake('oven', ratio) }
function completed() {
  fx.bake('oven', null)
  fx.play('ready')
}
function stocked() { fx.play('display', {asset:'croissant'}) }
function confirmedSale(didGrow) {
  const delivered = fx.play('purchase', {asset:'croissant'})
  const paid = fx.play('gold', {delay:delivered})
  if (didGrow) fx.play('growth', {delay:paid})
}
function affectionConfirmed() { fx.play('bond') }

function sample(dt, anchors) {
  fx.update(dt)
  return fx.frame(anchors)
}
```

play(kind, {from,to,asset,delay})는 호출 시점부터 마지막 입자 도착까지의 초를 반환합니다. 같은 프레임에 확정된 이벤트만 delay로 잇습니다. 골드 확정이 늦으면 해당 시점에 gold를 별도 호출합니다. from/to는 anchors의 키입니다. 예를 들어 두 번째 오븐은 bake('oven2', ratio), play('ready',{to:'oven2'}), play('display',{from:'oven2'})로 연결합니다.

| kind | 기본 경로 | 표시 |
|---|---|---|
| select | ingredient → oven | 선택 재료가 낮은 포물선으로 이동 |
| ready | oven | 오븐이 한 번 부풀고 빛점 네 개가 퍼짐 |
| display | oven → shelf | 빵이 진열대로 이동 |
| purchase | shelf → customer | 빵이 손님 손으로 이동 |
| gold | customer → wallet | 금화 3개가 65ms 간격으로 도착 |
| growth | wallet → cat | 성장 표식과 고양이 반응. 경험치 출처가 다르면 from 변경 |
| bond | touch → cat | 하트 3개가 머리 위에 쌓인 뒤 함께 사라짐 |

anchors는 예를 들어 {oven:{x:360,y:410},shelf:{x:690,y:390}} 형태입니다. 화면에 없는 지점은 생략합니다. 이동 중 출발 객체가 사라질 경우 마지막 좌표를 유지하세요. touch는 교감이 확정된 위치를 저장합니다. 동시 주문은 고유 키를 사용하세요.

### frame 결과를 앱 렌더러에 연결

매 프레임 반환된 배열만 표시합니다. 이전 프레임에서 사라진 노드는 풀에 반납하세요. 최대 32개 트랙과 오븐 16개를 유지하고 오래된 것부터 교체합니다.

| type | 렌더링 |
|---|---|
| bake | target 오븐 문 아래의 얇은 열기 띠를 value(0~1)만큼 채움. 진행률은 자동 증가하지 않음 |
| sprite | asset 키로 앱 아틀라스에서 스프라이트를 찾아 중심을 x,y에 배치. turn은 금화의 세로축 회전 라디안 |
| pulse | target의 기본 크기에 scale을 곱하고 테두리 강조에 alpha 적용. 같은 대상은 최대 배율만 사용하고 매 프레임 기본값에서 시작 |
| stack | 머리 위 16px 하트. 얼굴을 가리지 않게 cat 앵커를 귀 위로 지정 |
| spark | slot별 작은 빛점. 캐릭터 전체의 노출은 유지 |

노드 키는 type, id, slot 조합입니다. bake는 target을 사용합니다. alpha는 불투명도, scale은 배율이며 생략 시 1입니다. color는 효과용 sRGB 색입니다. null이면 원본 아틀라스 색을 유지합니다. 금화는 진한 황금색, 하트는 체리색, 성장은 녹색입니다. colors.icon은 아이콘 전용입니다. 캐릭터 원화와 배경에 일괄 틴트를 적용하지 않습니다.

## 3존과 고양이

```js
import {createZones} from './polish/zones.mjs'
import {createPetRig} from './polish/pet-rig.mjs'
import {createCatMotion} from './polish/cat-motion.mjs'
const zones = createZones({initial:'bakery', reduced:false})
const rig = createPetRig({reduced:false})
const cat = createCatMotion({height:16})
```

- zones.go('bond') 등으로 준비된 bakery, bond, collection 사이를 전환합니다. zones.frame()의 layers 순서대로 두 씬의 색을 alpha 가중합으로 합성합니다. x는 장면 이동량, entryY는 들어오는 주인공의 추가 이동량입니다. locked 동안 씬 터치를 막고 탭 이동은 마지막 요청만 예약합니다. active가 바뀌면 이전 씬의 임시 효과를 정리합니다. reduced 모드는 140ms 페이드만 사용합니다.
- 메인에서는 cat.pose()의 dy, sx, sy를 발 중앙 기준으로 적용하고 angle 라디안을 꼬리 뿌리에 더합니다. cat.bounce()는 중요한 성장 순간에 한 번만 사용합니다. 동작 줄이기에서는 기본 포즈를 유지합니다.
- 교감에서는 본체가 고양이 충돌 영역 안의 쓰다듬기 이동을 판정합니다. 유효한 이동마다 rig.stroke(좌우 위치 -1~1, 강도 0~1)를 호출하고 손을 떼거나 취소하면 rig.end()를 호출합니다. 단순 터치 유지로 호감도를 올리지 않습니다.
- rig.pose()는 기본 애니메이션에 더할 headYaw, headRoll, chinLift, earRelax, tailCurl 각도(도)와 eyeClose 가중치(0~0.72)를 반환합니다. 양의 yaw는 화면 오른쪽, 양의 chinLift는 위쪽입니다. 본별 로컬 축 부호와 블렌드셰이프 범위를 맞추고 이전 프레임에 누적하지 마세요. 실제 모델의 리깅과 충돌 판정은 앱에서 연결합니다.

## 미니게임과 이벤트

createActivity를 activities.mjs에서 가져와 라운드별로 생성합니다. judge('hit'|'perfect'|'miss', targetKey)는 본체 판정을 표시합니다. 실패 시 화면 흔들림 없이 약하게 강조합니다. frame(anchors)의 effects는 위와 같은 형식입니다. streak와 emphasis는 0.85초 후 초기화되는 시각 효과 전용 값입니다. emphasis는 기존 타깃 테두리 강도에 사용합니다. collect('badge','source','target')는 확정된 이벤트 수집품을 이동시키고 도착하면 해금 효과를 재생합니다. 종료 시 reset()합니다. reduced 옵션을 지원합니다.

## 검증

저장소 루트에서 Node 24로 `node --test polish/polish.test.mjs` 실행. 기존 Canvas 호환 경로는 CANVAS.md에 분리했습니다. 앱 빌드에서는 안전 영역, 실제 본 축, 손가락 가림, 연속 주문 프레임 시간과 동작 줄이기를 별도 확인하세요.
