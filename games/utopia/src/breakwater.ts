import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { type Kit, custom, closeCastings, distantCanopies } from './kit.ts'
import { casting } from './casting.ts'
import rough from './mooring.json' with { type:'json' }
import reduced from './mooringFar.json' with { type:'json' }
import { pi } from './math.ts'

// Local X follows the promenade. Positive local Z points inland.
const walls=new WeakMap<number[][],string>()
export function outline(coast:number[][]){
  const legs=coast.map(([x,z],j)=>{
    const [X,Z]=coast[(j+1)%coast.length]
    const length=Math.hypot(X-x,Z-z)
    return {nx:(z-Z)/length,nz:(X-x)/length,length}
  })
  let distance=0
  return coast.map(([x,z],j)=>{
    const a=legs[(j+legs.length-1)%legs.length],b=legs[j]
    const m=1+a.nx*b.nx+a.nz*b.nz
    const p={x,z,dx:(a.nx+b.nx)/m,dz:(a.nz+b.nz)/m,distance,length:b.length}
    distance+=b.length
    return p
  })
}
type Course=[number,number][] // z inset and elevation
const section:Course=[
  [-.81,-1.42],[-.85,-1.36],[-.85,-.133],[-.825,-.106],
  [-.825,-.077],[-.872,-.057],[-.872,-.014],[-.843,.015],
  [.835,.015],[.85,-.008],[.85,-1.42],
]
const cap:Course=[
  [-.078,-.231],[-.099,-.098],[-.095,.028],[-.115,.059],
  [-.115,.097],[-.093,.12],[.093,.12],[.115,.097],[.115,.059],
  [.091,.026],[.095,-.098],[.078,-.231],
]
function course(path:ReturnType<typeof outline>,profile:Course,loop:boolean){
  const a:number[]=[],uv:number[]=[],indices:number[]=[]
  function vertex(i:number,j:number){
    const p=path[i%path.length],[d,y]=profile[j]
    a.push(p.x+p.dx*d,y,p.z+p.dz*d)
    uv.push(i===path.length?path.at(-1)!.distance+path.at(-1)!.length:p.distance,d)
  }
  for(let j=0;j<profile.length;j++)for(let i=0;i<path.length-(loop?0:1);i++){
    const next=(j+1)%profile.length,first=a.length/3
    vertex(i,j);vertex(i,next);vertex(i+1,next);vertex(i+1,j)
    indices.push(first,first+1,first+2,first,first+2,first+3)
  }
  if(!loop)for(const end of [0,1]){
    const start=a.length/3
    for(let j=0;j<profile.length;j++)vertex(end,j)
    const corners=profile.map(([z,y])=>new T.Vector2(z,y))
    for(const [i,j,k] of T.ShapeUtils.triangulateShape(corners,[])){
      if(end)indices.push(start+i,start+k,start+j)
      else indices.push(start+i,start+j,start+k)
    }
  }
  const mesh=new T.BufferGeometry().setIndex(indices)
    .setAttribute('position',new T.Float32BufferAttribute(a,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh.computeVertexNormals()
  return mesh
}
// A parapet ends in the bisector plane of the two adjacent sections.
// Use the same outline as the wall. Even the shortest cap has two
// independently mitred ends. Leave a 6 mm joint at each end.
export function capStone(path:ReturnType<typeof outline>,j:number,q:number,n:number){
  const a=path[j],b=path[(j+1)%path.length]
  const span=a.length/n,ux=(b.x-a.x)/a.length,uz=(b.z-a.z)/a.length
  const ends=[0,1].map(end=>{
    const i=q+end,edge=i===0?a:i===n?b:null
    const dx=edge?.dx??-uz,dz=edge?.dz??ux
    const along=span*i+(end?-.003:.003)
    return {x:a.x+along*ux-.61*dx,z:a.z+along*uz-.61*dz,dx,dz,
      length:span,distance:a.distance+along}
  })
  return course(ends,cap,false)
}
const runs=new WeakMap<number[][],Map<string,string>>()
export function parapet(k:Kit,coast:number[][],stations:[number,number,number][]){
  if(!stations.length)return
  let cache=runs.get(coast)
  if(!cache)runs.set(coast,cache=new Map())
  const key=stations.join('/')
  let id=cache.get(key)
  if(!id){
    const path=outline(coast)
    const stones=stations.map(([j,q,n])=>capStone(path,j,q,n))
    const cap=mergeGeometries(stones)
    cap.name='promenade-coping'
    id=custom(cap)
    cache.set(key,id)
  }
  k.at().add(id,0,.24,0,1,1,1,0xe2d9bf,[46,2,0,4])
}
export function concrete(k:Kit,coast:number[][]){
  let part=walls.get(coast)
  if(!part){
    part=custom(course(outline(coast),section,true))
    walls.set(coast,part)
  }
  k.at().add(part,0,0,0,1,1,1,0xc5bead,[46,1,0,4])
}
function plate(high:boolean){
  return casting(high?rough:reduced,336,137,'mooring-saddle',bolt=>{
    for(const x of [-122,122])for(const y of [-69,69]){
      bolt(x,y,10,-6,27,high?32:12)
      bolt(x,y,19.8,23,26,high?32:12)
      bolt(x,y,16,26,43,6)
    }
  })
}
export const mooring=plate(true)
export const ring=custom(new T.TorusGeometry(130/298,19/298,16,72))
distantCanopies.set(mooring,plate(false))
distantCanopies.set(ring,custom(new T.TorusGeometry(130/298,19/298,8,56)))
closeCastings.add(mooring)
closeCastings.add(ring)
export const drop=(Math.sqrt(111**2-38**2)+29.5)/2000
export function cleat(k:Kit,x:number){
  const near=k.near
  k.near=true
  // Ring passes through the saddle in the outward-facing wall. The
  // inner radius on each shoulder clears the nominal lip by 0.5 mm.
  k.add(mooring,x,-.217,-.85,.168,.168,.0685,0x697578,[49,-2,0,1],pi)
  k.add(ring,x,-.217-drop,-.893,.149,.149,.149,0x967852,[49,-3,0,1])
  k.near=near
}
