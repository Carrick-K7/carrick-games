// Orthographic sunlight in map metres. Each texel stores the highest
// occluder on a ray, so vehicles on a flyover and those under it sample
// different amounts of light. Rebuild only as we leave the inner square.
import {db,nearby,cellSize,key} from './sg-net.js'
import {groundAt} from './sg-relief.js'
const {floor,ceil,min,max,abs,round}=Math
const size=1024,scale=2,range=size/(2*scale)
// Bearing follows the sun painted into the day and sunset panoramas.
const directions=[[-.87,-.55],[1.08,-1.42],[.075,-.042]]

export function districtLight(){
 const data=new Uint8Array(size*size)
 let cx=Infinity,cz=Infinity,mode=-1,dx=0,dz=0
 const uniforms=new Float32Array(4)
 // Height varies linearly in light space. Shift by half a texel before
 // scan conversion so shopfronts and road edges keep the same registration.
 function triangle(ax,az,ah,bx,bz,bh,ex,ez,eh){
  if(bz<az){let t=ax;ax=bx;bx=t;t=az;az=bz;bz=t;t=ah;ah=bh;bh=t}
  if(ez<az){let t=ax;ax=ex;ex=t;t=az;az=ez;ez=t;t=ah;ah=eh;eh=t}
  if(ez<bz){let t=bx;bx=ex;ex=t;t=bz;bz=ez;ez=t;t=bh;bh=eh;eh=t}
  const start=max(0,ceil(az)),stop=min(size,ceil(ez))
  if(start>=stop||max(ax,bx,ex)<0||min(ax,bx,ex)>=size)return
  const x1=bx-ax,z1=bz-az,x2=ex-ax,z2=ez-az,det=x1*z2-x2*z1
  if(abs(det)<.001)return
  const slope=((bh-ah)*z2-(eh-ah)*z1)/det
  const rise=(x1*(eh-ah)-x2*(bh-ah))/det
  const left=x2/z2,upper=x1/max(.0001,z1),lower=(ex-bx)/max(.0001,ez-bz)
  for(let z=start;z<stop;z++){
   const l=ax+(z-az)*left,r=z<bz?ax+(z-az)*upper:bx+(z-bz)*lower
   const lo=max(0,ceil(min(l,r))),hi=min(size,ceil(max(l,r)))
   let h=ah+(lo-ax)*slope+(z-az)*rise
   for(let k=z*size+lo,end=z*size+hi;k<end;k++,h+=slope){
    if(h>data[k])data[k]=min(255,round(h))
   }
  }
 }
 function level(a,indices,lo,hi,ends){
  const x=(hi*dx-cx)*scale+size/2-.5,z=(hi*dz-cz)*scale+size/2-.5
  for(let i=0;i<indices.length;i+=3){
   const j=indices[i]*2,k=indices[i+1]*2,l=indices[i+2]*2
   triangle(a[j]*scale+x,a[j+1]*scale+z,hi,a[k]*scale+x,a[k+1]*scale+z,hi,
    a[l]*scale+x,a[l+1]*scale+z,hi)
  }
  const u=(lo-hi)*dx*scale,v=(lo-hi)*dz*scale
  let start=0,ring=0
  while(start<a.length){
   const end=ends?ends[ring++]*2:a.length
   for(let i=start,j=end-2;i<end;j=i,i+=2){
    const X=a[i]*scale+x,Z=a[i+1]*scale+z,U=a[j]*scale+x,V=a[j+1]*scale+z
    triangle(X,Z,hi,U,V,hi,X+u,Z+v,lo)
    triangle(X+u,Z+v,lo,U,V,hi,U+u,V+v,lo)
   }
   start=end
  }
 }
 function block(b){
  if(b[7])return
  const ground=groundAt(b[5],b[6])
  const h=ground+(b.peak??b[1])*.1,{left,right,top,bottom}=b.bounds
  if(left+min(0,dx*h)>cx+range||right+max(0,dx*h)<cx-range||
    top+min(0,dz*h)>cz+range||bottom+max(0,dz*h)<cz-range)return
  if(b.canopy){
   level(b[3],b[4],ground+b.canopy.eave-.22,ground+b.canopy.top)
   return
  }
  level(b[3],b[4],ground+(b.floor?.ceiling??b[2]*.1),ground+b[1]*.1)
  if(b.tiers)for(const t of b.tiers)level(t.a,t.tri,ground+t.bottom,ground+t.top,t.ends)
 }
 function ribbon(x,z,u,v,len,h,t,width){
  if(max(h,t)<1.4||abs(x-cx)>range+80||abs(z-cz)>range+80)return
  h+=groundAt(x,z)
  t+=groundAt(x+u*len,z+v*len)
  const w=width*scale
  const a=(x+dx*h-cx)*scale+size/2-.5,b=(z+dz*h-cz)*scale+size/2-.5
  const c=(x+u*len+dx*t-cx)*scale+size/2-.5,d=(z+v*len+dz*t-cz)*scale+size/2-.5
  const p=-v*w,q=u*w
  triangle(a-p,b-q,h,a+p,b+q,h,c+p,d+q,t)
  triangle(a-p,b-q,h,c+p,d+q,t,c-p,d-q,t)
 }
 function update(x,z,tone){
  if(abs(x-cx)<80&&abs(z-cz)<80&&mode===tone)return false
  cx=round(x/96)*96;cz=round(z/96)*96
  mode=tone
  ;[dx,dz]=directions[mode]
  uniforms.set([cx,cz,dx,dz])
  data.fill(0)
  // Query by footprint, including large buildings spanning several tiles.
  const seen=new Set()
  for(let i=floor((cx-range-max(0,dx*320))/cellSize);i<=floor((cx+range-min(0,dx*320))/cellSize);i++)
   for(let j=floor((cz-range-max(0,dz*320))/cellSize);j<=floor((cz+range-min(0,dz*320))/cellSize);j++){
    for(const b of db.solids.get(key(i,j))||[]){
     if(seen.has(b))continue
     seen.add(b);block(b)
    }
   }
  nearby(cx,cz,o=>{
   for(const [id,X,Z,u,v,len,h,t] of o.r)if(h>1||t>1)ribbon(X,Z,u,v,len,h,t,db.roads[id][1]*.05+.33)
   for(const [kind,X,Z,u,v,,h,w,flags,t] of o.f){
    if(kind<3)continue
    const len=Math.hypot(u,v),roof=flags&1?2.61:0
    if(len>.05)ribbon(X,Z,u/len,v/len,len,h+roof,t+roof,w*.5)
   }
   for(const [,X,Z,u,v] of o.rail){
    const len=Math.hypot(u,v)
    if(len>.05)ribbon(X,Z,u/len,v/len,len,8.62,8.62,2.34)
   }
  },2)
  return true
 }
 return {data,size,uniforms,update}
}
