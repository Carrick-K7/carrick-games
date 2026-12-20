import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addVillaRegionalGround, addVillaRollingDowns } from '../src/villaRollingDowns.js';
import { VILLA_AIRFIELD } from '../src/villaAirfieldLayout.js';
import { villaFlightGroundHeight } from '../src/villaDownlandRelief.js';
import { VILLA_AIRPORT_APPROACH_STATIONS, VILLA_AIRPORT_DROPOFF, villaApproachOffset } from '../src/villaAirportApproachLayout.js';
import { VILLA_ESTATE_BOUNDS } from '../src/villaEstateLayout.js';

type Surface = THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
type Point = { x:number; z:number };
function dispose(root:THREE.Object3D) {
  const materials=new Set<THREE.Material>();
  root.traverse(o=>{if (o instanceof THREE.Mesh) { o.geometry.dispose(); materials.add(o.material); }});
  materials.forEach(m=>m.dispose()); root.clear();
}
const bounds = (p:Point[]) => ({ x0:Math.min(...p.map(v=>v.x)), x1:Math.max(...p.map(v=>v.x)), z0:Math.min(...p.map(v=>v.z)), z1:Math.max(...p.map(v=>v.z)) });
const rect = (x0:number,x1:number,z0:number,z1:number):Point[] => [{x:x0,z:z0},{x:x1,z:z0},{x:x1,z:z1},{x:x0,z:z1}];
// SAT in the X/Z plane also catches edges through a corner or a triangle
// covering a narrow road with all three vertices OUTSIDE the road.
function overlap(a:Point[],b:Point[]) {
  for (const polygon of [a,b]) for (let i=0;i<polygon.length;i++) {
    const p=polygon[i]!,q=polygon[(i+1)%polygon.length]!, dx=q.z-p.z,dz=p.x-q.x;
    const aa=a.map(v=>dx*v.x+dz*v.z),bb=b.map(v=>dx*v.x+dz*v.z);
    if (Math.max(...aa)<=Math.min(...bb) || Math.max(...bb)<=Math.min(...aa)) return false;
  }
  return true;
}

describe('continuous grass downs outside the villa, airfield and public approach',()=>{
  const scene=new THREE.Group(), tris:THREE.Triangle[]=[];
  let land:THREE.Group, parts:Surface[];
  beforeAll(()=>{
    land=addVillaRollingDowns(scene); parts=land.children as Surface[]; scene.updateMatrixWorld(true);
    for (const {geometry:g} of parts) {
      const p=g.getAttribute('position'), verts=Array.from({length:p.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(p,i)), idx=g.index!;
      for (let i=0;i<idx.count;i+=3) tris.push(new THREE.Triangle(verts[idx.getX(i)]!,verts[idx.getX(i+1)]!,verts[idx.getX(i+2)]!));
    }
  });
  afterAll(()=>dispose(scene));
  it('submits bounded native indexed quadrants, without props, texture repetition, per-camera repacking or extra shadow passes',()=>{
    expect(land.name).toBe('villa-rolling-downs'); expect(scene.children).toEqual([land]);
    expect(parts.map(p=>p.name).sort()).toEqual(['downs/north-east','downs/north-west','downs/south-east','downs/south-west']);
    const mat=parts[0]!.material; let bytes=0;
    expect(mat).toBeInstanceOf(THREE.MeshStandardMaterial); expect(mat.map).toBeNull();
    expect(mat.side).toBe(THREE.FrontSide); expect(mat.vertexColors && mat.fog && mat.depthWrite && !mat.transparent).toBe(true);
    expect(mat.onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
    for (const m of parts) {
      const g=m.geometry, n=g.getAttribute('position').count, b=g.boundingBox!; bytes+=g.index!.array.byteLength;
      expect(m.material).toBe(mat); expect(m.children).toHaveLength(0); expect(m.animations).toHaveLength(0);
      expect(m.frustumCulled && !m.castShadow && !m.receiveShadow && !m.matrixAutoUpdate).toBe(true);
      expect(m.onBeforeRender).toBe(THREE.Mesh.prototype.onBeforeRender); expect(g.userData.villaRigidBatch).not.toBe(true);
      expect(g.index!.array).toBeInstanceOf(Uint16Array); expect(Object.keys(g.attributes).sort()).toEqual(['color','normal','position']);
      for (const a of Object.values(g.attributes)) { expect(a.count===n && Array.from(a.array).every(Number.isFinite)).toBe(true); bytes+=a.array.byteLength; }
      expect(g.boundingSphere!.radius).toBeGreaterThan(50); expect(b.min.y).toBeLessThan(-1.14); expect(b.max.y).toBeGreaterThan(12); expect(b.max.y).toBeLessThan(30);
      expect(m.name.endsWith('west') ? b.max.x<=11 : b.min.x>=11).toBe(true);
      expect(m.name.includes('north') ? b.max.z<=52 : b.min.z>=52).toBe(true);
    }
    expect(tris.length).toBeLessThan(10_000); expect(bytes).toBeLessThan(250*1024);
  });
  it('has one smooth unbroken skin, including shading across tile edges; every exposed triangle has a gentle upward face',()=>{
    const lookup=new Map<string,{id:number; shading:number[]}>(), edges=new Map<string,{count:number; y:number}>();
    let shared=0, worstShading=0, wrongPigment=0, minNormalAgreement=1;
    const grass=new Set<number>(), shadeNormal=new THREE.Vector3(), faceNormal=new THREE.Vector3(), a=new THREE.Vector3(),b=new THREE.Vector3(),c0=new THREE.Vector3();
    for (const {geometry:g} of parts) {
      const p=g.getAttribute('position'), n=g.getAttribute('normal'), c=g.getAttribute('color'), ids:number[]=[];
      for (let k=0;k<p.count;k++) {
        const key=`${p.getX(k)},${p.getZ(k)}`, shade=[p.getY(k),n.getX(k),n.getY(k),n.getZ(k),c.getX(k),c.getY(k),c.getZ(k)];
        const previous=lookup.get(key);
        if (previous) { shared++; worstShading=Math.max(worstShading,...shade.map((x,i)=>Math.abs(x-previous.shading[i]!))); ids.push(previous.id); }
        else { ids.push(lookup.size); lookup.set(key,{id:lookup.size,shading:shade}); }
        if (!(c.getY(k)>c.getX(k) && c.getX(k)>c.getZ(k) && c.getY(k)<.65)) wrongPigment++;
        if (p.getY(k)>5 && p.getY(k)<7) grass.add(Math.round(c.getY(k)*1000));
      }
      const ix=g.index!;
      for (let k=0;k<ix.count;k+=3) {
        THREE.Triangle.getNormal(a.fromBufferAttribute(p,ix.getX(k)),b.fromBufferAttribute(p,ix.getX(k+1)),c0.fromBufferAttribute(p,ix.getX(k+2)),faceNormal);
        for (let j=0;j<3;j++) {
          const u=ix.getX(k+j),v=ix.getX(k+(j+1)%3),i=ids[u]!,l=ids[v]!,key=`${Math.min(i,l)},${Math.max(i,l)}`;
          const edge=edges.get(key); if (edge) edge.count++; else edges.set(key,{count:1,y:Math.max(p.getY(u),p.getY(v))});
          minNormalAgreement=Math.min(minNormalAgreement,shadeNormal.fromBufferAttribute(n,u).normalize().dot(faceNormal));
        }
      }
    }
    // The tow path and south avenue now cut through both central seams.
    expect(shared).toBeGreaterThan(45); expect(worstShading).toBe(0); expect(wrongPigment).toBe(0);
    expect(minNormalAgreement,'shading normals actually follow the local geometry').toBeGreaterThan(.92);
    expect(grass.size,'different moisture at the SAME elevation, not contour bands').toBeGreaterThan(15);
    expect([...edges.values()].filter(e=>e.count!==2 && !(e.count===1 && e.y < -1.14))).toEqual([]);
    const n=new THREE.Vector3(),grades=tris.map(t=>{t.getNormal(n);return n.y>0 ? Math.hypot(n.x,n.z)/n.y : Infinity;}).sort((a,b)=>a-b);
    expect(grades.at(-1)).toBeLessThan(.78); expect(grades[Math.floor(grades.length*.95)]).toBeLessThan(.49);
  });
  it('keeps whole triangles clear of lawn, banks, full airfield, and the measured approach including a 12 m verge',()=>{
    const b=VILLA_ESTATE_BOUNDS, r=VILLA_AIRPORT_DROPOFF, stations=VILLA_AIRPORT_APPROACH_STATIONS;
    const air=VILLA_AIRFIELD;
    const footprints=[rect(b.minX-2.22,b.maxX+2.22,b.minZ-2.22,b.maxZ+2.22),rect(73,186,-15,105),
      rect(air.runway.minX-15,air.runway.maxX+15,air.runway.minZ-18,air.runway.maxZ+17)];
    for (let i=1;i<stations.length;i++) { const a=stations[i-1]!,c=stations[i]!; footprints.push([
      villaApproachOffset(a,-a.half-12),villaApproachOffset(a,a.half+12),villaApproachOffset(c,c.half+12),villaApproachOffset(c,-c.half-12),
    ]); }
    footprints.push(Array.from({length:64},(_,i)=>({x:r.x+(r.radius+12)*Math.cos(i*Math.PI/32),z:r.z+(r.radius+12)*Math.sin(i*Math.PI/32)})));
    const parcels=footprints.map(p=>({p,...bounds(p)})); let collision:Point[]|undefined;
    for (const t of tris) { const tri=[t.a,t.b,t.c],bb=bounds(tri);
      if (parcels.some(q=>bb.x1>q.x0 && bb.x0<q.x1 && bb.z1>q.z0 && bb.z0<q.z1 && overlap(tri,q.p))) { collision=tri;break; }
    }
    expect(collision).toBeUndefined();
  });
  it('carries a low, varying skyline through every bearing at a terrace, on the lawn, and along the moving-car route',()=>{
    // Exact maximum sight angle: intersect each edge with the vertical plane
    // of the bearing. A projected triangle cannot have a higher interior angle.
    const regional=addVillaRegionalGround(new THREE.Group()),landscape=tris.slice();
    for(const mesh of regional.children as Surface[]){if(!mesh.name.startsWith('region/pasture-'))continue;
      const g=mesh.geometry,p=g.getAttribute('position'),verts=Array.from({length:p.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(p,i)),idx=g.index!;
      for(let i=0;i<idx.count;i+=3)landscape.push(new THREE.Triangle(verts[idx.getX(i)]!,verts[idx.getX(i+1)]!,verts[idx.getX(i+2)]!));
    }dispose(regional);
    const skyline=(eye:THREE.Vector3,theta:number)=>{
      const dx=Math.sin(theta),dz=Math.cos(theta); let max=-Infinity;
      for (const t of landscape) { const vertices=[t.a,t.b,t.c];
        for (let i=0;i<3;i++) { const a=vertices[i]!,b=vertices[(i+1)%3]!;
          const ax=a.x-eye.x,az=a.z-eye.z,bx=b.x-eye.x,bz=b.z-eye.z, sa=az*dx-ax*dz,sb=bz*dx-bx*dz;
          if ((sa>=0)===(sb>=0)) continue;
          const u=sa/(sa-sb), d=(ax+u*(bx-ax))*dx+(az+u*(bz-az))*dz;
          if (d>0) max=Math.max(max,(a.y+u*(b.y-a.y)-eye.y)/d);
        }
      }
      return Math.atan(max)*180/Math.PI;
    };
    for (const [x,y,z] of [[11,3,52],[-18,8.85,5.7],[-4,1.65,-52],[50,3.4,195],[110,2.5,131],
      [530,villaFlightGroundHeight(530,224)+1.65,224],[VILLA_AIRFIELD.terminal.x,2.5,131]]) {
      const eye=new THREE.Vector3(x,y,z), heights=Array.from({length:72},(_,i)=>skyline(eye,(i+.37)*Math.PI/36));
      if(process.env.VILLA_AIRPORT_AUDIT)console.info('skyline',x,z,Math.min(...heights),Math.max(...heights),heights.indexOf(Math.min(...heights)));
      expect(Math.min(...heights),`no missing horizon at ${x},${z}`).toBeGreaterThan(.65); expect(Math.max(...heights),'no mountain wall').toBeLessThan(19);
      for (let i=0;i<4;i++) { const quadrant=heights.slice(18*i,18*(i+1)); expect(Math.max(...quadrant)-Math.min(...quadrant)).toBeGreaterThan(.8); }
      expect(Math.max(...heights.map((v,i)=>Math.abs(v-heights[(i+1)%heights.length]!))),'no tooth-like skyline jumps').toBeLessThan(4);
    }
  });
  it('owns only its instance’s material and geometry',()=>{
    const other=addVillaRollingDowns(new THREE.Group()), own=parts[0]!, second=other.children[0] as Surface;
    let ours=0,theirs=0; own.material.addEventListener('dispose',()=>ours++); second.material.addEventListener('dispose',()=>theirs++);
    expect(second.geometry).not.toBe(own.geometry); expect(second.material).not.toBe(own.material);
    dispose(other); expect(ours).toBe(0); expect(theirs).toBe(1);
  });
});
