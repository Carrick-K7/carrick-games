// Site footprints / positions: © OpenStreetMap contributors, ODbL.
// OSM ways 389084380, 49968559, 124549217, 124550688, 125775139,
// 125774787, 125842215, 54619794, 28755868, 364599223, 42067600, 163201852,
// 176839464 and 116818211. Detailed facade geometry, foliage, fittings and
// individual levels below are interpretive. Coordinates use the island scene's
// tangent plane in metres. All roofs and walkways in this module are scenery.
import { PI, T, S, C, WHITE, box, local, pole, face, plane, wall, patch } from './geo.js'
import { surface, LIT, materials } from './render.js'
import {levelPlot} from './sg-hills.js'
const hive=[103.6827107,1.343233,24],adm=[103.6839002,1.3494007,45]
const erc=[103.7728831,1.3059627,29],ngee=[103.773152,1.3055308,14],sports=[103.7724775,1.3046451,40],create=[103.7735903,1.3038278,32],museum=[103.7736123,1.301517,29]
const helix=[103.817612,1.2549572,7],lookout=[103.8213539,1.2479983,13]
export const campusMasks=[hive,adm,erc,ngee,sports,create,museum,helix,lookout]
const X=x=>(x-103.82)*111290,Z=z=>(1.35-z)*110575
const at=([x,z],a,draw)=>levelPlot(X(x),Z(z),()=>local(X(x),0,Z(z),a,draw))
const chalk=0xecebe4,silver=0xadb8b8,rail=0x506871,glass=0x245261,ink=0x1b323a,oak=0xa3643e,warm=0xffdb95
const memo=new Map()
function mat(key,make){
 if(!memo.has(key))memo.set(key,make())
 return memo.get(key)
}
function mark(name,bg='#173749',fg='#fff',ratio=4){
 return mat(name+bg,()=>surface(512,512/ratio,(g,w,h)=>{
  if(bg){g.fillStyle=bg;g.fillRect(0,0,w,h)}
  g.textAlign='center';g.textBaseline='middle';g.fillStyle=fg
  g.font='bold '+Math.round(h*.74)+'px Arial, sans-serif'
  g.fillText(name,w/2,h*.525,w*.925)
 },2))
}
function mullions(){
 return mat('facade',()=>{
  const day=dark=>surface(256,128,(g,w,h)=>{
   const fill=g.createLinearGradient(0,0,0,h)
   fill.addColorStop(0,dark?'#1b3950':'#a6cbd4')
   fill.addColorStop(.48,dark?'#163240':'#447589')
   fill.addColorStop(1,dark?'#112135':'#234554')
   g.fillStyle=fill;g.fillRect(0,0,w,h)
   for(let j=0;j<8;j++){
    const x=j*32
    if(dark&&[0,3,4].includes(j)){
     g.fillStyle=j?'#d4b288':'#88a4b1';g.fillRect(x,4,32,91)
     g.fillStyle='#ead5bb';g.fillRect(x,19,32,3)
    }else{
     g.fillStyle=j%3?'#e8ffff1c':'#071e3225';g.fillRect(x,2,32,j%2?84:95)
     g.fillStyle='#212c4130';g.fillRect(x,69-(j*7)%28,32,64)
    }
    g.fillStyle='#102a36';g.fillRect(x,0,2.5,h)
    g.fillStyle=dark?'#465467':'#aebcbc';g.fillRect(x+2.5,0,1.5,h)
   }
   g.fillStyle=dark?'#182631':'#294957';g.fillRect(0,103,w,25)
   for(const y of [0,30,97,122]){g.fillStyle='#1c3945';g.fillRect(0,y,w,3);g.fillStyle=dark?'#526371':'#b0bfbf';g.fillRect(0,y+3,w,2)}
  },dark?2:8)
  const id=day(false);materials[id].night=day(true);return id
 })
}
function grain(key,a,b,n=7){
 return mat(key,()=>surface(256,256,(g,w,h)=>{
  g.fillStyle=a;g.fillRect(0,0,w,h)
  let k=83
  const rand=()=>((k=Math.imul(k,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<4100;i++){
   g.fillStyle=i%4?'#00000018':'#fffece28'
   g.fillRect(rand()*256,rand()*256,1+rand()*n,1+rand()*2)
  }
  if(b)for(let y=0;y<256;y+=16){
   g.fillStyle=b;g.fillRect(0,y,256,2)
   g.fillStyle='#fffff948';g.fillRect(0,y+2,256,1)
   g.fillStyle='#39312838';g.fillRect((y*5)%255,y,1,16)
  }
 }))
}
const turf=()=>grain('turf','#73a543',null,3)
function canopy(){
 return mat('canopy',()=>surface(256,256,g=>{
  let k=71
  const rand=()=>((k=Math.imul(k,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<92;i++){
   const a=T*rand(),d=Math.sqrt(rand()),x=128+C(a)*99*d,y=128+S(a)*75*d
   const tone=Math.floor((220-y)/60)
   for(let j=0;j<148;j++){
    const b=T*rand(),r=rand()
    g.fillStyle=['#163e24','#325b2b','#42752d','#649039','#7aa941','#a5ba64'][tone+Math.floor(rand()*3)]
    g.beginPath();g.ellipse(x+C(b)*26*r,y+S(b)*29*r,1+3.3*rand(),1+rand()*3,b,0,T);g.fill()
   }
  }
 },0,4))
}
function rainTree(x,y,z,r){
 pole(x,y+r*.43,z,r*.068,r*.86,0x5c4f3d,7,.54)
 for(let i=0;i<3;i++){
  const a=i*2.094+x
  beam([x,y+r*.53,z],[x+C(a)*r*.57,y+r*.94,z+S(a)*r*.57],r*.047,0x564d37)
  wall(x+C(a)*r*.25,y+r*.98,z+S(a)*r*.25,r*1.99,r*1.11,a,WHITE,canopy(),.9+i*.045)
 }
 plane(x,y+r*1.01,z,r*2.11,r*2.11,WHITE,canopy(),1,1,x)
}
function beam(a,b,r,c,tex=0){
 const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],d=Math.hypot(dx,dz)||1,l=Math.hypot(dx,dy,dz)
 const p=dx||dz?[-dz*r/d,0,dx*r/d]:[r,0,0],q=dx||dz?[-dx*dy*r/d/l,d*r/l,-dz*dy*r/d/l]:[0,0,r]
 for(const v of [p,q])face(a.map((t,k)=>t-v[k]),b.map((t,k)=>t-v[k]),b.map((t,k)=>t+v[k]),a.map((t,k)=>t+v[k]),c,tex)
}
function fan(pts,x,z,y,col,tex,scale=8){
 for(let i=0;i<pts.length;i++){
  const [a,b]=pts[i],[c,d]=pts[(i+1)%pts.length]
  const f=(u,v)=>[u,y,v,u/scale,v/scale]
  patch(f(x,z),f(a,b),f(c,d),f(x,z),tex,col)
 }
}
function disk(x,y,z,r,c,tex=0,n=16,s=1){
 for(let i=0;i<n;i++){
  const p=j=>[x+r*C(T*j/n),y,z+s*r*S(T*j/n)]
  face([x,y,z],p(i),p(i+1),null,c,tex)
 }
}
// https://uci.nus.edu.sg/campus-life/campus-services/utown/
// https://www.dpa.com.sg/projects/createnus-utown/
// https://lkcnhm.nus.edu.sg/skyrise-greenery-stamps/
function campusWing(x,z,w,d,h,floors,fin,accent=chalk,base=0){
 const g=mullions(),step=h/floors
 box(x,base+h*.5,z,w-.55,h,d-.55,glass)
 for(const side of [-1,1]){
  wall(x,base+h/2,z+side*d/2,w,h,side===1?0:PI,WHITE,g,1,w/11.4,floors)
  wall(x+side*w/2,base+h/2,z,d,h,-side*PI/2,WHITE,g,.83,d/11.4,floors)
  if(fin){
   const n=Math.ceil(w/fin)
   for(let k=0;k<=n;k++){
    const u=x-w/2+k*w/n
    box(u,base+h/2,z+side*(d/2+.43),.16,h,.91,k%4?accent:silver)
   }
  }
  for(const t of [-1,1])box(x+t*w/2,base+h*.5,z+side*d/2,.47,h,.48,accent)
 }
 for(let i=0;i<=floors;i++){
  const y=base+step*i
  box(x,y,z,w+2.2,i===floors?.51:.24,d+2.34,accent,true)
  if(i!==floors)for(const s of [-1,1])wall(x,y+.24,z+s*(d/2+.2),w,.24,0,rail)
 }
}
export function nus(){
 at([103.7731385,1.3049529],0,()=>{
  const p=[[-14.5,-40.4],[-42.5,-38.5],[-52,-33.6],[-59.7,-12.2],[-56.8,-3.9],[-27.7,16.2],[21,61.6],[27.4,58.7],[30,49.4],[36.2,42.8],[45.1,41.7],[48.5,38],[50,31.9],[36.6,-5.8],[29.3,-46.3],[27.3,-50.2],[23.3,-51.7],[15.5,-42.8],[4,-38.4]]
  fan(p,0,0,.1,0xeef1dc,turf())
  for(let j=0;j<p.length;j++){
   const [a,b]=p[j],[u,v]=p[(j+1)%p.length]
   plane((a+u)/2,.125,(b+v)/2,Math.hypot(u-a,v-b)+1.3,2.1,0xdccfba,0,1,1,Math.atan2(v-b,u-a))
   if(j%2===0){pole(a,1.72,b,.067,3.39,ink);box(a,3.39,b,.69,.124,.35,warm)}
  }
  for(const [x,z,r] of [[-39,-38,10],[-51,-29,9],[-55,-11,8],[4,-39,9],[-27,11,8],[-11,26,9],[10,46,10],[37,6,7],[34,-14,7.9],[43,25,9],[29,43,10]])rainTree(x,0,z,r)
  // Freestanding town-green sign. Negative space around individual letters is transparent.
  box(-13,.28,-37.6,12,.55,1.1,0xc6bba4)
  const logo=mat('nus',()=>surface(512,128,g=>{
   g.font='900 145px Arial,sans-serif';g.textBaseline='middle';g.textAlign='center'
   g.fillStyle='#002e62';g.fillText('NUS',256,74,454);g.fillStyle='#ff8500';g.fillRect(96,117,320,8)
  },2))
  for(let j=0;j<4;j++)wall(-13,1.83,-37.58+j*.078,11,2.68,0,WHITE,logo)
 })
 at(erc,-.12,()=>{
  campusWing(-2,-22,34,59,16.8,4,3,0xebeae2)
  campusWing(-6,18,37,32,16.8,4,0)
  campusWing(-11,39,23,23,13,3,0)
  for(let i=0;i<4;i++){
   const y=4.2*(i+1)
   box(-6,y,36.4,40,.45,5.1,0xedeae3,true)
   wall(-6,y-.64,38.91,39.8,.99,0,0xa6663e)
   box(-6,y-.64,38.95,39.8,.077,.1,chalk)
  }
  for(let x=-24;x<15;x+=5.26)pole(x,8.47,38,.31,17,chalk,8,1)
  rainTree(16,0,14,14)
  wall(-11,11.78,51,22,1.95,0,WHITE,mark('Education Resource Centre','#24445b','#ffffff',8))
 })
 at(ngee,-.117,()=>{
  for(const x of [-8,8])for(const z of [-11,11])box(x,2.45,z,.72,4.9,.72,silver)
  box(0,10,0,22.2,12.2,26.4,0xa97649,true)
  for(let i=-14;i<=14;i++){
   box(i*.752,10,13.49,.43,12.14,.76,i%3===1?0xf9f4df:0xe6dbba)
   for(let s of [-1,1])box(s*11.37,10,i*.9,.72,12.14,.45,chalk)
  }
  box(0,16.2,0,23.8,.57,27.6,silver,true)
  wall(0,5.3,13.95,18,1.83,0,WHITE,mark('Ngee Ann Kongsi Auditorium','#1b3541','#f2eee2',8))
 })
 at(sports,-.114,()=>{
  campusWing(-31,-58,69,37,17.2,4,2.3)
  campusWing(-24,-18,47,45,16,4,3)
  plane(-3,17.55,-59,11.8,32,0x39b8cf)
  for(const s of [-1,1])box(-3+s*5.9,17.55,-59,.37,.21,33,chalk)
  for(let j=-2;j<=2;j++)plane(-3+j*2,17.6,-59,.11,29,0xc0e7d9)
 })
 at(sports,.647,()=>{
  campusWing(22,3,117,40,16,4,3.66,0xf2f0e9)
  for(let j=0;j<3;j++){
   box(22,4.65+j*4,-21.17,115,1.15,.27,j===2?0xf4a53e:0xb9beb7)
   for(let i=-3;i<=3;i++)box(22+15*i,4.86+j*4,-21.5,11,.81,.75,0x5a8839)
  }
  wall(25,13,-21.9,31,2,PI,WHITE,mark('Stephen Riady Centre','#10375b','#fff9f0',8))
 })
 at(create,.583,()=>{
  campusWing(0,0,70,31.5,62.4,15,2.31,0xced4d0,5.3)
  for(let x=-33;x<=33;x+=6.6)for(const s of [-1,1])box(x,2.6,14*s,.72,5.25,.82,silver)
  box(2,5.1,0,86,.63,44,rail,true)
  for(let i=0;i<4;i++){
   let y=9.4+i*16.64,x=(i%2?-1:1)*16
   for(let s of [-1,1]){
    box(x,y,17.42*s,27,.85,2.42,rail)
    box(x,y+.51,17.42*s,26.2,.69,2.33,0x42783f)
    for(let k=-2;k<=2;k++)rainTree(x+k*5,y+.35,17.52*s,2.35)
   }
  }
  for(let i=-4;i<=4;i++)for(let j=-1;j<=1;j++){
   box(i*9,72.41,j*14,8.67,.19,13.55,0x294958,true)
   box(i*9,69.66,j*14,.19,5.5,.19,silver)
   for(let k=0;k<4;k++)plane(i*9-3.36+k*2.24,72.51,j*14,.07,13.55,0x7fa6b7)
  }
  for(let s of [-1,1])wall(0,65.77,s*17,25,3.73,s===1?0:PI,WHITE,mark('C R E A T E','#1b526b','#f6fcff',8))
 })
 at(museum,.344,()=>{
  campusWing(-2,0,61,40,5.5,1,7)
  const stone=grain('limestone','#c1b89b','#988d7c',12)
  box(0,13.7,0,73,16.2,49,0xb6ad96,true)
  for(let s of [-1,1]){
   wall(0,13.7,24.52*s,73,16.2,0,WHITE,stone,1,9,2)
   wall(36.52*s,13.7,0,49,16.2,PI/2,WHITE,stone,.84,6,2)
   for(let k=0;k<11;k++){
    let x=-30+k*6.13,dx=1.33*S(k*18)
    box(x,13.6,24.76*s,.22,16,.36,0x9a937f)
    if(k===4||k===8)continue
    const a=10+5*S(k*3.67)
    box(x+dx+1.2,21.76-a/2,s*25,2.97,a,.92,0x344f3e)
    wall(x+dx+1.2,21.76-a/2,25.48*s,3.27,a,0,WHITE,turf(),.77,.67,a/4)
   }
  }
  for(let i=-4;i<=4;i++)rainTree(i*7,21.7,22,2.6+S(i))
  wall(0,6.39,26.1,44,2.2,0,WHITE,mark('LEE KONG CHIAN NATURAL HISTORY MUSEUM','#3a4642','#fff7e7',8))
 })
}

// https://heatherwick.com/project/learning-hub-the-hive/
// https://www.ntu.edu.sg/news/detail/art-blooms-on-iconic-sloping-grass-roof-at-ntu-singapore
// https://www.tropicalenvironment.com.sg/nanyang-technological-university
function castConcrete(){
 return mat('mould',()=>surface(256,256,(g,w,h)=>{
  const fill=g.createLinearGradient(0,0,0,h)
  for(let [s,c] of [[0,'#806656'],[.08,'#be9e80'],[.24,'#d9bb9c'],[.63,'#c5a283'],[.9,'#a1866a'],[1,'#635140']])fill.addColorStop(s,c)
  g.fillStyle=fill;g.fillRect(0,0,w,h)
  for(let i=0;i<31;i++){
   for(let k=0;k<256;k++){
    const y=i*8.46+1.23*C(k*T/256+i*.79)+1.2*S(k*T/128+3*i)
    g.fillStyle='#fef2db69';g.fillRect(k,y,1,1.8);g.fillStyle='#633a2877';g.fillRect(k,y+1.7,1,2.25)
    if(((k*971+i*587)%151)<19){g.fillStyle='#3c211d35';g.fillRect(k,y+5,1.1,1.32)}
   }
  }
  for(let i=0;i<3;i++){g.fillStyle='#4c392575';g.fillRect(i*256/3,0,1.4,256)}
 }))
}
function learningHub(){
 const finish=castConcrete(),glaze=mullions()
 const centers=[[23.5,2.1,8.74,8],[16.1,13.86,7.02,7],[7.62,16.97,6.87,8],[-3.42,20.79,7.49,7],[-13.39,18.47,8.32,8],[-22.49,7.7,8.3,7],[-20.58,-4.15,8.21,8],[-13.82,-13.86,8.42,8],[-3.94,-20.52,7.27,7],[7.3,-20.73,8.16,8],[16.41,-15.8,7.42,7],[20.61,-7.71,6.5,8]]
 disk(0,.072,0,24.9,0xd5cabc,0,44,.94)
 // Louvered soffits connect the scooped terraces, leaving a clear central oval.
 const skylight=mat('skylight',()=>surface(64,64,g=>{g.fillStyle='#95cfde77';g.fillRect(0,0,64,64)},4))
 for(let i=0;i<24;i++){
  const a=i*T/24,b=a+T/24,pt=(k,r,y)=>[r*C(k),y,1.05*r*S(k)]
  for(let j=1;j<=8;j++){
   const y=j*3.87,r=15.7+.34*j
   face(pt(a,8,y),pt(a,r,y),pt(b,r,y),pt(b,8,y),0xaba498)
   face(pt(a,r,y),pt(b,r,y),pt(b,r,y-.44),pt(a,r,y-.44),0x937464)
   face(pt(a,r-.21,y+.99),pt(b,r-.21,y+.99),pt(b,r-.21,y),pt(a,r-.21,y),0x526747)
   face(pt(a,8,y+.96),pt(b,8,y+.96),pt(b,8,y),pt(a,8,y),0xbd9270)
  }
  face(pt(a,8.5,31.2),pt(b,8.5,31.2),[0,32.8,0],null,WHITE,skylight)
  if(!(i%2))beam(pt(a,8.5,31.2),[0,32.8,0],.08,silver)
  if(!(i%2))beam(pt(a,15.6,.04),pt(a,11.75,31.26),.55,0xaaa399)
 }
 for(const [idx,[x,z,r,n]] of centers.entries()){
  const a=Math.atan2(z,x),m=16
  const v=(i,rad,y)=>{
   const b=T*i/m,u=1.055*rad*C(b),w=.827*rad*S(b)
   return [x+u*C(a)-w*S(a),y,z+u*S(a)+w*C(a)]
  }
  for(let j=0;j<n;j++){
   const y=3.87*j,bottom=(.72+.035*j)*r,top=bottom+.035*r
   for(let i=0;i<m;i++){
    const c=(i+.5)*T/m
    const shadow=.84+.13*C(c+a+.72)
    const side=(y0,y1,r0,r1,tex,f,u=0,u1=1,v0=0,v1=1)=>{
     const q=(k,r,y,x,z)=>[...v(k,r,y),x,z]
     patch(q(i,r1,y1,u,v0),q(i+1,r1,y1,u1,v0),q(i+1,r0,y0,u1,v1),q(i,r0,y0,u,v1),tex,WHITE,f*shadow)
    }
    if(C(c)>.52&&j!==0||C(c)>.82){
     side(y,y+1.08,bottom-.46,bottom+.19,finish,.91,i*.2,(i+1)*.2,.71,1)
     side(y+1.08,y+3.55,bottom+.19,top+.11,finish,1.09,i*.2,(i+1)*.2,0,.71)
     side(y+3.55,y+3.87,top+.11,top-.46,finish,.72,i*.2,(i+1)*.2,.86,1)
    }else{
     side(y,y+3.87,bottom-.58,top-.58,glaze,1,i*.25,(i+1)*.25)
     if(j>0)side(y,y+1.02,bottom-.43,bottom+.15,finish,.98,i*.23,(i+1)*.23,.67,1)
    }
    if(j===n-1){
     face(v(i,top-.46,y+3.87),v(i+1,top-.46,y+3.87),[x,y+3.87,z],null,0xb2b4a9)
     face(v(i,top-.5,y+4.44),v(i+1,top-.5,y+4.44),v(i+1,top-.46,y+3.84),v(i,top-.46,y+3.84),0xb49578)
    }
   }
  }
  if(idx%2){
   disk(x,n*3.87+.09,z,r*.715,0x5b883b,0,16)
   rainTree(x,n*3.87,z,3.4)
  }else box(x,n*3.87+.39,z,r*.8,.81,r*.61,0xada69c)
 }
 for(const s of [-1,1]){
  box(s===1?-21:0,1.64,s*25.14,10.01,2.18,.53,0x2c404f)
  wall(s===1?-21:0,1.64,s*25.43,9.91,2.15,s===1?0:PI,WHITE,mark('NTU  |  The Hive','#183349','#fcf9ef'))
 }
}
// A curved ribbon is a pair of cubic Bezier edges. Height follows the hill.
// UVs accumulate in metres so the facade panes keep their scale around turns.
function greenWing(a,b,ha,hb,n){
 function pt(path,t){
  let s=1-t
  return [0,1].map(i=>s**3*path[0][i]+3*s*s*t*path[1][i]+3*s*t*t*path[2][i]+t*t*t*path[3][i])
 }
 const w=mullions(),p1=t=>pt(a,t),p2=t=>pt(b,t)
 let offset=[0,0]
 for(let i=0;i<n;i++){
  const t=i/n,u=(i+1)/n,A=p1(t),B=p1(u),D=p2(t),E=p2(u)
  const p=(k,h)=>[k[0],h,k[1]],q=([x,z],h)=>[x,h,z,x/8,z/8]
  patch(q(A,ha(t)),q(B,ha(u)),q(E,hb(u)),q(D,hb(t)),turf(),i%5?0xf4fcdf:0xf0f9d7)
  for(const [j,L,R,h] of [[0,A,B,ha],[1,D,E,hb]]){
   const y=h(t),z=h(u),d=Math.hypot(R[0]-L[0],R[1]-L[1]),s=offset[j]/11.7,e=s+d/11.7
   patch([...p(L,y-.35),s,-(y-.35)/3.83],[...p(R,z-.35),e,-(z-.35)/3.83],[...p(R,0),e,0],[...p(L,0),s,0],w,j?0xdedfe1:WHITE)
   offset[j]+=d
   face(p(L,y+.18),p(R,z+.18),p(R,z-.45),p(L,y-.45),chalk)
   beam(p(L,y+.96),p(R,z+.96),.055,rail)
   beam(p(L,y-.11),p(L,y+.96),.046,silver)
   beam(p(L,.15),p(L,y-.39),.103,ink)
   if(!(i%2))beam(p(L,.3),p(L,y-.42),.135,silver)
   for(let k=3.83;k<Math.min(y,z)-.33;k+=3.83)beam(p(L,k),p(R,k),.1,silver)
  }
  if(i===0)face(p(A,ha(t)),p(D,hb(t)),p(D,0),p(A,0),0xd0d1cd)
  if(i===n-1)face(p(B,ha(u)),p(E,hb(u)),p(E,0),p(B,0),0xc5cfc9)
  for(const r of [.081,.911]){
   const v=(a,b,d)=>[a[0]+(b[0]-a[0])*d,a[1]+(b[1]-a[1])*d]
   const k=(t,d)=>ha(t)+(hb(t)-ha(t))*d+.078
   face(p(v(A,D,r),k(t,r)),p(v(B,E,r),k(u,r)),p(v(B,E,r+.04),k(u,r+.04)),p(v(A,D,r+.04),k(t,r+.04)),0xadb6a5)
  }
 }
}
export function ntu(){
 at(hive,0,learningHub)
 at(adm,0,()=>{
  disk(9,.09,-2,27.31,0xbec4b9,0,52,.65)
  disk(9,.115,-2,26.07,0x539598,0,52,.61)
  for(let i=0;i<9;i++)plane(21+i*.38,.136,-12+i*2,3.42,1.4,0xafa58f)
  greenWing([[-51,75],[-68,0],[36,-96],[91,-22]],[[-27,68],[-51,8],[35,-56],[68,-7]],t=>.7+19.1*S(PI*t)**1.36,t=>.54+18.98*S(PI*t)**1.53,52)
  greenWing([[-69,-4],[-53,48],[36,56],[50,-6]],[[-46,-19],[-48,17],[19,40],[38,-10]],t=>.62+16.29*S(2.1*t)**1.59,t=>.6+15.66*S(2.19*t)**1.6,40)
  greenWing([[12,50],[-55,41],[-56,-34],[.5,-46]],[[13,44],[-26,26],[-34,-24],[1.4,-43.2]],t=>.45+13.2*S(t*PI),t=>.5+13.45*S(t*PI),32)
  for(let i=0;i<3;i++)rainTree(36+12*i,0,-54+S(i*1.6),4.9+1.2*C(i*3))
  // The low point of the third ribbon fronts Nanyang Drive. Detail the
  // curb of the grass roof and the sheltered edge of the glass gallery.
  local(9,0,-43.8,.04,()=>{
   for(let i=0;i<5;i++){
    const x=i*4.1
    pole(x,1.66,-1.35,.106,3.34,silver,9,1)
    box(x+2.05,3.35,.01,4.19,.26,3.8,ink,true)
    box(x+2.05,3.48,-1.87,4.16,.22,.16,silver)
    plane(x+2.05,3.206,-1.14,1.8,.19,0xfff6cf,LIT)
   }
   plane(10.25,.07,-1.1,20.7,4.6,0xc2c5b3)
   for(let j=0;j<3;j++)box(10.4,.15+j*.175,.08+j*.36,20.71,.18,.41,0xb4b8ae)
  })
  wall(44,4.8,13.8,17,2.1,.98,WHITE,mark('ART, DESIGN & MEDIA','#1f303a','#f7fcfa',8))
 })
}

// https://www.sentosa.com.sg/en/things-to-do/attractions/singapore-cable-car/
// https://mountfaberleisure.com/faq and https://en.wikipedia.org/wiki/Singapore_Cable_Car
// The cable alignment follows the mapped pylons. Station elevations are reduced
// for the level terrain, particularly at the top of Mount Faber.
function support(x,z,height,major){
 const n=major?10:4,scale=major?1.9:.77
 const pt=(a,b,j)=>[x+a*scale*(2.62-j/n*1.72),height*j/n,z+b*scale*(2.78-j/n*1.88)]
 for(const a of [-1,1])for(const b of [-1,1]){
  beam(pt(a,b,0),pt(a,b,n),scale*.21,silver)
  for(let j=0;j<n;j++){
   const p=pt(a,b,j)
   beam(p,a*b>0?pt(a,-b,j+1):pt(-a,b,j+1),.086*scale,rail)
   beam(p,pt(a,-b,j),.091*scale,silver)
  }
 }
 box(x,height-.47,z,major?12:6,.68,major?5:6,silver,true)
 for(let k of [-1,1])box(x+(major?4:0)*k,height-.11,z+(major?0:2.6)*k,major?.61:4,.29,major?6:.61,ink)
}
function cableLine(points,major){
 const spacing=major?4:2.59
 const cars=major?0x252f3a:0xe6553e
 for(let i=0;i<points.length;i++){
  const [lon,lat,h,title]=points[i],x=X(lon),z=Z(lat)
  if(!title)support(x,z,h,major)
  else{
   const tr=major?0:1.16
   local(x,0,z,tr,()=>{
    // Elevated transfer hall with opening on the cable axis.
    const w=major?15:10.3
    box(0,h-4.55,0,w,.74,18.5,rail,true)
    box(0,h+2,0,w+2,.57,20,0xe5e3da,true)
    for(const j of [-1,1]){
     for(const k of [-1,1])box(j*(w/2-.68),h*.5,k*7.5,1.26,h+3,1.26,chalk)
     wall(j*w*.5,h-.98,0,18,5.46,PI*.5,WHITE,mullions(),.93,1.4)
     wall(0,h-3.44,j*9.29,w-.2,1.64,j===1?0:PI,WHITE,mark(title,'#264a55','#f7f2d6',8))
    }
    if(i===0||i===points.length-1){
     box(0,(h-5)/2,0,w-3,h-5,9.3,0x526d72)
     for(let j=0;j<h-7;j+=3.61)box(0,j+1.1,0,w-1,.31,10.3,silver)
    }else if(major){
     // The existing Harbourfront Tower 2 roof forms the support.
     box(0,h-7.4,0,w-.45,5.6,15,0x678087)
    }
   })
  }
  if(i===0)continue
  const [ox,oz,oh]=points[i-1],x0=X(ox),z0=Z(oz)
  const dx=x-x0,dz=z-z0,length=Math.hypot(dx,dz),dips=length*.019
  const m=Math.max(2,Math.ceil(length/31))
  for(const j of [-1,1]){
   const p=t=>[x0+t*dx+j*spacing*dz/length,oh+t*(h-oh)-4*t*(1-t)*dips,z0+t*dz-j*spacing*dx/length]
   for(let k=0;k<m;k++)beam(p(k/m),p((k+1)/m),major?.069:.055,ink)
   const num=Math.floor(length/(major?54:42))
   for(let k=0;k<num;k++){
    const [u,y,v]=p((k+.5+j*.132)/num)
    local(u,y,v,-Math.atan2(dx,dz),()=>{
     box(0,-.7,0,.084,1.4,.103,ink)
     box(0,-1.33,0,1.97,.28,2.36,0x253744,true)
     box(0,-2.13,0,1.91,1.54,2.22,0x254053,true)
     box(0,-2.89,0,1.99,.63,2.32,cars,true)
     for(const s of [-1,1]){
      wall(s*.968,-2.18,0,2.19,1.13,PI*.5,WHITE,mullions(),.86,.34,1)
      wall(0,-2.17,1.116*s,1.89,1.12,0,0x658491)
      box(.97*s,-2.16,0,.051,1.23,.058,0x202b36)
     }
    })
   }
  }
 }
}
// Sentosa Express. Twin central guideways follow the causeway and fan out at
// the ends. Highway deck at +4 m. Source https://www.sgtrains.com/train-se.html
// https://www.hitachi.asia/wp-content/uploads/2022/01/20061204b.pdf
function express(){
 const axis=[[-118.8,-479.8],[-93,-483],[-26,-487.2],[-16,-485.6],[-8,-483.2],[-1.5,-479.3],[4.2,-472],[8.2,-465],[10.35,-452],[9.72,-385],[12.43,-338],[12.06,-316],[5.21,-271],[4,-247],[-.99,-50],[-8.9,280],[-11.2,352],[-13.3,369],[-18.7,388],[-26,404],[-37,420],[-54,435],[-73,445.3],[-86,450],[-158,479],[-203,496],[-239,537],[-293,603],[-333,654],[-382,700],[-435,752],[-460,805],[-482,841],[-501,874],[-530,924],[-548,962]]
 const base=[103.82375,1.26077]
 at(base,0,()=>{
  const line=(j,s,y)=>{
   const [x,z]=axis[j],[p,q]=axis[j===0?0:j-1],[u,v]=axis[Math.min(axis.length-1,j+1)]
   const d=Math.hypot(u-p,v-q)
   return [x+(v-q)*s/d,y,z-(u-p)*s/d]
  }
  for(let i=0;i+1<axis.length;i++){
   for(let side of [-1,1]){
    const t=side*1.86
    face(line(i,t-.38,13.27),line(i,t+.38,13.27),line(i+1,t+.38,13.27),line(i+1,t-.38,13.27),0x7b817c)
    face(line(i,t-.38,12.08),line(i,t+.38,12.08),line(i+1,t+.38,12.08),line(i+1,t-.38,12.08),0x636b69)
    for(const j of [-1,1]){
     const k=t+j*.38
     face(line(i,k,12.08),line(i,k,13.27),line(i+1,k,13.27),line(i+1,k,12.08),j>0?0xc6c4b9:0xa69f91)
     beam(line(i,k,12.36),line(i+1,k,12.36),.064,rail)
    }
   }
  }
  let offset=10
  for(let i=0;i<axis.length-1;i++){
   const [x,z]=axis[i],[u,v]=axis[i+1],len=Math.hypot(u-x,v-z)
   for(;offset<len;offset+=30.3){
    const b=z+(v-z)*offset/len,a=x+(u-x)*offset/len
    const gap=b> -245&&b< -70||b>5&&b<411
    const supportX=gap?a+(b>5?-5:0):a
    // Cantilevered portal at the crossover rather than columns on the lanes.
    let px=supportX
    if(b< -460)px=-10
    else if(b> -450&&b< -415)px=a+4
    else if(b> -320&&b<=-245)px=a+21
    else if(b>=-70&&b<=5)px=-24
    else if(b>626&&b<681)px=a+18
    else if(b>=681&&b<701)px=a-3
    else if(b>716&&b<739||b>758&&b<780)px=a+10
    else if(b>900)px=a-10
    if(b< -471&&a< -8)continue
    pole(px,5.45,b,.91,12.2,0xb8bab5,10,1.14)
    box((px+a)/2,11.53,b,Math.abs(px-a)+5.76,1.13,2.33,0xaaa499,true)
    for(const s of [-1,1])beam([px,9.41,b],[a+s*2,11.26,b],.49,0xa8a998)
   }
   offset-=len
  }
  for(const [x,z,a,name] of [[-203,496,.6,'RESORTS  WORLD'],[-477,855,1.05,'IMBIAH'],[-539,946,1.06,'BEACH']]){
   const dx=C(a)*24,dz=S(a)*24
   for(let j of [-1,1]){
    beam([x-dz*.25,15,z-dx*.25],[x+dz*.25,15,z+dx*.25],.35,rail)
    const u=x+j*S(a)*6,v=z+j*C(a)*6
    plane(u,13.92,v,44,4,chalk,0,1,1,PI-a)
    wall(u,14.15,v,44,2,PI-a,rail)
    wall(u,14.15,v+.1,14,1.86,PI-a,WHITE,mark(name,'#224855','#ffffff',8))
    for(const k of [-1,1])box(u+k*dx*.72,15,v-k*dz*.72,.52,8,.52,silver)
   }
   plane(x,18.87,z,47,17,0xdcd6cc,0,1,1,PI-a)
  }
  // Gateway lettering is outside the travel lanes beside the monorail.
  box(39.3,4.32,184,1.65,1.36,27.8,0xeae2cd)
  for(let s of [-1,1])pole(39.3,2.13,184+s*10,.66,5.7,silver,10,1)
  const name=mat('sentosa-logo',()=>surface(512,128,g=>{
   g.font='italic bold 116px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle'
   g.fillStyle='#eb6925';g.fillText('sentosa',256,63,475)
   g.lineWidth=3;g.strokeStyle='#fff2dc';g.strokeText('sentosa',256,63,475)
  },2))
  for(const j of [-1,1])wall(39.3+j*.17,7.67,184,26.8,6.32,j<0?PI/2:-PI/2,WHITE,name)
 })
 const [ax,az]=base
 local(X(ax)-1.86,0,Z(az)-95,-.025,()=>{
  const paint=0xf78a30
  box(0,14.52,0,2.07,1.8,1.5,ink,true)
  for(const s of [-1,1]){
   const z=s*4.875
   box(0,13.59,z,2.48,1.77,9.15,paint,true)
   box(0,15.24,z,2.48,1.61,9.28,0x123849)
   box(0,16.25,z,2.38,.58,9.06,paint)
   box(0,16.7,z,1.65,.38,7.1,rail)
   for(const side of [-1,1]){
    for(let j=-2;j<=2;j++)box(side*1.24,15.24,z+j*1.76,.06,1.7,.095,ink)
    wall(side*1.254,14.25,z,9.13,.08,PI*.5,WHITE,LIT)
    for(let j of [-1,1]){
     const u=z+j*2.84
     box(side*1.254,14.94,u,.06,2.76,1.44,paint)
     for(const k of [-1,1])wall(side*1.29,15.18,u+k*.348,.592,1.4,PI*.5,0x1b3f4c)
    }
    wall(side*1.254,13.79,z,3.39,.57,-side*PI*.5,WHITE,mark('Sentosa Express','#fa8b29','#ffffff',8))
   }
   face([-1.19,16.36,9.31*s],[1.19,16.36,9.31*s],[1.204,14.47,9.74*s],[-1.204,14.47,9.74*s],0x294851)
   box(0,13.69,9.47*s,2.32,1.57,.5,paint)
   for(const j of [-1,1])wall(.77*j,14.08,9.74*s,.56,.18,0,s>0?0xfff6dd:0xee3d29,LIT)
  }
 })
}

// https://www.sentosa.com.sg/en/things-to-do/attractions/skyhelix-sentosa
// https://www.sentosa.com.sg/-/media/sentosa/campaign-jubilee/thesentosastory2023.pdf
function skyHelix(){
 const p=(i,k,r=1.1)=>[r*C(i*T/3+k*.11),k*1.33,r*S(i*T/3+k*.11)]
 disk(0,.12,0,6.2,0x627e87,0,42)
 pole(0,17.5,0,.66,35,0x98aeb4,16,1)
 for(let j=0;j<26;j++)for(let i=0;i<3;i++){
  beam(p(i,j),p(i,j+1),.145,chalk)
  beam(p(i,j),p(i+1,j+1),.105,0x8eb6bf)
  beam(p(i,j,1.21),p(i,j+1,1.21),.037,0x79dbeb,LIT)
 }
 const y=28.5
 pole(0,y,0,3.1,.91,0x416874,40,1)
 disk(0,y+.47,0,3.12,0x95c2c4,0,40)
 for(let s of [-1,1])pole(0,y+s*.36,0,3.16,.087,0x93f2ff,40,1)
 for(let i=0;i<16;i++){
  const a=T*i/16
  const v=(k,r,h)=>[S(k)*r,y+h,C(k)*r]
  beam(v(a,2.5,.61),v(a,3.91,.36),.11,0x8da5aa)
  face(v(a-.112,3.43,.47),v(a+.112,3.43,.47),v(a+.098,4.07,.47),v(a-.098,4.07,.47),0x355465)
  face(v(a-.11,3.43,.47),v(a+.11,3.43,.47),v(a+.11,3.28,1.54),v(a-.11,3.28,1.54),0x273948)
  for(let s of [-1,1])beam(v(a+.105*s,3.35,1.04),v(a+.105*s,4,.82),.05,chalk)
  beam(v(a-.12,1.37,4.1),v(a,3.4,3.68),.087,chalk)
  face(v(a,1.36,4.1),v(a+.37,1.36,4.1),v(a+.37,3.39,3.71),v(a,3.39,3.71),0x7fa3ac)
 }
 wall(0,1.19,5.3,8.62,1.96,0,WHITE,mark('SkyHelix Sentosa','#1b6677','#e3faff'))
}
function coconut(x,z,h){
 const k=x+z*13,dx=S(k)*.13*h,dz=C(k)*.09*h
 for(let j=0;j<4;j++){
  const pt=t=>[x+dx*t*t,t*h,z+dz*t*t]
  beam(pt(j/4),pt((j+1)/4),.2-j*.028,j%2?0x866446:0x7e583d)
 }
 for(let i=0;i<9;i++){
  const a=k+i*2.4,r=h*(.33+.075*S(i*7))
  const p=(t,s)=>[x+dx+C(a)*r*t-S(a)*r*s,h+r*(1.1*t-(1.19+.26*C(i*2.11))*t*t)-.44*Math.abs(s),z+dz+S(a)*r*t+C(a)*r*s]
  const col=[0x567d2d,0x36713c,0x629736,0x678d31][i%4]
  const s=.106
  face(p(0,0),p(.38,s),p(.8,s*.71),p(.86,0),col)
  face(p(0,0),p(.38,-s),p(.8,-s*.71),p(.86,0),col,0,.8)
  face(p(.8,-s*.71),p(.8,s*.71),p(1,0),null,col,0,.85)
 }
}
function palawan(){
 at([103.8217549,1.2483848],.79,()=>{
  const length=90,half=length*.5
  const deck=z=>.114+.63*(1-(Math.abs(z)/half)**2),cable=z=>1.99+3.14*(z/half)**2
  for(let j=0;j<180;j++){
   const z=j*.5-half
   plane(0,deck(z),z,1.97,.489,j%3===0?0xb78a5c:0x9e7750)
  }
  for(let s of [-1,1]){
   for(let k of [-1,1]){
    pole(s*1.23,2.72,half*k,.21,5.84,0x664535,8,.93)
    pole(s*1.23,5.57,half*k,.238,.43,0x9b6744,8,1)
    box(0,4.88,half*k,2.59,.22,.23,oak)
   }
   for(let j=0;j<36;j++){
    const a=j*2.5-half,b=a+2.5,h=t=>[s*1.22,cable(t),t]
    beam(h(a),h(b),.073,0x644734)
    beam(h(a),[s*.95,deck(a)-.1,a],.031,0x7b5e48)
    for(const y of [-.1,.58,1.11])beam([.98*s,deck(a)+y,a],[.98*s,deck(b)+y,b],.056,0x795338)
    beam([.98*s,deck(a),a],[.98*s,deck(b)+1.1,b],.031,0x936239)
    beam([.98*s,deck(b),b],[.98*s,deck(a)+1.1,a],.031,0x936239)
   }
  }
  wall(0,4.18,-45.14,4.9,1.21,PI,WHITE,mark('PALAWAN','#78543c','#fff4d7'))
 })
 at(lookout,.678,()=>{
  const thatch=grain('thatch','#ae814c','#7c513a',3)
  for(let x of [-10.39,10.39]){
   for(let i=0;i<3;i++){
    box(x,1.06+3.65*i,0,9.19,.26,9.19,0xaa7350,true)
    for(let s of [-1,1]){
     for(let h of [1.59,2.12]){
      box(x,h+3.65*i,4.44*s,8.91,.117,.125,0x614630)
      box(x+4.44*s,h+3.65*i,0,.125,.117,8.91,0x614630)
     }
     for(let j=0;j<=6;j++){
      const t=j*1.46-4.38
      box(x+t,1.64+3.65*i,4.43*s,.104,1.12,.107,oak)
      box(x+4.43*s,1.64+3.65*i,t,.104,1.12,.105,oak)
     }
    }
   }
   for(const s of [-1,1])for(const k of [-1,1]){
    box(x+4*s,5.62,4*k,.37,11.6,.37,0x744e36)
    face([x+5.91*s,11.54,5.91*k],[x-5.91*k,11.54,5.91*s],[x,15.28,0],null,WHITE,thatch,.91+.08*k,3,1)
   }
   for(let i=0;i<18;i++)box(x-3+i*.34,1.15+i*.202,-1, .38,.18,2.7,0xc79663)
   pole(x,15.5,0,.16,1.98,0x765039,6,.48)
  }
  box(0,4.67,0,12,.4,2.34,oak,true)
  for(const s of [-1,1])box(0,5.73,s*1.04,12,.14,.14,0x64432f)
  for(let j=-5;j<=5;j++)for(let k of [-1,1])box(j,5.16,k*1.04,.107,1.04,.112,0x5c412c)
  wall(0,4.02,-1.2,11.8,1.44,PI,WHITE,mark('Southernmost Point','#5a4134','#fee3b5',8))
 })
 at([103.821849,1.248811],0,()=>{
  for(const [x,z] of [[-49,-89],[-27,-61],[-7,-28],[2,-27],[19,2],[51,21],[58,48],[91,52],[107,67],[132,74],[161,93],[179,104],[202,119],[249,160]])coconut(x,z,8+2*S(x*23))
  for(let j=0;j<10;j++){
   let x=58+j*9,z=64+S(j*.68)*6+j*1.35
   pole(x,1.37,z,.058,2.76,oak,6,1)
   for(let i=0;i<12;i++){
    const p=k=>[x+2.12*C(k*T/12),2.21,z+2.12*S(k*T/12)]
    face(p(i),p(i+1),[x,2.83,z],null,i%2?0xfcf4d5:j%2?0xd95b3d:0x32899a)
   }
   for(let s of [-1,1]){
    box(x+s,.19,z+1.59,.71,.29,1.85,0xe8d8ab)
    box(x+s,.51,z+.98,.71,.42,.39,chalk)
   }
  }
 })
}
export function sentosa(){
 express()
 cableLine([[103.8176818,1.2555875,23,'SENTOSA'],[103.8180538,1.259786,88],[103.8186924,1.2644854,69,'HARBOURFRONT'],[103.8191513,1.2684786,80],[103.8194592,1.2711516,24,'MOUNT FABER']],true)
 cableLine([[103.8187713,1.254123,14,'MERLION'],[103.818458,1.2542772,19],[103.8179874,1.2544867,25],[103.817389,1.254765,24],[103.8167759,1.2550487,16,'IMBIAH LOOKOUT'],[103.8159077,1.2553994,23],[103.8156186,1.2555183,24],[103.812788,1.2566704,29],[103.8124729,1.2567933,27],[103.811429,1.2572088,12,'SILOSO POINT']],false)
 at(helix,0,skyHelix)
 palawan()
}
