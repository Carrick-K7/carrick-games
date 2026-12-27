import * as THREE from 'three';
import { millSection, type Section } from './villaArchitecturalStock.js';
import { VILLA_GARAGE_ALL_BAYS, VILLA_GARAGE_BAYS, VILLA_GARAGE_COLUMNS,
  VILLA_GARAGE_EXTENT as g, VILLA_GARAGE_PLAN as plan } from './villaEstateLayout.js';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';

function swatch(kind: 'oak' | 'limestone', base: number, tint: number, roughness: number) {
  const m = villaMaterial(base, roughness);
  m.userData.villaInteriorFinish = kind;
  m.userData.villaInteriorSwatchTint = tint;
  return m;
}

/** A double-height collector's garage. The roof bearings, doors, display
 * inlays and illuminants share the original car and pedestrian datums. */
export function motorGallery(b: VillaModelBuilder, backing: THREE.Material) {
  const beam = villaMaterial(0x363e3e, .38, .32), bronze = villaMaterial(0xb4935d, .32, .51);
  const stone = swatch('limestone', 0x938f87, 0xb4b2aa, .43);
  const oak = swatch('oak', 0x835335, 0xc6a995, .735);
  // Lacquered acoustic slats have a much finer pore than the room planks.
  oak.userData.villaInteriorRelief = .23;
  const pane = new THREE.MeshPhysicalMaterial({ color: 0x89b0bc, transparent: true, depthWrite: false, opacity: .27, roughness: .14, side: THREE.DoubleSide });
  const ceiling = g.roofY - .11, span = g.maxX - g.minX, mid = (g.minX + g.maxX) / 2;

  // The narrow folded arris catches side light. Keep the grain along each
  // length with a different start on the shared room swatch for each board.
  function lath(axis: 'x'|'y', length: number, width: number, depth: number, seed: number) {
    const w = width / 2, d = depth / 2, r = .012;
    const s: Section = [[-w, d-r], [-w, r-d], [r-w, -d], [w-r, -d], [w, r-d], [w, d-r], [w-r, d], [r-w, d]];
    const part = millSection(axis, length, s), uv = part.getAttribute('uv');
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) + (seed * .38197) % 1, uv.getY(i) * 4 + (seed * .719) % 1);
    return part;
  }
  b.box(mid, .003, -12, span-.23, .016, 27.76, beam, 0);
  b.box(mid, 5.42, g.minZ, span, 4.04, .21, backing, 0);
  b.box(g.minX, 5.42, -22, .21, 4.04, 8, backing, 0);
  b.box(mid, 5.43, g.maxZ, span, 4.08, .047, pane, 0);
  b.box(g.maxX, 5.43, -12, .047, 4.08, 28, pane, 0);

  // Boxed lintels and sill returns continue around the glazed corner.
  for (const y of [3.48, 6.97, 7.32]) {
    b.box(mid, y, g.maxZ, span, .18, .28, beam, 0);
    b.box(g.maxX, y, -12, .28, .18, 28, beam, 0);
  }
  for (let j = 0; j <= 14; j++) {
    const z = -26 + j * 2;
    b.box(g.maxX, 5.41, z, .16, 4.06, .088, beam, 0);
    b.box(g.maxX+.082, 5.41, z, .019, 4.02, .026, bronze, 0);
  }
  for (let j = 0; j <= 16; j++) {
    const x = g.minX + span * j / 16;
    b.box(x, 5.41, g.maxZ, .086, 4.06, .17, beam, 0);
    b.box(x, 5.41, g.maxZ+.087, .029, 4.01, .019, bronze, 0);
  }
  // Return the jambs away from the opening, including the narrower pet passage.
  for (const bay of VILLA_GARAGE_BAYS) {
    for (const side of [-1, 1]) {
      const x = (side < 0 ? bay.doorMinX : bay.doorMaxX) + side * .081;
      b.geometry(lath('y', 3.224, .112, .384, x), oak, [x, 1.79, g.maxZ]);
      for (const face of [-1, 1]) b.box(x, 1.79, g.maxZ + face * .193, .019, 3.222, .012, bronze, 0);
      b.box(x, .106, g.maxZ, .127, .201, .401, beam, 0);
    }
    const width = bay.doorMaxX - bay.doorMinX, centre = (bay.doorMaxX + bay.doorMinX) / 2;
    b.geometry(lath('x', width + .052, .359, .174, width), oak, [centre, 3.23, g.maxZ]);
    for (const face of [-1, 1]) b.box(centre, 3.119, g.maxZ + face * .13, width + .05, .061, .089, beam, 0);
  }
  b.box(mid, 3.38, g.maxZ, span + .21, .169, .54, beam, 0);
  for (const face of [-1, 1]) b.box(mid, 3.351, g.maxZ + face * .274, span + .21, .032, .019, bronze, 0);

  // Rear acoustic wall and open reveals between ceiling ribs.
  const wallZ = g.minZ + .197;
  for (let j = 0; j < 93; j++) b.geometry(lath('y', 3.79, .213, .196, j), oak, [28.54+j*.359, 5.35, wallZ]);
  for (const y of [3.39, 7.27]) {
    b.box(mid, y, wallZ, span-.24, .187, .284, beam, 0);
    b.box(mid, y, wallZ+.15, span-.24, .039, .021, bronze, 0);
  }
  // Honed dado with a flush capping rail, behind the work surfaces.
  b.box(mid, .588, g.minZ+.134, span-.24, 1.145, .047, stone, 0);
  b.box(mid, 1.155, g.minZ+.156, span-.24, .029, .045, bronze, 0);
  for (let j=1; j<14; j++) b.box(g.minX+j*span/14, .577, g.minZ+.159, .013, 1.126, .011, beam, 0);

  b.box(mid, ceiling-.016, -12, span-.05, .037, 27.97, backing, 0);
  for (let j=0; j<55; j++) b.geometry(lath('x', span-.12, .355, .123, j), oak, [mid, ceiling-.08, 1.69-j*.5]);
  const girder: Section = [[-.112, .084], [-.017, .084], [-.017,-.084], [-.112,-.084],
    [-.112,-.11], [.112,-.11], [.112,-.084], [.017,-.084], [.017,.084], [.112,.084], [.112,.11], [-.112,.11]];
  for (let j=0; j<=7; j++) {
    const z = j === 5 ? plan.northRowBackZ : 1.8-3.92*j;
    b.geometry(millSection('x', span, girder), beam, [mid, 7.192, z]);
  }
  for (const post of VILLA_GARAGE_COLUMNS) {
    const { x, width: w, z } = post;
    b.box(x, 3.61, z, .061, 7.104, .098, beam, 0);
    for (const side of [-1, 1]) {
      b.box(x + side * .042, 3.604, z, .026, 7.033, .11, beam, 0);
      b.box(x, 3.623, z+side*.05, .022, 6.84, .012, bronze, 0);
    }
    b.box(x, .097, z, w, .185, w, beam, 0);
    b.box(x, .211, z, w, .046, w, bronze, 0);
    b.box(x, 7.068, z, .4, .067, .191, bronze, 0);
    b.collide(x, 0, z, w, 7.39, w);
  }
  for (const bay of VILLA_GARAGE_ALL_BAYS) {
    const slab = new THREE.BoxGeometry(4.29, .008, 6.92);
    const uv = slab.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 2 * uv.getX(i) + bay.x, 3 * uv.getY(i) + bay.x * .2);
    b.geometry(slab, stone, [bay.x, .014, bay.z]);
    for (const side of [-1, 1]) {
      b.box(bay.x+side*2.15, .019, bay.z, .032, .007, 6.92, bronze, 0);
      const px = bay.x+side*1.65;
      b.box(px, 7.02, bay.z, .137, .077, 6.89, beam, 0);
      for (const z of [-6.04, -2.12]) b.box(px, 7.073, z, .063, .041, .084, bronze, 0);
    }
  }
}
