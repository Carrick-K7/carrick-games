// Measured perimeter, simulated rooms. Local X follows the source edge,
// positive Z faces the street. The outside of every cap and every fin
// stays at or behind the original plane. Keep the old lobby UV cut.
import {face,patch,box,wall,plane,local,WHITE} from './geo.js'
import {LIT} from './render.js'
import {prepareCurtain,envelope as a} from './sg-ntu-light.js'

const {PI,hypot,atan2,floor}=Math
const rail=0x49616c,seal=0x182d37,angle=0x83989c
const pitch=3.55,sill=.78,header=.34,glaze=-.209,back=-2.169
const tall=pitch-header-sill

// Rotate the prefiltered anodised lip into the vertical. A line drawn
// separately here would flash as the pillars become subpixel at 27111.
function post(x,y,w,d,highlight){
 const l=x-w/2,r=x+w/2,far=glaze-.044
 const m=y+tall/2,b=y-tall/2
 patch([l,m,d,0,0],[r,m,d,0,1],[r,b,d,1,1],[l,b,d,1,0],a.trim,highlight?WHITE:0x637984)
 for(const s of [-1,1]){
  wall(x+s*w/2,y,(d+far)/2,d-far,tall,PI/2,highlight?angle:rail,0,s<0?.88:.61)
 }
 face([l,m,d],[r,m,d],[r,m,far],[l,m,far],angle)
}
function bay(x,w,level,index,floorY,shade){
 const base=floorY+sill,top=base+tall,mid=(base+top)/2
 const l=x-w/2,r=x+w/2,half=.5*w
 const key=(index*97+level*211+index*level*7)%113
 const lit=level>0&&((floor(index/3)*19+level*13)%17)<6
 const tone=lit?(key<40?0x97c5dc:0xffd696):(key<41?0x2d4155:0x405567)
 // Gasket, shadow line and mechanically folded aluminium spandrel.
 wall(x,floorY+.391,-.149,w,.782,0,WHITE,a.skirt,shade)
 wall(x,top+.17,-.123,w,.34,0,0xabc2c9,a.skirt,shade)
 wall(x,top+.059,-.058,w,.118,0,seal)
 plane(x,top,-.143,w,.174,0x2a3a43)
 wall(x,base-.032,-.045,w,.064,0,rail)
 plane(x,base,-.135,w,.18,0x829eaa)
 box(x,floorY+.134,-.127,w,.213,.209,seal,true)
 wall(x,floorY+.158,-.019,w-.01,.138,0,WHITE,a.trim,shade)
 wall(x,floorY+.23,-.017,w,.016,0,0xc2cfd0)
 wall(x,floorY+.009,-.148,w,.018,0,seal)
 // Enclose the reveal. Set the jamb surfaces a few millimetres inside
 // the bay so adjacent bays never share coplanar faces.
 const reach=glaze-back
 wall(x,mid,back,w-.162,tall,0,tone,a.wall)
 plane(x,base,glaze-reach*.5,w-.162,reach,0x475868,a.reveal)
 plane(x,top,glaze-reach*.5,w-.162,reach,tone,a.reveal)
 for(const s of [-1,1]){
  const u=x+s*(half-.081)
  wall(u,mid,glaze-reach*.5,reach,tall,PI/2,tone,a.reveal,s<0?.81:.58)
  wall(x+s*(half-.049),mid,glaze+.009,.098,tall,0,seal)
 }
 // The positions of the lit rooms and the blind stops match the old
 // distant material. The two panes share a thin central mullion.
 for(const side of [-1,1]){
  const q=x+side*w*.25
  if(lit){
   box(q,top-.118,-1.41,1.074,.07,.157,angle,true)
   plane(q,top-.155,-1.41,.996,.137,0xfff4d2,LIT)
   wall(q,top-.134,-1.326,.996,.035,0,0xf8ecd1,LIT)
  }
  const blind=key<38
  if(blind){
   const h=.485+(key%10)*.102+(side<0?.062:0)
   wall(q,top-.048-h/2,-.416,half-.164,h,0,lit?tone:0x667986,a.blind)
   box(q,top-.048-h,-.414,half-.136,.031,.057,angle)
  }
 }
 if(key%5===1||key%5===4){
  // Low sill cupboards. A discrete reveal makes the side wall visible
  // even at a shallow driving angle.
  box(x,base+.233,-1.809,w-.208,.466,.537,0x344951)
  plane(x,base+.47,-1.792,w-.187,.548,0x87979a)
  for(let k=-1;k<=1;k++)wall(x+k*w*.234,base+.224,-1.537,.018,.419,0,seal)
 }
 if(key%7===0||key%7===2){
  // Interior shadow shapes behind the blinds. A support, two shelves
  // and staggered file spines, all behind the worktop.
  const dir=key%7===0?1:-1
  const at=x+dir*w*.239
  for(const s of [-1,1])box(at+s*.452,base+1.061,-1.957,.039,1.096,.31,rail)
  for(const [i,h]of [.731,1.186].entries()){
   box(at,base+h,-1.948,.953,.042,.361,angle,true)
   for(let j=0;j<5;j++){
    const k=(key+17*j+29*i)%19
    if(k===2||k>15)continue
    const height=.216+k*.007
    box(at+(j-2)*.152,base+h+.023+height/2,-1.949,.134,height,.256,
     [0x2e4753,0x71868a,0xb1b8a4,0x985f46][k%4],true)
   }
  }
 }
 const u=index/29,v=level/7
 const at=(x,y,s,t)=>[x,y,glaze,u+s/29,v+t/7]
 patch(at(l,top,0,0),at(r,top,1,0),at(r,base,1,1),at(l,base,0,1),a.glass)
 // Dark fine transom, continuous glazing bar, and stepped joint.
 post(x,mid,.054,-.158,false)
 wall(x,base+.453,-.181,w,.048,0,seal)
 plane(x,base+.477,-.199,w,.036,rail)
 const fin=index%4===0
 post(l+.051,mid,.102,fin?-.006:-.053,fin)
 wall(l+.047,floorY+.39,-.069,.094,.78,0,fin?angle:rail)
 wall(l+.047,top+.17,-.042,.094,.34,0,fin?angle:rail)
}

// One construction datum instead of draping each storey across the hill.
// levelPlot in sg-world and the subsequent terrain transform apply that
// datum to the entire elevation, including the inclined street entrance.
export function curtainWall(x,z,dx,dz,height,bays,baseMap,shade){
 prepareCurtain()
 const span=hypot(dx,dz),w=span/bays,n=bays===11?0:11
 const bottom=height-6*pitch
 const v=(height-bottom)/(height+.08),l=-span/2,r=-l
 // The short wall meets the next return at just under a right angle.
 // The 6 mm vertical joint covers the deepest 306 mm profile. The
 // recesses stop at the inner faces of the 81 mm side jambs.
 const joint=n===0?.006:0
 local(x+dx*.5,0,z+dz*.5,atan2(dz,dx),()=>{
  patch([l,bottom,0,0,v],[r,bottom,0,1,v],[r,-.08,0,1,1],[l,-.08,0,0,1],baseMap,WHITE,shade)
  plane(joint/2,bottom,-.086,span-joint,.172,seal)
  for(let j=0;j<6;j++){
   const floorY=height-(j+1)*pitch
   for(let i=0;i<bays;i++){
    const gap=i===0?joint:0
    bay((i+.5)*w+l+gap/2,w-gap,j,n+i,floorY,shade)
   }
   post(r-.048,floorY+sill+tall*.5,.096,-.024,n===11)
   for(const s of [-1,1]){
    wall(s*(r-.018),floorY+pitch/2,-.153,.306,pitch,PI/2,rail)
    wall(s*(r-.029)+(s<0?joint:0),floorY+pitch/2,-.001,.058,pitch,0,angle)
   }
  }
  if(joint)wall(l+joint/2,bottom+3*pitch,0,joint,pitch*6,0,seal)
  plane(joint/2,height,-.076,span-joint,.152,0xb6c2c1)
  wall(joint/2,height-.06,-.017,span-joint,.12,0,WHITE,a.trim,.96,bays)
 })
}
