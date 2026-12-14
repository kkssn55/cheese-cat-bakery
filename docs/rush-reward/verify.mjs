// Offline design audit, Node 24. No game, network or production data writes.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const path=f=>new URL(f,import.meta.url)
const read=f=>JSON.parse(readFileSync(path(f),'utf8'))
const p=read('model.json'), b=p.baseline, c=b.core, s=b.season
const {weights,bands,threeRuns}=p.candidates, v=p.validation, a=p.social
const sum=xs=>xs.reduce((n,x)=>n+x,0)
const percent=(x,y)=>Number((100*x/y).toFixed(3))
const weightSum=sum(weights)
function curve(score){
  let prev=0, points=0
  for(const [end,rate] of bands){
    points+=Math.max(0,Math.min(end,score)-prev)*rate
    prev=end
  }
  return points // hundredths of a point
}
const top=curve(c.rushMax)
const methods=['raw','legacy','count','band','soft','slots']

// Each new slot depends only on its own score, server snapshot and index.
function goldForSlot(score,index,unit,budget){
  const x=curve(score), w=weights[index]
  const ceiling=Number(index<budget)+Math.floor(Math.max(0,budget-v.daily)*w*x/(weightSum*top))
  return Math.min(Math.max(1,Math.floor(unit*x*w/10000)),ceiling)
}
function settle(method,scores,unit,M){
  const B=Math.floor(M*b.rushMainRatioCandidate)
  let gold=0,gems=0,paid=0,raw=0
  for(const x of scores){
    if(paid>=v.daily || (method==='count'&&paid>=threeRuns))break
    if(method==='legacy'&&gold>=B)break
    assert.ok(Number.isInteger(x)&&x>=1&&x<=v.maxPoints)
    const value=Math.round(x*unit)
    raw+=value
    switch(method){
      case 'raw': case 'count': gold+=value;break
      case 'legacy': gold=Math.min(B,gold+value);break
      case 'band': gold+=Math.round(curve(x)*unit/100);break
      case 'soft': gold=Math.floor(B*raw/(B+raw));break
      case 'slots': gold+=goldForSlot(x,paid,unit,B);break
      default: throw Error(method)
    }
    gems+=c.rushGemThresholds.find(([threshold])=>x>=threshold)?.[1]??0
    paid++
  }
  if(['slots','soft','legacy'].includes(method))assert.ok(gold<=B)
  return {gold,gems,paid,xp:paid*s.rushXp}
}

function season(method,score,n=6,brunch=true,view=false,hours=8){
  let cart=0,gemIndex=0,wallet=0,jelly=0,energy=c.energyCap,xp=0,level=0
  let main=0,rush=0,paid=0,issued=0,issuedGems=0,rushGems=0,maxDay=0,passDay=null
  const f={shop:1,station:0,menu:0,decor:0,crew:0,neutral:0}, unlock={}
  function grant({gold=0,gems=0,energy:e=0}){
    wallet+=gold;issued+=gold;jelly+=gems;issuedGems+=gems;energy+=e
  }
  const scores=Array(n).fill(score)
  for(let d=0;d<s.days;d++){
    const tick=c.base*(1+c.shopStep*(f.shop-1))*(1+c.stationStep*f.station)*
      (1+c.menuStep*f.menu)*(1+f.decor)*(1+f.crew)*c.dirtyFloor
    const weekend=(d+s.startWeekdayISO-1)%7>=5
    const online=Math.floor(s.onlineSec/c.tickSec*tick*(weekend?b.multipliers.weekend:1))
    const idle=d?Math.floor(hours*3600/c.tickSec*tick):0
    const M=online+idle
    main+=M
    grant({gold:M})
    energy=Math.max(c.energyCap,energy)
    if(!d)grant({gold:sum(s.goalGold),gems:s.goalGems})
    grant(b.attendance[d%b.attendance.length])
    grant({gems:b.eventProposal.milestones.find(([k])=>k===d+1)?.[1]??0})
    if(view&&d){
      const visit=Math.min(Math.floor(M*a.visitRatio),a.visits*Math.min(a.perVisitMax,Math.floor(tick*a.visitSec/c.tickSec)))
      grant({gold:Math.floor(idle*a.offline)+visit,gems:(d-1)*86400%a.gemsCooldownSec===0?a.gems:0})
    }
    const r=settle(method,scores,Math.max(1,tick)*(brunch?c.brunch:1),M)
    rush+=r.gold;paid+=r.paid;rushGems+=r.gems
    maxDay=Math.max(maxDay,r.gold/(M+r.gold))
    energy-=r.paid*c.rushCost
    assert.ok(energy>=0)
    if(!d&&r.paid)energy+=c.rushCost
    grant(r)
    const progress={visit:s.visits,pet:s.pets,clean:s.cleans,rush:r.paid}
    xp+=s.attendanceXp+s.visits*s.passXpPerSale+r.xp
    for(const m of b.missions)if(progress[m.id]>=m.goal){xp+=m.xp;grant({gems:m.gems})}
    xp=Math.min(xp,b.pass.length*b.passXp)
    while(level<Math.floor(xp/b.passXp))grant(b.pass[level++].free)
    if(level===b.pass.length&&passDay===null)passDay=d
    while(cart<b.purchases.length){
      const [,id,cost,key,inc,min]=b.purchases[cart]
      if(wallet<cost)break
      assert.ok(f.shop>=min)
      f[key]+=inc;wallet-=cost;unlock[id]=d;cart++
    }
    while(gemIndex<b.gemBasket.length){
      const item=b.gemBasket[gemIndex]
      if(f.shop<item.minShop||jelly<item.gems)break
      jelly-=item.gems;f.crew+=item.crew;unlock[item.id]=d;gemIndex++
    }
  }
  return {paid,rush,main,share:percent(rush,main+rush),peak:percent(maxDay,1),
    rushGems,rushXp:paid*s.rushXp,issued,issuedGems,passDay,shop5:unlock.shop5??null,star:unlock.star??null}
}
const cases={free:[127,0,false],one:[127,1,false],three:[127,3,false],brunch:[172,6,true],maximum:[500,6,true]}
const output={matrix:{},paired:{},bands:[],sensitivity:{}}
for(const [k,args] of Object.entries(cases)){
  const r=season('raw',...args),view=season('raw',...args,true)
  const key=k==='free'?'combined':k+'View'
  assert.deepEqual([view.issued,view.issuedGems,view.main,view.rush,view.shop5,view.star],p.fixtures.social[key])
  for(const method of ['raw','legacy']){
    if(k==='free'&&method==='legacy')continue
    const x=method==='raw'?r:season(method,...args)
    assert.deepEqual([x.paid,x.rush,x.main,x.issuedGems,x.passDay,x.shop5,x.star],p.fixtures.season[k+(method==='raw'?'':'Cap')])
  }
  output.paired[k]={raw:r,slots:season('slots',...args),slotsWithSocial:season('slots',...args,true)}
}
for(const method of methods){
  const row=output.matrix[method]={}
  for(const score of [101,127,172,220,247,500])row[score]=season(method,score)
  console.log(method,...[172,500].map(score=>{const r=row[score];return [r.paid,r.rush,r.share,r.peak,r.rushGems,r.passDay]}))
}
for(const score of [1,101,119,120,127,172,219,220,247,320,500]){
  const r=settle('slots',Array(6).fill(score),10,36750)
  output.bands.push({score,points:curve(score)/100,bySlot:weights.map((_,i)=>goldForSlot(score,i,10,9187)),...r})
}
for(const h of [0,2,8])output.sensitivity[h]=[172,500].map(x=>season('slots',x,6,true,false,h))

// Every score, every ordinal, including a tiny first-day budget, a short
// settlement and the theoretical highest neutral tick.
let edges=0,seasonEdges=0
for(const [M,tick] of [[0,.75],[56,.75],[4118,1.12],[9750,10],[36750,10],[2500000,v.peakTick]]){
  for(const mult of [1,c.brunch]){
    const unit=Math.max(1,tick)*mult
    for(let i=0;i<v.daily;i++){
      for(let x=1;x<v.maxPoints;x++){
        const lo=Array(v.daily).fill(127),hi=lo.slice()
        lo[i]=x;hi[i]=x+1
        const u=settle('slots',lo,unit,M),w=settle('slots',hi,unit,M)
        assert.ok(w.gold>=u.gold&&w.gems>=u.gems&&w.paid===u.paid&&w.xp===u.xp)
        edges++
      }
    }
  }
}
for(const [n,mult,view,h] of [[1,false,false,8],[3,false,false,8],[6,true,false,8],[6,true,true,8],[6,true,false,2]]){
  let prior
  for(let score=1;score<=v.maxPoints;score++){
    const r=season('slots',score,n,mult,view,h)
    assert.equal(r.paid,n*s.days)
    if(prior){
      for(const k of ['rush','issued','issuedGems','rushGems','rushXp'])
        assert.ok(r[k]>=prior[k],JSON.stringify({n,mult,view,h,score,k,prior,r}))
      seasonEdges++
    }
    prior=r
  }
}
console.log('edges',edges,seasonEdges)

for(const [k,row] of Object.entries(output.paired))console.log(k,...Object.values(row).map(r=>[r.rush,r.share,r.issued,r.issuedGems,r.star]))
console.log('short',Object.values(output.sensitivity).map(arr=>arr.map(x=>x.share)))

// Server contract simulation. Timestamps are seconds from KST midnight D0.
// History, aggregates, energy and outstanding ticket are trusted server inputs.
const day=t=>Math.floor(t/86400)
function check(ticket,report,now,history){
  if(!ticket||!ticket.live||!ticket.id||ticket.id!==report.id)return 'ticket'
  if(history.some(h=>h.id===ticket.id))return 'duplicate'
  const t=ticket.start, elapsed=now-t
  if(![now,t].every(Number.isFinite)||elapsed<v.finishMinSec||elapsed>v.finishMaxSec)return 'time'
  if(report.activeMs!==1000*v.durationSec)return 'duration'
  if(ticket.energyBefore<c.rushCost)return 'energy'
  const prior=history.at(-1)
  if(prior&&(t-prior.start<v.minStartGapSec||t-prior.end<v.cooldownAfterFinishSec))return 'cooldown'
  const ordinal=history.filter(h=>day(h.start)===day(t)).length
  if(ordinal>=v.daily)return 'daily'
  if(history.filter(h=>t-h.start<3600).length>=v.rollingHour)return 'hour'
  const {score,bread,comboBonus,orders}=report
  if(![score,bread,comboBonus,orders].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000)||
    score>v.maxPoints||comboBonus>Math.max(0,bread-7)||2*orders>bread||
    score!==Math.min(v.maxPoints,bread+comboBonus+2*orders))return 'score'
  if(!score)return 'zero'
  const recent=[...history.map(h=>h.score),score].slice(-v.reviewLast)
  const unit=Math.max(1,ticket.tick)*(ticket.brunch?c.brunch:1)
  return {gold:goldForSlot(score,ordinal,unit,Math.floor(ticket.main*b.rushMainRatioCandidate)),
    review:recent.filter(n=>n>=v.reviewScore).length>=v.reviewCount}
}
const ticket={id:'t',start:1000,energyBefore:5,live:true,main:36750,tick:10,brunch:false}
const report={id:'t',score:127,bread:80,comboBonus:37,orders:5,activeMs:60000}
const validate=(t={},r={},now=1060,h=[])=>check({...ticket,...t},{...report,...r},now,h)
assert.equal(validate().gold,1235)
assert.equal(validate({live:false}),'ticket')
assert.equal(validate({energyBefore:4}),'energy')
assert.equal(validate({}, {},1059),'time')
assert.equal(validate({}, {},1180).gold,1235)
assert.equal(validate({}, {},1181),'time')
assert.equal(validate({}, {activeMs:59999}),'duration')
for(const patch of [{score:501},{score:-1},{score:1.5},{comboBonus:74},{orders:50},{score:126}])
  assert.equal(validate({},patch),'score')
assert.equal(validate({},{score:0,bread:0,comboBonus:0,orders:0}),'zero')
assert.equal(validate({}, {},1060,[{id:'t'}]),'duplicate')
const history=Array.from({length:6},(_,i)=>({id:'h'+i,start:580+i*70,end:640+i*70,score:350}))
assert.equal(validate({}, {},1060,history),'daily')
assert.equal(validate({start:999},{},1059,history.slice(-1)),'cooldown')
assert.equal(validate({}, {},1060,history.slice(-1)).review,false)
assert.equal(validate({}, {},1060,history.slice(-3)).review,true)
const nearMidnight=history.map(h=>({...h,start:h.start+85400,end:h.end+85400}))
assert.equal(validate({start:86400},{},86460,nearMidnight),'hour')
assert.equal(validate({start:89580},{},89640,nearMidnight).gold,1235)
const highest=validate({tick:v.peakTick,brunch:true,main:4000000},
  {score:500,bread:250,comboBonus:230,orders:10})
assert.equal(highest.gold,146354)
assert.equal(weights.length,v.daily)
assert.equal(c.rushSec,v.durationSec)
assert.equal(c.rushMax,v.maxPoints)
assert.equal(a.energy,false)
for(let B=0;B<=100;B++){
  const values=weights.map((_,i)=>goldForSlot(500,i,100,B))
  assert.ok(sum(values)<=B)
  assert.equal(values.filter(x=>x>0).length,Math.min(B,6))
}
assert.equal(output.matrix.legacy[172].rush-output.matrix.legacy[500].rush,276)
assert.equal(output.matrix.slots[500].paid,180)
assert.ok(output.matrix.slots[500].rush>output.matrix.slots[172].rush)
function reviewInvalid(events,now){
  const invalid=events.filter(e=>e.at<=now&&now-e.at<v.reviewWindowSec&&['score','duration'].includes(e.reason))
  return new Set(invalid.map(e=>e.id)).size>=v.reviewInvalid
}
const errors=['a','a','b','c'].map((id,i)=>({id,at:i*10,reason:'score'}))
errors.push({id:'d',at:20,reason:'time'})
assert.ok(reviewInvalid(errors,599))
assert.equal(reviewInvalid(errors,610),false)
assert.equal(reviewInvalid(errors,25),false)
assert.equal(settle('slots',Array(7).fill(127),10,36750).paid,6)
output.checks={edges,seasonEdges,highestGold:highest.gold}
if(process.argv.includes('--sources')){
  const get=(ref,name)=>execFileSync('git',['show',ref+':'+name],{encoding:'utf8'})
  const prior=JSON.parse(get(p.refs.pacing,'docs/pacing-d30/pacing.json'))
  const seasonData=JSON.parse(get(p.refs.season,'docs/season1-economy/season.json'))
  const priorResults=JSON.parse(get(p.refs.season,'docs/season1-economy/results.json'))
  const policy=JSON.parse(get(p.refs.social,'docs/reward-social/policy.json'))
  const viewResults=JSON.parse(get(p.refs.social,'docs/reward-social/results.json')).results
  assert.deepEqual(prior.purchases,b.purchases)
  assert.equal(prior.scenario.dailyRushGoldPerMainGoldCandidate,b.rushMainRatioCandidate)
  assert.equal(prior.peak.candidateLimit,560000)
  assert.deepEqual(policy.baseline,b)
  for(const [key,x] of Object.entries(b))assert.deepEqual(seasonData[key],x)
  for(const [key,values] of Object.entries(p.fixtures.season)){
    const r=priorResults[key]
    assert.deepEqual(values,[r.full,r.gold.rush,r.main,r.issued[1],r.levels[9],r.unlock.shop5,r.unlock.star])
  }
  for(const [key,values] of Object.entries(p.fixtures.social)){
    const r=viewResults[key]
    assert.deepEqual(values,[...r.issued,r.main,r.rush,r.shop5,r.star])
  }
  const src=get(p.refs.game,'www/js/core/rush.js')
  for(const [name,x] of Object.entries({RUSH_SEC:60,RUSH_MAX:500,RUSH_COMBO_AT:8,RUSH_ORDER_PTS:2}))
    assert.ok(src.includes(name+' = '+x+';'))
  console.log('PASS #14 #27 #29 #31')
}
const table=methods.map(k=>{
  const row=output.matrix[k]
  return '|'+[k,...[172,500].flatMap(x=>[row[x].paid,row[x].rush,row[x].share.toFixed(3)+'%'])].join('|')+'|'
}).join('\n')
if(process.argv.includes('--table'))console.log(table)
else assert.ok(readFileSync(path('README.md'),'utf8').includes(table))
if(process.argv.includes('--write'))writeFileSync(path('results.json'),JSON.stringify(output,null,2)+'\n')
else assert.deepEqual(read('results.json'),output)
console.log('PASS: replay, monotonicity, server boundaries, ledger')
