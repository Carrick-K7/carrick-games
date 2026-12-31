import {plinth,radiusOf} from './tanks.js?v=2.22.53'
// Animation, inventory and sound share one clock in live play, recordings and the armory.
import {kits,around,clamp,impactSurface,trace} from './world.js?v=2.22.53'
import {deckAt} from './layout.js?v=2.22.53'
import {coast} from './harbour.js?v=2.22.53'
// Five seconds from pin pull, including the hold and the forward swing.
export const cast={duration:1.05,pin:.30,release:.5,fuse:5}
export const seatAt=.707
export const cuesForLoad=[[.18,'catch'],[.274,'free'],[.466,'pouch'],[.572,'cloth'],[seatAt,'seat'],[.846,'recover']]
// A mounted 1× sight occupies the same space above the action as a scope.
export const hasOptic=gun=>!!(gun.scope||gun.reticle)
// A plan is frozen at reload start. Animation, foley and the ammo counters
// consume the same beats, even after a partial fill or an interrupted gesture.
export function loadPlan(id,gun,from=0,reserve=gun.mag){
 const count=Math.max(0,Math.min(gun.mag-from,reserve))
 const style=id===5?(hasOptic(gun)||count!==5?'round':'strip'):
  id===3?'strip':id===6?'clip':id===7||id===20?'belt':'mag'
 if(style!=='round')return {style,count,total:count+from,span:gun.reload,beats:cuesForLoad,seats:[seatAt]}
 // Each handoff takes real time. A pouch shortens the reach, not the bolt stroke.
 const reach=gun.reload/kits[5].reload
 const first=.66+.81*reach,step=.26+.67*reach,close=.83
 const last=first+Math.max(0,count-1)*step,span=last+close
 const seats=Array.from({length:count},(_,i)=>(first+i*step)/span)
 const poses=seats.map((_,i)=>count===1?seatAt:.362+(seatAt-.362)*i/(count-1))
 const beats=[[.263/span,'catch'],[.507/span,'free']]
 for(const [i,t] of seats.entries()){
  beats.push([t-(i?.534:.682)*reach/span,'pouch'],[t,'seat'])
 }
 beats.push([(last+.436)/span,'recover'])
 // Scale the whole single-round sequence. All pose and sound cues are fractions.
 return {style,count,span:span/1.5,beats,seats,poses,open:.53/span}
}
// Map only the opening and closing motions to the existing animation keys.
// The central section advances one complete reach / press / release per round.
export function loadPose(plan,f){
 if(plan?.style!=='round'||!plan.count)return f
 const first=plan.seats[0],last=plan.seats.at(-1)
 if(f<=plan.open)return f*.19/plan.open
 if(f<first)return .19+(plan.poses[0]-.19)*(f-plan.open)/(first-plan.open)
 if(f>=last)return seatAt+(1-seatAt)*(f-last)/(1-last)
 return plan.poses[0]+(seatAt-plan.poses[0])*(f-first)/(last-first)
}
// Keep a small deterministic history so automatic fire can have multiple
// shells airborne. A spent bolt round is consumed exactly once, on extraction.
export function extract(r,cycled=false){
 if(cycled){
  const spent=r.pendingCase
  if(spent==null)return
  r.pendingCase=null
  if(spent!==r.activeKit||r.swap||r.throwTime)return
 }
 r.shells[r.shots%4]={id:r.activeKit,at:r.time+(cycled?.035:.018),seed:r.shots}
}
export const cuesForCast=[[.068,'reach'],[.231,'hold'],[.404,'motion'],[cast.release,'release'],[.75,'back']]
export function smooth(t,a,b){
 const k=clamp((t-a)/(b-a))
 return k*k*(3-2*k)
}
// Nonuniform cubic poses in view space. End tangents are stationary.
export function path(keys,t){
 if(t<=keys[0][0])return keys[0].slice(1)
 const n=keys.length-1
 if(t>=keys[n][0])return keys[n].slice(1)
 let i=0
 while(keys[i+1][0]<t)i++
 const a=keys[i],b=keys[i+1],c=keys[Math.max(0,i-1)],d=keys[Math.min(i+2,n)]
 const dt=b[0]-a[0],x=(t-a[0])/dt,x2=x*x,k=x2*(3-2*x),r=[]
 for(let j=1;j<a.length;j++){
  const u=i?(b[j]-c[j])*dt/(b[0]-c[0]):0
  const v=i<n-1?(d[j]-a[j])*dt/(d[0]-a[0]):0
  r.push(a[j]+(b[j]-a[j])*k+u*x*(1-x)**2-v*x2*(1-x))
 }
 return r
}
const arc=[
 [0,.18,-.49,-.46,.16,-.06,.57],
 [.154,.18,-.29,-.44,.18,.16,.5],
 [.235,.065,-.113,-.38,.17,.33,.12],
 [cast.pin,.105,-.091,-.342,.25,.27,-.09],
 [.35,.173,-.057,-.36,.27,.16,.41],
 [.405,.221,-.054,-.355,.06,.22,.47],
 [.466,.138,.036,-.52,-.2,.08,.21],
 [cast.release,.075,.065,-.675,-.51,-.09,.11],
 [.561,-.035,.024,-.801,-.9,-.32,-.001],
 [.689,-.003,-.18,-.68,-1.21,-.45,.15],
 [.813,.183,-.339,-.5,-.66,-.33,.29],
 [cast.duration,.199,-.475,-.49,-.3,-.23,.34]
]
export const castPose=t=>path(arc,t)
const radius=.051
export function release(r){
 const p=r.p,[side,dy,z,rx,ry,rz]=castPose(cast.release)
 const roll=-(p.lean||0)*.148-(p.slideMix||0)*.067
 const sx=side*Math.cos(roll)-dy*Math.sin(roll),sy=side*Math.sin(roll)+dy*Math.cos(roll)
 const c=Math.cos(p.yaw),s=Math.sin(p.yaw),u=Math.cos(p.pitch),v=Math.sin(p.pitch)
 const forward=-z*u-sy*v,dx=sx*c+s*forward,dz=s*sx-c*forward,up=sy*u-v*z
 const rate=Math.max(0,trace(r.boxes,r.eyeX,r.eye,r.eyeZ,dx,up,dz,1)-.015)
 const k=rate<.984?Math.max(0,rate-.1):1,a=p.pitch+.194
 const x=r.eyeX+dx*k,y=r.eye+up*k,worldZ=r.eyeZ+dz*k
 return {owner:p,t:cast.fuse-(cast.release-cast.pin)-(r.cook||0),age:0,x,y,z:worldZ,clean:k===1,startX:x,startY:y,startZ:worldZ,
  vx:s*Math.cos(a)*22,vy:Math.sin(a)*22+2,vz:-c*Math.cos(a)*22,
  pitch:rx+p.pitch,yaw:ry-p.yaw,roll:rz+roll,spin:12.5,impact:-1,radius}
}
export function advanceProp(r,g,dt){
 g.t-=dt;g.age+=dt
 if(g.rest)return
 const n=Math.max(1,Math.ceil(Math.hypot(g.vx,g.vy,g.vz)*dt/.04)),h=dt/n
 let strongest=0,material='stone'
 function bounce(nx,ny,nz,type,damped=false){
  const dot=g.vx*nx+g.vy*ny+g.vz*nz
  if(dot>=0)return
  const impact=-dot,drag=impact<1?.995:ny>.8?.72:.85,b=impact<1?0:type==='metal'&&!damped?.43:.35
  const j=(drag+b)*impact
  g.vx=g.vx*drag+j*nx;g.vy=g.vy*drag+j*ny;g.vz=g.vz*drag+j*nz
  g.spin*=impact<1?.986:.68
  if(impact>strongest){strongest=impact;material=type}
 }
 for(let i=0;i<n;i++){
  g.vy-=16*h;g.x+=h*g.vx;g.y+=h*g.vy;g.z+=h*g.vz
  const rad=g.radius
  if(Math.abs(g.x)>coast.x-rad){const m=Math.sign(g.x);g.x=(coast.x-rad)*m;bounce(-m,0,0,'stone')}
  if(Math.abs(g.z)>coast.z-rad){const m=Math.sign(g.z);g.z=(coast.z-rad)*m;bounce(0,0,-m,'stone')}
  // Resolve a sphere, independent from the much taller character collider.
  for(const b of around(r.boxes,g.x,g.z)){
   if(b.dead||g.y>b.top+rad||g.y<b.y-rad||g.x<b.minX-rad||g.x>b.maxX+rad||g.z<b.minZ-rad||g.z>b.maxZ+rad)continue
   if(b.type==='deck'&&!b.underside){
    if(g.y>=b.top-(b.incline?Math.abs(b.incline)*.5+b.incline*(b.transverse?g.x-b.x:g.z-b.z):0)-.122)continue
   }
   let top=b.top,material=impactSurface(b,g.y)
   if(b.type==='tank'){
    top=b.y+plinth
    if(g.y>=top){
     const u=g.x-b.x,v=g.z-b.z,rho=Math.hypot(u,v)
     const f=rho?Math.max(0,1-radiusOf(b)/rho):0
     const x=u*f,y=Math.max(0,g.y-b.top),z=v*f,q=x*x+y*y+z*z
     if(q>1e-12&&q<rad*rad){
      const d=Math.sqrt(q),k=(rad-d+.0001)/d
      g.x+=x*k;g.y+=y*k;g.z+=z*k
      bounce(x/d,y/d,z/d,'metal')
     }
     if(g.y>top+rad)continue
    }
    material='stone'
   }
   const x=g.x-clamp(g.x,b.minX,b.maxX),y=g.y-clamp(g.y,b.y,top),z=g.z-clamp(g.z,b.minZ,b.maxZ)
   const q=x*x+y*y+z*z
   if(q>=rad*rad||q<1e-12)continue
   const d=Math.sqrt(q),k=(rad-d+.0001)/d
   g.x+=x*k;g.y+=y*k;g.z+=z*k
   // Loaded cabinets have a steel face but keep the existing box rebound.
   // Changing the envelope would invalidate recorded throws through a hall.
   bounce(x/d,y/d,z/d,material,b.type==='crate')
  }
  const plane=deckAt(g.x,g.z,g.y)
  if(g.y<plane+rad&&g.y>plane-.12){
   g.y=plane+rad
   bounce(0,1,0,plane>.1?'metal':'stone')
   if(!g.vy){
    g.vx*=Math.exp(-5*h);g.vz*=Math.exp(-5*h)
    if(g.vx*g.vx+g.vz*g.vz<.025){g.rest=true;g.spin=0;break}
   }
  }
  g.pitch-=h*g.spin;g.roll+=g.spin*h*.39
 }
 if(strongest>1.04&&g.age-g.impact>.072){
  g.impact=g.age
  r.event('bounce',{x:g.x,y:g.y,z:g.z,material,power:clamp(strongest/12)})
 }
}
export function fuseLeft(r){
 return r.cook>0?Math.max(0,cast.fuse-(cast.duration-r.throwTime-cast.pin)-r.cook):0
}
export function dropArmed(r){
 if(!r.cook)return
 const g=release(r)
 Object.assign(g,{born:r.time,t:fuseLeft(r),x:r.eyeX,y:r.eye-.15,z:r.eyeZ,vx:0,vy:0,vz:0,clean:false})
 r.grenades.push(g);r.frags--;r.throwTime=r.cook=0
}
export function advanceHands(r,dt,holding=false){
 if(r.throwTime>0){
  const t=cast.duration-r.throwTime
  const elapsed=holding&&t<=cast.pin+1e-7?Math.min(dt,Math.max(0,cast.pin-t)):dt
  if(dt-elapsed>1e-7)r.cook+=dt-elapsed
  r.throwTime=Math.max(0,r.throwTime-elapsed)
  if(r.cook&&fuseLeft(r)<=1e-7){dropArmed(r);return}
  while(r.throwCue<cuesForCast.length&&cuesForCast[r.throwCue][0]<=t+elapsed+1e-7){
   const cue=cuesForCast[r.throwCue++][1]
   if(cue==='release'){
    const g=release(r);g.born=r.time;r.grenades.push(g);r.frags--;r.cook=0
    r.event('toss',{x:g.x,y:g.y,z:g.z})
   }else r.event('hand',{cue})
  }
 }
 if(r.reload>0){
  const s=r.mag
  r.reload=Math.max(0,r.reload-dt)
  const plan=r.loadPlan??loadPlan(r.activeKit,r.gun,r.supply[s],r.reserve[s])
  const f=1-r.reload/plan.span
  while(r.loadCue<plan.beats.length&&plan.beats[r.loadCue][0]<=f+1e-7){
   const cue=plan.beats[r.loadCue++][1]
   if(cue==='free'&&r.gun.bolt&&r.reloadEmpty)extract(r,true)
   if(cue==='seat'){
    const n=Math.min(plan.style==='round'?1:plan.count,r.gun.mag-r.supply[s],r.reserve[s])
    if(!n)continue
    r.supply[s]+=n;r.reserve[s]-=n
    r.event('loaded',{id:r.activeKit,n})
   }else r.event('hand',{cue,id:r.activeKit,empty:r.reloadEmpty})
  }
 }
}
