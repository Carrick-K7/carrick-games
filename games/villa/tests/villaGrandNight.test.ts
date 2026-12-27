import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { VILLA_AIRFIELD, VILLA_AIRFIELD_TOUCHDOWN_Z, VILLA_PRIVATE_PROMENADE, villaPrivateWalkContains, villaAirfieldPavementContains } from '../src/villaAirfieldLayout.js';
import { createVillaFlight, villaFlightView } from '../src/villaFlight.js';
import { golfLieAt } from '../src/villaGolfCourse.js';
import { createGrandNight } from '../src/villaGrandNight.js';
import { grandNightSurvey, type GrandLightArea } from '../src/villaGrandNightLayout.js';
import { grandWindowView } from '../src/villaGrandPassage.js';
import { GRAND_TOURS } from '../src/villaGrandTourRoutes.js';
import { VILLA_PATH_LIGHTS } from '../src/villaPathLights.js';
import { VILLA_GOLF } from '../src/villaSouth.js';
import { southPaving } from '../src/villaSouthRoads.js';

const survey = grandNightSurvey();
const lamps = (area: GrandLightArea) => survey.filter(s => s.area === area).flatMap(s => s.lamps);
const nightMeshes = (scene: THREE.Scene) => scene.getObjectByName('G700/night-flight')!.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
function release(scene: THREE.Scene) {
  const meshes = nightMeshes(scene);
  for (const m of meshes) m.geometry.dispose();
  for (const material of new Set(meshes.map(m => m.material))) material.dispose();
  scene.clear();
}

describe('G700 evening ground survey', () => {
  it('uses both existing lines of runway fittings, reciprocal threshold lenses and real apron pavement', () => {
    const { runway, pavementY } = VILLA_AIRFIELD;
    const edges = lamps('runway').filter(l => !l.face);
    expect(edges).toHaveLength(102);
    for (const side of [-1, 1]) {
      const z = VILLA_AIRFIELD_TOUCHDOWN_Z + side * 22;
      const row = edges.filter(l => l.z === z);
      expect(row.map(l => l.x)).toEqual(Array.from({ length: 51 }, (_, i) => runway.minX + i * 40));
      expect(row.every(l => Math.abs(l.y - (pavementY + .155)) < .005)).toBe(true);
      const end = lamps('runway').filter(l => l.face === side);
      expect(end).toHaveLength(10);
      expect(end.every(l => Math.abs(l.x - (side > 0 ? runway.maxX : runway.minX)) < 4)).toBe(true);
    }
    for (const p of lamps('apron')) {
      if (p.x === VILLA_PRIVATE_PROMENADE.minX + .13) expect(villaPrivateWalkContains(p.x, p.z)).toBe(true);
      else if (p.y < 1) expect(villaAirfieldPavementContains(p.x, p.z), JSON.stringify(p)).toBe(true);
      else expect(p.y).toBeCloseTo(10.43);
    }
  });

  it('follows the real footlights, 18 tee signs, dry rough and both surveyed racing surfaces', () => {
    expect(lamps('garden').map(({ x, y, z }) => ({ x, y, z }))).toEqual(VILLA_PATH_LIGHTS.map(s => s.bulb));
    const golf = lamps('golf');
    expect(golf.filter(p => p.y - p.bed > 1)).toHaveLength(18);
    for (const h of VILLA_GOLF) expect(golf.some(p => Math.hypot(p.x - h.tee.x, p.z - h.tee.z) < 7)).toBe(true);
    for (const p of golf) expect(['tee', 'rough']).toContain(golfLieAt(p));
    for (const area of ['shanghai', 'nordschleife', 'avenue'] as const) {
      const road = lamps(area);
      expect(road.length).toBeGreaterThan(50);
      expect(road.every(p => southPaving(p.x, p.z) !== undefined)).toBe(true);
    }
  });

  it('frames the destination lights within a forward cabin window along each scenic tour', () => {
    const f = createVillaFlight('g700'), camera = new THREE.PerspectiveCamera(73, 1.6, .04, 3300);
    const point = new THREE.Vector3();
    for (const tour of GRAND_TOURS) {
      const sites = lamps(tour.id === 'valley' ? 'garden' : tour.id === 'golf' ? 'golf' : 'shanghai');
      let visible = 0;
      for (let i = 1; i < tour.posts.length; i++) {
        const a = tour.posts[i - 1], b = tour.posts[i];
        f.heading = Math.atan2(b.x - a.x, a.z - b.z);
        for (let j = 0; j < 10; j++) {
          const t = j * .1;
          f.x = a.x + t * (b.x - a.x); f.y = a.y + t * (b.y - a.y); f.z = a.z + t * (b.z - a.z);
          for (const slot of [0, 10]) {
            const pane = grandWindowView(slot)!, view = villaFlightView(f, pane.yaw, pane.pitch, pane);
            camera.position.set(view.x, view.y, view.z);
            camera.rotation.set(view.pitch, view.yaw, view.roll, 'YXZ'); camera.updateMatrixWorld();
            let count = 0;
            for (const l of sites) {
              point.set(l.x, l.y, l.z);
              if (point.distanceTo(camera.position) > 1450) continue;
              point.project(camera);
              if (point.z > 0 && point.z < 1 && Math.abs(point.x) < .5 && Math.abs(point.y) < .66) count++;
            }
            visible = Math.max(visible, count);
          }
        }
      }
      expect(visible, tour.id).toBeGreaterThan(12);
    }
  });
});

describe('G700 night exterior lifecycle and render budget', () => {
  it('allocates only for an occupied G700 in twilight or darkness, then reuses the same buffers', () => {
    const scene = new THREE.Scene(), update = createGrandNight(scene), f = createVillaFlight('g700');
    update(f, false, 1, 0, 0); update(f, true, 0, 0, 0);
    update(createVillaFlight('skylark'), true, 1, 0, 0);
    expect(scene.children).toHaveLength(0);
    update(f, true, .43, 0, 0);
    const root = scene.children[0], initial = nightMeshes(scene).map(m => m.geometry);
    expect(root.visible).toBe(true);
    update(f, false, 1, 0, 1); expect(root.visible).toBe(false);
    update(f, true, 1, 0, 2); expect(root.visible).toBe(true);
    expect(nightMeshes(scene).every((m, i) => m.geometry === initial[i])).toBe(true);
    update(f, true, NaN, 1, 2); expect(root.visible).toBe(false);
    expect(scene.children).toHaveLength(1);
    release(scene);
  });

  it('switches the garden circuit independently and shortens the optical range in rain', () => {
    const scene = new THREE.Scene(), update = createGrandNight(scene), f = createVillaFlight('g700');
    update(f, true, .43, 0, 0, 0);
    const node = (name: string) => nightMeshes(scene).find(m => m.name === 'G700/night/' + name)!;
    expect(node('stars').visible).toBe(false);
    expect(node('garden').visible).toBe(false);
    expect(node('runway').visible).toBe(true);
    expect(node('golf').visible).toBe(false);
    Object.assign(f, { x: -820, y: 123, z: 765, airborne: true });
    update(f, true, 1, 0, 0, 1);
    expect(node('garden').visible).toBe(true);
    expect(node('stars').visible).toBe(true);
    const submissions = () => nightMeshes(scene).filter(m => m.visible).length;
    const clear = submissions(), range = node('runway').material.uniforms.climate.value.z;
    update(f, true, 1, 1, 0, 1);
    expect(node('stars').visible).toBe(false);
    expect(node('runway').material.uniforms.climate.value.z).toBeLessThan(range * .4);
    expect(submissions()).toBeLessThan(clear);
    release(scene);
  });

  it('keeps the full exterior depth-tested below glazing, with no extra lights, textures or moving particles', () => {
    const scene = new THREE.Scene(), f = createVillaFlight('g700');
    createGrandNight(scene)(f, true, 1, 0, 0);
    expect(scene.children[0].renderOrder).toBeLessThan(0);
    const meshes = nightMeshes(scene);
    expect(meshes.every(m => m instanceof THREE.Mesh && !m.castShadow && !m.receiveShadow)).toBe(true);
    expect(new Set(meshes.map(m => m.material)).size).toBe(3);
    expect(meshes.filter(m => m.visible).length).toBeLessThanOrEqual(10);
    let bytes = 0, triangles = 0;
    for (const m of meshes) {
      expect(m.material.depthTest && !m.material.depthWrite && m.material.transparent).toBe(true);
      expect(Object.values(m.material.uniforms).some(u => u.value instanceof THREE.Texture)).toBe(false);
      const g = m.geometry;
      for (const a of Object.values(g.attributes)) {
        expect(a.array.every(Number.isFinite)).toBe(true);
        bytes += a.array.byteLength;
      }
      bytes += g.index!.array.byteLength;
      triangles += g.index!.count / 3;
    }
    expect(triangles).toBeLessThan(18000);
    expect(bytes).toBeLessThan(1_100_000);
    release(scene);
  });
});
