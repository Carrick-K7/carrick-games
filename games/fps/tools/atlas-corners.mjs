// Keep the authored handedness of narrow UV triangles. The Blender
// extraction stores seven decimal places. Most corners fit the ordinary
// archive grid. Restore only the source coordinates of unstable islands,
// including copies across normal splits and software culling boundaries.
const sign=(x,y,z,u,v,w)=>Math.sign((y-x)*(w-u)-(z-x)*(v-u))
// Evaluate the affine UV mapping, not just its determinant. If P contains
// the two authored edge vectors and Q their encoded counterparts, the
// Frobenius norm of (Q-P)P^-1 bounds the error in every texture direction.
function distorted(a,b,c){
 const x=b.x-a.x,y=b.y-a.y,s=c.x-a.x,t=c.y-a.y
 const u=b.u-a.u-x,v=b.v-a.v-y,w=c.u-a.u-s,z=c.v-a.v-t
 return Math.hypot(u*t-w*y,v*t-z*y,w*x-u*s,z*x-v*s)>Math.abs(x*t-y*s)/8
}
function faceAfterWeld(points,i,j,k,scale){
 const p=(n,axis)=>Math.round(points[11*n+axis]*scale)
 const ax=p(i,0),ay=p(i,1),az=p(i,2)
 const bx=p(j,0)-ax,by=p(j,1)-ay,bz=p(j,2)-az
 const cx=p(k,0)-ax,cy=p(k,1)-ay,cz=p(k,2)-az
 return bx*cy!==by*cx||by*cz!==bz*cy||bz*cx!==bx*cz
}
export function atlasCorners(parts,level){
 const registry=new Map(),points=new Map(),faces=[]
 const scale=65536
 for(const part of parts){
  if(!/^(AK|MN)_/.test(part.m))continue
  const {v,idx}=part,list=[]
  for(let i=0;i<v.length;i+=11){
   const s=v[i+6],t=v[i+7],key=s+','+t
   let p=registry.get(key)
   if(!p){
    const u=Math.round(s*scale)/scale,w=Math.round(t*scale)/scale
    const du=Math.round(s*1e7)-Math.round(u*1e7),dv=Math.round(t*1e7)-Math.round(w*1e7)
    if(!(s>=0&&t>=0&&u<1&&w<1)||Math.abs(du)>77||Math.abs(dv)>77)
     throw Error('Native atlas range')
    const x=Math.fround(s),y=Math.fround(t)
    if(Math.fround(Math.round(s*1e7)/1e7)!==x||Math.fround(Math.round(t*1e7)/1e7)!==y)
     throw Error('Unexpected source atlas precision')
    p={s,t,x,y,u,v:w,du,dv,fixed:false}
    registry.set(key,p)
   }
   list.push(p)
  }
  points.set(part,list)
  for(let i=0;i<idx.length;i+=3){
   const ia=idx[i],ib=idx[i+1],ic=idx[i+2]
   // A whole imported object uses one grid, including all UV seam copies.
   const step=level===1&&!part.portraitGrid?.has(ia)?4096:8192
   if(!faceAfterWeld(v,ia,ib,ic,step))continue
   const a=list[ia],b=list[ib],c=list[ic]
   const expected=sign(a.s,b.s,c.s,a.t,b.t,c.t)
   if(!expected)throw Error('Missing authored UV triangle in '+part.m)
   if(sign(a.x,b.x,c.x,a.y,b.y,c.y)!==expected)throw Error('UV triangle below float precision')
   faces.push({a,b,c})
  }
 }
 // Move all three corners together. Fixing one neighbour in place can
 // mask a flattened face before its other two vertices have been visited.
 // Repeat on affected neighbours until no additional corners need repair.
 for(;;){
  const fix=new Set()
  for(const {a,b,c} of faces){
   if(!distorted(a,b,c))continue
   fix.add(a);fix.add(b);fix.add(c)
  }
  if(!fix.size)return points
  for(const p of fix){p.u=p.x;p.v=p.y;p.fixed=true}
 }
}
