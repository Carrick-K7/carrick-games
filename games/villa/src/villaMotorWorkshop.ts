import * as THREE from 'three';
import { IndexedFittingBuilder, cabinetPull, formedTube, panel, surround, vessel } from './villaFittingGeometry.js';
import { villaMaterial } from './villaModel.js';
import { VILLA_GARAGE_EXTENT as g } from './villaEstateLayout.js';
import { NatureMesh } from './villaNatureGeometry.js';
import { timberMember } from './villaOutdoorJoinery.js';
import { turnedSection, type P2 } from './villaVehicleSections.js';

// Forging dies in mm. Rebuild offline with assets-sources/prepare_villa_spanner.py.
const wrench: P2[] = [
  [17.68,-17.68], [21.65,-12.5], [24.15,-6.47], [25,0], [24.15,6.47], [21.65,12.5],
  [17.68,17.68], [12.5,21.65], [6.47,24.15], [0,25], [-6.47,24.15], [-12.5,21.65],
  [-17.68,17.68], [-21.65,12.5], [-24.15,6.47], [-25,0], [-24.15,-6.47], [-21.65,-12.5],
  [-17.68,-17.68], [-12.69,-24.78], [-10.54,-33.26], [-10,-42], [-11,-225], [-14.8,-238.28],
  [-21.45,-250.48], [-29.07,-262.12], [-31.63,-272.22], [-31.48,-282.62], [-27.56,-292.22], [-20.35,-299.71],
  [-11.36,-305], [-7.95,-303.05], [-15.98,-273.1], [-12.51,-265.96], [5.85,-261.05], [13.39,-265.24],
  [21.15,-294.21], [24.37,-295.42], [30.1,-288.47], [33.86,-280.32], [34.36,-271.38], [31.38,-262.92],
  [26.13,-255.61], [18.56,-246.68], [12.88,-236.47], [11,-225], [10,-42], [10.54,-33.26],
  [12.69,-24.78]
];
const socket: P2[] = [
  [17.55,0], [15.2,4.07], [15.2,8.78], [11.13,11.13], [8.78,15.2], [4.07,15.2],
  [0,17.55], [-4.07,15.2], [-8.78,15.2], [-11.13,11.13], [-15.2,8.78], [-15.2,4.07],
  [-17.55,0], [-15.2,-4.07], [-15.2,-8.78], [-11.13,-11.13], [-8.78,-15.2], [-4.07,-15.2],
  [0,-17.55], [4.07,-15.2], [8.78,-15.2], [11.13,-11.13], [15.2,-8.78], [15.2,-4.07]
];

/** The shader sees the repeating punched sheet as a finish; the nine tools,
 * sockets, hangers and the gap to the steel backboard are solid geometry. */
function perforations() {
  const size = 32, data = new Uint8Array(4 * size * size);
  for (let i = 0; i < size * size; i++) {
    const x = i % size - 15.5, y = Math.floor(i / size) - 15.5;
    const r = Math.hypot(x, y), v = r < 2.8 ? 7 : r < 4 ? (y > 0 ? 28 : 104) : 44;
    data.set([v, v + 6, v + 7, 255], i * 4);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipMapLinearFilter;
  map.generateMipmaps = true; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(87, 25); map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: .53, metalness: .17 });
}

function forging(loop: P2[], depth: number, eye?: P2[]) {
  const vec = ([x, y]: P2) => new THREE.Vector2(x, y);
  const die = new THREE.Shape(loop.map(vec));
  if (eye) die.holes.push(new THREE.Path(eye.map(vec)));
  const r = eye ? .78 : .58;
  return new THREE.ExtrudeGeometry(die, {
    depth: depth - 2 * r, steps: 1, bevelSegments: 1, bevelSize: r, bevelThickness: r,
  }).translate(0, 0, r - depth / 2).scale(.001, .001, .001);
}

type Palette = { metal: THREE.Material; charcoal: THREE.Material; red: THREE.Material; timber: THREE.Material };

function bench(b: IndexedFittingBuilder, { metal, charcoal, red, timber }: Palette) {
  b.box(0, .89, .34, 3.6, .10, .72, timber, .025);
  b.box(0, .78, .34, 3.31, .14, .53, charcoal, 0);
  for (const x of [-1.55, 1.55]) {
    for (const z of [.1, .58]) {
      b.box(x, .43, z, .075, .86, .075, metal, .006);
      b.box(x, .026, z, .087, .052, .087, charcoal, 0);
    }
    b.box(x, .16, .34, .073, .089, .57, metal, 0);
  }
  b.box(0, .169, .342, 3.08, .059, .53, charcoal, 0);
  b.box(0, .84, .641, 3.37, .021, .034, metal, 0);
  // The wall is 260 mm back from the steel sheet. Carry it on the rear
  // rail and stanchions rather than suspending a slab above the worktop.
  for (const x of [-1.677, 0, 1.677]) b.box(x, 1.521, -.032, .049, 1.21, .061, metal, 0);
  b.box(0, 1.57, 0, 3.55, 1.08, .045, charcoal, 0);
  b.geometry(new THREE.PlaneGeometry(3.48, 1), perforations(), [0, 1.57, .0236]);
  for (const y of [1.053, 2.086]) b.box(0, y, .021, 3.54, .028, .023, metal, 0);
  for (const x of [-1.761, 1.761]) b.box(x, 1.57, .021, .025, 1.07, .023, metal, 0);
  b.box(0, 2.12, .092, 3.57, .039, .284, charcoal, .004);
  b.box(0, 2.098, .189, 3.45, .024, .071, metal, 0);

  function hook(x: number, y: number, radius = .004) {
    b.cylinder(x, y, .049, radius, radius, .059, metal, [Math.PI/2, 0, 0], 8);
    b.cylinder(x, y, .08, radius*1.57, radius*1.57, .008, metal, [Math.PI/2, 0, 0], 8);
  }
  for (let i = 0; i < 3; i++) {
    const size = [19, 24, 30][i] / 30;
    const x = (i - 1) * .24 - 1.12, y = 1.77 - .0152 * size + .004;
    hook(x, 1.77);
    b.geometry(forging(wrench, 11, socket).scale(size, size, size), metal, [x, y, .057]);
    b.geometry(panel(.012 * size, .177 * size, .005, .002), charcoal, [x, y - .135 * size, .057 + .0056 * size]);
    b.box(x, y - .135 * size, .057 + .0056 * size + .001, .005 * size, .159 * size, .001, metal, 0);

    const px = (i - 1) * .28, py = 1.623, h = [68, 95, 53][i];
    for (const s of [-1, 1]) {
      hook(px + s * .022, py - .021, .005);
      const jaw: P2[] = [[-13, -34], [-19, -3], [-16, 22], [-10, h], [-3, h], [-2, 24],
        [-5, 18], [10, -4], [13, -21], [32, -51], [18, -57]];
      b.geometry(forging(jaw.map(([xx, yy]) => [xx * s, yy]), 8), metal, [px, py, .06 + .004 * s]);
      b.geometry(formedTube([[px+s*.021, py-.046, .060, .009], [px+s*.027, py-.057, .06, .015],
        [px+s*.044, py-.116, .063, .012], [px+s*.047, py-.143, .063, .011],
        [px+s*.045, py-.157, .062, .009]], 8), i === 1 ? charcoal : red);
    }
    b.cylinder(px, py, .059, .014, .014, .025, charcoal, [Math.PI/2, 0, 0], 12);
    b.cylinder(px, py, .072, .007, .007, .004, metal, [Math.PI/2, 0, 0], 8);

    const sx = 1.12 + (i - 1) * .24, sy = 1.592, top = sy + .09 + i * .059;
    for (const side of [-1, 1]) hook(sx + side * .015, sy - .029);
    b.geometry(vessel([[0, -.174], [.017, -.172], [.022, -.153], [.022, -.066],
      [.016, -.047], [.023, -.036], [.023, -.028], [0, -.028]], 10), i === 0 ? red : timber, [sx, sy, .057]);
    b.cylinder(sx, sy - .017, .057, .011, .016, .024, metal, [0, 0, 0], 10);
    b.cylinder(sx, (sy + top) / 2 - .005, .057, .004, .005, top - sy + .01, metal, [0, 0, 0], 8);
    b.box(sx, top + .005, .057, .012, .014, .003, metal, 0);
    for (let j = -1; j <= 1; j++) b.box(sx + j * .011, sy - .111, .079 - Math.abs(j) * .004, .004, .065, .004, charcoal, 0);
  }
  for (const dx of [-1.12, 0, 1.12]) {
    b.box(dx, 1.227, .058, .86, .032, .096, metal, 0);
    b.box(dx, 1.259, .098, .86, .064, .018, red, 0);
    for (let i = 0; i < 8; i++) {
      const dia = .011 + .0014 * i;
      const item = turnedSection([[0,dia], [.067,dia], [.07,dia-.002], [.07,dia-.005], [0,dia-.005]], 10);
      b.geometry(item, metal, [dx + (i - 3.5) * .096, 1.239, .064], [0,0,Math.PI / 2]);
    }
  }
}

function chargingPost(root: THREE.Object3D, { metal, charcoal }: Palette) {
  const stand = new THREE.Group(); stand.name = 'garage-charging-pedestal';
  stand.userData = { kind: 'charging-pedestal', count: 1 }; root.add(stand);
  const b = new IndexedFittingBuilder(stand, 'charging-pedestal-details');
  const ready = new THREE.MeshStandardMaterial({ color: 0x99e5c7, emissive: 0x53bc96, emissiveIntensity: .63 });
  b.at(g.minX + 1.05, 0, g.minZ + 4.2, 0, () => {
    b.box(0, .032, 0, .345, .064, .310, charcoal, .009);
    for (const dx of [-.13, .13]) for (const dz of [-.115, .115])
      b.cylinder(dx, .068, dz, .016, .016, .01, metal, [0, 0, 0], 6);
    b.box(0, .578, 0, .216, 1.086, .142, metal, .029);
    b.box(0, .549, .065, .142, .97, .031, charcoal, .006);
    b.box(0, .098, 0, .25, .08, .167, charcoal, .009);
    b.geometry(panel(.396, .451, .093, .193, .016), metal, [0, 1.24, 0]);
    b.geometry(panel(.374, .426, .081, .027, .005), charcoal, [0, 1.24, .101]);
    b.geometry(surround(.366, .419, .079, [[0, 0], [.002, .003], [.006, .003], [.008, 0]]), metal, [0, 1.24, .114]);
    // A fixed ready mark in the glass, not a simulated battery reading.
    b.geometry(new THREE.TorusGeometry(.061, .004, 6, 40), ready, [0, 1.31, .115]);
    b.geometry(forging([[7,38], [-19,-4], [-4,-4], [-9,-36], [20,8], [3,8]], 2.4), ready, [0, 1.31, .115]);
    for (let i = -4; i <= 4; i++) b.box(i * .011, 1.145, .115, .004, .037, .003, metal, 0);
    // The cable leaves the gland, hangs in front of the spine and returns
    // into the tapered grip. A strain relief overlaps each cable end.
    const arc = new THREE.CatmullRomCurve3([
      [-.116, 1.029, .057], [-.124, .972, .103], [-.157, .814, .129], [-.16, .661, .144],
      [-.135, .545, .151], [-.064, .488, .156], [.031, .495, .158],
      [.108, .562, .165], [.135, .696, .172], [.123, .926, .19],
    ].map(p => new THREE.Vector3(...p)));
    b.geometry(formedTube(arc.getPoints(33).map(p => [p.x, p.y, p.z, .012]), 9), charcoal);
    b.beam([-.116, 1.047, .039], [-.122, .981, .099], .018, charcoal, 12);
    const x = .122;
    for (const [r, z, length, mat] of [[.048, .118, .024, metal], [.039, .133, .02, charcoal],
      [.034, .151, .024, metal]] as const) b.cylinder(x, 1.119, z, r, r, length, mat, [Math.PI/2, 0, 0], 20);
    b.geometry(formedTube([[x, 1.119, .156, .037], [x, 1.117, .193, .035], [x, 1.101, .214, .032],
      [x, 1.081, .224, .028], [x, 1.052, .222, .023], [x, .973, .201, .022],
      [x, .957, .196, .025], [x, .944, .193, .021]], 12, 0, [1, 0, 0]), charcoal);
    b.geometry(formedTube([[x, 1.149, .166, .007, .013], [x, 1.148, .202, .006, .013],
      [x, 1.119, .241, .005, .015], [x, 1.086, .248, .006, .009]], 8, 0, [1, 0, 0]), metal);
    b.beam([x, .947, .195], [x, .91, .188], .015, metal, 12);
    b.collide(0, 0, .03, .47, 1.5, .47);
  });
  b.finish(); return b.colliders;
}

function rollingChest(b: IndexedFittingBuilder, { charcoal, red, metal }: Palette) {
  // +X is the working aisle. The back is against the west wall.
  b.box(0, .55, 0, .62, .72, 1.03, red, .026);
  b.box(0, .93, 0, .68, .055, 1.09, charcoal, .014);
  b.box(.31, .554, 0, .009, .646, .962, charcoal, 0);
  for (const side of [-1, 1]) {
    b.box(.314, .553, side * .491, .029, .657, .025, metal, 0);
    b.box(0, .952, side * .53, .661, .038, .024, red, 0);
  }
  for (const [y, h] of [[.334, .184], [.491, .11], [.611, .11], [.728, .104], [.825, .07]]) {
    b.box(.319, y, 0, .022, h, .935, red, .004);
    b.box(.339, y + h/2 - .018, 0, .026, .019, .84, metal, 0);
    b.box(.331, y + h/2 - .031, 0, .012, .009, .839, charcoal, 0);
  }
  // The return of the push handle stays inside the existing 750 × 1400 mm footprint.
  b.geometry(cabinetPull(.524, .126, .017), metal, [0, .83, -.502], [0, Math.PI, 0]);
  for (const i of [-1, 1]) b.cylinder(.328, .866, i * .455, .017, .017, .012, metal, [0, 0, Math.PI/2], 10);
  for (const x of [-.2, .2]) for (const z of [-.4, .4]) {
    b.cylinder(x, .075, z, .075, .075, .06, charcoal, [0, 0, Math.PI / 2], 16);
    for (const side of [-1, 1]) b.box(x + side * .041, .136, z, .015, .133, .045, metal, 0);
    b.cylinder(x, .075, z, .021, .021, .102, metal, [0, 0, Math.PI / 2], 8);
  }
  b.collide(0, 0, -.1, .75, .98, 1.4);
}

function jack(b: IndexedFittingBuilder, { metal, red, charcoal }: Palette) {
  for (const side of [-1, 1]) {
    const x = side * .167;
    timberMember(b, [x, .11, -.46], [x, .11, .36], .057, .115, red, .012);
    for (const z of [-.40, .31]) {
      b.cylinder(x, .065, z, .065, .065, .067, charcoal, [0, 0, Math.PI / 2], 12);
      b.cylinder(x, .065, z, .022, .022, .080, metal, [0, 0, Math.PI / 2], 8);
    }
    timberMember(b, [x, .13, .07], [side * .064, .267, -.27], .049, .064, metal, .008);
    b.cylinder(0, .112, side > 0 ? -.27 : .077, .025, .025, .391, metal, [0, 0, Math.PI / 2], 10);
  }
  b.box(0, .11, .187, .319, .082, .186, red, .012);
  b.box(0, .123, -.25, .331, .061, .288, red, .008);
  b.beam([0, .136, .104], [0, .208, -.135], .043, charcoal, 10);
  b.beam([0, .206, -.131], [0, .252, -.27], .025, metal, 10);
  b.cylinder(0, .239, -.27, .069, .056, .063, red);
  b.cylinder(0, .275, -.27, .104, .081, .030, charcoal);
  b.geometry(new THREE.TorusGeometry(.089, .012, 6, 20), charcoal, [0, .294, -.27], [Math.PI/2, 0, 0]);
  b.beam([0, .102, .15], [0, .97, .57], .018, metal);
  b.beam([0, .11, .153], [0, .274, .233], .038, red);
  b.beam([0, .83, .502], [0, .97, .57], .024, charcoal, 8);
  b.collide(0, 0, 0, .58, 1.06, 1.28);
}

/** Anchored to the inherited north-west corner, clear of the openings, carts and cars. */
export function motorWorkshop(root: THREE.Object3D, timber: THREE.Material, charcoal: THREE.Material) {
  const b = new IndexedFittingBuilder(root, 'garage-maintenance-equipment');
  const palette = { metal: villaMaterial(0xb1b9b4, .31, .57), charcoal, red: villaMaterial(0x963e30, .41, .24), timber };
  b.at(g.minX + 2.2, 0, g.minZ + .36, 0, () => {
    bench(b, palette);
    b.collide(0, 0, .36, 3.7, 2.14, .85);
  });
  b.at(g.minX + .8, 0, g.minZ + 2.1, 0, () => rollingChest(b, palette));
  b.at(g.minX + 2, 0, g.minZ + 4.75, 0, () => jack(b, palette));
  b.at(g.minX + 4.4, 0, g.minZ + 5.1, 0, () => {
    for (let i = 0; i < 3; i++) {
      // Open bead and flat stacking lips; three grooves cut into the tread.
      const rubber = new NatureMesh();
      rubber.round([[.004,.208],[.002,.258],[.009,.326],[.022,.359],[.037,.379],[.053,.385],[.060,.377],[.068,.385],
        [.095,.386],[.102,.378],[.110,.386],[.145,.385],[.152,.377],[.160,.384],[.178,.371],[.193,.347],[.202,.305],
        [.210,.25],[.206,.208],[.186,.201],[.026,.201],[.004,.208]], 32);
      b.geometry(rubber.geometry(), charcoal, [0, i * .208, 0]);
    }
    b.collide(0, 0, 0, .82, .68, .82);
  });
  b.finish();
  return [...b.colliders, ...chargingPost(root, palette)];
}
