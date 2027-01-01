import {waterfront,berth} from './harbor-water.js?v=2.22.57'
import {plinth,radiusOf} from './tanks.js?v=2.22.57'
// Docks extended along the railway. Static details share the port's material bins.
import {tracks,coast} from './harbour.js?v=2.22.57'
import {PI,lighter} from './geo.js?v=2.22.57'
const dark=0x263036,rail=0x655d50,gold=0xeeb047,red=0x9a4933,concrete=0xb5b2a7,
 pale=0xeff2dc,blue=0x356672,rust=0x803e29,steel=0x4b595a
function wagon(g,b){
 const shade=lighter([0x825b47,0x48656a,0x6a6d5c][b.c],1.68)
 g.at(b.x,0,b.z)
 g.box(0,2.32,0,3.57,3.19,11.36,shade,'plate',0,0,0,2,2)
 g.box(0,3.999,0,3.644,.202,11.394,steel)
 g.box(0,.48,0,2.84,.88,11.03,dark)
 for(const s of [-1,1]){
  for(let i=-5.22;i<5.45;i+=1.07)g.box(1.791*s,2.36,i,.11,3.16,.083,shade)
  for(const y of [.84,3.82])g.box(s*1.8,y,0,.145,.14,11.32,dark)
  g.box(s*1.83,2.24,0,.12,2.85,3.68,shade,'shutter')
  g.box(s*1.87,3.72,0,.19,.14,5.63,dark)
  // A brace, latch and recessed sliding door distinguish railcars from
  // the stacked containers nearby. The car number faces both platforms.
  g.box(s*1.808,2.98,3.416*s,.087,.634,2.22,dark)
  g.box(s*1.807,2.055,-3.39*s,.044,.19,2.284,gold)
  g.box(s*1.879,1.36,0,.078,.099,3.737,dark)
  g.box(s*1.893,1.83,1.368*s,.073,.681,.089,steel)
  for(const k of [-1,1]){
   const z=k*3.87
   g.box(1.44*s,.475,z,.61,.683,2.6,0x343936)
   g.box(1.746*s,.566,z,.086,.28,2.111,steel)
   for(const j of [-1,1])g.cyl(1.792*s,.48,z+j*.79,.453,.092,.453,0x4d5353,'flat',0,0,PI/2)
  }
  g.add('plane',0,2.39,s*5.694,3.52,3.02,1,shade,'bayEnd',0,s===1?0:PI)
  g.box(0,1.12,s*5.74,3.51,.14,.17,gold)
  g.box(0,.63,s*5.78,.51,.43,.4,dark)
  for(const d of [-1,1]){
   g.box(d*1.49,1.37,s*5.72,.17,.22,.1,red,'light')
   for(const z of [2.98,4.61])g.cyl(s*1.09,.45,z*d,.89,.23,.89,dark,'flat',0,0,PI/2)
  }
 }
 g.reset()
}
function refinery(g,b){
 const {x,z,w,h}=b,diam=2*radiusOf(b)
 g.at(x,0,z)
 g.box(0,plinth/2,0,w,plinth,w,concrete,'cement',0,0,0,4,1)
 g.add('silo',0,(h+plinth)/2,0,diam,h-plinth,diam,lighter(0xced1be,1.5),'plate',0,0,0,8,3)
 for(let j=0;j<6;j++)g.add('round',0,2+(h-2)*j/5,0,diam+.13,j===4?1.18:.13,diam+.13,j===4?red:steel)
 g.add('round',0,h+.44,0,diam*.72,.78,diam*.72,0x838e83)
 g.cyl(0,h+1.1,0,1.4,1.7,1.4,steel)
 for(const s of [-1,1]){
  g.box(.42*s,h*.5+.75,w*.5,.09,h+.35,.096,dark)
  g.add('plane',0,h*.56,s*(w*.5-.19),4,1.43,1,pale,'oilmark',0,s===1?0:PI)
  g.box(0,1.66,w*.5*s,w,.17,.075,rust)
 }
 // Tank tops are closed. A lockable anti-climb cover conceals the low
 // rungs, leaving the yellow through ladders exclusive to accessible roofs.
 for(let y=3.9;y<h+.9;y+=.48)g.box(0,y,w*.5,.86,.061,.074,dark)
 const front=w*.5+.068
 g.box(0,2.19,front,1.03,3.28,.11,steel,'plate')
 for(const k of [-1,1]){
  g.box(.49*k,2.19,front+.055,.054,3.28,.06,dark)
  g.box(0,2.19+k*1.57,front+.06,1,.11,.04,red)
 }
 g.box(0,1.46,front+.09,1.06,.088,.078,dark)
 g.box(.35,1.39,front+.146,.12,.18,.065,steel)
 g.add('plane',0,2.44,front+.061,.9,.33,1,0xffffff,'shutterLock')
 for(let i=0;i<18;i++){
  const a=i*PI/9
  g.box((diam*.5-.33)*Math.sin(a),h+.56,(diam*.5-.33)*Math.cos(a),.076,1.22,.076,gold)
  g.box((diam*.5-.41)*Math.sin(a),h+1.1,(diam*.5-.41)*Math.cos(a),diam*.175,.075,.075,gold,'flat',0,a)
 }
 g.reset()
}
// Cast concrete, worn coping and mooring posts. The outer faces sit
// below the old kerb height and never extend into the playable strip.
export function quayCurb(g,details,side){
 const x=(coast.x+.25)*side
 let section
 for(let i=2-coast.z,k=0;i<coast.z;i+=5,k++){
  if(k%8===0)section=details.add({x,z:i+17.5,w:1,d:40},.016)
  const cast=lighter(k%3===0?0xa9a498:0xb0b0a6,1.47)
  g.box(x,.396,i,4.978,.792,.535,cast,'cement',0,PI/2,0,1.66,.264)
  g.box(x,.407,i+2.491,.487,.76,.055,dark)
  g.box(x,.801,i,.526,.064,4.944,steel)
  const bollard=i%3===0
  for(const s of [-1,1]){
   const len=bollard?1.983:2.439
   const offset=bollard?1.48:1.23
   const cap=s===1?lighter(0xf4c872,2.03):0x8d9695
   g.box(x,.846,i+s*offset,len,.048,.536,cap,'plate',0,PI/2,0,len*.42,.225)
   section.box(x-side*.244,.868,i+s*offset,.053,.019,len-.014,s>0?0xb69350:0x727978)
   section.box(x-side*.271,.718,i+s*offset,.035,.14,len,s>0?0xaa803c:0x353b39)
  }
  if(!bollard)continue
  g.box(x,.876,i,.545,.091,.965,rail)
  g.cyl(x,.984,i,.421,.143,.421,dark)
  g.cyl(x,1.193,i,.304,.369,.304,0x363935)
  g.add('cone',x,1.387,i,.453,.157,.453,steel,'flat',PI)
  g.cyl(x,1.461,i,.469,.083,.469,0x393d39)
  section.cyl(x,1.511,i,.438,.024,.438,0x685e52)
  for(const a of [-1,1])for(const b of [-1,1])
   section.cyl(x+a*.177,.941,i+b*.327,.082,.066,.082,0x746c5d)
 }
}
export function quays(g,bg,r,mats,word,details){
 word(mats,'station','A    /    SOUTH   YARD','#16525c','#f9f2d6',51)
 word(mats,'shutterLock','LOCKED','#792e22','#fff3d7',85)
 word(mats,'oilmark','E   /   PETROL','#8c3724','#f6e9ce',61)
 for(const b of r.boxes){
  if(b.type==='customs')serviceBuilding(g,b,mats,word)
  if(b.type==='wagon')wagon(g,b)
  if(b.type==='tank')refinery(g,b)
  if(b.type==='truss'){
   const station=b.z>0
   g.at(b.x,0,b.z);g.box(0,.53,0,1.13,1.06,1.28,concrete,'cement')
   for(const s of [-1,1])g.box(s*.42,b.h/2,0,.22,b.h,1.04,station?blue:rust)
   g.box(0,b.h/2,0,.72,b.h,.25,steel)
   for(let j=1;j<5;j++)g.box(0,j*.41,0,1.08,.20,1.12,j%2?gold:dark)
   g.reset()
  }
 }
 for(const t of tracks){
  for(const s of [-1,1]){
   g.box(t+s*1.08,.045,(coast.z+96)/2,.104,.087,coast.z-96,rail)
   g.box(t+s*1.08,.103,(coast.z+96)/2,.074,.034,coast.z-96,0x96948d)
  }
  for(let z=97;z<coast.z;z+=1.02)g.box(t,.029,z,3.24,.052,.19,0x635441,'plate')
 }
 // Steel roof, sawtooth fascias, skylights and signage on both approaches.
 g.at(0,0,128);g.box(0,10,0,26,.4,32,0xa5adab,'plate',0,0,0,6,8)
 for(const s of [-1,1]){
  g.box(s*12.85,9.78,0,.34,.95,32,blue)
  g.box(s*6.46,10.97,0,13.29,.25,32,0x638181,'plate',0,0,-s*.122,5,6)
  for(let z=-15;z<16;z+=3.8)g.box(s*6.46,11.11,z,13.25,.09,.11,dark,'flat',0,0,-s*.122)
  g.box(0,8.13,s*15.41,12.78,2.97,.41,dark)
  g.add('plane',0,8.13,s*15.64,12.57,2.81,1,pale,'station',0,s>0?0:PI)
  for(const y of [6.59,9.68])g.box(0,y,s*15.4,12.84,.13,.72,gold)
  for(let z=-13;z<=13;z+=6.5){
   g.box(s*5,8.86,z,2.68,.23,.54,dark)
   g.box(s*5,8.71,z,2.46,.09,.46,0xffefc3,'light')
   g.box(s*5,9.41,z,.058,1,.064,dark)
  }
 }
 for(const z of [-14,0,14]){
  for(const y of [8.5,9.64])g.box(0,y,z,25.6,.21,.54,blue)
  for(let i=-10;i<=10;i++)g.beam([i,8.56,z],[i+1,9.61,z],.15,.19,steel)
  for(const s of [-1,1])g.beam([11*s,5.3,z],[8*s,8.6,z],.46,.47,blue)
 }
 g.reset()
 for(const z of [-117,-105]){
  g.box(-53,6.9,z,23,.39,1.71,rust)
  for(const k of [-1,1])g.cyl(-53,7.45,z+.42*k,.73,23,.73,k>0?gold:steel,'flat',0,0,PI/2)
  for(let x=-64;x<=-42;x+=2)g.box(x,7.29,z,.14,1,1.78,steel)
 }
 // Ballasted service roads and berth markers. The playable boundary ends at the kerb.
 for(const side of [-1,1]){
  quayCurb(g,details,side)
  for(let x=-102;x<=105;x+=12)bg.box(x,2.34,side*(coast.z+2),11.94,4.7,3,lighter((x%5)?steel:blue,1.52),'plate',0,0,0,4,1)
  // Coastal chimneys, distant housing and water towers along the outer industrial belt.
  for(let j=0;j<waterfront.lots;j++){
   const bay=berth(j),x=side*bay.x,z=bay.z
   // Continuous retaining wall descends through the waterline.
   bg.box(side*178,-.776,z,54,2.357,49.01,0x7e8380,'cement',0,0,0,6,1)
   bg.box(side*waterfront.edge,0,z,.586,.921,49,0xb8b5a8)
   for(const k of [-18,-6,6,18])bg.box(side*150.6,-.331,z+k,.481,1.598,.569,dark)
   const ht=bay.h
   bg.box(x,ht*.5+.36,z,22,ht,31,0x819295,'hangar',0,0,0,2,1)
   bg.box(x,ht+.441,z,22.51,.45,31.6,steel)
   bg.box(x-side*11,ht-1.659,z,.295,1.41,29.71,0x455863)
   if(j%2)for(const k of [0,1]){
    const H=34+k*6
    bg.cyl(x,H/2,z+8*k,4.5,H,4.5,0xa18a77,'cement')
    for(let h=0;h<3;h++)bg.cyl(x,H-2-h*4,z+8*k,4.6,1.8,4.6,0xa33e2d)
    bg.cyl(x,H+.3,z+8*k,.54,.7,.54,0xff7133,'light')
   }
  }
 }
}

// Dispatch office, workshops and pump control. The concrete lower floor
// matches the permanent solid used by bullets and the navigation grid.
function serviceBuilding(g,b,mats,word){
 const {x,z,w,d,h,c,sign}=b
 const name='yardSign'+sign.slice(0,2)
 const tone=[0x47666b,0x765849,0x515e5c][c]
 const awning=z<-90?0x7c6757:z>90?0x45717b:0x636d6c
 word(mats,name,sign,'#1d3235','#fdf1cc',58)
 g.at(x,0,z)
 g.box(0,h*.5,0,w,h,d,lighter(concrete,1.61),'cement',0,0,0,w/4,h/4)
 g.box(0,h-1.21,0,w+.04,2.36,d+.04,lighter(tone,1.98),'plate',0,0,0,w/3,1.4)
 g.box(0,h+.05,0,w+.49,.24,d+.62,dark)
 g.box(0,h-.16,0,w+.309,.29,d+.47,awning)
 g.box(0,.29,0,w+.11,.58,d+.11,steel,'cement')
 for(const side of [-1,1]){
  const front=side*d/2
  for(const dir of [-1,1]){
   const col=(w/2-.21)*dir
   g.box(col,h*.5,front,.42,h,.18,steel)
   for(let k=0;k<5;k++)g.box(col,.45+.3*k,front+.099*side,.44,.3,.064,k%2?dark:gold)
   const sx=(w*.25+1.62)*dir
   const span=w/2-4.4
   g.box(sx,h-1.44,front+.07*side,span,1.29,.06,dark)
   g.box(sx,h-1.44,front+.113*side,span-.14,1.13,.056,side===dir?0x435e67:0x526264,'enamel')
   g.box(sx,h-2.131,front+.17*side,span+.14,.098,.338,steel)
   if(z<-90)for(const y of [-.225,.225])g.box(sx,h-1.44+y,front+.202*side,span,.125,.16,awning)
   for(let k=-2;k<=2;k++)g.box(sx+span*k*.19,h-1.44,front+.155*side,.058,1.21,.062,steel)
   // A closed service shutter cannot be an exit. Keep the gate hardware
   // visually distinct from the arrows on the two working roof ladders.
   g.box(dir*2.52,1.35,front+.154*side,.093,2.7,.134,steel)
  }
  g.box(0,h-1.44,front+.136*side,6.25,1.59,.27,steel)
  g.add('plane',0,h-1.44,front+.29*side,6.06,1.42,1,pale,name,0,side>0?0:PI)
  g.box(0,1.36,front+.044*side,4.98,2.72,.15,0x48575b,'plate',0,0,0,2,1)
  for(let i=1;i<=9;i++)g.box(0,.27*i,front+.14*side,4.92,.044,.035,dark)
  g.box(0,2.79,front+.18*side,5.66,.12,.62,dark)
  g.box(0,1.13,front+.21*side,5.18,.31,.14,dark)
  g.add('plane',0,1.88,front+.196*side,1.19,.385,1,0xffffff,'shutterLock',0,side>0?0:PI)
  for(let j=-3;j<=3;j++)g.box(j*.67,1.13,front+.29*side,.39,.19,.03,gold)
 }
 for(let i=-1;i<=1;i+=2){
  g.box(i*w*.28,h+.49,0,2.03,.83,1.74,0x768280,'plate')
  g.box(i*w*.28,h+.92,0,2.18,.094,1.88,steel)
 }
 g.reset()
}
