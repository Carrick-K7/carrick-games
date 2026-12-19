import {breakthrough} from './harbour.js?v=2.9.0'
import {deckAt} from './layout.js?v=2.9.0'

import {control,startControl,updateControl} from './control.js?v=2.9.0'
// All match types share the same harbour, streaming set and world simulation.
// Only the spawn line, active objectives, roster and scoring change.
const pier=breakthrough.zones[1],hall=breakthrough.zones[2]
export const formats=[
 {...breakthrough,title:'突破',size:16,detail:'沿东岬港六个据点推进，或守住最后一道防线。进攻方每占领一处就补充时间和增援。'},
 {title:'团队竞技',size:8,seconds:480,cap:60,tickets:0,zones:[hall],
  detail:'在转运大厅一带交锋，先得 60 分的队伍获胜。限时 8 分钟，阵亡 3 秒后重新部署。'},
 {title:'爆破',size:5,seconds:120,cap:7,tickets:0,zones:[pier],
  detail:'每回合一条命，先赢 7 回合获胜。进攻方在 A 或 B 区停留 4 秒启动信号，守方需在 40 秒内留在该区 7 秒回收信号。双方同时在场时暂停交互，第 6 回合后换边。'},
 control
]
export const stations=[{id:'A',x:-16,z:45,label:'西闸',r:5.7},{id:'B',x:17,z:43,label:'东坡',r:5.7}]
export const inStation=(a,s)=>a.hp>0&&Math.hypot(a.x-s.x,a.z-s.z)<s.r&&Math.abs(a.y-deckAt(s.x,s.z))<2.55
export const sideName=(r,team=r.team)=>r.format===1||r.format===3?['蓝队','红队'][team]:team===r.attack?'进攻方':'防守方'
export function beginMatch(r,index){
 r.format=formats[index]?index:0;r.rules=formats[r.format];r.zones=r.rules.zones
 if(r.format===3)startControl(r)
 r.scores=[0,0];r.set=1;r.attack=0;r.pauseLeft=0;r.station=null;r.channel=0;r.sent=false
 r.living=[r.rules.size,r.rules.size];r.lastSet='';r.focus=null;r.roundKey=0
 r.respawnSeconds=r.format===1?3:5
 r.pressure=[Array(4).fill(-30),Array(4).fill(-30)]
}
export function scoreDown(r,a,v){
 if(!r.format){if(!v.team)r.tickets--}
 else if(r.format===1){
  if(a!==v&&a.team!==v.team&&r.scores[a.team]<r.rules.cap)r.scores[a.team]++
  v.dead=3
 }else if(r.format===2)v.dead=0
 if(v.lane>=0)r.pressure[v.team][v.lane]=r.time
}
function winSet(r,team,why){
 if(r.pauseLeft||r.over)return
 r.scores[team]++;r.lastSet=(team===r.team?'回合胜利':'回合失利')+'  ·  '+why
 if(r.scores[team]>=r.rules.cap)return r.end(team)
 r.pauseLeft=3;r.grenades.length=0;r.aim=false
 r.inspection.stop();r.swing=r.cycleLeft=r.swap=r.throwTime=r.reload=r.buffer=0
 r.reloadQueued=r.fireHeld=false;r.channel=0
 r.event('set',{team,why})
}
export function nextSet(r,dt){
 r.pauseLeft=Math.max(0,r.pauseLeft-dt)
 if(r.pauseLeft>1e-7)return
 r.pauseLeft=0
 if(r.fallen)r.fallen.length=0
 r.set++;r.attack=+(r.set>6);r.roundKey++;r.phaseTime=r.time
 r.left=r.rules.seconds;r.channel=0;r.station=r.focus=null;r.sent=r.contest=false;r.lastSet=''
 r.pressure=[Array(4).fill(-30),Array(4).fill(-30)]
 r.living=[r.rules.size,r.rules.size]
 for(const a of r.units)a.hp=0
 for(const a of r.units)r.spawn(a,true)
 r.event('respawn',{kit:r.kit});r.event('roundStart',{set:r.set})
}
export function checkMatch(r,dt){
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
 const team=r.sent?def:atk
 const place=r.sent?r.station:stations.find(s=>r.units.some(u=>u.team===team&&inStation(u,s)))
 const who=place&&r.units.find(u=>u.team===team&&inStation(u,place))
 if(!who||r.focus!==place)r.channel=0
 r.focus=who?place:null
 r.contest=!!who&&r.units.some(u=>u.team!==team&&inStation(u,place))
 if(who&&!r.contest)r.channel+=dt
 if(r.channel+1e-7>=(r.sent?7:4)){
  who.captures++
  if(r.sent)return winSet(r,def,'信号已回收')
  r.sent=true;r.station=place;r.channel=0;r.left=40
  for(const bot of r.units)bot.plan=0
  r.event('transfer',{id:place.id})
 }
 if(r.left<=1e-7)winSet(r,r.sent?atk:def,r.sent?'信号已传出':'守方守住闸口')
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
  const s=r.station||stations[(a.i+r.set+(a.team===r.attack?1:0))%2]
  return r.nav.nearby(s.x+(a.i%3-1)*1.9,s.z+(a.i%2?1.6:-1.6),1.15)
 }
 if(r.format===1){
  const q=r.zone,angle=a.lane*Math.PI*.5+r.rand(-1.3,1.3),d=r.rand(3,19)
  return r.nav.nearby(q.x+d*Math.sin(angle),q.z+d*Math.cos(angle),3)
 }
}
