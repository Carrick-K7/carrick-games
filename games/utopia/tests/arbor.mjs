import assert from 'node:assert/strict'
import {Vector3 as V, Matrix4, Triangle, QuadraticBezierCurve3, Ray} from 'three'
import {branchFrames} from '../src/arbor.ts'
import {tree, wood, palm} from '../src/botany.ts'
import {Kit, shapes, woodyDetail, fineFoliage, distantCanopies} from '../src/kit.ts'

let skinCorners=0,edges=0,all=0,attachments=0,rings=0,petals=0,fans=0
const at=(g,i)=>new V().fromBufferAttribute(g.attributes.position,i)
function sealed(g,tubes){
  const p=g.attributes.position,n=g.attributes.normal,ids=g.index.array
  const open=new Map(),counts=new Set()
  const parent=Array.from({length:p.count},(_,i)=>i)
  const root=i=>parent[i]===i?i:(parent[i]=root(parent[i]))
  const faces=[]
  for(let i=0;i<ids.length;i+=3){
    const f=Array.from(ids.slice(i,i+3))
    const [a,b,c]=f.map(j=>at(g,j))
    assert(new Triangle(a,b,c).getArea()>1e-10)
    for(let j=0;j<3;j++){
      const x=f[j],y=f[(j+1)%3]
      assert(Math.abs(new V().fromBufferAttribute(n,x).length()-1)<1e-5)
      assert(!open.has(x+':'+y))
      const key=Math.min(x,y)+':'+Math.max(x,y)
      if(!open.delete(y+':'+x)){
        assert(!counts.has(key))
        counts.add(key)
        open.set(x+':'+y,true)
      }
      parent[root(x)]=root(y)
    }
    faces.push([f[0],a.dot(b.cross(c))/6])
  }
  const volumes=new Map()
  for(const [i,v] of faces)volumes.set(root(i),(volumes.get(root(i))??0)+v)
  assert.equal(open.size,0)
  assert.equal(volumes.size,tubes)
  for(const v of volumes.values())assert(v>1e-6,v)
  edges+=counts.size
  all+=volumes.size
  return vertex=>root(vertex)===root(0)
}
function inside(g,point,include=()=>true){
  const dir=new V(.862,.278,-.395).normalize()
  const ray=new Ray(point,dir),hit=new V()
  const index=g.index.array
  let crosses=0
  for(let j=0;j<index.length;j+=3)
    if(include(index[j]) && ray.intersectTriangle(at(g,index[j]),at(g,index[j+1]),at(g,index[j+2]),false,hit))crosses++
  return crosses%2===1
}
for(const [habit,s] of [['leaf',.25],['fir',.115],['sakura',.742],['autumn',.52]]){
  const k=new Kit(null,false,true)
  tree(k,5,7,3.73,()=>s,.08,habit==='sakura',habit==='autumn'?0xcd7024:undefined)
  k.flush()
  const buckets=[...k.buckets.values()]
  const bone=buckets.find(b=>branchFrames.has(b.kind))
  const leaf=buckets.find(b=>b.fx[0]===4&&b.fx[1]===2)
  const trunk=buckets.find(b=>b.kind===wood)
  const crown=buckets.find(b=>b.fx[0]===4&&b.fx[3]===1)
  assert.deepEqual(bone.mat,leaf.mat)
  assert.deepEqual(bone.mat,crown.mat)
  assert.equal(bone.fx[1],-1)
  for(const b of [leaf,bone]){
    assert(b.near && fineFoliage.has(b.kind) && woodyDetail.has(b.kind))
    assert(b.reduced && b.full.index.count>b.reduced.index.count)
  }
  const limbs=branchFrames.get(bone.kind)
  assert.equal(limbs.length,habit==='fir'?17:14)
  const [trunkAxis,...forks]=limbs
  // Each face contracts towards its own wood tip. Positive radial
  // scaling and identical travel at shared corners keep every closed
  // cluster intact, including between the two end positions.
  const shell=crown.full.attributes, step=shapes.soft.attributes.position.count
  assert.equal(shell.position.count,forks.length*step)
  for(const [j,{end}] of forks.entries()){
    const seams=new Map()
    for(let i=j*step;i<(j+1)*step;i++){
      const point=at(crown.full,i)
      const n=new V().fromBufferAttribute(shell.normal,i)
      const inset=shell.uv.getX(i)
      const radius=point.distanceTo(end)
      assert(inset>.80*radius&&inset<.96*radius)
      assert(Math.abs(n.length()-1)<1e-6)
      assert(point.clone().addScaledVector(n,-radius).distanceTo(end)<1e-6)
      const key=point.toArray().join(',')
      const target=point.addScaledVector(n,-inset)
      if(seams.has(key))assert(seams.get(key).distanceTo(target)<1e-7)
      else seams.set(key,target)
      if(i%3===2){
        const a=at(crown.full,i-2).sub(end),b=at(crown.full,i-1).sub(end)
        assert(a.cross(b).dot(target.clone().sub(end))>1e-10)
      }
    }
    assert(seams.size<step)
    skinCorners+=step
  }
  const mast=new QuadraticBezierCurve3(trunkAxis.start,trunkAxis.elbow,trunkAxis.end)
  const contact=trunkAxis.start.clone().applyMatrix4(new Matrix4().fromArray(bone.mat))
    .applyMatrix4(new Matrix4().fromArray(trunk.mat).invert())
  for(const kind of [wood,distantCanopies.get(wood)]){
    const g=shapes[kind]
    assert(inside(g,contact),'trunk ends before first collar')
    const {radialSegments:n,heightSegments:m}=g.parameters
    for(let j=0;j<=m;j++){
      const i=j*(n+1),normal=g.attributes.normal
      assert(at(g,i).distanceTo(at(g,i+n))<1e-6)
      assert(new V().fromBufferAttribute(normal,i).distanceTo(new V().fromBufferAttribute(normal,i+n))<1e-6)
      rings++
    }
  }
  for(const [j,t] of forks.entries()){
    assert(t.base>t.tip&&t.tip>.004)
    const u=habit==='fir'?.788-.702*j/(forks.length-1):.057+.79*(1-j/(forks.length-1))**1.57
    assert(mast.getPoint(u).distanceTo(t.start)<1e-8)
  }
  for(const detail of ['full','reduced']){
    const g=bone[detail],blades=leaf[detail],uv=blades.attributes.uv
    const mainStem=sealed(g,limbs.length)
    const any=(g,pos)=>{
      for(let i=0;i<g.attributes.position.count;i++)if(at(g,i).distanceToSquared(pos)<1e-12)return true
      return false
    }
    for(const t of forks){
      // The first tube is the mast. Test the actual planes between rings,
      // excluding the limb's own cap and all other tubes at the junction.
      assert(inside(g,t.start,mainStem),habit+' detached fork in '+detail)
      assert(any(g,t.end)&&any(g,t.start))
      assert(any(blades,t.end),'spray root missing from branch cap')
      attachments++
    }
    if(detail==='full'){
      let buds=0,stamens=0,young=0,veins=0
      for(let i=0;i<uv.count;i++){
        const u=uv.getX(i),v=uv.getY(i)
        if(v===1)buds++
        if(v>.99&&v<1&&u>.95)stamens++
        if(v===0&&u>.8)young++
        if(v>.9&&v<.93)veins++
      }
      if(habit==='sakura'){
        assert(buds>=425&&stamens===5*buds&&young>200,[buds,stamens,young])
        petals+=stamens
      }else if(habit==='autumn'){
        assert.equal(veins,7*forks.length*21*2)
        fans+=veins/7
      }else if(habit==='fir'){
        // Four divergent pairs plus the terminal needle on each twig.
        assert.equal(leaf.fx[2],3)
        assert.equal(crown.fx[2],3)
        assert.equal(veins,9*6*forks.length)
      }else assert(veins>350)
    }
  }
  for(let i=0;i<128;i++){
    k.detail(new V(5,2,7+i*.383),80)
    assert.equal(bone.mesh.visible,leaf.mesh.visible)
    if(bone.mesh.visible)assert.equal(bone.mesh.geometry===bone.full,leaf.mesh.geometry===leaf.full)
  }
}
// Follow every leaflet back to the rachis. A duplicated vertex at a seam
// is not a connection. Count indexed neighbours, then check the planted
// joint and the bases of all nine fronds across the planted height range.
const palmKit=new Kit(null,false,true)
for(let i=0;i<41;i++)palm(palmKit,15,16,2.4+i*.125,()=>.43)
const parts=[...palmKit.buckets.values()]
const stem=parts.find(b=>b.fx[0]===23&&b.fx[1]===10)
const tip=parts.find(b=>b.fx[0]===23&&b.fx[1]===8)
const frond=parts.find(b=>b.fx[0]===4&&b.fx[1]===3)
const g=shapes[frond.kind],ids=g.index.array
const nb=Array.from({length:g.attributes.position.count},()=>new Set())
for(let j=0;j<ids.length;j+=3){
  const a=ids[j],b=ids[j+1],c=ids[j+2]
  assert(new Triangle(at(g,a),at(g,b),at(g,c)).getArea()>1e-9)
  nb[a].add(b).add(c)
  nb[b].add(c).add(a)
  nb[c].add(a).add(b)
}
const seen=new Set(),walk=[0]
while(walk.length){
  const j=walk.pop()
  if(seen.has(j))continue
  seen.add(j)
  const n=new V().fromBufferAttribute(g.attributes.normal,j)
  assert(Math.abs(n.length()-1)<.000001)
  for(const i of nb[j])walk.push(i)
}
assert.equal(seen.size,nb.length)
const {uv}=g.attributes
let tips=0
for(let i=0;i<uv.count;i++)if(uv.getX(i)===1&&Math.abs(uv.getY(i)-.759)<.0001)tips++
assert.equal(tips,44)
let penetration=Infinity
for(let i=0;i<41;i++){
  const mat=(b,j)=>new Matrix4().fromArray(b.mat,16*j)
  const low=mat(stem,i),upper=mat(tip,i),start=new V(0,-.5,0).applyMatrix4(upper)
  const h=new V(0,.5,0).applyMatrix4(low)
  assert(inside(shapes[stem.kind],start.clone().applyMatrix4(low.clone().invert())))
  penetration=Math.min(penetration,h.distanceTo(start))
  const hub=new V(0,.5,0).applyMatrix4(upper)
  for(let j=0;j<9;j++){
    const base=new V().applyMatrix4(mat(frond,i*9+j))
    assert(hub.distanceTo(base)<.00001)
  }
}
console.log('PASS palm shaft, leaflet graph, droop, stem embedment and nine leaf bases',
 {tips,vertices:seen.size,faces:ids.length/3,penetration,joints:41*9})
console.log('PASS sealed bent forks, paired terminals, stands inside flared trunk, stamens and veins',
  {all,edges,attachments,rings,petals,fans,skinCorners})
