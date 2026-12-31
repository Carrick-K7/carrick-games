import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {unpack} from '../dist/collection.js?v=2.22.52'
import {header} from '../tools/packing.mjs'
import {cleanSurface} from '../tools/mesh.mjs'

const binary=data=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
const open=name=>unpack(binary(gunzipSync(readFileSync(new URL('../dist/art/'+name+'.bin',import.meta.url)))))
const kit=open('kit'),field=open('field-kit')
const minimum={1:[5,5],3:[5,10],6:[5,6],13:[11,14],14:[9,11],15:[9,11],
 16:[10,11],17:[6,7],18:[10,12],19:[6,7],20:[5,7]}
const tags=a=>a?a.array:null
let spanCount=0,triangles=0
for(const [key,rows] of Object.entries(kit)){
 const id=Number(key.slice(4,-2))
 assert.equal(field[key].length,rows.length)
 for(let i=0;i<rows.length;i++)assert.deepEqual(tags(field[key][i].g.attributes.finishBand),tags(rows[i].g.attributes.finishBand))
 for(const [level,parts] of [rows,open('portrait'+id)['gear'+id+'_2']].entries()){
  const seen=new Set()
  for(const {part,material,g} of parts){
   const band=g.attributes.finishBand
   if(['drum','support','footL','footR','factoryLens'].includes(part))assert(!band,key+' '+part)
   if(!band)continue
   assert(minimum[id]&&['blued','shellac','walnut'].includes(material),key+' '+material)
   assert(band.normalized&&band.array instanceof Uint8Array)
   assert.equal(band.count,g.attributes.position.count)
   const a=band.array,chunks=g.userData.chunks
   let n=0
   for(let k=0;k<chunks.length;k+=8){
    assert.equal(chunks[k+4],n)
    const end=n+chunks[k+5],offset=3*n
    const lo=a[offset],mid=a[offset+1],hi=a[offset+2]
    assert(lo<=mid&&mid<=hi&&(!mid||lo>=20))
    if(mid){
     seen.add(lo*65536+mid*256+hi)
     triangles+=chunks[k+7]/3
     spanCount++
    }
    while(n<end){
     assert(a[3*n]===lo&&a[3*n+1]===mid&&a[3*n+2]===hi)
     n++
    }
   }
   assert.equal(n,band.count)
  }
  assert(seen.size>=(minimum[id]?.[level]??0),key+' distinct finishes')
  if(id===14&&level===1){
   // Bare steel, anodized body, checkered polymer and the white inlay.
   for(const rgb of [[70,79,87],[90,113,147],[149,167,173],[166,166,166]])
    assert(seen.has(rgb[0]*65536+rgb[1]*256+rgb[2]),rgb.join('/'))
  }
 }
}
// The centre chunk vanishes during quantisation. The two survivors
// have the same response and can share a run without welding the seams.
const points=Buffer.alloc(9*16)
for(const k of [0,6]){
 points.writeInt16LE(1,(k+1)*16)
 points.writeInt16LE(1,(k+2)*16+2)
}
const indices=Uint32Array.from({length:9},(_,n)=>n)
const pieces=Float32Array.from([0,3,6].flatMap(n=>[0,0,0,1,n,3,n,3]))
const [p,f,c,r]=cleanSurface(points,indices,pieces,[0x243548,0x173361,0x243548])
assert.deepEqual(r,[2,0x243548])
const sample=runs=>unpack(binary(Buffer.concat([
 header([['probe','body','blued',p.length/16,f.length,c.length,runs]]),
 p,Buffer.from(f.buffer),Buffer.from(c.buffer)
])))
assert.equal(sample(r).probe[0].g.attributes.finishBand.count,6)
for(const runs of [[1],[1,0],[3,0],[2,0x483524],[2,-1],[2,0x1000000],[2.2,0]])
 assert.throws(()=>sample(runs),/surface|finish/)
console.log(spanCount,'calibrated chunks and',triangles,'faces in both detail levels. Field pack identical.')
