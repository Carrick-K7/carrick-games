import { casting } from './casting.ts'
import type { Kit } from './kit.ts'
import five from './forged.json' with {type:'json'}
import eight from './windmill.json' with {type:'json'}
import fiveLow from './forgedFar.json' with {type:'json'}
import eightLow from './windmillFar.json' with {type:'json'}

const pi = Math.PI
const { sin, cos } = Math
type Face = typeof five

// The CAD face is a single load-bearing casting. Fasteners and the cap
// share the same spin and draw. Work in mm before normalizing to 428×428×36.
function assembly(data: Face, fine: boolean) {
  return casting(data,428,36,'wheel-face',prism=>{
    for(let i=0;i<5;i++) {
      const a=2*pi*i/5,x=54*cos(a),y=54*sin(a)
      prism(x,y,7.41,-4,23.05,fine?16:8)
      prism(x,y,11.76,23,37,6,a)
    }
    prism(0,0,30.6,-2,30.04,fine?36:20)
    prism(0,0,33.6,30,36.2,fine?40:20)
    prism(0,0,25.4,36.16,38.5,fine?40:20)
    prism(203*cos(.738),203*sin(.738),5.21,35,38.2,10)
    prism(203*cos(.738),203*sin(.738),4.34,38,44.3,6)
  })
}

export const alloys = [
  [assembly(fiveLow,false),assembly(five,true)],
  [assembly(eightLow,false),assembly(eight,true)],
]

// The caliper stays on the knuckle. Only the rim and its integral cap
// rotate around the stub axle. A left-handed scale would invert normals.
export function roadWheel(k:Kit,x:number,z:number,r:number,width:number,side:number,
  steer:number,roll:number,swept:boolean,fine:boolean,paint:number) {
  const dx=side*sin(steer), dz=side*cos(steer)
  const flange=width*.51-.005, brake=flange-.016
  const diameter=r*1.256, depth=diameter*36/428
  const style=swept?1:0
  const enamel=((paint>>19)<<10)+(((paint>>11)&31)<<5)+((paint>>3)&31)
  k.add('c',x,r,z,1.235*r,brake*2,1.235*r,0x424e5a,[51,roll],steer,pi/2)
  const shift=-.416*r
  k.add('round',x+dx*(brake+.006)+cos(steer)*shift,r,z+dz*(brake+.006)-sin(steer)*shift,
    r*.172,r*.364,.013,swept?0xbc4932:0x485766,49,steer)
  k.add(alloys[style][fine?1:0],x+flange*dx,r,z+flange*dz,diameter,diameter,depth,
    0xc9d6dc,[49,style+1,enamel],side<0?steer+pi:steer,0,side*roll)
}
