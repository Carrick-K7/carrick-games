// NTU residential buildings. The perimeters, storeys and roof types
// follow the December OSM extract. Ridge axes, rail colours, windows
// and the open-air access galleries are interpretations. See DATA.md.
import {box,local,wall,plane,face,WHITE} from './geo.js'
import {materials,surface,LIT} from './render.js'
import {rect,txt,mats} from './paint.js'
import {cell} from './sg-net.js'
import {hallWalks} from './sg-ntu-walk.js'
const {max,round,hypot,atan2}=Math
const ivory=0xf1e8d2,ink=0x284554
const palettes={
 1:[0xb6563c,0xb87556,0xf4eedf,'#43696a'],
 2:[0x9e5342,0x458778,0xfff2d5,'#38645b'],
 6:[0x635753,0x985641,0xf4e2c3,'#783d34']
}
// Block index, OSM way, hall, block and ridge runs along each wing.
// Coordinates use metres.
export const residences=[
 [42841,433828842,1,17,[[-14778,422,-14735,469,7.95]]],
 [42842,433828843,1,15,[[-14806,434,-14768,492,7.5]]],
 [79358,494471325,1,18,[
  [-14751,478,-14725,483,9.35],[-14725,481,-14727,504,10.9],
  [-14737,503,-14712,506,9.12],[-14712,504,-14713,526,10.4],
  [-14724,524,-14698,527,9.43],[-14698,525,-14700,548,10.6],
  [-14710,546,-14684,549,9.42],[-14684,540,-14688,584,9.31]]],
 [79338,494313871,2,1,[[-14900.5,184.9,-14906.7,299.8,10.5],
  [-14880.3,186.4,-14886.6,300.5,10.4],[-14904,242,-14883,243.3,17.2]]],
 [79336,494313869,2,7,[[-15068.8,107,-15067.4,174.2,11.2]]],
 [79335,494313868,2,8,[[-15089.6,124.3,-15089.4,191.3,9.64]]],
 [80746,535570088,6,32,[[-14798,149,-14829,207,10.8],[-14829,205,-14803,215,8.2]]],
 [80748,535570090,6,34,[[-14805,262,-14832,276,9.8],[-14832,275,-14827,306,10.35],
  [-14827,305,-14814,327,9],[-14824,330,-14810,323,8.4]]]
]
const plans=new WeakMap(),textures={}
function rooms(color,night){
 return surface(512,256,g=>{
  const shade=g.createLinearGradient(0,0,0,256)
  shade.addColorStop(0,night?'#322f30':'#565852')
  shade.addColorStop(.46,night?'#726554':'#ada68e')
  shade.addColorStop(1,night?'#50483d':'#bcb399')
  rect(g,shade,0,0,512,256)
  for(let i=0;i<2;i++){
   const u=i*256
   rect(g,'#433e37',u+18,59,76,189)
   rect(g,color,u+23,66,66,182)
   for(let k=0;k<6;k++)rect(g,'#29373985',u+29,74+k*5,54,2)
   rect(g,'#d0c79a',u+74,143,8,5)
   rect(g,'#ebe5cf',u+44,117,22,11)
   rect(g,'#252c2b',u+110,52,133,119)
   for(let k=0;k<3;k++){
    const x=u+115+k*42
    rect(g,night&&k!==i?'#ffdd8c':'#55727a',x,57,38,109)
    for(let j=0;j<10;j++){
     rect(g,j%3?'#27393693':'#233d3b3b',x,60+10*j,38,5)
     rect(g,'#f1f5ec88',x,66+10*j,38,2)
    }
   }
   rect(g,'#d5c7ae',u+104,171,144,6)
   rect(g,'#534e4d',u+108,177,138,4)
  }
  rect(g,'#eee4ce',0,242,512,14)
 },night?2:8)
}
export function prepareHalls(db){
 for(const w of hallWalks){
  textures[w.id]=surface(512,128,g=>{
   rect(g,'#193449',0,0,512,128)
   rect(g,w.no==='949'?'#408177':'#b03737',0,114,512,14)
   txt(g,w.no,84,56,86,'#fffde5',146,800)
   rect(g,'#b0a481',170,12,2,89)
   txt(g,w.name,339,38,32,'#fbe9bf',314,700)
   txt(g,w.no==='4'?'HALL 4':'BLOCK  '+w.no,339,82,36,'#fefef7',312,800)
  },2)
 }
 for(const [id,osm,hall,number,ridges] of residences){
  const b=db.blocks[id]
  if(!b||!b.sg?.levels)continue
  const [,trim,base,color]=palettes[hall]
  if(!textures[hall]){
   textures[hall]=rooms(color,false)
   materials[textures[hall]].night=rooms(color,true)
  }
  const sign=surface(128,128,g=>{
   rect(g,color,0,0,128,128)
   rect(g,'#f6ead4',6,6,116,116);rect(g,color,9,9,110,110)
   txt(g,'HALL  '+hall,64,27,21,'#fff3de',100)
   txt(g,String(number),64,79,77,'#ffffff',101,800)
  },2)
  plans.set(b,{hall,trim,base,sign,number,osm,ridges,tex:textures[hall]})
 }
 textures.tiles=surface(128,128,g=>{
  rect(g,'#e4dad5',0,0,128,128)
  for(let i=0;i<128;i+=8){
   rect(g,'#764a3959',i,0,3,128)
   rect(g,'#fff8e766',i+3,0,2,128)
  }
  for(let j=0;j<128;j+=16)rect(g,'#3f292556',0,j,128,2)
 })
}
export const isHall=b=>plans.has(b)
function pitched([x,z,X,Z,width],y,color,near){
 const length=hypot(X-x,Z-z),a=length/2+.2,r=width/2
 local((x+X)/2,0,(z+Z)/2,atan2(Z-z,X-x),()=>{
  for(const d of [-1,1]){
   face([-a,y,d*r],[a,y,d*r],[a,y+1.32,0],[-a,y+1.32,0],color,textures.tiles,d<0?.87:1,length/2.2,r/2.8)
   face([a*d,y,-r],[a*d,y,r],[a*d,y+1.32,0],null,ivory)
   if(near){
    box(0,y-.056,d*r,2*a,.18,.125,ivory)
    box(0,y-.128,d*r,2*a,.065,.17,ink)
   }
  }
  box(0,y+1.31,0,2*a+.05,.17,.27,color,true)
 })
}

function gallery(length,height,levels,end,plan,near){
 const {tex,hall,trim,base,sign}=plan
 const e=height/levels,n=max(1,round(length/3.65)),bay=length/n
 if(end||length<2.8){
  wall(0,height/2,0,length,height,0,base)
  if(near&&length>4.4){
   box(0,height*.5,.08,1.76,height,.155,trim)
   for(let i=0;i<levels;i++){
    box(0,e*(i+.58),.17,1.5,1.04,.08,ink)
    for(let j=-3;j<=3;j++)box(0,e*(i+.58)+j*.131,.25,1.59,.06,.225,ivory)
   }
   wall(0,height-.96,.478,1.59,1.59,0,WHITE,sign)
  }
  return
 }
 wall(0,height*.5,0,length,height,0,WHITE,tex,.96,n*.5,levels)
 if(!near)return
 const width=hall===6?.63:.88
 for(let j=0;j<n+1;j++){
  const x=j*bay-length*.5
  box(x,height/2,width-.1,.174,height,.21,base)
  if(j%3===0)box(x+.17,height/2,width+.036,.076,height,.094,0x666c67)
 }
 for(let i=0;i<levels;i++){
  const y=e*i
  box(0,y+.09,width/2,length+.09,.18,width+.23,base)
  box(0,y+.17,width+.12,length+.08,.075,.075,trim)
  if(i){
   if(hall===6)box(0,y+.62,width-.02,length,.87,.132,trim)
   else{
    box(0,y+.375,width-.036,length,.39,.108,base)
    for(let j=0;j<3;j++)box(0,y+.68+j*.194,width,length,.055,.05,trim)
    for(let j=0;j<n;j++)box((j+.5)*bay-length*.5,y+.77,width,.055,.68,.065,trim)
   }
   box(0,y+1.127,width,length,.062,.115,ink)
  }
  if(length>8)for(let x=0;x<n;x+=2)plane((x+.59)*bay-length*.5,y+e-.09,width/2,1.27,.094,0xfff1cf,LIT)
 }
 box(0,height-.065,width*.46,length+.16,.23,width+.24,base)
 if(length>=17){
  const x=hall===2?length*.025:length*.31
  for(const dx of [-1,1])box(x+dx*2.17,1.48,1.56,.22,2.96,.23,trim)
  box(x,2.8,.97,5.25,.21,2.26,base,true)
  box(x,2.86,2.07,5.26,.24,.12,trim)
  wall(x,2.79,2.18,1.16,1.16,0,WHITE,sign)
  plane(x,.16,1.39,4.66,1.54,0xc3b6a0)
 }
}

export function residence(b,near,roof){
 const plan=plans.get(b)
 if(!plan)return false
 const {hall,ridges}=plan,a=b[3],height=b[1]*.1-1.25
 let winding=0
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2)winding+=a[j]*a[i+1]-a[j+1]*a[i]
 const side=winding>0?-1:1
 // +Z in each local frame faces out from the corresponding perimeter.
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  const dx=(a[i]-a[j])*side,dz=(a[i+1]-a[j+1])*side,L=hypot(dx,dz)
  if(L<.08)continue
  const end=L<9.8&&hall!==6
  local((a[i]+a[j])/2,0,(a[i+1]+a[j+1])/2,atan2(dz,dx),()=>gallery(L,height,b.sg.levels,end,plan,near))
 }
 const color=palettes[hall][0]
 roof(a,b[4],height-.06,color)
 for(const ridge of ridges)pitched(ridge,height,color,near)
 return true
}

const grove=[
 [-14719,490,8.6,9],[-14729.5,478.6,7.6,1],[-14746,450,10.4,10],
 [-14870,201,10,4],[-14870,216,8.8,5],[-14869,232,9.1,10],
 [-14873,258,7.2,2],[-14874,274,9.2,8],[-14871,287,8.3,11],
 [-14835,254,9.4,11],[-14835,238,8.8,9],[-14834,224,9.3,8],
 [-14969,142,9.4,1],[-14979,145,7.7,2],[-14991,145,9.4,10],
 [-15005,141,9.5,3],[-15018,136,8.4,8],[-15029,133,10.7,4],
 [-15040,136,9.8,9],[-15055,141,7.4,10],[-14944,149,6.8,4],
 [-14811,684,7,11],[-14803,680,7.7,5],[-14834,692,8.5,6]
]
export function hallTile(o,tree){
 const key=cell(o.x,o.z)
 for(const p of grove)if(cell(...p)===key)tree(...p)
 for(const w of hallWalks){
  const {x,z,h,path}=w
  if(key!==cell(x,z))continue
  for(let i=2;i<path.length;i++){
   const [a,b]=path[i-1],[c,d]=path[i],l=hypot(c-a,d-b)
   local((a+c)/2,0,(b+d)/2,atan2(d-b,c-a),()=>{
    plane(0,.056,0,l+.37,2.13,WHITE,mats.pave,l/3.2,.74)
    for(const k of [-1,1])plane(0,.062,k, l+.09,.11,0x8b9089)
    // Ribbed step nosings and warning pads on the short side approaches.
    if(w.id==='27281'&&i===5||w.id==='27291'&&i===5||w.id==='27311'&&i===6){
     for(let j=0;j<l-.3;j+=.36)plane(j-l*.5+.18,.066,0,.055,1.89,0xa79574)
     for(const sign of [-1,1])plane((l/2-.2)*sign,.071,0,.31,1.93,0xe4b248)
    }
   })
  }
  local(x,0,z,h,()=>{
   plane(0,.103,.15,4.92,3.99,0xe2dfd0,mats.pave,1.62,1.38)
   box(0,1.38,-1.35,3.58,2.76,.34,ink)
   for(const s of [-1,1]){
    box(s*.725,1.35,-1.12,1.4,2.46,.074,0x5a8188)
    box(s*.176,1.23,-1.027,.064,.65,.094,ivory)
    box(s*.72,1.83,-1.06,1.42,.074,.063,ivory)
    box(s*2.17,1.48,.86,.23,2.96,.24,ivory,true)
    box(s*2.17,.39,.86,.26,.78,.26,ink)
   }
   box(0,3.04,-.26,4.98,.32,3.76,ink,true)
   plane(0,2.86,.36,1.9,.17,0xfff8d9,LIT)
   box(0,3.21,1.59,3.86,.96,.115,ink)
   wall(0,3.21,1.66,3.81,.93,0,WHITE,textures[w.id])
  })
 }
}

// Five-storey residences on the southbound loop. Preserve the existing
// drive-through openings under the buildings. Add the upper gallery to
// the long wings and let it follow the short facets of Hall 4's corners.
export const southHomes=[[34000,322643975],[86333,648970210],[86334,648970211]]
const south=new WeakMap()
export function prepareSouth(db){
 for(const [id] of southHomes){
  const maple=id===34000,sign=surface(512,128,g=>{
   rect(g,maple?'#6a3428':'#2c4b52',0,0,512,128)
   rect(g,'#d89f63',0,0,512,9)
   txt(g,maple?'MAPLE':'HALL  4',256,56,75,'#fff7d2',473,800)
   txt(g,maple?'RESIDENCES':'NANYANG',256,105,33,'#f6eedc',474,600)
  },2)
  south.set(db.blocks[id],{maple,sign})
 }
}
export function southFront(b,near){
 const p=south.get(b)
 if(!p)return
 const {maple,sign}=p
 const H=b[1]*.1,h=H/5,a=b[3],accent=maple?0x98513b:0x738e87,trim=maple?0xe2c9a2:0xf4eddf
 let sum=0
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2)sum+=a[j]*a[i+1]-a[j+1]*a[i]
 const side=sum>0?-1:1
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  const dx=(a[i]-a[j])*side,dz=(a[i+1]-a[j+1])*side,l=hypot(dx,dz)
  if(l<.24)continue
  local(a[j]+dx*.5*side,0,a[j+1]+dz*.5*side,atan2(dz,dx),()=>{
   const n=Math.max(1,round(l/3.38)),step=l/n
   const depth=maple?.93:.73
   box(0,H+.13,.32,l+.35,.32,.93,accent,true)
   for(let k=2;k<5;k++){
    const y=k*h
    box(0,y+.097,depth*.5,l+.24,.22,depth+.22,trim,true)
    box(0,y+.42,depth,l+.14,.53,.085,accent)
    if(!near)continue
    box(0,y+1.14,depth,l+.2,.089,.094,ink)
    box(0,y+.914,depth,l+.2,.06,.061,trim)
    if(l>2.9){
     for(let j=0;j<n;j++){
      const u=(j+.5)*step-l*.5
      box(u,y+.918,depth,.06,.54,.062,trim)
      if(maple&&j%3===2){
       for(let r=-2;r<=2;r++)box(u+r*.32,y+h*.58,depth,.086,h*.86,.22,trim)
      }else if((k+j)%3===0)plane(u,y+h-.026,depth*.5,.94,.094,0xfff1cf,LIT)
     }
    }
   }
   if(near&&l>2.5)for(let i=0;i<=n;i++){
    const u=i*step-l*.5
    box(u,3.5*h,depth-.09,.19,3*h,.31,trim)
   }
   if(l>30&&dx>0){
    const u=maple?l*.23:-l*.19
    box(u,H*.74,depth+.1,5.7,2,.16,ink)
    wall(u,H*.74,depth+.21,5.6,1.4,0,WHITE,sign)
   }
  })
 }
}
