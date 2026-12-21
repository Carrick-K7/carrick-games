// Original QBZ-191 exterior for Carrick's hand rig. Local art coordinates,
// opaque shapes only. The joint names drive the game and rack animations.
import {Sculpt,TAU,sin,cos} from './mesh.mjs'
export function qbz191(level){
 const g=new Sculpt('gear13_'+level,level),fine=level===2,sides=[-1,1]
 const steel=0x434c55,rim=0x727b80,gunmetal=0x323a40,shadow=0x12181b,
  polymer=0x303337,raised=0x464a4b,black=0x202529,white=0xc3c6b6
 const uv=([x,y,z],n)=>Math.abs(n[2])>.85?[x*.006,y*.005]:[z*.0035+x*.001,(y+.5*x)*.006]
 const use=(c,m='blued')=>g.use(m,c,uv)
 const box=(c,x,y,z,w,h,d,r=1,rx=0,m)=>use(c,m).box(x,y,z,w,h,d,r,[rx,0,0])
 const plate=(c,outline,w,x=0,b=2,m)=>use(c,m).panel(0,x,w,outline.map(([z,y])=>[y,z]),b)
 const pipe=(c,path,r,n=fine?16:8,m)=>use(c,m).tube(path,r,n)
 const pin=(c,s,x,y,z,r,d,n=fine?18:8)=>pipe(c,[[s*x,y,z],[s*(x+d),y,z]],r,n)
 const stud=(s,x,y,z,r=4)=>{
  pin(black,s,x-1,y,z,r+1,2.2)
  pin(steel,s,x+.8,y,z,r,1.8)
  if(fine)pin(shadow,s,x+2.4,y,z,r*.54,.54,6)
 }
 const skin=(c,rows,m='shellac',e=.46)=>{
  use(c,m).loft(rows.map(([z,t,b,w])=>[z,0,-(t+b)/2,w,(t-b)/2]),fine?24:12,e,null,([x,z,y])=>[x,-y,z])
 }
 const ring=(c,x,y,z,r,thick,arc=1)=>{
  const count=fine?32:16
  pipe(c,Array.from({length:count+1},(_,i)=>{
   const a=(i/count-.5)*TAU*arc-Math.PI/2
   return [x+cos(a)*r,y+sin(a)*r,z]
  }),thick,fine?8:5)
 }

 // A stepped upper with a thin highlight at the seam of the polymer lower.
 skin(steel,[[-215,42,4,19],[-209,53,-1,24],[-189,54,-3,24],[38,54,-3,24],[52,47,3,23],[60,39,11,19]],'blued',.33)
 plate(polymer,[[-203,2],[43,2],[45,-17],[23,-26],[1,-27],[-24,-19],[-75,-19],[-91,-48],[-180,-59],[-199,-34]],46,0,3,'shellac')
 box(black,0,1,-79,48,3,241,1)
 plate(raised,[[-197,-5],[-83,-4],[-92,-46],[-186,-53]],53,0,3,'shellac')
 plate(black,[[-188,-49],[-89,-42],[-90,-51],[-186,-59]],55,0,2,'shellac')
 box(black,0,51,-81,43,7,282,2)
 for(const s of sides){
  plate(gunmetal,[[-202,47],[43,47],[36,41],[-196,41]],3,s*22,1)
  plate(raised,[[-85,-5],[33,-5],[24,-18],[-67,-18]],4,s*22,1,'shellac')
  stud(s,24,8,21,5);stud(s,25,8,-193)
  pin(shadow,s,22,-10,-26,9,5);pin(steel,s,26,-10,-26,7,3)
  box(black,s*29,-13,-14,6,9,29,2,.19)
  if(fine){
   box(rim,s*32,-12,-17,.8,1.3,12,.2,.19)
   for(let i=0;i<3;i++)box(i===0?0xc05039:white,s*24.4,0,-36+10*i,1,2,3,.25,0,'painted')
   for(const z of [-61,-170])stud(s,24,36,z,2.7)
   for(let j=0;j<4;j++)box(black,26*s,-17,-56+j*3,2,7,1,.4)
  }
 }
 // Contrasting right-side recess and a separate moving surface.
 plate(shadow,[[-174,32],[-157,36],[-15,36],[-6,29],[-14,12],[-167,12]],3,24,1)
 box(gunmetal,26,10,-115,6,5,111,1)
 g.joint('action')
 box(0x626a6c,26.3,24,-125,2,17,83,.9)
 box(black,28,26,-92,4,13,22,2)
 pin(gunmetal,1,28,26,-92,5.3,19)
 box(steel,49,26,-91,11,14,20,4)
 if(fine)for(let i=0;i<4;i++)box(black,54.4,26,-97+i*4,1,10,1,.4)
 g.joint('body')
 plate(black,[[-76,38],[35,38],[33,23],[-59,21]],3,-24,1.3)
 box(gunmetal,-25,29,-17,3,8,89,1)
 pin(steel,-1,25,29,-56,5,8)
 plate(gunmetal,[[-197,23],[-108,23],[-100,14],[-196,10]],2,-24,1)
 // Pale, stencilled rack lettering on the left face.
 if(fine){
  const letters={
   Q:['01110','10001','10001','10001','10101','10010','01101'],
   B:['11110','10001','10001','11110','10001','10001','11110'],
   Z:['11111','00001','00010','00100','01000','10000','11111'],
   '-':['00000','00000','00000','01110','00000','00000','00000'],
   1:['00100','01100','00100','00100','00100','00100','01110'],
   9:['01110','10001','10001','01111','00001','00010','11100']
  }
  for(const [i,letter]of Array.from('QBZ-191').entries()){
   for(const [j,row]of letters[letter].entries())for(const m of row.matchAll(/1+/g)){
    const n=m[0].length
    box(0x9fa8a7,-24.5,36.6-j*1.42,-148+i*9+(m.index+n/2)*1.38,.65,1.43,n*1.38,0,0,'painted')
   }
  }
  for(let j=0;j<2;j++)for(let i=0;i<14;i++)box(rim,-27,-20-j*4,-114-i*2.6,.9,2.1,1+(i%3)*.32,0,0,'painted')
 }
 // Recessed trigger and loop, angled grip with a palm swell.
 pipe(gunmetal,[[0,-13,-77],[0,-41,-70],[0,-54,-60],[0,-55,-24],[0,-45,-12],[0,-17,-9]],5.1)
 g.joint('trigger')
 pipe(black,[[0,-15,-36],[0,-27,-37],[0,-38,-34],[0,-45,-40]],[6,5,3.6,2.4])
 g.joint('body')
 plate(polymer,[[-29,-15],[25,-15],[18,-44],[28,-88],[51,-140],[46,-151],[-3,-154],[-16,-96],[-33,-61],[-12,-42]],42,0,6,'shellac')
 plate(black,[[-6,-143],[47,-137],[52,-146],[46,-155],[-4,-157]],46,0,2,'rubber')
 for(const s of sides){
  plate(black,[[-19,-61],[9,-45],[17,-66],[37,-132],[5,-137],[-6,-98]],4,20*s,1.6,'rubber')
  if(fine)for(let j=0;j<17;j++)box(raised,22*s,-68-j*3.9,-3+j*1.34,1.7,1.8,23,.5,.2,'shellac')
 }

 // Collapsible stock silhouette. The triangular opening is real negative space.
 pipe(gunmetal,[[0,21,36],[0,21,73],[0,21,181]],[20,21,19])
 box(black,0,1,113,23,13,103,3)
 skin(polymer,[[115,36,1,22],[123,44,-6,27],[148,45,-8,28],[270,45,-8,29],[291,41,-16,28]],'shellac',.56)
 plate(polymer,[[125,8],[162,8],[273,-73],[273,-91],[236,-77],[136,-14]],38,0,4,'shellac')
 plate(polymer,[[235,14],[290,32],[297,-90],[277,-104],[255,-89]],48,0,4,'shellac')
 plate(black,[[280,40],[299,41],[306,29],[306,-99],[291,-107],[275,-102]],51,0,4,'rubber')
 for(const s of sides){
  plate(raised,[[131,35],[275,35],[281,17],[153,14],[133,19]],6,s*27.5,1.5,'shellac')
  plate(black,[[134,-1],[186,-3],[181,-11],[147,-15]],6,s*20,2)
  pin(black,s,21,-32,263,10,6);pin(steel,s,27,-32,263,7,1.5);pin(shadow,s,28,-32,263,5,1)
  if(fine){
   plate(shadow,[[145,25],[258,26],[268,22],[158,21]],1,s*30.55,.25)
   for(let j=0;j<5;j++)box(raised,s*13,0,79+7*j,2,5,3,.5)
   for(let j=0;j<15;j++)box(raised,25.4*s,-92+j*8.8,297,2,2.8,13,.6)
   stud(s,19,-19,161,3.5)
  }
 }

 // Deep curved ribbed magazine, built as one animated piece with its base shoe.
 g.joint('pack')
 const curve=t=>-137-9*t-45*t*t
 const rib=(start,end,offset,s,x,c,width)=>{
  const count=fine?11:5
  pipe(c,Array.from({length:count+1},(_,j)=>{
   const t=start+(end-start)*j/count
   return [s*x,-23-177*t,curve(t)+offset]
  }),width,fine?7:5,'shellac')
 }
 use(0x34383a,'shellac').loft(Array.from({length:fine?20:9},(_,i)=>{
  const t=1-i/(fine?19:8)
  return [-23-177*t,0,curve(t),19.5,38,.32]
 }),fine?24:12)
 for(const s of sides){
  for(const shift of [-31,29])rib(.14,.96,shift,s,18,black,2.6)
  for(const shift of [-19,-3,13]){
   if(fine)rib(.2,.94,shift-2,s,19.4,shadow,2.7)
   rib(.2,.94,shift,s,19.8,raised,2.15)
  }
  for(const t of [.29,.66,.92])box(polymer,20*s,-23-177*t,curve(t),3,7,68,1,.12+t*.16,'shellac')
 }
 plate(black,[[-232,-187],[-155,-205],[-153,-217],[-234,-199]],45,0,2,'rubber')
 g.joint('body')

 // Long, chamfered fore-end with a row of recessed vents and a stepped top spine.
 skin(polymer,[[-465,42,1,26],[-456,49,-9,32],[-428,49,-13,34],[-254,49,-13,34],[-220,48,-11,32],[-198,47,-5,25]],'shellac',.47)
 box(black,0,51,-321,43,8,248,2)
 for(const s of sides){
  plate(raised,[[-453,32],[-444,41],[-236,41],[-214,31],[-220,23],[-445,23]],7,32*s,1.5,'shellac')
  for(let i=0;i<7;i++){
   const z=-438+i*30
   plate(shadow,[[z,27],[z+3,37],[z+23,37],[z+19,27]],2,35.4*s,fine?.6:0)
   if(fine)box(rim,36.4*s,27.6,z+9,.7,1,17,.25)
  }
  for(let i=0;i<5;i++){
   const z=-441+i*45
   box(black,33*s,11,z+15,4,11,37,3,0,'shellac')
   if(fine)box(shadow,35*s,11,z+15,1,7,31,.45)
  }
  for(const z of [-448,-220])stud(s,31,22,z,4)
  if(fine)for(let i=0;i<18;i++)box(raised,s*28,-4,-424+10*i,3,8,4,1,.32,'shellac')
 }
 box(black,0,-11,-341,31,7,193,1)
 box(gunmetal,0,54,-190,30,7,471,1)
 for(let i=0;i<46;i++){
  const z=-417+i*10
  if(fine)use(steel).panel(2,z,6.8,[[-15,55],[-18,58],[-15,62],[15,62],[18,58],[15,55]],.55)
  else box(steel,0,59,z,34,6,6.6,0)
 }

 // Barrel and replaceable cosmetic muzzle cap.
 pipe(gunmetal,[[0,23,-597],[0,23,-549],[0,23,-531],[0,23,-456]],[10,10,12,13])
 for(const z of [-478,-586])pipe(steel,[[0,23,z-5],[0,23,z+5]],15)
 g.joint('cap')
 pipe(black,[[0,23,-639],[0,23,-625],[0,23,-592]],[15,16,14])
 for(const z of [-634,-607,-596])pipe(steel,[[0,23,z-2],[0,23,z+2]],16.4)
 pipe(shadow,[[0,23,-640],[0,23,-639]],11)
 if(fine)for(let j=0;j<6;j++){
  const a=j*TAU/6
  box(shadow,15*sin(a),23+15*cos(a),-620,5,4,18,.9)
 }
 // Folding sight set. Keep the centre ray clear on both detail levels.
 g.joint('irons')
 plate(gunmetal,[[-493,15],[-491,58],[-474,75],[-456,61],[-449,20]],23)
 box(steel,0,68,-474,32,11,17,2)
 for(const s of sides){
  pipe(gunmetal,[[s*12,68,-474],[s*19,82,-474],[s*15,98,-474]],3.4)
  stud(s,12,48,-476)
 }
 box(black,0,78.65,-474,3.8,12.9,5,.4)
 box(0xffca74,0,83,-471.3,2.25,2.9,.9,.25,0,'painted')
 box(gunmetal,0,65,10,39,9,40,1)
 for(const s of sides){
  plate(steel,[[-7,65],[-6,72],[10,82],[24,72],[27,65]],9,s*14,1.5)
  pin(black,s,17,72,11,7.5,8)
 }
 box(black,0,72,8,15,12,9,2)
 ring(black,0,86,8,11.5,2.65)
 if(fine)ring(rim,0,86,10.32,11.5,.46)
 return g
}
