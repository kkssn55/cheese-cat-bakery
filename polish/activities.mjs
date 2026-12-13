import {createFeedback} from './feedback.mjs'

// Independent transient layer for timed challenges and collection events.
export function createActivity(options={}) {
  const fx=createFeedback(options)
  let streak=0, remaining=0
  function judge(result,target='target') {
    if(!['hit','perfect','miss'].includes(result))throw Error('Invalid judgment')
    streak=result==='miss'?0:streak+1
    remaining=.85
    fx.play(result,{to:target})
  }
  function collect(asset='gold',from='source',to='target') {
    const delay=fx.play('prize',{asset,from,to})
    return fx.play('unlock',{to,delay})
  }
  function update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return
    fx.update(dt)
    remaining=Math.max(0,remaining-dt)
    if(!remaining)streak=0
  }
  return {judge,collect,update,configure:fx.configure,frame(anchors){
    return {effects:fx.frame(anchors),streak,emphasis:Math.min(1,streak/5)*remaining/.85}
  },reset(){fx.reset();streak=remaining=0}}
}
