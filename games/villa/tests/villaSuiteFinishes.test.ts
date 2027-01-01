import {isFixedRoomPart} from './villaInteriorContactBake.js';
import * as THREE from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { beforeFurnishedScene } from './villaFurnishedScene.js';
import { VILLA_MASTER_STOOL } from '../src/villaBedroomLayout.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { cutInteriorFloor } from '../src/villaInteriorFlooring.js';
import { VILLA_BLOCKS, VILLA_WALL_COLLIDERS, villaCollides, type VillaCollider } from '../src/villaWorld.js';

type XYZ = [number,number,number];
const scene = new THREE.Scene(), wet: THREE.Mesh[] = [], shared: THREE.Mesh[] = [], room: THREE.Mesh[] = [];
const floor = new THREE.MeshBasicMaterial(), tile: THREE.Mesh[] = [];
let blocks: VillaCollider[];
let fixtures:ReturnType<typeof furnishVilla>;
beforeFurnishedScene('SuiteFinishes', () => {
  const ink = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.stubGlobal('document',{ createElement: () => ({getContext: () => ink}) });
  try { fixtures=furnishVilla(scene); blocks = [...VILLA_WALL_COLLIDERS, ...fixtures.colliders]; }
  finally { vi.unstubAllGlobals(); }
  const west = VILLA_BLOCKS.find(v => v.assembly === 'storey-slab' && v.material === 'oak' && v.x < 0)!;
  for (const {trade,geometry} of cutInteriorFloor(west,west.y + west.h/2)) {
    if (trade === 'terrazzo') { const surface = new THREE.Mesh(geometry,floor); tile.push(surface); scene.add(surface); }
    else geometry.dispose();
  }
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.parent?.name === 'villa-suite-fittings') wet.push(o);
    if (o.parent?.name === 'Villa master bedroom') room.push(o);
    if (o.name === 'Batched villa details'||o.parent?.name==='bath/east-counter') shared.push(o);
  });
});
afterAll(() => {
  const geometry = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), maps = new Set<THREE.Texture>();
  scene.traverse(o => { if (o instanceof THREE.Mesh) {
    geometry.add(o.geometry);
    for (const m of [o.material].flat()) materials.add(m);
  }});
  for (const m of materials) { for (const v of Object.values(m)) if (v instanceof THREE.Texture) maps.add(v); m.dispose(); }
  maps.forEach(t => t.dispose()); geometry.forEach(g => g.dispose()); scene.clear();
});
function cast(parts: THREE.Mesh[], p: XYZ, delta: XYZ) {
  const d = new THREE.Vector3(...delta), reach = d.length();
  return new THREE.Raycaster(new THREE.Vector3(...p),d.normalize(),0,reach).intersectObjects(parts,false);
}
const down = (parts: THREE.Mesh[], x: number, z: number, upper: number, lower: number) =>
  cast(parts, [x,3.6 + upper,z], [0,lower - upper,0]);
const top = (hits: THREE.Intersection[]) => hits[0].point.y - 3.6;
const material = (hit: THREE.Intersection) => (hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial;

describe('finished wet rooms and bedroom', () => {
  it('exposes the actual staggered mineral courses and their open joints right up to the flush thresholds', () => {
    for (const [x,z] of [[-8.04,-4.47],[-9.85,-.18],[-9.85,-.12],[-9.85,-.06],[-12.81,-4.9],[-12.93,-4.9]]) {
      const faces = down([...wet,...tile],x,z,.06,-.01);
      expect(material(faces[0])).toBe(floor); expect(top(faces)).toBeCloseTo(0,5);
    }
    const z = -.596 * 6;
    expect(down([...wet,...tile],-8.04,z,.05,-.008)).toHaveLength(0);
    for (const side of [-1,1]) expect(top(down(tile,-8.04,z + side * .004,.05,-.008))).toBeCloseTo(0,5);
  });

  it('walks both suite doors, the wardrobe aisle and the dressing-room crossover without side-stepping new fittings', () => {
    const travel = (x:number,z:number,dx:number,dz:number) => {
      for (let i=0; i<=60; i++) expect(villaCollides({x:x+dx*i/60,y:3.6,z:z+dz*i/60},blocks)).toBe(false);
    };
    for (const x of [-10.18,-9.85,-9.52]) travel(x,1.2,0,-5.6);
    for (const z of [-5.12,-4.9,-4.68]) travel(-14.2,z,5.1,0);
    travel(-15.44,1.88,5.6,0);
  });

  it('seats both baths, the basin plinths, receiver and stool at floor level without filling the wastes', () => {
    const foot = (parts:THREE.Mesh[], x:number,z:number,dx:number) => cast(parts,[x,3.605,z],[dx,0,0]);
    expect(foot(wet,-10.94,-6.65,-.33)).not.toHaveLength(0);
    expect(foot(wet,-5.45,-2.35,0.01)).toHaveLength(0);
    expect(foot(wet,-6.46,-1.31,.30)).not.toHaveLength(0);
    expect(foot(wet,-10.24,-8.39,.30)).not.toHaveLength(0);
    expect(foot(shared,12.3,-4.4,-.40)).not.toHaveLength(0);
    expect(foot(shared,12.60,.42,.40)).not.toHaveLength(0);
    const s = VILLA_MASTER_STOOL;
    for (const dx of [-.205,.205]) for (const dz of [-.175,.175]) {
      const base = cast(room,[s.x+dx*1.07,3.58,s.z+dz*1.07],[0,.10,0])[0];
      expect(base.point.y).toBeCloseTo(3.60,5); expect(material(base).metalness).toBeGreaterThan(.5);
    }
    for (const x of [-9.04,-6.96]) expect(down(wet,x+.007,-8.374,.97,.75)).toHaveLength(0);
    expect(down(shared,13.694,.380,1.01,.826)).toHaveLength(0);
  });

  it('aims the open mixer mouths inside both bowls and leaves a gap behind the side levers', () => {
    for (const x of [-9.04,-6.96]) {
      const outlet = -8.39 - .294 + .196;
      const up = (dx: number) => cast(wet,[x+dx,3.6+1.151,outlet],[0,.038,0]);
      expect(up(0)).toHaveLength(0);
      for (const dx of [-.017,.017]) expect(material(up(dx)[0]).metalness).toBeGreaterThan(.5);
      const bowl = down(wet,x,outlet,1.15,.88);
      expect(top(bowl)).toBeGreaterThan(.898);
      expect(top(bowl)).toBeLessThan(1.01);
      const lever = down(wet,x+.048,-8.654,1.10,.99);
      expect(top(lever)).toBeCloseTo(1.064,2);
      expect(down(wet,x+.029,-8.654,1.10,.99)).toHaveLength(0);
    }
  });


  it('locates all three filters, index colours and receiving inner wells on both sides of the house',()=>{
    const inspect=(fine:boolean)=>{
      for(const x of [-9.04,-6.96,13.7]){
        const single=x>0, sense=single?-1:1;
        const steel=(single?shared:wet).filter(m=>(m.material as THREE.Material).name===(single?'bath/pale-steel':'bath/satin-nickel'));
        const [z,mouth,mount,axis]=single?[.546,1.266,.726,1.036]:[-8.488,1.174,-8.684,.957];
        const up=(dx:number)=>cast(steel,[x+dx,3.6+mouth-.025,z],[0,.036,0]);
        expect(steel.length).toBe(1);
        expect(up(0)).toHaveLength(0);
        expect(top(up(.016))).toBeCloseTo(mouth,5);
        expect(top(up(-.016))).toBeCloseTo(mouth,5);
        const hit=top(down(single?shared:wet,x,z,mouth-.005,single?.94:.88));
        expect(hit).toBeGreaterThan(single?.955:.898);
        expect(hit).toBeLessThan(single?1.102:1.01);
        for(const sign of [-1,1]){
          const h=cast(steel,[x+sense*.081,3.6+axis,mount+sense*sign*.0041],[-sense*.065,0,0])[0];
          expect(sense*(h.point.x-x)).toBeCloseTo(fine?.052735:.0524,5);
          const c=(h.object as THREE.Mesh).geometry.getAttribute('color');
          expect(c.normalized).toBe(true);
          if(fine)expect(sign*(c.getZ(h.face!.a)-c.getX(h.face!.a))).toBeGreaterThan(.08);
        }
      }
    };
    inspect(false);
    fixtures.closeStock.withFine(()=>inspect(true));
    inspect(false);
  });

  it('fits all four caddy pads to the curved lip and lets water pass through each routed slot', () => {
    for (const x of [-.614,.614]) for (const z of [.41,.585]) {
      const rim = down(wet,-11.55+x,-6.65+z,.658,.62)[0];
      const pad = cast(wet,[-11.55+x,4.246,-6.65+z],[0,.015,0])[0];
      expect(material(pad).metalness).toBeGreaterThan(.5);
      expect(rim.point.y).toBeCloseTo(4.251,5); expect(pad.point.y).toBeCloseTo(rim.point.y,5);
    }
    for (const x of [-.09,-.045,0,.045,.09]) {
      expect(down(wet,-11.55+x,-6.09,.75,.67)).toHaveLength(0);
      expect(top(down(wet,-11.55+x+.015,-6.09,.75,.67))).toBeCloseTo(.714,5);
    }
    const scoop = down(wet,-11.306,-6.15,.9,.8);
    expect(material(scoop[0]).userData.villaInteriorFinish).toBe('oak');
    expect(scoop[0].point.y - scoop[1].point.y).toBeGreaterThan(.001);
  });

  it('leaves the brush cup open, the shower shelf supported and all three drainage slots clear', () => {
    expect(top(down(wet,-8,-8.432,1.12,.89))).toBeCloseTo(.909,4);
    for (const x of [-.18,0,.18]) expect(down(wet,-5.843+x,-.554,1.1,.98)).toHaveLength(0);
    for (const x of [-.221,.221]) {
      const shelf = down(wet,-5.843+x,-.554,1.1,.98);
      expect(material(shelf[0]).userData.villaInteriorFinish).toBe('limestone');
      expect(material(shelf[1]).metalness).toBeGreaterThan(.5);
      expect(shelf[0].point.y - shelf[1].point.y).toBeCloseTo(.016,4);
    }
  });

  it('keeps the actual shower plate pierced without degenerate faces at the jet tangencies', () => {
    const tri = new THREE.Triangle(), head = new THREE.Box3(new THREE.Vector3(-5.63,5.76,-1.15),new THREE.Vector3(-5.27,5.81,-.79));
    let minArea = Infinity, count = 0;
    for (const mesh of wet) {
      const p = mesh.geometry.getAttribute('position'), ids = mesh.geometry.index!;
      for (let i = 0; i < ids.count; i += 3) {
        tri.a.fromBufferAttribute(p,ids.getX(i)); if (!head.containsPoint(tri.a)) continue;
        tri.b.fromBufferAttribute(p,ids.getX(i+1)); tri.c.fromBufferAttribute(p,ids.getX(i+2));
        minArea = Math.min(minArea,tri.getArea()); count++;
      }
    }
    expect(count).toBeGreaterThan(500); expect(minArea).toBeGreaterThan(1e-10);
    expect(down(wet,-5.45,-.97,2.171,2.166)).toHaveLength(0);
    expect(top(down(wet,-5.44,-.97,2.171,2.166))).toBeCloseTo(2.17,5);
  });

  it('folds one towel into three separate plies with a contrasting double border, and binds the mat below the pile', () => {
    const layers = down(wet,-11.90,-6.15,.79,.71);
    expect(layers.map(h => +(h.point.y - 3.6).toFixed(4))).toEqual([.772,.7511,.7302,.714]);
    const stripes = [.065,.155,.216,.252,.348].map(t => material(down(wet,-11.90,-6.147+.243*t,.79,.755)[0]));
    expect(stripes[0]).not.toBe(stripes[1]);
    for (const [i,m] of stripes.entries()) { expect(m).toBe(stripes[i%2]); expect(m.userData.fittedCloth).toBe(true); }
    const mat = (x:number,z:number) => down(wet,-10.40+x,-6.65+z,.04,0);
    expect(top(mat(0,0)) - top(mat(.018,0))).toBeGreaterThan(.003);
    expect(top(mat(0,0)) - top(mat(0,.798))).toBeGreaterThan(.009);
    expect(material(mat(0,.65)[0])).toBe(stripes[1]); expect(mat(.39,0)).toHaveLength(0);
  });

  it('leaves the actual display ledges clear at their measured stone, wood and desk heights', () => {
    for (const [x,y,z,list] of [
      [-13.7,4.504,4.30,shared],[-8.77,4.36,-17.48,shared],[13.06,4.54,.4,shared],
      [-9.75,4.48,-8.4,wet],[-7.8,4.3415,-.6,wet],
    ] as const) {
      for (const dx of [-.12,.12]) for (const dz of [-.12,.12]) {
        const table = cast(list,[x+dx,y+.52,z+dz],[0,-.56,0])[0];
        expect(table.point.y).toBeCloseTo(y,4);
      }
    }
  });
});

it('keeps three fired bearing rings in contact with the pierced tops in both views',()=>{
  const cases=[
    {x:-9.04,z:-8.382,y:.88,n:.13,lip:.313,set:wet},
    {x:-6.96,z:-8.382,y:.88,n:.13,lip:.313,set:wet},
    {x:13.7,z:.389,y:.94,n:.11,lip:.311,set:shared}
  ];
  const bowls=[...wet,...shared].filter(m=>(m.material as THREE.Material).name==='bath/fired-porcelain');
  expect(bowls.length).toBe(2);
  expect(bowls[0].material===bowls[1].material).toBe(true);
  expect(bowls.every(isFixedRoomPart)).toBe(true);
  const initial=bowls.map(m=>m.geometry);
  const visit=(fine:boolean)=>{
    for(const [i,m]of bowls.entries()){
      expect(m.geometry===initial[i]).toBe(!fine);
      const pair=m.parent!.name==='villa-suite-fittings';
      // 352 triangles of the original 1280 are now in the metal return
      // and its rolled seat. The full 192-station die is unchanged.
      expect(m.geometry.index!.count/3).toBe((fine?43008:928)*(pair?2:1));
    }
    for(const {x,z,y,n,lip,set} of cases){
      const east=x>0;
      const stone=set.filter(m=>(m.material as THREE.Material).userData.villaInteriorFinish==='limestone');
      const cup=set.filter(m=>bowls.includes(m));
      for(const hand of [-1,1]){
        const shelf=top(down(stone,x+hand*n,z,y+.018,y-.018));
        const foot=cast(cup,[x+hand*n,3.6+y-.018,z],[0,.036,0])[0].point.y-3.6;
        expect(shelf).toBeCloseTo(y,5);
        expect(foot).toBeCloseTo(shelf,5);
        expect(top(down(cup,x+hand*lip,z,y+.214,y+.10))).toBeCloseTo(y+(east?.179:.16),5);
        const bore=set.filter(m=>m.parent?.name===(east?'bath/east-counter':'villa-suite-fittings'));
        for(const side of [-1,1]){
          expect(down(bore,x+hand*.007,z+side*.008,y+.05,y-.113)).toHaveLength(0);
          const bend=down(bore,x+hand*.007,z+side*.008,y+.05,y-.31)[0];
          expect(material(bend).metalness).toBeGreaterThan(.68);
          expect(bend.point.y-3.6-y).toBeLessThan(-.235);
        }
        const ring=down(bore,x+hand*(east?.031:.027),z,y+.04,y-.015)[0];
        expect(material(ring).metalness).toBeGreaterThan(.68);
        expect(ring.point.y-3.6-y).toBeGreaterThan(east?.022:.018);
      }
    }
  };
  visit(false);
  fixtures.closeStock.withFine(()=>visit(true));
  for(const [j,m]of bowls.entries())expect(m.geometry===initial[j]).toBe(true);
});
