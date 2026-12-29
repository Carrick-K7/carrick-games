import assert from 'node:assert/strict'
import * as T from 'three'
import { CameraRig } from '../src/camera.ts'
import { Coupe } from '../src/coupe.ts'
import { cockpitArt, coupeArt } from '../src/coupeArt.ts'
import { Kit, shapes } from '../src/kit.ts'
import * as upholstery from '../src/driverPadding.ts'
import { fleet } from '../src/fleet.ts'
import { transitPane } from '../src/transitGlass.ts'
import { tyre, bezel, bowl, runningLights } from '../src/runningGear.ts'
import { cabin } from '../src/street.ts'

const kit = new Kit(new T.MeshBasicMaterial())
const ray = new T.Raycaster()
const close = (a, b) => Math.abs(a - b) < 1e-6
function parts() {
  const list = []
  const inverse = kit.base.clone().invert()
  for (const { kind, mat, fx } of kit.buckets.values()) {
    for (let i = 0; i < mat.length; i += 16) {
      const part = new T.Mesh(shapes[kind], kit.material)
      part.matrixWorld.fromArray(mat, i)
      part.local = new T.Vector3().setFromMatrixPosition(part.matrixWorld).applyMatrix4(inverse)
      part.fx = fx[i / 4]
      assert(part.matrixWorld.determinant() > 0)
      list.push(part)
    }
  }
  return list
}

// Read the illuminated segments as seen from the actual driver's eye.
function display(cam, list, expected) {
  const digits = String(expected).split('')
  const masks = digits.map(() => 0)
  for (const part of list) {
    const { x, y, z } = part.local
    if (part.fx !== 11 || !close(x, .355)) continue
    const p = new T.Vector3().setFromMatrixPosition(part.matrixWorld).project(cam)
    assert(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1)
    ray.setFromCamera(p, cam)
    assert(ray.intersectObjects(list, false)[0]?.object === part, 'obstructed speed display')
    const column = z / .016 + (digits.length - 1) / 2
    const index = Math.round(column)
    const row = Math.round((y + .157) / .0065)
    const segment = row === 2 ? 0 : row === -2 ? 3 : row === 0 ? 6 :
      column > index ? (row > 0 ? 1 : 2) : (row > 0 ? 5 : 4)
    masks[index] |= 1 << segment
  }
  const codes = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111]
  assert.deepEqual(masks.map(m => codes.indexOf(m)).join(''), String(expected))
}

for (const kind of ['coupe', 1, 2]) {
  const cam = new T.PerspectiveCamera(39, kind === 2 ? .5 : 1.6, .16, 2000)
  const rig = new CameraRig(cam)
  const w = { coupe: new Coupe(), reserved: () => false, mount() {}, throttle: 1, rooms: {} }
  const v = rig.explore(w)
  const sport = kind === 'coupe'
  const car = sport ? w.coupe : { kind, limit: 12 }
  Object.assign(car, { x: 22, y: .107, z: 50, a: .41, slope: .12, speed: 10, color: 0x8fdabc })
  if (sport) {
    car.cockpit = true
    v.pilot()
  } else v.drive(car)
  function draw() {
    rig.update(0, w, true)
    kit.reset()
    if (sport) cockpitArt(kit, car)
    else cabin(kit, v)
    const list = parts()
    for (const y of [-.15, 0, .25]) for (const x of [-.45, 0, .45]) {
      ray.setFromCamera({ x, y }, cam)
      assert.equal(ray.intersectObjects(list, false).length, 0, 'blocked windscreen')
    }
    return list
  }
  const marker = list => list.find(p => p.geometry === shapes.pole && p.local.y > -.15).local.z
  const straight = draw()
  display(cam, straight, sport ? 36 : 72)
  assert(close(marker(straight), 0))
  car.x += .5
  car.a += .08
  if (sport) car.steer = .67
  const turn = draw()
  display(cam, turn, sport ? 36 : 72)
  const left = marker(turn)
  assert(left < 0)
  assert.equal(marker(draw()), left)
  car.x += .5
  car.a -= .08
  if (sport) car.steer = -.67
  const right = draw()
  display(cam, right, sport ? 36 : 72)
  assert(marker(right) > 0)

  car.a -= .03
  if (sport) Object.assign(car, { steer: 0, braking: true })
  else Object.assign(w, { throttle: -1 })
  car.speed = sport ? -2 : 15
  const braking = draw()
  display(cam, braking, sport ? 7 : 108)
  assert.equal(braking.filter(p => p.fx === 10).length, 1)
  car.speed = 0
  if (sport) Object.assign(car, { braking: false, assist: {} })
  else Object.assign(w, { throttle: 0, cruise: true })
  const stopped = draw()
  display(cam, stopped, 0)
  assert(stopped.some(p => p.fx === 10 && p.local.y > -.15))
  assert(!stopped.some(p => p.fx === 10 && p.local.y < -.15))
}

const car = new Coupe()
Object.assign(car, { x: 0, y: 0, z: 0, a: 0, slope: 0 })
function exterior(near) {
  const before = car.save()
  kit.reset()
  coupeArt(kit, car, near)
  assert.deepEqual(car.save(), before)
  return parts()
}
const parked = exterior(true)
const tyres = parked.filter(p => p.geometry === shapes[tyre])
assert.equal(tyres.length, 4)
for (const wheel of tyres) {
  const points = wheel.geometry.getAttribute('position')
  let min = Infinity
  for (let i = 0; i < points.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(points, i).applyMatrix4(wheel.matrixWorld)
    min = Math.min(min, p.y)
  }
  assert(close(min, 0), 'wheel misses ground')
}
const shell = parked.filter(p => p.geometry.type === 'BufferGeometry' && p.geometry.name !== 'wheel-face')
assert.equal(shell.length, 2)
for (const { geometry } of shell) {
  const edges = new Map(), idx = geometry.index.array
  for (let i = 0; i < idx.length; i++) {
    const a = idx[i], b = idx[i % 3 === 2 ? i - 2 : i + 1]
    const edge = Math.min(a, b) + '/' + Math.max(a, b)
    edges.set(edge, (edges.get(edge) || 0) + (a < b ? 1 : -1))
  }
  assert([...edges.values()].every(n => n === 0), 'open seam in body or glazing')
}
assert(exterior(false).length < parked.length / 2)
const spoke = list => {
  const rims=list.filter(p=>p.geometry.name==='wheel-face' && close(p.local.y,.169))
  assert.equal(rims.length,4)
  return rims[0].matrixWorld
}
car.speed = -1
car.distance += .075
const reverse = spoke(exterior(true))
assert(!reverse.equals(spoke(parked)))
car.speed = 0
assert(reverse.equals(spoke(exterior(true))))
console.log('Utopia cockpit visibility, gauges and coupe coachwork OK')

// Weld the six charts by position. Curvature, normals and tangents at
// the shared boundary must agree even when the trim catches a highlight.
let edges=0,casters=0,minNormal=1,faces=0
for(const key of Object.values(upholstery)){
  const g=shapes[key]
  const {position:p,normal:n}=g.attributes
  const lookup=new Map(),pairs=new Map(),weld=[]
  const point=i=>new T.Vector3().fromBufferAttribute(p,i)
  const direction=i=>new T.Vector3().fromBufferAttribute(n,i)
  for(let i=0;i<p.count;i++){
    const a=direction(i)
    assert(Math.abs(a.length()-1)<1.e-6)
    const id=point(i).toArray().map(x=>Math.round(x*1.e6)).join('/')
    if(lookup.has(id)){
      assert(a.distanceTo(direction(lookup.get(id)))<1.e-6)
      edges++
    }else lookup.set(id,i)
    weld[i]=lookup.get(id)
  }
  const indices=g.index.array
  let volume=0
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=[indices[i],indices[i+1],indices[i+2]]
    const origin=point(a)
    const cross=point(b).sub(origin).cross(point(c).sub(origin))
    assert(cross.length()>1.e-10)
    volume+=origin.dot(cross)/6
    const dot=cross.normalize().dot(direction(a).add(direction(b)).add(direction(c)).normalize())
    minNormal=Math.min(minNormal,dot)
    assert(dot>.72,[g.name,i,dot])
    for(const [x,y] of [[a,b],[b,c],[c,a]]){
      const m=weld[x],n=weld[y]
      const id=Math.min(m,n)*p.count+Math.max(m,n)
      const pair=pairs.get(id)??[0,0]
      pair[0]++;pair[1]+=m<n?1:-1
      pairs.set(id,pair)
    }
    faces++
  }
  for(const [cnt,balance] of pairs.values())assert(cnt===2&&!balance)
  assert(volume>.38&&volume<1.3,[g.name,volume])
}
console.log('PASS welded cockpit padding, smooth seams and positive areas',{edges,faces,minNormal})

const lamps=new Kit(null,true)
let separation=Infinity,rays=0,glassGap=Infinity
for(const [kind,[,length,width]] of fleet.entries()){
  lamps.reset()
  runningLights(lamps,{kind,speed:2},.597,true,true)
  const lenses=[],shells=[],flags=[],inserts=[]
  for(const b of lamps.buckets.values())for(let i=0;i<b.mat.length;i+=16){
    const mesh=new T.Mesh(shapes[b.kind],kit.material)
    mesh.matrixWorld.fromArray(b.mat,i)
    const box=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position).applyMatrix4(mesh.matrixWorld)
    const o={mesh,box,centre:box.getCenter(new T.Vector3())}
    if(b.kind===bezel)shells.push(o)
    if(b.kind===bowl)inserts.push(o)
    if(b.kind===transitPane)lenses.push(o)
    if(b.kind==='b'&&Math.abs(o.centre.z)>.41*width&&o.centre.x>length*.5)flags.push(o)
  }
  assert.equal(lenses.length,4)
  assert.equal(inserts.length,4)
  assert.equal(shells.length,4)
  assert.equal(flags.length,2)
  for(const [i,{mesh,box,centre}] of shells.entries()){
    for(const o of [...shells,...flags]){
      if(o.mesh===mesh)continue
      separation=Math.min(separation,Math.max(o.box.min.z-box.max.z,box.min.z-o.box.max.z))
    }
    const lens=lenses[i].centre
    assert(Math.hypot(centre.y-lens.y,centre.z-lens.z)<1.e-6)
    glassGap=Math.min(glassGap,lens.x-box.max.x)
    const h=kind===5?.066:.096
    for(let j=0;j<32;j++){
      const a=(j+.183)*Math.PI/16
      for(const [part,radius] of [[mesh,.39],[inserts[i].mesh,.291]]){
        ray.set(new T.Vector3(length,centre.y+h*radius*Math.cos(a),centre.z+h*radius*Math.sin(a)),new T.Vector3(-1,0,0))
        const hit=ray.intersectObject(part,false)[0]
        assert(hit&&hit.point.x<lens.x,[kind,i,j,radius])
        rays++
      }
    }
    casters++
  }
}
assert(separation>.006&&glassGap>.0005)
console.log('PASS circular lamps, reflector exposure and cover clearance',{casters,rays,separation,glassGap})
