// Dimensions in metres. WPBSA Rules, Section 1, equipment 1(a–g) and 2.
// Keep this module dependency-free: the offline modeller reads the same stock
// as the solver. A cloth-level cut, a rubber throat and a leather return are
// different surfaces. Only the rule dimensions are normative.
export type Vec = { x: number; y: number };
export type PocketProfile = {
  kind: 'corner' | 'middle';
  // Facing points from straight cushion to timber, local to the opening.
  jaw: Vec[];
  centreOffset: number;
  well: number;
  leatherStart: number;
  // [height from bed, radial clearance], bottom to top
  leather: [number, number][];
  linerDepth: number;
  linerRatio: number;
  provenance: 'model' | 'measured';
};
export type TableSpec = {
  length: number;
  width: number;
  radius: number;
  baulk: number;
  dRadius: number;
  blackOffset: number;
  bedHeight: number;
  railTop: number;
  railWidth: number;
  rubberDepth: number;
  rubberBottom: number;
  shoulderRadius: number;
  jawRadius: number;
  shoulderBlend: number;
  slateDepth: number;
  clothDepth: number;
  corner: PocketProfile;
  middle: PocketProfile;
};

// Interpolate the model stations with a continuous tangent, holding the
// straight rail tangent and the two limiting throat widths exactly.
function rounded(stations: Vec[], kind: PocketProfile['kind']) {
  const result: Vec[] = [];
  const tangent = stations.map((a, i) => {
    const b = stations[i + 1] ?? a,
      c = stations[i - 1] ?? a;
    let dx = b.x - c.x,
      dy = b.y - c.y;
    if (!i) dy = 0;
    if (kind === 'middle' && a.x < b.x && a.x < c.x) dx = 0;
    if (kind === 'corner' && a.x - a.y < b.x - b.y && a.x - a.y < c.x - c.y) dx = dy;
    const length = Math.sqrt(dx * dx + dy * dy);
    return { x: dx / length, y: dy / length };
  });
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1],
      b = stations[i];
    const size = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
    const steps = 4;
    for (let j = 0; j < steps; j++) {
      const u = j / steps,
        v = 1 - u;
      const interpolate = (k: keyof Vec) =>
        a[k] + (b[k] - a[k]) * u * u * (1 + 2 * v) + size * u * v * (v * tangent[i - 1][k] - u * tangent[i][k]);
      result.push({ x: interpolate('x'), y: interpolate('y') });
    }
  }
  result.push(stations[stations.length - 1]);
  return result;
}

function profile(kind: PocketProfile['kind'], jaw: Vec[]): PocketProfile {
  const corner = kind === 'corner';
  const well = corner ? 0.055 : 0.059;
  return {
    kind,
    jaw: rounded(jaw, kind),
    well,
    provenance: 'model',
    centreOffset: corner ? 0.031 : 0.077,
    leatherStart: corner ? 0.2 : 0.6,
    leather: [
      [-0.015, well - 0.004],
      [0, well],
      [0.001, well + 0.004],
      [0.016, corner ? 0.075 : 0.064],
      [0.027, corner ? 0.081 : 0.064],
      [0.075, corner ? 0.081 : 0.064],
    ],
    linerDepth: 0.12,
    linerRatio: 0.86,
  };
}

const railTop = 0.044;
export const TABLE: TableSpec = {
  length: 3.569,
  width: 1.778,
  radius: 0.02625,
  baulk: 0.737,
  dRadius: 0.292,
  blackOffset: 0.324,
  bedHeight: 0.864 - railTop,
  railTop,
  railWidth: 0.1885,
  rubberDepth: 0.107,
  rubberBottom: -0.001,
  shoulderRadius: 0.017,
  jawRadius: 0.0034,
  shoulderBlend: 0.07,
  slateDepth: 0.078,
  clothDepth: 0.002,
  corner: profile('corner', [
    { x: 0.07, y: 0 },
    { x: 0.06, y: -0.003 },
    { x: 0.052, y: -0.012 },
    { x: 0.041, y: -0.026 },
    { x: 0.03, y: -0.043 },
    { x: 0.017, y: -0.064 },
    { x: 0.003, y: -0.107 },
  ]),
  middle: profile('middle', [
    { x: 0.059, y: 0 },
    { x: 0.053, y: -0.002 },
    { x: 0.049, y: -0.009 },
    { x: 0.046, y: -0.018 },
    { x: 0.049, y: -0.03 },
    { x: 0.061, y: -0.056 },
    { x: 0.074, y: -0.107 },
  ]),
};

export const { length: W, width: H, radius: R, baulk: BAULK, dRadius: DR } = TABLE;
function pocket(index: number) {
  const middle = index % 3 === 1;
  const profile = middle ? TABLE.middle : TABLE.corner;
  const sx = middle ? 0 : index % 3 === 0 ? 1 : -1,
    sy = index < 3 ? 1 : -1;
  const reach = profile.centreOffset;
  const axis = { x: sx * Math.SQRT1_2, y: middle ? sy : sy * Math.SQRT1_2 };
  return {
    x: middle ? W / 2 : sx > 0 ? -reach : W + reach,
    y: sy > 0 ? -reach : H + reach,
    index,
    profile,
    axis,
    well: profile.well,
    openCos: Math.cos((middle ? Math.PI / 2 : Math.PI / 4) - profile.leatherStart),
  };
}
export const POCKETS = Array.from({ length: 6 }, (_, i) => pocket(i));
export type Pocket = (typeof POCKETS)[number];

const mirrorX = (p: Vec) => ({ x: W - p.x, y: p.y });
const mirrorY = (p: Vec) => ({ x: p.x, y: H - p.y });
const swap = (p: Vec) => ({ x: p.y, y: p.x });
const corner = TABLE.corner.jaw;
const middle = TABLE.middle.jaw.map((p) => ({ x: W / 2 - p.x, y: p.y }));
const returning = corner.slice(1).reverse();
const longRail = [corner[0], ...middle, ...returning];
const end = returning.map(swap);
const shortRail = [swap(corner[0]), mirrorY(swap(corner[0])), ...end.slice().reverse().map(mirrorY), ...end];
export const CUSHIONS = [
  longRail,
  longRail.map(mirrorX),
  longRail.map(mirrorY),
  longRail.map(mirrorX).map(mirrorY),
  shortRail,
  shortRail.map(mirrorX),
];

// A single bevel on the whole mesh is limited by the shortest edge
// of the pocket return. Define the rise from the nose here for both
// the ball sweep and the exported section of each rail.
export function shoulderAt(x: number, y: number) {
  const end = Math.min(x, W - x),
    side = Math.min(y, H - y);
  const run =
    end < side ? side - corner[0].x : Math.min(end - corner[0].x, Math.abs(x - W / 2) - TABLE.middle.jaw[0].x);
  const u = Math.max(0, Math.min(1, run / TABLE.shoulderBlend));
  return TABLE.jawRadius + (TABLE.shoulderRadius - TABLE.jawRadius) * u * u * (3 - 2 * u);
}

// Subdivide only the straight runs for the modelling tool. The horizontal
// collision outline remains one unbroken segment up to each tangent.
export function shoulderSections() {
  return CUSHIONS.map((poly) =>
    poly.flatMap((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        length = Math.sqrt(dx * dx + dy * dy);
      const sample = (t: number) => {
        const x = a.x + t * dx,
          y = a.y + t * dy;
        return { x, y, radius: shoulderAt(x, y) };
      };
      const points = [sample(0)];
      if (length > 0.4) {
        const step = TABLE.shoulderBlend / length / 5;
        for (let n = 1; n <= 6; n++) points.push(sample(n * step));
        for (let n = 6; n >= 1; n--) points.push(sample(1 - n * step));
      }
      return points;
    }),
  );
}

function arc(cx: number, cy: number, radius: number, from: number, to: number, steps: number): Vec[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return { x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius };
  });
}

function cap(p: Pocket) {
  const m = p.profile.kind === 'middle',
    ref = POCKETS[m ? 1 : 0];
  const angle = p.profile.leatherStart;
  const outer = TABLE.railWidth,
    depth = TABLE.rubberDepth;
  // Intersect the leather returns with the last section behind the throat.
  const jaw = m ? middle : corner;
  const throat = jaw.reduce((best, point) =>
    (m ? Math.abs(W / 2 - point.x) : point.x - point.y) < (m ? Math.abs(W / 2 - best.x) : best.x - best.y)
      ? point
      : best,
  );
  const clearance = Math.max(...p.profile.leather.map(([, radius]) => radius));
  const back = jaw.slice(jaw.indexOf(throat) + 1).filter((v) => m || v.x <= clearance + ref.x);
  const cut = arc(ref.x, ref.y, ref.well, angle, (m ? Math.PI : Math.PI / 2) - angle - Math.PI * 2, 72);
  const outline = m
    ? [
        { x: W / 2 - 0.0745, y: -outer },
        { x: W / 2 + 0.0745, y: -outer },
        { x: W / 2 + 0.0745, y: -depth },
        ...back.slice().reverse().map(mirrorX),
        ...cut,
        ...back,
        { x: W / 2 - 0.0745, y: -depth },
      ]
    : [
        { x: 0.04 - outer, y: -outer },
        { x: 0.0485, y: -outer },
        { x: 0.0485, y: -depth },
        ...back.slice().reverse(),
        ...cut,
        ...back.map(swap),
        { x: -depth, y: 0.06 },
        { x: -outer, y: 0.06 },
        ...arc(0.04 - outer, 0.04 - outer, 0.04, Math.PI, Math.PI * 1.5, 12),
      ];
  return outline.map((v) => ({ x: p.axis.x < 0 ? W - v.x : v.x, y: p.axis.y < 0 ? H - v.y : v.y }));
}
export const POCKET_CAPS = POCKETS.map(cap);
