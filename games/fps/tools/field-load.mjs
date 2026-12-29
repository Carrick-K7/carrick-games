// Optional cold-start measurement for matchbench.mjs. Hold the music and
// selected portrait until the first ten playable seconds have actually elapsed.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'

export async function fieldLoad(browser,url,prefix,weak=false){
 const p=await browser.newPage({viewport:{width:2560,height:1440},deviceScaleFactor:1})
 const files=[],held=[],errors=[]
 let release
 const gate=new Promise(resolve=>{release=resolve})
 try{
  const cdp=await p.context().newCDPSession(p)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:110,
   downloadThroughput:1250000,uploadThroughput:250000,connectionType:'cellular4g'})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',req=>{
   const file=new URL(req.url()).pathname.split('/art/')[1]
   if(file)files.push(file)
  })
  await p.route(/\/art\/(portrait14\.bin|intro\.mp3|[^/]+-cue\.mp3)\?v=/,async route=>{
   held.push(new URL(route.request().url()).pathname.split('/').at(-1))
   await gate
   await route.continue()
  })
  await p.addInitScript(weak=>{
   localStorage.setItem('breakwater-settings-v1',JSON.stringify({
    quality:2,kit:14,team:0,format:0,level:1,secondary:9,fps:0,music:42,volume:55,mute:false
   }))
   Object.defineProperty(navigator,'connection',{value:{downlink:10,effectiveType:weak?'3g':'4g',saveData:false}})
   document.addEventListener('click',e=>{
    if(e.target.closest('[data-do="play"]'))window.fieldClick=performance.now()
   },true)
  },weak)
  await p.goto(url)
  await p.evaluate(()=>{
   const loading=document.querySelector('#loading')
   const state=window.sample={frames:0,stable:true,startup:probe.startup}
   const observer=new MutationObserver(()=>{
    if(!loading.hidden||probe.mode!=='fight')return
    observer.disconnect()
    const v=probe.view,{p}=probe.round,{x,z}=p
    const ready=performance.now(),draw=v.draw.bind(v)
    state.ready=ready-window.fieldClick
    state.lobby=window.fieldClick
    state.soft=v.soft
    v.draw=(r,dt)=>{
     draw(r,dt)
     const g=v.held,d=g?.userData,now=performance.now()-window.fieldClick
     state.frames++
     if(Math.hypot(p.x-x,p.z-z)>.01)state.move??=now
     if(!g?.visible||d?.id!==14||[...v.guns.values()].filter(gun=>gun.visible).length!==1)state.stable=false
     if(d?.level===1||d?.level===2&&!state.high){
      const pose={now,position:g.position.toArray(),geometry:[d.iron,d.baseLength,d.L]}
      if(d.level===1)state.low=pose
      else state.high=pose
     }
    }
   })
   observer.observe(loading,{attributeFilter:['hidden']})
  })
  await p.locator('[data-do="play"]').click()
  await p.waitForFunction(()=>sample.low,null,{timeout:60000})
  await p.keyboard.down('w')
  await p.waitForFunction(()=>sample.move)
  await p.keyboard.up('w')
  await p.screenshot({path:prefix+'-low.jpg',quality:92})
  await p.waitForFunction(()=>performance.now()-window.fieldClick-sample.ready>=10000)
  assert(held.includes('portrait14.bin')&&held.some(name=>name.endsWith('.mp3')))
  release()
  await p.waitForFunction(()=>sample.high,null,{timeout:30000})
  await p.screenshot({path:prefix+'-high.jpg',quality:92})
  const result=await p.evaluate(()=>({...sample,error:probe.view.gl.getContext().getError()}))
  const {low,high}=result
  result.displacement=Math.hypot(...low.position.map((x,i)=>high.position[i]-x))
  await writeFile(prefix+'.json',JSON.stringify({...result,files,held,browser:browser.version()}))
  console.log('Ready, first movement and portrait (ms)',result.ready,result.move,high.now,'displacement',result.displacement)
  assert(!result.soft&&result.stable&&!result.error&&result.move<low.now)
  assert.deepEqual(high.geometry,low.geometry)
  assert(result.displacement<.008)
  assert.deepEqual(files.filter(file=>file.startsWith('portrait')),['portrait14.bin'])
  // The lobby itself may take more than 3.2 s on the same throttled
  // connection. Check exactly the archive selected at bootstrap. The
  // opening path resumes individual textures after the delayed portrait.
  const {compact,opening,startMs}=result.startup
  console.log('Lobby sample and texture path',startMs,opening?'opening':'compact')
  assert(compact&&Number.isFinite(startMs))
  assert.equal(opening,weak||startMs>=3200)
  assert.deepEqual(files.filter(name=>/^field-(mips|surfaces|gear|units|kit)\.bin$/.test(name)).sort(),
   ['field-gear.bin','field-kit.bin',opening?'field-mips.bin':'field-surfaces.bin','field-units.bin'])
  assert.deepEqual(errors,[])
 }finally{
  release()
  await p.close()
 }
}
