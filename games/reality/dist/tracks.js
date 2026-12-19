// Short-lived marks in soft ground. Cached patches sit on the local tangent
// plane and are emitted by the two rear contact points, not by the chassis.
import {model,plane,face,C,S,WHITE,clamp} from './geo.js'
import {surface,draw} from './render.js'
import {hills} from './levels.js'
import {fleet} from './motors.js'
const smooth=[],tufts=[]
let marks=[],last=null
export function prepareTracks(){
 for(const f of [.21,.14,.08,.039]){
  const tex=surface(32,64,(g,w,h)=>{
   for(let x=0;x<w;x++){
    const edge=Math.min(1,x/6,(w-1-x)/6)
    g.fillStyle='rgba(46,55,30,'+f*edge*(x%8===4?.58:1)+')'
    g.fillRect(x,0,1,h)
   }
   for(let j=0;j<4;j++){
    g.fillStyle='rgba(27,38,21,'+f*.4+')'
    g.fillRect(4,16*j+5,24,3)
   }
  },4)
  smooth.push(model(()=>plane(0,0,0,.295,.71,WHITE,tex)))
 }
 for(const color of [0x739543,0x665533,0x96aa59])tufts.push(model(()=>{
  face([-.017,0,0],[.024,.012,0],[.041,.059,.028],null,color)
  face([.021,.001,.041],[.016,.02,-.021],[-.014,.03,-.015],null,color)
 }))
}
export function drawTracks(c,time){
 if(!smooth.length||!c.wheels)return
 const m=fleet[c.model],speed=Math.abs(c.v)
 if(!last||Math.hypot(c.x-last.x,c.z-last.z)>6||last.model!==c.model){marks=[];last={x:c.x,z:c.z,model:c.model}}
 const step=Math.hypot(c.x-last.x,c.z-last.z)
 if(step>.484&&speed>.11){
  let n=Math.min(12,Math.ceil(step/.534))
  for(let t=0;t<n;t++)for(let s of [-1,1]){
   const wh=c.wheels[s<0?1:3]
   if(wh.kind<2||wh.kind>3||Math.abs(c.deck)>.2)continue
   const u=c.x+(last.x-c.x)*t/n,v=c.z+(last.z-c.z)*t/n
   const x=u+s*m.track*.5*C(c.h)-m.rear*S(c.h),z=v+s*m.track*.5*S(c.h)+m.rear*C(c.h)
   let y=hills(x,z)-.067
   if(Math.abs(y-wh.flat)>.16)continue
   marks.push({x,y,z,t:time,h:c.h,s,pitch:-c.grade,bank:c.bank,energy:clamp(speed/20,0,1),id:marks.length})
  }
  if(marks.length>134)marks.splice(0,marks.length-134)
  last={x:c.x,z:c.z,model:c.model}
 }
 for(const mark of marks){
  const {x,y,z,s,h,pitch,bank,energy,id}=mark,age=time-mark.t
  if(age>6||Math.abs(x-c.x)+Math.abs(z-c.z)>48)continue
  draw(smooth[Math.floor(age*.66)],x,y,z,h,pitch,bank)
  if(energy<.24||age>.37)continue
  for(let n=0;n<3;n++){
   const a=n*2.094+id,v=age*energy*(1.5+.37*S(a))
   let drop=age*(2.23*energy+.29*C(a))-4.9*age*age
   if(drop<=.009)continue
   draw(tufts[n],x+v*(s*C(h)-S(h)),y+drop,z+v*(s*S(h)+C(h)),h+age*12,a+age*9.3)
  }
 }
}
