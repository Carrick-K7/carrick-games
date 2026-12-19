import {locateLot} from './parking.js'
import {landDistrict} from './cloud-district.js'
import {repairStreets,indexEnds,markEnds} from './access.js'
import {makeRetail,bespoke} from './retail.js'
import {cloudBuildings,cloudBuilding,cloudPlaza,cloudLevel,parkUnderpass,cloudClearance} from './cloud-park.js'
import {pavingAt} from './paving.js'
import {greenways} from './greenways.js'
import {channelize} from './junctions.js'
import {prepareFrontages,profileBlock,frontage,urbanLinks} from './frontages.js'
import {metroMouth,walkwayKit} from './transit-place.js'
import {civicPlan,ARTS,underpass,concertHall} from './civic.js'
import {pavementKit,dividerDetails,promenades,techBelt,northWalk} from './public-realm.js'
import {prepareNetwork,reserved} from './network.js'
import {makeStreetscape} from './streetscape.js'
import {rim,surround} from './edge.js'
import {floorFace,hills,makeLevels,raisedRoad,elevationMesh,deckAt} from './levels.js'
import {paths,coverage} from './geodata.js'
import {crossingInfo} from './traffic-data.js'
export const markedCrossings=[];
import {finalize,zone,featureGroup,PI,T,C,S,clamp,r,pick,WHITE,patch,face,wall,plane,box,local,pole,shadow,cast,treeShade,buildingShade} from './geo.js'
import {mats,facades,trees,palms,boards} from './paint.js'
import {prepareSignals,approaches,speedLimits} from './signals.js'
import {LIT,GROUND,surface} from './render.js'
import {roads,buildings,land,bridges,entrances,crossings,signals,bounds,pois} from './geodata.js'
export {pois,buildings as footprints}
export const lights=[],stops=[];
const [xmin,zmin,xmax,zmax]=bounds;
const nearby=new Map(),blocks=new Map(),decks=new Map(),key=(x,z)=>(x>>5)+((z>>5)<<10);
const empty=[];
function index(map,o,l,t,r,b){
 for(let i=Math.floor(l/32);i<=Math.floor(r/32);i++)
  for(let j=Math.floor(t/32);j<=Math.floor(b/32);j++){
   let k=i+(j<<10);if(!map.has(k))map.set(k,[]);map.get(k).push(o)
  }
}
// The same centre lines feed rendering, the speed controls, traffic and map.
import {segments,along,project,getSeg} from './geometry.js'
export {segments,along,project}
import {profileRoads,laneCenter,laneBoundary,roadLabel,junctionCorners} from './streets.js'
profileRoads(roads)
civicPlan(roads,buildings,pois,speedLimits)
repairStreets(roads,speedLimits)
// Remove old satellite strips replaced by the lower court and outdoor stage.
for(let i=buildings.length-1;i>=0;i--)if([-447729,-448271,-448272,-448273].includes(buildings[i].id))buildings.splice(i,1)
function d2(q,x,z){
 let k=project(q,x,z);return (x-q.x-q.u*k)**2+(z-q.z-q.v*k)**2
}
function link(map,q,m){index(map,q,Math.min(q.x,q.x1)-m,Math.min(q.z,q.z1)-m,Math.max(q.x,q.x1)+m,Math.max(q.z,q.z1)+m)}
for(let way of roads){
 way.seg=segments(way.p);
 for(let q of way.seg){q.way=way;link(nearby,q,way.w+26)}
}
export const corners=junctionCorners(roads)
const returns=new Map()
for(const b of corners){
 const [x,z]=b.p[0]
 index(returns,b,x-24,z-24,x+24,z+24)
}
function inCorner(x,z,r){
 for(const b of returns.get(key(x,z))||empty){
  if(pointIn(b.p,x,z,Math.max(0,-r))&&(x-b.cx)**2+(z-b.cz)**2>=(b.r+r)**2)return true
 }
 return false
}
function drawCorners(){
 for(const b of corners){
  const [x,z]=b.p[0]
  zone(x,z)
  for(let i=1;i<b.p.length-1;i++){
   const [x1,z1]=b.p[i],[x2,z2]=b.p[i+1]
   face([x,-.003,z],[x1,-.003,z1],[x2,-.003,z2],null,WHITE,mats.road,1,1.25,.23)
  }
 }
}
export function nearRoad(x,z,a=null,named=false){
 let best=null,k=1e10;
 for(let q of nearby.get(key(x,z))||empty){
  if(named&&!q.way.n)continue;
  let d=Math.sqrt(d2(q,x,z))+(a===null?0:Math.abs(S(a-q.a))*12);
  if(d<k){best=q;k=d}
 }
 return best
}
export function street(x,z){
 const q=nearRoad(x,z),named=nearRoad(x,z,null,true);
 return q&&q.way.n&&d2(q,x,z)<(q.way.w+7)**2?roadLabel(q.way,x):named&&d2(named,x,z)<(named.way.w+17)**2?roadLabel(named.way,x)+'附近':q&&d2(q,x,z)<(q.way.w+2)**2?(q.way.k=='service'?'内部道路':'街巷'):'坂田街道'
}
const borders=new Map()
for(let j=1;j<coverage.length;j++){
 let [x,z]=coverage[j-1],[u,v]=coverage[j]
 for(let i=Math.floor(Math.min(z,v)/40);i<=Math.floor(Math.max(z,v)/40);i++){
  if(!borders.has(i))borders.set(i,[])
  borders.get(i).push([x,z,u,v])
 }
}
export function inside(x,z,r=.2){
 if(x<xmin+r||x>xmax-r||z<zmin+r||z>zmax-r)return false
 let ok=false
 for(let [l,b,u,v] of borders.get(Math.floor(z/40))||empty)if((b>z)!=(v>z)&&x<l+(u-l)*(z-b)/(v-b))ok=!ok
 return ok&&(r<=0||rim(x,z)>=r)
}
export function road(x,z,rad=.85){
 if(!inside(x,z,rad))return false;
 for(let q of nearby.get(key(x,z))||empty){
  let d=q.way.w-rad;if(d>0&&d2(q,x,z)<=d*d)return true
 }
 return inCorner(x,z,rad)
}
export function pointIn(p,x,z,rd=0){
 let inside=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++){
  let [a,b]=p[j],[c,d]=p[i],u=c-a,v=d-b;
  if((b>z)!=(d>z)&&x<a+u*(z-b)/v)inside=!inside;
  if(rd>0){
   let t=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v||1),0,1);
   if((x-a-u*t)**2+(z-b-v*t)**2<rd*rd)return true
  }
 }
 return inside
}
function obstacle(p,h,id){
 const xs=p.map(q=>q[0]),zs=p.map(q=>q[1]);
 const l=Math.min(...xs),t=Math.min(...zs),r=Math.max(...xs),b=Math.max(...zs);
 index(blocks,{p,h,l,t,r,b,id},l-6,t-6,r+6,b+6)
}
function solid(x,z,w,d,height=8,a=0){
 const p=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+u*w*.5*C(a)-v*d*.5*S(a),z+u*w*.5*S(a)+v*d*.5*C(a)]);
 obstacle(p,height,0)
}
export function hits(x,z,r=.34,h=.5){
 return !inside(x,z,r)||objectHit(x,z,r,h)
}
export function objectHit(x,z,r,h){
 if(h<-.3)return false;
 for(const b of blocks.get(key(x,z))||empty){
  if(b.h<h||x<b.l-r||x>b.r+r||z<b.t-r||z>b.b+r)continue;
  if(pointIn(b.p,x,z,r))return true
 }
 return false
}
function lid(p,idx,h,color,tex=0){
 const a=p.map(([x,z])=>[x,h,z]);
 for(let j=0;j<idx.length;j+=3)face(a[idx[j]],a[idx[j+1]],a[idx[j+2]],null,color,tex);
}
function plazaFront(len,a,mx,mz){
 const front=len>100,side=len>40&&len<42&&mx>-68;
 if(!front&&!side)return false;
 local(mx,0,mz,a,()=>{
  const u=len/2;
  wall(0,17.46,0,len,35.14,0,0xbdcedd,facades[1],.8,len/14,.81);
  for(let j=-u+1.7;j<u;j+=5.7)box(j,4.1,.52,.65,8.2,.85,0xd6d5cd);
  box(0,7.14,.87,len,.45,2.15,0x3c5059,true);
  wall(0,32.8,.12,len,4.4,0,0xeae9e2,0,.95);
  const gold=front?55:18;
  const gp=front?u-gold/2:-u+gold/2;
  wall(gp,20.14,.2,gold,20.8,0,WHITE,mats.fins,side?.82:1,gold/14,1);
  const screen=front?21.5:9;
  const sc=front?u-screen/2:-u+screen/2;
  wall(sc,17.34,.44,screen,13.25,0,0xfafafa,mats.screen,.91);
  if(front){
   wall(u-39,23.2,.44,17,8.5,0,WHITE,mats.vanke);
   wall(u-10.7,8.75,.3,8.8,4.4,0,WHITE,mats.vanke);
   wall(-gold/2,20.02,.2,len-gold,21.3,0,WHITE,mats.rhombus,.92,(len-gold)/17,1.14);
   for(let v of [-u+18,-u+62,u-67]){
    box(v,20,.41,13.6,18,.48,0x525a5c);
    wall(v,20,.72,13,17.55,0,WHITE,mats.leaves,.94,2,3);
   }
   wall(-20,9.4,.46,20,10,0,WHITE,mats.vanke);
   for(let j=0;j<3;j++){
    let z=1+j*.25;
    box(-18,7.51+j*.39,z,30-j*.44,.32,3.5,0xd1d1c7,true)
   }
  }else{
   wall(5,18.9,.23,len-gold,19,0,WHITE,facades[1],.76,2,.4);
   for(let j=-u+gold;j<u;j+=1.47)box(j,19,.39,.15,21,.24,0xc2c4c4);
  }
  for(let v of [30.61,31,34.74])box(0,v,.29,len,.27,.92,0xe6e6df,true)
 });
 return true
}
function plaza(){
 const x=-233.005,z=-33.534,dx=181.533,dz=-31.902,l=Math.hypot(dx,dz),a=Math.atan2(dz,dx);
 for(let i=0;i<6;i++){
  const f=(i+.5)/6,px=x+dx*f-18*S(a),pz=z+dz*f+18*C(a);
  zone(px,pz);plane(px,-.059,pz,l/6+.04,36.25,0xf2f3f6,mats.pave,l/6/3.6,9,a);
  for(let t of [-6,1.4,10]){
   plane(px-S(a)*t,-.054,pz+C(a)*t,l/6,.36,0x9ca4a2,GROUND,1,1,a)
  }
 }
 for(let i of [5,14,23,32,41,70,79,88,97,106,115,124,133,142,151,160,169]){
  let xx=x+i*C(a)-13*S(a),zz=z+i*S(a)+13*C(a);
  if(hits(xx,zz,1.5)||road(xx,zz,-2)||entrances.some(([u,v])=>Math.hypot(xx-u,zz-v)<8))continue;
  zone(xx,zz,285);
  local(xx,0,zz,a,()=>{
   box(0,.26,0,6.4,.59,2.4,0xa7a49e);plane(0,.57,0,6.22,2.28,WHITE,mats.leaves,2,1);
   wall(0,.74,1.09,6.14,.48,0,WHITE,mats.leaves,.99,2,1);
   plane(0,.95,0,6.1,2.16,WHITE,mats.leaves,1.91,1)
  });
  solid(xx,zz,6.4,2.4,.97,a);tree(xx,zz,false,.95+r()*.22,i%3)
 }
}

const districts=land.filter(q=>q.id===218215502||q.id===1068798210).map(q=>{
 const x=q.p.map(p=>p[0]),z=q.p.map(p=>p[1]);
 return {...q,x0:Math.min(...x),z0:Math.min(...z),x1:Math.max(...x),z1:Math.max(...z),huawei:q.id===218215502}
})
function mass(b){
 if(cloudBuildings.has(b.id))return cloudBuilding(b,obstacle)
 if(b.id===ARTS)return concertHall(b,obstacle)
 const {p,h,k,id,i}=b,retail=b.s==='roof'||b.s==='retail',tower=b.s==='plan';
 let x=0,z=0;
 for(const [u,v] of p){x+=u;z+=v}
 x/=p.length;z/=p.length;
 zone(x,z,h>35?680:h>0?485:275);
 if(!h){
  lid(p,i,.014,0x83959d,GROUND);
  for(let j=0;j<p.length;j++){
   let [a,d]=p[j],[c,f]=p[(j+1)%p.length];
   plane((a+c)/2,.024,(d+f)/2,Math.hypot(c-a,f-d),.28,0xd3edee,GROUND,1,1,Math.atan2(f-d,c-a))
  }
  return
 }
 const park=districts.find(q=>x>q.x0&&x<q.x1&&z>q.z0&&z<q.z1&&pointIn(q.p,x,z))
 let glass=retail||tower||k==='commercial'||h>=92||park&&h>14;
 const style=park&&glass?(park.huawei?2:3):glass?(tower?(id===1450163521?1:id===1450163520?0:4):retail?2:Math.abs(id)%5):5+Math.abs(id)%7;
 const block=profileBlock(b,x,z,glass,tower,park,retail)
 const mat=facades[block.court?5:block.east?7:style],floors=b.f||Math.max(1,Math.round(h/(glass?3.9:3.16)));
 const sign=b.s==='roof'?mats.signs.mall:id===1425710959?mats.signs.rainbow:mats.signs.max;
 const roofCol=glass?0xc7d5da:0xb8b3a8;
 lid(p,i,h,roofCol);buildingShade(p,h);
 if(b.basePolys){
  // A few source outlines overlap a street. Retain the roof and trim the ground storey locally.
  const gap=Math.min(h-.5,4.7);lid(p,i,gap,0x687077)
  for(let outer of b.basePolys){
   obstacle(outer,h,id)
   for(let t=0;t<outer.length;t++){
    const [x,z]=outer[t],[u,v]=outer[(t+1)%outer.length],w=Math.hypot(u-x,v-z)
    wall((x+u)/2,gap*.5-.05,(z+v)/2,w,gap+.1,Math.atan2(v-z,u-x),0x909997,facades[1],.78,w/15,.1)
   }
  }
  for(let t=0;t<p.length;t++){
   const [x,z]=p[t],[u,v]=p[(t+1)%p.length],w=Math.hypot(u-x,v-z)
   wall((x+u)/2,(gap+h)*.5,(z+v)/2,w,h-gap,Math.atan2(v-z,u-x),WHITE,mat,.87,w/14,(h-gap)/29)
  }
  return
 }
 obstacle(p,h,id);
 for(let j=0;j<p.length;j++){
  let [u,v]=p[j],[f,g]=p[(j+1)%p.length],len=Math.hypot(f-u,g-v);
  if(len<.001)continue;
  // Winding in X,Z is clockwise in Cartesian space, with the exterior on the left.
  let mx=(u+f)/2,mz=(v+g)/2,a=Math.atan2(g-v,f-u),sn=S(a),cs=C(a);
  let light=.831+.168*cs+.174*sn;
  frontage(b,block,j,a,mx,mz,len,light,nearRoad,road,bespoke(id,j))
  zone(x,z,h>35?680:485)
  let panel=(y,ht,col,tex=0,dist=0,scaleX=1,scaleY=1)=>wall(mx-sn*dist,y,mz+cs*dist,len,ht,a,col,tex,light,scaleX,scaleY);
  if(b.s==='roof'&&plazaFront(len,a,mx,mz))continue;
  if(!retail){
   const count=glass?Math.max(1,Math.round(len/1.9))/8:Math.max(1,Math.round(len/3.3))/4;
   const cap=h<5?.12:h<39?.33:tower?1.24:.7;
   panel((h-cap-.09)/2,h-cap+.09,tower?(id===1450163521||id===1450163520?0x4781d5:0xcbd8e2):WHITE,mat,0,count,floors/(glass?10:8));
   panel(h-cap/2,cap,roofCol);
   if(park&&h>8&&len>5){
    const col=park.huawei?0xd4e5dd:0x9caebd
    panel(h-.58,1.14,col,0,.039)
    panel(2.21,4.6,0x86a0af,facades[1],.045,Math.ceil(len/2)/8,.101)
    panel(4.64,.31,0xced9d7,0,.122)
    for(let y=5.4;y<h-1;y+=park.huawei?7.8:11.2)panel(y,.38,col,0,.112)
    for(let d=.6;d<len;d+=park.huawei?7.43:4.44)
     wall(u+d*cs-sn*.078,h/2,v+d*sn+cs*.078,.38,h,a,col,0,light)
    if(len>26&&(b.id===441388063||b.id===717429910)){
     panel(h-4,5.22,WHITE,park.huawei?mats.hw:mats.cloud,.18)
    }
   }else if(len>12&&h>8&&!tower&&h<87){
    const q=nearRoad(mx,mz)
    if(q&&d2(q,mx,mz)<(q.way.w+15)**2&&q.way.n&&((q.x+project(q,mx,mz)*q.u-mx)*(-sn)+(q.z+project(q,mx,mz)*q.v-mz)*cs)>0){
     panel(1.79,3.64,0xabb7bc,facades[0],.02,Math.round(len/2.3)/8,.119)
     panel(3.669,.264,0x83959c,0,.071)
     for(let u0=.38;u0<len;u0+=5.35)wall(u+cs*u0-.087*sn,1.82,v+sn*u0+.087*cs,.31,3.73,a,0xd7d7d0,0,light)
    }
   }
   if(tower&&len>5){
    const white=id===1450163521?0xd4ecf4:0xdcdedd;
    const n=Math.ceil(len/5.7);
    for(let t=0;t<=n;t++){
     const px=u+(f-u)*t/n-.06*sn,pz=v+(g-v)*t/n+.06*cs;
     wall(px,h*.501,pz,t===n||t===0?.72:.29,h*.994,a,white,0,light)
    }
    for(let t=1;t<4;t++)panel(h*t/4,1.34,0x354959,0,.08)
    if(id===1450163521||id===1450163520){
     for(let t=1;t<floors;t++)panel(h*t/floors,.25,0xc7d8e6,0,.081);
     if(id===1450163521&&len>48){
      wall(mx-sn*.1,h*.5,mz+cs*.1,3.38,h,a,0xa6c8df,0,.94);
      wall(mx-sn*.17,h*.5,mz+cs*.17,.56,h,a,0x20435d)
     }
    }
   }
   continue
  }
  // Curtain walls are schematic. The footprint and the roof datum come from the source layers.
  const sx=len/13.2;
  panel(3.51,7.2,0xe0f2f9,facades[1],0,sx,.18);
  panel(7.66,1.1,0xdeddd4,0,.09);
  panel((8.2+h)/2,h-8.1,WHITE,mat,0,sx,(floors-1)/10);
  for(let n=1;n<floors;n++)panel(8+(h-8)*n/(floors-1)-.57,1.1,0xedeade,0,.14);
  for(let q=1;q<len;q+=6.4)wall(u+q*cs-.12*sn,3.52,v+q*sn+.12*cs,.52,7.08,a,0xd6d2ca,0,light);
  if(len>(b.s==='roof'?38:53)){
   const w=Math.min(len*.67,34,h*1.19),off=len>105?len*.29:0;
   const sx=mx+off*cs,sz=mz+off*sn;
   wall(sx-sn*.23,h*.72,sz+cs*.23,w+2.5,w*.31,a,0x164154);
   wall(sx-sn*.32,h*.72,sz+cs*.32,w,w*.25,a,WHITE,sign)
  }
 }
}
function tree(x,z,palm=false,size=1,kind=0,y=0){
 const tex=palm?pick(palms):trees[kind],h=(palm?10.8:8.3)*size,w=h*(palm?.72:1.04),b=palm?h*.25:.07;
 zone(x,z,365);
 let a=r()*1.6;if(reserved(x,z))return;
 for(let j=0;j<2;j++)wall(x,y+h*.5+b,z,w,h,a+PI*.5*j,WHITE,tex,1-j*.095);
 if(!palm&&y<.3&&size>1){
  wall(x+.067*w,y+h*.53,z-.11*w,w*.85,h*.95,a+.8,WHITE,tex,.93)
  pole(x,y+.62,z,.227,1.21,0xc9c8b9,5,.87)
 }
 if(palm){
  pole(x,y+h*.5,z,.227,h,0x957453,6,.57);
  pole(x,y+h*.93,z,.19,h*.115,0x698746,5);
 }else pole(x,y+h*.19,z,.215,h*.38,0x715740,5,.62)
 treeShade(x,z,tex,w,h+b);shadow(x,z,1.8,1.8,.22);solid(x,z,.5,.5,y+4.5)
}
function streetlamp(x,z,a){
 if(reserved(x,z))return
 const green=northWalk(nearRoad(x,z)?.way.n,x,z)
 zone(x,z,285);
 local(x,0,z,a,()=>{
  pole(0,4.5,0,.131,9,green?0x529575:0x667788,6,.64);pole(0,.63,0,.213,1.26,0x425567,6);
  box(-1.62,8.97,0,3.33,.143,.14,0x63788b,true);box(-3.5,8.95,0,1.48,.21,.53,green?0xe0e4dc:0x455669,true);
  plane(-3.5,8.835,0,1.31,.47,0xfff9db,LIT);
  face([-.04,7.53,0],[-1.73,8.95,0],[-1.9,8.95,0],[-.04,7.39,0],0x607a88);
 });
 lights.push([x-3.5*C(a),z-3.5*S(a)]);solid(x,z,.34,.34);shadow(x+2.76,z-2.1,.2,7,.84,.92)
}
function signal(sig){
 let {x,z,h:a,wide:m,hub,s,c}=sig;
 // A cantilever is placed beyond the stop line, prefer sidewalk space across the junction.
 let f=0,sx=0,sz=0,arm=m+1;
 const reach=clamp(Math.hypot(hub.x-x,hub.z-z)*1.64,13,52);
 outer:for(let offset of [0,3,6,9,12,-3,-6,-9,15,18,-12,21,24,-15,27,30,-18,33,-21,-24,-27,-30,-36,-42,-47])for(let u of [1,1.9,2.8,3.7,4.6]){
  let k=reach+offset;if(k<.25)continue;
  let px=x+s*k+c*(m+u),pz=z-c*k+s*(m+u);
  if(!hits(px,pz,.38)&&!road(px,pz,.1)){f=k;sx=px;sz=pz;arm=m+u;break outer}
 }
 if(!f){f=.3;arm=m+1;sx=x+s*f+c*arm;sz=z-c*f+s*arm}
 zone(sx,sz,330);
 local(sx,0,sz,a,()=>{
  pole(0,3.52,0,.157,7.04,0x798793,9,.69);
  box(.01,.31,0,.39,.62,.39,0x82898c);
  box(-arm*.5-1.1,6.86,0,arm+2.64,.17,.21,0xa5aba9,true);
  for(let side of sig.left?[-1,1]:[0]){
   let start=-arm+side*1.29;
   box(start,6.4,0,2.11,.86,.38,0x151d20,true);
   for(let j=-1;j<=1;j++){let xx=start+.65*j;wall(xx,6.4,.203,.535,.535,0,0x30393a);box(xx,6.731,.35,.608,.072,.42,0x1e282e,true)}
  }
 });
 if(!road(sx,sz,0))solid(sx,sz,.35,.35);
 sig.mx=x+s*f;sig.mz=z-c*f;stops.push(sig);
}
function enhancedCrosswalk(sig){
 // Blue turning/waiting areas visible in the 2026 after-works aerial photograph.
 const {wide:m,x,z,h:a,c,s}=sig;
 for(let j=0;j<2;j++){
  const centre=-2.4-j*2.85;
  plane(0,.0225,centre,2*m-.19,2.77,0x668691,GROUND);
  for(let k=-m+.8;k<m;k+=2.65)plane(k,.026,centre-1.42,1.58,.106,0xbbd6db,GROUND);
  plane(0,.027,centre,1,1.74,0xf7faf3,mats.arrow,1,1,j?PI/2:-PI/2)
 }
 for(let p of [-m+.14,m-.14])plane(p,.028,-3.8,.158,5.83,0xf2f5e8,GROUND);
 for(let tx of [m+1.1,m+1.92,m+2.74]){
  const px=x+tx*c+2.8*s,pz=z+tx*s-2.8*c;
  if(road(px,pz,-.14))continue;
  pole(tx,.37,-2.8,.084,.74,0x232a2f);pole(tx,.57,-2.8,.09,.10,0xdadad6)
 }
}
function metro(x,z,a,id){
 zone(x,z,260);local(x,0,z,a,()=>{
  if(entrances[id][2]>=4)return metroMouth(id)
  box(0,1.85,-4,5.35,3.66,8.2,0x496c79);
  box(0,3.88,-3.2,5.94,.46,10.5,0xe6e8e2,true);
  for(let s of [-1,1]){
    box(2.7*s,1.82,-3.17,.22,3.65,9.6,0xbecdd0);
    for(let j=0;j<5;j++)wall(2.82*s,2.1,-7+j*1.91,1.78,2.1,PI/2,0x437b91);
    box(2.5*s,1.83,1.38,.24,3.66,.24,0x9aabb5)
  }
  wall(0,1.42,.12,4.9,2.84,0,0x12212b);
  box(0,3.35,1.8,5.86,1.44,.44,0x126b54,true);
  wall(0,3.35,2.04,5.8,1.42,0,WHITE,mats.metro[id]);
  box(-3.62,2.7,1,.23,5.4,.24,0x8c999d);
  box(-3.62,5.7,1,1.12,1.12,1.12,0x00846e);
  wall(-3.62,5.7,1.58,1,1,0,WHITE,mats.sub);
  wall(-3.04,5.7,1,1,1,-PI/2,WHITE,mats.sub)
 })
 let xx=x+3.2*S(a),zz=z-3.2*C(a),w=Math.abs(C(a))<.5?9.7:5.9;
 solid(xx,zz,5.9,9.7,4.2,a);cast(xx,zz,w,15.6-w,4)
}
const breaks=new Map()
for(let c of crossings)index(breaks,c,c[0]-28,c[1]-28,c[0]+28,c[1]+28)
function junction(x,z,m){
 return (breaks.get(key(x,z))||empty).some(([a,b,r])=>(x-a)**2+(z-b)**2<(r+m)**2)
}
// Physical cover uses the same drawn polygons, road widths and path segments.
const cover=new Map(),trails=new Map(),lakes=new Map()
const grassy=new Set(['park','wood','grass','scrub','pitch','recreation_ground','sport_park','sports_centre','residential'])
for(let l of land){
 let xs=l.p.map(p=>p[0]),zs=l.p.map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...zs),d=Math.max(...zs)
 index(cover,l,a,c,b,d)
 if(l.k==='water')index(lakes,l,a-3,c-3,b+3,d+3)
}
export function wet(x,z,r=0){
 return lakes.get(key(x,z))?.some(l=>pointIn(l.p,x,z,r))||false
}
export function material(x,z,deck=0){
 if(deck!==0||locateLot('sz',x,z))return 0
 let id=key(x,z),paved=false
 for(const q of nearby.get(id)||empty){
  if(q.way.deck&&!q.way.cut)continue
  let d=d2(q,x,z),m=q.way.w
  if(d<=m*m)return 0
  if(d<=(m+(m>=4.5?5.8:q.way.k==='service'?1.1:2.25))**2)paved=true
 }
 if(inCorner(x,z,0))return 0
 if(hills(x,z)>.12)return 3
 if(paved||pavingAt(x,z)!==undefined)return 1
 for(const q of trails.get(id)||empty)if(d2(q,x,z)<q.half*q.half)return 1
 let level=-1,kind=2
 for(const l of cover.get(id)||empty){
  const y=l.id%27
  if(y<level||!pointIn(l.p,x,z))continue
  if(l.k==='water')return 4
  level=y;kind=grassy.has(l.k)?(l.k==='wood'||l.k==='scrub'?3:2):(/landfill|construction|brownfield|railway/.test(l.k)?3:1)
 }
 return kind
}
function base(){
 makeLevels();indexEnds(roads);elevationMesh();
 for(let path of paths){
  const width=path.k==='cycleway'?2.47:path.k==='pedestrian'?4.17:1.96
  for(let q of segments(path.p)){
   q.half=width*.5;link(trails,q,width)
   const n=Math.ceil(q.l/36);
   for(let k=0;k<n;k++){
    let d=(k+.5)*q.l/n,x=q.x+d*q.u,z=q.z+d*q.v;zone(x,z,435)
    plane(x,-.034,z,width,q.l/n+.08,path.k==='cycleway'?0xb87b66:0xd8cdbb,mats.pave,.5,q.l/n/5,q.a)
   }
  }
 }
 function tile(p,level,col,grass){
  let a=p[0],b=p[1],c=p[2],m=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  if(Math.max(Math.hypot(a[0]-b[0],a[1]-b[1]),Math.hypot(b[0]-c[0],b[1]-c[1]),Math.hypot(c[0]-a[0],c[1]-a[1]))>182){
   let d=m(a,b),e=m(b,c),f=m(a,c)
   for(let t of [[a,d,f],[b,e,d],[c,f,e],[d,e,f]])tile(t,level,col,grass);return
  }
  zone((a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3)
  floorFace(p.map(([x,z])=>[x,level,z]),col,1,grass)
 }
 for(const l of land){
  const col=({water:0x438799,wood:0x749664,grass:0x93ac75,grassland:0x8ba273,scrub:0x769463,pitch:0x65a889,residential:0xaab998,commercial:0xc3bdaf,industrial:0xb9b9b4,construction:0xc9b598,school:0xc2c6b3,retail:0xc5c3ba,park:0x90b16c})[l.k]||0xbac3ae;
  for(let j=0;j<l.i.length;j+=3){
   const p=[l.p[l.i[j]],l.p[l.i[j+1]],l.p[l.i[j+2]]];
   tile(p,-.103+(l.id%27)*.001,col,grassy.has(l.k))
  }
 }
}
// Continuous mitred strips follow each polyline; split long segments only for visibility culling.
function section(q,next){
 if(!next)return [-q.v,q.u];
 const k=Math.max(.72,1+q.u*next.u+q.v*next.v);
 return [-(q.v+next.v)/k,(q.u+next.u)/k]
}
function carriageway(w){
 if(w.id===705403726)return parkUnderpass(w,solid)
 if(w.cut)return underpass(w)
 if(w.deck){raisedRoad(w,solid,(x,z)=>{
   for(const q of nearby.get(key(x,z))||empty)if(q.way!==w&&d2(q,x,z)<(q.way.w+1.34)**2)return false
   return !hits(x,z,1.04)
  });return}
 let ss=w.seg,m=w.w,major=m>=4.5,plaza=major?5.8:w.k==='service'?1.1:2.25,ink=0xf6f6e9;
 for(let j=0;j<ss.length;j++){
  const q=ss[j],p=section(q,ss[j-1]),n=section(q,ss[j+1]);
  function v(t,l,h){return [q.x+q.u*t+l*(p[0]+(n[0]-p[0])*t/q.l),h,q.z+q.v*t+l*(p[1]+(n[1]-p[1])*t/q.l)]}
  function slab(t,tt,d,y,col,tex){
   const a=v(t,-d,y),b=v(t,d,y),c=v(tt,d,y),f=v(tt,-d,y);
   face(a,b,c,f,col,tex,1,d/2.9,(tt-t)/5.8)
  }
  const count=Math.ceil(q.l/44);
  const datum=(w.k==='primary'?.005:w.k==='secondary'?.002:w.k.endsWith('_link')?-.001:-.002)+(Math.abs(w.id)%103)*.000016
  for(let k=0;k<count;k++){
   const t=q.l*k/count,e=q.l*(k+1)/count,[x,,z]=v((t+e)/2,0,0);
   zone(x,z);slab(t,e,m+plaza,-.048,WHITE,mats.pave);if(w.l>0&&!w.k.endsWith('_link')&&w.w>=2.5&&w.n){
    // One UV repeat per lane, including the wider outside lane. Carry v past each vertex.
    for(let l=0;l<w.l;l++){
     const u=laneBoundary(w,l),o=laneBoundary(w,l+1),va=(q.at+t)/15.5,vb=(q.at+e)/15.5
     patch([...v(t,u,datum),0,va],[...v(t,o,datum),1,va],[...v(e,o,datum),1,vb],[...v(e,u,datum),0,vb],mats.tread)
    }
   }else slab(t,e,m,datum,WHITE,mats.road)
  }
 }
 for(const t of [0,ss.lengthM]){
  const [x,z]=along(ss,t);zone(x,z);
  const sides=m>5?12:8;
  for(let j=0;j<sides;j++){
   let a=T*j/sides,b=T*(j+1)/sides;
   face([x,-.005,z],[x+C(a)*m,-.005,z+S(a)*m],[x+C(b)*m,-.005,z+S(b)*m],null,0x666b74,GROUND)
  }
 }
 if(w.k==='service'||w.k.endsWith('_link'))return;
 const bar=(d,off,len,width,color,y=.019,tex=GROUND)=>{
  const [x,z,a]=along(ss,d,off);
  for(const q of nearby.get(key(x,z))||empty){
   if(q.way===w||q.way.n===w.n&&w.n&&Math.abs(C(a-q.a))>.95)continue;
   if(d2(q,x,z)<(q.way.w+.25)**2)return
  }
  if(inCorner(x,z,0))return
  // Paint in the same mitred cross-section as the pavement. Split each
  // interval at the actual knots to prevent floating dashes on curves.
  zone(x,z,285)
  let t=Math.max(0,d-len/2),end=Math.min(ss.lengthM,d+len/2)
  for(let j=getSeg(ss,t).index;j<ss.length&&t<end-1e-5;j++){
   const q=ss[j],e=Math.min(end,q.at+q.l)
   if(e<=t)continue
   const p=section(q,ss[j-1]),n=section(q,ss[j+1])
   function at(s,u){
    const v=(s-q.at)/q.l
    return [q.x+q.u*(s-q.at)+u*(p[0]+(n[0]-p[0])*v),y,q.z+q.v*(s-q.at)+u*(p[1]+(n[1]-p[1])*v)]
   }
   face(at(t,off-width/2),at(t,off+width/2),at(e,off+width/2),at(e,off-width/2),color,tex)
   t=e
  }
 }
 for(let q of ss){
  const count=Math.ceil(q.l/5);
  for(let j=0;j<count;j++){
   const step=q.l/count,d=q.at+(j+.5)*step,[x,z]=along(ss,d);
   if(junction(x,z,.9))continue;
   for(let s of [-1,1])bar(d,s*(m-.22),step+.015,major?.17:.116,w.o&&(s==-1||techBelt(w.n,z))?0xf5b638:ink);
   if(!w.o&&w.l>=2)bar(d,0,step+.01,.158,0xf9bb31)
  }
 }
 if(w.l>1&&w.o)for(let d=3;d+2<ss.lengthM;d+=9.3){
  const [x,z]=along(ss,d);
  if(junction(x,z,3.7)||signals.some(([u,v])=>(x-u)**2+(z-v)**2<48))continue;
  for(let i=1;i<w.l;i++)bar(d,laneBoundary(w,i),4.25,.165,ink)
 }
 if(!w.o&&w.l>2)for(let d=3;d+2<ss.lengthM;d+=9.3){
  let [x,z]=along(ss,d);if(junction(x,z,3))continue;
  for(let i=1;i<w.l;i++)if(2*i!==w.l)bar(d,laneBoundary(w,i),4.25,.15,ink)
 }
}
// Find the ribbon between paired carriageways. Never bridge an intersection or service lane.
function median(w){
 if(w.deck||!w.o||!w.n||w.k!=='primary')return
 const len=w.seg.lengthM;
 let nextTree=7;
 function strip(d){
  const [x,z,a]=along(w.seg,d),co=C(a),sn=S(a);
  let space=40;
  for(const q of nearby.get(key(x,z))||empty){
   if(q.way.n!==w.n||q.way===w||C(a-q.a)>-.94)continue;
   let dot=q.u*sn-q.v*co,sep=((x-q.x)*-q.v+(z-q.z)*q.u)/dot;
   if(sep<=w.w)continue;
   let t=(x-q.x-sep*co)*q.u+(z-q.z-sep*sn)*q.v;
   if(t>=-1.8&&t<q.l+1.8)space=Math.min(space,sep-q.way.w-w.w)
  }
  if(space<.84||space>16)return null;
  const k=w.w+space*.5,u=x-k*co,v=z-k*sn;
  if(road(u,v,-.26)||junction(u,v,6))return null;
  // At the Bell Road ramp the centre of a wide divider can be clear even
  // when its edge blocks the whole slip lane. Check across its full width.
  for(let off=1;off<space/2;off+=1)for(const side of [-1,1]){
   const l=off*side
   if(road(u+l*co,v+l*sn,-.12))return null
  }
  if(markedCrossings.some(a=>Math.abs(a.x-u)<13&&Math.hypot(a.x-u,a.z-v)<11.1))return null;
  if(approaches.some(a=>!a.hub.id&&Math.hypot(a.x-u,a.z-v)<15.5))return null;
  return {x:u,z:v,w:space*.5-.17,a}
 }
 // Draw one side per pair. The OSM geometry itself is left untouched.
 const active=w.n==='布龙路'||w.n==='吉华路'||w.n==='永香路'?S(w.seg[0].a)<0:C(w.seg[0].a)>0;
 if(!active)return;
 const n=Math.ceil(len/4);
 let prev=null;
 for(let j=0;j<=n;j++){
  const d=len*j/n,a=prev,b=strip(d);prev=b;
  if(!a||!b||Math.abs(a.w-b.w)>1.2||Math.hypot(a.x-b.x,a.z-b.z)>7)continue;
  zone(a.x,a.z,430);
  function pt(q,s,y,margin=0){return [q.x+C(q.a)*(q.w-margin)*s,y,q.z+S(q.a)*(q.w-margin)*s]}
  for(let s of [-1,1]){
   face(pt(a,s,.18),pt(b,s,.18),pt(b,s,-.064),pt(a,s,-.064),0xb1b2a8,GROUND);
   face(pt(a,s,.18),pt(b,s,.18),pt(b,s,.18,.14),pt(a,s,.18,.14),0xd6d2c7,GROUND)
  }
  let h=Math.min(a.w,b.w)>.57?.65:.32;
  for(const s of [-1,1])face(pt(a,s,h,.14),pt(b,s,h,.14),pt(b,s,.16,.14),pt(a,s,.16,.14),WHITE,mats.leaves,s>0?.89:.8,2,.77)
  face(pt(a,-1,h,.14),pt(a,1,h,.14),pt(b,1,h,.14),pt(b,-1,h,.14),WHITE,mats.leaves,1,a.w*.7,2)
  dividerDetails(w,a,b,pt,h)
  if(!techBelt(w.n,a.z)&&a.w>1.15&&d>=nextTree&&!hits(a.x,a.z,1.7)&&!junction(a.x,a.z,11)){
   tree(a.x,a.z,w.n==='布龙路',.81,0);nextTree=d+13.3
  }
  if(h>.5)obstacle([pt(a,-1,0),pt(a,1,0),pt(b,1,0),pt(b,-1,0)].map(([x,y,z])=>[x,z]),.89,0)
 }
}

function streetFurniture(){
 prepareSignals();
 for(const [x,z,id,ref,controlled] of crossingInfo){
  const q=ref?roads.find(w=>w.id===ref&&w.p.some(p=>p[0]===x&&p[1]===z))?.seg.find(k=>k.x===x&&k.z===z||k.x1===x&&k.z1===z):nearRoad(x,z);
  if(!q||d2(q,x,z)>1.01)continue;
  const {way:w,a}=q,m=q.way.w;
  const target=approaches.filter(s=>s.w===w&&Math.hypot(s.x-x,s.z-z)<15).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
  if(target)target.crossing={x,z,id,controlled};
  markedCrossings.push({x,z,id,ref,controlled,w,a});
  zone(x,z,250);local(x,0,z,a,()=>{
   for(let u=-m+.49;u<m;u+=1.02)plane(u,.029,0,.52,Math.min(m+.38,3.8),0xfafae9,GROUND)
  })
 }
 mats.leftTurn=surface(128,256,g=>{
   g.fillStyle='white';g.beginPath();g.moveTo(8,62);g.lineTo(79,0);g.lineTo(69,47);g.lineTo(116,47);g.lineTo(116,256);g.lineTo(92,256);g.lineTo(92,83);g.lineTo(68,83);g.lineTo(78,129);g.fill()
 },1);
 for(const sig of approaches){
  const {x,z,h:a,w,wide:m,stop,hub,s,c}=sig;
  local(x,0,z,a,()=>{
   zone(x,z,320);
   if(!hub.id){enhancedCrosswalk(sig)}
   if(!sig.crossing)
   for(let t=-m+.56;t<m;t+=1.04)plane(t,.031,hub.id?-1:1.27,.59,hub.id?3.67:4.36,0xf8f7e9,GROUND);
   plane(0,.032,stop,2*m-.38,.45,0xfffef4,GROUND)
  });
  if(!hub.id){
   // Find the opposite exit carriageway on this same cross section, retaining the mapped median.
   let best=55,other=null;
   for(let q of nearby.get(key(x,z))||empty){
    if(q.way.n!==w.n||C(q.a-a)>-.93)continue;
    const length=((q.x-x)*q.v-(q.z-z)*q.u)/(c*q.v-s*q.u),lx=x+c*length,lz=z+s*length;
    if(length> -m||-length>best||d2(q,lx,lz)>.04)continue;
    best=-length;other=q
   }
   if(other&&best<30){
    const m2=other.way.w,px=x-c*best,pz=z-s*best;
    sig.exit=best+m2;
    local(px,0,pz,a,()=>{
     for(let u=-m2+.53;u<m2;u+=1.04)plane(u,.029,1.27,.59,4.36,0xf8f7e9,GROUND);
     for(let j=0;j<2;j++){
      plane(0,.021,-2.4-2.85*j,2*m2,2.77,0x668691,GROUND);
      plane(0,.028,-2.4-2.85*j,1,1.74,0xf7faf3,mats.arrow,1,1,j?PI/2:-PI/2);
      for(let k=-m2+.8;k<m2;k+=2.65)plane(k,.026,-3.82-2.85*j,1.58,.106,0xdde9ef,GROUND)
     }
    })
   }
  }
  for(let j=0;j<w.l;j++)for(let n of [stop+8.2,stop+27.8]){
   if(sig.at<n+2.2)continue;
   const tx=laneCenter(w,j),[xx,zz,hh]=along(w.seg,sig.at-n,tx);
   if(road(xx,zz,.76)&&!junction(xx,zz,.2))plane(xx,.026,zz,sig.mandatoryLeft||j===0&&sig.left?1.78:1.28,5.42,0xf6f6ee,sig.mandatoryLeft||j===0&&sig.left?mats.leftTurn:mats.arrow,1,1,hh)
  }
  for(let j=1;j<w.l;j++)for(let n=stop+1;n<Math.min(sig.at-1,stop+31);n+=2){
   let [xx,zz,hh]=along(w.seg,sig.at-n,laneBoundary(w,j));
   if(!junction(xx,zz,.4))plane(xx,.025,zz,.145,2.036,0xfffcec,GROUND,1,1,hh)
  }
  signal(sig)
  for(let j of [1,-1]){
   let p=j*(m+.62),ax=(sig.crossing?.x??x)+p*c+(sig.crossing?0:1.25*s),az=(sig.crossing?.z??z)+p*s-(sig.crossing?0:1.25*c);
   if(road(ax,az,.01)||hits(ax,az,.28))continue
   zone(ax,az,176);
   local(ax,0,az,a+j*PI/2,()=>{
    pole(0,1.5,0,.071,3,0x444f56);
    box(0,2.52,0,.432,.84,.185,0x16252c,true)
   });sig.pedLamps??=[];sig.pedLamps.push([ax,az,a+j*PI/2])
  }
 }
 for(let [id,mark,sign] of [[797641303,95,0],[1050458820,46,1]]){
  const w=roads.find(t=>t.id===id),[x,z,a]=along(w.seg,w.seg.lengthM-mark);
  zone(x,z,325);local(x,0,z,a,()=>{
   pole(w.w+.68,4.45,0,.18,8.9,0x74818e);
   box(2.08,7.98,0,10.94,.21,.28,0x566674,true);
   box(.3,7.61,.19,7.4,3.72,.21,0x949a9b,true);
   wall(.3,7.61,.31,7.35,3.66,0,WHITE,boards[sign])
  });solid(x+C(a)*(w.w+.68),z+S(a)*(w.w+.68),.42,.42,9)
 }
}
function leaves(){
 for(let w of roads){
  if(w.deck||!['primary','secondary','tertiary','unclassified'].includes(w.k)||w.seg.lengthM<17)continue;
  const wide=w.k==='primary'||w.k==='secondary';
  for(const s of w.o?[1]:[1,-1]){
   for(let t=9;t<w.seg.lengthM-5;t+=wide?13.6:20){
    let [x,z,a]=along(w.seg,t,s*(w.w+(northWalk(w.n,...along(w.seg,t).slice(0,2))?3.42:wide?1.83:1.23)));
    // Leave a sightline from the eastern approach to the main entrance.
    if(w.id===1245151899&&t<26)continue;
    if(cloudClearance(x,z)||junction(x,z,7)||road(x,z,-1)||hits(x,z,1.89)||entrances.some(([u,v])=>Math.hypot(x-u,z-v)<7))continue;
    zone(x,z,260);plane(x,-.017,z,1.75,2.12,0xb5c18a,mats.lawn,1,1,a);
    let palm=wide&&w.n!=='吉华路'&&r()<.32;
    const tech=techBelt(w.n,z),bay=w.n==='居里夫人大道'
    tree(x,z,palm&&!tech&&!bay,(tech?1.31:bay?1.12:wide?1.02:.83)+r()*.29,r()<(tech||bay?.02:.073)?3:Math.floor(r()*3))
   }
   if(wide)for(let t=27;t<w.seg.lengthM-4;t+=44){
    let [x,z,a]=along(w.seg,t,s*(w.w+.73));
    if(!road(x,z,-.38)&&!hits(x,z,.8)&&!junction(x,z,6))streetlamp(x,z,a+(s>0?0:PI))
   }
  }
 }
}
// Trees at mapped parks, wooded areas and the two business parks. Exact plant locations are illustrative.
function landscaping(){
 const woods=land.filter(l=>['wood','park','grass','sport_park'].includes(l.k))
 for(let l of [...woods,...districts]){
  let xs=l.p.map(p=>p[0]),zs=l.p.map(p=>p[1]),x0=Math.min(...xs),z0=Math.min(...zs),x1=Math.max(...xs),z1=Math.max(...zs)
  let delta=l.k==='wood'?18:l.huawei!==undefined?13:14
  for(let x=x0;x<x1;x+=delta)for(let z=z0;z<z1;z+=delta){
   let a=x+r()*delta,b=z+r()*delta
   if(cloudClearance(a,b)||!pointIn(l.p,a,b)||road(a,b,-3.7)||hits(a,b,4))continue
   if(l.huawei!==undefined&&r()<.31)continue
   let high=hills(a,b)
   tree(a,b,l.huawei&&r()<.2,.82+r()*.56,Math.floor(r()*3),high-.05)
  }
 }
}
function stations(){
 entrances.forEach(([x,z],id)=>{
  const q=nearRoad(x,z);if(!q)return;
  let a=q.a-( (x-q.x)*(-q.v)+(z-q.z)*q.u>0? -PI/2:PI/2 );
  const directions=[a,q.a,q.a+PI,a+PI];
  a=directions.find(b=>{
   for(let n of [1,4,7])for(let m of [-2.7,0,2.7]){
    let u=x+S(b)*n+C(b)*m,v=z-C(b)*n+S(b)*m;
    if(road(u,v,-.16)||hits(u,v,.1))return false
   }
   return true
  })
  if(a!==undefined)metro(x,z,a,id);
  else {
   if(!road(x,z,.2))solid(x,z,.21,.21,3.6);zone(x,z,215);local(x,0,z,q.a,()=>{pole(0,1.75,0,.09,3.5,0x5a6973);box(0,3.42,0,3.47,.88,.2,0x00755e);wall(0,3.42,.11,3.45,.864,0,WHITE,mats.metro[id])})
  }
 })
}
function walkways(){
 const degrees=new Map(),all=bridges.map(w=>segments(w.p));
 for(let ss of all)for(let q of ss)for(let p of [[q.x,q.z],[q.x1,q.z1]]){
  const k=p.join();degrees.set(k,(degrees.get(k)||0)+1)
 }
 for(let ss of all)for(let q of ss){
  const h0=degrees.get([q.x,q.z].join())===1?0:6.5,h1=degrees.get([q.x1,q.z1].join())===1?0:6.5;
  q.y0=h0;q.y1=h1;link(decks,q,3);
  const pt=(s,d,h)=>[q.x+q.u*s-q.v*d,h,q.z+q.v*s+q.u*d];
  zone(q.x,q.z,455);
  face(pt(0,-1.78,h0),pt(0,1.78,h0),pt(q.l,1.78,h1),pt(q.l,-1.78,h1),0xd9d7cc);
  face(pt(0,-1.78,h0-.42),pt(0,1.78,h0-.42),pt(q.l,1.78,h1-.42),pt(q.l,-1.78,h1-.42),0x58656c);
  for(let d of [-1.78,1.78]){
   for(let [start,end,c] of [[-.47,.08,0x658791],[.23,.31,0xabc0c6],[1.04,1.14,0xe4e7df]]){
    face(pt(0,d,h0+start),pt(0,d,h0+end),pt(q.l,d,h1+end),pt(q.l,d,h1+start),c)
   }
   for(let s=.5;s<q.l;s+=1.4){let [x,,z]=pt(s,d,0);box(x,h0+(h1-h0)*s/q.l+.54,z,.08,1.08,.08,0xb4c7c6)}
  }
  if(h0&&!road(q.x,q.z,-.76)&&!hits(q.x,q.z,.9)){pole(q.x,3.14,q.z,.61,6.31,0xb3b5ad,8,1.36);solid(q.x,q.z,1.23,1.23)}
  shadow((q.x+q.x1)/2+2,(q.z+q.z1)/2-1.4,4,q.l,.71,q.a)
 }
}
export function footLevel(x,z,last){
 const cloud=cloudLevel(x,z,last);if(cloud!==undefined)return cloud
 let best=null,err=1e3;
 for(let q of decks.get(key(x,z))||empty){
  let d=d2(q,x,z);if(d>2.6)continue;
  let y=q.y0+(q.y1-q.y0)*project(q,x,z)/q.l;
  if(Math.abs(y-last)<.51&&d<err){best=y;err=d}
 }
 if(best!==null)return best;
 if(wet(x,z,.25)&&!road(x,z,0))return null;
 const h=deckAt(x,z,last,null);if(h!==0)return h;
 if(road(x,z,0))return Math.abs(last)>.97?null:0;
 let level=hills(x,z);if(level<.1&&last>.52)return null;
 return pavingAt(x,z)??(level-.043)
}
// Completion markers for the actual construction passes. Geometry order is unchanged.
export function* buildDistrict(){
 prepareNetwork();pavementKit();prepareFrontages()
 base();finalize();yield [19,'正在构建街区']
 let n=0
 for(const b of buildings){
  featureGroup('building',b,mass)
  if(++n%3300===0){
   finalize()
   yield [19+Math.floor(n/buildings.length*23),'正在构建街区 · '+n.toLocaleString('zh-CN')+' / '+buildings.length.toLocaleString('zh-CN')]
  }
 }
 finalize();yield [42,'正在铺设道路与桥隧']
 for(let w of roads)featureGroup('street',w,carriageway)
 drawCorners();finalize();yield [50,'正在布置路口与地铁站']
 stations();walkways();plaza();streetFurniture();channelize({road,hits,solid});urbanLinks();finalize()
 yield [56,'正在搭建站台和商铺']
 makeStreetscape(solid,nearRoad);walkwayKit({road,hits,solid});finalize()
 yield [60,'正在连接天安云谷云平台']
 cloudPlaza({solid,road,hits});finalize()
 yield [62,'正在种植行道树']
 promenades({road,hits,junction,section,crossings:markedCrossings});finalize()
 yield [67,'正在铺设慢行道与绿带']
 for(let w of roads)median(w)
 leaves();finalize();landscaping();finalize()
 yield [72,'正在布置沿街公园']
 greenways({hits,solid,road,tree,wet,junction});finalize()
 makeRetail({road,hits,footLevel,solid});landDistrict({road,hits,footLevel});finalize()
 yield [75,'正在安装沿路护栏']
 markEnds({road,hits,wet},roads);surround(inside)
}
export function makeCity(){for(const stage of buildDistrict()){} }
