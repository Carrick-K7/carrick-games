import {steering} from './journey.js'

// Simulated ratios, including virtual gears for electric vehicles. Values are
// the speed in m/s at which each gear runs out of pulling power.
const bus=[5,9,13,17,20],car=[10,17,25,34,44,55]
const luxury=[13,21,30,40,49,56,62,68,73],sport=[16,26,37,49,61,71,79,86]
function gears(c){
 if(c.bus||c.spec==='bus')return bus
 if(c.spec==='carrera')return sport
 if(c.spec==='e200'||c.model===4)return luxury
 return car
}
export function shiftKey(e){
 if(e.altKey||e.metaKey||e.repeat)return 0
 if(!e.ctrlKey&&['ShiftLeft','ShiftRight'].includes(e.code))return 1
 if(!e.shiftKey&&['ControlLeft','ControlRight'].includes(e.code))return -1
 return 0
}
export function gearLabel(c){
 if(c.parked)return 'P'
 if(c.gear==null)return c.v<-.1?'R':c.v>.1?'D':'P'
 return c.gear<0?'R':c.gear===0?'N':String(c.gear)
}
export function shiftGear(c,step){
 const ratios=gears(c),next=(c.gear??1)+step
 if(c.parked)return '请先解除驻车'
 if(next< -1||next>ratios.length)return ''
 if((next<0&&c.v>.08)||(next>0&&c.v<-.08))return '请停稳后再切换行驶方向'
 if(next>0&&c.v>ratios[next-1])return '车速过高，请先减速'
 c.gear=next
 return ''
}
export function pedals(c,gas,brake){
 c.gear??=1
 if(brake||!gas||c.gear===0||c.parked)return 0
 if(c.gear<0)return -1
 const top=gears(c)[c.gear-1],speed=Math.max(0,c.v)
 // Roll off torque smoothly instead of clipping vehicle speed at a shift.
 const launch=Math.min(1,1/(1+.48*(c.gear-1))+speed/top)
 return launch*Math.max(0,Math.min(1,(1-speed/top)*12))
}

// Keep the cursor free for the HUD. Crossing a menu or a window edge starts
// a new sample, so that returning to the road cannot jerk the camera.
export function mouseMotion(view){
 let previous=null
 function reset(){previous=null}
 view.addEventListener('pointerleave',reset)
 view.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')previous=e})
 function delta(e){
  const p=previous
  previous=e
  return p?[e.clientX-p.clientX,e.clientY-p.clientY]:[0,0]
 }
 function axis(e,sensitivity){
  return steering(e.clientX-innerWidth/2,innerWidth,sensitivity)
 }
 return {reset,delta,axis}
}
