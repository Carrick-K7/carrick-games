import * as THREE from 'three';
import { ovalLoop, roundedLoop, turnedSection, type P3 } from './villaVehicleSections.js';
import { PAINT as C, rail, roundedBlock, type RigPart, type Stock } from './villaPrivatePlaneCraft.js';

/** Physical flight deck stock. The eye sits in the left seat, behind both the
 * yoke and the real panel hood. Everything here is also visible from outside. */
function upholstery(b:Stock,x:number,z:number,front:boolean) {
  const w=front?.543:.524,d=front?.576:.456,y=front?.96:1.012;
  for(const a of [-1,1])b.rod([x+a*.166,.795,z-.24],[x+a*.166,.797,z+.255],.024,C.brace,8);
  const pan=(h:number,wf:number,df:number):P3[]=>roundedLoop(w*wf,d*df,.09,3).map(([u,v])=>[x+u,y+h,z+v]);
  b.loft([pan(-.125,.80,.89),pan(-.092,.97,.95),pan(.01,1,1),pan(.065,.87,.92)],C.leather,[0,1,0]);
  { const seam=pan(.019,.985,.986);rail(b,[...seam,seam[0]],.0065,C.warm,6); }
  const back=(cy:number,wf:number,d:number,tilt:number):P3[]=>roundedLoop(w*wf,d,.053,3).map(([u,v])=>[x+u,cy,z+.247+v+tilt]);
  const top=front?1.695:1.612;
  b.loft([back(y+.016,.80,.112,-.055),back(y+.243,.948,.148,-.021),back(top-.123,.904,.131,.047),back(top,.70,.111,.063)],C.leather,[0,1,0]);
  for(const side of [-1,1]) {
    rail(b,[[x+side*.19,y+.103,z+.144],[x+side*.226,y+.278,z+.146],[x+side*.208,top-.117,z+.213],[x+side*.167,top-.039,z+.231]],.0065,C.warm,6);
    b.rod([x+side*.080,top-.005,z+.313],[x+side*.080,top+.079,z+.324],.011,C.nickel,8);
  }
  roundedBlock(b,x,top+.136,z+.338,w*.655,.192,.134,.055,C.hideEdge);
  // Two webbing endpoints and metal tongue laid across the empty seat cushion.
  rail(b,[[x-.233,y+.038,z+.215],[x-.194,y+.072,z+.131],[x-.087,y+.082,z+.037]],.013,C.charcoal,5);
  roundedBlock(b,x-.064,y+.086,z+.021,.054,.016,.043,.005,C.nickel);
  roundedBlock(b,x+.205,y+.039,z+.119,.056,.064,.046,.008,C.charcoal);
}
const FZ=-.784; // front face pointing +Z, all dial rings/ticks/needles share its plane
export const VILLA_PLANE_DIALS = [
  {id:'speed-pointer',x:-.553,y:1.363,r:.095}, {id:'attitude-ball',x:-.323,y:1.375,r:.105},
  {id:'height-pointer',x:-.101,y:1.363,r:.089}, {id:'power-pointer',x:.128,y:1.349,r:.073},
] as const;
function instrument(b:Stock,rig:RigPart,spec:(typeof VILLA_PLANE_DIALS)[number]) {
  const {x,y,r,id}=spec, horizon=id==='attitude-ball';
  // Lathed annular bezels, filled well behind the lip. Tick raised a fraction
  // nearer than the dial and pointer above ticks: no texture flicker at a glance.
  b.put(turnedSection([[-.008,r*.848],[-.016,r*.99],[0,r*1.037],[.009,r*.978],[.009,r*.878],[.005,r*.85]],32),C.brace,[x,y,FZ+.013],[0,-Math.PI/2,0]);
  const face=FZ+.020;
  b.rod([x,y,FZ+.001],[x,y,face],r*.885,C.charcoal,32);
  if(horizon) {
    rig(id,[x,y,face+.006],ball=>{
      const globe=new THREE.SphereGeometry(r*.744,28,16);
      // A real gimballed miniature, not a separate render pass. At the centre,
      // sky and ochre earth meet at a raised warm ivory horizon wire.
      ball.put(globe,(_u,v)=>v>0?0x78a2ad:0xad7959);
      ball.put(new THREE.TorusGeometry(r*.744,.0019,5,32),C.ivory,[0,0,0],[Math.PI/2,0,0]);
    });
    for(const k of [-1,1]) b.box(x+k*r*.48,y,face+r*.755,r*.36,.004,.004,C.ivory);
    b.rod([x-.006,y,face+r*.763],[x+.006,y,face+r*.763],.0025,C.amber,6);
  } else {
    for(let i=0;i<=16;i++) {
      const a=(-.74+.0925*i)*Math.PI,major=i%2===0,rx=Math.sin(a),ry=Math.cos(a);
      b.rod([x+rx*r*(major?.668:.727),y+ry*r*(major?.668:.727),face+.001],[x+rx*r*.81,y+ry*r*.81,face+.001],major?.00225:.0015,i>13?C.amber:C.ivory,5);
    }
    // Tiny pictograms identify each dial without pretending to teach real instruments.
    if(id==='height-pointer') rail(b,[[x-.019,y-.037,face+.001],[x-.006,y-.019,face+.001],[x+.001,y-.029,face+.001],[x+.009,y-.016,face+.001],[x+.019,y-.037,face+.001]],.0018,C.ivory,5);
    else if(id==='power-pointer') rail(b,[[x+.002,y-.018,face+.001],[x-.010,y-.032,face+.001],[x+.003,y-.030,face+.001],[x-.004,y-.044,face+.001]],.0018,C.ivory,5);
    else for (let i=0;i<3;i++) b.box(x-.009+i*.008,y-.035+i*.004,face+.002,.005,.009+i*.006,.003,C.warm);
    rig(id,[x,y,face+.009],needle=>{
      needle.fan([0,.012,0],[[-.0044,-r*.20,0],[.0044,-r*.20,0],[.0036,r*.59,0],[0,r*.755,0],[-.0036,r*.59,0]],C.ivory,[0,0,1]);
      needle.rod([0,0,-.002],[0,0,.003],.0077,C.amber,10);
    });
  }
  for(const k of [-1,1]) for(const h of [-1,1]) {
    const px=x+k*.78*r,py=y+h*.77*r;
    b.rod([px,py,FZ+.001],[px,py,FZ+.006],.0037,C.nickel,8);
  }
}
function yoke(b:Stock,rig:RigPart,x:number,pilot:boolean) {
  const y=1.152,z=-.487,id=pilot?'pilot-yoke':'passenger-yoke';
  b.rod([x,y-.026,FZ-.013],[x,y,z-.025],.023,C.brace,12,.0185);
  b.rod([x,y-.029,FZ-.020],[x,y-.023,FZ+.050],.040,C.seal,14,.035);
  rig(id,[x,y,z],part=>{
    roundedBlock(part,0,.003,.002,.125,.076,.072,.022,C.charcoal);
    for(const sg of [-1,1]) {
      rail(part,[[sg*.041,.006,-.010],[sg*.071,-.024,-.003],[sg*.115,-.049,.014],[sg*.149,-.032,.027],[sg*.160,.002,.031]],.015,C.alloy,8);
      rail(part,[[sg*.150,-.024,.027],[sg*.163,.002,.032],[sg*.169,.058,.038],[sg*.165,.084,.035],[sg*.154,.093,.033]],.018,C.hideEdge,9);
      part.rod([sg*.163,.074,.035],[sg*.163,.08,.04],.014,C.leather,8);
    }
    // Enamel willow diamond inset into the cap, not an imported manufacturer badge.
    part.fan([0,.006,.040],[[-.021,.006,.040],[0,.022,.040],[.021,.006,.040],[0,-.010,.040]],C.amber,[0,0,1]);
  });
}
function panel(b:Stock,rig:RigPart) {
  const face=(z:number,k:number):P3[]=>[[-.71,1.106],[-.70,1.423],[-.63,1.505],[-.35,1.544],[.35,1.544],[.632,1.503],[.704,1.423],[.711,1.091],[.48,1.064],[-.50,1.066]].map(([x,y])=>[x*k,y,z]);
  b.loft([face(-1.17,.91),face(-.942,1),face(FZ,1)],C.charcoal,[0,0,1]);
  rail(b,[[-.711,1.413,FZ+.002],[-.65,1.502,FZ+.011],[-.382,1.54,FZ+.025],[0,1.55,FZ+.03],[.39,1.537,FZ+.025],[.646,1.505,FZ+.011],[.71,1.405,FZ+.002]],.021,C.seal,10);
  b.box(0,1.092,FZ+.012,1.17,.021,.031,C.amber);
  for(const spec of VILLA_PLANE_DIALS) instrument(b,rig,spec);
  yoke(b,rig,-.365,true);yoke(b,rig,.365,false);
  for(const x of [-.637,-.547,-.046,.056,.154]) {
    b.rod([x,1.157,FZ],[x,1.157,FZ+.011],.021,C.brace,12);
    b.rod([x,1.154,FZ+.010],[x,1.174,FZ+.034],.007,C.ivory,7);
  }
  // Vellum route card inside a brass clip on the right fascia. Ink follows a
  // tiny diagram of the same valley: runway stripe, serpentine road, snow peaks.
  roundedBlock(b,.439,1.353,FZ+.011,.356,.226,.024,.021,C.hideEdge);
  b.box(.439,1.353,FZ+.025,.323,.192,.004,C.ivory);
  const ink=FZ+.029;
  rail(b,[[.296,1.315,ink],[.34,1.335,ink],[.395,1.306,ink],[.451,1.324,ink],[.52,1.361,ink],[.559,1.348,ink]],.0025,C.green,5);
  rail(b,[[.304,1.372,ink],[.33,1.402,ink],[.341,1.386,ink],[.367,1.418,ink],[.395,1.384,ink]],.0026,C.brace,5);
  b.box(.555,1.358,ink,.008,.100,.004,C.charcoal);for(const k of [-1,1])b.box(.439+k*.121,1.447,FZ+.035,.039,.017,.012,C.alloy);
  // Slotted quadrant with a sliding walnut grip between two detent cheeks.
  b.box(.012,1.043,-.657,.126,.033,.263,C.charcoal);
  for(const k of [-1,1])b.box(.012+k*.036,1.065,-.657,.014,.015,.201,C.nickel);
  rig('power-lever',[.012,1.054,-.621],grip=>{
    grip.rod([0,0,0],[0,.077,-.007],.008,C.alloy,8);roundedBlock(grip,0,.086,-.008,.072,.035,.037,.012,C.leather);
  });
}
export function privatePlaneCabin(b:Stock,rig:RigPart) {
  // Ribbed floor liner follows the bottom of the tub, cut around both seat rails.
  roundedBlock(b,0,.790,-.039,1.23,.046,2.12,.081,C.seal);
  for(const x of [-.37,.37]) {
    for(let i=-2;i<=2;i++) b.box(x+i*.060,.817,-.714,.018,.008,.437,C.brace);
    for(const sg of [-1,1]) {
      const px=x+sg*.102;
      b.rod([px,.822,-.828],[px,.954,-.939],.013,C.brace,8);
      b.box(px,.956,-.926,.119,.066,.024,C.charcoal,[-.34,0,0]);
      for(const row of [-1,0,1])b.box(px,.958+row*.014,-.909-row*.004,.100,.004,.004,C.alloy,[-.34,0,0]);
    }
  }
  upholstery(b,-.365,-.015,true);upholstery(b,.365,-.015,true);upholstery(b,-.339,.818,false);upholstery(b,.339,.818,false);
  for(const sg of [-1,1]) {
    rail(b,[[sg*.700,1.297,-.550],[sg*.699,1.283,-.390],[sg*.690,1.305,.281]],.035,C.leather);
    rail(b,[[sg*.676,1.288,.093],[sg*.654,1.310,.078],[sg*.658,1.311,-.039]],.012,C.nickel);
    // Open upper lip, pleated pocket and a partly folded chart behind it.
    b.box(sg*.711,1.122,.018,.028,.158,.318,C.hideEdge,[0,0,sg*.09]);
    b.box(sg*.716,1.214,.038,.014,.078,.214,C.ivory,[0,.016,sg*.09]);
    rail(b,[[sg*.702,1.191,-.137],[sg*.691,1.174,.018],[sg*.701,1.191,.17]],.006,C.warm,6);
  }
  panel(b,rig);
  for(const sg of [-1,1]) {
    b.rod([sg*.46,2.318,-.606],[sg*.533,2.288,-.588],.009,C.alloy,8);
    roundedBlock(b,sg*.39,2.282,-.606,.332,.052,.095,.016,C.leather);
  }
  // Secured picnic luggage behind the aft seats adds recognisable touring scale.
  roundedBlock(b,0,1.056,1.227,.48,.305,.216,.050,C.fern);
  for(const x of [-.144,.144])b.box(x,1.065,1.340,.028,.263,.012,C.warm);
}
