import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Box3, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { Kit, shapes, woodyDetail, distantCanopies, horizonCanopies } from '../src/kit.ts'
import { shrub, tree, palm } from '../src/botany.ts'
import { hedge, shrubs, shopTrough } from '../src/hedges.ts'
import { litter, scatter, shelter, valleyFloor } from '../src/litter.ts'
import { rand } from '../src/math.ts'
import { avenues } from '../src/avenues.ts'
import { edges } from '../src/map.ts'
import { nearest } from '../src/curves.ts'
import { BlockGrid } from '../src/street.ts'
import { flowering } from '../src/meadow.ts'

assert.equal(new Set(shrubs).size,6)
const lengths=[], seen=new Set(), sizes=new Set()
let joints=0, sheets=0, triangles=0
for(const id of shrubs){
  const counts=[]
  for(const [level,version] of [horizonCanopies.get(id),distantCanopies.get(id),id].entries()){
    const {index,attributes:{position:p,normal:n,uv:u}}=shapes[version]
    const shell=level===0?26:level===1?74:290
    const edges=new Set(), attached=new Set()
    const a=new Vector3(),b=a.clone(),c=a.clone()
    let volume=0
    for(let i=0;i<index.count;i+=3){
      triangles++
      const v=index.array.slice(i,i+3)
      a.fromBufferAttribute(p,v[0])
      b.fromBufferAttribute(p,v[1])
      c.fromBufferAttribute(p,v[2])
      const face=b.clone().sub(a).cross(c.clone().sub(a))
      assert(face.lengthSq()>1e-17)
      if(v.every(j=>j<shell)){
        volume+=a.dot(face)/6
        for(let k=0;k<3;k++){
          const x=v[k],y=v[(k+1)%3]
          assert(!edges.has(x*shell+y))
          if(!edges.delete(y*shell+x))edges.add(x*shell+y)
        }
      }else{
        sheets++
        if(v.some(j=>j<shell || attached.has(j)))for(const j of v)if(j>=shell)attached.add(j)
      }
    }
    assert.equal(edges.size,0)
    assert(volume>.049)
    assert.equal(attached.size,p.count-shell)
    joints+=attached.size
    for(let i=0;i<p.count;i++){
      assert(Math.abs(a.fromBufferAttribute(n,i).length()-1)<.00001)
      if(i<shell)assert.equal(u.getY(i),0)
      else assert(u.getY(i)>0 && p.getY(i)>.001)
    }
    assert(p.getY(0)<-.054)
    counts.push(index.count/3)
    if(level===2)sizes.add(volume.toFixed(5))
  }
  assert(counts[0]<counts[1] && counts[1]<counts[2])
  lengths.push(counts)
}
assert.equal(sizes.size,6)
const k=new Kit(null,false,true)
const authored=rand(419), control=rand(419)
const m=new Matrix4(), root=new Vector3()
for(let n=0;n<182;n++){
  k.at(n*.6,0,-18,.731)
  shrub(k,.127,.931,1.12,authored,.18)
  control(); control()
}
assert.equal(authored(),control())
k.at()
let open=0, dense=0, short=0, tall=0
for(let z=-17;z<=14;z++)for(let x=-17;x<=14;x++){
  const value=shelter(x,z,7,Math.cos(x*.237)-Math.sin(z*.349))
  if(value<.25)open++
  if(value>.75)dense++
  short+=shelter(x,z,.35,.25)
  tall+=shelter(x,z,5,.25)
  scatter(k,valleyFloor,x,z,value)
}
assert(open>40 && dense>150 && short<.68*tall,[open,dense,short,tall])
let plants=0,cover=0
for(const b of k.buckets.values()){
  if(shrubs.includes(b.kind)){
    seen.add(b.kind)
    assert(woodyDetail.has(b.kind))
    for(let i=0;i<b.mat.length;i+=16){
      m.fromArray(b.mat,i)
      assert(m.determinant()>0)
      root.set(0,0,0).applyMatrix4(m)
      assert(Math.abs(root.y-.18)<.00001)
      plants++
    }
  }else if(litter.some(s=>s.id===b.kind)){
    assert(b.near && woodyDetail.has(b.kind))
    const slot=litter.findIndex(part=>part.id===b.kind)
    for(let i=0;i<b.fx.length;i+=4)assert.deepEqual(b.fx.slice(i,i+3),[60,1,slot])
    for(let j=0;j<b.mat.length;j+=16){
      for(const key of [b.kind,distantCanopies.get(b.kind)]){
        m.fromArray(b.mat,j)
        const box=new Box3().setFromBufferAttribute(shapes[key].attributes.position).applyMatrix4(m)
        assert(box.min.y<-.0003 && box.max.y>.002,[box.min.y,box.max.y])
        cover++
      }
    }
  }
}
assert.equal(seen.size,6)
assert(plants===182&&cover>3000)
console.log('PASS closed shrub habits, paired leaves, preserved RNG, shelf and inland density, valley contact',
  {lengths,triangles,joints,sheets,plants,cover,open,dense,short,tall})

// Compare actual draw payloads against the unbatched Kit. Matrix, tint,
// wind, exact vertex layout, per-camera clipping and LOD must agree.
const basic=new Kit(null,false,true), joined=new Kit(null,false,true)
const samples=rand(823)
for(let i=0;i<912;i++){
  const args=[samples()*280-140,samples()*.21,samples()*240-120,samples()+.52,
    Math.floor(samples()*0xffffff),samples()*6.28]
  for(const kit of [basic,joined])hedge(kit,...args)
}
for(const kit of [basic,joined])kit.flush()
const signatures=new WeakMap()
function payload(kit,layer){
  const records=[]
  let calls=0
  for(const mesh of kit.root.children){
    if(!mesh.visible||!mesh.layers.isEnabled(layer))continue
    const g=mesh.geometry
    if(!signatures.has(g)){
      const key=createHash('sha256')
      for(const item of [g.index,g.attributes.position,g.attributes.normal,g.attributes.uv])
        key.update(item?item.array:'non-indexed')
      signatures.set(g,key.digest('hex'))
    }
    calls++
    for(let i=0;i<mesh.count;i++){
      const row=[signatures.get(g)]
      for(const attr of [mesh.instanceMatrix,g.attributes.tint,g.attributes.fx]){
        const n=attr.itemSize
        row.push(...attr.array.subarray(i*n,i*n+n))
      }
      records.push(row.join('/'))
    }
  }
  return {records:records.sort(),calls}
}
const lens=new PerspectiveCamera(69,1.73,.1,345)
function view(x,y,z){
  lens.position.set(x,y,z)
  lens.lookAt(0,0,0)
  lens.updateMatrixWorld()
}
let reduced=0,compared=0
function compare(layer,dist,wall){
  for(const kit of [basic,joined]){
    kit.detail(lens.position,dist)
    if(kit===joined)kit.batchOverview()
    kit.clip(lens,layer,wall)
  }
  const ref=payload(basic,layer), result=payload(joined,layer)
  assert.equal(result.records.length,ref.records.length)
  assert(result.records.every((r,i)=>r===ref.records[i]))
  if(layer===4)assert.equal(result.calls,ref.calls)
  else assert(result.calls<=18)
  compared+=result.records.length
  reduced+=ref.calls-result.calls
  const versions=joined.root.children.filter(m=>m.layers.isEnabled(layer)).map(m=>m.instanceMatrix.version)
  joined.clip(lens,layer,wall)
  assert.deepEqual(joined.root.children.filter(m=>m.layers.isEnabled(layer)).map(m=>m.instanceMatrix.version),versions)
  return result.records.length
}
const wall={hides:b=>b.min.x>0}
for(const [x,y,z] of [[0,3,19],[39,4,58],[-145,37,42],[0,11,-91]]){
  view(x,y,z)
  for(const layer of [3,4,2,1]){
    const count=compare(layer,150)
    assert(count>40)
    compare(layer,0)
    assert.equal(compare(layer,150),count)
    if(layer===1){
      assert(compare(layer,150,wall)<count)
      assert.equal(compare(layer,150),count)
    }
  }
}
assert(compared>4000 && reduced>1600)
view(0,650,1)
joined.detail(lens.position,150)
joined.batchOverview()
joined.clip(lens,1)
assert.equal(payload(joined,1).records.length,0)
assert.equal(payload(joined,0).records.length,912)
view(0,3,19)
compare(1,150)
assert.equal(payload(joined,0).records.length,0)
const batches=joined.root.children.filter(m=>!m.frustumCulled&&m.layers.isEnabled(1))
let retired=0
for(const mesh of batches)mesh.addEventListener('dispose',()=>retired++)
joined.reset()
joined.flush()
assert.equal(retired,batches.length)
assert(retired>0)
assert.equal(payload(joined,1).records.length,0)
console.log('PASS hedge batches keep all clipping layers, seasonal tint, geometry, LOD, camera cache and disposal',
  {compared,reduced,retired})

// Change detail without moving the camera, alternate the mirror and
// sunlight, and return from the layer-0 map. Include non-indexed crowns.
const forest=new Kit(null,false,true), grove=new Kit(null,false,true)
for(const kit of [forest,grove]){
  const scatterTree=rand(901)
  for(let j=0;j<208;j++){
    const x=scatterTree()*364-182,z=scatterTree()*328-164,h=3+scatterTree()*3
    if(j%7===0)palm(kit,x,z,h,scatterTree)
    else tree(kit,x,z,h,scatterTree,0,j%5===0,j%6===0?0xca6741:undefined)
  }
  kit.flush()
}
let trees=0, saved=0
for(const [x,y,z] of [[-14,3,19],[39,17,118],[0,670,1],[39,17,118],[-14,3,19],[-201,40,-114],[213,60,46]]){
  // The overhead lens must contain the complete layer-0 batch. Three
  // culls that aggregate during rendering, after Kit.clip has returned.
  lens.far=y>600?1000:345
  lens.updateProjectionMatrix()
  view(x,y,z)
  for(const [layer,dist] of [[3,150],[2,0],[4,150],[1,150],[1,0],[1,150],[2,0],[1,43]]){
    for(const kit of [forest,grove]){
      kit.detail(lens.position,dist)
      if(kit===grove)kit.batchOverview()
      kit.clip(lens,layer)
    }
    const a=payload(forest,layer), b=payload(grove,layer)
    if(y>600){
      a.records.push(...payload(forest,0).records)
      b.records.push(...payload(grove,0).records)
      a.records.sort()
      b.records.sort()
    }
    assert.equal(a.records.length,b.records.length)
    assert(a.records.every((r,i)=>r===b.records[i]))
    if(y<600 && layer===4)assert.equal(a.calls,b.calls)
    if(y<600 && layer!==4)saved+=a.calls-b.calls
    trees+=b.records.length
  }
}
assert(trees>19000 && saved>1200,[trees,saved])
console.log('PASS tree crowns and palms keep every transform through repeated detail and map changes',{trees,saved})

// Measure the gap between every bud, petal and the nearest eligible shrub
// extent in the planting direction. Includes rotated buildings, open ground,
// both flower LODs and all three growth mesh variants, in still air.
const sample=new Kit(null,false,true), painter=rand(39821)
const front=new Vector3(), pt=new Vector3()
let petalGap=Infinity,pollenGap=Infinity,flowersChecked=0
for(let j=0;j<512;j++){
  const size=.52+painter()*1.21, shelf=j%2===1
  sample.reset()
  sample.at(-20,.15,j*.03,painter()*6.28)
  const lane=shelf&&j%4===3
  shrub(sample,j*.7,-2,size,painter,shelf?.37:.09,lane?'promenade':'planter')
  const rows=[...sample.buckets.values()].filter(b=>b.mat.length)
  assert.equal(rows.length,2)
  const leaves=rows.find(b=>b.fx[1]===4), bloom=rows.find(b=>b.fx[1]===1)
  if(lane){
    const anchor=new Vector3(j*.7,.37,-2).applyMatrix4(sample.base)
    assert(anchor.distanceTo(pt.fromArray(bloom.mat,12))<1e-8)
  }
  front.fromArray(leaves.mat,8).normalize()
  let reach=-Infinity
  for(const name of [leaves.kind,distantCanopies.get(leaves.kind),horizonCanopies.get(leaves.kind)]){
    const points=shapes[name].attributes.position
    m.fromArray(leaves.mat)
    for(let i=0;i<points.count;i++)
      reach=Math.max(reach,pt.fromBufferAttribute(points,i).applyMatrix4(m).dot(front))
  }
  for(const name of [bloom.kind,distantCanopies.get(bloom.kind)]){
    const {position,uv}=shapes[name].attributes
    m.fromArray(bloom.mat)
    for(let i=0;i<position.count;i++)if(uv.getY(i)>0){
      const gap=(pt.fromBufferAttribute(position,i).applyMatrix4(m).dot(front)-reach)/size
      petalGap=Math.min(petalGap,gap)
      if(uv.getY(i)>=7)pollenGap=Math.min(pollenGap,gap)
      flowersChecked++
    }
  }
}
assert(petalGap>.001 && pollenGap>.035 && pollenGap<1 && flowersChecked>120000)
console.log('PASS six shrub silhouettes leave a free strip for flower heads',{flowersChecked,petalGap,pollenGap})

// Surface normals on the folded leaf must reverse on the back, while
// the bark and broken ends meet at exactly the same positions.
let faces=0,ends=0
for(const [kind,{id}] of litter.entries()){
  for(const key of [id,distantCanopies.get(id)]){
    const {index,attributes:{position:p,normal:n,uv:u}}=shapes[key]
    const a=new Vector3(),b=a.clone(),c=a.clone()
    const skin=new Set(),rim=[]
    for(let i=0;i<p.count;i++){
      assert(Math.abs(a.fromBufferAttribute(n,i).length()-1)<1e-5)
      const xyz=b.fromBufferAttribute(p,i).toArray().join('/')
      if(kind===1&&u.getY(i)===3)rim.push(xyz)
      if(u.getY(i)<=1)skin.add(xyz)
    }
    for(const xyz of rim)assert(skin.has(xyz))
    if(kind===1)assert(rim.length>0)
    for(let i=0;i<index.count;i+=3){
      a.fromBufferAttribute(p,index.getX(i))
      b.fromBufferAttribute(p,index.getX(i+1))
      c.fromBufferAttribute(p,index.getX(i+2))
      const norm=b.sub(a).cross(c.sub(a))
      assert(norm.lengthSq()>1e-12)
      assert(norm.normalize().dot(a.fromBufferAttribute(n,index.getX(i)))>0)
      if(kind===1&&u.getY(index.getX(i))===2)ends++
      faces++
    }
  }
}
assert.equal(ends,6*2*9+4*2*5)
console.log('PASS serrated foliage, bark rim, twig ends and moss normals',{faces,ends})

// Weld coincident seam positions for a manifold test without smoothing
// the soil normal into the stoneware. The terrace path stays unchanged.
let crossings=0,maxX=0,maxZ=0
for(const kind of [shopTrough,distantCanopies.get(shopTrough)]){
  const g=shapes[kind],{position,normal}=g.attributes
  const edges=new Set()
  g.computeBoundingBox()
  assert(g.boundingBox.min.distanceTo(new Vector3(-.895,0,-.325))<1e-6)
  assert(g.boundingBox.max.distanceTo(new Vector3(.895,.46,.325))<1e-6)
  assert(normal.getY(1)>.999 && normal.getY(0)<-.999)
  assert(Math.abs(position.getY(1)+.165-.591)<1e-6)
  const point=i=>pt.fromBufferAttribute(position,g.index.getX(i)).toArray().join('/')
  for(let i=0;i<g.index.count;i+=3)for(let j=0;j<3;j++){
    const a=point(i+j),b=point(i+(j+1)%3)
    assert.notEqual(a,b)
    assert(!edges.has(a+'/'+b))
    if(!edges.delete(b+'/'+a))edges.add(a+'/'+b)
  }
  assert.equal(edges.size,0)
}
const terrace=rand(5211)
for(let i=0;i<94;i++){
  sample.reset()
  for(const offset of [-1,0,1])shrub(sample,offset*.49,0,.67,terrace,.58)
  for(const b of sample.buckets.values())for(let j=0;j<b.mat.length;j+=16){
    m.fromArray(b.mat,j)
    for(const kind of [b.kind,distantCanopies.get(b.kind),horizonCanopies.get(b.kind)]){
      if(!kind)continue
      const p=shapes[kind].attributes.position
      let low=Infinity,high=-Infinity
      for(let n=0;n<p.count;n++){
        pt.fromBufferAttribute(p,n).applyMatrix4(m)
        low=Math.min(low,pt.y)
        high=Math.max(high,pt.y)
        if(pt.y>.591)continue
        crossings++
        maxX=Math.max(maxX,Math.abs(pt.x))
        maxZ=Math.max(maxZ,Math.abs(pt.z))
      }
      assert(low<.591&&high>.591)
    }
  }
}
assert(crossings>35000 && maxX<.81 && maxZ<.3)
console.log('PASS closed window boxes, unaltered footprint, soil intersects every root system',{crossings,maxX,maxZ})

// Sweep the actual streets. Guard posts used to follow the lamps, with
// different degrees of overlap at opposite ends of the planting strip.
{
  const street=new Kit(null,false,true)
  avenues(street,rand(41))
  const grid=new BlockGrid(street)
  const posts=[],feet=[],beds=[],seats=[],plants=[]
  const is=(a,b)=>Math.abs(a-b)<1e-6
  for(const b of street.buckets.values())for(let i=0;i<b.mat.length;i+=16){
    const m=new Matrix4().fromArray(b.mat,i)
    const p=new Vector3().setFromMatrixPosition(m)
    const s=new Vector3().setFromMatrixScale(m)
    if(b.kind==='c' && is(s.x,.19) && is(s.y,.62))posts.push(p)
    if(b.kind==='c' && is(s.x,.24) && is(s.y,.078))feet.push(p)
    const row={p,w:s.x,h:s.z,c:m.elements[0]/s.x,s:m.elements[8]/s.z}
    if(b.kind==='round' && is(s.x,3.88) && is(s.z,3))beds.push(row)
    if(b.kind==='b' && is(s.x,1.96) && is(s.z,.45))seats.push(row)
    if(is(p.y,.6) && (shrubs.includes(b.kind) || flowering.includes(b.kind))){
      const box=new Box3()
      for(const kind of [b.kind,distantCanopies.get(b.kind),horizonCanopies.get(b.kind)]){
        if(!kind)continue
        const g=shapes[kind]
        if(!g.boundingBox)g.computeBoundingBox()
        box.union(g.boundingBox)
      }
      // Keep the tight local box. A world axis-aligned box would add
      // fictitious corners to a planting rotated with its avenue.
      for(const j of [1,4,6,9])assert(Math.abs(m.elements[j])<1e-7)
      plants.push({box,scale:s,inverse:m.invert()})
    }
  }
  const walks=edges.filter(e=>e.walkOnly)
  assert.deepEqual([walks.length,beds.length,seats.length,posts.length,feet.length,plants.length],[7,31,62,42,42,124])
  // Include the wider shoe at the base for all clearances. The grass and
  // leaves are bounded in their own axes across all three LODs.
  function gap(p,b){
    const x=p.x-b.p.x,z=p.z-b.p.z
    return Math.hypot(Math.max(0,Math.abs(x*b.c-z*b.s)-b.w/2),
      Math.max(0,Math.abs(x*b.s+z*b.c)-b.h/2))-.12
  }
  let wall=Infinity,seat=Infinity,foliage=Infinity,across=Infinity,side=Infinity
  const entrances=new Map()
  for(const p of posts){
    assert(grid.hit(p,.224))
    const foot=feet.find(q=>Math.hypot(q.x-p.x,q.z-p.z)<1e-7)
    assert(foot)
    const hits=walks.map(e=>({e,...nearest(p,e)})).filter(q=>q.gap<2)
    assert.equal(hits.length,1)
    const {e,y,gap:offset,d}=hits[0]
    const end=e.a.id+'/'+e.b.id+'/'+(d<e.span/2)
    entrances.set(end,(entrances.get(end)??0)+1)
    assert(foot.y-.039<y+.224 && foot.y+.039>y+.224)
    for(const b of beds)wall=Math.min(wall,gap(p,b))
    for(const b of seats)seat=Math.min(seat,gap(p,b))
    for(const {box,scale,inverse} of plants){
      const q=p.clone().applyMatrix4(inverse)
      const delta=box.clampPoint(q,new Vector3()).sub(q).multiply(scale)
      foliage=Math.min(foliage,Math.hypot(delta.x,delta.z)-.12)
    }
    // Four resident lane offsets and the full Footpaths shoulder allowance.
    for(let i=0;i<4;i++){
      const lane=3.79+i*.117
      across=Math.min(across,Math.min(d,e.span-d)-lane-.12-.255)
      side=Math.min(side,lane-offset-.12-.255)
    }
  }
  assert.equal(entrances.size,14)
  assert([...entrances.values()].every(n=>n===3))
  assert(wall>.05 && seat>.91 && foliage>.24 && across>.15 && side>1.7,[wall,seat,foliage,across,side])
  console.log('PASS all 42 iron posts clear planted beds, seats, crowns and four walking lanes',
    {wall,seat,foliage,across,side})
}
