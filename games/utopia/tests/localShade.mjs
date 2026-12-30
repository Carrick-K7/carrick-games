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
  mobile:[], staticKits:[{clip(c,i){assert.equal(i,4);assert.equal(c,state.camera)}}],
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
import { Scene } from 'three'
import { Kit,shapes } from '../src/kit.ts'
import { tree,palm } from '../src/botany.ts'
import { hedge } from '../src/hedges.ts'

// A sunlit grove shares a tile with distant trees. Only the instances that
// actually project into this light camera can enter the moving atlas.
const grove=new Kit(null,false,true)
for(const x of [4,6,46]){
  tree(grove,x,5,3.73,()=>.25)
  hedge(grove,x,0,7,.85,0x547139,.76)
}
tree(grove,5,2,3.7,()=>.52,true)
tree(grove,6,1,3.7,()=>.115)
tree(grove,1,3,3.7,()=>.61,0,false,0xcd7024)
palm(grove,4,8,4.3,()=>.45)
grove.flush()
const shade=new LocalShade()
shade.resize(2,4096)
const world=new Scene()
world.add(grove.root)
const sunEye=new PerspectiveCamera()
sunEye.position.set(4,1.32,11)
sunEye.lookAt(4,1.2,4)
grove.detail(sunEye.position,150)
let shots=0, stopAt=0, expected, last=[], near=0
const probe={
  ...d, cam:sunEye, staticKits:[grove], scene:world,
  u:{...d.u,roomExtent:{value:new Vector4()},time:{value:2.25}},
  r:{
    setRenderTarget(){},
    render(scene,camera){
      assert.equal(scene.overrideMaterial,shadowMat)
      assert.equal(scene,world)
      if(camera.layers.isEnabled(4)){
        for(const b of grove.swaying)assert(!b.mesh.layers.isEnabled(4))
        assert.deepEqual(scene.children,[grove.root])
        expected=new Set()
        for(const b of grove.swaying)for(let i=0;i<b.mesh.count;i++){
          const pose=b.mesh.instanceMatrix.array.slice(i*16,i*16+16)
          if(pose[12]<30 && b.mesh.visible)
            expected.add([b.kind,...pose].join())
        }
      }else{
        const [,moving]=world.children
        assert(moving)
        const have=new Set(), labels=new Set()
        last=[]
        for(const m of moving.children.filter(o=>o.visible)){
          assert.equal(m.material.allowOverride,false)
          assert.equal(m.material.colorWrite,false)
          const uniforms=m.material.uniforms
          assert.equal(uniforms.time.value,probe.u.time.value)
          assert(uniforms.observer.value.equals(sunEye.position))
          const kind=Object.keys(shapes).find(k=>shapes[k]===m.geometry)
          assert(kind)
          const inputs=grove.swaying.find(b=>b.kind===kind)
          if(!inputs)assert.equal(shots,3)
          else assert.deepEqual(uniforms.species.value.toArray(),inputs.fx.slice(0,4))
          labels.add(uniforms.species.value.y)
          for(let j=0;j<m.count;j++){
            const pose=m.instanceMatrix.array.slice(j*16,j*16+16)
            have.add([kind,...pose].join())
            last.push(pose[12])
          }
        }
        if(shots<3){
          assert.deepEqual(have,expected)
          assert.deepEqual(labels,new Set([-1,0,2,3,4]))
          near=last.length
        }
        shots++
      }
      if(stopAt===camera.layers.mask)throw Error('interrupted tree projection')
    },
  },
}
const render=()=>shade.render(probe,false,false)
render()
assert(near>20 && last.every(x=>x<30))
const reusable=shade.trees.root.children.slice()
probe.u.time.value=3.75
sunEye.position.x+=.01
render()
assert.equal(shade.staticPasses,1)
assert.deepEqual(shade.trees.root.children,reusable)
for(const pass of [16,1]){
  stopAt=pass
  assert.throws(()=>shade.render(probe,true,false),/interrupted tree projection/)
  assert.equal(world.overrideMaterial,null)
  assert(!shade.trees.root.parent)
  assert(grove.swaying.some(b=>b.mesh.layers.isEnabled(4)))
}
stopAt=0
sunEye.position.x+=42
grove.detail(sunEye.position,150)
render()
assert.equal(last.length,4)
assert(last.every(x=>x>40))
sunEye.position.x+=110
grove.detail(sunEye.position,150)
render()
assert.equal(last.length,0)
assert(!shade.trees.root.parent)
shade.atlas.dispose()
console.log('PASS moving grove depth, clipped transforms, snapped cache, re-entry, no lingering tree shadows',near)

// An entire field changes growth each frame. Depth uses the original
// instance buffer rather than broadcasting the first plant's phase.
import { DoubleSide, FrontSide, ShaderMaterial } from 'three'
import { fields } from '../src/crops.ts'
import { fieldVert } from '../src/treeShade.ts'
const color=new ShaderMaterial(),farm=new Kit(color,true),plots=new Scene()
plots.add(farm.root)
const fieldLight=new LocalShade()
fieldLight.resize(2,4096)
const player=new PerspectiveCamera(), now={value:7.25}
player.position.set(-334,.72,27)
let interrupt=false,draws=0,cutCount=0,variation=0
let leafMaterial
function checkSurface(b){
  const mat=b.mesh.material
  // The control box is deliberately opaque and single-sided.
  if(b.kind==='b')return assert.equal(mat,color)
  assert.notEqual(mat,color)
  assert.equal(color.side,FrontSide)
  assert.equal(mat.side,DoubleSide)
  assert.equal(mat.defines.UTOPIA_CROPS,1)
  assert.equal(mat.transparent,false)
  assert.equal(mat.vertexShader,color.vertexShader)
  assert.equal(mat.fragmentShader,color.fragmentShader)
  assert.equal(mat.uniforms,color.uniforms)
  leafMaterial??=mat
  assert.equal(mat,leafMaterial)
}
const daylight={
  ...d,scene:plots,cam:player,staticKits:[],mobile:[farm],
  u:{...probe.u,time:now},
  r:{
    setRenderTarget(){},
    render(scene,camera){
      assert.equal(scene.overrideMaterial,shadowMat)
      let count=0
      for(const b of farm.buckets.values()){
        const mesh=b.mesh
        if(!mesh?.visible)continue
        if(!camera.layers.isEnabled(0)||b.fx[0]!==4||!farm.root.visible){
          checkSurface(b)
          continue
        }
        const m=mesh.material, attrs=mesh.geometry.attributes.fx
        assert.equal(m.vertexShader,fieldVert)
        assert.equal(m.side,DoubleSide)
        assert.equal(m.allowOverride,false)
        assert.equal(m.colorWrite,false)
        assert.equal(m.uniforms.time.value,now.value)
        assert(m.uniforms.observer.value.equals(player.position))
        let src=0
        for(let j=0;j<mesh.count;j++){
          const matrix=mesh.instanceMatrix.array
          while(src<b.mat.length&&(matrix[16*j+12]!==Math.fround(b.mat[src+12])||
            matrix[16*j+14]!==Math.fround(b.mat[src+14])))src+=16
          assert(src<b.mat.length,'projected plant without a source')
          const f=src/4
          assert.equal(attrs.getY(j),b.fx[f+1])
          assert.equal(attrs.getZ(j),Math.fround(b.fx[f+2]))
          assert.equal(attrs.getW(j),Math.fround(b.fx[f+3]))
          src+=16
        }
        count+=mesh.count
        cutCount++
      }
      if(camera.layers.isEnabled(0)){
        if(!farm.root.visible||player.position.x>-250)assert.equal(count,0)
        else assert(count>0 && count<1728,count)
        draws++
        if(interrupt)throw Error('interrupted field projection')
      }
    },
  },
}
function uncut(){
  let total=0
  for(const b of farm.buckets.values()){
    const m=b.mesh
    checkSurface(b)
    if(!m.visible||b.fx[0]!==4)continue
    const attrs=m.geometry.attributes.fx
    assert.equal(m.count,b.mat.length/16)
    for(let j=0;j<m.count;j++){
      assert.equal(attrs.getY(j),b.fx[4*j+1])
      assert.equal(attrs.getZ(j),Math.fround(b.fx[4*j+2]))
      assert.equal(attrs.getW(j),Math.fround(b.fx[4*j+3]))
      if(attrs.getZ(j)!==attrs.getZ(0))variation++
      total++
    }
  }
  assert.equal(total,1728)
}
for(const distance of [0,22,127]){
  player.position.x=-334+distance
  now.value+=.75
  farm.reset(player.position)
  fields(farm,now.value,player.position)
  farm.at().box(0,1,0,1,1,1,0xaa4433)
  farm.flush()
  assert.equal(farm.swaying.reduce((n,b)=>n+b.mesh.count,0),1728)
  for(const visible of [true,false,true]){
    farm.root.visible=visible
    fieldLight.render(daylight,false,false)
    uncut()
    assert.equal(plots.overrideMaterial,null)
  }
  interrupt=true
  assert.throws(()=>fieldLight.render(daylight,false,false),/interrupted field projection/)
  interrupt=false
  uncut()
  assert.equal(plots.overrideMaterial,null)
}
farm.reset()
farm.flush()
assert.equal(farm.swaying.length,0)
assert.equal(draws,12)
assert(variation>14000 && cutCount>=36)
let releases=0
leafMaterial.addEventListener('dispose',()=>releases++)
color.dispose()
color.dispose()
assert.equal(releases,1)
fieldLight.atlas.dispose()
console.log('PASS live crop depth, individual phase, three distances, hidden plot and interrupted render',variation,cutCount)
