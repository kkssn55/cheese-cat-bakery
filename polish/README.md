# 치즈냥 베이커리 · 앱 연출 연동

가로형 iOS/Android Capacitor 앱용 독립 ES 모듈입니다. 현재 main의 www/js/game/puppet.js와 고양이 PNG 4종을 기준으로 검증했습니다. 이 PR은 polish/만 추가합니다. 앱 패키지는 www/만 포함하므로 본체 통합 시 테스트를 제외한 런타임 .mjs를 www/js/polish/에 복사하고 import 경로를 맞추세요. 아래 경로는 호출 파일과 polish/가 같은 디렉터리에 있는 예입니다.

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

## 2.5D 레이어 및 기존 퍼펫 연결

```js
import {createLayerRig,detailEyes,drawLayerCat} from './polish/layer-rig.mjs'
import {RIGS,rigSprite,drawPuppet} from './game/puppet.js'

// 이미지 로드 후 개체별 한 번. image는 원본 PNG, key는 choco 등
function prepare(image,key,options) {
  const rig=createLayerRig({...options,dark:key==='choco'})
  const sprite=rigSprite(image,{...RIGS[key],eyeShine:false})
  detailEyes(sprite,rig.pose().eyes)
  return {rig,sprite}
}
function renderCat(ctx,{rig,sprite},box,dt) {
  rig.update(dt)
  drawLayerCat(ctx,drawPuppet,sprite,box,rig.pose())
}
```

- box는 {x,y,w,h}이며 원본 비율을 유지합니다. 발 중앙을 기준으로 변형합니다. 기존 drawPuppet 호출을 대체하세요. cat-motion이나 cat25d의 press, sway를 같은 개체에 중복 적용하지 마세요. 좌우 이동 여유로 폭의 23%씩 확보합니다.
- 유효한 손가락 이동마다 rig.stroke(part, x)를 보냅니다. x는 고양이 기준 왼쪽 -1부터 오른쪽 1입니다. part는 chin, behindEar, head, body, belly입니다. 종료 시 rig.end(). 턱과 귀 뒤에서 mood가 가장 빨리 오릅니다. belly는 앞발, 물러남, 복귀 순이며 1.25초간 반복 입력을 무시합니다. mood(0~1)는 장면 내 표현용입니다. 교감 중에만 작은 게이지를 표시하세요.
- pose().body.x/y는 폭과 높이에 대한 비율, sx/sy는 배율입니다. ears.left/right와 tail은 뿌리 회전 라디안, eyes.closed는 0~1, paw.side는 좌우 부호, paw.reach/opacity는 0~1입니다. 분리 레이어에서는 꼬리 → 몸 → 귀 → 눈 → 앞발 순으로 그립니다. strips는 사용자 정의 렌더러의 권장 띠 개수입니다. 기존 drawPuppet의 12개 띠는 고정입니다.
- 현재 PNG에는 귀·앞발 분리 레이어가 없습니다. drawLayerCat의 마지막 선택 인수 overlay(ctx,pose,w,h)는 변형 후 발 중앙 원점에서 호출됩니다. 별도 파츠가 준비되면 이 위치에서 귀·앞발을 연결하세요. 3D 교감에는 pet-rig.mjs의 본 오프셋을 별도로 사용합니다.
- 검은 고양이는 원본 눈 안에만 얇은 호박색 호와 작은 반사광을 넣습니다. contrast, highlight는 각각 끌 수 있습니다. detailEyes는 캐시 생성용입니다. 옵션 변경 시 원본에서 새로 만들고 기존 eyeShine을 함께 쓰지 마세요.

## 화면 배치와 장면 합성

```js
import {viewport} from './polish/viewport.mjs'
import {createScene} from './polish/scene.mjs'
const scene=createScene({theme:'base',night:false})
// 화면 크기와 safe-area-inset-*를 같은 단위로 전달합니다.
function layout(width,height,insets) {
  const v=viewport(width,height,insets)
  return v // project(x,y), local(px,py), x, y, scale, background
}
function compose(dt,anchors,fx,activity) {
  // fx, activity는 본체에서 이미 update한 상태
  scene.update(dt)
  return scene.frame(anchors,fx.frame(anchors),activity.frame(anchors).effects)
}
```

배경은 화면 전체에 그리고 가장자리 장식으로 여백을 연장합니다. 전경에는 translate(v.x,v.y) 후 scale(v.scale,v.scale)을 적용합니다. insets는 {left,right,top,bottom}입니다. 터치는 화면 원점 기준으로 v.local에 전달하고 null이면 무시합니다. 안전 여백을 이미 뺀 뷰에는 이중 적용하지 마세요.

| 호출 | frame 결과와 적용 |
|---|---|
| setNight(true/false) | night 0~1로 낮·밤 배경만 혼합합니다. 캐릭터는 원래 색을 유지합니다. |
| season(key) | season.from과 to를 mix로 혼합합니다. 키는 준비된 배경의 ID입니다. |
| expand(floorId) | 새 층을 본체에 먼저 추가합니다. expansion.open만큼 아래에서 위로 마스크를 열고 alpha를 적용합니다. furniture, cat은 각각 불투명도이며 furnitureY, catY는 수직 오프셋입니다. null이면 완전히 표시합니다. |
| react(customerId,1~5) | anchors에 같은 ID로 손님 머리 좌표를 넣습니다. bubble은 144×64 이내로 그리고 stars만큼 별을 채웁니다. 4점 이상은 작은 heart도 표시합니다. |
| announce(eventId) | event의 중심에 최대 560×76 배너 하나를 alpha로 표시합니다. 3.1초 후 null입니다. |

effects는 합성된 단일 목록입니다. 기존 fx와 activity 목록을 다시 그리지 마세요. 노드 키에 channel까지 포함합니다. zones의 장면 변환은 이 합성 결과의 부모에 한 번만 적용합니다. 전환 완료 후 떠난 씬의 scene.clear(), fx.reset(), activity.reset()을 호출합니다.

## 성능 및 검증

- rig, scene, fx, activity, zones에 configure({reduced,lowPower})로 옵션을 전달합니다. 합성 프레임의 sprite/stack/spark/heart 총 상한은 기본 48, 저사양 12, 동작 줄이기 4입니다. 저사양은 손님 2명, 채널당 트랙 12개로 제한합니다. 동작 줄이기는 이동 대신 페이드 위주로 표시합니다. Canvas 호환용 createParticles는 별도 상한 96/12/0이며 합성 경로와 동시에 쓰지 않습니다.
- Node 24와 Playwright Chromium 설치 후 루트에서 `node --test polish/*.test.mjs`, `npm test`, `python3 docs/scripts/verify-mobile-setup.py`를 실행하세요. 첫 명령에는 main의 실제 퍼펫과 PNG 4종을 불러오는 픽셀 검사도 포함됩니다.
- 30/60/120Hz 검사는 동일한 입력 시각에서 모션 수치가 일치하는지 확인합니다. 기기별 GPU 시간, 노치 실측 및 실제 3D 본 축 검증은 앱 연결 후 수행합니다. 기존 Canvas 경로는 CANVAS.md에 있습니다.

## 분리 시트 연결 규격 v1

parts.mjs의 slots 배열 순서가 그리기 순서입니다. 좌우는 화면 기준입니다. 한 캐릭터의 8개 레이어를 같은 픽셀 밀도, 같은 기본 자세의 투명 PNG로 준비합니다. 몸에는 움직이는 파츠를 굽지 않고 파츠 아래의 털을 이어 그립니다. 귀와 꼬리는 몸 쪽 뿌리에 겹침 여유를 둡니다.

| 슬롯 | anchor가 가리키는 위치 | 잘라낸 이미지의 pivot 권장 시작값 |
|---|---|---|
| tail | 꼬리가 엉덩이와 만나는 점 | [0.15,0.85] |
| body | 두 발 사이 바닥 | [0.5,1] |
| earL, earR | 각 귀 밑동 중앙 | [0.5,0.9] |
| eyeL, eyeR | 각 눈동자 중앙 | [0.5,0.5] |
| pawL, pawR | 각 앞발의 손목 | [0.5,0.18] |

- version은 1입니다. size는 트리밍 전 캐릭터의 [폭,높이]입니다. sheets는 시트 ID별 [원본 폭,원본 높이]입니다. 한 스킨에서 여러 시트를 참조해도 됩니다.
- parts의 각 슬롯은 {sheet,rect,anchor,pivot}입니다. rect는 시트 좌상단 기준 [x,y,폭,높이] 정수 픽셀입니다. anchor는 캐릭터 전체 좌상단 기준, pivot은 잘라낸 파츠 좌상단 기준입니다. 둘 다 우하단이 [1,1]인 비율 좌표입니다. 기본 자세에서 파츠 좌상단은 anchor × size에서 pivot × 파츠 크기를 뺀 값입니다.
- 가상 예시(placeholder)로 전체 400×400에서 몸 이미지 200×260을 (100,120)에 놓으면 anchor [0.5,0.95], pivot [0.5,1]입니다. 이 예시는 시트 실측값이 아닙니다. 실제 반입 후 원본의 정렬점을 사용하세요.
- 이미지 디코딩 후 한 번 bindParts를 호출합니다. 누락된 슬롯, 잘못된 좌표, 해상도 불일치가 있으면 null을 반환합니다. 완성된 PNG 위에 분리 파츠가 중복으로 그려지지 않도록 스킨 전체를 폴백합니다. 시트 로드 후 다시 바인딩하세요.

```js
import {bindParts,drawParts} from './polish/parts.mjs'
const skin = bindParts(manifest, decodedImages) // 시트 ID로 조회하는 객체
function paint(ctx,box,rig,sprite) {
  drawParts(ctx,skin,box,rig.pose(),(c,b,p) => drawLayerCat(c,drawPuppet,sprite,b,p))
}
```

## 주문과 오븐 연동

주문은 PR #12의 drawCustomer가 반환한 머리 높이 top을 사용합니다. 기존 주문 카드 그리기만 대체하고 계산·결제 진행 표시는 기존 경로를 유지하세요. id는 주문 생애 동안 고정합니다. 고유 번호가 없으면 자체 객체 c를 Map 키로 사용할 수 있습니다.

```js
import {createService,drawService} from './polish/service.mjs'
const service = createService({lowPower:false,reduced:false})
function orderOf(c,top) {
  return {id:c,x:c.x,y:top,want:c.want,qty:c.qty,patience:c.patience}
}
function serviceFrame(dt, list, slots, points, queues, composed, reserved) {
  service.update(dt)
  const orders = list.filter(([c]) => c.state==='toShelf' ||
    (c.state==='browse' && !c.has)).map(([c,top])=>orderOf(c,top))
  const ovens = points.map(({x,y},index)=>({
    index,x,y,slot:slots[index],queue:queues?.[index]??[]
  }))
  return service.frame({orders,ovens,reserved,effects:composed.effects})
}
// 주문 충족 직전의 좌표로 한 번 호출
// service.complete(orderOf(c,top))
// 오븐 슬롯 제거 시 완료 레코드로 한 번 호출
// service.ovenReady(done.i,done)
// 실제 두 번째 오븐 해금 시 한 번 호출
// service.unlockSecond()
```

- 서비스 입력은 viewport의 1280×720 논리 좌표입니다. reserved는 HUD·이벤트 배너 등 피할 사각형 {x,y,w,h} 목록입니다. 반환된 effects만 먼저 그린 뒤 drawService(ctx,frame,img)로 카드를 마지막에 그립니다. img는 breadId별 디코딩된 이미지입니다. 이전 scene.frame 결과를 다시 그리지 마세요.
- patience는 남은 초입니다. 최초 관측값을 분모로 사용하며 중간 복귀에는 maxPatience를 명시하세요. 6초 미만이거나 25% 이하이면 주황빛 배경, 붉은 막대, 느낌표를 표시합니다. 아이콘만 약하게 흔들고 수량과 막대는 고정합니다. 완료 체크는 0.8초간 유지합니다.
- slot은 {breadId,count,remain,total} 또는 null입니다. queue는 실제 대기 순서의 {breadId} 배열입니다. 첫 대기 빵과 추가 건수를 표시합니다. 큐가 없으면 빈 배열로 두세요. 완료는 1.6초, 두 번째 오븐 해금은 1.3초간 표시합니다. 생산·재고·해금 처리는 본체에 남습니다.
- 동시 주문은 남은 초가 짧은 순으로 최대 6개입니다. 빈자리가 없으면 hidden에 미표시 건수를 반환하고 마지막 표시 카드에 +N을 붙입니다. 오븐은 최대 3개입니다. 남은 자리에 완료 체크, 보상, 장식 순으로 배치합니다. 주문과 같은 대상의 반응 말풍선은 생략합니다.
- 카드·오븐·효과 합계 상한은 기본 40개, 저사양 16개, 동작 줄이기 12개입니다. 이전 단계의 scene 파티클 제한도 적용됩니다. service.configure({lowPower,reduced})로 바꾸며 두 모드 모두 주문 크기와 색 대비를 유지합니다. 씬을 떠날 때 service.reset()을 호출하세요.

## Sheet 13–16 반입과 검증

sheets/skin.schema.json은 JSON Schema 2020-12 형식입니다. 아래 등록 파일은 품종별 단일 시트용이며 공통 bindParts의 다중 시트 지원은 유지합니다.

| 시트 | 파일 | 반입 전 상태 |
|---|---|---|
| 13 메인쿤 | 13_maine_coon.json | 실측 대기 |
| 14 회색 줄무늬 | 14_gray_tabby.json | 실측 대기 |
| 15 치즈 태비 | 15_cheese_tabby.json | 실측 대기 |
| 16 샴 | 16_siamese.json | 생성 및 반입 대기 |

1. 시트 원본을 디코딩하고 size, sheets의 해당 ID, 8개 슬롯의 rect·pivot·anchor에 위 규격의 실측값을 채웁니다. null은 미측정 placeholder입니다. 테스트에 쓰는 가상 격자 값은 등록에 사용하지 마세요.
2. 모든 값이 준비되면 placeholder를 false로 바꿉니다. 원본 도착 순서대로 해당 파일만 검사할 수 있습니다. Python 3 환경에 jsonschema 4.18 이상이 필요합니다.

```sh
python3 -m pip install 'jsonschema>=4.18,<5'
python3 polish/validate_sheets.py
python3 -B polish/test_sheets.py
# 해당 품종을 실제 등록할 때만 실행
python3 polish/validate_sheets.py --ready polish/sheets/13_maine_coon.json
```

3. 기본 검사는 미완성 상태를 PLACEHOLDER로 표시합니다. --ready는 미완성이면 종료 코드 1을 냅니다. 등록 검사는 파일명, 품종, 슬롯, 수치 범위와 선언한 시트 경계를 검사합니다. 실제 해상도 비교는 bindParts(doc,{'13':decodedImage})에서 수행합니다. null이면 기존 퍼펫으로 그립니다. 시트 16 대기 중에도 다른 품종을 독립적으로 적용할 수 있습니다.

## 교감 탭 모델 슬롯

bond.mjs의 createBond는 2.5D 상태와 3D 오프셋을 함께 갱신합니다. 본체가 모델 승인, 디코딩 및 본 매핑을 끝낸 뒤에만 {approved:true,ready:true,scene,applyPose}를 attach에 전달합니다. 모델 경로나 기본 GLB는 등록하지 않습니다. 거절된 모델을 연결하지 마세요.

```js
import {createBond} from './polish/bond.mjs'
const bond=createBond({onEvent(e){
  if(e.type==='heart') fx.play('bond',{from:e.from,to:e.to})
  if(e.type==='rigError') console.warn(e.error)
}})
// 로드 성공 시 bond.attach(slot), 해제 시 bond.attach(null)
// 유효한 쓰다듬기 이동마다 bond.stroke('behindEar',x,pressure)
// 종료·취소 시 bond.end()
function sampleBond(dt) {
  bond.update(dt)
  return bond.frame()
}
```

- x는 좌우 -1~1, pressure는 0~1입니다. 부위 이름은 layer-rig와 같습니다. heart는 touch → cat 연출용이며 기본 0.6초, 저사양 0.9초 간격입니다. 기존 affectionConfirmed 연출과 중복 호출하지 마세요. 보상 판정과 분리합니다. belly는 paw 이벤트만 보냅니다.
- 프레임당 한 번 frame()을 호출합니다. 3d이면 applyPose(channels)가 먼저 실행됩니다. earFoldL/R은 귀가 눕는 방향의 각도(도), blinkL/R은 눈 감김 가중치입니다. earRelax와 eyeClose는 각각 동일 신호의 공통값이므로 중복 적용하지 않습니다. 모델의 로컬 축과 좌우 부호를 매핑하고 기본 포즈 기준으로 덮어씁니다. 매 프레임 누적하지 마세요.
- 모델이 없거나 ready가 풀리면 2.5d로 그립니다. applyPose가 false를 반환하거나 예외를 던지면 슬롯을 해제합니다. 반환된 pose를 drawParts에 전달하세요. 다시 연결할 때는 attach를 호출합니다.

## 인트로와 최소 HUD

intro.mjs의 createIntro({model,reduced,lowPower})는 모델 슬롯 규격을 공유합니다. 준비된 3D 모델이 있으면 그 장면부터 시작합니다. 없으면 2.5D로 즉시 시작하고 attach(slot) 후 0.48초 동안 혼합합니다. 본체가 메인 장면을 준비한 뒤 finish()를 호출하면 0.42초에 걸쳐 전환합니다. skip()은 즉시 완료합니다. 종료 중 늦게 도착한 모델은 무시합니다.

- update(dt) 후 frame(width,height,insets)를 호출합니다. weights.flat, three, main의 가중합으로 장면을 합성합니다. 0인 레이어는 생략합니다. scale은 배경 카메라에만 적용하고 저사양과 동작 줄이기에서는 1을 유지합니다.
- view.background는 전체 화면에 채웁니다. 얼굴·귀·앞발과 터치 영역은 view의 안전 프레임 안에 둡니다. hud.skip은 인트로 오른쪽 위, hud.wallet은 메인 왼쪽 위입니다. alpha가 0인 버튼의 터치를 끄고 메인 입력은 hud.interactive부터 받습니다. skip은 전환 시작 전만 허용합니다. 논리 좌표 변환에는 view.local을 씁니다.
- 인트로 중에는 건너뛰기만 표시합니다. 메인에서는 잔액과 현재 필요한 조작만 보여 주고 service.frame의 reserved에 잔액 영역을 전달합니다. 아이콘에만 파스텔을 허용합니다. 캐릭터 고유색과 작은 눈동자 대비를 유지하며 전체 화면 틴트, 금속성 반사, 상시 점멸은 피합니다.
