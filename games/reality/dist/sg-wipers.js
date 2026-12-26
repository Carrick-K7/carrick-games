// The mode belongs to the car's save. Transient motor and glass states do
// not. Motion advances on the driving clock, including the final park stroke.
import {weather} from './sg-weather.js'
const {abs,acos,atan2,cos,hypot,min,max,PI,sin}=Math
const states=new WeakMap()
export const wiperModes=['自动','连续','高速','关闭']
export const wiperMode=c=>Number.isInteger(c.wipers)&&wiperModes[c.wipers]?c.wipers:0
export const wiperState=c=>states.get(c)
export const runningLights=c=>!c.studio&&(c.night||c.dusk||(c.rain??weather.rain)>.055||c.elev<-.42)
export function stepWipers(c,dt){
 let state=states.get(c)
 if(!state){
  state={time:0,cycles:0,turn:0,rate:0,wait:0,wet:0,sweep:0,power:0}
  states.set(c,state)
 }
 const rain=max(0,min(1,c.rain??weather.rain)),mode=wiperMode(c)
 state.time+=dt
 state.wet=max(rain,state.wet-dt*.57)
 const on=mode===1||mode===2||mode===0&&rain>.04
 const rate=mode===2||mode===0&&rain>.66?1.13:.68
 const delay=mode===0&&rain<.43?(.43-rain)*7:0
 if(!on||!delay)state.wait=0
 while(dt>1e-8){
  if(!state.rate){
   if(!on)break
   if(state.wait){
    const pause=min(state.wait,dt)
    state.wait-=pause;dt-=pause
    if(dt<=1e-8)break
   }
   state.rate=rate
  }
  const remaining=(1-state.turn)/state.rate
  if(remaining>dt+1e-8){state.turn+=dt*state.rate;break}
  dt-=remaining
  state.cycles++;state.turn=0;state.rate=0;state.wait=on?delay:0
 }
 state.sweep=(1-cos(2*PI*state.turn))*.5
 state.power=state.rate*abs(sin(2*PI*state.turn))
 return state
}

// Coordinates on the glass, in metres from the middle of the scuttle.
// The two parallel links on a bus hold each long blade vertical. Passenger
// cars have tandem radial arms. The same geometry controls water removal.
export function linkage(bus,w,h){
 return bus?{bus,w,h,pivot:.531,arm:.458,y:-.049,blade:.788,start:.173,arc:PI-.346}:
  {bus,w,h,pivots:[.05*w,.704*w],arm:min(w*.987,h*.90),inner:.093,y:.024,start:.077,arc:1.603}
}
export function bladeAt(p,i,sweep){
 const a=p.start+sweep*p.arc
 if(p.bus){
  const side=i?1:-1
  const x=side*(p.pivot+p.arm*cos(a)),y=p.y+p.arm*sin(a)
  return {x,y,X:x,Y:y+p.blade,angle:i?-a:a-PI,pivot:side*p.pivot}
 }
 const pivot=p.pivots[i]
 return {x:pivot-p.inner*cos(a),y:p.y+p.inner*sin(a),X:pivot-p.arm*cos(a),Y:p.y+p.arm*sin(a),angle:a,pivot}
}
// Return the forward-stroke time when the blade touches a drop. Its return
// time is 1 - t. Unreachable parts of the screen stay wet after a wipe.
export function sweptAt(p,x,y,side){
 const phase=a=>a<p.start||a>p.start+p.arc?null:acos(1-2*(a-p.start)/p.arc)/(2*PI)
 if(p.bus){
  const u=(abs(x)-p.pivot)/p.arm
  if(abs(u)>1)return null
  const a=acos(u),lo=p.y+p.arm*sin(a)
  return y>=lo&&y<=lo+p.blade?phase(a):null
 }
 for(let i=0;i<2;i++){
  if(side!=null&&side!==i)continue
  const pivot=p.pivots[i]
  const r=hypot(x-pivot,y-p.y)
  if(r<p.inner||r>p.arm)continue
  const t=phase(atan2(y-p.y,pivot-x))
  if(t!=null)return t
 }
 return null
}
