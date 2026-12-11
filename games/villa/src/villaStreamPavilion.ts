import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import type { VillaCollider } from './villaWorld.js';

/** The creek-side pavilion (溪畔亭). It stands on the open ground BETWEEN the
 * meandering creek and the northern perimeter fence: at this plan the creek's
 * north bank runs at z=-38.2 under the pavilion, the fence at z=-58.3, the
 * brook's north trail at |x|<=1.1 and the alpine pine stands at x<=-11.2 and
 * x>=31.1. Open sided on the creek side, so the visitor walks out of the
 * house, over the timber bridge and along the north trail to sit and look
 * back down the water.
 *
 * Painted vertex colours, no texture map, one merged batch per material. The
 * ground under the whole footprint is the flat 0 m lawn datum. */
export const VILLA_STREAM_PAVILION = {
  centre: { x: 9, z: -44.8 },
  floor: { minX: 6.7, maxX: 11.3, minZ: -47.1, maxZ: -42.5 },
  apron: { minX: 5.6, maxX: 12.4, minZ: -48.6, maxZ: -41.0 },
  roof: { minX: 6.15, maxX: 11.85, minZ: -47.65, maxZ: -41.95 },
  postInset: 1.9, postSize: .18, baseSize: .36, baseHeight: .18,
  postTop: 2.52, beamY: 2.44, eaveY: 2.62, ridgeY: 3.62, cornerLift: .22,
  /** Top of the frieze board that closes the slot between beam and roof. */
  friezeTop: 2.95,
  seatY: .45, seatDepth: .42, seatLength: 2.62, seatThickness: .1,
} as const;

type P3 = [number, number, number];

/** Painted vertex colour, no texture map: a smooth pigment drift over the
 * surface so a flat colour still reads as a made object. */
function painted(geometry: THREE.BufferGeometry, color: THREE.Color, drop = 1): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  const p = g.getAttribute('position'), n = p.count, rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const shade = drop * (.93 + .09 * Math.sin(x * 3.1 + z * 2.3 + y * 1.7));
    rgb[3 * i] = color.r * shade; rgb[3 * i + 1] = color.g * shade; rgb[3 * i + 2] = color.b * shade;
  }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
/** A non-indexed triangle soup with position and uv; normals follow. */
function surface(triangles: P3[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(triangles.length * 3);
  triangles.forEach((v, i) => { pos[3 * i] = v[0]; pos[3 * i + 1] = v[1]; pos[3 * i + 2] = v[2]; });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(triangles.length * 2), 2));
  g.computeVertexNormals();
  return g;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** A member between two points, so a beam can lean with its own axis. */
function member(from: P3, to: P3, width: number, height: number): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  const g = new THREE.BoxGeometry(width, height, d.length());
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** The roof shell: a square pyramid with a short ridge and four lifted
 * corners. 'flip' turns the same shell downwards for the shaded soffit. */
function roofGeometry(lift: number, drop: number, flip = false): THREE.BufferGeometry {
  const e = 2.85, ridge = .42, y = VILLA_STREAM_PAVILION.eaveY - drop, top = VILLA_STREAM_PAVILION.ridgeY - drop;
  const corner = (x: number, z: number): P3 => [x, y + (Math.abs(x) === e && Math.abs(z) === e ? lift : 0), z];
  const nw = corner(-e, e), ne = corner(e, e), se = corner(e, -e), sw = corner(-e, -e);
  const nm: P3 = [0, y, e], sm: P3 = [0, y, -e], em: P3 = [e, y, 0], wm: P3 = [-e, y, 0];
  const rw: P3 = [-ridge, top, 0], re: P3 = [ridge, top, 0];
  const t: P3[] = [];
  const tri = (a: P3, b: P3, c: P3) => { if (flip) t.push(c, b, a); else t.push(a, b, c); };
  tri(rw, nw, nm); tri(rw, nm, ne); tri(rw, ne, re);
  tri(re, se, sm); tri(re, sm, sw); tri(re, sw, rw);
  tri(re, ne, em); tri(re, em, se);
  tri(rw, sw, wm); tri(rw, wm, nw);
  return surface(t);
}

export function createVillaStreamPavilion(parent: THREE.Object3D): { colliders: VillaCollider[] } {
  const P = VILLA_STREAM_PAVILION, c = P.centre;
  const builder = new VillaModelBuilder(parent, 'villa-stream-pavilion');
  // Three batches: the stone work (bases, kerb and flags share one painted
  // material), the timber frame and the tile roof.
  const stone = villaMaterial(0xffffff, .93), timber = villaMaterial(0xffffff, .88), tile = villaMaterial(0xffffff, .8);
  for (const paint of [stone, timber, tile]) paint.vertexColors = true;
  const stoneColor = new THREE.Color(0x9d9b8c), timberColor = new THREE.Color(0x8a6d4c), tileColor = new THREE.Color(0x46525a), pavingColor = new THREE.Color(0xa9a495);
  const ground = villaTerrainGroundHeight(c.x, c.z);
  builder.at(c.x, ground, c.z, 0, () => {
    // Nine sawn flags make the floor; the joints are real gaps, not a texture.
    // The paving's top face is the ground datum itself, so the visitor walks
    // on it rather than over a 3 cm step.
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
      builder.at(-1.5 + i * 1.5, -.035, -1.5 + j * 1.5, 0, () =>
        builder.geometry(painted(box(1.46, .07, 1.46), pavingColor), stone));
    // A loose gravel apron of four larger stones around the paved square.
    const west = P.apron.minX - c.x, east = P.apron.maxX - c.x, north = P.apron.minZ - c.z, south = P.apron.maxZ - c.z;
    const inner = 2.3;
    for (const [x, z, w, d] of [
      [west + .55, (north + south) / 2, 1.1, south - north],
      [east - .55, (north + south) / 2, 1.1, south - north],
      [(west + east) / 2, north + .55, east - west - 2.2, 1.1],
      [(west + east) / 2, south - .55, east - west - 2.2, 1.1]] as const)
      builder.at(x, -.03, z, 0, () => builder.geometry(painted(box(w, .06, d), stoneColor, .96), stone));
    // Corner posts on stone bases.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * P.postInset, pz = sz * P.postInset;
      builder.at(px, 0, pz, 0, () => {
        builder.geometry(painted(box(P.baseSize, P.baseHeight, P.baseSize), stoneColor), stone);
        builder.at(0, P.baseHeight, 0, 0, () => {
          builder.geometry(painted(box(P.postSize, P.postTop - P.baseHeight, P.postSize), timberColor), timber);
        });
        // The post and its base are solid from the ground up.
        builder.collide(0, 0, 0, P.baseSize, P.postTop, P.baseSize);
      });
    }
    // The beam frame that carries the roof.
    for (const sz of [-1, 1]) builder.at(0, P.beamY, sz * P.postInset, 0, () =>
      builder.geometry(painted(member([-P.postInset, 0, 0], [P.postInset, 0, 0], .15, .17), timberColor), timber));
    for (const sx of [-1, 1]) builder.at(sx * P.postInset, P.beamY, 0, 0, () =>
      builder.geometry(painted(member([0, 0, -P.postInset], [0, 0, P.postInset], .15, .17), timberColor), timber));
    // A frieze board closes the slot between each beam and the roof. The shell
    // has already risen 0.30-0.45 m above the beam line where the posts stand,
    // so without the board the tiled roof reads as floating over its frame.
    // The board's top stops 1 cm under the tiles at mid-span and 2 cm under
    // the soffit at the corners, so it never breaks the roof surface.
    const friezeH = P.friezeTop - (P.beamY + .085), friezeY = P.beamY + .085 + friezeH / 2;
    for (const sz of [-1, 1]) builder.at(0, friezeY, sz * P.postInset, 0, () =>
      builder.geometry(painted(box(2 * P.postInset + .15, friezeH, .05), timberColor, .9), timber));
    for (const sx of [-1, 1]) builder.at(sx * P.postInset, friezeY, 0, 0, () =>
      builder.geometry(painted(box(.05, friezeH, 2 * P.postInset + .15), timberColor, .9), timber));
    // Three stone benches against the north, west and east sides. The south
    // side faces the water and stays open, and the two side benches stop short
    // of the south posts so the visitor can walk in from the lawn.
    for (const [x, z, along] of [[0, -P.postInset + .21, 'x'], [-P.postInset + .21, -.5, 'z'], [P.postInset - .21, -.5, 'z']] as const) {
      builder.at(x, 0, z, 0, () => {
        const seat = along === 'x' ? box(P.seatLength, P.seatThickness, P.seatDepth) : box(P.seatDepth, P.seatThickness, P.seatLength);
        builder.at(0, P.seatY - P.seatThickness / 2, 0, 0, () => builder.geometry(painted(seat, stoneColor), stone));
        for (const s of [-1, 1]) builder.at(along === 'x' ? s * (P.seatLength / 2 - .3) : 0, 0, along === 'x' ? 0 : s * (P.seatLength / 2 - .3), 0, () =>
          builder.geometry(painted(box(.3, P.seatY - P.seatThickness, P.seatDepth * .8), stoneColor, .94), stone));
        builder.collide(0, 0, 0, along === 'x' ? P.seatLength : P.seatDepth, P.seatY, along === 'x' ? P.seatDepth : P.seatLength);
      });
    }
    // The tile roof and its shaded soffit, wound the other way so the visitor
    // standing under the eaves sees timber, not through the tiles.
    builder.geometry(painted(roofGeometry(P.cornerLift, 0), tileColor), tile);
    builder.geometry(painted(roofGeometry(P.cornerLift, .13, true), timberColor, .72), timber);
    // The ridge cap and its finial.
    builder.at(0, P.ridgeY, 0, 0, () => {
      builder.geometry(painted(box(1.16, .18, .42), tileColor, 1.04), tile);
      builder.geometry(painted(new THREE.OctahedronGeometry(.19, 0), tileColor, 1.08), tile);
    });
  });
  builder.finish();
  return { colliders: builder.colliders };
}
