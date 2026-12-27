// Local, procedural mix. Frequencies are engine orders and road-speed cues,
// not recorded samples. Emit higher harmonics even at idle for small speakers.
import {electricCoach,recovery} from './sg-coaches.js'
import {doorMask} from './sg-doors.js'
import {reflections} from './sg-acoustics.js'
import {wiperState} from './sg-wipers.js'
import {announcements,stationName} from './announcements.js'
const clamp=x=>Math.min(1,Math.max(0,x))
export function driveSound(c){
 const speed=Math.abs(c.v),bus=c.spec==='bus',ev=bus&&electricCoach(c.model)
 const sport=c.spec==='carrera',hybrid=c.spec==='jazz'||c.spec==='taxi'
 const load=c.brake||c.open?0:clamp(c.throttle||0),roll=clamp(speed/28)
 const thresholds=bus?[4,8,12,16]:sport?[15,26,38,52,67]:[8,14,22,32,43,56]
 const gear=c.gear==null?thresholds.filter(x=>speed>x).length:Math.max(0,c.gear-1)
 const rpm=c.gear===0?760:bus?650+speed*[291,157,109,85,69][gear]+load*182:
  hybrid?1050+3050*load+speed*26:(sport?875:760)+speed*[373,203,145,112,86,71,62,55,49][gear]+load*636
 // The exterior low-speed cue rises from rest, then fades as tyre
 // noise takes over. The inverter follows road speed even while coasting.
 const approach=ev?clamp(speed/.72)*clamp((6.1-speed)/1.65):0
 return {speed,load,bus,sport,roll,gear,rpm,approach,regen:recovery(c),
  combustion:ev?0:hybrid?clamp((speed-3)/5+load*.31):1,
  motor:ev?1:hybrid?.71:0}
}
export function createVehicleMix(ctx,monitor){
 const output=ctx.createGain(),limit=ctx.createDynamicsCompressor()
 output.gain.value=0;limit.threshold.value=-11;limit.ratio.value=7;limit.attack.value=.004
 limit.connect(output);output.connect(ctx.destination)
 const set=(param,value,decay=.052)=>param.setTargetAtTime(value,ctx.currentTime,decay)
 const room=reflections(ctx,limit),vehicle=ctx.createGain()
 vehicle.connect(room.source)
 const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
 const data=noise.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 function voice(harmonics,filter='lowpass',name,bus=vehicle){
  const g=ctx.createGain()
  g.gain.value=0;g.connect(bus)
  // An optional pre-limiter tap lets offline reviews audition individual
  // EV cues without muting or rescheduling the production mix.
  if(name)monitor?.(name,g)
  let src,freq
  if(Array.isArray(harmonics)){
   src=ctx.createOscillator()
   src.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length+1),Float32Array.from([0,...harmonics])))
   src.connect(g);freq=src.frequency;src.start()
  }else{
   src=ctx.createBufferSource();src.buffer=noise;src.loop=true
   const f=ctx.createBiquadFilter();f.type=filter;f.Q.value=.62
   src.connect(f);f.connect(g);freq=f.frequency;src.start(0,Math.random()*2)
  }
  return (gain,pitch)=>{set(g.gain,gain);set(freq,pitch,.079)}
 }
 const ambience=voice(null,'bandpass','space',room.source)
 const rain=voice(null,'bandpass','rain',room.source)
 const engine=voice([1,.83,.69,.44,.38,.31,.19,.15,.1,.07,.05])
 const resonance=voice([1,.52,.24,.15,.11]),inverter=voice([1,.22,.09,.035],null,'motor')
 const approachTone=voice([1,.11,.34,.048],null,'approach'),regenerator=voice([1,.35,.17],null,'regen')
 const tyres=voice(null),air=voice(null,'bandpass'),cooling=voice(null),rub=voice(null,'bandpass')
 const doorMotor=voice([.78,.21,.11,.08],null,'doorMotor')
 const blade=voice(null,'bandpass','wiper'),link=voice([1,.37,.14],null,'linkage')
 const events=new Set()
 function pulse(delay,duration,hz,amp,end=hz){
  const t=ctx.currentTime+delay,g=ctx.createGain()
  const src=hz?ctx.createOscillator():ctx.createBufferSource()
  if(hz){
   src.type='triangle';src.frequency.setValueAtTime(hz,t)
   src.frequency.exponentialRampToValueAtTime(end,t+duration)
  }else src.buffer=noise
  g.gain.setValueAtTime(.00001,t)
  g.gain.exponentialRampToValueAtTime(amp,t+.018)
  if(hz&&hz===end)g.gain.setValueAtTime(amp,t+duration*.72)
  g.gain.exponentialRampToValueAtTime(.00001,t+duration)
  src.connect(g);g.connect(vehicle);events.add(src)
  src.onended=()=>{events.delete(src);src.disconnect();g.disconnect()}
  src.start(t);src.stop(t+duration+.01)
 }
 function doors(open,c){
  if(c.spec==='taxi'){
   if(open){pulse(0,.084,0,.096);pulse(.048,.143,185,.114,86)}
   else{pulse(.524,.133,184,.173,52);pulse(.563,.084,0,.087)}
   return
  }
  if(!open){pulse(0,.17,986,.075);pulse(.245,.17,986,.071)}
  pulse(0,.74,0,electricCoach(c.model)?.058:.16);pulse(.02,.22,189,.116,72)
  pulse(.591,.199,124,.161,48);pulse(.637,.095,0,.071)
 }
 let lastCar,opened,braked,flash,reverseAt=0,level=0
 function update(c,inside,{space='street',wet=0,walking=false,parked=false}={}){
  room.move(space,inside)
  set(vehicle.gain,walking||parked?0:1,.025)
  // Distant traffic / ventilation carries into the concourse on foot.
  // The parked engine and door cues must not follow a walking listener.
  const sheltered=inside&&!walking
  ambience(sheltered?.013:.026,space==='street'?408:space==='hall'?735:space==='tunnel'?235:313)
  rain(wet*(sheltered?.07:.106),sheltered?1420:2930)
  if(walking||parked){lastCar=null;reverseAt=0;return}
  const {speed,bus,roll,load,motor,combustion,rpm,sport,approach,regen}=driveSound(c)
  const idle=bus?.136:sport?.109:.062,working=inside?.81:1
  const firing=rpm/60*(bus||sport?3:2)
  engine((idle+.102*load)*working*combustion,firing)
  resonance((.036+.068*load)*combustion,firing*2.014)
  const byd=c.model==='BC12A04'
  inverter(motor*(.017+.072*clamp(speed/6)+.03*load),117+speed*(bus?(byd?22:19):14))
  approachTone(approach*(inside?.031:.066),(byd?336:292)+speed*27)
  regenerator(regen*.061,196+speed*(byd?34:37))
  cooling(bus?.256:.097,bus?493:367)
  tyres(.43*Math.sqrt(roll),195+516*roll)
  air(.093*roll*(inside?.45:1),940+456*roll)
  rub(c.brake?.132*clamp(speed/4)*(1-.58*regen):0,1280+speed*17)
  const motion=wiperState(c),stroke=motion?.power||0
  blade((inside?.081:.044)*stroke,472+stroke*470)
  link((inside?.016:.009)*stroke,97+stroke*85)
  // Each door has an independent target. A second opening is audible
  // even with the front door already open, as is a partial closure.
  const mask=bus?doorMask(c):Number(!!c.open)
  const moving=bus&&electricCoach(c.model)?Math.max(0,...(c.doorPanels||[c.door||0]).map(d=>4*d*(1-d))):0
  doorMotor(moving*.047,(byd?258:207)+78*moving)
  if(bus&&c.blink&&(!lastCar||flash!==c.flash)){
   pulse(0,.057,c.flash?870:613,.092,235);pulse(.012,.041,0,.072)
  }
  flash=c.flash
  if(c===lastCar){
   if((bus||c.spec==='taxi')&&mask!==opened)doors(!!(mask&~opened),c)
   if(bus&&!braked&&c.brake&&speed>.6)pulse(0,.457,0,.102*(1-.39*regen))
  }
  if(bus&&c.v<-.18){
   if(ctx.currentTime>=reverseAt){
    pulse(0,.292,915,.079);reverseAt=ctx.currentTime+.87
   }
  }else reverseAt=0
  lastCar=c;opened=mask;braked=c.brake
 }
 return {
  update,
  volume(value){
   if(level===value)return
   level=value;set(output.gain,value,value?.028:.008)
   if(!value){
    for(const src of events)src.stop()
    lastCar=null;reverseAt=0
   }
  },
  station(action){
   const notes=action==='go'?[523,784]:[830,622]
   notes.forEach((f,i)=>pulse(i*.16,.32,f,.125))
  },
  horn(bus){
   for(const f of bus?[252,316]:[395,493])pulse(0,.386,f,.188)
  }
 }
}

// Context creation and resume stay on the trusted input stack. Never advance
// the gain while the game is hidden, unfocused or behind a modal dialog.
export function drivingAudio(allowed,change,notice){
 let ctx,mix,busy=false,failed=false
 const running=()=>ctx?.state==='running'
 function blocked(){
  busy=false
  if(!failed)notice('声音未能启动，请点击扬声器重试')
  failed=true;change()
 }
 function unlock(){
  if(!allowed()||document.hidden||busy||running())return
  try{
   if(!ctx){
    const Context=window.AudioContext||window.webkitAudioContext
    const instance=new Context({latencyHint:'interactive'})
    try{mix=createVehicleMix(instance)}catch(error){instance.close().catch(()=>{});throw error}
    ctx=instance;ctx.onstatechange=change
   }
   busy=true
   ctx.resume().then(()=>{busy=false;failed=false;change()},blocked)
  }catch{blocked()}
 }
 const voice=announcements('en-SG',allowed)
 const hush=()=>{voice.cancel();mix?.volume(0)}
 const input=e=>{
  if(e.target.closest?.('#sound,#muteButton,#volume'))return
  if(e.isTrusted&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey)unlock()
 }
 for(const event of ['pointerdown','keydown','touchend','click'])window.addEventListener(event,input,{capture:true,passive:true})
 window.addEventListener('pagehide',e=>{
  hush()
  if(!e.persisted&&ctx)ctx.close().catch(()=>{})
 })
 return {
  running,unlock,hush,
  station(action,name,level){
   if(!allowed()||!level)return
   mix?.station(action)
   voice.say((action==='go'?'Next stop. ':'Now at ')+stationName(name),level)
  },
  horn:bus=>{if(allowed())mix?.horn(bus)},
  tick(car,inside,volume,scene){
   if(!running())return
   if(!allowed()||!volume){hush();return}
   mix.update(car,inside,scene);mix.volume(volume/100)
  }
 }
}
