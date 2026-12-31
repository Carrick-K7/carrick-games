import assert from 'node:assert/strict'
import {weighted} from '../dist/skin.js?v=2.22.49'
import * as T from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'
const {meshes}=await loadArt(),twoSided=new T.MeshBasicMaterial({side:T.DoubleSide})
const {Vector3:V}=T
for(const level of [1,2]){
 const rows=meshes['recon'+level]
 const part=(joint,mat)=>new T.Mesh(rows.find(o=>o.part===joint&&o.material===mat).g,twoSided)
 const shoulder=part('chest','uniform'),belt=part('pelvis','uniform')
 const groups=weighted(rows),points=[]
 for(const name of ['cloth','rubber','weave'])assert.equal(groups.filter(g=>g.material===name).length,1)
 for(const joint of ['chest','pelvis']){
  const bag=part(joint,'cloth'),flap=part(joint,'weave'),tab=part(joint,'rubber')
  const chunks=bag.geometry.userData.chunks
  // Three on the front, two on the sides and two on the belt.
  assert.equal(chunks.length/8,joint==='chest'?5:2)
  for(let i=0;i<chunks.length;i+=8){
   const [x,y,z]=chunks.slice(i,i+3)
   const n=new V(Math.sign(x),0,0)
   if(z<-.12)n.set(0,0,-1)
   const centre=new V(x,y,z)
   const p=centre.clone().addScaledVector(n,.2),ray=new T.Raycaster(p,n.clone().negate(),0,.36)
   const layers=(mesh,r=ray)=>r.intersectObject(mesh).map(a=>a.distance)
   const back=Math.max(...layers(bag)),surface=Math.min(...layers(joint==='chest'?shoulder:belt))
   const top=new T.Raycaster(p.clone().add(new V(0,.036,0)),n.clone().negate(),0,.36)
   const body=Math.min(...layers(bag,top)),lip=Math.min(...layers(flap,top))
   const clip=level===2?Math.min(...layers(tab)):0
   const outside=Math.min(...layers(bag))
   // Keep the back anchored and the visible panel proud of the carrier.
   assert(surface<back-.002&&surface>outside+.019,joint+' backing '+x)
   assert(body>lip+.003&&body<lip+.017,joint+' flap '+x)
   if(level===2)assert(clip<outside-.004&&clip>outside-.022,joint+' buckle '+x)
   points.push(1000*(surface-outside))
  }
 }
 console.log('Carrier and belt',level,points.length,'visible depth in mm',Math.min(...points),Math.max(...points))
}
