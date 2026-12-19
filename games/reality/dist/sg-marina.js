export const marinaMasks=[[103.8601836,1.2826713,47],[103.8604559,1.2831202,42],[103.8606917,1.2835892,45],[103.8608274,1.2840545,42],[103.8609747,1.2844742,36],[103.8592484,1.2860625,45],[103.8545035,1.2867832,6],[103.8639332,1.2819415,88],[103.8646594,1.2845289,64],[103.8660277,1.28386,47],[103.8631253,1.2894104,58],[103.8551762,1.2893764,44],[103.8555431,1.2902114,45],[103.8557987,1.2896751,28],[103.8575713,1.2833306,22],[103.8584371,1.2822767,44],[103.8595669,1.2839452,39],[103.860102,1.2851613,38]]

// Marina Bay, Singapore. Positions, orientations and outlines: © OpenStreetMap contributors
// https://www.openstreetmap.org/copyright, ways 116800998,116801004,172307471/2,
// 172014438/40/42,261191086,171142595/7,256163011/2,230082125 and 687915906.
// Procedural interpretation of the public exteriors. Lengths in metres.
import {PI,T,C,S,WHITE,box,pole,face,blob,plane,wall,patch,local} from './geo.js'
import {surface,materials,LIT} from './render.js'
import {label,rect} from './paint.js'
const ivory=0xe4e6e3,stone=0xbfc8c9,ink=0x273742,glass=0x426677,gold=0xffda94,steel=0x768887
const x=lon=>(lon-103.82)*111290,z=lat=>(1.35-lat)*110575
function at(lon,lat,a,fn){local(x(lon),0,z(lat),a,fn)}
const offsets=(p,v,k)=>p.map((n,i)=>n+v[i]*k)
function beam(a,b,w,col,texture=0){
 const dx=b[0]-a[0],dz=b[2]-a[2],dy=b[1]-a[1],l=Math.hypot(dx,dz)
 const u=l?[dz/l,0,-dx/l]:[1,0,0],d=Math.hypot(l,dy)||1,v=l?[-dx*dy/l/d,l/d,-dz*dy/l/d]:[0,0,1]
 for(const axis of [u,v])face(offsets(a,axis,w),offsets(a,axis,-w),offsets(b,axis,-w),offsets(b,axis,w),col,texture,axis===u?1:.85)
}
const strip=(a,b,c,d,col,shade=1,tex=0)=>face(a,b,c,d,col,tex,shade)
let blue,mesh,lights
function curtain(night){
 return surface(512,1024,(g,w,h)=>{
  const grad=g.createLinearGradient(0,0,0,h)
  const stops=night?['#1b3f56','#18334e','#0c1e36','#101c2c']:['#acd4e6','#5f98b3','#407083','#2b4b5f']
  stops.forEach((c,i)=>grad.addColorStop(i/3,c));rect(g,grad,0,0,w,h)
  for(let i=0;i<20;i++){
   const u=i*w/20,a=w/20
   if(!night){
    const top=562+123*C(i*.67)+59*S(i*2.5)
    rect(g,'#16384f7b',u,top,a,h-top)
    for(let j=top;j<1024;j+=24)rect(g,'#9cd1eb42',u,j,a,3)
   }
   for(let j=0;j<55;j++){
    const y=j*h/55,r=Math.abs(S(i*8756+j*997.8+j*i*.392))
    if(night&&r<.61){
     rect(g,r<.3?'#ffd295':r<.44?'#fff6ca':'#e6f7ff',u+1,y+1,a-2,14)
     rect(g,'#632b0763',u+1,y+6,a-2,10)
     rect(g,'#09233599',u+1,y+1,a*r,14)
    }else if(!night){
     rect(g,r<.42?'#16293829':'#ffe2be21',u,y,r*a,16)
     if(r<.21)rect(g,'#c3dfee80',u+4,y+1,5,13)
    }
    rect(g,night?'#1a2025':'#1c384b',u,y+15,a,2.5)
    rect(g,night?'#374653':'#bed2d5',u,y+17,a,1)
   }
   for(let k=0;k<3;k++)rect(g,night?'#0d1d2b':'#1f3f50ad',u+k*a/3,0,.95,h)
   rect(g,night?'#4b6070':'#d1e5ed',u,0,2.1,h)
  }
 },night?2:8)
}
function prepare(){
 if(blue)return
 blue=curtain(false);materials[blue].night=curtain(true)
 mesh=surface(256,256,(g,w,h)=>{
  const gr=g.createLinearGradient(0,0,0,h)
  gr.addColorStop(0,'#c5e0e7');gr.addColorStop(.38,'#77a6b7');gr.addColorStop(.79,'#4c7c87');gr.addColorStop(1,'#3f616a')
  rect(g,gr,0,0,w,h)
  for(let i=0;i<=8;i++){
   rect(g,'#233c4a96',0,i*32,w,2);rect(g,'#eafbff',0,i*32,w,1)
   rect(g,'#1d3b4492',i*32,0,2,h);rect(g,'#d5eaeb',i*32,0,1,h)
  }
 },8)
 lights=surface(2,2,g=>rect(g,'#c9cdcf',0,0,2,2))
 materials[lights].night=surface(2,2,g=>rect(g,'#ffcc82',0,0,2,2),2)
}
// https://www.safdiearchitects.com/projects/marina-bay-sands-hotel-and-skypark
// Two half towers. The projecting garden wing bows into the glazed bay wing.
const bay=103.8606613,north=1.283635,axis=-1.157
function hotel(){
 const marks=label('MARINA BAY SANDS','#263946','#fff3ca',8,'',2)
 for(const [u,v,angle,spread,width] of [[-119,-6,.193,27,58.5],[-3.65,5,.023,24,60.7],[100,-5,-.142,6,54.5]]){
  at(bay+(u*C(axis)-v*S(axis))/111290,north-(u*S(axis)+v*C(axis))/110575,axis+angle,()=>{
   const width2=width/2
   for(let wing of [-1,1]){
    const outer=wing===-1?-13-spread*.47:13+spread*.53
    const edge=(y,outerWall)=>wing===-1?outer+(outerWall?0:13):13-spread*.47-(!outerWall?13:0)+spread*Math.max(0,1-y/106)**2.07
    const shift=wing===-1?-2:2
    for(let i=0;i<15;i++){
     const lo=193*i/15,hi=193*(i+1)/15
     const p=(right,y,ext)=>[shift+right*width2,y,edge(y,ext)]
     for(let front of [true,false]){
      if(!front&&i>8)continue
      const q=(k,y)=>[...p(k,y,front),k<0?0:1,1-y/193]
      patch(q(-1,hi),q(1,hi),q(1,lo),q(-1,lo),blue,WHITE,front?1:.57)
     }
     for(let side of [-1,1]){
      strip(p(side,lo,false),p(side,hi,false),p(side,hi,true),p(side,lo,true),0xdde0dc,.84+side*.085)
      for(let t of [0,1]){
       const a=p(side,lo,!!t),b=p(side,hi,!!t)
       beam(a,b,.48,ivory)
       if(!t)beam([a[0]+side*.065,lo,a[2]+wing*1.83],[b[0]+side*.065,hi,b[2]+wing*1.83],.52,ink)
      }
     }
    }
    if(wing<0)for(let j=-10;j<=10;j++){
     const t=j*width/20+shift
     box(t,96.6,outer-.21,.21,193,.81,0xe0e8e6)
     if(j%5===0)wall(t,97,outer-.62,.115,189,0,WHITE,lights)
    }
    else for(let j=1;j<55;j++){
     const y=193*j/55
     box(shift,y,edge(y,true)+.51,width+.45,.33,1.62,ivory,true)
     wall(shift,y+.58,edge(y,true)+1.24,width,.79,0,0xb9ced1)
     wall(shift,y+.64,edge(y,true)+1.26,width,.62,0,0x6f9298)
    }
   }
   const front=-13-spread*.47
   // The tower heads meet different parts of the curved soffit.
   box(0,193.37,front+14,width-1.15,1.13,27,0xbfc8cd,true)
   box(0,195.11,front+18,width-4.1,3.6,13.7,ink,true)
   for(let i=0;i<6;i++)wall(0,193.83+i*.455,front+11.1,width-4.16,.13,PI,stone)
   // Tall glass lobby panels, stone fins and suspended porte cochère lighting.
   wall(0,3.07,front-.69,22,6,PI,WHITE,mesh,.81,1.22,.53)
   box(0,6.11,front-2.11,23.5,.22,3.61,ink,true)
   for(let i=-3;i<=3;i++){
    const u=i*3.46
    box(u,3.08,front-.83,.128,6.13,.2,ivory)
    plane(u,5.98,front-2,.16,2.9,0xffebc0,LIT)
    wall(u,4.38,front-.77,3.4,.095,PI,ivory)
    if(i!==0)box(u,3.35,front-.94,1.6,.14,.17,0x7e745f)
   }
   for(let side of [-1,1]){
    box(0,6.9,side===1?13+spread*.53:front,24,1.33,8,0x697b79,true)
    wall(0,6.84,side===1?17.1+spread*.53:front-4.1,13.8,1.23,side===1?0:PI,WHITE,marks)
   }
   for(const j of [-1,1]){
    pole(j*10.16,3.1,front-2.9,.34,6.2,stone,8,.82)
    pole(j*10.16,3.1,2.86+13+spread*.53,.34,6.2,stone,8,.82)
    for(let i=0;i<3;i++)beam([j*(12+2.17*i),.16,front-.76],[j*(12+2.17*i),6.2,front-.76],.15,0xacc3ca)
   }
  })
 }
 at(bay,north,axis,()=>{
  for(let [ax,az,bx,bz,h,d] of [[-91,-25,-32,-21,18,44],[26,-19,73,-18,13,32]]){
   const l=bx-ax
   for(let j=0;j<8;j++){
    const p=(k,t)=>[ax+l*k/8,h+t,az+(bz-az)*k/8]
    face(p(j,0),p(j+1,0),p(j+1,-h),p(j,-h),WHITE,mesh,.81)
    const back=k=>[p(k,0)[0],h-1,p(k,0)[2]+d]
    face(back(j+1),back(j),p(j,0),p(j+1,0),WHITE,mesh,.86)
    face(back(j),back(j+1),offsets(back(j+1),[0,1,0],-h),offsets(back(j),[0,1,0],-h),WHITE,mesh,.85)
    beam(p(j,0),back(j),.27,stone)
   }
  }
  // Sections follow the measured curved SkyPark perimeter. The northern prow rises sharply.
  const sections=[[-163,-14,-6],[-161,-23,1],[-154,-35,4],[-151,-35,5],[-128,-30,12],[-107,-25,16],[-79,-18,20],[-48,-14.2,24],[-18,-11.9,26],[21,-12.2,27],[53,-13,25],[85,-17,21.6],[107,-19.6,18],[130,-22,12],[150,-25.4,6.5],[158,-26,2],[168,-24.7,-4],[173,-21.5,-10],[175.4,-19,-15]]
  function point(i,j){
   const [u,l,r]=sections[i],up=Math.max(0,(u-110)/65)**2*8.7
   const [amount,h]=[[0,206.5],[0,203.2],[.023,201],[.108,197],[.25,194],[.5,192.5],[.75,194],[.892,197],[.977,201],[1,203.2],[1,206.5]][j]
   return [u,h+(206.5-h)*up/11,l+amount*(r-l)]
  }
  for(let i=1;i<sections.length;i++){
   for(let j=0;j<10;j++){
    const k=Math.min(j,9-j)
    strip(point(i-1,j),point(i,j),point(i,j+1),point(i-1,j+1),k===0?0x405868:ivory,[1,1,.91,.78,.63][k])
    if(k===0||k===1)beam(point(i-1,j<5?j:10-k),point(i,j<5?j:10-k),.34,k?0xc7c2ae:gold,LIT)
   }
   strip(point(i-1,0),point(i,0),point(i,10),point(i-1,10),0xc3aa84)
   for(const k of [0,10]){
    const a=point(i-1,k),b=point(i,k)
    const c=offsets(a,[0,1,0],1.48),d=offsets(b,[0,1,0],1.48)
    strip(a,b,d,c,0x6d8586);beam(c,d,.12,ivory)
   }
  }
  for(const i of [0,sections.length-1])for(let j=1;j<10;j++)face(point(i,0),point(i,j),point(i,j+1),null,ivory)
  for(let j=0;j<26;j++){
   const u=-91+j*5.68,curve=t=>-11-.0011*t*t
   const p=(u,q)=>[u,206.71,curve(u)+q]
   strip(p(u,0),p(u+5.68,0),p(u+5.68,12.73),p(u,12.73),0x33bece)
   beam(p(u,12.8),p(u+5.68,12.8),.34,ivory)
  }
  for(const [u,v,w,l] of [[-122,-7,39,15],[-9,16,41,12],[85,4,31,14]]){
   box(u,210.7,v,w,8.4,l,glass,true);box(u,215,v,w+3,.84,l+2,ivory,true)
   for(let s of [-1,1])wall(u,211,v+s*(l/2+.1),w,7.58,0,WHITE,mesh)
  }
  for(let j=-14;j<16;j++){
   const u=j*8.3,v=(j%3?-1:1)*3.1+10-.00092*u*u
   pole(u,209.5,v,.21,6.1,0x826950,5)
   blob(u,212+S(j),v,3.87,2.7,3.49,j%2?0x638849:0x38604a,6,3)
  }
  // Curved low podiums of the Shoppes and convention centre.
  for(const outline of [
   [[-100.8,-185.6],[-160.4,-196.4],[-221.4,-211.9],[-328.9,-250.8],[-343.4,-191],[-345.3,-140.6],[-261.1,-113.2],[-162,-92.4]],
   [[-52.6,-186.4],[67.6,-182.4],[35.3,-63.4],[-32.9,-69],[-98.2,-83.1],[-117.7,-90.8]],
   [[204.9,-111.7],[203.7,-130.4],[197.3,-149.6],[190.9,-160.6],[164.9,-180.9],[138.5,-187.5],[106.3,-188.4],[87.9,-185],[53.7,-64.2],[113.1,-65.7],[173.9,-83.2],[195.2,-92.4]]]){
   const mid=outline.reduce(([p,q],[a,b])=>[p+a/outline.length,q+b/outline.length],[0,0])
   for(let i=0;i<outline.length;i++){
    const [a,b]=outline[i],[c,d]=outline[(i+1)%outline.length]
    const h=21.3
    face([a,h,b],[c,h,d],[c,0,d],[a,0,b],WHITE,mesh,.85,Math.hypot(a-c,b-d)/23,1)
    face([a,h,b],[c,h,d],[mid[0],30,mid[1]],null,0xbbc8cc,0,.82+.13*C(i))
    for(const y of [7.6,15.3,21.45])beam([a,y,b],[c,y,d],y>20?.82:.43,ivory)
    beam([a,h,b],[mid[0],30,mid[1]],.46,ink)
   }
   for(let i=0;i<outline.length-1;i++){
    const [a,b]=outline[i],[c,d]=outline[i+1]
    if(Math.max(b,d)>-150)continue
    const count=Math.ceil(Math.hypot(a-c,b-d)/9)
    const point=(i,j)=>[a+(c-a)*i/count,22+12*Math.sin(j*PI/8)+j*.68,b+(d-b)*i/count+j*6]
    for(let n=0;n<count;n++)for(let j=0;j<8;j++){
     face(point(n,j),point(n+1,j),point(n+1,j+1),point(n,j+1),WHITE,mesh,1,.5,.25)
     beam(point(n,j),point(n,j+1),.35,ivory)
    }
   }
  }
 })
}

// https://www.safdiearchitects.com/projects/marina-bay-sands-artscience-museum
// Uneven span and rise on the ten fingers, open rain collector and tip glazing.
function lotus(){
 at(103.8592484,1.2860625,.1,()=>{
  pole(0,1.27,0,51.8,3.5,stone,48,1)
  const rings=(y,r,nextY,nextR,col)=>{
   for(let i=0;i<44;i++){
    const p=(i,y,r)=>[r*C(i*T/44),y,r*S(i*T/44)]
    strip(p(i,y,r),p(i+1,y,r),p(i+1,nextY,nextR),p(i,nextY,nextR),col,.91+.085*S(i*T/44))
   }
  }
  rings(3,51.8,3,48.8,0xcecfbe);rings(3,49,3,13,0x4f938d)
  rings(2.9,14,15,18,0x305267);rings(15,18,22,27,stone);rings(19,7,38,6,0x5c727d)
  for(let j=0;j<10;j++){
   const a=j*T/10,r=[35,38,44,46,42,38,36,34,32,34][j]
   const h=[34,42,54,60,56,47,44,37,30,31][j]
   const arc=[.31,.31,.308,.296,.252,.205,.17]
   const pt=(k,t,inside=false)=>{
    const b=a+arc[k]*t
    const R=[11,17,27,r*.89,r*.97,r,r+.52][k]-(t*t*(k>=4?2.2:1))-(inside?2.9:0)
    const y=[10,13,17,22,21+(h-24)*.46,h-4,h][k]-(k>3?1.5*t*t:0)
    return [R*C(b),y,R*S(b)]
   }
   const drain=(t)=>[6*C(a+.311*t),25,6*S(a+.311*t)]
   for(let i=0;i<6;i++){
    const v=i/3-1,w=v+1/3
    for(let k=0;k<6;k++){
     const q=k===5,light=.78+.16*C(a+.48*v)+.046*i/6+(k<2?-.13:0)
     strip(pt(k,v),pt(k,w),pt(k+1,w),pt(k+1,v),q?0x365e72:0xfcfaf2,light)
     if(q)beam(pt(k,v),pt(k+1,v),.12,stone)
    }
    strip(pt(6,v),pt(6,w),pt(6,w,true),pt(6,v,true),ivory)
    strip(pt(6,v,true),pt(6,w,true),drain(w),drain(v),0xb1c0c6,.71+.16*C(a))
    beam(pt(6,v),pt(6,w),.23,WHITE,lights)
   }
   for(let side of [-1,1]){
    for(let k=1;k<6;k++)face(pt(k,side),pt(k+1,side),drain(side),null,0x9daeb0)
    face(pt(6,side),pt(6,side,true),drain(side),null,stone)
   }
   for(let s of [-1,1])beam([11*C(a),2.6,11*S(a)],[30*C(a+s*.15),20,30*S(a+s*.15)],.76,0xd6d8d6)
  }
  box(0,2.92,34,10,.52,44,stone,true)
  wall(0,6.06,16.1,13.2,2.36,0,WHITE,label('ArtScience Museum','#313943','#fff',8,'',2))
 })
}
// https://www.visitsingapore.com/neighbourhood/featured-neighbourhood/marina-bay/merlion-park/
function merlion(){
 at(103.8545035,1.2867832,-.24,()=>{
  // Mouth faces over the water. Body profile turns from tail to shoulders.
  const cream=0xfff8e8,tan=0xd0c6b0
  pole(0,.17,0,3.15,1.27,stone,28,.92);pole(0,1,0,2.71,.74,0x7caeb8,26,.86)
  for(let j=0;j<24;j++){
   const a=j*T/24
   face([0,1.39,0],[2.36*C(a),1.39,2.36*S(a)],[2.36*C(a+T/24),1.39,2.36*S(a+T/24)],null,0x89bac5)
   const rim=t=>[2.3*C(t),1.51+.38*S(6*t),2.3*S(t)]
   beam(rim(a),rim(a+T/24),.131,cream)
  }
  const body=[[.04,1.24,2,1.88],[-.13,1.92,1.58,1.43],[-.21,2.3,1.42,1.33],[-.06,3.4,1.07,.991],[.12,4.56,1.19,.98],[.24,5.34,1.51,1.17],[.05,6.51,1.37,1.21]]
  function rad(k,t,lip=0){
   const i=Math.floor(k),a=body[i],b=body[i+1]||a,v=a.map((u,j)=>u+(b[j]-u)*(k-i))
   return [v[0]+C(t)*(v[2]+lip),v[1],S(t)*(v[3]+lip)]
  }
  for(let k=0;k<6;k++)for(let j=0;j<18;j++){
   const a=j*T/18,b=a+T/18
   strip(rad(k,a),rad(k,b),rad(k+1,b),rad(k+1,a),cream,.86+.115*C(a-.74))
  }
  for(let k=0;k<10;k++)for(let j=0;j<13;j++){
   const a=(j+k%2*.5)*T/13,u=1+.39*k
   const tip=rad(u+.55,a+.241,.09)
   face(rad(u,a,.038),tip,rad(u,a+.482,.038),null,ivory,0,.78+.14*C(a))
  }
  // Swept layered locks, cheek recesses, brows, split nose and jaws.
  blob(-.21,6.92,0,1.67,1.88,1.58,cream,16,9)
  for(const side of [-1,1]){
   for(let k=0;k<7;k++){
    const a=k*.384,px=.94-1.71*S(a),py=6.37+1.95*C(a)
    const p=[px,py,side*1.05],tip=[px-.18,py-1.36,side*.72]
    for(let i=0;i<6;i++){
     const v=j=>[p[0]+.42*C(j*T/6),p[1],p[2]+.46*S(j*T/6)]
     face(v(i),v(i+1),tip,null,cream,0,.83+.14*S(i*T/6))
    }
    blob(px,py,side*1.04,.46,.61,.49,cream,6,4)
   }
   blob(.16,8.28,side*1.06,.54,.61,.32,tan,8,5)
   blob(1.05,7.73,side*.69,.56,.23,.51,cream)
   blob(1.21,7.52,side*.78,.29,.175,.27,0xa19681)
   blob(1.35,7.54,side*.81,.21,.112,.16,0x4f5752,6,4)
   blob(1.58,7.04,side*.33,.65,.427,.51,cream)
  }
  blob(1.9,7.38,0,.39,.223,.43,tan,8,4)
  blob(1.58,6.32,0,.62,.37,.75,cream)
  blob(1.69,6.61,0,.53,.225,.71,0x8c938e)
  for(let j=0;j<5;j++){
   const q=t=>[2+12.7*t,6.66+3.67*t-10.73*t*t+.14*S(j+t*6),.085*C(3*j+t*4)]
   for(let i=0;i<17;i++)beam(q(i/17),q((i+1)/17),.078+.037*i/17,j<3?0xd1edf1:0xffffff)
   blob(14.84+S(j),.02,.71*C(j),.77,.4,.53,0xd2efef,6,4)
  }
 })
}
// https://www.singaporeflyer.com/en/fun-facts
function flyer(){
 at(103.8631253,1.2894104,-.662,()=>{
  box(0,5.3,0,96,10.64,75,0xadc3c9)
  for(const k of [-1,1]){
   wall(0,5.4,k*37.56,94,9.5,0,WHITE,mesh,.7,4,.42)
   box(0,11.4,28*k,83,1.99,19.25,ivory,true)
   for(let j=-5;j<=5;j++)pole(j*8.51,5.45,k*38,.49,10.9,stone,7,1)
   for(const j of [-1,1]){
    beam([0,90,7.76*k],[j*29,9,30*k],1.48,ivory)
    beam([j*.68,90,8.2*k],[j*29.21,9,30.68*k],.19,0x90d6dd,LIT)
   }
  }
  const f=(t,r,k)=>[r*C(t),90+r*S(t),k]
  for(let s of [-1,1])for(let i=0;i<84;i++){
   const a=i*T/84,b=(i+1)*T/84,z=2.52*s
   beam(f(a,75,z),f(b,75,z),.49,WHITE,lights)
   beam(f(a,72.24,z),f(b,72.24,z),.29,ivory)
   beam(f(a,i%2?72.24:75,z),f(b,i%2?75:72.24,z),.151,ivory)
   if(i%3===0)beam([0,90,5.5*s],f(a,72.24,z),.114,0xc3d4e4)
   if(s===1)beam(f(a,74.61,z),f(a,74.61,-z),.22,steel)
  }
  beam([0,90,-10],[0,90,10],3.47,stone)
  for(let s of [-1,1])blob(0,90,s*9.9,3.4,3.4,2.16,ivory)
  for(let i=0;i<28;i++){
   const [u,y]=f(i*T/28,75,0)
   for(let j=0;j<10;j++){
    const p=(j,s)=>[u+2.03*C(j*T/10),y+1.95*S(j*T/10),s*3.5]
    strip(p(j,-1),p(j,1),p(j+1,1),p(j+1,-1),j<4&&j>0?stone:j===7?0xbd2934:glass,.99)
    for(const s of [-1,1]){
     beam(p(j,s),p(j+1,s),.09,ivory)
     face([u,y,s*3.5],p(j,s),p(j+1,s),null,0x5f8eaa)
    }
   }
  }
  wall(0,8.36,37.66,23,3.13,0,WHITE,label('SINGAPORE FLYER','#194975','#e8fffe',8,'',2))
 })
}

// https://www.gardensbythebay.com.sg/en/things-to-do/attractions/supertree-grove.html
// https://www.gardensbythebay.com.sg/en/plan-your-visit/itinerary-planner/best-of-both-worlds.html
// Twelve flared, openwork structures in the main grove. Centres from OSM.
function grove(){
 const greenery=surface(256,256,g=>{
  rect(g,'#234632',0,0,256,256)
  let seed=3456
  const rng=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  for(let i=0;i<3100;i++){
   const u=rng()*256,v=rng()*256,c=['#194632','#337e3e','#77a340','#699837','#807327','#203e42'][i%6]
   g.beginPath();g.fillStyle=c;g.ellipse(u,v,1.7+rng()*4.5,2.6+rng()*9,rng()*2,0,T);g.fill()
  }
 })
 const blush=surface(2,2,g=>rect(g,'#a4617a',0,0,2,2))
 materials[blush].night=surface(2,2,g=>rect(g,'#ed7ebd',0,0,2,2),2)
 const p=(x,z,a,r,y)=>[x+r*C(a),y,z+r*S(a)]
 at(103.8639332,1.2819415,0,()=>{
  for(const [x,z,h] of [[0,0,50],[-22.5,39.4,40],[-30,70,25],[43,-7,37],[25.6,-42.6,45],[22,31,31],[-38,-39,40],[-10,-54,32],[52,-61,25],[-52,-6,32],[61,-28,35],[54,21,31]]){
   const n=h===50?18:12
   const b=h*.104,R=h*.37
   const v=(k,r,y)=>p(x,z,k*T/n,r,y)
   for(let j=0;j<n;j++){
    const a=v(j,b,0),d=v(j+1,b,0)
    const t=v(j,b*.74,h*.65),u=v(j+1,b*.74,h*.65)
    face(a,d,u,t,WHITE,greenery,.84+.17*S(j*T/n),.48,2)
    const r=v(j-.74,b*.816,h*.51),q=v(j-.3,b*1.23,h*.753)
    const f=v(j+.05,R*.74,h*.92),g=v(j+.5,R,h)
    beam(a,r,.188,0x8a596d);beam(r,q,.196,WHITE,blush)
    beam(q,f,.179,WHITE,blush);beam(f,g,.145,WHITE,blush)
    beam(f,v(j-.5,R,h),.113,WHITE,blush)
    beam(r,v(j-1.3,b*1.23,h*.753),.138,WHITE,blush)
    beam(v(j-.3,b*1.23,h*.753),v(j-.95,R*.74,h*.92),.114,0x905977)
    beam(f,v(j+1.05,R*.74,h*.92),.129,0xb5949f)
    beam(g,v(j+1.5,R,h),.12,WHITE,blush)
    beam(t,q,.16,0x765a63)
    face([x,h*.84,z],v(j,b*1.59,h*.84),v(j+1,b*1.59,h*.84),null,0x475047)
    if(h===50){
     strip(v(j,9.6,38.3),v(j+1,9.6,38.3),v(j+1,12,42.1),v(j,12,42.1),0x324a62)
     strip(v(j,12,42.1),v(j+1,12,42.1),v(j+1,12,43),v(j,12,43),0xffc286,1,LIT)
     face(v(j,12,43),v(j+1,12,43),[x,43,z],null,0xaf9471)
    }
   }
   if(h>=40)pole(x,21.7,z,b*.996,1.2,0xd9a054,n,1)
  }
  const skyway=[[-22.5,39.4],[-28.1,42.1],[-39.5,13.5],[-40.1,-4.8],[-32.6,-24.6],[-18,-42],[-4.1,-48.1],[9,-47],[25.6,-42.6]]
  for(let i=1;i<skyway.length;i++){
   const [a,b]=skyway[i-1],[u,v]=skyway[i],d=Math.hypot(a-u,b-v),dx=(v-b)/d,dz=(a-u)/d
   const p=(t,k,h)=>[a+(u-a)*t+k*dx,h,b+(v-b)*t+k*dz]
   strip(p(0,-1,22),p(0,1,22),p(1,1,22),p(1,-1,22),0xb8824f)
   for(let k of [-1,1]){
    strip(p(0,k,21.54),p(0,k,22),p(1,k,22),p(1,k,21.54),0xe2a93d)
    beam(p(0,k,23),p(1,k,23),.057,0xfecd69,LIT)
    for(let j=0;j<6;j++)beam(p(j/6,k,22),p(j/6,k,23),.045,ink)
   }
   if(i>1&&i<7)beam(p(0,1,21.7),i<3?[-52,31,-6]:i<5?[-38,36,-39]:[-10,30,-54],.064,stone)
  }
 })
}
// https://www.gardensbythebay.com.sg/en/things-to-do/attractions/flower-dome.html
// https://www.ledinside.com/lighting/2013/9/gardens_by_the_bay_bay_south_garden
// Parallel structural arches over asymmetric double-curved conservatories.
function conservatory(lon,lat,rotation,L,R,H,n){
 at(lon,lat,rotation,()=>{
  const m=17
  const pt=(i,j,extra=0)=>{
   const u=i/n*2-1,t=j/m*PI-.5*PI,wide=Math.max(.002,1-u*u)**.41
   const off=(1-u*u)*9
   const length=(L+extra)*u
   return [length+4*S(t)*wide,Math.max(.003,C(t))**.9*wide*(H-3+extra)*(1-.15*u)+3,off+(R+extra)*S(t)*wide-7*C(t)]
  }
  for(let i=0;i<n;i++){
   const uv=(i,j)=>[...pt(i,j),.39*i,1-j/m]
   for(let j=0;j<m;j++){
    patch(uv(i,j),uv(i+1,j),uv(i+1,j+1),uv(i,j+1),mesh,WHITE,.83+.15*C(j*.25))
    beam(pt(i,j,1.2),pt(i,j+1,1.2),.435,ivory)
    if(j%5===0)beam(pt(i,j),pt(i+1,j),.109,stone)
   }
   for(let j of [0,m]){
    const a=pt(i,j),b=pt(i+1,j)
    strip(a,b,[b[0],0,b[2]],[a[0],0,a[2]],0x445b6a);beam(a,b,.282,WHITE,lights)
   }
  }
 })
}
// https://www.esplanade.com/about-us/our-story/architecture
// Each sunshade is folded into a pair of metal planes above a blue glazed tile.
function esplanade(){
 at(103.8557987,1.2896751,-.13,()=>{
  box(-7,5.23,4,117,10.52,81,0xbdafa0)
  for(let s of [-1,1]){
   box(-7,10.66,s*39+4,121,.49,6,ivory,true)
   wall(-7,5.2,4+s*40.56,114,10.3,0,WHITE,mesh,.93,5,.51)
  }
  wall(-8,8.1,44.75,28,3.86,0,WHITE,label('Esplanade','#202d37','#fff',4,'THEATRES ON THE BAY',2))
 })
 for(let [lon,lat,a,width,depth] of [[103.8551762,1.2893764,-.4,49,32.1],[103.8555431,1.2902114,1.121,54,33.1]]){
  at(lon,lat,a,()=>{
   const pt=(i,j,n,rise=0)=>{
    const u=(i+j*.46)*T/n,v=j/13*PI/2
    return [(width+rise)*C(u)*C(v),8+(27.65+rise)*S(v),(depth+rise)*S(u)*C(v)]
   }
   const n=51
   for(let i=0;i<n;i++){
    const bottom=pt(i,0,n),next=pt(i+1,0,n)
    strip(bottom,next,[next[0],0,next[2]],[bottom[0],0,bottom[2]],0x3e5359)
    beam(bottom,next,.29,ivory)
    for(let j=0;j<13;j++){
     const p=pt(i,j,n),q=pt(i+1,j,n),r=pt(i+1,j+1,n),s=pt(i,j+1,n)
     const tip=pt(i+.5,j+.28,n,2.8-.074*j),shine=.68+.26*C(i*T/n+.59)*C(j*.109)+.12*S(j*.115)
     strip(p,q,r,s,0x234a56)
     face(p,tip,s,null,0xdce1df,0,shine)
     face(s,tip,r,null,0xf3e7c5,0,shine+.18)
     face(q,r,tip,null,0xc4ced1,0,shine-.12)
    }
   }
  })
 }
}

// https://www.apple.com/sg/retail/marinabaysands/
// The south pavilion has a warm glazed shop floor and a ribbed glass crown.
function orb(){
 at(103.8575713,1.2833306,.42,()=>{
  const panels=surface(256,128,g=>{
   const v=g.createLinearGradient(0,0,0,128)
   v.addColorStop(0,'#7ca5b4');v.addColorStop(.45,'#538e9c');v.addColorStop(.65,'#6c7f77');v.addColorStop(1,'#305e6e')
   rect(g,v,0,0,256,128)
   for(let j=0;j<7;j++){rect(g,'#bad4daaa',j*36.6,0,1.4,128);rect(g,'#91a9ab',0,j*18.3,256,.85)}
  },8)
  materials[panels].night=surface(256,128,g=>{
   rect(g,'#9f773e',0,0,256,128)
   for(let j=0;j<7;j++){rect(g,'#493d31',j*36.6,0,1.7,128);rect(g,'#f2c281',0,j*18.3,256,3)}
  },2)
  const p=(k,t)=>[14.79*C(k*T/32)*C(t),2.8+14.79*S(t),14.79*S(k*T/32)*C(t)]
  pole(0,.4,0,16.23,1.95,stone,32,1)
  pole(0,1.79,0,15.97,.86,ink,32,1)
  box(31.4,1.2,0,33,1.23,5.88,0x967449,true)
  for(const s of [-1,1])box(31.4,2.41,s*2.84,33,1.21,.085,steel)
  for(let k=0;k<32;k++){
   strip(p(k,0),p(k+1,0),p(k+1,-.09),p(k,-.09),0x6f8587)
   const uv=(i,j)=>[...p(i,j*PI/24),i/7,1-j/12]
   for(let j=0;j<12;j++){
    patch(uv(k,j),uv(k+1,j),uv(k+1,j+1),uv(k,j+1),panels,WHITE,.9+.09*C(k*.35))
    if(j>2)beam(p(k,j*PI/24),p(k+1,j*PI/24),.082,ivory)
    if(k%4===0)beam(p(k,j*PI/24),p(k,(j+1)*PI/24),.063,stone)
   }
   beam(p(k,0),p(k+1,0),.19,0xffdca8,LIT)
  }
 })
}
// https://a61.com.sg/projects/helix-bridge
// https://www.ctrlshift.gov.sg/stories/engineering-marvels/marina-bay/
function helix(){
 const h=surface(2,2,g=>rect(g,'#cfd8d7',0,0,2,2))
 materials[h].night=surface(2,2,g=>rect(g,'#6eadf3',0,0,2,2),2)
 const pts=[[103.860253,1.286288],[103.86047,1.286736],[103.860546,1.286987],[103.860609,1.287286],[103.860608,1.28788],[103.86042,1.288657],[103.860316,1.288929]]
 const line=[]
 let length=0
 for(let j=0;j<pts.length-1;j++){
  const a=x(pts[j][0]),b=z(pts[j][1]),dx=x(pts[j+1][0])-a,dz=z(pts[j+1][1])-b
  const l=Math.hypot(dx,dz),n=Math.ceil(l/2.7)
  for(let i=0;i<n;i++)line.push([a+i*dx/n,b+i*dz/n,length+l*i/n])
  length+=l
 }
 line.push([x(pts.at(-1)[0]),z(pts.at(-1)[1]),length])
 let prev
 for(const [i,[a,b,d]] of line.entries()){
  const [c,e]=line[Math.min(i+1,line.length-1)],[f,g]=line[Math.max(0,i-1)]
  const m=Math.hypot(c-f,e-g),u=(g-e)/m,v=(c-f)/m
  const y=.19+Math.min(7.4,d*.117,(length-d)*.137)
  const p=(k,r)=>[a+u*k,y+r,b+v*k]
  const q=(arm,t)=>{
   const dir=arm===1?1:-1,r=arm===1?5.81:4.17
   const angle=d*.196*dir+t
   return p(C(angle)*r,2.72+S(angle)*r*.91)
  }
  if(prev){
   strip(prev.p(-3.23,0),prev.p(3.23,0),p(3.23,0),p(-3.23,0),0x93837a)
   for(let s of [-1,1]){
    strip(prev.p(s*3.23,0),prev.p(s*3.23,-.64),p(s*3.23,-.64),p(s*3.23,0),steel)
    beam(prev.p(s*3.23,1.23),p(s*3.23,1.23),.09,WHITE,lights)
    beam(p(s*3.23,0),p(s*3.23,1.23),.078,ivory)
    for(let k=0;k<3;k++){
     const t=k*T/3
     beam(prev.q(s,t),q(s,t),s===1?.218:.172,WHITE,s===1?h:lights)
     if(i%2===0)beam(q(1,t),q(-1,t),.092,stone)
    }
   }
   if(i%6<4)strip(prev.p(-1.73,5),prev.p(1.73,5),p(1.73,5),p(-1.73,5),0x9db4bb)
   if(i%21===0&&length-d>22){
    pole(a,y/2-.59,b,.96,y,stone,12,1)
    for(let s of [-1,1])beam(p(0,-y*.76),p(s*3,-.47),.37,stone)
   }
  }
  prev={p,q}
 }
}
export function marina(){
 prepare()
 hotel()
 lotus()
 orb()
 flyer()
 esplanade()
 grove()
 conservatory(103.8646594,1.2845289,.34,84,47,38,21)
 conservatory(103.8660277,1.28386,.57,58,43,58,17)
 merlion()
 helix()
}

// Jewel and control tower. OSM ways 744520551 and 173010406.
// CNA's Inside Jewel describes the low roof profile as 200 × 150 × 37.08 m.
export function changi(){
 prepare()
 const sign=label('J E W E L','#102e39','#fbfdff',4,'CHANGI AIRPORT',2)
 at(103.9897474,1.360219,.455,()=>{
  const ring=[[.04,12],[.08,22],[.125,27],[.18,30],[.24,32.7],[.31,34.8],[.38,36.3],[.45,37.08],[.52,36.9],[.59,36.4],[.66,35.2],[.725,33.5],[.78,31.35],[.83,28.92],[.876,26.21],[.914,23.22],[.947,20],[.97,16.44],[.987,12.4],[1,8.21],[.997,4.45],[.977,1.2]]
  const n=112
  const p=(i,j)=>{
   let [r,y]=ring[i],a=(j+(i%2)*.5)*T/n
   return [99.8*r*C(a)-10*(1-r),y,75*r*S(a)-3*(1-r)]
  }
  for(let i=1;i<ring.length;i++){
   for(let j=0;j<n;j++){
    const a=p(i-1,j),b=p(i-1,j+1),c=p(i,j+1),d=p(i,j)
    const tone=.82+.15*C(j*T/n+.6)+.08*S(i*.67)+.026*S(j*109+i*6)
    const color=i<11?0x9cc9d6:i<16?0x79aabd:i<19?0x5891a4:0x366875
    const u=i%2?b:a,v=i%2?d:c
    strip(a,b,v===d?d:c,null,color,tone)
    strip(c,d,u,null,color,tone*.932)
    beam(a,d,.108,ivory);beam(u,v,.11,stone);beam(d,c,.126,ivory)
    if(i===20&&j%3===0)beam(d,[d[0],0,d[2]],.25,steel)
   }
  }
  pole(-10,6,-3,3.9,12,0x296679,32,1)
  pole(0,.61,0,73,1.2,stone,48,1)
  box(0,4,74,21,8,3,glass)
  box(0,8.45,78,35,.56,16,ivory)
  wall(0,5.19,75.61,13,4,0,WHITE,sign)
  for(let s of [-1,1]){
   box(s*125,9.37,7,52,4.22,6.5,0x52798c)
   box(s*125,11.45,7,52,.44,7.15,ivory)
   for(let j=0;j<9;j++)box(s*(101+j*6),9.38,7,.3,4.36,6.76,ivory)
  }
 })
 at(103.9893342,1.3591688,.4,()=>{
  const ring=(y,b,h,w,c)=>pole(0,y+h/2,0,b,h,c,40,w/b)
  ring(0,12,7,9,stone);ring(6,8.5,46,6.41,0xd8d0b6)
  for(let j=0;j<24;j++){
   let a=j*T/24
   beam([C(a)*8.58,6,S(a)*8.58],[C(a)*6.47,52,S(a)*6.47],.27,j%3?ivory:0x607a7e)
  }
  ring(50,6.64,6,11.3,0xc3b793);ring(55.75,11.3,1.05,11.5,ivory)
  for(let j=0;j<3;j++){
   ring(56.8+j*2.21,10.6,1.85,11.72,0x284557)
   ring(58.65+j*2.21,12,.36,12,stone)
  }
  ring(63.4,11.3,1.48,9.15,0xa49d8d);ring(64.8,8.5,2.2,8.3,0x283b43)
  ring(67,8,1.5,5.55,ivory)
  blob(0,71.36,0,5.37,5.18,5.37,0xe8e2d1,24,14)
  pole(0,76.15,0,.18,4.7,0xededeb)
  for(let j=0;j<6;j++)blob(C(j*T/6)*10.7,63.91,S(j*T/6)*10.7,.15,.21,.15,0xff3525,6,4)
 })
}
