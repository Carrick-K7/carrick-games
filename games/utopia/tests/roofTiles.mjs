import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { PNG } from 'playwright-core/lib/utilsBundle'
import { shapes, distantCanopies, tiledRoofs } from '../src/kit.ts'
import { hipTiles, westTiles, eastTiles } from '../src/roofTiles.ts'

const { width, height, data } = PNG.sync.read(readFileSync(new URL('../src/kilnSurface.png',import.meta.url)))
assert.deepEqual([width,height],[2048,2048])
for(const channel of [0,1,2]){
  let sum=0,sq=0,min=255,max=0
  for(let i=channel;i<data.length;i+=4){
    const c=data[i]
    sum+=c
    sq+=c*c
    min=Math.min(c,min)
    max=Math.max(c,max)
  }
  const count=width*height, mean=sum/count
  assert(Math.abs(mean-(channel===0?.582*255:128))<.5)
  assert(Math.sqrt(sq/count-mean*mean)>(channel===0?12:6))
  assert(min>0 && max<255)
}
for(let i=0;i<width;i++){
  assert.equal(data[4*i],data[4*(i+width*(height-1))])
  assert.equal(data[4*i*width],data[4*((i+1)*width-1)])
}

// The horizontal projected area must cover each sloping deck exactly.
// Normal tests catch unused cut vertices at hip corners as well as flips.
const root=.706*Math.SQRT1_2
const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()
let triangles=0, total=0
for(const key of [hipTiles,westTiles,eastTiles]){
  const hip=key===hipTiles
  assert(tiledRoofs.has(key))
  const reduced=distantCanopies.get(key)
  assert(shapes[reduced].index.count*10<shapes[key].index.count)
  for(const id of [key,reduced]){
    const mesh=shapes[id], {position:p,normal:n,uv}=mesh.attributes
    assert.equal(new Set(mesh.index.array).size,p.count)
    let area=0
    for(let i=0;i<p.count;i++){
      assert(Math.abs(a.fromBufferAttribute(n,i).length()-1)<1.e-5)
      a.fromBufferAttribute(p,i)
      const h=hip?(a.y-.5+Math.max(Math.abs(a.x),Math.abs(a.z))/root)*1.67:a.y-.0595
      assert(h>=.0009 && h<.0321, 'tile through deck or ridge '+id)
      assert(uv.getX(i)>-1e-5 && uv.getX(i)<=(hip?30:26))
      assert(uv.getY(i)>-1e-5 && uv.getY(i)<=(hip?17:8))
    }
    for(let i=0;i<mesh.index.count;i+=3){
      a.fromBufferAttribute(p,mesh.index.getX(i))
      b.fromBufferAttribute(p,mesh.index.getX(i+1)).sub(a)
      c.fromBufferAttribute(p,mesh.index.getX(i+2)).sub(a)
      b.cross(c)
      assert(b.y>=0 && b.lengthSq()>1.e-23)
      area+=.5*b.y
      triangles++
    }
    assert(Math.abs(area-(hip?4*root*root:1))<1e-6)
    total+=p.count
  }
}
console.log('PASS fired clay channels, relief, hip clipping, coverage, normals and reduced tiles', {total,triangles})
