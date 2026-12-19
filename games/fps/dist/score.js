import {media} from './resources.js?v=2.10.3'
export const pieces=[
 {file:'mist',title:'雾港',seconds:100,bar:2.5},
 {file:'tide',title:'潮痕',seconds:120,bar:3},
 {file:'surge',title:'破浪',seconds:115.2,bar:2.4}
]
// Warm only the short welcome phrase while the native module graph arrives.
// Web Audio and audible playback still require a player gesture.
let welcome
export function warmWelcome(){
 if(document.hidden||navigator.connection?.saveData||location.hash)return
 try{
  const cfg=JSON.parse(localStorage.getItem('breakwater-settings-v1')||'{}')
  if(cfg.mute||cfg.volume===0||cfg.music===0)return
 }catch{}
 const ctrl=new AbortController()
 const timer=setTimeout(()=>ctrl.abort(),45000)
 welcome={ctrl,bytes:fetch(media('mist-cue.mp3'),{signal:ctrl.signal})
  .then(r=>r.ok?r.arrayBuffer():null).catch(()=>null).finally(()=>clearTimeout(timer))}
}
async function cueBytes(url,signal){
 const warm=welcome
 welcome=null
 if(warm){
  const stop=()=>warm.ctrl.abort()
  if(url===media('mist-cue.mp3')){
   signal.addEventListener('abort',stop,{once:true})
   const bytes=await warm.bytes
   signal.removeEventListener('abort',stop)
   if(bytes)return bytes
  }else stop()
 }
 signal.throwIfAborted()
 const response=await fetch(url,{signal,priority:'high'})
 if(!response.ok)throw Error('Music unavailable')
 return response.arrayBuffer()
}
// Stream browser music through the same gain and ducking chain as the offline mix.
// Discard an obsolete request immediately, even while its first bytes are pending.
async function openTrack(ctx,track,offset,signal,short){
 const url=media(track.file+(short?'-cue':'')+'.mp3')
 if(!short&&ctx.createMediaElementSource&&typeof Audio!=='undefined'){
  const audio=new Audio()
  const node=ctx.createMediaElementSource(audio)
  const release=()=>{
   audio.onplaying=audio.onwaiting=audio.onpause=audio.onerror=audio.onended=null
   audio.pause();audio.removeAttribute('src');audio.load();node.disconnect()
  }
  signal.addEventListener('abort',release,{once:true})
  audio.src=url
  if(offset)audio.currentTime=offset
  try{
   await audio.play()
   return {node,audio,release}
  }catch(e){
   if(signal.aborted)throw e
   release()
   // A platform may allow a resumed Web Audio context but gate a new player.
   if(e.name!=='NotAllowedError')throw e
  }finally{signal.removeEventListener('abort',release)}
 }
 const buffer=await ctx.decodeAudioData(await cueBytes(url,signal))
 const node=ctx.createBufferSource()
 node.buffer=buffer;node.loopEnd=Math.min(buffer.duration,track.seconds)
 return {node,release:()=>node.disconnect()}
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
   (!this.audio||!this.audio.paused&&this.audio.readyState>=3)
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
  if(this.audio?.paused&&this.gain)this.audio.play().catch(()=>this.notify())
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
  const short=!!this.ctx.createMediaElementSource&&(this.scene!=='lobby'||!this.requested)
  if(this.loading){
   if(this.loading.id===id&&this.loading.short===short&&this.gain)return
   this.loading.ctrl.abort();this.loading=null
  }
  if(!this.gain||this.index===id||this.failed.has(id))return
  const ctrl=new AbortController(),start=short?0:this.resume[id]
  this.loading={id,ctrl,short}
  const timeout=setTimeout(()=>ctrl.abort(),45000)
  try{
   const candidate=await openTrack(this.ctx,track,start,ctrl.signal,short)
   if(this.loading?.ctrl!==ctrl||ctrl.signal.aborted){
    candidate.release()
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
 transition({node,audio,release},id,start){
  const bus=this.ctx.createGain()
  const now=this.ctx.currentTime,at=now+.04,fade=this.source?1.72:.42
  bus.gain.value=0;bus.gain.setValueAtTime(0,at);bus.gain.linearRampToValueAtTime(1,at+fade)
  node.connect(bus);bus.connect(this.fader)
  if(!audio)node.start(at,start)
  this.fadeOut(fade)
  this.source=node;this.audio=audio;this.channel=bus;this.index=id;this.began=at-start
  const dispose=()=>{release();bus.disconnect()}
  this.stop=delay=>{
   if(audio)setTimeout(dispose,delay*1000)
   else{node.onended=dispose;node.stop(this.ctx.currentTime+delay)}
  }
  const finish=()=>{
   if(this.source!==node)return
   // The outgoing song may end while its replacement is still buffering.
   if(this.loading){this.fadeOut(0);this.notify();return}
   this.completed.add(this.scene)
   this.update();this.notify()
  }
  if(audio){
   audio.onplaying=audio.onwaiting=audio.onpause=()=>{if(this.source===node)this.notify()}
   audio.onerror=()=>{
    if(this.source!==node)return
    this.fadeOut(0)
    this.fail(id,Error('Music stream interrupted'))
   }
   audio.onended=finish
  }else node.onended=finish
  const duration=cues[this.scene].seconds
  if(duration&&!this.ctx.startRendering)this.timer=setTimeout(finish,duration*1000)
 }
 fadeOut(seconds){
  if(!this.source)return
  clearTimeout(this.timer)
  const now=this.ctx.currentTime,old=pieces[this.index]
  const t=this.audio?.currentTime??Math.max(0,now-this.began)
  // Resume at a phrase boundary when a player switches back to a piece.
  if(!this.short)this.resume[this.index]=t>old.seconds-5?0:Math.round(t/(2*old.bar))*2*old.bar
  const a=this.channel.gain
  a.cancelScheduledValues(now);a.setTargetAtTime(0,now,Math.max(.005,seconds*.22))
  this.stop(seconds)
  this.source=this.audio=this.channel=this.stop=null;this.index=-1
 }
 update(scene=this.scene){
  const changed=this.scene!==scene,cue=cues[scene]
  if(changed){
   // Pausing or redeploying must not restart a one-shot combat cue.
   if(this.source&&(cues[this.scene]?.seconds||this.short))this.completed.add(this.scene)
   if(scene==='loading'){
    this.completed.clear()
    this.requested=false
    welcome?.ctrl.abort();welcome=null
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
  a.cancelScheduledValues(now);a.setTargetAtTime(gain,now,gain?.32:fade)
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
