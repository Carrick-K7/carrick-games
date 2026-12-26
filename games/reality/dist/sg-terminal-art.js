import {terminals} from './sg-terminals.js'
import {batokFinger,batokHall} from './sg-bukit-batok-art.js'
import {tampinesHall,concourseHall} from './sg-tampines-art.js'
import {sengkangHall} from './sg-sengkang-art.js'
import {yishunHall} from './sg-yishun-art.js'
import {bedokHall} from './sg-bedok-art.js'
import {cell,db,inside} from './sg-net.js'
import {face,plane,local,box,pole,wall,WHITE,PI} from './geo.js'
import {rect,txt,mats} from './paint.js'
import {surface,LIT} from './render.js'
const signs=new Map()
const steel=0x485965,line=0xffcb43,green=0x145852,white=0xebefec
export function prepareTerminals(){
 signs.clear()
 for(const t of terminals){
  const entry=surface(512,128,g=>{
   g.scale(1,128/112)
   rect(g,'#183c3f',0,0,512,112)
   rect(g,'#fed845',0,102,512,10)
   txt(g,t.english,256,39,46,'#fff',487,800)
   txt(g,t.towards,256,82,28,'#ffecb2',465,700)
  },2)
  signs.set(t.id,entry)
  for(const [id,label,detail] of t.boards||[]){
   const tex=surface(512,128,g=>{
    rect(g,'#183236',0,0,512,128)
    rect(g,'#e8bc48',0,119,512,9)
    txt(g,label,256,37,46,'white',478,800)
    txt(g,detail,256,92,29,'#ffecb6',478,700)
   },2)
   signs.set(t.id+id,tex)
  }
  for(const s of t.stands){
   const tex=surface(512,160,g=>{
    g.scale(1,160/156)
    rect(g,'#15272b',0,0,512,156)
    rect(g,s.zone?'#'+s.zone.toString(16).padStart(6,'0'):s.arrival?'#c66137':'#096967',0,0,146,156)
    txt(g,s.label,73,68,84,'white',138,800)
    txt(g,s.arrival?'ALIGHT':'BOARD',73,133,23,'white',130,800)
    txt(g,t.english,328,29,27,'#cceddd',350,700)
    const split=s.services.length>4?Math.ceil(s.services.length/2):s.services.length
    const lines=s.arrival?['Alighting only']:[s.services.slice(0,split).join('  '),s.services.slice(split).join('  ')].filter(Boolean)
    lines.forEach((str,i)=>txt(g,str,328,lines.length===1?92:73+50*i,lines.length===1?58:45,s.arrival?'#ffdcac':'white',346,800))
   },2)
   signs.set(s.key,tex)
  }
 }
}
function trail(seg,wide){
 const {x,z,h,length:l}=seg
 local(x,0,z,h,()=>{
  if(seg.street)return
  if(seg.ramp){
   const [y,Y]=seg.ramp
   const ribbon=(a,b,d,color,tex=0)=>face([a,Y+d,-l],[b,Y+d,-l],[b,y+d,0],[a,y+d,0],color,tex,1,2,l/1.5)
   ribbon(-1.38,1.38,.001,0xe0dfce,mats.pave)
   ribbon(-.17,.17,.012,line)
   for(const u of [-.1,0,.1])ribbon(u-.014,u+.014,.015,0xe0a521)
   plane(0,y+.016,0,1.48,.38,line)
   return
  }
  if(wide)plane(0,.123,-l/2,2.76,l+.19,0xe0dfce,mats.pave,2,l/1.5)
  plane(0,.162,-l/2,.34,l+.05,line)
  for(const u of [-.1,0,.1])plane(u,.165,-l/2,.028,l,0xe0a521)
  plane(0,.167,0,.48,.48,line)
 })
}
function sign(x,y,z,w,h,tex,reverse=tex){
 box(x,y,z,w+.08,h+.08,.1,steel)
 for(const d of [-1,1])wall(x,y,z+.057*d,w,h,d<0?PI:0,WHITE,d<0?reverse:tex)
}
function endOn(s){
 local(s.x,0,s.z,s.h,()=>{
  box(-2.86,.065,-3.38,2,.13,8.45,0xa5aba8)
  plane(-2.86,.135,-3.38,2,8.45,0xe3e4dc,mats.pave,1.4,6)
  plane(-2.11,.142,-3.38,.22,8.45,line)
  for(let z=-7.22;z<.88;z+=.49)plane(-2.11,.145,z,.16,.25,0xd49d20)
  // Keep the exit door and tail swing clear of railings. The column
  // and platform number face the driver beyond the nose of the coach.
  if(s.zone){
   // Cross-aisle wayfinding is kept clear of the front sign. The beam
   // carries its light, both hangers and a coloured bay identifier.
   box(-.31,3.08,-8.3,.24,6.16,.25,steel)
   box(-2.05,3.82,-8.1,4.75,.21,.61,s.zone)
   box(-.48,5.8,-8.05,7.22,.53,.56,steel)
   box(-.43,5.83,-2.2,.32,.43,12.1,steel)
   for(const z of [-6.9,-1.3,3.6]){
    box(-.43,5.65,z,6.91,.17,.25,white)
    plane(-.46,5.55,z,3.6,.19,white,LIT)
   }
   box(-2.24,3.26,-7.67,2.52,.073,.48,s.zone)
   for(const z of [-6.96,-.24])plane(-2.85,.151,z,1.86,.11,s.zone)
  }else box(-.54,1.91,-8.3,.23,3.83,.24,steel)
  for(const y of [.34,.68,1.02])box(s.zone?-.31:-.54,y,-8.3,.25,.16,.26,line)
  sign(-2.22,2.69,-7.89,3.55,1.07,signs.get(s.key))
  for(const x of [-.54,-3.78])pole(x,3.41,-7.89,.035,.81,steel,6)
  plane(-2.24,3.26,-7.49,2.45,.2,white,LIT)
  // Recessed bench on the front island and a second sign along the
  // cross aisle. Both doorways open onto the straight tactile path.
  for(const z of [-6.95,-3.6,-1.62]){
   pole(-3.71,.62,z,.046,.98,steel,7)
   box(-3.71,1.09,z,.107,.073,.15,green)
  }
  for(const y of [1.1,.61])box(-3.71,y,-4.28,.075,.071,5.38,y>1?green:steel)
  for(let z=-6.9;z>-7.39;z-=.135)box(.61,.56,z,1.92,.09,.127,0x487e7c)
  for(const x of [-.15,1.41])box(x,.325,-7.11,.1,.47,.45,steel)
  box(.58,.92,-7.37,1.91,.37,.093,0x386768)
  plane(.55,.136,-7.23,2.3,1.43,0xdde0ce,mats.pave,2,1)
  for(const d of [-1,1])plane(1.68*d,.063,0,.105,12.65,white)
  plane(0,.063,-6.27,3.43,.16,line)
 })
 const [x,z]=s.zone?s.at(10.46,-1.78):s.at(8.93,1.28)
 local(x,0,z,s.h+PI/2,()=>{
  const y=s.zone?3.46:2.68
  sign(0,y,0,2.23,.68,signs.get(s.key))
  if(s.zone)for(const d of [-.91,.91])pole(d,4.91,0,.034,2.51,steel,6)
 })
 const a=s.back
 let step=0
 for(let i=2;i<a.length;i+=2){
  const x=a[i-2]/10,z=a[i-1]/10,dx=a[i]/10-x,dz=a[i+1]/10-z
  const l=Math.hypot(dx,dz)
  local(x,0,z,Math.atan2(dx,-dz),()=>{
   for(;step<l;step+=1.72)plane(0,.065,-step,.102,.82,line)
  })
  step-=l
 }
 for(const a of s.apron)trail(a,true)
}
function platform(s){
 if(s.id==='43009'&&s.endOn)return batokFinger(s,signs,sign,trail)
 if(s.endOn)return endOn(s)
 local(s.x,0,s.z,s.h,()=>{
  const curb=s.curb??1.86
  if(s.zone){
   plane(-.2,.044,0,5.1,16.4,0xdedede,mats.road,1.1,3.6)
   if(s.arrival)plane(-3.32,.06,.25,3.84,23.47,0xe4e7df,mats.pave,3,14)
   if(!s.arrival)for(const z of [-4.84,-3.16])plane(-4,.154,z,3.86,.07,s.zone)
  }
  box(-curb-2.21,.065,-.34,4.42,.13,13.58,0xaeb1a6)
  plane(-curb-2.21,.135,-.34,4.42,13.58,0xe4e7df,mats.pave,3.1,9.6)
  plane(-curb-.31,.143,-.34,.23,13.51,line)
  for(let z=-6.7;z<6.3;z+=.52)plane(-curb-.31,.144,z,.17,.27,0xe4a629)
  // Two door openings. Keep rails and sign supports off the platform path.
  for(const z of (s.covered&&s.arrival?[-3]:[-3,3.65])){
   const length=z<0?2.95:4.43
   for(const y of [.49,1.08])box(-curb-.73,y,z,.061,.055,length,y>1?green:steel)
   for(const d of [-1,1])pole(-curb-.73,.59,z+d*(length/2-.02),.048,1.1,steel,7)
  }
  if(!s.shared)for(const z of [-6.5,5.68]){
   box(-5.54,2.64,z,.26,5.17,.3,0xc4cdc9)
   box(-5.54,.65,z,.31,1.29,.34,green)
   box(-5.54,1.16,z,.32,.125,.35,line)
  }
  if(!s.shared&&!s.covered){
   box(-3.56,5.28,-.24,5.74,.16,13.7,0xcdd5cf)
   box(-.69,5.19,-.24,.18,.38,13.76,green)
   box(-.592,5.09,-.24,.019,.06,13.77,line)
   for(const z of [-6.5,-2,1.9,5.7]){
    box(-3.56,5.1,z,5.76,.22,.14,steel)
    plane(-3.68,4.97,z,2.5,.11,0xfffff1,LIT)
   }
  }
  if(s.covered){
   if(s.id==='28009')for(const z of [s.label==='A4'?-4:-6.5,5.68]){
    if(!inside(db.blocks[97211][3],...s.at(-z,5.54)))continue
    box(-5.54,7.22,z,.25,4.39,.29,0xa5b8b7)
    box(-5.54,9.21,z,3.55,.33,.42,steel)
   }
   // A lower lit soffit beneath the upper storey, connected to the
   // slab by beams. The number on the leading post faces the driver.
   box(-4.75,5.19,-.34,6.24,.23,13.72,0xcdd7d3)
   box(-1.58,5.08,-.34,.22,.45,13.79,s.zone||green)
   box(-1.451,4.99,-.34,.05,.066,13.82,line)
   for(const p of [-6.5,-2,1.8,5.68]){
    box(-4.77,5.69,p,6,.89,.34,steel)
    box(-4.71,5.01,p,6.28,.14,.2,white)
    plane(-4.34,4.914,p,3.22,.19,white,LIT)
   }
   for(const u of [-5.54,-6.15]){
    box(u,4.02,-6.24,.082,2.17,.095,steel)
   }
   sign(-4.47,2.79,-6.26,2.92,.92,signs.get(s.key))
   for(let p=-6;p<6;p+=1.1)plane(-curb-.9,.152,p,.13,.62,white)
   plane(.12,.061,-6.22,3.33,.19,line)
   for(let p=-4.79;p<7;p+=2.07)plane(1.7,.064,p,.132,.98,white)
  }
  for(const u of [-5.55,-3.09])pole(u,s.shared?4:4.32,-2,.024,s.shared?.91:1.6,steel,5)
  sign(-4.32,3.51,-2,3.37,1.03,signs.get(s.key))
  if(!s.arrival){
   for(const z of [-4.78,-3.22])plane(-4,.152,z,3.86,.063,green)
   for(let z=1.9;z<=4.8;z+=1.25){
    box(-5.41,.61,z,1.13,.145,.47,0x54777a)
    box(-5.41,.41,z,.72,.37,.16,steel)
   }
  }
 })
 const [x,z]=s.at(s.covered?.3:.48,s.covered?6.36:4.36)
 local(x,0,z,s.h+PI/2,()=>sign(0,3.51,0,3.12,.97,signs.get(s.key)))
 if(s.covered)local(x,0,z,s.h+PI/2,()=>{
  for(const d of [-1.24,1.24])pole(d,4.48,0,.039,1.08,steel,6)
 })
 for(const a of s.apron)trail(a,true)
}
function toaPayoh(t){
 // Short covered link between NS19 Exit A and the two wings. No
 // low cross-aisle furniture along the tactile path toward the A bays.
 const e=t.entry
 local(e.x,0,e.z,e.h,()=>{
  for(const side of [-1,1])box(3.16*side,5.89,-4.54,.31,.52,11.8,steel)
  for(const d of [0,3.8,7.8]){
   box(0,5.56,-d,7.2,.31,.61,0xbdcdca)
   plane(0,5.39,-d,3.76,.22,white,LIT)
  }
  for(const d of [-2.46,2.46])pole(d,4.57,-7.8,.044,1.89,steel,6)
  sign(0,3.47,-7.8,5.78,1.28,signs.get(t.id+'direction'),signs.get(t.id+'exit'))
 })
 for(const b of t.unused){
  const work=b.label!=='A4'
  local(b.x,0,b.z,b.h,()=>{
   for(const d of [-1,1]){
    plane(1.69*d,.063,0,.1,12.65,white)
    box(1.73*d,1.5,-6.7,.095,3,.1,steel)
   }
   sign(0,2.35,-6.7,3.39,.93,signs.get(t.id+(work?'work':'park')))
   if(work){
    for(const z of [-6.7,5.43])for(let j=-3;j<=3;j++){
     box(j*.56,.64,z,.55,1.18,.39,j%2?0xe04823:white)
     box(j*.56,.79,z,.56,.12,.405,j%2?white:0xe04823)
    }
    for(const d of [-2.17,2.17])box(d,.66,-.65,.09,1.16,12.13,0xbac6c8)
   }else{
    for(const a of [-.63,.63])plane(0,.065,0,.12,5.96,line,0,1,1,a)
   }
  })
 }
}
function jurongEast(t){
 const {x,z,h}=t.face
 // Bus park on the western side, facing the internal circulation road.
 const [X,Z]=t.face.at(-44.6,-123.8)
 local(X,0,Z,h-.323,()=>{
  plane(0,.049,-53,32.1,104,0xdfdfda,mats.road,5,16)
  for(let j=4;j<=100;j+=3.92){
   for(const d of [-1,1])plane(8.95*d,.057,-j,13,.105,white)
  }
  for(const i of [-15.45,-2.45,2.45,15.45])plane(i,.058,-51,.119,94.1,white)
 })
 local(x,0,z,h,()=>{
  plane(34.2,.054,-47.5,17,66,0xd7d8d2,mats.road,4,11)
  plane(49.54,.105,-22.35,10.93,83.4,0xdde0da,mats.pave,6,42)
  for(let u=12;u<77;u+=4.8)plane(35-(u-13)*.045,.063,-u,.132,2.12,white)
  plane(12.3,.067,2.42,.24,6.12,white)
  // Clerestory trusses and columns below the high roof. Leave both
  // stairs and the entire bus aisle open through the centre of the hall.
  for(const u of [1,15.4,28.3,41.2,54.1,67]){
   box(50.66,9.14,-u,14.5,.39,.41,steel)
   for(const v of [47.6,55])plane(v,8.93,-u,3.11,.23,white,LIT)
   for(const v of [47.6,55]){
    box(v,4.68,-u,.44,9.35,.43,0xc7d1ce)
    box(v,.68,-u,.48,1.36,.47,green)
    box(v,1.33,-u,.5,.11,.48,line)
   }
  }
  for(const u of [20,34,49,63,77]){
   box(22-.059*(u-20),9.17,-u,6.7,.46,.37,steel)
   plane(22-.059*(u-20),8.91,-u,2.8,.16,white,LIT)
  }
  for(const [u,v,d,tex] of [[42,-14,3.32,'stairs'],[36,-52.7,3.36,'hall'],[77.5,-50.3,3.11,'exit']]){
   sign(v,d,-u,4.13,1.02,signs.get(t.id+tex))
   for(const n of [-1.48,1.48])pole(v+n,(9.34+d)/2,-u,.04,9.34-d,steel,6)
  }
 })
 const [U,V]=t.face.at(47.7,-19.16)
 local(U,0,V,h-.06,()=>{
  plane(0,.103,0,7.3,64.15,0xd5d9ca,mats.pave,4.7,41)
  for(const side of [-1,1])plane(2.98*side,.111,0,.17,64.13,green)
  for(const i of [-27,-19,-11,-3,5,13,21,29]){
   if(i===-3)continue
   for(const y of [.52,1.07])box(-3.17,y,-i,.07,.055,6.35,y>1?green:steel)
   for(const z of [i-3.14,i,i+3.14])pole(-3.17,.595,-z,.048,1.08,steel,7)
  }
 })
}
function bishan(t){
 const {x,z,h}=t.face
 local(x,0,z,h,()=>{
  // Four sides of the public concourse, clear of the central bus lane.
  for(const [u,v,du,dv] of [[-7.34,35,10,66],[27,71.5,73,6.47],[62.5,49.8,6.3,39],[27.8,-4.76,70.5,7.1]]){
   plane(-v,.102,-u,dv,du,0xe9e3d9,mats.pave,dv/2.1,du/2.1)
  }
  for(const u of [-6.2,9,22,36,53.6]){
   box(-72,5.96,-u,7.04,.36,.54,0xadbab6)
   plane(-72,5.76,-u,2.61,.2,0xfffce8,LIT)
   box(-72.02,3.14,-u,.46,6.18,.56,0xccd5d2)
   box(-72.02,.68,-u,.52,1.36,.62,green)
   box(-72.02,1.35,-u,.53,.12,.63,line)
  }
  for(const v of [8,17,41.85,61.67]){
   box(-v,3.14,8.84,.47,6.18,.59,0xc8d3d2)
   box(-v,.73,8.84,.51,1.47,.63,green)
   box(-v,1.46,8.84,.52,.1,.64,line)
   box(-v,5.96,8.32,.38,.4,8,steel)
   plane(-v,5.748,8.86,.16,3.15,white,LIT)
  }
  // Keep clear at the exit and provide a stop line before Street 13.
  plane(-11.94,.067,-84.9,6.41,.28,white)
  for(let j=61;j<84;j+=3.3)plane(-7.26,.07,-j,.145,1.76,line)
  for(let j=0;j<=7;j++){
   const z=-6.8-j*4.15
   for(const v of [45,51.5])plane(-v,.056,z,6.5,.12,white)
  }
 })
 const [U,V]=t.face.at(29,74.7)
 local(U,0,V,h-PI/2,()=>{
  sign(0,3.35,0,5.46,1.13,signs.get(t.id+'rail'),signs.get(t.id+'hall'))
  for(const d of [-2.2,2.2])pole(d,4.99,0,.046,2.28,steel,6)
 })
 // Exit D is recessed in a separate building. A weather-protected
 // link follows the measured centre of the pedestrian connection.
 const link=t.lines[1][0]
 local(link.x,0,link.z,link.h,()=>{
  plane(0,.107,-13.64,5.01,27.37,0xddd6c5,mats.pave,2,13)
  box(0,3.95,-11.49,5.5,.27,20.82,0xb5c5c5,true)
  for(const side of [-1,1]){
   box(2.7*side,3.86,-11.49,.18,.52,20.87,green)
   for(const a of [3.24,8.73,14.2,19.47]){
    box(side*2.21,1.94,-a,.19,3.88,.19,steel)
    box(side*2.21,.56,-a,.25,1.12,.25,green)
    box(side*2.21,1.13,-a,.25,.1,.25,line)
   }
  }
  for(const a of [4.82,10.7,16.9,20.67])plane(0,3.79,-a,2.6,.17,white,LIT)
  sign(0,3.01,-18.46,4.67,1.18,signs.get(t.id+'rail'),signs.get(t.id))
 })
}
function kentRidge(t){
 const s=t.stands[0]
 local(s.x,0,s.z,s.h,()=>{
  // The west strip is the layover, not a second boarding platform.
  plane(13,.046,3,31,62,0xdfdfdf,mats.road,5,9)
  for(let u=5;u<26;u+=3.55){
   plane(u,.055,2,.094,15.1,white)
   for(const z of [-6.36,10.21])plane(u+1.7,.055,z,3.44,.096,white)
  }
  plane(-4.9,.085,4.25,6.41,30.5,0xe5e5d7,mats.pave,4,18)
  for(const z of [-10,-4,6,13,18]){
   box(-7.57,2.24,z,.19,4.38,.19,steel)
   box(-4.51,4.49,z,6.79,.18,.19,steel)
   plane(-4.1,4.38,z,2.18,.133,white,LIT)
  }
  box(-4.51,4.66,4.2,6.92,.26,30.34,0x8eaa9d,true)
  box(-1.04,4.62,4.2,.14,.36,30.34,0x2d605c)
  box(-.96,4.51,4.2,.032,.06,30.34,line)
 })
 // One-storey rest room beside the south exit. Its surveyed footprint
 // remains solid. A yellow hatched line marks the staff-only side.
 local(-5589.57,0,6187.46,.381,()=>{
  box(3.17,3.74,5.39,7.4,.28,11.82,0x4b6966,true)
  box(-.41,2.84,5.39,.19,.44,11.82,green)
  for(let j=1;j<=9;j+=2){
   box(-.18,1.91,j,.16,1.33,1.68,0x305060)
   for(let v=1.38;v<2.55;v+=.29)box(-.32,v,j,.14,.05,1.87,0xc1c7c8)
  }
  for(let j=0;j<11;j+=1.1)plane(-1.39,.076,j,1.51,.17,line,0,1,1,-.61)
 })
}
function woodlands(t){
 const {x,z,h}=t.face
 local(x,0,z,h,()=>{
  plane(-3.5,.052,-43,12.15,181,0xe1e0e1,mats.road,4,24)
  plane(-13.68,.106,-43,9.9,180,0xe2e3dd,mats.pave,6,94)
  for(let i=-45;i<132;i+=6)plane(1.79,.057,-i,.13,3.19,white)
  for(let i=-26;i<130;i+=14){
   box(-14,5.71,-i,13.2,.21,.37,steel)
   plane(-13.48,5.59,-i,4,.16,0xf5f6eb,LIT)
   box(-18.44,3.08,-i,.37,6.16,.51,0xaab1ad)
   box(-18.44,.68,-i,.42,1.37,.54,green)
  }
  for(const end of [-30,124])for(const n of [0,1,2,3]){
   const a=end+n*1.34
   box(-12,.56,-a,6.4,1.08,.19,0x174d4b)
   box(-12,1.06,-a,6.45,.14,.22,line)
  }
  for(const u of [30,61])sign(-13.9,3.72,-u,4.7,1.04,signs.get(t.id))
 })
 for(const a of t.lines[1]){
  if(a.length<6)continue
  local(a.x,0,a.z,a.h,()=>{
   box(0,3.33,-a.length/2,3.9,.17,a.length+.8,0xc7dbdf,true)
   for(const side of [-1,1])box(side*1.87,3.26,-a.length/2,.13,.25,a.length+.8,green)
   for(let j=3.5;j<a.length-1;j+=5.25){
    pole(1.62,1.65,-j,.085,3.32,steel,7)
    box(0,3.19,-j,3.72,.16,.18,steel)
    plane(0,3.09,-j,1.94,.14,0xfef9d5,LIT)
   }
  })
 }
}
export function terminalTile(o){
 const k=cell(o.x,o.z)
 for(const t of terminals){
  if(k===cell(t.entry.x,t.entry.z)){
   const e=t.entry
   local(e.x,0,e.z,e.h,()=>{
    for(const d of [-2.58,2.58])box(d,1.98,0,.21,3.96,.27,steel)
    sign(0,2.73,0,5.2,1.03,signs.get(t.id))
   })
  }
  if(t.id==='47009'&&k===cell(t.face.x,t.face.z)){
   woodlands(t)
   local(t.entry.x,0,t.entry.z,-.35813,()=>{
    plane(0,.115,0,7.6,7.1,0xd1d1c7,mats.pave,5,5)
    plane(2.1,.166,0,4.2,.36,line)
    box(-1.6,3.68,.15,5.14,.17,6,0x9b453b,true)
   })
  }
  if(t.id==='43009'&&k===cell(t.face.x,t.face.z))batokHall(t,signs,sign)
  if(t.id==='75009'&&k===cell(t.face.x,t.face.z))tampinesHall(t,signs,sign)
  if(t.id==='75019'&&k===cell(t.entry.x,t.entry.z))concourseHall(t,signs,sign)
  if(t.id==='67009'&&k===cell(t.face.x,t.face.z))sengkangHall(t,signs,sign)
  if(t.id==='59009'&&k===cell(t.face.x,t.face.z))yishunHall(t,signs,sign)
  if(t.id==='84009'&&k===cell(t.face.x,t.face.z))bedokHall(t,signs,sign)
  if(t.id==='52009'&&k===cell(t.face.x,t.face.z))toaPayoh(t)
  if(t.id==='16009'&&k===cell(t.entry.x,t.entry.z))kentRidge(t)
  if(t.id==='53009'&&k===cell(t.face.x,t.face.z))bishan(t)
  if(t.id==='28009'&&k===cell(t.face.x,t.face.z))jurongEast(t)
  if(t.id==='52499'&&k===cell(t.face.x,t.face.z)){
   local(t.face.x,0,t.face.z,t.face.h,()=>{
    plane(2.7,.048,17,89,34.2,0xe0ded5,mats.road,13,6)
    plane(28.8,.048,-16.7,33.9,33.4,0xe0ded5,mats.road,5,5)
    for(let j=-38;j<38;j+=5.2)plane(-j,.062,28.1,2.32,.1,white)
    for(let j=-29;j<32;j+=7.2){
     box(-j,3.58,0,.18,.24,4.21,steel)
     plane(-j,3.44,0,.15,2.61,white,LIT)
    }
   })
  }
  for(const path of t.lines)for(const s of path)if(k===cell(s.x,s.z))trail(s,true)
  for(const s of t.stands)if(k===cell(s.x,s.z))platform(s)
 }
}
