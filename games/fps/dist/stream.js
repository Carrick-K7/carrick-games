import {media} from './resources.js?v=2.11.2'

// The single, optional warm-up request holds one bar of each score. Never
// make the lobby or the first match wait for it. Decode once on a gesture.
let welcome
export function warmWelcome(){
 if(welcome||document.hidden||navigator.connection?.saveData||location.hash)return
 try{
  const cfg=JSON.parse(localStorage.getItem('breakwater-settings-v1')||'{}')
  if(cfg.mute||cfg.volume===0||cfg.music===0)return
 }catch{}
 const ctrl=new AbortController()
 const timer=setTimeout(()=>ctrl.abort(),15000)
 const entry=welcome={ctrl}
 entry.bytes=fetch(media('intro.mp3'),{signal:ctrl.signal,priority:'high'})
  .then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
  .finally(()=>{clearTimeout(timer);entry.ctrl=null})
}
export function cancelWelcome(){
 if(welcome?.ctrl){welcome.ctrl.abort();welcome=null}
}
function firstBar(ctx){
 if(!welcome)return
 return welcome.decoded??=welcome.bytes.then(b=>b&&ctx.decodeAudioData(b)).catch(()=>null)
}

// MP3 frames depend on preceding frames. Decode a growing prefix, not disjoint
// byte ranges. Retain the original file and skip intermediate decodes on a
// fast connection. A decoder that needs EOF can still play the complete file.
async function readMusic(stream,url,short){
 const {ctx,ctrl,offset}=stream,{signal}=ctrl
 // A first click on Next also unlocks the context. Let that action choose
 // its track before starting any network I/O for the default lobby cue.
 await Promise.resolve()
 signal.throwIfAborted()
 let timer
 const reset=()=>{
  clearTimeout(timer)
  timer=setTimeout(()=>ctrl.abort(),45000)
 }
 reset()
 try{
  const res=await fetch(url,{signal,priority:'high'})
  if(!res.ok)throw Error('Music unavailable')
  const reader=res.body?.getReader()
  if(!reader){
   const buffer=await ctx.decodeAudioData(await res.arrayBuffer())
   signal.throwIfAborted()
   return stream.accept(buffer,true)
  }
  const chunks=[],length=Number(res.headers.get('content-length'))
  const rate=short?12000:20000
  let size=0,last=0,next=Math.ceil((offset+.75)*rate)
  while(true){
   const {done,value}=await reader.read()
   if(!done){
    if(!value.byteLength)continue
    reset()
    chunks.push(value);size+=value.byteLength
    if(length&&size>=length)continue
    // Grow geometrically on fast links. If playback catches up to a slow
    // transfer, use the newly arrived frames before the current buffer ends.
    if(size<next&&!(last&&size-last>=rate&&stream.started&&stream.end-stream.position<.6))continue
    last=size
    next=Math.ceil(size*2.5)
   }
   signal.throwIfAborted()
   const bytes=await new Blob(chunks).arrayBuffer()
   let buffer
   try{buffer=await ctx.decodeAudioData(bytes)}catch(error){
    if(done)throw error
    continue
   }
   signal.throwIfAborted()
   stream.accept(buffer,done)
   if(done)return
  }
 }finally{clearTimeout(timer)}
}

// The short lead and the original recording share one musical timeline.
// Swap at the same sample position on the Web Audio clock. Keep a little
// silence-free headroom before the possibly incomplete last MP3 frame.
export class MusicStream{
 constructor(ctx,ctrl,offset){
  this.ctx=ctx;this.ctrl=ctrl;this.offset=offset
  this.node=ctx.createGain()
  this.ready=new Promise((ok,bad)=>{this.resolve=ok;this.reject=bad})
 }
 accept(buffer,final,from=0,bar=0){
  if(this.ctrl.signal.aborted||this.complete)return
  const end=bar||buffer.duration-(final?0:.1)
  if(!final&&end<=Math.max(this.offset,this.end||0)+.15)return
  if(final&&end<=this.offset)throw Error('Invalid music duration')
  this.complete=final
  if(!this.started){
   this.pending={buffer,from,end};this.end=end
   this.resolve(this)
  }else this.attach(buffer,from,end)
 }
 start(at,finish,notify){
  this.started=true;this.finish=finish;this.notify=notify
  this.origin=at-this.offset
  const {buffer,from,end}=this.pending
  this.pending=null
  this.attach(buffer,from,end)
 }
 get position(){
  return Math.min(this.end,Math.max(this.offset,this.ctx.currentTime-this.origin))
 }
 attach(buffer,from,end){
  const ctx=this.ctx,old=this.active
  const at=Math.max(this.origin+this.offset,ctx.currentTime+.018,old?.fadeUntil||0)
  const pos=Math.min(at-this.origin,this.end)
  if(end<=pos){if(this.complete)this.finish();return}
  const source=ctx.createBufferSource(),gain=ctx.createGain()
  const until=at+(end-pos),overlap=.035
  source.buffer=buffer;source.connect(gain);gain.connect(this.node)
  if(old){
   const stop=Math.min(old.until,at+overlap)
   if(stop>at){
    old.gain.cancelScheduledValues(at)
    old.gain.setValueAtTime(1,at);old.gain.linearRampToValueAtTime(0,stop)
    gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(1,stop)
    old.source.stop(stop)
   }
  }else if(this.waiting){
   gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(1,at+.015)
  }
  if(!this.complete){
   gain.gain.setValueAtTime(1,until-overlap);gain.gain.linearRampToValueAtTime(0,until)
  }
  this.active={source,gain:gain.gain,until,fadeUntil:at+overlap}
  this.origin=at-pos;this.end=end
  source.onended=()=>{
   source.disconnect();gain.disconnect()
   if(this.active?.source!==source)return
   this.active=null
   if(this.complete)this.finish()
   else{this.waiting=true;this.notify()}
  }
  source.start(at,from+pos,end-pos)
  if(this.waiting){this.waiting=false;this.notify()}
 }
 stop(delay){
  const active=this.active
  this.active=null;this.pending=null;this.ctrl.abort()
  if(active)active.source.stop(Math.min(active.until,this.ctx.currentTime+delay))
 }
}

export function streamMusic(ctx,ctrl,track,offset,short,barStart,onFailure){
 const stream=new MusicStream(ctx,ctrl,offset)
 if(!offset)firstBar(ctx)?.then(buffer=>{
  if(buffer&&buffer.duration>=barStart+track.bar)stream.accept(buffer,false,barStart,track.bar)
 })
 const file=track.file+(short?'-cue':'')+'.mp3'
 readMusic(stream,media(file),short).catch(error=>{
  stream.reject(error)
  if(stream.started)onFailure(stream,error)
 })
 return stream.ready
}
