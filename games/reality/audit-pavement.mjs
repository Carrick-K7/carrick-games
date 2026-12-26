// Independent straight-link runs on the game's actual road mesh. These
// measure traversable length, separately from turns and route continuity.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {indexData,tiles,inBlock} from './dist/sg-net.js'
import {access,when,proof} from './qa/pavement-survey.mjs'
import {createHash} from 'node:crypto'
import {personalCar} from './dist/sg-cars.js'
import {areaIndex} from './dist/sg-areas.js'
import {clipAreas} from './qa/area-clip.mjs'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {drive}=await import('./dist/sg-service.js')
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),masks,raw('streets'),raw('volumes'))
const districts=areaIndex(raw('areas')),split=clipAreas(districts)
const spec=personalCar(process.argv[3]||'e200')
assert(spec)
const areas=Object.fromEntries([...districts.areas.map(d=>d.code),'outside'].map(k=>[k,{length:0,checked:0,clear:0}]))
const issues=[],paths=new Set()
const files=Object.fromEntries(proof.map(f=>[f,createHash('sha256').update(readFileSync('dist/'+f)).digest('hex')]))
const seen=new Map()
const original=process.argv.includes('--original')
let through=0,local=0
const holds=[]
let sections=0,directions=0,metres=0,frames=0,peakGap=0
for(const tile of tiles.values())for(const s of tile.r){
 const [id,x,z,u,v,len,lo,hi,start]=s,w=db.roads[id]
 if(original&&(id>=143584||w[0]>5||w[3]&16))continue
 if(!seen.has(id))seen.set(id,original?{sides:w[3]&1?[1]:[1,-1],publicWay:true}:access(w))
 const {sides,publicWay}=seen.get(id)
 if(!sides.length)continue
 if(publicWay)through+=len
 else local+=len
 paths.add(id)
 sections++;metres+=len
 const margin=w[1]*.05-spec.W
 const offset=w[2]<2?0:Math.max(0,Math.min(margin-.1,w[1]*.05*(1-1/w[2])))
 let passed=true
 for(const sign of sides){
  directions++
  const from=sign>0?0:len
  const q={spec:spec.id,x:x+u*from+v*sign*offset,z:z+v*from-u*sign*offset,
   v:30/3.6,h:Math.atan2(u*sign,-v*sign),elev:(sign>0?lo:hi)+.073,travel:0,steer:0,door:0}
  function problem(type){
   passed=false
   issues.push({id,start,sign,type,way:db.names[w[4]],at:q.travel,x:q.x,z:q.z,y:q.elev-.073,lo,hi,len})
  }
  if(margin<0){problem('width');continue}
  // Start each independent ribbon at 30 km/h. A small steady pedal input
  // keeps the engine active. Solve the final timestep to end on the seam.
  let wait=0
  while(len-q.travel>.00001){
   const throttle=.08,acc=throttle*spec.acceleration*(1-(q.v/spec.max)**2)
   const delta=Math.min(.1,2*(len-q.travel)/(q.v+Math.sqrt(q.v*q.v+4*acc*(len-q.travel))))
   const before=q.travel
   const hold=drive(q,delta,throttle,0,false)
   frames++
   // A marked reader and a real queue require the stop-and-wait input.
   // Count the full segment only after the player car actually reaches it.
   if((hold==='gate'||hold==='queue')&&q.garage&&q.v===0&&wait<12){
    if(!wait)holds.push({id,start,sign,site:q.garage.id,delay:0,queue:false,gate:false})
    wait+=delta
    holds.at(-1)[hold]=true
    holds.at(-1).delay=+wait.toFixed(2)
    continue
   }
   if(q.travel<=before){problem('blocked');break}
   const expected=lo+(hi-lo)*(from+sign*q.travel)/len
   const gap=Math.abs(expected+.073-q.elev)
   peakGap=Math.max(gap,peakGap)
   if(gap>.05){problem('level');break}
   if(inBlock(q.x,q.z,expected)){problem('solid');break}
  }
 }
 split(x,z,x+u*len,z+v*len,(d,l)=>{
  const a=areas[d?.code||'outside']
  a.length+=l
  if(passed){a.clear+=l;a.checked+=l}
 })
}
const summary={model:spec.id,holds,original,when,through,local,paths:paths.size,sections,directions,metres,frames,peakGap,failures:issues.length}
console.log(summary)
console.log('first issues',issues.slice(0,2))
if(original){
 assert.equal(paths.size,76099)
 assert(Math.abs(metres-4613718.8)<.1)
}else{
 assert(paths.size>140000&&directions>600000&&frames>12000000)
 assert(through+local>8100000)
}
if(process.argv[2]&&process.argv[2]!=='--check')writeFileSync(process.argv[2],JSON.stringify({summary,areas,issues,files},null,1)+'\n')
if(issues.length)process.exitCode=2
