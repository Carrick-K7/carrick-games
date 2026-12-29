import { crownChart, caseChart } from './villaSeatCharts.js';
import * as THREE from 'three';
import { sheet, type Point } from './villaFurnitureForms.js';
import { measuredSheet } from './villaUpholsteryFinish.js';

const sq = (v: number) => v * v;
const bump = (x: number, z: number, w: number, d: number) => Math.exp(-sq(x / w) - sq(z / d));
// Extra control stations are concentrated at the four shoulders.
const cols = [-1, -.937, -.83, -.56, -.27, 0, .27, .56, .83, .937, 1];
const rows = [-1, -.916, -.78, -.38, 0, .34, .71, .897, 1];
export type PadUse = 'seat' | 'chaise' | 'back' | 'reclining';

/** The crown is cut on the straight grain, the boxing on the bias around the
 * perimeter. Under the sitter the field spreads laterally; no button tufts or
 * radial pinwheel vertices. The welt is an actual return in the same surface. */
export function tailoredPad(w: number, d: number, h: number, use: PadUse, wear: number, lean: number) {
  const back = use === 'back' || use === 'reclining', hide = use === 'reclining', front: Point[] = [];
  const pos: number[] = [], tex: number[] = [], chart: number[] = [], colors: number[] = [], ids: number[] = [];
  const add = (p: Point, u: number, v: number, value: number) => { const n = pos.length / 3; pos.push(...p); tex.push(u, v); chart.push(p[0] / w + .5, p[2] / d + .5); colors.push(value, value, value); return n; };
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < cols.length; i++) {
    const u = cols[i], v = rows[j], corner = Math.abs(u * v) ** 3.59;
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

    // Ease a shallow finger-width tuck into the boxing, with a small
    // return beside each tuck. Neither pulls on the middle of the seat.
    const above = Math.abs(v) - .867, edge = Math.abs(u) - .914;
    const grip = Math.sin(15*u + 2.1*lean - v*3.7)*.035*bump(0,above,1,.11)
      + Math.cos(12*v - u*2.3 + lean)*.029*bump(edge,0,.095,1);
    rise += grip * Math.min(1,field * 3.5) * (hide ? .57 : 1);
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
  const cord: Point[]=[];
  for (let i = 1; i <= rim.length; i++) { const a = front[rim[i - 1]], b = front[rim[i % rim.length]]; run += Math.hypot(a[0] - b[0], a[2] - b[2]); distances.push(run); }
  // Proud cord, tucked stitch line, straight gusset and a rolled-under hem.
  for (let band = 0; band < 5; band++) {
    const line: number[] = [];
    for (let i = 0; i <= rim.length; i++) {
      const r = rim[i % rim.length], p = front[r], u = p[0] * 2 / w, v = p[2] * 2 / d;
      const outset = [0, .0054, -.0056, -.002, -.023][band];
      const by = band === 0 ? p[1] : band === 1 ? p[1] - .005 : band === 2 ? p[1] - .013 : band === 3 ? -.285 * h : -.45 * h;
      const q: Point = [p[0] + u * outset, by, p[2] + v * outset];
      if(band===1 && i<rim.length) cord.push(q);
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
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.computeVertexNormals();
  crownChart(g, cols, rows, rim);
  g.userData.upholsteryCord = cord;
  return g;
}

/** Compact the bottom of the backrest over the occupied seat. Work along
 * the sofa vertical so its rake and the ends of the welt stay in register.
 * Keep a rounded underside instead of clipping the back to a plane. */
export function setBackrest(g: THREE.BufferGeometry, width: number, long: boolean,
  lean: number, cinema: boolean) {
  const rake = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-1.31 + lean*.041, lean*.019, lean*.029));
  const n = rake.elements, y0=.930 + .009*lean, z0=(cinema?.384:.300) + .007*lean;
  // Raked sets press the lower seam into the worn side of its seat.
  const settle = long ? .0087 : cinema ? .00865+.00145*lean : .00485+.00325*lean;
  const lift = (x:number,y:number,z:number):Point => {
    const height = n[1]*x+n[5]*y+n[9]*z+y0;
    if(height>=.823)return [x,y,z];
    const along = n[2]*x+n[6]*y+n[10]*z+z0;
    const u = (n[0]*x+n[4]*y+n[8]*z+.005*lean)*2/width;
    const end = THREE.MathUtils.smoothstep(Math.abs(u),.55,.985);
    const rear = THREE.MathUtils.smoothstep(along,.217,.377);
    const full = long ? .666 : .688;
    const toe = full - (full-.641)*end - (full-.644)*rear*(1-.75*end);
    const base = cinema ? .574 : .593;
    const rise = toe-settle+.295*(height-base);
    const dy = THREE.MathUtils.smoothstep(.823-height,0,.136)*(rise-height);
    return [x+n[1]*dy,y+n[5]*dy,z+n[9]*dy];
  };
  const p=g.getAttribute('position');
  for(let i=0;i<p.count;i++)p.setXYZ(i,...lift(p.getX(i),p.getY(i),p.getZ(i)));
  g.userData.upholsteryCord=g.userData.upholsteryCord.map((v:Point)=>lift(...v));
  g.computeVertexNormals();
  return g;
}

/** Pinched ends, a slightly compressed lower edge and a turned pair of
 * darts. Lay out the cloth at the lip more densely than over the filling,
 * so grazing light can follow the change from crown to knife edge. */
function lumbarCase(w: number, d: number, h: number, used: boolean) {
  const stations = (count: number) => Array.from({ length: count + 1 }, (_, i) => {
    const t = 2*i/count - 1;
    return .28*t + .72*Math.sin(Math.PI*.5*t);
  });
  const colors: number[] = [], roll = d < .25;
  const g = sheet(stations(24), stations(18), (u, v, under) => {
    const a = Math.abs(u), b = Math.abs(v), ear = (u*v)**6;
    const tall = Math.sqrt((1-u*u)*(1-v*v));
    const v0 = .61 + .15*u - .09*v;
    const tuck = bump(a - (.61+.21*b), b - v0, .082, .30);
    const gather = bump(a - (.48+.17*b), b - v0, .104, .32);
    const shoulder = bump(a-.855, v-.18*u, .146, .63);
    const cuff = bump(u-.695,0,.044,1.71);
    const field = Math.min(1,tall*3.45);
    const corner = .031*ear;
    const x = u*w*.5*(1-.082*b*b-corner-.023*shoulder)
      + (used ? .008*v*(1-u*u) : 0);
    const z = v*d*.5*(1-.116*a*a-corner)
      + .014*u*b*(used ? 1 : .38) - .006*u*u*v*(1-b);
    // The edge is continuous. Stop the gathers before the front and
    // back turn in together, keeping real thickness under the pressed tip.
    const seam = -.05 + .10*u*v + .075*ear + .024*Math.sin(9*u+3*v)*b**5;
    const head = used ? .105*bump(u-.22, v-.24, .31,.39) : .034*bump(u,v,.5,.49);
    const ripple = .024*Math.cos(15*v-4*u)*shoulder+.018*Math.sin(15*u-3*v)*a*a*b*b;
    const pull = (.069*gather-.103*tuck+ripple)*(roll ? .49 : 1)-.034*cuff-head;
    const crest = .025*bump(Math.max(a,b)-.966,0,.022,1);
    const rise = under ? Math.max(-.47,seam-.034-.48*tall) : seam+.62*tall+field*pull+crest;
    const shade = Math.max(.18,1.05-.37*a**5-.30*b**5-.28*Math.max(0,-v)
      + field*(.062*gather-.21*tuck-.095*cuff)+1.90*crest);
    colors.push(shade,shade,shade);
    return [x,h*rise,z];
  });
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  // Both exposed ears need a diagonal into the field. A split between
  // the neighbours across an ear isolates a single raised corner face.
  const ids = g.index!, side = 24*18*6;
  for (const at of [0, side-6, side, 2*side-6]) {
    const a = ids.getX(at), b = ids.getX(at+1), c = ids.getX(at+2);
    const opposite = ids.getX(at+(at < side ? 5 : 4));
    ids.set([a, b, opposite, a, opposite, c], at);
  }
  g.computeVertexNormals();
  caseChart(g);
  g.userData.villaLooseCushion = true;
  return measuredSheet(g,w,d);
}

/** A separate ticking bag with a flattened bearing patch and a real pressed
 * knife edge. An envelope cuff consumes cloth on one end, the ears pull towards
 * the filling; the lower half doesn't mirror a floating, inflated upper half. */
export function casedPillow(w: number, d: number, h: number, use: 'bed' | 'lumbar' | 'floor', used: boolean) {
  if (use === 'lumbar') return lumbarCase(w,d,h,used);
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
    const shade = Math.abs(u - .69) < .015 ? .86 : u > .7 ? .95 : Math.abs(u) === 1 || Math.abs(v) === 1 ? .89 : 1;
    color.push(shade, shade, shade);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); return measuredSheet(g, w, d);
}

/** A thick, folded lap blanket hooked over the long cushion, away from the
 * seated eye. Follow the real toe and return inwards, with an uneven folded end. */
export function chaiseThrow(w: number, pad: THREE.BufferGeometry) {
  // Share the first four rows of the actual crown, including its diagonal
  // splits. Independent cuts can bridge a rounded corner and expose the welt.
  const top = pad.getAttribute('position'), vs = [
    -1, -.975, -.936, -.83, -.691, -.54, -.46, -.45, -.44, -.43, -.42, -.41, -.40, -.209, .10, 1];
  const nose = vs.indexOf(-.40);
  const g = sheet(cols, vs, (u, v, under) => {
    const row = Math.max(0, vs.indexOf(v) - nose), i = row * cols.length + cols.indexOf(u);
    const drop = Math.max(0, (-.40 - v) / .60), turn = Math.min(1, drop / .10) * Math.PI / 2;
    const fold = .029 * bump(u + .47 - .12 * v, v - .36 * u, .24, .86) + .022 * bump(u - .37, v - .22, .16, .87);
    // Turn the thickness with the hanging face, purl clear of the raised
    // cord and stop above the upholstered plinth.
    const curl = .014 + .005 * u ** 2, apron = Math.max(0,(drop-.10)/.90);
    const plush = .010 + fold;
    const wool = under ? 0 : plush - .0027 * bump(0,v+.974,1,.027);
    const fall = curl*(1-Math.cos(turn))+(.140+.008*u-curl)*apron;
    const hem = .0028*bump(0,v+.972,1,.031);
    const pleat = (.0048+.0023*Math.sin(11*u-4*apron))*Math.sin(Math.PI*apron)+hem;
    // Fan the two outer columns around the curved corners. A purely
    // vertical return would cut straight through the new raised piping.
    const fan = Math.sin(turn) * Math.abs(u) ** 6;
    return [top.getX(i) + 0.012*u*fan, top.getY(i) + .002 + wool * Math.cos(turn) - fall,
      top.getZ(i) - (curl + wool) * Math.sin(turn) - pleat - 0.006*fan];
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
  // Develop the rounded toe on the outer face. A chart based on the
  // animation-free design stations alone would stretch both the diagonal
  // picks and the border on the upright face. Keep one unbroken repeat
  // through the turn and share the measured length with the reverse.
  const points=g.getAttribute('position'), along=[0];
  for(let j=1;j<vs.length;j++) {
    let paid=0;
    for(let i=0;i<cols.length;i++){
      const b=j*cols.length+i,a=b-cols.length;
      paid+=Math.hypot(points.getX(b)-points.getX(a),points.getY(b)-points.getY(a),points.getZ(b)-points.getZ(a));
    }
    along.push(along[j-1]+paid/cols.length);
  }
  const length=along[along.length-1];
  for(let i=0;i<uv.count;i++)uv.setY(i,along[Math.floor(i/cols.length)%vs.length]/length);
  caseChart(g);
  return measuredSheet(g, w * .90, length);
}
