// Original Boon Lay berth geometry in metres, with the production road
// clearance cut applied. Nothing here uses the image-comparison code.
import assert from 'node:assert/strict'
import {occlusion} from './dist/sg-occlusion.js'
import {db} from './qa/service-check.mjs'
import {gates,gateAt,boardingPoint,world,uv,footBlock,exits} from './dist/sg-boon.js'
import {tiles,inside,floorOf} from './dist/sg-net.js'
import {trimScenery} from './dist/sg-clearance.js'

const {model}=await import('./dist/geo.js')
const {setCollector,materials,LIT}=await import('./dist/render.js')
const {boonHall,prepareBL,boonSoffit,exitLights,bendScreen}=await import('./dist/sg-boon-hall.js')
const {hallSurfaces}=await import('./dist/sg-boon-fixtures.js')
const {edgeIndex}=await import('./dist/sg-road.js')
const {initPaint}=await import('./dist/paint.js')
const {probe}=await import('./qa/visual/rays.mjs')
const {min,max,abs}=Math
assert.equal(gates.length,15)
assert.equal(db.blocks[123909].passage[0],'Boon Lay Int')
const owners=[...tiles.values()].filter(o=>o.b.includes(db.blocks[123909]))
assert.equal(owners.length,1)
setCollector(batch=>batch)
initPaint(true)
prepareBL()
const building=db.blocks[123909],shape=building[3],indices=building[4]
assert(!floorOf(building))
const finish=hallSurfaces()
const services=()=>boonSoffit(shape,indices)
const ceilingBatch=model(services)
const ref=ceilingBatch.get(finish.slab)
assert.equal(ref.length,indices.length*8)
for(const [i,index]of indices.entries()){
 const offset=8*i,x=shape[2*index],z=shape[2*index+1],[u,v]=uv(x,z)
 assert.deepEqual(ref.slice(offset,offset+3),[x,6.16,z])
 assert(Math.abs(ref[offset+3]-(u+88)/6.4)<1e-7)
 assert(Math.abs(ref[offset+4]-(v+1)/3.2)<1e-7)
}
const moved=building.passage[3].filter(p=>exitLights(...p)).map(p=>uv(...p).map(n=>Math.round(100*n)))
assert.deepEqual(moved.sort((a,b)=>a[0]-b[0]),[[-9224,-504],[-8001,-64],[8701,-8080],[9552,-6605]])
for(const [id,a]of ceilingBatch){
 if(id===finish.slab)continue
 for(let k=0;k<a.length;k+=8){
  assert(a[k+1]>5.72&&a[k+1]<6.17)
  assert(inside(shape,a[k],a[k+2]),'overhead services outside roof at '+uv(a[k],a[k+2]))
 }
}
const boundary=JSON.stringify(building.passage)
const batch=model(()=>{
 services()
 boonHall()
 let count=0
 for(const ring of building.passage[1])for(const r of ring){
  for(let i=2;i<r.length;i+=2)if(bendScreen(r[i-2],r[i-1],r[i],r[i+1]))count++
 }
 assert.equal(count,2)
})
assert.equal(JSON.stringify(building.passage),boundary)
// Validate contact by an independent area integral at the centre,
// the two rim directions, a corner and the falloff beyond the object.
// Composite Simpson here uses the actual heights and half dimensions.
// Do not re-use the four analytic edge contributions from the baker.
function diffuse(x,z,w,d,h){
 const n=96,weight=i=>i===0||i===n?1:i%2?4:2
 let total=0
 for(let j=0;j<=n;j++){
  const t=z-d+2*d*j/n
  for(let i=0;i<=n;i++){
   const s=x-w+2*w*i/n,r=s*s+t*t+h*h
   total+=weight(i)*weight(j)*h*h/(r*r)
  }
 }
 return 4*w*d*total/(9*n*n*Math.PI)
}
const footprints=[
 [finish.foot,.335,.335,.115,.115,.064,188],
 [finish.bench,1.01,.91,.363,.288,.371,163],
 [finish.post,1.1,1.1,.438,.438,.183,205]
]
let discrepancy=0,alphaChecks=0
for(const [m,rx,rz,w,d,height,weight]of footprints){
 for(const [x,z]of [[0,0],[w*.61,d*.24],[w,0],[0,d],[w,d],[1.23*w,d*.63],[-w,-d],[rx,rz]]){
  const v=occlusion(x,z,w,d,height)
  assert(v>=0&&v<=1)
  assert(abs(v-occlusion(-z,x,d,w,height))<1e-12)
  discrepancy=max(discrepancy,abs(v-diffuse(x,z,w,d,height)))
 }
 const {flags,c,mips}=materials[m]
 assert.deepEqual([flags,c.width,c.height,mips],[4,128,128,8])
 const pixels=c.getContext('2d').getImageData(0,0,128,128).data
 const a=(i,j)=>pixels[(i+128*j)*4+3]
 for(let j=0;j<128;j++)for(let i=0;i<128;i++){
  const u=(i+.5)/128,v=(j+.5)/128
  const fade=min(1,14*min(u,v,1-u,1-v))
  const value=occlusion((2*u-1)*rx,(2*v-1)*rz,w,d,height)
  assert(abs(a(i,j)-weight*value*fade)<=.5)
  assert.equal(a(i,j),a(127-i,127-j))
  alphaChecks++
 }
 for(let j=0;j<128;j++)assert(max(a(0,j),a(j,0),a(127,j),a(j,127))<14)
 assert(a(64,64)>70)
}
assert(discrepancy<.000002)
console.log('Contact',alphaChecks,'alpha samples, 24 cosine integrals, peak absolute error',discrepancy)
function surfaceArea(mesh){
 // Each sign face fills its own UV rectangle. A clipped corner may be
 // missed by the sight lines. Measure each sheet before and after.
 let n=0
 for(let i=0;i<mesh.length;i+=24){
  const u=mesh[i+3],v=mesh[i+4]
  n+=abs((mesh[i+11]-u)*(mesh[i+20]-v)-(mesh[i+12]-v)*(mesh[i+19]-u))/2
 }
 return n
}
const signs=new Map()
for(const [tex,a]of batch){
 const {flags,c}=materials[tex]
 if(flags===18&&c.width===1024&&c.height<=256){
  const n=surfaceArea(a)
  assert(Number.isInteger(n)&&n>0)
  signs.set(tex,n)
 }
}
const before=[...batch.values()].reduce((n,a)=>n+a.length/24,0)
trimScenery(batch,db.roads,edgeIndex(owners[0]))
for(const [tex,n]of signs)assert(abs(surfaceArea(batch.get(tex))-n)<1e-8,'Sign lost at edge '+tex)

const bl=(a,i)=>{
 const [x,z]=uv(a[i],a[i+2])
 return [x,a[i+1],z]
}
const pieces=[]
for(const [tex,mesh]of batch){
 assert.equal(mesh.length%24,0)
 for(let i=0;i<mesh.length;i+=24){
  const a=bl(mesh,i),b=bl(mesh,i+8),c=bl(mesh,i+16)
  assert([...a,...b,...c].every(Number.isFinite))
  pieces.push({tex,a,b,c,x0:min(a[0],b[0],c[0]),x1:max(a[0],b[0],c[0]),
   z0:min(a[2],b[2],c[2]),z1:max(a[2],b[2],c[2])})
 }
}
const near=(x,z,w,d)=>pieces.filter(p=>p.x1>x-w&&p.x0<x+w&&p.z1>z-d&&p.z0<z+d)
const close=(a,b,limit=1e-6)=>assert(abs(a-b)<limit,a+' vs '+b)
const down=[0,-1,0]
let rays=0,seats=0,posts=0,traffic=0,blades=0
function beam(list,eye,dir,dist,tex){
 const point=probe(list,eye,dir)
 assert(point,'No surface at '+eye+' facing '+dir)
 if(dist!=null)close(point.distance,dist)
 if(tex!=null)assert.equal(point.tex,tex,'material at '+eye)
 return point
}
// Keep the clear material confined to the 15 boarding positions. Count
// individual panes via their integer U spans after road clipping. The
// two extra runs belong to the return on the west corner.
const glazing=batch.get(finish.glazing)
close(surfaceArea(glazing),11*5+7+1+9*2)
const clearPanes=pieces.filter(p=>p.tex===finish.glazing)
const through=(x,z,east)=>{
 const dir=east?[-1,0,0]:[0,0,1]
 for(const h of [.155,.688,1.56,2.73,3.89,4.41]){
  const eye=[x-.33*dir[0],h,z-.33*dir[2]]
  beam(clearPanes,eye,dir,.33,finish.glazing)
 }
}
for(let i=0;i<6;i++){
 const x=-72+19.6*i
 for(const k of [1,-1]){
  if(k<0&&!i)continue
  for(let j=0;j<5;j++)through(x+k*(1.375+8.425*(j+.5)/5),2.45,false)
 }
}
for(let j=0;j<7;j++)through(-85+11.5*(j+.5)/7,3.51,false)
through(-73.5,2.98,true)
for(let i=0;i<9;i++)for(const k of [-1,1])through(69.96,5.65-6.2*i-.37+k*.9375,true)
for(const id of [finish.glazing,materials[finish.glazing].night]){
 const {c,flags,mips}=materials[id]
 assert.deepEqual([c.width,c.height,flags,mips],[512,1024,6,10])
 const bytes=c.getContext('2d').getImageData(0,0,512,1024).data
 for(const x of [24,71,128,256,384,450,488]){
  const at=h=>bytes[4*(Math.floor((1-(h-.08)/4.36)*1024)*512+x)+3]
  assert.equal(at(1.561),241)
  assert.ok(at(.48)>135)
  for(const h of [1.27,1.8,2.17,2.56])assert.ok(at(h)>20&&at(h)<96)
 }
}
console.log('Boon Lay 81 glazed panes, 486 aperture rays and two independent coatings')
// Probe upwards from the carriageway after road trimming. The two tubes
// in every fitting must both be visible, including the end at each cap.
let stripRays=0,mounts=0
for(const north of [false,true]){
 const strips=north?[-6.10,-1.94,2.46,6.70]:[-8.59,-4.02,2.21,6.83]
 for(const u of strips)for(const sign of [-1,1]){
  const row=near(north?92+sign*1.87:-85.6+u,north?-73.2+u:-1+sign*1.87,1.4,1.4)
  for(const along of [-1.11,.15,1.11])for(const side of [-.079,.079]){
   const t=u+along,v=sign*1.87+side
   const [x,z]=north?[92+v,-73.2+t]:[-85.6+t,-1+v]
   beam(row,[x,3,z],[0,1,0],2.916,LIT)
   stripRays++
  }
 }
}
for(const [x,z]of [[-88,-1],[-91.6,-4],[92,-82.08]]){
 const row=near(x,z,3.1,3.1)
 for(const end of [-1,1]){
  const at=(d,b)=>x<0?[x-b,z+d*end]:[x+d*end,z-b]
  // Plated end under the ceiling, rail behind the sign and cleat on
  // the rear. A ray through the aperture above must not pass the slab.
  for(const [d,b,y]of [[2.44,0,5.7535],[1.51,.19,5.8915],[1.81,.19,5.8735]]){
   const [u,v]=at(d,b)
   beam(row,[u,5.72,v],[0,1,0],y-5.72)
   mounts++
  }
  const [u,v]=at(1.81,.19)
  const attach=beam(row,[u,6.119,v],[0,1,0])
  assert(attach.p[1]<=6.16+1e-6)
  const [a,c]=at(1.81,.38)
  beam(row,[a,6.146,c],[0,1,0],.014,finish.slab)
  mounts+=2
 }
}
assert.deepEqual([stripRays,mounts],[96,30])
console.log('Boon Lay deck',indices.length/3,'source triangles,',moved.length,'generic lights replaced,',stripRays,'tube rays,',mounts,'mount and slab rays')
// Test the full printed rectangle at the actual approach angle. A
// short horizontal ray alone cannot detect a rail covering the top edge.
let sight=0
for(const [eye,x,z]of [[[-80,2.943,-.519],-88,-1],[[-83.6,2.595,-4.987],-91.6,-4],
 [[91.548,2.774,-72.42],92,-82.08]]){
 const east=x>0,a=near(x,z,13,13)
 for(let i=-12;i<=12;i++)for(let j=-3;j<=3;j++){
  const t=i*.196
  const target=[x+(east?t:.059),5.942+.059*j,z+(east?.059:t)]
  const v=target.map((n,k)=>n-eye[k]),len=Math.hypot(...v)
  const p=beam(a,eye,v.map(n=>n/len),len)
  assert(signs.has(p.tex)&&materials[p.tex].c.height===128)
  sight++
 }
}
assert.equal(sight,525)
console.log('Exit case visibility',sight,'rays')
const seen=new Set()
function plate(point,normal,w,h){
 const [x,y,z]=point
 const row=near(x,z,w+1,w+1)
 let tex
 for(const t of [-.47,-.27,-.02,.19,.47])for(const dh of [-.42,0,.42]){
  const [u,,v]=normal
  const eye=[x-u*.46+v*w*t,y+h*dh,z-v*.46-u*w*t]
  const p=beam(row,eye,normal,.46,tex)
  assert(signs.has(p.tex),'not a printed case at '+eye)
  tex=p.tex
  rays++
 }
 return tex
}
const intoEast=[1,0,0],toLane=[-1,0,0],front=[0,0,-1],back=[0,0,1]
function post(x,z,h){
 const row=near(x,z,.21,.21)
 // Foot plate, collar, polished riser and upper horizontal.
 close(beam(row,[x+.095,.196,z],down).p[1],.141)
 close(beam(row,[x+.044,.226,z],down).p[1],.202)
 const p=beam(row,[x,.929,z+.14],front)
 close(p.p[2]-z,.0387,1e-5)
 close(beam(row,[x,h+.22,z],down).p[1],h+.041)
 assert(footBlock(...world(x,z)),'queue anchor not protected '+[x,z])
 posts++
}
function seat(x,z,w){
 const row=near(x,z,.54,.62)
 assert(footBlock(...world(x,z)),'seat not protected '+[x,z])
 for(const sign of [-1,0,1]){
  const u=x+sign*.42*w
  close(beam(row,[u,.831,z+.112],down,null,finish.back).p[1],.547)
  close(beam(row,[u,.882,z+.11],front,null,finish.back).p[2],z-.26)
 }
 close(beam(row,[x+.088,.171,z+.124],down).p[1],.136)
 seats++
}
for(let i=0;i<15;i++){
 const west=i<6,u=-72+i*19.6,y=5.65-6.2*(i-6),v=y+2.72
 const start=boardingPoint(i)
 assert.equal(gateAt(start),i)
 assert(!footBlock(start.x,start.z))
 const x=i?u:u+.533,w=i?4.62:3.8
 const label=west?plate([x,3.51,2.667],front,w,1.16):plate([69.569,3.23,y],intoEast,3.66,.934)
 const other=west?plate([x,3.51,2.416],back,w,1.16):plate([70.051,3.23,y],toLane,3.66,.934)
 assert.equal(label,other)
 seen.add(label)
 if(west){
  const center=u-2.77,z=i?2.45:3.51
  const message=plate([center,1.62,z+.03],front,2.4,.45)
  const lane=plate([center,1.62,z-.03],back,2.37,.59)
  assert.equal(lane,label)
  assert.notEqual(message,lane)
  // Read the actual UVs after land clipping. U increases to the right
  // in each viewer's frame, which reverses the world X direction.
  for(const [tex,sign,w,h]of [[message,1,2.4,.45],[lane,-1,2.37,.59]]){
   const mesh=batch.get(tex)
   let n=0
   for(let k=0;k<mesh.length;k+=8){
    const [a,b,c]=bl(mesh,k)
    if(abs(c-z-.03*sign)>1e-6||abs(a-center)>w/2+.001||abs(b-1.62)>h/2+.001)continue
    close(mesh[k+3],.5+sign*(a-center)/w)
    close(mesh[k+4],.5-(b-1.62)/h)
    n++
   }
   assert.equal(n,6)
   const casing=near(center,z,1.5,.09)
   for(const d of [-1,-.54,0,.54,1])for(const height of [1.45,1.62,1.79]){
    // Start inside the housing, behind the two open faces, ahead of
    // the glass and any intermediate mullion.
    beam(casing,[center+d,height,z+sign*.023],[0,0,sign],.0045,0)
   }
  }
  const column=near(u+6,7,1,1)
  // Look from both sides of each projecting wing, clear of the pillar.
  // The far face must be blocked by the local metal back, even at the tips.
  for(const side of [-1,1])for(const offset of [-.752,-.46,.46,.752])for(const y of [2.33,2.5,2.67]){
   beam(column,[u+6+side*.83,y,7+offset],[-side,0,0],.401,label)
   beam(column,[u+6,y,7+offset],[side,0,0],.383,0)
   blades+=2
  }
  const disk=beam(near(u,10.95,1,1),[u,.5,10.95],down,.37)
  const {c,flags,mips}=materials[disk.tex]
  assert.deepEqual([c.width,c.height,flags,mips],[256,256,18,9])
  const pixel=c.getContext('2d').getImageData(0,0,256,256).data
  const alpha=(x,y)=>pixel[(x+y*256)*4+3]
  for(let j=0;j<256;j++)assert.equal(max(alpha(j,0),alpha(j,255),alpha(0,j),alpha(255,j)),0)
  assert.equal(alpha(128,128),255)
 }else{
  // Check the free-hanging cases at both ends of the queue. The rods
  // must span from inside the number case to the underside of the roof.
  for(const side of [-1,1]){
   for(const [x,z,top]of [[61.56+side*1.51,v,3.695],[66.49,v+side*1.045,3.5225]]){
    const local=near(x,z,.22,.22)
    for(const h of [top+.011,3.898,4.225,4.317]){
     const hit=beam(local,[x-.133,h,z],intoEast)
     assert(abs(hit.p[0]-x)<.031,'suspension '+[i,x,z,h])
    }
    const roof=beam(local,[x+.121,4.324,z],[0,1,0])
    close(roof.p[1],4.361)
   }
  }
 }
 for(const sign of [-1,1]){
  if(west)for(let j=0;j<5;j++)post(u+1.34*sign,3.36+j*1.46,1.07)
  else for(let j=0;j<6;j++)post(62.74+j*1.36,v+1.29*sign,1.085)
 }
 for(let j=0;j<(west?5:3);j++){
  if(west)seat(u+4.29+.73*j,4.3,.69)
  else seat(64.6+.86*j,y-.42,.79)
 }
 // Keep a 1.8 m clear passage on each existing route.
 const row=west?near(u,7,1.11,5):near(65.7,v,4,1.11)
 for(const offset of [-.9,0,.9])for(let j=0;j<=28;j++){
  const a=west?u+offset:62.54+.221*j,d=west?2.65+.25*j:v+offset
  assert(!footBlock(...world(a,d)),[i,a,d].join(' '))
  const hit=beam(row,[a,2.25,d],down)
  assert(hit.p[1]<.16&&hit.p[1]>.09,[i,a,d,hit.p].join(' '))
  traffic++
 }
}
assert.equal(seen.size,15)
assert.deepEqual(exits,[-55,-41,-27,-13])
for(const z of exits){
 plate([49.241,3.17,z],intoEast,5.9,1.11)
 plate([49.419,3.17,z],toLane,5.9,1.11)
}
for(const [x,z]of [[-88,-1],[-91.6,-4],[92,-82.08]]){
 const tex=plate([x+(x<0?.059:0),5.942,z+(x<0?0:.059)],x<0?toLane:front,4.75,.363)
 assert.equal(materials[tex].c.height,128)
}
for(const [x,z]of [[62.67,-52.33],[48.89,-69]]){
 plate([x-.14,2.42,z],intoEast,5.86,1.12)
 plate([x+.14,2.42,z],toLane,5.86,1.12)
}
// Verify the shop contents are behind the shop line, and that the
// speaker, tray and metal lip are at separate depths in each window.
const corner=near(64,18,5,5)
// No missing or doubled ceiling sheets along the transfer seam.
for(const z of [-54.29,-27.93,-3.83,4.62,12.71,18.86]){
 for(const x of [60.55,60.97,61.03,61.16]){
  const overhead=near(x,z,.011,.011).filter(p=>p.tex===finish.ceiling)
  const hits=overhead.filter(p=>probe([p],[x,4.212,z],[0,1,0]))
  assert.equal(hits.length,1,'roof seam '+[x,z])
 }
}
const interior=corner.filter(p=>p.tex!==finish.reflection)
for(let j=0;j<6;j++){
 const z=17.54+(j-2.5)*.934
 assert(footBlock(...world(61.101,z)))
 for(let i=0;i<6;i++){
  const y=.456+i*.403
  if(j>=3)beam(corner,[60.9,y,z],intoEast,.263,finish.reflection)
  const shelf=beam(interior,[60.9,y,z],intoEast)
  close(shelf.p[0],j>=3?61.246:61.237)
 }
}
for(const side of [-1,1]){
 const x=65.45+side*1.245
 beam(corner,[x,1.054,20.1],back,.375,finish.metal)
 beam(corner,[x,1.546,20.1],back,.957,finish.reflection)
 beam(corner,[x,1.756,20.1],back,.87,finish.back)
 beam(corner,[x,1.28,20.74],down,.129)
}
assert.deepEqual([seats,posts,rays,traffic,blades],[57,168,855,1305,288])
console.log('Boon Lay',before,pieces.length,'triangles before/after road clearance,',
 signs.size,'printed sheets,',rays,'sign rays,',blades,'pillar face / backing rays,',
 seats,'seats,',posts,'posts,',traffic,'walk samples, 36 shelves and 2 service windows')
