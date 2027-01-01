import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {chart} from '../dist/hud.js?v=2.22.59'
import {Round} from '../dist/sim.js?v=2.22.59'
import {firstContact} from '../dist/body.js?v=2.22.59'
import {footstepAudibility,stepSurface,createFootstepState,planFootsteps} from '../dist/footsteps.js?v=2.22.59'
import {cues} from '../dist/cues.js?v=2.22.59'
import {stations} from '../dist/matches.js?v=2.22.59'
import {longarms,secondaries} from '../dist/loadout.js?v=2.22.59'
const labels=(format,full=true,station=null,p={x:0,z:0})=>{
 const printed=[]
 const c=new Proxy({fillText:(s,x,y)=>printed.push({s,x,y})},{get:(a,k)=>a[k]??(()=>{})})
 chart(c,{format,boxes:[],phase:0,team:0,p,station},0,0,305,490,full)
 return printed
}
const tags=list=>list.map(q=>q.s).filter(s=>/^[A-F]$/.test(s)).join('')
// Before deployment, the lobby draws the full map with no player or roster.
for(const mode of [0,1,2,3]){
 const briefing=labels(mode,true,null,null)
 assert.deepEqual(briefing,labels(mode))
 assert.equal(briefing.at(-1).s,'N')
}
assert.equal(tags(labels(0)),'ABCDEF')
assert.equal(tags(labels(1)),'')
assert.equal(tags(labels(1,false)),'')
assert.equal(tags(labels(2)),'AB')
assert.equal(tags(labels(3)),'ABC')
assert.deepEqual(labels(3).filter(d=>d.s.length>=4).map(d=>d.s),['西侧维修库','转运大厅','港务中心'])
assert.equal(tags(labels(2,true,stations[1])),'B')
const map=labels(2),x=s=>map.find(q=>q.s===s).x
assert(x('西闸')<x('A')&&x('B')<x('调度台'))
for(const kit of longarms)for(const secondary of secondaries){
 const r=new Round({seed:429,format:1,kit,secondary})
 assert.equal(r.kit,kit);assert.equal(r.secondary,secondary)
 assert.deepEqual(r.items,[kit,secondary,10]);assert.equal(r.activeKit,kit)
 const team=r.units.slice(1)
 assert.equal(new Set(team.map(b=>b.profile.style)).size,4)
 const snapshot=team.map(b=>({...b.profile}))
 for(const a of team)r.spawn(a)
 assert.deepEqual(team.map(b=>b.profile),snapshot)
}
const dir={x:0,y:0,z:-1},a={x:0,y:0,z:-10,duck:0}
assert.equal(firstContact(a,0,1,0,dir,9.605),null)
assert(firstContact(a,0,1,0,dir,9.61))
assert.equal(firstContact(a,0,1.7,0,dir,10).head,true)
assert.equal(firstContact(a,.26,1.7,0,dir,10),null)
assert.equal(firstContact({...a,duck:1},0,1.7,0,dir,10),null)
assert.equal(firstContact(a,0,2,-10,{x:0,y:-1,z:0},5).head,true)
const steps=JSON.parse(readFileSync('tools/stems/walking/sources.json','utf8')).assets
assert.equal(steps.length,24)
for(const file of steps){
 const b=readFileSync('tools/stems/walking/'+file.asset.split('/').at(-1))
 assert.equal(createHash('sha256').update(b).digest('hex'),file.sha256)
}
for(const material of ['hard','metal','gravel'])for(const side of ['L','R']){
 const key='footstep-'+material+'-'+side
 assert.equal(cues.entries[key].length,steps.filter(q=>q.playback_bank===side&&q.material===material).length)
}
assert.equal(stepSurface({x:-22,z:140,y:0}),'gravel')
assert.equal(stepSurface({x:-22,z:140,y:4}),'metal')
assert.equal(footstepAudibility(24),0)
for(const freq of [30,60,120]){
 const s={x:0,y:0,z:0}
 let state=createFootstepState(s),out=[]
 for(let i=1;i<=freq*2;i++){
  s.z=i*4/freq
  const step=planFootsteps(state,{position:s,dt:1/freq,grounded:true,surface:'hard'})
  state=step.state;out.push(...step.events)
 }
 assert.equal(out.map(e=>e.side).join(''),'LRLRL')
 for(const p of [{},{sliding:true},{grounded:false},{active:false},{alive:false}]){
  const v=planFootsteps({...state,distance:2},{position:s,dt:1/freq,grounded:true,...p})
  assert.equal(v.events.length,0)
 }
}
const events=[]
const m=new Round({seed:201},(k,e)=>{if(k==='stride'&&!e.a.i)events.push(e.kind)})
m.units=[m.p];m.boxes=[]
for(let i=0;i<65;i++)m.update(1/60,{KeyW:true})
assert(events.length>=2&&events[0].endsWith('-L')&&events[1].endsWith('-R'))
console.log('Mode-specific maps, 20 freely paired presets, persistent AI profiles, occlusion, 24 verified takes and placement rhythm passed.')
