// Original external cosmetic meshes for the Carrick hand rig. All geometry
// is in the artist's arbitrary local space. No cutaways or internal parts.
import {readFileSync} from 'node:fs'
import {shellTrim,wrappedGrip,shoulderPad,magazineCover} from './trim.mjs'
import {Sculpt,TAU,cos,sin,reliefChart} from './mesh.mjs'
const metal=0x3a4249,dark=0x1c252e,black=0x12191f,lip=0x778188,pale=0xabb8be,
 brass=0xcd9b5e,clay=0x9b805d,honey=0xf2ba48,green=0x626744,mid=0x51595c
// Storage order only. Neighbouring mounts and optics share vertex,
// index and finish patterns in the lossless starter archive.
const keys=[
 'extended','curve','drum','belt','loops','pouch','pull','pad','cheek','ranger',
 'chargerCase','strip','enbloc','cartridge','link','case',
 'grip','pod','vertical','wrap','tape','beam','miniBeam','greenBeam',
 'micro','holo','vmx','reflex','enclosed','compact','prism','precision','variable',
 'can','pbs','shortCan','brake','comp','flash'
]
export function accessories(){
 // Only the offline bake uses build123d. Ship the existing two mesh levels.
 const profiles=JSON.parse(readFileSync(process.env.FPS_VMX||'../../.ci/vmx.json','utf8'))
 const prism=JSON.parse(readFileSync(process.env.FPS_PRISM||'../../.ci/prism.json','utf8'))
 return keys.flatMap(key=>[0,1].map(i=>build(key,i+1,profiles[i],prism[i])))
}
function build(key,l,profiles,prism){
 const g=new Sculpt('addon_'+key+'_'+l,l),fine=l===2,N=fine?28:14
 const density=key==='vmx'?24:6
 // Dark hide is already coloured in the atlas. Keep the grain much
 // smaller than the stitches, even after the field model is upgraded.
 g.reliefByMaterial={soft:32,weave:14,blued:density,edge:density,coating:density,rubber:density,shellac:density}
 // A radial normal on a flat end produces a false pinwheel reflection.
 g.flatEnds=['pull','cheek','ranger','case','link','cartridge','strip','enbloc','belt','chargerCase','loops','pouch','drum','beam','greenBeam','miniBeam','pad','grip','pod','vertical','wrap','holo','reflex','micro','enclosed','compact','prism','precision','variable'].includes(key)
 const surfaces=Object.fromEntries(Object.entries(g.reliefByMaterial).map(([m,n])=>[m,reliefChart(1000,n,fine?1:2)]))
 const sides=[-1,1],use=(c,m='blued')=>g.use(m,c,surfaces[m])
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
  shellTrim(key,fine,use)
 }else if(key==='grip'){
  box(0x42454a,0,-4,0,37,12,125,2)
  panel(0x292d2f,[[-6,-61],[-16,-62],[-48,-50],[-57,-38],[-57,-19],[-53,-14],
   [-23,40],[-30,45],[-33,53],[-22,64],[-8,60]],34,0,2.47,'rubber')
  for(const s of sides){
   const v=[[-11,-45],[-19,-46],[-44,-37],[-45,-28],[-20,17],[-14,21],[-11,15]]
   panel(0x515457,v,2.55,16.86*s,.81)
   panel(0x191f23,[[-15,-41],[-39,-34],[-39,-29],[-16,11]],1.41,18.28*s,.53,'rubber')
   for(const z of [-48,44])bolt(18*s,-10,z)
   if(fine){
    for(let i=0;i<4;i++)box(0x444749,19.12*s,-20-i*3,-32+i*3.87,1.31,6,1.77,.37,-.49,'rubber')
    box(0x656762,17.4*s,-4,-6,2.5,1.8,48,.6)
   }
  }
  for(let i=0;i<7;i++)box(0x373b3c,0,-54+4.75*i,-18+i*8.5,35,4.35,4.43,1.52,-.52,'rubber')
 }else if(key==='pod'){
  box(metal,0,-8,0,44,26,59,4)
  wire(0x393d3d,[[-38,-19,0],[38,-19,0]],11)
  for(const s of sides){
   bolt(s*39,-19,0,7)
   g.joint(s>0?'R':'L')
   const P=(y,x=30)=>[s*x,y-19,0]
   wire(metal,[P(0),P(-65),P(-87),P(-153)],[10,11,9,7])
   for(const y of [-12,-53,-75,-103,-140])disk(y===-103?lip:dark,...P(y),11,6,1)
   box(0x262929,...P(-158),27,21,37,7,0,'rubber')
   for(let t=-2;t<=2;t++)box(0x343939,s*30,-187,t*6,23,4.12,3.24,.97,0,'rubber')
   wire(lip,[P(0,21),P(-65,17)],2,8)
   if(fine){
    const coil=Array.from({length:89},(_,i)=>[s*(20.6-3.2*i/88+3*cos(i*TAU/8)),-28-i*.46,3*sin(i*TAU/8)])
    wire(0x787b7a,coil,.89,7)
   }
  }
 }else if(key==='vertical'){
  box(0x494c4c,0,-6,0,35,17,55,3)
  const shape=[[9,19],[16,20.5],[21,18],[26,15.64]]
  for(let i=0;i<8;i++){
   const y=28+6.2*i,r=14.4+.052*(i-3)**2
   shape.push([y,r],[y+1.5,r+1.49],[y+3.9,r+1.46])
   if(fine)shape.push([y+4.84,r+.15])
  }
  shape.push([77,16],[80,17],[82.5,19.24],[87.79,19.4],[89,17])
  // Keep the grooves on a continuous surface. Each shoulder tilts
  // the normal away from the axis-facing valley, like moulded rubber.
  const turns=fine?32:12,points=[],normals=[],tones=[]
  for(let k=shape.length-1;k>=0;k--){
   const [y,r]=shape[k],a=shape[Math.max(0,k-1)],b=shape[Math.min(shape.length-1,k+1)]
   const slope=(b[1]-a[1])/(b[0]-a[0])
   const groove=y>=28&&y<77
   const t=(k-4)%(fine?4:3)
   for(let j=0;j<turns;j++){
    const angle=TAU*j/turns,x=cos(angle),z=sin(angle)
    points.push([r*x,-y,r*z])
    normals.push([x,slope,z])
    tones.push(groove?[.58,.97,1.04,.66][t]:y>80?.76:.89)
   }
  }
  use(0x353a3a,'rubber').shell(points,turns,normals,tones)
  disk(0x171b1c,0,-89,0,13.5,1.3,1)
  if(fine){
   disk(0x494c4b,0,-89.6,0,11.6,1.4,1)
   box(black,0,-90.32,0,14,.74,2.4,.28)
   for(const s of sides)for(const z of [-16,16])bolt(s*17,-6,z)
  }
 }else if(key==='tape'){
  wrappedGrip(fine,use)
 }else if(key==='wrap'){
  for(const s of sides){
   panel(0x282c2b,[[46,-41],[50,-24],[35,16],[-33,39],[-44,35],[-51,-15],[-13,-26]],
    7.9,27*s,2.46,'rubber')
   panel(0x444646,[[39,-32],[33,9],[-30,31],[-38,-9]],1.62,31.05*s,.63,'rubber')
   for(let j=0;j<9;j++){
    const y=31-j*7.36
    box(black,32*s,y,-y*.31,1.64,2.21,32.73,.73,.112,'rubber')
   }
   bolt(s*30,-40,8)
  }
  for(const y of [-30,0,30])box(black,0,y,-25-y*.34,55,14,14,5,-.31,'rubber')
 }else if(['beam','greenBeam','miniBeam'].includes(key)){
  const mini=key==='miniBeam',twin=key==='greenBeam'
  const [L,R,H,c]=mini?[54,13,14,0x45494b]:twin?[64,17.5,16.5,0x545b52]:[94,19,17.5,0xa28c6d]
  box(dark,mini?0:twin?11:16,mini?14:0,0,mini?24:twin?21:17,mini?14:23,L*.77,3)
  box(c,0,0,0,2*R,2*H,L,5.74)
  if(twin)box(0x393d3b,0,12,2,39,10,59,3)
  const bottom=mini?-9.2:twin?-12.4:-13
  box(0x303433,0,bottom,0,R*2+.74,5.17,L+.54,2.31)
  const span=mini?5.82:twin?7.33:8.94
  for(const s of sides){
   const x=s*(span+.59),z=-L/2-(twin?6:10)
   disk(0x35393a,x,1,z+6,span,15,2,fine?28:10)
   disk(0x162020,x,1,z-1.54,span*.66,1.56,2,fine?28:10)
   // Two distinct glass tints. The runtime status light stays separate.
   const glass=s<0?(twin?0x125452:0x236c5c):twin?0x186966:0x274c68
   disk(glass,x,1,z-2.36,span*.56,1.21,2,fine?28:10,'edge')
   if(fine){
    disk(0x6a6960,x,1,z-.53,span-.34,1.16,2)
    disk(0x222626,x,1,z-1.14,span*.81,1.12,2)
    disk(0x7c9391,x-span*.15,1+span*.186,z-2.94,span*.112,.5,2,9,'edge')
    disk(0x1c2120,x,1,z+1.52,span+.25,.91)
    if(twin){
     disk(black,8*s,18,8,6,5,1)
     disk(metal,8*s,20,8,5,2,1)
    }
   }
   bolt(-R,0,s*L*.355,mini?1.78:2.45)
  }
  const label=mini?18:26
  box(0x282923,-R,0,0,2.53,16,label+2,1)
  box(twin?0x868574:0xd9ae59,-R-1.4,4,0,.57,4.81,label,.14)
  if(fine){
   for(let i=0;i<3;i++)box(0xb2b1a3,-R-1.38,.21-i*2,0,.46,.73,label-i*3,.13)
   if(!mini&&!twin){
    dial(0,19,9,10,1)
    disk(black,0,18,-18,9,3,1)
    disk(0x585854,0,19.5,-18,7.24,1.79,1)
    box(0x313334,0,20.45,-18,1.58,.59,11.6,.13)
   }else if(mini){
    for(let i=-3;i<=3;i++)box(0x363b39,0,20.83,i*4,19,1.23,2.33,.44)
   }
   box(0x242927,0,-.4,L*.5,2*R-4,16,3,1.23)
   disk(black,0,0,L*.5+1,5.22,2)
   for(const s of sides)disk(mid,s*(R-6),-.8,L*.5+1,2,2,2,10)
  }else if(!mini&&!twin)disk(metal,0,20,9,10,11,1)
  g.joint('lit')
  disk(mini?0xff503e:twin?0x59ffd3:0x73ff54,0,0,L*.5+1.88,twin?3.8:3.1,2,2,12,'edge')
 }else if(key==='extended'||key==='curve'){
  const bend=key==='curve',z=bend?-4:0
  magazineCover(bend,fine,use)
  box(0x242625,0,-54,z,48,13,68,3)
  box(0x3a3c3b,0,-61,z,48,5,67,2,0,'rubber')
  if(fine){
   box(0x1b1f20,0,-63.16,z,39,1.5,54,.63)
   box(0x424647,0,-63.81,z,35,1.3,51,.56)
   for(const s of sides){
    stripe(s*24,-54,z-4,5,0xb1a083)
    box(0x5e6262,0,-61.68,z+s*32,32,2.54,3.55,.72)
   }
  }
 }else if(key==='drum'){
  box(metal,0,82,0,42,53,50,3)
  disk(0x454a41,0,0,0,89,104,0,fine?60:24)
  for(const s of sides){
   for(const [x,r,c] of [[49,91,dark],[54,85,0x464944],[56,78,0x353832],[58,58,0x323433],[61,16,dark]])
    disk(c,s*x,0,0,r,5,0,fine?60:24)
   if(fine){
    for(const [x,r,c] of [[28,90,0x393b39],[35,90,0x484c44]])disk(c,x*s,0,0,r,4,0,60)
    disk(0x4d4f48,s*59,0,0,72,3,0,60)
    disk(0x30332e,s*61,0,0,68,2,0,60)
    for(let j=0;j<8;j++){
     const a=j*TAU/8
     wire(0x434741,[[62*s,16*cos(a),16*sin(a)],[62*s,25*cos(a),25*sin(a)],[62*s,58*cos(a),58*sin(a)],
       [61*s,65*cos(a),65*sin(a)]],[1.49,4.9,4.53,1.78],9)
     bolt(56*s,80*cos(a),80*sin(a),3)
    }
   }else{
    for(let j=0;j<8;j++){
     const a=j*TAU/8
     wire(0x3d413b,[[60*s,22*cos(a),22*sin(a)],[59*s,67*cos(a),67*sin(a)]],4,7)
    }
   }
   bolt(64*s,0,0,8)
  }
 }else if(key==='belt'){
  // Worn canvas over a firmer lid. The two bands turn over the rim.
  box([1.17,1.21,1.08],0,0,0,129,178,125,10,0,'weave')
  box(0x454b40,0,74,0,133,32,129,7)
  box(0x2d332c,0,58,0,132,6,128,2)
  for(const z of [-47,48])box([.62,.68,.6],0,0,z,134,181,14,4,0,'weave')
  for(const s of sides){
   for(let j=0;j<4;j++)box([1.28,1.3,1.12],64*s,-57+24*j,0,6,11,75,3,0,'weave')
   box(0x2e3532,65*s,49,0,9,38,54,3)
   box(0x927c60,70*s,48,0,4,16,28,1,0,'shellac')
   if(fine){
    for(const z of [-47,48]){
     box(0x343934,68*s,56,z,7,19,18,1)
     for(const y of [50,62])box(0x838370,71*s,y,z,4,3,21,.68)
     for(let j=0;j<15;j++)box(0xbcb396,67.1*s,j*7-65,z+4,.92,3,.84,0)
    }
    for(const t of sides)bolt(69*s,46,21*t,2.4)
    for(let k=0;k<3;k++)box(0x41392c,72.2*s,51-k*3.4,0,.93,1.5,22-k*4,0)
    wire(0x4b4e3f,[[55*s,-88,-55],[64*s,-81,-54],[64*s,46,-54],[65*s,61,-48]],2.64,7,'weave')
   }
  }
 }else if(key==='loops'||key==='pouch'){
  box([1.17,.91,.72],0,0,0,58,83,131,9,0,'soft')
  for(const s of sides){
   box([1.49,1.13,.84],s*29,0,0,6,74,130,2,0,'soft')
   if(key==='loops'){
    for(let i=0;i<6;i++){
     const z=-50+i*20
     wire(0x99733b,[[38*s,-32,z],[38*s,16,z],[38*s,24,z],[38*s,37,z]],[7,7,4,1],fine?16:10,'edge')
     box([1.72,1.27,.91],s*39,-3,z,19,38,18,6,0,'soft')
     disk(0xb4884f,s*38,-33,z,8,3,1,fine?16:10,'edge')
     if(fine){
      wire(0x925431,[[38*s,24,z],[38*s,30,z],[38*s,38,z]],[4.16,3.9,.87],16,'edge')
      for(const y of [-18,12]){
       wire([.81,.61,.47],[[42*s,y,z-8.1],[48*s,y,z-5],[48*s,y,z+5],[42*s,y,z+8.1]],.79,6,'soft')
       for(let j=-1;j<=1;j++)box(0xb19069,s*48.63,y-1.83,z+j*3.7,1,.88,2.3,0)
      }
     }
    }
   }else{
    box([1.09,1.13,.98],40*s,-3,0,23,65,108,8,0,'weave')
    box([1.23,1.21,1.06],48*s,17,0,16,36,111,6,0,'weave')
    for(const z of [-31,31]){
     box([1.31,1.15,.82],56*s,1,z,5,38,18,2,0,'soft')
     bolt(s*59,-9,z,4)
     if(fine)for(const y of [8,17])box(0x897450,59*s,y,z,3,2.4,22,.61)
    }
    if(fine){
     wire(0x514e36,[[49*s,9,-54],[55*s,4,-50],[55*s,4,50],[49*s,9,54]],1.37,7,'weave')
     for(let j=-10;j<=10;j++)box(0xa79674,56*s,7,j*4.6,1.1,1.2,2.49,.14)
    }
   }
  }
 }else if(key==='chargerCase'){
  box([1.42,1.02,.78],0,0,0,16,53,51,5,0,'soft')
  box([1.7,1.24,.96],-6,11,0,12,28,54,5,0,'soft')
  box([1.81,1.43,1.01],-11,-4,1,5,28,12,2,0,'soft')
  disk(0x9b7442,-14,-10,1,3.6,1,0,12,'edge')
  if(fine){
   disk(0xc4a168,-14.51,-10,1,2.76,.9,0,18,'edge')
   for(const s of sides){
    for(let j=-4;j<5;j++)box(0x997956,-12,j*2.6+11,21*s,1,1.35,1,.12)
    for(let j=0;j<5;j++)box(0x91734d,-12,.47,(8+j*3)*s,1,.84,1.56,.12)
    wire([.82,.61,.45],[[-7,-24,20*s],[-7,-22,23*s],[-7,4,23*s]],.89,6,'soft')
   }
   for(const y of [1,5])box(0x483122,-13.7,y,1,1.3,.89,11.4,.26)
  }
 }else if(key==='case'||key==='cartridge'||key==='link'){
  // Opaque dress props used by the existing first-person animations.
  // Muted tri-colour brass, a cool steel band and a turned dull base.
  const empty=key==='case',n=fine?24:10
  if(!empty){
   wire(0x925334,[[0,0,-37],[0,0,-33],[0,0,-28],[0,0,-21],[0,0,-14]],[.55,2.42,3.49,4.05,4],n,'edge')
   if(fine)disk(0x703b24,0,0,-21,4.13,.77,2,24,'edge')
  }
  const end=empty?20:28
  const outline=empty?[[-20,4.55],[-15,4.55],[-12,5.6],[16,5.9]]:
   [[-19,4.4],[-13,4.4],[-10,5.9],[24,6.2]]
  wire(0xab8148,outline.map(([z])=>[0,0,z]),outline.map(([,r])=>r),n,'edge')
  if(empty)disk(0x24190d,0,0,-20.25,3.76,.65,2,n)
  disk(0x6c4825,0,0,end-3,4.89,2.6,2,n,'edge')
  disk(0xa77944,0,0,end-1,6.1,2,2,n,'edge')
  disk(0x714328,0,0,end,2.51,1,2,fine?18:9)
  if(fine){
   disk(0xbba679,0,0,end+.5,2.05,.31,2,18,'edge')
   if(empty)disk(0x432b1d,0,0,end+.67,.74,.2,2,9)
   disk(0xc49e69,0,0,-18.29,4.62,.62,2,n,'edge')
   disk(0xc09b61,0,0,end-4.51,empty?6.04:6.3,.63,2,n,'edge')
   for(const a of sides){
    box(0x725236,a*4.1,0,end+.02,.54,2.23,.31,0)
    box(0x725236,0,a*4.03,end+.02,2.23,.54,.31,0)
   }
  }
  if(key==='link'){
   disk(0x414240,0,0,7,7.1,15,2,n);box(0x5e5f5c,7,0,7,7,4,13,1)
   for(const z of [-2,16])disk(0x595a54,0,0,z,7.25,2,2,n)
   if(fine)for(const z of [2,11])disk(black,0,0,z,7.19,1,2,n)
  }
 }else if(key==='strip'){
  box(0x54534d,0,0,30,13,69,3,1)
  for(const s of sides)box(0x77776e,6*s,0,28,2.5,69,6,1)
  for(let j=-2;j<=2;j++){
   disk(0x242420,0,13*j,32,2.55,1,2,9)
   if(fine)disk(0x1e1f1c,0,13*j,28.47,2.3,.73,2,16)
  }
  if(fine)for(const s of sides)for(const t of sides)box(0x434441,6*s,26*t,25,2.28,4,2,.6)
 }else if(key==='enbloc'){
  box(0x43474a,0,0,30,29,55,3,1)
  for(const s of sides){
   box(metal,14*s,0,15,3,55,32,1)
   for(const z of [5,24])box(mid,16*s,0,z,2,50,3,1)
   box(lip,14*s,0,29,4,55,4,1)
   for(const y of [-23,23])box(mid,11*s,y,13,5,3,27,1)
   if(fine){
    box(0x515350,15.21*s,0,14,1.97,42,9,.8)
    for(const y of [-15,15])bolt(16*s,y,14,1.8)
    for(const y of [-19,19])box(0x252828,6*s,y,31.61,6,2,1.4,.61)
   }
  }
 }else if(key==='pull'){
  box(0x353a3b,0,0,0,44,22,59,4,0,'rubber')
  box(0x494f51,0,4,0,45,5,59,2)
  wire(0x333737,[[0,0,-20],[0,-14,-24],[0,-22,-23],[0,-29,-17],[0,-32,-10],
    [0,-32,10],[0,-29,17],[0,-22,23],[0,-14,24],[0,0,20]],[6,6,5,5.5,6,6,5.5,5,6,6],fine?16:8,'rubber')
  if(fine){
   for(const s of sides)for(const z of [-20,20])bolt(s*21,-4,z,2)
   for(let j=-2;j<=2;j++)disk(0x555955,0,-32,j*4.26,6.44,1.31,2,16,'rubber')
  }
 }else if(key==='ranger'){
  box(0x232722,0,0,0,44,14,78,3,0,'rubber')
  box(0x525351,0,-5,0,47,5,80,2)
  for(const s of sides){
   wire(0x4f5245,[[13*s,-5,-30],[13*s,-22,-21],[12*s,-28,-16],[11*s,-30,-8],
    [11*s,-30,10],[11*s,-28,16],[12*s,-21,22],[12*s,-5,30]],5,fine?14:7,'rubber')
   if(fine)for(const z of [-22,22])bolt(s*22,-3,z,2)
  }
  box(0x636755,0,-30,0,26,8,33,3,0,'rubber')
  if(fine)for(let i=-2;i<=2;i++)box(0x45473c,0,-34.3,i*5.91,24,2,3.44,.79,0,'rubber')
 }else if(key==='cheek'){
  box(0x363b39,0,0,0,53,26,114,9,0,'rubber')
  box([1.4,1.35,1.23],0,6,0,51,21,112,9,0,'soft')
  for(const s of sides){
   panel(0x444748,[[-3,-51],[-23,-51],[-30,-43],[-30,-26],[-21,-18],[-20,15],
    [-30,25],[-30,40],[-21,51],[0,51],[4,41],[4,-42]],8,s*24,1.71)
   for(const z of [-34,34]){
    bolt(s*28,-22,z,3)
    box(0x52554a,24*s,-4,z,9,11,9,1)
   }
   if(fine){
    for(let j=-10;j<=10;j++)box(0x918d78,s*25.73,7,j*4.4,1,1.11,2.33,.35)
    wire(0x2e302c,[[22*s,6,-53],[25*s,5,-47],[25*s,5,47],[22*s,6,53]],1.27,8,'rubber')
    box(0x393c3b,s*27.62,-11,0,1.62,10,31,.5)
    for(let i=-3;i<=3;i++)box(0x686968,s*28,-11,4.14*i,1.36,6,1.29,.17,.32)
   }
  }
 }else if(key==='pad'){
  shoulderPad(fine,use)
  for(let i=-5;i<=5;i++){
   const w=24.43-.353*i*i+.32*i,y=i*9.45,z=18.22+1.98*(i/5)**2
   wire(0x444848,[[-w,y,z],[0,y-3.5,z],[w,y,z]],[1.64,2.24,1.64],fine?9:5,'rubber')
  }
  for(const s of sides)for(const y of [-32,29])bolt(s*(y<0?24:28),y,0,3)
 }
 for(const p of g.parts.values()){
  for(let j=0;j<p.v.length;j+=11)for(let i=0;i<3;i++)p.v[j+i]*=.001
  for(let j=0;j<p.pieces.length;j+=8)for(let i=0;i<4;i++)p.pieces[j+i]*=.001
 }
 g.radius=.029
 return g
}
