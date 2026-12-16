import { W, H, POCKETS, CUSHIONS, type Vec } from './engine';

function arc(cx: number, cy: number, radius: number, from: number, to: number, steps: number): Vec[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return { x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius };
  });
}

// Open leather irons, not a rectangular plate with a second hole placed on top.
// Their inner edge meets the well; their outer ends meet the six wooden rails.
// The cushion-facing edges are copied from the collision outline.
const long = CUSHIONS[0],
  corner = POCKETS[0],
  middle = POCKETS[1];
const cornerJaw = long.slice(8, 12);
const cornerOutline: Vec[] = [
  { x: -0.1485, y: -0.1885 },
  { x: 0.0485, y: -0.1885 },
  { x: 0.0485, y: -0.107 },
  ...cornerJaw,
  ...arc(corner.x, corner.y, corner.well, 0.2, Math.PI / 2 - 0.2 - Math.PI * 2, 72),
  ...cornerJaw
    .slice()
    .reverse()
    .map((p) => ({ x: p.y, y: p.x })),
  { x: -0.107, y: 0.06 },
  { x: -0.1885, y: 0.06 },
  ...arc(-0.1485, -0.1485, 0.04, Math.PI, Math.PI * 1.5, 12),
];
const middleJaw = long.slice(5, 8);
const middleOutline: Vec[] = [
  { x: W / 2 - 0.0745, y: -0.1885 },
  { x: W / 2 + 0.0745, y: -0.1885 },
  { x: W / 2 + 0.0745, y: -0.107 },
  ...middleJaw
    .slice()
    .reverse()
    .map((p) => ({ x: W - p.x, y: p.y })),
  ...arc(middle.x, middle.y, middle.well, 0.6, Math.PI - 0.6 - Math.PI * 2, 72),
  ...middleJaw,
  { x: W / 2 - 0.0745, y: -0.107 },
];
export const POCKET_CAPS: Vec[][] = POCKETS.map((p, index) => {
  const outline = index === 1 || index === 4 ? middleOutline : cornerOutline;
  return outline.map((point) => ({
    x: index === 2 || index === 5 ? W - point.x : point.x,
    y: p.y > H / 2 ? H - point.y : point.y,
  }));
});
