import { type Kit, cream, iron } from './kit.ts'
import { pi } from './math.ts'

// A continuous drainage slot sits on the track side of the raised guidance
// strip. All measurements start at the existing platform edge and level.
export function coping(k:Kit,loop:boolean,x:number,side:number){
  const near=k.near
  k.near=true
  const level=loop?.45:.37,len=loop?22.8:24
  function beam(d:number,y:number,w:number,h:number,c:number,f:number|number[],u=0,l=len){
    if(loop)k.box(u,level+y,side*(1.58+d),l,h,w,c,f)
    else k.box(x+side*(d-1.315),level+y,u,w,h,l,c,f)
  }
  beam(.061,.001,.121,.021,0xd4d0bc,loop?[46,len,.121]:[46,.121,len])
  beam(.061,.014,.053,.008,0x3c5157,loop?[46,len,.053,2]:[46,.053,len,2])
  beam(-.002,-.058,.016,.117,iron,49)
  beam(-.014,-.099,.016,.022,0xffd17a,16)
  beam(loop?.36:.375,.005,.028,.014,cream,48)
  const n=loop?19:20
  for(let j=0;j<n;j++){
    const u=(j+.5)*1.2-len*.5
    beam(-.018,-.048,.021,.087,0xd2cfc0,49,u,1.182)
    if(j%4===1)beam(-.032,-.042,.008,.062,0xd56737,48,u,.191)
  }
  k.near=near
}

export const riverside=[
  [0x286981,0xcbe4ec,0xe9be82], // stream, pale granite
  [0x8e4637,0xe6c4a7,0xffcd69], // tiled eaves
  [0x17566a,0x96ced0,0xe6a248], // painted steel
  [0x346e5c,0xc1dabc,0xded4aa], // reedy shore
  [0x384865,0xb5c7d5,0xe4b568], // central interchange
]

export function shelterSigns(k:Kit,x:number,side:number,z:number,accent:number){
  const near=k.near
  k.near=true
  for(const s of [-1,1]){
    k.box(x+side,2.25+.62*s,z,.252,.044,6.681,accent,49)
    k.box(x+side,2.25,z+s*3.318,.256,1.212,.052,iron,49)
    k.box(x+side,3.067,z+s*2.744,.104,.445,.107,iron,49)
    k.box(x+side,2.882,z+s*2.744,.154,.093,.128,cream,49)
    k.add('c',x+side*1.129,2.25,z+s*3.245,.071,.041,.071,iron,49,0,0,pi/2)
  }
  k.near=near
}
