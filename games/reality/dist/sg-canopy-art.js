import {box,pole,plane,local,face,WHITE} from './geo.js'
import {LIT} from './render.js'
import {mats} from './paint.js'
export function canopyMesh(b,tri){
 const {top,eave,posts,sides,bench,transport,kind,x,z,lit}=b.canopy
 const metal=transport?0x486564:0x796b5b,roof=transport?0x426f6b:kind===4?0x4b6b63:0x9e603f
 tri(b[3],b[4],.058,0xd9d6c7,mats.pave,3.22)
 tri(b[3],b[4],eave-.13,0xd5d0ba)
 if(top===eave)tri(b[3],b[4],top,transport?roof:0x99a2a1)
 for(const [X,Z,l,h] of sides){
  if(top>eave){
   const dx=Math.cos(h)*l*.5,dz=Math.sin(h)*l*.5
   face([X-dx,eave,Z-dz],[X+dx,eave,Z+dz],[x,top,z],null,roof,0,.87+.1*Math.sin(h))
  }
  local(X,0,Z,h,()=>{
   box(0,eave-.097,0,l+.06,.217,.119,metal)
   box(0,eave-.04,0,l+.063,.034,.136,0xd3c9a7)
  })
 }
 for(const [u,v] of posts){
  pole(u,eave*.5,v,.101,eave,metal,7,1)
  box(u,.246,v,.264,.492,.264,0x808481)
 }
 if(bench)local(bench.x,0,bench.z,bench.h,()=>{
  for(const t of [-1,1]){
   box(t*.91,.272,0,.134,.48,.41,metal)
   box(0,.512,t*.113,2.36,.085,.21,0xa78056)
  }
 })
 if(lit)plane(x,eave-.16,z,1.28,.18,0xfff0bf,LIT)
}
