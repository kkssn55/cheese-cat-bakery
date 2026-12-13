// All rectangles are in viewport() logical coordinates. No gameplay mutations.
const clamp=(v,hi=1)=>Math.min(hi,Math.max(0,v))
const overlap=(a,b)=>a.x<b.x+b.w+6 && b.x<a.x+a.w+6 &&
  a.y<b.y+b.h+6 && b.y<a.y+a.h+6
const valid=p=>Number.isFinite(p.x)&&Number.isFinite(p.y)
function place(p,w,h,occupied) {
  for(const lift of [0,1,2,-1,-2,3,-3]) {
    for(const side of [0,-1,1]) {
      const rect={x:8+clamp(p.x-w/2+side*(w+8)-8,1264-w),
        y:8+clamp(p.y-h-20-lift*(h+10)-8,704-h),w,h}
      if(!occupied.some(other=>overlap(rect,other))) {
        occupied.push(rect)
        return rect
      }
    }
  }
  return null
}

export function createService({lowPower=false,reduced=false}={}) {
  let time=0, unlock=-Infinity
  let initial=new Map()
  const completed=new Map(), ready=new Map()
  const remember=(map,key,value)=>{
    if(map.has(key))return
    map.set(key,value)
    if(map.size>16)map.delete(map.keys().next().value)
  }
  function update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return
    time+=dt
    for(const [id,item] of completed)if(time-item.start>=.8)completed.delete(id)
    for(const [id,item] of ready)if(time-item.start>=1.6)ready.delete(id)
  }
  function frame({orders=[],ovens=[],reserved=[],effects=[]}={}) {
    const occupied=[...reserved], cards=[], machines=[]
    const pending=orders.filter(o=>valid(o)&&Number.isFinite(o.patience)&&!completed.has(o.id))
      .sort((a,b)=>a.patience-b.patience)
    initial=new Map(pending.map(o=>[o.id,o.maxPatience??initial.get(o.id)??o.patience]))
    const maxOrders=6
    for(const o of pending) {
      if(cards.length>=maxOrders)break
      const box=place(o,102,62,occupied)
      if(!box)continue
      const ratio=clamp(o.patience/Math.max(.001,initial.get(o.id)))
      const urgent=o.patience<6 || ratio<=.25
      const phase=time%2
      cards.push({...box,id:o.id,tipX:o.x,tipY:o.y,bread:o.want,qty:o.qty??1,
        ratio,urgent,shake:urgent&&!reduced&&!lowPower&&phase<.4?
          2*Math.sin(10*Math.PI*phase)*Math.sin(Math.PI*phase/.4):0})
    }
    const hidden=pending.length-cards.length
    if(hidden && cards.length)cards.at(-1).more=hidden
    for(const o of ovens) {
      if(!valid(o)||machines.length>=3)continue
      const notice=ready.get(o.index), age=time-unlock
      const opening=o.index===1 && age<1.3
      const slot=notice??o.slot
      const queue=o.queue??[]
      if(!slot&&!opening&&!queue.length)continue
      const box=place(o,150,60,occupied)
      if(!box)continue
      machines.push({...box,index:o.index,tipX:o.x,tipY:o.y,
        bread:slot?.breadId,count:slot?.count??1,done:!!notice,opening,
        glow:opening&&!reduced?Math.sin(Math.PI*age/1.3):0,
        progress:notice?1:slot?.total>0?clamp(1-slot.remain/slot.total):0,
        next:queue[0]?.breadId,more:Math.max(0,queue.length-1)})
    }
    for(const [id,o] of completed) {
      if(cards.length>=maxOrders)break
      const box=place(o,102,62,occupied)
      if(box)cards.push({...box,id,tipX:o.x,tipY:o.y,bread:o.want,done:true,
        check:reduced?1:clamp((time-o.start)/.18),alpha:clamp((.8-time+o.start)/.22)})
    }
    const cap=reduced?12:lowPower?16:40
    const budget=cap-cards.length-machines.length
    const rewards=[],decor=[]
    for(const e of effects) {
      if(e.type==='bubble' && (cards.some(c=>c.id===e.target)||
        occupied.some(r=>overlap(r,{x:e.x-72,y:e.y-32,w:144,h:64}))))continue
      if(reduced&&['heart','spark'].includes(e.type))continue
      const list=['spark','heart','bubble'].includes(e.type)?decor:rewards
      if(list.length<budget)list.push(e)
    }
    return {cards,machines,hidden,cap,effects:rewards.concat(decor).slice(0,budget)}
  }
  return {frame,update,
    configure(opts){lowPower=opts.lowPower??lowPower;reduced=opts.reduced??reduced},
    complete(o){if(valid(o))remember(completed,o.id,{...o,start:time})},
    ovenReady(index,slot){ready.delete(index);remember(ready,index,{...slot,start:time})},
    unlockSecond(){unlock=time},
    reset(){initial.clear();completed.clear();ready.clear();unlock=-Infinity}}
}

// Draw after world actors and reward effects. Coordinates refer to the safe frame.
export function drawService(ctx,{cards,machines},images) {
  const ink='#482C20',green='#26744C',red='#AD3325'
  function label(str,x,y,size,color=ink) {
    ctx.fillStyle=color
    ctx.font='bold '+size+'px system-ui, sans-serif'
    ctx.fillText(str,x,y)
  }
  function icon(id,x,y,size) {
    const img=images[id]
    if(!img?.width||!img.height) {label('?',x,y,18);return}
    const k=size/Math.max(img.width,img.height)
    ctx.drawImage(img,x-img.width*k/2,y-img.height*k/2,img.width*k,img.height*k)
  }
  function pill(x,y,w,h,color) {
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.roundRect(x,y,w,h,Math.min(14,h/2,w/2))
    ctx.fill()
  }
  function gauge(x,y,w,value,color) {
    pill(x,y,w,6,'#E4D8C5')
    if(value>0)pill(x,y,w*value,6,color)
  }
  function tick(x,y,t) {
    ctx.strokeStyle=green
    ctx.lineWidth=4
    ctx.beginPath()
    ctx.moveTo(x-9,y)
    const a=clamp(t*3),b=clamp((t-1/3)*1.5)
    ctx.lineTo(x-9+6*a,y+6*a)
    if(b>0)ctx.lineTo(x-3+14*b,y+6-15*b)
    ctx.stroke()
  }
  ctx.save()
  try {
    ctx.lineCap='round'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    const all=[...machines,...cards]
    for(const c of all) {
      ctx.strokeStyle='#79503B'
      ctx.lineWidth=3
      ctx.beginPath()
      ctx.moveTo(c.x+c.w/2,c.y+c.h/2)
      ctx.lineTo(c.tipX,c.tipY)
      ctx.stroke()
      pill(c.tipX-3,c.tipY-3,6,6,'#79503B')
    }
    const alpha=ctx.globalAlpha
    for(const c of all) {
      ctx.globalAlpha=alpha*(c.alpha??1)
      const x=c.x,y=c.y
      pill(x,y,c.w,c.h,c.urgent?'#FFF0DB':'#FFFCF2')
      ctx.strokeStyle=c.urgent?red:c.done?green:c.opening?'#C77811':'#805541'
      ctx.lineWidth=2+3*(c.glow??0)
      ctx.stroke()
      if('index' in c) {
        label(String(c.index+1),x+14,y+23,16)
        if(c.bread)icon(c.bread,x+43,y+23,36)
        if(c.done)tick(x+76,y+24,1)
        else if(c.opening) {
          const cx=x+75,cy=y+(c.next||c.bread?24:32)
          ctx.strokeStyle=green
          ctx.lineWidth=3
          ctx.beginPath()
          ctx.arc(cx+6,cy-6-3*c.glow,6,Math.PI,2*Math.PI)
          ctx.lineTo(cx+12,cy-3)
          ctx.stroke()
          pill(cx-10,cy-5,20,15,green)
          pill(cx-1.5,cy,3,6,'#FFFCF2')
        }
        else if(c.bread)label('×'+c.count,x+77,y+24,17)
        if(c.next) {
          label('›',x+98,y+22,19)
          icon(c.next,x+116,y+22,26)
          if(c.more)label('+'+Math.min(99,c.more),x+136,y+23,11)
        }
        if(c.bread)gauge(x+10,y+45,130,c.progress,c.done?green:'#C77811')
      } else {
        icon(c.bread,x+25+(c.shake??0),y+24,40)
        if(c.done)tick(x+69,y+26,c.check)
        else {
          label('×'+c.qty,x+65,y+25,20)
          if(c.urgent)label('!',x+90,y+24,20,red)
          gauge(x+9,y+48,c.more?54:84,c.ratio,c.urgent?red:green)
          if(c.more)label('+'+Math.min(c.more,99),x+81,y+51,13)
        }
      }
    }
  } finally {ctx.restore()}
}
