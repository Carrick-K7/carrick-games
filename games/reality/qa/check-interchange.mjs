// Exercise every affected call in both directions, including loop services
// that call at a hub en route. The old positions are frozen 2.8.0 inputs.
// The separate 109-visit audit measures the bay on the raw segment, not
// the chassis smoothed across nearby segments when stopping on a bend.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {checkTerminal} from './check-terminal.mjs'
import {db,round,route,aligned,readSingapore} from './service-check.mjs'
import {saveSingapore} from '../dist/sg-journey.js'
import {standAt,terminal} from '../dist/sg-terminals.js'
import {distTo,worldStop} from '../dist/sg-net.js'
import {line} from '../dist/sg-stand-plan.js'

const prior=JSON.parse(readFileSync(new URL('./hubs-v280.json',import.meta.url)))
const audit=JSON.parse(gunzipSync(readFileSync('dist/validation/bus.json.gz')))
const key=(no,dir,i)=>[no,dir,i].join('/')
const priorByCall=new Map(Object.entries(prior.stops).map(([id,rows])=>
 [id,new Map(rows.map(r=>[key(...r),r]))]))
export function checkInterchange(id,total,flagged,expected){
 const site=terminal(id),old=priorByCall.get(id)
 assert.equal(prior.revision,33)
 assert.equal(old.size,total)
 assert.equal(site.revision,34)
 const runs=[]
 for(const [no,dir,,ids]of db.lines){
  for(const [i,stop] of ids.entries())if(stop===id){
   const from=Math.max(0,i-1),to=Math.min(ids.length-1,i+1)
   runs.push([no,dir,'both',from,to-from])
  }
 }
 assert.equal(runs.length,total)
 let migrations=0,roundtrips=0,waitingClearance=Infinity
 const shifted=[]
 const report=checkTerminal(id,total,runs,{adjacent:true,call(row,s,c){
  const {no,dir,index:i}=row,t=route(no,dir),q=t.list[i],k=key(no,dir,i)
  assert.equal(q.stand,s,k)
  const before=t.list[i-1]?.id,after=t.list[i+1]?.id
  assert.equal(s.label,expected(no,dir,i,before,after),k+' berth')
  assert.equal(q.alight===true,!after,k+' boardable')
  assert.equal(standAt(s.exit),s,k+' rear door')
  assert.equal(standAt(s.front),s,k+' front door')
  assert.equal(q.platform,s.wait)
  assert(Math.abs(c.elev-.072)<.1,k+' level')
  Object.assign(row,{before,after})
  for(const [door,u]of [[s.front,4.95],[s.exit,-.14]]){
   const side=(c.x-door.x)*Math.cos(c.h)+(c.z-door.z)*Math.sin(c.h)
   const along=(door.x-c.x)*Math.sin(c.h)+(c.z-door.z)*Math.cos(c.h)
   assert(side>2.25&&side<3.6&&Math.abs(along-u)<.75,k+' left door '+[side,along,u])
  }
  assert(old.has(k),k+' missing prior stop')
  const [,,,at,x,z,elev,h,bayX,bayZ]=old.get(k)
  const offset=distTo(worldStop(id),{x:bayX,z:bayZ})
  if(offset>42)shifted.push({no,dir,index:i,before,after,original:+offset.toFixed(1),stand:s.label})
  for(const auto of [false,true]){
   const b={no,dir,index:i,at,auto,stopId:id,rev:prior.revision,wait:auto?4.6:0,served:auto?null:i,finished:!after}
   const car={x,z,elev,h,spec:'bus',route:no,v:0,door:1,open:true}
   const foot={x:x-2.5*Math.cos(h),z:z-2.5*Math.sin(h),y:elev+1.67,h}
   const state=readSingapore({read:()=>JSON.stringify({roadRev:29,car,b,foot})})
   assert.equal(state.bus.index,i)
   assert.equal(state.bus.auto,auto)
   assert.equal(state.bus.finished,!after)
   assert(Math.abs(state.bus.at-q.d)<.001&&aligned(state.car,q),k+' resume')
   assert.equal(state.foot.waiting,s.key)
   assert(distTo(state.foot,s.exit)<.01)
   migrations++
   // Save again after walking to the queue. A current-format save must
   // survive repeated reloads without being moved back to the old door.
   state.foot={...s.wait,waiting:s.key}
   let text
   assert(saveSingapore({write(value){text=value;return true}},state))
   assert(JSON.parse(text).b.rev>=site.revision)
   const loaded=readSingapore({read:()=>text})
   assert.equal(loaded.bus.index,i)
   assert(aligned(loaded.car,q)&&distTo(loaded.foot,s.wait)<.01)
   roundtrips++
  }
 }})
 assert.equal(report.drives.length,total*2)
 assert.deepEqual(report.geometry.contacts,[])
 // Test the whole queue path with all other berths occupied by full-size
 // coaches. Include a pedestrian body radius and the mirrors.
 for(const w of report.walks)for(const leg of line(w.points)){
  const steps=Math.ceil(leg.length/.13)
  for(let j=0;j<=steps;j++){
   const p=leg.at(leg.length*j/steps,0)
   for(const s of site.stands){
    const [u,v]=s.uv(...p)
    const margin=Math.max(Math.abs(u)-6.53,Math.abs(v)-1.6)-.21
    assert(margin>0,[id,w.key,s.label,p].join(' '))
    waitingClearance=Math.min(waitingClearance,margin)
   }
  }
 }
 const visits=shifted.map(c=>[c.no,c.dir,c.original])
 const original=audit.remaining.find(r=>r.id===id)
 if(flagged)assert.deepEqual(visits,original.visits)
 else assert.equal(original,undefined)
 assert.equal(visits.length,flagged)
 const pairs=report.drives.reduce((n,r)=>n+r.neighbours.pairs,0)
 const margin=Math.min(...report.drives.flatMap(r=>Object.values(r.neighbours.nearest).map(a=>a[0])))
 assert(pairs>0&&Number.isFinite(margin)&&margin>.2,id+' gap '+margin)
 const summary={priorMigrations:migrations,roundtrips,waitingClearance:round(waitingClearance),pairs,margin,shifted}
 console.log(id,visits.length,'original offsets',migrations,'2.8.0 restores',roundtrips,'new saves',pairs,'bus pairs, min',margin,'m, walk',summary.waitingClearance,'m')
 return Object.assign(report,summary)
}
