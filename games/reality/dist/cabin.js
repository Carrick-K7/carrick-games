 function paintClock(g,minutes){
  g.save()
  fill(g,'#101317');dot(g,128,128,124,'#a3a9a5');dot(g,128,128,112,'#111723')
  for(let j=0;j<60;j++)dot(g,128+95*S(j*PI/30),128-95*C(j*PI/30),j%5?1.66:4.2,'#f2f4ed')
  g.translate(128,128);g.rotate(minutes*PI/360);line(g,'#fff',-5,-65,10,70);g.rotate(minutes*PI/30-minutes*PI/360);line(g,'#fff',-3,-88,6,90);dot(g,0,0,7,'#b59d70')
  g.restore()
 }
let clockMinute
import {panes} from './glazing.js'
import {ornament} from './limousine.js'
import {paintDial,paintNav} from './instruments.js'
import {prepareFootwell,drawFootwell} from './footwell.js'
import {worldAt} from './dynamics.js'
// Driver eye-space model. All surfaces are meshes, including the three live mirror planes.
import {fleet,badge} from './motors.js'
import {PI,T,S,C,clamp,WHITE,model,face,box,plane,patch,wall,blob,local,pole} from './geo.js'
import {surface,materials,refreshTexture,draw,LIT,rearPass,software} from './render.js'
import {txt} from './paint.js'
const {min,max,abs,hypot}=Math
const graphite=0x171b22,black=0x090d12,bright=0xe8eef0,satin=0x929ba4,shadow=0x060910
const signPow=(x,n)=>Math.sign(x)*abs(x)**n
const cabins=[],glass=[],live=[]
let meter,cert,flag,gauges,nav,pass,wood,leather,fabric,metal,clock,buttons=[],boss=[],perforation,meshCover
const line=(g,c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
function fill(g,c){line(g,c,0,0,g.canvas.width,g.canvas.height)}
function grad(g,w,h,colors){
 let c=g.createLinearGradient(0,0,w,h)
 colors.forEach((v,i)=>c.addColorStop(i/(colors.length-1),v));return c
}
function dot(g,x,y,r,color,stroke=0,start=0,end=T){
 g.beginPath();g.arc(x,y,r,start,end)
 if(stroke){g.lineWidth=stroke;g.strokeStyle=color;g.stroke()}else{g.fillStyle=color;g.fill()}
}
function dynamic(w,h,f){
 const id=surface(w,h,f,2,1);live[id]=materials[id].c;return id
}
function paintMeter(g,r){
 const st=r?.state||0,amount=r?.amount||0
 fill(g,'#171c21')
 line(g,'#03090a',11,11,1002,176)
 line(g,'#314042',13,10,998,3)
 const num=(text,x,y,n,w)=>{
  g.save();g.shadowBlur=8;g.shadowColor='#fd5229'
  g.font='bold '+n+'px monospace';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ff7647'
  g.fillText(text,x,y,w);g.restore()
 }
 for(let [x,label,val]of [[137,'里程   km',((r?.meters||0)/1000).toFixed(2)],[385,'候时   min',((r?.wait||0)/60).toFixed(1)]]){
  txt(g,label,x,48,35,'#b1cbd0');num(val,x,123,65,217)
 }
 line(g,'#273130',526,27,3,143)
 num(amount.toFixed(2),753,105,124,391);txt(g,'元',960,126,38,'#f1ded5')
 const titles=['空车','重车','结算','停运','停运']
 for(let [i,label] of ['深圳出租',titles[st],r?.night?'夜间':'日间','计价器'].entries()){
  const x=[133,391,635,873][i]
  if(i===1){line(g,st?'#7c331e':'#176649',x-84,194,168,57)}
  txt(g,label,x,222,34,i===1?'#ffffff':'#cad8df')
 }
}
function paintFlag(g,st=0){
 fill(g,st===1?'#0b1215':st>=3?'#2a0d0b':'#09291b');txt(g,['空车','','空车','停运','停运'][st],128,64,90,st>=3?'#ff6f4b':'#6dff9e',240)
}
function textures(){
 meter=dynamic(1024,256,g=>paintMeter(g));flag=dynamic(256,128,g=>paintFlag(g))
 cert=surface(512,256,g=>{
  fill(g,'#f4f4eb');line(g,'#205eb1',0,0,512,62)
  txt(g,'深圳市巡游出租汽车',256,31,37,'#fcffff',446)
  txt(g,'粤 B · D62816',261,115,50,'#1a2b3a')
  line(g,'#abc1cd',32,158,448,2)
  txt(g,'监督电话   12328',256,203,36,'#132949')
 })

 gauges=dynamic(1024,256,g=>paintDial(g,{v:0,model:0},0))
 nav=dynamic(1024,512,g=>paintNav(g,'深圳 · 坂田',0))
 for(let i=0;i<3;i++)glass.push(dynamic(i===0?512:256,128,g=>fill(g,grad(g,0,128,['#97bdd7','#d6e8ef','#71858b','#475761']))))
 let seed=319;const roll=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 function grain(factor){
  return surface(256,256,g=>{
   const a=g.createImageData(256,256)
   for(let i=0;i<65536;i++){
    let n=248-roll()*factor-(((i%256)&1)^(i>>8&1))*3
    a.data.set([n,n,n,255],4*i)
   }
   g.putImageData(a,0,0)
  })
 }
 leather=grain(27);fabric=grain(57)
 wood=surface(512,128,g=>{
  fill(g,grad(g,0,128,['#251815','#845139','#533326','#281b19']))
  for(let i=0;i<220;i++){
   let y=roll()*128;g.beginPath();g.moveTo(0,y);g.bezierCurveTo(125,y+13,390,y-15,512,y)
   g.strokeStyle=i%3?'#11080348':'#e99d643c';g.lineWidth=roll()*2;g.stroke()
  }
 })
 metal=surface(32,128,g=>fill(g,grad(g,0,128,['#626769','#e9f1f1','#babfc4','#6f767f','#d1dadf','#6e7479'])))
 clock=dynamic(256,256,g=>paintClock(g,615))
 pass=surface(512,256,g=>{
  fill(g,grad(g,0,256,['#1d4354','#84b3c9','#e9ac92']))
  dot(g,379,112,42,'#ffe4bf')
  for(let j=0;j<4;j++){
   g.beginPath();g.moveTo(0,256);for(let x=0;x<=512;x+=2)g.lineTo(x,145+j*23+19*S(x/58+j)+7*C(x/26+j*.64)+4*S(x/12));g.lineTo(512,256)
   g.fillStyle=['#7492a9','#416581','#1c354c','#132533'][j];g.fill()
  }
  txt(g,'SHENZHEN',129,71,24,'#f2faff',207,400);txt(g,'坂   田',128,115,36)
 },2)
 for(let i=1;i<=3;i++)for(let s of [-1,1])buttons.push(surface(256,128,g=>{
  fill(g,grad(g,0,128,['#33383f','#0c0f14']))
  const texts=i===1?s<0?['◀   ▶','‹     ›']:['◉   ♫','◁   ◈']:i===2?s<0?['＋   −','MODE']:['+ RES','− SET']:s<0?['＋    −','◀     ▶']:['SET   +','RES   −']
  for(let j=0;j<2;j++)txt(g,texts[j],128,26+76*j,28,'#f4f9ff')
 }))
 for(let s of [-1,1])buttons.push(surface(256,128,g=>{
  fill(g,grad(g,0,128,['#282f38','#080d13']));txt(g,s<0?'SET   +':'＋   ♫',130,29,28);txt(g,s<0?'RES   −':'−   ◁',132,102,26)
  txt(g,'‹',29,61,37);txt(g,'›',227,61,37)
 }))
 perforation=surface(256,256,g=>{
  fill(g,'#e6e3df')
  for(let j=0;j<32;j++)for(let k=0;k<32;k++){
   let x=k*8+(j%2)*4,y=j*8
   dot(g,x,y+1.2,1.61,'#fffcf8');dot(g,x,y,1.55,'#797578')
  }
 })
 meshCover=surface(256,256,g=>{
  fill(g,grad(g,0,256,['#191e24','#444c55','#171a20']))
  for(let j=0;j<32;j++)for(let k=0;k<32;k++){
   let x=k*8+(j%2)*4,y=j*8
   dot(g,x,y+1,2.37,'#585e66');dot(g,x,y,2.16,'#090c11')
  }
 })
 for(let id=0;id<fleet.length;id++){
  boss.push(surface(512,256,g=>{
   const bg=id===0?['#b2a287','#f7e6cd','#ead6b9','#b6a082']:['#191b1f','#37393e','#28292c','#0c0f15']
   g.clearRect(0,0,512,256)
   g.beginPath();g.roundRect(4,4,504,248,[79,79,101,101]);g.fillStyle=grad(g,0,256,bg);g.fill()
   g.lineWidth=5;g.strokeStyle=id?'#14161b':'#a49076';g.stroke()
   g.beginPath();g.roundRect(15,13,482,225,[69,69,91,91]);g.lineWidth=2
   g.setLineDash([5,4]);g.strokeStyle=id?'#616366':'#c4a985';g.stroke();g.setLineDash([])
   if(id===1)txt(g,'T  E  S  L  A',256,111,39,'#dfebf1',292,500)
   else{
    g.save();g.translate(256,109);g.scale(1.43,1)
    badge(g,id,1,3,114,id?'#111216':'#5e5140')
    badge(g,id,0,0,112,id===0?grad(g,17,55,['#918472','#fffbea','#635748','#dccbad']):grad(g,10,63,['#f8fcff','#727e91','#fff','#9c9ea0']))
    g.restore()
   }
   txt(g,'S R S    A I R B A G',256,194,15,id?'#898d94':'#85735b',173,600)
  }))
 }
}
// Mesh primitives for the wheel, corner radii, door furniture and cushions.
function line3(a,b,r,col,n=12,end=r,tex=0){
 let dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=hypot(dx,dy,dz)
 if(l<1e-6)return
 dx/=l;dy/=l;dz/=l;let k=hypot(dx,dz),u=k<1e-5?[1,0,0]:[dz/k,0,-dx/k],v=[dy*u[2],dz*u[0]-dx*u[2],-dy*u[0]]
 const pt=(p,x,i)=>p.map((t,j)=>t+x*(u[j]*C(i)+v[j]*S(i)))
 for(let j=0;j<n;j++){
  let t=T*j/n,q=t+T/n
  face(pt(a,r,t),pt(a,r,q),pt(b,end,q),pt(b,end,t),col,tex,.795+.195*(u[1]*C(t)+v[1]*S(t))+.12*C(t))
 }
}
function cushion(x,y,z,w,h,d,color,n=.38,tex=leather){
 let p=(a,t)=>[x+w*.5*signPow(C(t),n)*signPow(C(a),n),y+h*.5*signPow(S(t),n),z+d*.5*signPow(C(t),n)*signPow(S(a),n),a*1.4,t*1.2]
 for(let i=0;i<24;i++)for(let j=0;j<12;j++){
  let a=i*T/24,t=j*PI/12-PI/2,b=a+T/24,r=t+PI/12
  patch(p(a,t),p(b,t),p(b,r),p(a,r),tex,color,.9+.16*S(t+.16)+.088*S(a))
 }
}
function plate(x,y,z,w,h,r,d,col,tex=0,sides=0x333841,angle=0){
 let rim=[]
 for(let j=0;j<4;j++)for(let k=0;k<=6;k++){
  let a=PI/2*(j+k/6)
  rim.push([(j===0||j===3?1:-1)*(w/2-r)+r*C(a),(j<2?1:-1)*(h/2-r)+r*S(a)])
 }
 let p=([u,v],o=0)=>[x+u,y+v*C(angle)-o*S(angle),z+v*S(angle)+o,.5+.998*u/w,.5-.998*v/h]
 for(let i=0;i<rim.length;i++){
  let u=rim[i],v=rim[(i+1)%rim.length]
  patch(p(u),p(v),p([0,0]),p([0,0]),tex,col);
  if(d)face(p(u),p(v),p(v,-d),p(u,-d),sides,0,.8+.18*u[1]/h)
 }
}
function display(x,y,z,w,h,tex,r=.014,a=-.13){
 plate(x,y,z-.004,w+.017,h+.018,r+.006,.027,0x090c0f,0,0x353b43,a)
 plate(x,y,z,w,h,r,0,WHITE,tex,0,a)
}
function steering(m){
 let id=m.id,yoke=id===1,trim=id===0?0xf4dec0:id===4?0x73412b:0x27292c,r=.173
 // Closed tube following a D-shaped rim or the open Plaid yoke.
 const point=t=>[r*S(t)*(yoke?1.11:1),r*(yoke?signPow(C(t),.61)*.77:id===0?C(t)*(.965-.059*max(0,-C(t))**7):C(t))]
 const tube=(t,a)=>{
  const [x,y]=point(t),[u,v]=point(t+.0001),l=hypot(x-u,y-v)
  let th=.0196+.004*abs(S(t))**7
  return [x+(y-v)*th*C(a)/l,y+(u-x)*th*C(a)/l,th*S(a),t*2.65,a*.71]
 }
 let start=yoke?.97:0
 for(let j=0;j<112;j++){
  let da=(T-2*start)/112,t=start+j*da,b=t+da
  if(yoke&&(j===0||j===111)){let [x,y]=point(j?t+da:t);blob(x,y,0,.021,.022,.02,trim,12,7)}
  let polish=(id===2||id===4)&&(C(t)>.595||C(t)<-.84)
  for(let k=0;k<24;k++){
   let a=k*T/24,c=a+T/24
   let light=.8+.183*C(a+.13)*C(t)+.17*S(a)+.085*S(3*a+.5)
   patch(tube(t,a),tube(b,a),tube(b,c),tube(t,c),polish?wood:abs(S(t))>.81?perforation:leather,polish?WHITE:trim,light)
  }
  if(j%2===0)line3(tube(t,2.42).slice(0,3),tube(t+da*1.54,2.42).slice(0,3),.00085,id?0xaaa08f:0x826f5a,5)
 }
 for(let s of [-1,1]){
  let end=yoke?.176:.158
  line3([s*.036,-.01,-.016],[s*end,.013,-.009],.042,id?0x292a2d:0xd6bea2,28,.033)
  line3([s*.083,-.006,.023],[s*end,-.016,.018],.004,satin)
  plate(s*.119,.011,.028,.085,.056,.014,.014,WHITE,metal)
  plate(s*.119,.011,.029,.079,.049,.013,.013,WHITE,buttons[(id?id-1:3)*2+Number(s>0)])
  let x=s*.119
  line3([x-.013,.011,.032],[x+.013,.011,.032],.006,satin,14)
  for(let i=-4;i<=4;i++)line3([x+.0026*i,.007,.037],[x+.0026*i,.015,.037],.00047,graphite,5)
  if(!yoke){line3([s*.056,-.043,-.007],[s*.022,-.152,-.009],.026,trim,16,.018);line3([s*.07,-.051,.014],[s*.037,-.153,.007],.004,satin)}
 }
 cushion(0,-.013,.011,.18,.146,.068,id===2?0x232529:id?0x202227:0xf3dcbd,.59)
 plate(0,-.012,.047,.175,.131,.044,.008,WHITE,boss[id],id?black:0xa99478)
 for(let s of [-1,1]){
  line3([s*.068,-.045,.024],[s*.106,-.016,.026],.0022,bright)
  if(!yoke){
   line3([s*.063,-.054,.018],[s*.036,-.148,.014],.007,satin,14,.004)
   line3([s*.064,-.054,.023],[s*.037,-.148,.018],.0012,bright,8)
  }
 }
 if(!yoke){
  face([-.033,-.142,.012],[.033,-.142,.012],[.042,-.117,.013],[-.042,-.117,.013],0x1a1c21)
  line3([-.032,-.144,.021],[.032,-.144,.021],.0025,satin)
 }
}
function cockpit(m,articulated=false){
 const id=m.id,mid=-m.seat,suv=id===0,sedan=id===2,tesla=id===1,taxi=id===3,limo=id===4
 const W=m.W-.076,left=mid-W,right=mid+W,ceil=suv?.236:.217
 const tan=[0xead2ad,0x34363c,0x7a3c33,0x272b30,0xb5774c][id],top=[0x373f47,0x252932,0x272527,0x303437,0x292228][id],stripe=[0x89deea,0xeb546b,0xefd0a0,0x727a86,0x54d5ff][id]
 const end=suv?2.542:limo?2.256:2.108,low=suv?-.356:-.295,H=m.eye-.245
 // Bonnet surface, wiper spindles and blades, seen through the actual opening.
 panes(mid,W,low,ceil,end,articulated)
 let color=suv?m.paint[4]:m.top
 const hoodPoint=(t,u)=>[mid+u*(W+.012-.069*t*t),low-.066+.059*(1-t*t)+.015*C(u*PI)-.055*t*t-.006*abs(u),-1.013-t*(m.L-1.12-.16*u*u)]
 for(let i=0;i<15;i++)for(let j=0;j<38;j++){
  let t=i/15,u=j/19-1
  face(hoodPoint(t,u),hoodPoint(t,u+1/19),hoodPoint(t+1/15,u+1/19),hoodPoint(t+1/15,u),color,0,.887+.136*S(u*6.4))
 }
 for(let s of [-1,1]){
  line3([mid+s*.59,low+.037,-1.033],[mid+s*.04,low+.042,-1.148],.008,black,8)
  line3([mid+s*.79,low+.036,-1.142],[mid+s*.08,low+.039,-1.16],.009,graphite,8)
 }
 if(limo){
  const p=hoodPoint(.91,0)
  ornament(mid,p[1]+.057,p[2])
  for(let s of [-1,1])line3(hoodPoint(.034,s*.025),p,.0021,satin,8)
 }
 // Fascia cross section. The top arcs back toward both door panels.
 const rows=[[-1.16,-.295,top],[-1.08,-.284,top],[-.944,-.262,top],[-.844,-.262,top],[-.745,-.27,top],[-.681,-.283,top],[-.623,-.298,top],[-.589,-.307,top],[-.584,-.32,top],[-.584,-.329,black],[-.581,-.335,satin],[-.58,-.341,graphite],[-.582,-.351,stripe],[-.584,-.355,black],[-.583,-.368,graphite],[-.591,-.387,satin],[-.589,-.395,tan],[-.572,-.421,tan],[-.558,-.494,tan],[-.576,-.508,tan],[-.6,-.516,black],[-.619,-.524,tan],[-.629,-.581,tan],[-.67,-.628,graphite],[-.77,-.824,black],[-1.12,-H,black]]
 for(let i=0;i<rows.length-1;i++)for(let j=0;j<36;j++){
  let p=(k,u)=>{
   let [z,y]=rows[k],f=u/18-1,drift=.083*abs(f)**4
   return [mid+f*W,y+.01*f*f,z+drift,(u/36)*7,k*.247]
  }
  let col=rows[i][2],tex=col===stripe?LIT:col===satin?metal:leather
  let intensity=(i>17?.73:.94)+.075*C(j*.22)-(i===0?.44:0)
  if(i===16&&id!==1&&!taxi){tex=wood;col=WHITE}
  patch(p(i,j),p(i,j+1),p(i+1,j+1),p(i+1,j),tex,col===satin?WHITE:col,intensity)
 }
 for(let j=0;j<160;j++){
  let f=j/80-1,x=mid+W*f,z=-.595+.083*f**4
  line3([x,-.304+.01*f*f,z],[x+.007,-.304+.01*f*f,z],.00084,0x9ea5a6,4)
 }
 // Stitched coaming, demister slots, and a fine speaker mesh between dash and the windscreen.
 for(let s of [-1,1]){
  const x=mid+s*(W-.23)
  plane(x,-.256,-.82,0.29,0.088,0xa3acb7,meshCover,2,1,-.06*s)
  for(let n=0;n<4;n++)box(x,-.257,-.768+n*.009,0.24,0.003,0.005,0x12171d)

 }
 for(let x of [left+.067,right-.067]){
  line3([x,-.119,-.786],[x,-.11,-.732],0.039,graphite,28,0.042)
  plate(x,-.11,-.723,0.087,0.087,0.043,0.014,WHITE,metal,black,-.23)
  plate(x,-.11,-.72,0.075,0.075,0.037,0.006,WHITE,meshCover,black,-.23)
 }
 // Luminous, layered trim along the dashboard lip and vents, distinct for each car.
 const ambient=limo?0x4fe4fa:taxi?0x727d86:id===0?0x5ecce9:id===1?0xc9595d:0xf9c694
 for(let j=0;j<48;j++){
  const point=(v,dy,dz)=>{
   const t=v/24-1
   return [mid+t*W,-.349+.01*t*t+dy,-.578+.083*t**4+dz]
  }
  face(point(j,0,0),point(j+1,0,0),point(j+1,-.004,0),point(j,-.004,0),ambient,LIT)
  face(point(j,-.004,0),point(j+1,-.004,0),point(j+1,-.012,-.001),point(j,-.012,-.001),ambient,0,0.33)
 }
 if(sedan){
  for(let s of [-1,1]){
   let x=mid+s*.072
   plate(x,-.434,-.551,0.139,0.062,0.015,0.022,WHITE,metal)
   plate(x,-.434,-.546,0.134,0.056,0.013,0.009,0x0c1116)
   for(let j=0;j<5;j++)box(x,-.452+j*.009,-.542,0.123,0.0029,0.013,0x58616c)
   plate(x,-.435,-.534,0.039,0.008,0.004,0.007,WHITE,metal)
  }
  plate(mid,-.435,-.533,0.025,0.029,0.004,0.005,graphite)
  for(let s of [-1,1])line3([mid,-.428,-.527],[mid+s*.007,-.441,-.527],0.001,0xff625a,6,0.001,LIT)
  line3([mid-.007,-.441,-.527],[mid+.007,-.441,-.527],0.001,0xff625a,6,0.001,LIT)
 }
 if(sedan){
  for(let x of [-.25,0.243]){line3([x,-.246,-.72],[x,-.242,-.597],0.024,black,24);plate(x,-.242,-.59,.052,.052,.026,.012,WHITE,metal);plate(x,-.242,-.586,.044,.044,.022,.005,0x17191b);wall(x,-.23,-.585,.002,.012,.14,0xfff3e7,LIT)}
 }
 // Instrument cowl wraps around the column. Display normals tilt toward the driver's eye.
 if(!suv&&!limo){
  cushion(0,-.249,-.749,taxi?.466:.515,.161,.125,top,.37)
  for(const s of [-1,1])line3([s*.206,-.226,-.716],[s*.218,-.275,-.625],.02,graphite,12,.014)
  if(tesla)plate(0,-.222,-.625,.476,.167,.045,.088,0x101216,0,graphite,-.172)
 }
 if(suv){
  // Continuous black frit between driver, centre and passenger displays.
  plate(.415,-.278,-.579,1.307,.228,.033,.032,0x070b10,0,0x5f5a50,-.146)
  plate(.415,-.389,-.549,1.252,.006,.003,.013,WHITE,metal)
  plate(.415,-.396,-.548,1.242,.003,.001,.011,0x68d2ef,LIT)
 }
 display(0,limo?-.222:suv?-.238:taxi?-.242:sedan?-.243:-.221,suv?-.557:-.589,limo?.411:taxi?.408:tesla?.439:.421,limo?.151:taxi?.152:suv?.154:.145,gauges,tesla?.031:.019,-.167)
 if(!tesla)for(let side of [1]){
  line3([0,-.342,-.57],[.184*side,-.302,-.567],.009,black,14,.014)
  line3([.149*side,-.306,-.567],[.222*side,-.298,-.567],.016,graphite,16,.021)
 }
 cushion(0,-.377,-.588,.134,.14,.204,graphite,.69)
 let nx=suv?.418:.405
 if(limo){
  // Four polished rectangular vents above the tilted portrait MBUX stack.
  plate(mid,-.232,-.601,.348,.076,.019,.025,WHITE,metal)
  for(let j=0;j<4;j++){
   const x=mid+(j-1.5)*.083
   plate(x,-.233,-.592,.082,.07,.013,.019,WHITE,metal)
   plate(x,-.233,-.584,.073,.061,.01,.012,black)
   for(let k=-2;k<=2;k++)box(x,-.233+k*.01,-.575,.069,.0027,.012,k===0?bright:0x5a5c62)
   box(x,-.233,-.569,.025,.009,.009,satin)
  }
  plate(mid,-.407,-.506,.291,.326,.029,.028,WHITE,metal,black,-.378)
  plate(mid,-.407,-.497,.284,.322,.025,.019,black,0,graphite,-.378)
  display(mid,-.402,-.486,.257,.28,nav,.011,-.378)
  for(let i=-3;i<4;i++)plate(mid+i*.036,-.545,-.425,.031,.013,.004,.008,i===-3?0x9b333d:0x343336,0,black,-.39)
  plate(mid-.174,-.331,-.533,.043,.043,.021,.01,WHITE,metal)
  plate(mid-.174,-.331,-.528,.034,.034,.017,.006,0x343037)
  for(let j=0;j<24;j++){
   let a=j/24,b=(j+1)/24
   const point=(q,k)=>[mid+.166+.58*q,-.305-.12*k+.037*q*q,-.557+.078*q*q]
   face(point(a,0),point(b,0),point(b,1),point(a,1),0x946340,wood)
   for(let [k,col,w] of [[0,0x7ef3ff,.0028],[1,0xf8aa7a,.0015]]){
    const p=u=>{let v=point(u,k);v[2]+=.002;return v}
    line3(p(a),p(b),w,col,6,w,LIT)
   }
   const tail=point(a,.973);tail[2]+=.002
   const head=point(a,.022);head[2]+=.002
   line3(tail,head,.00081,0xceb391,5)
  }
 }else if(taxi){
  // Portrait fleet terminal between vertical climate registers. The fare unit sits on a bracket.
  cushion(mid,-.369,-.573,.338,.372,.091,graphite,.29)
  plate(mid,-.357,-.532,.319,.349,.049,.019,WHITE,metal,graphite,-.145)
  plate(mid,-.357,-.529,.312,.343,.045,.019,black,0,graphite,-.145)
  display(mid,-.314,-.508,.176,.221,nav,.008,-.165)
  for(let side of [-1,1]){
   const x=mid+side*.127
   plate(x,-.313,-.516,.041,.202,.012,.01,0x080a0e,0,black,-.16)
   for(let j=-2;j<=2;j++)line3([x+j*.007,-.401,-.498],[x+j*.007,-.222,-.526],.0022,j===0?satin:0x434950,8)
   box(x,-.308,-.507,.031,.009,.011,bright)
   for(let [r,z,c] of [[.032,-.499,satin],[.028,-.496,black],[.022,-.494,0x303640]]){
    plate(mid+.083*side,-.46,z,r*2,r*2,r,.008,c,0,graphite,-.15)
   }
   box(mid+.083*side,-.446,-.489,.003,.011,.004,0xe1f8fc)
  }
  for(let j=-2;j<=2;j++)plate(mid+.018*j,-.46,-.491,.016,.017,.003,.011,j?graphite:0x9e2d22)
  // Physical meter and hinged empty/occupied indicator, readable without the HUD.
  box(mid,-.257,-.709,.184,.062,.119,0x12161c)
  cushion(mid,-.16,-.747,.335,.112,.112,black,.27)
  display(mid,-.156,-.684,.311,.083,meter,.007,-.1)
  for(let j of [-1,1]){box(mid+j*.122,-.224,-.736,.018,.056,.056,black);box(mid+j*.122,-.242,-.73,.038,.024,.075,graphite)}
  box(.719,-.249,-.824,.146,.026,.099,graphite)
  line3([.719,-.244,-.826],[.719,-.175,-.826],.014,black)
  // Flag mesh folds down when occupied.
  for(let side of [-1,1])box(.719+side*.047,-.221,-.826,.022,.026,.039,graphite)
  plate(.77,-.415,-.544,.197,.101,.004,.012,WHITE,cert,black,-.1)
  // Top-mounted dash camera and cable loom.
  line3([.184,.196,-.432],[.184,.133,-.552],.005,black)
  plate(.184,.128,-.548,.069,.043,.01,.032,black)
  plate(.184,.129,-.544,.051,.025,.003,.002,0x17252a)
  box(.212,.128,-.54,.003,.003,.003,0x72ff68)
 }else if(suv){
  display(.419,-.277,-.557,.371,.198,nav,.01,-.145)
  display(.836,-.277,-.557,.396,.19,pass,.011,-.145)
  // The centre tweeter sits above the three-screen assembly.
  pole(mid,-.222,-.839,.079,.086,0x272b30,40,.8)
  pole(mid,-.176,-.839,.069,.007,bright,48,1)
  pole(mid,-.166,-.839,.067,.01,0x77c5d9,48,1)
  blob(mid,-.16,-.839,.066,.041,.066,0x666e79,36,14)
  for(let j=0;j<13;j++){
   let a=PI*(j-6)/20,k=.064*C(a),u=mid+.064*S(a)
   line3([u,-.164,-.839+k],[u,-.143,-.839+k*.86],.0012,satin,5)
  }
  for(let j=0;j<3;j++)box(mid,-.426-j*.007,-.536,.389,.003,.008,j?0x0e141b:satin)
 }else if(tesla){
  display(nx,-.309,-.503,.389,.235,nav,.017,-.15)
  for(let [u,w] of [[-.355,.262],[.842,.511]]){
   const z=u<0?-.502:-.53
   plate(u,-.335,z,w,.087,.008,.017,0x23272d,leather)
   plate(u,-.327,z+.003,w,.031,.005,.01,0x080a0c)
   plate(u,-.343,z+.007,w,.004,.001,.003,WHITE,metal)
   plate(u,-.356,z+.008,w,.018,.003,.009,0x48484a,perforation)
  }
 }else{
  display(nx+.061,-.291,-.583,.355,.165,nav,.013,-.14)
  plate(nx-.167,-.306,-.53,.086,.086,.043,.024,WHITE,clock)
  for(let k=0;k<6;k++)line3([.59,-.389-.014*k,-.562],[1.217,-.396-.01*k,-.489],.0027,bright,8)
 }
 if(!tesla&&!suv)for(let x of [left+.127,right-.127]){
  plate(x,-.36,-.521,.15,.094,.021,.046,satin)
  plate(x,-.36,-.517,.141,.081,.019,.012,black)
  for(let j=0;j<6;j++){
   const y=-.328-j*.0127
   box(x,y,-.511,.133,.004,.014,j===3?bright:0x49505a)
   box(x,y+.002,-.503,.132,.001,.002,0x9fa3aa)
  }
  box(x,-.367,-.501,.034,.009,.011,satin)
 }
 if(suv)for(let x of [left+.127,right-.127]){
  plate(x,-.356,-.513,.148,.067,.012,.038,WHITE,metal)
  plate(x,-.356,-.508,.14,.058,.01,.01,0x0c1116)
  for(let j=0;j<4;j++)box(x,-.376+j*.013,-.5,.127,.0035,.013,0x626971)
  plate(x,-.351,-.493,.046,.007,.003,.004,WHITE,metal)
 }
 // Centre console and paired cupholders.
 cushion(mid,-.714,-.073,.342,.372,1.026,tan,.33)
 plane(mid,-.524,-.185,.308,.698,id===1||taxi?0x272c33:WHITE,id===1||taxi?leather:wood)
 for(let s of [-1,1])line3([mid+s*.154,-.524,-.531],[mid+s*.154,-.524,.174],.004,satin)
 for(let s of [-1,1]){
  let z=-.176+.069*s
  pole(mid+.046,-.52,z,.059,.011,satin,48,1)
  for(let k=0;k<32;k++){
   let t=k*PI/16
   face([mid+.046,-.514,z],[mid+.046+.055*C(t),-.514,z+.055*S(t)],[mid+.046+.055*C(t+PI/16),-.514,z+.055*S(t+PI/16)],null,black)
  }
 }
 cushion(mid,-.501,.203,.319,.116,.442,tan,.42)
 if(sedan){line3([mid-.08,-.52,-.366],[mid-.09,-.396,-.321],.022,satin);cushion(mid-.09,-.395,-.32,.091,.064,.107,top,.53)}
 else if(tesla||suv){
  for(const s of [-1,1]){
   const x=mid+s*.072,col=suv?0x776456:0x22262a
   plate(x,-.497,-.412,.135,.203,.015,.018,col,leather,graphite,-1.26)
   plate(x,-.493,-.41,.118,.186,.012,.006,suv?0x9e8773:0x383b40,perforation,graphite,-1.26)
   line3([x-.054,-.515,-.323],[x+.054,-.515,-.323],.006,black)
   for(let j of [-1,1])line3([x+j*.067,-.455,-.503],[x+j*.067,-.52,-.315],.003,suv?0xc0ab97:0x53565b)
  }
 }else if(limo){
  plate(mid,-.504,-.379,.284,.172,.017,.016,WHITE,wood,black,-1.39)
  for(let j=-5;j<=5;j++)line3([mid+j*.023,-.52,-.305],[mid+j*.023,-.488,-.461],.0013,satin,6)
 }else{
  pole(mid-.072,-.52,-.372,.051,.012,graphite,48,1)
  pole(mid-.072,-.501,-.372,.042,.038,satin,48,1)
  for(let j=0;j<48;j++)box(mid-.072+.042*S(j*T/48),-.5,-.372+.042*C(j*T/48),.0017,.03,.0017,graphite)
  blob(mid-.072,-.481,-.372,.041,.005,.041,graphite,32,7)
 }
 if(taxi||sedan)for(let k=0;k<7;k++)box(mid-.082,-.518,-.286+k*.034,.066,.013,.027,k===0?satin:black)
 // Roof, glass surrounds, doors, seatbelts, sill lighting.
 box(mid,-H,-.038+(end-1)/2,2*W+.03,.05,end+1.367,black,true)
 box(mid,ceil+.031,(end-.547)*.46,2*W,.055,end+.528,id?0x4b4c50:0xc2b8a6,true)
 for(let s of [-1,1]){
  let x=mid+s*W,roof=mid+s*(W-.201)
  let a=[x-s*.04,low-.026,-1.013],b=[roof,ceil-.02,-.249]
  for(let k=0;k<3;k++){
   let delta=k*.031
   line3([a[0],a[1],a[2]+delta],[b[0],b[1],b[2]+delta],.044,k===2?graphite:k===1?top:black,18,.049)
  }
  line3([x-s*.054,low+.047,-.931],[roof-s*.025,ceil-.009,-.193],.028,suv?0xbfb09a:top,18,.034)
  line3([roof,ceil-.021,-.25],[roof,ceil-.02,end-.384],.069,top,14,.068)
  for(let p of [.358,1.451,end-.157]){
   let t=p>end-.32?.116:.062
   line3([x,low,p],[roof,ceil-.017,p-.046],t,top,14,t*1.061)
  }
  for(let [f,b] of [[-1.072,.381],[.393,1.422],[1.432,end]]){
   if(articulated&&s===1&&f===.393)continue
   let z=(f+b)/2
   box(x,(-H+low)*.5,z,.096,H+low,b-f+.016,tan,true)
   cushion(x-s*.033,low-.014,z,.106,.092,b-f+.027,top,.29)
   line3([x-s*.07,low-.089,f],[x-s*.07,low-.089,b],.0045,stripe,8,.0045,LIT)
   cushion(x-s*.066,low-.27,z,.171,.124,(b-f)*.71,tan,.46)
   line3([x-s*.091,low-.185,z-.175],[x-s*.108,low-.125,z-.005],.016,satin,12,.011)
   if(limo){
    line3([x-s*.086,low-.098,f],[x-s*.086,low-.098,b],.002,0xee986b,7,.002,LIT)
    local(x-s*.091,low-.151,z-.238,-s*PI/2,()=>{
     plate(0,0,0,.116,.116,.058,.011,WHITE,metal)
     plate(0,0,.006,.107,.107,.053,.008,WHITE,meshCover)
     for(let k=0;k<4;k++)plate(0,0,.01+k*.002,.061-k*.013,.061-k*.013,.03-k*.0065,.004,k%2?graphite:satin)
     plate(.151,-.013,0,.088,.018,.007,.016,WHITE,metal)
     line3([.193,0,.005],[.211,.035,.005],.009,bright,10)
    })
   }
   if(f<0){
    // Window seals and the inner ledge meet the physical pane.
    line3([x-s*.04,low+.029,-.976],[x-s*.04,low+.029,.35],.009,black,8)
    const u=x-s*.105
    if(sedan){
     for(let l=0;l<5;l++)line3([u,low-.133-l*.011,-.852],[u-s*.014,low-.113-l*.011,.232],.0034,l===0?satin:0x9b6653,6)
    }else if(tesla){
     line3([u,low-.075,-.933],[u,low-.075,.341],.013,0x373b41,8,.006)
     line3([u,low-.062,-.933],[u,low-.062,.341],.0023,0xa4b3c2,6)
    }else if(suv){
     line3([u,low-.121,-.877],[u,low-.119,.28],.019,0x76563d,8,.012)
     line3([u,low-.142,-.877],[u,low-.14,.28],.003,satin,6)
    }else if(taxi){
     local(u,low-.149,-.56,-s*PI/2,()=>{
      plate(0,0,0,.162,.048,.008,.022,black)
      plate(.017,.003,.012,.108,.021,.008,.012,satin)
     })
    }
    for(let j=0;j<(s<0?4:1);j++){
     box(x-s*.122,low-.215,-.277+j*.053,.05,.014,.033,black)
     box(x-s*.122,low-.207,-.277+j*.053,.019,.002,.004,0xc9d8e2)
    }
   }
  }
  line3([x-s*.023,.074,.292],[x-s*.083,low-.471,.371],.018,0x292b2d)
 }
 cushion(mid,ceil-.014,-.342,W*1.82,.114,.252,top,.29)
 line3([mid,ceil,-.383],[mid-.025,.148,-.637],.022,graphite)
 // Glass is projected onto separate 3D surfaces, each with its own view camera.
 local(mid-.025,.103,-.613,.13,()=>{
  plate(0,0,-.009,.3,.095,.022,.049,0x363a3f,metal)
  plate(0,0,-.004,.296,.091,.021,.048,black)
  plate(0,0,.001,.285,.081,.017,0,WHITE,glass[0])
  wall(.104,-.043,.003,.008,.003,0,0x70ff9e,LIT)
 })
 for(let s of [-1,1]){
  let x=mid+s*(m.mirror+.016),z=s<0?-.694:-.521,y=suv?-.216:-.181
  line3([mid+s*(W-.048),low-.024,z+.137],[x,y-.066,z-.044],.033,black,14,.027)
  local(x,y,z,s<0?-.47:.767,()=>{
   cushion(0,.002,-.044,.246,.148,.091,graphite,.49)
   plate(0,0,.006,.217,.126,.043,.016,WHITE,metal)
   plate(0,0,.009,.21,.119,.042,.016,black)
   plate(0,0,.013,.2,.107,.037,0,WHITE,glass[s<0?1:2])
  })
 }
 for(let j=0;j<(suv?3:2);j++)for(let s of [-1,1]){
  let x=mid+s*mid,z=j*(suv?.934:limo?1.293:1.112),c=tan
  cushion(x,-.728,z-.04,.502,.154,.574,c,.49)
  cushion(x,-.356,z+.234,.492,.68,.155,c,.49)
  plate(x,-.365,z+.138,.259,.41,.073,.015,c,perforation)
  for(let side of [-1,1]){
   line3([x+side*.136,-.561,z+.087],[x+side*.131,-.158,z+.126],.0028,suv?0xad8968:0x8b7465,6)
   for(let k=0;k<8;k++){
    let yl=-.558+.047*k,zl=z+.089+.0046*k
    line3([x,-.016+yl,zl],[x+side*.131,yl+.031,zl+.003],.0018,suv?0xa98b72:0x462526,5)
   }
  }
  for(let k of [-1,1]){
   line3([x+k*.167,-.596,z+.119],[x+k*.152,-.127,z+.158],.057,c,16,.045,leather)
   line3([x+k*.055,-.113,z+.219],[x+k*.055,.024,z+.232],.008,satin)
  }
  cushion(x,.012,z+.266,.286,.222,.145,c,.5)
  if(limo){
   cushion(x,-.026,z+.177,.282,.142,.091,0xefd4b8,.66)
   for(let i=-3;i<4;i++)for(let k=0;k<6;k++)for(let j of [-1,1]){
    const dy=-.543+.053*k,u=x+.027*i,w=z+.08+.0046*k
    line3([u,dy,w],[u+.027*j,dy+.053,w+.0046],.0011,0xe5b989,4)
   }
   if(!j)plate(x,-.253,z+.332,.316,.198,.017,.014,black,0,satin)
  }
 }
 box(mid,(low-H)*.5,end,2*W+.04,H+low,.123,top,true)
 line3([left,low,end],[right,low,end],.042,graphite)
 line3([left,ceil-.052,end-.337],[right,ceil-.052,end-.337],.112,top)
 for(let s of [-1,1])line3([mid+s*(W-.054),low,end],[mid+s*(W-.218),ceil-.03,end-.317],.15,top)
}
const seatZ=m=>m.id?-.153:-.233
const wy=m=>m.id===4?-.297:m.id===1?-.345:m.id===0?-.324:-.316
const wz=m=>m.id===2?-.503:-.512
const axle=-.226
let lever
export function createCabins(){
 prepareFootwell()
 textures()
 lever=model(()=>{
  line3([0,0,0],[-.184,.04,.003],.009,black,14,.014)
  line3([-.149,.036,.003],[-.222,.044,.003],.016,graphite,16,.021)
  for(let j=0;j<3;j++)line3([-.2-.006*j,.041,.003],[-.202-.006*j,.041,.003],.021,j?black:satin,16)
  for(let s of [-1,1])line3([-.187,.041,.022],[-.18,.041+s*.004,.022],.001,bright,6)
 })
 for(let m of fleet)cabins.push({trim:model(()=>cockpit(m)),wheel:model(()=>steering(m)),indicator:m.id===3?model(()=>display(0,.042,0,.138,.064,flag,.006,-.132)):null})
}
function cabCenter(c,m){
 return worldAt(c,m.seat,m.eye,seatZ(m))
}
export function eye(c,pan,tilt,zoom,mode,aspect){
 const m=fleet[c.model],[x,y,z]=cabCenter(c,m),a=c.h+pan
 let fov=clamp((clamp(1.137+(1.69-aspect)*.38,1.126,1.342))*zoom,.733,1.456)
 const look=clamp((abs(pan)-1.315)/1.19,0,1),lean=clamp((c.yawRate||0)*c.v*.00165,-.015,.015)-Math.sign(pan)*look*(pan>0?.32:.215),neck=.053
 return [x+neck*(S(a)-S(c.h))-lean*C(c.h)+look*.105*S(c.h),y+(c.jolt||0)+clamp(c.v/2200,-.004,.01)-.046*S(tilt)+(c.seatLift||0),z-neck*(C(a)-C(c.h))-lean*S(c.h)-look*.105*C(c.h),a,clamp(.174+tilt,-1.23,1.444)+((c.pitch||0)+(c.tremor||0))*C(pan)+(c.roll||0)*S(pan),mode,fov]
}
let lastRide,lastKey='',lastNav=-1,prior=-1,lookTimes=[-10000,-10000,-10000]
export function updates(c,pan,t,mode,radar,name,render,force=false,traffic=[]){
 const m=fleet[c.model],id=c.model,s=S(c.h),k=C(c.h),ms=t*1000
 let key=[id,mode,c.clock,id===4?Math.round((c.rpm||0)/80):0,Math.round((c.rack||0)*32),id<2?Math.floor(t*10):0,c.controls?.gear,Math.round(16*(c.controls?.gas||0)),Math.round(8*(c.controls?.brake||0)),Math.round(3.6*c.v),c.brake,c.stopped,c.blink&&c.flash?c.blink:0].join(' ')
 if(id===2&&Number.isFinite(c.minutes)&&c.minutes!==clockMinute){
  paintClock(live[clock].getContext('2d'),c.minutes);refreshTexture(clock,live[clock]);clockMinute=c.minutes
 }
 if(key!==lastKey){
  paintDial(live[gauges].getContext('2d'),c,t,traffic);refreshTexture(gauges,live[gauges]);lastKey=key
 }
 if(force||prior!==id||t-lastNav>(software?.235:.155)||lastRide!==c.taxi?.state){
  if(id===3){
   paintMeter(live[meter].getContext('2d'),c.taxi);refreshTexture(meter,live[meter])
   if(prior!==id||lastRide!==c.taxi?.state){paintFlag(live[flag].getContext('2d'),c.taxi?.state);refreshTexture(flag,live[flag])}
  }
  lastRide=c.taxi?.state
  paintNav(live[nav].getContext('2d'),c.taxi?.target?.name||name,id,radar,c,t,mode);refreshTexture(nav,live[nav]);lastNav=t
 }
 let count=0
 for(let index of pan<-.3?[1,0,2]:pan>.8?[2,0,1]:[0,1,2]){
  let j=[0,-1,1][index]
  if(!force&&(abs(pan-[.52,-.83,1.19][index])>1.46||ms-lookTimes[index]<(software?175:69)))continue
  let off=j*(m.mirror+.11),back=j?-.66:m.L+.025
  let q=[c.x+off*k-back*s,(c.elev||0)+m.eye+(j?-.128:.033),c.z+off*s+back*k,c.h+PI-j*.272,.078,mode,j?.447:.32]
  let tex=glass[index],panel=live[tex]
  rearPass(q,panel,()=>render(q,panel.width/panel.height))
  refreshTexture(tex,panel);lookTimes[index]=ms
  if(!force&&prior===id&&++count>=(software?1:2))break
 }
 prior=id
}
export function drawCab(c){
 let g=cabins[c.model],m=fleet[c.model],[x,y,z]=cabCenter(c,m)
 const slope=-c.pitch||0
 draw(g.trim,x,y,z,c.h,slope,c.roll||0)
 if(c.model!==1)draw(lever,...worldAt(c,m.seat,m.eye-.342,seatZ(m)-.57),c.h,slope,(c.roll||0)+.207*(c.controls?.signal||0))
 drawFootwell(c,m.seat,.285,seatZ(m)-.505,m.eye-.836)
 if(g.indicator){
  const dy=-.215,back=-.804,off=.719
  draw(g.indicator,...worldAt(c,m.seat+off,m.eye+dy,seatZ(m)+back),c.h,slope-(c.taxi?.fold||0)*1.37,c.roll||0)
 }
 draw(g.wheel,...worldAt(c,m.seat,m.eye+wy(m),seatZ(m)+wz(m)),c.h,axle+slope,(c.wheelAngle??c.steer*2.82)+(c.roll||0))
}
export function cabParts(id){
 const m=fleet[id],g=cabins[id];
 paintDial(live[gauges].getContext('2d'),{model:id,v:0,steer:0},0)
 paintNav(live[nav].getContext('2d'),'坂田站',id)
 for(let a of g.wheel.values())for(let j=0;j<a.length;j+=8){
  let y=a[j+1],z=a[j+2]
  a[j+1]=y*C(axle)-z*S(axle);a[j+2]=y*S(axle)+z*C(axle)
 }
 return [...(id===1?[]:[{mesh:lever,name:'转向灯拨杆',x:m.seat,y:m.eye-.342,z:seatZ(m)-.57}]),{mesh:id===3?model(()=>cockpit(m,true)):g.trim,name:'座舱 · 仪表台与座椅',x:m.seat,y:m.eye,z:seatZ(m)},...(g.indicator?[{mesh:g.indicator,name:'翻折式空车牌',x:m.seat+.719,y:m.eye-.215,z:seatZ(m)-.804}]:[]),{mesh:g.wheel,name:'方向盘',x:m.seat,y:m.eye+wy(m),z:seatZ(m)+wz(m)}]
}
