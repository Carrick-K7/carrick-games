import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { addVillaDistantRidges } from '../src/villaDistantRidges.js';
import { addVillaFenceRail, addVillaFencePost } from '../src/villaEstateCraft.js';
import { VillaModelBuilder, villaMaterial } from '../src/villaModel.js';
import { fieldStone } from '../src/villaNatureGeometry.js';
import { createVillaOutdoorModel } from '../src/villaOutdoorModel.js';
import { VILLA_SWING } from '../src/villaOutdoor.js';
import { createVillaEstateModel } from '../src/villaEstateModel.js';
import { VILLA_ESTATE_FIELDS, villaTerrainHeight, VILLA_POND } from '../src/villaEstateLayout.js';
import { createVillaPeripheralLandscape } from '../src/villaAlpineFoothills.js';
import { VillaAlpineRoad } from '../src/villaAlpineRoad.js';
import { createVillaStreamModel } from '../src/villaStreamModel.js';
import { VILLA_STREAM_BRIDGE, villaStreamBridgeHeight } from '../src/villaStream.js';

const roots: THREE.Group[] = [];
function fixture() { const scene = new THREE.Group(); roots.push(scene); return scene; }
function meshes(root: THREE.Object3D) { const out: THREE.Mesh[] = []; root.traverse(n => { if (n instanceof THREE.Mesh) out.push(n); }); return out; }
afterEach(() => { for (const r of roots.splice(0)) { const mats = new Set<THREE.Material>(); for (const m of meshes(r)) { m.geometry.dispose(); for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mat); } mats.forEach(m => m.dispose()); r.clear(); } });
function top(mesh: THREE.Object3D, x: number, z: number, from = 80) {
  const hit = new THREE.Raycaster(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0)).intersectObject(mesh)[0]; return hit?.point.y;
}
describe('folded terrain, timber joints, rocks and canvas sections', () => {
  it('has a real lower spur, a basin and a higher separate divide on every side', () => {
    const r = fixture(), hill = addVillaDistantRidges(r,11,52); createVillaPeripheralLandscape(r); r.updateMatrixWorld(true);
    // Actual distances down four differently oriented valley cross-sections, not four copies of an ellipse.
    for (const [axis,along,lo,hi] of [['west',48,108,203],['north',8,64,173],['east',15,170.5,212],['south',4,184,248]] as const) {
      const heights: number[] = [];
      for (let k=lo;k<hi;k+=.75) {
        const x=axis==='west'?-k:axis==='east'?k:along, z=axis==='north'?-k:axis==='south'?k:along;
        heights.push(top(r,x,z,120) ?? -1.14); // the actual exterior grass plane below the folds
      }
      let divides = 0;
      for(let i=1;i<heights.length-1;i++) if (heights[i-1]>heights[i] && heights[i+1]>=heights[i]) {
        if(Math.max(...heights.slice(0,i))-heights[i]>3 && Math.max(...heights.slice(i))-heights[i]>8) divides++;
      }
      expect(divides,axis+' folded cross-section').toBeGreaterThan(0);
    }
    expect(top(hill,11,52)).toBeUndefined(); expect(meshes(hill)).toHaveLength(1);
  });
  it('uses differing non-radial stone bedding planes, rather than rotating the same icosahedron', () => {
    const signatures = new Set<string>();
    for (const seed of [.47, 1.8, 3.67, 6.28]) {
      const g = fieldStone(seed, 1, .49, .76), p = g.getAttribute('position');
      const heights = new Set<number>(), crown = new THREE.Vector3(), shoulder = new THREE.Box3();
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i); heights.add(Math.round(v.y * 1e4));
        if (v.y > crown.y) crown.copy(v); if (Math.abs(v.y) < .16) shoulder.expandByPoint(v);
      }
      expect(heights.size).toBeGreaterThan(18); expect(shoulder.getSize(new THREE.Vector3()).x).toBeGreaterThan(1.4);
      signatures.add([p.count, crown.x.toFixed(3), shoulder.max.z.toFixed(3)].join(':')); g.dispose();
    }
    expect(signatures.size).toBe(4);
  });
  it('cuts real below-surface V joints across ramp boards without replacing the sloping support', () => {
    const scene = fixture(); createVillaStreamModel(scene); scene.updateMatrixWorld(true);
    const seam = VILLA_STREAM_BRIDGE.approachMinZ + (VILLA_STREAM_BRIDGE.minZ - VILLA_STREAM_BRIDGE.approachMinZ) / 2;
    const radius = .023;
    for (const x of [-1.7, 0, 1.7]) {
      const centre = top(scene, x, seam)!, before = top(scene, x, seam - radius)!, after = top(scene, x, seam + radius)!;
      expect(centre).toBeCloseTo(villaStreamBridgeHeight(x, seam)! - .004, 5);
      expect((before + after) / 2 - centre).toBeCloseTo(.004, 5);
    }
  });
  it('fits narrowed rail ends into capped posts on a slope, leaving air between the rails', () => {
    const scene = fixture(), b = new VillaModelBuilder(scene, 'cut'), wood = villaMaterial(0xa48364);
    addVillaFencePost(b, 0, 0, 0, false, wood); addVillaFencePost(b, 0, .18, 2, false, wood);
    for (const y of [.35, .9]) addVillaFenceRail(b, [0, y, 0], [0, y + .18, 2], wood);
    b.finish(); scene.updateMatrixWorld(true);
    const target = meshes(scene)[0], through = (z: number, y: number) => new THREE.Raycaster(new THREE.Vector3(.4,y,z), new THREE.Vector3(-1,0,0)).intersectObject(target);
    expect(top(target, 0, 0)).toBeCloseTo(1.20, 5); expect(top(target, .047, 0)!).toBeLessThan(1.19);
    expect(through(1, .58)).toHaveLength(0); expect(through(1, .9+.09)[0].point.x).toBeCloseTo(.032, 5);
    // Isolate the rail's own triangles. Its tenon gets narrower inside the post,
    // rather than leaving a daylight seam or putting another full board on top.
    const ends = new Set<number>(), p = target.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < .002 && p.getZ(i) > -.002 && p.getY(i) > .91 && p.getY(i) < .945) ends.add(Math.round(Math.abs(p.getX(i)) * 1000));
    expect(ends.has(23)).toBe(true); expect(ends.has(32)).toBe(false);
  });
  it('carries the public road on a real five-span masonry vault with daylight between each pair of piers', () => {
    const r=fixture(), road=new VillaAlpineRoad(); createVillaPeripheralLandscape(r); r.updateMatrixWorld(true);
    const stone=r.getObjectByName('alpine/west')!, span=(road.bridgeEnd-road.bridgeStart)/5;
    const across=(s:number,h:number)=>{ const p=road.at(s);return new THREE.Raycaster(new THREE.Vector3(p.x+5*p.nx,p.y+h,p.z+5*p.nz),new THREE.Vector3(-p.nx,0,-p.nz),0,10).intersectObject(stone); };
    for(let i=0;i<5;i++) {
      const mid=road.bridgeStart+(i+.5)*span;
      expect(across(mid,-1.72),`daylight in span ${i}`).toHaveLength(0);
      expect(across(mid,-.51)[0]?.distance,'actual stone spandrel').toBeLessThan(1.1);
      if (i) expect(across(road.bridgeStart+i*span,-3.1)[0]?.distance,'pier meeting the water and springer').toBeLessThan(1.1);
    }
  });
  it('slings camping fabric between its side rails and rounds the swing cushion between sewn welts', () => {
    const scene = fixture(); createVillaOutdoorModel(scene); scene.updateMatrixWorld(true);
    const sling = meshes(scene.getObjectByName('camping-chair-frame')!).find(m => (m.material as THREE.MeshStandardMaterial).color.getHexString() === '81916e')!;
    const side = top(sling, .356, -.015)!, centre = top(sling, 0, -.015)!;
    expect(side - centre).toBeGreaterThan(.042); expect(side).toBeLessThan(.51);
    const rails = meshes(scene.getObjectByName('camping-chair-frame')!).find(m => (m.material as THREE.MeshStandardMaterial).color.getHexString() === '373d36')!;
    for (const z of [-.279, .274]) for (const x of [-.28, 0, .28]) {
      // Start just over the seat so the tilted back (same sage batch) does not mask its rear hem.
      const gap = top(sling, x, z, .511)! - top(rails, x, z, .511)!;
      expect(gap).toBeGreaterThan(-.001); expect(gap).toBeLessThan(.010); // sewn cover contacts the tube across its full width
    }
    const backDepth = (x: number) => new THREE.Raycaster(new THREE.Vector3(x,.79,-1),new THREE.Vector3(0,0,1)).intersectObject(sling)[0].point.z;
    expect(backDepth(0)-backDepth(.35)).toBeGreaterThan(.032);
    const cushion = meshes(scene.getObjectByName('villa-swing-seat')!).find(m => (m.material as THREE.MeshStandardMaterial).color.getHexString() === '81916e')!;
    expect(top(cushion,VILLA_SWING.x,VILLA_SWING.z)! - top(cushion,VILLA_SWING.x+.61,VILLA_SWING.z)!).toBeGreaterThan(.025);
  });
  it('builds raised planted furrows but leaves the field aisles and recessed lily coves open', () => {
    const scene = fixture(); createVillaEstateModel(scene); scene.updateMatrixWorld(true);
    const field = VILLA_ESTATE_FIELDS[0], x = field.minX + .55, z = field.minZ + 2.24;
    const soil = meshes(scene).find(m => (m.material as THREE.Material).name === 'cultivated-soil')!;
    expect(top(soil, x, z)! - top(soil, x+.42, z)!).toBeGreaterThan(.022);
    expect(top(soil, x+.42, z)! - villaTerrainHeight(x+.42,z)).toBeCloseTo(.037, 4);
    // A pad is a notched, radially raised disk attached to a submerged stem,
    // not opaque green coverage over the rest of the pond opening.
    const pad = meshes(scene).find(m => (m.material as THREE.MeshStandardMaterial).color.getHexString()==='87a16e')!, sector = 2.31;
    const px = VILLA_POND.x + Math.cos(sector)*VILLA_POND.radiusX*.67, pz = VILLA_POND.z + Math.sin(sector)*VILLA_POND.radiusZ*.67;
    expect(top(pad, px-.055*Math.cos(sector),pz-.055*Math.sin(sector))!).toBeGreaterThan(VILLA_POND.waterY+.01);
    expect(top(pad, px+.055*Math.cos(sector),pz+.055*Math.sin(sector))).toBeUndefined();
    expect(top(pad,VILLA_POND.x,VILLA_POND.z)).toBeUndefined();
  });
});
