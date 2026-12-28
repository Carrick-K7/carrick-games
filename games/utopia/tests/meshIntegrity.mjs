// These modules register the meshes used by the production renderer.
// Catch wrapped negative indices, incomplete row offsets and NaN normals
// before they reach a driver or a software fallback.
import assert from 'node:assert/strict'
import { shapes } from '../src/kit.ts'
import { quilt } from '../src/quilt.ts'
import { pillow } from '../src/bedroom.ts'
import { scalp } from '../src/portrait.ts'
import { laces, outsole, sock, upper } from '../src/footwear.ts'
import { fabric } from '../src/parasol.ts'
import '../src/residents.ts'
import '../src/architecture.ts'

let vertices=0, triangles=0
const used = new Set([quilt,pillow,scalp,laces,outsole,sock,upper])
for(const [id,g] of Object.entries(shapes)) {
  const p=g.attributes.position
  assert(p.count>0,id)
  vertices+=p.count
  for(const key of ['position','normal','uv']){
    const attr=g.attributes[key]
    if(!attr)continue
    assert.equal(attr.count,p.count,id+'/'+key)
    for(let i=0;i<attr.array.length;i++)if(!Number.isFinite(attr.array[i]))assert.fail(id+'/'+key+'/'+i)
  }
  const count=g.index?.count??p.count
  assert.equal(count%3,0,id)
  triangles+=count/3
  const indices=used.has(id)?new Set():undefined
  if(g.index){
    for(let i=0;i<count;i++){
      const index=g.index.getX(i)
      if(!(index>=0&&index<p.count&&Number.isInteger(index)))assert.fail(id+' invalid index '+index+' / '+p.count)
      indices?.add(index)
    }
  }
  if(indices){
    used.delete(id)
    if(id===quilt)assert.equal(indices.size,p.count,'incomplete quilt rows')
  }
}
assert.equal(used.size,0)
console.log('PASS registered mesh indices, vertex channels and quilt coverage', Object.keys(shapes).length, vertices, triangles)

// Four alternating panels have two sides. Every seam must meet its next
// neighbour when the same geometry is rotated through one eighth turn.
const canopy = shapes[fabric]
const { position, uv, normal } = canopy.attributes
const panel = position.count / 8
const stride = Array.from(uv.array).findIndex((n,i)=>i%2 && n>0) >> 1
assert(stride>2 && panel%stride===0)
for(let i=0;i<panel*4;i++){
  for(let j=0;j<3;j++){
    const offset=3*(i+panel*4)+j, vertex=3*i+j
    assert.equal(position.array[vertex],position.array[offset])
    assert(Math.abs(normal.array[vertex]+normal.array[offset])<1e-6)
  }
  if(i%stride)continue
  const v=i+stride-1
  const x=position.getX(i), z=position.getZ(i)
  assert(Math.abs((x-z)*Math.SQRT1_2-position.getX(v))<1e-6)
  assert(Math.abs((x+z)*Math.SQRT1_2-position.getZ(v))<1e-6)
  assert.equal(position.getY(i),position.getY(v))
  assert.equal(uv.getX(i),0)
  assert.equal(uv.getX(v),1)
}
console.log('PASS matching umbrella seams and both sides of the canopy', panel*4)
