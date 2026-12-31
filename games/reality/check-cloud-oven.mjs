// Inspect the delivered storefront, including the host's glazing and
// uprights. A ray into just the prop mesh would miss a closed podium.
import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {setCollector,materials,LIT}=await import('./dist/render.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {makeCity,hits,footLevel}=await import('./dist/city.js')
const {retail}=await import('./dist/retail.js')
const {finalize}=await import('./dist/geo.js')
const {pastries}=await import('./dist/cloud-pastries.js')
const {kitchen:m}=await import('./dist/cloud-oven-art.js')
const {probe}=await import('./qa/visual/rays.mjs')
const {abs,min,max,hypot}=Math
function close(x,y,eps=.00001){assert(Number.isFinite(x)&&abs(x-y)<eps,x+' vs '+y)}
const expected={
 crescent:[946,1888,.155,.0607],country:[834,1664,.2204,.0658],
 melon:[794,1584,.1012,.0625],twist:[594,1184,.153,.056]
}
const colours=new Set()
let faces=0
assert.deepEqual(Object.keys(pastries),Object.keys(expected))
for(const [kind,value] of Object.entries(pastries)){
 const b=Buffer.from(value,'base64'),count=b.readUInt16LE()
 const [n,f,w,h]=expected[kind]
 assert.equal(count,n)
 assert.equal(b.length,2+7*(n+f))
 const p=Array.from({length:n},(_,i)=>[0,2,4].map(k=>b.readInt16LE(2+7*i+k)*.0001))
 const xs=p.map(v=>v[0]),ys=p.map(v=>v[1])
 close(max(...xs)-min(...xs),w)
 close(min(...ys),0)
 close(max(...ys),h)
 const edges=new Set()
 const sub=(a,b)=>a.map((v,i)=>v-b[i])
 for(let j=2+7*n;j<b.length;j+=7){
  const ids=[0,2,4].map(k=>b.readUInt16LE(j+k))
  assert(ids.every(k=>k<n)&&new Set(ids).size===3)
  const [a,c,d]=ids.map(i=>p[i])
  const u=sub(c,a),v=sub(d,a)
  const normal=u.map((_,i)=>u[(i+1)%3]*v[(i+2)%3]-u[(i+2)%3]*v[(i+1)%3])
  assert(hypot(...normal)>1e-9)
  for(let k=0;k<3;k++)edges.add(ids[k]*n+ids[(k+1)%3])
  colours.add(b[j+6])
  faces++
 }
 assert.equal(edges.size,3*f)
 for(const e of edges)assert(edges.has((e%n)*n+Math.floor(e/n)))
 assert.equal(n-edges.size/2+f,2)
}
assert.equal(faces,6320)
assert.deepEqual([...colours].sort(),[0,1,2,3,4,5,6])
const q=retail.find(o=>o.slug==='cloud-bread')
assert.deepEqual([q.id,q.j,q.y,q.w,q.floor],[717440131,0,7.56,11,'2F'])
assert(q.address.endsWith('B203'))
const {x,z,y,a}=q,c=Math.cos(a),s=Math.sin(a)
close(x,-127.64237114552989)
close(z,-3612.4869625074684)
const local=(v,i)=>{
 const dx=v[i]-x,dz=v[i+2]-z
 return [dx*c+dz*s,v[i+1]-y,-dx*s+dz*c]
}
const mesh=[]
setCollector(batch=>{
 for(const [tex,v]of batch)for(let j=0;j<v.length;j+=24){
  if(max(v[j+1],v[j+9],v[j+17])<y||min(v[j+1],v[j+9],v[j+17])>y+5.4)continue
  if(min(v[j],v[j+8],v[j+16])>x+5.6||max(v[j],v[j+8],v[j+16])<x-5.6)continue
  if(min(v[j+2],v[j+10],v[j+18])>z+1||max(v[j+2],v[j+10],v[j+18])<z-4.1)continue
  const a=local(v,j),b=local(v,j+8),d=local(v,j+16)
  const lo=a.map((t,i)=>min(t,b[i],d[i])),hi=a.map((t,i)=>max(t,b[i],d[i]))
  mesh.push({a,b,c:d,tex,lo,hi})
 }
 batch.clear()
})
initPaint();nightWindows();makeCity()
const city=finalize()
setCollector(null)
close(q.spot.x,-127.68876454922358)
close(q.spot.z,-3604.787102271588)
close(q.spot.elev,7.56)
for(const t of ['oak','rear','floor','glass','brass','labels','quartz']){
 const id=m[t],map=materials[id]
 assert(map&&map.night&&materials[map.night].flags===map.flags)
 assert(mesh.some(row=>row.tex===id))
}
assert.equal(mesh.filter(r=>r.tex===m.labels).length,32)
assert.equal(mesh.filter(r=>r.tex===m.liner).length,32)
const hiMesh=mesh.filter(r=>r.hi[1]>1.58)
const ground=mesh.filter(r=>r.lo[1]<.32)
function at(set,o,d){
 const rows=set.filter(t=>o.every((n,k)=>d[k]!==0||n>=t.lo[k]-1e-9&&n<=t.hi[k]+1e-9))
 const obj=probe(rows,o,d)
 assert(obj,JSON.stringify({o,d}))
 return obj
}
const forward=[0,0,-1],down=[0,-1,0]
// The top return goes from the back of the original 380 mm sign to
// the tower glass. Neither the old extruded pillars nor the transom
// may invade that closure. Check both sides of the splice independently.
assert.equal(q.depth,1.24)
for(let i=0;i<=32;i++){
 const u=-5.38+i*10.76/32
 for(const d of [-.16,-.684,-1.236]){
  const lid=at(hiMesh,[u,4.02,d],down)
  close(lid.p[1],3.88)
 }
}
for(const axis of [-4.583405416458877,.7461357654700671]){
 // Check the axis and both margins 2 mm above and below each joint.
 for(const offset of [-.165,0,.165])for(const height of [3.89,4.53,4.738,4.742,4.933,4.937,5.23]){
  const rib=at(hiMesh,[axis+offset,height,.64],forward)
  close(rib.p[2],.48-q.depth)
 }
}
console.log('Sign returns, 99 contact rays and 42 across the mullion splices')
for(let j=0;j<41;j++){
 const u=-.79+j*1.58/40
 for(let k=0;k<12;k++){
  const h=1.67+k*.046
  // Both sides of the central mullion, outside the payment terminal.
  const front=at(hiMesh,[u,h,.7],forward)
  if(abs(u)>.04)assert.equal(front.tex,m.glass)
  const obj=at(hiMesh,[u,h,-.024],forward)
  assert(obj.p[2]<-2.08,'untrimmed building face at '+obj.p)
 }
 for(let k=0;k<9;k++){
  const hit=at(ground,[u,.312,-.042-k*.226],down)
  close(hit.p[1],.209)
  assert.equal(hit.tex,m.floor)
 }
}
const emblem=at(hiMesh,[0,2.001,-.03],forward)
assert.equal(emblem.tex,m.emblem)
close(emblem.p[2],-3.645)
for(let i=0;i<31;i++){
 const x=-5.311+10.622*i/30
 const obj=at(hiMesh,[x,2.548,-1.29],forward)
 assert(obj.p[2]<-2.08)
}
// Trace separately through all 60 baked meshes to their supporting liner.
const trays=mesh.filter(t=>t.hi[1]>.799&&t.lo[1]<1.31)
let count=0,clearance=Infinity
for(const [i,centre]of [-4.274,-2.266,2.266,4.274].entries())for(let row=0;row<2;row++)for(let j=0;j<2;j++){
 const n=[4,3,5,3][(i*3+j+row*2)%4],y=row?1.157:.8345,z=row?-.849:-.392
 const mid=centre+(j-.5)*.895
 for(let k=0;k<n;k++){
  const X=mid+.744/n*(k-(n-1)*.5)
  const top=at(trays,[X,y+.104,z],down)
  const base=at(trays,[X,y-.04,z],[0,1,0])
  assert.equal(top.tex,LIT)
  assert(top.p[1]>y+.027&&top.p[1]<y+.079,JSON.stringify(top))
  assert(base.p[1]<=y-.0169)
  const liner=at(trays.filter(t=>t.tex===m.liner),[X,y+.04,z],down)
  close(liner.p[1],y+.001)
  clearance=min(clearance,(row?1.3435:1.078)-top.p[1])
  count++
 }
}
assert.equal(count,60)
assert(clearance>.10)
for(let j=0;j<=50;j++)for(const d of [.498,.82,1.584,3.622,7.7]){
 const x=q.x+(j*.2-5)*c-d*s,z=q.z+(j*.2-5)*s+d*c
 close(footLevel(x,z,y),7.56)
 assert(!hits(x,z,.37,y+.59))
}
for(let j=0;j<25;j++){
 const d=-2.177
 assert(hits(x+(j*.4-4.8)*c-d*s,z+(j*.4-4.8)*s+d*c,.37,y+.59))
}
// Load-bearing slabs between the ground and the display. Check actual
// submitted city cells against the survey, then use independent rays to
// check conservative coverage at and between box corners. Any camera
// above, at a stair gap, or missing a required cell must retain detail.
const {decks}=await import('./dist/cloud-district.js')
const {deckCover}=await import('./dist/cloud-bakehouse.js')
const sheltered=deckCover(q),street=[-151.8,1.635,-3481.92]
assert(sheltered(street,city))
assert(!sheltered(street,[]))
assert(!sheltered([x,y+1.635,z+1.584],city))
assert(!sheltered([-330,1.7,-3535],city))
const panels=decks.map(([l,t,r,b],cell)=>({l,t,r,b,height:y-1.21,cell})).sort((a,b)=>a.t-b.t)
const cells=panels.map(p=>p.cell),survey=deckCover(q,panels)
assert(survey(street,cells))
for(const i of [0,2,14])assert(!survey(street,cells.filter(k=>i!==k)))
const broken=panels.map(p=>p.cell===2?{...p,t:p.t+.001}:p)
assert(!deckCover(q,broken)(street,cells))
let taken=0,retained=0,rays=0
for(let i=-350;i<=50;i+=5)for(let j=-3735;j<=-3450;j+=5)for(const h of [.52,1.635,2.81,4.5,5.3,8.9]){
 const camera=[i,h,j]
 const hidden=sheltered(camera,city)
 assert.equal(hidden,survey(camera,cells))
 if(!hidden){retained++;continue}
 assert(h<6.35)
 taken++
 for(const u of [-6,0,6])for(const v of [0,2,4])for(const d of [-5,-2,1]){
  const ratio=(6.35-h)/(y+v-h)
  const hitX=i+(x+u-i)*ratio,hitZ=j+(z+d-j)*ratio
  assert(decks.some(([l,t,r,b])=>l<=hitX&&hitX<=r&&t<=hitZ&&hitZ<=b))
  rays++
 }
}
assert(taken>500&&retained>10000)
console.log('Solid terrace',taken,'screened,',retained,'retained,',rays,'independent rays')
console.log('3B B203',faces,'triangles, 16 dishes,',count,'loaves, vertical clearance',clearance,
 '492 door, 369 floor, 31 return and 280 promenade/building probes')
