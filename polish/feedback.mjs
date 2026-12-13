// Presentation only. Dynamic anchors are resolved at sampling time.
export const colors = Object.freeze({
  gold:'#EAA11B', heart:'#D73954', heat:'#D8651D', growth:'#33835E',
  glint:'#FFF1AF', icon:'#F4C6B5'
})
const clamp = x => Math.min(1, Math.max(0,x))
const smooth = t => t*t*(3-2*t)
const point = p => p && Number.isFinite(p.x) && Number.isFinite(p.y)
const routes = {
  select:['ingredient','oven','ingredient',.32,44],
  display:['oven','shelf','bread',.42,64],
  purchase:['shelf','customer','bread',.36,35],
  gold:['customer','wallet','gold',.48,58,3],
  growth:['wallet','cat','growth',.54,48],
  bond:['touch','cat','heart',.4,32,3],
  prize:['source','target','gold',.46,40,3]
}
export function createFeedback({reduced=false,lowPower=false}={}) {
  let tracks = [], ovens = new Map(), serial = 0
  function add(track) {
    if (tracks.length >= (lowPower ? 12 : 32)) tracks.shift()
    tracks.push({...track,id:++serial,age:-track.delay})
  }
  function play(kind,{from,to,asset,delay=0}={}) {
    if (!Number.isFinite(delay) || delay < 0) throw Error('Invalid delay')
    if (['ready','hit','perfect','miss','unlock'].includes(kind)) {
      const at = to ?? (kind==='ready'?'oven':'target')
      const duration = reduced ? .18 : kind==='unlock' ? .64 : .36
      add({kind,from:at,to:at,delay,duration,local:true})
      return delay+duration
    }
    if (!Object.hasOwn(routes,kind)) throw Error('Unknown cue '+kind)
    const [a,b,sprite,seconds,arc,count=1] = routes[kind]
    const duration = reduced ? .12 : seconds
    const n = reduced || lowPower ? 1 : count
    for(let i=0;i<n;i++) {
      add({kind,from:from??a,to:to??b,asset:asset??sprite,
        delay:delay+i*.065,duration,arc:arc+i*14,index:i})
    }
    return delay+duration+(n-1)*.065
  }
  function bake(key,progress) {
    if (progress===null) return ovens.delete(key)
    if (!Number.isFinite(progress)) throw Error('Invalid progress')
    if (!ovens.has(key) && ovens.size>=16) ovens.delete(ovens.keys().next().value)
    ovens.set(key,clamp(progress))
  }
  function update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return
    for(const t of tracks)t.age+=dt
    tracks=tracks.filter(t=>t.age<t.duration+(t.local ? 0 : t.kind==="bond" ? .48-t.index*.065 : .24))
  }
  function frame(anchors) {
    const out=[]
    for(const [key,value] of ovens) {
      const p=anchors[key]
      if(point(p))out.push({type:'bake',target:key,x:p.x,y:p.y,value,
        color:colors.heat,alpha:.5+.5*value})
    }
    for(const t of tracks) {
      if(t.age<0)continue
      const a=anchors[t.from], b=anchors[t.to]
      if(!point(b))continue
      const base={id:t.id,kind:t.kind,target:t.to,x:b.x,y:b.y}
      const u=clamp(t.age/t.duration)
      if(!t.local && u<1) {
        if(!reduced&&!point(a))continue
        const f=reduced?1:smooth(u), h=reduced?0:4*u*(1-u)
        out.push({...base,type:'sprite',asset:t.asset,
          x:reduced?b.x:a.x+(b.x-a.x)*f,
          y:reduced?b.y:a.y+(b.y-a.y)*f-t.arc*h,
          color:colors[t.asset]??null,alpha:Math.min(1,u*7),
          scale:reduced?1:.8+.2*h,turn:t.asset==='gold'?h*2*Math.PI:0})
        continue
      }
      const v=t.local?u:clamp((t.age-t.duration)/.24)
      const wave=Math.sin(Math.PI*v)
      const strong=['perfect','unlock','growth','ready'].includes(t.kind)
      const quiet=t.kind==='miss'
      out.push({...base,type:'pulse',scale:reduced||quiet?1:1+wave*(strong ? .09:.045),
        alpha:(1-v)*(quiet ? .35:1),color:quiet?'#96755D':colors[t.kind]??colors.glint})
      if(t.kind==='bond')out.push({...base,type:'stack',asset:'heart',
        x:b.x+(t.index-1)*17,y:b.y-18,alpha:clamp((.48-t.index*.065-t.age+t.duration)/.16),scale:.65,color:colors.heart})
      if(strong&&!reduced)for(let i=0;i<(lowPower?1:4);i++) {
        const angle=-2.8+i*.82, radius=12+34*(1-(1-v)**2)
        out.push({...base,type:'spark',slot:i,x:b.x+radius*Math.cos(angle),
          y:b.y+radius*Math.sin(angle),alpha:1-v,scale:wave,color:colors.glint})
      }
    }
    return out
  }
  return {play,bake,frame,update,configure(opts){
    lowPower=opts.lowPower??lowPower
    reduced=opts.reduced??reduced
    tracks=tracks.slice(-(lowPower?12:32))
  },reset(){tracks=[];ovens.clear()}}
}
