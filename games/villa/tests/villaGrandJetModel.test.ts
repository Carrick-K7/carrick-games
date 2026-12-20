import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createVillaGrandJetModel, VILLA_GRAND_JET_BUDGET as budget } from '../src/villaGrandJetModel.js';
import { VILLA_GRAND_JET as D, VILLA_GRAND_JET_STEPS as steps, VILLA_GRAND_JET_GEAR as gear, grandJetSkinX } from '../src/villaGrandJetModelDatums.js';
import { createVillaFlight, type VillaFlightState } from '../src/villaFlight.js';
import { villaCollides } from '../src/villaWorld.js';

const scene = new THREE.Scene(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
let jet: ReturnType<typeof createVillaGrandJetModel>, hull: THREE.Mesh, panes: THREE.Mesh, rig: THREE.SkinnedMesh;
/** The Grand Jet reads only numeric fields, so the shared state shape is the
 * contract. The aircraft tag is the caller's business and is never read. */
const rest = (): VillaFlightState => ({ ...createVillaFlight('skylark'), x: 0, y: 0, z: 0, groundY: 0, heading: 0, pitch: 0, bank: 0 });
function place(s = rest(), door = 0) { jet.update(s, door, .2, true); scene.updateMatrixWorld(true); rig.skeleton.update(); }
function cast(from: THREE.Vector3, dir: THREE.Vector3, max: number, targets: THREE.Object3D[]) {
  return new THREE.Raycaster(from, dir.clone().normalize(), .0004, max).intersectObjects(targets, true);
}
function jointVertices(name: string) {
  const id = rig.skeleton.bones.findIndex(b => b.name === `grandjet-${name}`);
  expect(id, name).toBeGreaterThanOrEqual(0);
  const ids = rig.geometry.getAttribute('skinIndex'), p: THREE.Vector3[] = [];
  for (let i = 0; i < ids.count; i++) if (ids.getX(i) === id) p.push(rig.getVertexPosition(i, V(0, 0, 0)));
  expect(p.length, name).toBeGreaterThan(3);
  return p;
}
function jointBox(name: string) { return new THREE.Box3().setFromPoints(jointVertices(name)); }
function meshes(node = jet.root) { const out: THREE.Mesh[] = []; node.traverse(o => { if (o instanceof THREE.Mesh) out.push(o); }); return out; }

beforeAll(() => {
  jet = createVillaGrandJetModel(scene, rest());
  hull = jet.root.getObjectByName('grandjet-pressure-airframe') as THREE.Mesh;
  panes = jet.root.getObjectByName('grandjet-clear-glazing') as THREE.Mesh;
  rig = jet.root.getObjectByName('grandjet-mechanisms') as THREE.SkinnedMesh;
});
afterAll(() => jet.dispose());

describe('Grand Jet pressure airframe and mechanisms, actual CPU triangles', () => {
  it('is a 33.48 x 31.39 m large-cabin jet with three exterior draws inside the derived triangle budget', () => {
    place(); const all = meshes(), exterior = [hull, panes, rig], bounds = new THREE.Box3().setFromObject(hull);
    expect(bounds.min.z).toBeCloseTo(D.noseZ, 3); expect(bounds.max.z).toBeCloseTo(D.tailZ, 3);
    expect(bounds.max.x - bounds.min.x).toBeCloseTo(D.halfSpan * 2, 1);
    expect(bounds.max.y).toBeCloseTo(7.75, 2);
    expect(exterior.every(m => m.parent === jet.root)).toBe(true);
    expect(all.length).toBeLessThanOrEqual(budget.shellMeshes);
    const tris = exterior.reduce((sum, m) => sum + m.geometry.index!.count / 3, 0);
    expect(tris).toBeLessThanOrEqual(budget.shellTriangles);
    expect(tris).toBeLessThan(budget.derivedShellTriangles);
    for (const m of exterior) { expect(m.geometry.groups).toHaveLength(0); expect(Array.isArray(m.material)).toBe(false);
      for (const attr of ['position', 'normal']) expect(Array.from(m.geometry.getAttribute(attr).array).every(Number.isFinite)).toBe(true); }
    expect(hull.material).toBe(rig.material); expect((panes.material as THREE.Material).forceSinglePass).toBe(true);
    expect((panes.material as THREE.Material).depthWrite).toBe(false); expect((panes.material as THREE.Material).opacity).toBeLessThan(.20);
    expect(new Set(all.map(m => m.material)).size).toBeLessThanOrEqual(budget.shellMaterials);
    let textures = 0;
    for (const m of all) for (const material of Array.isArray(m.material) ? m.material : [m.material])
      for (const item of Object.values(material)) if (item instanceof THREE.Texture) textures++;
    expect(textures).toBe(budget.shellTextures);
    jet.root.traverse(o => expect(o instanceof THREE.Light || o instanceof THREE.Camera || o instanceof THREE.Sprite).toBe(false));
    expect(rig.skeleton.bones.length).toBeGreaterThanOrEqual(38);
    // A bone name is global to a skeleton: this aircraft owns its own namespace.
    expect(rig.skeleton.bones.every(b => b.name.startsWith('grandjet-'))).toBe(true);
    for (const label of ['port-nacelle', 'starboard-nacelle'])
      expect(hull.geometry.userData.partRanges[label].triangleCount).toBeGreaterThan(300);
  });

  it('has twenty flush sealed ovals, ten a side, that are real openings on both faces', () => {
    place(); const all = meshes(), other = all.filter(m => m !== panes);
    expect(D.windows.z).toHaveLength(10);
    expect(D.windows.width).toBeCloseTo(.7137, 4); expect(D.windows.height).toBeCloseTo(.5232, 4);
    for (const side of [-1, 1]) for (const z of D.windows.z) {
      for (const [dz, dy] of [[0, 0], [-.14, .073], [.14, -.073]]) {
        const y = D.windows.y + dy, zz = z + dz, nominal = grandJetSkinX(y, zz);
        const inside = V(side * (nominal - .30), y, zz), dir = V(side, 0, 0);
        const h = cast(inside, dir, .90, [panes])[0];
        expect(h?.object, `no pane ${side},${zz}`).toBe(panes);
        expect(h!.distance).toBeGreaterThan(.15); expect(h!.distance).toBeLessThan(.40);
        expect(cast(inside, dir, .90, other).length, `opaque inside ${side},${zz}`).toBe(0);
        const out = cast(V(side * (nominal + .60), y, zz), V(-side, 0, 0), 1.30, [panes])[0];
        expect(out?.object, `no outer pane ${side},${zz}`).toBe(panes);
      }
      // Four centimetres beyond the aperture there is real opaque skin on both faces.
      const y = D.windows.y - D.windows.height / 2 - .045;
      expect(cast(V(side * 1.60, y, z), V(-side, 0, 0), .61, [hull]).length).toBeGreaterThan(0);
      expect(cast(V(side * .85, y, z), V(side, 0, 0), .68, [hull]).length).toBeGreaterThan(0);
    }
  });

  it('keeps the pilot eye behind clear glass with the forward horizon visible and no opaque stock in the way', () => {
    place(); const eye = V(D.eye.x, D.eye.y, D.eye.z), other = meshes().filter(m => m !== panes);
    for (const [x, y] of [[0, 0], [-.20, 0]] as [number, number][]) {
      const dir = V(x, y, -1), which = `${x},${y}`;
      expect(cast(eye, dir, 6, [panes]).length, `missing screen ${which}`).toBeGreaterThan(0);
      expect(cast(eye, dir, 6, other).map(v => v.object.name), `opaque ${which}`).toEqual([]);
    }
    // The published pilot PFD station is inside the pressure body and no
    // opaque AIRFRAME stock stands between the eye and the panel.
    const pfd = V(D.pilotPfd.x, D.pilotPfd.y, D.pilotPfd.z), vec = pfd.clone().sub(eye), d = vec.length();
    expect(cast(eye, vec, d + .03, [hull, rig]).length, 'opaque airframe stock in front of the PFD').toBe(0);
    expect(d).toBeGreaterThan(.5); expect(d).toBeLessThan(1.6);
  });

  it('unplugs first, swings the curved door open and levels every telescoping tread at its published position', () => {
    const s = rest();
    place(s, 0); const door = rig.skeleton.bones.find(b => b.name === 'grandjet-entry-door')!;
    expect(door.rotation.z).toBe(0);
    place(s, .40); expect(door.rotation.z).toBeGreaterThan(.60);
    place(s, 1); expect(door.rotation.z).toBeCloseTo(D.door.angle, 6);
    // The doorway is genuinely open: no skin and no leaf across the opening.
    for (const [dy, dz] of [[0, 0], [.30, 0], [-.30, 0], [0, .25], [0, -.25], [.60, 0]]) {
      const from = V(D.door.sill.x + .30, D.floorY + .90 + dy, D.door.z + dz);
      expect(cast(from, V(-1, 0, 0), 2.4, meshes()).length, `door blocked at ${dy},${dz}`).toBe(0);
    }
    for (const [i, t] of steps.entries()) {
      const box = jointBox(`tread-${i + 1}`);
      expect(box.max.y).toBeCloseTo(t.y, 4);
      expect(box.getCenter(V(0, 0, 0)).x).toBeCloseTo(t.x, 3);
    }
  });

  it('keeps three wheels on the contact plane when down and stows them between the belly and the floor when up', () => {
    const s = rest(); place(s);
    for (const [i, name] of ['nose-wheel', 'port-main-wheel', 'starboard-main-wheel'].entries()) {
      const box = jointBox(name), centre = box.getCenter(V(0, 0, 0));
      expect(box.min.y).toBeCloseTo(0, 4); expect(box.max.y).toBeCloseTo(gear[i].r * 2, 4);
      expect(centre.x).toBeCloseTo(gear[i].x, 4); expect(centre.z).toBeCloseTo(gear[i].z, 4);
    }
    place({ ...s, gearExtension: 0 });
    for (const name of ['nose-wheel', 'port-main-wheel', 'starboard-main-wheel']) {
      const box = jointBox(name);
      expect(box.min.y, name).toBeGreaterThan(.99);
      expect(box.max.y, name).toBeLessThan(D.floorY + .012);
    }
    expect(jointBox('nose-wheel').max.z).toBeLessThan(-8.0);
    // The main gear is folded inboard as well as up, so the tyre is clear of the belly skin.
    expect(Math.abs(jointBox('starboard-main-wheel').max.x)).toBeLessThan(1.10);
  });

  it('drives every moving surface from the independent flight state and never from a built-in aircraft', () => {
    const s = rest(); place(s);
    const ids = ['port-fan', 'starboard-fan', 'nose-wheel', 'port-main-wheel', 'starboard-main-wheel',
      'port-aileron', 'starboard-aileron', 'port-elevator', 'starboard-elevator', 'rudder', 'port-flap', 'starboard-flap'];
    const before = ids.map(jointVertices);
    const flight: VillaFlightState = { ...s, x: 412, y: 95, z: -127, airborne: true, pitch: .16, heading: -.72, bank: .40,
      speed: 39, steer: .53, gearExtension: .33, fanAngle: 1.08, wheelAngle: 1.6, noseWheelAngle: 2.1, stickBank: .63, stickPitch: -.62 };
    place(flight);
    ids.forEach((id, i) => { const next = jointVertices(id);
      expect(Math.max(...next.map((q, k) => q.distanceTo(before[i][k]))), id).toBeGreaterThan(.012); });
    expect(jet.root.position.x).toBeCloseTo(flight.x, 6);
    expect(jet.root.rotation.x).toBeCloseTo(flight.pitch, 6);
    expect(jet.root.rotation.y).toBeCloseTo(-flight.heading, 6);
    expect(jet.root.rotation.z).toBeCloseTo(-flight.bank, 6);
    // The flap travel follows the airspeed, not a fixed step.
    const flap = () => rig.skeleton.bones.find(b => b.name === 'grandjet-port-flap')!.quaternion.angleTo(new THREE.Quaternion());
    place({ ...flight, speed: 0 }); const slow = flap();
    place({ ...flight, speed: 60 }); const fast = flap();
    expect(slow).toBeCloseTo(0, 6); expect(fast).toBeGreaterThan(slow);
  });

  it('keeps the boarding stair and the standing aisle traversable, closes the actual entrance and reuses the world collider identities', () => {
    const s = createVillaFlight('skylark'), stable = jet.colliders.slice();
    const collides = (p: { x: number; y: number; z: number }) =>
      villaCollides(jet.root.localToWorld(V(p.x, p.y, p.z)), jet.colliders, 1.55);
    place(s, 1);
    expect(collides(D.door.foot)).toBe(false);
    for (const t of steps) expect(collides(t), `step @${t.x},${t.y}`).toBe(false);
    for (const x of [D.door.sill.x, -.63, -.27, 0]) expect(collides({ x, y: D.floorY, z: D.door.z })).toBe(false);
    for (const z of [-6.10, -4.30, -2.20, -.10, 2.00, 4.10]) expect(collides({ x: 0, y: D.floorY, z })).toBe(false);
    place(s, 0);
    expect(collides({ x: D.door.sill.x + .10, y: D.floorY, z: D.door.z })).toBe(true);
    expect(collides(D.door.foot)).toBe(false);
    const foot = jet.root.localToWorld(V(D.door.foot.x, D.door.foot.y, D.door.foot.z));
    place({ ...s, x: s.x - 9, y: 87, heading: s.heading + .62, gearExtension: .12, bank: .32 });
    expect(jet.colliders.every((c, i) => c === stable[i] && c.minY > 80)).toBe(true);
    expect(villaCollides(foot, jet.colliders)).toBe(false);
  });

  it('owns GPU resources once per instance; updating never replaces a mesh, material or geometry and disposal unparents the whole aircraft', () => {
    const host = new THREE.Group(), sample = createVillaGrandJetModel(host, rest());
    const registry = meshes(sample.root).map(m => ({ m, g: m.geometry, mat: m.material }));
    const s = rest();
    for (let i = 0; i <= 30; i++) { s.heading = i * .013; s.fanAngle += .75; s.gearExtension = i / 30; sample.update(s, 1 - i / 30, i / 30, true); }
    registry.forEach(({ m, g, mat }) => { expect(m.geometry).toBe(g); expect(m.material).toBe(mat); });
    const bones = (sample.root.getObjectByName('grandjet-mechanisms') as THREE.SkinnedMesh).skeleton;
    const boneTexture = bones.computeBoneTexture().boneTexture!, release = vi.spyOn(boneTexture, 'dispose');
    const shaders = [...new Set(registry.map(m => m.mat as THREE.Material))].map(m => vi.spyOn(m, 'dispose'));
    const buffers = registry.map(({ g }) => vi.spyOn(g, 'dispose'));
    sample.dispose(); sample.dispose(); expect(host.children).toHaveLength(0);
    [release, ...shaders, ...buffers].forEach(spy => { expect(spy).toHaveBeenCalledTimes(1); spy.mockRestore(); });
    expect(() => sample.update(s, 0)).not.toThrow();
  });
});
