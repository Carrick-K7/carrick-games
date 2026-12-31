import {cloudBrands,cloudTenants,glyph,cloudSign} from './cloud-shops.js'
import {bakehouse} from './cloud-bakehouse.js'
// Grounded by published branch addresses. Offsets along a footprint are art direction, not survey data.
import {buildings,roads} from './geodata.js'
import {C,S,PI,zone,local,wall,box,plane,pole,WHITE,clamp} from './geo.js'
import {surface,LIT,GROUND} from './render.js'
import {addPaving} from './paving.js'
import {rect,txt,mats} from './paint.js'
const brands={
 ...cloudBrands,
 coffee:['星巴克','STARBUCKS COFFEE','#18332f','#fbf9e8','coffee','精选咖啡'],
 mac:['麦当劳',"McDonald's",'#342c28','#ffffff','food','麦咖啡'],
 chicken:['肯德基','KFC','#b71923','#fffdf1','food','现制现烤'],
 bread:['1-7 面包','1-7 BREAD','#604637','#ffe9bc','bakery','每日鲜烤'],
 tea:['喜茶','HEYTEA','#faf9f6','#171b1f','tea','GO 取茶'],
 device:['华为','HUAWEI','#f2f1ed','#1d1f23','phone','智慧生活'],
 nanbei:['南北药行','NANBEI PHARMACY','#117057','#ffffff','rx','健康咨询'],
 jietai:['捷泰大药房','JIETAI PHARMACY','#075e44','#ffffff','rx','处方调配'],
 rural:['深圳农商银行','SHENZHEN RURAL COMMERCIAL BANK','#fdfcf5','#114e55','bank','自助银行'],
 boc:['中国银行','BANK OF CHINA','#f4f2ee','#201a17','bank','自助银行']
}
// slug, brand, branch, address, building, edge, relative centre, width, floor, reveal depth
const entries=[
 ...cloudTenants,
 ['vanke-huawei','device','万致天地','东坡街 3 号 · 坂田万科广场',1425709990,20,.323,22,0,1.05],
 ['tianhong-coffee','coffee','坂田天虹','吉华路 696 号首层',1425710959,19,.61,16],
 ['tianhong-tea','tea','坂田天虹','吉华路 696 号 · 1063Z',1425710959,19,.335,10],
 ['tianhong-huawei','device','坂田天虹','首层侧门 · 合作店',1425710959,0,.45,15],
 ['jiahua-mcd','mac','佳华领汇广场','一期 · 百佳华购物中心',1425710958,13,.47,18],
 ['linghui-coffee','coffee','领汇广场','二期 · LH1F-11',1449929383,2,.46,13],
 ['yunfeng-mcd','mac','大族云峰','湾畔 Mall · 1008',1451008784,0,.61,17],
 ['hecheng-mcd','mac','和成嘉业名园','杨美路与石背路 · 首层',1450040870,17,.50,9.8],
 ['wuyuan-tea','tea','五园万科里','环城南路 · L1 30–31',-174316,0,.50,9],
 ['xujing-rx','nanbei','旭景佳园','一期 1 栋 · 1-101',1451008731,10,.5,10,0,1.27],
 ['fuhao-rx','jietai','富豪花园','布龙路与坂雪岗大道西南侧',1451008697,0,.5,10],
 ['bantian-bank','rural','坂田支行','吉华路 571 号 · 坂田大厦',-336927,5,.55,14,0,1.16],
 ['wanke-bank','boc','万科城支行','万科城二区 · S128–131',-345452,1,.52,12]
]
export const retail=entries.map(([slug,key,branch,address,id,j,t,w,y=0,depth=.46])=>{
 const {p}=buildings.find(b=>b.id===id),[x0,z0]=p[j],[u,v]=p[(j+1)%p.length],a=Math.atan2(v-z0,u-x0)
 return {slug,key,branch,address,id,j,w,y,a,depth,name:brands[key][0],alias:brands[key][1],x:x0+(u-x0)*t-S(a)*depth,z:z0+(v-z0)*t+C(a)*depth}
})
const synonyms={cmb:'招行 CMB 深圳天安云谷支行',cib:'兴业 CIB',ccb:'建行',pab:'平安',icbc:'工行',bj:'北银',jsb:'苏银',beef:'八合里牛肉火锅 八合里海记 潮汕火锅 八合里火锅 巴合里',bbq:'木屋 烧烤 烤串',seafood:'七十九号渔船 79号鱼船 79渔船 79号渔船坂田店 海鲜餐厅',hdl:'海底捞火锅',coffee:'星巴克咖啡',mac:'麦记 麦当劳 麦咖啡',manner:'曼纳咖啡',cotti:'库迪咖啡',chicken:'肯德基 KFC',tea:'喜茶',hx:'海王星辰药房'}
for(const q of retail){
 const park=q.slug.startsWith('cloud-'),level=q.address.includes('半地下')||q.address.includes('负一')?'B1':q.y>14?'4F':q.y?'2F':'1F'
 const cat=({food:'美食 餐厅 餐饮',coffee:'咖啡',tea:'奶茶 茶饮',rx:'药房',bank:'银行',bakery:'面包 烘焙',phone:'手机'})[brands[q.key][4]]
 q.floor=level
 q.alias=[q.alias,synonyms[q.key]||'',cat,brands[q.key][5],level,park?'坂田天安云谷 天安云谷产业园 雪岗北路2018号':'',q.slug==='cloud-muwu'?'木屋烧烤一店 云谷一店':q.slug==='cloud-bbq'?'木屋烧烤二店 天安云谷二店':q.slug==='cloud-beef'?'208 209 210':''].join(' ')
}
const edges=new Map()
for(const q of retail){if(!edges.has(q.id))edges.set(q.id,new Set());edges.get(q.id).add(q.j)}
export const bespoke=(id,j)=>!!edges.get(id)?.has(j)
function disc(g,x,y,r,c){
 g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,PI*2);g.fill()
}
function logo(g,key,x,y,r){
 g.save();g.translate(x,y);g.scale(r/50,r/50)
 const [name,en,bg,fg,type]=brands[key]
 if(cloudBrands[key])glyph(g,key)
 else if(key==='mac'){
  rect(g,'#d3221f',-50,-50,100,100);g.strokeStyle='#ffcb13';g.lineWidth=9
  for(let i of [-19,19]){g.beginPath();g.ellipse(i,31,19,65,0,PI,2*PI);g.stroke()}
 }else if(key==='coffee'){
  disc(g,0,0,49,'#fff');disc(g,0,0,46,'#00754a');disc(g,0,0,31,'#fff');disc(g,0,0,28,'#00754a')
  for(let i=0;i<16;i++){
   g.save();g.rotate((i-7.5)*.303);txt(g,'STARBUCKS COFFEE'[i],0,-38,11);g.restore()
  }
  txt(g,'★',0,-18,14);disc(g,0,-3,8,'#fff')
  for(let s of [-1,1])for(let j=0;j<4;j++){g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.moveTo(s*5,17+j*2);g.bezierCurveTo(14*s,4,17*s,21-j*5,22*s,2-j*4);g.stroke()}
 }else if(type==='phone'){
  for(let i=-3.5;i<=3.5;i++){g.save();g.translate(0,13);g.rotate(i*.36);g.fillStyle='#ce1836';g.beginPath();g.ellipse(0,-26,5,25,0,0,2*PI);g.fill();g.restore()}
  txt(g,'HUAWEI',0,27,20,fg,97)
 }else if(type==='rx'){
  disc(g,0,0,47,'#fcffec');rect(g,'#09815b',-30,-10,60,20);rect(g,'#09815b',-10,-30,20,60)
 }else if(type==='bank'){
  const red=key==='boc'?'#ad162f':'#e3482f';disc(g,0,0,46,red);disc(g,0,0,36,bg)
  if(key==='boc'){rect(g,red,-4,-42,8,84);rect(g,red,-19,-18,38,36);rect(g,bg,-10,-10,20,20)}
  else txt(g,'S',0,2,69,red)
 }else if(key==='chicken'){
  rect(g,'#fff',-50,-50,100,100);for(let x of [-42,26])rect(g,bg,x,-50,16,100)
  disc(g,0,0,32,'#fff');txt(g,'KFC',0,0,37,'#181818',72,900)
 }else{disc(g,0,0,46,fg);txt(g,key==='tea'?'喜':'1-7',0,1,56,bg,78)}
 g.restore()
}
function sign(g,key){
 const [name,en,bg,fg,type]=brands[key]
 rect(g,bg,0,0,1024,128)
 if(cloudBrands[key])return cloudSign(g,key)
 if(key==='chicken')for(let i=0;i<3;i++)rect(g,'#fff',875+i*55,0,26,128)
 if(key==='coffee'||key==='bread'||key==='device'){
  logo(g,key,143,64,55)
  txt(g,en,568,67,key==='device'?82:72,fg,696,800)
 }else{
  logo(g,key,162,64,56)
  txt(g,name.split('').join(type==='bank'?'':' '),type==='bank'?529:402,type==='bank'?47:66,76,fg,type==='bank'?537:306,800)
  txt(g,en,type==='bank'?529:735,type==='bank'?99:68,type==='bank'?23:key==='chicken'?86:42,fg,type==='bank'?554:key==='chicken'?172:296,800)
 }
 if(type==='rx'){rect(g,'#ef472a',0,118,1024,10);txt(g,'Rx',937,55,48)}
}
// The interior backdrop sits behind three-dimensional joinery, light boxes and displays.
// Perspective shop interior. Glazed windows, metal jambs and the objects in the
// display zone are separate depth layers so they move relative to the far wall.
function cafe(g,key){
 const coffee=brands[key][4]==='coffee',red=key==='chicken',accent=cloudBrands[key]?.[2]||(coffee?'#4a7962':red?'#c93225':'#edb638')
 const box=(...a)=>rect(g,...a)
 const floor=g.createLinearGradient(0,153,0,256)
 floor.addColorStop(0,'#544038');floor.addColorStop(1,'#967b67')
 box(floor,0,149,512,107)
 for(let i=0;i<=20;i++){
  let x=i*25.6
  g.strokeStyle='#150c0a50';g.lineWidth=.6;g.beginPath();g.moveTo(x,151);g.lineTo(256+(x-256)*1.9,256);g.stroke()
 }
 for(let y of [162,169,181,201,236])box('#2d211f57',0,y,512,.7)
 box('#322620',0,57,512,99)
 for(let i=0;i<127;i++){box(i%7===0?'#775442':'#5f4333',i*4,59,2.67,96)}
 box('#171b1c',47,75,414,57)
 box('#0b0d0e',108,56,296,49)
 for(let i=0;i<5;i++){
  const x=111+i*59
  box(coffee?'#152424':i%2?'#8b2c24':'#ffd180',x,59,55,42)
  if(coffee){
   txt(g,['ESPRESSO','LATTE','COLD BREW','TEAVANA','BAKERY'][i],x+27,64,6,'#ffecce',47)
   for(let j=0;j<5;j++){
    box('#d2bda4',x+4,70+j*5,18+(7*i+4*j)%12,.74)
    box('#e9d19a',x+45,70+j*5,6,.9)
   }
  }else{
   const u=x+28,y=82
   txt(g,[brands[key][5],'人气推荐','缤纷小食','到店自取','精选套餐'][i],u,65,7,i%2?'#fff':'#402719',46)
   if(cloudBrands[key]&&!['ph','barns','sub'].includes(key)){
    disc(g,u,y,13,'#ddd0b5');disc(g,u,y,11,'#8e3820')
    for(let k=0;k<9;k++)disc(g,u+Math.sin(i+k*2.3)*8,y+Math.cos(k*2.3)*7,2.84,key==='dumpling'?'#f1e5ba':['#eab779','#70994e','#cc4721'][k%3])
    continue
   }
   disc(g,u,y,12,'#e19943');box('#ffd284',u-12,y-5,25,3)
   for(const [j,c] of ['#7fb833','#7b3e17','#ee6026','#f9c326','#994f14','#ed9621'].entries())box(c,u-13,y-2+2*j,26,2.3)
   box('#fff7bb',x+7,96,39,1)
  }
 }
 for(let i=0;i<2;i++){
  const x=i?407:50
  for(let j=0;j<4;j++){
   for(let n=0;n<8;n++){
    const u=x+n*6.4,h=5+(n*17+j*29)%5
    box(['#ad7441','#cec391','#728b73','#9c4c28','#e1ad5d'][(j+3*n)%5],u,87+11*j-h,4.8,h)
    box('#ffecdd',u+.45,84+11*j,3.9,1)
   }
   box('#a89570',x-2,87+11*j,53,1.6)
  }
 }
 box('#37231c',52,126,405,43)
 box('#171816',52,163,405,9)
 for(let x=56;x<454;x+=3)box('#996748',x,130,1.94,32)
 box('#c1b69b',51,122,407,7);box('#fff6cc',51,129,407,1.76)
 for(let x of [140,253,358]){
  box('#282f31',x,111,19,11);box('#788993',x+1,112,17,7);box('#0f191e',x+7,119,6,4)
  if(coffee){
   box('#5a5450',x+28,112,20,10);box('#bcb9aa',x+28,110,21,4)
   for(let j=0;j<3;j++){box('#f5ebd9',x+28+j*6,102+j,5,8-j)}
  }else for(let j=0;j<4;j++){
   box('#f9e0c1',x+21+j*6,114,5,8);box('#bc2729',x+21+j*6,116,5,4)
  }
 }
 for(let i=0;i<9;i++){
  const x=9+61*i
  box('#120f0e',x,0,1.5,40)
  if(i%3===0)continue
  const l=g.createRadialGradient(x,43,1,x,43,34)
  l.addColorStop(0,'#ffcf7d70');l.addColorStop(1,'#ffb03700')
  box(l,x-34,9,68,68)
  disc(g,x,41,8,'#e1b476');disc(g,x,43,5,'#fff8cd')
 }
 for(let s of [-1,1]){
  g.save();g.translate(s===1?0:512,0);g.scale(s,1)
  box('#2e2422',0,156,112,38)
  box(coffee?'#584334':'#843128',0,155,112,26)
  for(let j=1;j<12;j++)box('#110d0a55',j*9,157,1,21)
  for(let j=0;j<2;j++){
   let x=45+93*j
   box('#2b2525',x,173,6,47);box('#211e20',x-17,216,43,3)
   box('#4b281b',x-33,171,71,7);box('#c59359',x-33,169,71,6)
   box('#ffedd2',x-3,154,9,15);box(accent,x-3,158,9,8);box('#322b22',x-4,153,11,2)
   box('#0e1315',x+19,181,4,49);box('#0e1315',x+47,177,4,53)
   box('#78503e',x+15,182,37,6);box('#52301f',x+33,154,24,26)
   box('#a26b48',x+34,154,23,21)
  }
  g.restore()
 }
 box('#181b22',0,212,512,44)
 box('#aa7249',0,212,512,4)
 for(let j=0;j<25;j++)box('#80634c',j*21,217,16,39)
}
let pane
function glazing(){
 if(!pane)pane=surface(256,256,g=>{
  let v=g.createLinearGradient(0,0,0,256)
  v.addColorStop(0,'#64879760');v.addColorStop(.55,'#5b809339');v.addColorStop(1,'#2939475e')
  rect(g,v,0,0,256,256)
  for(let x of [55,61,185,223]){
   g.fillStyle='#efffff16';g.beginPath();g.moveTo(x,0);g.lineTo(x+9,0);g.lineTo(x-70,256);g.lineTo(x-79,256);g.fill()
  }
 },12)
 return pane
}
function windowDisplay(w,sill,key,depth,art){
 const type=brands[key][4],cafe=type==='food'||type==='coffee',tech=type==='phone'
 const inset=depth>2?.96:depth>1.24?.47:depth>1.12?.46:depth>1?.23:Math.min(.44,depth-.212)
 wall(0,sill*.5,-inset,w-.12,sill,0,WHITE,art.shop,1)
 plane(0,.125,-inset*.5,w,inset,0x776556)
 plane(0,sill-.05,-inset*.5,w,inset,0x524030)
 for(let s of [-1,1]){
  wall(s*(w*.5-.108),sill*.5,-inset*.5,inset,sill,PI*.5,0x55504a)
  const width=w*.5-1.45
  if(width<.7)continue
  const cx=s*(1.24+width*.5)
  if(cafe||tech){
   const z=-inset*.54,clr=tech?0xe8dfc6:0x996137
   box(cx,.88,z,width,.084,inset*.73,clr,true)
   for(let j of [-1,1])box(cx+j*(width/2-.105),.49,z,.07,.79,inset*.62,0x282329)
   for(let j=0;j<Math.floor(width/.83);j++){
    const x=cx+(j+.5-Math.floor(width/.83)/2)*.83
    if(tech){
     box(x,.977,z,.094,.085,.08,0xd8d9db)
     box(x,1.071,z,.119,.217,.022,0x1f2633)
     wall(x,1.071,z+.013,.109,.203,0,[0x7cb3c9,0xfca28b,0xffdfaf][j%3],LIT)
     box(x-.186,.946,z,.175,.04,.119,0xffffff)
    }else{
     if(j%2===0){
      pole(x,1.026,z,.073,.21,0xe3d2b6,12,1.19)
      pole(x,1.026,z,.079,.096,key==='coffee'?0x16634c:0xb83426,12,1.12)
      pole(x,1.14,z,.091,.02,0x222022,12,1)
     }
     if(j%2===1||width<1.8){
      pole(x,2.62,z,.008,1.2,0x221c18)
      pole(x,2.081,z,.164,.175,0x433f39,16,.54)
      plane(x,1.988,z,.208,.135,0xffe4b3,LIT)
     }
    }
   }
  }
 }
 wall(0,sill*.5,.013,w-.16,sill,0,WHITE,glazing(),1,Math.max(1,Math.round(w/4.1)))
}

function windowArt(g,key){
 const [,en,bg,fg,type,slogan]=brands[key],light=['rx','phone','tea','bank'].includes(type)
 const shade=g.createLinearGradient(0,0,0,256)
 for(let [t,c] of [[0,light?'#bdc7cf':'#181d22'],[.3,light?'#f5f1df':'#927055'],[.78,light?'#b1bfc3':'#574237'],[1,light?'#505864':'#161e29']])shade.addColorStop(t,c)
 rect(g,shade,0,0,512,256)
 for(let j=0;j<16;j++){let x=j*36-20;g.strokeStyle='#10162455';g.beginPath();g.moveTo(x,0);g.lineTo(x*.7+72,68);g.lineTo(x*.7+72,180);g.lineTo(x,256);g.stroke()}
 for(let j=0;j<4;j++)rect(g,light?'#ffffff':'#fff3c6',37+j*126,26,80,4)
 if(key==='seafood'){
  rect(g,'#192938',0,0,512,256)
  for(let row=0;row<3;row++)for(let j=0;j<7;j++){
   const x=4+j*73,y=30+row*66
   const grad=g.createLinearGradient(0,y,0,y+60)
   grad.addColorStop(0,'#9afaff');grad.addColorStop(.15,'#379eac');grad.addColorStop(1,'#133645')
   rect(g,grad,x,y,68,60);rect(g,'#fffad2',x,y+1,68,1.75)
   for(let k=0;k<11;k++){
    const a=x+6+(k*31+j*28+row*7)%53,b=y+10+(k*17+j*25)%45
    disc(g,a,b,.7,'#a2ffff')
    if(k%4)continue
    g.fillStyle=['#e6a35c','#c7d7d2','#ef673d','#71899a'][(j+row+k/4)%4]
    g.beginPath();g.ellipse(a,b,8.6,3.34,0,0,Math.PI*2);g.fill()
    g.beginPath();g.moveTo(a-5,b);g.lineTo(a-11,b+4);g.lineTo(a-11,b-4);g.fill()
   }
  }
  rect(g,'#8b7652',0,230,512,19)
  return
 }
 if(type==='food'||type==='coffee')return cafe(g,key)
 rect(g,light?'#eff0e9':'#3e322a',0,65,512,112)
 for(let i=0;i<6;i++){
  const x=9+84*i
  if(type==='phone'||type==='bank'||type==='tea'){
   rect(g,i%2?'#bbc9d4':'#fffbef',x,70,76,82)
   txt(g,i%2?en:slogan,x+38,86,12,'#1c2c3b',72)
   if(type==='phone'){rect(g,'#252e39',x+24,94,27,52);disc(g,x+37,109,9,'#9b8c6d');disc(g,x+37,109,7,'#2e3035')}
   if(type==='bank'){rect(g,'#2d3f4a',x+11,107,56,61);rect(g,'#639dc6',x+15,112,48,32)}
   if(type==='tea'){rect(g,'#ec9b60',x+24,111,30,37);rect(g,'#fff',x+20,105,38,7)}
  }else for(let k=0;k<5;k++){
   rect(g,'#615348',x,83+19*k,80,4)
   for(let j=0;j<6;j++){
    if(type==='rx'){rect(g,['#fafafa','#abdad7','#ffeabe','#eee9fb'][(i+j+k)%4],x+13*j,69+19*k,12,14);rect(g,j%2?'#e87950':'#189a76',x+13*j,78+19*k,11,3)}
    else disc(g,x+7+13*j,76+19*k,6,j%2?'#ca8642':'#ffda91')
   }
  }
 }
 for(let j of [52,453]){
  if(type==='phone'){
   rect(g,'#b79b78',j-49,175,103,34);rect(g,'#fafafa',j-49,171,103,7)
   for(let k=0;k<4;k++)rect(g,'#273039',j-37+k*23,155,11,18)
  }else if(!light){
   rect(g,'#301c12',j,0,2,55);disc(g,j,58,13,'#ffdc8a')
   rect(g,'#211f21',j-4,165,8,54);rect(g,'#b57848',j-44,163,91,7)
   for(let k of [-1,1]){rect(g,'#534035',j+k*34-11,156,24,37);rect(g,'#372e27',j+k*34-9,184,4,35)}
  }
 }
 rect(g,'#25425f46',0,0,512,256)
 for(let x of [100,121,354,490]){g.fillStyle='#d7f4ff23';g.beginPath();g.moveTo(x,0);g.lineTo(x+15,0);g.lineTo(x-90,256);g.lineTo(x-112,256);g.fill()}
}
const kit=new Map()
function makeKit(key){
 if(!kit.has(key))kit.set(key,{
  face:surface(1024,128,g=>sign(g,key),2),
  blade:surface(128,128,g=>{rect(g,brands[key][2],0,0,128,128);logo(g,key,64,64,59)},2),
  shop:cloudBrands[key]?surface(512,256,g=>windowArt(g,key),2):surface(1024,512,g=>{g.scale(2,2);windowArt(g,key)},2),
 })
 return kit.get(key)
}
function model(q){
 const {w,y,x,z,a,key,depth}=q,art=makeKit(key),type=brands[key][4],trim=parseInt(brands[key][2].slice(1),16)
 const light=['tea','phone','bank'].includes(type),metal=light?0x9b9e9f:0x25282a,h=y?3.88:depth>2?5.08:4.27,head=y?1.01:1.23,sill=h-head
 zone(x,z,305)
 local(x,y,z,a,()=>{
  if(q.slug==='cloud-bread')bakehouse(q,sill)
  else{
   box(0,h*.5-.045,-depth+.014,w,h+.09,.04,metal)
   windowDisplay(w,sill,key,depth,art)
  }
  for(const s of [-1,1])box(s*(w*.5-.024),h/2,-depth*.5,.139,h,depth,metal)
  box(0,.093,.014,w,.23,.139,metal)
  box(0,sill-head*.04,.12,w+.13,.158,.49,metal,true)
  box(0,h-head*.5,.034,w+.08,head,.38,trim,true)
  wall(0,h-head*.5,.245,Math.min(['seafood','bbq','beef'].includes(key)?11.93:key==='cmb'?12.1:y?8.35:10.22,w-.18),head-.04,0,WHITE,art.face)
  if(q.slug.startsWith('cloud-')){
   const special=['beef','bbq','seafood','cmb'].includes(key)
   const plate=surface(256,128,g=>{
    rect(g,'#192b34',0,0,256,128)
    txt(g,q.floor,128,39,57,'#e0ca95',218)
    txt(g,q.address.split(' · ').at(-1),128,94,31,'#f7f8ef',228)
   },2)
   wall(1.73,1.65,.166,.94,.48,0,WHITE,plate)
   if(special){
    for(const side of [-1,1]){
     const col=key==='seafood'?0xd2b580:key==='cmb'?0xb4aba2:0x9e6043
     for(let i=0;i<6;i++)box(side*(w/2-.18-i*.156),sill*.5,.19,.081,sill,.26,col,true)
     if(key==='bbq'||key==='beef'){
      for(let i=0;i<3;i++){
       const x=side*(w*.27+.78*i)
       pole(x,2.33,.897,.192,.407,key==='bbq'?0xb13820:0xffca73,12,1)
       for(let k of [-1,1])pole(x,2.33+k*.21,.897,.15,.045,0x252223,8,1)
       wall(x,2.31,1.087,.249,.255,0,WHITE,art.blade)
      }
     }
     if(key==='cmb'){
      const x=side*(w*.5-4.13)
      for(let i=0;i<2;i++){
       const u=x+i*1.15
       box(u,.92,.24,.996,1.83,.51,0xd8d9dc)
       box(u,1.266,.52,.84,.55,.07,0x233139)
       wall(u,1.27,.561,.77,.47,0,0x4989ba,LIT)
       box(u,.85,.57,.87,.083,.21,0x47505c)
       box(u,.56,.51,.46,.043,.06,0x202322)
       box(u,1.76,.51,1,.12,.042,trim)
      }
     }
    }
   }
  }
  const r=Math.floor((w-2.45)/3.14)+1
  for(let s of [-1,1]){
   box(s*w*.5,h*.5,0,.24,h,.51,metal)
   for(let j=0;j<r;j++){
    let u=s*(1.195+(w*.5-1.19)*j/r)
    box(u,sill*.5,.046,.081,sill,.116,metal)
    box(u,2.51,.45,.051,.12,.83,metal,true)
    plane(u,2.445,.773,.21,.145,0xffefbd,LIT)
   }
   pole(s*.14,1.11,.169,.022,.7,0xd7d1bc,8,1)
   for(let py of [.82,1.42])box(s*.14,py,.119,.025,.036,.136,0xaaaaaa)
   for(let j=0;j<2;j++)wall(s*(.42+j*.38),1.076,.088,.226,.056,0,0xf5f8f6,LIT)
  }
  box(0,1.22,.066,.046,2.44,.074,metal)
  box(0,2.457,.055,w,.08,.115,metal)
  if(type==='coffee'||key==='bread'||key==='hkc'||key==='coco'){
   for(let s of [-1,1]){
    const b=w*.5-1.46,c=s*(b*.5+1.28)
    box(c,2.591,.641,b,.17,1.41,cloudBrands[key]?trim:key==='coffee'?0x125642:0x986439,true)
    box(c,2.51,1.34,b,.173,.059,cloudBrands[key]?trim:key==='coffee'?0x0c432f:0x795337,true)
    wall(c,2.473,1.377,b,.019,0,0xffedc0,LIT)
   }
  }else{
   box(0,sill-.11,.55,w,.11,1.12,metal,true)
   wall(0,sill-.107,1.117,w-.07,.032,0,0xffedcb,LIT)
  }
  const u=-w*.5+.21
  box(u,3.12,.7,.14,.095,1.53,metal,true)
  box(u,2.666,1.088,.182,.836,.837,metal,true)
  for(let s of [-1,1])wall(u+s*.1,2.666,1.088,.812,.812,PI*.5,WHITE,art.blade)
  if(type==='food'||type==='bakery'||type==='rx'){
   box(w*.5-.66,1.356,.042,.78,1.05,.078,trim)
   wall(w*.5-.66,1.44,.094,.72,.72,0,WHITE,art.blade)
  }
 })
}
function forecourt(q,road){
 const {x,z,a,w}=q,point=(r,d)=>[x+r*C(a)-d*S(a),z+r*S(a)+d*C(a)]
 // Stop the tilework before the kerb, including where the road curves away.
 let n=Math.ceil((w+2)/1.55),tile=(w+2)/n
 for(let j=0;j<n;j++){
  const r=(j-(n-1)*.5)*tile
  let d=0
  while(d<10.5&&!road(...point(r,d+.45),-.93))d+=.45
  if(!d)continue
  const L=d+q.depth,[u,v]=point(r,(d-q.depth)/2)
  plane(u,.026,v,tile+.003,L,0xe6dfd4,mats.pave,tile/3.2,L/3.2,a)
  addPaving([point(r-tile/2,-q.depth),point(r+tile/2,-q.depth),point(r+tile/2,d),point(r-tile/2,d)],.026)
  const [b,c]=point(r,d-.11)
  plane(b,.03,c,tile,.183,0x888e8d,GROUND,1,1,a)
 }
 // A mat in the entrance recess and two low stone planters.
 local(x,0,z,a,()=>{
  plane(0,.044,.67,2.69,1.29,0x43464a,GROUND)
  for(let j=0;j<9;j++)plane(0,.047,.12+j*.136,2.6,.018,0x676b6b,GROUND)
  for(let side of [-1,1]){
   let t=side*(w*.5-.77)
   if(road(...point(t,.85),-.95))continue
   box(t,.25,.6,1.38,.46,.69,0x8a8981)
   box(t,.49,.6,1.42,.072,.75,0xc6c4bb)
   for(let j=0;j<3;j++)pole(t+(j-1)*.4,.69,.6,.276,.405+.13*(j%2),[0x40623e,0x426d3e,0x54794d][j],8,.68)
   wall(t,.77,.936,1.29,.6,0,WHITE,mats.leaves)
   plane(t,.966,.6,1.27,.55,WHITE,mats.leaves)
  }
 })
}
function landing(q,{road,hits,footLevel}){
 const {w,x,z,y,a}=q
 let best=Infinity
 for(let d=2.7;d<20;d+=.5)for(let l=-5;l<=5;l+=.5){
  const cost=Math.abs(d-clamp(w*.68,5.6,q.slug.startsWith('cloud-')?(q.id===717429912?5.41:8.57):12.3))+Math.abs(l)*.85
  if(cost>=best)continue
  let u=x-S(a)*d+C(a)*l,v=z+C(a)*d+S(a)*l,h=footLevel(u,v,y)
  if(h==null||Math.abs(h-y)>.52||(!y&&road(u,v,-.47))||hits(u,v,.48,h+.55))continue
  let blocked=false
  for(let i=1;i<d-.36;i+=.35)if(hits(x+(u-x)*i/d,z+(v-z)*i/d,.37,h+.59)||y&&i>1.1&&footLevel(x+(u-x)*i/d,z+(v-z)*i/d,y)==null){blocked=true;break}
  if(blocked)continue
  best=cost;q.spot={x:u,z:v,elev:h,h:Math.atan2(x-u,v-z)}
 }
}
export function makeRetail(env){
 for(let q of retail){
  model(q)
  if(q.y)continue
  forecourt(q,env.road)
  for(let s of [-1,1]){
   const t=s*(q.w*.5-.77),x=q.x+t*C(q.a)-S(q.a)*.6,z=q.z+t*S(q.a)+C(q.a)*.6
   if(!env.road(x-S(q.a)*.25,z+C(q.a)*.25,-.95))env.solid(x,z,1.38,.71,.92,q.a)
  }
  env.solid(q.x+S(q.a)*(q.depth*.5-.08),q.z-C(q.a)*(q.depth*.5-.08),q.w+.16,q.depth+.16,4.2,q.a)
 }
 for(let q of retail)landing(q,env)
}
// Keep a driveable parking point within walking distance, independently of the floor the player visits.
export function streetParking(p,m,{project,road,clearance}){
 let best=null,cost=Infinity
 for(let w of roads){
  if(w.deck||w.restricted||w.cut||w.w<m.W+.18)continue
  for(let q of w.seg){
   const t=project(q,p.x,p.z),off=!w.o||w.l%2===0?w.w/w.l:0
   if(Math.hypot(q.x+q.u*t-p.x,q.z+q.v*t-p.z)>cost+off)continue
   for(let dx of [0,-3,3,-9,9,-14,14]){
    const s=clamp(t+dx,0,q.l),x=q.x+q.u*s-q.v*off,z=q.z+q.v*s+q.u*off,d=Math.hypot(x-p.x,z-p.z)
    if(d>=cost||!road(x,z,m.W+.035)||!clearance(x,z,q.a,m))continue
    best=[x,z,q.a,w.n,0];cost=d
   }
  }
 }
 return best
}

// Find a piece of the footway next to the shelter. Face the timetable and doors.
export function platformSpot(p,{road,hits,footLevel}){
 for(let l of [4.9,-4.9,6,-6,3.45,-3.45,2,-2,0,7,-7])for(let d of [1.5,2.85,.79,4.1,5.2,6.2]){
  if(Math.hypot(l,d)>8.14)continue
  const x=p.x+d*C(p.h)+l*S(p.h),z=p.z+d*S(p.h)-l*C(p.h),elev=footLevel(x,z,0)
  if(elev===null||Math.abs(elev)>.51||hits(x,z,.46,elev+.45)||road(x,z,-.4))continue
  return {x,z,elev,h:Math.atan2(p.x-x,z-p.z)}
 }
}
