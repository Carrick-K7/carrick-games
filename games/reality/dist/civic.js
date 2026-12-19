import {zone,local,face,patch,wall,plane,box,pole,shadow,buildingShade,C,S,T,WHITE} from './geo.js'
import {surface,GROUND,LIT} from './render.js'
import {mats,facades,txt,rect,label} from './paint.js'
import {segments,along} from './geometry.js'

// Stable project keys, deliberately separate from OSM way and remote-sensing IDs.
export const BANXING=-1900001,ARTS=-1900002
export const works='https://www.lg.gov.cn/lgjzgwj/gkmlpt/content/12/12855/post_12855718.html'
export const hallSource='https://www.sz.gov.cn/attachment/1/1395/1395636/11060808.pdf'
const cx=-623,cz=-1475,bx=85,bz=48
export function civicPlan(roads,buildings,pois,speeds){
 if(roads.some(w=>w.id===BANXING))return
 // Retire two 2020 proxy strips across the new D entrance and forecourt.
 for(let i=buildings.length-1;i>=0;i--)if([-343402,-343406].includes(buildings[i].id))buildings.splice(i,1)
 buildings.push({id:ARTS,n:'龙岗国际艺术中心',k:'arts_centre',s:'hall',h:47,f:5,
  p:[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>[cx+bx*u,cz+bz*v]),i:[0,1,2,0,2,3]})
 // Endpoints are snapped to the road model. The 20 m red line includes both
 // footways. Neither the road centre nor the vertical profile is surveyed.
 const path=[roads.find(w=>w.id===753620413).p[0],[-447.66,-1391.95]]
 roads.push({id:BANXING,n:'坂兴路',w:5.15,l:3,o:0,k:'tertiary',tag:0,p:path,deck:-1,cut:true})
 speeds[BANXING]=20
 const route=segments(path),[x,z,h]=along(route,26,3.34)
 pois.push(['龙岗国际艺术中心',cx,cz,-438.45,-1511,-.036,'贝尔路口 · 步行至东广场'],['坂兴路',-642,-1376,x,z,h,'同兴路向东 · 下穿广场',BANXING])
}
export const drop=(s,L)=>{
 const t=Math.min(1,Math.max(0,(Math.min(s,L-s)-57)/111))
 return -6.37*t*t*(3-2*t)
}
export function underpass(w){
 const line=w.seg,len=line.lengthM,a=line[0].a,A=57,B=168
 const mat=surface(256,128,g=>{
  rect(g,'#babbb4',0,0,256,128)
  for(let j=0;j<8;j++)for(let i=0;i<5;i++)rect(g,'#d6d6d0',i*52,j*16,51,15)
  rect(g,'#858d91',0,115,256,13)
 })
 const grid=Array.from({length:Math.ceil(len/2.75)+1},(_,i)=>Math.min(len,i*2.75))
 grid.push(A,B,len-B,len-A);grid.sort((a,b)=>a-b)
 for(let i=1;i<grid.length;i++){
  const d=grid[i-1],e=grid[i],mid=(d+e)*.5,k=Math.min(mid,len-mid),[x,z]=along(line,mid),y=w.level(mid)
  if(e<=d)continue
  zone(x,z)
  const pt=(t,o,v)=>{const [x,z]=along(line,t,o);return [x,w.level(t)+v,z]}
  const strip=(o,u,v,m,c,tex=0,repeat=1)=>face(pt(d,o,v),pt(d,u,m),pt(e,u,m),pt(e,o,v),c,tex,1,repeat,(e-d)/10)
  strip(-w.w,w.w,.04,.04,WHITE,mats.tread,3)
  strip(-1.76,-1.61,.053,.053,0xfac449)
  if(k>A||Math.floor(mid/4)%2===0)strip(1.60,1.75,.056,.056,WHITE)
  for(let s of [-1,1]){
   strip(4.8*s,4.94*s,.057,.057,WHITE)
   if(k<12)continue
   const m=w.w*s
   const hi=t=>[...pt(t,m,0)].map((p,i)=>i===1?.122:p)
   if(k>A){
    face(hi(d),hi(e),pt(e,m,.03),pt(d,m,.03),WHITE,mat,.94,(e-d)/5)
    if(k>99&&k<B)face(pt(d,m-s*.01,1.49),pt(e,m-s*.01,1.49),pt(e,m-s*.01,1.22),pt(d,m-s*.01,1.22),0x356978)
   }
   const curb=t=>[pt(t,m,0)[0],k<B?.265:-.08,pt(t,m,0)[2]]
   face(curb(d),curb(e),hi(e),hi(d),0xadadab)
   strip((w.w-.14)*s,m,.21,.21,0xd0cfbe)
   if(k<B){
    const edge=(t,l,h)=>{let [x,z]=along(line,t,l*s);return [x,h,z]}
    face(edge(d,w.w,.124),edge(e,w.w,.124),edge(e,9.48,.124),edge(d,9.48,.124),WHITE,mats.pathSlabs,1,.99,(e-d)/7.2)
    face(edge(d,w.w,1.21),edge(e,w.w,1.21),edge(e,w.w,.18),edge(d,w.w,.18),WHITE,mats.safety)
   }else if(i%4===0)plane(x+s*3.9*C(a),-.922,z+s*3.9*S(a),.29,e-d,0xfefae2,LIT,1,1,a)
  }
  if(k>=B){
   shadow(x,z,w.w*2,e-d+.12,.94,a)
   strip(-w.w,w.w,5.47,5.47,0x4a555e)
   if(d===B||e===len-B){
    const t=d===B?d:e
    face(pt(t,-w.w,6.63),pt(t,w.w,6.63),pt(t,w.w,5.45),pt(t,-w.w,5.45),0xa6a89c)
    for(let j=-5;j<5;j++)face(pt(t,j,5.78),pt(t,j+.48,5.78),pt(t,j+.22,5.49),pt(t,j-.26,5.49),0xffc64e)
   }
  }
 }
 for(let dir of [0,1]){
  const [x,z]=along(line,dir?len-42:42,dir?-5.63:5.63)
  const sign=surface(128,128,g=>{
   for(let [r,c] of [[63,'#c5282f'],[49,'#faf9f0']]){g.fillStyle=c;g.beginPath();g.arc(64,64,r,0,T);g.fill()}
   txt(g,'20',64,65,63,'#242b2d',80)
  })
  local(x,0,z,a+dir*Math.PI,()=>{pole(0,1.68,0,.062,3.36,0x959e9e);wall(0,3,.08,.92,.92,0,WHITE,sign)})
 }
 for(let t of [B,len-B]){
  const [cx,cz]=along(line,t)
  zone(cx,cz,390);local(cx,0,cz,a,()=>{
   box(0,-.31,0,11.18,.83,.38,0xb8b5ac,true)
   box(0,.129,0,11.29,.14,.49,0xe6e4da,true)
   wall(0,.74,0,11.03,1.1,0,WHITE,mats.safety,1,4.5)
   for(let u of [-5.42,5.42])pole(u,.75,0,.116,1.56,0x818a8f,7)
  })
 }
 const [u,v]=along(line,len/2)
 zone(u,v);plane(u,.061,v,len-2*B,42,WHITE,mats.terrace,10,8,a-Math.PI/2)
}
export function concertHall(b,obstacle){
 const x=cx,z=cz
 zone(x,z,720);obstacle(b.p,47,b.id);buildingShade(b.p,40)
 const sign=surface(1024,128,g=>{
  txt(g,'龙 岗 国 际 艺 术 中 心',572,43,74,'#f7f4e8',866)
  txt(g,'LONGGANG INTERNATIONAL ARTS CENTER',565,100,28,'#f8f7ed',867)
  g.translate(60,61)
  for(let i=0;i<8;i++){g.rotate(Math.PI/4);g.fillStyle=i%2?'#ea4347':'#bf2233';g.beginPath();g.ellipse(0,-27,11,28,.22,0,T);g.fill()}
 },2)
 const metal=0xe6e7e1
 // Five public levels, a high fly tower and a light canopy. East face opens to the plaza.
 local(x,0,z,0,()=>{
  for(let y of [8.1,16.4,24.3,31.5,37.2])box(0,y,0,170.5,y===37.2?2.3:.71,96.6,metal,true)
  box(0,38.28,0,174,.7,100,0xf7f7ef,true)
  box(-36,42.5,1,50,9,46,0xc4cfd3)
  box(-36,46.79,1,51,.42,47,0xf3f2e8,true)
 })
 for(let [dx,dz,a,len] of [[bx,0,-Math.PI/2,96],[-bx,0,Math.PI/2,96],[0,-bz,Math.PI,170],[0,bz,0,170]]){
  const u=x+dx,v=z+dz;zone(u,v,680)
  local(u,0,v,a,()=>{
   wall(0,18.43,-.82,len,37.2,0,0x8aaecc,facades[1],.73,len/15.2,1)
   for(let j=-len*.5+.78;j<len/2;j+=2.48){
    let slope=S(j*.155)*3.1
    face([j+slope-.47,37.1,1.1],[j+slope+.41,37.1,1.1],[j+.32,.03,1.1],[j-.32,.03,1.1],0xf6f6ef)
    face([j+slope+.41,37.1,1.1],[j+slope+.41,37.1,-.72],[j+.32,.03,-.72],[j+.32,.03,1.1],0x98abb4)
   }
   for(let y of [8.6,36.9,38.16])box(0,y,1.3,len+2.5,.47,1.57,metal,true)
   if(dx>0||dz<0){
    box(0,6.95,4.8,50,.65,11,metal,true)
    for(let s of [-1,1])for(let i=0;i<3;i++)pole(s*(18+i*2.81),3.6,9,.248,7.2,metal,8,.75)
    box(0,11.99,1.46,42.7,6,.7,0x405567,true)
    wall(0,12,1.85,40.77,5.02,0,WHITE,sign)
    for(let i=0;i<6;i++){box(0,.06+.054*i,8.5-i*1.02,38-i*.55,.186+i*.106,1.2,0xc0c2bf)}
    for(let j=-12;j<=12;j+=3)box(j,2.61,1.49,.13,5.22,.3,0xabb8c0)
   }
  })
 }
 for(let [u,v,r] of [[43,-9,33],[-43,15,22],[1,16,18]]){
  const pt=(a,d,h)=>[x+u+C(a)*d,h,z+v+S(a)*d*.78]
  for(let j=0;j<60;j++){
   let a=j*T/60,b=a+T/60,top=t=>44.6+1.05*C(t*10)
   face(pt(a,r,39),pt(b,r,39),pt(b,r*.47,top(b)),pt(a,r*.47,top(a)),0xfffef6,0,.93+.07*C(a))
   face(pt(a,r*.47,top(a)),pt(b,r*.47,top(b)),pt(b,1,40),pt(a,1,40),0xe5e9ed,0,.88+.11*C(a))
  }
 }
 for(let i=0;i<7;i++){
  let u=-825+i*48
  zone(u,z,490);plane(u,-.012,z,48.03,142,WHITE,mats.terrace,10,28)
 }
 for(let i=0;i<6;i++){
  let u=-520+i*10
  zone(u,z,380);plane(u,-.009,z,10.1,143,WHITE,mats.terrace,2,27)
 }
 for(let i=0;i<5;i++){
  let u=-822+i*60
  zone(u,-1402,410);plane(u,-.014,-1405,60.01,22,WHITE,mats.terrace,12,4)
 }
}

