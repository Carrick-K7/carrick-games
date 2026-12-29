import {coverTop} from './tanks.js?v=2.22.24'
// Visual records are independent of the live roster and its respawn timers.
// Store scalar pose inputs only. Never copy a target, AI state, or random stream.
import {around,clamp,trace} from './world.js?v=2.22.24'
import {deckAt} from './layout.js?v=2.22.24'
export const restTime=11,fadeTime=2
const {abs,sin,cos,atan2,min,max,PI}=Math
const ease=x=>x*x*(3-2*x)
function ground(boxes,x,y,z){
 let h=deckAt(x,z,y)
 for(const b of around(boxes,x,z)){
  if(b.dead||b.incline||b.falling||b.top<=h||x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ)continue
  const top=coverTop(b,x,z)
  if(top<=y+.08&&top>h)h=top
 }
 return h
}
function chooseLanding(boxes,a,attacker,side){
 const {x,y,z}=a,h=ground(boxes,x,y,z)
 const dx=x-attacker.x,dz=z-attacker.z
 const dir=Math.hypot(dx,dz)>.01?atan2(dx,-dz):a.yaw+PI
 const run=clamp(a.moving/5),travel=a.travelYaw||0
 const heading=atan2(sin(dir)+run*.58*sin(travel),cos(dir)+run*.58*cos(travel))
 const bias=side*(.14+.075*((a.i+a.deaths)%4))
 // Prefer the momentum direction. Test both shoulders and support under
 // the torso before accepting a spot beside a wall, bridge or stair.
 let angle=heading,score=-Infinity,slopeX=0,slopeZ=0
 for(const offset of [0,.51,-.51,.98,-.98,1.52,-1.52,2.16,-2.16,PI]){
  const t=heading+bias+side*offset,s=sin(t),c=-cos(t)
  const mid=ground(boxes,x+s*.92,h+.43,z+c*.92),end=ground(boxes,x+s*1.8,h+.68,z+c*1.8)
  const grade=clamp((end-h)/1.8,-.4,.4)
  let space=2.12
  for(const w of [0,.24,-.24])space=min(space,trace(boxes,x+w*c,h+.27,z-w*s,s,grade,c,2.12))
  const value=space-abs(offset)*.19-min(2,abs(mid-h-grade*.92)*3+abs(end-h-grade*1.8)*3)
  if(value>score){
   score=value;angle=t
   const u=x+.86*s,v=z+.86*c
   const gx=(ground(boxes,u+.22,mid+.12,v)-ground(boxes,u-.22,mid+.12,v))/.44
   const gz=(ground(boxes,u,mid+.12,v+.22)-ground(boxes,u,mid+.12,v-.22))/.44
   slopeX=abs(gx)<.46?gx:grade*s
   slopeZ=abs(gz)<.46?gz:grade*c
   if(offset===0&&score>2.02)break
  }
 }
 return {ground:h,heading:angle,slopeX,slopeZ}
}
export function rememberFall(r,v,attacker){
 const side=v.impactSide||(v.i%2?1:-1)
 const landing=chooseLanding(r.boxes,v,attacker,side)
 const y=v.y,ground=landing.ground,height=max(0,y-ground),vy=v.vy||0
 const flight=height>.04||vy>.08?min(1.56,(vy+Math.sqrt(vy*vy+30*height))/15):0
 const duration=max(.69+.035*(v.i%4)-.12*(v.duck||0),flight+.16)
 const pose={i:v.i,team:v.team,x:v.x,z:v.z,y,phase:v.phase,walk:v.walk,turn:0,
  impactSide:side,duck:v.duck||0,moveDir:0,speed:v.moving,flash:0,impact:0,
  slopeX:landing.slopeX,slopeZ:landing.slopeZ,
  fallAngle:atan2(sin(landing.heading-v.yaw),cos(landing.heading-v.yaw))}
 r.fallen.push({i:v.i,team:v.team,born:r.time,pose,duration,vy,y,ground,flight,yaw:v.yaw,pitch:v.pitch||0,
  power:v.impactPower||.9,opacity:1,notified:false,until:r.format===2?Infinity:r.time+restTime+fadeTime})
}
export function updateFallen(r){
 let n=0
 for(const b of r.fallen){
  const age=r.time-b.born
  if(r.format===2&&r.pauseLeft)b.until=min(b.until,r.time+r.pauseLeft)
  if(r.time>=b.until)continue
  b.opacity=ease(clamp((b.until-r.time)/(r.format===2?1.2:fadeTime)))
  if(!b.notified&&age>=b.duration*.84){b.notified=true;r.event('landBody',b.pose)}
  r.fallen[n++]=b
 }
 r.fallen.length=n
}
export function fallState(body,now){
 const {pose,born,duration,ground,y,vy}=body
 const age=clamp(now-born,0,duration),u=age/duration
 pose.y=age<body.flight?max(ground,y+vy*age-7.5*age*age):ground
 pose.impact=age<.33?min(1,(age+.012)*38)*Math.exp(-age*10.8)*body.power:0
 pose.fall=u
 pose.angle=body.yaw
 pose.pitch=body.pitch*(1-ease(u))
 pose.time=born+age
 pose.step=clamp(pose.speed*1.1)*(1-ease(u))
 return pose
}

// A single shoulder for the entire shot. Pick its side using the surrounding
// cover just once, then sweep back along a clipped ray so walls never cut in.
export function deathView(r,cam){
 const b=r.downBody,a=fallState(b,r.time),k=ease(a.fall),angle=b.yaw+a.fallAngle
 const t=clamp((r.time-b.born)/1.05)
 const x=a.x+sin(angle)*.76*k,z=a.z-cos(angle)*.76*k,y=a.y+1.05-.66*k
 if(b.camera==null){
  let best=-Infinity
  for(const offset of [1.82,-1.82,1.28,-1.28,2.6,-2.6,0,PI]){
   const theta=angle+offset,dx=sin(theta),dz=-cos(theta)
   const score=trace(r.boxes,x,y,z,dx,.36,dz,3.8)-.32*abs(abs(offset)-1.82)
   if(score>best){best=score;b.camera=theta}
  }
 }
 const dx=sin(b.camera),dz=-cos(b.camera),rise=.33+.26*t
 const range=2.55+ease(t)*.85
 const room=trace(r.boxes,x,y,z,dx,rise,dz,range+.22)
 const d=max(.16,min(range,room-.22))
 cam.position.set(x+dx*d,y+rise*d,z+dz*d)
 cam.fov=60+16*clamp(1-d/2);cam.updateProjectionMatrix();cam.lookAt(x,y,z)
}
