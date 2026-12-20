import { roundedLoop, ovalLoop, type P2, type P3 } from './villaVehicleSections.js';
import { GRAND_JET_SECTIONS, grandJetSection, VILLA_GRAND_JET as D } from './villaGrandJetModelDatums.js';
import { J, clamp, ease, mix, type JetStock } from './villaGrandJetModelStock.js';

type UV = P2; // unrolled longitudinal station / meridian in radians, NOT a texture
const crown = Math.PI / 2;
const area = (p: UV[]) => p.reduce((a, v, i) => { const w = p[(i + 1) % p.length]; return a + v[0] * w[1] - v[1] * w[0]; }, 0);
function orient(p: UV[]) { return area(p) < 0 ? p.reverse() : p; }
function roundCorners(poly: readonly (readonly [number, number])[], cut: number): UV[] {
  const q: UV[] = [];
  for (let i = 0; i < poly.length; i++) {
    const v = poly[i], a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length];
    for (let j = 0; j <= 4; j++) { const t = j / 4; q.push([v[0] + cut * ((1 - t) ** 2 * (a[0] - v[0]) + t * t * (b[0] - v[0])),
      v[1] + cut * ((1 - t) ** 2 * (a[1] - v[1]) + t * t * (b[1] - v[1]))]); }
  }
  return orient(q);
}
function angle(z: number, y: number) { const s = grandJetSection(z); return Math.asin(clamp((y - s.cy) / s.ry, -1, 1)); }
function aperture(poly: UV[], kind: 'flight' | 'oval' | 'door') {
  const p = orient(poly), zs = p.map(v => v[0]), ts = p.map(v => v[1]);
  return { p, kind, z0: Math.min(...zs), z1: Math.max(...zs), t0: Math.min(...ts), t1: Math.max(...ts) };
}
function ports(side: number) {
  const holes = [
    ...D.flightPanes.map(p => aperture(roundCorners(p.outline, p.cornerFraction), 'flight')),
    ...D.windows.z.map(z => aperture(ovalLoop(D.windows.width / 2, D.windows.height / 2, 30)
      .map(([dz, dy]): UV => [z + dz, angle(z + dz, D.windows.y + dy)]), 'oval')),
  ];
  if (side < 0) holes.push(aperture(roundedLoop(D.door.width, D.door.top - D.door.bottom, D.door.radius, 5)
    .map(([dz, dy]): UV => [D.door.z + dz, angle(D.door.z + dz, (D.door.top + D.door.bottom) / 2 + dy)]), 'door'));
  return holes;
}

/** Split one convex skin cell along a convex aperture. Kept polygons and the
 * glazing partition have exactly shared boundaries. No discarded-fragment mask,
 * closed ellipsoid under a painted window, or front-facing dark proxy. */
function split(poly: UV[], a: UV, b: UV, between: (p: UV, q: UV, f: number) => UV): [UV[], UV[]] {
  const inside: UV[] = [], outside: UV[] = [];
  const distance = (q: UV) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
  for (let i = 0; i < poly.length; i++) {
    const q = poly[i], r = poly[(i + 1) % poly.length], da = distance(q), db = distance(r);
    (da >= 0 ? inside : outside).push(q);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const intersection = between(q, r, da / (da - db));
      inside.push(intersection); outside.push(intersection);
    } else if (da === 0) outside.push(q);
  }
  return [inside, outside];
}
function tint(a: number, b: number, t: number) {
  const ch = (i: number) => Math.round(mix((a >>> i) & 255, (b >>> i) & 255, t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
/** Meridian rows of the paint scheme. A bronze cheat line leaves the radome
 * low, sweeps up over the cabin and dies into the tail cone; the barrel above
 * the window line stays pearl with a straight upper stringer. */
function rows(z: number) {
  const run = (z - D.noseZ) / (D.tailZ - D.noseZ), lift = ease((z - 3.6) / 8.4);
  const sweep = -.345 - .13 * Math.sin(run * Math.PI) + .92 * lift;
  const taper = .23 + .77 * Math.sin(Math.PI * clamp(run)) ** .58;
  const a = sweep - .12 * taper, b = sweep + .075 * taper;
  const spring = Math.max(-.15, b + .07);
  return [...Array.from({ length: 6 }, (_, i) => mix(-crown, a, i / 5)), sweep - .030 * taper, sweep,
    sweep + .024 * taper, sweep + .050 * taper, b, mix(b, spring, .50), spring,
    ...Array.from({ length: 8 }, (_, i) => mix(spring, crown, (i + 1) / 8))];
}
function lacquer(row: number, z: number) {
  const lift = ease((z - 1) / 8);
  if (row < 5) return tint(J.belly, J.green, row / 5);
  return [tint(J.spruce, J.green, lift), J.copper, J.ivory, J.mist, J.highlight][row - 5] ?? J.ivory;
}

export function grandJetPressureStock(fixed: JetStock, glazing: JetStock, leaf: JetStock) {
  const frames = new Map<number, ReturnType<typeof frame>>();
  function frame(z: number) {
    const s = grandJetSection(z), l = grandJetSection(z - .006), r = grandJetSection(z + .006);
    return { ...s, dc: (r.cy - l.cy) / .012, dx: (r.rx - l.rx) / .012, dy: (r.ry - l.ry) / .012 };
  }
  function at(z: number) { let f = frames.get(z); if (!f) { f = frame(z); frames.set(z, f); } return f; }
  for (const side of [-1, 1]) {
    // A new cut vertex on an existing triangulated edge belongs on the edge's
    // chord, not back on the mathematical cylinder. Otherwise an unsplit
    // neighbour and its subdivided edge can admit pinpricks of background.
    type Die = [x: number, y: number, nx: number, ny: number];
    const cut = new WeakMap<UV, Die>();
    function die(uv: UV): Die {
      let p = cut.get(uv);
      if (!p) { const [z, t] = uv, f = at(z), x = Math.abs(Math.abs(t) - crown) < 1e-12 ? 0 : side * Math.cos(t), y = Math.sin(t);
        p = [f.rx * x, f.cy + f.ry * y, x, y]; cut.set(uv, p); }
      return p;
    }
    function between(a: UV, b: UV, t: number): UV {
      const uv: UV = [mix(a[0], b[0], t), mix(a[1], b[1], t)], p = die(a), q = die(b);
      cut.set(uv, [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t), mix(p[3], q[3], t)]); return uv;
    }
    function point(uv: UV, off = 0): P3 { const [x, y, nx, ny] = die(uv); return [x + off * nx, y + off * ny, uv[0]]; }
    function normal([z, t]: UV, facing: number): P3 {
      const f = at(z), c = Math.cos(t), s = Math.sin(t), x = side * c / f.rx, y = s / f.ry;
      const n = -(c * c * f.dx / f.rx + y * (f.dc + f.dy * s)), k = facing / Math.hypot(x, y, n);
      return [x * k, y * k, n * k];
    }
    const patch = (stock: JetStock, p: UV[], off: number, face: number, colour: number) => {
      if (p.length < 3 || Math.abs(area(p)) < 1e-11) return;
      const ids = p.map(uv => stock.vertex(point(uv, off), normal(uv, face), colour));
      for (let i = 2; i < ids.length; i++) stock.triangle(ids[0], ids[i - 1], ids[i]);
    };
    const holes = ports(side);
    const zs = [...new Set([...GRAND_JET_SECTIONS.map(v => v[0]), ...Array.from({ length: 61 }, (_, i) => mix(D.noseZ, D.tailZ, i / 60))])].sort((a, b) => a - b);
    for (let i = 1; i < zs.length; i++) {
      const l = zs[i - 1], r = zs[i], u = rows(l), v = rows(r);
      for (let j = 0; j < u.length - 1; j++) {
        let cells: UV[][] = [[[l, u[j]], [r, v[j]], [r, v[j + 1]], [l, u[j + 1]]]];
        const lo = Math.min(u[j], v[j]), hi = Math.max(u[j + 1], v[j + 1]), paint = lacquer(j, (r + l) / 2);
        for (const h of holes) {
          if (h.z0 >= r || h.z1 <= l || h.t0 >= hi || h.t1 <= lo) continue;
          const keep: UV[][] = [];
          for (const cell of cells) {
            // An aperture bounding rectangle also contains four solid corners.
            // A separating edge proves those cells intact: do not shred them
            // into slivers along the extensions of every previous gasket edge.
            const separated = h.p.some((a, k) => {
              const b = h.p[(k + 1) % h.p.length];
              return cell.every(q => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) <= 0);
            });
            if (separated) { keep.push(cell); continue; }
            let inside = cell;
            for (let k = 0; k < h.p.length && inside.length >= 3; k++) {
              const [remain, scrap] = split(inside, h.p[k], h.p[(k + 1) % h.p.length], between);
              if (scrap.length >= 3) keep.push(scrap); inside = remain;
            }
            if (h.kind === 'door') { patch(leaf, inside, -.004, 1, paint); patch(leaf, inside, -.047, -1, J.lining); }
            else patch(glazing, inside, -.014, 1, h.kind === 'flight' ? 0xe0eeec : 0xb7d0cb);
          }
          cells = keep;
        }
        for (const cell of cells) {
          patch(fixed, cell, 0, 1, paint);
          // The pressure shell carries its own inner face for the whole body,
          // not only behind the cabin liner. The flight deck has no cabin
          // lining ahead of it, so without this the pilot would look straight
          // through the skin above and beside the windscreen.
          if (r <= D.cabin.end + .6) patch(fixed, cell, -.039, -1, J.lining);
        }
      }
    }
    for (const hole of holes) {
      // Split even the long sloping front-window edges on the meridians of the
      // mandrel; a four-corner flat face would cut deeply into this curved nose.
      // The frame follows the cut edge itself. Each sample keeps the point on
      // the aperture edge, the surface normal there and the direction that
      // leaves the aperture, so the band width is a real distance instead of a
      // scale about a centroid. A scaled ring buckles where the edge is long
      // and leaves burrs along the crown; an offset ring cannot.
      type Sample = { p: P3; n: P3; out: P3 };
      const rim: Sample[] = [];
      const count = hole.p.length;
      for (let i = 0; i < count; i++) {
        const a = hole.p[i], b = hole.p[(i + 1) % count];
        // Outside of a counter clockwise polygon is to the right of its edge.
        const nz = b[1] - a[1], nt = -(b[0] - a[0]);
        const mid = grandJetSection((a[0] + b[0]) / 2), tm = (a[1] + b[1]) / 2;
        const mer: P3 = [-side * mid.rx * Math.sin(tm), mid.ry * Math.cos(tm), 0];
        const raw: P3 = [mer[0] * nt, mer[1] * nt, nz];
        const len = Math.hypot(raw[0], raw[1], raw[2]) || 1;
        const outward: P3 = [raw[0] / len, raw[1] / len, raw[2] / len];
        // Split even the long sloping front-window edges on the meridians of
        // the mandrel; a four-corner flat face would cut deeply into this nose.
        const steps = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / .145));
        for (let k = 0; k < steps; k++) {
          const f = k / steps, uv: UV = [mix(a[0], b[0], f), mix(a[1], b[1], f)];
          const da = die(a), db = die(b);
          rim.push({ p: [mix(da[0], db[0], f), mix(da[1], db[1], f), mix(a[0], b[0], f)],
            n: normal(uv, 1), out: outward });
        }
      }
      // A corner leans on the edge before it, so the offset band stays even.
      for (let i = 0; i < rim.length; i++) {
        const prev = rim[(i - 1 + rim.length) % rim.length].out, next = rim[(i + 1) % rim.length].out;
        const s: P3 = [rim[i].out[0] + prev[0] + next[0], rim[i].out[1] + prev[1] + next[1], rim[i].out[2] + prev[2] + next[2]];
        const l = Math.hypot(s[0], s[1], s[2]) || 1;
        rim[i].out = [s[0] / l, s[1] / l, s[2] / l];
      }
      const ring = (w: number, h: number): P3[] => rim.map(r => [r.p[0] + r.out[0] * w + r.n[0] * h,
        r.p[1] + r.out[1] * w + r.n[1] * h, r.p[2] + r.out[2] * w + r.n[2] * h]);
      const door = hole.kind === 'door', wide = hole.kind === 'flight' ? .010 : hole.kind === 'oval' ? .020 : .030;
      fixed.loft([ring(wide, .002), ring(wide * .50, .010), ring(0, .006)], door ? J.machined : J.ivory, [side, 0, 0], false, false);
      fixed.loft([ring(0, .006), ring(-wide * .65, -.006), ring(-wide * .65, -.029), ring(0, -.044)], J.seal, [side, 0, 0], false, false);
      if (door) leaf.loft([ring(-.005, -.004), ring(-.005, -.047)], J.graphite, [side, 0, 0], false, false);
    }
  }
  for (const z of [D.noseZ, D.tailZ]) {
    const f = at(z), ring = ovalLoop(f.rx, f.ry, 32).map(([x, y]): P3 => [x, y + f.cy, z]);
    fixed.polygon(ring, z < 0 ? J.ivory : J.graphite, [0, 0, Math.sign(z)]);
  }
}
