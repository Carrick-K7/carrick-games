import {AudioEngine,layers} from '../dist/sound.js?v=2.22.14'
import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.14'
import {kits,primaries,galleryItems,cycleCues,surfaceOf} from '../dist/world.js?v=2.22.14'
import {fieldCues} from '../dist/field-cues.js?v=2.22.14'
import {cues} from '../dist/cues.js?v=2.22.14'
import {readFileSync} from 'node:fs'
let state=9414
Math.random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
const events=[]
const start=(kit=5)=>{
 events.length=0
 const r=new Round({kit:0,secondary:5},(type,data)=>events.push({type,...data}))
 r.units=[r.p]
 if(kit===5){r.select(1);ticks(r,20)}
 assert.equal(r.activeKit,kit)
 r.p.z=81;r.aim=true;r.ads=1;r.time=16
 return r
}
function ticks(r,num,fire=false){for(let f=0;f<num;f++)r.update(1/60,{fire})}
assert.deepEqual(primaries.map(i=>kits[i].name),['莫辛纳甘','AK47','AWP','M1 加兰德','PPSH-41','MG42','MP40','QBZ-191','M4A1','AUG A1','MP5K','P90','QBU-191','QBU-88','QJY-201'])
assert.deepEqual(galleryItems,[5,0,2,6,1,7,8,13,14,15,16,17,18,19,20,3,9])
{
 const r=start()
 assert.equal(r.zoom,4.2)
 ticks(r,1,true)
 assert.equal(r.supply[1],4)
 assert.ok(r.cycling&&r.scoped)
 ticks(r,5,true)
 assert.ok(r.scoped)
 ticks(r,19,true)
 assert.ok(!r.scoped)
 ticks(r,90,true)
 assert.equal(r.shots,1)
 assert.ok(!r.cycling&&r.scoped)
 assert.deepEqual(events.filter(e=>e.type==='cycle').map(e=>e.cue),cycleCues.map(c=>c[1]))
 ticks(r,1);ticks(r,1,true)
 assert.equal(r.shots,2)
 r.aim=false;ticks(r,97)
 assert.ok(!r.scoped)
}
{
 const r=start();ticks(r,1,true)
 r.select(0);ticks(r,21);r.select(1);ticks(r,22);ticks(r,1,true)
 assert.equal(r.shots,1)
 ticks(r,44)
 assert.equal(r.cycling,false)
 ticks(r,1,true);r.refill();ticks(r,70)
 assert.ok(!r.reload&&r.reloadQueued)
 ticks(r,13)
 assert.ok(r.reload>0&&!r.reloadQueued)
 ticks(r,155)
 assert.equal(r.supply[1],5)
 assert.equal(r.reserve[1],23)
}
{
 const r=start();r.supply[1]=1;ticks(r,1,true)
 assert.equal(r.supply[1],0);assert.ok(!r.cycling)
 ticks(r,29);assert.ok(r.reload>0)
 ticks(r,Math.ceil(r.loadPlan.span*60));assert.equal(r.supply[1],5)
 assert.equal(events.filter(e=>e.type==='cycle').length,0)
}
for(const [type,surface] of [['crate','timber'],['container','metal'],['car','metal'],['block','stone'],['ground','dirt']]){
 const r=start();r.boxes=[]
 assert.equal(surfaceOf(type),surface)
 if(type==='ground')r.p.pitch=-.5
 else r.boxes.push({type,minX:-3,maxX:3,minZ:70,maxZ:72,x:0,z:71,w:6,d:2,h:4,top:4,y:0,hp:Infinity})
 r.fire()
 const shot=events.find(e=>e.type==='shot')
 assert.equal(shot.surface,surface)
 assert.ok(shot.wall)
}
for(const [kit,pitch,head,kill] of [[0,-.02,false,false],[5,-.02,false,true],[5,0,true,true]]){
 const r=start(kit),b={...r.p,i:16,x:0,z:58.6,team:1,immune:0}
 r.units.push(b);r.p.pitch=pitch;r.fire()
 const hit=events.find(e=>e.type==='hit')
 assert.ok(hit.direct&&Number.isFinite(hit.at.x))
 assert.equal(hit.head,head)
 assert.equal(hit.kill,kill)
 assert.ok(b.impactPower>0)
}
assert.equal(kits.length,21)
assert.deepEqual(kits.slice(10).map(k=>k.name),['蝴蝶刀','爪子刀','RPG-7','QBZ-191','M4A1','AUG A1','MP5K','P90','QBU-191','QBU-88','QJY-201'])
for(const i of [...galleryItems,4])assert.ok(cues.entries['fire'+layers[i]].length>=3)
for(const key of ['metal','stone','timber','dirt','hit','precision','down','field','open','short','long','foot','boom',...cycleCues.map(c=>c[1])])assert.ok(cues.entries[key]?.length,key)
// The QBZ has a layered attack and an independent tail. Every sound must
// also be available on the first play through the compact bank.
{
 const rig=new AudioEngine({volume:70}),calls=[]
 rig.duck=()=>{};rig.bank={}
 rig.voice=(key,volume,at,pan,pitch)=>{
  assert(cues.entries[key]&&fieldCues[key]&&volume>0&&Number.isFinite(at+pan+pitch),key)
  calls.push(key)
 }
 rig.direct(13,null,0)
 assert.deepEqual(calls,['fire0','fire1','trail8'])
 calls.length=0
 rig.direct(13,null,.4,{suppressed:true})
 assert.deepEqual(calls,['fire0','clasp','trail8'])
 calls.length=0
 rig.distant(13,20,.3,false,1)
 assert.deepEqual(calls,['fire0','trail8'])
 const signatures=new Set()
 for(const id of [13,14,15,16,17,18,19,20]){
  calls.length=0;rig.direct(id,null,id)
  assert.equal(calls.length,3)
  assert.equal(calls[0],'fire'+layers[id]);assert.match(calls[1],/^fire/);assert.match(calls[2],/^trail/)
  signatures.add(calls.join('/'))
  const [body,,tail]=calls
  calls.length=0;rig.direct(id,null,id+.4,{suppressed:true})
  assert.deepEqual(calls,[body,'clasp',tail])
  calls.length=0;rig.distant(id,17,.2,true,id+.7)
  assert.deepEqual(calls,[body,tail])
 }
 assert.equal(signatures.size,8)
}
let last=0
const all=Object.values(cues.entries).flat().sort((a,b)=>a[0]-b[0])
for(const [at,len] of all){
 assert.ok(at>=last&&len>0&&at+len<=cues.seconds+.00001)
 last=at+len
}
assert.ok(readFileSync(new URL('../dist/art/harbor.mp3',import.meta.url)).length>800000)
console.log('Verified single-shot, scope, animation cues, cancel, swap, reload, contact types and',all.length,'sound regions.')
