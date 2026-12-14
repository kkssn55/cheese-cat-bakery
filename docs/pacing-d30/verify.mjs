// Node 24, no network or game imports. Run from any working directory.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const p=JSON.parse(readFileSync(new URL('./pacing.json',import.meta.url)))
const {core:c,scenario:s,peak:q}=p
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const pct=x=>(100*x).toFixed(2)+'%'
const ticks=t=>Math.floor(t/c.tickSec)
function offline(seconds,clean,base=1,decay=c.cleanDecaySec) {
  const t=Math.min(c.offlineMaxSec,seconds)
  if(t<c.offlineMinSec)return 0
  const x=Math.min(t,decay*clean/100)
  const avg=(clean*x-50*x*x/decay)/t
  return Math.floor(ticks(t)*base*(c.dirtyFloor+(1-c.dirtyFloor)*avg/100))
}
assert.deepEqual([59,60,3600,28800,72000].map(t=>offline(t,100)),[0,6,431,2868,2868])
assert.equal(c.rushSec,60)
assert.equal(c.rushCost*c.regenSec,900)
assert.equal(c.energyCap/c.rushCost,6)
assert.equal(s.onlineSec+s.awaySec,86400)
assert.deepEqual([s.rushRuns,s.ads,s.iap,s.catLevel,s.happy,s.cleanStart],[0,0,0,1,false,0])
const base=(shop,station,menu,decor,crew)=>c.base*(1+c.shopStep*(shop-1))*
  (1+c.stationStep*station)*(1+c.menuStep*menu)*(1+decor)*(1+crew)
const rush=(points,tick,mult)=>Math.round(Math.min(c.rushMax,points)*Math.max(1,tick)*mult)
let acc=0,first=0
while(Math.floor(acc)+s.goalGold[0]<40){
  acc+=1-(1-c.dirtyFloor)*first/c.cleanDecaySec
  first+=c.tickSec
}
assert.equal(first,88)
const peak=base(q.shop,q.stationSum-4,q.menus-1,q.decorBonus,q.crewBonus)*q.catFactor
const max=rush(c.rushMax,peak,c.brunch)
assert.equal(max,369582)
assert.ok(max<q.specRushLimit && q.specRushLimit<max*q.margin && q.candidateLimit>=max*q.margin)
assert.ok(max+q.offlineDouble<=q.burst)
console.log('first plant seconds',first,'peak tick',peak,'rush max',max,'headroom',q.burst-max-q.offlineDouble)
const path={shop:1,station:0,menu:0,decor:0,crew:0,neutral:0}
const log=[]
let balance=0, earned=0, spent=0
const seen=new Set()
for(let day=s.daysInclusive[0];day<=s.daysInclusive[1];day++){
  const rate=base(path.shop,path.station,path.menu,path.decor,path.crew)
  const online=Math.floor(ticks(s.onlineSec)*rate*c.dirtyFloor)
  const away=day?offline(s.awaySec,s.cleanStart,rate):0
  const income=online+away
  earned+=income
  balance+=income
  const basket=p.purchases.filter(r=>r[0]===day)
  const cost=sum(basket.map(r=>r[2]))
  // Day 0 must not spend later quest rewards to meet earlier prerequisites.
  if(!day){
    const [a,b,d,e,f]=basket.map(r=>r[2])
    const [watch,plant,clean,pet,counter,choice,menu,decor]=s.goalGold
    for(const delta of [watch,-a,plant,clean,pet,-b,counter,choice,-d,menu,-e,-f,decor]){
      balance+=delta
      assert.ok(balance>=0)
    }
  }else balance-=cost
  assert.ok(balance>=0,'shortfall on day '+day)
  for(const [,id,gold,key,inc,min] of basket){
    assert.ok(!seen.has(id)&&gold>0&&path.shop>=min&&Object.hasOwn(path,key))
    seen.add(id)
    path[key]+=inc
    if(key==='shop')assert.equal(id,'shop'+path.shop)
  }
  spent+=cost
  log.push({day,rate,income,away,online,cost,balance,earned,spent})
  console.log(day,rate.toFixed(3),income,cost,balance)
}
assert.equal(log.length,31)
assert.equal(seen.size,p.purchases.length)
assert.equal(balance,earned-spent+sum(s.goalGold))
console.log({earned,spent,balance})
// Same shopping order without calendar gates. Reinvest at each return.
for(const hours of [2,8]){
  const f={shop:1,station:0,menu:0,decor:0,crew:0,neutral:0}
  let wallet=log[0].balance, next=0
  function buy(){
    const [,id,cost,key,inc,min]=p.purchases[next++]
    assert.ok(f.shop>=min)
    f[key]+=inc
    return {id,cost}
  }
  while(p.purchases[next]?.[0]===0)buy()
  for(let day=1;day<=30&&next<p.purchases.length;day++){
    const t=base(f.shop,f.station,f.menu,f.decor,f.crew)
    wallet+=offline(hours*3600,0,t)+Math.floor(ticks(s.onlineSec)*t*c.dirtyFloor)
    while(next<p.purchases.length && wallet>=p.purchases[next][2]){
      const {id,cost}=buy()
      wallet-=cost
      if(id.startsWith('shop')||next===p.purchases.length)console.log('accelerated',hours,id,day)
    }
  }
}
assert.equal(log[30].balance,881851)
assert.equal(sum(s.goalGold),380)
assert.equal(Math.floor(log[0].income*s.dailyRushGoldPerMainGoldCandidate),14)
for(const day of [0,1,7,30]){
  const {rate,income}=log[day]
  for(const [n,score,m] of s.dailyScoreCases){
    assert.ok(n*c.rushCost<=c.energyCap&&n*c.rushSec<=s.onlineSec)
    const raw=n*rush(score,rate*c.dirtyFloor,m)
    const paid=Math.min(raw,Math.floor(income*s.dailyRushGoldPerMainGoldCandidate))
    assert.ok(paid/(income+paid)<=.2)
    console.log('rush',day,n,score,raw,pct(raw/(income+raw)),paid,pct(paid/(income+paid)))
  }
}
for(const score of [127,172,500]){
  console.log('15m steady',score,pct(score/(900/c.tickSec+score)))
}
let expected=p.tutorial.cohort
for(const [id,pass] of p.tutorial.steps){
  assert.ok(pass>0&&pass<=1)
  expected*=pass
  console.log(id,Math.round(expected),pct(expected/p.tutorial.cohort))
}
assert.equal(Math.round(expected),5526)
for(const [d,r] of Object.entries(p.retention.hypothesis)){
  assert.ok(r>=0&&r<=1)
  console.log('return',d,Math.round(r*p.tutorial.cohort),'+/-pp',(196*Math.sqrt(r*(1-r)/p.tutorial.cohort)).toFixed(2))
}
assert.deepEqual(Object.values(p.decisionIds).flat().sort(),[1,2,3,4,5,6,7,8])
assert.equal(p.dailyFocus.length,log.length)

// Reconcile all 31 handoff rows against the ledger, including no-spend days.
const md=readFileSync(new URL('./README.md',import.meta.url),'utf8')
const rows=md.split('\n').filter(x=>/^\|\d+\|/.test(x)).slice(0,31)
assert.equal(rows.length,31)
for(const [i,line] of rows.entries()){
  const [,day,,income,cost,end]=line.replaceAll(',','').split('|')
  const r=log[i]
  assert.deepEqual([day,income,cost,end].map(Number),[i,r.income,r.cost,r.balance])
}
assert.equal(q.offlineDouble+max,3509738)
assert.ok(q.offlineDouble*1.2+max>q.burst)
const early=sum([0,1,2].map(i=>1-(1-c.dirtyFloor)*i*c.tickSec/c.cleanDecaySec))
assert.equal(sum(p.firstPlantExperiment.control),sum(p.firstPlantExperiment.candidate))
assert.equal(Math.floor(early)+p.firstPlantExperiment.candidate[0],40)
console.log('PASS: 31 ledger rows and combined payout limits')
