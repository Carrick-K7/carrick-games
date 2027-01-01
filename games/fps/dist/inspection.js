import {knifeTime,blades} from './loadout.js?v=2.22.58'

// Simulation time only, independent of display FPS, key repeat and combat RNG.
// A tap plays a full pass. A hold or second tap connects another pass at the
// catch. Long guns stay up between passes instead of lowering to the hip.
export const inspectDuration=id=>blades.includes(id)?knifeTime.inspect:id===3||id===9?4.4:id===7||id===20?6.2:5.5
export class Inspection{
 constructor(){this.counts=[];this.stop()}
 stop(){this.active=false;this.pending=false;this.repeat=false;this.time=0}
 begin(id){
  if(this.active){this.repeat=true;return false}
  this.pending=false;this.id=id;this.active=true;this.time=0
  this.duration=inspectDuration(id)
  this.variant=(this.counts[id]||0)%3
  this.counts[id]=this.variant+1
  return true
 }
 get left(){return this.active?this.duration-this.time:0}
 advance(dt,held){
  if(!this.active)return false
  const before=this.time,d=this.duration
  this.time+=dt
  if(!blades.includes(this.id)&&before<d*.78&&this.time>=d*.78&&(held||this.repeat)){
   this.time-=d*.56;this.repeat=false
   return 'turn'
  }
  if(this.time+1e-7<d)return false
  const more=held||this.repeat,extra=Math.max(0,this.time-d)
  this.stop()
  if(!more)return false
  this.begin(this.id);this.time=extra
  return 'start'
 }
}
