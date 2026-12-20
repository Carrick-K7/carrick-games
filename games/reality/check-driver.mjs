import assert from 'node:assert/strict'
import {gearLabel,shiftGear,shiftKey,pedals,mouseMotion} from './dist/driver.js'
import {busCall,stationName} from './dist/announcements.js'
import {driveSound} from './dist/sg-sound.js'
import {updateControls} from './dist/controls.js'
import {createCanvas} from '@napi-rs/canvas'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {indicate,updateIndicators}=await import('./dist/sg-service.js')

for(const spec of ['bus','e200','taxi','jazz','carrera',0,1,2,3,4,5]){
 const c={v:0,steer:0,...(typeof spec==='string'?{spec}:{model:spec,bus:spec===5?{}:null})}
 assert.equal(pedals(c,true,false),1)
 assert.equal(gearLabel(c),'1')
 assert.equal(pedals(c,true,true),0)
 assert.equal(pedals(c,false,true),0)
 c.v=2;shiftGear(c,-1)
 assert.equal(gearLabel(c),'N')
 assert.equal(pedals(c,true,false),0)
 assert(shiftGear(c,-1));assert.equal(c.gear,0)
 c.v=0;shiftGear(c,-1)
 assert.equal(gearLabel(c),'R')
 assert.equal(pedals(c,true,false),-1)
 assert.equal(pedals(c,false,true),0)
 c.v=-2;shiftGear(c,1)
 assert(shiftGear(c,1));assert.equal(c.gear,0)
 c.v=0;shiftGear(c,1);shiftGear(c,1)
 assert.equal(gearLabel(c),'2')
 assert(pedals(c,true,false)>0&&pedals(c,true,false)<1)
 assert.equal(updateControls(c,.1).gear,'2')
 c.v=19;assert(shiftGear(c,-1));assert.equal(c.gear,2)
 c.v=0
 for(let i=0;i<11;i++)shiftGear(c,1)
 assert([5,6,8,9].includes(c.gear))
 c.v=3
 assert(Number.isFinite(driveSound(c).rpm))
}
for(const side of ['Left','Right']){
 assert.equal(shiftKey({code:'Shift'+side}),1)
 assert.equal(shiftKey({code:'Control'+side,ctrlKey:true}),-1)
 assert.equal(shiftKey({code:'Shift'+side,repeat:true}),0)
}
assert.equal(shiftKey({code:'KeyW',ctrlKey:true}),0)
const listeners={}
const motion=mouseMotion({addEventListener:(event,fn)=>listeners[event]=fn})
assert.deepEqual(motion.delta({clientX:10,clientY:10}),[0,0])
assert.deepEqual(motion.delta({clientX:14,clientY:5}),[4,-5])
listeners.pointerleave()
assert.deepEqual(motion.delta({clientX:514,clientY:55}),[0,0])
const c={h:3,steer:0},b={auto:false}
indicate(c,1);assert(c.flash)
updateIndicators(c,b,.46);assert(!c.flash)
c.h=-3.13;updateIndicators(c,b,.45);assert(c.flash)
c.steer=.45;c.h=-2.51;updateIndicators(c,b,.1);assert.equal(c.blink,1)
c.steer=0;updateIndicators(c,b,.1);assert.equal(c.blink,0)
indicate(c,-1);c.h-=.67;updateIndicators(c,b,.05);assert.equal(c.blink,0)
const trip={list:[{name:'Boon Lay Int'},{name:'Opp Blk 71'}],index:0,served:0}
assert.equal(busCall(trip,0,null).action,'stop')
assert.equal(busCall(trip,0,0),undefined)
trip.index++
assert.deepEqual(busCall(trip,0,0),{action:'go',name:'Opp Blk 71'})
assert.equal(stationName('Opp Blk 71'),'Opposite Block 71')
assert.equal(stationName('Boon Lay Int'),'Boon Lay Interchange')
console.log('Controls, gears, indicators and stop calls passed')
