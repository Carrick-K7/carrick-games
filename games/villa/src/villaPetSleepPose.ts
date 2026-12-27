import * as THREE from 'three';
import { indexVillaRigidSurfaces } from './villaIndexedSurface.js';
import type { VillaPetKind } from './villaPets.js';

type Change = (x:number,y:number,z:number,i:number,uv:THREE.BufferAttribute|THREE.InterleavedBufferAttribute) => readonly [dx:number,dy:number,dz:number,angleX?:number,angleZ?:number];
/** Keep the existing head/leg/foot batches. One vertex target built ONCE, not an extra eye mesh, material,
 * shader branch or CPU rewrite during sleep. Weld the rigid source first, before assigning private morphs. */
function addPose(group:THREE.Group,name:string,change:Change):number[] {
  const mesh=group.children[0] as THREE.Mesh; const g=mesh.geometry;
  if(!g.morphAttributes.position)indexVillaRigidSurfaces(group);
  const p=g.getAttribute('position'), n=g.getAttribute('normal'), uv=g.getAttribute('uv');
  const d=new Float32Array(p.count*3), dn=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++) {
    const [dx,dy,dz,ax=0,az=0]=change(p.getX(i),p.getY(i),p.getZ(i),i,uv), k=i*3;
    d[k]=dx; d[k+1]=dy; d[k+2]=dz;
    if(ax||az) {
      const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i), yy=Math.cos(ax)*ny-Math.sin(ax)*nz;
      dn[k]=Math.cos(az)*nx-Math.sin(az)*yy-nx; dn[k+1]=Math.sin(az)*nx+Math.cos(az)*yy-ny;
      dn[k+2]=Math.sin(ax)*ny+Math.cos(ax)*nz-nz;
    }
  }
  const pos=new THREE.BufferAttribute(d,3), norm=new THREE.BufferAttribute(dn,3); pos.name=norm.name=name;
  // A pose with folded ears moves the TIP backwards, not every vertex of the skull. Absolute
  // endpoints give Three an honest union-of-poses culling box; adding global delta extrema to the
  // unrelated nose/paw extrema would artificially enlarge the rig. Gait weights stay identical.
  function absolute(attr:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,base:typeof p) {
    for(let i=0;i<attr.count;i++) attr.setXYZ(i,base.getX(i)+attr.getX(i),base.getY(i)+attr.getY(i),base.getZ(i)+attr.getZ(i));
  }
  if(g.morphTargetsRelative) { g.morphAttributes.position?.forEach(a=>absolute(a,p)); g.morphAttributes.normal?.forEach(a=>absolute(a,n)); }
  absolute(pos,p); absolute(norm,n); g.morphTargetsRelative=false;
  (g.morphAttributes.position??=[]).push(pos); (g.morphAttributes.normal??=[]).push(norm); mesh.updateMorphTargets(); return mesh.morphTargetInfluences!;
}
const zero=[0,0,0] as const;
export function petSleepingHead(group:THREE.Group,kind:VillaPetKind) {
  const bird=kind==='parrot',rabbit=kind==='rabbit',cz=bird?.060:kind==='dog'?.054:.047,cy=bird?.024:kind==='dog'?.024:.023;
  return addPose(group,'closed-lids', (x,y,z,i,uv)=>{
    const u=uv.getX(i), v=uv.getY(i);
    // The authored coat atlas gives cornea, iris and lid different finish swatches. Restrict them
    // to the TWO real orbits (the nose uses a wet swatch too). Lower the dome beneath the closed seam.
    if((kind==='dog'||kind==='cat') && v===120/128 && Math.abs(x)>.032 && Math.abs(x)<.079 && z>.038 && y>.001 && y<.050) {
      const lateral=Math.abs(x)-(kind==='cat'?.052:.055);
      const seam=(kind==='cat'?.023:.025)+.16*lateral+4*lateral*lateral;
      return [0,(seam-y)*(u>.65?.997:.91),u>.65?-.009:-.0003];
    }
    if((bird||rabbit) && v===120/128 && Math.abs(z-cz)<(bird?.015:.024) && Math.abs(y-cy)<(bird?.013:.021) && Math.abs(x)>.035) {
      const dy=-.0015+cy-.12*(z-cz)-y;
      return [-Math.sign(x)*(u>.65?.0076:.00035),dy*(u>.65?.996:.92),bird&&u>.65?-.004:0];
    }
    if(rabbit && y>.096 && z<.025) {
      // Fold the long pinnae back onto the mantle; the root remains in the skull.
      const a=-1.08*THREE.MathUtils.smoothstep(y,.096,.162), yy=y-.093, zz=z+.032;
      return [0, yy*(Math.cos(a)-1)-zz*Math.sin(a), yy*Math.sin(a)+zz*(Math.cos(a)-1),a];
    }
    return zero;
  });
}
export const petSleepLower=(kind:VillaPetKind)=>kind==='dog' ? .154 : kind==='cat' ? .146 : kind==='rabbit' ? .072 : 0;
// Under load the fur rolls out sideways before reaching the cushion. A smooth bearing surface,
// not a hard clip plane through the body (nor a lifted belly hanging from four short legs).
const bedContact=(y:number)=>.0018+.007*Math.log1p(Math.exp((y-.0018)/.007));
export function petSettledTorso(group:THREE.Group,kind:VillaPetKind) {
  const cat=kind==='cat',dog=kind==='dog', lower=petSleepLower(kind), roll=dog ? -.17 : cat ? .115 : -.065;
  const c=Math.cos(roll),sn=Math.sin(roll), centre=dog ? .246 : cat ? .232 : .177;
  return addPose(group,'weight-on-bedding',(x,y,z)=>{
    // A mild rib roll for the dog; the cat draws its shoulder inward in a loaf. Settle the
    // tucked-up waist as well as the brisket; a single lowest breast vertex isn't belly support.
    const sag=(dog ? .025 : cat ? .014 : .017)*Math.exp(-(((z-(cat?-.037:dog?-.068:.081))/.099)**2));
    const freeY=centre+x*sn+(y-centre)*c-lower-sag, supported=bedContact(freeY);
    const press=supported-freeY, breadth=Math.min(1,Math.abs(x)/.075);
    const shoulder=cat ? .020*THREE.MathUtils.smoothstep(z,-.065,.165) : 0;
    const side=x*c-(y-centre)*sn+Math.sign(x)*breadth*(press*.46+.007*(1-THREE.MathUtils.smoothstep(supported,.025,.125)));
    return [side+shoulder-x,supported+lower-y,0,0,roll];
  });
}

type Mammal='dog'|'cat'|'rabbit';
type Rail=readonly (readonly [side:number,height:number,forward:number])[];
// From wrist/hock up to shoulder/hip. Coordinates are in the supported animal's frame, not
// pre-scaled cylinders. Notice the puppy's elbow returns BEHIND the wrist; the folded forearm
// then travels along the bed. The cat's shorter wrist leaves its tips just under the breast.
const arm:Record<Mammal,Rail>={
  dog:[[.080,.026,.237],[.089,.034,.204],[.102,.037,.146],[.118,.040,.040],[.107,.055,.048],[.078,.084,.084],[.043,.141,.066]],
  cat:[[.051,.024,.118],[.064,.029,.102],[.075,.033,.066],[.090,.040,.030],[.084,.053,.044],[.061,.085,.084],[.037,.141,.067]],
  rabbit:[[.049,.024,.109],[.055,.028,.091],[.067,.033,.053],[.074,.039,.041],[.066,.069,.066],[.050,.120,.086],[.026,.216,.066]],
};
const haunch:Record<Mammal,Rail>={
  dog:[[.132,.025,-.137],[.143,.033,-.179],[.138,.039,-.138],[.127,.055,-.055],[.105,.075,-.094],[.083,.094,-.130],[.037,.139,-.152]],
  cat:[[.078,.022,-.105],[.096,.031,-.148],[.099,.035,-.123],[.102,.047,-.061],[.091,.067,-.097],[.067,.095,-.133],[.034,.147,-.149]],
  rabbit:[[.097,.027,-.107],[.118,.034,-.164],[.132,.049,-.123],[.141,.077,-.056],[.122,.109,-.086],[.084,.149,-.119],[.040,.218,-.147]],
};
const levels=[.030,.060,.090,.144,.181,.219,.288];
const foreSide=[1,1,1,.96,.88,.75,.42], hindSide=[1,1,1.03,1.06,1.02,.85,.46];
const foreZ=[.022,.010,-.008,-.013,-.002,-.015,-.038], hindZ=[-.021,-.039,-.011,.038,.030,.005,-.018];
export function petFoldedLimbs(group:THREE.Group,kind:Mammal,pair:number) {
  const cat=kind==='cat',rabbit=kind==='rabbit',dog=kind==='dog', lower=petSleepLower(kind);
  return addPose(group,'folded-on-bedding',(x,y,z)=>{
    const side=Math.sign(x),fore=(pair===0?side:-side)>0,rail=(fore?arm:haunch)[kind];
    const sx=cat ? .074 : rabbit&&fore ? .063 : .087, sz=fore ? .102 : -.126;
    let j=0;while(j<levels.length-2&&y>levels[j+1])j++;
    const t=(y-levels[j])/(levels[j+1]-levels[j]), mix=(a:number,b:number)=>a+(b-a)*t;
    const sideRail=fore?foreSide:hindSide,zRail=fore?foreZ:hindZ;
    const dx=x-side*sx*mix(sideRail[j],sideRail[j+1]);
    let axis=sz+mix(zRail[j],zRail[j+1]);
    if(rabbit)axis+=(fore ? -.016 : -.010)*(1-THREE.MathUtils.smoothstep(y,.059,.103));
    const dz=z-axis,a=rail[j],b=rail[j+1];
    const angle=Math.atan2(b[2]-a[2],b[1]-a[1]);
    // Carry the round section onto the bent bone, rather than flattening the elbow's skin into
    // a ribbon whenever it points forward. Preserve the old shoulder attachment and full feet.
    const stagger=dog&&fore ? (side<0 ? .011 : -.012) : 0;
    const rx=side*mix(a[0],b[0])+dx;
    const ry=bedContact(mix(a[1],b[1])-dz*Math.sin(angle));
    const rz=mix(a[2],b[2])+dz*Math.cos(angle)+stagger*(1-THREE.MathUtils.smoothstep(y,.06,.17));
    const pad=1-THREE.MathUtils.smoothstep(y,.036,.060);
    const oldFoot=sz+(fore ? (rabbit ? .006 : .022) : (rabbit ? -.012 : -.021))+(rabbit&&!fore ? .013 : .012);
    const yaw=side*(fore ? (dog ? -.07 : -.22) : .12),along=z-oldFoot,across=x-side*sx;
    const px=side*rail[0][0]+across*Math.cos(yaw)+along*Math.sin(yaw);
    const py=.0004+.90*y,pz=rail[0][2]+.012+stagger+along*Math.cos(yaw)-across*Math.sin(yaw);
    return [rx+(px-rx)*pad-x, lower+ry+(py-ry)*pad-y,rz+(pz-rz)*pad-z,angle*(1-pad)];
  });
}
export function petPerchingToes(group:THREE.Group) {
  return addPose(group,'grip-the-branch',(_x,y,z)=>{
    const w=1-THREE.MathUtils.smoothstep(y,-.096,-.081); if(!w)return zero;
    const a=Math.min(1,Math.abs(z)/(z>=0?.058:.041))*2.04;
    return [0,w*(-.126+.027*Math.cos(a)-y),w*(Math.sign(z)*.027*Math.sin(a)-z)];
  });
}
