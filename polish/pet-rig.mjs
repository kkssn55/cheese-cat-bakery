// Additive offsets for a 3D animator. Feed local hit position on valid strokes.
export function createPetRig({reduced=false}={}) {
  let side=0, strength=0, hold=0, weight=0, yaw=0
  const clamp=x=>Math.max(-1,Math.min(1,x))
  function stroke(x,pressure=.75) {
    if(!Number.isFinite(x)||!Number.isFinite(pressure))return
    side=clamp(x)
    strength=Math.max(0,clamp(pressure))
    hold=.16
  }
  function update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return
    const contact=Math.min(dt,hold)
    hold-=contact
    const blend=1-Math.exp(-contact*14)
    weight+=(strength-weight)*blend
    yaw+=(side*strength-yaw)*blend
    const release=Math.exp(-(dt-contact)*6)
    weight*=release
    yaw*=release
  }
  function pose() {
    const k=reduced ? .25 : 1
    return {headYaw:9*yaw*k,headRoll:-5*yaw*k,chinLift:6*weight*k,
      earRelax:4*weight*k,eyeClose:.72*weight,tailCurl:11*weight*k}
  }
  return {stroke,update,pose,end(){hold=0}}
}
