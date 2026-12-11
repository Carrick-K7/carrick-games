import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaActivities, VILLA_CAR } from '../src/villaActivities.js';
import { createVillaDriving, villaCarAnchors } from '../src/villaDriving.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { createVillaHomeModel } from '../src/villaHomeModel.js';
import { advanceVillaHome, createVillaHome, setVillaRoomLight, setVillaTimeOfDay } from '../src/villaHome.js';
import { VILLA_ESTATE_BOUNDS, VILLA_ESTATE_HEDGE_SITES, VILLA_GARAGE_EXTENT } from '../src/villaEstateLayout.js';
import { VILLA_BLOCKS } from '../src/villaWorld.js';
import { plantRay, plantSection } from './villaHedgeProbes.js';
import { VILLA_EAST_WALL as EAST, VILLA_WEST_WALL as WEST, VILLA_NORTH_WALL as NORTH, VILLA_SOUTH_WALL as SOUTH } from '../src/villaEstateLayout';
import { VILLA_ROAD_SIGHT, villaRoadView } from '../src/villaRoadSight.js';

const scenes: THREE.Scene[] = [];
const scene = () => { const root = new THREE.Scene(); scenes.push(root); return root; };
function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const result: THREE.Mesh[] = []; root.traverse(node => { if (node instanceof THREE.Mesh) result.push(node); }); return result;
}
function triangles(mesh: THREE.Mesh, visit: (triangle: THREE.Triangle) => void) {
  const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index;
  const triangle = new THREE.Triangle(), vertices = [triangle.a, triangle.b, triangle.c];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    vertices.forEach((vertex, k) => vertex.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
    visit(triangle);
  }
}
function cast(from: THREE.Vector3, to: THREE.Vector3, targets: THREE.Object3D[]) {
  return new THREE.Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to) + .4).intersectObjects(targets, true);
}
afterEach(() => {
  for (const root of scenes) {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
    root.traverse(node => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) {
        geometries.add(node.geometry); (Array.isArray(node.material) ? node.material : [node.material]).forEach(material => materials.add(material));
      }
    });
    materials.forEach(material => { Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value); }); material.dispose(); });
    geometries.forEach(geometry => geometry.dispose()); textures.forEach(texture => texture.dispose()); root.clear();
  }
  scenes.length = 0; vi.unstubAllGlobals();
});

describe('Villa observed visual regression geometry', () => {
  it('occludes both real front tyres with opaque footwell triangles below the dashboard at the actual driver eye', () => {
    const root = scene(), vehicle = createVillaVehicle(root), driving = createVillaDriving();
    vehicle.update(0, { ...createVillaActivities(), driving }); root.updateMatrixWorld(true);
    const car = root.getObjectByName('villa-vehicle')!, footwell = root.getObjectByName('vehicle-front-footwell')!;
    expect(footwell).toBeDefined();
    expect(villaCarAnchors(driving).seat).toEqual(VILLA_CAR.seat);
    const view=villaRoadView('car',driving,driving.yaw+Math.PI,VILLA_ROAD_SIGHT.car.pitch);
    const eye = new THREE.Vector3(view.x,view.y,view.z);
    const tyreMeshes = meshes(root.getObjectByName('vehicle-body')!).filter(mesh =>
      mesh.material instanceof THREE.MeshStandardMaterial && mesh.material.color.getHex() === 0x151719);
    expect(tyreMeshes.length).toBeGreaterThan(0);
    for (const side of [-1, 1]) for (const [y, z] of [[.26, 1.21], [.355, 1.21], [.48, 1.24], [.57, 1.40]]) {
      const target = car.localToWorld(new THREE.Vector3(side * .875, y, z));
      const tyreHit = cast(eye, target, tyreMeshes)[0], enclosureHit = cast(eye, target, [footwell])[0];
      expect(tyreHit, `real tyre surface ${side}/${y}/${z}`).toBeDefined();
      expect(enclosureHit, `footwell must hide tyre ${side}/${y}/${z}`).toBeDefined();
      expect(enclosureHit.distance).toBeLessThan(tyreHit.distance - .05);
      const material = (enclosureHit.object as THREE.Mesh).material as THREE.Material;
      expect(material.transparent).toBe(false); expect(material.opacity).toBe(1); expect(material.depthWrite).toBe(true); expect(material.visible).toBe(true);
    }
    const bounds = new THREE.Box3().setFromObject(footwell), local = bounds.clone().applyMatrix4(car.matrixWorld.clone().invert());
    expect(local.min.y).toBeLessThan(.2845); // physically overlaps the existing floor top
    expect(local.max.y).toBeGreaterThan(.807); // physically meets the existing fascia underside
    expect(local.max.y).toBeLessThan(eye.y - .25);
    expect(local.max.z).toBeLessThan(1.0); // the unchanged tyre centres remain ahead at z1.46
  });

  it('has no actual legacy hedge triangles in the expanded garage and retains foliage at every true east/west hedge site', () => {
    const paint = new Proxy({}, { get: (_, name) => name === 'createLinearGradient' || name === 'createRadialGradient'
      ? () => ({ addColorStop() {} }) : name === 'measureText' ? () => ({ width: 10 }) : () => {}, set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => paint }) });
    const root = scene(); furnishVilla(root); root.updateMatrixWorld(true);
    const foliage = meshes(root).filter(mesh => mesh.material instanceof THREE.MeshStandardMaterial
      && [0x41684b, 0x7d9854].includes(mesh.material.color.getHex()));
    expect(foliage.length).toBeGreaterThanOrEqual(2);
    const garage = new THREE.Box3(new THREE.Vector3(VILLA_GARAGE_EXTENT.minX, -.5, VILLA_GARAGE_EXTENT.minZ),
      new THREE.Vector3(VILLA_GARAGE_EXTENT.maxX, VILLA_GARAGE_EXTENT.roofY, VILLA_GARAGE_EXTENT.maxZ));
    let triangleCount = 0, intrusions = 0;
    for (const mesh of foliage) triangles(mesh, triangle => {
      triangleCount++; if (garage.intersectsTriangle(triangle)) intrusions++;
    });
    expect(triangleCount).toBeGreaterThan(1000); expect(intrusions).toBe(0);
    const hedgeSites = [
      ...Array.from({ length: 14 }, (_, i) => ({ x: WEST.outer - .55, z: -12 + i * 2.45 })),
      ...VILLA_ESTATE_HEDGE_SITES.map(site => ({ x: site.x, z: site.z })),
    ];
    for (const site of hedgeSites) {
      const { x, z } = site, parcel = plantSection(foliage,x,z);
      try {
        // Test the crown's occupied AREA, including visible holes; an exact
        // centre line may pass between cut leaves. Reject bare axes and shells.
        let hits = 0, high = 0, peak = 0;
        for (let u=-3;u<=3;u++) for (let v=-4;v<=4;v++) {
          const hit = plantRay(parcel,[x+u*.102,2,z+v*.144],[0,-1,0],2);
          if (hit) { hits++; if (hit.point.y>.8) high++; peak=Math.max(peak,hit.point.y); }
        }
        expect(hits, `occupied crown ${x}/${z}`).toBeGreaterThan(15); expect(hits).toBeLessThan(63);
        expect(high).toBeGreaterThan(2); expect(peak).toBeLessThan(1.4);
        for (const plant of parcel) {
          expect(plant.material).toMatchObject({ transparent: false, opacity: 1, visible: true });
          if (x < WEST.outer) { plant.geometry.computeBoundingBox(); expect(plant.geometry.boundingBox!.max.x).toBeLessThan(WEST.outer-.04); }
        }
      } finally { parcel.forEach(mesh=>mesh.geometry.dispose()); }
    }
  }, 30_000);

  it('places a substantial switched emissive roof band outside real fascia triangles while keeping exactly six unshadowed lights', () => {
    const root = scene(), home = createVillaHome(), model = createVillaHomeModel(root), roof = model.glow('terrace');
    // Scene builds VILLA_BLOCKS with exactly these box dimensions. Include the
    // opaque architecture in the same ray query, so a buried diffuser cannot pass.
    const shellMaterial = new THREE.MeshStandardMaterial({ color: '#aaaaaa' });
    for (const block of VILLA_BLOCKS.filter(block => block.material !== 'glass')) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(block.w, block.h, block.d), shellMaterial);
      mesh.position.set(block.x, block.y, block.z); root.add(mesh);
    }
    root.updateMatrixWorld(true);
    const roofMeshes = meshes(root).filter(mesh => mesh.material === roof), bandBounds = new THREE.Box3(); let bandTriangles = 0;
    for (const mesh of roofMeshes) triangles(mesh, triangle => {
      const points = [triangle.a, triangle.b, triangle.c];
      if (points.every(point => point.y > 6.99 && point.y < 7.10)) { points.forEach(point => bandBounds.expandByPoint(point)); bandTriangles++; }
    });
    expect(bandTriangles).toBeGreaterThan(24); expect(bandBounds.max.y - bandBounds.min.y).toBeGreaterThan(.08);
    // Envelope assertions derive from the layout datums: hardcoding them here
    // meant every resizing of the house broke a reference that had nothing to
    // say about the band itself.
    expect(bandBounds.max.z).toBeGreaterThan(SOUTH.outer + .24);
    expect(bandBounds.min.z).toBeLessThan(NORTH.outer - .24);
    expect(bandBounds.max.x).toBeGreaterThan(EAST.outer + .24);
    expect(bandBounds.min.x).toBeLessThan(WEST.outer - .24);
    const targets = meshes(root);
    // The outer strip is the first opaque surface on its own outward sightline
    // (a ground-level ray would be stopped by the eave fascia in front of it).
    // The outward strip must sit beyond the eave fascia, which is what makes it
    // visible from the garden: compare real box faces rather than a point probe.
    const fascia = VILLA_BLOCKS.filter(block => !block.solid && block.material === 'stone' && Math.abs(block.y + block.h / 2 - 7.115) < .01);
    expect(fascia.length).toBeGreaterThanOrEqual(4);
    for (const block of fascia) {
      const southFace = block.z + block.d / 2, northFace = block.z - block.d / 2;
      if (Math.abs(block.z - SOUTH.outer) < .05) expect(bandBounds.max.z).toBeGreaterThan(southFace);
      if (Math.abs(block.z - NORTH.outer) < .05) expect(bandBounds.min.z).toBeLessThan(northFace);
    }
    // The east/west strips sit just outside their own fascia face, and no part of
    // the run may float past the building: a mis-centred segment used to stick
    // 4.4 m into open air and read as a bright strip hanging above the lawn.
    expect(bandBounds.max.x).toBeGreaterThan(EAST.outer + .24);
    expect(bandBounds.max.x).toBeLessThan(EAST.outer + .24 + .06);
    expect(bandBounds.min.x).toBeLessThan(WEST.outer - .24);
    expect(bandBounds.min.x).toBeGreaterThan(WEST.outer - .24 - .06);
    expect(bandBounds.max.z).toBeLessThan(SOUTH.outer + .24 + .06);
    expect(bandBounds.min.z).toBeGreaterThan(NORTH.outer - .24 - .06);
    // And the band really is the emissive material on its outward face.
    expect((roof as THREE.MeshStandardMaterial).emissive.getHex()).not.toBe(0);
    const lights: THREE.PointLight[] = []; root.traverse(node => { if (node instanceof THREE.PointLight) lights.push(node); });
    expect(lights).toHaveLength(6); expect(lights.every(light => !light.castShadow)).toBe(true);
    setVillaTimeOfDay(home, 'night'); for (let i = 0; i < 280; i++) advanceVillaHome(home, .05);
    model.update(14, home, { x: 0, y: 1.65, z: 23 });
    expect(roof.transparent).toBe(false); expect(roof.emissive.getHex()).not.toBe(0);
    expect(roof.emissiveIntensity).toBeGreaterThan(model.glow('living').emissiveIntensity * 1.8);
    const lit = roof.emissiveIntensity;
    setVillaRoomLight(home, 'terrace', false); for (let i = 0; i < 40; i++) advanceVillaHome(home, .05);
    model.update(16, home, { x: 0, y: 1.65, z: 23 }); expect(lit).toBeGreaterThan(6); expect(roof.emissiveIntensity).toBe(0);
    expect(model.glow('living').emissiveIntensity).toBeGreaterThan(3);
    const after: THREE.PointLight[] = []; root.traverse(node => { if (node instanceof THREE.PointLight) after.push(node); }); expect(after).toEqual(lights);
  });
});
