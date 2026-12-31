import {TorusGeometry,Shape,ExtrudeGeometry} from './vendor/three.core.js'
import {roofs,treads,roofPanels} from './roofs.js?v=2.22.50'
const frame=0x344951,shadow=0x16262d,aluminium=0xa9b9b8,safety=0xf0b546,light=0xffedc7
// A continuous bend between the two pipe runs. Build unit geometry inside
// the Pack part bound so the software renderer and shadow pass cull together.
const radius=.154,rail=.071,side=2*(radius+rail*.5)
const elbow=new TorusGeometry(radius/side,rail/(2*side),10,8,Math.PI/2)
function handhold(g,trim,a,h){
 const top=h+1.04,colour=0xd69a32
 for(const s of [-1,1]){
  const z=s===1?.32:-.49
  g.cyl(a,(top-radius+h)/2,z,rail,top-radius-h,rail,colour,'flat')
  g.add(elbow,a,top-radius,z-s*radius,side,side,side,colour,'flat',0,-s*Math.PI/2)
  g.cyl(a,h+.098,z,.09,.109,.09,frame)
  g.cyl(a,h+.156,z,.095,.016,.095,aluminium)
  if(s<0){
   g.box(a,h+.024,z,.22,.048,.19,frame)
   g.box(a,h+.052,z,.167,.012,.134,aluminium)
   for(const k of [-1,1])trim.cyl(a+.07*k,h+.065,z,.024,.016,.024,shadow)
  }
 }
 g.beam([a,top,.32-radius],[a,top,-.49+radius],rail,rail,colour,'flat','cyl')
}
// Keep the centreline and the original .3 spacing for the hands. Pressed
// collars terminate at the side members, away from the contact patches.
function rung(g,trim,i){
 const y=.3*i,end=i===1||i===20
 g.cyl(0,y,.32,.048,.878,.048,end?safety:0x748a8e,'flat',0,0,Math.PI/2)
 const width=.565+.016*Math.sin(i*13)
 trim.box(0,y+.020,.32,.706,.012,.031,frame)
 trim.box(0,y+.025,.32,width,.005,.025,0x83918d)
 trim.box(0,y+.013,.339,.687,.008,.005,0x899592)
 trim.box(0,y-.002,.343,width,.005,.003,0x526368)
 for(const k of [-1,1]){
  trim.cyl(k*.402,y,.32,.077,.031,.077,frame,'flat',0,0,Math.PI/2)
  trim.cyl(k*.383,y,.32,.061,.013,.061,aluminium,'flat',0,0,Math.PI/2)
 }
}
// Galvanized wall ladder, with standoffs clear of the shutter and a
// through exit. Local +Z is the street side on both warehouses.
function ladderArt(g,trim,{x,z,h,s}){
 g.at(x,0,z,s>0?0:Math.PI)
 trim.at(x,0,z,s>0?0:Math.PI)
 // The corrugated fascia sits behind a shallow folded mounting sheet.
 g.box(0,h/2,.057,1.21,h-.03,.028,0xacb9b9,'plate',0,0,0,.75,3.4)
 for(const y of [.16,1.86,3.16,4.66,5.89]){
  g.box(0,y,.076,1.16,.037,.018,frame)
  g.box(0,y+.022,.077,1.16,.009,.014,aluminium)
 }
 for(const k of [-1,1]){
  const a=k*.45
  g.box(.588*k,h/2,.091,.041,h-.04,.047,frame)
  g.box(.575*k,h/2,.119,.017,h-.04,.011,aluminium)
  g.box(a,.146,.318,.096,.14,.114,shadow)
  g.box(a,.217,.318,.103,.024,.118,aluminium)
  g.box(a,h*.5+.09,.32,.075,h-.18,.094,frame,'plate')
  g.box(a,h*.5+.09,.37,.058,h-.18,.012,0xd6972b,'flat')
  g.box(a-.033*k,h*.5+.09,.368,.009,h-.18,.01,aluminium)
  for(const y of [.96,2.76,4.56,5.94]){
   g.box(a,y,.374,.064,.106,.013,frame)
   trim.cyl(a,y,.387,.032,.018,.032,aluminium,'flat',Math.PI/2)
  }
  for(const y of [.33,1.87,3.37,4.87,5.78]){
   g.box(a,y,.083,.17,.24,.065,frame)
   g.box(a,y,.19,.058,.083,.233,aluminium)
   for(const dy of [-.076,.076])trim.cyl(a,y+dy,.12,.04,.04,.04,shadow,'flat',Math.PI/2)
  }
  handhold(g,trim,a,h)
  // A pair of chevrons mark the ascent under the overhead screen.
  for(const y of [.056,.39])g.beam([k*.29,y+1.07,.087],[0,y+1.3,.087],.064,.018,safety)
  g.box(k*.803,5.89,1.442,.15,4.76,.18,frame)
  g.box(k*.77,3.62,1.54,.078,.135,.02,safety)
 }
 for(let i=1;i<=20;i++)rung(g,trim,i)
 g.box(0,3.65,1.529,1.55,.16,.042,safety)
 g.box(0,4.19,1.545,1.56,.55,.068,frame)
 g.add('plane',0,4.19,1.582,1.48,.48,1,0xffffff,'ladderExit')
 g.box(0,4.48,1.59,1.61,.07,.18,shadow)
 g.box(0,4.443,1.636,1.2,.013,.084,light,'light')
 g.box(0,h+.009,-.14,1.31,.02,.28,frame)
 g.box(0,h+.021,-.23,1.31,.014,.059,safety)
 g.add('plane',0,h+.75,1.387,1.22,.4,1,0xffffff,'ladderExit',0,Math.PI)
}
// Four air handlers share one impeller and a set of welded guard rings.
// In the packed mesh each blade is independent of the cabinet top. Both
// faces are solid so the vents also read from the higher opposite unit.
function impellerBlade(){
 const outline=new Shape()
 outline.moveTo(.12,-.036)
 outline.bezierCurveTo(.31,-.14,.58,-.135,.756,-.048)
 outline.quadraticCurveTo(.774,.113,.717,.216)
 outline.bezierCurveTo(.493,.09,.283,.029,.12,.062)
 outline.closePath()
 return new ExtrudeGeometry(outline,{steps:1,depth:.022,curveSegments:6,bevelEnabled:false})
}
const vane=impellerBlade()
const hoops=[.235,.378,.519,.66,.794,.861].map((r,i)=>
 new TorusGeometry(r/2,i===5?.012:.005,6,40))
function condenser(g,trim,{x,z,w,d,h},floor){
 const half=w*.5,dz=d*.5
 g.at(x,floor,z)
 trim.at(x,floor,z)
 g.box(0,.107,0,w-.09,.214,d-.09,shadow)
 g.box(0,.241,0,w,.058,d,frame)
 g.box(0,.739,0,w-.12,.954,d-.12,0xcad3d4,'plate',0,0,0,1.8,.8)
 g.box(0,1.207,0,w-.036,.067,d-.036,frame)
 g.box(0,1.23,0,w-.009,.037,d-.009,0x657579)
 g.box(0,1.246,0,w,.049,d,0xd4dddd,'plate',0,0,0,1.2,1)
 for(const s of [-1,1]){
  const edge=s*(dz-.051)
  g.box(0,.73,edge,2.088,.814,.04,0x162329)
  for(let i=0;i<7;i++){
   const y=.399+i*.113
   g.box(0,y,edge+s*.027,2.04,.028,.081,0x3e5157,'flat',s*.52)
   trim.box(0,y-.014,edge+s*.056,2.04,.015,.012,0x6e7d80)
  }
  for(const j of [-1,1]){
   g.box(1.038*j,.733,edge+s*.024,.038,.834,.051,frame)
   g.box(1.165*j,.742,edge+s*.014,.099,.955,.059,0x657778)
   g.box(half*j*.893,.183,s*.85,.18,.236,.162,frame)
  }
  g.box(0,.732,edge+s*.043,.038,.825,.024,frame)
  // Folded service cover, hinge leaves and latch in the side recess.
  const side=s*(half-.068)
  g.box(side,.738,0,.036,.865,1.482,frame)
  g.box(side+.026*s,.738,0,.029,.828,1.439,0xb7c4c5,'plate')
  for(const y of [.46,1])g.box(side+.047*s,y,.706*s,.024,.125,.067,aluminium)
  g.box(side+.048*s,.737,-.58*s,.02,.184,.065,shadow)
  g.box(side+.056*s,.752,-.58*s,.022,.112,.026,aluminium)
  g.box(side+.047*s,.934,-.312*s,.008,.115,.245,frame)
  for(const y of [.918,.954])trim.box(side+.052*s,y,-.312*s,.005,.009,.18,aluminium)
 }
 g.add('silo',0,1.276,0,1.738,.042,1.738,0x152126)
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4
  trim.add(vane,0,1.301,0,1,1,1,0x425459,'flat',-Math.PI/2,a+.094)
  trim.beam([.129*Math.cos(a),1.372,.129*Math.sin(a)],[.856*Math.cos(a),1.372,.856*Math.sin(a)],.023,.023,frame)
 }
 g.add('round',0,1.341,0,.343,.091,.343,frame)
 g.add('round',0,1.389,0,.275,.018,.275,aluminium)
 for(let i=0;i<hoops.length;i++)trim.add(hoops[i],0,h-.03,0,2,2,2,i===5?0x556769:0x44595c,'flat',-Math.PI/2)
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2+.725
  trim.box(Math.cos(a)*.865,1.33,Math.sin(a)*.865,.056,.14,.059,frame)
  trim.cyl(Math.cos(a)*.865,1.409,Math.sin(a)*.865,.038,.022,.038,shadow)
 }
}
export function roofArt(g,m,word,areas){
 word(m,'ladderExit','LADDER   /   6 M','#192931','#ffce70',62)
 word(m,'roofEntry','ROOF  ACCESS','#152c33','#ffda88',64)
 for(const r of roofs){
  const west=r.x<0,coat=west?0x97452c:0x25616b
  const mark=west?'westBay':'eastBay'
  word(m,mark,(west?'W':'E')+'    /    SERVICE',west?'#733b29':'#164b56','#ffedcd',57)
  g.at(r.x,0,r.z)
  // Metal coping, flashing and the walkable membrane share the collider height.
  g.box(0,r.h-.08,0,r.w+.03,.16,r.d+.03,0x758285,'cement',0,0,0,3,4)
  for(const s of [-1,1]){
   g.box(0,r.h-.17,s*8.1,r.w,.36,.26,coat,'plate')
   g.box(0,r.h-.34,s*8.14,r.w,.06,.27,shadow)
   for(const v of [1,3,5])g.box(0,r.h+.005,s*v,r.w-.35,.012,.035,frame)
  }
  roofPanels(r,(type,x,z,w,d,h,y)=>{
   g.box(x,y+h/2,z,w,h,d,type==='ceiling'?frame:coat,'plate',0,0,0,Math.max(w,d)/3,1)
   if(type==='ceiling')return
   g.box(x,y+h-.04,z,w+.04,.09,d+.04,h<2?safety:frame)
   g.box(x,y+.11,z,w+.03,.22,d+.03,frame)
   if(h<2||y>6||w<1&&d<1)return
   const length=Math.max(w,d),n=Math.ceil(length/2.3)
   for(let i=0;i<=n;i++){
    const t=(i/n-.5)*(length-.12)
    g.box(x+(w>d?t:0),y+h/2,z+(w>d?0:t),w>d?.095:w+.068,h,d>w?.095:d+.068,frame)
   }
   g.box(x,y+1.81,z,w+.022,.08,d+.022,aluminium)
  })
  const trim=areas?areas.add({x:r.x,z:r.z,w:16,d:19},.021):g
  ladderArt(g,trim,r.ladder)
  for(const u of r.plant)condenser(g,trim,u,r.h)
  for(const f of r.flights){
   const p=f.point(0)
   g.at(p.x,0,p.z,f.s>0?0:Math.PI)
   trim.at(p.x,0,p.z,f.s>0?0:Math.PI)
   const steps=[]
   treads((t,d,y)=>{
    steps.push({end:t+d/2,y})
    g.box(0,y*.5,t,f.w,y,d,0x6c7b7d,'cement',0,0,0,1,y/2)
    g.box(0,y-.052,t,2.33,.11,d+.008,0x97a3a3,'plate')
    // Folded edge, a narrow anti-slip strip and a dark reveal below.
    const edge=t-d/2
    g.box(0,y-.074,edge+.014,2.32,.042,.05,shadow)
    g.box(0,y-.022,edge+.022,2.33,.061,.063,0xe3a73c)
    g.box(0,y+.005,edge+.096,2.017,.009,.044,frame)
    g.box(1.18,(y+.8)/2,t,.14,y+.8,d,coat,'plate',0,0,0,1,(y+.8)/3)
   })
   const post=(x,y,z)=>{
    g.box(x,y+.524,z,.055,1.01,.055,frame)
    g.box(x,y+.511,z,.066,.077,.066,aluminium)
    // Stanchions on the inclined runs extend into the tread, with
    // the foot plates exactly on top of each stepped mesh.
    const {y:v}=steps.find(step=>step.end>z+.006)
    const toe=Math.min(z+.06,f.d-.068)
    g.box(x,v+.019,toe,.121,.029,.129,frame)
    g.box(x,v+.046,z+.025,.088,.043,.108,0x607378)
   }
   for(const [a,b,y,dy] of [[0,5,0,3],[5,7,3,0],[7,12,3,3],[12,15,6,0]]){
    for(const side of [-1,1]){
     if(side<0&&a===12)continue // The last landing opens onto the roof.
     const x=side*1.065
     const last=side<0?12:15
     g.beam([x,y+1.01,a],[x,y+dy+1.01,b],.073,.073,0xd59832,'flat','cyl')
     g.beam([x,y+.51,a],[x,y+dy+.51,b],.044,.044,frame,'flat','cyl')
     trim.ball(x,y+1.01,a,.075,.075,.075,0xd59832)
     for(let t=0;t<b-a;t++)post(x,y+dy*t/(b-a),a+t)
     if(b===last){
      // End on the landing and keep the turn onto the roof open.
      post(x,r.h,b-.089)
      trim.ball(x,r.h+1.01,b,.075,.075,.075,0xd59832)
     }
    }
    g.beam([1.26,y+.77,a],[1.26,y+dy+.77,b],.13,.16,frame)
   }
   for(const t of [2.1,5,8.5,12,14.87]){
    g.box(1.19,4.17,t,.21,8.34,.19,frame)
    g.box(1.19,.6,t,.27,1.2,.28,shadow)
    g.box(1.19,.97,t,.28,.26,.29,safety)
    g.box(0,8.17,t,2.53,.22,.18,frame)
   }
   g.box(0,8.32,2,2.6,.24,.21,frame)
   g.box(0,7.6,2,2.51,1.37,.13,coat)
   g.add('plane',0,7.59,1.923,2.28,.64,1,0xffffff,mark,0,Math.PI)
   g.add('plane',0,7.22,8.369,2.29,.59,1,0xffffff,'roofEntry',0,Math.PI)
   g.box(0,6.23,8.5,1.91,.045,.14,light,'light')
   g.box(0,8.18,13.3,1.83,.06,.16,light,'light')
   // An address sign hung from the first cross member reads at street height.
   g.box(0,4.58,2,2.38,.66,.11,frame)
   g.add('plane',0,4.58,1.935,2.32,.59,1,0xffffff,'roofEntry',0,Math.PI)
   for(const s of [-1,1]){
    g.box(s*.93,5.95,2,.04,2.09,.04,frame)
    for(const t of [-.36,-.82])g.beam([0,.045,t],[s*.6,.045,t-.34],.1,.04,safety)
   }
  }
 }
 g.reset()
}
