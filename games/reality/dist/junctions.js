import {addPaving} from './paving.js'
import {islands} from './islands.js'
import {S,C,PI,T,WHITE,zone,local,wall,pole,face,box,plane,patch,shadow} from './geo.js'
import {along} from './geometry.js'
import {approaches} from './signals.js'
import {mats,rect,txt} from './paint.js'
import {surface,LIT,GROUND} from './render.js'
import {reserved} from './network.js'
const {min,max,hypot,abs,ceil}=Math
const guide=new Map([
 [733419318,['吉华路','Jihua Rd','五和大道','上雪','贝尔路']],
 [727096128,['坂雪岗大道','Banxuegang Ave','贝尔路','布龙路','上雪']],
 [1450040766,['坂雪岗大道','Banxuegang Ave','布龙路','贝尔路','五和大道']],
 [388700758,['布龙路','Bulong Rd','杨美','民治','永香路']],
 [948167846,['贝尔路','Bei’er Rd','五和大道','坂澜大道','华为']],
 [727096113,['稼先路','Jiaxian Rd','五和大道','坂澜大道','岗头']],
 [46828106,['稼先路','Jiaxian Rd','坂澜大道','五和大道','贝尔路']],
 [1463853516,['环城北路','Huancheng N Rd','天安云谷','坂澜大道','坂雪岗大道']],
 [534700529,['居里夫人大道','Juli Furen Ave','坂雪岗大道','天安云谷','冲之大道']],
 [534700477,['居里夫人大道','Juli Furen Ave','天安云谷','稼先路','坂雪岗大道']],
 [948167880,['五和大道','Wuhe Ave','吉华路','张衡路','龙华']],
 [948167853,['五和大道','Wuhe Ave','张衡路','吉华路','坂雪岗大道']],
 [948167882,['冲之大道','Chongzhi Ave','同兴路','稼先路','五和大道']],
 [776892281,['吉华路','Jihua Rd','龙华','坂雪岗大道','贝尔路']]
])
// The cross street comes from the graph. The address panels and sign reach
// are illustrative; no panel is used as a lane restriction or navigation input.
function board(t,a){
 return surface(512,256,g=>{
  rect(g,'#0a55a3',0,0,512,256);g.beginPath();g.roundRect(4,4,504,248,7);g.lineWidth=4;g.strokeStyle='#fffef6';g.stroke()
  const N=['北','东北','东','东南','南','西南','西','西北'][(Math.round(a*4/PI)+8)%8]
  txt(g,t[0],256,34,39,'#fff',364);txt(g,t[1],256,68,17,'#f0f8fd',262,500)
  txt(g,N,456,33,23,'#fff',53);txt(g,t[2],86,153,28,'#fff',135);txt(g,t[3],427,153,28,'#fff',131)
  txt(g,t[4],254,102,24,'white',198)
  g.lineWidth=9;g.beginPath();g.moveTo(256,231);g.lineTo(256,126);g.moveTo(235,147);g.lineTo(256,126);g.lineTo(277,147)
  g.moveTo(178,185);g.lineTo(334,185);g.moveTo(199,164);g.lineTo(178,185);g.lineTo(199,206)
  g.moveTo(313,164);g.lineTo(334,185);g.lineTo(313,206);g.stroke()

 },2)
}
function postGuide(sig,road,hits,solid){
 const {w,at}=sig,t=guide.get(w.id)
 if(!t||w.w<3)return
 for(let length of [101,87,74,66,119,129,54,42]){
  if(at<length+2)continue
  let [x,z,h]=along(w.seg,at-length)
  const co=C(h),sn=S(h),reach=w.w+.62
  let px=x+reach*co,pz=z+reach*sn
  if(road(px,pz,-.34)||hits(px,pz,.52)||reserved(px,pz))continue
  const sign=board(t,h)
  zone(x,z,360);local(x,0,z,h,()=>{
   pole(reach,4.65,0,.149,9.3,0x9eacb2,8,.85)
   pole(reach,.41,0,.245,.78,0x606e75,8,1)
   for(let k of [6.95,8.85])box(reach/2-1.88,k,0,reach+3.88,.155,.22,0xaeb9bc,true)
   box(0,7.89,.155,7.68,3.9,.17,0xa4acb1,true)
   wall(0,7.89,.252,7.59,3.82,0,WHITE,sign)
   for(let k of [-3.3,-1.1,1.1,3.3])box(k,7.89,-.02,.14,3.88,.21,0x798b90)
  })
  solid(px,pz,.33,.33,9,h);shadow(x+4.8,z-3.7,7.58,.78,.56,h)
  break
 }
}
export function channelize({road,hits,solid}){
 const dots=surface(128,128,g=>{
  rect(g,'#e7b547',0,0,128,128)
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
   rect(g,'#b5873c',x*16+3,y*16+4,10,10);rect(g,'#ffda70',x*16+2,y*16+2,10,10)
  }
 },1)
 for(const [p,idx,[x,z]] of islands){
  zone(x,z,250);addPaving(p,.123)
  const F=t=>[t[0],.123,t[1],t[0]/3.6,t[1]/3.6]
  for(let j=0;j<idx.length;j+=3){
   const a=F(p[idx[j]]),b=F(p[idx[j+1]]),c=F(p[idx[j+2]])
   patch(a,b,c,c,mats.terrace)
  }
  let at=0
  for(let k=0;k<p.length;k++){
   const [a,b]=p[k],[u,v]=p[(k+1)%p.length],d=hypot(u-a,v-b)
   const along=(l,t,y)=>{
    const X=a+l*(u-a),Z=b+l*(v-b)
    return [X+(x-X)*t,y,Z+(z-Z)*t]
   }
   face([a,.124,b],[u,.124,v],[u,-.052,v],[a,-.052,b],0xbdbbb1,mats.kerb,.89,d/1.3)
   face(along(0,0,.126),along(1,0,.126),along(1,.044,.126),along(0,.044,.126),0xf7f5e2,GROUND)
   if(d>2.4){
    face(along(0,.081,.129),along(1,.081,.129),along(1,.151,.129),along(0,.151,.129),WHITE,dots,1,d/.48,.8)
   }
   // Spaced removable posts and lowered edges leave room for walking.
   if(at>3.2&&d<2.42){
    let [px,,pz]=along(.5,.123,.14)
    if(!road(px,pz,-.23)&&!hits(px,pz,.29)&&!reserved(px,pz)){
     pole(px,.537,pz,.089,.846,0xeeeadd,7,1);pole(px,.78,pz,.09,.105,0xeba535,7,1);pole(px,.193,pz,.126,.142,0x58636a,7,1)
    }
    at=0
   }
   at+=d
  }
 }
 for(const s of approaches)postGuide(s,road,hits,solid)
}

