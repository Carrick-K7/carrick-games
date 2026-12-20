import {box,face,local,plane,wall} from './geo.js'
import {mats} from './paint.js'
import {LIT} from './render.js'
const {hypot,atan2,ceil,min,max,abs}=Math
const steel=0x6c8088,edge=0xc2c9c6

// The walking height follows a continuous incline. The visible treads
// follow the integer riser count on the same run, in either direction.
export function footbridge(seg,overlaps,coachPath){
 const [kind,x,z,dx,dz,first,y,w,flags,end,steps]=seg
 const len=hypot(dx,dz),r=w/2,rise=end-y,stepsUp=rise>0
 if(len<.05)return
 const h=atan2(dz,dx)
 const yAt=t=>y+rise*t
 local(x,0,z,h,()=>{
  function band(start,stop,lo,hi,side,colour){
   const a=start*len,b=stop*len
   face([a,yAt(start)+hi,side],[b,yAt(stop)+hi,side],
    [b,yAt(stop)+lo,side],[a,yAt(start)+lo,side],colour)
  }
  function sheet(h0,h1,left,right,colour){
   face([0,y+h0,left],[len,end+h0,left],[len,end+h1,right],[0,y+h1,right],colour)
  }
  sheet(-.38,-.38,-r,r,0x767e80)
  if(steps){
   const pitch=len/steps
   for(let i=0;i<steps;i++){
    // Rise at the uphill edge of each tread, ending flush with the
    // upper landing. Starting one riser high intersects the shins of
    // a walker approaching from below on the continuous incline.
    const a=yAt(i/steps),b=yAt((i+1)/steps),top=min(a,b)
    const nose=stepsUp?(i+1)*pitch:i*pitch
    plane((i+.5)*pitch,top,0,pitch+.002,w,0xc3c5be)
    wall(nose,(a+b)*.5,0,w,abs(b-a),Math.PI/2,0x7a8489)
    plane(nose+(stepsUp?-.024:.024),top+.005,0,.048,w-.18,i===0||i===steps-1?0xeaca57:0xe8e2c9)
   }
  }else{
   plane(len*.5,y,0,len+.12,w,0xe5e5db,mats.pave,len/3.6,.76)
  }
  const n=max(1,ceil(len/(steps?1.74:2.05)))
  const columns=ceil(len/4.1)
  for(const sign of [-1,1]){
   const side=sign*(r-.068)
   // Leave a landing at the junction with the next path or stair.
   const margin=steps?0:min(.26,.89/len)
   band(0,1,-.38,.03,sign*r,0xbabdb6)
   band(margin,1-margin,.01,.21,side,edge)
   band(margin,1-margin,1.015,1.095,side,steel)
   for(const high of [.42,.64,.86])band(margin,1-margin,high-.03,high,side,edge)
   for(let i=0;i<=n;i++){
    const t=margin+(1-2*margin)*i/n
    box(t*len,yAt(t)+.55,side,.061,1.11,.064,steel)
   }
   if(flags&1){
    const e=sign*(r+.12)
    sheet(2.59,2.73,e,0,0x46828a)
    sheet(2.48,2.62,e,0,0xbac8c9)
    band(0,1,2.47,2.61,e,0x375366)
    for(let j=0;j<=columns;j++){
     const k=margin+(1-margin*2)*j/columns
     box(len*k,yAt(k)+1.29,side,.104,2.57,.103,steel)
    }
   }
  }
  if(flags&3)for(let j=0;j<columns;j++){
   const k=(j+.5)/columns
   if(flags&1){
    box(len*k,yAt(k)+2.49,0,.095,.097,w,edge)
    plane(len*k,yAt(k)+2.437,0,.091,min(w*.65,1.17),0xf7ffe4,LIT)
   }else{
    box(len*k,yAt(k)+1.14,r-.13,.121,.16,.125,steel)
    wall(len*k,yAt(k)+1.15,r-.2,.108,.077,0,0xffe8bd,LIT)
   }
  }
  if(steps||min(y,end)<1.5||(!first&&len<16))return
  for(let i=0,count=ceil(len/24);i<count;i++){
   // Shift a pier into a median instead of letting it split traffic.
   for(let delta of [0,.19,-.19,.36,-.36]){
    const k=(i+.5+delta)/count,X=x+dx*k,Z=z+dz*k
    if(overlaps(-1,X,0,Z,1.28,y-.45)||coachPath(X,Z,1.28))continue
    box(k*len,(y-.38)/2,0,.61,y-.38,min(1.73,w*.67),0xb8b5a9)
    box(k*len,y-.59,0,.96,.42,w*.91,0xa5a699)
    box(k*len,.32,0,.87,.63,min(2,w*.84),0x909895)
    break
   }
  }
 })
}
