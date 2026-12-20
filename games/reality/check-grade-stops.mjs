// A route projected onto the nearest road in plan can stop one storey
// away from the shelter. Check the doors against the actual boarding
// area and sweep both approaches in the game scene.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,busTrip,distTo,nearRoad,worldStop} from './dist/sg-net.js'
import {kerb,atKerb,platformAt,stopObstacle} from './dist/sg-kerbs.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {busPose,aligned}=await import('./dist/sg-service.js')
const {readSingapore}=await import('./dist/sg-journey.js')
const {coachClearance}=await import('./qa/coach-clearance.mjs')
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),masks,raw('streets'),raw('volumes'))
db.links=raw('links')
const points=[
 ['95109',53236,12],['95029',40403,12],['95159',13071,10],
 ['43069',17220,8],['43061',92237,10],['43159',32984,1],
 ['58549',54921,8],['58541',109539,9],['48111',130608,3],['48131',137744,4]
]
const sweep=coachClearance(),bays=[]
let calls=0,walking=0
for(const [id,way,n] of points){
 const stop=kerb(id),below=['95109','95029','48111','48131'].includes(id)
 const y=below?-6.45:0
 assert.equal(stop.level,y)
 assert.equal(atKerb(stop.wait),stop)
 assert(!atKerb({...stop.wait,y:stop.wait.y+6.45}))
 const lines=db.lines.filter(l=>l[3].includes(id))
 assert.equal(lines.length,n,id)
 const runs=new Set()
 for(const l of lines){
  const b=busTrip(l),s=b.list.find(q=>q.id===id),c=busPose(b,s.d)
  const r=nearRoad(c.x,c.z,1,false,y)
  assert.equal(r.w[8],way,l[0]+' near '+id)
  assert.equal(distTo(worldStop(id),s),0)
  assert.equal(s.platform,stop.wait)
  assert(aligned(c,s)&&!aligned({...c,elev:c.elev+6.45},s))
  assert(Math.abs(c.elev-.072-y)<.025)
  for(const [d,key] of [[4.95,'front'],[-.14,'exit']]){
   const door={x:c.x-1.29*Math.cos(c.h)+d*Math.sin(c.h),z:c.z-1.29*Math.sin(c.h)-d*Math.cos(c.h)}
   const landing=stop[key]
   assert(distTo(door,landing)<2.1)
   for(let i=0;i<=50;i++){
    const x=landing.x+(stop.wait.x-landing.x)*i/50,z=landing.z+(stop.wait.z-landing.z)*i/50
    assert(Math.abs(platformAt(x,z,y)-y-.15)<.02&&!stopObstacle(x,z,y),id)
    walking++
   }
  }
  // Sample each distinct alignment, including short workings and
  // departures at a terminus where the preceding leg does not exist.
  const from=Math.max(s.d-35,0),end=Math.min(s.d+35,b.total)
  const key=[from,s.d-12,s.d,s.d+12,end].map(d=>{
   const p=busPose(b,d)
   return [p.x,p.z,p.h].map(v=>v.toFixed(2)).join()
  }).join('/')
  if(!runs.has(key)){
   runs.add(key)
   for(let d=from;d<=end+.001;d+=.25)sweep.sample({...busPose(b,d),travel:d-s.d},id+' '+l[0]+'/'+l[1])
  }
  calls++
 }
 bays.push({id,way,level:y,calls:n,approaches:runs.size})
}
const geometry=sweep.measure()
console.log('Grade-separated stops',calls,walking,geometry.samples,geometry.triangles,geometry.checked,geometry.contacts.length)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({bays,calls,walking,geometry},null,1)+'\n')
assert.deepEqual(geometry.contacts,[])
assert(geometry.samples>=2810&&geometry.triangles>1000000)

// Revision 28 knew T1's corrected exit, but did not have signed tunnel
// grades, the Airport Road and Mandai changes, or the shorter arrivals.
// Reproject only between the same two calls. Never consume the next one.
const migration=[
 ['5',0,'10009'],['5',1,'10009'],['43e',0,'71029'],['90',0,'71179'],
 ['161',0,'46009'],['24',0,'95109'],['24',0,'95029'],['24',0,'95159'],
 ['138',0,'48111'],['138',0,'48131'],['177',0,'43268']
]
const oldLinks={...db.links}
for(const [no,dir,id] of migration){
 const route=db.lines.find(l=>l[0]===no&&l[1]===dir)
 const prior=busTrip(route,oldLinks),b=busTrip(route)
 const index=b.list.findIndex(q=>q.id===id),stop=b.list[index]
 assert(index>=0)
 for(const wait of index?[0,5]:[5]){
  const at=prior.list[index].d-(wait?0:30)
  const car={...busPose(prior,at),spec:'bus',pitch:0}
  if(car.elev<0&&!prior.wood?.length)car.elev=.072
  const foot=wait&&kerb(id)?.area?{x:car.x,z:car.z+2,h:0,y:1.67}:null
  for(const auto of [true,false]){
   const state={no,dir,at,wait,index,auto,rev:28,stopId:id}
   const saved=JSON.stringify({car,foot,b:state})
   const loaded=readSingapore({read:()=>saved})
   assert.equal(loaded.bus.index,index)
   assert.equal(loaded.bus.list[index].id,id)
   const d=loaded.bus.at
   assert(d>=(b.list[index-1]?.d??0)&&d<=stop.d+.001,no+' '+id+' reprojection')
   if(wait)assert.equal(d,stop.d)
   if(auto){
    const pose=busPose(b,d)
    assert(distTo(loaded.car,pose)<.01&&Math.abs(loaded.car.elev-pose.elev)<.01)
    if(foot)assert.equal(atKerb(loaded.foot),kerb(id))
   }else{
    assert.equal(distTo(loaded.car,car),0)
    assert.equal(loaded.car.h,car.h)
   }
  }
 }
}
