import assert from 'node:assert/strict'
import { Box3, Ray, Vector3, Matrix4, Triangle, PerspectiveCamera, OrthographicCamera, Scene, Frustum } from 'three'
import { drawFields, fieldMargin } from '../src/fieldView.ts'
import { farmViews } from './farmViews.mjs'
import { cropShapes, fields } from '../src/crops.ts'
import { Kit, shapes, distantCanopies, horizonCanopies, mapCanopies } from '../src/kit.ts'
import { homesteads, cropPhase } from '../src/islanders.ts'

// Check all detached triangle pairs in each cabbage. A ray test in both
// directions catches leaves cutting into the head as well as crossing one
// another. Faces sharing vertices form the intended fold or fan.
function cabbagePairs(mesh){
  const {position,uv}=mesh.attributes,idx=mesh.index
  const points=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i))
  const faces=[]
  for(let j=0;j<idx.count;j+=3){
    const i=idx.getX(j)
    if(![11,13].includes(uv.getX(i)))continue
    const indices=[i,idx.getX(j+1),idx.getX(j+2)]
    const pts=indices.map(k=>points[k])
    faces.push({indices,pts,box:new Box3().setFromPoints(pts)})
  }
  faces.sort((a,b)=>a.box.min.y-b.box.min.y)
  const ray=new Ray(),hit=new Vector3()
  function cuts(s,t){
    for(let i=0;i<3;i++){
      ray.origin.copy(s[i])
      ray.direction.subVectors(s[(i+1)%3],s[i])
      if(ray.intersectTriangle(t[0],t[1],t[2],false,hit) &&
        hit.distanceToSquared(s[i])<=ray.direction.lengthSq()*(1+1e-9))return true
    }
    return false
  }
  let checked=0,crossings=0
  for(let i=0;i<faces.length;i++){
    const a=faces[i]
    for(let j=i+1;j<faces.length;j++){
      const b=faces[j]
      if(b.box.min.y>a.box.max.y)break
      if(!a.box.intersectsBox(b.box)||a.indices.some(v=>b.indices.includes(v)))continue
      checked++
      if(cuts(a.pts,b.pts)||cuts(b.pts,a.pts))crossings++
    }
  }
  return {checked,crossings}
}

let pairs=0,heads=0
const ranges=new Map()
let berries=0,leafGap=Infinity
let faces=0,smallest=Infinity,connectors=0,sheets=0
const reach=[.772,.177,.896,.187]
for(const [species,family] of cropShapes.entries())for(const [stage,cut] of family.entries()){
  assert.equal(distantCanopies.get(cut[2]),cut[1])
  for(const id of cut.slice(1)){
    assert.equal(horizonCanopies.get(id),cut[0])
    assert.equal(mapCanopies.get(id),cut[0])
  }
  let previous=0
  for(const [level,id] of cut.entries()){
    const mesh=shapes[id],{position:p,uv,normal:n}=mesh.attributes
    const idx=mesh.index
    assert(idx.count>previous,mesh.name)
    previous=idx.count
    assert.equal(n.count,p.count)
    assert.equal(uv.count,p.count)
    const pigments=new Map(),points=new Map()
    let radius=0,height=0,under=Infinity
    const v=new Vector3(),f=new Vector3(),g=new Vector3()
    for(let i=0;i<p.count;i++){
      const tag=uv.getX(i)
      v.fromBufferAttribute(p,i)
      const key=[v.x,v.y,v.z].join('/')
      if(!points.has(key))points.set(key,new Set())
      points.get(key).add(tag)
      pigments.set(tag,(pigments.get(tag)??0)+1)
      assert(Number.isInteger(tag)&&Number.isFinite(uv.getY(i)))
      assert(Math.abs(f.fromBufferAttribute(n,i).length()-1)<2e-5,mesh.name+' normal '+i)
      radius=Math.max(radius,Math.hypot(v.x,v.z))
      height=Math.max(height,v.y)
      under=Math.min(under,v.y)
    }
    for(let i=0;i<idx.count;i+=3){
      const [a,b,c]=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)]
      v.fromBufferAttribute(p,a)
      f.fromBufferAttribute(p,b).sub(v)
      g.fromBufferAttribute(p,c).sub(v)
      const area=.5*f.cross(g).length()
      assert(area>1e-11,mesh.name+' triangle '+i/3)
      smallest=Math.min(area,smallest)
      assert.equal(uv.getX(a),uv.getX(b))
      assert.equal(uv.getX(b),uv.getX(c))
      faces++
    }
    const count=tag=>pigments.get(tag)??0
    if(species===0){
      assert(count(1)>0)
      assert.equal(count(4)>0,stage>0)
      assert.equal(count(5)>0,!!(stage&&level))
    }
    if(species===1){
      assert(count(9)>0)
      assert.equal(count(10)>0,level>0)
      const attached=[...points.values()].filter(tags=>tags.has(7)&&tags.has(0))
      assert.equal(attached.length,stage>=2?4:0)
      if(level)for(const tags of attached)assert(tags.has(3))
      connectors+=attached.length
      if(stage>=2){
        // Use the actual mesh at each cut. A sphere including the raised
        // ribs must clear the complete leaf triangles, not only their tips.
        const fruit=[],leaves=[],closest=new Vector3()
        for(let i=0;i<p.count;i++)if(uv.getX(i)===7)fruit.push(new Vector3().fromBufferAttribute(p,i))
        for(let i=0;i<idx.count;i+=3)if(uv.getX(idx.getX(i))===1)
          leaves.push(new Triangle().setFromAttributeAndIndices(p,idx.getX(i),idx.getX(i+1),idx.getX(i+2)))
        assert(leaves.length>0&&fruit.length%4===0)
        const group=fruit.length/4
        for(let j=0;j<4;j++){
          const points=fruit.slice(j*group,(j+1)*group)
          const center=points[0].clone().lerp(points.at(-1),.5)
          const envelope=Math.max(...points.map(q=>center.distanceTo(q)))
          assert(envelope>.04&&envelope<.082)
          for(const leaf of leaves){
            const clearance=center.distanceTo(leaf.closestPointToPoint(center,closest))-envelope
            assert(clearance>.004,[mesh.name,j,clearance])
            leafGap=Math.min(leafGap,clearance)
          }
          berries++
        }
      }
      assert.equal(count(8)>0,stage>0)
    }
    if(species===2)assert.equal(count(6)>0,stage>0)
    if(species===3){
      const result=cabbagePairs(mesh)
      assert.equal(result.crossings,0,mesh.name+' intersecting cabbage faces')
      pairs+=result.checked
      heads++
      assert(count(11)>0)
      assert.equal(count(13)>0,stage>0)
      // Each spine is now one smooth surface. The colour and depth
      // material tests check visibility on both sides of that surface.
      const spines=new Set()
      for(let i=0;i<p.count;i++)if(uv.getX(i)===11&&uv.getY(i)>=.99){
        const key=v.fromBufferAttribute(p,i).toArray().join('/')
        assert(!spines.has(key),mesh.name+' duplicated midrib')
        spines.add(key)
        sheets++
      }
      assert(spines.size>=24)
    }
    assert(under<0&&radius<.58&&height<1.64,[mesh.name,radius,height,under])
    ranges.set(id,{species,stage,radius,height,under})
  }
}
assert.equal(ranges.size,48)
assert.equal(connectors,24)
assert.equal(faces,100898)
assert.equal(heads,12)
assert(pairs>50000)
assert.equal(sheets,1244)
const k=new Kit(null,true),m=new Matrix4()
let anchors=0,alley=Infinity,inside=Infinity,plantings=0
for(const [plot,{x,s}] of homesteads.entries()){
  const roots=new Set()
  for(const age of [.02,.32,.59,.96]){
    const time=192*(4+age-plot*.29)
    assert(Math.abs(cropPhase(time,plot)-age)<1e-10)
    for(const camera of [new Vector3(x,1,s*26.5),new Vector3(x,21,s*26.5),new Vector3(43,293,29)]){
      k.reset(camera)
      fields(k,time,camera)
      const planted=new Set()
      let total=0
      for(const b of k.buckets.values())for(let j=0;j<b.mat.length;j+=16){
        m.fromArray(b.mat,j)
        total++
        const [px,y,z]=m.elements.slice(12,15)
        if(Math.abs(x-px)>7||s*z<0)continue
        const {stage,species,radius,height,under}=ranges.get(b.kind)
        assert.equal(species,plot%4)
        assert.equal(b.fx[j/4+1],6+species)
        const grow=b.fx[j/4+2]
        assert.equal(stage,grow<.27?0:grow<.48?1:grow<.71?2:3)
        const w=Math.hypot(m.elements[0],m.elements[2]),h=m.elements[5]
        const row=Math.round(px-x)
        assert(Math.abs(row)>=1&&Math.abs(row)<=6&&Math.abs(px-x-row)<.045)
        assert(Math.abs(z-26.5*s)<6.29)
        assert(y+h*under<.203&&y+h*under>.07)
        // Match the full wind envelope in shaders.ts, even with gust and
        // flutter maximised on the same frame, for every growth interval.
        const sway=.062*(.812+.074+.179)*reach[species]*height*(.702+.359*grow)
        alley=Math.min(alley,Math.abs(px-x)-radius*w-sway)
        inside=Math.min(inside,7-Math.abs(z-26.5*s)-radius*w-sway)
        const key=[px,z].join('/')
        if(age===.02&&camera.y===1)roots.add(key)
        assert(roots.has(key))
        planted.add(key)
        anchors++
      }
      assert.equal(total,1728)
      assert.equal(planted.size,216)
      plantings+=total
    }
  }
  assert.equal(roots.size,216)
}
assert.equal(anchors,8*216*4*3)
assert(alley>.40,alley)
assert(inside>.14,inside)
console.log('PASS growth meshes, attached tomato clusters, rolled leaves, planting grid and wind clearance',
  {forms:ranges.size,faces,smallest,connectors,sheets,heads,pairs,anchors,plantings,alley,inside})

// A reflection, a close pass, and the sun may use the same batch on a
// single frame. Check matrix, species, phase, jitter and tint together.
const cam=new PerspectiveCamera(50,16/9,.06,1800),sun=new OrthographicCamera(-12,12,12,-12,.1,300)
const sky=new Scene(),view=new Matrix4(),frustum=new Frustum(),center=new Vector3()
const slots=['fields','rows','wheat','tomato','petals','cabbage']
let checked=0,omitted=0,passes=0
function attributes(b,indices){
  const {mesh}=b
  assert.equal(mesh.count,indices.length)
  for(const [buffer,original,stride] of [[mesh.instanceMatrix,b.mat,16],
    [mesh.geometry.attributes.fx,b.fx,4],[mesh.geometry.attributes.tint,b.col,3]]){
    for(const [i,j] of indices.entries())for(let d=0;d<stride;d++)
      assert.equal(buffer.array[i*stride+d],Math.fround(original[j*stride+d]))
  }
}
for(const shot of farmViews('crops',{morning:[9,0],rain:[17,1]})){
  if(!slots.includes(shot.id.replace(/^morning-/,'')))continue
  const aim=new Vector3(...shot.aim),eye=new Vector3(...shot.eye)
  k.reset(eye)
  fields(k,shot.elapsed,eye)
  k.flush()
  assert.equal(k.swaying.reduce((n,b)=>n+b.mesh.count,0),1728)
  cam.fov=shot.fov
  cam.updateProjectionMatrix()
  for(const role of ['walk','reflection','light','error']){
    const c=role==='light'?sun:cam
    c.position.copy(eye)
    const look=aim.clone()
    if(role==='light')c.position.copy(aim).add(new Vector3(41,52,-15))
    if(role==='reflection'){
      c.position.y*=-1
      look.y*=-1
    }
    c.lookAt(look)
    c.updateMatrixWorld()
    frustum.setFromProjectionMatrix(view.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse))
    const render=(scene,camera)=>{
      assert.equal(scene,sky)
      assert.equal(camera,c)
      let kept=0
      for(const b of k.swaying){
        const visible=[],shape=b.mesh.geometry
        if(!shape.boundingSphere)shape.computeBoundingSphere()
        const bound=shape.boundingSphere
        for(let j=0;j<b.mat.length;j+=16){
          m.fromArray(b.mat,j)
          center.copy(bound.center).applyMatrix4(m)
          const radius=bound.radius*m.getMaxScaleOnAxis()
          const distance=Math.min(...frustum.planes.map(plane=>plane.distanceToPoint(center)))+radius
          if(distance>=-fieldMargin)visible.push(j/16)
          else {
            assert(distance<-.144)
            omitted++
          }
          checked++
        }
        attributes(b,visible)
        kept+=visible.length
      }
      assert(kept>0&&kept<1728,[shot.id,role,kept])
      passes++
      if(role==='error')throw new Error('draw interrupted')
    }
    const draw=()=>drawFields({render},sky,c,[k])
    if(role==='error')assert.throws(draw,/draw interrupted/)
    else draw()
    for(const b of k.swaying)attributes(b,Array.from({length:b.mat.length/16},(_,i)=>i))
  }
}
assert.equal(berries,24)
assert.equal(passes,slots.length*4)
assert.equal(checked,passes*1728)
assert(omitted>0)
console.log('PASS fruit and foliage clearance, camera and sun selection, instance attributes and recovery',
  {berries,leafGap,passes,checked,omitted,fieldMargin})
