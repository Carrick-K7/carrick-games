// Local frame intervals from requestAnimationFrame. Keep a small histogram
// rather than a growing array. Loading and time in menus are excluded.
export class Pace{
 constructor(){
  this.bins=new Uint32Array(1001)
  this.fallback=0;this.ms=0;this.n=0;this.slow=0;this.skip=true
  this.count=0;this.logic=0;this.scene=0;this.hud=0
 }
 observe(ms,fallback=false){
  if(this.skip){this.skip=false;return}
  if(!Number.isFinite(ms)||ms<=0)return
  if(fallback)this.fallback++
  this.n++;this.ms+=ms;this.bins[Math.min(1000,Math.round(ms))]++
  if(ms>50)this.slow++
 }
 cost(start,logic,scene,done){
  this.count++;this.logic+=logic-start;this.scene+=scene-logic;this.hud+=done-scene
 }
 get detail(){
  return [this.logic,this.scene,this.hud].map(x=>Math.round(x/Math.max(1,this.count))).join(' / ')+' ms'
 }
 report(){
  if(!this.n)return null
  let seen=0,p95=0
  for(;p95<this.bins.length;p95++){
   seen+=this.bins[p95]
   if(seen>=Math.ceil(.95*this.n))break
  }
  return {fps:Math.round(1000*this.n/this.ms),p95,slow:100*this.slow/this.n}
 }
}

// Prefer display refresh. In some software-only browsers refresh callbacks
// arrive seconds apart even on a visible tab. Keep one outstanding request
// and a bounded fallback. No simulation runs while paused or in a hidden tab.
export class FrameLoop{
 constructor(draw,host=globalThis){
  this.draw=draw;this.host=host;this.serial=0
 }
 stop(){
  const h=this.host
  this.active=false;this.serial++
  if(this.raf!=null)h.cancelAnimationFrame(this.raf)
  if(this.timer!=null)h.clearTimeout(this.timer)
  this.raf=this.timer=null
 }
 start(software){
  this.stop();this.active=true;this.software=software;this.schedule()
 }
 schedule(work=0){
  const h=this.host,seq=++this.serial
  const frame=timer=>{
   if(!this.active||seq!==this.serial)return
   if(timer)h.cancelAnimationFrame(this.raf)
   else if(this.timer!=null)h.clearTimeout(this.timer)
   this.raf=this.timer=null
   if(h.document.hidden){this.stop();return}
   const now=h.performance.now()
   this.draw(now,timer)
   if(this.active&&this.serial===seq)this.schedule(this.software?h.performance.now()-now:0)
  }
  this.raf=h.requestAnimationFrame(()=>frame(false))
  // On a software-only tab the browser can skip refresh callbacks under
  // load. Count work already done toward a 30 Hz fallback, yielding at
  // least 11 ms for input and compositing before drawing again.
  if(this.software)this.timer=h.setTimeout(()=>frame(true),Math.max(11,Math.ceil(1000/30-work)))
 }
}
