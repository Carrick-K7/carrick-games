import * as THREE from 'three';
import { TEA_DISPLAY as D } from './villaTeaDisplay.js';
import { TEA_TABLE as T } from './villaTeaRoom.js';
import { TEA_CADDY } from './villaTeaCaddy.js';
import { TEA_BEARINGS as B, type createTeaService } from './villaTeaService.js';
import { cupOffsets, potDish } from './villaGongfu.js';

type Plane = {
  left:number; top:number; cols:number; rows:number;
  x:number; y:number; z:number; width:number; depth:number;
};
const plane = (left:number,top:number,cols:number,rows:number,x:number,y:number,z:number,width:number,depth:number):Plane =>
  ({left,top,cols,rows,x,y,z,width,depth});

// Disjoint receiver charts. The 2–4 px neutral margins keep a filtered edge
// off its neighbour. The roof already has broad ambient loss below the seats:
// these marks are only for the small foot irons and legs against stone or wool.
export const FURNITURE_RECEIVERS = {
  west: plane(2,2,224,196,-7,7.2,4.3,5.4,4.8),
  round: plane(230,2,170,176,-6,7.2,-4.5,4,4),
  east: plane(404,2,106,196,14.4,7.2,4.3,2.4,4.2),
  tea: plane(2,202,214,142,T.x,T.top,T.z,2.02,1.38),
  living: plane(220,202,228,134,-7.6,.44,3.55,2.26,1.32),
  deck: plane(2,348,156,92,T.x+.205,T.trayTop,T.z,1.16,.70),
  lower: plane(162,348,330,51,D.x,.826,D.z,3.14,.50),
  left: plane(162,405,181,48,D.x+.607,1.656,D.z,1.84,.48),
  right: plane(162,459,181,48,D.x-.607,1.356,D.z,1.84,.48),
  stand: plane(352,405,124,72,D.x+.848,1.698,D.z-.018,.71,.35),
} as const;
const size = 512;

/** Round, rectangular and softly eased footprints in metres. The narrow core
 * follows the bearing face, the outer penumbra follows its height and overhang.
 * Accumulate the nearest loss, never multiply darkness between adjacent feet. */
export function furnitureContactMap() {
  const pixels = new Uint8Array(size * size).fill(255);
  const { west, round, east, tea, deck, living, lower, left, right, stand } = FURNITURE_RECEIVERS;
  function mark(p: Plane, x:number, z:number, halfX:number, halfZ:number, corner:number, spread:number, amount=.55) {
    const sx=p.cols/p.width,sz=p.rows/p.depth;
    const u=p.cols*.5+x*sx, v=p.rows*.5+z*sz;
    const rx=(halfX+spread)*sx, rz=(halfZ+spread)*sz;
    const x0=Math.max(0,Math.floor(u-rx)), x1=Math.min(p.cols,Math.ceil(u+rx));
    const z0=Math.max(0,Math.floor(v-rz)), z1=Math.min(p.rows,Math.ceil(v+rz));
    for(let j=z0;j<z1;j++) for(let i=x0;i<x1;i++){
      const dx=Math.max(0,Math.abs(i+.5-u)/sx-halfX+corner), dz=Math.max(0,Math.abs(j+.5-v)/sz-halfZ+corner);
      const t=THREE.MathUtils.clamp((Math.sqrt(dx*dx+dz*dz)-corner)/spread,0,1);
      const index=(p.top+j)*size+p.left+i;
      pixels[index]=Math.min(pixels[index],Math.round(255*(1-amount*(1-t)**2)));
    }
  }
  function foot(p:Plane,x:number,z:number,r:number,spread:number,amount=.55){
    mark(p,x,z,r,r,r,spread,amount);
  }

  // Coffee-table bindings really lie across the long axis (height of book
  // becomes width). The lower cover alone bears on the walnut.
  mark(living,-.45,.06,.27,.195,.006,.089);
  foot(living,.60,.13,.067,.103); // outer foot of the saucer, 48% of radius
  foot(living,.05,-.25,.048,.092); // unglazed foot, not the widest course of the vase
  mark(tea,.205,0,.552,.332,.019,.067);
  mark(tea,-.649,.370,.139,.103,.018,.043,.41);
  foot(tea,B.kettleRest[0],B.kettleRest[2],.129,.090);
  foot(tea,TEA_CADDY.x,TEA_CADDY.z,.070,.057);
  for (const [rest,r] of [[B.cupRest,.079],[B.bowlRest,.125],[B.lidRest,.092]] as const)
    foot(deck,rest[0]-.205,rest[2],.48*r,.78*r);

  // Tea display faces north (yaw π). The pot's stand and the pot itself
  // affect two different planes, with a clear air gap at the open pitcher.
  mark(left,.848-.607,-.018,.344,.163,.028,.054);
  foot(left,.293-.607,.017,.086,.085);
  foot(stand,0,-.014,.070,.097);
  foot(right,.607-.463,.028,.075,.073);
  for(const x of [.777,1.001,1.242])foot(right,.607-x,x===1.001?.011:-.032,.051,.055);
  foot(lower,1.125,-.010,.090,.079);
  mark(lower,-.449,.010,.108,.066,.055,.079);
  mark(lower,-.988,-.011,.088,.036,.026,.071);

  function trestle(p:Plane,w:number,d:number,z:number){
    for(const i of [-1,1]) for(const j of [-1,1])
      mark(p,i*w*.34,z+j*(d*.414-.0475),.0475,.0475,.006,.115,.48);
  }
  function chair(p:Plane,x:number,z:number,sideways=false){
    for(const i of [-1,1])for(const j of [-1,1])
      foot(p,x+i*(sideways?.238:.246),z+j*(sideways?.246:.238),.026,.091,.61);
  }
  trestle(west,1.85,1.05,-.90);
  trestle(east,1.50,.95,0);
  for (const i of [-1,1]) {
    chair(round,i*1.30,0,true); chair(round,0,i*1.30);
    chair(east,0,i*1.45);
    for (const z of [-.529,.511]) mark(west,i*(4.15*.5-.092),1.20+z,.036,.041,.008,.11,.52);
    foot(west,-(4.15-.50)*.375+i*.29,-.35,.04,.093);
  }
  foot(round,0,0,.445,.16,.52);
  const map=new THREE.DataTexture(pixels,size,size,THREE.RedFormat);
  map.name='furniture/bearing-faces';
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=false;
  map.needsUpdate=true;
  return map;
}

type Rig = ReturnType<typeof createTeaService>['contact'];
type Material = THREE.MeshStandardMaterial;
type Role = 'oak'|'walnut'|'roof'|'rack'|'cup'|'kettle';
interface Receivers {
  materials:Map<THREE.Material,Role>;
  tea:Rig;
  field?:THREE.DataTexture;
}
const registered = new WeakMap<THREE.Scene, Receivers>();

/** Registration does not patch materials during geometry construction. This
 * keeps the unmodified position shaders eligible for static range analysis. */
export function registerFurnitureReceivers(scene:THREE.Scene,tea:Rig,
    {oak,walnut,rug,tile,black}:Record<'oak'|'walnut'|'rug'|'tile'|'black',Material>,
    tables?:Record<'oak'|'walnut',Material>) {
  const materials: Receivers['materials']=new Map([
    [oak,'oak'],[walnut,'walnut'],[rug,'roof'],[tile,'cup'],[black,'kettle'],
  ]);
  if(tables){
    materials.set(tables.oak,'oak');
    materials.set(tables.walnut,'walnut');
  }
  registered.set(scene,{materials,tea});
}

const num=(x:number)=>x.toFixed(6);
const coords=(x:number,z:number)=>`vec2(${num(x)},${num(z)})`;
function projection(p:Plane, tolerance=.005) {
  return `if(abs(q.y-${num(p.y)})<${num(tolerance)}) {
    vec2 t=(q.xz-${coords(p.x,p.z)})*${coords(1/p.width,1/p.depth)}+vec2(.5);
    if(all(greaterThanEqual(t,vec2(0.)))&&all(lessThanEqual(t,vec2(1.))))
      access=texture2D(aoMap, ${coords(p.left/size,p.top/size)}+t*${coords(p.cols/size,p.rows/size)}).r;
  }`;
}

function footprint(role:Role) {
  const p=FURNITURE_RECEIVERS;
  const at=(rest:readonly number[])=>`(q.xz-${coords(T.x+rest[0],T.z+rest[2])})`;
  switch(role) {
    case 'oak': return projection(p.deck);
    case 'walnut':return projection(p.living)+projection(p.tea)+`
      if(abs(q.y-${num(T.top)})<.005) {
        vec2 scoop=${at(B.chaheRest)}*vec2(1.,2.65);
        access*=1.-villaScoop*.48*(1.-smoothstep(.057,.128,length(scoop)));
      }`;
    case 'rack': return [p.lower,p.left,p.right,p.stand].map(p=>projection(p)).join('\n');
    case 'roof': return [p.round,p.east,p.west].map(p=>projection(p,.043)).join('\n');
    case 'kettle':return `
      if(abs(q.y-${num(B.kettleRest[1])})<.010)
        access=1.-villaTeaFeet.w*.56*(1.-smoothstep(.068,.144,length(${at(B.kettleRest)}*vec2(1.,1.18))));`;
    case 'cup':return `
      if(abs(q.y-${num(T.trayTop+.022)})<.022) {
        float cup=1.-smoothstep(${num(.024*B.CUP)},.059,length(${at(B.cupRest)}));
        float bowl=1.-smoothstep(${num(.024*B.BOWL)},.097,length(${at(B.bowlRest)}));
        float cover=1.-smoothstep(.074,.104,length(${at(B.lidRest)}));
        access=1.-dot(vec3(cup,bowl,cover),villaTeaFeet.xyz*vec3(.57,.56,.35));
        if(villaGuests.w>.5) {
          vec2 dish=${at(B.cupRest)};
          vec3 distances=vec3(${cupOffsets.map(([x,z])=>'length(dish-vec2('+num(x)+','+num(z)+'))').join(',')});
          float feet=dot(1.-smoothstep(vec3(.010),vec3(.029),distances),villaGuests.xyz);
          float clay=1.-smoothstep(.018,.046,length(${at(B.bowlRest)}));
          float knob=1.-smoothstep(.016,.030,length(${at(B.lidRest)}));
          float spare=1.-smoothstep(.020,.052,length(q.xz-${coords(T.x+potDish.x,T.z+potDish.z)}));
          access=1.-.65*feet-.65*clay*villaTeaFeet.y-.53*knob*villaTeaFeet.z-.64*spare;
        }
      }
      if(abs(q.y-.451)<.006)
        access=1.-.52*(1.-smoothstep(.037,.085,length(q.xz-vec2(-7.,3.68))));`;
  }
}

/** Restrict losses to the actual upward faces, after sun and room transfer.
 * No transparent geometry, extra shadow draw, frame-by-frame texture update,
 * or dark decal visible from below the table. Static and moving parts share
 * neither a baked shadow nor a source of occupancy. */
export function bindFurnitureContact(scene:THREE.Scene,m:Material) {
  const input=registered.get(scene);if(!input)return;
  const role=input.materials.get(m) ?? (m.name==='exterior/bedded-stone'?'roof':m.name==='tea-room/gallery-wood'?'rack':null);
  if(!role)return;
  const key=m.customProgramCacheKey(),prev=m.onBeforeCompile.bind(m);
  if(role!=='cup'&&role!=='kettle')m.aoMap=input.field??=furnitureContactMap();
  const apply=footprint(role);
  m.onBeforeCompile=(s,renderer)=>{
    prev(s,renderer);
    s.uniforms.villaTeaFeet={value:input.tea.vessels};
    s.uniforms.villaGuests={value:input.tea.guests};
    s.uniforms.villaScoop=input.tea.scoop;
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec4 vBearing;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vBearing=vec4(position,normal.y);');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec4 vBearing;
      uniform vec4 villaTeaFeet;
      uniform vec4 villaGuests;
      uniform float villaScoop;`)
      .replace('#include <aomap_fragment>',`
      if(vBearing.w>.12) {
        vec3 q=vBearing.xyz;
        float access=1.;
        ${apply}
        access=mix(1.,access,smoothstep(.12,.78,vBearing.w));
        reflectedLight.indirectDiffuse*=access;
        reflectedLight.indirectSpecular*=mix(1.,access,.74);
        reflectedLight.directDiffuse*=mix(1.,access,.46);
      }`);
  };
  m.customProgramCacheKey=()=>key+'|furniture-bearing-'+role;
  m.needsUpdate=true;
}
