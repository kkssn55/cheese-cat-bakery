// Deterministic economy ledger. No game state, clock, network or IAP access.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const file=name=>new URL(name,import.meta.url)
const read=name=>JSON.parse(readFileSync(file(name),'utf8'))
const p=read('season.json'), c=p.core, s=p.season, m=p.multipliers
const sum=a=>a.reduce((x,y)=>x+y,0)
const pct=(n,total)=>Number((100*n/total).toFixed(2))
const total=obj=>sum(Object.values(obj))

function simulate(options={}) {
  const {premium=false,album=true,skip=[],days=s.days,visits=s.visits,pets=s.pets,
    cleans=s.cleans,runs=0,score=c.scoreMedians.typical,hour=s.sessionHour,offlineFactor=1,
    cap=false,themeFirst=false,tutorialOnly=false,weekendBoost=true,extraGemsOnD7=0}=options
  assert.ok(runs*c.rushSec<=s.onlineSec && runs*c.rushCost<=c.energyCap)
  const basket=themeFirst?[...p.gemBasket].reverse():p.gemBasket
  const gold={}, gems={}, energy={start:c.energyCap}, unlock={}, levels=[], stamps=[]
  const f={shop:1,station:0,menu:0,decor:0,crew:0,neutral:0}
  let xp=0,streak=0,claims=0,cart=0,gemIndex=0,spent=0,used=0,burn=0,full=0
  let raw=0,peakShare=0,main=0,active=0
  const add=(obj,k,n)=>{obj[k]=(obj[k]??0)+n}
  const grant=(k,r)=>{
    if(r.gold)add(gold,k,r.gold)
    if(r.gems)add(gems,k,r.gems)
    if(r.energy)add(energy,k,r.energy)
  }
  for(let day=0;day<days;day++){
    if(skip.includes(day)){streak=0;continue}
    active++
    const tick=c.base*(1+(f.shop-1)*c.shopStep)*(1+f.station*c.stationStep)*
      (1+f.menu*c.menuStep)*(1+f.decor)*(1+f.crew)*c.dirtyFloor
    const weekend=weekendBoost&&(s.startWeekdayISO-1+day)%7>=5
    const event=(weekend?m.weekend:1)*(hour>=19&&hour<21?m.happy:1)
    const online=Math.floor(Math.floor(s.onlineSec/c.tickSec)*tick*event)
    const idle=day?Math.floor(Math.floor(Math.min(s.offlineSec,c.offlineMaxSec)/c.tickSec)*tick*offlineFactor):0
    add(gold,'online',online);add(gold,'idle',idle)
    main+=online+idle
    // Energy rewards may exceed the cap. Only natural recovery stops at 30.
    add(energy,'regen',Math.max(0,c.energyCap-(total(energy)-burn)))
    if(!day)grant('goals',{gold:sum(s.goalGold),gems:s.goalGems})
    grant('attendance',p.attendance[streak++%p.attendance.length])
    claims++
    const stamp=p.eventProposal.milestones.find(([d])=>d===claims)
    if(album&&stamp){add(gems,'album',stamp[1]);stamps.push(day)}
    if(day===7&&extraGemsOnD7)add(gems,"other",extraGemsOnD7)
    const attempts=tutorialOnly&&day===0?1:runs
    let daily=0,paidRuns=0
    const unit=Math.max(1,tick)*(hour>=11&&hour<13?m.brunch:1)
    const reward=Math.round(Math.min(score,c.rushMax)*unit)
    for(let i=0;i<attempts;i++){
      const remaining=Math.max(0,Math.floor((idle+online)*p.rushMainRatioCandidate)-daily)
      if(cap&&!remaining)break // practice gives no currency or progression
      daily+=cap?Math.min(remaining,reward):reward
      burn+=c.rushCost
      paidRuns++
      add(gems,'rush',c.rushGemThresholds.find(([threshold])=>score>=threshold)?.[1]??0)
    }
    if(!day&&paidRuns)add(energy,'goalRefund',c.rushCost)
    raw+=reward*attempts
    full+=paidRuns
    add(gold,'rush',daily)
    peakShare=Math.max(peakShare,daily/(idle+online+daily))
    if(cap)assert.ok(daily<=Math.floor((idle+online)*p.rushMainRatioCandidate))
    const progress={visit:visits,pet:pets,clean:cleans,rush:paidRuns}
    xp+=s.attendanceXp+visits*s.passXpPerSale+paidRuns*s.rushXp
    for(const a of p.missions)if(progress[a.id]>=a.goal){
      add(gems,'missions',a.gems)
      xp+=a.xp
    }
    xp=Math.min(xp,p.pass.length*p.passXp)
    while(levels.length<Math.floor(xp/p.passXp)){
      const row=p.pass[levels.length]
      grant('free',row.free)
      if(premium)grant('paid',row.paid)
      levels.push(day)
    }
    // Same order as #27, no forced calendar gates. Purchases affect tomorrow's yield.
    while(cart<p.purchases.length){
      const [,id,cost,key,increment,minShop]=p.purchases[cart]
      if(total(gold)-spent<cost)break
      assert.ok(f.shop>=minShop)
      spent+=cost;f[key]+=increment;unlock[id]=day;cart++
    }
    while(gemIndex<basket.length){
      const item=basket[gemIndex]
      if(f.shop<item.minShop||total(gems)-used<item.gems)break
      used+=item.gems;f.crew+=item.crew;unlock[item.id]=day;gemIndex++
    }
    assert.ok(total(energy)>=burn&&total(gold)>=spent&&total(gems)>=used)
  }
  return {active,levels,stamps,unlock,main,raw,full,
    rushShare:pct(gold.rush,main+gold.rush),maxDayPct:Number((peakShare*100).toFixed(2)),
    gold,gems,energy,spent,used,burn,issued:[total(gold),total(gems),total(energy)],
    balance:[total(gold)-spent,total(gems)-used,total(energy)-burn]}
}
const results={}
for(const [key,opts] of Object.entries(p.scenarios)){
  results[key]=simulate(opts)
  if(opts.runs)results[key+'Cap']=simulate({...opts,cap:true})
}
for(const [key,r] of Object.entries(results)){
  console.log(key,r.unlock.shop5,r.unlock.star??'-',r.unlock.strawberry??'-',r.levels[9]??"-",r.issued.join('/'),r.balance.join('/'),r.gold.rush,r.rushShare,r.maxDayPct)
}
const {free,pass,short,miss,light,noAlbum,coreTutorial}=results
assert.equal(c.rushSec,60)
assert.equal(c.rushCost*c.regenSec,900)
assert.equal(p.pass.length*p.passXp,1000)
assert.deepEqual(free.stamps,[3,8,14,20])
assert.deepEqual(miss.stamps,[3,9,16,23])
assert.equal(free.gems.album,110)
assert.equal(short.issued[1],900)
assert.equal(noAlbum.issued[1],830)
assert.equal(coreTutorial.full,1)
assert.equal(free.issued[1]-noAlbum.issued[1],110)
assert.deepEqual([free.unlock.star,pass.unlock.star,pass.unlock.strawberry],[27,11,20])
assert.deepEqual([free.unlock.shop5,pass.unlock.shop5],[7,6])
assert.equal(light.levels.length,9)
assert.deepEqual([free.levels[9],pass.levels[9],light.levels[8]],[9,9,29])
assert.deepEqual([pass.gold.paid,pass.gems.paid,pass.energy.paid],[58000,530,30])
assert.equal(results.themeFirst.unlock.star,undefined)
assert.equal(results.maximumCap.maxDayPct,20)
assert.ok(results.maximum.rushShare>50)
assert.equal(results.oneCap.gold.rush,results.one.gold.rush-113)
for(const [key,r] of Object.entries(results)){
  assert.equal(r.spent,181280)
  assert.equal(r.burn,c.rushCost*r.full)
  assert.equal(r.used,sum(p.gemBasket.filter(i=>i.id in r.unlock).map(i=>i.gems)))
  assert.deepEqual(r.balance,[r.issued[0]-181280,r.issued[1]-r.used,r.issued[2]-r.burn])
  assert.equal(r.main,r.gold.online+r.gold.idle)
  assert.equal(r.stamps.length,new Set(r.stamps).size)
  if(key.endsWith('Cap'))assert.ok(r.maxDayPct<=20 && r.rushShare<=20)
}
if(process.argv.includes('--sources')){
  const git=(ref,path)=>execFileSync('git',['show',ref+':'+path],{encoding:'utf8'})
  const prior=JSON.parse(git(p.refs.pacing,'docs/pacing-d30/pacing.json'))
  assert.deepEqual(p.purchases,prior.purchases)
  assert.deepEqual(c,prior.core)
  assert.deepEqual(s.goalGold,prior.scenario.goalGold)
  assert.equal(p.rushMainRatioCandidate,prior.scenario.dailyRushGoldPerMainGoldCandidate)
  const meta=git(p.refs.core,'www/js/data/meta.js')
  for(const [name,actual] of [['PASS',p.pass],['ATTEND',p.attendance],['MISSIONS',p.missions]]){
    const rows=meta.split('export const '+name+' = [')[1].split('];')[0].trim().split('\n')
    const parsed=JSON.parse('['+rows.join('').replace(/(\w+):/g,'"$1":').replaceAll("'",'"').replace(/,\s*$/,'')+']')
    assert.deepEqual(name==='MISSIONS'?parsed.map(({id,goal,xp,gems})=>({id,goal,xp,gems})):parsed,actual)
  }
  assert.match(git(p.refs.core,'www/js/core/rush.js'),/RUSH_SEC = 60;/)
  console.log('PASS: pinned #14 and #27 inputs')
}
const table=['|구매 항목|골드|최소 가게|무과금|패스|','|---|---:|---:|---:|---:|',
  ...p.purchases.map(([,id,cost,,,gate])=>'|'+[id,cost,gate,'D'+free.unlock[id],'D'+pass.unlock[id]].join('|')+'|')].join('\n')
if(process.argv.includes('--table'))console.log(table)
else assert.ok(readFileSync(file('README.md'),'utf8').includes(table),'unlock table drift')
if(process.argv.includes('--write'))writeFileSync(file('results.json'),'{\n'+Object.entries(results).map(([name,r])=>'  "' + name + '": '+JSON.stringify(r)).join(',\n')+'\n}\n')
else assert.deepEqual(results,read('results.json'))
assert.equal(Object.keys(results).length,24)
assert.equal(p.purchases.length,29)
assert.equal(free.main-results.noWeekend.main,3111)
assert.equal(results.evening.main-free.main,17590)
assert.deepEqual([short,free,results.long,miss,light,results.clean].map(r=>r.issued[1]),
  [900,940,955,680,470,1090])
assert.deepEqual([free.balance,pass.balance],[[1605731,40,240],[1841809,270,270]])
assert.equal(results.passThemeFirst.unlock.star,20)
assert.equal(results.themeFirst.unlock.strawberry,8)
assert.equal(results.passPlus20.unlock.shop5,5)
const doc=readFileSync(file('README.md'),'utf8')
for(const name of ['one','three','brunch','maximum']){
  const a=results[name], b=results[name+'Cap']
  const data=[a.gold.rush.toLocaleString('en-US'),a.rushShare.toFixed(2)+'%',
    a.maxDayPct.toFixed(2)+'%',b.gold.rush.toLocaleString('en-US'),b.rushShare.toFixed(2)+'%',
    b.full+' / '+a.full]
  assert.ok(doc.includes('|'+data.join('|')+'|'),name+' table drift')
}
console.log('PASS: 24 scenarios, 29 unlocks, resource balances and rush tables')
