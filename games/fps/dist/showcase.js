import {detailFor,refinePreview} from './preparation.js?v=2.21.0'
import {Inspection,inspectDuration} from './inspection.js?v=2.21.0'
import {equipment as galleryItems,knifeTime} from './loadout.js?v=2.21.0'
import {bind,characterPose,hanging,strideLength} from './motion.js?v=2.21.0'
import {suit} from './squad.js?v=2.21.0'
import {carryFor} from './carry.js?v=2.21.0'
import {dress} from './collection.js?v=2.21.0';
import * as T from './vendor/three.core.js';
import {viewmodel,cycleProp} from './models.js?v=2.21.0';
import {Raster} from './raster.js?v=2.21.0';
import {paint} from './geo.js?v=2.21.0';
import {poseHands,Carriage} from './models.js?v=2.21.0'
import {cuesForCast,cast,castPose,loadPlan} from './handling.js?v=2.21.0'
import {drawSight} from './hud.js?v=2.21.0'
import {fitModel,paintGlass,socketPoint} from './mounts.js?v=2.21.0'
import {customize} from './attachments.js?v=2.21.0'
function aimStage(r,q){
 const {w,h,ctx:c}=r,x=w/2,y=h/2,g=q.visualGun
 c.save();c.globalCompositeOperation='destination-over'
 // Composite a calibrated range card behind the same first-person meshes.
 const target=document.createElement('canvas')
 target.width=w;target.height=h
 const p=target.getContext('2d'),bg=p.createLinearGradient(0,0,0,h)
 bg.addColorStop(0,'#95b6c6');bg.addColorStop(.58,'#d2dcda');bg.addColorStop(.581,'#809091');bg.addColorStop(1,'#4c5e63')
 p.fillStyle=bg;p.fillRect(0,0,w,h)
 p.translate(x,y)
 const v=h*(.026+.026*g.zoom)
 p.scale(v,v)
 for(let j=-7;j<=7;j++){
  p.fillStyle=j%2?'#738589':'#79898c'
  p.fillRect(j*4-2,-2.12,3.99,6)
  p.fillStyle='#4b5a5b';p.fillRect(j*4-2,-2.2,4,.125)
 }
 for(let i=-4;i<=4;i++){
  p.save();p.translate(i*6,0)
  p.fillStyle='#4f5350';p.fillRect(-.07,1,.14,19)
  p.fillStyle='#ebdebd';p.fillRect(-.94,-1.23,1.88,2.46)
  for(let j=5;j>0;j--){
   p.beginPath();p.arc(0,0,j*.136,0,Math.PI*2)
   p.fillStyle=j===1?'#efad48':j%2?'#26393d':'#e6d5b8';p.fill()
  }
  p.restore()
 }
 c.drawImage(target,0,0);c.restore()
 drawSight(c,x,y,w,h,q)
}
function displayBounds(model){
 // Do not let a removed optic or an inactive rail affect the camera fit.
 const box=new T.Box3(),scratch=new T.Box3()
 model.updateMatrixWorld(true)
 for(const part of model.children)part.traverseVisible(o=>{
  if(!o.isMesh)return
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
  box.union(scratch.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld))
 })
 return box
}
// Keep the first usable preview independent of the selected portrait's network
// transfer. Do not fetch portraits for guns skipped by fast keyboard navigation.
function focusDetail(id,model,apply,refine){
 let live=true
 const timer=setTimeout(async()=>{
  if(model.userData.level===1&&await detailFor(id)&&live)apply(true)
  if(refine&&live)await refinePreview(id,()=>live,apply)
 },120)
 return ()=>{live=false;clearTimeout(timer)}
}
// Compact surfaces include both prop atlases. Reuse their texture subscriptions
// and woven fabric instead of retaining one set for every gun the player visits.
const studios=new WeakMap()
function studioMaterials(art){
 let m=studios.get(art)
 if(!m){
  m=dress(paint(art),art)
  if(art.operator&&art['ak47-base']&&art['mosin-base'])studios.set(art,m)
 }
 m.visor.userData.sky=m.coating.userData.sky=art.sky
 return m
}
// Draw the actual parts from the already decoded accessory pack. A stock
// option keeps its existing glyph. Nothing here queues another download.
const thumbnailMeshes=new WeakMap()
function thumbnails(parent,m,id,slot){
 const camera=new T.PerspectiveCamera(20,2,.01,8)
 for(const button of parent.querySelectorAll(slot?'[data-rail]:not([hidden]) [data-piece]':'.slotBar [data-piece]')){
  const key=id===0&&button.dataset.piece==='extended'?'curve':button.dataset.piece
  const prefix='addon_'+key+'_',asset=prefix+(m.assets[prefix+'2']?2:1)
  const previous=button.querySelector('canvas')
  if(previous&&thumbnailMeshes.get(previous)===m.assets[asset])continue
  previous?.remove()
  if(!m.assets[asset])continue
  const cv=document.createElement('canvas'),r=new Raster(cv,null)
  const part=collect(m,asset,true),box=displayBounds(part),size=box.getSize(new T.Vector3())
  const centre=box.getCenter(new T.Vector3())
  camera.position.set(-1,.29,.46).normalize().multiplyScalar(Math.max(size.y+.25*size.x,(size.z+.4*size.x)*.5,.035)*3.6).add(centre)
  camera.lookAt(centre)
  r.setSize(192,96);r.clearDepth();r.render(part,camera)
  if(key==='vmx')paintGlass(r.ctx,r.w,r.h,camera,{visible:true,userData:{pane:part}},true)
  thumbnailMeshes.set(cv,m.assets[asset]);cv.setAttribute('aria-hidden','true')
  button.prepend(cv)
 }
}
// Render one independent still per configuration from the decoded meshes.
// The live workshop can stay aimed or rotated while comparing builds.
function scorePortrait(cv,m,id,mask,slot){
 const gun=viewmodel(id,m,true,2,mask),box=displayBounds(gun)
 const r=new Raster(cv,null),camera=new T.PerspectiveCamera(19,2.8,.015,12)
 const target=slot?socketPoint(gun,slot):box.getCenter(new T.Vector3())
 const height=slot?({1:.145,2:.16,4:.225,8:.14,16:.29,32:.23})[slot]:
  Math.max(box.max.y-box.min.y,(box.max.z-box.min.z)/2.45)*1.26
 if(slot===1)target.y-=.006
 if(slot===16)target.y=Math.max(target.y,box.min.y+height*.4)
 camera.position.set(-1,.23,slot ? .48 : .22).normalize().multiplyScalar(height/(2*Math.tan(19*Math.PI/360))).add(target)
 camera.lookAt(target)
 r.setSize(840,300);r.clearDepth();r.render(gun,camera)
 paintGlass(r.ctx,r.w,r.h,camera,gun,true)
}
function linkSockets(cv,pins,camera){
 const frame=cv.getBoundingClientRect()
 for(const pin of pins){
  const p=pin.point.clone().project(camera)
  const x=(1+p.x)*frame.width/2,y=(1-p.y)*frame.height/2
  const label=pin.card.getBoundingClientRect(),top=label.y<frame.y+frame.height/2
  const sx=label.x+label.width/2-frame.x,sy=(top?label.bottom:label.top)-frame.y
  pin.path.setAttribute('d','M'+sx+','+sy+' V'+(sy+(y-sy)*.32)+' L'+x+','+y)
  pin.dot.setAttribute('cx',x);pin.dot.setAttribute('cy',y)
 }
}
export function showcase(art,parent,id,sfx,mask=0,refine=false){
 const m=studioMaterials(art),scene=new T.Scene(),camera=new T.PerspectiveCamera(19,2,.015,12)
 const cv=parent.querySelector('#kitStage,#deployStage'),r=new Raster(cv,null)
 let model=viewmodel(id,m,true,2,mask)
 const bb=displayBounds(model)
 model.position.copy(bb.getCenter(new T.Vector3())).multiplyScalar(-1)
 const size=bb.getSize(new T.Vector3()),arms=new Carriage()
 let k=customize(id,mask)
 const still=()=>action==='hold'||action==='aim'
 const buttons=[...parent.querySelectorAll('[data-pose]')]
 const inspect=new Inspection()
 let held=false,hands,ball,raf,start,audioStart,action=null,last=-1,closed=false
 let shells
 let yaw=.18,pitch=.17,zoom=1,drag=null,settle=0
 let editing=false,slot=0,pins=[],blend=0,travel=0
 function locate(){
  if(!editing)return
  const selector=slot?'[data-pin="'+slot+'"]':'[data-pin]'
  model.updateMatrixWorld(true)
  pins=[...parent.querySelectorAll(selector)].map(el=>{
   const bit=+el.dataset.pin
   return {bit,point:socketPoint(model,bit),card:parent.querySelector('[data-mod="'+bit+'"]'),
    path:el.querySelector('path'),dot:el.querySelector('circle')}
  })
  thumbnails(parent,m,id,slot)
 }
 function rest(){
  yaw=slot ? .46 : editing ? .09 : .18
  pitch=slot ? .23 : editing ? .10 : .17
  zoom=1
 }
 function orbit(){
  if(closed||action)return
  resize(.96)
  clearTimeout(settle);settle=setTimeout(()=>{if(!action&&!closed)resize(1.72)},160)
 }
 const down=e=>{if(!action){drag=[e.clientX,e.clientY,yaw,pitch];cv.setPointerCapture(e.pointerId)}}
 const move=e=>{
  if(!drag||action)return
  yaw=drag[2]+(e.clientX-drag[0])*.007
  pitch=clamp(drag[3]+(e.clientY-drag[1])*.006,-1.36,1.36);orbit()
 }
 const release=()=>{drag=null}
 const wheel=e=>{if(action)return;e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.86,2.3);orbit()}
 const reset=()=>{rest();if(action)finish();else orbit()}
 const listeners={pointerdown:down,pointermove:move,pointerup:release,lostpointercapture:release,wheel,dblclick:reset}
 for(const [type,fn] of Object.entries(listeners))cv.addEventListener(type,fn,{passive:false})
 cv.title='拖动旋转 · 滚轮缩放 · 双击复位'

 scene.add(model)
 function paintFrame(){
  cv.dataset.detail=model.userData.level===1?'field':'studio'
  r.clearDepth();r.buf.fill(0);r.render(scene,camera)
  paintGlass(r.ctx,r.w,r.h,camera,model.visible?model:hands,true)
 }
 function resize(scale){
  const w=cv.clientWidth,h=cv.clientHeight
  if(!w||!h)return
  const f=Math.min(scale,1700/w,940/h)
  const px=Math.round(w*f),py=Math.round(h*f)
  if(px!==r.w||py!==r.h)r.setSize(px,py)
  camera.aspect=w/h
  camera.fov=action?Math.max(59,2*Math.atan(.61/camera.aspect)*180/Math.PI):19
  camera.updateProjectionMatrix()
  if(action){camera.position.set(0,0,0);camera.rotation.set(action==='hold'?-.185:0,0,0)}
  else{
   const margin=h<360?2.1:1.74
   const span=Math.max(size.y*(editing?margin:k.melee?1.43:1.23),size.z*(editing?(w<h?1.15:1.43):1.17)/camera.aspect)
   const target=new T.Vector3()
   if(slot)target.copy(pins.find(p=>p.bit===slot).point).multiplyScalar(blend)
   const closeWidth=[16,32,4].includes(slot) ? .51 : slot===2 ? .39 : .30
   const closeHeight=Math.max(closeWidth/camera.aspect,slot===16 ? .35 : .215)
   const distance=(span+(closeHeight-span)*blend)/(2*Math.tan(19*Math.PI/360))
   camera.position.set(-Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch)).multiplyScalar(Math.max(size.z*.57,distance/zoom)).add(target)
   camera.lookAt(target);paintFrame()
   if(editing&&!slot)linkSockets(cv,pins,camera)
  }
 }
 function finish(){
  inspect.stop();held=false
  sfx.cancelHands();cancelAnimationFrame(raf);action=null
  for(const b of buttons)b.setAttribute('aria-pressed',false)
  if(hands)hands.visible=ball.visible=false
  model.visible=true;resize(1.72)
 }
 function tick(now){
  if(closed||!cv.isConnected)return
  const t=Math.max(0,audioStart!=null&&!sfx.suspended?sfx.now-audioStart:(now-start)*.001)
  const load=action==='load',cycle=action==='cycle',duration=action==='swing'?knifeTime.duration:action==='inspect'?inspectDuration(id):load?loadPlan(id,k).span:cycle?k.interval:cast.duration
  let again
  if(action==='inspect'){
   again=inspect.advance(Math.max(0,Math.min(.16,t-Math.max(0,last))),held)
   if(!inspect.active)return finish()
  }else if(!still()&&t>duration+.42)return finish()
  const ads=action==='aim'?1:0
  const q={shells,p:{hp:100,moving:0,prone:0,vy:0},laserOn:k.laser,swing:action==='swing'?Math.max(0,duration-t):0,inspectTime:action==='inspect'?inspect.time:0,inspectVariant:inspect.variant,visualKit:id,visualGun:k,activeKit:id,gun:k,time:t,recoil:0,sprint:0,ads,swap:0,scopeMix:k.scope?ads:0,actionTime:cycle?Math.min(t,k.interval):0,reload:load?Math.max(0,duration-t):0,reloadEmpty:load,loadPlan:load?loadPlan(id,k):null,throwTime:action==='cast'?Math.max(0,duration-t):0}
  if(action==='inspect'&&k.melee&&(again||last<0)){
   for(const b of buttons)b.setAttribute('aria-pressed',b.dataset.trick===String(inspect.variant))
  }
  if(again||last<0&&['swing','inspect'].includes(action))sfx.event(again==='turn'?'inspectTurn':action,{id,variant:inspect.variant},q)
  poseHands(hands,q,arms,camera.aspect)
  ball.visible=action==='cast'&&t>=cast.release
  if(ball.visible){
   const u=t-cast.release,[x,y,z,rx,ry,rz]=castPose(cast.release)
   ball.position.set(x+.22*u,y+u*(3.95-7.4*u),z-20.1*u);ball.rotation.set(rx-9*u,ry,rz+4*u)
  }
  if(still()){
   hands.visible=!q.scopeMix
   paintFrame();if(ads)aimStage(r,q)
   return
  }
  if(action==='cast')for(const [when,cue]of cuesForCast){
   if(when>last&&when<=t)sfx.event(cue==='release'?'toss':'hand',{cue,id},q)
  }
  last=t;paintFrame();raf=requestAnimationFrame(tick)
 }
 async function run(e){
  const name=e.currentTarget.dataset.pose
  for(const b of parent.querySelectorAll('[data-sample]'))b.classList.remove('playing')
  const pick=e.keyboard?null:e.currentTarget.dataset.trick
  if(name==='inspect'&&action===name&&pick==null){inspect.begin(id);return}
  sfx.init();sfx.effects();sfx.clear()
  if(action===name&&pick==null)return finish()
  inspect.stop()
  if(pick!=null){inspect.counts[id]=+pick;held=false}
  if(name==='inspect')inspect.begin(id)
  else held=false
  cancelAnimationFrame(raf)
  action=name
  shells=name==='cycle'?[{id,at:.446,seed:1}]:null
  if(!hands){hands=viewmodel(id,m,false,2,mask);ball=collect(m,'tideBall1');scene.add(hands,ball)}
  for(const b of buttons)b.setAttribute('aria-pressed',b===e.currentTarget)
  model.visible=false;hands.visible=true
  resize(still()?1.62:1.05);last=-1;audioStart=null
  if(name==='load'||name==='cycle'||(k.melee&&!still())){
   const serial=sfx.generation
   if(sfx.ready&&(!sfx.bank||sfx.suspended))await Promise.race([Promise.all([sfx.ready,sfx.unlock]),new Promise(ok=>setTimeout(ok,1500))])
   if(serial!==sfx.generation||closed||name!==action)return
   if(sfx.bank&&!sfx.suspended){
    audioStart=sfx.now+(k.melee?0:.085)
    if(!k.melee)sfx.previewHands(id,name,audioStart,k)
   }
  }
  start=performance.now()+(k.melee?0:85);tick(start)
 }
 for(const b of buttons)b.addEventListener('click',run)
 const stopPose=()=>{if(action&&!still())finish()}
 const auditions=parent.querySelectorAll('[data-sample]')
 for(const b of auditions)b.addEventListener('click',stopPose)
 const ro=new ResizeObserver(()=>{resize(still()?1.62:action?1.05:1.72);if(still())tick(start)});ro.observe(cv)
 let refreshPortrait
 const cancelDetail=focusDetail(id,model,rebuild=>{
  if(closed||!cv.isConnected)return
  if(rebuild){
   const previous=model
   model=viewmodel(id,m,true,2,mask)
   model.visible=previous.visible
   bb.copy(displayBounds(model));bb.getSize(size)
   model.position.copy(bb.getCenter(new T.Vector3())).negate()
   scene.remove(previous);scene.add(model)
   if(hands){
    const shown=hands.visible
    scene.remove(hands)
    hands=viewmodel(id,m,false,2,mask);hands.visible=shown;scene.add(hands)
   }
  }
  m.coating.userData.sky=art.sky
  refreshPortrait?.()
  locate()
  if(!action)resize(1.72)
  else if(still())tick(start)
 },refine)
 const close=()=>{closed=true;cancelAnimationFrame(travel);cancelDetail();sfx.cancelHands();clearTimeout(settle);for(const [type,fn] of Object.entries(listeners))cv.removeEventListener(type,fn);ro.disconnect();cancelAnimationFrame(raf);for(const b of auditions)b.removeEventListener('click',stopPose);for(const b of buttons)b.removeEventListener('click',run)}
 close.inspect=down=>{
  held=down
  const button=parent.querySelector('[data-pose="inspect"]')
  if(down&&!closed&&button)run({currentTarget:button,keyboard:true})
 }
 close.cancelInspect=()=>{if(action==='inspect')finish()}
 close.reset=reset
 close.portrait=(canvas,bits,bit)=>{
  refreshPortrait=()=>{
   if(canvas.closest('dialog[open]'))scorePortrait(canvas,m,id,bits,bit)
  }
  refreshPortrait()
 }
 close.workshop=(open,bit)=>{
  if(!open&&!editing)return
  const move=bit!==slot
  editing=open;slot=bit
  cancelAnimationFrame(travel);clearTimeout(settle)
  rest();locate()
  blend=slot?1:0
  if(action)finish()
  if(!slot||!move||matchMedia('(prefers-reduced-motion: reduce)').matches){resize(1.72);return}
  const start=performance.now()
  function glide(now){
   if(closed||action){blend=1;return}
   const t=clamp((now-start)/240,0,1)
   blend=1-(1-t)**3
   resize(t<1 ? .76 : 1.72)
   if(t<1)travel=requestAnimationFrame(glide)
  }
  glide(start)
 }
 close.fit=bits=>{
  if(closed||mask===bits)return
  if(action&&!still())finish()
  mask=bits;k=customize(id,mask)
  fitModel(model,m,mask)
  if(hands)fitModel(hands,m,mask)
  model.position.set(0,0,0)
  bb.copy(displayBounds(model));bb.getSize(size)
  model.position.copy(bb.getCenter(new T.Vector3())).negate()
  locate()
  resize(still()?1.62:1.72)
  if(still())tick(start)
 }
 return close
}

import {collect} from './collection.js?v=2.21.0';
import {helicopter} from './models.js?v=2.21.0';
import {kits,clamp} from './world.js?v=2.21.0';

export const catalog=[
 ['突击队员','RECON','步兵',-.55,.083,2.52],
 ['六轮装甲车','ATLAS','载具',-.89,.206,1.98],
 ['运输直升机','KESTREL','航空',-1.06,.14,2.08],
 ...galleryItems.map(i=>[kits[i].name,kits[i].type,'装备',i===5?1.78:-1.82,.235,kits[i].type==='手枪'?1.72:2.03])
];
export function objectAt(n,m,mods={}){
 const model=n===0?suit(m):n===1?collect(m,'atlas2',true):n===2?helicopter(m).heli:viewmodel(galleryItems[n-3],m,true,2,mods[galleryItems[n-3]]||0)
 return model
}
const help='拖动旋转　·　滚轮缩放　·　右键平移';
export function gallery(art,parent,begin=0,mods={}){
 const m=studioMaterials(art)
 parent.innerHTML='<section class="catalog"><div class="eyebrow"><i class="slashes"></i>FIELD ARCHIVE</div><h2>模型检视</h2><div id="choices">'+
 catalog.map((o,i)=>'<button data-pick="'+i+'"><span>'+String(i+1).padStart(2,'0')+'</span>'+o[0]+'<small>'+(i>=3?o[1]:o[2])+'</small></button>').join('')+
 '</div></section><div class="exhibit"><div id="motions"></div><div id="footprint"></div><canvas id="orbit" aria-label="可旋转的三维模型" tabindex="0"></canvas><div class="viewtools"><strong id="objectCode"></strong><span>'+help+'</span><div><button data-step="-1" title="缩小" aria-label="缩小">−</button><button data-step="1" title="放大" aria-label="放大">+</button><button data-step="2">特写</button><button data-step="0">复位</button></div></div></div>';
 const cv=parent.querySelector('#orbit'),disc=parent.querySelector('#footprint'),label=parent.querySelector('#objectCode')
 const renderer=new Raster(cv,null),scene=new T.Scene(),camera=new T.PerspectiveCamera(26,1,.008,100);
 const center=new T.Vector3(),look=new T.Vector3(),span=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
 const controls=Array.from(parent.querySelectorAll('[data-pick]'));
 let model,n,yaw,pitch,lens=1,tall,extent,baseDistance,draw=0,timer=0,alive=true,drag=null;
 const actions=parent.querySelector('#motions')
 const preview={hold:carryFor(0),x:0,y:0,z:0,i:3,phase:.13,speed:0,walk:0,turn:0,moveDir:0}
 let action=0,active=false,anim=0,clock=0,prior=0,speed=0;
 // Ground each foot separately in the viewer, including heel lift.
 const anchors=[1,-1].flatMap(s=>[.015,-.141].map(z=>({key:'foot'+s,z,p:new T.Vector3()})))
 const point=new T.Vector3()
 function contact(){
  if(n!==0||pitch<-.21||lens>1.5)return
  const c=renderer.ctx
  c.save();c.globalCompositeOperation='destination-over'
  for(const {p} of anchors){
   const strength=clamp(1-5.2*p.y)*clamp((pitch+.21)*7)
   if(!strength)continue
   point.copy(p);point.y=0;point.project(camera)
   const x=(1+point.x)*renderer.w*.5,y=(1-point.y)*renderer.h*.5
   const radius=renderer.h*lens/extent*(.146+.32*p.y)
   c.save();c.translate(x,y);c.scale(radius,radius*Math.max(.143,Math.abs(Math.sin(pitch))))
   const g=c.createRadialGradient(0,0,0,0,0,1)
   g.addColorStop(0,'rgba(0,6,10,'+strength*.69+')');g.addColorStop(1,'rgba(0,6,10,0)')
   c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
  }
  c.restore()
 }
 function setPose(dt){
  clock+=dt
  if(n===0){
   const next=[0,1.1,3.5][action]
   speed+=(next-speed)*(1-Math.exp(-dt*9))
   preview.speed=speed
   const effort=clamp(speed/1.04)
   preview.phase=(preview.phase+speed*dt/strideLength(speed))%1
   hanging(preview,dt,preview.phase,effort,0,clock)
   const pose=characterPose(preview,clock,0,0,0,effort)
   model.updatePose(pose)
   for(const {p,key,z} of anchors){
    p.copy(bind[key]);p.y-=.147;p.z+=z;p.applyMatrix4(pose[key])
   }
  }else if(n===1){
   for(const [key,part] of Object.entries(model.userData.parts)){
    if(!key.startsWith('wheel_'))continue
    const side=key.includes('L')?-1:1,z=([373,593,739][Number(key.at(-1))]-543.5)*.00915
    part.rotation.x=-clock*2.67
    const o=new T.Vector3(side*76*.0111,.579,z)
    part.position.copy(o).sub(o.clone().applyQuaternion(part.quaternion))
   }
  }else if(n===2){
   const {blades,tail}=model.userData.parts;blades.rotation.y=clock*3.27;tail.rotation.x=clock*6.17
  }else if(kits[galleryItems[n-3]]?.bolt){cycleProp(model,clock%1.82)}
  else yaw+=dt*.42
 }
 function playTick(t){
  if(!alive||!active)return
  anim=requestAnimationFrame(playTick)
  if(document.hidden||!cv.clientHeight){prior=0;return}
  const dt=prior?(t-prior)*.001:1/30
  if(dt<.03)return
  prior=t
  setPose(Math.min(.105,dt))
  paintFrame(true)
 }
 function toggle(run){
  active=run
  cancelAnimationFrame(anim);prior=0
  const key=actions.querySelector('[data-toggle]')
  key.textContent=active?'暂停':'播放';key.setAttribute('aria-label',active?'暂停动作':'播放动作')
  if(active)anim=requestAnimationFrame(playTick)
  else schedule()
 }
 function motionMenu(){
  cancelAnimationFrame(anim);active=false;prior=0;clock=0;speed=0;action=0;preview.phase=.13;preview.swing=null
  actions.innerHTML=(n===0?['待机','步行','奔跑'].map((title,i)=>'<button data-motion="'+i+'" aria-pressed="'+(i===0)+'">'+title+'</button>').join(''):'<span>'+(n===1?'车轮演示':n===2?'旋翼演示':kits[galleryItems[n-3]]?.bolt?'拉栓动作':'环绕展示')+'</span>')+'<button data-toggle>播放</button>'
  const choices=Array.from(actions.querySelectorAll('[data-motion]'))
  choices.forEach((b,i)=>b.onclick=()=>{
   action=i;choices.forEach((el,j)=>el.setAttribute('aria-pressed',i===j))
   toggle(true)
  })
  actions.querySelector('[data-toggle]').onclick=()=>toggle(!active)
  if(n===0)setPose(0)
  toggle(n===0||kits[galleryItems[n-3]]?.bolt)
 }
 function paintFrame(fast=false){
  if(!alive||!cv.isConnected||!cv.clientWidth||!cv.clientHeight)return;
  const w=cv.clientWidth,h=cv.clientHeight,scale=Math.min(fast?(drag?.9:1.18):2.25,Math.sqrt((fast?1070000:3100000)/(w*h)));
  const W=Math.round(w*scale),H=Math.round(h*scale);
  if(renderer.w!==W||renderer.h!==H)renderer.setSize(W,H);
  camera.aspect=w/h;camera.updateProjectionMatrix();
  const angle=Math.tan(camera.fov*Math.PI/360);
  tall=Math.max(span.y,span.z/camera.aspect);
  if(n===2)tall=Math.max(5.68,15.2/camera.aspect)
  extent=tall*(n===2?1.078:n===1?1.24:n===0?1.1:1.15);
  baseDistance=extent/(2*angle);
  const d=baseDistance/lens;
  camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(d).add(look);
  camera.lookAt(look);
  renderer.clearDepth();renderer.buf.fill(0);renderer.render(scene,camera);
  paintGlass(renderer.ctx,W,H,camera,model,true)
  contact()
  // Only full-scale exhibits have a ground shadow. Its projected bounds
  // would otherwise create a large invisible scroll area for small props.
  disc.hidden=n>=2
  if(disc.hidden)return
  const p=new T.Vector3(0,0,0).project(camera);
  disc.style.opacity=n<2&&lens<1.35&&pitch>-.19?(n===0?'.62':'.85'):'0';disc.style.left=(p.x+1)*50+'%';disc.style.top=(cv.offsetTop+(1-p.y)*h*.5)+'px';
  disc.style.width=(n===0?.92:5.9)*h*lens/extent+'px';
  disc.style.height=(n===0?.19:1.07)*h*lens/extent+'px'
 }
 function schedule(fast=false){
  if(draw)cancelAnimationFrame(draw)
  clearTimeout(timer);draw=requestAnimationFrame(()=>{draw=0;paintFrame(fast)})
  if(fast)timer=setTimeout(()=>schedule(),165)
 }
 function reset(close=false){
  yaw=catalog[n][3];pitch=catalog[n][4];look.copy(center);
  lens=close?catalog[n][5]:1
  if(close){
   if(n===0){look.set(0,1.449,-.079);yaw=-.42;pitch=.046}
   if(n===1){look.set(0,1.27,-1.49);yaw=-.77;lens=1.66}
   if(n===2){look.set(0,.18,-1.2);pitch=.03}
   if(n>2&&!kits[galleryItems[n-3]]?.melee)look.set(0,.038,kits[galleryItems[n-3]]?.type==='手枪'?-.105:kits[galleryItems[n-3]]?.bolt?-.085:-.171)
  }
  schedule()
 }
 let cancelDetail
 function select(i){
  cancelDetail?.()
  n=i;if(model)scene.remove(model)
  model=objectAt(n,m,mods);scene.add(model)
  const subject=n<3?['recon','atlas','flight'][n]:galleryItems[n-3]
  cancelDetail=focusDetail(subject,model,rebuild=>{
   if(!alive||n!==i||!cv.isConnected)return
   if(rebuild){
    scene.remove(model)
    model=objectAt(n,m,mods);scene.add(model)
    if(n>2)displayBounds(model).getSize(span)
    // Reapply the current pose without advancing the clock or resetting orbit.
    setPose(0)
   }
   m.visor.userData.sky=m.coating.userData.sky=art.sky
   schedule()
  },true)
  const bounds=n>2?displayBounds(model):new T.Box3().setFromObject(model);bounds.getCenter(center);bounds.getSize(span)
  if(n===0){center.set(0,.914,-.063);span.set(.755,1.821,1.21)}
  if(n===1)center.y=1.36;
  if(n===2)center.set(0,.73,.7);
  label.textContent=n<3?catalog[n][1]:catalog[n][0];
  controls.forEach((b,j)=>{b.setAttribute('aria-pressed',j===n);b.onclick=()=>select(j)})
  const list=controls[n].parentElement,rect=list.getBoundingClientRect(),pick=controls[n].getBoundingClientRect()
  if(pick.top<rect.top)list.scrollTop+=pick.top-rect.top
  else if(pick.bottom>rect.bottom)list.scrollTop+=pick.bottom-rect.bottom
  cv.setAttribute('aria-label',catalog[n][0]+'三维模型，方向键旋转，加减键调节缩放');
  motionMenu();reset()
 }
 function zoom(x){lens=clamp(lens*x,.63,n===1?2.62:n===2?3.3:3.9);schedule(true)}
 const pointers=new Map();
 cv.onpointerdown=e=>{
  cv.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);
  drag={pan:e.button!==0||e.shiftKey};cv.classList.add('grabbing')
 }
 cv.onlostpointercapture=e=>{
  pointers.delete(e.pointerId);
  if(!pointers.size){drag=null;cv.classList.remove('grabbing');schedule()}
 }
 cv.onpointermove=e=>{
  if(!drag||!pointers.has(e.pointerId))return;
  const [x,y]=pointers.get(e.pointerId),dx=e.clientX-x,dy=e.clientY-y;
  pointers.set(e.pointerId,[e.clientX,e.clientY]);
  if(pointers.size===2){
   const [X,Y]=Array.from(pointers).find(([i])=>i!==e.pointerId)[1]
   zoom(Math.hypot(X-e.clientX,Y-e.clientY)/Math.max(1,Math.hypot(X-x,Y-y)))
  }
  if(drag.pan||pointers.size>1){
   const scale=extent/(cv.clientHeight*lens)*(pointers.size>1?.5:1);
   right.setFromMatrixColumn(camera.matrixWorld,0);up.setFromMatrixColumn(camera.matrixWorld,1);
   look.addScaledVector(right,-dx*scale).addScaledVector(up,dy*scale)
  }else{yaw+=dx*.009;pitch=clamp(pitch+dy*.008,-1.42,1.42)}
  schedule(true)
 }
 cv.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(-e.deltaY*.0015,-.35,.35)))};
 cv.ondblclick=()=>reset(lens<1.2)
 cv.onkeydown=e=>{
  if(e.key==='ArrowLeft')yaw-=.17;else if(e.key==='ArrowRight')yaw+=.17;
  else if(e.key==='ArrowUp')pitch=clamp(pitch+.12,-1.42,1.42);
  else if(e.key==='ArrowDown')pitch=clamp(pitch-.12,-1.42,1.42);
  else if(e.key==='='||e.key==='+')zoom(1.2);else if(e.key==='-')zoom(.83);else if(e.key==='0')reset();else return;
  e.preventDefault();schedule()
 }
 for(const t of parent.querySelectorAll('[data-step]'))t.onclick=()=>{
  const v=Number(t.dataset.step);if(v===2||!v)reset(v===2);else zoom(v>0?1.25:.8)
 }
 const observer=new ResizeObserver(()=>schedule());observer.observe(cv);select(begin);
 return ()=>{alive=false;cancelDetail?.();observer.disconnect();cancelAnimationFrame(anim);clearTimeout(timer);cancelAnimationFrame(draw)}
}
