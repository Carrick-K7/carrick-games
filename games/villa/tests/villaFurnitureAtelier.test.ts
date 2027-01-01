import { VILLA_WALL_COLLIDERS } from '../src/villaWorld.js';
import * as THREE from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { beforeFurnishedScene } from './villaFurnishedScene.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { VILLA_BEDS, villaRelaxSeat } from '../src/villaSeating.js';
import { VILLA_FAUCET } from '../src/villaFaucet.js';
import { clothCutAt, type ClothCut } from '../src/villaUpholsteryFinish.js';
import { VILLA_WEST_WALL } from '../src/villaEstateLayout.js';
import { plantRay, plantSection } from './villaHedgeProbes.js';

type XYZ = [number, number, number];
const scene = new THREE.Scene(), staticSurfaces: THREE.Mesh[] = [];
let furniture: ReturnType<typeof furnishVilla>;
const clothSections = new Map<THREE.BufferGeometry, Map<ClothCut,THREE.Mesh>>();
function matchingCut(cut: ClothCut) {
  return bowers().filter(m=>m.name.endsWith('-linen')).map(m=>{
    const source=m.geometry;
    const cuts=clothSections.get(source)??new Map<ClothCut,THREE.Mesh>();
    if(cuts.has(cut))return cuts.get(cut)!;
    const g=new THREE.BufferGeometry(),uv=source.getAttribute('uv'),p=source.getAttribute('position'),ids:number[]=[];
    const index=source.index,at=(i:number)=>index?.getX(i)??i;
    for(let i=0;i<(index??p).count;i+=3){
      const a=at(i);
      if(clothCutAt(uv.getX(a),uv.getY(a))===cut)ids.push(a,at(i+1),at(i+2));
    }
    if(!ids.length)throw Error('Missing '+cut+' on '+m.name);
    g.setAttribute('position',p);g.setIndex(ids);
    const sample=new THREE.Mesh(g,m.material);
    cuts.set(cut,sample);clothSections.set(source,cuts);
    return sample;
  });
}
beforeFurnishedScene('FurnitureAtelier', () => {
  const context = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  try { furniture = furnishVilla(scene); } finally { vi.unstubAllGlobals(); }
  scene.updateMatrixWorld(true);
  scene.traverse(o => { if (o instanceof THREE.Mesh && o.name === 'Batched villa details') staticSurfaces.push(o); });
});
afterAll(() => {
  const geo = new Set<THREE.BufferGeometry>(), mat = new Set<THREE.Material>(), maps = new Set<THREE.Texture>();
  scene.traverse(o => { if (o instanceof THREE.Mesh) { geo.add(o.geometry); for (const m of Array.isArray(o.material) ? o.material : [o.material]) mat.add(m); } });
  mat.forEach(m => { for (const v of Object.values(m)) if (v instanceof THREE.Texture) maps.add(v); m.dispose(); });
  maps.forEach(t => t.dispose()); geo.forEach(g => g.dispose());
  for (const subset of clothSections.values()) subset.forEach(m => m.geometry.dispose()); scene.clear();
});
function seating(){
  return ['dining','upper'].flatMap(tier=>['cover','felt','oak','walnut','ferrule']
    .map(finish=>scene.getObjectByName('joinery/seats-'+tier+'-'+finish) as THREE.Mesh));
}
function stillLife() {
  return ['table-oak','table-walnut','table-satin','table-pad','thrown-porcelain','cut-quince']
    .map(part=>scene.getObjectByName('salon/'+part) as THREE.Mesh);
}
const caster = new THREE.Raycaster();
function cast(p: XYZ, dir: XYZ, far: number, list: THREE.Object3D[] = [...staticSurfaces,...stillLife(),...bowers(),...seating()]) {
  caster.set(new THREE.Vector3(...p), new THREE.Vector3(...dir).normalize()); caster.far = far;
  return caster.intersectObjects(list, true)[0];
}
const down = (x: number, y: number, z: number, distance = 1.5, list?: THREE.Object3D[]) => cast([x, y, z], [0, -1, 0], distance, list)?.point.y;
const front = (x: number, y: number, z: number, distance: number, list?: THREE.Object3D[]) => cast([x, y, z], [0, 0, -1], distance, list)?.point.z;
const opaque = () => staticSurfaces.filter(n => !(n.material as THREE.Material).transparent);
const fireOff = { evening: false, fireplace: false, gaming: false, fedUntil: 0 };

describe('atelier furniture: completed, placed surfaces rather than semantic markers', () => {
  it('spends no more than the 350,000 static triangles / 41 material batches', () => {
    const tris = staticSurfaces.reduce((n, mesh) => n + (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3, 0);
    expect(staticSurfaces.length).toBeGreaterThan(0); expect(staticSurfaces.length).toBeLessThanOrEqual(41);
    expect(tris).toBeLessThanOrEqual(350000); // +13 gallery presses on the old furniture
    expect(staticSurfaces.every(mesh => mesh.geometry.userData.villaRigidBatch)).toBe(true);
  });
  it('keeps the new textile batch off the roof and pool terrace, and does not split any rug triangle between designs', () => {
    const sewn = staticSurfaces.filter(m => (m.material as THREE.Material).name === 'interior/sewn-textiles');
    expect(sewn.length).toBe(1);
    const p = sewn[0].geometry.getAttribute('position'), uv = sewn[0].geometry.getAttribute('uv');
    let outside = 0, mixed = 0;
    for (let i = 0; i < p.count; i += 3) {
      const first = clothCutAt(uv.getX(i), uv.getY(i));
      for (let j = i; j < i + 3; j++) {
        if (p.getY(j) >= 7.20 || p.getZ(j) > 9) outside++;
        if (clothCutAt(uv.getX(j), uv.getY(j)) !== first) mixed++;
      }
    }
    expect(outside).toBe(0); expect(mixed).toBe(0);
  });
  it.each(VILLA_BEDS)('$id actually has one centred, pinched pillow and exposed ticking', bed => {
    const y = bed.origin.y, c = Math.cos(bed.yaw), s = Math.sin(bed.yaw);
    const top = (x: number, z: number) => down(bed.origin.x + x * c + z * s, y + 1.40, bed.origin.z - x * s + z * c, 1.2)! - y;
    // Sample the full width of the head end: one connected raised region,
    // symmetrical about the rest pose, not two pillows below a count marker.
    const profile = Array.from({ length: 41 }, (_, i) => top((i - 20) * bed.width / 42, 1.25));
    const raised = profile.map(h => h > .889); let runs = 0;
    raised.forEach((r, i) => { if (r && !raised[i - 1]) runs++; });
    expect(runs).toBe(1); expect(raised[0]).toBe(false); expect(raised.at(-1)).toBe(false);
    expect(raised).toEqual(raised.slice().reverse());
    expect(profile[20]).toBeGreaterThan(1.034);
    expect(top(0, 1.25) - top(bed.pillowWidth * .46, 1.25)).toBeGreaterThan(.060);
    expect(top(.02, .73)).toBeCloseTo(.807, 2);
  });
  it.each(VILLA_BEDS)('$id bears on actual ticking, including a fully supported foot runner', bed => {
    // Ray-test the actual triangles on each sewn cut. Selecting display RGB
    // accidentally included cups/books and stopped working across dyed suites.
    const ticking = matchingCut('ticking'), duvet = matchingCut('quilt'), runner = matchingCut('throw');
    const yc = bed.origin.y, c = Math.cos(bed.yaw), s = Math.sin(bed.yaw);
    const world = (u: number, v: number) => [bed.origin.x + u * c + v * s, bed.origin.z - u * s + v * c];
    for (const [u, v] of [[0, -.45], [-bed.width * .24, -.71], [bed.width * .28, .26]]) {
      const [x, z] = world(u, v), mattress = down(x, yc + 1.1, z, .5, ticking)!;
      const underside = cast([x, yc + .55, z], [0, 1, 0], .40, duvet)!.point.y;
      expect(underside - mattress).toBeGreaterThan(-.0008); expect(underside - mattress).toBeLessThan(.006);
      expect(down(x, yc + 1.11, z, .5, duvet)! - underside).toBeGreaterThan(.019);
    }
    for (const u of [-bed.width * .34, -.08, bed.width * .34]) {
      const [x, z] = world(u, -1.203), support = down(x, yc + 1.13, z, .65, duvet)!;
      const underside = cast([x, yc + .466, z], [0, 1, 0], .62, runner)!.point.y;
      expect(underside - support).toBeGreaterThan(.00025); expect(underside - support).toBeLessThan(.0015);
    }
    // Below the upper bead, thickness is horizontal. Send one ray out from
    // the bed's centre to the underside, and another back in to the support.
    const section = (u: number, v: number, du: number, dv: number, cover: THREE.Mesh[], support: THREE.Mesh[]) => {
      const [x, z] = world(u, v), dx = du * c + dv * s, dz = -du * s + dv * c, reach = 2.02;
      const base = cast([x + dx * reach, yc + .668, z + dz * reach], [-dx, 0, -dz], reach, support)!;
      const inner = cast([x, yc + .668, z], [dx, 0, dz], reach, cover)!;
      const outer = cast([x + dx * reach, yc + .668, z + dz * reach], [-dx, 0, -dz], reach, cover)!;
      expect(inner).toBeDefined(); expect(base).toBeDefined(); expect(outer).toBeDefined();
      const separation = base.distance + inner.distance - reach;
      expect(separation).toBeGreaterThan(-.001); expect(separation).toBeLessThan(.008);
      expect(base.distance - outer.distance).toBeGreaterThan(.008);
    };
    section(0, -.52, -1, 0, duvet, ticking); section(0, -.52, 1, 0, duvet, ticking);
    section(0, 0, 0, -1, duvet, ticking);
    section(0, -1.20, -1, 0, runner, duvet); section(0, -1.20, 1, 0, runner, duvet);
  });
  it('puts seat wells below their shoulders, wraps the back and leaves the sofa underside open', () => {
    const xc = -8 + (4.2 - .50) / 8, z = 5.8 - .12;
    const well = down(xc, .79, z)!, shoulder = down(xc + .329, .79, z)!;
    expect(well).toBeGreaterThan(.60); expect(shoulder - well).toBeGreaterThan(.022);
    expect(front(-8, 1.01, 6.64, .59)).toBeGreaterThan(6.38);
    expect(cast([-8, .102, 4.99], [0, 0, 1], 1.51)).toBeUndefined();
    const crown = cast([xc, .79, z], [0, -1, 0], .25)!, dx = cast([xc + .09, .79, z], [0, -1, 0], .25)!;
    // Dye and grain are separate cuts now. A nine-centimetre shift along this
    // seat must traverse the actual flax yarns, with no diagonal UV pinwheel.
    expect(clothCutAt(crown.uv!.x, crown.uv!.y)).toBe('flax');
    expect((dx.uv1!.x - crown.uv1!.x) * 256).toBeCloseTo(.09 * 185, 3);
    expect(dx.uv1!.y).toBeCloseTo(crown.uv1!.y, 5);
  });
  it('bends the dining back around the sitter and preserves sightlines between its splats', () => {
    const x = -9.33, z = -1.72;
    const center = cast([x, .926, z - .13], [0, 0, 1], .60)!, wing = cast([x + .232, .926, z - .13], [0, 0, 1], .60)!;
    expect(center.point.z - wing.point.z).toBeGreaterThan(.044);
    expect(cast([x, .617, z], [0, 0, 1], .39)).toBeUndefined();
    expect(down(x, .63, z - .04, .31)).toBeGreaterThan(.49);
  });
  it('leaves the cup mouth, handle loop and saucer distinct, not one solid cylinder', () => {
    const x = -7, z = 3.68, level = down(x, .67, z, .24)!, lip = down(x + .073, .67, z, .24)!;
    expect(lip - level).toBeGreaterThan(.032);
    expect(cast([x + .097, .525, z - .10], [0, 0, 1], .21)).toBeUndefined();
    expect(down(x - .13, .67, z, .25)).toBeLessThan(level - .045);
  });
  it('replaces the salon fittings per camera, preserving the cup well, lugs, shade apertures and picks', () => {
    const camera = new THREE.PerspectiveCamera(55,16/9,.05,250);
    const original=staticSurfaces.map(m=>m.geometry);
    const stock=furniture.closeStock;
    const changed=()=>staticSurfaces.filter((m,i)=>m.geometry!==original[i]);
    const count=()=>staticSurfaces.reduce((n,m)=>n+(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3,0);
    const distant=count();
    camera.position.set(-7,1.05,3);
    stock.draw(camera,()=>{
      const x=-7,z=3.68;
      expect(changed()).toHaveLength(2);
      expect(count()).toBeGreaterThan(distant+38000);
      expect(count()).toBeLessThan(398000);
      expect(down(x,.66,z,.21)).toBeCloseTo(.529199,5);
      expect(down(x+.073,.66,z,.21)).toBeCloseTo(.5705,3);
      expect(down(x-.13,.66,z,.24)).toBeCloseTo(.461,3);
      expect(cast([x+.097,.525,z-.095],[0,0,1],.19)).toBeUndefined();
      expect(cast([x+.118,.53,z-.095],[0,0,1],.19)).toBeDefined();
      // Looking down into the open shade between harp and upper ring.
      expect(down(-10.67,1.95,6.81,.20)).toBeUndefined();
      expect(down(-10.55,1.95,6.8,.50)).toBeGreaterThan(1.6);
    });
    expect(changed()).toHaveLength(0);
    expect(()=>stock.draw(camera,()=>{throw Error('interrupted inspection');})).toThrow('interrupted');
    expect(changed()).toHaveLength(0);
    camera.position.set(44,1.36,-2);
    stock.draw(camera,()=>expect(changed()).toHaveLength(0));
    expect(count()).toBe(distant);
  });
  it('recedes behind a real masonry arch and keeps its mantel above the opening', () => {
    const chamber = front(-10, 1.225, 1.02, 1.5)!, spring = front(-10 + .89, 1.225, 1.02, 1.5)!;
    expect(chamber).toBeLessThan(-.16); expect(spring - chamber).toBeGreaterThan(.70);
    expect(cast([-10, 1.333, .66], [0, 1, 0], .33)?.point.y).toBeGreaterThan(1.40);
  });
  it('recesses the black centres inside the metal sleeves of the three oven controls', () => {
    for (const [x,y,z,r] of [[-8.503,.789,-7.790,.036],[-7.717,.789,-7.790,.036],[-6.691,1.907,-8.298,.033]]) {
      const face = (dx:number,dy:number) => front(x+dx,y+dy,z+.09,.13,opaque())!;
      expect(face(.012,0)-z).toBeCloseTo(.0275,4);
      expect(face(r*.76,0)-z).toBeCloseTo(.029,4);
      expect(face(0,.35*r)).toBeGreaterThan(face(.012,0));
      expect(face(0,r+.008)-z).toBeCloseTo(.00075,4);
    }
  });
  it('keeps a drawn sink under the live outlet and a deep opaque oven liner behind the glazing', () => {
    const o = VILLA_FAUCET.outlet;
    expect(down(o.x, 1.12, o.z, .38)).toBeCloseTo(VILLA_FAUCET.impactY, 2);
    const rim = down(-5.67 + .390, 1.12, -8.35)!;
    expect(rim).toBeGreaterThan(.986); expect(rim - down(-5.67, 1.12, -8.35)!).toBeGreaterThan(.060);
    const glass = front(-8.11 + .148, .43, -7.59, .67)!, liner = front(-8.11 + .148, .43, -7.59, .67, opaque())!;
    expect(glass - liner).toBeGreaterThan(.19);
    expect(front(-8.11 + .495, .43, -7.59, .5, opaque())! - liner).toBeGreaterThan(.20);
  });
  it.each([[-10.1, 0, -16.9, .64, .70, .94], [-9.0, 0, -16.9, .64, .70, .94], [9.4, 3.6, -8.08, 1.09, .991, .946]])('draws a deep drum and separate projecting gasket at loader x=%s', (x, floor, z, w, d, h) => {
    const y = floor + h * .46, r = Math.min(w * .337, h * .31), start = z + d / 2 + .151;
    const center = front(x, y, start, d + .16, opaque())!, lip = front(x + r * .908, y, start, .4, opaque())!;
    expect(lip - center).toBeGreaterThan(d * .42);
    expect(front(x, y, start, .34)! - center).toBeGreaterThan(d * .40);
  });
  it('slopes the inner tub into a floor beneath the independently visible water', () => {
    const x = 11.4, y = 4.61, z = -4.4, basin = down(x, y, z, 1.2, opaque())!;
    const slope = down(x + .929, y, z, 1.2, opaque())!, rolledLip = down(x + 1.136, y, z, 1.2, opaque())!;
    expect(down(x, y, z)).toBeCloseTo(3.9225, 4);
    expect(slope - basin).toBeGreaterThan(.20); expect(rolledLip - slope).toBeGreaterThan(.20);
    expect(cast([x + 1.16, 3.72, z - .40], [0, 0, 1], .80, opaque())).toBeUndefined();
  });
  it('seats real cones and a deep reflex port in the cinema tower baffle', () => {
    const x = 19.1, z = -17.09, y = .414;
    const center = front(x, y, z, .65)!, roll = front(x + .094, y, z, .65)!;
    expect(roll - center).toBeGreaterThan(.026);
    const mouth = front(x, .16, z, .86)!, baffle = front(x + .082, .16, z, .86)!;
    expect(baffle - mouth).toBeGreaterThan(.115);
  });
  it('passes through the kettlebell handle but not its shoulder; hits the treadmill on the running surface', () => {
    const x = 10.9, y = .213, z = -14.75;
    expect(cast([x, y, z - .17], [0, 0, 1], .34)).toBeUndefined();
    expect(cast([x + .076, y, z - .17], [0, 0, 1], .34)).toBeDefined();
    expect(down(14, .45, -15.52, .36)).toBeGreaterThan(.205);
  });
  it('opens a double-skinned grill dome to expose separate bars over a low firebox', () => {
    const lid = scene.getObjectByName('roof-grill-lid-1')!, z = -6.32;
    const outer = down(10.4, 8.69, z, .72, [lid])!, inner = cast([10.4, 8.095, z], [0, 1, 0], .35, [lid])!.point.y;
    expect(outer - inner).toBeGreaterThan(.008); expect(inner).toBeGreaterThan(8.22);
    furniture.update(0, { ...fireOff, grillLids: [true, false, false] }); scene.updateMatrixWorld(true);
    try {
      expect(down(10.4, 8.69, z, .72, [lid])).toBeUndefined();
      const bar = down(10.4, 8.54, z, 1.05)!, gap = down(10.455, 8.54, z, 1.05)!;
      expect(bar).toBeGreaterThan(8.107); expect(bar - gap).toBeGreaterThan(.18);
    } finally { furniture.update(0, fireOff); scene.updateMatrixWorld(true); }
  });
  it('exposes negative space in the vise throat and the scoop-front stores', () => {
    // The workshop bench and the stockroom moved into the garage's workshop
    // corner, so the vise and the bins are measured where they stand now.
    const x = 34.9 - 1.30, z = -25.35 + .124;
    const jaw1 = down(x, 1.29, z + .024)!, jaw2 = down(x, 1.29, z + .184)!, throat = down(x, 1.29, z + .105)!;
    expect(Math.min(jaw1, jaw2) - throat).toBeGreaterThan(.065);
    const bin = 38.6 + .419, y = .465, frontZ = -25.45 + .37;
    // The back wall has its own pierced hand slot in the middle.
    expect(front(bin, y, frontZ, .68)).toBeUndefined();
    const rear = front(bin + .121, y, frontZ, .68)!, cheek = front(bin + .30, y, frontZ, .40)!;
    expect(cheek - rear).toBeGreaterThan(.31);
  });
  it('wraps a cover around recessed page edges and leaves room beneath the trestle', () => {
    const x = -8.05, z = 3.61;
    const pages = cast([x, .4725, z - .27], [0, 0, 1], .40)!, board = cast([x, .503, z - .27], [0, 0, 1], .40)!;
    expect(pages.point.z - board.point.z).toBeGreaterThan(.008);
    expect((pages.object as THREE.Mesh).material).not.toBe((board.object as THREE.Mesh).material);
    expect(cast([-7.6, .135, 2.825], [0, 0, 1], 1.49)).toBeUndefined();
  });
  it('binds the living rug to separated warp knots and sculpts a crested sling across each pool runner', () => {
    const knotX = -8 + 6.1 * (20.5 / 42 - .5), z = 3.9 - 4.15 / 2 + .040;
    // Test the actual projected ends. Both profiles share one instance
    // transform, separate from the stationary woven panel.
    const warp = scene.getObjectByName('rug/warp')!;
    const surface = [...staticSurfaces, warp];
    const inspect = () => {
      const hit = cast([knotX,.083,z], [0,-1,0], .076, surface)!;
      expect(hit.object).toBeInstanceOf(THREE.InstancedMesh);
      expect(hit.instanceId).toBe(20);
      expect(hit.point.y).toBeGreaterThan(.009);
      expect(down(knotX + .046, .083, z, .076, surface)).toBeUndefined();
    };
    inspect();
    furniture.closeStock.withFine(inspect);
    for (const id of ['lounger-west', 'lounger-east']) {
      const { origin: o } = villaRelaxSeat(id)!;
      const center = down(o.x, .69, o.z + .18, .55)!, rail = down(o.x + .393, .69, o.z + .18, .55)!;
      expect(rail - center).toBeGreaterThan(.027);
      expect(down(o.x, 1.09, o.z + 1.03, .50)! - center).toBeGreaterThan(.38);
    }
  });
  it('opens the robot wash bay behind its ramp and sets rolling tyres lower than the underbody', () => {
    furniture.update(0, fireOff); scene.updateMatrixWorld(true);
    const robot = scene.getObjectByName('robot-vacuum')!, x = robot.position.x, z = robot.position.z;
    const wheel = cast([x + .119, -.036, z - .024], [0, 1, 0], .13, [robot])!.point.y;
    const belly = cast([x + .077, -.036, z + .025], [0, 1, 0], .13, [robot])!.point.y;
    const ramp = down(x + .119, .119, z - .024, .14)!;
    expect(wheel).toBeCloseTo(ramp, 3); expect(wheel).toBeGreaterThan(.025); expect(belly - wheel).toBeGreaterThan(.008);
    const rear = cast([4.45, .101, -7.71], [0, 0, 1], .61)!, cheek = cast([4.45 + .192, .101, -7.71], [0, 0, 1], .61)!;
    expect(rear.point.z - cheek.point.z).toBeGreaterThan(.22);
  });
  it('grows paired leaflets on the floor specimen, broad cane blades in the suite and low flowering tips over the tabletop rim', () => {
    // Connected components are found from the actual triangles in the material
    // batches, not counts supplied by the plant maker. Normalize by pot size.
    const plant = (x: number, y: number, z: number, s: number, colors: number[]) => {
      const parents = new Map<string, string>(), points = new Map<string, THREE.Vector3>();
      const key = (p: THREE.Vector3) => [p.x, p.y, p.z].map(n => Math.round(n * 1e5)).join('/');
      const root = (k: string): string => { const p = parents.get(k); if (!p || p === k) return k; const r = root(p); parents.set(k, r); return r; };
      for (const mesh of [...staticSurfaces,...stillLife()].filter(n => colors.includes((n.material as THREE.MeshStandardMaterial).color.getHex()))) {
        const a = mesh.geometry.getAttribute('position');
        const indices=mesh.geometry.index;
        const vertex=(j:number)=>indices?indices.getX(j):j;
        for (let i = 0; i < (indices?.count??a.count); i += 3) {
          const dy = (a.getY(vertex(i)) - y) / s;
          if (dy < .31 || dy > 1.38 || Math.hypot(a.getX(vertex(i)) - x, a.getZ(vertex(i)) - z) > .57 * s) continue;
          const keys: string[] = [];
          for (let j = i; j < i + 3; j++) {
            const p = new THREE.Vector3((a.getX(vertex(j)) - x) / s, (a.getY(vertex(j)) - y) / s, (a.getZ(vertex(j)) - z) / s), k = key(p);
            if (!points.has(k)) { parents.set(k, k); points.set(k, p); } keys.push(k);
          }
          for (const k of keys.slice(1)) parents.set(root(k), root(keys[0]));
        }
      }
      const parts = new Map<string, THREE.Box3>();
      for (const [k, p] of points) { const r = root(k), b = parts.get(r) ?? new THREE.Box3(); b.expandByPoint(p); parts.set(r, b); }
      return [...parts.values()];
    };
    const green = [0x41684b, 0x7d9854], compound = plant(-3, 0, 7.9, 1.45, green), cane = plant(-14.2, 3.6, 7, 1.30, green);
    const leaflets = compound.filter(b => { const size = b.getSize(new THREE.Vector3()); return Math.max(size.x, size.z) > .09 && size.y < .15; });
    expect(leaflets.length).toBeGreaterThanOrEqual(32);
    expect(cane.filter(b => b.getSize(new THREE.Vector3()).length() > .175).length).toBeGreaterThanOrEqual(6);
    expect(cane.length).toBeLessThan(compound.length * .65);
    const blooms = plant(-7.55, .44, 3.30, .46, [0xe1aa83, 0xede6d4]);
    expect(blooms.length).toBeGreaterThan(5);
    expect(Math.max(...blooms.map(b => b.max.y))).toBeLessThan(.74);
    expect(Math.max(...blooms.map(b => Math.hypot(b.max.x, b.max.z)))).toBeGreaterThan(.32);
    expect(Math.max(...compound.map(b => b.max.y))).toBeGreaterThan(1.09);
  });
  it('provides a swept floor-lamp foot, open shade and undercut privet rather than closed cones or spheres', () => {
    const x = -10.8, z = 6.8;
    expect(down(x + .107, 1.89, z + .02, .60)).toBeUndefined();
    expect(down(x + .264, 1.89, z, .60)).toBeGreaterThan(1.45);
    const hedgeX = VILLA_WEST_WALL.outer - .55, z0 = -12;
    const section = plantSection(staticSurfaces.filter(s => [0x73503b,0x41684b,0x7d9854].includes((s.material as THREE.MeshStandardMaterial).color.getHex())),hedgeX,z0);
    try {
      // Not a single stick below a solid cap: across the heel of the hedge
      // some ankle-height rays see actual stems/shoots, others see daylight.
      let lowHits = 0, crown = 0;
      for (const y of [.097,.140,.203]) for (let j=-6;j<=6;j++) if (plantRay(section,[hedgeX-.70,y,z0+j*.12],[1,0,0],1.4)) lowHits++;
      for (const dx of [-.27,-.13,.012,.16,.29]) for (const dz of [-.59,-.29,.013,.28,.59])
        crown = Math.max(crown,plantRay(section,[hedgeX+dx,1.6,z0+dz],[0,-1,0],1.14)?.point.y ?? 0);
      expect(lowHits).toBeGreaterThanOrEqual(5); expect(lowHits).toBeLessThan(20); expect(crown).toBeGreaterThan(.95);
    } finally { section.forEach(mesh=>mesh.geometry.dispose()); }
  });
});

it('beds all 36 chair glides on the timber or on the installed principal-suite pile, with independent near profiles',()=>{
  const rugs=staticSurfaces.filter(m=>m.material===furniture.sewn);
  const stage=seating();
  const floor=stage.filter(m=>m.name.endsWith('-felt'));
  expect(floor).toHaveLength(2);
  const list=[
    [-9.33,0,-1.72,0],[-7.67,0,-1.72,0],[-9.33,0,-3.88,Math.PI],[-7.67,0,-3.88,Math.PI],
    [-5.85,0,-4.48,0],[-4.55,0,-4.48,0],[12.5,3.6,-15.55,0],[-8.2,3.6,-16.2,0],[-12.2,3.6,4.85,-.75]
  ];
  const volumes=stage.map(m=>m.geometry);
  const inspect=()=>{
    let tested=0;
    for(const [x,y,z,yaw] of list){
      const half=x===-5.85||x===-4.55?[.189,.183]:[.242,.247];
      for(const dx of [-half[0],half[0]])for(const dz of [-half[1],half[1]]){
        const p=new THREE.Vector3(dx,0,dz).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
        // Intersect the underside of the real die, including the protective
        // felt. Use a non-axial sample within its flat 12 mm sole.
        const a=x+p.x+.0013,b=z+p.z+.0007;
        const foot=cast([a,y-.011,b],[0,1,0],.049,floor);
        const landing=down(a,y+.048,b,.068,rugs)??y;
        expect(foot,[a,y,b].join()).toBeDefined();
        const bite=landing-foot!.point.y;
        if(process.env.VILLA_YOKE_STATS)console.info('glide',x,z,a,b,(bite*1000).toFixed(3));
        expect(bite).toBeGreaterThan(-.00003);
        expect(bite).toBeLessThan(.0021);
        tested++;
      }
    }
    expect(tested).toBe(36);
  };
  inspect();furniture.closeStock.withFine(inspect);
  const camera=new THREE.PerspectiveCamera(62,16/9,.03,96);
  for(const [x,y,z]of list){
    camera.position.set(x+.22,y+.98,z+.61);camera.lookAt(x,y+.7,z);camera.updateMatrixWorld();
    furniture.closeStock.draw(camera,()=>{
      for(const [j,m] of stage.entries())expect(m.geometry!==volumes[j]).toBe(m.name.includes(y===0?'-dining-':'-upper-'));
    },1080);
    expect(stage.every((m,i)=>m.geometry===volumes[i])).toBe(true);
  }
});

function bowers(){
  return ['master','guest'].flatMap(room=>['cover','felt','oak','walnut','brass','linen']
    .map(finish=>scene.getObjectByName('joinery/bed-'+room+'-'+finish) as THREE.Mesh));
}
it.each(VILLA_BEDS)('seats all four $id feet on the fitted pile, and the mattress on the slats',bed=>{
  const type=bed.id==='bed-master'?'master':'guest';
  const group=bowers();
  const meshes=group.filter(m=>m.name.includes('-'+type+'-'));
  const stock=group.map(m=>m.geometry);
  const rugs=staticSurfaces.filter(m=>m.material===furniture.sewn);
  const m=new THREE.Matrix4().makeRotationY(bed.yaw).setPosition(bed.origin.x,3.6,bed.origin.z);
  const pads=meshes.filter(g=>g.name.endsWith('-felt'));
  const inspect=()=>{
    expect(meshes.length).toEqual(6);
    expect(meshes.every(g=>g.castShadow&&g.receiveShadow&&g.geometry.userData.villaRigidBatch)).toBe(true);
    for(const side of [-1,1])for(const z of [-1.646,1.62]){
      for(const [a,b] of [[.002,.001],[-.03,0],[.03,0],[0,-.03],[0,.03]]){
        const p=new THREE.Vector3(side*(bed.width/2-.13)+a,0,z+b).applyMatrix4(m);
        const foot=cast([p.x,p.y-.011,p.z],[0,1,0],.063,pads);
        const pile=down(p.x,p.y+.064,p.z,.078,rugs)??p.y;
        expect(foot).toBeDefined();
        const press=pile-foot!.point.y;
        if(process.env.BED_AUDIT)console.info('bed contact',type,side,z,a,b,(press*1000).toFixed(3));
        expect(press).toBeGreaterThanOrEqual(-.000015);
        expect(press).toBeLessThan(.0021);
      }
    }
    for(const side of [-1,1]){
      const cx=side*(bed.width*.5+.55);
      for(const dir of [-1,1])for(const end of [-1,1])for(const [da,db]of [[0,0],[-.017,0],[.017,0],[0,-.017],[0,.017]]){
        const base=new THREE.Vector3(cx+dir*.288+da,0,1.27+end*.257+db).applyMatrix4(m);
        const foot=cast([base.x,base.y-.011,base.z],[0,1,0],.063,pads);
        const pile=down(base.x,base.y+.064,base.z,.078,rugs);
        expect(foot).toBeDefined();expect(pile).toBeDefined();
        const bite=pile!-foot!.point.y;
        if(process.env.BED_AUDIT)console.info('stand contact',type,side,dir,end,(bite*1000).toFixed(3));
        expect(bite).toBeGreaterThan(0);expect(bite).toBeLessThan(.0021);
      }
      const q=new THREE.Vector3(cx+.014,0,1.276).applyMatrix4(m);
      expect(down(q.x,q.y+.716,q.z,.139,meshes)).toBeCloseTo(q.y+.6,5);
    }
    const oak=meshes.filter(g=>g.name.endsWith('-oak'));
    const ticking=matchingCut('ticking');
    for(let i=0;i<10;i++){
      const z=(i-4.5)*.345-.022;
      for(const x of [-.37,.021,.37]){
        const p=new THREE.Vector3(x*bed.width,0,z).applyMatrix4(m);
        const rib=down(p.x,p.y+.516,p.z,.108,oak);
        const underside=cast([p.x,p.y+.395,p.z],[0,1,0],.12,ticking);
        expect(rib).toBeCloseTo(p.y+.437,5);
        expect(underside).toBeDefined();
        expect(underside!.point.y).toBeCloseTo(rib!,5);
      }
    }
    // The back of the moulding, rather than the upholstery, is nearest
    // the partition behind each bed. Include the actual room wall stock.
    const timber=meshes.find(g=>g.name.endsWith('-oak'))!.geometry;
    const bounds=timber.boundingBox!;
    const wall=VILLA_WALL_COLLIDERS.find(w=>w.minY<4.3&&w.maxY>4.3&&w.minX<bounds.min.x&&w.maxX>bounds.max.x&&
      Math.abs((w.minZ+w.maxZ)/2-(type==='master'?0:-9))<.001)!;
    const clearance=type==='master'?bounds.min.z-wall.maxZ:wall.minZ-bounds.max.z;
    expect(clearance).toBeCloseTo(.049,5);
    const linen=meshes.find(g=>g.name.endsWith('-linen'))!.geometry;
    const ids=linen.index!,uv=linen.getAttribute('uv');
    expect(ids).toBeTruthy();
    expect(uv.count).toBeLessThan(.46*ids.count);
    let split=0;
    for(let i=0;i<ids.count;i+=3){
      const at=(j:number)=>clothCutAt(uv.getX(ids.getX(i+j)),uv.getY(ids.getX(i+j)));
      if(at(0)!==at(1)||at(1)!==at(2))split++;
    }
    if(process.env.DUVET_STUDY)console.info('bed stock',type,ids.count/3,uv.count,uv.count/ids.count);
    expect(split).toBe(0);
    const cover=meshes.find(g=>g.name.endsWith('cover'))!.geometry;
    expect(['color','uv','uv1','uv2','uv3'].every(tag=>cover.getAttribute(tag)?.count===cover.getAttribute('position').count)).toBe(true);
  };
  inspect();furniture.closeStock.withFine(inspect);
  const eye=new THREE.PerspectiveCamera(62,16/9,.03,96);
  eye.position.set(.21,1.24,-2.2).applyMatrix4(m);
  eye.lookAt(new THREE.Vector3(0,1.36,1.8).applyMatrix4(m));eye.updateMatrixWorld();
  furniture.closeStock.draw(eye,()=>{
    for(const [j,g] of group.entries())expect(g.geometry!==stock[j]).toBe(meshes.includes(g));
  },1080);
  expect(group.every((g,i)=>g.geometry===stock[i])).toBe(true);
});

it.each(VILLA_BEDS)('keeps all three woven cuts pinned while crossing $id at 1080p and 4K',bed=>{
  const mesh=scene.getObjectByName('joinery/'+bed.id+'-linen') as THREE.Mesh;
  const stock=furniture.closeStock;
  const distant=mesh.geometry;
  const eye=new THREE.PerspectiveCamera(62,16/9,.03,96);
  let close:THREE.BufferGeometry|undefined;
  let limit=0;
  let seat:THREE.Box3|undefined;
  stock.withFine(active=>{
    const change=active.find(item=>item.mesh===mesh)!;
    close=change.near;seat=change.sites![0];limit=change.deviation!;
    expect(limit).toBe(.0042);
    expect(mesh.geometry).toBe(close);
    for(const [key,plane] of Object.entries(distant.attributes))expect(close.getAttribute(key)).toBe(plane);
    const a=distant.index!,b=close.index!,uv=distant.getAttribute('uv');
    const fixed=new Set(['quilt','throw','facing']);
    const woven=(i:number)=>clothCutAt(uv.getX(i),uv.getY(i));
    let pin=0;
    const seen=new Set<string>();
    while(pin<a.count&&fixed.has(woven(a.getX(pin)))){
      seen.add(woven(a.getX(pin)));
      pin++;
    }
    expect(seen).toEqual(fixed);
    expect(pin%3).toBe(0);
    expect(pin).toBeGreaterThan(250000);
    let drift=0;
    for(let i=0;i<pin;i++)if(a.getX(i)!==b.getX(i))drift++;
    for(const idx of [a,b])for(let j=pin;j<idx.count;j+=3)if(fixed.has(woven(idx.getX(j))))drift++;
    expect(drift).toBe(0);
    expect(b.count).toBeGreaterThan(a.count);
    if(process.env.DUVET_STUDY)console.log('pinned',bed.id,pin/3,a.count/3,b.count/3,uv.count);
  });
  const site=seat!,centre=site.getCenter(new THREE.Vector3());
  for(const height of [1080,2160]){
    const metres=height*.5*eye.projectionMatrix.elements[5]*limit;
    for(const delta of [.001,-.001,.001]){
      eye.position.copy(centre);eye.position.z=site.max.z+metres+delta;
      eye.lookAt(centre);eye.updateMatrixWorld();
      stock.draw(eye,()=>expect(mesh.geometry).toBe(delta>0?distant:close!),height);
      expect(mesh.geometry).toBe(distant);
    }
  }
});

it.each(['bench-master','bench-guest-window'])('compresses the actual pile or sits flush on the bare floor at every %s glide',id=>{
  const seat=villaRelaxSeat(id)!,master=id==='bench-master';
  const mark=scene.getObjectByName('relax-seat/'+id)!;
  expect(mark.position.toArray()).toEqual([seat.seat.x,seat.seat.y,seat.seat.z]);
  const support=seating().filter(m=>m.name==='joinery/seats-upper-felt');
  const cushion=seating().filter(m=>m.name==='joinery/seats-upper-cover');
  const rugs=staticSurfaces.filter(m=>m.material===furniture.sewn);
  const welt=scene.getObjectByName('upholstery/cord/'+id) as THREE.Mesh;
  const stitches=scene.getObjectByName('upholstery/stitch/'+id) as THREE.InstancedMesh;
  const inspect=()=>{
    expect(stitches.count).toBeGreaterThan(550);
    expect(welt.material).toBe(furniture.sewn);
    for(const s of [-1,1])for(const t of [-1,1]){
      const cx=seat.origin.x+s*seat.width*.37,cz=seat.origin.z+t*.202;
      for(const [dx,dz] of [[0,0],[.023,0],[-.023,0],[0,.011],[0,-.011]]){
        const x=cx+dx,z=cz+dz,y=seat.origin.y;
        const base=cast([x,y-.012,z],[0,1,0],.06,support);
        const pile=down(x,y+.044,z,.05,rugs);
        expect(base).toBeDefined();
        if(master)expect(pile).toBeDefined();
        else expect(pile).toBeUndefined();
        const bite=(pile??y)-base!.point.y;
        if(process.env.SETTLE_STUDY)console.log('sole',id,x,z,bite*1e3,stitches.count);
        if(master)expect(bite).toBeGreaterThan(.0004);
        else expect(bite).toBeCloseTo(0,6);
        expect(bite).toBeLessThan(.002);
      }
    }
    const top=down(seat.origin.x,seat.origin.y+.63,seat.origin.z,.151,cushion);
    expect(top).toBeGreaterThan(seat.origin.y+.512);
    expect(top).toBeLessThan(seat.origin.y+.535);
  };
  inspect();furniture.closeStock.withFine(inspect);
});
