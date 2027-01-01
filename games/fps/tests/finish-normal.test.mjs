import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {finish} from '../dist/finish.js?v=2.22.63'

// The rack and the field both rely on the same seven relief generators.
// Only the texture transform changes on the second UV set of an atlas.
const families=[
 ['cloth','uniform'],['weave'],['rubber'],
 ['metal','rescue','airframe','blued','silver','painted','edge'],
 ['walnut'],['soft'],['shellac']
]
const m=Object.fromEntries(families.flat().map(key=>[key,new T.MeshStandardMaterial()]))
finish(m)
const sources=new Set()
let texels=0
for(const family of families){
 const key=family[0],surface=m[key]
 const side=key==='weave'||key==='rubber'?256:512
 for(const pass of ['normalMap','roughnessMap']){
  const tex=surface[pass]
  assert(tex.isDataTexture&&tex.generateMipmaps&&tex.version>0)
  assert.equal(tex.colorSpace,T.NoColorSpace)
  assert.equal(tex.wrapS,T.RepeatWrapping);assert.equal(tex.wrapT,T.RepeatWrapping)
  assert.equal(tex.image.width,side);assert.equal(tex.image.height,side)
  assert.equal(tex.image.data.byteLength,4*side*side)
  sources.add(tex.source)
  for(const member of family){
   const t=m[member][pass]
   assert.equal(t.source,tex.source)
   assert.equal(t.channel,+['rescue','airframe','uniform'].includes(member))
   assert.equal(m[member].bumpMap,null)
  }
 }
 const normal=surface.normalMap.image.data,rough=surface.roughnessMap.image.data
 let low=255,high=0,tilted=0
 // Components are stored as 128 + 127*n, truncated to bytes. The
 // length of the rounding vector must stay below sqrt(3) code values.
 const min=(127-Math.sqrt(3))**2,max=(127+Math.sqrt(3))**2
 for(let i=0;i<normal.length;i+=4){
  const x=normal[i]-128,y=normal[i+1]-128,z=normal[i+2]-128
  const length2=x*x+y*y+z*z
  if(z<=0||length2<min||length2>max||normal[i+3]!==255)
   assert.fail(key+' has invalid tangent normal at '+i/4)
  if(rough[i]!==255||rough[i+2]!==255||rough[i+3]!==255)
   assert.fail(key+' roughness leaked outside the green channel at '+i/4)
  if(x*x+y*y>4)tilted++
  low=Math.min(low,rough[i+1]);high=Math.max(high,rough[i+1])
 }
 assert(tilted>side*side*.5&&high-low>12,key+' lost surface variation')
 texels+=side*side
}
assert.equal(sources.size,14)
assert.equal(texels,1441792)
console.log(texels,'normal and roughness pairs checked across',Object.keys(m).length,'materials.')
