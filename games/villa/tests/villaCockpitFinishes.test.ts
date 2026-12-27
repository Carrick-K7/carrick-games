import * as THREE from 'three';
import { it, expect } from 'vitest';
import { buildVillaDials, VILLA_DIALS } from '../src/villaCollectionDials.js';
import { villaFinishStocks } from '../src/villaCollectionBindings.js';
import { VillaModelBuilder } from '../src/villaModel.js';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { createSport } from '../src/villaSportsModel.js';

type Mesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
function meshes(root: THREE.Object3D) {
  const parts: Mesh[] = [];
  root.traverse(m => { if (m instanceof THREE.Mesh) parts.push(m); });
  return parts;
}
function dispose(scene: THREE.Object3D) {
  const materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  for (const m of meshes(scene)) { m.geometry.dispose(); materials.add(m.material); }
  for (const m of materials) {
    for (const t of Object.values(m)) if (t instanceof THREE.Texture) textures.add(t);
    m.dispose();
  }
  textures.forEach(t => t.dispose());
}
const faces = (parts: Mesh[]) => parts.reduce((n, m) =>
  n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0);

it.each(['car', 'pickup', 'suv', 'roadster', 'cabriolet'] as const)(
  '%s keeps one leather batch, shares the original lacquer texture and unwraps the grip at the seam', id => {
    const scene = new THREE.Group();
    try {
      const rig = id === 'car' ? createVillaVehicle(scene) : id === 'suv' ? createVillaSuvModel(scene) :
        id === 'pickup' ? createVillaPickupModel(scene) : createSport(scene, id);
      const root = rig.sprungBody.parent!, parts = meshes(root);
      const { paint, skin } = villaFinishStocks(root)!;
      const grips = parts.filter(m => m.material.name === 'wheel/stitched-leather');
      expect(grips).toHaveLength(1);
      const { geometry, material } = grips[0];
      expect(material.bumpMap).toBe(paint.clearcoatRoughnessMap);
      expect(material.bumpScale).toBeGreaterThan(0);
      expect(material.roughness).toBeLessThan(.6);
      if (id === 'suv') expect(material.color).toBe(skin.color);
      const { width, height, data } = (material.bumpMap as THREE.DataTexture).image;
      expect(width * height).toBe(1024);
      const red = new Set<number>();
      let originalLacquer = true;
      for (let i = 0; i < data.length; i += 4) {
        red.add(data[i]);
        if (data[i+1] !== data[i+2]) originalLacquer = false;
      }
      expect(originalLacquer).toBe(true);
      expect(red.size).toBeGreaterThan(50);
      const p = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'), tint = geometry.getAttribute('color');
      expect(uv.count).toBe(p.count);
      if (id === 'roadster') {
        // Preserve the two eight-sided, capped rails and the open yoke.
        expect(faces(grips)).toBe(2 * (28 * 8 * 2 + 12));
        expect(new THREE.Raycaster(new THREE.Vector3(0,.1,-.1), new THREE.Vector3(0,0,1))
          .intersectObject(new THREE.Mesh(geometry, material))).toHaveLength(0);
        return;
      }
      let rim = 0, seam = 0, widest = 0;
      for (let i = 0; i < p.count; i += 3) {
        if (Math.hypot(p.getX(i), p.getY(i)) < .1) continue; // exclude the upholstered horn
        rim++;
        for (let j = i; j < i + 3; ++j) {
          widest = Math.max(widest, Math.abs(uv.getX(i)-uv.getX(j)), Math.abs(uv.getY(i)-uv.getY(j)));
          if (tint.getX(j) > 2) seam++;
        }
      }
      expect(rim).toBe(1344);
      expect(seam).toBeGreaterThan(0);
      expect(widest).toBeLessThan(1);
    } finally { dispose(scene); }
  });

it('recesses the five cabriolet faces behind twin polished edges and anchors each needle under a cap', () => {
  const scene = new THREE.Group(), b = new VillaModelBuilder(scene, 'five clocks');
  const shell = new THREE.MeshStandardMaterial(), metal = new THREE.MeshStandardMaterial(), light = new THREE.MeshStandardMaterial();
  buildVillaDials(b, shell, metal, light);
  const parts = meshes(b.finish());
  try {
    expect(parts).toHaveLength(3);
    // Isolate the stationary castings from the existing ten-sided moving pointers.
    expect(faces(parts.filter(m => m.material !== light))).toBeLessThanOrEqual(28 + 5 * 428);
    expect(faces(parts.filter(m => m.material === light))).toBe(5 * 40);
    for (const { x, y, face } of VILLA_DIALS) {
      const probe = (r: number, target: THREE.Material) => {
        const origin = new THREE.Vector3(x-r, y+.0001, face-.02);
        const hit = new THREE.Raycaster(origin, new THREE.Vector3(0,0,1), 0, .04).intersectObjects(parts, false)[0];
        expect((hit.object as Mesh).material).toBe(target);
        return face - hit.point.z;
      };
      const boss = probe(.001, metal), well = probe(.040, shell), inner = probe(.0467, metal);
      const valley = probe(.049, shell), outer = probe(.0511, metal);
      expect(boss).toBeGreaterThan(.007);
      expect(inner-well).toBeGreaterThan(.007);
      expect(inner).toBeGreaterThan(valley);
      expect(outer).toBeGreaterThan(valley);
    }
  } finally { dispose(scene); }
});
