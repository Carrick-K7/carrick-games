import assert from 'node:assert/strict'
import {tiles,cell} from '../dist/sg-net.js'
import {setCollector} from '../dist/render.js'
import {createWorld,visitStreetMeshes} from '../dist/sg-world.js'
import {groundAt} from '../dist/sg-relief.js'

// Probe vertical levels in the same triangles used for a close view.
// Input points carry a tile of origin, since station roofs may extend
// beyond its edge. Sample height relative to local terrain.
export function profiles(pick){
 const selected=new Map()
 setCollector(a=>a)
 try{
  createWorld()
  const projections=pick()
  for(const p of projections){
   const origin=p.origin||p
   const tile=tiles.get(cell(origin.x,origin.z))
   assert(tile)
   if(!selected.has(tile))selected.set(tile,[])
   p.y=groundAt(p.x,p.z)
   p.heights=[]
   selected.get(tile).push(p)
  }
  let i=0
  visitStreetMeshes(new Set(selected.keys()),(mesh,kind)=>{
   if(kind==='landmark'){mesh.clear();return}
   if(kind!=='street')return
   const points=[...selected.values()][i++]
   for(const a of mesh.values())for(let j=0;j<a.length;j+=24){
    const x=a[j],z=a[j+2],u=a[j+8]-x,v=a[j+10]-z,U=a[j+16]-x,V=a[j+18]-z
    const det=u*V-v*U
    if(Math.abs(det)<1e-6)continue
    for(const p of points){
     const dx=p.x-x,dz=p.z-z,b=(dx*V-dz*U)/det
     if(b<-.0001||b>1.0001)continue
     const c=(dz*u-dx*v)/det
     if(c<-.0001||b+c>1.0001)continue
     const h=a[j+1]*(1-b-c)+a[j+9]*b+a[j+17]*c-p.y
     p.heights.push(+h.toFixed(3))
    }
   }
   mesh.clear()
  })
  return projections.map(({x,z,key,expected,heights})=>({x,z,key,expected,heights:[...new Set(heights)].sort((a,b)=>a-b)}))
 }finally{setCollector(null)}
}
