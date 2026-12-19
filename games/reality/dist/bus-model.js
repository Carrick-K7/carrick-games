import {glassTexture} from './glazing.js'
import {prepareFootwell,drawFootwell} from './footwell.js'
import {model,C,S,T,PI,clamp,WHITE,face,patch,box,blob,local,wall,plane} from './geo.js'
import {surface,LIT,refreshTexture,draw,rearPass,software} from './render.js'
import {mats,txt,rect} from './paint.js'
import {worldAt,knuckle} from './dynamics.js'
import {busSpec} from './bus-fleet.js'
export {busSpec}
const {abs,max,min,hypot}=Math,seatZ=-3.51,wx=-.755,wy=1.353,wz=-4.196
const glassBlack=0x10202c,dark=0x111a22,rubber=0x10141a,onyx=0x222c37,gray=0x465360,alu=0xa3b5bc,trim=0xd6e2e5,snow=0xf1f7f8,blue=0x0c74bb,sea=0x16baca,yellow=0xffbf34
const live={},tex={},last={}
function linear(g,h,...colors){
 const q=g.createLinearGradient(0,0,0,h)
 colors.forEach((k,i)=>q.addColorStop(i/(colors.length-1),k));return q
}
function rr(g,color,x,y,w,h,r){g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=color;g.fill()}
function dot(g,x,y,r,color,stroke=0,lo=0,hi=T){
 g.beginPath();g.arc(x,y,r,lo,hi)
 if(stroke){g.strokeStyle=color;g.lineWidth=stroke;g.stroke()}else{g.fillStyle=color;g.fill()}
}
function path(g,color,width,p){
 g.beginPath()
 for(let [x,y] of p)g.lineTo(x,y)
 if(width){g.lineWidth=width;g.strokeStyle=color;g.stroke()}else{g.fillStyle=color;g.fill()}
}
function panel(name,w,h,fn){
 let target
 tex[name]=surface(w,h,(g)=>{fn(g);target=g.canvas},2,1)
 live[name]=target
}
function repaint(name,key,fn){
 if(last[name]===key)return
 last[name]=key;fn(live[name].getContext('2d'));refreshTexture(tex[name],live[name])
}
function drawLED(g,route='M198',destination='天安云谷',interior=false,m=busSpec){
 rect(g,'#060e14',0,0,1024,128)
 const a=interior?'#79fad1':m.code==='S11'?'#ff6941':'#ffb12b',b=interior?'#efffff':m.code==='S11'?'#eaffad':'#ffb12b'
 g.shadowColor=a;g.shadowBlur=10
 txt(g,route,161,61,103,a,290,900)
 txt(g,interior?'下站':'开往',387,63,47,a,108)
 txt(g,destination,726,61,91,b,537,800)
 g.shadowBlur=0
 for(let i=2;i<1024;i+=4)rect(g,'#00000045',i,0,1,128)
 for(let i=2;i<128;i+=4)rect(g,'#00000045',0,i,1024,1)
}
function instruments(g,speed=0,brake=false,front=false,rear=false,mode='自动',blink=0,m=busSpec,pedals){
 const gear=pedals?.gear||(speed<0?'R':front||rear?'N':'D')
 const power=brake?-Math.min(1,Math.abs(speed)/8)*(pedals?.brake??0):pedals?.gas??0
 rect(g,linear(g,256,'#0e1d30','#071321','#000b14'),0,0,1024,256)
 if(m.code==='B7'||m.code==='B8'){
  const lime='#74ffb2',sky='#67c9ff',cold='#203c59'
  rect(g,linear(g,256,'#0b1832','#153656','#060f21'),0,0,1024,256)
  for(const s of [-1,1]){
   const x=s<0?188:836
   const open=s<0?front:rear
   const col=open?'#ffba4d':sky
   rr(g,'#0b2139',x-143,35,286,152,19)
   for(let j=0;j<2;j++){
    const d=j?1:-1,u=x+d*(open?56:27)
    rr(g,col,u-24,52,48,75,7);rr(g,'#102137',u-19,58,38,48,4)
    path(g,'#416283',2,[[u-11,90],[u+7,74]])
   }
   txt(g,(s<0?'前门':'后门')+(open?'已开':'已关'),x,158,27,col,182)
   path(g,blink===s?lime:cold,0,[[512+s*99,32],[512+s*122,32],[512+s*122,20],[512+s*147,40],[512+s*122,60],[512+s*122,48],[512+s*99,48]])
  }
  for(let j=0;j<42;j++)rr(g,j<abs(power)*42?brake?lime:sky:cold,55+j*11,214,8,11,3)
  txt(g,abs(speed).toString(),512,117,141,'#f3ffff',201)
  txt(g,'km/h',512,191,25,sky);txt(g,'BYD   '+m.code,512,32,25,lime)
  txt(g,gear,387,119,57);txt(g,mode,639,119,30,lime,81)
  txt(g,front||rear?'车门联锁':brake?'制动':'READY',765,221,26,front||rear?'#ffba4d':lime,178)
  return
 }
 if(m.brand==='创维'){
  const mint='#68ffd8',blue='#57cbff',dim='#26445c'
  const fill=abs(power)
  rr(g,'#142f49',34,37,274,187,23)
  txt(g,'SKYWORTH',171,69,28,'#e2f0f7',210)
  for(let j=0;j<21;j++)rr(g,j<fill*21?brake?mint:blue:'#2d4a63',59+11*j,108,8,45,3)
  txt(g,brake?'制动回收':'驱动功率',171,188,25,'#a1cee2',179)
  for(let k of [-1,1]){
   const x=512+k*113,y=34
   path(g,blink===k?mint:dim,0,[[x,y-9],[x+25*k,y-9],[x+25*k,y-19],[x+49*k,y],[x+25*k,y+19],[x+25*k,y+9],[x,y+9]])
  }
  txt(g,'READY',512,30,26,mint,164)
  txt(g,''+abs(speed),512,125,144,'#f3ffff',237)
  txt(g,'km/h',512,218,31,blue)
  txt(g,gear,367,119,72,'#f7feff')
  txt(g,mode,658,116,32,mint,91)
  rr(g,'#102b42',721,37,272,187,21)
  for(const [j,open] of (m.single?[front]:[front,rear]).entries()){
   const x=m.single?778:739+j*123,w=m.single?159:111
   rr(g,open?'#ffca4f':'#294862',x,60,w,60,10)
   txt(g,m.single?'车门':j?'后门':'前门',x+w/2,89,32,open?'#201900':'#bbdbe9',95)
  }
  rr(g,'#254b61',744,163,139,18,6);rr(g,mint,744,163,106,18,6)
  txt(g,'76%',933,172,30,'#edffff')
  return
 }
 for(let [x,txt1,scale] of [[156,'POWER',(20+power*(power<0?20:100))/120],[868,'km/h',abs(speed)/100]]){
  const col=x<500?m.mini?'#90d754':'#47ebc2':m.coach?'#ffbb60':'#58cafa'
  dot(g,x,134,116,'#385471',3,2.32,7.11)
  dot(g,x,134,105,'#1c3049',13,2.32,7.11)
  dot(g,x,134,105,col,13,2.32,2.34+4.77*clamp(scale,0,1))
  for(let j=0;j<=40;j++){
   let a=2.32+j*.1197,r=j%4?88:80
   path(g,'#cce6f6',j%4?1.4:3,[[x+r*C(a),134+r*S(a)],[x+96*C(a),134+96*S(a)]])
   if(!(j%8))txt(g,''+(x>500?j*2.5:j*3-20),x+66*C(a),134+66*S(a),17,'#b5d0e9',39)
  }
  const a=2.32+4.78*clamp(scale,0,1)
  path(g,'#fc6d4a',5,[[x,134],[x+89*C(a),134+89*S(a)]])
  dot(g,x,134,15,'#95a7bc');dot(g,x,134,10,'#1a2943')
  txt(g,txt1,x,203,20,col,100)
 }
 txt(g,m.code+'   READY',511,29,21,'#4af6a9',174)
 txt(g,String(abs(speed)),509,113,121,'#f5ffff')
 txt(g,'km/h',510,192,26,'#7ad4ff')
 txt(g,gear,341,94,77,'#dfefff')
 txt(g,mode,341,169,26,'#77e8e0',81)
 for(const [i,label,open] of m.single?[[.5,'车门',front]]:[[0,'前门',front],[1,'后门',rear]]){
  rr(g,open?'#ffc13d':'#18374b',626,65+i*60,90,48,8)
  txt(g,label,671,88+i*60,26,open?'#291a02':'#7ea6b7',78)
 }
 for(let dir of [-1,1]){
  const x=512+dir*115,y=33
  path(g,blink===dir?'#25ff99':'#294254',0,[[x,y-9],[x+23*dir,y-9],[x+23*dir,y-17],[x+46*dir,y],[x+23*dir,y+17],[x+23*dir,y+9],[x,y+9]])
 }
 rr(g,'#27465d',332,221,350,7,3);rr(g,'#57e9a7',332,221,265,7,3)
 txt(g,'76%',708,224,20,'#a3dfde')
}
function terminal(g,route='M198',next='富豪花园',mode='自动',radar,m=busSpec){
 rect(g,'#122738',0,0,512,256)
 rect(g,'#086f91',0,0,512,49)
 txt(g,m.op,105,24,30,'#eaffff',188)
 txt(g,'运营调度',265,24,27,'#c2e4f1')
 txt(g,mode,452,24,27,'#93ffeb')
 if(radar?.width>2)g.drawImage(radar,285,59,213,182)
 else{
  rect(g,'#233d51',285,59,213,182)
  for(let i=0;i<5;i++)path(g,'#31586c',9,[[293,77+32*i],[436,73+32*i],[491,96+32*i]])
  path(g,'#3bc7da',8,[[349,241],[373,159],[439,127],[457,59]])
  dot(g,382,154,13,'#e5feff');dot(g,382,154,9,'#00abdb')
 }
 txt(g,route,141,95,64,'#fff',224,800)
 txt(g,'下一站',141,149,25,'#96cadf')
 txt(g,next,141,202,40,'#85f8d0',253,800)
}
const hex=v=>'#'+v.toString(16).padStart(6,'0')
function flank(g,m){
 const a=hex(m.primary),b=hex(m.secondary),c=hex(m.stripe),w=2048,h=256
 const band=(color,coords)=>path(g,color,0,coords)
 rect(g,a,0,0,w,h)
 if(m.skin==='sky'||m.skin==='apple'){
  rect(g,linear(g,h,'#f6f9f9','#fff','#d5e4e9'),0,0,w,h)
  for(let j=0;j<2;j++){
   g.globalAlpha=j?.72:.29
   for(let x=0;x<w;x+=19){
    const y=155+51*S(x*.008+j)+29*C(x*.049+.4*j)
    rect(g,j?b:a,x,y,19+14*C(x),230-y)
   }
   g.globalAlpha=1
  }
  for(const [x,y,r] of [[1124,53,38],[1180,29,30],[1256,86,37],[1350,64,32],[1736,45,50]]){
   band(b,[[x-r,210],[x-r*.6,y+51],[x,y],[x+r*.5,y+53],[x+r,210]])
   rect(g,b,x-1,y-19,2,57)
   for(let j=0;j<9;j++)rect(g,'#ffffff6e',x-12,99+11*j,24,3)
  }
  g.beginPath();g.moveTo(-3,168);g.bezierCurveTo(615,295,1258,137,2050,174);g.lineTo(2050,258);g.lineTo(-3,258);g.closePath();g.fillStyle=a;g.fill()
  g.beginPath();g.moveTo(0,167);g.bezierCurveTo(615,294,1258,136,2050,173);g.lineWidth=7;g.strokeStyle='#fff';g.stroke()
  rect(g,a,0,0,w,10)
 }else if(m.skin==='east'){
  rect(g,'#f6f7f2',0,0,w,h)
  band(a,[[0,0],[927,0],[461,143],[0,143]])
  band(c,[[564,164],[1147,0],[1290,0],[705,164]])
  band(b,[[853,164],[1448,0],[2048,0],[2048,50],[1292,164]])
  rect(g,a,0,170,w,86);rect(g,b,0,167,w,13)
  rect(g,'#f4f6f7',0,113,786,47)
 }else{
  rect(g,linear(g,h,a,a,b),0,0,w,h)
  band(b,[[0,184],[908,158],[1238,189],[1833,101],[w,99],[w,h],[0,h]])
  band('#f6fbfc',[[0,145],[793,95],[1238,135],[1640,12],[1730,4],[1256,172],[815,122],[0,161]])
  band('#b5d7ec',[[0,164],[797,126],[1231,175],[1165,180],[803,140],[0,176]])
  band('#ffffff',[[1502,0],[1590,0],[1263,116]])
 }
 for(let j=0;j<11;j++){
  const x=j*w/10
  rect(g,'#06142758',x,0,1.6,255);rect(g,'#ffffff4b',x+2,0,1.4,255)
  rr(g,'#122b3c',x+17,31,26,9,4);rr(g,'#adbac4',x+19,33,21,4,3)
 }
 for(const x of [1758,1914])for(let j=0;j<14;j++){
  rect(g,'#0e273ec9',x,112+6*j,115,3.7);rect(g,'#eef9ff59',x,116+6*j,115,1.6)
 }
 rect(g,linear(g,244,'#00000020','#ffffff00','#00000000','#101a3446'),0,0,w,h)
}
function operator(g,m){
 const dark=m.skin==='trunk'||m.skin==='express',ink=dark?'#fff':'#08467e'
 rect(g,dark?hex(m.primary):'#f5fafb',0,0,512,128)
 dot(g,58,63,45,dark?'#fff':'#0973ba')
 path(g,dark?hex(m.primary):'#fff',0,[[16,78],[49,33],[80,33],[46,78]])
 path(g,dark?hex(m.secondary):'#25ad91',0,[[42,92],[78,50],[101,50],[69,92]])
 txt(g,m.op,308,42,57,ink,364,900)
 txt(g,m.english,307,96,25,ink,363,800)
}
function marque(g,m){
 const sky=m.brand==='创维'
 const grad=linear(g,128,'#909aab','#ffffff','#dee6ee','#7a8997','#f4f9ff')
 rect(g,'#11202d',0,0,512,128)
 if(!sky&&m.code[0]!=='B'){
  g.beginPath();g.ellipse(256,64,213,58,0,0,T);g.strokeStyle=grad;g.lineWidth=9;g.stroke()
 }
 txt(g,sky?'SKYWORTH':'B Y D',256,60,sky?85:100,grad,sky?498:325,900)
}
function livery(g,m){
 rect(g,'#0c2333',0,0,512,128)
 txt(g,m.model,256,61,61,'#dfecf5',488,700)
}
function license(g,m,route){
 // Fictional plates identify the selected service without tracking a real vehicle.
 let n=1
 for(let t of m.model+route)n=(n*37+t.charCodeAt(0))%100000
 rect(g,'#09202c',0,0,512,128)
 rr(g,'#2ed581',4,4,504,120,12);rr(g,'#ffd045',4,4,119,120,11)
 txt(g,'粤B',65,61,82,'#161e21',100,800)
 txt(g,'· '+String(n).padStart(5,'0').split('').join(' ')+' D',310,61,93,'#122320',364,800)
}
function configure(m,route){
 repaint('plate',m.model+route,g=>license(g,m,route))
 repaint('body',m.key,g=>flank(g,m));repaint('emblem',m.key,g=>operator(g,m))
 repaint('badge',m.brand+m.code,g=>marque(g,m));repaint('busNo',m.model,g=>livery(g,m))
 repaint('boss',m.brand,g=>{rect(g,'#162128',0,0,256,64);txt(g,m.brand==='创维'?'SKYWORTH':'B Y D',128,30,54,'#dae6ee',225)})
 repaint('controls',''+m.single,g=>switches(g,m))
}
function switches(g,m){
 rect(g,'#1f2832',0,0,512,128)
 ;[m.single?'开门':'前门',m.single?'关门':'后门','报站','照明','雨刮','除雾'].forEach((name,i)=>{
  const x=7+84*i
  rr(g,'#03080d',x,3,76,119,9)
  rr(g,i<2?'#20676d':'#364657',x+4,9,67,93,6)
  txt(g,name,x+37,54,22,'#e5f7ff',60)
  rect(g,i<2?'#7cffe8':'#93b4bf',x+27,82,19,4)
  rect(g,'#667883',x+6,9,61,3)
 })
}
function textureSet(m,route,end,next){
 panel('line',1024,128,g=>drawLED(g,route,end,false,m))
 panel('next',1024,128,g=>drawLED(g,route,next,true,m))
 panel('dial',1024,256,g=>instruments(g,0,true,false,false,'手动',0,m))
 panel('screen',512,256,g=>terminal(g,route,next,'手动',null,m))
 for(let s of [-1,1])panel('mirror'+s,128,256,g=>{
  rect(g,linear(g,256,'#abd4e6','#c8e6f7','#788989','#4a535f','#5f6870'),0,0,128,256)
  path(g,'#d3dfd8',2,[[55,117],[s<0?100:6,256]])
 })
 panel('body',2048,256,g=>flank(g,m))
 panel('emblem',512,128,g=>operator(g,m))
 panel('badge',512,128,g=>marque(g,m))
 panel('busNo',512,128,g=>livery(g,m))
 panel('controls',512,128,g=>switches(g,m))
 panel('boss',256,64,g=>{rect(g,'#162128',0,0,256,64);txt(g,m.brand==='创维'?'SKYWORTH':'B Y D',128,30,54,'#dae6ee',225)})
 tex.door=surface(256,64,g=>{
  rect(g,'#ffc934',0,0,256,64)
  txt(g,'注意安全  请勿倚靠',128,30,27,'#2c271b',240)
 })
 panel('plate',512,128,g=>license(g,m,route))
 tex.glass=surface(512,256,(g,w,h)=>{
  rect(g,linear(g,h,'#385d7fcc','#789dc1c9','#344e63c2','#112632bf','#0c2335ba'),0,0,w,h)
  for(let j=0;j<25;j++){
   let x=22*j,y=94+25*S(j*5)+18*C(j*.9)
   path(g,'#14263129',0,[[x,y],[x+19,y-8],[x+19,256],[x,256]])
   for(let k=0;k<4;k++)for(let u=0;u<2;u++)rect(g,'#eafdff10',x+4+9*u,y+12*k,4,8)
  }
  path(g,'#ceeefc28',0,[[18,0],[142,0],[69,256],[0,256]])
  path(g,'#e4fbff18',0,[[196,0],[209,0],[131,256],[114,256]])
 },4)
 tex.clear=surface(128,256,(g,w,h)=>rect(g,linear(g,h,'#2860869c','#6896ba6e','#56708358','#0a25325c'),0,0,w,h),4)
 tex.cabPane=glassTexture(0);tex.sidePane=glassTexture(1)
 tex.vent=surface(256,128,(g,w,h)=>{
  rect(g,'#172632',0,0,w,h)
  for(let i=0;i<128;i+=12){
   rect(g,'#5a6773',0,i,w,4);rect(g,'#a8b2b7',0,i,w,1)
  }
  for(let x of [45,126,207])rect(g,'#2b3d4c',x,0,4,128)
 })
 tex.reader=surface(256,256,g=>{
  rect(g,'#121d2c',0,0,256,256)
  rr(g,'#087f8d',15,13,226,77,6)
  txt(g,'深圳通',126,48,47,'#e6ffff',216)
  txt(g,'请刷卡 / 扫码',128,205,26,'#abced6',215)
  for(let i=0;i<3;i++)dot(g,133,165,16+11*i,'#a3ffe0',5,PI*1.19,PI*1.81)
  dot(g,133,165,6,'#b8ffe8')
 },2)
 for(let j=-1;j<=1;j++)tex['gear'+j]=surface(32,32,g=>txt(g,['R','N','D'][j+1],16,15,24,'#ffffff',28),2)
 tex.grate=surface(256,256,g=>{
  rect(g,'#273338',0,0,256,256)
  for(let i=0;i<4;i++){
   let x=64+128*(i%2),y=64+128*(i>>1)
   dot(g,x,y,58,'#0b171f');dot(g,x,y,57,'#899b9f',3)
   for(let j=0;j<10;j++){
    let a=j*T/10
    path(g,'#566773',0,[[x,y],[x+51*C(a),y+51*S(a)],[x+52*C(a+.45),y+52*S(a+.45)]])
   }
   dot(g,x,y,14,'#93a5ac')
   for(let j=0;j<5;j++)dot(g,x,y,19+7*j,'#131f26',2)
  }
 })
}

// Cylindrical tube between arbitrary 3D points, with a metallic highlight.
function tube(a,b,r,c,n=6,r2=r){
 let x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=hypot(x,y,z)
 x/=l;y/=l;z/=l
 let d=hypot(x,z),u=d?[z/d,0,-x/d]:[1,0,0],v=[y*u[2],z*u[0]-x*u[2],-y*u[0]]
 const at=(p,r,t)=>p.map((q,i)=>q+r*(C(t)*u[i]+S(t)*v[i]))
 for(let i=0;i<n;i++){
  const t=i*T/n,q=t+T/n
  face(at(a,r,t),at(b,r2,t),at(b,r2,q),at(a,r,q),c,0,.815+.19*C(t+.56))
 }
}
function bar(p,r,c,n=6){for(let i=1;i<p.length;i++)tube(p[i-1],p[i],r,c,n)}
// Rounded rectangular cross sections swept through height.
function cowl(x,z,layers,r,clr,n=4){
 const rings=layers.map(([y,w,d])=>Array.from({length:4*(n+1)},(_,i)=>{
  const t=Math.floor(i/(n+1)),a=t*PI/2+(i%(n+1))*PI/(2*n)
  const k=min(w/2,d/2,r)
  return [x+(t===0||t===3?1:-1)*(w/2-k)+k*C(a),y,z+(t<2?1:-1)*(d/2-k)+k*S(a)]
 }))
 for(let k=0;k<rings.length;k++)for(let i=0;i<rings[k].length;i++){
  const j=(i+1)%rings[k].length,a=rings[k][i],b=rings[k][j]
  if(k){
   const light=(layers[k][3]||1)*(.85+.135*S(i*T/rings[k].length+.41))
   face(a,b,rings[k-1][j],rings[k-1][i],clr,0,light)
  }
  if(k===0||k===rings.length-1)face(a,b,[x,a[1],z],null,clr,0,k?1:.53)
 }
}
function pad(x,y,z,w,h,d,c,b=.018,n=2){
 b=min(w*.34,d*.34,h*.4,b)
 cowl(x,z,[[y-h/2,w-2*b,d-2*b],[y-h/2+b,w,d,.76],[y+h/2-b,w,d],[y+h/2,w-2*b,d-2*b,1.13]],b*1.5,c,n)
}
// The axle centres and passenger apertures are constructed independently.
// In both 7-metre designs the front wheel is ahead of the entry step.
const roofY=m=>m.H-(m.coach?.166:m.mini?.279:.314)
const doorY=m=>m.coach?2.78:m.mini?2.395:2.496
const beltY=m=>m.coach?1.585:m.mini?1.115:1.245
const frameEnd=m=>m.L-(m.mini?.235:.278)
const glassTop=m=>roofY(m)-.26
function intervals(start,end,holes,fn){
 let z=start
 for(const [a,b] of holes.sort((a,b)=>a[0]-b[0])){
  if(a>z+.002)fn(z,min(end,a))
  z=max(z,b)
 }
 if(z<end-.002)fn(z,end)
}
function sidePanels(m,s,glass=false){
 const {L,W,H,front,rear,radius:R,coach,mini}=m,Q=frameEnd(m),belt=beltY(m),high=glassTop(m),Y=roofY(m),arch=R+.099
 const gaps=s===1?m.doors.map(o=>[o.z-o.width/2,o.z+o.width/2]):[]
 const base=s*W,open=.203
 const uv=(z,y)=>[s*(W-.017*max(0,1-(y-open)/.13)),y,z,.002+.996*(z+Q)/(2*Q),.003+.994*(belt-y)/(belt-open)]
 const holes=[...gaps,...[front,rear].map(z=>[z-arch,z+arch])]
 const pane=(x,z,w,y,h,c,id=0)=>wall(x*s,y,z,w,h,-s*PI/2,c,id)
 if(!glass){
  intervals(-Q,Q,holes,(a,b)=>{
   patch(uv(a,belt),uv(b,belt),uv(b,open),uv(a,open),tex.body,WHITE,s>0?1:.96)
   box(s*(W-.05),(belt+open)/2,(a+b)/2,.048,belt-open,b-a,0x798998)
   box(s*(W-.029),open-.016,(a+b)/2,.044,.045,b-a,rubber,true)
   if(coach&&b-a>1.4){
    for(let j=0;j<Math.floor(b-a);j++){
     const z=a+(b-a)*(j+.5)/Math.floor(b-a)
     pane(W+.004,z,.164,1.264,.038,onyx)
     pane(W+.006,z,.124,1.263,.015,alu)
     pane(W+.005,z,.93,1.38,.012,gray)
    }
   }
  })
  for(const z of [front,rear]){
   const rim=(a,r,x=W+.009)=>[s*x,R+.014+r*S(a),z+r*C(a)]
   for(let i=0;i<26;i++){
    const a=i*PI/26,b=(i+1)*PI/26,p=rim(a,arch),q=rim(b,arch)
    patch(uv(p[2],belt),uv(q[2],belt),uv(q[2],q[1]),uv(p[2],p[1]),tex.body)
    face(rim(a,arch+.002),rim(b,arch+.002),rim(b,arch-.046),rim(a,arch-.046),0x1e2c36,0,.86+.14*S(a))
    face(rim(a,arch-.046),rim(b,arch-.046),rim(b,arch-.046,W-.432),rim(a,arch-.046,W-.432),rubber)
   }
   for(let k of [-1,1]){
    box(s*(W-.025),(.183+R)/2,z+(arch-.021)*k,.049,R-.14,.044,onyx)
    box(s*(W-.233),.315,z+(arch-.032)*k,.404,.36,.024,rubber)
   }
   box(s*(W-.442),R+.29,z,.042,R*1.45,arch*2,dark,true)
   box(s*(W-.25),2*R+.142,z,.469,.08,arch*2,0x707d88,true)
  }
 }
 intervals(-Q,Q,gaps.map(q=>q.slice()),(left,right)=>{
  const n=max(1,Math.round((right-left)/(mini?1.4:coach?1.65:1.575))),d=(right-left)/n
  for(let j=0;j<n;j++){
   const a=left+j*d,z=a+d/2,driver=s<0&&j===0,y=driver?1.16:belt
   if(glass){
    if(d>.08)pane(W-.023,z,d-.012,(y+high)/2,high-y,WHITE,tex.glass)
    continue
   }
   for(let u of j?[a+d]:[a,a+d])box(s*(W-.038),(high+y)/2,u,.078,high-y+.053,.072,glassBlack,true)
   box(s*(W-.04),y,z,.081,.102,d,glassBlack,true)
   if(driver&&coach)box(s*(W-.04),(belt+y)/2,z,.081,belt-y,d,glassBlack)
   if(d<.28)continue
   if(driver||(!coach&&m.code!=='S7')){
    const split=driver?high-.49:high-.338
    box(s*(W-.023),split,z,.054,.041,d,glassBlack)
    box(s*(W-.025),driver?(y+high)/2:(split+high)*.5,z+.047,.051,driver?high-y:high-split,.032,glassBlack)
    box(s*(W-.053),split-.029,z,.013,.023,d-.05,alu)
   }else if(coach)pane(W-.009,z,d,high-.068,.136,onyx)
   if(j%2===1&&d>.59){
    box(s*(W-.084),y+.37,a+.092,.042,.168,.044,0x902f26)
    box(s*(W-.085),y+.43,a+.092,.059,.042,.091,0xf25343)
   }
  }
 })
 if(glass)return
 const top=Y+.027
 box(s*(W-.046),(Y+high)/2-.02,0,.093,Y-high+.092,2*Q,glassBlack,true)
 box(s*(W-.043),top-.054,0,.093,.181,Q*2,m.primary,true)
 box(s*(W-.024),top-.14,0,.056,.022,Q*2,alu)
 if(s>0)for(const door of m.doors){
  const t=doorY(m);box(W-.039,(t+high)/2,door.z,.084,max(.06,high-t+.07),door.width,glassBlack,true)
 }
 const az=mini?.002:-1.145,size=mini?1:1.55
 if(s<0||!mini)pane(W+.012,az,size,belt-.291,size*.218,WHITE,tex.emblem)
 const rearZ=mini?-.08:rear+(Q-rear)*.7
 if(!mini||s<0)pane(W+.016,mini?-.02:rearZ,mini?.755:.98,mini?.453:belt-.29,.2,WHITE,tex.busNo)
 if(s>0){
  const z=mini?(m.single?1.04:-.214):front+.21,w=mini?1.122:1.53
  const y=m.code==='B7'?doorY(m)+.142:high-.193
  box(W-.041,y,z,.093,m.code==='B7'?.237:.342,w+.071,glassBlack)
  pane(W+.014,z,w,y,m.code==='B7'?.191:.251,WHITE,tex.line)
 }
 for(let z of [-Q+.08,front+arch+.15,rear-arch-.12,Q-.1]){
  if(gaps.some(([a,b])=>a-.095<z&&z<b+.095)||min(abs(z-front),abs(z-rear))<arch)continue
  pane(W+.008,z,.134,.42,.061,onyx);pane(W+.011,z,.095,.42,.034,0xffb038,LIT)
 }
}
// Quarter-round shoulders flow into the bowed windshield and front corner pillars.
function endBand(m,s,y0,y1,col,id=0){
 const Q=frameEnd(m),rad=m.L-Q-.049,h=m.W-rad
 const pts=[]
 for(let i=0;i<=10;i++){
  const a=(1-i/10)*PI/2;pts.push([-h-rad*S(a),Q+rad*C(a),.81+.15*C(a)])
 }
 for(let i=1;i<22;i++){
  const f=i/11-1;pts.push([h*f,m.L-.049*f*f,1-.04*f*f])
 }
 for(let i=0;i<=10;i++){
  const a=i*PI/20;pts.push([h+rad*S(a),Q+rad*C(a),.84+.12*C(a)])
 }
 const vertex=([x,z],y,v)=>[x,y,s*z,.5+s*x/(m.W*2),v]
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i]
  patch(vertex(a,y1,0),vertex(b,y1,0),vertex(b,y0,1),vertex(a,y0,1),id,col,a[2])
 }
}
function frontLight(m,s){
 const e=m.W-.305,f=-m.L,sky=m.brand==='创维',k=m.code.startsWith('K')
 if(k){
  local(s*e,.669,f+.013,-s*.136,()=>{
   pad(0,0,0,.278,.643,.092,0x09121e,.047,5)
   for(let [j,y] of [.199,-.002,-.198].entries()){
    const w=j===2?.068:.088
    blob(0,y,-.046,w+.017,w+.017,.033,0xb7c4cc,20,8)
    blob(0,y,-.066,w,w,.026,0x293842,16,6)
    blob(0,y,-.074,w*.68,w*.68,.026,j===2?0xffae2a:0xc6efff,16,6)
    wall(0,y+.023,-.102,w,.018,PI,j===2?0xffb13a:0xffffff,LIT)
   }
   bar([[s*.108,.278,-.053],[s*.11,.131,-.058],[s*.102,-.241,-.059]],.008,0xeaeeef)
  })
 }else if(m.coach){
  local(s*(e-.035),.786,f+.013,-s*.118,()=>{
   const rim=(a,r,z)=>[s*(.171*C(a)*r+.103*S(a)),.33*S(a)*r,z]
   for(let i=0;i<32;i++){
    const a=i*T/32,b=(i+1)*T/32
    face(rim(a,1,-.032),rim(b,1,-.032),rim(b,.919,-.048),rim(a,.919,-.048),alu)
    face(rim(a,.919,-.048),rim(b,.919,-.048),[0,0,-.049],null,glassBlack)
   }
   for(let j of [-1,1]){
    blob(s*j*.043,.128*j,-.049,.095,.096,.021,alu,16,6)
    blob(s*j*.043,.128*j,-.058,.071,.071,.021,0x496373,16,6)
    wall(s*j*.043,.128*j,-.082,.086,.032,PI,0xeaffff,LIT)
   }
   box(-.04*s,-.39,0,.254,.063,.11,rubber);wall(-.04*s,-.39,-.059,.155,.035,PI,0xf3feff,LIT)
  })
 }else{
  const sign=s*e
  local(sign,.822,f+.011,-s*.16,()=>{
   pad(-s*.032,.002,0,.506,sky?.303:.177,.093,glassBlack,.042,4)
   for(let j of [-1,1]){
    blob(j*.113,0,-.046,.07,.065,.03,alu,14,7)
    blob(j*.113,0,-.072,.051,.047,.023,0x265273,14,6)
    wall(j*.113,.002,-.097,.066,.017,PI,0xe0ffff,LIT)
   }
   wall(-s*.037,.07,-.053,.431,.018,PI,snow,LIT)
   if(m.relative){
    bar([[-s*.34,.138,-.06],[-s*.18,.108,-.075],[s*.176,.108,-.081],[s*.216,.045,-.076],[s*.216,-.137,-.071]],.012,snow)
    for(let j=0;j<3;j++)wall(-s*(.15-j*.103),-.103,-.066,.08,.017,PI,0xffbe51,LIT)
   }else if(sky){
    bar([[s*.17,.113,-.074],[s*.211,.244,-.079],[s*.21,.293,-.074]],.016,snow)
    bar([[s*.166,-.109,-.079],[-s*.257,.114,-.077],[-s*.387,.118,-.074]],.014,alu)
   }
   pad(s*.039,-.419,0,.234,.144,.106,onyx,.026)
   wall(s*.039,-.403,-.056,.174,.029,PI,0xebfcff,LIT)
  })
 }
}
function ends(m,glass=false){
 const {L,W,H,primary:p,secondary:b,coach}=m,Y=roofY(m),k=m.code.startsWith('K')
 const paint=m.skin==='sky'||m.skin==='apple'?snow:p
 for(const s of [-1,1]){
  const bottom=s===1?beltY(m):1.105+m.lift,top=Y-.341
  if(glass){endBand(m,s,bottom,top,WHITE,s>0?tex.glass:tex.clear);continue}
  const band=(a,z,c)=>endBand(m,s,a,z,c)
  band(.176,.219,rubber);band(.219,.497,b)
  band(.497,.538,m.skin==='east'?snow:alu);band(.538,.751,paint)
  band(.751,bottom-.115,k?p:s===-1&&!coach?glassBlack:paint)
  band(bottom-.115,bottom,glassBlack)
  band(top,Y-.041,glassBlack);band(Y-.041,Y+.047,p)
  for(const t of [-1,1]){
   const x=W-.175
   bar([[t*(W-.023),bottom,s*frameEnd(m)],[t*(W-.023),top,s*frameEnd(m)]],.035,onyx)
   box(t*x,(top+bottom)/2,s*(L-.082),.136,top-bottom+.044,.089,glassBlack)
   box(t*(x-.064),(top+bottom)/2,s*(L-.06),.038,top-bottom+.011,.061,0x394452)
   box(t*(W-.225),Y-.104,s*(L-.015),.092,.035,.042,s<0?0xffad20:0xf53428)
  }
  box(0,Y-.184,s*(L-.195),W*1.664,.345,.2,glassBlack,true)
  wall(0,Y-.192,s*(L+.01),W*1.515,.266,s<0?PI:0,WHITE,tex.line)
  wall(0,.409,s*(L+.019),.476,.138,s<0?PI:0,WHITE,tex.plate)
 }
 if(glass)return
 const faceZ=-L-.009
 if(k){
  for(const s of [-1,1]){
   for(let j of [0,1])bar([[0,.667+j*.054,faceZ],[.36*s,.692+j*.054,faceZ],[.737*s,.827+j*.046,-L+.014]],j?.025:.013,j?0xe2eef2:alu)
   bar([[.74*s,.824,-L+.017],[.74*s,.51,-L+.019],[.492*s,.32,faceZ]],.018,0x1c4673)
  }
  wall(0,.853,faceZ,.417,.122,PI,WHITE,tex.badge)
 }else if(coach){
  wall(0,.938,faceZ,.56,.142,PI,WHITE,tex.badge)
  for(let s of [-1,1])bar([[0,.733,faceZ],[s*.388,.751,faceZ],[s*.689,.884,-L+.009]],.022,alu)
 }else{
  wall(0,.863,faceZ,m.brand==='创维'?.519:.421,.102,PI,WHITE,tex.badge)
  for(let z of [.728,.766])wall(0,z,faceZ,1.614,.014,PI,alu)
 }
 wall(0,.293,faceZ,1.174,.063,PI,WHITE,tex.vent)
 wall(0,beltY(m)-.35,L+.014,.926,.226,0,WHITE,tex.badge)
 wall(0,.593,L+.008,1.521,.139,0,WHITE,tex.vent)
 for(let s of [-1,1]){
  frontLight(m,s)
  local(s*(W-.226),.789,L-.038,-s*.23,()=>{
   pad(0,0,0,.22,.779,.113,0x3c1d27,.047)
   for(let j=0;j<4;j++){
    const y=.266-.171*j
    wall(0,y,.061,.169,.146,0,[0xd31c2c,0xad1822,0xff7017,0xe5ecec][j])
    for(let k=-1;k<2;k++)wall(0,y+k*.034,.066,.132,.012,0,[0xff5f5d,0xef303c,0xff9942,0xe6e9df][j],LIT)
   }
  })
  const x=s*.47,dy=m.lift
  bar([[x+.176,1.057+dy,-L-.022],[x+.208,1.158+dy,-L-.027],[x-.115,1.233+dy,-L-.028]],.012,rubber)
  tube([x-.394,1.26+dy,-L-.029],[x+.385,1.211+dy,-L-.029],.012,onyx)
 }
 if(k)box(.08,(Y+.764)/2,-L-.006,.025,Y-1.425,.026,glassBlack)
 box(0,(Y+beltY(m)-.34)/2,L,.042,Y-beltY(m)-.34,.02,glassBlack)
}
function roof(m){
 const {W,L,H,primary:p}=m,Y=roofY(m),len=L*2,w=2*W,size=m.mini?3.08:m.coach?4.73:5.62
 const tint=m.code[0]==='B'?p:0xe2e8ec
 cowl(0,0,[[Y-.075,w-.009,len-.161],[Y+.009,w-.028,len-.19],[Y+.064,w-.187,len-.329,1.07],[Y+.079,w-.36,len-.53,1.09]],.24,p,7)
 const y=Y+.07
 cowl(0,.126,[[y,w-.619,size+.421],[y+.042,w-.558,size+.458],[H-.049,w-.652,size+.224,1.1],[H-.009,w-.808,size,1.13]],.186,tint,5)
 plane(0,H-.006,-size*.208,1.288,size*.42,WHITE,tex.grate)
 plane(0,H-.006,size*.249,1.328,size*.409,WHITE,tex.grate)
 for(let s of [-1,1]){
  wall(s*(W-.281),(H+y)/2,.126,size-.25,(H-y)*.49,PI*.5,WHITE,tex.vent,.9,6)
  box(s*.698,H-.005,.133,.03,.01,size-.22,alu)
  pad(0,y+.039,s*(L-.947),.94,.078,.625,0xadbcc3,.025)
  plane(0,y+.08,s*(L-.947),.787,.451,0x344954)
 }
 for(let z of [-.208,0,.208])box(0,H-.01,z,1.495,.011,.018,0x8393a0)
}
function leaf(m,d,s){
 const len=d.width/d.count,top=doorY(m),z=s*len/2,h=top-.293
 for(let t of [-1,1])box(0,.293+h/2,z+(len/2-.023)*t,.058,h,.047,rubber,true)
 for(let [y,dy] of [[.357,.123],[1.229,.096],[top-.07,.14]])box(0,y,z,.061,dy,len,glassBlack,true)
 wall(0,.301+h/2,z,len-.041,h-.094,PI/2,WHITE,tex.clear)
 for(let t of [-1,1])wall(.034*t,1.228,z,len-.055,.081,-t*PI/2,WHITE,tex.door)
 bar([[-.017,1.373,z],[-.076,1.373,z],[-.076,1.076,z],[-.017,1.076,z]],.014,yellow)
 for(let y of [.51,top-.21])box(-.032,y,z*.24,.055,.093,.121,gray)
 box(0,.294,z,.069,.032,len,rubber)
 if(d.type==='swing'){
  box(-.069,1.003,.057,.068,1.385,.077,0x304353)
  for(let y of [.49,1.619])box(-.127,y,.052,.188,.059,.074,alu)
 }
}
export function doorPose(m,d,i,t){
 const s=d.count===1?1:i?1:-1,u=t*t*(3-2*t),z=d.z-d.width*s*.5,x=m.W-.031
 if(d.type==='slide')return [x+.154*clamp(u*4,0,1),z-s*d.width*.48*clamp((u-.13)/.87,0,1),0]
 if(d.type==='swing')return [x+.181*S(min(1,u*2)*PI*.5),z+d.width*.95*u,-.22*S(u*PI)]
 return [x,z,s*u*1.504]
}
function citySeat(style,x,y,z,a=0,reserved=false){
 local(x,y,z,a,()=>{
  const col=reserved?0xd58828:style[0],up=reserved?0xf5af43:style[1]
  box(0,.208,0,.057,.417,.185,alu)
  pad(0,.43,0,.4,.105,.419,col,.04,1)
  pad(0,.484,-.019,.355,.044,.356,up,.021,1)
  const p=(t,s,h,w,d)=>[w*t,h,.124+h*.114+s*d]
  for(let t of [-1,1]){
   face(p(-1,t,.471,.191,.036),p(1,t,.471,.191,.036),p(1,t,.906,.177,.028),p(-1,t,.906,.177,.028),col)
   face(p(t,-1,.471,.191,.036),p(t,1,.471,.191,.036),p(t,1,.906,.177,.028),p(t,-1,.906,.177,.028),up)
   face(p(-1,t*1.044,.536,.147,.036),p(1,t*1.044,.536,.147,.036),p(1,t*1.044,.821,.146,.033),p(-1,t*1.044,.821,.146,.033),up)
  }
  box(0,.908,.227,.356,.017,.058,col)
  bar([[-.116,.908,.225],[-.116,.981,.231],[-.082,1.002,.234],[.082,1.002,.234],[.116,.981,.231],[.116,.908,.225]],.014,yellow,5)
 })
}
function coachSeat(x,y,z,m){
 const upholstery=m.code==='S11'?0x265581:0x294968
 const panel=m.code==='S11'?0x427fb4:0x496c91
 box(x,y+.214,z,.168,.424,.127,gray)
 pad(x,y+.444,z,.423,.126,.46,upholstery,.041)
 pad(x,y+.514,z-.011,.386,.041,.395,panel,.019)
 cowl(x,z+.17,[[y+.464,.427,.125],[y+.94,.434,.132],[y+1.11,.367,.147]],.058,upholstery,3)
 pad(x,y+1.101,z+.169,.335,.171,.179,panel,.036)
 pad(x,y+1.112,z+.164,.284,.142,.196,0xeaf1ea,.021)
 box(x,y+.829,z+.249,.305,.204,.016,panel)
 for(let s of [-1,1]){
  box(x+s*.21,y+.636,z,.023,.046,.389,dark)
  tube([x+s*.21,y+.63,z+.173],[x+s*.21,y+.451,z+.173],.014,alu)
 }
 bar([[x-.181,y+.538,z-.073],[x+.164,y+.538,z+.004],[x+.183,y+.993,z+.105]],.012,rubber,4)
 box(x+.179,y+.549,z-.021,.039,.051,.035,0xb33137)
}
function saloon(m){
 const style=({B7:[0x529ed1,0x89cce8],B8:[0x2578b8,0x6aafd3],S7:[0x2b7295,0x61a7b9],S8:[0x35699d,0x4f8bbc],S10:[0x246090,0x649bc1]})[m.code]||[0x2375a7,0x438fc5]
 const seat=(...args)=>citySeat(style,...args)
 const {L,W,coach,mini,mid,doors,front,rear,radius:R}=m,Y=roofY(m)-.303,Q=frameEnd(m),deck=coach?1.127:.331
 const gap=coach?.304:.211,guard=-L+2.042
 const holes=doors.map(d=>[d.z-d.width/2,d.z+d.width/2])
 const floor=(x,w,y,z,len)=>{
  const bottom=y>.75?y-.103:.204
  box(x,(y+bottom)/2,z,w,y-bottom,len,0x394957,true)
  plane(x,y+.003,z,w,len,coach?0x37455c:0x60717d)
 }
 floor(0,1.32,coach?.816:.327,0,2*Q+.098)
 for(let s of [-1,1]){
  let w=W-.716
  intervals(-Q,Q,[...[front,rear].map(z=>[z-R-.096,z+R+.096]),...(s>0?holes:[])],
   (a,b)=>floor(s*(.661+w/2),w,coach?.81:.327,(a+b)/2,b-a))
  for(let z of [front,rear]){
   box(s*(W-.443),R+.245,z,.033,R*2-.007,2*R+.15,0x4c5968,true)
   for(let sign of [-1,1])box(s*(W-.244),R+.154,z+sign*(R+.078),.407,R*2-.031,.032,0x596678,true)
   box(s*(W-.26),2*R+.153,z,.448,.087,2*R+.192,0x5b7085,true)
  }
  const len=coach?2*Q-2.11:2*Q-.26,z=coach?.984:0
  box((W-.166)*s,Y-.096,0,.197,.176,Q*2,0x86939f,true)
  box((W-.327)*s,Y-.033,z,.389,.203,len,0xd4dfe3,true)
  plane((W-.535)*s,Y-.144,z,.081,len-.116,0xf2f9ff,LIT)
  plane((W-.31)*s,Y-.144,z,.157,len-.117,WHITE,tex.vent,1,19)
  if(coach){
   box((W-.413)*s,Y-.361,z,.69,.068,len,0x96a7b3,true)
   box((W-.764)*s,Y-.33,z,.038,.122,len,0xc7d5de,true)
   for(let x=-Q+2.48;x<Q;x+=1.51)tube([s*(W-.71),Y-.34,x],[s*(W-.71),Y,x],.014,alu)
  }else box(.449*s,.333,-.27,.021,.004,2*Q-.564,0xeae7bb)
 }
 box(0,Y+.087,0,2*W-.156,.151,2*Q+.34,trim,true)
 plane(0,Y,0,1.377,2*Q+.321,0xdce3e7)
 box(0,.871,L-.197,2*W-.286,1.199,.136,0x596f7b)
 for(let [i,{z,width}] of doors.entries()){
  const t=doorY(m)
  box(W-.16,.261,z,.236,.124,width,0x354047,true)
  box(W-.12,.329,z,.118,.013,width,yellow)
  for(let s of [-1,1]){
   box(W-.042,(t+.305)/2,z+s*(width/2+.019),.079,t-.273,.051,dark)
   tube([W-.159,.321,z+s*(width/2+.023)],[W-.159,t-.055,z+s*(width/2+.023)],.018,coach||m.single?alu:yellow)
  }
  box(W-.132,t-.041,z,.229,.14,width+.131,onyx,true)
  if(coach){
   for(let j=0;j<4;j++){
    const h=.33+(j+1)*((i?deck:.82)-.33)/4,x=W-.27-.192*j
    box(x,(h+.201)/2,z,.192,h-.201,width,0x4f5e69)
    box(x+.081,h+.005,z,.032,.013,width,yellow)
   }
  }else{
   plane(W-.345,.334,z,.538,width,0x646a70)
   for(let k=-3;k<=3;k++)box(W-.154,.341,z+k*.126,.065,.005,.031,onyx)
  }
 }
 if(coach){
  const d=doors[1],cols=m.seats===42?10:11,step=m.code==='S11'?.746:.707
  const first=d.z-5*step
  floor(-W*.452,1.126,deck,(Q+guard)*.5,Q-guard)
  intervals(guard,Q,[[d.z-d.width/2,d.z+d.width/2]],(a,b)=>floor(W*.452,1.105,deck,(a+b)*.5,b-a))
  floor(0,.482,.957,(Q+guard+.41)*.5,Q-guard-.41)
  let seats=0
  for(let i=0;i<cols;i++){
   const z=first+i*step
   if(z>=Q-.794)continue
   for(let s of [-1,1])for(let x of [.504,.952]){
    if(i===5&&s>0||seats>=m.seats-4)continue
    coachSeat(s*x,deck,z,m);seats++
   }
  }
  const back=m.seats-seats
  for(let j=0;j<back;j++)coachSeat(.437*(j-(back-1)/2),deck,Q-.313,m)
  for(let u of [-1,1])bar([[.257,.96,d.z+u*.506],[.257,1.878,d.z+u*.506],[1.126,1.876,d.z+u*.506]],.021,alu)
  box(0,1.752,Q-.111,W*1.789,1.39,.084,0x8b9eae)
 }else if(mini){
  // Two different short layouts: 12 fixed seats, plus a pair of flip-ups on the S7.
  const rowY=2*R+.202
  floor(0,2*W-.137,rowY,Q-.553,1.106)
  for(let x of [-.711,-.236,.236,.711])seat(x,rowY+.01,Q-.482)
  if(m.single){
   for(let j=0;j<5;j++)seat(-W+.29,deck,.034+.437*j,-PI/2,j<2)
   for(let j=0;j<3;j++)seat(W-.29,deck,.473+.475*j,PI/2)
   for(let z of [-1.013,-.525]){
    pad(-W+.184,.844,z,.133,.491,.374,0xeaa544,.041)
    box(-W+.224,.521,z,.107,.084,.355,onyx)
    bar([[-W+.228,.742,z-.198],[-W+.228,1.156,z-.198],[-W+.228,1.156,z+.198]],.014,alu)
   }
   plane(-W+.48,.338,-.799,.565,.712,0x177cb4)
  }else{
   for(let j=0;j<6;j++)seat(-W+.282,deck,-1.119+.444*j,-PI/2,j>3)
   for(let z of [-.58,-.121])seat(W-.292,deck,z,PI/2,true)
  }
 }else{
  const n=mid?m.code==='K7'?4:3:5,y=.89,from=Q-.354-.682*(n-1)
  floor(0,2*W-.139,y,(Q+from-.263)/2,Q-from+.263)
  for(let [z,h] of [[from-.452,.588],[from-.29,.88]]){
   floor(0,1.266,h,z,.211)
   box(0,h+.007,z-.087,1.264,.016,.04,yellow)
  }
  for(let s of [-1,1])for(let j=0;j<n;j++)for(let x of [.489,.918])seat(s*x,y+.004,from+.682*j)
  const sideSeats=m.seats-4*n
  const left=mid?4:6
  for(let j=0;j<left;j++)seat(-W+.309,deck,front+R+.413+.49*j,-PI/2,j>=left-2)
  for(let j=0;j<sideSeats-left;j++)seat(W-.302,deck,front+R+.433+.506*j,PI/2,j===0)
 }
 if(!coach)for(let s of [-1,1]){
  const col=m.brand==='创维'||m.code==='B8'?alu:yellow
  for(let z of [front+.582,-.062,rear-.68,Q-.509]){
   if(z<guard+.057||z>Q-.191||s>0&&holes.some(([a,b])=>z>a-.1&&z<b+.1))continue
   bar([[s*.407,.335,z],[s*.407,1.388,z],[s*.456,1.665,z],[s*.456,Y-.047,z]],.017,col)
   box(s*.405,1.355,z,.054,.101,.057,0x1a2c3a)
   box(s*.371,1.355,z,.029,.048,.048,0xff4434)
  }
  tube([s*.456,Y-.406,guard-.03],[s*.456,Y-.406,Q-.26],.019,col)
  for(let z=guard+.315;z<Q-.329;z+=.599){
   box(s*.456,Y-.491,z,.031,.166,.046,alu)
   bar([[s*.456,Y-.565,z],[s*.456,Y-.673,z-.068],[s*.456,Y-.673,z+.068],[s*.456,Y-.565,z]],.014,yellow,5)
  }
 }
 const sy=Y-.206
 box(0,sy,guard-.088,1.601,.281,.106,glassBlack,true)
 wall(0,sy,guard-.028,1.525,.211,0,WHITE,tex.next)
}
function partition(m){
 // Driver guard and fare podium.
 box(-.743,.919,-3.254,.937,1.041,.101,gray,true)
 wall(-.743,1.97,-3.254,.932,1.091,0,WHITE,tex.clear)
 for(let x of [-1.177,-.304])tube([x,.617,-3.253],[x,2.525,-3.253],.024,alu)
 bar([[-.283,2.516,-3.254],[-.283,1.367,-3.254],[-.283,1.369,-4.119],[-.283,.338,-4.119]],.022,alu)
 wall(-.284,1.005,-3.781,.881,.703,PI/2,gray)
 wall(-.282,1.802,-3.585,.616,.831,PI/2,WHITE,tex.clear)
 if(m.mini){
  const z=m.doors[0].z+m.dz-.252
  tube([.41,.342,z],[.41,2.416,z],.022,alu)
  local(.529,1.328,z,-1.486,()=>{
   pad(0,0,0,.256,.333,.163,0x115981,.031)
   wall(0,.012,.089,.218,.249,0,WHITE,tex.reader)
  })
  return
 }
 tube([.192,.336,-3.66],[.192,2.482,-3.66],.026,yellow)
 bar([[.192,1.365,-3.66],[.196,1.37,-3.976],[.196,.33,-3.976]],.023,yellow)
 local(.284,1.38,-3.887,-1.36,()=>{
  pad(0,0,0,.259,.353,.171,0x115981,.036)
  pad(0,0,.055,.253,.343,.123,glassBlack,.036)
  wall(0,.019,.12,.214,.245,0,WHITE,tex.reader)
  wall(0,-.126,.119,.105,.008,0,0x5affaa,LIT)
 })
 pad(.255,.843,-4.258,.35,1.022,.334,0x315366,.043)
 box(.255,1.361,-4.258,.291,.027,.293,alu)
 box(.255,1.375,-4.258,.028,.004,.166,rubber)
 bar([[.255,1.17,-4.258],[.255,1.299,-4.905],[.255,.33,-4.924]],.027,yellow)
}
function driver(m){
 box(-.701,.485,-4.276,.947,.332,1.442,0x41515e,true)
 pad(wx,.868,seatZ,.419,.394,.401,dark,.04)
 pad(wx,1.1,seatZ-.07,.519,.136,.5,onyx,.055)
 pad(wx,1.462,-3.406,.527,.733,.166,gray,.043)
 pad(wx,1.462,-3.442,.411,.654,.142,onyx,.044)
 pad(wx,1.93,-3.406,.287,.182,.139,gray,.049)
 const sky=m.brand==='创维',belt=m.code==='S10'?0xed752f:sky?0xd6683f:0x363b40
 // Driver's restraint, floor tread and storage pocket at the left console.
 bar([[wx-.226,1.819,-3.553],[wx-.241,1.402,-3.552],[wx-.251,1.169,-3.681]],.019,belt,7)
 box(wx-.241,1.499,-3.539,.052,.067,.03,0x141920)
 box(wx+.214,1.207,-3.648,.047,.074,.058,0x802f31)
 if(sky){
  for(let j=0;j<12;j++)for(let i=0;i<8;i++){
   const x=wx-.334+.085*i,z=-4.908+j*.061
   const d=(i+j)%2?.017:-.017
   tube([x-d,.656,z-.014],[x+d,.656,z+.014],.0028,0x80909b,4)
  }
 }
 box(.003,.739,-5.024,2.105,.831,.183,m.coach?0x3c414b:m.mini?0x758693:0x415566,true)
 cowl(-.498,-4.742,[[.664,1.081,.48],[1.129,1.26,.644],[1.245,1.327,.748]],.074,m.coach?0x4e4842:m.mini?0x526679:0x46505a)
 cowl(-.476,-4.745,[[1.231,1.356,.763],[1.297,1.382,.795],[1.334,1.358,.77],[1.365,1.282,.736]],.084,0x26333e)
 cowl(.497,-5,[[1.09,1.316,.161],[1.153,1.346,.247],[1.213,1.316,.207]],.034,onyx)
 box(-.38,1.218,-4.924,1.619,.054,.075,alu)
 for(let s of [-1,1]){
  bar([[s*1.083,1.118,-5.044],[s*1.083,2.508,-5.044],[s*1.055,2.531,-4.992]],.044,0x74838c)
  tube([s*.41,1.17,-4.972],[s*.94,1.17,-4.972],.018,dark)
 }
 function screen(x,y,z,w,h,p,texID){
  function corner(t,s){return [x+s*w*.5,y+t*h*.5*C(p),z-t*h*.5*S(p)]}
  face(corner(1,-1),corner(1,1),corner(-1,1),corner(-1,-1),WHITE,texID)
 }
 local(0,.041,-.128,0,()=>{
 pad(wx,1.414,-4.691,.716,.234,.34,0x151e27,.061,4)
 pad(wx,1.471,-4.637,.73,.183,.304,0x283440,.062,4)
 pad(wx,1.449,-4.535,.663,.208,.127,dark,.028,3)
 screen(wx,1.465,-4.42,.629,.168,.46,tex.dial)
 // Deep instrument eyebrow, vent banks and four-way key clusters.
 pad(wx,1.571,-4.602,.718,.046,.344,0x151d26,.02,3)
 pad(wx,1.588,-4.622,.685,.029,.295,onyx,.012,3)
 for(let s of [-1,1]){
  box(wx+s*.325,1.457,-4.449,.043,.197,.097,dark)
  tube([wx+s*.32,1.548,-4.45],[wx+s*.32,1.363,-4.367],.007,0x778289)
 }
 box(wx,1.356,-4.42,.661,.056,.135,dark)
 wall(wx,1.563,-4.428,.632,.004,0,0x596777)
 wall(wx,1.362,-4.35,.439,.018,0,WHITE,tex.vent)
 for(let i=0;i<3;i++){
  box(wx+.401,1.419+i*.046,-4.438,.068,.041,.086,onyx)
  wall(wx+.401,1.429+i*.046,-4.394,.043,.011,0,[0x80facc,0x88cbff,0xf67944][i],LIT)
 }
 })
 local(-.135,1.517,-4.504,.48,()=>{
  pad(0,0,0,.39,.24,.062,rubber,.023,3)
  screen(0,.004,.056,.351,.185,.175,tex.screen)
  wall(.146,-.104,.036,.018,.005,0,0x72ffca,LIT)
  tube([0,-.093,0],[0,-.227,-.044],.034,dark)
  pad(.003,-.213,.09,.386,.105,.182,onyx,.021)
  screen(.003,-.188,.217,.363,.096,.532,tex.controls)
 })
 for(let s of [-1,1]){
  const x=wx+.288*s
  bar([[wx,1.239,-4.267],[x,1.328,-4.254],[x+.039*s,1.354,-4.226]],.015,dark,10)
  tube([x-.022*s,1.33,-4.255],[x+.069*s,1.371,-4.215],.026,onyx,10,.032)
  blob(x+.069*s,1.371,-4.215,.018,.032,.032,dark)
 }
 tube([wx,.684,-4.391],[wx,wy,wz],.09,rubber,16,.067)
 tube([wx,1.215,-4.307],[wx,wy,wz],.104,onyx,16,.076)
 pad(-1.127,1.139,-4.071,.18,.313,.733,onyx,.06)
 // Selector and parking brake, illuminated pressure switches.
 local(-.444,1.332,-4.325,.249,()=>{
  pad(0,0,.012,.162,.068,.171,onyx,.017)
  for(let j=-1;j<=1;j++){
   pad(.05*j,.039,.022,.047,.028,.07,j===0?0x797d80:j===1?0x16725f:0x8d392f,.005,1)
   plane(.05*j,.054,.022,.035,.042,WHITE,tex['gear'+j])
  }
 })
 for(let j=0;j<5;j++)for(let i=0;i<2;i++){
  const x=-1.162+i*.069,z=-4.261+j*.089
  box(x,1.309,z,.056,.022,.071,j===0?0xb63123:dark)
  box(x,1.321,z+.021,.031,.004,.009,j===0?0xffaf7c:0xa1c1c7)
 }
 if(m.coach){
  if(!sky){
   pad(.132,1.347,-4.578,.244,.12,.082,onyx,.013)
   for(let i=0;i<5;i++){
    box(.046+i*.042,1.346,-4.534,.033,.071,.024,i===0||i===4?0xb73432:0x171c20)
    wall(.046+i*.042,1.366,-4.521,.02,.005,0,i===0?0xffb662:0xbad5e2)
   }
   bar([[.514,1.001,-4.585],[.514,1.727,-4.635],[.633,1.847,-4.635],[1.076,1.847,-4.635]],.018,yellow)
  }
  pad(.622,1.242,-4.893,.95,.221,.335,0x2c3843,.058)
  wall(.625,1.269,-4.714,.924,.04,0,0xb08b68)
  wall(.548,1.219,-4.711,.817,.051,0,WHITE,tex.vent)
 }else if(m.mini){
  pad(.631,1.143,-4.861,.924,.094,.28,0x647981,.032)
  wall(.63,1.147,-4.709,.862,.027,0,0x9cadb1)
 }
 // Sun visor, overhead route repeater, curbside mirror supports.
 box(-.593,2.472,-5.017,1.112,.084,.123,onyx,true)
 box(-.593,2.4,-5.026,1.051,.109,.03,0x253542)
 box(-.593,2.342,-5.026,1.063,.015,.028,alu)
 box(.435,2.355,-5.026,.946,.166,.085,glassBlack,true)
 wall(.435,2.355,-4.98,.893,.122,0,WHITE,tex.next)
 for(let s of [-1,1]){
  const x=s<0?-1.582:1.425,z=s<0?-5.406:-5.794
  bar([[s*1.171,2.632,-5.068],[x,2.632,-5.163],[x,2.624,z+.086],[x,2.558,z],[x,2.26,z]],.025,onyx,9)
  local(x,2.007,z,s<0?-.256:.471,()=>{
   pad(0,0,-.008,.282,.575,.166,m.coach?m.primary:glassBlack,.056,4)
   pad(0,0,.049,.268,.553,.077,onyx,.036,4)
   wall(0,0,.092,.235,.502,0,WHITE,tex['mirror'+s])
   wall(0,-.116,.093,.24,.014,0,rubber)
   wall(0,.159,-.095,.216,.021,PI,0xffa931,LIT)
  })
 }
}
function steering(m){
 const r=m.mini?.22:.23
 const v=(a,b)=>[(r+.021*C(b))*C(a),(r+.021*C(b))*S(a),.025*S(b)]
 for(let j=0;j<52;j++){
  let a=T*j/52,b=T*(j+1)/52
  for(let k=0;k<10;k++){
   let t=T*k/10,p=T*(k+1)/10
   face(v(a,t),v(b,t),v(b,p),v(a,p),m.coach?0x27252a:0x1d2936,0,.93+.36*S(t)+.24*S(a)*C(t))
  }
 }
 // Brushed rim insert and contrast seam make small steering corrections legible.
 for(let i=-6;i<6;i++){
  const r1=r-.021,r2=r+.021
  const point=(j,k)=>[k*S(j*.012),k*C(j*.012),.026]
  face(point(i,r1),point(i+1,r1),point(i+1,r2),point(i,r2),abs(i+.5)>4?alu:0xebbd68)
 }
 for(let i=0;i<60;i++){
  const seam=j=>[(r-.014)*C(T*j/60),(r-.014)*S(T*j/60),.019]
  tube(seam(i),seam(i+.46),.0014,0x8699a8,4)
 }
 for(let s of [-1,1]){
  const p=(x,y,z)=>[x*s,y,z]
  for(let d of [-1,1]){
   face(p(.06,.037,d*.024),p(.225,.021,d*.014),p(.218,-.024,d*.014),p(.078,-.06,d*.023),dark)
   face(p(.027,-.059,d*.024),p(.101,-.201,d*.014),p(.067,-.217,d*.014),p(.004,-.081,d*.023),onyx)
  }
  bar([p(.074,-.057,.021),p(.179,-.029,.019),p(.213,.011,.015)],.004,alu)
  tube(p(.055,-.071,.024),p(.091,-.2,.019),.006,gray)
  pad(.132*s,-.004,.018,.083,.063,.025,rubber,.009)
  for(let j=0;j<2;j++)for(let k=0;k<2;k++){
   box((.117+k*.029)*s,-.018+j*.027,.031,.026,.022,.006,gray)
   wall((.117+k*.029)*s,-.018+j*.027,.035,.011,.003,0,snow)
  }
 }
 blob(0,0,0,.114,.098,.042,onyx,22,10)
 blob(0,0,.027,.093,.076,.02,dark,20,8)
 wall(0,.007,.048,.122,.036,0,WHITE,tex.boss)
}

function wheel(s,rear){
 const offset=rear?-.19:-.08
 const at=(x,r,a)=>[x*s,r*S(a),r*C(a)]
 function section(parts,n=36){
  for(let j=1;j<parts.length;j++){
   let [x,r]=parts[j-1],[y,h,col]=parts[j]
   for(let i=0;i<n;i++){
    let a=i*T/n,b=(i+1)*T/n
    face(at(x,r,a),at(y,h,a),at(y,h,b),at(x,r,b),col,0,.871+.08*S(a)+.052*S(3*a))
   }
  }
 }
 section([[offset,0],[offset,.425,0x12181e],[offset+.032,.476,0x22282f],[offset+.069,.49,0x2f363d],[.12,.49,0x21262b],[.151,.483,0x3a4045],[.169,.446,0x242a31],[.18,.401,0x1a2026],[.175,.387,0x282f35],[.179,.335,0x171b21],[.157,.304,0x333941],[.157,.284,0x171f28],[.184,.28,0x8597a4],[.193,.268,0xb9cbd2],[.182,.254,0xd7e3e6],[.148,.25,0x627580],[.13,.239,0x3a4c56],[.155,.209,0xa7bcc5],[.164,.16,0xd7e2e6],[.17,.12,0xb6c7d0],[.188,.106,0x8899a2],[.198,.083,0x4e626c],[.2,0,0x657987]])
 for(let j=0;j<10;j++){
  const a=j*T/10
  const dot=(x,r,w,c)=>{
   let [_,y,z]=at(x,r,a)
   for(let k=0;k<8;k++){
    let p=k*T/8,q=(k+1)*T/8
    face([x*s,y,z],[x*s,y+w*C(p),z+w*S(p)],[x*s,y+w*C(q),z+w*S(q)],null,c)
   }
  }
  dot(.167,.208,.026,0x26333e);dot(.19,.131,.02,0x25323c);dot(.192,.131,.014,0xcdd8db)
 }
}
// Geometry is cached by shape. Only the active livery and destination screens
// occupy live texture slots. New geometries are created when first selected.
const meshes=new Map()
function mount(m){
 const wx=m.seat,wy=1.353+m.lift,wz=-4.196-m.dz
 return {wx,wy,wz,axle:m.coach?-.916:-1.004}
}
function build(m){
 const {L,W,H}=m,shape=meshes.get(m.code+'-'+m.skin)
 if(shape)return shape
 const facets={}
 facets.body=model(()=>{ends(m);roof(m);sidePanels(m,-1);sidePanels(m,1)})
 facets.cabin=model(()=>saloon(m))
 facets.cockpit=model(()=>{driver(m);partition(m)},batch=>{
  for(const vertices of batch.values())for(let j=0;j<vertices.length;j+=8){
   vertices[j]*=m.W/1.25
   vertices[j+1]+=m.lift
   vertices[j+2]-=m.dz
  }
 })
 facets.innerGlass=model(()=>{
  const [glass,clear]=[tex.glass,tex.clear]
  tex.glass=tex.sidePane;tex.clear=tex.cabPane
  sidePanels(m,-1,true);sidePanels(m,1,true);ends(m,true)
  tex.glass=glass;tex.clear=clear
 })
 facets.windows=model(()=>{sidePanels(m,-1,true);sidePanels(m,1,true);ends(m,true)})
 facets.selector=[-1,0,1].map(j=>model(()=>{
  local(-.444,1.332,-4.325,.249,()=>plane(.05*j,.055,.049,.032,.008,j<0?0xff8f54:j>0?0x6bffa8:WHITE,LIT))
 },batch=>{
  for(const vertices of batch.values())for(let j=0;j<vertices.length;j+=8){
   vertices[j]*=m.W/1.25
   vertices[j+1]+=m.lift
   vertices[j+2]-=m.dz
  }
 }))
 facets.steering=model(()=>steering(m))
 facets.wheels=[-1,1].flatMap(s=>[false,true].map(rear=>model(()=>wheel(s,rear),batch=>{
  const scale=m.radius/.49
  for(const vertices of batch.values())for(let j=0;j<vertices.length;j+=8){
   vertices[j]*=.43+scale*.57;vertices[j+1]*=scale;vertices[j+2]*=scale
  }
 })))
 facets.leaves=m.doors.map(d=>Array.from({length:d.count},(_,i)=>model(()=>leaf(m,d,d.count===1||i?1:-1))))
 facets.shade=model(()=>{
  if(mats.shade)for(let z of [-.595*L,0,.595*L])plane(0,.027,z,W*3.31,L*1.348,WHITE,mats.shade)
 })
 facets.brakes=model(()=>{
  wall(0,roofY(m)-.357,L+.019,.93,.039,0,0xff2430,LIT)
  for(let s of [-1,1])wall(s*(W-.223),.96,L+.035,.154,.233,-s*.23,0xff2734,LIT)
 })
 facets.flash=[-1,1].map(s=>model(()=>{
  wall(s*(W-.289),.559,-L-.072,.157,.042,PI,0xffb237,LIT)
  wall(s*(W-.223),.719,L+.034,.158,.079,-s*.23,0xffb237,LIT)
  wall(s*(W+.023),.499,-L+.361,.119,.051,PI*.5,0xffb237,LIT)
 }))
 const result={facets,...mount(m)}
 meshes.set(m.code+'-'+m.skin,result)
 return result
}
export function prepareBusModel(m=busSpec,route='M198',end='天安云谷',next='富豪花园'){
 prepareFootwell()
 if(!live.line)textureSet(m,route,end,next)
 return build(m)
}
export function busParts(m=busSpec){return build(m)}
const current=c=>c.bus?.spec||busSpec
export function busEye(c,pan=0,tilt=0,zoom=1,mode=0,aspect=1.78){
 const m=current(c),a=c.h+pan
 const [x,y,z]=worldAt(c,m.seat,m.eye,m.seatZ)
 const fov=clamp(clamp(1.244+(1.76-aspect)*.332,1.19,1.39)*zoom,.726,1.476)
 const lean=clamp((c.yawRate||0)*c.v*.001,-.01,.01)-clamp(pan,-1,1)*.051
 return [x+.077*(S(a)-S(c.h))-lean*C(c.h),y+(c.jolt||0)+.021*S(-tilt)+(c.seatLift||0),z-.077*(C(a)-C(c.h))-lean*S(c.h),a+.066,clamp(.304+tilt,-1.188,1.412)+((c.pitch||0)+(c.tremor||0))*C(pan)+(c.roll||0)*S(pan),mode,fov]
}
export function updateBusSigns(c,routeNo,destination,next,mode,time,radar,render,light=0,pan=0){
 const m=current(c),speed=Math.round((c.v||0)*3.6),f=c.bus?.front>.01,r=c.bus?.rear>.01,blink=c.blink&&c.flash?c.blink:0
 configure(m,routeNo)
 repaint('line',routeNo+destination+m.code,g=>drawLED(g,routeNo,destination,false,m))
 repaint('next',routeNo+next+m.code,g=>drawLED(g,routeNo,next,true,m))
 repaint('dial',[m.code,speed,f,r,!!c.brake,mode,blink,c.controls?.gear,Math.round(16*(c.controls?.gas||c.controls?.brake||0))].join('/'),g=>instruments(g,speed,!!c.brake,f,r,mode,blink,m,c.controls))
 repaint('screen',[routeNo,next,mode,radar?Math.floor(time*6):0].join('/'),g=>terminal(g,routeNo,next,mode,radar,m))
 if(!render)return
 for(let s of (pan>.11?[1,-1]:[-1,1])){
  const key='mirror'+s,t=last[key]??-10
  if((time>=t&&time-t<(software?.145:.058))||abs(pan-(s<0?-.378:.84))>1.38)continue
  const xyz=worldAt(c,s*(m.W+.302),2.061+m.lift,-4.831-m.dz)
  const cam=[...xyz,c.h+PI-s*.137,.154,light,.768],screen=live[key]
  rearPass(cam,screen,()=>render(cam,.5))
  refreshTexture(tex[key],screen);last[key]=time
  if(software&&t>=0)break
 }
}
export function drawBusModel(c,first=false,studio=false){
 const m=current(c),{facets:f,wx,wy,wz,axle}=build(m)
 const {x,z,h}=c,tilt=-c.pitch||0,lean=c.roll||0,y=(c.elev||0)+(c.lift||0)
 const base=mesh=>draw(mesh,x,y,z,h,tilt,lean)
 if(!first&&!studio)draw(f.shade,x,c.elev||0,z,h,-c.grade||0,c.bank||0)
 base(f.body);base(f.cabin);base(f.cockpit)
 if(first){
  base(f.innerGlass)
  drawFootwell(c,m.seat,.671+m.lift,m.seatZ-.525)
  base(f.selector[c.controls?.gear==='R'?0:c.controls?.gear==='N'?1:2])
 }
 draw(f.steering,...worldAt(c,wx,wy,wz),h,axle+tilt,(c.wheelAngle||0)+lean)
 if(!first){
  if(c.brake)base(f.brakes)
  if(c.flash&&c.blink)base(f.flash[c.blink===1?1:0])
  for(let i=0;i<4;i++){
   const wh=c.wheels?.[i],dx=(i<2?-1:1)*m.track*.5,dz=i%2?m.rear:m.front
   const slope=-(c.grade??c.pitch??0),side=c.bank||0,a=h+(i%2?0:knuckle(c,m,dx))
   draw(f.wheels[i],x+C(h)*dx-S(h)*dz*C(slope),m.radius+(wh?.y??(y-dz*S(slope))),z+S(h)*dx+C(h)*dz*C(slope),a,slope-(wh?.dist??c.travel??0)/m.radius,side)
  }
  base(f.windows)
 }
 for(let [k,d] of m.doors.entries()){
  const t=clamp((k?c.bus?.rear:c.bus?.front)||0,0,1)
  for(let i=0;i<d.count;i++){
   const [u,v,a]=doorPose(m,d,i,t)
   draw(f.leaves[k][i],...worldAt(c,u,0,v),h+a,tilt*C(a)-lean*S(a),lean*C(a)+tilt*S(a))
  }
 }
}
