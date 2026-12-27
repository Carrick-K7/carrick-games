import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {db} from './qa/vehicles-scene.mjs'
import {drivingDeck,distTo} from './dist/sg-net.js'
import {recordArc,drawPedals,wheelRoll,wheelAngle} from './dist/sg-running.js'
import {pedals,shiftGear} from './dist/driver.js'
import {driveSound} from './dist/sg-sound.js'
import {frameDuration} from './dist/journey.js'
const {drive}=await import('./dist/sg-service.js')
const {abs,hypot,atan2,min,max,tan}=Math
const round=n=>+n.toFixed(4)
const expected={e200:7.5,carrera:4.1,jazz:9.6,taxi:10.6}
const coaches=['B9TL','A95','A95-3','A22','Citaro','K230UB','BC12A04','LCK6126EVG']
// Flat, uninterrupted test section in the game, without surrounding traffic.
// 100 and 120 km/h are virtual test speeds, not a road speed recommendation.
const way=106059,w=db.roads[way],j=w[5].findIndex((x,j)=>!(j%2)&&abs(x+22194.3)<.05)
assert(j>=0)
assert.equal(db.names[w[4]],'Tuas South Boulevard')
const [x,z,X,Z]=w[5].slice(j,j+4),len=hypot(X-x,Z-z)
assert(len>620)
const u=(X-x)/len,v=(Z-z)/len,left=w[1]*.05*(1-1/w[2])
const start={x:x+u*20+v*left,z:z+v*20-u*left,h:atan2(u,-v),elev:.073}
const report={way,start,runs:[],expected}
function measure(model,frames){
 const bus=coaches.includes(model),c={...start,spec:bus?'bus':model,model:bus?model:null,travel:0,steer:0,v:0,door:0}
 const speeds=bus?[10,30,50,60]:model==='taxi'?[30,60,80,100,120]:[30,60,100]
 let t=0,i=0,brakeAt,gear=1
 const result={model,frames,times:{},shifts:[]}
 while(t<30){
  const frame=frames[i++%frames.length]
  let dt=frameDuration(t*1000,t*1000+frame)
  while(dt>1e-9){
   const step=min(.028,dt),braking=brakeAt!=null
   // The test driver shifts via the same manual interlocks as Shift/Ctrl.
   if(!braking&&pedals(c,true,false)<1){
    assert.equal(shiftGear(c,1),'')
    assert.equal(c.gear,++gear)
    result.shifts.push(round(c.v*3.6))
   }
   const throttle=pedals(c,true,braking)
   const speed=c.v*3.6
   assert.equal(drive(c,step,throttle,0,braking),undefined)
   assert.equal(c.throttle,throttle)
   assert.equal(c.brake,braking)
   const r=drivingDeck(c.x,c.z,c.elev-.073,c.h)
   assert(r&&r.s[0]===way&&r.elev===0)
   assert(abs(distTo(start,c)-c.travel)<1e-6)
   for(const mark of speeds)if(speed<mark&&c.v*3.6>=mark){
    const f=(mark-speed)/(c.v*3.6-speed)
    result.times[mark]=round(t+step*f)
    if(mark===speeds.at(-1)){
     brakeAt={t:t+step,travel:c.travel}
     result.launchMetres=round(c.travel)
     result.brakeFrom=round(c.v*3.6)
    }
   }
   t+=step;dt-=step
   if(braking&&c.v===0){
    result.brakeSeconds=round(t-brakeAt.t)
    result.brakeMetres=round(c.travel-brakeAt.travel)
    assert.deepEqual(Object.keys(result.times).map(Number),speeds)
    if(bus){
     assert(result.times[10]>1&&result.times[10]<3)
     assert(result.times[60]>7&&result.times[60]<18)
     assert(result.brakeMetres>12&&result.brakeMetres<28)
    }else{
     assert(abs(result.times[100]-expected[model])<.08,model+' '+result.times[100])
     if(model==='taxi')assert(abs(result.times[120]-result.times[80]-8.3)<.07)
    }
    return result
   }
  }
 }
 assert.fail(model+' timed out')
}
for(const model of [...Object.keys(expected),...coaches]){
 for(const frames of [[1000/12],[1000/30],[1000/60],[11,17,243,66,571,9]]){
  const r=measure(model,frames)
  report.runs.push(r)
  if(frames[0]===1000/60)console.log(model,r.times,'brake',r.brakeFrom,r.brakeMetres,'m')
 }
}
// Turn right through 90 degrees and reverse the manoeuvre. The outside
// wheel travels farther, while the inside wheel steers more sharply.
for(const [track,base,radius] of [[.777,2.7,.316],[1.108,5.92,.498],[.796,2.45,.335]]){
 const c={travel:0,pitch:.08}
 const d=12,a=Math.PI/2
 c.travel+=d;recordArc(c,d,a,base)
 assert(abs((wheelRoll(c,track,radius,false)-wheelRoll(c,-track,radius,false))*radius-2*track*a)<1e-8)
 assert(wheelRoll(c,track,radius,true)<wheelRoll(c,track,radius,false))
 const inner=wheelAngle(.31,base,track),outer=wheelAngle(.31,base,-track)
 assert(inner>.31&&outer<.31&&abs(base/tan(outer)-base/tan(inner)-2*track)<1e-8)
 c.travel-=d;recordArc(c,-d,-a,base)
 for(const x of [track,-track])for(const front of [false,true])assert(abs(wheelRoll(c,x,radius,front)-c.pitch)<1e-8)
}
const pedalZ=(brake,throttle)=>{
 const z=[]
 drawPedals({brake,throttle},[0,1],[.38,.85,-.44],(_,x,y,z)=>[x,y,z],(m,x,y,t)=>z[m]=t)
 return z
}
const rest=pedalZ(false,0),gas=pedalZ(false,1),stop=pedalZ(true,1)
assert(gas[0]===rest[0]&&gas[1]<rest[1]&&stop[0]<rest[0]&&stop[1]===rest[1])
// The two electric buses get a low-speed approach tone, motor-only launch
// and extra drag in gear. Brake pressure overrides throttle and regen is
// silent once stationary. Send the entire 40 Hz trace to the real audio mix.
report.driveCycles=[]
for(const model of ['A22','BC12A04','LCK6126EVG']){
 const c={...start,spec:'bus',model,travel:0,steer:0,v:0,door:0,gear:1},ev=model!=='A22'
 const dt=.025,audio=[]
 const cycle={model}
 for(let i=0;i<400;i++){
  const accel=i>=30&&i<250,braking=i>=320
  if(accel&&pedals(c,true,false)<1)assert.equal(shiftGear(c,1),'')
  assert.equal(drive(c,dt,pedals(c,accel,braking),0,braking),undefined)
  const {motor,combustion,regen,approach}=driveSound(c)
  assert.equal(motor,+ev);assert.equal(combustion,+!ev)
  if(accel||!ev||!c.v)assert.equal(regen,0)
  if(c.v>6.1||!ev||!c.v)assert.equal(approach,0)
  if(c.v>1&&c.v<4.4&&ev)assert.equal(approach,1)
  if(i===249){
   const neutral={...c,gear:0},coast={...c}
   drive(neutral,dt,0,0,false);drive(coast,dt,0,0,false)
   cycle.liftDrag=round((neutral.v-coast.v)/dt)
   assert.equal(driveSound(neutral).regen,0)
   if(ev)assert(cycle.liftDrag>.4&&cycle.liftDrag<1)
   else assert.equal(cycle.liftDrag,0)
   cycle.speed=round(c.v*3.6)
  }
  if(i===250&&ev)assert(regen>.4)
  if(i===320&&ev)assert.equal(regen,1)
  audio.push([c.v,c.brake,false,c.throttle,c.gear])
 }
 assert.equal(c.v,0)
 report.driveCycles.push(cycle)
 if(process.argv[3]){
  const dir=process.argv[3]+'/'+model
  mkdirSync(dir,{recursive:true})
  writeFileSync(dir+'/drive.json',JSON.stringify({model,dt,audio,fps:40,frames:audio.map(()=>null)})+'\n')
 }
}
// Hold a nominal speed via discrete W / release decisions on the same
// 1.17 km road. No position or velocity is corrected after initialisation.
// check-baseline.mjs separately fixes velocity exactly for the clock test.
report.cruise=[]
const [cx,cz,xx,zz]=w[5]
const heading=atan2(xx-cx,cz-zz)
const entry={x:cx+30*Math.sin(heading)-left*Math.cos(heading),z:cz-30*Math.cos(heading)-left*Math.sin(heading),h:heading,elev:.073}
for(const frames of [[1000/12],[1000/30],[1000/60],[8,360,21,715,1720,9,15,380,69,15]]){
 for(const speed of [30,60])for(const spec of ['taxi','bus']){
  const target=speed/3.6
  const c={...entry,spec,model:spec==='bus'?'B9TL':null,steer:0,door:0,gear:spec==='bus'?4:3,v:target,travel:0}
  let clock=0,i=0,elapsed=0,deviation=0
  while(elapsed<60000){
   const next=min(60000,elapsed+frames[i++%frames.length])
   let dt=frameDuration(elapsed,next)
   elapsed=next
   while(dt>1e-9){
    const step=min(.028,dt)
    const gas=pedals(c,c.v<=target,false)
    assert.equal(drive(c,step,gas,0,false),undefined)
    const r=drivingDeck(c.x,c.z,c.elev-.073,c.h)
    assert(r&&r.s[0]===way&&r.elev===0)
    deviation=max(deviation,abs(c.v*3.6-speed))
    clock+=step;dt-=step
   }
  }
  const expected=60*target,error=abs(c.travel-expected)
  assert(abs(clock-60)<1e-6&&error<.01*expected&&deviation<.4)
  assert(abs(distTo(entry,c)-c.travel)<1e-6)
  report.cruise.push({spec,speed,frames,clock:round(clock),metres:round(c.travel),maxKmhDeviation:round(deviation),error:round(error)})
 }
}
console.log('Full drive nominal speed tests',report.cruise.length,'largest error (m)',max(...report.cruise.map(q=>q.error)))
assert.equal(report.runs.length,48)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,1)+'\n')
