import {threshold,splitEntry,foyer3B} from './cloud-foyer.js'
import {gallery,galleryFloor,galleryPlan} from './gallery.js'
import {decks,stairs,onDeck,terraceMesh,pavilion,auditoriumFloor,officeDetails,terraceIcons,districtGround} from './cloud-district.js'
import {retail,bespoke} from './retail.js'
import {bakeryCut,openFacade,registerSoffit} from './cloud-bakehouse.js'
// 天安云谷 · the mapped plinths stay in the street coordinate system (metres).
// The annexes, floor setbacks and landscape are interpretive. Keep source heights intact.
import {zone,local,plane,patch,wall,box,face,pole,WHITE,shadow,buildingShade,PI,S,C,T,clamp,screened} from './geo.js'
import {materials,surface,LIT,GROUND} from './render.js'
import {mats,trees,txt,rect,label} from './paint.js'
import {addPaving} from './paving.js'

const {abs,round,ceil,hypot,min,max}=Math
export const cloudBuildings=new Map([
 // Map footprint, lobby, crown height, floors, offset from centre and office footprint.
 [717429911,'1栋A座',99,22,3,0,41,38],
 [717429910,'1栋B座',106,24,-2,-1,40,37],
 [705403730,'2栋',91,20,0,0,38,38],
 [717440130,'3栋A座',87,19,0,0,48,27],
 [717440131,'3栋B座',100,22,1,0,38,34],
 [717440133,'3栋C座',94,21,0,0,37,32],
 [717440132,'3栋D座',104,23,0,0,36,35],
 [717440128,'4栋',180,40,50,-.6,47,50],
 [717429913,'6栋',150,34,2,1,46,44],
 [717429912,'11栋',150,34,-1,0,46,46],
 [717440129,'5栋',59,13,0,0,48,42],
 [717429916,'8栋',126,37,0,0,50,17],
 [1560810227,'7栋 · 云亭',11.75,2],
 [-447733,'云平台',15,3],[-447734,'云平台北翼',15,3]
].map(([id,name,h,f,dx,dz,w,d],index)=>[id,{name,h,f,dx,dz,w,d,index,reference:index>=7&&index<=9}]))
export const heightReference='https://www.shenzhenxiezilou.com/dashajianjie/post/760.html'
export const parkReference='https://www.zhubo.com/work/office-and-industrial-park/119.html'
export const deckY=7.56
const graphite=0x2b424e,steel=0xb5c6cb,silver=0xdce3e2,ivory=0xf0efea
const yungu={},numbers=new Map()
function curtain(style,night){
 const colors=[['#b8dfef','#619ec5','#40749a','#244566'],['#bbe5ea','#78b1bd','#467485','#234953'],['#bad4ef','#6584a9','#3a5a74','#1b374e']][style]
 let n=277+style*31
 const rand=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
 return surface(512,1024,(g,w,h)=>{
  const sky=g.createLinearGradient(0,0,0,h)
  colors.forEach((c,i)=>sky.addColorStop(i/3,c))
  rect(g,night?'#0d1f36':sky,0,0,w,h)
  // Neighbouring facades, broken into slightly skewed reflections by the glazing.
  for(let j=0;j<32;j++){
   const u=j*16,phase=j+style*3
   const skyline=488+round(5*S(phase*.31))*46+(phase%8)*7+rand()*13
   if(!night){
    rect(g,j%2?'#1035505c':'#16395151',u,skyline,16,h-skyline)
    for(let t=skyline;t<h;t+=28)rect(g,'#9db1bf60',u,t,16,3)
    rect(g,rand()<.42?'#d2f5ff19':'#162c3a0c',u,0,16,h)
   }
   for(let k=0;k<32;k++){
    const v=k*32,r=rand()
    if(night&&r<.24){
     const c=rand()
     rect(g,c<.3?'#77a9bf':c<.75?'#d2b48d':'#ffebba',u+1,v+2,15,24)
     rect(g,c<.3?'#baecff':'#fff1bd',u+1,v+3,15,3)
     rect(g,'#242c425d',u+1,v+19,rand()*11,7)
    }else if(!night){
     rect(g,r<.5?'#10344d18':'#d9f2ff14',u+1,v,15,29)
     if(r<.21)rect(g,'#dce5df57',u+1,v+2,15,rand()*20+3)
     if(r>.91)rect(g,'#2941596b',u+2,v+13,12,13)
    }
   }
   rect(g,night?'#081824':'#1c3a4da5',u,0,1.3,h)
   rect(g,night?'#243c57':'#ddedf38a',u+1,0,j%4? .64:1.65,h)
  }
  for(let k=0;k<32;k++){
   const v=k*32
   rect(g,night?'#0c2034':'#203e52b0',0,v+26,w,6)
   rect(g,night?'#34465c':style===1?'#bbd1d7':'#c0d2d9a0',0,v+30,w,style===1?2.8:1.32)
   rect(g,night?'#152538':'#2543569f',0,v+17,w,.9)
  }
 },night?2:8)
}
function paintPark(){
 if(yungu.glass)return
 yungu.glass=[0,1,2].map(style=>{
  const id=curtain(style,false)
  materials[id].night=curtain(style,true)
  return id
 })
 yungu.name=surface(1024,256,(g,w,h)=>{
  g.shadowBlur=4;g.shadowColor='#173446';g.shadowOffsetY=5
  txt(g,'天 安 云 谷',w/2,100,181,'#ffffff',999,900)
  txt(g,'T I A N   A N    C L O U D    P A R K',w/2,219,39,'#f7fdff',955)
 },2)
 yungu.door=surface(512,256,(g,w,h)=>{
  const glass=g.createLinearGradient(0,0,0,h)
  glass.addColorStop(0,'#102832');glass.addColorStop(.62,'#5c7982');glass.addColorStop(1,'#243d43')
  rect(g,glass,0,0,w,h)
  for(let j=0;j<16;j++){
   const x=32*j
   rect(g,'#fce1a655',x,46,16,127)
   rect(g,'#f8e3c6',x+1,34,21,2)
   rect(g,'#080f1d7a',x+6,115,23,56)
  }
  rect(g,'#eae8c8aa',32,135,448,10)
  for(let j=0;j<=8;j++){
   const x=64*j
   rect(g,'#14252d',x-2,0,5,256);rect(g,'#a8babe',x,0,1,256)
   if(j===4||j===2||j===6)for(let a of [-1,1])rect(g,'#f2ebd6',x+6*a,117,3,66)
  }
  rect(g,'#192f3b',0,58,w,6);rect(g,'#142933',0,246,w,10)
 },8)
 yungu.glassRail=surface(2,2,g=>rect(g,'#8ac1d633',0,0,2,2),4,1)
 yungu.glow=surface(1,1,g=>rect(g,'#fff1cc',0,0,1,1),2)
 yungu.floor=surface(512,512,(g,w,h)=>{
  rect(g,'#969b9d',0,0,w,h)
  for(let j=0;j<12;j++)for(let i=0;i<6;i++){
   const b=186+round(5*S(i*9+j*14))
   rect(g,'rgb('+[b+6,b+5,b+2].join(',')+')',i*w/6,j*h/12,w/6-1.2,h/12-1.1)
  }
 })

}
function badge(t){
 if(!numbers.has(t.name))numbers.set(t.name,label(t.name,'#253d4b','#f7f5ed',2,'TIAN AN CLOUD PARK',2))
 return numbers.get(t.name)
}
function deckPlant(x,y,z,w,d){
 box(x,y+.24,z,w,.48,d,0xb8b6aa)
 box(x,y+.45,z,w+.13,.12,d+.13,0xebe8de)
 box(x,y+.64,z,w-.18,.31,d-.18,0x4f772e)
 plane(x,y+.81,z,w-.17,d-.17,WHITE,mats.leaves,w/2,d/2)
 for(let k of [-1,1]){
  wall(x,y+.68,z+k*(d-.17)/2,w-.16,.4,0,WHITE,mats.leaves,1,w/1.8)
  wall(x+k*(w-.17)/2,y+.68,z,d-.16,.4,PI/2,WHITE,mats.leaves,.89,d/1.8)
 }
}
function smallTree(x,y,z,height,style=0){
 const h=height,w=h*1.05
 pole(x,y+h*.19,z,h*.022,h*.38,0x615040,6,.68)
 for(let j=0;j<3;j++)wall(x,y+h*.5,z,w,h,j*PI/3+S(x),WHITE,trees[style],1-j*.055)
}
function plantRoof(x,z,h,w,d,index){
 zone(x,z,680)
 box(x,h-.48,z,w,.96,d,0x96a9b1)
 box(x,h+.15,z,w*.48,.35,d*.42,graphite)
 for(let side of [-1,1]){
  box(x+side*w*.465,h+.22,z,.26,.58,d*.94,silver)
  box(x,h+.22,z+side*d*.465,w*.94,.58,.26,silver)
 }
 for(let j=-1;j<=1;j++){
  box(x+j*3.8,h+.48,z,3.16,.86,6.4,0xc1c8c9)
  for(let s of [-1,1]){
   pole(x+j*3.8,h+.92,z+s*1.48,1.26,.17,graphite,8,1)
   plane(x+j*3.8,h+1.01,z+s*1.48,1.66,1.66,0x485964)
  }
 }
 if(d>25&&[2,4,7,8].includes(index)){
  for(let s of [-1,1]){
   const side=index===8?1:-1
   const left=(s*w*.235)
   for(let j=-3;j<=3;j++){
    const dz=j*1.08+side*d*.253
    box(x+left,h+.64,z+dz,w*.334,.11,1,0x314e65)
    for(let k of [-1,0,1])plane(x+left+k*w*.11,h+.704,z+dz,.057,.99,0x8198a6)
   }
   for(let u of [-1,1])box(x+left+u*w*.156,h+.31,z+side*d*.253,.27,.56,6.9,steel)
  }
 }
 if(d>25){
  deckPlant(x,h,z+d*.335,w*.7,2.4)
  if(index%2)for(let k=-1;k<=1;k++)smallTree(x+k*6,h+.52,z+d*.335,4.18)
  pole(x+w*.32,h+2.55,z-d*.34,.136,5.1,steel)
  wall(x+w*.32,h+5.1,z-d*.34,.24,.3,0,0xff6240,LIT)
 }
}
// A chamfered envelope has two (or three) sections and a recessed transfer floor.
// Texture coordinates continue across each setback to keep the floor grid and sky aligned.
function office(t,x,z,base){
 const {w,d,h,index,f}=t,kind=index===11?2:index%3
 const high=t.reference,n=f-round(base/4.55)
 const step=(h-base)/n,bays=high?[0,round(n*.36),round(n*.73),n]:n>=9?[0,round(n*.57),n]:[0,n]
 const corners=(cx,cz,r,s,k)=>[[-r+k,s],[r-k,s],[r,s-k],[r,-s+k],[r-k,-s],[-r+k,-s],[-r,-s+k],[-r,s-k]].map(([i,j])=>[cx+i,cz+j])
 buildingShade(corners(x,z,w/2,d/2,2.6),h)
 for(let q=0;q<bays.length-1;q++){
  const top=q===bays.length-2,l=bays[q],u=bays[q+1],y0=base+l*step,y1=base+u*step
  const a=w-q*(kind===1?1.4:3.4),b=d-q*(kind===2?1:2.56)
  const cx=x+q*(index%2?-.63:.65),cz=z+(kind-1)*q*.44
  const ring=corners(cx,cz,a/2,b/2,min(b*.14,high?3.85:2.53))
  zone(x,z,850)
  for(let j=0;j<8;j++){
   const [px,pz]=ring[j],[rx,rz]=ring[(j+1)%8],len=hypot(px-rx,pz-rz),az=Math.atan2(rz-pz,rx-px)
   const cols=max(1,round(len/1.63)),shade=.858+.139*C(az)+.12*S(az)
   const s=cols/32,v0=(n-u)/32,v1=(n-l)/32
   patch([px,y1,pz,0,v0],[rx,y1,rz,s,v0],[rx,y0,rz,s,v1],[px,y0,pz,0,v1],yungu.glass[kind],WHITE,shade)
   face([px,y1,pz],[rx,y1,rz],[cx,y1,cz],null,steel)
   local((px+rx)/2,0,(pz+rz)/2,az,()=>{
    const ht=y1-y0
    box(0,y1-.18,.12,len+.13,.38,.45,silver,true)
    if(q){
     wall(0,y0+1.03,.024,len,2.05,0,graphite)
     box(0,y0+2.15,.12,len+.29,.23,.48,steel)
    }
    if(j%2)return
    const count=max(2,round(cols/(high?2.7:kind===1?2:3.3)))
    for(let i=0;i<=count;i++){
     const edge=i===0||i===count,accent=i===1&&high,slot=len*(i/count-.5)
     const stone=high&&i%4===1||!high&&kind!==1&&i%5===1
     box(slot,(y0+y1)/2,.157,edge?.59:stone?.81:.19,ht,edge?.72:stone?1.03:.49,stone?0xe7e3d7:kind===1&&!edge?steel:silver)
     if(stone){
      box(slot+.53,(y0+y1)/2,.316,.115,ht,.78,graphite)
      wall(slot-.298,(y0+y1)/2,.687,.082,ht-.6,0,high?0xffdfaf:0xbce2eb,LIT)
     }
     if(edge&&high)wall(slot,(y0+y1)/2,.483,.11,ht,0,0xadd7ed,LIT)
    }
    if(high&&j===2||index===6&&j===0||index===3&&j===4){
     // Solid vertical core with a slit window and contrasting aluminium edge fins.
     const u=len*.207,bw=len*.148
     box(u,(y0+y1)/2,.41,bw,ht,.72,0x718b9b)
     wall(u,(y0+y1)/2,.79,bw*.54,ht,0,WHITE,yungu.glass[2],.84,.071,ht/128)
     for(let s of [-1,1])box(u+s*bw*.5,(y0+y1)/2,.595,.392,ht,1.14,silver)
    }
    if(top&&len>20&&((index===7||index===9)&&j===0||index===0&&j===0||index===6&&j===2||index===8&&j===6)){
     const sw=min(len*.79,high?25:21)
     wall(0,y1-sw*.167,1.21,sw,sw*.25,0,WHITE,yungu.name)
    }
    if(kind===2||high)for(let b=l+4;b<u-1;b+=4)box(0,base+b*step,.115,len,.21,.33,0x9fb5be)
    if(len>23&&index!==11&&q===0&&(j===0||j===2)){
     const cut=len*.51,shift=(index%2?1:-1)*(len-cut)*.38
     box(shift,y1-2.23,.71,cut,4.29,.34,graphite,true)
     wall(shift,y1-2.15,.91,cut-.59,3.8,0,WHITE,yungu.door,.84,cut/8)
     box(shift,y1-4.47,1.66,cut+.26,.54,2.52,silver,true)
     box(shift,y1-.15,1.66,cut+.26,.34,2.52,silver,true)
     deckPlant(shift,y1-4.23,2.5,cut-.15,1)
     for(let k of [-1,1])box(shift+k*cut*.5,y1-2.23,1.71,.42,4.5,2.5,ivory)
     wall(shift,y1-4.46,2.94,cut,.071,0,0xffdfab,LIT)
    }
   })
  }
  if(!top){
   for(let side of [-1,1])deckPlant(cx,y1,cz+side*(b/2-.35),a*.72,.69)
  }else if(index!==11)plantRoof(cx,cz,h,a-1.3,b-1.3,index)
 }
}
function entrance(t,len,a,mx,mz,ht,shop,principal,opening){
 const {index}=t
 zone(mx,mz,425)
 local(mx,0,mz,a,()=>{
  const bays=max(3,round(len/5.4)),wd=len/bays

  if(opening===threshold)splitEntry(len,yungu.door)
  else wall(0,2.48,.056,len,5.08,0,WHITE,yungu.door,.9,len/9.46)
  for(let i=0;i<=bays;i++){
   const u=(i-bays*.5)*wd
   if(opening&&u+.17>opening.left&&u-.17<opening.right){
    if(opening.low>0)box(u,opening.low/2,.23,.34,opening.low,.5,silver)
    if(opening.cap){
     // Each replacement stile bears on the top return. Join individual
     // sections at the horizontal transoms without closing the joint
     // twice. The 340 x 500 profile clears the glass display below.
     let sill=opening.cap
     for(let k=1;sill<ht;k++){
      // Use the top of the 390 mm steel section as the splice datum.
      const head=min(ht,7.5+k*4.8+.195)
      box(u,(sill+head)/2,.23,.34,head-sill,.5,silver,k===1)
      sill=head
     }
    }else box(u,(ht+opening.high)/2,.23,.34,ht-opening.high,.5,silver)
   }else box(u,ht/2,.23,.34,ht,.5,silver)
   if(i&&i!==bays&&abs(u)>4.8&&i%2===0&&!shop)pole(u,2.76,1.84,.32,5.56,steel,8,1)
  }
  box(0,5.43,1.28,len+.29,.42,2.93,silver,true)
  box(0,5.28,2.77,len+.32,.26,.12,graphite,true)
  plane(0,5.21,2.18,len-.5,.095,WHITE,yungu.glow)
  if(opening===threshold)return foyer3B(mx,mz)
  if(len<17||shop||!principal)return
  const main=min(12.5,len*.45)
  wall(0,2.22,.68,main,4.47,0,WHITE,yungu.door)
  for(let s of [-1,1]){
   box(s*main*.5,2.48,.59,.44,5.04,1.22,graphite)
   if(len>28){
    const span=(len-main)/2-1.07
    const u=s*(main/2+span/2+.46)
    wall(u,4.34,.83,span,1.46,0,0x233846)
    for(let j=0;j<6;j++)wall(u,3.79+j*.202,.868,span-.16,.06,0,0x66797f)
   }
  }
  box(0,4.55,.88,main,1.31,1.2,graphite,true)
  wall(0,4.53,1.5,6.26,1.22,0,WHITE,yungu.name)
  wall(0,6.64,.64,4.1,1.92,0,WHITE,badge(t))
  if(len>=25&&ht>11&&index<13)wall(-len*.33,ht-2.7,.63,6.47,3.2,0,WHITE,badge(t))
 })
}
export function cloudBuilding(b,obstacle){
 paintPark()
 const t=cloudBuildings.get(b.id),{p,i}=b,{h,index}=t
 const xs=p.map(v=>v[0]),zs=p.map(v=>v[1]),x=(min(...xs)+max(...xs))/2,z=(min(...zs)+max(...zs))/2
 const base=t.w?index===4?20.96:index===9?16:index===7?14.5:12.45:h
 zone(x,z,850)
 if(index===12)return pavilion(t,obstacle,yungu)
 obstacle(p,base,b.id);buildingShade(p,base)
 const pts=p.map(([x,z])=>[x,base,z])
 for(let j=0;j<i.length;j+=3)face(pts[i[j]],pts[i[j+1]],pts[i[j+2]],null,0xb7b9b4)
 for(let j=0;j<p.length;j++){
  const [x,z]=p[j],[u,v]=p[(j+1)%p.length],len=hypot(u-x,v-z),a=Math.atan2(v-z,u-x)
  if(len<.01)continue
  const mx=(x+u)/2,mz=(z+v)/2
  zone(mx,mz,850)
  const opening=b.id===717440131&&j===1?threshold:bakeryCut(b.id,j,mx,mz,a,retail)
  const light=.86+.14*C(a)+.09*S(a)
  const pane=()=>wall(mx,base*.5-.1,mz,len,base+.2,a,WHITE,yungu.glass[2],light,len/47,base/132)
  if(opening===threshold)local(mx,0,mz,a,()=>openFacade(opening,len,base,light,yungu.glass[2]))
  else if(opening)screened(opening.hidden,()=>local(mx,0,mz,a,()=>openFacade(opening,len,base,light,yungu.glass[2])),pane)
  else pane()
  local(mx,0,mz,a,()=>{
   box(0,base-.38,.15,len+.24,.77,.54,silver,true)
   for(let y=7.5;y<base-2;y+=4.8)box(0,y,.18,len+.1,.39,.56,steel)
   if(len>9)deckPlant(0,base,-1.58,len*.89,1.29)
  })
  if(len>10)entrance(t,len,a,mx,mz,base,bespoke(b.id,j),j===[1,2,1,0,1,3,3,0,0,0,3,3,0,0,0][index],opening)
  if(len>13&&index===1&&mz<-3526){
   zone(mx,mz,450)
   local(mx,0,mz,a,()=>{
    const shift=index===1?-3:0
    if(index!==13)wall(shift,deckY+1.984,.72,11,3.98,0,WHITE,yungu.door)
    box(shift,deckY+4.05,1.64,12.4,.23,3.67,graphite,true)
    if(index!==13)wall(shift,deckY+3.39,.86,6.6,1.02,0,WHITE,badge(t))
    if(index!==13)for(let s of [-1,1])box(shift+s*5.52,deckY+2,.73,.22,4,.44,graphite)
   })
  }
 }
 if(t.w){
  const cx=x+t.dx,cz=z+t.dz
  const top=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>[cx+i*t.w/2,cz+j*t.d/2])
  obstacle(top,h,b.id);office(t,cx,cz,base);officeDetails(t,cx,cz,base,yungu)
 }
 if(index===7){
   zone(x,z,680)
   const cx=-117,cz=-3709
   // Rooftop sports terrace above the long western arm of the fourth building.
   plane(cx,base+.04,cz,24,11.5,0x4a9c8e)
   plane(cx,base+.054,cz,21.8,9.7,0x4286a1)
   for(let s of [-1,1]){
    for(let k of [5.99,10.9])plane(cx+k*s,base+.067,cz,.12,9.72,WHITE)
    for(let k of [3.62,4.83])plane(cx,base+.068,cz+s*k,21.8,.13,WHITE)
   }
   wall(cx,base+.54,cz,10,1.04,PI/2,0x283f47)
   box(cx,base+1.07,cz,.17,.07,10,ivory)
 }
}


// The exterior stairs change walking layers. They share their exact tread
// coordinates with the mesh. A vehicle or a person at street level stays below the deck.
const west=-252,east=-121,north=-3574,south=-3535

const flight=Array.from({length:42},(_,i)=>[i*.399+Math.floor(i/14)*1.48,deckY-i*.18])
const run=flight.at(-1)[0]+.399
const beds=[],margin=.36
const inRect=(x,z,x1,z1,x2,z2)=>x>=x1&&x<=x2&&z>=z1&&z<=z2
export function inPark(x,z){
 return inRect(x,z,-510,-3825,-20,-3462)
}
export function onCloudWalk(x,z,y){
 return y>2.49&&inPark(x,z)
}
export function cloudLevel(x,z,last=0){
 if(!inPark(x,z))return
 if(last>=7){const floor=galleryFloor(x,z,last);if(floor!==undefined)return floor}
 const show=auditoriumFloor(x,z,last);if(show!==undefined)return show
 for(const [edge,cz,dir] of stairs){
  const dist=(x-edge)*dir
  if(dist<-.48||dist>run)continue
  if(abs(z-cz)>3.84-margin)continue
  let j=flight.length-1
  while(j>0&&flight[j][0]>dist)j--
  const level=flight[j][1]
  if(last<.51&&dist<0)return
  return abs(level-last)<.42?level:null
 }
 if(last<.51)return
 if(abs(last-deckY)>.41)return null
 if(!onDeck(x,z))return null
 for(const q of retail)if(q.y===deckY&&q.slug.startsWith('cloud-')){
  const u=(x-q.x)*C(q.a)+(z-q.z)*S(q.a),v=(z-q.z)*C(q.a)-(x-q.x)*S(q.a)
  if(abs(u)<q.w/2+margin&&v<margin+.09&&v>-q.depth-.7)return null
 }
 for(let [cx,cz,w,d] of beds)if(abs(x-cx)<w*.5+margin&&abs(z-cz)<d*.5+margin)return null
 return deckY
}
// Sloped steel, lighting strips and handrails. Local X is the flight direction.
function beam(x,y,u,v,z,w,d,color){
 const a=Math.atan2(v-y,u-x),dx=-S(a)*w*.5,dy=C(a)*w*.5
 const p=(s,t)=>[x+dx*s,y+dy*s,z+d*.5*t],q=(s,t)=>[u+dx*s,v+dy*s,z+d*.5*t]
 for(let k of [-1,1]){
  face(p(1,k),q(1,k),q(-1,k),p(-1,k),color,0,.9)
  face(p(k,1),q(k,1),q(k,-1),p(k,-1),color,0,k>0?1:.61)
 }
}
function stair(edge,z,dir,solid){
 zone(edge,z,490)
 local(edge,0,z,dir<0?PI:0,()=>{
  for(let i=0;i<flight.length;i++){
   const [u,level]=flight[i],end=flight[i+1]?.[0]??run,w=end-u
   box(u+w*.5,level/2-.08,0,w+.002,level+.16,7.82,0xa6b2b8)
   plane(u+w*.5,level+.01,0,w,7.68,0xd0d0c9)
   plane(end-.05,level+.018,0,.067,7.63,i%14===13?0xf8c961:0x798a8e)
   solid(edge+dir*(u+w*.5),z,w,7.73,level-.016)
   wall(end+.002,level-.042,0,7.6,.039,PI/2,0xced7d7)
   if(i%3===0||i===41)for(let k of [-1,1])pole(u,level+.51,k*3.82,.058,1.07,graphite,5,1)
  }
  for(let s of [-1,1]){
   for(let j=0;j<3;j++){
    const [u,h]=flight[14*j],v=u+14*.399,end=flight[14*j+14]?.[0]??v
    const z=s*3.82
    for(let dy of [.26,1.02]){
     beam(u,h+dy,v,h+dy-2.52,z,.094,.092,silver)
     if(end>v)beam(v,h+dy-2.52,end,h+dy-2.52,z,.094,.092,silver)
    }
    beam(u,h+.06,v,h-2.46,z,.33,.19,ivory)
    if(end>v)beam(v,h-2.46,end,h-2.46,z,.33,.19,ivory)
   }
   solid(edge+dir*run*.5,z+s*3.85,run,.21,deckY+1.08)
  }
 })
}
function rail(x,z,u,v){
 const len=hypot(u-x,v-z),count=ceil(len/2.88)
 zone((x+u)/2,(z+v)/2,460)
 local((x+u)/2,deckY,(z+v)/2,Math.atan2(v-z,u-x),()=>{
  box(0,.11,0,len,.23,.24,silver)
  box(0,1.15,0,len,.082,.133,graphite)
  wall(0,.68,0,len,.97,0,WHITE,yungu.glassRail)
  for(let j=0;j<=count;j++)box(len*(j/count-.5),.62,0,.06,1.1,.09,steel)
 })
}
function slab(x1,z1,x2,z2){
 const x=(x1+x2)/2,z=(z1+z2)/2,w=x2-x1,d=z2-z1
 registerSoffit(zone(x,z,850),x1,z1,x2,z2,deckY-1.21)
 box(x,deckY-.61,z,w,1.2,d,0x879da8,true)
 plane(x,deckY,z,w,d,WHITE,yungu.floor,w/7.2,d/7.2)
 for(let side of [-1,1]){
  box(x,deckY-.32,z+side*d*.5,w+.05,.52,.34,ivory,true)
  box(x+side*w*.5,deckY-.32,z,.34,.52,d,ivory,true)
  wall(x,deckY-.68,z+side*(d*.5+.09),w,.093,0,0xffe3a1,LIT)
  wall(x+side*(w*.5+.09),deckY-.68,z,d,.093,PI/2,0xffe3a1,LIT)
 }
 shadow(x+3,z-3,w,d,.87)
}
function skyBridge(){
 const x=-315,z=-3645,u=-258,v=-3622.7
 const len=hypot(u-x,v-z),a=Math.atan2(v-z,u-x),cx=(x+u)/2,cz=(z+v)/2
 zone(cx,cz,850)
 local(cx,0,cz,a,()=>{
  box(0,9,0,len,.77,7.42,steel,true)
  box(0,14,0,len,.48,7.88,ivory,true)
  for(let k of [-1,1]){
   const dz=3.58*k
   wall(0,11.56,dz,len,4.5,0,WHITE,yungu.glassRail)
   box(0,10.06,dz,len,.83,.11,graphite)
   box(0,13.66,dz,len,.45,.24,steel)
   wall(0,9.03,dz+k*.155,len,.117,0,0xffdd99,LIT)
   for(let j=0;j<16;j++){
    const p=len*(j/16-.5),q=p+len/16
    beam(p,j%2?13.86:9.32,q,j%2?9.32:13.86,dz+k*.15,.31,.38,silver)
    box((p+q)/2,11.56,dz+.063*k,.084,4.49,.1,graphite)
   }
   for(let i=-1;i<=1;i++)box(0,8.48,k*2.26+i*.58,len,.25,.17,steel,true)
   box(0,11.67,dz+.41*k,11.8,2.69,.29,graphite,true)
   wall(0,11.67,dz+.576*k,9.05,2.06,k>0?0:PI,WHITE,yungu.name)
  }
 })
 shadow(cx+5.6,cz-5,len,7.8,.77,a)
}
function pool(x,z){
 // A twisting, continuous stainless ribbon rising above a shallow reflecting pool.
 const y=deckY
 zone(x,z,680);beds.push([x,z,6.5,16.2])
 local(x,y,z,-PI/2,()=>{
  box(0,.21,0,16.2,.42,6.5,0x647882)
  box(0,.43,0,15.96,.08,6.27,0xdde3df)
  plane(0,.478,0,15.37,5.83,0x3c98ae)
  for(let j=0;j<23;j++){
   plane(S(j*3.1)*6.2,.486,2.61*C(2.7*j),1.1+S(j)*.76,.036,0x86cad1)
  }
  box(0,.76,0,7.9,.59,1.73,graphite)
  const path=(v,k)=>{
   const s=S(v),c=C(v),a=k*T/8+v*.5
   const width=.58*C(a),depth=.54*S(a)
   const x=5.79*s,y=3.55+2.02*S(2*v)+.38*s,z=1.23*c
   const dx=5.79*c,dy=4.04*C(2*v)+.38*c,d=hypot(dx,dy)
   return [x-width*dy/d,y+width*dx/d,z+depth]
  }
  for(let j=0;j<104;j++){
   const v=T*j/104,u=T*(j+1)/104
   for(let k=0;k<8;k++){
    const sun=C(v*.5+(k+.5)*T/8+.38)
    const c=sun>.67?0xfff9df:sun>.31?0xd9ebee:sun>.08?0x80b7c9:sun>-.28?0x396581:sun>-.8?0x537685:0xcbbaa0
    face(path(v,k),path(v,k+1),path(u,k+1),path(u,k),c,sun>.5?LIT:0,.94+.13*C(v*4+k))
   }
  }
  for(let s of [-1,1]){
   box(0,.93,s*2.68,10.39,1.18,.43,graphite,true)
   wall(0,.98,s*2.91,5.54,1.1,s>0?0:PI,WHITE,yungu.name)
   plane(0,1.54,s*2.71,10.24,.11,0xffd391,LIT)
  }
 })
}
function wayfinder(x,z,dir,upper,solid){
 const y=upper?deckY:0
 const key=upper?'up':'base'
 if(!yungu[key])yungu[key]=surface(256,512,(g,w,h)=>{
  rect(g,'#1d3b46',0,0,w,h)
  rect(g,'#87ceba',0,0,w,8)
  txt(g,'天 安 云 谷',128,48,34,'#fff',227)
  txt(g,'TIAN AN CLOUD PARK',128,82,15,'#d7e8e9',218,500)
  txt(g,upper?'云平台':'园区入口',128,161,51,'#9ce7d6',233)
  txt(g,upper?'CLOUD WALK':'ENTRANCE',128,205,21,'#bcdddd',235)
  const lines=upper?['1 栋  ·  2 栋','3 栋  ·  会议中心','下行至街道']:['云平台','上行楼梯','步行通道']
  for(let i=0;i<3;i++){
   rect(g,'#78949a',23,251+80*i,210,1)
   txt(g,lines[i],129,288+80*i,24,'#fff',217,500)
  }
 },2)
 zone(x,z,310)
 local(x,y,z,dir,()=>{
  box(0,.11,0,1.76,.23,.68,0x777e81)
  box(0,1.67,0,1.53,3.16,.27,graphite,true)
  for(let s of [-1,1])wall(0,1.7,s*.151,1.48,3.02,s>0?0:PI,WHITE,yungu[key])
 })
 if(upper)beds.push([x,z,.66,1.73])
 else solid(x,z,.68,1.76,3.28)
}
function boardwalk(){
 zone(-187,-3554,490)
 // Banded granite paving and a line of inset lights guide people from each stair.
 for(const z of [-3572.9,-3565.8,-3563.4,-3546.3,-3544.1,-3536.2]){
  plane(-186.5,deckY+.018,z,130.83,.22,0x7d898b)
  for(let x=-247;x<-122;x+=10)plane(x,deckY+.032,z,2.11,.12,0xffedcd,LIT)
 }
 for(let x=-250;x<=-122;x+=8)plane(x,deckY+.013,-3554.5,.084,38.8,0x969c9b)
 for(const s of [-1,1]){
  const z=-3554.5+s*14.37
  for(let j=0;j<8;j++){
   let x=-239+j*15.2
   if(s<0&&j===0||s>0&&j===7||s<0&&(j===3||j===4))continue
   zone(x,z,540)
   deckPlant(x,deckY,z,12.19,3.12)
   beds.push([x,z,12.21,3.16])
   for(let dx of [-3.79,3.79]){
    const h=5.83+1.38*S(x*5+dx)
    if(s<0||j!==2&&j!==6)smallTree(x+dx,deckY+.46,z,h,(j+1)%3)
   }
   const cz=z-s*1.94
   for(let k of [-1,1])box(x+2*k,deckY+.18,cz,.29,.36,.59,graphite)
   for(let k=-2;k<=2;k++)box(x,deckY+.43,cz+k*.13,5.37,.11,.114,0xb27d4e)
   beds.push([x,cz,5.44,.63])
   for(let k of [-1,1])box(x+k*5.69,deckY+.48,z-s*1.59,.58,.16,.16,graphite)
   wall(x,deckY+.29,z-s*1.575,11.62,.065,0,0xffdda1,LIT)
  }
 }
 for(const x of [-214,-144]){
  const w=x===-214?22:16,z=-3554.6
  box(x,deckY+.105,z,w,.21,9.8,0xe5e2d8)
  plane(x,deckY+.226,z,w-.41,9.42,WHITE,mats.lawn,w/4,2)
  for(let k of [-1,1]){
   deckPlant(x+k*(w/2-.83),deckY+.21,z,1.46,8.14)
   smallTree(x+k*(w/2-.85),deckY+.91,z+1.65,5.41,0)
  }
  beds.push([x,z,w,9.8])
 }
 // A shaded arcade with timber lamellas on the southern edge.
 for(let x of [-215,-155]){
  const z=-3539.3
  zone(x,z,510)
  for(let side of [-1,1])for(let s of [-1,1]){
   box(x+side*5.23,deckY+2.16,z+s*2.5,.28,4.32,.28,graphite)
   beds.push([x+side*5.23,z+s*2.5,.28,.28])
  }
  for(let s of [-1,1])box(x,deckY+4.31,z+s*2.5,12.83,.31,.29,silver,true)
  for(let j=-12;j<=12;j++)box(x+j*.52,deckY+4.61,z,.19,.32,6.21,0xb78a59,true)
 }
 for(const [x,z,rot] of [[-247,-3563,PI/2],[-127,-3547,-PI/2]])wayfinder(x,z,rot,true)
 pool(-181,-3554.5)
}
function pave(x,z,w,d){
 zone(x,z,600);plane(x,.014,z,w,d,WHITE,yungu.floor,w/7.2,d/7.2)
 addPaving([[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]],.014)
}
export function cloudClearance(x,z){
 return inPark(x,z)
}
export function cloudPlaza({solid,road,hits}){
 paintPark();beds.length=0; beds.push([-183.2,-3569.5,18.15,1.49])
 skyBridge()
 const env={solid,road,hits,art:yungu}
 terraceMesh(env,{slab,rail,stair});gallery(yungu)
 for(const [edge,z,dir] of stairs.slice(0,2))wayfinder(edge+dir*(run+1.7),z+dir*4.96,PI/2,false,solid)
 for(let x=-246;x<=-123;x+=15){
  zone(x,-3555,590)
  for(const z of [-3565,-3548,-3538]){
   if(road(x,z,-2.1)||hits(x,z,1))continue
   pole(x,3.17,z,.73,6.47,steel,10,1)
   pole(x,5.97,z,1.52,.91,0x9baeb5,10,.47)
   pole(x,.47,z,.93,1.04,graphite,10,1)
   solid(x,z,1.71,1.71,6.5)
  }
  box(x,6.17,-3554.5,.87,.44,38.44,0x8299a3,true)
  for(const z of [-3561.1,-3552.6])plane(x,5.93,z,2.32,.45,0xffebcb,LIT)
 }
 pave(-182,-3540,192,20)
 pave(-184,-3576,184,17.35)
 pave(-202,-3620,26,66)
 pave(-150,-3600,51,27)
 boardwalk();gardenShadow();forecourt(solid,road,hits)
 terraceIcons(env,beds,smallTree,deckPlant)
 districtGround(env,smallTree,deckPlant)
}

export const cloudStart={x:-161.6,z:-3552.6,h:-1.48,elev:deckY,tilt:-.183}
export function parkView(orbit,tilt,zoom,mode,aspect){
 const a=-.48+orbit,t=clamp(.68+tilt,.41,1.33)
 const d=clamp(408*zoom,309,558)*min(1.56,max(1,1.49/aspect))
 return [-227-d*C(t)*S(a),49+d*S(t),-3612+d*C(t)*C(a),a,t,mode,aspect<1?1.34:1.055,.61]
}

// The local walking map shows both ends of the passage, including the stairs.
export function drawParkPlan(g,x,z,s,up){
 g.save()
 g.translate(x(0),z(0));g.scale(s,s)
 const rect=(l,t,w,h)=>g.fillRect(l,t,w,h)
 g.fillStyle=up?'#359486':'#34676f96'
 for(const [l,t,r,b] of decks)rect(l,t,r-l,b-t)
 g.fillStyle='#8cc397'
 if(up)for(let [x,z,w,d]of beds)if(w*d>4)rect(x-w/2,z-d/2,w,d)
 galleryPlan(g,up)
 for(const [edge,cz,dir]of stairs){
  const x=dir>0?edge:edge-run
  g.fillStyle='#edbf76';rect(x,cz-3.84,run,7.68)
  g.fillStyle='#755b3a'
  for(let i=1;i<=6;i++)rect(x+i*run/7,cz-3.84,.56,7.68)
 }
 g.restore()
}

// OSM 705403726 is a mapped tunnel. Keep its grade, single lane and cutouts.
// Outside the short covered section the ramps have handrails at pavement level.
export function parkUnderpass(w,solid){
 const q=w.seg[0],len=q.l,m=w.w,ramp=len*.445
 const p=(d,s,h)=>[q.x+d*q.u-s*q.v,h,q.z+d*q.v+s*q.u]
 const strip=(d,e,u,v,h,k,color,tex=0)=>face(p(d,u,h),p(d,v,h),p(e,v,k),p(e,u,k),color,tex)
 const pts=[0,ramp,len-ramp,len]
 for(let i=0;i<3;i++){
  const n=ceil((pts[i+1]-pts[i])/3.6)
  for(let j=0;j<n;j++){
   const d=pts[i]+j*(pts[i+1]-pts[i])/n,e=pts[i]+(j+1)*(pts[i+1]-pts[i])/n
   const y=w.level(d),v=w.level(e)
   const [cx,,cz]=p((d+e)/2,0,0)
   zone(cx,cz,680)
   strip(d,e,-m,m,y+.038,v+.038,0xb2bbc7,mats.road)
   if(i===1)strip(d,e,-m,m,-.62,-.62,0x425461)
   for(let side of [-1,1]){
    const a=side*m
    strip(d,e,a-side*.29,a-side*.17,y+.052,v+.052,side<0?0xffcf68:ivory)
    face(p(d,a,y-.075),p(e,a,v-.075),p(e,a,.16),p(d,a,.16),0x8699a3)
    const k=a-.022*side
    face(p(d,k,y+.37),p(e,k,v+.37),p(e,k,v+.59),p(d,k,y+.59),0x30787d)
    const [x,,z]=p((d+e)/2,side*(m+.12),0)
    local(x,0,z,Math.atan2(q.v,q.u),()=>{
     box(0,.145,0,e-d+.04,.32,.34,0xb5c3c5)
     box(0,.946,0,e-d+.04,.108,.133,silver)
     box(0,.565,0,e-d+.04,.066,.086,graphite)
     for(let s of [-1,1])box(s*(e-d)*.25,.58,0,.076,.87,.087,graphite)
    })
    solid(x,z,e-d,.31,1.1,Math.atan2(q.v,q.u))
    if(i===1&&j%2===0)plane(x-side*.53,-.67,z,.32,1.86,0xffe9ba,LIT,1,1,q.a)
   }
  }
 }
}


// A separate projection for the upper garden keeps the tunnel shadow off its tiles.
function gardenShadow(){
 const texture=surface(2048,512,(g,w,h)=>{
  g.scale(w/(east-west),h/(south-north));g.translate(-west,-north)
  for(const [x,z,dx,dz] of beds){
   const tall=dx>10&&dz<6
   g.fillStyle='#21334248'
   g.fillRect(x-dx/2-.11,z-dz/2-.36,dx+.54,dz+.58)
   if(!tall)continue
   for(const s of [-1,1]){
    g.save();g.translate(x+s*3.79,z)
    g.globalAlpha=.32;g.transform(1,0,-.62,.47,0,0)
    g.drawImage(materials[trees[0]].c,-3.26,-6,6.52,6)
    g.restore()
   }
  }
  for(let x of [-215,-155]){
   for(let j=-12;j<=12;j++)rect(g,'#253d514f',x+j*.52+2.86,-3544.4,.18,6.12)
  }
  g.save();g.translate(-181,-3554.5);g.transform(0,-1,.62,-.47,0,0)
  g.strokeStyle='#203f555e';g.lineWidth=1.14;g.beginPath()
  for(let j=0;j<=100;j++)g.lineTo(5.79*S(T*j/100),3.55+2.02*S(T*j/50))
  g.stroke();g.restore()
  rect(g,'#142c4044',-192,-3570,31,3.36)
 },4)
 zone(-186,-3554,470)
 plane((west+east)/2,deckY+.041,(north+south)/2,east-west,south-north,WHITE,texture)
}
function forecourt(solid,road,hits){
 // Short planted runs leave the gaps between the street, station and stairs clear.
 for(let [x,z,w,d] of [[-279,-3598,2.4,15],[-273,-3611,2.7,10],[-258,-3541,2.7,11],[-112,-3567,13,2.6],[-128,-3580,17,2.5],[-206,-3605,2.8,18],[-260,-3635,11,2.4],[-226,-3638,17,2.4],[-170,-3638,23,2.4],[-130,-3672,20,2.4],[-100,-3668,20,2.4],[-67,-3651,2.8,24],[-54,-3641,2.8,24]]){
  const along=d>w
  if([-1,0,1].some(k=>road(x+k*w*.48,z+k*d*.48,-2)||hits(x+k*w*.48,z+k*d*.48,1.4)))continue
  zone(x,z,520);deckPlant(x,0,z,w,d)
  solid(x,z,w,d,.92)
  for(let k of [-.31,.31]){
   const u=x+(along?0:k*w),v=z+(along?k*d:0)
   smallTree(u,.38,v,7.4+.6*S(v),1)
   solid(u,v,.37,.37,4)
   shadow(u+.85,v-.87,4.7,3.2,.46,.35)
  }
 }
 const x=-275,z=-3597,a=1.06
 zone(x,z,510)
 local(x,0,z,a,()=>{
  box(0,.16,0,13,.37,2.09,graphite)
  box(0,1.37,0,12.46,2.36,1.24,0x334d58)
  wall(0,1.47,.634,9.35,2.03,0,WHITE,yungu.name)
  box(0,2.58,0,12.57,.18,1.35,steel)
  wall(0,.39,.647,11.94,.072,0,0xffe5ab,LIT)
 })
 solid(x,z,13,2.09,2.7,a)
}

