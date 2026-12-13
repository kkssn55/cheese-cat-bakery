import test from 'node:test'
import assert from 'node:assert/strict'
import {createFeedback} from './feedback.mjs'
import {createZones} from './zones.mjs'
import {createPetRig} from './pet-rig.mjs'
import {createActivity} from './activities.mjs'
import {createCatMotion} from './cat-motion.mjs'
import {tapPoint} from './tap-feedback.mjs'
const anchors=Object.fromEntries('ingredient oven shelf customer wallet cat touch source target'.split(' ').map((key,i)=>[key,{x:100*i,y:350}]))
test('every transfer follows its source and resolves at the destination',()=>{
  for(const [kind,a,b] of [['select','ingredient','oven'],['display','oven','shelf'],['purchase','shelf','customer'],['gold','customer','wallet'],['growth','wallet','cat'],['bond','touch','cat']]){
    const f=createFeedback(), duration=f.play(kind)
    assert.equal(f.frame(anchors)[0].x,anchors[a].x)
    f.update(.1)
    assert.ok(f.frame(anchors)[0].y<350)
    f.update(duration-.09)
    assert.ok(f.frame(anchors).some(p=>p.type==='pulse'&&p.x===anchors[b].x))
    f.update(2)
    assert.deepEqual(f.frame(anchors),[])
  }
})
test('bake uses external progress and explicit completion',()=>{
  const f=createFeedback()
  f.bake('oven',.4);f.update(10)
  assert.equal(f.frame(anchors)[0].value,.4)
  f.bake('oven',null);f.play('ready')
  assert.equal(f.frame(anchors).filter(p=>p.type==='spark').length,4)
})
test('confirmed sale chains delivery, coins and growth',()=>{
  const f=createFeedback()
  const delay=f.play('purchase')
  f.play('growth',{delay:f.play('gold',{delay})})
  f.update(.22)
  assert.deepEqual(f.frame(anchors).map(x=>x.kind),['purchase'])
  f.update(.3)
  assert.equal(f.frame(anchors).filter(x=>x.kind==='gold').length,3)
  f.update(.5)
  assert.ok(f.frame(anchors).some(x=>x.kind==='growth'))
})
test('hearts accumulate at moving cat and fade together',()=>{
  const f=createFeedback()
  f.play('bond');f.update(.58)
  const s=f.frame({...anchors,cat:{x:700,y:200}}).filter(x=>x.type==='stack')
  assert.deepEqual(s.map(x=>x.x),[683,700,717])
  f.update(.4);assert.equal(f.frame(anchors).length,0)
})
test('bounded effects, missing anchors, reset, invalid dt',()=>{
  const f=createFeedback()
  for(let i=0;i<1000;i++)f.play('gold')
  f.update(NaN);f.update(.2)
  assert.equal(f.frame(anchors).length,32)
  assert.deepEqual(f.frame({}),[])
  f.reset();assert.deepEqual(f.frame(anchors),[])
})
test('reduced motion avoids flight and sparks',()=>{
  const f=createFeedback({reduced:true})
  f.play('gold');f.play('ready');f.update(.03)
  assert.deepEqual(f.frame(anchors).map(x=>x.x),[400,100])
})
test('zone queue keeps latest request and unlocks',()=>{
  const z=createZones()
  z.go('bond');z.update(.18)
  assert.equal(z.frame().layers[1].alpha,.5)
  z.go('bakery');z.go('collection');z.update(1)
  assert.equal(z.frame().active,'collection')
  assert.equal(z.frame().locked,false)
})
test('petting follows touch direction, releases and is frame independent',()=>{
  for(const hz of [30,60,120]){
    const r=createPetRig()
    r.stroke(-2,2)
    for(let i=0;i<hz/10;i++)r.update(1/hz)
    assert.ok(Math.abs(r.pose().headYaw+9*(1-Math.exp(-1.4)))<1e-8)
    r.end();r.update(2);assert.ok(r.pose().eyeClose<.001)
  }
})
test('activity judgments, timeout, reward arrival',()=>{
  const a=createActivity()
  a.judge('hit');a.judge('perfect')
  assert.equal(a.frame(anchors).streak,2)
  a.judge('miss');assert.equal(a.frame(anchors).streak,0)
  a.judge('hit');a.collect('badge');a.update(.9)
  assert.equal(a.frame(anchors).streak,0)
  assert.ok(a.frame(anchors).effects.some(p=>p.kind==='unlock'))
})
test('legacy cat landing and letterbox coordinates',()=>{
  const c=createCatMotion()
  c.bounce();c.update(.23);assert.equal(c.pose().dy,-24)
  c.update(.5);assert.equal(c.pose().dy,0)
  assert.deepEqual(tapPoint({clientX:330,clientY:200},null,{left:10,top:20,width:640,height:360}),{x:640,y:360})
})
