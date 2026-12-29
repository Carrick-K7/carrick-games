import {groundAt,hillFrame,hillsNear} from './sg-relief.js'
import {adjustGeometry,meshOffsets} from './geo.js'
import {draw} from './render.js'

const {atan2,cos,hypot,max,min,sin}=Math

// Use the same rotation about the vehicle centre for the steering wheel,
// doors, lamps and axles. A wheel's spin must not change its contact plane.
export function onGround(x,y,z){
 const frame=hillFrame(x,y,z)
 if(!frame)return draw
 return (mesh,X,Y,Z,h,pitch,spin)=>draw(mesh,...frame.point(X,Y,Z),...frame.angles(h,pitch,spin))
}

export function groundCamera(c,cam){
 const frame=hillFrame(c.x,c.elev||0,c.z)
 if(!frame||c.studio)return cam
 const [x,y,z]=frame.point(...cam)
 const h=cam[3],p=cam[4]
 const [u,v,w]=frame.vector(sin(h)*cos(p),-sin(p),-cos(h)*cos(p))
 return [x,y-groundAt(x,z),z,atan2(u,-w),atan2(-v,hypot(u,w)),...cam.slice(5)]
}

// Upper floors are level within one plot. The plinth absorbs the height
// difference between street and building rather than bending the roof.
export function levelPlot(x,z,build){
 if(!hillsNear(x,z,80))return build()
 const start=meshOffsets(),base=groundAt(x,z)
 build()
 adjustGeometry(batch=>{
  for(const [tex,a] of batch)for(let i=start.get(tex)||0;i<a.length;i+=8){
   const y=a[i+1]
   if(y>.25)a[i+1]+=(base-groundAt(a[i],a[i+2]))*min(1,(y-.25)/3.5)
  }
 })
}

// Vertex displacement alone makes long straight sections float above
// the crest. Subdivide horizontal faces in both directions before lifting
// the pavement, kerbs and markings. Interpolate UVs at every new edge.
function emit(out,p){
 // Split polygons share their corners. The ninth slot belongs only to
 // the temporary vertex. Interpolation always uses the original eight.
 if(p[8]===undefined)p[8]=p[1]+groundAt(p[0],p[2])
 out.push(p[0],p[8],p[2],p[3],p[4],p[5],p[6],p[7])
}
function same(a,i,j){
 return a[i]===a[j]&&a[i+1]===a[j+1]&&a[i+2]===a[j+2]
}
function split(out,polygon,limit,cuts,depth=0){
 let x=Infinity,z=x,X=-x,Z=X
 for(const p of polygon){
  x=min(x,p[0]);X=max(X,p[0]);z=min(z,p[2]);Z=max(Z,p[2])
 }
 const axis=X-x>=Z-z?0:2,span=max(X-x,Z-z)
 if(span<=limit||!hillsNear((x+X)*.5,(z+Z)*.5,span*.5)){
  for(let j=2;j<polygon.length;j++){
   emit(out,polygon[0]);emit(out,polygon[j-1]);emit(out,polygon[j])
  }
  return
 }
 // Both children refer to the exact same cut vertices. A depth slot
 // stays live until both branches have finished consuming its edges.
 const mid=axis?(z+Z)*.5:(x+X)*.5
 const {lo,hi,points}=cuts[depth]??={lo:[],hi:[],points:[]}
 lo.length=hi.length=0
 let a=polygon[polygon.length-1],next=0
 for(const b of polygon){
  const u=a[axis]-mid,v=b[axis]-mid
  if(u*v<0){
   const t=u/(u-v),p=points[next++]??=[]
   for(let k=0;k<8;k++)p[k]=a[k]+(b[k]-a[k])*t
   p.length=8
   lo.push(p);hi.push(p)
  }
  if(v<=0)lo.push(b)
  if(v>=0)hi.push(b)
  a=b
 }
 if(lo.length>=3)split(out,lo,limit,cuts,depth+1)
 if(hi.length>=3)split(out,hi,limit,cuts,depth+1)
}

export function terrainMesh(batch){
 const cuts=[]
 for(const [tex,a] of batch){
  // Most facade, window and stair faces don't need subdividing. Compact
  // them in their original array until the first split would overtake the
  // unread input. Keep double precision through the last spline sample.
  let out=null,write=0
  for(let i=0;i<a.length;i+=24){
   const low=min(a[i+1],a[i+9],a[i+17]),top=max(a[i+1],a[i+9],a[i+17])
   // Triangular texture patches have a repeated fourth corner. Dropping
   // the zero-area face also avoids recursively clipping a long line.
   if(same(a,i+8,i+16)||same(a,i,i+8)||same(a,i,i+16))continue
   if(top-low<1.85&&(low<.5||top<22&&top-low<.85)){
    const dx=max(a[i],a[i+8],a[i+16])-min(a[i],a[i+8],a[i+16])
    const dz=max(a[i+2],a[i+10],a[i+18])-min(a[i+2],a[i+10],a[i+18])
    const limit=top===low&&top<=.003?12.01:4.01
    if(max(dx,dz)>limit&&hillsNear(a[i],a[i+2],max(dx,dz))){
     if(!out)out=a.slice(0,write)
     split(out,[a.slice(i,i+8),a.slice(i+8,i+16),a.slice(i+16,i+24)],limit,cuts)
     continue
    }
   }
   if(out){
    for(let j=i;j<i+24;j+=8)out.push(a[j],a[j+1]+groundAt(a[j],a[j+2]),a[j+2],a[j+3],a[j+4],a[j+5],a[j+6],a[j+7])
   }else{
    if(write!==i)for(let j=0;j<24;j++)a[write+j]=a[i+j]
    for(let j=write;j<write+24;j+=8)a[j+1]+=groundAt(a[j],a[j+2])
    write+=24
   }
  }
  if(out)batch.set(tex,out)
  else a.length=write
 }
}
