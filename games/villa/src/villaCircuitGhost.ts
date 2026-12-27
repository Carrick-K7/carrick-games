import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { coachCanopy, coachHull, type CoachCanopy, type CoachPoint, type CoachStation } from './villaCoachwork.js';
import { bentRail, ovalLoop, turnedSection } from './villaVehicleSections.js';
import { circuitLimits } from './villaCircuitRecords.js';
import type { CircuitVehicle } from './villaCircuitLayout.js';

const paint=0x6bddda, trim=0xc2fff4, glass=0x457f9a, rubber=0x214558, alloy=0x89dbeb;
const head=0xfffbe5, tail=0xff6a55;

function wheel(b:AirportStock,x:number,z:number,r:number,w:number,spokes:number) {
  const at:CoachPoint=[x,r,z];
  b.put(turnedSection([[-w*.5,r*.69],[-w*.5,r*.86],[-w*.34,r],[w*.34,r],[w*.5,r*.86],[w*.5,r*.69]],20),rubber,at);
  b.put(turnedSection([[-w*.47,r*.60],[-w*.47,r*.705],[w*.47,r*.705],[w*.47,r*.60]],20),alloy,at);
  b.rod([x-.5*w,r,z],[x+.5*w,r,z],r*.17,trim,12);
  const face=x+Math.sign(x)*w*.42;
  for(let i=0;i<spokes;i++){
    const a=Math.PI*2*i/spokes;
    b.rod([face,r,z],[face,r+r*.63*Math.sin(a),z+r*.63*Math.cos(a)],.018,alloy,4);
  }
}

/** Reduced stations from the existing Villa coachwork. Keep each car's
 * wheel openings, deck, glass, windshield rake and front/rear lighting. */
function car(b:AirportStock,vehicle:Exclude<CircuitVehicle,'scooter'>) {
  const spec=circuitLimits(vehicle), axle=spec.wheelbase/2;
  const truck=vehicle==='pickup', suv=vehicle==='suv', sedan=vehicle==='car', open=vehicle==='cabriolet';
  const r=truck?.41:suv?.42:sedan?.355:.346, end=truck?2.8:spec.halfLength-.025;
  const stations:CoachStation[]=truck?
    [[-end,.935,1.22],[-axle,1.052,1.265],[-.73,1.01,1.265],[.6,1.032,1.275],[1.21,1.038,1.265],[axle,1.052,1.225],[end,.857,1.035]]:suv?
    [[-end,.79,.97],[-2.20,.91,1.055],[-axle,.955,1.105],[-.65,.941,1.10],[.92,.948,1.10],[axle,.955,1.075],[end,.76,.88]]:sedan?
    [[-end,.735,.742],[-2.09,.878,.856],[-axle,.941,.943],[-.3,.928,.935],[.9,.91,.912],[axle,.936,.871],[end,.71,.661]]:
    [[-end,.74,.7],[-1.95,.906,.83],[-axle,.958,.91],[-.67,.919,.838],[.79,.929,.822],[axle,.95,open?.887:.824],[end,.688,open?.568:.495]];
  const canopy:CoachCanopy=truck?{frontBase:1.21,rearBase:-.73,front:[.65,.913,1.90],rear:[-.58,.926,1.90],crown:.047}:
    suv?{frontBase:.92,rearBase:-2.08,front:[.13,.787,1.661],rear:[-1.35,.799,1.61],crown:.047}:
    sedan?{frontBase:.9,rearBase:-1.84,front:[.17,.75,1.407],rear:[-.95,.751,1.4],crown:.06}:
    {frontBase:.79,rearBase:open?-1.22:-1.8,front:[.078,.708,open?1.267:1.218],rear:[-.75,.71,1.192],crown:.048};
  const hull=coachHull(stations,[-axle,axle],r,r+.033,truck?.43:suv?.32:sedan?.249:.202,.04,
    {style:truck?'utility':suv?'touring':'fastback',hoodBase:canopy.frontBase,rearGlass:canopy.rearBase,front:truck?.24:.21,rear:truck?.04:.13});
  const cab=coachCanopy(hull,canopy);
  const {frontBase:front,rearBase:rear}=canopy;
  const line=(sample:(t:number)=>CoachPoint,color:number,radius=.021)=>{
    b.put(bentRail(Array.from({length:9},(_,i)=>sample(i/8)),radius,5),color);
  };
  for(const side of [-1,1]) {
    const axes=[-axle,axle];
    for(const z of axes)wheel(b,side*(truck?.945:suv?.858:sedan?.852:.86),z,r,truck?.267:.236,truck?6:5);
    const panels=[-end,...axes.flatMap(x=>[x-r-.12,...Array.from({length:13},(_,j)=>x+(r+.071)*Math.cos(Math.PI*(12-j)/12)),x+r+.12]),end].sort((a,b)=>a-b);
    b.sheet(panels.length-1,4,(u,v)=>hull.side(side,panels[Math.round(u*(panels.length-1))],v),paint,[side,0,0]);
    line(t=>hull.side(side,rear+(front-rear)*t,.93),trim,.015);
    if(!open) {
      b.sheet(16,3,(u,v)=>cab.window(side,rear+u*(front-rear),v),glass,[side,0,0]);
      line(t=>cab.roof(side>0?1:0,t),trim);
      line(t=>cab.window(side,truck?.1:-.48,t),paint,.031);
    } else {
      b.put(new THREE.SphereGeometry(.166,10,7).scale(1,1.27,.7),alloy,[side*.415,.977,-.515]);
      b.rod([side*.42,.77,-.60],[side*.42,1.025,-.75],.079,rubber);
    }
    const handle=hull.side(side,front-.79,.84);
    b.box(handle[0],handle[1],handle[2],.028,.028,.193,trim);
    const mirror=hull.side(side,front-.17,.98);
    b.rod(mirror,[mirror[0]+side*.094,mirror[1]+.085,mirror[2]],.019,trim);
    b.put(new THREE.SphereGeometry(.079,8,5).scale(1.17,.66,.9),paint,[mirror[0]+side*.101,mirror[1]+.079,mirror[2]]);
    for(const direction of [-1,1]) {
      const nose=direction>0, lamp=nose?head:tail;
      b.sheet(6,2,(u,v)=>hull.fascia(end*direction,side*(.485+.43*u),
        truck?.45+.43*v:.64+u*.115+v*.15,.021),lamp,[0,0,direction]);
    }
  }
  for(const direction of [-1,1]) {
    const nose=direction>0;
    b.sheet(12,5,(u,v)=>hull.fascia(end*direction,2*u-1,v),paint,[0,0,direction]);
    b.sheet(9,2,(u,v)=>hull.fascia(end*direction,1.2*u-.6,.085+v*(nose&&truck?.63:.24),.017),rubber,[0,0,direction]);
    line(t=>hull.fascia(end*direction,t*1.7-.85,.052,.01),alloy);
    if(!nose&&!truck)line(t=>hull.fascia(-end,t-0.5,.71,.02),tail,.014);
    if(nose||!open) {
      b.sheet(12,4,(u,v)=>cab.wind(nose,u,v),glass,[0,.45,direction]);
      for(const edge of [0,1])line(t=>cab.wind(nose,edge,t),trim,.029);
      line(t=>cab.wind(nose,t,1),trim,.023);
    }
  }
  if(!open)b.sheet(10,6,cab.roof,sedan?glass:paint,[0,1,0]);
  b.sheet(12,8,(u,v)=>hull.deck(u*2-1,front+(end-front)*v),paint,[0,1,0]);
  if(truck) {
    b.box(0,.793,-1.743,1.95,.076,1.99,rubber);
    for(const side of [-1,1])b.box(side*.976,1.266,-1.74,.122,.049,2.02,trim);
  } else b.sheet(12,6,(u,v)=>hull.deck(u*2-1,-end+(rear+end)*v),paint,[0,1,0]);
  if(suv) {
    for(const side of [-1,1])line(t=>cab.roof(side===1?.9:.1,t),trim,.034);
    b.box(0,1.602,-1.49,1.62,.042,.218,alloy);
  }
}

/** Compact, fully faired 820RR silhouette with a tapered single seat,
 * raised rear cowl, fork pair, brake rotors and a swept bubble screen. */
function motorbike(b:AirportStock) {
  wheel(b,0,-.71,.32,.189,7);
  wheel(b,0,.71,.30,.125,7);
  const panels=(sections:number[][],color:number)=>b.loft(sections.map(([z,y,w,h])=>
    ovalLoop(w/2,h/2,10,.81).map(([x,v]):CoachPoint=>[x,y+v,z])),color,[0,0,1]);
  panels([[-.55,.69,.16,.11],[-.21,.565,.424,.68],[.18,.526,.534,.724],[.449,.689,.431,.431],[.628,.83,.283,.177]],paint);
  panels([[-.84,.943,.114,.057],[-.61,.92,.228,.143],[-.352,.81,.276,.165],[-.159,.789,.22,.1]],alloy);
  panels([[-.53,.856,.14,.055],[-.364,.848,.23,.084],[-.154,.84,.207,.084]],rubber);
  panels([[-.156,.826,.308,.132],[.08,.89,.393,.231],[.242,.845,.312,.139]],paint);
  panels([[.22,1.096,.228,.021],[.461,1.008,.32,.071],[.657,.9,.252,.038]],glass);
  for(const side of [-1,1]) {
    b.rod([side*.083,.3,.71],[side*.083,.967,.352],.03,alloy);
    b.rod([side*.071,.398,-.13],[side*.071,.317,-.71],.044,rubber);
    b.rod([side*.08,.938,.368],[side*.325,.951,.195],.022,rubber);
    b.rod([side*.111,.862,.552],[side*.256,1.024,.506],.014,trim);
    b.put(new THREE.SphereGeometry(.06,8,5).scale(1,.62,.68),glass,[side*.278,1.025,.492]);
    b.rod([side*.03,.812,.643],[side*.153,.846,.586],.023,head);
    b.rod([side*.017,.947,-.842],[side*.084,.949,-.814],.02,tail);
    b.rod([side*.175,.272,.11],[side*.157,.54,-.631],.049,alloy);
    b.rod([side*.081,.30,.71],[side*.091,.30,.71],.163,alloy,16);
  }
}

export function makeCircuitGhost(parent:THREE.Object3D,vehicle:CircuitVehicle) {
  const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,toneMapped:false});
  material.name='circuit/ghost-coat';
  const b=new AirportStock(parent,'circuit/ghost/'+vehicle,material);
  if(vehicle==='scooter')motorbike(b); else car(b,vehicle);
  const root=b.finish();
  root.userData.animated=true;
  // One translucent draw with low-coverage glass, a brighter skyline and
  // warm rear lenses. No copied vehicle rig, driver, shadows or colliders.
  root.traverse(o=>{
    if(!(o instanceof THREE.Mesh))return;
    const g=o.geometry, n=g.getAttribute('normal'), c=g.getAttribute('color');
    const rgba=new THREE.BufferAttribute(new Float32Array(4*n.count),4);
    const rgb=new THREE.Color();
    for(let i=0;i<n.count;i++) {
      rgb.fromBufferAttribute(c,i);
      const key=rgb.getHex(), light=key===head||key===tail, pane=key===glass;
      const gain=light?1:.68+.25*n.getY(i)+.13*n.getX(i);
      rgba.setXYZW(i,rgb.r*gain,rgb.g*gain,rgb.b*gain,light?1:pane?.38:.71);
    }
    g.setAttribute('color',rgba);
    g.computeBoundingBox();g.computeBoundingSphere();
  });
  return {root,material};
}
