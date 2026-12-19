import {limoSkin,limoDetail,ornament,star,pillarMark,forgedWheel} from './limousine.js'
import {cutDoor,doorFrame,doorCard,insetTrim,joinLeaf,hingeX,hingeZ} from './coachwork.js'
import {worldAt} from './dynamics.js'
import {draw,surface,LIT,refreshTexture,reflectionView} from './render.js'
import {model,face,box,blob,plane,wall,local,patch,pole,C,S,T,PI,WHITE,clamp} from './geo.js'
import {mats,txt} from './paint.js'
const {abs,hypot,sqrt,min,max,pow}=Math
export const fleet=[
 {id:0,short:'问界 M9',title:'问界 M9',edition:'纯电 Ultra · 六座',dim:[5285,2026,1845,3125],over:.962,track:1.742,radius:.403,rim:.282,rubber:.265,eye:1.529,seat:-.426,zero:4.7,acc:6.439,angle:.531,
 paint:[0x243749,0x38536c,0x52748a,0x91b4c4,0x6692ac,0x34506a,0x192b3c,0x41647a,0x698696,0x253646],top:0xd4dce1,mirror:1.059,skirt:.182,rad:.324,
 // [longitudinal position, hood at center, widest shoulder, normalized half width]
 profile:[[-2.643,1.024,1.049,.961],[-2.35,1.08,1.095,.992],[-1.69,1.141,1.152,1],[-1.12,1.152,1.166,.99],[-.37,1.15,1.17,.974],[.85,1.151,1.18,.981],[1.43,1.154,1.192,1],[2.13,1.145,1.191,.997],[2.643,1.129,1.136,.952]],
 // [z, upper glass center, side edge width, DLO lower edge]
 roof:[[-1.257,1.158,.85,1.164],[-1.033,1.348,.823,1.166],[-.522,1.713,.785,1.172],[-.32,1.774,.783,1.173],[.18,1.809,.788,1.177],[.66,1.814,.796,1.179],[1.58,1.796,.805,1.186],[2.128,1.755,.799,1.19],[2.258,1.719,.789,1.182],[2.468,1.231,.884,1.143],[2.507,1.146,.892,1.141]],
 wind:-.389,back:2.184,pillars:[.14,1.288,2.206],split:[-1.107,.118,1.375],headY:1.115,
 url:'https://aito.auto/model/m9-new/configuration/'},
 {id:1,short:'Model S',title:'Tesla Model S',edition:'Plaid · 21 英寸轮圈',dim:[5046,1987,1430,2960],over:.963,track:1.69,radius:.359,rim:.268,rubber:.278,eye:1.173,seat:-.382,zero:2.1,rollout:.3048,acc:12.295,angle:.493,
 paint:[0x370916,0x700818,0xc71428,0xff7169,0xf63734,0xac1322,0x860920,0xa30915,0xd82022,0x470d1a],top:0xdd2533,mirror:1.009,skirt:.126,rad:.405,
 profile:[[-2.523,.652,.674,.911],[-2.261,.738,.769,.978],[-1.605,.842,.894,1],[-1.159,.872,.899,.984],[-.673,.876,.905,.963],[.284,.9,.943,.96],[.99,.951,.985,.985],[1.488,.971,1.022,1],[2.08,1.021,1.012,.983],[2.523,.989,.95,.93]],
 roof:[[-1.36,.862,.842,.894],[-1.061,1.059,.805,.891],[-.431,1.354,.752,.916],[.023,1.423,.736,.932],[.223,1.43,.739,.944],[.698,1.409,.750,.957],[1.084,1.332,.767,.989],[1.672,1.15,.789,1.019],[2.06,1.026,.864,1.007]],
 wind:-.365,back:.821,pillars:[.11,1.12,1.634],split:[-1.037,.177,1.21],headY:.91,
 url:'https://www.tesla.cn/ownersmanual/models/en_cn/GUID-91E5877F-3CD2-4B3B-B2B8-B5DB4A6C0A05.html'},
 {id:2,short:'LS 500h',title:'Lexus LS 500h',edition:'行政版 · 混合动力',dim:[5235,1900,1450,3125],over:.945,track:1.63,radius:.364,rim:.255,rubber:.245,eye:1.189,seat:-.384,zero:5.4,acc:6.21,angle:.542,
 paint:[0x484d56,0x76808a,0xa5adb4,0xeaeef0,0x9098a2,0x626976,0x48515b,0x757c82,0xb0b8c0,0x434954],top:0x9da5b0,mirror:1.013,skirt:.145,rad:.371,
 profile:[[-2.618,.745,.732,.923],[-2.36,.765,.827,.984],[-1.71,.891,.916,1],[-1.265,.92,.911,.986],[-.73,.924,.92,.975],[.43,.93,.968,.97],[1.286,.98,1.037,.997],[1.522,.998,1.055,1],[2.138,1.009,1.027,.978],[2.618,.981,.939,.928]],
 roof:[[-1.283,.92,.824,.917],[-1.016,1.083,.798,.918],[-.423,1.37,.731,.936],[-.21,1.419,.719,.94],[.272,1.45,.728,.957],[.751,1.431,.74,.982],[1.195,1.354,.763,1.007],[1.698,1.148,.792,1.044],[2.056,1.009,.816,1.014]],
 wind:-.346,back:.955,pillars:[.178,1.24,1.744],split:[-1.097,.208,1.354],headY:.918,
 url:'https://www.lexus.com.cn/models/ls/spec'},
 {id:3,short:'深圳出租',title:'比亚迪 e6',edition:'深圳出租 · 2023 款',dim:[4695,1810,1690,2800],over:.9475,track:1.54,radius:.345,rim:.219,rubber:.215,eye:1.383,seat:-.387,acc:3.15,angle:.578,
 paint:[0x0d487e,0x135999,0x258ae3,0xa1dcfc,0x54b0f5,0x2788d3,0x0a548b,0x2276b4,0x2369a8,0x0d4786],top:0x3497e5,mirror:.951,skirt:.15,rad:.312,
 profile:[[-2.3475,.821,.854,.89],[-2.036,.875,.936,.979],[-1.4,.999,1.021,1],[-1.05,1.024,1.038,.978],[-.077,1.053,1.064,.974],[.724,1.072,1.089,.995],[1.4,1.096,1.114,1],[2.035,1.11,1.127,.978],[2.3475,1.096,1.118,.912]],
 roof:[[-1.272,1.012,.796,1.03],[-.89,1.329,.756,1.042],[-.518,1.55,.726,1.056],[-.272,1.627,.721,1.06],[.137,1.671,.709,1.066],[.709,1.69,.727,1.092],[1.64,1.663,.748,1.113],[1.961,1.627,.742,1.121],[2.055,1.577,.739,1.126],[2.195,1.14,.811,1.124],[2.202,1.107,.827,1.121]],
 wind:-.321,back:1.97,pillars:[.123,1.213,1.988],split:[-.987,.21,1.291],headY:1.018,
 url:'https://product.58che.com/280/279609/param.shtml'},
 {id:4,short:'迈巴赫 S 680',title:'迈巴赫 S 680',edition:'4MATIC · V12 双涡轮',dim:[5470,1921,1510,3396],over:.889,track:1.651,radius:.365,rim:.26,rubber:.262,eye:1.221,seat:-.405,zero:4.7,acc:6.264,angle:.554,
 paint:[0x75604f,0xbda892,0x464d5b,0x94a4b5,0x222533,0x131420,0x080913,0x222735,0x48505c,0x0e1220],top:0xd6c1a4,mirror:1.041,skirt:.135,rad:.325,
 profile:[[-2.735,.815,.801,.95],[-2.41,.867,.881,.979],[-1.84,.925,.944,1],[-1.303,.949,.962,.991],[-.68,.96,.966,.979],[.18,.97,.994,.978],[1.192,1.017,1.046,.998],[1.649,1.032,1.059,1],[2.15,1.026,1.036,.989],[2.735,.978,.947,.967]],
 roof:[[-1.34,.948,.827,.962],[-1.061,1.129,.797,.963],[-.532,1.404,.722,.97],[-.254,1.474,.712,.98],[.26,1.507,.716,1],[.702,1.51,.723,1.023],[1.107,1.479,.731,1.038],[1.4,1.413,.747,1.044],[1.751,1.256,.79,1.047],[2.144,1.034,.824,1.032]],
 wind:-.364,back:1.291,pillars:[.052,1.195,1.764],split:[-1.128,.111,1.291],headY:.945,
 url:'https://www.mercedes-benz.com.cn/content/dam/mb-vehicles-data-cn/2024brochure/oct/Mercedes-Maybach-S-Class.pdf'}
]
for(let m of fleet){
 m.L=m.dim[0]/2000;m.W=m.dim[1]/2000;m.H=m.dim[2]/1000;m.base=m.dim[3]/1e3;
 m.front=-m.L+m.over;m.rear=m.front+m.base
}
const dark=0x11161d,steel=0x818995,silver=0xd1dce2;
const mix=(a,b,k)=>a+(b-a)*k;
const hex=c=>'#'+c.toString(16).padStart(6,'0');
const tint=(a,b,t)=>[16,8,0].reduce((n,i)=>n+(Math.round(mix((a>>i)&255,(b>>i)&255,t))<<i),0);
function spline(pts,x,i){
 let j=0;while(j<pts.length-2&&pts[j+1][0]<x)j++;
 let a=pts[j],b=pts[j+1],l=b[0]-a[0],t=clamp((x-a[0])/l,0,1),k=t*t;
 function slope(p){
  let a=pts[p-1],b=pts[p],c=pts[p+1];if(!a)return (c[i]-b[i])/(c[0]-b[0]);if(!c)return (b[i]-a[i])/(b[0]-a[0]);
  let x=(b[i]-a[i])/(b[0]-a[0]),y=(c[i]-b[i])/(c[0]-b[0]);
  return x*y<=0?0:2*x*y/(x+y)
 }
 return (2*k*t-3*k+1)*a[i]+(k*t-2*k+t)*slope(j)*l+(-2*k*t+3*k)*b[i]+(k*t-k)*slope(j+1)*l
}
function gradient(g,h,colors){const a=g.createLinearGradient(0,0,0,h);colors.forEach((c,i)=>a.addColorStop(i/(colors.length-1),typeof c==='number'?hex(c):c));return a}
function outline(g,color,width,pts){
 g.beginPath();for(let [x,y] of pts)g.lineTo(x,y);
 if(width){g.lineWidth=width;g.strokeStyle=color;g.stroke()}else{g.closePath();g.fillStyle=color;g.fill()}
}
function grille(g,poly,n,gap,clr='#c3cad1'){
 outline(g,'#0b1016',0,poly);g.save();g.clip();
 for(let j=-n;j<1024+n;j+=gap){
  outline(g,'#414953',3,[[j,0],[j+n,512]]);
  outline(g,clr,1.7,[[j,2],[j+n,514]]);
  outline(g,'#69717a',2.4,[[j,0],[j-n,512]]);
 }
 g.restore();outline(g,'#484f5c',9,poly.concat([poly[0]]));outline(g,clr,4,poly.concat([poly[0]]))
}
export function badge(g,id,x,y,size,color='#edf1f7'){
 if(id===4)return star(g,x,y,size,color)
 g.save();g.translate(x,y);g.scale(size/100,size/100);
 g.fillStyle=color;g.strokeStyle=color;g.lineWidth=6;
 if(id===0){
  for(let k=0;k<2;k++){g.rotate(PI);g.beginPath();g.moveTo(-8,-21);g.lineTo(-8,25);g.bezierCurveTo(-8,54,25,56,25,22);g.lineTo(25,-10);g.stroke()}
 }else if(id===1){
  outline(g,color,0,[[-46,-36],[-12,-41],[0,-30],[12,-41],[46,-36],[34,-20],[32,-24],[16,-27],[0,49],[-16,-27],[-32,-24],[-34,-20]]);
  g.beginPath();g.moveTo(-50,-42);g.quadraticCurveTo(0,-56,50,-42);g.stroke()
 }else if(id===3){
  g.fillStyle='#102652';g.beginPath();g.ellipse(0,0,55,33,0,0,T);g.fill();g.stroke();txt(g,'BYD',0,2,42,color,90,900)
 }else{
  g.beginPath();g.ellipse(0,0,47,33,0,0,T);g.stroke();
  outline(g,color,0,[[9,-34],[-24,6],[-23,14],[-13,19],[37,19],[41,11],[1,8],[-5,4],[14,-32]])
 }
 g.restore()
}
// Dedicated e6 paint, separately registered lettering on the two doors.
function taxiDoor(m,sign){
 return surface(2048,512,g=>{
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  rect(0,0,2048,512,gradient(g,512,['#1976b6','#54a6ef','#e8f4fb','#f7fafc','#e4eaf3','#d6dee7','#c0cdd9','#becbd9','#ffffff','#dde4eb','#348ad7']));
  let blue=gradient(g,115,['#0a3a6d','#3495ed','#76b9eb','#3089d3','#1459a0']);
  outline(g,blue,0,[[0,68],[0,0],[2048,0],[2048,71],[1360,71],[670,84]]);
  outline(g,'#0e4e93',3,[[0,68],[670,84],[1360,71],[2048,71]]);
  g.save();g.translate(0,368);
  outline(g,gradient(g,135,['#73c2f3','#2886da','#155fab','#5aa6e6','#0f4e8c']),0,[[0,72],[540,69],[1216,44],[2048,7],[2048,145],[0,145]]);
  outline(g,'#e0f4ff',4,[[0,91],[550,90],[1520,48],[2048,21]]);
  g.restore()
  for(const z of [m.front,m.rear]){
   let x=1024+z/(m.L-m.rad)*1024;
   let a=g.createRadialGradient(x,401,201,x,401,274);
   a.addColorStop(0,'#122e4640');a.addColorStop(.44,'#ffffffce');a.addColorStop(.66,'#b6c4cf91');a.addColorStop(1,'#e8ebf100')
   rect(x-286,88,572,398,a)
  }
  g.save();g.translate(809,222);g.scale(1,1.09);
  for(let i=0;i<4;i++){
   g.rotate(PI*.5);g.strokeStyle=['#024894','#ed3f41','#068e77','#ca9939'][i];g.lineWidth=9;
   g.beginPath();g.ellipse(21,-15,39,25,-.78,0,PI*1.56);g.stroke()
  }
  g.restore();
  function stamp(x,y,t,n,w,cl='#103379'){
   g.save();g.translate(x,y);g.scale(-sign,1);txt(g,t,0,0,n,cl,w,800);g.restore()
  }
  stamp(1397,204,'深圳巴士集团',60,394)
  stamp(1397,259,'SHENZHEN  BUS  GROUP',22,352,'#17477a')
  stamp(808,313,'深圳出租',30,176,'#254c76')
  for(let [x,t] of [[791,'服务监督  12328'],[1282,'96880']]){
   g.save();g.translate(x,x<900?375:356);g.rotate(-.037);
   stamp(0,2,t,46,330,'#76532c');stamp(0,0,t,46,330,'#ffcb51');g.restore()
  }
  for(let k of [690,1219]){let a=g.createLinearGradient(k,0,k+265,0);a.addColorStop(0,'#f5fbff00');a.addColorStop(.45,'#ffffff1d');a.addColorStop(1,'#b8c8dc15');rect(k,88,264,303,a)}
 })
}
function taxiEnds(front){
 return surface(1024,512,g=>{
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  rect(0,0,1024,512,gradient(g,512,['#ccd5df','#ffffff','#edf2f7','#dee4ed','#f7fafc','#bac6d3','#7397b6']));
  rect(0,0,1024,front?58:68,gradient(g,65,['#76caff','#2d93e1','#12609f']))
  rect(0,416,1024,96,gradient(g,512,['#123048','#49a2ef','#115e9e','#227dbb','#54b9ff','#0c417f']))
  if(front){
   outline(g,'#b7c2cd',0,[[190,214],[295,61],[729,61],[834,214],[719,370],[305,370]]);
   outline(g,'#f4f8fa',0,[[195,213],[297,63],[727,63],[829,213],[717,367],[307,367]]);
   g.save();g.clip()
   for(let j=0;j<21;j++)for(let i=0;i<31;i++){
    let x=194+i*22+j%2*11,y=83+j*14;
    outline(g,'#a0b3c2',0,[[x-6,y],[x,y-5],[x+6,y],[x,y+5]]);
    outline(g,'#526478',0,[[x-5,y],[x,y-4],[x+4,y],[x,y+1]])
   }g.restore()
   rect(293,49,438,34,'#152233');rect(277,75,470,8,'#a5b4c5');
   outline(g,'#10171e',0,[[44,431],[229,402],[300,362],[724,362],[795,402],[980,431],[758,453],[254,453]])
   for(let i=0;i<6;i++)rect(265,380+i*10,494,3,'#445260')
  }else{
   rect(120,152,784,6,'#677789');rect(110,144,804,7,'#fdffff')
   rect(60,403,904,36,'#0d1923')
   txt(g,'比亚迪',241,209,25,'#4c5f72');txt(g,'e6',794,209,31,'#415369')
   txt(g,'纯电动',790,243,16,'#4c729a')
  }
  for(let k of [0,1]){
   g.save();if(k){g.translate(1024,0);g.scale(-1,1)}
   if(front){
    outline(g,'#192230',0,[[2,17],[134,45],[284,66],[311,143],[130,170],[32,131]]);
    outline(g,'#738091',0,[[16,36],[115,61],[280,86],[298,139],[126,149],[48,121]]);
    outline(g,'#152232',0,[[41,47],[263,80],[280,130],[112,139],[55,112]]);
    outline(g,'#1d232c',0,[[62,228],[119,235],[195,350],[57,378],[30,330]]);
    for(let i=0;i<5;i++)outline(g,'#384859',3,[[58+i*11,252+i*7],[45+i*16,348]]);
   }else{
    outline(g,'#490818',0,[[0,39],[279,70],[323,102],[229,126],[71,160],[0,133]]);
    outline(g,'#d61025',0,[[0,50],[273,76],[314,99],[122,119],[0,146]]);
    outline(g,'#ffeee2',6,[[0,66],[161,83],[242,86]]);
    rect(76,379,185,15,'#cd233e')
   }
   g.restore()
  }
  // Fine, alternating facets and high-contrast light guides under the lenses.
  for(let k of [0,1]){
   g.save();if(k){g.translate(1024,0);g.scale(-1,1)}
   if(front){
    for(let i=0;i<18;i++){
     let x=46+3*i
     outline(g,i%2?'#668098':'#374458',1.6,[[x,252+.6*i],[x-10,340-.55*i]])
    }
    outline(g,'#c3def2',5,[[30,134],[97,167],[178,156],[278,147]])
    outline(g,'#f2faff',4,[[30,128],[97,161],[178,150],[278,141]])
    for(let i=0;i<25;i++)rect(47+i*8,48+i*1.27,3,6,'#c1edff')
   }else{
    for(let i=0;i<54;i++){
     let x=9+5*i
     rect(x,64+14*Math.sin(i*.037),3,18,'#ff7163')
     rect(x,91+8*Math.sin(i*.048),3,10,'#bd0b29')
    }
    outline(g,'#f2fbff',5,[[38,105],[128,103],[207,101],[267,92]])
    outline(g,'#6d8293',2,[[181,136],[157,209],[156,313],[186,327],[512,327]])
    outline(g,'#f9fcff',3,[[184,137],[160,208],[159,310],[186,324],[512,324]])
   }
   g.restore()
  }
  badge(g,3,512,front?76:40,77)
  let y=front?275:226
  rect(379,y-47,266,94,'#27333e');rect(384,y-42,256,84,'#efefde')
  g.save();g.translate(0,y-41);rect(386,0,252,82,gradient(g,82,['#fafff5','#edffe8','#59cf89','#08a961']))
  txt(g,'粤B·D62816',512,42,42,'#142d29',238,800);g.restore()
 })
}
function taxiRoof(m,state){
 const y=m.H-.01,z=.228
 const panel=surface(1024,256,g=>{
  g.fillStyle=gradient(g,256,['#c4d4e9','#fff','#dde5ed','#a5b9cb']);g.fillRect(0,0,1024,256)
  for(const [x,t,c] of [[188,'深 圳','#d42244'],[836,'巴 士','#1f61a8']]){
   g.fillStyle=c;g.beginPath();g.roundRect(x-165,17,330,209,28);g.fill();txt(g,t,x,122,112,'#fff',293)
  }
  g.fillStyle='#18242a';g.fillRect(365,13,294,215)
  for(let j=0;j<16;j++)for(let i=0;i<23;i++){g.fillStyle='#364144';g.fillRect(371+i*12.4,20+j*13,6,6)}
  const label=['空车','','停运'][state]
  g.shadowColor=state?'#ff4837':'#31ff77';g.shadowBlur=15;txt(g,label,512,124,115,state?'#ff8262':'#60ff98',271,800)
  g.shadowBlur=0;g.fillStyle='#193652';g.fillRect(10,235,1004,6)
 },2);
 for(let x of [-.224,.224])box(x,y+.013,z,.095,.047,.177,0x202733)
 box(0,y+.044,z,.742,.038,.237,0x778194);
 box(0,y+.029,z,.746,.013,.242,0x263143)
 for(let s of [-1,1]){
  box(0,y+.051,z+s*.119,.733,.008,.006,0xe8f1f9)
  for(let i=-3;i<=3;i++)blob(s*.352,y+.087,z+i*.012,.003,.008,.003,0x49637a)
 }
 for(let j=0;j<18;j++){
  let a=PI*j/18,b=PI*(j+1)/18;
  const v=(ang,d)=>[d*(.35-.016*S(ang)),y+.056+.169*S(ang),z+.117*C(ang)];
  face(v(a,-1),v(b,-1),v(b,1),v(a,1),0xe1ebfb,0,.847+.148*S(a))
  for(let d of [-1,1])face(v(a,d),v(b,d),[d*.355,y+.055,z],null,0xcedce9,0,.83+.149*S(a))
 }
 for(let k of [-1,1]){
  for(let j=0;j<16;j++){
   const q=(u,v)=>[k*(u-.5)*(.699-.043*(1-v)),y+.061+.154*(1-v),z+k*(.122-.067*(1-v)**2),u,v];
   patch(q(0,j/16),q(1,j/16),q(1,(j+1)/16),q(0,(j+1)/16),panel,WHITE)
  }
 }
}
function endTexture(m,front){
 if(m.id===4)return limoSkin(m,front)
 if(m.id===3)return taxiEnds(front)
 const {id}=m;
 return surface(1024,512,g=>{
  g.lineJoin='round';g.lineCap='round';
  g.fillStyle=gradient(g,512,[m.top,m.paint[2],m.paint[5],m.paint[6],m.paint[7],m.paint[5],m.paint[7],m.paint[5],0x151820]);g.fillRect(0,0,1024,512);
  let p=(c,w,...pts)=>outline(g,c,w,pts);
  let stripe=(col,y,hh)=>{g.fillStyle=col;g.fillRect(0,y,1024,hh)};
  const both=f=>{for(let s of [1,-1]){g.save();if(s<0){g.translate(1024,0);g.scale(-1,1)}f();g.restore()}};
  if(front){
   if(!id){
    stripe('#09131d',71,9);stripe('#d8edf9',74,5);
    both(()=>{
     p('#101926',0,[0,10],[144,20],[204,34],[266,75],[0,75]);p('#192c36',0,[0,83],[274,80],[206,112],[20,133],[0,126]);
     p('#e5f6ff',6,[3,71],[200,73],[269,76]);
     for(let k=0;k<3;k++){let x=43+k*55;g.fillStyle='#617388';g.fillRect(x,32+k*6,42,25);g.fillStyle='#d4ebfb';g.fillRect(x+5,40+k*6,33,10)}
     for(let k=0;k<4;k++)p('#c0cfda',2,[10,88+9*k],[220-k*31,86+8*k]);
     p('#202934',6,[5,76],[16,225],[38,292],[120,339])
    });
    grille(g,[[52,460],[87,371],[114,348],[908,348],[937,370],[972,460]],400,18);
    stripe('#c7d3d8',463,6);stripe('#141a21',480,32);badge(g,id,512,35,48);
   }else if(id===1){
    p('#10151a',0,[0,6],[351,45],[512,57],[673,45],[1024,6],[785,102],[548,88],[512,116],[476,88],[228,102]);
    both(()=>{
     p('#172336',0,[0,1],[115,13],[241,56],[289,107],[115,100],[33,65]);
     p('#eaf8ff',8,[14,15],[106,28],[214,64],[260,94]);p('#a6bece',5,[40,57],[127,81],[240,94]);
     p('#0a121a',0,[0,283],[84,311],[170,391],[10,411]);p('#e6fbff',7,[10,316],[86,329]);
    });
    badge(g,1,512,74,46);p('#101319',0,[119,463],[190,329],[800,329],[904,466]);
    for(let y=344;y<461;y+=13)p('#333841',4,[195,y],[806,y]);stripe('#10141e',475,37)
   }else{
    grille(g,[[246,26],[778,26],[744,178],[831,451],[842,475],[180,475],[194,449],[280,178]],278,19,'#dce2ea');
    for(let j=0;j<9;j++)both(()=>p('#b0b5bd',3,[264+27*j,32],[335+19*j,180],[191+32*j,467]));
    both(()=>{
     p('#1b2332',0,[0,0],[161,34],[274,145],[47,114]);p('#f2fbff',7,[9,7],[131,44],[253,135],[68,96]);
     for(let j=0;j<3;j++)p('#cad8e2',14,[50+48*j,43+16*j],[74+48*j,45+16*j]);
     p('#202933',0,[13,240],[143,269],[192,378],[46,420],[0,398]);p('#d4dde7',6,[21,260],[147,290],[185,373],[34,414])
    });g.fillStyle='#0d2341';g.beginPath();g.ellipse(512,144,62,45,0,0,T);g.fill();badge(g,2,512,144,104)
   }
  }else{
   if(!id){
    stripe('#181c27',63,25);stripe('#c3c7ca',64,3);stripe('#f4293c',75,8);
    both(()=>{
     p('#19111a',0,[0,60],[291,73],[215,145],[186,155],[0,157]);
     p('#941729',0,[0,80],[272,80],[207,139],[155,148],[0,147]);
     for(let j=0;j<7;j++)for(let k=0;k<24-j;k++){
      let xx=8+10*k+(j%2)*4,yy=87+j*8;g.fillStyle=(j*41+k*18)%5?'#ff5158':'#ffd7c1';g.fillRect(xx,yy,k%4?3:5,3)
     }
     p('#ff6569',4,[0,79],[279,81],[203,140],[10,149]);
     p('#08131f',4,[218,146],[205,271],[214,311],[245,324],[512,325]);
     p('#c21c32',11,[0,382],[170,382]);p('#c5d3dc',6,[0,409],[284,439],[526,439]);
     p('#c3cede',3,[8,158],[217,147],[275,90])
    });txt(g,'A    I    T    O',512,36,28,'#ffd1c8',219,600);txt(g,'问 界',259,231,20,'#d9e1eb',98,600);txt(g,'M 9',775,231,22,'#e6efff', 90,600);
    stripe('#1c2025',460,52)
   }else if(id===1){
    stripe('#151a22',0,15);stripe('#101219',80,33);txt(g,'T   E   S   L   A',512,98,20,'#fff',270,600);
    both(()=>{
     p('#211525',0,[0,46],[175,76],[335,88],[301,173],[69,165],[0,142]);
     p('#bb0e21',0,[0,65],[265,95],[310,115],[287,146],[123,145],[0,119]);p('#ff3d51',9,[9,68],[128,82],[287,106],[305,126]);
     p('#ddd8d1',6,[201,128],[300,132]);p('#2f0e17',4,[235,169],[229,246],[260,307],[512,317]);
     p('#121720',0,[0,317],[79,334],[161,406],[512,417],[512,512],[0,512]);p('#ee192b',10,[13,363],[117,386])
    });
    txt(g,'P L A I D',759,222,16,'#d7d9dd',83,600);stripe('#0c0f15',461,51)
   }else{
    p('#b8bdc3',11,[0,46],[322,77],[702,77],[1024,46]);
    both(()=>{
     p('#252329',0,[0,31],[259,81],[409,97],[276,170],[22,143]);p('#b3182b',0,[0,53],[233,94],[377,105],[265,150],[10,134]);
     for(let k=0;k<3;k++)p('#ff6055',10,[48+49*k,69+8*k],[28+49*k,121+4*k],[71+49*k,125+4*k]);
     p('#ff5454',6,[157,107],[352,114],[263,144],[74,132]);p('#393339',4,[256,145],[223,173],[236,281],[282,309],[512,311]);
     p('#272b30',0,[6,366],[108,387],[264,417],[512,422],[512,512],[0,512]);p('#b5babd',8,[15,414],[143,454],[514,464]);p('#d52d36',10,[19,336],[153,362])
    });g.fillStyle='#162b43';g.beginPath();g.ellipse(512,92,39,30,0,0,T);g.fill();badge(g,2,512,92,78);txt(g,'L E X U S',294,193,17,'#383f46',87,600);txt(g,'LS 500h',736,193,19,'#363d48',94,600)
   }
  }
  // Fade fascia reflections into the flank paint over the rounded corners.
  for(let b=0;b<2;b++){
   g.save()
   if(b){g.translate(1024,0);g.scale(-1,1)}
   let paint=gradient(g,512,m.paint)
   for(let i=0;i<93;i++){
    g.globalAlpha=(1-i/93)**2;g.fillStyle=paint;g.fillRect(i,front?123:161,1,355-(front?0:37))
   }
   g.restore()
  }
  // Let perimeter lighting wrap around the physical radius before meeting the flank.
  both(()=>{
   let y=front?[52,21,33,0,32][id]:[74,62,54,0,44][id]
   let low=front?[119,72,97,0,102][id]:[146,125,128,0,148][id]
   let a=front?'#102232':'#991427',b=front?'#e8f7ff':'#ff5365'
   p(a,0,[0,y-12],[11,y-7],[26,y+1],[36,low],[0,low])
   p(b,5,[0,y],[13,y+3],[34,y+7])
  })
  const y=front?[284,266,283,275,276][id]:[209,225,236,226,229][id];
  g.fillStyle='#101923';g.fillRect(389,y-44,246,88);
  g.fillStyle=id===2?'#0945af':gradient(g,512,['#fafff7','#fcfff4','#29c075','#007843']);g.fillRect(396,y-38,232,76);
  txt(g,['粤B·D90679','粤B·D03685','粤B·L580K'][id],512,y,41,id===2?'white':'#19262a',220,700)
 })
}
// Low resolution reflection atlas. The UV offset follows camera azimuth and road travel.
// It is a stylised environment map, independent of the live rear-view mirror passes.
let skyline
function reflectedCity(){
 if(skyline)return skyline
 const c=skyline=document.createElement('canvas');c.width=1024;c.height=256
 const g=c.getContext('2d')
 const stops=gradient(g,256,['#e7f4ff','#e1f1ff','#92b7cf','#61829e','#162538','#273a49','#91a1ac','#2e3843'])
 g.fillStyle=stops;g.fillRect(0,0,1024,256)
 for(let s=-1;s<=1;s++){
  g.save();g.translate(1024*s,0)
  for(let i=0;i<19;i++){
   const x=i*54,y=88+35*C(i*6.791)+30*S(i*4),w=32+17*S(i*15.316)
   g.fillStyle=i%3?'#182c43':'#52677f';g.fillRect(x,y,w,177-y)
   g.fillStyle='#d3f3ff';g.fillRect(x+2,y,2,173-y)
   g.fillStyle='#7693a980'
   for(let a=x+5;a<x+w-4;a+=6)for(let j=y+6;j<174;j+=6)g.fillRect(a,j,4,3)
   g.fillStyle='#1d3135'
   for(let k=0;k<7;k++){
    g.beginPath();g.arc(x+7*k,162+9*S(1.53*k+i),12+k*.6,0,T);g.fill()
   }
   if(i%5===1){g.fillStyle='#f5fbff83';g.fillRect(x+40,61,1.3,137)}
  }
  g.restore()
 }
 for(let i of [31,374,798]){
  let p=g.createLinearGradient(i-54,0,i+54,0)
  for(let [a,o]of [[0,0],[.415,.24],[.5,.94],[.545,.32],[1,0]])p.addColorStop(a,'rgba(239,249,255,'+o+')')
  g.fillStyle=p;g.fillRect(i-54,0,108,256)
 }
 return c
}
function shine(g,base,kind,offset){
 const env=reflectedCity(),glass=kind<2
 g.save();g.clearRect(0,0,512,256);g.drawImage(base,0,0)
 g.beginPath()
 if(kind===2)g.rect(0,0,512,233)
 else g.rect(0,3,512,250)
 g.clip()
 g.translate(-256,0)
 g.transform(1,kind===2?-.021:0,kind===3?.23:kind===0?.34:-.21,1,0,0)
 if(kind===3){g.translate(514,0);g.rotate(PI/2);g.translate(0,-256);g.scale(1,2)}
 const dx=-(offset-Math.floor(offset))*1024
 for(let j of [-1,0,1]){
  g.globalCompositeOperation='source-over';g.globalAlpha=glass?.203:kind===2?.063:.059
  g.drawImage(env,dx+1024*j,kind===2?-31:0)
 }
 g.restore()
}
function polish(m,c){
 const facing=reflectionView(),offset=(facing.yaw-c.h)*.158+c.h*.056-(c.travel||0)*.007
 if(m.glint!=null&&(abs(m.glint-offset)<.0015||facing.ms-m.lastShine<57))return
 m.glint=offset;m.lastShine=facing.ms
 for(let r of m.coat){
  shine(r.g,r.base,r.kind,offset+(r.kind===1?.25:.03))
  refreshTexture(r.id,r.g.canvas)
 }
}
function envTexture(m,kind){
 let target,base=document.createElement('canvas');base.width=512;base.height=256
 const id=surface(512,256,g=>{
  target=g
  let glass=kind<2,body=kind===2;
  g.fillStyle=gradient(g,256,glass?kind===0?[0x566f8a,0x8295a8,0x35556f,0x233a51,0x283f57,0x101c28,0x172433]:[0x263a4b,0x5b778e,0x324960,0x1d2c3e,0x0e1724,0x09131d]:body?m.paint:m.id===0?[0x2c4866,0x65839b,0x34536e,0x3d607a,0x4c6b82,0x5b7891,0x45637c,0x2a435b,0x65839b,0x29445c]:[m.paint[1],m.paint[4],m.paint[3],m.top,m.top,m.paint[4],m.paint[2],m.top,m.top,m.top,m.top,m.top,m.top,m.paint[2],m.top,m.top,m.paint[4],m.paint[3],m.paint[4],m.paint[1]]);
  g.fillRect(0,0,512,256);g.save();g.globalAlpha=glass?.064:.0;
  g.transform(1,0,kind===0?.55:-.38,1,0,0);
  for(let j=-4;j<18;j++){
   let x=47*j,y=82+48*C(j*17.9)+39*S(j*4.8),hh=glass?278:100;
   if(!glass)continue;
   g.fillStyle=glass?'#060f1f':'#081d30';g.fillRect(x,54+y*.7,46,hh);
   for(let k=0;k<14;k++){g.fillStyle='#7197ac';g.fillRect(x+3,61+y*.7+k*9,30,3)}
   g.fillStyle='#cad9f3';g.fillRect(x+35,54+y*.7,2,hh);
  }
  g.restore();
  if(m.id===4&&!glass){
   if(body){
    g.fillStyle=gradient(g,34,[0xf8ead4,0xc4ae91,0xae957d,0x826e58]);g.fillRect(0,0,512,34)
    g.fillStyle='#ffedd1';g.fillRect(0,32,512,1.2)
   }else{
    g.fillStyle=gradient(g,256,[0x8b715c,0xc1a98e,0xf0dcc2,0xdfceb8,0xd1b99c,0xe9d7be,0xf6e3c7,0xac9276]);g.fillRect(0,0,512,256)
   }
  }
  if(body){
   let edge=g.createLinearGradient(0,0,512,0)
   ;[[0,.04],[.135,.16],[.29,0],[.64,.02],[.805,.15],[1,.025]].forEach(([x,t])=>edge.addColorStop(x,'rgba(224,243,255,'+t+')'))
   g.fillStyle=edge;g.fillRect(0,0,512,256)
   for(let j=0;j<2;j++){
    g.save();g.translate(0,35+107*j);g.transform(1,-.035,0,1,0,0)
    let sheen=g.createLinearGradient(0,-5,0,39)
    sheen.addColorStop(0,'#ebfaff00');sheen.addColorStop(.12,j?'#a7d0ec1f':'#f1f8ff4c');sheen.addColorStop(1,'#a6d5f800')
    g.fillStyle=sheen;g.fillRect(0,-5,512,44);g.restore()
   }
  }
  if(glass){g.fillStyle='#0a1422';g.fillRect(0,0,512,5);g.fillRect(0,251,512,5);
   if(kind){
    g.fillStyle='#02081531'
    for(let j=0;j<(m.id?2:3);j++){
     const x=143+j*116
     g.beginPath();g.roundRect(x,85,39,67,11);g.fill()
     g.beginPath();g.roundRect(x-9,156,65,139,20);g.fill()
    }
   }
  }
  if(body){
   let base=m.id===0?212:207
   for(let i=0;i<2;i++){
    let a=g.createLinearGradient(0,-4,0,14)
    a.addColorStop(0,'#0c112300');a.addColorStop(.38,'#0d20355a');a.addColorStop(.43,'#e8f5ff57');a.addColorStop(1,'#d2eeff00')
    g.save();g.translate(0,i?base:28)
    g.transform(1,i?-.057:-.013,0,1,0,0);g.fillStyle=a;g.fillRect(0,-4,512,18);g.restore()
   }
   for(let z of [m.front,m.rear]){
    const len=m.dim[0]/1000-2*m.rad
    const x=((z-m.rad+m.L)/len)*512
    const ht=spline(m.profile,z,2)-m.skirt
    g.save();g.translate(x,256*(1-(m.radius-m.skirt)/ht))
    g.scale(512/len,256/ht)
    let grad=g.createRadialGradient(0,0,m.radius+.03,0,0,m.radius+.216)
    grad.addColorStop(0,'#1a233423');grad.addColorStop(.12,'#0d0f1a2a');grad.addColorStop(.28,'#edf7ff3f');grad.addColorStop(1,'#dbeeff00')
    g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore()
   }
  }
  if(glass){
   g.save();g.globalCompositeOperation='destination-in';g.fillStyle=kind?'rgba(0,0,0,.69)':'rgba(0,0,0,.56)';g.fillRect(0,0,512,256);g.restore()
  }
  base.getContext('2d').drawImage(g.canvas,0,0)
  shine(g,base,kind,kind===1?.25:.03)
 },kind<2?4:0)
 m.coat.push({kind,id,base,g:target})
 return id
}
const cross=(x)=>pow(max(0,1-abs(x)**3.36),.43)
const transverse=n=>Array.from({length:n+1},(_,i)=>S(PI*(i/n-.5)))
const span=(a,b,n)=>Array.from({length:n+1},(_,j)=>mix(a,b,j/n));
const list=(lo,hi,steps,add=[])=>[...new Set([...span(lo,hi,steps),...add.filter(k=>k>lo&&k<hi)])].sort((a,b)=>a-b);
function grid(xs,ys,fn,tex,brightness=1){
 let row;
 for(let i=0;i<xs.length;i++){
  const pts=ys.map(y=>fn(xs[i],y));
  if(row)for(let j=1;j<ys.length;j++)patch(row[j-1],row[j],pts[j],pts[j-1],tex,WHITE,typeof brightness==='function'?brightness(xs[i],ys[j]):brightness);
  row=pts
 }
}
function strip(path,color,tex=0){
 for(let i=1;i<path.length;i++)face(path[i-1][0],path[i-1][1],path[i][1],path[i][0],color,tex)
}
function mirrors(m){
 const {id,W}=m;
 for(let sign of [-1,1]){
  // Mirror arm, black perimeter, paint and reflective insert.
  let mx=m.mirror,my=m.headY+.027,mz=-.845;
  box(sign*(W-.011),my-.007,mz,.21,.043,.065,dark);
  const size=id===1?.0855:id===2?.108:.115;
  blob(sign*mx,my+.065,mz,size,.066,.088,dark,16,7);
  blob(sign*mx,my+.078,mz-.023,size,.054,.076,m.top,16,6);
  blob(sign*mx,my+.063,mz+.058,size*.915,.049,.039,0x829baf,16,6);
  box(sign*(mx+.032),my+.061,mz-.082,.099,.008,.009,0xeaf6ff)
  if(id===3){
   for(let [off,col] of [[-.014,0x223542],[0,0xe2ecf6],[.005,0x7698b2]]){
    strip(span(-.22,1.25,18).map(t=>[0,1].map(k=>[sign*(mx+size*S(t)),my+.062+off+.007*k+.008*S(t),mz-.093*C(t)])),col)
   }
   blob(sign*mx,my+.012,mz+.013,.023,.012,.021,0x16212b)
  }
 }
}
function body(m){
 const {id,L,W,profile,roof,rad,front,rear,radius:r,skirt:y0,paint:pal}=m;
 m.coat=[]
 const windTex=envTexture(m,0),sideTex=envTexture(m,1),doorTex=id===3?0:envTexture(m,2),baseTex=envTexture(m,3);
 const roofTex=id===0?surface(32,128,g=>{g.fillStyle=gradient(g,128,[0x84919d,0xb0c1cf,0xe5e9ed,0xf6f9fc,0xc4ccd4,0xa1b0bc]);g.fillRect(0,0,32,128)}):baseTex
 const n=-L+rad,f=L-rad,top=z=>spline(profile,z,1),shoulder=z=>spline(profile,z,2),width=z=>W*spline(profile,z,3);
 const carves=[[0,.938],[.062,.983],[.145,.998],[.207,1],[.233,.995],[.259,.997],[.56,.981],[.77,.948],[.85,.96],[.902,.977],[.946,.972],[1,.955]];
 const side=(z,t)=>{
  const haunch=.009*Math.exp(-((Math.min(abs(z-front),abs(z-rear))/.486)**2)-((t-.21)/.26)**2)
  const hollow=.011*Math.exp(-(((z-.13)/1.1)**2)-((t-.596)/.23)**2)
  return width(z)*spline(carves,t,1)+haunch-hollow
 };
 const hood=(z,x)=>mix(top(z)+.012,shoulder(z),pow(abs(x),3))+.015*Math.exp(-((abs(x)-.755)**2)/.013)*(id?1:.48)-.0035*Math.exp(-((abs(x)-.63)**2)/.004);
 const bands=list(0,1,15,carves.map(q=>q[0]).concat([.5,.033,.025,.478,.522,.935]));
 const tireZ=z=>min(abs(z-front),abs(z-rear)),arch=r+.041;
 const archY=d=>d<arch?sqrt(max(0,arch*arch-d*d))+r:d<arch+.044?mix(r,y0,(d-arch)/.044):y0;
 const Z=list(n,f,83,[front,rear].flatMap(k=>[...span(0,PI,50).map(a=>k+arch*C(a)),k-arch-.044,k+arch+.044]));
 const bodyY=(z,t)=>mix(shoulder(z),y0,t);
 for(let sign of [-1,1]){
  let vert=(z,t)=>{
   let y=max(bodyY(z,t),archY(tireZ(z))),u=(shoulder(z)-y)/(shoulder(z)-y0);
   return [side(z,u)*sign,y,z,(z-n)/(f-n),u]
  }
  grid(Z,bands,vert,id===3?taxiDoor(m,sign):doorTex,(z,t)=>(sign<0?1:.95)*(.967+.03*C(3*z+t)+.025*S(4*z)));
  const lower=Z.map(z=>{let p=vert(z,1);return [p,[sign*min(.63,abs(p[0]))*.98,p[1]-.002,z]]});strip(lower,0x10121c);
  for(let k of [front,rear]){
   let outline=[k-arch-.044,...span(PI,0,54).map(a=>k+arch*C(a)),k+arch+.044];
   let arc=outline.map(z=>{
    let p=vert(z,1);p[0]+=sign*.002;
    let a=Math.atan2(z-k,max(.001,p[1]-r)),z1=clamp(z+.021*S(a),n,f),h=p[1]+.024*C(a);
    let v=clamp((shoulder(z1)-h)/(shoulder(z1)-y0),0,1)
    return [p,[sign*(side(z1,v)+.007),h,z1]]
   });
   strip(arc,id===3?0xe1ebf4:id?tint(pal[5],pal[2],.47):0x1e242b);
   strip(arc.map(([p,q])=>[p,[p[0]-sign*.018,p[1]-.018,p[2]]]),dark)
  }
  for(let [u,dx,col] of [[.096,id===3?.003:.014,pal[3]],[.908,.026,id===1?dark:silver],[.97,.024,dark]]){
   let line=Z.map(z=>{let p=vert(z,u);if(u>.85&&tireZ(z)<arch+.04) return [p,p];p[0]+=sign*.004;return [p,[p[0],p[1]+dx,p[2]]]});
   strip(line,col)
  }
  // A tapered character line above the sill and the small break in the rocker moulding.
  const z0=front+arch+.05,z1=rear-arch-.05
  for(let [u,h,t,col]of id===3?[]:[[.731,.006,.003,pal[7]],[.741,.008,.004,pal[2]],[.885,.009,.007,dark],[.932,.004,.008,pal[1]]]){
   strip(span(z0,z1,52).map(z=>{
    const k=(z-z0)/(z1-z0),v=u-.069*k+.041*S(k*PI)
    const p=vert(z,v);p[0]+=sign*t
    return [p,[p[0],p[1]+h*S(PI*k),p[2]]]
   }),col)
  }
  // Recessed charging / filler door, stamped into the rear quarter panel.
  if(id!==1&&sign===(id?-1:1)){
   let k=rear+(id===3?.233:id?.455:.286),half=id?.079:.111,center=.119
   const lip=(a,r)=>{
    const zz=k+half*Math.sign(C(a))*abs(C(a))**.45*r
    const t=center+.082*Math.sign(S(a))*abs(S(a))**.45*r
    let p=vert(zz,t);p[0]+=sign*.006;return p
   }
   strip(span(0,T,42).map(a=>[lip(a,1),lip(a,.966)]),tint(pal[6],dark,.43))
  }
  // Pressed bonnet channels follow the local curvature all the way to the cowl.
  for(let [u,w,col]of [[.78,.006,pal[2]],[.632,.004,pal[5]],[.872,.004,0x252932],[.879,.004,pal[1]]]){
   strip(span(n,roof[0][0]+.042,44).map(z=>{
    let k=(z-n)/(roof[0][0]+.042-n)
    return [0,1].map(j=>{
     let q=u-.11*(1-k)+j*w
     return [sign*q*side(z,0),hood(z,q)+.0025,z]
    })
   }),col)
  }
  if(id>0)strip(span(hiForTrunk(),f,18).map(z=>[.802,.808].map(q=>[sign*q*side(z,0),hood(z,q)+.003,z])),tint(pal[7],dark,.53))
  function hiForTrunk(){return min(f,roof.at(-1)[0]-.042)}
  // Individually pressed door shuts and handles.
  for(let [i,k] of m.split.entries()){
   const path=span(.017,.899,24).map(t=>{
    let z=k+(.075*(i===0?1:-1))*t*t-(i===2?.245:0)*t**3;
    let p=vert(z,t);p[0]+=sign*.004;
    return [p,[p[0],p[1],p[2]+.009]]
   });
   strip(path,tint(pal[6],dark,.58));
   if(i){let z=k-.188,y=bodyY(z,.141),x=sign*side(z,.141);
    blob(x,y,z,.014,.023,.112,tint(pal[6],dark,.83),24,7)
    blob(x+sign*.008,y+.003,z,.011,.015,.102,id===1?0x262832:0xc6cbd2,22,8)
    box(x+sign*.018,y+.006,z,.003,.004,.172,id===1?0x7e8186:0xfafafa)
    box(x+sign*.019,y+.001,z+.057,.003,.012,.003,0x4f5356)
   }
  }
  if(id===4){
   // Hand-applied pinstripe, bright rocker moulding and flush door handles.
   for(const [h,w,c] of [[.13,.003,0xf6e1c8],[.139,.002,0xbd9e78],[.846,.013,silver],[.862,.006,steel]])
    strip(span(h<.5?n:z0,h<.5?f:z1,96).map(z=>[h,h+w].map(t=>{const p=vert(z,t);p[0]+=sign*.006;return p})),c)
   const v12=surface(256,96,g=>{g.fillStyle='#191d24';g.fillRect(0,0,256,96);txt(g,'V12',128,51,77,'#e2e5ef',190,600)})
   wall(sign*(side(-1.27,.24)+.008),bodyY(-1.27,.24),-1.27,.132,.05,-sign*PI/2,WHITE,v12)
  }
  if(id===3){
   // Follow the longitudinal crease on both doors and the rear wheel housing.
   for(let [depth,band,col] of [[.171,.006,0x91adc9],[.179,.004,0xeaf7ff],[.803,.007,0x637b90],[.814,.011,0xf4fbff]]){
    strip(span(depth<.5?-1.66:z0,depth<.5?1.77:z1,72).map(z=>{
     const t=depth-(depth>.5?.035:.012)*(z+.58)
     return [t,t+band].map(d=>{let p=vert(z,d);p[0]+=sign*.004;return p})
    }),col)
   }
   for(let z of [.022,1.103]){
    const x=sign*side(z,.141),y=bodyY(z,.141)
    blob(x+.011*sign,y-.023,z,.011,.021,.076,0x536779,20,8)
    blob(x+.019*sign,y-.005,z,.015,.015,.093,0xcedae5,22,7)
    box(x+.033*sign,y-.002,z,.002,.006,.144,0xffffff)
    box(x+.034*sign,y-.005,z+.051,.003,.017,.004,0x495f75)
    blob(x+.034*sign,y-.006,z-.053,.002,.005,.01,0x202830)
   }
  }
  if(!id){box(sign*.989,1.009,-1.376,.009,.064,.192,0x111d28);box(sign*.996,1.013,-1.375,.01,.019,.142,steel)}
  if(id===1)face([sign*.969,.81,-1.31],[sign*.961,.803,-1.133],[sign*.961,.746,-1.159],null,dark);

 }
 for(let row of (id===3?[Z.filter(z=>z< -1.235),Z.filter(z=>z>2.14)]:[Z]))grid(row,transverse(40),(z,x)=>[side(z,0)*x,hood(z,x),z,(z-n)/(f-n),(x+1)/2],baseTex,(z,x)=>.98-.068*S(4*z+x));
 plane(0,y0,0,1.46,2*L-.33,0x14171e);
 // Fascias are curved in both directions. Texture registration shares the same surface as the lamp lenses.
 for(let dir of [-1,1]){
  let z=dir===1?f:n,cap=endTexture(m,dir===-1);
  let at=(x,t,push=0)=>{
   let d=rad*cross(x),u=dir===-1&&id===1?.302:.143;
   let lip=.061*(1-abs(x)**6)*Math.exp(-t*38);
   let round=u*(2*t-1)**2+.052*Math.exp(-((t-.73)**2)*101)-.052*Math.exp(-((.5-.73)**2)*101);
   let crown=mix(hood(z,x),shoulder(z),abs(x)**14)
   return [x*side(z,t)*dir,mix(crown,y0,t)-.018*(1-abs(x)**6)*Math.exp(-t*27),dir*(L-rad+d*(1-round-lip)+push),(x+1)/2,t]
  };
  const X=transverse(70);
  grid(X,bands,at,cap,x=>.986-.046*abs(x)**6);
  grid(X,span(0,1,5),(x,t)=>{const p=at(x,0);return [p[0],mix(hood(z,x),p[1],t)-.018*t**3*(1-x**6),mix(z,p[2],t),dir===1?.93+.07*t:.07*(1-t),(x+1)/2]},baseTex);
  grid(X,[0,1],(x,t)=>{const p=at(x,1);return [p[0],y0,mix(z,p[2],t),t,(x+1)/2]},0,.1);
  let line=(xa,xb,a,b,h,col)=>strip(span(xa,xb,35).map(x=>{let t=mix(a,b,(x-xa)/(xb-xa));return [at(x,t,.0016),at(x,t+h,.0016)]}),col,LIT);
  for(let s of [-1,1]){
   if(id===3)continue;
   if(id===4){/* optical modules are separate meshes */}
   else if(dir===1){
    if(!id){line(s*.018,s*.995,.149,.148,.013,0xff3e4e);line(s*.608,s*.945,.267,.277,.008,0xff4344)}
    else if(id===1)line(s*.411,s*.961,.219,.13,.02,0xff1e35);
    else for(let j=0;j<3;j++)line(s*(.917-.09*j),s*(.951-.09*j),.137+.013*j,.237,.019,0xff4036)
   }else{
    if(!id)line(s*.012,s*.963,.141,.136,.009,0xeffaff);
    if(id!==1)for(let j=0;j<3;j++)line(s*(.867-.1*j),s*(.926-.1*j),.083+j*(id?.03:.01),.082+j*(id?.03:.01),.023,0xe2f4ff);
    if(id===1)line(s*.562,s*.951,.124,.037,.012,0xf7faff)
   }
   // Thin wraparound lenses.
   let start=(dir===1?[74,62,54,0,44][id]:[52,21,33,0,32][id])/512;
   let low=(dir===1?[146,125,128,0,148][id]:[119,72,97,0,102][id])/512;
   let p=(k,t)=>{let zz=z-dir*k;return [s*(side(zz,t)+.005),bodyY(zz,t),zz]};
   // Carry each optical strip right round the curved end cap and onto the fender.
   const point=(u,v)=>{
    if(u>=0){
     let k=u*([.225,.311,.286,0,.246][id]),a=start-.034*u
     return p(k,a+(low-start)*(1-.94*u)*v)
    }
    const w=1-.084*u*u,t=mix(start,low,v)
    const xyz=at(w*s*dir,t,.0065)
    xyz[0]+=s*.005;return xyz
   }
   const across=span(-1,1,44)
   for(let k=0;k<9;k++){
    const clr=k===0?(dir<0?0xeafaff:0xff2639):k===3?(dir<0?0x63798a:0xe53646):k===8?0x707b83:dir<0?0x122233:0x941223
    strip(across.map(u=>[point(u,k/9),point(u,(k+1)/9)]),clr,k===0?LIT:0)
   }
  }
  // The lens reflectors, washer caps, lower valance and parking sensors stand proud of the paint.
  const stroke=(points,dy,col,offset=.005,tex=0)=>{
   let seq=[]
   for(let i=1;i<points.length;i++){
    let [x,y]=points[i-1],[a,b]=points[i],count=max(2,Math.ceil(abs(x-a)*53))
    for(let j=0;j<=count;j++){
     let t=j/count,u=mix(x,a,t),v=mix(y,b,t)
     seq.push([at(u,v,offset),at(u,v+dy,offset+.0004)])
    }
   }
   strip(seq,col,tex)
  }
  const disc=(x,t,w,h,depth,col,lit=0,n=16)=>{
   const p=a=>at(x+w*C(a),t+h*S(a),depth)
   for(let j=0;j<n;j++)face(p(T*j/n),p(T*(j+1)/n),at(x,t,depth+.001),null,col,lit,.884+.113*S(PI+j*T/n))
  }
  if(id===4)limoDetail(dir,stroke,disc)
  else if(id===3){
   const nose=dir<0,mid=nose?.149:.078
   // The plate, oval badge, camera and chrome garnish stand proud of the curved hatch.
   for(const [x,y,w,h,d,col] of [[0,mid,.097,.064,.012,0x546679],[0,mid,.094,.06,.014,0xe1e9f0],[0,mid,.086,.053,.016,0x071d37]]){
    disc(x,y,w,h,d,col,0,48)
   }
   const emblem=surface(256,128,g=>{g.fillStyle='#0d2340';g.fillRect(0,0,256,128);txt(g,'BYD',128,62,95,'#f4f8ff',235,900)})
   grid(span(-.061,.061,10),span(-.034,.034,4),(x,y)=>[...at(x,mid+y,.023).slice(0,3),.5+x/.122,.5+y/.068],emblem)
   const py=nose?275/512:226/512
   for(let x of [-.259,.255])stroke([[x,py-.09],[x+.005,py-.09]],.185,0x394554,.009)
   for(let s of [-1,1]){
    stroke([[s*.259,py-.094],[0,py-.094]],.008,0x223643,.008)
    stroke([[s*.259,py+.091],[0,py+.091]],.007,0x8295ac,.007)
    for(const sensor of [.35,.717]){
     const y=nose?.666:.723
     disc(s*sensor,y,.015,.018,.006,0x44596b)
     disc(s*sensor,y,.012,.014,.008,0xeff5fa)
    }
   }
   if(nose){
    // Individual lower grille slats, with a second setback surface for the openings.
    for(let j=0;j<6;j++){
     let w=.412+.021*j,t=.723+j*.025
     stroke([[-w,t],[w,t]],.016,0x080e16,.008)
     stroke([[-w,t],[w,t]],.004,0x657482,.012)
    }
    for(let j=-4;j<=4;j++)stroke([[j*.091,.72],[j*.091+.009,.72]],.136,0x1e2933,.014)
   }else{
    for(const [y,h,col] of [[.282,.027,0x506677],[.279,.013,0xf5fcff],[.306,.004,0x8ca3b4],[.638,.009,0x6f8293],[.648,.006,0xf2fcff]])
     stroke([[-.69,y-.02],[0,y],[.69,y-.02]],h,col,.009)
    stroke([[-.117,.311],[.117,.311]],.022,0x172330,.011)
    disc(0,.325,.015,.012,.019,0x7394ac)
   }
  }
  for(let s of [-1,1]){
   if(id===3){
    if(dir<0){
     for(let j=0;j<4;j++){
      const x=s*(.76+j*.035)
      stroke([[x,.55],[x+s*.022,.55]],.126-j*.008,0x0e1922,.008)
      stroke([[x,.55],[x+s*.008,.55]],.117-j*.008,0x74818e,.011)
     }
     stroke([[.728*s,.679],[.86*s,.648],[.916*s,.603]],.025,0x4f6779,.012)
     stroke([[.734*s,.68],[.86*s,.65],[.91*s,.61]],.011,0xe9f9ff,.014,LIT)
     for(let j=0;j<9;j++)disc(s*(.492+j*.049),.252+.019*S(j*.45),.008,.008,.012,0xd2eeff,LIT,10)
     for(let [t,v,w]of [[.787,.181,.073],[.592,.206,.058]]){
      for(let [mul,push,col,lit] of [[1,.003,0x13191f,0],[.89,.006,0xd6e5f2,0],[.71,.008,0x324558,0],[.49,.011,0xc5e3fd,LIT],[.22,.012,0xffffff,LIT]])
       disc(t*s,v,w*mul,w*mul*1.08,push,col,lit,28)
     }
     stroke([[.94*s,.084],[.765*s,.119],[.465*s,.153],[.419*s,.265]],.011,0xfcfeff,.009,LIT)
     stroke([[.416*s,.154],[.302*s,.123],[.07*s,.126]],.013,0xc4d8e4)
     stroke([[.069*s,.881],[.487*s,.874],[.83*s,.823]],.008,0x547794)
    }else{
     for(let j=0;j<12;j++){
      let x=.444+.04*j
      stroke([[x*s,.202],[(x+.018)*s,.198]],.024+.002*j,0xff6259,.009,LIT)
     }
     stroke([[.474*s,.177],[.71*s,.194],[.942*s,.179]],.008,0xfbddd1,.011,LIT)
     stroke([[.993*s,.121],[.809*s,.178],[.611*s,.189],[.414*s,.161]],.019,0xf33428,.008,LIT)
     stroke([[.84*s,.747],[.481*s,.751]],.014,0xec2224,.008,LIT)
     stroke([[.298*s,.846],[.853*s,.822]],.012,0xa7b7c1)
    }
    let p=(z0,t)=>[s*(side(z0,t)+.006),bodyY(z0,t),z0]
    // Continue the bezel over the round front and rear corners. Both faces share the same outer end.
    const start=dir<0?.049:.083,end=dir<0?.218:.24,ink=dir<0?0x243141:0x98202c
    const join=(t,f)=>{
     const a=start,b=end
     if(t>0)return p(z-dir*(dir<0?.247:.38)*t,mix(a-.012*t,b-(b-a)*t-.012*t,f))
     let u=1+t*t*(-.094),pt=at(u*s*dir,mix(a+.023*(-t),b+.027*(-t),f),.003)
     pt[0]+=s*.006;return pt
    }
    const row=span(-1,1,52)
    // Split the outer lens into nested curved ribbons to avoid slicing through the fender.
    for(let j=0;j<11;j++){
     strip(row.map(t=>[join(t,j/11),join(t,(j+1)/11)]),j===0?(dir<0?0xe2f2f5:0xff2d34):j===2?(dir<0?0x516372:0xd2212e):ink,j===0?LIT:0)
    }
    continue
   }
   if(id===4)continue
   for(let u of [.415,.845]){
    let tv=dir>0?.674:.568
    disc(u*s,tv,.016,.017,.0027,dark)
    disc(u*s,tv,.013,.014,.0037,pal[4])
   }
   if(dir<0){
    for(let k=0;k<3;k++){
     let u=[.872,.782,.682][k],v=.088+k*.011
     if(id===1){u=.894-k*.114;v=.083+.021*k}
     if(id===2){u=.882-k*.101;v=.103+.037*k}
     disc(s*u,v,.044,.036,.004,0x141f2f)
     disc(s*u,v,.04,.03,.006,0x617186)
     disc(s*u,v,.031,.023,.008,0x15243b)
     disc(s*u,v,.023,.015,.009,0x8cacc2)
     disc(s*(u+.004),v-.004,.014,.009,.011,0xf6fcff,LIT)
    }
    if(!id){
     for(let k=0;k<4;k++)stroke([[s*(.591+.049*k),.18+.016*k],[s*.947,.181+.022*k]],.005,0x9fd8ee,.007,LIT)
     stroke([[s*.038,.891],[s*.768,.895],[s*.932,.879]],.011,silver,.008)
    }
    if(id===1){
     for(let j=0;j<5;j++)stroke([[0,.689+j*.043],[s*(.574+j*.04),.684+j*.045]],.011,0x353842,.008)
     stroke([[s*.459,.176],[s*.717,.122],[s*.94,.039]],.013,0xe4f5ff,.01,LIT)
     stroke([[s*.669,.776],[s*.839,.644],[s*.984,.621]],.017,0x141823,.011)
    }
    if(id===2){
     const spine=[[s*.522,.053],[s*.474,.22],[s*.461,.341],[s*.517,.604],[s*.648,.932]]
     for(let [shift,col]of [[-.015,0x686e74],[0,0xd4e1ea],[.012,0x222931]])stroke(spine.map(([x,t])=>[x+s*shift,t]),.035,col,.01)
     for(let k=0;k<10;k++){
      const u=.028+.044*k
      stroke([[s*u,.068],[s*.841*u,.345],[s*1.285*u,.903]],.011,0x7f858c,.004)
     }
     stroke([[s*.49,.26],[s*.733,.214],[s*.88,.182],[s*.938,.139]],.013,0xf0fbff,.011,LIT)
    }
   }else{
    if(!id){
     // Twin crystalline rear lamp signatures with recessed dark lenses.
     for(let k=0;k<2;k++){
      const cx=.628+k*.216
      disc(s*cx,.218,.112,.062,.006,0x440e19)
      const shape=[[cx-.092,.197],[cx-.035,.193],[cx,.211],[cx+.044,.186],[cx+.086,.19],[cx+.074,.225],[cx-.001,.257],[cx-.071,.23],[cx-.092,.197]].map(([x,t])=>[x*s,t])
      stroke(shape,.014,0xfb2542,.011,LIT)
      stroke(shape,.005,0xffafa3,.012,LIT)
     }
     stroke([[s*.507,.282],[s*.821,.286],[s*.97,.27]],.005,0xc9d2db,.009)
    }else if(id===1){
     stroke([[s*.403,.212],[s*.603,.17],[s*.91,.124]],.034,0x7e0919,.007)
     stroke([[s*.408,.212],[s*.611,.178],[s*.91,.125]],.014,0xff2a3c,.009,LIT)
     stroke([[s*.431,.286],[s*.738,.262],[s*.927,.218]],.012,0xa60921,.006)
     for(let k=0;k<3;k++){
      let x=s*(.16+.155*k)
      let p=at(x,.858,.013),q=at(x,.981,.024)
      face(p,q,[q[0],y0,q[2]-.092],[p[0],p[1]-.047,p[2]-.104],0x232932)
     }
    }else{
     for(let i=0;i<3;i++){
      let u=.883-.103*i
      stroke([[s*u,.114+.02*i],[s*(u+.039),.224+.013*i],[s*(u-.033),.231+.014*i]],.026,0xfa2f39,.009,LIT)
      stroke([[s*u,.11+.02*i],[s*(u+.039),.22+.013*i],[s*(u-.033),.227+.014*i]],.007,0xffb09d,.011,LIT)
     }
     stroke([[s*.293,.223],[s*.462,.289],[s*.676,.259]],.013,0xff4240,.009,LIT)
     stroke([[s*.192,.822],[s*.666,.821],[s*.881,.778]],.013,silver,.008)
    }
   }
  }
  // Recessed plate surround and the small reverse camera under the tail lift.
  const plateY=(dir<0?[284,266,283,275,276][id]:[209,225,236,226,229][id])/512
  stroke([[-.24,plateY-.083],[.24,plateY-.083]],.007,0x090e16,.003)
  for(let s of [-1,1])for(let a of [-1,1])disc(.204*s,plateY+a*.061,.006,.006,.003,0xc4cbd0,0,9)
  if(dir>0){disc(0,plateY-.102,.017,.013,.003,0x090f19);disc(0,plateY-.104,.009,.008,.004,0x436677)}
  stroke([[-.884,.945],[0,.961],[.884,.945]],.022,0x0e151a,.012)
  if(dir===1&&id===1){
   strip(X.map(x=>{let p=at(.951*x,0);return [[p[0],p[1]+.025,p[2]-.08],[p[0],p[1]+.049,p[2]+.004]]}),dark);
   strip(X.map(x=>{let p=at(.951*x,0);return [[p[0],p[1]+.049,p[2]+.004],[p[0],p[1],p[2]]]}),0x22242c)
  }
 }
 if(id===4){
  ornament(0,hood(-2.384,0)+.056,-2.384)
  for(let sign of [-1,1]){
   strip(span(-2.396,-1.317,32).map(z=>[.021,.026].map(x=>[sign*x,hood(z,x)+.003,z])),0x94806a)
  }
 }
 // Curved greenhouse, windshield, DLO trim and individual pillars.
 const lo=roof[0][0],hi=roof.at(-1)[0];
 const R=list(lo,hi,103,[m.wind,m.back,...m.pillars,...roof.map(p=>p[0])]);
 const roofPt=(z,u)=>{
  let w=spline(roof,z,2),y=spline(roof,z,1),h=spline(roof,z,3),edge=Math.min(.088,Math.max(0,(y-h)*.435));
  return [u*w,y-(id===2?.003:0)-edge*(.41*u*u+.28*u**6+.31*u**16),z]
 }
 // Actual wiper arms, rubber blades and small ceramic border. Heating strips are rear-only.
 const overGlass=(u,z,delta=.006)=>{const p=roofPt(z,u);p[1]+=delta;return p}
 for(let j of [-1,1]){
  const row=span(0,1,34)
  let at=(k,d,w)=>overGlass(j===-1?-.919+.974*k:-.003+.902*k,lo+.084+.063*k+.025*S(PI*k)+(j>0?.039:0)+w,d)
  strip(row.map(k=>[at(k,.013,0),at(k,.014,.014)]),0x10151e)
  strip(row.map(k=>[at(k,.015,.013),at(k,.015,.016)]),0x536171)
  strip(row.map(k=>{
   let x=(j<0?-.098:.738)-.37*k,z=lo+.044+.101*k+(j>0?.034:0)
   return [overGlass(x,z,.015),overGlass(x+.011,z+.008,.015)]
  }),0x111821)
 }
 for(let [z,col,w]of [[lo+.018,0x10151a,.028],[m.wind-.031,0x0b1015,.032],[m.back,0x151920,.031],[hi-.031,0x141a1c,.027]]){
  strip(span(-.946,.946,52).map(u=>[overGlass(u,z),overGlass(u,z+w)]),col)
 }
 for(let z of span(m.back+.065,hi-.107,m.id?10:8)){
  strip(span(-.876,.876,27).map(u=>[overGlass(u,z,.0038),overGlass(u,z+.0017,.0038)]),0x354257)
 }
 if(id===2){
  let z=m.back-.073
  blob(0,roofPt(z,0)[1]-.009,z,.034,.043,.086,m.top,20,8)
 }
 const shoulderWidth=z=>{
   const w=side(clamp(z,n,f),0)
   if(z>=n&&z<=f)return w
   return w*max(.25,1-(max(n-z,z-f)/(rad*.811))**(1/.43))**(1/3.36)
 }
 const glassPt=(z,t,sgn,push=0)=>{
  let [xx,yy]=roofPt(z,1),wl=shoulderWidth(z)-.011,yb=shoulder(clamp(z,n,f))-.021;
  let dx=mix(wl,xx,t)+.024*S(t*PI);
  return [sgn*(dx+push),mix(yb,yy,t),z]
 }
 for(let [z1,z2,type] of [[lo,m.wind,0],[m.wind,m.back,1],[m.back,hi,2]]){
  let glass=type!==1||id===1,us=transverse(38);
  grid(list(z1,z2,39),us,(z,u)=>[...roofPt(z,u),(u+1)/2,(z-z1)/(z2-z1)],glass?windTex:roofTex,(z,u)=>glass?(type===1?.51:.94):1);
  if(type===1&&id!==1&&id!==3){
   let a=z1+.088,b=id===4?1.142:id?.729:z2-.165;
   grid(span(a,b,24),span(-.84,.84,12),(z,u)=>{let p=roofPt(z,u);p[1]+=.003;return [...p,(u+.84)/1.68,(z-a)/(b-a)]},windTex,.57)
  }
  for(let sign of [-1,1]){
   const edge=span(z1,z2,42).map(z=>[roofPt(z,sign),roofPt(z,sign*(type!==1?.933:.914))].map(([x,y,z])=>[x,y+.005,z]));
   strip(edge,id===1?pal[2]:m.top)
  }
 }
 for(let sign of [-1,1]){
  grid(R,span(0,1,10),(z,t)=>[...glassPt(z,t,sign),(z-lo)/(hi-lo),1-t],sideTex,sign<0?.96:.77);
  let [b,c,d]=m.pillars;
  const trim=id===1?0x16191c:0xdce3e9;
  for(let [k,thickness,slant,col] of [[lo,.119,.019,m.top],[b,.101,-.056,dark],[c,id?.038:.076,-.084,dark],[d,.02,id?-.47:-.29,trim],[d+.012,.92,id?-.47:-.29,m.top]]){
   let V=span(0,1,15);
   let count=thickness>.24?37:3;
   for(let i=0;i<count;i++){
    let line=V.map(t=>[i,i+1].map(j=>glassPt(clamp(k+thickness*(j/count)+slant*t**1.65,lo,hi),t,sign,.004)));
    strip(line,col)
   }
  }
  for(let [t1,t2,col] of [[0,.074,dark],[.024,.051,trim],[.871,1,m.top],[.875,.909,trim]]){
   let start=lo+(t1>.5?.085:.061),end=t1>.5?d-(id?.399:.241):d;
   strip(span(start,end,79).map(z=>[glassPt(z,t1,sign,.009),glassPt(z,t2,sign,.009)]),col)
  }
  strip(R.map(z=>[glassPt(z,0,sign),[sign*shoulderWidth(z),shoulder(clamp(z,n,f)),z]]),m.top)
  if(!id)strip(span(-.25,2.125,32).map(z=>[.821,.887].map(t=>{let p=roofPt(z,sign*t);p[1]+=.021;return p})),steel)
 }
 if(id===3){
  const permit=surface(256,128,g=>{
   g.fillStyle='#f2f7fb';g.fillRect(0,0,256,128)
   g.fillStyle='#005c94';g.fillRect(4,4,248,48)
   txt(g,'深圳出租',128,26,31,'#ffffff',210,800)
   txt(g,'服务监督  12328',128,76,25,'#213749',227,800)
   txt(g,'上车请系安全带',128,107,19,'#1b425c',216,600)
  })
  const cabTag=surface(256,128,g=>{
   g.fillStyle='#196681';g.fillRect(0,0,256,128)
   g.fillStyle='#e1f7ff';g.fillRect(4,4,248,120)
   txt(g,'电动出租车',128,36,29,'#075483',201,800)
   txt(g,'D62816',128,89,50,'#113c62',207,800)
  })
  for(let sign of [-1,1]){
   const label=(z0,dz,t0,dt,m)=>{
    grid(span(0,1,8),span(0,1,5),(u,v)=>[...glassPt(z0+dz*(sign<0?u:1-u),t0+(1-v)*dt,sign,.013),u,v],m)
   }
   label(.836,.244,.114,.25,permit)
   label(1.342,.212,.112,.219,cabTag)
   for(let [z,thick] of [[.179,.005],[.203,.013],[1.227,.012]]){
    strip(span(.071,.885,28).map(t=>[0,thick].map(d=>glassPt(z+d-.063*t, t,sign,.012))),thick<.01?0x526575:0x090e15)
   }
   for(let t of [.082,.86])strip(span(-.878,1.59,49).map(z=>[t,t+.01].map(k=>glassPt(z,k,sign,.014))),0xa4b5c2)
   for(let z of [.012,.92,1.728]){
    strip(span(z-.079,z+.079,8).map(u=>[.85,.919].map(a=>{let p=roofPt(u,sign*a);p[1]+=.033;return p})),0x222e3b)
   }
   strip(span(-.106,1.91,42).map(z=>{let p=roofPt(z,sign*.879);return [[p[0],p[1]+.003,z],[p[0],p[1]+.036,z]]}),0x283644)
   strip(span(-.106,1.91,42).map(z=>[.86,.902].map(t=>{let p=roofPt(z,sign*t);p[1]+=.039;return p})),silver)
   let wing=span(-1.068,-.787,6).map(z=>[glassPt(z,.04,sign,.014),glassPt(z,.096+(z+1.068)*1.38,sign,.014)])
   strip(wing,0x111c2b)
   strip(span(1.17,2.084,30).map(z=>[glassPt(z,.804,sign,.012),glassPt(z,.896,sign,.012)]),dark)
  }
  strip(span(-.736,.736,36).map(x=>[[x,1.613-.05*x*x,1.938],[x,1.614-.052*x*x,2.155]]),m.top)
  strip(span(-.736,.736,36).map(x=>[[x,1.614-.052*x*x,2.155],[x,1.581-.056*x*x,2.156]]),dark)
  wall(0,1.599,2.157,.511,.016,0,0x971b29)
  for(let j=-9;j<=9;j++)wall(j*.026,1.599,2.158,.019,.009,0,0xe02e36)
  blob(0,1.67,1.504,.035,.034,.083,0x174171,16,8)
  blob(.031,1.184,2.204,.032,.024,.014,0x1c2731,16,8)
  strip(span(.024,.359,15).map(x=>[[x,1.171+.251*x,2.217-.063*x],[x,1.187+.251*x,2.217-.063*x]]),0x293541)
  strip(span(-.355,.4,30).map(x=>[[x,1.22+.115*x,2.197-.037*x],[x,1.238+.115*x,2.199-.037*x]]),dark)
 }
 if(!id){
  blob(0,1.794,-.245,.179,.051,.131,0x16202e,20,8);
  box(0,1.798,-.372,.216,.027,.018,0x29384b);
  for(let sign of [-1,1])box(sign*.079,1.797,-.385,.03,.019,.01,0x101926);
  strip(span(-.806,.806,26).map(x=>[[x,1.723-.057*x*x,2.161],[x,1.711-.054*x*x,2.422]]),0x212932);
  strip(span(-.806,.806,26).map(x=>[[x,1.711-.054*x*x,2.422],[x,1.671-.054*x*x,2.422]]),dark);
  wall(0,1.682,2.425,.622,.013,0,0x9d0f16)
 }
}
// Narrow sidewall lettering, rim stamp and grooved tread are carried by the rotating mesh.
function wheelFinishes(m){
 const cap=surface(128,128,g=>{
  g.fillStyle=gradient(g,128,m.id===1?['#454753','#0b0e11']:['#414650','#11161f'])
  g.fillRect(0,0,128,128);badge(g,m.id,64,63,91,'#ebf0f5')
 })
 const rubber=surface(512,512,g=>{
  g.translate(256,256)
  const band=g.createRadialGradient(0,0,133,0,0,256)
  ;['#222429','#101318','#343638','#17181b','#292b2d','#141719','#313238','#18191d'].forEach((v,i)=>band.addColorStop(i/7,v))
  g.fillStyle=band;g.fillRect(-256,-256,512,512)
  for(let j=0;j<420;j++){
   g.rotate(T/420);g.fillStyle=j%5?'#71737929':'#00030a55'
   g.fillRect(0,220,.94,21);if(j%7===0)g.fillRect(0,181,1.3,15)
  }
  g.font='bold 13px Arial';g.textBaseline='middle';g.textAlign='center'
  for(let [j,name]of ['TOURING    •    RADIAL',m.id===0?'22   XL':m.id===1?'21   XL':m.id===3?'17    215':'20    XL','OUTSIDE    •    TUBELESS','ROTATION   ▸'].entries()){
   g.save();g.rotate(j*PI/2-.044*name.length)
   for(let c of name){g.fillStyle='#080d11';g.fillText(c,1,-213);g.fillStyle='#4a4d50';g.fillText(c,0,-214);g.rotate(.081)}
   g.restore()
  }
 })
 const tread=surface(256,256,g=>{
  g.fillStyle='#242529';g.fillRect(0,0,256,256)
  for(let i=0;i<6;i++){
   let y=i*256/6
   for(let k of [0,1,2,3,4]){
    const x=[0,48,102,154,208,256][k],q=k<2?1:-1
    for(let j of [0,1]){
     g.beginPath();g.moveTo(x,y+j*4);g.lineTo(x+38,y+q*16+j*4)
     g.lineTo(x+50,y+q*11+j*4);g.lineWidth=j?2:5;g.strokeStyle=j?'#35363b':'#101113';g.stroke()
    }
   }
  }
  for(let x of [48,102,154,208]){g.fillStyle='#0c0e11';g.fillRect(x-6,0,10,256);g.fillStyle='#434347';g.fillRect(x+4,0,2,256)}
 })
 return {cap,rubber,tread}
}
function brakeUnit(m,sign,front){
 const {rim:u,track,rubber}=m,d=min(rubber/2,m.W-track*.5-.0185)
 const z=front?1:-1,col=[0x353d47,0xda241e,0x494e54,0x42464b,0x484d55][m.id]
 // Fixed caliper follows steering, not the angle of the spinning rotor.
 blob(sign*(d-.050),.018,z*(u-.093),.03,.091,.043,0x12171e,14,9)
 blob(sign*(d-.04),.018,z*(u-.094),.023,.083,.033,col,18,9)
 for(let k of [-1,1]){
  box(sign*(d-.017),.018+k*.041,z*(u-.094),.008,.006,.05,0x979ea3)
  blob(sign*(d-.017),.018+k*.026,z*(u-.094),.005,.006,.006,0x21252a,6,4)
 }
}
function wheel(m,sign){
 const {radius:r,rubber:b,rim:u,id}=m,d=min(b/2,m.W-m.track*.5-.0185),mats=m.wheelMat
 function pt(a,y,x=0){return [x*sign,y*C(a),y*S(a)]}
 function ring(x1,r1,x2,r2,col,n=64,lit=1){
  for(let i=0;i<n;i++){
   const a=i*T/n,j=(i+1)*T/n
   face(pt(a,r1,x1),pt(j,r1,x1),pt(j,r2,x2),r2===0?null:pt(a,r2,x2),col,0,lit*(.89+.105*C(a)))
  }
 }
 ring(-d,u,-d,0,0x17191d);ring(-d,u,-d,r-.03,0x212329);ring(-d,r-.03,-d+.029,r,0x1d2023)
 for(let j=0;j<84;j++){
  const a=j*T/84,b=(j+1)*T/84
  const roll=(t,x)=>[...pt(t,r,x*(d-.029)),.5+.5*x,t/T*14]
  patch(roll(a,-1),roll(b,-1),roll(b,1),roll(a,1),mats.tread,WHITE,.85+.12*C(a))
  for(let [x1,r1,x2,r2,c] of [[d-.029,r,d-.012,r-.007,.76],[d-.012,r-.007,d-.003,r-.022,.93],[d-.003,r-.022,d,r-.043,1.1],[d,r-.043,d+.001,u,1.1]]){
   const p=(t,x,h)=>[...pt(t,h,x),.5+sign*S(t)*.499*h/r,.5-C(t)*.499*h/r]
   patch(p(a,x1,r1),p(b,x1,r1),p(b,x2,r2),p(a,x2,r2),mats.rubber,WHITE,c)
  }
 }
 ring(d+.002,u+.006,d+.005,u+.0005,0x090e17)
 ring(d+.005,u+.0005,d+.009,u-.004,id===1?0x838692:0xe7eff7)
 ring(d+.009,u-.004,d+.006,u-.01,id===1?0x343943:0x98a0ac)
 ring(d+.006,u-.01,d-.047,u-.024,0x181c22)
 ring(d-.047,u-.024,d-.065,0,0x18191f)
 const rotor=u-.043
 for(let j=0;j<10;j++)ring(d-.062,rotor-j*.009,d-.062,rotor-.009-j*.009,j%2?0x5c6066:0x696c72)
 ring(d-.061,rotor-.089,d-.052,.038,0x31373e)
 for(let i=0;i<36;i++){
  const t=i*T/36
  for(let k=0;k<2;k++){
   let y=rotor-.013-.017*k,a=t+.039*k
   face(pt(a,y,d-.061),pt(a+.033,y,d-.061),pt(a+.041,y-.006,d-.061),pt(a+.008,y-.006,d-.061),0x202329)
  }
 }
 // Three different wheel constructions: machined aero disc, twisted blades and split spokes.
 if(!id){
  const n=96
  for(let i=0;i<n;i++){
   let a=i*T/n,b=a+T/n
   let light=.81+.135*C(a*2-.5)+.094*S(a*3.3)+.073*C(a)
   for(let [y,v,x,h,col]of [[.057,.078,.012,.015,0x767c85],[.078,.082,.015,.016,0xe2e7ee],[.082,.15,.016,.011,0xb8bec6],[.15,.186,.011,.006,0xc7cdd6],[.186,.19,.006,.005,0xf0f6ff],[.19,.195,.005,.004,0x5d6571]]){
    face(pt(a,y,d+x),pt(b,y,d+x),pt(b,v,d+h),pt(a,v,d+h),col,0,light)
   }
  }
 }
 if(id===4)forgedWheel(pt,ring,d,u)
 const n=[16,10,20,10,0][id]
 for(let i=0;i<n;i++){
  let a=T*i/n,t=(id===1?.145:id===2?(i%2?-.093:.093):.034)*sign
  const slice=(q,f,x=0)=>{
   let p=a+t*q+(id===1?.06:0)*S(q*PI)*sign
   let width=id===1?.109+.059*q:id===2?.069-.025*q:id===3?.168-.088*q:.092+.019*q
   return pt(p+width*f,mix(id?.053:.192,u-.009,q),d+.01+.003*S(q*PI)-.008*q+x)
  }
  for(let k=0;k<4;k++){
   const p=k/4,q=(k+1)/4
   for(let [s,e,x1,x2,c]of [[-1,-.86,-.007,0,id===1?0x4c4f55:0x696f7e],[-.86,.44,0,.004,id===1?0x292d37:0xbac2c9],[.44,1,.004,-.001,id===1?0x656875:0xf7faff],[1,1,-.001,-.024,0x212633],[-1,-1,-.007,-.023,0x15191e]]){
    face(slice(p,s,x1),slice(q,s,x1),slice(q,e,x2),slice(p,e,x2),c,0,.93+.19*C(a+.5)+.091*C(3*a+k*.48))
   }
  }
 }
 ring(d+.008,.063,d+.012,.056,id===1?dark:0xd1d7e2,36)
 ring(d+.012,.056,d+.013,.029,id===1?0x292c35:0x929aa4,36)
 if(id!==4)for(let j=0;j<5;j++){
  let a=j*T/5
  blob(sign*(d+.012),.044*C(a),.044*S(a),.005,.009,.009,0x171b23,9,4)
  blob(sign*(d+.014),.044*C(a),.044*S(a),.003,.006,.006,id===1?0x646b77:0xc0c5ca,6,3)
 }
 ring(d+.014,.03,d+.016,.027,silver,30)
 for(let j=0;j<30;j++){
  const p=a=>[...pt(a,.027,d+.016),.5+sign*S(a)*.499,.5-C(a)*.499]
  const o=[sign*(d+.016),0,0,.5,.5]
  patch(p(j*T/30),p((j+1)*T/30),o,o,mats.cap)
 }
}
function seating(m){
 let y=m.eye-.63,trim=[0xdac6ad,0x26262d,0x57302d,0x242932,0xcd9367][m.id];
 for(let row=0;row<(m.id?2:3);row++)for(let s of [-1,1]){
  let x=s*.391,z=[-.234,m.id===3?.946:m.id===4?1.062:.786,1.688][row];
  blob(x,y-.147,z,.266,.099,.294,trim,12,6);
  blob(x,y+.13,z+.169,.248,.368,.101,trim,12,8);
  for(const side of [-1,1])box(x+side*.061,y+.437,z+.209,.012,.149,.012,steel)
  blob(x,y+.546,z+.209,.151,.112,.083,trim,20,9);
  if(m.id===4){blob(x,y+.524,z+.163,.142,.077,.049,0xe3c1a0,20,9);box(x,y+.125,z+.282,.283,.21,.029,0x2c3038)}
 }
 box(0,m.eye-.432,-.895,1.58,.138,.304,0x171b22);
 box(0,y-.054,.138,.273,.245,1.31,dark);box(.02,m.eye-.344,-.79,m.id===0?1.48:.425,.174,.047,dark);
 if(m.id!==1)box(-.403,m.eye-.306,-.79,.33,.139,.032,0x131c26);
 let cx=m.seat,cy=m.eye-.317;
 let rim=span(m.id===1?.96:0,m.id===1?T-.96:T,44).map(a=>[.168,.19].map(r=>[cx+r*S(a),cy+r*C(a),-.638-.036*C(a)]));
 strip(rim,m.id?0x2a2424:trim);box(cx,cy,-.638,.34,.052,.05,trim);blob(cx,cy,-.604,.098,.085,.038,dark);
}
const garage=[]
export function makeFleet(){
 for(let m of fleet){
  const {id,L,rad}=m;
  function lamp(s,turn){
   if(id===3){
    strip(span(.5,.946,36).map(t=>{
     const k=turn?.155:.221
     let z=L-rad+rad*cross(t)*(1-.143*(2*k-1)**2)+.009,y=1.119-.974*k+.063*(t-.6);
     return [[s*.875*t,y,z],[s*.875*t,y-.032,z+.004]]
    }),turn?0xffb126:0xff3030,LIT);return
   }
   let z=L-rad;
   function pt(t,y){
    let w=spline(m.profile,z,3)*m.W;
    let v=turn?.253:id?.186:.144
    return [s*w*t*.996,y,L-rad+rad*cross(t)*(1-.143*(2*v-1)**2)+.002]
   }
   if(id===4){
    strip(span(.36,.934,41).map(t=>{
     const v=(turn?.38:.334)-.228*t,W=spline(m.profile,z,3)*m.W,zz=L-rad+rad*cross(t)*(1-.143*(2*v-1)**2)+.016
     const y=mix(spline(m.profile,z,1)+.012,m.skirt,v)
     return [[s*W*t,y,zz],[s*W*t,y-.016,zz+.002]]
    }),turn?0xffaa16:0xff2029,LIT);return
   }
   const h=[1.115,.941,.935][id],k=h-(h-m.skirt)*(turn?.253:id?.186:.144);
   strip(span(turn?.64:.491,.94,19).map(t=>{
    let y=k+(id?(t-.54)*.144:0);
    return [pt(t,y),pt(t,y-.034)]
   }),turn?0xff9d02:0xff3b31,LIT)
  }
  const brake=model(()=>{
   for(let s of [-1,1])lamp(s,false);
   if(id===3)wall(0,1.598,2.16,.526,.023,0,0xff3028,LIT);else if(!id)wall(0,1.682,2.427,.627,.023,0,0xff3e2d,LIT);
   else if(id===4)wall(0,1.103,2.056,.459,.017,0,0xff1931,LIT);else wall(0,1.056,id===1?2.034:2.019,.465,.021,0,0xff2e22,LIT)
  });
  m.wheelMat=wheelFinishes(m)
  const leaf=new Map()
  const shell=model(()=>body(m),batch=>{
   // Account for the outer edge of the trim when applying the published width, mirrors excluded.
   let left=0,right=0,fore=0,aft=0,crown=0
   for(let a of batch.values())for(let j=0;j<a.length;j+=8){left=max(left,-a[j]);right=max(right,a[j]);crown=max(crown,a[j+1]);fore=max(fore,-a[j+2]);aft=max(aft,a[j+2])}
   for(let a of batch.values())for(let j=0;j<a.length;j+=8){
    a[j]*=m.W/(a[j]<0?left:right)
    a[j+1]-=(crown-m.H)*clamp((a[j+1]-m.H+.25)/(.25+crown-m.H),0,1)
    // Keep the axle centres fixed. Only compress the final few mm of the bumper.
    let z=a[j+2],tip=z>0?aft:fore
    a[j+2]-=Math.sign(z)*(tip-m.L)*clamp((abs(z)-(m.L-.18))/.18,0,1)
   }
   if(id===3)cutDoor(batch,leaf)
  })
  const door=id===3?model(doorCard,batch=>{insetTrim(batch);joinLeaf(batch,leaf)}):null
  garage.push({roof:id===3?[0,1,2].map(state=>model(()=>taxiRoof(m,state))):null,shell,door,mirrors:model(()=>mirrors(m)),inside:model(()=>{seating(m);if(id===3)doorFrame()}),calipers:[-1,1].flatMap(s=>[true,false].map(f=>model(()=>brakeUnit(m,s,f)))),tires:[-1,1].map(s=>model(()=>wheel(m,s))),brake,blinker:[-1,1].map(s=>model(()=>lamp(s,true)))})
 }
}
export function vehicleParts(id=0){
 let m=fleet[id],g=garage[id];
 return [{mesh:g.shell,name:m.title+' · 外壳',x:0,z:0},...[-1,1].flatMap((s,i)=>[m.front,m.rear].map((z,k)=>({mesh:g.tires[i],name:['左','右'][i]+['前','后'][k]+'轮',x:s*m.track*.5,y:m.radius,z}))),...g.calipers.map((mesh,j)=>({mesh,name:['左前','左后','右前','右后'][j]+'制动卡钳',x:(j<2?-1:1)*m.track*.5,y:m.radius,z:j%2?m.rear:m.front})),{mesh:g.mirrors,name:"左右后视镜",x:0,z:0},...(g.roof?[{mesh:g.door,name:'右后门 · 铰链',x:hingeX,z:hingeZ},{mesh:g.roof[0],name:'出租顶灯',x:0,z:0}]:[]),{mesh:g.inside,name:'座椅与中控 · 简化内构',x:0,z:0}]
}
export function paintCar(c){
 let {x,z,h,elev:y=0,model:id=0}=c,g=garage[id],m=fleet[id];
 const pitch=-c.pitch||0,bank=c.roll||0
 y+=c.lift||0
 const mounted=mesh=>draw(mesh,x,y,z,h,pitch,bank)
 polish(m,c);mounted(g.inside);mounted(g.shell);mounted(g.mirrors)
 if(g.roof){
  mounted(g.roof[c.taxi?.state===1?1:c.taxi?.state>=3?2:0])
  const angle=c.taxi?.door||0

  draw(g.door,...worldAt(c,hingeX,0,hingeZ),h-angle,pitch*C(angle)+bank*S(angle),bank*C(angle)-pitch*S(angle))
 }
 if(c.brake)mounted(g.brake)
 if(c.blink&&c.flash)mounted(g.blinker[c.blink===1?1:0])
 for(let i=0;i<2;i++)for(let j=0;j<2;j++){
  const k=i*2+j,wh=c.wheels?.[k]
  let dx=(i-.5)*m.track,dz=j?m.rear:m.front
  const slope=-(c.grade??c.pitch??0),side=c.bank||0
  const cx=x+C(h)*dx-S(h)*dz*C(slope),cy=m.radius+(wh?wh.y:y-dz*S(slope)),cz=z+S(h)*dx+C(h)*dz*C(slope),a=h+(wh?wh.steer:j?0:c.steer*m.angle)
  draw(g.calipers[k],cx,cy,cz,a,slope,side)
  draw(g.tires[i],cx,cy,cz,a,slope-(wh?.dist??c.travel??0)/m.radius,side)
 }
}
