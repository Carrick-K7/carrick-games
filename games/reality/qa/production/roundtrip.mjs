// Read the values actually written to a GLB. Preserve node translations,
// material assignment and parent-space rotations, even for the e6 door.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {stride} from './frame.mjs'
import {open} from './exchange.mjs'
import {encode,decode} from './mesh-codec.mjs'

export function scene(bytes){
 const {doc,stream}=open(bytes)
 const materials=doc.materials.map(({name,extras},id)=>({id,name,source:extras.source}))
 const roots=doc.scenes[doc.scene].nodes
 const nodes=doc.nodes.map(n=>{
  assert(!n.scale&&!n.matrix,'Use rigid nodes, bake scaling before packing')
  return {name:n.name,mesh:n.mesh??null,children:n.children??[],
   at:n.translation??[0,0,0],q:n.rotation??[0,0,0,1]}
 })
 const meshes=doc.meshes.map(m=>({parts:m.primitives.map(p=>{
  assert(p.indices==null)
  return {mat:p.material,values:stream(p)}
 })}))
 return {materials,roots,nodes,meshes}
}

export function compare(model,bytes=encode(model),checkLegacy=true){
 const {meta,unpack,count}=decode(bytes)
 for(const key of ['materials','nodes','roots'])assert.deepEqual(meta[key],JSON.parse(JSON.stringify(model[key])))
 assert.equal(model.meshes.length,meta.meshes.length)
 let normal=0,tangent=0,colour=0,raw=0,total=0,mirrored=0,parts=0
 let local=0
 for(const [m,mesh]of model.meshes.entries()){
  assert.equal(mesh.parts.length,meta.meshes[m].parts.length)
  for(const [k,{mat,values:p}]of mesh.parts.entries()){
   const q=unpack(m,k)
   const r=checkLegacy?unpack(m,k,true):null
   assert.equal(mat,meta.meshes[m].parts[k].mat)
   assert.equal(p.length,q.length)
   assert.equal(meta.meshes[m].parts[k].count,p.length/stride)
   parts++
   for(let i=0,j=0;i<p.length;i+=stride,j+=8){
    total++
    for(let v=0;v<5;v++){
     if(!Object.is(p[i+v],q[i+v])||r&&!Object.is(p[i+v],r[j+v]))throw Error('Position or UV changed')
    }
    if(p[i+14]!==q[i+14])throw Error('Tangent flipped')
    if(p[i+14]<0)mirrored++
    let n=0,t=0,dot=0
    for(let v=0;v<3;v++){
     const h=i+5+v
     colour=Math.max(colour,Math.abs(p[h]-q[h]))
     if(r){
      const c=r[j+5+v]
      const linear=c<=.04045?c/12.92:((c+.055)/1.055)**2.4
      raw=Math.max(raw,Math.abs(linear-p[h]))
     }
     n+=(p[h+3]-q[h+3])**2
     t+=(p[h+6]-q[h+6])**2
     dot+=q[h+3]*q[h+6]
    }
    normal=Math.max(normal,n)
    tangent=Math.max(tangent,t)
    local=Math.max(local,Math.abs(dot))
   }
  }
 }
 assert.equal(total,count)
 const degrees=d=>2*Math.asin(.5*Math.sqrt(d))*180/Math.PI
 normal=degrees(normal)
 tangent=degrees(tangent)
 assert(normal<.01&&tangent<.01&&local<2e-7)
 assert(colour<.000008&&raw<.000008)
 return {bytes:bytes.length,corners:total,parts,mirrored,normal,tangent,maxDot:local,
  colour,legacy:checkLegacy?raw:null,sha256:createHash('sha256').update(bytes).digest('hex')}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [source,out]=process.argv.slice(2)
 if(!source)throw Error('Supply a Reality GLB and optional output filename')
 const model=scene(readFileSync(source)),bytes=encode(model)
 console.log(JSON.stringify(compare(model,bytes)))
 if(out)writeFileSync(out,bytes,{flag:'wx'})
}
