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
    const floorFeet: [number, number][] = [[0, jet.door.z], [0, -6.10], [0, -4.30], [0, -2.20], [.169, -.10], [.169, 2.00], [.169, 4.10],[0,5.45],[0,6.7]];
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
    expect(r.x).toBeLessThanOrEqual(.169+.069);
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
    // The captain looks out through the port windscreen; the sweep stays on
    // the glazed side.
    for (const yaw of [-.10, -.05, 0]) for (const rise of [-.04, 0, .04]) {
      const hits = cpuRay(all, eye, v(Math.sin(yaw), rise, -Math.cos(yaw)), 8);
      // The first thing the pilot meets is the glazing: nothing opaque stands
      // in front of the forward horizon.
      expect(hits[0]?.object.name, `horizon ${yaw},${rise}`).toBe(pane.name);
    }
  });

  it('keeps the forward horizon clear, the centre strip narrow and the roof off the glass', () => {
    airframe.update(state(), 1, 0);
    const all = meshes(airframe.root), pane = mesh(airframe.root, 'grandjet-clear-glazing');
    // 1. The heading sweep. The centre line of the runway and five degrees
    //    either side of it, level and on the pilot's own sight line, must all
    //    leave the aircraft through the windscreen.
    const gaze = Math.tan(layout.driverEye.gaze);
    for (const yaw of [-10, -5, 0, 5, 10]) for (const rise of [0, gaze]) {
      const dir = v(Math.sin(yaw * Math.PI / 180), rise, -Math.cos(yaw * Math.PI / 180));
      const hit = cpuRay(all, eye, dir, 8)[0];
      expect(hit?.object.name, `forward ${yaw}deg rise ${rise}`).toBe(pane.name);
      expect(hit.distance, `forward ${yaw}deg reach`).toBeLessThan(3.6);
    }
    const main: readonly (readonly [number, number])[] = jet.flightPanes[0].outline;
    const z0 = Math.min(...main.map(p => p[0])), z1 = Math.max(...main.map(p => p[0]));
    // The screen opening in (station, meridian) space, wound counter clockwise.
    const inOpening = (z: number, t: number) => {
      for (let i = 0; i < main.length; i++) {
        const a = main[i], b = main[(i + 1) % main.length];
        if ((b[0] - a[0]) * (t - a[1]) - (b[1] - a[1]) * (z - a[0]) < -1e-9) return false;
      }
      return true;
    };
    // 2. No cabin geometry may reach into the screen opening. A cabin vertex
    //    that lands inside the opening would hang in the pilot's view.
    for (const m of meshes(cabin.root)) {
      const p = m.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i), s = grandJetSection(z);
        const t = Math.asin(Math.max(-1, Math.min(1, (p.getY(i) - s.cy) / s.ry)));
        expect(inOpening(z, t), `cabin geometry inside the screen at ${p.getX(i)},${p.getY(i)},${z}`).toBe(false);
      }
    }
    // 3. The opening is glazed all round. The sample is taken on the skin
    //    itself, not on the shell mesh: a vertex of the shell sits on the
    //    chord between two frames, and a ray aimed at it can slip through the
    //    pinprick between two cells.
    let sampled = 0, step = 0, highest = -Infinity;
    for (let z = z0 + .02; z < z1 - .02; z += .1) for (let t = .40; t < 1.55; t += .05) {
      if (!inOpening(z, t)) continue;
      const s = grandJetSection(z);
      for (const side of [-1, 1]) {
        const p = v(side * s.rx * Math.cos(t), s.cy + s.ry * Math.sin(t), z);
        const flat = Math.hypot(p.x - eye.x, p.z - eye.z);
        highest = Math.max(highest, Math.atan2(p.y - eye.y, flat) * 180 / Math.PI);
        if (p.y <= eye.y || step++ % 3) continue;
        const hit = cpuRay(all, eye, p.clone().sub(eye).normalize(), 8)[0];
        expect(hit, `no hit toward the glass at ${p.x},${p.y},${p.z}`).toBeTruthy();
        expect(['grandjet-clear-glazing', 'grandjet-pressure-airframe'],
          `something in front of the glass at ${p.x},${p.y},${p.z}`).toContain(hit!.object.name);
        sampled++;
      }
    }
    expect(sampled).toBeGreaterThan(40);
    // 3. The roof line of the screen may not fall below the 22 per cent mark
    //    of a 1280 x 800 picture with a 68 degree vertical field.
    const frameTop = layout.driverEye.gaze * 180 / Math.PI + layout.driverEye.fov / 2;
    expect(highest, 'top of the screen').toBeGreaterThan(frameTop - .22 * layout.driverEye.fov);
    // 4. The solid strip between the two halves of the screen is the only
    //    thing the pilot cannot see through. Its inboard edge is the upper
    //    edge of the opening, and the strip is widest at its aft end.
    let edge = 0;
    for (let i = 0; i < main.length; i++) {
      const a = main[i], b = main[(i + 1) % main.length];
      if (a[1] > 1.4 && b[1] > 1.4) edge = i;
    }
    const ea = main[edge], eb = main[(edge + 1) % main.length];
    let half = 0, at = 0, meridian = 0;
    for (let k = 0; k <= 10; k++) {
      const f = k / 10, z = ea[0] + (eb[0] - ea[0]) * f, t = ea[1] + (eb[1] - ea[1]) * f;
      const w = grandJetSection(z).rx * Math.cos(t);
      if (w > half) { half = w; at = z; meridian = t; }
    }
    expect(half, 'no centre strip found').toBeGreaterThan(0);
    const d = Math.abs(at - eye.z), off = Math.abs(eye.x);
    const span = (Math.atan((off + half) / d) - Math.atan((off - half) / d)) * 180 / Math.PI;
    expect(span, 'centre strip angular width').toBeLessThanOrEqual(3);
    // The strip is really solid in the built shell: the pilot cannot see
    // through the middle of it.
    const s = grandJetSection(at);
    const middle = v(-s.rx * Math.cos(meridian + .01), s.cy + s.ry * Math.sin(meridian + .01), at);
    const stripHit = cpuRay(all, eye, middle.clone().sub(eye).normalize(), 8)[0];
    expect(stripHit?.object.name, 'the centre strip is not solid').not.toBe(pane.name);
    // 5. The pilot's own side light is open. Looking straight to port the
    //    first thing met is the quarter light, not a wall of cabin lining.
    for (const rise of [-.04, 0, .04]) {
      const hit = cpuRay(all, eye, v(-1, rise, 0), 2.0)[0];
      expect(hit?.object.name, `port quarter light rise ${rise}`).toBe(pane.name);
    }
  });

  it('seats the club rows facing each other and shows four separate PlaneView displays', () => {
    expect(GRAND_JET_CLUB_ROWS).toHaveLength(2);
    expect(GRAND_JET_DISPLAYS).toHaveLength(4);
    expect(new Set(GRAND_JET_DISPLAYS.map(d => d.id)).size).toBe(4);
    // Rows pair off: two facing pairs, not four seats looking the same way.
    for (const [a, b] of [[0, 1]] as const) {
      expect(GRAND_JET_CLUB_ROWS[a].facing).toBe(-GRAND_JET_CLUB_ROWS[b].facing);
      expect(Math.abs(GRAND_JET_CLUB_ROWS[a].z - GRAND_JET_CLUB_ROWS[b].z)).toBeCloseTo(1.77, 3);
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
