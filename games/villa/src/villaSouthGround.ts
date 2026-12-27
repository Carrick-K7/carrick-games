import * as THREE from 'three';
import { NatureMesh, type P3 } from './villaNatureGeometry.js';
import { WOODLAND_KINDS } from './villaWoodlandAtlas.js';
import { chartSouthPavement, southPavement, southSpecies, southTree, southTreeScale } from './villaSouthFinish.js';
import { golfFinishes } from './villaGolfFinish.js';
import { createGolfGround } from './villaGolfGround.js';
import { SOUTH_ROADS, offset, southRoadMargin } from './villaSouthRoads.js';
import { southSigns } from './villaSouthSigns.js';
import { GOLF_TREES, type GolfTree } from './villaGolfCourse.js';
import { SOUTH, southHeight, type SurveyPoint } from './villaSouth.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';

const edge = 0xebe4d2;
const yAt = (x: number, z: number) =>
  z < 224 ? villaTerrainGroundHeight(x, z) * Math.min(1, (224 - z) / 44) : southHeight(x, z);

/** Individual sectors are frustum culled, including while flying. Keep
 * whole circuits out of the house's shadow and mirror draw lists. */
export function createVillaSouth(parent: THREE.Object3D, foliage: THREE.Material) {
  const root = new THREE.Group();
  root.name = 'south-park';
  parent.add(root);
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.91 });
  const finishes = golfFinishes();
  const ink = new THREE.Color();
  function batch(m: NatureMesh, name: string, material = paint) {
    const mesh = new THREE.Mesh(m.geometry(true), material);
    mesh.name = name;
    root.add(mesh);
    return mesh.geometry;
  }
  const point = (mesh: NatureMesh, x: number, z: number, y: number, colour: number) =>
    mesh.point([x, y, z], 1, undefined, ink.setHex(colour).toArray() as P3);
  // Short approach and a broad, continuous playing surface.
  function meadow(x0: number, z0: number, x1: number, z1: number, step: number) {
    const turf = new NatureMesh();
    const course = x1 > 100 && x0 < 1510 && z1 > 570 && z0 < 1720;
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
          x > 68 && z > 530 && z < 1750 ? ((i + 3 * j) % 7 < 3 ? 0x557d43 : 0x517843) :
            (i + 3 * j) % 7 < 3 ? 0x778652 : 0x707f4d,
        );
        if (i && j) {
          turf.tri(k - w - 2, k - 1, k);
          turf.tri(k - w - 2, k, k - w - 1);
        }
      }
    batch(turf, 'south / meadows', course ? finishes.rough : paint);
  }
  meadow(-14, 163, 44, 224, 3);
  meadow(-1400, 224, 58, SOUTH.north, 17);
  // Tile the distant ground to avoid submitting a 10 km-wide mesh from
  // an indoor window. Use finer cells where the road climbs the escarpment.
  for (let x = SOUTH.west; x < SOUTH.east; x += 800)
    for (let z = SOUTH.north; z < SOUTH.south; z += 800) {
      meadow(x, z, Math.min(SOUTH.east, x + 800), Math.min(SOUTH.south, z + 800), z === SOUTH.north ? 20 : 34);
    }
  const pavement = southPavement();
  for (const { width, name, sections, lift: h, closed, guarded, rail } of SOUTH_ROADS) {
    for (let i = 1; i < sections.length; ) {
      const m = new NatureMesh(), roadStarts: number[] = [],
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
        roadStarts.push(m.positions.length / 3);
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
      chartSouthPavement(batch(m, name, pavement), roadStarts, width, closed);
    }
  }
  southSigns(root, paint);
  createGolfGround(root, paint, finishes);
  const trees = WOODLAND_KINDS.map(southTree);
  const dummy = new THREE.Object3D();
  // Rows form short instanced sectors. Reject any planting inside a
  // carriageway, including the neighbouring side of a tight hairpin.
  function grove(points: (SurveyPoint | GolfTree)[]) {
    const stands = trees.map(() => [] as (SurveyPoint | GolfTree)[]);
    points.forEach((p, j) => {
      if (p.z < 168 || !southRoadMargin(p)) return;
      // On the course the surveyed poplars and broad crowns stop golf balls.
      const k = 'rx' in p ? j % WOODLAND_KINDS.length : southSpecies(p.x, p.z);
      stands[k].push(p);
    });
    for (let k = 0; k < trees.length; k++) {
      const selected = stands[k];
      if (!selected.length) continue;
      const instances = new THREE.InstancedMesh(trees[k], foliage, selected.length);
      instances.name = 'south / ' + WOODLAND_KINDS[k];
      root.add(instances);
      selected.forEach((p, j) => {
        const { x, z } = p;
        const seed = x * 0.73 - z * 0.39;
        dummy.position.set(x, yAt(x, z) - (x < -1660 ? 0.48 : 0.05), z);
        dummy.rotation.y = seed;
        if ('rx' in p) dummy.scale.setScalar(p.rx / .38);
        else southTreeScale(dummy.scale, WOODLAND_KINDS[k], x, z);
        dummy.updateMatrix();
        instances.setMatrixAt(j, dummy.matrix);
        instances.setColorAt(j, ink.setScalar(.96 + .13 * Math.sin(seed * 3)));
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
      // Preserve a clear buggy entrance at the end of the avenue.
      grove(road.name==='south / avenue'?points.filter(p=>p.x<738||p.x>819||p.z<535):points);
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
  for (const row of GOLF_TREES) grove(row);
  return root;
}
