import { paired } from './aeroLoft.ts'
import { type Kit, cream, ink, iron } from './kit.ts'
import { furnishing } from './houseSurface.ts'
import { cos, sin, pi } from './math.ts'

// Three soft profiles share the rail, armrests and shader. Loops at
// either side of the welt pull the fabric into a recessed joining seam.
const profile=[
  [0,-.5],[.76,-.497],[.926,-.446],[.987,-.314],[1,-.173],
  [.978,-.124],[.992,-.073],[.983,.19],[.937,.338],[.802,.46],[.411,.50],[0,.487],
]
const signPower=(x:number)=>Math.abs(x)<1e-8?0:Math.sign(x)*Math.abs(x)**.31
export const pad=paired('welted-seat',(mesh,fine)=>{
  const rows=fine?profile:profile.filter((_,i)=>[0,2,4,8,11].includes(i))
  mesh.patch(fine?24:12,rows.length-1,(u,v)=>{
    const [r,h]=rows[Math.round(v*(rows.length-1))]
    return [.5*r*signPower(cos(2*pi*u)),h,-.5*r*signPower(sin(2*pi*u))]
  })
})

const blue=0x296379,blueTrim=0x184761,piping=0xdcb87e
export function passengerSeat(k:Kit,x:number,y:number,z:number,alt:boolean,fine:boolean,d=1,row?:number){
  const color=alt?0x287e83:blue
  if(fine){
    k.cyl(x,y+.021,z,.177,.042,iron,49)
    k.cyl(x,y+.145,z,.062,.237,iron,49)
    k.add('round',x,y+.254,z,.332,.045,.366,ink,50)
  }
  k.add(pad,x,y+.315,z,.395,.114,.429,color,furnishing.seat(.395,.429))
  k.add(pad,x-d*.151,y+.503,z,.106,.413,.426,blueTrim,furnishing.back(.426,.413),0,0,d*.127)
  if(!fine)return
  k.add(pad,x-d*.107,y+.507,z,.062,.331,.361,color,furnishing.back(.361,.331),0,0,d*.127)
  k.add(pad,x-d*.146,y+.687,z,.117,.106,.356,cream,furnishing.back(.356,.106),0,0,d*.127)
  k.box(x-d*.083,y+.651,z,.013,.012,.282,piping,49)
  for(const s of [-1,1]){
    // Adjacent passengers use one common rest at the join.
    if(row!==undefined&&s<0&&row!==-1)continue
    const w=z+s*(row!==undefined?.232:.222)
    k.rod(x-d*.121,y+.343,w,x+d*.09,y+.44,w,.028,iron,49)
    k.add('round',x,y+.451,w,.294,.034,.033,blueTrim,50)
    k.add('c',x-d*.127,y+.347,w,.056,.061,.056,iron,49,0,pi/2)
  }
}

export function bridge(k:Kit,end:number,y:number,scale:number,fine:boolean){
  // The steering wheel faces the centreline of the bridge. Keep the
  // instrument housings below the window header on all four cabin sizes.
  const u=scale, paint=0x345564
  k.add('round',end-.209,y+.252*u,0,.31,.504*u,.819,paint,48)
  k.add('round',end-.237,y+.5*u,0,.423,.091*u,1.041,ink,50)
  if(!fine)return
  k.add('round',end-.261,y+.547*u,0,.271,.059*u,1.031,0xae744c,furnishing.oak)
  for(const s of [-1,1]){
    k.add('b',end-.226,y+.651*u,s*.283,.075,.202*u,.318,iron,49,0,0,-.189)
    k.add('b',end-.266,y+.651*u,s*.283,.014,.169*u,.281,0x133a4a,52,0,0,-.189)
    for(let i=0;i<4;i++){
      const h=.022+.015*((i+(s<0?1:0))%4)
      k.add('b',end-.282+h*.095,y+(.601+h*.5)*u,s*.283+(i-1.5)*.053,.008,h*u,.032,i===3?0xe4b14f:0x4ac9c3,11,0,0,-.189)
    }
    k.add('c',end-.364,y+.583*u,s*.434,.048,.024,.048,s<0?0xff944e:0x69bcbe,9)
  }
  k.rod(end-.33,y+.503*u,0,end-.538,y+.584*u,0,.065,iron,49)
  // A turned rim, three solid spokes and a central cap. The camera also
  // sees the forward face from the deck through the double windscreen.
  const wheel=end-.533,h=y+.584*u,r=.149*u
  for(let j=0;j<24;j++){
    const a=j*pi/12,b=(j+1)*pi/12
    k.rod(wheel,h+sin(a)*r,cos(a)*r,wheel,h+sin(b)*r,cos(b)*r,.025,ink,50,'pole')
    if(!(j%8))k.rod(wheel,h,0,wheel,h+sin(a)*r,cos(a)*r,.023,iron,49)
  }
  k.add('c',wheel,h,0,.077,.075,.077,0xbba265,49,0,0,pi/2)
  if(scale>.83)passengerSeat(k,end-.829,y,0,false,true)
}
