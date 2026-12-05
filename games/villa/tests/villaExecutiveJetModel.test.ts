import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createVillaExecutiveJetModel } from '../src/villaExecutiveJetModel.js';
import { VILLA_EXECUTIVE_JET as D, VILLA_EXECUTIVE_JET_STEPS as steps, VILLA_EXECUTIVE_JET_GEAR as gear, executiveJetSkinX } from '../src/villaExecutiveJetModelDatums.js';
import { createVillaFlight, villaFlightView, type VillaFlightState } from '../src/villaFlight.js';
import { villaCollides } from '../src/villaWorld.js';

const scene = new THREE.Scene(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
let jet: ReturnType<typeof createVillaExecutiveJetModel>, hull: THREE.Mesh, panes: THREE.Mesh, rig: THREE.SkinnedMesh;
const rest = (): VillaFlightState => ({ ...createVillaFlight('skylark'), x: 0, y: 0, z: 0, groundY: 0, heading: 0, pitch: 0, bank: 0 });
function place(s = rest(), door = 0) { jet.update(s, door, .2, true); scene.updateMatrixWorld(true); rig.skeleton.update(); }
const xyz = (q: { x: number; y: number; z: number }) => V(q.x, q.y, q.z);
function cast(from: THREE.Vector3, dir: THREE.Vector3, max: number, targets: THREE.Object3D[]) {
  return new THREE.Raycaster(from, dir.normalize(), .0001, max).intersectObjects(targets, true);
}
function jointVertices(name: string) {
  const id = rig.skeleton.bones.findIndex(b => b.name === `skylark-${name}`); expect(id, name).toBeGreaterThanOrEqual(0);
  const ids = rig.geometry.getAttribute('skinIndex'), p: THREE.Vector3[] = [];
  for (let i = 0; i < ids.count; i++) if (ids.getX(i) === id) p.push(rig.getVertexPosition(i, V(0, 0, 0)));
  expect(p.length, name).toBeGreaterThan(3); return p;
}
function jointBox(name: string) { return new THREE.Box3().setFromPoints(jointVertices(name)); }
function meshes(node = jet.root) { const out: THREE.Mesh[] = []; node.traverse(o => { if (o instanceof THREE.Mesh) out.push(o); }); return out; }

beforeAll(() => {
  jet = createVillaExecutiveJetModel(scene); hull = jet.root.getObjectByName('skylark-pressure-airframe') as THREE.Mesh;
  panes = jet.root.getObjectByName('skylark-clear-glazing') as THREE.Mesh; rig = jet.root.getObjectByName('skylark-mechanisms') as THREE.SkinnedMesh;
});
afterAll(() => jet.dispose());

describe('original Skylark pressure airframe and mechanisms, actual CPU triangles', () => {
  it('is an 18.70 × 21.40 m low-wing T-tail, three exterior draws, and a furnished interior in the very same aircraft', () => {
    place(); const all = meshes(), exterior = [hull, panes, rig], bounds = new THREE.Box3().setFromObject(hull);
    expect(bounds.min.z).toBeCloseTo(-9.35, 4); expect(bounds.max.z).toBeCloseTo(9.35, 4);
    expect(bounds.max.x - bounds.min.x).toBeCloseTo(21.40, 1); expect(bounds.max.y).toBeGreaterThan(5.75);
    expect(exterior.every(m => m.parent === jet.root)).toBe(true); expect(all.length).toBeGreaterThan(3); expect(all.length).toBeLessThanOrEqual(9);
    const tris = exterior.reduce((sum, m) => sum + m.geometry.index!.count / 3, 0);
    expect(tris).toBeLessThan(35000);
    for (const m of exterior) { expect(m.geometry.groups).toHaveLength(0); expect(Array.isArray(m.material)).toBe(false);
      for (const attr of ['position', 'normal']) expect(Array.from(m.geometry.getAttribute(attr).array).every(Number.isFinite)).toBe(true); }
    expect(hull.material).toBe(rig.material); expect((panes.material as THREE.Material).forceSinglePass).toBe(true);
    expect((panes.material as THREE.Material).depthWrite).toBe(false); expect((panes.material as THREE.Material).opacity).toBeLessThan(.20);
    jet.root.traverse(o => expect(o instanceof THREE.Light || o instanceof THREE.Camera || o instanceof THREE.Sprite).toBe(false));
    expect(rig.skeleton.bones.length).toBeGreaterThanOrEqual(27);
    for (const label of ['port-nacelle', 'starboard-nacelle']) expect(hull.geometry.userData.partRanges[label].triangleCount).toBeGreaterThan(300);
    const rootMats = new Set(all.map(m => m.material)); expect(rootMats.size).toBeLessThanOrEqual(6);
  });

  it('has 14 flush sealed ovals, not painted windows; each actual opening sees the world from inside and the cabin from outside', () => {
    place(); const all = meshes(), other = all.filter(m => m !== panes);
    for (const side of [-1, 1]) for (const z of D.windows.z) {
      for (const [dz, dy] of [[0, 0], [-.14, .073], [.14, -.073]]) {
        const y = D.windows.y + dy, zz = z + dz, nominal = executiveJetSkinX(y, zz);
        const inside = V(side * (nominal - .166), y, zz), dir = V(side, 0, 0);
        const h = cast(inside, dir, 1.26, [panes])[0]; expect(h?.distance, `no pane ${side},${zz}`).toBeCloseTo(.150, 1);
        expect(cast(inside, dir, 1.26, other).length, `opaque inside ${side},${zz}`).toBe(0);
        expect(cast(V(side * (nominal + .60), y, zz), V(-side, 0, 0), .73, other).length, `opaque outside ${side},${zz}`).toBe(0);
      }
      // 4 cm beyond the aperture there is real opaque skin on both faces.
      const y = D.windows.y - D.windows.height / 2 - .045;
      expect(cast(V(side * 1.60, y, z), V(-side, 0, 0), .61, [hull]).length).toBeGreaterThan(0);
      expect(cast(V(side * .85, y, z), V(side, 0, 0), .63, [hull]).length).toBeGreaterThan(0);
    }
  });

  it('does not move a clipped edge off its neighbouring skin chord and expose pinholes between windows', () => {
    place();
    // Actual failing rays from a dense 2400×450 section of the formed side.
    // These fall near window tangents but OUTSIDE both the glazing and gasket.
    const leaks = [[3.55549, 2.265933], [3.665502, 2.281267], [-.788594, 2.376333], [2.133790, 2.382467],
      [3.603444, 2.413133], [3.614727, 2.416200], [3.626010, 2.419267], [-2.833698, 2.422333]];
    for (const sg of [-1, 1]) for (const [z, y] of leaks) {
      const hit = cast(V(sg * 1.7, y, z), V(-sg, 0, 0), .75, [hull, panes])[0];
      expect(hit?.object, `leak at ${sg},${y},${z}`).toBe(hull);
      expect(Math.abs(hit.point.x)).toBeCloseTo(executiveJetSkinX(y, z), 1);
    }
  });

  it('keeps the normal pilot eye and both side views physically behind clear glass with the forward sky and landscape visible', () => {
    const s = rest(); place(s); const eye = xyz(D.eye), actual = villaFlightView(s), other = meshes().filter(m => m !== panes);
    expect(eye.distanceTo(xyz(actual))).toBeLessThan(1e-6);
    for (const [x, y, z] of [[0, Math.tan(D.eye.gaze), -1], [0, 0, -1], [-.15, .115, -1], [.12, .065, -1], [-1, 0, 0], [1, 0, 0]]) {
      const which = `${x},${y},${z}`, dir = V(x, y, z), h = cast(eye, dir, 4.5, [panes]);
      expect(h.length, `missing screen ${which}`).toBeGreaterThan(0);
      expect(cast(eye, dir, 4.5, other).map(v => v.object.name), `opaque ${which}`).toEqual([]);
    }
    for (const z of [-2.12, 1.01]) {
      expect(cast(V(0, 2.72, z), V(0, 1, 0), .70, [hull]).length).toBeGreaterThan(0);
      expect(cast(V(0, 1.80, z), V(0, -1, 0), 1.20, [hull]).length).toBeGreaterThan(0);
    }
    const pfd = xyz(D.pilotPfd), vec = pfd.clone().sub(eye), d = vec.length();
    const face = cast(eye, vec, d + .03, meshes())[0]; expect(face?.object.name).toMatch(/avionics/); expect(face.distance).toBeCloseTo(d, 1);
  });

  it('unplugs first, swings the curved door, and levels every telescoping tread at its declared support position', () => {
    const s = rest(), ray = () => cast(V(-2.25, 2.22, D.door.z), V(1, 0, 0), 1.61, [hull, rig]);
    place(s, 0); expect(ray()[0]?.object).toBe(rig); const shut = jointVertices('entry-door');
    const door = rig.skeleton.bones.find(b => b.name === 'skylark-entry-door')!, link = rig.skeleton.bones.find(b => b.name === 'skylark-rail--1-link-0')!;
    place(s, .075); expect(door.rotation.z).toBe(0); expect(door.position.x).toBeLessThan(D.door.sill.x);
    place(s, .40); expect(door.rotation.z).toBeGreaterThan(.60); expect(link.rotation.z).toBe(0);
    place(s, 1); expect(door.rotation.z).toBeCloseTo(D.door.angle, 6); expect(link.rotation.z).toBeGreaterThan(.80);
    expect(ray()).toHaveLength(0); const open = jointVertices('entry-door');
    expect(Math.max(...open.map((q, i) => q.distanceTo(shut[i])))).toBeGreaterThan(2);
    for (const [i, t] of steps.entries()) {
      const box = jointBox(`tread-${i + 1}`); expect(box.max.y).toBeCloseTo(t.y, 4); expect(box.getCenter(V(0, 0, 0)).x).toBeCloseTo(t.x, 3);
      for (const [dx, dz] of [[0, 0], [.061, .21], [-.061, -.21]]) {
        const from = V(t.x + dx, t.y + .26, t.z + dz);
        const hit = cast(from, V(0, -1, 0), .28, [rig])[0]; expect(hit?.point.y, `tread ${i} @${dx},${dz}`).toBeCloseTo(t.y, 4);
      }
    }
    for (const t of steps.slice(0, 2)) for (const side of [-1, 1]) {
      const support = cast(V(t.x, t.y - .22, t.z + side * .345), V(0, 1, 0), .196, [rig])[0];
      expect(support?.face, `no sliding carriage under ${t.x},${side}`).toBeTruthy();
      const bone = rig.geometry.getAttribute('skinIndex').getX(support.face!.a);
      expect(rig.skeleton.bones[bone].name).toMatch(/stringer/);
    }
    const cabin = meshes().filter(m => ![hull, rig, panes].includes(m));
    expect(cast(V(-2, 2.44, D.door.z), V(1, 0, 0), 1.95, cabin).map(h => h.object.name)).toEqual([]);
  });

  it('keeps contact, intake depth and actual moving surfaces linked to the independent flight state', () => {
    const s = rest(); place(s);
    for (const [i, name] of ['nose-wheel', 'port-main-wheel', 'starboard-main-wheel'].entries()) {
      const box = jointBox(name), centre = box.getCenter(V(0, 0, 0));
      expect(box.min.y).toBeCloseTo(0, 4); expect(box.max.y).toBeCloseTo(gear[i].r * 2, 4);
      expect(centre.x).toBeCloseTo(gear[i].x, 4); expect(centre.z).toBeCloseTo(gear[i].z, 4);
    }
    for (const side of [-1, 1]) {
      const cx = side * 1.89, fan = jointBox(side < 0 ? 'port-fan' : 'starboard-fan');
      expect(fan.min.z).toBeGreaterThan(4.0); expect(fan.max.z).toBeLessThan(4.32); expect(fan.max.x - fan.min.x).toBeGreaterThan(.89);
      expect(cast(V(cx, 2.72, 3.56), V(0, 0, 1), .79, [hull, rig])[0]?.object).toBe(rig);
      expect(cast(V(cx + .495, 2.72, 3.56), V(0, 0, 1), .45, [hull])[0]?.point.z).toBeLessThan(4.01);
    }
    const ids = ['port-fan', 'starboard-fan', 'nose-wheel', 'port-main-wheel', 'starboard-main-wheel', 'port-aileron', 'starboard-aileron', 'port-elevator', 'rudder', 'starboard-flap'];
    const before = ids.map(jointVertices), flight = { ...s, x: 412, y: 95, z: -127, airborne: true, pitch: .16, heading: -.72, bank: .40, speed: 39, steer: .53,
      gearExtension: .33, fanAngle: 1.08, wheelAngle: 1.6, noseWheelAngle: 2.1, stickBank: .63, stickPitch: -.62 };
    place(flight); ids.forEach((id, i) => {const next = jointVertices(id);
      expect(Math.max(...next.map((q, k) => q.distanceTo(before[i][k]))), id).toBeGreaterThan(.012);});
    flight.gearExtension = 0; place(flight);
    const main = jointBox('starboard-main-wheel'), nose = jointBox('nose-wheel');
    expect(main.min.y).toBeGreaterThan(.96); expect(main.max.y).toBeLessThan(D.floorY + .012); expect(main.max.x).toBeLessThan(1.12);
    expect(nose.min.y).toBeGreaterThan(1.35); expect(nose.max.z).toBeLessThan(-6.5);
    expect(jet.root.localToWorld(xyz(D.eye)).distanceTo(xyz(villaFlightView(flight)))).toBeLessThan(1e-6);
  });

  it('keeps the opened stair and standing aisle traversable, closes the actual entrance, and reuses world collider identities after motion', () => {
    const s = createVillaFlight('skylark'), stable = jet.colliders.slice(), collides = (p: {x: number; y: number; z: number}) =>
      villaCollides(jet.root.localToWorld(xyz(p)), jet.colliders, 1.55);
    place(s, 1); expect(collides(D.door.foot)).toBe(false);
    for (const t of steps) expect(collides(t), `step @${t.x},${t.y}`).toBe(false);
    for (const x of [D.door.sill.x, -.63, -.27, 0]) expect(collides({ x, y: D.floorY, z: D.door.z })).toBe(false);
    for (const z of [-4.53, -2.6, -1.4, .5, 2.7, 3.33]) expect(collides({ x: 0, y: D.floorY, z })).toBe(false);
    expect(collides({ x: -1.225, y: D.floorY, z: -.45 })).toBe(true);
    place(s, 0); expect(collides({ x: -1.12, y: D.floorY, z: D.door.z })).toBe(true); expect(collides(D.door.foot)).toBe(false);
    const foot = jet.root.localToWorld(xyz(D.door.foot));
    place({ ...s, x: s.x - 9, y: 87, heading: s.heading + .62, gearExtension: .12, bank: .32 });
    expect(jet.colliders.every((c, i) => c === stable[i] && c.minY > 80)).toBe(true);
    expect(villaCollides(foot, jet.colliders)).toBe(false);
  });

  it('owns GPU resources once per instance; updating never replaces a mesh, material or geometry and disposal unparents the entire jet', () => {
    const host = new THREE.Group(), sample = createVillaExecutiveJetModel(host), registry = meshes(sample.root).map(m => ({ m, g: m.geometry, mat: m.material }));
    const s = rest(); for (let i = 0; i <= 30; i++) { s.heading = i * .013; s.fanAngle += .75; s.gearExtension = i / 30; sample.update(s, 1 - i / 30, i / 30, true); }
    registry.forEach(({ m, g, mat }) => {expect(m.geometry).toBe(g); expect(m.material).toBe(mat);});
    const bones = (sample.root.getObjectByName('skylark-mechanisms') as THREE.SkinnedMesh).skeleton;
    const boneTexture = bones.computeBoneTexture().boneTexture!, release = vi.spyOn(boneTexture, 'dispose');
    const shaders = [...new Set(registry.map(m => m.mat as THREE.Material))].map(m => vi.spyOn(m, 'dispose'));
    const buffers = registry.map(({ g }) => vi.spyOn(g, 'dispose'));
    sample.dispose(); sample.dispose(); expect(host.children).toHaveLength(0);
    [release, ...shaders, ...buffers].forEach(spy => {expect(spy).toHaveBeenCalledTimes(1); spy.mockRestore();});
  });
});
