// The tile along one shop ends on its outward normal. At a convex bend
// two such normals leave a wedge. Give that wedge to the right end of the
// first shop only. dx,dz are along and out from that corner, in metres.
const cache=new WeakMap()
const {abs,ceil,hypot,min,round}=Math
function wedge(e,blocksAt,streetDetails,clear){
 // Recover the exact shared vertex on the source's decimetre grid, even
 // when the reconstructed end is a few ulps either side of a cell edge.
 const x=round((e.x+e.u*e.w/2)*10)*.1,z=round((e.z+e.v*e.w/2)*10)*.1
 if(hypot(e.x+e.u*e.w/2-x,e.z+e.v*e.w/2-z)>1e-6)return
 let next
 for(const b of blocksAt(x,z)||[]){
  const {left,right,top,bottom}=b.bounds
  if(x<left||x>right||z<top||z>bottom)continue
  const f=streetDetails(b)
  if(!f?.old||f.wood)continue
  const q=f.edges[0]
  if(q===e||abs(q.x-q.u*q.w/2-x)>1e-6||abs(q.z-q.v*q.w/2-z)>1e-6)continue
  if(next)return // Ambiguous junction.
  next=q
 }
 if(!next)return
 // The smaller depth preserves both kerb setbacks. Parallel and inside
 // corners already meet or overlap and must not get a second surface.
 const r=min(1.58,e.d,next.d),dx=r*(e.v*next.u-e.u*next.v),dz=r*(e.u*next.u+e.v*next.v)
 if(dx<1e-7||dz<=0)return
 // Check the connecting lip as well as the two existing edges. The
 // approved frontage radius already excludes the mapped road pavement.
 const steps=ceil(hypot(dx,r-dz)/.16)
 for(let j=0;j<=steps;j++){
  const u=dx*j/steps,v=r+(dz-r)*j/steps
  if(!clear(x+e.u*u-e.v*v,z+e.v*u+e.u*v))return
 }
 return {dx,dz,r}
}
export function arcadeJoin(e,blocksAt,streetDetails,clear){
 if(!cache.has(e))cache.set(e,wedge(e,blocksAt,streetDetails,clear))
 return cache.get(e)
}
export function onJoin(join,x,d){
 if(!join||x< -1e-7||x>join.dx+1e-7)return false
 const t=x/join.dx
 return d>=join.dz*t-1e-7&&d<=join.r+(join.dz-join.r)*t+1e-7
}
