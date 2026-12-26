// Street-level regression for the B9TL. All dimensions in metres. Transform
// the rendered triangles into the coach frame before clipping them against
// the chassis, both mirrors and all six tyre contact volumes. A vertex-only
// test misses long kerbs, wire rails and whole walls spanning a corner.
import {nearby} from '../dist/sg-net.js'
import {setCollector} from '../dist/render.js'
import {trees,palms} from '../dist/paint.js'
import {createWorld,visitStreetMeshes} from '../dist/sg-world.js'
import {groundAt,hillFrame} from '../dist/sg-relief.js'

const {min,max,abs,floor,sin,cos}=Math
const cell=8, key=(i,j)=>i+65536*j
const bin=x=>floor(x/cell)
const body=[-1.29,1.29,-6.06,6.06,.155,4.43]
const walker=[-.204,.204,-.204,.204,.224,1.87]
const mirrors=[[-1.6,-1.19,5.64,6.53,1.8,2.7],[1.19,1.6,5.64,6.08,1.8,2.7]]
const wheels=[3.31,-2,-3.42].flatMap(d=>[-1.108,1.108].map(x=>[x-.15,x+.15,d-.3,d+.3,.03,.85]))

export function intersects(poly,box){
 for(let k=0;k<6;k++){
  const axis=k>>1, side=k%2?-1:1, value=box[k]
  let a=poly.at(-1), d=(a[axis]-value)*side
  const keep=[]
  for(const b of poly){
   const e=(b[axis]-value)*side
   if((d<0)!==(e<0)){
    const f=d/(d-e)
    keep.push([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2])])
   }
   if(e>=0)keep.push(b)
   a=b;d=e
  }
  if(!keep.length)return false
  poly=keep
 }
 return true
}
function collision(p,tri){
 const local=[]
 let l=Infinity,r=-Infinity,front=-Infinity,back=Infinity,top=-Infinity,base=Infinity
 for(const q of tri){
  const x=q[0]-p.x,z=q[2]-p.z,y=q[1]-p.alt
  const a=x*p.ax+y*p.ay+z*p.az,b=x*p.bx+y*p.by+z*p.bz,h=x*p.hx+y*p.hy+z*p.hz
  l=min(l,a);r=max(r,a);front=max(front,b);back=min(back,b);top=max(top,h);base=min(base,h)
  local.push([a,b,h])
 }
 if(p.walk){
  if(l>.204||r<-.204||front<-.204||back>.204||top<.224||base>1.87)return
  return intersects(local,walker)?'foot':null
 }
 if(l>1.6||r< -1.6||front< -6.06||back>6.53||top<.03||base>4.43)return
 if(top>=.155&&intersects(local,body))return 'body'
 if(top>=1.8&&front>=5.64&&mirrors.some(box=>intersects(local,box)))return 'mirror'
 if(base<.85&&wheels.some(box=>intersects(local,box)))return 'tyre'
}

export function coachClearance(){
 const grid=new Map(),districts=new Set(),contacts=new Map()
 let samples=0,triangles=0,checked=0,minY=Infinity,maxY=-Infinity
 function sample(pose,run,walk=false){
  const {x,z,elev,h,pitch=0,travel}=pose
  const id=key(bin(x),bin(z))
  if(!grid.has(id)){
   grid.set(id,[])
   nearby(x,z,o=>districts.add(o),2)
  }
  // Static meshes already contain absolute terrain heights. Walkers stand
  // upright. The coach axes follow both the hill and any elevated deck.
  const hill=walk?null:hillFrame(x,elev,z),alt=elev+groundAt(x,z)
  const c=cos(h),s=sin(h),cp=cos(pitch),sp=sin(pitch)
  const axis=hill?.vector||flat
  const [ax,ay,az]=axis(c,0,s),[bx,by,bz]=axis(s*cp,sp,-c*cp),[hx,hy,hz]=axis(-s*sp,cp,c*sp)
  const radius=walk?.204:1.6,length=walk?.204:6.53,height=walk?1.87:4.43
  const dx=radius*abs(ax)+length*abs(bx)+height*abs(hx)
  const dz=radius*abs(az)+length*abs(bz)+height*abs(hz)
  const rise=radius*abs(ay)+length*abs(by)
  const bottom=alt-rise+(walk?.224:.03)*hy,top=alt+rise+height*hy
  grid.get(id).push({x,z,alt,ax,ay,az,bx,by,bz,hx,hy,hz,dx,dz,bottom,top,travel,run,walk})
  minY=min(minY,bottom)
  maxY=max(maxY,top)
  samples++
 }
 function inspect(t,kind,tex){
  triangles++
  const [a,b,c]=t,low=min(a[1],b[1],c[1]),high=max(a[1],b[1],c[1])
  if(low>maxY||high<minY)return
  const x0=min(a[0],b[0],c[0]),x1=max(a[0],b[0],c[0]),
        z0=min(a[2],b[2],c[2]),z1=max(a[2],b[2],c[2])
  // sqrt(1.6² + 6.53² + 4.43²) < 8.06 m including bank and pitch.
  for(let i=bin(x0-8.06);i<=bin(x1+8.06);i++)for(let j=bin(z0-8.06);j<=bin(z1+8.06);j++){
   const poses=grid.get(key(i,j))
   if(!poses)continue
   for(const p of poses){
    if(low>p.top||high<p.bottom||p.x<x0-p.dx||p.x>x1+p.dx||p.z<z0-p.dz||p.z>z1+p.dz)continue
    checked++
    const hit=collision(p,t)
    if(!hit)continue
    const id=[p.run,hit,kind,floor(p.travel/5)].join('/')
    if(!contacts.has(id))contacts.set(id,{run:p.run,hit,kind,tex,travel:p.travel,x:p.x,z:p.z,tri:t})
   }
  }
 }
 function visit(mesh,kind,x=0,y=0,z=0,h=0){
  const s=sin(h),c=cos(h)
  for(const [tex,v] of mesh){
   // Tree sprites include transparent sky. The solid trunks are separate.
   if(trees.includes(tex)||palms.includes(tex))continue
   const point=i=>[x+c*v[i]-s*v[i+2],y+v[i+1],z+c*v[i+2]+s*v[i]]
   for(let i=0;i<v.length;i+=24)inspect([point(i),point(i+8),point(i+16)],kind,tex)
  }
  if(kind==='street'||kind==='landmark')mesh.clear()
 }
 // An underground driving camera renders the dedicated interior alone.
 // Use its actual triangles and the same chassis and mirror tolerances.
 function measureScene(collect){
  setCollector(batch=>batch)
  try{collect(visit)}finally{setCollector(null)}
  return {samples,tiles:districts.size,triangles,checked,contacts:[...contacts.values()].sort((a,b)=>a.travel-b.travel)}
 }
 function measure(additionalMeshes){
  return measureScene(visit=>{
   createWorld()
   visitStreetMeshes(districts,visit)
   additionalMeshes?.(visit)
  })
 }
 return {sample,measure,measureScene,walk:(x,z,elev,travel,run)=>sample({x,z,elev,h:0,travel},run,true)}
}
function flat(x,y,z){return [x,y,z]}
