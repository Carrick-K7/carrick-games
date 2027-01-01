import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {AudioEngine} from '../dist/sound.js?v=2.22.62'
import {cues} from '../dist/cues.js?v=2.22.62'
import {kits,galleryItems,cycleCues} from '../dist/world.js?v=2.22.62'
import {secondaries} from '../dist/loadout.js?v=2.22.62'
import {cuesForLoad} from '../dist/handling.js?v=2.22.62'
import {Round} from '../dist/sim.js?v=2.22.62'
const dir=new URL('../tools/stems/foley/',import.meta.url)
const src=JSON.parse(readFileSync(new URL('sources.json',dir)))
const credits=readFileSync(new URL('../dist/art/AUDIO-CREDITS.txt',import.meta.url),'utf8')
for(const [file,{sha256,source_url,license_url,creator}] of Object.entries(src)){
 assert.equal(createHash('sha256').update(readFileSync(new URL(file,dir))).digest('hex'),sha256)
 for(const s of [source_url,license_url,creator])assert.ok(credits.includes(s),s)
}
let count=0,unique=new Set()
const compare=(expected,actual)=>{
 assert.equal(expected.length,actual.length)
 expected.forEach(([name,at],i)=>{
  assert.equal(name,actual[i][0]);assert(Math.abs(at-actual[i][1])<1/60+.0001,name)
 })
}
for(const id of galleryItems){
 const rig=new AudioEngine({volume:80})
 let trace=[],t=0
 const simulate=(type,e)=>{if(['hand','load','loaded','cycle'].includes(type))rig.event(type,e,r)}
 const side=secondaries.includes(id)
 const r=new Round({kit:side?0:id,secondary:side?id:3,seed:58},simulate)
 r.units=[r.p]
 if(side){r.select(1);for(let i=0;i<20;i++)r.update(1/60,{})}
 assert.equal(r.activeKit,id)
 r.supply[r.mag]=0
 rig.ctx={get currentTime(){return t},state:'running'};rig.bank={}
 rig.voice=(key,vol,time,pan,rate)=>{
  if(!key.startsWith('cycle')&&!key.startsWith('load')&&!['sleeve','empty6'].includes(key))return
  assert.equal(rate,1);assert.ok(cues.entries[key],key)
  trace.push([key,time])
  if(key!=='sleeve'&&key!=='empty6'){
   assert.equal(cues.entries[key].length,2)
   for(const [s,length]of cues.entries[key]){assert(s>0&&s+length<cues.seconds);unique.add(s)}
  }
 }
 rig.previewHands(id,'load',0)
 const expected=trace;trace=[]
 rig.cancelHands();r.refill()
 for(let n=1;n<=Math.ceil(r.loadPlan.span*60)+3;n++){t=n/60;r.update(1/60,{})}
 compare(expected,trace);count++
 if(kits[id].bolt){
  t=0;rig.cancelHands();trace=[]
  rig.previewHands(id,'cycle',0)
  const beats=trace;trace=[]
  rig.cancelHands();r.fire()
  for(let n=1;n<=90;n++){t=n/60;r.update(1/60,{})}
  compare(beats,trace);count++
 }
}
assert.equal(count,19);assert.equal(unique.size,88)
assert.equal(cuesForLoad.length,6);assert.equal(cycleCues.length,4)
for(const key of ['switch','cancelHands','death','set','respawn','end']){
 const s=new AudioEngine({mute:true})
 const hand={hand:true},other={}
 s.active=new Set([hand,other]);s.fade=v=>{v.cut=true}
 s.event(key,{},{});assert(hand.cut&&!other.cut)
}
console.log(Object.keys(src).length,'verified takes,',count,'matching armory and gameplay timelines,',unique.size,'separate cuts, cancellation passed')
