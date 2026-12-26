// RWS transport hub. Access spines are sampled on the actual service path.
// Interior finishes and structural spacing are an illustration of B1.
import {db,busTrip,point,hubDepth,rwsZone as hubZone} from './sg-net.js'
import {model,box,pole,plane,face,local,wall,WHITE,PI,C,S} from './geo.js'
import {surface,draw,LIT} from './render.js'
import {rect,txt,mats} from './paint.js'
import {busPose} from './sg-service.js'
let concourse,portal
const base=hubDepth,steel=0x65717a,yellow=0xf7c42f,cream=0xdac9aa
const sign=(word,sub,bg='#9d2337')=>surface(512,128,g=>{
 const gradient=g.createLinearGradient(0,0,0,128)
 gradient.addColorStop(0,bg);gradient.addColorStop(1,'#24182a')
 rect(g,gradient,0,0,512,128)
 rect(g,'#c49751',0,121,512,4)
 txt(g,word,256,45,48,'#fffaeb',466,700)
 txt(g,sub,256,94,23,'#fff0d5',454,600)
},2)
function hang(x,y,z,w,h,a,tex){
 wall(x,y,z,w,h,a,WHITE,tex)
 for(let d of [-1,1])pole(x+d*C(a)*w*.39,y+(6.31-y)*.5,z+d*S(a)*w*.39,.028,6.31-y,steel,4)
}
function hall(t){
 local(96.3,base,10314.9,-.214,()=>{
  plane(0,.016,0,99,124,0x938f84,mats.pave,23,29)
  plane(0,6.68,0,102,119,0x484643)
  for(let j=-55;j<=55;j+=5){
   box(0,6.46,j,102,.29,.31,0x807465,true)
   box(0,6.14,j,102,.064,.058,0x8c4233)
   for(let x=-40;x<=45;x+=9.5){
    box(x,6.18,j,2.42,.13,.26,0xa29585,true)
    plane(x,6.1,j,2.29,.21,0xffe9ba,LIT)
   }
  }
  for(let x=-44;x<50;x+=4.55)box(x,6.36,0,.08,.16,112,0x72675c,true)
  for(let z=-41;z<=41;z+=9.7){
   for(let x of [-33,-16,-6.65,19,31,43]){
    if(Math.abs(z)>21&&x>-30||x>=31&&z<0||x===-33&&Math.abs(z+14.2)<3)continue
    pole(x,3.3,z,.56,6.62,x===-6.65||x===19?0xd46d24:0x9e8675,12,1)
    pole(x,5.98,z,.58,.48,0xe9e5d4,12,1)
    for(let y of [.28,.96]){
     pole(x,y,z,.58,.23,0x272d2e,12,1)
     pole(x,y,z,.59,.1,yellow,12,1)
    }
   }
  }
  for(let side of [-1,1])for(let j=-5;j<=5;j++){
   let x=side*46.5,z=j*10
   if(side===1&&z>=-30&&z<=0)continue
   box(x,2.66,z,.62,6.6,9.95,0x4b5258)
   box(x-side*.5,3.08,z,.51,4.8,.29,cream)
   box(x-side*.63,1.32,z,.25,.76,9.89,0x936147)
  }
  box(0,3.22,-56,100,6.52,.45,0x463b33)
  box(-35,3.22,56,30,6.52,.45,0x463b33);box(22.5,3.22,56,55,6.52,.45,0x463b33)
  box(-6.05,.11,.4,7.38,.21,33.4,0xc9b492)
  plane(-6.05,.225,.4,7.34,33.3,0xf8e6c8,mats.pave,4,18)
  plane(-2.49,.236,.4,.25,33.28,yellow)
  for(let z=-13;z<=13;z+=6.45){
   for(let k=0;k<3;k++){
    box(-5.58,.67,z+k*.55,.48,.09,.52,0xb0b7b6,true)
    box(-5.79,.88,z+k*.55,.072,.39,.52,0xabaeab,true)
   }
   for(let d of [-.14,1.25])box(-5.53,.46,z+d,.29,.5,.085,steel)
   if(Math.abs(z)<5)continue
   for(let m=0;m<2;m++){
    let x=-3.11-m*.93
    for(let d of [-1.7,1.7])pole(x,.75,z+d,.043,1.17,steel)
    for(let y of [.67,1.275])box(x,y,z,.052,.065,3.44,0xadb7be)
   }
  }
  // Continue the pedestrian crossing to the public drop-off west of
  // the Forum wall. The bus platform remains on the other side.
  for(let x=-33.54;x<13;x+=1.22)plane(x,.119,-14.2,.62,3.4,0xe0ddcc)
  for(let x of [-20,-12,3.5,8.3,13.1,18])plane(x,.077,0,.153,39,yellow)
  for(let j=-4;j<=4;j++)plane(-1.84,.124,j*3,.14,1.55,yellow)
  for(let x of [-1.85,2.28])plane(x,.13,9,4.12,.14,yellow)
  for(let z of [-10.6,3.1,12.1]){
   pole(-2.95,1.79,z,.056,3.22,steel)
   wall(-2.95,2.68,z,1.01,1.29,.21,WHITE,t.bus)
   wall(-2.95,1.68,z,.61,.73,.21,WHITE,t.board)
  }
  for(let z of [-11.6,9.9]){
   hang(-4.25,4.06,z,5.05,1.27,0,t.pickup)
   hang(3.85,5.56,z,6.22,1.23,0,t.exit)
  }
  for(let j=0;j<11;j++){
   if(j===2)continue
   box(-26,2.34,j*4.3-23,.28,4.74,4.25,j%3?0x52473f:0x52616a)
   box(-25.6,2.2,j*4.3-23,.44,4.44,.19,0xbd976c)
   box(-25.56,4.14,j*4.3-23,.45,.16,4.25,0xebbd73)
  }
  wall(-25.35,3.84,-14.2,7.24,1.4,-PI/2,WHITE,t.forum)
  wall(-26.33,3.84,-14.2,7.24,1.4,PI/2,WHITE,t.forum)
 })
}
export function prepareHub(){
 if(!db.links)return
 const trip=busTrip(db.lines.find(l=>l[0]==='123'&&!l[1]))
 if(!trip?.hub)return
 const [inlet,outlet]=trip.hub,bay=trip.list.find(v=>v.id==='14519').d
 const t={pickup:sign('Bus Stop   巴士站','123    •    Beach Station'),exit:sign('Exit   ↑','Artillery Avenue   /   East','#115841'),forum:sign('The Forum','Resorts World Sentosa   •   B1'),entry:sign('Transport Hub','B1     •     Buses only'),bus:surface(128,192,g=>{
  rect(g,'#263945',0,0,128,192);rect(g,'#004792',3,3,122,64)
  txt(g,'BUS',64,35,34,'white',100,800)
  txt(g,'14519',64,86,20,'#eee8d0',99,700)
  rect(g,'#9fcc43',5,109,118,74);txt(g,'123',64,146,52,'#152832',95,700)
 },2),board:surface(128,128,g=>{
  rect(g,'#fdf2df',0,0,128,128)
  for(let j=0;j<11;j++)rect(g,j%3?'#817863':'#b04431',5,5+11*j,116,4)
 })}
 const mesh=(from,to)=>{
  function sample(d){
   const p=busPose(trip,d)
   return {x:p.x,z:p.z,y:p.elev-.072,h:p.h,d}
  }
  let a=sample(from)
  for(let i=1;i<=Math.ceil((to-from)/3.95);i++){
   const b=sample(Math.min(to,from+3.95*i))
   const pt=(p,x,y)=>[p.x+x*C(p.h),p.y+y,p.z+x*S(p.h)]
   const surface=(l,r,y,v,col,tex=0)=>face(pt(a,l,y),pt(a,r,v),pt(b,r,v),pt(b,l,y),col,tex)
   surface(-5.3,5.3,.055,.055,0x7f7c72,mats.road)
   for(let d of [-1,1])surface(d*3.51,d*3.64,.071,.071,yellow)
   if(i%2===0)surface(1.97,2.11,.079,.079,0xf9f1ce)
   if(a.d<bay-49||a.d>bay+67){
    surface(-5.36,5.36,6.54,6.54,0x534f48)
    for(let d of [-1,1]){
     surface(d*5.23,d*5.23,-.1,6.59,0x948c7f)
     surface(d*5.19,d*5.19,.18,.92,0x564e46)
     surface(d*5.17,d*5.17,1.21,1.49,0xb44c30)
     surface(d*4.61,d*5.18,.14,.14,0xa29987)
     surface(d*2.4,d*2.46,6.33,6.33,steel)
    }
    if(i%3===0)local(a.x,a.y,a.z,a.h,()=>{
     box(0,6.22,0,10.64,.36,.41,0x928774,true)
     for(let x of [-2.46,2.46])plane(x,5.99,0,2.26,.23,0xffedc2,LIT)
     if(i%24===0)hang(0,5.32,0,6.44,1.06,0,a.d<bay?t.entry:t.exit)
    })
   }
   a=b
  }
 }
 concourse=model(()=>{mesh(inlet-17,outlet+18);hall(t)})
 portal=model(()=>{
  for(let d of [inlet,outlet]){
   const p=point(trip.seg,d)
   local(p.x,0,p.z,p.h,()=>{
    box(0,6.67,0,13.65,1.24,8.6,0x69645e,true)
    for(let side of [-1,1])box(side*6.27,3.33,0,1.16,6.67,8.4,0xa4927c)
    const s=d===inlet?1:-1
    wall(0,5.79,4.32*s,7.61,1.54,s>0?0:PI,WHITE,s>0?t.entry:t.exit)
    box(0,2.9,-3.77*s,11.75,6.15,.14,0x24282a)
   })
  }
 })
}
export function drawHub(cam,centre){
 if(!concourse)return false
 const [x,y,z]=cam
 const on=centre?(centre.elev??(centre.y-1.67))<-.13:y<-.1
 if(on&&hubZone(centre?.x??x,centre?.z??z)){draw(concourse);return true}
 if(Math.hypot(x-563,z-10535)<880)draw(portal)
 return false
}
