import {garages,sitePoint,garageFloor,garageAt,queuePose} from './sg-garages.js'
import {stairHeight} from './sg-garage-walk.js'
import {trimScenery} from './sg-clearance.js'
import {box,plane,face,pole,wall,model,WHITE,PI} from './geo.js'
import {draw,LIT} from './render.js'
import {label} from './paint.js'

const steel=0x263641,ivory=0xe1e2d8,yellow=0xffc83d,aqua=0x00a392,blue=0x1564a4
const cache=new Map(),labels=new Map()
const text=(word,sub='',bg='#103e56')=>{
 const key=word+sub+bg
 if(!labels.has(key))labels.set(key,label(word,bg,'#fff',4,sub,2))
 return labels.get(key)
}
function panel(u,y,v,w,h,word,sub,bg,heading=0){
 // The scene draws both faces. Give the sign a metal back so the
 // opposite lane cannot see reversed lettering through the panel.
 const side=Math.abs(Math.sin(heading))>.5
 box(u+.059*Math.sin(heading),y,-v-.059*Math.cos(heading),side?.076:w+.048,h+.048,side?w+.048:.076,steel,true)
 wall(u,y,-v,w,h,heading,WHITE,text(word,sub,bg))
}
function post(u,y,v,h=2.98,accent=yellow){
 box(u,y+h/2,-v,.52,h,.54,ivory)
 box(u,y+.63,-v,.56,1.23,.58,accent)
 for(let j=0;j<3;j++)box(u,y+.25+j*.36,-v,.57,.16,.59,steel)
 box(u,y+1.93,-v,.54,.33,.57,accent)
}
function strip(g,u,w,v,n,col,y=.058){
 const p=(u,v)=>[u,garageFloor(g,u,v)+y,-v]
 face(p(u-w/2,n),p(u+w/2,n),p(u+w/2,v),p(u-w/2,v),col)
}
function arrow(x,y,v,sign=1){
 for(const k of [-1,1])plane(x+k*.28,y,-v-.72*sign,.22,1.13,WHITE,0,1,1,-k*sign*.57)
 plane(x,y,-v,.24,2.64,WHITE)
}
function kiosk(x,side){
 box(x,.56,-5,.43,1.12,.53,steel)
 box(x,.98,-5,.46,.41,.56,ivory)
 box(x,1.01,-5+side*.287,.31,.24,.019,0x253440)
 for(let j=0;j<3;j++)box(x-.083+.08*j,1.04,-5+side*.303,.048,.041,.022,0x7acced)
}
function lintel(g){
 const surface=g.id==='BAY'
 const cap=g.clearance
 if(g.id==='W57'){
  plane(0,.051,5.84,10.9,12,0x566067)
  for(const u of [-4.25,4.25])plane(u,.056,4.91,.113,10,yellow)
  plane(0,.058,4.86,.128,10,ivory)
 }
 for(const d of [-1,1]){
  const x=d*4.58
  pole(x,1.65,-.3,.105,3.3,steel)
  box(x,cap+.06,-.3,.21,.12,.2,yellow)
  box(d*1.63,.081,-1,2.56,.03,.24,ivory)
  kiosk(d*.26,-d)
 }
 box(0,2.75,-.3,9.58,.99,.36,steel,true)
 panel(-2.18,2.75,.11,4.14,.76,'↓  IN   '+g.level,(g.id==='W57'?'':'SIM · ')+cap+' m  MAX','#0a6d73')
 panel(2.18,2.75,.11,4.14,.76,'NO ENTRY','EXIT ONLY','#9b353c')
 panel(2.18,2.75,.49,4.14,.76,'EXIT  ↑','KEEP LEFT','#0b784e',PI)
 for(let i=0;i<19;i++)box(-4.5+i*.5,cap+.064,-.28,.503,.123,.48,i%2?yellow:steel,true)
 box(0,.114,-5,.65,.183,3.1,0xf0b73f)
 for(const d of [-1,1])for(const v of [4.1,5.9]){
  pole(.19*d,.418,-v,.053,.673,yellow)
  pole(.19*d,.52,-v,.057,.084,steel)
 }
 if(surface){
  for(let i=-3;i<=3;i++)plane(-4.95+i*1.21,.075,-22.73,.6,1.82,ivory)
  for(let i=0;i<9;i++){
   plane(-5,.066,-27-i,.095,.55,yellow)
   plane(5,.066,-27-i,.095,.55,yellow)
  }
  for(let v of [11,34]){arrow(-1.4,.072,v);arrow(1.4,.072,v,-1)}
  for(let i=0;i<2;i++)pole(-11.9,2.2,-28-i*8,.077,4.4,steel)
  panel(-11.9,3,28,2.61,.72,'BAYFRONT','GARDENS  ·  WALK','#256247',-PI/2)
 }
}
function light(x,y,v){
 box(x,y,-v,2.14,.092,.22,0x65717c,true)
 plane(x,y-.049,-v,2.02,.173,0xfff9de,LIT)
}
function ramp(g){
 const bas=g.id==='PGL',shade=bas?aqua:blue
 for(let i=0;i<39;i++){
  const a=garageFloor(g,0,i),b=garageFloor(g,0,i+1)
  strip(g,0,10.86,i,i+1,0x565f64,.055)
  strip(g,0,.12,i,i+1,ivory,.065)
  for(const s of [-1,1]){
   strip(g,s*4.16,.105,i,i+1,yellow,.065)
   strip(g,s*4.8,1.05,i,i+1,0x85aea5,.078)
   if(!bas&&s<0&&i<16)continue
   const x=5.35*s
   for(const [lo,hi,col] of [[0,.24,steel],[.24,.9,ivory],[.9,1.27,shade],[1.27,3.33,ivory]]){
    face([x,a+hi,-i],[x,b+hi,-i-1],[x,b+lo,-i-1],[x,a+lo,-i],col)
   }
   if(i%3===0)box(x-s*.06,a+.55,-i,.084,.4,.21,yellow)
  }
  const point=(u,y,v)=>[u,y+3.32,-v]
  face(point(-5.4,a,i),point(5.4,a,i),point(5.4,b,i+1),point(-5.4,b,i+1),0x99a3a1)
  if(i%5===2)for(const s of [-1,1])light(2.4*s,a+3.23,i)
 }
 panel(-2.35,2.86,8.2,4.43,.71,bas?'B1  ↓':'←  L1     L2  ↑','10 km/h','#0b646b')
 for(let v of [16,30]){
  const y=garageFloor(g,0,v)
  panel(-2.47,y+2.79,v,4,.64,g.level+'   ↑','KEEP LEFT','#125782')
  panel(2.47,y+2.79,v+.08,4,.64,'EXIT   ↑','SLOW','#186044',PI)
 }
 if(!bas){
  plane(-10.65,.057,-18.4,10.67,36.8,0x566067)
  box(-10.7,3.56,-18.4,10.7,.42,36.8,0xa8aba5,true)
  box(-10.7,1.64,-36.6,10.7,3.3,.2,ivory)
  panel(-10.8,2.08,36.45,5.93,.97,'892C   ·   L1','WOODLANDS DRIVE 50')
  for(let j=2;j<=33;j+=5)light(-11,3.29,j)
  for(const v of [4,16,27,35])post(-15.64,0,v)
 }
}
function mezzanine(g){
 const y=g.height,bas=y<0
 const shade=bas?aqua:blue
 plane(0,y+.056,-48.5,29.65,22.6,0x536067)
 if(!bas)box(0,y+3.47,-48.5,29.75,.28,22.8,0x97a29e,true)
 else{
  box(-3.2,y+3.27,-48.5,23.56,.25,22.8,0x899497,true)
  box(11.75,y+3.27,-40.76,6.6,.25,6.34,0x899497,true)
  box(11.75,y+3.27,-57.6,6.6,.25,4.96,0x899497,true)
  box(13.64,y+3.27,-49,2.64,.25,11.6,0x899497,true)
 }
 for(let d of [-1,1]){
  const x=14.73*d
  box(x,y+1.62,-48.47,.22,3.38,22.99,ivory)
  box(x,y+.88,-48.47,.28,.39,22.99,shade)
  box(x,y+.21,-48.47,.28,.37,22.99,steel)
  box(d*10.05,y+1.62,-37.37,9.6,3.38,.28,ivory)
  for(let v of [38,44,51,59])post(14.33*d,y,v,3.28,shade)
  for(let i=0;i<2;i++)post(6.22*d,y,52+i*6,3.24,shade)
  for(let v=40;v<=57;v+=5){
   light(d*3.73,y+3.09,v)
   if(d<0||!bas)light(d*10.34,y+3.09,v)
  }
  arrow(-1.85*d,y+.08,40,d)
 }
 box(0,y+1.62,-59.76,29.43,3.38,.31,0xb8c3bd)
 box(0,y+.83,-59.53,29.41,.56,.24,shade)
 panel(0,y+2.03,59.56,6.5,1.24,g.tag,g.level+'  ·  01   02   03')
 panel(1.94,y+2.75,37.73,3.83,.67,'EXIT  ↑','KEEP LEFT','#245a40',PI)
 if(!bas)return
 // Basement refuge and a stairwell opening in the real ceiling.
 for(let i=0;i<2;i++)for(let step=0;step<10;step++){
  const v=44.45+i*5.2+step*.36
  const h=stairHeight(g,v+.001)
  box(10.5,h-.056,-v-.18,3.79,.19,.37,0xb5c5bf,true)
  plane(10.5,h+.046,-v-.053,3.76,.09,yellow)
 }
 box(10.5,y/2-.055,-48.85,3.79,.18,1.62,0xa7b7b3,true)
 box(10.5,-.055,-54.24,3.79,.18,2.06,0xa7b7b3,true)
 for(const u of [8.5,12.5]){
  box(u,.25,-49.54,.22,7.5,11.26,0xb9c7c3)
  for(let v=44.18;v<54;v+=1.1){
   const x=u+(u<10?.18:-.18),h=stairHeight(g,v)
   box(x,h+.56,-v,.05,1.08,.05,steel)
   box(x,h+1.08,-v,.095,.095,1.12,aqua)
  }
 }
 panel(10.5,y+2.76,43.81,4.04,.68,'MALL  ↑','L1  ·  SHOPS','#006c66')
 panel(10.5,2.66,55.57,3.95,.72,'B1  ↓','CAR PARK','#006c66',PI)
 for(let i=0;i<9;i++)plane(10.57-i*1.49,y+.085,-42.9,1.07,.19,0x79edd0)
 // A continuous upper concourse, not a second map.
 plane(-.05,.037,-62.51,27.8,14.64,0xc5cecc)
 for(let i=-12;i<13;i+=2)plane(i,.046,-62.51,.026,14.66,0x7a908e)
 for(let v=56;v<70;v+=2)plane(0,.046,-v,27.5,.032,0x7a908e)
 box(0,4.07,-57.28,28.4,.24,26.6,ivory,true)
 box(-2.74,1.89,-55.1,22.4,3.9,.21,0x426975)
 box(0,1.89,-69.88,28,4,.21,0x30444e)
 for(let d of [-1,1]){
  box(13.76*d,1.89,-62.4,.2,4,15,0x385b62)
  for(const v of [56.7,62,67.2])for(let i=0;i<2;i++)light(d*(3+i*6),3.87,v)
 }
 panel(-1,2.37,55.25,8,1.26,'WATERWAY POINT','B1  CAR PARK  ←','#14465c',PI)
 for(const [x,word,bg]of [[-9,'PAPER & INK','#305169'],[0,'KOPI','#785238'],[9,'FRESH','#246548']]){
  panel(x,2.96,69.65,7.51,1.29,word,'',bg)
  for(let j=-3;j<=3;j++){
   box(x+j,1.18,-69.42,.059,2.37,.11,steel)
   for(let i=0;i<3;i++){
    box(x+j+.36,.26+i*.69,-69.55,.57,.39,.22,[0xedd3a8,0xaad3bc,0xe27d58][(i+j+3)%3])
    box(x,.012+i*.69,-69.32,7.93,.054,.44,ivory)
   }
  }
 }
}
function envelope(g){
 if(g.id!=='W57')return
 for(let i=0;i<6;i++){
  const y=i*3.12
  for(const side of [-1,1]){
   const x=16.3*side
   for(const v of [0,9,18,27,36,45,54,63,72,81,88.75])box(x,y+1.56,-v,.54,3.17,.69,ivory)
   box(x,y+.45,-44.4,.44,.9,89,0xb1bebc)
   box(x,y+1.17,-44.4,.34,.18,89,blue)
   for(let n=0;n<3;n++)box(x,y+1.53+n*.39,-44.4,.36,.11,89,0x7b9697)
   if(i===0)box(side*10.76,y+1.5,0,11.13,3,.23,ivory)
  }
  if(i>0){
   box(0,y+.47,0,32.7,.97,.49,0xc2cecc)
   box(0,y+1.23,0,32.6,.34,.52,blue)
   for(let j=-1;j<=1;j++)box(j*8,y+1.62,0,.44,3.24,.52,ivory)
  }
  if(i>=3)box(0,y+.13,-44.4,32.7,.26,89,0x939b9d,true)
 }
 box(0,9.29,-88.7,32.86,18.62,.36,0xb6c4be)
 box(0,18.51,-44.36,33.15,.43,89.1,0x93a09f,true)
 panel(-8,6.72,-.35,7.38,2.3,'892C','WOODLANDS  DR  50','#145a67')
}
function geometry(g){
 if(!cache.has(g)){
  const fixed=model(()=>{
   lintel(g)
   if(g.height){envelope(g);ramp(g);mezzanine(g)}
  })
  const boom=model(()=>{
   for(let j=0;j<13;j++)box(.14+j*.267,0,0,.269,.098,.106,j%2?0xeb4f3f:ivory,true)
  })
  cache.set(g,{fixed,boom})
 }
 return cache.get(g)
}
export function prepareGarages(){
 for(const g of Object.values(garages))geometry(g)
}
export function drawGarages(cam,c,vehicle){
 for(const g of Object.values(garages)){
  if(Math.hypot(g.x-cam[0],g.z-cam[2])>(g.id==='W57'?510:210))continue
  const {fixed,boom}=geometry(g)
  draw(fixed,g.x,0,g.z,g.h)
  const state=garageAt(c)===g?c.garage:null
  for(const side of [-1,1]){
   const p=sitePoint(g,.24*side,g.gate)
   const lift=(!!state?.leaving===(side>0)?state?.arm:0)||0
   draw(boom,p.x,1.18,p.z,g.h+(side<0?PI:0),0,-lift*1.54)
  }
  if(state&&!c.studio){
   const q=queuePose(g,state.queue)
   vehicle({...q,v:state.queue>31?0:q.vSpeed,model:undefined,door:0,steer:0,throttle:0,travel:Math.min(55,state.queue*1.92),brake:state.queue<2.35,night:c.night},false)
  }
 }
}

// Cut back the mall's procedural arcade and the courtyard paving that
// extends below the cadastral shell. The main roof and homes above stay put.
const aperture={cells:new Map(),size:32,portals:true,deep:true}
function opening(g,l,r,back,end,bottom,top){
 const {c,s,x,z}=g,U=c*x+s*z,V=s*x-c*z
 const cut=[[c,s,U+l],[-c,-s,-U-r],[s,-c,V+back],[-s,c,-V-end],[0,0,bottom,1],[0,0,-top,-1]]
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const key=(Math.floor(x/32)+i)+(Math.floor(z/32)+j)*65536
  if(!aperture.cells.has(key))aperture.cells.set(key,[])
  aperture.cells.get(key).push(cut)
 }
}
opening(garages.PGL,-5.36,5.36,-.52,39,-3.45,3.25)
opening(garages.PGL,8.38,12.6,43.65,55.36,-3.45,3.82)
export function clearGaragePortal(batch){
 trimScenery(batch,null,aperture)
}

// The clearance survey and renderer use the same fixed meshes.
export function visitGarages(visit){
 for(const g of Object.values(garages))visit(geometry(g).fixed,'garage',g.x,0,g.z,g.h)
}
