import {nearLine,put} from './sg-stand-plan.js'
import {woodTemp} from './sg-wood-temp.js'
import {kent} from './sg-kent.js'
import {michaels,tenteram} from './sg-michaels.js'
import {bishan} from './sg-bishan.js'
import {jurongEast} from './sg-jurong-east.js'
import {toa} from './sg-toa-payoh.js'
import {batok} from './sg-bukit-batok.js'
import {bedok} from './sg-bedok.js'
import {tampines,tampinesConcourse} from './sg-tampines.js'
import {yishun,yishunApproach} from './sg-yishun.js'
import {sengkang} from './sg-sengkang.js'

export const terminals=[woodTemp,kent,michaels,bishan,jurongEast,toa,bedok,batok,sengkang,tampines,tampinesConcourse,yishun]
const byId=new Map(terminals.map(t=>[t.id,t]))
export const terminal=id=>byId.get(id)
const streetStops=new Map(terminals.flatMap(t=>(t.streetStops||[]).map(id=>[id,t])))
export const streetTerminal=id=>streetStops.get(id)
const halls=new Map(terminals.flatMap(t=>t.halls.map(i=>[i,t])))
const entries=new Map(terminals.flatMap(t=>t.openings||[]))
// The arcade mesh already draws walls around ground-floor openings.
// Do not place a decorative shopfront across the same public entrance.
export function terminalFrontage(b,edge){
 if(!b.entrances)return false
 const {x,z,u,v,w,d}=edge
 return b.entrances.some(([a,r,A,R,width])=>{
  const length=Math.hypot(A-a,R-r),dx=(A-a)/length,dz=(R-r)/length
  const X=x-v*d/2-(A+a)/2,Z=z+u*d/2-(R+r)/2
  for(const [U,V] of [[u,v],[-v,u],[dx,dz],[-dz,dx]]){
   const span=w*Math.abs(u*U+v*V)+d*Math.abs(v*U-u*V)+
    (length+.9)*Math.abs(dx*U+dz*V)+width*Math.abs(dz*U-dx*V)
   if(2*Math.abs(X*U+Z*V)>span)return false
  }
  return true
 })
}
// A driveway signal belongs to the side road even when the nearest
// major road is the divided carriageway crossing it. Keep both heads.
const signalKey=(x,z)=>Math.round(x*10)+Math.round(z*10)*1e6
const heads=new Map(),setbacks=new Map(),gates=new Set()
for(const t of terminals)for(const [x,z] of t.gates||[]){
 const k=signalKey(x,z)
 gates.add(k)
 if(t.stopBack)setbacks.set(k,t.stopBack)
}
export const terminalGate=(x,z)=>gates.has(signalKey(x,z))
for(const t of terminals)for(const [x,z,...head] of t.lights||[]){
 const k=signalKey(x,z)
 if(!heads.has(k))heads.set(k,[])
 heads.get(k).push(head)
 if(t.stopBack)setbacks.set(k,t.stopBack)
}
export function terminalStopOffset(x,z){
 return setbacks.get(signalKey(x,z))||0
}
export function terminalSignal(x,z){
 return heads.get(signalKey(x,z))||[]
}
export function terminalHall(id,b){
 if(entries.has(id))b.entrances=entries.get(id)
 const t=halls.get(id)
 if(t?.shelter===id){
  b.terminalRoof=t.id
  // A public overhead bridge can enter the hall below its mapped roof.
  if(t.roof)b[1]=t.roof
  b[2]=Math.min(b[1]-3,t.soffit??37)
  return
 }
 if(!t||!b.passage)return
 // Keep the surveyed footprint, roof, upper floors and non-public wings.
 // The solid outline on the old ground floor included the boarding hall.
 const [name,rings,columns,lights]=b.passage
 const closed=(t.rooms?.(rings)??rings).filter(([a])=>{
  if(t.parkingRing?.(a))return false
  for(let j=2;j<a.length;j+=2){
   const x=a[j-2],z=a[j-1],dx=a[j]-x,dz=a[j+1]-z,n=Math.ceil(Math.hypot(dx,dz))
   for(let i=0;i<=n;i++)if(t.walk(x+dx*i/n,z+dz*i/n)!=null)return false
  }
  return true
 })
 b.passage=[name,closed,columns.filter(([x,z])=>t.walk(x,z)==null),lights]
 b.terminal=t.id
}
export function terminalLink(link,links,no,dir,from,to,index,last){
 if(from.id==='52049'&&to.id==='52119')return tenteram
 const a=terminal(from.id),b=terminal(to.id)
 if(!a&&!b)return link&&yishunApproach(link,from.id,to.id)
 const handle=(site,stop,arrival)=>{
  const s=site.select?.(no,dir,index,arrival,stop)??site.stands.find(s=>(s.shared||s.arrival===arrival)&&s.services.includes(no))
  if(!s)return
  const updated=site.link(s,link,links,no,dir,arrival,from,to)
  if(!updated||updated===link)return
  link=updated
  put(stop,s,no)
  if(arrival&&index===last)stop.alight=true
 }
 if(a&&(index===1||a.through))handle(a,from,false)
 if(b&&(index===last||b.through))handle(b,to,true)
 return link
}
export function terminalCrossing(x,z,clearance=.68){
 for(const t of terminals)if(t.close(x,z)&&(
  t.lines.some(path=>nearLine(path,x,z,clearance))||
  t.stands.some(s=>{
   const [u,v]=s.uv(x,z)
   return u>=-1&&u<=5.9&&v>=1.74&&v<=(s.outerEdge??4.56)||nearLine(s.apron,x,z,.68)
  })))return true
 return false
}
export function terminalFloor(x,z,ground){
 if(Math.abs(ground)>.7)return
 for(const t of terminals){
  const y=t.walk(x,z)
  if(y!=null)return y
 }
}
export function standAt(p){
 if(!p||Math.abs(p.y-1.67)>.7)return
 for(const t of terminals)if(t.close(p.x,p.z))for(const s of t.stands){
  const [u,v]=s.uv(p.x,p.z)
  if(u>(s.outerEdge?-.86:-5)&&u<7.3&&v>1.75&&v<(s.outerEdge??7.25))return s
 }
}
export function docked(c,s){
 const [u,v]=s.uv(c.x,c.z)
 return Math.abs(c.elev-.073)<.48&&Math.cos(c.h-s.h)>.978&&Math.abs(u)<1.5&&Math.abs(v)<.9
}
