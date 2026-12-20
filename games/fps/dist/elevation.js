// Single source of dimensions for physics, scenery, the chart and squad waypoints.
// Coordinates on a span are given across the deck, then along its centre line.
export const spans=[
 // sector, name, x, z, width, half landing, ascent, height, transverse, clear passage
 ['rail','货站高架',16,128,6.2,7,13,5.6,0,5.5],
 ['lock','闸口调度台',10.8,43,5.2,7,10,4.2,0,0],
 ['transfer','转运连廊',26,-3,6.4,6,11,4.5,0,4.5],
 ['office','港务天桥',11,-60,7.2,5,15,6.2,0,4],
 ['tanks','油库高台',-53,-111,7.6,6,10,4.4,1,0],
 ['pump','泵房横桥',15,-130,6,6,11,4.6,1,4.5],
 ['tanks','油库高台',-53,-111,9.4,3.8,10,4.4,0,0]
].map(([site,name,x,z,w,flat,run,h,cross,gate],index)=>{
 const len=flat+run,landing=Math.floor(run/2),slope=h/(run-1)
 // One level metre between flights. The walking surface joins the noses
 // of the steps so neither the camera nor an AI bobs on every tread.
 const floor=d=>Math.max(0,h-slope*Math.max(0,d-Math.min(1,Math.max(0,d-landing))))
 return {site,name,index,x,z,w,stairWidth:Math.min(w,4.2),flat,run,h,cross,gate,len,slope,landing,floor,dx:cross?len:w/2,dz:cross?w/2:len,
  point:(u,v)=>cross?[x+v,z-u]:[x+u,z+v]}
})
export function spanAt(x,z){
 for(const a of spans){
  if(Math.abs(x-a.x)>=a.dx||Math.abs(z-a.z)>=a.dz)continue
  if(along(a,x,z)<=a.flat||Math.abs(a.cross?z-a.z:x-a.x)<a.stairWidth/2)return a
 }
}
export const along=(a,x,z)=>Math.abs(a.cross?x-a.x:z-a.z)
export function elevation(x,z,feet=Infinity){
 const a=spanAt(x,z)
 if(!a)return 0
 const d=along(a,x,z)
 if(a.gate&&d<a.gate&&feet<a.h-.42)return 0
 return a.floor(d-a.flat)
}
export function overhang(x,z,feet){
 const a=spanAt(x,z)
 return a?.gate&&along(a,x,z)<a.gate&&feet<a.h-.42?a.h-.42:Infinity
}
// Parapets have walk-off gaps in the middle and both ends.
export function onEdges(a,fn){
 if(a.site==='tanks')return
 for(const s of [-1,1]){
  const side=s*(a.w*.5-.27)
  for(const v of [-1,1])fn(side,v*(a.flat-1.78),.47,2.56,v===s?.94:.58)
 }
}
// The two quay levels share a covered dispatch dock. The refinery crossing
// is a manifold deck fed by the pipes spanning the tank farm.
export const facilities=[
 {kind:'canopy',x:14.4,z:43,w:15.2,d:13.6,h:.64,y:9},
 {kind:'booth',x:21.7,z:43,w:2.2,d:8,h:5.4,y:0}
]
for(const s of [-1,1])for(const k of [-1,1]){
 const x=s<0?7.52:21.23
 facilities.push({kind:'column',x,z:43+k*6.1,w:.54,d:.54,h:9,y:0})
 facilities.push({kind:'manifold',x:-53+s*3.65,z:-111+k*2.7,w:1.45,d:1.84,h:1.42,y:4.4})
 facilities.push({kind:'riser',x:-53+s*3.65,z:-111+k*2.7,w:.53,d:.53,h:1.63,y:5.82})
 facilities.push({kind:'feed',x:-53+s*3.65,z:-111+k*4.35,w:.53,d:3.3,h:.53,y:7.185})
}
export function raise(boxes,put){
 // Keep a clear run-out at both ends of each flight for crossing traffic.
 const movable=new Set(['crate','drum','car','container','panel','block'])
 for(let i=boxes.length-1;i>=0;i--){
  const b=boxes[i]
  if(movable.has(b.type)&&spans.some(a=>Math.abs(b.x-a.x)<a.dx+b.w/2+(a.cross?5:.14)&&Math.abs(b.z-a.z)<a.dz+b.d/2+(a.cross?.14:5)))boxes.splice(i,1)
 }
 for(const a of spans){
  const {gate,flat,h,w,run,slope,cross}=a
  const solid=(type,u,v,width,length,height,y=0)=>{
   const [x,z]=a.point(u,v)
   return put(type,x,z,cross?length:width,cross?width:length,height,0,y)
  }
  if(gate){
   solid('deck',0,0,w,2*gate,.42,h-.42).underside=true
   for(const s of [-1,1])solid('deck',0,s*(gate+flat)*.5,w,flat-gate,h)
  }else if(a.index!==6)solid('deck',0,0,w,flat*2,h)
  for(const s of [-1,1])for(let i=0;i<run;i++){
   const b=solid('deck',0,s*(flat+i+.5),a.stairWidth,1,a.floor(i))
   if(i!==a.landing)b.incline=s*slope
   b.transverse=cross
  }
  onEdges(a,(u,v,width,length,height)=>solid('parapet',u,v,width,length,height,h))
 }
 for(const b of facilities)put(b.kind==='canopy'?'ceiling':'plant',b.x,b.z,b.w,b.d,b.h,0,b.y)
}
