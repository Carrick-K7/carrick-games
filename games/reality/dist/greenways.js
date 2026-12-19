import {roads,entrances,buildings} from './geodata.js'
import {along} from './geometry.js'
import {zone,local,face,box,shadow,pole,plane,wall,WHITE,PI,T,S,C} from './geo.js'
import {rect,txt,label,mats} from './paint.js'
import {reserved} from './network.js'
import {surface,GROUND,LIT} from './render.js'
import {northWalk,greenFence} from './public-realm.js'
const {min,max,hypot,abs,ceil}=Math
let seed=5831
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const zh=(str,en,sz=4)=>label(str,'#334943','#f6f1d8',sz,en,2)
// Rows behind a separate cycleway, with driveways left open. Use the actual
// parcel edge as a limit where the road approaches a building or a side street.
export function greenways({hits,solid,road,tree,wet,junction}){
 const mesh=surface(256,128,g=>{
  for(let i=0;i<256;i+=14){
   rect(g,'#303c3a',i,0,4,128);rect(g,'#83918b',i+1,1,1,126)
  }
  for(let y of [6,18,109])rect(g,'#344140',0,y,256,4)
  rect(g,'#858582',0,114,256,14);rect(g,'#ceccc1',0,114,256,3)
 })
 const privateLine=new Set(['坂雪岗大道','吉华路','贝尔路','五和大道','稼先路','雪岗北路','冲之大道','居里夫人大道','布龙路','环城南路','环城东路','坂澜大道','雅园路','永香路'])
 const artGround=(x,z)=>x< -461&&x> -848&&z> -1552&&z< -1365
 const clear=(x,z,r)=>!artGround(x,z)&&!road(x,z,-r)&&!hits(x,z,r)&&!wet(x,z,r)&&!reserved(x,z)&&!junction(x,z,4)&&!entrances.some(([u,v])=>abs(x-u)<13&&hypot(x-u,z-v)<10)
 for(let w of roads){
  if(w.deck||!privateLine.has(w.n)||w.k.endsWith('_link'))continue
  const L=w.seg.lengthM
  for(let s of w.o?[1]:[-1,1]){
   const dx=8.4,step=L/ceil(L/dx)
   for(let j=0;j<L-.9;j+=step){
    const d=j+step*.5,[X,Z,H]=along(w.seg,d),newStreet=northWalk(w.n,X,Z)
    const bx=w.n==='坂雪岗大道',biotech=bx&&Z< -1630&&Z> -3100&&s*C(H)<0
    const residence=bx&&Z>175&&Z<460&&s*C(H)<0||bx&&Z< -1590&&Z> -2365&&s*C(H)>0
    const front=biotech||residence||bx&&Z> -1360&&Z< -1140
    const setback=newStreet?8.6:6.04
    const v=(t,o,y)=>{const [x,z]=along(w.seg,t,(w.w+setback+o)*s);return [x,y,z]}
    let [x,,z]=v(d,1,0)
    if(!clear(x,z,2.1)||d<4||L-d<4)continue
    let a=v(j,0,0),b=v(j+step,0,0)
    const len=hypot(a[0]-b[0],a[2]-b[2])
    if(len>step*1.2||!clear(a[0],a[2],.67)||!clear(b[0],b[2],.67))continue
    zone(x,z,270)
    if(front&&!(z>378&&z<414)&&!(z> -2430&&z< -2364)&&abs(z%138)>11){
     greenFence(v(j,1.09),v(j+step,1.09),len,.24,mesh,biotech?2.12:1.64)
     local(a[0],0,a[2],H,()=>{
      box(s*1.09,1.02,0,.33,2.14,.44,biotech?0x697570:0x938677)
      box(s*1.09,2.12,0,.42,.14,.53,0xd3caba,true)
     })
    }
    const screen=front||w.n==='居里夫人大道'||random()>.26
    if(screen){
     greenFence(a,b,len,.06,(j/step)%6<2?mats.bloom:mats.hedge,.93,.99)
     greenFence(v(j,.91),v(j+step,.91),len,.04,mats.hedge,.93,.89)
     face(v(j,0,.56),v(j,.93,.56),v(j+step,.93,.56),v(j+step,0,.56),0xbbc7ac,mats.leaves,.97,.85,len/2)
     greenFence(v(j,-.07),v(j+step,-.07),len,-.06,mats.kerb,.22,.82)
    }
    if(front||random()>.46){
     const [xx,,zz]=v(d,2.15+random()*4.9,0)
     if(clear(xx,zz,3.1)){
      const bloom=random()<.105&&bx&&Z< -1950
      tree(xx,zz,false,(biotech?1.4:.96)+random()*.59,bloom?3:Math.floor(random()*3))
      if(biotech){
       const [x2,,z2]=v(d,18+random()*6,0)
       if(clear(x2,z2,4.4))tree(x2,z2,false,1.56+random()*.4,1)
      }
     }
    }
   }
  }
 }
 // Flower beds, shade and seating on the art centre forecourt.
 const park=zh('山花烂漫公园','SHANHUALANMAN PARK',8)
 const things=[[-483,-1437],[-493,-1437],[-506,-1440],[-514,-1440],[-525,-1440],[-483,-1504],[-495,-1504],[-507,-1504],[-518,-1504],[-530,-1504],[-500,-1457],[-500,-1489],[-516,-1457],[-516,-1489]]
 for(let [x,z] of things){
  if(road(x,z,-3)||hits(x,z,2.18))continue
  zone(x,z,315)
  local(x,0,z,0,()=>{
   box(0,.185,0,5.34,.47,3.91,0x9f9991)
   box(0,.43,0,5.58,.14,4.19,0xded8c9)
   plane(0,.509,0,5.12,3.78,WHITE,mats.leaves,2,1.7)
   for(let i of [-1,1]){
    wall(0,.79,i*1.62,5.09,.79,0,WHITE,mats.bloom,1,1.7,1)
    box(0,.491,i*2.154,4.28,.105,.37,0x9f6749,true)
   }
  })
  solid(x,z,5.58,4.26,.53)
  tree(x,z,false,.93+random()*.54,random()<.23?3:0)
 }
 for(let [x,z,a,sign,w] of [[28,398,-1.73,mats.xujing,13],[-475,-2361,-1.4,mats.hw,11],[-475,-1268,-1.88,park,13],[-402,-1981,1.54,mats.vcity,10],[-274,-3471,.02,mats.wallSign,14]]){
  if(road(x,z,-2)||hits(x,z,1.3))continue
  zone(x,z,275)
  local(x,0,z,a,()=>{
   box(0,1.18,0,w+2.58,2.38,1.06,0x918573)
   box(0,2.42,0,w+2.89,.14,1.36,0xd1cbba,true)
   wall(0,1.32,.558,w,1.73,0,WHITE,sign)
   for(let j of [-1,1]){box(j*(w/2+1.25),1.47,0,.82,2.94,1.42,0x787b77);box(j*(w/2+1.25),3.01,0,.97,.14,1.57,0xe1dccb)}
   wall(0,.32,1.22,w+3.62,.84,0,WHITE,mats.bloom,1,4)
   plane(0,.429,.93,w+2.98,.9,WHITE,mats.leaves,4,1)
  })
  solid(x,z,w+2.58,1.1,2.52,a);shadow(x,z,w+2.9,2.1,.68,a)
 }
 // The park axis and paths are stylised. They do not create extra road links.
 const curve=[]
 for(let i=0;i<=52;i++){
  const t=i/52,ang=t*T,x=-638+C(ang)*113,z=-1266+S(ang)*61
  curve.push([x,z])
  if(i%3===0){let px=x+C(ang)*8,pz=z+S(ang)*8;if(clear(px,pz,2.5))tree(px,pz,false,1.16+random()*.47,i%6===0?3:1)}
 }
 for(let j=1;j<curve.length;j++){
  let [x,z]=curve[j-1],[u,v]=curve[j],a=Math.atan2(v-z,u-x),d=hypot(u-x,v-z)
  zone(x,z,380)
  plane((x+u)/2,-.012,(z+v)/2,d+.66,4.81,0xb69981,mats.terrace,d/4.2,1,a)
  greenFence([x-S(a)*2.6,0,z+C(a)*2.6],[u-S(a)*2.6,0,v+C(a)*2.6],d,0,mats.bloom,1.33)
 }
}

