import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.module.js'
import {kits,galleryItems,sidearms} from '../dist/world.js?v=2.22.56'
import {rigs} from '../dist/rigs.js?v=2.22.56'
import {aimRate,pickAttachment,variantsFor,validMask,sockets,fullMask,customize,readMods,installed,dispersion,support,opticChoices,withSight,sightCode} from '../dist/attachments.js?v=2.22.56'
import {fitModel,paintGlass,socketPoint} from '../dist/mounts.js?v=2.22.56'
import {unpack} from '../dist/collection.js?v=2.22.56'
import {viewmodel,Carriage,poseHands} from '../dist/models.js?v=2.22.56'
import {flourish} from '../dist/blade-art.js?v=2.22.56'
import {Round} from '../dist/sim.js?v=2.22.56'
import {Tape} from '../dist/tape.js?v=2.22.56'
import {drawSight} from '../dist/hud.js?v=2.22.56'
import {knifeTime,secondaries} from '../dist/loadout.js?v=2.22.56'
import {profile,readProfile} from '../dist/profile.js?v=2.22.56'

const m={assets:{}}
const camera=new T.PerspectiveCamera(59,1.5,.015,4)
const glass=createCanvas(600,400).getContext('2d')
for(const file of ['kit','arms','addons',...galleryItems.map(id=>'portrait'+id)]){
 const b=gunzipSync(readFileSync(new URL('../dist/art/'+file+'.bin',import.meta.url)))
 Object.assign(m.assets,unpack(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)))
}
for(const {material} of Object.values(m.assets).flat())m[material]??=new T.MeshStandardMaterial({name:material})
const base=structuredClone(kits),all=Object.fromEntries(galleryItems.map(i=>[i,fullMask(i)]))
const tick=(r,n,input={})=>{for(let i=0;i<n;i++)r.update(1/60,{...input})}
const match=(id,mask=0)=>{
 const side=secondaries.includes(id)
 const r=new Round({kit:side?0:id,secondary:side?id:3,mods:{[id]:mask},seed:496})
 r.units=[r.p];r.time=8
 if(side){r.select(1);tick(r,21)}
 assert.equal(r.activeKit,id)
 return r
}
let total=0,combinations=0
for(const id of galleryItems){
 const k=kits[id],parts=sockets[id],mask=all[id]
 assert.equal(parts.length,sidearms.includes(id)?5:6)
 assert.equal(customize(id),k)
 for(let u=0;u<=mask;u++){
  const g=customize(id,u)
  assert.equal(g.mask||0,u)
  assert.equal(g.damage,k.damage)
  assert.equal(g.interval,k.interval)
  assert.equal(!!g.laser,!!(u&8))
  assert.equal(!!g.reticle,!!(u&1)||!!k.reticle)
  assert.equal(!!g.scope,u&1?g.zoom>1:!!k.scope)
  assert(g.kick>0&&g.kick<=k.kick&&g.mag>=k.mag&&g.reload>0)
  const chosen=installed(id,u)
  assert.equal(chosen.reduce((a,p)=>a|p.bit,0),u)
  combinations++
 }
 total+=parts.length
 for(const {bit,slot,name,effect} of parts){
  const g=customize(id,bit)
  assert(name&&effect&&slot)
  assert([g.kick!==k.kick,g.mag!==k.mag,g.reload!==k.reload,g.laser,g.bipod,g.suppressed,g.reticle].some(Boolean))
 }
 const r=match(id,mask)
 assert.equal(r.supply[r.mag],r.gun.mag)
 assert.equal(r.reserve[r.mag],r.gun.mag*5)
 r.supply[r.mag]--;r.refill()
 assert(Math.abs(r.reload-r.loadPlan.span)<1e-9)
 tick(r,Math.ceil(r.loadPlan.span*60)+2)
 assert.equal(r.supply[r.mag],r.gun.mag)
 assert.equal(r.reserve[r.mag],r.gun.mag*5-1)
 for(const level of [1,2]){
  // Both bare and mounted workshop anchors follow the recentered display
  // model, even for native moving magazines and folding supports.
  const display=viewmodel(id,m,true,level,0)
  for(const bits of [0,mask,withSight(id,mask,129)]){
   fitModel(display,m,bits)
   display.position.set(0,0,0);display.updateMatrixWorld(true)
   for(const {bit} of parts){
    const anchor=socketPoint(display,bit)
    assert(anchor.length()<1.3,'Invalid workshop anchor '+id+'/'+bit)
    const offset=new T.Vector3(.04,-.12,.27)
    display.position.copy(offset);display.updateMatrixWorld(true)
    assert(socketPoint(display,bit).distanceTo(anchor.add(offset))<1e-6)
    display.position.set(0,0,0);display.updateMatrixWorld(true)
   }
  }
  const model=viewmodel(id,m,false,level,mask),d=model.userData
  assert.equal(d.level,level)
  if(id===13){
   assert(!d.parts.cap.visible&&!d.parts.irons.visible)
   fitModel(model,m,0)
   assert(d.parts.cap.visible&&d.parts.irons.visible)
   assert.equal(d.L,d.baseLength)
   assert.equal(d.cy,d.iron)
   fitModel(model,m,mask)
  }
  for(const part of parts)assert(d.accessories.some(o=>o.userData.socket===part.bit&&o.children.length))
  assert(d.cy>d.iron&&d.L>d.baseLength)
  assert.equal(d.parts.factoryLens?.visible??false,false)
  if(!['loops','pouch','chargerCase'].includes(parts[4].key)){
   assert(d.parts.pack.children.some(o=>o.userData.socket===16))
   assert(d.newPack.children.some(o=>o.name.startsWith('addon_')))
  }
  r.reload=r.loadPlan.span*.44
  poseHands(model,r,new Carriage())
  if([3,5,6].includes(id)){
   assert(!d.newPack&&d.parts.pack.visible&&d.carrier.visible)
   assert(d.carrier.position.y>0)
   assert.equal(d.parts.pack.position.length(),0)
  }else assert(d.newPack.visible&&!d.parts.pack.visible)
  r.reload=0
  poseHands(model,r,new Carriage())
  assert(!d.newPack?.visible&&!d.carrier?.visible&&d.parts.pack.visible)
  model.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)))
  r.fire()
  tick(r,k.bolt?29:3)
  const h=new Carriage()
  poseHands(model,r,h)
  const active=d.shells.filter(s=>s.o.visible)
  assert.equal(active.length,1)
  assert(active[0].o.matrixWorld.elements.every(Number.isFinite))
  if(id===7)assert(d.belt.length===6&&d.belt.every(o=>o.visible))
  tick(r,90);poseHands(model,r,h)
  assert(d.shells.every(s=>!s.o.visible))
  r.supply[r.mag]=r.gun.mag
  const prev=[...d.accessories]
  fitModel(model,m,0)
  assert(prev.every(o=>o.parent===null))
  assert.equal(d.cy,k.factory?rigs[id].factory/1000:d.iron)
  if(k.factory)assert.equal(d.parts.factoryLens.visible,true)
  fitModel(model,m,mask)
  assert.equal(d.accessories.length,prev.length)
  if(id===6||!r.gun.scope){
   const aim=id===6?0:1
   const g=viewmodel(id,m,false,level,aim)
   const snap=match(id,aim)
   snap.ads=1
   poseHands(g,snap,new Carriage())
   const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1),.023,1.65)
   const visible=[]
   g.traverseVisible(o=>{if(o.isMesh)visible.push(o)})
   assert.equal(ray.intersectObjects(visible,false).length,0,'Obstructed sight '+id+' level '+level)
  }
 }
}
assert.deepEqual(kits,base)
assert.equal(total,100);assert.equal(combinations,1024)
let configurations=0,pictures=0
const noReticle=new Proxy({},{get(){throw Error('Unexpected HUD marking on iron sight')}})
for(const id of galleryItems){
 const sights=opticChoices(id),k=kits[id],bare=sights[0].code
 assert.equal(sights[0].key,'iron')
 assert.equal(sights.length,k.factory?6:5)
 assert.equal(sights.filter(s=>s.key==='vmx').length,1)
 assert.equal(new Set(sights.map(p=>p.key)).size,sights.length)
 const known=new Set()
 for(const s of sights){
  for(let other=0;other<fullMask(id);other+=2){
   const v=withSight(id,other,s.code)
   known.add(v);configurations++
   assert.equal(sightCode(v),s.code)
   assert.equal(withSight(id,v,bare),other|bare)
   assert.equal(readMods({[id]:v},true)[id]||0,v)
   const g=customize(id,v),mods=installed(id,v)
   assert.equal(g.mask||0,v)
   assert.equal(!!g.reticle,!!(v&1)||!!(s.key==='factory'&&k.reticle));assert.equal(g.damage,k.damage);assert.equal(g.bolt,k.bolt)
   assert.deepEqual(mods.map(p=>p.bit),sockets[id].filter(p=>v&p.bit).map(p=>p.bit))
   if(v&1)assert.equal(mods[0].key,s.key)
   if(s.key==='iron')assert(!g.scope&&!g.reticle)
   if(s.key==='vmx'){
    assert.equal(g.reticle,'vmx')
    assert.equal(g.zoom,1)
    assert.equal(g.scope,false)
    if(!other)assert.equal(g.handling,1.2)
   }
  }
 }
 for(let v=0;v<256;v++)if(!known.has(v))assert.throws(()=>readMods({[id]:v},true))
 for(const level of [1,2]){
  const model=viewmodel(id,m,false,level,0),d=model.userData
  for(const s of [...sights,sights[0]]){
   const v=withSight(id,fullMask(id),s.code),r=match(id,v)
   assert.equal(new Tape(r.config).cfg.mods[id],v)
   r.ads=1;fitModel(model,m,v);poseHands(model,r,new Carriage())
   const mounted=d.accessories.filter(o=>o.userData.socket===1)
   const hasWindow=['micro','reflex','enclosed','holo'].includes(s.key)
   assert.equal(d.reflector,hasWindow?mounted[0]:null)
   assert.equal(d.pane,s.key==='vmx'?mounted[0]:null)
   assert.deepEqual(mounted.map(o=>o.name),s.code&1?[s.key]:[])
   if(k.factory)assert.equal(d.parts.factoryLens.visible,s.key==='factory')
   if(id===2)assert.equal(d.parts.backup.visible,s.key==='iron')
   if(s.key==='iron'){
    assert.equal(d.cy,d.iron);assert.equal(r.scopeMix,0)
    drawSight(noReticle,320,180,640,360,r)
   }
   if(!r.gun.scope){
    const meshes=[]
    model.traverseVisible(o=>{if(o.isMesh)meshes.push(o)})
    const probe=y=>new T.Raycaster(new T.Vector3(0,y,0),new T.Vector3(0,0,-1),.023,1.65).intersectObjects(meshes,false)
    assert.equal(probe(0).length,0,'Blocked '+id+' '+s.key+' level '+level)
    if(hasWindow){
     glass.clearRect(0,0,600,400)
     paintGlass(glass,600,400,camera,model)
     const region=glass.getImageData(220,140,160,120).data
     assert(region.some((v,i)=>i%4===3&&v>8),'Missing rim '+id+' '+s.key)
     assert(!glass.getImageData(298,198,4,4).data.some(v=>v>0),'Tinted centre '+id+' '+s.key)
     glass.clearRect(0,0,600,400)
     d.reflector.visible=false
     paintGlass(glass,600,400,camera,model)
     assert(!glass.getImageData(220,140,160,120).data.some(v=>v>0))
     d.reflector.visible=true
    }
    if(s.key==='vmx'){
     assert.equal(r.magnification,1)
     assert.equal(r.scopeMix,0)
     // The projected coating should catch light on the perimeter but
     // leave the target and the centre of the reticle completely clear.
     glass.clearRect(0,0,600,400)
     paintGlass(glass,600,400,camera,model)
     assert(glass.getImageData(220,140,160,120).data.some(v=>v>0))
     assert(!glass.getImageData(299,199,2,2).data.some(v=>v>0))
     model.visible=false
     glass.clearRect(0,0,600,400)
     paintGlass(glass,600,400,camera,model)
     assert(!glass.getImageData(220,140,160,120).data.some(v=>v>0))
     model.visible=true
     // Keep a wide rectangle clear on both sides of the reticle. Use
     // the actual view pose, including front posts and all other mods.
     const checkClear=(x,y)=>{
      const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(x,y,-1).normalize(),.023,1.65)
      assert.equal(ray.intersectObjects(meshes,false).length,0,'VMX obstruction '+id+' '+level+' '+x+' '+y)
     }
     for(const x of [-.042,-.022,0,.022,.042])for(const y of [-.037,-.025,0,.025,.035])checkClear(x,y)
     if(id===1||id===8)checkClear(0,-.052)
    }
    if(s.key==='iron'){
     const below=probe(-.0012)
     assert(below.length,'Missing front post '+id+' level '+level)
    }
    pictures++
   }else assert.equal(r.scopeMix,1)
  }
 }
}
assert.equal(configurations,2784)

// Enumerate compound selections, including the high bits. Swapping a part,
// cycling the sights and restoring the stock component must be lossless.
let loadouts=0
for(const id of galleryItems){
 const slots=sockets[id],seen=new Set()
 function enumerate(i,mask){
  if(i===slots.length){
   assert(validMask(id,mask));assert(!seen.has(mask));seen.add(mask)
   const gun=customize(id,mask)
   assert.equal(gun.mask||0,mask)
   assert.equal(gun.damage,kits[id].damage)
   assert.equal(gun.interval,kits[id].interval)
   assert(gun.kick>0&&gun.kick<=kits[id].kick&&gun.mag>=kits[id].mag&&gun.reload>0)
   assert.equal(readMods({[id]:mask},true)[id]||0,mask)
   const parts=installed(id,mask)
   assert.equal(parts.reduce((bits,p)=>pickAttachment(id,bits,p.bit,p.key),sightCode(mask)),mask)
   return
  }
  const {bit}=slots[i]
  if(bit!==1)enumerate(i+1,mask)
  for(const part of variantsFor(id,bit)){
   const next=pickAttachment(id,mask,bit,part.key)
   assert.equal(pickAttachment(id,next,bit,null),mask)
   enumerate(i+1,next)
  }
 }
 enumerate(0,0)
 loadouts+=seen.size
 const models=[1,2].map(level=>viewmodel(id,m,false,level,0))
 for(const {bit} of slots.slice(1)){
  const options=variantsFor(id,bit),effects=new Set()
  assert(options.length>=2)
  for(const {key,name,effect} of options){
   assert(key&&name&&effect)
   const mask=pickAttachment(id,0,bit,key),g=customize(id,mask)
   const [selected]=installed(id,mask)
   assert.equal(selected.key,key)
   assert.equal(withSight(id,withSight(id,mask,129),0),mask)
   effects.add(JSON.stringify([g.kick,g.reload,g.mag,g.bipod,g.suppressed,g.flashScale,g.movePenalty,g.laserSpread,aimRate(g)]))
   for(const model of models){
    fitModel(model,m,mask)
    const d=model.userData,part=d.accessories.find(o=>o.userData.socket===bit)
    assert.equal(part?.name,key,'Missing '+key+' on '+id+' level '+d.level)
    assert(part.children.length)
    if(bit===2)assert(d.L>0)
    if(bit===4)assert.equal(!!d.legs,!!g.bipod)
    if(bit===8)assert(d.diode&&/^#[0-9a-f]{6}$/.test(g.laserColor))
    if(bit===16&&[1,7,20].includes(id)){
     const children=d.parts.pack.children.filter(o=>o.isMesh)
     assert(children.length)
     assert(children.every(o=>o.visible===(key==='pull')))
    }
    model.updateMatrixWorld(true)
    part.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)))
    fitModel(model,m,0)
    assert.equal(part.parent,null)
    assert.equal(d.accessories.length,0)
   }
  }
  assert.equal(effects.size,options.length,'Repeated socket effect '+id+' / '+bit)
 }
}
assert.equal(loadouts,48312)
for(const invalid of [(3<<8)|2,(3<<10)|4,(3<<12)|8,(2<<14)|16,(2<<16)|32,1<<18]){
 assert(!validMask(0,invalid))
 assert.throws(()=>readMods({0:invalid},true))
}
assert(!validMask(3,(1<<16)|32))
assert.throws(()=>pickAttachment(3,0,4,'pod'))
console.log(loadouts,'unique valid loadouts and variant meshes at both levels')

for(const v of [256,-1,1.5,'65',null,Infinity,NaN,2**32+65])assert.throws(()=>readMods({0:v},true))
console.log(configurations,'validated builds and',pictures,'unobstructed open sight pictures')
assert.deepEqual(readMods({0:1,1:-2,3:32,4:1,10:1}),{0:1})
assert.throws(()=>readMods({3:32},true))
const settings={mods:all,kit:0,secondary:9,sidearm:9,volume:80,sens:33,quality:1,format:0,team:0,level:2,shake:1,fps:0,fov:65,music:60,feedback:80,mute:false,brightness:70}
const zero={played:0,wins:0,downs:0}
const p=profile(settings,{...zero,assists:0,points:0,seconds:0,deaths:0,byMode:[zero,zero,zero]})
assert.deepEqual(readProfile(JSON.stringify(p)).settings.mods,all)
const mixed=Object.fromEntries(galleryItems.map(id=>[id,withSight(id,fullMask(id),kits[id].bolt?128:65)]))
const envelope=profile({...settings,mods:mixed},p.career)
assert.deepEqual(readProfile(JSON.stringify(envelope)).settings.mods,mixed)
const vmx=Object.fromEntries(galleryItems.map(id=>[id,withSight(id,fullMask(id),129)]))
assert.deepEqual(readProfile(JSON.stringify(profile({...settings,mods:vmx},p.career))).settings.mods,vmx)
const r=match(0,8),baseline=match(0)
assert(Math.abs(dispersion(r)/dispersion(baseline)-.75)<1e-6)
const tape=new Tape(r.config),next=match(0,8)
tape.action(r,'laser');tape.capture(r,{})
tape.read(next,0)
assert(!r.laserOn&&!next.laserOn)
assert.equal(dispersion(r),dispersion(baseline))
const noDraw=new Proxy({},{get(){throw Error('Permanent hip-fire mark')}})
for(const a of [r,baseline])for(const ads of [0,.16,.36,.52]){
 a.ads=ads;drawSight(noDraw,320,180,640,360,a)
}
r.ads=0;r.toggleLaser()
r.p.pitch=-.32;assert(r.laserDistance()>0)
r.inspect();tick(r,2);assert.equal(r.laserDistance(),0)
tick(r,1,{tap:true});assert.equal(r.inspectLeft,0)
const pod=match(5,4),bare=match(5)
pod.p.prone=bare.p.prone=1
assert.equal(support(pod),1)
assert(Math.abs(dispersion(pod)/dispersion(bare)-.65)<1e-6)
pod.fire();bare.fire()
assert(Math.abs(pod.p.pitch/bare.p.pitch-.6)<1e-6)
pod.p.moving=3;assert.equal(support(pod),0)
const climb=bits=>{
 const r=match(0,bits);r.aim=true;tick(r,42)
 for(let n=0;n<80&&r.shots<8;n++)tick(r,1,{fire:true})
 assert.equal(r.shots,8)
 return r.p.pitch*180/Math.PI
}
assert(climb(0)>2.9&&climb(0)<5.5);assert(climb(63)<climb(0))
for(const id of [10,11]){
 const d={id,profile:new T.Group(),edge:new T.Group(),free:new T.Group()}
 const part=id===10?d.free:d.profile
 flourish(d,knifeTime.inspect*.49)
 assert(Math.abs(part.rotation.z)>5.8)
 flourish(d,knifeTime.inspect)
 assert(Math.abs(Math.abs(part.rotation.z)-4*Math.PI)<.001)
 flourish(d,0);assert.equal(Math.abs(part.rotation.z),0)
}
console.log(total,'sockets across',combinations,'gun builds, meshes at two levels, ADS, reload, recoil, laser, replay, profile and blade pivots passed.')
