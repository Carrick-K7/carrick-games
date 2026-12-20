import {clear,trace,dist} from './world.js?v=2.11.1'
import {deckAt} from './layout.js?v=2.11.1'

// Match-specific equipment, separate from the saved four weapon slots.
export const launcher={name:'RPG-7',weight:8,type:'反装甲',zoom:1.48,single:true,mag:1,interval:2.35,handling:.71}
export const armorHP=330
export const rocketHit=180
export function prepareArmor(r){
 r.rockets=[]
 for(const b of r.boxes)if(b.type==='car')b.armor=b.c?0:armorHP
}
// A disabled APC remains low cover, without another destruction event.
export function damageArmor(v,n){
 v.hp=Math.max(0,v.hp-n)
 if(!v.hp){v.wreck=true;v.v=0}
}
// A continuous, oriented hull test shared by all bullet and rocket paths.
export function hull(v,x,y,z,dx,dy,dz,limit){
 if(!v||(!v.wreck&&v.hp<=0))return limit
 const halfHeight=v.wreck?.79:1.16
 const c=Math.cos(v.yaw),s=Math.sin(v.yaw),rx=x-v.x,rz=z-v.z
 let lo=0,hi=limit
 for(const [o,d,h] of [[rx*c+rz*s,dx*c+dz*s,1.16],[rz*c-rx*s,dz*c-dx*s,2.58],[y-v.y-.05-halfHeight,dy,halfHeight]]){
  if(Math.abs(d)<1e-8){if(Math.abs(o)>h)return limit;continue}
  const u=(-h-o)/d,t=(h-o)/d
  lo=Math.max(lo,Math.min(u,t));hi=Math.min(hi,Math.max(u,t))
  if(hi<lo)return limit
 }
 return lo
}
export function launch(r,a,x,y,z,dir){
 const missile={owner:a,x,y,z,dir,life:2.8}
 r.rockets.push(missile);r.event('rocket',{a,x,y,z,dir})
}
// Only the anti-armour role may launch at the player. It must first commit
// to a visible aim and cannot change the direction of a rocket in flight.
export function trackArmor(r,a,dt,sy){
 const v=r.vehicle
 if(!a.specialist||!r.p.ride||v.hp<=0||a.target!==r.p||a.nextRocket>r.time||r.time<r.p.immune||dist(a,v)<6){
  a.tracking=0;return false
 }
 const dx=v.x-a.x,dy=v.y+1.17-sy,dz=v.z-a.z,len=Math.hypot(dx,dy,dz)
 if(len>58||!clear(r.boxes,a,v,sy,v.y+1.17)){a.tracking=0;return false}
 if(Math.cos(Math.atan2(dx,-dz)-a.yaw)<.95)return true
 a.tracking+=dt
 if(a.tracking>=1.32){
  launch(r,a,a.x,sy,a.z,{x:dx/len,y:dy/len,z:dz/len})
  a.tracking=0;a.nextRocket=r.time+6.8;a.fire=1.1
 }
 return true
}
function strike(r,missile,vehicle){
 const {owner,x,y,z}=missile
 if(vehicle===r.vehicle){
  if(r.p.ride)r.damage(r.p,owner,rocketHit,false,null,'rpg')
  else damageArmor(vehicle,rocketHit)
 }else if(vehicle){
  vehicle.armor=Math.max(0,vehicle.armor-rocketHit)
  if(!vehicle.armor){vehicle.h=1.63;vehicle.top=vehicle.y+vehicle.h}
 }
 if(vehicle&&owner===r.p)r.event('vehicleHit',{destroyed:!(vehicle===r.vehicle?vehicle.hp:vehicle.armor)})
 // Blast may hurt infantry but never applies another hull hit.
 r.explode({x,y,z},owner,vehicle?5.4:4.6,125,'rpgBlast')
}
export function advanceRockets(r,dt){
 for(let i=r.rockets.length-1;i>=0;i--){
  const m=r.rockets[i],{x,y,z,dir:d}=m
  const travel=dt*68,hit={}
  let step=trace(r.boxes,x,y,z,d.x,d.y,d.z,travel,hit)
  const v=r.vehicle
  let vehicle=hit.box?.type==='car'&&hit.box.armor>0?hit.box:null
  const enter=hull(v,x,y,z,d.x,d.y,d.z,step)
  if(enter<step){step=enter;vehicle=v.wreck?null:v}
  if(d.y<0&&-y/d.y<step){step=-y/d.y;vehicle=null}
  m.x+=step*d.x;m.y+=step*d.y;m.z+=step*d.z;m.life-=dt
  if(step<travel||m.y<=deckAt(m.x,m.z,y)){
   r.rockets.splice(i,1);strike(r,m,vehicle)
  }else if(m.life<=0)r.rockets.splice(i,1)
 }
}
