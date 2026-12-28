// Cosmetic shells for the six muzzle slots. Local art units only.
// The fronts are closed reliefs. No internal or functional geometry.
import {TAU,cos,sin,clip} from './mesh.mjs'

// Area weighting lets a small rolled lip catch a thin line of light
// without bending the long, nearly straight panel beside it.
function finishSurface(mesh,base,points,faces,levels){
 const normals=points.map(()=>[0,0,0])
 for(const triangle of faces){
  const [a,b,c]=triangle.map(i=>points[i])
  const e=b.map((v,k)=>v-a[k]),f=c.map((v,k)=>v-a[k])
  const normal=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]]
  const inv=1/Math.pow(Math.hypot(...normal)||1,.31)
  for(const j of triangle)for(let k=0;k<3;k++)normals[j][k]+=normal[k]*inv
 }
 mesh(base).poly(points,faces,normals,levels)
}

const schemes={
 can:[185,24,0x766a56,10],shortCan:[137,17,0x383c41,8],pbs:[167,22,0x434440,12],
 brake:[89,20,0x44474a,3],comp:[51,17,0x494c4c,4],flash:[84,23,0x3b3e40,3]
}
export function shellTrim(key,high,use){
 const [span,r,base,order]=schemes[key]
 const long=span>100,shade=key==='can'?.87:1
 const n=high?(long?order*6:order*20):(long?order*2:order*8)
 const points=[],faces=[],light=[]
 // A ring can carry a broad inset on the main barrel, shallow flutes
 // down the body or a fine milled edge around the dark collar.
 function ring(z,radius,brightness,inset=0,offset=0,rate=order){
  const start=points.length
  for(let i=0;i<n;i++){
   const a=i*TAU/n,s=cos(rate*a+offset)
   const cut=inset?clip((s+.12)*1.72):0
   const rho=radius-cut*inset
   const fall=1-.098*(.5+.5*sin(a*3+z*.03))
   points.push([rho*cos(a),rho*sin(a),z-span])
   light.push(brightness*fall*(1-cut*(long?.31:.84)))
   if(!start)continue
   const j=start+i,k=start+(i+1)%n
   faces.push([j-n,k-n,j],[k-n,k,j])
  }
 }
 // Dark matte centre, narrow chamfers and an inset shoulder.
 const depth=long?3.2:4.7
 ring(depth,.28*r,.13)
 ring(depth,.42*r,.12)
 ring(1.6,.46*r,.27)
 if(high)ring(1.25,.47*r,1.42)
 ring(.8,.51*r,.64)
 if(high)ring(.6,.57*r,.86)
 ring(.42,.79*r,.78)
 ring(.88,.88*r,.97)
 if(long){
  const pbs=key==='pbs',small=key==='shortCan'
  ring(2,r,.79);ring(5,r,.69)
  if(high){
   ring(5.7,r-.77,.43);ring(6.41,r-.77,.4);ring(7.05,r,.92)
  }
  ring(9.5,r,.67);ring(10.2,r-1.2,.46)
  ring(11.6,r-1.2,.37);ring(12.4,r-.6,1.23)
  if(pbs){
   ring(14,r-.6,.96);ring(41,r-.6,.94)
   for(let i=0;i<8;i++){
    const z=44+i*10
    ring(z,r-1,.42)
    if(high)ring(z+1,r-.5,.62)
    ring(z+2.4,r+1.06,1.21)
    ring(z+6.1,r+1.06,.88)
    if(high)ring(z+7.5,r+.43,.63)
   }
  }else{
   const lip=small?1.87:1.27
   ring(17,r-.6,1.12,lip)
   if(high)ring(22,r-.6,1.14,lip)
   ring(span-55,r-.6,1.04,lip)
   ring(span-50,r-.6,.93)
  }
  ring(span-43,r-.6,.86)
  ring(span-40,r-1.75,.41)
  ring(span-39,r-.4,.84)
  ring(span-36,r-.4,.75)
  ring(span-35,r-1.4,.29)
 }else{
  const flash=key==='flash',brake=key==='brake'
  const end=span-16,period=(end-6)/(brake?3:2)
  if(flash){
   // Sculpted scallops with a dark core, kept opaque at every angle.
   ring(2,r-.4,1.18,6)
   ring(5,r,.88,7.8)
   ring(32,r,.94,7.8)
   ring(37,r-.4,.98,3.5)
   ring(41,r-.8,.86)
   ring(48,r-.8,.98)
   ring(49,r-2,.35)
   ring(51,r-2,.34)
   ring(53,r-.74,1.15)
   ring(62,r-.74,.85)
  }else{
   ring(2,r-.2,1.21)
   for(let i=0;i<(brake?3:2);i++){
    const z=6+i*period,run=brake?5.9:3.7,skew=brake?.57:-.12
    ring(z,r-.2,.98)
    if(high)ring(z+.7,r,1.25,.68)
    ring(z+period*.162,r-.36,.89,run)
    if(high)ring(z+period*.218,r-.36,.87,run+.25,.02)
    ring(z+period*.674,r-.36,.78,run,skew)
    if(high)ring(z+period*.793,r,1.14,.81,skew)
    ring(z+period*.892,r-.2,.93)
   }
  }
 }
 const end=long?span-34:span-15
 ring(end,r-1.67,.56);ring(end+1.53,r+.51,.88*shade)
 if(long){
  const teeth=high?n/3:n/2
  ring(span-30,r+1.03,.75*shade,1.37,0,teeth)
  ring(span-18,r+1.03,.67*shade,1.37,0,teeth)
  ring(span-16,r+.53,.93*shade)
  ring(span-15,r-1.71,.36)
 }
 ring(span-12,r-1.74,.5)
 ring(span-10,r-.08,1.5)
 ring(span-7,r-.08,.81)
 ring(span-5,r-2,.6)
 ring(span+7,r-2,.71)
 ring(span+8,r-3,.67)
 for(const [front,start,z,tone] of [[true,0,depth,.11],[false,points.length-n,span+8,.51]]){
  const centre=points.length
  points.push([0,0,z-span]);light.push(tone)
  for(let i=0;i<n;i++){
   const j=start+i,k=start+(i+1)%n
   faces.push(front?[centre,k,j]:[centre,j,k])
  }
 }
 finishSurface(use,base,points,faces,light)
}

// One elastic wrap over a tapered, rounded silhouette. Displace the
// folded edges around the rounded ends. Fade the pitch at the cuffs.
export function wrappedGrip(high,use){
 const points=[],levels=[],faces=[],n=high?40:16,turns=7
 const profile=high?[[0,-.64,.61],[.08,0,1.18],[.23,.29,1.1],[.72,.31,1.02],[.936,.63,.97]]:
  [[0,-.5,.63],[.22,.31,1.12],[.84,.44,1]]
 function row(t,relief,value){
  const start=points.length
  const sp=x=>Math.sign(x)*Math.abs(x)**.46
  for(let i=0;i<n;i++){
   const a=i*TAU/n
   const wave=Math.min(1,t/1.4,(turns-t)/1.4)
   const pitch=.41*sin(a+.65)+.038*sin(3*a+.73*t)
   const y=39-(t+wave*pitch)*82/turns
   const radius=relief+1.29*Math.cos(t*TAU/turns)
   const rx=28.62+radius,rz=24.81+radius
   points.push([rx*sp(cos(a)),y,rz*sp(sin(a))-y*.31])
   levels.push(value*(1+.05*sin(a*2.3+3*t)))
   if(start){
    const j=start+i,k=start+(i+1)%n
    faces.push([j-n,k-n,j],[k-n,k,j])
   }
  }
 }
 for(let t=0;t<turns;t++)for(const [dy,r,v] of profile)row(t+dy,r,v)
 row(turns,-.77,.67)
 // The folded rim turns inward. Leave the centre clear for the original
 // handle rather than blanking it with a block of fabric.
 for(const edge of [0,1]){
  const at=edge?turns*profile.length*n:0,base=points.length
  const y=edge?-43:39
  for(let j=0;j<n;j++){
   const [x,,z]=points[at+j],k=(j+1)%n
   points.push([x*.92,y+(edge?1:-1),(z+y*.31)*.92-y*.31]);levels.push(.55)
   const tris=[[at+j,at+k,base+j],[at+k,base+k,base+j]]
   faces.push(...(edge?tris:tris.map(f=>f.reverse())))
  }
 }
 finishSurface(c=>use(c,'weave'),0xb0ad82,points,faces,levels)
}

// Form the flexible backing and heel as a single swept silhouette.
// Varying the width and the centre line keeps the top and toe distinct.
export function shoulderPad(high,use){
 const points=[],faces=[],levels=[],n=high?64:20
 const sp=a=>Math.sign(a)*Math.abs(a)**.63
 function row(z,rx,ry,v){
  const start=points.length
  for(let i=0;i<n;i++){
   const a=i*TAU/n,y=sp(sin(a)),toe=Math.max(0,-y)
   const x=rx*sp(cos(a))*(1+y*.088)
   points.push([x,ry*y,z+Math.abs(z/21)*(3.12*y*y-1.41*toe)])
   levels.push(v*(.96+.04*y))
   const j=start+i,k=start+(i+1)%n
   if(start)faces.push([j-n,k-n,j],[k-n,k,j])
  }
 }
 const profile=high?[[-14,29,57,.59],[-12,31,59,.85],[-11,31.5,60,1.89],[-8.8,31.5,60,1.78],
   [-7.94,30,59,.42],[-6.67,30,59,.41],[-6.16,31.5,61,1.26],[1,31.5,61,.94],
   [2.86,31,61,.74],[3.44,30,60,.42],[5,30,60,.61],[6,30.9,61,.96],[12.6,30.94,61,.93],
   [15.6,30.1,60.12,1.03],[17.93,28.76,59,1.22],[18.4,27.14,56,.97],[18.4,26.67,55,.63]]:
   [[-14,29,57,.72],[-9,31.5,60,1.46],[-7,30,59,.52],[-5,31.5,61,.95],[11,31,61,.86],[16,29,59,1.09],[18.4,26,56,.8]]
 for(const r of profile)row(...r)
 for(const end of [0,1]){
  const k=points.length,base=end?k-1-n:0
  points.push([0,0,end?18.44:-14]);levels.push(end?.61:.53)
  for(let j=0;j<n;j++){
   const a=base+j,b=base+(j+1)%n
   faces.push(end?[a,b,k]:[b,a,k])
  }
 }
 finishSurface(c=>use(c,'rubber'),0x373b3d,points,faces,levels)
}

// Polymer and painted steel take different light. The long insets fade
// before either lip and follow the bend through the entire side panel.
export function magazineCover(bent,high,use){
 const points=[],faces=[],levels=[]
 const path=[]
 for(const s of [1,-1]){
  path.push([s*19.8,-s*29.9,0],[s*21.4,-s*27.7,0])
  for(let r=-1;r<=1;r++){
   for(const [z,h] of (high?[[-7.33,0],[-6,.24],[-4.4,1],[0,1.05],[4.4,1],[6,.24],[7.33,0]]:
    [[-7,0],[-4,1],[4,1],[7,0]]))path.push([s*21.54,(z+r*17.35)*s,h])
  }
  path.push([s*21.4,s*27.7,0],[s*19.8,s*29.9,0],[s*18,s*30.92,0],[-s*18,s*30.92,0])
 }
 const n=path.length
 const rows=high?[[7,.947,.71,0],[5.33,.997,1.22,0],[-2,1,.89,0],[-3.58,1,.91,.19],
  [-5.49,1,1.09,.94],[-7.41,1,.9,1],[-22,1,.98,1],[-40.45,1,.89,1],[-43,1,1.05,.93],
  [-44.75,1,.82,.24],[-46.24,1,.84,0],[-49,1,.56,0],[-55,1,.41,0]]:
  [[7,.955,.87,0],[4,1,.92,0],[-4.8,1,.99,.98],[-24,1,.96,1],[-43,1,.9,.95],[-47,1,.6,0],[-55,1,.56,0]]
 const line=y=>bent?-4.33*((y-5)/60)**2:0
 for(const [y,size,tone,relief] of rows){
  const start=points.length
  for(const [i,[x,z,h]] of path.entries()){
   const inset=relief*h
   points.push([x*size-Math.sign(x)*inset*(bent?1.46:2),y,z*size+line(y)])
   levels.push(tone*(1-.32*inset))
   if(start){
    const a=start+i,b=start+(i+1)%n
    faces.push([a-n,b-n,a],[b-n,b,a])
   }
  }
 }
 for(const end of [0,1]){
  const off=end?(rows.length-1)*n:0,k=points.length,y=points[off][1]
  points.push([0,y,line(y)]);levels.push(.74)
  for(let i=0;i<n;i++){
   const a=off+i,b=off+(i+1)%n
   faces.push(end?[k,a,b]:[k,b,a])
  }
 }
 finishSurface(c=>use(c,bent?'blued':'shellac'),bent?0x3d4244:0x494b4c,points,faces,levels)
}
