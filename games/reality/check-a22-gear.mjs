// Validate both A22 wheel meshes in their own local axes before upload.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {coachAxles,coachInset,coachWheelbase} from './dist/sg-coaches.js'
import {coachLayout,doorLeaves} from './dist/sg-doors.js'
import {wheelAngle,wheelRoll,recordArc} from './dist/sg-running.js'
import {front,drive,tread,vents,nuts} from './dist/sg-a22-press.js'
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:()=>null}
const {setCollector,materials,draw}=await import('./dist/render.js')
const {prepareSGFleet,axleInView}=await import('./dist/sg-fleet.js')
const {probe}=await import('./qa/visual/rays.mjs')
const {min,max,abs,hypot,cos,sin}=Math
const close=(a,b,e=1e-8)=>assert(abs(a-b)<e,a+' vs '+b)
const original=new Map()
let levels
setCollector(batch=>{
 if(batch.size===1&&batch.has(0)){
  const v=batch.get(0)
  if(v.length===484*24&&abs(abs(v[0])-.142)<1e-8&&abs(v[1]-.498*.925)<1e-8){
   assert(!original.has(-Math.sign(v[0])))
   original.set(-Math.sign(v[0]),v)
  }
 }
 return batch
})
try{prepareSGFleet(null,gear=>{levels=gear})}finally{setCollector(null)}
assert.equal(original.size,2)
const track=1.108-coachInset('A22'),base=coachWheelbase('A22'),axles=coachAxles('A22')
close(track,1.083);close(base,5.9)
assert.deepEqual(axles,[-3.32,2.58])
const layout=coachLayout('A22'),radius=.498
assert.equal(vents.length,10)
assert.equal(nuts.length,10)
let total=0,holes=0,fasteners=0,housing=Infinity,arch=Infinity,clearance=Infinity
// This margin must enclose every submitted vertex even after steering
// and spinning. The extra space protects the edge samples at long range.
let farthest=0
const textures=new Set(),counts=[]
const assembly=JSON.parse(gunzipSync(readFileSync(new URL('./qa/visual/axle-assembly.json.gz',import.meta.url))))
const replay=process.env.REALITY_AXLE_REPLAY==='1'
const sha=b=>createHash('sha256').update(b).digest('hex')
const streams=assembly.ref.wheels
assert.equal(streams.length,8)
for(const detail of ['near','middle'])for(const [axle,rim]of [front,drive].entries()){
 for(const [i,s]of [-1,1].entries()){
  const mesh=levels[detail][axle][i]
  assert.equal(mesh.size,1)
  const [[id,vs]]=mesh
  const mat=materials[id]
  const stream=streams[counts.length]
  assert.deepEqual([stream.level,stream.axis,stream.side,stream.points],[detail,axle,i,vs.length/8])
  if(i===1){
   // X changes sign. Every other component, including the UVs of
   // the small balance mark, must follow the original winding.
   const left=levels[detail][axle][0].get(id)
   assert.equal(left.length,vs.length)
   for(let k=0;k<vs.length;k++)assert(left[k]===(k%8===0?-vs[k]:vs[k]))
  }
  if(replay){
   // Byte replay is specific to the capture host and rasterizer.
   assert.equal(sha(Buffer.from(new Float64Array(vs).buffer)),stream.mm)
   assert.equal(sha(Buffer.from(new Float32Array(vs).buffer)),stream.gpu)
   if(!counts.length)assert.equal(sha(mat.c.getContext('2d').getImageData(0,0,1024,1024).data),assembly.ref.atlas)
  }
  assert(mat.c.width===1024&&mat.c.height===1024&&mat.mips===6&&mat.flags===0)
  textures.add(id)
  counts.push(vs.length/24)
  total+=vs.length/24
  const coords=(list,k)=>[list[k]*s,list[k+1],list[k+2]]
  const triangles=[],unique=new Map()
  for(let k=0;k<vs.length;k+=24){
   const [a,b,c]=[k,k+8,k+16].map(index=>{
    assert(vs[index+3]>=0&&vs[index+3]<=2&&vs[index+4]>=0&&vs[index+4]<=1)
    const p=coords(vs,index)
    const x=p[0],r=hypot(p[1],p[2])
    farthest=max(farthest,hypot(x,r))
    unique.set([x.toFixed(7),r.toFixed(7)].join('/'),[x,r])
    return p
   })
   const vx=b[0]-a[0],vy=b[1]-a[1],vz=b[2]-a[2]
   const wx=c[0]-a[0],wy=c[1]-a[1],wz=c[2]-a[2]
   assert(hypot(vy*wz-vz*wy,vz*wx-vx*wz,vx*wy-vy*wx)>1e-9,'Degenerate wheel triangle')
   triangles.push({a,b,c,tex:id})
  }
  const points=[...unique.values()]
  const reference=[]
  const stock=original.get(s)
  for(let k=0;k<stock.length;k+=8)reference.push([stock[k]*s,hypot(stock[k+1],stock[k+2])])
  close(max(...points.map(p=>p[0])),axle?.152:.172)
  close(min(...points.map(p=>p[0])),-.142)
  close(max(...points.map(p=>p[1])),.498)
  for(const [r,d]of [...rim.rings,...(detail==='near'?tread:[])]){
   assert(points.some(([x,t])=>abs(x-d*.001)+abs(t-r*.001)<1e-8),[r,d].join('/'))
  }
  const hit=(x,y)=>probe(triangles,[.41,x*.001,y*.001],[-1,0,0])
  for(const [x,y] of vents){
   close(hit(x,y).p[0],rim.plate[1]*.001)
   for(const [u,v]of [[32,0],[-32,0],[0,32],[0,-32]])close(hit(x+u,y+v).p[0],rim.plate[1]*.001)
   holes++
  }
  for(const [x,y] of nuts){
   close(hit(x,y).p[0],(detail==='near'?rim.cap[2]:rim.cap[1]+.1)*.001)
   close(hit(x+11,y).p[0],rim.cap[1]*.001)
   fasteners++
  }
  const z=axles[axle],well=layout.wells.find(w=>w.z===z)
  const inner=abs(well.x)-well.w/2
  const reach=max(...points.map(([x,r])=>hypot(r,x)))
  arch=min(arch,.537-reach)
  assert(reach<well.l/2&&radius+reach<1.072)
  for(const door of [0,1])for(let q=0;q<=100;q++)for(const leaf of doorLeaves('A22',door,q/100)){
   clearance=min(clearance,abs(z-leaf.z)-leaf.half*abs(cos(leaf.h))-.04-reach)
  }
  for(let q=-59;q<=59;q++){
   const turn=axle?0:wheelAngle(q/100,base,s*track)
   const lateral=([x,r])=>r*abs(sin(turn))+x*cos(turn)
   const limit=max(...reference.map(lateral))
   for(const p of points){
    assert(lateral(p)<=limit+1e-8,'Protrusion '+[detail,axle,s,turn,p,lateral(p)-limit])
    housing=min(housing,track+p[0]*cos(turn)-p[1]*abs(sin(turn))-inner)
   }
  }
  const car={pitch:.089,travel:12}
  recordArc(car,12,Math.PI/2,base)
  assert(wheelRoll(car,s*track,radius,!axle)<0)
  car.travel=0;recordArc(car,-12,-Math.PI/2,base)
  close(wheelRoll(car,s*track,radius,!axle),car.pitch)
 }
}
const at=[10558.27,2.81,-12134.56]
let calls=0
for(const pixels of [8.999,9,31.999,32,417]){
 for(const visible of [false,true]){
  const test=(x,y,z,r)=>{
   calls++
   assert.deepEqual([x,y,z],at)
   assert(r-farthest>.15)
   assert.equal(r,.7)
   return visible
  }
  assert.equal(axleInView(at,pixels,draw,test),pixels<9||visible)
  assert(axleInView(at,pixels,()=>{},test))
 }
}
assert.equal(calls,8)
console.log('A22 both axles',counts,'total',total,{holes,fasteners,housing,arch,clearance,farthest})
assert.equal(textures.size,1)
assert.equal(total,56880)
if(replay)console.log('A22 verified eight CPU and GPU streams and the full atlas',assembly.ref.atlas)
assert.equal(holes,80);assert.equal(fasteners,80)
assert(housing>0&&arch>0&&clearance>0)
