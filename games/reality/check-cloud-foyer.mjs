// Inspect the first floor after the complete city, upper deck, tiled
// curtain wall and shops have been assembled. A model in isolation cannot
// detect a duplicated pane or an old opaque wall through the lobby.
import {createCanvas} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {setCollector,materials,LIT}=await import('./dist/render.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {makeCity,hits,footLevel}=await import('./dist/city.js')
const {retail}=await import('./dist/retail.js')
const {buildings}=await import('./dist/geodata.js')
const {finalize}=await import('./dist/geo.js')
const {probe}=await import('./qa/visual/rays.mjs')
const {foyer:m,host,pot,halos}=await import('./dist/cloud-foyer-art.js')
const {counter}=await import('./dist/cloud-counter.js')
const {vein}=await import('./dist/cloud-travertine.js')
const {max,min,abs}=Math
function close(a,b,tolerance=.00001){assert(abs(a-b)<tolerance,a+' vs '+b)}
const outline=buildings.find(b=>b.id===717440131)
assert.deepEqual(outline.p,[[-153.536,-3613.883],[-105.571,-3613.594],[-105.314,-3655.232],[-153.279,-3655.521]])
const x=-105.4425,z=-3634.413,a=-1.5646241586680998,c=Math.cos(a),s=Math.sin(a)
const local=(v,k)=>{
 const X=v[k]-x,Z=v[k+2]-z
 return [X*c+Z*s,v[k+1],Z*c-X*s]
}
const mesh=[]
setCollector(batch=>{
 for(const [tex,v]of batch)for(let i=0;i<v.length;i+=24){
  if(max(v[i+1],v[i+9],v[i+17])<-.2||min(v[i+1],v[i+9],v[i+17])>5.68)continue
  if(min(v[i],v[i+8],v[i+16])>x+4.1||max(v[i],v[i+8],v[i+16])<x-6)continue
  if(min(v[i+2],v[i+10],v[i+18])>z+6||max(v[i+2],v[i+10],v[i+18])<z-6)continue
  const p=local(v,i),q=local(v,i+8),r=local(v,i+16)
  const lo=p.map((v,k)=>min(v,q[k],r[k])),hi=p.map((v,k)=>max(v,q[k],r[k]))
  mesh.push({tex,a:p,b:q,c:r,lo,hi})
 }
 batch.clear()
})
initPaint();nightWindows();makeCity();finalize();setCollector(null)
const walk=[]
for(const d of [-1.1,.05,.29,.35,.48,.75,1.18,1.8,2.89,3.8,4.36,5.6,6.55,8.3,10.61]){
 for(let i=-60;i<=60;i++){
  const u=i*.155,X=x+c*u-s*d,Z=z+s*u+c*d
  walk.push([footLevel(X,Z,0),hits(X,Z,.34,.5),X,Z])
 }
}
assert.equal(walk.length,1815)
assert.equal(createHash('sha256').update(JSON.stringify(walk)).digest('hex'),
 '958743020ec9603ed2a000419d1b19a5fddcdab9a84916c9d209f7e4392f08bc')
assert.deepEqual(retail.filter(q=>q.id===717440131).map(q=>[q.slug,q.spot.x,q.spot.z,q.spot.elev]),[
 ['cloud-79',-128.51362898348322,-3603.222043768947,16.2],
 ['cloud-brown',-97.41527123928762,-3648.520913296232,7.56],
 ['cloud-coffee',-142.7557996665864,-3603.877866422772,7.56],
 ['cloud-bread',-127.68876454922358,-3604.787102271588,7.56],
 ['cloud-coco',-114.35750710790498,-3604.20676934718,7.56]
])
// Raw MM output must remain single-channel. Reject a truncated map even
// when the wrapping UVs would make it look like a valid repeating tile.
const mineral=Buffer.from(vein,'base64')
assert.equal(mineral.length,512*512)
assert(new Set(mineral).size>=80)
const sizes={
 stone:[512,512],slab:[1024,512],floor:[1024,512],walnut:[512,256],bronze:[256,128],
 glass:[512,512],number:[1024,256],register:[512,128],mat:[512,256],apron:[512,256]
}
for(const [key,[w,h]]of Object.entries(sizes)){
 const tex=m[key],day=materials[tex],night=materials[day.night]
 assert(day.c&&night.c&&day!==night&&mesh.some(b=>b.tex===tex))
 for(const {c,flags,mips} of [day,night]){
  assert.deepEqual([c.width,c.height,flags,mips],[w,h,key==='glass'?12:2,1+Math.log2(min(w,h))])
  if(key==='glass'){
   const pixels=c.getContext('2d').getImageData(0,0,w,h).data
   let lo=255,hi=0
   for(let i=3;i<pixels.length;i+=4){lo=min(lo,pixels[i]);hi=max(hi,pixels[i])}
   assert(lo>0&&lo<hi&&hi<128,'glazing must retain the interior view and a visible reflection')
  }
 }
}
const forward=[0,0,-1],up=[0,1,0],down=[0,-1,0]
function beam(p,d,skipGlass=false){
 const pieces=mesh.filter(row=>(!skipGlass||row.tex!==m.glass)&&
  d.every((k,j)=>k!==0||(p[j]>=row.lo[j]-1e-7&&p[j]<=row.hi[j]+1e-7)))
 const first=probe(pieces,p,d)
 assert(first,'miss at '+p)
 return first
}
let windows=0,deep=0
for(let i=-59;i<=59;i++){
 const u=i*.061+.007,b=abs(u)
 if(b<.064||abs(b-.199)<.032||abs(b-1.528)<.067||abs(b-2.622)<.049)continue
 for(const y of [.46,.734,1.101,1.528,1.714,2.026,2.376,2.769,3.03,3.706,3.976]){
  const p=[u,y,2.033],hit=beam(p,forward)
  assert.equal(hit.tex,m.glass,'obscured or missing glazing '+p+' at '+hit.p)
  close(hit.p[2],b<1.485&&y<3.18?-.041:-.147)
  windows++
  const through=beam(p,forward,true)
  assert(through.p[2]<-.93,'blocked lobby '+p+' at '+through.p)
  if(through.p[2]<-5.3)deep++
 }
}
assert(windows>1000&&deep>690)
const [cx,cz]=host
close(cx,-.935);close(cz,-3.421)
close(beam([0,.64,-.936],down).p[1],.098)
close(beam([-1.196,2.52,-4.43],forward).p[2],-5.4245)
for(let i=-30;i<=30;i++)for(let j=0;j<16;j++){
 const u=i*.123,d=.414+j*.2
 const paving=beam([u,.2,d],down)
 assert.equal(paving.tex,m.apron)
 close(paving.p[1],footLevel(x+c*u-s*d,z+s*u+c*d,0))
}
assert.equal(beam([cx,1.213,-2.5],forward).tex,m.register)
// Width, depth and rise from reception.py, in millimetres. Checking each
// part independently catches a mirrored export or a shifted reveal even
// when the completed desk still has the correct overall height.
const sections={
 toe:[3440,710,109],foot:[3456,726,17],sill:[3616,886,42],body:[3600,870,716],
 shadow:[3570,840,18],light:[3578,848,12],lip:[3664,926,31],cap:[3680,942,78]
}
assert.deepEqual(Object.keys(counter),Object.keys(sections))
let height=0,triangles=0
for(const [name,b64]of Object.entries(counter)){
 const bytes=Buffer.from(b64,'base64'),n=bytes.readUInt16LE(),f=bytes.readUInt16LE(2)
 assert.equal(bytes.length,4+6*(n+f))
 const points=Array.from({length:n},(_,i)=>[0,2,4].map(k=>bytes.readInt16LE(4+6*i+k)*.0001))
 const [width,depth,rise]=sections[name].map(mm=>mm/1000)
 const lower=[-width/2,height,-depth/2],upper=[width/2,height+rise,depth/2]
 for(let axis=0;axis<3;axis++){
  const values=points.map(p=>p[axis])
  close(min(...values),lower[axis]);close(max(...values),upper[axis])
 }
 height+=rise
 const edges=new Set()
 let volume=0
 for(let j=0;j<f;j++){
  const ids=[0,2,4].map(k=>bytes.readUInt16LE(4+(n+j)*6+k))
  assert(new Set(ids).size===3&&ids.every(k=>k<n))
  const [a,b,c]=ids.map(k=>points[k])
  const [u,v,w]=b.map((x,k)=>x-a[k]),[p,q,r]=c.map((x,k)=>x-a[k])
  const normal=[v*r-w*q,w*p-u*r,u*q-v*p]
  assert(Math.hypot(...normal)>0,name+' degenerate face '+j)
  volume+=(a[0]*normal[0]+a[1]*normal[1]+a[2]*normal[2])/6
  for(let k=0;k<3;k++)edges.add(ids[k]+' '+ids[(k+1)%3])
 }
 assert(volume>0&&volume<=width*depth*rise,name+' signed volume')
 for(const v of edges)assert(edges.has(v.split(' ').reverse().join(' ')),name)
 assert.equal(edges.size,3*f)
 assert.equal(n-edges.size/2+f,2)
 triangles+=f
}
assert.equal(triangles,2432);close(height,1.023)
for(let i=-12;i<=12;i++){
 const u=cx+.117*i
 const hit=beam([u,.623,-1.89],forward)
 assert.equal(hit.tex,m.stone)
 close(hit.p[2],cz+.435)
 const contact=beam([u,.099,cz+.414],down)
 assert.equal(contact.tex,m.floor);close(contact.p[1],.089)
}
for(let j=0;j<15;j++){
 const u=1.616+.1*j
 const back=beam([u,2.293,-.596],forward)
 if(j<13){
  assert.equal(back.tex,m.slab);close(back.p[2],-5.483)
 }else{
  // Two long leaves in the right planter are in front of the slab.
  assert.equal(back.tex,LIT)
  close(back.p[2],j===13?-3.29996:-3.550193,.00001)
  const beyond=beam([u,2.293,-4.925],forward)
  assert.equal(beyond.tex,m.slab);close(beyond.p[2],-5.483)
 }
}
for(const [x,z,r,y]of halos)for(let i=0;i<36;i++){
 const t=i*Math.PI/18+.016
 const target=[x+r*Math.cos(t),y-.521,z+r*Math.sin(t)]
 close(beam(target,up).p[1],y)
}
close(beam([pot[0],1.376,pot[1]],down).p[1],.699)
for(let j=-20;j<=20;j++){
 const u=.21*j
 const lip=beam([u,1.6,2.992],up)
 close(lip.p[1],4.535)
 const reveal=beam([u,1.6,3.393],up)
 close(reveal.p[1],4.5995)
}
console.log('Yungu 3B entry',mesh.length,'near triangles,',windows,'glass rays,',deep,'to rear,',triangles,
 'CAD triangles,',walk.length,'unchanged street samples, all 5 upper storefronts retained')
