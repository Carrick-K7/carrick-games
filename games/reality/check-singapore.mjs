import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,busTrip,marks,inBlock,nearRoad,parking,point,distTo} from './dist/sg-net.js'
import {prepareFlow,stepTraffic,signalPhase} from './dist/sg-flow.js'
import {timetable,dayMS} from './dist/sg-dispatch.js'
import {stations} from './dist/sg-stations.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {prepareExits,exitTile}=await import('./dist/sg-exits.js')
const {edgeIndex}=await import('./dist/sg-road.js')
const {model}=await import('./dist/geo.js')
const {tiles}=await import('./dist/sg-net.js')
const {busPose}=await import('./dist/sg-service.js')
const {passing,serviceFleet}=await import('./dist/sg-traffic.js')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),[],load('streets'),load('volumes'))
db.links=load('links')
assert.equal(stations.length,83)
const {setCollector}=await import('./dist/render.js')
setCollector(b=>b.clear())
const exits=prepareExits()
for(let o of tiles.values())if(o.exitSigns?.length){
 o.labels=[];model(()=>exitTile(o,edgeIndex(o)))
}
const installed=exits.filter(x=>x.installed)
console.log('exit signs',exits.length,installed.length)
assert(installed.length>40)
let sample=installed.find(x=>x.code==='ECP'&&x.ref==='2A')||installed[0]
console.log('board',sample.code,sample.ref,sample.distance,[sample.x-sample.u*29,sample.elev+2.76,sample.z-sample.v*29,sample.h,-.081,0,.87,.55].join(','))
const b=busTrip(db.lines.find(l=>l[0]==='123'&&!l[1]))
console.log('Hub',b.hub,b.list[40].d,b.list[40].bay)
let last=null,peak=0,leaps=[],off=0
for(let t=b.hub[0]-16;t<=b.hub[1]+16;t+=.5){
 const q=busPose(b,t)
 if(last){
  const rise=Math.abs(q.elev-last.elev)
  peak=Math.max(peak,rise)
  if(rise>.15)leaps.push([Math.round(t),q.x.toFixed(1),q.z.toFixed(1),rise.toFixed(2)])
 }
 last=q
 const r=nearRoad(q.x,q.z,1,false,q.elev-.072)
 if(r.d>r.w[1]*.05+1.45)off++
}
console.log('peak B1 vertical step',peak,'jumps',leaps.slice(0,8),'off',off)
assert(busPose(b,b.list[40].d).elev<-7)
assert(distTo(b.list[40],b.list[40].bay)<4)
const sections=JSON.parse(readFileSync('sg-bays-audit.json','utf8'))
// A service road can be closer to the vehicle than the centre of its
// actual three-lane carriageway. Test the union of served road surfaces.
function outside(x,z,ids){
 let best=Infinity
 for(const id of ids){
  const w=db.roads[id],v=w[5]
  for(let j=2;j<v.length;j+=2){
   const a=v[j-2],b=v[j-1],u=v[j]-a,d=v[j+1]-b
   const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*d)/(u*u+d*d||1)))
   best=Math.min(best,Math.hypot(x-a-t*u,z-b-t*d)-w[1]*.05)
  }
 }
 return best
}
let samples=0,bad=0,worst=0,interior=0
for(const e of sections){
 assert(e.wayIds.every(i=>db.roads[i]))
 if(e.action==='retain')continue
 const a=db.links[e.key]
 let max=0
 let skip=0,limit=Infinity,progress=0
 if(e.action==='terminal'){
  const l=a.reduce((v,x,i)=>i<2||i%2?v:v+Math.hypot(x-a[i-2],a[i+1]-a[i-1])*.1,0)
  if(e.first)limit=e.span-.5
  else skip=l-e.span+.5
 }
 for(let i=2;i<a.length;i+=2){
  const x=.1*a[i-2],z=.1*a[i-1],dx=.1*a[i]-x,dz=.1*a[i+1]-z,l=Math.hypot(dx,dz)
  for(let q=0;q<l;q+=2){
   if(progress+q<skip||progress+q>limit)continue
   const gap=outside(x+dx*q/l,z+dz*q/l,e.wayIds)
   if(q%8===0&&e.action==='terminal'&&inBlock(x+dx*q/l,z+dz*q/l,.08))interior++
   samples++
   max=Math.max(max,gap);if(gap>.45)bad++
  }
  progress+=l
 }
 if(max>.45)console.log('gap',e.key,max)
 worst=Math.max(worst,max)
}
console.log('overlap',interior,'path samples',samples,'over 45cm beyond aligned roads',bad,worst)
const sat=Date.UTC(2026,11,19),mon=sat+2*dayMS
assert(passing(timetable('925A',0),sat+421*60000,0).exact)
assert(!passing(timetable('925A',0),sat+422*60000,0))
assert(!passing(timetable('925A',0),sat+dayMS+421*60000,0))
assert(passing(timetable('646',0),mon+443*60000,0).exact)
assert(!passing(timetable('646',0),mon+442*60000,0))
assert(passing(timetable('646',1),Date.UTC(2026,11,31,13,15),0).exact)
assert(!passing(timetable('646',1),Date.UTC(2026,11,31,18,15),0))
let total=0,ways=0,moving=0,braking=0,coaches=0,dist=0
for(let slug of ['bay','ntu','boonlay','nus','orchard','tampines']){
 const mark=marks.find(t=>t.slug===slug)
 const c={...parking(mark.x,mark.z),v:0}
 prepareFlow()
 let prior=new Map(),n=0
 for(let j=0;j<=240;j++){
  const t=j/5
  const buses=serviceFleet(c,t,null,mon+8*3600000+1000*t)
  const list=stepTraffic(c,t,buses)
  coaches=Math.max(coaches,buses.length)
  n=Math.max(n,list.length)
  for(const a of list){
   const p=prior.get(a.id)
   assert(Number.isFinite(a.x+a.z+a.h+a.elev+a.v+a.d))
   if(p){
    if(a.w!==p.w)ways++
    if(a.d>p.d)moving++
    if(a.brake)braking++
    assert(a.d>=p.d)
    const step=distTo(p,a);dist=Math.max(dist,step)
    assert(step<6)
   }
   prior.set(a.id,{x:a.x,z:a.z,d:a.d,w:a.w})
   total++
  }
 }
 console.log(slug,n)
}
console.log({total,ways,moving,braking,coaches,dist})
assert(!leaps.length&&off<=2)
assert.equal(bad,0);assert.equal(interior,0)
assert(moving>10000&&ways>120&&braking>25&&coaches>0)

