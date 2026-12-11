import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createVillaGaming } from '../src/villaGaming.js';
import { createVillaWeaponRack, villaWeaponGeometry, VILLA_WEAPON_RACK, VILLA_WEAPON_RACK_HOTSPOT, VILLA_WEAPON_RACK_NAMES } from '../src/villaWeaponRack.js';
import { VILLA_WEAPONS } from '../src/villaWeaponData.js';
import { VILLA_SNOOKER } from '../src/villaActivities.js';
import { validateWeapons, weaponCompressedBytes, weaponPayloadBytes, WEAPON_BUDGET } from '../assets-sources/weapons/prepare_weapon_meshes.mjs';

function canvasStub() {
  const ctx = new Proxy({}, { get: (_, name) => name === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
}
afterEach(() => vi.unstubAllGlobals());

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const result: THREE.Mesh[] = [];
  root.traverse(node => { if (node instanceof THREE.Mesh) result.push(node); });
  return result;
}
function worldBox(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

describe('Villa wall weapon rack', () => {
  it('hangs three detailed firearms on the z=3 wall, facing the snooker table', () => {
    const scene = new THREE.Group();
    const rack = createVillaWeaponRack(scene);
    scene.updateMatrixWorld(true);
    expect(rack.gunNames).toEqual(['AK47', 'MosinNagant', 'MP5K']);
    expect(VILLA_WEAPON_RACK_NAMES).toEqual(['AK47', 'MosinNagant', 'MP5K']);
    const levels = [VILLA_WEAPON_RACK.levels.ak47, VILLA_WEAPON_RACK.levels.mosinNagant, VILLA_WEAPON_RACK.levels.mp5k];
    levels.forEach((level, index) => {
      const id = ['ak47', 'mosinNagant', 'mp5k'][index];
      const gun = scene.getObjectByName('weapon-' + id)!;
      expect(gun, 'weapon mesh ' + id).toBeDefined();
      // Every muzzle points the same way and the gun lies horizontal.
      expect(gun.rotation.x).toBeCloseTo(-Math.PI / 2, 6);
      expect(gun.position.x).toBeCloseTo(VILLA_WEAPON_RACK.centreX, 6);
      expect(gun.position.y, 'shelf height ' + id).toBeGreaterThan(level);
      expect(gun.position.y).toBeLessThan(level + 0.2);
      const box = worldBox(gun);
      // The rack hangs on the snooker-facing side of the wall: in front of
      // z=2.89 and never beyond it.
      expect(box.max.z).toBeLessThanOrEqual(VILLA_WEAPON_RACK.wallFaceZ + 1e-6);
      expect(box.min.z).toBeGreaterThan(VILLA_WEAPON_RACK.wallFaceZ - 0.45);
      expect(box.max.y).toBeLessThan(VILLA_WEAPON_RACK.top + 0.01);
      expect(box.min.y).toBeGreaterThan(VILLA_WEAPON_RACK.bottom - 0.4);
    });
    const rackBox = worldBox(scene.getObjectByName('villaWeaponRack')!);
    expect(rackBox.max.z).toBeCloseTo(VILLA_WEAPON_RACK.wallFaceZ, 3);
    // The rack is centred on the snooker table.
    expect(VILLA_WEAPON_RACK.centreX).toBeCloseTo(VILLA_SNOOKER.center.x, 6);
  });

  it('replaces the locked gaming-room cabinet with an open rack', () => {
    canvasStub();
    const scene = new THREE.Group();
    const gaming = createVillaGaming(scene);
    expect(scene.getObjectByName('lockedReplicaCabinet')).toBeUndefined();
    expect(scene.getObjectByName('villaWeaponRack')).toBeDefined();
    expect(scene.getObjectByName('villaWeaponRack')!.userData).toMatchObject({
      replicaNames: ['AK47', 'MosinNagant', 'MP5K'], open: true, locked: false, facing: '-Z',
    });
    // The old cabinet box is gone from the gaming room.
    const cabinet = new THREE.Box3(new THREE.Vector3(10.35 - 1.45, 0, 3.3 - 0.22), new THREE.Vector3(10.35 + 1.45, 2.55, 3.3 + 0.22));
    expect(gaming.colliders.some(box => box.minX < cabinet.max.x && box.maxX > cabinet.min.x
      && box.minZ < cabinet.max.z && box.maxZ > cabinet.min.z)).toBe(false);
    // The upgrade payload keeps its key and its order.
    expect(scene.getObjectByName('villaGaming')!.userData.replicaNames).toEqual(['AK47', 'MosinNagant', 'MP5K']);
  });

  it('keeps the packaged firearms inside the triangle, vertex and byte budgets', () => {
    expect(validateWeapons(VILLA_WEAPONS)).toEqual([]);
    const triangles = VILLA_WEAPONS.reduce((sum, spec) => sum + spec.triangleCount, 0);
    const vertices = VILLA_WEAPONS.reduce((sum, spec) => sum + spec.vertexCount, 0);
    expect(triangles).toBeLessThanOrEqual(WEAPON_BUDGET.triangles);
    expect(vertices).toBeLessThanOrEqual(WEAPON_BUDGET.vertices);
    expect(weaponPayloadBytes(VILLA_WEAPONS)).toBeLessThanOrEqual(WEAPON_BUDGET.base64Bytes);
    expect(weaponCompressedBytes(VILLA_WEAPONS)).toBeLessThanOrEqual(WEAPON_BUDGET.compressedBytes);
    // Every firearm keeps a readable silhouette rather than a single box.
    for (const spec of VILLA_WEAPONS) {
      expect(spec.triangleCount, spec.id + ' triangles').toBeGreaterThan(600);
      expect(spec.vertexCount, spec.id + ' vertices').toBeGreaterThan(400);
      expect(spec.length, spec.id + ' length').toBeGreaterThan(0.3);
      expect(spec.palette.length, spec.id + ' palette').toBeGreaterThan(3);
    }
  });

  it('rebuilds the packed coordinates little-endian, so every firearm stays a connected surface', () => {
    for (const spec of VILLA_WEAPONS) {
      const geometry = villaWeaponGeometry(spec);
      const position = geometry.getAttribute('position');
      const index = geometry.getIndex()!;
      // An independent little-endian read of the same payload.
      const bytes = Buffer.from(spec.mesh, 'base64');
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const span = [0, 1, 2].map(axis => spec.bounds.max[axis] - spec.bounds.min[axis]);
      for (let vertex = 0; vertex < spec.vertexCount; vertex += 1) {
        const base = vertex * 10;
        expect(position.getX(vertex), spec.id + ' x').toBeCloseTo(spec.bounds.min[0] + (view.getUint16(base, true) / 65535) * span[0], 6);
        expect(position.getY(vertex), spec.id + ' y').toBeCloseTo(spec.bounds.min[1] + (view.getUint16(base + 2, true) / 65535) * span[1], 6);
        expect(position.getZ(vertex), spec.id + ' z').toBeCloseTo(spec.bounds.min[2] + (view.getUint16(base + 4, true) / 65535) * span[2], 6);
      }
      // Semantic guard: a firearm is one connected surface, so its triangles
      // stay far below the model's own depth. Reading the little-endian pack
      // as big endian keeps the bounding box but scatters every vertex across
      // it, which inflates the mean edge past the depth several times over.
      const a = new THREE.Vector3(), b = new THREE.Vector3();
      let total = 0;
      for (let t = 0; t < index.count; t += 3) {
        for (const [from, to] of [[0, 1], [1, 2], [2, 0]] as const) {
          a.fromBufferAttribute(position, index.getX(t + from));
          b.fromBufferAttribute(position, index.getX(t + to));
          total += a.distanceTo(b);
        }
      }
      const meanEdge = total / index.count;
      const depth = spec.bounds.max[1] - spec.bounds.min[1];
      expect(meanEdge, spec.id + ' mean edge').toBeLessThan(depth * 1.5);
      // The rebuilt box still matches the exported bounds.
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.min.x).toBeCloseTo(spec.bounds.min[0], 5);
      expect(geometry.boundingBox!.max.z).toBeCloseTo(spec.bounds.max[2], 5);
    }
  });

  it('leaves the snooker playing area and the hall walking line clear', () => {
    const scene = new THREE.Group();
    const rack = createVillaWeaponRack(scene);
    const box = rack.colliders[0];
    // The collider is a shallow tray against the wall, never a room divider.
    expect(box.maxZ).toBeCloseTo(VILLA_WEAPON_RACK.wallFaceZ, 6);
    expect(box.minZ).toBeGreaterThan(VILLA_WEAPON_RACK.wallFaceZ - 0.3);
    expect(box.maxY).toBeLessThan(VILLA_WEAPON_RACK.top + 0.3);
    // The table itself: x 8.07..10.23, z -5.83..-1.77.
    const table = {
      minX: VILLA_SNOOKER.center.x - VILLA_SNOOKER.width / 2,
      maxX: VILLA_SNOOKER.center.x + VILLA_SNOOKER.width / 2,
      minZ: VILLA_SNOOKER.center.z - VILLA_SNOOKER.length / 2,
      maxZ: VILLA_SNOOKER.center.z + VILLA_SNOOKER.length / 2,
    };
    expect(box.minZ).toBeGreaterThan(table.maxZ);
    // The walking line from the hall into the snooker lounge runs along z=1.3.
    expect(box.minZ).toBeGreaterThan(1.3 + 0.5);
    expect(VILLA_WEAPON_RACK_HOTSPOT.z).toBeLessThan(VILLA_WEAPON_RACK.wallFaceZ);
    expect(VILLA_WEAPON_RACK_HOTSPOT.z).toBeGreaterThan(1.3);
    expect(VILLA_WEAPON_RACK_HOTSPOT.id).toBe('replicas');
    expect(VILLA_WEAPON_RACK_HOTSPOT.x).toBeCloseTo(VILLA_SNOOKER.center.x, 6);
  });

  it('switches the picture light with the display lights', () => {
    const scene = new THREE.Group();
    const rack = createVillaWeaponRack(scene);
    const lamp = meshes(scene).find(mesh => (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity === 0.85);
    expect(lamp).toBeDefined();
    rack.setLights(false);
    expect((lamp!.material as THREE.MeshStandardMaterial).emissiveIntensity).toBe(0);
    rack.setLights(true);
    expect((lamp!.material as THREE.MeshStandardMaterial).emissiveIntensity).toBe(0.85);
  });
});
