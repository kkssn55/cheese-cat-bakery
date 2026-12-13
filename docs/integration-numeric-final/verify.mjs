// Offline design audit, Node 24. No game, network or production data writes.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const path=f=>new URL(f,import.meta.url)
const read=f=>JSON.parse(readFileSync(path(f),'utf8'))
const p=read('model.json'), b=p.baseline, c=b.core, s=b.season
const {weights,bands}=p.candidates, v=p.validation, a=p.social
const sum=xs=>xs.reduce((n,x)=>n+x,0)
const L=p.live,F=p.final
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


// Each new slot depends only on its own score, server snapshot and index.
function goldForSlot(score,index,unit,budget){
  const x=curve(score), w=weights[index]
  const ceiling=Number(index<budget)+Math.floor(Math.max(0,budget-v.daily)*w*x/(weightSum*top))
  return Math.min(Math.max(1,Math.floor(unit*x*w/10000)),ceiling)
}
function settle(scores,unit,M){
  const B=Math.floor(M*b.rushMainRatioCandidate)
  let gold=0,gems=0,paid=0
  for(const x of scores){
    if(paid>=v.daily)break
    assert.ok(Number.isInteger(x)&&x>=1&&x<=v.maxPoints)
    gold+=goldForSlot(x,paid,unit,B)
    gems+=c.rushGemThresholds.find(([threshold])=>x>=threshold)?.[1]??0
    paid++
  }
  assert.ok(gold<=B)
  return {gold,gems,paid,xp:paid*s.rushXp}
}

function season({mode='off',score=127,n=0,brunch=false,paidPass=false,hours=8,
  pets=10,days=L.days,extras=true,projects=true,firstPets=pets,secondPass=paidPass,adLimit=Infinity,prior=false,delivery=false}={}){
  assert.ok(!(delivery&&projects))
  const spending=projects||delivery
  const priceCat=prior?L.newCat:F.newCat
  const plan=schedule(mode).list.slice(0,adLimit)
  let opening,cat=null,extra=0,skins=0,project=0,events=0,weekly=0,fest=0
  const milestones=[]
  const legacy=false,happy=false,build=true
  const levels={},homes={},zones={},growth={}
  let lv=1,love=0,count=0,spent=0,idx=0,adGold=0,adGems=0,blocked=0
  const need=l=>Math.round(40+30*(l-1)**1.5)
  let cart=0,gemIndex=0,wallet=0,jelly=0,energy=c.energyCap,xp=0,level=0
  let main=0,rush=0,paid=0,issued=0,issuedGems=0,rushGems=0,maxDay=0,passDay=null
  const f={shop:1,station:0,menu:0,decor:0,crew:0,neutral:0}, unlock={}
  function grant({gold=0,gems=0,energy:e=0}){
    wallet+=gold;issued+=gold;jelly+=gems;issuedGems+=gems;energy+=e
  }
  const scores=Array(n).fill(score)
  for(let d=0;d<s.days+days;d++){
    const day=d-s.days+1, live=day>0
    const strokes=live?pets:firstPets
    if(day===1){
      opening={wallet,jelly,issued,issuedGems,star:unlock.star??null,shop5:unlock.shop5??null,
        passDay,main,rush,adGold,adGems,zones:{...zones}}
      xp=level=0;passDay=null
    }
    const tower=unlock.tower!==undefined
    function add(points){
      if(lv===10)return
      love+=points
      while(lv<10&&love>=need(lv)){
        love-=need(lv++)
        levels[lv]=[d,count]
      }
    }
    const offlineCat=legacy?1:(1+.05*(lv-1))*(happy&&tower?1.1:1)
    let mood=happy?100:d?(tower?50:0):60
    if(!legacy&&tower)add(Math.min(60,Math.floor(hours*6)*2)*(happy?1.5:1))
    assert.ok(strokes<=s.visits&&strokes>=3)
    for(let i=0;i<strokes;i++){
      count++
      if([10,50,150].includes(count))homes[count]=d
      mood+=2
      if(!legacy)add(mood>=70?6:4)
    }
    const catRate=legacy?1:(1+.05*(lv-1))*(mood>=70?1.1:1)
    const tick=catRate*c.base*(1+c.shopStep*(f.shop-1))*(1+c.stationStep*f.station)*
      (1+c.menuStep*f.menu)*(1+f.decor)*(1+f.crew)*c.dirtyFloor
    const weekend=(d+s.startWeekdayISO-1)%7>=5
    const online=Math.floor(s.onlineSec/c.tickSec*tick*(weekend?b.multipliers.weekend:1))
    const idle=d?Math.floor(hours*3600/c.tickSec*tick/catRate*offlineCat):0
    const M=online+idle
    main+=M
    grant({gold:M})
    energy=Math.max(c.energyCap,energy)
    if(!d)grant({gold:sum(s.goalGold),gems:s.goalGems})
    grant(b.attendance[d%b.attendance.length])
    if(live){
      const album=L.album.find(([k])=>k===day)?.[1]??0
      const week=day<=28&&day%7===0?L.weekly:0
      const saturday=(d+s.startWeekdayISO-1)%7===5
      const festival=saturday&&fest<4*L.weekend?L.weekend:0
      events+=album;weekly+=week;fest+=festival
      grant({gems:album+week+festival})
    }else grant({gems:b.eventProposal.milestones.find(([k])=>k===d+1)?.[1]??0})
    const offers=plan.filter(x=>x.day===d&&x.ok).map(x=>x.slot)
    if(offers.length){
      const gold=offers.includes('offline')?Math.floor(idle*a.offline):0
      const gems=offers.includes('gems')?a.gems:0
      assert.ok(gold<=Math.floor(M*.06))
      adGold+=gold;adGems+=gems
      grant({gold,gems})
    }
    const r=settle(scores,Math.max(1,tick)*(brunch?c.brunch:1),M)
    rush+=r.gold;paid+=r.paid;rushGems+=r.gems
    maxDay=Math.max(maxDay,r.gold/(M+r.gold))
    energy-=r.paid*c.rushCost
    assert.ok(energy>=0)
    if(!d&&r.paid)energy+=c.rushCost
    grant(r)
    const progress={visit:s.visits,pet:strokes,clean:s.cleans,rush:r.paid}
    const before=xp
    xp+=s.attendanceXp+s.visits*s.passXpPerSale+r.xp
    for(const m of b.missions)if(progress[m.id]>=m.goal){xp+=m.xp;grant({gems:m.gems})}
    if(live||!prior)xp=Math.min(xp,before+(prior?L.xpLimit:F.xpDaily))
    xp=Math.min(xp,b.pass.length*b.passXp)
    while(level<Math.floor(xp/b.passXp)){
      const tier=b.pass[level++]
      grant(tier.free)
      if(live?secondPass:paidPass)grant(tier.paid)
    }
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

    if(build&&idx<p.zones.length&&d>=p.zones[idx][1]){
      const [id,,price]=p.zones[idx]
      if(cart===b.purchases.length&&wallet>=price+50000){
        wallet-=price;spent+=price;zones[id]=d;idx++
      }else blocked++
    }
    if(live){
      if(!cat&&day>=L.open&&gemIndex===b.gemBasket.length&&jelly>=priceCat){
        cat=day;jelly-=priceCat
      }
      if(spending&&idx===p.zones.length&&project<L.projects.length){
        const [at,cost]=L.projects[project]
        if(day>=at&&wallet>=cost+50000){
          wallet-=cost;spent+=cost;project++;milestones.push(day)
        }
      }
      // Optional one-time purchases from a finite catalogue after core unlocks.
      if(extras&&spending&&day>=21&&idx===p.zones.length&&extra<12&&wallet>=L.extraGold+300000+sum(L.projects.slice(project).map(x=>x[1]))){
        wallet-=L.extraGold;spent+=L.extraGold;extra++
      }
      if(extras&&cat&&skins<8&&jelly>=L.extraGems+150){
        jelly-=L.extraGems;skins++
      }
    }
    if([0,7,14,21,29].includes(d))growth[d]=[+tick.toFixed(3),M,wallet]
    assert.equal(wallet,issued-spent-sum(b.purchases.slice(0,cart).map(x=>x[2])))
    assert.equal(jelly,issuedGems-(cat?priceCat:0)-skins*L.extraGems-sum(b.gemBasket.slice(0,gemIndex).map(x=>x.gems)))
    assert.ok(wallet>=0&&jelly>=0&&maxDay<=.20)
  }
  const gold=issued-opening.issued,gems=issuedGems-opening.issuedGems
  const out={opening,gold,goldSpent:opening.wallet+gold-wallet,wallet,gems,
    gemSpent:opening.jelly+gems-jelly,jelly,star:unlock.star===undefined?null:Math.max(0,unlock.star-s.days+1),
    strawberry:unlock.strawberry===undefined?null:Math.max(0,unlock.strawberry-s.days+1),
    cat,pass:passDay===null?null:passDay-s.days+1,events,weekly,fest,
    ads:plan.filter(x=>x.day>=s.days&&x.day<s.days+days).length,
    bonus:[adGold-opening.adGold,adGems-opening.adGems],rush:rush-opening.rush,
    milestones,extra,skins,excess:wallet>gold*.35||jelly>=900,early:cat<L.open&&cat!==null||passDay!==null&&passDay<s.days+20}
  return out
}
// Local seconds since D0 00:00 KST. A rendered offer consumes attention even on failure.
const q=p.adPolicy, DAY=86400
function schedule(mode,week=q.weekLimit){
  const list=[]
  function offer(t,slot,outcome='success',context='safe',away=28800){
    const day=Math.floor(t/DAY),last=list.at(-1)
    const pair=list.slice(-2)
    if(pair.length===2&&pair.every(x=>!x.ok)&&t-last.t<7*DAY)return false
    if(day<1||context!=='safe'||!Object.hasOwn(q.slots,slot))return false
    if(slot==='offline'&&away<3600)return false
    if(last&&t-last.t<q.gap)return false
    if(list.filter(x=>x.day===day).length>=q.dayLimit||
       list.filter(x=>x.t>t-7*DAY).length>=week)return false
    if(list.some(x=>(x.ok&&t-x.t<q.afterSuccess)||
       (x.outcome==='decline'&&t-x.t<q.mute)||
       (x.slot===slot&&(x.day===day||t-x.t<q.slots[slot]))))return false
    list.push({t,slot,day,outcome,ok:outcome==='success'})
    return true
  }
  for(let d=0;d<61;d++){
    const t=d*DAY+15*3600
    if(mode==='off'||mode==='test')continue
    if(mode==='light'){
      if(d%7===1)offer(t,'offline')
      if(d%7===4)offer(t+360,'gems')
      continue
    }
    offer(t,'offline')
    offer(t+360,'gems')
  }
  return {list}
}
const cases={free:{},pass:{paidPass:true},light:{mode:'light'},active:{mode:'active'},
  returner:{firstPets:3},one:{n:1},max:{n:6,score:500,brunch:true},
  stack:{n:6,score:500,brunch:true,paidPass:true,mode:'active'},
  shortReturn:{days:28,firstPets:3},short:{days:28},long:{days:31},noDecor:{projects:false,extras:false}}
const baseline=Object.fromEntries(Object.entries(cases).map(([k,x])=>[k,season({...x,prior:true})]))
const out={}
for(const [k,opt] of Object.entries(cases)){
  const r=out[k]=season(opt)
  console.log(k,r.opening.wallet,r.opening.jelly,r.gold,r.goldSpent,r.wallet,r.gems,r.gemSpent,r.jelly,r.star,r.strawberry,r.cat,r.pass,r.extra,r.skins,r.ads,r.excess)
}
let pairs=0,runs=0
function check(r){
  assert.equal(r.excess,false)
  assert.equal(r.early,false)
  assert.ok(r.cat>=21&&r.cat<=28)
  assert.equal(r.pass,25)
  assert.deepEqual([r.events,r.weekly,r.fest],[50,40,20])
  assert.deepEqual(r.milestones,L.projects.map(x=>x[0]))
  runs++
}
for(const [name,r] of Object.entries(out))if(name!=='noDecor')check(r)
assert.ok(out.noDecor.excess)
function compare(x,y){
  for(const key of ['gold','gems']){
    const field=key==='gold'?'issued':'issuedGems'
    assert.ok(x.opening[field]+x[key]<=y.opening[field]+y[key],key)
  }
  for(const k of ['star','strawberry','cat','pass'])assert.ok(y[k]<=x[k],k)
  x.milestones.forEach((day,i)=>assert.ok(y.milestones[i]<=day))
  pairs++
}
for(const days of [28,30,31])for(const paidPass of [false,true]){
  const modes=['off','light','active']
  const grid=modes.map(mode=>Array.from({length:7},(_,n)=>{
    const r=season({mode,n,days,paidPass,brunch:true,score:500})
    check(r)
    return r
  }))
  for(let i=0;i<3;i++)for(let n=0;n<=6;n++){
    if(n)compare(grid[i][n-1],grid[i][n])
    if(i){
      assert.ok(grid[i][n].ads>grid[i-1][n].ads)
      compare(grid[i-1][n],grid[i][n])
    }
  }
}
let prev
for(let score=1;score<=500;score++){
  const r=season({score,n:6,brunch:true})
  check(r)
  if(prev)compare(prev,r)
  prev=r
}
// Same order of optional offers, one more completed view per simulation.
prev=null
for(let adLimit=0;adLimit<=schedule('active').list.filter(x=>x.day<60).length;adLimit++){
  const r=season({mode:'active',adLimit})
  check(r)
  if(prev)compare(prev,r)
  prev=r
}
// Server-owned completion and ownership sets, simulated atomic commit.
const receipts=new Map(),owned=new Set()
const done=new Set(['week/1','album/7','pass/paid/1','cat/star'].map(k=>'A/S2/'+k))
function claim({user,seasonId='S2',kind,id,now=1,premium=false,crash=false}){
  const target=[seasonId,kind,id].join('/'),key=user+'/'+target
  if(receipts.has(key))return 'replay'
  if(!done.has(key)||now<0||now>=30*DAY||kind==='pass/paid'&&!premium)return 'reject'
  const item=user+'/'+id
  if(kind==='cat'&&owned.has(item))return 'owned'
  if(crash)return 'rollback'
  receipts.set(key,true)
  if(kind==='cat')owned.add(item)
  return 'commit'
}
const req={user:'A',kind:'week',id:1}
assert.equal(claim({...req,crash:true}),'rollback')
assert.equal(receipts.size,0)
assert.equal(claim(req),'commit')
assert.equal(claim({...req,now:31*DAY}),'replay')
assert.equal(claim({...req,user:'B'}),'reject')
assert.equal(claim({...req,kind:'album',id:7,now:30*DAY}),'reject')
assert.equal(claim({...req,seasonId:'S1'}),'reject')
assert.equal(claim({...req,kind:'pass/paid'}),'reject')
assert.equal(claim({...req,kind:'pass/paid',premium:true}),'commit')
owned.add('A/star')
assert.equal(claim({...req,kind:'cat',id:'star'}),'owned')
assert.equal(claim({...req,kind:'album',id:7}),'commit')
assert.equal(receipts.size,3)
if(process.argv.includes('--sources')){
  const get=(ref,f)=>execFileSync('git',['show',ref+':'+f],{encoding:'utf8'})
  const load=(ref,f)=>JSON.parse(get(ref,'docs/'+f+'.json'))
  const {final,...original}=p
  assert.deepEqual(original,load(F.season2,'season2-liveops/model'))
  assert.deepEqual(baseline,load(F.season2,'season2-liveops/results').cases)
  assert.equal(get(F.head,'www/js/core/rush.js'),get(q.game,'www/js/core/rush.js'))
  for(const [file,parts] of Object.entries({
    'platform/ads':['nativeRewarded(placement)','return true;', "owns('removeAds')"],
    'ui/ui':["showRewarded('offline_double')",'give(2)','S.gold += gold * mult'],
    'game/meta':['showRewarded(kind)','addPassXp(20)',"id === 'sell'"],
    'game/world':["'visit', 1","'sell', 1",'AD_LIMIT.guest'],
    'game/online':['LIKE_DAILY = 5','LIKE_GOLD_SEC = 60',"grant({ gold }, 'like')"],
    'data/meta':['energy: 3, gems: 3, boost: 5, guest: 3','AD_GEMS = 10','ENERGY_MAX = 30','MINI_COST = 5','PASS_XP = 100'],
    'ui/ovenrush':['Math.round(points * rushUnit(st))','addPassXp(20)'],
    'core/idle':['TICK_SEC = 8','TICK_BASE = 1','decorBest(S)','8 * 60 * 60'],
    'data/goals':["id: 'rush'",'S.stats.rush'],
    'data/town_content':['ZONE_UNLOCK','homes_clothesline']
  }))for(const part of parts)assert.ok(get(F.head,'www/js/'+file+'.js').includes(part),part)
  const {live,...base}=original
  assert.deepEqual(base,load(L.ads,'rewarded-ad-pacing/model'))
  const old=load(L.ads,'rewarded-ad-pacing/results')
  const town=load(q.village,'village-affection/results')
  for(const [k,r] of Object.entries({free:old.off,active:old.active,light:old.light,pass:town.pass,max:old.maxoff}))
    for(const [key,value] of Object.entries(baseline[k].opening))assert.deepEqual(value,r[key])
  const s1=load(p.refs.season,'season1-economy/season')
  for(const [key,value] of Object.entries(b))assert.deepEqual(value,s1[key])
  const policy=load(p.refs.social,'reward-social/policy')
  assert.deepEqual(policy.baseline,b)
  assert.equal(policy.ads.globalCooldownSec,q.afterSuccess)
  const rush=load(p.refs.rush,'rush-reward/model')
  assert.deepEqual(rush.candidates,p.candidates)
  assert.deepEqual(rush.validation,v)
  for(const [file,part] of [['game/meta','S.pass.season !== seasonKey()'],['data/meta','PASS_XP = 100;'],['core/rush','RUSH_SEC = 60;']])
    assert.ok(get(q.game,'www/js/'+file+'.js').includes(part))
  assert.deepEqual([policy.social.minDwellSec,policy.social.cooldownSec,policy.ads.goldToMainMax],
    [F.visitWait,F.visitCooldown,F.adDailyGoldRatio])
  console.log('PASS #14 #29 #31 #33 #35 #38 #40')
}
// A displayed success flag never authorizes a credit. Server-owned inputs only.
const seen=new Set()
function bonus({ready=F.adReady,verified=false,entitled=false,tx,id,amount,remaining}){
  if(!(entitled||(ready&&verified&&tx))||!id||seen.has('id/'+id)||seen.has('tx/'+tx))return 0
  if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(remaining)||amount>remaining)return 0
  seen.add('id/'+id)
  if(!entitled)seen.add('tx/'+tx)
  return amount
}
const ad={tx:'proof',id:'settlement',amount:50,remaining:60}
assert.equal(bonus({...ad,success:true}),0)
assert.equal(bonus({...ad,verified:true}),0)
assert.equal(bonus({...ad,ready:true}),0)
const verified={...ad,ready:true,verified:true}
assert.equal(bonus({...verified,remaining:49}),0)
assert.equal(bonus(verified),50)
assert.equal(bonus({...verified,id:'other'}),0)
assert.equal(bonus({...verified,tx:'other'}),0)
assert.equal(bonus({...ad,id:'remove',tx:null,entitled:true}),50)
assert.equal(bonus({...ad,id:'remove',tx:null,entitled:true}),0)
const delivery=season({projects:false,delivery:true,extras:false})
assert.throws(()=>season({delivery:true}))
assert.equal(delivery.goldSpent,3100000)
assert.equal(delivery.wallet,out.noDecor.wallet-delivery.goldSpent)
assert.ok(!delivery.excess)
assert.equal(baseline.shortReturn.jelly,10)
assert.equal(out.shortReturn.jelly,85)
assert.ok(out.shortReturn.jelly-b.missions.reduce((n,m)=>n+m.gems,0)>=60)
for(const r of Object.values(out))assert.equal(r.opening.passDay,24)
const result={runs,pairs,baseline,cases:out,delivery}
if(process.argv.includes('--write'))writeFileSync(path('results.json'),JSON.stringify(result,null,2)+'\n')
else assert.deepEqual(read('results.json'),result)
console.log({runs,pairs})
