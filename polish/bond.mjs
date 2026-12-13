import {createPetRig} from './pet-rig.mjs'
import {createLayerRig} from './layer-rig.mjs'

// Supplied by the app after art approval, decoding and bone/morph binding.
// No implicit model discovery or URL loading.
export function usableModel(slot) {
  return slot?.approved === true && slot.ready === true &&
    !!slot.scene && typeof slot.applyPose === 'function'
}

export function createBond({model=null,onEvent=()=>{},...options}={}) {
  const flat=createLayerRig(options)
  const rig=createPetRig(options)
  let active=usableModel(model)?model:null
  let cooldown=0
  function attach(slot) {
    active=usableModel(slot)?slot:null
    return active!==null
  }
  function stroke(part,x,pressure=.75) {
    if(!Number.isFinite(pressure)||pressure<=0||!flat.stroke(part,x))return false
    if(part==='belly') {
      rig.end()
      onEvent({type:'paw',side:x>0?-1:1})
      return true
    }
    rig.stroke(x,Math.min(1,pressure)*(part==='body' ? .65:1))
    if(cooldown<=0) {
      cooldown=options.lowPower ? .9:.6
      onEvent({type:'heart',part,from:'touch',to:'cat'})
    }
    return true
  }
  function update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return
    cooldown=Math.max(0,cooldown-dt)
    rig.update(dt)
    flat.update(dt)
  }
  function frame() {
    const layer=flat.pose()
    if(!usableModel(active))active=null
    if(active) {
      const pose=rig.pose()
      const channels={...pose,earFoldL:pose.earRelax,earFoldR:pose.earRelax,
        blinkL:pose.eyeClose,blinkR:pose.eyeClose,paw:layer.paw,action:layer.action}
      try {
        if(active.applyPose(channels)!==false)
          return {mode:'3d',scene:active.scene,channels,mood:layer.mood}
        active=null
      } catch(error) {
        active=null
        onEvent({type:'rigError',error})
      }
    }
    return {mode:'2.5d',pose:layer,mood:layer.mood}
  }
  return {attach,stroke,frame,update,end(){flat.end();rig.end()}}
}
