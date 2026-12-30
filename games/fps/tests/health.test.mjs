import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {Round} from '../dist/sim.js?v=2.22.42'
import {Interface} from '../dist/hud.js?v=2.22.42'

Object.assign(globalThis,{innerWidth:1330,innerHeight:820,devicePixelRatio:1,Path2D})
let layers=0
globalThis.document={createElement:()=>{layers++;return createCanvas(1,1)}}
const hud=new Interface(createCanvas(1,1),false),c=hud.c
const view={project:()=>[0,0,false]}
const panel=[],print=c.fillText
c.fillText=function(text,...args){
 if(this.getTransform().e>innerWidth*.8)panel.push(String(text))
 print.call(this,text,...args)
}
function draw(r,touch=false){
 hud.touch=touch
 panel.length=0
 const camera=[r.p.yaw,r.p.pitch,r.ads]
 hud.draw(r,view,16,{})
 assert.deepEqual([r.p.yaw,r.p.pitch,r.ads],camera)
 assert.equal(c.getImageData(665,410,1,1).data[3],0)
 return c.getImageData(5,410,1,1).data[3]
}
for(const format of [0,1,2,3]){
 const r=new Round({format,seed:701})
 r.time=8
 const normal=draw(r)
 r.p.hp=37;r.p.lastDamage=7
 const wounded=draw(r)
 assert.deepEqual(panel.filter(s=>/^[1-4]$/.test(s)),['1','2','3'])
 assert.equal(panel.includes('5  RPG'),format===0)
 assert.equal(panel.includes('37'),format===2)
 assert.equal(wounded>normal,format!==2)
 draw(r,true)
 assert.equal(panel.includes('37'),format===2)
 r.p.flat=true
 draw(r)
 assert(panel.some(s=>s.includes('Ctrl 起身')))
}

assert.equal(layers,1,'Reuse one breathing mask across modes')
assert.equal(hud.wound.width,384)
assert.equal(hud.wound.height,384)
// Observe the HUD against the simulation's five-second recovery delay.
// The edge pulses before healing, then clears as the actual hit points return.
const r=new Round({format:0,seed:701}),enemy=r.units.at(-1)
r.time=7;r.units=[r.p]
const clear=draw(r)
r.damage(r.p,enemy,76)
const after=frames=>{
 for(let i=0;i<frames;i++)r.update(1/60,{})
 return draw(r)
}
const immediate=draw(r),inhale=after(56),exhale=after(49),next=after(55)
assert(immediate>inhale&&inhale>exhale&&next>exhale&&exhale>clear)
after(139);assert.equal(r.p.hp,24)
const recovering=after(151)
assert(r.p.hp>24&&r.p.hp<100&&clear<recovering&&recovering<exhale)
assert.equal(after(150),clear)
assert.equal(r.p.hp,100)

r.enter();assert(r.p.ride)
r.vehicle.hp=165;r.p.hp=37
assert.equal(draw(r),clear)
assert(panel.includes('装甲')&&panel.includes('50')&&!panel.includes('37'))
console.log('Demolition health, breathing and recovery, three slots, prone prompt and separate armour passed')
