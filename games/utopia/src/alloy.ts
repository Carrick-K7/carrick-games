import * as T from 'three'
import { type Kit, custom } from './kit.ts'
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
  const pos = data.position.slice(), normal = data.normal.slice(), triangles = data.index.slice()
  function prism(x: number, y: number, r: number, z0: number, z1: number, n: number, phase=0) {
    const center = pos.length/3
    const vertex = (a: number, k: number, z: number, vertical: number) => {
      pos.push((x+k*cos(a))/428, (y+k*sin(a))/428, z/36)
      normal.push(vertical ? 0 : Math.round(32767*cos(a)),
        vertical ? 0 : Math.round(32767*sin(a)), vertical*32767)
    }
    vertex(0,0,z0,-1)
    vertex(0,0,z1,1)
    for(let i=0;i<n;i++) {
      const a = phase+2*pi*i/n, b = phase+2*pi*(i+1)/n, j = pos.length/3
      vertex(a,r,z0,-1); vertex(b,r,z0,-1)
      vertex(a,r,z1,1); vertex(b,r,z1,1)
      triangles.push(center,j+1,j,center+1,j+2,j+3)
      for(const t of [a,b]) {
        vertex(t,r,z0,0); vertex(t,r,z1,0)
        if(n===6){
          for(let k=0;k<2;k++){
            normal[normal.length-6+3*k]=Math.round(32767*cos((a+b)*.5))
            normal[normal.length-5+3*k]=Math.round(32767*sin((a+b)*.5))
          }
        }
      }
      triangles.push(j+4,j+6,j+5,j+6,j+7,j+5)
    }
  }
  for(let i=0;i<5;i++) {
    const a=2*pi*i/5,x=54*cos(a),y=54*sin(a)
    prism(x,y,7.41,-4,23.05,fine?16:8)
    prism(x,y,11.76,23,37,6,a)
  }
  prism(0,0,30.6,-2,30.04,fine?36:20)
  prism(0,0,33.6,30,36.2,fine?40:20)
  prism(0,0,25.4,36.16,38.5,fine?40:20)
  // Recess the valve stem into the rim and keep it in the rotating
  // assembly. The angular offset clears both five and eight spoke patterns.
  prism(203*cos(.738),203*sin(.738),5.21,35,38.2,10)
  prism(203*cos(.738),203*sin(.738),4.34,38,44.3,6)
  const geometry = new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('normal',new T.Int16BufferAttribute(normal,3,true))
    .setIndex(triangles)
  geometry.name='wheel-face'
  return custom(geometry)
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
