import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createVillaTerrainGeometry } from '../src/villaTerrainModel.js';
import { createVillaFenceBankGeometry } from '../src/villaFenceBank.js';
import { createCultivatedGround, kitchenCourtDistance, tintManagedLawn } from '../src/villaGardenFloor.js';
import { bindManagedLawnPhoto, lawnPatch } from '../src/villaLawnFinish.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';
import { VILLA_ESTATE_BOUNDS as B, VILLA_GARAGE_EXTENT } from '../src/villaEstateLayout.js';
import { VILLA_GARDEN_TREES } from '../src/villaGarden.js';
import { VILLA_GARAGE_APRON, VILLA_GARAGE_DRIVE } from '../src/villaDrivingCourse.js';
import { VILLA_SCENIC_ROAD } from '../src/villaDriving.js';
import { VILLA_STREAM, VILLA_STREAM_BOUNDS, villaStreamSectionAt } from '../src/villaStream.js';
import { VILLA_GLASS_WALKWAY } from '../src/villaGlassWalkway.js';
import { VILLA_STREAM_PAVILION } from '../src/villaStreamPavilion.js';
import { VillaVisibleRanges } from '../src/villaVisibleRanges.js';

const mean = (v: number[]) => v.reduce((sum, a) => sum + a, 0) / v.length;
const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]!;
const bytes = (v: ArrayBufferView) => Buffer.from(v.buffer, v.byteOffset, v.byteLength);
const uvAt = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => new THREE.Vector2(a.getX(i), a.getY(i));
function dispose(root: THREE.Object3D) {
  root.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
}
/** Every footprint 1.26.0 adds or moves, with the generator's own clearances: the
 * enlarged garage, its bay apron, the glass walkway's deck, the pavilion's flags
 * and gravel apron, the bent creek's banks and the moved garage drive. No blade
 * may stand on any of them, so a density check has to leave them out of BOTH
 * fields before it compares them. */
function underNewStructure(x: number, z: number) {
  const inBox = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, margin: number) =>
    x > r.minX - margin && x < r.maxX + margin && z > r.minZ - margin && z < r.maxZ + margin;
  if (inBox(VILLA_GARAGE_EXTENT, .2) || inBox(VILLA_GARAGE_APRON, .16) || inBox(VILLA_GLASS_WALKWAY.deck, .16) ||
    inBox(VILLA_STREAM_PAVILION.floor, .16) || inBox(VILLA_STREAM_PAVILION.apron, .16)) return true;
  if (z > VILLA_STREAM_BOUNDS.minZ - .2 && z < VILLA_STREAM_BOUNDS.maxZ + .2) {
    const s = villaStreamSectionAt(x);
    if (s && Math.abs(z - s.z) < s.halfWidth + VILLA_STREAM.bankWidth + .2) return true;
  }
  const radius = VILLA_SCENIC_ROAD.drivewayWidth / 2 + .57 + .16;
  for (let i = 1; i < VILLA_GARAGE_DRIVE.length; i++) {
    const a = VILLA_GARAGE_DRIVE[i - 1]!, b = VILLA_GARAGE_DRIVE[i]!, dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    if ((x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2 < radius * radius) return true;
  }
  return false;
}

describe('maintained estate sward', () => {
  it('changes the phase of the actual 1.25 m swatch while keeping its scale and clipped shoulder seam', () => {
    const lawn = createVillaTerrainGeometry('shared'), bank = createVillaFenceBankGeometry();
    try {
      const physical = [lawn.index!, lawn.getAttribute('position'), lawn.getAttribute('normal')];
      const original = physical.map(a => Buffer.from(bytes(a.array)));
      tintManagedLawn(lawn); tintManagedLawn(bank);
      expect(physical.every((a, i) => bytes(a.array).equals(original[i]!))).toBe(true);
      const p = lawn.getAttribute('position'), uv = lawn.getAttribute('uv'), grid = new Map<string, number>();
      for (let i = 0; i < p.count; i++) grid.set(`${p.getX(i)},${p.getZ(i)}`, i);
      const offsets: [number[], number[]] = [[], []], scales: number[] = [];
      for (let x = B.minX; x < B.maxX - 1; x += 3) for (let z = B.minZ; z < B.maxZ - 1; z += 3) {
        const ids = [[x,z],[x+1,z],[x+2,z],[x,z+1],[x,z+2]].map(q => grid.get(q.join(',')));
        if (ids.some(i => i === undefined)) continue;
        const [o, a, b, c, d] = ids.map(i => uvAt(uv, i!));
        const right = a!.clone().sub(o!).multiplyScalar(2.5), up = c!.clone().sub(o!).multiplyScalar(2.5);
        scales.push(right.length(), up.length());
        if (right.cross(up) < .64) throw Error(`collapsed/flipped turf chart at ${x},${z}`);
        // Interpolate each baked chart edge at one original repeat, then remove its unit phase.
        offsets[0].push(a!.lerp(b!, .25).sub(o!).multiplyScalar(2).sub(new THREE.Vector2(1, 0)).length());
        offsets[1].push(c!.lerp(d!, .25).sub(o!).multiplyScalar(2).sub(new THREE.Vector2(0, 1)).length());
      }
      expect(scales.length).toBeGreaterThan(3500); expect(Math.min(...scales)).toBeGreaterThan(.78); expect(Math.max(...scales)).toBeLessThan(1.22);
      for (const axis of offsets) expect(median(axis)).toBeGreaterThan(.035); // >18 px on the owned 512px study
      const bp = bank.getAttribute('position'), buv = bank.getAttribute('uv'); let splits = 0;
      for (const edgeZ of [B.minZ, B.maxZ]) {
        const edge = new Map<number, THREE.Vector2>();
        for (let i = 0; i < bp.count; i++) if (bp.getZ(i) === edgeZ) edge.set(bp.getX(i), uvAt(buv, i));
        // The villa/pool add fractional X cuts that the fence shoulder does not have.
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i); if (p.getZ(i) !== edgeZ || Number.isInteger(x)) continue;
          const k = Math.floor(x), onBank = edge.get(k)!.clone().lerp(edge.get(k + 1)!, x - k);
          expect(onBank.distanceTo(uvAt(uv, i))).toBeLessThan(1e-5); splits++;
        }
      }
      expect(splits).toBeGreaterThan(5);
    } finally { lawn.dispose(); bank.dispose(); }
  });

  it('retains the sharp metric sample when the sun survey wraps the two-phase material', () => {
    const scan = new THREE.Texture(), turf = new THREE.MeshStandardMaterial({ map: scan }), distant = turf.clone();
    const scene = new THREE.Scene(), receiver = new THREE.Mesh(new THREE.BufferGeometry(), turf);
    receiver.receiveShadow = true; scene.add(receiver); bindManagedLawnPhoto(turf);
    const sun = addSurveyedSun(scene);
    try {
      const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof turf.onBeforeCompile>[0];
      turf.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      expect(shader.vertexShader).toContain('mapTransform * vec3(position.xz / 2.5, 1.0)');
      expect(shader.fragmentShader).toContain('float estateSolarVisibility()');
      const taps = shader.fragmentShader.match(/texture2D\(\s*map\s*,/g);
      expect(taps).toHaveLength(2);
      const blend = shader.fragmentShader.match(/mix\( texture2D\( map, vLawnMetricUv \), texture2D\( map, vMapUv, ([.\d]+) \), ([.\d]+) \)/);
      expect(blend).not.toBeNull();
      expect(Number(blend![1])).toBeGreaterThan(0); // Shifted clippings use softer mips than in-place blade detail.
      expect(Number(blend![2])).toBeGreaterThanOrEqual(.15); expect(Number(blend![2])).toBeLessThanOrEqual(.25);
      expect(turf.map).toBe(scan); expect(distant.map).toBe(scan);
      expect(distant.onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
      expect(turf.customProgramCacheKey()).not.toBe(distant.customProgramCacheKey());
    } finally { sun?.dispose(); receiver.geometry.dispose(); turf.dispose(); distant.dispose(); scan.dispose(); }
  });

  it('neighbouring blades share two scales of growth without erasing the mower passes', () => {
    const near: number[] = [], apart: number[] = [], short: number[] = [], long: number[] = [];
    const lightPass: number[] = [], darkPass: number[] = [];
    for (let x = -36; x < 60; x += 1.7) for (let z = -56; z < 158; z += 1.9) {
      const f = lawnPatch(x, z), close = lawnPatch(x + .12, z), metre = lawnPatch(x + 1, z);
      near.push(Math.abs(f.fresh - close.fresh)); apart.push(Math.abs(f.fresh - lawnPatch(x + 6, z + 1).fresh));
      short.push(Math.abs(f.fleck - metre.fleck)); long.push(Math.abs(f.reach - metre.reach));
      if (z < 29) {
        const pass = Math.sin((x + .08 * z) * 1.79);
        if (pass > .8) lightPass.push(f.value); else if (pass < -.8) darkPass.push(f.value);
      }
    }
    expect(mean(apart)).toBeGreaterThan(.08); expect(mean(near)).toBeLessThan(.12 * mean(apart));
    expect(mean(long)).toBeGreaterThan(.015); expect(mean(short)).toBeGreaterThan(2.4 * mean(long));
    const contrast = mean(lightPass) - mean(darkPass);
    expect(contrast).toBeGreaterThan(.04); expect(contrast).toBeLessThan(.11);
  });

  it('keeps the 1.13.0 roots, silhouettes and submission budget and only varies their local pigments', () => {
    const make = () => createCultivatedGround(new THREE.Group(), new THREE.MeshStandardMaterial());
    const a = make(), b = make(), name = 'garden-substrate/grass-tillers';
    try {
      const grass = a.getObjectByName(name) as THREE.Mesh, g = grass.geometry, replay = (b.getObjectByName(name) as THREE.Mesh).geometry;
      expect(grass.receiveShadow && !grass.castShadow).toBe(true); expect(a.children).toHaveLength(5);
      for (const key of ['position','color','normal']) expect(bytes(g.getAttribute(key).array).equals(bytes(replay.getAttribute(key).array))).toBe(true);
      expect(bytes(g.index!.array).equals(bytes(replay.index!.array))).toBe(true);
      expect(g.index!.count / 3).toBeLessThanOrEqual(57_705); // previous single tiller batch
      const p = g.getAttribute('position'), c = g.getAttribute('color'), cells = new Set<string>(), cut: number[] = [], meadow: number[] = [];
      // Reference: the blade field of this 1.26.0 build. The generator itself is
      // unchanged since bec75b77, but its random stream shifts whenever a station
      // is cleared (plantLawn skips the draws of a blocked site), so the enlarged
      // garage — which now reaches the east edge band — its bay apron, the glass
      // walkway's deck, the pavilion's flags and apron, the bent creek's banks and
      // the moved garage drive re-drew every later station. Measured against the
      // 1.25.0 field: every retained five-vertex record still matched byte for
      // byte, with zero root or tip displacement (4,614 retained; 11,899 added and
      // 13,210 omitted behind the shifted stream). These hashes pin zero root or
      // tip displacement against THIS field; the pigment assertions below are
      // unchanged. The relocated hall and the tree belt clear no station: they
      // only trim submitted triangles, which the camera budget below covers.
      const digest = (values: ArrayBufferView) => createHash('sha256').update(bytes(values)).digest('hex');
      expect(digest(p.array)).toBe('2d5ee46d1fced1b286a9ec3a5902a2d33d266e80a1374e650d2c538761f220f3');
      expect(digest(g.getAttribute('normal').array)).toBe('6d859b25078a1ab24fbb63909a3e1ac9f99d8a3b21cc8cc8acf64fcb504551aa');
      const freshRG: number[] = [], wornRG: number[] = [];
      let interior = 0, openInterior = 0, southBlades = 0, maxHueShift = 0, minGreenLead = Infinity, cutEdge = Infinity, footHits = 0;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), distance = kitchenCourtDistance(x, z); cutEdge = Math.min(cutEdge, distance);
        if (VILLA_GARDEN_TREES.some(t => Math.max(Math.abs(x-t.x), Math.abs(z-t.z)) < .25*t.scale) ||
          (Math.abs(x+10.5)<.25 && Math.abs(z-16)<.25) || (Math.abs(x+9.7)<.163 && Math.abs(z-16.3)<.163)) footHits++;
        const root = i - (i % 5), rg = c.getX(i) / c.getY(i), bg = c.getZ(i) / c.getY(i);
        minGreenLead = Math.min(minGreenLead, 1 - Math.max(rg, bg));
        maxHueShift = Math.max(maxHueShift, Math.abs(rg-c.getX(root)/c.getY(root)), Math.abs(bg-c.getZ(root)/c.getY(root)));
        if (i !== root) continue;
        if (z > 60) southBlades++;
        if (distance <= 1 || Math.min(x-B.minX, B.maxX-x, z-B.minZ, B.maxZ-z) <= 3) continue;
        cells.add(`${Math.floor((x-B.minX)/8)},${Math.floor((z-B.minZ)/8)}`); interior++;
        if (!underNewStructure(x, z)) openInterior++;
        const h = Math.max(p.getY(i+2),p.getY(i+3),p.getY(i+4)) - p.getY(i);
        if (z < 35) cut.push(h); else if (z > 60) meadow.push(h);
        if (z < 29) {
          const f = lawnPatch(x, z);
          if (f.fresh > .63) freshRG.push(rg); else if (f.fresh < .37) wornRG.push(rg);
        }
      }
      // In the original 6,495 interior blades this statistic was <.001: a seeded palette
      // lottery, not a local growing condition. Avoid both that and a conspicuous colour change.
      const pigmentChange = mean(wornRG) - mean(freshRG);
      expect(pigmentChange).toBeGreaterThan(.012); expect(pigmentChange).toBeLessThan(.04);
      // 1.25.0 shipped 5,992 interior blades in 210 eight-metre cells; the 1.13.0
      // pins of 6,495 and 214 are upper bounds that a re-drawn stream no longer
      // reaches. 1.26.0 builds over 357 of those blades (5,992 − 5,635 below), so
      // the floors are re-anchored to the 1.25.0 measurements with the released
      // 10% and 5% tolerances, and the ceilings stay at the 1.13.0 pins.
      expect(interior).toBeGreaterThan(.90 * 5992); expect(interior).toBeLessThanOrEqual(6495);
      expect(cells.size).toBeGreaterThan(.95 * 210); expect(cells.size).toBeLessThanOrEqual(214);
      // Density must not fall where nothing was built. The 1.25.0 field carried
      // 5,635 interior blades outside every footprint this release adds or moves,
      // and 8,193 blades south of z=60, where no footprint reaches at all.
      expect(openInterior).toBeGreaterThan(.90 * 5635);
      expect(southBlades).toBeGreaterThan(.95 * 8193);
      expect(mean(cut)).toBeCloseTo(.0635, 2); expect(mean(meadow)).toBeCloseTo(.1012, 2);
      expect(cutEdge).toBeGreaterThan(0); expect(footHits).toBe(0);
      expect(minGreenLead).toBeGreaterThan(0); expect(maxHueShift).toBeLessThan(.00001);

      // The full batch alone cannot catch a frustum regression. Use released 1.13.0
      // grass submissions at the creek, meadow verge and crouched low meadow cameras.
      // The creek camera keeps its released height, yaw, pitch and its 3.7056 m
      // stand-off from the south bank edge, and stands at x=16 instead of x=7.7:
      // the 1.26.0 bend brought that bank 2.27 m closer at x=7.7, and the new
      // pavilion's apron now covers the far bank in that sightline.
      const creekBank = villaStreamSectionAt(16)!;
      const ranges = VillaVisibleRanges.forMesh(grass)!;
      try {
        const cam = new THREE.PerspectiveCamera(64, 1.6, .065, 650);
        for (const [x, y, z, yaw, pitch, originalTris] of [
          [16, .9, creekBank.z + creekBank.halfWidth + VILLA_STREAM.bankWidth + 3.7056, -.34009712, -.16, 3144],
          [14, 2.55537018, 91.5, -2.95848184, -.07, 9759],
          [13.4, 1.80476009, 91.6, -2.77607445, -.285, 10566],
        ]) {
          cam.position.set(x, y, z); cam.rotation.set(pitch, yaw, 0, 'YXZ'); cam.updateMatrixWorld();
          const clip = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
          const frustum = new THREE.Frustum().setFromProjectionMatrix(clip, cam.coordinateSystem);
          const visible = ranges.select(frustum)!;
          const submitted = Math.min(visible.drawRange.count, visible.index!.count) / 3;
          expect(submitted).toBeLessThanOrEqual(originalTris); expect(submitted).toBeGreaterThan(.85 * originalTris);
          // Never cull a blade that is really inside the frustum, whatever the field holds.
          const vertex = new THREE.Vector3(); let inFrame = 0;
          for (let t = 0; t < g.index!.count; t += 3) {
            if ([0, 1, 2].some(k => frustum.containsPoint(vertex.fromBufferAttribute(p, g.index!.getX(t + k))))) inFrame++;
          }
          expect(submitted).toBeGreaterThanOrEqual(inFrame);
        }
      } finally { ranges.dispose(); }
    } finally { dispose(a); dispose(b); }
  });
});
