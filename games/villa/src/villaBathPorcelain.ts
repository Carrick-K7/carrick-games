import * as THREE from 'three';
import { BATH_FIRES, type BathFire } from './villaBathFires.js';
import { PEARL_RINGS, JADE_RINGS } from './villaBasinCuts.js';
import { FittingSkin, vessel, type Section } from './villaFittingGeometry.js';
import { VillaCloseStock } from './villaCloseStock.js';
import type { PutSurface } from './villaFurnitureForms.js';

const drawing = (side:BathFire) => side==='east' ? JADE_RINGS : PEARL_RINGS;

// The two actual bearing lands, the tip of the roll and the two drain
// tangencies survive both tessellations. Keep the joint below the bowl.
// Project each omitted point back to the chord on both dies. These
// retained rows bound the meridian to 4.5 mm at every angular station.
const preserved = new Set([0,4,11,16,17,18,20,23,29,36,43,49,58,67,73,81,88,105,109,111]);

/** Lay out the circumference in millimetres at the rim. Close on an
 * integral repeat; the reverse of the waste is the only longitudinal cut.
 * The meridian uses the actual arc length at this angle, including the
 * re-entrant foot. Smoothing derives from the die, never face averages. */
export function firedBasin(side:BathFire, fine:boolean, register=0) {
  const rings=drawing(side), colour=BATH_FIRES[side];
  const rows=rings.filter((_,i)=>fine || preserved.has(i));
  // The ceramic foot and the waste need fewer meridians than the 320 mm lip.
  // Stitch neighbouring resolutions at their common angular stations.
  const n=fine?192:32, stride=n+1;
  const pitch=rows.map(([rx])=>!fine&&rx<150?2:1);
  pitch.push(pitch[0]);
  let count=0;
  const starts=pitch.map(step=>{
    const start=count;
    count+=n/step+1;
    return start;
  });
  const point=new Float32Array(count*3), normals=new Float32Array(count*3);
  const uv=new Float32Array(count*2), dye=new Float32Array(count*3);
  const index=new Uint16Array((starts[rows.length]-rows.length)*6);
  const angles=Array.from({length:stride},(_,i)=>{
    const a=2*Math.PI*(i%n)/n;
    return [Math.cos(a),Math.sin(a)] as const;
  });
  const [,height]=rings[58];
  const rim=new Float64Array(stride);
  for(let i=1;i<stride;i++)rim[i]=rim[i-1]+Math.hypot(
    (angles[i][0]-angles[i-1][0])*rings[58][0],
    (angles[i][1]-angles[i-1][1])*rings[58][2]);
  let q=0;
  for(let u=0;u<stride;u++) {
    const [c,s]=angles[u];
    let travelled=0;
    for(let j=0;j<=rows.length;j++){
      const [a,y,b,da,dy,db]=rows[j%rows.length];
      const x=c*a,z=s*b;
      if(j){
        const prev=rows[j-1];
        travelled+=Math.hypot(x-c*prev[0], y-prev[1], z-s*prev[2]);
      }
      if(u%pitch[j])continue;
      const k=starts[j]+u/pitch[j];
      point.set([x*.001,y*.001,z*.001],3*k);
      const nx=c*b*dy, ny=-b*da*c*c-a*db*s*s, nz=s*a*dy;
      const length=Math.hypot(nx,ny,nz);
      normals.set([nx/length,ny/length,nz/length],3*k);
      uv.set([2*rim[u]/rim[n]+register,travelled/768+.23*register],2*k);
      // Reduced flux at the crown catches a fine pale thread. Glaze gathers
      // on its two flanks and near the discharge; clay is dry on the foot.
      const d=height-y;
      const band=Math.exp(-((d-7)**2)/33);
      const wash=.54*band+.23*Math.exp(-((a-42)**2)/570);
      const thread=.095*Math.exp(-d*d/2.6);
      const foot=1-.32*Math.exp(-y*y/9);
      for(let l=0;l<3;l++)dye[3*k+l]=(colour.body[l]*(1+thread-wash)+colour.pool[l]*wash)*foot;
    }
  }
  for(let j=0;j<rows.length;j++){
    let u=starts[j],v=starts[j+1];
    for(let i=1;i<=n;i++){
      if(i%pitch[j]===0){index[q++]=u;index[q++]=v;index[q++]=++u;}
      if(i%pitch[j+1]===0){index[q++]=v;index[q++]=++v;index[q++]=u;}
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(point,3));
  g.setAttribute('normal',new THREE.BufferAttribute(normals,3));
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.BufferAttribute(dye,3));
  g.setIndex(new THREE.BufferAttribute(index,1));
  return g;
}

/** Rolled waste ferrule. The underside of the flange sits in the matching
 * cut in the fired profile. Its tail continues through the full counter. */
export function ferrule(side:BathFire, fine:boolean) {
  const rings=drawing(side), [radius,h]=rings[105], r=rings[0][0], inside=r-6;
  const points:number[][]=[
    [r-1.1,-103],[r-1.1,h-7],[r-.2,h-6],
    ...rings.slice(105,111).reverse().map(([x,y])=>[x-.035,y+.04]),
    [radius+.6,h+.19],[radius+.95,h+.47],[radius+1,h+.91],
    [radius+.67,h+1.38],[radius-.27,h+1.71],[radius-4,h+1.97],
    [inside+3,h+2.05],[inside+1.55,h+1.81],[inside+.69,h+1.18],
    [inside+.17,h+.49],[inside,h-.54],[inside,-102.4],
    [inside+.29,-102.86],[inside+.69,-103],[r-1.1,-103],
  ];
  const outline=fine?points:[0,2,4,8,12,15,19,20,22,23].map(i=>points[i]);
  return vessel(outline.map(([x,y]):Section=>[x*.001,y*.001]),fine?96:16);
}

/** Sweep the waste to the inside of the cabinet back. The return turns
 * towards local −Z even under the rotated east vanity. The analytic frame
 * stays perpendicular at both ends of a bend, independent of chord length. */
export function basinTrap(side:BathFire, fine:boolean) {
  const bore=(drawing(side)[0][0]-6)*.001, wall=.0033;
  const bend=.048, drop=.235, rise=.195, count=fine?24:8, steps=fine?8:2;
  const skin=new FittingSkin();
  let previous:{outer:number[],inner:number[]}|undefined;
  function station(y:number,z:number,angle:number,flare=0){
    const s=Math.sin(angle),c=Math.cos(angle);
    const ring=(r:number)=>Array.from({length:count},(_,j)=>{
      const a=2*Math.PI*j/count, v=r*Math.sin(a);
      return skin.point(r*Math.cos(a),y+s*v,z-c*v);
    });
    const outer=ring(bore+wall+flare),inner=ring(bore+flare);
    if(previous){
      skin.join(previous.outer,outer);
      skin.join(inner,previous.inner);
    }else skin.join(inner,outer);
    return previous={outer,inner};
  }
  station(-.103,0,0,.001);
  if(fine)station(-.105,0,0);
  const step=Math.PI/(2*steps);
  for(let k=0;k<=2*steps;k++){
    const a=k*step;
    station(-drop-bend*Math.sin(a),bend*(Math.cos(a)-1),a);
  }
  for(let k=0;k<=steps;k++){
    const a=k*step;
    station(-rise+bend*Math.sin(a),bend*(Math.cos(a)-3),Math.PI-a);
  }
  const back=side==='suite'?.335-.019+.008:.40-.0125+.031;
  const end=station(bend-rise,-back,Math.PI/2);
  skin.join(end.outer,end.inner);
  return skin.geometry();
}

export function basinDetail(centres:readonly THREE.Vector3[],surrounds:THREE.Box3[]=[]){
  return new VillaCloseStock(centres.map(p=>new THREE.Box3().setFromCenterAndSize(
    p.clone().add(new THREE.Vector3(0,-.065,-.085)),new THREE.Vector3(.65,.51,.69))).concat(surrounds),.008);
}

export function bedBasin(put:PutSurface, side:BathFire, glaze:THREE.Material, metal:THREE.Material,
  x:number, y:number, z:number, detail?:VillaCloseStock){
  const shape=(fine:boolean)=>{
    put(firedBasin(side,fine,x>0?.371:side==='east'?.593:0),glaze,x,y,z);
    put(ferrule(side,fine),metal,x,y,z);
    put(basinTrap(side,fine),metal,x,y,z);
  };
  if(detail)detail.model(()=>shape(false),()=>shape(true));else shape(false);
  // Cross stops the strainer without blocking the open quarters. End
  // tenons penetrate the 4.9 mm tube by half a millimetre.
  const bore=side==='east'?.022:.018;
  put(new THREE.CylinderGeometry(.0018,.0018,2*bore+.001,8),metal,x,y+bore-.009,z,0,0,Math.PI/2);
  for(const sign of [-1,1])
    put(new THREE.CylinderGeometry(.0018,.0018,bore-.0007,8),metal,x,y+bore-.009,z+sign*(bore/2+.00085),Math.PI/2);
}
