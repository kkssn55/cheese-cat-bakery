import {viewport} from './viewport.mjs'
import {usableModel} from './bond.mjs'

const smooth=t=>t*t*(3-2*t)

// Use a prepared 2.5D shot while loading. Blend the intro first, then composite the bakery.
export function createIntro({model=null,reduced=false,lowPower=false}={}) {
  let slot=usableModel(model)?model:null
  let blend=slot?1:0, exit=0, leaving=false
  function attach(next) {
    if(leaving)return false
    slot=usableModel(next)?next:null
    if(!slot)blend=0
    return !!slot
  }
  function update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return
    if(!usableModel(slot))blend=0
    else if(!leaving)blend=Math.min(1,blend+dt/(reduced||lowPower ? .14:.48))
    if(leaving)exit=Math.min(1,exit+dt/(reduced ? .12:.42))
  }
  function frame(width,height,insets) {
    const view=viewport(width,height,insets)
    const main=smooth(exit)
    const depth=usableModel(slot)?smooth(blend):0
    const fade=1-main
    const scale=reduced||lowPower?1:1+.018*Math.sin(Math.PI*exit)
    return {
      view,scale,scene:depth*fade>0?slot.scene:null,
      weights:{flat:(1-depth)*fade,three:depth*fade,main},
      hud:{skip:{x:1152,y:20,w:104,h:60,alpha:leaving?0:1},
        wallet:{x:24,y:20,w:168,h:56,alpha:main},
        interactive:exit===1},
      done:exit===1
    }
  }
  return {attach,update,frame,
    finish(){leaving=true},
    skip(){leaving=true;exit=1}}
}
