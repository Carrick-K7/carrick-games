// © OpenStreetMap contributors, ODbL. Locations in the SG metre grid, taken
// from dist/sg/blocks and the transit stop inventory. Exterior proportions,
// colours, landscaping and fittings are interpretations of campus photography.
// https://nus.edu.sg/research/    https://www.nus.edu.sg/nuslibraries/spaces/our-libraries/central-library
// https://www.nus.edu.sg/museum/visit    https://bschool.nus.edu.sg/locate-us/
// https://www.ntu.edu.sg/business/news-events/news/story-detail/welcome-to-gaia
// https://www.ntu.edu.sg/chc/contact-us    https://www.ntu.edu.sg/about-us/visiting-ntu
// https://www.ntu.edu.sg/life-at-ntu/leisure-and-dining
import {PI,T,S,C,WHITE,box,local,pole,face,plane,wall,blob} from './geo.js'
import {surface,LIT,materials} from './render.js'
import {db,cell,nearRoad,inBlock} from './sg-net.js'

// Match the *centroids* only, including the overlap at the library. Keep
// unrelated neighbouring buildings and all the existing street geometry.
export const universityMasks=[
 [103.77784976,1.29698960,1],[103.77744901,1.29724920,1], // University Hall
 [103.77313169,1.29673130,1],[103.77291005,1.29629383,1], // Library
 [103.68333913,1.34199760,1], // Gaia
 [103.68400225,1.34380339,1], // Chinese Heritage Centre
 [103.68935282,1.34913181,1], // The Wave
 // Small roof outlines at bus stops would otherwise produce closed blocks.
 [103.77035830,1.29618223,1],[103.67855153,1.34614515,1],
 [103.67925645,1.34210943,1],[103.68365756,1.34115532,1]
]
const tex={},navy='#052c61',orange='#ed7622',cream=0xf0e9d9,steel=0xb3b8b6
function fill(g,c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h)}
function type(g,text,x,y,size,width,color='#fff',weight=700){
 g.font=weight+' '+size+'px Arial, "Microsoft YaHei", sans-serif'
 g.textBaseline='middle';g.textAlign='center';g.fillStyle=color;g.fillText(text,x,y,width)
}
function plaque(title,bg,color,sub='',lit=0){
 return surface(512,64,g=>{
  fill(g,bg,0,0,512,64);type(g,title,256,sub?20:33,sub?38:48,490,color)
  if(sub)type(g,sub,256,51,19,480,color,500)
 },lit)
}
function glazing(timber,night){
 return surface(256,128,g=>{
  const sky=g.createLinearGradient(0,0,36,128)
  sky.addColorStop(0,night?'#233241':'#395363')
  sky.addColorStop(.36,night?'#263540':'#708d9e')
  sky.addColorStop(.68,night?'#34434f':'#86a1a9')
  sky.addColorStop(1,night?'#203044':'#37555e')
  fill(g,sky,0,0,256,128)
  for(let i=0;i<6;i++){
   const x=i*43
   if(night&&i%3!==0)fill(g,i===2?'#fcd488':'#dfbe85',x,3,42,104)
   fill(g,night?'#594e3b66':i%3?'#20323441':'#cff3fd30',x,0,42,110)
   if(i%3===2)for(let j=1;j<14;j++)fill(g,'#e5e8d67a',x,j*4,42,2)
   fill(g,'#192d3e',x,0,2,128)
   fill(g,'#abbbb7',x+2,0,1,128)
   if(timber){fill(g,'#705340',x+4,0,6,128);fill(g,'#cd935f',x+5,0,3,128)}
  }
  fill(g,'#283640',0,85,256,3);fill(g,'#1f323b',0,0,256,8)
  fill(g,timber?'#a06946':'#c7c6bb',0,110,256,18)
  fill(g,timber?'#daaf80':'#f7f4e9',0,110,256,4)
 },night?2:8)
}
function lettering(nus){
 return surface(128,128,g=>{
  fill(g,'#eef1eb',0,0,128,128);fill(g,navy,0,0,128,29)
  type(g,nus?'NUS':'NTU',64,16,23,110)
  fill(g,nus?orange:'#c82539',0,28,128,5)
  type(g,nus?'95':'179',64,81,64,116,navy)
 },2)
}
function entrance(letter){
 return surface(256,512,g=>{
  fill(g,orange,0,0,256,512);fill(g,navy,12,92,244,383)
  type(g,'NUS',133,150,95,205)
  type(g,'National University',133,214,23,217,'#fff',500)
  type(g,'of Singapore',133,241,23,217,'#fff',500)
  fill(g,'#ffffffba',35,285,196,2)
  type(g,'Entrance '+letter,133,345,38,213)
  type(g,'KENT RIDGE',133,408,22,215,'#fff',500)
  type(g,'CRESCENT',133,438,22,215,'#fff',500)
 },2)
}
export function prepareUniversity(){
 for(const [name,wood] of [['glass',false],['timber',true]]){
  tex[name]=glazing(wood,false);materials[tex[name]].night=glazing(wood,true)
 }
 for(const id of Object.keys(bays)){
  const stop=db.stops[id]
  if(!stop)continue
  tex[id]=plaque(id+'   '+stop[2],'#1f4845','#fff','',2)
  const numbers=[...db.stopServices.get(id)||[]].sort((a,b)=>parseInt(a)-parseInt(b))
  tex['routes'+id]=surface(128,256,g=>{
   fill(g,'#f9f9ee',0,0,128,256);fill(g,'#1f4845',0,0,128,35)
   type(g,id,64,18,25,116)
   const line=Math.min(45,205/(Math.ceil(numbers.length/2)||1))
   numbers.forEach((v,i)=>{
    const x=(i%2)*61+4,y=39+line*Math.floor(i/2)
    fill(g,'#225e58',x,y,57,line-3)
    type(g,v,x+28,y+line/2,Math.min(24,line-6),52)
   })
  },2)
 }
 tex.paving=surface(128,128,g=>{
  fill(g,'#a3a299',0,0,128,128)
  for(let j=0;j<8;j++)for(let k=0;k<4;k++)
   fill(g,['#d6d1c1','#d0ccbd','#cdcbbd'][(k*13+j*j)%3],32*k,16*j,31.54,15.55)
 })
 tex.hall=plaque('UNIVERSITY HALL','#e7e5dc','#223346')
 tex.lib=plaque('CENTRAL LIBRARY','#eeece4','#333739')
 tex.gaia=plaque('GAIA','#644932','#fff2d9','NANYANG BUSINESS SCHOOL',2)
 tex.chc=plaque('华  裔  馆','#682e24','#ffe297','CHINESE HERITAGE CENTRE')
 tex.A=entrance('A');tex.B=entrance('B')
 tex.nus=lettering(true);tex.ntu=lettering(false)
 tex.pioneer=surface(512,256,g=>{
  fill(g,'#eef0ec',0,0,512,256);fill(g,'#bd1a42',0,204,512,52)
  type(g,'NANYANG',256,53,50,450,navy)
  type(g,'TECHNOLOGICAL',256,105,50,450,navy)
  type(g,'UNIVERSITY',256,157,50,450,navy)
  type(g,'S I N G A P O R E',256,231,28,440)
 },2)
}
function bank(x,z,w,d,h,glass=tex.glass,storeys=Math.round(h/3.8)){
 const y=h/2
 for(const s of [-1,1]){
  wall(x,y,z+s*d/2,w,h,s>0?0:PI,WHITE,glass,s>0?1:.87,Math.round(w/8)||1,storeys)
  wall(x+s*w/2,y,z,d,h,s>0?-PI/2:PI/2,WHITE,glass,s>0?.94:.78,Math.round(d/8)||1,storeys)
 }
 plane(x,h,z,w,d,0xc3c5bc)
}
function plaza(x,z,w,d,y=.042,h=0){plane(x,y,z,w,d,WHITE,tex.paving,w/3.2,d/3.2,h)}
function fanPalm(x,z,h){
 pole(x,h*.5,z,.193,h,0x8d7351,7,.77)
 pole(x,h-.37,z,.207,1.2,0x697039)
 for(let j=0;j<13;j++){
  const a=2.39996*j,r=(.37+.045*(j%3))*h
  const point=(t,wide)=>[x+r*(t*C(a)-wide*S(a)),h+r*t*(1.13-t*(1.66-.26*(j%4))),z+r*(t*S(a)+wide*C(a))]
  for(let k=0;k<4;k++){
   const t=k*.25
   face(point(t,.12*S(t*PI)),point(t+.25,.12*S((t+.25)*PI)),point(t+.25,-.12*S((t+.25)*PI)),point(t,-.12*S(t*PI)),[0x507535,0x778e3c,0x456c35,0x396137][j%4])
  }
 }
}
function entry(x,z,h=0){
 // Behind the shallow canopy, paired glass doors with transom and pulls.
 const c=C(h),s=S(h)
 wall(x,1.54,z,5.1,3.08,h,0x203538)
 for(const u of [-1.82,-.61,.61,1.82]){
  const a=x+u*c-.03*s,b=z+u*s+.03*c
  wall(a,1.44,b,1.15,2.83,h,WHITE,tex.glass,.62,.22,1)
  if(Math.abs(u)<1)box(x+u*.24*c-.115*s,1.22,z+u*.24*s+.115*c,.084,.82,.084,0xe4dbbc)
 }
}
function planter(x,z,w){
 box(x,.23,z,w,.46,1.04,0xc9c6b9)
 for(let j=0;j<w;j++){
  blob(x-w/2+j+.5,.66,z,.65,.42+.07*S(j*3),.52,j%3?0x48743d:0x668847,6,3)
  if(j%2)blob(x-w/2+j+.28,.87,z+.17,.23,.145,.31,0xca5045,5,2)
 }
}
function nusMarker(letter,near){
 const w=letter==='B'?1.96:2.54
 box(0,3.33,0,w,6.66,.61,0xe37827)
 box(.15-w/2,3.45,0,.34,6.9,.76,0xed7622)
 for(const s of [1,-1])wall(0,3.4,.317*s,w-.01,6.49,s>0?0:PI,WHITE,tex[letter])
 if(near){
  box(0,.23,0,w+.08,.46,1.25,0xe7dbce)
  for(const s of [1,-1])planter(0,s*1.18,letter==='B'?1.9:2.75)
 }
}
function pioneer(near){
 // Low welcome panel within the central island, facing Pioneer Road North.
 box(0,2.14,0,5.84,2.92,.36,0xf2f0e8)
 for(const s of [1,-1]){
  box(s*1.9,.49,0,.23,.98,.25,0x697479)
  wall(0,2.14,s*.197,5.82,2.91,s>0?0:PI,WHITE,tex.pioneer)
 }
 if(near){
  for(const s of [1,-1])planter(0,s*1.05,7)
  for(const x of [3.9,-3.9])blob(x,.8,0,1.15,1,1.12,0x4b7c4c)
 }
}
function hall(near){
 // The vehicular drop-off extends to z=23.5. Set the lobby back from it.
 bank(-30,29.5,34,67,19.6);bank(28.6,34.6,29.2,69.2,19.6)
 bank(.5,44.5,27.1,39,18)
 for(const s of [-1,1]){
  const x=s<0?-30:28.6,w=s<0?34:29.2,z=s<0?-4:0
  box(x,20.4,z+32,w+1,1.6,66,cream)
  for(let j=0;j<5;j++){
   const y=3.85+j*3.92
   box(x,y,z-.39,w+.5,1.17,1.06,cream,true)
   if(near)box(x,y-.72,z-.93,w+.5,.16,.5,0xa8aa9b)
  }
  for(let i=-1;i<=1;i+=2)box(x+i*(w/2-.8),10,z-.32,1.69,20,1.42,cream)
 }
 // Circular, glazed upper link, open beneath for the driveway.
 for(let j=0;j<24;j++){
  const a=j*T/24,b=a+T/24
  const point=(t,y,r)=>[.5+S(t)*r,y,11-C(t)*r]
  face(point(a,18.4,14),point(b,18.4,14),point(b,6.5,14),point(a,6.5,14),WHITE,tex.glass,.86+.13*C(a),.5,3)
  for(const y of [6.5,10.4,14.4,18.5]){
   face(point(a,y+.54,14.35),point(b,y+.54,14.35),point(b,y,14.35),point(a,y,14.35),cream)
   if(y===18.5||y===6.5)face(point(a,y,14.35),point(b,y,14.35),[.5,y,11],null,y>7?0x9eaaac:0x7d8279)
  }
 }
 box(.5,5.69,7,30.5,.47,32,0xe4e3dc,true)
 box(.5,5.14,-8.8,30.5,.82,.45,0xb7c0c3,true)
 if(!near)return
 plaza(1.9,7.3,8,22)
 plaza(-10.5,6.1,4,37)
 plaza(13.02,6,1.29,36)
 plaza(15.5,-8.8,4,17)
 entry(1.5,24.89,PI)
 planter(1.9,5.4,6)
 planter(1.9,14,6)
 fanPalm(1.9,14,4)
 for(const s of [-1,1]){
  for(let i=0;i<2;i++)fanPalm(s*(24+i*9),-11,6+i*.92)
  for(let j=0;j<5;j++)pole(s*(14.5+j*4.1),.4,-14.8,.094,.8,steel,6,1)
 }
 for(const x of [-10.1,13.15])for(const z of [-7,5,17])pole(x,2.8,z,.38,5.6,cream,10,1)
 box(.5,5.26,-9.12,12,1.26,.26,cream)
 wall(.5,5.26,-9.28,12,1.25,PI,WHITE,tex.hall)
 for(const x of [-15,-5,5,15])plane(x*.68,5.42,5,.15,24,0xffe6b0,LIT)
 for(const x of [-28,31]){
  planter(x,-8,16)
  for(let d=-3;d<=3;d++)box(x+d*3,10,-(x<0?4:0)-.14,.21,20,.4,cream)
 }
}
function library(near){
 bank(26.9,27.2,53.8,54.4,22.3)
 bank(35,-14.4,34.9,28.8,18);bank(6,-26.5,15.3,23.6,17)
 bank(18.7,-46,21.4,36.5,17)
 const pale=0xebece9
 for(let j=0;j<=5;j++){
  const y=4.23+j*3.55
  box(-.65,y,27.2,1.64,1.37,55.25,pale,true)
  box(26.9,y,54.83,54.8,1.37,1.45,pale)
 }
 for(const z of [2,17,37.4,52.5])box(-.5,11.18,z,2,22.36,3.62,pale)
 box(-3.45,4.8,27.2,7.3,.59,26,pale,true)
 if(!near)return
 plaza(-5,27.2,10,26)
 plaza(-17.5,22.25,25,4.8,.049,.202)
 entry(-.08,27.2,PI/2)
 for(let j=0;j<3;j++){
  const x=-9-j*6.6,z=24.1-j*1.3
  box(x,1.59,z-1.88,.15,3.19,.15,steel)
  box(x,1.59,z+1.88,.15,3.19,.15,steel)
 }
 box(-8.11,3.22,24.4,3.56,.23,4.16,0x6e8388,true)
 for(let i=0;i<12;i++)box(-10-i*1.43,3.22,23.9-i*.28,1.49,.24,4.16,0x6e8388,true)
 for(const z of [11,41])fanPalm(-10,z,6.2)
 for(let i=0;i<17;i++)box(-1,13.3,3.3+2.97*i,1.1,17.4,.16,0xb5b9ba)
 for(let x of [-6,-2])for(const z of [15.4,39])pole(x,2.4,z,.22,4.8,steel,8,1)
 box(-7,4.62,27.2,.25,1.4,18,pale)
 wall(-7.15,4.62,27.2,17.9,1.4,PI/2,WHITE,tex.lib)
 for(let z of [9.4,45])planter(-4,z,6)
}
// Gaia's two curving teaching wings follow the two long sides of the
// footprint. Sections share their exact corner coordinates across bends.
const gaiaWest=[[-15250.1,793.3],[-15249.5,819],[-15247.8,844.5],[-15243.6,871.5],[-15237.7,895.4],[-15231.5,916.5],[-15224.2,936.8],[-15214.6,958],[-15206.2,973.9],[-15198.2,987.8]]
const gaiaEast=[[-15201.5,782.2],[-15202.2,800.9],[-15201.6,820.1],[-15199.8,841.7],[-15195.7,866.8],[-15190.9,885.5],[-15183,909.6],[-15173.6,933.5],[-15163.6,953.2]]
function gaia(near){
 const concrete=0xd8cdb7,pine=0xb77f50
 for(const side of [-1,1]){
  const line=side>0?gaiaEast:gaiaWest
  const cross=line.map(([x,z],i)=>{
   const start=line[Math.max(i-1,0)],end=line[Math.min(i+1,line.length-1)]
   const h=Math.atan2(start[0]-end[0],end[1]-start[1])
   return (u,y)=>[x+u*C(h),y,z+u*S(h)]
  })
  for(let i=1;i<cross.length;i++){
   const a=cross[i-1],b=cross[i],l=Math.hypot(...line[i].map((x,k)=>x-line[i-1][k]))
   const wide=-side*18.6
   for(const u of [0,wide]){
    face(a(u,23.4),b(u,23.4),b(u,0),a(u,0),WHITE,tex.timber,u===0?.94:.75,Math.round(l/6),6)
    if(!near)continue
    const edge=u===0?side:-side
    for(let j=1;j<=6;j++){
     const floor=j*3.9,d=u+edge*(j===6?1.36:.87)
     face(a(d,floor),b(d,floor),b(d,floor-.34),a(d,floor-.34),j===6?concrete:pine)
     face(a(u,floor),b(u,floor),b(d,floor),a(d,floor),0xb79062)
     face(a(u,floor-.34),b(u,floor-.34),b(d,floor-.34),a(d,floor-.34),0x76583e)
    }
    const n=Math.round(l/2.84),A=a(u+edge*.35,0),B=b(u+edge*.35,0)
    for(let k=0;k<n;k++){
     const t=k/n,x=A[0]*(1-t)+B[0]*t,z=A[2]*(1-t)+B[2]*t
     box(x,11.65,z,.33,23.3,.4,k%3?0xc39767:0x93633f)
    }
   }
   face(a(0,23.41),b(0,23.41),b(wide,23.41),a(wide,23.41),0x897964)
   if(near){
    for(let j=0;j<5;j++){
     const u=side*(-1.3-3.58*j)
     face(a(u,23.51),b(u,23.51),b(u-3.15*side,23.51),a(u-3.15*side,23.51),0x486274)
    }
   }
  }
  for(const end of [0,line.length-1]){
   const [x,,z]=cross[end](-9.3,0),base=cross[end](0,0)
   const h=Math.atan2((base[2]-z)*side,(base[0]-x)*side)+(end===0?PI:0)
   local(x,0,z,h,()=>{
    wall(0,11.71,0,18.61,23.42,0,WHITE,tex.timber,.93,3,6)
    for(let j=1;j<=6;j++)box(0,j*3.9-.23,.34,19.6,.47,1.55,concrete,true)
    if(!near)return
    for(let k=-9;k<=9;k+=1.5)box(k,11.7,.29,.29,23.4,.58,pine)
    box(0,4.05,1.45,18.65,.36,3.59,0x9c704e,true)
    if(end>0&&side>0){
     plaza(0,5.15,19.2,10.3)
     plaza(-6.5,13.2,15,6.75,.045,-.21)
     for(const u of [-7.27,7.27]){
      box(u,2.04,2.67,.38,4.08,.38,pine)
      planter(u,6.34,3)
     }
     entry(0,.64)
     fanPalm(9.85,6.55,6.66)
     fanPalm(-16.8,10.4,6.3)
     for(let i=0;i<=6;i++){
      box(-3-i*1.17,3.25,9+i,4.22,.23,1.46,0xa5a39b,true)
      if(i%3===0)box(-4.64-i*1.17,1.57,9+i,.15,3.14,.15,0x6c7578)
     }
     box(0,3.25,6.12,4.3,.23,5.87,0xa5a39b,true)
     box(-2,1.57,5,.15,3.14,.15,0x6c7578)
     box(2,1.57,5,.15,3.14,.15,0x6c7578)
     box(0,4.3,3.19,11,1.7,.31,0x72523b)
     wall(0,4.3,3.37,10.95,1.69,0,WHITE,tex.gaia)
    }
   })
  }
 }
 for(const [x,z,h] of [[-15225.6,797,-.01],[-15219.3,858,-.16],[-15198.4,930,-.4],[-15187.2,959,-.51]]){
  local(x,0,z,h,()=>bank(0,0,15.6,12.5,19.5,tex.timber,5))
 }
}
function hip(x,y,z,w,d,rise,near){
 // Hipped clay tile roof and raised green ridge caps.
 const ridge=(w-d)*.5,green=0x387360
 for(const s of [-1,1]){
  face([x-ridge,y+rise,z],[x+ridge,y+rise,z],[x+w/2,y,z+s*d/2],[x-w/2,y,z+s*d/2],green,0,s>0?1:.76)
  face([x+s*ridge,y+rise,z],[x+s*w/2,y,z+d/2],[x+s*w/2,y,z-d/2],null,0x295347)
  box(x,y-.05,z+s*d/2,w,.33,.35,0x386c58)
  if(near)for(let j=1;j<10;j++){
   const t=j/10
   box(x,y+rise*t,z+s*d*.5*(1-t),w-t*d,.088,.16,0x539075)
  }
 }
 box(x,y+rise,z,w-d+1.9,.45,.48,0x37715e)
 box(x,y-.64,z,w-.42,.84,d-.34,cream,true)
}
function heritage(near){
 const pillar=0xba392a
 for(const s of [-1,1]){
  const x=s*34
  bank(x,0,43.5,13.2,10.15,tex.glass,3)
  hip(x,10.78,0,44.6,15.8,3,near)
  for(let j=0;j<3;j++)box(x,1.19+j*3.41,0,43.6,2.1,13.52,cream)
  for(let k=-5;k<=5;k++)box(x+3.82*k,5.1,0,1.7,10.2,13.59,cream)
 }
 box(0,6.6,0,26.6,13.2,17.1,cream)
 bank(0,0,14.6,21.2,15.7,tex.glass,4)
 hip(0,16.8,0,31,24.8,4.04,near)
 hip(0,12.85,6.32,28,13.2,1.8,near)
 hip(0,7.1,9.32,25.1,10.4,1.36,near)
 for(let j=0;j<9;j++)box(0,.08+j*.159,17.98-j*.524,19-j*.15,.2,.7,0xcac6b5)
 for(let i=-2;i<=2;i++){
  const x=i*4.63
  pole(x,4.05,13.18,.28,5.48,pillar,8,1)
  pole(x,9.17,11.01,.26,5.65,pillar,8,1)
 }
 if(!near)return
 for(const s of [-1,1]){
  for(let i=0;i<3;i++){
   wall(10.05*s,2.08+3.8*i,8.59,3.7,2.67,0,WHITE,tex.glass)
   box(10.3*s,.65+i*.18,15.2-i,1.16,1.3+i*.36,2.4,cream)
  }
 }
 plaza(0,22,22,8.21)
 plaza(0,35,7,20,.046)
 for(const s of [-1,1]){
  planter(s*7.55,26.4,7)
  planter(s*17,10,7)
  fanPalm(s*14.8,16.8,7.4)
  for(let j=0;j<12;j++){
   const u=s*(15+j*3.62)
   box(u,5.31,6.95,.28,10.25,.83,cream)
   for(let k=0;k<3;k++){
    const y=3.05+k*3.4
    box(u+1.53*s,y-1,7,2.85,.22,.29,0xbca786)
   }
  }
  for(let j=0;j<12;j++)box(s*10.98,.23+j*.133,18.92-.58*j,.5,.46+.266*j,.65,0xede2cf)
 }
 for(const x of [-6.8,-2.2,2.2,6.8])box(x,8.92,11,3.57,.13,.12,0x854535)
 box(0,7.09,14.55,8.3,1.53,.21,0xdca454)
 wall(0,7.09,14.68,8.24,1.45,0,WHITE,tex.chc)
}
function wave(near){
 bank(0,0,40.9,95.7,10.2,tex.timber,3)
 const y=t=>11+5.96*(1-t*t)
 for(let i=0;i<24;i++){
  const a=i/12-1,b=a+1/12
  for(const s of [-1,1]){
   const x=s*20.46
   face([x,y(a),a*48],[x,y(b),b*48],[x,10.2,b*48],[x,10.2,a*48],0xac895b)
   face([x+s*2,y(a)+.57,a*48],[x+s*2,y(b)+.57,b*48],[x+s*2,y(b)-.58,b*48],[x+s*2,y(a)-.58,a*48],0xd69a63)
   if(near){
    for(let j=0;j<4;j++)box(x+s*.4,y(a)*.56,a*48+j,.19,y(a)*.84,.3,0xb77a46)
   }
  }
  for(const k of [-.52,.52])face([-22.5,y(a)+k,a*48],[22.5,y(a)+k,a*48],[22.5,y(b)+k,b*48],[-22.5,y(b)+k,b*48],k>0?0x9ea9a6:0xb48d62)
 }
 for(const s of [-1,1]){
  box(0,10.8,s*47.92,45,1.51,.81,0xdeb57f)
  for(let j=-5;j<=5;j++)box(j*3.89,5.5,s*47.96,.33,11,.67,0xc3946c)
 }
}
// Stops on diverting bays and narrow carriageways need their own kerb
// coordinates. The general centreline search skips both kinds of roads.
// Each point is a shelter centre. Avoid changing vehicle or route nodes.
const bays={
 16191:[-5523.7,5954.87,-3.367],16181:[-5281.8,5908,-3.907],
 16171:[-5078.8,5649.36,-4.192],18301:[-4348.1,5817.4,-3.163],
 18311:[-4674.2,5810.9,3.486],
 27291:[-14859.6,252.1,-1.468],27061:[-15149.9,16.6,-3.668],
 27211:[-15525,228.9,-3.649],27221:[-15742.6,417.8,1.417],
 27231:[-15663.2,875.7,1.492],27251:[-15173.65,978.1,-.706],
 27261:[-14811.44,686.3,-.546]
}
export function universityStop(id){return !!bays[id]}
function bay(id){
 box(0,.115,0,9.78,.205,2.89,0xb8bab4)
 for(const x of [-4.35,-1.5,1.5,4.35]){
  box(x,1.57,-1.09,.13,3.14,.15,0x3d515a)
  box(x,2.92,0,.14,.18,2.84,0x5b737b)
 }
 for(const x of [-2.9,0,2.9]){
  box(x,.69,-.61,2.38,.12,.52,0x475d68)
  for(const side of [-1,1])box(x+side*.97,.44,-.59,.13,.53,.41,steel)
  plane(x,3.02,0,2.41,.13,0xfff2dc,LIT)
 }
 box(0,3.18,0,9.87,.26,2.84,0x596e74,true)
 box(0,3.00,1.32,9.88,.22,.18,0x24404b)
 box(0,2.66,1.25,6.55,.72,.13,0x213f44)
 wall(0,2.66,1.338,6.48,.7,0,WHITE,tex[id])
 box(4.27,1.61,.71,.1,3.23,.115,0x405863)
 box(4.27,1.95,.82,.93,1.95,.16,0x21453f)
 wall(4.27,1.95,.916,.89,1.88,0,WHITE,tex['routes'+id])
}
// Reuse the street shelter position. Add only attached details, leaving
// the stop-name panel and existing stop/service board free on the right.
function boarding(o){
 for(const [x,z,,,id] of o.t){
  const nus=x>-5750&&x<-3900&&z>5500&&z<6200
  const ntu=x>-15800&&x<-14550&&z>-50&&z<1150
  if(id==='27211'||!(nus||ntu)||!db.stopServices.get(id)?.has(nus?'95':'179'))continue
  if(universityStop(id)){
   const [u,v,h]=bays[id]
   local(u,0,v,h,()=>{bay(id);fittings(nus)})
   continue
  }
  const q=nearRoad(x,z,1,true)
  if(!q||q.d>27||q.elev>.1)continue
  const sign=(x-q.x)*q.v-(z-q.z)*q.u>0?1:-1,r=sign*(q.w[1]*.05+1.74)
  const u=q.x+q.v*r,v=q.z-q.u*r,h=q.h-sign*PI/2
  if(inBlock(u,v))continue
  local(u,0,v,h,()=>fittings(nus))
 }
}
function fittings(nus){
   const color=nus?0xef7325:0xbb2340
   box(0,3.22,1.432,9.95,.12,.074,color)
   box(-4.24,2.19,.02,.112,1.1,1.073,0x405863)
   box(-4.24,1.54,.61,.087,3.08,.09,0x405863)
   box(-4.24,2.38,.72,1.05,1.06,.12,0x102c58)
   wall(-4.24,2.38,.797,1,1,0,WHITE,nus?tex.nus:tex.ntu)
   for(const s of [1,-1])wall(-4.24+s*.065,2.19,.02,1.02,1.02,-s*PI/2,WHITE,nus?tex.nus:tex.ntu)
   for(let i=0;i<5;i++)box(1.28,2.54-i*.17,-.91,5.34,.073,.13,steel)
   for(let i=-5;i<=5;i++)box(i*.81,.23,.93,.74,.035,.33,0xe4b438)
}
const sites=[
 [-4695,5823,.344,hall],[-5248.7,5898.9,.332,library],
 [-5488.7,5361.4,PI/2+.365,n=>nusMarker('A',n)],
 [-5572,5955.6,PI/2-.256,n=>nusMarker('B',n)],
 [-14495.52,335.98,-PI/2,pioneer],
 [-15135,685,-.695,heritage],[-14539.73,96,.265,wave]
]
export function universityTile(o,near){
 const tile=cell(o.x,o.z)
 for(const [x,z,h,build] of sites)if(cell(x,z)===tile)local(x,0,z,h,()=>build(near))
 if(tile===cell(-15209,884.9))gaia(near)
 if(near)boarding(o)
}

