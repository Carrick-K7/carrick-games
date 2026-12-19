import {drop} from './civic.js'
import {roads,bounds,coverage} from './geodata.js'
import {topo} from './relief.js'
import {S,C,clamp,face,patch,zone,WHITE,plane,box,pole,local,wall} from './geo.js'
import {LIT,GROUND} from './render.js'
import {mats} from './paint.js'
const {max,min,abs,hypot,floor}=Math
const {x0,z0,nx,nz,step,values}=topo
// The original residual terrain was calculated before the centre and underpass
// were built. Keep all grid nodes supporting the paved area level, then blend
// to the original surface over 56 m. Wheels and rasterised triangles share it.
for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
 const x=x0+i*step,z=z0+j*step
 const dx=max(0,abs(x+644)-218),dz=max(0,abs(z+1444)-149)
 if(dx>=56||dz>=56)continue
 const u=min(1,hypot(dx,dz)/56)
 values[j*nx+i]=Math.round(values[j*nx+i]*u*u*(3-2*u))
}
export function hills(x,z){
 let a=(x-x0)/step,b=(z-z0)/step,i=floor(a),j=floor(b),u=a-i,v=b-j,k=j*nx+i
 if(i<0||i>=nx-1||j<0||j>=nz-1)return 0
 return (u>v?values[k]*(1-u)+values[k+1]*(u-v)+values[k+nx+1]*v:values[k]*(1-v)+values[k+nx]*(v-u)+values[k+nx+1]*u)*.1
}
// Clip terrain triangles and land-cover polygons against the sloping ends of tunnels.
const cuts=new Map()
function registerPortal(a,b,m){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=hypot(dx,dz);if(!l)return
 let u=dx/l,v=dz/l
 const proj=(x,z,t)=>p=>(p[0]-a[0])*x+(p[2]-a[1])*z+t
 let clip=[proj(u,v,.093),proj(-u,-v,l+.093),proj(v,-u,m),proj(-v,u,m)]
 for(let i=floor((min(a[0],b[0])-m-1)/64);i<=floor((max(a[0],b[0])+m+1)/64);i++)
 for(let j=floor((min(a[1],b[1])-m-1)/64);j<=floor((max(a[1],b[1])+m+1)/64);j++){
  let k=i+256*j;if(!cuts.has(k))cuts.set(k,[]);cuts.get(k).push(clip)
 }
}
export function floorFace(p,color,light=1,grass=true){
 const fill=(a,b,c,d)=>{
  if(!grass)return face(a,b,c,d,color,GROUND,light)
  const uv=q=>[...q,q[0]/8,q[2]/8]
  patch(uv(a),uv(b),uv(c),uv(d||c),mats.turf,color,light)
 }
 const x=p.map(q=>q[0]),z=p.map(q=>q[2]),possible=new Set()
 for(let i=floor(min(...x)/64);i<=floor(max(...x)/64);i++)for(let j=floor(min(...z)/64);j<=floor(max(...z)/64);j++){
  const q=cuts.get(i+256*j);if(q)for(let loop of q)possible.add(loop)
 }
 if(!possible.size){fill(p[0],p[1],p[2],p[3]);return}
 let cells=[p]
 for(let loop of possible){
  const kept=[]
  for(let cell of cells){
   if(loop.some(f=>cell.every(v=>f(v)<0))){kept.push(cell);continue}
   let path=cell
   for(let test of loop){
    let inner=[],outer=[],a=path.at(-1)
    for(let b of path){
     const u=test(a),v=test(b)
     if((u>=0)!=(v>=0)){
      let edge=a.map((t,i)=>t+(b[i]-t)*u/(u-v));inner.push(edge);outer.push(edge)
     }
     ;(v>=0?inner:outer).push(b);a=b
    }
    if(outer.length>=3)kept.push(outer)
    path=inner;if(path.length<3)break
   }
  }
  cells=kept
 }
 for(let q of cells)for(let i=2;i<q.length;i++)fill(q[0],q[i-1],q[i])
}
export function elevationMesh(){
 // A continuous triangulated surface, simplified in the flat urban core.
 for(let i=0;i<nx-1;i++)for(let j=0;j<nz-1;j++){
  let x=x0+i*step,z=z0+j*step,k=nx*j+i,h=[values[k],values[k+1],values[k+1+nx],values[k+nx]],high=Math.max(...h)
  zone(x,z,high>150?965:680)
  if(high===0){
   if(cuts.has(floor((x+16)/64)+256*floor((z+16)/64))||cuts.has(floor(x/64)+256*floor(z/64))||cuts.has(floor((x+32)/64)+256*floor((z+32)/64))){
    floorFace([[x,-.13,z],[x+32,-.13,z],[x+32,-.13,z+32],[x,-.13,z+32]],0xa3b987)
   }else plane(x+16,-.13,z+16,32.013,32.013,0xa3b987,mats.turf,4,4)
   continue
  }
  let color=high>315?0x668868:high>109?0x799a72:0x92a677
  let p=[[x,z],[x+step,z],[x+step,z+step],[x,z+step]].map(([a,b],k)=>[a,h[k]*.1-.13,b])
  let light=clamp(.976+(h[0]-h[1]+h[2]-h[3])*.00025+(h[3]-h[1])*.00045,.62,1.24)
  floorFace(p,color,light)
 }
}
const sections=new Map()
// The relief file predates the Qiusuo junction. All vertices supporting
// the pavement must be cut to grade, including both triangles of each cell.
function gradeNewRoads(){
 for(const w of roads)if(w.source||w.n==='坂银大道'&&!w.deck){
  for(const q of w.seg){
   const full=step*Math.SQRT2+w.w+6,reach=full+step*1.7
   const a=max(0,Math.ceil((min(q.x,q.x1)-reach-x0)/step)),b=min(nx-1,floor((max(q.x,q.x1)+reach-x0)/step))
   const u=max(0,Math.ceil((min(q.z,q.z1)-reach-z0)/step)),v=min(nz-1,floor((max(q.z,q.z1)+reach-z0)/step))
   for(let i=a;i<=b;i++)for(let j=u;j<=v;j++){
    const idx=j*nx+i
    if(!values[idx])continue
    const x=x0+i*step-q.x,z=z0+j*step-q.z,t=clamp(x*q.u+z*q.v,0,q.l)
    const f=clamp((hypot(x-t*q.u,z-t*q.v)-full)/(reach-full),0,1)
    values[idx]=roundTerrain(idx,f*f*(3-2*f))
   }
  }
 }
}
const originalHeights=values.slice()
function roundTerrain(idx,f){return min(values[idx],Math.round(originalHeights[idx]*f))}
export function makeLevels(){
 gradeNewRoads()
 const joint=new Map()
 for(let w of roads)for(let pt of w.p){
  let key=pt.join();if(!joint.has(key))joint.set(key,[])
  joint.get(key).push(w)
 }
 for(let w of roads){
  if(!w.deck)continue
  const rise=w.clearHeight??(w.deck>0?6.5*w.deck:-6.9),len=w.seg.lengthM
  const anchors=[w.p[0],w.p.at(-1)].map(p=>{
   const other=joint.get(p.join()).filter(a=>a!==w)
   if(!other.length)return w.deck>0?min(rise,len*.086):rise
   if(other.some(t=>!t.deck||t.deck*w.deck<0))return 0
   return rise<0?rise:Math.min(rise,...other.map(t=>t.deck*6.5))
  })
  const ramp=min(len*.445,Math.max(48,abs(rise)*11))
  w.level=t=>{
   const smooth=(v)=>v<=0?0:v>=1?1:v*v*(3-2*v)
   let y1=smooth(t/ramp),y2=smooth((len-t)/ramp)
   let peak=rise>0?max(...anchors,min(rise,ramp*.128)):anchors.every(v=>v===0)&&len<45?max(rise,ramp*-.15):rise
   return peak+(anchors[0]-peak)*(1-y1)+(anchors[1]-peak)*(1-y2)
  }
  if(w.cut)w.level=t=>drop(t,len)
  for(let q of w.seg){
   if(w.cut){
    const xy=t=>[q.x+q.u*t,q.z+q.v*t]
    registerPortal(xy(57),xy(168),w.w)
    registerPortal(xy(len-168),xy(len-57),w.w)
   }else if(w.deck<0){
    let v=d=>[q.x+d*q.u,q.z+d*q.v]
    if(!anchors[0]&&q.at<=ramp)registerPortal(v(0),v(min(q.l,ramp-q.at)),w.w)
    if(!anchors[1]&&q.at+q.l>=len-ramp)registerPortal(v(max(0,len-ramp-q.at)),v(q.l),w.w)
   }
   for(let i=floor((min(q.x,q.x1)-w.w-2)/48);i<=floor((max(q.x,q.x1)+w.w+2)/48);i++)
   for(let j=floor((min(q.z,q.z1)-w.w-2)/48);j<=floor((max(q.z,q.z1)+w.w+2)/48);j++){
    let k=i+1024*j;if(!sections.has(k))sections.set(k,[]);sections.get(k).push(q)
   }
  }
 }
}
// Resolve each road at its nearest longitudinal station first. Otherwise a
// previous segment end can win on height and hold the car several metres back.
const candidates=[],distances=[],stations=[]
export function deckAt(x,z,last,h,prefer=0){
 const ss=sections.get(floor(x/48)+1024*floor(z/48))
 if(!ss)return 0
 let best=99,res=0,count=0
 for(let q of ss){
  let t=clamp((x-q.x)*q.u+(z-q.z)*q.v,0,q.l),off=hypot(x-q.x-q.u*t,z-q.z-q.v*t)
  if(off>q.way.w+.15)continue
  let i=0
  while(i<count&&candidates[i].way!==q.way)i++
  if(i<count&&distances[i]<=off)continue
  if(i===count)count++
  candidates[i]=q;distances[i]=off;stations[i]=q.at+t
 }
 for(let i=0;i<count;i++){
  const q=candidates[i],off=distances[i]
  let dy=q.way.level(stations[i]),d=abs(dy-last)
  if(!prefer&&d>1.22)continue
  let k=off*.03+abs(S(h-q.a))*3+(prefer?(prefer===q.way.id?0:1):d)
  if(h!==null&&!prefer&&abs(S(h-q.a))>.5&&abs(last)<1.03)continue
  if(k<best){best=k;res=dy}
 }
 return res
}
export function raisedRoad(w,solid,clearBelow){
 const m=w.w,under=w.deck<0
 for(let q of w.seg){
  let n=Math.ceil(q.l/4.75)
  const xy=(t,o,h)=>[q.x+t*q.u-q.v*o,w.level(q.at+t)+h,q.z+t*q.v+q.u*o]
  for(let j=0;j<n;j++){
   const a=q.l*j/n,b=q.l*(j+1)/n,[x,y,z]=xy((a+b)*.5,0,0)
   zone(x,z,680)
   function band(u,v,h1,h2,col,tex=0){
    face(xy(a,u,h1),xy(a,v,h2),xy(b+.02,v,h2),xy(b+.02,u,h1),col,tex,1,max(1,(v-u)/4),1)
   }
   band(-m,m,.038,.038,under?0x828893:WHITE,mats.road)
   for(let j=1;j<w.l;j++)if(Math.floor((q.at+a)/5)%2===0)band(-m+2*m*j/w.l-.074,-m+2*m*j/w.l+.074,.057,.057,0xe6e4d5)
   for(let s of [-1,1]){
    band(s*(m-.34),s*(m-.2),.057,.057,s<0?0xf5bf52:WHITE)
    band(s*m,s*m,under?.03:-.78,under?5.85:.824,under?0x77848e:0x939899)
    band(s*(m-.14),s*(m+.04),.842,.842,0xcbd0cc)
    if(under){
     band(s*(m-.01),s*(m-.01),1.29,1.47,0x36889b);
     band(s*(m-2),s*m,6.29,5.75,0x454b53);
     if(j%3===0)plane(x+s*(m-1.22)*C(q.a),y+5.7,z+s*(m-1.22)*S(q.a),.262,3.45,0xfff0cd,LIT,1,1,q.a)
    }
   }
   if(under){band(-m+2,m-2,6.28,6.28,0x555b5e)}
   else{band(-m,m,-.78,-.78,0x4f5963);
    if(y>5&&clearBelow(x,z)&&Math.floor((q.at+a)/36)!==Math.floor((q.at+b)/36)){pole(x,(y-.7)/2,z,.761,y+.5,0x9ea4a1,9,1.15);solid(x,z,1.52,1.52,y-1)}
   }
  }
  const h=w.level(q.at)+.037
  for(let k=0;k<12;k++){
   let r=k*Math.PI/6
   face([q.x,h,q.z],[q.x+C(r)*m,h,q.z+S(r)*m],[q.x+C(r+Math.PI/6)*m,h,q.z+S(r+Math.PI/6)*m],null,under?0x464952:0x676c74)
  }
 }
}
