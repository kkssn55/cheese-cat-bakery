// Pass a PointerEvent and the canvas, or supply the actual content rectangle.
export function tapPoint(event, canvas, rect = canvas.getBoundingClientRect()) {
  const x = (event.clientX - rect.left) / rect.width
  const y = (event.clientY - rect.top) / rect.height
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? {x: x * 1280, y: y * 720} : null
}

export function createTapFeedback() {
  const rings = []
  const circle = new Path2D()
  circle.arc(0, 0, 1, 0, Math.PI * 2)
  return {
    tap(x, y, target) {
      if (rings.length >= 16) rings.shift()
      rings.push({x, y, target, age: 0})
    },
    scale(target) {
      const r = rings.findLast(item => item.target === target)
      if (!r || r.age >= .24) return 1
      const t = r.age / .24
      return 1 - .12 * Math.sin(2 * Math.PI * t) * (1 - t)
    },
    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return
      for (const r of rings) r.age += dt
      while (rings.length && rings[0].age >= .36) rings.shift()
    },
    draw(ctx) {
      for (const r of rings) {
        const t = r.age / .36
        const radius = 7 + 33 * (2 * t - t * t)
        ctx.save()
        ctx.translate(r.x, r.y)
        ctx.scale(radius, radius)
        ctx.globalAlpha *= (1 - t) ** 2
        ctx.strokeStyle = '#B96727'
        ctx.lineWidth = 5 / radius
        ctx.stroke(circle)
        ctx.strokeStyle = '#fff6da'
        ctx.lineWidth = 3 / radius
        ctx.stroke(circle)
        ctx.restore()
      }
    }
  }
}
