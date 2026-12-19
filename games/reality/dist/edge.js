// The exact same polyline is used for the map, guardrail and collision clearance.
import {coverage,roads} from './geodata.js'
import {C,S,PI,WHITE,box,zone,local,wall,plane,face,clamp} from './geo.js'
import {hills} from './levels.js'
import {surface,LIT} from './render.js'
import {mats,txt,trees} from './paint.js'
const {min,max,abs,floor,hypot,ceil}=Math
const sides=[],bins=new Map(),key=(x,z)=>floor(x/96)+256*floor(z/96)
let area=0
for(let i=1;i<coverage.length;i++){
 const [x,z]=coverage[i-1],[a,b]=coverage[i],l=hypot(a-x,b-z)
 if(!l)continue
 const q={x,z,l,u:(a-x)/l,v:(b-z)/l}
 sides.push(q);area+=x*b-z*a
 for(let j=floor((min(x,a)-120)/96);j<=floor((max(x,a)+120)/96);j++)
  for(let k=floor((min(z,b)-120)/96);k<=floor((max(z,b)+120)/96);k++){
   const id=j+256*k;if(!bins.has(id))bins.set(id,[])
   bins.get(id).push(q)
  }
}
const inward=Math.sign(area)
export function rim(x,z,out=null){
 const list=bins.get(key(x,z));if(!list)return Infinity
 let best=Infinity
 for(const q of list){
  let a=x-q.x,b=z-q.z,t=clamp(a*q.u+b*q.v,0,q.l)
  a-=q.u*t;b-=q.v*t
  let dd=a*a+b*b
  if(dd<best){best=dd;if(out){out.nx=a;out.nz=b}}
 }
 let d=Math.sqrt(best)
 if(out&&d){out.nx/=d;out.nz/=d}
 return d
}
export const terminals=[]
const rand=a=>{let b=S(a*134.67+51.8)*937521;return b-floor(b)}
export function surround(inside){
 const sign=surface(512,256,g=>{
  g.fillStyle='#213643';g.fillRect(0,0,512,256)
  g.fillStyle='#f7bd43';g.fillRect(5,5,502,246)
  g.fillStyle='#163448';g.fillRect(12,12,488,232)
  txt(g,'模拟区域边界',256,78,64,'#f2f8f8',458)
  txt(g,'请 掉 头',256,177,80,'#ffca52',425)
 },2)
 const stripe=surface(256,128,g=>{
  g.fillStyle='#f2efdd';g.fillRect(0,0,256,128);g.fillStyle='#df3824'
  for(let i=-128;i<256;i+=128){g.beginPath();g.moveTo(i,128);g.lineTo(i+62,128);g.lineTo(i+132,0);g.lineTo(i+70,0);g.fill()}
  g.fillStyle='#0003';g.fillRect(0,116,256,12)
 })
 // Continue clipped centre lines as non-drivable scenery. Keep approach elevations, including tunnel portals.
 for(const w of roads)for(let dir of [1,-1]){
  const q=dir>0?w.seg.at(-1):w.seg[0],x=dir>0?q.x1:q.x,z=dir>0?q.z1:q.z
  if(rim(x,z)>.05)continue
  const y=w.level?w.level(dir>0?w.seg.lengthM:0)+.04:0,h=q.a+(dir<0?PI:0),m=w.w
  const o={x,z,y,h,m,w}
  const crowd=terminals.find(t=>hypot(t.x-x,t.z-z)<max(4,m*.8)&&abs(t.y-y)<1.5)
  terminals.push(o)
  if(crowd&&crowd.m>=m)continue
  zone(x,z,405)
  local(x,y,z,h,()=>{
   const len=w.deck<0?29:89
   if(!w.deck){
    // Beyond the rail the road slopes gently into a wooded bend. Screen its
    // final cross-section even when looking along the roadway from bumper height.
    const drift=t=>.0034*max(0,t-17)**2
    const at=(t,k,dy=0)=>{
     const u=k+drift(t),a=x+C(h)*u+S(h)*t,b=z+S(h)*u-C(h)*t
     const height=hills(a,b)+min(.084,t*.0055)
     return [u,height-.014+dy,-t]
    }
    for(let j=0;j<50;j++){
     const t=j*2.5,u=t+2.5
     if(t>22&&inside(x+C(h)*drift(t)+S(h)*t,z+S(h)*drift(t)-C(h)*t,0))break
     const band=(a,b,dy,col,tex=0)=>{
      const n=ceil(abs(b-a)/2.5)
      for(let i=0;i<n;i++){
       const l=a+i*(b-a)/n,r=l+(b-a)/n
       face(at(t,l,dy),at(t,r,dy),at(u,r,dy),at(u,l,dy),col,tex,1,.65,.63)
      }
     }
     band(-m,m,0,WHITE,mats.road)
     for(let s of [-1,1]){
      band(s*(m-.31),s*(m-.15),.019,s<0?0xf1c961:0xeae9e2)
      band(s*m,s*(m+1.65),-.01,0xafaead,mats.pave)
      const edge=s*(m+1.65)
      face(at(t,edge,-.014),at(u,edge,-.014),at(u,edge,-.48),at(t,edge,-.48),0x818a80)
      if(j>0&&j%4===0){
       const [a,b,c]=at(t,s*(m+3.78+rand(j)*1.9)),sz=10.9+5*rand(j+x)
       wall(a,b+sz*.468,c,sz,sz,0,WHITE,trees[j%3])
       wall(a,b+sz*.468,c,sz,sz,PI*.5,WHITE,trees[j%3])
       box(a,b+sz*.17,c,.28,sz*.41,.26,0x675041)
      }
     }
     if(j%2===0)for(let k=1;k<w.l;k++)band(-m+2*m*k/w.l-.075,-m+2*m*k/w.l+.075,.017,0xe4e5de)
    }
    for(let dx=-m-11;dx<=m+9;dx+=4){
     const [u,v,b]=at(121+rand(dx)*4,dx)
     if(!inside(x+C(h)*u-S(h)*b,z+S(h)*u+C(h)*b,0))wall(u,v+7,b,19,19,0,WHITE,trees[floor(rand(dx)*3)],.87)
    }
   }else{
   plane(0,-.014,-len/2,2*m,len+.04,WHITE,mats.road,max(1,m*.5),len/5)
   for(let s of [-1,1]){
    plane((m-.22)*s,.005,-len/2,.146,len,s<0?0xf1c961:0xeae9e2)
    if(w.deck)box(m*s,.2,-len/2,.26,1.32,len,0x909b9b)
    if(w.deck<0)box(m*s,2.84,-len/2,.25,5.76,len,0x838e8e)
   }
   if(w.deck<0){box(0,5.8,-len/2,m*2,.35,len,0x424d53);wall(0,2.94,-len,m*2,6,0,0x2c3336)}
   for(let k=1;k<w.l;k++)for(let i=2;i<len-2;i+=7)plane(-m+2*m*k/w.l,.001,-i,.145,3,0xe4e5de)
   }
   if(crowd)return
   const width=min(3.05,1.57*m)
   for(let s of [-1,1])box(s*width*.34,1.164,-.509,.082,2.358,.09,0x6b777f)
   box(0,2.22,-.43,width+.05,width*.5+.056,.106,0x63696d)
   wall(0,2.22,-.369,width,width*.5,0,WHITE,sign)
   for(let a of [-1,1]){
    box(a*(m-.57),.91,-.55,.09,1.85,.09,0x424c54)
    box(a*(m-.57),1.75,-.55,.24,.3,.18,0xd39119)
    wall(a*(m-.57),1.75,-.451,.17,.22,0,0xffbe2d,LIT)
   }
   if(w.deck){
    box(0,.44,-.05,m*2,.89,.33,0x848688)
    wall(0,.55,.124,2*m,.48,0,WHITE,stripe,.97,m*1.35)
   }
  })
 }
 // A continuous corrugated steel rail in open country, striped crash blocks at each cut street.
 let n=0
 for(let q of sides){
  const steps=ceil(q.l/4.3),nx=-q.v*inward,nz=q.u*inward
  for(let i=0;i<steps;i++){
   let d=q.l/steps,t=(i+.5)*d,x=q.x+t*q.u,z=q.z+t*q.v
   const street=terminals.some(v=>abs(v.y)<1.4&&abs(v.x-x)<v.m*4+6&&abs(v.z-z)<v.m*4+6&&abs((x-v.x)*C(v.h)+(z-v.z)*S(v.h))<v.m+d*.62)
   zone(x,z,385)
   const a=[x-d*.5*q.u,z-d*.5*q.v],b=[x+d*.5*q.u,z+d*.5*q.v]
   const vertex=(p,o,h)=>[p[0]+nx*o,p[2]+h,p[1]+nz*o]
   for(let p of [a,b])p.push(hills(...p)-.085)
   const strip=(o,h,k,j,c,tex=0,f=1)=>face(vertex(a,o,h),vertex(b,o,h),vertex(b,k,j),vertex(a,k,j),c,tex,1,f,1)
   if(street){
    strip(.09,.04,.034,.36,0x8a9294)
    strip(.034,.36,.034,.48,0xe2e1d6)
    strip(.034,.93,.034,.48,WHITE,stripe,max(1,Math.round(d*1.14)))
    strip(.034,.93,-.23,.93,0xc5c9c0)
    strip(.09,-.13,.09,.05,0x595e61)
   }else{
    strip(.013,.38,.08,.46,0x747d80)
    strip(.08,.46,.01,.56,0xb5bfc1)
    strip(.01,.56,.08,.66,0x909da3)
    strip(.08,.66,.008,.76,0xd9dddf)
    strip(.008,.76,-.12,.76,0xb7c0c0)
    const pts=o=>[a[0]-nx*.044+o*q.u,a[1]-nz*.044+o*q.v,a[2]]
    const lo=pts(-.074),hi=pts(.074)
    face(vertex(lo,0,.77),vertex(hi,0,.77),vertex(hi,0,-.12),vertex(lo,0,-.12),0x76848c)
    if(n%3===0){
     face(vertex(lo,.13,1.06),vertex(hi,.13,1.06),vertex(hi,.13,.55),vertex(lo,.13,.55),0xe7e5d9)
     face(vertex(lo,.14,1),vertex(hi,.14,1),vertex(hi,.14,.84),vertex(lo,.14,.84),0xffb445,LIT)
    }
   }
   if(!street&&n%2===0){
    for(let k=0;k<2;k++){
     const back=5+k*31+rand(n+23*k)*(k?29:8),u=x-back*nx,v=z-back*nz
     if(inside(u,v,0)||terminals.some(t=>abs((u-t.x)*C(t.h)+(v-t.z)*S(t.h))<t.m+3&&hypot(u-t.x,v-t.z)<112))continue
     const size=9+rand(n)*8+6*k
     wall(u,hills(u,v)+size*.43,v,size*1.42,size,Math.atan2(q.v,q.u),WHITE,trees[(n+k)%3],.8+.16*rand(u))
    }
   }
   n++
  }
 }
}
