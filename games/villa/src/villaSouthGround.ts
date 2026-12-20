import * as THREE from 'three';
import { NatureMesh, type P3 } from './villaNatureGeometry.js';
import { growWoodlandTree } from './villaWoodland.js';
import { WOODLAND_KINDS } from './villaWoodlandAtlas.js';
import { AirportStock } from './villaAirportStock.js';
import { SOUTH_ROADS, offset, southRoadMargin } from './villaSouthRoads.js';
import { southSigns } from './villaSouthSigns.js';
import { SOUTH, southHeight, VILLA_GOLF } from './villaSouth.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';

const up: P3 = [0, 1, 0];
const green = 0x779755,
  edge = 0xebe4d2;
const yAt = (x: number, z: number) =>
  z < 224 ? villaTerrainGroundHeight(x, z) * Math.min(1, (224 - z) / 44) : southHeight(x, z);

/** Individual sectors are frustum culled, including while flying. Keep
 * whole circuits out of the house's shadow and mirror draw lists. */
export function createVillaSouth(parent: THREE.Object3D, foliage: THREE.Material) {
  const root = new THREE.Group();
  root.name = 'south-park';
  parent.add(root);
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.91 });
  const ink = new THREE.Color();
  function batch(m: NatureMesh, name: string) {
    const mesh = new THREE.Mesh(m.geometry(true), paint);
    mesh.name = name;
    root.add(mesh);
  }
  const point = (mesh: NatureMesh, x: number, z: number, y: number, colour: number) =>
    mesh.point([x, y, z], 1, undefined, ink.setHex(colour).toArray() as P3);
  // Short approach and a broad, continuous playing surface.
  function meadow(x0: number, z0: number, x1: number, z1: number, step: number) {
    const turf = new NatureMesh();
    const w = Math.ceil((x1 - x0) / step),
      h = Math.ceil((z1 - z0) / step);
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++) {
        const x = x0 + (i * (x1 - x0)) / w,
          z = z0 + (j * (z1 - z0)) / h;
        const k = point(
          turf,
          x,
          z,
          yAt(x, z) - (x < -1660 ? 0.48 : z > 290 && z < 570 ? 0.16 : 0.043),
          (i + 3 * j) % 7 < 3 ? 0x778652 : 0x707f4d,
        );
        if (i && j) {
          turf.tri(k - w - 2, k - 1, k);
          turf.tri(k - w - 2, k, k - w - 1);
        }
      }
    batch(turf, 'south / meadows');
  }
  meadow(-14, 163, 44, 224, 3);
  meadow(-1400, 224, 58, SOUTH.north, 17);
  // Tile the distant ground to avoid submitting a 10 km-wide mesh from
  // an indoor window. Use finer cells where the road climbs the escarpment.
  for (let x = SOUTH.west; x < SOUTH.east; x += 800)
    for (let z = SOUTH.north; z < SOUTH.south; z += 800) {
      meadow(x, z, Math.min(SOUTH.east, x + 800), Math.min(SOUTH.south, z + 800), z === SOUTH.north ? 20 : 34);
    }
  for (const { width, name, sections, lift: h, closed, guarded, rail } of SOUTH_ROADS) {
    for (let i = 1; i < sections.length; ) {
      const m = new NatureMesh(),
        end = Math.min(sections.length, i + 90);
      for (; i < end; i++) {
        const a = sections[i - 1],
          b = sections[i],
          half = width / 2;
        const vertex = (p: typeof a, d: number, y: number, c: number) => {
          const x = p.x + d * p.nx,
            z = p.z + d * p.nz;
          return point(m, x, z, yAt(x, z) + y, c);
        };
        const band = (left: number, right: number, h: number, c: number) => {
          const a0 = vertex(a, left, h, c),
            a1 = vertex(a, right, h, c),
            b0 = vertex(b, left, h, c),
            b1 = vertex(b, right, h, c);
          m.tri(a0, a1, b1);
          m.tri(a0, b1, b0);
        };
        band(-half, half, h, closed ? 0x505457 : 0x747571);
        for (const sign of [-1, 1]) {
          const e = half * sign;
          band(e, e - sign * 0.18, h + 0.008, edge);
          band(e, e + sign * (closed ? 1.1 : 0.48), h + 0.006, closed ? (i % 2 ? 0xb74938 : edge) : 0xb4a893);
          if (closed) {
            band(e + sign * 1.1, rail * sign, h - 0.009, 0x879173);
            if (guarded[i]) {
              const wall = (d: number, low: number, high: number, c: number) => {
                const a0 = vertex(a, d, low, c),
                  a1 = vertex(a, d, high, c),
                  b0 = vertex(b, d, low, c),
                  b1 = vertex(b, d, high, c);
                m.tri(a0, b0, b1);
                m.tri(a0, b1, a1);
              };
              const d = rail * sign;
              wall(d, 0.19, 0.84, 0xb0b6b3);
              wall(d - sign * 0.022, 0.43, 0.52, 0x58605f);
              band(d, d - sign * 0.14, 0.84, 0xe1e3dd);
              // Shielded supporting post. Both faces use the same sampled grade.
              const p = vertex(a, d, 0, 0x646968),
                q = vertex(a, d, 0.83, 0x676d6a);
              const r = vertex(a, d + 0.16 * sign, 0.83, 0x676d6a),
                t = vertex(a, d + 0.16 * sign, 0, 0x646968);
              m.tri(p, q, r);
              m.tri(r, t, p);
            }
          }
        }
      }
      batch(m, name);
    }
  }
  southSigns(root, paint);
  const b = new AirportStock(root, 'south / golf', paint);
  const oval = (x: number, z: number, w: number, d: number, y: number, c: number) =>
    b.fan(
      [x, y, z],
      Array.from(
        { length: 40 },
        (_, i): P3 => [x + w * Math.cos((i * Math.PI) / 20), y, z + d * Math.sin((i * Math.PI) / 20)],
      ),
      c,
      up,
    );
  for (const [i, hole] of VILLA_GOLF.entries()) {
    const { tee, green: g, metres: l } = hole;
    b.at(tee.x, southHeight(tee.x, tee.z), tee.z, Math.atan2(g.x - tee.x, g.z - tee.z), () => {
      const axis = (t: number) => 9 * Math.sin(t * Math.PI * 2);
      for (let j = 0; j < 8; j++)
        b.sheet(
          1,
          36,
          (u, v) => {
            const t = 0.07 + 0.92 * v,
              w = 13 + 7 * Math.sin(v * Math.PI) ** 0.5 + 2 * Math.cos(10 * t);
            return [axis(t) + ((j + u) / 4 - 1) * w, 0.012, t * l];
          },
          j % 2 ? 0x799b53 : 0x70934e,
          up,
        );
      for (const side of [-1, 1]) {
        oval(17 * side, l - 18 + side * 8, 7, 11, 0.022, 0xd6bd84);
        b.box(side * 3, 0.135, 0, 0.5, 0.25, 0.45, 0xf8eed6);
      }
      oval(0, 0, 7, 6, 0.02, green);
      oval(0, l, 16, 17, 0.031, 0x8bab59);
      oval(0, l, 13, 14, 0.037, 0x95b861);
      oval(0, l, 0.12, 0.12, 0.043, 0x253929);
      b.rod([0, 0, l], [0, 2.6, l], 0.037, 0xf6f0dd);
      b.sheet(4, 1, (u, v) => [u * 1.12, 2.59 - v * (0.72 - 0.63 * u), l + 0.12 * Math.sin(u * 5)], 0xbb3628, up);
      if (i % 3 === 1) oval(-27, 0.54 * l, 11, 44, 0.021, 0x508682);
    });
  }
  b.finish();
  // Mix five real branching habits and vary the instance colour, height
  // and azimuth. Batches cover a short length of perimeter each.
  const trees = WOODLAND_KINDS.map((kind, i) => {
    const tree = new NatureMesh();
    growWoodlandTree(tree, tree, [0, 0, 0], kind, i === 1 ? 15 : 12, i === 1 ? 2.6 : 4.3, 0.38);
    return tree.geometry(true);
  });
  const dummy = new THREE.Object3D();
  // Rows form short instanced sectors. Reject any planting inside a
  // carriageway, including the neighbouring side of a tight hairpin.
  function grove(points: { x: number; z: number }[]) {
    for (let k = 0; k < trees.length; k++) {
      const selected = points.filter((p, j) => j % 5 === k && southRoadMargin(p) && p.z >= 168);
      if (!selected.length) continue;
      const instances = new THREE.InstancedMesh(trees[k], foliage, selected.length);
      instances.name = 'south / ' + WOODLAND_KINDS[k];
      root.add(instances);
      selected.forEach(({ x, z }, j) => {
        const seed = x * 0.73 - z * 0.39;
        dummy.position.set(x, yAt(x, z) - (x < -1660 ? 0.48 : 0.05), z);
        dummy.rotation.y = seed;
        dummy.scale.setScalar(0.9 + 0.18 * Math.sin(seed * 3));
        dummy.updateMatrix();
        instances.setMatrixAt(j, dummy.matrix);
        instances.setColorAt(j, ink.setHex(k === 3 && j % 3 !== 1 ? 0xf49454 : k === 1 ? 0xfcef93 : 0xe6f8d9));
      });
    }
  }
  function belt(x: number, z: number, x1: number, z1: number, spacing = 8) {
    const count = Math.ceil(Math.hypot(x1 - x, z1 - z) / spacing),
      angle = Math.atan2(z1 - z, x1 - x);
    for (let start = 0; start < count; start += 100) {
      grove(
        Array.from({ length: Math.min(100, count - start) }, (_, j) => {
          const i = start + j,
            w = 2.6 * Math.sin(i * 137.4),
            t = (i + 0.35) / count;
          return { x: x + t * (x1 - x) - w * Math.sin(angle), z: z + t * (z1 - z) + w * Math.cos(angle) };
        }),
      );
    }
  }
  for (const road of SOUTH_ROADS) {
    const dense = road.name === 'nordschleife',
      stride = dense ? 2 : road.closed ? 5 : 3;
    for (let start = 0; start < road.sections.length; start += 78) {
      const points = [];
      for (let i = start; i < Math.min(start + 78, road.sections.length); i += stride) {
        for (const sign of [-1, 1]) {
          const p = road.sections[i];
          points.push(offset(p, sign * (19 + 3 * Math.sin(i * 0.91))));
          if (dense) points.push(offset(p, sign * (31 + 7 * Math.cos(i * 0.23))));
        }
      }
      grove(points);
    }
  }
  const { west, east, south, north } = SOUTH;
  belt(west, north, west, south);
  belt(west, south, east, south);
  belt(east, south, east, north);
  // Trace the northern setback around the entry grounds, leaving the
  // drive and both sides of the runway approach clear.
  belt(west, north, -1396, north);
  belt(-1396, north, -1396, 228);
  belt(-1396, 228, -8, 228);
  belt(36, 228, 54, 228);
  belt(54, 228, 54, north);
  belt(54, north, east, north);
  for (let x = 180; x <= 1400; x += 610) belt(x, 620, x, 1600, 14);
  return root;
}
