import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { addRiparianStreamWater } from './villaRiparianWater.js';
import { addStreamHabitat } from './villaRiparianBanks.js';
import { RiparianTrail } from './villaRiparianTrail.js';
import { BROOK_WALK_GRAVEL_JOIN } from './villaBrookWalkLayout.js';
import { sawnGrain, timberMember } from './villaOutdoorJoinery.js';
import type { VillaCollider } from './villaWorld.js';
import {
  VILLA_STREAM, VILLA_STREAM_BRIDGE, VILLA_STREAM_PATH, VILLA_STREAM_RENDER_BUDGET,
  villaStreamBridgeHeight,
} from './villaStream.js';

function geometry(positions: number[], indices: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices); g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
/** Scene-owned stream/basin, timber bridge and low planting. No network, DOM,
 * timers, reflection passes or per-frame geometry uploads. Host scene traversal
 * disposes every resource. update() writes only bounded water phases and rain
 * into one existing uniform; do not add it to the discrete-input cache key. */
export function createVillaStreamModel(parent: THREE.Object3D): {
  root: THREE.Group; water: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; colliders: VillaCollider[]; update: (elapsedSeconds: number, rain?: number) => void;
} {
  const root = new THREE.Group(); root.name = 'villa-north-stream'; parent.add(root);
  root.userData = { waterY: VILLA_STREAM.waterY, flowing: true, waterUnsupportedExceptBridge: true, renderBudget: VILLA_STREAM_RENDER_BUDGET };
  const flow = addRiparianStreamWater(root, geometry);

  const b = new VillaModelBuilder(root, 'villa-stream-bank-details');
  const timber = villaMaterial('#a18360', .9), edgeTimber = villaMaterial('#80674a', .95), darkWood = villaMaterial('#665640', .98);
  const stone = villaMaterial('#9c9b8d', 1), paleStone = villaMaterial('#b0ab95', 1);
  timber.name = 'stream-bridge-timber'; edgeTimber.name = 'stream-bridge-framing';
  for (const wood of [timber, edgeTimber]) {
    const mappedKey = wood.customProgramCacheKey();
    sawnGrain(wood); const fallback = wood.onBeforeCompile, grainKey = wood.customProgramCacheKey();
    // A bound cedar swatch uses exactly the stock mapped shader. Reuse its
    // program, not a second identical compile just for these two timbers.
    wood.onBeforeCompile = (shader, renderer) => { if (!wood.map) fallback.call(wood, shader, renderer); };
    wood.customProgramCacheKey = () => wood.map ? mappedKey : grainKey;
  }
  const bridge = VILLA_STREAM_BRIDGE, centreZ = (bridge.minZ + bridge.maxZ) / 2, width = bridge.maxX - bridge.minX, length = bridge.maxZ - bridge.minZ;
  // Continuous underdeck beneath tiny plank joints, two stout stringers and a
  // central beam on four dry-bank abutments: no floating timber landing.
  b.box(0, .005, centreZ, width, .03, length, darkWood, 0);
  const plankCount = 32, pitch = length / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const z = bridge.minZ + (i + .5) * pitch;
    timberMember(b, [-width / 2, .05, z], [width / 2, .05, z], pitch - .006, .06, i % 6 ? timber : edgeTimber, .007);
    // Counterbored pegs head over both hidden stringers, not out in empty air.
    if (i % 2 === 0) for (const x of [-1.85, 1.85]) b.cylinder(x, .079, z, .023, .023, .004, darkWood, [0, 0, 0], 7);
  }
  for (const x of [-1.85, 0, 1.85]) b.box(x, -.04, centreZ, .16, .09, length, darkWood, 0);
  for (const z of [bridge.minZ + .28, bridge.maxZ - .28]) {
    // Separate staggered limestone courses under the bearing sill.
    for (let course = 0; course < 2; course++) {
      const n = course ? 5 : 4, w = (width - .16) / n;
      for (let j = 0; j < n; j++) b.box(-width / 2 + .08 + (j + .5) * w, -.53 + course * .323, z, w - .008, .321, .36, (j + course) % 4 ? stone : paleStone, 0);
    }
    b.box(0, -.10, z, width, .15, .38, edgeTimber, 0);
  }
  for (const [za, zb] of [[bridge.approachMinZ, bridge.minZ], [bridge.maxZ, bridge.approachMaxZ]]) {
    const count = 8, run = (zb - za) / count, bevel = .0038;
    for (let i = 0; i < count; i++) {
      // Adjacent square-cut ends meet 4mm below the riding face. Fine V seams
      // now continue around the end grain; no painted bars above the ramp.
      const start = za + i * run, end = start + run, v: number[] = [], ids: number[] = [];
      const sections = [[start, i ? -.004 : 0], [start + bevel, 0], [end - bevel, 0], [end, i + 1 < count ? -.004 : 0]];
      for (const [j, [z, delta]] of sections.entries()) {
        const y = villaStreamBridgeHeight(0, z)! + delta;
        v.push(bridge.minX,y,z, bridge.maxX,y,z, bridge.minX,-.05,z, bridge.maxX,-.05,z);
        if (j) {
          const n = (j - 1) * 4;
          ids.push(n,n+4,n+1, n+1,n+4,n+5, n,n+2,n+4, n+4,n+2,n+6, n+1,n+5,n+3, n+3,n+5,n+7);
        }
      }
      if (!i) ids.push(0,1,2, 1,3,2);
      if (i === count - 1) ids.push(12,14,13, 13,14,15);
      const flat = new THREE.BufferGeometry(); flat.setAttribute('position',new THREE.Float32BufferAttribute(ids.flatMap(k=>v.slice(k*3,k*3+3)),3)); flat.computeVertexNormals();
      const uv: number[] = [], p = flat.getAttribute('position'), normals = flat.getAttribute('normal'), seed = Math.sin(start * 3.77);
      for (let k=0;k<p.count;k++) {
        if (Math.abs(normals.getX(k)) > .9) uv.push(-10 + p.getZ(k)-start, p.getY(k));
        else uv.push(p.getX(k)-bridge.minX+1.3+seed, p.getZ(k)-start+seed*.31);
      }
      flat.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); b.geometry(flat, i % 7 === 2 ? edgeTimber : timber);
    }
  }
  for (const x of [-bridge.railX, bridge.railX]) {
    for (let i = 0; i < 5; i++) {
      const z = bridge.railMinZ + .06 + (bridge.railMaxZ - bridge.railMinZ - .12) * i / 4;
      timberMember(b, [x, .055, z], [x, 1.12, z], .12, .12, edgeTimber, .010);
      for (const h of [.60, 1.055]) b.cylinder(x, h, z, .017, .017, .122, darkWood, [0, 0, Math.PI / 2], 8);
      if (i < 4) {
        const next = z + (bridge.railMaxZ - bridge.railMinZ - .12) / 4, mid = (z + next) / 2;
        for (const foot of [z + .041, next - .041]) timberMember(b, [x, .30, foot], [x, .60, mid], .052, .045, edgeTimber, .005);
      }
    }
    for (const y of [.60, 1.085]) timberMember(b, [x, y, bridge.railMinZ], [x, y, bridge.railMaxZ], .105, .07, timber, .010);
    b.colliders.push({ minX: x - .06, maxX: x + .06, minZ: bridge.railMinZ, maxZ: bridge.railMaxZ, minY: .06, maxY: bridge.railTopY });
  }
  const bridgeMarker = new THREE.Object3D(); bridgeMarker.name = 'villa-stream-timber-footbridge'; bridgeMarker.userData = { ...bridge, support: 'villaStreamBridgeHeight', abutments: 2, stringers: 3, plankCount }; root.add(bridgeMarker);

  // The whole north trail and the south fan remain gravel. The riven stones
  // start at the fan's dry end, not on its surface, or on the timber ramp.
  const trail = new RiparianTrail('stream-walking-gravel', 12174, 2.6);
  for (const [za, zb, wideningEnd] of [[VILLA_STREAM_PATH.minZ, bridge.approachMinZ, true], [bridge.approachMaxZ, BROOK_WALK_GRAVEL_JOIN, false]] as const) {
    trail.path([{ x: 0, z: za }, { x: 0, z: zb }], p => 2 * VILLA_STREAM_PATH.halfWidth
      + (width - 2 * VILLA_STREAM_PATH.halfWidth) * Math.max(0, 1 - (wideningEnd ? zb - p.z : p.z - za) / 2), true, undefined, !wideningEnd);
  }
  trail.finish(b); addStreamHabitat(b); flow.chartFrom(b.finish());
  return { root, water: flow.water, colliders: b.colliders, update: flow.update };
}
