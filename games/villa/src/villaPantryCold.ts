import * as THREE from 'three';
import { IndexedFittingBuilder, formedTube, vessel, type XYZ } from './villaFittingGeometry.js';
import { board, casting, loft, rectRing, rectXY, sheet } from './villaFurnitureForms.js';

// One food pigment batch for the fixed contents. Moving food uses the existing
// liner batch: adding another jar does not add another draw at either hinge.
export class PantryBuilder extends IndexedFittingBuilder {
  override geometry(g: THREE.BufferGeometry, mat: THREE.Material, pos?: XYZ, rot?: XYZ) {
    if (mat.vertexColors && !g.hasAttribute('color')) pigment(g, 0xffffff);
    super.geometry(g, mat, pos, rot);
  }
}
function pigment(g: THREE.BufferGeometry, hex: number, mottling = 0) {
  const p = g.getAttribute('position'), rgb = new Float32Array(p.count * 3), c = new THREE.Color(hex);
  for (let i = 0; i < p.count; i++) {
    const n = 1 + mottling * (.55 * Math.sin(p.getX(i) * 111 + p.getY(i) * 60) + .45 * Math.sin(p.getZ(i) * 92 - p.getY(i) * 81));
    rgb[3 * i] = c.r * n; rgb[3 * i + 1] = c.g * n; rgb[3 * i + 2] = c.b * n;
  }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); return g;
}
/** Satin appliance skin. Both leaves sample from the meeting edge out,
 * keeping the contact shade directly under their own pull as they swing. */
export function brushedDoorMap() {
  const w = 128, h = 256, pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + .5) / w, v = (y + .5) / h, d = Math.abs(v - .5);
    const groove = Math.sin(41 * y + Math.cos(y * 17)) * 3.7 + 1.6 * Math.sin(x * .22 + y * 3);
    const rail = Math.exp(-(((u - .135) / .075) ** 2)) * (1 - THREE.MathUtils.smoothstep(d, .367, .399));
    const edge = 14 * (u ** 12 + (1 - u) ** 15) + 18 * (2 * d) ** 16;
    const polish = 182 + 15 * v + 22 * Math.sin(3 * u + .65 * v) + groove - 72 * rail - edge;
    pixels.set([polish, polish + 1, polish - 4, 255], (x + w * y) * 4);
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.name = 'pantry/cross-brushed-stainless';
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true; map.needsUpdate = true;
  return map;
}

export function coldDoor(skin: THREE.BufferGeometry, width: number, height: number, side: number) {
  const p = skin.getAttribute('position'), uv = skin.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, .5 + side * p.getX(i) / width, .5 + p.getY(i) / height);
  return skin;
}

/** Baked enamel temperature marks on the door, not a second interaction.
 * Both the metal edge and the ink travel with the leaf, clear of the gasket. */
export function coldHardware(door: PantryBuilder, steel: THREE.Material, liner: THREE.Material, pull: number, side: number) {
  const handle = formedTube([[0, -.700, .024, .010], [0, -.699, .036, .012], [0, -.690, .047, .012],
    [0, -.674, .054, .013], [0, .674, .054, .013], [0, .690, .047, .012], [0, .699, .036, .011],
    [0, .700, .024, .010]], 12, 0, [1, 0, 0]);
  const normals = handle.getAttribute('normal'), uv = new THREE.BufferAttribute(new Float32Array(normals.count * 2), 2);
  handle.setAttribute('uv', uv);
  for (let i = 0; i < normals.count; i++) uv.setXY(i, .51 + .34 * normals.getX(i), .5);
  door.geometry(pigment(handle, 0x735543), steel, [pull, 0, 0]);
  for (const sign of [-1, 1]) {
    const foot = vessel([[.019, 0], [.019, .004], [.016, .007], [.010, .009]], 12);
    const ferrule = vessel([[.012, 0], [.014, .002], [.014, .013], [.012, .015]], 12);
    door.geometry(pigment(foot, 0xe3b97b), steel, [pull, sign * .699, .0245], [Math.PI / 2, 0, 0]);
    door.geometry(pigment(ferrule, 0xffd090), steel, [pull, sign * .639, .054]);
  }
  const tx = pull + side * .099, ty = .575;
  door.geometry(pigment(casting(rectXY(.106, .049, .007), .003), 0x202f30), steel, [tx, ty, .0255]);
  const line = (x: number, y: number, w: number, h: number) =>
    door.geometry(pigment(new THREE.PlaneGeometry(w, h), 0xf3dfba), liner, [tx + x, ty + y, .0273]);
  const numeral = (x: number, segments: number[]) => {
    for (const i of segments) {
      if (i < 3) line(x, (1 - i) * .011, .011, .0024);
      else line(x + (i % 2 ? .006 : -.006), i < 5 ? .0055 : -.0055, .0024, .0092);
    }
  };
  if (side < 0) {
    line(-.027, 0, .013, .0024);
    numeral(-.014, [3, 5]);
    numeral(.006, [0, 1, 2, 3, 4, 5, 6]);
  } else numeral(-.009, [1, 3, 4, 5]);
  const dot = side < 0 ? .022 : .007;
  door.geometry(pigment(new THREE.RingGeometry(.002, .004, 10), 0xf3dfba), liner, [tx + dot, ty + .009, .0273]);
}

/** One vertical column of the side-by-side cabinet: its centre line and the
 * clear width between the carcass side and the central divider. */
export interface ColdColumn { x: number; width: number; }
/** The formed rear wall of one column, its air plenum and the slotted grille
 * in front of it. The insulated outer shell partly nests into the solid
 * plaster partition (wall's room face is z=-.310 here), so the formed INSIDE
 * of the refrigerator must be in front of that face. */
export function coldLiner(b: PantryBuilder, liner: THREE.Material, seal: THREE.Material, col: ColdColumn, top: number) {
  b.box(col.x, (top - .03) / 2 + .03, -.284, col.width - .02, top - .09, .013, liner, 0);
  b.box(col.x, top - .066, -.274, col.width * .76, .054, .012, seal, 0);
  const vents = Array.from({ length: 7 }, (_, i) => { const x = (i - 3) * .036; return [[x - .014, -.005], [x + .010, -.005], [x + .014, .005], [x - .010, .005]]; });
  b.geometry(casting(rectXY(col.width * .76, .056, .012), .005, vents), liner, [col.x, top - .066, -.258]);
}
export function glassLedge(b: PantryBuilder, col: ColdColumn, y: number, glass: THREE.Material, liner: THREE.Material) {
  // A thin green edge remains legible even when the shelf face transmits.
  b.geometry(board(col.width - .03, .431, .012, .010, .002), glass, [col.x, y, -.0575]);
  b.geometry(pigment(board(col.width - .027, .013, .020, .004, .002), 0xa3b7b0), liner, [col.x, y - .004, .157]);
  for (const x of [col.x - col.width / 2 + .012, col.x + col.width / 2 - .012]) b.box(x, y - .012, -.054, .021, .023, .435, liner, 0);
}
function groceryBottle(b: PantryBuilder, m: THREE.Material, x: number, y: number, z: number, r: number, color: number, height = 1, onDoor = false) {
  const form = vessel([[0, .002], [r * .74, .002], [r * .78, 0], [r * .90, 0], [r, .007], [r, .127],
    [r * .92, .145], [r * .51, .165], [r * .43, .174], [r * .43, .192], [0, .192]], 16).scale(1, height, 1);
  const rgb = pigment(form, color, .04).getAttribute('color'), p = form.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const py = p.getY(i) / height, shoulder = THREE.MathUtils.smoothstep(py, .01, .15);
    const glaze = (.39 + .63 * shoulder) * (.85 + .24 * p.getX(i) / r);
    const sheen = .15 * Math.max(0, Math.cos(3 * Math.atan2(p.getZ(i), p.getX(i)) - .5)) ** 12;
    rgb.setXYZ(i, rgb.getX(i) * glaze + sheen, rgb.getY(i) * glaze + sheen, rgb.getZ(i) * glaze + .89 * sheen);
  }
  b.geometry(form, m, [x, y, z]);
  b.geometry(pigment(vessel([[r * .48, 0], [r * .5, .002], [r * .5, .012], [r * .45, .014], [0, .014]], 16), 0x7f796a), m, [x, y + .188 * height, z]);
  // A cream paper band with a narrow ink rule — no floating logo plane.
  for (const [h, thickness, tint] of [[.049, .061, 0xecdebb], [.056, .004, color], [.100, .003, 0x8e784f]])
    b.geometry(pigment(vessel([[r + (h === .049 ? .0006 : .001), 0],
      [r + (h === .049 ? .0006 : .001), thickness * height]], 16), tint), m, [x, y + h * height, z]);
  // Facing the open door. Lay the emblem along a cylinder without a
  // transparent plane and keep it above the paper all the way to the edge.
  const seal = sheet([-1, -.5, 0, .5, 1], [-1, -.69, 0, .69, 1], (u, v) => {
    const a = -u * .38 * Math.sqrt(1.002 - v * v) + (onDoor ? Math.PI : 0);
    return [(r + .0016) * Math.sin(a), (.080 + .014 * v) * height, (r + .0016) * Math.cos(a)];
  }, true);
  b.geometry(pigment(seal, color, .08), m, [x, y, z]);
}
function preserves(b: PantryBuilder, m: THREE.Material, x: number, y: number, z: number, r: number, tint: number) {
  b.geometry(pigment(vessel([[0, 0], [r * .86, 0], [r, .006], [r, .060], [r * .90, .069], [r * .87, .077], [0, .077]], 14), tint, .085), m, [x, y, z]);
  b.geometry(pigment(vessel([[r * .91, 0], [r * .98, .0014], [r * .98, .010], [r * .91, .012], [0, .012]], 14), 0xb0a17b), m, [x, y + .073, z]);
  b.geometry(pigment(vessel([[r + .0005, 0], [r + .0005, .024]], 14), 0xe9d9b2), m, [x, y + .023, z]);
}
function eggCarton(b: PantryBuilder, m: THREE.Material) {
  const eggs = [[-.073, -.034], [0, -.034], [.073, -.034], [-.073, .034], [.073, .034]];
  // A moulded pulp floor rises between the six cells; one empty pocket reveals its shape.
  const cx = [-1, -.91, -.71, -.585, -.46, -.29, -.14, 0, .14, .29, .46, .585, .71, .91, 1],
    cz = [-1, -.86, -.64, -.44, -.20, 0, .20, .44, .64, .86, 1];
  const tray = sheet(cx, cz, (u, v, under) => {
    const x = u * .125, z = v * .077, near = Math.hypot(Math.abs(x) < .0365 ? x : Math.abs(x) - .073, Math.abs(z) - .034);
    return [x, under ? 0 : .005 + .022 * Math.min(1.3, (near / .037) ** 2), z];
  });
  b.geometry(pigment(tray, 0xb49f78, .06), m);
  for (const [i, [x, z]] of eggs.entries()) b.geometry(pigment(vessel([[0, 0], [.012, .003], [.020, .009], [.023, .020],
    [.0225, .030], [.017, .044], [.009, .053], [0, .055]], 12), [0xd8ac82, 0xe4c3a0, 0xf1ddba][i % 3], .06), m, [x, .005, z]);
}
function cheese(b: PantryBuilder, m: THREE.Material) {
  b.geometry(pigment(board(.192, .157, .007, .014, .002), 0xe2d8bf), m, [0, .0035, 0]);
  const wedge = [[-.073, -.038], [.029, -.055], [.072, .049], [-.056, .046]];
  b.geometry(pigment(casting(wedge, .051), 0xd6ad67, .075), m, [0, .0325, 0], [-Math.PI / 2, 0, 0]);
  b.geometry(pigment(casting(wedge, .0035), 0xa67c4c), m, [0, .05975, 0], [-Math.PI / 2, 0, 0]);
  b.geometry(pigment(sheet([0, .5, 1], [0, .5, 1], (u, v, under) => [u * .050 - .066, .062 + .003 * Math.sin(v * Math.PI) - (under ? .0006 : 0), -.041 + v * .076]), 0xf1e4c6), m);
}
export function stockColdShelves(b: PantryBuilder, food: THREE.Material, col: ColdColumn) {
  const at = (o: number) => col.x + o;
  groceryBottle(b, food, at(-.115), 1.386, -.18, .043, 0x748455);
  groceryBottle(b, food, at(-.042), 1.386, -.106, .035, 0xc79748, .84);
  groceryBottle(b, food, at(.038), 1.386, -.185, .041, 0xe6d8b8, 1.07);
  preserves(b, food, at(.118), 1.386, -.037, .040, 0x995b45);
  b.at(at(0), 1.646, -.048, -.08, () => eggCarton(b, food));
  const base = 1.1625;
  // A little produce in an actual shallow punnet with a flat bearing bed.
  b.geometry(pigment(loft([rectRing(.150, .169, .013, 0, 0, 0, 1), rectRing(.166, .194, .016, .047, 0, 0, 1),
    rectRing(.159, .187, .015, .048, 0, 0, 1), rectRing(.144, .165, .012, .006, 0, 0, 1)]), 0xc5ab80), food, [at(-.075), base, -.065]);
  for (const [i, x, z] of [[0, -.030, -.074], [1, .038, -.042]]) {
    const fruit = vessel([[0, .002], [.015, 0], [.032, .007], [.041, .025], [.040, .046], [.030, .061], [.012, .070], [0, .068]], 12).scale(1.11, 1, .94);
    b.geometry(pigment(fruit, [0xb88741, 0xab6650, 0x8c9154][i], .14), food, [at(x), base + .006, z]);
  }
  b.at(at(.100), base, -.121, .10, () => cheese(b, food));
}
export function wrappedParcel(b: PantryBuilder, food: THREE.Material, x: number, y: number, z: number, style: number) {
  const w = style % 2 ? .20 : .237, d = style % 2 ? .223 : .246, h = .072 + (style % 3) * .008;
  const p = (ww: number, dd: number, yy: number, r: number) => rectRing(ww, dd, r, yy, 0, 0, 1);
  const paper = loft([p(w * .81, d * .87, 0, .012), p(w, d, .017, .025), p(w * .96, d * .98, h * .76, .021), p(w * .76, d * .78, h, .013)]);
  b.geometry(pigment(paper, [0xc1ae8d, 0xacb3a1, 0xe1d3aa][style % 3], .08), food, [x, y, z]);
  b.geometry(pigment(new THREE.PlaneGeometry(w * .74, .025).rotateX(-Math.PI / 2), 0xe6dcbd), food, [x, y + h + .0004, z + .017]);
  b.geometry(pigment(new THREE.PlaneGeometry(.046, .047).rotateX(-Math.PI / 2), 0x9c7157), food, [x - .018, y + h + .0008, z + .020]);
}
export function doorProvisions(b: PantryBuilder, liner: THREE.Material, mid: number, chill: boolean, leafWidth: number, floors: readonly number[]) {
  // The floor tops, not the nominal bracket heights, support the heels. Every
  // bin travels with its own leaf, so the door carries real contents.
  const k = leafWidth / .75;
  floors.forEach((y, i) => {
    if (chill) {
      if (i % 3 === 0) groceryBottle(b, liner, mid - .105 * k, y, -.092, .030, 0x928757, .78, true);
      else if (i % 3 === 1) preserves(b, liner, mid + .085 * k, y, -.094, .030, 0xa26645);
      else preserves(b, liner, mid - .080 * k, y, -.095, .029, 0xb09958);
    } else {
      b.geometry(pigment(board(.118, .074, .059, .012, .004), 0xabb7ae), liner, [mid + (i % 2 ? .09 : -.09) * k, y + .0295, -.092]);
    }
  });
}
