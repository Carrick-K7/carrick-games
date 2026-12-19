// Geometry test in local metres. No renderer or timers. Optionally write a per-stop audit.
import {roadLabel} from './dist/streets.js'
import {writeFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {prepareNetwork,pose,routes,platforms}=await import('./dist/network.js')
const {assignments}=await import('./dist/bus-fleet.js')
const {road,nearRoad}=await import('./dist/city.js')
const {sin:S,cos:C,atan2,abs,min,max,hypot,round}=Math
prepareNetwork()
const checks=[],off=[],stops=[],bad=[],warn=[],point=(p)=>p.map(x=>Math.round(x*1000)/1000)
let n=0,miles=0,fail=0,dc=0,badDoors=0,turns=0
for(const r of routes){
 let kinks=[]
 for(let i=0;i<r.length;i++){
  const [x,z,h]=pose(r,i),[,,a]=pose(r,i+3)
  if(abs(atan2(S(a-h),C(a-h)))>.36&&(!kinks.length||i-kinks.at(-1)[0]>14))kinks.push([i,round(x),round(z)])
 }
 if(kinks.length){turns+=kinks.length;warn.push([r.no,r.rev,kinks])}
 miles+=r.length
 for(const m of assignments[r.no]){
  let errors=0,miss=0,opposite=0,first=-100
  for(const s of r.stops){
   let [x,z,h]=pose(r,s.at),p=s.platform,dx=p.x-x,dz=p.z-z
   const yaw=atan2(S(h-p.h),C(h-p.h)),dev=abs(yaw)*180/Math.PI
   const side=dx*C(p.h)+dz*S(p.h),lon=dx*S(p.h)-dz*C(p.h)
   const tire=side-m.track/2-m.rubber/2,gap=side-m.W
   const door=m.doors.flatMap(q=>[q.z-q.width/2,q.z+q.width/2]).map(d=>{
    const x1=x-d*S(h)+m.W*C(h),z1=z+d*C(h)+m.W*S(h)
    const fore=abs((x1-p.x)*S(p.h)-(z1-p.z)*C(p.h)),out=(p.x-x1)*C(p.h)+(p.z-z1)*S(p.h)
    dc++
    if(fore>8.8||out<.12||out>.5)badDoors++
    return out
   })
   const q=nearRoad(x,z,h),sane=(!q.way.o||C(h-q.a)>.8)
   if(!sane)opposite++
   let item={line:r.no,rev:r.rev,code:m.code,name:s.name,x,z,tag:s.tag,road:roadLabel(q.way,x),way:q.way.id,width:q.way.w*2,lanes:q.way.l,tyre:tire,body:gap,yaw:dev,long:lon,doors:point(door),sideOK:sane}
   stops.push(item)
   if(!sane||dev>1||abs(lon)>.4||tire<.12||tire>.6||gap<.12||gap>.5||!road(x,z,.6))bad.push(item)
  }
  for(let d=0;d<=r.length;d++){
   let [x,z,h]=pose(r,d),misses=0
   if(!road(x,z,.6))miss++
   for(let axle of [m.front,m.rear])for(let side of [-m.track/2,m.track/2]){
    let u=x-axle*S(h)+side*C(h),v=z+axle*C(h)+side*S(h)
    if(!road(u,v,0))misses++
    n++
   }
   if(misses>0){
    fail+=misses;errors++
    if(d-first>15){off.push([r.no,r.rev,m.code,d,round(x),round(z),nearRoad(x,z).way.id]);first=d}
   }
  }
  checks.push({line:r.no,rev:r.rev,code:m.code,miss,errors,opposite})
 }
}
const range=k=>point([min(...stops.map(o=>o[k])),max(...stops.map(o=>o[k]))])
const result={lines:routes.length/2,directions:routes.length,platforms:platforms.length,distance:round(miles),cases:checks.length,berths:stops.length,tyre:range('tyre'),body:range('body'),yaw:range('yaw'),along:range('long'),badStops:bad.length,doorEdges:dc,badDoors,reverse:checks.reduce((a,b)=>a+b.opposite,0),center:checks.reduce((a,b)=>a+b.miss,0),wheels:n,out:fail,tightCurves:turns}
console.log(result)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({result,checks,off,bad,warn,stops}))
if(fail||bad.length||badDoors||result.center||routes.length!==32||checks.length!==68||stops.length!==636)process.exitCode=1
