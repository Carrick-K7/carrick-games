import * as THREE from 'three';

export const VACUUM_DOCK={x:4.45,z:-7.619,baseZ:-7.36,padZ:-7.489,lugX:.094,padY:.035,stageZ:-8.40,
  wheelZ:-.024,wheelR:.031,casterZ:.119,casterR:.014,toeEnd:.676} as const;
const D=VACUUM_DOCK;
// The original platform in vacuumModel: horizontal distance in front of the
// wash head, and upper bearing face. The toe finishes its exposed 8 mm lip.
const rail=[[-.134,.025],[.059,.031],[.363,.029],[.556,.008],[D.toeEnd,.0005]] as const;
function surface(z:number){
  const q=D.baseZ-z;
  for(let i=1;i<rail.length;i++){
    const [a,y]=rail[i-1],[b,v]=rail[i];if(q>=a&&q<=b)return y+(q-a)*(v-y)/(b-a);
  }return 0;
}
/** Highest supporting tangent of a circular tyre against the piecewise ramp,
 * including the rounded tyre's contact with a change of slope or the very toe. */
function axle(z:number,r:number,treads=false){
  const q=D.baseZ-z;let top=r;
  for(let i=1;i<rail.length;i++){
    const [a,y]=rail[i-1],[b,v]=rail[i];if(q+r<a||q-r>b)continue;
    const m=(v-y)/(b-a),at=Math.max(a,Math.min(b,q+r*m/Math.hypot(1,m))),d=at-q;
    top=Math.max(top,y+(at-a)*m+Math.sqrt(Math.max(0,r*r-d*d)));
  }
  // Five actual rubber cross cleats run under each DRIVE tyre (x=±.110),
  // but not the central nose caster. The last is proud of the inclined tray.
  if(treads)for(let i=0;i<5;i++){
    const centre=.273+.052*i,d=Math.max(0,Math.abs(q-centre)-.0055);
    if(d<=r)top=Math.max(top,.029-.0031*i+Math.sqrt(r*r-d*d));
  }
  return top;
}
function bearings(z:number){
  let pitch=0;
  for(let i=0;i<5;i++){
    const c=Math.cos(pitch),s=Math.sin(pitch),rear=axle(z+D.wheelZ*c+D.wheelR*s,D.wheelR,true),front=axle(z+D.casterZ*c+D.casterR*s,D.casterR);
    pitch=Math.asin(((D.casterR-D.wheelR)*c-(front-rear))/(D.casterZ-D.wheelZ));
  }
  const c=Math.cos(pitch),s=Math.sin(pitch),y=axle(z+D.wheelZ*c+D.wheelR*s,D.wheelR,true)-D.wheelR*c+D.wheelZ*s;
  return {pitch,y};
}
const berth=bearings(D.z),dy=D.padY-berth.y,dz=D.padZ-D.z;
// The unguided robot is never sought to a charging waypoint. These are actual
// *local* pickup soles, cut so that the sprung pins mate at the chassis angle.
export const VACUUM_LUG={y:dy*Math.cos(berth.pitch)+dz*Math.sin(berth.pitch),z:-dy*Math.sin(berth.pitch)+dz*Math.cos(berth.pitch),cut:-berth.pitch} as const;
export function vacuumDockPose(z:number){
  const {pitch,y}=bearings(z),s=Math.sin(pitch),c=Math.cos(pitch);
  // The side hub floats vertically against a small spring. The rearward nylon
  // tips turn OFF in the tray, but cannot sink into the toe as the nose rises.
  let brushLift=0;
  for(const local of [-.156,-.09,-.024]){
    const h=.005*c-local*s+y,at=z+.005*s+local*c;
    brushLift=Math.max(brushLift,(surface(at)-h+.0006)/c);
  }
  const ly=VACUUM_LUG.y,lz=VACUUM_LUG.z,sz=z+ly*s+lz*c;
  // A pickup can depress slightly before its centre reaches the button. Its
  // brass face, not an abstract waypoint, stays on the pad while sliding home.
  const lugLift=Math.abs(sz-D.padZ)<.035?Math.max(0,(D.padY-(y+ly*c-lz*s)+.014*Math.abs(Math.sin(pitch+VACUUM_LUG.cut)))/c):0;
  return {pitch,y,brushLift,lugLift};
}
export const vacuumRampY=(z:number)=>bearings(z).y;
/** Bonded 120 mm elastomer nose before the original wash ramp. Open at its
 * joint, no overlapping cap, no coincident underside on the floorboards. */
export function vacuumDockToe(){
  const [a,b]=[rail[3],rail[4]],p:number[]=[],tri=(...v:number[][])=>{for(const t of v)p.push(...t);};
  const L=[-.204,a[1],-a[0]],R=[.204,a[1],-a[0]],l=[-.204,b[1],-b[0]],r=[.204,b[1],-b[0]];
  tri(L,R,r);tri(L,r,l);
  tri(l,[-.204,.0004,-a[0]],L);tri(r,R,[.204,.0004,-a[0]]);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();return g;
}
