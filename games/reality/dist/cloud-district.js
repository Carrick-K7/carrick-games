// Local model in metres. Three mushroom galleries frame an open public passage.
// The assembly shares the same local coordinates for stairs, railings and the map.
import {zone,local,plane,patch,wall,box,face,pole,WHITE,shadow,PI,S,C,T,clamp} from './geo.js'
import {materials,surface,LIT} from './render.js'
import {mats,trees,txt,rect,label} from './paint.js'
import {addPaving} from './paving.js'
const {hypot,round,abs,min,max,ceil}=Math
const silver=0xd6dedf,ivory=0xebeae3,dark=0x273b44,wood=0xb87f4e,amber=0xffdfaa,deck=7.56
const info=new Map(),cyan=0x8fe6ff
const sign=(name,sub='',bg='#1d3540',fg='#fffaee',aspect=4)=>{
 const key=name+sub+bg
 if(!info.has(key))info.set(key,label(name,bg,fg,aspect,sub,2))
 return info.get(key)
}
function span(a,b,r,col,tex=0,n=5){
 const [x,y,z]=a,u=b[0]-x,v=b[1]-y,w=b[2]-z,d=hypot(u,w),l=hypot(d,v)
 if(l<.001)return
 const i=d?w/d:1,k=d?-u/d:0
 const p=(t,m)=>[t[0]+r*(C(m)*i+S(m)*v*k/l),t[1]+r*S(m)*d/l,t[2]+r*(C(m)*k-S(m)*v*i/l)]
 for(let j=0;j<n;j++){
  const f=j*T/n,g=(j+1)*T/n
  face(p(a,f),p(a,g),p(b,g),p(b,f),col,tex,tex?1:.88+.11*C(f))
 }
}
function band(x,y,z,r,depth,h,col,tex=0,N=40,lo=0,hi=T,ratio=1){
 const p=(a,i,j)=>[x+(r+i)*S(a),y+j,z+(r+i)*C(a)*ratio]
 for(let j=0;j<N;j++){
  const a=lo+(hi-lo)*j/N,b=lo+(hi-lo)*(j+1)/N
  if(depth)face(p(a,0,h),p(b,0,h),p(b,-depth,h),p(a,-depth,h),col,tex)
  if(h){
   face(p(a,0,0),p(a,0,h),p(b,0,h),p(b,0,0),col,tex,tex?1:.84+.12*C(a-.5))
   if(depth&&depth<r)face(p(a,-depth,0),p(a,-depth,h),p(b,-depth,h),p(b,-depth,0),col,tex,.8)
  }
 }
}
const galleries=[[-261.9,-3745.8,14.54,3.85],[-246.3,-3757.4,11.82,3.22],[-231.05,-3767.62,10.7,2.7]]
export function pavilion(t,obstacle,art){
 const screen=surface(512,256,(g,w,h)=>{
  const glass=g.createLinearGradient(0,0,0,h)
  for(const [v,c] of [[0,'#598299'],[.33,'#7a9ea6'],[.46,'#374f5e'],[.73,'#1a3442'],[1,'#729297']])glass.addColorStop(v,c)
  rect(g,glass,0,0,w,h)
  for(let j=0;j<20;j++){
   const x=j*25.6
   rect(g,j%5===0?'#d7ecf42e':'#0a182c28',x,0,26,256)
   rect(g,'#223744',x,0,2,256);rect(g,'#b1ced6',x+2,0,1,256)
   rect(g,'#efdcb69a',x+6,21,17,2)
   rect(g,'#f5edd64c',x+5,92,18,96)
  }
  rect(g,'#32454b',0,182,w,3)
 },8)
 const canopy=(x,z,r,h,i)=>{
  zone(x,z,870)
  const m=4.84,k=m+h,n=48
  // The cores alone are solid at ground level. Circular soffits and
  // deep overhangs are visible looking up from the public plaza.
  const ring=(a,t,y)=>[x+C(a)*t,y,z+S(a)*t]
  obstacle(Array.from({length:18},(_,j)=>{const [a,,b]=ring(j*T/18,r*.326,0);return [a,b]}),k,1560810227)
  for(let j=0;j<n;j++){
   const a=T*j/n,b=T*(j+1)/n
   const strip=(r1,y1,r2,y2,c,tx=0,shade=1)=>face(ring(a,r1,y1),ring(b,r1,y1),ring(b,r2,y2),ring(a,r2,y2),c,tx,shade)
   strip(.327*r,0,.327*r,m-.38,j%3?0x4c6067:0x68808a,0,.87+.13*S(a))
   strip(.32*r,m-.38,r-.42,m-.16,0xb3aa92,0,j%3?.97:.87)
   strip(r-.42,m-.16,r+.08,m+.49,ivory)
   strip(r+.09,m+.12,r+.09,m+.2,amber,LIT)
   const p=(t,y,u,v)=>[...ring(t,r,y),u,v]
   patch(p(a,k,j/16,0),p(b,k,(j+1)/16,0),p(b,m+.49,(j+1)/16,1),p(a,m+.49,j/16,1),screen,WHITE,.81+.18*C(a-1))
   strip(r+.14,k-.13,r+.14,k+.53,0xf0f0ec)
   strip(r+.17,k+.13,r+.17,k+.19,0xffe1b1,LIT)
   strip(r+.14,k+.53,r*.344,k+.53,0xcfcebf)
   strip(r*.35,k+.53,r*.348,k+.78,ivory)
   strip(r*.348,k+.78,.0,k+.35,0x69a7b4,0)
   const [u,,v]=ring(a,r+.02,m)
   pole(u,(k+m)/2,v,.061,k-m,silver,5,1)
   if(j%2===0){
    const [cu,,cv]=ring(a,r*.327+.051,0)
    pole(cu,2.21,cv,.068,4.42,j%4?0x93a3a2:0x9f9278,5,1)
   }
   if(j%2===0)span(ring(a,r*.342,k+.8),ring(a,0,k+.39),.045,ivory)
   if(j%3===0)span(ring(a,r*.36,m-.42),ring(a,r*.9,m-.22),.029,amber,LIT)
  }
  band(x,0,z,r*.33,r*.33,.2,dark)
  band(x,m-.24,z,r*.82,.113,0,amber,LIT)
  shadow(x+2,z-2,r*1.81,r*1.73,.87)
  const a=i===0?2.57:.25
  local(x,0,z,a,()=>{
   wall(0,1.84,r*.321,4.6,3.56,0,WHITE,art.door)
   box(0,3.84,r*.313,5.3,.23,1.3,ivory,true)
   if(i===0){
    wall(0,3.35,r*.352,4.2,.67,0,WHITE,sign('天安云谷科技艺术会馆','PAVILION C','#273d43','#fff7e0',8))
    wall(0,1.76,r*.348,1.16,2.52,0,WHITE,sign('云亭','PAVILION C','#aa3b27','#fff3eb',1))
   }
  })
 }
 for(let j=0;j<3;j++){
  const [x,z,r]=galleries[j];canopy(x,z,r,6.18+(j===1?.12:0),j)
 }
}
export const theatre=[-337,-3710]
export function auditoriumFloor(x,z,last){
 const u=x-theatre[0],v=z-theatre[1],d=hypot(u,v/.78),a=Math.atan2(u,v/.78)
 if(last>2.81)return
 if(abs(a)>1.26||d>27.2)return last>.47&&last<2.5&&d<27.4?null:undefined
 if(d<9.5)return .139
 if(d<11.24)return .061
 // Two radial aisles climb the seating in half-risers.
 if(d<24.08){
  const row=Math.floor((d-11.24)/1.07),inRow=(d-11.24)/1.07-row
  if(abs(a)>.094&&abs(abs(a)-.81)>.068&&inRow>.67)return null
  const y=.047+.18*(row+Number(inRow>.58))
  return abs(last-y)<.36?y:null
 }
 return last>.44?null:undefined
}
function auditorium(env,art,tree){
 const [x,z]=theatre
 zone(x,z,850)
 const o=(u,y,v)=>[x+u,y,z+v]
 const pt=(r,a,h=0)=>o(r*S(a),h,r*C(a)*.78)
 const arc=(r,d,y,h,c,t=0,a=-1.26,b=1.26,n=44)=>band(x,y,z,r,d,h,c,t,n,a,b,.78)
 arc(11.4,11.4,.021,.024,0x81aea9,0,-PI,PI,64)
 arc(11.1,11.1,.047,0,0x478698,0,-PI,PI,64)
 for(let k=0;k<10;k++)arc(10.6-k*.35,.063,.056,.004,0x86b5bb,0,-2.14,2.14)
 arc(11.23,.16,.059,.095,ivory,0,-PI,PI,64)
 arc(9.43,9.43,.06,.074,0xb8a786,0,-PI,PI,64)
 for(let j=-8;j<=8;j++){
  const a=j*1.03,d=Math.sqrt(9.28**2-a*a)*.78
  plane(x+a,.139,z,1.005,d*2,0xc7ae8e)
 }
 for(let row=0;row<12;row++){
  const r=11.24+1.07*row,y=.047+.18*row
  arc(r+1.075,1.11,y,.18,0xbeb8a9)
  arc(r+.126,.113,y+.19,0,amber,LIT)
  for(const [a,b] of [[-1.255,-.874],[-.735,-.104],[.104,.735],[.874,1.255]]){
   const n=ceil((b-a)*13)
   arc(r+1.06,.372,y+.19,.266,0x88705a,0,a,b,n)
   arc(r+1.078,.424,y+.46,.061,wood,0,a,b,n)
   arc(r+.672,.033,y+.235,.052,amber,LIT,a,b,n)
  }
 }
 for(let j=0;j<10;j++){
  const a=1.6+j*.323,[u,,v]=pt(12.6,a);tree(u,.14,v,7.2+j%3,1)
  if(!env.hits(u,v,1))env.solid(u,v,.48,.48,4)
 }
 // Curved tensile fabric and V columns. Soft lavender transmitted light
 // beneath the white fabric contrasts with the warmer seating nosings.
 const textile=surface(256,128,g=>{
  const t=g.createLinearGradient(0,0,0,128)
  for(const [k,c] of [[0,'#fbfbfc'],[.5,'#f7f5fa'],[1,'#afbdd9']])t.addColorStop(k,c)
  rect(g,t,0,0,256,128)
  for(let i=0;i<16;i++)rect(g,'#8891ad20',16*i,0,1,128)
 })
 materials[textile].night=surface(256,128,g=>{
  const t=g.createLinearGradient(0,0,0,128)
  for(const [k,c] of [[0,'#ffd4df'],[.25,'#e7b6e8'],[.71,'#ae9bd8'],[1,'#707da6']])t.addColorStop(k,c)
  rect(g,t,0,0,256,128)
 },2)
 const sail=(cx,cz,rx,rz,rot,ht,phase)=>{
  const p=(a,r)=>{
   const l=1+.103*S(a*3+phase),u=rx*C(a)*r*l,v=rz*S(a)*r*l
   return o(cx+u*C(rot)-v*S(rot),ht-1.21*(1-r*r)+1.48*r*r*C(3*a+phase)+.12*v,cz+v*C(rot)+u*S(rot))
  }
  for(let j=0;j<48;j++){
   const a=j*T/48,b=(j+1)*T/48
   for(let k=0;k<5;k++){
    const q=(a,r)=>[...p(a,r),.5+C(a)*r*.49,.5+S(a)*r*.49]
    patch(q(a,k/5),q(b,k/5),q(b,(k+1)/5),q(a,(k+1)/5),textile,WHITE,.94+.06*C(a))
   }
   span(p(a,1),p(b,1),.122,ivory)
   if(j%4===0)for(let k=0;k<4;k++)span(p(a,k*.25),p(a,k*.25+.25),.062,silver)
  }
  for(let i=0;i<3;i++){
   const a=(i*2*PI-phase+PI)/3
   const base=p(a,.73);base[1]=.07
   span(base,p(a,1),.136,ivory,0,7)
   span(base,p(a,.5),.083,silver)
   if(!env.road(base[0],base[2],-.4))env.solid(base[0],base[2],.34,.34,4)
  }
 }
 sail(-.8,-2.6,11.9,6.72,.09,9.18,.94)
 sail(-10.1,-.7,6.66,5.2,-.65,7.17,.52)
 sail(8.9,.28,6.53,5.64,.91,7.62,1.91)
 box(x,2.07,z-5.41,10.45,3.92,.42,dark)
 wall(x,2.09,z-5.185,10.17,3.5,0,WHITE,sign('水 云 间 剧 场','TIAN AN CLOUD PARK','#233447','#f2e2bc'))
 env.solid(x,z-5.41,10.45,.44,4)
 for(let i=-4;i<=4;i++)plane(x+i*1.13,.151,z-3,.63,.34,amber,LIT)
 for(let s of [-1,1]){
  box(x+s*5.77,.61,z-3.13,.82,.96,.81,0x253039)
  pole(x+s*6.13,2.87,z-2.31,.071,5.85,0x343438,6,1)
  for(let i=0;i<3;i++)box(x+s*6.13,5.36-i*.53,z-1.9,.6,.49,.73,0x303340)
 }
}

// Union of terraces. Edges are derived once for both the rail mesh and the
// walking guard. Leave the service tunnel, taxi drop-off and four stairs clear.
export const decks=[
 [-252,-3574,-121,-3535],[-252,-3586,-193,-3574],[-167,-3586,-105,-3574],
 [-227,-3535,-210,-3526],[-252,-3540,-235,-3526],[-295,-3539,-252,-3526],
 [-121,-3551,-90,-3547],[-100,-3547,-77,-3530],[-121,-3537,-100,-3530],
 [-218,-3628,-196,-3586],[-236,-3648,-187,-3627],[-196,-3638,-154,-3618],[-199,-3652,-182,-3637],[-187,-3665,-154,-3638],
 [-156,-3615,-105,-3586],[-105,-3669,-94,-3574],[-94,-3589,-34,-3575],
 [-161,-3694,-25,-3661],[-161,-3708,-118,-3694],[-189,-3716,-152,-3690],
 [-272,-3585,-252,-3576],[-331,-3585,-272,-3576],[-331,-3621,-300,-3585],
 [-315,-3647,-300,-3619],[-396,-3619,-331,-3606],[-396,-3676,-383,-3619],
 [-408,-3676,-396,-3659],[-391,-3686,-319,-3673],
 [-396,-3606,-386,-3542],[-401,-3550,-365,-3537],[-366,-3541,-355,-3496],
 [-401,-3499,-366,-3484],
]
export const stairs=[[-252,-3569,-1],[-121,-3542,1],[-94,-3650,1],[-408,-3667,-1],[-366,-3518,-1]]
const insideDeck=(x,z)=>decks.some(([l,t,r,b])=>x>=l&&x<=r&&z>=t&&z<=b)
export const onDeck=(x,z,margin=.36)=>insideDeck(x-margin,z)&&insideDeck(x+margin,z)&&insideDeck(x,z-margin)&&insideDeck(x,z+margin)
const edges=[]
for(const [l,t,r,b] of decks)for(const s of [-1,1])for(const v of [0,1]){
 const len=v?b-t:r-l,x=v?s<0?l:r:l,z=v?t:s<0?t:b
 let from=-1
 for(let i=0;i<=len;i++){
  const u=x+(v?0:i+.5),d=z+(v?i+.5:0)
  const exposed=i<len&&!insideDeck(u+(v?s*.02:0),d+(v?0:s*.02))&&
    !stairs.some(([edge,cz,dir])=>abs(u-edge)<.04&&abs(d-cz)<4.02)
  if(exposed&&from===-1)from=i
  if(!exposed&&from>=0){
   edges.push(v?[x,z+from,x,z+i]:[x+from,z,x+i,z]);from=-1
  }
 }
}
export function terraceMesh(env,{slab,rail,stair}){
 const {road,hits,solid}=env
 for(const [l,t,r,b] of decks)slab(l,t,r,b)
 for(const e of edges)rail(...e)
 for(const [x,z,s] of stairs)stair(x,z,s,solid)
 const columns=[]
 for(const [l,t,r,b] of decks.slice(1)){
  const nx=max(1,round((r-l)/13.9)),nz=max(1,round((b-t)/12.7))
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
   const x=l+(i+.5)*(r-l)/nx,z=t+(j+.5)*(b-t)/nz
   if(z>-3591&&z<-3570&&x>-95||road(x,z,-2)||hits(x,z,2.22)||columns.some(([u,v])=>hypot(x-u,z-v)<7.7))continue
   if(x>-89&&x<-25&&z<-3660||x>-223&&x<-194&&z<-3586||x>-400&&x<-338&&z>-3619&&z<-3597||x>-152&&x<-25&&z<-3680||z<-3670&&x<-300)continue
   zone(x,z,465)
   columns.push([x,z])
   pole(x,3.17,z,.56,6.36,0x9babb1,12,1)
   pole(x,.425,z,.67,.88,dark,12,1)
   pole(x,5.89,z,.56,1.1,0x98acb3,12,3.3)
   band(x,5.88,z,1.37,.13,.051,0xffe3ab,LIT,16)
   solid(x,z,1.21,1.21,6.43)
   for(const s of [-1,1])plane(x+2*s,6.282,z,.145,3.1,amber,LIT)
  }
 }
 // Cantilever over the double-height shopping arcade.
 for(let x of [-145,-130,-117,-104,-90,-81.9,-66.1,-51.5,-38,-25.5]){
  const z=-3673
  zone(x,z,530)
  if(!hits(x,z,.78)){
   pole(x,3.16,z,.4,6.35,0xafa69a,8,1)
   solid(x,z,.82,.82,6.35)
   for(let side of [-1,1])span([x,4.61,z],[x+side*2.74,6.36,z],.138,silver)
  }
  for(let v=0;v<3;v++)plane(x,6.32,z-2-v*3.1,6.3,.127,0xffe2ae,LIT)
 }
}
function lounge(x,y,z,c,env,beds){
 zone(x,z,310)
 const table=(x,y,z,r,h)=>{
  pole(x,y+h*.5,z,.063,h,dark,6,1)
  band(x,y+h,z,r,r,.075,c,0,9)
 }
 table(x,y,z,.76,.73)
 for(let i=0;i<4;i++){
  const a=i*PI/2,u=x+C(a)*1.15,v=z+S(a)*1.15
  table(u,y,v,.316,.41)
  band(u,y+.45,v,.342,.051,.45,c,0,6,.52-a,2.59-a)
 }
 pole(x,y+1.61,z,.045,3.22,dark,6,1)
 for(let j=0;j<10;j++){
  const p=(a,h)=>[x+C(a)*2.31,y+h,z+S(a)*2.31],a=T*j/10,b=a+T/10
  face([x,y+3.42,z],p(a,2.69),p(b,2.69),null,c,0,.91+.085*C(a))
  face(p(a,2.69),p(a,2.53),p(b,2.53),p(b,2.69),c,0,.82)
  span([x,y+3.34,z],p(a,2.645),.022,0x7a6853)
 }
 if(y)beds.push([x,z,2.59,2.59])
 else env.solid(x,z,2.6,2.6,1.16)
}
function parasol(x,y,z,h,r){
 zone(x,z,560)
 pole(x,y+h*.31,z,.16,h*.62,ivory,8,1)
 for(let j=0;j<12;j++){
  const p=(a,l)=>[x+r*l*C(a),y+h*(.55+.45*(1-(1-l)**2))+.52*l*C(a*3),z+r*l*S(a)]
  const a=j*T/12,b=a+T/12
  for(let k=0;k<4;k++){
   const v=k/4,u=v+.25
   face(p(a,v),p(a,u),p(b,u),p(b,v),ivory,0,.92+.075*C(a))
   span(p(a,v),p(a,u),.066,silver)
  }
  span(p(a,1),p(b,1),.055,amber,LIT)
  span([x,y+h*.41,z],p(a,.66),.064,ivory)
 }
}
function rooftopPool(x,y,z,w,d,a,art){
 zone(x,z,800)
 local(x,y,z,a,()=>{
  box(0,.23,0,w+3,.45,d+2.2,0xb18363)
  box(0,.5,0,w+.55,.14,d+.49,ivory)
  plane(0,.59,0,w,d,0x42afbd)
  for(let i=-2;i<=2;i++){
   plane(0,.604,i*d/5,w-.9,.086,0x20869c)
   if(i!==2)for(let j=-4;j<=4;j++)plane(j*w/9,.64,(i+.5)*d/5,w/9,.09,j%2?ivory:0x228fa1)
  }
  for(let k=-4;k<=4;k++){
   plane(k*w/9,.617,S(k)*d*.19,.13,d*.47,0x83d4cc)
   box(k*2.55,.68,d*.5+.73,1.91,.24,.56,0xeae6d6)
  }
  for(let s of [-1,1]){
   box(0,1.53,s*(d/2+1),w+3,.078,.09,silver)
   wall(0,.96,s*(d/2+1),w+3,1.06,0,WHITE,art.glassRail)
  }
 })
}
export function officeDetails(t,x,z,base,art){
 const {index,h}=t
 if(index===11){
  rooftopPool(x,h+.02,z,24.7,8.45,0,art)
  zone(x,z,870)
  const floral=surface(512,256,(g,w,h)=>{
   rect(g,'#243e51',0,0,w,h)
   for(const [u,v,r,c] of [[58,78,49,'#e9f3ee'],[315,27,92,'#ecc04b'],[426,182,80,'#f4ece0'],[176,177,88,'#e15038'],[500,14,55,'#4493cc'],[17,241,73,'#eba936']]){
    g.save();g.translate(u,v);g.rotate(u)
    for(let j=0;j<9;j++){
     g.rotate(T/9);g.beginPath();g.ellipse(r*.6,0,r*.51,r*.19,0,0,T);g.fillStyle=c;g.fill()
    }
    g.beginPath();g.arc(0,0,r*.23,0,T);g.fillStyle='#152e46';g.fill();g.restore()
   }
   for(let i=0;i<32;i++)rect(g,'#20324562',i*16,0,1.1,256)
  })
  wall(x,8.84,z+10.27,43.1,5.92,0,WHITE,floral)
  wall(x-18,9.02,z+10.43,4.85,3.27,0,WHITE,sign('8栋','CLOUD PARK','#1e3447','#f1fbff',2))
  for(const s of [-1,1]){
   const id=sign('曼 哈 顿','MANHATTAN HOTEL','#182e3c','#ffdfad')
   wall(x,h-6.2,z+s*9.8,19.2,4.8,s>0?0:PI,WHITE,id)
   wall(x,h-29.6,z+s*9.7,16.1,3.61,s>0?0:PI,WHITE,sign('云谷星寓 PLUS','CLOUD PARK','#1b3943','#fff6e1'))
   for(let j=-3;j<=3;j++)wall(x+5.43*j,base+(h-base)*.5,z+s*9.45,.145,h-base,0,amber,LIT)
  }
 }
 if(index===9)rooftopPool(-406.9,base,-3516.5,25.1,7.75,PI/2,art)
}
function litPortal(x,y,z,a,w,n,en,c,env,beds){
 zone(x,z,448)
 local(x,y,z,a,()=>{
  box(0,2,-.31,w,4,.52,dark)
  wall(0,1.6,0,w-.4,3.18,0,WHITE,env.art.door)
  box(0,3.58,.21,w+.1,1.01,.74,c,true)
  wall(0,3.58,.601,min(9,w-.21),.952,0,WHITE,sign(n,en,'#'+c.toString(16).padStart(6,'0'),'#fff5dc',8))
  for(let s of [-1,1])box(s*(w*.5-.14),1.6,.02,.28,3.2,.4,c)
  for(let j=-3;j<=3;j++)plane(j*w/8,3.057,.46,.44,.099,amber,LIT)
 })
 if(y===deck)beds.push([x,z,abs(C(a))>.7?w:1,abs(C(a))>.7?1:w])
 else if(y===0)env.solid(x,z,w,.81,4,a)
}
export function terraceIcons(env,beds,tree,plant){
 const {art,solid,road,hits}=env
 for(let [x,z,c] of [[-149,-3601,0x186052],[-141,-3601,0x1d5141],[-118,-3600,0xeabe79],[-217.2,-3578,0xb44133],[-42,-3671,0xeaca94],[-55,-3671,0x9c3d2c],[-81,-3671,0xdab283],[-135,-3674,0x714d36]])lounge(x,deck,z,c,env,beds)
 for(const [x,z,c] of [[-392,-3540,0x282e35],[-392,-3503.7,0x943632],[-425,-3626,0x374743],[-433,-3626,0x43464a]])lounge(x,0,z,c,env,beds)
 for(const [x,z,w,d] of [[-150,-3586,3,9.2],[-133,-3583,6,2.55],[-111,-3598,2.4,12.2],[-232,-3636,3.5,8.8],[-222,-3634,4,4],[-172,-3620,12.2,2.1],[-65,-3665,6,3.6],[-292,-3580,9,2.3],[-122,-3659,12,2.15],[-333,-3616,3.4,3.4],[-376,-3542,6,3.2],[-362,-3505,3.6,7.3]]){
  if(!onDeck(x,z))continue
  zone(x,z,465);plant(x,deck,z,w,d);tree(x,deck+.54,z,5.36+1.21*C(z*47),1)
  beds.push([x,z,w,d])
 }
 for(const [x,z,r] of [[-241,-3554.4,5.73],[-130,-3555.3,5.37],[-118,-3586,5.98],[-144,-3683,6.1],[-334,-3611,4.85],[-360,-3536,5.1]]){
  parasol(x,deck,z,6.52,r);beds.push([x,z,.53,.53])
 }
 const call=(...v)=>litPortal(...v,env,beds)
 call(-220,0,-3528.65,PI,16.48,'龙岗区行政服务天安云谷分中心','LONGGANG ADMINISTRATIVE SERVICE',0x124383)
 call(-197.41,deck,-3645.85,0,9.56,'纵横国际影城   ↑ 3F','C302 – C303   /   CINEMA',0x302834)
 call(-128,0,-3747.46,0,14,'星耀剧场   ↑ 3F','STAR THEATRE',0x352739)
 call(-179.8,deck,-3568.91,0,17.2,'天 安 云 谷','TIAN AN CLOUD PARK',0x22343b)
 call(-444.7,0,-3635.62,0,16.3,'星廷曼哈顿酒店','MANHATTAN HOTEL   /   8',0x252a33)
 call(-248.26,deck,-3584.73,0,7.22,'少儿分馆   ↑ 3F','乐读书房   /   301',0x194a5a)
 // Two LED panels frame the first-phase pedestrian route.
 for(let k=0;k<2;k++){
  const screen=surface(512,256,(g,w,h)=>{
   const t=g.createLinearGradient(0,0,w,h);t.addColorStop(0,k?'#345784':'#084b53');t.addColorStop(1,k?'#c4778a':'#388daa');rect(g,t,0,0,w,h)
   for(let j=0;j<34;j++){g.strokeStyle='#defbff5a';g.lineWidth=1.65;g.beginPath();g.ellipse(390,172-j*1.47,71+j*3.2,43+j*1.54,-.51,0,T);g.stroke()}
   txt(g,k?'云亭':'天安云谷',147,113,54,'#fff8ed',232,700)
   txt(g,k?'PAVILION C':'TIAN AN CLOUD PARK',146,174,18,'#fff9ef',232,600)
  },2)
  const x=k?-174.1:-186.07
  box(x,15.28,-3569.39,11.74,5.8,.61,dark)
  wall(x,15.28,-3569.04,11.36,5.47,0,WHITE,screen)
 }
}
function granite(x,z,w,d,art){
 zone(x,z,610)
 plane(x,.011,z,w,d,WHITE,art.floor,w/7.2,d/7.2)
 addPaving([[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]],.011)
}
export function districtGround(env,tree,plant){
 const {art,solid,road,hits}=env
 for(const v of [[-345,-3703,98,61],[-257,-3758,52,55],[-379,-3516,45,75],[-111,-3663,184,49],[-134,-3597,59,39],[-390,-3606,58,23],[-425,-3630,83,17],[-312,-3639,28,82],[-434,-3474,88,16],[-217,-3470,64,12],[-175,-3641,50,47]])granite(...v,art)
 auditorium(env,art,tree)
 // Stair cheeks and warm edge lights at the lower restaurant court.
 zone(-381,-3518,353)
 for(let j=0;j<42;j++){
  const x=-366-j*.399-Math.floor(j/14)*1.48-.399
  for(let s of [-1,1])wall(x-.012,deck-j*.18-.065,-3518+s*1.87,3.48,.043,PI/2,amber,LIT)
 }
 for(const z of [-3531,-3505]){
  const side=z<-3518?1:-1
  for(let j=0;j<6;j++){
   const x=-377.5+.68*j,y=.52*(1+j)
   box(x,y*.5,z,.694,y,7.69,0x9faaa9)
   box(x,y,z,.7,.11,7.74,0xccad87)
   wall(x-.355,y-.061,z,7.62,.069,PI/2,amber,LIT)
   solid(x,z,.69,7.74,y+.12)
  }
  tree(-373.7,3.21,z+side*.68,6.22,2)
  plant(-373.7,3.18,z,1.27,7.71)
 }
 readingRoom(env);garden(env,tree,plant);works(env)
}

// The public reading room is an open gallery on the shaded lower level.
// Book backs, light coves, study tables and glazing are individual pieces.
function readingRoom(env){
 const x=-368,z=-3612.3
 zone(x,z,430)
 const bookcase=surface(512,256,g=>{
  rect(g,'#443127',0,0,512,256)
  for(let i=0;i<6;i++){
   const y=i*42.6
   for(let j=0;j<52;j++){
    const h=26+Math.cos(j*1.4+i)*6
    const c=['#b4997e','#b16b4a','#e0c9a2','#485457','#faf2dd','#8aa0a2','#d3ac69','#7a5547','#8a9a97'][(i*199+j*11+(i*j)%71)%9]
    rect(g,c,j*9.84,y+36-h,9.15,h);rect(g,'#e6e1c8',j*9.84,y+30,8,2)
    rect(g,'#24241d66',j*9.84+3,y+37-h,2,h*.46)
   }
   rect(g,'#a07754',0,y+36,512,4.2);rect(g,'#edc383',0,y+36,512,1.6)
  }
  for(let u=1;u<512;u+=51)rect(g,'#44352b',u,0,3,256)
 },2)
 const amberWall=0x765641
 local(x,0,z,0,()=>{
  box(0,4.47,0,21,.43,11.3,amberWall,true)
  box(0,2.07,-5.21,20.9,4.44,.55,0x443736)
  wall(0,1.95,-4.91,20.6,3.66,0,WHITE,bookcase,1,2.4)
  plane(0,.041,0,20.82,10.5,0xbb976e,mats.terrace,8,3)
  box(0,3.91,5.21,20.9,.97,.76,0x342e29,true)
  wall(0,3.92,5.612,9,.924,0,WHITE,sign('乐 读 书 房','M1   /   6 栋     READING ROOM','#342e29','#ffefc6',8))
  for(let j=-10;j<=10;j++){
   box(j,4.23,0,.136,.23,10.93,wood,true)
   if(!(j%3))plane(j,4.103,0,.067,9.86,amber,LIT)
  }
  for(const s of [-1,1]){
   box(s*10.18,2.1,0,.42,4.28,10.52,0x46372c)
   wall(s*9.94,1.95,0,10.19,3.66,PI/2,WHITE,bookcase,1,1.28)
   wall(s*6.27,1.69,5.22,8.06,3.41,0,WHITE,env.art.glassRail)
   for(let j=0;j<5;j++)box(s*(2.27+j*1.99),1.71,5.22,.102,3.46,.12,dark)
   box(s*6.27,.23,5.22,8.13,.54,.32,0x44362c)
   for(const b of [-2.16,1.77]){
    box(s*5.56,.79,b,5.48,.11,1.01,wood,true)
    for(let side of [-1,1]){
     box(s*5.56+side*2.38,.416,b,.12,.8,.88,dark)
     for(let c=0;c<3;c++){
      const u=s*5.56+(c-1)*1.64
      box(u,.45,b+side*.914,.52,.12,.48,amberWall)
      box(u,.67,b+side*1.11,.49,.45,.072,amberWall)
      box(u,.24,b+side*.95,.17,.41,.17,dark)
      box(u,.877,b+side*.19,.311,.041,.238,ivory)
     }
    }
    box(s*5.56,2.65,b,4.57,.12,.19,dark,true)
    plane(s*5.56,2.583,b,4.33,.16,amber,LIT)
    for(const k of [-1,1])box(s*5.56+k*1.8,3.45,b,.037,1.63,.037,dark)
   }
  }
 })
 const block=(u,v,w,d,h)=>env.solid(x+u,z+v,w,d,h)
 block(0,-5.21,20.9,.55,4.41)
 for(const s of [-1,1]){
  block(s*10.18,0,.42,10.6,4.2);block(s*6.27,5.22,8.13,.34,3.65)
  for(const b of [-2.16,1.77])block(s*5.56,b,5.48,2.24,1.09)
 }
}
function jets(x,z,r,env){
 zone(x,z,490)
 band(x,.03,z,r,r,.26,0x637879,0,48)
 band(x,.29,z,r,.4,.19,0xbcbaab,0,48)
 band(x,.29,z,r-.39,r-.39,.048,0x458ca3,0,48)
 for(let t=0;t<6;t++)band(x,.351,z,r*(.31+t*.11),.049,.009,0x8bc3cd,0,40)
 for(let j=0;j<19;j++){
  const a=j*T/19
  const q=t=>[x+S(a)*r*(.747-.52*t),.35+(j%2?9.7:6.2)*t*(1-t),z+C(a)*r*(.747-.52*t)]
  for(let i=0;i<8;i++)span(q(i/8),q(i/8+.125),.03,0xadf1fc,LIT,3)
  const [u,,v]=q(0)
  plane(u,.37,v,.226,.217,cyan,LIT)
 }
 env.solid(x,z,1.58*r,1.58*r,2.26)
}
function garden(env,tree,plant){
 const {solid,road,hits}=env
 function grove(x,z,r,ht,style=0){
  if(road(x,z,-r-1.8)||hits(x,z,r+1.3)||env.wet?.(x,z,.4))return
  zone(x,z,455)
  band(x,.015,z,r,r,.31,0xbebfba,0,16);band(x,.31,z,r-.14,r-.14,.07,0x68834a,0,16)
  for(let i=0;i<8;i++){
   const a=i*PI*.25
   wall(x+(r-.48)*C(a),.68,z+(r-.48)*S(a),r*.98,.78,a+PI/2,WHITE,i%3?mats.leaves:mats.bloom,1)
  }
  tree(x,.36,z,ht,style)
  solid(x,z,r*1.52,r*1.52,.79);solid(x,z,.43,.43,3.43)
  shadow(x+1.35,z-2.3,r*2.96,r*2.17,.67,.45)
 }
 for(let [x,z,u,v,n,r] of [
  [-303,-3709,-286,-3650,6,2.82],[-307,-3722,-377,-3722,9,2.66],
  [-359,-3690,-307,-3691,6,1.78],[-377,-3708,-379,-3689,3,2.74],
  [-273,-3730,-240,-3718,5,1.94],[-277,-3778,-302,-3735,6,2.17],
  [-277,-3735,-313,-3702,5,2.1],[-254,-3708,-289,-3648,8,1.76],
  [-423,-3678,-396,-3679,4,1.98],[-394,-3640,-393,-3612,4,2.34],
  [-151,-3657,-32,-3659,10,2.44],[-27,-3648,-24,-3576,8,2.37],
  [-47,-3643,-98,-3641,5,2.52],[-84,-3570,-40,-3578,5,2.53],
  [-168,-3478,-135,-3482,5,2.42],[-176,-3498,-178,-3519,3,2.17],
  [-41,-3527,-49,-3477,6,2.93],[-317,-3465,-192,-3466,9,2.05],
  [-353,-3483,-350,-3498,3,1.68],[-368,-3528,-369,-3496,4,2.15],
  [-413,-3558,-467,-3558,6,2.2],[-436,-3575,-384,-3560,6,2.56],
  [-482,-3549,-481,-3487,6,2.2],[-320,-3600,-375,-3591,7,1.63],
  [-362,-3600,-393,-3599,5,1.81],[-474,-3627,-414,-3619,7,2.3],
  [-212,-3688,-188,-3710,4,2.12],[-166,-3752,-130,-3742,4,1.65],
  [-117,-3744,-100,-3744,3,1.26],[-396,-3710,-452,-3681,7,2.15]
 ]){
  for(let k=0;k<n;k++){
   const t=k/(n-1),a=x+(u-x)*t,b=z+(v-z)*t
   grove(a,b,r,7.7+1.37*C(a*3.62+b),k%3)
  }
 }
 // Linear recreation strip with a red running path, a thin blue accent
 // line, bleachers, court markings and branching shade structures.
 const prev=[]
 for(let j=0;j<=76;j++){
  let t=j/76,u=-500+t*219,v=-3709-t*42-6*S(t*4.7)
  prev.push([u,v])
  if(j%3===0)for(const s of [-1,1]){
   const x=u+2.06*C(j),z=v+s*(10.8+2.8*S(j))
   if(!road(x,z,-4.7)&&!hits(x,z,1.7)){zone(x,z,580);tree(x,.06,z,6.75+2.12*C(j*5.91),j%2?1:0);solid(x,z,.4,.4,4.2)}
  }
 }
 for(let i=1;i<prev.length;i++){
  const [x,z]=prev[i-1],[u,v]=prev[i],a=Math.atan2(v-z,u-x),d=hypot(u-x,v-z)
  zone(x,z,680)
  const k=(z+v)/2
  for(const [w,y,c] of [[24,-.028,0x739b53],[9.3,.042,0xd5c8b5],[5.7,.051,0xb66049]])plane((x+u)/2,y,k,d+.31,w,c,0,1,1,a)
  for(const side of [-1,1])plane((x+u)/2-2.53*side*S(a),.061,k+2.53*side*C(a),d+.25,.085,ivory,0,1,1,a)
  plane((x+u)/2-4.61*S(a),.069,k+4.61*C(a),d+.21,.154,0x4dbeff,LIT,1,1,a)
 }
 for(const x of [-413,-398,-318]){
  const z=x===-318?-3739:-3723
  parasol(x,0,z,6.36,6.91);solid(x,z,.53,.53,4)
 }
 // Banded granite and a round fountain between the first-phase entrances.
 granite(-150,-3498,66,64,env.art)
 jets(-152,-3499,7.93,env)
 for(const x of [-166,-138]){
  for(let z=-3519;z<=-3480;z+=10.1){
   if(!hits(x,z,2.3))grove(x,z,2.06,7.9,2)
  }
  for(let k=-1;k<=1;k++){
   const z=-3498+11*k
   box(x,2.15,z,.095,4.26,.113,dark)
   box(x,4.31,z,.22,.134,2.78,dark)
   plane(x,4.23,z,.18,2.61,amber,LIT)
  }
 }
 for(let i=-3;i<=3;i++)plane(-151+i*4,.017,-3498,.16,61,0x797e7d)
}
function works(env){
 // Phase III remains a worksite. Structures are schematic, not final building envelopes.
 const mesh=surface(128,128,g=>{
  rect(g,'#426e72',0,0,128,128)
  for(let j=0;j<8;j++){
   rect(g,'#568486',0,j*16,128,4);rect(g,'#2b505b',0,j*16+14,128,2)
   rect(g,'#7c9897',j*16,0,1,128)
   for(let k=0;k<8;k++)rect(g,'#2744444d',j*16+1,k*16+1,13,11)
  }
 })
 for(let [x,z,h,w] of [[-481,-3784,71,35],[-430,-3795,48,39],[-375,-3799,59,31]]){
  if(env.road(x,z,-29)||env.hits(x,z,8))continue
  zone(x,z,840)
  box(x,.093,z,48,.38,52,0xada995)
  box(x,h*.5,z,w,h,w,0x8a8e8c)
  for(let j=0;j<4;j++)local(x,0,z,j*PI*.5,()=>{
   wall(0,h*.5,w/2+.13,w,h,0,WHITE,mesh,.96,w/27,h/27)
   box(0,h-3,w*.5+.29,w,.55,.36,0xefb442)
   for(let i=-3;i<=3;i++)box(i*4.2,h+1.65,w*.41,.64,3.34,.52,0xa3a6a2)
  })
  env.solid(x,z,w,w,h)
  local(x+2,h,z,1.36*S(x),()=>{
   for(let u of [-1,1])for(let v of [-1,1])box(u,9,v,.19,26,.19,0xe6a12b)
   for(let i=0;i<8;i++)for(let s of [-1,1])span([-1,i*2.62,s],[1,(i+1)*2.62,s],.092,0xf1b13a)
   box(6,20,0,44,1.26,1.21,0xdca12e)
   box(-12,20.7,0,5.2,2.3,2.4,0xa6aa9f)
   box(2,19.1,1,2.23,2.23,1.69,0xe1e2db)
   box(.1,23.5,0,1,6,.98,0xfac84d)
   for(const u of [-15.5,10,27.9])span([.1,26.45,0],[u,20.68,0],.06,dark)
   for(const u of [24,24.87])box(u,12,0,.073,16,.073,dark)
   box(24.4,4.1,0,1.23,.69,.49,0xd99b22)
  })
 }
}

// Each camera stands in the public space, including the viewing aisle,
// with the corresponding elevation restored after a reload.
export const cloudPlaces=[
 ['pavilion','云亭','7 栋 · 科技艺术会馆','展览馆 展厅 Pavilion C 云亭美术馆',-271.9,-3771.2,2.154,0,-.175],
 ['theater','水云间剧场','二期 · 露天看台','水云间剧场 露天剧场 水云间剧院',-337,-3692.96,0,1.847,-.144],
 ['reading','乐读书房','6 栋 · M1 层','图书馆 阅读 自习室',-368,-3601.72,0,0,-.097],
 ['shops','云平台商业街','一期 · 3 栋 B 座二层','云廊 咖啡 商业街',-133.4,-3596.33,-.128,deck,-.108],
 ['sunken','下沉广场','二期 · 11 栋东侧','美食广场 B1',-387.66,-3508.3,-.964,0,-.101],
 ['garden','极创公园','二期 · 绿地步道','云谷绿道',-394.2,-3729.7,1.293,0,-.143],
 ['fountain','一期喷泉广场','1 栋和 2 栋之间','喷泉广场',-151.8,-3481.92,-.045,0,-.144]
].map(([slug,name,address,alias,x,z,h,y,tilt])=>({slug,name,branch:'天安云谷',address,alias,x,z,h,y,tilt,landmark:true}))
export function landDistrict({hits,footLevel,road}){
 for(const q of cloudPlaces){
  for(let r=0;r<8&&!q.spot;r+=.4)for(let i=0;i<12&&!q.spot;i++){
   const x=q.x+C(i*T/12)*r,z=q.z+S(i*T/12)*r,elev=footLevel(x,z,q.y)
   if(elev==null||abs(elev-q.y)>.39||hits(x,z,.51,elev+.49)||elev<.7&&road(x,z,-.46))continue
   q.spot={x,z,h:q.h,elev}
  }
 }
}
