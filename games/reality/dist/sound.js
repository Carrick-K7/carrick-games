import {lines} from './voice.js'
// Real-time mix. Only audio parameters change each frame. All sources are local.
const TAU=2*Math.PI, {sin,cos,min,max,abs,exp,sqrt}=Math
const bound=(x,l=0,h=1)=>max(l,min(h,x))
const approach=(p,v,t,tau=.06)=>p.setTargetAtTime(v,t,tau)
function gain(ctx,dest,value=1){
 const g=ctx.createGain();g.gain.value=value;g.connect(dest);return g
}
function pan(ctx,dest,value=0){
 const p=ctx.createStereoPanner();p.pan.value=value;p.connect(dest);return p
}
function lowpass(ctx,dest,hz){
 const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=hz;f.Q.value=-3;f.connect(dest);return f
}
// Cross-faded, band-limited noise. Generate once, then share the PCM between voices.
function bank(ctx){
 let state=719
 const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/2147483648)-1
 const sr=22050
 function band(lo,hi){
  let l=0,h=0,out=0
  const a=1-exp(-TAU*lo/sr),b=1-exp(-TAU*hi/sr)
  return ()=>{let v=rnd();l+=(v-l)*a;h+=(v-h)*b;out+=(h-l-out)*b;return out}
 }
 function buffer(seconds,sample,continuous=false){
  const n=Math.ceil(sr*seconds),fade=continuous?1900:0
  const buf=ctx.createBuffer(1,n,sr),p=buf.getChannelData(0)
  let peak=0,rms=0
  for(let i=0;i<n+fade;i++){
   const f=sample(i/sr)
   if(i>=n){let u=(i-n)/fade;p[i-n]=f*cos(u*1.5708)+p[i-n]*sin(u*1.5708)}
   else p[i]=f
  }
  for(let i=0;i<n;i++){const v=p[i];rms+=v*v;peak=max(peak,abs(v))}
  let norm=continuous?min(.2/sqrt(rms/n),.98/peak):.98/peak
  for(let i=0;i<n;i++)p[i]*=norm
  return buf
 }
 const wash=(l,h,n,slow,fast)=>{
  let low=band(l,h),upper=band(h,h*2.6),i=0,env=1
  return buffer(n,t=>{
   if((i++&31)===0)env=1+.091*sin(slow*t)+.052*sin(fast*t+.57*sin(t*1.25))
   return (low()+.085*upper())*env
  },true)
 }
 // Short contacts combine resonant metal, damped plastic and a fine high-frequency attack.
 const impact=(hz,body,click,timing)=>{
  let low=band(48,hz*2.2),mid=band(330,1550),tip=band(2300,6900)
  return buffer(body*7+.15,t=>{
   const q=t-timing,after=q>0?exp(-q/(body*.48)):0
   const env=exp(-t/body),snap=exp(-t/.007)+after
   return (1-exp(-t/.001))*(env*(3*low()+.22*sin(TAU*hz*t+.43*sin(t*99))+.13*sin(TAU*hz*1.61*t))+
    (1.22*mid()+click*tip())*snap+after*1.4*low())
  })
 }
 const shoe=(k)=>{
  const lo=band(62,213),mid=band(290,1180),high=band(1200,5940)
  return buffer(.38,t=>{
   let s=t-.067-.007*k
   const toe=s>0?exp(-s/.043)*(1-exp(-s/.008)):0
   const thump=(1-exp(-t/.002))*exp(-t/.036)+toe*.59
   return (3.8*lo()+.72*mid()+.16*sin(TAU*t*(139-t*215)))*thump+
      (1.27*mid()+.47*high())*(exp(-t/.009)+toe*.8)+.16*high()*exp(-((t-.116)**2)/.0024)*(1+.72*rnd())
  })
 }
 return {
  rumble:wash(39,167,4.81,2.13,17.27), tread:wash(178,790,3.97,5.27,28.5),
  air:wash(408,2360,5.23,1.5,4.57), blocks:wash(92,505,6.13,.75,3.64),
  fan:wash(142,1180,4.42,1.94,5.3), slide:wash(1100,3700,2.27,15,44),
  step:[shoe(0),shoe(1),shoe(2),shoe(3)],door:impact(79,.061,.49,.028),
  latch:impact(413,.011,1.1,.029),strike:impact(111,.087,1.33,.047),
  click:[impact(806,.008,1.11,.009),impact(1100,.009,1.04,.007)]
 }
}
// Custom harmonics keep the clean motor orders separate from the V6 firing pulses.
function oscillator(c,bus,partials,hz=100){
 const node=c.createOscillator(),vol=gain(c,bus,0)
 node.setPeriodicWave(c.createPeriodicWave(new Float32Array(partials.length+1),Float32Array.from([0,...partials])))
 node.frequency.value=hz;node.connect(vol);node.start()
 return (amp,pitch,time,attack=.04,glide=.062)=>{
  approach(vol.gain,amp,time,attack);approach(node.frequency,pitch,time,glide)
 }
}
function loop(c,bus,buffer,offset=0){
 const node=c.createBufferSource(),vol=gain(c,bus,0)
 node.buffer=buffer;node.loop=true;node.connect(vol);node.start(0,offset*buffer.duration)
 return (amp,rate,t,tau=.085)=>{
  approach(vol.gain,amp,t,tau);approach(node.playbackRate,rate,t,.084)
 }
}
let prepared
export function prepareAudio(){
 if(typeof AudioBuffer!=='function'||prepared)return
 try{prepared=bank({createBuffer:(numberOfChannels,length,sampleRate)=>new AudioBuffer({numberOfChannels,length,sampleRate})})}catch{}
}
export function createMix(c){
 const data=prepared||bank(c)
 const master=gain(c,c.destination,0),limit=c.createDynamicsCompressor()
 limit.threshold.value=-10;limit.knee.value=8;limit.ratio.value=9;limit.attack.value=.003;limit.release.value=.16;limit.connect(master)
 const dry=gain(c,limit),cab=gain(c,dry),world=gain(c,dry),outside=lowpass(c,world,1700)
 // Two non-commensurate damped echoes, fed only while under a tunnel roof.
 const send=c.createGain();send.gain.value=0;dry.connect(send)
 for(let s of [-1,1]){
  const out=pan(c,limit,s*.72),delay=c.createDelay(.3)
  delay.delayTime.value=s<0?.0783:.1179;send.connect(delay)
  const damp=lowpass(c,out,s<0?2290:1830)
  delay.connect(damp);damp.connect(gain(c,delay,.42))
 }
 const play=(buf,amount,rate,side,t,dest=dry)=>{
  let n=c.createBufferSource(),p=pan(c,dest,side),a=gain(c,p,amount)
  n.buffer=buf;n.playbackRate.value=rate;n.connect(a)
  n.onended=()=>{n.disconnect();a.disconnect();p.disconnect()}
  n.start(t)
 }
 function chime(f,t,v,dur,side=0,bend=1){
  let o=c.createOscillator(),p=pan(c,dry,side),a=gain(c,p,0)
  o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*bend,t+dur*.5)
  a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(v,t+.012)
  a.gain.exponentialRampToValueAtTime(.00002,t+dur)
  o.connect(a);o.start(t);o.stop(t+dur+.01)
  o.onended=()=>{o.disconnect();a.disconnect();p.disconnect()}
 }
 const swells=[-1,1].map(s=>{
  let space=pan(c,outside,.8*s),rubber=pan(c,dry,.52*s)
  return {s,bed:loop(c,space,data.blocks,s<0?.175:.657),hiss:loop(c,space,data.air,s<0?.89:.32),
   roll:loop(c,rubber,data.rumble,s<0?.377:.618),tire:loop(c,rubber,data.tread,s<0?.623:.22),
   wind:loop(c,rubber,data.air,s<0?.481:.073)}
 })
 const moving=Array.from({length:4},(_,i)=>{
  const p=pan(c,outside)
  return {p,q:null,air:loop(c,p,data.air,.157*i),roll:loop(c,p,data.rumble,.11+.19*i),
    rev:oscillator(c,p,[.7,.33,.27,.16,.06,.03])}
 })
 const ventilation=loop(c,cab,data.fan,.32),scrub=loop(c,dry,data.slide)
 const grit=loop(c,dry,data.tread,.251),chassis=loop(c,dry,data.rumble,.41)
 const rasp=loop(c,dry,data.tread,.817),drive=loop(c,dry,data.rumble,.13)
 const ev1=oscillator(c,dry,[1,.17,.07,.022]),ev2=oscillator(c,dry,[1,.063,.033])
 const induction=oscillator(c,dry,[1,.48,.06,.18,.036,.08])
 const v6=oscillator(c,dry,[.15,.18,1,.093,.09,.56,.085,.047,.32,.097,.038,.211,.08,.06,.085,.026,.018,.042])
 const skid=oscillator(c,dry,[1,.31,.12,.044]),brake=loop(c,dry,data.fan,.077)
 const honkers=[-1,1].map(s=>oscillator(c,pan(c,dry,s*.18),[.55,1,.55,.4,.32,.16,.084,.064,.035,.017,.01]))
 let hornOn=false,lastHorn=-1
 const horn=(on,id,inside,t=c.currentTime)=>{
  if(hornOn===on)return
  hornOn=on
  if(on)lastHorn=t
  const f=[[389,485],[411,517],[374,467],[402,507],[392,493]][id]
  for(let j=0;j<2;j++){
   if(on)honkers[j](0,f[j]*.96,t,.002,.0025)
   honkers[j](on?(inside?.182:.238):0,f[j],on?t+.012+j*.008:max(t,lastHorn+.098),on?.011:.028,.022)
  }
  if(on)play(data.latch,.095,.59,0,t)
 }
 const ready=(id,t=c.currentTime)=>{
  if(id!==3&&announcing)announcing.stop()
  const notes=[[554.37,830.61],[783.99,1046.5],[493.88,659.25,987.77],[659.25,880,739.99],[392,493.88,587.33,783.99]][id]
  notes.forEach((v,i)=>{
   chime(v,t+.128*i,.089/(1+i*.17),.89,(i-1)*.18)
   chime(v*2.002,t+.128*i,.017,.49,.14)
  })
 }
 const door=(inside,t=c.currentTime)=>{
  play(data.latch,.29,inside?.92:1.17,-.52,t)
  play(data.door,inside?.84:.65,inside?.91:1.08,-.44,t+.132)
  play(data.click[0],.17,.81,-.4,t+.17)
 }
 const impact=(v,t=c.currentTime)=>play(data.strike,min(.95,.16+v*.043),.85+.25*Math.random(),0,t)
 const volume=(value,t=c.currentTime)=>approach(master.gain,value,t,value?.027:.009)
 let next=2.69,blink=0,foot=0,side=1,prior=0,rev=false,joint=0,gear=0,shiftEnd=-1
 const local=[]
 function passing(p,yaw,v,traffic,t){
  local.length=0
  const s=sin(yaw),k=cos(yaw),vx=v*sin(p.h),vz=-v*cos(p.h)
  for(const q of traffic){
   if(q.hidden)continue
   const x=q.x-p.x,z=q.z-p.z
   if(abs(x)>80||abs(z)>80)continue
   const y=(q.elev||0)-(p.elev||0),d2=x*x+z*z+2*y*y
   if(d2<6400&&abs(y)<4.1)local.push({q,x,z,d:sqrt(d2+7)})
  }
  local.sort((a,b)=>a.d-b.d);if(local.length>4)local.length=4
  // A passing car keeps the same voice even as cars exchange order by distance.
  for(let voice of moving)if(!local.some(a=>a.q===voice.q))voice.q=null
  for(let a of local){
   const {q,x,z,d}=a,voice=moving.find(b=>b.q===q)||moving.find(b=>!b.q)
   voice.q=q
   const bus=q.half>4,r=bound(q.v/11),fall=(1-d/81)**2/(1+d*.13)
   const level=(bus?1.4:1)*fall,rate=bound(343/(343+((q.sn*q.v-vx)*x+(-q.cs*q.v-vz)*z)/d),.78,1.25)
   approach(voice.p.pan,bound((x*k+z*s)/d,-.96,.96),t,.049)
   voice.air(.222*level*r,(.68+.43*r)*rate,t);voice.roll((.073+.34*r)*level,(bus?.81:1)*rate,t)
   voice.rev(.068*level*(.27+.73*r),(bus?62:94)*(1+.84*r)*rate,t)
  }
  for(let a of moving)if(!a.q){a.air(0,1,t);a.roll(0,1,t);a.rev(0,95,t)}
 }
 function update({car,p,driveMode,view,yaw,throttle,handbrake,running,onRoad,traffic,mode},t=c.currentTime){
  const id=car.model,v=driveMode?abs(car.v):0,inside=driveMode&&view===1,above=view===2
  const tunnel=bound((-(p.elev||0)-1.15)/3.1),cruise=bound(v/29),move=bound(v/3)
  const power=driveMode&&!car.brake&&!car.stopped&&throttle*car.v>0?1:0
  const regen=car.brake||!power,load=power*(.38+.62*move)
  const stop=driveMode&&car.brake&&v>0, speed=sqrt(cruise)
  const quiet=inside?[.81,1,.77,1.12,.57][id]:above?.51:1.19
  approach(world.gain,p.shop!=null?.046:inside?[.41,.48,.37,.62,.32][id]:above?.55:1,t,.12)
  approach(outside.frequency,inside?[1320,1770,1170,2210,940][id]:above?3500:10800,t,.117)
  approach(cab.gain,inside?1:above?.16:.36,t,.09)
  approach(send.gain,tunnel*(inside?.235:.36),t,.132)
  ventilation(p.shop!=null?.064:inside?(car.bus?.113:.063):0,car.bus?.77:1,t)
  for(let o of swells){
   const a=o.s,muted=(1-.78*tunnel)*(mode===2?.71:1)
   o.bed(.118*muted,.9+a*.087,t,.28);o.hiss(.037*muted,.71+.039*a,t,.18)
   o.roll((.25+.041*sin(car.travel*.59+1.7*a))*speed*quiet,.731+.6*cruise+.055*a,t)
   o.tire(.152*speed*quiet*(inside?.72:1.28),.66+.59*cruise+.03*a,t)
   o.wind(.142*cruise**1.67*quiet*(inside?.77:1.19),.64+.5*cruise+.045*a,t)
  }
  passing(p,yaw,driveMode?car.v:0,traffic,t)
  // Speed-dependent electric harmonics, including the quieter overrun tone.
  const tesla=id===1,limo=id===4,hybrid=id===2||limo,ev=limo?0:hybrid?.35:1
  const whine=car.bus?61+v*19.15:(tesla?61:id===3?74:48)+v*(tesla?15.75:id===3?13.2:11.3),effort=move*quiet*ev
  const output=effort*(car.bus?1.52:1)*(1-cruise*.64)*(.016+.050*load)
  ev1(output,whine,t);ev2(output*(tesla?.49:.22),whine*(tesla?1.51:2.01)+4.5,t)
  induction(effort*(regen?.036:.022)*(1-cruise*.7),whine*.502+23,t)
  drive((.078*move+.076*load)*quiet*(limo?.2:1),.63+v*.037,t)
  // LS hybrid: electric crawl, then load and speed govern the engine and gear transitions.
  const up=[9,17,24,31],down=[6,13.5,21,27]
  if(v<.2||!hybrid)gear=0
  else if(gear<4&&v>up[gear]){gear++;shiftEnd=t+.14}
  else if(gear&&v<down[gear-1])gear--
  const rpm=limo?(car.rpm||660):(835+v*[256,170,124,98,78][gear]+835*load)*(1+.005*sin(32*t)+.009*sin(13*t))
  const petrol=limo?quiet*(t<shiftEnd?.66:1):hybrid?bound((v-1.6)/4)*quiet*(t<shiftEnd?.54:1):0
  v6((.059+.142*load)*petrol,rpm/(limo?30:60),t,.087,.108)
  rasp((.029+.082*load)*petrol,.4+rpm/5800,t)
  const rough=car.rough||0,bump=(car.buzz||0)*move
  grit((.081*rough+.19*rough*speed+1.83*bump)*move*quiet,.51+.55*cruise+.09*sin(car.travel*.67),t,.046)
  chassis((.137*rough*move+4.6*bump)*quiet,.52+.26*speed+1.4*bump,t,.027)
  const slip=bound((car.slip||0)*.77+(abs(car.steer)*v-11)/13+(handbrake?move*.93:0)+(stop&&v>14?.16:0))
  scrub(.137*slip*quiet,.84+.35*slip,t,.039)
  skid(.059*slip*quiet,759+38*sin(t*35)+86*slip+23*sin(t*84),t,.034,.023)
  brake(stop?quiet*(.051+.089*speed):0,1.48+speed*.39,t,.048)
  if(stop&&prior>1.12&&v<=1.12)play(data.door,.21,1.44,.04,t)
  prior=v
  let reverse=driveMode&&car.v<-.22
  if(reverse&&!rev){chime(684,t,inside?.089:.042,.47);chime(554,t+.132,inside?.063:.029,.57)}
  rev=reverse
  const b=driveMode&&car.blink?(car.flash?1:-1)*car.blink:0
  if(b&&b!==blink)play(data.click[+car.flash],inside?.47:.22,[.89,1.19,1.01,.96,.78][id],car.blink*.31,t)
  blink=b
  if(driveMode&&car.deck>1.2&&v>3){
   const section=Math.floor(car.travel/26)
   if(section!==joint&&joint!==null){
    play(data.door,.105*speed,1.52,-.17,t)
    play(data.door,.086*speed,1.43,.17,t+min(.45,3/v))
   }
   joint=section
  }else joint=null
  if(!driveMode&&p.step!==foot){
   if(Math.floor((p.step+.83)/Math.PI)!==Math.floor((foot+.83)/Math.PI)&&p.step>foot){
    side=-side
    const pavement=onRoad?1:(p.elev>1?1.14:.93)
    play(data.step[(Math.random()*4)|0],(running?.71:.53)*(above?.49:1),pavement*(.93+Math.random()*.13)*(running?1.075:1),.245*side,t)
   }
   foot=p.step
  }
  if(t>next){
   if(tunnel<.17&&!above&&mode!==2&&v<5){
    const field=.83*sin(t*17),pitch=1920+450*cos(t)
    for(let i=0;i<3;i++)chime(pitch*(1+.14*sin(5*i)),t+i*.142,inside?.002:.012,.246,field,i===1?.81:1.31)
   }
   next=t+7.2+Math.random()*9
  }
 }
 const spoken=[]
 let announcing
 function playVoice(which,t){
  if(announcing)announcing.stop(t)
  if(!spoken[which]){
   const raw=atob(lines[which]),buf=c.createBuffer(1,raw.length,16000),samples=buf.getChannelData(0)
   for(let i=0;i<raw.length;i++){
    const n=255-raw.charCodeAt(i),v=(((n&15)*8+132)<<((n>>4)&7))-132
    samples[i]=(n&128?-v:v)/32768
   }
   spoken[which]=buf
  }
  const source=c.createBufferSource(),speaker=pan(c,cab,.29),amp=gain(c,speaker,.91)
  source.buffer=spoken[which];source.connect(amp)
  source.onended=()=>{if(announcing===source)announcing=null;source.disconnect();speaker.disconnect();amp.disconnect()}
  source.start(t);announcing=source
 }
 function taxi(action,t=c.currentTime){
  if(action===3){play(data.latch,.48,.92,.57,t);play(data.click[1],.44,.65,.65,t+.057);return}
  if(action===4){play(data.door,.84,.93,.55,t);play(data.latch,.28,1.12,.67,t+.074);return}
  if(action>=5){play(data.step[action-5],.36,1.03,.52,t);return}
  play(data.click[1],.47,.84,.4,t)
  if(action===2){chime(1318.51,t,.073,.26,.23);return}
  playVoice(action,t+.355)
  const tones=action?[1174.66,880,587.33]:[880,1174.66]
  tones.forEach((f,i)=>chime(f,t+.17+i*.092,.088,.27,.28))
 }
 function bus(action,t=c.currentTime){
  if(action==='open'||action==='shut'){
   const open=action==='open'
   let air=c.createBufferSource(),p=pan(c,dry,.47),a=gain(c,p,0)
   air.buffer=data.air;air.playbackRate.value=open?1.31:1.82;air.connect(a)
   a.gain.setValueAtTime(.001,t);a.gain.exponentialRampToValueAtTime(.48,t+.043);a.gain.exponentialRampToValueAtTime(.002,t+.74)
   air.start(t,.39,.83);air.onended=()=>{air.disconnect();a.disconnect();p.disconnect()}
   play(data.latch,.49,.57,.72,t)
   if(!open)for(let i=0;i<2;i++)chime(1185,t+i*.27,.047,.25,.46)
   play(data.door,open?.36:.58,open?.81:.74,.5,t+.78)
   play(data.latch,.38,.79,.66,t+.87)
  }else if(action==='stop'||action==='go'){
   const pair=action==='stop'?[830,622]:[523,784]
   pair.forEach((f,i)=>chime(f,t+i*.14,.063,.54,-.03))
  }else if(action==='cart')chime(1244,t,.039,.17,.04)
  else [659,988,831].forEach((f,i)=>chime(f,t+i*.13,.042,.57,.12))
 }
 return {update,ready,volume,horn,impact,door,taxi,bus}
}

// Activation is synchronous with genuine input. A muted preference stays muted across visits.
export function setupSound({button,range,amount,car,inside,notice}){
 let ctx,mix,level=76,muted=false,busy=false,paused=false,background=false,failed=false,primed=false
 try{
  const prev=JSON.parse(localStorage.getItem('bantian.mix1')||'{}')
  if(prev.level>0&&prev.level<=100)level=+prev.level
  muted=prev.muted===true
 }catch{}
 let reading=null
 function silence(){if(reading){window.speechSynthesis?.cancel();reading=null}}
 function station(action,name){
  if(!allowed()||!mix)return
  mix.bus(action)
  if(!name||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return
  // Keep all announcements on the device. The chime and stop displays work without a voice.
  const voice=window.speechSynthesis.getVoices().find(v=>v.localService&&/^zh[-_]CN/i.test(v.lang))
  if(!voice)return
  silence()
  const u=reading=new SpeechSynthesisUtterance(action==='go'?'下一站，'+name:name+'，到了。')
  u.voice=voice;u.lang='zh-CN';u.rate=1.05;u.volume=.68*level/100
  u.onend=()=>{if(reading===u)reading=null}
  setTimeout(()=>{if(reading===u&&allowed())window.speechSynthesis.speak(u)},470)
 }
 const allowed=()=>!muted&&!paused&&!background&&!document.hidden
 function sync(){
  if(!allowed())silence()
  const live=!muted&&!!ctx&&ctx.state==='running'
  const label=live?'静音':'开启声音'
  button.title=label+' (N) · 音量 (− / +)'
  button.setAttribute('aria-label',label);button.setAttribute('aria-pressed',String(live))
  button.querySelector('use').setAttribute('href',live?'#i-audio':'#i-mute')
  range.value=muted?0:level;amount.textContent=range.value+'%'
  if(mix)mix.volume(allowed()?level/100:0)
 }
 function save(){
  try{localStorage.setItem('bantian.mix1',JSON.stringify({level,muted}))}catch{}
  sync()
 }
 function blocked(){
  busy=false
  if(!failed){failed=true;notice('音频未启动，请点击右上角扬声器重试')}
  sync()
 }
 function awaken(){
  if(muted||document.hidden)return
  if(ctx?.state==='running'){if(!primed&&allowed()){mix.ready(car.model);primed=true}return}
  try{
   if(!ctx){
    const Context=window.AudioContext||window.webkitAudioContext
    const instance=new Context({latencyHint:'interactive'})
    try{mix=createMix(instance)}catch(e){instance.close().catch(()=>{});throw e}
    ctx=instance;ctx.onstatechange=sync
   }
   if(busy)return
   busy=true
   ctx.resume().then(()=>{
    busy=false;failed=false;sync()
    if(!primed&&allowed()){primed=true;mix.ready(car.model)}
   }).catch(blocked)
  }catch{blocked()}
 }
 function toggle(){
  if(!ctx||ctx.state!=='running'||muted){
   muted=false;primed=false;awaken()
  }else muted=true
  save()
 }
 function adjust(value){
  value=bound(value,0,100)
  muted=value===0
  if(!muted){level=value;awaken()}
  save()
 }
 button.onclick=()=>{toggle();button.blur()}
 range.oninput=()=>adjust(+range.value)
 range.onchange=()=>{if(!muted&&mix&&!paused)mix.ready(car.model)}
 range.onpointerup=()=>range.blur()
 function unlock(e){
  if(e.target===range||button.contains(e.target)||e.ctrlKey||e.metaKey||e.altKey||e.code==='KeyN'||e.repeat)return
  if(background&&document.hasFocus())focus(true)
  if(!primed||ctx?.state!=='running')awaken()
 }
 window.addEventListener('keydown',unlock,true)
 window.addEventListener('pointerdown',unlock,true)
 window.addEventListener('touchend',unlock,{capture:true,passive:true})
 window.addEventListener('click',unlock,true)
 const horn=on=>{if(!on||allowed())mix?.horn(on,car.model,inside())}
 const focus=active=>{
  background=!active
  if(!active)horn(false)
  sync()
  if(ctx&&active&&!muted&&ctx.state!=='running')awaken()
 }
 window.addEventListener('focus',()=>focus(true))
 window.addEventListener('blur',()=>focus(false))
 window.addEventListener('pagehide',()=>focus(false))
 window.addEventListener('pageshow',()=>focus(true))
 document.addEventListener('visibilitychange',()=>focus(!document.hidden))
 sync()
 return {
  toggle,horn,adjust:delta=>{adjust((muted?0:level)+delta);notice('音量  '+(muted?0:level)+'%')},
  pause:on=>{paused=on;if(on)horn(false);sync()},
  door:seated=>{horn(false);if(allowed())mix?.door(seated)},
  bus:station,silence,
  taxi:action=>{if(allowed())mix?.taxi(action)},
  impact:v=>{if(allowed())mix?.impact(v)},
  change:()=>{horn(false);if(allowed())mix?.ready(car.model)},
  update:v=>{if(ctx?.state==='running'&&allowed())mix.update(v)}
 }
}
