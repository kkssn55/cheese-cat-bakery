// Times in seconds, rotation in radians, offsets relative to sprite size.
const unit = n => Math.max(0, Math.min(1, n))
const ease = n => { const t = unit(n); return t*t*(3-2*t) }
const wave = n => Math.sin(Math.PI*unit(n)) ** 2
const affinity = {body:.52, head:.72, chin:1, behindEar:1, belly:0}

export function createLayerRig({seed=0, dark=false, contrast=dark, highlight=dark,
  reduced=false, lowPower=false}={}) {
  let time=0, contact=0, press=0, lean=0, side=0, gain=0, mood=0
  let prank=2, direction=1, earAge=1
  function stroke(part, x=0) {
    if (!Object.hasOwn(affinity,part) || !Number.isFinite(x) || prank<1.25) return false
    side=unit((x+1)/2)*2-1
    if(part==='belly') {
      prank=0
      direction=side>0 ? -1 : 1
      contact=0
    } else {
      if(part==='behindEar' && earAge>.55) earAge=0
      gain=affinity[part]
      contact=.18
    }
    return true
  }
  function update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return
    time+=dt
    prank+=dt
    earAge+=dt
    // Integrate held and released intervals separately across frame boundaries.
    const held=Math.min(dt,contact), free=dt-held
    contact-=held
    const blend=1-Math.exp(-17*held), decay=Math.exp(-7*free)
    press=(press+(gain-press)*blend)*decay
    lean=(lean+(side-lean)*blend)*decay
    mood=unit(unit(mood+held*gain*.49)-free*.045)
  }
  function pose() {
    const t=time+Math.abs(seed)
    const motion=reduced?0:1
    const breathe=motion*Math.sin(t*2.1)*.012
    const squash=motion*.058*press
    const blink=wave(((t+1.1)%3.7)/.19)
    const closed=Math.max(blink,.88*press)
    const twitch=motion*.19*Math.max(wave(earAge/.24),wave((t%5.1)/.26))
    const paw=wave(prank/.23)
    const run=motion*(ease((prank-.21)/.32)-ease((prank-.72)/.49))
    const sway=motion*lean*.65
    const tail=motion*(1+.7*press)
    return {
      mood, action:prank<.23?'paw':prank<.72?'retreat':prank<1.21?'return':'idle',
      body:{sx:1-breathe+.68*squash,sy:1+breathe-squash,
        x:run ? direction*run*.23 : 0,y:-.045*motion*wave((prank-.21)/.32),sway},
      ears:{left:-twitch*(side>0 ? .35:1),right:twitch*(side<0 ? .35:1)},
      paw:{reach:paw*motion,side:-direction,opacity:paw},
      tail:Math.sin(t*2.4+1)*.1*tail,
      eyes:{closed,contrast:contrast?1.24:1,shine:highlight ? .17*(1-closed):0},
      puppet:{t,sway,closed,tail,breathe:0,idle:0},
      strips:lowPower?6:12
    }
  }
  return {stroke,update,pose,end(){contact=0},
    configure(opts) {
      reduced=opts.reduced??reduced
      lowPower=opts.lowPower??lowPower
      contrast=opts.contrast??contrast
      highlight=opts.highlight??highlight
    }}
}

// Apply only once to a fresh rigSprite created with eyeShine:false.
// Keep the original iris bounds. The existing eyelids cover these marks.
export function detailEyes(sprite,{contrast=1.24,shine=.17}={}) {
  const ctx=sprite.getContext('2d')
  ctx.save()
  try {
    for(const [x,y,r] of sprite.rig.eyes) {
      const cy=y+sprite.rig.dy
      if(contrast>1) {
        ctx.strokeStyle='rgba(255,208,117,'+unit((contrast-1)*2.5)+')'
        ctx.lineWidth=r*.14
        ctx.beginPath()
        ctx.arc(x,cy,.82*r,.18*Math.PI,.85*Math.PI)
        ctx.stroke()
      }
      if(shine>0) {
        ctx.fillStyle='#FFF9E7'
        ctx.beginPath()
        ctx.arc(x-.27*r,cy-.32*r,r*Math.min(.19,shine),0,2*Math.PI)
        ctx.fill()
      }
    }
  } finally {ctx.restore()}
  return sprite
}

export function drawLayerCat(ctx,drawPuppet,sprite,{x,y,w,h},pose,overlay) {
  const b=pose.body
  ctx.save()
  try {
    ctx.translate(x+w*(.5+b.x),y+h*(1+b.y))
    ctx.scale(b.sx,b.sy)
    drawPuppet(ctx,sprite,-w/2,-h,w,h,pose.puppet)
    overlay?.(ctx,pose,w,h)
  } finally {ctx.restore()}
}
