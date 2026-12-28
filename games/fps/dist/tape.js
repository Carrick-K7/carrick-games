import {readMods} from './attachments.js?v=2.22.19'
import {hotKey,loadout} from './loadout.js?v=2.22.19'
// A tape contains only in-game controls at 60 Hz. It never reads raw key
// events, and is kept in memory for the current page session.
// Leave the two retired controls at bits 19 and 22 unused.
const controls=['fire','tap','jump','KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyC','ControlLeft','ShiftLeft','ShiftRight','run','ControlRight','KeyQ','KeyE',null,'proneTap','crouchTap',null,'KeyF','inspectHold','KeyG','editLoadout']
const apply=(round,op)=>{
 if(op&&typeof op==='object')return round.chooseMods(op.id,op.mask)
 if(typeof op==='number')return round.chooseKit(op)
 if(hotKey.includes(op))return round.select(round.slotOrder[hotKey.indexOf(op)])
 switch(op){
  case 'launcher':return round.toggleLauncher()
  case 'respawnNow':return round.respawnNow()
  case 'fireMode':return round.toggleFireMode()
  case 'laser':return round.toggleLaser()
  case 'inspect':return round.inspect()
  case 'main':return round.select(0)
  case 'side':return round.select(1)
  case 'load':return round.refill()
  case 'ride':return round.enter()
  case 'pickup':return round.pickup()
  case 'toss':return round.throw()
  default:throw Error('Unsupported match input')
 }
}
function look(r,[yaw,pitch,aim]){
 r.p.yaw=yaw;r.p.pitch=pitch;r.aim=!!aim
}
export class Tape{
 constructor(cfg,frames=[]){
  const {team,level,seed,format}=cfg
  this.cfg={mods:readMods(cfg.mods),...loadout(cfg),team,level,seed,format};this.frames=frames;this.pending=[]
 }
 action(r,op){
  // Preserve the angle at action time, including commands between two ticks.
  this.pending.push([r.p.yaw,r.p.pitch,+r.aim,op])
  apply(r,op)
 }
 capture(r,k){
  let mask=0
  for(let j=0;j<controls.length;j++)if(controls[j]&&k[controls[j]])mask|=1<<j
  const f=[r.p.yaw,r.p.pitch,+r.aim,k.forward||0,k.right||0,mask]
  if(this.pending.length){f.push(this.pending);this.pending=[]}
  this.frames.push(f)
 }
 read(r,t){
  const f=this.frames[t]
  if(!f)throw Error('Incomplete match recording')
  if(f[6])for(const action of f[6]){look(r,action);apply(r,action[3])}
  look(r,f)
  const k={forward:f[3],right:f[4]}
  for(let j=0;j<controls.length;j++)if(controls[j]&&f[5]&(1<<j))k[controls[j]]=true
  return k
 }
}
export function action(r,recording,op){
 if(recording)recording.action(r,op)
 else apply(r,op)
}
