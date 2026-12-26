import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {fleetSpecs} from './dist/sg-coaches.js'
import {doorCount,doorMask,doorProgress,setDoors,stepDoors,servedDoor,doorLeaves,coachLayout,passage} from './dist/sg-doors.js'
const {sin,cos,abs,min,max,hypot}=Math
const rd=n=>Math.round(n*1000)/1000
const widths={A22:2,B9TL:2,A95:2,'A95-3':3,Citaro:2,K230UB:2,BC12A04:3,LCK6126EVG:3}
const report=[]
for(const [model,spec] of Object.entries(fleetSpecs)){
 const plan=coachLayout(model)
 assert.equal(plan.doors.length,widths[model])
 const c={spec:'bus',model,v:1,open:false,door:0}
 assert.equal(doorCount(c),widths[model])
 assert.equal(setDoors(c,0),false)
 assert.equal(c.door,0)
 c.v=0
 assert.equal(setDoors(c,widths[model]),false)
 const each=t=>Array.from({length:widths[model]},(_,j)=>doorProgress(t,j))
 for(const [i,z] of spec.doors.entries()){
  assert(setDoors(c,i))
  assert.equal(doorMask(c),1<<i)
  for(let k=0;k<40;k++){
   const before=c.door
   stepDoors(c,.02)
   assert(c.door>=before)
   assert(each(c).every((q,j)=>q===(j===i?c.door:0)))
   assert.equal(servedDoor(c,{alight:false}),!i&&c.door>.62)
   assert.equal(servedDoor(c,{alight:true}),i>0&&c.door>.62)
  }
  assert.equal(c.door,1)
  const saved=JSON.parse(JSON.stringify(c))
  stepDoors(saved,.04)
  assert.deepEqual(each(saved),each(c))
  assert(setDoors(c,i))
  stepDoors(c,.04)
  assert(c.door>.9&&!c.open,'closing door must retain interlock')
  for(let k=0;k<40;k++)stepDoors(c,.02)
  assert.equal(c.door,0)
  const leaves=doorLeaves(model,i,1)
  assert.equal(leaves.length,model==='A95-3'&&i===2?1:2)
  let sweep=-Infinity,gap=Infinity,passengerGap=Infinity,step=0,last
  const obstacles=[...plan.seats.filter(q=>q.deck===0),...plan.stairs,...plan.wells]
  for(let k=0;k<=100;k++){
   for(const l of doorLeaves(model,i,k/100)){
    const edge=l.x-l.half*abs(sin(l.h))-.04
    sweep=max(sweep,-edge)
    if(i===0)assert(edge>=-1.308)
    if(k===100)gap=min(gap,abs(l.z-z)-l.half*abs(cos(l.h))-.04)
    for(let j=-10;j<=10;j++){
     const x=l.x-sin(l.h)*l.half*j*.1,zz=l.z+cos(l.h)*l.half*j*.1
     for(const a of obstacles){
      const clearance=hypot(max(0,abs(x-a.x)-a.w*.5),max(0,abs(zz-a.z)-a.l*.5))
      assert(clearance>.035,model+' leaf intersects furniture '+i)
     }
    }
   }
  }
  for(let j=0;j<=300;j++){
   const p=passage(model,i,j/300)
   for(const a of obstacles)passengerGap=min(passengerGap,hypot(max(0,abs(p.x-a.x)-a.w*.5),max(0,abs(p.z-a.z)-a.l*.5)))
   for(const l of leaves)for(let k=-30;k<=30;k++){
    const x=l.x-sin(l.h)*l.half*k/30,zz=l.z+cos(l.h)*l.half*k/30
    passengerGap=min(passengerGap,hypot(p.x-x,p.z-zz)-.04)
   }
   if(last)step=max(step,hypot(p.x-last.x,p.y-last.y,p.z-last.z))
   last=p
  }
  assert(gap>.54&&sweep<1.44)
  assert(passengerGap>.265,model+' path crosses a seat, wheel arch, stair or leaf')
  assert(step<.025)
  report.push({model,i,z,leaves:leaves.length,sweep:rd(sweep),opening:rd(2*gap),minimumRadius:rd(passengerGap),step:rd(step)})
 }
 if(model==='A95-3')assert(plan.stairs.length===2&&plan.stairs.every(q=>q.x>0)&&plan.doors[2].rise>0)
 if(spec.electric)assert(plan.doors.every(q=>q.rise===0))
 setDoors(c)
 for(let k=0;k<40;k++)stepDoors(c,.02)
 assert(each(c).every(n=>n===1)&&servedDoor(c,{}))
 setDoors(c)
 for(let k=0;k<40;k++)stepDoors(c,.02)
 assert(each(c).every(n=>n===0))
 const previous={spec:'bus',model,door:1,open:true}
 assert(each(previous).every(n=>n===1))
 setDoors(previous,1)
 for(let k=0;k<40;k++)stepDoors(previous,.02)
 assert(each(previous).every((n,j)=>n===+(j!==1)))
 previous.open=false
 for(let k=0;k<40;k++)stepDoors(previous,.02,true)
 assert(each(previous).every(n=>n===0))
}
console.log(report.length,'entrances',report.length*301,'positions, minimum path radius',min(...report.map(q=>q.minimumRadius)))
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,1)+'\n')
