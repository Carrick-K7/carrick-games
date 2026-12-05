import * as THREE from 'three';
import { BROOK_WALK_ROWS, brookWalkEdges } from './villaBrookWalkLayout.js';
import { RiparianMesh, addGrit, drift, earthFinish, mix, riparianSeed, type XZ } from './villaRiparianGround.js';
import { RIPARIAN_TRAIL_ACROSS as across, riparianTrailLift } from './villaRiparianTrail.js';
import { finishTexture, sample01 } from './villaWeatheredFinish.js';

const north = BROOK_WALK_ROWS[0][0], south = BROOK_WALK_ROWS[BROOK_WALK_ROWS.length-1]![0];
const putX = (s:number,z:number) => { const e=brookWalkEdges(z); return mix(e.left,e.right,(s+1)/2); };
// One extra transverse station lets the new grit bed return from the gravel's
// precise six-point end section to fine, shallow, shoe-spanning grit joints.
const bedZ = [north,north+.12,...BROOK_WALK_ROWS.slice(1).map(r=>r[0])];
const bedY = (s:number,z:number) => z===north ? riparianTrailLift(s,0)
  : z===south ? -.0035 : Math.abs(s)===1 ? -.022 : -.0095 + .0015*Math.sin(s*3.7+z);
const substrateRow = (z:number) => across.map(s=>({x:putX(s,z), y:bedY(s,z), z, s}));
const rows = bedZ.map(substrateRow);
function bedHeight(x:number,z:number) {
  let j=0; while(j+2<rows.length && z>bedZ[j+1]!)j++;
  const low=rows[j]!,high=rows[j+1]!,t=(z-bedZ[j]!)/(bedZ[j+1]!-bedZ[j]!);
  let i=0; while(i+2<across.length && x>mix(low[i+1]!.x,high[i+1]!.x,t))i++;
  const a=low[i]!,b=low[i+1]!,c=high[i]!,d=high[i+1]!,diagonal=mix(b.x,c.x,t);
  return x<=diagonal ? mix(a.y,c.y,t)+(x-mix(a.x,c.x,t))*(b.y-a.y)/(b.x-a.x)
    : mix(b.y,d.y,t)+(x-mix(b.x,d.x,t))*(d.y-c.y)/(d.x-c.x);
}
const stain = new THREE.Color('#756c58'), fines = new THREE.Color('#a2947b');
export function brookWalkingBed(gravelMap?:THREE.Texture) {
  const m=new RiparianMesh(),random=riparianSeed(89303),ink=new THREE.Color();
  // Shared gravel study is a diffuse pigment, not white light. Preserve the
  // intended colours with its mean removed; no second texture allocation.
  const neutral=gravelMap ? new THREE.Color('#a69a83') : new THREE.Color(1,1,1);
  const pigment=(x:number,z:number,s:number) => {
    ink.copy(fines).lerp(stain,.33*drift(x*1.4,z*1.1)+.48*Math.abs(s)**4);
    ink.r/=neutral.r; ink.g/=neutral.g; ink.b/=neutral.b; return ink;
  };
  const rings=rows.map(row=>row.map(p=>m.vertex(p.x,p.y,p.z,pigment(p.x,p.z,p.s))));
  for(let j=1;j<rings.length;j++)for(let i=1;i<across.length;i++){
    const a=rings[j-1]![i-1]!,b=rings[j-1]![i]!,c=rings[j]![i-1]!,d=rings[j]![i]!;
    m.tri(a,c,b);m.tri(c,d,b);
  }
  // Broken fines and chips are embedded at the REAL triangular height on the
  // narrow shoulders. No stones are sprinkled on the door or the timber.
  for(let k=0;k<86;k++) {
    const z=mix(north+.14,south-.06,random()),s=(k%2?1:-1)*(.944+.045*random()),x=putX(s,z);
    addGrit(m,x,z,bedHeight(x,z),.003+random()*.008,random()*6.28,pigment(x,z,s).multiplyScalar(1.03+random()*.21),random);
  }
  const mat=earthFinish('brook-walk/compacted-grit',.99);mat.map=gravelMap??null;mat.userData.villaPathReceiver=true;
  const mesh=new THREE.Mesh(m.geometry(true),mat);mesh.name='brook-walk/bedded-joints-and-shoulders';return mesh;
}

/** Rip only small irregular cells, not a tile texture. Distances and this
 * Voronoi cut are in metres. The two outside thresholds, in contrast, are
 * trimmed by the mason to the straight cross-cuts in the construction. */
function clip(polygon:XZ[],nx:number,nz:number,d:number) {
  const out:XZ[]=[];
  for(let i=0;i<polygon.length;i++) {
    const a=polygon[i]!,b=polygon[(i+1)%polygon.length]!,u=a.x*nx+a.z*nz-d,v=b.x*nx+b.z*nz-d;
    if(u<=0)out.push(a);
    if((u<=0)!==(v<=0)){const t=u/(u-v);out.push({x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)});}
  }
  return out;
}
function splitShoulders(poly:XZ[]) {
  const p:XZ[]=[];
  for(let i=0;i<poly.length;i++) {
    const a=poly[i]!,b=poly[(i+1)%poly.length]!;
    const cuts=bedZ.filter(z=>z>Math.min(a.z,b.z)+1e-5&&z<Math.max(a.z,b.z)-1e-5);
    p.push(a);if(b.z<a.z)cuts.reverse();for(const z of cuts)p.push({x:mix(a.x,b.x,(z-a.z)/(b.z-a.z)),z});
  }
  return p.map(v=>({x:putX(v.x/1.10,v.z),z:v.z}));
}
const stoneDyes=['#a49e90','#a49b8c','#a29f94','#928e84','#aeaa9f','#a19b91','#969589'].map(v=>new THREE.Color(v));
function rivenMineral() {
  // A shallow, periodic riven face. Two tilted bedding scales, scattered
  // mineral grains and sparse small pits; never grout or silhouettes. Albedo
  // + submillimetre bump reuse ONE mipmapped scene-owned texture. Its UV phase
  // and grain run turn with each piece, not the camera or the path bounds.
  const n=128,data=new Uint8Array(n*n*4),tau=2*Math.PI;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++) {
    const u=i/n*tau,v=j/n*tau,g=sample01(i,j),wave=Math.sin(2*u+3*v+.6*Math.sin(u-2*v));
    const ridge=Math.abs(Math.sin(4*u+7*v+1.6*wave+.9*Math.cos(u-v)));
    const fleck=g>.985?11:g<.025?-14:0;
    const tone=231 + 7*wave + 5*Math.cos(3*u-v) - 11*(1-ridge)**6 + 7*(g-.5) + fleck;
    const k=4*(j*n+i);data[k]=tone;data[k+1]=tone-.6*Math.cos(v);data[k+2]=tone-1.8*wave;data[k+3]=255;
  }
  return finishTexture('brook-walk/split-mineral-face',n,n,data);
}
export function brookRivenFlags() {
  const m=new RiparianMesh(),uv:number[]=[],random=riparianSeed(430581),sites:XZ[]=[];
  const courses=14;
  for(let j=0;j<courses;j++) {
    const count=2+(j%4===0||j%4===3?1:0),pitch=2.2/count;
    for(let k=0;k<count;k++)sites.push({x:-1.1+(k+.24+.51*random())*pitch,z:mix(north,south,(j+.18+.63*random())/courses)});
  }
  for(const [id,site] of sites.entries()) {
    const seam=.014+random()*.010,half=1.1-(.046+random()*.036);
    let poly=[{x:-half,z:north+.13},{x:half,z:north+.13},{x:half,z:south-.016},{x:-half,z:south-.016}];
    for(const q of sites){if(q===site)continue;const dx=q.x-site.x,dz=q.z-site.z;
      poly=clip(poly,dx,dz,(dx*(q.x+site.x)+dz*(q.z+site.z))*.5-seam*Math.hypot(dx,dz));}
    if(poly.length<3)continue;
    // Weather the corners individually. Angular quarry edges remain between
    // them. An occasionally larger missing corner exposes a pocket of grit.
    const chipped:XZ[]=[];
    for(const [k,p] of poly.entries()) {
      const a=poly[(k+poly.length-1)%poly.length]!,b=poly[(k+1)%poly.length]!;
      const reach=(.009+random()**2*.040)*(id%5===1&&k===1?2.2:1);
      for(const q of [a,b]){const t=Math.min(.19,reach*(.66+random()*.58)/Math.hypot(q.x-p.x,q.z-p.z));chipped.push({x:mix(p.x,q.x,t),z:mix(p.z,q.z,t)});}
    }
    // A riven flag is not always convex like a Voronoi diagram: occasional
    // chips spall IN from a long edge. Keep the adjoining stone intact and
    // let the fine gravel show through the missing wedge.
    const flaked:XZ[]=[];
    for(let k=0;k<chipped.length;k++){
      const a=chipped[k]!,b=chipped[(k+1)%chipped.length]!,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);flaked.push(a);
      if(len<.18 || random()>.30)continue;
      const t=.27+.42*random(),span=.025+random()*.04,bite=.009+.021*random();
      for(const [u,d] of [[t-span/len,0],[t,bite],[t+.58*span/len,0]])flaked.push({x:a.x+u*dx-dz*d/len,z:a.z+u*dz+dx*d/len});
    }
    const rim=splitShoulders(flaked),mid=rim.reduce((a,p)=>({x:a.x+p.x/rim.length,z:a.z+p.z/rim.length}),{x:0,z:0});
    const angle=(random()-.5)*1.06 + id%3*.40,co=Math.cos(angle),si=Math.sin(angle),du=random()*2,dv=random()*2;
    const dye=stoneDyes[Math.floor(random()*stoneDyes.length)]!, thickness=.058+random()*.042;
    const v=(x:number,y:number,z:number,tone:number)=>{uv.push((x*co-z*si)/.69+du,(x*si+z*co+y*.66)/.69+dv);return m.vertex(x,y,z,dye,tone);};
    const foot:number[]=[], lip:number[]=[], cap:number[]=[], inner:number[]=[];
    for(const p of rim){const d=Math.hypot(p.x-mid.x,p.z-mid.z),wear=Math.min(.15,(.014+.012*random())/d);
      const x=mix(p.x,mid.x,wear),z=mix(p.z,mid.z,wear),rough=.96+.055*random();
      foot.push(v(mix(p.x,mid.x,.033),-thickness,p.z+(mid.z-p.z)*.033,.63));
      lip.push(v(p.x,-.012-random()*.010,p.z,.76+.10*random()));
      cap.push(v(x,-.0035-.002*random(),z,rough*.97));
      inner.push(v(mix(x,mid.x,.27),-.0003-.0018*random(),mix(z,mid.z,.27),rough));
    }
    const crown=v(mid.x,0,mid.z,1.046),bottom=v(mid.x,-thickness,mid.z,.62);
    for(let k=0;k<rim.length;k++) {const h=(k+1)%rim.length;
      for(const [a,b] of [[foot,lip],[lip,cap],[cap,inner]]){m.tri(a[k]!,b[k]!,a[h]!);m.tri(a[h]!,b[k]!,b[h]!);}
      m.tri(inner[k]!,crown,inner[h]!);m.tri(foot[k]!,foot[h]!,bottom);
    }
  }
  const g=m.geometry();g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const mat=earthFinish('brook-walk/weathered-warm-grey-gritstone',.93);mat.map=mat.bumpMap=rivenMineral();mat.bumpScale=.0017;mat.userData.villaPathReceiver=true;
  const mesh=new THREE.Mesh(g,mat);mesh.name='brook-walk/riven-flags';return mesh;
}
