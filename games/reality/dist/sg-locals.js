// Singapore neighbourhood traffic. Dimensions in metres, underside at road level.
// Sections describe the sill, belt and roof separately so arches follow each axle.
// Reference proportions: local Altis E210, Sienta XP170, Atto 3, H200 and NHR.
import {wheelAngle,wheelRoll} from './sg-running.js'
import {PI,T,S,C,WHITE,model,face,patch,box,wall,plane} from './geo.js'
import {surface,LIT} from './render.js'
import {onGround} from './sg-hills.js'

const sides=[-1,1],trim=0x121a20,chrome=0xb6c6ce,steel=0x63717a,ink=0x090e13
const fleet=[],tiles=[],palette=[
 // paint, synthetic registration, reflective plates
 [[0xe9ede9,'SND 4162',1],[0x73838d,'SMP 2758'],[0x202633,'SMU 9605'],[0x924740,'SMX 7326',1],[0xb3bfc0,'SNB 3490']],
 [[0xcdd3d3,'SLP 4902',1],[0x263239,'SMK 6924'],[0xedeada,'SMA 7185',1]],
 [[0x6a91aa,'SNP 8047'],[0xe4e8e5,'SNR 3874',1],[0x944136,'SNQ 3172'],[0x414853,'SNP 2132',1]],
 [[0xe7e9e5,'GBK 5283',1],[0xa4afb3,'GBL 3617']],
 [[0xe6e8df,'GBH 1738',1],[0x729fba,'GBJ 3908',1]]
]
const classes=[
 // deck = [nose, bonnet end, rear glass base, tail] heights.
 // roof = [windshield base, roof front, roof rear, backlight base].
 {kind:'saloon',L:2.315,W:.89,H:1.435,r:.315,ax:[-1.38,1.32],deck:[.69,.922,1.008,.95],roof:[-1.08,-.283,.669,1.68],pillar:.194,doors:[-.916,.194,1.222],rear:.604},
 {kind:'hire',L:2.1175,W:.8475,H:1.675,r:.305,ax:[-1.332,1.418],deck:[.734,.964,1.036,1.036],roof:[-1.457,-.548,1.739,2.076],pillar:.067,doors:[-1.077,.067,1.202],rear:.72},
 {kind:'suv',L:2.2275,W:.9375,H:1.615,r:.345,ax:[-1.3275,1.3925],deck:[.821,1.011,1.104,1.065],roof:[-1.153,-.35,1.48,2.116],pillar:.171,doors:[-1.044,.171,1.332],rear:.625},
 {kind:'van',L:2.3475,W:.8475,H:1.98,r:.335,ax:[-1.217,1.353],deck:[1.138,1.163,1.202,1.174],roof:[-2.294,-1.941,2.134,2.313],pillar:-.888,doors:[-2.039,-.888,.505],rear:.78},
 {kind:'lorry',L:2.345,W:.8475,H:1.976,r:.34,ax:[-1.265,1.225],deck:[1.179,1.189,1.202,1.192],roof:[-2.3,-2.112,-.773,-.715],pillar:-.916,doors:[-2.114,-.899],rear:.527}
]
// Stable weighting for saloons, PHVs, crossovers and light commercial vehicles.
const mix=[0,1,2,3,4,0,2,0,1,2,0,3,2,1,4,0,1,0,2,3,1,0,2,0,2,0,1,3,2,0,1]
const PAINT=-1,WINDSCREEN=-2,GLASS=-3,PHV=-4,REAR=-5,HIRE_REAR=-6,
 ALLOY=-7,SPORT=-8,STEEL=-9,LAMP=-10,TAIL=-11,GRILLE=-12,STICKER=-13,ALUMINIUM=-14,MIRROR=-15
let atlas
function gradient(g,stops,end=256){
 const grad=g.createLinearGradient(0,0,0,end)
 for(const [x,c] of stops)grad.addColorStop(x,c)
 g.fillStyle=grad;g.fillRect(0,0,256,end)
}
function polygon(g,color,...xy){
 g.fillStyle=color;g.beginPath()
 for(let i=0;i<xy.length;i+=2)g.lineTo(xy[i],xy[i+1])
 g.closePath();g.fill()
}
function circle(g,x,y,r,c){
 g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,T);g.fill()
}
function rect(g,c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h)}
function glazing(g,type){
 const wind=type===WINDSCREEN||type===PHV,back=type===REAR||type===HIRE_REAR
 gradient(g,[[0,'#4d687e'],[.14,'#7592aa'],[.49,'#345064'],[.62,'#2e4250'],[1,'#101b23']])
 for(let x=0;x<256;x+=13){
  const y=112+22*C(x*.05)+18*S(x*1.4)
  rect(g,'#0f263440',x,y,13,256-y)
  for(let r=0;r<4;r++)rect(g,'#b3cee814',x+2,y+4+7*r,8,2)
 }
 if(wind||back){
  for(let i of [61,195]){
   g.fillStyle='#101d28a0';g.beginPath();g.roundRect(i-20,118,40,62,9);g.fill()
   g.beginPath();g.roundRect(i-35,183,70,88,14);g.fill()
  }
  if(wind){
   rect(g,'#0a1d2b94',122,0,12,39);rect(g,'#0d1825be',105,32,46,17)
   polygon(g,'#17212e',0,237,70,227,256,238,256,256,0,256)
   for(let x of [28,134])polygon(g,'#0a141e',x,241,x+83,215,x+92,216,x+31,236)
  }else for(let y=32;y<240;y+=15)rect(g,'#d9895a40',0,y,256,1.1)
 }else polygon(g,'#0918207d',128,256,153,124,186,106,206,108,236,256)
 polygon(g,'#d4f3ff22',-28,0,148,0,27,238,-28,245)
 polygon(g,'#f4ffff13',159,0,181,0,66,231,47,231)
 g.lineWidth=9;g.strokeStyle='#0e1922';g.strokeRect(0,0,256,256)
 if(type===PHV||type===HIRE_REAR){
  // Blue private hire decal on each screen. Front is lower passenger side.
  const x=type===PHV?217:13
  rect(g,'#e4effd',x,171,25,38);rect(g,'#1979b8',x+1,173,23,34)
  rect(g,'#f7ffff',x+4,187,17,8);rect(g,'#efffff',x+7,182,11,6)
  rect(g,'#1979b8',x+8,184,9,3);rect(g,'#efffff',x+5,200,15,1.5)
 }
}
function tyre(g,type){
 const plain=type===STEEL,sport=type===SPORT
 rect(g,'#101319',0,0,256,256)
 for(let [r,c] of [[124,'#1b2025'],[119,'#242a2d'],[115,'#1a1e23'],[98,'#262a2f'],[94,'#161b1f']])circle(g,128,128,r,c)
 const radius=plain?78:sport?91:84
 circle(g,128,128,radius,'#d3dade');circle(g,128,128,radius-3,'#677076')
 circle(g,128,128,radius-7,'#111821');circle(g,128,128,radius-17,'#343e44')
 g.translate(128,128)
 if(plain){
  circle(g,0,0,68,'#7a868a');circle(g,0,0,62,'#a0acb0')
  for(let i=0;i<12;i++){g.rotate(T/12);circle(g,0,-52,8,'#131a1d')}
 }else{
  for(let i=0;i<(sport?5:10);i++){
   g.rotate(T/(sport?5:10))
   polygon(g,'#68767e',-10,-16,3,-radius+5,sport?39:12,-radius+10,13,-21)
   polygon(g,'#dae0e3',-12,-16,-8,-radius+3,3,-radius+3,-3,-24)
   if(sport)polygon(g,'#e2e6e8',-3,-22,31,-radius+11,43,-radius+17,12,-20)
  }
 }
 circle(g,0,0,plain?31:24,'#525e66');circle(g,0,0,14,'#b6bec2');circle(g,0,0,11,'#253640')
 for(let i=0;i<(plain?6:5);i++){g.rotate(T/(plain?6:5));circle(g,0,-19,3.8,'#1d282d');circle(g,0,-20,2,'#e5e9e9')}
}
function plateNumber(v){
 const [prefix,number]=v.split(' ')
 const values=[...prefix.slice(-2)].map(s=>s.charCodeAt(0)-64).concat([...number].map(Number))
 const rem=values.reduce((n,x,i)=>n+x*[9,4,5,4,3,2][i],0)%19
 return v+'AYUSPLJGDBZXTRMKHEC'[rem]
}
function paintAtlas(g){
 // 16 square swatches in three rows and 32 number plates, each padded for mips.
 for(let i=0;i<16;i++){
  const x=i%6*170,y=(i/6|0)*170,t=-i
  tiles[i]=[x+4,y+4,162,162];g.save();g.translate(x,y);g.scale(170/256,170/256)
  g.beginPath();g.rect(0,0,256,256);g.clip()
  if(!i)rect(g,'#fff',0,0,256,256)
  if(t===PAINT)gradient(g,[[0,'#eee'],[.09,'#f7f7f7'],[.14,'#cacaca'],[.34,'#e1e1e1'],[.56,'#cacaca'],[.84,'#919191'],[.90,'#bcbcbc'],[.945,'#b7b7b7'],[1,'#646464']])
  if(i>=2&&i<=6)glazing(g,t)
  if(i>=7&&i<=9)tyre(g,t)
  if(t===LAMP){
   gradient(g,[[0,'#0d2129'],[.11,'#2b3942'],[.32,'#a4c1d0'],[.70,'#718e9e'],[.83,'#eaffff'],[1,'#294661']])
   for(let x of [96,176]){
    circle(g,x,118,49,'#222934');circle(g,x,118,39,'#77909d');circle(g,x,118,29,'#f1f5e9')
    circle(g,x,117,21,'#aac7d5');circle(g,x+9,106,10,'#fff')
   }
   polygon(g,'#f1fffd',250,23,232,193,13,219,18,191,198,161)
   rect(g,'#ffd18a',27,56,15,80)
  }
  if(t===TAIL){
   gradient(g,[[0,'#38101c'],[.17,'#9f1015'],[.37,'#ee3736'],[.54,'#99121c'],[.78,'#56101a'],[1,'#b21e24']])
   polygon(g,'#f24b36',18,60,228,48,244,212,208,211,196,93,28,105)
   polygon(g,'#c1c7ca',83,139,176,141,183,181,78,180)
   for(let x=22;x<235;x+=11)rect(g,'#28000045',x,0,3,256)
  }
  if(t===GRILLE){
   rect(g,'#080d10',0,0,256,256)
   for(let j=0;j<12;j++){
    rect(g,'#2c3943',0,21*j,256,8);rect(g,'#5e696e',0,21*j+1,256,1)
    for(let x=-4;x<=256;x+=16)rect(g,'#1d2428',x+j%2*8,21*j+8,3,13)
   }
  }
  if(t===STICKER){
   g.clearRect(0,0,256,256)
   circle(g,128,128,123,'#ef3821');circle(g,128,128,100,'#fcffe8')
   g.fillStyle='#151a1c';g.font='bold 111px sans-serif';g.textAlign='center';g.fillText('60',128,161)
   g.font='bold 23px sans-serif';g.fillText('km/h',128,194)
  }
  if(t===ALUMINIUM){
   gradient(g,[[0,'#656e72'],[.05,'#ecf2f2'],[.14,'#acb4b8'],[.16,'#828889'],[.31,'#d1d7d6'],[.70,'#d0d5d2'],[.81,'#737e83'],[.88,'#f2f4f0'],[.95,'#7d8587'],[1,'#565d61']])
   for(let x of [12,244]){
    rect(g,'#797d7d',x-6,0,12,256);rect(g,'#ccd5d4',x-5,0,9,256)
    for(let y of [23,62,193,227]){circle(g,x,y,4,'#4f5758');circle(g,x-1,y-2,2.7,'#ecf4f3')}
   }
  }
  if(t===MIRROR)gradient(g,[[0,'#d8eaed'],[.49,'#b3d0dd'],[.50,'#384e5e'],[1,'#697984']])
  g.restore()
 }
 const paints=palette.flat()
 for(let i=0;i<paints.length;i++){
  const [,text,reflective]=paints[i]
  for(let j=0;j<2;j++){
   const id=i*2+j,x=id%4*256,y=512+(id/4|0)*64
   tiles[16+id]=[x+4,y+4,248,56]
   const fg=reflective?'#081019':'#f9f9f5',bg=reflective?(j?'#ffcf42':'#f4f4eb'):'#0a0e15'
   rect(g,'#141618',x,y,256,64);rect(g,bg,x+7,y+7,242,50)
   g.fillStyle=fg;g.font='bold 46px sans-serif';g.textAlign='center';g.fillText(plateNumber(text),x+128,y+48,224)
   for(let u of [13,243])circle(g,u+x,y+33,2.1,'#878787')
  }
 }
}
// Geometry uses negative, local material keys until bake. The whole car then uses
// one GL material. Reflection is selected per pixel by the renderer's glass mask.
function batchAtlas(batch){
 const vertices=[]
 for(const [key,src] of batch){
  const [x,y,w,h]=tiles[-key]
  for(let i=0;i<src.length;i+=8)vertices.push(src[i],src[i+1],src[i+2],
    (x+src[i+3]*w)/1024,(y+src[i+4]*h)/1024,src[i+5],src[i+6],src[i+7])
 }
 batch.clear();batch.set(atlas,vertices)
}
function tyreMesh(p,medium,s){
 const r=p.r,w=.0955,n=medium?8:14
 const side=(a,d)=>[s*(w-d),r*C(a),r*S(a)]
 for(let j=0;j<n;j++){
  const t=T*j/n,u=T*(j+1)/n
  face(side(t,0),side(u,0),side(u,.191),side(t,.191),trim,0,.76+.18*C(t))
  if(!medium)face(side(t,.191),side(u,.191),[s*(w-.191),0,0],null,ink)
  // Map the complete rotating hub and tyre onto the triangular end cap.
  const x=s*w
  face(side(t,0),side(u,0),[x,0,0],null,WHITE,p.rim)
 }
}
function makeAxles(p,medium=false){
 p.rim=p.truck?STEEL:p.kind==='suv'?SPORT:ALLOY
 return sides.map(s=>model(()=>tyreMesh(p,medium,s),batch=>{
  const data=batch.get(p.rim)
  for(let i=0;i<data.length;i+=8){data[i+3]=.5+data[i+2]/(2*p.r);data[i+4]=.5-data[i+1]/(2*p.r)}
  batchAtlas(batch)
 }))
}
function interpolate(rows,z){
 let i=1
 while(i<rows.length-1&&z>rows[i][0])i++
 const a=rows[i-1],b=rows[i],t=(z-a[0])/(b[0]-a[0])
 return a.map((x,j)=>x+t*(b[j]-x))
}
function shape(p){
 const {L,W,H,ax,r,deck:[nose,front,rear,tail],roof:[a,b,c,d],kind}=p
 p.truck=kind==='lorry'||kind==='van';p.lorry=kind==='lorry'
 p.phv=kind==='hire';p.suv=kind==='suv';p.van=kind==='van'
 p.end=p.lorry?-.677:L
 p.cut=r+.046
 p.floor=p.lorry?.297:p.truck?.222:p.suv?.197:.156
 const e=p.end
 p.lines=[
  [-L,nose,W*(p.truck?.918:.759)],
  [-L+(a+L)*.24,nose+(front-nose)*.39,W*.957],
  [a,front,W],
  [d,rear,W*(p.truck?.99:.948)],
  [e,tail,W*(p.truck?.934:.828)]
 ]
 // Keep roundness over the front and rear wings on passenger cars.
 if(!p.truck){
  if(ax[0]<a)p.lines.push([ax[0],front-.036,W])
  if(ax[1]<d)p.lines.push([ax[1],rear-.019,W])
  if(e-d>.25)p.lines.push([e-.255,tail+.056,W*.966])
  p.lines.sort((a,b)=>a[0]-b[0])
 }
 p.belt=z=>interpolate(p.lines,z)
 const tw=W*(p.truck?.899:p.phv?.836:.76),crown=p.truck?.052:.06
 p.head=[[a,front,p.belt(a)[2]-.054],[b,H-crown,tw],[b+(c-b)*.44,H-crown+.022,tw+.007],[c,H-crown-.009,tw-.023],[d,rear,p.belt(d)[2]-.055]]
 if(!p.truck){
  // A soft roll into the roof and the backlight keeps the passenger cars distinct
  // from the near-vertical screens on the two commercial cabs.
  for(const z of [a+(b-a)*.829,d+(c-d)*.82]){
   const t=interpolate(p.head,z)
   t[1]+=p.phv?.046:.041
   p.head.push(t);p.head.sort((u,v)=>u[0]-v[0])
  }
 }
 p.upper=z=>interpolate(p.head,z)
 p.lampY=nose-(p.truck?.29:.097)
 p.tailY=tail-(p.truck?.293:.118)
}

function body(p,color){
 const {L,W,r,ax,end:e,cut,truck,lorry,van,suv,deck,roof:[a,b,c,d]}=p
 const cuts=[...p.lines.map(t=>t[0])]
 for(const z of lorry?[ax[0]]:ax){
  for(let j=0;j<=8;j++)cuts.push(z-cut*C(PI*j/8))
  cuts.push(z-cut-.028,z+cut+.028)
 }
 cuts.sort((a,b)=>a-b)
 const profile=(s,z)=>{
  const [,y,w]=p.belt(z)
  let k=lorry?Math.abs(z-ax[0]):Math.min(...ax.map(x=>Math.abs(x-z)))
  const arch=k<cut+.0001,base=arch?r+Math.sqrt(Math.max(0,cut*cut-k*k)):p.floor
  return [[s*(w-(arch?.013:.049)),base,z],[s*w,base+.029,z],
   [s*w,y-.07,z],[s*(w-.054),y,z]]
 }
 for(let i=1;i<cuts.length;i++){
  const z=cuts[i-1],q=cuts[i]
  if(q-z<.0001)continue
  for(const s of sides){
   const u=profile(s,z),v=profile(s,q),light=s<0?.957:.855
   patch([...u[2],0,0],[...v[2],1,0],[...v[1],1,1-(v[1][1]-p.floor-.029)/(v[2][1]-p.floor)],[...u[1],0,1-(u[1][1]-p.floor-.029)/(u[2][1]-p.floor)],PAINT,color,light)
   face(u[1],v[1],v[0],u[0],suv||truck?trim:color,0,.65)
   if(u[0][1]>.3||v[0][1]>.3){
    const inner=t=>[t[0]-s*.21,t[1],t[2]]
    face(u[0],v[0],inner(v[0]),inner(u[0]),ink)
    face(inner(u[0]),inner(v[0]),[s*(W-.223),p.floor+.013,q],[s*(W-.223),p.floor+.013,z],ink)
   }
   face(u[3],v[3],v[2],u[2],color,0,s<0?1.04:.93)
  }
 }
 for(let i=1;i<p.lines.length;i++){
  const z=p.lines[i-1][0],q=p.lines[i][0]
  if(q<=a||z>=d)face(profile(-1,z)[3],profile(1,z)[3],profile(1,q)[3],profile(-1,q)[3],color)
 }
 for(let z of [-L,e]){
  const u=profile(-1,z),v=profile(1,z)
  face(u[3],v[3],v[2],u[2],color,0,1.035)
  face(u[2],v[2],v[1],u[1],color,PAINT,z<0?.9:.98)
  face(u[1],v[1],v[0],u[0],suv?trim:color,0,.64)
 }
 box(0,p.floor+.148,(e-L)/2,2*W-.42,.28,L+e-.231,ink,true)

}
function canopy(p,color){
 const {W,H,roof:[a,b,c,d],pillar,truck,phv,van,lorry,suv}=p
 const side=(s,z,t=1,offset=0)=>{
  const [,y,w]=p.belt(z),[,r,k]=p.upper(z)
  return [s*((w-.054)*(1-t)+k*t+offset),y*(1-t)+r*t,z]
 }
 for(const [start,end,front]of [[a,b,true],[d,c,false]]){
  const u=front?1:-1
  // Top first. Camera at the front sees the car's right-hand side on the left.
  const pane=front?phv?PHV:WINDSCREEN:phv?HIRE_REAR:REAR
  const points=truck?[end,start]:[end,p.head[front?1:p.head.length-2][0],start]
  const uv=(s,z)=>[...side(s,z),s===u?0:1,(z-end)/(start-end)]
  for(let i=1;i<points.length;i++){
   const x=points[i-1],y=points[i]
   patch(uv(u,x),uv(-u,x),uv(-u,y),uv(u,y),pane)
  }
 }
 const crown=[b,(c-b)*.44+b,c]
 for(let i=1;i<crown.length;i++){
  const u=crown[i-1],v=crown[i],cap=z=>[0,p.upper(z)[1]+(z===b||z===c?0:.038),z]
  for(const s of sides)face(side(s,u),side(s,v),cap(v),cap(u),color,0,s>0?1:.975)
 }
 const stations=[a,b,c,d,pillar,...p.head.map(t=>t[0])]
 if(!lorry)stations.push(pillar-.091)
 if(!truck)stations.push(p.doors[2],p.doors[2]-.052)
 if(!truck&&!phv)stations.push(d-(suv?.398:.392))
 const row=[...new Set(stations)].sort((u,v)=>u-v)
 for(const s of sides){
  for(let i=1;i<row.length;i++){
   const z=row[i-1],q=row[i],u=side(s,z),v=side(s,q),k=side(s,z,0),l=side(s,q,0)
   const solid=truck&&z>=pillar||(!truck&&!phv&&z>=d-.4)
   const post=!truck&&(q===pillar||q===p.doors[2])
   if(solid||post)face(u,v,l,k,post?trim:color,0,s>0?.854:.947)
   else{
    const start=q<=pillar?a:pillar,end=q<=pillar?pillar:d
    const uv=(t,h)=>[...t,(t[2]-start)/(end-start),h]
    patch(uv(u,0),uv(v,0),uv(l,1),uv(k,1),GLASS,WHITE,q<=pillar?1:.755)
    const rail=(a,b)=>[a[0]+s*.004,a[1]+b,a[2]]
    face(k,l,rail(l,.016),rail(k,.016),truck||phv?trim:chrome)
    face(u,v,rail(v,-.021),rail(u,-.021),trim)
   }
   if(q<=b||z>=c){
    const alongFront=q<=b,span=alongFront?.054:.081
    const edge=t=>[t[0]+s*.023,t[1]-.023,t[2]+(alongFront?span:-span)]
    face(u,v,edge(v),edge(u),color,0,s<0?.91:.87)
   }
  }
  const n=lorry?a+.073:truck?a+.265:a+(b-a)*.483
  const [,h,w]=p.belt(n),x=s*(w+(lorry?.196:.079)),y=h+(lorry?.387:truck?.265:.086)
  if(lorry){
   box(x,y-.201,n,.021,.351,.026,trim)
   box(s*(w+.079),y-.364,n,.245,.031,.035,trim)
   box(s*(w+.117),y-.239,n,.091,.096,.061,trim)
  }else box(s*(w+.015),y-.052,n,.196,.038,.063,trim)
  if(truck){
   box(x,y,n,.148,.256,.116,trim,true)
   wall(x,y,n+.06,.126,.212,0,WHITE,MIRROR)
   box(x,y+.021,n-.046,.136,.201,.067,trim)
  }else{
   // Taper the backs of the mirror housings and inset the silvery glass.
   box(x,y-.017,n,.182,.076,.103,trim,true)
   wall(x,y-.004,n+.055,.165,.077,0,WHITE,MIRROR)
   const edge=(t,u,h)=>[x+t*s,y+h,n+u]
   face(edge(-.098,.052,.042),edge(.091,.052,.042),edge(.063,-.057,.049),edge(-.075,-.057,.049),color)
   face(edge(-.075,-.057,.049),edge(.063,-.057,.049),edge(.09,-.071,-.004),edge(-.098,-.071,-.004),color,0,.86)
   face(edge(.091,.052,.042),edge(.063,-.057,.049),edge(.09,-.071,-.004),edge(.091,.052,-.017),color,0,.742)
   wall(x,y-.006,n-.073,.164,.012,PI,0xfff2cc)
  }
  if(suv){
   const z=(b+c)/2
   box(s*W*.657,H+.014,z,.043,.041,c-b-.177,chrome)
   for(const j of [b+.156,c-.165])box(s*W*.657,H-.019,j,.045,.073,.102,trim)
  }
 }
 if(suv||phv)box(0,H-.034,c+.073,W*1.56,.053,.198,suv?trim:color,true)
 if(van)for(let i=-2;i<=2;i++)box(i*.209,H-.009,(b+c)*.5,.047,.029,c-b-.352,color)
 if(!truck)for(const s of sides){
  face([s*.026,H-.046,c-.314],[s*.024,H-.027,c-.146],[0,H+.055,c-.164],null,color,0,.78)
  face([s*.024,H-.027,c-.146],[-s*.024,H-.027,c-.146],[0,H+.055,c-.164],null,steel)
 }
}
function detail(p,color){
 const {floor,ax,doors,W,L,suv,van,phv,lorry,truck}=p
 for(const s of sides){
  const panel=(z,b)=>{const [,y,w]=p.belt(z);return [s*(w+.009),b??y-.068,z]}
  for(let j=0;j<doors.length;j++){
   const z=doors[j],t=z+.010
   const overWheel=Math.min(...ax.map(a=>Math.abs(a-z)))<p.cut
   const bottom=overWheel?p.r+p.cut+.024:floor+.033
   face(panel(z),panel(t),panel(t,bottom),panel(z,bottom),0x354146)
   if(overWheel&&!truck){
    const x=(ax[j===0?0:1])+(j===0?1:-1)*(p.cut+.094)
    face(panel(z,bottom),panel(t,bottom),panel(x+.01,floor+.045),panel(x,floor+.045),0x354146)
   }
   if(!j)continue
   const n=truck&&j===2?doors[j-1]+.123:z-.161,[,h,w]=p.belt(n)
   const x=s*(w+.012),y=h-(truck?.121:.163)
   wall(x,y,n,.188,.048,-s*PI*.5,trim)
   box(x+.011*s,y+.005,n,.027,.027,.158,truck?trim:chrome,true)
  }
  if(!lorry){
   const start=ax[0]+p.cut+.054,end=ax[1]-p.cut-.054
   box(s*(W-.02),floor+.045,(start+end)/2,.049,.078,end-start,suv||van?trim:color,true)
   if(phv||van){
    const t=phv?.83:.21,e=phv?1.71:2.111
    face(panel(t,.873),panel(e,.873),panel(e,.851),panel(t,.851),steel)
   }
   if(van){
    for(const [z,q] of [[-.734,.404],[.602,2.145]]){
     const line=(z,y)=>{
      const [,b,w]=p.belt(z),[,t,v]=p.upper(z)
      return [s*(w-.054+(v-w+.054)*(y-b)/(t-b)+.009),y,z]
     }
     face(line(z,1.792),line(q,1.792),line(q,1.282),line(z,1.282),color,PAINT,s===1?.895:.973)
     face(line(z,1.792),line(q,1.792),line(q,1.78),line(z,1.78),steel)
     face(line(z,1.284),line(q,1.284),line(q,1.27),line(z,1.27),color)
    }
   }
  }
 }
}
// Rear tray gate, tie-down posts, latches, open floor, fuel tank and rear mudflaps.
function tray(p){
 const {W,L,ax}=p
 const a=p.end+.044,d=L-a,z=(a+L)/2
 box(0,.5,z,1.223,.24,d-.139,trim,true)
 box(0,.796,z,W*2,.126,d,steel,true)
 plane(0,.861,z,W*1.948,d-.057,0x888886)
 for(const s of sides){
  const x=s*W
  wall(x,1.079,z,d,.474,-s*PI/2,WHITE,ALUMINIUM)
  box(x*.982,1.314,z,.044,.041,d,chrome)
  box(x*.955,.937,z,.041,.297,d-.045,0x858e91)
  for(const k of [a+.041,z-.55,z+.55,L-.044]){
   box(x,.96,k,.042,.433,.056,steel)
   box(x,.847,k,.079,.049,.146,chrome)
  }
  box(x*.953,1.617,a+.036,.049,.532,.047,chrome)
  box(x*.846,.422,ax[1]+.413,.245,.502,.037,trim)
  box(x*.81,.482,.012,.255,.265,.716,s===1?steel:0x693931)
  for(const z of [-.242,.242])box(x*.816,.486,z,.267,.298,.038,ink)
  for(const y of [.448,.548])wall(x*.974,y,.012,.681,.009,-s*PI/2,trim)
  wall(x*.977,.49,-.146,.135,.044,-s*PI/2,chrome)
  wall(x*.827,.288,ax[1]+.436,.211,.014,0,0x949ba0)
 }
 for(const y of [1.362,1.614,1.889])box(0,y,a+.036,W*1.932,.035,.037,chrome)
 wall(0,1.079,L,.001+2*W,.474,0,WHITE,ALUMINIUM)
 wall(0,1.079,a,2*W,.474,0,WHITE,ALUMINIUM)
 box(0,.481,L-.052,1.48,.131,.087,steel)
}

function grille(p,color){
 const {W,L,suv,van,lorry,truck,phv,deck}=p
 const z=-L-.008
 const mask=(h,b,u,v,c,t=0)=>face([u,h,z],[-u,h,z],[-v,b,z],[v,b,z],c,t)
 if(van){
  mask(.974,.659,.478,.426,WHITE,GRILLE)
  for(const y of [.903,.721])wall(0,y,z-.005,.868,.028,PI,chrome)
  mask(.481,.316,.462,.433,WHITE,GRILLE)
 }else if(lorry){
  mask(.827,.562,.51,.496,WHITE,GRILLE)
  for(const y of [.79,.695,.6])wall(0,y,z-.005,.976,.026,PI,chrome)
  wall(0,.44,z-.009,1.553,.189,PI,color)
  for(const s of sides)wall(s*.447,.44,z-.012,.14,.071,PI,trim)
 }else if(suv){
  mask(.777,.7,.543,.388,chrome)
  mask(.432,.215,.428,.522,WHITE,GRILLE)
  wall(0,.236,z-.008,1.057,.044,PI,steel)
 }else{
  mask(deck[0]-.031,deck[0]-.112,.475,.265,trim)
  mask(phv?.61:.524,.205,phv?.394:.387,phv?.564:.583,WHITE,GRILLE)
  if(phv){
   for(const s of sides){
    face([s*.053,.661,z-.007],[s*.348,.652,z-.007],[s*.404,.592,z-.007],[s*.06,.634,z-.007],chrome)
    face([s*.405,.594,z-.007],[s*.385,.598,z-.007],[s*.551,.218,z-.007],[s*.578,.217,z-.007],chrome)
   }
  }
  wall(0,.212,z-.005,1.165,.025,PI,chrome)
 }
 for(const s of sides){
  const w=truck?.617:.593
  if(!lorry){
   const top=van?.548:phv?.578:suv?.428:.462
   face([s*(w-.034),top,z],[s*(w+.046),top+.034,z],[s*(w+.024),.247,z],[s*(w-.063),.247,z],trim)
   wall(s*w,.302,z-.005,.057,.035,PI,0xdae3d8)
  }
 }
 const y=lorry?.983:van?1.014:suv?.738:phv?.659:.609
 wall(0,y,z-.012,lorry?.227:.109,.06,PI,chrome)
 wall(0,y,z-.014,lorry?.184:.071,.036,PI,steel)
 if(phv)wall(0,y,z-.017,.047,.021,PI,0x7dc5f4)
}
function lamps(p,mode){
 const {L,W,lampY:f,tailY:t,truck,van,lorry,phv,suv}=p
 const yf=f,yr=lorry?.656:t
 const n=-L-.013,m=L+.013
 const frontR=truck?.753:.645,frontL=truck?.456:phv?.381:.251
 const rearR=lorry?.727:van?.774:.683,rearL=lorry?.384:van?.617:.314
 for(const s of sides){
  if(mode){
   if(mode===1){
    wall(s*(frontL+frontR)/2,yf,n-.015,(frontR-frontL)*.869,truck?.099:.043,PI,0xfffbe3,LIT)
    wall(s*(rearL+rearR)/2,yr+.031,m+.009,(rearR-rearL)*.962,.032,0,0xff3721,LIT)
   }else{
    wall(s*(rearL+rearR)/2,yr+.008,m+.013,(rearR-rearL)*.911,.079,0,0xff291c,LIT)
    if(van)wall(s*.695,yr,m+.014,.054,.423,0,0xff3a27,LIT)
   }
   continue
  }
  const hf=truck?lorry?.151:.123:phv?.091:suv?.067:.073
  const ht=lorry?.069:van?.231:phv?.099:suv?.064:.081
  const sweep=truck?0:.049
  face([s*frontL,yf+hf*.55,n],[s*frontR,yf+hf,n],[s*frontR,yf-hf,n],[s*(frontL+.064),yf-hf*.69,n],WHITE,LAMP)
  face([s*rearL,yr+ht*.61,m],[s*rearR,yr+ht,m],[s*rearR,yr-ht,m],[s*(rearL+.015),yr-ht*.68,m],WHITE,TAIL)
  const wrap=(isRear,outer,h,level,depth,tex)=>{
   const dir=isRear?1:-1,delta=isRear?.008:.006
   const z0=isRear?m:n,zt=(L-depth)*dir
   const edges=[L*dir,...p.lines.map(v=>v[0]).filter(z=>z*dir<L&&z*dir>zt*dir),zt].sort((a,b)=>dir*(b-a))
   let top=[s*outer,level+h,z0],base=[s*outer,level-h,z0],u=0
   for(const z of edges){
    const [,y,w]=p.belt(z),v=1-(L-Math.abs(z))/depth
    const x=s*(w+delta)
    const end=level+(isRear?0:sweep*1.67)*(1-v)
    const a=[x,Math.min(y-.026,end+h*(.89+.06*v)),z]
    const b=[x,end-h*(.94*v-.18),z]
    const d=(1-v)*.82+.14
    patch([...top,u,0],[...a,d,0],[...b,d,1],[...base,u,1],tex)
    top=a;base=b;u=d
   }
  }
  wrap(false,frontR,hf,yf,truck?.133:phv?.297:.433,LAMP)
  if(!lorry){
   wrap(true,rearR,ht,yr,truck?.108:phv?.323:.416,TAIL)
   wall(s*.552,p.floor+.112,m,.151,.024,0,0xcc3026)
  }
 }
 if(mode===2&&!lorry)wall(0,p.deck[3]+.007,L+.007,.304,.02,0,0xff4938,LIT)
}
function bonnet(p,color){
 const {L,truck,roof:[a],deck:[nose]}=p
 if(truck)return
 for(let i=1;i<p.lines.length;i++){
  const [z,y,w]=p.lines[i-1],[q,h,k]=p.lines[i]
  if(q>a)break
  for(const s of sides){
   const ridge=(x,y,z,v)=>[s*x*(.586+(z+L)*.133+v),y+.011,z]
   face(ridge(w,y,z,0),ridge(k,h,q,0),ridge(k,h,q,.088),ridge(w,y,z,.088),color,0,s===1?.91:1.058)
   face(ridge(w,y,z,.088),ridge(k,h,q,.088),ridge(k,h,q,.105),ridge(w,y,z,.105),color,0,.827)
  }
 }
 wall(0,nose-.02,-L-.018,1.102,.013,PI,color,0,.693)
}
function trimEnds(p,color,i){
 const {L,W,deck,van,lorry,phv,suv,truck,rear}=p
 bonnet(p,color);grille(p,color);lamps(p,0)
 wall(0,lorry?.438:van?.579:suv?.56:.393,-L-.036,.521,.116,PI,WHITE,-16-i*2)
 wall(0,rear,L+.034,.521,.116,0,WHITE,-17-i*2)
 if(truck)wall(lorry?.497:-.426,lorry?1.111:.952,L+.029,.193,.193,0,WHITE,STICKER)
 if(!lorry){
  wall(0,p.tailY+.005,L+.007,.694,suv?.067:.044,0,suv?0xb72128:phv?trim:chrome)
  wall(0,p.tailY+.016,L+.021,.099,.058,0,chrome)
  wall(0,p.tailY+.017,L+.024,.067,.033,0,steel)
  wall(0,p.floor+.04,L+.011,W*1.58,.068,0,trim)
  wall(0,rear-.124,L+.014,van?.91:phv?.91:suv?.782:.835,.012,0,color,0,.59)
  if(van||suv||phv){
   const [,y]=p.belt(p.roof[3]),z=p.roof[3]
   wall(.218,y+.024,z+.017,.577,.024,0,trim)
   wall(-.079,y+.028,z+.018,.049,.051,0,trim)
  }
  if(phv||van||suv)wall(0,p.tailY-.047,L+.009,.27,.023,0,trim)
  for(const s of sides){
   wall(s*.32,p.tailY-.103,L+.015,.125,.02,0,chrome)
   const edge=van?.454:phv?.453:suv?.389:.416
   face([s*.318,p.tailY-.062,L+.014],[s*.329,p.tailY-.062,L+.014],[s*edge,rear-.122,L+.014],[s*(edge-.011),rear-.122,L+.014],color,0,.52)
   if(!truck)wall(s*.528,p.floor+.053,L+.015,.119,.026,0,steel)
  }
 }
}
function shadow(p){
 // A clipped, tyre-to-tyre contact silhouette can share the opaque material.
 const k=p.W+.018,n=p.L-.119,y=.007
 plane(0,y,0,k*2,(n-.283)*2,0x333a3c)
 for(const s of sides)face([-k,y,s*(n-.283)],[k,y,s*(n-.283)],[k*.76,y,s*n],[-k*.76,y,s*n],0x3b4041)
}
function distant(p,color,i,medium){
 // Lamps and side mirrors simplify with distance. Axles remain articulated.
 const {L,W,H,end:e,roof:[a,b,c,d],deck:[f,u,v,m],lorry,truck}=p
 const shell=[[-L,f,W*.83],[a,u,W],[d,v,W],[e,m,W*.893]]
 for(let j=1;j<shell.length;j++){
  const [z,y,w]=shell[j-1],[q,h,k]=shell[j]
  for(const s of sides)face([s*w,y,z],[s*k,h,q],[s*k,p.floor,q],[s*w,p.floor,z],color,PAINT,s<0?.94:.81)
  if(j!==2)face([-w,y,z],[w,y,z],[k,h,q],[-k,h,q],color)
 }
 for(const [z,y,w] of [shell[0],shell[3]])wall(0,(y+p.floor)*.5,z,w*2,y-p.floor,0,color,PAINT)
 const top=W*(truck?.91:.774)
 plane(0,H,(b+c)*.5,top*2,c-b,color)
 for(const [z,y,q] of [[a,u,b],[d,v,c]])face([-top,H,q],[top,H,q],[W,y,z],[-W,y,z],WHITE,GLASS)
 for(const s of sides){
  face([s*top,H,b],[s*top,H,c],[s*W,v,d],[s*W,u,a],truck?color:WHITE,truck?0:GLASS,.868)
  if(truck)face([s*(top+.008),H-.021,b],[s*(top+.008),H-.021,p.pillar],[s*(W+.008),v,p.pillar],[s*(W+.008),u,a],WHITE,GLASS)
  if(medium){
   wall(s*(W+.043),u+.106,a+.37,.133,.144,-s*PI/2,trim)
   if(!truck)face([s*(top+.004),H,p.pillar-.091],[s*(top+.004),H,p.pillar],[s*(W+.007),v,p.pillar],[s*(W+.007),v,p.pillar-.091],trim)
   wall(s*.508,p.lampY,-L-.019,.344,truck?.228:.119,PI,WHITE,LAMP)
   wall(s*.548,lorry?.656:p.tailY,L+.02,.32,p.van?.333:.135,0,WHITE,TAIL)
  }else{
   wall(s*.502,p.lampY,-L-.02,.366,.121,PI,0xc4dbed)
   wall(s*.543,lorry?.656:p.tailY,L+.021,.336,.111,0,0xcb1f19)
  }
 }
 if(lorry)box(0,.914,(L+e)/2,2*W,.691,L-e,0xacb7bc)
 if(medium){
  wall(0,truck?.694:p.suv?.357:.368,-L-.018,truck?.932:.871,.307,PI,WHITE,GRILLE)
  wall(0,p.suv?.529:.405,-L-.022,.511,.111,PI,WHITE,-16-i*2)
 }else wall(0,.451,-L-.018,.893,.242,PI,trim)
 wall(0,p.rear,L+.024,.511,.111,0,WHITE,-17-i*2)
 plane(0,.007,0,1.84*W,2*L-.204,0x31373a)
}
export function prepareLocals(){
 if(fleet.length)return
 atlas=surface(1024,1024,paintAtlas,8,4)
 let index=0
 for(const [kind,p] of classes.entries()){
  shape(p)
  p.axles=makeAxles(p)
  p.smallAxles=makeAxles(p,true)
  p.running=model(()=>lamps(p,1))
  p.brakes=model(()=>lamps(p,2))
  const variants=[]
  for(const [color] of palette[kind]){
   const close=model(()=>{
    shadow(p);body(p,color);canopy(p,color);detail(p,color)
    if(p.lorry)tray(p)
    trimEnds(p,color,index)
   },batchAtlas)
   const middle=model(()=>distant(p,color,index,true),batchAtlas)
   const far=model(()=>distant(p,color,index,false),batchAtlas)
   variants.push({close,middle,far});index++
  }
  fleet.push(variants)
 }
}
export function drawLocal(id,x,y,z,h,travel,distance,brake=false,night=false,pitch=0,pose={travel,pitch},draw=onGround(x,y,z)){
 const k=Math.abs(id|0),kind=mix[k%mix.length],p=classes[kind],colors=fleet[kind]
 const car=colors[((Math.imul(k,2654435761)>>>11)%colors.length)]
 const close=distance<43,rolling=distance<101
 draw(close?car.close:rolling?car.middle:car.far,x,y,z,h,pitch)
 const dx=-S(h),dz=C(h),axles=close?p.axles:p.smallAxles
 const cp=C(pitch),sp=S(pitch),track=p.W-.0955+(close?-.013:.007)
 const base=p.ax[1]-p.ax[0]
 for(const a of p.ax){
  const wheelZ=a*cp+p.r*sp,axleX=x+dx*wheelZ,axleZ=z+dz*wheelZ,height=y+p.r*cp-a*sp
  for(let i=0;i<2;i++){
   const span=sides[i]*track
   const angle=a<0&&pose.steer?wheelAngle(pose.steer,base,span):0
   draw(axles[i],axleX+dz*span,height,axleZ-dx*span,h+angle,wheelRoll(pose,span,p.r,a<0))
  }
 }
 if(night)draw(p.running,x,y,z,h,pitch)
 if(brake)draw(p.brakes,x,y,z,h,pitch)
}
