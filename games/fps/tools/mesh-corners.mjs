// Compare the rendered corners of a model across topology-only operations.
// Order matters for material batches, animation and software culling.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {weighted} from '../dist/skin.js'
import {unpack} from '../dist/collection.js'
import {galleryItems} from '../dist/loadout.js'
export function corners(g){
 const ids=g.index.array,p=g.attributes.position.array
 const keys=Object.keys(g.attributes).sort().filter(k=>k!=='uv'&&k!=='uv1')
 const streams=keys.map(k=>g.attributes[k])
 const digest=createHash('sha256'),mapped=createHash('sha256')
 digest.update(JSON.stringify(keys.map((k,i)=>[k,streams[i].itemSize,streams[i].normalized])))
 const size=streams.reduce((n,a)=>n+a.itemSize,0)
 let triangles=0,dropped=0
 for(let k=0;k<g.userData.chunks.length;k+=8){
  const bounds=g.userData.chunks.subarray(k,k+4)
  const start=g.userData.chunks[k+6],n=g.userData.chunks[k+7]
  const data=new Float32Array(size*n),uv=new Float32Array(2*n)
  let length=0,u=0
  for(let i=start;i<start+n;i+=3){
   const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
   const r=p[c]-p[a],s=p[c+1]-p[a+1],t=p[c+2]-p[a+2]
   if(x*s===y*r&&y*t===z*s&&z*r===x*t){dropped++;continue}
   triangles++
   for(let j=i;j<i+3;j++){
    const v=ids[j]
    for(const {array,itemSize} of streams)for(let d=0;d<itemSize;d++)data[length++]=array[v*itemSize+d]
    uv[u++]=g.attributes.uv.array[2*v]
    uv[u++]=g.attributes.uv.array[2*v+1]
   }
  }
  if(length){
   digest.update(String(length)).update(bounds).update(data.subarray(0,length))
   mapped.update(String(u)).update(uv.subarray(0,u))
  }
 }
 return {triangles,dropped,geometry:digest.digest('hex'),uv:mapped.digest('hex')}
}

export function traceSurfaces(){
 const parts={},skins={}
 let removed=0,active=0
 for(const pack of ['kit','recon','arms','addons','atlas','flight',...galleryItems.map(i=>'portrait'+i)]){
  const data=readFileSync(new URL('../dist/art/'+pack+'.bin',import.meta.url))
  const meshes=unpack(Uint8Array.from(gunzipSync(data)).buffer)
  for(const [name,rows] of Object.entries(meshes)){
   for(const {part,material,g} of rows){
    const key=[pack,name,part,material].join('/')
    assert(!(key in parts),'Duplicated record '+key)
    const trace=parts[key]=corners(g)
    active+=trace.triangles;removed+=trace.dropped
   }
   if(/^recon[012]$/.test(name))for(const {g,material} of weighted(rows))
    skins[name+'/'+material]=corners(g)
  }
 }
 return {schema:1,active,removed,parts,skins}
}

export function matchSurfaces(a,b){
 assert.equal(a.schema,b.schema)
 assert.equal(a.active,b.active)
 const changes=[]
 for(const group of ['parts','skins']){
  assert.deepEqual(Object.keys(a[group]),Object.keys(b[group]),group+' draw order')
  for(const [name,src] of Object.entries(a[group])){
   const dst=b[group][name]
   assert.equal(dst.triangles,src.triangles,name+' face count')
   assert.equal(dst.geometry,src.geometry,name+' visible geometry, material or skin')
   assert(dst.dropped<=src.dropped,name+' collapsed faces')
   if(group==='parts'&&dst.uv!==src.uv)changes.push(name)
  }
 }
 return {active:b.active,removed:a.removed-b.removed,remaining:b.removed,parts:Object.keys(b.parts).length,
  skins:Object.keys(b.skins).length,uv:changes}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const file=process.argv[2]
 const report=traceSurfaces()
 console.log(JSON.stringify(file?matchSurfaces(JSON.parse(readFileSync(file)),report):report,null,1))
}
