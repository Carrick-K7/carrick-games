import {free,clear,trace} from './world.js?v=2.22.60'
import {breakthrough,coast} from './harbour.js?v=2.22.60'
import {deckAt} from './layout.js?v=2.22.60'

import {control,startControl,updateControl} from './control.js?v=2.22.60'
// All match types share the same harbour, streaming set and world simulation.
// Only the spawn line, active objectives, roster and scoring change.
const pier=breakthrough.zones[1],hall=breakthrough.zones[2]
export const formats=[
 {...breakthrough,title:'突破',size:16,detail:'沿东岬港六个据点推进，或守住最后一道防线。进攻方每占领一处就补充时间和增援。'},
 {title:'团队竞技',size:8,seconds:480,cap:60,tickets:0,zones:[hall],
  detail:'在转运大厅一带交锋，先得 60 分的队伍获胜。限时 8 分钟，阵亡 3 秒后重新部署。'},
 {title:'爆破',size:5,seconds:120,cap:7,tickets:0,zones:[pier],
  detail:'每回合一条命，先赢 7 回合获胜，第 6 回合后换边。进攻方仅一人携带炸弹，阵亡后队友靠近即可拾取。持包者在 A 或 B 区停留 4 秒安装，守方需在 40 秒内留在该区 7 秒拆除。双方在场时进度暂停。'},
 control
]
export const stations=[{id:'A',x:-16,z:45,label:'西闸',r:5.7},{id:'B',x:19,z:43,label:'调度台',r:5.7}]
export const inStation=(a,s)=>a.hp>0&&Math.hypot(a.x-s.x,a.z-s.z)<s.r&&Math.abs(a.y-deckAt(s.x,s.z))<1
export const sideName=(r,team=r.team)=>r.format===1||r.format===3?['蓝队','红队'][team]:team===r.attack?'进攻方':'防守方'
export function beginMatch(r,index){
 r.format=formats[index]?index:0;r.rules=formats[r.format];r.zones=r.rules.zones
 if(r.format===3)startControl(r)
 r.scores=[0,0];r.set=1;r.attack=0;r.pauseLeft=0;r.station=null;r.channel=0;r.sent=false
 r.living=[r.rules.size,r.rules.size];r.lastSet='';r.focus=null;r.roundKey=0
 r.operator=r.carrier=r.dropped=r.planted=r.retriever=null;r.contest=false
 r.respawnSeconds=r.format===1?3:5
 r.pressure=[Array(4).fill(-30),Array(4).fill(-30)]
}
// Start each half with the first attacker, then rotate through the team.
export function issueBomb(r){
 const squad=r.units.filter(a=>a.team===r.attack&&a.hp>0)
 r.carrier=squad[(r.set-1-r.attack*6)%squad.length]
 r.dropped=r.planted=r.operator=r.retriever=null
}
// Keep drops on the actual floor, including stairs and overhead walkways.
// If a ledge or prop is unreachable, use the closest connected walkable tile.
function dropPoint(r,a){
 const {x,z}=a,y=deckAt(x,z,a.y),nav=r.nav,i=nav.idx(x,z,y),field=nav.flow(stations[0])
 if(nav.grid[i]&&field[i]!==65535&&Math.abs(y-nav.height[i])<.69&&free(r.boxes,x,z,.2,y))return {x,y,z}
 let best=Infinity,point
 for(let j=0;j<nav.grid.length;j++){
  if(!nav.grid[j]||field[j]===65535)continue
  const base=j<nav.floorSize?j:nav.flat[j-nav.floorSize]
  const X=base%nav.w-coast.x,Z=(base/nav.w|0)-coast.z,Y=nav.height[j]
  const d=(X-x)**2+(Z-z)**2+(Y-y)**2
  if(d<best){best=d;point={x:X,y:Y,z:Z}}
 }
 return point
}
function sendRetriever(r){
 const field=r.nav.flow(r.dropped)
 let best=Infinity
 r.retriever=null
 for(const a of r.units)if(a.i&&a.hp>0&&a.team===r.attack){
  const steps=field[r.nav.idx(a.x,a.z,a.y)]
  if(steps<best){best=steps;r.retriever=a}
 }
 if(r.retriever)r.retriever.plan=0
}
function dropBomb(r,a){
 r.carrier=r.operator=r.focus=null;r.channel=0;r.contest=false
 r.dropped=dropPoint(r,a)
 sendRetriever(r)
 r.event('bombDrop',{a,position:r.dropped})
}
function recoverBomb(r){
 const p=r.dropped
 let best=1.65,who=null
 for(const a of r.units)if(a.hp>0&&a.team===r.attack&&Math.abs(a.y-p.y)<1.1){
  const d=Math.hypot(a.x-p.x,a.z-p.z,a.y-p.y)
  if(d<best&&clear(r.boxes,a,p,a.y+.8,p.y+.8)){who=a;best=d}
 }
 if(!who)return
 if(r.retriever)r.retriever.plan=0
 r.carrier=who;who.plan=0;r.dropped=r.retriever=null
 r.event('bombPickup',{a:who})
}
export function scoreDown(r,a,v){
 if(!r.format){if(!v.team)r.tickets--}
 else if(r.format===1){
  if(a!==v&&a.team!==v.team&&r.scores[a.team]<r.rules.cap)r.scores[a.team]++
  v.dead=3
 }else if(r.format===2){
  v.dead=0
  if(v===r.carrier)dropBomb(r,v)
  else if(v===r.retriever)sendRetriever(r)
  else if(v===r.operator)r.operator=null
 }
 if(v.lane>=0)r.pressure[v.team][v.lane]=r.time
}
function winSet(r,team,why){
 if(r.pauseLeft||r.over)return
 r.operator=r.focus=null;r.contest=false;r.channel=0
 r.scores[team]++;r.lastSet=(team===r.team?'回合胜利':'回合失利')+'  ·  '+why
 if(r.scores[team]>=r.rules.cap)return r.end(team)
 r.pauseLeft=3;r.grenades.length=0;r.aim=false
 r.inspection.stop();r.swing=r.cycleLeft=r.swap=r.cook=r.throwTime=r.reload=r.buffer=0
 r.reloadQueued=r.fireHeld=false
 r.event('set',{team,why})
}
export function nextSet(r,dt){
 r.pauseLeft=Math.max(0,r.pauseLeft-dt)
 if(r.pauseLeft>1e-7)return
 r.pauseLeft=0
 if(r.fallen)r.fallen.length=0
 if(r.drops)r.drops.length=0
 r.set++;r.attack=+(r.set>6);r.roundKey++;r.phaseTime=r.time
 r.left=r.rules.seconds;r.channel=0;r.station=r.focus=null;r.sent=r.contest=false;r.lastSet=''
 r.pressure=[Array(4).fill(-30),Array(4).fill(-30)]
 r.living=[r.rules.size,r.rules.size]
 for(const a of r.units)a.hp=0
 for(const a of r.units)r.spawn(a,true)
 issueBomb(r)
 r.event('respawn',{kit:r.kit});r.event('roundStart',{set:r.set})
}
// Contested progress is retained. Releasing the operator lets them fight
// until the site is clear. Other teammates never contribute extra speed.
export function syncOperator(r){
 const place=r.sent?r.station:r.carrier&&stations.find(s=>inStation(r.carrier,s))
 let who=place?r.carrier:null
 if(r.sent&&place){
  const defusing=u=>u.team!==r.attack&&inStation(u,place)
  who=r.operator&&defusing(r.operator)?r.operator:r.units.find(defusing)
 }
 if(!who||r.focus!==place)r.channel=0
 r.focus=who?place:null
 r.contest=!!who&&r.units.some(u=>u.team!==who.team&&inStation(u,place))
 const busy=who?.flash>0||who===r.p&&(r.throwTime||r.reload||r.swap||r.swing||r.cycling)
 const next=who&&!r.contest&&!busy?who:null
 if(r.operator===next)return
 r.operator=next
 if(!next)return
 if(next===r.p){
  r.cancelInspect();r.buffer=0;r.reloadQueued=r.aim=false
 }
 if(!r.channel)r.event(r.sent?'defuseStart':'plantStart',{a:next,id:place.id})
}
export function checkMatch(r,dt){
 if(r.over||r.pauseLeft)return
 if(r.format===3)return updateControl(r,dt)
 const [a,b]=r.scores
 if(r.format===1){
  if(a>=r.rules.cap||b>=r.rules.cap||r.left<=0)return r.end(a===b?-1:a>b?0:1)
  return
 }
 const atk=r.attack,def=1-atk
 const live=r.living;live[0]=live[1]=0
 for(const u of r.units)if(u.hp>0)live[u.team]++
 if(!live[def])return winSet(r,atk,'守方出局')
 if(!live[atk]&&!r.sent)return winSet(r,def,'攻方出局')
 if(r.dropped)recoverBomb(r)
 syncOperator(r)
 const who=r.operator,place=r.focus
 if(who)r.channel+=dt
 if(who&&r.channel+1e-7>=(r.sent?7:4)){
  who.captures++
  if(r.sent)return winSet(r,def,'炸弹已拆除')
  r.sent=true;r.station=place;r.channel=0;r.left=40
  const {x,y,z}=who,ground=deckAt(x,z,y)
  // The operator might be on cover or airborne as the timer finishes.
  r.planted={x,y:y>ground?y-trace(r.boxes,x,y,z,0,-1,0,y-ground):ground,z}
  r.operator=r.carrier=r.focus=null
  for(const bot of r.units)bot.plan=0
  r.event('transfer',{a:who,id:place.id})
 }
 if(r.left<=1e-7)winSet(r,r.sent?atk:def,r.sent?'炸弹引爆':'守方守住闸口')
}

// Commit to a route for a while. Short-lived congestion and recently lost
// lanes reduce its weight, while blocked routes are excluded on the next plan.
export function chooseLane(r,a,blocked=false){
 const q=r.zone,old=a.lane
 let best=-Infinity,choice=old
 const reuse=(a.stage===r.phase&&r.time<a.until&&!blocked)
 if(reuse)return old
 for(let n=0;n<4;n++){
  if(blocked&&old===n)continue
  let nearby=0
  for(const b of r.units)if(b!==a&&b.hp>0&&b.team===a.team&&b.lane===n&&b.stage===r.phase)nearby++
  const route=q.routes[n],d=Math.hypot(a.x-route[0],a.z-route[a.team===r.attack?1:2])
  const score=r.rand(0,.9)+(n===0||n===2?(a.profile?.flank??1)-1:0)-d*.008-nearby*1.13-Math.max(0,1-(r.time-r.pressure[a.team][n])/14)*1.73
  if(score>best){choice=n;best=score}
 }
 a.until=r.time+(a.profile?.routeSpan??15)+r.rand(0,4)
 return choice
}
export function modeGoal(r,a){
 if(r.format===2){
  if(a===r.retriever)return r.dropped
  if(a===r.carrier){
   const [A,B]=stations,i=r.nav.idx(a.x,a.z,a.y)
   return r.nav.flow(A,100)[i]<=r.nav.flow(B,100)[i]?A:B
  }
  const s=r.station||stations[(a.i+r.set+(a.team===r.attack?1:0))%2]
  return r.nav.nearby(s.x+(a.i%3-1)*1.9,s.z+(a.i%2?1.6:-1.6),1.15)
 }
 if(r.format===1){
  const q=r.zone,angle=a.lane*Math.PI*.5+r.rand(-1.3,1.3),d=r.rand(3,19)
  return r.nav.nearby(q.x+d*Math.sin(angle),q.z+d*Math.cos(angle),3)
 }
}
