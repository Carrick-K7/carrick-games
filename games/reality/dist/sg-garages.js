// Survey points in parking-guide.js. The lane geometry beyond the surveyed
// mouths is simulated. Local u points right, v points into the facility.
import {personalCar} from './sg-cars.js'
const {abs,cos,sin,hypot,min,max,atan2,PI}=Math
const clamp=(a,b,c)=>max(b,min(c,a))
function facility(id,x,z,h,level,height,clearance,tag){
 return {id,x,z,h,c:cos(h),s:sin(h),level,height,clearance,tag,gate:5}
}
export const garages={
 PGL:facility('PGL',9119.4,-6161.95,.468,'B1',-3.4,2.1,'Waterway Point'),
 W57:facility('W57',-3402,-9555.8,.009,'L2',3.38,2.15,'892C · Woodlands'),
 BAY:facility('BAY',4469.6,7800.1,-2.576,'地面',0,2.2,'Bayfront Plaza')
}
const sites=Object.values(garages)
export function localPoint(g,p){
 const x=p.x-g.x,z=p.z-g.z
 return {u:x*g.c+z*g.s,v:x*g.s-z*g.c}
}
export function sitePoint(g,u,v,heading=0){
 return {x:g.x+g.c*u+g.s*v,z:g.z+g.s*u-g.c*v,h:g.h+heading}
}
function deck(id,name,g,u,v,angle=0,height=g.height,level=g.level){
 const p=sitePoint(g,u,v,angle)
 return {id,name,...p,level,c:cos(p.h),s:sin(p.h),source:g.id,floor:height}
}
export const decks=[
 deck('PGB','榜鹅 · Waterway Point B1',garages.PGL,0,55),
 deck('W5G','兀兰 · 892C L1',garages.W57,-10.8,33,0,0,'L1'),
 deck('W57','兀兰 · 892C L2',garages.W57,0,55),
 deck('BFP','滨海湾 · Bayfront Plaza',garages.BAY,-8.4,31,-PI/2)
]
export function entryPose(lot,aim){
 const g=garages[lot.source]
 return {...sitePoint(g,-2.02,-7.2),garage:{id:g.id,queue:0,arm:0,delay:0,leaving:false,aim},elev:.073}
}
export function deckPose(lot){
 return {garage:{id:lot.source,queue:42,arm:0,delay:0,leaving:true},elev:lot.floor+.073}
}
export function garageAt(p){
 if(!p)return
 const g=garages[p.garage?.id]
 if(g&&abs(g.x-p.x)<90&&abs(g.z-p.z)<90)return g
}
export function garageFloor(g,u,v){
 if(!g.height||g.id==='W57'&&u< -5.4&&v<37)return 0
 // Smooth landings, with a second flat approach to L1 at Woodlands.
 const n=g.id==='W57'?19:26,t=v-(35-n)
 return g.height*(t<=0?0:t<4?t*t/8:t<n?t-2:t<n+4?n-(n+4-t)**2/8:n)/n
}
export function garageGrade(g,u,v,h){
 return Math.atan((garageFloor(g,u,v+.2)-garageFloor(g,u,v-.2))*2.5*cos(h-g.h))
}
// An arriving car at the reader, then a turn into an adjacent run of bays.
// Its travel is continuous. Time and both arms are part of the car save.
export function queuePose(g,q){
 const d=clamp(q-2.35,0,36)*1.92
 let u=-2,v=2+d,h=0
 if(g.height&&v>40){
  const a=min((v-40)/9,PI*.5)
  u=-2-9*(1-cos(a));v=40+9*sin(a);h=-a
 }else if(!g.height&&v>18){
  const a=min((v-18)/7,PI*.5)
  u=-2-7*(1-cos(a));v=18+7*sin(a);h=-a
 }
 return {...sitePoint(g,u,v,h),u,v,elev:garageFloor(g,u,v)+.073,pitch:garageGrade(g,u,v,g.h+h),spec:'taxi',vSpeed:d?1.92:0}
}
export function garageTick(c,dt){
 if(!c.garage)return
 const g=garageAt(c)
 if(!g){delete c.garage;return}
 const s=c.garage,{u,v}=localPoint(g,c)
 if(v< -10||v>85||abs(u)>23){delete c.garage;return}
 s.queue=min(42,s.queue+dt)
 const leaving=s.leaving
 const approaching=leaving?v<12&&v>g.gate+2&&u>.75:v>g.gate-7.5&&v<g.gate-2&&u<-.75
 if(approaching&&abs(c.v)<.12&&s.queue>6)s.delay+=dt
 const passed=leaving?v<g.gate-3:v>g.gate+3
 if(passed){s.delay=0;s.leaving=!leaving}
 const raise=(!leaving&&s.queue>1.57&&s.queue<5.6)||s.delay>.72
 s.arm=clamp(s.arm+(raise?1:-1)*dt*1.54,0,1)
}
function approaching(c,x,z){
 for(const g of sites){
  if(abs(g.x-x)>17||abs(g.z-z)>17)continue
  const {u,v}=localPoint(g,{x,z})
  const leaving=!g.height&&u>.75&&v>7.5&&v<14&&cos(c.h-g.h)<-.8
  if(v< -9||v>3&&!leaving||abs(u)>4.85||abs(c.elev-.073)>.5)continue
  if(abs(cos(g.h-c.h))<.55)continue
  if(c.spec==='bus'||c.hired||(c.height||0)>g.clearance)return g
  if(u>0&&!leaving&&v<2.8)continue
  c.garage={id:g.id,queue:v< -5.6?0:42,arm:0,delay:0,leaving}
  return g
 }
}
export function floorContains(g,u,v,walk=false){
 if(!g.height)return true
 if(v<0)return true
 const edge=walk?5.12:4.67
 if(v<=38&&abs(u)<=edge)return true
 if(g.id==='W57'&&u<0&&u> -15.95&&v<36&&(v<16||u< -5.58))return true
 if(v>=37.4&&v<=59.25&&abs(u)<14.6){
  if(u>8.45&&v>43.75)return walk
  return true
 }
 return false
}
export function garageStep(c,x,z,h,width=.94,length=2.5){
 if(!c.garage&&abs(x-9119)>16&&abs(x+3402)>16&&abs(x-4470)>16)return null
 const g=garageAt(c)||approaching(c,x,z)
 if(!g)return null
 const {u,v}=localPoint(g,{x,z}),before=localPoint(g,c)
 const d=h-g.h,front=abs(cos(d))*length+abs(sin(d))*width
 const side=abs(sin(d))*length+abs(cos(d))*width
 if(c.spec==='bus'||(c.height||0)>g.clearance||c.hired){
  if(v+front>0&&v>before.v&&abs(u)<4.7)return {hit:'height'}
  return null
 }
 const s=c.garage
 if(!s)return null
 if(v< -9||!g.height&&(v>44||abs(u)>14)||v<0&&abs(u)>6){
  delete c.garage
  return null
 }
 const exit=s.leaving
 if(abs(v-g.gate)<front+.16){
  if((u>0)!==exit||abs(u)<side+.17||abs(u)+side>4.52)return {hit:'lane'}
  if(s.delay<.72||s.arm<.94)return {hit:'gate'}
 }
 const waiting=queuePose(g,s.queue)
 if(hypot(waiting.u-u,waiting.v-v)<length+2.63&&abs(u-waiting.u)<width+1.05&&
  hypot(waiting.u-u,waiting.v-v)<hypot(waiting.u-before.u,waiting.v-before.v))return {hit:'queue'}
 if(g.height){
  for(const a of [-width,width])for(const b of [-length,0,length]){
   const U=u+a*cos(d)+b*sin(d),V=v-a*sin(d)+b*cos(d)
   if(!floorContains(g,U,V))return {hit:'kerb'}
  }
 }
 // Use the plane through the two tyre-contact lines at a grade break.
 // A centre tangent alone lets the low nose clip the top of a landing.
 const axles=personalCar(c.spec)?.axles
 const frontAxle=-(axles?.[0].z??-1.36),rear=axles?.[1].z??1.34
 const sample=dv=>garageFloor(g,u+dv*sin(d),v+dv*cos(d))
 const a=sample(frontAxle),b=sample(-rear)
 return {elev:(rear*a+frontAxle*b)/(frontAxle+rear)+.073,pitch:atan2(a-b,frontAxle+rear)}
}
