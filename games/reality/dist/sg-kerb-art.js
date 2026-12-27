import {local,wall,plane,box,pole,PI,WHITE,meshOffsets,adjustGeometry} from './geo.js'
import {surface,LIT} from './render.js'
import {shelters,pioneerStops,diversionWalks} from './sg-kerbs.js'
import {campusBays} from './sg-ntu-bays.js'
import {rect,txt,mats} from './paint.js'
const boards=new Map()
let mallSign,medallion
const metal=0x819198,deep=0x203c41,amber=0xffc338,sand=0xd3c6a9,white=0xe8eae3
export function prepareKerbs(db){
 for(const {id,area} of shelters){
  const [, ,name,street]=db.stops[id],lines=[...db.stopServices.get(id)].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  const label=surface(512,64,g=>{
   rect(g,'#103a38',0,0,512,64);rect(g,'#f6fbf8',6,6,114,52)
   txt(g,id,63,31,35,'#123e36',105,800)
   txt(g,name,316,31,34,'white',366)
  },2)
  const services=surface(512,384,g=>{
   rect(g,'#ecf5ee',0,0,512,384);rect(g,'#153e3d',0,0,512,78)
   txt(g,name,256,37,38,'white',487)
   rect(g,'#1e7971',0,78,512,54)
   txt(g,street.toUpperCase(),157,104,29,'white',286)
   txt(g,id,421,103,38,'#ffde73',156,800)
   const cols=lines.length>8?5:4
   lines.forEach((s,i)=>{
    const w=488/cols,x=12+i%cols*w,y=148+Math.floor(i/cols)*62
    rect(g,'#1f464b',x+3,y,w-6,52);txt(g,s,x+w/2,y+25,36,'#fff',w-14,800)
   })
   const temp=id==='51011'
   rect(g,temp?'#ffd359':'#dce9e0',0,337,512,47)
   txt(g,area||(temp?'TEMPORARY  BUS  STOP':id==='27211'?'NTU   •   NANYANG DRIVE':'FU LU SHOU COMPLEX'),256,360,26,'#1a3532',490)
  },2)
  const exit=id==='22521'?'A':id==='22529'?'B':''
  const approach=pioneerStops.includes(id)||campusBays[id]||diversionWalks.some(w=>w.id===id)?surface(512,256,g=>{
   rect(g,'#f5faf5',0,0,512,256)
   rect(g,'#14473c',4,4,504,248)
   txt(g,street.toUpperCase(),183,47,36,'white',328)
   rect(g,'#f4fffc',359,16,135,58)
   txt(g,id,426,46,37,'#103c35',124,800)
   rect(g,'#489077',15,88,482,4)
   if(exit){
    rect(g,'#038950',19,115,122,107)
    txt(g,'EW28',80,169,46,'white',109)
    txt(g,'Pioneer',249,169,62,'white',194,800)
    rect(g,'#ffcd42',359,115,135,107)
    txt(g,'EXIT',400,170,28,'#132729',68)
    txt(g,exit,461,172,76,'#132729',56,900)
   }else txt(g,name,256,170,93,'white',468,800)
  },2):0
  boards.set(id,{label,services,approach})
 }
 mallSign=surface(1024,128,g=>{
  const grad=g.createLinearGradient(0,0,0,128)
  for(const [y,r]of [[0,'#f8f0d1'],[.4,'#d0b282'],[.56,'#eee1c6'],[1,'#9b835c']])grad.addColorStop(y,r)
  rect(g,grad,0,0,1024,128)
  for(let i=0;i<1024;i+=128)rect(g,'#5a361e33',i,0,2,128)
  for(let i of [3,0]){
   txt(g,'福  禄  寿  大  厦',512+i,38+i,69,i?'#66380d':'#ffe499',842,800)
   txt(g,'F U   L U   S H O U    C O M P L E X',512+i,99+i,38,i?'#532400':'#fff1b0',960,800)
  }
 },2)
 medallion=surface(128,128,g=>{
  rect(g,'#82653c',0,0,128,128)
  for(const [r,col]of [[61,'#efc36d'],[55,'#976130'],[51,'#e6b565']]){
   g.fillStyle=col;g.beginPath();g.arc(64,64,r,0,PI*2);g.fill()
  }
  rect(g,'#f6cd7e',44,44,40,40);rect(g,'#654b31',48,48,32,32)
  for(const [c,x,y]of [['福',64,25],['禄',25,64],['寿',103,64],['吉',64,102]])txt(g,c,x,y,27,'#934f1e')
 })
}
export function shelter(k){
 const access=diversionWalks.find(w=>w.id===k.id)
 if(access)for(let i=2;i<access.path.length;i++){
  const [x,z]=access.path[i-1],[u,v]=access.path[i],length=Math.hypot(u-x,v-z)
  local((x+u)/2,0,(z+v)/2,Math.atan2(v-z,u-x),()=>{
   plane(0,.093,0,length+.86,3.16,0xddd6c2,mats.pave,length*.38,1.22)
   for(const side of [-1,1])plane(0,.095,side*1.48,length,.096,0x8f8e81)
   plane(0,.099,0,length+.055,.265,amber)
   for(const u of [-.07,0,.07])plane(0,.1,u,length,.025,0xd6a337)
  })
 }
 const temp=k.id==='51011',basement=k.level< -4
 const roof=basement?0x405963:temp?0x175f6d:k.id==='27211'?0x707779:0x2e655e
 const {services,label,approach}=boards.get(k.id)
 const before=k.grade&&meshOffsets()
 local(k.x,k.level,k.z,k.h,()=>{
  if(k.level<0){
   // The recess replaces a section of retaining wall. Close the rear,
   // both end cheeks and the wedge between the forecourt and the lane.
   const top=basement?4.7:.58-k.level
   box(0,(top-.24)/2,-2.48,13.78,top+.24,.24,0x9ea9a7)
   for(const d of [-1,1])box(d*6.76,(top-.24)/2,.015,.2,top+.24,5.02,0xb0bcb9)
   box(0,-.032,.45,13.58,.147,5.91,0x595c58)
   if(basement){
    box(0,4.69,.2,13.76,.2,5.75,0x3a4a50,true)
    for(let j=-6;j<=6;j+=.6)box(j,2.02,-2.325,.025,3.98,.075,0x717c80)
    box(0,2.86,-2.28,13.55,.4,.082,0x106f72)
   }
   for(let i of [-4,0,4])plane(i,2.95,.19,2.54,.145,0xfff4dc,LIT)
  }
  box(0,.095,0,13.4,.108,4.98,0xbdbcb2)
  if(campusBays[k.id]){
   // Close the thin wedge between the bus bay and the through lane.
   // The dashed perimeter extends beyond each end of the 13.4 m kerb.
   plane(0,.036,4.59,22.1,4.16,0xbabec2,mats.road,3.1,1.04)
   // The kerb joins the lane even where the OSM road is only 6 m wide.
   // Cover the gap under the front and centre door with a shallow gutter.
   plane(0,.039,2.81,13.56,1.16,0x555d61)
   box(0,.091,2.48,13.43,.126,.16,0xd0d1c9)
   for(const u of [-5.28,2.72]){
    plane(u,.064,2.717,.82,.275,0x2c353b)
    for(let i=-4;i<=4;i++)plane(u+i*.085,.067,2.717,.035,.267,0x838782)
   }
  }
  for(let i=-6;i<=6;i++)plane(i,.151,0,.015,4.86,0x848988)
  for(const v of [-1.55,-.25,1.05])plane(0,.152,v,13.2,.012,0x838785)
  plane(0,.153,1.96,13.4,.29,0xe7ae37)
  for(let i=-26;i<=26;i++)plane(i*.25,.154,2,.092,.12,amber)
  for(const x of [-6,-1.23,1.23,6]){
   box(x,1.58,-.93,.13,2.94,.16,metal);box(x,.32,-.93,.21,.42,.22,deep)
   box(x,2.97,.22,.14,.092,3.42,metal)
  }
  for(let side of [-1,1]){
   const u=side*3.61
   if(k.id==='27211'){
    box(u,.884,-.861,4.18,.53,.097,0x334752)
    for(let j=-2;j<=2;j++)box(u+j*.81,.94,-.796,.73,.47,.087,0x465961)
   }
   box(u,1.2,-1.04,4.76,.08,.09,metal)
   box(u,2.24,-1.04,4.76,.06,.09,metal)
   box(u,.46,-1.04,4.76,.095,.09,metal)
   for(let x=0;x<3;x++)box(side*(2+x*.91),.41,-.77,.086,.55,.32,deep)
   for(let i=0;i<4;i++)box(side*2.92,.65,-.91+i*.13,2.91,.073,.11,metal)
   box(side*2.92,.986,-.97,2.91,.21,.07,deep)
   plane(u,.155,-.7,4.46,.96,0x818880)
  }
  box(0,3.12,.14,12.54,.17,3.64,roof,true)
  if(approach){
   // The fascia facing the approaching bus must be at the upstream
   // end of the shelter and outside the open front and centre doors.
   box(-6.27,3.19,.17,.14,1.74,3.56,deep,true)
   wall(-6.35,3.19,.17,3.51,1.707,PI/2,WHITE,approach)
   wall(-6.19,3.19,.17,3.51,1.707,-PI/2,WHITE,approach)
   plane(0,2.506,1.87,5.68,.1,0xf6f2d9,LIT)
  }
  box(0,3.23,.16,12.47,.078,3.48,metal)
  for(let i=-6;i<=6;i++)box(i,3.29,.16,.039,.07,3.53,0x9fadb2)
  for(let i of [-4,0,4])box(i,2.99,.09,2.15,.052,.16,0xfff9d9,true)
  box(0,2.929,1.91,6.32,.845,.17,deep,true)
  wall(0,2.929,2.002,6.26,.799,0,WHITE,label)
  for(let u of [-2.65,2.65]){
   box(u,1.774,-.914,1.492,1.164,.098,deep)
   wall(u,1.774,-.857,1.456,1.092,0,WHITE,services)
   wall(u,1.774,-.972,1.456,1.092,PI,WHITE,services)
  }
  // A wider post extending into this double-sided case would hide both footers.
  const signY=2.18,signHeight=.948,base=.14,top=signY-signHeight/2
  pole(5.64,(base+top)/2,1.06,.066,top-base,metal,10,1)
  box(5.64,signY,1.06,.102,signHeight,1.248,deep)
  for(const side of [-1,1])wall(5.64+side*.055,signY,1.06,1.21,.91,-side*PI/2,WHITE,services)
  const length=k.grade?6:10
  for(let i=-length;i<=length;i+=2)plane(i,.087,2.92,1.13,.145,amber)
  for(const i of [-length-.5,length+.5])plane(i,.09,4.28,.15,2.94,amber)
  for(const u of [4.2,5.65,-.96,.95])plane(u,.155,1.01,.08,1.52,0xf5f4e6)
  if(temp)for(const side of [-1,1])for(let i=0;i<3;i++){
   const u=side*(7.58+i*1.94)
   box(u,.3,-.93,1.85,.48,.58,i%2?white:0xcf4933)
   box(u,.67,-.93,1.85,.38,.31,i%2?white:0xcf4933)
   box(u,.641,-.765,1.76,.088,.04,0xffe9cd)
  }
 })
 if(before)adjustGeometry(batch=>{
  const u=Math.cos(k.h)*k.grade,v=Math.sin(k.h)*k.grade
  for(const [id,a] of batch)for(let i=before.get(id)||0;i<a.length;i+=8){
   a[i+1]+=(a[i]-k.x)*u+(a[i+2]-k.z)*v
  }
 })
}
export function fuLuShou(tree){
 // Keep the open plaza beside the main doors. Its western edge meets
 // the new north-side access path from the temporary stop.
 const a=3833.85,b=5321.25,dx=3886.936-a,dz=5321.665-b,angle=Math.atan2(dz,dx),len=Math.hypot(dx,dz)
 local(a,0,b,angle,()=>{
  plane(len*.5,.07,0,len+1.1,14.4,0xbeb5a8,mats.pave,17,5)
  for(const side of [-1,1]){
   plane(len*.51,.075,side*3.42,len-.4,.24,0xa79780)
   plane(len*.49,.08,side*1.95,len*.94,.191,0xd8b767)
   for(let i=side<0?13.2:7;i<46;i+=6.2){
    box(i,.22,side*5.12,4.62,.48,1.92,0xada18e)
    box(i,.5,side*5.12,4.4,.23,1.77,0x416344)
    box(i,.57,side*5.15,4.16,.22,1.48,0x62844e)
    for(let j=0;j<4;j++)box(i,.514,side*(3.66+.12*j),3.12,.12,.109,0x895e3e)
    for(let u of [i-1,i+1])box(u,.253,side*3.8,.086,.474,.263,0x303e3b)
   }
  }
 })
 for(const side of [-1,1])for(let i=side<0?13.2:7;i<46;i+=6.2)tree(a+i,b+side*5.12+i*dz/dx,6.3+i%3,7*Math.floor(i))

 // Road-facing edge of the existing footprint. Elevation and details estimated
 // from the complex's street photos. No interior entrance or tenant claims.
 local(3833.85,0,5321.25,Math.atan2(31.1,19.7),()=>{
  plane(0,.086,-4.4,36.9,9.1,0xe1d6c0,mats.pave,14,4)
  plane(0,.091,-2.18,35.1,4.08,0x988874,mats.pave,13,2)
  for(let u of [-16,-12,-8,-4,4,8,12,16])pole(u,.535,-6,.109,1.04,0x665c48,9,.94)
  box(0,9.31,-.14,36.69,18.62,.34,sand)
  box(0,2.04,-.37,32.62,4.02,.28,0x294247)
  for(let i=-8;i<=8;i++){
   box(i*1.92,2,-.54,.084,3.94,.13,0x987d4e)
   for(let j=0;j<3;j++){
    box(i*1.92,9.2+j*3.12,-.352,1.71,1.88,.135,0x56625e)
    box(i*1.92,8.2+j*3.12,-.416,1.9,.16,.31,0xf4e3c0)
    box(i*1.92,9.2+j*3.12,-.47,.061,1.87,.16,0xc4ac89)
   }
  }
  for(let u of [-16,-10.7,-5.55,5.55,10.7,16]){
   box(u,2.05,-2.78,.68,4.04,.69,sand)
   box(u,.45,-2.78,.81,.88,.82,0x746049)
   for(let h of [1.21,3.39])box(u,h,-2.78,.76,.082,.8,0xb98f50)
   box(u,11.6,-.58,.86,13.97,.66,0xd1bda1)
   wall(u,6.12,-.935,1.48,1.48,PI,WHITE,medallion)
  }
  box(0,4.25,-2.26,35.13,.53,4.3,0xb69361,true)
  box(0,4.4,-4.324,35.14,.18,.29,0xffe6a7)
  wall(0,6.21,-1.01,19.66,2.62,PI,WHITE,mallSign)
  for(let u of [-8,-4,4,8]){
   pole(u,3.78,-3.47,.036,.58,deep)
   for(let j=-2;j<=2;j++)pole(u,3.22+j*.145,-3.47,.46-.04*j*j,.16,0xb51e17,12,1)
   pole(u,3.58,-3.47,.23,.1,0xeaa73c,10);pole(u,2.77,-3.47,.08,.38,0xd39736)
  }
  for(let j=-1;j<=1;j++)box(j*2.6,2.1,-.641,.108,4.12,.16,0xf5d891)
  for(let j of [-1,1])box(j*.17,1.36,-.74,.06,.75,.15,0xe2bc67)
  for(let j=0;j<4;j++)box(0,16.92+j*.392,-.58,36.49,.195,.64,0xdfc89d)
 })
}
