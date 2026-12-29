import {loadout,hotKey,nextKey,cycleChoice} from '../dist/loadout.js?v=2.22.23'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.23'
import {sideName,checkMatch,stations} from '../dist/matches.js?v=2.22.23'
import {Tape,action as drive} from '../dist/tape.js?v=2.22.23'
// Drive the shipped key events, round boundary and result handlers. Only DOM,
// pointer lock, rendering and persistent storage are stubs.
const code=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8')
const section=(a,b)=>code.slice(code.indexOf(a),code.indexOf(b,code.indexOf(a)))
function boot(team){
 const events={},tap=(kind,code,repeat=false)=>{
  let prevented=false
  events[kind]({code,repeat,ctrlKey:kind==='keydown'&&code.startsWith('Control'),preventDefault(){prevented=true}})
  return prevented
 }
 const dom={style:{},dataset:{},querySelector(){return this},hidden:false}
 const stub={editGun(){},event(){},stop(){},music(){},ambient(){},enter(){},leave(){}}
 const w={addEventListener(k,f){events[k]=f}},d={querySelector:()=>dom}
 const cfg={team,seed:4884,format:2,kit:0,sidearm:3}
 const bind=new Function('window','document','Round','cfg','sideName','checkMatch','Tape','drive','stub','dom','loadout','hotKey','nextKey','cycleChoice',`
 let keys={},touches=new Map(),edgeTurn=0,mode='fight',dialog='',watching=null,recording=new Tape(cfg),previous,chosen=null,locked=false
 const redeploy=stub,hud=stub,view=stub,sfx=stub,loop=stub,touch=false,$=()=>dom
 const stats={byMode:[{},{},{played:0,wins:0,downs:0}],played:0,wins:0,points:0,downs:0,assists:0,deaths:0,seconds:0}
 const note=()=>{},sync=()=>{},show=id=>dialog=id
 const timers=[],setTimeout=(fn,delay)=>timers.push({fn,delay})
 const round=new Round(cfg,roundEvent)
 stub.choose=id=>recording.action(round,id)
 ${section('const issue=','const waiting=')}
 const waiting=()=>mode==='fight'&&round.p.hp<=0
 ${section('function clearInput(', 'function lock(')}
 ${section('function finish()', 'function renewCanvas()')}
 ${section("window.addEventListener('keydown'", "window.addEventListener('blur'")}
 return {r:round,touches,stats,timers,finish,get keys(){return keys},get dialog(){return dialog},get mode(){return mode},tick(n=1){
 const step=1/60
 for(let j=0;j<n;j++){${section('const held=keys.fire;', 'clock-=step')}}
 }}`)
 const sim=bind(w,d,Round,cfg,sideName,checkMatch,Tape,drive,stub,dom,loadout,hotKey,nextKey,cycleChoice)
 sim.down=(key,repeat)=>tap('keydown',key,repeat);sim.up=key=>tap('keyup',key)
 return sim
}
for(const key of ['ControlLeft','ControlRight']){
 const s=boot(0),p=s.r.p
 // A tap shorter than a simulation tick must still latch prone.
 assert.ok(s.down(key));s.up(key);s.tick(30)
 assert.ok(p.flat&&!p.crouched&&s.r.eye<.50)
 assert.ok(s.down(key));s.tick()
 assert.ok(!p.flat&&!p.crouched)
 assert.ok(s.down(key,true));s.tick(32)
 assert.ok(!p.flat&&!p.crouched&&s.r.eye>1.60)
 s.up(key);s.tick()
 assert.ok(!p.flat)
}
{
 const s=boot(0),p=s.r.p
 for(const key of ['KeyZ','KeyX']){
  s.down(key);s.tick();s.up(key);s.tick(15)
  assert.ok(!p.flat&&!p.crouched)
 }
 s.down('KeyW');s.down('ShiftLeft');s.tick(26)
 s.down('KeyC');s.up('KeyC');s.tick()
 assert.ok(p.slideTime>0&&!p.flat)
}
for(const team of [0,1])for(const dead of [true,false]){
 const s=boot(team),r=s.r,p=r.p
 s.down('KeyW')
 if(dead){r.time=5;r.damage(p,r.units[5],150);assert.equal(p.hp,0)}
 r.left=0;checkMatch(r,0);assert(r.pauseLeft>0)
 const z=p.z
 s.tick(40)
 if(!dead)assert(Math.abs(z-p.z)>1,'intermission still accepts movement')
 s.tick(142)
 assert.equal(r.set,2)
 s.down('KeyW',true)
 const start=p.z
 s.tick(35)
 assert(Math.abs(start-p.z)>1,'held W was lost on respawn')
 s.up('KeyW');s.tick(45);assert(p.moving<.001)
 if(dead){
  s.down('KeyD');r.time+=5;r.damage(p,r.units[5],170);s.up('KeyD')
  s.down('KeyA')
 }else{
  s.keys.forward=.78;s.touches.set(9,{k:'stick'})
  s.keys.tap=s.keys.fire=true
 }
 r.left=0;checkMatch(r,0)
 s.tick(215)
 assert.equal(p.hp,100);assert.equal(r.shots,0)
 if(dead){assert(Math.abs(p.x)>1);s.up('KeyA')}
 else {assert(p.moving>2);assert(s.touches.has(9));assert(!s.keys.fire&&!s.keys.tap)}
 r.scores=[6,6];r.sent=true;r.station=stations[0];r.left=0
 s.tick();assert.equal(s.mode,'end');assert.equal(s.dialog,'')
 s.finish();assert.equal(s.timers.length,1);assert.equal(s.timers[0].delay,3000)
 s.timers[0].fn();assert.equal(s.dialog,'end');assert.equal(s.stats.played,1)
 assert.equal(r.over,true);assert.deepEqual(s.keys,{});assert.equal(s.touches.size,0)
}
console.log('Demolition · survivor, spectator, held/released keys, stick and match result passed')

{
 const s=boot(0)
 for(const n of [1,3,2]){
  s.down('Digit'+n);s.tick(25);s.up('Digit'+n);assert.equal(s.r.number,n)
 }
 s.down('Digit4');s.up('Digit4');s.tick();assert.equal(s.r.number,2)
 s.down('KeyF');s.tick(4);s.up('KeyF');assert(s.r.inspectLeft>0)
 s.r.time=5;s.r.damage(s.r.p,s.r.units[5],150)
 s.down('Digit3');s.up('Digit3');assert.equal(s.r.pending.blade,10);s.tick(65)
 s.down('Digit4');s.up('Digit4');assert.equal(s.r.pending.blade,10)
 s.down('Digit3');s.up('Digit3');s.down('Numpad1');s.up('Numpad1')
 assert.equal(s.r.pending.blade,11)
 assert.equal(s.r.pending.kit,13)
 for(const kit of [14,15,6]){
  s.down('Digit1');s.up('Digit1');assert.equal(s.r.pending.kit,kit)
 }
 s.down('Digit2');s.up('Digit2');assert.equal(s.r.pending.secondary,9)
 s.down('Numpad2');s.up('Numpad2');assert.equal(s.r.pending.secondary,5)
 assert.equal(s.r.pending.sidearm,9);assert.equal(s.r.pending.alternate,5)
}
