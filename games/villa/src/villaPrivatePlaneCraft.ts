import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { bentRail, ovalLoop, roundedLoop, sectionLoft, turnedSection, type P3 } from './villaVehicleSections.js';
import { VILLA_FLIGHT_GEAR } from './villaFlight.js';

/** Original Willow high-wing tourer: metres, right +X, up +Y, propeller at -Z.
 * All exterior faces have an underside or a return. The cabin is a hollow tub
 * with actual framed glazing, not a painted patch on a closed ellipsoid. */
export const PAINT = { linen:0xece6d5, pear:0xf7eed8, green:0x38675b, fern:0x689187, amber:0xc58c48,
  alloy:0xa6aaa0, nickel:0xbcc5c1, brace:0x70817e, seal:0x434f4e, rubber:0x354044, shadow:0x283b3d,
  leather:0xad7752, hideEdge:0x835c43, warm:0xdbb38c, charcoal:0x373e41, ivory:0xf1e2ba } as const;
const C=PAINT,TAU=Math.PI*2;
export type Stock=AirportStock;
export function rail(b:Stock,points:P3[],r:number,color:number,sides=8) {b.put(bentRail(points,r,sides),color);}
export function roundedBlock(b:Stock,x:number,y:number,z:number,w:number,h:number,d:number,r:number,color:number) {
  const rings=[[-d/2,.92],[-d/2+Math.min(r,d*.2),1],[d/2-Math.min(r,d*.2),1],[d/2,.93]].map(([off,k])=>roundedLoop(w*k,h*k,r,3).map(([u,v]):P3=>[x+u,y+v,z+off]));
  b.put(sectionLoft(rings),color);
}
export type RigPart=(name:string,pivot:P3,build:(b:Stock)=>void)=>void;
const section=(z:number,y:number,w:number,h:number):P3[]=>ovalLoop(w,h,24,.75).map(([u,v])=>[u,y+v,z]);
export function privatePlaneHull(b:Stock) {
  // Die-formed engine enclosure, with a real pierced front plate and recessed
  // cooling inlets at either side of the shaft. The nose doesn't seal the windscreen.
  const front=-2.53, noseY=1.32;
  b.loft([section(front,noseY,.469,.335),section(-2.43,1.323,.55,.36),section(-2.18,1.275,.632,.425),
    section(-1.65,1.20,.726,.46),section(-1.22,1.132,.75,.459)],(_x,y)=>y<.86?C.green:y<1.08?C.fern:C.linen,[0,0,1],false,true);
  const rim=section(front,noseY,.469,.335);
  const holes=[-1,1].map(side=>ovalLoop(.128,.080,16).map(([x,y]):P3=>[side*.264+x,1.302+y,front]));
  const tri=THREE.ShapeUtils.triangulateShape(rim.map(([x,y])=>new THREE.Vector2(x,y)),holes.map(h=>h.map(([x,y])=>new THREE.Vector2(x,y))));
  const g=new THREE.BufferGeometry(), points=[...rim,...holes[0],...holes[1]];
  g.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
  g.setIndex(tri.flatMap(([a,b,c])=>[c,b,a]));g.computeVertexNormals();b.put(g,C.linen);
  for(const side of [-1,1]) {
    const ann=(z:number,w:number,h:number)=>ovalLoop(w,h,16).map(([x,y]):P3=>[side*.264+x,1.302+y,z]);
    b.loft([ann(front,.128,.080),ann(front+.018,.114,.068),ann(front+.114,.099,.062)],C.brace,[0,0,1],false,false);
    b.fan([side*.264,1.302,front+.117],ann(front+.117,.099,.062),C.shadow,[0,0,-1]);
    b.rod([side*.47,.99,-1.81],[side*.55,.91,-1.65],.057,C.brace,10,.048);
  }
  // Closed U section (outer keel → right sill → INNER floor → left sill). There
  // is air from the carpet upwards, right through the seats and viewing volume.
  const tub=(z:number,k:number,raise:number):P3[]=>[
    [-.73,1.46],[-.79,1.32],[-.796,1.035],[-.68,.809],[-.39,.655],[.39,.655],[.68,.809],[.796,1.035],
    [.79,1.32],[.73,1.46],[.685,1.46],[.736,1.31],[.742,1.06],[.618,.863],[.37,.765],[-.37,.765],
    [-.618,.863],[-.742,1.06],[-.736,1.31],[-.685,1.46],
  ].map(([x,y])=>[x*k,y+raise,z]);
  b.loft([tub(-1.25,.935,.018),tub(-.79,1,0),tub(.76,1,0),tub(1.36,.90,.038)],(_x,y)=>y<.86?C.green:y<1.08?C.fern:C.linen,[0,0,1]);
  // Riveted colour flash follows both sides of the shell, across the door and onto the boom.
  for(const side of [-1,1]) {
    const livery=[[-2.38,.54,1.32],[-2.18,.634,1.26],[-1.66,.732,1.23],[-1.23,.750,1.22],[-.79,.797,1.19],[.76,.797,1.19],[1.35,.724,1.23],[1.81,.565,1.29],[2.48,.413,1.38],[3.22,.281,1.46],[4.12,.139,1.55]];
    const stripe=(offset:number,width:number,col:number)=>{
      for(let i=1;i<livery.length;i++) {
        const a=livery[i-1],v=livery[i],scale=(j:number)=>.48+.52*Math.sin((j+1)/(livery.length+1)*Math.PI);
        b.sheet(1,1,(u,t)=>{const bump=(offset+t*width)*(scale(i-1)*(1-u)+scale(i)*u);
          return [side*(a[1]+(v[1]-a[1])*u+.003),a[2]+(v[2]-a[2])*u+bump,a[0]+(v[0]-a[0])*u];},col,[side,0,0]);
      }
    };
    stripe(-.04,.085,C.green);stripe(.065,.022,C.amber);
  }
  const profiles=[section(1.32,1.252,.713,.563),section(1.83,1.32,.56,.436),section(2.49,1.385,.407,.323),section(3.22,1.46,.272,.23),section(4.1,1.56,.131,.15),section(4.58,1.57,.062,.092),section(4.65,1.57,.029,.048)];
  b.loft(profiles,(_x,y)=>y<1.04?C.fern:C.linen,[0,0,1]);
}
const windshield=(u:number,v:number):P3=>{
  const a=2*u-1;return [a*(.714-.047*v),1.48+.80*v+.048*(1-a*a)*v,-1.24+.54*v-.105*(1-a*a)*Math.sin(.36+v*1.94)];
};
const sideLite=(sg:number,u:number,v:number):P3=>{
  const f=windshield(sg>0?1:0,v), endZ=.96-.14*v;
  return [sg*(Math.abs(f[0]) + .051*Math.sin(u*Math.PI)*(1-.38*v)), f[1]+.042*Math.sin(u*Math.PI)*v-.035*u*v,f[2]+(endZ-f[2])*u];
};
const aftLite=(u:number,v:number):P3=>{
  const a=2*u-1;return [a*(.717-.049*v),1.57+.67*v+.052*(1-a*a)*v,1.45-.62*v+.055*(1-a*a)];
};
function curve(sample:(t:number)=>P3,n=9) {return Array.from({length:n+1},(_,i)=>sample(i/n));}
export function privatePlaneCanopy(b:Stock,glass:Stock) {
  // Lightly tinted upper edge; the centre and the low look-to-runway band stay clear.
  const tint=(_x:number,y:number)=>y>2.17?0x839e9f:y>2.05?0xcadbd6:0xfcfffa;
  glass.sheet(12,5,windshield,tint,[0,.24,-1]);
  glass.sheet(10,4,aftLite,tint,[0,.35,1]);
  // Laminated panes sit in rubber rebates behind the formed header and scuttle;
  // no middle post in front of the pilot, and front view remains optically clear.
  for(const v of [0,1]) {
    rail(b,curve(t=>windshield(t,v)),v?.033:.024,v?C.linen:C.seal);
    rail(b,curve(t=>aftLite(t,v)),.026,C.linen);
  }
  for(const sg of [-1,1]) {
    glass.sheet(9,5,(u,v)=>sideLite(sg,u,v),tint,[sg,0,0]);
    const f=(v:number)=>windshield(sg>0?1:0,v);
    rail(b,curve(f),.032,C.linen);rail(b,curve(t=>sideLite(sg,.695,t)),.029,C.fern);
    for(const v of [0,1])rail(b,curve(u=>sideLite(sg,u,v)),.030,v?C.linen:C.seal);
    const end=(v:number)=>sideLite(sg,1,v),back=(v:number)=>aftLite(sg>0?1:0,v);
    b.sheet(2,5,(u,v)=>{const a=end(v),c=back(v);return [a[0]+(c[0]-a[0])*u,a[1]+(c[1]-a[1])*u,a[2]+(c[2]-a[2])*u];},C.linen,[sg,0,0]);
    rail(b,curve(end),.026,C.seal);rail(b,curve(back),.028,C.linen);
    // Door seam and sprung handle return onto the end fittings instead of floating off the flank.
    rail(b,[[sg*.744,1.46,-1.13],[sg*.779,1.15,-.95],[sg*.739,.925,-.74],[sg*.747,.937,.44],[sg*.799,1.19,.56],[sg*.748,1.47,.535]],.009,C.brace,6);
    rail(b,[[sg*.796,1.315,.38],[sg*.829,1.338,.36],[sg*.830,1.336,.18],[sg*.795,1.318,.162]],.012,C.nickel);
  }
  const roof=(z:number,w:number,y:number)=>roundedLoop(w,.107,.047,4).map(([x,h]):P3=>[x,y+h,z]);
  b.loft([roof(-.74,1.31,2.336),roof(-.57,1.428,2.394),roof(.63,1.44,2.397),roof(.86,1.321,2.33)],C.linen,[0,0,1]);
}
/** Airfoil sections with a round leading edge and thin, returned trailing edge. */
function bladeSection(x:number,y:number,lead:number,tail:number,thick:number,sign=1):P3[] {
  return [[0,0],[.024,.52],[.11,.88],[.31,1],[.60,.72],[.86,.31],[1,.06],[1,-.07],[.72,-.18],[.25,-.33],[.066,-.30],[.012,-.15]].map(([t,h])=>[x,y+h*thick,lead+(tail-lead)*t*sign]);
}
/** Swaged seams and the service cover actually follow the lower airfoil, not a
 * horizontal sticker hanging off the skin. Read the same station coordinates as
 * the wing loft. Facing it from the marked walk reveals the strut socket & panel. */
function dressUnderwing(b:Stock,stations:P3[][],ribs:number[],coverX:number) {
  const ts=[0,.012,.066,.25,.72,1],ids=[0,11,10,9,8,7];
  const point=(x:number,t:number,proud=0):P3=>{
    let i=1,j=1;while(i<stations.length-1 && x>Math.abs(stations[i][0][0]))i++;
    while(j<ts.length-1 && t>ts[j])j++;
    const a=stations[i-1],d=stations[i],span=(x-Math.abs(a[0][0]))/(Math.abs(d[0][0])-Math.abs(a[0][0])),chord=(t-ts[j-1])/(ts[j]-ts[j-1]);
    return [0,1,2].map(k=>(1-span)*(a[ids[j-1]][k]*(1-chord)+a[ids[j]][k]*chord)+span*(d[ids[j-1]][k]*(1-chord)+d[ids[j]][k]*chord)-(k===1?proud:0)) as P3;
  };
  for(const x of ribs){
    b.sheet(1,8,(u,v)=>point(x+.011*(u-.5),.086+.86*v,.002),0xbebba8,[0,-1,0]);
    for(const t of [.18,.38,.65,.87])b.rod(point(x,t,.001),point(x,t,.006),.008,0xc0bdac,6,.006);
  }
  const oval=(k:number,p:number)=>ovalLoop(k*.18,k*.115,20).map(([x,t])=>point(coverX+x,.48+t,p));
  b.loft([oval(1,.003),oval(.97,.009),oval(.91,.009)],0x91a096,[0,-1,0],false,false);
  b.fan(point(coverX,.48,.010),oval(.91,.010),0xd9d7c6,[0,-1,0]);
  for(let i=0;i<6;i++){const a=i*TAU/6,x=coverX+.148*Math.cos(a),t=.48+.091*Math.sin(a);b.rod(point(x,t,.009),point(x,t,.013),.008,C.brace,7,.007);}
}
export function privatePlaneWings(b:Stock,rig:RigPart) {
  for(const sg of [-1,1]) {
    const foil=(x:number,y:number,front:number,rear:number,th:number)=>bladeSection(sg*x,y,front,rear,th);
    const root=foil(.57,2.393,-.72,.989,.157),joint=foil(2.21,2.437,-.66,.984,.142);
    const inner=[root,foil(.96,2.398,-.74,1.012,.162),joint];
    b.loft(inner,C.pear,[sg,0,0]);dressUnderwing(b,inner,[1.03,1.84],1.52);
    // The aft quarter OUTBOARD of the triangular fairing is a separate hinged part.
    const panel=[foil(2.205,2.437,-.66,.594,.133),foil(3.63,2.471,-.553,.594,.111),foil(4.19,2.489,-.507,.594,.086),foil(4.32,2.492,-.491,.594,.083),foil(4.43,2.494,-.476,.594,.081),foil(4.985,2.507,-.41,.594,.069)];
    b.loft(panel.slice(0,3),C.pear,[sg,0,0],true,false);dressUnderwing(b,panel,[2.45,3.53,4.71],3.10);
    b.loft(panel.slice(2,4),C.green,[sg,0,0],false,false);b.loft(panel.slice(3,5),C.amber,[sg,0,0],false,false);b.loft(panel.slice(4),C.pear,[sg,0,0],false,true);
    b.loft([foil(4.986,2.507,-.41,.821,.069),foil(5.13,2.508,-.36,.797,.066),foil(5.27,2.51,-.22,.684,.057),foil(5.335,2.51,.076,.48,.045)],C.green,[sg,0,0]);
    for(const x of [2.53,3.51,4.57])b.rod([sg*x,2.455,.56],[sg*x,2.455,.685],.021,C.brace,7);
    rig(sg<0?'port-aileron':'starboard-aileron',[sg*2.22,2.459,.62],part=>{
      part.loft([bladeSection(0,-.015,0,.355,.053),bladeSection(sg*1.94,.013,0,.269,.048),bladeSection(sg*2.732,.024,0,.196,.04)],C.linen,[sg,0,0]);
    });
    // Lift struts are BEHIND the doorway on the open approach from the marked walk.
    b.rod([sg*.676,.957,.86],[sg*3.55,2.448,.635],.040,C.alloy,9,.032);
    b.rod([sg*.694,.977,.91],[sg*2.43,2.453,.187],.026,C.fern,8,.021);
    b.loft([foil(.046,1.595,3.54,4.381,.099),foil(1.02,1.634,3.713,4.381,.067),foil(1.645,1.66,3.90,4.381,.044),foil(1.74,1.661,4.011,4.365,.034)],C.linen,[sg,0,0]);
  }
  rig('tail-elevator',[0,1.637,4.407],part=>{for(const sg of [-1,1])part.loft([bladeSection(sg*.11,-.011,0,.241,.048),bladeSection(sg*1.04,.003,0,.21,.037),bladeSection(sg*1.661,.024,0,.139,.028)],C.green,[sg,0,0]);});
  const fin=(y:number,lead:number,end:number,w:number):P3[]=>[[0,0],[.1,.76],[.32,1],[.82,.43],[1,.08],[1,-.1],[.74,-.46],[.28,-.92],[.065,-.5]].map(([u,t])=>[w*t,y,lead+(end-lead)*u]);
  const finRings=[fin(1.49,3.02,4.456,.14),fin(1.813,3.40,4.456,.112),fin(2.57,3.846,4.456,.065),fin(2.676,3.897,4.456,.058),fin(2.92,4.059,4.456,.042),fin(2.975,4.165,4.443,.025)];
  b.loft(finRings.slice(0,3),C.green,[0,1,0],true,false);b.loft(finRings.slice(2,4),C.amber,[0,1,0],false,false);b.loft(finRings.slice(3),C.green,[0,1,0],false,true);
  rig('tail-rudder',[0,1.57,4.478],part=>part.loft([fin(0,0,.207,.037),fin(.42,0,.274,.035),fin(1.13,0,.237,.028),fin(1.37,0,.136,.022)],C.fern,[0,1,0]));
}
function rollStock(b:Stock,w:number,r:number) {
  b.put(turnedSection([[-w*.46,r*.55],[-w*.54,r*.78],[-w*.42,r*.947],[-w*.24,r],[w*.24,r],[w*.42,r*.947],[w*.54,r*.78],[w*.46,r*.55]],24),C.rubber);
  b.rod([-w*.50,0,0],[w*.50,0,0],r*.555,C.brace,18);
  for (const sg of [-1,1]){
    b.put(turnedSection([[-.009,r*.47],[0,r*.551],[.009,r*.531],[.011,r*.42]],20),C.alloy,[sg*w*.51,0,0]);
    for(let i=0;i<5;i++) {const a=i*TAU/5;b.rod([sg*w*.534,.031*Math.cos(a),.031*Math.sin(a)],[sg*w*.534,r*.45*Math.cos(a+.16),r*.45*Math.sin(a+.16)],.012,C.nickel,6);}
    b.rod([sg*w*.519,0,0],[sg*(w*.53+.016),0,0],.035,C.amber,12,.027);
  }
}
export function privatePlaneGear(b:Stock,rig:RigPart) {
  VILLA_FLIGHT_GEAR.forEach((w,i)=>{
    const width=i?.174:.15,sg=Math.sign(w.x);
    if(i) {
      b.rod([sg*.56,.93,.37],[sg*.94,.42,.47],.062,C.linen,10,.048);
      b.rod([sg*.94,.42,.47],[w.x,w.r,w.z],.044,C.brace,9);
      b.rod([sg*.62,.824,-.018],[sg*.963,.36,.464],.026,C.alloy,8);
    } else {
      b.rod([0,1.084,-1.32],[0,.429,-1.50],.061,C.alloy,10,.049);
      for(const k of [-1,1])b.rod([k*.043,.53,-1.467],[k*.095,w.r,-1.52],.022,C.brace,7);
    }
    rig(i===0?'nose-wheel':i===1?'port-wheel':'starboard-wheel',[w.x,w.r,w.z],part=>rollStock(part,width,w.r));
  });
  rig('propeller',[0,1.32,-2.607],part=>{
    const ring=(z:number,w:number,h:number)=>section(z,0,w,h);
    part.loft([ring(-.275,.023,.023),ring(-.226,.109,.109),ring(-.141,.164,.164),ring(-.049,.191,.191),ring(.019,.186,.186)],C.nickel,[0,0,1]);
    for(let i=0;i<3;i++) {
      const a=i*TAU/3, ca=Math.cos(a),sa=Math.sin(a);
      const slice=(r:number,off:number,w:number,th:number,tw:number):P3[]=>ovalLoop(w,th,10).map(([u,v])=>{
        const d=off+u*Math.cos(tw)-v*Math.sin(tw);return [r*ca-d*sa,r*sa+d*ca,-.004+u*Math.sin(tw)+v*Math.cos(tw)];
      });
      const blade=[slice(.116,0,.048,.024,.93),slice(.275,.008,.093,.022,.61),slice(.54,.029,.098,.017,.343),slice(.811,.067,.068,.010,.224),slice(.902,.079,.045,.008,.14),slice(.938,.083,.021,.006,.1)];
      part.loft(blade.slice(0,4),C.charcoal,[ca,sa,0],true,false);part.loft(blade.slice(3,5),C.warm,[ca,sa,0],false,false);part.loft(blade.slice(4),C.amber,[ca,sa,0],false,true);
    }
  });
}
