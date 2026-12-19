import {media} from './resources.js?v=2.9.1'
export const pieces=[
 {file:'mist',title:'雾港',seconds:100,bar:2.5},
 {file:'tide',title:'潮痕',seconds:120,bar:3},
 {file:'surge',title:'破浪',seconds:115.2,bar:2.4}
]
// Only the current cut and its incoming replacement are decoded together.
// A short instrumental transition shares the same music ducking bus.
export class Score{
 constructor(ctx,out,cfg,notify=()=>{}){
  this.ctx=ctx;this.cfg=cfg;this.notify=notify
  this.fader=ctx.createGain();this.ducking=ctx.createGain()
  this.fader.gain.value=0
  this.fader.connect(this.ducking);this.ducking.connect(out)
  this.scene='lobby';this.index=-1;this.wanted=0;this.resume=[0,0,0];this.failed=new Set()
  this.update()
 }
 get title(){return pieces[this.index<0?this.wanted:this.index].title}
 next(){
  this.wanted=(this.wanted+1)%pieces.length;this.failed.clear()
  this.change()
 }
 async change(){
  if(this.loading||!this.gain||this.index===this.wanted||this.failed.has(this.wanted))return
  const id=this.wanted,track=pieces[id]
  this.loading=true
  try{
   const r=await fetch(media(track.file+'.mp3'))
   if(!r.ok)throw Error(track.file+' unavailable')
   const buffer=await this.ctx.decodeAudioData(await r.arrayBuffer())
   if(id!==this.wanted||!this.gain)return
   const node=this.ctx.createBufferSource(),bus=this.ctx.createGain()
   const now=this.ctx.currentTime,at=now+.04,fade=this.source?1.72:.42
   node.buffer=buffer;node.loop=true
   node.loopEnd=Math.min(buffer.duration,track.seconds)
   const start=this.resume[id]%node.loopEnd
   bus.gain.value=0;bus.gain.setValueAtTime(0,at);bus.gain.linearRampToValueAtTime(1,at+fade)
   node.connect(bus);bus.connect(this.fader)
   node.onended=()=>{node.disconnect();bus.disconnect()}
   node.start(at,start)
   if(this.source){
    const old=pieces[this.index],elapsed=Math.max(0,at-this.began)%this.source.loopEnd
    // Return on a phrase boundary, without resetting each life.
    this.resume[this.index]=elapsed>old.seconds-5?0:Math.floor((elapsed+old.bar)/(2*old.bar))*2*old.bar
    const a=this.channel.gain
    a.cancelScheduledValues(now);a.setTargetAtTime(0,now,fade*.28)
    this.source.stop(at+fade+.49)
   }
   this.source=node;this.channel=bus;this.index=id;this.began=at-start
   if(typeof this.ctx.startRendering!=='function'){
    clearTimeout(this.timer)
    const due=this.began+node.loopEnd-2.25
    const check=()=>{
     if(this.source!==node)return
     const remaining=due-this.ctx.currentTime
     if(remaining>.02||!this.gain){this.timer=setTimeout(check,Math.max(500,remaining*1000));return}
     this.resume[id]=0;this.next()
    }
    this.timer=setTimeout(check,Math.max(500,(due-at)*1000))
   }
   this.notify()
  }catch(e){
   console.warn('Music loading failed',e);this.failed.add(id)
   if(!this.source&&this.wanted===id)this.wanted=pieces.findIndex((_,i)=>!this.failed.has(i))
  }finally{
   this.loading=false
   if(this.wanted<0){this.wanted=0;return}
   if(this.wanted!==id)this.change()
  }
 }
 update(scene=this.scene){
  const changed=this.scene!==scene
  this.scene=scene
  if(changed){
   // No musical restart when spectating, respawning, pausing or browsing.
   if(scene==='charge')this.wanted=2
   else if(scene==='opening')this.wanted=1
   else if(scene==='field')this.wanted=0
   else if(scene==='end')this.wanted=this.index===1?0:1
  }
  const scale={lobby:.42,armory:.082,opening:.29,field:.146,charge:.227,deploy:.246,end:.415,pause:.08,hidden:0}[scene]??.13
  const gain=this.gain=this.cfg.mute||!this.cfg.volume?0:(this.cfg.music??60)*.01*scale
  if(gain>0)this.change()
  const a=this.fader.gain,now=this.ctx.currentTime
  a.cancelScheduledValues(now);a.setTargetAtTime(gain,now,!gain?.025:scene==='armory'?.05:.39)
 }
 duck(at,depth=.43,duration=.21){
  const a=this.ducking.gain
  a.cancelScheduledValues(at)
  a.setTargetAtTime(depth,at,.009);a.setTargetAtTime(1,at+duration,.25)
 }
}
export function scoreScene(r){
 if(r.p.hp<=0)return 'deploy'
 if(r.time<12)return 'opening'
 if(r.format)return r.sent||r.left<35||r.scores.some(v=>v>=r.rules.cap-1)?'charge':'field'
 if(r.time-r.phaseTime<8||r.phase===r.zones.length-1||r.left<55||r.tickets<=18)return 'charge'
 return 'field'
}
