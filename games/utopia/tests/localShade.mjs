import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3, Vector4 } from 'three'
import { LocalShade } from '../src/localShade.ts'

const state = new LocalShade()
const eye = new PerspectiveCamera(), direction = new Vector3(.573, .821, .421).normalize()
const frame = new Vector4(71, -37, 1, 0), room = new Vector4(), windows = new Vector4()
const aim = (day = 1, refresh = false) => state.aim(eye, direction, frame, room, windows, day, refresh, false)
eye.position.set(30,1.16,24)
assert(!aim())
for (const [level, limit, tile] of [[0,2048,768],[2,2048,1024],[1,4096,1280],[2,8192,2048]]) {
  state.resize(level,limit)
  assert.equal(state.atlas.width,2*tile)
  assert.equal(state.atlas.height,tile)
  assert(aim())
  assert.equal(state.params.x,1/tile)
  assert.equal(state.params.w,1)
  assert(!aim())
  const origin = new Vector3(34,.09,21)
  const previous = origin.clone().applyMatrix4(state.projection)
  eye.position.x+=.001
  assert(!aim())
  assert(origin.clone().applyMatrix4(state.projection).equals(previous))
  eye.position.z-=3.1
  assert(aim())
  const offset = origin.clone().applyMatrix4(state.projection).sub(previous).multiplyScalar(tile/2)
  for (const n of [offset.x,offset.y]) assert(Math.abs(n-Math.round(n))<1e-8)
  assert(!aim())
  assert(aim(1,true))
}
assert(!aim(0))
assert.equal(state.params.w,0)
eye.position.y=45
assert(!aim())
eye.position.y=-2
assert(!aim())
eye.position.y=17
assert(aim())
assert(state.params.w>0 && state.params.w<1)
eye.position.y=1.1
room.set(1.64,3,3.9,-.5)
windows.x=1
assert(aim(0))
assert.equal(state.params.w,-1)
assert(state.camera.position.equals(new Vector3(71,1.398,-37)))
eye.position.x-=.84
assert(!aim(0))
eye.position.y+=1.84
assert(aim(0))
assert(Math.abs(state.camera.position.y-3.238)<1e-6)
windows.x=2
room.z=2.71
assert(aim(0))
assert(Math.abs(state.camera.position.y-1.87)<1e-6)

const passes=[], tiles=[], marker={}, shadowMat={}
let fail=false, cleared=0
const d={
  r:{
    setRenderTarget(atlas){
      assert.equal(atlas,state.atlas)
      assert(atlas.scissorTest && atlas.viewport.equals(atlas.scissor))
      tiles.push(atlas.viewport.toArray())
    },
    render(scene,cam){
      assert.equal(scene.overrideMaterial,shadowMat)
      assert(!d.sky.visible&&!d.water.visible&&!d.weather.visible)
      passes.push(cam.layers.mask)
      if(fail) throw Error('test rendering failure')
    },
    clear(){cleared++},
  },
  shadowMat, cam:eye, scene:{overrideMaterial:marker},
  sky:{visible:true}, water:{visible:true}, weather:{visible:false},
  staticKits:[{clip(c,i){assert.equal(i,4);assert.equal(c,state.camera)}}],
  u:{sun:{value:direction},roomFrame:{value:frame},roomExtent:{value:room},roomWindow:{value:windows},day:{value:1}},
}
state.render(d,true,false)
state.render(d,false,false)
assert.deepEqual(passes,[16,1,1])
assert.deepEqual(tiles,[[0,0,2048,2048],[2048,0,2048,2048],[2048,0,2048,2048]])
assert.equal(state.staticPasses,1)
state.render(d,false,true)
assert.equal(cleared,1)
assert.deepEqual(passes,[16,1,1,1])
fail=true
assert.throws(()=>state.render(d,true,false),/test rendering failure/)
assert.equal(d.scene.overrideMaterial,marker)
assert(d.sky.visible && d.water.visible && !d.weather.visible)
fail=false
state.render(d,false,false)
assert.equal(state.staticPasses,3)
state.atlas.dispose()
console.log('PASS contact atlas sizes, stable projection, lamp floors, isolated dynamic pass and render recovery')
