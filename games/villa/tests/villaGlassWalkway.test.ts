import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createVillaGlassWalkway, VILLA_GLASS_WALKWAY, VILLA_GLASS_WALKWAY_COLLIDERS, VILLA_GLASS_WALKWAY_CLEAR_WIDTH, VILLA_GLASS_WALKWAY_CLEAR_HEIGHT, villaGlassWalkwayRoofUnder, villaGlassWalkwayRoofAt } from '../src/villaGlassWalkway.js';
import { VILLA_WALL_COLLIDERS, moveVillaPlayer, villaSupportAt, type VillaCollider } from '../src/villaWorld.js';
import { VILLA_BADMINTON, VILLA_BADMINTON_COLLIDERS } from '../src/villaBadmintonLayout.js';
import { createVillaPathColliders, VILLA_PATH_LIGHTS } from '../src/villaPathLights.js';
import { VILLA_GARAGE_EXTENT, POOL } from '../src/villaEstateLayout.js';
import { VILLA_STREAM_BOUNDS } from '../src/villaStream.js';
import { createVillaEstateModel } from '../src/villaEstateModel.js';
import { createVillaGarden } from '../src/villaGarden.js';
import { createVillaShelterPlanting } from '../src/villaShelterPlanting.js';

const W = VILLA_GLASS_WALKWAY;
const overlapXY = (a: { minX: number; maxX: number; minZ: number; maxZ: number }, b: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
  a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const worldColliders = (): VillaCollider[] => [
  ...VILLA_WALL_COLLIDERS, ...VILLA_BADMINTON_COLLIDERS, ...createVillaPathColliders(),
];
/** The x values across the north door from which a visitor can step out north. */
const doorExitXs = (colliders: VillaCollider[]) => {
  const open: number[] = [];
  for (let x = W.door.minX - .2; x <= W.door.maxX + .2; x += .05) {
    const p = moveVillaPlayer({ x, y: 0, z: -18.20 }, 0, -.4, colliders);
    if (p.z < -18.55) open.push(Number(x.toFixed(2)));
  }
  return open;
};

let scene: THREE.Group, walkway: ReturnType<typeof createVillaGlassWalkway>;
beforeAll(() => {
  scene = new THREE.Group();
  walkway = createVillaGlassWalkway(scene);
  scene.updateMatrixWorld(true);
});

describe('villa glass walkway', () => {
  it('builds a real covered run: a glass deck, slender posts and a glass canopy', () => {
    const root = scene.getObjectByName('villa-glass-walkway');
    expect(root).toBeDefined();
    const meshes: THREE.Mesh[] = [];
    root!.traverse(o => { if (o instanceof THREE.Mesh) meshes.push(o); });
    expect(meshes.length).toBeGreaterThanOrEqual(2);
    const glasses = meshes.filter(m => (m.material as THREE.Material).transparent);
    expect(glasses.length).toBe(2);
    // The house's own garden glass: transparent, no depth write, one pass.
    for (const glass of glasses) {
      const mat = glass.material as THREE.MeshStandardMaterial;
      expect(mat.depthWrite).toBe(false);
      expect(mat.transparent).toBe(true);
      expect(mat.forceSinglePass).toBe(true);
      expect(mat.side).toBe(THREE.DoubleSide);
    }
    const boxOf = (m: THREE.Mesh) => new THREE.Box3().setFromObject(m);
    const canopy = glasses.find(m => boxOf(m).max.y > 2.9)!;
    const deck = glasses.find(m => boxOf(m).max.y < 1)!;
    expect(canopy).toBeDefined();
    expect(deck).toBeDefined();
    // A canopy really covers the deck: glass exists above the walking surface.
    const box = boxOf(canopy);
    expect(box.max.y).toBeGreaterThan(2.9);
    expect(box.min.y).toBeGreaterThan(2.9);
    // The deck glass sits on the walking surface and never reaches the lawn, so
    // it can neither z-fight the turf nor hide it completely.
    const deckBox = boxOf(deck);
    expect(deckBox.max.y).toBeCloseTo(W.deckTop, 6);
    expect(deckBox.min.y).toBeGreaterThan(-0.02);
    expect(deckBox.max.x - deckBox.min.x).toBeGreaterThan(13);
    // The canopy is the house's own solar-control glass: a reflected garden
    // field, not a painted picture on every pane.
    const canopyMat = canopy.material as THREE.MeshStandardMaterial;
    expect(canopyMat.map).not.toBeNull();
    expect(canopyMat.onBeforeCompile).not.toBe(THREE.Material.prototype.onBeforeCompile);
  });

  it('keeps the required clear width and clear height', () => {
    expect(W.deck.maxX - W.deck.minX).toBeCloseTo(13.30, 3);
    expect(W.deck.maxZ - W.deck.minZ).toBeCloseTo(2.015, 3);
    expect(VILLA_GLASS_WALKWAY_CLEAR_WIDTH).toBeGreaterThanOrEqual(1.5);
    expect(VILLA_GLASS_WALKWAY_CLEAR_HEIGHT).toBeGreaterThanOrEqual(2.4);
    // Every post stands outside the clear width, so none of them narrows it.
    for (const c of VILLA_GLASS_WALKWAY_COLLIDERS) {
      expect(c.minZ > W.postZ.hall && c.maxZ < W.postZ.house).toBe(false);
    }
  });

  it('lands on the hall landing and stops at the north door reveal', () => {
    // West end: the hall's flush limestone landing, flush with its east edge.
    expect(W.deck.minX).toBeCloseTo(VILLA_BADMINTON.landing.maxX, 6);
    // East end: just past the north door's east oak reveal, so the opening is
    // served by the deck and never narrowed.
    expect(W.deck.maxX).toBeGreaterThan(W.door.maxX);
    expect(W.deck.maxX).toBeLessThan(W.door.maxX + .3);
    // Hall side: the hall's north wall face. House side: the door reveal face.
    expect(W.deck.minZ).toBeCloseTo(VILLA_BADMINTON.bounds.maxZ, 6);
    expect(W.deck.maxZ).toBeCloseTo(-18.335, 6);
    // The canopy's west end tucks under the porch canopy instead of stepping.
    expect(villaGlassWalkwayRoofUnder(W.deck.minX) + W.canopy.glass).toBeLessThan(VILLA_BADMINTON.porch.top - .02);
    expect(villaGlassWalkwayRoofAt(W.deck.minX + .5, -19.6)).not.toBeNull();
    expect(villaGlassWalkwayRoofAt(20, -19.6)).toBeNull();
  });

  it('does not narrow the north door opening by one centimetre', () => {
    // No house-side post may stand in the doorway.
    for (const x of W.housePostXs) {
      expect(x > W.door.maxX + .05 || x < W.door.minX - .05).toBe(true);
    }
    // The exit width through the door is exactly what the house alone allows.
    const without = doorExitXs(worldColliders());
    const withWalkway = doorExitXs([...worldColliders(), ...VILLA_GLASS_WALKWAY_COLLIDERS]);
    expect(withWalkway).toEqual(without);
    expect(without.length).toBeGreaterThan(40);
  });

  it('leaves the brook walk open where it crosses the deck', () => {
    // The stone walk leaves the north door straight north (x = 0, 2.2 m wide)
    // on its way to the footbridge, so no post may stand in that corridor.
    for (const c of VILLA_GLASS_WALKWAY_COLLIDERS) {
      expect(c.maxX < -1.1 || c.minX > 1.1).toBe(true);
    }
    // And a visitor really walks out of the door, across the deck and off its
    // hall-side edge without being stopped or pushed aside.
    const colliders = [...VILLA_WALL_COLLIDERS, ...VILLA_GLASS_WALKWAY_COLLIDERS];
    let p = { x: 0, y: 0, z: -18.20 };
    for (let i = 0; i < 50; i++) p = moveVillaPlayer(p, 0, -.05, colliders);
    expect(p.x).toBeCloseTo(0, 3);
    expect(p.z).toBeCloseTo(-20.70, 2);
  });

  it('walks the whole way from the north door to the hall with zero blockage', () => {
    const colliders = [...worldColliders(), ...VILLA_GLASS_WALKWAY_COLLIDERS];
    const route: [number, number][] = [[0, -18.20], [0, -19.60], [-12.30, -19.60], [-13.20, -20.35], [-12.30, -22.60]];
    let p = { x: route[0]![0], y: 0, z: route[0]![1] };
    const blocked: string[] = [];
    for (let i = 1; i < route.length; i++) {
      const [tx, tz] = route[i]!;
      const [px, pz] = [route[i - 1]![0], route[i - 1]![1]];
      const steps = Math.ceil(Math.hypot(tx - px, tz - pz) / .05);
      for (let s = 0; s < steps; s++) {
        const before = { ...p };
        p = moveVillaPlayer(p, (tx - px) / steps, (tz - pz) / steps, colliders);
        if (Math.hypot(p.x - before.x, p.z - before.z) < 1e-6) blocked.push(`${p.x.toFixed(2)},${p.z.toFixed(2)}`);
      }
      expect(Math.hypot(p.x - tx, p.z - tz)).toBeLessThan(.05);
    }
    expect(blocked).toEqual([]);
    expect(p.x).toBeCloseTo(-12.30, 2);
    expect(p.z).toBeCloseTo(-22.60, 2);
    // The visitor never leaves the zero datum and never climbs the deck.
    expect(p.y).toBeCloseTo(0, 3);
    for (const [x, z] of route) expect(villaSupportAt(x, z, 0)).toBeCloseTo(0, 3);
  });

  it('adds no obstacle of its own: only slender posts, never on the walking line', () => {
    expect(VILLA_GLASS_WALKWAY_COLLIDERS.length).toBe(W.hallPostXs.length + W.housePostXs.length);
    for (const c of VILLA_GLASS_WALKWAY_COLLIDERS) {
      expect(c.maxX - c.minX).toBeCloseTo(W.post.size, 6);
      expect(c.maxY).toBeLessThan(3.2);
      // Clear of the surveyed walking line z = -19.60 by more than the player radius.
      expect(Math.abs(c.maxZ - (-19.60)) > .23 || Math.abs(c.minZ - (-19.60)) > .23).toBe(true);
    }
    // The walkway's own posts must not collide with anything already built.
    const garden = createVillaGarden(new THREE.Group());
    const shelter = createVillaShelterPlanting(new THREE.Group());
    const estate = createVillaEstateModel(new THREE.Group());
    const foreign = [...worldColliders(), ...garden.colliders, ...shelter.colliders, ...estate.colliders];
    for (const post of VILLA_GLASS_WALKWAY_COLLIDERS) {
      for (const other of foreign) {
        const clash = post.minX < other.maxX && post.maxX > other.minX && post.minZ < other.maxZ && post.maxZ > other.minZ &&
          post.minY < other.maxY && post.maxY > other.minY;
        expect(clash).toBe(false);
      }
    }
  });

  it('stands clear of the pool, the garage, the stream and the hall itself', () => {
    const deck = W.deck;
    expect(overlapXY(deck, POOL)).toBe(false);
    expect(overlapXY(deck, VILLA_GARAGE_EXTENT)).toBe(false);
    expect(overlapXY(deck, VILLA_STREAM_BOUNDS)).toBe(false);
    // Touching the hall's own north face is the landing, not an intrusion.
    expect(deck.minZ).toBeGreaterThanOrEqual(VILLA_BADMINTON.bounds.maxZ);
    // No path light stands on the deck.
    for (const light of VILLA_PATH_LIGHTS) {
      if (light.kind === 'pier') continue;
      expect(overlapXY(deck, { minX: light.x - .2, maxX: light.x + .2, minZ: light.z - .2, maxZ: light.z + .2 })).toBe(false);
    }
  });

  it('stays inside a small triangle budget', () => {
    let triangles = 0;
    scene.getObjectByName('villa-glass-walkway')!.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry;
      triangles += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    });
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThan(2500);
  });
});
