import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { bearings, distantBearing, railWheel } from '../src/railHardware.ts'

const tau=2*Math.PI, V=(...v)=>new T.Vector3(...v), p=V(), ray=new T.Raycaster()
const same=(a,b,d=.0001)=>assert(Math.abs(a-b)<d,a+' ≠ '+b)
let clearance=Infinity, boreRays=0, range=0, marks=0
for(const fine of [false,true]){
  const raw=JSON.parse(readFileSync(new URL('../src/axleBox'+(fine?'':'Far')+'.json',import.meta.url)))
  const cooked=shapes[bearings[+fine]],{position,normal}=cooked.attributes
  assert.equal(cooked.name,'rail-cover')
  assert.equal(position.count,normal.count)
  assert(position.count>raw.position.length/3)
  assert.deepEqual([...cooked.index.array.slice(0,raw.index.length)],raw.index)
  for(let i=0;i<position.count;i++) {
    same(p.fromBufferAttribute(normal,i).length(),1)
    const {x,y,z}=p.fromBufferAttribute(position,i)
    if(i*3<raw.position.length){
      same(x,raw.position[i*3],1e-6);same(y,raw.position[i*3+1],1e-6);same(z,raw.position[i*3+2],1e-6)
    }else if(Math.hypot(x,y)*340>36){
      const a=Math.round(Math.atan2(y,x)*6/tau)*tau/6
      const r=Math.hypot(x*340-132*Math.cos(a),y*340-132*Math.sin(a))
      assert(r<(z*66<23.99?9:19))
    }else assert(Math.hypot(x,y)*340<(z*66<56.99?24:36))
  }
  const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(raw.position,3)).setIndex(raw.index)
  const part=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}))
  part.scale.set(340,340,66)
  part.updateMatrixWorld()
  for(let j=0;j<=6;j++) {
    const plug=j===6
    const x=plug?0:132*Math.cos(j*tau/6),y=plug?0:132*Math.sin(j*tau/6)
    const radii=plug?[23,34,41]:[8,17,22]
    for(let i=0;i<24;i++) {
      const dx=Math.cos(i*tau/24),dy=Math.sin(i*tau/24)
      for(const [n,r] of radii.entries()){
        ray.set(V(x+r*dx,y+r*dy,85),V(0,0,-1))
        const hit=ray.intersectObject(part,false)[0]
        if(n) same(hit.point.z,(plug?[0,57,66]:[0,24,34])[n])
        else assert(!hit)
        boreRays++
      }
      for(const [n,z] of (plug?[15,61]:[15,31]).entries()) {
        ray.set(V(x,y,z),V(dx,dy,0))
        const hit=ray.intersectObject(part,false)[0]
        assert(hit)
        clearance=Math.min(clearance,hit.distance-radii[n])
        boreRays++
      }
    }
  }
}
assert(clearance>.51,clearance)

// Check both sides at both gauges. Wheel tread height and fixed bearing
// position must be independent of the rotation of the witness mark.
const k=new Kit(null,true)
for(const side of [-1,1])for(const gauge of [.67,.68])for(const fine of [false,true]){
  for(let i=0;i<48;i++) {
    k.reset()
    k.at()
    const phase=-i*tau/48
    railWheel(k,side,gauge,phase,fine)
    let covers=0, contacts=0
    const m=new T.Matrix4()
    for(const {mat,kind} of k.buckets.values())for(let j=0;j<mat.length;j+=16){
      m.fromArray(mat,j)
      assert(m.determinant()>0)
      const pos=shapes[kind].attributes.position
      let bottom=Infinity
      for(let v=0;v<pos.count;v++){
        const {y,z}=p.fromBufferAttribute(pos,v).applyMatrix4(m)
        bottom=Math.min(bottom,y)
        if(y<.00001){assert(Math.abs(z-gauge*side)<.068);range++}
      }
      assert(bottom>-.000001)
      if(bottom<.00001)contacts++
      if(kind===bearings[+fine]){
        covers++
        p.set(0,0,1).applyMatrix4(m)
        same(p.x,0);same(p.y,.14);same(p.z,(gauge+.1205)*side)
      }
      if(kind==='b' && m.determinant()<1e-6){
        p.setFromMatrixPosition(m)
        same(p.x,.121*Math.cos(phase));same(p.y,.14+.121*Math.sin(phase));same(p.z,(gauge+.0583)*side)
        marks++
      }
    }
    assert.equal(contacts,1)
    assert.equal(covers,1)
  }
}
assert.equal(marks,384)
assert.equal(boreRays,1680)
console.log('PASS axle cover, clearances in mm, rolling marks and tread', {boreRays,clearance,marks,range})

import { calls, coast, span, bend } from './railViews.mjs'
import { trainPoint } from '../src/northLine.ts'
for(const t of [...calls,coast,span,bend]) {
  const w=trainPoint(t)
  same(t.x,w.x);same(t.z,w.z);same(t.a,w.a)
}

{
  const cast=new T.Mesh(shapes[distantBearing],new T.MeshBasicMaterial())
  cast.scale.set(340,340,66)
  cast.updateMatrixWorld()
  assert.equal(cast.geometry.index.count/3,456)
  let checks=0
  for(let n=0;n<6;n++){
    const angle=tau*n/6
    for(const [radius,z] of [[0,70],[44,66],[80,60],[132,38],[159,34]]){
      ray.set(V(Math.cos(angle)*radius,Math.sin(angle)*radius,85),V(0,0,-1))
      same(ray.intersectObject(cast)[0].point.z,z,.001)
      checks++
    }
  }
  console.log('PASS distant flange, shoulders, six bolt heads and centre cap',checks)
}
