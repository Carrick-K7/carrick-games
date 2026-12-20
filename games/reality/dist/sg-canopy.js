// Model single-storey public shelters separately from solid buildings.
// All points here use the same coordinates as pedestrian collision tests.
import {canopyData} from './sg-canopy-data.js'
const {hypot,atan2,max,min,ceil,abs}=Math
const records=new Map(canopyData.map(([i,...v])=>[i,v]))
export function canopy(b,i,inside){
 const rec=records.get(i)
 if(!rec||b[7]||b.source||b.passage||b[2])return
 const [osm,kind,height,flags]=rec,a=b[3],x=b[5],z=b[6]
 const transport=kind===1||osm===1497836020
 let edge=0,turn=0,convex=true,radius=Infinity,h=0,midX=0,midZ=0
 const posts=[],sides=[]
 // Place corner posts inside the mapped footprint. Long spans get
 // intermediate supports even if only the endpoints were surveyed.
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  const X=a[j],Z=a[j+1],dx=a[i]-X,dz=a[i+1]-Z,l=hypot(dx,dz)
  if(l<.05)continue
  const mx=(a[i]+X)*.5,mz=(a[i+1]+Z)*.5
  const r=((x-X)*dz-(z-Z)*dx)/l
  if(turn*r<0)convex=false
  if(abs(r)>.02)turn=Math.sign(r)
  radius=min(radius,abs(r))
  const angle=atan2(dz,dx)
  sides.push([mx,mz,l,angle])
  if(l>edge){edge=l;h=angle;midX=mx;midZ=mz}
  const count=ceil(l/5.8)
  for(let n=0;n<count;n++){
   const u=X+dx*n/count,v=Z+dz*n/count
   const d=min(.14,.26/max(.001,hypot(u-x,v-z)))
   const px=u+(x-u)*d,pz=v+(z-v)*d
   if(inside(a,px,pz)&&posts.every(([a,b])=>hypot(px-a,pz-b)>1.82))posts.push([px,pz])
  }
 }
 const peaked=convex&&radius>1.11&&!(flags&8)&&(flags&4||[2,3,4].includes(kind))
 const top=height*.1||(transport?3.24:peaked?4.18:3.02)
 const rise=peaked?min(top-2.58,1.47,radius*.51):0
 const eave=top-max(0,rise)
 const bench=!!(flags&2)&&edge>3.36&&radius>1.45&&inside(a,x,z)?
  {x:midX+(x-midX)*.31,z:midZ+(z-midZ)*.31,h}:null
 return {osm,kind,transport,top,eave,lit:!!(flags&1),bench,posts,sides,x,z}
}
export function canopySolid(c,x,z,y){
 if(y+1.67>c.eave-.225)return true
 if(c.posts.some(([u,v])=>hypot(u-x,v-z)<.29))return true
 const b=c.bench
 if(!b||y>.92)return false
 const u=x-b.x,v=z-b.z,s=Math.sin(b.h),t=Math.cos(b.h)
 return abs(u*t+v*s)<1.36&&abs(v*t-u*s)<.42
}
export function linkCanopy(map,b,stops){
 const c=b.canopy
 if(!c.transport)return
 let radius=13,selected
 for(const [x,z,,,id] of stops){
  if(abs(x-c.x)>13||abs(z-c.z)>13)continue
  const d=hypot(x-c.x,z-c.z)
  if(d<radius){radius=d;selected=id}
 }
 if(selected&&!map.has(selected))map.set(selected,c)
}
