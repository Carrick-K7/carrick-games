import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { street } from '../src/interiors.ts'
import { unit } from '../src/units.ts'
import { boards, pile } from '../src/rug.ts'
import { bowl, bed, play, fetch } from '../src/pets.ts'
import { petScene } from '../src/petView.ts'
import { ballRadius } from '../src/companion.ts'

const world=new Simulation(sample(),720), kit=new Kit(null)
const dogs=[...world.pets.dogs.values()]
assert(dogs.length>=15)
const point=new Vector3(), offset=new Vector3(), m=new Matrix4()
const close=(x,y)=>Math.abs(x-y)<1e-6
const bottom=new Map()
const samples=new Set()
let contacts=0, poses=0, moving=0, clearance=0
function check(p,walking=false){
  const l=p.owner.home, u=unit(l,p.owner.id), mid=u.front-u.depth/2
  const snap=p.snapshot()
  const frames=[]
  for(const cut of [true,false]){
    kit.reset()
    petScene(kit,p,cut?{cx:u.x,cz:mid}:undefined)
    const paws=[]
    let matFound=0, ball=0, basket=0
    for(const {kind,mat,fx} of kit.buckets.values())for(let i=0;i<mat.length;i+=16){
      const role=fx[i/4], slot=fx[i/4+1]
      if(![97,98].includes(role)) continue
      if(role===98) samples.add(slot)
      m.fromArray(mat,i)
      point.setFromMatrixPosition(m)
      offset.setFromMatrixScale(m)
      if(role===97 && slot===3 && close(offset.x,.197)){
        // At both orientations the water dish faces the window.
        const x=u.x+u.mirror*bowl.x,z=u.front-bowl.back+.0825
        const b=cut?{x:x-u.x,z:z-mid}:street(l,x,z)
        assert(close(point.x,b.x)&&close(point.z,b.z)&&close(point.y-offset.y*.5,boards))
        matFound++
      }
      if(role===97 && close(offset.x,.585)){
        assert(close(point.y-offset.y*.5,.26))
        basket++
      }
      if(role===97 && close(offset.x,2*ballRadius)){
        if(p.phase==='pickup')assert(close(point.y-ballRadius,pile(u.w,fetch.x,fetch.back)))
        if(!['pickup','ball','carry'].includes(p.phase))assert(close(point.y-ballRadius,boards))
        ball++
      }
      if(role!==98 || slot!==1 || !close(offset.x,.067)||!close(offset.y,.043))continue
      if(!bottom.has(kind)){
        shapes[kind].computeBoundingBox()
        bottom.set(kind,shapes[kind].boundingBox.min.y)
      }
      paws.push(point.clone())
      if(!cut||p.phase==='sleep') continue
      const local=point.x*u.mirror, back=u.front-point.z-mid
      const onPile=pile(u.w,local,back)
      const stance=point.y-.022-onPile
      assert(stance>-.00001 && stance<(walking?.066:.00001),'lost paw contact '+[p.phase,local,back,stance])
      if(stance<.00001){
        const gap=point.y+bottom.get(kind)*offset.y-onPile
        clearance=Math.max(clearance,Math.abs(gap))
        assert(Math.abs(gap)<.002,'sole off support')
        contacts++
      }else moving++
    }
    assert.equal(paws.length,4)
    assert.equal(matFound,1)
    assert.equal(basket,1)
    assert.equal(ball,1)
    if(p.phase==='sleep')for(const v of paws) assert(v.y>.33 && v.y<.337)
    frames.push(paws)
    assert.deepEqual(p.snapshot(),snap)
  }
  for(const [i,v] of frames[0].entries()){
    const b=street(l,u.x+v.x,mid+v.z), a=frames[1][i]
    assert(close(a.x,b.x)&&close(a.y,v.y)&&close(a.z,b.z))
  }
  poses++
}
for(const p of dogs){
  Object.assign(p,play,{age:2,phase:'rest',a:-Math.PI/2})
  check(p)
  Object.assign(p,bed,{phase:'sleep',a:-Math.PI/2})
  check(p)
  Object.assign(p,fetch,{phase:'pickup',a:Math.PI/2,back:fetch.back-.22})
  check(p)
  Object.assign(p,{phase:'eat',a:Math.PI,x:bowl.x+.225,back:bowl.back})
  check(p)
}
for(const mirror of [-1,1]){
  const p=dogs.find(p=>unit(p.owner.home,p.owner.id).mirror===mirror)
  assert(p)
  for(let i=0;i<=96;i++)for(const phase of ['stroll','ball']){
    const d=i/96
    Object.assign(p,{phase,age:.98*d,gait:5*Math.PI*d,x:play.x,back:1.6+.56*d,a:Math.PI/2+.11*mirror})
    check(p,true)
  }
}
assert.deepEqual([...samples].sort(),[0,1,2,3,4,5])
assert(moving>0 && contacts>0)
console.log('PASS paws, binding, mat, bowl pair, bed, ball, all coats in house and section',
  {dogs:dogs.length,poses,moving,contacts,clearance})

const { roomUniforms, petPatch } = await import('../src/roomLight.ts')
const day=roomUniforms(), cutaway=roomUniforms()
const pet=dogs[0]
pet.phase='jump'
pet.age=0
petPatch(day.petPatch.value,pet)
assert.equal(day.petPatch.value.w,1)
pet.age=.38
petPatch(day.petPatch.value,pet)
assert(Math.abs(day.petPatch.value.w-.21)<1e-6)
assert.equal(cutaway.petPatch.value.w,0)
petPatch(day.petPatch.value,undefined)
assert.deepEqual(day.petPatch.value.toArray(),[0,0,0,0])
