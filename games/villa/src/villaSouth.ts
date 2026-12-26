import north from './villaNordschleife.json' with { type: 'json' };
import shanghai from './villaShanghai.json' with { type: 'json' };

export interface SurveyPoint {
  x: number;
  z: number;
}
const blend = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
export const SOUTH = { west: -8850, east: 1630, north: 395, south: 5190 };

/** Smooth, reconstructed hillside. All wheel contacts, road edges, trees
 * and camera anchors share the same height function. */
export function southHeight(x: number, z: number) {
  const rise = blend((z - 292) / 275) * 30;
  if (x >= -1670) return rise;
  const valley = blend((z - 710) / 3890);
  return (
    rise +
    blend((-x - 1670) / 2700) *
      (302 - valley * (261 + 17 * Math.sin(0.004 * x - 0.003 * z) + 9 * Math.sin(0.006 * z + 0.004 * x)))
  );
}

export function inSouth(x: number, z: number, r = 0) {
  if (z < 156 || !Number.isFinite(x + z + r)) return false;
  return (
    (z <= SOUTH.north + r && Math.abs(x - 14) + r <= 6.1) ||
    (z >= 224 + r && z <= SOUTH.north + r + 8 && x >= -1400 + r && x <= 58 - r) ||
    (z >= SOUTH.north + r && z <= SOUTH.south - r && x >= SOUTH.west + r && x <= SOUTH.east - r)
  );
}

const dist = (a: SurveyPoint, b: SurveyPoint) => Math.hypot(b.x - a.x, b.z - a.z);
const positions = (a: number[][]): SurveyPoint[] => a.map(([x, z]) => ({ x, z }));
/** The two public-domain plan traces and the kilometre calibration are
 * independent of the connectors. One unit on the road is one metre. */
function survey(
  id: string,
  name: string,
  zh: string,
  metres: number,
  width: number,
  raw: number[][],
  origin: SurveyPoint,
  access: number[][],
) {
  const shape = positions(raw);
  shape.push(shape[0]);
  const k = metres / shape.slice(1).reduce((d, p, i) => d + dist(p, shape[i]), 0);
  const route = shape.map((p) => ({ x: origin.x + p.x * k, z: origin.z + p.z * k }));
  const entry = route.reduce((a, b) => (b.z < a.z ? b : a));
  const approach = positions(access);
  approach.push({ x: entry.x, z: entry.z - 70 }, entry);
  return { id, name, zh, metres, width, route, approach, entry };
}
export const VILLA_CIRCUITS = [
  survey('nordschleife', 'Nordschleife', '纽北', 20832, 10.5, north, { x: -3000, z: 930 }, [
    [14, 278],
    [-40, 305],
    [-166, 334],
    [-480, 348],
    [-900, 350],
    [-1200, 399],
    [-2390, 422],
    [-3180, 486],
    [-3390, 538],
  ]),
  survey('shanghai', 'Shanghai International Circuit', '上海国际赛车场', 5451, 15, shanghai, { x: -720, z: 960 }, [
    [-166, 334],
    [-234, 384],
    [-345, 534],
    [-415, 567],
  ]),
];
export const SOUTH_DRIVE = positions([
  [14, 179],
  [14, 278],
  [14, 408],
  [55, 480],
  [140, 523],
  [285, 540],
  [765, 561],
]);
// Two returning loops. Bend the short third and sixth across the ends
// to give consecutive greens and tees a short, safe walk between holes.
const nine = [4, 5, 3, 4, 4, 3, 5, 4, 4];
export const VILLA_GOLF = [0, 1].flatMap((side) => {
  const lengths = side ? [382, 525, 176, 405, 356, 158, 498, 396, 375] : [371, 512, 164, 394, 362, 182, 491, 386, 359];
  const starts = [
    [0, 0],
    [0, 416],
    [32, 984],
    [200, 944],
    [200, 505],
    [234, 120],
    [452, 125],
    [549, 562],
    [467, 44],
  ];
  const angles = [0, 0, Math.PI / 2, Math.PI, Math.PI, Math.PI / 2, 0, Math.PI, -Math.PI / 2];
  return nine.map((par, i) => {
    const [dx, dz] = starts[i],
      tee = { x: 790 + (side ? 1 : -1) * (dx + 42), z: 620 + dz };
    const a = (side ? 1 : -1) * angles[i],
      metres = lengths[i];
    return {
      number: side * 9 + i + 1,
      par,
      metres,
      tee,
      green: { x: tee.x + metres * Math.sin(a), z: tee.z + metres * Math.cos(a) },
    };
  });
});

export function southLocation(x: number, z: number) {
  if (x > 100 && z > 500) return { id: 'golf', name: 'Golf course · 18 holes', zh: '高尔夫球场 · 18 洞' };
  if (x < -1670) return VILLA_CIRCUITS[0];
  if (x < -280 && z > 480) return VILLA_CIRCUITS[1];
  return { id: 'south-drive', name: 'South drive', zh: '南苑林荫道' };
}
