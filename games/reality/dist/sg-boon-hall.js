import {local,box,pole,wall,plane,WHITE,PI} from './geo.js'
import {surface,LIT} from './render.js'
import {rect,txt} from './paint.js'
import {origin,gates,eastV,gateX,exits,paths,uv} from './sg-boon.js'
const cream=0xe4e1d9,teal=0x16565b,al=0xa7b5b5,yellow=0xf5c433,navy=0x163843
const paint=[0xd7484c,0xf5c639,0x81579f],color=['#d7484c','#f5c639','#81579f']
let east,closed,shop,guide,toEast,find,exitE,westArrow,works,tiles,stone,parts,exit,back,nt,link,door,west,alight,entry,glass,ward
const board=(a,b,tag='',bg='#132d37')=>surface(512,96,g=>{
 rect(g,bg,0,0,512,96);rect(g,'#79bfc0',0,92,512,4)
 if(tag){rect(g,'#f2c638',7,8,74,75);txt(g,tag,44,44,43,'#192731',67,900)}
 const x=tag?294:256,w=tag?400:475
 txt(g,a,x,31,37,'#fff',w)
 txt(g,b,x,71,25,'#c5d8d9',w)
},2)
export function prepareBL(){
 tiles=surface(128,128,g=>{
  rect(g,'#adafa9',0,0,128,128)
  for(let i=0;i<4;i++){
   const x=i%2*64,y=i>>1
   rect(g,['#e7e4d9','#dcded6','#d5d5ce','#e5e3da'][i],x+1,y*64+1,63,63)
  }
 })
 stone=surface(128,128,g=>{
  rect(g,'#55595a',0,0,128,128)
  for(let i=0;i<1024;i++)rect(g,i%2?'#606264':'#4e5456',(i*53)%128,(i*97+i*i)%128,1.2,.9)
 })
 glass=surface(128,128,g=>{
  const f=g.createLinearGradient(0,0,80,130)
  for(let [v,h] of [[0,'#345354'],[.4,'#587376'],[.45,'#769091'],[.49,'#61818a'],[.9,'#344d58'],[1,'#304447']])f.addColorStop(v,h)
  rect(g,f,0,0,128,128);rect(g,'#b8c7c7',0,0,3,128);rect(g,'#e4bf45',0,83,128,3);rect(g,'#abc2c0',0,120,128,7)
 })
 const heads=['Tengah  •  Tuas  •  NTU','Tuas  •  Jurong West','Nanyang Drive  •  NTU','Nanyang Crescent  •  NTU','Woodlands  •  Jurong East','Choa Chu Kang  •  Bukit Panjang']
 parts=gates.slice(0,6).map((lines,i)=>surface(512,128,g=>{
  rect(g,'#112e3a',0,0,512,128);rect(g,color[i>>1],0,0,109,128)
  txt(g,'B'+(i+1),54,60,72,i>>1===1?'#332d16':'#fff',96,900)
  txt(g,lines.join('  '),310,40,48,'#ffffff',375,800)
  rect(g,'#6e9399',126,74,364,2);txt(g,heads[i],310,97,23,'#c6dbd9',373)
 },2))
 exit=board('EXIT   →','Jurong West Central 3','↱')
 back=board('Jurong Point  •  MRT','EW27   Boon Lay    ↑','↑','#16523d')
 entry=board('Boon Lay Bus Interchange','文礼巴士转换站    •    B1 – B15    ↑','↑')
 link=board('B1 – B4    ←     →    B5 – B6','179   Nanyang Dr    /    199   Nanyang Cres')
 nt=board('←    B3   179      B4   199','Nanyang Technological University','←')
 door=board('BOARDING','Please queue here')
 alight=board('Alighting Only','Jurong Point    •    MRT    →')
 west=board('←    B1 – B2      B5 – B6    →','B3    179    •    B4    199')
 const head=['Toa Payoh','Jalan Ahmad Ibrahim','Bukit Merah  /  Jurong East','Kampong Bahru','Eunos  /  Clementi Rd','Jalan Samulun  /  Tg Kling','Bedok','Kampong Bahru','Boon Lay Drive']
 east=head.map((dest,j)=>surface(512,128,g=>{
  const tone=j<6?'#459255':'#e78220'
  rect(g,'#111c27',0,0,512,128);rect(g,tone,0,0,121,128);rect(g,'#fff',129,77,371,2)
  txt(g,'B'+(j+7),61,62,61,'#fff',111,900)
  txt(g,gates[j+6].join('    '),316,37,56,'white',358,800)
  txt(g,dest,316,100,26,'#def1e9',352)
 },2))
 closed=board('UPGRADING WORKS','B16   •   B17     /     Please use B7 – B15','!','#613421')
 works=board('A1  •  UPGRADING','Alighting   A2 – A5','!','#613421')
 toEast=board('B7 – B15     →','157     194     198     174e     154     249     30     174     246','→','#265543')
 guide=board('B7 – B12      •      B13 – B15','Durian Zone      /      Orange Zone','↑','#1c4a38')
 find=board('Passenger Service','Information    /    Enquiries','i','#175488')
 shop=board('Buzz','Convenience Store','','#b72a25')
 exitE=board('Boon Lay  •  EW27','Jurong Point    /    Bus Interchange','E','#086847')
 westArrow=board('←  B1 – B6      B7 – B15  →','179  •  199    NTU  ←     /     East Concourse  →')
 ward=color.map((h,i)=>surface(128,128,g=>{
  rect(g,'#e1dfd7',0,0,128,128)
  g.fillStyle=h;g.beginPath();g.arc(64,70,48,0,2*Math.PI);g.fill()
  g.fillStyle='#427953'
  for(let j=-1;j<=1;j++){g.beginPath();g.ellipse(64+9*j,24,7,18,j*.82,0,Math.PI*2);g.fill()}
  txt(g,['B1–2','B3–4','B5–6'][i],64,74,35,i===1?'#32332b':'white',82)
 }))
}
// These perimeter segments are replaced by actual doors and corridors.
export function replaceBLWall(x,z){
 const [u,v]=uv(x,z)
 return (u>79&&u<87&&v>=-61&&v<25)||(u<45&&u> -85&&v>3&&v<8)||(u>48&&u<53&&v<5&&v> -85)||
  (v>=54&&v<78&&u> -65&&u<52)
}
function suspended(x,z,t,w=6.2,y=3.22,a=0){
 const d=w*(parts.includes(t)?.25:.1875)
 for(const k of [-1,1])box(x+k*w*.38*Math.cos(a),y/2+2.17,z+k*w*.38*Math.sin(a),.045,4.34-y,.045,navy)
 box(x,y,z,a?.1:w,d,a?w:.1,navy)
 wall(x+.074*Math.sin(-a),y,z+.074*Math.cos(a),w,d,a,WHITE,t)
 wall(x-.074*Math.sin(-a),y,z-.074*Math.cos(a),w,d,a+PI,WHITE,back)
}
function roof(x,z,w,d){
 box(x,4.47,z,w,.21,d,0xc7c8bf,true)
 for(let a=x-w/2+1.6;a<x+w/2;a+=3.2){
  plane(a,4.351,z,.05,d,al)
  for(let p=z-d/2+2.1;p<z+d/2;p+=5.4){
   box(a,4.32,p,.4,.075,2.8,0xa9b1ad,true)
   plane(a,4.269,p,.33,2.7,0xfff8e6,LIT)
  }
 }
}
function route(x,z,w,d,col=yellow){
 plane(x,.123,z,w,d,col)
 for(let a of [-1,1])plane(x+(w<d?.084*a:0),.125,z+(w>d?.084*a:0),w<d?.027:w,w>d?.027:d,0xffe39b)
}
function side(x,z,w,a=0){
 wall(x,2.26,z,w,4.36,a,WHITE,glass,1,Math.round(w/1.66),1)
 wall(x,3.95,z+.025,w,.7,a,teal)
}
function gate(i){
 const x=gateX(i),col=paint[i>>1]
 side(x+5.5,2.1,8.25)
 if(i)side(x-5.5,2.1,8.25)
 else{
  side(-79.17,3.51,11.65);side(-73.445,2.8,1.42,PI/2)
  box(-79.19,3.5,3.51,11.58,1.41,.43,teal,true)
 }
 for(const a of [-1,1]){
  const u=x+1.34*a
  box(u,1.75,2.09,.135,3.51,.21,al)
  box(u,1.18,2.21,.17,.28,.1,col)
  for(let z=3.36;z<9.5;z+=1.46){
   pole(u,.546,z,.042,1.06,al,7,1)
   box(u,.13,z,.19,.08,.19,navy)
  }
  for(let y of [.47,1.07])box(u,y,6.25,.074,.074,5.88,al)
  plane(x+a*1.52,.12,6.25,.08,6.66,col)
 }
 if(i)box(x,3.5,2.1,19.6,1.41,.43,teal,true)
 else box(-67.84,3.5,2.1,11.32,1.41,.43,teal,true)
 box(x,2.76,2.17,3.2,.23,.64,al,true)
 plane(x,2.62,2.29,2.53,.21,WHITE,LIT)
 wall(x,3.51,2.33,4.62,1.16,0,WHITE,parts[i])
 wall(x,3.6,1.85,4.61,1.15,PI,WHITE,parts[i])
 wall(x-2.77,1.62,i?2.23:3.64,2.4,.45,0,WHITE,door)
 suspended(x,9.8,parts[i],5.1,3.21)

 plane(x,.13,10.95,1.45,1.45,WHITE,ward[i>>1])
 route(x,6.32,.35,7.52,col)
 box(x+6,2.23,7,.77,4.27,.77,cream)
 box(x+6,.84,7,.81,1.49,.81,col)
 for(let w of [-1,1])wall(x+6+w*.399,2.5,7,1.56,.39,-w*PI/2,WHITE,parts[i])
 for(let j=0;j<5;j++){
  const u=x+4.29+j*.73
  box(u,.56,4.3,.69,.102,.57,0x748685)
  box(u,.79,4.03,.69,.53,.085,0x98a6a2)
  box(u,.33,4.32,.066,.49,.32,navy)
 }
}
export function boonHall(){
 local(origin[0],0,origin[1],origin[2],()=>{
  plane(2.5,.109,93,6.45,36,WHITE,tiles,3,16)
  route(2.5,93,.35,34.5)
  plane(-21,.065,-.13,136,9.48,WHITE,stone,46,4)
  plane(46.47,.066,-42,9,81,WHITE,stone,3,27)
  plane(-15.24,.075,1.52,116.48,.135,yellow)
  plane(-79.24,.075,3.16,11.51,.135,yellow)
  plane(-73.46,.076,2.34,.135,1.73,yellow)
  plane(-21,.076,-3.6,125,.1,WHITE)
  plane(48,.076,-38,.13,75,yellow)
  plane(-6.24,.102,12.1,134.48,20.6,WHITE,tiles,67,10)
  plane(-79.24,.102,12.84,11.52,19.12,WHITE,tiles,6,10)
  // Match the canopy setback to the dogleg at the west end of the hall.
  roof(-79.24,12.84,11.52,19.12)
  roof(-6.24,12.08,134.48,20)
  route(-15,13.1,132,.36)
  side(-74.28,22,21.4);side(-41,22,31.6);side(-9.75,22,17.9);side(24.66,22,37.67);side(59.95,22,20.1)
  side(-85,12.76,18.5,PI/2);side(61,-68.4,19.2,PI/2)
  for(let i=0;i<6;i++)gate(i)
  for(let i=0;i<3;i++)plane(-63+i*39.2,.135,13.1,1.9,1.9,WHITE,ward[i])
  suspended(2.5,18,nt,6.2);suspended(-22,18,west,6.2);suspended(-60,18,link)
  wall(-88,5.25,-1,5.4,1.02,-PI/2,WHITE,exit)
  wall(-91.6,3.45,-4,5.6,1.05,-PI/2,WHITE,exit)
  plane(54.4,.101,-38,12.5,81,WHITE,tiles,6,40);roof(54.55,-38,12.8,80)
  route(54.2,-32.5,.35,91)
  for(let v of exits){
   wall(48.4,3.47,v,5.9,1.11,PI/2,WHITE,alight)
   wall(48.5,3.47,v,5.9,1.11,-PI/2,WHITE,back)
   for(let j of [-1,1]){
    side(48.4,v+j*4.18,5.6,-PI/2)
    box(48.35,1.68,v+j*1.34,.17,3.35,.14,al)
   }
   route(51,v,6,.31)
  }
  for(let u of [...paths,46.7]){
   plane(u,.104,42.2,6.4,40.8,WHITE,tiles,3,20)
   roof(u,42.2,6.42,40.7)
   for(let j of [-1,1]){
    side(u+j*3.17,42.2,40.6,-j*PI/2)
    for(let v=22.25;v<62;v+=5)box(u+3.02*j,2.29,v,.31,4.5,.42,cream)
   }
   route(u,38.55,.36,50.9)
   suspended(u,54.2,entry,5.2);suspended(u,32.5,u===2.5?nt:u===46.7?westArrow:link,5.28)
  }
  plane(-6,.105,67.8,116,10.7,WHITE,tiles,58,5)
  roof(-6,67.8,116,10.7)
  route(-7.15,64,106.6,.36)
  side(-41,62.5,31.6);side(-9.75,62.5,17.9);side(24.66,62.5,37.67)
  for(let u of [2.5,46.7]){
   plane(u,.107,75.1,6.42,5.8,WHITE,tiles,3,3)
   route(u,71,.36,14.46)
   suspended(u,69.1,entry,5.34,3.48)
  }
  suspended(35,65.7,nt,5.2,3.22,-PI/2)
  eastConcourse()
 })
}
// East concourse. Eleven nose-in bays and the separate two-way throat.
// Keep the turning space clear of the indoor queues and canopy supports.
function eastConcourse(){
 const green=0x438656,orange=0xea8321
 const light=0xdee8e7,steel=0x637984
 plane(65.3,.102,-18.35,9.75,80.55,WHITE,tiles,5,40)
 roof(65.14,-18.3,9.42,80.6)
 route(58,13.1,.36,19.6,green)
 route(58,-22.34,.36,51.4,green)
 route(47,13.1,19.82,.36)
 route(46.7,38.7,.36,51.5)
 suspended(46.7,18.3,westArrow,6.8)
 suspended(46.7,67.25,exitE,5.75,3.29)
 suspended(35,13.1,toEast,6.2,3.28,PI/2)
 suspended(57.8,10.88,guide,6.5)
 suspended(57.8,-15.1,guide,6.5)
 suspended(57.8,-36.4,guide,6.5)
 plane(85.23,.063,-18.1,29.53,84.7,WHITE,stone,11,28)
 plane(91.85,.062,-72.8,8.48,23.98,WHITE,stone,3,8)
 for(let v=-79;v<17;v+=4.7)plane(92.04,.081,v,.11,2.37,whiteLane)
 for(let v of [-74,-58,-39,-20,1,14])for(const i of [-1,1]){
  const x=i<0?89.89:94.37
  plane(x,.086,v,.124,1.82,whiteLane)
  for(let j of [-1,1])plane(x+.238*j,.087,v+i*.653,.102,.757,whiteLane,0,1,1,i*j*.673)
 }
 // Silver ceiling baffles, fluorescent strips and dark wayfinding boxes.
 for(let v=-56;v<=11;v+=3.1){
  box(60.3,4.04,v,18.5,.13,.1,steel,true)
  for(let x of [56.18,59.65,63.26,67.09])plane(x,4.15,v+1.52,.122,2.31,WHITE,LIT)
 }
 for(let i=6;i<=16;i++){
  const y=eastV(i),v=y+2.72,clr=i<12?green:orange
  plane(76.76,.081,y,12.83,.1,0xffbd44)
  plane(76.82,.086,y+1.48,12.77,.14,0xeb9b21)
  plane(70.98,.084,y,.12,2.88,0xeb9b21)
  plane(70.13,.114,y,.24,6.2,0xf4ba26)
  // Recessed glass fronts beside the passenger gates.
  side(69.96,y-.37,3.75,PI/2)
  box(69.9,3.89,v,.34,1.05,2.56,teal,true)
  for(let sign of [-1,1]){
   box(69.93,1.76,v+1.195*sign,.154,3.48,.148,al)
   box(69.93,1.13,v+1.195*sign,.185,.42,.177,clr)
  }
  if(i>=15)continue
  const tex=east[i-6]
  plane(65.67,.13,v,8.73,.32,clr)
  for(let side of [-1,1]){
   const z=v+side*1.29
   for(let a=0;a<6;a++)pole(62.74+a*1.36,.605,z,.043,1.07,al,8,1)
   for(let b of [.484,1.085])box(66.12,b,z,6.85,.067,.067,al)
  }
  const u=64.6
  for(let j=0;j<3;j++){
   const x=u+j*.86
   box(x,.553,y-.42,.79,.083,.55,steel)
   box(x,.797,y-.71,.79,.53,.066,al)
   box(x,.305,y-.42,.122,.42,.31,navy)
  }
  box(67.75,2.26,y-.71,.69,4.39,.65,0xbbc4c3)
  box(67.75,.77,y-.71,.73,1.33,.69,clr)
  for(let k of [-1,1]){
   box(69.81,3.23,y,.46,1.01,3.79,0x18232c)
   wall(69.81+k*.241,3.23,y,3.66,.934,-k*PI/2,WHITE,tex)
   wall(67.75+k*.368,2.43,y-.71,.61,.154,-k*PI/2,WHITE,tex)
  }
  // Two-sided signs perpendicular to the direction of pedestrian flow.
  for(let k of [-1,1])box(61.56+k*1.51,3.74,v,.035,1.01,.043,al)
  box(61.56,3.13,v,4.1,1.13,.19,navy,true)
  for(let k of [-1,1])wall(61.56,3.13,v+.101*k,3.99,1.017,k>0?0:PI,WHITE,tex)
  box(66.49,3.13,v,.224,.785,2.84,navy,true)
  wall(66.369,3.13,v,2.81,.714,PI/2,WHITE,tex)
  wall(66.61,3.13,v,2.81,.714,-PI/2,WHITE,tex)
  for(let k=0;k<6;k++)plane(68.96+k*.203,.148,v,.102,1.78,0xf1bd40)
  // Covered island between neighbouring coach noses, with buffer bollards.
  box(74.46,.124,v+.22,8.2,.14,2.48,0xcacbc3)
  plane(74.4,.2,v-.82,8,.11,yellow)
  for(let end of [70.77,78.2]){
   pole(end,.645,v+.6,.083,1.03,0x242c2c,8,1)
   for(let a of [.516,.913])pole(end,a,v+.6,.086,.164,yellow,8,1)
  }
 }
 // Set the A1 hoarding behind the widening at the entry. Otherwise
 // the road cut removes its front face and exposes a mirrored sign.
 for(const [x,z]of [[62.67,-52.33],[48.89,-69]]){
  box(x,1.95,z,.19,3.89,12.54,0xd0dbda)
  for(let i=-6;i<=6;i++)box(x,1.97,z+i,.24,3.91,.04,0xa2b3b4)
  for(let y of [.83,1.22])box(x,y,z,.25,.17,12.39,0xef773b)
  for(let k of [-1,1])wall(x+.14*k,2.42,z,5.86,1.12,-k*PI/2,WHITE,x<50?works:closed)
 }
 side(67,-58.6,7.4);side(55,-77.7,12.5)
 // A staffed service window and the convenience shop by the east link.
 box(62.25,2.11,17.54,1.97,4.21,5.98,0x9daaa9)
 for(let j=0;j<6;j++){
  const z=15.22+.902*j
  box(61.21,1.7,z,.18,2.72,.865,0x35545a)
  for(let a of [.91,1.3,1.72,2.09])box(61.101,a,z,.047,.062,.82,0x95a896)
 }
 wall(61.073,3.53,17.57,5.92,1.12,PI/2,WHITE,shop)
 box(65.45,1.98,21.4,5.18,3.96,.86,0x275367)
 box(65.45,1.05,20.79,5.24,.17,.62,0xcbd7d5)
 wall(65.45,3.17,20.93,5.03,.934,PI,WHITE,find)
 for(let z of [-78,-64])for(let x of [87.96,96.13]){
  for(let i=0;i<6;i++)box(x,.273+i*.27,z,.18,.27,.28,i%2?0x283336:yellow)
 }
 wall(92,4.85,-82.08,6.12,1.155,0,WHITE,exit)
}
const whiteLane=0xe8e9da
