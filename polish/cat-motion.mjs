// One instance per cat. All times are in seconds.
export function createCatMotion({phase = 0, height = 24} = {}) {
  let time = 0, age = 1
  function pose() {
    const breath = Math.sin(2.4 * time + phase)
    const flight = Math.min(1, Math.max(0, (age - .07) / .32))
    const lift = 4 * flight * (1 - flight)
    const press = Math.sin(Math.PI * Math.min(1, age / .11))
    const land = Math.sin(Math.PI * Math.min(1, Math.max(0, (age - .35) / .15)))
    const stretch = .018 * breath + .044 * lift - .11 * press - .075 * land
    return {
      dy: lift > 0 ? -height * lift : 0,
      sx: 1 - .65 * stretch, sy: 1 + stretch,
      angle: .24 * Math.sin(3.3 * time + phase) + .12 * lift
    }
  }
  return {
    bounce() { if (age >= .39) age = 0 },
    update(dt) { if (Number.isFinite(dt) && dt > 0) { time += dt; age += dt } },
    pose,
    draw(ctx, x, y, body, tail, rootX = 38, rootY = -30) {
      const p = pose()
      ctx.save()
      try {
        ctx.translate(x, y + p.dy)
        ctx.scale(p.sx, p.sy)
        if (tail) {
          ctx.save()
          try {
            ctx.translate(rootX, rootY)
            ctx.rotate(p.angle)
            tail(ctx)
          } finally { ctx.restore() }
        }
        body(ctx)
      } finally { ctx.restore() }
    }
  }
}
