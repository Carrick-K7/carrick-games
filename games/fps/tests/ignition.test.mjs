import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import * as T from '../dist/vendor/three.module.js'
import {discharge,densityArt,ignition} from '../dist/ignition.js?v=2.22.48'
import {spunCase,spentFinish} from '../dist/cases.js?v=2.22.48'
import {streak,tracerPool} from '../dist/tracer.js?v=2.22.48'
import {LightField} from '../dist/relight.js?v=2.22.48'

const V=(...a)=>new T.Vector3(...a)
const sizes=[],levels=[],hashes=new Set()
for(let seed=0;seed<=6;seed++){
 const rgba=densityArt(seed)
 assert.deepEqual(rgba,densityArt(seed))
 hashes.add(createHash('sha256').update(rgba).digest('hex'))
 let total=0,n=0
 for(let j=0;j<128;j++)for(let i=0;i<128;i++){
  const a=rgba[(j*128+i)*4+3]
  if(!i||!j||i===127||j===127)assert.equal(a,0)
  if(a>10)n++
  total+=a
 }
 assert(n>800&&n<12200)
 levels.push(Math.round(total/255))
}
assert.equal(hashes.size,7)
let phases=0
for(let j=1;j<=17;j++)for(const aim of [0,.5,1])for(const k of [1,.15,.035]){
 let prev=2,prior=0
 for(let i=0;i<320;i++){
  const h=discharge(i*.001,j,k,aim)
  assert(h.energy<=prev&&h.energy>=0)
  if(i>=72)assert(!h.kernel&&!h.crown&&!h.energy)
  assert(h.span>0&&h.reach>0&&h.cloud>=0&&h.lift>=prior)
  if(aim===1)assert(h.crown<.41&&h.kernel<.32&&h.cloud<.12)
  assert(h.phase>=1&&h.phase<5)
  prev=h.energy;prior=h.lift;phases++
 }
}
assert(!discharge(.32,7,1,0)&&!discharge(-.01,7,1,0))
for(const style of ['field','short','long']){
 const g=spunCase(style),{position:p,normal:n}=g.attributes
 assert.equal(g,spunCase(style))
 const tri=new T.Triangle(),v=V()
 for(let i=0;i<g.index.count;i+=3){
  const row=g.index.array.subarray(i,i+3)
  tri.setFromAttributeAndIndices(p,...row)
  assert(tri.getArea()>1e-10)
  const sum=V()
  for(const ix of row){
   v.fromBufferAttribute(n,ix);assert(Math.abs(v.length()-1)<1e-5)
   sum.add(v)
  }
  assert(tri.getNormal(v).dot(sum)>0,style+' at '+i)
 }
 const mat=spentFinish()
 mat.side=T.DoubleSide
 const mesh=new T.Mesh(g,mat)
 const at=(x,z,d)=>new T.Raycaster(V(x,0,z),V(0,0,d)).intersectObject(mesh)[0]?.point.z
 assert(at(0,-.03,1)>-.012&&at(.0041+(style==='short'?.00078:0),-.03,1)<-.018)
 assert(at(0,.03,-1)<at(.0014,.03,-1))
 const ring=new Set()
 for(let i=0;i<p.count;i++){
  const q=V().fromBufferAttribute(p,i)
  if(q.z<-.019&&q.x*q.x+q.y*q.y>1e-6)ring.add(Math.round(Math.atan2(q.x,q.y)*1e3))
 }
 assert(ring.size>=(style==='field'?18:36))
 sizes.push(g.index.count/3)
}
const trail=tracerPool(),m=new T.Matrix4()
const p=V(5,.6,2),dir=V(1,-.38,1.57).normalize()
let segments=0
for(const length of [.13,.73,3,9,22,85,170])for(const fragment of [true,false]){
 const o={length,t:0,p,dir,fragment}
 const life=fragment?.39:Math.max(.085,length/214)
 for(let i=0;i<=500;i++){
  trail.count=0
  assert.equal(streak(trail,o,life*(i/500)),i<500)
  if(!i||i===500){assert.equal(trail.count,0);continue}
  assert.equal(trail.count,1)
  trail.getMatrixAt(0,m)
  assert(m.determinant()>0)
  const tip=V(0,0,.5).applyMatrix4(m),tail=V(0,0,-.5).applyMatrix4(m)
  const loc=p.clone().addScaledVector(dir,length*i/500)
  if(fragment)loc.y-=1.9*(i/500)**2
  assert(tip.distanceTo(loc)<1.5e-5)
  if(!fragment)assert(tail.sub(p).dot(dir)>=-1.5e-5)
  segments++
 }
}
globalThis.document={createElement:()=>createCanvas(1,1)}
const view={vm:new T.Scene(),s:new T.Scene(),cam:new T.PerspectiveCamera(74,1.78),
 lens:new T.PerspectiveCamera(59,1.78),muzzle:new T.PointLight()}
const r={lastShot:1,visualGun:{},time:1.008,lastArm:0,visualKit:0,ads:0,shots:5,
 p:{x:3,z:4,yaw:.2}}
const gun={userData:{L:.45,bore:.04},matrixWorld:new T.Matrix4().makeTranslation(.18,-.2,-.37)}
view.cam.position.set(3,1.57,4);view.cam.rotation.set(.22,-.2,.3)
view.cam.updateMatrixWorld()
const fx=ignition(view)
const pulse=fx.local(gun,r)
const screen=pulse.position.clone().project(view.cam),vm=view.muzzle.position.clone().project(view.lens)
assert(Math.hypot(screen.x-vm.x,screen.y-vm.y)<1e-6)
const field=new LightField()
field.begin(r,0,[],pulse)
assert.equal(field.sources[0].y,pulse.position.y)
assert(field.light(pulse.position.x,pulse.position.z)>.04&&field.local<.16)
assert.equal(field.light(r.p.x+4,r.p.z),0)
fx.shoot(p,dir,1,7);fx.draw(r.time)
assert.equal(view.s.children.filter(o=>o.visible).length,3)
r.visualKit=2;fx.local(gun,r)
assert(!fx.flare.visible&&!view.muzzle.intensity)
fx.draw(1.4)
assert(!view.s.children.some(o=>o.visible))
fx.reset()
console.log({phases,levels,sizes,segments,local:field.local})
