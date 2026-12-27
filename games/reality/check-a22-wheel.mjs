// Read the same baked meshes as the GPU and software renderer before upload.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {coachAxles,coachInset,coachWheelbase} from './dist/sg-coaches.js'
import {coachLayout,doorLeaves} from './dist/sg-doors.js'
import {wheelAngle,wheelRoll,recordArc} from './dist/sg-running.js'
import {profile,vents,nuts} from './dist/sg-a22-centre.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {setCollector,materials}=await import('./dist/render.js')
const {prepareSGFleet}=await import('./dist/sg-fleet.js')
const {min,max,abs,hypot,cos,sin}=Math
const near=(a,b)=>assert(abs(a-b)<1e-8,a+' != '+b)
const front=new Map(),rear=new Map(),textures=new Set()
setCollector(batch=>{
 if(batch.size!==1)return
 const [[id,v]]=batch
 if(!v.length||abs(abs(v[0])-.142)>1e-8||abs(v[1]-.498*.925)>1e-8)return
 if(id)textures.add(id)
 const vertices=[]
 for(let i=0;i<v.length;i+=8){
  const [x,y,z,u,t]=v.slice(i,i+5)
  assert(Number.isFinite(x+y+z+u+t))
  assert(u>=0&&u<=1&&t>=0&&t<=1)
  vertices.push([x,y,z])
 }
 const group=id?front:rear,side=-Math.sign(v[0])
 assert(!group.has(side))
 group.set(side,vertices)
})
try{prepareSGFleet()}finally{setCollector(null)}
assert.equal(textures.size,1)
const tex=materials[[...textures][0]].c
assert.equal(tex.width,256)
assert.equal(tex.height,256)
const pixel=tex.getContext('2d').getImageData(0,0,256,256).data
const color=(x,y)=>4*(Math.floor(128+x*256/744)+256*Math.floor(128+y*256/744))
assert.deepEqual(Array.from(pixel.slice(0,4)),[255,255,255,255])
assert.equal(vents.length,10)
assert.equal(nuts.length,10)
for(const [x,y] of vents)assert.equal(pixel[color(x,y)+3],0)
for(const [x,y] of nuts)assert.equal(pixel[color(x,y)+3],255)

const track=1.108-coachInset('A22'),base=coachWheelbase('A22'),radius=.498
near(track,1.083);near(base,5.9)
const z=coachAxles('A22')[0]
near(z,-3.32)
const well=coachLayout('A22').wells.find(w=>w.z===z)
const inner=abs(well.x)-well.w/2
let housing=Infinity,arch=Infinity,clearance=Infinity
for(const s of [-1,1]){
 const a=front.get(s),b=rear.get(s)
 assert.equal(b.length/3,484)
 assert(a.length/3<=484)
 assert.deepEqual(a.slice(0,192*3),b.slice(0,192*3))
 near(max(...a.map(([x])=>s*x)),.172)
 near(min(...a.map(([x])=>s*x)),-.142)
 near(max(...a.map(([,y,z])=>hypot(y,z))),radius)
 for(const [r,d] of profile)assert(a.some(([x,y])=>abs(x*s-d/1000)+abs(y-r/1000)<1e-8))
 // The bounding sphere is conservative for any combination of yaw and roll.
 const reach=max(...a.map(v=>hypot(...v)))
 arch=min(arch,.537-reach)
 assert(reach<well.l/2&&radius+reach<1.072)
 for(let i=0;i<=100;i++)for(const leaf of doorLeaves('A22',0,i/100)){
  clearance=min(clearance,abs(z-leaf.z)-leaf.half*abs(cos(leaf.h))-.04-reach)
 }
 for(let i=-59;i<=59;i++){
  const turn=wheelAngle(i/100,base,s*track)
  const lateral=([x,y,z])=>hypot(y,z)*abs(sin(turn))+s*x*cos(turn)
  assert(max(...a.map(lateral))<=max(...b.map(lateral))+1e-8)
  for(const [x,y,z] of a)housing=min(housing,track+s*x*cos(turn)-hypot(y,z)*abs(sin(turn))-inner)
 }
 const c={pitch:.08,travel:12}
 recordArc(c,12,Math.PI/2,base)
 assert(wheelRoll(c,s*track,radius,true)<0)
 c.travel=0;recordArc(c,-12,-Math.PI/2,base)
 near(wheelRoll(c,s*track,radius,true),c.pitch)
}
assert(housing>0&&arch>0&&clearance>0)
console.log('A22 front triangles per side',front.get(-1).length/3,'rear',rear.get(-1).length/3,
 'shared textures',textures.size,'minimum clearances (m)',{housing,arch,frontDoor:clearance})
