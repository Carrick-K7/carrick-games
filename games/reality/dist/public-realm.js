import {addPaving} from './paving.js'
// Cross sections and plantings on top of the shared 1:1 metre street network.
// The paving module is documented. Verge widths and landscaping are estimates.
import {zone,local,patch,face,wall,plane,box,pole,shadow,treeShade,S,C,PI,T,WHITE,clamp} from './geo.js'
import {surface,GROUND,LIT} from './render.js'
import {along,project} from './geometry.js'
import {entrances,roads} from './geodata.js'
import {reserved} from './network.js'
import {mats,rect,txt,trees} from './paint.js'
import {laneBoundary,roadLabel} from './streets.js'

let n=2823
const rand=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
export const upgraded=new Set(['五和大道','吉华路','坂雪岗大道','稼先路','贝尔路'])
const garden=new Set(['坂雪岗大道','居里夫人大道','雪岗北路','环城北路','环城路','环城东路','贝尔路','稼先路','吉华路','五和大道','布龙路'])
const {hypot,abs,round,ceil,min,max,floor}=Math
export const northWalk=(name,x,z)=>name==='坂雪岗大道'&&z< -978&&z> -3350||name==='贝尔路'||name==='稼先路'||name==='五和大道'&&z> -1550&&z<860||name==='吉华路'&&x> -1060&&x< -300
export const techBelt=(name,z)=>name==='坂雪岗大道'&&z< -1550&&z> -3250
const line=(g,col,x,y,xx,yy,w=1)=>{g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(xx,yy);g.stroke()}
function grit(g,strength=19){
 const {width:w,height:h}=g.canvas,a=g.getImageData(0,0,w,h),v=a.data
 for(let i=0;i<v.length;i+=4){const d=(rand()+rand()-1)*strength;v[i]+=d;v[i+1]+=d;v[i+2]+=d}
 g.putImageData(a,0,0)
}
function pavers(cycle){
 // x runs from carriageway towards property, z is the direction of travel.
 const wide=cycle?7.8:4.2
 return surface(1024,1024,(g,w,h)=>{
  g.save();g.scale(w/wide,h/7.2)
  rect(g,'#8e908d',0,0,wide,7.2)
  for(let s=0;s<8;s++)for(let x=-.6+s%2*.3;x<wide;x+=.6){
   const c=176+floor(rand()*23)
   rect(g,'rgb('+[c+6,c+3,c-3]+')',x,s*.9,.592,.892)
   rect(g,'#ffffff55',x,s*.9,.59,.012)
  }
  rect(g,'#626767',0,0,.236,7.2)
  for(let j=0;j<6;j++){
   rect(g,j===1?'#c4c5bc':'#d5d3c8',.01,j*1.2,.216,1.187)
   rect(g,'#f4f0dc',0,j*1.2,.027,1.188)
  }
  if(cycle){
   rect(g,'#5f6468',.24,0,2.59,7.2)
   for(let j of [.36,2.58])rect(g,'#f4f3e9',j,0,.066,7.2)
   for(let t=0;t<=7;t+=2.4)rect(g,'#e7e7e5',1.465,t,.073,1.08)
   rect(g,'#acaba0',2.74,0,1.47,7.2);rect(g,'#5f723f',2.88,0,1.2,7.2)
   for(let j=0;j<2000;j++)rect(g,j%3?'#425637':'#79883d',2.88+rand()*1.12,rand()*7.2,.075,.064)
  }
  const tx=cycle?5.73:2.58
  for(let j=0;j<24;j++){
   rect(g,'#b08837',tx,j*.3,.33,.298);rect(g,'#f5c34d',tx,j*.3,.321,.292)
   for(let u=.022;u<.29;u+=.074){rect(g,'#bd8b35',tx+u,j*.3+.025,.042,.25);rect(g,'#ffdc73',tx+u,j*.3+.025,.026,.234)}
  }
  g.restore();grit(g,19)
 },1)
}
function marking(){
 return surface(256,512,g=>{
  for(let y of [102,379]){
   g.lineWidth=17;g.strokeStyle='#fefef3';g.beginPath();g.ellipse(119,y,24,83,0,0,T);g.stroke()
  }
  for(let [a,b,x,y] of [[119,379,185,316],[185,316,51,292],[51,292,119,379],[47,153,51,292],[47,153,184,188],[119,102,184,188],[190,158,179,213],[31,276,69,287]])
   line(g,'#fefef0',a,b,x,y,16)
 },1)
}
function railTexture(){
 return surface(512,256,g=>{
  for(let x=4;x<500;x+=63){
   g.lineWidth=8;g.strokeStyle='#a1aeb1';g.beginPath();g.moveTo(x,227);g.lineTo(x,80);g.bezierCurveTo(x,22,x+58,22,x+58,80);g.lineTo(x+58,227);g.stroke()
   g.strokeStyle='#faf9ec';g.lineWidth=5.7;g.stroke()
  }
  for(let y of [7,69,210]){rect(g,'#70808a',0,y,512,16);rect(g,'#e2e6e3',0,y,512,12);rect(g,'#fff',0,y,512,4)}
  for(let x of [0,489]){rect(g,'#94a4a7',x,3,23,249);rect(g,'#fcfbea',x,0,14,243);rect(g,'#f9b524',x,40,22,16);rect(g,'#465359',x,224,23,32)}
 })
}
function lowPlants(pink){
 return surface(512,128,g=>{
  const colors=['#253f2d','#315535','#466738','#578033','#7b9d38','#95b752','#9fb84c']
  for(let i=0;i<83;i++){
   let x=rand()*512,y=26+rand()*40,r=15+rand()*24
   for(let k=-1;k<=1;k++){
    g.fillStyle='#2f5133';g.beginPath();g.arc(x+k*512,y+r,r,0,T);g.fill()
    for(let j=0;j<68;j++){
     let a=rand()*T,d=Math.sqrt(rand()),dx=C(a)*r*d,dy=S(a)*r*d
     g.fillStyle=pink&&dy<0&&i%7===2?['#ad244e','#ff5080','#eb315d'][j%3]:colors[clamp(floor(2.4-2.2*dy/r+rand()*2),0,6)]
     g.beginPath();g.ellipse(x+k*512+dx,y+r+dy,5,2.8,a,0,T);g.fill()
    }
   }
  }
  let v=g.createLinearGradient(0,60,0,128);v.addColorStop(0,'#283c2600');v.addColorStop(1,'#20301fdd');rect(g,v,0,58,512,70)
 })
}
export function pavementKit(){
 mats.pathSlabs=pavers(false);mats.cycleway=pavers(true);mats.bike=marking();mats.safety=railTexture()
 mats.hedge=lowPlants(false);mats.bloom=lowPlants(true)
 mats.kerb=surface(256,32,g=>{
  rect(g,'#848882',0,0,256,32);rect(g,'#c2c1b6',0,0,252,23);rect(g,'#e3e1d6',0,0,251,5);grit(g,18)
 },1)
 mats.manhole=surface(128,128,g=>{
  const disk=(r,c)=>{g.beginPath();g.arc(64,64,r,0,T);g.fillStyle=c;g.fill()}
  disk(63,'#353a3e');disk(61,'#818182');disk(56,'#272d32');disk(53,'#535659')
  for(let x=-48;x<50;x+=10)for(let y=-42;y<46;y+=9)if(x*x+y*y<2210){
   rect(g,'#30393d',62+x,60+y,4,7);rect(g,'#787d7b',62+x,60+y,3,4)
  }
  disk(20,'#565857');txt(g,'雨',64,63,26,'#909089')
 },1)
 mats.drain=surface(128,256,g=>{
  rect(g,'#30373b',0,0,128,256);rect(g,'#868a87',5,6,118,244)
  for(let i=0;i<10;i++)for(let j of [0,1]){rect(g,'#22282d',13+j*54,14+i*23,45,16);rect(g,'#adb0aa',13+j*54,30+i*23,45,3)}
 },1)
 mats.tread=surface(256,1024,(g,w,h)=>{
  rect(g,'#656970',0,0,w,h)
  for(let j=0;j<190;j++){
   const x=rand()*w,y=rand()*h,rx=rand()*40+9,ry=55+rand()*240,c=j%3?'#171d250a':'#d2d4c509'
   for(let a of [y-h,y,y+h]){
    g.fillStyle=c;g.beginPath();g.ellipse(x,a,rx,ry,0,0,T);g.fill()
   }
  }
  const t=g.createLinearGradient(0,0,w,0)
  for(let [s,c] of [[0,'#b2aea922'],[.12,'#b2b5b30d'],[.26,'#16172019'],[.39,'#33333308'],[.5,'#a8a59f15'],[.61,'#33333308'],[.74,'#1418221c'],[.9,'#b2b5b30d'],[1,'#b2aea922']])t.addColorStop(s,c)
  rect(g,t,0,0,w,h)
  for(let j=0;j<2100;j++)rect(g,j%4?'#1518111b':'#dfdbd528',rand()*w,rand()*h,rand()*1.5,rand()*2.7)
  for(let j=0;j<100;j++)rect(g,'#16182309',rand()*w,0,rand()*4,1024)
  grit(g,19)
 },1)
 mats.terrace=surface(256,256,g=>{
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
   rect(g,(x+y)%2?'#c3c1b8':'#cfcec6',x*32,y*32,32,32)
   rect(g,'#999c98',x*32,y*32,32,1);rect(g,'#acafa7',x*32,y*32,1,32)
  }
  grit(g,13)
 },1)
}
export function greenFence(a,b,len,y,tex=mats.safety,h=1.07,light=1){
 face([a[0],y+h,a[2]],[b[0],y+h,b[2]],[b[0],y,b[2]],[a[0],y,a[2]],WHITE,tex,light,max(1,round(len/(tex===mats.safety?2.42:3.9))),1)
}
export function dividerDetails(w,a,b,pt,h){
 if(!garden.has(w.n))return
 const d=hypot(a.x-b.x,a.z-b.z)
 if(min(a.w,b.w)>.58){
  const f=techBelt(w.n,a.z)||abs(a.z)%145<47?mats.bloom:mats.hedge
  greenFence(pt(a,1,0,.29),pt(b,1,0,.29),d,h-.31,f,.59,.95)
  greenFence(pt(a,-1,0,.31),pt(b,-1,0,.31),d,h-.31,f,.59,.91)
 }
 if(techBelt(w.n,a.z)&&min(a.w,b.w)>.44)for(const s of [-1,1])
  greenFence(pt(a,s,0,.084),pt(b,s,0,.084),d,.17)
}
// Lay the kerb using exactly the same mitres as carriageway(). Small spans
// let us remove both sides of a dropped kerb without clipping a side street.
export function promenades({road,hits,junction,section,crossings}){
 for(const w of roads){
  if(w.deck||!w.n||!['primary','secondary','tertiary'].includes(w.k))continue
  const ss=w.seg,avenue=garden.has(w.n),dense=w.n==='坂雪岗大道'||w.n==='居里夫人大道'||w.n==='雪岗北路'
  if(ss.lengthM<9||w.w<2.15)continue
  for(const s of w.o?[1]:[-1,1]){
   let lastDrain=12,lastBike=19,lastCover=27
   for(let j=0;j<ss.length;j++){
    const q=ss[j],p=section(q,ss[j-1]),b=section(q,ss[j+1])
    const count=ceil(q.l/(dense?5.4:avenue?8.6:15))
    function pt(d,off,y=0){
     const k=d/q.l,u=(w.w+off)*s
     return [q.x+q.u*d+u*(p[0]+(b[0]-p[0])*k),y,q.z+q.v*d+u*(p[1]+(b[1]-p[1])*k)]
    }
    for(let i=0;i<count;i++){
     const ds=q.l/count,a=i*ds,e=(i+1)*ds,m=a+ds/2,at=m+q.at
     let [x,,z]=pt(m,.3)
     const full=northWalk(w.n,x,z),wide=full?7.8:4.2
     let space=true,verge=true,bay=false
     for(let t of [a+.07,m,e-.07]){
      let [u,,v]=pt(t,.09)
      if(road(u,v,0)||junction(u,v,1.5)){space=false;break}
      if(reserved(u,v))bay=true
      for(let l of [wide*.49,wide-.09]){
       let [xx,,zz]=pt(t,l)
       if(road(xx,zz,.01)){verge=false;break}
      }
     }
     if(!space||bay)continue
     const gap=avenue&&crossings.some(o=>abs(x-o.x)<24&&hypot(x-o.x,z-o.z)<o.w.w+5)
     const yd=gap?.01:.127
     zone(x,z,225)
     let width=verge?wide:.235
     addPaving([pt(a,.012),pt(a,width),pt(e,width),pt(e,.012)],yd)
     const va=(a+q.at)/7.2,ve=(e+q.at)/7.2,tex=full?mats.cycleway:mats.pathSlabs
     patch([...pt(a,.012,yd),0,va],[...pt(a,width,yd),width/wide,va],[...pt(e,width,yd),width/wide,ve],[...pt(e,.012,yd),0,ve],tex)
     face(pt(a,.01,yd),pt(e,.01,yd),pt(e,.01,-.055),pt(a,.01,-.055),WHITE,mats.kerb,.94,ds/1.1)
     if(verge){
      face(pt(e,wide,yd),pt(a,wide,yd),pt(a,wide,-.12),pt(e,wide,-.12),0xa5a39c,GROUND)
      if(avenue)for(let t of [a,e])face(pt(t,0,yd),pt(t,wide,yd),pt(t,wide,-.055),pt(t,0,-.055),0xb1b1a9,GROUND)
     }
     if(gap||!avenue||ds<1.1)continue
     if(at>lastDrain&&road(...along(ss,at,s*(w.w-.35)).slice(0,2),.1)){
      let [u,,v]=pt(m,-.39);plane(u,.015,v,.355,.76,WHITE,mats.drain,1,1,q.a)
      lastDrain=at+23+rand()*12
     }
     if(at>lastCover&&ds>1.8){
      let [u,,v]=pt(m,-min(1.7,w.w*.45))
      plane(u,.012,v,.79,.79,WHITE,mats.manhole,1,1,rand()*3)
      lastCover=at+60+rand()*45
     }
     if(!verge)continue
     const open=!entrances.some(([u,v])=>abs(x-u)<12&&hypot(x-u,z-v)<11.5)
     if(full&&at>lastBike&&ds>2.4){
      let [u,,v]=pt(m,1.97);plane(u,yd+.008,v,.73,1.69,WHITE,mats.bike,1,1,q.a)
      lastBike=at+30
     }
     if(open&&full){
      const tx=(abs(z+71*x)%102<19)?mats.bloom:mats.hedge
      for(let L of [2.92,3.97])greenFence(pt(a,L),pt(e,L),ds,.1,tx,.73,L<3?.86:1)
      face(pt(a,2.95,.49),pt(e,2.95,.49),pt(e,3.96,.49),pt(a,3.96,.49),0xdfe5bc,mats.leaves,.92,ds*.53,.62)
     }
     if(open&&(full||dense&&abs(z)%127<74)&&!junction(x,z,5.3))
      greenFence(pt(a,.15),pt(e,.15),ds,.12)
    }
   }
  }
 }
}

