import {rollAtlas,refineScorch,collapsedAtlas} from './fleet.js?v=2.22.34'
import {demolitionArt} from './demolition-art.js?v=2.22.34'
import {rocketArt} from './rocket-art.js?v=2.22.34'
import {serviceTread} from './viaduct.js?v=2.22.34'
import {roofAt} from './roofs.js?v=2.22.34'
import {droppedGun,refineContact,squadArms} from './squad.js?v=2.22.34'
import {deathView} from './fallen.js?v=2.22.34'
import {fitModel,paintGlass} from './mounts.js?v=2.22.34'
import {kits} from './world.js?v=2.22.34'
import {createResolutionController} from './resolution-controller.js?v=2.22.34'
import {createRenderDiagnostics} from './render-diagnostics.js?v=2.22.34'
import {cast,castPose} from './handling.js?v=2.22.34'
import {Daylight,skyBelt,paintProbe} from './daylight.js?v=2.22.34'
import {Ruins} from './ruins.js?v=2.22.34'
import {finish} from './finish.js?v=2.22.34'
import {deckAt,roomAt} from './layout.js?v=2.22.34'
import {Contacts} from './contact.js?v=2.22.34'
import {createLights,contactLight,anchorSun,sizeDepth} from './relight.js?v=2.22.34'
import {Raster} from './raster.js?v=2.22.34';
import * as T from './vendor/three.module.js';
import {around,clamp,rand,dist} from './world.js?v=2.22.34';
import {handShadows,V,PI,paint,glow,flame} from './geo.js?v=2.22.34';
import {infantry,dress,collect,finishProp} from './collection.js?v=2.22.34';
import {Carriage,viewmodel,poseHands,climbingHands,rover,helicopter} from './models.js?v=2.22.34';
import {terrain} from './port.js?v=2.22.34';

import {gearContact,scorchSheet,prepare,detailFor,propDetail,propAtlas} from './preparation.js?v=2.22.34'
export const loadImages=(which='catalog',ids=[],progress)=>prepare(which,ids,progress)
// A shared prefiltered sky provides directionally consistent reflections on coated and bare surfaces.
function environment(renderer,art){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
 paintProbe(canvas.getContext('2d'),skyBelt(art.sky))
 const src=new T.CanvasTexture(canvas);src.colorSpace=T.SRGBColorSpace;
 const baker=new T.PMREMGenerator(renderer),env=baker.fromEquirectangular(src);baker.dispose();src.dispose();return env
}
function lights(s){
 s.add(new T.HemisphereLight(0xd9eaff,0xa9a098,1.69));
 const key=new T.DirectionalLight(0xffd9aa,2.68);key.position.set(-43,58,-82);s.add(key);
 const fill=new T.DirectionalLight(0xb6dafd,.51);fill.position.set(30,22,32);s.add(fill);
 return key
}
// Link against the actual camera, lights and shadow settings. compile() kicks
// off parallel linking without reading the results back or uploading a texture.
function* warmLauncher(view){
 // The same tube and projectile use different lighting in the player's
 // hands and in the world. Both are already in memory, without the gloves.
 view.launcherPrepared=true
 yield view.gl.compile(view.rocketry.mount,view.lens,view.vm)
 yield view.gl.compile(view.rocketry.mount,view.cam,view.s)
}
function* warmCombat(view,blade,breakthrough){
 const {gl,cam,s,vm,lens,contacts}=view
 for(const mesh of view.issued.reserve())yield gl.compile(mesh,cam,s)
 yield gl.compile(view.flare,lens,vm)
 yield gl.compile(contacts.stamps,cam,s)
 yield gl.compile(contacts.batch.metal[0],cam,s)
 yield gl.compile(view.frags[0],cam,s)
 // Both blades use the same finishes. The selected rig already contains
 // the hidden grenade and gloves, and needs no additional download.
 yield gl.compile(view.equip(blade),lens,vm)
 if(breakthrough)yield* warmLauncher(view)
 const falling=new Map()
 for(const mesh of view.army.reserveFallen()){
  yield gl.compile(mesh,cam,s)
  const program=gl.properties?.get(mesh.material)?.currentProgram
  if(program)falling.set(program,mesh)
 }
 // Some drivers finish pipeline creation only at the first draw. Submit a
 // degenerate copy of each completed variant on a separate idle frame. The
 // copy shares the geometry and skin, casts no shadow and covers no pixels.
 for(const [program,mesh] of falling){
  if(program.isReady?.()){
   const sample=mesh.clone(false)
   sample.visible=true;sample.frustumCulled=sample.castShadow=false
   // A rigid part may already carry a manually updated body pose.
   sample.scale.setScalar(0);sample.updateMatrix()
   sample.onAfterRender=()=>sample.removeFromParent()
   s.add(sample)
  }
  yield
 }
}
// Crop both vertices and UVs. Squeezing the whole contact field into
// a tread would move its darkest parts away from the supporting metal.
function cropShadow(patch,center=0,depth=Infinity){
 const {uv}=patch.geometry.attributes,w=patch.geometry.parameters.width
 const left=Math.max(-w/2,center-depth/2),right=Math.min(w/2,center+depth/2)
 patch.position.x=(left+right)/2
 patch.scale.x=(right-left)/w
 for(let i=0;i<4;i++)uv.setX(i,.5+(i%2?right:left)/w)
 uv.needsUpdate=true
}
// Only the displayed pose moves. The round keeps the original point for
// pickup, ammunition, expiration and replay, even on a discrete stair.
function seatDrop(gun,q,boxes){
 let {x,y,z}=q,yaw=q.yaw+1.1
 let step=serviceTread(x,z,y)
 if(!step)for(const b of around(boxes,x,z)){
  if(!b.stair||x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ||Math.abs(b.top-y)>.21)continue
  const cross=b.w<b.d
  const dx=cross?.08:0,dz=cross?0:.08
  const sign=Math.sign(deckAt(x-dx,z-dz,y)-deckAt(x+dx,z+dz,y))
  step={x:b.x,z:b.z,y:b.top+(roofAt(x,z)?.003:.0005),width:Math.max(b.w,b.d),depth:Math.min(b.w,b.d),cross,sign}
  break
 }
 const patch=gun.children[1]
 if(!step)cropShadow(patch)
 else{
  const {width,depth,cross,sign}=step,size=gun.userData.size
  const margin=Math.max(0,(width-size.z)/2-.24)
  const across=clamp(cross?z-step.z:x-step.x,-margin,margin)
  // Lay the long axis across the flight. Keep cases and magazines off
  // the uphill riser and the shadow inside the edge of a narrow tread.
  const free=(depth-size.x)/2-.012
  const along=free<0?-sign*free:clamp(cross?x-step.x:z-step.z,-free,free)
  x=step.x+(cross?along:across);z=step.z+(cross?across:along);y=step.y
  yaw=cross?(Math.cos(yaw)<0?PI:0):(Math.sin(yaw)<0?-PI/2:PI/2)
  cropShadow(patch,-along*(cross?Math.cos(yaw):-Math.sin(yaw)),depth)
 }
 gun.position.set(x,y+.0014,z)
 gun.rotation.y=yaw
}

export class Display{
 constructor(canvas,context,art,r,cfg){
  this.saveData=!!navigator.connection?.saveData
  this.soft=!context;this.gl=this.soft?new Raster(canvas,art):new T.WebGLRenderer({canvas,context,alpha:false,antialias:context.getContextAttributes()?.antialias,powerPreference:'high-performance'});
  this.diagnostics=this.soft?null:createRenderDiagnostics(this.gl,cfg.fps)
  this.gl.autoClear=false;this.cfg=cfg;
  this.s=new T.Scene();this.s.fog=new T.FogExp2(0xb6c8d0,.0067);
  this.cam=new T.PerspectiveCamera(66,1,.065,450);this.cam.rotation.order='YXZ';
  this.vm=new T.Scene();this.lens=new T.PerspectiveCamera(59,1,.015,4);
  if(!this.soft){
   this.env=environment(this.gl,art);
   this.s.environment=this.vm.environment=this.env.texture;
   this.s.environmentIntensity=.79;this.vm.environmentIntensity=1.29;
  }
  this.sun=lights(this.s);this.s.add(this.sun.target);this.viewKey=lights(this.vm);this.sun.castShadow=true;
  if(!this.soft)contactLight(this.vm,this.viewKey)
  const sh=this.sun.shadow;Object.assign(sh.camera,{left:-82,right:82,top:107,bottom:-107,near:1,far:239});sh.camera.updateProjectionMatrix();
  sh.mapSize.set(2048,2048);sh.normalBias=.055;sh.bias=-.00026;
  this.gl.shadowMap.type=T.PCFSoftShadowMap;this.gl.shadowMap.autoUpdate=false;
  this.materials=dress(paint(art),art)
  this.loot=[];this.contactAtlas=art['gear-contact']
  if(!this.soft)finish(this.materials)
  this.roof=0;this.ambient=this.vm.children.find(o=>o.isHemisphereLight)
  this.map=terrain(this.s,r,art,this.materials,this.soft,this.gl.capabilities?.maxTextureSize)
  this.contacts=new Contacts(this.s,this.map,this.soft)
  this.rocketry=rocketArt(this)
  this.issued=squadArms(this.s,this.materials,this.soft,this.rocketry.mount)
  this.pendingFire=[]
  this.army=infantry(this.s,this.materials,this.soft,this.issued)
  this.apc=rover(this.materials,this.soft)
  this.stranded=collapsedAtlas(this.materials)
  this.s.add(this.apc,this.stranded)
  this.footing=new T.Group();
  const spot=new T.MeshBasicMaterial({color:0x0b0d0d,transparent:true,depthWrite:false,opacity:.47});
  const patch=new T.CircleGeometry(1,16);
  for(const [x,z,a,b] of [[0,0,1.31,2.78],...[-1,1].flatMap(side=>[-1.56,.45,1.79].map(z=>[side*.865,z,.43,.61]))]){
   const plane=new T.Mesh(patch,spot);plane.rotation.x=-PI*.5;plane.position.set(x,.037+(x?.005:0),z);plane.scale.set(a,b,1);
   this.footing.add(plane)
  }
  this.s.add(this.footing);
  this.hawks=[helicopter(this.materials,this.soft?0:2),helicopter(this.materials,this.soft?0:2)];for(const a of this.hawks)this.s.add(a.heli);
  this.ruins=new Ruins(this.s,this.soft);this.lastChip=-1;this.impactT=-10;this.push=0
  this.mods=r.mods;this.guns=new Map();this.held=null;this.triedDetail=new Set();this.finishes=new Set()
  // Every field model is available already. Build a view rig and request its
  // optional close-up only when that weapon is drawn.
  this.flashTex=glow();this.smokeTex=glow('smoke');
  this.spark=(color,alpha,mode=0)=>new T.Sprite(new T.SpriteMaterial({map:mode?this.smokeTex:this.flashTex,color,transparent:true,opacity:alpha,depthWrite:false,blending:mode?T.NormalBlending:T.AdditiveBlending}));
  this.flare=this.spark(0xffb844,1);this.vm.add(this.flare);
  this.muzzle=new T.PointLight(0xff7a32,0,.8);this.vm.add(this.muzzle);
  this.embers=[0,1,2,3,4].map(n=>flame(n));
  this.pillars=this.map.fires.map(([x,z,wreck])=>{
   const cloud=Array.from({length:12},()=>{let b=this.spark(0x4b4e50,.6,1);this.s.add(b);return b});
   const flame=Array.from({length:5},(_,i)=>{let b=this.spark(i===4?0xff9f20:0xff5416,.99);this.s.add(b);return b});
   const sparks=Array.from({length:wreck?14:0},(_,i)=>{
    const b=this.spark(i%3===0?0xffce7b:0xff702d,1.22);b.renderOrder=2;this.s.add(b);return b
   });
   return {x,z,cloud,flame,sparks,wreck}
  });
  // Crosswinds carry a thin veil of salt spray and backlit dust through the apron.
  this.haze=Array.from({length:18},(_,i)=>{
   const o=this.spark(i%3?0xbecdd4:0xffcd91,.19,1)
   this.s.add(o);return o
  })
  this.trail=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color:0xffce74,transparent:true,opacity:.9,blending:T.AdditiveBlending,depthWrite:false}),96);
  this.trail.frustumCulled=false;this.s.add(this.trail);
  this.sparkList=Array.from({length:24},()=>{const o=this.spark(0xff8822,1);o.visible=false;this.s.add(o);return o});
  this.dust=Array.from({length:12},()=>{const o=this.spark(0x9e866d,.74,1);o.visible=false;this.s.add(o);return o});
  this.frags=Array.from({length:3},()=>{
   const o=collect(this.materials,'tideBall1');o.visible=false;this.s.add(o);return o
  })
  this.streaks=[];this.index=0;this.si=0;this.frame=0;this.quality=-1;
  this.relight=createLights(this);this.carriage=new Carriage();this.daylight=new Daylight(this);
  this.resolution=createResolutionController()
  this.shake=0;this.dynamic=1;this.stamp=0;this.n=0;this.scale=0;
 }
 prepareShaders(blade,breakthrough){
  if(this.frame===2){
   this.canPrepare=!this.soft&&!!globalThis.requestIdleCallback&&this.gl.extensions.has('KHR_parallel_shader_compile')
   if(this.canPrepare)this.combatShaders=warmCombat(this,blade,breakthrough)
  }
  if(this.canPrepare&&breakthrough&&!this.launcherPrepared&&!this.combatShaders)this.combatShaders=warmLauncher(this)
  if(!this.combatShaders||this.linkQueued||this.frame%6!==3)return
  this.linkQueued=true
  requestIdleCallback(deadline=>{
   this.linkQueued=false
   if(document.hidden||this.gl.getContext().isContextLost())return
   // On high refresh displays most idle slices round down to 0 ms. Bound
   // deferrals so a busy frame loop can't starve the first shot indefinitely.
   if(!deadline.didTimeout&&deadline.timeRemaining()<1&&this.frame-(this.lastLinkFrame||0)<18)return
   this.lastLinkFrame=this.frame
   if(this.combatShaders.next().done)this.combatShaders=null
  },{timeout:100})
 }
 equip(id){
  const sharp=this.cfg.quality!==0&&(!this.soft||this.cfg.quality===2)
  const level=sharp&&this.materials.assets['gear'+id+'_2']?2:1
  if(!this.saveData&&sharp&&!kits[id].melee&&level===1&&!this.triedDetail.has(id)){
   this.triedDetail.add(id)
   detailFor(id).then(a=>{if(!a)setTimeout(()=>this.triedDetail.delete(id),9000)})
  }
  if(sharp&&!this.saveData&&!this.soft&&propAtlas(id)&&!this.finishes.has(id)){
   this.finishes.add(id)
   propDetail(id).then(art=>finishProp(this.materials,art,propAtlas(id)))
  }
  const key=id*10+level
  if(!this.guns.has(key)){
   const gun=viewmodel(id,this.materials,false,level,this.mods[id]||0)
   gun.visible=false;this.vm.add(gun);this.guns.set(key,gun)
  }
  const gun=this.guns.get(key)
  const mask=this.mods[id]||0
  fitModel(gun,this.materials,mask)
  if(!this.soft&&gun.userData.shadowMask!==mask){
   // A new fitting can introduce materials below an existing rig.
   for(const group of gun.userData.accessories||[])this.daylight?.include(group)
   handShadows(gun);gun.userData.shadowMask=mask
  }
  return gun
 }
 groundGear(r){
  if(!r.drops.length&&!this.shownDrops?.length)return
  const nearby=r.drops.filter(q=>dist(q,r.p)<14&&Math.abs(q.y-r.p.y)<5)
  nearby.sort((a,b)=>dist(a,r.p)-dist(b,r.p))
  nearby.length=Math.min(5,nearby.length)
  // Drops are immutable within a round. Avoid rebuilding the shadow map,
  // contact texture or support transform as the camera circles the site.
  if(this.shownDrops?.length===nearby.length&&nearby.every(q=>this.shownDrops.includes(q)))return
  this.shownDrops=nearby
  if(nearby.length&&!this.contactAtlas&&!this.contactRequested&&!this.saveData){
   this.contactRequested=true
   gearContact().then(sheet=>{
    if(!sheet)return
    this.contactAtlas=sheet
    for(const gun of this.loot)refineContact(gun,sheet)
   })
  }
  for(const gun of this.loot)gun.visible=false
  for(const q of nearby){
   const key='gear'+q.id+'_1'
   let gun=this.loot.find(o=>!o.visible&&o.name===key)
   if(!gun){
    gun=droppedGun(this.materials,q.id,this.loot.find(o=>o.name===key),this.contactAtlas)
    this.s.add(gun);this.loot.push(gun)
   }
   seatDrop(gun,q,r.boxes)
   gun.visible=true
  }
  this.gl.shadowMap.needsUpdate=true
 }
 resize(){
  const q=this.cfg.quality,gl=this.gl;
  if(this.quality!==q){
   if(!this.soft&&this.viewKey)sizeDepth(this.viewKey,q,gl.capabilities.maxTextureSize)
   this.resolution.reset();this.quality=q;gl.shadowMap.enabled=q!==0;gl.shadowMap.needsUpdate=true;this.stamp=this.n=0;this.dynamic=q===0?.68:q===2?1.26:this.soft?.676:.94
  }
  const scale=Math.min(this.soft?Math.min((q===2?1152:q===0?560:920)*Math.min(1,this.dynamic*1.44)/Math.max(1,innerWidth),1):this.dynamic,Math.sqrt((q===2?2560*1440:1810000)/(innerWidth*innerHeight)));
  if(this.w!==innerWidth||this.h!==innerHeight||this.scale!==scale){
   this.w=innerWidth;this.h=innerHeight;this.scale=scale;
   gl.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false);
   this.cam.aspect=this.lens.aspect=innerWidth/innerHeight;this.lens.fov=this.cam.aspect<1?73:59;this.lens.updateProjectionMatrix()
  }
 }
 event(k,e,r){
  const t=r.time;
  const fx=(x,y,z,size,color,duration,smoke=false)=>{
   let o=smoke?this.dust[this.si++%12]:this.sparkList[this.index++%24];
   o.material.color.set(color);o.position.set(x,y,z);o.visible=true;o.userData={size,time:t,duration,smoke}
  };
  if(k==='rocket'){
   const {x,y,z,dir:d}=e
   fx(x+d.x,y+d.y,z+d.z,1.35,0xffaf67,.13)
   fx(x-d.x,y-d.y,z-d.z,2.1,0xa19b84,.62,true)
   if(!e.a.i){this.impactT=t;this.push=1.4}
  }
  if(k==='shot'){
   const a=e.a,b=e.at;
   if(a.i&&dist(r.p,a)<17)this.lightfield.burst(a.x,a.z,.097,.69);
   if(a.i)this.pendingFire.push({a,t,at:V(b.x,b.y,b.z)})
   else if(r.p.ride){
    const p=V(a.x+Math.sin(a.yaw)*.89,a.y+2.12,a.z-Math.cos(a.yaw)*.89)
    const dir=V(b.x,b.y,b.z).sub(p)
    this.streaks.push({p,length:dir.length(),dir:dir.normalize(),t})
   }
   if(!a.i){
    this.impactT=t;this.push=e.gun.bolt?1.46:e.gun.scope?1.05:a.ride?1.38:r.activeKit===1?.43:.67
    if(!a.ride)this.push*=(e.gun.kick/kits[r.activeKit].kick)*(r.shotImpulse??1)*(e.gun.single?1.48:1.24)
    this.side=(r.shots%2?1:-1)
    if(e.surface)this.contacts.emit(r,e,fx)
   }else if(e.surface&&dist(r.p,b)<24&&t-this.lastChip>.068){
    this.lastChip=t;this.contacts.emit(r,e,fx)
   }

  }
  if(k==='bounce'&&e.power>.23&&dist(e,r.p)<38){
   const hard=e.material==='metal'
   fx(e.x,e.y+.04,e.z,.14+e.power*.29,hard?0xaba899:0xaa9880,.18,true)
  }
  if(k==='landed'){
   const {x,z}=e
   this.shake=Math.max(this.shake,.91*clamp(1-dist(r.p,e)/30))
   for(let i=0;i<10;i++){
    const a=PI*.2*i
    fx(x+1.68*Math.cos(a),.18,z+2.96*Math.sin(a),rand(2.8,5.4),0x9b9285,rand(1.1,2.6),true)
    if(i%3===0)this.contacts.emit(r,{surface:'stone',at:{x:x+1.58*Math.cos(a),y:.1,z:z+3.2*Math.sin(a)}},fx)
   }
   this.ruins.collapse({...e.box,h:.53,type:'slab'},t)
   this.gl.shadowMap.needsUpdate=true
  }
  if(k==='boom'){
   const {x,y,z}=e
   this.lightfield.burst(x,z,.85,3.6)
   fx(x,y+1.4,z,16,0xff681b,.58);fx(x,y+.6,z,8,0xffd472,.35)
   fx(x,y+1,z,10,0x615248,1.67,true)
   this.shake=Math.max(this.shake,Math.min(1,12/(1+dist(r.p,e))))
   for(let i=0;i<12;i++)this.streaks.push({p:V(x,y+.2,z),length:rand(2,8),dir:V(rand(-1,1),rand(.1,1),rand(-1,1)).normalize(),t,fragment:true})
  }
  if(k==='hit'&&e.direct)this.contacts.emit(r,e,fx)
  if(k==='contact'){
   this.impactT=t;this.push=.32;this.side=r.swingSide
   this.shake=Math.max(this.shake,.12)
  }
  if(k==='hurt')this.shake=.46;
 }
 draw(r,dt){
  this.mods=r.mods;this.resize();this.daylight.update();this.frame++;
  this.prepareShaders(r.blade,r.format===0)
  const cam=this.cam,p=r.p,t=r.time,scope=r.visualGun.scope;
  if(!this.soft&&anchorSun(this.sun,p.x,p.z))this.gl.shadowMap.needsUpdate=true
  const carrier=this.carriage;carrier.advance(r,dt)
  const bob=carrier.step*(1-r.ads),sway=Math.sin(carrier.phase),walk=Math.cos(carrier.phase*2);
  const ageDown=p.hp<=0?clamp((r.time-p.lastDamage)/.58):0
  const dead=ageDown*ageDown*(3-2*ageDown)
  this.shake*=Math.exp(-dt*7);
  const v=this.shake*this.cfg.shake;
  const age=t-this.impactT
  const impulse=age>=0&&age<.28?this.push*Math.exp(-age*13.5)*(.52*Math.cos(age*32)+1.22*Math.sin(age*32)):0
  const roll=(this.side||1)*impulse*.008*this.cfg.shake
  const fov=.58*impulse*this.cfg.shake/(1+4*r.ads)+2*Math.atan(Math.tan((this.cfg.fov+r.sprint*6+6.2*p.slideMix*(1-r.ads))*PI/360)/r.magnification)*180/PI;
  cam.fov=fov;cam.updateProjectionMatrix();
  const slide=p.slideMix*(1-r.ads),lean=p.lean
  const lift=.018*walk*bob+carrier.offset*.61*(1-r.ads)-.058*Math.sin(PI*p.diveTime/.31)
  cam.position.set(r.eyeX,(r.eye+lift)*(1-dead)+(p.y+.265)*dead,r.eyeZ);
  cam.rotation.set(p.pitch*(1-dead)+rand(-1,1)*v*.016-dead*.045,-p.yaw,sway*bob*.007+roll+rand(-1,1)*v*.009+dead*.37-.148*lean*(1-dead)-.067*slide,'YXZ');
  const ally=r.watchingAlly
  if(r.downBody&&p.hp<=0&&!ally)deathView(r,cam)
  if(ally){
   cam.fov=this.cfg.fov;cam.updateProjectionMatrix()
   cam.position.set(ally.x,ally.y+1.52-ally.duck*.41,ally.z)
   cam.rotation.set(ally.pitch,-ally.yaw,0,'YXZ')
  }
  cam.updateMatrixWorld();this.map.sky.position.copy(cam.position);this.map.water.material.uniforms.phase.value=t
  const ride=r.vehicle
  this.apc.visible=!r.format&&!p.ride&&ride.hp>0
  this.footing.visible=!r.format
  const lost=!r.format&&ride.hp<=0
  if(lost!==this.stranded.visible)this.gl.shadowMap.needsUpdate=true
  this.stranded.visible=lost
  if(!r.format){
   const hull=lost?this.stranded:this.apc
   hull.position.set(ride.x,ride.y,ride.z);hull.rotation.y=-ride.yaw
   this.footing.position.copy(hull.position);this.footing.rotation.y=-ride.yaw
   if(!lost){
    rollAtlas(this.apc,ride.travel)
    this.apc.updateMatrixWorld();this.apc.update(cam)
   }
  }
  if(this.map.details.update(cam,this.h*this.scale))this.gl.shadowMap.needsUpdate=true
  const needAsh=!this.saveData&&!this.askedScorch
  let ash=needAsh&&lost&&cam.position.distanceToSquared(this.stranded.position)<22*22
  for(const car of this.map.trucks){
   const b=r.boxes[car.userData.hull.index]
   if(needAsh&&!ash&&(b.c||b.armor===0)&&cam.position.distanceToSquared(car.position)<22*22)ash=true
   if(car.update(cam,b.armor===0))this.gl.shadowMap.needsUpdate=true
  }
  if(ash){
   this.askedScorch=true
   scorchSheet().then(sheet=>refineScorch(this.materials,sheet))
  }
  const low=this.quality===0||this.dynamic<.65
  this.relight(r,dt);this.army(r,cam,dt,this.lightfield,low);
  // Resolve muzzle effects after the visible actors have their current pose.
  for(const shot of this.pendingFire){
   const p=V()
   this.issued.shot(shot.a,p,shot.t)
   const dir=shot.at.sub(p)
   this.streaks.push({p,length:dir.length(),dir:dir.normalize(),t:shot.t})
   const o=this.sparkList[this.si++%this.sparkList.length]
   o.visible=true;o.position.copy(p)
   o.material.color.set(0xff9028)
   o.userData={size:.49,time:shot.t,duration:.09,smoke:false}
  }
  this.pendingFire.length=0;this.issued.cases.draw(t)
  const crane=r.load,ageDrop=t-r.fallAt
  this.map.cargo.position.set(crane.x,crane.y,crane.z)
  this.map.cargo.rotation.z=crane.falling?-.064*Math.sin(clamp(ageDrop/.81)*PI):0
  this.map.beacon.visible=!!r.fallAt&&!crane.settled&&Math.sin(t*22)>0
  if(this.map.beacon.visible)this.lightfield.burst(crane.x,crane.z+3,.18,.34)
  const {points,sectors}=this.map
  sectors.group.visible=r.format===0
  points.group.visible=r.format===3
  if(sectors.group.visible)sectors.flags.forEach((flag,i)=>{
   flag.material.color.set((i<r.phase?0:1)===r.team?0x38dbdf:0xff6230)
   flag.advance(dt)
  })
  if(points.group.visible)points.flags.forEach((flag,i)=>{
   const q=r.zones[i],team=q.owner===-1?q.challenger:q.owner
   const tint=team<0?0xe5c98d:team===r.team?0x53d9ff:0xff6344
   flag.position.y=2.88+2.77*(q.owner===-1?q.fill:1-q.fill)
   flag.material.color.set(tint)
   flag.userData.line.color.set(q.contested?0xffcb55:tint)
   flag.advance(dt)
  })
  this.hawks.forEach(({heli,blades,tail},i)=>{
   const a=t*.107+i*2.42-.42,rad=i?82:64;
   heli.position.set(Math.sin(a)*rad,21+8*i+Math.sin(t*.77)*1.7,-Math.cos(a)*rad*1.74+18);
   heli.rotation.set(-.09,-a-PI/2,.18,'YXZ');blades.rotation.y=t*34;tail.rotation.x=t*38
  });
  for(const pillar of this.pillars){
   const {x,z,cloud,flame,sparks,wreck}=pillar;
   const far=dist(p,pillar)>(low?63:112);
   for(let i=0;i<cloud.length;i++){
    const b=cloud[i],u=(i/12+t*.059+x+100)%1;
    b.visible=!far&&(!low||i%2===0);if(!b.visible)continue;
    const size=(3.9+u*18)*(low?1.26:1);
    b.position.set(x+u*u*21+Math.sin(18*u+x)*1.45,1+u*(28+Math.sin(z)*6),z+u*8);b.scale.set(size,size,1);
    const radiance=Math.max(0,1-u*4.4)**2
    b.material.color.setRGB(.054+.81*radiance,.071+.136*radiance,.094-.037*radiance)
    b.material.opacity=Math.min(.56,(1-u)*1.13)*Math.min(1,.36+u*6);b.material.rotation=Math.sin(u*5)*.48
   }
   for(let i=0;i<sparks.length;i++){
    const b=sparks[i],u=(t*(.4+(i%7)*.051)+i*.6180339)%1
    b.visible=!far&&dist(p,pillar)<(low?16:45)
    if(!b.visible)continue
    const wind=.5*Math.sin(t*2.1+i*5.8+u*2.5),life=.26+Math.sin(Math.PI*u)
    b.position.set(x+.64*Math.sin(i*1.735)+u*u*2.48+wind,1.12+u*(2.82+2.61*Math.cos(i*3.57)**2),z+.64*Math.cos(i*6.49)+.52*u)
    b.scale.set(.086*life,.173*life,1);b.material.opacity=Math.max(0,1-u)*2.58;b.material.rotation=-u*.68
   }
   for(let i=0;i<flame.length;i++){
    const b=flame[i];b.visible=!far;
    if(i<2){
     b.material.map=this.embers[(Math.floor(t*13)+2*i)%5];b.material.color.set(0xffffff);
     b.material.opacity=.69;b.position.set(x+.32*i,(wreck?1.47:.89)+i*.64+Math.sin(t*11+x)*.17,z+i*.12);b.scale.set(2.53-i*.49,3.52+Math.cos(t*8+i)*.62,1);
     continue
    }
    const u=(t*1.22+i*.23)%1;
    b.position.set(x+Math.sin(i*7+t)*.63,(wreck?.97:.48)+u*1.65,z+Math.cos(i*21)*.37);b.scale.set(4.6-u,6.6-u*1.42+Math.sin(t*13+i)*.8,1);b.material.opacity=.69-u*.55
   }
  }
  for(let i=0;i<this.haze.length;i++){
   const o=this.haze[i],phase=(t*.041+i*.619)%1,x=(i%3-1)*18+phase*27-14,z=64-Math.floor(i/3)*25+i%3*5
   const depth=Math.hypot(x-p.x,z-p.z)
   o.visible=depth>9&&depth<(low?41:82)&&roomAt(x,z)<0
   if(!o.visible)continue
   o.position.set(x,.26+phase*.49,z)
   o.material.opacity=(.14+.09*Math.sin(phase*3.14))*Math.sin(phase*3.14)*clamp((depth-9)*.13)
   o.scale.set(19+phase*10,3.9+phase*2.4,1);o.material.rotation=.06*Math.cos(t*.18+i)
  }
  for(const array of [this.sparkList,this.dust])for(const o of array)if(o.visible){
   let a=o.userData,u=(t-a.time)/a.duration;
   if(u>=1)o.visible=false;
   o.material.opacity=1-u;
   if(a.smoke)o.position.y+=dt*1.57;
   const size=a.size*(a.smoke?.62+u*.94:1+u*.48);o.scale.set(size,size,1)
  }
  this.contacts.draw(t);this.ruins.draw(t,p)
  this.trail.count=0;
  const mat=new T.Matrix4(),up=V(0,0,1),q=new T.Quaternion(),temp=V(),sc=V();
  this.streaks=this.streaks.filter(o=>{
   let u=(t-o.t)/(o.fragment?.39:Math.max(.085,o.length/214));
   if(u>1)return false;
   if(this.trail.count<96){
    temp.copy(o.p).addScaledVector(o.dir,o.length*u);
    if(o.fragment)temp.y-=u*u*1.9;
    mat.compose(temp,q.setFromUnitVectors(up,o.dir),sc.set(.025,.025,o.fragment?.39:Math.min(3,o.length*.25)));
    this.trail.setMatrixAt(this.trail.count++,mat)
   }return true
  });this.trail.instanceMatrix.needsUpdate=true;
  this.frags.forEach((g,i)=>{
   const a=r.grenades[i]
   if(!(g.visible=!!a))return
   g.position.set(a.x,a.y,a.z);g.rotation.set(a.pitch,a.yaw,a.roll,'YXZ')
   g.scale.setScalar(1)
   // Smooth the projection change from first-person art to the world camera.
   if(a.age<.088&&a.impact<0&&a.owner===p&&a.clean){
    const [x,y,z]=castPose(cast.release),f=(1-a.age/.088)**2
    const ratio=Math.tan(fov*PI/360)/Math.tan(this.lens.fov*PI/360)
    const corrected=temp.set(x*ratio,y*ratio,z).applyMatrix4(cam.matrixWorld)
    g.position.addScaledVector(corrected.sub(sc.set(a.startX,a.startY,a.startZ)),f)
    g.scale.setScalar(1+(ratio-1)*f)
   }
  });
  this.rocketry(r,carrier)
  this.groundGear(r)
  if(r.format===2&&!this.device)this.device=demolitionArt(this)
  const operating=this.device?.(r)
  const climbing=!!p.climb&&p.hp>0
  if(climbing&&!this.climber){
   this.climber=climbingHands(this.materials)
   this.s.add(this.climber)
  }
  if(this.climber){
   this.climber.visible=climbing&&p.climb.blend>0
   if(this.climber.visible)this.climber.pose(r)
  }
  const inHand=!climbing&&!p.ride&&p.hp>0&&(operating||r.scopeMix<.992);
  const prop=inHand&&(r.launcher||operating)
  if(climbing||prop){
   if(this.held)this.held.visible=false
   this.held=null;this.flare.visible=false;this.muzzle.intensity=0
  }
  const gun=inHand&&!prop?this.equip(r.visualKit):null
  if(this.soft)this.gl.deferPresent=inHand;
  else if(this.frame===1&&this.gl.extensions.has('KHR_parallel_shader_compile')){
   // Queue the actual opening scene before the first material waits on a
   // link. This also covers invisible pooled meshes already in the scene.
   this.issued.reserveLens()
   if(gun)this.gl.compile(gun,this.lens,this.vm)
   this.gl.compile(this.s,cam)
  }
  this.gl.clear();this.gl.render(this.s,cam);
  const stats=this.gl.info?.render
  this.drawCount=stats?.calls||0;this.triangles=stats?.triangles||0
  // Refresh only after the world pass has consumed its own update flag.
  if(inHand&&!this.soft&&this.quality>0)this.gl.shadowMap.needsUpdate=true
  if(prop){
   this.gl.clearDepth();this.gl.render(this.vm,this.lens)
   this.drawCount+=stats?.calls||0;this.triangles+=stats?.triangles||0
  }else if(inHand){
   this.gl.clearDepth();
   const ix=r.visualKit
   if(this.held!==gun){if(this.held)this.held.visible=false;gun.visible=true;this.held=gun}
   poseHands(gun,r,carrier,this.cam.aspect,dead,impulse)
   const muzzle=V(0,gun.userData.bore||0,-gun.userData.L-.065).applyMatrix4(gun.matrixWorld);
   this.flare.position.copy(muzzle);this.muzzle.position.copy(muzzle);
   this.flare.visible=!r.visualGun.melee&&p.flash>.008;this.muzzle.intensity=p.flash*1.2;
   const bloom=(ix===5?.51:ix===2?.39:.287)*Math.sqrt(r.visualGun.flashScale??1)
   this.flare.scale.set(bloom,bloom*.87,1);this.flare.material.opacity=1-r.ads*.68;
   this.gl.render(this.vm,this.lens)
   this.drawCount+=stats?.calls||0;this.triangles+=stats?.triangles||0
  }
 }
 adapt(ms){
  if(this.quality!==1||!Number.isFinite(ms))return
  // Recover quickly on software renderers that take longer than 0.5s
  // per frame. Exclude long browser interruptions on accelerated devices.
  if(ms>500&&!this.soft)return
  ms=Math.min(200,ms)
  this.stamp+=ms;this.n++;
  if(this.stamp>(this.soft?680:750)&&this.n>(this.soft?4:7)){
   const avg=this.stamp/this.n;
   if(this.soft){
    if(avg>48)this.dynamic=Math.max(.418,this.dynamic-.21)
    else if(avg>33.3)this.dynamic=Math.max(.418,this.dynamic-.066)
    else if(avg<24)this.dynamic=Math.min(.70,this.dynamic+.036)
   }else this.dynamic=this.resolution.next(this.dynamic,avg*.001,this.stamp*.001,{min:.52,max:1.12})
   this.stamp=0;this.n=0
  }
 }
 drawGlass(c,w,h){
  paintGlass(c,w,h,this.lens,this.held)
 }
 project(x,y,z){
  const v=V(x,y,z).project(this.cam);return [(1+v.x)*innerWidth*.5,(1-v.y)*innerHeight*.5,v.z<1&&v.z>-1]
 }
 reset(){this.diagnostics?.clear();this.resolution.reset();this.contacts.reset();this.ruins.reset();this.roof=0;this.sunBlock=undefined;this.gl.shadowMap.needsUpdate=true;this.lastChip=-1;this.push=0;this.impactT=-10;this.carriage.reset();this.lightfield.flash.length=0;this.streaks=[];this.pendingFire.length=0;this.issued.cases.clear();this.shake=0;for(const o of [...this.sparkList,...this.dust])o.visible=false}
}
