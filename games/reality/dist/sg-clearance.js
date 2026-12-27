// All distances are metres. The same unsimplified pavement envelopes cut both
// the visible ground floors and the solids used by walkers and chase cameras.
// No changes to the mapped upper storeys or the source database.
const {min,max,abs,hypot}=Math
const eps=1e-7
export function bounds(a){
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 for(let j=0;j<a.length;j+=2){
  left=min(left,a[j]);right=max(right,a[j]);top=min(top,a[j+1]);bottom=max(bottom,a[j+1])
 }
 return {left,right,top,bottom}
}
export const within=(b,x,z)=>x>=b.left&&x<=b.right&&z>=b.top&&z<=b.bottom
// Clip a line to successive inward half spaces. Keep the parameter interval
// so a wall can be split at entrances without changing its texture scale.
function interval(planes,x,z,dx,dz){
 let lo=0,hi=1
 for(const [u,v,k] of planes){
  const a=u*x+v*z-k,d=u*dx+v*dz
  if(abs(d)<eps){if(a< -eps)return;continue}
  if(d>0)lo=max(lo,-a/d)
  else hi=min(hi,-a/d)
  if(lo>=hi-eps)return
 }
 return [lo,hi]
}
const contains=(r,x,z)=>r.planes.every(([u,v,k])=>u*x+v*z>=k-eps)
export const openFloor=(cut,x,z)=>cut.corridors.some(r=>contains(r,x,z))
function overlaps(a,r,inside){
 for(let j=0,k=a.length-2;j<a.length;k=j,j+=2){
  if(interval(r.planes,a[k],a[k+1],a[j]-a[k],a[j+1]-a[k+1]))return true
 }
 return inside(a,r.x,r.z)
}
// A gap at an angled join would leave a triangle of wall on the asphalt.
// Include each strip's mitred ends and a narrow walkway behind the kerb.
function corridor(s,width,apron=.68){
 const [,x,z,u,v,len,y,end,,m0,m1]=s,w=width+apron
 const from=-.45-min(len*.48,abs(m0)*width),to=len+.45+min(len*.48,abs(m1)*width)
 const a=x*u+z*v,b=z*u-x*v
 const at=(d,q)=>[x+d*u-q*v,z+d*v+q*u]
 return {x,z,ceiling:max(y,end)+6.48,
  planes:[[u,v,a+from],[-u,-v,-a-to],[-v,u,b-w],[v,-u,-b-w]],
  corners:[...at(from,-w),...at(to,-w),...at(to,w),...at(from,w)]}
}
export function groundFloor(b,roads,nearby,inside,tileSize,names){
 if(b.floor!==undefined)return b.floor
 b.floor=null
 const [,height,lo,a,,x,z]=b,{left,right,top,bottom}=b.bounds
 let ceiling=0
 const corridors=[]
 // A public shopfront or station doorway can be recessed into the same
 // solid. Cut the walk and its visible side walls with one envelope.
 for(const [x,z,X,Z,width,top] of b.entrances||[]){
  const l=hypot(X-x,Z-z)
  const r=corridor([-1,x,z,(X-x)/l,(Z-z)/l,l,0,0,0,0,0],width*.5-.68)
  r.ceiling=top
  corridors.push(r)
  ceiling=max(ceiling,top)
 }
 const row=(b.conserved||b.tenants)&&!lo&&height>=68&&height<=185&&!b.tiers&&
  (b[0]===0||b[0]===2)&&!b.passage&&b.sg?.street
 const reach=max(x-left,right-x,z-top,bottom-z)
 nearby(x,z,o=>{
  for(const s of o.r){
   const [id,X,Z,u,v,len,y,end]=s,w=roads[id]
   // Supplemental aisles must fit existing building openings. Never
   // cut a new tunnel through a building to fit an access candidate.
   if(w?.spur)continue
   // Interchanges already have surveyed ground entrances. A flyover may
   // still cut across the concourse roof (West Coast Highway at HarbourFront).
   if(b.passage&&max(y,end)<.01)continue
   if(w[0]>6||(min(y,end)<0&&!w.tunnel)||min(y,end)>(b.peak??height)*.1+.1||max(y,end)+6.48<lo*.1)continue
   const pad=w[1]*.05+1+min(len*.48,max(abs(s[9]),abs(s[10]))*w[1]*.05)
   if(X<left-pad&&X+u*len<left-pad||X>right+pad&&X+u*len>right+pad||
      Z<top-pad&&Z+v*len<top-pad||Z>bottom+pad&&Z+v*len>bottom+pad)continue
   let r=corridor(s,w[1]*.05)
   if(!overlaps(a,r,inside))continue
   // Preserve the upper footprint. Only widen an existing ground cut
   // facing the same address. The usable five-foot way is simulated.
   if(row&&names?.[w[4]]===row&&!y&&!end&&w[0]>=2&&w[0]<6){
    r=corridor(s,w[1]*.05,1.58)
    r.row=id
   }
   if(b.jm16)r.ceiling=ceiling // all three mapped driveways join L1
   ceiling=max(ceiling,r.ceiling);corridors.push(r)
  }
 },Math.ceil((reach+106)/tileSize))
 if(corridors.length)b.floor={corridors,ceiling}
 return b.floor
}
// Boundary of footprint minus the union of road strips. Internal edges of
// overlapping strips must never become walls at intersections or bends.
export function lowerWalls(a,cut,inside){
 if(cut.walls)return cut.walls
 const walls=[]
 function edges(ring,owner){
  for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
   const x=ring[j],z=ring[j+1],dx=ring[i]-x,dz=ring[i+1]-z,len=hypot(dx,dz)
   if(len<.015)continue
   const split=[0,1]
   for(const r of cut.corridors)if(r!==owner){
    const span=interval(r.planes,x,z,dx,dz)
    if(span)split.push(...span)
   }
   if(owner)for(let n=0,m=a.length-2;n<a.length;m=n,n+=2){
    const u=a[n]-a[m],v=a[n+1]-a[m+1],det=dx*v-dz*u
    if(abs(det)<eps)continue
    const d=((a[m]-x)*v-(a[m+1]-z)*u)/det,t=((a[m]-x)*dz-(a[m+1]-z)*dx)/det
    if(d>0&&d<1&&t>=0&&t<=1)split.push(d)
   }
   split.sort((a,b)=>a-b)
   for(let k=1;k<split.length;k++){
    const start=split[k-1],end=split[k],mid=(start+end)*.5
    if((end-start)*len<.015)continue
    const X=x+dx*mid,Z=z+dz*mid
    if(owner&&!inside(a,X,Z))continue
    // Coincident parallel strips share one outward boundary. Probe on the
    // solid side of the edge so neither copy is removed by the other.
    if(openFloor(cut,X+(owner?dz/len*.002:0),Z-(owner?dx/len*.002:0)))continue
    const part=[x+dx*start,z+dz*start,dx*(end-start),dz*(end-start),!!owner]
   if(owner?.row!=null&&(i===2||i===6))part.push(owner.row)
   walls.push(part)
   }
  }
 }
 edges(a,null)
 for(const r of cut.corridors)edges(r.corners,r)
 return cut.walls=walls
}
// Subtract one convex corridor from a polygon. The first two coordinates
// are x,z. The optional height and vertex attributes interpolate at cuts.
function difference(polygon,planes,keep){
 for(const [u,v,k,h] of planes){
  const rest=[],clip=[]
  let p=polygon.at(-1),d=p[0]*u+p[1]*v-k+(h?p[2]*h:0)
  for(const q of polygon){
   const e=q[0]*u+q[1]*v-k+(h?q[2]*h:0)
   if((e>=0)!==(d>=0)){
    const t=d/(d-e),hit=p.map((x,i)=>x+(q[i]-x)*t)
    rest.push(hit);clip.push(hit)
   }
   ;(e>=0?clip:rest).push(q)
   p=q;d=e
  }
  if(rest.length>=3)keep.push(rest)
  if(clip.length<3)return
  polygon=clip
 }
}
// Short buildings can be lower than a double decker. Trim their roof triangles
// as well, instead of leaving a floating slab in the driving envelope.
export function lowerRoof(a,triangles,cut){
 if(cut.roof)return cut.roof
 const roof=[]
 const vertex=i=>[a[i*2],a[i*2+1]]
 for(let j=0;j<triangles.length;j+=3){
  let parts=[[vertex(triangles[j]),vertex(triangles[j+1]),vertex(triangles[j+2])]]
  for(const r of cut.corridors){
   const keep=[]
   for(let polygon of parts){
    if(r.planes.some(([u,v,k])=>polygon.every(([x,z])=>x*u+z*v<=k))) {keep.push(polygon);continue}
    difference(polygon,r.planes,keep)
   }
   parts=keep
  }
  roof.push(...parts)
 }
 return cut.roof=roof
}

// Decorative meshes (station columns, storefronts and custom landmarks)
// extend beyond their footprints. Trim only the parts in the driving space.
// Use the grade of each deck so a flyover leaves the street below intact.
function envelope(s,roads,sweep){
 const [id,x,z,u,v,len,y,end]=s,w=roads[id][1]*.05+.14
 const a=x*u+z*v,b=z*u-x*v,slope=(end-y)/len
 if(sweep){
  const way=roads[id],top=sweep(way,s)
  // Include nose and tail beyond the tangent point. The asphalt and
  // lane paint end below 8 cm. A wall left at sill height can still
  // protrude through the wheels of a vehicle over a second tunnel.
  const pad=2.84,r=Math.max(1.32,w-.18)
  return [[u,v,a-pad],[-u,-v,-a-len-pad],[-v,u,b-r],[v,-u,-b-r],
   [-slope*u,-slope*v,y-slope*a+.084,1],[slope*u,slope*v,slope*a-y-top,-1]]
 }
 return [[u,v,a-.14],[-u,-v,-a-len-.14],[-v,u,b-w],[v,-u,-b-w],
  [-slope*u,-slope*v,y-slope*a-.13,1],[slope*u,slope*v,slope*a-y-5.72,-1]]
}
export function trimScenery(batch,roads,index,offsets=null){
 const {cells,size,portals,sweepHeight}=index,cuts=new Map()
 for(const [id,a]of batch){
  const start=offsets?.get(id)||0
  let out
  const vertex=i=>[a[i],a[i+2],a[i+1],a[i+3],a[i+4],a[i+5],a[i+6],a[i+7]]
  const emit=([x,z,y,u,v,r,g,b])=>out.push(x,y,z,u,v,r,g,b)
  for(let i=start;i<a.length;i+=24){
   const low=min(a[i+1],a[i+9],a[i+17]),high=max(a[i+1],a[i+9],a[i+17])
   let parts
   if(portals?index.deep||low<.6&&high>-.6:sweepHeight||high>.17&&low<22.23){
    const x=a[i],z=a[i+2],X=a[i+8],Z=a[i+10],m=a[i+16],n=a[i+18]
    const l=Math.floor(min(x,X,m)/size),r=Math.floor(max(x,X,m)/size)
    const t=Math.floor(min(z,Z,n)/size),b=Math.floor(max(z,Z,n)/size)
    for(let j=l;j<=r;j++)for(let k=t;k<=b;k++){
     const list=cells.get(j+k*65536)
     if(!list)continue
     road:for(const s of list){
      if(!portals&&(high<min(s[6],s[7])-(sweepHeight?.34:.13)||low>max(s[6],s[7])+5.72))continue
      let cut=cuts.get(s)
      if(!cut){cut={planes:portals?s:envelope(s,roads,sweepHeight)};cuts.set(s,cut)}
      if(cut.mesh===id&&cut.at===i)continue
      cut.mesh=id;cut.at=i
      for(const [u,v,c,h=0]of cut.planes){
       if(x*u+z*v+h*a[i+1]<c&&X*u+Z*v+h*a[i+9]<c&&m*u+n*v+h*a[i+17]<c)continue road
      }
      parts??=[[vertex(i),vertex(i+8),vertex(i+16)]]
      const keep=[]
      for(const poly of parts){
       // A long terrain triangle can cover many portal strips. Keep
       // disjoint fragments intact, including their original UVs.
       if(parts.length>1&&cut.planes.some(([u,v,c,h=0])=>poly.every(p=>p[0]*u+p[1]*v+p[2]*h<c)))keep.push(poly)
       else difference(poly,cut.planes,keep)
      }
      parts=keep
     }
    }
   }
   if(parts){
    out??=a.slice(0,i)
    for(const poly of parts)for(let k=2;k<poly.length;k++){
     emit(poly[0]);emit(poly[k-1]);emit(poly[k])
    }
   }else if(out)for(let j=i;j<i+24;j++)out.push(a[j])
  }
  if(out)batch.set(id,out)
 }
}
