import {dist,clear,free} from './world.js?v=2.22.40'
import {deckAt} from './layout.js?v=2.22.40'

// All starts stay in surveyed yards. Never use the nearest arbitrary walkable
// cell, which can wrap around the building into an exposed street.
const seats=new WeakMap()
export function positions(anchor){
 if(!seats.has(anchor)){
  const [x,z]=anchor
  const rows=[0,-2,2,-4,4],cols=[0,-2,2,-4,4,-6,6]
  seats.set(anchor,rows.flatMap(dz=>cols.map(dx=>({x:x+dx,z:z+dz}))))
 }
 return seats.get(anchor)
}
export function deploy(r,a,initial){
 const def=a.team!==r.attack
 const anchor=r.rules.bases?.[a.team]??(def?r.zone.north:r.zone.south),pads=positions(anchor)
 if(initial&&!a.i)return pads[0]
 const lane=a.i?r.routeIndex(a):1,routeX=r.rules.bases?r.zones[(a.i+2)%3].z:r.zone.routes[lane][0]
 const offset=Math.floor(r.random()*pads.length)
 let chosen=null,best=-Infinity
 for(let i=0;i<pads.length;i++){
  const p=pads[(offset+i)%pads.length]
  if(!free(r.boxes,p.x,p.z,.55)||deckAt(p.x,p.z)>.01)continue
  if((r.vehicle.hp>0||r.vehicle.wreck)&&dist(p,r.vehicle)<3.45)continue
  let value=r.rand(0,4)-Math.min(40,Math.abs((r.rules.bases?p.z:p.x)-routeX))*.115
  let friend=6
  for(const b of r.units){
   if(a===b||!(b.hp>0))continue
   const d=dist(p,b)
   if(b.team===a.team)friend=Math.min(friend,d)
   else if(!initial){
    if(d<20)value-=(20-d)*6
    if(d<120&&clear(r.boxes,b,p,b.y+1.52,1.52))value-=132+Math.max(0,72-d)
   }
  }
  value+=friend*1.14-(friend<1.41?1000:0)
  if(value>best){chosen=p;best=value}
 }
 return chosen||pads[0]
}
