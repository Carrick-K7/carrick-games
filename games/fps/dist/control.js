import {halls} from './layout.js?v=2.22.34'
import {galleries} from './gallery.js?v=2.22.34'
import {dist,clamp} from './world.js?v=2.22.34'

// All three objectives are live at once. Immutable surveyed positions are
// separate from match state, including for a replay inside the same scene.
export const control={
 title:'占领',size:16,cap:300,seconds:480,tickets:0,interval:2,
 detail:'三处据点同时开放，两层都能占领。独占中立点 6 秒即可升旗，夺取敌点要先用 4 秒降旗。每守住一处，每 2 秒得 1 分。交战双方都在圈内时暂停占领和计分。先到 300 分或 8 分钟结束时领先的一方获胜。',
 bases:[[-80,-10],[70,-13]],
 zones:halls.slice(0,3).map(({id,x,z},i)=>({
  id:'ABC'[i],site:['repair','transfer','office'][i],room:id,
  label:['西侧维修库','转运大厅','港务中心'][i],x,z,r:[10,11,9.6][i]
 }))
}
export const within=(a,q)=>a.hp>0&&a.y<6.1&&dist(a,q)<q.r
export function startControl(r){
 r.zones=control.zones.map(q=>({...q,owner:-1,challenger:-1,fill:0,counts:[0,0],contested:false,earning:false}))
 r.held=[0,0];r.tick=0;r.local=null
}
// Empty zones retain their flag. Partial progress recedes when abandoned.
// An enemy must lower a flag before being able to raise its own.
function advancePoint(r,q,dt){
 const [a,b]=q.counts
 q.contested=!!(a&&b)
 if(q.contested)return
 const team=a?0:b?1:-1
 if(team<0||team===q.owner){
  q.fill=Math.max(0,q.fill-dt*(team<0?.12:.45))
  if(!q.fill)q.challenger=-1
  return
 }
 if(q.challenger>=0&&team!==q.challenger){
  const reverse=Math.min(dt,q.fill*4)
  dt-=reverse;q.fill=Math.max(0,q.fill-reverse/4)
  if(q.fill>1e-7)return
  q.fill=0
 }
 q.challenger=team
 if(q.owner!==-1){
  const lower=(1-q.fill)*4
  if(dt+1e-7<lower){q.fill+=dt/4;return}
  dt=Math.max(0,dt-lower);q.fill=0;q.owner=-1
  r.event('control',{id:q.id,label:q.label,team,neutral:true})
 }
 q.fill+=dt/6
 if(q.fill<1-1e-7)return
 q.owner=team;q.challenger=-1;q.fill=0
 for(const u of r.units)if(u.team===team&&within(u,q))u.captures++
 r.event('control',{id:q.id,label:q.label,team,neutral:false})
}
export function updateControl(r,dt){
 if(r.over)return
 r.local=null
 for(const q of r.zones){
  q.counts[0]=q.counts[1]=0
  for(const a of r.units)if(within(a,q)){
   q.counts[a.team]++
   if(a===r.p)r.local=q
  }
 }
 // Resolve both totals on the same beat. Split at two-second boundaries so
 // that a long simulation step never gives retroactive credit for a capture.
 do{
  const step=Math.min(dt,control.interval-r.tick)
  r.held[0]=r.held[1]=0
  for(const q of r.zones){
   advancePoint(r,q,step)
   q.earning=q.owner>=0&&!q.counts[1-q.owner]
   if(q.earning)r.held[q.owner]++
  }
  r.tick+=step;dt-=step
  if(r.tick+1e-7>=control.interval){
   r.tick=0
   for(let t=0;t<2;t++)r.scores[t]=Math.min(control.cap,r.scores[t]+r.held[t])
   if(Math.max(...r.scores)>=control.cap)break
  }
 }while(dt>1e-7)
 const [blue,red]=r.scores
 if(Math.max(blue,red)>=control.cap||r.left<=1e-7)r.end(blue===red?-1:blue>red?0:1)
}

// Three small garrisons keep a route to each building open. The remaining
// squads respond to contested flags and can rotate after securing their own.
function assign(r,a){
 const team=a.team,slot=a.i%16
 if(slot>=1&&slot<=9)return r.zones[(slot-1)%3]
 let best=-Infinity,next
 for(const q of r.zones){
  let inbound=0
  for(const u of r.units)if(u!==a&&u.hp>0&&u.team===team&&u.objective===q)inbound++
  const need=q.counts[1-team]-q.counts[team]
  const rating=(q.owner!==team?5:0)+(q.contested?3:0)+clamp(need,-1,3)
    -inbound*1.53-dist(a,q)*.038+(a.objective===q?1.7:0)+r.rand(0,.92)
  if(rating>best){best=rating;next=q}
 }
 return next
}
export function planControl(r,a){
 const q=a.objective=assign(r,a)
 const slot=a.i%16
 a.stage=r.phase;a.lane=q.room;a.blockedLane=false
 a.arrived=dist(a,q)<q.r+2
 const high=slot>=4&&slot<=6
 const idx=(a.i+a.team*2+a.deaths)%5
 if(high){
  const targets=galleries[q.room].targets
  a.goal=targets[idx]
 }else{
  const offsets=[[0,0],[2,-2],[-2,2],[0,-3],[0,3],[-3,0],[3,0],[2,1],[-1,-2]]
  const n=(slot+3*a.team+a.deaths+(a.arrived&&a.goal?Math.floor(r.random()*offsets.length):0))%offsets.length
  for(let j=0;j<offsets.length;j++){
   const [dx,dz]=offsets[(n+j)%offsets.length],x=q.x+dx,z=q.z+dz
   if(r.nav.grid[r.nav.idx(x,z)]){a.goal={x,z,y:0};break}
  }
 }
 a.plan=high?6:r.rand(3.1,5.1)
}
