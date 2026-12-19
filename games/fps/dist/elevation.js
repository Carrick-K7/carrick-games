// Single source of dimensions for physics, scenery, the chart and squad waypoints.
// Coordinates on a span are given across the deck, then along its centre line.
export const spans=[
 // sector, name, x, z, width, half landing, ascent, height, transverse, clear passage
 ['rail','货站高架',16,128,6.2,7,19,5.6,0,5.5],
 ['lock','闸口东堤',10.8,43,5.2,5,15,4.2,0,0],
 ['transfer','转运连廊',26,-3,6.4,6,15,4.5,0,4.5],
 ['office','港务天桥',11,-60,7.2,5,20,6.2,0,4],
 ['tanks','油库高台',-53,-111,7.6,6,15,4.4,1,0],
 ['pump','泵房横桥',15,-130,6,6,15,4.6,1,4.5],
 ['tanks','油库高台',-53,-111,9.4,3.8,14,4.4,0,0]
].map(([site,name,x,z,w,flat,run,h,cross,gate],index)=>{
 const len=flat+run
 return {site,name,index,x,z,w,flat,run,h,cross,gate,len,slope:h/run,dx:cross?len:w/2,dz:cross?w/2:len,
  point:(u,v)=>cross?[x+v,z-u]:[x+u,z+v]}
})
export function spanAt(x,z){
 for(const a of spans)if(Math.abs(x-a.x)<a.dx&&Math.abs(z-a.z)<a.dz)return a
}
export const along=(a,x,z)=>Math.abs(a.cross?x-a.x:z-a.z)
export function elevation(x,z,feet=Infinity){
 const a=spanAt(x,z)
 if(!a)return 0
 const d=along(a,x,z)
 if(a.gate&&d<a.gate&&feet<a.h-.42)return 0
 return Math.min(a.h,(a.len-d)*a.slope)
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
export function raise(boxes,put){
 // Only the original ground props in the footprint are replaced. Architecture stays.
 const movable=new Set(['crate','drum','car','container','panel','block'])
 for(let i=boxes.length-1;i>=0;i--){
  const b=boxes[i]
  if(movable.has(b.type)&&spans.some(a=>Math.abs(b.x-a.x)<a.dx+b.w/2+.14&&Math.abs(b.z-a.z)<a.dz+b.d/2+.14))boxes.splice(i,1)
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
   const b=solid('deck',0,s*(flat+i+.5),w,1,h-i*slope)
   b.incline=s*slope;b.transverse=cross
  }
  onEdges(a,(u,v,width,length,height)=>solid('parapet',u,v,width,length,height,h))
 }
}
