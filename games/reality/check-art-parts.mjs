// Independent of build123d, Blender, WebGL and the image generator.
import {readFileSync,statSync} from 'node:fs'
import assert from 'node:assert/strict'
import {bounds,solids,inspect} from './qa/visual/parts.mjs'
import * as front from './dist/sg-a22-centre.js'
import * as axles from './dist/sg-a22-press.js'

const dir=new URL('qa/visual/',import.meta.url)
const json=name=>JSON.parse(readFileSync(new URL(name+'.json',dir)))
const register=json('librarian'),catalog=json('sources')
const decoded=solids(),unique=new Set()
const counts={series:0,vertices:0,triangles:0,closed:0,fabric:0}
const sorted=a=>Array.from(a).sort()
const mat=name=>assert.match(name,/^mat_[a-z]+(?:_[a-z0-9]+)+_[0-9]{2}$/)
const compare=(xyz,record)=>{
 const {min,max,size}=bounds(xyz)
 assert.deepEqual([min,max],record)
 assert(size.every(v=>v>0))
}
function revolved(profile){
 return profile.flatMap(([r,d])=>[[r,0,d],[0,r,d],[-r,0,d],[0,-r,d]])
}
function fitting(parts){
 // One handle has a single grip, two reflected ferrules, two mountings
 // with three pieces each. Back of glass is a mirrored second instance.
 const xyz=[]
 for(const sign of [-1,1])for(const [key,{xyz:points}] of Object.entries(parts)){
  if(key==='grip'&&sign<0)continue
  for(const [x,y,z] of points)xyz.push([x,key==='ferrule'?y*sign:key==='grip'?y:y+229*sign,z])
 }
 return xyz
}
function check(part,pattern){
 const {vertices,faces,shells,sheets,boundary,unused,degenerate,duplicate,
        nonManifold,inconsistent,reversed,hollow}=inspect(part)
 assert(vertices>=3&&faces>=1)
 assert.deepEqual({unused,degenerate,duplicate,nonManifold,inconsistent,reversed,hollow},
  {unused:0,degenerate:0,duplicate:0,nonManifold:0,inconsistent:0,reversed:0,hollow:0})
 assert.deepEqual([shells,sheets,boundary],pattern?[pattern.shells,pattern.sheets,pattern.boundary]:[1,0,0])
 counts.series++
 counts.vertices+=vertices
 counts.triangles+=faces
 counts.closed+=shells-sheets
 counts.fabric+=sheets
}

assert.equal(register.format,1)
assert.equal(register.units,'mm')
assert.equal(register.origin,'sources.json#models')
assert.deepEqual(register.uvBounds,[[0,0],[1,1]])
for(const [section,sources] of [['surfaces',catalog.sources],['models',catalog.models]]){
 const texture=section==='surfaces'
 assert.deepEqual(sorted(Object.keys(register[section])),sorted(sources.map(x=>x.id)))
 for(const row of sources){
  const {id}=row,r=register[section][id]
  assert.match(id,/^(sg|sz)\.[a-z0-9]+\.[a-z]+$/)
  assert.equal(r.name.split('_')[0],id.split('.')[0])
  assert.match(r.name,/^(sg|sz)_[a-z]+(?:_[a-z0-9]+){2,}_[0-9]{2}(?:_lod[0-4])?$/)
  assert.equal(/_lod\d$/.test(r.name),!texture)
  const versioned=r.name+'_v'+register.format
  assert(!unique.has(versioned))
  unique.add(versioned)
  const ref=new URL(r.ref,dir)
  assert(ref.href.startsWith(new URL('../',dir).href)&&ref.pathname.endsWith('.md')&&statSync(ref).isFile())
  if(texture){
   mat(r.material)
   assert(r.uv&&r.channels&&row.encoding&&row.exported.width>0&&row.exported.height>0)
   continue
  }
  assert(row.unit.endsWith(' mm')&&row.origin&&row.metres)
  assert(r.materials.length&&r.parts.length)
  r.materials.forEach(mat)
  assert.deepEqual(sorted(r.parts),sorted(Object.keys(id==='sg.a22.centre'?front:id==='sg.a22.axles'?axles:decoded[id])))
  if(id==='sg.a22.centre'){
   compare(revolved([...front.profile,front.plate]),r.extents)
  }else if(id==='sg.a22.axles'){
   const wheels=[]
   for(const key of ['front','drive']){
    const p=revolved([...axles.tread,...axles[key].rings])
    compare(p,r.variants[key])
    wheels.push(...p)
   }
   compare(wheels,r.extents)
  }else{
   const parts=decoded[id]
   compare(id==='sg.78.pull'?fitting(parts):Object.values(parts).flatMap(m=>m.xyz),r.extents)
   for(const [key,m] of Object.entries(parts)){
    if(r.variants)compare(m.xyz,r.variants[key])
    if(id==='sg.78.jacket')assert.deepEqual([r.pattern.sheets,r.pattern.boundary,r.pattern.shells],[15,198,20])
    else assert.equal(r.pattern,undefined)
    check(m,r.pattern)
   }
   delete decoded[id]
  }
 }
}
assert.deepEqual(Object.keys(decoded),[])

// Negative controls include two shells with opposite orientation. A net
// positive signed volume by itself is not a valid orientation test.
const {toe}=solids()['sz.3b.counter']
const {tri,xyz}=toe
const detect=(key,other)=>assert(inspect({xyz,tri:other})[key]>0,key)
detect('duplicate',tri.concat([tri[0].slice().reverse()]))
detect('nonManifold',tri.concat([tri[0]]))
detect('boundary',tri.slice(1))
detect('degenerate',tri.concat([[0,1,0]]))
detect('inconsistent',[tri[0].slice().reverse(),...tri.slice(1)])
const mixed={xyz:xyz.concat(xyz.map(([x,y,z])=>[x*.5+3000,y*.5,z*.5])),
 tri:tri.concat(tri.map(face=>face.map(i=>i+xyz.length).reverse()))}
assert.equal(inspect(mixed).reversed,1)
assert.throws(()=>inspect({xyz:[[0,NaN,0],...xyz.slice(1)],tri}))
assert.throws(()=>inspect({xyz,tri:[[0,1,xyz.length]]}))
console.log(unique.size,'named assets, indexed meshes',counts)
