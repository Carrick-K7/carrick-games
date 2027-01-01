import { type Kit, closeCastings, distantCanopies, paper, gold, cream } from './kit.ts'
import { casting } from './casting.ts'
import fine from './eyeHub.json' with {type:'json'}
import coarse from './eyeHubFar.json' with {type:'json'}
import { cos, sin, pi, TAU } from './math.ts'

const enamel=0x207b85, navy=0x224559, rim=0xf76244
function cover(detail: boolean) {
  return casting(detail ? fine : coarse,2992,610,'south-bay-thrust-cover',pin=>{
    for(let i=0;i<16;i++){
      const a=(i+.5)*TAU/16
      const x=1184*cos(a),y=1184*sin(a)
      pin(x,y,48,0,144,detail?32:12)
      pin(x,y,101,144,161,detail?40:12)
      pin(x,y,87,161,248,6,a)
    }
  })
}
export const eyeHub=cover(true)
distantCanopies.set(eyeHub,cover(false))
closeCastings.add(eyeHub)

// Bearings stay fixed to the piers. The rotor sits between them. All sizes
// below are in city units except the CAD cover, which is modelled in mm.
export function bearing(k:Kit,bay:boolean) {
  const h=bay?20.1:10.18, z=bay?2.44:1.17
  const paint=bay?enamel:0xe45d37
  const rail=bay?paper:0xffb765
  const base=bay?.282:.54, size=bay?1:.5125
  // Keep the seaside feet inside the camera's closest orbit. The
  // aisle stays outside the wheel, between these feet and the gate.
  const span=bay?7.7:4.23, width=bay?4.34:3
  const foot=base+.65*size
  const axis=(v:number)=>foot+(h-foot)*v
  for(const face of [-1,1]){
    for(const side of [-1,1]){
      const x=side*span, a=face*width, b=face*z
      const c=base+.87*size
      k.add('round',x,base+.32*size,a,2.05*size,.64*size,1.93*size,paint,48)
      k.add('round',x,base+.69*size,a,1.78*size,.1*size,1.64*size,rail,49)
      k.add('round',x,base+.805*size,a,1.56*size,.13*size,1.43*size,navy,49)
      for(const i of [-1,1])
        for(const j of [-1,1])
          k.add('post',x+i*.639*size,c+.047*size,a+j*.562*size,.121*size,.101*size,.121*size,cream,49)
      k.rod(x,foot,a,0,h,b,.755*size,rail,48,'disc')
      // Keep the inner chord clear of the main tube until the lower yoke.
      // Each saddle sits on the same axis as its tube, including the foot.
      const offsetX=.442*side*size, offsetZ=.43*face*size
      const tip=.933
      k.rod(x-offsetX,foot,a+offsetZ,x*(1-tip)-offsetX,axis(tip),
        a+(b-a)*tip+offsetZ,.212*size,paint,48)
      for(let j=0;j<4;j++){
        const v=.042+j*.265, margin=.0061
        const u=x*(1-v), w=a+(b-a)*v
        k.rod(x*(1-v+margin),axis(v-margin),a+(b-a)*(v-margin),
          x*(1-v-margin),axis(v+margin),a+(b-a)*(v+margin),
          .886*size,paint,49,'disc')
        k.rod(u,axis(v),w,u-offsetX,axis(v),w+offsetZ,.131*size,navy,49)
      }
    }
    // The lower chord is clear of the entire moving rim on the outside.
    const f=.692
    const cross=face*(width+(z-width)*f)
    k.rod(-span*(1-f),axis(f),cross,span*(1-f),axis(f),cross,.21*size,paint,48)
    k.add('round',0,h-1.345*size,face*(z+.536*size),.662*size,.444*size,.59*size,paint,48)
    const barrel=(r:number,back:number,front:number,color:number,fx:number)=>{
      k.add('disc',0,h,face*(back+front)*.5,r*2,front-back,r*2,color,fx,0,pi*.5)
    }
    barrel(1.59*size,z-.411*size,z+.394*size,paint,48)
    barrel(1.48*size,z+.39*size,z+.472*size,cream,49)
    barrel(1.37*size,z+.472*size,z+.56*size,paint,48)
    barrel(1.083*size,z+.556*size,z+.603*size,rail,9)
    if (bay) {
      const seat=z+.603
      k.add(eyeHub,0,h,face*seat,1.496,1.496,.305,0xe6a353,49,face<0?pi:0)
      barrel(.223,seat,seat+.322,navy,49)
      barrel(.341,seat+.322,seat+.381,rim,48)
      barrel(.167,seat+.381,seat+.417,cream,9)
    }else{
      barrel(.391,z+.603*size,z+.77*size,cream,48)
      barrel(.281,z+.77*size,z+.94*size,rim,48)
      barrel(.153,z+.94*size,z+1.03*size,gold,9)
    }
  }
  k.rod(0,h,-z,0,h,z,1.689*size,navy,49,'disc')
}
