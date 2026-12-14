// Node 24. This audit never calls an ad network or a game backend.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const file=name=>new URL(name,import.meta.url)
const read=name=>JSON.parse(readFileSync(file(name),'utf8'))
const p=read('policy.json')
const {ads:A,social:V,rank:R,guard:G,baseline:b}=p
const {core:c,season:s,multipliers:m}=b
const sum=a=>a.reduce((x,y)=>x+y,0)
const pct=(n,d)=>Number((100*n/d).toFixed(2))
const day=t=>Math.floor(t/86400) // seconds from KST midnight D0

// Single-account serial settlement reference. Successful claims only.
function gate(experiment=false){
  const ids=new Set(), last=new Map(), counts=new Map()
  let lastAd=-Infinity,lastVisit=-Infinity
  return function accept({id,t,issued=t,kind,verified=true,target,dwell=0,energy=0,away=0}){
    if(!verified||!id||ids.has(id)||!Number.isFinite(t)||!Number.isFinite(issued)||
      issued>t||t-issued>G.requestTTLsec||day(issued)!==day(t))return false
    const d=day(t)
    const bump=k=>counts.set(k,(counts.get(k)??0)+1)
    if(kind==='visit'){
      const key=d+'@'+target
      if(d<V.startDay||!target||target==='self'||dwell<V.minDwellSec||
        t-lastVisit<V.cooldownSec||counts.get(key)>=V.perTargetDaily||
        counts.get('v'+d)>=V.dailyTargets)return false
      bump(key);bump('v'+d);lastVisit=t
    }else{
      const slot=A.slots[kind]
      if(!Object.hasOwn(A.slots,kind)||(slot.enabled===false&&!experiment)||d<A.startDay||counts.get('a'+d)>=A.maxDaily||
        counts.get(kind+d)>=slot.limit||t-lastAd<A.globalCooldownSec||
        t-(last.get(kind)??-Infinity)<slot.cooldownSec||
        (kind==='energy'&&energy>=slot.below)||(kind==='offline'&&away<slot.minAwaySec))return false
      bump('a'+d);bump(kind+d);last.set(kind,t);lastAd=t
    }
    ids.add(id)
    return true
  }
}
function simulate({ads=[],visits=0,legacy='',premium=false,runs=0,score=127,brunch=false,light=false,link=false,away=s.offlineSec}={}){
  const accept=gate(ads.includes('energy'))
  const f={shop:1,station:0,menu:0,crew:0,decor:0,neutral:0}
  let gold=0,gems=0,energy=c.energyCap,xp=0,level=0,cart=0,item=0
  let main=0,rush=0,adGold=0,adGems=0,visitGold=0,watches=0,paidVisits=0,extraRuns=0
  let goldSpent=0,gemsSpent=0
  const unlock={}
  function grant(r){gold+=r.gold??0;gems+=r.gems??0;energy+=r.energy??0}
  for(let d=0;d<s.days;d++){
    const tick=c.base*(1+c.shopStep*(f.shop-1))*(1+c.stationStep*f.station)*
      (1+c.menuStep*f.menu)*(1+f.crew)*(1+f.decor)*c.dirtyFloor
    const weekend=(s.startWeekdayISO-1+d)%7>=5?m.weekend:1
    const idle=d?Math.floor(away/c.tickSec*tick):0
    const online=Math.floor(s.onlineSec/c.tickSec*tick*weekend)
    const M=idle+online
    main+=M;gold+=M
    energy=Math.max(c.energyCap,energy)
    if(d===1&&link)gems+=50
    if(!d)grant({gold:sum(s.goalGold),gems:s.goalGems})
    grant(b.attendance[d%b.attendance.length])
    gems+=b.eventProposal.milestones.find(([n])=>n===d+1)?.[1]??0
    const start=d*86400+(brunch?11:s.sessionHour)*3600
    let ag=0,aj=0,vg=0
    if(d>=A.startDay){
      for(const [i,kind] of ads.entries()){
        if(kind==='energy')continue
        const t=start+i*A.globalCooldownSec
        if(kind==='gems'&&(d-A.startDay)%Math.ceil(A.slots.gems.cooldownSec/86400))continue
        assert.ok(accept({id:d+kind,t,kind,away}))
        watches++
        const a=A.slots[kind]
        if(kind==='offline')ag+=Math.floor(idle*a.bonusRate)
        if(kind==='gems')aj+=a.amount
        if(kind==='boost')ag+=Math.floor(a.seconds/c.tickSec*tick*a.extraRate)
      }
      ag=Math.min(ag,Math.floor(A.goldToMainMax*M))
    }
    if(d>=V.startDay){
      for(let i=0;i<visits;i++){
        assert.ok(accept({id:d+'v'+i,kind:'visit',target:'shop'+i,
          t:start+V.minDwellSec+V.cooldownSec*i,dwell:V.minDwellSec}))
        paidVisits++
        vg+=Math.min(V.perVisitMax,Math.floor(tick*V.secondsPerVisit/c.tickSec))
      }
      vg=Math.min(vg,Math.floor(V.goldToMainMax*M))
    }
    // Legacy comparison: the same D1 opt-in start, no extra invite or energy.
    if(d&&legacy){
      if(['offline','stack'].includes(legacy)){ag+=idle;watches++}
      if(['gems','stack'].includes(legacy)){aj+=30;watches+=3}
      if(['likes','stack'].includes(legacy)){vg=5*Math.max(30,Math.round(tick*60/c.tickSec));paidVisits+=5}
      if(legacy==='stack'){ag+=online;watches++}
      if(legacy==='rare'){
        // Upper envelope assuming 3 secret guests all pay the 4x rate.
        ag+=3*Math.max(10,Math.round(tick*weekend*15*4))
        watches+=3
      }
    }
    adGold+=ag;adGems+=aj;visitGold+=vg
    grant({gold:ag+vg,gems:aj})
    energy-=runs*c.rushCost
    assert.ok(energy>=0)
    let n=runs
    if(d&&ads.includes('energy')&&accept({id:d+'e',kind:'energy',energy,t:start+s.onlineSec})){
      energy+=A.slots.energy.amount-c.rushCost
      extraRuns++;n++;watches++
    }
    if(!d&&n)energy+=c.rushCost
    const r=n*Math.round(Math.min(score,c.rushMax)*Math.max(1,tick)*(brunch?m.brunch:1))
    gold+=r;rush+=r
    gems+=n*(c.rushGemThresholds.find(([lo])=>score>=lo)?.[1]??0)
    const progress={visit:light?10:s.visits,pet:light?5:s.pets,clean:s.cleans,rush:n}
    xp+=s.attendanceXp+progress.visit*s.passXpPerSale+n*s.rushXp
    for(const a of b.missions){
      if(progress[a.id]>=a.goal){
        gems+=a.gems;xp+=a.xp
      }
    }
    while(level<b.pass.length&&xp>=(level+1)*b.passXp){
      grant(b.pass[level].free)
      if(premium)grant(b.pass[level].paid)
      level++
    }
    while(cart<b.purchases.length){
      const [,id,cost,key,inc,min]=b.purchases[cart]
      if(gold<cost)break
      assert.ok(f.shop>=min)
      gold-=cost;goldSpent+=cost;f[key]+=inc;unlock[id]=d;cart++
    }
    while(item<b.gemBasket.length){
      const a=b.gemBasket[item]
      if(gems<a.gems||f.shop<a.minShop)break
      gems-=a.gems;gemsSpent+=a.gems;f.crew+=a.crew;unlock[a.id]=d;item++
    }
    assert.ok(gold>=0&&gems>=0&&energy>=0)
  }
  return {issued:[gold+goldSpent,gems+gemsSpent],balance:[gold,gems,energy],main,rush,
    rushShare:pct(rush,main+rush),adGold,adGems,visitGold,watches,paidVisits,extraRuns,
    shop5:unlock.shop5,star:unlock.star??null,theme:unlock.strawberry??null}
}
const results=Object.fromEntries(Object.entries(p.cases).map(([key,opt])=>[key,simulate(opt)]))
for(const [name,r] of Object.entries(results)){
  const base=results[name==='energyTest'?'brunch':name.endsWith('View')?name.slice(0,-4):'free']
  r.delta=r.issued.map((v,i)=>pct(v-base.issued[i],base.issued[i]))
  console.log(name,...r.issued,...r.delta,r.shop5,r.star,r.theme,r.watches,r.adGold,r.visitGold,r.rushShare)
}
for(const [key,anchor] of Object.entries(p.anchors))assert.deepEqual(results[key].issued,anchor.slice(0,2),key)

function scoreWeek(days){
  assert.ok(days.length<=7)
  const scores=days.map(({shops=[],display=false})=>{
    const unique=new Set(shops.filter(id=>id&&id!=='self'))
    return Math.min(unique.size,R.scoredTargets)*R.perVisit+(display?R.displayPoints:0)
  }).filter(n=>n>0)
  return scores.length>=R.minDays?sum(scores.sort((a,b)=>b-a).slice(0,R.bestDays)):0
}

// A tie group shares its midpoint rank. No timestamp or purchase tie-break.
function award(points,group){
  if(!points)return null
  const eligible=group.filter(n=>n>0)
  if(eligible.length<R.minCohort)return R.tiers.at(-1)[1]
  const place=eligible.filter(n=>n>points).length+(eligible.filter(n=>n===points).length+1)/2
  return R.tiers.find(([fraction])=>place<=Math.ceil(fraction*eligible.length))[1]
}
const fullDay={shops:['a','b','c'],display:true}
assert.equal(scoreWeek([fullDay,fullDay]),0)
assert.equal(scoreWeek(Array(7).fill(fullDay)),100)
assert.equal(scoreWeek(Array(3).fill({shops:['a','a','self']})),15)
assert.equal(scoreWeek(Array(5).fill({display:true})),50)
assert.equal(award(0,[]),null)
assert.equal(award(100,Array(29).fill(100)),'album_stamp')
assert.equal(award(100,Array(50).fill(100)),'album_stamp')
const cohort=[...Array(100).fill(100),...Array(200).fill(80),...Array(700).fill(50)]
const awards=Object.fromEntries(R.tiers.map(([,id])=>[id,0]))
for(const n of cohort)awards[award(n,cohort)]++
assert.deepEqual(Object.values(awards),[100,200,700])
assert.equal(R.gold+R.gems+V.hostGold+V.likeGold,0)

const start=86400
const accept=gate()
const claim=(id,t,kind='gems',extra={})=>accept({id,t,kind,...extra})
assert.equal(claim('pre',0),false)
assert.equal(claim('unverified',start,'gems',{verified:false}),false)
assert.equal(claim('old',start+400,'gems',{issued:start}),false)
assert.equal(claim('bad',start+400,'offline',{away:3599}),false)
assert.equal(claim('e',start+400,'energy'),false)
assert.ok(claim('first',start+400))
assert.equal(claim('first',start+600,'guest'),false)
assert.equal(claim('second',start+579,'boost'),false)
assert.ok(claim('second',start+580,'boost'))
assert.equal(claim('third',start+1000,'guest'),false)
const midnight=gate()
assert.ok(midnight({id:'a',t:172700,kind:'gems'}))
assert.equal(midnight({id:'b',t:173000,kind:'gems'}),false)
assert.ok(midnight({id:'b',t:172700+172800,kind:'gems'}))
const visit=(id,target,t,dwell=15)=>claim(id,t,'visit',{target,dwell})
assert.equal(visit('x','self',start),false)
assert.equal(visit('x','a',start,14),false)
assert.ok(visit('x','a',start))
assert.equal(visit('y','a',start+90),false)
assert.equal(visit('y','b',start+89),false)
assert.ok(visit('y','b',start+90))
assert.ok(visit('z','c',start+180))
assert.equal(visit('w','d',start+270),false)

assert.equal(award(100,[100,...Array(29).fill(50)]),'gold_frame')
assert.equal(award(80,[...Array(5).fill(100),...Array(11).fill(80),...Array(84).fill(50)]),'silver_frame')
assert.equal(results.light.issued[1],470)
assert.equal(results.lightView.adGems,30)
assert.equal(results.combined.watches,44)
assert.equal(results.combined.visitGold,7215)
assert.ok(results.energyTest.rushShare>results.brunch.rushShare)
assert.equal(results.free.star,results.viewer.star)
const pairs={lightView:'light',linkView:'link',viewer:'free',combined:'free',goldVisit:'free',shortView:'short',
  passView:'pass',oneView:'one',threeView:'three',maximumView:'maximum',brunchView:'brunch'}
for(const [key,reference] of Object.entries(pairs)){
  const a=results[key],ref=results[reference],limit=p.controls
  assert.ok(a.issued[0]<=ref.issued[0]*(1+limit.seasonGoldGapMax))
  assert.ok(a.issued[1]<=ref.issued[1]*(1+limit.seasonGemGapMax))
  assert.ok(ref.shop5-a.shop5<=limit.shop5LeadMax && (ref.star===null?a.star===null:ref.star-a.star<=limit.starLeadMax))
  assert.ok(a.watches<=(s.days-A.startDay)*A.maxDaily)
  assert.ok(a.paidVisits<=(s.days-V.startDay)*V.dailyTargets)
}
assert.equal(results.viewer.adGems,30)
assert.equal(results.visitor.paidVisits,87)
assert.equal(results.energyTest.extraRuns,20)
assert.deepEqual(results.photo.issued,results.free.issued)
assert.equal(c.rushSec,60)
assert.ok(results.currentDouble.delta[0]>100)
assert.equal(b.rushMainRatioCandidate/(1+b.rushMainRatioCandidate),.2)
if(process.argv.includes('--sources')){
  const snapshot=(ref,path)=>execFileSync('git',['show',ref+':'+path],{encoding:'utf8'})
  const prior=JSON.parse(snapshot(p.refs.pacing,'docs/pacing-d30/pacing.json'))
  const season=JSON.parse(snapshot(p.refs.season,'docs/season1-economy/season.json'))
  const ledger=JSON.parse(snapshot(p.refs.season,'docs/season1-economy/results.json'))
  for(const [k,v] of Object.entries(b))assert.deepEqual(season[k],v,k)
  assert.deepEqual(prior.purchases,b.purchases)
  assert.equal(prior.scenario.dailyRushGoldPerMainGoldCandidate,b.rushMainRatioCandidate)
  for(const k of Object.keys(p.anchors)){
    assert.deepEqual(ledger[k].issued,p.anchors[k])
    assert.deepEqual(results[k].balance,ledger[k].balance)
    assert.equal(results[k].rushShare,ledger[k].rushShare)
  }
  assert.match(snapshot(p.refs.game,'www/js/game/online.js'),/LIKE_DAILY = 5, LIKE_GOLD_SEC = 60/)
  assert.match(snapshot(p.refs.game,'www/js/data/meta.js'),/energy: 3, gems: 3, boost: 5, guest: 3/)
  assert.match(snapshot(p.refs.game,'www/js/core/rush.js'),/RUSH_SEC = 60;/)
  console.log('PASS: source snapshots #14 #27 #29')
}
const output={results,awards}
const lines=Object.entries(pairs).map(([key,ref])=>{
  const a=results[key],r=results[ref]
  const delta=i=>pct(a.issued[i]-r.issued[i],r.issued[i]).toFixed(2)+'%'
  const days=(u,v)=>u===null?'미도달':'D'+u+'→D'+v
  return '|'+[key,ref,delta(0),delta(1),days(r.shop5,a.shop5),days(r.star,a.star)].join('|')+'|'
}).join('\n')
if(process.argv.includes('--table'))console.log(lines)
else assert.ok(readFileSync(file('README.md'),'utf8').includes(lines),'comparison table drift')
if(process.argv.includes('--write')){
  writeFileSync(file('results.json'),JSON.stringify(output,null,2)+'\n')
}else assert.deepEqual(read('results.json'),output)
assert.equal(Object.keys(results).length,32)
assert.equal(Object.keys(pairs).length,11)
assert.equal(R.maxPaidWeeks*sum(Object.values(awards)),4000)
assert.equal(1570078+Math.floor(1570078*A.slots.offline.bonusRate)+V.dailyTargets*V.perVisitMax+369582,2019063)
assert.equal(results.viewer.watches*G.adEquivalentSec,1320)
assert.equal(results.goldVisit.watches*G.adEquivalentSec,1740)
assert.ok(results.combined.delta[0]<p.controls.seasonGoldGapMax*100)
console.log('PASS: 32 cases, 6 baselines, 11 gap checks, day boundaries and ranking')
