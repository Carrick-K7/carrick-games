import {gloveFinger,glovePad,gripRib} from './glove-shape.mjs'
import {relaxPanel} from './panel-uv.mjs'
import {Vector3 as V} from '../dist/vendor/three.module.js'
import {Sculpt,reliefChart,PI,TAU,cos,sin,clip,max,min,abs,vec,sp} from './mesh.mjs'
const soot=0x282621,web=0x494738,pale=0x867e67,ink=0x1e211e,trim=0x5a5649
const size=.001957
const plain=()=>[0,0]
const relief=4,grip=reliefChart(1/size,relief)
const textile=reliefChart(1/size,2)
function wearer(g,part='main',side=1,light=1.18){
 g.use('uniform',[light,light,light],([x,y,z],n)=>{
  let h=932-y,k=abs(n[0])>abs(n[2])*1.26
  if(part==='back')return [clip(1317+x*.981,1241,1388)/1672,1-clip(h,170,372)/941]
  if(part==='vest')return [clip(356-x*.956,261,451)/1672,1-clip(h,178,401)/941]
  if(part==='thigh'||part==='shin'||part==='boot'){
   const dx=side*(h<=500?50:h<670?54+(h-500)*.112:h<827?73+(h-670)*.056:84);
   let d=(x-side*52)*.9
   if(k){let sx=829+z*.92;
    if(h>825)sx=clip(845+z*.9,h<876?816:740,875)
    else sx=clip(sx,h<690?785:806,h<620?866:878)
    return [sx/1672,1-clip(h,418,929)/941]
   }
   if(h>820)d=clip(d,-22,22)
   if(h>611&&h<693)d=clip(d,-29,29)
   return [(n[2]>0?1317+dx+d:356-dx-d)/1672,1-clip(h,420,929)/941]
  }
  if(part==='head'){
   if(k)return [clip(820+z*.93,757,871)/1672,1-clip(h,11,159)/941]
   return [(n[2]>0?1317+x*.94:356-x*.94)/1672,1-clip(h,11,164)/941]
  }
  if(part==='arm')return [clip(833+z*.49,806,864)/1672,1-clip(h,180,367)/941]
  if(k)return [clip(822+z*.86,749,918)/1672,1-clip(h,151,475)/941]
  return [(n[2]>0?1317+clip(x,-100,100)*.92:356-clip(x,-100,100)*.92)/1672,1-clip(h,148,486)/941]
 },.002)
 return g
}
function finish(g){
 g.reliefByMaterial={rubber:relief,painted:relief}
 for(let p of g.parts.values()){
  for(let i=0;i<p.v.length;i+=11)for(let j=0;j<3;j++)p.v[i+j]*=size
  for(let i=0;i<p.pieces.length;i+=8)for(let j=0;j<4;j++)p.pieces[i+j]*=size
 }
 return g
}
// Separate the shoulder cap at a sewn edge. Follow the remaining length
// in one chart, with the open seam on the inside of the sleeve.
function tailored(g,s,shoulder,elbow,hand){
 const hi=g.l===2,xyz=([x,y,z])=>new V(x,932-y,z)
 const B=xyz(elbow),A=xyz(shoulder).lerp(B,-.20),C=xyz(hand),K=hi?42:17,N=hi?22:10
 const frames=[],p0=B.clone().lerp(A,.20),p1=B.clone().lerp(C,.23)
 const curve=t=>{
  if(t<.38)return A.clone().lerp(p0,t/.38)
  if(t>.625)return p1.clone().lerp(C,(t-.625)/.375)
  const f=(t-.38)/.245
  return p0.clone().lerp(B,f).lerp(B.clone().lerp(p1,f),f)
 }
 let u=new V(s,0,0),length=0
 for(let i=0;i<=K;i++){
  const t=i/K,c=curve(t),axis=curve(t+.007).sub(curve(t-.007)).normalize()
  const b=new V().crossVectors(u,axis).normalize()
  u=new V().crossVectors(axis,b).normalize()
  const r=t<.16?2+44*Math.sqrt(1-(1-t/.16)**2):t<.44?46-(t-.16)*23:t<.60?39-4*sin((t-.44)*19.6):t<.9?38-37*(t-.6):27-49*(t-.9)
  if(i)length+=c.distanceTo(frames[i-1].c)
  frames.push({c,a:axis,u,b,t,r,length})
 }
 const surf=(k,angle,offset=0)=>{
  const {c,u,b,a,t,r}=frames[k],pulse=sin(t*90+.82*cos(angle*3)+1.2*sin(angle*2+t*6))
  const f=sin(angle*2+t*31)*.036+.043*pulse+.021*cos(t*72+angle*5)
  const d=r*(1+f)+offset
  return c.clone().addScaledVector(u,d*cos(angle)).addScaledVector(b,d*.96*sin(angle)).addScaledVector(a,1.6*sin(angle*2+t*7)).toArray()
 }
 g.joint('upper'+s)
 // Seed from the slant height and mean circumference of adjacent rings.
 // The end of the cuff tapers quickly. Bound the initial step there.
 const cap=Math.max(1,Math.round(K*.064))
 const pts=[],tri=[],lights=[],along=[0]
 for(let k=1;k<=K;k++){
  const a=frames[k-1],b=frames[k]
  const height=Math.hypot(b.length-a.length,b.r-a.r)
  along.push(along.at(-1)+Math.min(.147,height/(TAU*.5*(a.r+b.r))))
 }
 g.use('cloth',[.97,.975,.98],{chart(points){
  const {c,u,b}=frames[0]
  const flat=points.map(p=>{
   const v=new V(...p).sub(c)
   return [v.dot(u)*.0026,v.dot(b)*.0026]
  })
  const cut=2*N*cap
  const top=relaxPanel(points,tri.slice(0,cut),flat)
  const sleeve=relaxPanel(points,tri.slice(cut),points.map(p=>p.uv.map(z=>z*.72)))
  return (face,j)=>face<cut?top[j]:sleeve[j]
 }})
 // Stop the camouflage underneath the gauntlet. Continue the same
 // wrist curve with a fitted cuff instead of running the printed sleeve
 // to the middle of the moving palm.
 const last=K-(hi?6:2)
 for(let k=0;k<=last;k++)for(let i=0;i<=N;i++){
  const a=i*TAU/N-PI,p=surf(k,a),b=pts.length,c=b+N+1
  p.uv=[i/N,along[k]-along[cap]]
  pts.push(p);lights.push(.97+.063*sin(90*k/K+cos(a*3)))
  if(i<N&&k<last)tri.push([b,c,b+1],[b+1,c,c+1])
 }
 g.poly(pts,tri,null,lights)
 if(hi){
  for(const a of [-.93,1.49]){
   const path=frames.slice(2,last).map((_,j)=>surf(j+2,a,.48))
   g.use('cloth',0x9a927f,textile)
   g.tube(path,1.03,4)
  }
  g.use('cloth',0xe2d8c9,p=>p.uv)
  const inset=[],faces=[]
  for(let k=16;k<=24;k++)for(let j=0;j<5;j++){
   const a=.065+.26*(j-2),p=surf(k,a,2.1),t=inset.length
   p.uv=[.032*j,.03*(k-16)]
   inset.push(p)
   if(j<4&&k<24)faces.push([t,t+5,t+1],[t+1,t+5,t+6])
  }
  const fabric=relaxPanel(inset,faces)
  inset.forEach((p,i)=>p.uv=fabric[i])
  g.poly(inset,faces)
  // A flexible pad follows the sleeve curve, clear of the identity tape.
  const shield=[],quads=[],value=[]
  for(let k=16;k<=25;k++)for(let j=0;j<=6;j++){
   const h=(k-16)/9,w=(j-3)/3,span=.57-.17*abs(2*h-1)**4
   const bevel=(1-Math.pow(w,4))*sin(Math.PI*h)
   const p=surf(k,.065+span*w,3.1+bevel*4.3),idx=shield.length
   p.uv=[j*.024,h*.245];shield.push(p);value.push(.79+.21*bevel)
   if(j<6&&k<25)quads.push([idx,idx+7,idx+1],[idx+1,idx+7,idx+8])
  }
  g.use('soft',[.73,.75,.71],p=>p.uv)
  const patch=relaxPanel(shield,quads)
  shield.forEach((p,i)=>p.uv=patch[i])
  g.poly(shield,quads,null,value)
  g.use('soft',[1.23,1.22,1.15],textile)
  for(const edge of [0,6])g.tube(Array.from({length:10},(_,j)=>shield[edge+j*7]),1.15,5)
 }
 g.joint('elbow'+s)
 // One section through the glove cuff and its compression band.
 // A separate rigid cylinder clips the cuff under wrist flexion.
 const rim=hi?[
  [.803,22,.37],[.834,32.9,.9],[.852,34.6,1.13],[.866,34.4,.84],
  [.872,32.3,.45],[.885,31.6,.67],[.914,29.4,.58],[.919,28.85,.35],
  [.924,27.19,.89],[.948,25.5,1.12],[.973,20.8,1],[.994,12.7,.58]
 ]:[[.829,23,.5],[.866,34.8,.94],[.893,34,.45],[.948,25.5,.98],[.994,12.7,.54]]
 const count=hi?16:9,ref=frames[K]
 const at=(t,r,angle)=>curve(t).addScaledVector(ref.u,r*cos(angle)).addScaledVector(ref.b,r*sin(angle)).toArray()
 const cuff=[],sides=[],colors=[]
 let reach=0
 for(const [k,[t,r,value]] of rim.entries()){
  if(k)reach+=Math.hypot(r-rim[k-1][1],curve(t).distanceTo(curve(rim[k-1][0])))
  for(let i=0;i<=count;i++){
   const angle=TAU*(i/count-.5),p=at(t,r,angle),a=cuff.length,b=a+count+1
   p.uv=[.34*i/count,.0037*reach]
   cuff.push(p);colors.push(value+.032*cos(angle*6))
   if(k<rim.length-1&&i<count)sides.push([a,b,a+1],[a+1,b,b+1])
  }
 }
 const binding=relaxPanel(cuff,sides)
 cuff.forEach((p,i)=>p.uv=binding[i])
 g.use('weave',[.685,.672,.614],p=>p.uv)
 g.poly(cuff,sides,null,colors,count)
 if(hi){
  // Bent hook and loop tab. Ends lap under the upper and lower lips.
  const p=[],f=[],shade=[]
  for(const [k,[t,r]] of rim.slice(3,8).entries()){
   for(let j=-2;j<=2;j++){
    const a=p.length,low=k===0||k===4||abs(j)===2
    p.push(at(t,r+(low?-1.34:j===-1?2.26:1.36),TAU*j/count))
    shade.push(low?.43:k===1?.74:j===-1?1.24:.85)
    if(k&&j>-2)f.push([a-6,a-1,a-5],[a-5,a-1,a])
   }
  }
  g.use('rubber',0x424136,grip)
  g.poly(p,f,null,shade)
 }
 g.joint('upper'+s)
 const c=frames[Math.round(K*.23)].c
 g.setPivot(c.x,c.y,c.z,.556,0,s*.11)
 g.use('cloth',0xa9a18e,textile)
 g.box(s*38,0,0,14,64,53,hi?5:0)
 g.use('soft',[1.26,1.28,1.17],textile)
 g.box(s*46,0,0,5,33,44,hi?2:0)
 g.use('unit',0xffffff,plain)
 for(let i=-1;i<=1;i++)g.box(s*49,0,i*7,2,20,3.6,0,[.48,0,0])
 g.restore()
}

// Woven shoulder straps, shaped to lie flat beneath the collar and pack.
function harness(g,s){
 const hi=g.l===2
 const path=[[s*52,222,-84],[s*54,197,-80],[s*58,171,-66],[s*60,154,-43],
  [s*61,145,-19],[s*62,145,12],[s*63,155,49],[s*59,172,73],[s*54,205,91]]
 const bands=path.map(([x,h,z],i)=>{
  const [,a,b]=path[max(0,i-1)],[,c,d]=path[min(i+1,path.length-1)]
  const length=Math.hypot(c-a,d-b)
  return [x,932-h,z,(b-d)/length,(a-c)/length]
 })
 const strap=(w,r,level)=>{
  const rows=bands.map((_,k)=>[k,0,0,w,r])
  g.loft(rows,8,.5,null,([u,,v],a,k)=>{
   const [x,y,z,dy,dz]=bands[k]
   return [x+u,y+(v-level)*dy,z+(v-level)*dz]
  })
 }
 g.use('weave',[1.18,1.13,1.01],textile)
 strap(12,5,0)
 g.use('rubber',0x464434,grip)
 strap(7,1.7,5)
 if(!hi)return
 g.use('rubber',0x252820,grip)
 g.box(s*56,932-182,-79,21,14,6,1.3,[.52,0,s*-.11])
 // Folded end and a short keeper above the buckle.
 g.use('weave',[.93,.95,.92],textile)
 g.box(s*59,932-166,-66,16,18,5,1,[.67,0,-s*.11])
 g.use('rubber',0x424436,grip)
 g.box(s*58,932-168,-68,26,6,5,1,[.65,0,-s*.11])
 g.use('rubber',0x847963,grip)
 for(const off of [-4.5,3])g.box(s*56,932-182+off,-82+off*.49,18,2.8,3,0,[.52,0,s*-.11])
 for(const u of [-1,1]){
  g.box(s*56+u*8,932-182,-82,2.8,13,3,0,[.52,0,s*-.11])
  g.tube(bands.map(([x,y,z,dy,dz])=>[x+u*9.5,y-dy*4,z-dz*4]),.67,4)
 }
}

function gloves(g,s,[x,h,z]){
 const hi=g.l===2
 // Cup the fore-end with the palm, with the thumb and fingertips on opposing sides.
 if(s<0){x+=2;h-=5}
 g.joint('hand'+s)
 g.use('weave',[.61,.612,.58],textile)
 if(s===1)glovePad(g,hi,x+4,932-h,z,18,27,28,hi?14:7,hi?8:4,.73)
 else glovePad(g,hi,x-5,932-h,z,18,22,34,hi?14:7,hi?8:4,.73)
 const finger=points=>{
  const curve=points.map(([dx,dh,dz])=>[x+dx,932-h-dh,z+dz])
  const radii=points.length===5?[6.55,6.3,5.64,5.49,4.81]:[6.71,6.34,5.71,4.96]
  const surface=gloveFinger(g,hi,curve,radii)
  if(hi){
   const target=points.length===5?[.95,-.51,0]:points[0][2]>0?[s,.74,0]:[.86,0,-.57]
   let best=-Infinity,center=0
   for(let i=0;i<8;i++){
    const a=surface(1,i),b=surface(1,i,1)
    const score=target.reduce((n,k,j)=>n+k*(b[j]-a[j]),0)
    if(score>best){best=score;center=i}
   }
   g.use('rubber',0x2d2c28,grip)
   // Scale the inspection glove rib to the narrow finger panel.
   gripRib(g,(u,v,h)=>surface(1+(u-1)*1.29,center+(v-center)*1.25,h*.38),1,center)
   g.use('weave',[.79,.765,.72],textile)
  }
 }
 g.use('weave',[.79,.765,.72],textile)
 if(s===1)finger([[3,-7,21],[-11,-17,17],[-23,-25,8],[-21,-28,-7]])
 else finger([[-10,0,17],[-8,-12,7],[-6,-22,-8],[-3,-27,-21]])
 if(!hi){
  // A continuous mitten at distance. Keep the channel between the two
  // finger pairs, but remove the two internal walls and buried root caps.
  const along=s>0?new V(0,1,0):new V(0,0,1),far=s>0?19.2:21.5
  const arc=(s>0?[[11,0,-16],[1,0,-31],[-14,0,-26],[-23,0,-12]]:
   [[-2,12,0],[16,9,0],[25,-7,0],[21,-24,0]]).map(([u,v,w])=>new V(x+u,932-h-v,z+w))
  const ring=[[-1,-2],[-.91,5],[-.54,8],[0,6],[.54,8],[.91,5],[1,-2],[0,-7]]
  const p=[],f=[],shade=[]
  for(const [i,c] of arc.entries()){
   const bend=arc[min(3,i+1)].clone().sub(arc[max(0,i-1)]).cross(along).normalize()
   const scale=i===3?.83:1
   for(const [k,[u,v]] of ring.entries()){
    const a=p.length,b=i*8+(k+1)%8
    p.push(c.clone().addScaledVector(along,u*far*scale).addScaledVector(bend,v*scale).toArray())
    shade.push(k===3?.58:v<0?.76:1)
    if(i)f.push([a-8,a,b-8],[b-8,a,b])
   }
  }
  // Keep the curved end closed when the support hand leaves the gun.
  for(let i=0;i<6;i++)f.push([31,25+i,24+i])
  g.poly(p,f,null,shade)
  return
 }
 for(let j=0;j<4;j++){
  if(s===1){
   const y=-17+11.5*j
   finger([[11,y,-19],[1,y-2,j===0?-39.5:-31],[-14,y-2,-26],[-23+.46*j,y,-12+j*.46]])
  }else{
   const k=-19+j*13
   finger([[-2,14,k],[16,10,k-1],[26,-5,k-1],[25,-18,k-3],[22,-29+j*1.5,k-4]])
  }
 }
 // The guard follows the dorsal superellipsoid, with the border sunk
 // into the textile. Its four crowns line up with the finger roots.
 const exponent=2/.73
 const back=(u,v,offset)=>{
  const y=s>0?-u:v,zp=s>0?v:u,ry=s>0?27:22,rz=s>0?28:34
  const f=max(.026,1-(abs(y)/ry)**exponent-(abs(zp)/rz)**exponent)
  return [x+s*((s>0?4:5)+18*f**(1/exponent)+offset),932-h+y,z+zp]
 }
 g.use('rubber',0x393833,grip)
 for(let j=0;j<4;j++){
  const points=[],tris=[],shade=[],centre=(j-1.5)*(s>0?11:13.3)
  for(const [r,v] of [[0,-18],[.65,-14],[1,-7],[.9,.5],[0,4]]){
   for(let i=-2;i<=2;i++){
    const t=i/2,at=points.length,f=1-t**4
    const u=centre+t*(s>0?5.27:6.34)*(.76+.24*r)
    const offset=4.7*r*f-1.85
    points.push(back(u,v+(s<0?8:0),offset))
    shade.push(.66+.33*f+.25*r)
    if(i>-2&&at>5){
     if(s>0)tris.push([at-6,at-1,at-5],[at-5,at-1,at])
     else tris.push([at-6,at-5,at-1],[at-5,at,at-1])
    }
   }
  }
  g.poly(points,tris,null,shade)
 }
}

// Keep the trouser and boot seams on four fixed pattern edges. Choosing
// a projection from the normal of each folded triangle produced stray
// patches of the side panel on the front of the garment.
function garment(g,rows,n,power,fold){
 const project=g.project
 const stations=rows.map(([h,x,z,w,d],j)=>Array.from({length:n},(_,i)=>{
  const a=i*TAU/n,[r,dy,light]=fold?fold(a,rows.length-1-j,[932-h]):[1,0,1]
  return {p:new V(x+w*r*sp(cos(a),power),932-h+dy,z+d*r*sp(sin(a),power)),light}
 }))
 const at=(i,j)=>stations[clip(j,0,rows.length-1)][(i+n)%n].p
 for(let panel=0;panel<4;panel++){
  const points=[],normals=[],lights=[],indices=[]
  const axis=[cos(panel*PI/2),0,sin(panel*PI/2)]
  g.project=p=>project(p,axis)
  for(let j=0;j<rows.length;j++)for(let k=0;k<=n/4;k++){
   const i=(Math.floor(panel*n/4-n/8)+k+n)%n
   const tangent=at(i+1,j).clone().sub(at(i-1,j))
   const normal=tangent.cross(at(i,j+1).clone().sub(at(i,j-1))).normalize()
   const a=points.length,b=a+n/4+1
   points.push(at(i,j).toArray())
   normals.push(normal.toArray())
   lights.push(stations[j][i].light)
   if(j<rows.length-1&&k<n/4)indices.push([a,a+1,b],[a+1,b+1,b])
  }
  g.poly(points,indices,normals,lights)
 }
 g.project=project
}

function boots(g,s){
 const x=52*s,hi=g.l===2,mid=g.l>0
 g.joint('foot'+s)
 wearer(g,'boot',s,.92)
 const top=[[809,x,0,23,27],[832,x,1,28,34],[856,x,1,27,34],[876,x,-6,29,41],
  [891,x,-22,32,58],[898,x,-34,33,69],[909,x,-36,34,74],[919,x,-36,34,74]]
 garment(g,mid?top:top.filter((_,i)=>i!==1&&i!==5),hi?24:8,.74)
 // The sole uses the same last as the upper. Both feet meet the ground
 // on the tread, with a shallow arch just ahead of the heel.
 const rubber=c=>g.use('rubber',c,grip)
 if(mid)rubber(0x292821)
 g.loft([[1,x,-36,33,74],[hi?12:15,x,-36,35,75],[18,x,-36,34.3,74.9]],hi?20:mid?12:8,.69,
  (a,k)=>[1,k===0?6.3*Math.exp(-((sin(a)-.31)**2)/.038):0,k===2?1.3:1])
 if(!hi)return
 rubber(0x393830)
 g.loft([[12,x,-36,35.1,75.2],[15,x,-36,35.3,75.5]],20,.69)
 rubber(0x181915)
 for(const z of [-95,-79,-63,-47,-31,8,24]){
  const span=z===-95||z===24?20:27
  g.box(x,932-929,z,2*span,5,11)
 }
 const pin=(from,to,r)=>g.pin([x+from[0],932-from[1],from[2]],[x+to[0],932-to[1],to[2]],r,5)
 const tongue=[-32,-32,-33,-39,-45,-69]
 for(let i=0;i<5;i++){
  const h=837+9*i
  for(const side of [-1,1]){
   const a=[15*side,h,tongue[i]],b=[-15*side,h+9,tongue[i+1]]
   const mid=[0,h+5,(a[2]+b[2])*.5-7.4+side*.83]
   rubber(0x2c2e29);pin([a[0],h,a[2]+3],a,2.9)
   rubber(0x786c55);pin(a,mid,1.2);pin(mid,b,1.2)
  }
 }
 // Welt and heel pull loop.
 rubber(0x575346)
 g.tube(Array.from({length:21},(_,i)=>{
  const a=i*TAU/20
  return [x+35.1*sp(cos(a),.69),16,-36+75.1*sp(sin(a),.69)]
 }),.95,4)
 g.tube([[x-7,78,28],[x-7,110,35],[x+7,110,35],[x+7,78,28]],2.6,5)
}

// The brow, socket, nose and upper lids follow one facial surface. Form the
// eyelids around the sclera so a profile never exposes the back of an eye.
function face(g){
 const hi=g.l===2,paint=c=>g.use('painted',c,grip)
 const bell=x=>Math.exp(-x*x)
 const orbit=(x,h)=>bell((abs(x)-16.5)/10)*bell((h-70)/5.8)
 const depth=(x,h)=>{
  const u=abs(x),ridge=clip((h-55)/30)
  return 65-.0047*u*u-.0000037*u**4
   +2.7*bell((h-61)/4.8)*bell((u-17)/15)-2.93*orbit(x,h)
   +2.1*bell((h-78)/6.5)*bell((u-21)/11)
   +11.4*ridge*bell(u/(4.3+ridge*1.6))-7*clip((49-h)/8)
   -28*clip((u-23)/23)**2.4-6*clip((h-75)/11)**2
 }
 const strip=(side,n,layers,point)=>{
  const pos=[],triangles=[],shade=[]
  for(let j=0;j<=layers;j++)for(let i=0;i<=n;i++){
   const [x,y,z,c=1]=point(i/n,j/layers)
   const a=pos.length,b=a+n+1
   pos.push([side*x,932-y,-depth(x,y)-z])
   shade.push(c)
   if(i<n&&j<layers){
    if(side>0)triangles.push([a,a+1,b],[a+1,b+1,b])
    else triangles.push([a,b,a+1],[a+1,b,b+1])
   }
  }
  g.poly(pos,triangles,null,shade)
 }
 // Use one indexed mask, open only along the two eye apertures.
 // The bridge, temples and corners share their vertices across the
 // horizontal seam. There is no floating skin sheet under either eye.
 const inner=hi?5:3,opening=hi?16:g.l?8:4,outer=hi?7:4,half=inner+opening+outer
 const contour=(s,u,v)=>{
  const x=8.7+15.7*u,k=u===1?0:sin(u*PI)**.75
  const y=70.1-.061*(x-16.5)+.135*s+(v-.54)*k*(3.3+.51*(1-u))-.14*sin(2*u*PI)*k
  const z=.27+k*(.98-.32*(2*v-1)**2)
  return [x,y,z,.47+.32*sin(v*PI)+.15*k+.056*v]
 }
 const mask=(x,below,step)=>{
  const w=abs(x),s=x>0?1:-1,u=clip((w-8.7)/15.7),k=sin(u*PI)
  const [a,h,d]=contour(s,u,g.l?(below?1:0):.5)
  const corner=bell((w-a)/1.9)
  const seam=h-.135*s*clip(1-w/8.7)
  const r=step*min(1,abs((below?87:43)-seam)/14)
  const y=seam+(below?r:-r),bridge=bell(w/5.5),rim=bell((w-16)/12)
  const roll=clip(r/(below?3.5:2.32))
  const falloff=1-roll*roll*(3-2*roll)
  const fold=(below?.105:.17)*bell((r-(below?2.25:1.74))/.48)*k
  const base=.41*bridge-.127*bell((y-74)/1.66)*rim
  const lift=(d+.24-base+.12*k*sin(PI*roll*2))*corner*falloff
  const tone=.832-.305*orbit(x,y)-.218*bell((y-52)/7)+.045*bell((y-77)/4)
   -.56*clip((w-23)/23)-.217*bell((y-65)/3.1)*rim+.035*bridge
   +.017*sin(1.06*x+.38*y)*cos(.83*y-1.24*x)
   +corner*(.114*k*bell((r-.54)/.39)-.15*bell(r/.26))-fold
  return [x,932-y,-depth(x,y)-base-lift,g.l?tone:tone*(1-.62*k*bell(r/1.55))]
 }
 paint(0xae795a)
 const points=[],tris=[],values=[],middle=[]
 const quad=(a,b,c,d)=>tris.push([a,b,c],[b,d,c])
 for(const below of [false,true]){
  const rings=hi?[0,.28,.6,1.07,1.67,2.19,3.12,4.45,6,8.2,11,14]:g.l?[0,.57,1.69,3.23,6.2,10,14]:[0,2.16,5.84,10.5,14]
  if(!below)rings.push(...(hi?[18,23]:[21]))
  let prev
  for(const step of rings){
   const row=[]
   for(let col=-half;col<=half;col++){
    const t=abs(col),i=t-inner
    const x=Math.sign(col)*(i<0?8.7*t/inner:i<=opening?8.7+15.7*i/opening:24.4+22.1*(i-opening)/outer)
    // The distant figure has no separate eye patch. Close its
    // opening on a shared shaded centre row instead.
    if(below&&!step&&(!g.l||i<=0||i>=opening)){
     row.push(middle[col+half]);continue
    }
    const [a,b,c,tone]=mask(x,below,step)
    row.push(points.length)
    if(!below&&!step)middle.push(points.length)
    points.push([a,b,c]);values.push(tone)
   }
   const [top,bottom]=below?[prev,row]:[row,prev]
   if(prev)for(let i=0;i<2*half;i++){
    quad(top[i],top[i+1],bottom[i],bottom[i+1])
   }
   prev=row
  }
 }
 g.poly(points,tris,null,values)
 if(!g.l)return
 for(const s of [-1,1]){
  const eye=(u,v)=>contour(s,u,v)
  // The narrow waterline closes the rim exactly, including at the
  // canthi. Extend the iris just under it and shade the upper cornea.
  paint(0x96867a)
  strip(s,opening,hi?6:3,(u,v)=>{
   const [x,y,z,b]=eye(u,v)
   return [x,y,z,b*(.74+.22*sin(PI*u)+.075*v-.186*bell(v/.21))]
  })
  paint(0x724331)
  for(const lower of [0,1])strip(s,opening,1,(u,v)=>{
   const [x,y,z]=eye(u,lower),edge=lower?v:1-v
   return [x,y,z+.24*edge,.56+.11*edge+.24*lower]
  })
  // The iris follows the cornea; clip it under the lids. Its outer
  // edge narrows at the base instead of filling a rectangular strip.
  paint(0x392a22)
  strip(s,hi?13:4,hi?8:2,(u,v)=>{
   const w=(u-.5)*.398*Math.sqrt(1-.45*(2*v-1)**2)
   const [x,y,d]=eye(.485+w,.015+.968*v)
   return [x,y,d+.16,.55+.78*sin(u*PI)*v+.164*cos(u*PI*16+v*.7)*v]
  })
  {
   paint(0x1c1614)
   strip(s,hi?9:4,hi?6:3,(u,v)=>{
    const [x,y,d]=eye(.485+(u-.5)*.149*Math.sqrt(1-.97*(2*v-1)**2),.11+.74*v)
    return [x,y,d+.35]
   })
   paint(0xf6e7d1)
   const [x,y,z]=eye(.485+s*.056,.29)
   if(hi)g.pod(s*x,932-y,-depth(x,y)-z-.46,.27,.23,.18,7,4)
   else{
    const h=932-y,f=-depth(x,y)-z-.54
    g.poly([[s*x-.23,h-.18,f],[s*x,h+.16,f],[s*x+.22,h-.06,f]],[[0,1,2]])
   }
  }
  paint(0x38261e)
  strip(s,hi?19:5,1,(u,v)=>{
   const [x,y,d]=eye(u,0)
   return [x,y+(v-.84)*(.16+.28*sin(u*PI)),d+.434,.63+.47*u]
  })
  paint(0x473125)
  strip(s,hi?22:6,hi?4:1,(u,v)=>{
   const x=5.3+24.4*u,h=65.61-2.04*sin(PI*u*.95)-1.1*u+.23*s
   const taper=.11+.89*max(0,sin(PI*u**.78))**.47
   const width=(3.15-.83*u)*taper
   const grain=hi?.104*sin(68*u+v*3.9)+.068*cos(39*u+v*5):0
   return [x,h+width*(v-.5)+grain,.19+.56*sin(v*PI)*taper+.14*taper,
    .6+.49*v+.65*(1-taper)+grain*1.14]
  })
 }
}

function headgear(g){
 const hi=g.l===2,mid=g.l>0,N=hi?36:mid?16:10
 const cloth=(v=1)=>g.use('weave',[v,v*.98,v*.84],textile)
 const solid=c=>g.use('rubber',c,grip)
 const pipe=(points,r,n=hi?6:4)=>g.tube(points.map(([x,h,z])=>[x,932-h,z]),r,n)
 const shell=(rows,n=N,power=1,f)=>g.loft(rows.slice().reverse().map(([h,...p])=>[932-h,...p]),n,power,f)
 const arc=(fn,n=N)=>Array.from({length:n+1},(_,j)=>fn(TAU*j/n))
 g.joint('head')
 cloth(.77)
 shell([[87,0,-4,40,48],[118,0,-7,37,41],[132,0,-8,45,45],[146,0,-8,44,47],[156,0,-10,53,53],[163,0,-10,47,51],[179,0,-13,55,55]],hi?24:12,1,
  (a,k)=>[1+.057*sin(a*3+k*1.5),3.3*sin(2*a+.79*k),.85+.13*cos(2*a+2.6*k)])
 solid(0x302c25)
 shell([[32,0,-2,43,50],[57,0,-3,48,54],[79,0,-5,46,51],[102,0,-6,39,43],[129,0,-14,30,39]],N,.85)
 face(g)
 // The folded gaiter follows the bridge of the nose, falling away at
 // the cheekbones and gathering under the chin. Keep its silhouette at range.
 cloth(.84)
 const K=hi?22:mid?8:4
 const wrap=(a,t)=>{
  const f=-sin(a),nose=max(0,f)**16,b=sin(t*PI),u=cos(a)
  const fold=b*(sin(t*23+3.5*u+.72*cos(4*a))+sin(t*38-3*u)*.47)
  const r=1+.035*fold
  const h=138-(54+5.4*nose+2.6*f)*t+1.95*b*sin(4*a+t*10)
  const x=(30+17*Math.sqrt(t))*sp(u,.86)*r
  const z=-15+5*t-(39+17*Math.sqrt(t))*sp(f,.86)*r-10*nose*t*t-4.0*max(0,f)**2+8.6*max(0,-f)**1.2
  return [x,h,z,.9+.116*fold+.037*sin(9*a+t*8)]
 }
 const rows=Array.from({length:K+1},(_,i)=>[i,0,0,1,1])
 g.loft(rows,N,1,(a,k)=>[1,0,wrap(a,k/K)[3]],(_,a,k)=>{
  const [x,h,z]=wrap(a,k/K)
  return [x,932-h,z]
 })
 if(hi){
  solid(0x635f4d)
  pipe(arc(a=>wrap(a,1)),1.1,5)
  for(const s of [-1,1])pipe(Array.from({length:K+1},(_,j)=>wrap(-PI/2+s*(.38+.34*j/K),j/K)),.58,4)
 }
 // A canvas-covered helmet with a rolled edge and a dark retaining band.
 const dome=[[1,0,-3,6,7],[3,0,-3,22,26],[10,0,-3,39,45],[23,0,-3,49,56],
   [36,0,-3,54,62],[47,0,-3,56,65],[56,0,-3,58,68],[60,0,-3,59,69]]
 const rim=(a,w,d,h,lift=1)=>[w*cos(a),h+lift*(8.8*sin(a)+2.4),-3+d*sin(a)]
 const crease=a=>.012*sin(10*a)+.007*sin(23*a)
 // Cut the cover from the same ripstop as the sleeves. The bottom
 // band still follows the original head silhouette across detail levels.
 if(mid)g.use('cloth',0xc9c4ae,textile)
 else cloth(1.1)
 shell(dome,N,1,(a,k)=>[1+crease(a)*min(1,k*.4),-(8.8*sin(a)+2.4)*max(0,1-k*.23),1+.043*sin(a*9)+.037*cos(a*6-k*.86)])
 solid(0x292a22)
 pipe(arc(a=>rim(a,59,69,60)),1.76)
 if(mid){
  // Keep the elastic outside the fabric peaks. Bury the rolled ends in
  // the cover instead of closing a cylinder across the wearer's head.
  cloth(.615)
  const band=hi?[[51,55.7,65,.63],[50.1,58.67,68.82,.63],[49.3,58.93,69.07,.60],
   [48.6,58.81,68.91,.58],[40.4,57.11,66.59,.41],[39.7,57.15,66.61,.395],
   [39,56.81,66.27,.383],[38.5,53.85,62,.37]]
   :[[50,58.84,69.17,.61],[39,57.02,66.94,.38]]
  g.loft(band.map(([h,w,d])=>[932-h,0,-3,w-1.28,d-1.28]),N,1,
   (a,k)=>[1+crease(a)*.41,-(8.8*sin(a)+2.4)*band[k][3],hi?[.67,.77,1.17,.89,.94,1.16,.77,.65][k]:1],null,false)
 }
 if(hi)for(const s of [-1,1]){
  // Low profile web loops on the cloth cover. Keep the brow clear.
  // Lay the small web loops across the band with a rolled edge.
  g.setPivot(s*27,932-42,-61.45,.14,-s*.45,-s*.02)
  solid(0x393934)
  g.box(0,0,0,8.2,17,4.3,1.35)
  cloth(.94)
  g.box(0,.2,-1.7,6.85,15.85,2.7,.94)
  solid(0x444234)
  for(const y of [-4.35,4.5])g.box(0,y,-3.03,6.76,1.42,.78)
  g.restore()
  solid(0x34352d)
  g.box(s*54,932-43,-11,6,15,10,1,[.13,0,-s*.14])
  solid(0x817961)
  g.pin([s*54,932-43,-11],[s*58,932-43,-11],2.75,8)
  solid(0x756e55)
  const edge=dome.slice(1,-2).map(([y,,z,w,d],i)=>[s*w*.55,y-.3,z+(d+1)*.841])
  pipe([...edge.slice().reverse(),[s*4.2,.78,0],...edge.map(([x,h,z],i)=>[x,h-i*.54,-6-z+1])],.79,5)
  solid(0x38372d)
  pipe([[s*24,26,47],[s*25,36,53],[s*25,53,57],[s*24,62,60]],3.4)
 }
 if(!mid)return
 for(const s of [-1,1]){
  solid(0x514b39)
  pipe([[s*48,55,-28],[s*46,83,-32],[s*41,106,-38],[s*30,126,-47],[s*16,136,-54],[0,140,-53]],4)
  solid(0x2f2a21)
  g.box(43*s,932-104,-38,6,12,11,hi?1.7:0,[.14,0,-s*.36])
  // Compact hearing protection tucked under the helmet edge.
  g.setPivot(50*s,932-78,1,.08,-.03*s,-.1*s)
  g.pod(0,0,0,12,23,18,hi?14:7,hi?8:4,.69)
  solid(0x5c5b49)
  g.pod(8*s,0,0,9,20,15,hi?14:7,hi?7:4,.71)
  if(hi){
   solid(0x2c2d28)
   g.panel(0,16*s,4.25,[[-12,-4],[-8,-10],[3,-10],[8,-6],[8,7],[4,10],[-7,9],[-12,4]],1.01)
   solid(0x696754)
   g.panel(0,17.95*s,1.6,[[-10,-4],[-7,-8],[3,-8],[6,-5],[6,6],[3,8],[-7,7],[-10,4]],.49)
   solid(0x37372f)
   for(let i=-1;i<=1;i++)g.box(s*18.76,-2+i*2.82,0,.8,1.52,10,.0)
   g.pin([13*s,10,1],[18*s,10,1],4.3,12)
   solid(0x746f5c)
   g.pin([16*s,10,1],[19*s,10,1],3.14,12)
   g.pin([18*s,10,1],[19.5*s,10,1],1.57,8)
   solid(0x4f5047)
   for(const k of [-1,1])g.tube([[s*12,-10,k*12],[s*15,7,k*12],[s*12,22,k*7],[s*3,32,k*5]],1.5,5)
  }
  g.restore()
 }
 solid(0x282923)
 pipe([[-60,88,-7],[-60,97,-30],[-54,108,-52],[-39,112,-66],[-21,112,-73]],1.7)
 g.pod(-17,932-112,-74,9,4.5,4.4,hi?12:6,hi?6:4,.7)
}

// Local +Y is up, the flap faces -Z. Side and waist pouches are
// rotated as complete assemblies, including the backing and the keeper.
// A continuous crown and folded bottom replace the flat box/light tab.
function webPouch(g,position,rotation,width,height,depth,variant){
 const hi=g.l===2,n=hi?12:8,a=width*.5,b=height*.5,c=depth*.5
 const [x,h,z]=position
 const canvas=(v=1)=>g.use('weave',[v,v*.968,v*.856],textile)
 const elastic=col=>g.use('rubber',col,grip)
 g.setPivot(x,932-h,z,...rotation)
 // Bottom corners are tucked. The print follows the two bellows.
 g.use('cloth',variant?0xc9c5b7:0xe2dccb,textile)
 const bag=[[-1,.74,.57],[-.91,.94,.89],[-.65,1,.97],[-.44,.974,.956],[.36,1,1],[.72,.96,.948],[.88,.86,.74]]
 g.loft((hi?bag:[bag[0],bag[2],bag[5]]).map(([y,w,d])=>[y*b,0,.065*c,w*a,c*d]),
  n,.43,hi?(t,k)=>[1,.74*sin(t*2.4+k*.7),.933+.084*cos(3*t-k*.63)]:null)
 // Bent webbing lying over the crown. Tuck its corners into the body.
 canvas(variant?1.16:1.057)
 if(!hi){
  // Follow one continuous piece of webbing over the crown and tuck it
  // under the front lip. The body already fills the inside of the flap.
  const points=[],seed=[],tri=[],light=[]
  let length=0,prev
  for(const [h,d,w,tuck] of [[-.038,.77,.73,.31],[.026,1.145,.86,.52],
   [.54,1.164,.95,.58],[.914,.763,.91,.41],[1,-.144,.815,.17],[.646,-.64,.776,0]]){
   if(prev)length+=Math.hypot(h*b-prev[0],d*c-prev[1])
   prev=[h*b,d*c]
   const first=points.length
   for(const t of [-1,-.71,0,.71,1]){
    const x=t*a*w,y=h*b-abs(t)**3*.074*b,z=-c*(d-tuck*t**6)
    const j=points.length
    if(first&&j>first)tri.push([j-6,j-1,j-5],[j-5,j-1,j])
    points.push([x,y,z])
    light.push(1.047-.16*t**4)
    seed.push([x*size*2,length*size*2])
   }
  }
  const uv=relaxPanel(points,tri,seed)
  g.project={chart:()=>((i,j)=>uv[j])}
  g.poly(points,tri,null,light)
  g.restore()
  return
 }
 const face=[[-.013,-.99,.69,.139],[.085,-.957,.944,.208],[.59,-.79,1,.342],[.851,-.34,.982,.704],[1,-.028,.82,.682]]
 g.loft(face.map(([y,z,w,d])=>[y*b,0,z*c,w*a,d*c]),
  10,.42,(t,k)=>[1,-1.41*(max(0,-sin(t))**4)/(k+1),1+.076*cos(2*t+.45*k)])
 {
  elastic(0x4b4b3c)
  g.box(0,-b*.089,-c*1.037,10.6,b*.91,3.2)
  // A single low shoulder on each clasp gives a line of reflected
  // light while the cut corner separates it from the strap below.
  elastic(0x282b27)
  g.panel(2,-c*1.142,3.5,[[-5,-7],[5,-7],[5,3],[3.5,5],[-3.5,5],[-5,3]],.85)
  elastic(0x88816b)
  g.box(0,-2,-c*1.142-1.91,5.8,5,1.72)
  canvas(1.57)
  g.tube([[-a*.775,b*.06,-1.09*c],[-a*.43,.055*b,-c*1.163],[0,-.01*b,-c*1.214],
   [a*.47,b*.055,-c*1.163],[a*.775,b*.065,-1.09*c]],.88,4)
 }
 g.restore()
}

export function buildTrooper(l){
 const g=new Sculpt('recon'+l,l),hi=l===2,mid=l>0,N=hi?24:mid?12:7;
 const ring=(rows,n=N,k=1,fn)=>g.loft(rows.slice().reverse().map(([py,x,z,w,d,e])=>[932-py,x,z,w,d,e]),n,k,fn);
 const box=(x,y,z,w,h,d,r=0,rot)=>g.box(x,932-y,z,w,h,d,hi?r:0,rot);
 const pipe=(a,r,n=hi?8:5)=>g.tube(a.map(([x,y,z])=>[x,932-y,z]),r,n)
 const solid=(c)=>g.use('rubber',c,grip)
 const cloth=(c)=>g.use('cloth',c,textile)
 const fold=(a,j,row)=>[1+.039*sin(a*3+j*2)+.041*sin(a*2-j*3.49),3.2*cos(a*2+row[0]*.17),.97+.07*cos(a*3+j*1.9)]
 g.joint('chest')
 wearer(g)
 ring([[144,0,-6,40,42],[158,0,-5,89,55],[180,0,-3,114,63],[211,0,-1,119,69],[252,0,0,104,77],[317,0,3,95,71],[354,0,5,88,63],[389,0,2,92,62],[423,0,2,84,56]],N,.81,mid?fold:null)
 wearer(g,'vest')
 ring([[185,0,-72,52,9],[199,0,-74,65,16],[238,0,-72,74,20],[348,0,-66,79,20],[374,0,-65,65,19],[399,0,-68,46,13],[402,0,-68,30,10]],N,.47)
 if(mid)g.joint('pack');wearer(g,'back')
 ring([[172,0,77,37,23],[182,0,88,56,29],[198,0,94,62,34],[231,0,99,66,39],[278,0,104,67,40],[319,0,99,67,42],[355,0,94,65,41],[372,0,92,53,32],[380,0,93,38,23]],N,.6,mid?(a,j)=>[1+.024*sin(a*3+j),sin(j+.7*a)*2,1]:null)
 if(mid){
  ring([[213,0,125,39,10],[223,0,135,45,15],[258,0,136,46,16],[324,0,134,43,13],[352,0,130,39,11],[365,0,125,35,9]],N,.38)
  solid(trim);pipe([[-32,181,88],[-28,160,82],[-19,151,81],[16,151,81],[28,162,82],[31,180,86]],4)
  for(let s of [-1,1]){
   wearer(g,'back')
   box(55*s,274,115,23,157,39,8)
   solid(web)
   pipe([[s*45,349,137],[s*55,320,142],[s*56,221,133],[s*48,201,127],[s*34,190,122]],2)
   for(const y of [245,305]){
    pipe([[s*62,y,87],[s*69,y,124],[s*56,y,141],[s*42,y,144]],3.1)
    solid(ink);box(s*57,y,141,11,14,7,2);solid(trim);box(s*57,y,145,7,11,2)
   }
   g.joint('chest');harness(g,s);g.joint('pack')
  }
  if(hi){
   for(let i=0;i<6;i++){
    wearer(g,'back',1,1.03)
    box(0,252+16*i,150-i*.83,79,9,5,1.2)
    solid(web)
    for(const x of [-20,0,20])box(x,252+16*i,153-i*.83,1.4,10,2)
   }
   solid(trim)
   pipe([[-43,301,145],[-44,243,148],[-35,224,148],[-21,219,146],[18,219,146],[36,225,146],[43,245,147],[43,305,145]],1.72,5)
   solid(soot)
   pipe([[-34,224,148],[-35,240,154],[-32,247,154],[-29,242,154],[-31,222,148]],1.2,5)
  }
  for(const s of [-1,1]){
   g.joint('strap'+s)
   g.use('weave',[1.09,1.02,.88],textile)
   const loop=hi?11:5
   const strip=(x,d,thick)=>{
    let rows=Array.from({length:loop},(_,i)=>{
     const k=i/(loop-1)
     return [932-414+98*k,s*(x+7*sin(2.95*k)),d+4*sin(k*6.4)+7*k,thick,2,.27]
    })
    g.loft(rows,hi?8:6,.35)
   }
   strip(58,132,7)
   if(hi){solid(0x393a32);box(61*s,395,129,19,13,8,2);solid(0x89806b);box(61*s,395,134,10,5,2)}
  }
  g.joint('chest')
  for(let s=-1;s<=1;s++){
   webPouch(g,[38*s,313,-95+3*abs(s)],[.026,-s*.096,.016*s],36,77,42,!s)
  }
  solid(ink);box(-59,230,-97,29,50,15,5);pipe([[-63,222,-91],[-74,158,-75],[-86,115,-67]],1.6)
  solid(trim);box(-59,233,-107,23,30,6,1.2)
  solid(web);pipe([[47,162,-53],[49,186,-72],[53,213,-90],[61,259,-87],[74,286,-66],[83,308,-53]],5)
  if(hi){
   solid(ink)
   for(let j=0;j<6;j++)box(-59,221+j*3,-110,17,1.6,1.5)
   pipe([[-52,201,-99],[-52,209,-99]],3.6)
   solid(0x8a8266);box(-59,245,-110,14,3,2)
   // A bound upper seam with bartacks between the webbing channels.
   for(const x of [-37,-12,12,37]){
    solid(0x736a54);box(x,245,-93,13,26,4,1)
    solid(0x413f33);box(x,246,-95,10,12,2)
   }
   solid(web)
   pipe([[-53,202,-87],[-31,194,-93],[26,194,-93],[51,203,-87]],1.4,5)
   for(const y of [237,252]){
    pipe([[-53,y,-88],[-32,y,-93],[26,y,-93],[52,y,-90]],2,5)
    for(const x of [-20,0,20])box(x,y,-94,2,7,1)
   }
   solid(ink)
   pipe([[-60,246,-97],[-82,258,-83],[-90,247,-64],[-66,189,-61],[-44,148,-28]],1.7)
   solid(0x565345);box(0,218,-94,38,27,3,1)
   g.use('unit',0xffffff,plain);for(let j=-1;j<2;j++)box(7*j,218,-96.3,4,14,1,0,[0,0,-.51])
  }
 }
 wearer(g,'main');g.joint('pelvis')
 ring([[373,0,1,85,62],[391,0,4,95,66],[422,0,1,99,67],[458,0,1,102,66],[479,0,-1,101,56],[499,0,-3,74,45],[512,0,-2,45,32]],N,.77)
 if(mid){
  ring([[395,0,2,99,66],[400,0,1,105,69],[421,0,3,106,73],[430,0,1,98,68]],N,.72)
  for(let s of [-1,1]){
   // The upper bag follows the ribs. The lower one stays on the belt
   // through a turn or a crouch. Keep their straps on the same joints.
   g.joint('chest')
   g.use('weave',[.76,.73,.64],textile)
   box(91*s,322,0,17,48,77)
   webPouch(g,[104*s,325,0],[0,-s*PI/2,-s*.029],68,61,34,true)
   g.joint('pelvis')
   webPouch(g,[108*s,411,5],[0,-s*1.67,-s*.118],52,61,35,false)
   if(hi){solid(web);box(44*s,402,70,33,54,33,5);box(101*s,409,-24,24,33,17,3);solid(soot);box(44*s,402,88,8,19,3)}
  }
  solid(soot);box(0,419,-68,30,21,8,3);solid(trim);box(0,418,-74,19,14,3,1)
 }
 headgear(g)
 // Alternate geometry for left and right legs, each with a separate toe and heel pivot.
 for(const s of [-1,1]){
  const x=52*s
  g.joint('thigh'+s);wearer(g,'thigh',s)
  if(!mid)ring([[425,x,0,42,52],[448,x,0,51,62],[501,x,-6,54,60],[561,x,-1,56,56],[601,x,0,49,49],[638,x,-6,39,42],[672,x,0,25,30]],6,.81)
  else{
   const leg=[[424,x,2,44,50],[448,x,1,50,59],[473,x,-5,54,60],[501,x,-6,53,61],[535,x,-5,56,60],[561,x,-1,56,56],[580,x,-1,53,53],[591,x,1,52,53],[603,x,1,50,50],[613,x,-1,45,46],[625,x,-2,43,45],[637,x,-5,42,44],[648,x,-5,40,43],[659,x,-6,41,42],[667,x,-4,42,41],[676,x,-3,39,43],[686,x,1,41,42],[699,x,2,38,43],[712,x,4,39,46],[727,x,5,40,45],[739,x,6,39,44],[756,x,4,37,43],[770,x,2,42,41],[786,x,4,39,38],[794,x,2,33,36],[805,x,0,38,35],[814,x,1,32,30],[830,x,1,28,26],[843,x,1,24,27]]
   garment(g,hi?leg:leg.filter((_,i)=>![2,5,7,10,12,14,16,19,23,26].includes(i)),hi?24:12,.84,fold)
   // Pocket flap on the outside panel, centred on the fabric print.
   const project=g.project
   g.project=p=>project([p[0],p[1],clip(p[2],-34,34)],[s,0,0])
   box(x+47*s,552,2,23,91,76,9,[.06,0,-s*.042])
   box(x+53*s,514,-2,22,25,85,5)
   if(hi){
    solid(web)
    pipe([[x+64*s,524,-39],[x+64*s,527,-16],[x+64*s,530,3],[x+64*s,526,20],[x+64*s,522,34]],1.0,4)
    box(x+64*s,521,0,3,10,13)
   }
  }
  g.joint('shin'+s);wearer(g,'shin',s)
  if(!mid)ring([[626,x,0,34,34],[649,x,0,38,45],[673,x,-1,37,42],[712,x,4,39,46],[739,x,6,39,44],[770,x,2,42,41],[805,x,0,38,35],[843,x,1,24,27]],6,.92)
  else{
   wearer(g,'shin',s,.97)
   g.pod(x,932-659,-39,27,38,14,hi?14:8,hi?8:4,.62)
   if(hi){
    solid(0x4a493d)
    for(const h of [638,681]){
     ring([[h-5,x,-4,46,49],[h+5,x,-4,46,49]],16,.82)
     box(x+s*46,h,-5,5,15,20,1)
     solid(0x696453);box(x+s*49,h,-5,4,7,11);solid(0x4a493d)
    }
    const edge=Array.from({length:21},(_,i)=>{
     const a=TAU*i/20
     return [x+23*sp(cos(a),.64),659+32*sp(sin(a),.64),-50]
    })
    pipe(edge,1.25,4)
    for(const dx of [-16,16])for(const h of [644,672])g.pod(x+dx,932-h,-51,1.8,1.8,1.5,6,3)
   }
  }
  boots(g,s)
 }
 // Each LOD follows the two wrist targets. Equipment is attached at draw time.
 for(const s of [-1,1]){
  const shoulder=[s*101,191,0],elbow=s===1?[147,316,-90]:[-127,324,-88],hand=s===1?[55,249,-164]:[25,240,-279]
  function sleeve(a,b,r0,r1,fore){
   const P=a.map((x,i)=>(b[i]+x)/2),D=b.map((x,i)=>x-a[i]);D[1]*=-1;
   const len=Math.hypot(...D),pitch=atan(D[2],D[1]),roll=atan(-D[0],Math.hypot(D[1],D[2]))
   function atan(a,b){return Math.atan2(a,b)}
   g.setPivot(P[0],932-P[1],P[2],pitch,0,roll)
   cloth(fore?0xddd8cd:0xf1eee1)
   const steps=hi?14:mid?7:3
   g.loft(Array.from({length:steps+1},(_,i)=>{
    const f=i/steps,rad=(r0*(1-f)+r1*f)*(1+.051*sin(i*1.81))*(i===0||i===steps?.81:1)
    return [(f-.5)*(len+22),0,0,rad,rad*1.04]
   }),hi?18:mid?10:6,1,mid?fold:null)
   if(!fore&&mid){
    solid(web);g.box(s*41,-25,0,10,68,58,hi?4:0)
    solid(0x33352f);g.box(s*47,-23,0,4,34,42,hi?1:0);
    g.use('unit',0xffffff,plain)
    for(let j=-1;j<=1;j++)g.box(s*50,-23,j*7,2,22,4,0,[.47,0,0])
   }
   g.restore()
  }
  if(mid)tailored(g,s,shoulder,elbow,hand)
  else{
   g.joint('upper'+s);sleeve(shoulder,elbow,46,39,false)
   g.joint('elbow'+s);sleeve(elbow,hand,39,24,true)
  }
  if(mid)gloves(g,s,hand)
  else{
   g.use('rubber',0x312f28,grip)
   g.pod(hand[0],932-hand[1],hand[2],21,25,31,6,4,.83)
  }
 }
 return finish(g)
}

// A joint-compatible silhouette for small projected footprints.
export function horizon(){
 const g=new Sculpt('patrol',0);
 const section=(rows,k=6)=>g.loft(rows.reverse().map(([h,x,z,w,d])=>[932-h,x,z,w,d]),k,.78);
 wearer(g,'main');g.joint('chest')
 section([[144,0,0,52,59],[183,0,-8,125,76],[304,0,-8,109,81],[416,0,0,92,64]])
 wearer(g,'back');g.box(0,654,102,119,187,68)
 g.joint('head');wearer(g,'head')
 section([[8,0,-6,32,39],[46,0,-7,54,62],[88,0,-4,49,58],[159,0,-12,39,44]])
 g.joint('pelvis');wearer(g,'main')
 section([[379,0,0,92,59],[442,0,0,105,66],[510,0,-4,80,54]])
 for(const s of [-1,1]){
  const x=52*s;
  g.joint('thigh'+s);wearer(g,'thigh',s);section([[430,x,0,49,55],[535,x,0,55,59],[666,x,-6,40,42]],5)
  g.joint('shin'+s);wearer(g,'shin',s);section([[626,x,0,40,41],[742,x,1,43,42],[846,x,0,30,32]],5)
  g.joint('foot'+s);wearer(g,'boot',s);section([[813,x,0,26,32],[885,x,-22,32,58],[930,x,-30,37,74]],5)
  g.use('cloth',0xd6d3ca,textile)
  const shoulder=[s*101,741,0],elbow=s>0?[147,616,-90]:[-127,608,-88]
  const hand=s>0?[55,683,-164]:[25,692,-279]
  g.joint('upper'+s);g.pin(shoulder,elbow,44,6)
  g.joint('elbow'+s);g.pin(elbow,hand,35,6)
 }
 return finish(g)
}
