import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes, distantCanopies, horizonCanopies } from '../src/kit.ts'
import { transitPane } from '../src/transitGlass.ts'
import { CameraRig, viewpoints } from '../src/camera.ts'
import { Rides } from '../src/rides.ts'
import { wheelFollow } from './wheelFollow.mjs'
import { frame, rotateWheel, rim } from '../src/observationWheel.ts'
import { capsule, skirt, canopy, sill } from '../src/capsule.ts'
import { parkSeat } from '../src/parkArt.ts'
import { eyeHub } from '../src/eyeBearing.ts'
import fine from '../src/eyeHub.json' with {type:'json'}
import coarse from '../src/eyeHubFar.json' with {type:'json'}

const near=(a,b,t=.00002)=>assert(Math.abs(a-b)<t,[a,b])
const t=new T.Vector3(),cast=new T.Raycaster()
const paint=new T.MeshBasicMaterial({side:T.DoubleSide})
const tau=Math.PI*2
let samples=0,clear=Infinity,closed=0,triangles=0

// Probe the actual imported geometry in physical millimetres. For each
// anchor check both radii and the machined seating depth before assembly.
for(const [part,id] of [[fine,eyeHub],[coarse,distantCanopies.get(eyeHub)]]){
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(part.position,3))
    .setIndex(part.index).scale(2992,2992,610)
  const target=new T.Mesh(g,paint)
  const fitted=shapes[id]
  const data=fitted.getAttribute('position')
  let shank=0,washer=0,inserted=0
  for(let j=part.position.length/3;j<data.count;j++){
    t.fromBufferAttribute(data,j).multiply(new T.Vector3(2992,2992,610))
    const i=Math.floor(Math.atan2(t.y,t.x)*16/tau)
    const a=(i+.5)*tau/16
    const r=Math.hypot(t.x-1184*Math.cos(a),t.y-1184*Math.sin(a))
    if (t.z<143.999)shank=Math.max(shank,r)
    else washer=Math.max(washer,r)
    assert(t.z>=0 && t.z<=248.01)
    inserted++
  }
  near(shank,48,.003);near(washer,101,.003);assert(inserted>2000)
  const bore=(x,y,z,a)=>{
    cast.set(t.set(x,y,z),new T.Vector3(Math.cos(a),Math.sin(a),0))
    const hit=cast.intersectObject(target,false)[0]
    assert(hit);samples++
    return hit.distance
  }
  for(let i=0;i<144;i++)clear=Math.min(clear,bore(0,0,301,i*tau/144)-446)
  for(let i=0;i<16;i++){
    const a=(i+.5)*tau/16,x=1184*Math.cos(a),y=1184*Math.sin(a)
    cast.set(t.set(x,y,700),new T.Vector3(0,0,-1))
    assert.equal(cast.intersectObject(target,false).length,0)
    for(let j=0;j<36;j++){
      const b=j*tau/36
      const r1=bore(x,y,98,b),r2=bore(x,y,179,b)
      assert(r1<=55.02&&r2<=110.02)
      clear=Math.min(clear,r1-shank,r2-washer)
      cast.set(t.set(x+82*Math.cos(b),y+82*Math.sin(b),700),new T.Vector3(0,0,-1))
      near(cast.intersectObject(target,false)[0].point.z,144,.001)
      samples++
    }
  }
}
assert(clear>3,clear)
console.log('PASS 16 paired fasteners in two hub levels',{samples,clear})

for(const root of [skirt,canopy,sill]){
  for(const kind of [root,distantCanopies.get(root)]){
    const g=shapes[kind],pos=g.getAttribute('position'),e=new Map()
    let volume=0
    for(let i=0;i<g.index.count;i+=3){
      const v=[0,1,2].map(q=>new T.Vector3().fromBufferAttribute(pos,g.index.getX(i+q)))
      const [a,b,c]=v
      assert(t.subVectors(b,a).cross(c.clone().sub(a)).lengthSq()>1e-20)
      volume+=a.dot(t.crossVectors(b,c))/6
      for(let q=0;q<3;q++){
        const x=v[q].toArray().join(','),y=v[(q+1)%3].toArray().join(',')
        const key=[x,y].sort().join('/')
        if(e.has(key))assert.equal(e.get(key),y+'>'+x)
        e.set(key,e.has(key)?null:x+'>'+y)
      }
      triangles++
    }
    assert(volume>0,volume)
    assert([...e.values()].every(x=>x===null))
    closed++
  }
}
for (const id of [rim,distantCanopies.get(rim),horizonCanopies.get(rim)]) {
  const pos=shapes[id].getAttribute('position')
  for(let i=0;i<pos.count;i++)near(Math.hypot(Math.hypot(pos.getX(i),pos.getY(i))-.5,pos.getZ(i)),.00367,1e-7)
}
console.log('PASS closed cabin shells and concentric rim sections',{closed,triangles})

// Measure the built upholstery, seat pedestals and armrests against the
// eight real glass planes. The transit shader unfolds UVs in local XY.
let fitSamples=0,furniture=0,minGlass=Infinity,boards=0,studs=0,stepHeight=0
function checkSeat(bay,q,nearby,fine){
  const model=new Kit(null,true)
  capsule(model,0,0,bay,0,nearby,fine)
  const panes=model.buckets.get(transitPane).mat
  const lines=[]
  for(let i=0;i<panes.length;i+=16){
    const m=new T.Matrix4().fromArray(panes,i)
    const n=new T.Vector3(0,0,1).transformDirection(m)
    const d=n.dot(new T.Vector3().setFromMatrixPosition(m))
    assert(d>.91*q)
    lines.push({n,d})
  }
  assert.equal(lines.length,8)
  const p=new T.Vector3(),m=new T.Matrix4()
  let count=0
  for(const b of model.buckets.values()){
    for(let j=0;j<b.mat.length;j+=16){
      m.fromArray(b.mat,j)
      p.setFromMatrixPosition(m).multiplyScalar(1/q)
      // Omit the glazing channels on the lower window edge.
      if(b.kind==='b' && Math.abs(p.y+1.865)<.00001)continue
      if(Math.abs(p.x)<.45 || Math.abs(p.z)>.52 || p.y> -1.37||p.y< -2)continue
      const pos=shapes[b.kind].getAttribute('position')
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).applyMatrix4(m)
        for(const {n,d} of lines){
          const margin=d-n.dot(p)
          minGlass=Math.min(minGlass,margin)
          assert(margin>.003,[bay,nearby,fine,b.kind,i,margin])
          fitSamples++
        }
      }
      furniture++;count++
    }
  }
  assert.equal(count,fine?24:6)
}
function checkBoarding(fixed,bay,floor,apron,bottom){
  const d=new T.Vector3(),m=new T.Matrix4(),p=new T.Vector3()
  const boardsAt=[],pinsAt=[]
  for(const b of fixed.buckets.values()){
    for(let j=0;j<b.mat.length;j+=16){
      m.fromArray(b.mat,j)
      d.setFromMatrixScale(m)
      p.setFromMatrixPosition(m)
      if(p.z<apron+.21)continue
      if(b.kind==='b'&& Math.abs(d.y-.012)<1e-6){
        stepHeight=Math.max(stepHeight,Math.abs(p.y+.5*d.y-bottom))
        near(p.y+.5*d.y,floor+.009)
        boardsAt.push([p.x,p.z,d.x,d.z,p.y+.5*d.y])
      }
      if(b.kind==='pole'&&Math.abs(d.y-.005)<1e-6)pinsAt.push(p.clone())
    }
  }
  assert.equal(boardsAt.length,bay?34:28)
  assert.equal(pinsAt.length,2*boardsAt.length)
  for(const p of pinsAt){
    const hit=boardsAt.filter(([x,z,w,d])=>Math.abs(p.x-x)+.007<w*.5&&Math.abs(p.z-z)+.007<d*.5)
    assert.equal(hit.length,1)
    assert(p.y-.0025<hit[0][4]&&p.y+.0025>hit[0][4])
  }
  assert(stepHeight<.004)
  boards+=boardsAt.length;studs+=pinsAt.length
}

let poses=0,origins=0,angles=0,panes=0
let deck=Infinity,rail=Infinity,gap=Infinity,head=Infinity
const k=new Kit(null,true)
const rows=(key)=>k.buckets.get(key)?.mat??[]
for (const bay of [true,false]){
  const n=bay?24:20,R=bay?16:8.2,h=bay?20.1:10.18,q=bay?1:.493
  const arm=bay?1.371:.689, floor=bay?2.006:.945, apron=bay?1.127:.568
  const fixed=new Kit(null,false,true)
  frame(fixed,bay)
  checkBoarding(fixed,bay,floor,apron,h-R-2.087*q)
  for(const [nearby,fine]of [[true,true],[true,false],[false,false]])checkSeat(bay,q,nearby,fine)
  assert([...fixed.buckets.values()].some(b=>b.kind==='round'&&b.mat.some((v,i)=>
    i%16===13&&Math.abs(v+.059-floor)<.00001)))
  for(const kind of [skirt,canopy,sill]){
    const g=shapes[kind]
    g.computeBoundingBox()
    const z0=g.boundingBox.max.z*q
    deck=Math.min(deck,apron-z0)
    rail=Math.min(rail,arm-.00367*R*2-z0)
  }
  // During an entire revolution the distance between the two nearest
  // pins is constant. Include the skirt return and both canopy lips.
  gap=Math.min(gap,2*R*Math.sin(Math.PI/n)-q*Math.hypot(2.33,2.025))
  near(h-R-2.087*q,floor,.01)
  for(const d of [3,60,198]){
    const steps=360
    for(let f=0;f<steps;f++){
      const seconds=f*(bay?88:tau/.071)/steps
      k.reset()
      rotateWheel(k,seconds,bay,d)
      const tubs=rows(skirt), tops=rows(canopy), windows=rows(transitPane)
      assert.equal(tubs.length,16*n)
      assert.equal(tops.length,tubs.length)
      assert.equal(windows.length,8*16*n)
      for(let j=0;j<n;j++){
        const r=j*16
        const a=(bay?-Math.PI/2:0)+tau*(f/steps+j/n)
        const x=R*Math.cos(a),y=h+R*Math.sin(a)
        for(const list of [tubs,tops]){
          near(list[r+12],x);near(list[r+13],y);near(list[r+14],0)
          near(list[r+4],0);near(list[r+5],q);near(list[r+6],0)
          origins++
        }
        if(bay&&!j){
          const p=parkSeat('wheel',seconds)
          near(p.x,x+98);near(p.y,y-1.22);near(p.z,157.28)
          head=Math.min(head,y-.779-p.y)
          assert(Math.abs(p.x-98-x)<.31&&p.y>y-1.84)
        }
        angles++
      }
      {
        for(let j=0;j<windows.length;j+=16) {
          const i=Math.floor(j/128)*16
          const p=Math.hypot(windows[j+12]-tubs[i+12],windows[j+14])/q
          assert(p>=.932&&p<1,[bay,p])
          near(windows[j+13]-tubs[i+13],-1.323*q)
          panes++
        }
      }
      poses++
    }
  }
}
assert(deck>.02 && rail>.08 && gap>.5 && head>.41,{deck,rail,gap,head})
console.log('PASS upholstered seats and platform boarding',{fitSamples,furniture,minGlass,boards,studs,stepHeight})
console.log('PASS 24 and 20 upright cars, central view and platform clearance',{poses,origins,angles,panes,deck,rail,gap,head})

// Verify the actual zoom controls and follow camera, including a close
// pass at each pier. The orbit is 88 seconds, sampled at 24 Hz. The
// default heading is locked for this test. Manual panning is independent.
const cam = new T.PerspectiveCamera(39, 16 / 9, .16, 2000)
const rig = new CameraRig(cam)
const world = {speed:0, t:0, rides:new Rides()}
rig.startActivity('wheel', world)
const front = new Kit(null, false, true)
frame(front, true)
const members = [], v = new T.Vector3(), mat = new T.Matrix4()
let elements = 0, points = 0
rig.zoom(-2000, 0, 0)
near(rig.rideDistance, .54)
rig.update(0, world, true)
const minY = cam.position.y, minZ = cam.position.z - 157
// Every point of each triangle is on the same safe side of at least one
// of these three planes as all its vertices. The two sloped chords need
// the third plane. The boarding stairs are below the horizontal plane.
let clearance = Infinity
const slope = .1
for (const b of front.buckets.values()) {
  const mesh = shapes[b.kind], pos = mesh.attributes.position
  for (let i=0; i<b.mat.length; i+=16) {
    mat.fromArray(b.mat, i)
    const dim = new T.Vector3().setFromMatrixScale(mat)
    if (dim.y>17) {
      const foot = new T.Vector3(0,-.5,0).applyMatrix4(mat)
      const dir = new T.Vector3(0,1,0).transformDirection(mat)
      members.push({foot, dir, length:dim.y, radius:dim.x/2})
    }
    let height = -Infinity, depth = -Infinity, tilt = -Infinity
    for (let j=0; j<pos.count; j++) {
      v.fromBufferAttribute(pos,j).applyMatrix4(mat)
      height = Math.max(height, v.y)
      depth = Math.max(depth, v.z)
      tilt = Math.max(tilt, v.z+slope*v.y)
      points++
    }
    const separation = Math.max(minY-height, minZ-depth, (minZ+slope*minY-tilt)/Math.hypot(1,slope))
    clearance = Math.min(clearance, separation)
    elements++
  }
}
assert.equal(members.length, 8)
assert(clearance>.35, clearance)
let samplesAtZoom = 0, closest = Infinity, corner = 0
for (const zoom of [.54,.5625,.6,.625,.637,.66,.675,.7,.75,.8,.9,1,1.5,2.4]) {
  rig.zoom(Math.log(zoom / rig.rideDistance)/.00134, 0, 0)
  near(rig.rideDistance, zoom)
  for (let i=0; i<24*88; i++) {
    world.t = i/24
    rig.update(0, world, true)
    const eye = cam.position
    assert(eye.y>=minY-1e-6 && eye.z-157>=minZ-1e-6)
    corner = Math.max(corner, cam.near*Math.hypot(1, Math.tan(cam.fov*Math.PI/360)*Math.hypot(1,cam.aspect)))
    for (const {foot,dir,length,radius} of members) {
      v.set(eye.x-98,eye.y,eye.z-157).sub(foot)
      const projected = Math.min(length, Math.max(0,v.dot(dir)))
      closest = Math.min(closest,v.addScaledVector(dir,-projected).length()-radius)
    }
    samplesAtZoom++
  }
}
assert(closest>.37 && clearance>corner+.1, {closest,clearance,corner})
let locked = 0
for (const shot of wheelFollow({morning:[572,0],rain:[1215,3]})) {
  const distance = Math.hypot(...shot.eye.map((x,i)=>x-shot.aim[i]))
  rig.zoom(Math.log(distance/12/rig.rideDistance)/.00134, 0, 0)
  world.t = shot.elapsed
  rig.update(0, world, true)
  const target = cam.getWorldDirection(v).multiplyScalar(distance).add(cam.position)
  near(cam.position.distanceTo(new T.Vector3(...shot.eye)),0)
  near(target.distanceTo(new T.Vector3(...shot.aim)),0)
  near(shot.fov,cam.fov)
  locked++
}
assert.equal(locked,16)
console.log('PASS wheel follow zoom and near plane at the two piers',
  {samplesAtZoom, closest, clearance, corner, elements, points, locked})

// A saved view on the other side of the wheel must not send the lens
// through the rim or a pier on the way to the cabin. Include a paused
// start and several first-frame lengths, in both screen orientations.
let entries = 0, deviation = 0
for (const aspect of [16/9, 9/16]) {
  const camera = new T.PerspectiveCamera(39,aspect,.16,2100)
  const arrival = new CameraRig(camera)
  for (const i of viewpoints.keys()) for (let phase=0; phase<88; phase++) {
    world.t = phase
    const desired = world.rides.breakers.camera('wheel', phase)
    const ground = desired.d*Math.cos(desired.pitch)
    const eye = new T.Vector3(desired.x + ground*Math.sin(desired.yaw),
      desired.y + desired.d*Math.sin(desired.pitch),desired.z + ground*Math.cos(desired.yaw))
    for (const dt of [0,1/120,1/60,1/30,.16]) {
      arrival.fly(i)
      arrival.update(0,world,true)
      arrival.startActivity('wheel',world)
      arrival.update(dt,world)
      assert.equal(arrival.rideDistance,1)
      deviation = Math.max(deviation,eye.distanceTo(camera.position))
      assert(deviation<1e-6,[i,phase,dt,aspect,deviation])
      entries++
    }
  }
}
console.log('PASS wheel view opens at the tracked cabin', {entries, deviation})
