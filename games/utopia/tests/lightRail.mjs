import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, labels, shapes } from '../src/kit.ts'
import { express,projector } from '../src/lightRail.ts'
import { bearings, distantBearing } from '../src/railHardware.ts'
import { riverRail } from '../src/riverRail.ts'
import { edges, segmentDist, stations } from '../src/map.ts'
import { railY, stops, trainPoint } from '../src/northLine.ts'
import { widthAt } from '../src/stationAccess.ts'

const k = new Kit(null, true)
const loop = { id: 0, station: 0, speed: 0, hold: 3, d: stations[0].d, y: 5.36 }
const material = new T.MeshBasicMaterial()
let maxFaces=0, maxParts=0, railContacts=0, doorSight=0, signs=0
function render(t, near, close = false) {
  k.reset()
  const q=trainPoint(t)
  express(k, t, near, close ? new T.Vector3(q.x,t.y+1,q.z) : undefined)
  const parts = []
  let triangles = 0
  for (const { mat, fx, col, kind } of k.buckets.values()) {
    const g = shapes[kind]
    assert(mat.every(Number.isFinite))
    for (let j = 0; j < mat.length; j += 16) {
      const mesh = new T.Mesh(g, material)
      mesh.matrixWorld.fromArray(mat, j)
      triangles += (g.index?.count ?? g.attributes.position.count) / 3
      const center = new T.Vector3().setFromMatrixPosition(mesh.matrixWorld)
      parts.push({ mesh, center, kind, effect: fx[j / 4], label: labels[fx[j / 4 + 1]], mask:fx[j/4+1],rgb: col.slice(j * 3 / 16, j * 3 / 16 + 3) })
    }
  }
  if (!close) {
    assert(parts.length < (near ? 380 : 50))
    assert(triangles < (near ? 13000 : 3100))
  } else {
    maxParts=Math.max(maxParts,parts.length)
    maxFaces=Math.max(maxFaces,triangles)
    assert.equal(parts.filter(o=>o.mesh.geometry.name==='rail-cover').length,20)
    // Two cabs, sixteen cab leaves and six end walls. The three
    // intermediate cars have 18 windows and 24 glazed sliding leaves.
    assert.equal(parts.filter(o=>o.effect===52).length,24)
    const panes=parts.filter(o=>o.mesh.geometry.name==='transit-pane')
    assert.equal(panes.filter(o=>o.mask===0).length,42)
    assert.equal(panes.filter(o=>o.mask===2).length,8)
    for(const [name,n] of [['sliding leaf',24],['door seal',24],['moulded bench',18]])
      assert.equal(parts.filter(o=>o.mesh.geometry.name===name).length,n,name)
    assert(parts.length<1700,parts.length)
    assert(triangles<480000,triangles)
  }
  return parts
}

const vertex = new T.Vector3()
function scan(part, fn) {
  const position = part.mesh.geometry.attributes.position
  for (let i = 0; i < position.count; i++)
    fn(vertex.fromBufferAttribute(position, i).applyMatrix4(part.mesh.matrixWorld))
}
const along = (p, a) => (p.x - a.x) * Math.cos(a.a) - (p.z - a.z) * Math.sin(a.a)

// Both gables, platforms and the Coral Bay stay cables are outside the
// original train envelope. Test in world space at all eight station sites.
const arrivals = stations.map((s, station) => ({ ...loop, station, d: s.d }))
for (const north of [-1, 1]) for (const [station, s] of stops.entries()) {
  if (station === 0 && north < 0 || station === stops.length - 1 && north > 0) continue
  arrivals.push({ id: 3, station, d: s.z, y: railY, hold: 2, speed: 0, north })
}
for (const t of arrivals) {
  const p = trainPoint(t), stop = stops[t.station], ground = t.north ? t.y + .045 : t.y - .01
  for (const [near,close] of [[true,false],[false,false],[true,true]]) {
    const parts = render(t, near, close)
    const lights = parts.filter(part => part.effect === 10)
    const heads = lights.filter(part => part.center.y<t.y+1)
    const lamps = lights.filter(part => part.center.y>=t.y+1)
    assert.equal(lamps.length, close?6:0)
    for(const lamp of lamps)assert(Math.abs(lamp.center.y-t.y-1.515)<1e-5)
    assert.equal(heads.length, 4)
    for (const { center, rgb } of heads) {
      const front = along(center, p) > 0
      assert.equal(rgb[1] > .65, front, 'headlights must face the direction of travel')
    }
    let contacts = 0
    for (const part of parts) {
      let lowest = Infinity
      scan(part, v => {
        lowest = Math.min(lowest, v.y)
        assert(v.y >= ground - 1e-5 && v.y < ground + 2.27)
        if (t.north) {
          assert(Math.abs(v.x - stop.x) < widthAt(t.station) - 2.63 / 2, 'north platform')
          assert(Math.abs(v.z - stop.z) < 12)
        } else {
          assert(Math.abs(along(v, p)) < 11.4)
          assert(Math.abs((v.x - p.x) * Math.sin(p.a) + (v.z - p.z) * Math.cos(p.a)) < 1.34)
        }
      })
      if (Math.abs(lowest - ground) < 1e-5) contacts++
    }
    if (!near) continue
    assert.equal(contacts, 20, 'four rolling surfaces per car must meet the rails')
    if(close) railContacts+=contacts
    const boards = parts.filter(part => part.effect === 5)
    assert.equal(boards.length, 2)
    const meshes = parts.map(p => p.mesh)
    for (const board of boards) {
      if(close) signs++
      assert.equal(board.label, t.north ? stops[t.north > 0 ? stops.length - 1 : 0].name : stations[t.station].name)
      const eye = new T.Vector3(0, 0, 4).applyMatrix4(board.mesh.matrixWorld)
      const aim = board.center.clone().sub(eye)
      const ray = new T.Raycaster(eye, aim.normalize())
      assert(ray.intersectObjects(meshes, false)[0]?.object === board.mesh, 'cab board obscured')
    }
    // Sight through both sliding leaves at every real boarding position.
    // At a two-track stop the opposite, track-facing doors stay closed.
    for (let i = -2; i <= 2; i++) {
      const a = trainPoint(t, i * 4.46)
      const local = new T.Matrix4().makeRotationY(a.a).setPosition(a.x, t.y, a.z)
      for (const s of [-1, 1]) for (const x of [-.87, .87]) {
        const eye = new T.Vector3(x + .094, .518, 1.25 * s).applyMatrix4(local)
        const aim = new T.Vector3(x + .094, .518, 0).applyMatrix4(local)
        const hit = new T.Raycaster(eye, aim.sub(eye).normalize()).intersectObjects(meshes, false)[0]
        const open = !t.north || s < 0 || t.station === 0 || t.station === stops.length - 1
        if(close) doorSight++
        const cabin=close && Math.abs(i)<2
        const both=!t.north || t.station === 0 || t.station === stops.length - 1
        if(cabin && open) {
          assert(!hit || hit.distance>2.17, 'open leaf reveals the width of the cabin')
          if(!both)assert(hit && hit.distance<2.32,'opposite leaf closed')
        } else assert(hit)
        assert.equal((hit?.distance ?? Infinity) > .225, open, 'sliding doors face the boarding side')
      }
    }
  }
}

// Sweep the approach and departure. The track used to cut diagonally
// through both platforms at Egret Island even with a stationary train.
const egret = stops[3]
for (const north of [-1, 1]) for (let dz = -23; dz <= 23; dz++) {
  const t = { id: 3, station: 3, d: egret.z + dz, y: railY, hold: 0, speed: 6, north }
  for (const part of render(t, true)) scan(part, v => {
    if (Math.abs(v.z - egret.z) <= 12) assert(Math.abs(v.x - egret.x) < widthAt(3) - 2.63 / 2)
  })
}

// Check actual pier centres rather than sampling the nominal centreline.
const bridge = new Kit(null)
riverRail(bridge)
let piers = 0
for (const b of bridge.buckets.values()) {
  if (b.kind !== 'round') continue
  for (let i = 0; i < b.mat.length; i += 16) {
    const [x, y, z] = b.mat.slice(i + 12, i + 15)
    if (Math.abs(y - (railY - 6.55)) > .001 || z <= -265 || z >= -104) continue
    assert(edges.every(e => segmentDist({ x, z }, e.a, e.b) >= 6.1), 'viaduct pier in roadway')
    piers++
  }
}
assert.equal(piers, 10, 'missing pier on station approach')

for (const t of [{ ...loop, hold: 0 }, { ...loop, speed: 3 }])
  for(const close of [false,true]) assert(!render(t, true,close).some(p => p.effect === 16), 'boarding light left on while moving')

// A gangway bridges adjacent cars, but their bodies must not pass the
// intervening track normal even on the tightest turn of the elevated loop.
for (const d of [352, 358, 360, 365, 370, 375, 381, 390]) {
  const t = { ...loop, d, hold: 0, speed: 8 }
  for(const close of [false,true]) {
    const parts = render(t, true,close)
    for (let i = -2; i <= 2; i++) {
      const car = trainPoint(t, i * 4.46)
      const first = trainPoint(t, (i - .5) * 4.46)
      const last = trainPoint(t, (i + .5) * 4.46)
      for (const part of parts) {
        if (Math.abs(along(part.center, car)) > 2.17) continue
        scan(part, v => {
          if (i > -2) assert(along(v, first) > 0, 'rear overlaps preceding car')
          if (i < 2) assert(along(v, last) < 0, 'nose overlaps following car')
        })
      }
    }
  }
}
console.log({railContacts,doorSight,signs,maxParts,maxFaces})
console.log('PASS loop and river trains, station clearance, piers, wheel contact, cab signs, sliding doors and bend clearance')

// Read lamp locations and aperture axes back from the physical assemblies.
// A lamp must not use the unlit saloon window mask. Probe the reflector
// and the operating emitter with the same ray on both lines.
{
  const edges=new Map(),index=shapes[projector].index
  for(let i=0;i<index.count;i+=3)for(let j=0;j<3;j++){
    const a=index.getX(i+j),b=index.getX(i+(j+1)%3)
    assert.notEqual(a,b)
    const key=Math.min(a,b)+'|'+Math.max(a,b)
    const old=edges.get(key)
    assert(old===undefined||old===b, key)
    edges.set(key,old===undefined?a:-1)
  }
  assert.equal(edges.size,index.count/2)
  assert([...edges.values()].every(n=>n===-1))
  const axis=new T.Vector3(),up=new T.Vector3(0,1,0),point=new T.Vector3(),r=new T.Raycaster()
  const local=new T.Vector3()
  let clearance=Infinity,rays=0,pods=0
  for(const t of arrivals){
    const rows=render(t,true,true)
    const dishes=rows.filter(q=>q.kind===projector)
    assert.equal(dishes.length,8)
    const glass=rows.filter(q=>q.mesh.geometry.name==='transit-pane' && q.mask===2)
    const sources=rows.filter(q=>q.kind==='disc'&&(q.effect===9||q.effect===10))
    for(const dish of dishes){
      axis.set(0,1,0).transformDirection(dish.mesh.matrixWorld)
      const a=dish.center.clone().addScaledVector(axis,.02)
      const lens=glass.find(g=>g.center.distanceTo(a)<.00001)
      assert(lens)
      assert(local.set(0,0,1).transformDirection(lens.mesh.matrixWorld).dot(axis)>.9999)
      const n=dish.mesh.geometry.attributes.position
      for(let j=0;j<n.count;j++){
        local.fromBufferAttribute(n,j).applyMatrix4(dish.mesh.matrixWorld)
        clearance=Math.min(clearance,axis.dot(point.copy(lens.center).sub(local)))
      }
      const lateral=new T.Vector3().crossVectors(axis,up)
      const meshes=[dish.mesh,...sources.map(q=>q.mesh)]
      for(let k=0;k<12;k++)for(const radius of [.014,.05]){
        const b=2*Math.PI*k/12
        r.set(point.copy(a).addScaledVector(lateral,radius*Math.cos(b))
          .addScaledVector(up,radius*Math.sin(b)),axis.clone().negate())
        const first=r.intersectObjects(meshes,false)[0]
        assert(first&&first.distance<.019,JSON.stringify([k,radius,axis.toArray(),dish.center.toArray(),first?.distance,sources.length]))
        assert.equal(first.object===dish.mesh,radius>.02)
        rays++
      }
      pods++
    }
  }
  assert(clearance>.0018,clearance)
  console.log('PASS lens, reflector and paired emitter in both cabs',{pods,rays,clearance,edges:edges.size})
}

// Livery continues across both cabs and the three intermediate cars.
// Ensure an open leaf cannot become an emitter at dusk or in another LOD.
{
  let paints=0,leaves=0,runs=0
  for(const t of [loop,{...loop,id:1},{...loop,id:2},arrivals.at(-1)])
    for(const hold of [0,.27,2])for(const [near,detail]of [[false,false],[true,false],[true,true]]){
      const train=render({...t,hold},near,detail)
      const swatches=train.filter(o=>Math.abs(o.center.y-(t.y+.675))<.0001)
      const paint=swatches.find(o=>o.effect===48)
      const band=train.filter(o=>o.rgb.every((v,i)=>v===paint.rgb[i]))
      const doors=band.filter(o=>o.kind==='b'&&Math.abs(new T.Vector3().setFromMatrixScale(o.mesh.matrixWorld).x-.306)<.000001)
      assert.equal(doors.length,near?40:0)
      assert.equal(band.length,detail?60:near?45:5)
      for(const panel of band)assert.equal(panel.effect,48)
      leaves+=doors.length;paints+=band.length;runs++
    }
  console.log('PASS route colour across closed, moving and open leaves, both cabs and three levels',{paints,leaves,runs})
}

// Select by the actual cap's world centre and outward normal, independently
// of the carriage centre, including both tracks at curves and stations.
{
  const levels = [bearings[1], bearings[0], distantBearing]
  const count=[0,0,0]
  let peak=0, transitions=0
  for(const t of [...arrivals,{...loop,d:372,hold:0,speed:8}])for(const sign of [-1,1]){
    const a=trainPoint(t,1.36)
    const axis=new T.Vector3(Math.sin(a.a)*sign,0,Math.cos(a.a)*sign)
    const origin=new T.Vector3(a.x,t.y+(t.north ? .185 : .13),a.z).addScaledVector(axis,(t.north ? .67 : .68)+.0875)
    for(const [r,tier] of [[-.18,1],[.18,0],[3.199,0],[3.201,1],[7.999,1],[8.001,2]]){
      const eye=origin.clone().addScaledVector(axis,r)
      k.reset()
      express(k,t,true,eye)
      let target=0, n=0, faces=0
      for(const {kind,mat} of k.buckets.values())if(shapes[kind].name==='rail-cover'){
        for(let i=0;i<mat.length;i+=16){
          const m=new T.Matrix4().fromArray(mat,i)
          const centre=new T.Vector3().setFromMatrixPosition(m)
          const delta=eye.clone().sub(centre)
          const front=delta.dot(new T.Vector3().setFromMatrixColumn(m,2))>0
          const index=delta.length()>8?2:front&&delta.length()<3.2?0:1
          assert.equal(kind,levels[index])
          if(centre.distanceTo(origin)<.00001) { assert.equal(index,tier);target++ }
          n++;count[index]++
          faces+=shapes[kind].index.count/3
        }
      }
      assert.equal(target,1)
      assert.equal(n,20)
      peak=Math.max(peak,faces)
      transitions++
    }
  }
  assert(peak<160000,peak)
  assert(count.every(v=>v>0))
  console.log('PASS per-journal range, facing and distance changes',{transitions,count,peak})
}
