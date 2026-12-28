// Original external cosmetic meshes for the Carrick hand rig. All geometry
// is in the artist's arbitrary local space. No cutaways or internal parts.
import {readFileSync} from 'node:fs'
import {Sculpt,TAU,cos,sin,reliefChart} from './mesh.mjs'
const metal=0x3a4249,dark=0x1c252e,black=0x12191f,lip=0x778188,pale=0xabb8be,
 brass=0xcd9b5e,clay=0x9b805d,honey=0xf2ba48,green=0x626744,mid=0x51595c
const keys=['micro','holo','reflex','enclosed','compact','prism','precision','variable','can','pbs','shortCan','brake','comp','flash','grip','pod','wrap','beam','miniBeam','extended','curve','drum','belt','loops','pouch','pull','pad','chargerCase','strip','enbloc','cartridge','link','case','vmx','vertical','tape','greenBeam','ranger','cheek']
export function accessories(){
 // Only the offline bake uses build123d. Ship the existing two mesh levels.
 const profiles=JSON.parse(readFileSync(process.env.FPS_VMX||'../../.ci/vmx.json','utf8'))
 const prism=JSON.parse(readFileSync(process.env.FPS_PRISM||'../../.ci/prism.json','utf8'))
 return keys.flatMap(key=>[0,1].map(i=>build(key,i+1,profiles[i],prism[i])))
}
function build(key,l,profiles,prism){
 const g=new Sculpt('addon_'+key+'_'+l,l),fine=l===2,N=fine?28:14
 g.relief=key==='vmx'?24:6
 // A radial normal on a flat end produces a false pinwheel reflection.
 g.flatEnds=['holo','reflex','micro','enclosed','compact','prism','precision','variable'].includes(key)
 const surface=reliefChart(1000,g.relief,fine?1:2)
 const sides=[-1,1],use=(c,m='blued')=>g.use(m,c,surface)
 const box=(c,x,y,z,w,h,d,r=1,a=0,m)=>use(c,m).box(x,y,z,w,h,d,r,[a,0,0])
 const wire=(c,path,r,n=N,m)=>use(c,m).tube(path,r,n)
 const disk=(c,x,y,z,r,h,axis=2,n=N,m)=>{
  const a=[x,y,z],b=a.slice();a[axis]-=h/2;b[axis]+=h/2
  wire(c,[a,b],r,n,m)
 }
 const bolt=(x,y,z,r=3)=>{
  disk(black,x,y,z,r+1,2,0,10)
  disk(lip,x+Math.sign(x),y,z,r,2,0,10)
  if(fine)disk(dark,x+Math.sign(x)*2,y,z,r*.6,1,0,6)
 }
 const panel=(c,points,w,x=0,b=1,m)=>use(c,m).panel(0,x,w,points,b)
 // A hollow bevelled housing. Both faces stay open in the gameplay model.
 function window(y,z,rx,ry,wall,depth,power,c){
  const p=[],t=[],light=[],count=fine?44:24,exp=x=>Math.sign(x)*Math.abs(x)**power
  const rows=[[0,0,1],[0,depth-1,1],[1,depth,1.24],[wall-1,depth,1.1],[wall,depth-1,.63],[wall,0,.68],[0,0,.85]]
  for(const [inset,f,bright] of rows)for(let j=0;j<count;j++){
   const a=j*TAU/count
   p.push([(rx-inset)*exp(cos(a)),y+(ry-inset)*exp(sin(a)),z+f-depth/2])
   light.push(bright)
  }
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<count;j++){
   const a=i*count+j,b=i*count+(j+1)%count
   t.push([a,b,a+count],[b,b+count,a+count])
  }
  use(c).poly(p,t,null,light)
 }
 // The opaque magnified sight already has a solid back behind its
 // objective and ocular. Raise the clear surface from that seat and
 // turn the normals continuously so a reflection can travel across it.
 function crystal(y,base,sign,r,colour){
  const span=fine?48:24
  const rings=fine?[0,.23,.45,.64,.8,.9,.96,1]:[0,.55,.86,1]
  const sag=r*.117
  const points=[],normals=[],light=[],faces=[]
  const face=(a,b,c)=>faces.push(sign>0?[a,b,c]:[c,b,a])
  const latitude=(rad,height,energy,slope)=>{
   const start=points.length
   for(let j=0;j<(rad?span:1);j++){
    const a=TAU*j/span
    points.push([rad*cos(a),y+rad*sin(a),base+sign*height])
    light.push(energy)
    normals.push([cos(a)*slope,sin(a)*slope,sign])
    if(!start)continue
    const u=start+j,v=start+(j+1)%span
    if(start===1)face(0,u,v)
    else{face(u-span,u,v);face(u-span,v,v-span)}
   }
  }
  for(const t of rings)latitude(t*r,.46+(1-t*t)*sag,1.09-.35*t*t-.25*t**10,t*2*sag/r)
  use(colour,'coating').poly(points,faces,normals,light)
  // A dark lip separates the glass from the painted shell. Keep the
  // reverse bevel on the forward lens and a narrow cut beside the seal.
  const p=[],f=[],power=[]
  const profile=fine?[[2.3,-.4,.68],[2.3,1.57,.93],[1.86,2.05,1.43],[1.24,2.05,.85],
    [.76,1.75,.44],[.04,1.75,.57],[-.54,1.12,.39],[-.54,0,.35]]:
    [[2.3,-.4,.72],[2.3,1.5,1],[1.5,2,1.18],[-.54,1.27,.51],[-.54,0,.36]]
  for(const [delta,h,level] of profile){
   const start=p.length
   for(let j=0;j<span;j++){
    const a=TAU*j/span,u=start+j,v=start+(j+1)%span
    p.push([(r+delta)*cos(a),y+(r+delta)*sin(a),base+sign*h])
    power.push(level)
    if(start)f.push([u-span,v-span,u],[v-span,v,u])
   }
  }
  use(metal).poly(p,sign>0?f:f.map(t=>t.reverse()),null,power)
 }
 // Folded hood with a continuous radiused crown. The arch starts
 // below the window, with the dark seal visible inside either bevel.
 function canopy(H,Z,mini){
  const rx=mini?13.1:21.3,cy=H+(mini?10.6:16.3),n=fine?9:5
  const half=r=>[[rx+r,mini?10:18],...Array.from({length:n+1},(_,k)=>{
   const a=k*TAU/(4*n)
   return [rx+r*cos(a),cy+r*sin(a)]
  })]
  const arch=r=>{const side=half(r);return [...side,...side.slice().reverse().map(([x,y])=>[-x,y])]}
  const old=g.hero
  g.hero=true
  const panel=[...arch(mini?7.6:13.9),...arch(mini?5.45:10.82).reverse()]
  use(mini?0x464748:0x84745a).panel(2,Z,mini?11.75:34.4,panel,mini?.35:.67)
  g.hero=old
 }
 function apron(y,z,w,h){
  box(0x20262a,0,y,z,w,h,2.3,1)
  if(key==='enclosed'){
   box(0x101518,0,y,z+1.4,w-4,h-3,1.1,.5)
   for(let k=-3;k<=3;k++)box(0x474d50,k*3.3,y,z+2,1.5,h*.48,.72,.31)
   return
  }
  for(const s of sides){
   const pt=s*(w*.5-3.45),size=w>36?2.08:1.62
   disk(black,pt,y,z+1,size+.48,1.4,2,fine?16:10)
   disk(0x5e6262,pt,y,z+1.6,size,.66,2,fine?16:10)
   if(fine)disk(black,pt,y,z+1.86,size*.62,.45,2,6)
  }
  if(key==='micro'){
   for(let k=-1;k<=1;k++)disk(k?black:0x98714c,5*k,y,z+1.44,1.28,.91,2,10)
   return
  }
  box(black,0,y,z+1.19,w*.51,h*.58,.92,.36)
  if(key==='holo'){
   for(let s of sides){
    box(0x4e5457,s*5,y,z+1.76,8,h*.46,.84,.3)
    box(pale,s*5,y,z+2.28,3,.54,.4,0)
   }
   box(pale,5,y,z+2.28,.54,3,.4,0)
   return
  }
  if(fine)for(let k=-2;k<=2;k++){
   const colour=k?0x77776e:0xc0a782
   box(colour,w*k*.068,y,z+1.73,.58,k?h*.18:h*.34,.42,0)
  }
 }
 function plate(length,width=33){
  box(dark,0,1,0,width,11,length,2)
  for(const s of sides){
   box(metal,s*(width/2-1),4,0,6,8,length-4)
   for(const z of [-.31,.31])bolt(s*(width/2+2),3,length*z)
  }
  if(fine)for(let i=-3;i<=3;i++)box(mid,0,7,i*length/8,width+2,3,6,0)
 }
 const stripe=(x,y,z,w,c=brass)=>{if(fine)for(let j=0;j<3;j++)box(c,x,y,z+j*3,1,w,1.5,.2,.29)}
 // Directional knurl and stepped top on the cosmetic dial. The
 // highlights come from the cut flanks instead of individual bars.
 function dial(x,y,z,r,axis){
  const s=axis===0?Math.sign(x):1,n=fine?(r>=12?72:56):20
  const origin=[x,y,z],u=(axis+1)%3,v=(axis+2)%3
  const points=[],faces=[],light=[]
  const ring=(rad,h,tone,cut=0)=>{
   const base=points.length
   for(let k=0;k<n;k++){
    const angle=k*TAU/n,notch=fine&&(k%4===0||k%4===3)
    const radius=rad-(notch?cut:0),p=origin.slice()
    p[axis]+=s*h;p[u]+=radius*cos(angle);p[v]+=radius*sin(angle)
    points.push(p);light.push(tone*(notch&&cut?.72:1))
    const i=base+k,j=base+(k+1)%n
    if(base)faces.push([i-n,j-n,i],[j-n,j,i])
   }
  }
  const root=key==='micro'?-5.3:-8
  const rows=fine?[[r-1.2,root,.64],[r,root+1.6,.87],[r,-2,.69],[r-.83,-1.45,.41],
   [r-.83,-.77,.33],[r+.93,.13,1.3],[r+1.27,.81,1.16,.75],
   [r+1.27,5.88,.94,.75],[r+.42,6.59,1.27],[r-.85,6.92,.96],
   [r-1.46,6.92,1.06],[r-2.17,6.1,.51]]:
   [[r,root,.74],[r,-.75,.65],[r+1,.5,1.03],[r+1,5.7,.84],[r-.3,6.8,1.21],[r-2,6.3,.54]]
  for(const row of rows)ring(...row)
  const end=points.length
  for(let k=0;k<n;k++){
   const j=(k+1)%n
   if(k&&k!==n-1)faces.push([0,j,k],[end-n,end-n+k,end-n+j])
  }
  use(0x404347).poly(points,s<0?faces.map(f=>f.reverse()):faces,null,light)
  const cap=origin.slice();cap[axis]+=s*6.5
  disk(0x282b2d,...cap,r-2.23,.59,axis,fine?32:14)
  if(fine){
   cap[axis]+=s*.35
   const mark=(colour,length,width)=>box(colour,...cap,axis?length:.4,axis?.4:length,width,.06)
   mark(0x666762,1.33*r,1.88);cap[axis]+=s*.22;mark(0x17191a,1.17*r,1.21)
   cap[v]+=r-3.83;mark(pale,1.15,2.4)
  }
 }
 function bezel(h,z,r,length){
  const path=fine?[[r-1,-.57,.52],[r+.6,-.45,1.26],[r+1.1,-.32,.92],
   [r+1.1,.29,.97],[r+.56,.41,1.27],[r-.95,.48,.64]]:
   [[r-1,-.55,.8],[r+1,-.35,.98],[r+1,.27,.94],[r-1,.52,1.28]]
  const n=fine?96:28,p=[],f=[],light=[]
  for(const [radius,t,l] of path){
   const start=p.length
   for(let k=0;k<n;k++){
    const a=k*TAU/n,j=start+k,next=start+(k+1)%n
    const cut=fine&&Math.abs(t)<.36&&k%4<=1
    const rho=radius-(cut?.74:0)
    p.push([rho*cos(a),h+rho*sin(a),z+t*length])
    light.push(cut?l*.68:l)
    if(start)f.push([j-n,next-n,j],[next-n,next,j])
   }
  }
  use(0x3a3e42).poly(p,f,null,light)
 }
 function cap(x,y,z,r,axis){
  const s=axis===0?Math.sign(x):1
  disk(dark,x,y,z,r,11,axis)
  disk(mid,x+(axis?0:s*5),y+(axis?5:0),z,r+1,4,axis)
  disk(black,x+(axis?0:s*7),y+(axis?7:0),z,r-2,1,axis)
  if(fine)for(let j=0;j<16;j++){
   const a=j*TAU/16,X=axis?cos(a)*r:0,Y=axis?0:cos(a)*r
   box(lip,x+X,y+Y,z+sin(a)*r,axis?1:6,axis?6:1,1,0)
  }
 }
 if(key==='vmx'){
  // The two clamps end below the crown of the glass. Keep the faces
  // broad enough for their chamfers to read even on the field model.
  const frame=(c,xy,z,width,r)=>use(c).panel(2,z,width,xy,fine?r:0)
  const oxide=0x504336,ash=0x302d2a,steel=0x968265
  const palette={oxide,ash,black,slate:0x262725}
  const reflect=([x,y,z])=>[-x,y,z]
  for(const [name,points,triangles,normals] of profiles){
   use(palette[name]).poly(points,triangles,normals)
   if(name==='oxide')use(oxide).poly(points.map(reflect),triangles.map(([a,b,c])=>[a,c,b]),normals.map(reflect))
  }
  for(const s of sides){
   const face=xy=>xy.map(([x,y])=>[x*s,y])
   panel(oxide,[[8,-26],[15,-26],[17,-22],[17,-4],[13,21],[8,25]],9,s*24.5,fine?1:0)
   disk(black,s*29,11,-18,4,2,0,fine?16:8)
   disk(ash,s*30,11,-18,3,1,0,fine?14:6)
   if(fine){
    // Recess the glass into a black gasket. Leave one bright cut on
    // the inside of each jaw, away from the sight line.
    frame(black,face([[20,14],[22,14],[38.5,30.5],[38.5,57],[37,57],[37,31]]),-12,.8,.2)
    frame(steel,face([[22,13],[39,30],[39,57],[39.6,56],[39.6,29.6],[23,13]]),-11.85,.5,.1)
    panel(black,[[8,-8],[14,-8],[12,13],[8,18]],1,s*28.9,.4)
    for(let i=0;i<5;i++)box(ash,s*29.4,10.6,-5+i*3,1.1,4,1,0,.25)
    disk(black,s*30.6,11,-18,1.7,.4,0,6)
   }
  }
  frame(black,[[-21,12],[-19,18.2],[19,18.2],[21,12]],-1,43,.85)
  box(ash,0,18.3,13,37,1,4,fine?.4:0)
  // Keep the broad highlights readable even on the compact model.
  box(steel,0,14.2,31.6,35,.55,.8,0)
  for(const s of sides){
   // Cut a faint rim of light around two dark sockets on the rear apron.
   // Keep the centre mark the brightest detail under the pane.
   const x=s*21.2,n=fine?18:12,p=[],t=[],light=[]
   const bevel=fine?[[2.92,31.85,.24],[2.78,32.32,.3],[2.35,32.76,1.12],
    [2.15,32.8,.64],[1.38,32.8,.68],[1.12,32.26,.16]]
    :[[2.92,31.85,.3],[2.24,32.77,.82],[1.27,32.77,.63],[1.12,32.25,.14]]
   for(const [radius,z,lum] of bevel){
    const k=p.length,hex=radius<1.5
    for(let i=0;i<n;i++){
     const a=TAU*i/n
     const r=hex?radius*cos(TAU/12)/cos((i%(n/6))*TAU/n-TAU/12):radius
     p.push([x+cos(a)*r,8.3+sin(a)*r,z]);light.push(lum)
     const a0=k+i,b0=k+(i+1)%n
     if(k)t.push([a0-n,b0-n,a0],[b0-n,b0,a0])
    }
   }
   const end=p.length
   p.push([x,8.3,32.25]);light.push(.12)
   for(let i=0;i<n;i++)t.push([end-n+i,end-n+(i+1)%n,end])
   use(mid).poly(p,t,null,light)
   box(black,s*16.7,8.3,32,.92,5,.7,0)
   if(fine)for(let i=0;i<4;i++)box(black,s*24,15.1,6+i*3,5,1,1,0)
  }
  for(let i=-4;i<=4;i+=fine?1:2)box(i===0?0xb79868:mid,i*2.5,8.2,32.9,.64,i===0?3:i%2?1.1:1.8,.5,0)
  // A pair of open feet keeps the tall SMG mounts from looking solid.
  g.joint('riser')
  for(const s of sides){
   frame(ash,[[8,0],[17,0],[12,-17],[4,-17]].map(([x,y])=>[s*x,y]),0,44,1)
   if(fine)for(const z of [-13,13])bolt(s*13,-11,z,2)
  }
  box(dark,0,-19,0,37,7,53,fine?1.3:0)
 }else if(key==='micro'){
  plate(84)
  box(metal,0,12.8,0,31,14,49,3)
  window(42,0,27,27,5,71,1,dark)
  for(const s of sides)window(42,s*32,28,28,6.2,9,1,mid)
  window(42,37,26,26,3,2,1,0x4e5151)
  apron(10.8,25,28,8)
  dial(0,71,-4,9,1);dial(-29,42,-4,13,0);dial(28,42,-4,9,0)
  for(const s of sides)stripe(s*16,14,3,5,honey)
 }else if(key==='holo'||key==='reflex'){
  const mini=key==='reflex',H=mini?30:47,R=mini?19:32,B=mini?16:27,Z=mini?-13:-16
  plate(mini?47:93,mini?32:49)
  box(metal,0,mini?9:14,0,mini?37:55,mini?11:20,mini?43:87,4)
  window(H,Z,R,B,mini?3:5,mini?10:31,.53,dark)
  window(H,Z+(mini?4:14),R+.6,B+.6,mini?2.3:3,3,.53,mid)
  if(!mini){
   box(black,0,18.15,17,46,13,42,3)
   apron(13.5,43.5,44,12)
   for(const s of sides){
    panel(0x6f6454,[[15,-30],[47,-31],[52,-26],[41,-6],[25,1],[16,-4]],3.4,s*34.1,.8)
    bolt(s*35,25,Z)
    disk(black,s*28,12,20,6,4,0,14);stripe(s*28,14,-24,6)
   }
  }else{
   apron(8.5,22.4,33,8.6)
   box(0x282e33,0,14.4,12,18,1.41,8,.4)
   for(const s of sides){bolt(s*19,11,-7,2);stripe(s*19,10,4,4)}
  }
  canopy(H,Z,mini)
 }else if(key==='enclosed'){
  plate(45,31)
  box(metal,0,11,0,38,14,44,3)
  window(32,0,20,17,3.4,40,.46,dark)
  apron(9,22.4,32,9)
  for(const s of sides){
   window(32,s*19,20.6,17.6,3.5,3.6,.46,mid)
   box(metal,s*19,27,0,4,21,35,2)
   bolt(s*20,11,-9,2)
  }
  for(const z of [-8,7]){
   disk(black,-22,28,z,5,3,0,12);box(lip,-24,28,z,1,1,6,0)
  }
  box(lip,-24,28,7,1,6,1,0)
  box(black,0,49,0,24,2,26,1)
  box(0x395056,0,50,0,19,1,22,0,0,'coating')
  if(fine)for(let i=-2;i<=2;i++)box(mid,i*3.6,50.6,0,.4,.3,21,0)
 }else if(key==='compact'){
  plate(70,35)
  panel(metal,[[-32,7],[-27,22],[15,27],[29,8]],30)
  wire(dark,[-56,-52,-34,-28,-12,24,29,48,51].map(z=>[0,45,z]),[21,23,23,19,19,23,25,25,24])
  for(const [z,r,d] of [[-51,24,8],[-32,23,5],[19,24,5],[36,26,14],[49,25,4]]){
   disk(metal,0,45,z,r,d)
   disk(z===49?0x282d31:mid,0,45,z+d/2,r+.15,1)
  }
  for(const s of sides){
   disk(black,0,45,s>0?51:-56,21,3)
   crystal(45,s>0?52.5:-57.5,s,18,s>0?0x255263:0x683924)
   bolt(s*15,14,-13,2);stripe(s*15,15,2,6)
  }
  dial(0,67,-2,10,1);dial(-23,45,-2,13,0);dial(22,45,-2,8,0)
  bezel(45,36,26,14)
 }else if(key==='prism'||key==='precision'||key==='variable'){
  const short=key==='prism',big=key==='variable',H=short?48:big?52:49
  const A=short?-82:big?-215:-181,B=short?67:big?142:117
  const r=short?24:big?35:29
  if(short){
   // Closed external reliefs only. Keep the lens, aiming axis, housing
   // and animation registration in the same units as the other optics.
   const palette={dark,metal,mid,black}
   for(const [tone,pts,faces,normals] of prism)use(palette[tone]).poly(pts,faces,normals)
   for(const s of sides){
    for(const z of [-26,22])bolt(s*20,4,z,3.7)
    if(fine)stripe(s*16,18,12,6,lip)
   }
  }else plate(178)
  wire(dark,[A,A+4,A+(short?24:52),A+(short?45:90),B-76,B-54,B-5,B].map(z=>[0,H,z]),
   [r-2,r,r,17,17,25,25,23])
  for(const s of sides){
   if(short){
    disk(metal,0,H,s*27,22,22)
   }else{
    box(mid,0,22,s*59,32,35,23,3)
    disk(metal,0,H,s*59,22,23)
    for(const j of sides)bolt(j*17,17,s*59)
   }
  }
  for(const [z,size] of [[A+6,r+1],[A+19,r+1],[B-8,26],[B-34,27],[-4,22]]){
   disk(metal,0,H,z,size,9)
   disk(z===B-34?brass:lip,0,H,z+3,size+.4,1.6)
  }
  dial(0,H+26,0,short?10:16,1)
  for(const s of sides)dial(s*25,H,0,short?9:13,0)
  bezel(H,B-33,27,14)
  disk(black,0,H,B,23,6)
  crystal(H,B+3,1,19,short?0x284a50:big?0x222f4a:0x1d4653)
  crystal(H,A,-1,r-4,big?0x4f3029:short?0x2a4545:0x292b45)
  if(short)wire(0xb7361f,[[0,H+23,-73],[0,H+28,-51],[0,H+22,-12]],2.6,9,'edge')
 }else if(['pbs','can','shortCan','brake','comp','flash'].includes(key)){
  const L={pbs:167,can:185,shortCan:137,brake:89,comp:51,flash:78}[key],r={pbs:22,can:24,shortCan:17,brake:20,comp:17,flash:23}[key]
  const isCan=L>100
  disk(dark,0,0,0,r-2,18);disk(mid,0,0,-9,r,8)
  wire(key==='can'?0x6f6452:metal,[[0,0,-L],[0,0,5]],[r-2,r-1])
  for(const z of [-L+5,-L+14,-28,-17])disk(dark,0,0,z,r,5)
  disk(lip,0,0,-L,r-2,2);disk(black,0,0,-L-1.3,r*.65,1.2)
  if(isCan){
   for(let j=0;j<(key==='pbs'?8:3);j++)disk(key==='pbs'?mid:dark,0,0,-35-j*9,r+1,4)
   for(const s of sides)stripe(r*s,0,-L+27,9,clay)
   if(fine)for(let j=0;j<24;j++){
    const a=j*TAU/24;disk(lip,r*cos(a),r*sin(a),-19,1,14,2,5)
   }
  }else{
   for(const s of sides)for(let j=0;j<(key==='comp'?2:3);j++){
    const z=-L+12+j*(L-18)/3
    box(black,s*(r-1.3),0,z,3.5,r*1.13,L*.14,1.5,key==='brake'?.26:0)
    box(black,0,r-1.3,z,r,2.6,L*.15)
   }
   if(key==='flash')for(let j=0;j<3;j++){
    const a=j*TAU/3
    disk(metal,16*cos(a),16*sin(a),-L+14,7,43,2,8)
   }
  }
 }else if(key==='grip'){
  box(metal,0,-4,0,37,12,125,2)
  panel(dark,[[-5,-62],[-48,-50],[-58,-32],[-57,-18],[-21,44],[-33,47],[-25,65],[-6,59]],34,0,2,'rubber')
  for(const s of sides){
   panel(mid,[[-13,-40],[-40,-34],[-18,9]],4,17*s)
   for(const z of [-42,44])bolt(18*s,-10,z)
  }
  for(let i=0;i<7;i++)box(metal,0,-54+5*i,-21+i*9,37,4,5,1,-.46)
 }else if(key==='pod'){
  box(metal,0,-8,0,44,26,59,4)
  wire(dark,[[-38,-19,0],[38,-19,0]],11)
  for(const s of sides){
   bolt(s*39,-19,0,7)
   g.joint(s>0?'R':'L')
   const P=(y,x=30)=>[s*x,y-19,0]
   wire(metal,[P(0),P(-65),P(-87),P(-153)],[10,11,9,7])
   for(const y of [-12,-53,-75,-103,-140])disk(y===-103?lip:dark,...P(y),11,6,1)
   box(black,...P(-158),27,21,37,7,0,'rubber')
   wire(lip,[P(0,21),P(-65,17)],2,8)
   if(fine)for(let j=0;j<11;j++)disk(dark,...P(-9-j*3.7,20),4,2,1,8)
  }
 }else if(key==='vertical'){
  // A flared foregrip, ribs follow the taper instead of a flat painted band.
  box(metal,0,-6,0,33,17,55,3)
  wire(dark,[-10,-20,-31,-75,-84,-89].map(y=>[0,y,0]),[20,19,15,15,19,17],fine?22:9,'rubber')
  for(const h of (fine?[28,34,40,46,52,58,64,70,76]:[28,54,76]))disk(metal,0,-h,0,16.6,2.4,1,fine?24:9,'rubber')
  if(fine){
   disk(lip,0,-89,0,11,1.4,1)
   for(const s of sides)for(const z of [-16,16])bolt(s*17,-6,z)
  }
 }else if(key==='tape'){
  for(let i=0;i<(fine?9:4);i++){
   const y=34-i*(fine?9:22)
   box(i%3?green:0x75765c,0,y,-y*.31,61,fine?12:26,55,5,-.2,'cloth')
   if(fine)for(const s of sides)box(0x474733,30*s,y-5,-y*.31,1.9,1.8,44,1,-.2,'cloth')
  }
 }else if(key==='wrap'){
  for(const s of sides){
   box(black,27*s,0,0,7,88,54,3,-.31,'rubber')
   for(let j=0;j<7;j++)box(metal,s*31,32-j*10,-10+j*3,3,3,44,1,.1,'rubber')
   bolt(s*31,-34,10)
  }
  for(const y of [-30,0,30])box(black,0,y,-25-y*.34,55,14,14,5,-.31,'rubber')
 }else if(key==='greenBeam'){
  box(dark,11,0,0,21,21,49,2)
  box(0x555e59,0,0,0,35,33,64,6)
  box(metal,0,12,2,39,10,59,3)
  for(const s of sides){
   disk(black,8*s,0,-32,8,12,2,fine?20:9)
   disk(s>0?0x07d6b4:0x0c4f4d,8*s,0,-38.5,4,2,2,12,'edge')
   if(fine){bolt(-19,0,19*s,3);disk(black,8*s,18,8,6,5,1)}
  }
  box(0x919483,-18,0,1,1,12,17,0)
  g.joint('lit');disk(0x59ffd3,0,1,33,3.8,2,2,10,'edge')
 }else if(key==='beam'||key==='miniBeam'){
  const small=key==='miniBeam',c=small?metal:clay,L=small?54:94,R=small?13:19
  box(dark,small?0:16,small?14:0,0,small?24:17,small?14:23,L*.77,3)
  box(c,0,0,0,R*2,small?28:35,L,6)
  for(const s of sides){
   disk(dark,s*R*.48,1,-L*.5,small?6:9,21)
   disk(s<0?0x38ee96:0x236486,s*R*.48,1,-L*.5-11,small?4:6,2,2,16,'edge')
   bolt(-R,0,s*L*.33,2)
  }
  box(black,-R,0,0,3,16,26)
  box(honey,-R-2,3,0,1,7,21,0)
  if(fine)for(let i=0;i<3;i++)box(pale,-R-2,-3-i*2,0,1,1,20-i*3,0)
  if(!small){cap(0,20,9,10,1);disk(dark,0,18,-18,8,3,1)}
  g.joint('lit');disk(small?0xff503e:0x73ff54,0,0,L*.5,3.1,2,2,12,'edge')
 }else if(key==='extended'||key==='curve'){
  const bend=key==='curve'
  box(dark,0,-25,0,43,64,62,4,0,'rubber')
  for(let j=0;j<3;j++)for(const s of sides)box(mid,22*s,-24,-19+j*19,2,44,5)
  box(metal,0,-55,0,48,13,68,3)
  box(black,0,-61,0,48,5,67,2)
  if(bend)for(let j=0;j<3;j++)box(mid,0,-j*5,0,46,2,65)
  for(const s of sides)stripe(s*24,-54,-6,7,brass)
 }else if(key==='drum'){
  box(metal,0,82,0,42,53,50,3)
  disk(0x505443,0,0,0,89,104,0,fine?48:24)
  for(const s of sides){
   for(const [x,r,c] of [[49,91,dark],[54,85,mid],[56,78,0x393e37],[58,58,metal],[61,16,dark]])disk(c,s*x,0,0,r,5,0,fine?48:24)
   for(let j=0;j<10;j++){
    const a=j*TAU/10
    wire(mid,[[60*s,24*cos(a),24*sin(a)],[59*s,72*cos(a),72*sin(a)]],3,8)
   }
   bolt(64*s,0,0,8)
  }
 }else if(key==='belt'){
  box(green,0,0,0,129,178,125,8,0,'shellac')
  for(const z of [-47,48])box(metal,0,0,z,134,181,13,4)
  for(const s of sides){
   for(let j=0;j<5;j++)box(0x828066,64*s,-57+26*j,0,6,10,75,2)
   box(dark,65*s,49,0,9,38,54,3);box(clay,70*s,48,0,4,16,28)
  }
 }else if(key==='loops'||key==='pouch'){
  box(0x584132,0,0,0,58,83,131,6,0,'shellac')
  for(const s of sides){
   box(0x826142,s*29,0,0,6,75,132,2,0,'shellac')
   if(key==='loops'){
    for(let i=0;i<6;i++){
     const z=-50+i*20
     wire(brass,[[38*s,-32,z],[38*s,16,z],[38*s,24,z],[38*s,38,z]],[7,7,4,1],12,'edge')
     box(0x73563e,s*39,-3,z,19,38,18,6,0,'shellac')
     disk(honey,s*38,-33,z,8,3,1,12,'edge')
    }
   }else{
    box(green,40*s,-3,0,23,65,108,5,0,'shellac')
    box(0x838464,48*s,17,0,15,35,111,4,0,'shellac')
    for(const z of [-31,31]){box(0x4a493b,56*s,1,z,4,33,18);bolt(s*59,-9,z,4)}
   }
  }
 }else if(key==='chargerCase'){
  box(0x55321e,0,0,0,16,53,51,4,0,'shellac')
  box(0x895432,-6,11,0,12,28,54,4,0,'shellac')
  box(0x906040,-11,-4,1,5,28,12,2,0,'shellac')
  disk(brass,-14,-10,1,3.6,1,0,12,'edge')
  if(fine)for(const s of sides)for(let j=-4;j<5;j++)box(clay,-12,j*2.6+11,23*s,1,1.35,1,.12)
 }else if(key==='case'){
  wire(0xb48746,[[0,0,-20],[0,0,-15],[0,0,-12],[0,0,16]],[4.55,4.55,5.6,5.9],10,'edge')
  disk(0x24190d,0,0,-20.25,3.78,.65,2,10)
  disk(0x6c4825,0,0,17,4.67,2.6,2,10,'edge')
  disk(0xd0a16a,0,0,19,6,2,2,10,'edge')
  disk(0x7a562e,0,0,20,2.35,1,2,8)
 }else if(key==='cartridge'||key==='link'){
  wire(0xd7904b,[[0,0,-37],[0,0,-32],[0,0,-21],[0,0,-14]],[.6,2.7,4,4],12,'edge')
  wire(0xe8b567,[[0,0,-19],[0,0,-13],[0,0,-10],[0,0,24]],[4.4,4.4,5.9,6.2],12,'edge')
  disk(0x935928,0,0,25,5,3,2,12,'edge');disk(brass,0,0,27.2,6.4,2,2,12,'edge')
  disk(0x9c633c,0,0,28.5,2.5,.8,2,10,'edge')
  if(key==='link'){
   disk(metal,0,0,7,7.1,15,2,10);box(lip,7,0,7,7,4,13,1)
   for(const z of [-2,16])disk(mid,0,0,z,7.25,2,2,10)
  }
 }else if(key==='strip'){
  box(mid,0,0,30,13,69,3,1)
  for(const s of sides)box(lip,6*s,0,28,2.5,69,6,1)
  for(let j=-2;j<=2;j++)disk(dark,0,13*j,32,2.55,1,2,9)
 }else if(key==='enbloc'){
  box(0x566065,0,0,30,29,55,3,1)
  for(const s of sides){
   box(metal,14*s,0,15,3,55,32,1)
   for(const z of [5,24])box(mid,16*s,0,z,2,50,3,1)
   box(lip,14*s,0,29,4,55,4,1)
   for(const y of [-23,23])box(mid,11*s,y,13,5,3,27,1)
  }
 }else if(key==='pull'){
  box(metal,0,0,0,44,22,59,3)
  wire(dark,[[0,0,-20],[0,-19,-24],[0,-31,-15],[0,-32,15],[0,-19,24],[0,0,20]],6,10,'rubber')
 }else if(key==='ranger'){
  box(black,0,0,0,44,14,78,3,0,'rubber')
  box(mid,0,-5,0,47,5,80,2)
  for(const s of sides){
   wire(0x525349,[[13*s,-5,-30],[12*s,-28,-16],[10*s,-30,16],[11*s,-5,30]],5,8,'rubber')
   if(fine)bolt(s*23,-3,16,2)
  }
  box(0x666b59,0,-30,0,26,6,33,2,0,'rubber')
 }else if(key==='cheek'){
  box(0x333b39,0,0,0,53,26,114,9,0,'rubber')
  box(0x4a514a,0,8,0,49,17,112,8,0,'rubber')
  for(const s of sides){
   box(metal,s*24,-13,0,8,34,102,3)
   for(const z of [-34,34]){
    if(fine)bolt(s*28,-23,z,3)
    box(0x717662,24*s,-4,z,9,11,9,1)
   }
   if(fine)for(let j=-10;j<=10;j++)box(0x777969,s*25,6,j*4.4,1,1.2,2.4,.35)
  }
 }else if(key==='pad'){
  box(black,0,0,0,62,122,29,9,0,'rubber')
  box(mid,0,0,-10,63,117,5,2)
  box(dark,0,0,12,60,118,14,6,0,'rubber')
  for(let i=0;i<9;i++)box(metal,0,-47+i*12,18,53,5,4,1,0,'rubber')
  for(const s of sides)for(const y of [-39,38])bolt(s*31,y,0,3)
 }
 for(const p of g.parts.values()){
  for(let j=0;j<p.v.length;j+=11)for(let i=0;i<3;i++)p.v[j+i]*=.001
  for(let j=0;j<p.pieces.length;j+=8)for(let i=0;i<4;i++)p.pieces[j+i]*=.001
 }
 g.radius=.029
 return g
}
