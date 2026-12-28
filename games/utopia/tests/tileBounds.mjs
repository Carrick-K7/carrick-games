import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { building } from '../src/architecture.ts'
import { sample } from '../src/city.ts'
import { landscape } from '../src/landscape.ts'
import { referenceBounds } from './boundsReference.mjs'

const material=new T.ShaderMaterial()
const city=new Kit(material,false,true)
const coast=new Kit(material,false,true)
for(const l of sample())building(city,l)
landscape(coast)
let objects=0,tiles=0,variants=0,original=0,candidates=0,clipped=0,removed=0
const layers=[0,0,0,0]
for(const k of [city,coast]){
  k.flush()
  for(const b of k.buckets.values()){
    if(!b.bounds)continue
    const other=referenceBounds(b)
    assert(other.min.distanceTo(b.bounds.min)<.00001&&other.max.distanceTo(b.bounds.max)<.00001)
    tiles++
    objects+=b.mat.length/16
    variants+=[b.full,b.reduced,b.skyline,b.overview].filter(Boolean).length
    for(let i=0;i<b.fx.length;i+=4)assert(![4,22,27].includes(b.fx[i]))
  }
}
assert(objects>20000&&variants>tiles)
for(const [x,z] of [[0,0],[49.25,26.25],[-64,-64],[120,-130],[160,64],[400,-462]]){
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    for(const layer of [1,2,3,4]){
      const c=layer>2?new T.OrthographicCamera(-31,31,31,-31,.01,900):
        new T.PerspectiveCamera(61,i%2?9/16:16/9,.04,1800)
      const distance=layer>2?51:1
      const y=[0,1.28,-3.34,42,25][layer]
      c.position.set(x,y,z)
      c.lookAt(x+Math.cos(a)*distance,layer>2?0:y+.095,z+Math.sin(a)*distance)
      c.updateMatrixWorld()
      const frustum=new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse))
      for(const k of [city,coast]){
        k.detail(c.position,layer===2?0:150)
        k.clip(c,layer)
        for(const b of k.buckets.values()){
          const m=b.mesh
          if(!m?.visible || !b.mat.length || !frustum.intersectsObject(m)) continue
          if(layer===1 && b.shops && !Array.from(b.shops).some(r=>r.visible))continue
          const triangles=m.count*(m.geometry.index?.count??m.geometry.attributes.position.count)/3
          candidates++
          original+=triangles
          if(m.layers.isEnabled(layer))continue
          // A newly rejected tile must lie wholly beyond at least one
          // plane. Test the farthest of its eight corners against each.
          const b0=b.bounds
          assert(b0)
          const corners=[]
          for(const x of [b0.min.x,b0.max.x]) for(const y of [b0.min.y,b0.max.y])
            for(const z of [b0.min.z,b0.max.z])corners.push(new T.Vector3(x,y,z))
          assert(frustum.planes.some(p=>corners.every(v=>p.distanceToPoint(v)<0)))
          layers[layer-1]++
          clipped++
          removed+=triangles
        }
      }
    }
  }
}
assert(layers.every(n=>n>0)&&removed>0)
console.log('PASS static box union and 288 camera passes',
  {tiles,objects,variants,candidates,clipped,layers,original,removed})

const scratch=new Kit(material,false,true)
const pose=new T.Matrix4()
for(const style of [0,4,27,22,0]){
  scratch.reset()
  scratch.at(-.5,0,.5,.7).grade(.388)
  scratch.box(0,0,0,28,.03,.042,0xffddcc,[style,.61,.768,.27])
  scratch.flush()
  const b=Array.from(scratch.buckets.values()).find(b=>b.mat.length)
  if(style)assert.equal(b.bounds,undefined)
  else{
    b.mesh.getMatrixAt(0,pose)
    for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])
      assert(b.bounds.containsPoint(new T.Vector3(x,y,z).applyMatrix4(pose)))
    assert(shapes[b.kind]===shapes.b)
  }
}
console.log('PASS rigid, wind, surf and animated signs reuse one bucket without a stale box')
