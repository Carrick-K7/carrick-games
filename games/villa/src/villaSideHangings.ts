import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { curtain } from './villaFurnitureTextiles.js';
import type { draperyStock } from './villaDraperyStock.js';
import { millSection, turnSection, type Section } from './villaArchitecturalStock.js';

/** The front dressings have a short stationary track each, inside the
 * traversing linen. Their silhouettes also define the daylight blockers. */
export const sideHangings = [
  ...[-11.05,-8.97,-5.72,-2.8].map(x=>({x,z:8.513,width:.38,pleats:4,tint:'#cdc0a7'})),
  ...[-21.9,-14.5].map(x=>({x,z:-17.714,width:.47,pleats:5,tint:'#b5b6a5'}))
] as const;
export const apronTop=6.666, apronLength=2.981;
const bonnet:Section=[
  [-.037,-.027],[-.039,-.026],[-.04,-.023],[-.04,-.022],[-.039,-.021],
  [-.038,-.021],[-.038,-.018],[-.04,-.017],[-.04,.017],[-.039,.019],
  [-.038,.020],[-.037,.021],[-.037,.024],[-.035,.026],[-.032,.027],
  [.032,.027],[.035,.026],[.037,.024],[.037,.021],[.038,.020],[.039,.019],
  [.04,.017],[.04,-.017],[.038,-.018],[.038,-.021],[.039,-.021],
  [.04,-.022],[.04,-.023],[.039,-.026],[.037,-.027]
];

const hookY=apronTop+.011;

function drop(){
  const spring=6.9-hookY;
  // Pad, turned rose, neck, stem and the retaining nut on the rail.
  // A flat ceiling starts 214 mm from the plaster face.
  const pin:Section=[
    [0,.026],[.016,.026],[.018,.027],[.018,.029],[.016,.030],
    [.013,.030],[.012,.033],[.011,.034],[.009,.035],[.008,.039],
    [.008,spring-.027],[.0085,spring-.024],[.011,spring-.021],
    [.012,spring-.017],[.014,spring-.016],[.019,spring-.016],
    [.0195,spring-.014],[.025,spring-.012],[.0275,spring-.011],
    [.028,spring-.009],[.028,spring-.008],[.026,spring-.0075],
    [.026,spring-.006],[.029,spring-.006],[.031,spring-.004],
    [.031,spring+.0002],[0,spring+.0002],
  ];
  return turnSection(pin,40);
}
function dress({x,z,width,pleats,tint}:typeof sideHangings[number]){
  const piece=curtain(width,apronLength,pleats,x);
  const g=piece.toNonIndexed();
  piece.dispose();
  const p=g.getAttribute('position'), chart=g.getAttribute('uv1'), uv=g.getAttribute('uv');
  const colours=new THREE.BufferAttribute(new Float32Array(3*p.count),3);
  const warm=z>0;
  const field=new THREE.Color(tint),braid=new THREE.Color(warm?0x8e6a44:0x586f62);
  const piping=new THREE.Color(warm?0xbe935e:0x957655);
  // Wrap the cloth over both 3.2 mm returns. At the edge the front
  // and lining share a cut mark, but must not share a tangent plane.
  for(let i=0;i<p.count;i+=3){
    const seamU=chart.getX(i)===chart.getX(i+1)&&chart.getX(i)===chart.getX(i+2);
    const seamV=chart.getY(i)===chart.getY(i+1)&&chart.getY(i)===chart.getY(i+2);
    for(let j=i;j<i+3;j++){
      const u=chart.getX(j),v=chart.getY(j);
      const loft=THREE.MathUtils.clamp(-Math.sign(z)*p.getZ(j)/(.026+.042*(1-v)),-1,1);
      const dye=v<.029?braid:v<.037||v>.059&&v<.063?piping:field;
      const shade=(.874+.236*loft)*
        (.61+.39*THREE.MathUtils.smoothstep(1-v,0,.036))*(seamU||seamV?.68:1);
      if(seamU)uv.setX(j,uv.getX(j)+p.getZ(j)*(u>.5?1:-1));
      if(seamV)uv.setY(j,uv.getY(j)+p.getZ(j)*(v>.5?1:-1));
      colours.setXYZ(j,dye.r*shade,dye.g*shade,dye.b*shade);
    }
  }
  return g.setAttribute('color',colours).translate(x,apronTop-apronLength/2,z);
}

/** Keep the six unique folds together and instance their repeated die
 * profiles. All three draws share the two stocks used by the traverses. */
export function fixedVillaCurtains(parent:THREE.Object3D,{linen,bronze}:ReturnType<typeof draperyStock>){
  function hardware(g:THREE.BufferGeometry,count:number){
    const pos=g.getAttribute('position');
    g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(pos.count*3).fill(1),3));
    return new THREE.InstancedMesh(g,bronze,count);
  }
  const pins=hardware(drop(),2*sideHangings.length);
  const rolled=millSection('x',1,bonnet);
  const uv=rolled.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.52,uv.getY(i)*2.5/.256);
  const hoods=hardware(rolled,sideHangings.length);
  const parts=sideHangings.map(dress);
  const joined=mergeGeometries(parts,false);
  parts.forEach(p=>p.dispose());
  if(!joined)throw Error('Mismatched curtain attributes');
  joined.userData.villaRigidBatch=true;
  const panels=new THREE.Mesh(joined,linen);
  panels.castShadow=true;
  for(const [i,{x,z,width}] of sideHangings.entries()){
    const half=.32*width;
    hoods.setMatrixAt(i,new THREE.Matrix4().makeScale(half*2+.057,1,1).setPosition(x,hookY,z));
    for(let j=0;j<2;j++)pins.setMatrixAt(2*i+j,new THREE.Matrix4().makeTranslation(x+(j-.5)*1.46*half,hookY,z));
  }
  for(const [label,m] of [['ceiling-pins',pins],['hoods',hoods],['overcurtains',panels]] as const){
    m.receiveShadow=true;
    m.name='linen/'+label;
    parent.add(m);
  }
  return {pins,hoods,panels};
}
