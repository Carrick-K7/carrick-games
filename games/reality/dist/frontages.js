// Geometry and shop modules follow the source wall, not a grid of freestanding cubes.
import {surface,GROUND,LIT} from './render.js'
import {mats,facades,txt,rect,label} from './paint.js'
import {zone,local,plane,patch,wall,box,face,pole,WHITE,shadow,PI,S,C,T,clamp} from './geo.js'
import {project} from './geometry.js'
const {min,max,abs,floor,ceil,round,hypot}=Math
const mx=0xdedcd4,slab=0xd4d3ce,basalt=0x475359,black=0x192b32,bronze=0x948b76
let nn=823
const rand=()=>((nn=Math.imul(nn,1664525)+1013904223>>>0)/4294967296)
const stores=[
 ['潮 汕 汤 粉','RICE NOODLES','#9e3b31'],['生活超市','FRESH MARKET','#287257'],['咖 啡','COFFEE','#263537'],['便利店','CONVENIENCE STORE','#287d87'],
 ['广 式 烧 腊','SIU MEI','#793127'],['社区药房','PHARMACY','#126249'],['茶 餐 厅','HONG KONG STYLE','#184d49'],['手机维修','MOBILE SERVICE','#28649e'],
 ['面 包 工 房','BAKERY','#ac7236'],['水果鲜花','FRUIT & FLOWERS','#45783b'],['文 印','PRINT STUDIO','#364754'],['牛 肉 面','BEEF NOODLES','#713721'],
 ['轻 食','DELI','#84683d'],['茶 空 间','TEA HOUSE','#39463d'],['银 行','BANKING','#a92d34'],['麦当劳',"McDonald’s",'#b22223']
]
function arcade(){
 return surface(2048,1024,g=>{
  for(let [i,[name,en,c]]of stores.entries()){
   const shade=i%4===3?'#414852':'#263942',wood=i%3?'#ab8153':'#e6dbc6'
   g.save();g.translate(i%4*512,floor(i/4)*256)
   rect(g,shade,0,0,512,256)
   rect(g,c,5,4,502,61);rect(g,'#ffffff58',7,6,498,2)
   let open=!!(i%6)
   txt(g,name,250,30,37,'#fff7eb',328);txt(g,en,250,56,11,'#ffe4c8',250)
   if(i===15)txt(g,'M',68,36,54,'#ffc341')
   else{
    g.beginPath();g.arc(54,33,21,0,T);g.fillStyle='#f8e9d5';g.fill()
    txt(g,name.charAt(0),54,33,29,c)
   }
   let light=g.createLinearGradient(0,76,0,242)
   light.addColorStop(0,'#152733');light.addColorStop(.34,i%3?'#977950':'#788888');light.addColorStop(.56,'#826037');light.addColorStop(1,shade)
   rect(g,light,9,69,494,177)
   for(let j=0;j<4;j++){
    rect(g,'#f5e7ca',39+j*116,85,68,4)
    rect(g,'#ffdb9b',79+j*100,95,42,2)
   }
   for(let j=0;j<4;j++){
    for(let k=0;k<48;k++){
     const h=6+rand()*11
     rect(g,['#e2ae63','#db6452','#68773d','#d9c9ac','#85968c','#c89048','#8fa33b'][floor(rand()*7)],16+k*10,133+j*23-h,5+rand()*4,h)
    }
    rect(g,'#3f3425',13,133+j*23,483,5);rect(g,wood,13,133+j*23,483,1.6)
   }
   rect(g,'#1f343e86',0,70,512,175)
   g.fillStyle='#a3cee12d'
   for(let x of [70,271,357]){g.beginPath();g.moveTo(x,69);g.lineTo(x+35,69);g.lineTo(x-32,244);g.lineTo(x-79,244);g.fill()}
   for(let x of [5,108,201,258,315,409,500]){
    rect(g,'#191f23',x,68,7,185);rect(g,'#838e90',x,68,2,184)
   }
   rect(g,'#162732',0,103,512,5)
   rect(g,c,6,175,493,10);rect(g,'#e2e4c2',249,154,3,41);rect(g,'#e2e4c2',267,154,3,41)
   if(!open){
    for(let j=0;j<22;j++){rect(g,'#939d9f',9,72+j*8,185,8);rect(g,'#727f81',9,72+j*8,185,3)}
   }
   for(let x of [122,429]){
    let t=x===122?'今日特惠':'欢 迎 光 临'
    rect(g,'#e4d7b9',x,120,59,48);rect(g,c,x+2,122,55,12);txt(g,t,x+29,129,8,'#fff',52)
    rect(g,'#d39548',x+4,138,18,25);rect(g,'#bb4633',x+25,138,30,12);rect(g,'#2d6644',x+25,152,30,8)
   }
   rect(g,shade,0,243,512,13);rect(g,'#879799',0,244,512,3)
   g.restore()
  }
 })
}
export function prepareFrontages(){
 mats.shops=arcade()
 mats.terracotta=surface(256,128,g=>{
  rect(g,'#b85f3f',0,0,256,128)
  for(let j=0;j<8;j++)for(let i=0;i<16;i++){
   rect(g,'#7a382d',i*16,j*16,2,16);rect(g,'#da8961',i*16+4,j*16,3,14);rect(g,'#773426',i*16,j*16+14,16,2)
  }
 })
 mats.balustrade=surface(256,64,g=>{
  rect(g,'#394d56',0,0,256,5);rect(g,'#d2e0dc',0,0,256,1)
  for(let i=0;i<256;i+=12){rect(g,'#293b42',i,4,3,60);rect(g,'#aab5b2',i,4,1,59)}
  rect(g,'#334448',0,57,256,5)
 })
 mats.red=label('坂 田 大 厦',null,'#dd3425',4,'',2)
 mats.era=label('江 南 时 代',null,'#e93c2c',4,'',2)
 mats.eraMall=label('江 南 时 代 广 场','#343f4b','#fff',8,'JIANGNAN TIMES PLAZA',2)
 mats.vcity=label('万 科 城','#544543','#f7f6e8',4,'VANKE CITY',2)
 mats.xujing=label('珠 江 旭 景 佳 园','#605342','#f8e3b9',8,'',2)
 mats.P4=label('P4   ↓  入口','#075499','#ffffff',4,'PARKING',2)
 mats.wallSign=label('天 安 云 谷','#213948','#f6f5f0',4,'TIAN AN CLOUD PARK',2)
 mats.acCase=surface(128,64,g=>{
  rect(g,'#868985',0,0,128,64);rect(g,'#deded3',1,1,124,59)
  for(let r=26;r>2;r-=2.5){g.strokeStyle='#797f7c';g.lineWidth=1.5;g.beginPath();g.arc(37,31,r,0,T);g.stroke()}
  for(let k=0;k<8;k++)rect(g,'#a1a89f',73,25+k*3,41,1.3)
  rect(g,'#af3c3b',76,9,31,5)
 })
}
function shop(u,y,d,w,h,i){
 let a=(i%4+.006)/4,b=(floor(i/4)+.008)/4,c=a+.247,e=b+.246
 patch([u-w/2,y+h,d,a,b],[u+w/2,y+h,d,c,b],[u+w/2,y,d,c,e],[u-w/2,y,d,a,e],mats.shops)
}
function hipRoof(b){
 const {p,h}=b
 if(p.length!==4)return
 let [a,d,c,e]=p
 if(hypot(d[0]-a[0],d[1]-a[1])>hypot(c[0]-d[0],c[1]-d[1]))[a,d,c,e]=[d,c,e,a]
 const len=hypot(c[0]-d[0],c[1]-d[1]),depth=hypot(a[0]-d[0],a[1]-d[1]),rise=min(2.8,depth*.24)
 const av=(x,y,k,v)=>[(1-k)*x[0]+k*y[0],v,(1-k)*x[1]+k*y[1]]
 let u=av(a,d,.5,h+rise),v=av(c,e,.5,h+rise)
 const pt=t=>[t[0],h,t[1]]
 face(u,v,pt(c),pt(d),WHITE,mats.terracotta,.94,len/3,depth/3)
 face(v,u,pt(a),pt(e),WHITE,mats.terracotta,1,len/3,depth/3)
 face(u,pt(d),pt(a),null,0xf3dfbc);face(v,pt(c),pt(e),null,0xf3dfbc)
}
export function profileBlock(b,x,z,glass,tower,park,retail){
 const {id,h}=b
 const east=z< -1640&&z> -2270&&x> -426&&x< -85
 const court=z>293&&z<470&&x> -170&&x<33
 const village=(z> -1090&&z<960&&x> -1400&&x<1400||z> -3530&&z< -3020&&x> -830&&x<830)&&!retail&&!park&&!tower
 const special=court||east||[-336922,-336927,1444974518].includes(id)
 if((court||east)&&h>7&&h<44)hipRoof(b)
 if(glass||h>28||special){
  const w=Math.min(...b.p.map(([u,v])=>hypot(u-x,v-z)))
  if(w>10&&b.p.length<=10&&h>9){
   box(x,h+1.03,z,min(9,w*.53),2.06,min(7.5,w*.5),0xb8b9b2)
   if(w>16)for(let k=0;k<3;k++)box(x-4+4*k,h+.74,z+6,3.2,1.48,2.08,0x969e9f)
  }
 }
 return {east,court,village,special}
}
export function frontage(b,q,t,angle,x,z,len,light,nearRoad,road,custom=false){
 let {id,h}=b,cs=C(angle),sn=S(angle),half=len/2
 if(len<5||h<4||!(q.village||q.special))return
 const street=nearRoad(x,z,null,true)
 let facing=false,close=false,gap=99
 if(street){
  let d=project(street,x,z),u=street.x+street.u*d-x,v=street.z+street.v*d-z
  gap=hypot(u,v)-street.way.w;facing=(v*cs-u*sn)>gap*.5
  close=gap<25&&gap>.42&&facing
 }
 let special=q.special
 if(!special&&!close)return
 const d=abs(id)+t*29
 const mansion=id===-336922||id===-336927
 if(!mansion&&id!==1444974518&&!q.east&&!q.court&&len<7.6)return
 zone(x,z,special?430:185)
 local(x,0,z,angle,()=>{
  if(mansion){
   const hi=29.8
   wall(0,hi/2,.15,len,hi,0,0x43515b,facades[1],.68,len/12,.91)
   for(let i=0;i<9;i++)box(0,4.07+i*3.15,.23,len,.73,.39,i===8?0xe5d6c1:0xbca998,true)
   for(let k=-half;k<half;k+=6.5)box(k,14.99,.412,.62,30,.44,0x99705b)
   if(id===-336927&&len>14&&cs<-.1){
    wall(0,31.2,.51,len*.83,3.12,0,WHITE,mats.red)
    for(let k=-5;k<=5;k++)box(k,30.64,.34,.055,1.87,.08,0x53616b)
   }
   box(0,29.96,.27,len,.4,.58,0xf7ecdc,true)
   if(!custom&&len>6.5)shop(0,.09,.73,len-.2,3.81,14)
   return
  }
  if(id===1444974518){
   wall(0,11.5,.18,len,22.96,0,WHITE,facades[2],light,len/18,.52)
   for(let j=0;j<5;j++)box(0,j*4.43+4.5,.44,len,.65,.62,0xd7dfdf)
   if(len>30&&sn<0){
    box(0,14.43,.84,26.3,13.22,.53,0xdbdcd6);wall(0,14.42,1.128,25.95,12.89,0,WHITE,mats.screen)
    wall(0,6.09,.85,19.1,2.8,0,WHITE,mats.eraMall)
   }
  }
  const village=q.village&&close&&h<70&&!q.court&&!q.east
  if(!custom&&(village||q.east&&facing||id===1444974518)&&len>7&&gap>1.36&&!road(x-sn*1.34,z+cs*1.34,-.1)){
   const n=clamp(round(len/7.66),1,11),pitch=len/n
   for(let i=0;i<n;i++){
    let u=(i+.5)*pitch-half
    shop(u,.056,.19,pitch-.09,3.78,(d+5*i)%14)
    wall(u-pitch*.5,1.91,.211,.25,3.9,0,basalt)
    if(special||d%4===0){
     box(u-pitch*.5,1.96,.36,.26,3.98,.65,mx)
     if(i%3!==1)box(u,3.02,.64,pitch-.27,.126,1.28,0x465d56,true)
    }
   }
   if(special||gap<12)box(0,3.97,.45,len+.03,.23,1.21,slab,true)
   else wall(0,3.93,.22,len,.21,0,slab)
   if(q.east&&len>42&&sn>.75)wall(0,6.19,.59,16,4,0,WHITE,mats.vcity)
  }
  if((q.court||q.east||village&&d%3===2)&&len>8.6&&h>9.7){
   let floors=b.f||round(h/3.21),rise=h/floors
   const k=min(4,ceil(len/11))
   for(let j=0;j<k;j++){
    let u=-half+(j+.5)*len/k
    const size=min(4.79,len/k*.53)
    if(q.east||q.court)box(u-size*.55,h*.5,.124,.43,h,.36,q.east?0xf5eddd:0xb77954)
    for(let f=1;f<min(9,floors);f++){
     let y=f*rise+.23
     if(y<3.99&&village||y>h-2)continue
     if(!village){
      box(u,y,.484,size+.24,.249,1.21,0xf7f2de,true)
      for(let s of [-1,1])wall(u+s*size*.5,y+.66,.59,1.11,1.08,PI/2,WHITE,mats.balustrade)
     }else wall(u,y,.91,size+.14,.27,0,0xd3cec5)
     wall(u,y+.66,village?.94:1.115,size,1.08,0,WHITE,mats.balustrade,.88,1.45,1)
     if((f+d+j)%3===1)wall(u+size*.3,y+1.48,.39,.98,.54,0,WHITE,mats.acCase)
     if((f+j+d)%4===0)wall(u,y+.56,.71,size*.52,.55,0,WHITE,mats.hedge)
    }
   }
  }
 })
}
export function urbanLinks(){
 zone(-109,-3158,680)
 local(-109,0,-3159,.804,()=>{
  box(0,53.6,0,31,63.3,32,0x5d777c)
  for(let i=0;i<4;i++)local(-109,0,-3159,.804+i*PI/2,()=>{
   wall(0,54.72,16.2,32.45,64.92,0,0x7dadaa,facades[1],1,2,1.64)
   for(let j=-16;j<=16;j+=2.29)box(j,54.63,16.31,.27,65.52,.33,0xf1f0e8)
   for(let y=26.5;y<=87;y+=14.72)box(0,y,16.38,32.68,.73,.49,0xe3e9e8)
   wall(0,84,16.68,19.33,4.69,0,WHITE,mats.era)
  })
  box(0,87,0,32.74,1.52,32.72,0xbfcdd0)
 })
}

