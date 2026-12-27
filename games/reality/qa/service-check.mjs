// Exercise the same road, scenery, passenger and service geometry as the
// shipped game. No browser globals or remote data are needed in a replay.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,busTrip,distTo,inBlock,dry} from '../dist/sg-net.js'
import {kerb,atKerb,atBay,platformAt,stopObstacle} from '../dist/sg-kerbs.js'

globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('../dist/sg-world.js')
export const {busPose,busTick,aligned}=await import('../dist/sg-service.js')
export const {readSingapore}=await import('../dist/sg-journey.js')
export const {coachClearance}=await import('./coach-clearance.mjs')
export const {runLoop}=await import('./loop-driver.mjs')
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
import {bindFronts} from '../dist/sg-property.js'
const data=['roads','blocks','land','transit','places'].map(raw)
data[4]=bindFronts(data[1],data[4],raw('fronts'))
export const db=indexData(...data,masks,raw('streets'),raw('volumes'))
db.links=raw('links')
export function route(no,dir=0){
 const line=db.lines.find(l=>l[0]===no&&l[1]===dir)
 assert(line,no+'/'+dir)
 return busTrip(line)
}
export const round=n=>+n.toFixed(2)
export function saveReport(report,path=process.argv[2]){
 if(path)writeFileSync(path,JSON.stringify(report,null,1)+'\n')
}
export function platformCheck(sweep,id,expected){
 const k=kerb(id),calls=[]
 assert.equal(atKerb(k.wait),k)
 for(const l of db.lines){
  if(!l[3].includes(id))continue
  const t=busTrip(l)
  for(const [i,s]of t.list.entries()){
   if(s.id!==id)continue
   const c=busPose(t,s.d)
   assert.equal(s.platform,k.wait,l[0]+' '+id)
   assert(aligned(c,s)&&atBay(c,s)&&!aligned({...c,h:c.h+Math.PI},s))
   for(const [along,p] of [[4.95,k.front],[-.14,k.exit]]){
    const door={x:c.x-1.29*Math.cos(c.h)+along*Math.sin(c.h),z:c.z-1.29*Math.sin(c.h)-along*Math.cos(c.h)}
    assert(distTo(door,p)<2.12,id+' '+distTo(door,p))
   }
   calls.push({line:t.no,dir:t.dir,i,before:t.list[i-1]?.id,after:t.list[i+1]?.id})
  }
 }
 assert.equal(calls.length,expected,id)
 for(const door of [k.front,k.exit])for(let j=0;j<=100;j++){
  const x=door.x+(k.wait.x-door.x)*j/100,z=door.z+(k.wait.z-door.z)*j/100
  const y=platformAt(x,z,k.level)
  assert(y!=null&&dry(x,z)&&!inBlock(x,z,y)&&!stopObstacle(x,z,y),[id,x,z,y].join(' '))
  sweep.walk(x,z,y,j/100,id)
 }
 return calls
}
export function driveCheck(sweep,t,from,through,auto=false,night=false){
 const label=[t.no,t.dir,from,through,+auto,+night].join('/')
 const row=runLoop(t,{night,auto,dt:1/60,from,through,sample:c=>sweep.sample(c,label)})
 assert.deepEqual(row.blocked,[],label)
 assert.deepEqual(row.fail,[],label)
 assert(row.maxStep<.47&&row.maxDev<1.9&&row.calls.every(c=>c.offset<1),label)
 return {label,...row}
}
