import assert from 'node:assert/strict'
import { Matrix4, Vector3, Mesh, Raycaster } from 'three'
import { built, sample } from '../src/city.ts'
import { Simulation } from '../src/simulation.ts'
import { dwelling, unitCount, unit, homeSeat } from '../src/units.ts'
import { street } from '../src/interiors.ts'
import { Kit, shapes } from '../src/kit.ts'
import { household } from '../src/living.ts'
import { seatPad, seatWelt, cushion, stoolWelt } from '../src/softFurnishing.ts'
import { cup, upright } from '../src/pottery.ts'
import { boards, pile } from '../src/rug.ts'

const world=new Simulation(sample(),620)
const k=new Kit(null), ids=[seatPad,seatWelt,cushion,stoolWelt,cup,upright]
const roles=new Set()
function furniture(){
  const pieces=Object.fromEntries(ids.map(id=>[id,[]]))
  for(const {kind,mat,fx} of k.buckets.values()){
    for(let i=0;i<mat.length;i+=16){
      const j=i/4
      if(fx[j]===97){
        roles.add(fx[j+1])
        if(fx[j+1]>=1 && fx[j+1]<=4) assert(fx[j+2]>0 && fx[j+3]>0)
      }
      pieces[kind]?.push(new Matrix4().fromArray(mat,i))
    }
  }
  return pieces
}
const top=new Vector3(0,.5,0)
let seats=0, cups=0, homes=0, mirrored=0
for(const l of world.lots){
  if(!built(l)||!dwelling(l))continue
  for(let j=0;j<unitCount(l);j++){
    const u=unit(l,j), mid=u.front-u.depth/2
    homes++
    if(u.mirror===-1)mirrored++
    for(const cut of [false,true]){
      k.reset()
      household(k,world,l,j,cut?{floor:0,right:true,rear:true}:undefined)
      const pieces=furniture()
      assert.equal(pieces[seatPad].length,3)
      assert.equal(pieces[seatWelt].length,3)
      assert.equal(pieces[cushion].length,3)
      assert.equal(pieces[stoolWelt].length,1)
      assert.deepEqual(pieces[cup],pieces[upright], 'teacup handle mount')
      cups+=pieces[cup].length
      for(let i=1;i<=3;i++){
        const a=homeSeat(l,j,i)
        const b=cut ? {x:a.x-u.x,z:a.z-mid}:street(l,a.x,a.z)
        const pos=new Vector3(b.x,.555,b.z)
        const found=pieces[seatPad].find(m=>{
          const local=pos.clone().applyMatrix4(m.clone().invert())
          return Math.abs(local.x)<.145 && Math.abs(local.z)<.001 && Math.abs(local.y-.5)<.0001
        })
        assert(found,'seat reservation moved at '+l.id)
        const p=top.clone().applyMatrix4(found)
        assert(pieces[seatWelt].some(m=>new Vector3(0,.053,0).applyMatrix4(m).distanceTo(p)<1e-6))
        seats++
      }
    }
  }
}
const seat=new Mesh(shapes[seatPad])
let flat=0
for(const x of [-.225,-.127,0,.12,.225])for(const z of [-.203,0,.203]){
  const caster=new Raycaster(new Vector3(x,1,z),new Vector3(0,-1,0))
  const hit=caster.intersectObject(seat)[0]
  assert(hit && Math.abs(hit.point.y-.5)<.00001, 'support surface rolled away under the pelvis')
  flat++
}
assert(homes>=400 && mirrored>0 && seats===6*homes && cups>=homes && flat>0)
for(const n of [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19]) assert(roles.has(n),'surface '+n)
assert.equal(boards,.2315)
assert.equal(pile(3,0,1.69),boards)
assert(Math.abs(pile(3,0,2.565)-.26)<1e-7)
console.log('PASS seat planes, upholstery, welt alignment, cup handles, room finishes', {homes,mirrored,seats,cups,flat})

// The toys arrive with the family in the same sample as the balcony.
// Measure absolute contact against the top in both directions. Inspect
// real vertices, including the turned wheels rather than nominal radii.
world.life.meet(world,world.life.featured(world))
world.life.advance(world,4)
const child=world.people.find(p=>p.age===0)
assert.equal(child.home.id,2198)
const { nursery, wardrobe, slidingPanel }=await import('../src/joinery.ts')
const v=new Vector3()
function bounds(visit){
  for(const {kind,mat} of k.buckets.values()){
    const arr=shapes[kind].attributes.position
    for(let j=0;j<mat.length;j+=16){
      const m=new Matrix4().fromArray(mat,j)
      let min=Infinity,max=-Infinity, edge=Infinity
      for(let i=0;i<arr.count;i++){
        v.fromBufferAttribute(arr,i).applyMatrix4(m)
        min=Math.min(min,v.y)
        max=Math.max(max,v.y)
        edge=Math.min(edge,Math.abs(v.x))
      }
      visit(min,max,edge,m)
    }
  }
}
let wheels=0,blocks=0,opening=Infinity
for(const side of [-1,1]){
  k.reset()
  wardrobe(k,0,0,side)
  let cap=-Infinity
  bounds((_,y)=>cap=Math.max(cap,y))
  assert(Math.abs(cap-1.5)<1e-5)
  k.reset()
  nursery(k,0,.18)
  bounds((lo,hi,_,m)=>{
    assert(lo>cap-1e-5 && hi<2)
    if(Math.abs(m.elements[13]-1.548)<1e-6 && hi-lo>.095){
      assert(Math.abs(lo-cap)<1e-5)
      wheels++
    }
    if(hi-lo>.123 && Math.abs(m.elements[14]+.273)<1e-6){
      const i=Math.round((lo-cap)/.124)
      assert(i>=0 && i<3 && Math.abs(lo-cap-.124*i)<1e-5)
      blocks++
    }
  })
  for(const cut of [false,true])for(const width of [7.66/3,7.66/2,6.23,6.53,7.02]){
    const span=width*.5-.405
    k.reset()
    slidingPanel(k,side*(.405+span*.5),0,span,side,cut)
    bounds((lo,hi,d)=>{
      assert(lo>=.229 && hi<(cut?.69:2.031))
      opening=Math.min(opening,d)
    })
  }
}
assert.equal(wheels,8)
assert.equal(blocks,6)
assert(opening>.3945)
console.log('PASS toy wheels, painted blocks and sliding partition in mirrored homes', {wheels,blocks,opening})

const back=new Mesh(shapes[cushion])
for(const side of [-1,1]){
  function radius(z){
    const r=new Raycaster(new Vector3(side,.102,z),new Vector3(-side,0,0))
    return Math.abs(r.intersectObject(back)[0].point.x)
  }
  for(const z of [-.2248,.2248])assert(radius(0)-radius(z)>.082)
}
