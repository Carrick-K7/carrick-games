import {db} from './vehicles-scene.mjs'
import {shelters} from '../dist/sg-kerbs.js'
const {min,max,floor}=Math
// Spatial hash of the real ground mesh, including individual holes.
// Check stratified samples against dry() during the same run.
const cells=new Map(),scale=1/60,base=65536
const address=(x,z)=>floor(x*scale)+floor(z*scale)*base
for(const [id,a,t]of db.ground){
 if(id!==0&&id!==5)continue
 for(let j=0;j<t.length;j+=3){
  const k=2*t[j],l=2*t[j+1],m=2*t[j+2]
  const x=a[k],z=a[k+1],X=a[l],Z=a[l+1],u=a[m],v=a[m+1]
  const tri=[id,x,z,X,Z,u,v]
  for(let b=floor(min(z,Z,v)*scale);b<=floor(max(z,Z,v)*scale);b++){
   for(let c=floor(min(x,X,u)*scale);c<=floor(max(x,X,u)*scale);c++){
    const i=b*base+c
    if(!cells.has(i))cells.set(i,[])
    cells.get(i).push(tri)
   }
  }
 }
}
function onLand(x,z){
 let land=false
 for(const [id,a,b,c,d,e,f]of cells.get(address(x,z))||[]){
  if(!id&&land)continue
  const p=(c-a)*(z-b)-(d-b)*(x-a),q=(e-c)*(z-d)-(f-d)*(x-c),r=(a-e)*(z-f)-(b-f)*(x-e)
  if((p>=0&&q>=0&&r>=0)||(p<=0&&q<=0&&r<=0)){
   if(id)return false
   land=true
  }
 }
 return land
}
const stops=new Set()
for(const {x,z} of [...shelters,{x:3834,z:5321}]){
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)stops.add(address(x,z)+a+b*base)
}
export {address,stops,onLand}
