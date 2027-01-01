import {coverTop} from './tanks.js?v=2.22.63'
import {climb,ladderNear} from './climb.js?v=2.22.63'
import {prepareArmor,damageArmor,launcher,armorHP,advanceRockets,launch,trackArmor,hull} from './armor.js?v=2.22.63'
import {deploy} from './spawn.js?v=2.22.63'
import {Inspection} from './inspection.js?v=2.22.63'
import {rememberFall,updateFallen} from './fallen.js?v=2.22.63'
import {readMods,validMask,customize,support,dispersion,aimRate} from './attachments.js?v=2.22.63'
import {choose,equipped,loadout,orderFor,knifeTime,groupIndex} from './loadout.js?v=2.22.63'
import {planFootsteps,createFootstepState,stepSurface,FOOTSTEP_HEARING_RADIUS} from './footsteps.js?v=2.22.63'
import {firstContact} from './body.js?v=2.22.63'
import {newPersonality,reactionDelay} from './bot-personality.js?v=2.22.63'
import {spanAt,overhang} from './elevation.js?v=2.22.63'
import {cast,advanceHands,advanceProp,dropArmed,loadPlan,extract} from './handling.js?v=2.22.63'
import {height,resetPosture,posture,slideVelocity,slideTravel,lean} from './posture.js?v=2.22.63'
import {planControl} from './control.js?v=2.22.63'
import {interiorRoof,galleries} from './gallery.js?v=2.22.63'
import {roofs,stairCeiling} from './roofs.js?v=2.22.63'
import {deckAt} from './layout.js?v=2.22.63'
import {advanceGait} from './motion.js?v=2.22.63';
import {makePort,Navigation,clear,free,move,dist,trace,kits,mobility,clamp,cycleCues,impactSurface} from './world.js?v=2.22.63';
const names='Kiro Atlas Specter Fox Crane Echo Drift Orion Reign Mako Wisp Ember Bolt Juno Dusk Vega Flint Zephyr Frost Cairo Ash Raven Tide Rune Blink Bear North Mars Strom Pike Ace'.split(' ');
export const forward=(yaw,pitch=0)=>({x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)});
import {beginMatch,checkMatch,scoreDown,nextSet,chooseLane,modeGoal,issueBomb,syncOperator} from './matches.js?v=2.22.63'
export const redeployTime=5
export const walkSpeed=5.65,sprintSpeed=8.9
// A fixed roster keeps drop, shot and replay IDs stable across respawns.
// The two 16-player squads carry all 17 selectable firearms between them.
const squadArms=[0,1,8,7,0,16,17,13,6,2,14,5,15,3,20,9,
                 0,1,8,7,14,16,17,13,18,2,19,5,15,3,20,9]

export class Round{
 constructor(config={},event=()=>{}){
  this.inspection=new Inspection()
  beginMatch(this,config.format||0);this.config=config;this.event=event;this.boxes=makePort()
  // Keep the recording independent of sound and display randomness.
  let state=config.seed??null
  this.random=state===null?Math.random:()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  this.rand=(a,b)=>a+this.random()*(b-a)
  this.nav=new Navigation(this.boxes,this.random);
  this.mods=readMods(config.mods);this.pendingMods={...this.mods}
  this.arsenal=kits.map((_,id)=>customize(id,this.mods[id]))
  this.laserOff=new Set();this.singleIds=new Set()
  this.team=config.team||0;this.level=config.level??1;
  this.time=0;this.start=this.rules.seconds;this.left=this.start;this.tickets=this.rules.tickets;this.phase=0;this.progress=0;this.secured=0;this.zone=this.zones[this.format===3?1:0];this.inside=[0,0];
  this.units=Array.from({length:this.rules.size*2},(_,i)=>({i,team:i<this.rules.size?this.team:1-this.team,name:i?names[i-1]:'Carrick',kills:0,deaths:0,assists:0,captures:0}));
  this.p=this.units[0];this.pending=loadout(config);this.grenades=[];this.fallen=[];this.drops=[];this.shots=0;this.hits=0;
  const [px,pz]=this.rules.bases?.[this.team]??(this.team?this.zone.north:this.zone.south)
  this.vehicle={x:this.format?400:px-4,z:pz,y:0,hp:this.format?0:armorHP,yaw:this.team?Math.PI:0,v:0,travel:0};
  prepareArmor(this)
  this.load=this.boxes.find(b=>b.type==='freight');this.fallAt=0;this.envTimer=3.3;this.phaseTime=0;
  // Stable behaviour per teammate across lives, independent of the equipment list.
  for(const a of this.units)if(a.i)a.profile=newPersonality(this.random)
  for(const a of this.units)this.spawn(a,true);
  if(this.format===2)issueBomb(this)
 }
 chooseKit(id){
  if(this.over||this.p.hp>0)return false
  return choose(this.pending,id)
 }
 chooseMods(id,mask){
  if(this.over||this.p.hp>0||!equipped(this.pending).includes(id)||!validMask(id,mask))return false
  if(mask)this.pendingMods[id]=mask
  else delete this.pendingMods[id]
  return true
 }
 get pendingKit(){return this.pending.kit}
 get pendingSecondary(){return this.pending.secondary}
 get pendingSidearm(){return this.pending.sidearm}
 get number(){return this.slotOrder.indexOf(this.slot)+1}
 get ladder(){return this.p.climb?.ladder??ladderNear(this,true)}
 get handsBusy(){return this.operator===this.p||!!this.p.climb}
 get canSelectFire(){return !this.p.climb&&!this.p.ride&&groupIndex(this.activeKit)===0&&!this.gun.single}
 get isSingle(){return !!(this.gun.single||this.gun.bolt||this.singleIds.has(this.activeKit))}
 toggleFireMode(){
  if(this.handsBusy)return
  if(!this.canSelectFire||this.p.hp<=0||this.over||this.pauseLeft||this.reload||this.throwTime||this.swap)return
  this.cancelInspect();this.buffer=0
  if(this.isSingle)this.singleIds.delete(this.activeKit)
  else this.singleIds.add(this.activeKit)
  this.event('fireMode',{single:this.isSingle})
 }
 respawnNow(){
  if(this.ready&&this.format!==2&&this.p.hp<=0&&!this.over)this.p.dead=0
 }
 get inspectTime(){return this.inspection.time}
 get inspectVariant(){return this.inspection.variant||0}
 get inspectLeft(){return this.inspection.left}
 inspect(){
  if(this.handsBusy)return
  if(this.launcher||this.p.ride||this.swing||this.throwTime||this.reload||this.cycling||this.p.hp<=0||this.pauseLeft||this.over)return
  if(this.swap){this.inspection.pending=true;return}
  this.aim=false
  if(this.inspection.begin(this.activeKit))this.event('inspect',{id:this.activeKit,variant:this.inspectVariant})
 }
 cancelInspect(){
  if(this.inspection.active)this.event('cancelHands',{})
  this.inspection.stop()
 }
 // Spectating is camera-only and cannot alter decisions or the replay seed.
 get watchingAlly(){
  if(this.format!==2||this.p.hp>0||(this.downBody?!this.ready:this.time-this.p.lastDamage<.86))return null
  const current=this.units[this.observedIndex]
  if(current?.i&&current.team===this.team&&current.hp>0)return current
  return this.units.find(u=>u.i&&u.team===this.team&&u.hp>0)||null
 }
 followAlly(sign=1){
  const now=this.watchingAlly
  if(!now)return
  const candidates=this.units.filter(u=>u.i&&u.team===this.team&&u.hp>0)
  this.observedIndex=candidates[(candidates.indexOf(now)+sign+candidates.length)%candidates.length].i
 }
 get activeKit(){return this.p.ride?4:this.launcher?12:this.items[this.slot]}
 get gun(){return this.launcher?launcher:this.arsenal[this.activeKit]}
 get laserOn(){return !!this.gun.laser&&!this.laserOff.has(this.activeKit)}
 toggleLaser(){
  if(this.handsBusy)return
  if(!this.gun.laser||this.p.hp<=0||this.swap||this.pauseLeft)return
  if(this.laserOn)this.laserOff.add(this.activeKit)
  else this.laserOff.delete(this.activeKit)
  this.event('laser',{on:this.laserOn})
 }
 laserDistance(){
  if(this.p.climb||!this.laserOn||this.inspectLeft||this.reload||this.throwTime||this.swap||this.cycling||this.sprint>.5||this.ads>.62||this.p.hp<=0)return 0
  const d=forward(this.p.yaw,this.p.pitch),x=this.eyeX,y=this.eye,z=this.eyeZ
  let near=trace(this.boxes,x,y,z,d.x,d.y,d.z,100)
  if(d.y<0)near=Math.min(near,-y/d.y)
  for(const a of this.units)if(a.i&&a.hp>0){
   const c=firstContact(a,x,y,z,d,near)
   if(c)near=c.distance
  }
  return near<100?near:0
 }
 get visualKit(){return this.items[this.swap>.16?this.previousSlot:this.slot]}
 get visualGun(){return this.launcher?launcher:this.p.ride?kits[4]:this.arsenal[this.visualKit]}
 get magnification(){
  const a=this.ads,smooth=a*a*(3-2*a)
  return Math.pow(this.visualGun.zoom,smooth)
 }
 get mag(){return this.p.ride?4:this.slot}
 get cycling(){return this.gun.bolt&&this.cycleLeft>0}
 get actionTime(){return this.cycling?this.gun.interval-this.cycleLeft:0}
 get scoped(){return !!this.visualGun.scope&&this.ads>.78}
 get scopeMix(){
  if(!this.visualGun.scope)return 0
  const p=clamp((this.ads-.32)/.6)
  return p*p*(3-2*p)
 }
 get zoom(){return this.gun.zoom}
 get eye(){return this.p.y+height(this.p)}
 get eyeX(){return this.p.x+this.p.lookX}
 get eyeZ(){return this.p.z+this.p.lookZ}
 get sight(){return {x:this.eyeX,z:this.eyeZ}}
 targetY(check){
  const p=this.p
  if(p.ride)return p.y+2
  const delta=check?.25:.39
  return this.eye-delta+(.12*p.duck+delta*.76*p.prone)*(1-p.slideMix)+p.slideMix*delta*.52
 }
 get point(){return this.zone}
 routeIndex(a){return (((a.i&15)>>2)+(a.deaths%3===2?1:0)+this.phase+a.team)%4}
 spawn(a,initial=false){
  const defending=a.team!==this.attack,pos=deploy(this,a,initial)
  const facing=this.format===3?(defending?-1:1)*Math.PI/2:defending?Math.PI:0
  a.objective=a.goal=null
  Object.assign(a,pos,{climb:null,y:deckAt(pos.x,pos.z),vy:0,vx:0,vz:0,lane:a.i?this.routeIndex(a):-1,stage:-1,arrived:false,stance:0,pace:0,duck:0,pitch:0,hp:100,yaw:facing,immune:this.time+(a.i?1:2.6),lastDamage:-10,impactSide:0,impactPower:0,hitByPlayer:-10,walk:0,phase:(a.i*.6180339)%1,travelYaw:facing,backStep:false,moving:0,ride:false,dead:0,target:null,fire:this.rand(.28,.7),think:this.rand(.02,.35),plan:0,flash:0,skill:this.rand(.78,1.15),stride:this.rand(3.05,4.45),bias:this.rand(-1,1),blocked:0});
  if(a.profile){
   a.stride*=.5+.5*a.profile.pace
   a.skill*=.5+.45*a.profile.accuracy
  }
  a.specialist=!this.format&&a.team!==this.team&&a.i%4===0
  a.tracking=a.nextRocket=0
  a.steps=createFootstepState(a,a.i%2?'R':'L')
  a.voice=squadArms[a.i];a.until=0;a.blockedLane=false
  if(a.i){
   const gun=kits[a.voice]
   a.stride*=mobility(gun)
   a.ammo=gun.mag;a.spare=5*gun.mag
  }
  if(!a.i){
   this.launcher=false;this.rounds=2;this.rpgReady=0
   this.ready=false;this.downBody=null;this.deploymentAt=Infinity
   this.observedIndex=0;Object.assign(this,this.pending)
   for(const id of new Set([...Object.keys(this.mods),...Object.keys(this.pendingMods)].map(Number))){
    if(this.mods[id]===this.pendingMods[id])continue
    const next=customize(id,this.pendingMods[id])
    if(next.laser!==this.arsenal[id].laser)this.laserOff.delete(id)
    this.arsenal[id]=next
   }
   this.mods={...this.pendingMods}
   this.items=equipped(this)
   this.slotOrder=orderFor()
   this.sniper=this.alternate
   this.swing=0;this.inspection.stop();this.swingSide=1;this.changedAt=this.time
   this.shells=[];this.pendingCase=null;this.loadPlan=null;this.lastClip=-10;this.loadCue=this.throwCue=0;this.reloadEmpty=false
   resetPosture(a)
   this.previousSlot=0;this.buffer=0;this.returnPitch=0;this.returnYaw=0
   this.burst=0;this.lastShot=-10;this.lastArm=-1;this.settleAfter=0;this.shouldered=false;this.aimRate=0
   this.cycleLeft=this.cueIndex=0;this.fireHeld=this.reloadQueued=false;this.slot=0
   // The vehicle magazine remains at index 4, independent of personal slots.
   this.supply=[this.arsenal[this.kit].mag,this.arsenal[this.secondary].mag,0,0,this.supply?.[4]??kits[4].mag]
   this.reserve=this.supply.map((count,i)=>i===4?(this.reserve?.[4]??kits[4].mag*5):count*5)
   this.aim=false;this.ads=0;this.reload=0;this.cool=0;this.recoil=0;this.swap=0;this.frags=2;this.throwTime=this.cook=0;this.sprint=0;
   if(!initial)this.event('respawn',{kit:this.kit})
  }
 }
 toggleLauncher(){
  if(this.format||this.p.ride||this.p.climb||this.p.hp<=0||this.throwTime||this.over||this.pauseLeft)return
  if(!this.launcher&&!this.rounds)return
  this.launcher=!this.launcher;this.changedAt=this.time
  this.cancelInspect();this.reload=this.swing=this.buffer=0;this.aim=this.reloadQueued=false
  this.swap=.4;this.cool=.4;this.previousSlot=this.slot
  this.event('switch',{id:this.activeKit})
 }
 select(slot,replaced=false){
  if(this.handsBusy)return
  if(this.cook||this.p.ride||this.p.hp<=0||slot===this.slot&&!this.launcher&&!replaced||!this.slotOrder.includes(slot))return
  this.swing=0;this.inspection.stop();this.changedAt=this.time
  this.launcher=false
  this.previousSlot=this.swap>.16?this.previousSlot:this.slot
  this.reloadQueued=false;this.slot=slot;this.reload=this.throwTime=0;this.swap=this.swap>.16?this.swap:.32;this.aim=false;this.cool=.15
  this.buffer=0;this.event('switch',{id:this.activeKit})
 }
 dropGun(pos,id,mag,spare=0){
  if(!(mag+spare>0)||![0,1].includes(groupIndex(id)))return
  const {x,y,z,yaw}=pos
  this.drops.push({x,y,z,yaw,id,mag,spare,expires:this.time+45})
  if(this.drops.length>64)this.drops.shift()
 }
 nearbyDrop(){
  const p=this.p
  if(p.hp<=0||p.ride||this.over||this.pauseLeft||this.handsBusy||this.throwTime||this.cook||this.swap||this.swing||this.reload||this.cycling||this.ads>.3)return
  let found,range=2.15
  for(const item of this.drops){
   const d=dist(p,item)
   if(d>=range||Math.abs(p.y-item.y)>.9||!clear(this.boxes,p,item,p.y+.84,item.y+.18))continue
   range=d;found=item
  }
  return found
 }
 pickup(){
  const item=this.nearbyDrop()
  if(!item)return
  this.drops.splice(this.drops.indexOf(item),1)
  const {id,mag,spare}=item,slot=groupIndex(id),total=mag+spare
  if(this.items[slot]===id){
   this.reserve[slot]+=total
   this.event('pickup',{id,rounds:total})
   return
  }
  // An exchange moves both inventories. Only a new life issues a fresh kit.
  this.dropGun(item,this.items[slot],this.supply[slot],this.reserve[slot])
  choose(this,id);this.items=equipped(this);this.sniper=this.alternate
  this.supply[slot]=Math.min(mag,this.arsenal[id].mag)
  this.reserve[slot]=total-this.supply[slot]
  if(slot===1)this.cycleLeft=0
  this.select(slot,true)
  this.event('pickup',{id})
 }
 enter(){
  const p=this.p,v=this.vehicle;if(p.climb||this.cook||p.hp<=0||v.hp<=0)return;
  if(p.ride){p.ride=false;v.v=0;Object.assign(p,this.nav.nearby(p.x+2.7,p.z,1));p.y=deckAt(p.x,p.z,p.y);p.vx=p.vz=0}
  else if(dist(p,v)<5.6){p.ride=true;p.x=v.x;p.z=v.z;p.y=v.y;p.vy=0}
  else return;
  if(p.slideTime)this.event('slideEnd',{bump:false})
  this.swing=0;this.inspection.stop()
  this.event('cancelHands',{})
  this.launcher=false;resetPosture(p);this.sprint=0
  this.previousSlot=this.slot;this.reloadQueued=false;this.reload=this.throwTime=0;this.swap=.32;this.aim=false;this.cool=.32;this.buffer=0
 }
 refill(){
  if(this.handsBusy)return
  this.cancelInspect()
  if(this.launcher||this.gun.melee||this.throwTime||this.p.hp<=0)return
  if(this.cycling){this.reloadQueued=true;return}
  const s=this.mag;
  if(this.p.hp>0&&!this.reload&&this.supply[s]<this.gun.mag&&this.reserve[s]>0&&!this.swap){
   this.loadPlan=loadPlan(this.activeKit,this.gun,this.supply[s],this.reserve[s])
   this.reload=this.loadPlan.span;this.loadCue=0;this.reloadEmpty=this.supply[s]===0;this.aim=false;this.buffer=0;this.event('load',{id:this.activeKit})
  }
 }
 throw(){
  if(this.handsBusy)return
  if(this.launcher||this.frags<=0||this.throwTime||this.swap||this.p.ride||this.p.hp<=0)return
  this.reloadQueued=false;this.aim=false;this.reload=this.buffer=this.throwCue=0
  this.swing=0;this.inspection.stop()
  this.event('cancelHands',{})
  this.throwTime=cast.duration
 }
 // The cargo crane releases once per match. Wait for clearance, rather
 // than moving a character or trapping their vehicle when the load lands.
 crane(){
  const b=this.load
  if(this.format===2||!b||b.settled||this.format!==3&&this.phase<this.zones.findIndex(q=>q.site==='transfer'))return
  if(!this.fallAt){
   if(this.time-this.phaseTime<4)return
   if(dist(this.p,this.zone)>21&&this.progress<.26&&this.time-this.phaseTime<27)return
   this.fallAt=this.time+1.85
   this.event('strain',b)
  }
  const t=this.time-this.fallAt
  if(t<0)return
  if(!b.falling){
   for(const a of this.units)if(a.hp>0&&Math.abs(b.x-a.x)<b.w*.5+(a.ride?1.65:.5)&&Math.abs(b.z-a.z)<b.d*.5+(a.ride?1.65:.5)){
    this.fallAt=this.time;return
   }
   if(this.vehicle.hp>0&&Math.abs(this.vehicle.x-b.x)<3.09&&Math.abs(this.vehicle.z-b.z)<5.56){
    this.fallAt=this.time;return
   }
   b.falling=true;this.nav.rebuild(b)
   this.event('release',b)
  }
  b.y=Math.max(0,3.68-5.63*t*t)
  b.top=b.y+b.h
  if(!b.y){
   b.settled=true;b.falling=false;this.nav.rebuild(b)
   this.event('landed',{x:b.x,y:.1,z:b.z,box:b})
  }
 }
 update(dt,input={}){
  if(this.over)return;
  this.time+=dt
  while(this.drops.length&&this.drops[0].expires<=this.time)this.drops.shift()
  if(this.fallen.length)updateFallen(this)
  if(this.p.hp<=0&&!this.ready&&this.time>=this.deploymentAt){this.ready=true;this.event('deploy',{})}
  if(this.pauseLeft){
   // Results are final, but the camera, locomotion and animation stay live.
   if(this.p.hp>0&&dt<this.pauseLeft)this.player(dt,input,true)
   return nextSet(this,dt)
  }
  this.left=Math.max(0,this.left-dt);this.crane()
  if(this.format===2)syncOperator(this)
  this.envTimer-=dt;
  if(this.envTimer<0){
   this.envTimer=this.rand(5,11);this.event('boom',{x:this.zone.x+Math.sign(this.rand(-1,1))*this.rand(31,51),z:this.zone.z+this.rand(-23,23),y:0,heavy:true})
  }
  for(const a of this.units){
   if(a.hp<=0){
    if(this.format===2)continue
    a.dead=Math.max(0,a.dead-dt)
    if(!a.dead&&(a.i||!input.editLoadout))this.spawn(a)
    continue
   }
   if(this.time-a.lastDamage>5)a.hp=Math.min(100,a.hp+dt*(a.i?5:16));
   a.flash=Math.max(0,a.flash-dt);
   if(a.i)this.bot(a,dt);else this.player(dt,input)
   if(!a.i){
    const {state,events}=planFootsteps(a.steps,{position:a,dt,active:!a.ride&&!a.climb,alive:a.hp>0,
     grounded:Math.abs(a.vy)<.03,sliding:a.slideTime>0,sprinting:this.sprint>.6,
     prone:a.prone>.5,crouching:a.duck>.5,surface:stepSurface(a)})
    a.steps=state
    for(const e of events)this.event('stride',{...e,a})
   }
  }
  if(this.rockets.length)advanceRockets(this,dt)
  for(let i=this.grenades.length-1;i>=0;i--){
   const g=this.grenades[i]
   if(g.born!==this.time)advanceProp(this,g,dt)
   if(g.t<=1e-7){this.explode(g,g.owner,7.8,180,'frag');this.grenades.splice(i,1)}
  }
  if(this.format)return checkMatch(this,dt)
  const counts=this.inside;counts[0]=counts[1]=0;
  for(const a of this.units)if(a.hp>0&&dist(a,this.zone)<this.zone.r)counts[a.team]++;
  const adv=counts[0]-counts[1],occupying=dist(this.p,this.zone)<this.zone.r&&this.p.hp>0;
  if(adv>0)this.progress+=dt*Math.min(.091,.038+adv*.009);
  else if(adv<0)this.progress-=dt*(counts[0]?.009:.035);
  this.secured=Math.max(this.secured,Math.min(2,Math.floor(this.progress*3))/3)
  this.progress=clamp(this.progress,this.secured);
  if(this.progress>=1){
   if(occupying&&!this.team){this.p.captures++}
   this.phase++;
   if(this.phase===this.zones.length)return this.end(0);
   this.zone=this.zones[this.phase];this.progress=0;this.secured=0;this.phaseTime=this.time;this.tickets+=this.rules.ticketBonus;this.left+=this.rules.timeBonus;
   for(const a of this.units){a.plan=0;a.target=null}
   this.event('zone',{phase:this.phase});
  }
  if(this.tickets<=0||this.left<=0){this.tickets=Math.max(0,this.tickets);this.end(1)}
 }
 end(team){this.over=true;this.draw=team===-1;this.win=this.team===team;this.event('end',{win:this.win,draw:this.draw})}
 player(dt,k,intermission=false){
  let a=this.p;const v=this.vehicle;
  if(this.operator===a)this.aim=false
  let f=Number(!!k.KeyW)-Number(!!k.KeyS)+(k.forward||0),r=Number(!!k.KeyD)-Number(!!k.KeyA)+(k.right||0);
  a.yaw+=((+!!k.ArrowRight)-(+!!k.ArrowLeft))*dt*2; a.pitch=clamp(a.pitch+((+!!k.ArrowUp)-(+!!k.ArrowDown))*dt*1.4,-1.42,1.42);
  if(climb(this,dt,k,f,r))return
  const {sprint,duck,side}=posture(this,dt,k,f)
  if(this.cycleLeft>0){
   this.cycleLeft=Math.max(0,this.cycleLeft-dt)
   const elapsed=kits[this.sniper].interval-this.cycleLeft
   while(this.cueIndex<cycleCues.length&&elapsed>=cycleCues[this.cueIndex][0]){
    const cue=cycleCues[this.cueIndex++][1]
    if(cue==='brush')extract(this,true)
    if(this.gun.bolt&&!this.swap&&!this.throwTime)this.event('cycle',{cue})
   }
   if(!this.cycleLeft&&this.reloadQueued){this.reloadQueued=false;this.refill()}
  }
  const hold=this.cycling&&this.actionTime>.118&&(this.actionTime<1.045||this.reloadQueued)
  const aimTarget=this.aim&&!this.gun.melee&&!hold&&!this.reload&&!this.throwTime&&!this.swap
  if(this.shouldered!==!!aimTarget){
   this.shouldered=!!aimTarget
   if(!this.swap&&!this.cycling)this.event('shoulder',{raised:this.shouldered})
  }
  // Exact critically damped spring, preserving speed across a reversal.
  const goal=aimTarget?1:0,omega=this.swap?45:aimRate(this.gun)
  const y=this.ads-goal,dy=this.aimRate+omega*y,fall=Math.exp(-omega*dt)
  this.ads=clamp(goal+(y+dy*dt)*fall)
  this.aimRate=(this.aimRate-omega*dy*dt)*fall
  if(this.time>this.settleAfter){
   const amount=1-Math.exp(-dt*(this.gun.bolt?14:this.gun.single?12:10.5))
   a.pitch=clamp(a.pitch-this.returnPitch*amount,-1.42,1.42);a.yaw-=this.returnYaw*amount
   this.returnPitch*=1-amount;this.returnYaw*=1-amount
  }
  this.recoil*=Math.exp(-dt*12.6);
  if(a.ride){
   v.v+=(f*12-v.v)*dt*2.8;v.yaw+=r*dt*1.85;
   const x=v.x,z=v.z,s=Math.sin(v.yaw),c=Math.cos(v.yaw)
   move(this.boxes,v,s*v.v*dt,-c*v.v*dt,1.58)
   v.travel+=s*(v.x-x)-c*(v.z-z)
   a.x=v.x;a.z=v.z;a.y=v.y=deckAt(v.x,v.z,v.y)
   a.moving=Math.abs(v.v)*.4;
  }else{
   const speed=(a.flat?1.26:sprint?sprintSpeed:duck?2.55:this.aim?3.18:walkSpeed)*mobility(this.gun)*(1-.26*Math.abs(a.lean));
   let scale=speed/Math.max(1,Math.hypot(f,r));
   const sy=Math.sin(a.yaw),cy=Math.cos(a.yaw);
   const ox=a.x,oz=a.z;
   const weight=1-Math.exp(-dt*(a.diveTime>0?4.7:a.vy?7.5:f||r?16:24))
   if(a.slideTime)slideVelocity(a,dt,r)
   else{
    a.vx+=((sy*f+cy*r)*scale-a.vx)*weight
    a.vz+=((sy*r-cy*f)*scale-a.vz)*weight
   }
   move(this.boxes,a,a.vx*dt,a.vz*dt);
   a.moving=Math.hypot(a.x-ox,a.z-oz)/dt;
   slideTravel(this,dt)
   let floor=deckAt(a.x,a.z,a.y);
   const roof=Math.min(overhang(a.x,a.z,a.y),interiorRoof(a.x,a.z,a.y),stairCeiling(a.x,a.z))
   for(const b of this.boxes)if(!b.dead&&b.type!=='deck'&&b.type!=='gallery'&&a.x>=b.minX-.35&&a.x<=b.maxX+.35&&a.z>=b.minZ-.35&&a.z<=b.maxZ+.35){
    const top=coverTop(b,a.x,a.z,.35)
    if(top<a.y+.12)floor=Math.max(floor,top)
   }
   if(k.jump&&!a.flat&&a.y<=floor+.015){
    // A nearby crate gives a foothold for one tier, including stacked pairs.
    const step=this.boxes.some(b=>b.type==='crate'&&!b.dead&&Math.abs(b.top-floor-1.48)<.02&&dist(a,b)<4.6)
    a.vy=step?7.15:6.52
   }
   k.jump=false;a.vy-=dt*15;a.y+=dt*a.vy;
   if(a.y+1.79>roof){a.y=roof-1.79;a.vy=Math.min(0,a.vy)}
   if(a.y<=floor||(!k.jump&&a.vy<0&&a.vy>-.36&&a.y<floor+.086)){
    if(a.vy< -4.2)this.event('land',{power:clamp(-a.vy/8)})
    a.y=floor;a.vy=0
   }
  }
  lean(this,dt,side)
  a.walk+=a.moving*dt*2.2;
  if(intermission)return
  this.cool=Math.max(-dt,this.cool-dt);this.swap=Math.max(0,this.swap-dt);advanceHands(this,dt,k.KeyG)
  if(this.operator===a){this.buffer=0;this.fireHeld=!!k.fire;return}
  if(k.fire||k.tap||this.aim||this.buffer>0)this.cancelInspect()
  else{
   if(this.inspection.pending&&!this.swap)this.inspect()
   const repeat=this.inspection.advance(dt,k.KeyF||k.inspectHold)
   if(repeat)this.event(repeat==='turn'?'inspectTurn':'inspect',{id:this.activeKit,variant:this.inspectVariant})
  }
  if(this.launcher){
   if(!this.rounds&&this.time>=this.rpgReady-.85)this.toggleLauncher()
   else if(this.rounds&&!this.swap&&this.time>=this.rpgReady&&(k.tap||k.fire&&!this.fireHeld)){
    launch(this,a,this.eyeX,this.eye,this.eyeZ,forward(a.yaw,a.pitch))
    this.rounds--;this.rpgReady=this.time+(this.rounds?launcher.interval:1.52)
    this.aim=false;this.recoil=1.2
   }
   this.fireHeld=!!k.fire;return
  }
  if(this.gun.melee){
   this.aim=false;this.buffer=0;this.fireHeld=!!k.fire
   if(this.swing>0){
    const before=this.swing
    this.swing=Math.max(0,this.swing-dt)
    const when=knifeTime.duration-knifeTime.contact
    if(before>when&&this.swing<=when)this.meleeContact()
   }
   if((k.fire||k.tap)&&!this.throwTime&&!this.swap&&!this.swing&&this.cool<=0){
    this.swing=this.cool=knifeTime.duration;this.swingSide*=-1
    this.event('swing',{id:this.blade,side:this.swingSide})
   }
   return
  }
  const s=this.mag
  // A short click arriving at the end of recovery survives a single frame.
  this.buffer=Math.max(0,this.buffer-dt)
  if((k.tap||k.fire&&!this.fireHeld)&&this.cool<=.064&&!this.swap&&!this.reload&&!this.throwTime&&this.supply[s])this.buffer=.075
  const trigger=this.buffer>0||k.fire&&(!this.isSingle||!this.fireHeld||k.tap)
  this.fireHeld=!!k.fire
  if(trigger&&!this.cycling&&!this.reload&&!this.swap&&!this.throwTime&&this.cool<=0&&this.supply[s]>0){
   this.buffer=0;this.fire();this.cool+=this.gun.bolt&&!this.supply[s]?.44:this.gun.interval;
  }
  if(!this.throwTime&&this.supply[s]===0&&this.cool<.09){if(this.reserve[s]>0)this.refill();else if(!this.swap){
   const fallback=[0,1].find(i=>this.supply[i]||this.reserve[i])
   this.select(fallback??2)
  }}
 }
 // One generic proximity action per animation. Both cosmetic variants share rules.
 meleeContact(){
  if(this.handsBusy)return
  const p=this.p
  if(!this.gun.melee||p.hp<=0||this.throwTime||this.swap||this.pauseLeft||this.over)return
  const v=forward(p.yaw,p.pitch)
  let pick=null,best=2.32
  for(const u of this.units){
   if(u.team===p.team||u.hp<=0)continue
   const dx=u.x-this.eyeX,dz=u.z-this.eyeZ,dy=u.y+1.08-u.duck*.37-this.eye
   const gap=Math.hypot(dx,dz,dy)
   if(gap>best||v.x*dx+v.y*dy+v.z*dz<gap*.62)continue
   if(trace(this.boxes,this.eyeX,this.eye,this.eyeZ,dx/gap,dy/gap,dz/gap,gap)<gap-.001)continue
   pick=u;best=gap
  }
  if(pick&&pick.immune<=this.time){
   this.event('contact',{id:this.blade})
   this.damage(pick,p,60,false,null,this.blade)
  }
 }
 fire(){
  if(this.handsBusy)return
  const a=this.p,g=this.gun;
  if(g.melee||this.launcher)return
  const spread=dispersion(this),kick=g.kick*(1-.4*support(this))
  let d=forward(a.yaw+this.rand(-1,1)*spread,a.pitch+this.rand(-1,1)*spread);
  const eye=this.eye,ex=this.eyeX,ez=this.eyeZ,impact={};let length=trace(this.boxes,ex,eye,ez,d.x,d.y,d.z,170,impact);
  if(d.y<0&&-eye/d.y<length){length=-eye/d.y;impact.box=null;impact.ground=true}
  const car=a.ride?length:hull(this.vehicle,ex,eye,ez,d.x,d.y,d.z,length)
  if(car<length){length=car;impact.ground=false;impact.box=null;impact.vehicle=true}
  let hit=null,head=false;
  for(const b of this.units)if(b.hp>0&&b.team!==a.team){
   const contact=firstContact(b,ex,eye,ez,d,length)
   if(!contact)continue
   hit=b;head=contact.head;length=contact.distance
  }
  const at={x:ex+d.x*length,y:eye+d.y*length,z:ez+d.z*length};
  this.supply[this.mag]--;this.shots++;a.flash=.067*(g.flashScale??1);
  // Recoil affects the next ray, after resolving this one. Only the
  // reversible part settles. Clamp it so a burst never drags the view down.
  const sustained=!this.isSingle&&!a.ride&&this.lastArm===this.activeKit&&this.time-this.lastShot<g.interval+.105
  this.burst=sustained?this.burst+1:0
  this.lastShot=this.time;this.lastArm=this.activeKit
  const ramp=Math.min(1,this.burst/6),old=a.pitch
  const brace=a.ride?1:1-.09*a.duck-.13*a.prone
  const impulse=kick*brace*(1+.24*ramp)
  const side=impulse*(this.rand(-.21,.21)*(1+.49*ramp)+.19*ramp*Math.sin(.92*this.burst))*(1-.26*this.ads)
  const lift=a.ride?this.rand(.56,.81)*(1-.56*this.ads):this.rand(.74,.95)*(1-this.ads*(g.bolt?.49:.37))
  a.pitch=clamp(old+impulse*lift,-1.42,1.42);a.yaw+=side
  this.returnPitch=Math.min(.079,this.returnPitch+(a.pitch-old)*(g.bolt?.97:g.single?.78:.79-.27*ramp))
  this.returnYaw=clamp(this.returnYaw+side*.73,-.022,.022)
  this.settleAfter=this.time+(g.bolt?.091:g.single?.068:.060)
  this.recoil=Math.min(1.68,this.recoil+impulse*(g.bolt?20:g.single?29:40))
  this.shotImpulse=impulse/g.kick
  if(g.bolt)this.pendingCase=this.activeKit
  else if(!a.ride)extract(this)
  if(g.bolt&&this.supply[this.mag]){this.cycleLeft=g.interval;this.cueIndex=0}
  const surface=!hit&&impact.vehicle?'metal':!hit&&(impact.ground||impact.box)?(impact.ground?'dirt':impactSurface(impact.box,at.y)):null
  const clip=this.activeKit===6&&!this.supply[this.mag]
  if(clip)this.lastClip=this.time
  this.event('shot',{a,at,gun:g,clip,wall:!!surface,surface,box:impact.box})
  if(hit){if(hit.immune<=this.time)this.hits++;this.damage(hit,a,g.damage*(head?2.2:1),head,at)}
  if(a.ride&&length<165)this.explode(at,a,3.5,70,4);
 }
 explode(origin,owner,r,power,source='frag'){
  const {x,z}=origin,y=Math.max(.5,origin.y||0);
  this.event('boom',{x,y,z,source});
  for(const b of this.units){
   if(b.hp<=0||b.team===owner.team&&b!==owner)continue;
   const d=Math.hypot(b.x-x,b.z-z,b.y+1-y)
   if(d>=r)continue
   const target=b.i?b:this.sight,ty=b.i?b.y+1.22:this.targetY(false)
   if(!clear(this.boxes,origin,target,y,ty))continue
   if(this.vehicle.wreck&&hull(this.vehicle,x,y,z,target.x-x,ty-y,target.z-z,1)<.998)continue
   this.damage(b,owner,power*(1-d/r)*(b===owner?.48:1),false,null,source)
  }
 }
 damage(v,a,n,head=false,at=null,source=a===this.p?this.activeKit:(a.voice??0)){
  if(this.over||this.pauseLeft||v.hp<=0||v.immune>this.time)return;
  if(v.ride){
   if(source!=='rpg')return
   damageArmor(this.vehicle,n)
   if(this.vehicle.hp>0){this.event('hurt',{a});return}
   v.ride=false;n=150;this.event('boom',{x:v.x,y:v.y+1,z:v.z})
  }
  if(source==='rpgBlast')source='rpg'
  v.hp=Math.max(0,v.hp-n);v.lastDamage=this.time;
  if(v.i){
   v.impactSide=Math.sin(a.yaw-v.yaw)>.05?1:((v.i+this.shots)&1?1:-1)
   v.impactPower=clamp(n*.012,.35,1)*(head?1.15:1)
  }
  if(!v.i)this.event('hurt',{a});
  if(!a.i&&a!==v){v.hitByPlayer=this.time;this.event('hit',{v,head,kill:v.hp<=0,direct:!!at,at})}
  if(v.hp>0)return;
  v.dead=v.i?this.rand(4,7):redeployTime;v.deaths++;
  rememberFall(this,v,a)
  if(v.i&&v.ammo){
   const {ground,pose}=this.fallen.at(-1),yaw=v.yaw+pose.fallAngle
   // Leave the gun next to a shoulder, on the same surface as the body.
   const site={x:v.x,y:ground,z:v.z,yaw}
   for(const side of [.74,-.74]){
    const x=v.x+side*Math.cos(yaw),z=v.z+side*Math.sin(yaw)
    const y=deckAt(x,z,ground)
    if(Math.abs(y-ground)>.38||!free(this.boxes,x,z,.53,y)||!clear(this.boxes,v,{x,z},ground+.3,y+.3))continue
    Object.assign(site,{x,y,z});break
   }
   this.dropGun(site,v.voice,v.ammo)
  }
  scoreDown(this,a,v);
  if(a!==v)a.kills++
  if(!v.i){
   dropArmed(this)
   v.climb=null;this.launcher=false;this.downBody=this.fallen.at(-1);this.ready=false
   this.deploymentAt=this.time+Math.max(1.05,this.downBody.duration+.24)
   this.ads=this.aimRate=this.sprint=this.swap=this.cycleLeft=0
   this.pendingMods={...this.mods};this.swing=0;this.inspection.stop();this.reloadQueued=false;this.throwTime=this.reload=0;this.killer=a.name;this.aim=false;this.event('death',{a})}
  else if(a.i&&this.time-v.hitByPlayer<6){this.p.assists++;this.event('assist',{v})}
  this.event('kill',{a,v,head,source})
 }
 // Four approach corridors per sector. Waypoints are shared so the flow field
 // can be reused. Once through, the squad fans out to distinct spaces.
 plan(a){
  a.profile??=newPersonality(this.random)
  if(this.format===3){
   // One scout on each side checks the near roof before joining the flags.
   if(!a.goal&&a.i%16===13){
    a.goal=roofs[a.team].goal;a.arrived=true;a.plan=21;return
   }
   return planControl(this,a)
  }
  const q=this.zone,def=a.team!==this.attack,side=def?-1:1
  if(a.stage!==this.phase||a.blockedLane||(!a.arrived&&this.time>=a.until)){
   const forced=a.blockedLane
   a.lane=chooseLane(this,a,forced);a.blockedLane=false;a.stage=this.phase
   a.arrived=!forced&&(a.z-q.z)*side<12
  }
  // One of every six troops takes the gallery while the others keep the lower exits.
  if(this.format!==2&&a.i%6===2){
   const floor=galleries[this.format===1?1:[-1,0,1,2][this.phase]]
   if(floor&&Math.abs(a.z-floor.room.z)<31&&dist(a,floor.room)<42){
    a.goal=floor.targets[(a.i+2*a.team+a.deaths)%floor.targets.length]
    a.arrived=true;a.plan=this.rand(4.3,7.1);return
   }
  }
  const lane=q.routes[a.lane]
  const x=lane[0],z=lane[def?2:1],ridge=spanAt(x,z)
  if(!a.arrived){
   const close=Math.hypot(x-a.x,z-a.z)<3.5
   a.arrived=close||this.time>a.until||(!ridge&&((a.z-z)*side< -1.5||dist(a,q)<q.r*.77))
  }
  if(this.format===2&&(this.sent||a===this.retriever||a===this.carrier||Math.abs(a.z-q.z)<22))a.arrived=true
  if(this.format&&a.arrived){
   a.goal=modeGoal(this,a);a.plan=this.rand(2.6,5)
  }else if(!a.arrived){
   a.goal=this.nav.nearby(x,z,ridge?1:1.4)
   a.plan=this.rand(1.8,3)
  }else{
   const flank=[-1,-.24,1,.54][a.lane],index=a.i%4
   const spread=((a.profile.style==='flank'||index===3)&&this.progress<.62)?1.1:.68
   const hold=def&&(index===2||a.profile.style==='anchor')
   a.goal=this.nav.nearby(q.x+q.r*flank*spread+a.bias*1.3,q.z+(hold?-7.1:((index&1)?-3.5:3.5)),3.8)
   a.plan=this.rand(4.2,8.3)*a.profile.hold
  }
 }
 think(a){
  a.profile??=newPersonality(this.random)
  a.think=this.rand(.2,.31)
  const eye=a.y+1.44-a.duck*.41
  let best=null,score=52
  for(const b of this.units){
   if(b.team===a.team||b.hp<=0||b.immune>this.time)continue
   const range=dist(a,b)
   if(range>57)continue
   let d=range*(b===a.target?.79:1)
   if(d>=score)continue
   const tx=b.i?b.x:this.eyeX,tz=b.i?b.z:this.eyeZ,ty=b.i?b.y+1.36-b.duck*.41:this.targetY(true)
   if(trace(this.boxes,a.x,eye,a.z,tx-a.x,ty-eye,tz-a.z,1)<.998)continue
   if(this.vehicle.wreck&&hull(this.vehicle,a.x,eye,a.z,tx-a.x,ty-eye,tz-a.z,1)<.998)continue
   let focus=0
   for(const friend of this.units)if(friend!==a&&friend.team===a.team&&friend.hp>0&&friend.target===b)focus++
   if(b.ride&&a.specialist&&a.nextRocket<=this.time)d*=.31
   else if(!b.i&&focus>=3&&range>6)continue
   d*=(1+.31*focus)*(!b.i&&b.flash<=0?1.19:1)
   if(d<score){best=b;score=d}
  }
  if(best&&a.target!==best)a.fire=Math.max(a.fire,reactionDelay(a.profile,this.random)*.64)
  a.target=best
  if(a.stance<=0){
   a.stance=this.rand(.82,2.18)
   a.low=!!(best&&a.arrived&&this.random()<.36*a.profile.hold)
   a.pace=best&&a.arrived&&this.random()<.24*a.profile.hold?.02:1
  }
 }
 bot(a,dt){
  a.fire-=dt;a.think-=dt;a.plan-=dt;a.stance-=dt
  if(a.fire<=0&&!a.ammo&&a.spare){
   a.ammo=Math.min(kits[a.voice].mag,a.spare);a.spare-=a.ammo
  }
  if(a.plan<=0)this.plan(a)
  const zone=a.objective||this.zone,def=this.format===3?zone.owner===a.team:a.team!==this.attack,near=dist(a,zone),foe=a.team!==this.team
  if(a.think<=0)this.think(a)
  if(a.target?.hp<=0)a.target=null
  const working=this.operator===a,enemy=working?null:a.target
  a.duck+=((working||enemy&&a.low?1:0)-a.duck)*(1-Math.exp(-dt*9))
  const span=overhang(a.x,a.z,a.y)<Infinity&&spanAt(a.x,a.z)
  let [dx,dz]=this.nav.direction(a,a.goal)
  const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l
  let speed=a.stride*(foe?[.9,1,1.08][this.level]:1)
  if(!enemy&&near>27)speed*=1.38
  const sy=a.y+1.42-.41*a.duck
  const tracking=trackArmor(this,a,dt,sy)
  let yaw=speed&&l>.18?Math.atan2(dx,-dz):a.yaw,pitch=0
  if(enemy){
   const tx=enemy===this.p?this.eyeX:enemy.x,tz=enemy===this.p?this.eyeZ:enemy.z
   const d=Math.hypot(tx-a.x,tz-a.z),ty=enemy===this.p?this.targetY(false):enemy.y+1.22-enemy.duck*.41
   yaw=Math.atan2(tx-a.x,a.z-tz)
   pitch=Math.atan2(ty-sy,d)
   speed*=(near<zone.r||d<9?.36:def?.52:.81)*a.pace*(1-.51*a.duck)
   if(tracking)speed*=.085
   else if(a.fire<=0&&a.ammo>0&&Math.cos(yaw-a.yaw)>.92){
    const gun=kits[a.voice]
    a.ammo--
    a.fire=Math.max(gun.interval,this.rand(.145,.278)+(this.random()<1/(a.profile.burst+1)?a.profile.pause:0))
    if(!a.ammo&&a.spare)a.fire=gun.reload
    const chance=(.57-d*.0083)*a.skill*(foe?[.64,1,1.24][this.level]:1)*(!enemy.i?(enemy.ride?1.4:.73):1)
    const hit=this.random()<chance
    const at={x:tx+(hit?0:this.rand(-2,2)),y:ty+(hit?0:this.rand(-1.22,1.38)),z:tz+(hit?0:this.rand(-2,2))}
    // Resolve geometry along every visual streak. The same contact drives
    // transient lights, positional sound and surface marks.
    const impact={},vx=at.x-a.x,vy=at.y-sy,vz=at.z-a.z
    let u=trace(this.boxes,a.x,sy,a.z,vx,vy,vz,hit?1:1+Math.min(4,16/(d||1)),impact)
    let surface=impact.box?impactSurface(impact.box,sy+vy*u):null
    if(vy<0&&-sy/vy<u){u=-sy/vy;impact.box=null;surface='dirt'}
    const plate=hull(this.vehicle,a.x,sy,a.z,vx,vy,vz,u)
    if(plate<u){surface='metal';u=plate;impact.box=null}
    at.x=a.x+vx*u;at.y=sy+vy*u;at.z=a.z+vz*u
    a.flash=.068;this.event('shot',{a,at,wall:!!surface,surface,box:impact.box})
    if(hit&&!surface)this.damage(enemy,a,this.rand(13,21)*(!enemy.i?.79:1))
   }
  }
  if(working){pitch=-.68;yaw=a.yaw}
  const turn=Math.atan2(Math.sin(yaw-a.yaw),Math.cos(yaw-a.yaw))
  a.yaw+=clamp(turn,-dt*9,dt*9);a.pitch+=(pitch-a.pitch)*Math.min(1,dt*12)
  if(dist(a,a.goal)<1.04&&Math.abs(a.y-(a.goal.y??deckAt(a.goal.x,a.goal.z,0)))<.85){speed=0;a.plan=Math.min(a.plan,a.arrived?1.74:.075)}
  if(span?.gate){
   if(span.cross){dz=Math.sign(a.z-span.z)||1;dx=0}else{dx=Math.sign(a.x-span.x)||1;dz=0}
   speed=a.stride
  }
  if(working)speed=0
  let vx=speed*dx,vz=speed*dz
  for(const b of this.units)if(a!==b&&b.hp>0&&Math.abs(a.y-b.y)<1.5&&Math.abs(a.x-b.x)<1.12&&Math.abs(a.z-b.z)<1.12){
   let d=dist(a,b);if(d<1.12){const m=(1.12-d)*5/(d||1);vx+=(a.x-b.x)*m;vz+=(a.z-b.z)*m}
  }
  const ox=a.x,oz=a.z,w=1-Math.exp(-dt*13)
  a.vx+=(vx-a.vx)*w;a.vz+=(vz-a.vz)*w
  move(this.boxes,a,dt*a.vx,dt*a.vz,.31)
  const ground=deckAt(a.x,a.z,a.y)
  if(a.y>ground+.087){a.vy-=15*dt;a.y=Math.max(ground,a.y+dt*a.vy)}
  else{a.y=ground;a.vy=0}
  a.moving=Math.hypot(ox-a.x,oz-a.z)/dt
  if(a.moving<.13&&speed>1){
   a.blocked+=dt
   if(a.blocked>.72){a.blockedLane=true;a.plan=0;a.blocked=0;move(this.boxes,a,this.rand(-.22,.22),this.rand(-.22,.22),.31)}
  }else a.blocked=0
  if(a.moving>.14)a.travelYaw=Math.atan2(a.x-ox,oz-a.z)
  const before=a.phase
  advanceGait(a,dt)
  if((a.phase<.5)!==(before<.5)&&Math.abs(a.vy)<.03&&dist(a,this.p)<FOOTSTEP_HEARING_RADIUS){
   const side=a.phase<.5?'L':'R'
   this.event('stride',{a,kind:'footstep-'+stepSurface(a)+'-'+side,side})
  }
  a.walk+=a.moving*dt*2.57
 }
}
