# 치즈냥 베이커리 Canvas 2D 효과

브라우저 ES 모듈입니다. 기존 씬 초기화 시 한 번 생성하세요. 이벤트 등록, 보상 지급, 화면 지우기, 프레임 예약은 본체가 담당합니다.

```js
import {createCatMotion} from './polish/cat-motion.mjs'
import {createParticles} from './polish/particles.mjs'
import {createTapFeedback, tapPoint} from './polish/tap-feedback.mjs'

const cat = createCatMotion({height: 24, phase: 0})
const fx = createParticles()
const ui = createTapFeedback()

// 기존 탭 판정 후 호출. target은 본체에서 판정한 고유 ID
function onTap(event, canvas, target) {
  const p = tapPoint(event, canvas)
  if (!p) return
  ui.tap(p.x, p.y, target)
  if (target === 'cat') {
    cat.bounce()
    fx.hearts(p.x, p.y)
  }
}

// 실제 판매 성공 시 호출
function onSale(x, y) {
  fx.coins(x, y, 8)
}

// 기존 루프에서 프레임마다 한 번 호출. deltaMs는 경과 밀리초
function updateEffects(deltaMs) {
  const dt = deltaMs / 1000
  cat.update(dt)
  fx.update(dt)
  ui.update(dt)
}

// 이미지 크기와 꼬리 부착점은 예시
function drawEffects(ctx, bodyImage, tailImage, drawButton) {
  cat.draw(ctx, 640, 520,
    c => c.drawImage(bodyImage, -80, -160, 160, 160),
    c => c.drawImage(tailImage, -10, -76, 64, 86),
    52, -36)
  fx.draw(ctx)
  ctx.save()
  ctx.translate(1100, 630)
  const s = ui.scale('sell')
  ctx.scale(s, s)
  drawButton(ctx) // 중심이 (0, 0)인 판매 버튼
  ctx.restore()
  ui.draw(ctx)
}
```

- 좌표는 1280×720 기준입니다. 본체에서 이미 좌표를 변환했다면 ui.tap에 그대로 전달하세요. 캔버스 내부에 여백이 있으면 tapPoint의 세 번째 인수로 실제 씬 영역의 CSS 픽셀 기준 {left, top, width, height}를 전달하세요.
- 몸통 원점은 발 중앙이고 꼬리 원점은 뿌리입니다. 꼬리는 몸통 뒤에 그립니다. 통합 이미지라면 네 번째 인수인 몸통 함수까지만 전달하세요. 독립적인 꼬리 회전에는 분리된 이미지 또는 그리기 함수가 필요합니다.
- 여러 고양이는 각각 인스턴스를 만들고 phase를 라디안 단위로 달리하세요. 점프 중 재입력은 착지까지 무시하며 탭과 하트는 계속 표시됩니다.
- 파티클은 최대 96개, 탭 링은 16개입니다. 초과하면 가장 오래된 효과부터 교체합니다. 씬 종료 시 인스턴스 참조를 해제하세요.
