// Observe the game's seeded cars without rewriting their velocities or
// routes. One additional case puts a waiting taxi in the receiving lane.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {db} from './vehicles-scene.mjs'
import {busTrip,distTo,point} from '../dist/sg-net.js'
import {busApproach,busPreview} from '../dist/sg-approach.js'
import {roadRoute} from '../dist/sg-directions.js'
import {offset} from '../dist/sg-rights.js'
import {prepareFlow,stepTraffic} from '../dist/sg-flow.js'
import {busPose,busTick} from '../dist/sg-service.js'
import {stepDoors} from '../dist/sg-doors.js'
const {sin,cos,abs,min,max,round}=Math
const dir=process.argv[2],record=process.argv.includes('--record')
if(dir)mkdirSync(dir,{recursive:true})
const start=Date.UTC(2026,11,21,8),ms=n=>round(1000*n)/1000
const cases=[
 ['KJE',9027,62266,24096,58,12],
 ['PIE',61529,3923,138113,58,17],
 ['Loyang',50893,50893,106081,56,18],
 ['LoyangHold',50893,50893,106081,56,18],
 ['Nanyang',16628,103511,16631,23,24],
 ['Thomson',null,null,null,30,16]
]
// Signed distance along the strongest of the four separating axes.
// Conservative 4.90 x 1.94 m car and 12.50 x 2.58 m bus envelopes.
function clearance(a,b){
 const dx=a.x-b.x,dz=a.z-b.z
 if(abs(dx)>36||abs(dz)>36||abs(a.elev-b.elev)>2.4)return Infinity
 const A=a.spec==='bus'?6.25:2.45,B=b.spec==='bus'?6.25:2.45
 const X=a.spec==='bus'?1.29:.97,Y=b.spec==='bus'?1.29:.97
 const c=abs(cos(a.h-b.h)),s=abs(sin(a.h-b.h))
 return max(abs(dx*sin(a.h)-dz*cos(a.h))-A-B*c-Y*s,abs(dx*cos(a.h)+dz*sin(a.h))-X-Y*c-B*s,
  abs(dx*sin(b.h)-dz*cos(b.h))-B-A*c-X*s,abs(dx*cos(b.h)+dz*sin(b.h))-Y-X*c-A*s)
}
function departure(){
 const b=busTrip(db.lines.find(l=>l[0]==='5'&&l[1]===1))
 const index=b.list.findIndex(s=>s.id==='51011')
 assert(index>0)
 const stop=b.list[index]
 Object.assign(b,{at:stop.d,index,auto:true,wait:4.6})
 const c={...busPose(b,b.at,'A95'),spec:'bus',model:'A95',operator:'SBS Transit',route:b.no,dest:b.list.at(-1).name,
  v:0,door:1,open:true,steer:0,travel:0}
 return {b,c}
}
// Additional controlled case. Let a taxi wait for eight seconds in
// the receiving lane, then move away on the legal downstream route.
function position(id,first){
 const w=db.roads[id],side=offset(w,1)
 const [X,Z,x,z]=first?w[5]:w[5].slice(-4),h=Math.atan2(x-X,Z-z)
 return {x:(first?X:x)+sin(h)*(first?12:-3)-cos(h)*side,z:(first?Z:z)-cos(h)*(first?12:-3)-sin(h)*side,h,road:id,lane:1}
}
function workZone(){
 const car={...position(106081,true),elev:.073,v:0,travel:0,brake:true,spec:'taxi'}
 const route=roadRoute(car,position(106079,false),{now:start,mode:'taxi',radius:.5})
 assert(route&&route.total>500)
 return {car,route}
}
function snapshot({id,x,z,h,elev,pitch,v,steer,brake,d,sweep,frontExtra}){
 return {id,x,z,h,elev,pitch,v,steer,brake,d,sweep,frontExtra}
}
function run([name,src,other,,radius,seconds],dt){
 const {b,c}=src?{}:departure()
 const [x,z]=src?db.roads[src][5].slice(-2):[c.x,c.z]
 const centre={x,z}
 // A fixed site affects the deterministic order in which nearby cars
 // enter. The observer has the same collision envelope as a pedestrian.
 const eye=c||(name.startsWith('Loyang')?{x:17354.52598987325,z:-2799.04855816868,h:-2.2539816339744996,y:1.67}:{x:x+7,z:z+6,h:0,y:1.67})
 const {car:wait,route}=name==='LoyangHold'?workZone():{}
 const before=new Map(),entries=new Map(),passed=[],frames=[],idle=new Map()
 const lanes=new Set(),sameLane=new Set()
 let nearby=[]
 let maxDelta=0,stall,least=Infinity,nearest,checked=0,maxStep=0,maxIdle=0,maxBrake=0,hard,firstMove,merged,lead=null,tail=null
 prepareFlow()
 const duration=c?seconds:150
 for(let i=0;i<=duration/dt;i++){
  const time=i*dt
  const preview=c?busPreview(c,b):null
  if(wait&&time>8&&wait.travel<490){
   wait.brake=false
   wait.v=min(12,wait.v+dt*1.7)
   wait.travel+=dt*wait.v
   Object.assign(wait,point(route.seg,wait.travel))
  }
  const cars=stepTraffic(eye,time,wait&&distTo(wait,eye)<390?[wait]:[],preview,start+1000*time)
  if(c&&i){
   const limit=busApproach(c,b,cars,time,preview)
   stepDoors(c,dt,true)
   busTick(c,b,dt,()=>{},limit)
   if(c.door>.04)assert.equal(c.v,0)
   if(c.v>.15)firstMove??=ms(time)
   if(c.travel>=50)merged??=ms(time)
  }
  const coaches=c?[c]:wait&&distTo(wait,eye)<390?[wait]:[]
  const scene=[...cars,...coaches]
  for(const a of nearby)assert(scene.includes(a),name+' vehicle vanished nearby at '+time)
  nearby=scene.filter(a=>distTo(a,c||centre)<radius)
  if(record&&dt===.025&&time<seconds&&i%4===0)frames.push({time:ms(time),cars:cars.map(snapshot),coaches:coaches.map(a=>({...a}))})
  for(let j=0;j<scene.length;j++){
   const a=scene[j],id=a.id||(c?'5':'hold'),road=a.w?.[8]
   if(distTo(a,c||centre)>radius)continue
   const prev=before.get(id)
   if(prev&&prev.i===i-1){
    const step=distTo(prev,a)
    maxStep=max(maxStep,step)
    assert(step<=dt*36+.13,name+' step '+step)
    maxDelta=max(maxDelta,abs(a.v-prev.v))
    const braking=(prev.v-a.v)/dt
    if(braking>maxBrake){maxBrake=braking;hard=[id,ms(time),ms(prev.v),ms(a.v),road]}
   }
   before.set(id,{x:a.x,z:a.z,v:a.v,i})
   idle.set(id,a.v<.05?(idle.get(id)||0)+dt:0)
   if(idle.get(id)>maxIdle){maxIdle=idle.get(id);stall=[id,road,ms(time),ms(a.x-x),ms(a.z-z),a.end]}
   if(c&&a!==c&&cos(c.h-a.h)>.8){
    const dx=a.x-c.x,dz=a.z-c.z
    const front=dx*sin(c.h)-dz*cos(c.h),side=dx*cos(c.h)+dz*sin(c.h)
    if(time<4.6&&abs(front)<2&&side>1.9&&side<4.2)sameLane.add(id)
    if(c.travel>30&&abs(side)<1.6&&abs(front)<26){
     if(front>9&&sameLane.has(id))lead=id
     if(front< -9)tail=id
    }
   }
   if(src&&(road===src||road===other)&&!entries.has(id)){
    entries.set(id,{id,road,lane:a.lane})
    if(road===src)lanes.add(a.lane)
   }
   const entered=entries.get(id)
   if(entered&&!entered.out&&road!==entered.road){
    Object.assign(entered,{out:road,exit:a.lane,time:ms(time)})
    passed.push(entered)
   }
   for(let k=0;k<j;k++){
    const peer=scene[k],gap=clearance(a,peer)
    if(!Number.isFinite(gap))continue
    checked++
    if(gap<least){least=gap;nearest=[id,peer.id||(c?'5':'hold'),ms(time)]}
   }
  }
 }
 const row={name,dt,duration,checked,minimum:ms(least),nearest,maxStep:ms(maxStep),maxIdle:ms(maxIdle),stall,maxBrake:ms(maxBrake),maxDelta:ms(maxDelta),hard,
  lanes:[...lanes].sort(),transitions:passed.length,examples:passed.slice(0,10),firstMove,merged,lead,tail}
 console.log(name,dt,checked,ms(least),nearest,ms(maxIdle),row.maxBrake,hard,row.lanes,passed.length,lead,tail)
 if(frames.length){
  assert.equal(frames.length,seconds*10)
  writeFileSync(dir+'/'+name+'.json.gz',gzipSync(JSON.stringify({name,centre,frames})))
 }
 return row
}
const report=[]
for(const scenario of cases)for(const dt of [.025,.1])report.push(run(scenario,dt))
if(dir)writeFileSync(dir+'/merges.json',JSON.stringify(report,null,1)+'\n')
for(const r of report){
 assert(r.checked&&r.minimum>.2,r.name+' body clearance')
 assert(r.maxIdle<60&&r.maxStep<30*r.dt+.1&&r.maxDelta<=Math.max(.65,10*r.dt),r.name+' movement')
 if(r.name==='Thomson'){
  assert(r.firstMove>4.6&&r.firstMove<8&&r.merged<16&&r.lead&&r.tail&&r.lead!==r.tail)
 }else if(r.name.startsWith('Loyang')){
  assert.deepEqual(r.lanes,[0,1,2])
  const taper=r.examples.find(e=>e.lane===2)
  assert(taper&&taper.exit===1&&taper.out===106081)
  assert(r.examples.some(e=>e.lane===1&&e.exit===1&&e.time>taper.time+1))
  assert(r.examples.every(e=>e.out===106081&&e.exit<2))
 }else if(r.name==='Nanyang'){
  assert(r.transitions>18&&r.examples.some(e=>e.out===16628))
 }else{
  const [,,other,dst]=cases.find(q=>q[0]===r.name)
  assert(r.examples.some(e=>e.road===other&&e.out===dst))
  assert(r.examples.some(e=>e.road!==other&&e.out===dst))
 }
}
