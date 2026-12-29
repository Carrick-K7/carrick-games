// Collect triangles *after* curb trimming and ground transforms. Coordinates
// passed to a test are local metres. Keep only faces intersecting its box.
import {nearby} from '../../dist/sg-net.js'
import {setCollector} from '../../dist/render.js'
import {createWorld,visitStreetMeshes} from '../../dist/sg-world.js'
import {wallCoords} from '../../dist/sg-frontage.js'
import {groundAt} from '../../dist/sg-relief.js'

export function streetMesh(building){
 const tiles=new Set()
 nearby(building[5],building[6],o=>{if(o.b.includes(building))tiles.add(o)})
 if(tiles.size!==1)throw Error('Expected one owning district')
 let mesh
 setCollector(batch=>batch)
 try{
  createWorld()
  visitStreetMeshes(tiles,(batch,kind)=>{if(kind==='street')mesh=batch})
 }finally{setCollector(null)}
 if(!mesh)throw Error('Missing street mesh')
 return mesh
}
export function section(mesh,edge,centre,lo,hi,datum){
 const triangles=[]
 const toLocal=(v,i)=>{
  const x=v[i],z=v[i+2],[a,d]=wallCoords(edge,x,z)
  return [a-centre,v[i+1]-(datum??groundAt(x,z)),d]
 }
 for(const [tex,vs] of mesh)for(let i=0;i<vs.length;i+=24){
  const a=toLocal(vs,i),b=toLocal(vs,i+8),c=toLocal(vs,i+16)
  if(lo.some((l,k)=>Math.max(a[k],b[k],c[k])<l||Math.min(a[k],b[k],c[k])>hi[k]))continue
  triangles.push({a,b,c,tex})
 }
 return triangles
}

const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
// Two-sided, matching the game. Retain the material as well as the point
// so an opaque wall or a painted replacement cannot masquerade as a hit.
export function probe(triangles,origin,ray){
 let distance=Infinity,tex
 for(const {a,b,c,tex:id} of triangles){
  const e=diff(b,a),f=diff(c,a),h=cross(ray,f),det=dot(e,h)
  if(Math.abs(det)<1e-10)continue
  const s=diff(origin,a),u=dot(s,h)/det
  if(u< -1e-8||u>1+1e-8)continue
  const q=cross(s,e),v=dot(ray,q)/det
  if(v< -1e-8||u+v>1+1e-8)continue
  const d=dot(f,q)/det
  if(d>1e-6&&d<distance){distance=d;tex=id}
 }
 if(!Number.isFinite(distance))return null
 return {distance,tex,p:origin.map((x,i)=>x+distance*ray[i])}
}
