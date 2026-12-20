// LTA Lane Marking, 4 October 2026. S = yellow bus zone, A = white
// dashed carriageway edge. OBJECTID_1 values and geometry in game metres.
// The OSM lanes continue through the stop, but the bus has its own taper.
const zones=new Map([
 [5605,{s:13540962,a:13480413,
  kerb:[[-14319.2,629.4],[-14312.8,641.5],[-14309.8,647.3],[-14299.2,660.7],[-14294,665.7],[-14284.2,674.9],[-14281.8,677.3]],
  edge:[[-14318.2,629.1],[-14313.3,636.2],[-14308.1,643.2],[-14302.9,650.1],[-14297.6,657],[-14292.1,663.7],[-14286.5,670.3],[-14281.1,676.6]]}],
 [92361,{s:13483083,a:13514506,
  kerb:[[-14270.4,645.8],[-14262.4,653.8],[-14256.9,660.6],[-14251.8,666.7],[-14247.5,674],[-14242.6,681.8]],
  edge:[[-14285.7,631.5],[-14240.7,686.2]]}]
])
export function bayWidth(id,x,z,nx,nz,w){
 const zone=zones.get(id)
 if(!zone)return 0
 // Intersect the local road normal with the measured outer stripe.
 const {kerb}=zone
 for(let j=1;j<kerb.length;j++){
  const [a,b]=kerb[j-1],[c,d]=kerb[j]
  const t=(a-x)*nz-(b-z)*nx,r=(c-x)*nz-(d-z)*nx
  if(t*r>0||Math.abs(t-r)<.01)continue
  const f=t/(t-r)
  return Math.max(0,(a+(c-a)*f-x)*nx+(b+(d-b)*f-z)*nz-w+.2)
 }
 return 0
}
export function zoneStripes(id,paint){
 const zone=zones.get(id)
 if(!zone)return
 for(const list of [zone.kerb,zone.edge]){
  const yellow=list===zone.kerb
  let distance=0
  for(let j=1;j<list.length;j++){
   const [x,z]=list[j-1],[a,b]=list[j],dx=a-x,dz=b-z,len=Math.hypot(dx,dz)
   const u=dx/len,v=dz/len
   for(let d=yellow?0:-(distance%2);d<len;d+=yellow?len:2){
    const p=Math.max(0,d),q=Math.min(len,d+(yellow?len:1))
    if(q>p)paint(x,z,u,v,p,q,yellow)
   }
   distance+=len
  }
 }
}
