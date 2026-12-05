import * as THREE from 'three';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createGrandJetCabin, GRAND_JET_CABIN_LAYOUT as layout, grandJetCabinActionAt, stepGrandJetCabinWalk } from '../src/villaGrandJetCabin.js';
import { GRAND_JET_DIGIT_MASKS } from '../src/villaGrandJetCabinAvionics.js';
import { GRAND_JET_CLUB_ROWS, GRAND_JET_CLUB_SEAT_X, GRAND_JET_DISPLAYS } from '../src/villaGrandJetCabinLayout.js';
import { createVillaGrandJetModel, VILLA_GRAND_JET_BUDGET as budget } from '../src/villaGrandJetModel.js';
import { VILLA_GRAND_JET as jet, grandJetSection, grandJetSkinX } from '../src/villaGrandJetModelDatums.js';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The shared flight state shape. The Grand Jet reads only numeric fields. */
const state = () => ({ aircraft: 'skylark', engineSpool: 0, fanAngle: 0, gearExtension: 1, x: 0, y: 0, z: 0, groundY: 0,
  heading: 0, pitch: 0, bank: 0, speed: 0, verticalSpeed: 0, throttle: 0, airborne: false, autopilot: false, phase: 'parked',
  flights: 0, landings: 0, leg: 0, distance: 0, propAngle: 0, wheelAngle: 0, noseWheelAngle: 0, stickPitch: 0, stickBank: 0,
  steer: 0, assist: 'none', trackS: -1, returning: false, dockJoin: false, taxiFromNorth: true, departureHeading: 0,
  airborneSeconds: 0 } as any);
const eye = v(layout.driverEye.x, layout.driverEye.y, layout.driverEye.z);
const mesh = (o: THREE.Object3D, name: string) => o.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
const meshes = (o: THREE.Object3D) => { const m: THREE.Mesh[] = []; o.traverse(s => { if (s instanceof THREE.Mesh) m.push(s); }); return m; };
const cpuRay = (objects: THREE.Object3D[], start: THREE.Vector3, dir: THREE.Vector3, far: number) =>
  new THREE.Raycaster(start, dir.clone().normalize(), .0004, far).intersectObjects(objects, false);
type Field = { key: string; places: number; start: number; screen: number };
/** Independent reader for the seven tube segments that are actually indexed.
 * An unused field, a mirrored digit or a stale draw range fails the decode. */
function decode(o: THREE.Object3D) {
  const g = mesh(o, 'grandjet-avionics-numerals').geometry, idx = g.index!;
  const active = new Set(Array.from(idx.array.slice(0, g.drawRange.count)));
  const decoded: Record<number, Record<string, string>> = { 0: {}, 1: {}, 2: {}, 3: {} };
  for (const f of g.userData.fields as Field[]) {
    let text = '';
    for (let j = 0; j < f.places; j++) {
      let mask = 0;
      for (let s = 0; s < 7; s++) {
        let lit = 0;
        for (let k = 0; k < 6; k++) lit += +active.has(f.start + (7 * j + s) * 6 + k);
        if (lit === 6) mask |= 1 << s; else expect(lit, `segment ${f.key} ${j} ${s}`).toBe(0);
      }
      const digit = (GRAND_JET_DIGIT_MASKS as readonly number[]).indexOf(mask);
      text += digit >= 0 ? String(digit) : ' ';
    }
    decoded[f.screen][f.key] = text.trimStart();
  }
  return decoded;
}
let cabin: ReturnType<typeof createGrandJetCabin>, airframe: ReturnType<typeof createVillaGrandJetModel>;
beforeAll(() => { cabin = createGrandJetCabin(); airframe = createVillaGrandJetModel(new THREE.Group(), state()); });
afterAll(() => { cabin.dispose(); airframe.dispose(); });

describe('Grand Jet cabin: installed geometry, physical apertures and live ink', () => {
  it('keeps every finished vertex inside the pressure body, without a second pane or a new light', () => {
    const list = meshes(cabin.root);
    expect(list).toHaveLength(budget.cabinMeshes);
    let overflow = -Infinity, triangles = 0, vertices = 0, textures = 0;
    for (const m of list) {
      const g = m.geometry, p = g.getAttribute('position'); vertices += p.count;
      triangles += Math.min(g.drawRange.count, g.index?.count ?? p.count) / 3;
      for (const material of Array.isArray(m.material) ? m.material : [m.material]) {
        expect(material.transparent).toBe(false); expect(material.depthTest).toBe(true);
        for (const item of Object.values(material)) if (item instanceof THREE.Texture) textures++;
      }
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = grandJetSection(z);
        overflow = Math.max(overflow, Math.abs(x) - grandJetSkinX(y, z), Math.abs(y - s.cy) - s.ry);
      }
    }
    expect(overflow).toBeLessThan(.0001);
    expect(triangles).toBeLessThanOrEqual(budget.cabinTriangles);
    expect(triangles).toBeLessThan(budget.derivedCabinTriangles);
    expect(textures).toBe(budget.cabinTextures);
    let lamps = 0; cabin.root.traverse(o => { if (o instanceof THREE.Light) lamps++; });
    expect(lamps).toBe(budget.cabinLights);
    expect(vertices).toBeGreaterThan(40000);
  });

  it('supports ordinary feet and a swept shoulder width along the flat carpet and the open vestibule', () => {
    const list = meshes(cabin.root), F = jet.floorY;
    const floorFeet: [number, number][] = [[0, jet.door.z], [0, -6.10], [0, -4.30], [0, -2.20], [0, -.10], [0, 2.00], [0, 4.10]];
    let leastHeadroom = Infinity;
    for (const [x, z] of floorFeet) {
      const support = cpuRay(list, v(x, F + .055, z), v(0, -1, 0), .10)[0];
      expect(support, `carpet at ${x},${z}`).toBeTruthy();
      expect(support.point.y).toBeCloseTo(F, 4);
      const roof = cpuRay(list, v(x, F + 1.51, z), v(0, 1, 0), .60)[0];
      if (Math.abs(x) < .4) { expect(roof).toBeTruthy(); leastHeadroom = Math.min(leastHeadroom, roof.point.y - F); }
      for (const h of [.17, .46, .74, 1.09, 1.44]) for (const side of [-1, 1])
        expect(cpuRay(list, v(x, F + h, z), v(side, 0, 0), layout.walk.bodyRadius), `shoulder blocked at ${x},${h},${z}`).toHaveLength(0);
    }
    expect(leastHeadroom).toBeGreaterThan(1.82);
    // The door and the pilot transfer are unambiguously different actions.
    let p = layout.entry as { x: number; z: number };
    expect(grandJetCabinActionAt(p)).toBeNull();
    for (let i = 0; i < 200; i++) p = stepGrandJetCabinWalk(p, 0, -.075);
    expect(p.z).toBeCloseTo(layout.walk.aisle.minZ, 4);
    expect(grandJetCabinActionAt(p)).toBe('pilot');
    let q = stepGrandJetCabinWalk(layout.entry as { x: number; z: number }, -.56, 0);
    expect(grandJetCabinActionAt(q)).toBe('door');
    q = stepGrandJetCabinWalk(q, 0, -1);
    expect(q.z).toBe(layout.walk.vestibule.minZ); expect(grandJetCabinActionAt(q)).not.toBe('pilot');
    expect(stepGrandJetCabinWalk(q, NaN, 0)).toEqual(q);
    // Even live-stick diagonal input into the club table stays in the union.
    let r = layout.entry as { x: number; z: number };
    for (let i = 0; i < 125; i++) r = stepGrandJetCabinWalk(r, .075, .075);
    expect(r.x).toBeLessThanOrEqual(layout.walk.aisle.maxX);
    expect(r.z).toBeLessThanOrEqual(layout.walk.aisle.maxZ);
  });

  it('uses the installed exterior panes in every punched liner, an open port doorway and no opaque stock on the forward horizon', () => {
    airframe.update(state(), 1, 0);
    const all = meshes(airframe.root), pane = mesh(airframe.root, 'grandjet-clear-glazing');
    expect(pane.material.transparent).toBe(true); expect(pane.material.depthWrite).toBe(false);
    expect(pane.material.opacity).toBeLessThan(.25);
    for (const side of [-1, 1]) for (const z of jet.windows.z) for (const [dz, dy] of [[0, 0], [-.14, .073], [.14, -.073]]) {
      const y = jet.windows.y + dy, nominal = grandJetSkinX(y, z + dz);
      const h = cpuRay(all, v(side * (nominal - .30), y, z + dz), v(side, 0, 0), .90)[0];
      expect(h?.object.name, `side ${side} z${z} ${dz},${dy}`).toBe(pane.name);
    }
    // The port doorway is open: no skin and no leaf across the opening.
    for (const dz of [-.30, 0, .30]) for (const h of [.30, .90, 1.50]) {
      const from = v(jet.door.sill.x + .30, jet.floorY + h, jet.door.z + dz);
      expect(cpuRay(all, from, v(-1, 0, 0), 1.20), `open door ${dz},${h}`).toHaveLength(0);
    }
    // The captain looks out through the port windscreen; the centre post and the
    // crown structure are solid, so the sweep stays on the glazed side.
    for (const yaw of [-.10, -.05, 0]) for (const rise of [-.04, 0, .04]) {
      const hits = cpuRay(all, eye, v(Math.sin(yaw), rise, -Math.cos(yaw)), 8);
      // The first thing the pilot meets is the glazing: nothing opaque stands
      // in front of the forward horizon.
      expect(hits[0]?.object.name, `horizon ${yaw},${rise}`).toBe(pane.name);
    }
  });

  it('seats the club rows facing each other and shows four separate PlaneView displays', () => {
    expect(GRAND_JET_CLUB_ROWS).toHaveLength(4);
    expect(GRAND_JET_DISPLAYS).toHaveLength(4);
    expect(new Set(GRAND_JET_DISPLAYS.map(d => d.id)).size).toBe(4);
    // Rows pair off: two facing pairs, not four seats looking the same way.
    for (const [a, b] of [[0, 1], [2, 3]] as const) {
      expect(GRAND_JET_CLUB_ROWS[a].facing).toBe(-GRAND_JET_CLUB_ROWS[b].facing);
      expect(Math.abs(GRAND_JET_CLUB_ROWS[a].z - GRAND_JET_CLUB_ROWS[b].z)).toBeCloseTo(2, 3);
    }
    // Every PlaneView display carries its own printed face, at its own station.
    const print = mesh(cabin.root, 'grandjet-avionics-print').geometry.userData.cabinSections as { name: string; count: number }[];
    for (const display of GRAND_JET_DISPLAYS) {
      const part = print.find(p => p.name === display.id);
      expect(part, `no printed face for ${display.id}`).toBeTruthy();
      expect(part!.count).toBeGreaterThan(100);
      expect(display.width).toBeCloseTo(.286, 3); expect(display.height).toBeCloseTo(.215, 3);
    }
    const lining = mesh(cabin.root, 'grandjet-cabin-lining-and-seats');
    for (const row of GRAND_JET_CLUB_ROWS) for (const side of [-1, 1]) {
      const hit = cpuRay([lining], v(side * GRAND_JET_CLUB_SEAT_X, jet.floorY + .86, row.z + row.facing * .72), v(0, 0, -row.facing), 1.10)[0];
      expect(hit, `no seat in front of row ${row.z}`).toBeTruthy();
      const colour = lining.geometry.getAttribute('color');
      expect(colour.getX(hit!.face!.a)).toBeGreaterThan(.45);
    }
  });

  it('reads the real controller from the lit segments and moves the attitude ink with the state', () => {
    const s = { x: 650, y: 83, z: -44, groundY: 1, heading: 1.507, speed: 42, pitch: 0, bank: 0 } as any;
    cabin.update(s, 0);
    const expected = { knots: String(Math.round(42 * 3600 / 1852)), aglFeet: String(Math.round((83 - 1) / .3048)),
      heading: String(Math.round(1.507 * 180 / Math.PI)).padStart(3, '0') };
    expect(decode(cabin.root)[0]).toEqual(expected);
    expect(decode(cabin.root)[3]).toEqual(expected);
    expect(decode(cabin.root)[1].heading).toBe(expected.heading);
    expect(decode(cabin.root)[2].heading).toBe(expected.heading);
    // The numerals are indexed, not re-uploaded, when only the light changes.
    const dynamic = mesh(cabin.root, 'grandjet-avionics-numerals').geometry, version = dynamic.index!.version;
    cabin.update(s, 1); expect(dynamic.index!.version).toBe(version);
    // A different state changes the lit digits.
    cabin.update({ ...s, speed: 88 * 1852 / 3600, y: 888 * .3048 + 1, heading: -72 * Math.PI / 180 });
    expect(decode(cabin.root)[0]).toEqual({ knots: '88', aglFeet: '888', heading: '288' });
    // The attitude ink follows pitch and bank inside the display rectangle.
    const director = mesh(cabin.root, 'grandjet-avionics-flight-director').geometry.getAttribute('position');
    cabin.update({ ...s, pitch: 0, bank: 0 }); const level = Array.from(director.array);
    cabin.update({ ...s, pitch: .12, bank: .24 }); const moved = Array.from(director.array);
    expect(moved.some((value, i) => Math.abs(value - level[i]) > 1e-6)).toBe(true);
    for (let i = 0; i < moved.length; i += 3) {
      const onSomeDisplay = GRAND_JET_DISPLAYS.some(d => Math.abs(moved[i] - d.x) <= d.width / 2 + .002 &&
        Math.abs(moved[i + 1] - d.y) <= d.height / 2 + .002);
      expect(onSomeDisplay, `ink outside every display at ${moved[i]},${moved[i + 1]}`).toBe(true);
    }
  });

  it('keeps independent instruments and releases each instance-owned buffer and material just once', () => {
    const a = createGrandJetCabin(), b = createGrandJetCabin();
    const g = mesh(a.root, 'grandjet-avionics-numerals').geometry, idx = g.index!, pos = g.getAttribute('position') as THREE.BufferAttribute;
    const fixedVersion = pos.version, oldIndices = idx.array, oldPositions = pos.array;
    const resources = new Map<THREE.EventDispatcher, number>();
    for (const m of meshes(a.root)) for (const r of [m.geometry, m.material as THREE.Material]) {
      if (resources.has(r)) continue; resources.set(r, 0); r.addEventListener('dispose', () => resources.set(r, resources.get(r)! + 1));
    }
    a.update({ x: 0, z: 0, y: 0, groundY: 0, speed: 28.2, heading: -.55, pitch: 0, bank: 0 } as any, 0);
    const version = idx.version;
    a.update({ x: 0, z: 0, y: 0, groundY: 0, speed: 28.2, heading: -.55, pitch: 0, bank: 0 } as any, 1);
    expect(idx.version).toBe(version); expect(pos.version).toBe(fixedVersion);
    expect(idx.array).toBe(oldIndices); expect(pos.array).toBe(oldPositions);
    expect(mesh(b.root, 'grandjet-avionics-numerals').geometry).not.toBe(g);
    a.dispose(); a.dispose(); expect(a.root.parent).toBeNull(); expect(a.root.children).toHaveLength(0);
    expect([...resources.values()]).toEqual(Array(resources.size).fill(1));
    expect(() => a.update({ x: 0, z: 0, y: 0, groundY: 0, speed: 0, heading: 0, pitch: 0, bank: 0 } as any, 0)).not.toThrow();
    b.dispose();
  });
});
