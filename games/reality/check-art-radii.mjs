// Compare real CAD tessellation against analytic profiles. Checks run
// without CAD or a graphics driver, including on the release worker.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {mailFittings} from './dist/sg-cassette.js'
const get=n=>readFileSync(new URL('./qa/production/'+n,import.meta.url))
const sum=n=>createHash('sha256').update(get(n)).digest('hex')
const {schema,unit,samples}=JSON.parse(get('edge-radii.json'))
const baked=JSON.parse(gunzipSync(get('edge-radii.json.gz')))
assert.deepEqual([schema,unit,baked.tool],[1,'mm','0.15.0'])
assert.equal(baked.profile,sum('edge-radii.json'))
assert.equal(baked.source,sum('edge-radii.py'))
assert.deepEqual(samples.map(t=>t.material),['steel','aluminium','polymer','concrete','wood'])
assert.equal(new Set(samples.map(t=>t.stock)).size,5)
assert.equal(new Set(samples.map(t=>t.radius)).size,5)
assert.equal(baked.samples.length,5)
const {abs,atan2,hypot,PI,max}=Math
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
const dot=(p,q)=>p.reduce((s,v,k)=>s+v*q[k],0)
const sub=(p,q)=>p.map((v,k)=>v-q[k])
let curves=0,sag=0,tris=0,worst=0
for(const [i,{material,gauge:t,radius:r,chamfer:c,min,max:limit}] of samples.entries()){
 const {um,triangles,bounds,volume,material:key}=baked.samples[i]
 assert.equal(key,material)
 assert(min>0&&min<=r&&r<=limit&&limit<t/2&&c>0&&c<t/2)
 assert.deepEqual(bounds,[96,72,t])
 const [w,h]=bounds
 const exact=w*(h*t-(1-PI/4)*r*r-c*c/2)
 assert(abs(volume-exact)<1e-5)
 const p=um.map(u=>{
  assert.equal(u.length,3)
  return u.map((d,k)=>{
   assert(Number.isSafeInteger(d)&&d>=0&&d<=1000*bounds[k])
   return d/1000
  })
 })
 assert.equal(new Set(um.map(a=>a.join())).size,um.length)
 const edges=new Set(),used=new Set()
 let v=0
 for(const tri of triangles){
  assert.equal(tri.length,3)
  for(let k=0;k<3;k++){
   const a=tri[k],b=tri[(k+1)%3],edge=a+'/'+b
   assert(Number.isSafeInteger(a)&&a>=0&&a<p.length)
   assert(!edges.has(edge))
   edges.add(edge);used.add(a)
  }
  const [a,b,c]=tri.map(k=>p[k])
  assert(hypot(...cross(sub(b,a),sub(c,a)))>1e-6)
  v+=dot(a,cross(b,c))/6
 }
 for(const e of edges)assert(edges.has(e.split('/').reverse().join('/')))
 assert.equal(used.size,p.length)
 assert.equal(p.length-edges.size/2+triangles.length,2)
 const relative=abs(v-exact)/exact
 worst=max(worst,relative)
 assert(relative<.00002)
 tris+=triangles.length
 for(const x of [0,w]){
  const end=p.filter(q=>q[0]===x)
  for(const [y,z] of [[h-c,t],[h,t-c],[0,t-r],[r,t],[0,0],[h,0]]){
   assert(end.some(q=>hypot(q[1]-y,q[2]-z)<1e-6))
  }
  const arc=end.filter(([,y,z])=>y<=r&&z>=t-r-1e-6).sort((a,b)=>a[1]-b[1])
  assert(arc.length>=24)
  let last=0
  for(const [j,[,y,z]] of arc.entries()){
   const a=atan2(z-t+r,r-y)
   assert(abs(hypot(z-t+r,r-y)-r)<=.00072)
   if(j){
    assert(a>last&&a-last<.07)
    sag=max(sag,r*(1-Math.cos((a-last)/2)))
   }
   last=a
  }
  assert(abs(last-PI/2)<1e-8)
  curves++
 }
}
assert(sag<.007)
// Compare the nominal values with actual production geometry. The
// label has a 2 mm inner return and a 1.2 mm front bevel, not a 2 mm
// outer corner. Read the packed positions rather than testing comments.
const hardware=JSON.parse(get('hardware.json'))
assert.deepEqual([hardware.channel.radius,hardware.channel.wall,hardware.tube.bevel],
 [samples[0].radius,samples[0].gauge,samples[0].chamfer])
const b=Buffer.from(mailFittings.frame,'base64')
const points=Array.from({length:b.readUInt16LE(0)},(_,i)=>[0,1,2].map(k=>b.readInt16LE(2+i*6+k*2)/100))
const {radius:r,chamfer:bevel,gauge:g}=samples[1]
const near=(x,y,z)=>points.some(p=>hypot(p[0]+82-x,p[1]+32-y,p[2]-z)<.011)
for(const a of [-1,1])for(const d of [-1,1]){
 assert(near(a*46,d*(11.5-r),0))
 assert(near(a*(46-r),d*11.5,0))
 assert(near(a*51,d*12.5,g-bevel))
 assert(near(a*(51-bevel),d*12.5,g))
}
console.log('Edge coupons',samples.length,'end profiles',curves,'triangles',tris,
 'max chord error (µm)',(sag*1000).toFixed(3),'volume error (%)',(worst*100).toFixed(5))
