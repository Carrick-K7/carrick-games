import {breakthrough} from './harbour.js?v=2.22.19'

// Each rally area has two exits around a solid landmark. The customs house
// between the rail yard and the lock serves both sectors, from opposite sides.
const buildings=[
 // x, z, width, depth, height, facade, lettering
 [0,185,22,7,5.9,0,'01   /   DISPATCH'],
 [0,86,23,6,5.2,1,'02   /   CUSTOMS'],
 [35,32,20,5,5.1,2,'03   /   TOOLS'],
 [-35,-12,18,5,4.7,1,'04   /   STORES'],
 [-57,-64,19,5,5.1,2,'05   /   WORKS'],
 [-50,-160,19,6,5.5,0,'06   /   PUMPS'],
 [15,-200,24,7,6.2,1,'07   /   INTAKE']
]
export const yards=breakthrough.zones.flatMap(q=>[q.south,q.north].map(([x,z],i)=>({site:q.site,x,z,dir:i?1:-1})))
export function buildYards(boxes,put){
 const cargo=(x,z,c,n=1,side=true)=>{
  for(let j=0;j<n;j++)put('container',x,z,side?12:3,side?3:12,3.05,(c+2*j)%6,3.05*j)
 }
 const shed=(x,z,w,d,h,c=2)=>put('depot',x,z,w,d,h,c)
 const low=(x,z,w=4)=>put('block',x,z,w,1,1.13)
 const loose=new Set(['car','container','panel','block','drum','crate'])
 const reserve=(x,z,w,d)=>{
  for(let i=boxes.length-1;i>=0;i--){
   const b=boxes[i]
   if(loose.has(b.type)&&Math.abs(b.x-x)<(w+b.w)/2&&Math.abs(b.z-z)<(d+b.d)/2)boxes.splice(i,1)
  }
 }
 for(const {x,z,dir} of yards)reserve(x,z+dir*2,19,15)
 for(const [x,z,w,d,h,c,sign] of buildings){
  reserve(x,z,w+7,d+6)
  Object.assign(put('customs',x,z,w,d,h,c),{sign})
 }
 // Clear both shoulders of the two converted warehouses.
 reserve(-14,-6,25,21);reserve(32,-37,26,19)
 // The north hall and the refinery now share a staggered freight transfer.
 // These paired stacks cannot be shot away like the small wooden crates.
 reserve(0,-103,50,11)
 for(const [x,z,c] of [[-19,-101,2],[-7,-101,4],[7,-106,5],[19,-106,1]])cargo(x,z,c,2)
 // South marshalling sidings. Keep the through road and both rail crossings.
 for(const s of [-1,1]){
  put('wagon',22*s,209+s*4,3.65,11.4,4.1,s>0?1:0)
  shed(42*s,211,19,19,9.3,3)
  cargo(65*s,201,3,2,false);cargo(70*s,217,2)
  cargo(90*s,209,1,1,false)
  low(9*s,219);low(28*s,193)
  // Northern intake grounds, two offset machine shops and a fuel court.
  shed(15+s*35,-210+s*3,15,19,7.6,1)
  cargo(15+s*21,-193,s>0?2:5,2,false)
  cargo(15+s*23,-223,4)
  low(15+s*9,-210,3.4)
  put('tank',s*76,-209,15,15,12)
  cargo(s*92,-218,2,2);low(s*53,-205)
 }
 cargo(-46,-204,3,2,false)
 // Short turns at the ends of the customs building and beside the tracks.
 // The close cover is offset so approaching players can cross between lanes.
 reserve(13,161,6,14)
 cargo(-14,174,3,1,false);cargo(13,161,1,1,false)
 cargo(-15,96,0,1,false)
 low(6,176);low(-6,165)
}
