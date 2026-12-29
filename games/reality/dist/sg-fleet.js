// Singapore fleet. Dimensions are in metres. Local forward is -Z.
// Toyota Prius XW50 1.8, Singapore brochure 4540 / 1760 / 1470, WB 2700
// https://i.i-sgcm.com/new_cars/cars/11829/brochures/brochure_20181024032745.pdf#page=9
// Livery reference https://zig.live/a-look-at-how-comfortdelgro-taxi-has-evolved-through-the-decades/
// MAN NL323F Euro VI 12 m with Gemilang body and 1.92 x .32 front LED board
// https://landtransportguru.net/man-a22-euro-6/
// Coachwork, dashboard layout, fittings and plates are original approximations.
import {PI,T,C,S,WHITE,clamp,model,face,wall,plane,box,blob,pole,local} from './geo.js'
import {LIT,surface,materials,refreshTexture,rearPass,software,uploadMaterials,draw as levelDraw,sphereVisible,apparentRadius} from './render.js'
import {onGround,groundCamera} from './sg-hills.js'
import {txt,rect} from './paint.js'
import {prepareCars,drawCar} from './sg-coachwork.js'
import {personalCar} from './sg-cars.js'
import {a22FrontRims} from './sg-a22-wheel.js'
import {buildA22Gear} from './sg-a22-running.js'
import {drawPedals,wheelAngle,wheelRoll} from './sg-running.js'
import {coachPlate,coachPlateHeight,coachInset,electricCoach,recovery,fleetSpecs as specifications} from './sg-coaches.js'
import {doorCount,doorProgress,doorLeaves} from './sg-doors.js'
import {fitSaloon} from './sg-saloon.js'
import {rearHinge,taxiRider} from './sg-hire.js'
import {drawRider} from './sg-rider.js'
import {drawWindscreen,rainSurface,windscreen} from './sg-glass.js'
import {drawLights,lamps} from './sg-lamps.js'
import {coachLenses} from './sg-coach-lamps.js'
import {gearLabel} from './driver.js'
const dark=0x161b21,coal=0x242c35,black=0x090d12,metal=0x95a2ad,chrome=0xdce5eb,
 blue=0x0872c9,navy=0x044286,green=0x9bda23,lime=0xb1e637,amber=0xffb334,
 sides=[-1,1],axBus=specifications.A22.axles,axTaxi=[-1.375,1.325],g={}
function rod(a,b,r,c,n=6,t=0){
 const [x,y,z]=b.map((u,i)=>u-a[i]),d=Math.hypot(x,y,z),u=Math.hypot(x,z)
 if(d<.00001)return
 const dx=x/d,dy=y/d,dz=z/d,ax=u?z/u:1,az=u?-x/u:0
 const p=(v,k)=>[v[0]+r*(ax*C(k)+dy*az*S(k)),v[1]+r*(dz*ax-dx*az)*S(k),v[2]+r*(az*C(k)-dy*ax*S(k))]
 for(let i=0;i<n;i++){
  const k=i*T/n,l=(i+1)*T/n
  face(p(a,k),p(a,l),p(b,l),p(b,k),c,t,.86+.14*C(k+.4))
 }
}
const lit=(x,y,z,w,h,a,c)=>wall(x,y,z,w,h,a,c,LIT)
const panel=(x,y,z,w,h,a,t)=>wall(x,y,z,w,h,a,WHITE,t)
const badge=(name,bg,fg,w=512,h=128)=>surface(w,h,(ctx)=>{rect(ctx,bg,0,0,w,h);txt(ctx,name,w/2,h*.5,h*.82,fg,w*.94,800)},2)
function stream(w,h,fn){
 const id=surface(w,h,fn,2,1),canvas=materials[id].c
 let key=null
 return {id,canvas,update(k,paint){
  if(key===k)return
  key=k
  const ctx=canvas.getContext('2d')
  ctx.save();paint(ctx,w,h);ctx.restore()
  if(materials[id].handle!=null||materials[id].ptr!=null)refreshTexture(id,canvas)
 }}
}
function rubber(s,bus,tyreOnly=false){
 const r=bus?.498:.316,w=bus?.142:.097
 const pt=(a,k,x)=>[x*s,r*k*C(a),r*k*S(a)]
 const ring=(x,k,u,j,c,n=24)=>{
  for(let i=0;i<n;i++){
   let a=i*T/n,b=(i+1)*T/n
   face(pt(a,k,x),pt(b,k,x),pt(b,j,u),pt(a,j,u),c,0,.9+.09*C(a*3))
  }
 }
 ring(-w,.925,-w*.73,1,0x212229)
 ring(-w*.73,1,w*.73,1,0x191a1d)
 ring(w*.73,1,w,.925,0x292b30)
 ring(w,.925,w,.68,0x191b1f)
 if(tyreOnly)return
 ring(w,.685,w+.009,.633,chrome)
 ring(w+.009,.633,w-.014,.61,metal)
 ring(w-.014,.61,w-.014,0,0x363941)
 for(let i=0;i<10;i++){
  let a=T*i/10,b=a+(bus?.205:i%2?.14:.22)
  face(pt(a,.62,w),pt(b,.62,w),pt(b+.26,.19,w+.016),pt(a+.19,.19,w+.016),bus?metal:i%2?chrome:0x88939c)
  face(pt(a,.62,w),pt(a,.62,w-.014),pt(a+.19,.19,w+.002),pt(a+.19,.19,w+.016),0x666971)
  if(bus)face(pt(a,.25,w+.018),pt(b,.25,w+.018),pt(b,.31,w+.018),pt(a,.31,w+.018),0x1b2227)
 }
 ring(w+.015,.21,w+.028,.17,metal,16)
 ring(w+.028,.17,w+.028,0,0x424a53,16)
 ring(w+.03,.105,w+.03,0,chrome,12)
}
function arch(side,cz,zr,y,r){
 for(let j=0;j<18;j++){
  const a=-.24+(PI+.48)*j/18,b=a+(PI+.48)/18
  const f=(t,k)=>[side*zr,y+(r+k)*S(t),cz+(r+k)*C(t)]
  face(f(a,0),f(b,0),f(b,.027),f(a,.027),coal)
  face(f(a,0),f(b,0),f(b,0).map((v,i)=>i?v:v-side*.20),f(a,0).map((v,i)=>i?v:v-side*.20),black)
 }
}
function wing(bus,ev=false,inside=false){
 for(const s of sides){
  if(ev){
   if(inside){
    // Portrait screens just inside each pillar. The two feeds are the
    // same live rear passes as the conventional mirrors.
    const x=s>0?1.046:-.881,z=s>0?-5.732:-5.856
    rod([x,2.421,z],[x,2.087,z],.018,black)
    box(x,1.979,z,.174,.434,.049,coal,true)
    panel(x,1.982,z+.031,.15,.396,-s*.046,g.mirror[s].id)
    lit(x+.057,1.773,z+.033,.012,.004,0,0x50fec2)
   }else{
    rod([s*1.199,2.792,-5.559],[s*1.364,2.813,-5.642],.043,dark)
    box(s*1.381,2.813,-5.645,.094,.087,.136,black,true)
    wall(s*1.384,2.811,-5.575,.046,.042,0,0x475161)
   }
  }else if(bus){
   const z=s>0?-5.94:-6.41
   rod([s*1.20,2.64,-5.75],[s*1.44,2.54,z],.044,dark)
   rod([s*1.44,2.54,z],[s*1.46,2.12,z],.031,dark)
   box(s*1.46,2.087,z,.236,.55,.131,dark,true)
   for(const k of [0,1])panel(s*1.46,k?1.898:2.17,z+.079,.211,k?.14:.367,-s*.22,g.mirror[s].id)
  }else{
   rod([s*.755,.91,-.739],[s*.915,.928,-.647],.028,black)
   blob(s*.949,.954,-.658,.127,.082,.092,blue,10,5)
   box(s*.949,.929,-.584,.227,.106,.046,black,true)
   panel(s*.949,.932,-.546,.204,.092,-s*.18,g.mirror[s].id)
   lit(s*.95,.934,-.731,.168,.013,PI,0xfff6cf)
  }
 }
}
// Ring stations along the Prius Kammback silhouette. Lower strips follow wheel apertures.
const spine=[[-2.27,.576,.617],[-2.2,.668,.747],[-2,.733,.831],[-1.78,.788,.855],[-1.375,.836,.88],[-.99,.884,.873],[-.72,.899,.878],[-.27,.911,.88],[.19,.922,.88],[.69,.958,.879],[1.325,1.014,.88],[1.75,1.032,.855],[2.12,1.008,.82],[2.27,.983,.712]]
function sample(lines,z){
 let j=1
 while(j<lines.length-1&&lines[j][0]<z)j++
 const a=lines[j-1],b=lines[j],t=(z-a[0])/(b[0]-a[0])
 return a.map((x,i)=>x+(b[i]-x)*t)
}
const roof=[[-1.071,.875,.796],[-.536,1.246,.709],[-.32,1.36,.666],[-.16,1.43,.639],[.136,1.47,.631],[.446,1.46,.627],[.758,1.41,.637],[1.092,1.327,.643],[1.552,1.202,.648],[2.051,1.074,.67],[2.171,1.012,.69]]
function greenhouse(s,z,t){
 let [,h,w]=sample(roof,z),[,y,x]=sample(spine,z)
 return [s*((1-t)*(x-.06)+t*w),y-.035+(h-y-.022)*t,z]
}
function taxiFlank(s,moving=false,interior=false){
 const door=(a,b)=>s<0&&a>=rearHinge.z&&b<=rearHinge.edge

 const stations=[...new Set([...spine.map(p=>p[0]),rearHinge.edge,...axTaxi.flatMap(z=>[z-.358,z+.358,...Array.from({length:15},(_,i)=>z+.356*C(PI*i/14))])])].sort((a,b)=>a-b)
 const belt=(s,z)=>{
  let [,h,w]=sample(spine,z),cut=Math.min(...axTaxi.map(k=>Math.abs(z-k)))
  let m=cut<=.3561?.316+Math.sqrt(Math.max(0,.356**2-cut**2)):.153
  return [[s*(w-.068),m,z],[s*(w-.011),m+.034,z],[s*w,h-.098,z],[s*(w-.037),h-.015,z],[s*(w-.061),h,z]]
 }
 const shellTop=(s,z)=>{let [,y,w]=sample(roof,z);return [[0,y,z],[s*w*.84,y-.021,z],[s*w,y-.057,z]]}
  for(let j=1;j<stations.length;j++){
   const z=stations[j-1],q=stations[j],a=belt(s,z),b=belt(s,q)
   if(door(z,q)!==moving)continue
   for(let k=0;k<4;k++)face(a[k],a[k+1],b[k+1],b[k],[navy,blue,0x1785dc,0x56a2da][k])
   if(z<-.99||q>2.12)face(a[4],b[4],[0,b[4][1]+.025,q],[0,a[4][1]+.025,z],0x2289d4)
  }
  const cuts=roof.map(p=>p[0]).concat(rearHinge.z).sort((a,b)=>a-b)
  for(let j=1;j<cuts.length;j++){
   const z=cuts[j-1],q=cuts[j],a=shellTop(s,z),b=shellTop(s,q),glass=q<=-.32||z>=.758
   if(!moving)for(let i=0;i<2;i++)face(a[i],a[i+1],b[i+1],b[i],glass?WHITE:i?0x2286cf:0x4196d8,glass?g.window:0,.91+i*.06)
   if(door(z,q)!==moving)continue
   const u=greenhouse(s,z,0),v=greenhouse(s,q,0)
   face(u,v,b[2],a[2],q<-.536||z>=1.552?blue:WHITE,q<-.536||z>=1.552?0:interior?g.glaze:g.window,interior?1:.86)
   rod(a[2],b[2],.021,q<=-.16?blue:0x183451,5)
   rod(u,v,.01,metal,4)
  }
  for(const z of moving?[.202,1.055]:s<0?[.121,.172,1.513]:[.121,.172,1.075,1.513])rod(greenhouse(s,z,0),greenhouse(s,z+.031,1),z<.25?.028:.022,black,5)
  for(const z of moving?[.206,1.077]:[-.836,.146,1.118]){
   let [,h,w]=sample(spine,z)
   rod([s*(w-.002),.336,z],[s*(w+.002),h-.098,z],.004,navy,4)
  }
  for(const z of moving?[.89]:s<0?[-.059]:[-.059,.89]){
   blob(s*.874,.769,z,.018,.019,.095,0x152c3e,8,3)
   box(s*.882,.772,z,.018,.022,.164,chrome,true)
  }
 if(moving){
  box(-.812,.633,.583,.071,.532,.776,coal)
  box(-.764,.645,.551,.043,.056,.397,black,true)
  box(-.754,.749,.481,.014,.027,.119,chrome)
  rod([-.826,.876,.206],[-.808,.92,1.072],.016,dark)
  for(const z of [.205,1.073])rod([-.809,.377,z],[-.805,.922,z],.018,black)
 }
}
function taxiBody(){
 box(0,.198,.011,1.36,.12,4.13,black,true)
 box(0,.57,-1.127,1.329,.449,1.153,dark)
 box(0,.602,1.561,1.321,.659,.948,black)
 box(0,.71,1.095,1.404,.611,.149,coal)
 box(0,.511,.875,1.441,.177,.426,dark)
 box(0,.268,.636,1.64,.032,.914,dark)
 for(const s of sides){
  box(s*.388,.473,.02,.465,.159,.451,coal)
  box(s*.388,.715,.197,.473,.508,.119,dark)
  blob(s*.388,1.087,.193,.139,.114,.085,dark,10,5)
  blob(s*.388,1.082,1.116,.144,.108,.081,coal,10,5)
  taxiFlank(s)
  box(s*.839,.164,-.023,.063,.062,1.963,navy,true)
  for(const z of axTaxi)arch(s,z,.869,.316,.347)
  panel(s*.884,.568,-.349,.764,.199,-s*PI/2,g.comfort)
  lit(s*.875,.728,-1.25,.125,.013,-s*PI/2,chrome)
  // Swept lamps and the vertical boomerang tail strips.
  const p=[s*.294,.594,-2.293],u=[s*.711,.688,-2.229],v=[s*.846,.799,-1.832]
  const apex=[s*.772,.533,-2.169],corner=[s*.722,.262,-2.225]
  face(p,u,apex,[s*.415,.52,-2.288],0x222c35)
  face(u,v,[s*.843,.711,-1.996],apex,0x536579)
  face([s*.446,.508,-2.28],apex,corner,[s*.591,.221,-2.262],0x19252d)
  rod(p,u,.016,chrome,5,LIT);rod(u,v,.017,WHITE,5,LIT)
  rod([s*.324,.578,-2.297],[s*.613,.588,-2.283],.013,0xc4deed,6)
  blob(s*.566,.612,-2.283,.053,.037,.017,0xe7f7ff,12,5)
  rod([s*.705,.525,-2.238],corner,.014,WHITE,6,LIT)
  rod(corner,[s*.644,.276,-2.245],.012,WHITE,6,LIT)
  rod([s*.213,.581,-2.289],[s*.297,.594,-2.292],.013,black)
  rod([s*.038,.561,-2.294],[s*.272,.579,-2.294],.021,dark)
  const a=[s*.426,.984,2.274],b=[s*.707,.882,2.272],c=[s*.802,.416,2.15]
  rod(a,b,.033,0xad1b23);rod(b,c,.034,0xae121f)
  rod([s*.699,.885,2.278],[s*.778,.708,2.23],.015,0xff5043,5,LIT)
  rod([s*.662,.843,2.259],[s*.839,.964,1.815],.029,0xdf2732)
 }
 for(const sign of sides){
  const z=sign*2.27,[,y,w]=sample(spine,z)
  wall(0,(y+.153)/2,z,w*2,y-.153,0,blue)
  panel(0,sign>0?.557:.411,z*1.005,.46,.116,sign>0?0:PI,sign>0?g.rearPlate:g.frontPlate)
  panel(0,sign>0?.794:.563,sign*2.288,.101,.073,sign>0?0:PI,g.toyota)
 }
 face([-.515,.471,-2.274],[.515,.471,-2.274],[.583,.185,-2.274],[-.583,.185,-2.274],black)
 for(let k=0;k<5;k++)wall(0,.223+k*.039,-2.278,1.068,.008,0,coal)
 box(0,1.009,2.162,1.526,.053,.179,navy,true)
 wall(0,.938,2.277,1.26,.109,0,black)
 panel(-.448,.743,2.278,.224,.045,0,g.prius)
 for(let s of sides)lit(.52*s,.262,2.279,.197,.026,0,0xb12a2d)
 box(0,1.487,.109,.508,.043,.167,dark,true)
 box(0,1.564,.109,.482,.127,.142,0x0c222b,true)
 for(const s of sides)box(.246*s,1.566,.109,.014,.125,.132,chrome)
 wing(false)
}
function taxiRoof(hire){
 for(let s of sides)panel(0,1.56,s*.076+.109,.463,.107,s<0?PI:0,hire?g.busy:g.free)
}

const doorZ=specifications.A22.doors
function coach(){
 // Chassis, glazed band, crowned roof and roof-mounted climate unit.
 fitSaloon('A22',specifications.A22,rod)
 // Rain channels over the black belt; flush glazing caps at the four corners.
 for(const s of sides){
  box(1.268*s,2.769,0,.051,.054,11.791,0x262f37)
  for(const j of sides){
   const arc=a=>[s*(1.094+.177*S(a)),j*(5.797+.192*C(a))]
   for(let i=0;i<6;i++){
    const [x,z]=arc(i*PI/12),[v,b]=arc((i+1)*PI/12)
    for(const [Y,U,c] of [[.241,1.2,green],[1.2,2.869,dark],[2.869,2.954,green]]){
     face([x,U,z],[v,U,b],[v,Y,b],[x,Y,z],c,0,.78+.04*i)
    }
   }
  }
 }
 box(0,2.937,0,2.449,.105,11.81,green,true)
 box(0,3.035,-.766,1.854,.176,5.098,lime,true)
 for(const s of sides)for(let i=0;i<12;i++)wall(s*.934,3.033,-3.147+.075*i,.038,.112,PI/2,0x3c5929)
 for(let i=0;i<2;i++)for(let s of sides){
  let x=.482*s,z=-1.14+i*1.295
  pole(x,3.139,z,.407,.041,coal,16,1)
  plane(x,3.165,z,.746,.746,0x3c4349)
  for(let k=0;k<11;k++)plane(x,3.17,z+(k-5)*.064,.741,.019,metal)
 }
 for(const s of sides){
  const side=-s*PI/2
  const gap=z=>s<0&&doorZ.some(d=>Math.abs(z-d)<.651)
  const split=[-5.847,-5.59,-4.29,-4.02,-2.6,-1.4,-.121,1.179,1.87,3.29,4.53,5.85]
  for(let i=1;i<split.length;i++){
   const u=split[i-1],v=split[i],d=v-u,k=(u+v)*.5
   if(gap(k))continue
   box(s*1.194,2.742,k,.148,.23,d,dark,true)
   box(s*1.194,1.294,k,.148,.133,d,dark,true)
   for(const end of sides)box(s*1.215,1.99,k+end*(d-.038)/2,.115,1.348,.04,dark)
   box(s*1.206,2.899,k,.135,.119,d,green)
   if(d>.39){
    panel(s*1.271,1.976,k,d-.074,1.234,side,g.tinted)
    wall(s*1.274,2.324,k,d-.065,.026,side,black)
    for(const sign of sides)wall(s*1.274,1.984,k+sign*(d*.5-.056),.017,1.233,side,0x465766)
   }
   const a=axBus.find(z=>z>=u&&z<=v)
   if(a===undefined){
    box(s*1.17,.769,k,.205,1.045,d,green,true)
    wall(s*1.274,.342,k,d,.039,side,0x547623)
    wall(s*1.275,.826,u,.014,.922,side,0x70932a)
    lit(s*1.277,.459,k,.123,.04,side,amber)
   }else{
    const points=[u,...Array.from({length:17},(_,k)=>a-.562*C(PI*k/16)),v]
    for(let k=1;k<points.length;k++){
     const slab=z=>Math.abs(z-a)<.56201?.498+Math.sqrt(Math.max(0,.562**2-(z-a)**2)):.25
     const p=points[k-1],q=points[k],b=1.29
     face([1.273*s,b,p],[1.273*s,b,q],[1.273*s,slab(q),q],[1.273*s,slab(p),p],green)
    }
    arch(s,a,1.279,.498,.537)
   }
  }
  panel(1.283*s,.815,-1.586,1.717,.424,side,g.sgbus)
  panel(1.279*s,.824,5.142,1.043,.234,side,g.transit)
  for(let k=0;k<6;k++)wall(s*1.28,.523+k*.07,3.936,.835,.026,side,0x445e2a)
  if(s<0){
   panel(-1.278,2.384,-3.35,1.149,.225,side,g.line.id)
   panel(-1.287,.692,-.448,.264,.281,side,g.wchair)
  }else{
   panel(1.277,1.976,-4.941,1.221,1.213,side,g.window)
  }
  for(const k of sides){
   const a=s*k*.7854
   local(1.181*s,0,k*5.903,a,()=>{
    box(0,1.994,0,.185,1.795,.094,black)
    box(0,.75,0,.186,1.04,.091,green)
    box(0,2.916,0,.185,.105,.099,green)
   })
  }
 }
 for(let d of doorZ){
  box(-1.091,.337,d,.36,.068,1.328,coal)
  wall(-1.276,.37,d,1.338,.045,PI/2,amber)
  box(-1.226,2.688,d,.09,.461,1.3,black)
  box(-1.214,2.918,d,.11,.106,1.3,green)
 }
 for(const k of sides){
  box(0,.67,k*5.913,2.352,.879,.151,green,true)
  box(0,1.99,k*5.933,2.333,1.823,.119,black)
  box(0,2.917,k*5.914,2.324,.123,.145,lime)
  for(const s of sides)lit(s*1.031,2.889,k*5.991,.085,.034,0,k>0?0xfa4234:WHITE)
  panel(0,coachPlateHeight('A22',k<0),k*6.015,.493,.104,k>0?0:PI,k>0?g.busRear:g.busFront)
 }
 panel(0,1.739,-5.996,2.242,1.364,PI,g.cabGlass)
 panel(0,2.678,-6.006,1.92,.32,PI,g.line.id)
 wall(0,.989,-5.995,2.169,.351,PI,dark)
 panel(0,.951,-6.007,.499,.202,PI,g.man)
 for(const s of sides){
  wall(.863*s,.694,-6.004,.533,.31,0,black)
  for(let k=0;k<2;k++)lit(s*(.766+k*.181),.729,-6.013,.145,.098,0,0xeef7ff)
  lit(.85*s,.609,-6.013,.364,.029,0,WHITE)
  lit(1.069*s,.795,-6.013,.088,.059,0,amber)
  coachLenses('A22',6,s)
  for(let k=0;k<13;k++)wall(s*1.277,.989,k*.051+4.746,.026,.257,PI/2,0x2e4924)
 }
 panel(0,2.031,5.999,1.881,.76,0,g.window)
 panel(-.592,2.553,6.008,.531,.282,0,g.number.id)
 panel(0,1.491,6.009,.443,.136,0,g.man)
 wall(0,1.027,6.001,1.813,.574,0,green)
 panel(0,1.142,6.009,.875,.206,0,g.sgbus)
 wall(0,.507,6.003,1.801,.013,0,0x4e8018)
 wing(true)
}
function leaf(){
 box(0,.539,0,.059,.373,.645,dark,true)
 box(0,2.375,0,.059,.155,.645,dark,true)
 for(const sign of sides)box(0,1.51,.304*sign,.059,1.592,.039,black)
 for(let s of sides){
  panel(.032*s,1.512,0,.579,1.595,-s*PI/2,g.tinted)
  lit(.035*s,.721,0,.586,.058,-s*PI/2,amber)
  for(const j of sides)wall(.036*s,1.48,j*.299,.015,1.88,PI/2,metal)
  panel(.038*s,1.395,0,.255,.105,-s*PI/2,g.notice)
 }
}
function lights(bus){
 if(bus){
  lit(0,2.825,6.009,.847,.028,0,0xff3426)
  for(const s of sides)coachLenses('A22',6,s,'brake')
 }else{
  lit(0,1.027,2.253,.541,.021,0,0xff2520)
  for(const s of sides)rod([s*.426,.984,2.293],[s*.707,.882,2.292],.035,0xff2424,5,LIT)
 }
}
function dial(ctx,speed,bus,c){
 rect(ctx,'#071322',0,0,512,128)
 if(bus){
  if(electricCoach(c.model)){
   const byd=c.model==='BC12A04',accent=byd?'#46d6ea':'#86da7e'
   const regen=recovery(c)||0
   const drive=c.brake||c.open?0:clamp(c.throttle||0,0,1)
   if(byd){
    // Combined traction and charge indicator, centred at zero.
    txt(ctx,'CHG',68,36,18,'#77ffbd')
    txt(ctx,'PWR',68,105,18,accent)
    rect(ctx,'#263955',21,60,102,14)
    rect(ctx,regen?'#7afdae':accent,60-37*regen,60,37*regen+61*drive,14)
    rect(ctx,'#e5f5ff',58,55,3,24)
   }else{
    for(let j=0;j<11;j++)rect(ctx,j/10<=speed/100?accent:'#294354',17+j*9,82-j*4,7,14+j*4)
    txt(ctx,regen?'RECOVER':drive?'DRIVE':'READY',63,26,16,accent)
   }
   panelDoors(ctx,c,380,19,accent)
  }else for(let i of [0,1]){
   const x=78+356*i,y=69
   ctx.lineWidth=4;ctx.strokeStyle='#687991';ctx.beginPath();ctx.arc(x,y,55,0,T);ctx.stroke()
   for(let k=0;k<=30;k++){
    ctx.fillStyle=k>=25?'#ff7751':'#dfe6ed'
    ctx.save();ctx.translate(x,y);ctx.rotate(-2.28+4.56*k/30);ctx.fillRect(-1,-49,2,k%5?4:9)
    if(!(k%5)){ctx.translate(0,-34);ctx.rotate(2.28-4.56*k/30);txt(ctx,String(i?k:4*k),0,0,10); }
    ctx.restore()
   }
   ctx.save();ctx.translate(x,y);ctx.rotate(-2.28+Math.min(4.5,i?1.06+speed*.024:speed*.038));rect(ctx,'#ff542a',-2,-48,4,51);ctx.restore()
  }
  if(c.flash&&c.blink){
   ctx.save();ctx.translate(256+c.blink*102,66);ctx.scale(c.blink,1)
   ctx.fillStyle='#93ff59';ctx.beginPath()
   for(const [x,y] of [[-17,-8],[0,-8],[0,-18],[19,0],[0,18],[0,8],[-17,8]])ctx.lineTo(x,y)
   ctx.closePath();ctx.fill();ctx.restore()
  }
  if(c.door>.025){
   const n=doorCount(c),w=207/n
   for(let i=0;i<n;i++){
    const open=doorProgress(c,i)>.025,centre=256+(i+.5-n/2)*w
    rect(ctx,open?'#ffb845':'#183648',centre-w*.46,3,w*.92,26)
    txt(ctx,String(i+1),centre,16,21,open?'#20170d':'#ade2df')
   }
  }else txt(ctx,(fleetSpecs[c.model]?.make||'MAN')+'   '+(c.clock||''),256,19,21,'#ace4ed',184)
 }else{
  txt(ctx,'READY',55,28,21,'#6bfacb')
  txt(ctx,c.clock||'',446,28,24,'#d3f9ff')
  txt(ctx,'CHG   ECO    PWR',412,71,17,'#abf9e8')
  rect(ctx,'#294252',342,93,148,10);rect(ctx,c.brake?'#a9c6fe':'#3edfc5',342,93,Math.min(148,20+speed),10)
  txt(ctx,'EV',55,83,28,'#77c2ff')
 }
 txt(ctx,String(speed),bus?234:194,67,bus?61:93,'#f6f9fb',145,600)
 txt(ctx,'km/h',bus?304:291,81,bus?16:19,'#cff8ff')
 txt(ctx,gearLabel(c),bus?197:113,39,23,'#5dffaa')
 txt(ctx,bus&&c.door>.1?'DOORS OPEN':c.brake?'BRAKE':'',bus?257:282,112,16,'#ffc184',170)
}
function panelDoors(ctx,c,x,y,accent){
 const n=doorCount(c),w=105/n
 for(let i=0;i<n;i++){
  const centre=x+(i+.5)*w,open=doorProgress(c,i)>.025,colour=open?'#ffbc67':accent
  rect(ctx,'#152c3b',centre-w*.46,y,w*.92,77)
  for(const s of sides)rect(ctx,centre+(open?.263:.14)*s*w-(open?.07:.116)*w,y+9,(open?.14:.232)*w,31,colour)
  txt(ctx,String(i+1),centre,y+58,18,colour)
 }
}
function steering(bus,mark=g.man){
 const r=bus?.234:.177
 for(let j=0;j<44;j++){
  const a=j*T/44,b=(j+1)*T/44
  rod([r*S(a),r*C(a),0],[r*S(b),r*C(b),0],bus?.021:.018,j%7?0x272a31:0x33353b,8)
 }
 for(let s of sides){
  rod([s*.043,.009,0],[s*(r-.01),.033,0],.028,coal,8)
  rod([s*.014,-.059,-.011],[s*.037,-r+.006,0],.017,bus?dark:metal)
  box(s*.108,.012,.025,.058,.038,.011,black)
  for(let j=0;j<3;j++)lit(s*.108,.024-.011*j,.031,.027,.003,0,0xbaccce)
 }
 blob(0,0,.018,.092,.075,.035,dark,16,6)
 panel(0,.009,.056,mark===g.merc?.048:mark===g.volvo?.098:.067,mark===g.merc?.048:.036,0,bus?mark:g.toyota)
}
function cab(bus,mark=g.man,type){
 const x=bus?.643:.388,z=bus?-4.717:.061
 const span=bus?1.232:.815
 const near=bus?-5.273:-.618,front=bus?-5.951:-1.113
 const bottom=bus?1.185:.829,top=bus?2.459:1.381
 // Vehicle frame and glass. Reflection mask is deliberately faint to preserve visibility.
 box(0,bottom-.152,(front+near)/2,span*2,.286,near-front,coal,true)
 box(0,bottom-.026,near-.014,span*2,.047,.081,bus?black:0x393f4a)
 box(0,top+.042,bus?-4.792:-.018,span*1.97,.088,bus?2.25:1.08,0x353941,true)
 face([-span*.91,top,bus?-5.923:-.388],[span*.91,top,bus?-5.923:-.388],[span,bottom,front],[-span,bottom,front],WHITE,g.glaze)
 for(let s of sides){
  const head=[span*.908*s,top,bus?-5.93:-.389],foot=[span*s,bottom,front]
  rod(head,foot,bus?.055:.041,coal,8)
  rod(head,[span*s,bottom,bus?-5.332:-.598],bus?.048:.039,0x333943,8)
  const jamb=!bus&&s<0
  box(s*span,bottom-.151,jamb?-.239:z,.066,.38,bus?1.6:jamb?.849:1.41,coal)
  box(s*span,bottom+.046,jamb?-.239:z,.048,.061,bus?1.68:jamb?.849:1.44,black)
  box(s*span,bottom-.125,z-.202,.079,.025,.46,metal)
 }
 wing(bus,electricCoach(type),true)
 // Driver instrument binnacle, power indicator and selector.
 const dx=bus?x:.126,dz=bus?front+.31:-.886,dy=bottom+(bus?.223:.079)
 box(dx,dy-.046,dz,.495,.241,.127,black,true)
 box(dx,dy+.072,dz+.037,.513,.013,.176,dark,true)
 panel(dx,dy,dz+.066,.458,.115,0,g.dial.id)
 for(const s of sides){
  const ax=bus?dx+s*.315:s*.249
  box(ax,bottom-.049,near+.019,.103,.068,.024,black)
  for(let j=0;j<4;j++)wall(ax,bottom-.071+j*.013,near+.032,.091,.004,0,metal)
 }
 const cx=bus?.049:-.027
 box(cx,bottom-.093,near+.065,.352,.276,.069,black,true)
 panel(cx,bottom-.092,near+.104,.323,.228,0,g.console.id)
 for(const s of sides){
  box(cx+s*.148,bottom-.25,near+.064,.038,.028,.073,chrome)
  rod([x+s*.036,bottom-.064,near+.017],[x+s*.161,bottom-.035,near+.119],.013,black)
 }
 box(x,bottom-.089,near+.01,.171,.146,.173,dark)
 if(bus){
  for(let j=0;j<7;j++){
   box(.858+.044*j,1.125,-5.238,.035,.087,.057,black)
   lit(.858+.044*j,1.145,-5.209,.013,.006,0,j%3?0xf3b934:0x9eecbf)
  }
  // Fare validator on the left side of the driver's half-height shield.
  pole(-.198,1.266,-5.018,.021,1.913,amber,10,1)
  box(-.226,1.397,-5.011,.187,.336,.115,0x4f3e80,true)
  lit(-.226,1.45,-4.951,.152,.088,0,0x91d6da)
  box(-.226,1.322,-4.946,.135,.092,.019,black)
  box(.354,2.202,-5.926,1.727,.044,.09,coal)
  panel(.24,2.279,-5.872,mark===g.merc?.148:.434,.148,0,mark)
 }else{
  box(.008,1.314,-.483,.016,.159,.024,black)
  box(.008,1.289,-.477,.285,.084,.037,black,true)
  panel(.008,1.289,-.453,.266,.067,0,g.mirror[0].id)
  box(-.282,.944,-.893,.22,.099,.047,black)
  panel(-.282,.944,-.867,.202,.073,0,g.flag.id)
  face([-.871,.849,-1.085],[.871,.849,-1.085],[.781,.675,-2.17],[-.781,.675,-2.17],blue)
 }
 cabinDetail(bus,x,near,bottom)
 // Pedal hardware below the steering column.
 const floor=bottom-.574
 // The mat, side trim and firewall enclose the whole footwell, even with
 // the camera fully down, so daylight cannot show beside the brake pedal.
 box(0,floor-.035,bus?-5.293:.107,span*2,.062,bus?1.294:2.422,coal)
 box(0,bottom-.415,front+.181,span*2,.369,.096,black)
 for(const s of sides)box(s*span,bottom-.46,!bus&&s<0?-.445:z-.015,.08,.308,bus?2.459:s<0?1.258:2.275,dark)
 if(bus)box(.762,.47,-4.945,1.021,.31,1.456,coal)
 box(x,floor+.006,z-.29,.613,.014,.818,0x343b45)
 for(let i=-5;i<=5;i++)box(x+.047*i,floor+.016,z-.29,.019,.006,.73,dark)
}

// Raised lands and recesses. The wheel pivots independently of the column stalks.
function cabinDetail(bus,x,near,bottom){

 const cx=bus?.049:-.027
 for(const s of sides){
  box(cx+s*.171,bottom-.108,near+.092,.008,.237,.024,metal)
  box(cx+s*.17,bottom-.229,near+.076,.022,.012,.044,chrome)
  box(x+s*.212,bottom-.362,near-.035,.044,.306,.119,coal)
  let t=[x+s*.171,bottom-.035,near+.116]
  rod(t,[x+s*.207,bottom-.028,near+.135],.018,black,8)
  for(let j=0;j<4;j++)rod([x+s*(.19+j*.004),bottom-.03,near+.126],[x+s*(.191+j*.004),bottom-.03,near+.126],.019,metal,8)
 }
 if(bus){
  // Lower deck, left-side door frame and partition.
  box(0,.302,0,2.416,.078,11.61,dark)
  box(0,2.548,.33,2.436,.123,10.786,0xaab4b8,true)
  for(const s of sides){
   const px=1.204*s
   box(px,.759,.737,.081,.896,10.001,0x565d6c)
   box(px,2.331,.737,.083,.318,9.98,coal)
   for(let k=0;k<8;k++)box(px,1.716,-4.242+1.351*k,.085,1.108,.069,black)
   rod([s*.683,2.195,-4.139],[s*.683,2.195,5.511],.019,amber)
   for(let k=0;k<5;k++){
    const dz=-3.712+k*1.925
    pole(s*.677,1.356,dz,.019,1.681,amber,8,1)
    box(s*.714,.758,dz+.241,.687,.12,.423,0x443e71)
    box(s*.714,1.101,dz+.434,.689,.623,.073,0x4b4777)
    box(s*.714,1.422,dz+.434,.683,.03,.074,metal)
   }
   for(let k=0;k<8;k++)plane(s*.499,2.481,-3.928+k*1.228,.091,1.083,0xe9f9ff,LIT)
  }
  panel(0,1.706,5.696,2.362,1.476,PI,g.window)
  box(.749,1.085,-4.239,.931,1.035,.056,coal)
  box(.741,1.732,-4.236,.027,1.013,.046,metal)
  box(-1.177,1.385,-4.332,.13,2.201,.11,0x373d42)
  rod([-1.149,.43,-4.349],[-1.149,2.363,-4.349],.021,amber)
  box(.867,1.237,-5.433,.237,.009,.103,black)
  lit(.865,1.231,-5.363,.19,.017,0,0xb6dac9)
 }else{
  // Arcing trim of the right-hand-drive Prius instrument cowl.
  for(let i=0;i<28;i++){
   const pt=j=>[-.77+j*.057,.724+.037*C(.136*j),-.691+.043*S(j*.242)]
   rod(pt(i),pt(i+1),.0055,metal,4)
  }
  box(.034,.574,-.479,.284,.113,.181,0xdedee1,true)
  rod([.034,.594,-.42],[.034,.645,-.391],.015,0x32343b)
  blob(.034,.657,-.381,.031,.033,.028,0x2667a2,10,5)
  box(.004,.427,-.157,.236,.152,.474,dark)
  for(const s of sides){
   if(s>0)box(.806*s,.64,.59,.076,.581,1.488,dark)
   else box(-.806,.64,1.212,.076,.581,.24,dark)
   rod([s*.773,.852,.158],[s*.607,1.403,.186],.039,coal)
   rod([s*.617,1.398,.192],[s*.641,1.218,1.362],.047,coal)
   box(s*.388,.738,1.103,.604,.678,.153,0x323b49)
   blob(s*.388,1.073,1.114,.154,.112,.088,dark,12,5)
  }
  box(0,.526,.88,1.438,.201,.404,coal)
  box(0,.816,1.4,1.437,.34,.689,dark)
  box(0,1.415,.704,1.194,.04,.47,dark,true)
  face([-.616,1.382,.734],[.616,1.382,.734],[.638,1.188,1.435],[-.638,1.188,1.435],coal)
  for(const s of sides){
   rod([s*.641,1.218,1.362],[s*.755,.814,1.485],.087,coal)
   rod([s*.641,1.218,1.362],[s*.751,.954,1.974],.078,dark)
   box(s*.752,.69,1.487,.14,.532,.66,dark)
  }
  rod([-.642,1.216,1.354],[.642,1.216,1.354],.051,dark,8)
  // Passenger's seat and separate metal head-rest posts.
  box(-.398,.453,.021,.481,.136,.487,dark)
  box(-.398,.694,.239,.471,.473,.146,coal)
  for(const s of sides)box(-.395+s*.069,.985,.234,.013,.183,.013,chrome)
  blob(-.396,1.109,.237,.141,.116,.091,dark,14,6)
 }
}
function consoleArt(ctx,c,bus){
 rect(ctx,'#061927',0,0,512,256)
 rect(ctx,bus?'#195547':'#124267',0,0,512,54)
 txt(ctx,bus?'BUS  '+(c.route||'95'):'COMFORT',106,29,27,'#e6fffd',174)
 txt(ctx,c.clock||'12:00',440,29,26,'#e4fbfe',105)
 if(bus){
  txt(ctx,c.dest||'Kent Ridge',256,115,42,'#f7fbfd',465)
  rect(ctx,'#2a7859',47,177,417,4)
  for(let x of [47,139,235,361,464]){
   ctx.fillStyle=x===47?'#7affb8':'#b1ddd2'
   ctx.beginPath();ctx.arc(x,179,8,0,T);ctx.fill()
  }
  const opened=specifications[c.model]?.doors.map((_,i)=>doorProgress(c,i)>.025?i+1:null).filter(Boolean)
  txt(ctx,opened?.length?'OPEN   '+opened.join(' · '):'IN SERVICE',256,222,22,opened?.length?'#ffbc67':'#8ceac6')
 }else{
  const status=c.stage==='alighting'?'ALIGHTING':c.stage==='boarding'?'BOARDING':c.hired?'ON TRIP':'AVAILABLE'
  txt(ctx,status,256,91,28,c.hired?'#ffb96e':'#73eecc',441)
  txt(ctx,'S$ '+(c.meter||0).toFixed(2),256,158,75,c.hired?'#fff4c0':'#7794a6',464,700)
  txt(ctx,c.hired?c.dest||'FARE':'TAXI METER',256,226,23,'#c8e2ee',441)
 }
}
function led(ctx,no,dest){
 rect(ctx,'#100f0d',0,0,1024,128)
 txt(ctx,no,863,64,105,'#ffad28',277,900)
 txt(ctx,String(dest).toUpperCase(),361,66,81,'#ffad28',683,800)
 // Narrow dark separators mimic the pitch of the front matrix.
 for(let i=0;i<200;i++)rect(ctx,'#1b0e02aa',i*5.12,0,1,128)
 for(let i=0;i<26;i++)rect(ctx,'#1b0e02aa',0,i*4.923,1024,1)
}
function paintSign(ctx,name,color){
 rect(ctx,'#121b22',0,0,256,128);txt(ctx,name,128,64,101,color,227,900)
}
// Bus bodies share static buffers. Drawing alternating buses through one
// mutable sign uploads the entire dot matrix, number and both plates again
// at every pass, even when no lettering changed. Reuse by exact content.
export function displaySlots(create,limit=10){
 const slots=[]
 let tick=0
 return (route,dest,plate)=>{
  let slot,oldest
  for(const row of slots){
   if(row.route===route&&row.dest===dest&&row.plate===plate){row.tick=++tick;return row.value}
   if(!oldest||row.tick<oldest.tick)oldest=row
  }
  if(slots.length<limit){
   slot={value:create(slots.length)}
   slots.push(slot)
  }else slot=oldest
  slot.value.paint(route,dest,plate)
  slot.route=route;slot.dest=dest;slot.plate=plate;slot.tick=++tick
  return slot.value
 }
}
function registrations(){
 return ['#f3f7f5','#ffce34'].map(bg=>{
  const paint=(ctx,value)=>{rect(ctx,bg,0,0,256,64);txt(ctx,value,128,32,50,'#141a1f',244,800)}
  const plate=stream(256,64,ctx=>paint(ctx,'SG 1882 R'))
  return {id:plate.id,set:name=>plate.update(name,ctx=>paint(ctx,name))}
 })
}
function paintCoach(target,no,name,plate){
 for(const surface of target.registration)surface.set(plate)
 target.line.update(JSON.stringify([no,name]),ctx=>led(ctx,no,name))
 target.number.update(no,ctx=>paintSign(ctx,no,'#ffad28'))
}
function displaySet(index){
 // Only allocate after WebGL upload. WASM, offline geometry collection
 // and every first-person panel keep their original canvas ownership.
 const start=materials.length
 const target=index===0?g:{
  line:stream(1024,128,()=>{}),number:stream(256,128,()=>{}),registration:registrations()
 }
 const bindings=new Map()
 if(index)for(const [a,b]of [[g.line,target.line],[g.number,target.number],
  [g.registration[0],target.registration[0]],[g.registration[1],target.registration[1]]]){
  bindings.set(materials[a.id],materials[b.id])
 }
 const bodies=new WeakMap()
 let fresh=index!==0
 return {
  paint(route,dest,plate){
   paintCoach(target,route,dest,plate)
   if(fresh){uploadMaterials(start);fresh=false}
  },
  body(mesh){
   if(!index)return mesh
   let cached=bodies.get(mesh)
   if(!cached){
    const parts=mesh.parts.map(part=>{
     const m=bindings.get(part.m)
     return m?{...part,m}:part
    })
    cached={handle:mesh.handle,parts}
    bodies.set(mesh,cached)
   }
   return cached
  }
 }
}
const coachDisplays=displaySlots(displaySet)
function prepareArt(){
 g.mirror={}
 for(const s of [-1,0,1]){
  const [w,h]=s?[256,128]:[512,128]
  g.mirror[s]=stream(w,h,ctx=>{
   const grad=ctx.createLinearGradient(0,0,0,h)
   for(const [t,c] of [[0,'#5982a1'],[.34,'#bfdeeb'],[.42,'#3d7051'],[.6,'#667787'],[1,'#2d3642']])grad.addColorStop(t,c)
   rect(ctx,grad,0,0,w,h)
   ctx.fillStyle='#f0eec7'
   ctx.beginPath();ctx.moveTo(.5*w,.55*h);ctx.lineTo(.841*w,h);ctx.lineTo(.899*w,h);ctx.fill()
   if(s)rect(ctx,'#2a6585',s===1?0:w-16,0,16,h)
  })
 }
 g.window=surface(256,256,ctx=>{
  const grad=ctx.createLinearGradient(0,0,0,256)
  for(const [t,c] of [[0,'#162638'],[.17,'#2d4857'],[.54,'#64869b'],[.72,'#355359'],[1,'#162436']])grad.addColorStop(t,c)
  rect(ctx,grad,0,0,256,256)
  for(let i=0;i<12;i++)rect(ctx,'#13202b91',22*i,117+35*C(i*6.8),22,167)
  for(let i=0;i<7;i++){
   ctx.fillStyle='#acccdd19';ctx.beginPath()
   ctx.moveTo(i*57,0);ctx.lineTo(i*57+12,0);ctx.lineTo(i*57-45,256);ctx.lineTo(i*57-58,256);ctx.fill()
  }
 },8)
 g.glaze=surface(128,128,ctx=>{
  const grad=ctx.createLinearGradient(0,0,0,128)
  grad.addColorStop(0,'#45618358');grad.addColorStop(.23,'#6f9dbb0c')
  grad.addColorStop(.6,'#8dacbc04');grad.addColorStop(1,'#8eb4b625')
  rect(ctx,grad,0,0,128,128)
 },4)
 g.glow=surface(128,128,ctx=>{
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64)
  gradient.addColorStop(0,'#06141bc8');gradient.addColorStop(.59,'#0710189e');gradient.addColorStop(1,'#06111a00')
  rect(ctx,gradient,0,0,128,128)
 },4)
 g.line=stream(1024,128,c=>led(c,'95','Kent Ridge'))
 g.number=stream(256,128,c=>paintSign(c,'95','#ffad28'))
 g.dial=stream(512,128,c=>dial(c,0,false,{}))
 g.console=stream(512,256,c=>consoleArt(c,{},true))
 g.flag=stream(256,128,c=>paintSign(c,'TAXI','#65ff92'))
 g.man=badge('MAN','#171d23','#f1f4f5',256,128)
 g.prius=badge('P R I U S','#096ac3','#fcffff')
 g.transit=badge('SG BUS','#9bda23','#354426')
 g.notice=badge('KEEP CLEAR','#e7e4d7','#10191d')
 g.wchair=surface(128,128,ctx=>{
  // Draw the accessibility pictogram independently of installed emoji fonts.
  rect(ctx,'#1454a0',0,0,128,128)
  ctx.fillStyle=ctx.strokeStyle='#fff'
  ctx.lineWidth=9;ctx.lineJoin=ctx.lineCap='round'
  ctx.beginPath();ctx.arc(51,21,11,0,T);ctx.fill()
  ctx.beginPath();ctx.arc(51,81,31,.45,4.24);ctx.stroke()
  ctx.beginPath();ctx.moveTo(51,38);ctx.lineTo(56,73);ctx.lineTo(85,73)
  ctx.lineTo(101,102);ctx.lineTo(112,98);ctx.moveTo(55,51);ctx.lineTo(79,51);ctx.stroke()
 },2)
 g.registration=registrations()
 g.busFront=g.registration[0].id
 g.busRear=g.registration[1].id
 g.rearPlate=badge('SHD 5032 L','#ffcc37','#11171d')
 g.frontPlate=badge('SHD 5032 L','#182423','#fafdfb')
 g.free=badge('T A X I','#0b2024','#60fb75')
 g.busy=badge('HIRED','#2c1615','#ff593f')
 g.toyota=surface(256,128,ctx=>{
  rect(ctx,'#142031',0,0,256,128);ctx.lineWidth=8;ctx.strokeStyle='#f0f7fb'
  for(const [x,y,a,b] of [[128,64,109,55],[128,64,24,53],[128,39,83,20]]){
   ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,T);ctx.stroke()
  }
 },2)
 g.comfort=surface(512,128,ctx=>{
  rect(ctx,'#0872c9',0,0,512,128)
  ctx.save();ctx.transform(1,0,-.151,1,13,0)
  txt(ctx,'Comfort',256,62,107,'#fff',471,800)
  rect(ctx,'#ffcf18',37,111,440,6);ctx.restore()
 })
 g.sgbus=surface(512,128,ctx=>{
  rect(ctx,'#9bda23',0,0,512,128);txt(ctx,'SG',103,65,113,'#171c22',158,900)
  txt(ctx,'♥',239,66,121,'#f93043',135,900)
  txt(ctx,'BUS',392,65,112,'#171c22',194,900)
 })
}
const mounts={
 taxi:{eye:[.387,1.191,.068],column:[.389,.853,-.441],axles:axTaxi,track:.777,radius:.316},
 bus:{eye:[.644,1.731,-4.717],column:[.644,1.221,-5.268],axles:axBus,track:1.108,radius:.498}
}
// Singapore low-floor fleet. Original geometry derived from photographs of the
// local bodywork (not European left-hand-drive variants).
// https://landtransportguru.net/volvo-b9tl-wright/ (Wright Eclipse Gemini 2)
// https://landtransportguru.net/man-a95/ and /man-a95-euro-6-3-door/ (Gemilang)
// https://landtransportguru.net/mercedes-benz-citaro/ (C1 facelift)
// Fleet fitments, including dynamic texture handles, remain local to each
// renderer. The same unmodified axle positions drive road contact.
const fleetSpecs=Object.fromEntries(Object.entries(specifications)
 .filter(([model])=>model!=='A22').map(([model,spec])=>[model,{...spec}]))
function windowArt(color){
 // Matched pairs of passenger seats behind the glass, internal rails and
 // daylight reflections, projected onto the front and rear windscreens.
 return surface(512,256,ctx=>{
  const shade=ctx.createLinearGradient(0,0,0,256)
  for(const [a,b] of [[0,'#10171f'],[.28,'#202a30'],[.61,'#435055'],[1,'#141e24']])shade.addColorStop(a,b)
  rect(ctx,shade,0,0,512,256)
  for(let i=0;i<=6;i++){
   const x=35+i*81
   rect(ctx,'#1a1e26',x,25,7,151)
   rect(ctx,'#a1aba543',x+8,25,3,121)
   rect(ctx,'#adc7d12d',x+6,55,69,58)
  }
  for(let i=0;i<4;i++){
   const x=11+i*114+(i>=2?50:0)
   const y=166
   ctx.lineWidth=7;ctx.strokeStyle='#0c1217'
   ctx.beginPath();ctx.roundRect(x+16,y-12,73,43,20);ctx.stroke()
   ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,105,138,21);ctx.fill()
   ctx.lineWidth=4;ctx.strokeStyle='#fcfafa28';ctx.stroke()
   rect(ctx,'#1d1e293d',x+5,y+31,95,95)
  }
  for(const x of [19,493]){
   rect(ctx,'#0e171e',x-3,15,9,251)
   rect(ctx,'#afb9b2',x,15,4,251)
  }
  rect(ctx,'#121d23',0,188,512,9)
  rect(ctx,'#afbebe',0,189,512,3)
  for(let k=0;k<14;k++){
   const x=41*k
   rect(ctx,'#08100b31',x,101+24*C(6.7*k),41,167)
   if(k%3)continue
   ctx.fillStyle='#bedff414';ctx.beginPath()
   ctx.moveTo(x+40,0);ctx.lineTo(x+94,0);ctx.lineTo(x-15,256);ctx.lineTo(x-69,256);ctx.fill()
  }
  rect(ctx,'#13191f82',0,0,512,23)
 },8)
}
function coachArt(){
 g.legacy=surface(512,128,ctx=>{
  rect(ctx,'#f7f6f3',0,0,512,128)
  ctx.transform(1,0,-.17,1,13,0)
  txt(ctx,'SBS',113,62,87,'#df452d',181,900);txt(ctx,'Transit',340,62,84,'#733469',287)
 })
 g.legacyBack=surface(512,128,ctx=>{rect(ctx,'#8f396c',0,0,512,128);txt(ctx,'SBS Transit',256,64,86,'#fff',458)})
 g.glassSeat=['#824039','#396289','#617535'].map(windowArt)
 g.tinted=surface(256,256,ctx=>{
  const shade=ctx.createLinearGradient(0,0,0,256)
  for(const [h,c] of [[0,'#070f19dc'],[.23,'#213443b5'],[.62,'#13212ba6'],[1,'#101c25c4']])shade.addColorStop(h,c)
  rect(ctx,shade,0,0,256,256)
  for(let i=0;i<4;i++){
   const x=94*i
   ctx.fillStyle='#b7d5f016';ctx.beginPath()
   ctx.moveTo(x+30,0);ctx.lineTo(x+58,0);ctx.lineTo(x-44,256);ctx.lineTo(x-72,256);ctx.fill()
  }
 },4)
 g.cabGlass=surface(512,256,ctx=>{
  const grad=ctx.createLinearGradient(0,0,0,256)
  for(const [t,c] of [[0,'#10151c'],[.47,'#5a6e78'],[.83,'#354049'],[1,'#12181e']])grad.addColorStop(t,c)
  rect(ctx,grad,0,0,512,256)
  for(let k=0;k<7;k++){
   rect(ctx,'#15232b6e',k*71,42,17,212)
   rect(ctx,'#92a2b048',k*71+15,39,51,104)
  }
  rect(ctx,'#1e252d',0,0,512,17)
  rect(ctx,'#1c2024',22,36,304,7)
  rect(ctx,'#839799',150,4,4,157)
  rect(ctx,'#805934',323,26,5,168)
  rect(ctx,'#242530',322,119,36,43)
  rect(ctx,'#9dd8e0',331,125,18,11)
  rect(ctx,'#1d2932',72,145,83,99)
  ctx.strokeStyle='#14181f';ctx.lineWidth=7;ctx.beginPath();ctx.ellipse(110,156,54,14,0,0,T);ctx.stroke()
  rect(ctx,'#262d34',0,163,250,67)
  rect(ctx,'#353c42',0,178,277,69)
  rect(ctx,'#151c26',0,227,512,29)
  rect(ctx,'#1f3344',101,184,101,12)
 },8)
 g.volvo=badge('VOLVO','#161c22','#e2ecf3',256,128)
 g.merc=surface(128,128,ctx=>{
  ctx.fillStyle='#17232b';ctx.beginPath();ctx.arc(64,64,63,0,T);ctx.fill()
  ctx.strokeStyle='#dfe8ee';ctx.lineWidth=6;ctx.beginPath();ctx.arc(64,64,58,0,T);ctx.stroke()
  for(let i=0;i<3;i++){
   const a=i*T/3
   ctx.fillStyle='#eef5f9';ctx.beginPath()
   ctx.moveTo(64+57*S(a),64-57*C(a))
   ctx.lineTo(64-7*C(a),64-7*S(a));ctx.lineTo(64+7*C(a),64+7*S(a));ctx.fill()
  }
 })
 g.compact=badge('SG ♥ BUS','#11171d','#fafaff')
 g.ops={}
 for(const [op,name,col] of [['SMRT','SMRT','#cf3023'],['SBST','SBS Transit','#733469'],['TTS','Tower Transit','#13674d'],['GAS','Go-Ahead','#b8302f']]){
  g.ops[op]=surface(512,128,ctx=>{
   rect(ctx,'#9bda23',0,0,512,128)
   ctx.transform(1,0,-.17,1,13,0)
   if(op==='SBST'){
    txt(ctx,'SBS',113,62,87,'#df452d',181,900);txt(ctx,'Transit',340,62,84,col,287)
   }else{
    txt(ctx,name,257,58,96,col,465,900)
    if(op==='SMRT')rect(ctx,col,93,103,329,6)
   }
  })
 }
 g.speed60=badge('60','#fcfaef','#101111',128,128)
}
const singleDeck=type=>fleetSpecs[type]?.height<3.5
const scarlet=0xdc4230,plum=0x8f396c,pearl=0xf7f6f3
function coachSide(type,p,s,L){
 const green=p.sbs?pearl:0x9bd32c
 const volvo=type==='B9TL',single=singleDeck(type)
 const {height:H,doors,axles}=p,a=-s*PI/2,edge=L-.20
 const band=single?2.91:2.43,ridge=volvo?3.16:3.12
 const windows=g.tinted
 const stripe=(z,y,w,h,col,x=1.276)=>wall(s*x,y,z,w,h,a,col)
 // The skirt is cut around each axle. The radius follows the actual tyre.
 const cuts=[-edge,edge,...axles.flatMap(z=>[z-.638,z+.638])]
 if(s<0)cuts.push(...doors.flatMap(z=>[z-.65,z+.65]))
 cuts.sort((a,b)=>a-b)
 for(let j=1;j<cuts.length;j++){
  const l=cuts[j-1],r=cuts[j],z=(l+r)*.5,w=r-l
  if(s<0&&doors.some(d=>Math.abs(d-z)<.001))continue
  if(axles.some(d=>Math.abs(d-z)<.001)){
   const skirt=p.sbs&&z>1.7?plum:green
   const at=(i,top)=>[s*1.274,top?1.235:.498+.56*S(i*PI/16),z-.56*C(i*PI/16)]
   for(let k=0;k<16;k++)face(at(k,1),at(k+1,1),at(k+1,0),at(k,0),skirt)
   for(let k of sides)stripe(z+k*.599,.74,.079,.99,skirt,1.274)
   arch(s,z,1.28,.498,.537)
  }else{
   stripe(z,.736,w,.996,p.sbs&&z>1.8?plum:green,1.274)
   stripe(z,.345,w,.028,p.sbs?0x9b879a:0x689428)
   if(w>.37){
    const count=Math.ceil(w/1.37)
    for(let k=0;k<count;k++){
     const q=l+k*w/count
     stripe(q,.77,.012,.87,p.sbs?0xa99fa8:0x6d9631)
     stripe(q+.096,.995,.089,.031,0x404c3e)
    }
    lit(s*1.28,.445,z,.104,.043,a,amber)
   }
  }
 }
 stripe(0,band-.022,2*edge,.08,black,1.268)
 if(single){
  stripe(0,(band+H)*.5,2*edge,H-band,p.sbs?scarlet:green,1.269)
  if(p.sbs)stripe(0,2.857,2*edge,.138,scarlet,1.278)
  if(p.electric){
   stripe(0,band+.038,2*edge,.073,black,1.274)
   stripe(0,H-.076,2*edge,.031,lime,1.277)
   stripe(-1.49,1.17,1.88,.06,type==='BC12A04'?0x282933:0x405227,1.277)
  }
 }
 else{
  stripe(0,(band+ridge)*.5,2*edge,ridge-band,green,1.271)
  stripe(0,ridge+.035,2*edge,.104,black,1.268)
  stripe(0,4.245,2*edge,.115,black,1.268)
  stripe(-edge+.056,3.712,.112,1.084,black,1.269)
  stripe(edge-.064,3.712,.128,1.084,black,1.269)
  stripe(0,H-.064,2*edge,.128,green,1.269)
  const gap=volvo?.09:.37,start=-edge+gap,stop=edge-.10,step=(stop-start)/8
  for(let k=0;k<8;k++){
   const z=start+step*(k+.5)
   panel(s*1.272,3.71,z,step-.062,volvo?.951:1.008,a,windows)
   stripe(z-step*.5,3.713,.066,1.011,black,1.269)
   stripe(z,4.141,step-.062,.012,0x13191d)
  }
  if(!volvo){
   // Full-height stairwell glazing and brushed aluminium vertical strip.
   stripe(-edge+.487,3.336,.984,1.844,black,1.275)
   panel(s*1.278,3.331,-edge+.475,.838,1.702,a,g.cabGlass)
   const foot=s<0?2.457:1.224
   stripe(-edge+.985,(4.267+foot)/2,.075,4.267-foot,metal,1.28)
   stripe(-edge+.99,(4.269+foot)/2,.023,4.269-foot,chrome,1.281)
  }
  panel(s*1.281,2.795,.02,2.08,.532,a,g.sgbus)
 }
 const points=s<0?[-edge,...doors.flatMap(d=>[d-.65,d+.65]),edge-.6]:[-edge,-edge+1.682,edge-.6]
 for(let j=1;j<points.length;j++){
  let l=points[j-1],r=points[j]
  if(s<0&&doors.some(d=>Math.abs((l+r)*.5-d)<.001))continue
  const count=Math.ceil((r-l)/1.76),w=(r-l)/count
  for(let k=0;k<count;k++){
   const z=l+w*(k+.5),t=band-.062,b=1.273
   if(w<.3){stripe(z,(t+b)/2,w,t-b+.096,black,1.268);continue}
   for(const sign of sides)stripe(z+sign*w/2,(b+t)/2,.064,t-b+.038,black,1.268)
   stripe(z,b-.021,w,.055,black,1.268)
   panel(s*1.272,(b+t)/2,z,w-.061,t-b,a,s>0&&j===1?g.cabGlass:windows)
   stripe(z,t-.192,w-.058,.023,black)
   stripe(z,b-.05,w,.053,metal)
   if(s===1&&j===1)stripe(z,(t+b)/2,.037,t-b,dark)
  }
 }
 stripe(edge-.299,(1.22+band)/2,.611,band-1.22,green,1.275)
 const grille=(z,y,w,h,num)=>{
  stripe(z,y,w,h,dark,1.279)
  for(let i=0;i<num;i++)stripe(z,y-h*.5+(i+.5)*h/num,w,.014,0x495b4a,1.28)
 }
 if(single){
  if(!p.electric)grille(4.958,.78,p.sbs?1.387:1.14,p.sbs?.811:.61,p.sbs?19:11)
  else if(type==='LCK6126EVG'){
   grille(5.454,.649,.469,.227,4)
   if(s>0)grille(4.842,.671,.658,.407,8)
   stripe(5.418,1.063,.536,.016,0x527633,1.28)
  }else{
   // B12 has a long black side rail under the raised front equipment.
   stripe(-2.011,2.992,6.734,.079,0x18222b,1.281)
   stripe(-2.081,3.024,6.571,.018,0xa5bec5,1.282)
   if(s>0)grille(5.177,.69,.772,.313,5)
  }
  if(p.sbs){
   const q=(z,y)=>[s*1.279,y,z]
   face(q(.96,1.224),q(2.31,1.224),q(2.29,.925),q(1.64,1.016),scarlet)
   face(q(.96,1.224),q(2.25,.925),q(2.07,.3),null,pearl)
   panel(s*1.283,.827,-1.788,1.387,.305,a,g.legacy)
  }else{
   const span=doors[1]-.979-.22-(axles[0]+.701)
   panel(s*1.281,.812,axles[0]+.701+span/2,Math.min(span,1.721),Math.min(span*.248,.413),a,g.sgbus)
  }
 }else{
  grille(edge-.315,2.237,.377,.943,15)
  grille(edge-.315,1.521,.371,.21,4)
  if(doors.length<3||s>0)grille(edge-.754,.783,1.181,.623,11)
 }
 for(const k of sides)lit(s*1.279,H-.105,k*(edge-.174),.132,.043,a,k>0?0xf63c25:amber)
 if(s<0){
  const z=doors[0]+1.372
  panel(-1.283,band-.222,z,1.366,.293,a,g.line.id)
  panel(-1.286,.705,doors[1]-.979,.265,.272,a,g.wchair)
  for(const d of doors){
   if(single)stripe(d,2.665,1.308,.49,black,1.272)
   box(-1.212,2.431,d,.104,.14,1.31,black)
  }
 }
}
// Moulded front mask. Dimensions below are in millimetres on the fascia.
// The Wright's windscreen curves deep into its nose, the MAN uses a much
// shallower V below a silver sill and the Citaro has a separate chrome apron.
function coachMask(type,H){
 const wright=type==='B9TL',c1=singleDeck(type),man=!wright&&!c1
 return surface(512,1024,ctx=>{
  ctx.scale(512/2240,1024/(H*1000-230))
  ctx.translate(1120,H*1000)
  const band=(y,h,c,x=-1120,w=2240)=>rect(ctx,c,x,-y-h,w,h)
  const stroke=(pts,c,size=1,fill=false)=>{
   ctx.beginPath()
   for(const p of pts){
    if(p.length===6)ctx.bezierCurveTo(...p);else ctx.lineTo(...p)
   }
   if(fill){ctx.fillStyle=c;ctx.fill()}
   else {ctx.lineWidth=size;ctx.strokeStyle=c;ctx.stroke()}
  }
  const base=ctx.createLinearGradient(0,-230,0,-H*1000)
  for(const [u,c] of [[0,'#658d21'],[.054,'#94c923'],[.16,'#a6e02e'],[.37,'#9bda23'],[.97,'#9bda23'],[1,'#bbe955']])base.addColorStop(u,c)
  band(230,H*1000-230,base)
  const top=H*1000
  const outline=(r,inset)=>{
   const x=1125-inset,y=(wright?850:c1?1149:924)+inset
   ctx.beginPath()
   ctx.moveTo(-x,-2260)
   ctx.lineTo(-x,-top+422)
   ctx.bezierCurveTo(-x,-top+101,-916,-top+r,0,-top+r)
   ctx.bezierCurveTo(916,-top+r,x,-top+101,x,-top+422)
   ctx.lineTo(x,-2260)
   ctx.lineTo(x,-y-(wright?932:265))
   ctx.bezierCurveTo(x,-y+3,750,-y,0,-y)
   ctx.bezierCurveTo(-750,-y,-x,-y+3,-x,-y-(wright?932:265))
   ctx.closePath()
  }
  outline(50,1);ctx.fillStyle='#0d1116';ctx.fill()
  ctx.lineWidth=19;ctx.strokeStyle='#464b51';ctx.stroke()
  outline(104,44);ctx.save();ctx.clip()
  const deck=wright?2.44:c1?2.413:2.35
  ctx.drawImage(materials[g.cabGlass].c,-1096,-deck*1000,2192,deck*1000-890)
  if(!c1){
   const pane=g.glassSeat[wright?0:1]
   ctx.drawImage(materials[pane].c,-1088,-4335,2176,1367)
   band(2920,97,'#14181b')
  }
  band(deck*1000,c1?640:wright?559:649,'#12161c')
  band(deck*1000-21,13,'#060c10')
  if(man)band(867,258,'#0d1116')
  const reflection=ctx.createLinearGradient(-1120,0,1120,0)
  for(const [u,c] of [[0,'#d4f5fa52'],[.085,'#96def509'],[.52,'#9fc4db16'],[.92,'#aec8e100'],[1,'#9dd6f43c']])reflection.addColorStop(u,c)
  band(795,3600,reflection)
  ctx.restore()
  // Recessed central section and split bumper.
  const rail=wright?553:c1?615:475
  band(rail,14,'#456421')
  band(rail-12,10,'#b2e540')
  band(253,18,'#496922')
  for(const s of sides){
   ctx.save();ctx.scale(s,1)
   stroke([[473,-252],[478,-rail],[685,-rail-211],[1120,-rail-249]],'#598226',11)
   stroke([[481,-257],[486,-rail+4],[691,-rail-198],[1120,-rail-237]],'#b4e452',7)
   const lamp=wright?[[628,-600],[691,-725,941,-751,1110,-821],[1097,-665],[1067,-575,814,-581,628,-600]]
    :c1?[[583,-634],[764,-834],[1112,-877],[1099,-619]]
    :[[634,-563],[735,-801],[1112,-889],[1102,-617],[932,-564]]
   stroke(lamp,'#2c3838',1,true)
   stroke(lamp,'#dce0da',16)
   if(wright){
    stroke([[16,-590],[105,-702],[456,-748],[324,-613],[16,-590]],'#37494d',1,true)
    stroke([[16,-590],[105,-702],[456,-748],[324,-613],[16,-590]],'#afb5b8',16)
    stroke([[108,-624],[166,-687],[345,-704],[292,-642],[108,-624]],'#e2e6e5',1,true)
   }else if(c1){
    stroke([[0,-843],[466,-871],[751,-878],[1120,-977],[1120,-1101],[0,-1135]],'#d5dcda',1,true)
    stroke([[0,-875],[409,-867,548,-831,665,-735]],'#a5c399',19)
   }else stroke([[0,-887],[740,-869,964,-947,1123,-997]],'#e0e7e2',47)
   ctx.restore()
  }
  if(man)txt(ctx,'M A N',0,-704,135,'#394749',415,900)
  if(type==='Citaro')txt(ctx,'CITARO',362,-704,65,'#354041',344)
  const p=fleetSpecs[type]
  if(p.sbs||p.electric){
   const byd=type==='BC12A04',sbs=p.sbs
   if(sbs)band(H*1000-106,110,'#dc493b')
   band(230,990,sbs?'#f9f8fc':'#9bda23')
   if(sbs){
    band(230,195,'#90346a')
    stroke([[-1120,-1600],[-1120,-1160],[-707,-940,721,-940,1120,-1160],[1120,-1600]],'#131927',1,true)
    ctx.drawImage(materials[g.cabGlass].c,-1084,-2360,2168,1240)
    txt(ctx,'SBS Transit',0,-774,115,'#993767',887,800)
    txt(ctx,'SCANIA',0,-920,50,'#555764',338,700)
   }else{
    const base=byd?860:594
    stroke([[-1120,-1420],[-1120,-1022],[-778,-base,775,-base,1120,-1022],[1120,-1420]],'#101922',1,true)
    band(1080,157,'#111b24')
    ctx.drawImage(materials[g.cabGlass].c,-1084,-2374,2168,1220)
    txt(ctx,p.make,0,byd?-1055:-912,byd?104:73,'#f1f2ef',byd?280:522,800)
    if(byd)stroke([[-584,-232],[-460,-510],[460,-510],[584,-232]],'#142028',1,true)
   }
   for(const side of sides){
    ctx.save();ctx.scale(side,1)
    const l=byd?[[488,-721],[1120,-877],[1094,-669],[740,-636]]:sbs?[[471,-513],[1002,-563],[1120,-783],[1120,-386],[400,-368]]:[[563,-582],[1120,-853],[1108,-434],[877,-426]]
    stroke(l,sbs?'#943b71':'#233342',1,true)
    stroke([[641,-653],[901,-692],[1111,-774]],sbs?'#834070':'#c5d8d8',27)
    if(!sbs)stroke([[679,-603],[962,-630],[1098,-684]],'#e1eff0',12)
    ctx.restore()
   }
  }
  if(wright)txt(ctx,'WRIGHT',0,-937,45,'#d4dace',273)
 })
}
// A single UV grid across the full mask keeps the paint, lamp recesses and
// screen seals aligned on a curved nose. Apply the same rake to its fittings.
function rakeFront(batch,id,L,H,type){
 const wright=type==='B9TL'
 const nx=10,ny=13,verts=[]
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  for(const k of [0,1,2,0,2,3]){
   const u=(i+(k===1||k===2?1:0))/nx,v=(j+(k>1?1:0))/ny
   verts.push((.5-u)*2.24,H-v*(H-.23),-L,u,v,1,1,1)
  }
 }
 batch.set(id,verts)
 for(const values of batch.values())for(let i=0;i<values.length;i+=8){
  const x=Math.abs(values[i]),y=values[i+1],z=values[i+2]
  if(z>-L+.499)continue
  const blend=clamp((.499-z-L)/.294,0,1)
  const slope=wright?.049:type==='Citaro'?.046:.031
  values[i+2]+=blend*(Math.max(0,y-1.227)*slope+.012*x*x)
 }
}
function coachWheel(s,drive){
 // Pressed steel front rims and recessed drive-axle hubs. The hole pattern
 // and locknut markers rotate with the tyre.
 const at=(r,a,d)=>[s*d,r*S(a),r*C(a)]
 function ring(r,d,t,z,n,c){
  for(let k=0;k<n;k++){
   const a=k*T/n,b=(k+1)*T/n
   face(at(r,a,d),at(r,b,d),at(t,b,z),at(t,a,z),c,0,.896+.101*C(a*3))
  }
 }
 ring(.465,-.14,.498,-.106,24,0x272729)
 ring(.498,-.106,.498,.107,24,0x1c1b1e)
 ring(.498,.107,.465,.143,24,0x27282a)
 ring(.465,.143,.347,.147,24,0x232325)
 ring(.347,.147,.322,.149,24,0x313237)
 ring(.322,.149,.296,.152,24,0xbbbdbd)
 const recess=drive?.063:.129
 ring(.296,.152,.271,recess,24,drive?0x484e54:0x757c81)
 ring(.271,recess,.151,recess,24,drive?0x555761:0xaaaeb1)
 ring(.151,recess,.124,.155,16,0x6b7076)
 ring(.124,.155,0,.155,16,0x52555c)
 for(let i=0;i<10;i++){
  const a=i*T/10
  for(const [r,d,R,c] of [[.221,recess+.002,.032,0x262933],[.089,.158,.014,0xcdc9b8]]){
   const p=t=>[s*d,r*S(a)+R*S(t),r*C(a)+R*C(t)]
   for(let k=0;k<6;k++)face(p(k*T/6),p((k+1)*T/6),at(r,a,d),null,c)
  }
 }
}
function coachFace(type,p,L,front){
 const wright=type==='B9TL',single=singleDeck(type),man=!wright&&!single
 const fy=wright?2.709:single?2.637:2.682
 panel(0,fy,-L-.018,1.913,.353,PI,g.line.id)
 panel(0,coachPlateHeight(type,true),-L-.023,.498,.115,PI,front)
 if(type==='Citaro')panel(0,.775,-L-.022,.206,.206,PI,g.merc)
 if(p.electric)for(const s of sides){
  if(type==='BC12A04'){
   face([s*.898,.646,-L-.024],[s*1.101,.672,-L-.024],[s*1.088,.326,-L-.024],null,0x152324)
   wall(s*.377,.795,-L-.022,.742,.023,0,chrome)
  }else{
   rod([0,.811,-L-.023],[s*.558,.844,-L-.023],.014,chrome)
   rod([s*.57,.473,-L-.02],[s*1.063,.527,-L-.023],.012,chrome)
  }
 }
 if(man)panel(0,1.032,-L-.013,.555,.118,PI,g.compact)
 panel(-.63,man?1.086:1.346,-L-.024,.146,.152,PI,g.wchair)
 for(let s of sides){
  const x=s*.503,z=-L-.024
  if(man){
   rod([x*.55,3.033,z],[x*1.54,3.222,z-.002],.012,black)
   rod([x*1.54,3.086,z-.001],[x*1.56,3.821,z-.002],.009,dark)
  }
  for(let i=0;i<3;i++){
   const lampY=headlampY(type,p)+.021*i
   const px=s*(.788+.121*i)
   if(wright||p.electric){
    const pt=a=>[px+.044*C(a),lampY+.043*S(a),z]
    for(let j=0;j<10;j++)face(pt(T*j/10),pt(T*(j+1)/10),[px,lampY,z],null,i===2?0x935420:0xfff4db,LIT)
   }else lit(px,lampY,z,.098,.072,0,i===2?0x935420:0xf0f8ff)
  }
  if(man)lit(s*.901,.622,z,.334,.022,0,WHITE)
  lit(s*.98,p.height-.108,z,.072,.035,PI,WHITE)
 }
}
function indicatorLamps(type,p,L,s){
 const y=type==='A22'?.795:headlampY(type,p)+.042
 lit(s*1.03,y,-L-.036,.15,.103,PI,0xff9700)
 lit(s*1.03,y,-L-.04,.108,.051,PI,0xffed84)
 coachLenses(type,L,s,'turn')
 // Repeaters ahead of the front axle and near the rear corner.
 for(const z of [p.axles[0]-.83,L-.47]){
  lit(s*1.292,1.143,z,.228,.092,-s*PI/2,0xff9900)
  lit(s*1.296,1.143,z,.168,.048,-s*PI/2,0xffed84)
 }
}
function headlampY(type,p){
 return type==='B9TL'?.653:p.sbs?.49:p.electric?(type==='BC12A04'?.706:.568):singleDeck(type)?.706:.664
}
function coachTail(type,p,L,plate){
 const volvo=type==='B9TL',single=singleDeck(type)
 const H=p.height,z=L+.012
 wall(0,(H+.23)/2,L,2.242,H-.23,0,p.sbs?plum:green)
 wall(0,.411,z,2.24,.016,0,0x698b25)
 panel(0,coachPlateHeight(type,false),z+.012,.49,.106,0,plate)
 panel(-.842,single?.949:1.084,z+.017,.136,.14,0,g.speed60)
 if(volvo){
  wall(0,3.696,z,2.032,1.073,0,black)
  panel(0,3.69,z+.005,1.918,.91,0,g.glassSeat[0])
  panel(-.58,3.759,z+.015,.584,.254,0,g.number.id)
  wall(0,1.564,z,1.953,.059,0,0x16222b)
  wall(0,1.672,z,1.952,.044,0,0x16222b)
  wall(0,3.015,z,1.871,.015,0,0x588228)
  box(0,3.088,z+.012,.079,.096,.034,black)
  panel(0,1.037,z+.013,.992,.235,0,g.sgbus)
  for(let s of [-1,0,1]){
   wall(s*.652,2.04,z,.628,.549,0,0x243325)
   for(let i=0;i<14;i++)wall(s*.652,1.799+i*.037,z+.004,.628,.016,0,0x5d7846)
  }
 }else if(p.electric){
  const byd=type==='BC12A04'
  const bottom=byd?1.62:1.747
  wall(0,2.398,z,2.174,1.025,0,black)
  face([-1.087,1.891,z],[1.087,1.891,z],[byd?.782:1.087,bottom,z],[byd?-.782:-1.087,bottom,z],black)
  panel(0,byd?2.24:2.163,z+.006,1.842,byd?.913:.587,0,g.glassSeat[byd?1:2])
  panel(-.578,2.651,z+.018,.578,.257,0,g.number.id)
  panel(0,byd?.813:.567,z+.017,.391,.117,0,p.mark)
  if(byd){
   panel(0,1.32,z+.017,.959,.218,0,g.sgbus)
   wall(0,.386,z+.007,1.472,.231,0,black)
   wall(0,.576,z+.007,1.728,.018,0,0x486b3d)
  }else{
   wall(0,1.521,z+.011,.401,.062,0,0xad2818)
   wall(0,.964,z+.007,.014,1.263,0,0x587a26)
   for(const s of sides)for(let j=0;j<7;j++){
    wall(s*.483,.742+j*.059,z+.009,.448-j*.008,.028,0,0x30472a)
    wall(s*.483,.759+j*.059,z+.009,.448-j*.008,.008,0,0xc6ef74)
   }
  }
 }else if(single){
  wall(0,2.138,z,2.051,1.438,0,black)
  panel(0,2.095,z+.006,1.902,1.101,0,g.glassSeat[2])
  panel(-.569,2.621,z+.018,.571,.247,0,g.number.id)
  panel(0,p.sbs?.819:1.154,z+.018,p.sbs?.892:1.071,.21,0,p.sbs?g.legacyBack:g.sgbus)
  if(p.sbs){
   wall(0,2.951,z+.009,2.239,.177,0,scarlet)
   wall(0,1.623,z+.013,2.23,.724,0,scarlet)
   wall(0,1.631,z+.016,1.736,.317,0,black)
   for(let j=0;j<7;j++)wall(0,1.516+j*.039,z+.022,1.632,.023,0,0xb8b7bc)
   for(const s of sides)for(let i=0;i<12;i++)wall(s*(.413+i*.045),1.018,z+.016,.022,.28,0,0x552244)
  }
  if(type==='Citaro')panel(0,1.496,z+.016,.153,.152,0,g.merc)
 }else{
  face([-1.025,H-.088,z],[1.025,H-.088,z],[.853,1.139,z],[-.853,1.139,z],black)
  panel(0,3.896,z+.01,1.884,.676,0,g.glassSeat[1])
  panel(-.593,3.286,z+.016,.528,.278,0,g.number.id)
  panel(0,3.256,z+.014,.424,.144,0,g.man)
  panel(0,2.565,z+.014,.741,.153,0,g.compact)
  for(let j=0;j<6;j++)wall(0,1.257+j*.153,z+.006,1.602+j*.025,.039,0,0x30373e)
  if(type==='A95-3'){
   wall(.624,3.103,z+.018,.333,.207,0,0x902914)
   for(let j=0;j<3;j++)wall(.625,3.047+j*.051,z+.02,.243,.016,0,0xdcbcab)
  }
 }
 for(const s of sides){
  lit(s*1.035,H-.126,z+.006,.113,.039,0,0xed392e)
  coachLenses(type,L,s)
 }
}
function drawBusDoors(c,v,first,draw){
 const count=first?1:(v.doors||doorZ).length
 for(let i=0;i<count;i++){
  const leaves=doorLeaves(c.model,i,doorProgress(c,i))
  for(const leaf of leaves){
   const mesh=first?g.doorFrame:leaves.length===1?g.thirdDoor:v.door
   draw(mesh,...offset(c,leaf.x,0,leaf.z),(c.h||0)+leaf.h,c.pitch)
  }
 }
}
function coachModel(type,p,L,front,rear){
 const green=p.sbs?scarlet:0x9bd32c,lime=p.sbs?scarlet:0xabe043
 const H=p.height,single=singleDeck(type),man=type.startsWith('A95')
 fitSaloon(type,p,rod)
 box(0,H-.062,0,2.51,.124,2*L-.321,green)
 box(0,H-.031,0,2.298,.107,2*L-.184,lime)
 for(const s of sides){
  coachSide(type,p,s,L)
  for(const k of sides){
   const point=(i,y)=>[s*(1.112+.162*S(i*PI/12)),y,k*(L-.2+.2*C(i*PI/12))]
   for(let i=0;i<6;i++){
    const split=p.sbs?(k<0?[.23,.526,1.166,2.776,H]:[.23,1.201,H]):
     man&&k<0?[.23,1.1,H-.14,H]:k>0?[.23,H]:[.23,1.223,single?2.886:2.414,H]
    for(let j=1;j<split.length;j++){
     const y=split[j-1],t=split[j]
     const colour=p.sbs?(k<0?[plum,pearl,dark,scarlet][j-1]:j===1?plum:scarlet):j===2?dark:green
     face(point(i,t),point(i+1,t),point(i+1,y),point(i,y),colour,0,.794+.041*i)
    }
   }
  }
  box(s*1.244,H-.041,0,.047,.056,2*L-.47,lime)
  for(const d of [-1.37,2.078])box(s*.51,H+.029,d,.562,.021,.732,0xaabb99)
 }
 if(single){
  if(p.electric){
   const byd=type==='BC12A04'
   const equipment=byd?[[-2.594,4.012,.21],[1.188,3.182,.109],[3.849,1.938,.084]]:
    [[-2.537,3.412,.14],[1.429,3.149,.14]]
   for(const [d,length,rise] of equipment){
    const w=byd?2.117:1.947
    box(0,H+.043,d,w,.086,length,green)
    box(0,H+rise*.5,d,w-.199,rise,length-.153,byd&&d>0?0xe5eadd:lime)
    for(const s of sides){
     box(s*(w*.5-.038),H+.049,d,.082,.084,length-.129,byd?0xacdb45:green)
     if(byd&&d<0)for(let i=0;i<11;i++)wall(s*(w*.5+.003),H+.054,d-1.45+.11*i,.067,.045,PI/2,0x507832)
    }
    for(let i=0;i<4;i++)plane(0,H+rise+.001,d+(i-1.5)*length*.217,w-.292,.023,0x708658)
   }
  }else box(0,H+.062,-1.701,1.918,type==='Citaro'?.136:.187,4.021,p.sbs?scarlet:0xe9eee7,true)
  for(let s of sides)for(let k=0;k<2;k++){
   if(p.electric)continue
   const z=-2.544+1.282*k
   const y=H+(type==='Citaro'?.141:.203)
   pole(s*.476,y,z,.407,.044,coal,16,1)
   plane(s*.476,y+.02,z,.717,.705,dark)
   for(let i=0;i<11;i++)plane(s*.476,y+.027,z+(i-5)*.06,.717,.013,metal)
  }
 }
 coachFace(type,p,L,front)
 coachTail(type,p,L,rear)
 local(0,0,6-L,0,()=>wing(true,p.electric))
}
// Keep the position of the driver controls, seats and centre aisle.
// Move only the outer skin, blending at the corner radii.
function shell(type,build,finish){
 const inset=coachInset(type)
 return model(build,batch=>{
  finish?.(batch)
  if(!inset)return
  for(const v of batch.values())for(let i=0;i<v.length;i+=8){
   const x=v[i]
   v[i]-=Math.sign(x)*inset*clamp((Math.abs(x)-1.15)/.1,0,1)
  }
 })
}
function prepareCoaches(){
 g.models={}
 g.bus.op={}
 for(const [id,key] of Object.entries(g.ops))g.bus.op[id]=shell('A22',()=>{
  for(const s of sides)panel(1.285*s,.824,5.142,1.056,.244,-s*PI/2,key)
  panel(0,.934,6.014,.561,.125,0,key)
 })
 const fronts=sides.map(s=>model(()=>coachWheel(s,false)))
 const axles=sides.map(s=>model(()=>coachWheel(s,true)))
 const masks={}
 g.thirdDoor=model(()=>{
  box(0,.529,0,.061,.358,1.296,dark,true)
  box(0,2.387,0,.061,.131,1.296,dark,true)
  for(const s of sides)box(0,1.512,.605*s,.059,1.626,.087,dark)
  panel(-.039,1.514,0,1.13,1.625,PI/2,g.tinted)
  wall(-.042,.682,0,1.146,.043,PI/2,amber)
  panel(-.045,1.309,0,.293,.093,PI/2,g.notice)
 })
 for(const [type,p] of Object.entries(fleetSpecs)){
  const L=type==='A95-3'?6.25:type==='LCK6126EVG'?5.995:type==='BC12A04'?5.9975:6,single=singleDeck(type),volvo=type==='B9TL'
  const mark=p.mark=p.electric||p.sbs?surface(128,128,g=>{rect(g,'#17212a',0,0,128,128);txt(g,p.make,64,63,32,'#d9dfdf',118)}):volvo?g.volvo:single?g.merc:g.man
  const front=g.busFront,rear=g.busRear
  const op={}
  for(const [id,key] of Object.entries(g.ops))op[id]=shell(type,()=>{
   if(!p.sbs)for(const s of sides)panel(s*1.286,single?.829:.894,p.electric?1.4:single?4.021:-2.03,single?.688:.841,.189,-s*PI/2,key)
   if(!p.sbs)panel(0,volvo?.693:type==='BC12A04'?1.084:type==='LCK6126EVG'?1.305:single?.688:.902,L+.047,.731,.155,0,key)
  })
  const inset=coachInset(type)
  const m={...mounts.bus,track:mounts.bus.track-inset,axles:p.axles,eye:[.644,1.731,p.doors[0]+.233],column:[.644,1.221,p.doors[0]-.318]}
  const paint=type==='A95-3'?'A95':type
  const mask=masks[paint]??=coachMask(type,p.height)
  g.models[type]={...g.bus,m,op,doors:p.doors,rims:fronts,driveRims:axles,
   lights:lamps(L,[.788,headlampY(type,p),-L-.031],(s,flare)=>coachLenses(type,L,s,'tail',flare)),
   screen:windscreen(1.232-inset,1.185,-L+.049,2.459,-L+.077,.91,true,g.rain),
   outside:windscreen(1.12,1.158,-L-.022,2.398,-L+.017,.91,true,g.rain),
   indicators:sides.map(s=>shell(type,()=>indicatorLamps(type,p,L,s))),
   body:shell(type,()=>coachModel(type,p,L,front,rear),batch=>rakeFront(batch,mask,L,p.height,type)),
   cab:shell(type,()=>local(0,0,6-L,0,()=>cab(true,mark,type))),
   wheel:mark===g.man?g.bus.wheel:model(()=>steering(true,mark)),
   brake:model(()=>{
    for(const s of sides)coachLenses(type,L,s,'brake')
    lit(0,type==='LCK6126EVG'?1.521:single?2.961:4.354,L+.049,.61,.041,0,0xff2a1f)
   })
  }
 }
}
export function prepareSGFleet(onBody,onGear){
 if(g.taxi)return
 prepareArt()
 coachArt()
 g.rain=rainSurface()
 g.doorFrame=model(()=>{
  for(let s of sides)box(0,1.402,.303*s,.046,2.127,.042,dark)
  box(0,.617,0,.051,.493,.649,dark)
  box(0,2.355,0,.051,.182,.649,dark)
  wall(0,1.544,0,.573,1.401,PI/2,WHITE,g.glaze)
  wall(.03,.789,0,.611,.032,PI/2,amber)
 })
 for(const bus of [false,true]){
  const inset=bus?coachInset('A22'):0
  const m=bus?{...mounts.bus,track:mounts.bus.track-inset}:mounts.taxi
  g[bus?'bus':'taxi']={
   indicators:bus?sides.map(s=>shell('A22',()=>indicatorLamps('A22',specifications.A22,6,s))):null,
   lights:bus?lamps(6,[.766,.729,-6.025],(s,flare)=>coachLenses('A22',6,s,'tail',flare)):
    lamps(2.27,[.566,.612,-2.304],[.704,.879,2.312],true),
   screen:bus?windscreen(1.232-inset,1.185,-5.951,2.459,-5.923,.91,true,g.rain):
    windscreen(.815,.829,-1.113,1.381,-.388,.91,false,g.rain),
   outside:bus?null:windscreen(.788,.887,-1.078,1.393,-.379,.834,false,g.rain),
   m,body:bus?shell('A22',coach):model(taxiBody),cab:bus?shell('A22',()=>cab(true)):model(()=>cab(false)),
   wheel:model(()=>steering(bus)),brake:model(()=>lights(bus)),
   rims:sides.map(s=>model(()=>rubber(s,bus))),
   door:bus?model(leaf):[false,true].map(inside=>model(()=>local(-rearHinge.x,0,-rearHinge.z,0,()=>taxiFlank(-1,true,inside)))),
   flag:bus?null:[model(()=>taxiRoof(false)),model(()=>taxiRoof(true))],
   pedals:sides.map(s=>model(()=>{
    const w=s>0?.059:.122
    box(0,.064,0,.022,.191,.019,metal)
    const h=s>0?.143:.091
    box(0,0,.023,w+.009,h+.008,.027,metal)
    box(0,0,.031,w,h,.024,black)
    for(let j=-3;j<=3;j++)box(0,j*h*.127,.049,w-.011,.006,.01,0x818b93)
   })),
   shadow:model(()=>{for(let z of [-1,0,1])plane(0,.022,z*(bus?3.88:1.291),bus?4.477:2.988,bus?8.602:3.988,WHITE,g.glow)})
  }
 }
 prepareCoaches()
 g.a22FrontRims=a22FrontRims(sides,s=>rubber(s,true,true))
 g.a22Gear=buildA22Gear(sides)
 onGear?.(g.a22Gear)
 if(onBody){
  onBody('taxi',g.taxi.body)
  onBody('A22',g.bus.body)
  for(const [id,v] of Object.entries(g.models))onBody(id,v.body)
 }
 prepareCars(g,rod,onBody)
}
function offset(c,x,y,z){
 const h=c.h||0
 if(c.pitch){
  const u=C(c.pitch),v=S(c.pitch)
  ;[y,z]=[y*u-z*v,z*u+y*v]
 }
 return [c.x+x*C(h)-z*S(h),(c.elev||0)+y,c.z+x*S(h)+z*C(h)]
}
export function sgEye(c,pan=0,tilt=0,zoom=1,mode=0,aspect=1.78){
 const bus=c.spec==='bus',m=bus?(g.models?.[c.model]?.m||mounts.bus):personalCar(c.spec)||mounts.taxi
 const [x,y,z]=m.eye
 const personal=personalCar(c.spec)
 const heading=(c.h||0)+pan-(bus?.023:personal?.095:.045)
 const pitch=tilt+(bus?.263:personal?.15:.189)-(c.pitch||0)*C(pan)
 const fov=clamp((bus?1.245:personal?1.238:1.161)+(1.7-aspect)*.335,1.13,1.376)
 return groundCamera(c,[...offset(c,x+.049*S(pan),y-.042*S(tilt),z+.049*(1-C(pan))),heading,clamp(pitch,-1.11,1.26),mode,clamp(zoom*fov,.641,1.504)])
}
let mirrorAt=-1,frame=0
// Optional render callback uses the main scene without the player vehicle before startFrame.
export function updateSGMirrors(c,mode,time,show,pan=0){
 if(!show||time>=mirrorAt&&time-mirrorAt<(software?.097:.034))return
 mirrorAt=time
 const bus=c.spec==='bus',s=bus?sides[frame++%2]:[1,0,-1,0][frame++%4]
 if(Math.abs(pan-s*.85)>1.65)return
 const spec=personalCar(c.spec)
 const screen=g.mirror[s],pos=bus?electricCoach(c.model)?[s*1.381,2.81,-5.625]:[s*(1.53-coachInset(c.model)),2.06,(g.models[c.model]?.doors||doorZ)[0]-.26]:
  spec?s?[s*(spec.W+.133),spec.eye[1]-.16,spec.eye[2]-.55]:[0,spec.eye[1],spec.L+.01]:
  s?[s*1.09,.982,-.59]:[0,1.12,2.28]
 const cam=groundCamera(c,[...offset(c,...pos),c.h+PI-.081*s,(electricCoach(c.model)?.221:.13)+(c.pitch||0),mode,bus?.788:s?.485:.276])
 rearPass(cam,screen.canvas,()=>show(cam,screen.canvas.width/screen.canvas.height))
 refreshTexture(screen.id,screen.canvas)
}
// Only the two detailed MAN wheels. The measured swept radius includes
// the tread, protruding hub and fixing caps. Steering and rolling are
// rigid rotations about at[]. Keep the grade transform and software
// paths unchanged. Recompute visibility for each mirror and main view.
export function axleInView(at,r,draw,visible=sphereVisible){
 return r<9||draw!==levelDraw||software||visible(at[0],at[1],at[2],.7)
}
export function drawSGVehicle(c,first=false){
 const draw=onGround(c.x,c.elev||0,c.z)
 if(personalCar(c.spec))return drawCar(c,first,g,offset,draw)
 const bus=c.spec==='bus',v=bus?(g.models[c.model]||g.bus):g.taxi,m=v.m,h=c.h||0,door=clamp(c.door||0,0,1),steer=c.steer||0
 const base=mesh=>draw(mesh,c.x,c.elev||0,c.z,h,c.pitch)
 const name=c.dest||'Kent Ridge',no=c.route||'95'
 drawWindscreen(c,first||!v.outside?v.screen:v.outside,first,draw,offset)
 drawLights(c,v.lights,first,base)
 if(!bus){
  draw(v.door[first?1:0],...offset(c,rearHinge.x,0,rearHinge.z),h+door*rearHinge.angle,c.pitch)
  if(c.stage)drawRider(c,taxiRider(c),draw,offset)
 }
 if(first){
  const speed=Math.round(Math.abs(c.v||0)*3.6)
  const open=bus?specifications[c.model]?.doors.reduce((mask,_,i)=>doorProgress(c,i)>.025?mask|1<<i:mask,0):door>.01
  const power=electricCoach(c.model)?Math.round(32*(c.throttle||0))+'/'+Math.round(32*recovery(c)):''
  g.dial.update([bus,c.model,speed,gearLabel(c),c.clock,!!c.brake,open,door>.1,power,c.flash&&c.blink].join('/'),ctx=>dial(ctx,speed,bus,c))
  g.console.update([bus,c.model,c.hired,c.meter,c.stage,name,no,c.clock,open].join('/'),ctx=>consoleArt(ctx,c,bus))
  if(!bus)g.flag.update(!!c.hired,ctx=>paintSign(ctx,c.hired?'HIRED':'TAXI',c.hired?'#ff7552':'#60ec83'))
  base(v.cab)
  draw(v.wheel,...offset(c,...m.column),h,(bus?-.745:-.245)+(c.pitch||0),steer*(bus?9.88:7.1))
  if(bus)drawBusDoors(c,v,true,draw)
  drawPedals(c,v.pedals,m.column,offset,draw)
  return
 }
 let body=v.body
 if(bus){
  const plate=c.plate||coachPlate(c.model,c.runKey)
  if(!software&&materials[g.line.id].handle&&body.parts)body=coachDisplays(no,name,plate).body(body)
  else paintCoach(g,no,name,plate)
  if(v.op?.[c.operator])base(v.op[c.operator])
  drawBusDoors(c,v,false,draw)
 }else base(v.flag[c.hired?1:0])
 if(!c.studio)base(v.shadow)
 base(body)
 if(c.brake)base(v.brake)
 if(v.indicators&&c.flash&&c.blink)base(v.indicators[c.blink<0?0:1])
 const wheelbase=(m.axles[1]+m.axles.at(-1))*.5-m.axles[0]
 for(let i=0;i<2;i++)for(let j=0;j<m.axles.length;j++){
  const x=sides[i]*m.track,turn=j?0:wheelAngle(steer,wheelbase,x)
  const at=offset(c,x,m.radius,m.axles[j])
  let rims=j===1&&v.driveRims||v.rims
  if(bus&&c.model==='A22'){
   const r=apparentRadius(...at,m.radius)
   if(!axleInView(at,r,draw))continue
   rims=r>=32?g.a22Gear.near[j]:r>=9?g.a22Gear.middle[j]:j?rims:g.a22FrontRims
  }
  draw(rims[i],...at,h+turn,wheelRoll(c,x,m.radius,!j))
 }
}
