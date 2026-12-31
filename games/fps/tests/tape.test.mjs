import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.50'
import {Tape,action} from '../dist/tape.js?v=2.22.50'
{
 const t=new Tape({}),r={p:{yaw:0,pitch:0},aim:false}
 t.capture(r,{ControlLeft:true,ControlRight:true,proneTap:true,crouchTap:true,KeyF:true,inspectHold:true,KeyZ:true,KeyX:true,ctrlTap:true})
 assert.equal(t.frames[0][5],(1<<12)|(1<<16)|(1<<20)|(1<<21)|(1<<23)|(1<<24))
}
const check=r=>[r.time,r.left,r.over,r.win,r.shots,r.hits,r.tickets,r.phase,r.progress,r.supply,r.reserve,r.vehicle.hp,r.boxes.filter(b=>b.type==='car').map(b=>b.armor),r.load.y,r.eyeX,r.eye,r.eyeZ,r.units.map(a=>[a.x,a.y,a.z,a.yaw,a.pitch,a.hp,a.kills,a.deaths,a.crouched,a.duck,a.prone,a.lean,a.slideTime])]
for(const team of [0,1]){
 const tape=new Tape({kit:team?5:0,team,level:1,seed:879421+team})
 const live=new Round(tape.cfg),played=new Round(tape.cfg)
 assert.equal(tape.cfg.secondary,team?5:3)
 assert.deepEqual(live.items,[0,tape.cfg.secondary,10])
 for(let i=0;i<1100;i++){
  if(i===5||i===15)action(live,tape,'ride')
  if(i===43)action(live,tape,'side')
  if(i===122)action(live,tape,'load')
  if(i===157)action(live,tape,'main')
  if(i===210){live.p.yaw=-.22;action(live,tape,'toss')}
  live.p.yaw=team*Math.PI+.22*Math.sin(i*.025);live.p.pitch=.02*Math.sin(i*.11)
  if(i===170||i===208)live.aim=!live.aim
  const input={KeyW:i<190,run:i<55,fire:i>75&&i<122,ArrowLeft:i>250&&i<275,jump:i===294,right:.215,forward:-.14,
    KeyC:i===41,crouchTap:i===41||i===100||i===151,KeyQ:i>=110&&i<160,KeyE:i>=160&&i<199,
    ControlLeft:i>=238&&i<270,proneTap:i===285||i===410,ControlRight:i>=380&&i<400}
  tape.capture(live,input)
  live.update(1/60,input)
  Math.random()
  played.update(1/60,tape.read(played,i))
  if(i===70)assert.equal(played.activeKit,tape.cfg.secondary)
  if(i===128)assert.ok(played.p.crouched)
  if(i===170)assert.ok(!played.p.crouched)
  if(i===275||i===405)assert.ok(played.p.flat)
  if(i===285||i===410)assert.ok(!played.p.flat)
  if(i%30===0)assert.deepEqual(check(played),check(live))
 }
 assert.deepEqual(check(played),check(live))
 assert.equal(tape.frames.length,1100)
 assert.equal(live.start,540)
}
console.log('Breakthrough replay matched both teams including posture, vehicles, aim and action timing.')
