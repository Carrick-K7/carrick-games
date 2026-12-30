import {media} from './resources.js?v=2.22.43'
import {cancelWelcome,streamMusic} from './stream.js?v=2.22.43'
// Each join starts on a full frame about half a second before the lead ends.
// These 44.1 kHz masters have 1,105 samples of encoder/decoder delay.
export const pieces=[
 {file:'mist',title:'雾港',seconds:100,bar:2.5,lead:10,cue:10,join:{byte:190769,at:418223/44100}},
 {file:'tide',title:'潮痕',seconds:120,bar:3,lead:12,cue:9,join:{byte:230479,at:505775/44100}},
 {file:'surge',title:'破浪',seconds:115.2,bar:2.4,lead:12,cue:12,join:{byte:230475,at:505775/44100}}
]
// Offline renders keep using the uncut masters.
async function master(ctx,track,signal){
 const res=await fetch(media(track.file+'.mp3'),{signal})
 if(!res.ok)throw Error('Music unavailable')
 const buffer=await ctx.decodeAudioData(await res.arrayBuffer())
 const node=ctx.createBufferSource()
 node.buffer=buffer;node.loopEnd=Math.min(buffer.duration,track.seconds)
 return {node}
}
const cues={
 lobby:{level:.42},opening:{level:.26,id:1,seconds:9},
 charge:{level:.21,id:2,seconds:12},end:{level:.36,id:1,seconds:8}
}
export class Score{
 constructor(ctx,out,cfg,notify=()=>{},scene='lobby'){
  this.ctx=ctx;this.cfg=cfg;this.notify=notify
  this.fader=ctx.createGain();this.ducking=ctx.createGain()
  this.fader.gain.value=0
  this.fader.connect(this.ducking);this.ducking.connect(out)
  this.index=-1;this.wanted=this.lobby=0;this.resume=[0,0,0]
  this.failed=new Set();this.completed=new Set()
  this.update(scene)
 }
 get title(){return pieces[this.index<0?this.wanted:this.index].title}
 get playing(){
  return !!this.source&&this.ctx.state==='running'&&!!this.gain&&
   !this.stream?.waiting
 }
 next(){
  this.wanted=this.lobby=(this.wanted+1)%pieces.length;this.play()
 }
 play(){
  this.requested=true
  this.completed.delete('lobby')
  this.failed.clear()
  this.update('lobby')
 }
 retry(){
  this.failed.clear();this.change()
 }
 fail(id,e){
  console.warn('Music loading failed',e)
  this.failed.add(id)
  if(this.source&&!this.loading){
   // A failed manual skip leaves the current song available for another try.
   this.wanted=this.lobby=this.index
  }else if(!this.loading){
   const next=pieces.findIndex((_,i)=>!this.failed.has(i))
   this.wanted=Math.max(0,next)
   if(next>=0)this.change()
  }
  this.notify()
 }
 async change(){
  const id=this.wanted,track=pieces[id]
  // Automatic playback is a phrase, never a long download. The song controls
  // can still request any entire piece. Offline mix tools use the masters.
  const live=!!this.ctx.createBuffer&&!this.ctx.startRendering
  const short=live&&(this.scene!=='lobby'||!this.requested)
  if(this.loading){
   if(this.loading.id===id&&this.loading.short===short&&this.gain)return
   this.loading.ctrl.abort();this.loading=null
  }
  if(!this.gain||this.index===id||this.failed.has(id))return
  const ctrl=new AbortController(),start=short?0:this.resume[id]
  this.loading={id,ctrl,short}
  const timeout=live?null:setTimeout(()=>ctrl.abort(),45000)
  try{
   const leadStart=pieces.slice(0,id).reduce((s,p)=>s+p.lead+.1,0)
   const candidate=await (live?streamMusic(this.ctx,ctrl,track,start,short,leadStart,(stream,error)=>{
    if(this.stream!==stream)return
    this.fadeOut(.06)
    this.fail(id,error)
   }):master(this.ctx,track,ctrl.signal))
   if(this.loading?.ctrl!==ctrl||ctrl.signal.aborted){
    candidate.node.disconnect()
    if(this.loading?.ctrl===ctrl)throw Error('Music loading timed out')
    return
   }
   this.transition(candidate,id,start)
   this.short=short
   this.loading=null
   this.notify()
  }catch(e){
   if(this.loading?.ctrl!==ctrl)return
   this.loading=null
   this.fail(id,e)
  }finally{clearTimeout(timeout)}
 }
 transition(candidate,id,start){
  const {node}=candidate,stream=candidate.start?candidate:null
  const bus=this.ctx.createGain()
  const now=this.ctx.currentTime,at=now+.02,fade=this.source?.38:.12
  bus.gain.value=0;bus.gain.setValueAtTime(0,at);bus.gain.linearRampToValueAtTime(1,at+fade)
  node.connect(bus);bus.connect(this.fader)
  if(!stream)node.start(at,start)
  this.fadeOut(fade)
  this.source=node;this.stream=stream;this.channel=bus;this.index=id;this.began=at-start
  const dispose=()=>{node.disconnect();bus.disconnect()}
  this.stop=delay=>{
   if(stream){stream.stop(delay);setTimeout(dispose,delay*1000)}
   else{node.onended=dispose;node.stop(this.ctx.currentTime+delay)}
  }
  const finish=()=>{
   if(this.source!==node)return
   // The outgoing song may end while its replacement is still buffering.
   if(this.loading){this.fadeOut(0);this.notify();return}
   this.completed.add(this.scene)
   this.update();this.notify()
  }
  if(stream)stream.start(at,finish,()=>this.notify())
  else node.onended=finish
  const duration=cues[this.scene].seconds
  if(duration&&!this.ctx.startRendering)this.timer=setTimeout(finish,duration*1000)
 }
 fadeOut(seconds){
  if(!this.source)return
  clearTimeout(this.timer)
  const now=this.ctx.currentTime,old=pieces[this.index]
  const t=this.stream?.position??Math.max(0,now-this.began)
  // Resume at a phrase boundary when a player switches back to a piece.
  if(!this.short)this.resume[this.index]=t>old.seconds-5?0:Math.round(t/(2*old.bar))*2*old.bar
  const a=this.channel.gain
  a.cancelScheduledValues(now);a.setTargetAtTime(0,now,Math.max(.005,seconds*.22))
  this.stop(seconds)
  this.source=this.stream=this.channel=this.stop=null;this.index=-1
 }
 update(scene=this.scene){
  const changed=this.scene!==scene,cue=cues[scene]
  if(changed){
   // Pausing or redeploying must not restart a one-shot combat cue.
   if(this.source&&(cues[this.scene]?.seconds||this.short))this.completed.add(this.scene)
   if(scene==='loading'){
    this.completed.clear()
    this.requested=false
    cancelWelcome()
   }
   if(this.source&&cue)this.fadeOut(.35)
   this.scene=scene
   this.wanted=cue?.id??this.lobby
  }
  const scale=this.completed.has(scene)?0:cue?.level??0
  const gain=this.cfg.mute||!this.cfg.volume?0:(this.cfg.music??60)*.01*scale
  if(gain&&!this.gain)this.failed.clear()
  this.gain=gain
  this.change()
  const a=this.fader.gain,now=this.ctx.currentTime
  const fade=scene==='hidden'||this.cfg.mute||this.cfg.music===0?.02:.14
  if(!gain)this.fadeOut(fade*5)
  a.cancelScheduledValues(now);a.setTargetAtTime(gain,now,gain?.09:fade)
  if(changed)this.notify()
 }
 duck(at,depth=.43,duration=.21){
  const a=this.ducking.gain
  a.cancelScheduledValues(at)
  a.setTargetAtTime(depth,at,.009);a.setTargetAtTime(1,at+duration,.25)
 }
}
export function scoreScene(r){
 if(r.p.hp<=0||r.pauseLeft)return 'deploy'
 if(r.time<12)return 'opening'
 if(r.format)return r.sent||r.left<35||r.scores.some(v=>v>=r.rules.cap-1)?'charge':'field'
 if(r.time-r.phaseTime<8||r.phase===r.zones.length-1||r.left<55||r.tickets<=18)return 'charge'
 return 'field'
}
