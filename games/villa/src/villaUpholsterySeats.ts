import * as THREE from 'three';
import { sheet, type Point } from './villaFurnitureForms.js';
import { measuredSheet } from './villaUpholsteryFinish.js';

const sq = (v: number) => v * v;
const bump = (x: number, z: number, w: number, d: number) => Math.exp(-sq(x / w) - sq(z / d));
const cols = [-1, -.83, -.56, -.27, 0, .27, .56, .83, 1], rows = [-1, -.78, -.38, 0, .34, .71, 1];
export type PadUse = 'seat' | 'chaise' | 'back' | 'reclining';

/** The crown is cut on the straight grain, the boxing on the bias around the
 * perimeter. Under the sitter the field spreads laterally; no button tufts or
 * radial pinwheel vertices. The welt is an actual return in the same surface. */
export function tailoredPad(w: number, d: number, h: number, use: PadUse, wear: number, lean: number) {
  const back = use === 'back' || use === 'reclining', hide = use === 'reclining', front: Point[] = [];
  const pos: number[] = [], tex: number[] = [], chart: number[] = [], colors: number[] = [], ids: number[] = [];
  const add = (p: Point, u: number, v: number, value: number) => { const n = pos.length / 3; pos.push(...p); tex.push(u, v); chart.push(p[0] / w + .5, p[2] / d + .5); colors.push(value, value, value); return n; };
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < cols.length; i++) {
    const u = cols[i], v = rows[j], corner = Math.abs(u) ** 5 * Math.abs(v) ** 5;
    const field = (1 - u ** 4) * (1 - v ** 4), pressedZ = use === 'chaise' ? .42 : .08;
    const x = w * u * .5 * (1 - .099 * corner - (back ? .053 * Math.max(0, v) ** 2 : 0));
    const z = d * v * .5 * (1 - .118 * corner) + (back ? .037 * (1 - u * u) * Math.max(0, v) ** 2 + lean * .015 * u - .032 * Math.max(0, v) ** 3 * bump(u - lean * .37, 0, .29, 1) : 0);
    const hip = .68 * bump(u - lean * .19, v - pressedZ, .54, .54) + .32 * bump(u + .18, v - pressedZ + .18, .37, .54);
    const lumbar = .37 * bump(u + lean * .12, v + .42, .85, .39), shoulder = hide ? .22 * bump(u, v - .75, .73, .29) : 0;
    const tuck = back ? .10 * bump(Math.abs(u) - .58, v - (.25 + .21 * u), .18, .22) : .09 * bump(Math.abs(u) - .76, v - .53 + u * .28, .18, .21);
    let rise = back ? .24 + .29 * field + lumbar + shoulder - tuck - (hide ? .16 : .095) * bump(u - .10 * lean, v - .16, .52, .46) :
      .25 + .34 * field - (wear * hip + tuck) * field;
    rise += .034 * u * lean + .025 * v + (back ? .045 * u * v * lean : 0);
    // Draw the fabric diagonally in from the back seam, with the neighbouring
    // ridge easing away from the groove. Keep the boxed rim and seat height.
    const rear = back ? -v : v;
    const pull = Math.abs(u) - (.60 + .30 * rear + .07 * lean);
    const fold = bump(pull, rear - .56, .115, .42);
    const roll = bump(pull + .20, rear - .52, .17, .46);
    rise += field * (.076 * roll - .105 * fold);
    // Round over the leading edge and pull back at the corners. Keep the
    // seam diameter and the underlying load-bearing samples independent.
    if (use !== 'reclining') rise += .086 * u*u * (1 - u*u) * Math.max(0,-rear)**4
      - .036 * Math.abs(u*v)**3;

    const point: Point = [x, h * rise, z]; front.push(point);
    // Paired seat/back contacts face opposite ends of their respective cuts.
    // Darken only the return against the other cushion, leaving the free edge lit.
    const join = Math.max(0, rear) ** 2, gap = u ** 6;
    const pressure = back ? .093 * bump(u - lean * .17, v - .11, .57, .42) : .34 * hip * wear;
    add(point, x, z, Math.max(.171,1.028 - .532 * join - .40 * gap - 1.28 * pressure + .092 * roll - .26 * fold - .44 * tuck));
    if (i && j) { const a = j * cols.length + i; ids.push(a - cols.length - 1, a - 1, a - cols.length, a - cols.length, a - 1, a); }
  }
  const nx = cols.length, nz = rows.length, rim: number[] = [];
  for (let i = 0; i < nx; i++) rim.push(i);
  for (let j = 1; j < nz; j++) rim.push(j * nx + nx - 1);
  for (let i = nx - 2; i >= 0; i--) rim.push((nz - 1) * nx + i);
  for (let j = nz - 2; j > 0; j--) rim.push(j * nx);
  let previous: number[] = [], run = 0; const distances = [0];
  for (let i = 1; i <= rim.length; i++) { const a = front[rim[i - 1]], b = front[rim[i % rim.length]]; run += Math.hypot(a[0] - b[0], a[2] - b[2]); distances.push(run); }
  // Proud cord, tucked stitch line, straight gusset and a rolled-under hem.
  for (let band = 0; band < 5; band++) {
    const line: number[] = [];
    for (let i = 0; i <= rim.length; i++) {
      const r = rim[i % rim.length], p = front[r], u = p[0] * 2 / w, v = p[2] * 2 / d;
      const outset = [0, .0054, -.0056, -.002, -.023][band];
      const by = band === 0 ? p[1] : band === 1 ? p[1] - .005 : band === 2 ? p[1] - .013 : band === 3 ? -.285 * h : -.45 * h;
      const q: Point = [p[0] + u * outset, by, p[2] + v * outset];
      const contact = 1 - .25 * Math.max(0,back ? -v : v) ** 2 - .24 * u ** 6;
      line.push(add(q, distances[i], by, [.68, 1.17, .29, .735, .325][band] * contact));
      if (band && i) ids.push(previous[i - 1], previous[i], line[i], previous[i - 1], line[i], line[i - 1]);
    }
    previous = line;
  }
  // The chair back is visible from behind. Dish a broad panel inside its rolled
  // edge instead of closing it with a perfectly flat wall between headrests.
  const center = add([lean * .035, -(back ? .58 : .45) * h, back ? .06 * d : 0], 0, 0, .91);
  const bottom = previous.slice(0, -1).map(v => add([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], pos[v * 3], pos[v * 3 + 2], .9));
  for (let i = 0; i < bottom.length; i++) ids.push(center, bottom[i], bottom[(i + 1) % bottom.length]);
  const g = new THREE.BufferGeometry(); g.setIndex(ids); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(chart, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.computeVertexNormals(); return g;
}

/** A separate ticking bag with a flattened bearing patch and a real pressed
 * knife edge. An envelope cuff consumes cloth on one end, the ears pull towards
 * the filling; the lower half doesn't mirror a floating, inflated upper half. */
export function casedPillow(w: number, d: number, h: number, use: 'bed' | 'lumbar' | 'floor', used: boolean) {
  const us = [-1, -.82, -.56, -.25, .06, .33, .62, .69, .76, 1], vs = [-1, -.79, -.45, -.11, .24, .58, .80, 1];
  const g = sheet(us, vs, (u, v, under) => {
    const a = Math.abs(u), b = Math.abs(v), brim = 1 - Math.max(a, b) ** 3;
    const crown = Math.sqrt(Math.max(0, (1 - u * u) * (1 - v * v)));
    const ear = a ** 3 * b ** 3, dart = bump(a - .74, b - (.65 + .18 * u), .103, .30);
    const cuff = bump(u - .69, 0, .04, 5) * brim;
    const nx = u * w * .5 * (1 - .083 * b * b + .090 * ear) + (used ? .008 * v * (1 - a) : 0);
    const nz = v * d * .5 * (1 - .118 * a * a + .052 * ear) + .014 * u * b * (used ? 1 : .38);
    const edge = (use === 'bed' ? -.22 : -.05) + .10 * u * v + (use === 'floor' ? .02 : .075) * ear;
    const land = use === 'bed' ? -.49 : -.47;
    const head = used ? .105 * bump(u - .22, v - .24, .31, .39) : .034 * bump(u, v, .5, .49);
    const ny = under ? Math.max(land, edge - .034 - .48 * crown) : edge + (use === 'bed' ? .78 : .62) * crown - .12 * dart - .039 * cuff - head;
    return [nx, h * ny, nz];
  });
  const color: number[] = [], uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i) * 2 - 1, v = uv.getY(i) * 2 - 1;
    let shade = Math.abs(u - .69) < .015 ? .86 : u > .7 ? .95 : Math.abs(u) === 1 || Math.abs(v) === 1 ? .89 : 1;
    if (use === 'lumbar') {
      const dart = bump(Math.abs(u)-.76, Math.abs(v)-(.65+.18*u), .16, .28);
      shade *= 1.09 - .47*Math.abs(u)**4 - .34*Math.abs(v)**4 - .29*dart - .28*Math.max(0,-v);
    }
    color.push(shade, shade, shade);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); return measuredSheet(g, w, d);
}

/** A thick, folded lap blanket hooked over the long cushion, away from the
 * seated eye. Follow the real toe and return inwards, with an uneven folded end. */
export function chaiseThrow(w: number, pad: THREE.BufferGeometry) {
  // Share the first three rows of the actual crown, including its diagonal
  // splits. Independent cuts can bridge a rounded corner and expose the welt.
  const top = pad.getAttribute('position'), vs = [-1, -.83, -.54, -.424, -.40, .10, 1];
  const g = sheet(cols, vs, (u, v, under) => {
    const row = Math.max(0, vs.indexOf(v) - 4), i = row * cols.length + cols.indexOf(u);
    const drop = Math.max(0, (-.40 - v) / .60), turn = Math.min(1, drop / .04) * Math.PI / 2;
    const fold = .029 * bump(u + .47 - .12 * v, v - .36 * u, .24, .86) + .022 * bump(u - .37, v - .22, .16, .87);
    // Turn the thickness with the hanging face, purl clear of the raised
    // cord and stop above the upholstered plinth.
    const wool = under ? 0 : .010 + fold;
    return [top.getX(i), top.getY(i) + .002 + wool * Math.cos(turn) - (.140 + .008 * u) * drop,
      top.getZ(i) - (.012 + .007 * u ** 2 + wool) * Math.sin(turn) - .005 * Math.sin(Math.PI * drop)];
  });
  // Undyed wool picked across the exposed turn. The hem shares the pressed
  // blanket surface so it cannot float away from the chaise.
  const rgb: number[] = [], uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i) * 2 - 1, v = uv.getY(i) * 2 - 1;
    const stripe = bump(0, v + .83, 1, .04);
    const shade = 1 - .22 * bump(u + .15, v + .05, .20, .80) - .24 * Math.abs(u) ** 8 - .17 * v ** 8;
    rgb.push(shade + 1.57 * stripe, shade + 1.22 * stripe, shade + .74 * stripe);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  return measuredSheet(g, w * .90, .76);
}
