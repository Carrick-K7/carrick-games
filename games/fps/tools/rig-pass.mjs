// Record the actual first-person upgrade, with all transfers completed in
// controlled order. No external requests, saves or gameplay changes.
import {chromium} from '@playwright/test'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join,extname} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [label,...args]=process.argv.slice(2)
assert(/^[a-zA-Z0-9][a-zA-Z0-9_-]+$/.test(label||''),'Specify a new name for this capture')
const option=(name,def)=>args.find(a=>a.startsWith('--'+name+'='))?.split('=').slice(1).join('=')??def
const soft=args.includes('--cpu'),memory=args.includes('--cycles')
const screens=args.includes('--screens'),recover=args.includes('--recover')
const finish=args.includes('--finish'),reference=args.includes('--direct')
if(finish)assert(!soft&&!memory,'Map delivery requires a separate GPU run')
if(reference)assert(finish)
if(recover)assert(memory&&!finish&&!screens,'Use --recover with --cycles only')
if(screens)assert(!soft&&!memory&&!finish,'Use --screens alone')
const selected=option('only','14,5,3,20').split(',').map(Number)
const [width,height]=option('screen','1920x1080').split('x').map(Number)
assert(width>=400&&width<=3840&&height>=330&&height<=2400)
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const version=(await readFile(new URL('../VERSION',import.meta.url),'utf8')).trim()
const directory=fileURLToPath(new URL('../../../.ci/fps-study/',import.meta.url))
const out=join(directory,label)
await mkdir(directory,{recursive:true})
await mkdir(out)
const origin='http://127.0.0.1:'+Number(process.env.CG_PREVIEW_PORT||47329)
const mime={'.js':'text/javascript','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'}
const browser=await chromium.launch({executablePath:process.env.FPS_CHROME||undefined,headless:true,
 args:['--disable-background-networking','--mute-audio',...soft?['--disable-webgl']:
  ['--enable-gpu','--disable-software-rasterizer','--enable-webgl',...process.platform==='win32'?['--use-angle=d3d11']:[]]]})
try{
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,serviceWorkers:'block'})
 const errors=[]
 const paused=new Map()
 const damaged=new Set(recover?['/art/ground.webp','/art/ripstop.webp','/art/patina.webp']:[])
 const restored=[],requests=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/INVALID_|GL_ERROR|X4000:|uninitialized variable/i.test(m.text()))errors.push(m.text().slice(0,500))})
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.origin!==origin)return route.abort()
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'})
  if(!/^\/(?:art\/|vendor\/)?[\w.-]+\.(?:js|webp|jpg|bin|png)$/.test(url.pathname))return route.abort()
  if(recover&&url.pathname.startsWith('/art/'))requests.push(url.pathname)
  if(damaged.delete(url.pathname)){
   restored.push(url.pathname)
   return route.fulfill({contentType:'image/webp',body:'truncated'})
  }
  const pause=paused.get(url.pathname)
  if(pause)await pause
  return route.fulfill({path:join(root,url.pathname.slice(1)),contentType:mime[extname(url.pathname)]||'application/octet-stream'})
 })
 await page.goto(origin)
 const info=await page.evaluate(async({version,soft,antialias,finish,reference,recover})=>{
  const load=name=>import('/'+name+'.js?v='+version)
  const [{Round},{Display},{prepare,detailFor,refineRig,refineField},{groupIndex,galleryItems},
   {customize,fullMask,pickAttachment},{rigState}]=await Promise.all(
    ['sim','render','preparation','loadout','attachments','rig-detail'].map(load))
  let seed=23233
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const art=await prepare(finish?'catalog':recover?'play':'field')
  const canvas=document.querySelector('canvas'),gl=soft?null:canvas.getContext('webgl2',
   {antialias,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'})
  if(!gl&&!soft)throw Error('No WebGL 2 hardware renderer')
  const config={quality:2,brightness:75,shake:0,fov:66,seed:771,kit:14,format:0,team:0}
  const r=new Round(config),view=new Display(canvas,gl,art,r,config)
  view.saveData=true
  // Other maps may finish downloading during a transition. Follow the
  // actual framebuffer copies, including their deletion from this GL
  // context. A change in the renderer's aggregate count cannot prove it.
  const copies=new Set()
  let allocations=0
  if(gl){
   const capture=view.gl.copyFramebufferToTexture.bind(view.gl)
   view.gl.copyFramebufferToTexture=(map,...args)=>{
    capture(map,...args)
    const handle=view.gl.properties.get(map).__webglTexture
    if(!map.isFramebufferTexture||!handle||!gl.isTexture(handle))
     throw Error('Missing framebuffer copy')
    if(!copies.has(handle)){allocations++;copies.add(handle)}
   }
  }
  Object.assign(r.p,{x:5,z:24,y:0,climb:null,ride:false,hp:100,yaw:-.41,pitch:.055,moving:0})
  Object.assign(r,{time:7,launcher:false,units:[r.p],throwTime:0,cook:0,reload:0,ads:0,sprint:0,
   swap:0,channel:0,cycleLeft:0,cool:0,pauseLeft:0})
  function draw(dt){
   // Rotation and time stay fixed. Regenerate the world shadows every
   // sample too, independently of the number of idle frames before it.
   if(finish)view.gl.shadowMap.needsUpdate=true
   view.draw(r,dt)
   if(gl){const code=gl.getError();if(code)throw Error('GL error '+code)}
   const a=view.held
   if(!a.visible||Array.from(view.guns.values()).filter(g=>g.visible).length!==1)
    throw Error('Ambiguous foreground')
   const info=view.gl.info
   for(const handle of copies)if(!gl.isTexture(handle))copies.delete(handle)
   return {copies:copies.size,allocations,id:a.userData.id,level:a.userData.level,stage:a.userData.rigStage,
    age:view.change?.age,visible:a.visible,count:view.guns.size,parents:view.vm.children.length,
    width:canvas.width,height:canvas.height,programs:info?.programs.length,...info?.memory}
  }
  function select(id){
   r.items[r.slot=groupIndex(id)]=id
   const mask=r.mods[id]=pickAttachment(id,fullMask(id),1,'vmx')
   r.arsenal[id]=customize(id,mask)
   r.supply[r.slot]=r.gun.mag
  }
  let original
  window.setScreen=quality=>{
   view.cfg.quality=quality
   for(let i=0;i<4;i++)draw(1/60)
   original??=view.held
   if(original!==view.held||gl.isContextLost())throw Error('Display reset')
   const point=view.cam.position.clone().set(0,0,-1).applyMatrix4(view.cam.matrixWorld)
   const centre=view.project(point.x,point.y,point.z).slice(0,2).map(v=>Math.round(v*2)/2)
   return {w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,aspect:view.cam.aspect,centre}
  }
  window.draw=draw
  window.select=select
  window.upgrade=async(id,arms=false)=>{
   if(!await (arms?refineRig(id):detailFor(id)))throw Error('Could not fetch detail')
   const before=view.held
   r.ads=.51
   draw(1/60)
   if(view.held!==before)throw Error('Substituted during aim')
   r.ads=0
   return rigState(art.meshes)
  }
  window.grab=()=>canvas.toDataURL().split(',')[1]
  window.cycles=async()=>{
   for(const id of galleryItems)if(!await detailFor(id))throw Error('Missing portrait '+id)
   const records=[]
   for(let i=0;i<10;i++){
    let row
    for(const id of galleryItems){
     select(id)
     row=draw(.016)
     if(row.age!==undefined||row.level!==2||row.stage!==3)throw Error('Unstable rig '+id)
    }
    records.push(row)
   }
   return records
  }
  if(finish){
   const {propDetail,propAtlas}=await load('preparation')
   const {finishProp}=await load('collection')
   // Start with both portraits and all common materials. Isolate only
   // the arrival of the linear channels, in the actual weapon pass.
   const props=[0,5]
   await Promise.all(props.map(detailFor))
   r.time=2
   let selected,links=0
   const link=gl.linkProgram
   gl.linkProgram=function(...args){
    links++
    return link.apply(this,args)
   }
   window.decoded=key=>art[key]?.width===2048
   window.coat=async(id,event)=>{
    const tag=propAtlas(id)
    const mats=Object.values(view.materials).filter(o=>o?.userData?.atlas===tag)
    if(event==='warm'){
     select(id);r.ads=.35
     for(let i=0;i<5;i++)draw(1/60)
     if(!mats.length||view.held.userData.level!==2)throw Error('Missing atlas '+tag)
     if(!reference){
      // Finish idle work before counting WebGL links during the ramp.
      for(let i=0;i<700&&(view.combatShaders||view.linkQueued);i++){
       await new Promise(done=>requestAnimationFrame(done))
       draw(1/60)
      }
      if(view.combatShaders||view.linkQueued)throw Error('Idle work did not drain')
     }
     // Flush changes of mesh, projection and shadow grid before taking
     // a hash. Idle compilation may finish on either render parity.
     for(let i=0;i<4;i++)draw(0)
     links=0
     selected=view.held
    }
    if(event==='fetch'){
     view.saveData=reference
     draw(0)
     const art=await propDetail(id)
     if(!art)throw Error('Missing channels '+tag)
     if(reference)finishProp(view.materials,art,tag)
     await new Promise(done=>setTimeout(done,0))
    }
    if(event==='release')r.ads=0
    if(event==='rest')view.saveData=true
    if(view.held!==selected)throw Error('Changed model during transfer')
    const weight=mats[0].normalScale.x/.88
    if(!reference&&mats.some(m=>m.normalScale.x!==mats[0].normalScale.x||
      m.roughnessMap!==m.aoMap||m.aoMap!==m.metalnessMap))throw Error('Partial update')
    return {links,weight,loaded:!!mats[0].normalMap?.image?.width&&mats[0].normalMap.image.width>1}
   }
  }
  // Corrupt three originals on a direct start, then recover in the same
  // Display. Check the actual GL handles before cycling the full arsenal.
  let transfer
  if(recover){
   const maps=['ground','cloth','blued'].map(name=>view.materials[name].map)
   const keys=['ground','ripstop','patina']
   const sample=()=>{
    draw(1/60)
    return maps.map((t,i)=>{
     if(gl)view.gl.initTexture(t)
     if(t.onUpdate||t.image!==art[keys[i]])throw Error('Stale map '+keys[i])
     return t.image.width
    })
   }
   const first=sample()
   if(!first.every(w=>w>32&&w<2048))throw Error('Missing compact surface')
   const prior=gl&&maps.map(t=>view.gl.properties.get(t).__webglTexture)
   if(gl&&!prior.every(h=>h&&gl.isTexture(h)))throw Error('Missing compact allocation')
   await refineField(14)
   const final=sample()
   if(!final.every(w=>w===2048))throw Error('Missing full-size map')
   if(gl&&prior.some(h=>gl.isTexture(h)))throw Error('Retained compact allocation')
   transfer={first,final,retired:prior?.length||0}
  }
  const ext=gl?.getExtension('WEBGL_debug_renderer_info')
  return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,aa:gl?.getContextAttributes().antialias,galleryItems,transfer}
 },{version,soft,finish,reference,recover,antialias:!args.includes('--single')})
 const report={version,soft,info,label,width,height,browser:browser.version(),pairs:[],frames:[]}
 const frame=async(dt,name)=>{
  const {snapshot,...row}=await page.evaluate(({dt,take})=>({...window.draw(dt),snapshot:take&&window.grab()}),
   {dt,take:!!name})
  assert.deepEqual(errors,[])
  if(snapshot){
   const bytes=Buffer.from(snapshot,'base64')
   await writeFile(join(out,name+'.png'),bytes)
   const hash=createHash('sha256').update(bytes).digest('hex')
   report.frames.push({...row,name,hash,sha256:hash})
  }
  return row
 }
 async function transition(id,arms){
  const label=(arms?'arms-':'gun-')+id,keep=selected[0]===id
  const pose=await frame(0)
  const before=await frame(0,keep&&label+'-before')
  assert.equal(pose.id,id)
  assert.equal(before.level,arms?2:1)
  const stage=await page.evaluate(([id,arms])=>window.upgrade(id,arms),[id,arms])
  assert.equal(arms?3:before.stage||stage,stage)
  const frames=[]
  for(let i=0;i<=13;i++){
   const sample=keep&&[0,3,6,9,13].includes(i)?label+'-'+i:null
   const row=await frame(i?.02:0,sample)
   assert.equal(row.id,id)
   assert.equal(row.level,2)
   if(i<12)assert(Math.abs(row.age-i*.02)<1e-5,'Transition missed on '+label+' '+i)
   if(i===13)assert.equal(row.age,undefined)
   frames.push(row)
  }
  assert.equal(frames.at(-1).stage,stage)
  assert.equal(before.copies,0)
  for(const f of frames){
   assert.equal(f.allocations-before.allocations,soft?0:2,label+' copies allocated')
   assert.equal(f.copies,soft||f.age===undefined?0:2,label+' live copies')
  }
  assert.equal(frames.at(-1).copies,0)
  report.pairs.push({label,before,frames})
  console.log('complete',label,before.width,before.height,stage)
 }
 if(recover){
  assert.equal(damaged.size,0)
  assert.equal(restored.length,3)
  assert.equal(requests.filter(p=>p==='/art/field-surfaces.bin').length,1)
  for(const name of restored)assert.equal(requests.filter(p=>p===name).length,2)
  report.recovered=restored
 }else if(screens){
  const cdp=await page.context().newCDPSession(page)
  for(const [name,x,y,dpr,q,w,h] of [
   ['hd',1920,1080,1,2,2419,1361],['retina',1920,1080,2,2,3840,2160],
   ['tall',390,844,3,2,1170,2532],['wide',844,390,3,2,2532,1170],
   ['auto',390,844,3,1,642,1388],['economy',390,844,3,0,265,574],
   ['qhd',2560,1440,1,2,2560,1440],['uhd',3840,2160,1,2,3840,2160],
   ['return',1920,1080,1,2,2419,1361]
  ]){
   await cdp.send('Emulation.setDeviceMetricsOverride',{width:x,height:y,deviceScaleFactor:dpr,mobile:false})
   await page.waitForFunction(([x,y,dpr])=>innerWidth===x&&innerHeight===y&&devicePixelRatio===dpr,[x,y,dpr])
   const state=await page.evaluate(q=>window.setScreen(q),q)
   assert.deepEqual([state.w,state.h],[w,h],name)
   assert(Math.abs(state.aspect-x/y)<1e-9)
   assert.deepEqual(state.centre,[x*.5,y*.5])
   const actual=await frame(1/60,'size-'+name)
   assert.deepEqual([actual.width,actual.height],[w,h])
   report.pairs.push({name,x,y,dpr,q,...state})
   console.log(name,x,y,dpr,q,w,h)
  }
  await cdp.detach()
 }else if(finish){
  for(const id of [0,5]){
   const event=name=>page.evaluate(([id,name])=>window.coat(id,name),[id,name])
   await event('warm')
   const capture=key=>'coat-'+id+'-'+key
   const before=await frame(0,capture('aim'))
   let first
   if(reference)await event('fetch')
   else{
    // Observe the real WebGL draw with only one linear map decoded.
    // Hold back opposite channels on the two rifles. The other request
    // has to finish before the shutter opens, independent of disk speed.
    const [early,late]=id===0?['ak47-n','ak47-orm']:['mosin-orm','mosin-n']
    const url='/art/'+late+'.jpg',gate=Promise.withResolvers()
    paused.set(url,gate.promise)
    const delivery=event('fetch')
    try{
     await Promise.race([
      page.waitForFunction(key=>window.decoded(key),early,{timeout:12000}),
      delivery.then(()=>{throw Error('Incomplete map gate '+late)})
     ])
     const check=await page.evaluate(key=>{
      window.draw(1/60)
      return {image:window.grab(),late:window.decoded(key)}
     },late)
     assert(!check.late)
     const row=await event('sample')
     assert(!row.loaded&&row.links===0&&row.weight===0)
     const hash=createHash('sha256').update(Buffer.from(check.image,'base64')).digest('hex')
     assert.equal(hash,report.frames.at(-1).hash,'Single channel visible during aim')
     first={early,late,hash,...row}
    }finally{
     gate.resolve()
     paused.delete(url)
     await delivery
    }
   }
   await frame(0,capture('arrived'))
   await event('release')
   const steps=[]
   for(let i=0;i<=22;i++){
    await frame(i?1/60:0,[0,2,5,8,10,12,15,17,20,22].includes(i)?capture(i):undefined)
    steps.push(await event('sample'))
   }
   await event('rest')
   if(!reference){
    const [a,b]=report.frames.slice(-12,-10)
    assert.equal(a.hash,b.hash,'Finish appeared during aim')
    assert.equal(steps[0].weight,0)
    for(const [i,step] of steps.entries()){
     assert(step.loaded)
     assert(step.weight>=0&&step.weight<=1)
     if(i){
      const d=step.weight-steps[i-1].weight
      assert(d>=0&&d<.081,'Abrupt step '+d)
     }
     assert.equal(step.links,0,'Material linked during fade')
    }
   }
   assert.equal(steps.at(-1).weight,1)
   report.pairs.push({id,before,first,steps})
   console.log('Coating',id,steps[0],steps.at(-1))
  }
 }else for(const id of args.includes('--all')?info.galleryItems:selected){
  assert(info.galleryItems.includes(id))
  await page.evaluate(id=>window.select(id),id)
  await frame(1/60)
  await transition(id,false)
  if(report.pairs.length===1)await transition(id,true)
 }
 if(memory){
  const records=report.rounds=await page.evaluate(()=>window.cycles())
  for(const row of records.slice(2))assert.deepEqual(row,records[1])
 }
 assert.deepEqual(errors,[])
 await writeFile(join(out,'capture.json'),JSON.stringify(report,null,2)+'\n')
 console.log(label,report.pairs.length,info,report.rounds?.at(-1))
}finally{await browser.close()}
