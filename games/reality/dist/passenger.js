import {portrait} from './portrait.js'
// One actor belongs to the active taxi booking. All movements are in the
// vehicle's local right/up/back coordinates, in metres and seconds.
import {S,C,PI,T,clamp,model,box,blob,plane,face,pole,WHITE} from './geo.js'
import {draw,surface} from './render.js'
import {worldAt} from './dynamics.js'
import {hits,objectHit,wet,material} from './city.js'
import {hills} from './levels.js'
const {hypot,abs,atan2,max,min,sqrt}=Math
const mix=(a,b,k)=>a+(b-a)*k,between=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
const step=(a,b,t)=>{let u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)}
const add=(p,q)=>p.map((v,i)=>v+q[i]),sub=(p,q)=>p.map((v,i)=>v-q[i]),mul=(p,a)=>p.map(v=>v*a)
const norm=p=>mul(p,1/(hypot(...p)||1))
const rotate=(a,x,y,z)=>[x*C(a)-z*S(a),y,z*C(a)+x*S(a)]
const transform=(p,a,b,x,y,z)=>add(p,rotate(a,x,y*C(b)-z*S(b),z*C(b)+y*S(b)))
const toLocal=(c,x,z)=>[(x-c.x)*C(c.h)+(z-c.z)*S(c.h),0,-(x-c.x)*S(c.h)+(z-c.z)*C(c.h)]
const here=(c,p)=>add([c.x,0,c.z],rotate(c.h,...p))
const gaze=(a,b,t)=>a+atan2(S(b-a),C(b-a))*t
const clothes=[[0xedb458,0x23344b,0x372825,0x764831],[0x6a9c9c,0x363945,0x201e25,0x583a32],[0xe6d8bc,0x504433,0x29232b,0x353844],[0x9f4951,0x293747,0x342227,0x603c32]]
const rigs=[]
let contact
// Profiled fabric with a soft shoulder, waistband, seams and cuffs.
function lathe(rows,col,n=20){
 const pt=([y,w,d,z=0],a)=>[w*S(a),y,z-d*C(a)]
 for(let j=1;j<rows.length;j++){
  const u=rows[j-1],v=rows[j]
  for(let i=0;i<n;i++){
   let a=i*T/n,b=(i+1)*T/n
   face(pt(u,a),pt(u,b),pt(v,b),pt(v,a),u[4]||col,0,.895+.105*C(a-.64))
  }
 }
}
function rig(id){
 const [coat,denim,hair,bag]=clothes[id],skin=0xe7af87,neck=0xd69973,seam=0xe5ded3,ink=0x29252b
 const torso=model(()=>{
  blob(0,-.028,0,.148,.101,.102,denim,18,8)
  lathe([[-.095,.123,.092],[-.04,.164,.111],[.065,.158,.111],[.121,.144,.105],[.277,.166,.116,-.009],[.363,.185,.104],[.415,.179,.086],[.452,.082,.069],[.456,.057,.043]],coat)
  pole(0,.476,0,.055,.125,neck,16,.97)
  // Shirt inset and the open jacket collar.
  face([-.052,.434,-.077],[.048,.434,-.077],[.025,.277,-.129],[-.025,.277,-.129],0xfff6db)
  for(let s of [-1,1]){
   face([s*.051,.461,-.053],[s*.108,.396,-.083],[s*.017,.267,-.13],null,0xebe4d7)
   face([s*.052,.461,-.054],[s*.09,.397,-.092],[s*.061,.362,-.11],null,coat)
  }
  for(let n=0;n<4;n++)blob(-.004,.25-.074*n,n===0?-.126:-.113,.008,.008,.005,0x664933)
  const band=[[-.13,.425,-.067],[-.085,.371,-.102],[-.02,.29,-.132],[.035,.212,-.124],[.094,.13,-.101],[.145,.065,-.067]]
  for(let j=1;j<band.length;j++){
   const l=band[j-1],r=band[j]
   face(l,add(l,[.022,.014,0]),add(r,[.022,.014,0]),r,bag)
  }
  face([-.141,.419,.054],[-.114,.429,.068],[.15,.068,.081],[.135,.053,.086],bag)
  blob(.154,.012,.055,.068,.119,.128,bag,16,9)
  box(.209,.047,.036,.021,.046,.18,bag)
  box(.224,.026,.042,.008,.029,.034,0xe4be77)
 })
 const head=model(()=>portrait(id,hair,coat))
 const limb=(l,w,h,color,band)=>model(()=>{
  lathe([[-.022,w*.54,w*.54],[.013,w,w],[l*.26,w,w*.994],[l*.83,h,h],[l*.91,h*1.09,h*1.09,0,band],[l,h,h],[l+.021,h*.52,h*.52]],color,14)
  blob(0,0,0,w*.94,w*.93,w*.94,color,12,7)
  blob(0,l,0,h,h*.9,h,color,12,7)
 })
 const shoe=model(()=>{
  blob(0,-.027,-.052,.056,.045,.129,0xf3eee0,16,10)
  blob(0,-.049,-.053,.057,.023,.133,0xddd5c7,16,8)
  blob(0,-.052,-.053,.057,.016,.134,0x594846,16,6)
  for(let i=0;i<3;i++)box(0,.009-i*.004,-.053-i*.018,.069,.009,.009,0xc0b7a7)
 })
 return {torso,head,shoe,
  upper:limb(.295,.069,.052,coat,coat),sleeve:limb(.24,.054,.037,coat,seam),
  thigh:limb(.425,.092,.061,denim,denim),shin:limb(.423,.065,.044,denim,0x414854),
  hand:model(()=>{blob(0,0,0,.037,.055,.029,skin,14,8);blob(.024,.001,-.018,.017,.03,.015,skin)}),
  shade:model(()=>{plane(0,0,0,1.03,.81,WHITE,contact);plane(.056,.001,.03,.54,.46,WHITE,contact)})}
}
export function makeRiders(){
 if(rigs.length)return
 contact=surface(64,64,g=>{
  let f=g.createRadialGradient(32,32,1,32,32,32)
  f.addColorStop(0,'#0c1825ac');f.addColorStop(.68,'#0c182546');f.addColorStop(1,'#0c182500')
  g.fillStyle=f;g.fillRect(0,0,64,64)
 },4)
 for(let i=0;i<clothes.length;i++)rigs.push(rig(i))}
// Two-bone IK. A pole vector chooses the knee/elbow side and keeps limb lengths fixed.
function chain(a,end,pole,L,M,top,bottom){
 let dir=norm(sub(end,a)),d=clamp(hypot(...sub(end,a)),abs(L-M)+.002,L+M-.0001)
 let axis=norm(sub(pole,mul(dir,pole.reduce((s,v,i)=>s+v*dir[i],0))))
 let p=(L*L-M*M+d*d)/(2*d),joint=add(a,add(mul(dir,p),mul(axis,sqrt(max(0,L*L-p*p)))))
 let endPoint=add(a,mul(dir,d))
 const bone=(mesh,a,b)=>{
  const [x,y,z]=sub(b,a)
  draw(mesh,...a,atan2(-x,z),atan2(hypot(x,z),y))
 }
 bone(top,a,joint);bone(bottom,joint,endPoint)
 return endPoint
}
export function standAt(p){
 if(!p)return null
 const width=p.e.w.w-p.offset
 for(const z of [-7.35,-3.1,-2,-4.3,1.9,3,-.7,4.6,0])for(const w of [.99,1.88,.73,2.65,.1,-.4]){
  const x=p.x+C(p.h)*(width+w)-S(p.h)*z,b=p.z+S(p.h)*(width+w)+C(p.h)*z
  if(!hits(x,b,.37)&&!wet(x,b,.32)&&hills(x,b)<.31)return {x,z:b,h:p.h-1.93,elev:0}
 }
 return null
}
const motion=3.79
function path(points){
 const legs=[];let length=0
 for(let i=1;i<points.length;i++){
  let a=points[i-1],b=points[i],d=hypot(...sub(b,a))
  if(d<.003)continue
  legs.push({a,b,d,start:length,angle:atan2(b[0]-a[0],a[2]-b[2])});length+=d
 }
 return {length,at(distance){
  const k=clamp(distance,0,length)
  let i=legs.findIndex(q=>k<=q.start+q.d+.00001)
  const q=legs[i],next=legs[i+1]
  if(!q)return {pt:points.at(-1),yaw:-1}
  let yaw=next?gaze(q.angle,next.angle,step(q.d-.47,q.d,k-q.start)):q.angle
  return {pt:between(q.a,q.b,(k-q.start)/q.d),yaw}
 }}
}
export function startRide(c,boarding){
 const r=c.taxi,p=r.rider||standAt(r.target)
 const stop=[1.288,0,1.387],curb=p?toLocal(c,p.x,p.z):[3.9,0,-2.7]
 let points=[curb]
 if(curb[0]<1.13&&abs(curb[2])<2.77)points=[[2.94,0,-2.31]]
 else if(curb[0]<1.4)points.push([2.08,0,Math.sign(curb[2])*3.17])
 if(curb[2]<.76)points.push([1.711,0,.457])
 points.push(stop)
 if(!boarding){
  const v=max(2.9,min(6.8,curb[0]))
  points=[[v+.88,0,3.85],[v,0,2.34],[2.43,0,1.51],stop]
  for(let i=0;i<points.length-1;i++){
   let [x,,z]=here(c,points[i])
   if(hits(x,z,.32)||wet(x,z,.31))points[i]=[1.72+(3-i)*.42,0,1.5+(3-i)*.55]
  }
 }
 const way=path(points),duration=way.length/(boarding?1.79:1.46)+.19
 r.transfer={boarding,way,duration,t:0,total:duration+motion+.255,p:boarding?-duration:motion,angle:0}
 c.brake=true;c.v=0;c.stopped=false
}
export function advanceRide(c,dt,sound){
 const r=c.taxi,a=r.transfer
 a.t+=dt
 a.p=a.boarding?a.t-a.duration:motion-a.t
 const u=a.p
 r.door=1.181*step(.123,.924,u)*(1-step(2.93,3.647,u))
 const open=a.boarding?u>=.1:u<=3.665,shut=a.boarding?u>=3.596:u<=.159
 if(open&&!a.opened){sound.taxi(3);a.opened=true}
 if(shut&&!a.closed){sound.taxi(4);a.closed=true}
 if(u<0){
  const foot=Math.floor(a.t*(a.boarding?2.64:2.16))
  if(foot!==a.foot){sound.taxi(5+foot%2);a.foot=foot}
 }
 if(a.t<a.total)return false
 r.transfer=null;r.door=0;return true
}
const standing=[1.288,0,1.387]
function routePose(a){
 const t=clamp(-a.p/a.duration,0,1),d=a.way.length*(1-t),o=a.way.at(d)
 const walking=step(0,.42,-a.p)*step(0,.23,a.boarding?a.t:1)
 const facing=a.boarding?o.yaw:o.yaw+PI
 const sway=walking*(a.boarding?1:-1)
 const pulse=(d-a.way.length)*PI/.674
 return {pos:o.pt,walk:sway,phase:pulse,yaw:gaze(facing,-.874,step(-.55,.025,a.p))}
}
export function actorPose(c,time){
 const r=c.taxi
 if(!r||r.state>1)return null
 const a=r.transfer,board=a?.boarding
 let wave=0,pos,walk=0,phase=0,yaw=0,u=motion
 if(a){
  u=a.p
  if(u<0){
   ;({pos,walk,phase,yaw}=routePose(a))
   if(board){
    const ease=step(0,.51,a.t)
    wave=step(.25,.71,S(1.94*time)*.5+.5)*(1-ease)
    yaw=gaze(r.rider?.h-c.h||yaw,yaw,ease)
   }
  }
  else{
   const first=step(.25,.945,u),into=step(.835,2.49,u),sit=step(1.745,2.785,u)
   let point=between(standing,[1.495,0,1.28],first)
   point=between(point,[1.019,0,.798],into)
   pos=between(point,[.393,0,.842],sit)
   yaw=mix(-.874,-1.37,into)
   yaw=gaze(yaw,.28,step(1.61,2.645,u))
   yaw=gaze(yaw,0,step(3.111,3.67,u))
  }
 }else if(r.state===1)pos=[.393,0,.842]
 else{
  const p=r.rider
  if(!p||hypot(p.x-c.x,p.z-c.z)>136)return null
  pos=toLocal(c,p.x,p.z);yaw=p.h-c.h;u=-1
  wave=step(.25,.71,S(1.94*time)*.5+.5)
 }
 const sit=step(1.544,2.41,u),tuck=step(.95,1.89,u)*(1-step(2.368,2.984,u))
 const world=here(c,pos),base=material(world[0],world[2])===0?.002:-.029
 const bob=.025*abs(walk*S(phase))+.004*S(3.3*time)
 const hip=worldAt(c,pos[0],mix(.904+base+bob,.771,sit)-.069*tuck,pos[2])
 if(!a&&r.state===0)hip.splice(0,3,world[0],.904+base+bob+hills(world[0],world[2]),world[2])
 return {hip,yaw:yaw+c.h,base:base+(!a&&r.state===0?hills(world[0],world[2]):c.elev||0),walk,wave,phase,u,tuck,sit,lean:-.712*tuck-.056*abs(walk)-.036*S(2*time)*(1-sit),x:hip[0],z:hip[2],elev:c.elev||0}
}
export function drawRider(c,time){
 const r=c.taxi,pose=actorPose(c,time)
 if(!pose)return
 let {hip,yaw,base,walk,wave,phase,u,tuck,sit,lean}=pose
 const g=rigs[r.variant||0],reaching=step(-.31,.126,u)*(1-step(.95,1.39,u)),closing=step(2.53,2.93,u)*(1-step(3.465,3.747,u))
 if(u<2.03||!r.transfer&&r.state===0)draw(g.shade,hip[0],base+.024,hip[2],yaw)
 const part=(x,y,z)=>transform(hip,yaw,lean,x,y,z)
 draw(g.torso,...hip,yaw,lean)
 const neck=part(0,.593,0)
 draw(g.head,...neck,yaw+.164*S(time*1.45)-.27*reaching+.54*closing,lean*.49-.19*tuck)
 for(let s of [-1,1]){
  const swing=S(phase)*walk*s,leg=add(hip,rotate(yaw,s*.086,0,-.012))
  const lift=max(0,walk*C(phase)*s)
  let foot=add(hip,rotate(yaw,s*.105,0,-.288*swing-.036))
  foot[1]=base+.071+.11*lift
  const t=step(s===-1?1.065:1.906,s===-1?2.112:2.861,u)
  const pad=worldAt(c,.403+s*.111,.385,.352+s*.039)
  foot=between(foot,pad,t);foot[1]+=.118*S(t*PI)
  const toe=chain(leg,foot,rotate(yaw,s*.14,.14,-1),.425,.423,g.thigh,g.shin)
  draw(g.shoe,...toe,gaze(yaw+s*.1,c.h+s*.13,t),lift*-.21)
  const shoulder=part(s*.164,.376,0)
  const elbow=rotate(yaw,s*.6,-.362,.853)
  let hand=part(s*.21,-.119,.221*swing-.082)
  hand=between(hand,worldAt(c,.421+s*.152,.869,.537),sit)
  if(s===1){
   hand=between(hand,part(.349+.068*S(time*6),.755,.01),wave)
   const angle=r.door||0,grip=worldAt(c,.847+.056*C(angle)+.897*S(angle),.958,.207+.897*C(angle)-.056*S(angle))
   hand=between(hand,grip,reaching)
   hand=between(hand,worldAt(c,.842+.35*S(angle),.794,.207+.34*C(angle)),closing)
  }
  const wrist=chain(shoulder,hand,elbow,.295,.24,g.upper,g.sleeve)
  draw(g.hand,...wrist,yaw,-.053+.24*swing)
 }
}
export function rideCamera(c,aspect,mode,time){
 const a=c.taxi.transfer,actor=actorPose(c,time),p=toLocal(c,actor.x,actor.z)
 const wide=step(.1,2.2,-a.p),k=clamp(aspect, .48,1.78)
 const cx=mix(.82,p[0]*.53,wide),cz=mix(.606,p[2]*.53,wide)
 const target=here(c,[cx,.852,cz])
 const dist=(3.92+wide*(hypot(p[0],p[2])*.51+.52))*max(1,1.44/k)
 if(a.view===undefined){
  a.view=.63
  for(let theta of [.59,.37,.82,.19,1.03,-.41,-.72]){
   let clear=true
   for(let f=1;f<4.8;f+=.32){
    const [x,,z]=here(c,[.84+f*C(theta),0,.606+f*S(theta)])
    if(objectHit(x,z,.228,1.38)){clear=false;break}
   }
   if(clear){a.view=theta;break}
  }
 }
 const angle=a.view+.036*S(a.t*.7),offset=rotate(c.h,dist*C(angle),0,dist*S(angle))
 const x=target[0]+offset[0],z=target[2]+offset[2],y=1.535+dist*.077+(c.elev||0)
 return [x,y,z,atan2(-offset[0],offset[2]),atan2(y-target[1]-(c.elev||0),dist),mode,.739+.097*wide]
}
