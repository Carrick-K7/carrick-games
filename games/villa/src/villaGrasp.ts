import * as THREE from 'three';
import { wovenCloth } from './villaCabinetDressings.js';
import { HandSculpt, type Section } from './villaHandSculpt.js';

const knuckle = 0xdaa087;
const folds = 0xaf6f57;
const palm = 0xe1ad92;
const nail = 0xf0c7af;
export const sweater = 0x63766a;

// One left hand, with the thumb towards -Z and index finger highest.
// All contact sizing happens in local millimetres, before a turn or bank.
export function wrapFingers(radius: number, motorcycle = false, brake?: readonly [number, number]) {
  const m = new HandSculpt(), r = radius;
  // Carpal arch and the hollow between the palm and the folded fingers.
  m.sweep([[r+18,-10,-104,17,14,.86],[r+20,-9,-83,29,22],
    [r+20,-6,-63,30,21],[r+20,-2,-43,35,21],[r+20,1,-26,39,20],
    [r+19,3,-12,40,18],[r+17,4,1,39,16],[r+15,4,10,37,14],
    [r+12,4,17,35,10],[r+9,4,19,29,7],[r+7,4,21,0,0]],palm,'y','skin',24);
  // Four independently tapered phalange chains. The index and middle finger
  // of the throttle hand may follow the moving front brake lever.
  for (let i=0;i<4;i++) {
    const y=32-18.4*i, w=10.1-i*.69, shift=i===3?6:i===2?2:0;
    const base: Section[]=[
      [r+18,y-1,-9,w*.88,6],[r+17,y,4,w+1.2,11],[r+14,y+.2,12,w,11],
    ];
    if (brake && i<2) {
      const d=brake[i];
      m.sweep([...base,[r+9,y,d*.47,w*.95,10],[r+5,y-1,d*.74,w,9],
        [r-1,y-2,d-6,w*.93,8,.95],[12,y-4,d+6,w,9],[1,y-5,d+13,w*.87,8],
        [-9,y-5,d+13,w*.83,7],[-17,y-4,d+10,6,6],[-21,y-4,d+7,0,0]],knuckle);
      continue;
    }
    const beyond=r+10;
    m.sweep([...base,
      [r+9,y+1,20,w*.91,10],[r+2,y+1,25,w*.92,9.4,.95],
      [r-5,y+1,beyond,w,9.5],[6,y+1,beyond+1,w*.97,9.4],
      [0,y+1,beyond,w*.90,9,.97],[-5,y,beyond,w*.87,8,.93],
      [-13+shift,y,r+7,w*.93,8.2],[-20+shift,y-1,r+3,w*.84,7.5],
      [-r-5+shift,y-2,15+shift,w*.82,7.8],[-r-8+shift,y-2,8+shift,w*.74,7.2],
      [-r-9+shift,y-2,4+shift,w*.59,5],[-r-9+shift,y-2,1+shift,0,0]],knuckle);
    m.sweep([[-r-10+shift,y-2,20+shift,0,0],[-r-12+shift,y-2,16+shift,4,.8],
      [-r-14+shift,y-2,12+shift,w*.52,1.1],[-r-15+shift,y-2,8+shift,w*.48,1],
      [-r-14+shift,y-2,5+shift,0,0]],nail,'y','nail',10);
    // A pair of narrow flexure lines on the back of each proximal joint.
    for(const dz of [-1.4,1.4]) m.sweep([
      [r+22,y-5,13+dz,0,0],[r+23.7,y,13+dz,.49,.44],
      [r+22,y+5,13+dz,0,0]],folds,'z','skin',6);
  }
  // The thumb crosses in front, opposed to the curled index.
  m.sweep([[r+18,-2,-50,6,10],[r+11,6,-42,20,17],[r+4,14,-36,18,15],
    [r-5,21,-r-13,15,12],[r-12,27,-r-12,12,11],
    [3,31,-r-11,11,10,.93],[-4,35,-r-11,11,10],[-11,39,-r-10,10.5,10],
    [-17,42,-r-9,9,9],[-21,44,-r-8,6,6],[-23,45,-r-7,0,0]],0xe5b298);
  m.sweep([[0,35,-r-20,0,0],[-3,36,-r-20.6,4,.9],
    [-7,38,-r-20.5,6,1.25],[-13,41,-r-19.4,6.1,1.15],
    [-17,43,-r-17.1,4,.94],[-19,44,-r-15,0,0]],nail,'y','nail');
  m.sweep([[-14,36,-r-18.9,0,0],[-16,42,-r-18.52,.85,.51],
    [-12,47,-r-18.95,0,0]],0xffdebf,'z','nail',8);
  if(motorcycle) {
    // Black nappa palm and a curved pad over each knuckle. Use the same
    // curled fingers for the left glove and the throttle hand.
    for(let j=0;j<m.rgb.length;j+=3) {
      const v=m.rgb[j]*.042;
      m.rgb[j]=v*.81; m.rgb[j+1]=v*.88; m.rgb[j+2]=v;
    }
    for(let i=0;i<4;i++) {
      const y=32-18.4*i, x=r+27-i*.6;
      m.sweep([[x-6,y,-16,0,0],[x,y,-11,7,3],[x+2,y,-4,8.6,4.5],
        [x+2,y,5,8.8,4.6],[x,y,11,7,3.6],[x-6,y,16,0,0]],0x454646,'y','leather',12);
    }
    m.sweep([[r+33,-29,-34,0,0],[r+38,-20,-36,2.1,1.6],
       [r+41,0,-38,2.1,1.5],[r+38,20,-40,2.1,1.6],[r+32,31,-42,0,0]],0xc99453,'z','piping',8);
  }
  return { model:m, wrist:new THREE.Vector3((r+20)*.001,-.009,-.082) };
}

// Fit soft tissue against a circular or elliptical grip. Keep the hollow of
// the palm, with a small margin for the compression at the knuckles.
export function seatOnGrip(model: HandSculpt, cross: (h:number)=>[number, number, number, number], curve?: (h:number)=>[number,number]) {
  const p=model.positions;
  for(let i=0; i<p.length; i+=3) {
    let x=p[i],y=p[i+1],z=p[i+2];
    const [outer, inner, depth, offset]=cross(y);
    const scale=Math.max(1,1/Math.max(.01,Math.hypot(x/(x<0?inner:outer),(z-offset)/depth)));
    x*=scale;
    z=offset+(z-offset)*scale;
    if(curve) {
      const [cx,angle]=curve(y);
      // Only bend the pads. The wrist keeps its length and axis.
      const w=THREE.MathUtils.smoothstep(z,-.078,-.038);
      p[i]=x+w*(cx+x*(Math.cos(angle)-1));
      p[i+1]=y+w*x*Math.sin(angle);
    } else p[i]=x;
    p[i+2]=z;
  }
}

// Allocate one repeat of wool per scene, even if every seat has been used.
// Each sleeve may still tint its own material independently.
const woolMaps=new WeakMap<THREE.Object3D,THREE.Texture>();
export function sleeveWool(parent:THREE.Object3D) {
  while(parent.parent)parent=parent.parent;
  const map=woolMaps.get(parent);
  if(map)return new THREE.MeshStandardMaterial({map,roughness:.94});
  const stock=wovenCloth('#ffffff','herringbone');
  woolMaps.set(parent,stock.map!);
  return stock;
}

export function knittedSleeve(name:string, parent:THREE.Object3D) {
  // Nominal length 300 mm. The contact edge sits just above the wrist.
  const m=new HandSculpt();
  m.sweep([[0,0,-10,21,17,.59],[0,0,-11,31,26,.77],
    [0,0,-9,36,31],[0,0,-6,37,32],[0,0,16,37,33],
    [0,0,24,38,34,.95],[0,0,27,38,34,.72]],sweater,'y','knit');
  m.sweep([[0,0,24,37,33,.52],[0,0,27,43,37,.78],[0,1,34,45,39],
    [0,-1,47,46,40],[0,-1,55,44,40,.88],[0,1,62,42,37,.71],
    [0,2,69,47,43],[0,0,86,48,44],[0,-2,125,49,46],[0,-2,137,45,43,.82],
    [0,-1,144,43,40,.73],[0,0,151,48,45,.95],[0,1,191,54,52],
    [0,0,272,62,57],[0,0,300,63,59],[0,0,305,0,0]],sweater,'y','drape',24);
  return m.mesh(name,.94,sleeveWool(parent));
}

const normal=new THREE.Vector3(0,0,1), delta=new THREE.Vector3();
export function reachFrom(sleeve:THREE.Mesh, wrist:THREE.Vector3, elbow:THREE.Vector3) {
  sleeve.position.copy(wrist);
  delta.subVectors(elbow,wrist);
  sleeve.scale.z=delta.length()/.30;
  sleeve.quaternion.setFromUnitVectors(normal,delta.normalize());
}
