import test from 'node:test'
import assert from 'node:assert/strict'
import {createBond} from './bond.mjs'
import {createIntro} from './intro.mjs'
import {bindParts} from './parts.mjs'
import {createFeedback} from './feedback.mjs'

const mock=()=>({scene:{},approved:true,ready:true,applyPose(){}})
test('missing, pending and unapproved models keep a responsive fallback',()=>{
  for(const model of [null,{...mock(),ready:false},{...mock(),approved:false},{scene:{}}]){
    const b=createBond({model})
    b.stroke('chin',.3);b.update(.1)
    assert.equal(b.frame().mode,'2.5d')
    assert.ok(b.frame().pose.eyes.closed>.4)
  }
})
test('3D ear and eyelid channels respond and settle after release',()=>{
  let channels
  const b=createBond({model:{...mock(),applyPose:c=>{channels=c}}})
  b.stroke('behindEar',-.8);b.update(.12)
  assert.equal(b.frame().mode,'3d')
  assert.ok(channels.earFoldL>0 && channels.earFoldR>0)
  assert.ok(channels.blinkL>.3 && channels.blinkR===channels.blinkL)
  b.end();b.update(2)
  assert.ok(b.frame().channels.blinkL<.001)
})
test('debounced heart drives feedback while belly only triggers paw',()=>{
  const events=[],fx=createFeedback()
  const b=createBond({onEvent:e=>{
    events.push(e.type)
    if(e.type==='heart')fx.play('bond',e)
  }})
  b.stroke('chin',0);b.stroke('body',0)
  assert.equal(fx.frame({touch:{x:1,y:1},cat:{x:50,y:50}})[0].asset,'heart')
  b.update(.65);b.stroke('head',0);b.stroke('belly',1)
  assert.deepEqual(events,['heart','heart','paw'])
})
test('late attach, rig failure and detach preserve fallback',()=>{
  const events=[], b=createBond({onEvent:e=>events.push(e.type)})
  b.stroke('head',.2);b.update(.1)
  const mood=b.frame().mood
  b.attach(mock());assert.equal(b.frame().mode,'3d')
  b.attach({...mock(),applyPose(){throw Error('missing bone')}})
  assert.equal(b.frame().mood,mood)
  assert.equal(b.frame().mode,'2.5d')
  assert.deepEqual(events,['heart','rigError'])
  b.attach(mock());b.attach(null)
  assert.equal(b.frame().mode,'2.5d')
})
test('intro crossfade conserves opacity and model loss restores flat shot',()=>{
  const i=createIntro(), model=mock(), f=()=>i.frame(932,430,{left:59,right:21})
  assert.equal(f().weights.flat,1)
  i.attach(model);i.update(.24)
  assert.equal(f().weights.three,.5)
  i.finish();i.update(.21)
  assert.equal(Object.values(f().weights).reduce((a,b)=>a+b),1)
  model.ready=false
  assert.equal(f().weights.flat,.5)
  i.update(.25)
  assert.ok(f().done && f().hud.interactive && !f().scene)
  assert.equal(i.attach(mock()),false)
})
test('minimal HUD respects both landscape insets, skip and reduced motion',()=>{
  const i=createIntro({model:mock(),reduced:true})
  for(const [left,right] of [[59,21],[21,59]]) {
    const {view,hud,scale}=i.frame(932,430,{left,right,bottom:20})
    assert.equal(scale,1)
    for(const r of [hud.skip,hud.wallet]){
      assert.ok(view.project(r.x,r.y).x>=left)
      assert.ok(view.project(r.x+r.w,r.y+r.h).x<=932-right)
    }
  }
  i.skip()
  assert.equal(i.frame(1280,720).weights.main,1)
})
test('placeholder marker blocks binding even if all coordinates are filled',()=>{
  const parts=Object.fromEntries(['body','eyeL','eyeR','pawL','pawR','tail','earL','earR']
    .map(k=>[k,{sheet:'13',rect:[0,0,1,1],pivot:[0,0],anchor:[0,0]}]))
  const doc={version:1,size:[1,1],sheets:{13:[1,1]},parts,placeholder:true}
  const imgs={13:{width:1,height:1}}
  assert.equal(bindParts(doc,imgs),null)
  assert.ok(bindParts({...doc,placeholder:false},imgs))
})
