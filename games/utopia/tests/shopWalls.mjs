import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit } from '../src/kit.ts'
import { nearestShop, ShopWalls } from '../src/shopWalls.ts'
import { built, sample } from '../src/city.ts'
import { building } from '../src/architecture.ts'
import { landscape } from '../src/landscape.ts'
import { referenceBounds } from './boundsReference.mjs'

const camera = new T.PerspectiveCamera(66,16/9,.16,1700)
const frame = new T.Matrix4().makeRotationY(.71).setPosition(19,2,37)
const wall = new ShopWalls(frame,3,2.18,2.59)
const fixture = {root:{visible:true},walls:[wall]}
const move = (x,y,z) => {
  camera.position.set(x,y,z).applyMatrix4(frame)
  camera.updateMatrixWorld()
}
const volume = (x,y,z,w=.05) => new T.Box3().setFromCenterAndSize(
  new T.Vector3(x,y,z).applyMatrix4(frame),new T.Vector3(w,w,w))
move(0,1.2,6)
assert.equal(nearestShop(camera,[fixture],0),wall)
assert(wall.hides(volume(0,1.2,-24)))
assert(!wall.hides(volume(0,1.2,-2.22)))
assert(!wall.hides(volume(0,1.2,1)))
assert(!wall.hides(volume(7,1.2,-3)))
assert(!wall.hides(volume(0,5,-4)))
assert(!wall.hides(volume(0,-2,-6)))
assert(!wall.hides(volume(0,1.2,-3,3)))
assert(!nearestShop(camera,[fixture],.65))
assert(!nearestShop(new T.OrthographicCamera(),[fixture],0))
fixture.root.visible=false
assert(!nearestShop(camera,[fixture],0))
fixture.root.visible=true
move(0,1,-1.5)
camera.setViewOffset(5000,1000,3800,0,1200,1000)
assert(!nearestShop(camera,[fixture],0))
camera.clearViewOffset()
move(0,1,0)
assert.equal(nearestShop(camera,[fixture],0),wall)
assert(wall.hides(volume(0,1.2,-3)))
for (const point of [[0,.19,1],[0,2.57,1],[0,1,-2],[6,1,2],[0,1,12]]) {
  move(...point)
  assert(!nearestShop(camera,[fixture],0))
}

const city = new Kit(null,false,true), coast = new Kit(null,false,true)
const lots = sample()
for (const l of lots) building(city,l)
landscape(coast)
const kits = [city,coast]
let swept=0, tests=0, cuts=0, moving=0, triangles=0, passes=0
for(const k of kits) {
  k.flush()
  for(const b of k.buckets.values()) if (b.windBounds) {
    const rest=referenceBounds(b)
    const y=Math.max(...[b.full,b.reduced,b.skyline,b.overview].filter(Boolean)
      .flatMap(g=>[Math.abs(g.boundingBox.min.y),Math.abs(g.boundingBox.max.y)]))
    rest.expandByVector(new T.Vector3(1,0,1).multiplyScalar(.062*(y+.55)))
    assert(b.windBounds.containsBox(rest))
    for(let i=0;i<b.fx.length;i+=4)assert(![22,27].includes(b.fx[i]))
    swept++
  }
}
assert(swept>0 && city.walls.length>=9)
for(const room of city.walls) {
  const world=room.inverse.clone().invert()
  for(const [x,y,z,turn] of [[1.692,1.115,5.376,.31],[-3.14,1.55,3.2,-.36],[.79,1.27,.96,.29]]){
    camera.position.set(x,y,z).applyMatrix4(world)
    camera.quaternion.setFromRotationMatrix(world)
    camera.rotateY(turn)
    camera.updateMatrixWorld()
    const mask=nearestShop(camera,kits,0)
    assert(mask)
    const eye=camera.position.clone().applyMatrix4(mask.inverse)
    const aperture=Math.min(mask.z-.105,eye.z-.055-camera.near*Math.hypot(
      1,1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5]))
    for (const k of kits) {
      k.detail(camera.position,150)
      k.clip(camera,1)
      for(const i of [2,3,4])k.clip(camera,i,mask)
      const visible=Array.from(k.buckets.values()).filter(
        b=>b.mesh?.visible && b.mesh.layers.isEnabled(1))
      k.clip(camera,1,mask)
      for (const b of visible) {
        tests++
        const m=b.mesh
        if (m.layers.isEnabled(1)) continue
        assert([2,3,4].every(i=>m.layers.isEnabled(i)))
        const box=b.bounds??b.windBounds
        // Independent perspective divide of all eight corners. Each ray
        // must cross the interior after the near plane and exit the shell.
        for (const a of [box.min.x,box.max.x]) for (const u of [box.min.y,box.max.y])
          for (const v of [box.min.z,box.max.z]) {
            const end=new T.Vector3(a,u,v).applyMatrix4(mask.inverse)
            assert(end.z < -mask.z-.18)
            const t=(aperture-eye.z)/(end.z-eye.z)
            assert(t>0&&t<1)
            const q=eye.clone().lerp(end,t)
            assert(Math.abs(q.x)<mask.x-.19&&q.y>.265&&q.y<mask.height-.14)
          }
        triangles+=m.count*(m.geometry.index?.count??m.geometry.attributes.position.count)/3
        cuts++
        if(b.windBounds)moving++
      }
      // A stationary camera can enter a follow view or lose the entire
      // previous occluder on a city rebuild, without changing its matrix.
      k.clip(camera,1,undefined)
      assert(visible.every(b=>b.mesh.layers.isEnabled(1)))
    }
    passes++
  }
}
assert(cuts>0 && moving>0 && triangles>0)
assert.equal(city.walls.length,lots.filter(l=>l.kind==='shop'&&built(l)).length)
console.log('PASS complete shops, off-axis near plane, wind, eight-corner ray checks and isolated layers',
  {shops:city.walls.length,passes,swept,tests,cuts,moving,triangles})
city.reset()
assert.equal(city.walls.length,0)
