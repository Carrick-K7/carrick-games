import {inspectDuration} from './inspection.js?v=2.22.46'
import {tricks} from './tricks.js?v=2.22.46'
import {knifeTime} from './loadout.js?v=2.22.46'
import {footstepAudibility} from './footsteps.js?v=2.22.46'
import {loadBank} from './preparation.js?v=2.22.46'
import {overhang} from './elevation.js?v=2.22.46'
import {Score,scoreScene} from './score.js?v=2.22.46'
import {roomAt,deckAt,halls} from './layout.js?v=2.22.46'
import {rand,dist,clamp,kits,trace,cycleCues} from './world.js?v=2.22.46'
import {loadPlan} from './handling.js?v=2.22.46'
import {cues} from './cues.js?v=2.22.46'
import {fieldCues} from './field-cues.js?v=2.22.46'

// Original layered effects from the existing stereo/compact banks. Reuse
// each weapon's body and reflection in the world, keep accents local.
const mixes={
 13:{body:0,pitch:1.125,accent:1,rate:.93,tail:8,load:0},
 14:{body:7,pitch:1.145,accent:0,rate:1.19,tail:1,load:0},
 15:{body:0,pitch:.964,accent:7,rate:1.12,tail:6,load:8},
 16:{body:1,pitch:1.163,accent:3,rate:1.11,tail:3,load:8},
 17:{body:8,pitch:1.212,accent:1,rate:1.17,tail:1,load:1},
 18:{body:6,pitch:1.097,accent:0,rate:.87,tail:2,load:2},
 19:{body:2,pitch:1.057,accent:6,rate:.92,tail:5,load:8},
 20:{body:7,pitch:.89,accent:6,rate:1.13,tail:0,load:7}
}
export const layers=kits.map((_,i)=>mixes[i]?.body??i)
const tone=[
 [1.02,.24],[.96,.18],[1.065,.343],[.956,.167],[1.03,.315],
 [1.14,.204],[1,.251],[.948,.219],[.948,.193],[1.038,.202],null,null,null,[.91,.176],
 [.90,.189],[.92,.213],[.89,.137],[.91,.163],[.951,.248],[.997,.285],[.904,.235]
]
export const shotTail=id=>id===4?'long':'trail'+(mixes[id]?.tail??id)
const surfaceLevel={metal:.267,timber:.37,stone:.322,dirt:.27}
const panOf=(a,b)=>Math.sin(Math.atan2(b.x-a.x,a.z-b.z)-a.yaw)
// Allow extra headroom when a close transient, a confirmation and AI voices coincide.
// The curve is linear for quieter sounds. Scaling before it preserves over-range input.
export function connectOutput(c,source){
 const trim=c.createGain()
 trim.gain.value=.5
 const ceiling=c.createWaveShaper(),curve=new Float32Array(4097)
 for(let i=0;i<curve.length;i++){
  const x=(i/2048-1)*1.78,a=Math.abs(x)
  curve[i]=a<=.57?x:Math.sign(x)*(.57+.267*Math.tanh((a-.57)/.267))
 }
 ceiling.curve=curve;ceiling.oversample='2x'
 source.connect(trim);trim.connect(ceiling);ceiling.connect(c.destination)
}
export class AudioEngine{
 constructor(cfg,compact=false,opening=false){
  this.opening=compact&&opening
  this.compact=compact
  this.cueDelay=0
  this.cfg=cfg;this.history=new Map();this.active=new Set();this.generation=0
  this.room=-2;this.strideTime=this.chipTime=this.pulseTime=this.passTime=-1;this.walk=0;this.last=-1;this.nextRotor=0;this.fieldTime=-1;this.nearTime=-1
  this.selfTime=-1;this.previousTail=null;this.side=1;this.lastId=-1;this.previousSelf=null
 }
 get suspended(){return (this.ctx?.state==='suspended'||this.ctx?.state==='interrupted')&&!this.ctx.startRendering}
 get now(){return this.ctx?.currentTime||0}
 preload(){
  const file=this.compact?'field-bank.mp3':'harbor.mp3'
  // Don't queue the effects bank ahead of the first frame or a music cue.
  return this.bytes??=loadBank(file,'low').catch(()=>{this.bytes=null;return null})
 }
 // Some decoders return complete MP3 frames, including the 1,105 samples
 // of priming. Others trim both ends. Match the padded duration of the
 // source file, independent of the browser and the output sample rate.
 setBank(bank,partial=false){
  this.bank=bank;this.partial=partial
  const rate=partial?16000:this.compact?32000:48000
  const frame=(partial?576:1152)/rate,delay=1105/rate
  const [start,length]=fieldCues[partial?'bladeImpact':'roundDown'][0]
  const duration=this.compact?start+length:cues.seconds
  const padded=Math.ceil((duration+delay)/frame)*frame
  this.cueDelay=Math.abs(bank.duration-padded)<.001?delay:0
 }
 // A weak link can spend most of the launch transferring the effects bank.
 // Use the shorter, lower-rate copy for combat and fetch result cues after
 // the first draw. Nodes already playing keep their original AudioBuffer.
 prepareEffects(){
  if(!this.opening)return this.effects()
  if(!this.ctx||this.bank||this.ready||this.cfg.mute||!this.cfg.volume)return
  return this.early??=loadBank('field-fx.mp3','high').then(bytes=>this.ctx.decodeAudioData(bytes)).then(bank=>{
   if(!this.bank)this.setBank(bank,true)
  }).catch(()=>this.effects())
 }
 effects(){
  if(!this.ctx||this.bank&&!this.partial)return
  return this.ready??=this.preload().then(async bytes=>{
   // A failed background fetch must not leave the entire session silent.
   if(!bytes){this.compact=true;await new Promise(done=>setTimeout(done,750));bytes=await this.preload()}
   return bytes?this.ctx.decodeAudioData(bytes):null
  }).then(bank=>{
   if(bank)this.setBank(bank)
   return bank
  }).catch(()=>null).finally(()=>{if(!this.bank||this.partial)this.ready=null})
 }
 init(context,bank){
  if(this.ctx){if(this.suspended)this.unlock=this.ctx.resume().catch(()=>{});return}
  const Factory=context||window.AudioContext||window.webkitAudioContext
  if(!Factory)return
  try{
   const c=this.ctx=context||new Factory({latencyHint:'interactive'})
   if(bank)this.setBank(bank)
   if(this.suspended)this.unlock=c.resume().catch(()=>{})
   this.out=c.createGain()
   const limiter=c.createDynamicsCompressor()
   limiter.threshold.value=-5.5;limiter.knee.value=7;limiter.ratio.value=9
   limiter.attack.value=.0015;limiter.release.value=.118
   this.out.connect(limiter);connectOutput(c,limiter)
   this.bus={}
   for(const key of ['self','world','return','hit','props']){
    const g=this.bus[key]=c.createGain();g.connect(this.out)
   }
   // One short stereo room response, shared by scene voices, with independent
   // reflection arrivals and decorrelated late decay. Its send follows the camera.
   if(c.createConvolver){
    const ir=c.createBuffer(2,Math.floor(c.sampleRate*.74),c.sampleRate)
    let seed=243
    for(let s=0;s<2;s++){
     const a=ir.getChannelData(s)
     let prev=0
     for(let i=Math.round(c.sampleRate*.015);i<a.length;i++){
      seed=Math.imul(seed,1664525)+1013904223>>>0
      prev=prev*.61+(seed/2147483648-1)*.39
      const u=i/c.sampleRate
      a[i]=prev*.139*Math.exp(-u*7.4)*Math.min(1,u*16)
     }
     for(const [delay,gain] of [[.016,.72],[.026,-.45],[.043,.51],[.063,-.33],[.091,.24]]){
      a[Math.round(c.sampleRate*(delay+s*.00293))]+=gain
     }
    }
    const conv=c.createConvolver(),send=this.roomSend=c.createGain()
    send.gain.value=0;conv.normalize=false;conv.buffer=ir
    this.bus.self.connect(send);this.bus.props.connect(send)
    const bleed=c.createGain();bleed.gain.value=.39;this.bus.world.connect(bleed);bleed.connect(send)
    send.connect(conv);conv.connect(this.bus.return)
   }
   this.noise=c.createBuffer(1,Math.floor(c.sampleRate*2),c.sampleRate)
   const arr=this.noise.getChannelData(0)
   for(let i=0;i<arr.length;i++)arr[i]=Math.random()*2-1
   this.ambience=c.createGain();this.ambience.gain.value=0
   const wind=c.createBufferSource();wind.buffer=this.noise;wind.loop=true
   const f=c.createBiquadFilter();f.frequency.value=335
   wind.connect(f);f.connect(this.ambience);this.ambience.connect(this.bus.world);wind.start()
   this.out.gain.value=this.cfg.mute?0:this.cfg.volume*.01
   this.score=new Score(c,this.out,this.cfg,()=>this.onTrack?.(),this.scene)
   c.addEventListener?.('statechange',()=>this.onTrack?.())
   // Lobby clicks are synthesized. Reserve network capacity for music.
   if(this.scene==='loading')this.prepareEffects()
   this.level()
  }catch(e){this.ctx=null;console.warn('Audio output unavailable',e)}
 }
 level(){
  if(!this.ctx)return
  this.out.gain.setTargetAtTime(this.cfg.mute?0:this.cfg.volume*.01,this.now,.015)
  this.bus.hit.gain.setTargetAtTime((this.cfg.feedback??80)/80,this.now,.009)
  this.score?.update()
 }
 music(mode){
  this.scene=mode
  if(this.score&&mode!==this.score.scene)this.score.update(mode)
  if(mode==='loading')this.prepareEffects()
 }
 ambient(on){
  if(on&&this.opening)this.effects()
  if(this.ctx)this.ambience.gain.setTargetAtTime(on?.104:0,this.now,.13)
  if(!on){this.clear();if(this.roomSend)this.roomSend.gain.setTargetAtTime(0,this.now,.029)}
 }
 clear(){
  this.generation++;this.lastBeat=-1
  if(!this.ctx)return
  for(const v of this.active)this.fade(v,this.now,.012)
  this.slideVoice=null;this.active.clear();this.room=-2;if(this.roomSend)this.roomSend.gain.setTargetAtTime(0,this.now,.011);this.previousTail=this.previousSelf=null;this.selfTime=this.lastId=this.last=-1
  this.walk=this.nextRotor=this.fieldTime=this.nearTime=this.strideTime=this.chipTime=this.pulseTime=this.passTime=0
  for(const bus of Object.values(this.bus)){bus.gain.cancelScheduledValues(this.now);bus.gain.setValueAtTime(bus===this.bus.hit?(this.cfg.feedback??80)/80:1,this.now)}
  this.score?.duck(this.now,1,0)
  this.lastDown=-10
 }
 fade(v,at,duration){
  if(!v||v.finished)return
  const gain=v.g.gain
  gain.cancelScheduledValues(at)
  gain.setValueAtTime(at<v.when?0:v.volume,at)
  gain.linearRampToValueAtTime(0,at+duration)
  try{v.src.stop(at+duration+.002)}catch{}
  v.finished=true
 }
 // One decoded stereo bank. Individual voices own their pitch, spatial cue and fade.
 voice(key,volume,when=this.now,pan=0,rate=1,bus='props',cutoff=0){
  const c=this.ctx
  if(!c||!this.bank||this.cfg.mute||this.cfg.volume===0||volume<.004)return
  const regions=(this.compact?fieldCues:cues.entries)[key]
  if(!regions)return
  let i=Math.floor(Math.random()*regions.length)
  if(i===this.history.get(key)&&regions.length>1)i=(i+1+Math.floor(Math.random()*(regions.length-1)))%regions.length
  this.history.set(key,i)
  const [start,length]=regions[i],offset=start+this.cueDelay
  if(this.partial&&offset+length>this.bank.duration+.005)return
  const src=c.createBufferSource(),g=c.createGain()
  src.buffer=this.bank;src.playbackRate.value=rate;g.gain.value=volume
  let n=src
  if(cutoff){
   const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=cutoff;f.Q.value=.58
   n.connect(f);n=f
  }
  if(Math.abs(pan)>.01&&c.createStereoPanner){
   const p=c.createStereoPanner();p.pan.value=clamp(pan,-1,1);n.connect(p);n=p
  }
  n.connect(g);g.connect(this.bus[bus])
  const voice={src,g,volume,bus,when}
  this.active.add(voice)
  src.onended=()=>{voice.finished=true;this.active.delete(voice);g.disconnect();src.disconnect()}
  src.start(when,offset,length)
  return voice
 }
 duck(key,at,floor,duration){
  const a=this.bus[key].gain
  a.cancelScheduledValues(at);a.setTargetAtTime(floor,at,.005);a.setTargetAtTime(1,at+duration,.058)
 }
 note(freq,end,loud,duration,at=0,pan=0,noise=false,wave='sine'){
  const c=this.ctx;if(!c||this.cfg.mute||!this.cfg.volume||this.suspended)return
  const start=this.now+at,n=noise?c.createBufferSource():c.createOscillator(),g=c.createGain()
  let dest=g,control
  if(noise){
   n.buffer=this.noise;const filt=c.createBiquadFilter();filt.type='lowpass';filt.Q.value=.6;n.connect(filt);filt.connect(g);control=filt.frequency
  }else{n.type=wave;n.connect(g);control=n.frequency}
  control.setValueAtTime(freq,start);control.exponentialRampToValueAtTime(end,start+duration)
  g.gain.setValueAtTime(.0001,start);g.gain.linearRampToValueAtTime(Math.max(.0002,loud),start+.004);g.gain.exponentialRampToValueAtTime(.0001,start+duration)
  if(Math.abs(pan)>.05&&c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p);dest=p}
  dest.connect(this.out)
  if(noise)n.start(start,Math.random()*.25);else n.start(start);n.stop(start+duration+.01)
 }
 ui(){this.note(680,410,.045,.09);this.note(3000,900,.045,.06,0,0,true)}
 direct(id,r,at=this.now,gun=r?.gun||kits[id]){
  this.score?.duck(at,.44,.19)
  const quiet=gun.suppressed
  const [vol,air]=tone[id],pitch=rand(.994,1.006)*(mixes[id]?.pitch??1),tail=shotTail(id),speed=id===4?.79:1
  if(!this.bank){
   if(quiet){this.note(2100,370,.23,.11,0,0,true);this.note(122,66,.13,.135);return}
   this.note(8400*speed,530,.72,.21,0,0,true);this.note(167*speed,51,.36,.22);return
  }
  const burst=id===this.lastId&&at-this.last<.185
  this.lastId=id
  if(this.previousTail)this.fade(this.previousTail,at,burst?.039:.129)
  // Keep the first transient. Release the previous body and distant mic
  // on the next impulse so only the last return rings out in full.
  if(burst)this.fade(this.previousSelf,at,.065)
  this.duck('world',at,burst?.74:.59,burst?.043:.069)
  if(quiet){
   this.previousSelf=this.voice('fire'+layers[id],vol*.37,at,0,pitch*.94,'self',1830)
   this.voice('clasp',.117,at+.019,.14,1.24,'props',5530)
   this.previousTail=this.voice(tail,air*(this.room>=0?.28:.14),at+.031,-.09,pitch,'return',1440)
   this.last=at;return
  }
  this.previousSelf=this.voice('fire'+layers[id],vol*(burst?.924:1),at,0,pitch,'self')
  const mix=mixes[id]
  if(mix&&this.active.size<44){
   const accent=this.voice('fire'+mix.accent,burst?.14:.19,at+.007,.05,mix.rate,'self',4800)
   // Stop overlapping secondary bodies from building up under sustained fire.
   this.fade(accent,at+.042,.046)
  }
  if(this.room>=0&&this.active.size<44){
   const size=halls[this.room]?.h??this.bridgeHeight??4.5
   this.voice(tail,burst?.115:.23,at+.0046*size,.28,.935*pitch,'return',3850)
   this.voice(tail,burst?.08:.155,at+.0078*size,-.43,.816*pitch,'return',2480)
  }
  // Probe nearby scenery for short lateral returns. No continuous ray tests.
  let closed=0
  if(r){
   const p=r.p
   for(const side of [-1,1]){
    const distance=trace(r.boxes,r.eyeX??p.x,r.eye,r.eyeZ??p.z,Math.cos(p.yaw)*side,0,Math.sin(p.yaw)*side,17)
    if(distance>=17)continue
    closed+=(17-distance)/34
    this.voice(tail,(id===5?.061:.108)*(1-distance/23),at+.008+.0058*distance,side*.78,(.96+side*.033)*pitch,'return',5310-distance*171)
   }
  }
  this.previousTail=this.voice(tail,air*(1-.51*closed)*(this.room>=0?.53:1)*(burst?.67:1),at+.034,-.053,pitch*speed,'return')
  this.last=at
 }
 distant(id,distance,pan,blocked,at,gain=1,quiet=false){
  if(quiet){gain*=.35;blocked=true}
  const distanceMix=clamp((distance-5)/50),amp=gain*(blocked?.215:.5)/(1+distance*.069)
  const arrival=at+.00285*distance,cutoff=blocked?1080:Math.max(1680,10800-distance*165)
  this.voice('fire'+layers[id],amp*(1-.64*distanceMix),arrival,pan,rand(.987,1.013)*(mixes[id]?.pitch??1),'world',cutoff)
  if(this.active.size<46){
   // Shorter, quieter reflections stay lighter at distance too. Otherwise
   // the dry channel recedes while fast overlapping tails keep building.
   const wet=Math.min(1,tone[id][1]/.19)
   this.voice(shotTail(id),amp*wet*(.22+distanceMix*.71),arrival+.012,pan*.63,1,'world',cutoff*.77)
  }
 }
 confirm(e,at){
  if(this.cfg.feedback===0)return
  const last=this.lastDown??-10,delta=at-last
  if(!e.kill&&delta<.078)return
  if(e.kill){
   // Stagger simultaneous confirmations. Never stack full transients in a single sample.
   at=Math.max(at,Math.min(at+.165,last+.079))
   this.lastDown=at
   this.score?.duck(at,.48,.16)
  }
  if(!this.bank){
   this.note(2950,475,.122,.076,0,0,true)
   if(e.kill)this.note(590,93,.141,.138,.012,0,true)
   return
  }
  this.duck('world',at,e.kill?.52:.58,e.kill?.09:.041)
  this.duck('return',at,e.kill?.56:.64,e.kill?.091:.042)
  if(e.kill){
   const overlap=delta<.14
   this.duck('self',at+.016,.84,.075)
   // Keep the perceived pitch constant through a chain. Adjacent kills
   // share the same quiet mix and never add another full-volume accent.
   this.voice('down',overlap?.48:.77,at,0,rand(.921,.94),'hit')
   this.voice('bladeImpact',overlap?.138:.254,at+.046,0,.75,'hit',860)
   if(!overlap)this.voice('clasp',.114,at+.088,0,.72,'hit',3100)
  }else{
   // Leave the attack of the shot intact, then clear a short space for impact.
   this.duck('self',at+.013,.75,.05)
   this.voice('hit',.72,at+.012,0,rand(.98,1.025),'hit')
  }
  if(e.head)this.voice('precision',e.kill?.218:.278,at+.018,0,rand(.98,1.025),'hit')
 }
 cancelHands(){
  this.lastBeat=-1
  for(const v of this.active)if(v.hand)this.fade(v,this.now,.014)
 }
 handVoice(key,level,t,pan){
  const v=this.voice(key,level,t,pan,1,'props')
  if(v)v.hand=true
 }
 beatTime(when){
  // A slow display can dispatch two gestures in one draw. Never sum their
  // attacks on the same sample or push the audio more than 70 ms behind.
  return this.lastBeat=Math.max(when,Math.min(when+.07,(this.lastBeat??-1)+.046))
 }
 prop(name,when=this.now,id=5){
  const amp={lift:.326,brush:.408,clasp:.394,seat:.448}[name]
  const pan={lift:.19,brush:.294,clasp:.218,seat:.131}[name]
  this.handVoice('cycle'+id+'-'+name,amp*(id===5?1.11:1),this.beatTime(when),pan)
 }
 loadBeat(id,name,when,empty=false){
  const at=this.beatTime(when)
  const play=(key,volume,pan,after=0)=>this.handVoice(key,volume,at+after,pan)
  const accent=(volume,pan)=>play('load'+(mixes[id]?.load??id)+'-'+name,volume,pan)
  switch(name){
   case 'load':play('sleeve',.09,.08);break
   case 'catch':accent(.251,-.12);break
   case 'free':
    accent(.347,-.15);play('sleeve',.084,-.28,.043)
    break
   case 'pouch':play('sleeve',id===7||id===20?.17:.137,-.34);break
   case 'cloth':play('sleeve',.068,-.17,.032);break
   case 'loaded':accent(.519,.028);break
   case 'recover':accent(.203,.117);play('sleeve',.089,.096,.024);break
  }
 }
 // Pre-schedule the armory performance on the audio clock, independently
 // of canvas raster cost. The simulation uses the same cuts at its own events.
 previewHands(id,mode,start,gun=kits[id]){
  if(!this.bank||this.suspended||this.cfg.mute||!this.cfg.volume)return
  const duration=mode==='cycle'?gun.interval:loadPlan(id,gun).span
  this.score?.duck(start,.29,duration)
  if(mode==='cycle'){
   for(const [t,name]of cycleCues)this.prop(name,start+t,id)
  }else{
   this.loadBeat(id,'load',start)
   for(const [u,name]of loadPlan(id,gun).beats)this.loadBeat(id,name==='seat'?'loaded':name,start+u*duration,true)
  }
 }
 bladeCue(mode,id,at,side=-1,variant=0){
  const hinge=id===10,rate=(hinge?1.035:.927)*rand(.969,1.026)
  const layer=(key,level,delay,pan,speed=1)=>{
   const v=this.voice('blade'+key,level,at+delay,pan,speed*rate,'props')
   if(v&&mode!=='contact')v.hand=true
  }
  if(mode==='contact')return layer('Impact',.69,0,-.03)
  this.cancelHands()
  if(mode==='swing'){
   layer('Grip',.19,0,-.24*side)
   layer('Air',.57,.039,.04*side)
   layer('Pass',.22,.133,.37*side,1.09)
   layer('Grip',.097,.332,.20*side,.89)
  }else if(mode==='inspect'){
   layer('Grip',.156,0,.13)
   const {strokes}=tricks[id][variant]
   for(const [i,[start,end]] of strokes.entries()){
    const sign=(i+variant)%2?1:-1
    const mid=(start+end)*.5*knifeTime.inspect
    const speed=.76+.116*i+.058*variant
    layer('Pass',(hinge?.148:.215)*(i===1?1:.81),mid-.091/(speed*rate),sign*.27,speed)
    if(hinge)layer(i===strokes.length-1?'Catch':'Hinge',.27,end*knifeTime.inspect,sign*.1)
    else if(variant===1&&i===0)layer('Grip',.16,end*knifeTime.inspect,-.18)
   }
   layer('Grip',.187,strokes.at(-1)[1]*knifeTime.inspect+.013,.14,.86)
  }else{
   layer('Grip',.215,.036,.17);layer('Pass',.26,.235,.09)
   if(hinge)layer('Hinge',.21,.32,.13)
   layer('Pass',hinge?.14:.18,.414,-.11,1.25)
   layer(hinge?'Catch':'Grip',.23,knifeTime.drawCatch,.11)
  }
 }
 outcome(r){
  if(!this.ctx||!this.bank||this.cfg.mute||!this.cfg.volume||this.suspended)return
  const t=this.now
  this.score?.duck(t,.025,r.win?5.18:2.6)
  this.voice(r.win?'victory':'standDown',r.win?.68:.49,t+.035,0,r.draw?1.05:1,'props')
 }
 async audition(id,mode,detail=null,gun=kits[id]){
  const prior=this.lastDown
  this.init();this.clear()
  if(detail?.chain)this.lastDown=prior
  const token=this.generation
  if(!this.ctx||this.cfg.mute||!this.cfg.volume)return 'muted'
  await this.effects()
  if(this.suspended&&this.unlock)await Promise.race([this.unlock,new Promise(ok=>setTimeout(ok,240))])
  if(token!==this.generation)return 'cancelled'
  if(!this.bank||this.suspended)return 'unavailable'
  const start=this.now+.009
  this.room=mode==='room'?1:-1
  if(this.roomSend){
   const gain=this.roomSend.gain
   gain.cancelScheduledValues(this.now)
   gain.setValueAtTime(this.room===1?.191:.008,this.now)
  }
  if(kits[id]?.melee&&['swing','contact','inspect'].includes(mode))this.bladeCue(mode,id,start,-1,mode==='inspect'?((this.trickIndex=(this.trickIndex??-1)+1)%3):0)
  else if(mode==='fire'||mode==='room'||mode==='far'){
   const count=gun.single||gun.bolt?1:gun.interval<=.074||id===20?4:3
   const {x,z,w,d,h}=halls[1]
   const demo=this.room===1?{p:{x,z:z+4,yaw:0},eye:1.61,
    boxes:[-1,1].map(s=>({minX:x+s*w/2-.23,maxX:x+s*w/2+.23,minZ:z-d/2,maxZ:z+d/2,y:0,top:h}))}:null
   if(mode==='far'){
    this.score?.duck(start,.23,.82)
    for(let i=0;i<count;i++)this.distant(id,43,-.29,false,start+i*kits[id].interval,1.58,gun.suppressed)
    return 'playing'
   }
   for(let i=0;i<count;i++)this.direct(id,demo,start+i*kits[id].interval,gun)
   if(kits[id].bolt)for(const [time,key]of cycleCues)this.prop(key,start+time,id)
   if(id===6&&mode==='fire')this.voice('empty6',.37,start+.073,-.12,1,'props')
  }else this.confirm({kill:mode==='down',head:!!detail?.head},start)
  return 'playing'
 }
 event(k,e,r){
  if(k==='switch'||k==='cancelHands'||k==='death'||k==='set'||k==='respawn'||k==='end'||k==='load')this.cancelHands()
  if(!this.ctx||this.cfg.mute||!this.cfg.volume||this.suspended)return
  const listener=r.watchingAlly,p=listener||r.p,t=this.now
  if(k==='plantStart'||k==='defuseStart'){
   if(e.a===p){
    this.handVoice('cloth',.24,t,-.08)
    this.handVoice('clasp',.19,t+.11,.08)
   }
   return
  }
  if(k==='transfer'||k==='bombPickup'){
   if(k==='bombPickup'&&e.a!==p)return
   this.voice('clasp',.22,t,.05)
   this.note(554,554,.047,.09,.052)
   if(k==='transfer')this.note(831,831,.04,.19,.17)
   return
  }
  if(k==='set'){
   const won=r.team===e.team
   this.score?.duck(t,.18,1.03)
   this.voice(won?'roundUp':'roundDown',won?.48:.35,t+.064)
   return
  }
  if(k==='control'){
   // Brief two-note confirmation, with the lower cadence for a lost flag.
   if(e.neutral&&e.team===r.team)return
   const notes=e.team===r.team?[392,587]:[349,261]
   this.note(notes[0],notes[0],.06,.24)
   this.note(notes[1],notes[1],.052,.39,.115)
   return
  }
  if(k==='inspectTurn'){this.handVoice('sleeve',.086,t,.18);this.handVoice('cloth',.10,t+.64,-.2);return}
  if(k==='inspect'&&!kits[e.id]?.melee){
   const d=inspectDuration(e.id)
   this.cancelHands();this.handVoice('sleeve',.14,t,.18);this.handVoice('cloth',.102,t+d*.19,-.14);this.handVoice('sleeve',.073,t+d*.405,.14);return
  }
  if(k==='swing'||k==='contact'||k==='inspect'||(k==='switch'&&kits[e.id]?.melee))
   return this.bladeCue(k,e.id,t,e.side,e.variant)
  const ex=listener?listener.x:r.eyeX,ey=listener?listener.y+1.52-listener.duck*.41:r.eye,ez=listener?listener.z:r.eyeZ
  if(k==='rocket'){
   const d=dist(p,e),pan=panOf(p,e)*.85,v=1/(1+.048*d),at=t+.0027*d
   this.voice('boom',v*.73,at,pan,1.29,'world',2760)
   this.voice('sleeve',v*.45,at+.042,pan,.58,'props',3220)
   return
  }
  if(k==='landBody'){
   const d=dist(p,e)
   if(d<21){
    const vol=.29/(1+.19*d),pan=panOf(p,e)*.87
    this.voice('cloth',vol,t,pan,.75,'world',2400)
    this.voice('sleeve',vol*.88,t+.047,pan,.81,'world',2800)
   }
   return
  }
  if(k==='fireMode'){this.voice('clasp',.185,t,.14,e.single?1.16:.86,'props',4320);return}
  if(k==='laser'){this.voice('clasp',.16,t,.14,e.on?1.32:.9,'props');return}
  if(k==='slide'){
   this.fade(this.slideVoice,t,.029)
   this.slideVoice=this.voice('slide',.515,t,-.08,rand(.956,1.035),'props')
   this.walk=t+.33
  }else if(k==='slideEnd'||k==='death'){
   this.fade(this.slideVoice,t,.071);this.slideVoice=null
   if(k==='slideEnd'&&e.bump)this.voice('crawl',.27,t,.14,1.13,'props')
  }else if(k==='prone'){
   this.voice('crawl',e.down?.358:.248,t,e.down?-.14:.19,e.down?.89:1.13,'props')
   this.walk=t+.26
  }else if(k==='stride'||k==='land'){
   if(k==='land'){
    this.voice('foot',.24+.148*e.power,t,0,.78,'props')
    this.voice('cloth',.214,t+.024,-.24,.88,'props',4950)
   }else if(e.a===p){
    const side=e.side==='L'?-1:1
    if(p.prone>.5)this.voice('crawl',.233,t,side*.33,1,'props')
    else{
     this.voice(e.kind,.304*(e.power??1),t,side*.16,1,'props')
     if(r.sprint>.6&&side>0)this.voice('cloth',.121,t+.036,.28,.93,'props',4820)
    }
   }else if(t>this.strideTime&&this.active.size<35){
    const a=e.a,d=dist(p,a)
    if(!footstepAudibility(d)||p.hp<=0||a.moving<.5)return
    const wall=trace(r.boxes,ex,ey,ez,a.x-ex,a.y+.42-ey,a.z-ez,1)<.98
    const pan=panOf(p,a)*.95,level=footstepAudibility(d)*(wall?.066:.266)*(1-.26*a.duck)
    this.strideTime=t+(d<6?.047:.081)
    this.voice(e.kind,level,t+.002*d,pan,1,'world',wall?813:5400)
   }
  }else if(k==='strain'||k==='release'||k==='landed'){
   const d=dist(p,e),pan=panOf(p,e),v=1/(1+.062*d)
   if(k==='strain'){
    for(let i=0;i<3;i++){
     this.voice('metal',.37*v,t+.32*i,pan,.66+i*.08,'world',3100)
     this.note(625,596,.027*v,.26,.46*i,pan)
    }
   }else if(k==='release'){
    this.voice('clasp',v*.87,t,pan,.56,'world')
    this.note(1620,151,.32*v,.86,.06,pan,true)
   }else{
    this.voice('boom',1.37*v,t,pan,.75,'world',3850)
    this.voice('metal',.95*v,t+.026,pan,.61,'world')
    this.voice('dirt',.54*v,t+.21,pan*.6,.83,'world')
    this.note(108,26,.43*v,.69,.008,pan*.26)
    for(let i=0;i<4;i++)this.voice('metal',v*(.27-.04*i),t+.16+.163*i,pan+rand(-.16,.16),rand(.69,1.19),'world',3820)
   }
  }else if(k==='shot'){
   if(e.clip&&!e.a.i)this.voice('empty6',.37,t+.073,-.12,1,'props')
   if(e.a.i){
    if(e.surface&&t>this.chipTime&&dist(p,e.at)<12&&this.active.size<42){
     this.chipTime=t+.094
     const hard=e.surface==='metal'
     this.voice(e.surface,(hard?.138:.218)/(1+dist(p,e.at)*.21),t+.027,panOf(p,e.at)*.94,rand(.85,1.1),'world',hard?2950:0)
    }
    if(t>this.passTime&&e.a.team!==r.team&&dist(p,e.at)>1.1){
     const x=e.at.x-e.a.x,z=e.at.z-e.a.z
     const u=((p.x-e.a.x)*x+(p.z-e.a.z)*z)/(x*x+z*z+.01)
     if(u>0&&u<1){
      const mark={x:e.a.x+x*u,z:e.a.z+z*u},d=dist(p,mark)
      if(d<1.92){
       this.passTime=t+.37
       this.note(6300,460,.12*(1-d/2),.13,0,panOf(p,mark)*.92,true)
      }
     }
    }
    const d=dist(p,e.a),near=d<12
    if(d>89||t<(near?this.nearTime:this.fieldTime)||this.active.size>=52)return
    if(near)this.nearTime=t+.038;else this.fieldTime=t+.054
    const pan=panOf(p,e.a)
    const blocked=trace(r.boxes,ex,ey,ez,e.a.x-ex,e.a.y+1.4-ey,e.a.z-ez,1)<.989
    this.distant(e.a.voice??0,d,pan*.89,blocked,t)
    return
   }
   const id=r.activeKit
   // Maintain rhythm if a rendered frame spans multiple simulation ticks.
   const when=this.selfTime=Math.max(t,Math.min(t+.062,this.selfTime+Math.min(.18,kits[id].interval*.955)))
   this.direct(id,r,when)
   if(e.surface){
    const d=dist(p,e.at),intensity=surfaceLevel[e.surface]/(1+.044*d)
    this.voice(e.surface,intensity,when+.038+Math.min(.182,d*.0027),panOf(p,e.at)*.74,rand(.902,1.088),'world',e.surface==='metal'?4700:d>25?4200:0)
   }
  }else if(k==='hit'){
   this.confirm(e,Math.max(t,this.selfTime)+(e.direct?.026:0))
  }else if(k==='switch'||k==='shoulder'){
   this.voice('cloth',k==='switch'?.272:.136,t,k==='switch'?.32:-.24,k==='switch'?.86:1.23,'props',6120)
  }else if(k==='cycle')this.prop(e.cue,t,r.activeKit)
  else if(k==='boom'){
   const d=dist(p,e),power=1/(1+.058*d)
   const at=t+.0024*d,pan=panOf(p,e)*.83
   if(e.source==='frag'){
    this.voice('boom',power*1.06,at,pan,.96,'world',d>30?2480:5430)
    this.voice('stone',.32*power,at+.012,pan,.84,'world',4410)
    this.voice('dirt',.26*power,at+.142,pan,.85,'world',2940)
    return
   }
   this.voice('boom',power*1.16,at,pan,rand(.88,1.1),'world',d>30?2650:0)
  }else if(k==='hurt'){
   this.voice('dirt',.38,t,panOf(p,e.a)*.43,.8,'props',3020);this.note(113,31,.142,.25)
  }else if(k==='bounce'){
   const d=dist(p,e),level=(.08+.46*e.power)/(1+d*.085),pan=panOf(p,e)*.94
   const metal=e.material==='metal',hard=metal||e.material==='stone'
   this.voice(e.material,level*(metal?.38:.69),t+d*.0029,pan,rand(.84,.976),'world',metal?2930:2330)
   if(hard&&e.power>.18)this.voice('clasp',level*.4,t+d*.0029+.01,pan,rand(.85,1.07),'world',3180)
  }else if(k==='hand'||k==='load'||k==='loaded'||k==='toss'){
   const which=k==='hand'?e.cue:k,id=e.id??r.activeKit
   if(which==='load'||which==='loaded'||e.id!=null&&['catch','free','pouch','cloth','recover'].includes(which)){
    if(id!==4)this.loadBeat(id,which,t,e.empty)
    else this.voice(which==='loaded'?'seat':'cloth',which==='loaded'?.41:.19,t,.06,.84,'props',4900)
    return
   }
   const pitch=rand(.961,1.032)
   const layer=(key,v,after=0,rate=1,pan=-.19,cut=5800)=>this.voice(key,v,t+after,pan,rate*pitch,'props',cut)
   switch(which){
    case 'reach':layer('cloth',.216,0,1.025,.25,4280);break
    case 'hold':layer('brush',.139,0,1.19,-.18,3690);layer('clasp',.228,.032,1.28,-.13,6690);layer('metal',.067,.066,1.71,-.1,5050);break
    case 'motion':layer('sleeve',.226,0,1.02,.18,3950);break
    case 'toss':layer('clasp',.117,.005,1.04,.09,3640);layer('brush',.109,.023,1.18,.17,2320);break
    case 'back':layer('cloth',.119,0,1.12,-.1,2850);break
   }
  }else if(k==='zone'||k==='respawn'){
   if(k==='respawn'){this.voice('cloth',.27,t,.1,1);return}
   const notes=[330,495,660];notes.forEach((n,i)=>this.note(n,n,.083,.49,i*.1))
  }
 }
 step(r){
  this.music(scoreScene(r))
  if(!this.ctx||r.p.hp<=0||this.cfg.mute)return
  const p=r.p,t=this.now
  const beat=r.format===2&&r.operator===p?Math.floor(clamp((r.channel/(r.sent?7:4)-.16)/.68)*8+.5):0
  if(beat&&beat!==this.deviceBeat)this.note(r.sent?753:595,r.sent?742:604,.028,.047)
  this.deviceBeat=beat
  this.bridgeHeight=overhang(r.eyeX,r.eyeZ,p.y)
  const area=this.bridgeHeight<Infinity?4:roomAt(r.eyeX,r.eyeZ)
  if(area!==this.room){
   this.room=area
   if(this.roomSend)this.roomSend.gain.setTargetAtTime(area<0?.008:[.128,.191,.152,.186,.095][area],t,.088)
   this.ambience.gain.setTargetAtTime(area<0?.102:area===4?.064:.036,t,.167)
  }
  if(p.hp<36&&t>this.pulseTime){
   this.pulseTime=t+.58+p.hp*.006
   this.note(76,37,.076,.22);this.note(61,35,.055,.18,.147)
  }
  if(p.ride&&p.moving>.3&&t>this.walk){
   this.walk=t+.085;this.note(83,46,.09,.143)
  }
  if(t>this.nextRotor){this.nextRotor=t+.112;const gain=.012+Math.pow(.5+.5*Math.cos(r.time*.24),6)*.036;this.note(74,46,gain,.149,0,Math.sin(r.time*.16));this.note(365,78,gain,.108,0,.18,true)}
 }
}
