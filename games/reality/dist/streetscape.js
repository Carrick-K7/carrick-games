import {art} from './scene-art.js'
import {addPaving} from './paving.js'
import {northWalk} from './public-realm.js'
import {mats} from './paint.js'
import {platforms,markets,doorway} from './network.js'
import {model,zone,local,S,C,PI,box,face,wall,plane,WHITE,pole,shadow,blob} from './geo.js'
import {draw,GROUND,LIT,surface} from './render.js'
const ink=0x263641,metal=0xbac7cd,rail=0x677981
const fonts='"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif'
function print(g,msg,x,y,sz,color='#fff',align='left',width=1024,weight=700){
 g.textBaseline='middle';g.textAlign=align;g.font=weight+' '+sz+'px '+fonts;g.fillStyle=color;g.fillText(msg,x,y,width)
}
function plate(w,h,color,fn,lit=2){return surface(w,h,(g,w,h)=>{if(color){g.fillStyle=color;g.fillRect(0,0,w,h)}fn(g,w,h)},lit)}
function spark(g,x,y,r){
 g.save();g.translate(x,y);g.lineCap='round';g.strokeStyle='#ffbf19';g.lineWidth=.21*r
 for(let i=0;i<6;i++){g.rotate(PI/3);g.beginPath();g.moveTo(0,.38*r);g.lineTo(0,r);g.stroke()}g.restore()
}
let leaves
const opening=[0,0]
export function shopDoors(player,dt){
 for(let i=0;i<markets.length;i++){
  const m=markets[i],pos=player&&doorway(m,player.x,player.z)
  const open=pos&&pos[1]>.1&&pos[1]<4.9&&Math.abs(pos[0])<2.35&&Math.abs(player.elev||0)<1.65
  opening[i]=Math.max(0,Math.min(1,opening[i]+(open?2.6:-1.8)*dt))
 }
}
export function drawShopDoors(cam){
 if(!leaves)return
 for(const [i,m] of markets.entries()){
  if(Math.hypot(m.x-cam[0],m.z-cam[2])>350)continue
  const t=opening[i],sep=.666+1.26*t*t*(3-2*t)
  for(const j of [-1,1])draw(leaves,m.x+j*sep*C(m.a)-.29*S(m.a),0,m.z+j*sep*S(m.a)+.29*C(m.a),m.a)
 }
}
function entrances(solid){
 const glass=plate(512,256,null,(g,w,h)=>{
  let p=g.createLinearGradient(0,0,100,256);p.addColorStop(0,'#354a5b');p.addColorStop(.56,'#91b6c6');p.addColorStop(1,'#45525b');g.fillStyle=p;g.fillRect(0,0,w,h)
  for(let i=0;i<6;i++){
   g.fillStyle='#effcff26';g.fillRect(i*105,60-i%3*17,74,160)
   for(let j=0;j<12;j++){g.fillStyle='#0e273517';g.fillRect(i*105,63-i%3*17+j*12,74,7)}
   g.fillStyle='#eaf7ff';g.fillRect(i*105,7,95,2)
  }
  g.fillStyle='#21496788';g.fillRect(0,158,512,20);spark(g,250,168,7)
  for(let i=0;i<512;i+=128){g.fillStyle='#3b4851';g.fillRect(i,0,5,h);g.fillStyle='#a5c0cd';g.fillRect(i+5,0,2,h)}
 },0)
 const windows=['冷藏乳品','休闲零食'].map((name,i)=>plate(512,256,'#075d42',g=>{
  if(art.windows){
   const image=art.windows,h=image.height/2
   g.drawImage(image,0,i*h,image.width,h,0,51,512,205)
  }
  g.fillStyle='#1d465c49';g.fillRect(0,51,512,205)
  print(g,'沃集鲜   ·   '+name,256,29,26,'#fff','center')
  for(let j=0;j<4;j++){
   g.fillStyle='#fff8d9';g.fillRect(j*132+6,4,104,2)
   g.fillStyle='#17303e';g.fillRect(j*128,51,3,205)
  }
  g.fillStyle='#d6f1ff17';g.beginPath();g.moveTo(210,0);g.lineTo(270,0);g.lineTo(120,256);g.lineTo(30,256);g.fill()
 },2))
 const arrow=plate(512,128,'#075d42',g=>{
  print(g,'沃集鲜',91,65,53,'white','center',154)
  print(g,'Marketside',270,66,34,'#dcffd9','center',170)
  print(g,'↑ 入口',440,64,36,'white','center',117)
 })
 const pane=plate(128,256,null,g=>{
  g.fillStyle='#cde6ff40';g.fillRect(0,0,128,256)
  g.fillStyle='#f8feff36';g.beginPath();g.moveTo(0,140);g.lineTo(128,5);g.lineTo(128,29);g.lineTo(0,164);g.fill()
 },6)
 const strip=plate(256,32,'#004ca3',g=>{spark(g,25,16,11);print(g,'Walmart   沃尔玛',145,16,22,'white','center',190)})
 leaves=model(()=>{
  wall(0,1.47,0,1.34,2.94,0,WHITE,pane)
  for(let s of [-1,1])box(s*.646,1.485,0,.038,2.97,.042,metal)
  box(0,.042,0,1.31,.084,.048,rail)
  wall(0,1.055,.026,1.307,.158,0,WHITE,strip)
 })
 for(const [idx,m] of markets.entries()){
  const label=plate(1024,128,'#0757bc',g=>{
   print(g,'Walmart',40,64,91,'#fff','left',388);spark(g,491,62,44);print(g,'沃尔玛',582,63,72)
   g.fillStyle='#e3f6ff88';g.fillRect(833,28,2,72);print(g,idx?'海达和成':'华创里',923,61,39,'#fff','center',164)
  })
  const mall=plate(512,64,'#172b3c',g=>{print(g,idx?'和成世纪名园':'华创里购物中心',256,34,41,'#ffe6b3','center',470)})
  const {x,z,a}=m
  zone(x,z,460)
  local(x,0,z,a,()=>{
   plane(0,.012,3.4,32,12,0xc1bfaf,GROUND)
   for(let i=-14;i<=14;i++)plane(i,.014,3.4,.013,12,0x929888,GROUND)
   for(let i=1;i<10;i++)plane(0,.016,i,32,.012,0x929888,GROUND)
   box(0,3.59,-3.81,27.6,7.18,7.54,idx?0x627586:0xb9b0a0)
   box(0,6.85,-3.76,28.4,.24,8.5,0xdad9ce,true)
   box(0,2.28,-.02,27.14,4.56,.14,ink)
   for(let j of [-1,1]){
    wall(j*8,2.18,.076,10.6,3.97,0,WHITE,glass)
    wall(j*5.62,2,.113,5.71,3.57,0,WHITE,windows[j<0?0:1])
    for(let i=0;i<11;i++)box(j*(8.63+i*.45),2.1,.227,.067,4.2,.34,idx?0x324656:0x966e47,true)
    box(j*2.71,2.03,.24,.34,4.05,.45,metal)
    box(j*12.65,3.22,.17,.55,6.44,.57,ink)
    wall(j*9.5,5.25,.21,5,1.01,0,WHITE,mall)
    box(j*6,4.18,1.1,15.6,.19,2.72,ink,true)
    box(j*6,4.36,2.35,15.65,.17,.23,metal,true)
    for(let i=1;i<7;i++){plane(j*i*2,4.073,1.7,1.44,.15,0xfffce6,LIT)}
    box(j*10.7,.39,2.81,4.83,.76,1.38,0x787c77)
    for(let i=-3;i<=3;i++)blob(j*10.7+i*.64,1.1+.08*S(i*8),2.81,.76,.63,.65,i%2?0x579654:0x368056)
    for(let i=0;i<4;i++){pole(j*(3.3+i*1.23),.46,5.8,.092,.92,rail,9);pole(j*(3.3+i*1.23),.82,5.8,.097,.06,0xf5cc4d,9)}
   }
   const inside=art[idx]?plate(1024,512,null,(g,w,h)=>g.drawImage(art[idx],0,0,w,h)):windows[idx]
   wall(0,1.55,.105,5.24,3.1,0,WHITE,inside)
   for(let j of [-1,1]){
    wall(j*1.97,1.47,.172,1.29,2.94,0,WHITE,pane)
    wall(j*1.97,1.055,.208,1.29,.158,0,WHITE,strip)
    box(j*1.337,1.48,.18,.043,2.96,.069,rail)
   }
   box(0,3.49,.153,5.21,1.1,.18,ink)
   wall(0,3.507,.258,5.18,.99,0,WHITE,arrow)
   box(0,2.983,.265,5.247,.096,.28,metal)
   box(0,2.946,.418,.224,.074,.049,ink)
   wall(0,2.945,.445,.068,.014,0,0x73ff90,LIT)
   box(0,5.47,1.62,13.7,1.85,2.06,0x143660,true);wall(0,5.47,2.661,13.51,1.73,0,WHITE,label)
   plane(0,.032,1.11,4.02,1.68,ink);plane(0,.038,1.82,3.91,.07,0xffbf31,LIT)
   for(let j of [-1,1]){
    box(j*2,.497,1.05,.178,.994,.25,rail)
    box(j*2,.988,1.05,.189,.044,.259,0x79eab1,true)
   }
  })
  solid(x+3.6*S(a),z-3.6*C(a),27.55,7.98,7,a)
  for(let j of [-1,1])solid(x+j*10.7*C(a)-2.81*S(a),z+j*10.7*S(a)+2.81*C(a),4.8,1.43,1.43,a)
  shadow(x,z,28,6.2,.75,a)
 }
}
export function makeStreetscape(solid,nearRoad){
 const poster=plate(256,256,'#126666',g=>{
  const grad=g.createLinearGradient(0,0,0,256);grad.addColorStop(0,'#01385c');grad.addColorStop(1,'#18b9a6');g.fillStyle=grad;g.fillRect(0,0,256,256)
  print(g,'遇见坂田',20,49,42);print(g,'B A N T I A N   /   S Z',21,89,16,'#d6fff6')
  g.fillStyle='#ffc44c';g.beginPath();g.arc(182,143,33,0,7);g.fill()
  for(let i=0;i<25;i++){g.fillStyle=i%2?'#d0f9ef':'#6cd3c0';g.fillRect(i*11,205+23*S(i*20)-i%4*11,10,160)}
  print(g,'绿色出行  ·  深圳公交',128,231,18,'#0a526b','center')
 })
 const panel=plate(32,32,'#76a7b143',()=>{},6)
 const roadText=plate(128,256,null,g=>{for(let i=0;i<4;i++)print(g,'公交专用'[i],64,37+62*i,57,'#fff5ce','center')},5)
 for(let p of platforms){
  const {x,z,h,name,lines}=p
  const upgraded=northWalk(nearRoad(x,z)?.way.n,x,z)
  const sign=plate(512,64,'#04504d',(g)=>{
   g.fillStyle='#0f9a83';g.fillRect(0,0,14,64)
   print(g,name,216,34,41,'#fff','center',392)
   g.fillStyle='#153e42';g.fillRect(422,0,90,64);print(g,'深圳公交',467,21,18,'#f7cd59','center')
   print(g,'BUS',466,47,21,'#fff','center')
  })
  const table=plate(128,256,'#eff6f2',g=>{
   g.fillStyle='#046357';g.fillRect(0,0,128,37);print(g,name,64,20,19,'white','center',122)
   const row=Math.min(28,190/lines.length)
   lines.forEach(([n,to],i)=>{let y=38+row*(i+.5);print(g,n,6,y,Math.min(14,row*.83),'#053847','left',55);print(g,'› '+to,65,y,Math.min(11,row*.72),'#126960','left',59);g.fillStyle='#82b6b2';g.fillRect(4,y+row*.48,120,1)})
   print(g,'SHENZHEN  BUS',64,240,11,'#06836e','center')
  })
  zone(x,z,260)
  addPaving([[0,-8.82],[3.1,-8.82],[3.1,8.82],[0,8.82]].map(([u,v])=>[x+u*C(h)-v*S(h),z+u*S(h)+v*C(h)]),.138)
  shadow(x+C(h)*1.38,z+S(h)*1.38,2.5,12,.74,h)
  local(x,0,z,h,()=>{
   const side=(x,y,z,w,h,tex)=>wall(x,y,z,w,h,PI/2,WHITE,tex)
   box(1.55,.069,0,3.1,.138,17.65,0xb0b6b3)
   box(.09,.091,0,.18,.164,17.65,0xd6dbd9)
   for(let i=-7;i<=7;i++)box(.49,.149,i,.31,.024,.97,0xffc64a)
   for(let j of [-5.85,-2.78,.15,3.03,5.8]){
    pole(2.29,1.61,j,.078,2.98,metal,8,1)
    box(2.29,.31,j,.22,.36,.22,ink)
   }
   box(2.28,2.89,0,.21,.2,11.81,ink,true)
   if(upgraded){
    box(1.4,3.111,0,2.79,.172,12.74,0xd5d9d8,true)
    for(let j of [-6.31,6.31])box(1.42,3.0,j,2.78,.28,.14,0x394752,true)
    for(let dz of [-6.35,6.35]){
     const end=dz*1.17
     face([.01,3.196,dz],[2.79,3.196,dz],[2.79,3.71,end],[.01,3.71,end],0xb7c1c4)
     face([.01,3.20,dz],[.01,3.71,end],[.01,3.54,end],[.01,3.03,dz],0xf8b43b)
     face([.012,3.03,dz],[.012,3.54,end],[.012,3.36,end],[.012,2.85,dz],0x526470)
    }
    box(.036,3.12,0,.096,.173,12.75,0xf5ac31,true)
    box(.04,2.92,0,.094,.23,12.74,0x46555f,true)
    wall(-.018,2.9,0,4.48,.24,PI/2,WHITE,sign)
    for(let dz=-6;dz<=6;dz+=1.5)box(1.42,2.999,dz,2.63,.076,.066,0x6a797e)
   }else{
    box(1.42,3.08,0,2.5,.131,12.43,0x427578,true)
   box(.216,3.07,0,.13,.25,12.55,0x07665e,true)
   box(2.59,3.07,0,.14,.22,12.55,rail,true)
   }
   for(let i of [-4.64,-1.53,1.53,4.64])plane(1.05,3.009,i,.225,2.6,0xe3fff7,LIT)
   for(let j of [-4.36,-1.34,1.61,4.4])side(2.3,1.43,j,2.92,2.38,panel)
   box(2.16,2.57,0,.21,.67,11.72,ink,true)
   for(let j of [-2.86,2.86]){side(2.043,2.57,j,5.67,.628,sign);wall(2.4,2.57,j,5.67,.628,-PI/2,WHITE,sign)}
   for(let j of [-4.29,4.39]){box(2.19,1.26,j,.16,1.83,2.57,rail);side(2.1,1.26,j,2.48,1.76,poster)}
   for(let j of [-1.43,1.54]){
    for(let i of [-1,1])box(1.86,.34,j+i,.47,.47,.082,ink)
    for(let i=0;i<4;i++)box(1.66+.129*i,.592,j,.118,.076,2.62,0xc89565,true)
    box(2.12,.84,j,.08,.32,2.62,0xa77e55,true)
   }
   pole(1.06,1.6,-6.97,.066,2.97,ink,8,1)
   box(1.06,1.62,-6.97,.15,2.17,1.16,ink)
   side(.973,1.62,-6.97,1.11,2.12,table);wall(1.148,1.62,-6.97,1.11,2.12,-PI/2,WHITE,table)
   box(1.06,2.86,-6.97,.18,.35,1.18,0x058a78)
   plane(-1.75,.044,10.73,2.36,5.19,WHITE,roadText)
   for(let i=-9;i<=9;i+=2)plane(-3.36,.04,i,.113,1.25,0xffce3f,GROUND)
   if(upgraded)for(let i=-9;i<=8;i++)plane(-.46,.05,i,.123,1.29,0xffc940,GROUND,1,1,i%2?.66:-.66)
   for(let j of [-1,1])plane(-1.8,.04,9.35*j,3.09,.114,0xffd359,GROUND)
  })
  for(let [u,v,w,d] of [[2.02,0,.58,11.88],[1.06,-6.97,.23,1.18]])solid(x+u*C(h)-v*S(h),z+u*S(h)+v*C(h),w,d,2.95,h)
 }
 entrances(solid)
}

