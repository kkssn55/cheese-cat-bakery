import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
const data=(path,mime)=>'data:'+mime+';base64,'+readFileSync(new URL(path,import.meta.url)).toString('base64')

test('render four main sprites and constrain choco eye edits',async()=>{
  const browser=await chromium.launch()
  try {
    const page=await browser.newPage()
    const sprites=['cheese','choco','calico','milk'].map(key=>
      [key,data('../www/assets/img/cats/'+key+'.png','image/png')])
    const result=await page.evaluate(async({sprites,layer,puppet})=>{
      const {createLayerRig,detailEyes,drawLayerCat}=await import(layer)
      const {RIGS,drawPuppet,rigSprite}=await import(puppet)
      const c=document.createElement('canvas')
      c.width=512;c.height=512
      const ctx=c.getContext('2d')
      let changed=0,rendered=0
      for(const [key,src] of sprites) {
        const im=new Image()
        im.src=src
        await im.decode()
        const sprite=rigSprite(im,{...RIGS[key],eyeShine:false})
        const rig=createLayerRig({dark:key==='choco'})
        const pixels=()=>sprite.getContext('2d').getImageData(0,0,im.width,im.height).data
        const before=pixels()
        detailEyes(sprite,rig.pose().eyes)
        const after=pixels()
        for(let i=0;i<after.length;i+=4){
          if(before[i]===after[i]&&before[i+1]===after[i+1]&&before[i+2]===after[i+2])continue
          const x=(i/4)%im.width+.5,y=Math.floor(i/4/im.width)+.5
          if(key!=='choco'||!RIGS[key].eyes.some(([u,v,r])=>Math.hypot(x-u,y-v)<=r))
            throw Error('Unexpected eye pixel '+key+' '+x+','+y)
          changed++
        }
        rig.stroke('behindEar',-.7)
        rig.update(.1)
        ctx.clearRect(0,0,512,512)
        drawLayerCat(ctx,drawPuppet,sprite,{x:60,y:60,w:im.width,h:im.height},rig.pose())
        if(ctx.getTransform().isIdentity&&ctx.getImageData(0,0,512,512).data.some(Boolean))rendered++
      }
      return {changed,rendered}
    },{sprites,layer:data('./layer-rig.mjs','text/javascript'),puppet:data('../www/js/game/puppet.js','text/javascript')})
    assert.equal(result.rendered,4)
    assert.ok(result.changed>0)
  } finally {await browser.close()}
})

test('Canvas draws real bread, urgent gauge, completion and oven in all modes',async()=>{
  const browser=await chromium.launch()
  try {
    const page=await browser.newPage()
    const result=await page.evaluate(async({service,bread})=>{
      const {createService,drawService}=await import(service)
      const im=new Image()
      im.src=bread
      await im.decode()
      const canvas=document.createElement('canvas')
      canvas.width=680;canvas.height=250
      const ctx=canvas.getContext('2d')
      const s=createService()
      const order={x:125,y:155,id:1,qty:2,want:'bun',patience:4,maxPatience:16}
      s.complete({...order,id:2,x:270})
      s.ovenReady(0,{breadId:'bun'})
      s.unlockSecond()
      s.update(.25)
      const opts={orders:[order],ovens:[{index:0,x:422,y:155},{index:1,x:585,y:155}]}
      const sample=[]
      for(const mode of [{},{lowPower:true},{reduced:true}]) {
        s.configure(mode)
        ctx.clearRect(0,0,680,250)
        const f=s.frame(opts)
        drawService(ctx,f,{bun:im})
        if(!ctx.getTransform().isIdentity||ctx.globalAlpha!==1)throw Error('Context leaked')
        const c=f.cards[0]
        sample.push([...ctx.getImageData(c.x+14,c.y+51,1,1).data])
        if(ctx.getImageData(c.x+25,c.y+24,1,1).data[0]===255 &&
          ctx.getImageData(c.x+25,c.y+24,1,1).data[1]===240)throw Error('Missing bread')
      }
      return {sample,png:canvas.toDataURL()}
    },{service:data('./service.mjs','text/javascript'),bread:data('../www/assets/img/breads/croissant.png','image/png')})
    for(const rgba of result.sample)assert.deepEqual(rgba,[173,51,37,255])
    if(process.env.POLISH_PREVIEW)console.log(result.png)
  } finally {await browser.close()}
})
