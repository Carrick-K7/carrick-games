import {readFileSync} from 'node:fs';import{gunzipSync} from 'node:zlib'
import {indexData,busTrip,marks,inBlock,nearRoad,point,dry,inside,track,worldStop,distTo} from './dist/sg-net.js'
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
import {activateBiology,biologyDay} from './dist/sg-biology.js'
const updated=process.argv.includes('--biology')
const [root,reference]=process.argv.slice(2).filter(s=>s!=='--biology')
const expected=reference?JSON.parse(readFileSync(reference)):null
// Keep the historical 2.7 comparison on its recorded 24-stop alignment.
// New captures and the 2.9 replay exercise both corrected travel directions.
const archived=expected?.version==='2.7.0'&&!updated
const alignment=archived?{library:link=>link}:undefined
const data=['roads','blocks','land','transit','places'].map(raw),links=raw('links')
if(updated)activateBiology(data[3],links,biologyDay)
const db=indexData(...data,[],raw('streets'),raw('volumes'));db.links=links
const line=(no,d=0)=>db.lines.find(l=>l[0]==no&&l[1]===d),trip=(no,d=0)=>busTrip(line(no,d),db.links,alignment),p=(...x)=>console.log(...x),rd=a=>Number(a.toFixed(1)),r=a=>a.map(rd)
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {incline} from './dist/sg-relief.js'
import {pace,vehicle} from './dist/sg-dispatch.js'
import {gates,gateAt,gateX,world,westHall,eastU,eastV,eastHall,uv,footBlock,defaults,exits,eastDoor,boardingPoint,outbound} from './dist/sg-boon.js'
import {jwCurb,jwStops} from './dist/sg-net.js'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {busPose,busTick,aligned}=await import('./dist/sg-service.js')
const official='22009 22501 22511 22521 22451 27301 27321 27281 27291 27311 27061 27211 27221 27231 27241 27251 27261 27329 27309 22459 22529 22519 22509 22009'.split(' ')
const km=[0,.8,1.1,1.4,1.7,2,2.5,3.3,3.6,3.8,4.1,4.5,4.9,5.4,5.9,6.2,6.6,7.6,8,8.3,8.5,8.8,9.1,9.6]
// SMRT announces the new call but no official inter-stop kilometre.
if(updated){official.splice(13,0,'27111');km.splice(13,0,null)}
const results={version:JSON.parse(readFileSync('package.json')).version,source:updated?'2026-12-27':'2026-12-19',scene:'12:00 / 22:00 SGT',roadSnapshot:'2026-12-16T21:21:18Z',units:'m, seconds, radians heading from north',trips:{},errors:[],cameras:{}}
function fault(message,data){results.errors.push({message,data});if(results.errors.length<4)p(message,data)}
let steps=0,walks=0
function walk(path,gate=-1){
 for(let j=1;j<path.length;j++){
  const [a,b]=path[j-1],[c,d]=path[j],n=Math.max(1,Math.ceil(Math.hypot(c-a,d-b)*10))
  for(let i=0;i<=n;i++){
   const u=a+(c-a)*i/n,v=b+(d-b)*i/n,[x,z]=world(u,v)
   const w=nearRoad(x,z,1,false,0),on=w&&w.d<w.w[1]*.05+1.3,y=on?w.elev:0
   if((!on&&!dry(x,z))||inBlock(x,z,y)||footBlock(x,z)||Math.abs(y)>1.85)fault('Footpath blocked',{x,z,u,v})
   steps++
  }
 }
 if(gate!==-1){const [x,z]=world(...path.at(-1));assert.equal(gateAt({x,z}),gate)}
 walks++
}
for(let i=0;i<6;i++){
 const end=[[gateX(i),13.1],[gateX(i),3.6]]
 for(let u of [-60,-22,2.5]){
  walk([[2.5,110.1],[2.5,64],[u,64],[u,13.1],...end],i)
  walk([[46.7,64],[u,64],[u,13.1],...end],i)
 }
 walk([[46.7,77.2],[46.7,13.1],...end],i)
 assert(db.lines.some(l=>l[0]===defaults[i]&&l[3][0]==='22009'))
}
for(let i=6;i<15;i++){
 const v=eastV(i)+2.72,tail=[[58,13.1],[58,v],[68.05,v]]
 for(const head of [[[46.7,77.2],[46.7,13.1]],[[46.7,64],[46.7,13.1]],[[2.5,110.1],[2.5,13.1]]]){
  const path=[...head,...tail]
  walk(path,i)
  walk(path.toReversed?.()||path.slice().reverse())
 }
}
for(let i=0;i<gates.length;i++){
 const g=boardingPoint(i)
 assert.equal(gateAt(g),i)
 assert(!footBlock(g.x,g.z))
 for(const no of gates[i]){
  const l=outbound(db.lines,no)
  assert(l,'Unknown service '+no)
  const t=busTrip(l),q=t.list[l[3].indexOf('22009')]
  assert.equal(q.gate,i);assert.equal(q.service,no);assert(q.d<t.total)
  if(no==='79')assert.equal(t.list.indexOf(q),27)
 }
}
for(let i of [15,16]){
 const q=eastDoor(i)
 assert.equal(gateAt(q),-1)
 assert(footBlock(q.x,q.z))
}
assert(!exits.includes(-69))
for(let v of exits)walk([[51.6,v],[54.2,v],[54.2,13.1],[2.5,13.1],[2.5,110.1]])
for(let id of jwStops){
 const stop=trip('179').list.find(s=>s.id===id),t=jwCurb(id)
 assert(t&&!inBlock(t.x,t.z)&&dry(t.x,t.z))
 assert(-(t.x-stop.bay.x)*Math.cos(stop.bay.h)-(t.z-stop.bay.z)*Math.sin(stop.bay.h)>2,id)
}
let eastIn=0,eastOut=0,swept=0,doors=0,alights=0,corrected=[],other=0
for(const l of db.lines.filter(l=>l[3].includes('22009'))){
 const t=busTrip(l),id=t.no+'/'+t.dir
 for(const stop of t.list.filter(q=>q.id==='22009')){
 if(!stop.berth){other++;assert.equal(stop.d,0);continue}
 const pose=busPose(t,stop.d)
 assert(aligned(pose,stop),id)
 assert(!aligned({...pose,h:pose.h+Math.PI},stop))
 assert(!aligned({...pose,x:pose.x+4.5,z:pose.z+4.5},stop))
 if(stop.east){if(stop.alight)eastIn++;else eastOut++}
 if(stop.alight)alights++
 else{
  const [x,z]=stop.east?world(eastU-4.95,eastV(stop.gate)):world(gateX(stop.gate),0)
  assert(gates[stop.gate].includes(t.no))
  assert(Math.hypot(x-pose.x-Math.sin(pose.h)*4.95,z-pose.z+Math.cos(pose.h)*4.95)<.18,id)
  doors++
 }
 const j=t.list.indexOf(stop)
 if(j){
  const prior=t.list[j-1],key=t.no+'/'+t.dir+'/'+(j-1),a=db.links[key]||db.links[prior.id+'-'+stop.id]
  const off=Math.hypot(a.at(-2)/10-stop.x,a.at(-1)/10-stop.z)
  if(off>42)corrected.push({service:id,originalOffset:rd(off),old:[a.at(-2)/10,a.at(-1)/10],now:r([pose.x,pose.z]),role:stop.berth})
 }
 const start=Math.max(0,stop.d-163),end=Math.min(t.total,stop.d+304)
 for(let d=start;d<=end;d+=.5){
  const q=busPose(t,d)
  if(!westHall(q)&&!eastHall(q))continue
  for(let m of [-5.94,0,5.94])for(let side of [-1.27,1.27]){
   const x=q.x+Math.sin(q.h)*m+Math.cos(q.h)*side,z=q.z-Math.cos(q.h)*m+Math.sin(q.h)*side
   if(inBlock(x,z,q.elev))fault('Station wall',{id,d,x,z})
   swept++
  }
 }
}
}
assert.equal(corrected.length,20);assert.equal(doors,34);assert.equal(alights,29);assert.equal(other,0)
assert.equal(eastIn,9);assert.equal(eastOut,12);assert.equal(walks,100)
results.interchange={walks,steps,doors,alights,eastPending:other,eastIn,eastOut,swept,corrected}
p('Boon Lay',walks,steps,doors,alights,other,swept,'previously offset',corrected.length)
function keyframe(t,d,name){
 const q=busPose(t,d),key=t.no+'-'+name
 const pitch=.052-incline(q.x,q.z,q.h)-(q.pitch||0)
 results.cameras[key]=[rd(q.x),+(q.elev+1.97).toFixed(3),rd(q.z),+q.h.toFixed(5),+pitch.toFixed(5),0,1.07,.5]
 return key+'.webp'
}
function compare(a,b){
 for(let j=0;j<Math.max(a.length,b.length);j++){
  const x=a[j],y=b[j]
  if(!x||!y||x.id!==y.id||x.road!==y.road||x.lane!==y.lane||Math.abs(x.m-y.m)>1||Math.hypot(x.x-y.x,x.z-y.z)>1.2||Math.abs(x.open-y.open)>2)return {j,expected:x,actual:y}
 }
 return null
}
function sample(t,at,time,kind,key){
 const q=busPose(t,at),w=nearRoad(q.x,q.z,1,false,q.elev-.073)
 const signed=w?(q.x-w.x)*w.v-(q.z-w.z)*w.u:0
 const lane=w?Math.min(w.w[2],Math.max(1,1+Math.floor((w.w[1]*.05-signed)/Math.max(1,w.w[1]*.1/w.w[2])))):null
 const id=keyframe(t,at,key)
 return {id,kind,x:rd(q.x),z:rd(q.z),m:rd(at),open:rd(time),road:w?.w[8],lane,street:w?.name||'',offset:rd(signed)}
}
function run(no){
 const t=trip(no),plan=pace(t),c={...busPose(t,0),spec:'bus',v:0,steer:0,travel:0,door:1,open:true}
 if(no==='179')assert.deepEqual(t.list.map(q=>q.id),official)
 const b=Object.assign(t,{plan,index:0,at:0,runTime:-4.6,auto:true,wait:4.6})
 let tm=0,opened=false,ds=0,lastPoint=null,blocked=0
 const stops=[],frames=[],runs=[],wanted=[]
 for(let m=0;m<t.total;m+=100)wanted.push([m,'straight','m'+m])
 // Sum heading through a 24 m neighbourhood, cluster peaks from one bend.
 const angle=d=>{const a=point(t.seg,d+12).h-point(t.seg,d-12).h;return Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))}
 let last=-50,turn=0
 for(let i=1;i<t.total;i++){
  if(i-last<20||angle(i)<.36)continue
  let mid=i
  for(let j=i+1;j<Math.min(i+23,t.total);j++)if(angle(j)>angle(mid))mid=j
  for(let [k,delta]of [['before',-18],['inside',0],['after',18]])wanted.push([Math.min(t.total,Math.max(0,mid+delta)),k,'turn'+turn+'-'+k])
  turn++;last=mid;i=mid
 }
 wanted.sort((a,b)=>a[0]-b[0]);let j=0
 while(!b.finished&&tm<6500){
  const step=.025
  c.door+=Math.min(step*1.62,Math.max(-step*1.62,(c.open?1:0)-c.door))
  busTick(c,b,step,()=>{})
  if(lastPoint&&Math.hypot(lastPoint.x-c.x,lastPoint.z-c.z)>1)fault('jump',{no,tm,at:b.at})
  lastPoint={x:c.x,z:c.z}
  if(b.at>=ds){
   if(inBlock(c.x,c.z,c.elev)){if(!blocked)fault('Centre crosses ground building',{no,tm,d:b.at,x:c.x,z:c.z});blocked++}
   ds+=1
  }
  while(j<wanted.length&&wanted[j][0]<=b.at+.001){
   const [d,k,key]=wanted[j++];frames.push(sample(t,d,tm,k,key))
  }
  if(c.door>.9&&c.open&&!opened){
   const s=t.list[b.index],row=sample(t,b.at,tm,'stop','s'+b.index)
   if(!aligned(c,s)||Math.abs(c.v)>.05||b.index!==stops.length)fault('Wrong door',{no,row})
   row.stop=s.id;row.place=s.name;row.berth=s.berth||null;row.tripTime=rd(tm)
   if(no==='179')row.officialKm=km[b.index]
   if(stops.length){
    const prev=stops.at(-1)
    runs.push({from:prev.stop,to:row.stop,metres:rd(c.travel-prev.m),driveSeconds:rd(tm-prev.close)})
   }
   stops.push(row);opened=true
  }
  if(opened&&c.door<.07){stops.at(-1).close=rd(tm);opened=false}
  tm+=step
 }
 assert(b.finished);assert.equal(stops.length,t.list.length)
 assert(Math.abs(c.travel-t.total)<.002)
 assert.equal(j,wanted.length)
 const records=stops.concat(frames).sort((a,b)=>a.m-b.m)
 if(reference){
  const ref=expected.trips[no]
  const bad=compare(ref.records,records)
  if(bad)fault('First change in '+no,bad)
 }
 const copy=structuredClone(records);copy[3].z+=8
 assert.equal(compare(copy,records).j,3)
 results.trips[no]={turns:turn,frames:frames.length,stops:stops.length,metres:rd(c.travel),seconds:rd(tm),scheduled:plan?.at(-1),blocked,model:vehicle(no).model,runs,records}
 p(no,stops.length,rd(c.travel),rd(tm),'turns',turn,'records',records.length,'blocked',blocked)
}
run('179');run('199')
// Pair exactly the same poses and timestamps under both sets of lights.
for(const [name,cam] of Object.entries(results.cameras)){
 const other=cam.slice();other[5]=2
 results.cameras['night-'+name]=other
}
if(root){mkdirSync(root,{recursive:true});writeFileSync(root+'/record.json',JSON.stringify(results,null,1)+'\n')}
assert.deepEqual(results.errors.slice(0,2),[])
