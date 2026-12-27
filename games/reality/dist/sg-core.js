// Singapore River and Raffles Place. Horizontal geometry derived from © OpenStreetMap
// contributors (ODbL, https://www.openstreetmap.org/copyright). Dimensions in metres.
// Fullerton ways 46595395, 407926378, 407926385. Cavenagh way 534684103.
// References: URA conservation portal 071-fltbdg, The Fullerton Heritage,
// UOB "Reaching for the Sky" and CTBUH building records 2512, 2578, 3210 & 2336.
import {PI,C,S,WHITE,face,wall,box,pole,plane,local,blob} from './geo.js'
import {rect,txt,palms,mats,trees} from './paint.js'
import {surface,materials,LIT} from './render.js'
import {db,cell,inside} from './sg-net.js'
import {streetFacade} from './sg-streets.js'

const blockMap=new WeakMap()
const cream=0xeae4d9,ledge=0xfff7e7,grey=0xb3ada2,bronze=0x524538,steel=0x72828b
const tex={}
function pair(w,h,fn){
 const id=surface(w,h,(g,w,h)=>fn(g,w,h,false))
 materials[id].night=surface(w,h,(g,w,h)=>fn(g,w,h,true),2)
 return id
}
function plaque(name,color,bg,size=86){
 return surface(512,128,(g,w,h)=>{
  if(bg)rect(g,bg,0,0,w,h)
  txt(g,name,w/2,h*.47,size,color,w*.95,800)
 },2)
}
// One bay per repeat. Recessed French windows, fanlights, rusticated granite
// courses, dentils and a short cast-iron rail beneath the upper row.
function stone(g,w,h,dark){
 const r=(c,x,y,a,b)=>rect(g,c,x,y,a,b)
 const plaster=dark?'#c48b53':'#cbc5ba',light=dark?'#ffda93':'#fffbed'
 const wash=g.createLinearGradient(0,0,w,0)
 ;(dark?['#4c3522','#ffca7e','#ffe7a6','#ffca7e','#553120']:['#a59f96','#dad6ce','#efe9db','#dcd7c9','#9c9a92']).forEach((c,i)=>wash.addColorStop(i/4,c))
 r(wash,0,0,w,h)
 for(let j=0;j<h;j+=14){
  r('#4b382726',0,j,w,1)
  r('#fff8d92c',0,j+1,w,1)
  if(j>=390)r('#433a3466',0,j,w,2)
 }
 for(const [y,a,width]of [[12,49,49],[100,74,55],[190,81,55],[284,78,55],[409,102,65]]){
  const x=(w-width)*.5
  r('#5f513d78',x-6,y-4,width+13,a+13)
  r(plaster,x-6,y-7,width+12,a+13)
  r(light,x-5,y-5,width+10,a+10)
  r(dark?'#523428':'#61574e',x-2,y-2,width+4,a+5)
  const pane=g.createLinearGradient(0,y,0,y+a)
  pane.addColorStop(0,dark?'#6f4a37':'#7c939e')
  pane.addColorStop(1,dark?'#ffc580':'#2e4149')
  r(pane,x,y,width,a)
  for(let k=1;k<5;k++)r(light,x+width*k/5-1,y,2,a)
  for(let k=1;k<4;k++)r(light,x,y+a*k/4,width,k===1?3:1)
  r('#281c1977',x,y,width,6)
  r(light,x-9,y+a+4,width+18,4)
  if(y===284){
   for(let k=0;k<18;k++)r('#372f2a',x-5+k*4,y+a-13,1.5,17)
   r('#302c28',x-8,y+a-14,width+16,3)
  }
 }
 for(const y of [0,70,83,380,393]){
  r('#50433277',0,y,w,10);r(light,0,y,w,4);r(plaster,0,y+3,w,3)
 }
 for(let x=0;x<128;x+=10)r(light,x,75,6,5)
}
function office(style){
 const [spandrel,glass,frame,bar]=[
  ['#d0cbc0','#53626c','#dad7d0',.26],['#d7d9dd','#305674','#bdcbd4',.48],
  ['#977875','#2d555b','#886e67',.23],['#788b9a','#5584a2','#bccdd4',.13],
  ['#d3cdc0','#405467','#e4e1d9',.38],['#b28d81','#43525b','#cbada1',.25]
 ][style]
 return pair(128,512,(g,w,h,dark)=>{
  const r=(c,x,y,a,b)=>rect(g,c,x,y,a,b)
  r(dark?'#283248':spandrel,0,0,w,h)
  for(let i=0;i<8;i++)for(let j=0;j<4;j++){
   const x=j*32,y=i*64,a=Math.floor(64*(1-bar)),q=Math.abs(S(34.71*i+j*(376.18+i)))
   r(dark?q<.52?(q<.3?'#efc584':'#ebeee6'):'#122339':glass,x,y,32,a)
   r(dark?'#000f2c66':'#d2f4ff22',x,y,q*30,a)
   r(dark?'#0d152052':'#23334148',x,y,32,4)
   r(dark?'#24354b':frame,x,y,style===0||style===4?8:style===1?1:3,a)
   r('#1d1f3477',x,y+a,32,2)
   r('#ffffff4c',x,y+62,32,2)
  }
 })
}
function paint(){
 if(tex.bay)return
 tex.bay=pair(128,512,stone)
 tex.court=surface(128,128,g=>{
  rect(g,'#ab4933',0,0,128,128)
  for(let i=0;i<128;i+=5)rect(g,'#e6aa6a65',i,0,2,128)
  for(let j=0;j<128;j+=12)rect(g,'#4b1d2166',0,j,128,2)
  rect(g,'#5e3830',31,12,66,102);rect(g,'#ede7d6',35,15,57,95)
  rect(g,'#374f5b',40,19,47,87);rect(g,'#fcf7ed',62,19,4,88)
  for(let j=40;j<100;j+=22)rect(g,'#ede7d6',40,j,47,3)
 })
 tex.flag=surface(128,64,(g,w,h)=>{
  rect(g,'#e42e37',0,0,w,h/2);rect(g,'white',0,h/2,w,h/2)
  const circle=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,PI*2);g.fill()}
  circle(21,16,12,'white');circle(26,16,11,'#e42e37')
  for(let i=0;i<5;i++)circle(29+7*S(i*1.257),16-7*C(i*1.257),1.83,'white')
 })
 tex.label=plaque('THE FULLERTON HOTEL','#b57e32',null,83)
 tex.may=plaque('Maybank','#1b1b1b','#ffbc13',92)
 tex.land=plaque('SINGAPORE LAND TOWER','#e6eef2','#304656',66)
 tex.one=plaque('ONE FULLERTON','#f7eee0','#544942',78)
 tex.uob=plaque('UOB','#1a3c70','#d4d8d7',105)
 tex.china=plaque('中 国 银 行','#8d2027','#ddd9c9')
 tex.glass=Array.from({length:6},(_,i)=>office(i))
}
function edge(a,draw){
 // Standardise ring winding so the positive local Z points out of each facade.
 let area=0
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2)area+=a[j]*a[i+1]-a[j+1]*a[i]
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  const x=(a[i]+a[j])*.5,z=(a[i+1]+a[j+1])*.5
  const u=a[i]-a[j],v=a[i+1]-a[j+1],w=Math.hypot(u,v)
  if(w>.02)local(x,0,z,Math.atan2(v,u)+(area>0?PI:0),()=>draw(w,.84+(u*.09-v*.12)*(area>0?1:-1)/w,x,z))
 }
}
function roof(a,h,c,t){
 const p=i=>[a[i*2],h,a[i*2+1]]
 if(t)for(let i=0;i<t.length;i+=3)face(p(t[i]),p(t[i+1]),p(t[i+2]),null,c)
 else for(let i=2;i<a.length/2;i++)face(p(0),p(i-1),p(i),null,c)
}
function band(w,y,h,d,col){box(0,y,d*.42,w+.22,h,d,col,true)}
function colonnade(w,shade,near,z){
 const count=Math.max(1,Math.round(w/5.72)),bay=w/count
 wall(0,11.6,0,w,23.4,0,WHITE,tex.bay,shade,count)
 band(w,18.95,.72,1.98,cream)
 band(w,5.8,.55,1.76,grey)
 if(w<4.2)return
 if(near){
  band(w,18.48,.22,1.85,grey);band(w,19.42,.23,2.16,ledge)
  band(w,6.21,.24,2.02,ledge);band(w,23.18,.29,1.03,cream)
 }
 for(let j=0;j<=count;j++){
  const a=(j-count/2)*(w-.96)/count,corner=j===0||j===count
  if(corner||!near)box(a,12.31,.76,corner?1.26:.92,12.62,1.49,cream)
  else{
   pole(a,12.38,1.09,.68,11.91,ledge,11,.81)
   pole(a,17.97,1.09,.56,.48,cream,10,1.36)
   box(a,18.29,1.09,1.55,.24,1.51,ledge)
   box(a,6.66,1.09,1.49,.71,1.52,cream)
  }
  if(near){
   box(a,2.73,.36,1.29,5.56,.87,0xcfc8bb)
   box(a,.32,.39,1.54,.65,1.14,grey)
   box(a,21.26,.19,.73,3.42,.52,cream)
   if(j<count&&bay>3.5){
    box(a+bay*.5,6.57,.83,2.85,.45,.84,bronze)
    box(a+bay*.5,6.88,.82,2.63,.34,.77,0x425837)
    wall(a+bay*.5,6.96,1.21,1.22,.15,0,0xbe4948)
   }
  }
 }
 if(w>17&&z>7110){
  box(0,19.97,1.17,w,.94,1.16,cream);wall(0,19.97,1.77,w*.91,1.07,0,WHITE,tex.label)
  for(const a of [-7,-4.4,4.4,7]){
   pole(a,8.22,1.85,.054,6.1,steel)
   wall(a+.75,10.32,1.85,1.54,1.01,0,WHITE,tex.flag)
  }
 }
}
function hotel(b,near){
 // The square outside the main entrance. Keep paving below every drivable way.
 local(3682.55,0,7115.5,-.198,()=>{
  plane(0,.007,4,51,39,0xffe8d0,mats.pave,12,10)
  plane(0,.009,5.5,26,12,0xcbbbb0,mats.pave,6,3)
  plane(0,.012,4,23,8,0xfce2c9,mats.pave,5,2)
  if(near){
   pole(0,.11,14,3.31,.3,grey,16,1)
   pole(0,.37,14,3.11,.42,0x5c7636,16,.91)
   for(let j=0;j<18;j++)blob(2.54*C(j*.349),.62,14+2.54*S(j*.349),.53,.22,.5,0xcc3536,5,2)
   pole(0,1.44,14,1.12,2.11,0xc69954,12,.85)
   pole(0,3.38,14,.16,2.32,bronze)
   blob(0,4.59,14,1.63,1.71,1.57,0x658146,8,4)
  }
 })
 // The east extension on the ground outline is the terrace, not part of the hotel roof.
 const shell=[3640.7,7052.2,3640.5,7037.7,3665.7,6995.7,3671.3,6989.4,3689.7,6989.9,3698.2,6994.9,3698.3,6999.6,3700.8,7000.2,3698.3,7103.2,3695.7,7103.4,3695.3,7108.5,3691.6,7108.6,3692.5,7113.5,3672.6,7117.5,3671.7,7112.5,3667.7,7113.4,3661.7,7100.3,3659,7101.5,3641.1,7061.9,3644.9,7059.7]
 roof(shell,23.31,0xb9b1a6)
 edge(shell,(w,s,x,z)=>colonnade(w,s,near,z))
 const top=[3645,7048,3645,7038,3669,6999,3688,6999,3694.3,7004,3692,7099,3689,7105,3671.5,7108]
 roof(top,30,0xafa99e)
 edge(top,(w,s)=>{
  const n=Math.max(1,Math.round(w/5.55))
  wall(0,26.59,0,w,6.81,0,WHITE,tex.bay,s,n,0.32)
  face([-w/2,26.15,.03],[w/2,26.15,.03],[w/2,23.28,4.6],[-w/2,23.28,4.6],WHITE,tex.court,s,n)
  band(w,29.85,.53,.54,cream)
  if(w>85)wall(0,29.37,.62,27,2.14,0,WHITE,tex.label)
 })
 local(3675.25,0,7051.65,-.014,()=>{
  box(0,32,0,9.73,4.15,19.9,0x475965)
  for(let k=-4;k<=4;k++)box(0,32,k*2.42,10.22,4.2,.25,cream)
  box(0,34.17,0,10.22,.41,20.3,cream)
  for(let k=-1;k<=1;k++)pole(0,35,k*6.74,4,1.81,ledge,8,.1)
 })
 // Paired riverfront lanterns at the north end.
 for(const x of [3673.4,3687.8]){
  box(x,24.35,6991.1,4.7,2.8,4.6,cream)
  box(x,26.02,6991.1,5.65,.59,5.6,ledge)
  pole(x,26.99,6991.1,3.51,1.41,steel,4,.04)
 }
 local(3699.65,0,7048,.024,()=>{
  box(8,.19,0,18,.39,43,0xb3a998)
  for(const k of [-1,1]){
   const z=k*6.39
   for(const d of [-1,1])for(const a of [3,14])pole(a,2.71,z+d*6.11,.103,4.79,cream)
   const p=[8.5,7.02,z],corners=[[2,5,z-6.4],[15,5,z-6.4],[15,5,z+6.4],[2,5,z+6.4]]
   corners.forEach((v,i)=>face(v,corners[(i+1)%4],p,null,ledge,0,.77+.07*i))
  }
  if(near)for(const k of [-1,1])for(let j=0;j<4;j++){
   const x=10+j%2*4,z=k*(17.5+j*7)
   pole(x,4,z,.15,8,0x705643,6,.68)
   for(let l=0;l<2;l++)wall(x,5,z,9.58,10,l*PI*.5+j,WHITE,palms[j%2])
  }
 })
 // Glass fan over the porte-cochere, facing Fullerton Square.
 local(3682.55,0,7115.5,-.198,()=>{
  for(let i=0;i<12;i++){
   const x=i-6,y=x+1,z=u=>9-u*u*.095
   face([x*2,5.9,0],[y*2,5.9,0],[y*2,5.25,z(y)],[x*2,5.25,z(x)],i%2?0x718a8c:0x93a5a5)
   box(2*x,5.32,z(x),.15,.19,.21,steel)
  }
  for(const x of [-7,7])pole(x,2.69,6.94,.15,5.24,steel)
  wall(0,2.55,.08,5.16,5.1,0,0x312e28)
  for(let i=-1;i<=1;i++)wall(i*1.49,2.47,.19,1.39,4.87,0,0x43555b)
  for(const x of [-2.51,2.51])pole(x,2.55,.57,.22,5.1,bronze)
  box(0,5.11,.56,5.43,.39,.46,bronze)
  wall(0,5.14,.84,5.25,.43,0,WHITE,tex.label)
  for(const x of [-4.6,4.6])if(near){
   pole(x,1.1,2.6,.5,2.16,0xb99351,9,1.57)
   blob(x,2.44,2.6,1.01,1.13,1.07,0x436541,6,3)
  }
 })
}

export function prepareCore(){
 paint()
 for(const b of db.blocks){
  if(b[7]||b[5]<3300||b[5]>3800||b[6]<7000||b[6]>7450)continue
  const name=b.sg?.name
  const draw=name==='The Fullerton Hotel'?hotel:
   name==='One Fullerton'?oneFullerton:
   name==='Singapore Land Tower'?landTower:
   Math.hypot(b[5]-3650.325,b[6]-7009.15)<.22?gallery:
   Object.hasOwn(towers,name)?financial:null
  if(!draw)continue
  if(draw===oneFullerton&&!tex.terrace){
   // Project mapped food outlets onto the waterfront face. A close pair gets
   // just one board, rather than overlapping signs or inventing a floor number.
   tex.terrace=[]
   for(const p of b.tenants||[]){
    if(!p.site?.wall)continue
    const [title,,kind,x,z]=p
    if(x<3740||x>3821||z<7018||z>7183||!inside(b[3],x,z))continue
    if(!['restaurant','pub','cafe','fast_food'].includes(kind))continue
    const along=(x-3793.5)*.343-(z-7107.9)*.939
    if(Math.abs(along)>71||tex.terrace.some(([v])=>Math.abs(along-v)<8))continue
    tex.terrace.push([along,plaque(title,'#fff1d7',kind==='cafe'?'#195346':'#443730',78)])
   }
  }
  // Retain sg-streets' POI access, frontage selection and sign rendering for
  // the public ground floors, independently of the custom tower profile.
  let frontage=null
  if(draw===financial||draw===oneFullerton||draw===landTower&&b[1]<1000){
   frontage=Object.assign(b.slice(),{sg:b.sg,streetDoors:b.streetDoors,tenants:draw===oneFullerton?undefined:b.tenants})
   if(draw===financial)frontage[1]=towers[name][0]*10
  }
  blockMap.set(b,{draw,frontage})
  b[7]=true
 }
}
export function coreTile(o,near){
 if(cell(o.x,o.z)===cell(3600.15,7013.65))cavenagh(near)
 for(const q of wharfs)if(cell(o.x,o.z)===cell(q[0],q[1]))quay(q,near)
 for(const b of o.b){
  const item=blockMap.get(b)
  if(!item)continue
  item.draw(b,near)
  if(near&&item.frontage)streetFacade(item.frontage)
 }
}

// Horizontal slices of mapped building:part footprints. Each pair contains the absolute
// roof elevation and the exposed perimeter below it. Keep towers on their host podium,
// including the turn at Republic Plaza and One Raffles Place's triangular upper floorplate.
// UOB ways 335167781–826,1075244649–50,1566728320–35. Maybank 1075240988.
// Bank of China 172916312, Six Battery Road 106193384, Raffles 325793737/773,
// Republic 407705511–571, 463857990, 16 Collyer Quay 172915353/363 & 407926397.
const towers={
 "UOB Plaza Tower 1":[8,0, [
  [190,[3372.0,7118.8,3374.4,7116.4,3372.4,7113.8,3365.3,7113.4,3364.0,7111.5,3362.0,7113.0,3355.4,7112.4,3352.9,7114.5,3354.7,7117.3,3347.3,7116.6,3346.5,7125.0,3344.4,7122.5,3341.5,7124.9,3340.8,7131.3,3339.5,7132.3,3340.5,7133.6,3339.9,7141.3,3341.9,7143.9,3345.0,7142.0,3344.3,7149.7,3352.2,7150.4,3349.9,7152.7,3352.4,7155.4,3358.8,7156.1,3359.6,7157.1,3360.7,7156.3,3368.9,7156.9,3371.4,7155.0,3369.5,7152.0,3377.1,7152.6,3377.8,7144.9,3380.2,7147.4,3382.9,7145.3,3383.5,7138.4,3385.0,7137.2,3383.7,7135.6,3384.4,7128.3,3382.0,7125.8,3379.3,7127.8,3380.1,7119.5]],
  [226,[3356.7,7117.4,3347.3,7116.6,3346.3,7127.0,3339.5,7132.3,3345.2,7139.6,3344.3,7149.7,3354.3,7150.6,3359.6,7157.1,3366.8,7151.7,3377.1,7152.6,3377.9,7142.6,3385.0,7137.2,3379.1,7129.9,3380.1,7119.5,3369.7,7118.6,3364.0,7111.5]],
  [255,[3370.8,7120.1,3364.0,7111.5,3355.2,7118.5,3356.5,7119.7,3349.6,7119.1,3348.9,7127.2,3347.9,7125.7,3339.5,7132.3,3346.4,7141.1,3347.7,7140.0,3347.1,7147.1,3354.1,7147.8,3353.1,7149.1,3359.6,7157.1,3368.4,7150.5,3367.2,7148.9,3374.9,7149.6,3375.5,7142.7,3376.4,7143.8,3385.0,7137.2,3378.0,7128.5,3376.7,7129.8,3377.4,7121.5,3370.0,7120.9]],
  [260,[3377.4,7121.5,3349.6,7119.1,3347.1,7147.1,3374.9,7149.6]],
  [270,[3342.7,7132.6,3360.1,7153.6,3381.1,7136.5,3363.7,7115.4]],
  [280,[3371.7,7146.0,3374.4,7143.1,3375.5,7141.1,3376.2,7139.7,3377.1,7135.9,3376.7,7131.1,3375.8,7128.2,3373.7,7124.9,3370.8,7122.2,3368.2,7120.8,3363.5,7119.5,3359.5,7119.7,3355.8,7120.8,3352.4,7122.9,3349.8,7125.8,3348.7,7127.6,3347.9,7129.2,3347.0,7133.0,3347.2,7136.9,3348.3,7140.7,3350.4,7144.0,3353.3,7146.7,3356.8,7148.5,3360.6,7149.4,3364.6,7149.2,3368.3,7148.1]],
 ]],
 "UOB Plaza Tower 2":[8,0, [
  [128,[3479.2,7123.9,3464.7,7122.5,3458.2,7127.9,3453.3,7131.2,3451.5,7146.0,3461.0,7157.7,3475.5,7159.2,3487.3,7149.5,3488.5,7135.3]],
  [140,[3457.6,7142.2,3465.4,7151.6,3461.2,7151.2,3467.8,7159.6,3475.7,7152.8,3480.2,7153.4,3480.7,7148.9,3488.7,7142.4,3482.0,7134.2,3482.4,7129.8,3478.5,7129.4,3482.0,7134.2,3481.6,7138.6,3473.5,7128.9,3478.5,7129.4,3471.9,7121.2,3464.1,7127.8,3458.9,7127.3,3458.4,7133.2,3464.1,7127.8,3467.4,7128.1,3458.2,7135.6,3458.4,7133.2,3450.7,7138.5,3457.2,7146.3,3456.9,7150.8,3461.2,7151.2,3457.2,7146.3]],
  [148,[3467.4,7128.1,3458.9,7127.3,3458.2,7135.6,3454.6,7138.6,3457.6,7142.2,3456.9,7150.8,3465.4,7151.6,3468.1,7155.0,3471.6,7152.2,3480.2,7153.4,3481.1,7144.4,3484.2,7141.8,3481.6,7138.6,3482.4,7129.8,3473.5,7128.9,3470.7,7125.4]],
  [162,[3454.6,7138.6,3468.1,7155.0,3484.2,7141.8,3470.7,7125.4]],
 ]],
 "Maybank":[18,1, [
  [175.3,[3627.4,7102.0,3630.7,7084.8,3626.7,7076.4,3611.1,7068.4,3600.9,7073.3,3617.2,7107.0]],
 ]],
 "BOC":[23,4, [
  [168,[3583.6,7121.8,3587.0,7120.2,3586.6,7115.5,3598.2,7110.1,3601.3,7113.7,3604.7,7112.1,3606.4,7106.3,3603.8,7101.3,3605.1,7100.7,3602.6,7095.1,3601.1,7095.8,3600.0,7093.4,3595.8,7095.3,3583.8,7092.5,3582.2,7089.3,3576.8,7091.8,3578.6,7095.2,3574.7,7105.0,3572.0,7106.3,3573.4,7109.2,3572.1,7109.8,3574.7,7115.2,3575.9,7114.7,3578.2,7119.5]],
 ]],
 "Six Battery Road":[12,2, [
  [174,[3538.2,7106.5,3534.0,7151.9,3543.3,7158.7,3564.2,7149.1,3568.7,7104.0,3558.5,7097.3]],
 ]],
 "One Raffles Place":[26,3, [
  [215,[3437.4,7242.8,3467.6,7245.4,3469.4,7217.6,3483.0,7205.9,3441.6,7202.3]],
  [280,[3483.0,7205.9,3441.6,7202.3,3437.4,7242.8,3469.4,7217.6]],
 ]],
 "Republic Plaza":[43,5, [
  [83,[3458.4,7386.2,3422.5,7387.3,3417.5,7392.3,3418.6,7427.4,3423.6,7432.5,3457.8,7431.4,3464.7,7424.7,3463.7,7391.7]],
  [181,[3454.5,7386.4,3427.2,7387.2,3417.6,7396.5,3418.4,7422.7,3427.9,7432.4,3453.7,7431.6,3464.6,7421.0,3463.8,7396.0]],
  [263,[3417.7,7400.9,3418.3,7417.7,3432.5,7432.2,3449.0,7431.7,3464.4,7416.7,3463.9,7400.7,3450.1,7386.5,3432.0,7387.1]],
  [275,[3417.9,7405.2,3418.1,7412.8,3437.0,7432.1,3444.7,7431.8,3464.3,7412.9,3464.1,7405.5,3445.2,7386.6,3437.2,7386.9]],
  [280,[3427.8,7406.7,3427.9,7411.2,3438.9,7421.9,3443.0,7421.9,3454.0,7411.2,3454.0,7407.0,3443.3,7396.3,3438.8,7396.3]],
 ]],
 "Hitachi Tower":[16,3, [
  [100,[3632.6,7292.7,3641.1,7263.1,3619.9,7256.5,3611.3,7283.8,3610.5,7288.0,3611.3,7292.6,3613.9,7296.1,3617.5,7298.8,3621.7,7299.7,3626.3,7298.8,3629.7,7296.4]],
  [179,[3632.6,7292.7,3633.2,7288.4,3632.4,7284.1,3629.6,7280.1,3626.4,7277.7,3614.5,7274.0,3611.3,7283.8,3610.5,7288.0,3611.3,7292.6,3613.9,7296.1,3617.5,7298.8,3621.7,7299.7,3626.3,7298.8,3629.7,7296.4]],
 ]],
}
function financial(b,near){
 const [plinth,style,parts]=towers[b.sg.name]
 const trim=[0xe0ded7,0xc2ced4,0x86605b,0x9aafb8,0xf1ebdf,0xc09885][style]
 edge(b[3],(w,s)=>{
  const n=Math.max(1,Math.round(w/4.75))
  wall(0,3.38,0,w,7.01,0,WHITE,tex.glass[3],s*.8,n*.5,.25)
  wall(0,(plinth+6.8)/2,0,w,plinth-6.8,0,WHITE,tex.glass[style],s,n*.5,(plinth-6.8)/31)
  band(w,plinth-.32,.64,.63,trim)
  if(!near||w<3)return
  band(w,6.52,.36,.9,trim)
  for(let j=0;j<n;j++)box((j+.5-n*.5)*w/n,3.27,.25,.55,6.61,.69,trim)
 })
 roof(b[3],plinth,0x939d9c,b[4])
 let base=plinth
 for(const [top,a]of parts){
  const h=top-base
  const rows=Math.max(1,Math.round(h/[4.1,4.72,4.05,4.35,4.39,4.15][style]))
  edge(a,(w,s,x,z)=>{
   const n=Math.max(1,Math.round(w/(style===0?2.11:1.97)))
   const crown=style===1?12:style===2?7:style===4?5.51:h>16?1.02:.43
   const cap=top-crown
   if(w>1.92){
    wall(0,(cap+base)*.5,0,w,cap-base,0,WHITE,tex.glass[style],s,n/4,rows/8)
    if(w>5&&style!==1){
     const r=style===0?.74:style===2?.51:.29
     for(const d of [-1,1])box(d*(w-r)*.5,base+h*.5,.06,r,h,.39,trim)
    }
   }else wall(0,base+h*.5,0,w,h,0,trim,0,s)
   if(style===1){
    // The concrete screen sits above Maybank's advertising band.
    const x0=(-w*.5),x1=w*.5
    wall(0,cap+5.97,0,w,12.12,0,0xbfcbd0,0,s)
    if(near)for(let u=-w*.5+1;u<w*.5;u+=1.55)wall(u,cap+6,.05,.068,11.88,0,steel)
    if(w>15)wall(0,cap+3.73,.1,w*.84,4.01,0,WHITE,tex.may)
    if(w>25)for(let i=0;i<6;i++)wall(0,cap+6.6+.74*i,.09,w-.15,.26,0,steel)
    if(w>9)for(const u of [x0+.21,x1-.21])box(u,base+h*.5,.08,.41,h,.36,0xbfc9ca)
   }else{
    wall(0,top-crown*.5,0,w,crown,0,trim,0,s)
    if(style===0&&w>8&&top===128&&z<7140)wall(0,123.5,.32,w*.72,3.49,0,WHITE,tex.uob)
    if(style===4&&w>7.2)wall(0,top-2.74,.39,w*.84,2.81,0,WHITE,tex.china)
   }
   if(h>16&&w>4)band(w,top-.29,.62,.48,trim)
   if(style===0&&base<150&&w>4)for(let y=base+52;y<top-3;y+=54){
    wall(0,y,.11,w-.91,1.71,0,0x344350)
    band(w,y+1,.41,.51,trim)
   }
  })
  roof(a,top,0x848d90)
  base=top
 }
}

function gallery(b,near){
 // River wing and pool terrace on the north-west bank of the hotel.
 const a=[3644.7,7031.1,3665.7,6995.7,3658.6,6991,3631.5,7023.4]
 edge(a,(w,s)=>{
  const count=Math.max(1,Math.round(w/4.87))
  wall(0,2.7,0,w,5.6,0,WHITE,tex.bay,s,count,.99)
  band(w,5.68,.48,.72,cream)
  band(w,6,.19,.86,ledge)
  if(!near)return
  for(let j=0;j<count;j++)box((j+.5-count*.5)*w/count,2.86,.21,.49,5.87,.57,cream)
  wall(0,7,.13,w,.1,0,steel)
  for(let j=0;j<=count;j++)box((j-count*.5)*w/count,6.49,.14,.07,1.07,.07,steel)
 })
 roof(a,6.08,0xd2c3aa)
 local(3649.5,0,7011.58,-.96,()=>{
  plane(0,6.14,0,28,5.5,0x4eadae)
 })
}
// URA conservation portal 073-sbrg. The promenade remains open between portals.
function cavenagh(near){
 const d=Math.hypot(30.7,53.9),half=d/2
 // Match sg-net's three linear ramp segments on the existing pedestrian way.
 const y=x=>.066+Math.min(half-Math.abs(x),d/3)/12
 const iron=0xe3e2dc,shade=0x9b9f9d
 function strut(x1,y1,x2,y2,z,r,c=iron){
  const l=Math.hypot(x2-x1,y2-y1)||1,u=(y2-y1)*r/l,v=(x1-x2)*r/l
  face([x1-u,y1-v,z],[x2-u,y2-v,z],[x2+u,y2+v,z],[x1+u,y1+v,z],c)
  if(r>.07)face([x1,y1,z-r],[x2,y2,z-r],[x2,y2,z+r],[x1,y1,z+r],c,0,.83)
 }
 local(3600.15,0,7013.65,Math.atan2(53.9,30.7),()=>{
  const span=half-2.15
  for(const x of [-span,span]){
   for(const z of [-3.08,3.08])box(x,0,z,3.82,1.53,2.08,0xa8a599)
   for(const z of [-3.08,3.08]){
    box(x,4.55,z,1.52,9.05,1.29,0xb6b1a8)
    box(x,4.61,z,1.35,8.14,1.49,0xd5cfc4)
    for(const level of [.81,1.17,7.98,8.95])box(x,level,z,1.78,.24,1.67,iron)
    box(x,9.33,z,1.15,.6,1.09,0xafa99f)
   }
   box(x,6.38,0,.56,.9,5.12,iron)
   box(x,6.98,0,.74,.29,5.12,shade)
   for(let j=-2;j<=2;j++)box(x,6.4,j,.61,.29,.58,0x655949)
   pole(x,7.38,0,.48,.72,0xa68a5c,8,.26)
   box(x,5.49,0,.14,.91,.14,steel)
   blob(x,5.15,0,.27,.4,.27,0xffecc1,6,3)
  }
  for(let j=0;j<3;j++){
   const a=-half+j*d/3,b=a+d/3
   face([a,y(a),-3.47],[b,y(b),-3.47],[b,y(b),3.47],[a,y(a),3.47],0xbba998)
   for(let z of [-3.45,3.45])strut(a,y(a)-.28,b,y(b)-.28,z,.33,shade)
  }
  const cable=x=>3.41+5.27*(x/span)**2
  for(const z of [-3.35,3.35]){
   for(const s of [-1,1]){
    for(let j=0;j<2;j++)strut(s*span,8.61-j*.4,s*(span+8.16),.15,z+j*.27,.16,shade)
    box(s*(span+8.17),.36,z,1.51,.83,1.36,0xa6a7a1)
   }
   const reps=near?32:16
   for(let j=0;j<reps;j++){
    const a=-span+2*span*j/reps,b=a+2*span/reps
    strut(a,cable(a),b,cable(b),z,.138)
    strut(a,y(a)+1.13,b,y(b)+1.13,z,.075)
    strut(a,y(a),a,cable(a),z,.059)
    if(near){
     strut(a,cable(a)+.32,b,cable(b)+.32,z,.081)
     strut(a,y(a),b,y(b)+1.12,z,.041)
     strut(b,y(b),a,y(a)+1.12,z,.041)
    }
   }
  }
 })
}

// Mapped riverbank from Bonham Street to the Fullerton. The pedestrian path and
// street surfaces are left to sg-road. Individual segments follow the water's edge.
const wharfs=[
 [3370.8,7085.9,3406,7096.8,23],[3406,7096.8,3497,7111.1,16],
 [3497,7108.3,3522.4,7104.1,16],[3522.4,7104.1,3553.9,7087.3,17],
 [3554.9,7089.5,3612.2,7054.4,17],[3625.6,7027.2,3652.1,6989,10]
]
function quay([x,z,u,v,d],near){
 const w=Math.hypot(u-x,v-z)
 local((x+u)*.5,0,(z+v)*.5,Math.atan2(v-z,u-x),()=>{
  plane(0,.005,d/2,w+.3,d,0xffe8d4,mats.pave,w/4,d/4)
  box(0,-.43,.08,w+.11,1.12,.69,0x958d85)
  box(0,.18,.09,w+.11,.19,.85,0xd5ccb9)
  if(!near)return
  const n=Math.ceil(w/3.1)
  for(let i=0;i<n;i++)box(w*(i/n-.5),.71,.12,.15,.99,.15,0x515958)
  for(const h of [.64,1.16])box(0,h,.1,w,.083,.087,0x535b59)
  for(let j=6;j<w;j+=16){
   const a=j-w/2
   pole(a,1.79,.96,.077,3.69,0x363e41)
   pole(a,3.88,.96,.14,.51,0xffedb4,6,1.51)
   pole(a,4.23,.96,.3,.23,0x465457,6,.12)
   wall(a,3.88,1.19,.28,.36,0,0xffdfa4,LIT)
   if(d>=15){
    box(a,.27,4,2.7,.57,2.81,grey)
    box(a,.66,4,2.39,.31,2.6,0x53663f)
    pole(a,1.79,4,.16,3.53,0x634b39)
    for(const r of [0,1.57])wall(a,4.7,4,7.11,8.93,r+j,WHITE,trees[Math.floor(j/16)%4])
   }
  }
 })
}

// 50 Raffles Place: the silver glazed curtain wall, horizontal sky-lobby belt,
// prominent vertical fin, and perimeter canopy of the renovated podium.
function landTower(b,near){
 const tower=b[1]>1000
 if(!tower){
  roof(b[3],15.1,steel,b[4])
  edge(b[3],(w,s,x,z)=>{
   wall(0,7.54,0,w,15.2,0,WHITE,tex.glass[3],s,w/8,.41)
   band(w,14.92,.58,.82,0xf5f6f4)
   band(w,6.11,.36,1.49,cream)
   if(near&&w>12){
    for(let i=-w*.5+1;i<w/2;i+=4.51)box(i,3,.33,.33,6.14,.37,cream)
    if(z>7240||x>3594)wall(0,9.23,.19,Math.min(w-.15,19),1.53,0,WHITE,tex.land)
   }
  })
  return
 }
 roof(b[3],190,0x989ea1,b[4])
 edge(b[3],(w,s)=>{
  wall(0,100,0,w,180,0,0xe4f1ff,tex.glass[3],s*1.15,5,5.5)
  for(const h of [74,131,189])band(w,h,2.03,.39,0xd7dddc)
  box(w*.5-1.24,100,.14,2.36,180,.52,0xe0e4e4)
  if(near)for(let i=1;i<15;i++)box(w*(i/15-.5),100,.07,.14,180,.28,0xd6e5e9)
 })
}
function oneFullerton(b,near){
 // The long low two-level restaurant terrace on the bay side of Fullerton Road.
 roof(b[3],11.91,0xa0aaac,b[4])
 edge(b[3],(w,s,x,z)=>{
  const n=Math.max(1,Math.round(w/5.6))
  wall(0,5.92,0,w,12.05,0,WHITE,tex.glass[3],s,n*.75,.25)
  band(w,11.75,.53,2,0xe2e1dc)
  band(w,5.7,.49,1.7,0xa09b8f)
  if(!near)return
  for(let i=0;i<n;i++){
   const a=w*((i+.5)/n-.5)
   box(a,5.95,.23,.29,11.82,.5,0xdce2e0)
   if(w>50&&x>3780){
    box(a,6.02,1,w/n-.39,.61,1,0x476749)
    box(a,4.46,.12,4.12,.18,.33,steel)
    box(a,3.8,2.51,4.02,.15,.11,bronze)
    box(a,.32,2.89,2.48,.66,.75,0xc1ab90)
    box(a,.8,2.89,2.31,.45,.63,0x426547)
    face([a-2,4.5,.11],[a+2,4.5,.11],[a+2,3.85,2.51],[a-2,3.85,2.51],i%2?0xd5c3a4:0xc0b7a9)
   }
  }
  if(w>50&&x>3780){
   plane(0,.011,5.7,w,11.4,0xfbe2d0,mats.pave,w/3,4)
   for(const [at,sign]of tex.terrace){
    box(at,4.96,.31,7.03,.89,.53,bronze)
    wall(at,4.96,.59,6.88,.83,0,WHITE,sign)
   }
  }
  if(w>50)wall(0,8.35,.73,17.99,1.89,0,WHITE,tex.one)
 })
 local(3781,0,7100,1.914,()=>{
  for(let i=-3;i<=3;i++){
   box(i*18.8,12.11,0,17.5,.37,17.4,0x777f81)
   box(i*18.8,12.39,0,16.74,.27,16.74,0x929b9d)
  }
 })
}
