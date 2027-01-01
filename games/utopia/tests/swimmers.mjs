import assert from 'node:assert/strict'
import { Vector3, Box3, Ray } from 'three'
import { survey, pelagicViews } from './pelagicViews.mjs'
import { Kit, shapes } from '../src/kit.ts'
import { speciesAt, reefLife } from '../src/oceanArt.ts'

const kit=new Kit(null,true)
reefLife(kit,0)
let minSize=Infinity,facets=0,limbs=0
const forms=new Map()
for(const b of kit.buckets.values()){
  const [kind,part,,size]=b.fx
  if(kind===22)continue
  assert(kind>=25&&kind<=29)
  const name=kind+'/'+part
  const key=kind+(size===1?'':'-distant')
  const body=forms.get(key)??new Map()
  forms.set(key,body)
  const g=shapes[b.kind],{position,normal,uv}=g.attributes
  const index=g.index.array
  const points=Array.from({length:position.count},(_,i)=>{
    const n=new Vector3().fromBufferAttribute(normal,i)
    assert(Math.abs(n.length()-1)<1e-5,[name,i])
    assert(Number.isFinite(uv.getX(i)+uv.getY(i)))
    return new Vector3().fromBufferAttribute(position,i)
  })
  const parent=points.map((_,i)=>i)
  const edges=new Map()
  function root(j){
    while(parent[j]!==j)j=parent[j]=parent[parent[j]]
    return j
  }
  for(let i=0;i<index.length;i+=3){
    for(let j=0;j<3;j++){
      const a=index[i+j],c=index[i+(j+1)%3]
      const e=Math.min(a,c)*points.length+Math.max(a,c)
      const pair=edges.get(e)??[0,0]
      pair[0]++;pair[1]+=a<c?1:-1
      edges.set(e,pair)
      parent[root(a)]=root(c)
    }
  }
  for(const [count,sum] of edges.values())assert(count===2&&sum===0,name)
  const set=new Map()
  for(let i=0;i<points.length;i++){
    const r=root(i)
    if(!set.has(r))set.set(r,{p:[],volume:0,box:new Box3(),tri:[]})
    const bit=set.get(r)
    bit.p.push(points[i]);bit.box.expandByPoint(points[i])
  }
  assert.equal(points.length-edges.size+index.length/3,2*set.size)
  for(let i=0;i<index.length;i+=3){
    const a=points[index[i]],c=points[index[i+1]],d=points[index[i+2]]
    const cross=c.clone().sub(a).cross(d.clone().sub(a))
    const area=cross.length()
    assert(area>1.e-12,[name,i,area])
    minSize=Math.min(minSize,area)
    const bit=set.get(root(index[i]))
    bit.volume+=a.dot(cross)/6
    bit.tri.push([a,c,d])
    facets++
  }
  for(const bit of set.values()){
    assert(bit.volume>1e-9,[name,bit.volume])
    limbs++
  }
  if(!body.has(part))body.set(part,[])
  body.get(part).push(...set.values())
}
assert.equal(forms.size,8)
for(const [name,body] of forms){
  assert.equal(body.get(0).length,1)
  if(name==='28')assert.deepEqual([body.get(9).length,body.get(10).length],[13,22])
  if(name==='29')assert.equal(body.get(6).length,13)
}
console.log('PASS closed swimmer skins, light normals and independent disjoint shells',{facets,limbs,minSize})

// Verify that both eyes, both flippers and every individual shield are
// attached. A selected point inside a parent is a strict witness, unlike
// overlap of the two axis-aligned bounds.
const ray=new Ray(new Vector3(),new Vector3(.417,.789,.471).normalize())
const point=new Vector3()
function intersects(child,base){
  if(!child.box.intersectsBox(base.box))return false
  for(const p of child.p){
    if(!base.box.containsPoint(p))continue
    ray.origin.copy(p)
    let hits=0
    for(const [a,b,c] of base.tri)if(ray.intersectTriangle(a,b,c,false,point))hits++
    if(hits%2===1)return true
  }
  return false
}
const missing=[]
let anchored=0
for(const [name,body] of forms){
  const turtle=name==='28',ray=name==='29'
  for(const [part,pieces] of body){
    const base=part===5?[4]:part===7?[5]:
      turtle?({0:[],1:[0],2:[0],4:[11],6:[11,14],11:[0,1],12:[0,1],13:[0,1],14:[11]}[part]??[0]):
      ray?({0:[],4:[15],6:[0,15],16:[0]}[part]??[0]):
      part===0?[]:[0]
    if(!base.length)continue
    for(const [i,piece] of pieces.entries()){
      const parents=ray&&part===15&&i===1?[pieces[0]]:base.flatMap(b=>body.get(b))
      if(!parents.some(p=>intersects(piece,p)||intersects(p,piece)))missing.push(name+'/'+part+'/'+i)
      else anchored++
    }
  }
}
assert.deepEqual(missing,[])
console.log('PASS fin-to-skin, beak, iris, gill and armour junctions',anchored)
let count=0
for(const [i,row] of survey.entries())for(const [j,p] of row.entries()){
  const q=Object.values(speciesAt(i,1.6+.421*j))
  for(let d=0;d<4;d++)assert(Math.abs(q[d]-p[d])<5.1e-8)
  count++
}
const views=['schoolfish','carapace','eagleRay'].flatMap(s=>pelagicViews(s,{morning:[572,0],rain:[1215,3]}))
for(const item of views)assert(item.dive&&item.eye[1]< -1&&item.eye[1]>-4.6,item.id)
console.log('PASS swimming paths, field of view and fixed survey centres',count,views.length)

// Two complete passes of the horizontal paths and school oscillation.
// Track all six followers, including entries and exits of the dip. The
// individual moving skins are checked separately by swimPose.py.
const school=[...kit.buckets.values()].find(b=>b.fx[0]===25&&b.fx[1]===0&&b.fx[3]<1)
const eagle=[...kit.buckets.values()].find(b=>b.fx[0]===29&&b.fx[1]===0)
const prior=Array(6).fill(0), velocity=Array(6).fill(0)
const rate=24
let samples=0, close=0, separation=Infinity, speed=0, acceleration=0, deepest=0
for(let n=0;n<=Math.ceil(400*Math.PI*rate);n++){
  kit.reset()
  reefLife(kit,n/rate)
  assert.equal(school.mat.length,6*16)
  const r=eagle.mat
  for(let i=0;i<6;i++){
    const offset=16*i+12
    const dx=school.mat[offset]-r[12]+.66*r[0]
    const dz=school.mat[offset+2]-r[14]+.66*r[2]
    const y=school.mat[offset+1]
    if(Math.hypot(dx,dz)<2.1){
      close++
      separation=Math.min(separation,r[13]-y)
    }
    const vy=(y-prior[i])*rate
    if(n>0)speed=Math.max(speed,Math.abs(vy))
    if(n>1)acceleration=Math.max(acceleration,Math.abs(vy-velocity[i])*rate)
    prior[i]=y
    velocity[i]=vy
    deepest=Math.min(deepest,y)
    samples++
  }
}
assert(close>1000 && separation>1.1 && deepest> -4.4,{close,separation,deepest})
assert(speed<2 && acceleration<6,{speed,acceleration})
console.log('PASS smooth approach, dip under the eagle ray and return to formation',
  {samples,close,separation,deepest,speed,acceleration})

// The retained image is only alive while crossing. Reversing course
// captures the last composite, never reads and writes the same target.
const { Waterline }=await import('../src/crossing.ts')
const phase=new Waterline()
let allocated=0,freed=0,crossings=0,observations=0
const freeze=target=>{
  assert.notEqual(target.texture,phase.source.value)
  allocated++
  target.addEventListener('dispose',()=>freed++)
}
let state=false
for(const hz of [15,24,30,45,60,90,120,144,165,240]){
  phase.reset()
  phase.begin(state,0,640,360,freeze)
  for(const length of [.666,.041,.721,.129,.238,.682]){
    state=!state
    phase.begin(state,1/hz,640,360,freeze)
    assert.deepEqual(phase.phase.value.toArray(),[0,state?1:-1])
    assert.equal(allocated,freed+1)
    crossings++
    for(let i=1;i<=Math.ceil(length*hz);i++){
      const last=phase.phase.value.x
      const before=phase.source.value
      phase.begin(state,1/hz,640,360,freeze)
      const [value,direction]=phase.phase.value.toArray()
      assert(direction===0||direction===(state?1:-1))
      assert(value>=0&&value<1)
      if(direction){
        assert(value>last&&value-last<.101)
        assert.equal(phase.source.value,before)
      }else assert.equal(phase.source.value,null)
      observations++
    }
    if(length>.64)assert.equal(phase.source.value,null)
  }
}
phase.begin(!state,.013,1920,1080,freeze)
phase.begin(state,0,1920,1080,freeze)
assert.equal(phase.source.value,null)
phase.begin(!state,.013,390,844,freeze)
assert.throws(()=>phase.begin(state,.013,390,844,target=>{
  freeze(target)
  throw Error('Simulated interrupted capture')
}),/interrupted/)
assert.equal(phase.source.value,null)
phase.reset()
assert.equal(allocated,freed)
console.log('PASS immersion, interrupted return, instant camera cuts and disposed targets',
  {crossings,observations,allocated,freed})
