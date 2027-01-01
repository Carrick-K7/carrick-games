// Fixed *game* frames using the production Display and unmodified assets.
// Run through tests/with-browser-lock.mjs. No hook in production code.
// The origin is fulfilled entirely from the FPS checkout, with no app, audio,
// service worker, user profile or external requests in the capture process.
import {chromium} from '@playwright/test'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join,extname} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {installShaderTrace,settlePrograms} from './shader-study.mjs'
import {inspectionViews,partViews,targetViews,bayViews} from './review-views.mjs'
import {horizonViews,programViews,rangeViews,looseViews,jointViews,uniformGripViews,smokeViews,ashViews,flashViews,impactViews,fleetViews,dockViews,quayViews,hallViews,accessViews,operatorViews,hardwareViews,bladeViews,trimViews,opticViews,castViews,separationViews,contactViews,groundViews,fittingViews,handViews,lightViews,studyViews} from './study-views.mjs'

const [label,...args]=process.argv.slice(2)
assert(/^[a-zA-Z0-9][a-zA-Z0-9_-]+$/.test(label||''),'Specify a new name for this capture')
const option=(name,def)=>args.find(a=>a.startsWith('--'+name+'='))?.split('=').slice(1).join('=')??def
const lens=args.includes('--lens')
const brightness=Number(option('brightness',75))
assert(Number.isInteger(brightness)&&brightness>=0&&brightness<=100)
const soft=args.includes('--cpu'),compact=args.includes('--field'),large=args.includes('--4k')
// Keep geometry, hands and equipment constant when isolating streamed maps.
const surface=option('surfaces',null)
if(surface!==null)assert(compact&&['opening','field','original','streamed'].includes(surface),
 '--surfaces=opening|field|original|streamed requires --field')
const quality=Number(option('quality',2))
assert([0,1,2].includes(quality))
assert(!large||!soft&&quality===2,'4K capture is only for inspecting GPU detail')
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const version=(await readFile(new URL('../VERSION',import.meta.url),'utf8')).trim()
const directory=fileURLToPath(new URL('../../../.ci/fps-study/',import.meta.url))
const out=join(directory,label)
const subset=new RegExp(option('views','.*')),keep=new RegExp(option('keep','.*'))
const diagnostic=args.includes('--programs')
const atlas=args.includes('--atlas')
if(atlas)assert(!diagnostic&&!soft&&quality>0&&(!compact||surface==='streamed'||surface==='original'),
 '--atlas checks the live WebGL finish queue. Use complete or streamed colour maps.')
const settleFrames=Number(option('settle',360))
if(diagnostic)assert(!soft&&Number.isInteger(settleFrames)&&settleFrames>=2&&settleFrames<=900)
const review=args.includes('--inspect'),pieces=args.includes('--parts')
const centre=args.includes('--targets')
if(review||pieces||centre){
 assert(lens&&[review,pieces,centre,args.includes('--aprons')].filter(Boolean).length===1&&!diagnostic,'Use --lens and one review group')
}
const views=(args.includes('--aprons')?bayViews():centre?targetViews():review?inspectionViews():pieces?partViews():diagnostic?programViews():args.includes('--horizon')?horizonViews():args.includes('--ranges')?rangeViews(args.includes('--clear-lanes')):args.includes('--grips')?uniformGripViews():args.includes('--dropped')?looseViews():args.includes('--joints')?jointViews():args.includes('--plumes')?smokeViews():args.includes('--settling')?ashViews():args.includes('--flashes')?flashViews():args.includes('--impacts')?impactViews():args.includes('--fleet')?fleetViews():args.includes('--docks')?dockViews():args.includes('--quay')?quayViews():args.includes('--halls')?hallViews():args.includes('--access')?accessViews():args.includes('--operators')?operatorViews(args.includes('--clear-lanes')):args.includes('--hardware')?hardwareViews():args.includes('--blades')?bladeViews():args.includes('--trim')?trimViews():args.includes('--optics')?opticViews():args.includes('--cast')?castViews():args.includes('--separation')?separationViews():args.includes('--contact')?contactViews():args.includes('--grounds')?groundViews():args.includes('--fittings')?fittingViews():args.includes('--light')?lightViews():args.includes('--hands')?handViews():studyViews()).filter(({name})=>subset.test(name))
assert(views.length&&new Set(views.map(v=>v.name)).size===views.length)
// A dropped rifle may use a different atlas from the gun in the player's hands.
const ids=[...new Set(views.flatMap(v=>atlas&&v.loose?[v.gun,v.loose[0]]:[v.gun]))]
await mkdir(directory,{recursive:true})
await mkdir(out)
const origin='http://127.0.0.1:'+Number(process.env.CG_PREVIEW_PORT||47329)
const mime={'.js':'text/javascript','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'}
const browser=await chromium.launch({executablePath:process.env.FPS_CHROME||undefined,headless:true,
 args:['--disable-background-networking','--mute-audio',...soft?['--disable-webgl']:
  ['--enable-gpu','--disable-software-rasterizer','--enable-webgl',...process.platform==='win32'?['--use-angle=d3d11']:[]]]})
try{
 const page=await browser.newPage({viewport:{width:large?3840:2560,height:large?2160:1440},deviceScaleFactor:1,serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/X4000:|uninitialized variable/i.test(m.text()))errors.push(m.text().slice(0,500))})
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.origin!==origin)return route.abort()
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'})
  if(!/^\/(?:art\/|vendor\/)?[\w.-]+\.(?:js|webp|jpg|bin|png)$/.test(url.pathname))return route.abort()
  return route.fulfill({path:join(root,url.pathname.slice(1)),contentType:mime[extname(url.pathname)]||'application/octet-stream'})
 })
 await page.goto(origin)
 if(diagnostic)await page.evaluate(installShaderTrace)
 const device=await page.evaluate(async({soft,compact,surface,large,lens,quality,brightness,version,ids,atlas,drops,fleet,settling,volumes,diagnostic})=>{
  const load=name=>import('/'+name+'.js?v='+version)
  const [{Round},{Display},{prepare,propDetail,propAtlas,gearContact,scorchSheet,depositSheet,plumeSheet},{groupIndex},{collect,finishProp},{roofs},{pickAttachment,customize,installed},{cast},{kits}]=
   await Promise.all(['sim','render','preparation','loadout','collection','roofs','attachments','handling','world'].map(load))
  const drawSight=lens?(await load('hud')).drawSight:null
  const composite=lens?document.createElement('canvas'):null
  // Keep one CPU buffer for large offline captures. On some D3D drivers
  // drawImage(WebGL) can silently return a transparent frame at 4K.
  let photo,strip
  const seed=()=>{let x=537224;Math.random=()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296)}
  seed()
  const art=await prepare(compact?'field':'catalog',ids,undefined,{opening:surface==='opening'||surface==='streamed'})
  if(surface==='original')await (await load('preparation')).refineField(14)
  // A fallback swatch keeps a live match playable, but it is not a
  // reference texture. Reject the run before writing even the first PNG.
  const required=['ripstop','oxide','hide','alloy','sky','grain','patina','ak47-base','mosin-base',
   'airframe','pier','operator','recovery','ground','plate','graphite','cement']
  const unreadyMaps=required.filter(k=>{
   const img=art[k]
   return !(img instanceof Image&&img.complete&&img.naturalWidth>0&&img.naturalHeight>0)
  })
  if(unreadyMaps.length)throw Error('Missing reference textures: '+unreadyMaps.join(', '))
  window.mipSize=Object.fromEntries(required.map(k=>[k,[art[k].naturalWidth,art[k].naturalHeight]]))
  if(drops&&!await gearContact())throw Error('Missing field contact sheet')
  const canvas=document.querySelector('canvas'),gl=soft?null:canvas.getContext('webgl2',
   {antialias:quality!==0,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'})
  if(!gl&&!soft)throw Error('No WebGL 2 hardware renderer')
  const config={quality,brightness,shake:0,fov:66,seed:771,kit:14,format:0,team:0}
  const field=new Round(config),all=field.units.slice()
  let bomb
  const view=new Display(canvas,gl,art,field,config)
  view.saveData=true
  const rifles=atlas?ids.filter(id=>propAtlas(id)):[]
  const coating=id=>Object.values(view.materials).find(m=>m?.userData?.atlas===propAtlas(id))
  if(atlas){
   if(!view.upgradeFinish||!rifles.length)throw Error('No selected rifle finish to test')
   for(const id of rifles)view.gl.initTexture(coating(id).map)
  }
  if(surface==='streamed'){
   // Exercise the actual swap in a live display. Unlike 'original',
   // every material starts with its low mip already bound.
   const source=required.map(k=>art[k])
   const sheets=['ground','cloth','blued'].map(k=>view.materials[k].map)
   if(art.ground.width!==320)throw Error('Missing opening sheet')
   if(gl)for(const map of sheets)view.gl.initTexture(map)
   await (await load('preparation')).refineField(14)
   for(const [i,key] of required.entries()){
    const img=art[key]
    if(source[i]===img||!(img instanceof Image&&img.complete&&img.naturalWidth))
     throw Error('Missing upgrade for '+key)
    window.mipSize[key]=[img.naturalWidth,img.naturalHeight]
   }
   for(const [i,key] of ['ground','ripstop','patina'].entries()){
    const map=sheets[i]
    if(gl)view.gl.initTexture(map)
    if(map.image!==art[key]||map.onUpdate)throw Error('Stale texture for '+key)
   }
   if(gl&&gl.getError()!==gl.NO_ERROR)throw Error('Failed to upload streamed sheets')
  }
  if(diagnostic)window.diagnostic={view,round:field}
  if(volumes&&!compact&&plumeSheet){
   const img=await plumeSheet()
   if(!img)throw Error('Missing smoke volume')
   await view.air.sheet.refine(img,gl?view.gl.capabilities.maxTextureSize:0)
   for(let i=0;i<12;i++)view.air.sheet.warm(.04)
  }
  if(settling&&!compact&&depositSheet){
   const img=await depositSheet()
   if(!img)throw Error('Missing ground residue')
   view.ruins.refine(img)
  }
  if(fleet&&!compact&&scorchSheet){
   const sheet=await scorchSheet()
   if(!sheet)throw Error('Missing burnt paint')
   ;(await load('fleet')).refineScorch(view.materials,sheet)
  }
  // r180 clears renderer.info between shadow and colour rendering.
  // Count near depth submission independently, only in this capture tool.
  let depthCalls=0,depthFaces=0,near=0,port=0,finish=0,wear=0,curved=0,satin=0
  const missing=new Set()
  if(gl){
   const submit=view.gl.renderBufferDirect
   view.gl.renderBufferDirect=function(...args){
    const target=this.getRenderTarget()
    if(!target){
     // Verify the shader that actually ran. The initial scene traversal
     // cannot see a later high-detail replacement, blade, or fitting.
     const result=submit.apply(this,args),mat=args[3]
     const {currentProgram,uniforms}=this.properties.get(mat)
     if(!currentProgram?.getUniforms().map.portLight||uniforms?.portLight!==view.daylight.strength)
      missing.add(mat.name||mat.type)
     if(args[1]===view.vm)near++
     else port++
     if(uniforms?.finishPhase)finish++
     if(mat.userData.knife&&args[2].attributes.finishBand){
      if(!uniforms?.finishPhase||!(currentProgram?.getAttributes().finishBand?.location>=0))
       missing.add('polished knife')
      satin++
     }
     if(args[4].userData.curvedLens){
      if(!currentProgram?.cacheKey.includes('port-lens-film-2')||
         !currentProgram.getUniforms().map.envMap)missing.add('optical reflection')
      curved++
     }
     if(args[2].attributes.wear){
      if(!(currentProgram?.getAttributes().wear?.location>=0))missing.add('wear on '+mat.name)
      wear++
     }
     return result
    }
    if(target!==view.viewKey.shadow.map)return submit.apply(this,args)
    const stats=this.info.render,calls=stats.calls,faces=stats.triangles
    const result=submit.apply(this,args)
    depthCalls+=stats.calls-calls;depthFaces+=stats.triangles-faces
    return result
   }
  }
  if(atlas){
   // Do not advance the fade during the network request. The queue returns
   // immediately. Sample from the first frame in which BOTH maps are bound.
   window.atlasRows=[]
   for(const id of rifles){
    const tag=propAtlas(id),m=coating(id),neutral=m.normalMap,opacity=[]
    view.gl.initTexture(m.map)
    for(const start=performance.now();opacity.length<12;){
     if(performance.now()-start>15000)throw Error('Timed out waiting for '+tag)
     await new Promise(requestAnimationFrame)
     view.upgradeFinish(id,.04,false)
     if(m.normalMap===neutral){
      if(m.roughnessMap!==neutral||m.normalScale.x!==0)throw Error('Partial channels '+tag)
      continue
     }
     if(m.roughnessMap===neutral)throw Error('Missing packed channels '+tag)
     if(!opacity.length){
      view.gl.initTexture(m.normalMap)
      view.gl.initTexture(m.roughnessMap)
     }
     opacity.push(m.normalScale.x)
    }
    const maps=[m.map,m.normalMap,m.roughnessMap]
    if(!maps.every((t,i)=>!t.onUpdate&&t.image.width===2048&&t.image.height===2048&&
       t.image===art[tag+['-base','-n','-orm'][i]])||m.aoMap!==m.roughnessMap||
       m.metalnessMap!==m.roughnessMap||m.normalScale.x!==.88||m.aoMapIntensity!==.5||
       gl.getError()!==gl.NO_ERROR)throw Error('Invalid final channels '+tag)
    window.atlasRows.push({id,tag,opacity})
   }
  }else if(!compact&&!soft)for(const id of ids)if(propAtlas(id)){
   if(!await propDetail(id))throw Error('Missing atlas for '+id)
   finishProp(view.materials,art,propAtlas(id))
  }
  // Explicit oversize inspection only. Keep the normal in-game 1440p
  // limit for every performance run and all unflagged captures.
  // Exercise the game's own production buffer choice at every size.
  const vehicle={...field.vehicle},freight={...field.load}
  window.capture=({name,gun,pose,action,t,zoom,centre,cook=0,optic,fitting,socket,sample,loose,pair,actor,impact,shot,slag,variant=0,settle=5})=>{
   if(diagnostic)window.beginStage(name)
   const station=action==='case'||action==='disarm',tube=action==='rocket'
   const r=station?(bomb??=new Round({...config,format:2})):field,p=r.p
   seed()
   view.reset()
   const [x,z,tx,tz,pitch,y=0]=pose
   Object.assign(p,{x,z,y,pitch,yaw:Math.atan2(tx-x,z-tz),climb:null,ride:false,hp:100,moving:0})
   Object.assign(r,{time:7,launcher:tube,units:[p],throwTime:0,cook,reload:0,ads:0,sprint:0,swap:0,channel:0,slot:groupIndex(gun)})
   r.drops.length=0
   if(loose)r.dropGun({x:tx,z:tz,y,yaw:loose[1]},loose[0],4)
   Object.assign(r.vehicle,vehicle)
   r.items[r.slot]=gun
   const mask=pair?pair.reduce((v,[bit,key])=>pickAttachment(gun,v,bit,key),0):fitting?pickAttachment(gun,0,socket,fitting):optic?pickAttachment(gun,0,1,optic):0
   if(fitting&&!mask)throw Error('Missing fitting '+name)
   r.mods[gun]=mask
   r.arsenal[gun]=customize(gun,mask)
   r.supply[r.slot]=r.gun.mag
   r.inspection.stop();r.inspection.counts=[]
   if(volumes){
    if(action==='column'||action==='stranded')r.time+=t
    if(action==='gas')r.ads=1
   }
   if(slag){
    Object.assign(r.load,freight);r.fallAt=0
    const drop=slag==='drop',b=r.load
    if(drop){
     r.fallAt=r.time-t-.81
     Object.assign(b,{y:0,top:b.h,falling:false,settled:true})
     view.gl.shadowMap.needsUpdate=true
    }
    view.draw(r,0)
    r.time-=t
    // Initialising a material can consume random numbers for Three UUIDs.
    // Start the same fragment pattern regardless of when idle work finished.
    if(diagnostic)seed()
    if(drop)view.event('landed',{x:b.x,y:.1,z:b.z,box:b},r)
    else view.event('boom',slag,r)
    r.time+=t
   }
   if(shot){
    const {aim=0,seed=6,remote=false}=shot
    const ix=remote?0:gun
    const a=remote?{...all[16],x:tx,z:tz,y:0,team:1,voice:ix,walk:0,yaw:1.18,pitch:0,
     travelYaw:1.18,moving:0,tracking:false,hp:100,markerY:undefined}:p
    if(remote)r.units.push(a)
    const at=remote?{x:tx+13,y:1.47,z:tz-5.36}:{x:tx,y:1.49,z:tz}
    Object.assign(r,{shots:seed,ads:aim,lastArm:-1,lastShot:-10,shells:[],shotImpulse:1})
    p.flash=0
    view.draw(r,0)
    r.time-=t
    if(!remote){
     r.lastShot=r.time;r.lastArm=gun
     if(!r.gun.bolt||name.includes('-port'))r.shells.push({id:gun,at:r.time,seed})
    }
    a.flash=Math.max(0,.067*(remote?1:r.gun.flashScale??1)-t)
    if(!Number.isFinite(a.flash))throw Error('Invalid flash '+name)
    view.event('shot',{a,at,gun:remote?kits[ix]:r.gun},r)
    r.time+=t
   }
   if(impact){
    const {kind,at,index}=impact
    if(kind==='fabric')r.units.push({...all[16],x:at.x,y:0,z:at.z-.15,team:1,hp:100,yaw:3,voice:14,walk:0,flash:0,moving:0})
    // Resolve the same LOD as in combat before the hit, then advance the
    // render clock by the requested age. Keep the real weapon pass.
    view.draw(r,0)
    r.time-=t
    if(kind==='fabric')view.event('hit',{at,direct:true},r)
    else view.event('shot',{a:p,at,box:r.boxes[index],surface:kind,gun:r.gun},r)
    r.time+=t
   }
   if(action==='cargo'){
    r.fallAt=r.time-t
    const load=r.load,y=Math.max(0,3.68-5.63*t*t)
    Object.assign(load,{y,top:y+load.h,falling:y>0&&t>0,settled:y===0})
    view.gl.shadowMap.needsUpdate=true
   }
   if(action==='turn'){
    r.inspection.counts[gun]=variant
    r.inspect()
    if(r.inspectVariant!==variant)throw Error('Wrong inspection variant '+name)
    r.inspection.time=r.inspection.duration*t
   }
   r.changedAt=action==='draw'?r.time-t:0
   if(action==='load'){r.supply[r.slot]=0;r.refill();r.reload*=1-t}
   if(centre||action==='aim'||action==='raising')r.ads=t
   if(zoom&&Math.abs(r.magnification-zoom)>1e-5)throw Error('Wrong sight magnification '+name)
   if(action==='throw')r.throwTime=cast.duration-t
   if(tube)Object.assign(r,{rounds:1,rpgReady:0,ads:t})
   if(station){
    const sent=action==='disarm'
    Object.assign(r,{operator:p,sent,carrier:p,channel:t*(sent?7:4),pauseLeft:0,contest:false})
   }
   if(action==='atlas'||action==='stranded')Object.assign(r.vehicle,{x:tx,z:tz,y:0,yaw:0,hp:action==='stranded'?0:vehicle.hp})
   if(action==='flyover')r.time=t
   if(action==='uniform'){
    const {team,angle,move,phase,voice=14,feed}=actor,yaw=Math.PI+angle
    r.units.push({...all[actor.person??(team?16:1)],x:tx,y:0,z:tz,team,yaw,travelYaw:yaw,walk:phase,phase,
     voice,moving:move,flash:0,hp:100,pitch:0,markerY:undefined,tracking:false})
    if(feed)Object.assign(r.units[1],{ammo:0,spare:1,fire:kits[voice].reload*(1-feed)})
   }
   if(action==='line')for(const team of centre?[1]:[0,1])r.units.push({...all[team?16:1],
    x:tx+(centre?0:(team?1:-1)*.92),z:tz,y:0,team,hp:100,yaw:2.8,pitch:0,voice:team?9:16,walk:0,flash:0,moving:0})
   if(action==='east'||action==='west'){
    const {ladder}=roofs[+(action==='east')]
    Object.assign(p,{x:ladder.x,z:ladder.z+ladder.s*.84,y:t,yaw:ladder.s>0?0:Math.PI,pitch:.16,climb:{ladder,blend:1}})
   }
   // Isolated close-ups are labelled piece-* and kept separate from
   // the real inspection and reload poses. Reuse both production passes.
   const render=view.gl.render
   let stand
   if(sample){
    const [key,cy,cz,size,yaw,pitch]=sample
    const level=compact||quality===0||soft&&quality<2?1:2
    const prop=collect(view.materials,'addon_'+key+'_'+level,true)
    stand=new prop.constructor()
    stand.add(prop)
    prop.position.set(0,-cy*.001,-cz*.001)
    stand.scale.setScalar(326/size)
    stand.rotation.set(pitch,yaw,0,'XYZ')
    stand.position.z=-.397
    view.vm.add(stand)
    if(!soft){
     view.daylight.include(stand)
     stand.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
    }
    view.gl.render=function(scene,...args){
     if(scene!==view.vm||!view.held)return render.call(this,scene,...args)
     const held=view.held
     held.visible=false
     try{return render.call(this,scene,...args)}
     finally{held.visible=true}
    }
   }
   for(let i=0;i<settle;i++){
    near=port=finish=wear=curved=satin=depthCalls=depthFaces=0
    view.draw(r,impact||shot||slag?i===0?slag?t:Math.min(.09,t):0:1/60)
   }
   if(stand){
    view.gl.render=render
    view.vm.remove(stand)
    if(gl&&!near)throw Error('No visible sample '+name)
   }
   // A full-screen sight skips the foreground pass. The previous gun
   // can remain cached, so never certify a mount from that stale object.
   const scoped=r.scopeMix>=.992
   if(fitting){
    const match=scoped?installed(r.visualKit,r.visualGun.mask??0).some(part=>part.key===fitting&&part.bit===socket):
     view.held?.userData.accessories?.some(o=>o.name===fitting&&o.userData.socket===socket&&o.parent)
    if(!match)throw Error('Wrong fitting '+name)
   }
   if(name.startsWith('inspect-')&&!zoom){
    const d=view.held?.userData
    if(!d||d.id!==gun||(d.mask??0)!==mask)
     throw Error('Review rig mismatch '+name)
    if(pair)for(const [bit,key] of pair){
     const part=d.accessories.find(o=>o.name===key&&o.userData.socket===bit)
     if(!part?.parent)throw Error('Missing review part '+name+' '+key)
    }
    if(optic==='iron'&&(r.gun.scope||r.gun.reticle))
     throw Error('Optical overlay in iron view '+name)
    if(optic==='vmx'&&!d.pane)throw Error('Missing VMX pane '+name)
   }
   if(actor&&!Number.isFinite(r.units[1].markerY))throw Error('Crew outside visible area '+name)
   if(gl?.isContextLost())throw Error('Context loss '+name)
   if(action==='turn'&&!r.inspection.active||action==='load'&&!r.reload)throw Error('Pose failed '+name)
   if(loose&&!view.loot.some(o=>o.visible&&o.name==='gear'+loose[0]+'_1'))throw Error('Missing drop '+name)
   const level=scoped?undefined:view.held?.userData.level
   if(station||tube){
    const prop=view.vm.getObjectByName(station?'Demolition case':'Launcher')
    if(!prop?.visible||view.held)throw Error('Wrong hand prop '+name)
   }else if(zoom>1||scoped){
    // The full-screen optic renders the world without the held rig.
    // Verify the actual world projection in place of a hidden mesh.
    const ratio=Math.tan(config.fov*Math.PI/360)/Math.tan(view.cam.fov*Math.PI/360)
    if(!scoped||near||r.visualKit!==gun||(r.visualGun.mask??0)!==mask||
       !Number.isFinite(ratio)||Math.abs(ratio-(zoom??r.magnification))>.0001)
     throw Error('Scope projection '+name+' '+ratio)
   }else if(gun===10||gun===11){
    if(view.held?.userData.id!==gun)throw Error('Wrong knife '+name)
   }else if(!p.climb&&level!==(compact||quality===0||soft&&quality<2?1:2))throw Error('Wrong weapon detail '+name+' '+level)
   if(composite){
    const {width:w,height:h}=canvas
    if(composite.width!==w)composite.width=w
    if(composite.height!==h)composite.height=h
    const c=composite.getContext('2d',large?{willReadFrequently:true}:undefined)
    if(large){
     if(!photo||photo.width!==w||photo.height!==h){
      photo=c.createImageData(w,h)
      strip=new Uint8Array(w*4*64)
     }
     if(gl.isContextLost()||gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)||
        gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)throw Error('Invalid capture buffer '+name)
     // Resolve a reference pixel first. Keep each transfer below 1 MiB
     // and check for empty reads even when the driver reports NO_ERROR.
     const ref=new Uint8Array(4),stride=w*4
     gl.readPixels(w>>1,h>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,ref)
     if(ref[3]!==255||gl.getError()!==gl.NO_ERROR)throw Error('Invalid world pass '+name)
     for(let y=0;y<h;y+=64){
      const n=Math.min(h-y,64)
      strip.fill(0)
      gl.readPixels(0,y,w,n,gl.RGBA,gl.UNSIGNED_BYTE,strip)
      for(let i=3;i<n*stride;i+=4)if(strip[i]!==255)throw Error('Incomplete read '+name+' at '+y)
      // WebGL reads rows bottom up. Leave the sight in screen coordinates.
      for(let i=0;i<n;i++)
       photo.data.set(strip.subarray(i*stride,(i+1)*stride),(h-y-i-1)*stride)
     }
     const at=(h-1-(h>>1))*stride+(w>>1)*4
     if(gl.getError()!==gl.NO_ERROR||ref.some((x,i)=>x!==photo.data[at+i]))
      throw Error('World readback mismatch '+name)
     c.putImageData(photo,0,0)
    }else{
     c.clearRect(0,0,w,h)
     c.drawImage(canvas,0,0)
    }
    c.save()
    if(!sample&&!station&&!tube&&!p.climb&&!p.ride&&r.scopeMix<.992)view.drawGlass(c,w,h)
    if(!sample&&!station&&!p.climb)drawSight(c,w/2,h/2,w,h,r)
    c.restore()
    if(large&&c.getImageData(w>>1,h>>1,1,1).data[3]!==255)
     throw Error('Transparent composite '+name)
    if((action==='aim'||centre)&&optic==='vmx'){
     const [red,green,blue]=c.getImageData(w>>1,h>>1,1,1).data
     if(red<green+30||red<blue+55)throw Error('Unlit VMX centre '+name)
    }
   }
   if(gl&&!centre&&action!=='aim'&&['compact','prism','precision','variable'].includes(optic)&&!curved)
    throw Error('Missing optic in '+name)
   if(missing.size)throw Error('Missing shader input in '+name+' on '+[...missing])
   // Project fixed head-to-boot windows in the actual camera, including
   // views facing back along +Z where the two sides trade places.
   let windows
   if(action==='line'){
    const [w,h]=[canvas.width,canvas.height]
    windows=(centre?[0]:[-.92,.92]).map(offset=>{
     const points=[]
     for(const u of [-.50,.50])for(const v of [.16,1.90]){
      const q=view.cam.position.clone().set(tx+offset+u,v,tz).project(view.cam)
      points.push([(q.x+1)*.5*w,(1-q.y)*.5*h])
     }
     const xs=points.map(v=>v[0]),ys=points.map(v=>v[1])
     return [
      Math.max(0,Math.floor(Math.min(...xs))),Math.max(0,Math.floor(Math.min(...ys))),
      Math.min(w,Math.ceil(Math.max(...xs))),Math.min(h,Math.ceil(Math.max(...ys)))
     ]
    })
   }
   if(diagnostic)window.endStage()
   return {windows,exposure:gl?{near,port,finish,wear,curved,satin}:null,image:(composite||canvas).toDataURL('image/png').split(',')[1],size:[canvas.width,canvas.height],level,
    hands:art.meshes.hands0_2===art.meshes.hands0_1?1:2,mask,camera:view.cam.position.toArray(),
    triangles:view.triangles,draws:view.drawCount,depthCalls,depthFaces,
    roofAmount:view.roof,sunBlock:view.sunBlock,lightPosition:view.viewKey.position.toArray(),
    probeRotation:view.vm.environmentRotation.toArray()}
  }
  const ext=gl?.getExtension('WEBGL_debug_renderer_info')
  return gl?(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL 2'):'Raster'
 },{soft,compact,surface,large,lens,quality,brightness,version,diagnostic,volumes:args.includes('--plumes'),settling:args.includes('--settling')||args.includes('--plumes'),fleet:args.includes('--fleet')||args.includes('--plumes'),drops:views.some(v=>v.loose),ids,atlas})
 const report={version,device,browser:browser.version(),soft,compact,large,lens,quality,brightness,frames:[]}
 if(atlas)report.atlas=await page.evaluate(()=>window.atlasRows)
 if(diagnostic)report.warm=await page.evaluate(settlePrograms,{n:settleFrames,alone:args.includes('--alone')})
 report.maps=await page.evaluate(()=>window.mipSize)
 if(surface){
  report.surface=surface
  const expected={opening:320,field:384,original:2048,streamed:2048}
  assert.equal(report.maps.ground[0],expected[surface],'Requested map tier unavailable')
 }
 console.log(label,version,device,views.length,'views')
 for(const v of views){
  const {image,...meta}=await page.evaluate(v=>window.capture(v),v)
  const data=Buffer.from(image,'base64')
  if(!soft)assert.deepEqual(meta.size,large?[3840,2160]:[[1741,979],[1794,1009],[2560,1440]][quality])
  assert.equal(meta.hands,compact?1:2)
  assert.deepEqual(errors,[])
  if(keep.test(v.name))await writeFile(join(out,v.name+'.png'),data)
  report.frames.push({...v,...meta,sha256:createHash('sha256').update(data).digest('hex')})
 }
 if(diagnostic){
  const trace=await page.evaluate(()=>window.shaderTrace)
  assert.equal(trace.rows.length,views.length+settleFrames)
  assert(trace.links.length>0)
  await writeFile(join(out,'programs.json'),JSON.stringify(trace,null,1)+'\n')
 }
 await writeFile(join(out,'capture.json'),JSON.stringify(report,null,2)+'\n')
 console.log('PASS',report.frames.length,'views',out)
}finally{await browser.close()}
