// Original Singapore right-hand-drive cars. Local -Z is forward. Body stations
// specify z, half beam as a fraction of body width, shoulder and centre height.
// Each section is sampled through the wheel openings, not laid over the tyres.
import {drawPedals,wheelAngle,wheelRoll} from './sg-running.js'
import {gearLabel} from './driver.js'
import {PI,T,S,C,clamp,model,face,patch,wall,box,blob,plane,WHITE} from './geo.js'
import {LIT,surface} from './render.js'
import {personalCars} from './sg-cars.js'
import {drawWindscreen,windscreen} from './sg-glass.js'
import {drawLights,lamps} from './sg-lamps.js'
import {rect,txt} from './paint.js'

const metal=0xbecdd4,steel=0x56636d,ink=0x091017,rubber=0x171d23,trim=0x25303a
const sides=[-1,1],cars=new Map()
const styling={
 e200:{
  color:0x294763,bright:0x6f94b4,seat:0xad7959,accent:0x71dbea,plate:'SGB 214',
  body:[[-2.4745,.88,.745,.793],[-2.28,.956,.82,.85],[-1.69,1,.87,.926],[-1.09,.992,.904,.982],[-.58,.98,.916,.99],[.3,.984,.939,1.01],[1.36,1,.993,1.039],[1.89,.991,.997,1.042],[2.29,.955,.929,.989],[2.4745,.868,.865,.931]],
  // z, glass half beam at belt, roof half beam, roof centreline
  cabin:[[-1.205,.794,.779,.936],[-.91,.806,.747,1.133],[-.53,.819,.70,1.345],[-.34,.832,.693,1.421],[.03,.834,.69,1.46],[.45,.833,.68,1.468],[.87,.82,.667,1.437],[1.071,.813,.658,1.391],[1.39,.797,.64,1.24],[1.815,.747,.638,1.002]],
  glass:[-.385,1.029],doors:[-.98,.287,1.412],pillar:.242,quarter:1.166,
  skirt:.136,tail:.81,bulge:.095,mirror:-.736
 },
 carrera:{
  color:0xd52f2a,bright:0xff8772,seat:0x432323,accent:0xff5540,plate:'SGC 992',
  body:[[-2.271,.829,.492,.552],[-2.16,.929,.631,.623],[-1.96,.955,.734,.696],[-1.58,.984,.818,.769],[-1.23,.978,.849,.795],[-.963,.951,.848,.85],[-.37,.928,.847,.91],[.31,.939,.866,.934],[.89,.985,.94,.984],[1.38,1,.955,.972],[1.82,.982,.884,.94],[2.138,.928,.821,.885],[2.271,.844,.753,.797]],
  cabin:[[-1.035,.724,.71,.838],[-.796,.73,.68,.989],[-.389,.741,.623,1.205],[-.18,.754,.618,1.265],[.157,.771,.61,1.302],[.515,.764,.597,1.286],[.772,.75,.567,1.235],[1.16,.712,.528,1.111],[1.635,.651,.482,.956]],
  glass:[-.288,.716],doors:[-.886,.58],pillar:.546,quarter:1.21,
  skirt:.122,tail:.737,bulge:.096,mirror:-.572
 },
 jazz:{
  color:0x7cb7bb,bright:0xbce5e3,seat:0x354e5b,accent:0x64f3ca,plate:'SGJ 153',
  body:[[-2.0475,.827,.673,.733],[-1.916,.922,.784,.807],[-1.68,.971,.833,.885],[-1.24,1,.856,.953],[-.76,.981,.873,.974],[-.21,.976,.884,.986],[.56,.976,.914,1.017],[1.31,1,.98,1.035],[1.825,.987,1.034,1.067],[2.0475,.908,.995,1.046]],
  cabin:[[-1.35,.74,.701,.912],[-1.131,.754,.69,1.091],[-.78,.762,.678,1.349],[-.511,.766,.68,1.478],[-.232,.768,.682,1.522],[.39,.78,.682,1.535],[1.21,.761,.67,1.521],[1.71,.746,.661,1.483],[1.879,.746,.664,1.377],[2.018,.731,.703,1.012]],
  glass:[-.496,1.76],doors:[-1.046,.116,1.212],pillar:.11,quarter:1.231,
  skirt:.161,tail:.906,bulge:.107,mirror:-.719
 }
}
function interpolate(table,z){
 const last=table.length-1
 if(z<=table[0][0])return table[0]
 if(z>=table[last][0])return table[last]
 let i=0
 while(table[i+1][0]<z)i++
 const a=table[i],b=table[i+1],len=b[0]-a[0],t=(z-a[0])/len
 // Shape preserving Hermite segments keep the rolling shoulders smooth
 // while holding the exact extrema at the specified body stations.
 return a.map((v,j)=>{
  if(!j)return z
  const slope=k=>(table[k+1][j]-table[k][j])/(table[k+1][0]-table[k][0])
  const m=slope(i)
  const tangent=n=>n*m>0?2*m*n/(m+n):0
  const left=i?tangent(slope(i-1)):m,right=i+1<last?tangent(slope(i+1)):m
  return v+(b[j]-v)*t*t*(3-2*t)+len*t*(1-t)*(left*(1-t)-right*t)
 })
}
function stations(table,spacing){
 const zs=[table[0][0]]
 for(let i=1;i<table.length;i++){
  const a=table[i-1][0],b=table[i][0],n=Math.ceil((b-a)/spacing)
  for(let j=1;j<n;j++)zs.push(a+(b-a)*j/n)
  zs.push(b)
 }
 return zs
}
const bodyAt=(p,z)=>interpolate(p.body,z)
function section(p,z){
 const [,scale,y,centre]=bodyAt(p,z),w=p.W*scale
 let sill=p.skirt
 for(const a of p.axles){
  const d=z-a.z,r=a.radius+(p.hatch?.048:.036)
  if(Math.abs(d)<=r+1e-6)sill=a.radius+Math.sqrt(Math.max(0,r*r-d*d))
 }
 return {w,sill,y,centre,z}
}
function chine(p,s,z){
 const q=section(p,z),{w,sill,y,centre}=q
 const line=(k,h)=>[s*w*k,h,z]
 return [
  line(.934,sill),line(.974,sill+.09*(y-sill)),line(.998,sill+.41*(y-sill)),
  line(1,sill+.76*(y-sill)),line(.993,y-.024),line(.976,y),
  line(.94,y+.015),line(.842,y+(centre-y)*.55+.025),line(.705,centre+.006),
  line(.53,centre-.012),line(.447,centre-.003),line(0,centre)
 ]
}
function profile(p){
 const zs=new Set(stations(p.body,.093))
 for(const a of p.axles){
  const r=a.radius+(p.hatch?.048:.036)
  for(let i=0;i<=28;i++)zs.add(a.z+r*C(i*PI/28))
  for(const s of sides)zs.add(a.z+s*(r+.002))
 }
 return [...zs].sort((a,b)=>a-b)
}
function hull(p,rod){
 const {color,L,hatch}=p
 const zs=profile(p)
 for(const s of sides){
  let prev=chine(p,s,zs[0])
  for(const z of zs.slice(1)){
   const next=chine(p,s,z)
   for(let k=0;k<next.length-1;k++){
    const paint=k===0&&hatch?trim:color
    const pt=(row,i)=>[...row[i],.5+row[i][2]/(2*L),[.997,.91,.63,.35,.274,.24,.195,.148,.106,.07,.039,.004][i]]
    patch(pt(prev,k),pt(next,k),pt(next,k+1),pt(prev,k+1),p.lacquer,k===0&&hatch?paint:WHITE,s===1?.96:1)
   }
   prev=next
  }
  for(const a of p.axles){
   const r=a.radius+(hatch?.048:.036),lip=hatch?.037:.016
   const pt=(t,r,offset)=>[s*(section(p,a.z+C(t)*r).w+offset),a.radius+S(t)*r,a.z+C(t)*r]
   for(let j=0;j<28;j++){
    const t=j*PI/28,u=(j+1)*PI/28
    face(pt(t,r,.004),pt(u,r,.004),pt(u,r,-.25),pt(t,r,-.25),ink)
    face(pt(t,r,.004),pt(u,r,.004),pt(u,r+lip,.003),pt(t,r+lip,.003),hatch?trim:color,0,.75+.4*S(t))
    face(pt(t,r,-.245),pt(u,r,-.245),[s*(a.track-.19),p.skirt,a.z],null,ink)
   }
   for(const dir of sides){
    const z=a.z+dir*r,x=s*section(p,z).w
    box(x,(p.skirt+a.radius)*.5,z+dir*lip*.4,.022,a.radius-p.skirt+.021,lip,hatch?trim:rubber)
   }
  }
  const [front,rear]=p.axles
  const start=front.z+front.radius+.05,end=rear.z-rear.radius-.05
  for(let j=0;j<12;j++){
   const t=start+(end-start)*j/12,z=start+(end-start)*(j+1)/12
   const a=section(p,t).w,b=section(p,z).w
   face([s*a,p.skirt,t],[s*b,p.skirt,z],[s*b,p.skirt+.098,z],[s*a,p.skirt+.098,t],hatch?trim:color,0,.73)
   rod([s*a,p.skirt+.053,t],[s*b,p.skirt+.053,z],.009,p.sport?ink:metal,5)
  }
  for(const [j,z] of p.doors.entries()){
   const offset=j===0?-.043:j===p.doors.length-1?-.34:.012
   const seam=[]
   for(let i=0;i<=7;i++){
    const t=i/7,f=z+offset*t*t,q=section(p,f),y=q.y-(q.y-p.skirt-.1)*t
    if(q.sill>y)break
    const k=(y-q.sill)/(q.y-q.sill)
    const scale=k<.09?.934+.04*k/.09:k<.41?.974+.024*(k-.09)/.32:k<.76?.998+.002*(k-.41)/.35:1-.024*(k-.76)/.24
    seam.push([s*(q.w*scale+.006),y,f])
   }
   for(let i=1;i<seam.length;i++)rod(seam[i-1],seam[i],.0045,ink,4)
   if(j){
    const q=section(p,z-.192)
    // Follow the beltline as it tapers in towards the side glazing.
    blob(s*q.w*.984,q.y-.071,z-.192,.011,.022,.089,trim,12,5)
    blob(s*q.w*.993,q.y-.067,z-.192,.012,.015,.084,hatch?color:metal,12,5)
   }
  }
 }
 plane(0,p.skirt,0,p.W*1.78,L*2-.085,ink)
}
function canopy(p,rod,window){
 const {hatch,sport,cabin,glass,color}=p
 const first=cabin[0][0],last=cabin.at(-1)[0]
 const panel=(s,z,t)=>{
  const [,w,k,h]=interpolate(cabin,z),q=section(p,z)
  const y=q.y-.031
  return [s*(w+(k-w)*t+.016*S(t*PI)),y+(h-.042-y)*t,z]
 }
 const top=(z,f)=>{
  const [,,k,h]=interpolate(cabin,z)
  return [k*f,h-.042*f*f,z]
 }
 const a=glass[0],b=glass[1]
 const points=[...new Set([...stations(cabin,.109),a,b,p.pillar-.044,p.pillar+.044,p.quarter-.03,p.quarter+.03,
   ...(hatch?[-.88,-.836]:[])])].sort((a,b)=>a-b)
 for(let i=1;i<points.length;i++){
  const z=points[i-1],e=points[i],mid=(z+e)*.5,front=mid<a,rear=mid>b
  const roof=hatch?ink:color
  for(let j=-7;j<7;j++){
   const pt=(q,k)=>[...top(q,k/7),.5+k/14,front?(a-q)/(a-first):rear?(q-b)/(last-b):.5]
   const glassPanel=(front||rear||p.id==='e200'&&mid<.87)&&Math.abs(j+.5)<6
   patch(pt(z,j),pt(z,j+1),pt(e,j+1),pt(e,j),glassPanel?window:0,glassPanel?WHITE:roof,glassPanel?.96:1.14-.14*((j+.5)/7)**2)
  }
  for(const s of sides){
   // Side glazing, quarterlights, pillars, polished surround and waist seal.
   const pillar=Math.abs(mid-p.pillar)<.044||!sport&&Math.abs(mid-p.quarter)<.03||hatch&&Math.abs(mid+.858)<.022
   const tail=sport?mid>1.16:mid>(hatch?1.71:1.39)
   const frontPost=mid<(hatch?-1.131:sport?-.796:-.91)
   const paint=tail||frontPost
   const pt=(q,t)=>[...panel(s,q,t),(q-first)/(last-first),1-t]
   for(let j=0;j<4;j++){
    const f=j*.25,g=f+.25
    patch(pt(z,f),pt(e,f),pt(e,g),pt(z,g),paint||pillar?0:window,paint?roof:pillar?ink:WHITE,paint?.94:.77)
   }
   const belt=(q,f)=>{const v=section(p,q);return [s*v.w*f,v.y+.014,q]}
   face(panel(s,z,0),panel(s,e,0),belt(e,.937),belt(z,.937),color,0,1.07)
   if(!paint){
    const edge=hatch||sport?ink:metal
    rod(panel(s,z,.99),panel(s,e,.99),.013,edge)
    rod(panel(s,z,.036),panel(s,e,.036),.012,edge)
   }
  }
 }
 for(const s of sides){
  const z=p.mirror,[x,y]=panel(s,z,.1),dx=s*(p.W+.033)
  rod([x,y,z],[dx,y+.065,z-.047],.028,trim,9)
  blob(dx,y+.093,z-.075,.111,.062,.077,hatch?ink:color,18,9)
  blob(dx,y+.08,z-.042,.109,.047,.066,trim,16,7)
  blob(dx,y+.09,z+.002,.093,.041,.017,steel,16,6)
  rod([dx-s*.031,y+.08,z-.143],[dx+s*.091,y+.09,z-.102],.007,WHITE)
  if(hatch){
   const rail=(q)=>[s*.565,interpolate(cabin,q)[3]+.011,q]
   for(const q of [-.28,1.46]){
    const [x,y,z]=rail(q)
    box(x,y-.046,z,.06,.081,.22,ink)
   }
   rod(rail(-.36),rail(.39),.021,metal,8);rod(rail(.39),rail(1.57),.021,metal,8)
  }
 }
 if(hatch){
  box(0,1.446,1.865,1.406,.058,.235,ink,true)
  rod([-.45,1.12,2.022],[.258,1.13,2.021],.012,trim)
 }else if(sport){
  for(let i=-9;i<=9;i++)rod([i*.049,.972,1.627],[i*.048,.946,1.942],.012,ink)
 }else {
  for(let j=0;j<6;j++){
   const z=1.172+j*.084
   for(let s of sides)rod(top(z,0),top(z,s*.84),.003,0x687378,4)
  }
 }
}
// Continuous curvature across the bumper, lenses, grille, badges and plate.
// Distortion falls to zero before the wheel well on all three cars.
function roundEnds(p){
 return batch=>{
  for(const vertices of batch.values())for(let i=0;i<vertices.length;i+=8){
   const z=vertices[i+2],d=clamp((Math.abs(z)-p.L+.44)/.44,0,1)
   if(!d)continue
   const t=Math.abs(vertices[i])/p.W,y=vertices[i+1]
   const shoulder=z<0?(p.sport?.38:.5):p.tail-.14
   const setback=.057*clamp((shoulder-y-.11)/.28,0,1)**2+.081*clamp((y-shoulder)/.55,0,1)**2
   vertices[i+2]=Math.sign(z)*Math.min(p.L,Math.abs(z)-d*(.05+setback+p.bulge*t*t*(1.24+.45*t*t)))
  }
 }
}
function ends(p,rod){
 const {L,color,tail,hatch,sport}=p
 for(const side of sides){
  const z=L*side,q=section(p,z),y=q.y,w=q.w,front=side<0
  const rows=chine(p,1,z).map(([x,h])=>[x/w,h])
  for(let i=-10;i<10;i++){
   const pt=(index,j)=>{
    const [k,h]=rows[index],dx=i+j
    return [dx*k*w/10,h,z]
   }
   for(let n=0;n<rows.length-1;n++){
    const tones=[.61,.82,.95,.88,1.18,1.06,1.1,1.09,1.07,1.05,1.03]
    face(pt(n,0),pt(n,1),pt(n+1,1),pt(n+1,0),n===0&&hatch?trim:color,0,tones[n]*(1-.19*((i+.5)/10)**2))
   }
  }
  const fascia=(x,b,width,height,c,d=.01,t=0)=>{
   const steps=Math.max(4,Math.ceil(width*18))
   for(let i=0;i<steps;i++){
    const f=(k,v)=>[x+width*(k/steps-.5),b+height*(.5-v),z+d*side,front?1-k/steps:k/steps,v]
    patch(f(i,0),f(i+1,0),f(i+1,1),f(i,1),t,c)
   }
  }
  const plateY=front?(sport?.305:hatch?.415:.461):hatch?.728:sport?.431:.652
  // Tapered openings, bumper lips and panel reveals follow the wrap of the
  // bodywork. Each band has its own inset, corner radii and highlight.
  function band(x,b,width,height,topWidth,curve,c,d,light=1,texture=0){
   const n=Math.max(6,Math.ceil(width*21))
   for(let j=0;j<n;j++){
    const pt=(i,k)=>{
     const u=2*i/n-1
     return [x+u*(k?topWidth:width)*.5,b+(k-.5)*height+curve*u*u,z+side*d]
    }
    face(pt(j,0),pt(j+1,0),pt(j+1,1),pt(j,1),c,texture,light*(1-.12*(2*j/n-1)**2))
   }
  }
  if(front){
   const gap=hatch?.571:sport?.306:.559
   if(!sport){
    const wi=hatch?.82:.881,he=hatch?.166:.321
    band(0,gap,wi-.056,he+.028,wi+.024,.013,hatch?trim:metal,.011)
    band(0,gap,wi-.082,he,wi,.013,ink,.014)
    for(let j=-2;j<=2;j++)band(0,gap+he*j*.171,wi-.059+j*.014,.009,wi-.059+j*.014,.013,hatch?steel:0x424b50,.016)
    if(!hatch)for(const k of [-1,1])fascia(0,gap+k*.034,wi,.016,0xc7d3d7,.019)
    blob(0,gap,z-.022,hatch?.058:.087,hatch?.047:.087,.014,ink,24,10)
    if(!hatch){
     for(let j=0;j<24;j++)rod([.084*S(j*T/24),gap+.084*C(j*T/24),z-.036],[.084*S((j+1)*T/24),gap+.084*C((j+1)*T/24),z-.036],.005,metal)
     for(let j=0;j<3;j++)rod([0,gap,z-.041],[.079*S(j*T/3),gap+.079*C(j*T/3),z-.04],.006,WHITE)
    }else{
     for(let s of sides)rod([s*.027,gap+.031,z-.041],[s*.021,gap-.029,z-.041],.006,metal)
     fascia(0,gap,.05,.009,metal,.043)
    }
   }
   band(0,p.skirt+.032,1.439,.057,1.503,.026,hatch?ink:trim,.022)
   band(0,p.skirt+.058,1.458,.013,1.509,.036,sport?rubber:hatch?steel:metal,.028)
   band(0,.281,sport?1.37:hatch?1.31:1.444,sport?.196:.148,sport?1.26:hatch?1.19:1.31,.017,ink,.014)
   for(let i=0;i<4;i++)fascia(0,.228+i*.036,sport?.541:.758,.005,trim,.016)
   for(const s of sides){
    const x=s*(sport?.543:hatch?.547:.636)
    band(x,.312,.307,.227,.245,-.012,hatch?ink:trim,.018)
    for(let i=0;i<5;i++)fascia(x,.226+i*.042,.272-.012*i,.024,ink,.02)
    band(s*(sport?.336:.421),.304,.071,.215,.038,.006,hatch?trim:color,.023)
    if(hatch)fascia(x,.289,.106,.027,0xe5f8ff,.023,LIT)
    const path=stations(p.body,.093).filter(a=>a<=(sport?-1.05:hatch?-1.31:-1.18))
    const crease=v=>{
     const [,w,,centre]=bodyAt(p,v)
     return [p.W*w*s*(sport?.448:.705),centre+(sport?.001:.008),v]
    }
    for(let j=1;j<path.length;j++)rod(crease(path[j-1]),crease(path[j]),.0037,sport?0x85231c:steel,4)
    if(sport){
     // The tops of the separate headlamp pods sit above the low centre bonnet.
     const lens=(angle,r,shift=0)=>[s*(.594+.142*r*C(angle)),.752+.116*r*S(angle)+shift,-L+.177+.138*r*S(angle)-shift]
     const pod=(a,t)=>[s*(.594+.162*C(a)),.702+.136*S(a)-.033*t,-L+.355+.189*t]
     for(let i=0;i<32;i++){
      const a=T*i/32,b=T*(i+1)/32
      face(lens(a,1.13),lens(b,1.13),pod(b,0),pod(a,0),color,0,1+.17*S(a))
      face(pod(a,0),pod(b,0),pod(b,1),pod(a,1),color,0,1+.12*S(a))
      face(lens(a,1.13),lens(b,1.13),lens(b,1),lens(a,1),0x571a1c)
      face(lens(a,1),lens(b,1),lens(b,.89),lens(a,.89),metal)
      face(lens(a,.89),lens(b,.89),lens(0,0),null,trim)
     }
     for(const u of sides)for(const v of sides){
      const [x,y,h]=lens(Math.atan2(v,u),.53,.009)
      rod([x-.023,y,h],[x+.023,y,h],.012,0xf6ffff,7,LIT)
     }
     rod([s*.53,.437,z-.026],[s*.674,.437,z-.026],.009,WHITE,6,LIT)
    }else{
     const x=s*(hatch?.566:.596),y=hatch?.605:.648
     const head=(a,r,t)=>[x+s*(hatch?.136:.156)*Math.sign(C(a))*Math.abs(C(a))**(hatch?.9:.55)*r,
       y+(hatch?.094:.056)*Math.sign(S(a))*Math.abs(S(a))**.73*r+.024*C(a)*r,z-t]
     for(let i=0;i<24;i++){
      const a=T*i/24,b=T*(i+1)/24
      face(head(a,1.12,.024),head(b,1.12,.024),head(b,.98,.025),head(a,.98,.025),metal)
      face(head(a,1,.025),head(b,1,.025),head(0,0,.028),null,0x172937)
      if(i<13)rod(head(a,.86,.032),head(b,.86,.032),.009,0xedffff,6,LIT)
     }
     for(const k of sides)blob(x+s*k*.051,y-.012,z-.031,.036,.026,.012,0xdaeeff,12,7)
    }
   }
  }else{
   const split=hatch?.474:sport?.564:.504
   band(0,split,1.384,.014,1.396,.063,ink,.009)
   band(0,split-.023,1.424,.031,1.387,.063,color,.017,1.18)
   band(0,p.skirt+.151,1.419,.24,1.392,.038,hatch?trim:color,.01,.76)
   band(0,p.skirt+.112,1.352,.207,hatch?1.396:1.226,.048,trim,.023)
   band(0,p.skirt+.171,hatch?.821:.653,.041,hatch?.883:.716,.019,hatch?metal:ink,.026)
   band(0,p.skirt+.058,.716,.062,.649,.006,hatch?steel:ink,.026)
   if(sport)for(let i=-3;i<=3;i++)fascia(i*.079,.202,.013,.09,rubber,.033)
   const panel=hatch?.602:sport?.54:.631
   band(0,plateY,panel-.05,.167,panel+.086,.009,color,.024,.71)
   band(0,plateY+.097,panel+.104,.028,panel+.148,.012,color,.036,1.18)
   band(0,plateY+.081,panel+.069,.011,panel+.105,.012,trim,.037)
   if(!sport){
    const fin=hatch?.645:.603
    for(let s of sides){
     const pt=t=>[s*(fin-.085*(1-t)**4),split+.037+t*(tail-split-.058),z+.024]
     for(let k=0;k<6;k++)rod(pt(k/6),pt((k+1)/6),.004,trim,4)
    }
   }
   if(sport){
    band(0,tail,1.446,.099,1.48,.017,ink,.016)
    band(0,tail+.016,1.437,.023,1.455,.016,0xe62124,.023,1,LIT)
    fascia(0,.634,.625,.076,WHITE,.028,p.lettering)
   }else if(!hatch){
    fascia(0,tail+.006,1.457,.023,metal,.021)
    fascia(0,.902,.22,.052,WHITE,.022,p.lettering)
   }else{
    fascia(0,.911,1.247,.059,ink,.019)
    fascia(0,.916,.29,.069,WHITE,.025,p.lettering)
   }
   for(const s of sides){
    const x=s*(sport?.596:hatch?.568:.55)
    const lensW=hatch?.335:sport?.327:.452
    band(x,tail,lensW-.031,hatch?.147:sport?.089:.122,lensW,.012,0x570e19,.025)
    for(let i of [-1,1]){
     fascia(x,tail+.03*i,hatch?.32:sport?.31:.417,sport?.012:.018,0xfa282b,.03,LIT)
     if(!hatch&&!sport)for(let j=0;j<3;j++){
      const c=x+.094*i,a=j*T/3
      rod([c,tail,z+.04],[c+.055*S(a),tail+.037*C(a),z+.04],.008,0xff674c,5,LIT)
     }
    }
    if(hatch)fascia(s*.687,.976,.095,.123,0xde161e,.028)
    const pt=(t,k)=>{
     const end=L-.213*t,corner=section(p,end).w+.009
     const dx=corner-Math.max(0,1-4*t)*(corner-x*s-lensW*.43)
     return [s*dx,tail+.014+t*.053+k*(sport?.031:.044)*(1-.76*t),end+.029*(1-t)]
    }
    for(let j=0;j<12;j++){
     const a=j/12,b=(j+1)/12
     face(pt(a,-1),pt(b,-1),pt(b,.29),pt(a,.29),0x8e1223)
     face(pt(a,.29),pt(b,.29),pt(b,.74),pt(a,.74),0xff3235,LIT)
     face(pt(a,.74),pt(b,.74),pt(b,1),pt(a,1),0x85171c)
    }
    fascia(s*.58,p.skirt+.225,.161,.025,0xbd1826,.036)
    if(!sport)fascia(s*.43,tail-.015,.078,.012,0xe8d4ce,.037)
    if(!hatch){
     const x=s*(sport?.476:.539)
     if(sport){
      for(let j=0;j<24;j++){
       const v=a=>[x+.073*C(a),.215+.061*S(a),z+.042]
       face(v(j*T/24),v((j+1)*T/24),[x,.215,z+.024],null,ink)
       rod(v(j*T/24),v((j+1)*T/24),.007,metal)
      }
     }else{
      band(x,.245,.226,.082,.268,.008,metal,.049)
      band(x,.245,.207,.059,.242,.008,ink,.054)
     }
    }
   }
  }
  fascia(0,plateY,.493,.126,trim,.044)
  fascia(0,plateY,.474,.108,WHITE,.05,front?p.whitePlate:p.yellowPlate)
 }
}
function brakeLights(p){
 for(const s of sides){
  const dx=p.sport?.596:p.hatch?.568:.55,w=p.hatch?.301:p.sport?.298:.394
  for(let j=0;j<8;j++)wall(s*(dx+((j+.5)/8-.5)*w),p.tail,p.L+.044,w/8,.064,0,0xff5430,LIT)
 }
 const [,z]=p.glass
 wall(0,interpolate(p.cabin,z)[3]-.025,z+.04,.372,.026,0,0xff2014,LIT)
}
function wheel(p,axle,s,rod){
 const {rim,radius:r,width}=axle,x=width/2
 const pt=(a,R,d)=>[s*d,R*S(a),R*C(a)]
 function ring(r0,x0,r1,x1,c){
  for(let j=0;j<36;j++){
   const a=j*T/36,b=(j+1)*T/36
   face(pt(a,r0,x0),pt(b,r0,x0),pt(b,r1,x1),pt(a,r1,x1),c)
  }
 }
 ring(r-.028,-x,r,-x+.024,ink)
 ring(r,-x+.024,r,x-.018,rubber)
 for(let i=0;i<4;i++)ring(r+.001,-x*.56+i*x*.39,r+.001,-x*.52+i*x*.39,ink)
 ring(r,x-.018,r-.026,x+.002,0x292e33)
 ring(r-.026,x+.002,rim+.007,x+.005,0x171a21)
 ring(rim+.02,x+.006,rim+.017,x+.006,0x383c42)
 ring(rim+.009,x+.005,rim-.006,x+.011,metal)
 ring(rim-.006,x+.011,rim-.017,x-.015,trim)
 ring(rim-.017,x-.015,0,x-.017,ink)
 ring(rim*.78,x-.013,.033,x-.013,0x81878b)
 ring(.076,x-.012,.076,x+.009,steel)
 ring(.076,x+.009,0,x+.01,trim)
 ring(.028,x+.012,0,x+.012,metal)
 const count=p.sport?10:5
 for(let i=0;i<count;i++){
  const a=T*i/count,k=p.sport?.052:p.hatch?.16:.089
  for(let j of sides){
   const b=a+j*(p.sport?.059:p.hatch?.17:.18)
   const inner=a+j*(p.sport?.125:.182)
   const f=(d,r,x)=>pt(d,r,x)
   face(f(inner-.102,.054,x+.012),f(b-k,rim-.009,x+.009),f(b+k,rim-.009,x+.009),f(inner+.102,.054,x+.012),p.hatch&&j<0?trim:metal)
   face(f(inner+.102,.054,x+.012),f(b+k,rim-.009,x+.009),f(b+k,rim-.009,x-.01),f(inner+.102,.054,x-.009),steel)
  }
  if(i<5)blob(...pt(T*i/5,.045,x+.014),.005,.007,.007,metal,6,4)
  for(let j=0;j<4;j++)rod(pt(a+j*.05,rim*.64,x-.009),pt(a+j*.05+.01,rim*.64,x-.009),.004,trim,4)
 }
}
function handwheel(p,rod){
 const r=p.sport?.164:.179
 for(let j=0;j<48;j++){
  const pt=a=>[r*S(a),Math.max(-r*(p.hatch?1:.91),r*C(a)),0]
  rod(pt(j*T/48),pt((j+1)*T/48),.018,j===0&&p.sport?0xf73221:rubber,8)
 }
 for(const s of sides){
  rod([0,-.03,0],[s*(r-.015),.018,0],.024,steel)
  box(s*.112,.005,.014,.071,.042,.013,ink)
  for(let j=0;j<3;j++)wall(s*.112,-.007+.012*j,.021,.045,.002,0,metal,LIT)
  if(!p.hatch)rod([s*.022,-.039,0],[s*.026,-r*.89,0],.012,p.sport?steel:metal)
 }
 blob(0,0,.009,.081,.073,.034,rubber,20,8)
 wall(0,.002,.045,.082,.023,0,WHITE,p.lettering)
}
function interior(p,art,rod){
 const [x,y,z]=p.eye,w=p.W-.061,h=y-(p.sport?.292:.315),top=p.H-.064
 const near=z-.602,far=p.cabin[0][0],roof=p.glass[0],sport=p.sport
 const fascia=sport?0x292426:p.hatch?0x394d58:0x392e2a
 const floor=y-.917
 box(0,floor-.038,z+.529,w*2,.076,2.83,trim)
 box(0,h-.415,near-.138,w*2,.422,.094,ink)
 box(x,floor+.006,z-.19,.592,.012,.947,0x41454b)
 for(let j=-5;j<=5;j++)box(x+.048*j,floor+.015,z-.19,.017,.007,.88,rubber)
 for(const s of sides)box(s*w,h-.499,z+.298,.086,.289,2.41,trim)
 // Dash cowl and windscreen posts. The view down the bonnet uses the
 // same transverse sections as the exterior mesh.
 box(0,h-.148,(far+near)*.5,2*w,.281,near-far,trim,true)
 box(0,h-.146,near,w*2,.263,.083,fascia)
 box(0,h-.086,near+.044,w*2,.014,.012,p.accent)
 box(0,h-.112,near+.046,w*2,.019,.012,metal)
 // Keep sky reflections visible through the windscreen in the driver's view.
 face([-w*.837,top,roof],[w*.837,top,roof],[w,h,far],[-w,h,far],WHITE,art.glaze)
 const zs=profile(p).filter(v=>v<=far)
 zs.push(far)
 const base=section(p,far).y-.019
 face([-w,h-.014,far+.16],[w,h-.014,far+.16],[w,base,far],[-w,base,far],trim)
 for(const s of sides){
  for(let i=1;i<zs.length;i++){
   const a=chine(p,s,zs[i-1]),b=chine(p,s,zs[i])
   for(let j=3;j<a.length-1;j++)face(a[j],b[j],b[j+1],a[j+1],p.color,0,.94+j*.013)
   if(i===zs.length-1)for(let j=3;j<b.length-1;j++){
    face(b[j],b[j+1],[b[j+1][0],h-.014,far+.12],[b[j][0],h-.014,far+.12],trim)
   }
  }
  const foot=[s*w,h,far],head=[s*w*.837,top,roof]
  rod(foot,head,.044,trim,8);rod(head,[s*w*.866,top,z+.46],.044,rubber,7)
  if(p.hatch)rod([s*w,h,near-.084],head,.031,ink)
  rod([s*.08,base+.041,far+.042],[s*.623,base+.057,far+.054],.009,ink,6)
  box(s*w,h-.155,z,.062,.402,1.56,trim)
  box(s*w,h-.121,z,.071,.141,1.45,p.seat)
  box(s*w,h+.05,z,.053,.041,1.57,ink)
  rod([s*w,h-.019,near],[s*w,h-.019,z+.3],.008,metal)
  const mx=s*(p.W+.042),my=h+.14,mz=near+.052
  rod([s*w,h+.05,mz],[mx,my,mz],.024,ink)
  blob(mx,my,mz,.124,.067,.045,rubber,15,9)
  wall(mx,my,mz+.052,.206,.097,-s*.18,WHITE,art.mirror[s].id)
  // Seats and stitched headrests visible while looking back.
  for(const rear of [false,true]){
   const seatZ=rear?p.L*.592:z+.36,seatX=s*.386,high=rear?y-.186:y
   box(seatX,high-.419,seatZ,.494,.68,.141,p.seat,true)
   blob(seatX,high-.043,seatZ-.028,.143,.127,.074,p.seat,16,8)
   for(const k of sides)rod([seatX+k*.17,high-.67,seatZ-.082],[seatX+k*.17,high-.16,seatZ-.082],.005,metal,5)
  }
 }
 plane(0,top+.043,.45,w*1.84,1.93,ink)
 box(-.053,top-.061,near,.024,.146,.022,ink)
 box(-.053,top-.119,near,.305,.091,.041,ink)
 wall(-.053,top-.119,near+.022,.286,.077,0,WHITE,art.mirror[0].id)
 const dx=x,dy=h+.012,dz=near+.077
 box(dx,dy,dz-.043,.472,.142,.084,ink)
 if(sport)blob(dx,dy+.068,dz-.077,.232,.053,.109,trim,20,8)
 wall(dx,dy,dz+.003,.454,.118,0,WHITE,art.dial.id)
 const cy=h-.061,cw=sport?.271:p.hatch?.257:.296
 box(.006,cy,dz-.022,cw+.026,cw*.51+.029,.069,ink,true)
 wall(.006,cy,dz+.014,cw,cw*.5,0,WHITE,art.console.id)
 box(0,h-.394,z-.098,.249,.187,.881,fascia)
 for(const u of [-.701,-.313,.707]){
  box(u,h-.03,near+.052,.12,.058,.021,ink)
  for(let i=0;i<4;i++)wall(u,h-.048+.012*i,near+.064,.102,.004,0,steel)
 }
 for(const s of sides){
  rod([x+s*.047,h-.062,z-.459],[x+s*.186,h-.073,z-.438],.011,trim)
 }
}
function instruments(p,c,art){
 const speed=Math.round(Math.abs(c.v)*3.6),gear=gearLabel(c)
 const k=[p.id,speed,gear,c.clock,c.brake].join('/')
 art.dial.update(k,g=>{
  rect(g,'#0a141d',0,0,512,128)
  const col=p.hatch?'#74e8ba':p.sport?'#ff6143':'#99ddff'
  for(const side of sides){
   const x=256+side*110,r=p.hatch?42:45
   g.lineWidth=4;g.strokeStyle='#425464'
   g.beginPath();g.arc(x,66,r,2.36,7.07);g.stroke()
   g.strokeStyle=col;g.beginPath();g.arc(x,66,r,2.36,2.42+4.62*clamp(speed/(p.max*3.6),0,1));g.stroke()
   txt(g,side<0?gear:c.clock||'12:00',x,65,side<0?36:21,col,69)
  }
  txt(g,String(speed),256,53,64,'#f8ffff',122)
  txt(g,c.brake?'BRAKE':'km/h',256,106,17,c.brake?'#ff6959':'#adbbcc')
 })
 art.console.update([p.id,c.clock,c.street].join('/'),g=>{
  rect(g,'#0b1925',0,0,512,256)
  txt(g,p.name,256,47,35,'#f5feff',446)
  rect(g,'#3b5669',31,84,450,1)
  txt(g,c.street||'Singapore',256,136,26,'#bbdfef',432)
  txt(g,'SG    •    '+(c.clock||'12:00')+'      /      22.0 °C',256,213,22,'#c0f3d8',450)
 })
}
function lacquer(p){
 return surface(128,256,g=>{
  const grad=g.createLinearGradient(0,0,0,256)
  const rgb=(color,k)=>'rgb('+[16,8,0].map(s=>Math.min(255,Math.round((color>>s&255)*k))).join(',')+')'
  for(const [t,k] of [[0,1],[.052,1.04],[.075,.94],[.127,1.04],[.185,1.12],[.22,1.08],[.244,1.19],[.268,.97],[.32,1.01],[.55,.8],[.68,.74],[.86,.87],[.924,.63],[1,.38]])grad.addColorStop(t,rgb(p.color,k))
  grad.addColorStop(.256,rgb(p.bright,.97))
  rect(g,grad,0,0,128,256)
  const glint=g.createLinearGradient(0,0,128,0)
  for(const [t,c] of [[0,'#06132836'],[.17,'#dffaff12'],[.32,'#6294c418'],[.64,'#06132805'],[.89,'#dfedff22'],[1,'#06132836']])glint.addColorStop(t,c)
  rect(g,glint,0,0,128,256)
 })
}
export function prepareCars(art,rod,onBody){
 for(const spec of personalCars){
  const p={...spec,...styling[spec.id],sport:spec.id==='carrera',hatch:spec.id==='jazz'}
  const plate=(text,bg,fg)=>surface(256,64,g=>{
   rect(g,bg,0,0,256,64);txt(g,text,128,32,49,fg,235,700)
  })
  p.lettering=plate(p.hatch?'JAZZ':p.sport?'C A R R E R A':'E 200','#18222d','#f0f6f9')
  p.whitePlate=plate(p.plate,'#f5f6f4','#172324')
  p.yellowPlate=plate(p.plate,'#ffce4a','#142028')
  p.lacquer=lacquer(p)
  p.bodyMesh=model(()=>{
   hull(p,rod);canopy(p,rod,art.window);ends(p,rod)
  },roundEnds(p))
  onBody?.(p.id,p.bodyMesh)
  // The caliper follows steering lock without spinning with the rotor.
  p.calipers=p.axles.map(a=>sides.map(s=>model(()=>{
   box(s*(a.width*.5-.017),.038,.126,.018,.146,.069,p.sport?0xe22015:steel)
  })))
  p.shadow=model(()=>{
   for(const i of [-1,0,1])plane(0,.009,i*p.L*.55,p.W*3.31,p.L*1.84,WHITE,art.glow)
   for(const a of p.axles)for(const s of sides)plane(s*a.track,.013,a.z,.72,1.18,WHITE,art.glow)
  })
  p.brakes=model(()=>brakeLights(p),roundEnds(p))
  p.lights=lamps(p.L,p.sport?[.594,.752,-p.L+.134]:[p.hatch?.566:.596,p.hatch?.605:.648,-p.L-.046],
   [p.hatch?.568:p.sport?.596:.55,p.tail,p.L+.036])
  p.wheels=p.axles.map(a=>sides.map(s=>model(()=>wheel(p,a,s,rod))))
  p.dashboard=model(()=>interior(p,art,rod))
  p.screen=windscreen(p.W-.061,p.eye[1]-(p.sport?.292:.315),p.cabin[0][0],p.H-.064,p.glass[0],.837,false,art.rain)
  p.outside=windscreen(p.cabin[0][1],p.cabin[0][3]+.012,p.cabin[0][0],p.H,p.glass[0],.85,false,art.rain)
  p.steering=model(()=>handwheel(p,rod))
  cars.set(p.id,p)
 }
}
export function drawCar(c,first,art,offset,draw){
 const p=cars.get(c.spec),h=c.h||0
 const base=mesh=>draw(mesh,c.x,c.elev||0,c.z,h,c.pitch)
 drawWindscreen(c,first?p.screen:p.outside,first,draw,offset)
 drawLights(c,p.lights,first,base)
 if(first){
  instruments(p,c,art)
  base(p.dashboard)
  const [x,y,z]=p.eye
  const column=[x,y-.333,z-.413]
  drawPedals(c,art.taxi.pedals,column,offset,draw)
  draw(p.steering,...offset(c,...column),h,(c.pitch||0)-.245,(c.steer||0)*7.1)
  return
 }
 if(!c.studio)base(p.shadow)
 base(p.bodyMesh)
 if(c.brake)base(p.brakes)
 for(const [j,a] of p.axles.entries())for(let i=0;i<2;i++){
  const x=sides[i]*a.track,pos=offset(c,x,a.radius,a.z)
  const yaw=h+(j?0:wheelAngle(c.steer,p.wheel,x))
  draw(p.calipers[j][i],...pos,yaw,c.pitch)
  draw(p.wheels[j][i],...pos,yaw,wheelRoll(c,x,a.radius,!j))
 }
}
