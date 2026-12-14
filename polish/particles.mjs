export function createParticles({lowPower=false,reduced=false}={}) {
  const limit=()=>reduced?0:lowPower?12:96
  const items = []
  const heart = new Path2D('M0 10 C-22 -4 -7 -15 0 -6 C7 -15 22 -4 0 10Z')
  const coin = new Path2D()
  coin.arc(0, 0, 10, 0, Math.PI * 2)
  const star = new Path2D('M0 -7 L2 -2 6 0 2 2 0 7 -2 2 -6 0 -2 -2Z')
  function emit(gold, x, y, count) {
    const n = Math.min(limit(), Math.floor(count))
    for (let i = 0; i < n; i++) {
      if (items.length >= limit()) items.shift()
      const spread = (i + Math.random()) / n * 2 - 1
      items.push({gold, x, y, age: 0, life: .8 + Math.random() * .32,
        vx: spread * (gold ? 165 : 85), vy: -(gold ? 270 : 105) - Math.random() * 80,
        size: .7 + Math.random() * .6, phase: Math.random() * 6.28})
    }
  }
  return {
    configure(opts) {
      reduced=opts.reduced??reduced
      lowPower=opts.lowPower??lowPower
      if(items.length>limit())items.splice(0,items.length-limit())
    },
    hearts(x, y, n = 5) { emit(false, x, y, n) },
    coins(x, y, n = 8) { emit(true, x, y, n) },
    get count() { return items.length },
    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return
      for (let i = items.length - 1; i >= 0; i--) {
        if ((items[i].age += dt) >= items[i].life) items.splice(i, 1)
      }
    },
    draw(ctx) {
      for (const p of items) {
        const t = p.age, u = t / p.life
        const sway = Math.sin(7 * t + p.phase)
        const s = p.size * Math.min(1, .35 + 9 * t)
        ctx.save()
        ctx.globalAlpha *= Math.min(1, 4 * (1 - u))
        ctx.translate(p.x + p.vx * t + (p.gold ? 0 : 9 * sway),
          p.y + p.vy * t + (p.gold ? 350 : 26) * t * t)
        ctx.rotate(.23 * sway)
        ctx.scale(p.gold ? s * (.2 + .8 * Math.abs(Math.cos(10 * t + p.phase))) : s, s)
        ctx.lineWidth = 2
        ctx.strokeStyle = p.gold ? '#914B17' : '#8F243C'
        ctx.fillStyle = p.gold ? '#EAA11B' : '#D73954'
        ctx.fill(p.gold ? coin : heart)
        ctx.stroke(p.gold ? coin : heart)
        ctx.fillStyle = '#fff6ce'
        if (p.gold) ctx.fill(star)
        else ctx.fillRect(-7, -6, 4, 2.5)
        ctx.restore()
      }
    }
  }
}
