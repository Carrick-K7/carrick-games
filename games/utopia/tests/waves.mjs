import assert from 'node:assert/strict'
import * as T from 'three'
import { bedCamera, bedView, span, Refraction } from '../src/refraction.ts'
import { bedLayer, Kit } from '../src/kit.ts'
import { floating } from '../src/shipyard.ts'
import { coastTexture, vessels, sailingTrack, wakeTrack, sea, waterGrid } from '../src/water.ts'
import { wakeSeconds, serviceTypes, sections, hullOffsets } from '../src/hulls.ts'
import { waterLine, displacement } from '../src/waterSpectrum.ts'
import { sandY, coastSize, coastSpan, coastWest, coastNorth } from '../src/bathymetry.ts'
import { districtShore } from '../src/planning.ts'

const near=(x,y,eps=1e-7)=>assert(Math.abs(x-y)<eps,[x,y,eps].join(' '))
const grid=waterGrid(),point=grid.getAttribute('position')
const size=Math.sqrt(point.count),mid=(size-1)/2
assert(Number.isInteger(mid))
const line=Array.from({length:size},(_,j)=>point.getX(mid*size+j))
let spans=0
for(const [j,x] of line.entries()){
  near(x,-line[size-1-j])
  near(x,point.getZ(j*size+mid))
  if(j>0)assert(x>line[j-1])
  if(Math.abs(j-mid)<=80){
    near(x,(j-mid)*.375)
    if(j>mid-80)near(line[j-1]+.375,x)
    spans++
  }
}
assert(line.at(-1)>2500)
console.log('PASS nested sea mesh, monotone axes and matching screen-side cell anchors',point.count,spans)

let submerged=0,lagoon=0,worst=0,maxShelf=0
for(const stage of [0,1,2]){
  const tex=coastTexture(stage)
  assert.equal(tex.format,T.RGBAFormat)
  assert.equal(tex.colorSpace,T.NoColorSpace)
  assert.equal(tex.image.data.byteLength,coastSize**2*4)
  const step=coastSpan/coastSize
  const pixel=(x,z)=>{
    const col=Math.floor((x-coastWest)/step),row=Math.floor((z-coastNorth)/step)
    const idx=4*(row*coastSize+col),raw=tex.image.data
    return {bank:raw[idx]/10,sand:raw[idx+1]/255,rock:raw[idx+2]/255,depth:raw[idx+3]/20,
      x:(col+.5)*step+coastWest,z:(row+.5)*step+coastNorth}
  }
  for(const [x,z] of districtShore(stage)){
    const quay=pixel(x,z)
    assert(quay.bank<.15)
    assert(quay.depth>.1)
    submerged++
  }
  for(let i=0;i<80;i++)for(let j=0;j<60;j++){
    const cell=pixel(67+i*.883,241+j*.927)
    if(cell.bank<13)continue
    const err=Math.abs(sea-sandY(cell.x,cell.z)-cell.depth)
    worst=Math.max(worst,err)
    near(cell.depth,sea-sandY(cell.x,cell.z),.02501)
    lagoon++
  }
  // No rectangular ledge outside the lagoon. At the western and
  // southern drop-offs the chart follows the actual refracting surface.
  for(let i=0;i<=256;i++){
    for(const x of [15,183])near(sea-sandY(x,187+136*i/256),12.75)
    for(const z of [187,323])near(sea-sandY(15+168*i/256,z),12.75)
  }
  const contour=[]
  for(let z=243;z<=286;z++){
    for(let x=15;x<=42;x+=.25){
      const cell=pixel(x,z)
      if(cell.bank===25.5)near(cell.depth,sea-sandY(cell.x,cell.z),.02501)
      if(cell.depth<9){contour.push(x);break}
    }
  }
  assert(contour.length>36&&Math.max(...contour)-Math.min(...contour)>6)
  const sand=pixel(96,224),off=pixel(427,358)
  assert(sand.sand>.811&&sand.rock<.04&&sand.depth<1.28,JSON.stringify(sand))
  assert(off.bank===25.5&&off.depth===12.75&&off.rock===0&&off.sand===0)
  let rock=0
  for(let x=-230;x<=-176;x+=.5)for(let z=-27;z<=75;z+=.5){
    const shore=pixel(x,z)
    if(shore.rock>.98&&shore.depth<.37&&shore.bank<.43)rock++
  }
  assert(rock>150)
  const river=pixel(44,-391)
  assert(river.bank<16&&river.depth<4.1&&river.sand<.33,JSON.stringify(river))
  for(let z=228;z<337;z+=.46)for(let x=57;x<155;x+=.55){
    const a=pixel(x,z),b=pixel(x,z+step)
    maxShelf=Math.max(maxShelf,Math.abs(a.depth-b.depth))
  }
  tex.dispose()
}
assert(lagoon>13000&&maxShelf<1)
console.log('PASS lagoon geometry, river and coastal masks, open water and all three quay stages',
  {submerged,lagoon,worst,maxShelf})

const k=new Kit(new T.ShaderMaterial(),true)
for(const [i,v] of vessels(30).entries())floating(k,v.x,v.y,Math.atan2(-v.w,v.z),30,serviceTypes[i])
k.flush()
let hulls=0
for(const b of k.buckets.values())if(b.mesh?.layers.isEnabled(bedLayer)){
  hulls+=b.mesh.count
  assert(!b.mesh.material.transparent)
  assert(b.mesh.layers.isEnabled(0))
}
assert.equal(hulls,12)

let posed=0,tracks=0,rest=0,discontinuity=0,keel=Infinity,freeboard=Infinity,maxHeight=0
for(let index=0;index<5601;index++){
  const t=index*.1, history=sailingTrack(t)
  const now=vessels(t)
  assert.equal(history.length,5*wakeSeconds.length)
  for(const [i,v] of now.entries()){
    const a=i*wakeSeconds.length
    assert.deepEqual(history[a],v)
    const y=waterLine(t,v.x,v.y),style=serviceTypes[i],h=sections[style]
    maxHeight=Math.max(maxHeight,Math.abs(y-sea-.02))
    const yaw=Math.atan2(-v.w,v.z)
    for(const dz of hullOffsets(style))for(const x of [-.46,0,.46]){
      const wave=sea+displacement(t,v.x+x*h.length*Math.cos(yaw)+dz*Math.sin(yaw),
        v.y-x*h.length*Math.sin(yaw)+dz*Math.cos(yaw))
      keel=Math.min(keel,wave-y+h.draft)
      freeboard=Math.min(freeboard,y+h.bulwark-wave)
      posed++
    }
    let wrapped=false
    for(let j=1;j<wakeSeconds.length;j++){
      const curr=history[a+j],prev=history[a+j-1]
      const duration=wakeSeconds[j]-wakeSeconds[j-1]
      assert(Math.hypot(curr.x-prev.x,curr.y-prev.y)<32*duration)
      if(i===0&&curr.x===prev.x){
        assert(curr.z===0&&curr.w===0&&curr.y===prev.y)
        wrapped=true;discontinuity++
      }
      if(!wrapped&&index%43===0)assert.deepEqual(curr,vessels(t-wakeSeconds[j])[i])
      tracks++
    }
    if(i===3&&Math.hypot(v.z,v.w)<1e-8){
      const still=history.slice(a,a+wakeSeconds.length).every(r=>Math.hypot(r.z,r.w)<1e-8)
      if(still)rest++
    }
  }
}
assert(rest>=200&&discontinuity>100)
assert(maxHeight<.051001&&keel>.221&&freeboard>.311)
assert.deepEqual(sailingTrack(51.234),sailingTrack(51.234))
console.log('PASS five wakes, ferry tunnels, berth decay, off-map wrap and swells',
  {posed,tracks,rest,discontinuity,keel,freeboard,maxHeight})

// Wake history uses the same positions as navigation. Only the magnitude
// of the shuttle's impulses can diminish close to a landing. Its earlier
// wakes keep their own strength while the vessel turns in place.
let knotPairs=0, damped=0, driven=0
const width=wakeSeconds.length
for(const dock of [50,125]){
  for(const age of wakeSeconds){
    for(const event of [dock,dock+12]){
      const stamp=event+age-.0005
      const before=wakeTrack(stamp-.001)
      const after=wakeTrack(stamp+.001)
      for(const [i,a] of before.entries()){
        const b=after[i]
        assert(Math.hypot(a.z-b.z,a.w-b.w)<.01,'wake impulse '+stamp+' / '+i)
        knotPairs++
      }
    }
  }
  for(let step=-50;step<=260;step++){
    const t=dock+step/10
    const raw=sailingTrack(t), visible=wakeTrack(t)
    assert.equal(visible.length,raw.length)
    for(const [i,v]of visible.entries()){
      const r=raw[i]
      assert.equal(v.x,r.x)
      assert.equal(v.y,r.y)
      if(Math.floor(i/width)!==3){
        assert.deepEqual(v,r)
        continue
      }
      const sample=wakeTrack(t-wakeSeconds[i%width])[3*width]
      assert.deepEqual(v,sample)
      const a=Math.hypot(v.z,v.w),b=Math.hypot(r.z,r.w)
      assert(a<=b+1e-8 && v.z*r.z+v.w*r.w>=0 && Math.abs(v.z*r.w-v.w*r.z)<1e-7)
      if(b-a>1e-5)damped++
      if(b>1.5&&a===b)driven++
    }
    if(t>=dock+8&&t<=dock+11)for(let i=3*width;i<4*width;i++)
      assert.equal(Math.hypot(visible[i].z,visible[i].w),0)
  }
}
assert(damped>400 && driven>600)
console.log('PASS smooth propeller loads, fixed docks and independent wake ages',{knotPairs,damped,driven})

const cam=new T.PerspectiveCamera(54,16/9,.16,2100)
const bed=bedCamera(),field=new T.Vector4(),params=new T.Vector4()
assert(bed.layers.isEnabled(bedLayer)&&!bed.layers.isEnabled(0))
let samples=0
for(let i=0;i<128;i++){
  const a=i*Math.PI/64
  cam.position.set(148*Math.sin(a),12-.086*i,-109*Math.cos(a))
  cam.lookAt(cam.position.x+Math.cos(a)*23,sea,cam.position.z+Math.sin(a)*23)
  bedView(cam,bed,field,params,2048)
  near(params.w,1)
  for(const depth of [0,.02,.31,1.6,4.94,9.1,12.75]){
    for(const x of [-31,-5,0,12,30])for(const z of [-30,0,30]){
      const p=new T.Vector3(field.x+x+field.z*depth,sea-depth,field.y+z+field.w*depth)
      const q=p.clone().project(bed)
      near(q.x,2*x/span)
      near(q.y,-2*z/span)
      near((q.z*.5+.5)*params.z-params.y,depth)
      near(q.unproject(bed).distanceTo(p),0)
      samples++
    }
  }
}

// A stationary piling must occupy the same part of a bed texel when the
// lens translates. Test both the old whole-unit boundaries and the capture
// grid, on both axes and on opposite sides of the origin.
function chartDrift(){
  let checks=0,steps=0,drift=0,offset=0
  const fixed=new T.Vector3(),pixel=new T.Vector3(),before=new T.Vector3()
  for(const resolution of [768,1024,2048])for(const axis of ['x','z']){
    const pitch=span/resolution
    for(const angle of [-2.304,-.22,.753,1.942]){
      cam.position.set(0,2,0)
      cam.lookAt(Math.cos(angle),1.62,Math.sin(angle))
      const dir=cam.getWorldDirection(new T.Vector3())
      for(const index of [-262,-1,0,391])for(const unit of [1,pitch]){
        const boundary=(index+.5)*unit
        const base=new T.Vector3(-43,2,27)
        base[axis]=boundary-dir[axis]*11
        for(const depth of [.01,.95,2.7,9]){
          fixed.copy(base).addScaledVector(dir,11)
          fixed.y=sea-depth
          for(const sign of [-1,1]){
            cam.position.copy(base)
            cam.position[axis]+=sign*.00025
            bedView(cam,bed,field,params,resolution)
            pixel.copy(fixed).project(bed).multiplyScalar(resolution/2)
            offset=Math.max(offset,Math.abs(cam.position.x+11*dir.x-field.x)/pitch,
              Math.abs(cam.position.z+11*dir.z-field.y)/pitch)
            if(sign===-1)before.copy(pixel)
          }
          pixel.sub(before)
          for(const d of [pixel.x,pixel.y]){
            drift=Math.max(drift,Math.abs(d-Math.round(d)))
            if(Math.abs(d)>.5)steps++
          }
          checks++
        }
      }
    }
  }
  return {drift,offset,steps,checks}
}
const chartGrid=chartDrift()
console.log('Submerged chart drift',chartGrid)
assert(chartGrid.drift<1e-7&&chartGrid.offset<=.500001&&chartGrid.steps>=chartGrid.checks/2)
let renders=0,clips=0
// Repeat the full frustum test over a grid of submerged and dry tiles.
// Include the near-plane contact and buckets spanning an oblique edge.
const coastGrid=new Kit(new T.ShaderMaterial(),false,true)
coastGrid.near=true
for(let iz=-3;iz<=3;iz++)for(let ix=-4;ix<=4;ix++){
  const height=[sea+.067-1,sea+.066,sea+.067,sea+.069,.1,15,31][iz+3]
  coastGrid.box(ix*110+2,height+.5,iz*110+2,7,1,12,0x899687)
}
coastGrid.flush()
const corners=new T.Frustum(),vp=new T.Matrix4()
let indexed=0,accepted=0
assert.equal(coastGrid.buckets.size,63)
// Four rows reach the conservative envelope. The last one sits 0.002
// above the near plane, within the padding applied by rigidBounds.
assert.equal(coastGrid.bedBuckets.length,36)
for(let i=0;i<4;i++)for(const b of coastGrid.buckets.values()){
  const mid=b.mesh.boundingSphere.center
  const angle=i*Math.PI/2+.3
  cam.position.set(mid.x+35*Math.cos(angle),i*7,mid.z+35*Math.sin(angle))
  cam.lookAt(mid.x,sea,mid.z)
  bedView(cam,bed,field,params,i%2?1024:2048)
  corners.setFromProjectionMatrix(vp.multiplyMatrices(bed.projectionMatrix,bed.matrixWorldInverse))
  coastGrid.clip(bed,bedLayer)
  for(const x of coastGrid.buckets.values()){
    const seen=corners.intersectsSphere(x.mesh.boundingSphere)&&(!x.bounds||corners.intersectsBox(x.bounds))
    assert.equal(x.mesh.layers.isEnabled(bedLayer),seen)
    if(seen)accepted++
    indexed++
  }
}
assert(accepted>0)
coastGrid.reset()
coastGrid.box(2,5,2,1,1,1,0x334433)
coastGrid.flush()
assert.equal(coastGrid.bedBuckets.length,0)
console.log('PASS bed plane index agrees with complete oblique frustum, including rebuild',{indexed,accepted})
cam.position.set(0,2,5)
cam.lookAt(0,sea,0)
const r=new Refraction()
const wetHulls=Array.from(k.buckets.values()).filter(b=>b.mesh?.layers.isEnabled(bedLayer))
assert.deepEqual(k.bedBuckets,wetHulls)
const shore=new Kit(new T.ShaderMaterial())
shore.box(0,-1.1,0,2,.3,2,0x443322)
shore.flush()
const hullParents=wetHulls.map(b=>b.mesh.parent)
let pass
const display={cam,level:2,u:{capture:{value:0}},mobile:[k],staticKits:[{root:shore.root,bedBuckets:shore.bedBuckets,clip(c,l){
  shore.clip(c,l)
  assert.equal(c,r.camera);assert.equal(l,bedLayer);clips++
}}],scene:new T.Scene(),r:{render(scene){
  pass=scene
  assert(scene.children.includes(shore.bedBuckets[0].mesh))
  assert.equal(scene.matrixWorldAutoUpdate,false)
  for(const b of wetHulls)assert(scene.children.includes(b.mesh))
  assert.equal(display.u.capture.value,-1);renders++
},setRenderTarget(t){assert.equal(t,r.target)}}}
r.resize(2,4096);assert.equal(r.target.width,2048)
r.render(display,true)
cam.position.y=53;r.render(display,false)
cam.position.y=-2;r.render(display,false)
cam.position.y=2;display.level=0;r.render(display,false)
assert.equal(r.params.w,0)
assert.equal(renders,0)
display.level=1;r.resize(1,4096)
assert.equal(r.target.width,1024)
r.render(display,false)
assert.equal(r.params.w,1)
assert.equal(display.u.capture.value,0)
assert.equal(renders,1);assert.equal(clips,1)
assert.equal(pass.children.length,0)
assert(wetHulls.every((b,i)=>b.mesh.parent===hullParents[i]))
for(const [level,cap] of [[2,768],[1,2048],[2,4096]]){
  display.level=level
  r.resize(level,cap)
  r.render(display,false)
  const pitch=span/r.target.width,dir=cam.getWorldDirection(new T.Vector3())
  near(r.field.x/pitch,Math.round((cam.position.x+11*dir.x)/pitch))
  near(r.field.y/pitch,Math.round((cam.position.z+11*dir.z)/pitch))
}
display.r.render=()=>{throw Error('interrupt')}
assert.throws(()=>r.render(display,false),/interrupt/)
assert.equal(pass.children.length,0)
assert.equal(display.u.capture.value,0)
console.log('PASS submerged oblique depth, exact silhouettes, camera states and capture restoration',samples,hulls)
