import * as THREE from 'three';
import { indexVillaRigidSurfaces } from './villaIndexedSurface.js';
import type { VillaPetKind } from './villaPets.js';

type Change = (x:number,y:number,z:number,i:number,uv:THREE.BufferAttribute|THREE.InterleavedBufferAttribute) => readonly [dx:number,dy:number,dz:number,angleX?:number];
/** Keep the existing head/leg/foot batches. One vertex target built ONCE, not an extra eye mesh, material,
 * shader branch or CPU rewrite during sleep. Weld the rigid source first, before assigning private morphs. */
function addPose(group:THREE.Group,name:string,change:Change):number[] {
  const mesh=group.children[0] as THREE.Mesh; const g=mesh.geometry;
  if(!g.morphAttributes.position)indexVillaRigidSurfaces(group);
  const p=g.getAttribute('position'), n=g.getAttribute('normal'), uv=g.getAttribute('uv');
  const d=new Float32Array(p.count*3), dn=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++) {
    const [dx,dy,dz,ax=0]=change(p.getX(i),p.getY(i),p.getZ(i),i,uv), k=i*3;
    d[k]=dx; d[k+1]=dy; d[k+2]=dz;
    if(ax) { const c=Math.cos(ax)-1,s=Math.sin(ax); dn[k+1]=c*n.getY(i)-s*n.getZ(i); dn[k+2]=s*n.getY(i)+c*n.getZ(i); }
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
  const bird=kind==='parrot',rabbit=kind==='rabbit',cz=bird?.060:kind==='dog'?.054:.047,cy=bird?.022:kind==='dog'?.024:.023;
  return addPose(group,'closed-lids', (x,y,z,i,uv)=>{
    const u=uv.getX(i), v=uv.getY(i);
    // The authored coat atlas gives cornea, iris and lid different finish swatches. Restrict them
    // to the TWO real orbits (the nose uses a wet swatch too). Lower the dome beneath the closed seam.
    if(v===120/128 && Math.abs(z-cz)<(bird?.015:.024) && Math.abs(y-cy)<(bird?.013:.021) && Math.abs(x)>.035) {
      const dy=-.0015+cy-.12*(z-cz)-y;
      return [-Math.sign(x)*(u>.65?.0076:.00035),dy*(u>.65?.996:.92),0];
    }
    if(rabbit && y>.096 && z<.025) {
      // Fold the long pinnae back onto the mantle; the root remains in the skull.
      const a=-1.08*THREE.MathUtils.smoothstep(y,.096,.162), yy=y-.093, zz=z+.032;
      return [0, yy*(Math.cos(a)-1)-zz*Math.sin(a), yy*Math.sin(a)+zz*(Math.cos(a)-1),a];
    }
    return zero;
  });
}
export const petSleepLower=(k:VillaPetKind)=>k==='dog'?.097:k==='cat'?.093:k==='rabbit'?.009:0;
export function petFoldedLimbs(group:THREE.Group,kind:VillaPetKind,pair:number) {
  return addPose(group,'folded-on-bedding',(x,y,_z)=>{
    const w=1-THREE.MathUtils.smoothstep(y,.042,.24), fore=(pair===0?x:-x)>0, cat=kind==='cat', rabbit=kind==='rabbit';
    // Keep the paws planted as the trunk settles, toes a little ahead of the elbow or under the flank.
    return [Math.sign(x)*w*(cat?-.017:rabbit?.007:.012),w*petSleepLower(kind),w*(fore?(cat?-.039:.052):(cat?.040:.067))];
  });
}
export function petPerchingToes(group:THREE.Group) {
  return addPose(group,'grip-the-branch',(_x,y,z)=>{
    const w=1-THREE.MathUtils.smoothstep(y,-.096,-.081); if(!w)return zero;
    const a=Math.min(1,Math.abs(z)/(z>=0?.058:.041))*2.04;
    return [0,w*(-.126+.027*Math.cos(a)-y),w*(Math.sign(z)*.027*Math.sin(a)-z)];
  });
}
