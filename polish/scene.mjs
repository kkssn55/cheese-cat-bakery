const clamp=n=>Math.min(1,Math.max(0,n))
const ease=n=>{const t=clamp(n);return t*t*(3-2*t)}
const ramp=(age,start,duration)=>ease((age-start)/duration)
const particle=new Set(['heart','spark','sprite','stack'])

// One instance per scene. Scene owns neither the game clock nor reward state.
export function createScene({reduced=false,lowPower=false,theme='base',night=false}={}) {
  let light=Number(night), target=light, previous=theme, mix=1
  let floor=null,banner=null,guests=[],seq=0
  const limit=()=>reduced?4:lowPower?12:48
  function configure(opts) {
    reduced=opts.reduced??reduced
    lowPower=opts.lowPower??lowPower
    guests=guests.slice(-(lowPower?2:5))
  }
  function react(key,rating=5) {
    if(!Number.isInteger(rating)||rating<1||rating>5)throw RangeError('Rating 1..5')
    guests=guests.filter(g=>g.key!==key)
    guests.push({key,rating,age:0,id:++seq})
    configure({})
  }
  function update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return
    const speed=dt/(reduced ? .2:1.6)
    light+=Math.sign(target-light)*Math.min(speed,Math.abs(target-light))
    mix=clamp(mix+dt/(reduced ? .15:.65))
    if(floor && (floor.age+=dt)>=1.18)floor=null
    if(banner && (banner.age+=dt)>=3.1)banner=null
    for(const g of guests)g.age+=dt
    guests=guests.filter(g=>g.age<1.55)
  }
  function frame(anchors={},feedback=[],activity=[]) {
    let budget=limit()
    const effects=[]
    function push(channel,node) {
      if(particle.has(node.type)) {
        if(!budget || (reduced && node.type==='spark'))return
        budget--
      }
      effects.push({...node,channel})
    }
    // Reserve transport cues ahead of decorative sparks.
    for(const sparks of [false,true]) {
      for(const [channel,list] of [['loop',feedback],['activity',activity]]) {
        for(const n of list)if((n.type==='spark')===sparks)push(channel,n)
      }
    }
    for(const {key,rating,age,id} of guests) {
      const p=anchors[key]
      if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y))continue
      const x=Math.max(76,Math.min(1204,p.x))
      const y=Math.max(64,Math.min(678,p.y<112?p.y+62:p.y-62))
      const alpha=ramp(age,0,.14)*(1-ramp(age,1.18,.37))
      push('guest',{type:'bubble',id,target:key,x,y,alpha,rating,
        stars:reduced?rating:Math.min(rating,Math.floor(age/.095)),
        scale:reduced?1:.91+.09*ramp(age,0,.21)})
      if(!reduced && rating>=4 && age<.85)
        push('guest',{type:'heart',id,x:x+52,y:y-12-32*ease(age/.85),alpha:alpha*(1-ramp(age,.48,.37))})
    }
    let expansion=null
    if(floor) {
      const {key,age}=floor
      const open=ramp(age,0,.55)
      const furniture=ramp(age,.34,.43),cat=ramp(age,.66,.47)
      expansion={key,open:reduced?1:open,alpha:open,furniture,cat,
        furnitureY:reduced?0:16*(1-furniture),catY:reduced?0:21*(1-cat)}
    }
    let event=null
    if(banner) {
      const alpha=ramp(banner.age,0,.28)*(1-ramp(banner.age,2.68,.42))
      event={key:banner.key,x:640,y:54+(reduced?0:12*(1-alpha)),alpha}
    }
    return {night:ease(light),season:{from:previous,to:theme,mix:ease(mix)},
      expansion,event,effects,particleLimit:limit()}
  }
  return {configure,update,react,frame,
    setNight(value){target=value?1:0},
    season(key){
      if(key===theme)return
      if(key===previous){previous=theme;theme=key;mix=1-mix;return}
      previous=mix<.5?previous:theme
      theme=key
      mix=0
    },
    expand(key){floor={key,age:0}},
    announce(key){banner={key,age:0}},
    clear(){guests=[];banner=floor=null}}
}
