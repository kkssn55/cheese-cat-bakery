import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createService} from './service.mjs'
import {bindParts,drawParts,slots} from './parts.mjs'
import {createLayerRig} from './layer-rig.mjs'

const order=(id,patience=10)=>({id,want:'baguette',qty:2,x:430,y:360,patience})
const skin=()=>({version:1,size:[80,80],sheets:{s:[80,10]},
  parts:Object.fromEntries(slots.map((key,i)=>[key,{sheet:'s',rect:[10*i,0,10,10],pivot:[.5,1],anchor:[.5,.5]}]))})
const images={s:{width:80,height:10}}
test('slot order, normalized pivots and anchors',()=>{
  const r=bindParts(skin(),images)
  assert.deepEqual(r.layers.map(l=>l.name),slots)
  assert.equal(r.layers[0].px,5)
  assert.equal(r.layers[2].ay,40)
})
test('invalid atlas, incomplete layer, bad dimensions or pivot use only fallback',()=>{
  for(const edit of [s=>delete s.parts.eyeR,s=>s.parts.body.rect[0]=80,
    s=>s.parts.pawR.pivot[0]=-1,s=>s.sheets.s[1]=90]){
    const s=skin()
    edit(s)
    let calls=0
    assert.equal(drawParts(null,bindParts(s,images),{},null,()=>calls++),false)
    assert.equal(calls,1)
  }
})
test('active ear and paw transforms use their pivots',()=>{
  const r=createLayerRig()
  r.stroke('belly',-1);r.update(.11)
  const angles=[],calls=[]
  const ctx={save(){},restore(){},scale(){},translate(){},rotate(x){angles.push(x)},
    drawImage(...args){calls.push(args)}}
  drawParts(ctx,bindParts(skin(),images),{x:0,y:0,w:80,h:80},r.pose())
  assert.equal(calls.length,8)
  assert.ok(angles.at(-1)<-.35)
  assert.deepEqual(calls[0].slice(5),[-5,-10,10,10])
})
test('fixed initial patience, warning, non-repeating completion and cleanup',()=>{
  const s=createService()
  const card=o=>s.frame({orders:[o]}).cards[0]
  assert.equal(card(order(1,16)).ratio,1)
  s.update(.05)
  const c=card(order(1,4))
  assert.equal(c.ratio,.25)
  assert.ok(c.shake!==0&&c.urgent&&c.qty===2)
  s.complete(order(1,4));s.update(.2)
  assert.equal(card(order(1)).check,1)
  s.update(.9)
  assert.deepEqual(s.frame().cards,[])
})
for(const mode of [{},{lowPower:true},{reduced:true},{lowPower:true,reduced:true}]) {
  test('100 customers, overflow, reward priority and readable cards '+JSON.stringify(mode),()=>{
    const s=createService(mode)
    s.update(.06)
    const orders=Array.from({length:100},(_,id)=>order(id,100-id))
    const effects=[...Array(300).fill({type:'spark'}),...Array(4).fill({type:'sprite',kind:'gold'})]
    const {cards,hidden,cap,effects:shown}=s.frame({orders,effects})
    assert.equal(cards.length,6)
    assert.equal(hidden,94)
    assert.equal(cards[0].id,99)
    assert.equal(shown.filter(n=>n.kind==='gold').length,4)
    assert.ok(cards.length+shown.length<=cap)
    if(mode.reduced)assert.ok(shown.every(n=>n.type!=='spark'))
    for(const [i,c] of cards.entries()) {
      assert.ok(c.w===102 && c.h===62 && c.bread==='baguette' && c.qty===2)
      if(mode.lowPower||mode.reduced)assert.equal(c.shake,0)
      for(const b of cards.slice(i+1))assert.ok(Math.abs(b.x-c.x)>=102||Math.abs(b.y-c.y)>=62)
    }
  })
}
test('reserve HUD space and keep corner orders inside the safe frame',()=>{
  const s=createService()
  const f=s.frame({orders:[{...order(2),x:1279,y:0}],reserved:[{x:0,y:0,w:1280,h:74}]})
  assert.ok(f.cards[0].y>=80 && f.cards[0].x+102<=1272)
})
test('oven batch, queue, explicit completion after slot removal and unlock',()=>{
  const s=createService(),slot={breadId:'croissant',count:3,total:8,remain:2}
  const p={x:350,y:292,index:0}
  const frame=o=>s.frame({ovens:[{...p,...o}]}).machines[0]
  const c=frame({slot,queue:[slot,slot]})
  assert.equal(c.progress,.75);assert.equal(c.more,1);assert.equal(c.next,slot.breadId)
  s.ovenReady(0,slot);s.update(.4)
  assert.ok(frame({slot:null}).done)
  s.unlockSecond();s.update(.45)
  assert.ok(frame({index:1}).glow>0)
  s.configure({reduced:true});assert.equal(frame({index:1}).glow,0)
  s.update(2);assert.equal(frame({}),undefined);assert.equal(frame({index:1}),undefined)
})
test('order remains above guest decoration at the same target',()=>{
  const s=createService()
  const f=s.frame({orders:[order(1)],effects:[{type:'bubble',target:1,x:600,y:400}]})
  assert.equal(f.effects.length,0)
})
