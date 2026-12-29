// Real mesh inspection at the Street 63 two-to-three lane transition.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {indexGuidance,nearby,junctionKey} from './dist/sg-net.js'
import {prepareRoad,roadStrip,edgeIndex} from './dist/sg-road.js'
import {widening,shoulderProfile} from './dist/sg-busway.js'
import {laneOffsets} from './dist/sg-aggregate.js'
import {model} from './dist/geo.js'
import {setCollector,materials} from './dist/render.js'
import {initPaint,mats} from './dist/paint.js'

indexGuidance(null,JSON.parse(gunzipSync(readFileSync('dist/sg/markings.bin'))))
initPaint(true)
prepareRoad()
const {hypot,abs,round}=Math
const {phase,widths}=laneOffsets(db.roads,db.joints,junctionKey)
const [a,b]=[93256,93257].map(i=>db.roads[i])
const [x,z]=b[5],list=new Map()
const close=(s,t,e=1e-6)=>assert(abs(s-t)<e,s+' vs '+t)
const periodic=(s,t)=>close(s-t,round(s-t))
const notZero=phase.filter(Boolean).length
for(const n of phase)assert(n>=0&&n<8)
assert(notZero>36000&&widths.size>4500)
for(const [id,{edge,lane,metres}] of widths){
 const w=db.roads[id],p=db.joints.get(junctionKey(w,0))
 assert(p.length===2&&p.includes(id))
 const prev=db.roads[p[0]===id?p[1]:p[0]]
 close(prev[1]*.05,edge);close(prev[1]*.1/prev[2],lane)
 assert(w[4]===prev[4]&&!prev.tunnel&&!w.tunnel&&metres>0&&metres<=18)
 periodic((phase[prev[8]]+prev[7])/8,phase[id]/8)
}
assert.equal(db.names[a[4]],'Jurong West Street 63')
assert.deepEqual([a[1],b[1],a[2],b[2]],[65,98,2,3])
assert.deepEqual(db.joints.get(junctionKey(b,0)),[93256,93257])
nearby(x,z,tile=>{
 for(const s of tile.r){
  if(s[0]===93256||s[0]===93257&&!s[8])list.set(s[0],{s,tile})
 }
})
const [p,q]=[list.get(93256),list.get(93257)]
const u=p.s[3]+q.s[3],v=p.s[4]+q.s[4],mag=hypot(u,v)
for(const d of [-1,1]){
 const s=p.s,profile=shoulderProfile(s,d)
 let previous=0
 for(let i=0;i<=240;i++){
  const extent=d*widening(profile,s[5]-24+i*.1)
  assert(extent>=0&&extent<=1.6501)
  if(i)assert(abs(extent-previous)<.0181)
  previous=extent
 }
 close(previous,1.65)
 close(widening(shoulderProfile(q.s,d),0),0)
}
const size=m=>m.c?.width+'x'+m.c?.height
function cross({s,tile}){
 const output=new Map()
 const trunks=[]
 const world=model(()=>roadStrip(s,true,[],(x,z)=>trunks.push([x,z]),edgeIndex(tile)))
 const original=s[0]===93256?[[-13127.520444258378,1384.8593861466552],[-13127.86108058823,1372.8442137845632]]:
  [[-13165.663646625691,1386.2657308155628]]
 assert.equal(trunks.length,original.length)
 for(let i=0;i<trunks.length;i++){
  const [x,z]=trunks[i]
  close(x,original[i][0]);close(z,original[i][1])
  const a=(x-s[1])*s[3]+(z-s[2])*s[4],r=(z-s[2])*s[3]-(x-s[1])*s[4]
  const add=widening(shoulderProfile(s,Math.sign(r)),a)
  assert(abs(r-add)-db.roads[s[0]][1]*.05>1.8)
 }
 for(const [tex,arr] of world){
  const m=materials[tex]
  const type=m.wet?'asphalt':tex===mats.pave?'walk':!tex?'paint':size(m)==='64x256'?'drain':size(m)==='128x16'?'kerb':''
  if(!type)continue
  const points=[]
  for(let i=0;i<arr.length;i+=8){
   const [X,y,Z,U,V,R,G,B]=arr.slice(i,i+8)
   if(abs(((X-x)*u+(Z-z)*v)/mag)>.0001)continue
   const lateral=(-(X-x)*v+(Z-z)*u)/mag
   if(type==='paint'&&abs(y-.055)>.005)continue
   if(type==='paint')assert(R>.95&&G>.74&&G<.8&&B<.25)
   if(type==='asphalt'&&abs(abs(lateral)-4.9)>.005)continue
   if(!points.some(t=>abs(t.lateral-lateral)<.0001&&(type==='asphalt'||abs(t.y-y)<.0001))){
    points.push({X,y,Z,U,V,lateral})
   }
  }
  if(points.length)output.set(type,points)
 }
 return output
}
setCollector(batch=>batch)
const left=cross(p),right=cross(q)
setCollector(null)
for(const name of ['asphalt','paint','walk','drain','kerb']){
 const n=name==='asphalt'?2:4,incoming=left.get(name),outgoing=right.get(name)
 assert.equal(incoming.length,n,name)
 assert.equal(outgoing.length,n,name)
 for(const a of incoming){
  const b=outgoing.find(p=>hypot(p.X-a.X,p.y-a.y,p.Z-a.Z)<.0011)
  assert(b,name+' mismatch')
  close(a.X,b.X);close(a.Z,b.Z)
  if(name!=='asphalt')close(a.y,b.y)
  if(name!=='paint'){periodic(a.U,b.U);periodic(a.V,b.V)}
 }
}
console.log('Street 63 – 18 section vertices per side, 482 width probes, 8 m offsets',notZero,'new widths',widths.size)
