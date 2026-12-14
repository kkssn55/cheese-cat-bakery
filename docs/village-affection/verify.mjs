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

function season({score=127,n=0,brunch=false,view=false,paidPass=false,hours=8,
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
const scenarios={free:{},pass:{paidPass:true},ads:{view:true},light:{pets:3,hours:2},
  frequent:{pets:20},happy:{pets:20,happy:true},one:{n:1},skilled:{n:6,score:172,brunch:true},
  max:{n:6,score:500,brunch:true},stack:{n:6,score:500,brunch:true,view:true,paidPass:true,visitBonus:true}}
const out=Object.fromEntries(Object.entries(scenarios).map(([k,x])=>[k,season(x)]))
for(const [key,x] of Object.entries(scenarios)){
  const r=out[key],control=season({...x,build:false})
  for(const field of ['shop5','star','issued','issuedGems','levels'])assert.deepEqual(r[field],control[field])
}
for(const key of ['free','pass','ads']){
  const r=out[key]
  assert.equal(Object.keys(r.zones).length,5)
  assert.ok(!r.early&&!r.excessGold&&!r.excessGems)
  assert.deepEqual(r.homes,{10:0,50:4,150:14})
}
function compare(low,high){
  for(const k of ['issued','issuedGems','rush','paid'])assert.ok(high[k]>=low[k],k)
  for(const [k,d] of Object.entries(low.zones))assert.ok(high.zones[k]<=d)
  for(const [k,[d]] of Object.entries(low.levels))assert.ok(high.levels[k][0]<=d)
}
for(const k of ['ads','pass'])compare(out.free,out[k])
for(let pets=3;pets<20;pets++)compare(season({pets}),season({pets:pets+1}))
for(let score=1;score<500;score++){
  const run=score=>season({n:6,brunch:true,score})
  compare(run(score),run(score+1))
}
assert.ok(out.stack.excessGems&&out.stack.excessGold&&out.frequent.early)
if(process.argv.includes('--sources')){
  const get=(ref,name)=>execFileSync('git',['show',ref+':'+name],{encoding:'utf8'})
  const load=(ref,name)=>JSON.parse(get(p.refs[ref],name))
  const old=load('rush','docs/rush-reward/model.json')
  for(const k of ['baseline','social','candidates','validation'])assert.deepEqual(old[k],p[k])
  assert.deepEqual(load('pacing','docs/pacing-d30/pacing.json').purchases,b.purchases)
  const seasonData=load('season','docs/season1-economy/season.json')
  for(const [k,x] of Object.entries(b))assert.deepEqual(seasonData[k],x)
  assert.deepEqual(load('social','docs/reward-social/policy.json').baseline,b)
  const paired=load('rush','docs/rush-reward/results.json').paired
  for(const [name,x] of Object.entries({free:{},one:{n:1},brunch:scenarios.skilled,maximum:scenarios.max})){
    for(const view of [true,false]){
      const r=season({...x,legacy:true,view,visitBonus:view,build:false})
      const expected=paired[name][view?'slotsWithSocial':'slots']
      for(const k of ['issued','issuedGems','main','rush','paid','star','shop5'])assert.equal(r[k],expected[k])
    }
  }
  for(const [file,fragments] of Object.entries({
    'core/idle':['TICK_SEC = 8;','TICK_BASE = 1;','0.05 * (S.cat.level - 1)'],
    'core/rules':['PET_LOVE = 4;','CAT_MAX_LV = 10;','40 + 30 * (lv - 1) ** 1.5'],
    'game/world':['addMood(2)','Math.min(60, Math.floor(r.sec / 600) * 2)'],
    'data/town_content':['homes_mailboxes','homes_garden','homes_clothesline',...p.zones.map(z=>z[0]+':')],
    'core/rush':['RUSH_SEC = 60;']
  }))for(const f of fragments)assert.ok(get(p.refs.game,'www/js/'+file+'.js').includes(f),f)
  console.log('PASS #14 #27 #29 #31 #33')
}
if(process.argv.includes('--write'))writeFileSync(path('results.json'),JSON.stringify(out,null,2)+'\n')
else assert.deepEqual(read('results.json'),out)
console.log('PASS 10 ledgers, 10 controls, 499 score and 17 pet comparisons')
