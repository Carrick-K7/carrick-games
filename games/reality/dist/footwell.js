import {model,box,plane,blob,WHITE} from './geo.js'
import {draw,rearPass,surface} from './render.js'
import {worldAt} from './dynamics.js'

const graphite=0x202a35,black=0x0e1219,rubber=0x181d23,silver=0xa8b5bd,
      rest=-.21,brake=-.037,gas=.133
let parts,last
function pedal(width,start,end,isBrake){
 const n=isBrake?5:8,mid=-(start+end)/2,len=end-start
 box(0,-.03,-start*.56,.031,.023,start*1.12,graphite,true)
 box(0,-.023,mid,width+.007,.028,len+.007,black,true)
 box(0,-.011,mid,width,.02,len,silver,true)
 for(let i=0;i<n;i++){
  const z=-start-(i+.5)*len/n
  box(0,0,z,width-.013,.005,.011,rubber)
  box(0,.0026,z+.004,width-.016,.001,.001,0x45545e)
 }
 for(let x of [-1,1])for(let z of [-start-.006,-end+.006])blob(x*(width/2-.004),.0002,z,.002,.001,.002,graphite)
}
export function prepareFootwell(){
 if(parts)return
 const mat=surface(128,128,g=>{
  g.fillStyle='#19222d';g.fillRect(0,0,128,128)
  for(let i=0;i<8;i++){
   g.fillStyle='#283542';g.fillRect(16*i,0,9,128)
   g.fillStyle='#334250';g.fillRect(16*i,0,2,128)
  }
 })
 parts={
  floor:model(()=>{
   plane(0,-.011,0,.598,.661,WHITE,mat,5,3)
   for(let x of [rest,brake,gas]){
    box(x,.002,-.011,.071,.027,.037,black)
    box(x,.004,-.011,.083,.014,.017,silver)
   }
   for(let s of [-1,1])box(s*.285,-.007,0,.005,.01,.663,0x526679)
  }),
  recess:model(()=>{
   plane(0,-.013,0,2.6,2,WHITE,mat,16,12)
   box(0,.445,-.341,2.6,.93,.08,graphite)
   box(0,.27,-.296,1,.055,.01,black)
   box(0,.247,-.288,.46,.003,.003,0x7fbacc)
   box(0,.22,-.298,.46,.048,.015,0x263440)
   for(let j=-5;j<=5;j++)box(.035*j,.117,-.289,.025,.131,.006,0x19222e)
   for(let s of [-1,1])box(s*.336,.157,-.16,.035,.35,.335,0x161e27)
  }),
  rest:model(()=>pedal(.102,.033,.238,false)),brake:model(()=>pedal(.131,.122,.223,true)),gas:model(()=>pedal(.071,.041,.236,false)),
 }
}
export const pedalCam=[.088,.526,.003,-.405,1.219,0,.94]
const neutral={gas:0,brake:0,transfer:0}
export function drawFootwell(c,seat,floor,seatZ,hip=.47){
 if(!parts)return
 const close=seat===undefined,p=c.controls||neutral
 const place=(mesh,x=0,y=0,z=0,angle=0,side=0)=>{
  if(close)draw(mesh,x,y,z,0,angle,side)
  else draw(mesh,...worldAt(c,seat+x,floor+y,seatZ+z),c.h,angle-(c.pitch||0),side+(c.roll||0))
 }
 if(close)place(parts.recess)
 place(parts.floor)
 const a=.982-p.gas*.412,b=1.035-p.brake*.328
 for(let [item,x,r] of [[parts.rest,rest,.827],[parts.brake,brake,b],[parts.gas,gas+.018,a]])place(item,x,.012,0,r)
}
export function pedalView(c,canvas){
 const {gas,brake,transfer}=c.controls||neutral
 const key=[gas,brake,transfer].map(q=>Math.round(q*128)).join('/')
 if(key===last)return
 rearPass(pedalCam,canvas,()=>drawFootwell(c),false)
 last=key
}
