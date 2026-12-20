// Project the six tyres onto actual rendered lane triangles, including
// clipped polygons near tile boundaries. A centreline height alone cannot
// detect a hole where the inner rear wheel cuts across a curve.
import {nearby} from '../dist/sg-net.js'
import {laneTexture} from '../dist/sg-road.js'
import {createWorld,visitStreetMeshes} from '../dist/sg-world.js'
import {setCollector} from '../dist/render.js'
import {hillFrame} from '../dist/sg-relief.js'
const {min,max,abs,sin,cos,floor}=Math
const cell=x=>floor(x/4),key=(i,j)=>i+65536*j
export function gradeContact(){
 const points=new Map(),tiles=new Set(),centres=new Set()
 let samples=0,triangles=0
 function sample({x,z,elev,h,pitch},travel,line){
  const centre=key(cell(x),cell(z))
  if(!centres.has(centre)){
   centres.add(centre)
   nearby(x,z,o=>tiles.add(o),2)
  }
  const frame=hillFrame(x,elev,z),s=sin(h),c=cos(h)
  for(const d of [3.31,-2,-3.42])for(const r of [-1.108,1.108]){
   const step=d*cos(pitch)
   const wheel=[x+c*r+s*step,elev+d*sin(pitch),z+s*r-c*step]
   const [X,Y,Z]=frame?frame.point(...wheel):wheel
   const id=key(cell(X),cell(Z))
   if(!points.has(id))points.set(id,[])
   points.get(id).push({line,travel,d,r,x:X,z:Z,y:Y,delta:Infinity})
   samples++
  }
 }
 function surface(a,i){
  const x=a[i],y=a[i+1],z=a[i+2],u=a[i+8]-x,v=a[i+10]-z,p=a[i+16]-x,q=a[i+18]-z,det=u*q-v*p
  if(abs(det)<1e-10)return
  const x1=cell(x+max(0,u,p)),z1=cell(z+max(0,v,q))
  triangles++
  for(let j=cell(x+min(0,u,p));j<=x1;j++)for(let k=cell(z+min(0,v,q));k<=z1;k++){
   const group=points.get(key(j,k))
   if(!group)continue
   for(const w of group){
    const X=w.x-x,Z=w.z-z,b=(X*q-Z*p)/det,c=(Z*u-X*v)/det
    if(b< -1e-6||c< -1e-6||b+c>1.000001)continue
    const delta=w.y-(y+(a[i+9]-y)*b+(a[i+17]-y)*c)
    if(abs(delta-.03)<abs(w.delta-.03))w.delta=delta
   }
  }
 }
 function measure(){
  setCollector(a=>a)
  try{
   createWorld()
   visitStreetMeshes(tiles,(mesh,kind)=>{
    if(kind==='street')for(const [tex,a] of mesh)if(laneTexture(tex)){
     for(let i=0;i<a.length;i+=24)surface(a,i)
    }
    if(kind==='street'||kind==='landmark')mesh.clear()
   })
  }finally{setCollector(null)}
  let high=-Infinity,low=Infinity
  const gaps=[]
  for(const group of points.values())for(const p of group){
   if(!Number.isFinite(p.delta)||p.delta<-.01||p.delta>.075)gaps.push(p)
   else{low=min(low,p.delta);high=max(high,p.delta)}
  }
  return {samples,tiles:tiles.size,triangles,low,high,gaps}
 }
 return {sample,measure}
}
