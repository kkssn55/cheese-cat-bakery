import test from 'node:test'
import assert from 'node:assert/strict'
import {createLayerRig} from './layer-rig.mjs'
import {createScene} from './scene.mjs'
import {createFeedback} from './feedback.mjs'
import {createActivity} from './activities.mjs'
import {createZones} from './zones.mjs'
import {viewport} from './viewport.mjs'

function sample(part) {
  const rig=createLayerRig()
  rig.stroke(part,-.8)
  rig.update(.12)
  return rig.pose()
}
test('chin and behind-ear preference with soft pressure',()=>{
  const chin=sample('chin'),ear=sample('behindEar')
  assert.ok(chin.mood>sample('head').mood && chin.mood===ear.mood)
  assert.ok(chin.body.sy<1 && chin.body.sx>1 && ear.ears.left<-.15)
  assert.equal(chin.puppet.breathe,0)
})
test('belly paw, retreat, cooldown, return without mood penalty',()=>{
  const r=createLayerRig()
  r.stroke('belly',1);r.update(.11)
  assert.ok(r.pose().paw.reach>.9)
  assert.equal(r.stroke('belly'),false)
  r.update(.45);assert.ok(r.pose().body.x<0)
  r.update(.3);assert.equal(r.pose().action,'return')
  r.update(.5);assert.equal(r.pose().body.x,0)
  assert.equal(r.stroke('chin'),true)
})
test('small eye glint fades under eyelid, options toggle',()=>{
  const r=createLayerRig({dark:true})
  assert.ok(r.pose().eyes.shine<=.19 && r.pose().eyes.contrast>1)
  r.update(2.695);assert.ok(r.pose().eyes.closed>.99)
  r.configure({contrast:false,highlight:false})
  assert.equal(r.pose().eyes.contrast,1)
  assert.equal(r.pose().eyes.shine,0)
})
test('30/60/120 Hz produce equal rig and scene states',()=>{
  const states=[30,60,120].map(hz=>{
    const r=createLayerRig(),s=createScene()
    s.expand('2F');s.setNight(true);s.season('fall')
    for(let i=0;i<hz/2;i++){
      if(i<=hz/5)r.stroke('chin',.8)
      s.update(1/hz);r.update(1/hz)
    }
    const p=r.pose(),f=s.frame()
    return [p.mood,p.body.sy,p.tail,f.expansion.furniture,f.night,f.season.mix]
  })
  // Compare equal event timestamps; last sample of a continuous stroke is at .2s.
  for(const a of states.slice(1))a.forEach((n,i)=>assert.ok(Math.abs(n-states[0][i])<1e-8))
})
test('safe area with asymmetric island, tablet and 16:9',()=>{
  for(const [w,h,l,r] of [[932,430,59,21],[1024,768,0,0],[1280,720,0,0],[896,414,0,48]]){
    const v=viewport(w,h,{left:l,right:r,bottom:19})
    const a=v.project(0,0), b=v.project(1280,720)
    assert.ok(a.x>=l-1e-7&&b.x<=w-r+1e-7&&b.y<=h-19+1e-7)
    assert.ok(Math.abs(v.local(b.x,b.y).x-1280)<1e-6)
    assert.equal(v.local(a.x-1,a.y),null)
  }
  assert.throws(()=>viewport(100,200,{left:101}))
})
test('night and theme reverse continuously',()=>{
  const s=createScene()
  s.setNight(true);s.season('winter');s.update(.3)
  const a=s.frame()
  s.setNight(false);s.season('base')
  assert.ok(Math.abs(s.frame().season.mix+a.season.mix-1)<1e-8)
  assert.equal(s.frame().night,a.night)
  s.update(1);assert.equal(s.frame().night,0)
})
test('floor opens before furnishing and cat, banner expires',()=>{
  const s=createScene()
  s.expand('2F');s.announce('festival');s.update(.5)
  const f=s.frame()
  assert.ok(f.expansion.open>f.expansion.furniture && f.expansion.furniture>0)
  assert.equal(f.expansion.cat,0);assert.equal(f.event.alpha,1)
  s.update(.4);assert.ok(s.frame().expansion.cat>0)
  s.update(3);assert.equal(s.frame().expansion,null);assert.equal(s.frame().event,null)
})
test('one clamped bubble per customer, rating and heart expire',()=>{
  const s=createScene(),p={a:{x:1279,y:5}}
  s.react('a',2);s.react('a',5);s.update(.55)
  const [b,h]=s.frame(p).effects
  assert.ok(b.x<=1204 && b.y>=64 && b.stars===5 && h.type==='heart')
  s.update(2);assert.deepEqual(s.frame(p).effects,[])
})
test('cross-channel budget and toggles under burst load',()=>{
  const s=createScene(),f=createFeedback(),a=createActivity()
  const p={target:{x:100,y:80},oven:{x:50,y:34}}
  for(let i=0;i<500;i++){f.play('ready');a.judge('perfect')}
  const sparks=()=>s.frame(p,f.frame(p),a.frame(p).effects).effects.filter(e=>e.type==='spark')
  assert.equal(sparks().length,48)
  for(const o of [s,f,a])o.configure({lowPower:true})
  assert.equal(sparks().length,12)
  for(const o of [s,f,a])o.configure({reduced:true})
  assert.equal(sparks().length,0)
})
test('reduced mode while transitioning preserves progress and removes travel',()=>{
  const z=createZones(),r=createLayerRig(),s=createScene()
  z.go('bond');z.update(.18);r.stroke('belly');s.expand(2)
  for(const obj of [z,r,s])obj.configure({reduced:true})
  assert.equal(z.frame().layers[1].alpha,.5)
  r.update(.5);s.update(.5)
  assert.ok(r.pose().body.x===0 && r.pose().tail===0)
  assert.equal(s.frame().expansion.catY,0)
})
