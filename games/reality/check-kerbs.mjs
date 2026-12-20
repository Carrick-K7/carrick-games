import {readFileSync} from 'node:fs';import{gunzipSync} from 'node:zlib'
import {indexData,busTrip,marks,inBlock,nearRoad,point,dry,inside,track,worldStop,distTo} from './dist/sg-net.js'
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'),raw('volumes'));db.links=raw('links')
const line=(no,d=0)=>db.lines.find(l=>l[0]==no&&l[1]===d),trip=(no,d=0)=>busTrip(line(no,d)),p=(...x)=>console.log(...x),rd=a=>Number(a.toFixed(1)),r=a=>a.map(rd)
import {createCanvas} from '@napi-rs/canvas';global.document={getElementById(){},createElement:()=>createCanvas(1,1)};const {busPose,aligned,busTick}=await import('./dist/sg-service.js');
import assert from 'node:assert/strict'
import {kerb,atKerb,apronGap,stopObstacle,diversionWalks}from './dist/sg-kerbs.js'
import {tiles} from './dist/sg-net.js'
const specs=[
 ['51011','5 54 56 57 129 130 139 141 143 145 166 167 851 980',['50051','50169'],['51021','52071'],'Thomson Road'],
 ['07551','48 57 851 851e 960 960e 980',['01112','01541'],['07531'],'Rochor Road']
]
let walk=0,ticks=0,runs=0
function corridor(a,b){
 const n=Math.max(1,Math.ceil(distTo(a,b)/.13))
 for(let i=0;i<=n;i++)for(let w of [-.225,0,.225]){
  const t=i/n,len=Math.max(1,distTo(a,b))
  const x=a.x+(b.x-a.x)*t+w*(a.z-b.z)/len,z=a.z+(b.z-a.z)*t+w*(b.x-a.x)/len
  assert(dry(x,z)&&!inBlock(x,z)&&!stopObstacle(x,z),'Blocked '+[x,z]);walk++
 }
}
for(const [id,numbers,pred,succ,street] of specs){
 const k=kerb(id),official=worldStop(id),seen=[],incoming=new Set,outgoing=new Set
 const tilePins=[...tiles.values()].flatMap(o=>o.t.filter(q=>q[4]===id))
 assert.equal(tilePins.length,1)
 assert.deepEqual(tilePins[0].slice(0,2),[k.wait.x,k.wait.z])
 assert.equal(atKerb({...k.wait,y:1.67}),k);assert(!atKerb({...k.wait,y:5.4}))
 corridor(k.wait,k.front);corridor(k.exit,k.wait)
 const path=diversionWalks.find(w=>w.id===id).path.map(([x,z])=>({x,z}))
 assert.deepEqual(path[0],{x:k.exit.x,z:k.exit.z})
 for(let j=1;j<path.length;j++){
  corridor(path[j-1],path[j]);corridor(path[j],path[j-1])
 }
 if(id==='07551')assert(stopObstacle(3834,5321.25))
 for(const line of db.lines.filter(l=>l[3].includes(id))){
  const t=busTrip(line),i=line[3].indexOf(id),s=t.list[i],prior=t.list[i-1],next=t.list[i+1]
  assert.equal(s.id,id);assert.equal(s.platform,k.wait);assert.equal(distTo(s,official),0)
  assert(s.d>prior.d&&s.d<next.d)
  assert(distTo(s.originalBay,official)>42)
  incoming.add(prior.id);outgoing.add(next.id);seen.push(line[0])
  const c=busPose(t,s.d),a=nearRoad(c.x,c.z,1,true)
  assert.equal(a.name,street)
  assert(aligned(c,s)&&!aligned({...c,h:c.h+Math.PI},s)&&!aligned({...c,...s},s))
  for(const side of [-1,1]){
   assert(!aligned({...c,x:c.x+side*2.7*Math.cos(c.h),z:c.z+side*2.7*Math.sin(c.h)},s))
   assert(!aligned(busPose(t,s.d+side*4),s))
  }
  for(const [f,landing] of [[4.95,k.front],[-.14,k.exit]]){
   const off=d=>({x:c.x-Math.cos(c.h)*d+Math.sin(c.h)*f,z:c.z-Math.sin(c.h)*d-Math.cos(c.h)*f})
   const door=off(1.29),gap=off(2.31)
   assert(distTo(landing,door)<2.06);corridor(door,landing)
   assert(apronGap(gap.x,0,gap.z));assert(!apronGap(gap.x,3,gap.z))
  }
  for(const hz of [12,30,60]){
   const b={...t,at:s.d-66,auto:true,index:i,wait:0},signals=[]
   const v={...busPose(t,b.at),travel:0,v:10,steer:0,door:0}
   for(let j=0;j<hz*40&&!signals.length;j++){
    busTick(v,b,1/hz,m=>signals.push(m));ticks++
   }
   assert.deepEqual(signals,[s.name]);assert(aligned(v,s)&&v.open&&v.v===0&&b.at===s.d)
   b.auto=false;b.wait=0;v.door=1
   const wrong={...v,h:v.h+Math.PI}
   busTick(wrong,b,1/hz,()=>assert.fail('wrong direction'))
   busTick(v,b,1/hz,m=>signals.push(m))
   busTick(v,b,1/hz,()=>assert.fail('twice'));assert.equal(b.served,i)
   v.door=0;v.open=false;busTick(v,b,1/hz,()=>assert.fail('door closed'))
   assert.equal(b.index,i+1);runs++
  }
 }
 assert.deepEqual(seen.sort(),numbers.split(' ').sort())
 assert.deepEqual([...incoming].sort(),pred);assert.deepEqual([...outgoing].sort(),succ)
 p(id,seen.length,'services',...incoming,'->',...outgoing)
}
p({walk,ticks,runs})
