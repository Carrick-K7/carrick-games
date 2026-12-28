import assert from 'node:assert/strict'
import * as T from 'three'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { Rooms } from '../src/venues.ts'
import { Kit, shapes } from '../src/kit.ts'
import { bedFrame, pillow } from '../src/bedroom.ts'
import { unit } from '../src/units.ts'
import { pedestrian } from '../src/residents.ts'
import { quilt } from '../src/quilt.ts'
import { scalp } from '../src/portrait.ts'
import { sock, outsole, upper } from '../src/footwear.ts'
import { upperFloor } from '../src/childhood.ts'

// Bin the actual blanket triangles in the XZ plane. The lip folds back
// underneath itself, so compare with the outermost hit along each ray.
const cloth=shapes[quilt],pos=cloth.attributes.position
const cells=new Map()
const index=(x,z)=>Math.floor(x*48)+100*Math.floor(z*48)
for(let i=0;i<cloth.index.count;i+=3){
 const [a,b,c]=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(pos,cloth.index.getX(i+j)))
 const min=a.clone().min(b).min(c),max=a.clone().max(b).max(c)
 for(let x=Math.floor(min.x*48);x<=max.x*48;x++)for(let z=Math.floor(min.z*48);z<=max.z*48;z++){
   const n=x+100*z
   if(!cells.has(n))cells.set(n,[])
   cells.get(n).push([a,b,c])
 }
}
const cast=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),pt=new T.Vector3()
function top(x,z){
 cast.origin.set(x,2,z)
 let best=-1
 for(const [a,b,c] of cells.get(index(x,z))??[]){
  if(cast.intersectTriangle(a,b,c,false,pt)) best=Math.max(best,pt.y)
 }
 return best
}
let checked=0, lowest=1
const local=new T.Matrix4(), inv=new T.Matrix4(), bodyPoint=new T.Vector3()
function underCover(k) {
  inv.fromArray(rows(k,quilt)).invert()
  for(const b of k.buckets.values()){
    if(b.kind===quilt || !b.mat.length)continue
    const vertices=shapes[b.kind].attributes.position
    for(let i=0;i<b.mat.length;i+=16){
      local.fromArray(b.mat,i).premultiply(inv)
      for(let j=0;j<vertices.count;j++){
        bodyPoint.fromBufferAttribute(vertices,j).applyMatrix4(local)
        // The head and neck are visible above the curved opening.
        if(bodyPoint.z<.025)continue
        const gap=top(bodyPoint.x,bodyPoint.z)-bodyPoint.y
        if(gap<-.00001)assert.fail(b.kind+' protrudes through blanket at '+bodyPoint.toArray()+' by '+(-gap))
        lowest=Math.min(lowest,gap)
        checked++
      }
    }
  }
}

const city = new Simulation(sample(),1365)
const ma = city.people.find(p=>p.name==='马雨桐')
const house = ma.home
assert.equal(house.id,2057)
const bed = new Kit(null), actor = new Kit(null)
const material = new T.MeshBasicMaterial()
const ray = new T.Raycaster(), point = new T.Vector3(), down = new T.Vector3(0,-1,0)
const mat = new T.Matrix4(), crown = shapes[scalp].attributes.position
let minimum = Infinity, maximum = -Infinity, samples=0
const rows = (k,part)=>k.buckets.get(part)?.mat ?? []
for (const j of [0,1]) {
  const rooms = new Rooms()
  const family = [36,63,1,10].map((age,i)=>({
    ...city.people[i], id:540+i*2+j, age, hidden:true, at:house, home:house,
    visit:undefined, ox:0, oz:0,
  }))
  for(const p of family) rooms.enter(p,1365)
  for(let i=0;i<750;i++) for(const p of family) rooms.advance(p,.05,1365)
  const u=unit(house,j)
  for(const sleeper of family){
    const v=sleeper.visit, loft=Boolean(v.floor)
    assert(v.still && !v.motion && v.unit===j && v.phase==='就寝休息')
    const x=u.x+u.mirror*(u.w/2-(loft?.677:.618)), y=.231+v.floor*upperFloor, z=u.front-(loft?2.74:4.47)
    bed.reset()
    bedFrame(bed,x,y,z,loft?1.086:.934,0xf3df8a,u.mirror,false,loft)
    const pads=rows(bed,pillow)
    assert.equal(pads.length,32)
    const mesh=new T.Mesh(shapes[pillow],material)
    mesh.matrixAutoUpdate=false
    mesh.matrix.fromArray(pads,v.x<x?0:16)
    mesh.updateMatrixWorld(true)
    assert(Math.abs(mesh.matrix.elements[12]-v.x)<.025)
    for(const id of [ma.id,0,1,27,3671,622]) for(const age of [0,1,5,6,11,12,17,ma.age,74]){
      const p={...sleeper,id,age,x:v.x,z:v.z,a:v.a}
      actor.reset()
      pedestrian(actor,p,1,false,3.31)
      assert.equal(rows(actor,outsole).length+rows(actor,upper).length,0)
      assert.equal(rows(actor,sock).length,32)
      if(j===0 && v.slot===0){
        // Measure both extremes of the independent quilt breathing cycle.
        for(const t of [Math.PI/2,Math.PI*1.5]){
          actor.reset()
          pedestrian(actor,p,1,false,(t+Math.ceil(id/(2*Math.PI))*2*Math.PI-id)/1.8)
          underCover(actor)
        }
        actor.reset()
        pedestrian(actor,p,1,false,3.31)
      }
      const head=rows(actor,scalp)
      assert.equal(head.length,16)
      mat.fromArray(head)
      // The contact patch belongs on the inner half of its own pillow.
      const setback = mat.elements[14] - mesh.matrix.elements[14]
      assert(setback > .043 && setback < .053)
      // Compare actual vertices with the upper triangles, in the same
      // bed frame. Ignore the different-sized vertical headboard cushions.
      let gap=Infinity
      for(let i=0;i<crown.count;i++) {
        point.fromBufferAttribute(crown,i).applyMatrix4(mat)
        assert(point.z > z-.618,'hair inside headboard')
        if(point.y>y+.512) continue
        const h=point.y
        ray.set(point.setY(y+1),down)
        const hit=ray.intersectObject(mesh)[0]
        if(hit)gap=Math.min(gap,h-hit.point.y)
      }
      minimum=Math.min(minimum,gap)
      maximum=Math.max(maximum,gap)
      samples++
    }
  }
}
assert(checked>700000)
console.log({samples,minimum,maximum,checked,lowest})
assert(minimum>=0 && maximum<.003,'head outside pillow contact band')
console.log('PASS pillow contact, headboard clearance, two mirrors, four slots, footwear and nine ages')
