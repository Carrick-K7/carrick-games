import * as THREE from 'three';
import { bent, board, casting, rail, sheet, stock, turn, type FurnitureKit } from './villaFurnitureForms.js';
import { indoorTeaSetting } from './villaKilnTable.js';
import { seatPad } from './villaFurnitureTextiles.js';
import { cabinetCarcase } from './villaCabinetmaker.js';
export { sewnVolume as boundBook, libraryCase as bookcase } from './villaLibrary.js';

/** Drawbored trestle, with an eased overhanging edge, shouldered feet and an
 * actual through-stretcher beneath the top. Small side tables get tripod feet. */
export function joineryTable(k: FurnitureKit, w: number, d: number, h: number, top: THREE.Material) {
  const { put, m, box } = k, thick = Math.min(.09, h * .15);
  put(board(w, d, thick, Math.min(.16, d * .15), .043), top, 0, h - thick / 2, 0);
  if (w < .8) {
    put(turn([[0, .025], [.062, .025], [.077, .065], [.055, .13], [.037, h * .65], [.068, h - thick], [0, h - thick]], 12), m.walnut, 0, 0, 0);
    for (let i = 0; i < 3; i++) k.at(0, 0, 0, i * 2 * Math.PI / 3, () => bent(k, m.walnut, [[0, .19, 0, .039], [0, .10, d * .22, .034], [0, .025, d * .43, .026]]));
  } else {
    const half = d * .414, leg = Math.min(.095, w * .12);
    for (const x of [-w * .34, w * .34]) {
      // End elevation sawn as one continuous fork. No fictitious solid apron between the sitter's knees.
      const outline = [[-half, 0], [-half + leg, 0], [-half * .38, h * .46], [half * .38, h * .46], [half - leg, 0], [half, 0],
        [half * .63, h * .55], [half * .84, h - thick], [half * .55, h - thick], [half * .31, h * .62], [-half * .31, h * .62],
        [-half * .55, h - thick], [-half * .84, h - thick], [-half * .63, h * .55]];
      put(casting(outline, leg), m.walnut, x, 0, 0, 0, Math.PI / 2);
      for (const z of [-half * .59, half * .59]) put(turn([[0, 0], [.015, 0], [.017, .008], [0, .012]], 8), m.oak, x + leg / 2, h * .54, z, 0, 0, -Math.PI / 2);
    }
    box(0, h * .54, 0, w * .74, .069, .087, m.oak, 0);
    for (const z of [-d * .28, d * .28]) box(0, h - thick - .029, z, w * .78, .061, .065, m.walnut, 0);
  }
}

export function diningChair(k: FurnitureKit, upholstery: THREE.Material, stool = false) {
  const { m, put } = k, h = stool ? .71 : .44, s = stool ? .82 : 1;
  // Rear legs continue into the back stiles; the shoulder blade is laminated
  // in two curves, a concave face on the sitter and a convex, finished rear.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const points: [number, number, number, number][] = [[sx * .246 * s, 0, sz * .238 * s, .025], [sx * .246 * s, .018, sz * .238 * s, .026],
      [sx * .243 * s, .065, sz * .232 * s, .029], [sx * .195 * s, h * .71, sz * .19 * s, .035], [sx * .216 * s, h, sz * .202 * s, .038]];
    if (sz === 1 && !stool) points.push([sx * .231, .68, .23, .029], [sx * .249, .92, .269, .027], [sx * .246, 1.012, .271, .026]);
    bent(k, m.walnut, points);
  }
  put(board(.590 * s, .588 * s, .056, .105, .023), m.oak, 0, h, 0);
  put(seatPad(.615 * s, .602 * s, stool ? .094 : .126, .23), upholstery, 0, h + .049, -.011);
  if (stool) {
    for (const sx of [-1, 1]) rail(k, [sx * .178, .28, -.176], [sx * .178, .28, .176], .014, m.brass);
    for (const sz of [-1, 1]) rail(k, [-.182, .28, sz * .176], [.182, .28, sz * .176], .014, m.brass);
  } else {
    const blade = sheet([-1, -.88, -.57, 0, .57, .88, 1], [-1, -.80, .12, .85, 1], (u, v, under) => {
      const edge = Math.abs(u), z = .286 - .119 * u * u - .010 * (1 - v) + (under ? .018 : -.018);
      return [u * (.30 - .013 * v * v), -z, .903 + .135 * v + .038 * (1 - edge * edge) - .026 * edge ** 4 * v];
    });
    put(blade, m.oak, 0, 0, 0, -Math.PI / 2);
    // A bifurcated bentwood splat rather than a filled rectangular back.
    for (const sx of [-1, 1]) bent(k, m.walnut, [[sx * .033, .474, .206, .018], [sx * .045, .566, .217, .018], [sx * .084, .696, .238, .016], [sx * .146, .85, .251, .015]]);
  }
}

export function bench(k: FurnitureKit, w: number, d: number, seatY: number, fabric: THREE.Material) {
  const { m, put } = k;
  for (const x of [-w * .37, w * .37]) {
    const p = [[-d * .44, 0], [-d * .30, 0], [-d * .20, seatY * .55], [d * .20, seatY * .55], [d * .30, 0], [d * .44, 0],
      [d * .31, seatY * .76], [d * .37, seatY - .065], [-d * .37, seatY - .065], [-d * .31, seatY * .76]];
    put(casting(p, .083), m.oak, x, 0, 0, 0, Math.PI / 2);
  }
  k.box(0, seatY * .63, 0, w * .81, .062, .073, m.walnut, 0);
  put(board(w, d, .064, .065), m.walnut, 0, seatY - .085, 0);
  put(seatPad(w - .012, d, .145), fabric, 0, seatY, 0);
}

export function pull(k: FurnitureKit, x: number, y: number, z: number, span: number, projection: number, metal: THREE.Material, vertical = false) {
  const g = stock([[-span / 2, 0, 0, .009], [-span / 2, 0, projection * .68, .011], [-span * .43, 0, projection, .014], [span * .43, 0, projection, .014], [span / 2, 0, projection * .68, .011], [span / 2, 0, 0, .009]], 8);
  k.put(g, metal, x, y, z, 0, 0, vertical ? Math.PI / 2 : 0);
}
/** A breakfront with actual carcase panels and feet, not a cabinet-sized solid.
 * Its front is +Z; keep handles within the caller's allowed depth. */
export function cabinet(k: FurnitureKit, w: number, d: number, h: number, count: number, face: THREE.Material, top: THREE.Material) {
  cabinetCarcase(k,w,d,h,count,face,top);
}

export function vessel(radius: number, h: number, foot = .45, n = radius < .10 ? 14 : radius < .20 ? 18 : 24) {
  const r = radius;
  return turn([[0, h * .046], [r * foot * .74, h * .046], [r * foot * .78, 0], [r * foot, 0],
    [r * foot, h * .105], [r * .71, h * .29], [r * .92, h * .65], [r, h * .955], [r * .980, h],
    [r * .925, h * .949], [r * .81, h * .57], [r * .43, h * .197], [0, h * .143]], n);
}
export function teaSetting(k: FurnitureKit, x: number, y: number, z: number, setting: 'interior' | 'terrace' = 'interior') {
  if (setting === 'interior') return indoorTeaSetting(k, x, y, z);
  // The outdoor service belongs to the verified terrace, not this interior refit.
  const { put, m } = k;
  put(vessel(.14, .026, .48), m.white, x, y, z);
  put(vessel(.075, .121, .56), m.white, x, y + .0048, z);
  put(stock([[.064, .098, 0, .010], [.087, .110, 0, .010], [.111, .108, 0, .009], [.122, .093, 0, .009], [.120, .072, 0, .009], [.103, .052, 0, .009], [.078, .043, 0, .010], [.057, .050, 0, .010]], 8), m.white, x, y + .0048, z);
  // A low tea level leaves the glaze and lip visible from above and across the table.
  put(turn([[0, 0], [.060, 0], [.060, .002], [0, .002]], 20), m.walnut, x, y + .0838, z);
}
