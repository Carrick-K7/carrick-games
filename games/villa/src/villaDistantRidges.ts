import * as THREE from 'three';
import { VILLA_ESTATE_BOUNDS } from './villaEstateLayout.js';
import { villaAlpineSurface } from './villaAlpineSurface.js';
import { AlpineMesh, between, clamp, mix, multiply, pigment, smooth, type P3 } from './villaAlpineMesh.js';

type Side = 'west' | 'north' | 'east' | 'south';
/** Longitudinal survey: station (z on the lateral walls, x on the end walls), outward
 * distance to the arête, elevation, outward distance to the foot of the scree. These are
 * separate watersheds; neither the toe nor the skyline follows an offset of the estate. */
type Knot = readonly [number, number, number, number];
interface Range { side: Side; knots: Knot[]; seed: number; rear?: boolean }
const west: Range = { side: 'west', seed: 1.6, knots: [
  [-181,171,13,124],[-142,173,35,122],[-111,150,52,111],[-88,157,32,117],[-72,168,26,124],
  [-53,153,45,120],[-36,155,56,121],[-28,160,52,122],[-17,167,73,123],[-11,164,62,125],
  [-6,161,65,123],[7,153,48,122],[23,160,40,124],[34,171,28,126],[43,165,31,124],
  [63,158,53,125],[76,148,57,121],[81,145,52,116],[95,144,56,105],[115,141,32,95],
  [139,129,22,92],[164,136,39,99],[185,132,47,93],[213,150,25,115],[239,161,14,108],[281,207,5,139],
] };
const ranges: Range[] = [west,
  { side: 'north', seed: 8.3, knots: [
    [-192,141,12,103],[-154,153,43,93],[-121,139,51,82],[-101,126,36,79],[-78,129,40,85],
    [-53,139,62,89],[-46,145,58,86],[-36,141,69,84],[-21,132,45,91],[-5,124,26,85],
    [14,135,19,83],[29,130,22,79],[55,137,42,89],[64,145,39,92],[84,151,63,102],
    [89,151,59,101],[107,137,48,96],[129,128,31,93],[154,136,39,97],[189,149,23,106],[239,167,8,98],
  ] },
  { side: 'east', seed: 15.2, knots: [
    [-178,201,14,173],[-134,216,28,178],[-104,214,52,175],[-87,223,43,176],[-68,218,31,174],
    [-46,212,41,176],[-28,215,60,173],[-16,211,63,176],[-5,217,51,177],[8,220,55,175],
    [24,207,35,173],[49,204,24,173],[69,213,37,176],[83,219,53,175],[93,224,50,177],
    [111,216,69,175],[126,201,45,165],[153,178,28,141],[171,167,32,129],[194,177,47,136],[236,188,39,137],[279,203,9,142],
  ] },
  { side: 'south', seed: 20.5, knots: [
    [-185,245,10,193],[-145,252,45,196],[-127,261,53,204],[-109,249,43,204],[-94,245,47,200],
    [-67,239,31,196],[-40,247,47,210],[-28,252,68,210],[-19,251,59,212],[-12,254,63,210],
    [4,248,52,210],[26,236,31,207],[51,244,21,202],[71,255,28,212],[93,264,52,220],
    [112,273,63,220],[130,266,44,222],[148,258,37,220],[179,262,51,217],[228,279,13,223],
  ] },
  // Only the gaps expose these hanging snow basins beyond the primary divide. Their broad
  // glaciated summits are not a second lamination of the whole horizon.
  { side: 'west', seed: 27.4, rear: true, knots: [[-46,182,4,158],[-12,196,34,161],[21,207,68,170],[34,206,74,172],[47,210,70,169],[64,211,55,169],[93,194,39,162],[119,176,3,151]] },
  { side: 'north', seed: 33.6, rear: true, knots: [[-89,158,4,136],[-59,167,38,138],[-29,179,54,142],[-11,177,59,143],[9,174,43,142],[23,176,49,143],[39,181,45,146],[76,162,5,138]] },
];

function transect(range: Range, s: number) {
  const knots = range.knots;
  let i = 1; while (i + 1 < knots.length && s > knots[i][0]) i++;
  const a = knots[i-1], b = knots[i], t = clamp((s - a[0]) / (b[0] - a[0]));
  const u = mix(t, t * t * (3 - 2 * t), .20), seed = range.seed;
  const tooth = Math.sin(s * .69 + seed) + .57 * Math.sin(s * .357 - seed);
  let divide = mix(a[1], b[1], u), toe = mix(a[3], b[3], u), summit = mix(a[2], b[2], u);
  // The airfield occupies the outwash to x=155. A steep, visibly oblique front wall rises
  // just behind it, not beyond the visible fog range. A lower southern prow advances towards
  // the roadside while the peaks on its two shoulders remain farther down the valley.
  if (range.side === 'east') {
    const face = smooth(-125,-65,s)*(1-smooth(92,140,s));
    divide -= face * (15+2*Math.sin(s*.061)); toe -= face*Math.max(0,toe-171.4);
    // A side valley cuts behind the knoll opposite the apron; its high south wall remains
    // farther away than the knoll rather than swallowing both into one smooth incline.
    toe += 12.8*Math.exp(-(((s-15)/19)**2));
  }
  if (range.side === 'south') {
    const prow = smooth(-88,-28,s)*(1-smooth(36,107,s));
    divide -= 32*prow; toe -= 12*prow; summit -= 9*prow;
  }
  return { divide, summit: summit + tooth * (range.rear ? .46 : .94), toe };
}

/** Survey for the lake's low-frequency, broken reflection. Not a second mountain outline. */
export function villaWestDivide(z: number) { const t = transect(west, z); return { x: -t.divide, y: t.summit }; }

function groundPoint(side: Side, s: number, out: number, y: number): P3 {
  if (side === 'west') return [-out, y, s]; if (side === 'east') return [out, y, s];
  return [s, y, side === 'north' ? -out : out];
}
const levels = [0,.18,.34,.48,.60,.71,.81,.89,.95,1,1.23,1.73];
// Hanging corries feed separate avalanche fans. The fan spreads / wanders across the
// face as it descends; its neighbouring rock rib runs out in the apron of scree.
const corries: Record<Side, readonly [number,number,number][]> = {
  west: [[-106,15,9],[-37,13,-7],[-12,11,10],[61,17,-8],[93,12,6],[174,16,-10]],
  north: [[-131,14,-9],[-50,15,8],[-25,9,11],[53,12,10],[87,19,-4],[143,12,-13]],
  east: [[-106,14,5],[-33,17,-12],[-10,13,9],[65,16,-10],[97,20,12],[124,11,-6],[198,19,12]],
  south: [[-130,17,7],[-85,12,-8],[-34,14,-10],[-9,15,9],[92,14,9],[131,19,-10],[174,10,8]],
};
function cirque(range: Range, s: number, t: number) {
  let best = 0;
  for (const [hollow,spread,sweep] of corries[range.side]) {
    const distance = Math.abs(s-hollow-sweep*(1-t)-1.8*Math.sin(t*4.2+hollow));
    best = Math.max(best,1-smooth(.08,1,distance/(spread*(1.26-.46*t))));
  }
  return best;
}
function relief(range: Range, s: number, t: number) {
  const { divide, summit, toe } = transect(range, s), k = range.seed;
  const curve = .092*s + .66*Math.sin(.051*s+k) + k, drift = range.rear ? .38 : 1;
  // Tributary ravines wander off the fall line, divide around a spur, and fade into the fan.
  const incision = 1 - Math.abs(Math.sin(curve + (1-t) * (1.3 + .64*Math.sin(s*.032+k))));
  const horn = Math.cos(.153*s + .71*Math.sin(.039*s+k) + t*(1.7+.97*Math.cos(.028*s)));
  const bulge = t <= 1 ? Math.sin(t*Math.PI) : 0;
  const bowl = cirque(range,s,Math.min(t,1));
  const shift = bulge * drift * (3.7*Math.sin(s*.029+k) + 2.2*horn);
  const nose = .5+.5*horn;
  const out = mix(toe,divide,t) + bulge * drift * (divide-toe)*(.12*bowl+.04*incision-.12*nose**1.7);
  let y: number;
  if (t <= 1) {
    const base = .75*t**1.4 + .25*smooth(.48,.91,t);
    const ledge = smooth(.50,.69,t) * (1-smooth(.72,.93,t)) * (.09*nose-.057*bowl);
    y = mix(-1.56,summit,base) + summit*(bulge * (.13*horn - .135*incision**1.7 - .098*bowl + .075*Math.sin(curve*.39+k)) + ledge)*drift;
  } else {
    const q = (t-1)/.73;
    y = mix(summit,-1.63,q**1.32) + Math.sin(q*Math.PI) * (3*horn - 4*incision);
  }
  return { p: groundPoint(range.side, s+shift, out, y), incision, horn, bowl };
}
const slate = pigment(0x243a53), gneiss = pigment(0x687e95), iron = pigment(0x928576);
const turf = pigment(0x6e8366), dry = pigment(0x999a78), talus = pigment(0x90958c);
const firn = pigment(0xf3f7f8), blueIce = pigment(0x79a6cd);
interface FacePoint { p: P3; normal: P3; rock: P3; snow: P3; cover: number; index?: number }
function exposedPoint(range: Range, s: number, t: number): FacePoint {
  const { p, incision, horn, bowl } = relief(range,s,t);
  const along = relief(range,s+.24,t).p, across = relief(range,s,t+.003).p;
  const ax = along[0]-p[0], ay = along[1]-p[1], az = along[2]-p[2];
  const bx = across[0]-p[0], by = across[1]-p[1], bz = across[2]-p[2];
  let nx = ay*bz-az*by, ny = az*bx-ax*bz, nz = ax*by-ay*bx;
  const inv = (ny < 0 ? -1 : 1)/(Math.hypot(nx,ny,nz) || 1); nx *= inv; ny *= inv; nz *= inv;
  const sunFace = nx * -.67 + nz * .59;
  const strata = Math.sin(p[1]*.47 + s*.109 + range.seed + .83*Math.sin(s*.096));
  const grass = between(turf, dry, clamp(.43 + .29*horn + .21*Math.cos(s*.08)));
  const scree = between(talus, iron, clamp(.28 + .22*strata + .26*sunFace));
  const foot = between(grass, scree, smooth(1,17,p[1]+5*incision));
  const rock = between(slate, gneiss, clamp(.34+.42*sunFace + .21*strata - .24*incision + .12*horn));
  const substrate = between(foot, rock, smooth(6,20,p[1]+(1-ny)*9));
  const snow = between(blueIce, firn, clamp(.40 + .52*sunFace + .21*ny + .09*strata - .16*incision));
  // Snow survives below the firn line in lee chutes, not on sunny vertical slabs. The zero
  // contour cuts the actual triangle, giving a crisp, irregular scree/snow contact without
  // a texture, alpha blending, or disconnected white hats on an array of pointed hills.
  const altitude = p[1] - (range.rear ? 21 : 34) + 13*(ny-.45) - 5*sunFace + 9*incision**1.5 + 17*bowl - 5*horn + 2.8*strata;
  const grip = 69*(ny-.45) - 7*sunFace + 10*incision + 21*bowl - 7*horn + .45*(p[1]-37) + 2.8*strata;
  return { p, normal:[nx,ny,nz], rock: multiply(substrate,.95 + .07*strata), snow, cover: Math.min(altitude,grip) };
}
function addRange(mesh: AlpineMesh, range: Range) {
  const sections: FacePoint[][] = [], rows=range.rear ? [0,.32,.58,.80,1,1.73] : levels;
  for (let i = 0; i+1 < range.knots.length; i++) {
    const s = range.knots[i][0], d = range.knots[i+1][0] - s, n = Math.ceil(d/(range.rear ? 7 : 4.9));
    for (let k = 0; k < n; k++) sections.push(rows.map(t => exposedPoint(range,s + d*k/n,t)));
  }
  sections.push(rows.map(t => exposedPoint(range,range.knots[range.knots.length-1][0],t)));
  // A little moraine shows through at the ice margin. Both materials follow the SAME slope
  // normal across the contact, so neither side looks like a cut-out hanging in front of the other.
  const vertex = (v: FacePoint) => v.index ??= mesh.point(v.p,between(v.rock,v.snow,smooth(-7,7,v.cover)),'crag',v.normal);
  const edge = (a: FacePoint,b: FacePoint): FacePoint => {
    const t = a.cover/(a.cover - b.cover);
    return { p: between(a.p,b.p,t), normal:between(a.normal,b.normal,t), rock: between(a.rock,b.rock,t), snow: between(a.snow,b.snow,t), cover: 0 };
  };
  const triangle = (a: FacePoint, b: FacePoint, c: FacePoint) => {
    const same = a.cover >= 0;
    if (Math.min(a.cover,b.cover,c.cover)>-7 || Math.max(a.cover,b.cover,c.cover)<7) { mesh.top(vertex(a),vertex(b),vertex(c)); return; }
    // Rotate until A is on its own side of the snowline.
    if ((b.cover>=0) !== (c.cover>=0)) { if ((b.cover>=0) === same) [a,b,c] = [c,a,b]; else [a,b,c] = [b,c,a]; }
    const ab = edge(a,b), ac = edge(a,c);
    mesh.top(vertex(a),vertex(ab),vertex(ac));
    mesh.top(vertex(ab),vertex(b),vertex(c)); mesh.top(vertex(ab),vertex(c),vertex(ac));
  };
  for (let k = 1; k < sections.length; k++) {
    const a = sections[k-1], b = sections[k];
    for (let j = 1; j < rows.length; j++) {
      if ((k+j)%2) { triangle(a[j-1],b[j-1],a[j]); triangle(a[j],b[j-1],b[j]); }
      else { triangle(a[j-1],b[j-1],b[j]); triangle(a[j-1],b[j],a[j]); }
    }
  }
}

type Buttress = readonly [head: number, tail: number, width: number, throwMetres: number, upper: number, lower: number];
const ribs: Record<Side, Buttress[]> = {
  west:[[-101,-89,7,3.4,.91,.44],[-23,-11,8.4,6.8,.975,.30],[-3,8,4.2,3.9,.81,.41],[73,59,8.3,5.1,.94,.36],[96,111,5.5,3.1,.86,.42],[173,163,6,3.8,.94,.34]],
  north:[[-127,-109,7.5,3.7,.88,.34],[-54,-65,7.4,4.1,.86,.40],[-35,-24,8.1,6.9,.975,.31],[-20,-13,4.3,3.3,.80,.45],[84,69,8.7,5.6,.94,.37]],
  east:[[-103,-90,8,5.2,.92,.38],[-25,-14,7.3,6,.96,.32],[7,12,4.6,3.1,.81,.43],[108,88,9.1,5.3,.95,.35],[191,182,6.7,4,.88,.41]],
  south:[[-121,-108,9,4.8,.90,.37],[-27,-39,7.8,5.7,.97,.34],[-13,-1,5.5,4.1,.88,.46],[109,91,9.2,5,.92,.31],[171,158,6,3.6,.87,.44]],
};
function addButtresses(mesh: AlpineMesh, range: Range) {
  // Bedrock projects out through the firn. Different throws, shears and heads give the
  // primary faces a broad bench, a near-vertical joint and a thin lee-chute at different
  // depths. Every toe, head and outside lip runs back *under* the existing mountain shell.
  for (const [head,tail,width,thrust,hi,lo] of ribs[range.side]) {
    let previous: number[]=[];
    for (const [j,q] of [0,.13,.27,.345,.39,.54,.61,.645,.79,.89,1].entries()) {
      const t=mix(lo,hi,q), shoulder=Math.sin(q*Math.PI)**.65, rake=.69*Math.sin(head);
      const s=mix(tail,head,q) + shoulder*(2.1*Math.sin(5.4*q+head)+rake*3.1);
      const section=[-1,-.51,-.21,.08,.39,.66,1].map((u,k)=>{
        const seam=.09*Math.sin(q*6+head), ridge=Math.max(0,1-Math.abs(u-seam))**.68;
        const ledge=(j===3 || j===6) ? 1.22 : (j===4 || j===7) ? .72 : 1;
        const w=width*(.45+.62*shoulder)*(.96+.15*Math.sin(q*11+head+u*.3));
        const p=relief(range,s+w*u,t).p, throwOut=shoulder*ridge*thrust*ledge;
        if(range.side==='west')p[0]+=throwOut;else if(range.side==='east')p[0]-=throwOut;
        else if(range.side==='north')p[2]+=throwOut;else p[2]-=throwOut;
        p[1] += throwOut*.66 - (2.1-1.9*ridge*shoulder);
        const scar = between(slate,gneiss,clamp(.41+.26*u+.15*Math.sin(j*2.31+head)-.13*Math.cos(k*3.13)));
        const shelf=(j===3 || j===6) && u<.04 && q>.29 ? .44 : (u<-.47 && q>.49 ? .22 : 0);
        return mesh.point(p,between(scar,blueIce,shelf),'crag');
      });
      if(previous.length)mesh.join(previous,section,!!(j%2));previous=section;
    }
  }
}

export function addVillaDistantRidges(parent: THREE.Object3D, cx: number, cz: number): THREE.Mesh {
  const terrain = new AlpineMesh(); for (const range of ranges) { addRange(terrain,range); if(!range.rear)addButtresses(terrain,range); }
  const material = villaAlpineSurface('alpine/snow-gneiss-and-scree',.94);
  const mesh = terrain.mount(parent, 'villa-distant-ridges', material), b = VILLA_ESTATE_BOUNDS;
  mesh.position.set(cx-(b.minX+b.maxX)/2,0,cz-(b.minZ+b.maxZ)/2);
  return mesh;
}
