// Design tests only. Inputs for permissions, clocks, rates and graph aggregates are server-owned.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const p=JSON.parse(readFileSync(new URL('policy.json',import.meta.url)))
const v=p.visit,r=p.risk
const day=t=>Math.floor((t+9*3600)/86400)
const eligible=u=>u?.age==='adult' && u.enabled===true && p.providers.includes(u.provider)
const available=(a,b,c)=>eligible(a)&&eligible(b)&&a.id!==b.id&&b.share===true&&
  c.status==='approved'&&c.owner===b.id&&c.rev===b.current&&
  !a.blocks.has(b.id)&&!b.blocks.has(a.id)&&!a.hidden.has(c.id)
function project(a,b,c){
  if(!available(a,b,c))return null
  const card={}
  for(const [key,allowed] of Object.entries(p.catalogFixture)){
    if(!allowed.includes(c[key]))return null
    card[key]=c[key]
  }
  return card
}
function submit(input){
  return Object.keys(input).length===Object.keys(p.catalogFixture).length&&
    Object.entries(p.catalogFixture).every(([field,allowed])=>Object.hasOwn(input,field)&&allowed.includes(input[field]))
}
function risk(s={}){
  const flags=[
    s.accounts>=r.newAccounts24h&&s.targets>=r.sharedTargets,
    s.reciprocalDays>=r.reciprocalDays7&&s.share>=r.pairShare,
    s.regularDays>=r.regularDays7
  ].filter(Boolean).length
  if(s.invalid>=r.invalidTickets10m||flags>=2)return 'hold'
  return flags?'observe':'ok'
}
function fixture(){
  const user=id=>({id,age:'adult',provider:'apple.com',enabled:true,share:true,current:1,blocks:new Set(),hidden:new Set()})
  const a=user('A'), b=user('B')
  const card=owner=>({owner,id:'card-'+owner,rev:1,status:'approved',alias:'졸린모찌',
    caption:'fresh',theme:'default',coat:'cheese',layout:'garden'})
  return {a,b,c:card('B'),user,card}
}
// One visitor's ledger. Only authenticated server code can create or resolve tickets.
function ledger(a){
  const receipts=new Map(), days=new Map()
  let last=-Infinity,active=null
  function start(id,b,c,t){
    if(active||receipts.has(id)||!project(a,b,c))return false
    active={id,target:b.id,card:c.id,rev:c.rev,t}
    return true
  }
  function end(id,b,c,t,{ageDays=1,foreground=15,main=90000,tick=60,signals={},proof=true}={}){
    if(receipts.has(id))return ['replay',0]
    const x=active
    if(!x||id!==x.id)return ['invalid',0]
    active=null
    const d=day(t),rec=days.get(d)??{targets:new Set(),gold:0}
    const finish=(status,amount=0)=>{
      receipts.set(id,{status,amount,d,b,c,rev:x.rev,t})
      return [status,status==='paid'?amount:0]
    }
    if(!proof||x.target!==b.id||x.card!==c.id||x.rev!==c.rev||!project(a,b,c)||
       !Number.isSafeInteger(t)||t-x.t<v.dwell||t-x.t>v.ttl||foreground<v.dwell||
       !Number.isFinite(foreground)||foreground>t-x.t||day(x.t)!==d||!Number.isSafeInteger(ageDays)||ageDays<v.dayStart||
       !Number.isSafeInteger(main)||main<0||!Number.isFinite(tick)||tick<0)return finish('deny')
    if(rec.targets.has(b.id)||rec.targets.size>=v.targets||t-last<v.gap)return finish('limit')
    const amount=Math.min(v.maxGold,Math.floor(tick*v.seconds/8),Math.floor(main*v.capBps/10000)-rec.gold)
    if(amount<=0)return finish('empty')
    rec.targets.add(b.id)
    rec.gold+=amount
    last=t
    days.set(d,rec)
    return finish(risk(signals)==='hold'?'hold':'paid',amount)
  }
  function resolve(id,approved,now){
    const x=receipts.get(id)
    if(x?.status!=='hold')return 0
    if(!Number.isSafeInteger(now)||now<x.t)return 0
    approved=approved&&now-x.t<r.holdHours*3600&&x.c.rev===x.rev&&!!project(a,x.b,x.c)
    x.status=approved?'paid':'denied'
    return approved?x.amount:0
  }
  return {start,end,resolve}
}
function visit(l,u,k,t,opts={},duration=15){
  const {user,card}=fixture(),b=user(u),c=card(u)
  assert.ok(l.start(k,b,c,t))
  return l.end(k,b,c,t+duration,opts)
}
const fresh=()=>ledger(fixture().a)
test('public projection strips save, identity, location, provider and moderation fields',()=>{
  const {a,b,c}=fixture()
  const dto=project(a,b,{...c,uid:'private',save:{},lat:0,photo:'raw',provider:'apple.com',report:1})
  assert.deepEqual(Object.keys(dto),Object.keys(p.catalogFixture))
  assert.ok(submit(dto))
})
test('deny arbitrary contact, mixed scripts, hidden characters, images, location and extra keys',()=>{
  const {a,b,c}=fixture(),dto=project(a,b,c)
  for(const value of ['학교 앞','연락해','１２３','a@b','졸린\u200b모찌','https://invalid.example','data:',null,{}])
    assert.ok(!submit({...dto,alias:value}))
  for(const key of ['photo','msg','uid','gps','link','EXIF','role'])assert.ok(!submit({...dto,[key]:1}))
})
test('minor, unknown age, anonymous and opted-out account have no public surface',()=>{
  for(const fields of [{age:'minor'},{age:undefined},{provider:'anonymous'},{enabled:false}]){
    const {a,b,c}=fixture()
    assert.equal(project({...a,...fields},b,c),null)
    assert.equal(project(a,{...b,...fields},c),null)
  }
  const {a,b,c}=fixture()
  assert.equal(project(a,{...b,share:false},c),null)
  assert.equal(project(b,b,c),null)
})
test('revision, quarantine, hide and bidirectional block override stale reads',()=>{
  const {a,b,c,card}=fixture()
  for(const status of ['pending','quarantined','deleted'])assert.equal(project(a,b,{...c,status}),null)
  assert.equal(project(a,b,{...c,rev:0}),null)
  a.hidden.add(c.id)
  assert.equal(project(a,b,c),null)
  assert.ok(project(b,a,card(a.id)))
  a.blocks.add(b.id)
  a.hidden.clear()
  assert.equal(project(a,b,c),null)
  assert.equal(project(b,a,card(a.id)),null)
})
test('recheck at claim after block, revocation or change',()=>{
  for(const mutate of [(a,b)=>b.blocks.add(a.id),(a,b)=>b.share=false,(a,b)=>b.current++,(a,b)=>a.age='unknown']){
    const {a,b,c}=fixture(),l=ledger(a)
    assert.ok(l.start(1,b,c,0))
    mutate(a,b)
    assert.deepEqual(l.end(1,b,c,15),['deny',0])
  }
})
test('self, second live ticket, forged receipt and replay',()=>{
  const {a,b,c,card}=fixture(),l=ledger(a)
  assert.ok(!l.start(1,a,card('A'),0))
  assert.ok(l.start(1,b,c,0))
  assert.ok(!l.start(2,b,c,0))
  assert.deepEqual(l.end(2,b,c,15),['invalid',0])
  assert.deepEqual(l.end(1,b,c,15),['paid',300])
  assert.deepEqual(l.end(1,b,c,15),['replay',0])
})
test('15 s active, max 300 s, server proof and D1',()=>{
  for(const opts of [{ageDays:0},{foreground:14},{proof:false},{tick:NaN},{main:-1}])
    assert.deepEqual(visit(fresh(),'B',1,0,opts),['deny',0])
  for(const duration of [14,301])assert.deepEqual(visit(fresh(),'B',1,0,{},duration),['deny',0])
  assert.deepEqual(visit(fresh(),'B',1,0,{},300),['paid',300])
})
test('one per target, three distinct, 90 s gap',()=>{
  const l=fresh()
  const statuses=['B','C','C','B','D','E'].map((u,i)=>visit(l,u,i,[0,89,90,180,270,360][i])[0])
  assert.deepEqual(statuses,['paid','limit','paid','limit','paid','limit'])
})
test('KST midnight closes old tickets but preserves cooldown',()=>{
  const m=15*3600,l=fresh()
  assert.equal(visit(l,'B',1,m-30)[0],'paid')
  assert.equal(visit(l,'C',2,m-15)[0],'deny')
  assert.equal(visit(l,'B',3,m)[0],'limit')
  assert.equal(visit(l,'B',4,m+60)[0],'paid')
})
test('daily cap, fractional rates, increasing automatic income',()=>{
  for(const main of [0,99,100,9999,30000,45000,90000,1e6]){
    for(const tick of [0.1,1,12.75,60,100]){
      const l=fresh()
      let paid=0
      for(let i=0;i<4;i++)paid+=visit(l,'user'+i,i,100*i,{main,tick})[1]
      assert.equal(paid,Math.min(Math.floor(main/100),3*Math.min(300,Math.floor(tick*5))))
    }
  }
  const l=fresh()
  assert.deepEqual([10000,15000,100000].map((main,i)=>visit(l,'x'+i,i,100*i,{main})[1]),[100,50,300])
})
test('shared network alone and reciprocal friends never trigger hold',()=>{
  assert.equal(risk({sameNetwork:true,accounts:12}),'ok')
  assert.equal(risk({reciprocalDays:7,share:1}),'observe')
  assert.equal(risk({accounts:4,targets:3,regularDays:4}),'hold')
  assert.equal(risk({invalid:3}),'hold')
})
test('held amount reserves cap, approved once, rejection pays zero',()=>{
  for(const approve of [true,false]){
    const l=fresh()
    assert.deepEqual(visit(l,'B',1,0,{main:45000,signals:{invalid:3}}),['hold',0])
    assert.deepEqual(visit(l,'C',2,90,{main:45000}),['paid',150])
    assert.equal(l.resolve(1,approve,180),approve?300:0)
    assert.equal(l.resolve(1,true,181),0)
  }
})
function moderation(){
  const cases=new Map()
  return (a,c,priority,now)=>{
    const key=JSON.stringify([a.id,c.id,c.rev])
    a.hidden.add(c.id)
    const old=cases.get(key)
    if(old&&old.priority<=priority)return old
    const [first,action]=p.slaMinutes[priority]
    const opened=old?.opened??now
    const item={priority,opened,first:opened+first,action:opened+action}
    cases.set(key,item)
    return item
  }
}
test('report hides immediately, duplicate does not reset SLA, urgent escalation preserves clock',()=>{
  const {a,b,c}=fixture(),report=moderation()
  const low=report(a,c,'P2',10)
  assert.equal(project(a,b,c),null)
  assert.equal(report(a,c,'P2',20),low)
  assert.deepEqual(report(a,c,'P0',25),{priority:'P0',opened:10,first:25,action:70})
  assert.equal(c.status,'approved')
})
test('distinct reporter count alone cannot suspend owner',()=>{
  const {user,c,b,a}=fixture(),report=moderation()
  for(let i=0;i<100;i++)report(user('u'+i),c,'P1',0)
  assert.ok(project(a,b,c))
  assert.equal(b.enabled,true)
})
test('like event retries are idempotent and do not mint currency',()=>{
  const {a,b,c}=fixture(),likes=new Set()
  function like(t){
    if(!project(a,b,c))return false
    const k=JSON.stringify([a.id,b.id,day(t)])
    if(likes.has(k))return false
    likes.add(k)
    return true
  }
  assert.ok(like(0))
  assert.ok(!like(1))
  b.blocks.add(a.id)
  assert.ok(!like(86400))
  assert.equal(likes.size,1)
  assert.deepEqual([v.likeGold,v.hostGold,v.gems],[0,0,0])
})
test('blocked or expired held claim cannot release funds',()=>{
  const {a,b,c}=fixture(),l=ledger(a)
  l.start(1,b,c,0)
  assert.equal(l.end(1,b,c,15,{signals:{invalid:3}})[0],'hold')
  b.blocks.add(a.id)
  assert.equal(l.resolve(1,true,60),0)
  const second=fresh()
  visit(second,'B',2,0,{signals:{invalid:3}})
  assert.equal(second.resolve(2,true,15+86400),0)
})
if(process.env.CHECK_SOURCES==='1')test('pinned PR14 flows and PR42 reward constants',()=>{
  const get=(ref,path)=>execFileSync('git',['show',ref+':'+path],{encoding:'utf8'})
  const m=JSON.parse(get(p.economy,'docs/integration-numeric-final/model.json'))
  assert.deepEqual([v.dwell,v.gap,v.targets,v.seconds,v.maxGold,v.capBps,8],
    [m.final.visitWait,m.final.visitCooldown,m.social.visits,m.social.visitSec,m.social.perVisitMax,
     m.social.visitRatio*10000,m.baseline.core.tickSec])
  for(const [file,parts] of Object.entries({
    'www/js/game/online.js':['if (dirtyShop)','name: S.cat.name','LIKE_DAILY = 5',"grant({ gold }, 'like')"],
    'www/js/ui/social_ui.js':['src: shop.photo','setShowcase','O.likeShop'],
    'firebase/firestore.rules':['match /shops/{uid}','allow read: if signedIn();','match /likes/{likeId}'],
    'firebase/functions/index.js':['exports.onLike','FieldValue.increment(1)','severe && cur.count >= 1']
  }))for(const part of parts)assert.ok(get(p.game,file).includes(part),part)
})
