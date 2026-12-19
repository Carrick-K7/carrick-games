import {dist,free} from './world.js?v=2.7.0'

// Reuse the newly opened cells of the existing navigation grid. Do not
// attract distant actors or empty an already occupied objective.
export function newOpening(round,box){
 const {nav,zone}=round
 if(box.type!=='panel'||!box.dead||Math.abs(box.z-zone.z)>22)return
 const centre=Math.round(box.z)
 const columns=[]
 for(let x=Math.ceil(box.minX+.48);x<=box.maxX-.48;x++){
  if(![-1,0,1].every(d=>nav.grid[nav.idx(x,centre+d)]))continue
  if(![-1.17,-.52,0,.52,1.17].every(d=>free(round.boxes,x,box.z+d,.34)))continue
  columns.push(x)
 }
 if(!columns.length)return
 const offers=[]
 for(const a of round.units){
  if(!a.i||a.hp<=0||a.entry||a.ride||a.y>.34||!a.goal)continue
  const side=Math.sign(a.z-box.z),dz=Math.abs(a.z-box.z),distance=dist(a,box)
  if(dz<.6||distance>17||!side||Math.abs(a.x-box.x)>10.5)continue
  const gain=(box.z-a.goal.z)*side,toward=(box.z-zone.z)*side
  if(gain<.5&&toward<.6)continue
  if(dist(a,zone)<zone.r&&dist(zone,box)>zone.r+.3)continue
  let best
  for(const x of columns){
   const near={x,z:centre+side},far={x,z:centre-side}
   const path=nav.flow(near)[nav.idx(a.x,a.z)]
   if(path>distance+4.5||path>19)continue
   const score=path+Math.abs(x-a.x)*.18+Math.abs(x-box.x)*.32+(gain<.5?2.2:0)
   if(!best||score<best.score)best={a,side,near,far,score}
  }
  if(best)offers.push(best)
 }
 // The leading pair takes the gap. Everyone else keeps their lane.
 offers.sort((l,r)=>l.score-r.score)
 for(const [i,o]of offers.filter(o=>o.side===offers[0].side).slice(0,2).entries()){
  const {a,side,near,far}=o
  a.entry={box,side,near,far,phase:round.phase,until:round.time+Math.min(8,3.2+o.score*.34),crossing:false}
  a.goal=near;a.plan=9;a.stance=0
  if(i&&columns.length>1&&near.x===offers[0].near.x){
   near.x=far.x=columns.find(x=>x!==near.x)
  }
 }
}
export function followOpening(round,a){
 const m=a.entry
 if(!m)return
 const delta=(a.z-m.box.z)*m.side
 if(m.phase!==round.phase||round.time>m.until||delta<-.83||a.blocked>.6||a.hp<=0){
  a.entry=null;a.plan=0
  return
 }
 if(!m.crossing&&((Math.abs(a.x-m.near.x)<.66&&delta<1.82)||delta<.3)){
  m.crossing=true
  a.goal=m.far
 }
}
