import assert from 'node:assert/strict';
import {Round} from '../dist/sim.js?v=2.22.45';
import {clear,free,kits,zones,dist,primaries} from '../dist/world.js?v=2.22.45';
import {marksmen} from '../dist/loadout.js?v=2.22.45';
let seed=102;
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const input=(r,t,k={})=>{for(let i=0;i<t*60;i++)r.update(1/60,k)};
function solo(config){
 const r=new Round(config);r.units=[r.p];return r
}
for(const team of [0,1]){
 const r=new Round({team});assert.equal(r.units.length,32);
 for(const side of [0,1])assert.equal(r.units.filter(a=>a.team===side).length,16);
 assert.ok(free(r.boxes,r.p.x,r.p.z,.38));assert.ok(free(r.boxes,r.vehicle.x,r.vehicle.z,1.58));
 r.enter();assert.ok(r.p.ride);
 const z=r.p.z;input(r,1,{KeyW:true});assert.ok(Math.abs(r.p.z-z)>3);
 r.enter();assert.ok(!r.p.ride&&free(r.boxes,r.p.x,r.p.z,.38));
}
for(const id of primaries){
 const slot=marksmen.includes(id)?1:0
 const r=solo(slot?{secondary:id}:{kit:id})
 if(slot){r.select(1);input(r,.5)}
 assert.equal(r.activeKit,id)
 input(r,.3,{fire:true});assert.ok(r.supply[slot]<kits[id].mag);
 r.refill();input(r,4.2);assert.equal(r.supply[slot],kits[id].mag);
 r.select(1-slot);input(r,.5);assert.equal(r.gun.name,slot?'AK47':'毛瑟');
 r.throw();assert.equal(r.grenades.length,0);input(r,.52);assert.equal(r.grenades.length,1);input(r,3);assert.equal(r.grenades.length,1);input(r,2);assert.equal(r.grenades.length,0);
 r.aim=true;input(r,.5);assert.ok(r.ads>.98);
 input(r,.34,{jump:true,KeyW:true});assert.ok(r.p.y>.85);
 input(r,.7);assert.equal(r.p.y,0);
 input(r,1,{KeyC:true});assert.ok(r.eye<1.12)
}
{
 const r=solo({});input(r,3.2,{fire:true});assert.ok(r.reload>0);input(r,2);assert.equal(r.supply[0],kits[0].mag);
 r.p.x=-15.5;r.p.z=58;input(r,1,{KeyW:true});assert.ok(r.p.z>55.25);assert.equal(clear(r.boxes,r.p,{x:-15.5,z:54}),false)
}
{
 const r=new Round({secondary:2}),b=r.units[16]
 r.units=[r.p];r.select(1);input(r,.5);assert.equal(r.activeKit,2)
 r.units.push(b);r.time=4;r.ads=1;r.p.pitch=-.02;
 b.x=0;b.z=r.p.z-8;b.immune=0;r.fire();assert.equal(b.hp,0);assert.equal(r.p.kills,1);
 r.damage(r.p,b,200);assert.ok(r.p.hp===0);input(r,5.2);assert.equal(r.p.hp,100);
 const drum=r.boxes.find(b=>b.type==='drum');r.explode(drum,r.p,7,155);assert.ok(!drum.dead&&!free(r.boxes,drum.x,drum.z))
}
{
 const r=solo({});for(let i=0;i<zones.length;i++){
  Object.assign(r.p,{x:zones[i].x,z:zones[i].z});
  input(r,22);assert.equal(r.phase,i+1)
 }
 assert.ok(r.over&&r.win);assert.equal(r.p.captures,zones.length)
}
{
 const r=solo({team:1});r.tickets=0;r.update(1/60);assert.ok(r.over&&r.win)
}
for(const team of [0,1]){
 const r=new Round({team,level:1});
 let n=0,near=0;
 for(;n<27500&&!r.over;n++){
  r.update(1/30);
  if(!(n%30))for(const a of r.units){
   assert.ok(Number.isFinite(a.x+a.z+a.y+a.hp));
   if(a.i&&dist(a,r.zone)<r.zone.r&&a.team===0)near++;
   assert.ok(Math.abs(a.x)<108.01&&Math.abs(a.z)<230.01)
  }
 }
 assert.ok(r.over);assert.ok(near>0);console.log({team,seconds:r.time|0,phase:r.phase,won:r.win,downs:r.units.reduce((sum,a)=>sum+a.kills,0)})
}
console.log('Round checks passed');
