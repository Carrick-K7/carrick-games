// Two self-contained, walkable community markets. Dimensions in metres.
// Reported departments and checkouts inform the first design. Both plans are simulations.
import {model,box,wall,plane,face,local,pole,PI,T,C,S,WHITE} from './geo.js'
import {draw,surface,LIT} from './render.js'
import {products,selection} from './catalog.js'
import {shelfRow,counterItem,foodFace,roundedFood,register,registerTop} from './groceries.js'
const rooms=[[20,25,4.85],[23.5,24,-6.6]].map(([w,d,x])=>({
 w,d,spawn:[x,d/2-1.6,0],exit:[x,d/2-.1],displays:[],obstacles:[],zones:[{x,z:d/2-.3,name:'出口'}]
}))
const meshes=[],inks=new Map(),blue='#0054ac',gold='#ffc226',steel=0x293943,oak=0xc48a4c
const tex=(key,w,h,fn,flags=2)=>{
 if(!inks.has(key)){
  const scale=key.startsWith('0')||key==='ceiling'||key==='mall'||key==='slats'||key.startsWith('wm') ? .5 : 1
  inks.set(key,surface(w*scale,h*scale,g=>{g.scale(scale,scale);fn(g,w,h)},flags))
 }
 return inks.get(key)
}
const rect=(g,c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
function type(g,t,x,y,s,color='#fff',width=512,align='center'){
 g.font='bold '+s+'px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'
 g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(t,x,y,width)
}
function grad(g,a,b,c,w,h=0){
 const q=g.createLinearGradient(0,0,w,h)
 q.addColorStop(0,a);q.addColorStop(.48,b);q.addColorStop(1,c);return q
}
function spark(g,x,y,r){
 g.save();g.translate(x,y);g.lineWidth=r*.22;g.strokeStyle=gold;g.lineCap='round'
 for(let j=0;j<6;j++){g.rotate(PI/3);g.beginPath();g.moveTo(0,r*.39);g.lineTo(0,r*.91);g.stroke()}
 g.restore()
}
function brand(name=''){
 return tex('wm'+name,512,128,g=>{
  rect(g,blue,0,0,512,128)
  type(g,'Walmart',name?142:208,62,name?58:82,'#fff',name?250:348);spark(g,name?303:432,64,name?30:42)
  if(name)type(g,name,422,64,38,'#fff',137)
 })
}
function sign(name,sub='',col=blue,fg='#ffffff'){
 return tex(name+sub+col+fg,512,128,g=>{
  rect(g,col,0,0,512,128)
  type(g,name,256,sub?45:62,sub?58:74,fg,476)
  if(sub)type(g,sub,256,99,24,fg,477)
 })
}
let seed=123423
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const sample=a=>a[Math.floor(rand()*a.length)]
const textBoard=(x,y,z,w,h,a,t)=>wall(x,y,z,w,h,a,WHITE,t)
function board(x,y,z,w,h,t){
 textBoard(x,y,z+.011,w,h,0,t);textBoard(x,y,z-.011,w,h,PI,t)
 box(x,y,z,w+.015,h+.015,.018,steel,true)
}
function ceilingSign(x,z,name,sub,col=blue,w=2.1,y=2.57){
 for(let s of [-1,1])pole(x+s*w*.37,(y+3.74)/2,z,.011,3.74-y,steel,4)
 board(x,y,z,w,.55,sign(name,sub,col))
}
function hanging(x,z,n,name,sub){
 const t=tex('aisle'+n+name,512,128,g=>{
  rect(g,blue,0,0,512,128);type(g,('0'+n).slice(-2),81,61,84,gold,122)
  rect(g,'#a9c7ea',161,22,2,84);type(g,name,329,45,52,'#fff',300);type(g,sub,329,98,24,'#e6f2ff',313)
 })
 for(let s of [-1,1])pole(x+s*.73,3.11,z,.009,1.47,steel,4)
 board(x,2.46,z,1.94,.5,t)
}
const glass=()=>tex('glass',128,128,(g,w,h)=>{
 let v=g.createLinearGradient(0,0,128,57)
 for(let [i,c] of [[0,'#94e0fa2c'],[.42,'#f7ffff35'],[.43,'#ffffff60'],[.47,'#ffffff54'],[.48,'#a7e3ee1f'],[1,'#90cad139']])v.addColorStop(i,c)
 rect(g,v,0,0,w,h)
},6)
function slats(){
 return tex('slats',256,128,(g,w,h)=>{
  rect(g,'#805339',0,0,w,h)
  for(let k=0;k<w;k+=16){rect(g,sample(['#b4855b','#ad7d55','#c88f58','#bb895d']),k,0,13,h);rect(g,'#f5c682',k,0,2,h)}
 })
}
function fresh(x,y,z,r,item){
 const kind=item.id-48,start=rand()*T
 const h=r*(kind===3?.82:kind===7?1.06:.96)
 roundedFood(item,x,y,z,r,h,r,start,.15,.93+rand()*.13)
 if(kind===0||kind===2||kind===4||kind===3){
  const p=[x,y+.89*h,z],q=[x+r*C(start)*.48,y+1.22*h,z+r*S(start)*.48]
  face(p,[x+.01,y+.91*h,z],q,null,0x574623)
  face(p,[x+.039*C(start+.73),y+1.118*h,z+.039*S(start+.73)],[x+.081*C(start+.3),y+1.12*h,z+.081*S(start+.3)],q,0x569328)
 }
}
function tag(item){
 return tex('sku-'+item.id,256,128,g=>{
  rect(g,'#102937',0,0,256,128);rect(g,'#f9fbf6',4,4,248,120)
  rect(g,'#ffcd25',4,55,248,69)
  if(item.brand==='沃集鲜'){
   rect(g,'#075638',5,5,67,48)
   type(g,'沃集鲜',38,30,21,'#fff',63)
   type(g,item.name,160,30,25,'#122922',170)
  }else type(g,item.title,128,30,28,'#132737',228)
  type(g,'¥'+item.price,16,91,62,'#17222f',133,'left')
  type(g,item.unit,242,96,23,'#32312b',87,'right')
 })
}
function doorPanel(w,d,name){
 const t=tex('mall',512,256,g=>{
  rect(g,grad(g,'#c8dcd9','#f5fbf5','#a4b4ad',0,256),0,0,512,256)
  for(let i=0;i<6;i++){
   let x=i*100;rect(g,'#526678',x,57,78,125);rect(g,'#839cac',x+4,61,70,117)
   rect(g,'#edeee9',x-5,52,92,17);rect(g,'#687788',x+35,68,3,110)
   rect(g,'#effdff',x+20,29,67,4);rect(g,'#8b8d8c39',x+20,192,67,52)
  }
  rect(g,'#00499c',0,109,512,16);for(let x=0;x<512;x+=95){type(g,'Walmart',x+35,116,13,'#fff',59);spark(g,x+73,117,6)}
 })
 textBoard(0,1.27,0,w,2.54,PI,t)
 for(let j=-2;j<=2;j++)box(j*w/4,1.27,-.045,.06,2.56,.08,0x839299)
 box(0,2.63,-.055,w+.14,.18,.17,0x455668,true)
 textBoard(0,2.98,-.059,w+.14,.56,PI,brand(name))
 box(0,2.29,-.105,1.12,.31,.09,steel)
 textBoard(0,2.29,-.152,1.10,.30,PI,sign('↑ 出口   EXIT','','#00845e'))
 plane(0,.004,-.62,w,1.18,0x31465b)
}
function market(index){
 const room=rooms[index],{w,d,spawn,zones,obstacles}=room,X=w/2,Z=d/2,s=index?-1:1
 const zone=(x,z,name)=>zones.push({x,z,name})
 let fl
 const floor=tex('floor'+index,1024,1024,(g,a,b)=>{
  fl=g;g.scale(a/w,b/d);g.translate(X,Z)
  rect(g,'#adb2af',-X,-Z,w,d)
  for(let x=-X;x<X;x+=.8)for(let z=-Z;z<Z;z+=.8)rect(g,sample(['#dededa','#e6e6e1','#e4e4df','#dfe0de','#e3e3de']),x+.008,z+.008,.784,.784)
  for(let x=-X+1.15;x<X;x+=2.6){
   for(let i=.38;i>0;i-=.054)rect(g,'#fff2',x-i/2,-Z,i,d)
   for(let z=-Z+.7;z<Z;z+=2.1)rect(g,'#ffffff77',x-.048,z,.096,1.64)
  }
  for(let n=0;n<12500;n++)rect(g,n%2?'#fff3':'#867f751a',rand()*w-X,rand()*d-Z,.025,.025)
 })
 function footprint(x,z,a,b,h=.45){
  obstacles.push([x,z,a,b])
  for(let k=8;k>0;k--){
   let c=k*h/8;rect(fl,'#1623370d',x-a/2-c,z-b/2-c,a+c*2,b+c*2)
  }
  rect(fl,'#0002',x-a/2-.04,z-b/2-.04,a+.08,b+.08)
 }
 plane(0,0,0,w,d,WHITE,floor)
 for(let [x,z,len,a] of [[0,-Z,w,0],[X,0,d,PI/2],[0,Z,w,PI],[-X,0,d,-PI/2]]){
  local(x,0,z,a,()=>{
   wall(0,2,0,len,4,0,0xefeee8)
   wall(0,.08,.01,len,.16,0,0x76828b)
   wall(0,3.48,.01,len,.16,0,0x0753a1)
   wall(0,3.34,.01,len,.05,0,0xffc533)
   for(let k=0;k<=len;k+=1.2)wall(k-len*.5,1.65,.002,.01,3.3,0,0xd4d9d7)
  })
 }
 local(spawn[0],0,Z-.08,0,()=>doorPanel(3.8,d,index?'海达和成':'华创里'))
 const ceiling=tex('ceiling',256,256,g=>{
  rect(g,'#c0c6c7',0,0,256,256)
  for(let j=0;j<4;j++)for(let i=0;i<4;i++)rect(g,sample(['#eeede8','#e4e7e3','#eaeae4']),i*64+1,j*64+1,62,62)
  for(let j=0;j<16;j++)rect(g,'#7c8281',11,73+j*3,42,1.5)
 })
 plane(0,3.94,0,w,d,WHITE,ceiling,w/3,d/3)
 for(let x=-X+1.15;x<X;x+=2.6){
  box(x,3.78,0,.21,.075,d,0x9ba4a5,true)
  for(let z=-Z+1.06;z<Z;z+=2.1)plane(x,3.737,z,.18,1.98,WHITE,LIT)
 }
 for(let z=-Z+2.3;z<Z;z+=5.25){
  box(0,3.86,z,w,.13,.18,0xced3d4,true)
  box(0,3.685,z-.34,w,.053,.062,0xb9483b,true)
 }


 // One record per facing. Register the exact world-space shelf plane for picking.
 function display(item,x,z,a,u,y,v,w,h,yaw=0){
  register(room,item,x+C(a)*u-S(a)*v,y,z+S(a)*u+C(a)*v,w,h,a+yaw)
 }
 function rack(x,z,len,a,name,sub,cold=false,high=1.56,n=5){
  const depth=cold?.93:1.04
  footprint(x,z,a?depth:len,a?len:depth)
  zone(x,z,name)
  local(x,0,z,a,()=>{
   box(0,.1,0,len-.05,.2,depth-.06,steel);box(0,.19,0,len,.10,depth,0x808683)
   box(0,high*.5,cold?-.415:0,len,high,.08,0x343738)
   const modules=Math.max(1,Math.round(len/1.08)),bw=len/modules,dy=(high-.19)/n
   for(let j=0;j<n;j++){
    const y=.205+j*dy
    box(0,y,0,len,.033,depth,0xc1c7c7)
    for(const side of cold?[1]:[-1,1]){
     const angle=side>0?0:PI
     wall(0,y,side*(depth/2+.006),len,.055,angle,0x334556)
     for(let k=0;k<modules;k++){
      const px=-len/2+bw*(k+.5)
      const pz=side*(depth/2-(cold?.114:.048)-rand()*.012)
      const offset=k*2+Math.floor(j/2)+index+(side<0?1:0)
      for(let half=0;half<2;half++){
       const item=selection(name,offset+half)
       const u=px+(half-.5)*bw*.49,span=bw*.5-.036
       if(!item.w){
        const n=item.id===39?2:3
        box(u,y+.032,pz-.104,span,.026,.235,steel)
        for(let m=0;m<n;m++){
         const w=span/n
         const cx=u+w*(m+.5-n/2)
         counterItem(item,cx,y+.045,pz-.098,w*.96,.15,.118)
         foodFace(item,cx,y+.049,pz-.015,w*.91,.092)
        }
       }else shelfRow(item,u,y+.019,pz,angle,span,dy-.039,depth*.41)
       textBoard(u,y-.002,side*(depth/2+.013),.155,.0775,angle,tag(item))
       display(item,x,z,a,u,y+dy*.5-.018,pz,bw*.5,dy-.012,angle)
       display(item,x,z,a,u,y,side*(depth/2+.014),.168,.088,angle)
      }
     }
    }
   }
   for(let k=0;k<=modules;k++){
    let px=-len/2+bw*k;box(px,high/2,0,.028,high,depth*.95,0x808e91)
    if(cold){
     box(px,high*.5,.457,.055,high,.067,steel)
     if(k<modules){
      textBoard(px+bw/2,high*.5+.1,.466,bw-.05,high-.2,0,glass())
      box(px+bw-.107,1.04,.514,.032,.56,.048,0x44565e)
      box(px+.06,high*.5+.08,.329,.026,high-.22,.02,0xfffdd8)
     }
    }
   }
   if(cold){
    box(0,high+.203,0,len,.406,depth+.04,steel,true)
    for(let k=0;k<modules;k++)box(-len/2+bw*(k+.5),high+.021,.5,bw-.05,.046,.03,0xfffbe2)
    textBoard(0,high+.21,.503,Math.min(len-.06,1.75),.373,0,sign(name,sub,'#293943'))
   }else{
    for(let side of [-1,1]){
     const px=(len*.5+.022)*side
     textBoard(px,high*.5,0,depth*.94,high,side>0?-PI/2:PI/2,slats())
     for(let j=0;j<4;j++){
      const a1=side>0?-PI/2:PI/2,ry=.28+j*.30
      box(px+.075*side,ry,0,.185,.046,depth-.02,steel)
      for(let k=0;k<2;k++){
       const pos=(k-.5)*depth*.48,item=selection(name,j*2+k+index)
       shelfRow(item,px+.159*side,ry+.024,pos,a1,depth*.46,.245,.154)
       textBoard(px+.177*side,ry,pos,.173,.086,a1,tag(item))
       display(item,x,z,a,px+.169*side,ry+.101,pos,depth*.49,.3,a1)
      }
     }
    }
   }
  })
 }
 const sidePos=s*(X-.52)
 rack(sidePos,-2.47,5.54,s*PI/2,'冷藏乳品','DAIRY',true,2.08,6)
 rack(sidePos,-8.08,5.48,s*PI/2,'冷冻食品','FROZEN',true,2.08,5)
 rack(-sidePos,-5.51,7.86,-s*PI/2,'饮品','BEVERAGES',true,2.08,6)
 rack(-sidePos,2.24,6.32,-s*PI/2,'休闲零食','SNACKS',true,2.08,6)
 rack(-sidePos,8.71,5.56,-s*PI/2,'酒水','DRINKS',true,2.08,5)
 rack(-s*(X*.53),-Z+.59,6.51,0,'酸奶与甜品','YOGURT',true,2.12,6)
 function island(x,z,len,n,name,sub,angle=PI/2){
  rack(x,z,len,angle,name,sub,false)
  hanging(x,z+(angle?len/2:.12),n,name,sub)
 }
 if(!index){
  island(-5.82,-4.78,5.22,3,'咖啡茶饮','COFFEE & TEA')
  island(-2.64,-4.78,5.22,2,'饼干点心','BISCUITS')
  island(.55,-4.78,5.22,1,'米面粮油','PANTRY')
 }else{
  island(4.5,-5.69,7.7,1,'咖啡茶饮','COFFEE & TEA',0)
  island(4.5,-2.65,7.7,2,'米面粮油','PANTRY',0)
  island(-2.54,-4.25,5.55,3,'休闲零食','SNACKS')
 }
 // Kitchens: a real prep space behind a glazed counter with ovens and open trays.
 function kitchen(x,z,a,len,kind,name,sub){
  let depth=2.94,roast=kind===0,bakery=kind===1
  footprint(x,z,a?depth:len,a?len:depth)
  zone(x,z,name)
  local(x,0,z,a,()=>{
   box(0,1.1,-1.39,len,2.2,.095,0xced3cc)
   box(0,.49,-.95,len,.92,.73,0xa3adaa)
   box(0,.94,-.925,len,.073,.84,0xe0e4db)
   for(let u of [-1,1]){
    box((len/2-.043)*u,1.24,0,.08,2.47,depth,0x414b51)
    textBoard((len/2+.002)*u,1.42,.28,1.62,.5,u===1?-PI/2:PI/2,sign(name,sub,bakery?'#984d26':roast?'#b53825':'#005679'))
   }
   let b=roast?0x9c3322:bakery?0xab5729:0x1f6380
   box(0,2.61,0,len,.57,depth+.03,b,true)
   box(0,3.14,0,len,.53,depth,0xe1e0cf,true)
   for(let j=-2;j<=2;j++){
    let r=len/5-.07,u=j*len/5
    box(u,1.512,-1.113,r,1.115,.45,steel);box(u,2.018,-.838,r-.10,.062,.069,0x98a4a8)
    for(let k=0;k<4;k++){
     let y=1.092+.24*k
     const item=selection(name,j+2)
     const count=Math.round(r/(bakery?.22:.31))
     for(let n=0;n<count;n++)foodFace(item,u+((n+.5)/count-.5)*(r-.1),y-.078,-.857,(r-.1)/count-.014,.158)
     box(u,y-.097,-.84,r-.057,.03,.105,0xb2b7b0)
    }
    box(u,2.253,.878,r,.052,.12,0xfff2ca)
    box(u+len*.099,1.35,1.37,.025,1.92,.03,0x889194)
    textBoard(u,1.59,1.39,r+.07,1.45,0,glass())
   }
   box(0,.414,1.011,len-.12,.822,.813,steel)
   wall(0,.444,1.423,len-.13,.71,0,WHITE,slats(),1,len/1.43)
   box(0,.851,.995,len,.085,.93,0xd3d4c5)
   box(0,1.56,1.377,len,.058,.067,0x596467)
   textBoard(0,2.602,1.495,Math.min(len-.05,2.18),.54,0,sign(name,sub,roast?'#9c3322':bakery?'#ab5729':'#1f6380'))
   if(roast){
    box(0,1.903,.493,len,.04,.04,0x778184)
    for(let k=-4;k<=4;k++){
     let u=k*len/10
     pole(u,1.77,.497,.012,.24,steel,4)
     foodFace(products[61],u,1.262,.49,.33,.58,-.2)
     foodFace(products[61],u,1.262,.538,.33,.58,.16)
     display(products[61],x,z,a,u,1.551,.56,.38,.61)
    }
   }
   for(let k=0;k<5;k++){
    let u=(k-2)*len/5
    box(u,.924,.966,len*.19,.082,.69,0x3b4144)
    const item=selection(name,k),count=bakery?5:3
    for(let col=0;col<count;col++)for(let row=0;row<(bakery?3:2);row++){
     const width=len*.185/count,front=bakery?.21:.316
     const tx=u+(col-(count-1)*.5)*width,tz=1.293-(row+.5)*front
     counterItem(item,tx,.97,tz,width*.94,front*.95,bakery?.13:item.id>=42?.067:.224)
    }
    textBoard(u,.836,1.495,.405,.2025,0,tag(item))
    display(item,x,z,a,u,.836,1.496,.426,.222)
    display(item,x,z,a,u,1.056,1.26,len*.2,.286)
    registerTop(room,item,x+C(a)*u-S(a)*.976,bakery?1.056:1.035,z+S(a)*u+C(a)*.976,len*.2,.675,a)
    display(item,x,z,a,u,1.622,-.846,len*.2,1.21)
   }
  })
 }
 let kx=s*(X-1.54)
 kitchen(kx,Z-3.23,s*PI/2,5.97,0,'烧腊坊','ROAST & DELI')
 kitchen(kx,(Z-6.22+.59)/2,s*PI/2,Z-6.83,1,'沃集鲜烘焙','FRESH BAKERY')
 kitchen(s*4.13,-Z+1.56,0,8.45,2,'鲜肉海产','MEAT & SEAFOOD')
 // Low islands of pastries and fresh produce.
 function tray(x,z,len,dep,color=oak,h=.82){
  footprint(x,z,len,dep,.58)
  box(x,.17,z,len-.19,.26,dep-.19,steel);box(x,h/2+.08,z,len,h-.16,dep,color)
  for(let u of [-1,1]){
   wall(x,h/2+.094,z+u*(dep/2+.005),len,h-.26,0,WHITE,slats(),1,len*.7)
   wall(x+u*(len/2+.005),h/2+.094,z,dep,h-.26,PI/2,WHITE,slats(),1,dep*.7)
  }
  box(x,h,z,len+.054,.07,dep+.054,steel)
 }
 let bx=s*(X-7.88)
 tray(bx,5.84,1.52,3.54,oak,.9);zone(bx,5.84,'现烤面包')
 ceilingSign(bx,7.08,'沃集鲜烘焙','每日现烤   ·   5 / 7 / 10 元','#006844',2.15,2.43)
 for(let j=-2;j<=2;j++){
  let pz=5.84+j*.69
  for(let n of [-1,1]){
   let px=bx+n*.37
   box(px,.973,pz,.7,.08,.664,0x764327)
   box(px,1.014,pz,.682,.006,.654,0xf2deb7)
   for(let f of [-1,1]){
    box(px+f*.342,1.032,pz,.014,.052,.659,0x9b5d30)
    box(px,1.032,pz+f*.323,.689,.052,.014,0x9b5d30)
   }
   const item=n<0&&j===-2?products[37]:selection('沃集鲜烘焙',n>0?j+2:2-j)
   const rows=item.id===36||item.id===37?2:3
   for(let a=0;a<rows;a++)for(let b=0;b<rows;b++){
    const u=px+(a+.5-rows/2)*.656/rows,v=pz+(b+.5-rows/2)*.634/rows
    counterItem(item,u,1.017,v,.61/rows,.608/rows,item.id===36?.212:.142,(n>0?-PI/2:PI/2)+rand()*.12-.06)
   }
   const angle=n>0?-PI/2:PI/2
   textBoard(bx+n*.797,.998,pz,.297,.149,angle,tag(item))
   register(room,item,bx+n*.797,.998,pz,.327,.174,angle)
   register(room,item,bx+n*.685,1.066,pz,.69,.155,angle)
   registerTop(room,item,px,1.102,pz,.734,.685)
  }
 }
 const produceList=products.slice(48,60)
 function produce(x,z,len,label,ids,sub){
  tray(x,z,len,1.69)
  zone(x,z,label)
  const cols=Math.round(len/.926),cw=len/cols
  for(let j=0;j<cols;j++){
   let cx=x+(j+.5)*cw-len/2
   for(let side of [-1,1]){
    const cz=z+side*.401,which=ids[(j+(side>0?0:2))%ids.length],item=produceList[which]
    box(cx,.868,cz,cw-.02,.088,.779,0x354437)
    let m=Math.ceil(cw/.2)
    for(let u=0;u<m;u++)for(let v=-1.5;v<2;v++){
     let r=.092+rand()*.013,dx=(u+.5-m*.5)*cw/m,dz=v*.182
     fresh(cx+dx+rand()*.016,.972+.048*(1-Math.abs(v))+rand()*.043,cz+dz,r,item)
    }
    textBoard(cx,.858,z+side*.893,.268,.133,side>0?0:PI,tag(item))
    register(room,item,cx,.858,z+side*.893,.29,.158,side>0?0:PI)
    register(room,item,cx,.998,z+side*.754,cw,.22,side>0?0:PI)
    registerTop(room,item,cx,1.076,cz,cw,.8)
   }
   pole(cx,1.191,z,.009,.66,steel,5)
   box(cx,1.47,z,.403,.209,.018,steel)
   for(const side of [-1,1]){
    const item=produceList[ids[(j+(side>0?0:2))%ids.length]]
    textBoard(cx,1.47,z+side*.012,.396,.198,side>0?0:PI,tag(item))
    register(room,item,cx,1.47,z+side*.012,.405,.21,side>0?0:PI)
   }
  }
  ceilingSign(x,z,label,sub,'#19734f',1.9)
 }
 produce(-s*(X-5.71),3.86,index?5.33:4.55,'时令水果',[0,1,2,3,6,7],'FRESH FRUIT')
 produce(-s*(X-5.71),.67,index?5.33:4.55,'新鲜蔬菜',[4,5,8,9,10,11],'VEGETABLES')
 // Low open chiller by the bakery. Both faces carry milk and juice.
 const dx=s*(X-7.93),dz=.67
 tray(dx,dz,2.14,1.08,0x206149,.59)
 zone(dx,dz,'沃集鲜冷饮')
 for(let t=0;t<3;t++){
  const y=.643+t*.288
  box(dx,y,dz,2.13,.035,1.09,0xf3f6e9)
  for(let side of [-1,1]){
   const a=side>0?0:PI
   wall(dx,y,dz+.55*side,2.134,.064,a,0x106844,LIT)
   for(let j=0;j<4;j++){
    const item=products[[[17,66,67,68],[71,19,65,64],[16,16,64,65]][t][j]],tx=dx+s*(j-1.5)*.525
    shelfRow(item,tx,y+.02,dz+side*.506,a,.51,.243,.38)
    textBoard(tx,y,dz+.555*side,.188,.094,a,tag(item))
    register(room,item,tx,y+.103,dz+.509*side,.52,.268,a)
    register(room,item,tx,y,dz+.559*side,.199,.105,a)
   }
  }
 }
 ceilingSign(dx,dz,'沃集鲜','MARKETSIDE  ·  鲜奶果汁','#076944',2.04,2.51)


 // Wrapped bouquets at the entrance, self-service tills and inspection notice.
 const fx=s*(X-7.87),fz=Z-2.42
 zone(fx,fz,'鲜花');tray(fx,fz,1.55,1.12,oak,.61)
 for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++){
  const x=fx+i*.293,z=fz+.32*j
  pole(x,.824,z,.106,.378,0x234533,7,1.22)
  pole(x,1.056,z,.068,.32,0xdcb882,6,1.95)
  if(Math.abs(i)<2){
   for(const a of [0,PI/2])foodFace(products[60],x,.925,z,.402,.493,a+.5*rand())
  }else{
   for(let k=0;k<7;k++){
    const a=k*T/7,xx=x+C(a)*.109,zz=z+S(a)*.109
    face([x,1.16,z],[x+.18*C(a),1.39,z+.18*S(a)],[xx-.037,1.128,zz-.047],null,0x417135)
    foodFace(products[i<0?62:63],xx,1.18+rand()*.137,zz,.137,.129,a-PI/2)
   }
  }
 }
 for(let i of [-1,0,1]){
  const item=products[i===0?60:i===1?63:62],x=fx+i*.541
  board(x,1.61,fz,.42,.21,tag(item))
  for(const a of [0,PI]){
   register(room,item,x,1.216,fz+.41*C(a),.54,.45,a)
   register(room,item,x,1.61,fz+.011*C(a),.421,.212,a)
  }
  pole(x,1.24,fz,.012,.65,steel)
 }
 for(const a of [PI/2,-PI/2])register(room,products[a>0?62:63],fx-.71*S(a),1.2,fz,1.09,.61,a)
 const scan=tex('screen',256,256,g=>{
  rect(g,'#f5f7fc',0,0,256,256);rect(g,blue,0,0,256,47);type(g,'Walmart',76,21,26,'#fff',139);spark(g,152,22,13)
  type(g,'自助收银',128,81,33,blue);type(g,'请扫描商品条码',128,122,19,'#23485b')
  for(let n=0;n<40;n++)rect(g,rand()>.25?'#354151':'#fff',60+n*3.4,140,3,43)
  rect(g,gold,34,202,188,37);type(g,'开始结账',128,220,20,'#163248')
 })
 const tillX=-s*(X-7.605)
 zone(tillX,Z-3.7,'自助收银')
 ceilingSign(tillX,Z-4.65,'自助收银','SELF CHECKOUT',blue,2.78)
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  let x=tillX+i*2.07,z=Z-3.37+j*1.97
  footprint(x,z,1.06,.684,.328)
  box(x,.47,z,1,.9,.615,0xe0e4df)
  box(x,.08,z,1.03,.07,.64,steel)
  box(x,.926,z,1.087,.072,.68,0x253343)
  box(x+.272,.978,z,.443,.054,.57,0x788d99)
  box(x-.23,.967,z-.132,.307,.037,.263,0xc5dedf)
  box(x-.23,1.173,z+.18,.12,.566,.094,steel)
  box(x-.23,1.346,z+.118,.47,.406,.087,0x172630)
  box(x-.23,1.346,z+.168,.071,.41,.05,steel)
  textBoard(x-.23,1.35,z+.065,.438,.371,PI,scan)
  wall(x,.626,z+.312,.94,.27,0,WHITE,brand())
  pole(x+.286,1.37,z+.185,.017,.934,steel,5)
  board(x+.286,1.887,z+.185,.341,.174,sign('0'+(5+i+3*j),'',blue))
  box(x+.286,2.003,z+.185,.113,.054,.078,0x4cfd9e)
  box(x+.31,.506,z-.317,.26,.61,.016,0xc2cbc6)
  box(x+.31,.723,z-.331,.17,.029,.023,0x354659)
  for(let line=0;line<4;line++)box(x+.31,.362+line*.032,z-.332,.173,.008,.009,0x6d7882)
  box(x-.235,.726,z-.327,.32,.125,.05,0x344349)
  box(x-.235,.72,z-.367,.19,.046,.024,0xf5f5f3)
  box(x-.247,1.087,z+.039,.126,.06,.068,0x232831)
  box(x-.247,1.08,z,.069,.028,.018,0xe84541)
 }
 const inspection=tex('inspection',512,256,g=>{
  rect(g,'#e8ebed',0,0,512,256);rect(g,blue,0,0,512,53);type(g,'食品安全检测 · 公示栏',256,24,32)
  for(let k=0;k<4;k++){
   let x=9+k*126;rect(g,'white',x,62,116,186)
   for(let l=0;l<12;l++)rect(g,l?'#adb3b9':'#42526b',x+9,78+l*12,94,2)
   type(g,'合格',x+82,221,14,'#008050')
  }
 })
 textBoard(-s*(X-3.61),1.76,Z-.048,2.91,1.465,PI,inspection)
 textBoard(s*(X-1.95),1.84,Z-.04,2.9,.85,PI,brand())
 textBoard(-s*1.37,2,Z-.045,3.65,.93,PI,sign('谢谢惠顾','THANK YOU FOR VISITING',blue))
 // A freestanding branded sign between refrigerated cases and the produce zone.
 let banner=tex('market'+index,512,128,g=>{
  rect(g,blue,0,0,512,128);spark(g,57,63,37);type(g,'沃尔玛社区店',302,46,55,'white',373)
  type(g,index?'海达和成店   ·   SHENZHEN':'华创里店   ·   SHENZHEN',295,98,22,'#dfebff',361)
 })
 let sx=s*(X-5.12)
 board(sx,2.71,2.86,2.94,.733,banner)
 for(let p of [-1,1])pole(sx+p*1.156,3.23,2.86,.012,1.263,steel)
}
export function prepareShops(index){
 for(const i of index==null?[0,1]:[index]){
  if(meshes[i])continue
  seed=123423+7919*i
  meshes[i]=model(()=>market(i),batch=>{
  // Keep the interior lit at all hours, independent of sky settings.
  if(batch.has(0)){
   const solid=batch.get(0)
   if(batch.has(LIT))for(let n of batch.get(LIT))solid.push(n)
   batch.delete(0);batch.set(LIT,solid)
  }
 })
 }
}
export function drawShop(i){draw(meshes[i])}
export function shopLayout(i){return rooms[i]}
export const shopParts=i=>meshes[i]
