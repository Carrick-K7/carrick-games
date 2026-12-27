// Singapore street elevations. Derived from the mapped building perimeter and POIs.
// Architecture references: URA, Understanding the Shophouse (colonnades, timber
// shutters, tile and fanlight composition), LTA Walking and Cycling Design Guide,
// section 2.3.2, and Bishan St 23 / Keong Saik Road street photographs.
// Finishes, décor and entry placement are interpretations, not surveyed interiors.
import {local,wall,plane,box,face,patch,S,C,T,WHITE,clamp} from './geo.js'
import {surface,LIT,materials} from './render.js'
import {rect} from './paint.js'
import {db,inside,nearby,inBlock} from './sg-net.js'
import {onWall,lotEdges,doorsOnWall,shopPanels,estateFinish} from './sg-frontage.js'
import {coachPath} from './sg-busway.js'
import {terminalFrontage} from './sg-terminals.js'

const {round,min,max,abs,floor,hypot}=Math
const mortar=0xece7d8, gun=0x354655, slate=0x596673
const art={}, lettering=new Map(), premises=new WeakMap()
const swatch=[0x3a777b,0xa85545,0x71765a,0x607fa4,0x968261,0x8b6451]
const trims=[0x265367,0xc06a49,0xae9168,0x52a391,0x947792]
const retail=/^(?:restaurant|fast_food|bank|cafe|pharmacy|bar|convenience|supermarket|bakery|mall|food_court|ice_cream|clothes|pub|department_store|optician|hairdresser|florist|books|shoes|butcher|pastry|beverages|laundry|greengrocer|electronics)$/
const historic=/Keong Saik|Kreta Ayer|Jiak Chuan|Teck Lim|Trengganu|Chinatown|South Bridge|Duxton|Neil Road|Tanjong Pagar Road|Pagoda Street|Temple Street|Sago |Smith Street|Mosque Street|Banda Street|Telok Ayer|Amoy Street|Ann Siang|Club Street|Bukit Pasoh|Cantonment Road|Joo Chiat|Koon Seng|East Coast Road|Tanjong Katong|Emerald Hill|Blair Road|Everton Road|Spottiswoode Park Road|Jalan Besar|Petain Road|Kampong Bahru Road|Geylang Road|Sims Avenue|Serangoon Road|Desker Road|Upper Weld|Dunlop Street|Dickson Road|Race Course Road|Buffalo Road|Haji Lane|Arab Street|Bussorah|Baghdad Street|Kandahar Street|Sultan Gate|Circular Road|Boat Quay|Purvis Street|Seah Street|Tan Quee Lan|Liang Seah/i
const excluded=/^(?:church|temple|mosque|cathedral|synagogue|civic|religious|train_station|industrial|warehouse|stadium|hut|shed|hangar|service|garages|tower|sports_hall|grandstand|toilets|kiosk|museum|castle|ruins)$/
const tint=(n,f)=>((n>>16)*f<<16)|((n>>8&255)*f<<8)|((n&255)*f|0)
function fade(g,x,y,w,h,...colors){
 const gradient=g.createLinearGradient(x,y,x,y+h)
 colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c))
 rect(g,gradient,x,y,w,h)
}
function stroke(g,c,width,...path){
 g.beginPath();g.moveTo(path[0],path[1])
 for(let i=2;i<path.length;i+=2)g.lineTo(path[i],path[i+1])
 g.lineWidth=width;g.strokeStyle=c;g.stroke()
}
function disk(g,x,y,r,c){
 g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,T);g.fill()
}
function words(){
 // Glyphs share one immutable mesh atlas, avoiding one material per shop.
 let letters=new Set(Array.from({length:95},(_,i)=>String.fromCharCode(i+32)))
 const counts=new Map()
 for(const [name,zh,t]of db.places)if(retail.test(t)){
  for(const ch of name+zh)if(!letters.has(ch))counts.set(ch,(counts.get(ch)||0)+1)
 }
 for(const [c]of [...counts].sort((a,b)=>b[1]-a[1]).slice(0,1024-letters.size))letters.add(c)
 return surface(1024,1024,g=>{
  g.font='bold 24px Arial, "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffffff'
  let i=0
  for(const ch of letters){
   let x=i%32*32,y=(i>>5)*32
   g.fillText(ch,x+16,y+16,28)
   lettering.set(ch,[x/1024,y/1024,min(28,g.measureText(ch).width)+1.6]);i++
  }
 },2,4)
}
function text(str,x,y,z,w,h,col=WHITE){
 if(!str)return
 const chars=Array.from(str,ch=>lettering.get(ch))
 if(chars.some(c=>!c))return
 const total=chars.reduce((n,c)=>n+c[2],0)
 const k=min(w/total,h/24),dx=k*15,t=y+h*.59,b=y-h*.59
 x-=total*k*.5
 for(const [u,v,a]of chars){
  const center=x+a*k*.5,l=center-dx,r=center+dx
  const left=u+.00098,right=u+.03027,top=v+.00098,bottom=v+.03027
  patch([l,t,z,left,top],[r,t,z,right,top],[r,b,z,right,bottom],[l,b,z,left,bottom],art.alphabet,col)
  x+=a*k
 }
}
function shophouse(i){
 const [ground,frame,tile]=[
  ['#94c6c7','#355658','#3b7a85'],['#f7cf99','#974d3f','#337863'],
  ['#d2d6b2','#255956','#966841'],['#e7adb4','#644659','#49818b'],
  ['#f1ead7','#314958','#865448'],['#9db9d0','#244065','#bd6543']
 ][i]
 return surface(256,256,g=>{
  rect(g,ground,0,0,256,256)
  fade(g,0,0,256,37,'#192d3f88','#192d3f00')
  const ivory='#fff5de'
  for(const x of [3,83,163,243]){
   rect(g,'#423f3844',x+4,8,11,245);rect(g,ivory,x,5,10,250)
   for(let j=1;j<10;j+=3)rect(g,'#92816970',x+j,28,1,183)
   for(const y of [16,23,215,236])rect(g,'#cbbd9f',x-2,y,14,3)
  }
  for(let x of [48,128,208]){
   rect(g,'#58544f',x-31,62,62,139)
   if(i%3!==1){
    disk(g,x,66,32,ivory);disk(g,x,66,27,'#213942')
    for(let j=0;j<=6;j++)stroke(g,ivory,1.5,x,66,x+27*C(j*T/12),66-27*S(j*T/12))
    disk(g,x,66,7,ivory)
   }else{
    rect(g,ivory,x-31,39,62,29);rect(g,'#294048',x-27,42,54,21)
    for(let j=0;j<5;j++)rect(g,ivory,x-24+j*11,42,2,21)
   }
   rect(g,ivory,x-33,64,66,5)
   for(let dx of [-29,1]){
    rect(g,frame,x+dx,70,28,129)
    for(let j=0;j<21;j++){
     const y=75+j*5.7
     rect(g,'#11181875',x+dx+3,y,22,2.1)
     rect(g,'#f4f5e34a',x+dx+3,y+2.1,22,1.7)
    }
    rect(g,'#fff7ea52',x+dx,70,1.8,128)
   }
   rect(g,ivory,x-34,199,68,5)
   for(let k=-2;k<=2;k++){
    const a=x+k*12
    rect(g,tile,a-5,209,10,25)
    for(let j=215;j<=227;j+=12){
     disk(g,a,j,3.6,ivory);disk(g,a,j,1.5,tile)
    }
   }
  }
  for(const y of [1,10,240,249]){
   rect(g,'#422f2269',0,y,256,7);rect(g,ivory,0,y,256,4)
  }
 })
}
function storefront(index){
 return surface(512,256,g=>{
  let seed=34+index,rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  rect(g,'#151d24',0,0,512,256)
  const warm=index!==2
  fade(g,0,0,512,248,'#14252c',warm?'#b89c69':'#4a8190','#283237')
  for(let i=0;i<22;i++){
   const x=rand()*512,h=40+rand()*65
   rect(g,'#132529aa',x,194-h,20+38*rand(),h)
   for(let j=0;j<5;j++)rect(g,'#fbc98370',x+5,198-h+j*13,7+rand()*9,7)
  }
  for(let x=0;x<512;x+=128){
   rect(g,'#f9deb8',x+16,46,91,5)
   rect(g,'#e6a7514c',x+16,52,91,6)
   if(index%2)for(let j=0;j<4;j++){
    const y=101+j*31
    for(let i=0;i<10;i++)rect(g,['#e2b455','#e5ead1','#587970','#a34431'][floor(rand()*4)],x+i*12+3,y-24*rand(),9,19)
    rect(g,'#473326',x,y+14,128,5)
   }
   if(index===0){
    stroke(g,'#1f292b',2,x+59,0,x+59,80)
    disk(g,x+59,75,12,'#ffcf79')
    rect(g,'#794936',x+6,174,101,9)
    for(let dx of [12,88])rect(g,'#392621',x+dx,182,6,50)
   }
  }
  fade(g,0,0,512,256,'#50768460','#64809944','#1e2f3460')
  for(let x=0;x<512;x+=85.33){
   rect(g,'#1b2a30',x,0,6,245);rect(g,'#9eadac',x+4,0,1.3,245)
   stroke(g,'#c3e6ec21',12,x+74,12,x+11,223)
  }
  for(const y of [5,23,223,245])rect(g,'#172a31',0,y,512,6)
  for(const x of [245,267])rect(g,'#cbd2ce',x,114,3,41)
  if(index===3)for(let x of [10,403])for(let y=27;y<229;y+=6){
   rect(g,'#81766b',x,y,96,6);rect(g,'#d0c3b9',x,y,96,2)
  }
 },8)
}
function openDeck(g){
 fade(g,0,0,512,256,'#444642','#66706b','#415050','#7b7f73')
 for(let i=0;i<3;i++){
  let x=i*170
  rect(g,'#b6bbb3',x+19,82,135,104)
  for(let j=0;j<16;j++){
   const px=x+17+j*9
   rect(g,'#556e4a',px,145,10,42)
   disk(g,px,142+13*S(px),18,'#657951')
  }
  rect(g,'#666f68',x+71,73,28,125)
  rect(g,'#e8e6d7',x+23,40,100,4)
  rect(g,'#aeb2a1',x+8,76,29,127)
  rect(g,'#343b3ba8',x+34,76,15,128)
  stroke(g,'#7f8787',6,x,228,x+165,226)
 }
 fade(g,0,0,512,256,'#0c1c2488','#0c1c242a','#18282655')
}
function corridor(g){
 // Breezeway viewed through the lintel and the painted concrete parapet.
 fade(g,0,0,512,256,'#364046','#717e7a','#e7e3c9')
 for(let i=0;i<4;i++){
  const x=i*128
  if(i%2){
   rect(g,'#2d3740',x+47,49,67,142)
   rect(g,i===1?'#896452':'#607173',x+50,52,58,140)
   for(let j=0;j<7;j++)rect(g,'#344956',x+51+j*8,53,3.7,128)
   rect(g,'#ccc6b1',x+64,31,28,14)
   disk(g,x+13,122,21,'#527548')
   disk(g,x+28,137,15,'#68834b')
  }else{
   rect(g,'#263943',x+9,48,111,119)
   for(let j=0;j<4;j++)rect(g,'#435966',x+13+j*27,52,23,96)
   for(let j=0;j<12;j++)rect(g,'#9eadad',x+12+j*9,52,2,95)
   rect(g,'#d1d0bb',x+11,72,107,3)
   rect(g,'#fff4cb',x+19,21,96,4)
  }
 }
 for(let y=129;y<=163;y+=22)rect(g,'#c8d0c9',0,y,512,5)
 for(let x=0;x<512;x+=16)rect(g,'#959f9f',x,129,3,43)
 rect(g,'#d7d6c3',0,167,512,76)
 rect(g,'#fff9df',0,163,512,6)
 rect(g,'#696e65',0,251,512,5)
 for(let x=0;x<512;x+=256){
  rect(g,'#35474b69',x,0,42,163)
  rect(g,'#dfddcc',x,0,27,239)
  rect(g,'#bdb9a4',x+24,0,4,239)
 }
}
function apartment(g){
 rect(g,'#d9d6c8',0,0,512,256)
 for(let x=0;x<512;x+=128){
  rect(g,'#343f47',x+4,25,121,173)
  fade(g,x+8,28,112,164,'#485d67','#8aa2ab','#3a535b')
  if(x%256===0){
   rect(g,'#e6d4b8',x+8,29,49,155)
   for(let k=8;k<54;k+=4)rect(g,'#cebba2',x+k,29,1.2,153)
  }
  for(let j=0;j<4;j++)rect(g,'#ece6d8',x+30*j+6,29,3.2,157)
  rect(g,'#303e44',x+5,85,116,5)
  rect(g,'#fcf5e5',x,191,128,8)
  rect(g,x%256?'#9bccc3':'#c9bb95',x,201,128,36)
  if(x===128||x===384){
   rect(g,'#5a6464',x+53,152,67,46)
   rect(g,'#ced2c9',x+47,146,67,46)
   disk(g,x+69,169,18,'#58615f')
   for(let q=0;q<6;q++)stroke(g,'#9ba5a1',1.9,x+52,157+q*4,x+87,157+q*4)
  }
 }
 fade(g,0,0,512,51,'#34424a9b','#34424a00')
}
function nightElevation(id,size,paint){
 const m=materials[id]
 m.night=surface(256,size,g=>{
  g.drawImage(m.c,0,0,256,size)
  g.scale(.5,.5)
  rect(g,'#09163578',0,0,512,size*2)
  paint(g)
 },2)
}
function nightLights(){
 for(const [i,id]of art.windows.entries()){
  nightElevation(id,128,g=>{
   g.globalCompositeOperation='screen'
   fade(g,0,0,512,212,'#ffca7277','#ffd88f21','#ffcc9500')
   for(let x=0;x<512;x+=128){
    rect(g,'#ffe6ac',x+16,46,91,5)
    if(i===0)disk(g,x+59,75,12,'#ffdd8c')
   }
  })
 }
 nightElevation(art.corridor,128,g=>{
  for(let x=0;x<512;x+=256){
   rect(g,'#fcfbcb',x+19,21,96,5)
   fade(g,x+26,26,193,119,'#ffe9ae65','#ffe8b001')
  }
 })
 nightElevation(art.deck,128,g=>{
  for(let x=0;x<512;x+=170){
   rect(g,'#f4fdde',x+23,40,100,4)
   fade(g,x+11,44,132,160,'#fdedbe43','#fff4d001')
  }
 })
 nightElevation(art.apartment,512,g=>{
  for(const i of [0,2,5,10,11,12]){
   const x=i%4*128+9,y=floor(i/4)*256+29
   const c=i===2||i===11?'#bfdef8a8':'#ffdc8ec7'
   for(let j=0;j<4;j++){
    rect(g,c,x+j*29,y,24,56)
    rect(g,c,x+j*29,y+61,24,55)
   }
   rect(g,'#ffeabc',x,y,111,4)
  }
 })
}
export function prepareStreets(){
 if(art.alphabet)return
 art.alphabet=words()
 art.heritage=Array.from({length:6},(_,i)=>shophouse(i))
 art.windows=Array.from({length:4},(_,i)=>storefront(i))
 art.deck=surface(512,256,openDeck)
 art.apartment=surface(512,512,g=>{
  g.scale(1,.5)
  for(let i=0;i<4;i++){apartment(g);g.translate(0,256)}
 })
 art.corridor=surface(512,256,corridor)
 nightLights()
 art.garage=surface(512,128,g=>{
  fade(g,0,0,512,128,'#0b131b','#4b585c','#202e35')
  for(let x=0;x<512;x+=128){
   rect(g,'#788384',x,19,14,83)
   rect(g,'#ffe6a7',x+43,28,42,2)
   let c=['#772c26','#d2c8ba','#75828c','#494975'][x>>7]
   rect(g,c,x+26,67,74,26);rect(g,c,x+35,54,56,19)
   rect(g,'#314552',x+39,56,48,12)
   for(let j=0;j<2;j++)rect(g,'#ce7666',x+27+j*61,73,11,6)
  }
  for(const j of [67,75,83])rect(g,'#859099',0,j,512,2)
  rect(g,'#bfbfb7',0,91,512,37)
  rect(g,'#eceae2',0,0,512,18)
  for(let x=0;x<512;x+=256)rect(g,'#d9d6cb',x,10,15,93)
 })
 art.tile=surface(128,128,g=>{
  rect(g,'#baa991',0,0,128,128)
  for(let i=0;i<128;i+=32)for(let j=0;j<128;j+=32){
   rect(g,'#d9c9ab',i+1,j+1,30,30)
   stroke(g,'#a36549',3,i+16,j+2,i+30,j+16,i+16,j+30,i+2,j+16,i+16,j+2)
   disk(g,i+16,j+16,3.8,'#658678')
  }
 })
 art.lantern=surface(64,128,g=>{
  rect(g,'#452c25',31,0,2,19);rect(g,'#e2a32f',24,15,16,9)
  for(let j=0;j<8;j++)rect(g,j%2?'#d69431':'#bf3626',24+j*2,78,1.8,39)
  rect(g,'#fcbd39',19,74,26,9)
  disk(g,32,47,30,'#9e191c');disk(g,28,45,26,'#dc3320')
  disk(g,25,41,17,'#f85624')
  for(let j=23;j<76;j+=6)rect(g,'#a81c1a',32-29*Math.sqrt(1-((j-48)/30)**2),j,58*Math.sqrt(1-((j-48)/30)**2),1.2)
 },2)
 art.terra=surface(128,128,g=>{
  rect(g,'#c47656',0,0,128,128)
  for(let i=0;i<128;i+=16)for(let j=0;j<128;j+=22){
   rect(g,'#7c4a35',i,j,16,3);rect(g,'#9e5736',i,j+1,8,22);rect(g,'#de9572',i+8,j,3,19)
  }
 })
 art.hvac=surface(64,32,g=>{
  rect(g,'#d6d5ce',0,0,64,32);disk(g,18,16,13,'#5a6666')
  for(let j=0;j<8;j++)rect(g,'#bdc4be',3,6+j*3,30,1)
  for(let j=0;j<6;j++)rect(g,'#959a96',41+j*3,7,1,18)
 })
 art.bush=surface(256,128,g=>{
  for(let i=0;i<3200;i++){
   const x=128+119*S(i*659.56),y=85+42*S(i*1.343)-32*C(x*.094)
   const color=y<54?'#8fb951':y<91?'#527c39':'#33532a'
   disk(g,x,y,2+3.6*abs(S(i)),i%5?color:'#46702d')
  }
 })
}

// Find the named street, the nearest vehicular carriageway and the immediate
// kerb from a single neighbourhood query. A shophouse often has an alley much
// closer to its centroid than its public entrance.
function streetsAt(x,z,street,bounds){
 let nearest=null,named=null,drive=null
 const segments=[],[l,r,n,f]=bounds
 nearby(x,z,o=>{
  for(const s of o.r){
   const [id,a,b,u,v,len,lo,hi]=s
   if(lo>1.8&&hi>1.8)continue
   const w=db.roads[id]
   if(w[3]&4)continue
   const h=clamp((x-a)*u+(z-b)*v,0,len),xx=a+h*u,zz=b+h*v
   const gap2=(x-xx)**2+(z-zz)**2
   if(gap2<((r-l+f-n)*.5+19)**2)segments.push(s)
   if(gap2>16900)continue
   const name=db.names[w[4]]
   const match=street&&street===name&&(!named||named.r2>gap2)
   const main=w[0]<6&&w[1]>=40&&(!drive||drive.r2>gap2)
   const close=!nearest||nearest.r2>gap2
   if(match||main||close){
    const rd={x:xx,z:zz,u,v,w,name,r2:gap2,d:Math.sqrt(gap2)}
    if(match)named=rd
    if(main)drive=rd
    if(close)nearest=rd
   }
  }
 })
 if(!nearest)return null
 let road=nearest
 if(named&&named.d<nearest.d+50)road=named
 else if(!nearest.name&&nearest.w[0]===6&&drive&&drive.d<nearest.d+14)road=drive
 road.clearance=(x,z)=>{
  let gap=30
  for(const [id,a,b,u,v,len]of segments){
   const h=clamp((x-a)*u+(z-b)*v,0,len)
   const d2=(x-a-h*u)**2+(z-b-h*v)**2
   if(d2<(gap+16)**2)gap=min(gap,Math.sqrt(d2)-db.roads[id][1]*.05)
  }
  return gap
 }
 return road
}
function frontage(b){
 // Tie the public edge of a unit to the road it faces, even if its OSM
 // outline was stored clockwise instead of counterclockwise.
 const [kind,ht,,a,,x,z]=b,sg=b.sg||{}
 const finish=estateFinish(sg,b.hdb)
 const carpark=(sg.type==='parking'||sg.type==='garage'||(finish?.flags&9)===8)&&ht>=78
 const retailPodium=!!sg.name&&(/(?:Hotel|Hilton|Centre|Center|Tower|Mall|Orchard|Plaza|Arcade|Galleria|Market|Atrium|Square|Shopping|Bank|Exchange|Court|Gallery|Suites|Hawker)/i.test(sg.name)||/^(office|retail|hotel|commercial)$/.test(sg.type))
 const home=!!(finish?.flags&1||kind===1&&!retailPodium)&&ht>=119&&!carpark
 const apron=kind===2||kind===4||home||retailPodium||carpark
 const nearCentre=x>1330&&x<5320&&z>3600&&z<8810
 const nearKatong=x>7650&&x<11000&&z>1600&&z<5530
 if(!apron&&!nearCentre&&!nearKatong&&!sg.name&&!historic.test(sg.street)&&!b.tenants&&!b.market&&!b.conserved)return
 if(!apron&&!sg.name&&/^(house|detached|semidetached_house|bungalow)$/.test(sg.type)&&!historic.test(sg.street))return
 if(!apron&&/Church|Temple|Mosque|Shrine|Synagogue|Cathedral/.test(sg.name))return
 let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity
 for(let i=0;i<a.length;i+=2){xmin=min(xmin,a[i]);xmax=max(xmax,a[i]);zmin=min(zmin,a[i+1]);zmax=max(zmax,a[i+1])}
 const bounds=[xmin,xmax,zmin,zmax]
 const names=b.tenants||[]
 const heritagePlot=ht>=57&&ht<=165&&(a.length<=40||b.conserved)&&kind!==4&&!home
 if(!apron&&!names.length&&!heritagePlot)return
 const road=streetsAt(x,z,sg.street,bounds)
 if(!road)return
 const street=sg.street||road.name||''
 const heritage=heritagePlot&&!carpark&&(historic.test(street)||historic.test(road.name)||sg.type==='shophouse'||!!b.conserved&&/^(?:retail|terrace|commercial|residential|apartments|house|yes)$/.test(sg.type))
 if(!apron&&!names.length&&!heritage)return
 const hits=[]
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  let u=a[i]-a[j],v=a[i+1]-a[j+1],w=hypot(u,v)
  if(w<(heritage?3.46:5.1))continue
  const cx=(a[i]+a[j])*.5,cz=(a[i+1]+a[j+1])*.5
  u/=w;v/=w
  if(inside(a,cx-v*.12,cz+u*.12)){u=-u;v=-v}
  const along=(road.x-cx)*u+(road.z-cz)*v
  const away=(road.z-cz)*u-(road.x-cx)*v
  const offset=max(abs(along)-w*.5,0),alignment=abs(u*road.u+v*road.v)
  const nearRoadway=away>=.72&&offset<max(43,w)
  if(!nearRoadway&&(!(home||carpark)||w<10))continue
  const e={x:cx,z:cz,a:Math.atan2(v,u),w,u,v}
  e.doors=doorsOnWall(e,b)
  e.score=(nearRoadway?0:170)+abs(away)+offset*1.6-alignment*12-min(w,20)*.5-(e.doors.length?e.doors[0].main?18:6:0)
  hits.push(e)
 }
 hits.sort((a,b)=>a.score-b.score)
 const edges=[]
 for(const t of hits){
  if(edges.length>=(carpark?8:home?5:1))break
  if(edges.length&&t.w<10)continue
  let gap=road.clearance(t.x,t.z)
  // Check the whole extrusion, including the ends of long shop rows.
  const n=Math.ceil(t.w/.72)
  for(let k=0;k<=n&&gap>.6;k++){
   const along=(k/n-.5)*t.w
   gap=min(gap,road.clearance(t.x+along*t.u,t.z+along*t.v))
  }
  if(gap<.89)continue
  let d=clamp(gap-.67,.18,home?3.4:2.8)
  // The top corner of a double-decker can sweep past the kerb.
  // Recess the awning along its whole width on these bends.
  for(let k=0;k<=n&&d>.18;k++){
   const along=(k/n-.5)*t.w
   const X=t.x+along*t.u,Z=t.z+along*t.v
   while(d>.18&&coachPath(X-t.v*d,Z+t.u*d,.49))d=max(.18,d-.37)
  }
  if(inside(b[3],t.x-t.v*d,t.z+t.u*d))continue
  // A terrace's shared party wall is often closer to the street
  // centroid than the narrow shop entrance. Check the pedestrian
  // corridor against all neighbouring footprints before choosing it.
  if(heritage||names.length||home){
   let blocked=false
   const spacing=heritage?.16:.62
   const count=Math.ceil((t.w-.6)/spacing)
   for(let i=0;i<=count;i++){
    const x=(i/count-.5)*(t.w-.6)
    const p=onWall(t,x,min(.58,d))
    if(inBlock(p.x,p.z)){blocked=true;break}
   }
   if(blocked)continue
  }
  edges.push({...t,d})
 }
 if(!edges.length)return
 const edge=edges[0]
 const old=heritage&&edge.w<=25&&max(xmax-xmin,zmax-zmin)<59
 if(old)edges.length=1
 const wood=old&&/Koon Seng|Blair Road|Everton Road|Spottiswoode/.test(street)&&!names.length
 const cuts=old?lotEdges(edge,b.conserved):[-edge.w/2,edge.w/2]
 const titleSource=b.market?.[0]||sg.name
 const title=titleSource&&titleSource.length<=48&&!/^\d+$/.test(titleSource)&&!names.some(p=>p[0]===titleSource)?titleSource:''
 const business=street&&road.name===street?shopPanels(edge,names,cuts):[]
 if(!old&&!home&&!carpark&&kind!==2&&!business.length&&!title&&kind!==4)return
 let clr=0
 if(/^#[a-f0-9]{6}$/i.test(sg.colour))clr=parseInt(sg.colour.slice(1),16)
 return {edges,street,business,cuts,finish,old,wood,home,title,clr,retailPodium,carpark}
}
function ceiling(w,z,h,c){
 face([-w/2,h,0],[w/2,h,0],[w/2,h,z],[-w/2,h,z],tint(c,.67))
}
function ledge(w,z,h,t,c){
 const a=w/2
 wall(0,h,z,w,t,0,c)
 plane(0,h+t*.5,z*.5,w,z,c)
 for(let s of [-1,1])wall(s*a,h,z/2,z,t,T*.25,c,0,.78)
}
function perennials(x,z,w){
 box(x,.34,z,w,.57,.52,0xb3a796)
 wall(x,.81,z,w*.98,1.12,0,WHITE,art.bush)
 wall(x,.78,z+.134,w*.91,.85,0,WHITE,art.bush,.84)
}
function commercialSign(name,zh,x,y,z,length,height,color,fg){
 if(!name)return
 wall(x,y,z,length,height,0,color,0,.95)
 wall(x,y-height*.45,z+.004,length,height*.024,0,fg)
 const two=zh&&zh!==name&&[...zh].every(ch=>lettering.has(ch))
 if(two)text(zh,x,y+.195*height,z+.013,length*.86,height*.46,fg)
 text(name,x,y-(two?.226:0)*height,z+.013,length*.93,height*(two?.248:.595),fg)
}
function signs(w,front,seed,caption,business,old){
 if(caption&&!business.length)commercialSign(caption,'',0,3.28,front,min(10,w-.24),.712,0x0c4d49,0xffe4ae)
 for(const [j,{p:[name,zh,category],x,span}]of business.entries()){
  if(![...name].every(ch=>lettering.has(ch)))continue
  const color=category==='bank'?0x202d41:category==='pharmacy'?0x28636a:
   [/restaurant|food_court/.test(category)?0x8f2d25:0x2e414e,0x0c4d49,0x673829,0x1f3851,0x8d3524][(j+seed)%5]
  commercialSign(name,zh,x,old?3.28:3.01,front,span,old?.712:.817,color,old?0xffe4ae:0xf9f5e9)
 }
}
function historicRow(edge,sg,h,seed,data){
 const {d,w}=edge,depth=min(d,1.58),front=depth+.048
 const upper=h-3.71,levels=clamp(round(sg.levels||h/3.8)-1,1,3),units=clamp(round(w/5.82),1,4)
 const style=seed%6,tone=data.clr||[0x91b9b9,0xf0c695,0x9eaf94,0xda9eaa,0xeee5ce,0x97b3cc][style]
 for(let j=1;j<data.cuts.length;j++){
  const a=data.cuts[j-1],b=data.cuts[j],width=b-a
  const bays=data.cuts.length>2?1:units
  wall((a+b)/2,3.65+upper*.5,.068,width,upper,0,WHITE,art.heritage[(style+j-1)%6],.96,bays,levels)
  if(j>1)box(a,3.65+upper*.5,.16,.18,upper,.21,mortar)
 }
 for(let i=1;i<levels;i++)ledge(w,.31,3.65+upper*i/levels,.154,mortar)
 const eaves=min(d,.68)
 face([-w/2,h+.44,-.49],[w/2,h+.44,-.49],[w/2,h-.04,eaves],[-w/2,h-.04,eaves],WHITE,art.terra,1,w/1.43,1)
 ledge(w,eaves,h-.085,.117,0x655244)
 for(const s of [-1,1]){
  const x=s*(w*.5-.128)
  box(x,h*.5+1.79,.13,.198,h-3.59,.17,mortar)
  if(seed%2===0)box(x-s*.108,h*.5+1.75,.163,.063,h-3.58,.071,slate)
 }
 if(data.wood){
  wall(0,1.83,.09,w,3.68,0,WHITE,art.heritage[style],.87,units,1)
  wall(0,1.31,.161,1.68,2.61,0,0x493b33)
  wall(0,1.31,.185,.045,2.61,0,mortar)
  if(depth>.78)for(const s of [-1,1])perennials(s*w*.31,.55,min(1.48,w*.22))
  ledge(w,.35,3.62,.18,mortar)
  return
 }
 plane(0,.078,depth/2,w,depth,WHITE,art.tile,w/1.72,1)
 wall(0,.051,depth,w,.095,0,0xbab6a6)
 wall(0,1.58,.083,w,3.11,0,WHITE,art.windows[(seed>>2)%4],.79,units)
 wall(0,3.36,.085,w,.63,0,tone)
 ledge(w,depth,3.34,.726,tone)
 ceiling(w,depth,2.976,0xe2dcce)
 for(const cut of data.cuts){
  if(depth<1.18)continue
  const x=clamp(cut,-w/2+.166,w/2-.166)
  box(x,1.54,depth-.187,.334,3.04,.309,mortar)
  wall(x,.46,depth-.019,.323,.83,0,tone,0,.85)
  box(x,2.87,depth-.183,.437,.17,.382,mortar)
 }
 signs(w,front,seed,data.title,data.business,true)
 if(sg.number){
  if(!data.business.length&&!data.title){
   wall(0,3.29,front,min(1.46,w*.37),.506,0,mortar)
   text(sg.number,0,3.29,front+.009,min(1.35,w*.337),.36,0x3b3b31)
  }
  const left=-w/2+.17
  wall(left,2.12,depth-.017,.311,.217,0,0x254a58)
  text(sg.number,left,2.12,depth-.003,.282,.183,WHITE)
 }
 if(d>1.01&&/Pagoda|Trengganu|Kreta Ayer|Temple Street|Smith Street|Sago Street|Mosque Street/.test(data.street)){
  for(const s of [-1,1]){
   const x=s*(w*.5-.568)
   wall(x,2.482,depth-.16,.517,1.01,0,WHITE,art.lantern)
   wall(x,2.482,depth-.16,.517,1.01,T*.25,WHITE,art.lantern)
  }
 }
 if(seed%3!==1&&d>1.25){
  const awning=seed%2?0x9d352b:0x28574f
  const a=w*.465,z=depth+min(.55,d-depth+.2)
  face([-a,2.97,depth-.152],[a,2.97,depth-.152],[a,2.689,z],[-a,2.689,z],awning)
  wall(0,2.604,z,w*.93,.178,0,awning)
  wall(0,2.55,z+.004,w*.93,.021,0,mortar)
 }
}
function garage(edge,sg,h,seed,main,data){
 const {w}=edge,levels=clamp(round(data.finish?.floors||sg.levels||h/3),2,12)
 const col=data.clr||data.finish?.band||swatch[seed%swatch.length]
 wall(0,h*.5,.081,w,h,0,WHITE,art.garage,.93,max(1,round(w/12)),levels)
 for(let j=1;j<=levels;j++)wall(0,h*j/levels-.29,.139,w,.33,0,col)
 if(main&&sg.number){
  wall(0,h-1.39,.203,4,1.74,0,0x284760)
  text('P  '+sg.number,0,h-1.39,.234,3.7,1.23)
 }
}
function hdbEdge(edge,sg,h,seed,data,main){
 const {w,d}=edge,levels=clamp(round(data.finish?.floors||sg.levels||(h-.75)/3.05),3,54)
 const z=min(d,1.53),col=data.clr||data.finish?.band||swatch[seed%swatch.length]
 const deck=3.23,side=w*.5
 const n=clamp(round(w/6.5),1,10)
 const breezeway=w>14&&(main?(data.finish?data.finish.era<2:seed%3===0):(edge.u+edge.v<-.3))
 wall(0,(h+deck)*.5,.08,w,h-deck,0,WHITE,breezeway?art.corridor:art.apartment,.98,max(1,round(w/9.8)),(levels-1)/(breezeway?1:4))
 for(let s of [-1,1])wall(s*(side-.31),(h+deck)*.5,.119,.57,h-deck,0,col)
 if(w>15){
  // Deep corridors are a separate geometry layer on the street elevation.
  const floors=min(16,levels-1)
  for(let j=0;j<floors;j++){
   const y=deck+j*(h-deck)/(levels-1)
   wall(0,y+.17,.23,w,.33,0,j%4?mortar:col)
   plane(0,y+.337,.12,w,.23,mortar)
   if(j%3===1&&main&&!breezeway){
    const x=(j%2?1:-1)*side*.57
    box(x,y+.76,.262,.93,.524,.389,0xc7c4bc)
    wall(x,y+.76,.462,.937,.52,0,WHITE,art.hvac)
   }
  }
 }
 if(w>=16){
  const x=(seed%2?1:-1)*side*.72
  box(x,(h+deck)*.5,.31,.42,h-deck,.28,col)
  wall(x,(h+deck)*.5,.456,.155,h-deck,0,mortar)
 }
 const shops=main&&data.business.length
 wall(0,1.59,.093,w,3.2,0,WHITE,shops?art.windows[seed%3]:art.deck,.85,n,1)
 plane(0,.065,z/2,w,z,0xb8b9b2)
 for(let j=0;j<=n&&z>.78;j++){
  const x=clamp((j/n-.5)*w,-side+.21,side-.21)
  if(edge.doors.some(p=>abs(x-p.along)<1.18))continue
  box(x,1.53,z-.209,.393,3.06,.42,mortar)
  wall(x,.432,z+.009,.395,.756,0,col)
 }
 ledge(w,z+.06,3.057,.37,col)
 ceiling(w,z,2.88,mortar)
 if(!main){
  // Small vented service lockers in a side bay, clear of a mapped door.
  if(data.finish&&w>17&&!edge.doors.length&&z>1.17&&edge===data.edges[1]){
   const at=-side+.5+w/n*.5
   wall(at,1.24,.156,2.64,2.45,0,0x435156)
   for(let i=0;i<9;i++)wall(at,.34+.21*i,.171,2.44,.066,0,0x81938c)
   wall(at,1.21,.18,.07,2.38,0,0x697473)
   box(at,2.58,.41,3,.13,.81,mortar)
  }
  return
 }
 if(shops)signs(w,z+.09,seed,'',data.business,false)
 const ww=min(w-.21,5.82),roof=min(3.04,d)
 const door=clamp(edge.doors[0]?.along||0,(ww-w)*.5,(w-ww)*.5)
 if(sg.number&&data.finish){
  const span=min(2.84,w-.27),at=side-span*.5-.11
  wall(at,4.66,.494,span,1.32,0,slate)
  wall(at,4.66,.502,span-.09,1.23,0,col)
  text(sg.number,at,4.7,.524,span-.26,.856,WHITE)
 }
 if(shops&&sg.number){
  wall(side-1.64,h*.77,.475,2.8,2.13,0,col)
  text(sg.number,side-1.64,h*.77,.51,2.5,1.43,WHITE)
 }
 if(shops)return
 local(door,0,0,0,()=>{
 if(roof>z+.5){
  box(0,2.864,roof*.5,ww,.24,roof,mortar,true)
  for(let s of [-1,1])box(s*(ww*.5-.16),1.4,roof-.225,.235,2.8,.213,slate)
  plane(0,.078,roof*.5,ww,roof,0xb7b9b4)
  plane(0,2.716,roof*.66,1.6,.126,0xffecc6,LIT)
 }
 if(sg.number){
  const length=sg.street?ww:2.18
  wall(0,3.04,roof+.123,length,.834,0,mortar)
  text(sg.number,sg.street?-ww*.314:0,3.036,roof+.147,ww*.291,.615,0x27374a)
  if(sg.street)text(sg.street,ww*.146,3.05,roof+.146,ww*.59,.399,0x27374a)
  if(w>9){
   const at=side-1.68-door
   wall(at,h*.77,.428,2.92,2.31,0,col)
   text(sg.number,at,h*.77,.481,2.5,1.58,WHITE)
  }
 }
 })
 if(w>14&&d>1.46&&abs(-w*.31-door)>4.3)perennials(-w*.31,.73,min(4.58,w*.22))
}
function lobby(edge,sg,h,seed,data,kind){
 const {w,d}=edge,depth=min(d,kind===2?2.76:1.85),col=data.clr||trims[seed%trims.length]
 const school=kind===4,glass=kind===2
 const cap=min(h-.5,glass?4.52:3.84)
 const n=clamp(round(w/6.05),1,18)
 wall(0,cap*.49,.092,w,cap*.98,0,WHITE,art.windows[data.business.length?seed%4:2],.91,n)
 if(depth>1.12){
  for(let i=0;i<=n;i++){
   const x=clamp((i/n-.5)*w,-w/2+.185,w/2-.185)
   box(x,cap*.48,depth-.235,.252,cap*.96,.234,glass?slate:mortar)
   if(i<n)plane(x+w/n*.5,cap-.192,depth/2,1.38,.098,0xfbeccf,LIT)
  }
  plane(0,.072,depth/2,w,depth,0xb9b6ab)
 }
 ledge(w,depth+.029,cap-.02,.247,glass?gun:col);ceiling(w,depth,cap-.16,slate)
 if(data.title){
  const length=min(w-.22,16.7)
  commercialSign(data.title,'',0,cap+.194,depth+.044,length,.851,school?col:gun,0xf4f7f8)
 }
 if(data.business.length)signs(w,.165,seed,'',data.business,false)
 if(glass&&w>12){
  for(let i=0;i<=n;i++){
   let x=clamp((i/n-.5)*w,-w/2+.15,w/2-.15)
   box(x,(cap+h)*.5,.172,.145,h-cap,.257,0x9daeb6)
  }
  if(depth>1.38)for(let s of [1,-1])perennials(s*w*.336,.574,min(w*.16,4.2))
 }
}
// Jurong West 64 and 65. The station-facing gables are usually only
// 6–7 m wide and far from the lobby on the addressed service road.
// Keep the polyline of each HDB slab, including the recesses between bays.
const jwPaint={
 '608':[0xeee3d0,0x7798a0,0x365365],
 '658C':[0xe4e8e7,0x547fa1,0xb14f43],'658D':[0xe4e8e7,0x547fa1,0xb14f43],
 '662A':[0xf4e4c8,0xc27758,0x923f39],'662B':[0xf4e4c8,0xc27758,0x923f39],
 '664C':[0xf5e7da,0xd9894a,0x983c2d]
}
export function pioneerFront(b){
 const [kind,ht,base,a,,x,z]=b,num=b.sg?.number
 if(x< -13400||x> -12900||z<1250||z>1484||kind!==1||base||!jwPaint[num])return
 const sign=z>1370?-1:1,edges=[]
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  const w=hypot(a[i]-a[j],a[i+1]-a[j+1])
  if(w<3.4)continue
  const X=(a[i]+a[j])*.5,Z=(a[i+1]+a[j+1])*.5
  let u=(a[i]-a[j])/w,v=(a[i+1]-a[j+1])/w
  if(inside(a,X-v*.15,Z+u*.15)){u=-u;v=-v}
  if(sign*u<.68||sign*(Z-z)<3||inside(a,X-v*.69,Z+u*.69))continue
  edges.push({X,Z,w,a:Math.atan2(v,u)})
 }
 edges.sort((a,b)=>sign*(b.Z-a.Z))
 if(!edges.length)return
 return {edges,number:num,paint:jwPaint[num],levels:b.sg.levels,h:ht*.1}
}
function westGable({edges,number,paint,levels,h}){
 const [wallColour,panel,accent]=paint
 const floor=(h-3.23)/(levels-1)
 const main=edges.find(e=>e.w>5.8)
 for(const edge of edges){
  const {X,Z,w,a}=edge
  local(X,0,Z,a,()=>{
   const top=h-3.23,end=w*.5-.34
   const bands=number==='664C',rail=number==='608'||bands
   wall(0,3.23+top/2,.22,w,top,0,WHITE,rail?art.corridor:art.apartment,1,Math.max(1,round(w/7.6)),(levels-1)/(rail?1:4))
   for(const side of [-1,1]){
    box(side*end,3.23+top/2,.26,.59,top,.45,wallColour)
    wall(side*end,3.23+top/2,.503,.28,top,0,panel)
   }
   const center=Math.min(w*.248,1.71)
   if(!rail)box(0,3.23+top/2,.35,center,top,.18,number.startsWith('658')?accent:panel)
   for(let j=1;j<levels;j++){
    const y=h-j*floor
    box(0,y+.122,.333,w,.236,.32,j%2&&bands?panel:wallColour)
    if(!rail){
     wall(0,y+1.13,.52,center*.69,1.17,0,0x5b7079)
     wall(0,y+1.12,.535,.06,1.16,0,wallColour)
     wall(0,y+1.13,.544,center*.7,.06,0,wallColour)
    }
   }
   box(0,h-.08,.28,w+.061,.28,.58,panel,true)
   if(edge!==main)return
   for(const [y,size] of [[h-floor*1.52,.93],[number==='662A'?11.28:7.85,.74]]){
    const width=min(5.76*size,w-.35)
    box(0,y,.55,width,2.86*size,.17,wallColour)
    text(number,0,y,.66,width-.24,2.16*size,accent)
   }
  })
 }
}
export function streetDetails(b){
 const [kind,ht,base]=b,hide=b[7],sg=b.sg||{}
 if(hide||base||ht<39||kind===3&&sg.type!=='parking'||excluded.test(sg.type))return
 let data=premises.get(b)
 if(data===undefined){data=frontage(b)||null;premises.set(b,data)}
 return data
}
export function streetFacade(b){
 const [kind,ht,,,,x,z]=b,sg=b.sg||{},data=streetDetails(b)
 if(b[7])return
 const frontage63=pioneerFront(b)
 if(frontage63)westGable(frontage63)
 if(!data)return
 const h=ht*.1,seed=abs((round(23*x)*196613^round(z*73))|0)
 for(let i=0;i<data.edges.length;i++){
  const edge=data.edges[i]
  if(terminalFrontage(b,edge))continue
  local(edge.x,0,edge.z,edge.a,()=>{
   if(data.old)historicRow(edge,sg,h,seed,data)
   else if(data.home)hdbEdge(edge,sg,h,seed,data,!i)
   else if(data.carpark)garage(edge,sg,h,seed,!i,data)
   else lobby(edge,sg,h,seed,data,data.retailPodium?2:kind)
  })
 }
}

