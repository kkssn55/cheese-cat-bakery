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

function season({plan=[],double=false,score=127,n=0,brunch=false,view=false,paidPass=false,hours=8,
  pets=10,legacy=false,visitBonus=false,build=true,happy=false}={}){
  const method='slots', levels={},homes={},zones={},growth={}
  let lv=1,love=0,count=0,spent=0,idx=0,adGold=0,adGems=0,blocked=0
  const need=l=>Math.round(40+30*(l-1)**1.5)
  let cart=0,gemIndex=0,wallet=0,jelly=0,energy=c.energyCap,xp=0,level=0
  let main=0,rush=0,paid=0,issued=0,issuedGems=0,rushGems=0,maxDay=0,passDay=null
  const f={shop:1,station:0,menu:0,decor:0,crew:0,neutral:0}, unlock={}
  function grant({gold=0,gems=0,energy:e=0}){
    wallet+=gold;issued+=gold;jelly+=gems;issuedGems+=gems;energy+=e
  }
  const scores=Array(n).fill(score)
  for(let d=0;d<s.days;d++){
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
    assert.ok(pets<=s.visits&&pets>=3)
    for(let i=0;i<pets;i++){
      count++
      if([10,50,150].includes(count))homes[count]=d
      mood+=2
      if(!legacy)add(mood>=70?6:4)
    }
    const cat=legacy?1:(1+.05*(lv-1))*(mood>=70?1.1:1)
    const tick=cat*c.base*(1+c.shopStep*(f.shop-1))*(1+c.stationStep*f.station)*
      (1+c.menuStep*f.menu)*(1+f.decor)*(1+f.crew)*c.dirtyFloor
    const weekend=(d+s.startWeekdayISO-1)%7>=5
    const online=Math.floor(s.onlineSec/c.tickSec*tick*(weekend?b.multipliers.weekend:1))
    const idle=d?Math.floor(hours*3600/c.tickSec*tick/cat*offlineCat):0
    const M=online+idle
    main+=M
    grant({gold:M})
    energy=Math.max(c.energyCap,energy)
    if(!d)grant({gold:sum(s.goalGold),gems:s.goalGems})
    grant(b.attendance[d%b.attendance.length])
    grant({gems:b.eventProposal.milestones.find(([k])=>k===d+1)?.[1]??0})
    const offers=plan.filter(x=>x.day===d&&x.ok).map(x=>x.slot)
    if(offers.length){
      const gold=offers.includes('offline')?Math.floor(idle*(double?1:a.offline)):0
      const gems=offers.includes('gems')?a.gems:0
      if(!double)assert.ok(gold<=Math.floor(M*.06))
      adGold+=gold;adGems+=gems
      grant({gold,gems})
    }
    if((view||visitBonus)&&d){
      const visit=Math.min(Math.floor(M*a.visitRatio),a.visits*Math.min(a.perVisitMax,Math.floor(tick*a.visitSec/c.tickSec)))
      const gold=view?Math.floor(idle*a.offline):0
      const gems=view&&(d-1)*86400%a.gemsCooldownSec===0?a.gems:0
      adGold+=gold;adGems+=gems
      grant({gold:gold+(visitBonus?visit:0),gems})
    }
    const r=settle(method,scores,Math.max(1,tick)*(brunch?c.brunch:1),M)
    rush+=r.gold;paid+=r.paid;rushGems+=r.gems
    maxDay=Math.max(maxDay,r.gold/(M+r.gold))
    energy-=r.paid*c.rushCost
    assert.ok(energy>=0)
    if(!d&&r.paid)energy+=c.rushCost
    grant(r)
    const progress={visit:s.visits,pet:pets,clean:s.cleans,rush:r.paid}
    xp+=s.attendanceXp+s.visits*s.passXpPerSale+r.xp
    for(const m of b.missions)if(progress[m.id]>=m.goal){xp+=m.xp;grant({gems:m.gems})}
    xp=Math.min(xp,b.pass.length*b.passXp)
    while(level<Math.floor(xp/b.passXp)){
      const tier=b.pass[level++]
      grant(tier.free)
      if(paidPass)grant(tier.paid)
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
    if([0,7,14,21,29].includes(d))growth[d]=[+tick.toFixed(3),M,wallet]
    assert.equal(wallet,issued-spent-sum(b.purchases.slice(0,cart).map(x=>x[2])))
    assert.equal(jelly,issuedGems-sum(b.gemBasket.slice(0,gemIndex).map(x=>x.gems)))
    assert.ok(wallet>=0&&jelly>=0&&maxDay<=.20)
  }
  return {issued,spentGold:issued-wallet,wallet,issuedGems,spentGems:issuedGems-jelly,jelly,
    main,rush,paid,adGold,adGems,shop5:unlock.shop5??null,star:unlock.star??null,passDay,
    zones,blocked,count,levels,homes,growth,excessGold:wallet>issued*.35,excessGems:jelly>=900,
    early:levels[10]?.[0]<21||zones.homes<24}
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
  for(let d=0;d<30;d++){
    const t=d*DAY+15*3600
    if(mode==='off'||mode==='test')continue
    if(mode==='light'){
      if(d%7===1)offer(t,'offline')
      if(d%7===4)offer(t+360,'gems')
      continue
    }
    const result=mode==='decline'?'decline':mode==='fail'?'failure':'success'
    offer(t,'offline',result)
    offer(t+180,'rush',result,'playing')
    if(mode!=='double')offer(t+360,'gems',result)
    if(mode==='all')offer(t+540,'preview')
    if(mode==='album')offer(t+540,'photo')
  }
  return {list,offer}
}
const {offer}=schedule('test')
assert.ok(!offer(0,'offline'))
for(const state of ['intro','playing','petting','drag','inertia'])assert.ok(!offer(DAY,'rush','success',state))
assert.ok(!offer(DAY,'offline','success','safe',3599))
assert.ok(offer(DAY,'offline'))
assert.ok(!offer(DAY+299,'rush'))
assert.ok(offer(DAY+300,'rush'))
assert.ok(!offer(DAY+600,'photo'))
assert.ok(offer(2*DAY,'photo','decline'))
assert.ok(!offer(3*DAY-1,'preview'))
assert.ok(offer(3*DAY,'preview'))
assert.ok(!offer(3*DAY+300,'photo'))
assert.ok(offer(4*DAY,'photo'))
const midnight=schedule('test').offer
assert.ok(midnight(2*DAY-60,'gems'))
assert.ok(!midnight(2*DAY,'offline'))
assert.ok(!midnight(3*DAY,'gems'))
assert.ok(midnight(4*DAY-60,'gems'))

const out={}
function simulate(name,mode,week,opts={}){
  const {list}=schedule(mode,week)
  const r=season({...opts,plan:list,double:mode==='double'})
  const peak=Math.max(0,...list.map(x=>list.filter(y=>y.t<=x.t&&y.t>x.t-7*DAY).length))
  const watched=list.filter(x=>x.ok).length
  const split=Object.fromEntries(Object.keys(q.slots).map(k=>[k,list.filter(x=>x.ok&&x.slot===k).length]))
  out[name]={offers:list.length,watched,split,minutes:watched*q.seconds/60,peak,
    risk:peak>8||watched*q.seconds>30*s.onlineSec*.06,...r}
  return r
}
for(const mode of ['off','light','active','decline','fail','all'])simulate(mode,mode)
simulate('album','album')
simulate('prior','active',99)
simulate('double','double',99)
simulate('dense','all',99)
for(const [name,opts] of Object.entries({one:{n:1},max:{n:6,score:500,brunch:true}})){
  for(const mode of ['off','light','active'])simulate(name+mode,mode,8,opts)
}
for(const prefix of ['','one','max']){
  let prev=out[prefix+'off']
  for(const mode of ['light','active']){
    const r=out[prefix+mode]
    for(const k of ['issued','issuedGems','paid','rush'])assert.ok(r[k]>=prev[k],k)
    for(const k of ['shop5','star','passDay'])assert.ok(r[k]<=prev[k],k)
    for(const k in prev.zones)assert.ok(r.zones[k]<=prev.zones[k])
    assert.deepEqual(r.levels,prev.levels)
    assert.ok(r.peak<=8&&r.issued<=out[prefix+'off'].issued*1.08)
    prev=r
  }
}
for(const name of ['fail','decline'])for(const k of ['issued','issuedGems','zones','star'])
  assert.deepEqual(out[name][k],out.off[k])
assert.ok(out.double.issued>out.off.issued*1.5)
assert.equal(out.prior.watched,44)
assert.equal(out.dense.watched,58)
assert.ok(out.dense.risk&&!out.active.risk)
for(const [k,r] of Object.entries(out))console.log(k,r.offers,r.watched,r.minutes,r.peak,r.issued,r.issuedGems,r.star,r.shop5,r.zones.homes,r.adGold,r.adGems)

// Pure reference transition. Only trusted settlement code supplies verified=true.
function ledger(){
  const closed=new Set(),transactions=new Set(),receipts=new Map()
  let pending=null,balance=0,paid=0
  function reserve(id,uid,amount,t){
    if(closed.has(id)||pending||paid>=q.dayLimit||receipts.has(id)||amount<=0)return false
    pending={id,uid,amount,t}
    return true
  }
  function finish({id,uid,tx,verified,t,status}){
    if(receipts.has(id))return receipts.get(id).uid===uid?'replay':'reject'
    if(!pending||id!==pending.id||uid!==pending.uid||t<pending.t)return 'reject'
    if(t-pending.t>=DAY||['cancel','noFill','failed'].includes(status)){
      closed.add(id)
      pending=null
      return 'released'
    }
    if(!verified||status!=='complete'||!tx||transactions.has(tx))return 'pending'
    transactions.add(tx)
    receipts.set(id,pending)
    balance+=pending.amount
    paid++
    pending=null
    return 'paid'
  }
  return {reserve,finish,state:()=>[balance,paid]}
}
const l=ledger()
const proof={id:'a',uid:'u',tx:'1',verified:true,t:60,status:'complete'}
for(const status of ['noFill','cancel','failed']){
  assert.ok(l.reserve(status,'u',2,0))
  assert.equal(l.finish({...proof,id:status,status}),'released')
  assert.equal(l.finish({...proof,id:status}),'reject')
  assert.ok(!l.reserve(status,'u',2,61))
}
assert.ok(l.reserve('a','u',2,0))
assert.ok(!l.reserve('parallel','u',2,0))
assert.equal(l.finish({...proof,uid:'other'}),'reject')
assert.equal(l.finish({...proof,verified:false}),'pending')
assert.deepEqual(l.state(),[0,0])
assert.equal(l.finish({...proof,amount:999}),'paid')
assert.equal(l.finish(proof),'replay')
assert.deepEqual(l.state(),[2,1])
assert.ok(l.reserve('b','u',5,600))
assert.equal(l.finish({...proof,id:'b',t:700}),'pending')
assert.equal(l.finish({...proof,id:'b',tx:'2',t:800}),'paid')
assert.deepEqual(l.state(),[7,2])
assert.ok(!l.reserve('c','u',5,1200))
const expired=ledger()
expired.reserve('a','u',2,0)
assert.equal(expired.finish({...proof,t:DAY}),'released')
assert.deepEqual(expired.state(),[0,0])
assert.ok(out.all.adGold<out.active.adGold&&out.all.adGems<out.active.adGems)
// Reprice a single post-run offer against an unchanged six-run ledger.
let boost=0
for(const [d,[tick,M]] of Object.entries(out.maxoff.growth)){
  if(+d===0)continue
  const budget=Math.floor(M*b.rushMainRatioCandidate)
  const gold=Array.from({length:6},(_,i)=>goldForSlot(500,i,tick*c.brunch,budget))
  boost+=Number(sum(gold)+Math.floor(gold[0]*.10)>budget)
}
assert.equal(boost,4)
assert.ok(out.album.adGems<out.active.adGems)
if(process.argv.includes('--sources')){
  const get=(ref,file)=>execFileSync('git',['show',ref+':'+file],{encoding:'utf8'})
  const json=(ref,file)=>JSON.parse(get(ref,'docs/'+file+'.json'))
  const base=json(q.village,'village-affection/model')
  const {adPolicy,...copy}=p
  assert.deepEqual(base,copy)
  const prior=json(q.village,'village-affection/results')
  for(const [key,ref] of Object.entries({off:'free',prior:'ads',oneoff:'one',maxoff:'max'}))
    for(const k of Object.keys(prior[ref]))assert.deepEqual(out[key][k],prior[ref][k])
  const policy=json(p.refs.social,'reward-social/policy').ads
  assert.deepEqual([q.dayLimit,q.afterSuccess,q.mute,q.slots.offline,q.slots.gems,a.offline,a.gems],
    [policy.maxDaily,policy.globalCooldownSec,policy.declineMuteSec,policy.slots.offline.cooldownSec,
     policy.slots.gems.cooldownSec,policy.slots.offline.bonusRate,policy.slots.gems.amount])
  const rush=json(p.refs.rush,'rush-reward/model')
  for(const k of ['candidates','validation','baseline'])assert.deepEqual(rush[k],p[k])
  for(const [file,fragment] of [['ui/ui',"showRewarded('offline_double')"],['game/meta','showRewarded(kind)'],
    ['platform/ads','return true;'],['core/rush','RUSH_SEC = 60;']])
    assert.ok(get(q.game,'www/js/'+file+'.js').includes(fragment))
  console.log('PASS #14 #31 #33 #35')
}
if(process.argv.includes('--write'))writeFileSync(path('results.json'),JSON.stringify(out,null,2)+'\n')
else assert.deepEqual(read('results.json'),out)
console.log('PASS 16 scenarios, exposure limits, economy, settlement')
