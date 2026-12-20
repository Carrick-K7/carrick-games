import {rect,txt} from './paint.js'
import {C,S,PI,T,clamp} from './geo.js'
import {roads,land} from './geodata.js'
const white='#f6fbff',ice='#95dfff',mint='#65fac8',grey='#a2b4c4'
function gradient(g,y,h,...stops){
 const a=g.createLinearGradient(0,y,0,y+h)
 stops.forEach((c,i)=>a.addColorStop(i/(stops.length-1),c))
 return a
}
function path(g,c,w,...pts){
 g.beginPath();for(const [x,y] of pts)g.lineTo(x,y)
 if(w){g.lineWidth=w;g.strokeStyle=c;g.stroke()}else{g.closePath();g.fillStyle=c;g.fill()}
}
function rr(g,x,y,w,h,r,c){
 g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()
}
function arc(g,x,y,r,c,w=0,a=0,b=T){
 g.beginPath();g.arc(x,y,r,a,b)
 if(w){g.lineWidth=w;g.strokeStyle=c;g.stroke()}else{g.fillStyle=c;g.fill()}
}
function num(g,t,x,y,size,c=white,max=255,weight=500){
 g.font=weight+' '+size+'px "Arial", "Segoe UI", sans-serif';g.textBaseline='middle';g.textAlign='center';g.fillStyle=c;g.fillText(''+t,x,y,max)
}
const velocity=c=>Math.round(Math.abs(c.v||0)*3.6)
const gearOf=c=>c.controls?.gear||(c.v<-.05?'R':c.v>.05||c.stopped?'D':'P')
const effort=c=>c.v&&c.brake?-(c.controls?.brake??1):c.controls?.gas||0
function gears(g,x,y,c,space=39){
 for(const [j,k] of [...'PRND'].entries()){
  const u=x+(j-1.5)*space,active=gearOf(c)===k||k==='D'&&c.gear>0
  if(active)rr(g,u-space*.45,y-17,space*.9,34,7,white)
  num(g,k,u,y+2,active?29:23,active?'#132933':grey,space,600)
 }
}
function progress(g,x,y,w,h,v,color){
 rr(g,x,y,w,h,h*.5,'#435366')
 if(v)rr(g,x,y,w*clamp(v,0,1),h,h*.5,color)
}
function energy(g,x,y,w,c){
 const f=effort(c)
 rr(g,x,y,w,6,3,'#485568')
 const mid=x+w*.31
 rect(g,white,mid-1,y-3,2,12)
 if(f)rect(g,f<0?mint:ice,mid,y,w*f*(f<0?.31:.69),6)
}
function silhouette(g,x,y,k,body,braking=false,suv=false){
 g.save();g.translate(x,y);g.scale(k,suv?k*1.13:k)
 for(const s of [-1,1])rr(g,32*s-7,11,14,20,4,'#0a0f1d')
 path(g,body,0,[-42,15],[-45,-7],[-35,-21],[-29,-39],[-16,-44],[17,-44],[29,-39],[36,-21],[45,-7],[42,15],[34,24],[-34,24])
 path(g,'#181e2b',0,[-31,-21],[-25,-36],[22,-36],[31,-21])
 path(g,'#dce8f3a3',3,[-36,-17],[0,-20],[36,-17])
 rr(g,-42,7,84,12,5,'#263040')
 rr(g,-16,0,32,9,2,'#d9edff')
 g.shadowColor='#ff3333';g.shadowBlur=braking?17:2
 for(const s of [-1,1]){path(g,braking?'#ff4425':'#a71924',7,[s*42,-10],[s*22,-7]);path(g,'#fff4da',2,[s*41,-11],[s*24,-8])}
 if(suv)path(g,'#f25750',3,[-24,-8],[24,-8])
 if(braking)path(g,'#ff5033',4,[-13,-37],[13,-37])
 g.restore()
}
// Project only traffic that exists in the simulation. The lane ribbon follows the front rack.
function lane(g,x,y,k,c,traffic,tesla){
 g.save();g.translate(x,y);g.scale(k,k)
 const bend=(c.rack||0)*124,center=t=>bend*(1-t)**2,px=(u,t)=>center(t)+u*(.14+.86*t),py=t=>176*t
 const edge=(s,t)=>[px(s*112,t),py(t)]
 const pts=Array.from({length:11},(_,i)=>i/10)
 path(g,gradient(g,0,186,tesla?'#384656':'#386677','#1c2d42','#0c1521'),0,...pts.map(t=>edge(-1,t)),...pts.slice().reverse().map(t=>edge(1,t)))
 for(const d of [-1,1]){
  path(g,tesla?'#9ca9b7':ice,3,...pts.map(t=>edge(d,t)))
  for(let j=0;j<5;j++){
   let t=((j+((c.travel||0)/6%1)+5)%5)/5
   path(g,'#768699',3,[px(d*267,t),py(t)],[px(d*267,t+.081),py(t+.081)])
  }
 }
 const objects=[],sn=S(c.h||0),cs=C(c.h||0)
 for(const o of traffic){
  const dx=o.x-c.x,dz=o.z-c.z,d=dx*sn-dz*cs,u=dx*cs+dz*sn
  if(o.hidden||d<4.7||d>48||Math.abs(u)>5.1||Math.abs((c.elev||0)-o.elev)>2.3||C(o.heading-c.h)<.74)continue
  objects.push([d,u])
 }
 for(const [d,u] of objects.sort(([a],[b])=>b-a)){
  const t=4.1/(d+3.8)
  silhouette(g,px(u*49,t),py(t),.17+t*.8,'#a8bdcc')
 }
 silhouette(g,0,115,1.05,tesla?'#cf332a':'#81b9db',c.brake,!tesla)
 g.restore()
}
function dial(g,x,y,r,v,col,labels,unit){
 arc(g,x,y,r,'#040914')
 for(const [offset,w,color] of [[0,3,'#9eb5c5'],[6,5,'#375878'],[14,4,'#2b4051']])arc(g,x,y,r-offset,color,w,2.33,7.12)
 arc(g,x,y,r-6,col,5,2.33,2.335+4.78*clamp(v,0,1))
 const n=(labels.length-1)*5
 for(let j=0;j<=n;j++){
  const t=2.33+4.78*j/n,major=j%5===0
  const pos=d=>[x+C(t)*(r-d),y+S(t)*(r-d)]
  path(g,major?white:'#7991ab',major?3:1.3,pos(11),pos(major?24:17))
  if(major)num(g,labels[j/5],...pos(39),17,white,37)
 }
 const a=2.33+4.78*clamp(v,0,1)
 path(g,'#ff5538',5,[x,y],[x+C(a)*(r-13),y+S(a)*(r-13)])
 arc(g,x,y,13,'#c3cbd2');arc(g,x,y,10,'#34455c')
 num(g,unit,x,y+61,20,col)
}
function blink(g,c,x=512,y=54,dx=113){
 if(!c.flash||!c.blink)return
 const s=Math.sign(c.blink)
 g.save();g.translate(x+dx*s,y);g.scale(s,1);g.shadowColor='#41fe88';g.shadowBlur=12
 path(g,'#47ff9a',0,[-21,-6],[1,-6],[1,-16],[23,0],[1,16],[1,6],[-21,6]);g.restore()
}
function trip(g,x,y,c,size=22,color=grey){
 num(g,(Math.abs(c.travel||0)/1000).toFixed(2)+' km',x,y,size,color)
}
export function paintDial(g,c,t,traffic=[]){
 const id=c.model,v=velocity(c),f=effort(c),state=c.stopped?'HOLD':'READY'
 g.save();g.lineJoin='round'
 if(id===4){
  const gold='#efd4a3',rose='#ddae83',rpm=(c.rpm||660)/1000
  rect(g,gradient(g,0,256,'#18141c','#383033','#0e101a','#080c13'),0,0,1024,256)
  for(let s of [-1,1])for(let j=0;j<16;j++){
   let a=j*5.2
   path(g,'#f5c99135',1.6,[512+s*88,176+a*.44],[512+s*250,125+a],[512+s*446,122+a*1.2])
  }
  for(let [x,value,labels,unit] of [[210,v/240,[0,40,80,120,160,200,240],'km/h'],[814,rpm/7,[0,1,2,3,4,5,6,7],'×1000']]){
   g.save();g.translate(x,129);g.scale(1.21,1)
   for(let [r,w,ink] of [[123,2,rose],[119,3,'#fce8b8'],[114,1,'#bd8d5a']])arc(g,0,0,r,ink,w,2.2,7.24)
   dial(g,0,0,110,value,gold,labels,unit)
   g.restore()
  }
  num(g,c.clock||'12:00',512,27,23,gold)
  num(g,v,512,94,92,white,181);num(g,'km/h',512,149,21,gold)
  num(g,'M A Y B A C H',512,198,19,rose,232,600)
  num(g,gearOf(c)==='D'?'D'+(1+(c.gearIndex||0)):gearOf(c),392,102,34,gold)
  num(g,'C',632,102,26,gold);blink(g,c,512,38,115)
  trip(g,512,231,c,18)
  g.restore();return
 }
 rect(g,gradient(g,0,256,...[['#0e2433','#122a3b','#04101c'],['#191c21','#101216','#07090d'],['#060910','#14202f','#070a11'],['#02050d','#0d1726','#02050b']][id]),0,0,1024,256)
 if(id===0){
  const glow=g.createRadialGradient(540,138,7,540,138,316)
  glow.addColorStop(0,'#44dfff63');glow.addColorStop(1,'#0a658000')
  rect(g,glow,0,0,1024,256)
  for(let s of [-1,1])for(let i=0;i<12;i++){
   g.beginPath();g.moveTo(512+s*512,100+i*9);g.quadraticCurveTo(512+s*366,5+i*11,512+s*80,122+i*7)
   g.strokeStyle=i%4===0?'#58bace6b':'#58bace35';g.lineWidth=i%4===0?2:1;g.stroke()
  }
  lane(g,667,70,.89,c,traffic,false)
  num(g,v,499,128,115,white,180,600)
  num(g,'km/h',499,188,22,ice)
  num(g,gearOf(c),384,119,42,mint)
  num(g,state,303,136,21,mint,120,600)
  trip(g,311,171,c,24,white);energy(g,257,194,112,c)
  num(g,'A I T O',505,27,20,'#adc9d8')
  blink(g,c,510,95,124)
 }else if(id===1){
  lane(g,538,40,1.04,c,traffic,true)
  num(g,v,313,110,128,white,201,500)
  num(g,'km/h',314,188,26,grey)
  gears(g,169,51,c,37);energy(g,260,232,502,c)
  num(g,c.stopped?'HOLD':'PLAID',785,96,30,c.stopped?mint:white,172,600)
  trip(g,785,146,c,29,grey)
  for(let k=0;k<10;k++)path(g,'#aab1be',1,[723+k*13,179],[749+k*7,193])
  blink(g,c,514,44,133)
 }else if(id===2){
  for(let [j,col,w] of [[119,'#4d5662',5],[114,'#b6b0a5',3],[104,'#182438',14]])arc(g,512,129,j,col,w,2.23,7.19)
  const E=.23+(f<0?.23:.77)*f
  for(const [a,b,label,col] of [[0,.218,'CHG',mint],[.226,.69,'ECO',ice],[.7,1,'PWR','#ffbd83']]){
   arc(g,512,129,102,col,4,2.23+4.96*a,2.23+4.96*b)
   const t=2.23+(a+b)*2.48
   num(g,label,512+87*C(t),129+87*S(t),16,col)
  }
  for(let j=0;j<51;j++){
   const a=2.23+4.96*j/50
   path(g,'#cbd5de',j%5?1:2,[512+105*C(a),129+105*S(a)],[512+(j%5?110:114)*C(a),129+(j%5?110:114)*S(a)])
  }
  arc(g,512,129,98,'#fff',9,2.19+4.96*E,2.27+4.96*E)
  num(g,v,512,131,99,white,156);num(g,'km/h',512,192,23,grey)
  num(g,gearOf(c),328,126,54,white);num(g,'HYBRID',329,171,20,ice)
  num(g,state,698,114,23,mint);trip(g,696,157,c)
  blink(g,c,512,91,151)
 }else{
  dial(g,241,132,115,.2+f*(f<0?.2:.8),mint,[-20,0,20,40,60,80],'POWER')
  dial(g,783,132,115,v/180,ice,[0,30,60,90,120,150,180],'km/h')
  rr(g,370,30,284,204,10,'#172d48')
  rect(g,'#4fa6dd',378,35,268,3)
  num(g,v,512,101,94,white,191,600);num(g,'km/h',513,157,23,ice)
  num(g,gearOf(c),406,110,40,mint);trip(g,518,203,c,19,grey)
  num(g,state,514,53,19,mint)
  blink(g,c,512,67,111)
 }
 g.restore()
}

// A small rolling vector tile for the in-car displays. Keep world scale consistent
// on the portrait taxi terminal and on each of the wider infotainment screens.
let tile
function getTile(c){
 const x=Math.round(c.x/240)*240,z=Math.round(c.z/240)*240
 if(tile&&x===tile.x&&z===tile.z)return tile
 const known=o=>o.p.some(([u,v])=>Math.abs(x-u)<840&&Math.abs(z-v)<680)
 tile={x,z,ways:roads.filter(known),areas:land.filter(known)}
 return tile
}
function chart(g,c,id,night,x,y,w,h,k){
 if(!Number.isFinite(c.x)||!Number.isFinite(c.z))return
 const {ways,areas}=getTile(c),light=id===1&&!night
 const road=light?'#ffffff':id===0?'#54798b':id===2?'#526175':'#49687e'
 const main=light?'#e4b471':id===0?'#8de5eb':id===2?'#d9b584':'#88cfe9'
 g.save();g.beginPath();g.rect(x,y,w,h);g.clip()
 rect(g,light?'#e4e9ed':id===0?'#112f42':id===2?'#162031':'#102336',x,y,w,h)
 g.translate(x+w*.5,y+h*.55);g.scale(k,k);g.translate(-c.x,-c.z)
 for(const b of areas){
  if(b.p.length<3)continue
  let green=/公园|绿地|花园/.test(b.n)
  path(g,light?green?'#bfdccc':'#d7dee2':green?'#204e4d':'#55728532',0,...b.p)
 }
 g.lineJoin='round';g.lineCap='round'
 for(let w of ways){
  if(w.w<2.8)continue
  path(g,light?'#c6d0d8':'#091a3066',w.w*1.44+2,...w.p)
 }
 for(let w of ways)path(g,w.k==='primary'?main:road,Math.max(2,w.w*1.4),...w.p)
 g.restore()
 g.save();g.beginPath();g.rect(x,y,w,h);g.clip()
 const xx=x+w*.5,yy=y+h*.55
 const used=[],names=new Set()
 for(let way of ways){
  if(!way.n||way.w<3.6||names.has(way.n))continue
  for(const [u,v] of way.p){
   const a=(u-c.x)*k+xx,b=(v-c.z)*k+yy
   if(a<x+82||a>x+w-82||b<y+43||b>y+h-32||Math.hypot(xx-a,yy-b)<108||used.some(([l,t])=>Math.abs(a-l)<160&&Math.abs(b-t)<86))continue
   g.shadowBlur=4;g.shadowColor=light?'#fff':'#061220'
   txt(g,way.n,a,b,23,light?'#556475':'#d2e3ed',142,600);used.push([a,b]);names.add(way.n);break
  }
  if(used.length>=6)break
 }
 g.translate(xx,yy);g.rotate(c.h||0)
 arc(g,0,0,54,light?'#4189ff31':'#80eafa36')
 arc(g,0,0,36,'#ebffffa8',2)
 path(g,white,0,[0,-35],[24,23],[0,12],[-24,23])
 path(g,id===2?'#ffc360':'#1f84ff',0,[0,-27],[17,16],[0,7],[-17,16])
 g.restore()
}
function dock(g,id){
 rect(g,id===1?'#121418':'#080f19',0,424,1024,88)
 num(g,'22.0°',95,471,37,white);num(g,'21.5°',924,471,37,white)
 for(const [i,icon] of [...(id===1?'◈↗♪✳☰':'↗♫✳◉☰')].entries()){
  const x=290+i*110
  rr(g,x-28,441,56,56,id===1?13:27,(id===1?['#50535a','#1974ea','#d53650','#218680','#333944']:['#278dd8','#ff7852','#1b9590','#6e65bb','#3a5265'])[i])
  txt(g,icon,x,468,36,white)
 }
}
export function paintNav(g,name,id,radar,c={},t=0,mode=0){
 const night=mode===2,light=id===1&&!night,title=name||'深圳 · 坂田'
 const v=velocity(c)
 g.save()
 rect(g,'#0b1522',0,0,1024,512)
 if(id===4){
  g.scale(2.34,1)
  rect(g,gradient(g,0,512,'#282634','#100e1e','#20151e'),0,0,438,512)
  num(g,'M E R C E D E S',122,21,15,'#f5dab9',184)
  num(g,c.clock||'12:00',382,21,21,'#fff2e2')
  chart(g,c,2,night,0,41,438,334,1.32)
  rr(g,22,58,394,49,20,'#12161ee8')
  arc(g,51,82,10,'#e5c7ac',3);path(g,'#e5c7ac',3,[58,90],[66,98])
  txt(g,title,231,83,24,white,302)
  for(let [j,label] of ['导航','媒体','舒适','设置'].entries()){
   const x=58+j*108
   arc(g,x,372,31,'#161324');arc(g,x,372,31,'#c69c72',1.8)
   num(g,['⬆','♪','≈','⚙'][j],x,372,27,'#f5dbbd')
   txt(g,label,x,427,19,'#e2d9d8')
  }
  rect(g,'#86674a',0,447,438,1.4)
  num(g,'22.0°',72,480,29);num(g,'AUTO  ·  A/C',219,481,17,'#eac69b');num(g,'22.0°',366,480,29)
 }else if(id===0){
  chart(g,c,id,night,0,0,1024,430,1.18)
  rr(g,22,22,423,84,27,'#0b202feb')
  arc(g,72,64,28,'#38aeea');num(g,'↑',72,62,45)
  txt(g,title,268,64,38,white,285)
  const col=c.stopped?mint:'#72dcff'
  rr(g,23,244,279,158,28,'#0b202fea')
  txt(g,'问界 M9',160,284,34,white,228)
  txt(g,c.stopped?'自动驻车':c.brake?'制动':'纯电   ·   '+gearOf(c),159,339,29,col)
  progress(g,53,372,218,7,Math.abs(effort(c)),col)
  rr(g,887,24,113,50,23,'#0b202feb');num(g,'N   ↑',943,51,27,ice)
  dock(g,id)
 }else if(id===1){
  chart(g,c,id,night,0,0,1024,427,1.02)
  rr(g,24,24,404,70,35,light?'#fffffffa':'#202833')
  arc(g,66,56,14,'#758399',4);path(g,'#758399',4,[76,67],[87,78])
  txt(g,title,249,60,31,light?'#192633':white,292,600)
  rr(g,24,266,302,132,19,light?'#fffffff0':'#202833')
  txt(g,'Model S',177,307,40,light?'#141e2c':white)
  txt(g,'P  L  A  I  D',177,357,26,light?'#576575':ice)
  arc(g,954,69,33,light?'white':'#2d3847');num(g,'N',954,71,26,light?'#29333b':white)
  dock(g,id)
 }else if(id===2){
  chart(g,c,id,night,129,0,895,512,1.48)
  rect(g,'#070e17',0,0,129,512);rect(g,'#bf9e71',126,0,3,512)
  for(let [i,k] of ['地图','媒体','电话','车辆'].entries()){
   if(!i)rr(g,11,18,104,105,16,'#3c5267')
   txt(g,['↗','♪','◌','⚙'][i],64,52+i*120,36,white)
   txt(g,k,65,97+i*120,26,i?'#b8cfde':'#ffe5bc')
  }
  rr(g,158,24,431,76,9,'#0d1927ed')
  txt(g,title,380,64,38,white,372)
  rr(g,824,36,158,56,9,'#0d1927ed')
  num(g,'N    ↑',904,67,29,'#ffe2b0')
  rr(g,435,417,318,68,14,'#0b1726e8')
  txt(g,'深圳市  ·  龙岗区',595,452,30,'#fff3d8')
 }else{
  g.scale(2.5,1)
  chart(g,c,id,night,0,78,410,340,1.31)
  rect(g,'#00609a',0,0,410,78)
  txt(g,'深圳出租',97,39,32,white,173)
  rr(g,235,14,156,50,11,c.taxi?.state===1?'#bd542f':'#187669')
  txt(g,['空车','载客中','结算','停运','停运'][c.taxi?.state||0],314,41,29)
  rr(g,17,97,378,54,9,'#132336e6');txt(g,title,205,124,26,white,341)
  txt(g,v+' km/h',89,467,28,ice)
  txt(g,'¥ '+(c.taxi?.amount||0).toFixed(2),298,467,37,'#ffcc79',188)
 }
 g.restore()
}
