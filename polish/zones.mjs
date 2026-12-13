const zones=['bakery','bond','collection']
export function createZones({initial='bakery',reduced=false}={}) {
  if(!zones.includes(initial))throw Error('Invalid initial zone')
  let active=initial, next=initial, elapsed=0, queued=null
  function go(zone) {
    if(!zones.includes(zone))throw Error('Invalid zone')
    if(active!==next) queued=zone===next?null:zone
    else if(zone!==active){next=zone;elapsed=0}
  }
  let duration=reduced ? .14 : .36
  function update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return
    while(active!==next && dt>=duration-elapsed) {
      dt-=duration-elapsed
      active=next
      elapsed=0
      if(queued){go(queued);queued=null}
    }
    if(active!==next)elapsed+=dt
  }
  function frame() {
    if(active===next)return {active,locked:false,layers:[{zone:active,alpha:1,x:0,entryY:0}]}
    const u=elapsed/duration, t=u*u*(3-2*u)
    const dx=reduced?0:Math.sign(zones.indexOf(next)-zones.indexOf(active))*32
    return {active,locked:true,layers:[
      {zone:active,alpha:1-t,x:-dx*t,entryY:0},
      {zone:next,alpha:t,x:dx*(1-t),entryY:reduced?0:16*(1-t)**2}
    ]}
  }
  return {go,update,frame,configure(opts){
    const progress=elapsed/duration
    reduced=opts.reduced??reduced
    duration=reduced ? .14 : .36
    elapsed=progress*duration
  }}
}
