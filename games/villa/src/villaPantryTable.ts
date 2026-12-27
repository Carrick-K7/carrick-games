import { bent, casting, sheet, turn, type FurnitureKit } from './villaFurnitureForms.js';
import { pantryGlass, pantryPart, wheelFinish } from './villaPantryFinish.js';

export function breakfastSetting(k: FurnitureKit) {
  const { m, put } = k, top = .0032;
  // Flat-folded linen mat; the short ends actually turn under rather than being
  // thick table boards. Glass is on the wood, outside its folded edge.
  const mat = sheet([-1, -.975, -.65, 0, .64, .975, 1], [-1, -.957, 0, .955, 1], (u, v, under) => {
    const edge = Math.abs(u) === 1 || Math.abs(v) === 1, xx = .266 * u + .0017 * Math.sin(v * 5) * u;
    return [xx, under ? 0 : edge ? .0019 : top, .181 * v + .027];
  });
  pantryPart(k, mat, 'linen');
  for (const x of [-.240, -.231]) {
    const ribbon = sheet([-1, 1], [-1, .02, 1], (u, v) => [x + u * .0018, top + .00025, v * .174 + .027], true);
    pantryPart(k, ribbon, 'indigo');
  }
  // Hand-wiped iron line between a celadon border and a pale porcelain well.
  // Retain the bare foot and flat centre supporting the napkin.
  const teal: [number, number, number] = [.077, .28, .25];
  const china = wheelFinish([[0, .0024, .55], [.051, .0024, .6], [.055, 0, .72], [.066, 0, .72],
    [.068, .00546, .67], [.099, .00756, .73], [.138, .01806, teal], [.1358, .021, [1.19, .68, .32]],
    [.132, .0205, teal], [.126, .020, [.121, .37, .36]], [.124, .0195, [1.15, 1.15, 1.33]],
    [.09, .0104, [.65, .69, .79]], [.07452, .008673, [1.1, 1.1, 1.26]], [0, .008673, .79]], 18);
  pantryPart(k, china, 'oatmeal', -.006, top, .024, 0, 0, 0, 'turned');
  // A napkin's lower leaf lies in the flat well, with a free upper corner.
  // r<=72 mm all the way around, so its underside doesn't slice the sloping rim.
  const support = top + .021 * .413;
  k.at(-.006, support, .024, -.16, () => {
    // A loosely folded linen fan pinched by a bent metal clasp. The upper
    // fold follows the lower leaf and drops towards its crease.
    const spread = (v: number) => .032 + .011 * Math.abs(v);
    const rise = (u: number, v: number) => .010 + .008 * v ** 2
      + (.0019 + .0032 * v ** 2) * Math.cos((u - .1) * Math.PI * 2 + .41 * v);
    const fold = sheet([-1, -.79, -.41, .10, .60, 1], [-1, -.81, -.18, .22, .77, 1], (u, v, under) =>
      [u * spread(v) + .003 * v, under ? .00015 : rise(u, v), .056 * v]);
    pantryPart(k, fold, 'indigo');
    for (const v0 of [.84, .92]) {
      const trim = sheet([-1, -.79, -.41, .10, .60, 1], [-1, 1], (u, a) => {
        const v = v0 + .014 * a, t = (v - .77) / .23;
        return [u * spread(v) + .003 * v, rise(u, .77) * (1 - t) + rise(u, 1) * t + .0003, .056 * v];
      }, true);
      pantryPart(k, trim, 'linen');
    }
    const clasp = sheet([-1, -.90, -.76, -.48, .32, .79, .93, 1], [-1, 1], (u, v, under) =>
      [u * .0364, .001 + .0155 * Math.sqrt(1 - u * u) - (under ? .001 : 0), .009 * v], false);
    pantryPart(k, clasp, 'brass');
  });
  // Four tines in a forged head, with a palm-sized, rounded handle. Spoon is
  // stamped from sheet — no arbitrary round toe under the bowl.
  const fork = [[-.006, -.098], [.007, -.098], [.006, .016], [.014, .037], [.014, .093], [.010, .093], [.0089, .056], [.0064, .056], [.0054, .095],
    [.0025, .095], [.001, .055], [-.0014, .055], [-.003, .095], [-.0058, .095], [-.0068, .056], [-.0092, .056], [-.0105, .093], [-.014, .093], [-.014, .037], [-.0056, .016]];
  pantryPart(k, casting(fork, .003), 'nickel', -.188, top + .0015, .039, -Math.PI / 2);
  const spoon = turn([[0, 0], [.010, .0008], [.018, .003], [.024, .008], [.0235, .010], [.018, .0055], [.010, .0035], [0, .003]], 12).scale(.86, 1, 1.37);
  pantryPart(k, spoon, 'nickel', .177, top, -.038);
  bent(k, m.steel, [[.177, top + .008, -.014, .0031], [.177, top + .009, .011, .004], [.177, top + .007, .100, .004],
    [.177, top + .0053, .137, .0053], [.177, top + .0048, .146, .0048]], 6);
  // Cut crystal. Use the house's existing glass batch, with a bright
  // rounded lip and alternating facets around a weighted, hollow base.
  const glass = pantryGlass(k);
  const tumble = wheelFinish([[0, .002, 7], [.023, .002, 7], [.025, 0, 2], [.033, 0, 18], [.035, .006, 32],
    [.036, .027, 7], [.040, .097, 10], [.0392, .099, 54], [.037, .0994, 27], [.0325, .015, 9], [.029, .011, 36], [0, .011, 13]], 16);
  const uv = tumble.getAttribute('uv'), light = tumble.getAttribute('color');
  for (let i = 0; i < uv.count; i++) {
    const even = Math.round(uv.getX(i) * 16) % 2 === 0;
    const glint = light.getX(i) * (even || uv.getY(i) > .6 ? 1 : .24);
    light.setXYZ(i, 1.68 * glint, glint, .76 * glint);
  }
  put(tumble, glass, .188, 0, -.200);
}

export function orchardBowl(k: FurnitureKit, x: number, y: number) {
  // Flatten the central food-contact bed; fruit feet really bear on its glaze.
  const bowl = wheelFinish([[0, .003, .7], [.075, .003, .55], [.080, 0, .62], [.091, 0, .77], [.095, .010, .80],
    [.159, .016, .45], [.192, .025, .66], [.216, .045, .83], [.230, .066, [.32, .44, .43]],
    [.232, .075, [.19, .28, .32]], [.229, .080, [1.49, .97, .39]], [.222, .081, [.09, .24, .23]],
    [.218, .077, [.26, .44, .42]], [.210, .059], [.189, .037, 1.15], [.167, .022, .88], [.152, .020, .69], [0, .020, .34]], 22);
  pantryPart(k, bowl, 'celadon', x, y, 0, 0, 0, 0, 'turned');
  for (const [i, dx, dz] of [[0, -.066, -.059], [1, .060, .059], [2, .074, -.066], [3, -.062, .073]]) {
    const r = i === 1 ? .064 : .059;
    const pear = wheelFinish([[0, .0018, .33], [r * .24, 0, .35], [r * .54, .004, .54],
      [r * .85, .018, .76], [r, .039], [r * .97, .063, 1.12], [r * .75, .081, 1.04],
      [r * .53, .101, 1.09], [r * .37, .125, 1.18], [r * .23, .132, .90], [0, .128, .46]], 14);
    const a = pear.getAttribute('position'), pigments = pear.getAttribute('color');
    for (let j = 0; j < a.count; j++) {
      const t = a.getY(j) / .132, angle = Math.atan2(a.getZ(j), a.getX(j));
      const lobe = 1 + .055 * Math.cos(5 * angle + i) * (1 - t) ** 2, light = pigments.getX(j);
      const blush = Math.max(0, Math.sin(angle - i * .9 + 1.3)) * Math.sin(Math.PI * t);
      a.setXYZ(j, a.getX(j) * lobe + (i % 2 ? .012 : -.010) * t ** 2, a.getY(j), a.getZ(j) * lobe);
      pigments.setXYZ(j, light * (1 + .29 * blush), light * (1 - .57 * blush), light * (1 - .56 * blush));
    }
    pear.computeVertexNormals();
    pantryPart(k, pear, i === 1 || i === 3 ? 'pear' : 'russet', x + dx, y + .020, dz, 0, 0, 0, 'turned', i);
    const sx = x + dx + (i % 2 ? .012 : -.010);
    bent(k, k.m.walnut, [[sx, y + .149, dz, .0026], [sx + .003, y + .162, dz + .001, .003], [sx + .006, y + .168, dz, .002]], 5);
    if (i === 1) continue;
    const leaf = sheet([-1, 0, 1], [0, .25, .61, .87, 1], (u, t, under) => {
      const width = .00055 + .014 * Math.sin(t * Math.PI) ** .73;
      return [u * width, .014 * Math.sin(t * 3.8) - .007 * t + u * width * (.82 - 1.25 * t)
        - .004 * Math.abs(u) * Math.sin(t * Math.PI) - (under ? .0005 : 0), (t - .01) * .057];
    });
    pantryPart(k, leaf, 'oil', sx + .003, y + .162, dz + .001, 0, [-1.86, 0, 1.45, -.43][i]);
  }
}
