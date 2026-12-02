import { cupInner, CUP_SIDES } from './villaTeaWare.js';

/** Volumes are m³, time is game seconds. Heights used to clip the pottery are
 * in its unscaled local metres, projected onto gravity (y cos θ − z sin θ). */
export const TEA_GRAVITY = 9.81;
export const TEA_GAIWAN_OUTLET = { x: 0, y: .0562, z: .0462 } as const; // outside of the rolled lip
const floor = cupInner[0][1], rim = cupInner[cupInner.length - 1];
const polygonArea = CUP_SIDES / 2 * Math.sin(2 * Math.PI / CUP_SIDES);
const clamp = (v: number) => Math.max(0, Math.min(1, v));
export function teaEase(t: number, a: number, b: number) { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); }

function uprightVolume(h: number) {
  let volume = 0;
  for (let i = 2; i < cupInner.length; i++) {
    const [r, y] = cupInner[i - 1], [R, Y] = cupInner[i];
    if (h <= y) break;
    const dy = Math.min(h, Y) - y, q = r + (R - r) * dy / (Y - y);
    volume += polygonArea / 3 * dy * (r * r + r * q + q * q);
  }
  return volume;
}
// A tasting cup, not a half-litre bowl: keep its back surface visible over
// the actual rolled near lip at the crouching guest's ordinary sightline.
export const TEA_TASTING_SCALE = 1.16;
export const TEA_TASTING_DOSE = uprightVolume(.037) * TEA_TASTING_SCALE ** 3; // 132.90 mL, 23.78 mm freeboard.

// Clip the exact faceted solid, not a cylinder/cone fit. Use half of its mirror-
// symmetric skin. A horizontal waterline cuts each triangle by two similar
// triangles; its wet area fraction multiplies the signed pyramid volume about
// a point on the plane. The missing cut face has zero volume about that point.
// The nine coefficients per face never change and aren't render resources.
const faces = (() => {
  const values: number[] = [];
  type P = readonly [number, number, number];
  const point = (r: number, y: number, j: number): P => { const a = 2 * Math.PI * j / CUP_SIDES; return [r * Math.cos(a), y, r * Math.sin(a)]; };
  function face(a: P, b: P, c: P) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = c[0] - a[0], Y = c[1] - a[1], Z = c[2] - a[2];
    const nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X;
    values.push(a[1], a[2], b[1], b[2], c[1], c[2], (nx * a[0] + ny * a[1] + nz * a[2]) / 3, ny / 3, nz / 3);
  }
  for (let j = -CUP_SIDES / 4; j < CUP_SIDES / 4; j++) {
    for (let i = 2; i < cupInner.length; i++) {
      const [r, y] = cupInner[i - 1], [R, Y] = cupInner[i];
      const a = point(r, y, j), b = point(R, Y, j), c = point(R, Y, j + 1), d = point(r, y, j + 1);
      face(a, b, c); face(a, c, d);
    }
    face([0, floor, 0], point(cupInner[1][0], floor, j), point(cupInner[1][0], floor, j + 1));
    face([0, rim[1], 0], point(rim[0], rim[1], j + 1), point(rim[0], rim[1], j));
  }
  return new Float64Array(values);
})();
function clippedVolume(h: number, c: number, s: number) {
  let v = 0;
  for (let i = 0; i < faces.length; i += 9) {
    const a = c * faces[i] - s * faces[i + 1], b = c * faces[i + 2] - s * faces[i + 3], d = c * faces[i + 4] - s * faces[i + 5];
    const lo = Math.min(a, b, d), hi = Math.max(a, b, d);
    if (h <= lo) continue;
    let wet = 1;
    if (h < hi) {
      const mid = a + b + d - lo - hi;
      wet = h < mid ? (h - lo) ** 2 / ((hi - lo) * (mid - lo)) : 1 - (hi - h) ** 2 / ((hi - lo) * (hi - mid));
    }
    v += wet * (faces[i + 6] - h * (c * faces[i + 7] - s * faces[i + 8]));
  }
  return Math.max(0, v);
}
export function teaLevelForVolume(volume: number, scale: number, pitch: number) {
  const v = Math.max(0, volume) / scale ** 3;
  if (pitch === 0) {
    // Invert a frustum analytically. The receiving vessel is upright for both
    // pours, so solving its moving strike point needs no iterative skin clips.
    let remaining = v;
    for (let i = 2; i < cupInner.length; i++) {
      const [r, y] = cupInner[i - 1], [R, Y] = cupInner[i];
      const cell = polygonArea / 3 * (Y - y) * (r*r + r*R + R*R);
      if (remaining <= cell) {
        const slope = (R - r) / (Y - y);
        return y + (Math.cbrt(r**3 + 3*slope*remaining/polygonArea) - r) / slope;
      }
      remaining -= cell;
    }
    return rim[1];
  }
  const c = Math.cos(pitch), s = Math.sin(pitch);
  let lo = floor * c, hi = rim[1] * c + rim[0] * Math.abs(s);
  for (let i = 1; i < cupInner.length; i++) lo = Math.min(lo, cupInner[i][1] * c - cupInner[i][0] * Math.abs(s));
  if (!v) return lo;
  for (let i = 0; i < 19; i++) {
    const m = (lo + hi) / 2;
    if (clippedVolume(m, c, s) < v) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}
// Tangent of the last wetted profile station to the low lip. Use this same
// limiting angle on the return stroke, rather than snapping to a preset tilt.
const drainedPitch = Math.atan(Math.max(...cupInner.slice(1,-1).map(([r,y]) => (rim[1]-y)/(rim[0]-r))));
function spillPitch(v: number, scale: number, head: number) {
  // These are the inner mouth and the rounded crest of teaCupShell's roll.
  const native = v / scale ** 3; let lo = 0, hi = drainedPitch + .025;
  if(native<1e-16)return drainedPitch;
  for (let i = 0; i < 18; i++) {
    const a = (lo + hi) / 2, c = Math.cos(a), s = Math.sin(a);
    const h = Math.max(rim[1] * c - rim[0] * s, .0574 * c - .0431 * s) + head / scale;
    if (clippedVolume(h, c, s) > native) lo = a; else hi = a;
  }
  return (lo + hi) / 2;
}

export interface TeaPulse { bead: number; start: number; open: number; neck: number; cut: number; after: number; last: number }
export const TEA_WATER_PULSE: Readonly<TeaPulse> = { bead: 1.035, start: 1.075, open: 1.145, neck: 1.52, cut: 1.635, after: 1.684, last: 1.74 };
export const TEA_INFUSION_PULSE: Readonly<TeaPulse> = { bead: .58, start: .64, open: .81, neck: 1.47, cut: 1.71, after: 1.778, last: 1.85 };
// An initial pendant pearl and two diminishing pinch-offs. Each has a real
// measure, rather than drawing extra decorative drops after paying the dose.
export const TEA_DROP_M3 = [.095e-6, .070e-6, .038e-6] as const;
const jetDose = TEA_TASTING_DOSE - TEA_DROP_M3[0] - TEA_DROP_M3[1] - TEA_DROP_M3[2];
const period = (p: TeaPulse) => (p.open - p.start) / 2 + p.neck - p.open + (p.cut - p.neck) / 2;
export function teaFlux(p: TeaPulse, t: number) { return jetDose / period(p) * teaEase(t, p.start, p.open) * (1 - teaEase(t, p.neck, p.cut)); }
function integral(t: number, a: number, b: number) { const u = clamp((t - a) / (b - a)); return (b - a) * u ** 3 * (1 - u / 2) + Math.max(0, t - b); }
export function teaDropTime(p: TeaPulse, i: number) { return i === 0 ? p.start : i === 1 ? p.after : p.last; }
export function teaDropGrowth(p: TeaPulse, t: number, i: number) { return teaEase(t, i === 0 ? p.bead : i === 1 ? p.cut : p.after, teaDropTime(p, i)); }
export function teaIssued(p: TeaPulse, t: number, received = false) {
  if (t <= p.bead) return 0;
  if (t >= p.last) return TEA_TASTING_DOSE;
  let v = jetDose * Math.min(1, (integral(t, p.start, p.open) - integral(t, p.neck, p.cut)) / period(p));
  for (let i = 0; i < 3; i++) v += TEA_DROP_M3[i] * (received ? +(t >= teaDropTime(p, i)) : teaDropGrowth(p, t, i));
  return Math.min(TEA_TASTING_DOSE, v);
}
export interface TeaDecantSample { lift: number; pitch: number; outFraction: number }
const firstPitch = spillPitch(TEA_TASTING_DOSE, 2.18, 0), drinkPitch = spillPitch(TEA_TASTING_DOSE, TEA_TASTING_SCALE, 0);
export function sampleTeaDecant(t: number, out: TeaDecantSample = { lift: 0, pitch: 0, outFraction: 0 }) {
  const p = TEA_INFUSION_PULSE, v = teaIssued(p, t);
  out.lift = teaEase(t, 0, .53) * (1 - teaEase(t, 2.02, 2.4)); out.outFraction = v / TEA_TASTING_DOSE;
  out.pitch = t < p.bead ? firstPitch * teaEase(t, .21, p.bead) : t < p.last ? spillPitch(TEA_TASTING_DOSE - v, 2.18, .00075 * Math.sqrt(teaFlux(p, t) * period(p) / jetDose)) : drainedPitch * (1 - teaEase(t, p.last, 2.21));
  return out;
}
export function sampleTeaSip(t: number, out: TeaDecantSample = { lift: 0, pitch: 0, outFraction: 0 }) {
  out.lift = teaEase(t, 0, .69) * (1 - teaEase(t, 2.03, 2.8)); out.outFraction = teaEase(t, .99, 1.84);
  out.pitch = t < .99 ? drinkPitch * teaEase(t, .52, .99) : t < 1.84 ? spillPitch(TEA_TASTING_DOSE * (1 - out.outFraction), TEA_TASTING_SCALE, 0) : drainedPitch * (1 - teaEase(t, 1.84, 2.32));
  return out;
}
/** Positive fall and positive downward launch velocity; stable at small heights. */
export function teaFlightTime(fall: number, down: number) { return fall <= 0 ? 0 : 2 * fall / (Math.sqrt(down ** 2 + 2 * TEA_GRAVITY * fall) + down); }
