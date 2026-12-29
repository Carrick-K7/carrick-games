// Optional offline A/B proof. Use the current tile builders for BOTH
// implementations. No snapshot files are written or edited by this check.
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const old=readFileSync(process.argv[2])
assert.equal(createHash('sha256').update(old).digest('hex'),
 'e6b940cf1bde57fda4dd2fecda1c30f4bbf167a8157bcccc48449a973f949e1a',
 'Use the 2.12.0 sg-hills.js as the reference.')
const target=new URL('../../dist/sg-hills.js',import.meta.url).href
const key=Symbol.for('Reality.terrainProof')
const signature='export function terrainMesh(batch){'
const hook=registerHooks({load(url,context,next){
 if(url===target+'?reference')return {format:'module',source:old,shortCircuit:true}
 const result=next(url,context)
 if(url!==target)return result
 const s=result.source.toString()
 assert.equal(s.split(signature).length,2)
 return {...result,source:s.replace(signature,
  'export function terrainMesh(batch){globalThis[Symbol.for("Reality.terrainProof")](batch,build)}\nfunction build(batch){')}
}})
await import('../service-check.mjs')
const {terrainMesh:original}=await import(target+'?reference')
const {createWorld,visitStreetMeshes,districtBounds}=await import('../../dist/sg-world.js')
const {setCollector}=await import('../../dist/render.js')
const {hillsNear}=await import('../../dist/sg-relief.js')
const {tiles,cellSize}=await import('../../dist/sg-net.js')
hook.deregister()
const digest=createHash('sha256')
let batches=0,vertices=0
globalThis[key]=(batch,build)=>{
 const copy=new Map(Array.from(batch,([k,a])=>[k,a.slice()]))
 original(copy)
 build(batch)
 batches++
 assert.deepEqual([...batch.keys()],[...copy.keys()])
 const {bounds}=districtBounds(batch)
 let slot=0
 for(const [material,a] of batch){
  const b=copy.get(material)
  assert(a.length===b.length&&a.length%24===0)
  if(!a.length)continue
  const payload=Buffer.from(new Float64Array(a).buffer)
  assert(payload.equals(Buffer.from(new Float64Array(b).buffer)),batches+'/'+material)
  digest.update(payload)
  const {x,y,z,r}=bounds[slot++]
  for(let i=0;i<a.length;i+=8){
   const dx=Math.fround(a[i])-x,dy=Math.fround(a[i+1])-y,dz=Math.fround(a[i+2])-z
   assert(dx*dx+dy*dy+dz*dz<r*r,'GPU vertex outside its conservative bound')
   vertices++
  }
 }
 assert.equal(slot,bounds.length)
}
const selected=[...tiles.values()].filter(o=>hillsNear(o.x,o.z,Math.max(o.radius||0,cellSize)))
setCollector(batch=>{batch.clear();return {}})
try{
 createWorld()
 visitStreetMeshes(selected,()=>{})
}finally{
 setCollector(null)
 delete globalThis[key]
}
assert(selected.length>0&&batches>=selected.length&&vertices>0)
console.log({total:tiles.size,selected:selected.length,batches,vertices,digest:digest.digest('hex')})
