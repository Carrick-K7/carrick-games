import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { dropBox } from '../src/dropBox.ts'
import { lamp, litterBin } from '../src/lamppost.ts'
import { BlockGrid } from '../src/street.ts'
import { Footpaths } from '../src/footpaths.ts'
import { atmosphere } from '../src/atmosphere.ts'

const material = new T.ShaderMaterial()
let probes=0,skirt=Infinity
for (const side of [-1, 1]) {
  // A head-on ray must reach a dark sloping plate through either
  // aperture. Just outside the opening it should hit the front panel.
  const body=dropBox(side)
  for(const id of [body,distantCanopies.get(body)]){
    const g=shapes[id].clone().scale(.44,.62,.42)
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial())
    const {position:p}=g.attributes
    const edges=new Map()
    const v=i=>new T.Vector3().fromBufferAttribute(p,i)
    const key=i=>v(i).toArray().map(q=>Math.round(q*1e6)).join(',')
    const face=new T.Triangle()
    let volume=0
    for(let i=0;i<p.count;i+=3){
      const [a,b,c]=[i,i+1,i+2].map(v)
      assert(face.set(a,b,c).getArea()>1e-9)
      volume+=a.dot(b.cross(c))/6
      for(let m=0;m<3;m++){
        const start=key(i+m),end=key(i+(m+1)%3)
        const e=start+':'+end
        assert(!edges.has(e))
        edges.set(e,true)
      }
    }
    for(const edge of edges.keys())assert(edges.has(edge.split(':').reverse().join(':')))
    assert(volume> .44*.62*.42*.94 && volume<.44*.62*.42)
    const sample=(x,y)=>{
      const ray=new T.Raycaster(new T.Vector3(x*side,.183+y,-.32*side),new T.Vector3(0,0,side))
      const hit=ray.intersectObject(mesh)[0]
      assert(hit)
      probes++
      return hit.distance-.11
    }
    for(const f of [-1,1]){
      const x=.099*f
      for(const y of [-.02,-.01,0,.01,.02]){
        for(const t of [-1,-.5,0,.5,1]){
          const depth=sample(x+t*(f<0?.03:.056),y)
          assert(depth>.13&&depth<.16,depth)
          skirt=Math.min(skirt,depth)
        }
        assert(Math.abs(sample(x+(f<0?.062:.088),y))<1e-6)
      }
      for(const s of [-1,1])assert(Math.abs(sample(x,s*.057))<1e-6)
    }
  }
  const k = new Kit(material, false, true)
  const pose = k.at(24, 0, -33, side * .59).base.clone()
  const world = (x, y, z) => new T.Vector3(x, y, side * z).applyMatrix4(pose)
  lamp(k, side)
  assert(k.base.equals(pose) && !k.near)
  k.near = true
  litterBin(k, side)
  assert(k.base.equals(pose) && k.near)
  const legacy = new Kit(material)
  legacy.base.copy(pose)
  legacy.box(0, 1.55, side * 3.41, .093, 3.1, .093, 0)
  legacy.box(0, .5, side * 4.92, .44, .62, .42, 0)
  const blocks = new BlockGrid(k), route = new Footpaths([blocks])
  assert.deepEqual(blocks.cells, new BlockGrid(legacy).cells)
  for (let lane = 0; lane < 4; lane++) {
    const z = 3.79 + lane * .117
    assert(route.clear(world(-2, .232, z), world(2, .232, z), .232))
  }
  const frame = pose.clone().invert(), point = new T.Vector3()
  let far = 0, details = 0, close = 0
  for (const { kind, mat, near } of k.buckets.values()) {
    const g = shapes[kind], pos = g.attributes.position
    const triangles = (g.index?.count ?? pos.count) / 3
    for (let j = 0; j < mat.length; j += 16) {
      const m = new T.Matrix4().fromArray(mat, j).premultiply(frame)
      if (!near) {
        far += triangles
        continue
      }
      close += triangles
      // Keep the original street-block budget, including both openings.
      details += kind===body ? shapes[distantCanopies.get(body)].attributes.position.count/3 : triangles
      const bounds = new T.Box3()
      for (let i = 0; i < pos.count; i++) {
        point.fromBufferAttribute(pos, i).applyMatrix4(m)
        point.z *= side
        bounds.expandByPoint(point)
      }
      // Leave the existing mast alone at umbrella height. The brace
      // must pass over the canopy, and the bin stays outside the walk.
      if (bounds.min.y > 2.1) continue
      assert(bounds.max.y < .91)
      assert(bounds.max.z < 3.53 || (bounds.min.z > 4.67 && bounds.max.z < 5.17))
    }
  }
  assert(far <= 36 && details > 0 && details < 600)
  assert(close===1780)
  k.flush()
  k.detail(world(0, 1, 4), 80)
  for (const b of k.buckets.values()) assert(b.mesh.visible)
  k.detail(world(120, 1, 4), 80)
  for (const b of k.buckets.values()) assert.equal(b.mesh.visible, !b.near)

  // Exercise the real halo and ground pool extractor, including its
  // shape and height filters. A decorative rim must not double the glow.
  const weather = new T.Group(), animate = atmosphere({ weather, u: {} }, k)
  const lights = weather.children.filter(b => b.geometry.instanceCount === 1)
  assert.equal(lights.length, 2)
  for (const obj of lights) {
    const p = point.fromBufferAttribute(obj.geometry.attributes.lamp, 0)
    assert(p.distanceTo(world(0, 2.97, 2.76)) < 1e-5)
  }
  for (const minutes of [765, 1100, 765]) {
    animate({ cars: [], people: [], minutes })
    assert(lights.every(obj => obj.visible === (minutes === 1100)))
  }
}
console.log('PASS closed bin cases and two recessed chutes at both resolutions',{probes,skirt})
console.log('PASS mirrored street lights, bin and mast collisions, four lanes, night glow and detail levels')

// Count the emitting glass on the whole island independently of streetLights.
// Synthesize a separate district and cycle through edits as the game does.
const {landscape}=await import('../src/landscape.ts')
const {trafficSample}=await import('../src/mobility.ts')
const {createRoadNetwork,tideBridge}=await import('../src/map.ts')
const {sampleAt}=await import('../src/curves.ts')
const {districtStreets}=await import('../src/districtArt.ts')
const base=new Kit(material,false,true),district=new Kit(material,false,true)
landscape(base,true)
const lampsFrom=k=>{
  const out=[]
  for(const b of k.buckets.values())if(b.kind==='b')for(let i=0;i<b.mat.length;i+=16){
    const m=new T.Matrix4().fromArray(b.mat,i),s=new T.Vector3().setFromMatrixScale(m)
    const dims=s.toArray().map(x=>Math.round(x*1000)).join('/')
    if(!['239/150/514','270/150/500','470/140/950'].includes(dims))continue
    assert.equal(b.fx[i/4],9)
    out.push([new T.Vector3().setFromMatrixPosition(m),dims])
  }
  return out
}
const original=lampsFrom(base)
assert(original.length>500)
const weather=new T.Group(),animate=atmosphere({weather,u:{}},base)
const [pool,spot]=weather.children
assert.equal(pool.geometry.instanceCount,original.length)
const initial=pool.geometry,seen=new Set()
let checks=0,disabled=0,bridges=0
// Derive the bridge heights from the pier itinerary, independently of
// the nearest-point projection used when creating the GPU attributes.
const stations=[]
for(let d=8;d<tideBridge.span-6;d+=11)for(const side of [-1,1]){
  const point=sampleAt(tideBridge,d,2.76*side)
  const slope=sampleAt(tideBridge,d+.5).y-sampleAt(tideBridge,d-.5).y
  stations.push({point,slope})
}
function inspectLight(instances){
  const geom=pool.geometry
  assert.equal(geom,spot.geometry)
  assert.equal(geom.instanceCount,instances.length)
  const {lamp,surface,lane}=geom.attributes
  for(const a of [lamp,surface,lane])assert.equal(a.count,instances.length)
  instances.forEach(([p,size],i)=>{
    const v=new T.Vector3().fromBufferAttribute(lamp,i)
    assert(v.distanceTo(p)<.00005,'off-centre light '+p.toArray())
    const key=v.toArray().join('/')
    assert(!seen.has(key),'two pools from one fixture '+key)
    seen.add(key)
    assert(surface.getX(i)>2.7 && surface.getX(i)<3.73)
    if(i>=original.length){
      assert.equal(size,'239/150/514')
      const bridge=stations.find(({point})=>Math.hypot(point.x-v.x,point.z-v.z)<.00005)
      if(bridge){
        const {point,slope}=bridge
        assert(Math.abs(v.y-surface.getX(i)-.12-point.y)<.000003)
        assert(Math.abs(surface.getY(i)-slope*Math.cos(point.a))<.001)
        assert(Math.abs(surface.getZ(i)+slope*Math.sin(point.a))<.001)
        assert(Math.abs(surface.getW(i)-.41)<1e-6)
        bridges++
      }else{
        assert(Math.abs(v.y-surface.getX(i)-.12)<.000003)
        assert.equal(surface.getY(i)+surface.getZ(i),0)
      }
      assert(Math.abs(Math.abs(lane.getZ(i))*3.04-2.76)<.0001)
    }
    checks++
  })
  seen.clear()
}
inspectLight(original)
const edited=trafficSample()
const network=createRoadNetwork(edited.roads,edited.mobility)
districtStreets(district,{network,roads:edited.roads,lots:[],mobility:edited.mobility})
const added=lampsFrom(district)
assert(added.length>32)
const empty=new Kit(material)
for(let step=0;step<12;step++){
  const previous=pool.geometry
  const dispose=()=>disabled++
  previous.addEventListener('dispose',dispose)
  const clear=step%3===2
  animate.streets(clear?empty:district,network)
  previous.removeEventListener('dispose',dispose)
  assert.equal(disabled,step+1)
  inspectLight(clear?original:original.concat(added))
  assert.equal(pool.geometry===initial,clear)
  assert.equal(weather.children.length,5)
  for(const minutes of [710,1238]){
    animate({cars:[],people:[],minutes})
    assert.equal(pool.visible,minutes===1238)
    assert.equal(spot.visible,pool.visible)
  }
}
assert.equal(bridges,8*stations.length)
console.log('PASS map-wide lanterns and editable street geometry across replacements and undo',
 {fixed:original.length,added:added.length,checks,disabled,bridges})
